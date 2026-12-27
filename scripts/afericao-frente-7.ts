// Aferição independente da frente 7 (WJCalcEng): cada calculadora contra solução exata ou algoritmo próprio e diferente.
// Critérios, tolerâncias e veredito: docs/global/afericao/frente-7.md. Nenhuma referência usa o motor do app.
// Sem argumento: só falha com caso fora de REPROVADOS, ou com reprovado que voltou a passar. `--tabela`: linhas do documento.
import { createRequire, registerHooks } from "node:module";
import { calcularDoc, docNovo, type DocCg2d } from "../src/calceng/cg2d";
import { CALCULADORAS, fracao, valoresDe, type Resultado, type Valores } from "../src/calceng/calculadoras";
import { CALCULO } from "../src/calceng/calculo";
import * as op from "../src/esboco/operacoes";
import { novaFeature, type Feature, type FeatureEsboco } from "../src/model";

/** casos que reprovaram na aferição, à espera de correção no app (motivos no documento) */
const REPROVADOS = new Set<string>([
  "1.7 Ix: retângulo 10×10 a 100 m da origem",
  "1.7 Iy: retângulo 10×10 a 100 m da origem",
  "1.8 J: retângulo 10×10 a 100 m da origem",
  "1.12 Ix de massa: retângulo 10×10 a 100 m da origem",
  "1.12 Iy de massa: retângulo 10×10 a 100 m da origem",
  "1.13 Iz de massa: retângulo 10×10 a 100 m da origem",
  "2.1 fração de 100000.1234567",
  "2.1 fração de 123456.7891",
  "2.1 fração de 25000.31831",
  "2.2 1e-11x + 0 = 0x + 1e-11",
  "2.4 raiz maior de 1x² + 10000000x + 1",
  "2.4 raiz menor de 1x² + -100000000x + 1",
  "2.4 raiz menor de 0.00001x² + 0.000001x + 2e-8",
  "2.4 raiz maior de 0.00001x² + 0.000001x + 2e-8",
  "2.3 Δ de 0.00001x² + 0.000001x + 2e-8",
  "2.7 yv de 0.00001x² + 0.000001x + 2e-8",
  "2.4 raiz menor de 1x² + 0x + -1e-13",
  "2.4 raiz maior de 1x² + 0x + -1e-13",
  "2.3 Δ de 1x² + 0x + -1e-13",
  "2.6 produto das raízes de 1x² + 0x + -1e-13",
  "2.5 parte real: 1x² + 0x + 1e-13",
  "2.5 parte imaginária: 1x² + 0x + 1e-13",
  "2.8 classe: treliça em unidades mistas (2,1e11 e 1)",
  "2.8 maior erro da solução: treliça em unidades mistas (2,1e11 e 1)",
  "2.11 maior erro de x, y, z: diagonal 10⁴; 1; 10⁻³",
  "2.11 maior erro de x, y, z: coeficientes 10⁻⁴",
  "2.10 D na tela: diagonal 10⁴; 1; 10⁻³",
  "2.11 classe: diagonal 10⁴; 1; 10⁻³ (x = 2, y = 300, z = 4000)",
  "2.14 10⁻⁵x² + 10⁻⁶x + 2·10⁻⁸ < 0 contém −0,05",
  "2.15 massa negativa (F = −10 N, a = 2): avisa",
  "2.16 peso de 0,02 g na tela (N)",
  "2.19 S7.4 plano com μc 0,6 > μe 0,5: avisa",
  "2.19 S7.4 plano com μe negativo: avisa",
  "2.18 S7.4 θ = 120° (N negativa): avisa",
  "2.19 S7.4 θ = −36,87°: avisa ou diz que desce",
  "2.19 S7.4 bloco com μc 0,6 > μe 0,5 e F = 55 N: avisa",
  "2.19 S7.4 bloco com μ negativos: avisa",
  "2.23 S7.5 θ = -90°: não diz \"motor\" nem \"resistente\"",
  "2.25 massa negativa: avisa",
  "3.3 tangente a e^(−x) em 8: inclinação lida",
  "3.2 f = ln(x) em −1 (f não existe): não mostra derivada finita",
  "3.2 f = √(x)·√(x) em −2 (f não existe): não mostra derivada finita",
  "3.6 ∫ sen(x)^2 de 0 a 4pi: valor",
  "3.5 ∫ sen(x)^2 de 0 a 4pi: valor exato impresso",
  "3.6 ∫ cos(x)^2 de 0 a 4pi: valor",
  "3.5 ∫ cos(x)^2 de 0 a 4pi: valor exato impresso",
  "3.6 ∫ (311·sen(120pi·x))^2 de 0 a 1/30: valor",
  "3.5 ∫ (311·sen(120pi·x))^2 de 0 a 1/30: valor exato impresso",
  "3.6 ∫ |sen(x)| de 0 a 4pi: valor",
  "3.6 ∫ cos(40·pi·x)^2 de 0 a 1: valor",
  "3.5 ∫ cos(40·pi·x)^2 de 0 a 1: valor exato impresso",
  "3.6 ∫ sen(100x)^2 de 0 a pi: valor",
  "3.5 ∫ sen(100x)^2 de 0 a pi: valor exato impresso",
  "3.6 ∫ 1/(x − 1/3) de 0 a 1 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ 1/(3x − 1)^2 de 0 a 1 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ 1/(x − pi/10) de 0 a 1 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ tg(x) de 0 a 2 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ 1/(x² − 2) de 0 a 2 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ 1/x² de −1 a 2 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ 1/x de −1 a 2 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ sec(x) de 0 a 3 diverge: avisa que é imprópria ou não dá número",
  "3.6 ∫ 1/√x de 0 a 1 converge para 2: valor certo, ou aviso sem dizer que diverge",
  "3.6 ∫ ln(x) de 0 a 1 converge para -1: valor certo, ou aviso sem dizer que diverge",
  "3.7 área total de sen(x) de 0 a 20pi",
  "3.7 área total de sen(100x) de 0 a 2pi",
  "3.7 área total de sen(2x) de 0 a 4pi",
  "3.8 tg(pi/2): não mostra número finito",
  "T 0.00149 lido da tela",
  "T 0.000149 lido da tela",
  "T 0.00015 lido da tela",
  "T 0.00055 lido da tela",
  "G parábola x² − 5x + 6: eixo y com números",
  "G inequação 2x + 1 < 7: eixo y com números",
  "G primitiva de cos(x): eixo y com números",
  "G área de x³ − x de 0 a 2: eixo y com números",
  "G derivada de x² em 1: eixo y com números",
]);

const PI = Math.PI, RAD = PI / 180;
// tolerâncias, fixadas antes de medir (motivos no documento)
const EXATO = 1e-9, INTEGRAL = 1e-6, EXTREMO = 5e-4, TELA = 5e-3, LIVRE = 1e-3, PX = 0.11;
type Faixa = "comum" | "extremo" | "fora";
interface Linha { g: string; faixa: Faixa; nome: string; app: string; ref: string; dif: string; tol: string; ok: boolean }
const linhas: Linha[] = [];
const curto = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(9))) : String(v));
const tentar = <T,>(f: () => T, falha: T): T => { try { return f(); } catch (e) { console.error("  lançou:", (e as Error).message); return falha; } };
/** `rel`: tolerância relativa à referência; com referência 0, ou `escala` dada, relativa à escala */
function num(g: string, faixa: Faixa, nome: string, app: () => number | undefined, ref: number, tol = EXATO, escala = Math.abs(ref) || 1) {
  const a = tentar(app, NaN) ?? NaN, d = (a - ref) / escala;
  linhas.push({ g, faixa, nome, app: curto(a), ref: curto(ref), dif: Number.isFinite(d) ? d.toExponential(1) : "—", tol: String(tol), ok: Math.abs(d) <= tol });
}
function fato(g: string, faixa: Faixa, nome: string, app: () => unknown, ref: unknown) {
  const a = String(tentar(app, "lançou erro"));
  linhas.push({ g, faixa, nome, app: a, ref: String(ref), dif: "—", tol: "igual", ok: a === String(ref) });
}

// =============================== referências ===============================

// ---------- frações exatas (BigInt) ----------
type Fr = { p: bigint; q: bigint };
const mdc = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const fr = (p: bigint, q = 1n): Fr => { if (q < 0n) [p, q] = [-p, -q]; const m = mdc(p, q) || 1n; return { p: p / m, q: q / m }; };
/** valor decimal como foi digitado ("0.1" é 1/10, não o binário mais próximo) */
const dec = (v: number): Fr => {
  const [m, e] = v.toExponential().split("e"), [i, f = ""] = m.split("."), k = Number(e) - f.length;
  return k >= 0 ? fr(BigInt(i + f) * 10n ** BigInt(k)) : fr(BigInt(i + f), 10n ** BigInt(-k));
};
const mais = (a: Fr, b: Fr) => fr(a.p * b.q + b.p * a.q, a.q * b.q), vezes = (a: Fr, b: Fr) => fr(a.p * b.p, a.q * b.q);
const menos = (a: Fr, b: Fr) => mais(a, { p: -b.p, q: b.q }), sobre = (a: Fr, b: Fr) => fr(a.p * b.q, a.q * b.p);
const real = (a: Fr): number => {
  const s = a.p < 0n ? -1 : 1, p = a.p * BigInt(s);
  if (!p) return 0;
  const k = BigInt(Math.max(0, 40 - (p.toString().length - a.q.toString().length)));
  return Number(`${s < 0 ? "-" : ""}${(p * 10n ** k) / a.q}e-${k}`);
};
const isqrt = (n: bigint) => { if (n < 2n) return n; let x = 1n << BigInt((n.toString(2).length + 1) >> 1); for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; } };
/** raízes de a·x² + b·x + c com ~60 algarismos; null se Δ < 0 */
function raizesRef(a: number, b: number, c: number): [number, number] | null {
  const A = dec(a), B = dec(b), C = dec(c), D = menos(vezes(B, B), vezes(fr(4n), vezes(A, C)));
  if (D.p < 0n) return null;
  const E = 10n ** 60n, r = fr(isqrt(D.p * D.q * E * E), D.q * E), d2 = vezes(fr(2n), A), nb = fr(-B.p, B.q);
  return [real(sobre(menos(nb, r), d2)), real(sobre(mais(nb, r), d2))].sort((x, y) => x - y) as [number, number];
}
/** posto do sistema e solução por eliminação exata */
function sistemaRef(m: number[][]) {
  const M = m.map((l) => l.map(dec)), n = m[0].length - 1;
  let k = 0;
  const piv: number[] = [];
  for (let c = 0; c <= n && k < M.length; c++) {
    const i = M.findIndex((l, j) => j >= k && l[c].p !== 0n);
    if (i < 0) continue;
    [M[k], M[i]] = [M[i], M[k]];
    M.forEach((l, j) => { if (j !== k && l[c].p) { const f = sobre(l[c], M[k][c]); M[j] = l.map((x, w) => menos(x, vezes(f, M[k][w]))); } });
    piv.push(c); k++;
  }
  const tipo = piv.includes(n) ? "SI" : piv.length === n ? "SPD" : "SPI";
  return { tipo, livres: n - piv.length, x: tipo === "SPD" ? piv.map((_, i) => real(sobre(M[i][n], M[i][i]))) : [] };
}
/** determinante por permutações, em frações */
function detRef(m: number[][]): number {
  const M = m.map((l) => l.map(dec));
  const d = (ls: number[], c: number): Fr => ls.length === 0 ? fr(1n) : ls.reduce((s, l, i) => { const t = vezes(M[l][c], d(ls.filter((x) => x !== l), c + 1)); return i % 2 ? menos(s, t) : mais(s, t); }, fr(0n));
  return real(d(m.map((_, i) => i), 0));
}

