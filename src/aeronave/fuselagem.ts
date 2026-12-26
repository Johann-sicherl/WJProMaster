// Fuselagem (docs/funcional/aeronave.md §4.2): contas puras, sem DOM nem kernel. A tabela de seções vira duas
// superfícies, uma por lado, partidas no plano Z = 0; o sólido fica em src/kernel/fuselagem.ts.
//
// Forma da seção: meia seção = uma Bézier cúbica racional só, de cima para baixo, com pesos (e, m, m, e). A razão
// Ω = m/e comanda o canto: 1/3 é a elipse exata, e quanto maior, mais perto do retângulo, sempre sem quina.
// Ao longo de X: meia altura, meia largura, centro e pesos passam por cúbicas que não ultrapassam a tabela (Hermite
// monótona), com X como parâmetro. Entre seções iguais o trecho sai reto, e a seção no X da tabela é exata. A tangente é
// contínua de ponta a ponta; a curvatura pode mudar em cada seção.
//
// Para a carenagem (A6): `const s = superficieFuselagem(f)` e, no sistema local da fuselagem (antes da pose),
// `s.ponto(x, t, lado)` dá o ponto da pele e `meiaLarguraEm(s, x, y)` diz a que |Z| a asa sai na altura y.
// `aplicarPose` e `desfazerPose` levam um ponto para a aeronave e de volta.

import { ErroAerofolio } from "../aerofolios/curva";
import { corpoPadrao, perfilDoCorpo } from "../aerofolios/corpo";
import { avaliarBSpline, contornoAerofolio, motivoMetade, noVao, type BSpline2, type GeoAerofolio, type TrechoAerofolio } from "../esboco/aerofolio";
import type { PerfilEsboco, Vec3 } from "../model";
import type { FeatureFuselagem, Pose, SecaoFuselagem } from "./tipos";

/** Quem olha para o nariz (−X) com Y para cima tem a direita em −Z. */
export type LadoFuselagem = "esquerda" | "direita";

/** Seção num X qualquer. `e` e `m` são os pesos da ponta e do meio da curva. */
export interface SecaoEmX { meiaAltura: number; meiaLargura: number; centroY: number; e: number; m: number }

export interface SuperficieFuselagem {
  x0: number;
  x1: number;
  secaoEm(x: number): SecaoEmX;
  /** t de 0 (em cima) a 1 (embaixo), 0,5 no ponto mais largo; esquerda = +Z */
  ponto(x: number, t: number, lado: LadoFuselagem): Vec3;
}

/** Menor altura ou largura de uma seção aberta, e menor distância entre duas seções (mm). */
export const SECAO_MINIMA = 0.1;
const OMEGA_ELIPSE = 1 / 3, OMEGA_CHEIO = 233;
const mm = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const fechada = (s: SecaoFuselagem) => s.altura === 0 && s.largura === 0;

/** Motivo para recusar a tabela, dizendo a seção (contada do nariz, a partir de 1); null = pode. */
export function erroSecoes(secoes: SecaoFuselagem[]): string | null {
  if (secoes.length < 2) return "A fuselagem precisa de pelo menos duas seções.";
  for (const [i, s] of secoes.entries()) {
    const n = `Seção ${i + 1}`;
    if (![s.x, s.altura, s.largura, s.centroY, s.canto].every(Number.isFinite)) return `${n}: há um campo sem número.`;
    if (s.altura < 0 || s.largura < 0) return `${n}: altura e largura não podem ser negativas.`;
    if (s.canto < 0 || s.canto > 100) return `${n}: o canto vai de 0 (elipse) a 100 (quase retangular).`;
    if (fechada(s)) {
      if (i && i < secoes.length - 1) return `${n}: só a primeira e a última podem fechar em ponto (altura e largura 0).`;
    } else if (s.altura < SECAO_MINIMA || s.largura < SECAO_MINIMA) {
      return `${n}: altura e largura precisam ter pelo menos ${mm(SECAO_MINIMA)} mm. Para fechar em ponto, use 0 nas duas.`;
    }
    if (!i) continue;
    const d = s.x - secoes[i - 1].x;
    if (Math.abs(d) < SECAO_MINIMA) return `As seções ${i} e ${i + 1} estão na mesma posição (X = ${mm(s.x)} mm). Afaste ou exclua uma delas.`;
    if (d < 0) return `${n} fora de ordem: X = ${mm(s.x)} mm vem antes da seção ${i} (X = ${mm(secoes[i - 1].x)} mm). As seções vão do nariz para a cauda.`;
  }
  return secoes.every(fechada) ? "As duas seções fecham em ponto: dê altura e largura a uma delas ou ponha uma seção no meio." : null;
}

