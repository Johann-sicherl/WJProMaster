// Aba Avaliar no kernel: medições exatas no B-Rep, propriedades de massa (com inércia)
// e verificação de geometria. Ver docs/funcional/avaliar.md.

import { getOC, makeCompound, measureArea, measureLength, measureShapeSurfaceProperties, type Edge, type Face, type Shape3D } from "replicad";
import { TOLERANCIA_PARALELA_GRAUS } from "../distanciaFaces";
import type { Referencia, Vec3 } from "../model";
import { acharAresta, acharFace, assinaturaAresta, assinaturaFace, listarSolidos, listarTopo } from "./topologia";

export interface LinhaMedida {
  rotulo: string;
  valor: string;
}

export interface ResultadoMedida {
  linhas: LinhaMedida[];
  /** Segmento da menor distância, para desenhar no viewport. */
  segmento?: [Vec3, Vec3];
}

type OC = Record<string, new (...a: unknown[]) => Record<string, (...a: unknown[]) => unknown>>;
const oc = () => getOC() as unknown as OC;
const mm = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} mm`;
const graus = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}°`;
const xyz = (p: Vec3) => p.map((v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 3 })).join("; ");
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const esc = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norma = (a: Vec3) => Math.hypot(...a);
const cruz = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
interface PontoKernel { X(): number; Y(): number; Z(): number; delete(): void }
/** Lê e apaga um ponto do kernel. */
const lerPonto = (p: PontoKernel): Vec3 => {
  const r: Vec3 = [p.X(), p.Y(), p.Z()];
  p.delete();
  return r;
};

interface Item {
  forma: unknown; // TopoDS_Shape
  ref: Referencia;
  pontoCentro?: Vec3;
  direcao?: Vec3; // normal de face plana ou direção de aresta reta
  eixo?: Eixo; // face cilíndrica
  eixoCone?: Eixo; // face cônica: só conta junto com um cilindro
}
interface Eixo { ponto: Vec3; direcao: Vec3 }

/** Centro da superfície esférica: o centro da área da face só coincide com ele na esfera inteira. */
function centroDaEsfera(f: Face): Vec3 {
  const ad = new (oc().BRepAdaptor_Surface)(f.wrapped, false), e = ad.Sphere() as { Location(): PontoKernel; delete(): void };
  const c = lerPonto(e.Location());
  e.delete();
  ad.delete();
  return c;
}

/** Eixo da superfície cônica, pelos centros de dois paralelos dela (o kernel não expõe gp_Cone). */
function eixoDoCone(f: Face): Eixo {
  const ad = new (oc().BRepAdaptor_Surface)(f.wrapped, false);
  const centro = (v: number) => {
    const a = lerPonto(ad.Value(0, v) as PontoKernel), b = lerPonto(ad.Value(Math.PI, v) as PontoKernel);
    return a.map((x, i) => (x + b[i]) / 2) as Vec3;
  };
  const ponto = centro(0), direcao = sub(centro(1), ponto);
  ad.delete();
  return { ponto, direcao };
}

/** Distância de um ponto ao eixo (reta sem fim). */
const aoEixo = (p: Vec3, e: Eixo) => norma(cruz(sub(p, e.ponto), e.direcao)) / norma(e.direcao);

/**
 * Entre dois cilindros, ou cilindro e cone: eixos paralelos (até a tolerância da barra de status) → distância perpendicular, 0 se coaxiais;
 * senão → menor distância entre as retas dos eixos (sem fim), com outro nome para não parecer a mesma medida.
 */
function entreEixos(a: Eixo, b: Eixo): LinhaMedida {
  const w = sub(b.ponto, a.ponto), n = cruz(a.direcao, b.direcao), s = norma(n);
  const ang = (Math.atan2(s, Math.abs(esc(a.direcao, b.direcao))) * 180) / Math.PI;
  if (ang <= TOLERANCIA_PARALELA_GRAUS) return { rotulo: "Centro a centro", valor: mm(aoEixo(b.ponto, a)) };
  return { rotulo: "Menor distância entre eixos", valor: mm(Math.abs(esc(w, n)) / s) };
}

