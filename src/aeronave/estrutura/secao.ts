// Seção interna (o oco) da asa e da fuselagem, em conta pura: os pontos a pelo menos `t` da pele. Não usa a casca do
// kernel, que devolve sólido cheio ou volume errado dizendo "válido" (docs/funcional/estrutura-aeronave.md §3.1).
//
// A parede é medida perpendicular à pele, e não no plano da seção: onde a pele inclina ao longo do eixo, o recuo no
// plano é t·√(1 + (d·n)²), com `d` = quanto a pele anda por mm de eixo e `n` = normal no plano. Sem isso, o ataque de uma
// asa enflechada a 45° sairia com 0,7 da parede pedida.

import type { P2 } from "../../aerofolios/curva";
import type { Vec3 } from "../../model";
import { pontoDaSecao } from "../fuselagem";
import { secaoDaAsa, type Forma, type FormaFuselagem, type SecaoAberta } from "./forma";
import { mm } from "./regras";

/** vão em que o oco da asa acaba, na fuga (mm) */
export const VAO_FUGA = 0.3;
/** menor medida do oco da fuselagem (mm) */
export const OCO_MINIMO = 2;
/** pontos por lado da seção interna da asa, e da volta inteira da fuselagem (múltiplo de 8: um ponto em cada quina) */
export const PONTOS_ASA = 61;
export const PONTOS_FUSELAGEM = 96;

export interface SecaoInterna { ext: P2[]; int: P2[] }

/** Trecho da pele com o recuo dele: nada do oco entra a menos de `r` do segmento a–b. */
interface Trecho { a: P2; b: P2; r: number }

function trechos(l: P2[], ds: P2[][], t: number, sinal: 1 | -1): Trecho[] {
  const out: Trecho[] = [];
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (c < 1e-9) continue;
    const n: P2 = [(b[1] - a[1]) / c, (a[0] - b[0]) / c];
    const g = Math.max(...ds.map((d) => Math.max(Math.abs(d[i - 1][0] * n[0] + d[i - 1][1] * n[1]), Math.abs(d[i][0] * n[0] + d[i][1] * n[1]))));
    out.push({ a: [a[0], sinal * a[1]], b: [b[0], sinal * b[1]], r: t * Math.hypot(1, g) });
  }
  return out;
}

/** Altura até onde se pode subir na abscissa `x` sem chegar perto da pele de cima. */
function teto(l: Trecho[], x: number): number {
  let m = Infinity;
  for (const { a, b, r } of l) {
    if (x <= Math.min(a[0], b[0]) - r || x >= Math.max(a[0], b[0]) + r) continue;
    for (const p of [a, b]) { const d = x - p[0]; if (Math.abs(d) < r) m = Math.min(m, p[1] - Math.sqrt(r * r - d * d)); }
    const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy), k = (dx > 0 ? r : -r) / c, u = (x - a[0] - dy * k) / dx;
    if (dx && u >= 0 && u <= 1) m = Math.min(m, a[1] - dx * k + dy * u);
  }
  return m;
}

function distancia(p: P2, a: P2, b: P2): number {
  const u: P2 = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1)));
  return Math.hypot(a[0] + k * u[0] - p[0], a[1] + k * u[1] - p[1]);
}

/** Maior altura da seção da asa (mm), para as recusas. */
export function alturaDaSecao(s: SecaoAberta): number {
  const e = trechos(s.ext, s.dExt, 0, 1), i = trechos(s.int, s.dInt, 0, -1), x0 = s.ext[0][0], x1 = s.ext[s.ext.length - 1][0];
  let m = 0;
  // recuo mínimo só para o trecho contar em `teto`
  for (const t of [...e, ...i]) t.r = 1e-6;
  for (let k = 1; k < 200; k++) { const x = x0 + ((x1 - x0) * k) / 200, v = teto(e, x) + teto(i, x); if (Number.isFinite(v)) m = Math.max(m, v); }
  return m;
}

/**
 * Oco da seção da asa com parede `t`: os dois lados do ataque à fuga, com `n` pontos cada, juntos no nariz e abertos
 * `vaoFuga` (ou mais) na fuga. null = não cabe oco: ali a asa é maciça.
 */
