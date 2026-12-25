// Aerofólios — geometria pura do contorno (sem DOM nem kernel): spline cúbica parametrizada pelo
// comprimento (corda acumulada), autocruzamento, normalização (bordo de ataque em (0; 0), bordo de fuga
// médio em (1; 0)) e reamostragem em cosseno. Testado em scripts/teste-aerofolios.ts.
// Convenção do contorno: anti-horário, começando no bordo de fuga → extradorso → bordo de ataque →
// intradorso → bordo de fuga. Comportamento: docs/funcional/aerofolios.md §4.

export type P2 = [number, number];

/** Recusa com motivo para mostrar ao usuário (diferente de defeito do programa). */
export class ErroAerofolio extends Error {}

/** Estações por lado, do bordo de ataque (inclusive) ao bordo de fuga (inclusive). */
export const ESTACOES = 61;

export const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Fração 0 → 1 em cosseno (passo menor nas duas pontas). */
export const cosseno = (i: number, n: number) => (1 - Math.cos((Math.PI * i) / (n - 1))) / 2;

/** Área com sinal do polígono (fechado pela reta do último ao primeiro ponto); positiva = anti-horário. */
export function areaComSinal(p: P2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

/** Primeiro ponto em que o polígono fechado se cruza (só cruzamento de verdade; encostar não conta). */
export function cruzamento(p: P2[]): P2 | null {
  const n = p.length;
  const lado = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n - 1; i++) {
    const a = p[i], b = p[i + 1];
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
    for (let j = i + 2; j < n; j++) {
      const c = p[j], d = p[(j + 1) % n];
      if (Math.max(c[0], d[0]) < x0 || Math.min(c[0], d[0]) > x1) continue;
      const s1 = lado(a, b, c), s2 = lado(a, b, d);
      if (s1 * s2 >= 0) continue;
      const s3 = lado(c, d, a), s4 = lado(c, d, b);
      if (s3 * s4 >= 0) continue;
      const t = s3 / (s3 - s4);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
  }
  return null;
}

/** Trecho reto: muito mais longo que o vizinho (fundo reto dado só pelas duas pontas). */
const RETO = { minimo: 0.2, razao: 5 };

/**
 * Spline cúbica (C²) pelos pontos, com o parâmetro s = comprimento acumulado das cordas. Trecho longo colado em
 * trecho curto é reta de propósito (perfil de fundo reto com só dois pontos embaixo): a spline para nele e
 * recomeça depois, senão a curva do nariz embarrigaria o fundo.
 */
export class CurvaSpline {
  readonly s: number[] = [0];
  /** segundas derivadas no início e no fim de cada trecho (x e y) */
  private readonly m: [Float64Array, Float64Array][];

  constructor(readonly p: P2[]) {
    const { s } = this;
    for (let i = 1; i < p.length; i++) s.push(s[i - 1] + dist(p[i - 1], p[i]));
    const n = p.length - 1;
    const h = (i: number) => (i < 0 || i >= n ? Infinity : s[i + 1] - s[i]);
    // comprimento total ≈ 2 cordas
    const reto = (i: number) => h(i) > (RETO.minimo * s[n]) / 2 && h(i) > RETO.razao * Math.min(h(i - 1), h(i + 1));
    this.m = ([0, 1] as const).map((k) => {
      const ini = new Float64Array(n), fim = new Float64Array(n);
      for (let a = 0; a < n; a++) {
        if (reto(a)) continue;
        let b = a;
        while (b < n && !reto(b)) b++;
        const m = this.segundas(k, a, b);
        for (let i = a; i < b; i++) [ini[i], fim[i]] = [m[i - a], m[i - a + 1]];
        a = b;
      }
      return [ini, fim];
    });
  }

  get fim() {
    return this.s[this.s.length - 1];
  }

  /** Segundas derivadas nos nós a…b; nas pontas, curvatura constante no 1º e no último trecho. */
  private segundas(k: 0 | 1, a: number, b: number): number[] {
    const s = this.s.slice(a, b + 1), p = this.p.slice(a, b + 1);
    const n = p.length;
    const m = new Array<number>(n).fill(0);
    if (n < 3) return m;
    const c = new Array<number>(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = s[i] - s[i - 1], h1 = s[i + 1] - s[i];
      const r = 6 * ((p[i + 1][k] - p[i][k]) / h1 - (p[i][k] - p[i - 1][k]) / h0);
      let diag = 2 * (h0 + h1);
      if (i === 1) diag += h0;
      if (i === n - 2) diag += h1;
      const inf = i === 1 ? 0 : h0;
      const w = diag - inf * c[i - 1];
      c[i] = i === n - 2 ? 0 : h1 / w;
      m[i] = (r - inf * m[i - 1]) / w;
    }
    for (let i = n - 3; i >= 1; i--) m[i] -= c[i] * m[i + 1];
    m[0] = m[1];
    m[n - 1] = m[n - 2];
    return m;
  }

  /** Índice do trecho [s_i, s_i+1] que contém t. */
  private trecho(t: number): number {
    let a = 0, b = this.s.length - 1;
    while (b - a > 1) {
      const k = (a + b) >> 1;
      if (this.s[k] <= t) a = k;
      else b = k;
    }
    return a;
  }

  ponto(t: number): P2 {
    return this.noTrecho(this.trecho(t), t);
  }

  /** Ponto do trecho i no parâmetro t (sem procurar o trecho). */
  noTrecho(i: number, t: number): P2 {
    const h = this.s[i + 1] - this.s[i];
    const b = (t - this.s[i]) / h, a = 1 - b;
    const ca = ((a * a * a - a) * h * h) / 6, cb = ((b * b * b - b) * h * h) / 6;
    const v = (k: 0 | 1) => a * this.p[i][k] + b * this.p[i + 1][k] + ca * this.m[k][0][i] + cb * this.m[k][1][i];
    return [v(0), v(1)];
  }

  derivada(t: number, i = this.trecho(t)): P2 {
    const h = this.s[i + 1] - this.s[i];
    const b = (t - this.s[i]) / h, a = 1 - b;
    const v = (k: 0 | 1) => (this.p[i + 1][k] - this.p[i][k]) / h + (h / 6) * ((1 - 3 * a * a) * this.m[k][0][i] + (3 * b * b - 1) * this.m[k][1][i]);
    return [v(0), v(1)];
  }

  /** Parâmetro que maximiza f(ponto): busca nos nós e meios de trecho, refinada por seção áurea. */
  maximo(f: (p: P2) => number): number {
    const { s } = this;
    let melhor = -Infinity, k = 0;
    for (let i = 0; i < 2 * s.length - 1; i++) {
      const v = f(this.ponto(this.meio(i)));
      if (v > melhor) [melhor, k] = [v, i];
    }
    return maximoAureo((t) => f(this.ponto(t)), this.meio(Math.max(0, k - 1)), this.meio(Math.min(2 * s.length - 2, k + 1)));
  }

  /** Nós (i par) e meios de trecho (i ímpar). */
  private meio(i: number): number {
    const j = i >> 1;
    return i % 2 ? (this.s[j] + this.s[j + 1]) / 2 : this.s[j];
  }
}

/** Abscissa do máximo de f em [a, b] (seção áurea). */
export function maximoAureo(f: (t: number) => number, a: number, b: number, tol = 1e-9): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  let fc = f(c), fd = f(d);
  for (let i = 0; i < 60 && b - a > tol; i++) {
    if (fc >= fd) {
      [b, d, fd] = [d, c, fc];
      c = b - g * (b - a);
      fc = f(c);
    } else {
      [a, c, fc] = [c, d, fd];
      d = a + g * (b - a);
      fd = f(d);
    }
  }
  return (a + b) / 2;
}