function itemDe(peca: Shape3D, r: Referencia): Item {
  if (r.tipo === "face") {
    const f = acharFace(peca, r.ass);
    const a = assinaturaFace(f);
    const eixo = a.geom === "cilindro" && a.pontoEixo && a.eixo ? { ponto: a.pontoEixo, direcao: a.eixo } : undefined;
    return { forma: f.wrapped, ref: r, pontoCentro: a.geom === "cilindro" ? a.pontoEixo : a.geom === "esfera" ? centroDaEsfera(f) : a.centro, direcao: a.normal, eixo, eixoCone: a.geom === "cone" ? eixoDoCone(f) : undefined };
  }
  if (r.tipo === "aresta") {
    const e = acharAresta(peca, r.ass);
    const a = assinaturaAresta(e);
    return { forma: e.wrapped, ref: r, pontoCentro: a.centro, direcao: a.geom === "linha" ? sub(a.b, a.a) : undefined };
  }
  if (r.tipo === "vertice") {
    const O = oc();
    const v = new O.BRepBuilderAPI_MakeVertex(new O.gp_Pnt(...r.p)).Vertex();
    return { forma: v, ref: r, pontoCentro: r.p };
  }
  throw new Error("Medir: escolha faces, arestas ou vértices.");
}

function descreverUm(peca: Shape3D, r: Referencia): LinhaMedida[] {
  if (r.tipo === "vertice") return [{ rotulo: "X; Y; Z", valor: xyz(r.p) }];
  if (r.tipo === "aresta") {
    const e = acharAresta(peca, r.ass);
    const a = assinaturaAresta(e);
    const out = [{ rotulo: "Comprimento", valor: mm(measureLength(e)) }];
    if (a.geom === "circulo" && a.raio !== undefined) {
      out.push({ rotulo: "Diâmetro", valor: mm(2 * a.raio) }, { rotulo: "Raio", valor: mm(a.raio) });
      if (a.centro) out.push({ rotulo: "Centro", valor: xyz(a.centro) });
    }
    return out;
  }
  if (r.tipo === "face") {
    const f = acharFace(peca, r.ass);
    const a = assinaturaFace(f);
    const perimetro = f.edges.reduce((s, e) => s + measureLength(e), 0);
    const out = [
      { rotulo: "Área", valor: `${measureArea(f).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} mm²` },
      { rotulo: "Perímetro", valor: mm(perimetro) },
    ];
    if (a.geom === "cilindro" && a.raio !== undefined) out.push({ rotulo: "Diâmetro", valor: mm(2 * a.raio) });
    if (a.normal) out.push({ rotulo: "Normal", valor: xyz(a.normal) });
    return out;
  }
  return [];
}