export function secaoInterna(s: SecaoAberta, t: number, n = PONTOS_ASA, vaoFuga = VAO_FUGA): SecaoInterna | null {
  const e = trechos(s.ext, s.dExt, t, 1), i = trechos(s.int, s.dInt, t, -1), u = s.ext.length - 1;
  const [A, B] = [s.ext[u], s.int[u]], c = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nf: P2 = [(B[1] - A[1]) / c, (A[0] - B[0]) / c];
  const rFuga = t * Math.hypot(1, Math.max(...[...s.dExt, ...s.dInt].map((d) => Math.abs(d[u][0] * nf[0] + d[u][1] * nf[1]))));
  const vao = (x: number) => { const v = teto(e, x) + teto(i, x); return Number.isFinite(v) ? v : -Infinity; };
  const longeDaFuga = (x: number) => {
    const p: P2 = [x, teto(e, x)], q: P2 = [x, -teto(i, x)];
    return Math.min(distancia(p, A, B), distancia(q, A, B), distancia(A, p, q), distancia(B, p, q)) >= rFuga;
  };
  const x0 = Math.min(...s.ext.map((p) => p[0]), ...s.int.map((p) => p[0])), fim = Math.min(A[0], B[0]);
  let pico = x0, maior = -Infinity;
  for (let k = 0; k <= 400; k++) { const x = x0 + ((fim - x0) * k) / 400, v = vao(x); if (v > maior) { maior = v; pico = x; } }
  if (!(maior > 2 * vaoFuga) || !longeDaFuga(pico)) return null;
  const borda = (fora: number, cabe: (x: number) => boolean) => { let a = fora, b = pico; for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (cabe(m)) b = m; else a = m; } return b; };
  const xa = borda(x0, (x) => vao(x) > 0), xb = borda(fim, (x) => vao(x) > vaoFuga && longeDaFuga(x));
  const xs = Array.from({ length: n }, (_, k) => xa + ((xb - xa) * (1 - Math.cos((Math.PI * k) / (n - 1)))) / 2);
  const ext = xs.map((x): P2 => [x, teto(e, x)]), int = xs.map((x): P2 => [x, -teto(i, x)]), y = (ext[0][1] + int[0][1]) / 2;
  ext[0] = [xa, y];
  int[0] = [xa, y];
  return { ext, int };
}

/** Meia seção de fora da fuselagem (+Z), de cima para baixo, com os pontos bem repartidos também nos cantos. */
function meiaSecao(f: FormaFuselagem, x: number, n: number): { p: P2[]; d: P2[] } {
  const s = f.pele.secaoEm(x), pressa = Math.sqrt((3 * s.m) / s.e), k = (pressa - 1) / (pressa + 1), h = 1e-3;
  const a = Math.max(f.de, x - h), b = Math.min(f.ate, x + h), sa = f.pele.secaoEm(a), sb = f.pele.secaoEm(b), p: P2[] = [], d: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const g = (2 * i) / n - 1, t = (1 + ((1 + k) * g) / (1 + k * g * g)) / 2;
    const em = (q: typeof s): Vec3 => pontoDaSecao(q, x, t, "esquerda"), o = em(s), u = em(sa), v = em(sb);
    p.push([o[2], o[1]]);
    d.push([(v[2] - u[2]) / (b - a), (v[1] - u[1]) / (b - a)]);
  }
  return { p, d };
}

/** [nz, ny, distância ao centro, quanto a pele anda para fora por mm de eixo] */
type Tangente = [number, number, number, number];

/**
 * Tangentes da meia seção (+Z), de cima para baixo, recuadas para a parede `t`. `mais` recua além dela sem compensar onde
 * a pele engorda: é o que a luva pede (`contornoDoTunel`).
 */
function tangentes(f: FormaFuselagem, x: number, t: number, mais = 0): Tangente[] {
  const { p, d } = meiaSecao(f, x, 200), centro = f.pele.secaoEm(x).centroY, out: Tangente[] = [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (c < 1e-9) continue;
    const nz = (a[1] - b[1]) / c, ny = (b[0] - a[0]) / c, g = ((d[i - 1][0] + d[i][0]) * nz + (d[i - 1][1] + d[i][1]) * ny) / 2;
    out.push([nz, ny, nz * a[0] + ny * (a[1] - centro) - t * Math.hypot(1, g) - mais * Math.hypot(1, Math.min(0, g)), g]);
  }
  return out;
}

/**
 * Oco da fuselagem na estação `x` com parede `t` (também nas tampas do nariz e da cauda): `n` pontos (z, y) em volta,
 * começando em cima e descendo por +Z. A seção é convexa, então o oco é o que sobra dentro de todas as tangentes
 * recuadas: exato, sem aproximar o canto. null = não cabe oco.
 */
