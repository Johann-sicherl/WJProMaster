// Mecanismo espacial de 4 barras: braço do servo e horn giram em eixos quaisquer, ligados por uma haste de comprimento
// fixo com articulação livre nas pontas (RSSR). Solução fechada, em mm e graus. Conta pura.
//
// Ponto do círculo: P(g) = c + cos g · p + sen g · q. Com A no braço e B no horn, |A − B| = L vira
// U cos g + V sen g = K, que tem duas respostas: φ ± arccos(K / hip). O sinal é o jeito de montar e só troca num ponto morto.

import type { V3 } from "../tipos";
import { cruz, girarEm, mais, norma, ponto, unitario } from "./pele";

/** Círculo de um furo em torno do eixo. `p` = raio em g = 0; `q` = p um quarto de volta adiante. */
export interface Circulo { c: V3; p: V3; q: V3; r: number }
export function circuloDe(furo: V3, noEixo: V3, eixo: V3): Circulo {
  const d = mais(furo, noEixo, -1), k = ponto(d, eixo), p = mais(d, eixo, -k);
  return { c: mais(noEixo, eixo, k), p, q: cruz(eixo, p), r: norma(p) };
}
const RAD = Math.PI / 180;
export const noCirculo = (k: Circulo, g: number): V3 => mais(mais(k.c, k.p, Math.cos(g * RAD)), k.q, Math.sin(g * RAD));
/** Derivada do ponto por radiano. */
const velocidade = (k: Circulo, g: number): V3 => mais(mais([0, 0, 0], k.q, Math.cos(g * RAD)), k.p, -Math.sin(g * RAD));

/** ° do círculo em que o ponto fica a `L` de `x`, no jeito de montar `ramo`; null = a haste não alcança (travado). */
function fechar(k: Circulo, x: V3, L: number, ramo: 1 | -1): number | null {
  const d = mais(x, k.c, -1), U = ponto(d, k.p), V = ponto(d, k.q), h = Math.hypot(U, V), K = (ponto(d, d) + k.r * k.r - L * L) / 2;
  if (!(h > 1e-12) || Math.abs(K) > h) return null;
  const g = (Math.atan2(V, U) + ramo * Math.acos(K / h)) / RAD;
  return ((((g + 180) % 360) + 360) % 360) - 180;
}

/** `servo` em ° do servo; `movel` em ° da superfície (positivo = fuga para baixo). */
export interface Mecanismo { servo: Circulo; movel: Circulo; haste: number; ramoMovel: 1 | -1; ramoServo: 1 | -1 }

/** O jeito de montar que passa pela posição dada: `ramo` = sinal da derivada da distância. */
const ramoEm = (k: Circulo, g: number, x: V3): 1 | -1 => (ponto(mais(noCirculo(k, g), x, -1), velocidade(k, g)) >= 0 ? 1 : -1);

/** Monta com o servo em 0. Sem comprimento, a haste sai do tamanho que deixa a móvel em 0. */
export function mecanismo(servo: Circulo, movel: Circulo, comprimento?: number): Mecanismo | null {
  const A = noCirculo(servo, 0), haste = comprimento ?? norma(mais(noCirculo(movel, 0), A, -1));
  const ramoMovel = ramoEm(movel, 0, A), g = fechar(movel, A, haste, ramoMovel);
  return g === null ? null : { servo, movel, haste, ramoMovel, ramoServo: ramoEm(servo, 0, noCirculo(movel, g)) };
}
/** Deflexão da móvel com o servo em `g`; null = travado. */
export const movelEm = (m: Mecanismo, g: number): number | null => fechar(m.movel, noCirculo(m.servo, g), m.haste, m.ramoMovel);
/** Ângulo do servo que dá a deflexão, sem passar por ponto morto; null = não alcança. */
export const servoEm = (m: Mecanismo, d: number): number | null => fechar(m.servo, noCirculo(m.movel, d), m.haste, m.ramoServo);

export interface Posicao {
  servo: number;
  movel: number;
  /** ° de móvel por ° de servo */
  ganho: number;
  /** torque na dobradiça ÷ torque do servo, sem atrito = 1 ÷ |ganho| */
  razao: number;
  /** ° entre a haste e o plano que não gira o horn (90 = toda a força gira; 0 = ponto morto) */
  transmissao: number;
  /** o mesmo no braço */
  transmissaoBraco: number;
  /** N na haste por N·m do servo */
  forca: number;
}
export function posicaoEm(m: Mecanismo, servo: number): Posicao | null {
  const movel = movelEm(m, servo);
  if (movel === null) return null;
  const d = unitario(mais(noCirculo(m.movel, movel), noCirculo(m.servo, servo), -1)), a = ponto(d, velocidade(m.servo, servo)), b = ponto(d, velocidade(m.movel, movel));
  const seno = (v: number, r: number) => Math.asin(Math.min(1, Math.abs(v) / r)) / RAD;
  return { servo, movel, ganho: a / b, razao: Math.abs(b / a), transmissao: seno(b, m.movel.r), transmissaoBraco: seno(a, m.servo.r), forca: 1000 / Math.abs(a) };
}

