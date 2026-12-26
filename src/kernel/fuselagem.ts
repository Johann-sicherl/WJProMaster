// Fuselagem no kernel (docs/funcional/aeronave.md §4.2). Por seções: um lado = uma superfície calculada em
// src/aeronave/fuselagem.ts, costurada com o outro e com as faces planas do nariz e da cauda abertos; nada de loft do
// kernel. Revolução: meio perfil simétrico em torno de X. Extrusão: contorno fechado do esboço.
// Todo sólido é conferido: válido, corpo único e volume contra a conta sem kernel.

import { assembleWire, cast, getOC, makeFace, makeLine, measureArea, Shell, type Edge, type Face, type Shape3D } from "replicad";
import { areaDaSecao, meridiano, peleDoLado, superficieFuselagem, volumeDasSecoes, type LadoFuselagem } from "../aeronave/fuselagem";
import type { FeatureFuselagem } from "../aeronave/tipos";
import type { BSpline2 } from "../esboco/aerofolio";
import type { FeatureEsboco, Vec3 } from "../model";
import type { Referencial } from "../esboco/referencial";
import { volumeFino } from "./avaliar";
import { posicionar } from "./pose";
import { listarSolidos } from "./topologia";
import { arestaDe, encadear, fioDe, trechosDoEsboco } from "./varredura";

export interface FaceDaFuselagem {
  /** seções: esquerda, direita, nariz, cauda · revolução: casco, cauda · extrusão: inicio, fim e o id da entidade do
   *  esboço (com _2, _3… quando ela gera mais de uma face) · sufixo E = cópia espelhada */
  entidade: string;
  rotulo: string;
  face: Face;
}
export interface SolidoFuselagem {
  /** um corpo, ou dois com `espelhar` */
  solidos: Shape3D[];
  faces: FaceDaFuselagem[];
  avisos: string[];
}
/** Esboço da extrusão já resolvido, com o plano dele: quem chama (a árvore) é que sabe achar os dois. */
export interface EsbocoDaFuselagem { esboco: FeatureEsboco; referencial: Referencial }

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Parte = { solido: Shape3D; faces: FaceDaFuselagem[] };
/** Critério 2 do §5. */
const TOL_VOLUME = 0.002;

const nucleo = () => getOC() as unknown as OC;

/** Nós com multiplicidade grau + 1 nas pontas e `dentro` no meio. */
function vetorNos(oc: OC, nos: number[], grau: number, dentro: number) {
  const K = new oc.NCollection_Array1_double(1, nos.length), M = new oc.NCollection_Array1_int(1, nos.length);
  nos.forEach((u, i) => {
    K.SetValue(i + 1, u);
    M.SetValue(i + 1, i && i < nos.length - 1 ? dentro : grau + 1);
  });
  return [K, M];
}

function faceDoLado(f: FeatureFuselagem, lado: LadoFuselagem): Face {
  const oc = nucleo(), p = peleDoLado(f.secoes, lado), nu = p.polos.length, nv = p.polos[0].length;
  const P = new oc.NCollection_Array2_gp_Pnt(1, nu, 1, nv), W = new oc.NCollection_Array2_double(1, nu, 1, nv);
  p.polos.forEach((l, i) => l.forEach((q, j) => {
    const g = new oc.gp_Pnt(...q);
    P.SetValue(i + 1, j + 1, g);
    g.delete();
    W.SetValue(i + 1, j + 1, p.pesos[i][j]);
  }));
  const [U, MU] = vetorNos(oc, p.nosSecao, p.grauSecao, 1), [V, MV] = vetorNos(oc, p.nos, p.grau, p.grau - 1);
  const sup = new oc.Geom_BSplineSurface(P, W, U, V, MU, MV, p.grauSecao, p.grau, false, false);
  const mk = new oc.BRepBuilderAPI_MakeFace(sup, 1e-6);
  try {
    return cast(mk.Face()) as Face;
  } finally {
    for (const x of [mk, P, W, U, MU, V, MV]) x.delete();
  }
}

/** Costura as faces num sólido com o volume para fora. */
function costurar(faces: Face[]): Shape3D {
  const oc = nucleo();
  const costura = new oc.BRepBuilderAPI_Sewing(1e-5, true, true, true, false), mk = new oc.BRepBuilderAPI_MakeSolid();
  try {
    for (const f of faces) costura.Add(f.wrapped);
    costura.Perform();
    const casca = cast(costura.SewedShape());
    if (costura.NbFreeEdges() || !(casca instanceof Shell)) throw new Error("os lados não fecharam");
    mk.Add(casca.wrapped);
    const s = cast(mk.Solid()) as Shape3D;
    if (volumeFino(s) < 0) s.wrapped.Reverse();
    return s;
  } finally {
    costura.delete();
    mk.delete();
  }
}

