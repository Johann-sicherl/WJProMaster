// Medições da disposição estrutural (docs/funcional/estrutura-aeronave.md §3). Não é do app nem do `pnpm teste`:
// só gera os números da especificação. Rodar: npx tsx scripts/medicoes-estrutura/m1-oco.ts
import opencascade from "replicad-opencascadejs";
import { cast, getOC, makeBox, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { montarAsa, type AsaGuiada, type EstacaoPronta } from "../../src/aerofolios/asa";
import type { ParteAsa, ParteFuselagem } from "../../src/aeronave/modelos";
import { superficieFuselagem } from "../../src/aeronave/fuselagem";
import { secaoLivre } from "./secao";
import { solidoAsa } from "../../src/kernel/asa";
import { solidoFuselagem } from "../../src/kernel/fuselagem";
import { volumeFino } from "../../src/kernel/avaliar";
import { listarSolidos } from "../../src/kernel/topologia";
import type { FeatureFuselagem, SecaoFuselagem } from "../../src/aeronave/tipos";
import type { ParamAsa, Vec3 } from "../../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
export const oc = getOC() as any;
export type P2 = [number, number];

export const agora = () => performance.now();
export function tempo<T>(f: () => T): [T, number] { const t = agora(); const r = f(); return [r, agora() - t]; }
export const s1 = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
export const memoria = () => Math.round(process.memoryUsage().rss / 1048576);

export function valido(s: Shape3D): boolean {
  const an = new oc.BRepCheck_Analyzer(s.wrapped, true, false, false);
  const v = an.IsValid(s.wrapped);
  an.delete();
  return v;
}

/** Booleana com listas numa operação só (aeronave.md §3.7). Não apaga as entradas. */
export function booleana(tipo: "Fuse" | "Cut" | "Common", a: Shape3D[], b: Shape3D[]): Shape3D {
  const la = new oc.NCollection_List_TopoDS_Shape(), lb = new oc.NCollection_List_TopoDS_Shape();
  a.forEach((x) => la.Append(x.wrapped));
  b.forEach((x) => lb.Append(x.wrapped));
  const op = new oc[`BRepAlgoAPI_${tipo}`]();
  op.SetArguments(la);
  op.SetTools(lb);
  op.SetRunParallel(false);
  op.Build();
  if (op.HasErrors()) throw new Error(`${tipo}: erro do kernel`);
  const r = cast(op.Shape()) as Shape3D;
  for (const x of [op, la, lb]) x.delete();
  return r;
}

export interface Malha { vertices: number[]; triangulos: number[]; n: number; abertas: number; volume: number; ms: number }
/** Malha, arestas fora de par (vértices soldados a 1e-5 mm, como num STL lido de volta) e volume pela malha (segundo caminho). */
export function malhar(s: Shape3D, tol = 0.05, ang = 0.3): Malha {
  const t0 = agora();
  const m = s.mesh({ tolerance: tol, angularTolerance: ang });
  const ms = agora() - t0;
  oc.BRepTools.Clean(s.wrapped, false);
  const v = m.vertices, t = m.triangles;
  const id = new Map<string, number>(), rep: number[] = [];
  for (let i = 0; i < v.length; i += 3) {
    const k = `${Math.round(v[i] * 1e5)},${Math.round(v[i + 1] * 1e5)},${Math.round(v[i + 2] * 1e5)}`;
    let j = id.get(k);
    if (j === undefined) id.set(k, (j = i / 3));
    rep.push(j);
  }
  const ar = new Map<string, number>();
  let vol = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [rep[t[i]], rep[t[i + 1]], rep[t[i + 2]]];
    vol += (v[3 * a] * (v[3 * b + 1] * v[3 * c + 2] - v[3 * b + 2] * v[3 * c + 1]) - v[3 * a + 1] * (v[3 * b] * v[3 * c + 2] - v[3 * b + 2] * v[3 * c])
      + v[3 * a + 2] * (v[3 * b] * v[3 * c + 1] - v[3 * b + 1] * v[3 * c])) / 6;
    if (a === b || b === c || c === a) continue;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = p < q ? `${p}_${q}` : `${q}_${p}`;
      ar.set(k, (ar.get(k) ?? 0) + (p < q ? 1 : -1));
    }
  }
  return { vertices: v, triangulos: t, n: t.length / 3, abertas: [...ar.values()].filter((x) => x).length, volume: vol, ms };
}

