// Aerofólios — ajuste de Kulfan (CST) por mínimos quadrados: contorno → 18 parâmetros da entrada da rede das polares.
// Mesmo método do AeroSandbox (MIT, © Peter Sharpe): 8 pesos por lado, ajuste do bordo de ataque e espessura da fuga.

import { ErroAerofolio, type P2 } from "./curva";
import type { PerfilAero } from "./perfil";

const N = 8;
const BINOMIO = [1, 7, 21, 35, 35, 21, 7, 1];

export interface Kulfan {
  superior: number[];
  inferior: number[];
  ataque: number;
  /** espessura do bordo de fuga ÷ corda (≥ 0) */
  fuga: number;
}

/** Kulfan do contorno e o que mudou ao normalizá-lo (a polar se refere ao contorno original). */
export interface AjusteKulfan {
  kulfan: Kulfan;
  /** graus somados ao ângulo de ataque */
  giro: number;
  /** 1 ÷ corda do contorno */
  escala: number;
  /** posição do ¼ da corda ajustada em relação ao ponto (0,25; 0) do contorno, para corrigir o Cm */
  dx: number;
  dy: number;
  /** maior distância vertical entre o contorno e o ajuste (÷ corda) */
  erro: number;
}

/** Contorno Selig (fuga → extradorso → ataque → intradorso → fuga). */
export const contornoSelig = (p: Pick<PerfilAero, "extradorso" | "intradorso">): P2[] => [...[...p.extradorso].reverse(), ...p.intradorso.slice(1)];

/** Mínimos quadrados por QR de Householder; `a` é m × n por linhas e é destruída. null se faltar posto. */
function minimosQuadrados(a: Float64Array, b: Float64Array, m: number, n: number): number[] | null {
  const diagonal = new Float64Array(n);
  let maior = 0;
  for (let k = 0; k < n; k++) {
    let norma = 0;
    for (let i = k; i < m; i++) norma += a[i * n + k] ** 2;
    norma = Math.sqrt(norma);
    if (!(norma > maior * 1e-13)) return null;
    maior = Math.max(maior, norma);
    const alfa = a[k * n + k] > 0 ? -norma : norma;
    a[k * n + k] -= alfa;
    diagonal[k] = alfa;
    let vv = 0;
    for (let i = k; i < m; i++) vv += a[i * n + k] ** 2;
    for (let j = k + 1; j < n; j++) {
      let s = 0;
      for (let i = k; i < m; i++) s += a[i * n + k] * a[i * n + j];
      s *= 2 / vv;
      for (let i = k; i < m; i++) a[i * n + j] -= s * a[i * n + k];
    }
    let s = 0;
    for (let i = k; i < m; i++) s += a[i * n + k] * b[i];
    s *= 2 / vv;
    for (let i = k; i < m; i++) b[i] -= s * a[i * n + k];
  }
  const x = new Array<number>(n);
  for (let k = n - 1; k >= 0; k--) {
    let s = b[k];
    for (let j = k + 1; j < n; j++) s -= a[k * n + j] * x[j];
    x[k] = s / diagonal[k];
  }
  return x;
}

export function ajustarKulfan(contorno: P2[]): AjusteKulfan {
  const m = contorno.length;
  if (m < 2 * N + 2) throw new ErroAerofolio("Poucos pontos para calcular a polar.");
  // normalização: ataque = ponto mais distante da fuga média, corda 1, fuga em (1; 0)
  const xf = (contorno[0][0] + contorno[m - 1][0]) / 2, yf = (contorno[0][1] + contorno[m - 1][1]) / 2;
  let k = 0, corda = 0;
  contorno.forEach(([x, y], i) => {
    const d = Math.sqrt((x - xf) ** 2 + (y - yf) ** 2);
    if (d > corda) [k, corda] = [i, d];
  });
  if (!(corda > 0) || !Number.isFinite(corda)) throw new ErroAerofolio("Contorno sem corda: não dá para calcular a polar.");
  const [xa, ya] = contorno[k];
  const angulo = -Math.atan2(yf - ya, xf - xa);
  const c = Math.cos(angulo) / corda, s = Math.sin(angulo) / corda;
  const pontos = contorno.map(([x, y]): P2 => [Math.max(0, c * (x - xa) - s * (y - ya)), s * (x - xa) + c * (y - ya)]);
  let ataque = 0;
  pontos.forEach((p, i) => p[0] < pontos[ataque][0] && (ataque = i));

  // colunas: inferior 0–7, superior 8–15, ajuste do ataque, espessura da fuga
  const matriz = (comFuga: boolean) => {
    const n = 2 * N + (comFuga ? 2 : 1);
    const a = new Float64Array(m * n);
    pontos.forEach(([x], i) => {
      const cima = i <= ataque;
      const classe = Math.sqrt(x) * (1 - x);
      for (let j = 0; j < N; j++) a[i * n + (cima ? N : 0) + j] = classe * BINOMIO[j] * x ** j * (1 - x) ** (N - 1 - j);
      a[i * n + 2 * N] = x * Math.max(1 - x, 0) ** (N + 0.5);
      if (comFuga) a[i * n + 2 * N + 1] = cima ? x / 2 : -x / 2;
    });
    return { a, n };
  };
  const resolver = (comFuga: boolean) => {
    const { a, n } = matriz(comFuga);
    const x = minimosQuadrados(a.slice(), Float64Array.from(pontos, (p) => p[1]), m, n);
    if (!x || x.some((v) => !Number.isFinite(v))) throw new ErroAerofolio("A forma deste perfil não permite calcular a polar.");
    const erro = pontos.reduce((e, p, i) => Math.max(e, Math.abs(x.reduce((t, v, j) => t + v * a[i * n + j], 0) - p[1])), 0);
    return { x, erro };
  };
  let r = resolver(true);
  if (r.x[2 * N + 1] < 0) r = resolver(false); // espessura negativa: refaz com fuga fechada
  const { x, erro } = r;
  return {
    kulfan: { inferior: x.slice(0, N), superior: x.slice(N, 2 * N), ataque: x[2 * N], fuga: x[2 * N + 1] ?? 0 },
    giro: (angulo * 180) / Math.PI,
    escala: 1 / corda,
    dx: xa + 0.25 * corda * Math.cos(angulo) - 0.25,
    dy: ya - 0.25 * corda * Math.sin(angulo),
    erro,
  };
}