function conferir(s: Shape3D, teorico: number): void {
  const an = new (nucleo().BRepCheck_Analyzer)(s.wrapped, true, false, false);
  let valido: boolean;
  try {
    valido = an.IsValid(s.wrapped);
  } finally {
    an.delete();
  }
  const v = volumeFino(s);
  if (!valido || listarSolidos(s).length !== 1) throw new Error("Não foi possível gerar a fuselagem: o sólido não fechou. Confira as medidas.");
  if (Math.abs(v - teorico) > TOL_VOLUME * teorico) {
    throw new Error(`Não foi possível gerar a fuselagem: o volume saiu ${((100 * v) / teorico - 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} % fora do calculado. Confira as medidas.`);
  }
}

function porSecoes(f: FeatureFuselagem): Parte {
  const teorico = volumeDasSecoes(f.secoes), s = superficieFuselagem(f)!;
  const lados = [faceDoLado(f, "esquerda"), faceDoLado(f, "direita")];
  const tampas = [s.x0, s.x1].filter((x) => areaDaSecao(s.secaoEm(x)) > 0).map((x) => {
    // o arco de cada lado naquele X, tirado da própria face
    const arcos = lados.map((l) => l.clone().edges.find((e) => [0.2, 0.5, 0.8].every((t) => Math.abs(e.pointAt(t).x - x) < 1e-7))!);
    return makeFace(assembleWire(arcos));
  });
  const solido = costurar([...lados, ...tampas]);
  const faces = solido.faces.map((face): FaceDaFuselagem => {
    const c = face.center;
    if (face.geomType === "PLANE") {
      return c.x < (s.x0 + s.x1) / 2 ? { entidade: "nariz", rotulo: "a face do nariz", face } : { entidade: "cauda", rotulo: "a face da cauda", face };
    }
    return c.z > 0 ? { entidade: "esquerda", rotulo: "o lado esquerdo", face } : { entidade: "direita", rotulo: "o lado direito", face };
  });
  conferir(solido, teorico);
  return { solido, faces };
}

/** Cúbica com os polos e nós dados, no plano XY. */
function arestaBSpline(c: BSpline2): Edge {
  const oc = nucleo(), P = new oc.NCollection_Array1_gp_Pnt(1, c.polos.length);
  c.polos.forEach((q, i) => {
    const g = new oc.gp_Pnt(q.x, q.y, 0);
    P.SetValue(i + 1, g);
    g.delete();
  });
  const [K, M] = vetorNos(oc, c.nos, 3, 1);
  const mk = new oc.BRepBuilderAPI_MakeEdge(new oc.Geom_BSplineCurve(P, K, M, 3, false));
  try {
    return cast(mk.Edge()) as Edge;
  } finally {
    for (const x of [mk, P, K, M]) x.delete();
  }
}

function porRevolucao(f: FeatureFuselagem): Parte {
  const { curva, comprimento: L, fuga } = meridiano(f), s = superficieFuselagem(f)!;
  const aberta = fuga > 1e-6, casco = arestaBSpline(curva);
  const contorno = [casco, ...(aberta ? [makeLine([L, fuga, 0], [L, 0, 0])] : []), makeLine([L, 0, 0], [0, 0, 0])];
  const oc = nucleo(), o = new oc.gp_Pnt(0, 0, 0), d = new oc.gp_Dir(1, 0, 0), eixo = new oc.gp_Ax1(o, d);
  const mk = new oc.BRepPrimAPI_MakeRevol(makeFace(assembleWire(contorno)).wrapped, eixo, false);
  try {
    const solido = cast(mk.Shape()) as Shape3D;
    if (volumeFino(solido) < 0) solido.wrapped.Reverse();
    // ∫ πr² dx com x = L·u²: os pontos se juntam no nariz, onde o raio cresce como √x
    const n = 2000;
    let v = 0;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      v += (Math.PI * s.secaoEm(L * u * u).meiaAltura ** 2 * 2 * L * u) / n;
    }
    conferir(solido, v);
    return {
      solido, faces: solido.faces.map((face) => (face.geomType === "PLANE"
        ? { entidade: "cauda", rotulo: "a face da cauda", face } : { entidade: "casco", rotulo: "o casco", face })),
    };
  } finally {
    for (const x of [mk, eixo, d, o]) x.delete();
  }
}

/**
 * `comprimento` na perpendicular do esboço: esboço da seção (plano YZ) sai para trás (+X); esboço de lado ou de cima
 * cresce metade para cada lado, como o Corpo aerodinâmico por plano médio.
 */
