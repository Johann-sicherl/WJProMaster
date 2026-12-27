// Medida da folga da luva na malha, longe das contas do motor: usada por `teste-estrutura-partes.ts` e
// `gerar-peca-teste-luva.ts`.
import type { FormaAsa } from "../src/aeronave/estrutura/forma";
import { secaoDaAsa } from "../src/aeronave/estrutura/forma";
import type { Malha, V3 } from "../src/aeronave/estrutura/malha";
import type { PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { secaoInterna } from "../src/aeronave/estrutura/secao";

export const LUVA = 12, ESP = 0.9;
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mais = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export type Tri = [V3, V3, V3];

/** Distância do ponto ao trecho `ab`; com os cantos iguais, ao ponto. */
function aoTrecho(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a), l = dot(ab, ab), u = l > 0 ? Math.min(1, Math.max(0, dot(ab, sub(p, a)) / l)) : 0;
  return Math.hypot(...sub(p, mais(a, ab, u)));
}
/**
 * Distância do ponto ao triângulo: ao plano, quando a projeção cai dentro; senão, à borda mais perto. O STL traz triângulo
 * sem área (dois cantos iguais depois de soldar, ou três em linha): nele só vale a borda.
 */
export function distancia(p: V3, [a, b, c]: Tri): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), n = cruz(ab, ac), nn = dot(n, n);
  if (nn > 1e-18) {
    const v = dot(cruz(ap, ac), n) / nn, w = dot(cruz(ab, ap), n) / nn;
    if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(dot(ap, n)) / Math.sqrt(nn);
  }
  return Math.min(aoTrecho(p, a, b), aoTrecho(p, b, c), aoTrecho(p, c, a));
}
/** Triângulos que passam entre `a` e `b` em Z. */
export function entre(m: Malha, a: number, b: number): Tri[] {
  const out: Tri[] = [], v = (i: number): V3 => [m.pos[3 * m.tri[i]], m.pos[3 * m.tri[i] + 1], m.pos[3 * m.tri[i] + 2]];
  for (let i = 0; i < m.tri.length; i += 3) { const t: Tri = [v(i), v(i + 1), v(i + 2)], z = t.map((q) => q[2]); if (Math.max(...z) > a && Math.min(...z) < b) out.push(t); }
  return out;
}
/** Corte da malha no plano `z`: segmentos com o material à esquerda. */
export function secao(m: Tri[], z: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const t of m) {
    const p: { x: number; y: number; sobe: boolean }[] = [];
    for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (a[2] > z !== b[2] > z) { const u = (z - a[2]) / (b[2] - a[2]); p.push({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, sobe: b[2] > z }); } }
    if (p.length === 2) { const [a, b] = p[0].sobe ? [p[1], p[0]] : p; out.push([a.x, a.y, b.x, b.y]); }
  }
  return out;
}
/** Folga entre a luva de `tras` e a parte `frente`, montadas: para o lado da pele e para o das nervuras. */
export function medirFolga(tras: Malha, frente: Malha, pele: Malha, c: number, p: PlanoDaParte, folga: number) {
  const f = p.forma as FormaAsa, fora: number[] = [];
  let menor = Infinity;
  const alvo = entre(frente, c - 2, c + LUVA + 3), casca = entre(pele, c - 3, c + LUVA + 3);
  for (const z of [c + 1.7, c + 5.3, c + 9.1]) {
    const o = secaoInterna(secaoDaAsa(f, z), p.parede + folga)!, pontos = secao(entre(tras, z - 0.01, z + 0.01), z);
    const a = alvo.filter((t) => Math.max(...t.map((q) => q[2])) > z - 2 && Math.min(...t.map((q) => q[2])) < z + 2), s = casca.filter((t) => Math.max(...t.map((q) => q[2])) > z - 3 && Math.min(...t.map((q) => q[2])) < z + 3);
    const passo = Math.max(1, Math.floor(pontos.length / 160));
    for (let i = 0; i < pontos.length; i += passo) {
      const [x0, y0, x1, y1] = pontos[i], q: V3 = [(x0 + x1) / 2, (y0 + y1) / 2, z], perto = (l: Tri[]) => l.reduce((m, t) => Math.min(m, distancia(q, t)), Infinity), d = perto(a);
      menor = Math.min(menor, d);
      // face de fora da luva, longe da fuga, onde o vão termina antes
      if (q[0] < o.ext.at(-1)![0] - 5 && perto(s) < p.parede + folga + 0.1) fora.push(d);
    }
  }
  return { menor, de: Math.min(...fora), ate: Math.max(...fora), pontos: fora.length };
}
