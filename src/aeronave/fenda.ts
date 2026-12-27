// Superfícies com fenda (flap com fenda, Fowler, slot e slat): fronteira, encaixe no perfil e movimento, em 2D, no
// plano perpendicular à articulação. Puro: sem DOM nem kernel. Usado por src/aeronave/superficies.ts.
//
// Uma fronteira só separa a asa em duas partes: arco do nariz (centro na origem, raio `r`), teto reto por baixo do lábio
// (direção `u`, distância `r`) e degrau que sai pelo extradorso (a `c` da origem, 45° com o teto).
// - flap com fenda e Fowler: a móvel é o lado de dentro, e o lábio é da asa;
// - slat: a móvel é o lado de fora (a frente), e o lábio é dela; slot: a mesma fresta, sem parte móvel.
// Girando em torno de um polo do qual a distância só cresce ao longo da fronteira, a fresta só abre: é a condição que
// `limitesDoPolo` dá. O Fowler avança assim nos primeiros graus e depois gira no centro do nariz, que não muda a fresta
// entre o nariz e o lábio.

import type { P2 } from "../aerofolios/curva";

export interface Fronteira {
  /** raio do nariz */
  r: number;
  /** canto do teto com o degrau, ao longo de `u` */
  c: number;
  /** ° que o teto desce para trás */
  desce: number;
}

const RAD = Math.PI / 180;
/** ° do degrau com o teto */
const DEGRAU = 45 * RAD;
/** onde o arco começa: abaixo do intradorso em todo perfil aceito */
const ENTRADA = 240;
const LADOS = 90;

const em = (f: number, r: number): P2 => [r * Math.cos(f), r * Math.sin(f)];
const mais = (a: P2, b: P2, k: number): P2 => [a[0] + k * b[0], a[1] + k * b[1]];
const pe = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];

function base(f: Pick<Fronteira, "desce">) {
  const s = f.desce * RAD, u: P2 = [Math.cos(s), -Math.sin(s)], n: P2 = [Math.sin(s), Math.cos(s)];
  const w = mais([u[0] * Math.cos(DEGRAU), u[1] * Math.cos(DEGRAU)], n, Math.sin(DEGRAU));
  return { u, n, w, m: [-w[1], w[0]] as P2, topo: Math.PI / 2 - s };
}
/** Distância da origem à reta do degrau (para a frente e para cima = positivo). */
const afastDegrau = (f: Fronteira) => f.r * Math.cos(DEGRAU) - f.c * Math.sin(DEGRAU);

/** Fronteira paralela, `gr` para fora no arco e no teto e `gd` no degrau. */
export function paralela(f: Fronteira, gr: number, gd: number): Fronteira {
  const r = f.r + gr;
  return { ...f, r, c: (r * Math.cos(DEGRAU) - afastDegrau(f) - gd) / Math.sin(DEGRAU) };
}
/** Inclinação do degrau ao longo do eixo, para a folga dele ser a perpendicular. */
export const inclinacaoDegrau = (a: Fronteira, b: Fronteira, t: number) => (afastDegrau(b) - afastDegrau(a)) / t;

export type PapelFenda = "arco" | "arcoFora" | "teto" | "tetoFora" | "degrau" | "degrauFora" | "ar";
export interface ContornoFenda {
  pontos: P2[];
  /** cada um: papel do trecho que sai do ponto `i`; um arco usa os pontos i, i + 1 e i + 2 */
  trechos: { i: number; papel: PapelFenda }[];
}

/** Início, meio e fim do arco, canto, saída acima do extradorso e saída abaixo do intradorso. */
function linha(f: Fronteira, alto: number) {
  const { u, n, w, topo } = base(f), e = ENTRADA * RAD;
  const a0 = em(e, f.r), canto = mais([f.r * n[0], f.r * n[1]], u, f.c), tras: P2 = [-Math.sin(e), Math.cos(e)];
  return { a0, meio: em((e + topo) / 2, f.r), a1: em(topo, f.r), canto, sai: mais(canto, w, (alto - canto[1]) / w[1]), entra: mais(a0, tras, (-alto - a0[1]) / tras[1]) };
}

/** Lado de dentro da fronteira, pelo menos até `atras` para trás: com lábio comprido, o degrau pode sair do perfil depois dele. */
export function contornoDentro(f: Fronteira, alto: number, atras: number): ContornoFenda {
  const l = linha(f, alto), fim = Math.max(atras, l.sai[0] + 5);
  return {
    pontos: [l.a0, l.meio, l.a1, l.canto, l.sai, [fim, alto], [fim, -alto], l.entra],
    trechos: [{ i: 0, papel: "arco" }, { i: 2, papel: "teto" }, { i: 3, papel: "degrau" }, ...[4, 5, 6, 7].map((i) => ({ i, papel: "ar" as const }))],
  };
}
/** Lado de fora, até `frente` para a frente. */
export function contornoFora(f: Fronteira, alto: number, frente: number): ContornoFenda {
  const l = linha(f, alto);
  return {
    pontos: [l.a1, l.meio, l.a0, l.entra, [-frente, -alto], [-frente, alto], l.sai, l.canto],
    trechos: [{ i: 0, papel: "arco" }, ...[2, 3, 4, 5].map((i) => ({ i, papel: "ar" as const })), { i: 6, papel: "degrau" }, { i: 7, papel: "teto" }],
  };
}
/** Só a fresta entre as duas fronteiras. */
export function contornoFresta(d: Fronteira, f: Fronteira, alto: number): ContornoFenda {
  const a = linha(d, alto), b = linha(f, alto);
  return {
    pontos: [a.a1, a.meio, a.a0, a.entra, b.entra, b.a0, b.meio, b.a1, b.canto, b.sai, a.sai, a.canto],
    trechos: [{ i: 0, papel: "arco" }, ...[2, 3, 4].map((i) => ({ i, papel: "ar" as const })), { i: 5, papel: "arcoFora" }, { i: 7, papel: "tetoFora" }, { i: 8, papel: "degrauFora" }, { i: 9, papel: "ar" }, { i: 10, papel: "degrau" }, { i: 11, papel: "teto" }],
  };
}

