// Superfícies móveis da Asa no kernel (docs/funcional/aeronave.md §3.3 e §6). As medidas vêm de
// src/aeronave/superficies.ts; aqui elas viram sólidos: a abertura sai da asa (todas numa operação só) e a parte
// móvel é a interseção da asa inteira com a ferramenta dela, que recua a folga. Cada sólido é conferido pelo volume
// teórico; a superfície que falha sai com o motivo, e a asa e as outras continuam.
// Tudo no sistema local da asa: a pose vem depois, na asa e nas móveis juntas.

import { assembleWire, cast, DistanceQuery, getOC, isShape3D, makeLine, makeThreePointArc, type Face, type Shape3D } from "replicad";
import type { ParamAsa, Vec3 } from "../model";
import { montarAsa, pontaRedonda, type AsaGuiada } from "../aerofolios/asa";
import {
  daAsa, deflexaoOposta, envoltoria, FINURA, giro, paraContas, prefixoSuperficie, prepararSuperficies,
  type Envoltoria, type Falha, type Ferramenta, type Plano, type SuperficiePronta,
} from "../aeronave/superficies";
import type { PapelFenda } from "../aeronave/fenda";
import type { FaceDaAsa, SolidoAsa } from "./asa";
import { volumeFino } from "./avaliar";
import { distancia, pontoNaFace } from "./facesRecurso";
import { ehFatal } from "./regenerar";
import { listarSolidos, listarTopo } from "./topologia";

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const kernel = () => getOC() as unknown as OC;

/** Parte móvel fechada (deflexão 0), pronta para `defletir`. */
export interface MovelFechada {
  id: number;
  /** começo do nome das faces: "flap1", "flap1E" no lado espelhado */
  prefixo: string;
  nome: string;
  espelhada: boolean;
  /** ° deste lado */
  deflexao: number;
  solido: Shape3D;
  faces: FaceDaAsa[];
  geometria: SuperficiePronta;
}

export interface AsaCortada {
  /** asa sem as aberturas; as faces levam os nomes da asa e os dos berços ("flap1:berco") */
  solido: Shape3D;
  faces: FaceDaAsa[];
  moveis: MovelFechada[];
  falhas: Falha[];
  avisos: string[];
}

/** Volume do kernel × teórico: o bom fica a ~0,1 %. */
const TOL_VOLUME = 0.01;

type Mapa = (p: Vec3) => Vec3;

// ---------- ferramentas ----------

interface FerramentaPronta {
  solido: Shape3D;
  /** faces por papel: nariz, revestimento de fora, fim, face de dentro e os dois lados */
  faces: { papel: Papel; face: Face }[];
}
type Papel = PapelFenda | "atras1" | "atras2" | "atras3" | "inicio" | "fim" | "plano";

/** Sólido regrado entre dois contornos de mesmas arestas; `arcos` = onde cada arco começa (início, meio e fim dele). */
function regrado(contornos: [Vec3[], Vec3[]], arcos: number[]): { solido: Shape3D; lados: Face[]; pontas: [Face, Face] } {
  const b = new (kernel().BRepOffsetAPI_ThruSections)(true, true, 1e-6);
  try {
    b.CheckCompatibility(false);
    const fios = contornos.map((c) => {
      const n = c.length, ar = [];
      for (let i = 0; i < n; i++) {
        if (arcos.includes(i)) ar.push(makeThreePointArc(c[i], c[i + 1], c[(i += 1) + 1]));
        else ar.push(makeLine(c[i], c[(i + 1) % n]));
      }
      return assembleWire(ar);
    });
    for (const f of fios) b.AddWire(f.wrapped);
    b.Build();
    const solido = cast(b.Shape());
    if (!isShape3D(solido)) throw new Error("ferramenta sem sólido");
    return {
      solido, lados: fios[0].edges.map((e) => cast(b.GeneratedFace(e.wrapped)) as Face),
      pontas: [cast(b.FirstShape()) as Face, cast(b.LastShape()) as Face],
    };
  } finally {
    b.delete();
  }
}

