// Winglet no kernel (docs/funcional/aeronave.md §6): os polos de src/aeronave/winglet.ts viram uma superfície por
// lado e por trecho, sem ThruSections (o suave dele dá volume absurdo e passa como válido). As faces entram no lugar
// da face reta da ponta, nos dois lados da asa, numa costura só: a lâmina nasce exatamente no contorno da ponta.
// Se algo falhar, a asa volta intacta com o motivo num aviso.

import { assembleWire, cast, getOC, makeFace, makeLine, Shell, type Edge, type Face, type Shape3D } from "replicad";
import type { AsaGuiada } from "../aerofolios/asa";
import type { Winglet } from "../aeronave/tipos";
import { montarWinglet, type LaminaWinglet, type MontagemWinglet, type TrechoWinglet } from "../aeronave/winglet";
import type { ParamAsa, Vec3 } from "../model";
import type { FaceDaAsa, SolidoAsa } from "./asa";
import { volumeFino } from "./avaliar";
import { ehFatal } from "./regenerar";
import { listarSolidos } from "./topologia";

/** desvio aceito entre o volume da lâmina no kernel e a integral das seções */
const TOL_VOLUME = 0.002;

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const pt = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];

/** Face B-spline: `polos[v][u]`, nós simples por dentro e pontas com multiplicidade grau + 1. `fim` = aresta do último v. */
function faceBSpline(polos: Vec3[][], nosU: number[], grauU: number, nosV: number[], grauV: number): { face: Face; fim: Edge } {
  const oc = getOC() as unknown as OC;
  const P = new oc.NCollection_Array2_gp_Pnt(1, polos[0].length, 1, polos.length);
  polos.forEach((l, v) => l.forEach((q, u) => {
    const g = new oc.gp_Pnt(...q);
    P.SetValue(u + 1, v + 1, g);
    g.delete();
  }));
  const nos = (l: number[], grau: number) => {
    const K = new oc.NCollection_Array1_double(1, l.length), M = new oc.NCollection_Array1_int(1, l.length);
    l.forEach((x, i) => {
      K.SetValue(i + 1, x);
      M.SetValue(i + 1, i && i < l.length - 1 ? 1 : grau + 1);
    });
    return [K, M];
  };
  const [KU, MU] = nos(nosU, grauU), [KV, MV] = nos(nosV, grauV);
  const sup = new oc.Geom_BSplineSurface(P, KU, KV, MU, MV, grauU, grauV, false, false);
  const mk = new oc.BRepBuilderAPI_MakeFace(sup, 1e-6), me = new oc.BRepBuilderAPI_MakeEdge(sup.VIso(nosV[nosV.length - 1]));
  const r = { face: cast(mk.Face()) as Face, fim: cast(me.Edge()) as Edge };
  for (const x of [mk, me, P, KU, MU, KV, MV]) x.delete();
  return r;
}

const ROTULO: Record<string, string> = { Extradorso: "o extradorso", Fuga: "o bordo de fuga", Intradorso: "o intradorso" };

/** Faces de fora de uma lâmina (sem a que encosta na asa). */
function facesDaLamina(l: LaminaWinglet, m: MontagemWinglet, espelho: (v: Vec3) => Vec3, esp: boolean): FaceDaAsa[] {
  const suf = esp ? "E" : "", onde = esp ? " (lado espelhado)" : "";
  const faces: FaceDaAsa[] = [];
  let bordas: Edge[] = [];
  const somar = (t: TrechoWinglet) => {
    const [ext, int] = [t.extradorso, t.intradorso].map((s) => s.map((f) => f.map(espelho)));
    const partes: [string, ReturnType<typeof faceBSpline>][] = [["Extradorso", faceBSpline(ext, m.nos, 3, t.nosV, t.grau)]];
    // o bordo de fuga aberto é a tira entre as duas últimas colunas de polos
    if (m.aberta) partes.push(["Fuga", faceBSpline(ext.map((f, v) => [f[f.length - 1], int[v][f.length - 1]]), [0, 1], 1, t.nosV, t.grau)]);
    partes.push(["Intradorso", faceBSpline(int, m.nos, 3, t.nosV, t.grau)]);
    for (const [k, { face }] of partes) {
      faces.push({ entidade: `${l.nome}${t.nome === "curva" ? "Curva" : ""}${k}${suf}`, face, rotulo: `${ROTULO[k]} ${t.nome === "curva" ? "da curva " : ""}do winglet${onde}` });
    }
    bordas = partes.map(([, p]) => p.fim);
  };
  l.trechos.forEach(somar);
  const [e, i] = [bordas[0], bordas[bordas.length - 1]];
  const tampa = makeFace(assembleWire(m.aberta ? [e, makeLine(pt(e.endPoint), pt(i.endPoint)), i] : [e, i]));
  faces.push({ entidade: `${l.nome}Ponta${suf}`, face: tampa, rotulo: `a face da ponta do winglet${onde}` });
  return faces;
}