export function medir(peca: Shape3D | null, refs: Referencia[]): ResultadoMedida {
  if (!refs.length) return { linhas: [{ rotulo: "Medir", valor: "Toque faces, arestas ou vértices" }] };
  // pontos tocados na superfície (corpo de malha STL, ou sem sólido): conta direta, sem o kernel
  if (refs.every((r) => r.tipo === "vertice")) {
    const ps = refs.slice(0, 2).map((r) => (r as Extract<Referencia, { tipo: "vertice" }>).p);
    if (ps.length === 1) return { linhas: [{ rotulo: "X; Y; Z", valor: xyz(ps[0]) }] };
    const d = sub(ps[1], ps[0]);
    return { linhas: [{ rotulo: "Distância", valor: mm(norma(d)) }, { rotulo: "ΔX; ΔY; ΔZ", valor: xyz(d.map(Math.abs) as Vec3) }], segmento: [ps[0], ps[1]] };
  }
  if (!peca) throw new Error("Não há peça sólida para medir faces/arestas (num corpo de malha STL, toque pontos da superfície).");
  if (refs.length === 1) return { linhas: descreverUm(peca, refs[0]) };
  const [a, b] = refs.slice(0, 2).map((r) => itemDe(peca, r));
  const O = oc();
  const dss = new O.BRepExtrema_DistShapeShape();
  dss.LoadS1(a.forma);
  dss.LoadS2(b.forma);
  dss.Perform();
  const d = dss.Value() as number;
  const p1 = dss.PointOnShape1(1) as { X(): number; Y(): number; Z(): number };
  const p2 = dss.PointOnShape2(1) as { X(): number; Y(): number; Z(): number };
  const q1: Vec3 = [p1.X(), p1.Y(), p1.Z()], q2: Vec3 = [p2.X(), p2.Y(), p2.Z()];
  const linhas: LinhaMedida[] = [{ rotulo: "Distância mínima", valor: mm(d) }];
  const delta = sub(q2, q1);
  linhas.push({ rotulo: "ΔX; ΔY; ΔZ", valor: xyz(delta.map(Math.abs) as Vec3) });
  // o centro de um cilindro é o eixo dele: a posição ao longo do eixo não entra na medida
  const ea = a.eixo ?? (b.eixo && a.eixoCone), eb = b.eixo ?? (a.eixo && b.eixoCone);
  if (ea && eb) linhas.push(entreEixos(ea, eb));
  else if (a.pontoCentro && b.pontoCentro && (a.ref.tipo !== "face" || !a.direcao || b.ref.tipo === "vertice")) {
    linhas.push({ rotulo: "Centro a centro", valor: mm(ea ? aoEixo(b.pontoCentro, ea) : eb ? aoEixo(a.pontoCentro, eb) : norma(sub(b.pontoCentro, a.pontoCentro))) });
  }
  if (a.direcao && b.direcao) {
    const c = Math.abs(esc(a.direcao, b.direcao)) / (norma(a.direcao) * norma(b.direcao));
    // face × aresta: ângulo com a face (paralela 0°, perpendicular 90°), não com a normal dela
    const comNormal = (a.ref.tipo === "face") !== (b.ref.tipo === "face");
    const ang = ((comNormal ? Math.asin : Math.acos)(Math.min(1, c)) * 180) / Math.PI;
    linhas.push({ rotulo: "Ângulo", valor: graus(ang) });
    if (ang <= TOLERANCIA_PARALELA_GRAUS && a.ref.tipo === "face" && b.ref.tipo === "face") linhas.push({ rotulo: "Distância normal", valor: mm(Math.abs(esc(sub(b.pontoCentro!, a.pontoCentro!), a.direcao)) / norma(a.direcao)) });
  }
  return { linhas, segmento: [q1, q2] };
}

// ---------- propriedades de massa ----------

export interface PropriedadesMassa {
  volume: number; // mm³
  area: number; // mm²
  centro: Vec3;
  /** Tensor de inércia no centro de massa, densidade 1 (mm⁵): [Ixx, Iyy, Izz, Ixy, Ixz, Iyz] (Ixy = −∫xy). */
  inercia: [number, number, number, number, number, number];
  principais: [number, number, number];
  eixos: [Vec3, Vec3, Vec3];
  /** corpos de malha (STL) abertos, que ficaram fora da conta; ausente = nenhum */
  malhasAbertas?: number;
}

/** Malha triangular (corpo de malha STL): vértices e triângulos. */
export interface MalhaMassa {
  vertices: Float32Array;
  triangulos: Uint32Array;
  volume: number | null;
}

/** Volume, área, centro e tensor de inércia (3×3) no centro. */
interface ParteMassa { volume: number; area: number; centro: Vec3; J: number[][] }

/**
 * Corpo de malha fechado (STL): volume, área, centro e inércia pela soma dos tetraedros (origem, a, b, c) de cada
 * triângulo — covariância det/120·(aaᵀ+bbᵀ+ccᵀ+ssᵀ).
 */
