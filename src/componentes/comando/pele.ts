// Pele da asa para o conjunto de comando: altura, perpendicular e folga em qualquer ponto. Sistema das contas de
// `src/aeronave/superficies.ts` (X para trás, Y para cima, S na envergadura, 0 na raiz). Conta pura.

import type { Envoltoria } from "../../aeronave/superficies";
import type { V3 } from "../tipos";

export const mais = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const ponto = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norma = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const unitario = (a: V3): V3 => { const n = norma(a); return [a[0] / n, a[1] / n, a[2] / n]; };
/** `v` girado de `g` ° em torno do unitário `u`, pela mão direita. */
export function girarEm(v: V3, u: V3, g: number): V3 {
  const f = (g * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f), w = cruz(u, v), k = ponto(u, v) * (1 - c);
  return [0, 1, 2].map((i) => v[i] * c + w[i] * s + u[i] * k) as V3;
}

export type Face = "baixo" | "cima";
export const paraFora = (f: Face): 1 | -1 => (f === "cima" ? 1 : -1);

export interface Pele {
  semi: number;
  /** ataque e fuga (X) na estação */
  corda(s: number): [number, number];
  altura(x: number, s: number, face: Face): number;
  /** perpendicular unitária, para fora da asa */
  normal(x: number, s: number, face: Face): V3;
  /** mm do ponto à pele, positivo do lado de fora. Exata em pele plana; mede na perpendicular do ponto ao pé dela. */
  folga(p: V3, face: Face): number;
}

export function peleDaAsa(env: Envoltoria): Pele {
  const n = env.s.length - 1, semi = env.s[n];
  const painel = (s: number): [number, number] => {
    let i = 1;
    while (i < n && s > env.s[i]) i++;
    return [i, (s - env.s[i - 1]) / (env.s[i] - env.s[i - 1])];
  };
  const mix = (l: V3[][], i: number, t: number, j: number, k: 0 | 1) => l[i - 1][j][k] + (l[i][j][k] - l[i - 1][j][k]) * t;
  const corda = (s: number): [number, number] => {
    const [i, t] = painel(s), u = env.ext[0].length - 1;
    return [mix(env.ext, i, t, 0, 0), (mix(env.ext, i, t, u, 0) + mix(env.int, i, t, u, 0)) / 2];
  };
  const altura = (x: number, s: number, face: Face): number => {
    const l = face === "cima" ? env.ext : env.int, [i, t] = painel(s);
    // busca binária da fuga para o ataque: na frente do ponto mais adiantado prolonga o primeiro trecho
    let a = 0, b = l[0].length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (mix(l, i, t, m, 0) <= x) a = m; else b = m; }
    const xa = mix(l, i, t, a, 0), xb = mix(l, i, t, b, 0), ya = mix(l, i, t, a, 1), yb = mix(l, i, t, b, 1);
    return ya + ((yb - ya) * (x - xa)) / (xb - xa || 1);
  };
  const normal = (x: number, s: number, face: Face): V3 => {
    // passo de 1 % da corda: a perpendicular não salta de uma faceta da curva para a outra no arraste
    const [a, b] = corda(s), h = 0.01 * (b - a), s0 = Math.max(0, Math.min(semi - 1, s - 0.5)), f = paraFora(face);
    const dx = (altura(x + h, s, face) - altura(x - h, s, face)) / (2 * h), ds = altura(x, s0 + 1, face) - altura(x, s0, face);
    return unitario([-dx * f, f, -ds * f]);
  };
  return { semi, corda, altura, normal, folga: (p, face) => (p[1] - altura(p[0], p[2], face)) * normal(p[0], p[2], face)[1] };
}