/** Inclinações que não deixam a cúbica passar dos valores vizinhos (Fritsch e Butland, pontas por três pontos). */
function inclinacoes(x: number[], y: number[]): number[] {
  const h = x.slice(1).map((v, i) => v - x[i]), d = h.map((v, i) => (y[i + 1] - y[i]) / v);
  if (d.length === 1) return [d[0], d[0]];
  const ponta = (h0: number, h1: number, d0: number, d1: number) => {
    const v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    return v * d0 <= 0 ? 0 : d0 * d1 <= 0 && Math.abs(v) > 3 * Math.abs(d0) ? 3 * d0 : v;
  };
  const n = d.length;
  return x.map((_, i) => {
    if (!i) return ponta(h[0], h[1], d[0], d[1]);
    if (i === n) return ponta(h[n - 1], h[n - 2], d[n - 1], d[n - 2]);
    if (d[i - 1] * d[i] <= 0) return 0;
    const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1];
    return (a + b) / (a / d[i - 1] + b / d[i]);
  });
}

/** Cúbica por trechos: os 4 coeficientes de Bézier de cada vão. */
function vaos(x: number[], y: number[]): number[][] {
  const g = inclinacoes(x, y);
  return x.slice(1).map((b, i) => {
    const h = (b - x[i]) / 3;
    return [y[i], y[i] + h * g[i], y[i + 1] - h * g[i + 1], y[i + 1]];
  });
}

/** Canto no meio de 0 e 100 dá canto 50: os pesos guardam √Ω e 1/√Ω, e a razão entre eles anda por igual. */
const raizOmega = (canto: number) => Math.sqrt(OMEGA_ELIPSE * (OMEGA_CHEIO / OMEGA_ELIPSE) ** (canto / 100));

function curvas(secoes: SecaoFuselagem[]) {
  const xs = secoes.map((s) => s.x);
  // a ponta fechada não tem canto: usa o da vizinha
  const cantos = secoes.map((s, i) => (fechada(s) ? secoes[i ? i - 1 : 1] : s).canto);
  const v = (f: (s: SecaoFuselagem, i: number) => number) => vaos(xs, secoes.map(f));
  return {
    xs, cantoUnico: cantos.every((c) => c === cantos[0]),
    H: v((s) => s.altura / 2), W: v((s) => s.largura / 2), C: v((s) => s.centroY),
    E: v((_, i) => 1 / raizOmega(cantos[i])), M: v((_, i) => raizOmega(cantos[i])),
  };
}

const bezier = (c: number[], t: number) => {
  const s = 1 - t;
  return s * s * s * c[0] + 3 * s * s * t * c[1] + 3 * s * t * t * c[2] + t * t * t * c[3];
};

export function pontoDaSecao(s: SecaoEmX, x: number, t: number, lado: LadoFuselagem): Vec3 {
  const q = t * (1 - t), D = s.e * (1 - 3 * q) + 3 * s.m * q;
  const z = (s.meiaLargura * (s.e + 3 * s.m) * q) / D;
  return [x, s.centroY + (s.meiaAltura * (1 - 2 * t) * (s.e * (1 - q) + 3 * s.m * q)) / D, lado === "esquerda" ? z : -z];
}

function superficie(x0: number, x1: number, secaoEm: (x: number) => SecaoEmX): SuperficieFuselagem {
  return { x0, x1, secaoEm, ponto: (x, t, lado) => pontoDaSecao(secaoEm(x), x, t, lado) };
}

/**
 * Pele da fuselagem no sistema local dela (nariz para −X), a mesma do sólido. null na extrusão, que não tem seções:
 * ali o encontro com a asa precisa sair do sólido. Erro com o motivo quando os campos não servem.
 */