// ---------- integrais de área por triângulos (pontos médios dos lados: exata até o 2º grau) ----------
type Pt = [number, number];
interface Mom { A: number; Sx: number; Sy: number; xx: number; yy: number; xy: number }
function momentos(ps: Pt[]): Mom {
  const r: Mom = { A: 0, Sx: 0, Sy: 0, xx: 0, yy: 0, xy: 0 };
  for (let i = 1; i < ps.length - 1; i++) {
    const [a, b, c] = [ps[0], ps[i], ps[i + 1]], A = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    r.A += A;
    for (const [u, w] of [[a, b], [b, c], [c, a]]) { const x = (u[0] + w[0]) / 2, y = (u[1] + w[1]) / 2, k = A / 3; r.Sx += k * x; r.Sy += k * y; r.xx += k * x * x; r.yy += k * y * y; r.xy += k * x * y; }
  }
  return r;
}
/** centroide e momentos com o polígono deslocado para o próprio centroide (sem teorema dos eixos paralelos) */
function centrados(ps: Pt[]) {
  const o = ps[0], m = momentos(ps.map(([x, y]) => [x - o[0], y - o[1]])), cx = m.Sx / m.A, cy = m.Sy / m.A;
  const q = ps.map(([x, y]) => [x - o[0] - cx, y - o[1] - cy] as Pt), c = momentos(q), s = Math.sign(c.A);
  return { A: Math.abs(c.A), x: o[0] + cx, y: o[1] + cy, Ix: s * c.yy, Iy: s * c.xx, Ixy: s * c.xy, pts: q };
}
/** eixo principal por busca: gira a figura e procura o ângulo de maior ∫y² */
function principaisRef(ps: Pt[]) {
  const q = centrados(ps).pts, I = (g: number) => { const c = Math.cos(g * RAD), s = Math.sin(g * RAD), m = momentos(q.map(([x, y]) => [x * c + y * s, -x * s + y * c])); return m.yy * Math.sign(m.A); };
  let g = 0;
  for (let k = -90; k < 90; k++) if (I(k) > I(g)) g = k;
  let a = g - 1, b = g + 1;
  // derivada numérica por diferença simétrica larga (∫y² é senoidal em 2θ): zero por bisseção
  const d = (t: number) => I(t + 20) - I(t - 20);
  for (let i = 0; i < 60; i++) { const t = (a + b) / 2; if (d(t) > 0) a = t; else b = t; }
  g = (a + b) / 2;
  return { I1: I(g), I2: I(g + 90), theta: g > 90 ? g - 180 : g <= -90 ? g + 180 : g };
}

// ---------- séries de Taylor truncadas (derivadas de ordem 0 a 4) ----------
type S = number[];
const N = 5, S0 = (v: number): S => [v, 0, 0, 0, 0], X = (a: number): S => [a, 1, 0, 0, 0];
const ad = (a: S, b: S) => a.map((v, i) => v + b[i]), es = (a: S, k: number) => a.map((v) => v * k), su = (a: S, b: S) => ad(a, es(b, -1));
const mu = (a: S, b: S) => a.map((_, n) => { let s = 0; for (let i = 0; i <= n; i++) s += a[i] * b[n - i]; return s; });
const di = (a: S, b: S) => { const r: S = []; for (let n = 0; n < N; n++) { let s = a[n]; for (let i = 0; i < n; i++) s -= r[i] * b[n - i]; r.push(s / b[0]); } return r; };
/** integra a série d (derivada) e põe o valor no ponto */
const ig = (v0: number, d: S): S => [v0, ...d.slice(0, 4).map((v, i) => v / (i + 1))];
const dd = (a: S): S => [a[1], 2 * a[2], 3 * a[3], 4 * a[4], 0];
const Exp = (a: S) => { const r = [Math.exp(a[0])]; for (let n = 1; n < N; n++) { let s = 0; for (let i = 1; i <= n; i++) s += i * a[i] * r[n - i]; r.push(s / n); } return r; };
const Ln = (a: S) => ig(Math.log(a[0]), di(dd(a), a));
const SC = (a: S) => { const s = [Math.sin(a[0])], c = [Math.cos(a[0])]; for (let n = 1; n < N; n++) { let p = 0, q = 0; for (let i = 1; i <= n; i++) { p += i * a[i] * c[n - i]; q -= i * a[i] * s[n - i]; } s.push(p / n); c.push(q / n); } return [s, c]; };
const Sen = (a: S) => SC(a)[0], Cos = (a: S) => SC(a)[1], Pot = (a: S, k: number) => Exp(es(Ln(a), k));

// ---------- integração tanh-sinh (dupla exponencial) ----------
function quad(f: (x: number) => number, a: number, b: number): number {
  const c = (a + b) / 2, h = (b - a) / 2, passo = 1 / 64;
  let s = 0;
  for (let k = -260; k <= 260; k++) {
    const t = k * passo, u = (PI / 2) * Math.sinh(t), x = c + h * Math.tanh(u), w = ((PI / 2) * Math.cosh(t)) / Math.cosh(u) ** 2;
    if (x > Math.min(a, b) && x < Math.max(a, b)) { const v = f(x) * w; if (Number.isFinite(v)) s += v; }
  }
  return s * passo * h;
}

// ---------- leitor próprio das fórmulas impressas pelo app ----------
/** avalia o texto como um aluno leria: "2x·e^(x²)", "3cos(3x)", "sen²(x)", "ln|x|", "2x√x/3", "1/(2√x)" */
function lerTexto(t: string, amb: Record<string, number> = {}): number {
  const sup: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };
  const s = t.replace(/\s/g, "").replace(/−/g, "-").replace(/(\d)\.(?=\d{3})/g, "$1").replace(/,/g, ".");
  const fns: Record<string, (x: number) => number> = {
    sen: Math.sin, cos: Math.cos, tg: Math.tan, cotg: (x) => 1 / Math.tan(x), sec: (x) => 1 / Math.cos(x), cossec: (x) => 1 / Math.sin(x),
    arcsen: Math.asin, arccos: Math.acos, arctg: Math.atan, ln: Math.log, log: Math.log10, senh: Math.sinh, cosh: Math.cosh, tgh: Math.tanh,
  };
  const nomes = Object.keys(fns).sort((a, b) => b.length - a.length), vars = Object.keys(amb).sort((a, b) => b.length - a.length);
  let i = 0, barras = 0;
  const erro = (): never => { throw new Error(`não li "${t}" em ${i}`); };
  const lerSup = () => { let q = ""; while (s[i] in sup) q += sup[s[i++]]; return q ? Number(q) : null; };
  const soma = (): number => { let v = 0, k = 1; if (s[i] === "-") { k = -1; i++; } else if (s[i] === "+") i++; v = k * prod(); for (;;) { if (s[i] === "+") { i++; v += prod(); } else if (s[i] === "-") { i++; v -= prod(); } else return v; } };
  const inicia = () => i < s.length && !(s[i] === "|" && barras > 0) && /[\d(√|πa-zA-Z]/.test(s[i]);
  const prod = (): number => { let v = pot(); for (;;) { if (s[i] === "·" || s[i] === "*") { i++; v *= pot(); } else if (s[i] === "/") { i++; v /= pot(); } else if (inicia()) v *= pot(); else return v; } };
  const pot = (): number => { if (s[i] === "-") { i++; return -pot(); } let v = atomo(); const q = lerSup(); if (q !== null) v = v ** q; if (s[i] === "^") { i++; v = v ** pot(); } return v; };
  const fecha = (c: string) => { if (s[i] !== c) erro(); i++; };
  const atomo = (): number => {
    if (s[i] === "(") { i++; const b = barras; barras = 0; const v = soma(); barras = b; fecha(")"); return v; }
    if (s[i] === "|") { i++; barras++; const v = soma(); barras--; fecha("|"); return Math.abs(v); }
    if (s[i] === "√") { i++; return Math.sqrt(atomo()); }
    const m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (m) { i += m[0].length; return Number(m[0]); }
    for (const n of nomes) if (s.startsWith(n, i)) { i += n.length; const q = lerSup(), v = fns[n](atomo()); return q === null ? v : v ** q; }
    for (const n of vars) if (s.startsWith(n, i)) { i += n.length; return amb[n]; }
    if (s[i] === "π") { i++; return PI; }
    if (s[i] === "e") { i++; return Math.E; }
    return erro();
  };
  const v = soma();
  return i === s.length ? v : erro();
}
/** número mostrado: "S = −b/a = 2,5 (= 5/2)", "1,234 × 10⁻⁵ N" */
const lido = (t: string | undefined): number => {
  if (t === undefined) return NaN;
  const u = t.replace(/\s*\(=[^)]*\)/, ""), k = u.lastIndexOf("= "), m = /^([−-]?[\d.]+(?:,\d+)?)(?: × 10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))?/.exec((k >= 0 ? u.slice(k + 2) : u).trim());
  if (!m) return NaN;
  return Number(m[1].replace("−", "-").replace(/\./g, "").replace(",", ".")) * 10 ** (m[2] ? Number([...m[2]].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).map((d) => (d < 0 ? "-" : d)).join("")) : 0);
};

