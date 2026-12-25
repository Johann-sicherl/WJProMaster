// Asa no kernel: as seções da tabela (src/aerofolios/asa.ts) viram fios de duas B-splines (extradorso e
// intradorso, partidas no bordo de ataque) mais a reta do bordo de fuga, ligados por ThruSections. Regrado
// (padrão): um painel de retas entre cada par de estações, e a asa inteira sai de uma vez só, da ponta espelhada à
// outra, sem booleana. Suave: uma superfície só pela metade, espelhada e unida na raiz.
// O sólido é conferido (válido, volume do painel regrado); se falhar, cada painel é refeito sozinho para dizer qual.

import { assembleWire, cast, getOC, isShape3D, makeLine, measureVolume, type Edge, type Face, type Shape3D, type Wire } from "replicad";
import type { ParamAsa, Vec3 } from "../model";
import { montarAsa, motivoPainel, nomePainel, volumePainel, type MontagemAsa, type SecaoAsa } from "../aerofolios/asa";
import { listarSolidos } from "./topologia";

export interface FaceDaAsa {
  /** nome persistente: extradorso2 = painel que termina na estação de id 2; E = lado espelhado */
  entidade: string;
  rotulo: string;
  face: Face;
}

export interface SolidoAsa {
  solido: Shape3D;
  faces: FaceDaAsa[];
  avisos: string[];
}

/** Volume do kernel ÷ volume do prismatoide: o bom fica a ~0,1 %; fora disto a superfície saiu errada. */
const TOL_VOLUME = 0.01;

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const pt = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];

/** B-spline cúbica C² com os polos e nós dados (pontas com multiplicidade 4). */
function arestaBSpline(polos: Vec3[], nos: number[]): Edge {
  const oc = getOC() as unknown as OC;
  const P = new oc.NCollection_Array1_gp_Pnt(1, polos.length);
  const K = new oc.NCollection_Array1_double(1, nos.length), M = new oc.NCollection_Array1_int(1, nos.length);
  polos.forEach((q, i) => {
    const g = new oc.gp_Pnt(...q);
    P.SetValue(i + 1, g);
    g.delete();
  });
  nos.forEach((u, i) => {
    K.SetValue(i + 1, u);
    M.SetValue(i + 1, i && i < nos.length - 1 ? 1 : 4);
  });
  const curva = new oc.Geom_BSplineCurve(P, K, M, 3, false);
  const mk = new oc.BRepBuilderAPI_MakeEdge(curva);
  const e = cast(mk.Edge()) as Edge;
  for (const x of [mk, P, K, M]) x.delete();
  return e;
}

/** Fio da seção, sempre na mesma ordem: extradorso, fuga (se aberta), intradorso. */
function fioDaSecao(s: SecaoAsa, m: MontagemAsa, espelho: (v: Vec3) => Vec3): { fio: Wire; arestas: Edge[] } {
  const ext = arestaBSpline(s.polosExtradorso.map(espelho), m.nos), int = arestaBSpline(s.polosIntradorso.map(espelho), m.nos);
  const arestas = m.aberta ? [ext, makeLine(pt(ext.endPoint), pt(int.endPoint)), int] : [ext, int];
  return { fio: assembleWire(arestas), arestas };
}

type Fio = ReturnType<typeof fioDaSecao>;

/** ThruSections pelos fios; `faces[k]` = faces do painel k na ordem das arestas (suave: um painel só). */
function ligar(fios: Fio[], regrado: boolean): { solido: Shape3D; faces: Face[][]; inicio: Face; fim: Face } {
  const oc = getOC() as unknown as OC;
  const b = new oc.BRepOffsetAPI_ThruSections(true, regrado, 1e-6);
  try {
    // as seções já se correspondem aresta a aresta: a compatibilização só poderia trocá-las
    b.CheckCompatibility(false);
    for (const f of fios) b.AddWire(f.fio.wrapped);
    b.Build();
    const solido = cast(b.Shape());
    if (!isShape3D(solido)) throw new Error("sem sólido");
    // as arestas do fio são as que o ThruSections conhece (o fio pode ter refeito as avulsas)
    const face = (e: Edge) => cast(b.GeneratedFace(e.wrapped)) as Face;
    return {
      solido, faces: (regrado ? fios.slice(0, -1) : fios.slice(0, 1)).map((f) => f.fio.edges.map(face)),
      inicio: cast(b.FirstShape()) as Face, fim: cast(b.LastShape()) as Face,
    };
  } finally {
    b.delete();
  }
}

