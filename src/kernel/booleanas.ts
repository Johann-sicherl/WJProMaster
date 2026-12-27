// Booleanas de sólido que devolvem a memória e conferem o resultado. Mesma conta do .fuse/.cut/.intersect do replicad
// (mesmo builder, mesma simplificação), mas com Clear() antes do delete(): sem ele, cada operação fica presa no kernel
// para sempre (de 0,2 MB num corte simples a vários MB numa peça de muitas faces) e o coletor de lixo do JS não a recolhe.
// Usar estas em vez das do replicad; quem monta o próprio builder (Splitter, Section, Fuse com folga) solta por `soltar`.
//
// O kernel erra calado em dois pontos (docs/global/afericao/frente-5.md §7), os dois tratados aqui:
// 1. Simplificar junta os arcos de um círculo que fecha uma calota de esfera por cima da emenda: a calota vira a esfera
//    inteira e as ENTRADAS ficam estragadas para as operações seguintes. `simplificar` ensaia numa cópia.
// 2. A interseção entre faces curvas se perde (tangente à emenda; toro com cilindro): `resultadoConfere` compara com as
//    entradas por raios, sem usar booleana. Reprovado: tenta de novo; sem saída, vira erro no recurso.
import { cast, getOC, isShape3D, type Face, type Shape3D } from "replicad";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Apagavel = { delete(): void };
type Classe = "BRepAlgoAPI_Fuse" | "BRepAlgoAPI_Cut" | "BRepAlgoAPI_Common";
type OC = Record<string, any>;

/** Apaga o builder de uma booleana e o que veio com ele. Ler Shape(), Modified()… antes. */
export function soltar(builder: { Clear(): void; delete(): void }, ...outros: Apagavel[]) {
  try {
    builder.Clear();
  } finally {
    for (const x of [builder, ...outros]) x.delete();
  }
}

// ---------- simplificação ----------
const ANGULO = 1e-3;