// =============================== app ===============================
const R = (id: string, v: Valores = {}): Resultado => { const d = CALCULADORAS[id] ?? CALCULO[id]; return d.resolver({ ...valoresDe(d), ...v }); };
const dest = (r: Resultado, k: string) => r.destaques.find((d) => d[0] === k)?.[1];
const avisa = (r: Resultado) => r.avisos.length > 0;
const esb = (): DocCg2d => ({ ...docNovo().cg2d, material: { modo: "densidade", densidade: 7850, espessura: 10 } });
const P = (e: FeatureEsboco, x: number, y: number) => op.ponto(e, { x, y });
const poli = (e: FeatureEsboco, ps: Pt[]) => { const ids = ps.map(([x, y]) => P(e, x, y)); ids.forEach((id, i) => op.linha(e, id, ids[(i + 1) % ids.length])); };
const ret = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const elipse = (e: FeatureEsboco, c: Pt, a: number, b: number, g: number) => e.geos.push({ id: "el", tipo: "elipse", c: P(e, ...c), m1: P(e, c[0] + a * Math.cos(g * RAD), c[1] + a * Math.sin(g * RAD)), n1: P(e, c[0] - b * Math.sin(g * RAD), c[1] + b * Math.cos(g * RAD)) } as FeatureEsboco["geos"][number]);

// =============================== 7.1 centro de gravidade ===============================
const L: Pt[] = [[0, 0], [100, 0], [100, 10], [10, 10], [10, 75], [0, 75]];
const ZE: Pt[] = [[0, 0], [60, 0], [60, 40], [100, 40], [100, 50], [50, 50], [50, 10], [0, 10]];
const TRI: Pt[] = [[-13, 7], [92, -21], [41, 66]];
const secao = (ps: Pt[]) => { const d = esb(); poli(d.esboco, ps); return calcularDoc(d); };
{
  const casos: [Faixa, string, Pt[], number][] = [
    ["comum", "cantoneira 100×75×10", L, EXATO], ["comum", "perfil Z", ZE, EXATO], ["comum", "triângulo escaleno", TRI, EXATO],
    ["extremo", "retângulo 10×10 a 100 m da origem", ret(1e5, 1e5, 1e5 + 10, 1e5 + 10), INTEGRAL], ["extremo", "quadrado de 0,01 mm", ret(0, 0, 0.01, 0.01), EXATO], ["extremo", "tira 10 000 × 0,1", ret(0, 0, 1e4, 0.1), EXATO],
  ];
  for (const [fx, nome, ps, tol] of casos) {
    const r = tentar(() => secao(ps), null), c = centrados(ps), o = momentos(ps), s = Math.sign(o.A), i = r?.areaCentroide, oo = r?.areaOrigem;
    num("1.1", fx, `área: ${nome}`, () => r?.figuras[0]?.A, c.A, tol);
    num("1.3", fx, `x̄: ${nome}`, () => r?.figuras[0]?.x, c.x, tol, Math.sqrt(c.A));
    num("1.3", fx, `ȳ: ${nome}`, () => r?.figuras[0]?.y, c.y, tol, Math.sqrt(c.A));
    num("1.7", fx, `Ix: ${nome}`, () => i?.Ix, c.Ix, tol);
    num("1.7", fx, `Iy: ${nome}`, () => i?.Iy, c.Iy, tol);
    num("1.7", fx, `Ixy: ${nome}`, () => i?.Ixy, c.Ixy, tol, c.Ix + c.Iy);
    num("1.8", fx, `J: ${nome}`, () => i?.J, c.Ix + c.Iy, tol);
    num("1.11", fx, `Ix na origem: ${nome}`, () => oo?.Ix, s * o.yy, tol);
    num("1.11", fx, `Iy na origem: ${nome}`, () => oo?.Iy, s * o.xx, tol);
    num("1.11", fx, `Ixy na origem: ${nome}`, () => oo?.Ixy, s * o.xy, tol);
    const m = c.A * 1e-6 * 0.01 * 7850;
    num("1.12", fx, `Ix de massa: ${nome}`, () => r?.massaCg?.Ix, (m * c.Ix) / c.A, tol);
    num("1.12", fx, `Iy de massa: ${nome}`, () => r?.massaCg?.Iy, (m * c.Iy) / c.A, tol);
    num("1.13", fx, `Iz de massa: ${nome}`, () => r?.massaCg?.Iz, (m * (c.Ix + c.Iy)) / c.A, tol);
  }
  for (const [fx, nome, ps] of [["comum", "cantoneira 100×75×10", L], ["comum", "perfil Z", ZE], ["comum", "triângulo escaleno", TRI], ["extremo", "retângulo deitado 80×20 girado 1°", ret(0, 0, 80, 20).map(([x, y]) => [x * Math.cos(RAD) - y * Math.sin(RAD), x * Math.sin(RAD) + y * Math.cos(RAD)])]] as [Faixa, string, Pt[]][]) {
    const p = principaisRef(ps), i = tentar(() => secao(ps).areaCentroide, null);
    num("1.9", fx, `I₁: ${nome}`, () => i?.I1, p.I1);
    num("1.9", fx, `I₂: ${nome}`, () => i?.I2, p.I2);
    num("1.10", fx, `θ de I₁ (°): ${nome}`, () => i?.theta, p.theta, 1e-6, 1);
  }
  num("1.10", "comum", "θ (°): retângulo em pé 50×100", () => secao(ret(0, 0, 50, 100)).areaCentroide?.theta, 0, 1e-6, 1);
  num("1.10", "comum", "θ (°): retângulo deitado 100×50", () => secao(ret(0, 0, 100, 50)).areaCentroide?.theta, 90, 1e-6, 1);
  fato("1.10", "fora", "quadrado (I₁ = I₂, eixo indefinido): θ é um número", () => Number.isFinite(secao(ret(0, 0, 10, 10)).areaCentroide?.theta), true);
  num("1.9", "extremo", "círculo r = 10: I₁ = I₂ = πr⁴/4", () => { const d = esb(); op.circulo(d.esboco, P(d.esboco, 7, 9), 10); const i = calcularDoc(d).areaCentroide!; return Math.max(Math.abs(i.I1), Math.abs(i.I2)); }, PI * 2500);
}
{ // elipse girada (imagem afim do círculo), oblongo, conjunto com furo e ilha
  const d = esb(); elipse(d.esboco, [12, -5], 30, 10, 30);
  const r = tentar(() => calcularDoc(d).areaCentroide, null), k = (PI * 300) / 4, c = Math.cos(30 * RAD), s = Math.sin(30 * RAD);
  num("1.7", "extremo", "Ix: elipse 30×10 girada 30°", () => r?.Ix, k * (900 * s * s + 100 * c * c));
  num("1.7", "extremo", "Iy: elipse 30×10 girada 30°", () => r?.Iy, k * (900 * c * c + 100 * s * s));
  num("1.7", "extremo", "Ixy: elipse 30×10 girada 30°", () => r?.Ixy, k * 800 * s * c);
  num("1.9", "extremo", "I₁: elipse girada 30°", () => r?.I1, k * 900);
  num("1.10", "extremo", "θ (°): elipse girada 30° (I₁ no eixo menor)", () => r?.theta, -60, 1e-6, 1);
  const f = esb(); poli(f.esboco, ret(0, 0, 100, 100)); poli(f.esboco, ret(20, 20, 80, 80)); op.circulo(f.esboco, P(f.esboco, 60, 50), 10);
  const q = tentar(() => calcularDoc(f), null), A = 6400 + 100 * PI;
  num("1.2", "comum", "quadrado 100 com furo 60 e ilha Ø20", () => q?.A, A);
  num("1.4", "comum", "X do centroide: idem", () => q?.centroide?.x, (6400 * 50 + 100 * PI * 60) / A);
  num("1.5", "comum", "X do CG: idem", () => q?.cg?.x, (6400 * 50 + 100 * PI * 60) / A);
  num("1.6", "comum", "massa: idem, aço 10 mm (kg)", () => q?.m, A * 1e-6 * 0.01 * 7850);
  const X = (6400 * 50 + 100 * PI * 60) / A, Iy = (100 ** 4 - 60 ** 4) / 12 + 6400 * (50 - X) ** 2 + 2500 * PI + 100 * PI * (60 - X) ** 2;
  num("1.7", "comum", "Iy: idem", () => q?.areaCentroide?.Iy, Iy);
  num("1.13", "comum", "Iz de massa: idem", () => q?.massaCg?.Iz, 0.0785e-3 * (Iy + (100 ** 4 - 60 ** 4) / 12 + 2500 * PI));
  // massa por figura: anel (4 kg) e bloco separado (1 kg)
  const g = esb(); g.material.modo = "massa"; poli(g.esboco, ret(0, 0, 100, 100)); poli(g.esboco, ret(20, 20, 80, 80)); poli(g.esboco, ret(200, 0, 230, 10));
  tentar(() => { for (const z of calcularDoc(g).figuras) g.regioes[z.chave].massa = z.x > 150 ? 1 : 4; }, undefined);
  const w = tentar(() => calcularDoc(g), null);
  num("1.6", "comum", "massa digitada: anel 4 kg + bloco 1 kg", () => w?.m, 5);
  num("1.5", "comum", "X do CG: anel 4 kg + bloco 1 kg", () => w?.cg?.x, 83);
  num("1.5", "comum", "Y do CG: anel 4 kg + bloco 1 kg", () => w?.cg?.y, 41);
  num("1.4", "comum", "X do centroide da área: idem", () => w?.centroide?.x, (6400 * 50 + 300 * 215) / 6700);
  num("1.12", "comum", "Ix de massa: anel + bloco", () => w?.massaCg?.Ix, (4 * (100 ** 4 - 60 ** 4)) / 12 / 6400 + 4 * 81 + 100 / 12 + 36 ** 2);
  num("1.12", "comum", "Iy de massa: anel + bloco", () => w?.massaCg?.Iy, (4 * (100 ** 4 - 60 ** 4)) / 12 / 6400 + 4 * 33 ** 2 + 900 / 12 + 132 ** 2);
  num("1.6", "extremo", "massa: balsa 160 kg/m³, 1,5 mm, 80×25 (kg)", () => { const b = esb(); b.material = { modo: "densidade", densidade: 160, espessura: 1.5 }; poli(b.esboco, ret(0, 0, 80, 25)); return calcularDoc(b).m; }, 0.00048);
  // fora da faixa
  fato("1.1", "fora", "contorno aberto: nenhuma figura", () => { const a = esb(); const p = [P(a.esboco, 0, 0), P(a.esboco, 10, 0), P(a.esboco, 10, 10)]; op.linha(a.esboco, p[0], p[1]); op.linha(a.esboco, p[1], p[2]); return calcularDoc(a).figuras.length; }, 0);
  num("1.1", "fora", "laço em 8 (lados que se cruzam): 2 triângulos de 25", () => { const a = secao([[0, 0], [10, 10], [10, 0], [0, 10]]); return a.avisos.length ? 50 : a.A; }, 50);
  num("1.2", "fora", "dois quadrados que se sobrepõem: união", () => { const a = esb(); poli(a.esboco, ret(0, 0, 10, 10)); poli(a.esboco, ret(5, 5, 15, 15)); return calcularDoc(a).A; }, 175);
  fato("1.5", "fora", "densidade 0: sem CG inventado", () => { const a = esb(); a.material.densidade = 0; poli(a.esboco, L); const z = calcularDoc(a); return z.cg === null || (Number.isFinite(z.cg.x) && Math.abs(z.cg.x - z.centroide!.x) < 1e-9); }, true);
}