function massaDaMalha(m: MalhaMassa): ParteMassa {
  let V = 0, area = 0;
  const cm: Vec3 = [0, 0, 0];
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const v = m.vertices, t = m.triangulos;
  for (let i = 0; i < t.length; i += 3) {
    const a: Vec3 = [v[t[i] * 3], v[t[i] * 3 + 1], v[t[i] * 3 + 2]];
    const b: Vec3 = [v[t[i + 1] * 3], v[t[i + 1] * 3 + 1], v[t[i + 1] * 3 + 2]];
    const c: Vec3 = [v[t[i + 2] * 3], v[t[i + 2] * 3 + 1], v[t[i + 2] * 3 + 2]];
    const n: Vec3 = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    area += norma(n) / 2;
    const det = esc(a, [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]]);
    V += det / 6;
    for (let k = 0; k < 3; k++) cm[k] += (det / 24) * (a[k] + b[k] + c[k]);
    const s: Vec3 = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]];
    for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) C[p][q] += (det / 120) * (a[p] * a[q] + b[p] * b[q] + c[p] * c[q] + s[p] * s[q]);
  }
  // malha orientada para dentro: inverte o sinal de tudo
  const sg = V < 0 ? -1 : 1;
  V *= sg;
  const centro = cm.map((x) => (x * sg) / V) as Vec3;
  // momentos no centro: C' = C − V·c·cᵀ; tensor J = tr(C')·I − C'
  const Cc = C.map((r, p) => r.map((x, q) => x * sg - V * centro[p] * centro[q]));
  const tr = Cc[0][0] + Cc[1][1] + Cc[2][2];
  return { volume: V, area, centro, J: Cc.map((r, p) => r.map((x, q) => (p === q ? tr - x : -x))) };
}

/** Junta as partes no centro comum: J = Σ Jᵢ + Vᵢ·(|d|²·I − d·dᵀ) (Steiner). */
function juntarPartes(ps: ParteMassa[]): ParteMassa {
  if (ps.length === 1) return ps[0];
  const volume = ps.reduce((s, p) => s + p.volume, 0);
  const centro = [0, 1, 2].map((k) => ps.reduce((s, p) => s + p.volume * p.centro[k], 0) / volume) as Vec3;
  const J = [0, 1, 2].map((i) => [0, 1, 2].map((j) => ps.reduce((s, p) => {
    const d = p.centro.map((x, k) => x - centro[k]);
    return s + p.J[i][j] + p.volume * ((i === j ? d[0] ** 2 + d[1] ** 2 + d[2] ** 2 : 0) - d[i] * d[j]);
  }, 0)));
  return { volume, area: ps.reduce((s, p) => s + p.area, 0), centro, J };
}

interface PropsKernel {
  Mass(): number;
  CentreOfMass(): { X(): number; Y(): number; Z(): number };
  MomentOfInertia(a: unknown): number;
  Add(g: PropsKernel, densidade: number): void;
  delete(): void;
}
interface KernelProps {
  GProp_GProps: new () => PropsKernel;
  BRepGProp: { VolumeProperties(...a: unknown[]): unknown; VolumePropertiesGK(...a: unknown[]): number };
}

/** Superfícies em que a medida padrão do kernel usa pontos de menos (perfil fino: até 2,7 % de erro). */
const LIVRES = new Set(["BSPLINE_SURFACE", "BEZIER_SURFACE", "EXTRUSION_SURFACE", "REVOLUTION_SURFACE", "OFFSET_SURFACE", "OTHER_SURFACE"]);
/** B-spline com pesos (ponta arredondada da Asa, flanco helicoidal): não é polinômio, a integração de grau fixo não é exata. */
function racional(f: Face): boolean {
  const a = new (oc().BRepAdaptor_Surface)(f.wrapped, false), b = a.BSpline() as { IsURational(): boolean; IsVRational(): boolean; delete(): void };
  const r = b.IsURational() || b.IsVRational();
  b.delete();
  a.delete();
  return r;
}
/**
 * Método por grupo de faces. A integração refinada não divide a face de extrusão nos nós da curva (erra −5 a −8 % em
 * perfil aerodinâmico, com qualquer tolerância): ali vale a Gauss-Kronrod, que na peça inteira passaria de 6 s numa asa
 * de 40 painéis. Com 1e-3 a refinada é exata em plano e em B-spline sem pesos (polinômio), mas para cedo demais na
 * revolução (+1,7 %) e na B-spline racional (ponta arredondada: até +0,1 % na peça inteira): essas vão com 1e-5, que em
 * tudo deixaria a asa de 40 painéis com ponta 28 % mais lenta.
 */