/** Vértices dos arcos que, juntos, fecham um círculo inteiro sobre uma mesma esfera (o caso 1). Quem recebe apaga. */
function verticesDeCalota(oc: OC, s: Shape3D): Apagavel[] {
  const circulos = new Map<string, { arcos: { v: any[]; hash: any }[]; volta: number }>();
  for (const f of s.faces) {
    if (f.geomType !== "SPHERE") continue;
    for (const e of f.edges) {
      if (e.geomType !== "CIRCLE") continue;
      const c = new oc.BRepAdaptor_Curve(e.wrapped), k = c.Circle(), p = k.Location(), eixo = k.Axis(), d = eixo.Direction();
      const n = [d.X(), d.Y(), d.Z()], s1 = n.find((x) => Math.abs(x) > 1e-6)! < 0 ? -1 : 1;
      const chave = [p.X(), p.Y(), p.Z(), k.Radius(), ...n.map((x) => x * s1)].map((x) => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join();
      const volta = Math.abs(c.LastParameter() - c.FirstParameter());
      for (const x of [d, eixo, p, k, c]) x.delete();
      const g = circulos.get(chave) ?? circulos.set(chave, { arcos: [], volta: 0 }).get(chave)!;
      if (g.arcos.some((x) => x.hash.isSame(e))) continue;
      g.volta += volta;
      g.arcos.push({ v: [], hash: e });
    }
  }
  const T = oc.TopAbs_ShapeEnum, fora: Apagavel[] = [];
  for (const g of circulos.values()) {
    if (g.arcos.length < 2 || Math.abs(g.volta - 2 * Math.PI) > 1e-3) continue;
    for (const a of g.arcos) {
      const ex = new oc.TopExp_Explorer(a.hash.wrapped, T.TopAbs_VERTEX, T.TopAbs_SHAPE);
      for (; ex.More(); ex.Next()) fora.push(ex.Current());
      ex.delete();
    }
  }
  return fora;
}

function unificar(oc: OC, forma: any, manter: Apagavel[]): any {
  const u = new oc.ShapeUpgrade_UnifySameDomain(forma, true, true, false);
  try {
    u.SetAngularTolerance(ANGULO);
    u.SetLinearTolerance(1e-7);
    for (const v of manter) u.KeepShape(v);
    u.Build();
    return u.Shape();
  } finally {
    u.delete();
  }
}

function valida(oc: OC, forma: any): boolean {
  const an = new oc.BRepCheck_Analyzer(forma, true, false, false);
  try {
    return an.IsValid(forma);
  } finally {
    an.delete();
  }
}

/** Cópia que não divide nada com o original (o que se faz nela não o altera). */
function copiar(oc: OC, forma: any): any {
  const t = new oc.gp_Trsf(), mk = new oc.BRepBuilderAPI_Transform(forma, t, true, false);
  try {
    return mk.Shape();
  } finally {
    mk.delete();
    t.delete();
  }
}

/** Resultado simplificado da booleana (null = vazio). Lê e solta tudo o que cria; o builder continua de quem chamou. */
export function simplificar(mk: any): Shape3D | null {
  const oc = getOC() as unknown as OC;
  const ler = (forma: any): Shape3D | null => {
    try {
      return forma.IsNull() ? null : (cast(forma) as unknown as Shape3D);
    } finally {
      forma.delete();
    }
  };
  const bruto = ler(mk.Shape());
  if (!bruto) return null;
  const calota = verticesDeCalota(oc, bruto);
  if (!calota.length) {
    bruto.delete();
    mk.SimplifyResult(true, true, ANGULO);
    return ler(mk.Shape());
  }
  try {
    const copia = copiar(oc, bruto.wrapped), ensaio = unificar(oc, copia, []);
    copia.delete();
    if (!ensaio.IsNull() && valida(oc, ensaio)) return ler(ensaio);
    ensaio.delete();
    return ler(unificar(oc, bruto.wrapped, calota));
  } finally {
    for (const v of calota) v.delete();
    bruto.delete();
  }
}

// ---------- conferência por raios ----------
type Caixa = [number, number, number, number, number, number];
type Curva = { tipo: string; caixa: Caixa; eixo: number[] | null };

function caixaDe(oc: OC, forma: any): Caixa | null {
  const b = new oc.Bnd_Box();
  try {
    oc.BRepBndLib.Add(forma, b, false);
    if (b.IsVoid()) return null;
    const p = b.CornerMin(), q = b.CornerMax();
    const r: Caixa = [p.X(), p.Y(), p.Z(), q.X(), q.Y(), q.Z()];
    p.delete();
    q.delete();
    return r;
  } finally {
    b.delete();
  }
}
const juntas = (a: Caixa, b: Caixa) => [0, 1, 2].every((i) => a[i] <= b[i + 3] && b[i] <= a[i + 3]);

const ROLICAS = ["CYLINDRE", "CONE"], REDONDAS = ["SPHERE", "TORUS"];

function curvas(oc: OC, faces: Face[], perto: Caixa): Curva[] {
  const r: Curva[] = [];
  for (const f of faces) {
    const tipo = f.geomType;
    if (tipo === "PLANE") continue;
    const caixa = caixaDe(oc, f.wrapped);
    if (!caixa || !juntas(caixa, perto)) continue;
    let eixo: number[] | null = null;
    if (ROLICAS.includes(tipo)) {
      const s = new oc.BRepAdaptor_Surface(f.wrapped, false), g = tipo === "CONE" ? s.Cone() : s.Cylinder(), a = g.Axis(), d = a.Direction();
      eixo = [d.X(), d.Y(), d.Z()];
      for (const x of [d, a, g, s]) x.delete();
    }
    r.push({ tipo, caixa, eixo });
  }
  return r;
}

/** Região comum às duas caixas, quando há um par de faces curvas em que o kernel pode perder a interseção. */
function regiaoDeRisco(oc: OC, a: Shape3D, b: Shape3D): Caixa | null {
  const fb = b.faces;
  if (fb.every((f) => f.geomType === "PLANE")) return null;
  const ca = caixaDe(oc, a.wrapped), cb = caixaDe(oc, b.wrapped);
  if (!ca || !cb || !juntas(ca, cb)) return null;
  const x = curvas(oc, fb, ca);
  if (!x.length) return null;
  const y = curvas(oc, a.faces, cb);
  const arriscado = (p: Curva, q: Curva) => {
    if (REDONDAS.includes(p.tipo) || REDONDAS.includes(q.tipo)) return true;
    if (!p.eixo || !q.eixo) return false; // superfície livre: não é o caso daqui
    return Math.abs(p.eixo[0] * q.eixo[0] + p.eixo[1] * q.eixo[1] + p.eixo[2] * q.eixo[2]) < 1 - 1e-9;
  };
  if (!x.some((p) => y.some((q) => juntas(p.caixa, q.caixa) && arriscado(p, q)))) return null;
  return [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.max(ca[i], cb[i]) : Math.min(ca[i], cb[i]))) as Caixa;
}