function solidoFerramenta(p: SuperficiePronta, f: Ferramenta, m: Mapa): FerramentaPronta {
  const { origem, a, e1, e2 } = p.eixo;
  const em = (t: number, [x, y]: [number, number]): Vec3 => m(origem.map((v, i) => v + t * a[i] + x * e1[i] + y * e2[i]) as Vec3);
  const [s0, s1] = f.secoes.map(({ raio, atras, contorno }, i) =>
    (contorno?.pontos ?? [[0, -raio], [-raio, 0], [0, raio], ...atras] as [number, number][]).map((q) => em(f.t[i], q)));
  const trechos = f.secoes[0].contorno?.trechos;
  const r = regrado([s0, s1], trechos ? trechos.filter((x) => x.papel.startsWith("arco")).map((x) => x.i) : [0]);
  const papeis: Papel[] = trechos?.map((x) => x.papel) ?? ["arco", "atras1", "atras2", "atras3"];
  let pronta: FerramentaPronta = {
    solido: r.solido,
    faces: [...r.lados.map((face, i) => ({ papel: papeis[i], face })), { papel: "inicio", face: r.pontas[0] }, { papel: "fim", face: r.pontas[1] }],
  };
  // extensão que cobre a ferramenta inteira, para o meio espaço que tira o que passa do plano comum
  const grande = 4 * Math.max(...f.secoes.flatMap((s) => s.atras.map((q) => Math.hypot(...q)))) + 2 * Math.abs(f.t[1] - f.t[0]);
  for (const pl of f.planos) pronta = apararFerramenta(pronta, pl, grande, m, p);
  return pronta;
}

/** Tira da ferramenta o que passa do plano; a face nova é o lado dela naquela ponta. */
function apararFerramenta(f: FerramentaPronta, { n, d }: Plano, L: number, m: Mapa, p: SuperficiePronta): FerramentaPronta {
  const o = p.eixo.origem, k = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] - d;
  const c = o.map((v, i) => v - k * n[i]) as Vec3;
  // dois eixos no plano
  const u0: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], pu = u0[0] * n[0] + u0[1] * n[1] + u0[2] * n[2];
  let u = u0.map((v, i) => v - pu * n[i]) as Vec3;
  const lu = Math.hypot(...u);
  u = u.map((v) => v / lu) as Vec3;
  const w: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const quadro = (h: number) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => m(c.map((v, i) => v + L * (x * u[i] + y * w[i]) - h * n[i]) as Vec3));
  const meio = regrado([quadro(0), quadro(L)], []);
  const { solido, historia, soltar } = operar("BRepAlgoAPI_Cut", [f.solido], [meio.solido]);
  try {
    const faces = [...f.faces.flatMap(({ papel, face }) => historia(face).map((x) => ({ papel, face: x }))), ...historia(meio.pontas[0]).map((face) => ({ papel: "plano" as const, face }))];
    return { solido, faces };
  } finally {
    soltar();
  }
}

// ---------- booleanas ----------

/** Uma operação só, com listas; `historia(face)` = o que a face virou no resultado (vazio = sumiu). Chamar `soltar` no fim. */
function operar(classe: "BRepAlgoAPI_Cut" | "BRepAlgoAPI_Common", a: Shape3D[], b: Shape3D[]) {
  const oc = kernel(), op = new oc[classe](), args = new oc.NCollection_List_TopoDS_Shape(), ferr = new oc.NCollection_List_TopoDS_Shape();
  a.forEach((s) => args.Append(s.wrapped));
  b.forEach((s) => ferr.Append(s.wrapped));
  op.SetArguments(args);
  op.SetTools(ferr);
  op.SetNonDestructive(true);
  op.Build();
  args.delete();
  ferr.delete();
  const solido = cast(op.Shape()) as Shape3D, doResultado = listarTopo(solido, "face");
  const historia = (f: Face): Face[] => {
    if (op.IsDeleted(f.wrapped)) return [];
    const l = op.Modified(f.wrapped), out: Face[] = [];
    // a lista não tem iterador no kernel do navegador: tira da frente
    while (l.Size()) {
      out.push(cast(l.First()) as Face);
      l.RemoveFirst();
    }
    l.delete();
    // devolve as faces do próprio resultado, com a orientação delas
    return (out.length ? out : [f]).flatMap((x) => doResultado.filter((y) => y.isSame(x)).slice(0, 1));
  };
  // sem o Clear, cada booleana prende memória do kernel mesmo apagada
  const soltar = () => {
    op.Clear();
    op.delete();
  };
  return { solido, historia, soltar };
}