// =============================== 7.2 álgebra e matrizes ===============================
for (const [fx, v, ref] of [["comum", 2.5, "5/2"], ["comum", -7 / 3, "−7/3"], ["comum", 0.142857142857143, "1/7"], ["extremo", 0.001, "1/1000"], ["extremo", 1 / 1001, null], ["fora", Math.SQRT2, null], ["fora", PI, null], ["extremo", 100000.1234567, null], ["extremo", 123456.7891, null], ["extremo", 25000.31831, null]] as [Faixa, number, string | null][])
  fato("2.1", fx, `fração de ${v}`, () => fracao(v), ref);

for (const [fx, a, b, c, d] of [["comum", 4, -7, 1.5, 9], ["comum", -3, 0.5, 2, 8], ["extremo", 1000000.1, 0, 1000000, 1], ["extremo", 1e-9, 0, 0, 3e-9], ["fora", 1e-11, 0, 0, 1e-11]] as [Faixa, number, number, number, number][])
  num("2.2", fx, `${a}x + ${b} = ${c}x + ${d}`, () => R("eq1", { a, b, c, d }).numeros.x, real(sobre(menos(dec(d), dec(b)), menos(dec(a), dec(c)))));

for (const [fx, a, b, c, tol] of [
  ["comum", 2, -7, 3, EXATO], ["comum", -2, 3, 5, EXATO], ["comum", 1, -1, -1, EXATO], ["comum", 0.5, 1.2, -3.4, EXATO],
  ["extremo", 1, 62.1, 1, EXATO], ["extremo", 1, 1e5, 1, EXTREMO], ["extremo", 1, 1e7, 1, EXTREMO], ["extremo", 1, -1e8, 1, EXTREMO], ["extremo", 1e-5, 1e-6, 2e-8, EXTREMO],
  ["fora", 1, 0, -1e-13, EXTREMO],
] as [Faixa, number, number, number, number][]) {
  const ref = raizesRef(a, b, c)!, eq = `${a}x² + ${b}x + ${c}`, r = tentar(() => R("eq2", { a, b, c }), null);
  const rs = [r?.numeros.x1 ?? NaN, r?.numeros.x2 ?? NaN].sort((x, y) => x - y);
  num("2.4", fx, `raiz menor de ${eq}`, () => rs[0], ref[0], tol);
  num("2.4", fx, `raiz maior de ${eq}`, () => rs[1], ref[1], tol);
  num("2.3", fx, `Δ de ${eq}`, () => r?.numeros.delta, real(menos(vezes(dec(b), dec(b)), vezes(fr(4n), vezes(dec(a), dec(c))))), tol);
  const ls = r?.passos.find((p) => p.titulo.startsWith("Soma e produto"))?.linhas;
  num("2.6", fx, `soma das raízes de ${eq}`, () => lido(ls?.[0]), ref[0] + ref[1], TELA, Math.max(Math.abs(ref[0] + ref[1]), 1e-12));
  num("2.6", fx, `produto das raízes de ${eq}`, () => lido(ls?.[1]), ref[0] * ref[1], TELA);
  if (fx !== "fora") {
    const xv = (ref[0] + ref[1]) / 2;
    num("2.7", fx, `xv de ${eq}`, () => r?.numeros.xv, xv);
    num("2.7", fx, `yv de ${eq}`, () => r?.numeros.yv, real(menos(dec(c), sobre(vezes(dec(b), dec(b)), vezes(fr(4n), dec(a))))), EXATO);
  }
}
for (const [fx, a, b, c, re, im] of [["comum", 1, -4, 13, 2, 3], ["comum", 2, 2, 5, -0.5, 1.5], ["extremo", -4, 0, -1e-4, 0, 0.005], ["fora", 1, 0, 1e-13, 0, Math.sqrt(1e-13)]] as [Faixa, number, number, number, number, number][]) {
  num("2.5", fx, `parte real: ${a}x² + ${b}x + ${c}`, () => R("eq2", { a, b, c }).numeros.re, re);
  num("2.5", fx, `parte imaginária: ${a}x² + ${b}x + ${c}`, () => R("eq2", { a, b, c }).numeros.im, im);
}

/** solução do app num sistema, com os nomes da tela */
const nomes = (n: number) => Array.from({ length: n }, (_, j) => (n <= 3 ? "xyz"[j] : `x${"₁₂₃₄₅₆"[j]}`));
{
  let semente = 12345;
  const sorteio = () => ((semente = (semente * 1103515245 + 12345) % 2147483648) % 19) - 9;
  const testar = (fx: Faixa, nome: string, m: number[][], tol = EXATO) => {
    const ref = sistemaRef(m), n = m[0].length - 1, r = tentar(() => R("sistemas", { m }), null);
    fato("2.8", fx, `classe: ${nome}`, () => r?.textos.tipo, ref.tipo);
    if (ref.tipo === "SPD") num("2.8", fx, `maior erro da solução: ${nome}`, () => Math.max(...nomes(n).map((v, i) => Math.abs((r?.numeros[v] ?? NaN) - ref.x[i]))), 0, tol, Math.max(...ref.x.map(Math.abs)) || 1);
    if (ref.tipo === "SPI") {
      const p = r?.passos.find((q) => q.titulo.startsWith("Solução geral")), livres = p?.titulo.replace(/.*: |\)$/g, "").split(", ") ?? [];
      fato("2.9", fx, `variáveis livres: ${nome}`, () => livres.length, ref.livres);
      num("2.9", fx, `resíduo da solução geral impressa: ${nome}`, () => {
        const amb: Record<string, number> = Object.fromEntries(livres.map((v, i) => [v, 1.5 * i - 2]));
        const u = (v: string) => v.replace(/[₁-₆]/g, (c) => "abcdef"["₁₂₃₄₅₆".indexOf(c)]), ambu = Object.fromEntries(Object.entries(amb).map(([k, v]) => [u(k), v]));
        for (const l of p!.linhas!) { const [k, e] = l.split(" = "); amb[k] = lerTexto(u(e), ambu); }
        return Math.max(...m.map((l) => Math.abs(l.slice(0, n).reduce((s, a, j) => s + a * amb[nomes(n)[j]], 0) - l[n])));
      }, 0, EXATO);
    }
  };
  for (let n = 2; n <= 6; n++) testar("comum", `inteiros sorteados ${n}×${n}`, Array.from({ length: n }, () => Array.from({ length: n + 1 }, sorteio)));
  testar("comum", "3×3 com linha de zeros", [[1, 1, 1, 6], [1, -1, 1, 2], [0, 0, 0, 0]]);
  testar("comum", "3×3 com posto 2", [[1, 2, -1, 3], [2, 4, -2, 6], [0, 0, 1, 5]]);
  testar("comum", "3×3 impossível", [[1, 2, 3, 1], [4, 5, 6, 1], [5, 7, 9, 3]]);
  testar("extremo", "5×5 com posto 3", [[1, 0, 0, 2, 1, 3], [0, 1, 0, -1, 2, 4], [0, 0, 1, 1, 0, 5], [1, 1, 1, 2, 3, 12], [2, 1, 0, 3, 4, 10]]);
  testar("extremo", "Hilbert 6×6 (malcondicionado)", Array.from({ length: 6 }, (_, i) => [...Array.from({ length: 6 }, (_, j) => +(1 / (i + j + 1)).toPrecision(12)), 1]), INTEGRAL);
  testar("extremo", "treliça em unidades mistas (2,1e11 e 1)", [[2.1e11, 0, 4.2e8], [0, 1, 3]]);
  testar("fora", "todos os coeficientes 0", [[0, 0, 0], [0, 0, 0]]);

  for (const [fx, nome, m, tol] of [
    ["comum", "3×3 inteiro", [[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]], EXATO], ["comum", "3×3 decimal", [[0.5, 1.2, -0.3, 4], [2.1, -0.7, 1, 0.5], [1, 1, 1, 6]], EXATO],
    ["extremo", "diagonal 10⁴; 1; 10⁻³", [[1e4, 0, 0, 2e4], [0, 1, 0, 3], [0, 0, 1e-3, 4e-3]], EXATO],
    ["extremo", "coeficientes 10⁻⁴", [[2e-4, 1e-4, -1e-4, 8e-4], [-3e-4, -1e-4, 2e-4, -11e-4], [-2e-4, 1e-4, 2e-4, -3e-4]], EXATO],
    ["extremo", "pivô 10⁻⁶", [[1e-6, 1, 1, 2], [1, 1, 1, 3], [1, 2, -1, 2]], EXTREMO], ["extremo", "pivô 10⁻⁹", [[1e-9, 1, 1, 2], [1, 1, 1, 3], [1, 2, -1, 2]], EXTREMO],
  ] as [Faixa, string, number[][], number][]) {
    const ref = sistemaRef(m), D = detRef(m.map((l) => l.slice(0, 3)));
    for (const [g, id] of [["2.11", "cramer"], ["2.12", "gauss"]]) {
      const r = tentar(() => R(id, { m }), null);
      num(g, fx, `maior erro de x, y, z: ${nome}`, () => Math.max(...["x", "y", "z"].map((v, i) => Math.abs((r?.numeros[v] ?? NaN) - ref.x[i]))), 0, tol, Math.max(...ref.x.map(Math.abs)));
    }
    num("2.10", fx, `D: ${nome}`, () => R("cramer", { m }).numeros.D, D);
    ["x", "y", "z"].forEach((v, k) => num("2.10", fx, `D${v}: ${nome}`, () => R("cramer", { m }).numeros[`D${v}`], detRef(m.map((l) => l.slice(0, 3).map((a, j) => (j === k ? l[3] : a)))), EXATO));
  }
  for (const [g, id] of [["2.11", "cramer"], ["2.12", "gauss"]]) fato(g, "fora", "det = 0 (1 a 9, impossível): não dá solução", () => { const r = R(id, { m: [[1, 2, 3, 1], [4, 5, 6, 1], [7, 8, 9, 2]] }); return `${r.textos.tipo} ${r.numeros.x === undefined}`; }, "SI true");
  const dg = () => R("cramer", { m: [[1e4, 0, 0, 2e4], [0, 1, 0, 300], [0, 0, 1e-3, 4]] });
  fato("2.10", "extremo", "D na tela: diagonal 10⁴; 1; 10⁻³", () => dest(dg(), "D"), "10");
  fato("2.11", "extremo", "classe: diagonal 10⁴; 1; 10⁻³ (x = 2, y = 300, z = 4000)", () => dg().textos.tipo, "SPD");
  const A = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => sorteio() / 4)), B = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => sorteio() * 1000));
  const erro = (a: number[][], b: number[][]) => { const n = R("mult", { A: a, B: b }).numeros; let e = 0; a.forEach((l, i) => b[0].forEach((_, j) => (e = Math.max(e, Math.abs(n[`c${i + 1}${j + 1}`] - real(l.reduce((s, v, k) => mais(s, vezes(dec(v), dec(b[k][j]))), fr(0n)))))))); return e; };
  num("2.13", "comum", "maior erro de C: 2×3 · 3×1", () => erro([[1, 2.5, -3], [0, 4, 7]], [[2], [-1], [0.5]]), 0);
  num("2.13", "extremo", "maior erro de C: 6×6 · 6×6", () => erro(A, B), 0, EXATO, 1e4);
  fato("2.13", "fora", "2×3 · 2×3: avisa", () => avisa(R("mult", { A: [[1, 2, 3], [4, 5, 6]], B: [[1, 2, 3], [4, 5, 6]] })), true);
}
{ // inequações: pertence ao conjunto escrito ⇔ a desigualdade vale, em todos os pontos de uma grade
  const pertence = (s: string, x: number) => {
    if (s === "ℝ") return true;
    if (s === "∅") return false;
    const n = (t: string) => { const u = t.trim(); return u.includes("∞") ? (u.includes("−") ? -Infinity : Infinity) : lido(u); };
    const f = /^ℝ − \{(.*)\}$/.exec(s), u = /^\{(.*)\}$/.exec(s);
    if (f) return Math.abs(x - n(f[1])) > 1e-9;
    if (u) return Math.abs(x - n(u[1])) < 1e-9;
    return s.split(" ∪ ").some((q) => { const m = /^([\][])(.*); (.*)([\][])$/.exec(q); if (!m) throw new Error(`conjunto "${s}"`); const a = n(m[2]), b = n(m[3]); return (x > a || (m[1] === "[" && x === a)) && (x < b || (m[4] === "]" && x === b)); });
  };
  const vale = (o: string, v: number) => (o === "<" ? v < 0 : o === "<=" ? v <= 0 : o === ">" ? v > 0 : v >= 0);
  const varrer = (grau: string) => {
    let erros = 0, primeiro = "";
    for (let a = -2; a <= 2; a++) for (let b = -3; b <= 3; b++) for (let c = -3; c <= 3; c++) for (const o of ["<", "<=", ">", ">="]) {
      const s = R("inequacoes", { grau, op: o, a, b, c }).textos.solucao;
      for (let k = -32; k <= 32; k++) { const x = k / 4; if (pertence(s, x) !== vale(o, grau === "2" ? a * x * x + b * x + c : a * x + b - c)) { erros++; primeiro ||= ` (${a}; ${b}; ${c}) ${o} 0 em ${x}: ${s}`; } }
    }
    return `${erros} erros${primeiro}`;
  };
  fato("2.14", "comum", "1º grau: 980 inequações × 65 pontos", () => varrer("1"), "0 erros");
  fato("2.14", "comum", "2º grau: 980 inequações × 65 pontos (inclui a = 0)", () => varrer("2"), "0 erros");
  fato("2.14", "extremo", "x² + 10⁵x + 1 < 0 contém −1 e não contém 1", () => { const s = R("inequacoes", { a: 1, b: 1e5, c: 1 }).textos.solucao; return `${pertence(s, -1)} ${pertence(s, 1)}`; }, "true false");
  fato("2.14", "fora", "10⁻⁵x² + 10⁻⁶x + 2·10⁻⁸ < 0 contém −0,05", () => pertence(R("inequacoes", { a: 1e-5, b: 1e-6, c: 2e-8 }).textos.solucao, -0.05), true);
}