function valido(s: Shape3D): boolean {
  const an = new (getOC() as unknown as OC).BRepCheck_Analyzer(s.wrapped, true, false, false);
  try {
    return an.IsValid(s.wrapped) as boolean;
  } finally {
    an.delete();
  }
}

const bom = (s: Shape3D, teorico: number) => Math.abs(measureVolume(s) - teorico) <= TOL_VOLUME * teorico && valido(s);
const igual = (v: Vec3): Vec3 => v;

/** O sólido regrado não saiu bom: refaz painel a painel e diz qual falhou e o motivo provável. */
function diagnosticar(m: MontagemAsa): Error {
  for (let i = 1; i < m.secoes.length; i++) {
    const [a, b] = [m.secoes[i - 1], m.secoes[i]];
    let ok = !motivoPainel(a, b);
    try {
      ok &&= bom(ligar([fioDaSecao(a, m, igual), fioDaSecao(b, m, igual)], true).solido, volumePainel(a, b));
    } catch {
      ok = false;
    }
    if (!ok) return new Error(erroPainel(i, motivoPainel(a, b)));
  }
  return new Error("Não foi possível gerar a asa: os painéis saem bem separados, mas não fecham juntos. Confira a torção e o diedro de painéis vizinhos.");
}

const erroPainel = (i: number, motivo: string | null) =>
  `Não foi possível gerar o ${nomePainel(i)}: ${motivo ?? "a superfície entre os dois perfis não fechou; confira corda, torção e perfil das duas estações"}.`;