function valido(s: Shape3D): boolean {
  const an = new (kernel().BRepCheck_Analyzer)(s.wrapped, true, false, false);
  try {
    return an.IsValid(s.wrapped) as boolean;
  } finally {
    an.delete();
  }
}

/** Leva sólido e faces juntos pela matriz 3 × 4. */
function mover(s: Shape3D, faces: FaceDaAsa[], M: number[][]): { solido: Shape3D; faces: FaceDaAsa[] } {
  const oc = kernel(), t = new oc.gp_Trsf();
  t.SetValues(...M.flat());
  const loc = new oc.TopLoc_Location(t);
  const x = (f: { wrapped: any }) => cast(f.wrapped.Moved(loc, false)); // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    return { solido: x(s) as Shape3D, faces: faces.map((f) => ({ ...f, face: x(f.face) as Face })) };
  } finally {
    loc.delete();
    t.delete();
  }
}

/** Cópia espelhada no plano da raiz (a localização não aceita espelho: a geometria é refeita). */
function espelhar(s: Shape3D, faces: FaceDaAsa[], vertical: boolean): { solido: Shape3D; faces: FaceDaAsa[] } {
  const oc = kernel(), t = new oc.gp_Trsf(), o = new oc.gp_Pnt(0, 0, 0), d = vertical ? new oc.gp_Dir(0, 1, 0) : new oc.gp_Dir(0, 0, 1), e = new oc.gp_Ax2(o, d);
  t.SetMirror(e);
  const b = new oc.BRepBuilderAPI_Transform(s.wrapped, t, true, false);
  try {
    return { solido: cast(b.Shape()) as Shape3D, faces: faces.map((f) => ({ ...f, face: cast(b.ModifiedShape(f.face.wrapped)) as Face })) };
  } finally {
    for (const x of [b, e, d, o, t]) x.delete();
  }
}

// ---------- asa suave ----------

/** A asa suave inteira une as metades por booleana e entrega faces soltas do sólido: troca cada uma pelas do sólido que
 *  estão nela, para a história do corte as achar. */
function facesNoSolido(asa: SolidoAsa): FaceDaAsa[] {
  const doSolido = listarTopo(asa.solido, "face") as Face[], no = (f: Face) => doSolido.some((x) => x.isSame(f));
  if (asa.faces.every((f) => no(f.face))) return asa.faces;
  const semNome = doSolido.filter((x) => !asa.faces.some((f) => f.face.isSame(x))).map((face) => ({ face, p: pontoNaFace(face) }));
  return asa.faces.flatMap((f) => {
    if (no(f.face)) return [f];
    const q = new DistanceQuery(f.face);
    try {
      return semNome.filter(({ p }) => p && distancia(q, p) < 1e-3).map(({ face }) => ({ ...f, face }));
    } finally {
      q.delete();
    }
  });
}