export function anelInterno(f: FormaFuselagem, x: number, t: number, n = PONTOS_FUSELAGEM): P2[] | null {
  if (x < f.de + t - 1e-9 || x > f.ate - t + 1e-9) return null;
  const s = f.pele.secaoEm(x), planos = tangentes(f, x, t);
  const meio: P2[] = [];
  for (let k = 0; k <= n / 2; k++) {
    const a = (2 * Math.PI * k) / n, uz = k === n / 2 ? 0 : s.meiaLargura * Math.sin(a), uy = s.meiaAltura * Math.cos(a);
    let r = Infinity;
    for (const [nz, ny, q] of planos) { const v = nz * uz + ny * uy; if (v > 1e-12) r = Math.min(r, q / v); else if (q < 0) return null; }
    if (!(r > 0)) return null;
    meio.push([r * uz, s.centroY + r * uy]);
  }
  const altura = meio[0][1] - meio[n / 2][1], largura = 2 * Math.max(...meio.map((q) => q[0]));
  if (altura < OCO_MINIMO || largura < OCO_MINIMO) return null;
  return [...meio, ...meio.slice(1, -1).reverse().map(([z, y]): P2 => [-z, y])];
}

/**
 * Contorno da fuselagem recuado de `t` (0 = a própria pele), para a malha: `n` pontos (z, y) em volta, na ordem de
 * `anelInterno`, metade repartida pelo comprimento e metade pelo giro. A quina fica exata, com vários pontos iguais se
 * for viva; em raios de ângulo igual, como em `anelInterno`, a reta de um ponto ao outro a cortaria. Só vale onde o
 * oco cabe. Seção fechada (nariz em ponta) dá todos os pontos iguais.
 */
export function contornoDaFuselagem(f: FormaFuselagem, x: number, t: number, n = PONTOS_FUSELAGEM): P2[] {
  const s = f.pele.secaoEm(x);
  if (Math.min(s.meiaAltura, s.meiaLargura) < 1e-6) return Array.from({ length: n }, (): P2 => [0, s.centroY]);
  return repartir(tangentes(f, x, t), s.centroY, n);
}

/** Distância entre as seções que limitam o túnel da luva (mm). */
const PASSO_TUNEL = 2;

/**
 * Contorno, na estação `x`, do túnel por onde a luva entra pela boca `c` andando reto no eixo: o que cabe, com parede
 * `t`, em todas as seções da boca até ali. Onde a fuselagem afina ele segue a pele; onde ela engorda fica reto, senão a
 * luva seria mais larga que a boca. `mais` = recuo a partir do túnel (a folga e a parede da luva). Antes da boca, a pele.
 */
export function contornoDoTunel(f: FormaFuselagem, c: number, x: number, t: number, mais: number, n = PONTOS_FUSELAGEM): P2[] {
  const { centroY } = f.pele.secaoEm(x);
  if (x <= c) return contornoDaFuselagem(f, x, t + mais, n);
  const l = tangentes(f, x, t, mais);
  for (let s = c; s < x - 1e-6; s += PASSO_TUNEL) {
    const sobe = f.pele.secaoEm(s).centroY - centroY;
    // o túnel é reto a partir da seção `s`: ali o recuo é medido no plano dela
    for (const [nz, ny, q] of tangentes(f, s, t)) l.push([nz, ny, q + ny * sobe - mais, 0]);
  }
  return repartir(l.sort((a, b) => Math.atan2(a[0], a[1]) - Math.atan2(b[0], b[1])), centroY, n);
}

/** Quanto a pele anda para fora, por mm de eixo, na estação `x`: o menor e o maior valor em volta (negativo = afina). */
export function inclinacaoDaPele(f: FormaFuselagem, x: number): [number, number] {
  const g = tangentes(f, x, 0).map((q) => q[3]);
  return [Math.min(...g), Math.max(...g)];
}