export function superficieFuselagem(f: FeatureFuselagem): SuperficieFuselagem | null {
  if (f.modo === "extrusao") return null;
  if (f.modo === "revolucao") {
    const { curva, comprimento } = meridiano(f), xs = avaliarBSpline(curva, 1).map((p) => p.x);
    return superficie(0, comprimento, (x) => {
      const r = raioEm(curva, xs, x);
      return { meiaAltura: r, meiaLargura: r, centroY: 0, e: 1 / raizOmega(0), m: raizOmega(0) };
    });
  }
  const erro = erroSecoes(f.secoes);
  if (erro) throw new Error(erro);
  const { xs, H, W, C, E, M } = curvas(f.secoes);
  return superficie(xs[0], xs[xs.length - 1], (x) => {
    const i = Math.max(0, Math.min(xs.length - 2, xs.findIndex((v) => v > x) - 1 + (x >= xs[xs.length - 1] ? xs.length : 0)));
    const t = Math.max(0, Math.min(1, (x - xs[i]) / (xs[i + 1] - xs[i])));
    const em = (c: number[][]) => bezier(c[i], t);
    return { meiaAltura: em(H), meiaLargura: em(W), centroY: em(C), e: em(E), m: em(M) };
  });
}

/** |Z| da pele na altura `y` da estação `x`: onde uma asa sai da fuselagem. null = fora do comprimento ou da altura. */
export function meiaLarguraEm(s: SuperficieFuselagem, x: number, y: number): number | null {
  if (x < s.x0 || x > s.x1) return null;
  const c = s.secaoEm(x);
  if (!(Math.abs(y - c.centroY) <= c.meiaAltura)) return null;
  let a = 0, b = 1;
  for (let i = 0; i < 60; i++) {
    const t = (a + b) / 2;
    if (pontoDaSecao(c, x, t, "esquerda")[1] > y) a = t;
    else b = t;
  }
  return pontoDaSecao(c, x, (a + b) / 2, "esquerda")[2];
}

/** Área da seção: as duas metades, ∫ z dy ao longo da curva (Simpson, com os pontos juntos nas pontas). */
export function areaDaSecao(s: SecaoEmX): number {
  const w = s.m / s.e, n = 400;
  let soma = 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n, t = u * u * (3 - 2 * u), q = t * (1 - t), dq = 1 - 2 * t;
    const D = 1 + 3 * (w - 1) * q, N = dq * (1 + (3 * w - 1) * q);
    const dy = ((-2 * (1 + (3 * w - 1) * q) + dq * dq * (3 * w - 1)) * D - N * 3 * (w - 1) * dq) / (D * D);
    soma += (i % n ? (i % 2 ? 4 : 2) : 1) * (((1 + 3 * w) * q) / D) * -dy * 6 * u * (1 - u);
  }
  return (2 * s.meiaAltura * s.meiaLargura * soma) / (3 * n);
}

/** Integral das áreas das seções, sem o kernel (Gauss de 5 pontos, 4 fatias por vão). */
export function volumeDasSecoes(secoes: SecaoFuselagem[]): number {
  const s = superficieFuselagem({ modo: "secoes", secoes } as FeatureFuselagem)!;
  const G = [[0, 128 / 225], ...[-1, 1].flatMap((k) => [[k * 0.5384693101056831, 0.47862867049936647], [k * 0.906179845938664, 0.23692688505618908]])];
  let v = 0;
  for (let i = 1; i < secoes.length; i++) {
    const h = (secoes[i].x - secoes[i - 1].x) / 8;
    for (let k = 0; k < 4; k++) for (const [g, p] of G) v += p * h * areaDaSecao(s.secaoEm(secoes[i - 1].x + h * (2 * k + 1 + g)));
  }
  return v;
}

/** Superfície de um lado para o kernel: polos[i][j], i de cima para baixo, j ao longo de X (parâmetro = X). */
export interface PeleBSpline { polos: Vec3[][]; pesos: number[][]; nosSecao: number[]; grauSecao: number; nos: number[]; grau: number }

const binomio = (n: number, k: number): number => (k ? (binomio(n, k - 1) * (n - k + 1)) / k : 1);
/** Produto de dois polinômios em Bézier. */
const vezes = (a: number[], b: number[]): number[] => {
  const m = a.length - 1, n = b.length - 1;
  return Array.from({ length: m + n + 1 }, (_, k) =>
    a.reduce((s, v, i) => (k - i >= 0 && k - i <= n ? s + binomio(m, i) * binomio(n, k - i) * v * b[k - i] : s), 0) / binomio(m + n, k));
};