// =============================== 7.2 física ===============================
{
  const nw = (v: Valores) => R("newton", v).numeros;
  num("2.15", "comum", "F de 1200 kg a 2,5 m/s² (N)", () => nw({ calc: "F", m: 1200, a: 2.5 }).F, 3000);
  num("2.15", "comum", "m para 12,5 N e 2,5 m/s² (kg)", () => nw({ calc: "m", F: 12.5, a: 2.5 }).m, 5);
  num("2.15", "extremo", "a de 1 mN em 5 t (m/s²)", () => nw({ calc: "a", F: 0.001, m: 5000 }).a, 2e-7);
  num("2.15", "comum", "a freando: −600 N em 80 kg", () => nw({ calc: "a", F: -600, m: 80 }).a, -7.5);
  fato("2.15", "fora", "m com a = 0: avisa", () => avisa(R("newton", { calc: "m", F: 10, a: 0 })), true);
  fato("2.15", "fora", "a com m = 0: avisa", () => avisa(R("newton", { calc: "a", F: 10, m: 0 })), true);
  fato("2.15", "fora", "massa negativa (F = −10 N, a = 2): avisa", () => avisa(R("newton", { calc: "m", F: -10, a: 2 })), true);
  num("2.16", "comum", "peso de 10 kg na tela (N)", () => lido(dest(R("newton", { calc: "F", m: 10, a: 1 }), "Peso P")), 98.1, TELA);
  num("2.16", "comum", "peso de 75 kg na Lua, g = 1,62 (N)", () => nw({ calc: "F", m: 75, a: 1, g: 1.62 }).P, 121.5);
  num("2.16", "extremo", "peso de 0,02 g na tela (N)", () => lido(dest(R("newton", { calc: "F", m: 2e-5, a: 1 }), "Peso P")), 1.962e-4, TELA);
  num("2.16", "fora", "peso com g = 0", () => nw({ calc: "F", m: 10, a: 1, g: 0 }).P, 0);
  const f = (forcas: number[][], m = 10) => nw({ modo: "forcas", forcas, m });
  num("2.17", "comum", "Rx: 100 N a 30° + 50 N a 150°", () => f([[100, 30], [50, 150]]).Rx, 25 * Math.sqrt(3));
  num("2.17", "comum", "Ry: idem", () => f([[100, 30], [50, 150]]).Ry, 75);
  num("2.17", "comum", "R: idem", () => f([[100, 30], [50, 150]]).R, 50 * Math.sqrt(3));
  num("2.17", "comum", "direção: idem (°)", () => f([[100, 30], [50, 150]]).direcao, 60);
  num("2.17", "comum", "direção no 3º quadrante (módulo 360°)", () => (f([[10, -90], [10, 180]]).direcao + 360) % 360, 225);
  num("2.17", "extremo", "três forças iguais a 120°: R = 0", () => f([[10, 0], [10, 120], [10, 240]]).R, 0);
  num("2.17", "extremo", "8 forças de 1 N a cada 10°, de 0 a 70°", () => f(Array.from({ length: 8 }, (_, i) => [1, 10 * i])).R, Math.sin(40 * RAD) / Math.sin(5 * RAD));
  num("2.17", "fora", "módulo negativo: −10 N a 0° é 10 N a 180°", () => Math.abs(f([[-10, 0]]).direcao), 180);

  // plano 3-4-5: sen = 0,6; cos = 0,8
  const T = Math.asin(0.6) / RAD, pl = (v: Valores) => R("plano", { m: 5, th: T, us: 0.5, uk: 0.25, F: 0, g: 10, ...v });
  num("2.18", "comum", "P∥ no plano 3-4-5 (N)", () => pl({}).numeros.Px, 30);
  num("2.18", "comum", "P⊥ no plano 3-4-5 (N)", () => pl({}).numeros.Py, 40);
  num("2.18", "comum", "N no plano 3-4-5 (N)", () => pl({}).numeros.N, 40);
  num("2.18", "extremo", "θ = 0: P∥ (N)", () => pl({ th: 0 }).numeros.Px, 0);
  num("2.18", "extremo", "θ = 90°: N (N)", () => pl({ th: 90 }).numeros.N, 0);
  num("2.20", "extremo", "θ = 90°: queda livre, a = g", () => Math.abs(pl({ th: 90 }).numeros.a), 10);
  num("2.19", "comum", "Fat descendo o plano (N)", () => pl({}).numeros.fat, 10);
  num("2.20", "comum", "|a| descendo o plano (m/s²)", () => Math.abs(pl({}).numeros.a), 4);
  fato("2.19", "comum", "sentido: solto", () => dest(pl({}), "Sentido"), "desce o plano");
  num("2.19", "comum", "Fat com F = 40 N para cima, parado (N)", () => pl({ F: 40 }).numeros.fat, 10);
  num("2.20", "comum", "a com F = 40 N: parado", () => pl({ F: 40 }).numeros.a, 0);
  num("2.20", "comum", "|a| com F = 60 N: sobe (m/s²)", () => Math.abs(pl({ F: 60 }).numeros.a), 4);
  fato("2.19", "comum", "sentido com F = 60 N", () => dest(pl({ F: 60 }), "Sentido"), "sobe o plano");
  num("2.19", "comum", "atrito máximo (N)", () => pl({}).numeros.fatMax, 20);
  num("2.21", "comum", "ângulo crítico de μe = 0,75 (°)", () => pl({ us: 0.75 }).numeros.thetaC, T);
  num("2.21", "extremo", "ângulo crítico de μe = 0", () => pl({ us: 0 }).numeros.thetaC, 0);
  // S7.4: física impossível tem de avisar
  fato("2.19", "fora", "S7.4 plano com μc 0,6 > μe 0,5: avisa", () => avisa(pl({ uk: 0.6 })), true);
  fato("2.19", "fora", "S7.4 plano com μe negativo: avisa", () => avisa(pl({ us: -0.5, uk: -0.6 })), true);
  fato("2.18", "fora", "S7.4 θ = 120° (N negativa): avisa", () => avisa(pl({ th: 120 })), true);
  fato("2.19", "fora", "S7.4 θ = −36,87°: avisa ou diz que desce", () => { const r = pl({ th: -T }); return avisa(r) || dest(r, "Sentido") === "desce o plano"; }, true);
  fato("2.18", "fora", "m = 0: avisa", () => avisa(pl({ m: 0 })), true);

  const at = (v: Valores) => R("atrito", { m: 10, F: 50, th: 0, us: 0.5, uk: 0.4, g: 10, ...v }), T2 = Math.asin(0.6) / RAD;
  num("2.22", "comum", "N com 50 N puxando a 36,87° (N)", () => at({ th: T2 }).numeros.N, 70);
  num("2.22", "comum", "N com 50 N empurrando a −36,87° (N)", () => at({ th: -T2 }).numeros.N, 130);
  num("2.19", "comum", "Fat puxando inclinado, move (N)", () => at({ th: T2 }).numeros.fat, 28);
  num("2.20", "comum", "a puxando inclinado (m/s²)", () => at({ th: T2 }).numeros.a, 1.2);
  num("2.19", "comum", "Fat empurrando inclinado, parado (N)", () => at({ th: -T2 }).numeros.fat, 40);
  num("2.20", "extremo", "sem atrito: a = F/m", () => at({ us: 0, uk: 0 }).numeros.a, 5);
  fato("2.22", "fora", "F = 200 N a 90° levanta o bloco: avisa e não dá atrito", () => { const r = at({ F: 200, th: 90 }); return `${avisa(r)} ${r.numeros.fat ?? 0}`; }, "true 0");
  num("2.20", "fora", "F = −60 N (para a esquerda): |a|", () => Math.abs(at({ F: -60 }).numeros.a), 2);
  fato("2.19", "fora", "S7.4 bloco com μc 0,6 > μe 0,5 e F = 55 N: avisa", () => avisa(at({ uk: 0.6, F: 55 })), true);
  fato("2.19", "fora", "S7.4 bloco com μ negativos: avisa", () => avisa(at({ us: -0.5, uk: -0.4 })), true);

  const tr = (v: Valores) => R("trabalho", v), tipo = (v: Valores) => String(dest(tr(v), "Tipo") ?? tr(v).passos.map((p) => `${p.titulo} ${p.linhas?.join(" ") ?? ""}`).join(" "));
  num("2.23", "comum", "50 N, 10 m, cos θ = 0,8 (J)", () => tr({ F: 50, d: 10, th: T }).numeros.W, 400);
  num("2.23", "comum", "força contrária, 180° (J)", () => tr({ F: 50, d: 10, th: 180 }).numeros.W, -500);
  num("2.23", "extremo", "10⁶ N em 1 km a 90° (J)", () => tr({ F: 1e6, d: 1000, th: 90 }).numeros.W, 0, EXATO, 1e9);
  for (const th of [90, 270, -90]) fato("2.23", "fora", `S7.5 θ = ${th}°: não diz "motor" nem "resistente"`, () => { const r = tr({ F: 50, d: 10, th }); return /motor|resistente/i.test([...r.destaques.flat(), ...r.passos.flatMap((p) => [p.titulo, ...(p.linhas ?? [])])].join(" ")) && !/perpendicular/i.test(r.avisos.join(" ") + tipo({ F: 50, d: 10, th })); }, false);
  num("2.24", "comum", "potência de 500 J em 4 s (W)", () => tr({ F: 50, d: 10, t: 4 }).numeros.Pot, 125);
  num("2.24", "comum", "potência freando: −500 J em 8 s, na tela (W)", () => lido(dest(tr({ F: 50, d: 10, th: 180, t: 8 }), "Potência")), -62.5, TELA);
  num("2.24", "extremo", "1 kN, 1 km, 1 ms (W)", () => tr({ F: 1000, d: 1000, t: 0.001 }).numeros.Pot, 1e9);
  fato("2.24", "fora", "tempo 0 e −1: sem potência", () => [0, -1].map((t) => tr({ F: 50, d: 10, t }).numeros.Pot).join(), ",");
  num("2.25", "comum", "carro 1200 kg de 20 a 30 m/s (J)", () => tr({ modo: "cinetica", m: 1200, v0: 20, v: 30 }).numeros.W, 300000);
  num("2.25", "comum", "Ec₀ do carro (J)", () => tr({ modo: "cinetica", m: 1200, v0: 20, v: 30 }).numeros.Ec0, 240000);
  num("2.25", "comum", "Ec do carro (J)", () => tr({ modo: "cinetica", m: 1200, v0: 20, v: 30 }).numeros.Ec, 540000);
  num("2.25", "extremo", "velocidade invertida, −5 → 5 m/s (J)", () => tr({ modo: "cinetica", m: 3, v0: -5, v: 5 }).numeros.W, 0);
  fato("2.25", "fora", "massa negativa: avisa", () => avisa(tr({ modo: "cinetica", m: -3 })), true);
  num("2.26", "comum", "trabalho do peso, 2 kg descendo 3 m (J)", () => tr({ modo: "peso", m: 2, h: -3 }).numeros.W, 58.86);
  num("2.26", "comum", "ΔEp, 2 kg descendo 3 m (J)", () => tr({ modo: "peso", m: 2, h: -3 }).numeros.dEp, -58.86);
  num("2.26", "extremo", "Δh = 0 (J)", () => tr({ modo: "peso", m: 2, h: 0 }).numeros.dEp, 0);
}