export function resumo(nome: string, s: Shape3D, ms: number, extra = "", tol = 0.05): Malha {
  const m = malhar(s, tol);
  const v = volumeFino(s);
  console.log(`${nome.padEnd(46)} ${s1(ms).padStart(8)} | ${listarSolidos(s).length} sól. ${valido(s) ? "válido" : "INVÁLIDO"} | ${(v / 1000).toFixed(2)} cm³ (malha ${(100 * (m.volume / v - 1)).toFixed(2)} %) | ${m.n} tri, ${m.abertas} abertas, ${s1(m.ms)}${extra ? ` | ${extra}` : ""}`);
  return m;
}

// ---------- asa interna por perfil deslocado ----------

/**
 * Asa deslocada `t` mm para dentro: em cada estação, erosão da seção por um disco de raio t (secaoLivre), nas mesmas
 * estações. `sobra` prolonga as pontas para o corte não ter faces coincidentes. `vaoFuga`: vão mínimo onde o oco acaba.
 */
export function asaInterna(p: ParamAsa, t: number, { sobraRaiz = 1, sobraPonta = 1, vaoFuga = 0.5 } = {}): Shape3D {
  const m = montarAsa({ ...p, pose: undefined } as ParamAsa);
  const n = 41;
  const sec = m.secoes.map((s) => secaoLivre(s.extradorso.map((q): P2 => [q[0], q[1]]), s.intradorso.map((q): P2 => [q[0], q[1]]), t, vaoFuga, n));
  const z = m.secoes.map((s) => s.z);
  // prolonga em linha reta (painel regrado)
  const estica = (i: number, j: number, d: number) => {
    const k = d / Math.abs(z[j] - z[i]);
    const f = (a: P2[], b: P2[]) => a.map(([x, y], q): P2 => [x + (x - b[q][0]) * k, y + (y - b[q][1]) * k]);
    sec[i] = { ext: f(sec[i].ext, sec[j].ext), int: f(sec[i].int, sec[j].int) };
  };
  const u = sec.length - 1;
  if (sobraRaiz && !p.inteira) { estica(0, 1, sobraRaiz); z[0] -= sobraRaiz; }
  if (sobraPonta) { estica(u, u - 1, sobraPonta); z[u] += sobraPonta; }
  const estacoes = sec.map(({ ext, int }, i): EstacaoPronta => {
    const [x0, y0] = ext[0], corda = ext[n - 1][0] - x0;
    const un = (l: P2[]) => l.map(([x, y]): P2 => [(x - x0) / corda, (y - y0) / corda]);
    return { x: x0, y: y0, z: z[i], corda, nome: String(i), extradorso: un(ext), intradorso: un(int), espessura: 100, torcao: 0, eixoTorcao: 25 };
  });
  const g: AsaGuiada = { estacoes, lado: 1, desvio: 0, limite: null, avisos: [] };
  return solidoAsa({ ...p, incidencia: 0, vertical: false, fugaMinima: 0, ponta: "reta", espelhar: false, pose: undefined } as ParamAsa, g).solido;
}

export const asaExterna = (p: ParamAsa) => solidoAsa({ ...p, pose: undefined, espelhar: false } as ParamAsa).solido;

// ---------- fuselagem interna por tabela deslocada ----------

export const fus = (secoes: SecaoFuselagem[]): Shape3D =>
  solidoFuselagem({ id: "f", nome: "F", tipo: "fuselagem", suprimida: false, aeronave: "a", espelhar: false, modo: "secoes", pose: { x: 0, y: 0, z: 0, giro: 0 }, secoes } as unknown as FeatureFuselagem).solidos[0];

export const secoesDe = (p: ParteFuselagem) => p.secoes;
export type { ParteAsa, ParteFuselagem, Vec3 };

/** Caixa com o centro dado, girada em torno de Y pelo centro: placa de nervura. */
export function placa(cx: number, cz: number, compr: number, esp: number, graus: number, alt = 200, cy = 0): Shape3D {
  const b = makeBox([-compr / 2, -alt / 2, -esp / 2], [compr / 2, alt / 2, esp / 2]) as Shape3D;
  return b.rotate(graus, [0, 0, 0], [0, 1, 0]).translate([cx, cy, cz]) as Shape3D;
}

// ---------- espessura real ----------

