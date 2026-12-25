// Aerofólios — geradores NACA de 4 e 5 dígitos por fórmula (puro). Espessura aplicada na perpendicular da linha
// média, como na definição original; bordo de fuga aberto (original) ou fechado (último coeficiente −0,1036).
// Linha média de 5 dígitos: constantes para Cl de projeto 0,3 (1º dígito 2), proporcionais ao 1º dígito.

import { cosseno, ErroAerofolio, type P2 } from "./curva";

export type BordoFuga = "aberto" | "fechado";

export interface LinhaMedia {
  y(x: number): number;
  inclinacao(x: number): number;
}
export interface Naca {
  digitos: string;
  serie: 4 | 5;
  /** espessura ÷ corda */
  t: number;
  media: LinhaMedia;
}

/** posição do arqueamento (2º dígito) → [m, k1] da linha simples */
const SIMPLES: Record<string, [number, number]> = { 1: [0.058, 361.4], 2: [0.126, 51.64], 3: [0.2025, 15.957], 4: [0.29, 6.643], 5: [0.391, 3.23] };
/** idem → [m, k1, k2/k1] da linha reflexa */
const REFLEXA: Record<string, [number, number, number]> = {
  2: [0.13, 51.99, 0.000764], 3: [0.217, 15.793, 0.00677], 4: [0.318, 6.52, 0.0303], 5: [0.441, 3.191, 0.1355],
};

function media4(m: number, p: number): LinhaMedia {
  if (!m) return { y: () => 0, inclinacao: () => 0 };
  const k = (x: number) => (x < p ? m / p ** 2 : m / (1 - p) ** 2);
  return {
    y: (x) => k(x) * (x < p ? 2 * p * x - x * x : 1 - 2 * p + 2 * p * x - x * x),
    inclinacao: (x) => 2 * k(x) * (p - x),
  };
}

function media5(l: number, posicao: string, reflexa: boolean): LinhaMedia {
  const f = l / 2;
  if (!reflexa) {
    const [m, k1] = SIMPLES[posicao];
    const k = (f * k1) / 6;
    return {
      y: (x) => (x < m ? k * (x ** 3 - 3 * m * x * x + m * m * (3 - m) * x) : k * m ** 3 * (1 - x)),
      inclinacao: (x) => (x < m ? k * (3 * x * x - 6 * m * x + m * m * (3 - m)) : -k * m ** 3),
    };
  }
  const [m, k1, r] = REFLEXA[posicao];
  const k = (f * k1) / 6, reta = r * (1 - m) ** 3 + m ** 3;
  const g = (x: number) => (x < m ? 1 : r);
  return {
    y: (x) => k * (g(x) * (x - m) ** 3 - reta * x + m ** 3),
    inclinacao: (x) => k * (3 * g(x) * (x - m) ** 2 - reta),
  };
}

/** Interpreta "NACA 2412", "naca2412", "23012"… Dígitos inválidos → `ErroAerofolio` com o motivo. */
export function interpretarNaca(designacao: string): Naca {
  const d = designacao.trim().replace(/^naca[\s_-]*/i, "");
  const erro = (motivo: string) => new ErroAerofolio(`NACA ${d || "(vazio)"}: ${motivo}`);
  if (!/^\d+$/.test(d)) throw erro("use só os 4 ou 5 dígitos (ex.: 2412 ou 23012).");
  if (d.length !== 4 && d.length !== 5) throw erro(`tem ${d.length} dígito(s); são aceitos 4 ou 5.`);
  const tt = Number(d.slice(-2));
  if (tt < 1 || tt > 40) throw erro(`espessura de ${tt} % (dois últimos dígitos) fora da faixa de 1 a 40 %.`);
  const t = tt / 100;
  if (d.length === 4) {
    const m = Number(d[0]), p = Number(d[1]);
    if (m && !p) throw erro("com arqueamento, a posição dele (2º dígito) vai de 1 a 9.");
    if (!m && p) throw erro("sem arqueamento (1º dígito 0), o 2º dígito também é 0.");
    return { digitos: d, serie: 4, t, media: media4(m / 100, p / 10) };
  }
  const l = Number(d[0]);
  if (!l) throw erro("o 1º dígito (sustentação de projeto) vai de 1 a 9.");
  if (d[2] !== "0" && d[2] !== "1") throw erro("o 3º dígito é 0 (linha média simples) ou 1 (reflexa).");
  const reflexa = d[2] === "1";
  if (!(d[1] in (reflexa ? REFLEXA : SIMPLES))) throw erro(`na linha média ${reflexa ? "reflexa" : "simples"}, o 2º dígito vai de ${reflexa ? 2 : 1} a 5.`);
  return { digitos: d, serie: 5, t, media: media5(l, d[1], reflexa) };
}

/** Meia espessura (÷ corda) em x ∈ [0, 1]. */
export function meiaEspessura(t: number, x: number, bordoFuga: BordoFuga): number {
  const e = bordoFuga === "fechado" ? 0.1036 : 0.1015;
  return Math.max(0, 5 * t * (0.2969 * Math.sqrt(x) + x * (-0.126 + x * (-0.3516 + x * (0.2843 - e * x)))));
}

/** Ponto teórico do extradorso (lado = 1) ou do intradorso (−1) na abscissa x da linha média. */
export function pontoNaca(n: Naca, x: number, lado: 1 | -1, bordoFuga: BordoFuga): P2 {
  const y = meiaEspessura(n.t, x, bordoFuga) * lado;
  const a = Math.atan(n.media.inclinacao(x));
  return [x - y * Math.sin(a), n.media.y(x) + y * Math.cos(a)];
}

/** Contorno teórico na convenção de curva.ts, com `n` abscissas em cosseno por lado. */
export function contornoNaca(naca: Naca, bordoFuga: BordoFuga = "aberto", n = 201): P2[] {
  const p: P2[] = [];
  for (let i = n - 1; i > 0; i--) p.push(pontoNaca(naca, cosseno(i, n), 1, bordoFuga));
  p.push([0, 0]);
  for (let i = 1; i < n; i++) p.push(pontoNaca(naca, cosseno(i, n), -1, bordoFuga));
  return p;
}