/** O que sobra dentro das tangentes (em ordem de giro, com a distância ao centro), em `n` pontos (z, y). */
function repartir(retas: Tangente[], centroY: number, n: number): P2[] {
  const v: P2[] = [];
  // as tangentes já vêm em ordem de giro: basta tirar as que ficaram para fora das vizinhas; z ≥ 0 abre e fecha a volta
  const l: Tangente[] = [[-1, 0, 0, 0]];
  for (const r of [...retas, [-1, 0, 0, 0] as Tangente]) {
    while (v.length && r[0] * v[v.length - 1][0] + r[1] * v[v.length - 1][1] > r[2]) { v.pop(); l.pop(); }
    const u = l[l.length - 1], det = u[0] * r[1] - u[1] * r[0];
    // mesma direção: fica a de dentro
    if (Math.abs(det) < 1e-9) { if (l.length < 2 || r[2] >= u[2]) continue; l.pop(); v.pop(); const w = l[l.length - 1], e = w[0] * r[1] - w[1] * r[0]; v.push([(w[2] * r[1] - w[1] * r[2]) / e, (w[0] * r[2] - w[2] * r[0]) / e]); l.push(r); continue; }
    v.push([(u[2] * r[1] - u[1] * r[2]) / det, (u[0] * r[2] - u[2] * r[0]) / det]);
    l.push(r);
  }
  // l[i] chega a v[i], l[i + 1] sai dele
  const giro = v.map((_, i) => (i && i < v.length - 1 ? Math.abs(Math.atan2(l[i][0] * l[i + 1][1] - l[i][1] * l[i + 1][0], l[i][0] * l[i + 1][0] + l[i][1] * l[i + 1][1])) : 0));
  const lado = v.map((q, i) => (i ? Math.hypot(q[0] - v[i - 1][0], q[1] - v[i - 1][1]) : 0)), L = lado.reduce((a, b) => a + b, 0) || 1, G = giro.reduce((a, b) => a + b, 0) || 1;
  const meio: P2[] = [[0, v[0][1]]];
  let i = 1, antes = 0;
  for (let k = 1; k < n / 2; k++) {
    const alvo = (4 * k) / n;
    while (i < v.length - 1 && antes + lado[i] / L + giro[i] / G < alvo) { antes += lado[i] / L + giro[i] / G; i++; }
    const u = Math.max(0, Math.min(1, ((alvo - antes) * L) / (lado[i] || 1)));
    meio.push([v[i - 1][0] + (v[i][0] - v[i - 1][0]) * u, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * u]);
  }
  meio.push([0, v[v.length - 1][1]]);
  const volta = meio.map(([z, y]): P2 => [z, centroY + y]);
  return [...volta, ...volta.slice(1, -1).reverse().map(([z, y]): P2 => [-z, y])];
}

/** Cabe oco com parede `t` na posição `s` da parte? */
export const cabeOco = (f: Forma, s: number, t: number) => (f.tipo === "asa" ? secaoInterna(secaoDaAsa(f, s), t, 3) : anelInterno(f, s, t, 32)) !== null;

/** Trechos ocos ao longo da parte; fora deles ela sai maciça. */
export function trechosOcos(f: Forma, t: number, passo = 10): [number, number][] {
  const n = Math.max(2, Math.ceil((f.ate - f.de) / passo)), s = new Set(Array.from({ length: n + 1 }, (_, i) => f.de + ((f.ate - f.de) * i) / n));
  if (f.tipo === "asa") f.z.forEach((z) => s.add(z));
  else for (const v of [f.de + t, f.ate - t]) s.add(v);
  const xs = [...s].sort((a, b) => a - b), ok = xs.map((x) => cabeOco(f, x, t)), out: [number, number][] = [];
  const limite = (dentro: number, fora: number) => { for (let k = 0; k < 20; k++) { const m = (dentro + fora) / 2; if (cabeOco(f, m, t)) dentro = m; else fora = m; } return dentro; };
  for (let i = 0; i < xs.length; i++) {
    if (!ok[i]) continue;
    let j = i;
    while (j + 1 < xs.length && ok[j + 1]) j++;
    out.push([i ? limite(xs[i], xs[i - 1]) : xs[0], j + 1 < xs.length ? limite(xs[j], xs[j + 1]) : xs[j]]);
    i = j;
  }
  return out;
}

/** "tem 5,9 mm de altura": a medida que explica por que não cabe. */
export function medidaDaSecao(f: Forma, s: number): string {
  if (f.tipo === "asa") return `tem ${mm(alturaDaSecao(secaoDaAsa(f, s)))} de altura`;
  const q = f.pele.secaoEm(s);
  return `tem ${mm(2 * q.meiaAltura)} de altura e ${mm(2 * q.meiaLargura)} de largura`;
}
