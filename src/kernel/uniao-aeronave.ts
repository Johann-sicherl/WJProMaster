// União da Aeronave (docs/funcional/aeronave.md §3.4 a §3.7 e §6, A12): asas, caudas, fuselagens e carenagens, já
// prontas e na posição, viram um sólido só, com volume, massa, centro de gravidade e exportação. As partes que entram
// não são alteradas: se a união falha, continuam servindo separadas.
//
// Ordem que o kernel aceita: tirar de cada asa os trechos das carenagens, aparar o par espelhado em Z = 0 e unir tudo
// numa operação só. "Válido" não basta (§3.7): a união é comparada com as partes por retas, sem booleana, e o que
// faltar diz qual parte não entrou.

import { cast, getOC, makeBox, type Face, type Shape3D } from "replicad";
import { areaDaMalha, compararPorRetas, faltasDaUniao, limites, stlBinario, stlPorRegiao, toleranciaStl, type GrupoStl, type MalhaDeTriangulos } from "../aeronave/uniao";
import type { Vec3 } from "../model";
import { volumeCentro } from "./avaliar";
import { tirarTrecho, type TrechoDaAsa } from "./carenagem";
import { juntar } from "./partes";
import { ehFatal } from "./regenerar";
import { indicesDasFaces, listarSolidos, listarTopo } from "./topologia";

/** Face com nome, como sai do motor da parte. */
export interface FaceNomeada { entidade: string; rotulo: string; face: Face }

export interface ParteDaUniao {
  /** `id` do recurso na árvore: começo do nome das faces */
  id: string;
  /** nome na árvore, usado nos avisos */
  nome: string;
  tipo: "fuselagem" | "asa" | "carenagem" | "movel";
  /** um sólido, ou o conjunto dos dois de `espelhar` (o segundo é a cópia) */
  solido: Shape3D;
  /** sem elas, a união sai com as faces ligadas só à parte (o registro de nomes da reconstrução as reconhece pela posição) */
  faces?: FaceNomeada[];
  /** asa com `espelhar` */
  espelhada?: boolean;
  /** carenagem: a asa a que pertence e o que ela substitui (`SolidoCarenagem.trechos`) */
  asa?: string;
  trechos?: TrechoDaAsa[];
  /** superfície móvel: fica fora da união, a menos que a versão seja a de simulação */
  unir?: boolean;
}

export interface FaceDaUniao {
  /** `id` da parte */
  parte: string;
  /** o nome que a face tinha na parte; ausente se a parte veio sem nomes */
  entidade?: string;
  rotulo?: string;
  face: Face;
}

export interface AeronaveUnida {
  solido: Shape3D;
  /** todas as faces do sólido, na ordem de `listarTopo` */
  faces: FaceDaUniao[];
  /** superfícies que ficaram fora da união, cada uma um corpo */
  moveis: { parte: string; solido: Shape3D }[];
  /** mm³ e mm, com as móveis */
  volume: number;
  centro: Vec3;
  /** maior medida (mm), pela malha */
  maior: number;
  avisos: string[];
}

/** A união não saiu; `partes` = as que causaram, para a árvore marcar. */
export class ErroUniao extends Error {
  constructor(mensagem: string, readonly partes: string[]) {
    super(mensagem);
  }
}

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const nucleo = () => getOC() as unknown as OC;

/** Corpo que vai para a booleana, com a parte de onde veio. */
interface Corpo { parte: ParteDaUniao; solido: Shape3D; faces: FaceDaUniao[]; copia: boolean }

const valido = (s: Shape3D): boolean => {
  const an = new (nucleo().BRepCheck_Analyzer)(s.wrapped, true, false, false);
  try {
    return an.IsValid(s.wrapped) as boolean;
  } finally {
    an.delete();
  }
};

/** Malha solta do kernel, que não fica presa na forma (≈ 2 MB por parte a cada vez). */
function malhar(s: Shape3D, tolerancia: number) {
  const m = s.mesh({ tolerance: tolerancia, angularTolerance: 15 });
  nucleo().BRepTools.Clean(s.wrapped, true);
  return { vertices: m.vertices, triangulos: m.triangles, grupos: m.faceGroups };
}