const METODOS: { serve: (f: Face, geom: string) => boolean; medir: (O: KernelProps, forma: unknown, g: PropsKernel) => void }[] = [
  { serve: (_, t) => t === "EXTRUSION_SURFACE", medir: (O, forma, g) => O.BRepGProp.VolumePropertiesGK(forma, g, 1e-3, false, true, true, true, false) },
  { serve: (f, t) => t === "PLANE" || (t === "BSPLINE_SURFACE" && !racional(f)), medir: (O, forma, g) => O.BRepGProp.VolumeProperties(forma, g, 1e-3, false, false) },
  { serve: () => true, medir: (O, forma, g) => O.BRepGProp.VolumeProperties(forma, g, 1e-5, false, false) },
];

/**
 * Propriedades de volume (volume, centro e inércia de uma vez só), a medida única da peça, dos corpos e do painel.
 * - Só planos, cilindros, cones, esferas e toros: a padrão do kernel, exata nesses casos.
 * - Com superfície livre: sólido a sólido, cada grupo de faces pelo método que acerta nele (`METODOS`).
 * Quem chama apaga o resultado.
 */
export function propriedadesVolume(s: Shape3D): PropsKernel {
  const O = getOC() as unknown as KernelProps;
  const total = new O.GProp_GProps();
  const livre = (f: Face) => LIVRES.has(f.geomType);
  const solidos = listarTopo(s, "face").some(livre) ? listarSolidos(s) : [];
  if (!solidos.length) {
    O.BRepGProp.VolumeProperties(s.wrapped, total, false, false, false);
    return total;
  }
  const somar = (medir: (g: PropsKernel) => void) => {
    const g = new O.GProp_GProps();
    medir(g);
    total.Add(g, 1);
    g.delete();
  };
  for (const c of solidos) {
    const faces = listarTopo(c, "face");
    if (!faces.some(livre)) {
      somar((g) => O.BRepGProp.VolumeProperties(c.wrapped, g, false, false, false));
      continue;
    }
    const grupos: Face[][] = METODOS.map(() => []);
    for (const f of faces) {
      const t = f.geomType;
      grupos[METODOS.findIndex((m) => m.serve(f, t))].push(f);
    }
    grupos.forEach((dentro, i) => {
      if (!dentro.length) return;
      if (dentro.length === faces.length) return somar((g) => METODOS[i].medir(O, c.wrapped, g));
      // O kernel mede cada forma a partir da média dos vértices dela; partes de um sólido só se somam se medidas do
      // mesmo ponto. Cada grupo leva junto os contornos (sem face, não contam) dos outros: mesmos vértices, mesmo ponto.
      const fora = grupos.filter((_, k) => k !== i).flat();
      const forma = makeCompound([...dentro.map((f) => f.clone()), ...fora.flatMap((f) => f.wires.map((w) => w.clone()))]);
      somar((g) => METODOS[i].medir(O, forma.wrapped, g));
      forma.delete();
    });
  }
  return total;
}

/** Volume e centro pela medida única (`propriedadesVolume`). */
export function volumeCentro(s: Shape3D): { volume: number; centro: Vec3 } {
  const g = propriedadesVolume(s), c = g.CentreOfMass();
  const r = { volume: g.Mass(), centro: [c.X(), c.Y(), c.Z()] as Vec3 };
  g.delete();
  return r;
}
export const volumeFino = (s: Shape3D) => volumeCentro(s).volume;

function massaDoSolido(peca: Shape3D): ParteMassa {
  const props = propriedadesVolume(peca), q = props.CentreOfMass(), volume = props.Mass();
  const c: Vec3 = [q.X(), q.Y(), q.Z()];
  const O = oc();
  const I = (d: Vec3) => {
    const n = norma(d);
    return props.MomentOfInertia(new O.gp_Ax1(new O.gp_Pnt(...c), new O.gp_Dir(d[0] / n, d[1] / n, d[2] / n)));
  };
  const ixx = I([1, 0, 0]), iyy = I([0, 1, 0]), izz = I([0, 0, 1]);
  // produtos de inércia a partir de eixos diagonais: I(u) = uᵀ J u
  const ixy = I([1, 1, 0]) - (ixx + iyy) / 2;
  const ixz = I([1, 0, 1]) - (ixx + izz) / 2;
  const iyz = I([0, 1, 1]) - (iyy + izz) / 2;
  props.delete();
  return { volume, area: measureArea(peca), centro: c, J: [[ixx, ixy, ixz], [ixy, iyy, iyz], [ixz, iyz, izz]] };
}