// =============================== 7.3 cálculo ===============================
const FAT = [1, 1, 2, 6, 24];
{
  const u = (v: number) => S0(v);
  const casos: [string, number, (x: S) => S][] = [
    ["x^2·sen(x)", 1.3, (x) => mu(mu(x, x), Sen(x))], ["e^(−x²/2)·cos(3x)", 0.7, (x) => mu(Exp(es(mu(x, x), -0.5)), Cos(es(x, 3)))],
    ["ln(x)/x", 2.5, (x) => di(Ln(x), x)], ["√(1 + x²)", -1.1, (x) => Pot(ad(u(1), mu(x, x)), 0.5)], ["x^x", 1.7, (x) => Exp(mu(x, Ln(x)))],
    ["tg(x)", 0.6, (x) => di(Sen(x), Cos(x))], ["cotg(2x)", 0.4, (x) => di(Cos(es(x, 2)), Sen(es(x, 2)))], ["sec(x)", 0.8, (x) => di(u(1), Cos(x))], ["cossec(x)", 0.8, (x) => di(u(1), Sen(x))],
    ["arctg(x²)", 0.9, (x) => ig(Math.atan(x[0] ** 2), di(dd(mu(x, x)), ad(u(1), mu(mu(x, x), mu(x, x)))))],
    ["arcsen(x/2)", 0.9, (x) => ig(Math.asin(x[0] / 2), Pot(su(u(4), mu(x, x)), -0.5))], ["arccos(x)", 0.3, (x) => ig(Math.acos(x[0]), es(Pot(su(u(1), mu(x, x)), -0.5), -1))],
    ["(x² + 1)/(x − 2)", 3.2, (x) => di(ad(mu(x, x), u(1)), su(x, u(2)))], ["sen(x)^3", 0.5, (x) => mu(Sen(x), mu(Sen(x), Sen(x)))], ["log(x)", 3, (x) => es(Ln(x), 1 / Math.LN10)],
    ["2^x", 1.2, (x) => Exp(es(x, Math.LN2))], ["senh(x)·cosh(x)", 0.4, (x) => es(su(Exp(es(x, 2)), Exp(es(x, -2))), 0.25)], ["tgh(x)", 0.7, (x) => di(su(Exp(x), Exp(es(x, -1))), ad(Exp(x), Exp(es(x, -1))))],
    ["ln(|x|)", -2, (x) => Ln(es(x, -1))], ["1/(x^3 − x)", 1.5, (x) => di(u(1), su(mu(mu(x, x), x), x))],
  ];
  for (const [f, a, serie] of casos) {
    const s = serie(X(a));
    for (const o of [1, 2, 3, 4]) {
      const r = tentar(() => R("derivada", { f, ordem: String(o), x0: String(a) }), null), ref = s[o] * FAT[o], fx: Faixa = o > 2 ? "extremo" : "comum";
      num("3.1", fx, `fórmula impressa da ${o}ª derivada de ${f}, em x = ${a}`, () => lerTexto(r!.textos.derivada, { x: a }), ref, 1e-8);
      num("3.2", fx, `valor da ${o}ª derivada de ${f} em ${a}`, () => r?.numeros.valorNoPonto, ref, 1e-8);
      if (o === 1) num("3.3", "comum", `reta tangente a ${f} em ${a}, lida em x = ${a} + 1`, () => lerTexto(dest(r!, "Reta tangente")!.replace("y = ", ""), { x: a + 1 }), s[0] + s[1], TELA);
    }
  }
  num("3.3", "extremo", "tangente a x² em 1000, lida em 1001", () => lerTexto(dest(R("derivada", { f: "x^2", x0: "1000" }), "Reta tangente")!.replace("y = ", ""), { x: 1001 }), 1002000, TELA);
  num("3.3", "extremo", "tangente a e^(−x) em 8: inclinação lida", () => { const t = dest(R("derivada", { f: "e^(−x)", x0: "8" }), "Reta tangente")!.replace("y = ", ""); return lerTexto(t, { x: 1 }) - lerTexto(t, { x: 0 }); }, -Math.exp(-8), TELA);
  for (const [f, a, q] of [["|x|", "0", "bico"], ["√x", "0", "tangente vertical"], ["1/x", "0", "f não existe"], ["ln(x)", "−1", "f não existe"], ["√(x)·√(x)", "−2", "f não existe"]])
    fato("3.2", "fora", `f = ${f} em ${a} (${q}): não mostra derivada finita`, () => { const r = R("derivada", { f, x0: a }); return !Number.isFinite(r.numeros.valorNoPonto) || avisa(r); }, true);
  fato("3.1", "fora", "expressão incompleta x² +: avisa", () => avisa(R("derivada", { f: "x^2 +" })), true);
}
{ // primitivas: F(b) − F(a) lidos do texto impresso × tanh-sinh
  const casos: [Faixa, string, (x: number) => number, number, number, boolean][] = [
    ["comum", "3x² + 2", (x) => 3 * x * x + 2, -1, 2, true], ["comum", "1/x", (x) => 1 / x, -3, -1, true], ["comum", "e^(3x)", (x) => Math.exp(3 * x), 0, 1, true], ["comum", "cos(2x)", (x) => Math.cos(2 * x), 0, 1, true],
    ["comum", "x·e^x", (x) => x * Math.exp(x), -1, 2, true], ["comum", "x²·sen(x)", (x) => x * x * Math.sin(x), 0, 3, true], ["comum", "e^x·sen(x)", (x) => Math.exp(x) * Math.sin(x), 0, 3, true], ["comum", "ln(x)", Math.log, 1, 5, true],
    ["comum", "1/(x² − 1)", (x) => 1 / (x * x - 1), 2, 3, true], ["comum", "1/(1 − x²)", (x) => 1 / (1 - x * x), -0.5, 0.7, true], ["comum", "1/(x² + 2x + 5)", (x) => 1 / (x * x + 2 * x + 5), -3, 3, true], ["comum", "sen(x)^2", (x) => Math.sin(x) ** 2, 0, 4, true],
    ["comum", "sen(x)^3", (x) => Math.sin(x) ** 3, 0, 4, true], ["comum", "tg(x)", Math.tan, 0, 1, true], ["comum", "√x", Math.sqrt, 1, 4, true], ["comum", "x/(x² + 4)^2", (x) => x / (x * x + 4) ** 2, 0, 3, true],
    ["extremo", "arctg(x)", Math.atan, 0, 2, false], ["extremo", "√(4 − x²)", (x) => Math.sqrt(4 - x * x), -1, 1.5, false], ["extremo", "1/(x·ln(x))", (x) => 1 / (x * Math.log(x)), 2, 5, false], ["extremo", "sec(x)", (x) => 1 / Math.cos(x), 0, 1, false],
    ["extremo", "x³·e^(2x)", (x) => x ** 3 * Math.exp(2 * x), 0, 1, false], ["extremo", "x·√(x + 1)", (x) => x * Math.sqrt(x + 1), 0, 3, false], ["extremo", "1/(x³ + x)", (x) => 1 / (x ** 3 + x), 1, 2, false], ["extremo", "cos(x)^4", (x) => Math.cos(x) ** 4, 0, 2, false],
    ["extremo", "(x^4 + 1)/(x² + 1)", (x) => (x ** 4 + 1) / (x * x + 1), 0, 2, false], ["extremo", "x²·ln(x)", (x) => x * x * Math.log(x), 1, 3, false], ["extremo", "e^(2x)/(1 + e^x)", (x) => Math.exp(2 * x) / (1 + Math.exp(x)), 0, 1, false], ["extremo", "1/√(x² + 1)", (x) => 1 / Math.hypot(x, 1), 0, 2, false],
  ];
  for (const [fx, f, g, a, b, exige] of casos) {
    const r = tentar(() => R("integralIndefinida", { f }), null), F = r?.textos.primitiva;
    if (!F && !exige) fato("3.4", fx, `∫ ${f}: sem primitiva, avisa`, () => r && avisa(r), true);
    else num("3.4", fx, `∫ ${f} de ${a} a ${b}, pela primitiva impressa`, () => lerTexto(F!, { x: b }) - lerTexto(F!, { x: a }), quad(g, a, b), 1e-8);
  }
  fato("3.4", "fora", "∫ e^(x²): não há primitiva elementar, avisa", () => { const r = R("integralIndefinida", { f: "e^(x^2)" }); return `${r.textos.primitiva} ${avisa(r)}`; }, "undefined true");
}
{
  const D = (f: string, a: string, b: string) => tentar(() => R("integralDefinida", { f, a, b }), null);
  const casos: [Faixa, string, string, string, number, boolean][] = [ // último: tem valor exato de tabela
    ["comum", "x^2", "0", "2", 8 / 3, true], ["comum", "sen(x)", "0", "pi", 2, true], ["comum", "x·e^x", "0", "1", 1, true], ["comum", "ln(x)", "1", "e", 1, true], ["comum", "√(4 − x²)", "−2", "2", 2 * PI, false], ["comum", "|x|", "−1", "1", 1, false],
    ["comum", "1/(2 + cos(x))", "0", "2pi", (2 * PI) / Math.sqrt(3), false], ["comum", "x^2", "2", "0", -8 / 3, true], ["comum", "e^(−x²)", "0", "1", 0.7468241328124271, false],
    ["extremo", "x^2", "3", "3", 0, true], ["extremo", "sen(x)^2", "0", "4pi", 2 * PI, true], ["extremo", "sen(x)^2", "0", "2pi", PI, true], ["extremo", "cos(x)^2", "0", "4pi", 2 * PI, true], ["extremo", "(311·sen(120pi·x))^2", "0", "1/30", 311 ** 2 / 60, true], ["extremo", "|sen(x)|", "0", "4pi", 8, false], ["extremo", "cos(40·pi·x)^2", "0", "1", 0.5, true],
    ["extremo", "sen(100x)^2", "0", "pi", PI / 2, true], ["extremo", "e^(−100·(x − 1/3)²)", "−10", "10", Math.sqrt(PI) / 10, false], ["extremo", "e^(−x²)", "0", "50", Math.sqrt(PI) / 2, false], ["extremo", "1/(1 + x²)", "0", "1000", Math.atan(1000), true], ["extremo", "x^10", "0", "10", 1e11 / 11, true],
  ];
  for (const [fx, f, a, b, ref, exato] of casos) {
    const r = D(f, a, b);
    num("3.6", fx, `∫ ${f} de ${a} a ${b}: valor`, () => r?.numeros.valor, ref, INTEGRAL);
    if (exato) num("3.5", fx, `∫ ${f} de ${a} a ${b}: valor exato impresso`, () => lerTexto(r!.textos.exato), ref);
    else if (r?.textos.exato) num("3.5", fx, `∫ ${f} de ${a} a ${b}: valor exato impresso`, () => lerTexto(r.textos.exato), ref);
  }
  // divergentes: avisar ou não dar número
  const diverge = (g: string, f: string, a: string, b: string) => fato(g, "fora", `∫ ${f} de ${a} a ${b} diverge: avisa que é imprópria ou não dá número`, () => { const r = D(f, a, b)!; return /imprópria|diverg/.test(r.avisos.join(" ")) || !Number.isFinite(r.numeros.valor); }, true);
  diverge("3.6", "1/x", "−1", "1");
  for (const [f, a, b] of [["1/(x − 1/3)", "0", "1"], ["1/(3x − 1)^2", "0", "1"], ["1/(x − pi/10)", "0", "1"], ["tg(x)", "0", "2"], ["1/(x² − 2)", "0", "2"], ["1/x²", "−1", "2"], ["1/x", "−1", "2"], ["sec(x)", "0", "3"]]) diverge("3.6", f, a, b);
  // impróprias convergentes: valor certo ou aviso
  for (const [f, a, b, ref] of [["1/√x", "0", "1", 2], ["ln(x)", "0", "1", -1], ["1/√|x − 1/3|", "0", "1", 2 * (Math.sqrt(1 / 3) + Math.sqrt(2 / 3))]] as [string, string, string, number][])
    fato("3.6", "fora", `∫ ${f} de ${a} a ${b} converge para ${curto(ref)}: valor certo, ou aviso sem dizer que diverge`, () => { const r = D(f, a, b)!; return Math.abs(r.numeros.valor - ref) < 1e-3 || (avisa(r) && !/diverge/.test(dest(r, "Valor") ?? "")); }, true);
  fato("3.6", "fora", "√x de −1 a 1 (f não existe em parte): avisa ou não dá número", () => { const r = D("√x", "−1", "1")!; return avisa(r) || !Number.isFinite(r.numeros.valor); }, true);
  for (const [fx, f, a, b, ref] of [["comum", "sen(x)", "0", "2pi", 4], ["comum", "x^3 − x", "−1", "1", 0.5], ["comum", "x^2 − 2", "0", "2", (8 * Math.SQRT2 - 4) / 3], ["extremo", "sen(x)", "0", "20pi", 40], ["extremo", "sen(100x)", "0", "2pi", 4], ["extremo", "sen(2x)", "0", "4pi", 8]] as [Faixa, string, string, string, number][])
    num("3.7", fx, `área total de ${f} de ${a} a ${b}`, () => D(f, a, b)?.numeros.areaTotal, ref, INTEGRAL);
  fato("3.7", "fora", "área total de 1/x de −1 a 1: não dá número", () => Number.isFinite(D("1/x", "−1", "1")!.numeros.areaTotal ?? NaN), false);

  const E = (eq: string) => R("editor", { eq }).numeros.valor;
  for (const [fx, eq, ref] of [["comum", "1/3 + 1/6", 0.5], ["comum", "√2·√8", 4], ["comum", "sen(pi/6)", 0.5], ["comum", "−3^2", -9], ["comum", "2^3^2", 512], ["comum", "log(1000)", 3], ["comum", "6/2·3", 9], ["comum", "e^(ln(5))", 5], ["comum", "1,5·2 − |−3|", 0], ["comum", "arctg(1)·4", PI], ["extremo", "1,0001^10000", Math.exp(10000 * Math.log1p(0.0001))], ["extremo", "10^15 + 0,5", 1e15 + 0.5]] as [Faixa, string, number][])
    num("3.8", fx, `valor de ${eq}`, () => E(eq), ref);
  for (const eq of ["1/0", "√(−4)", "arcsen(2)", "tg(pi/2)", "ln(0)"]) fato("3.8", "fora", `${eq}: não mostra número finito`, () => Number.isFinite(E(eq) ?? NaN), false);
}