/** Booleana sem tocar nas entradas, com as faces seguidas pela história da operação. */
function operar(classe: "BRepAlgoAPI_Fuse" | "BRepAlgoAPI_Common", a: Shape3D[], b: Shape3D[], faces: FaceDaUniao[]): { solido: Shape3D; faces: FaceDaUniao[] } {
  const oc = nucleo(), mk = new oc[classe](), passo = new oc.Message_ProgressRange();
  const [A, B] = [a, b].map((l) => {
    const q = new oc.NCollection_List_TopoDS_Shape();
    for (const s of l) q.Append(s.wrapped);
    return q;
  });
  try {
    mk.SetArguments(A);
    mk.SetTools(B);
    mk.SetNonDestructive(true);
    mk.SetRunParallel(false);
    mk.Build(passo);
    if (!mk.IsDone() || mk.HasErrors()) throw new Error("booleana");
    const forma = mk.Shape(), solido = cast(forma) as Shape3D;
    forma.delete();
    const seguidas = faces.flatMap((f) => {
      if (mk.IsDeleted(f.face.wrapped)) return [];
      const l = mk.Modified(f.face.wrapped), novas: FaceDaUniao[] = [];
      for (; l.Size(); l.RemoveFirst()) {
        const x = l.First();
        novas.push({ ...f, face: cast(x) as Face });
        x.delete();
      }
      l.delete();
      return novas.length ? novas : [f];
    });
    return { solido, faces: seguidas };
  } finally {
    // sem o Clear, cada booleana prende ≈ 13 MB no kernel mesmo apagada
    mk.Clear();
    for (const x of [mk, A, B, passo]) x.delete();
  }
}

/** Todas as faces do corpo, com o nome das que o têm. */
function facesDoCorpo(p: ParteDaUniao, solido: Shape3D): FaceDaUniao[] {
  const todas = listarTopo(solido, "face"), saida = todas.map((face): FaceDaUniao => ({ parte: p.id, face }));
  for (const f of p.faces ?? []) {
    const [i] = indicesDasFaces(todas, [f.face]);
    if (i !== undefined) Object.assign(saida[i], { entidade: f.entidade, rotulo: f.rotulo });
  }
  return saida;
}

