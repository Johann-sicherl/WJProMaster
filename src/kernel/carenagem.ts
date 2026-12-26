// Carenagem no kernel (docs/funcional/aeronave.md §3.1 e §4.2): as superfícies calculadas em
// src/aeronave/carenagem.ts viram faces, costuradas com os dois planos que as fecham. Cada junção é um sólido que
// entra no lugar do trecho da asa junto à fuselagem (`tirarTrecho`) e termina dentro dela.
// Todo sólido é conferido: válido, corpo único e volume contra a conta sem kernel.

import { assembleWire, cast, getOC, makeBox, makeFace, Shell, type Face, type Shape3D } from "replicad";
import type { AsaGuiada } from "../aerofolios/asa";
import { calcularCarenagem, ForaDaFuselagem, leitorRegrado, poseDaAsa, poseEspelhada, type Juncao, type Retalho } from "../aeronave/carenagem";
import type { FeatureCarenagem, FeatureFuselagem, Pose } from "../aeronave/tipos";
import type { ParamAsa } from "../model";
import { volumeFino } from "./avaliar";
import { posicionar } from "./pose";
import { listarSolidos } from "./topologia";

export interface FaceDaCarenagem {
  /** cima, baixo, fuga (só com o bordo de fuga aberto) · encosto = plano comum com a asa · dentro, dentroCima,
   *  dentroBaixo, dentroFuga = dentro da fuselagem · sufixos: E = lado −Z da asa, 2 = segunda fuselagem, M = asa espelhada */
  entidade: string;
  rotulo: string;
  face: Face;
}
/** Trecho que sai da asa: envergadura local (mm) de `de` a `ate`, na pose dada. */
export interface TrechoDaAsa { pose: Pose; de: number; ate: number; espelhado: boolean }
export interface SolidoCarenagem {
  /** um por lado em que a asa sai da fuselagem */
  solidos: Shape3D[];
  faces: FaceDaCarenagem[];
  /** o que tirar da asa antes de unir (`tirarTrecho`) */
  trechos: TrechoDaAsa[];
  /** o tamanho usado: com `automatica`, o calculado */
  raio: number;
  cauda: number;
  avisos: string[];
}

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Peca = { solido: Shape3D; faces: FaceDaCarenagem[] };
const TOL_VOLUME = 0.001;
const nucleo = () => getOC() as unknown as OC;

function vetorNos(oc: OC, nos: number[], grau: number, dentro: number) {
  const K = new oc.NCollection_Array1_double(1, nos.length), M = new oc.NCollection_Array1_int(1, nos.length);
  nos.forEach((u, i) => {
    K.SetValue(i + 1, u);
    M.SetValue(i + 1, i && i < nos.length - 1 ? dentro : grau + 1);
  });
  return [K, M];
}

function faceDoRetalho(r: Retalho): Face {
  const oc = nucleo(), nu = r.polos.length, nv = r.polos[0].length;
  const P = new oc.NCollection_Array2_gp_Pnt(1, nu, 1, nv), W = new oc.NCollection_Array2_double(1, nu, 1, nv);
  r.polos.forEach((l, i) => l.forEach((q, j) => {
    const g = new oc.gp_Pnt(...q);
    P.SetValue(i + 1, j + 1, g);
    g.delete();
    W.SetValue(i + 1, j + 1, 1);
  }));
  const [U, MU] = vetorNos(oc, r.nosU, r.grauU, 1), [V, MV] = vetorNos(oc, r.nosV, r.grauV, r.grauV - 1);
  const mk = new oc.BRepBuilderAPI_MakeFace(new oc.Geom_BSplineSurface(P, W, U, V, MU, MV, r.grauU, r.grauV, false, false), 1e-6);
  try {
    return cast(mk.Face()) as Face;
  } finally {
    for (const x of [mk, P, W, U, MU, V, MV]) x.delete();
  }
}

const ROTULOS: Record<string, string> = {
  cima: "a carenagem por cima", baixo: "a carenagem por baixo", fuga: "o bordo de fuga da carenagem", encosto: "o encosto da carenagem na asa",
  dentro: "a carenagem dentro da fuselagem", dentroCima: "a carenagem dentro da fuselagem", dentroBaixo: "a carenagem dentro da fuselagem", dentroFuga: "a carenagem dentro da fuselagem",
};

