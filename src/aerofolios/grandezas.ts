// Aerofólios — grandezas do perfil normalizado (§4.4): espessura e arqueamento medidos na vertical (perpendicular
// à corda), raio do bordo de ataque, abertura do bordo de fuga, área, centroide, simetria e família pelo nome.

import { cosseno, dist, maximoAureo, type ContornoNormalizado, type CurvaSpline, type P2 } from "./curva";

/** Tudo em % da corda, menos a área (÷ corda²) e o centroide (÷ corda). */
export interface Grandezas {
  espessura: number;
  posEspessura: number;
  /** com sinal: negativo = arqueado para baixo; 0 nos simétricos */
  arqueamento: number;
  /** null nos simétricos */
  posArqueamento: number | null;
  raioAtaque: number;
  bordoFuga: number;
  area: number;
  centroide: P2;
  simetrico: boolean;
}

/** Maior distância da linha média à corda (÷ corda) para o perfil valer como simétrico: 0,1 % (decisão do Johann, 29/12/2026; antes 0,05 %). */
export const TOL_SIMETRICO = 1e-3;

/** y na abscissa x, no trecho [sa, sb] da curva: o mais externo se houver mais de um (lado 1 = em cima). */
function alturaEm(c: CurvaSpline, x: number, sa: number, sb: number, lado: 1 | -1): number {
  let melhor = NaN;
  for (let i = 0; i < c.s.length - 1; i++) {
    let u = Math.max(sa, c.s[i]), v = Math.min(sb, c.s[i + 1]);
    if (u >= v) continue;
    const xu = u === c.s[i] ? c.p[i][0] : c.noTrecho(i, u)[0], xv = v === c.s[i + 1] ? c.p[i + 1][0] : c.noTrecho(i, v)[0];
    if ((xu - x) * (xv - x) > 0 || xu === xv) continue;
    // Newton com a bisseção de proteção
    const cresce = xv > xu;
    let t = u + ((v - u) * (x - xu)) / (xv - xu);
    let q = c.noTrecho(i, t);
    for (let k = 0; k < 50 && Math.abs(q[0] - x) > 1e-12 && v - u > 1e-14; k++) {
      if (q[0] < x === cresce) u = t;
      else v = t;
      t -= (q[0] - x) / c.derivada(t, i)[0];
      if (!(t > u && t < v)) t = (u + v) / 2;
      q = c.noTrecho(i, t);
    }
    if (Number.isNaN(melhor) || q[1] * lado > melhor * lado) melhor = q[1];
  }
  return melhor;
}

/** Grade em cosseno de [0,005; 0,995] da corda (junto das pontas as superfícies são íngremes ou acabam). */
const GRADE = Array.from({ length: 81 }, (_, i) => 0.005 + 0.99 * cosseno(i, 81));

/** Máximo de f na corda: parte da grade já medida e refina. Devolve [x, f(x)]. */
function maximoNaCorda(medidos: number[], f: (x: number) => number): [number, number] {
  const k = medidos.reduce((m, v, i) => (v > medidos[m] || Number.isNaN(medidos[m]) ? i : m), 0);
  const xm = maximoAureo(f, GRADE[Math.max(0, k - 1)], GRADE[Math.min(GRADE.length - 1, k + 1)], 1e-6);
  const v = f(xm);
  return v >= medidos[k] ? [xm, v] : [GRADE[k], medidos[k]];
}

/** Resolve o sistema 3×3 simétrico das normais (Cramer). */
function resolver3(m: number[][], r: number[]): number[] {
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  return [0, 1, 2].map((k) => det(m.map((l, i) => l.map((v, j) => (j === k ? r[i] : v)))) / d);
}

/**
 * Raio do nariz: ajuste da meia espessura h = a·√x + b·x + c·x² junto ao bordo de ataque (r = a²/2). O ajuste
 * amortece o arredondamento das coordenadas publicadas, que estragaria a curvatura num ponto só.
 */
function raioDoAtaque(meia: (x: number) => number): number {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
  for (let i = 0; i < 30; i++) {
    const u = 0.02 + (0.2 * i) / 29;
    const h = meia(u * u);
    if (Number.isNaN(h)) continue;
    const b = [u, u * u, u ** 4];
    for (let j = 0; j < 3; j++) {
      r[j] += b[j] * h;
      for (let k = 0; k < 3; k++) m[j][k] += b[j] * b[k];
    }
  }
  const a = resolver3(m, r)[0];
  return a > 0 ? (a * a) / 2 : 0;
}

const GAUSS: [number, number][] = [
  [0, 128 / 225],
  ...[(1 / 3) * Math.sqrt(5 - 2 * Math.sqrt(10 / 7)), (1 / 3) * Math.sqrt(5 + 2 * Math.sqrt(10 / 7))].flatMap((x, i): [number, number][] => {
    const w = (322 + (i ? -13 : 13) * Math.sqrt(70)) / 900;
    return [[x, w], [-x, w]];
  }),
];