/** normalizado = Rot(−angulo) · (p' − origem) / escala, em que p' = p com x trocado de sinal se `espelhado`. */
export interface TransformacaoPerfil {
  origem: P2;
  escala: number;
  /** ângulo da corda no arquivo (graus) */
  angulo: number;
  espelhado: boolean;
}

export function aplicarTransformacao(p: P2, t: TransformacaoPerfil): P2 {
  const a = (-t.angulo * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const x = ((t.espelhado ? -p[0] : p[0]) - t.origem[0]) / t.escala, y = (p[1] - t.origem[1]) / t.escala;
  return [x * c - y * s, x * s + y * c];
}

export interface ContornoNormalizado {
  curva: CurvaSpline;
  /** parâmetro do bordo de ataque na curva */
  sAtaque: number;
  transformacao: Omit<TransformacaoPerfil, "espelhado">;
}

/**
 * Bordo de ataque: respeita a corda PUBLICADA no arquivo quando ela é reconhecível (ponto na origem, ou ponto
 * do nariz na mesma altura do bordo de fuga médio); senão, o ponto da curva mais distante do bordo de fuga.
 * O mais distante, usado sempre, giraria a corda dos perfis arqueados: o NACA 2412 passaria a 1,9 % de arqueamento.
 */
function acharAtaque(curva: CurvaSpline, fuga: P2, corda: number): { s: number; ponto: P2 } {
  const { p, s } = curva;
  const xMin = Math.min(...p.map((q) => q[0]));
  const candidato = (erro: (q: P2) => number, tol: number, folgaX: number) => {
    let k = -1, menor = tol * corda;
    for (let i = 1; i < p.length - 1; i++) {
      if (p[i][0] > xMin + folgaX * corda) continue;
      const e = erro(p[i]);
      if (e <= menor) [menor, k] = [e, i];
    }
    return k;
  };
  let k = candidato((q) => Math.hypot(q[0], q[1]), 1e-4, 0.01);
  if (k < 0) k = candidato((q) => Math.abs(q[1] - fuga[1]), 1.5e-4, 0.005);
  if (k > 0) return { s: s[k], ponto: p[k] };
  const t = curva.maximo((q) => dist(q, fuga));
  return { s: t, ponto: curva.ponto(t) };
}

/** Leva o contorno (na convenção do módulo) a bordo de ataque (0; 0) e bordo de fuga médio (1; 0). */
export function normalizar(contorno: P2[]): ContornoNormalizado {
  const a = contorno[0], b = contorno[contorno.length - 1];
  const fuga: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const bruta = new CurvaSpline(contorno);
  const ataque = acharAtaque(bruta, fuga, Math.max(...contorno.map((q) => dist(q, fuga))));
  const escala = dist(ataque.ponto, fuga);
  const transformacao = {
    origem: ataque.ponto,
    escala,
    angulo: (Math.atan2(fuga[1] - ataque.ponto[1], fuga[0] - ataque.ponto[0]) * 180) / Math.PI,
  };
  const curva = new CurvaSpline(contorno.map((q) => aplicarTransformacao(q, { ...transformacao, espelhado: false })));
  // a corda acumulada só muda de escala: o parâmetro do bordo de ataque acompanha
  return { curva, sAtaque: ataque.s / escala, transformacao };
}

const arred = (v: number) => Math.round(v * 1e9) / 1e9 + 0;

/** Os dois lados do bordo de ataque à fuga, em cosseno do comprimento; 9 casas (guarda e reabre idêntico). */
export function reamostrar({ curva, sAtaque }: ContornoNormalizado, n = ESTACOES): { extradorso: P2[]; intradorso: P2[] } {
  const lado = (sFuga: number): P2[] =>
    Array.from({ length: n }, (_, i) => {
      if (i === 0) return [0, 0];
      const [x, y] = curva.ponto(sAtaque + (sFuga - sAtaque) * cosseno(i, n));
      return [arred(x), arred(y)];
    });
  return { extradorso: lado(0), intradorso: lado(curva.fim) };
}