/** Seções lidas da própria superfície: a suave não é reta entre as estações. */
function envoltoriaSuave(p: ParamAsa, m: ReturnType<typeof montarAsa>, asa: SolidoAsa): Envoltoria {
  const ultima = m.estacoes[m.estacoes.length - 1].nome, c = paraContas({ vertical: p.vertical, lado: m.lado });
  const nos = m.nos.flatMap((u, i) => (i ? Array.from({ length: FINURA }, (_, k) => m.nos[i - 1] + ((u - m.nos[i - 1]) * (k + 1)) / FINURA) : [u]));
  const N = 48, n = nos.length - 1;
  const ler = (k: string, raiz: Vec3[]): Vec3[][] => {
    const face = asa.faces.find((f) => f.entidade === `${k}${ultima}`)?.face as Face;
    const oc = kernel(), sup = oc.BRep_Tool.Surface(face.wrapped), { uMin, uMax, vMin, vMax } = face.UVBounds;
    const em = (u: number, v: number): Vec3 => {
      const q = sup.Value(u, v), r = c([q.X(), q.Y(), q.Z()]);
      q.delete();
      return r;
    };
    const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // u ao longo do perfil e v na envergadura; qualquer um dos dois pode vir ao contrário
    const [ua, ub] = [[uMin, uMax], [uMax, uMin]].find(([u]) => [vMin, vMax].some((v) => d(em(u, v), raiz[0]) < 1e-3)) ?? [uMin, uMax];
    const [va, vb] = d(em(ua, vMin), raiz[0]) < 1e-3 ? [vMin, vMax] : [vMax, vMin];
    const linhas = Array.from({ length: N + 1 }, (_, i) => nos.map((t) => em(ua + (ub - ua) * t, va + ((vb - va) * i) / N)));
    sup.delete();
    return linhas;
  };
  const ext = ler("extradorso", m.secoes[0].extradorso.map(c)), int = ler("intradorso", m.secoes[0].intradorso.map(c));
  const s = ext.map((l) => l[0][2]);
  // a leitura só serve se cada linha for mesmo uma seção plana, na mesma posição nos dois lados
  if (ext.some((l, i) => Math.abs(l[n][2] - s[i]) > 1e-3 || Math.abs(int[i][0][2] - s[i]) > 1e-3 || (i && s[i] <= s[i - 1]))) {
    throw new Error("A transição suave desta asa não deixa posicionar superfícies: use a transição regrada.");
  }
  return { s, ext, int };
}

// ---------- superfícies ----------

const DE_FENDA: Record<Exclude<PapelFenda, "arco">, [string, string]> = {
  teto: ["teto", "o teto da fenda"], degrau: ["labio", "a borda do lábio"], arcoFora: ["bercoFrente", "o berço da frente"], tetoFora: ["tetoFrente", "o teto da frente"], degrauFora: ["labioFrente", "a borda do lábio da frente"],
  ar: ["fora", "a face de fora"],
};
type Nomes = Record<Papel, [string, string]>;
const PAPEL_MOVEL = {
  arco: ["nariz", "o nariz"], atras1: ["dentro", "a face de dentro"], atras2: ["fim", "a face de trás"], atras3: ["dentro", "a face de dentro"],
  inicio: ["ladoRaiz", "o lado da raiz"], fim: ["ladoPonta", "o lado da ponta"], plano: ["lado", "o lado"],
  ...DE_FENDA,
} as Nomes;
const PAPEL_ASA = {
  arco: ["berco", "o berço"], atras1: ["teto", "o teto da abertura"], atras2: ["fundo", "o fundo da abertura"], atras3: ["teto", "o teto da abertura"],
  inicio: ["paredeRaiz", "a parede do lado da raiz"], fim: ["paredePonta", "a parede do lado da ponta"], plano: ["parede", "a parede"],
  ...DE_FENDA,
} as Nomes;

/** Faces da ferramenta que ficaram no resultado, com o nome da superfície. */
function nomear(p: SuperficiePronta, f: FerramentaPronta, pl: Plano[], historia: (f: Face) => Face[], tabela: typeof PAPEL_ASA, esp: boolean): FaceDaAsa[] {
  // o plano comum fica do lado da raiz se aponta para a ponta
  const planos = [...pl];
  return f.faces.flatMap(({ papel, face }) => {
    let q = papel;
    if (papel === "plano") q = (planos.shift() as Plano).n[2] > 0 ? "inicio" : "fim";
    const [nome, rotulo] = tabela[q];
    return historia(face).map((x) => ({ entidade: `${prefixoSuperficie(p.sup, esp)}:${nome}`, face: x, rotulo: `${rotulo} do ${p.nome}${esp ? " (lado espelhado)" : ""}` }));
  });
}