function solidoDaJuncao(j: Juncao): Peca {
  const oc = nucleo();
  const nomeadas = j.retalhos.map((r) => ({ nome: r.nome as string, face: faceDoRetalho(r) }));
  // os planos usam as bordas das próprias superfícies
  const plana = (z: number, quais: (n: string) => boolean) => makeFace(assembleWire(nomeadas.filter((f) => quais(f.nome)).map((f) =>
    f.face.clone().edges.find((e) => [0, 0.3, 0.7, 1].every((t) => Math.abs(e.pointAt(t).z - z) < 1e-6))!)));
  nomeadas.push({ nome: "encosto", face: plana(j.corte, (n) => !n.startsWith("dentro")) }, { nome: "dentro", face: plana(j.dentro, (n) => n.startsWith("dentro")) });
  const costura = new oc.BRepBuilderAPI_Sewing(1e-5, true, true, true, false), mk = new oc.BRepBuilderAPI_MakeSolid();
  try {
    for (const f of nomeadas) costura.Add(f.face.wrapped);
    costura.Perform();
    const casca = cast(costura.SewedShape());
    if (costura.NbFreeEdges() || !(casca instanceof Shell)) throw new Error("Não foi possível gerar a carenagem: as faces não fecharam. Mude o raio.");
    mk.Add(casca.wrapped);
    const solido = cast(mk.Solid()) as Shape3D;
    if (volumeFino(solido) < 0) solido.wrapped.Reverse();
    const an = new oc.BRepCheck_Analyzer(solido.wrapped, true, false, false), valido = an.IsValid(solido.wrapped) as boolean;
    an.delete();
    const v = volumeFino(solido);
    if (!valido || listarSolidos(solido).length !== 1 || Math.abs(v - j.volume) > TOL_VOLUME * j.volume) {
      throw new Error("Não foi possível gerar a carenagem: o sólido saiu errado. Mude o raio ou a cauda.");
    }
    const final = solido.faces;
    const faces = nomeadas.map(({ nome, face }): FaceDaCarenagem => {
      const nova = cast(costura.Modified(face.wrapped)) as Face;
      return { entidade: nome, rotulo: ROTULOS[nome], face: final.find((f) => f.isSame(nova))! };
    });
    return { solido, faces };
  } finally {
    costura.delete();
    mk.delete();
  }
}

/** Cópia do outro lado do plano Z = 0 da aeronave. */
function espelhar(a: Peca): Peca {
  const oc = nucleo(), o = new oc.gp_Pnt(0, 0, 0), d = new oc.gp_Dir(0, 0, 1), eixos = new oc.gp_Ax2(o, d), t = new oc.gp_Trsf();
  t.SetMirror(eixos);
  const mk = new oc.BRepBuilderAPI_Transform(a.solido.wrapped, t, true, false);
  try {
    return { solido: cast(mk.Shape()) as Shape3D, faces: a.faces.map((f) => ({ ...f, face: cast(mk.ModifiedShape(f.face.wrapped)) as Face })) };
  } finally {
    for (const x of [mk, t, eixos, d, o]) x.delete();
  }
}

/**
 * Carenagens de uma asa com uma fuselagem, já na posição da aeronave. Asa e fuselagem entram pelos parâmetros, com a
 * pose de cada uma. Uma peça por lado em que a asa sai da fuselagem; com `espelhar` numa das duas, também nas cópias.
 */