/** Propriedades de massa da peça: sólidos e corpos de malha fechados somados; a malha aberta fica fora e é contada em `malhasAbertas`. */
export function massa(peca: Shape3D | null, malhas: MalhaMassa[] = []): PropriedadesMassa {
  if (!peca && !malhas.length) throw new Error("Não há peça.");
  const fechadas = malhas.filter((m) => m.volume), malhasAbertas = malhas.length - fechadas.length;
  if (!peca && !fechadas.length) throw new Error("O corpo de malha (STL) não é fechado: sem volume não há propriedades de massa (simplifique ou corrija o STL).");
  const { volume, area, centro, J } = juntarPartes([...(peca ? [massaDoSolido(peca)] : []), ...fechadas.map(massaDaMalha)]);
  const { valores, vetores } = autovalores(J);
  return {
    volume, area, centro,
    inercia: [J[0][0], J[1][1], J[2][2], J[0][1], J[0][2], J[1][2]],
    principais: valores as [number, number, number],
    eixos: vetores as [Vec3, Vec3, Vec3],
    ...(malhasAbertas && { malhasAbertas }),
  };
}

/** Propriedades de seção de uma face plana (momentos de área, mm⁴). */
export interface PropriedadesSecao {
  area: number;
  centroide: Vec3;
  normal: Vec3;
  /** eixos do plano usados (u, v): os globais quando a face é paralela a um plano principal */
  u: Vec3;
  v: Vec3;
  nomeU: string;
  nomeV: string;
  /** no centroide: Iu = ∫v² dA (em torno do eixo u), Iv = ∫u² dA, Iuv = ∫uv dA, J = Iu + Iv */
  Iu: number;
  Iv: number;
  Iuv: number;
  J: number;
  /** principais (I1 ≥ I2) e ângulo do eixo 1 a partir de u, no sentido de u para v; I1 = I2 (qualquer eixo é principal) → 0 */
  I1: number;
  I2: number;
  angulo: number;
  /** módulos de resistência elásticos: I / distância à fibra mais afastada */
  Wu: number;
  Wv: number;
  /** raios de giração */
  ku: number;
  kv: number;
}

/**
 * Maior distância de `c` aos pontos da aresta, em cada direção (unitária). Reta: pontas. Arco de círculo e de elipse:
 * extremo exato, P(t) = O + cos t·p + sen t·q. Outras curvas: amostra e refino em torno de cada pico.
 */