/** Os dois lados exatos, em B-spline racional. Canto igual em todas as seções: grau 3 em X; variável: grau 6. */
export function peleDoLado(secoes: SecaoFuselagem[], lado: LadoFuselagem): PeleBSpline {
  const erro = erroSecoes(secoes);
  if (erro) throw new Error(erro);
  const { xs, H, W, C, E, M, cantoUnico } = curvas(secoes);
  const grau = cantoUnico ? 3 : 6, sinal = lado === "esquerda" ? 1 : -1, um = [1, 1, 1, 1];
  /** colunas em X, cada uma com os 4 polos homogêneos (x, y, z, peso) da seção */
  const colunas: number[][][] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const e = cantoUnico ? [E[i][0]] : E[i], m = cantoUnico ? [M[i][0]] : M[i];
    const x = vezes([xs[i], xs[i + 1]], [1, 1, 1]);
    const topo = C[i].map((c, k) => c + H[i][k]), base = C[i].map((c, k) => c - H[i][k]);
    const largo = vezes(W[i], e.map((v, k) => (sinal * (v + 3 * m[k])) / 3));
    const nada = largo.map(() => 0);
    const linhas = ([[e, topo, nada], [m, topo, largo], [m, base, largo], [e, base, nada]] as const).map(([w, y, z]) => [vezes(x, w), vezes(y, w), z, vezes(um, w)]);
    for (let j = 0; j <= grau; j++) {
      // o polo da emenda entre dois vãos sai: a tangente contínua já o determina (nó de multiplicidade grau − 1)
      if ((j === 0 && i > 0) || (j === grau && i < xs.length - 2)) continue;
      colunas.push(linhas.map((l) => l.map((c) => c[j])));
    }
  }
  // 1 na elipse; com canto, quantas vezes o topo é percorrido mais depressa que o resto
  const pressa = Math.sqrt(3 * Math.max(...M.map((v, i) => Math.max(v[0] / E[i][0], v[3] / E[i][3]))));
  const nosSecao = nosDaSecao(pressa), troca = trocaDeParametro(pressa), grauSecao = troca.length - 1;
  const bordas = Array<number>(grauSecao - 1), u = [...bordas.fill(0), ...nosSecao, ...bordas.map(() => 1)];
  // polo nos nós novos = o polinômio polarizado em tantos nós seguidos quanto o grau: a forma não muda
  const polo = (c: number[][], k: number) => {
    let q = c;
    for (const t of u.slice(k, k + grauSecao)) q = q.slice(1).map((b, i) => b.map((v, d) => (1 - t) * q[i][d] + t * v));
    return q[0];
  };
  const trocadas = colunas.map((c) => troca.map((l) => c[0].map((_, d) => l.reduce((soma, v, i) => soma + v * c[i][d], 0))));
  const homog = u.slice(grauSecao - 1).map((_, k) => trocadas.map((c) => polo(c, k)));
  return {
    polos: homog.map((l) => l.map(([x, y, z, w]): Vec3 => [x / w, y / w, z / w])), pesos: homog.map((l) => l.map((q) => q[3])),
    nosSecao, grauSecao, nos: xs, grau,
  };
}

/**
 * Com canto, a cúbica percorre o topo até 700 vezes mais depressa que o lado, e acima de canto ~80 o kernel perde o
 * corte: seção vazia ou sólido errado, sem acusar. Aqui a mesma curva ganha um parâmetro mais uniforme:
 * t = (1 + s)/2, s = (1 + k)σ/(1 + kσ²), simétrico e sem quebra. Devolve cada polo novo como soma dos 4 antigos.
 */