/** Distância de pontos da malha interna à forma externa (mín., média, máx.), só nos pontos longe das bocas. */
export function espessuraReal(externa: Shape3D, interna: Shape3D, usar: (v: Vec3) => boolean, quantos = 150, distancia?: (p: Vec3) => number): { min: number; med: number; max: number; ondeMin: Vec3; ondeMax: Vec3 } {
  const m = malhar(interna, distancia ? 0.05 : 0.005, 0.3);
  const pts: Vec3[] = [];
  for (let i = 0; i < m.vertices.length; i += 3) {
    const q: Vec3 = [m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]];
    if (usar(q)) pts.push(q);
  }
  // pontos no meio dos triângulos também: os vértices da malha ficam quase todos nas estações
  for (let i = 0; i < m.triangulos.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.triangulos[i + k] * 3);
    const q = [0, 1, 2].map((k) => (m.vertices[a + k] + m.vertices[b + k] + m.vertices[c + k]) / 3) as Vec3;
    if (usar(q)) pts.push(q);
  }
  const passo = Math.max(1, Math.floor(pts.length / quantos));
  // distância exata ponto-triângulo à malha fina da externa (erro ≤ 0,005 mm); a do kernel leva segundos por ponto
  const e = distancia ? null : malhar(externa, 0.005, 0.1);
  let min = Infinity, max = 0, soma = 0, k = 0, ondeMin: Vec3 = [0, 0, 0], ondeMax: Vec3 = [0, 0, 0];
  for (let i = 0; i < pts.length; i += passo) {
    const d = e ? distanciaMalha(pts[i], e) : distancia!(pts[i]);
    if (d < min) { min = d; ondeMin = pts[i]; }
    if (d > max) { max = d; ondeMax = pts[i]; }
    soma += d; k++;
  }
  return { min, med: soma / k, max, ondeMin, ondeMax };
}

/** Meia seção (z, y) de uma linha da tabela, pela conta do motor. */
function secaoPura(s: { altura: number; largura: number; centroY: number; canto: number }): (t: number) => P2 {
  const q = superficieFuselagem({ modo: "secoes", secoes: [{ ...s, id: 1, x: 0 }, { ...s, id: 2, x: 1 }] } as unknown as FeatureFuselagem)!;
  return (t) => { const v = q.ponto(0, t, "esquerda"); return [v[2], v[1]]; };
}
/** Distância de um ponto a uma linha quebrada. */
function dist2(p: P2, l: P2[]): number {
  let m = Infinity;
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], u: P2 = [l[i][0] - a[0], l[i][1] - a[1]], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1)));
    m = Math.min(m, Math.hypot(a[0] + k * u[0] - p[0], a[1] + k * u[1] - p[1]));
  }
  return m;
}
const ladoNaSecao = (s: SecaoFuselagem) => s.altura > 0 && s.largura > 0;
/**
 * Tabela da fuselagem interna. `fina` = false: as mesmas seções com 2t a menos. `fina` = true: uma seção a cada
 * `passo` mm lida da própria pele, com t dividido pelo cosseno da inclinação de cada lado.
 */
export function secoesInternas(secoes: SecaoFuselagem[], esp: number | { t: (x: number) => number; xs: number[] }, fina: boolean, ler: (x: number) => { altura: number; largura: number; centroY: number; canto: number }, passo = 12): SecaoFuselagem[] {
  if (typeof esp === "number" && !fina) return secoes.map((s) => ({ ...s, altura: s.altura - 2 * esp, largura: s.largura - 2 * esp })).filter((s) => ladoNaSecao(s) && s.altura > 1 && s.largura > 1);
  const a = secoes[0].x, b = secoes[secoes.length - 1].x, n = Math.ceil((b - a) / passo), out: SecaoFuselagem[] = [];
  const xs = typeof esp === "number" ? Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n) : esp.xs;
  for (const [i, x] of xs.entries()) {
    const t = typeof esp === "number" ? esp : esp.t(x), h = 0.01, p = ler(Math.max(a, x - h)), q = ler(Math.min(b, x + h)), s = ler(x), d = Math.min(b, x + h) - Math.max(a, x - h);
    const inc = (f: (v: typeof s) => number) => Math.hypot(1, (f(q) - f(p)) / d);
    const cima = t * inc((v) => v.centroY + v.altura / 2), baixo = t * inc((v) => v.centroY - v.altura / 2), lado = t * inc((v) => v.largura / 2);
    const altura = s.altura - cima - baixo, largura = s.largura - 2 * lado;
    if (altura > 2 && largura > 2) {
      const c = { id: i + 1, x, altura, largura, centroY: s.centroY + (baixo - cima) / 2, canto: 0 };
      // canto da interna: o que deixa a quina (t = 0,2 a 0,3 da meia seção) à mesma distância da pele
      const quina = (canto: number) => { const f = secaoPura({ ...c, canto }); return Math.min(...[0.2, 0.25, 0.3].map((u) => dist2(f(u), fora))); };
      const g = secaoPura(s), fora = Array.from({ length: 201 }, (_, k) => g(k / 200));
      const alvo = (Math.min(cima, baixo) + lado) / 2;
      // a distância não tem sinal: subir de 1 em 1 até a primeira passagem, senão a raiz cai no lado de fora da pele
      let b0 = 0;
      while (b0 < 100 && quina(b0) > alvo) b0++;
      let a0 = Math.max(0, b0 - 1);
      for (let k = 0; k < 14 && b0 > a0; k++) { const m = (a0 + b0) / 2; if (quina(m) > alvo) a0 = m; else b0 = m; }
      out.push({ ...c, canto: a0 });
    }
  }
  return out;
}