function porExtrusao(f: FeatureFuselagem, ent?: EsbocoDaFuselagem): Parte {
  if (!f.esboco || !ent) throw new Error("Fuselagem por extrusão: escolha um esboço com o contorno fechado.");
  const L = f.comprimento;
  if (!(L! > 0 && Number.isFinite(L))) throw new Error("Fuselagem por extrusão: o comprimento precisa ser maior que zero.");
  const { esboco, referencial: r } = ent;
  const nomeados = esboco.geos.flatMap((g) => trechosDoEsboco({ ...esboco, geos: [g] }, r).map((t, k) => ({ nome: k ? `${g.id}_${k + 1}` : g.id, t })));
  if (!nomeados.length) throw new Error("Fuselagem por extrusão: o esboço não tem contorno.");
  let cadeia: ReturnType<typeof encadear>;
  try {
    cadeia = encadear(nomeados.map((q) => q.t), null);
  } catch {
    throw new Error("Fuselagem por extrusão: o esboço precisa ter um contorno só, sem ramificações nem furos.");
  }
  if (!cadeia.fechada) throw new Error("Fuselagem por extrusão: o contorno do esboço está aberto. Feche o contorno.");
  const [nx, ny, nz] = r.normal, daSecao = Math.abs(nx) > 1 - 1e-9;
  const n: Vec3 = daSecao ? [1, 0, 0] : [nx, ny, nz];
  const plana = makeFace(fioDe(cadeia.trechos)), base = daSecao ? plana : plana.translate(n.map((v) => (-v * L!) / 2) as Vec3);
  const oc = nucleo(), vet = new oc.gp_Vec(...n.map((v) => v * L!)), mk = new oc.BRepPrimAPI_MakePrism(base.wrapped, vet, false, true);
  try {
    const solido = cast(mk.Shape()) as Shape3D;
    if (volumeFino(solido) < 0) solido.wrapped.Reverse();
    conferir(solido, measureArea(base) * L!);
    const meio = (e: Edge): Vec3 => { const p = e.pointAt(0.5); return [p.x, p.y, p.z]; };
    const alvos = nomeados.map((q) => ({ nome: q.nome, p: meio(arestaDe(q.t)).map((v, i) => v - (daSecao ? 0 : (n[i] * L!) / 2)) }));
    const faces: FaceDaFuselagem[] = [
      { entidade: "inicio", rotulo: "a face inicial", face: cast(mk.FirstShape()) as Face },
      { entidade: "fim", rotulo: "a face final", face: cast(mk.LastShape()) as Face },
    ];
    for (const e of base.edges) {
      const p = meio(e), d = (a: number[]) => Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
      const alvo = alvos.reduce((a, b) => (d(b.p) < d(a.p) ? b : a));
      faces.push({ entidade: alvo.nome, rotulo: "um lado da extrusão", face: cast(mk.Generated(e.wrapped).First()) as Face });
    }
    return { solido, faces };
  } finally {
    mk.delete();
    vet.delete();
  }
}

/** Cópia do outro lado do plano Z = 0, com cada face ligada à de origem. */
function espelhada(a: Parte): Parte {
  const oc = nucleo(), o = new oc.gp_Pnt(0, 0, 0), d = new oc.gp_Dir(0, 0, 1), eixos = new oc.gp_Ax2(o, d), t = new oc.gp_Trsf();
  t.SetMirror(eixos);
  const mk = new oc.BRepBuilderAPI_Transform(a.solido.wrapped, t, true, false);
  try {
    return {
      solido: cast(mk.Shape()) as Shape3D,
      faces: a.faces.map((f) => ({ entidade: `${f.entidade}E`, rotulo: `${f.rotulo} (cópia espelhada)`, face: cast(mk.ModifiedShape(f.face.wrapped)) as Face })),
    };
  } finally {
    for (const x of [mk, t, eixos, d, o]) x.delete();
  }
}

/** Fuselagem pronta, já na posição dela na aeronave. `esboco` só na extrusão. */
export function solidoFuselagem(f: FeatureFuselagem, esboco?: EsbocoDaFuselagem): SolidoFuselagem {
  const local = f.modo === "secoes" ? porSecoes(f) : f.modo === "revolucao" ? porRevolucao(f) : porExtrusao(f, esboco);
  const a = posicionar(local.solido, local.faces, f.pose);
  if (!f.espelhar) return { solidos: [a.solido], faces: a.faces, avisos: [] };
  const [[, , z0], [, , z1]] = a.solido.boundingBox.bounds;
  // caixa igual dos dois lados de Z = 0
  if (Math.abs(z0 + z1) < 1e-3) throw new Error("Espelhar: a fuselagem está no plano de simetria e a cópia cairia em cima dela. Afaste em Z ou desligue Espelhar.");
  const b = espelhada(a);
  // a caixa do kernel tem folga de décimos de micrômetro
  const cruza = Math.min(z0, z1) < -1e-3 && Math.max(z0, z1) > 1e-3;
  return {
    solidos: [a.solido, b.solido], faces: [...a.faces, ...b.faces],
    avisos: cruza ? ["Espelhar: as duas fuselagens se cruzam no plano de simetria. Afaste em Z para separar."] : [],
  };
}