function trocaDeParametro(pressa: number): number[][] {
  if (pressa < 1 + 1e-9) return [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  const k = (pressa - 1) / (pressa + 1), n = [0, (1 - k) / 2, 1 + k], r = [...n].reverse();
  const termos = [vezes(vezes(r, r), r), vezes(vezes(r, r), n).map((v) => 3 * v), vezes(vezes(r, n), n).map((v) => 3 * v), vezes(vezes(n, n), n)];
  return termos[0].map((_, j) => termos.map((t) => t[j]));
}

/** O kernel integra entre nós: com um vão só, volume e massa saem errados com a forma certa (até 44 % com canto). */
function nosDaSecao(pressa: number): number[] {
  const l: number[] = [];
  for (let t = 0.5; t > 0.45 / pressa; t /= 3) l.unshift(t);
  return [0, ...l, ...l.slice(0, -1).reverse().map((t) => 1 - t), 1];
}

/** Revolução: meio perfil do nariz (origem) à cauda (+X), com o diâmetro pedido. `fuga` = raio da cauda (0 = em ponto). */
export function meridiano(f: Pick<FeatureFuselagem, "perfil" | "comprimento" | "diametro">): { curva: BSpline2; comprimento: number; fuga: number } {
  const { perfil, comprimento: L, diametro: d } = f;
  if (!perfil) throw new Error("Fuselagem por revolução: escolha um perfil simétrico.");
  if (motivoMetade(perfil)) throw new ErroAerofolio(`A revolução só vale para perfil simétrico, e "${perfil.nome}" é arqueado. Troque o perfil ou use a fuselagem por seções.`);
  if (!(L! > 0 && Number.isFinite(L))) throw new Error("Fuselagem por revolução: o comprimento precisa ser maior que zero.");
  if (!(d! > 0 && Number.isFinite(d))) throw new Error("Fuselagem por revolução: o diâmetro precisa ser maior que zero.");
  const escalado: PerfilEsboco = perfilDoCorpo({ ...corpoPadrao(perfil), forma: "revolucao", comprimento: L!, travado: false, diametro: d! });
  const g: GeoAerofolio = { id: "", tipo: "aerofolio", ba: "", bf: "", perfil: escalado, metade: true, fugaMinima: 0 };
  const t = contornoAerofolio(g, { x: 0, y: 0 }, { x: L!, y: 0 }, false).find((q) => q.parte === "extradorso")!.trecho as TrechoAerofolio["trecho"] & { tipo: "bspline" };
  return { curva: { polos: t.polos, nos: t.nos }, comprimento: L!, fuga: t.polos[t.polos.length - 1].y };
}

/** Raio do meridiano em X. Newton com a bisseção de reserva: a carenagem chama isto centenas de milhares de vezes. */
function raioEm(c: BSpline2, xs: number[], x: number): number {
  const i = Math.max(0, Math.min(xs.length - 2, xs.findIndex((v) => v >= x) - 1)), tol = 1e-12 * xs[xs.length - 1];
  let a = 0, b = 1, w = Math.max(0, Math.min(1, (x - xs[i]) / (xs[i + 1] - xs[i])));
  for (let k = 0; k < 60; k++) {
    const { p, d } = noVao(c, i, w), f = p.x - x;
    if (Math.abs(f) < tol) break;
    if (f < 0) a = w;
    else b = w;
    const n = w - f / d.x;
    w = n > a && n < b ? n : (a + b) / 2;
  }
  return Math.max(0, noVao(c, i, w).p.y);
}

/** Ponto local → aeronave: gira em X (+Z sobe para +Y) e depois desloca, igual a src/kernel/pose.ts. */
export function aplicarPose(p: Pose, [x, y, z]: Vec3): Vec3 {
  const c = Math.cos((p.giro * Math.PI) / 180), s = Math.sin((p.giro * Math.PI) / 180);
  return [x + p.x, c * y + s * z + p.y, c * z - s * y + p.z];
}

export function desfazerPose(p: Pose, [X, Y, Z]: Vec3): Vec3 {
  const c = Math.cos((p.giro * Math.PI) / 180), s = Math.sin((p.giro * Math.PI) / 180), y = Y - p.y, z = Z - p.z;
  return [X - p.x, c * y - s * z, s * y + c * z];
}

/** Tabelas prontas (decisão 4 do §8): x, altura, largura, centroY, canto. Só preenchem as seções; tudo segue editável. */
const TABELAS = {
  aeromodelo: ["Aeromodelo", [[0, 0, 0, 0, 0], [30, 60, 55, 0, 0], [120, 100, 85, 0, 20], [300, 120, 100, 5, 30], [500, 90, 75, 8, 20], [750, 50, 40, 15, 0], [900, 30, 16, 20, 0]]],
  caixote: ["Caixote de treino", [[0, 70, 70, 0, 80], [80, 90, 80, 0, 100], [350, 110, 80, 0, 100], [900, 40, 30, 20, 80]]],
  planador: ["Planador", [[0, 0, 0, 0, 0], [25, 36, 32, -2, 0], [100, 60, 50, 0, 0], [220, 66, 52, 3, 0], [400, 34, 30, 10, 0], [1000, 16, 14, 14, 0]]],
  boom: ["Boom (tubo de cauda)", [[0, 20, 20, 0, 0], [600, 14, 14, 0, 0]]],
} as const;
export type ModeloFuselagem = keyof typeof TABELAS;
export const MODELOS_FUSELAGEM = (Object.keys(TABELAS) as ModeloFuselagem[]).map((id) => ({ id, nome: TABELAS[id][0] }));
export const secoesDoModelo = (id: ModeloFuselagem): SecaoFuselagem[] =>
  TABELAS[id][1].map(([x, altura, largura, centroY, canto], i) => ({ id: i + 1, x, altura, largura, centroY, canto }));