/** Menor distância de um ponto aos triângulos da malha. */
export function distanciaMalha(p: Vec3, m: Malha): number {
  const v = m.vertices, T = m.triangulos;
  let menor = Infinity;
  const pr = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => ax * bx + ay * by + az * bz;
  for (let i = 0; i < T.length; i += 3) {
    const a = 3 * T[i], b = 3 * T[i + 1], c = 3 * T[i + 2];
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    const px = p[0] - v[a], py = p[1] - v[a + 1], pz = p[2] - v[a + 2];
    const uu = pr(ux, uy, uz, ux, uy, uz), ww = pr(wx, wy, wz, wx, wy, wz), uw = pr(ux, uy, uz, wx, wy, wz), pu = pr(px, py, pz, ux, uy, uz), pw = pr(px, py, pz, wx, wy, wz);
    const det = uu * ww - uw * uw, s = (pu * ww - pw * uw) / det, t = (pw * uu - pu * uw) / det;
    const em = (s: number, t: number) => (px - s * ux - t * wx) ** 2 + (py - s * uy - t * wy) ** 2 + (pz - s * uz - t * wz) ** 2;
    const lim = (x: number) => Math.max(0, Math.min(1, x));
    let d: number;
    if (det > 0 && s >= 0 && t >= 0 && s + t <= 1) d = em(s, t);
    else {
      const q = lim((pw - pu + uu - uw) / (uu + ww - 2 * uw || 1));
      d = Math.min(em(lim(pu / (uu || 1)), 0), em(0, lim(pw / (ww || 1))), em(1 - q, q));
    }
    if (d < menor) menor = d;
  }
  return Math.sqrt(menor);
}

/** Menor distância de um ponto à pele calculada da fuselagem (malha grossa e refino por passos). */
export function distanciaPele(p: Vec3, s: { x0: number; x1: number; ponto(x: number, t: number, l: "esquerda" | "direita"): Vec3 }): number {
  const l = p[2] >= 0 ? "esquerda" : "direita";
  const d = (x: number, t: number) => { const q = s.ponto(Math.max(s.x0, Math.min(s.x1, x)), Math.max(0, Math.min(1, t)), l); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); };
  let x = p[0], t = 0.5, m = Infinity;
  for (let i = -10; i <= 10; i++) for (let j = 0; j <= 40; j++) { const k = d(p[0] + i, j / 40); if (k < m) { m = k; x = p[0] + i; t = j / 40; } }
  for (let hx = 1, ht = 1 / 40; hx > 1e-4; ) {
    let melhor = false;
    for (const [a, b] of [[hx, 0], [-hx, 0], [0, ht], [0, -ht]]) { const k = d(x + a, t + b); if (k < m - 1e-9) { m = k; x += a; t += b; melhor = true; } }
    if (!melhor) { hx /= 2; ht /= 2; }
  }
  return m;
}

/** Sólido com cavidades fechadas, sem booleana: a casca de cada célula entra invertida no sólido de fora. As células precisam estar inteiras lá dentro. */
export function comCavidades(fora: Shape3D, celulas: Shape3D[]): Shape3D {
  const casca = (s: Shape3D) => { const e = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); return cast(e.Current()); };
  const mk = new oc.BRepBuilderAPI_MakeSolid();
  mk.Add(casca(fora).wrapped);
  for (const c of celulas) mk.Add(cast((casca(c).wrapped as any).Reversed()).wrapped);
  const r = cast(mk.Solid()) as Shape3D;
  mk.delete();
  return r;
}

/** Espessura da parede da fuselagem ao longo de X com uma caverna de altura `h` e alma `e` em cada posição, com rampa dos dois lados (`rampa` = comprimento ÷ altura; 1 = 45°) (imprime em pé sem suporte). */
export function comCavernas(x0: number, x1: number, t: number, cavernas: number[], h: number, e: number, passo = 12, rampa = 1) {
  const f = (x: number) => { let m = 0; for (const c of cavernas) m = Math.max(m, Math.min(h, h - (Math.abs(x - c) - e / 2) / rampa)); return t + m; };
  const xs = new Set<number>();
  for (const c of cavernas) for (const d of [e / 2, e / 2 + h * rampa]) { xs.add(c - d); xs.add(c + d); }
  const q = [...xs], n = Math.ceil((x1 - x0) / passo);
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; if (!cavernas.some((c) => Math.abs(x - c) < e / 2 + h * rampa + 1)) q.push(x); }
  return { t: f, xs: q.filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b) };
}