function afastamentos(e: Edge, c: Vec3, direcoes: Vec3[]): number[] {
  const ad = new (oc().BRepAdaptor_Curve)(e.wrapped);
  const t0 = ad.FirstParameter() as number, t1 = ad.LastParameter() as number, tipo = e.geomType;
  const em = (t: number) => lerPonto(ad.Value(t) as PontoKernel);
  const pontas = [em(t0), em(t1)];
  const alto = (d: Vec3, ps: Vec3[]) => Math.max(...ps.map((p) => Math.abs(esc(sub(p, c), d))));
  let r: number[];
  if (tipo === "LINE") r = direcoes.map((d) => alto(d, pontas));
  else if (tipo === "CIRCLE" || tipo === "ELLIPSE") {
    const a = em(0), b = em(Math.PI), O = a.map((x, i) => (x + b[i]) / 2) as Vec3;
    const p = sub(a, O), q = sub(em(Math.PI / 2), O);
    r = direcoes.map((d) => {
      const ps = [...pontas], t = Math.atan2(esc(q, d), esc(p, d));
      // os dois extremos (t e t + π), só os que caem dentro do arco
      for (let k = Math.ceil((t0 - t) / Math.PI); t + k * Math.PI <= t1; k++) ps.push(em(t + k * Math.PI));
      return alto(d, ps);
    });
  } else {
    const n = Math.max(16, tipo === "BSPLINE_CURVE" ? 4 * ((ad.NbKnots() as number) - 1) : 0), h = (t1 - t0) / n;
    const amostra = Array.from({ length: n + 1 }, (_, k) => em(t0 + k * h));
    const ouro = (Math.sqrt(5) - 1) / 2;
    r = direcoes.map((d) => {
      let maior = alto(d, amostra);
      for (const s of [1, -1]) {
        const alturas = amostra.map((p) => s * esc(sub(p, c), d));
        for (let k = 0; k <= n; k++) {
          if (alturas[k] < (alturas[k - 1] ?? -Infinity) || alturas[k] < (alturas[k + 1] ?? -Infinity)) continue;
          // seção áurea entre os vizinhos do pico
          const g = (t: number) => s * esc(sub(em(t), c), d);
          let x0 = t0 + Math.max(0, k - 1) * h, x3 = t0 + Math.min(n, k + 1) * h;
          let x1 = x3 - ouro * (x3 - x0), x2 = x0 + ouro * (x3 - x0), g1 = g(x1), g2 = g(x2);
          for (let i = 0; i < 30; i++) {
            if (g1 > g2) [x3, x2, g2, x1] = [x2, x1, g1, x2 - ouro * (x2 - x0)], g1 = g(x1);
            else [x0, x1, g1, x2] = [x1, x2, g2, x1 + ouro * (x3 - x1)], g2 = g(x2);
          }
          maior = Math.max(maior, g1, g2);
        }
      }
      return maior;
    });
  }
  ad.delete();
  return r;
}

/**
 * Diferença relativa (I1 − I2)/I até a qual os dois principais são iguais (círculo, quadrado, flange de furos iguais): ali o
 * ângulo sairia do ruído do kernel, medido entre 1e−16 e 8e−9 até 1,2 m da origem (R0,5 a 12 m: 1,5e−7). 1e−6 fica acima
 * dele e equivale a uma elipse Ø40 com 0,00002 mm entre os eixos.
 */
const TOLERANCIA_PRINCIPAIS_IGUAIS = 1e-6;

/**
 * Propriedades de seção (Section Properties) de uma face plana: área, centroide, momentos de
 * inércia de área no centroide (eixos do plano e principais), polar, raios de giração e módulos
 * de resistência — o que se usa para dimensionar vigas e perfis.
 */