const LADO = 64;
/** Direção oblíqua dos raios e o plano deles: nenhuma parede comum de peça fica paralela ao raio. */
const W = [0.4243, 0.3017, 0.8538], U = [0.8956, -0.0207, -0.4377];
const BASE = (() => {
  const w = W.map((v) => v / Math.hypot(...W)), k = U[0] * w[0] + U[1] * w[1] + U[2] * w[2];
  const u0 = U.map((v, i) => v - k * w[i]), u = u0.map((v) => v / Math.hypot(...u0));
  return { u, w, v: [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]] };
})();

interface Grade { x0: number; y0: number; passo: number; nx: number; ny: number }

/** Cruzamentos de cada raio da grade com a malha: pares (altura, +1 entra / −1 sai). */
function atravessar(s: Shape3D | null, g: Grade, desvio: number): number[][] {
  const r: number[][] = Array.from({ length: g.nx * g.ny }, () => []);
  if (!s) return r;
  const oc = getOC() as unknown as OC, forma = copiar(oc, s.wrapped); // a malha não fica guardada na peça
  const c = cast(forma) as unknown as Shape3D;
  forma.delete();
  const m = c.mesh({ tolerance: desvio, angularTolerance: 0.5 });
  c.delete();
  const { u, v, w } = BASE, P = m.vertices, T = m.triangles, n = P.length / 3;
  const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = P[3 * i], b = P[3 * i + 1], d = P[3 * i + 2];
    X[i] = (a * u[0] + b * u[1] + d * u[2] - g.x0) / g.passo;
    Y[i] = (a * v[0] + b * v[1] + d * v[2] - g.y0) / g.passo;
    Z[i] = a * w[0] + b * w[1] + d * w[2];
  }
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], d = T[t + 2];
    const y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[d]))), y1 = Math.min(g.ny - 1, Math.floor(Math.max(Y[a], Y[b], Y[d])));
    if (y0 > y1) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[d]))), x1 = Math.min(g.nx - 1, Math.floor(Math.max(X[a], X[b], X[d])));
    if (x0 > x1) continue;
    const area = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]);
    if (Math.abs(area) < 1e-14) continue;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const p = ((X[d] - X[b]) * (j - Y[b]) - (i - X[b]) * (Y[d] - Y[b])) / area, q = ((X[a] - X[d]) * (j - Y[d]) - (i - X[d]) * (Y[a] - Y[d])) / area, o = 1 - p - q;
      if (p < 0 || q < 0 || o < 0) continue;
      r[j * g.nx + i].push(p * Z[a] + q * Z[b] + o * Z[d], area > 0 ? -1 : 1);
    }
  }
  return r;
}

/**
 * O sólido `r` é mesmo a operação entre `a` e `b`? Sem booleana: em cada raio, o trecho dentro de `r` tem de ser o que se
 * tira dos trechos de `a` e de `b`. O que as malhas têm de imprecisão entra na tolerância; diferença do tamanho dela não
 * é acusada (é conferência contra interseção perdida, não medida fina).
 */