const lista = (nomes: string[]) => (nomes.length < 2 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`);
const nomesDe = (ps: ParteDaUniao[]) => [...new Set(ps)].map((p) => p.nome);
const falha = (ps: ParteDaUniao[], porque: string, saida: string) => new ErroUniao(`União da aeronave: ${porque}: ${lista(nomesDe(ps))}. ${saida}`, [...new Set(ps)].map((p) => p.id));
const naoUniu = (ps: ParteDaUniao[]) => falha(ps, "o kernel não conseguiu unir às outras partes", "Mude um pouco a posição ou as medidas.");

/** Cópia do corpo com as mesmas faces: o corte de `tirarTrecho` mexe nas tolerâncias da asa que recebe. */
function copiar(c: Corpo): Pick<Corpo, "solido" | "faces"> {
  const oc = nucleo(), nula = new oc.TopLoc_Location(), posicao = c.solido.wrapped.Location(), sem = c.solido.wrapped.Located(nula, false);
  // pelo texto a posição perderia casas: vai à parte. A ordem das faces é a mesma
  const lido = oc.BRepToolsWrapper.Read(oc.BRepToolsWrapper.Write(sem)), forma = lido.Located(posicao, false);
  try {
    const solido = cast(forma) as Shape3D, faces = listarTopo(solido, "face");
    return { solido, faces: c.faces.map((f, i) => ({ ...f, face: faces[i] })) };
  } finally {
    for (const x of [forma, lido, sem, posicao, nula]) x.delete();
  }
}

/** Une os corpos; null se o kernel falhou ou devolveu um sólido inválido. */
function tentar(corpos: Corpo[]): { solido: Shape3D; faces: FaceDaUniao[] } | null {
  try {
    const r = operar("BRepAlgoAPI_Fuse", [corpos[0].solido], corpos.slice(1).map((c) => c.solido), corpos.flatMap((c) => c.faces));
    return valido(r.solido) ? r : null;
  } catch (e) {
    if (ehFatal(e)) throw e;
    return null;
  }
}

/** Primeiro corpo com que a união deixa de sair, por bisseção na ordem em que eles entram. */
function culpado(corpos: Corpo[]): Corpo {
  let [bom, ruim] = [1, corpos.length];
  while (ruim - bom > 1) {
    const meio = (bom + ruim) >> 1;
    if (tentar(corpos.slice(0, meio))) bom = meio;
    else ruim = meio;
  }
  return corpos[ruim - 1];
}

/** Metade do espaço do lado `sinal` de Z = 0. */
const meioEspaco = (sinal: 1 | -1, M: number) => makeBox([-M, -M, sinal > 0 ? 0 : -M], [M, M, sinal > 0 ? M : 0]) as Shape3D;

/**
 * Une as partes prontas da aeronave. Recusa é `ErroUniao`, que diz qual parte não uniu; nenhuma parte é alterada.
 * Superfície móvel fica fora, a menos que venha com `unir` (versão de simulação).
 */
export function unirAeronave(partes: ParteDaUniao[]): AeronaveUnida {
  const fixas = partes.filter((p) => p.tipo !== "movel" || p.unir), avisos: string[] = [];
  const moveis = partes.filter((p) => !fixas.includes(p)).flatMap((p) => listarSolidos(p.solido).map((solido) => ({ parte: p.id, solido })));
  if (!fixas.length) throw new ErroUniao("A aeronave não tem partes para unir.", []);
  // fuselagem primeiro: é o argumento da booleana, e a bisseção parte dela
  const ordem = ["fuselagem", "asa", "carenagem", "movel"];
  const inteiros = [...fixas].sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo)).flatMap((parte) =>
    listarSolidos(parte.solido).map((solido, i): Corpo => ({ parte, solido, faces: facesDoCorpo(parte, solido), copia: !!parte.espelhada && i > 0 })));
  const sem = fixas.filter((p) => !inteiros.some((c) => c.parte === p));
  if (sem.length) throw falha(sem, "sem sólido para unir", "Corrija a parte ou suprima-a.");

  // tamanho pela malha grossa: a caixa do kernel leva até 1,4 s na pele da fuselagem
  const grossa = inteiros.map((c) => malhar(c.solido, 1)), caixa = limites(grossa), maior = Math.max(...caixa.max.map((x, k) => x - caixa.min[k]));
  // a mesma fração em qualquer escala: a conferência não muda com o tamanho
  const tol = maior / 5000, malhas: MalhaDeTriangulos[] = inteiros.map((c) => malhar(c.solido, tol)), M = 4 * Math.max(...caixa.min.map(Math.abs), ...caixa.max.map(Math.abs));

  let aparou = false;
  const preparar = (aparar: boolean) => inteiros.map((c, i): Corpo => {
    if (c.parte.tipo !== "asa") return c;
    const trechos = partes.filter((p) => p.tipo === "carenagem" && p.asa === c.parte.id).flatMap((p) => p.trechos ?? []).filter((t) => t.espelhado === c.copia);
    let r: Pick<Corpo, "solido" | "faces"> = c;
    try {
      if (trechos.length) {
        const x = copiar(c);
        r = tirarTrecho(x.solido, x.faces, trechos);
      }
      const { min, max } = limites([malhas[i]]);
      if (aparar && c.parte.espelhada && min[2] < -1e-6 && max[2] > 1e-6) {
        aparou = true;
        r = operar("BRepAlgoAPI_Common", [r.solido], [meioEspaco(min[2] + max[2] > 0 ? 1 : -1, M)], r.faces);
      }
    } catch (e) {
      if (ehFatal(e)) throw e;
      throw falha([c.parte], "o kernel não conseguiu abrir o lugar da carenagem", "Mude um pouco a posição ou o tamanho da carenagem.");
    }
    return { ...c, ...r };
  }).filter((c) => listarSolidos(c.solido).length);

  const areas = malhas.map(areaDaMalha);
  const conferir = (u: Shape3D): ParteDaUniao[] => {
    const m = malhar(u, tol);
    // na envergadura e na altura: asa e deriva são finas numa delas
    const rs = ([1, 2] as const).map((eixo) => faltasDaUniao(compararPorRetas(malhas, m, eixo), areas, tol));
    const ruins = [...new Set(rs.flatMap((r) => r.partes))].map((i) => inteiros[i].parte);
    return ruins.length || !rs.some((r) => r.sobra) ? ruins : fixas;
  };

  const unir = (corpos: Corpo[]) => {
    const r = corpos.length === 1 ? corpos[0] : tentar(corpos);
    if (!r) throw naoUniu([culpado(corpos).parte]);
    const solidos = listarSolidos(r.solido);
    if (solidos.length !== 1) {
      const volumes = solidos.map((s) => volumeCentro(s).volume), principal = listarTopo(solidos[volumes.indexOf(Math.max(...volumes))], "face");
      const soltas = fixas.filter((p) => { const l = r.faces.filter((f) => f.parte === p.id).map((f) => f.face); return indicesDasFaces(principal, l).length < l.length; });
      throw falha(soltas, "sem contato com as outras partes", "Aproxime até uma entrar na outra.");
    }
    const ruins = conferir(solidos[0]);
    if (ruins.length) throw naoUniu(ruins);
    return { solido: solidos[0], faces: r.faces };
  };

  let r: ReturnType<typeof unir>;
  try {
    r = unir(preparar(true));
  } catch (e) {
    // par que se cruza longe da linha de centro: aparar em Z = 0 tira um pedaço que é só dele
    if (!aparou || ehFatal(e)) throw e;
    r = unir(preparar(false));
  }
  const todas = listarTopo(r.solido, "face"), faces: (FaceDaUniao | undefined)[] = todas.map(() => undefined);
  for (const f of r.faces) {
    const [i] = indicesDasFaces(todas, [f.face]);
    if (i !== undefined) faces[i] ??= f;
  }
  const perdidas = faces.filter((f) => !f).length;
  if (perdidas) avisos.push(`União: ${perdidas} face${perdidas > 1 ? "s ficaram" : " ficou"} sem o nome da parte de origem.`);
  const medidas = [r.solido, ...moveis.map((m) => m.solido)].map(volumeCentro), volume = medidas.reduce((s, m) => s + m.volume, 0);
  return {
    solido: r.solido, faces: faces.map((f, i) => f ?? { parte: fixas[0].id, face: todas[i] }), moveis, volume, maior, avisos,
    centro: [0, 1, 2].map((k) => medidas.reduce((s, m) => s + m.volume * m.centro[k], 0) / volume) as Vec3,
  };
}

/** Massa em gramas; densidade em g/cm³, como nos materiais da Peça. */
export const massaDaAeronave = (a: Pick<AeronaveUnida, "volume">, densidade: number) => (a.volume / 1000) * densidade;

// ---------- exportação ----------

/** STEP com a união e as móveis, um sólido cada, e os `outros` corpos da peça. */
export function stepDaAeronave(a: AeronaveUnida, outros: Shape3D[] = []): Blob {
  // `juntar` copia as referências: `makeCompound` apaga as formas que recebe
  const forma = juntar([a.solido, ...a.moveis.map((m) => m.solido), ...outros]);
  try {
    return forma.blobSTEP();
  } finally {
    if (forma !== a.solido) forma.delete();
  }
}

/** Triângulos por parte: as faces da união de cada uma, e cada móvel. */
function grupos(a: AeronaveUnida, nomes: Map<string, string>, tolerancia: number): GrupoStl[] {
  const m = malhar(a.solido, tolerancia), donas = new Map(a.faces.map((f) => [f.face.hashCode, f.parte])), por = new Map<string, number[]>();
  for (const g of m.grupos) {
    const id = donas.get(g.faceId)!, l = por.get(id) ?? por.set(id, []).get(id)!;
    for (let i = g.start; i < g.start + g.count; i++) l.push(m.triangulos[i]);
  }
  const nome = (id: string) => nomes.get(id) ?? id;
  return [
    ...[...por].map(([id, triangulos]): GrupoStl => ({ nome: nome(id), vertices: m.vertices, triangulos })),
    ...a.moveis.map((x): GrupoStl => ({ nome: nome(x.parte), ...malhar(x.solido, tolerancia) })),
  ];
}

/** Maior medida (mm) dos sólidos juntos, pela malha: a caixa do kernel em superfície livre pode sair folgada. */
export function maiorMedida(solidos: Shape3D[]): number {
  const { min, max } = limites(solidos.map((s) => malhar(s, 1)));
  return Math.max(...max.map((x, k) => x - min[k]));
}

/** Corpo que sai no STL com a tolerância dele. */
export interface CorpoStl { solido: Shape3D; tolerancia: number }

/** STL binário de corpos separados, cada um na tolerância dele. */
export function stlDeCorpos(corpos: CorpoStl[], antes: GrupoStl[] = []): Blob {
  return new Blob([stlBinario([...antes, ...corpos.map((c): GrupoStl => ({ nome: "", ...malhar(c.solido, c.tolerancia) }))])], { type: "application/sla" });
}

/** STL binário da união com as móveis. Sem `tolerancia`, a de `toleranciaStl`; os `outros` corpos da peça têm a deles. */
export function stlDaAeronave(a: AeronaveUnida, tolerancia = toleranciaStl(a.maior), outros: CorpoStl[] = []): Blob {
  return stlDeCorpos(outros, grupos(a, new Map(), tolerancia));
}

/** STL em texto com uma região por parte, para programas de escoamento. `nomes`: `id` da parte → nome da região. */
export function stlDeSimulacao(a: AeronaveUnida, nomes: Map<string, string>, tolerancia = toleranciaStl(a.maior)): Blob {
  return new Blob(stlPorRegiao(grupos(a, nomes, tolerancia)), { type: "model/stl" });
}