export function solidoAsa(p: ParamAsa): SolidoAsa {
  const m = montarAsa(p);
  const avisos = [...m.avisos];
  if (p.ponta === "arredondada") avisos.push("A ponta arredondada ainda não está disponível: a ponta saiu reta.");
  const { secoes } = m;
  for (let i = 1; i < secoes.length; i++) {
    const motivo = motivoPainel(secoes[i - 1], secoes[i]);
    if (motivo) throw new Error(erroPainel(i, motivo));
  }
  const teorico = secoes.reduce((s, b, i) => (i ? s + volumePainel(secoes[i - 1], b) : 0), 0) * (p.inteira ? 2 : 1);
  const espelho = (v: Vec3): Vec3 => (p.vertical ? [v[0], -v[1], v[2]] : [v[0], v[1], -v[2]]);
  const lados = m.aberta ? ["extradorso", "fuga", "intradorso"] : ["extradorso", "intradorso"];
  const ROTULO: Record<string, string> = { extradorso: "o extradorso", fuga: "o bordo de fuga", intradorso: "o intradorso" };
  const sufixo = (esp: boolean) => (esp ? "E" : "");
  const doLado = (esp: boolean) => (esp ? " (lado espelhado)" : "");
  const faces: FaceDaAsa[] = [];
  /** faces do painel que termina na estação `i` */
  const nomear = (fs: Face[], i: number, esp: boolean) =>
    fs.forEach((face, k) => faces.push({
      entidade: `${lados[k]}${sufixo(esp)}${p.estacoes[i].id}`, face,
      rotulo: `${ROTULO[lados[k]]}${p.transicao === "suave" ? "" : ` do painel ${i}`}${doLado(esp)}`,
    }));
  const ponta = (face: Face, esp: boolean) => faces.push({ entidade: `ponta${sufixo(esp)}`, face, rotulo: `a face da ponta${doLado(esp)}` });
  const raiz = (face: Face) => faces.push({ entidade: "raiz", face, rotulo: "a face da raiz" });

  if (p.transicao === "regrada") {
    const fios = secoes.map((s) => fioDaSecao(s, m, igual));
    const n = fios.length - 1;
    const antes = p.inteira ? secoes.slice(1).reverse().map((s) => fioDaSecao(s, m, espelho)) : [];
    let l: ReturnType<typeof ligar>;
    try {
      l = ligar([...antes, ...fios], true);
      if (!bom(l.solido, teorico)) throw new Error("fora do volume");
    } catch {
      throw diagnosticar(m);
    }
    l.faces.forEach((fs, k) => (k < antes.length ? nomear(fs, n - k, true) : nomear(fs, k - antes.length + 1, false)));
    ponta(l.fim, false);
    if (p.inteira) ponta(l.inicio, true);
    else raiz(l.inicio);
    return { solido: l.solido, faces, avisos };
  }

  const metade = (e: (v: Vec3) => Vec3) => {
    const l = ligar(secoes.map((s) => fioDaSecao(s, m, e)), false);
    if (!(measureVolume(l.solido) > 0) || !valido(l.solido)) throw new Error("Não foi possível gerar a asa com a transição suave: use a transição regrada ou aproxime as estações vizinhas.");
    return l;
  };
  // painel da ponta: o último id, que continua o mesmo ao pôr estações no meio
  const ultima = secoes.length - 1;
  const l = metade(igual);
  nomear(l.faces[0], ultima, false);
  ponta(l.fim, false);
  const desvio = desvioDaPlanta(l.faces[0], secoes);
  const dv = measureVolume(l.solido) / (p.inteira ? teorico / 2 : teorico) - 1;
  if (secoes.length > 2) {
    const n = (v: number, casas: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
    avisos.push(`Transição suave: a forma pode sair da planta da tabela. Aqui os bordos passam a até ${n(desvio, 2)} mm das retas entre as estações e o volume muda ${dv > 0 ? "+" : ""}${n(100 * dv, 1)} %.`);
  }
  if (!p.inteira) {
    raiz(l.inicio);
    return { solido: l.solido, faces, avisos };
  }
  const e = metade(espelho);
  nomear(e.faces[0], ultima, true);
  ponta(e.fim, true);
  const solido = l.solido.clone().fuse(e.solido.clone()) as Shape3D;
  if (listarSolidos(solido).length !== 1) throw new Error("Não foi possível unir as duas metades da asa na raiz.");
  return { solido, faces, avisos };
}

/** Maior distância (mm) dos bordos de ataque e de fuga da asa suave às retas entre as estações. */
function desvioDaPlanta(faces: Face[], secoes: SecaoAsa[]): number {
  const n = secoes[0].extradorso.length - 1;
  let pior = 0;
  for (const [face, k] of [[faces[0], 0], [faces[0], n], [faces[faces.length - 1], n]] as [Face, number][]) {
    const nas = secoes.map((s) => (face === faces[0] ? s.extradorso : s.intradorso)[k]);
    const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // a aresta do bordo é a que liga o ponto da raiz ao da ponta
    const e = face.clone().edges.find((x) => {
      const [a, b] = [pt(x.startPoint), pt(x.endPoint)], r = nas[0], t = nas[nas.length - 1];
      return Math.min(d(a, r) + d(b, t), d(a, t) + d(b, r)) < 1e-3;
    });
    if (!e) continue;
    for (let i = 1; i < 40; i++) {
      const q = pt(e.pointAt(i / 40));
      pior = Math.max(pior, Math.min(...nas.slice(1).map((b, j) => {
        const a = nas[j], ab = b.map((v, h) => v - a[h]), L2 = ab.reduce((s, v) => s + v * v, 0);
        const t = Math.max(0, Math.min(1, ab.reduce((s, v, h) => s + v * (q[h] - a[h]), 0) / L2));
        return d(q, a.map((v, h) => v + ab[h] * t) as Vec3);
      })));
    }
  }
  return pior;
}