function resultadoConfere(classe: Classe, a: Shape3D, b: Shape3D, r: Shape3D | null, regiao: Caixa): boolean {
  const cantos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [regiao[i & 1 ? 3 : 0], regiao[i & 2 ? 4 : 1], regiao[i & 4 ? 5 : 2]]);
  const proj = (e: number[]) => cantos.map((c) => c[0] * e[0] + c[1] * e[1] + c[2] * e[2]);
  const px = proj(BASE.u), py = proj(BASE.v);
  const x0 = Math.min(...px), y0 = Math.min(...py), lx = Math.max(...px) - x0, ly = Math.max(...py) - y0;
  const diag = Math.hypot(lx, ly), passo = Math.max(lx, ly) / LADO;
  if (!(passo > 1e-6)) return true;
  // meio passo para dentro e fora de centro: raio não passa por vértice de malha simétrica
  const g: Grade = { x0: x0 + passo * 0.4871, y0: y0 + passo * 0.5113, passo, nx: Math.max(1, Math.floor(lx / passo)), ny: Math.max(1, Math.floor(ly / passo)) };
  const desvio = diag / 400;
  const [ra, rb, rr] = [a, b, r].map((s) => atravessar(s, g, desvio));
  let errado = 0, folga = 0;
  for (let i = 0; i < ra.length; i++) {
    const ev: [number, number, number][] = [];
    [ra[i], rb[i], rr[i]].forEach((l, q) => { for (let k = 0; k < l.length; k += 2) ev.push([l[k], q, l[k + 1]]); });
    if (!ev.length) continue;
    const n = [0, 0, 0];
    for (const [, q, s] of ev) n[q] += s;
    if (n[0] || n[1] || n[2]) continue; // raio que passou na fresta entre dois triângulos
    ev.sort((p, q) => p[0] - q[0]);
    let antes = ev[0][0];
    for (const [z, q, s] of ev) {
      const A = n[0] > 0, B = n[1] > 0, certo = classe === "BRepAlgoAPI_Fuse" ? A || B : classe === "BRepAlgoAPI_Cut" ? A && !B : A && B;
      // dois corpos do resultado no mesmo lugar: a união não aconteceu
      if (certo !== n[2] > 0 || (n[2] > 1 && n[0] < 2 && n[1] < 2)) errado += z - antes;
      n[q] += s;
      antes = z;
    }
    folga += ev.length;
  }
  return errado <= 4 * desvio * folga;
}

// ---------- operação ----------
/** Afastamentos da ferramenta (mm) para tentar de novo: metade da tolerância do kernel, então nada deixa de encostar. */
const AFASTAMENTOS: [number, number, number][] = [[0, 0, 0], [3e-8, 2e-8, -2.5e-8], [-2.5e-8, 3e-8, 2e-8]];

function umaVez(oc: OC, classe: Classe, a: Shape3D, b: Shape3D, verbo: string): Shape3D {
  const mk = new oc[classe](a.wrapped, b.wrapped);
  try {
    mk.Build();
    const r = simplificar(mk);
    if (!r || !isShape3D(r)) throw new Error(`Could not ${verbo} as a 3d shape`);
    return r;
  } finally {
    soltar(mk);
  }
}

function operar(classe: Classe, a: Shape3D, b: Shape3D, verbo: string): Shape3D {
  const oc = getOC() as unknown as OC, regiao = regiaoDeRisco(oc, a, b);
  const r = umaVez(oc, classe, a, b, verbo);
  if (!regiao || resultadoConfere(classe, a, b, r, regiao)) return r;
  r.delete();
  throw new Error("reprovado");
}

/** a ∪ b */
export const unirSolidos = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Fuse", a, b, "fuse");
/** a − b */
export const cortarSolido = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Cut", a, b, "cut");
/** a ∩ b */
export const comumSolidos = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Common", a, b, "intersect");

export const _teste = { umaVez, regiaoDeRisco, resultadoConfere, AFASTAMENTOS };
