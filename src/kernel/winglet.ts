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
function faceBSpline(polos: Vec3[][], nosU: number[], grauU: number, nosV: number[], grauV: number): { face: Face; inicio: Edge; fim: Edge } {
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
  const mk = new oc.BRepBuilderAPI_MakeFace(sup, 1e-6), me = new oc.BRepBuilderAPI_MakeEdge(sup.VIso(nosV[nosV.length - 1])), mi = new oc.BRepBuilderAPI_MakeEdge(sup.VIso(nosV[0]));
  const r = { face: cast(mk.Face()) as Face, inicio: cast(mi.Edge()) as Edge, fim: cast(me.Edge()) as Edge };
  for (const x of [mk, me, mi, P, KU, MU, KV, MV]) x.delete();
  return r;
}

const ROTULO: Record<string, string> = { Extradorso: "o extradorso", Fuga: "o bordo de fuga", Intradorso: "o intradorso" };

/** Faces de fora de uma lâmina (sem a que encosta na asa). */
function facesDaLamina(l: LaminaWinglet, m: MontagemWinglet, espelho: (v: Vec3) => Vec3, esp: boolean): FaceDaAsa[] {
  const suf = esp ? "E" : "", onde = esp ? " (lado espelhado)" : "";
  const faces: FaceDaAsa[] = [];
  let raiz: Edge[] | null = null, bordas: Edge[] = [];
  const somar = (t: TrechoWinglet) => {
    const [ext, int] = [t.extradorso, t.intradorso].map((s) => s.map((f) => f.map(espelho)));
    const partes: [string, ReturnType<typeof faceBSpline>][] = [["Extradorso", faceBSpline(ext, m.nos, 3, t.nosV, t.grau)]];
    // o bordo de fuga aberto é a tira entre as duas últimas colunas de polos
    if (l.aberta) partes.push(["Fuga", faceBSpline(ext.map((f, v) => [f[f.length - 1], int[v][f.length - 1]]), [0, 1], 1, t.nosV, t.grau)]);
    partes.push(["Intradorso", faceBSpline(int, m.nos, 3, t.nosV, t.grau)]);
    for (const [k, { face }] of partes) {
      faces.push({ entidade: `${l.nome}${t.nome === "curva" ? "Curva" : ""}${k}${suf}`, face, rotulo: `${ROTULO[k]} ${t.nome === "curva" ? "da curva " : ""}${l.rotulo}${onde}` });
    }
    raiz ??= partes.map(([, p]) => p.inicio);
    bordas = partes.map(([, p]) => p.fim);
  };
  l.trechos.forEach(somar);
  const fechar = ([e, ...r]: Edge[]) => {
    const i = r[r.length - 1];
    return makeFace(assembleWire(l.aberta ? [e, makeLine(pt(e.endPoint), pt(i.endPoint)), i] : [e, i]));
  };
  const tampa = fechar(bordas);
  // some dentro da asa na união
  if (l.enterrada) faces.push({ entidade: `${l.nome}Raiz${suf}`, face: fechar(raiz!), rotulo: `a face da raiz ${l.rotulo}${onde}` });
  faces.push({ entidade: `${l.nome}Ponta${suf}`, face: tampa, rotulo: `a face da ponta ${l.rotulo}${onde}` });
  return faces;
}