/** Costura a asa sem as faces `tirar` com as faces novas, numa operação; as faces voltam trocadas pelas do sólido. */
function costurar(asa: SolidoAsa, tirar: Face[], novas: FaceDaAsa[]): { solido: Shape3D; faces: FaceDaAsa[] } {
  const oc = getOC() as unknown as OC;
  const costura = new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false), mk = new oc.BRepBuilderAPI_MakeSolid();
  try {
    for (const f of asa.solido.faces) if (!tirar.some((p) => p.isSame(f))) costura.Add(f.wrapped);
    for (const f of novas) costura.Add(f.face.wrapped);
    costura.Perform();
    const casca = cast(costura.SewedShape());
    if (costura.NbFreeEdges() || !(casca instanceof Shell)) throw new Error("a lâmina não fechou com a ponta da asa");
    mk.Add(casca.wrapped);
    const solido = cast(mk.Solid()) as Shape3D;
    if (volumeFino(solido) < 0) solido.wrapped.Reverse();
    const doSolido = solido.faces, daAsa = asa.solido.faces;
    const faces = [...asa.faces.filter((f) => !tirar.some((p) => p.isSame(f.face))), ...novas].map((f) => {
      // a asa suave une as metades por booleana e já entrega faces soltas do sólido: o nome delas é achado pela forma
      if (!novas.includes(f) && !daAsa.some((x) => x.isSame(f.face))) return f;
      const nova = cast(costura.Modified(f.face.wrapped)) as Face, face = doSolido.find((x) => x.isSame(nova));
      if (!face) throw new Error("uma face perdeu o nome na costura");
      return { ...f, face };
    });
    return { solido, faces };
  } finally {
    costura.delete();
    mk.delete();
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

/**
 * Põe o winglet nas pontas da asa, antes da pose (`asa` = resultado de `solidoAsa` com `pose` neutra e ponta reta).
 * Nunca derruba a asa: o que não der volta como aviso.
 */
export function comWinglet(asa: SolidoAsa, p: ParamAsa, w: Winglet, guiada?: AsaGuiada): SolidoAsa {
  try {
    const m = montarWinglet(p, w, guiada);
    const espelho = (v: Vec3): Vec3 => (p.vertical ? [v[0], -v[1], v[2]] : [v[0], v[1], -v[2]]);
    const lados = p.inteira ? [false, true] : [false];
    const pontas = lados.map((esp) => asa.faces.find((f) => f.entidade === (esp ? "pontaE" : "ponta"))?.face);
    if (pontas.some((f) => !f)) throw new Error("a asa está sem a face da ponta");
    const novas = lados.flatMap((esp) => m.laminas.flatMap((l) => facesDaLamina(l, m, esp ? espelho : (v) => v, esp)));
    const r = costurar(asa, pontas as Face[], novas);
    const teorico = m.laminas.reduce((s, l) => s + l.volume, 0) * lados.length;
    const desvio = (volumeFino(r.solido) - volumeFino(asa.solido)) / teorico - 1;
    if (!(Math.abs(desvio) <= TOL_VOLUME)) throw new Error(`a superfície saiu errada (volume ${(100 * desvio).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} % fora do esperado); mude um pouco o raio ou a inclinação`);
    if (!valido(r.solido) || listarSolidos(r.solido).length !== 1) throw new Error("o sólido com a lâmina não ficou válido; mude um pouco o raio ou a inclinação");
    return { ...r, avisos: [...asa.avisos, ...m.avisos] };
  } catch (e) {
    if (ehFatal(e)) throw e;
    const motivo = e instanceof Error ? e.message : "o kernel não conseguiu gerar a lâmina";
    return { ...asa, avisos: [...asa.avisos, `A asa ficou sem o winglet: ${motivo}.`] };
  }
}