type Aparar = (p: P2[], nx: number, ny: number, d: number) => P2[];
/** Área do perfil do lado de dentro: a parte sob o teto (convexa) mais a de trás do degrau. */
export function areaDentroDe(perfil: P2[], f: Fronteira, aparar: Aparar, area: (p: P2[]) => number): number {
  const { n, m, topo } = base(f), v = (ENTRADA * RAD - topo) / LADOS;
  // polígono de mesma área que o arco
  const apotema = f.r * Math.cos(v / 2) * Math.sqrt(v / Math.sin(v));
  let sob = aparar(perfil, n[0], n[1], f.r);
  for (let k = 0; k < LADOS && sob.length; k++) sob = aparar(sob, ...em(topo + (k + 0.5) * v, 1), apotema);
  const tras = aparar(aparar(perfil, -n[0], -n[1], -f.r), m[0], m[1], afastDegrau(f));
  return Math.abs(area(sob)) + Math.abs(area(tras));
}

/** Altura da polilinha (x crescente perto de `x`), procurada de trás para a frente. */
export type Altura = (l: P2[], x: number) => number;

/** Fronteira dentro do perfil: do intradorso (`inicio`, ° do arco) ao extradorso, e a pele de cima que segue atrás. */
export function noPerfil(ext: P2[], f: Fronteira, inicio: number, altura: Altura): { corte: P2[]; pele: P2[] } {
  const { w, topo } = base(f), N = 24, corte: P2[] = [];
  for (let k = 0; k <= N; k++) corte.push(em(inicio * RAD + ((topo - inicio * RAD) * k) / N, f.r));
  const canto = linha(f, 0).canto;
  corte.push(canto);
  let a = 0, b = 4 * f.r;
  for (let k = 0; k < 30; k++) {
    const q = mais(canto, w, (a + b) / 2);
    if (q[1] < altura(ext, q[0])) a = (a + b) / 2;
    else b = (a + b) / 2;
  }
  const sai = mais(canto, w, a);
  corte.push(sai);
  return { corte, pele: [sai, ...ext.filter((p) => p[0] > sai[0])] };
}

/** Teto possível no perfil: raio que deixa `sobra` até o extradorso, de 0 a `c` ao longo do teto. */
export function raioQueCabe(ext: P2[], desce: number, c: number, sobra: number, altura: Altura): number {
  const { u, n } = base({ desce }), fim = c * u[0];
  return Math.min(...[[0, altura(ext, 0)], [fim, altura(ext, fim)], ...ext.filter((p) => p[0] > 0 && p[0] < fim)].map((p) => pe(p as P2, n))) - sobra;
}

// ---------- movimento ----------

/** Do recuado ao estendido: até `ate` ° gira em torno de `polo`; daí em diante, no centro do nariz já deslocado. */
export interface Movimento {
  polo: P2;
  ate: number;
}
const girar = ([x, y]: P2, f: number): P2 => [x * Math.cos(f) - y * Math.sin(f), x * Math.sin(f) + y * Math.cos(f)];
/** Deslocamento do centro do nariz a `g` ° (`sinal` = sentido do giro no plano). */
export function deslocamento(m: Movimento, g: number, sinal: number): P2 {
  const q = girar(m.polo, sinal * RAD * Math.max(0, Math.min(g, m.ate)));
  return [m.polo[0] - q[0], m.polo[1] - q[1]];
}
export function mover2D(p: P2, m: Movimento | undefined, g: number, sinal: number): P2 {
  const q = girar(p, sinal * RAD * g), d = m ? deslocamento(m, g, sinal) : [0, 0];
  return [q[0] + d[0], q[1] + d[1]];
}

/**
 * Movimento que leva o centro do nariz `avanco` para fora (flap: para trás; slat: para a frente) e `descida` para baixo
 * ao fim dos primeiros `ate` °. `polar` = direção do polo, em °.
 */
export function movimentoAte(avanco: number, descida: number, ate: number, frente: boolean): Movimento & { polar: number } {
  const k = frente ? 1 : -1, polar = 270 + k * (Math.atan2(descida, avanco) / RAD - ate / 2);
  return { polo: em(polar * RAD, Math.hypot(avanco, descida) / (2 * Math.sin((ate * RAD) / 2))), ate, polar };
}
/** Razão descida ÷ avanço com o polo na direção `polar`. */
export const razaoDoPolo = (polar: number, ate: number, frente: boolean) => Math.tan(((frente ? 1 : -1) * (polar - 270) + ate / 2) * RAD);
/** Direções do polo em que a fresta só abre: do começo do arco no intradorso à perpendicular do teto. */
export const limitesDoPolo = (inicio: number, desce: number): [number, number] => [inicio, 270 - desce];

const aoSegmento = (q: P2, a: P2, b: P2) => {
  const ab: P2 = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1]) / (pe(ab, ab) || 1)));
  return Math.hypot(q[0] - a[0] - t * ab[0], q[1] - a[1] - t * ab[1]);
};
/** Menor distância entre duas polilinhas que não se cruzam. */
export function entreLinhas(a: P2[], b: P2[]): number {
  let d = Infinity;
  for (const [p, q] of [[a, b], [b, a]]) for (const x of p) for (let i = 1; i < q.length; i++) d = Math.min(d, aoSegmento(x, q[i - 1], q[i]));
  return d;
}