// =============================== T: número na tela (3 algarismos significativos, vírgula, milhar) ===============================
{
  const x = (a: number, d: number) => dest(R("eq1", { a, b: 0, c: 0, d }), "x");
  fato("T", "comum", "milhar e vírgula: 1234567,891", () => x(1, 1234567.891)?.replace(/ \(.*/, ""), "1.234.567,891");
  fato("T", "comum", "sinal: −0,25", () => x(1, -0.25), "−0,25 (= −1/4)");
  for (const v of [0.0123, 0.00149, 0.000149, 0.00015, 0.00055, 0.0000234, 9.9999e-5, 3.4e12]) num("T", v > 1e-3 ? "comum" : "extremo", `${v} lido da tela`, () => lido(x(1, v)), v, TELA);
}

// =============================== G: gráficos ===============================
{
  const attr = (t: string, k: string) => new RegExp(`${k}="([^"]*)"`).exec(t)?.[1] ?? "";
  /** cada curva (pela cor) × função, com x lido dos dois números impressos no eixo e uma só escala vertical para tudo */
  const conferir = (nome: string, r: Resultado | null, fs: Record<string, (x: number) => number>, marcas: Pt[] = []) => {
    const svg = r?.svg ?? "", nums = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" class="eixo">([^<]*)</g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), v: lido(m[3]) })).filter((m) => Number.isFinite(m.v));
    const emX = nums.filter((m) => m.y > 225).sort((p, q) => p.x - q.x), a = emX[0]?.v ?? NaN, b = emX[emX.length - 1]?.v ?? NaN;
    const X = (px: number) => a + ((px - 28) / 364) * (b - a);
    const pares: { v: number; py: number; s: number }[] = [];
    for (const m of svg.matchAll(/<polyline[^>]*>/g)) {
      const f = fs[attr(m[0], "stroke")], ps = attr(m[0], "points").split(" ").map((p) => p.split(",").map(Number) as Pt);
      if (f) ps.forEach(([px, py], i) => { if (py > 1 && py < 239) pares.push({ v: f(X(px)), py, s: i ? Math.abs((py - ps[i - 1][1]) / (px - ps[i - 1][0])) : 0 }); });
    }
    const n = pares.length, mv = pares.reduce((s, p) => s + p.v, 0) / n, mp = pares.reduce((s, p) => s + p.py, 0) / n;
    const al = pares.reduce((s, p) => s + (p.v - mv) * (p.py - mp), 0) / pares.reduce((s, p) => s + (p.v - mv) ** 2, 0), Y = (v: number) => mp + al * (v - mv);
    num("G", "comum", `${nome}: maior afastamento da curva (px)`, () => (n > 20 && al < 0 ? Math.max(...pares.map((p) => Math.abs(p.py - Y(p.v)) / Math.hypot(1, p.s))) : NaN), 0, PX, 1);
    const eixo = [...svg.matchAll(/<line[^>]*stroke="#9aa6b2"[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, "y1") === attr(t, "y2"));
    num("G", "comum", `${nome}: linha y = 0 (px)`, () => Number(attr(eixo ?? "", "y1") || NaN) - Y(0), 0, 0.3, 1);
    const cs = [...svg.matchAll(/<circle[^>]*>/g)].map((m) => [Number(attr(m[0], "cx")), Number(attr(m[0], "cy"))]);
    marcas.forEach(([x, y], i) => num("G", "comum", `${nome}: marca ${i + 1} no lugar (px)`, () => Math.hypot(cs[i][0] - (28 + ((x - a) / (b - a)) * 364), cs[i][1] - Y(y)), 0, 0.5, 1));
    fato("G", "comum", `${nome}: eixo y com números`, () => nums.filter((m) => m.y <= 225).length >= 2, true);
  };
  const azul = "#2f7fd0";
  conferir("parábola x² − 5x + 6", tentar(() => R("eq2", { a: 1, b: -5, c: 6 }), null), { [azul]: (x) => x * x - 5 * x + 6 }, [[2, 0], [3, 0], [2.5, -0.25]]);
  conferir("inequação 2x + 1 < 7", tentar(() => R("inequacoes", { grau: "1", op: "<", a: 2, b: 1, c: 7 }), null), { [azul]: (x) => 2 * x - 6 }, [[3, 0]]);
  conferir("primitiva de cos(x)", tentar(() => R("integralIndefinida", { f: "cos(x)" }), null), { [azul]: Math.cos, "#e07a10": Math.sin });
  conferir("área de x³ − x de 0 a 2", tentar(() => R("integralDefinida", { f: "x^3 − x", a: "0", b: "2" }), null), { [azul]: (x) => x ** 3 - x });
  conferir("derivada de x² em 1", tentar(() => R("derivada", { f: "x^2", x0: "1" }), null), { [azul]: (x) => x * x }, [[1, 1]]);
  /** setas do diagrama: rótulo → vetor na tela, y para cima */
  const setas = (r: Resultado) => Object.fromEntries([...r.svg!.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"[^>]*\/><polygon[^>]*\/><text[^>]*>([^<]*)</g)].map((m) => [m[5], [Number(m[3]) - Number(m[1]), Number(m[2]) - Number(m[4])] as Pt]));
  /** maior desvio entre a seta e o vetor de força, com uma só escala dada pela primeira */
  const escala = (nome: string, r: () => Resultado, forcas: Record<string, Pt>) => num("G", "comum", `${nome}: ponta das setas fora do lugar (px)`, () => {
    const s = setas(r()), [[k0, f0]] = Object.entries(forcas), k = Math.hypot(...s[k0]) / Math.hypot(...f0);
    return Math.max(...Object.entries(forcas).map(([n, f]) => (s[n] ? Math.hypot(s[n][0] - f[0] * k, s[n][1] - f[1] * k) : NaN)));
  }, 0, 1, 1);
  escala("resultante 30 N e 40 N", () => R("newton", { modo: "forcas", forcas: [[30, 0], [40, 90]], m: 10 }), { R: [30, 40], F1: [30, 0], F2: [0, 40] });
  escala("bloco com 50 N a 36,87°", () => R("atrito", { m: 10, F: 50, th: Math.asin(0.6) / RAD, us: 0.5, uk: 0.4, g: 10 }), { P: [0, -100], N: [0, 70], F: [40, 30], Fat: [-28, 0] });
  // plano: comprimentos (o lado para o qual a rampa sobe é escolha do desenho)
  num("G", "comum", "plano 3-4-5: N/P e Fat/P nas setas", () => { const s = setas(R("plano", { m: 5, th: Math.asin(0.6) / RAD, us: 0.5, uk: 0.25, F: 0, g: 10 })), l = (k: string) => Math.hypot(...s[k]); return Math.max(Math.abs(l("N") / l("P") - 0.8), Math.abs(l("Fat") / l("P") - 0.2)); }, 0, 0.01, 1);
}

// =============================== spline: área no kernel 3D (OpenCascade) da mesma curva ===============================
{
  const req = createRequire(import.meta.url), g = globalThis as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  registerHooks({ resolve: (s, c, n) => (s.endsWith("?url") ? { url: `data:text/javascript,${encodeURIComponent(`export default ${JSON.stringify(req.resolve(s.slice(0, -4)))}`)}`, format: "module", shortCircuit: true } : n(s, c)) });
  const respostas: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  g.self = g; g.postMessage = (r: unknown) => respostas.push(r); g.addEventListener = () => {};
  await import("../src/kernel/worker");
  let seq = 0;
  const pedir = async (p: object) => { respostas.length = 0; await g.onmessage({ data: { ...p, seq: ++seq } }); const r = respostas.find((x) => ["resposta", "erro", "regenerado"].includes(x.tipo)); return r?.dados ?? r?.resultado; };
  await pedir({ tipo: "verificar" });
  const volume = async (e: FeatureEsboco) => { await pedir({ tipo: "regenerar", features: [e, { ...novaFeature("extrusao", 1), esboco: e.id, profundidade: 10, distancia: 10 } as Feature] }); return (await pedir({ tipo: "massa" }))?.volume as number; };
  const controle = esb(); poli(controle.esboco, L);
  num("1.1", "comum", "controle: cantoneira no kernel 3D ÷ 10 (mm²)", () => calcularDoc(controle).A, (await volume(controle.esboco)) / 10, LIVRE);
  const f = esb(), ids = ([[0, 0], [50, -10], [80, 30], [40, 60]] as Pt[]).map((p) => P(f.esboco, ...p)); op.spline(f.esboco, [...ids, ids[0]]);
  num("1.1", "extremo", "spline fechada de 4 pontos: área do kernel 3D (mm²)", () => calcularDoc(f).A, (await volume(f.esboco)) / 10, LIVRE);
  const a = esb(), ia = ([[0, 0], [20, 35], [60, 10], [100, 0]] as Pt[]).map((p) => P(a.esboco, ...p)); op.spline(a.esboco, ia); op.linha(a.esboco, ia[3], ia[0]);
  num("1.1", "extremo", "spline aberta fechada por uma linha: área do kernel 3D (mm²)", () => calcularDoc(a).A, (await volume(a.esboco)) / 10, LIVRE);
}

// ---------- saída ----------
const chave = (l: Linha) => `${l.g} ${l.nome}`;
const tabela = process.argv.includes("--tabela"), novas = linhas.filter((l) => !l.ok && !REPROVADOS.has(chave(l))), voltaram = linhas.filter((l) => l.ok && REPROVADOS.has(chave(l)));
for (const l of linhas) {
  if (tabela) console.log(`| ${l.g} | ${l.faixa} | ${l.nome.replace(/\|/g, "\\|")} | ${l.app.replace(/\|/g, "\\|")} | ${l.ref} | ${l.dif} | ${l.tol} | ${l.ok ? "passou" : "**reprovou**"} |`);
  else if (!l.ok) console.log(`${REPROVADOS.has(chave(l)) ? "conhecido" : "FALHA    "} ${chave(l)} [${l.faixa}]: ${l.app} × ${l.ref} (dif. ${l.dif}, até ${l.tol})`);
}
const sumidos = [...REPROVADOS].filter((k) => !linhas.some((l) => chave(l) === k));
for (const l of voltaram) console.log(`PASSOU   ${chave(l)}: estava em REPROVADOS; tirar da lista e atualizar o documento`);
for (const k of sumidos) console.log(`SUMIU    ${k}: está em REPROVADOS e não existe mais`);
console.log(`\nWJCalcEng: ${linhas.filter((l) => l.ok).length} de ${linhas.length} comparações dentro da tolerância; ${linhas.filter((l) => !l.ok).length} fora (${novas.length} não listadas).`);
process.exit(novas.length || voltaram.length || sumidos.length ? 1 : 0);