export interface Cinematica {
  /** a cada 1° do curso que não trava */
  curva: Posicao[];
  /** com o servo em 0 */
  parado: Posicao;
  /** ° do servo em que o mecanismo anda sem travar, dentro do curso */
  livre: [number, number];
  /** ° do servo em que trava (a haste não alcança mais), se dentro do curso */
  trava: { menos: number | null; mais: number | null };
  /** ° do servo em que o braço se alinha com a haste: dali em diante a móvel volta */
  pontoMorto: number[];
  /** o que a móvel alcança: [sobe ≤ 0, desce ≥ 0], até o fim do curso, o travamento ou o ponto morto */
  alcance: [number, number];
  /** ° do servo para cada deflexão pedida; null = não alcança dentro do curso */
  servoPara: { sobe: number | null; desce: number | null };
  /** 1 = servo positivo (mão direita no eixo dele) desce a fuga */
  sentido: 1 | -1;
  /** com o mesmo ângulo de servo para os dois lados: quanto sobe ÷ quanto desce; null = um dos lados não chega */
  diferencial: number | null;
  /** menor transmissão (horn e braço) no trecho usado */
  transmissaoMinima: number;
  transmissaoMinimaBraco: number;
  /** menor razão de força no trecho usado: onde a móvel é mais pesada para o servo */
  razaoMinima: number;
}

export function analisar(m: Mecanismo, curso: number, pedido: { sobe: number; desce: number }): Cinematica | null {
  const parado = posicaoEm(m, 0);
  if (!parado) return null;
  const sentido = parado.ganho >= 0 ? 1 : -1, pontoMorto: number[] = [];
  /** Anda de 0 ao fim do curso; acha onde trava e onde o ganho troca de sinal. */
  const lado = (dir: 1 | -1) => {
    const lista: Posicao[] = [];
    let antes = parado, fim: number | null = null, util = parado;
    const passos = Math.ceil(curso);
    for (let i = 1; i <= passos; i++) {
      const g = dir * Math.min(curso, i), p = posicaoEm(m, g);
      let q = p;
      if (!p) {
        let a = antes.servo, b = g;
        for (let k = 0; k < 50; k++) { const x = (a + b) / 2; if (movelEm(m, x) === null) b = x; else a = x; }
        fim = a; q = posicaoEm(m, a);
      }
      if (q && q.ganho * antes.ganho < 0) {
        let a = antes.servo, b = q.servo;
        for (let k = 0; k < 50; k++) { const x = (a + b) / 2, y = posicaoEm(m, x); if (y && y.ganho * antes.ganho > 0) a = x; else b = x; }
        if (!pontoMorto.some((x) => x * dir > 0)) util = posicaoEm(m, a)!;
        pontoMorto.push(a);
      } else if (q && !pontoMorto.some((x) => x * dir > 0)) util = q;
      if (!p) break;
      lista.push(p); antes = p;
    }
    return { lista, fim, util };
  };
  const a = lado(-1), b = lado(1);
  const achar = (d: number): number | null => {
    const g = servoEm(m, d);
    // confere o caminho de volta: a mesma deflexão pode existir só depois de travar
    if (g === null || Math.abs(g) > curso + 1e-9 || g < (a.fim ?? -Infinity) || g > (b.fim ?? Infinity)) return null;
    const volta = movelEm(m, g);
    return volta !== null && Math.abs(volta - d) < 1e-6 ? g : null;
  };
  const servoPara = { sobe: achar(-pedido.sobe), desce: achar(pedido.desce) }, pontas = [a.util, b.util];
  // trecho usado: até o pedido; o lado que não alcança vai até onde der
  const doSobe = sentido > 0 ? 0 : 1, g1 = servoPara.sobe ?? pontas[doSobe].servo, g2 = servoPara.desce ?? pontas[1 - doSobe].servo, [de, ate] = [Math.min(g1, g2), Math.max(g1, g2)];
  const curva = [...a.lista.reverse(), parado, ...b.lista];
  const usadas = [...curva.filter((p) => p.servo > de && p.servo < ate), posicaoEm(m, de), posicaoEm(m, ate)].filter((p): p is Posicao => !!p), menor = (k: "transmissao" | "transmissaoBraco" | "razao") => Math.min(...usadas.map((p) => p[k]));
  // diferencial: o menor dos dois ângulos usados, igual para os dois lados
  const g = Math.min(Math.abs(g1), Math.abs(g2)), x = movelEm(m, g), y = movelEm(m, -g);
  const extremos = pontas.map((p) => p.movel), sobe = x === null || y === null ? 0 : -Math.min(x, y), desce = x === null || y === null ? 0 : Math.max(x, y);
  return {
    curva, parado, livre: [a.fim ?? -curso, b.fim ?? curso], trava: { menos: a.fim, mais: b.fim }, pontoMorto: pontoMorto.sort((p, q) => p - q),
    alcance: [Math.min(...extremos), Math.max(...extremos)], servoPara, sentido, diferencial: sobe > 1e-6 && desce > 1e-6 ? sobe / desce : null,
    transmissaoMinima: menor("transmissao"), transmissaoMinimaBraco: menor("transmissaoBraco"), razaoMinima: menor("razao"),
  };
}

/** Ponto girado com a móvel, para conferir a haste e o horn contra a asa. */
export const girarPonto = (p: V3, noEixo: V3, eixo: V3, g: number): V3 => mais(noEixo, girarEm(mais(p, noEixo, -1), eixo, g));