export function solidoCarenagem(c: Pick<FeatureCarenagem, "raio" | "cauda" | "automatica">, asa: ParamAsa, f: FeatureFuselagem, guiada?: AsaGuiada): SolidoCarenagem {
  if (asa.transicao === "suave" && (guiada?.estacoes ?? asa.estacoes).length > 2) {
    throw new Error("Carenagem: ainda não funciona com asa de transição suave e mais de duas estações. Use a transição regrada ou desligue esta carenagem.");
  }
  const leitor = leitorRegrado(asa, guiada), pose = poseDaAsa(asa);
  const r: SolidoCarenagem = { solidos: [], faces: [], trechos: [], raio: 0, cauda: 0, avisos: [] };
  let fora: ForaDaFuselagem | null = null;
  // a asa espelhada com a fuselagem é o espelho da asa com a fuselagem espelhada
  for (const copiaAsa of asa.espelhar ? [false, true] : [false]) for (const copiaFus of f.espelhar ? [false, true] : [false]) {
    let q: ReturnType<typeof calcularCarenagem>;
    try {
      q = calcularCarenagem(c, leitor, pose, f, copiaAsa !== copiaFus ? poseEspelhada(f.pose) : f.pose);
    } catch (e) {
      if (!(e instanceof ForaDaFuselagem)) throw e;
      fora ??= e;
      continue;
    }
    r.raio = Math.max(r.raio, q.raio);
    r.cauda = Math.max(r.cauda, q.cauda);
    for (const a of q.avisos) if (!r.avisos.includes(a)) r.avisos.push(a);
    for (const j of q.juncoes) {
      const local = solidoDaJuncao(j), posta = posicionar(local.solido, local.faces, pose), p = copiaAsa ? espelhar(posta) : posta;
      const sufixo = `${j.lado < 0 ? "E" : ""}${copiaFus ? "2" : ""}${copiaAsa ? "M" : ""}`;
      const onde = [j.lado < 0 && "outro lado da asa", copiaFus && "segunda fuselagem", copiaAsa && "asa espelhada"].filter(Boolean).join(", ");
      r.solidos.push(p.solido);
      r.faces.push(...p.faces.map((x) => ({ ...x, entidade: x.entidade + sufixo, rotulo: x.rotulo + (onde && ` (${onde})`) })));
    }
    const [mais, menos] = [q.juncoes.find((j) => j.lado > 0), q.juncoes.find((j) => j.lado < 0)];
    // sem junção num lado, a asa acaba dentro da fuselagem ali: sai até a ponta dela
    r.trechos.push({ pose, de: menos?.corte ?? leitor.zMin - 1, ate: mais?.corte ?? leitor.zMax + 1, espelhado: copiaAsa });
  }
  if (!r.solidos.length) throw fora!;
  return r;
}

/** Asa posicionada sem os trechos que as carenagens substituem, com os nomes das faces que sobraram. */
export function tirarTrecho<F extends { face: Face }>(solido: Shape3D, faces: F[], trechos: TrechoDaAsa[]): { solido: Shape3D; faces: F[] } {
  const oc = nucleo();
  let s = solido, l = faces;
  const [min, max] = solido.boundingBox.bounds, M = 2 * Math.hypot(...min, ...max) + 1000;
  for (const t of trechos) {
    const caixa: Peca = { solido: makeBox([-M, -M, t.de], [M, M, t.ate]) as Shape3D, faces: [] };
    const posta = posicionar(caixa.solido, [] as FaceDaCarenagem[], t.pose), alvo = t.espelhado ? espelhar(posta) : posta;
    // sem SetNonDestructive o corte mexe nas tolerâncias da asa recebida
    const mk = new oc.BRepAlgoAPI_Cut(), A = new oc.NCollection_List_TopoDS_Shape(), B = new oc.NCollection_List_TopoDS_Shape(), passo = new oc.Message_ProgressRange();
    try {
      A.Append(s.wrapped);
      B.Append(alvo.solido.wrapped);
      mk.SetArguments(A);
      mk.SetTools(B);
      mk.SetNonDestructive(true);
      mk.Build(passo);
      if (!mk.IsDone()) throw new Error("Não foi possível tirar da asa o trecho da carenagem.");
      l = l.flatMap((f) => {
        if (mk.IsDeleted(f.face.wrapped)) return [];
        const m = mk.Modified(f.face.wrapped), novas: F[] = [];
        while (m.Size()) {
          novas.push({ ...f, face: cast(m.First()) as Face });
          m.RemoveFirst();
        }
        return novas.length ? novas : [f];
      });
      s = cast(mk.Shape()) as Shape3D;
    } finally {
      // sem o Clear, cada corte prende memória do kernel mesmo apagado
      mk.Clear();
      for (const x of [mk, A, B, passo]) x.delete();
    }
  }
  return { solido: s, faces: l };
}