export function propriedadesSecao(peca: Shape3D | null, r: Referencia): PropriedadesSecao {
  if (!peca) throw new Error("Não há peça.");
  if (r.tipo !== "face") throw new Error("Propriedades de seção: toque numa face plana.");
  const f = acharFace(peca, r.ass);
  const a = assinaturaFace(f);
  if (a.geom !== "plano" || !a.normal) throw new Error("Propriedades de seção: a face precisa ser plana.");
  const n = a.normal.map((x) => x / norma(a.normal!)) as Vec3;
  const props = measureShapeSurfaceProperties(f) as unknown as { area: number; centerOfMass: Vec3; wrapped: { MomentOfInertia(a: unknown): number } };
  const A = props.area, c = props.centerOfMass;
  // eixos do plano: os globais quando a face é paralela a um plano principal (Y para cima)
  const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];
  let u: Vec3, v: Vec3, nomeU: string, nomeV: string;
  if (Math.abs(Math.abs(n[2]) - 1) < 1e-6) [u, v, nomeU, nomeV] = [X, Y, "X", "Y"];
  else if (Math.abs(Math.abs(n[1]) - 1) < 1e-6) [u, v, nomeU, nomeV] = [X, Z, "X", "Z"];
  else if (Math.abs(Math.abs(n[0]) - 1) < 1e-6) [u, v, nomeU, nomeV] = [Z, Y, "Z", "Y"];
  else {
    const t: Vec3 = Math.abs(n[1]) < 0.9 ? Y : X;
    const w: Vec3 = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
    const lw = norma(w);
    v = w.map((x) => x / lw) as Vec3;
    u = [v[1] * n[2] - v[2] * n[1], v[2] * n[0] - v[0] * n[2], v[0] * n[1] - v[1] * n[0]];
    nomeU = "u";
    nomeV = "v";
  }
  const O = oc();
  const I = (d: Vec3) => props.wrapped.MomentOfInertia(new O.gp_Ax1(new O.gp_Pnt(...c), new O.gp_Dir(...d)));
  const Iu = I(u), Iv = I(v), J = I(n);
  const diag = I([(u[0] + v[0]) / Math.SQRT2, (u[1] + v[1]) / Math.SQRT2, (u[2] + v[2]) / Math.SQRT2]);
  // ∫(u−v)²/2 dA = diag → ∫uv = (Iu + Iv)/2 − diag (Iu = ∫v², Iv = ∫u²)
  const Iuv = (Iu + Iv) / 2 - diag;
  const m = (Iu + Iv) / 2, rr = Math.hypot((Iu - Iv) / 2, Iuv);
  const angulo = 2 * rr <= TOLERANCIA_PRINCIPAIS_IGUAIS * m ? 0 : (0.5 * Math.atan2(-2 * Iuv, Iu - Iv) * 180) / Math.PI;
  // fibra mais afastada: maior distância do centroide ao contorno, em u e em v
  let du = 0, dv = 0;
  for (const e of f.edges) {
    const [eu, ev] = afastamentos(e, c, [u, v]);
    du = Math.max(du, eu);
    dv = Math.max(dv, ev);
  }
  return {
    area: A, centroide: c, normal: n, u, v, nomeU, nomeV, Iu, Iv, Iuv, J, I1: m + rr, I2: m - rr, angulo,
    Wu: dv > 0 ? Iu / dv : 0, Wv: du > 0 ? Iv / du : 0, ku: Math.sqrt(Iu / A), kv: Math.sqrt(Iv / A),
  };
}

/** Autovalores/vetores de matriz 3×3 simétrica (Jacobi), em ordem crescente. */
function autovalores(m: number[][]): { valores: number[]; vetores: Vec3[] } {
  const a = m.map((r) => r.slice());
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 50; it++) {
    let p = 0, q = 1;
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) [p, q] = [i, j];
    if (Math.abs(a[p][q]) < 1e-12 * (Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]) + 1e-30)) break;
    const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
    const c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 3; k++) {
      const akp = a[k][p], akq = a[k][q];
      a[k][p] = c * akp - s * akq;
      a[k][q] = s * akp + c * akq;
    }
    for (let k = 0; k < 3; k++) {
      const apk = a[p][k], aqk = a[q][k];
      a[p][k] = c * apk - s * aqk;
      a[q][k] = s * apk + c * aqk;
    }
    for (let k = 0; k < 3; k++) {
      const vkp = v[k][p], vkq = v[k][q];
      v[k][p] = c * vkp - s * vkq;
      v[k][q] = s * vkp + c * vkq;
    }
  }
  const ordem = [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]);
  return { valores: ordem.map((i) => a[i][i]), vetores: ordem.map((i) => [v[0][i], v[1][i], v[2][i]] as Vec3) };
}

// ---------- verificar ----------

export interface ResultadoVerificacao {
  valida: boolean;
  faces: number;
  arestas: number;
  arestasCurtas: number;
  menorAresta: number;
  menorFace: number;
}

export function verificar(peca: Shape3D | null, limiteCurta = 0.01): ResultadoVerificacao {
  if (!peca) throw new Error("Não há peça.");
  const O = oc();
  const an = new O.BRepCheck_Analyzer(peca.wrapped, true, false, false);
  const valida = an.IsValid(peca.wrapped) as boolean;
  const comps = peca.edges.map((e) => measureLength(e));
  const areas = peca.faces.map((f) => measureArea(f));
  return {
    valida,
    faces: areas.length,
    arestas: comps.length,
    arestasCurtas: comps.filter((c) => c < limiteCurta).length,
    menorAresta: Math.min(...comps),
    menorFace: Math.min(...areas),
  };
}