/** Área e centroide por Green sobre a própria spline (exato por trecho) e a reta do bordo de fuga. */
function areaECentroide(c: CurvaSpline): { area: number; centroide: P2 } {
  let a = 0, mx = 0, my = 0;
  const somar = ([x, y]: P2, [dx, dy]: P2, w: number) => {
    const q = x * dy - y * dx;
    a += (w * q) / 2;
    mx += (w * x * q) / 3;
    my += (w * y * q) / 3;
  };
  for (let i = 1; i < c.s.length; i++) {
    const h = (c.s[i] - c.s[i - 1]) / 2, m = (c.s[i] + c.s[i - 1]) / 2;
    for (const [g, w] of GAUSS) somar(c.ponto(m + h * g), c.derivada(m + h * g), w * h);
  }
  const p = c.p[c.p.length - 1], q = c.p[0];
  const d: P2 = [q[0] - p[0], q[1] - p[1]];
  for (const [g, w] of GAUSS) somar([p[0] + (d[0] * (1 + g)) / 2, p[1] + (d[1] * (1 + g)) / 2], d, w / 2);
  return { area: a, centroide: [mx / a, my / a] };
}

export function calcularGrandezas({ curva }: ContornoNormalizado): Grandezas {
  // as superfícies são separadas no ponto mais à esquerda: nos arqueados o extradorso passa um pouco de x = 0
  const sNariz = curva.maximo((p) => -p[0]);
  const xNariz = curva.ponto(sNariz)[0];
  const cima = (x: number) => alturaEm(curva, x, 0, sNariz, 1);
  const baixo = (x: number) => alturaEm(curva, x, sNariz, curva.fim, -1);
  const media = (x: number) => (cima(x) + baixo(x)) / 2;
  const grade = GRADE.map((x) => [cima(x), baixo(x)]);
  const [posE, espessura] = maximoNaCorda(grade.map(([c, b]) => c - b), (x) => cima(x) - baixo(x));
  const [posA, arq] = maximoNaCorda(grade.map(([c, b]) => Math.abs(c + b) / 2), (x) => Math.abs(media(x)));
  const simetrico = arq <= TOL_SIMETRICO;
  const { area, centroide } = areaECentroide(curva);
  return {
    espessura: 100 * espessura,
    posEspessura: 100 * posE,
    arqueamento: simetrico ? 0 : 100 * media(posA),
    posArqueamento: simetrico ? null : 100 * posA,
    raioAtaque: 100 * raioDoAtaque((x) => (cima(xNariz + x) - baixo(xNariz + x)) / 2),
    bordoFuga: 100 * dist(curva.p[0], curva.p[curva.p.length - 1]),
    area,
    centroide: simetrico ? [centroide[0], 0] : centroide,
    simetrico,
  };
}

export const FAMILIAS = ["NACA 4", "NACA 5", "NACA 6", "Eppler", "Selig", "Clark", "Göttingen", "Wortmann", "outros"] as const;
export type Familia = (typeof FAMILIAS)[number];

const FIM = "(?![\\w.-])";
const PADROES: [Familia, RegExp][] = [
  ["NACA 4", new RegExp(`^naca[\\s_-]*(00|[1-9][1-9])\\d\\d${FIM}`)],
  // 1º dígito até 5: "63012" sem hífen costuma ser a série 6 (63-012), então fica em "outros"
  ["NACA 5", new RegExp(`^naca[\\s_-]*[1-5]([1-5]0|[2-5]1)\\d\\d${FIM}`)],
  ["NACA 6", /^naca[\s_-]*6[3-7](a\d{3}|[\s_]*(\(?\d\)?|,\s*\d)?\s*-\s*\d{3})(?!\d)/],
  ["Eppler", /^(eppler[\s_-]*e?[\s_-]*\d{2,4}|e[\s_-]?\d{2,4})(?![\d-])/],
  // "S" com 3 dígitos fica de fora: há famílias diferentes com a mesma letra (ex.: S809)
  ["Selig", /^(selig\b|s[\s_-]?\d{4}(?![\d-])|sd[\s_-]?\d{4}(?![\d-])|sg[\s_-]?\d{4}(?![\d-]))/],
  ["Clark", /^clark[\s_-]*(y[a-z]{0,2}|[a-z])(?![a-z])/],
  ["Göttingen", /^(goe|g[öo]e?ttingen)[\s_-]*\d{2,4}/],
  ["Wortmann", /^(wortmann\b|fx[\s_-]*\w{2,3}-)/],
];

/** Família só quando o nome é inequívoco; nome de perfil modificado não herda a família. */
export function familiaPeloNome(nome: string): Familia {
  const n = nome.trim().toLowerCase();
  if (/\bmod(ified|ificado|\.)?(?![a-z])/.test(n)) return "outros";
  return PADROES.find(([, r]) => r.test(n))?.[0] ?? "outros";
}