/** Costura a asa sem as faces `tirar` com as faces novas, numa operação; as faces voltam trocadas pelas do sólido. */
function costurar(asa: Pick<SolidoAsa, "faces"> & { solido: { faces: Face[] } }, tirar: Face[], novas: FaceDaAsa[]): { solido: Shape3D; faces: FaceDaAsa[] } {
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

/** Faces da placa de ponta: a de dentro tem o furo do contorno da ponta da asa. */
function facesDaPlaca({ dentro, fora }: NonNullable<MontagemWinglet["placa"]>, ponta: Face, espelho: (v: Vec3) => Vec3, esp: boolean): FaceDaAsa[] {
  const suf = esp ? "E" : "", onde = ` da placa de ponta do winglet${esp ? " (lado espelhado)" : ""}`, n = dentro.length;
  const [d, f] = [dentro.map(espelho), fora.map(espelho)], fio = (l: Vec3[]) => assembleWire(l.map((q, i) => makeLine(q, l[(i + 1) % l.length])));
  // o fio de fora da própria ponta, no sentido contrário, é o furo
  const furo = ponta.clone().outerWire(), n0 = ponta.normalAt(), dir = (l: Vec3[]) => l.reduce((v, q, i) => {
    const w = l[(i + 1) % l.length];
    return v + n0.x * (q[1] * w[2] - q[2] * w[1]) + n0.y * (q[2] * w[0] - q[0] * w[2]) + n0.z * (q[0] * w[1] - q[1] * w[0]);
  }, 0);
  if (dir(d) > 0) furo.wrapped.Reverse();
  return [
    { entidade: `wingletPlacaDentro${suf}`, face: makeFace(fio(d), [furo]), rotulo: `a face de dentro${onde}` },
    { entidade: `wingletPlacaFora${suf}`, face: makeFace(fio(f)), rotulo: `a face de fora${onde}` },
    ...d.map((q, i): FaceDaAsa => ({ entidade: `wingletPlacaLado${i + 1}${suf}`, face: makeFace(fio([q, d[(i + 1) % n], f[(i + 1) % n], f[i]])), rotulo: `o lado ${i + 1}${onde}` })),
  ];
}

/** União numa operação só; face partida em pedaços repete o nome. */
function unir(base: Pick<SolidoAsa, "solido" | "faces">, pecas: Pick<SolidoAsa, "solido" | "faces">[]): Pick<SolidoAsa, "solido" | "faces"> {
  const oc = getOC() as unknown as OC, op = new oc.BRepAlgoAPI_Fuse(), args = new oc.NCollection_List_TopoDS_Shape(), ferr = new oc.NCollection_List_TopoDS_Shape();
  try {
    args.Append(base.solido.wrapped);
    for (const q of pecas) ferr.Append(q.solido.wrapped);
    op.SetArguments(args);
    op.SetTools(ferr);
    op.SetNonDestructive(true);
    op.Build();
    if (!op.IsDone() || op.HasErrors()) throw new Error("o kernel não conseguiu unir as lâminas com a asa");
    const s = listarSolidos(cast(op.Shape()) as Shape3D);
    if (s.length !== 1) throw new Error("as lâminas não formaram um corpo só com a asa");
    const solido = s[0] as Shape3D, doSolido = solido.faces;
    const faces = [base, ...pecas].flatMap((q) => q.faces).flatMap((f) => {
      const l = op.Modified(f.face.wrapped), out: Face[] = [];
      while (l.Size()) {
        out.push(cast(l.First()) as Face);
        l.RemoveFirst();
      }
      l.delete();
      return (out.length ? out : [f.face]).flatMap((x) => doSolido.filter((y) => y.isSame(x)).map((face) => ({ ...f, face })));
    });
    if (faces.length !== doSolido.length || faces.some((f) => /^winglet.*RaizE?$/.test(f.entidade))) throw new Error("a raiz de uma lâmina ficou para fora da asa");
    return { solido, faces };
  } finally {
    op.Clear(); // sem ele, a booleana prende memória do kernel mesmo apagada
    for (const x of [op, args, ferr]) x.delete();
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
    const vira = (esp: boolean) => (esp ? espelho : (v: Vec3) => v);
    const novas = lados.flatMap((esp, i) => (m.placa ? facesDaPlaca(m.placa, pontas[i]!, vira(esp), esp) : m.laminas.filter((l) => !l.enterrada).flatMap((l) => facesDaLamina(l, m, vira(esp), esp))));
    let r: Pick<SolidoAsa, "solido" | "faces"> = novas.length ? costurar(asa, pontas as Face[], novas) : asa;
    const soltas = lados.flatMap((esp) => m.laminas.filter((l) => l.enterrada).map((l) => costurar({ solido: { faces: [] }, faces: [] }, [], facesDaLamina(l, m, vira(esp), esp))));
    if (soltas.length) r = unir(r, soltas);
    const teorico = m.volume * lados.length;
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