const FALHOU = "o kernel não conseguiu cortar a asa neste trecho. Mude um pouco o trecho, a corda ou a folga.";

/** Corta a asa (sem pose, como saiu de `solidoAsa`) e devolve as móveis fechadas. Falha de uma não derruba as outras. */
export function cortarAsa(p: ParamAsa, asa: SolidoAsa, guiada?: AsaGuiada): AsaCortada {
  const lista = p.superficies ?? [];
  const inteira: AsaCortada = { solido: asa.solido, faces: asa.faces, moveis: [], falhas: [], avisos: [] };
  if (!lista.length) return inteira;
  const daAsaInteira = facesNoSolido(asa), m = montarAsa(p, guiada), eixos = { vertical: p.vertical, lado: m.lado };
  const env = p.transicao === "suave" && m.secoes.length > 2 ? envoltoriaSuave(p, m, asa) : envoltoria(p, m);
  const lados: { esp: boolean; mapa: Mapa }[] = [{ esp: false, mapa: daAsa(eixos) }];
  if (p.inteira) lados.push({ esp: true, mapa: daAsa({ ...eixos, lado: -m.lado as 1 | -1 }) });
  // a ponta arredondada soma até isto ao volume das superfícies que chegam nela
  const redonda = p.ponta === "arredondada" ? pontaRedonda(m, p).volume : 0;
  const antes = volumeFino(asa.solido), noKernel: Falha[] = [];
  const confere = (v: number, teorico: number, sobra: number) => v > (1 - TOL_VOLUME) * teorico && v < (1 + TOL_VOLUME) * teorico + sobra;
  let aceitas = lista;

  const tentar = (prontas: SuperficiePronta[]): Pick<AsaCortada, "solido" | "faces" | "moveis"> => {
    const moveis: MovelFechada[] = [];
    for (const s of prontas) {
      if (s.fixa) continue;
      const f = solidoFerramenta(s, s.movel, lados[0].mapa), { solido, historia, soltar } = operar("BRepAlgoAPI_Common", [asa.solido], [f.solido]);
      const pf = prefixoSuperficie(s.sup);
      let corpos: Shape3D[], faces: FaceDaAsa[];
      try {
        corpos = listarSolidos(solido);
        const na = s.sup.ate > env.s[env.s.length - 1] - 0.02 ? redonda : 0;
        if (corpos.length !== 1 || !valido(corpos[0]) || !confere(volumeFino(corpos[0]), s.volumeMovel, na)) throw new Error(FALHOU);
        faces = [
          ...daAsaInteira.flatMap((x) => historia(x.face).map((face) => ({ entidade: `${pf}:${x.entidade}`, face, rotulo: `${x.rotulo} do ${s.nome}` }))),
          ...nomear(s, f, s.movel.planos, historia, PAPEL_MOVEL, false),
        ];
      } finally {
        soltar();
      }
      const base = { id: s.sup.id, nome: s.nome, geometria: s };
      moveis.push({ ...base, prefixo: pf, espelhada: false, deflexao: s.sup.deflexao, solido: corpos[0], faces });
      if (!p.inteira) continue;
      const e = espelhar(corpos[0], faces, p.vertical), pe = prefixoSuperficie(s.sup, true);
      moveis.push({
        ...base, prefixo: pe, espelhada: true, deflexao: deflexaoOposta(s.sup), solido: e.solido,
        faces: e.faces.map((x) => ({ ...x, entidade: x.entidade.replace(pf, pe), rotulo: `${x.rotulo} (lado espelhado)` })),
      });
    }
    const ferr = prontas.flatMap((s) => lados.map((l) => ({ s, l, f: solidoFerramenta(s, s.abertura, l.mapa) })));
    const { solido, historia, soltar } = operar("BRepAlgoAPI_Cut", [asa.solido], ferr.map((x) => x.f.solido));
    try {
      const corpos = listarSolidos(solido);
      const sai = prontas.reduce((v, s) => v + s.volumeAbertura, 0) * lados.length;
      const tirado = antes - (corpos.length ? volumeFino(solido) : 0);
      const na = prontas.some((s) => s.sup.ate > env.s[env.s.length - 1] - 0.02) ? redonda * lados.length : 0;
      if (corpos.length > 1) throw new Error("a abertura separa a asa em mais de uma parte. Diminua a corda ou o trecho.");
      if (corpos.length !== 1 || !valido(corpos[0]) || !confere(tirado, sai, na)) throw new Error(FALHOU);
      const faces = [
        ...daAsaInteira.flatMap((x) => historia(x.face).map((face) => ({ ...x, face }))),
        ...ferr.flatMap(({ s, l, f }) => nomear(s, f, s.abertura.planos, historia, PAPEL_ASA, l.esp)),
      ];
      return { solido: corpos[0], faces, moveis };
    } finally {
      soltar();
    }
  };

  for (;;) {
    const { prontas, falhas } = prepararSuperficies(env, aceitas, p.inteira);
    const fim = (r: Pick<AsaCortada, "solido" | "faces" | "moveis">): AsaCortada => ({ ...r, falhas: [...falhas, ...noKernel], avisos: prontas.flatMap((s) => s.avisos) });
    if (!prontas.length) return fim(inteira);
    try {
      return fim(tentar(prontas));
    } catch (erro) {
      if (ehFatal(erro)) throw erro;
      // qual delas? cada uma sozinha; se todas passam sozinhas, a última é a que não cabe com as outras
      const motivo = (s: SuperficiePronta[]) => {
        try {
          return void tentar(s);
        } catch (e) {
          if (ehFatal(e)) throw e;
          return e instanceof Error ? e.message : FALHOU;
        }
      };
      let ruins = prontas.length > 1 ? prontas.flatMap((s) => { const e = motivo([s]); return e ? [{ s, e }] : []; }) : [{ s: prontas[0], e: erro instanceof Error ? erro.message : FALHOU }];
      if (!ruins.length) ruins = [{ s: prontas[prontas.length - 1], e: "não foi possível cortá-la junto com as outras superfícies desta asa." }];
      for (const { s, e } of ruins) noKernel.push({ id: s.sup.id, nome: s.nome, motivo: `${s.nome[0].toUpperCase()}${s.nome.slice(1)}: ${e}` });
      aceitas = aceitas.filter((s) => !ruins.some((r) => r.s.sup === s));
    }
  }
}

/** A móvel girada em torno da articulação; só muda a localização (≈ 1 ms). */
export function defletir(p: Pick<ParamAsa, "vertical">, x: MovelFechada, lado: 1 | -1 = 1, deflexao = x.deflexao): { solido: Shape3D; faces: FaceDaAsa[] } {
  if (!deflexao) return { solido: x.solido, faces: x.faces };
  const e = { vertical: p.vertical, lado: (x.espelhada ? -lado : lado) as 1 | -1 }, ida = paraContas(e), volta = daAsa(e);
  // a matriz das contas levada ao sistema da asa: coluna por coluna
  const G = giro(x.geometria, deflexao);
  const f = (q: Vec3): Vec3 => volta(G.map((l) => l[0] * ida(q)[0] + l[1] * ida(q)[1] + l[2] * ida(q)[2] + l[3]) as Vec3);
  const o = f([0, 0, 0]), col = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).map((v) => f(v).map((c, i) => c - o[i]));
  return mover(x.solido, x.faces, [0, 1, 2].map((i) => [col[0][i], col[1][i], col[2][i], o[i]]));
}
