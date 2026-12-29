// Malha da fuselagem da Estrutura no tipo casca: corpo = pele − (oco − reforços). O quê e onde vêm do plano
// (plano.ts); aqui só se liga em anéis. Eixo X, do nariz para a cauda. Semimonocoque e treliça ficam para a E3b.
//
// - Caverna: não é peça à parte. O oco é uma superfície só, com a parede engrossando em rampa (`paredeAoLongo`).
// - Nervura: placa a 45°, só na faixa entre a parede e o miolo livre.

import type { FormaFuselagem } from "./forma";
import type { M, OficinaMalha, V3 } from "./malha";
import type { EncaixeDaJunta, PlanoDaParte } from "./plano";
import { paredeAoLongo, type Caverna, type Nervura } from "./posicoes";
import { ErroEstrutura } from "./regras";
import { contornoDaFuselagem, contornoDoTunel, trechosOcos } from "./secao";

/** Distância máxima entre anéis; quanto a reta entre dois deles pode fugir da curva; e o passo em que se desiste (mm). */
const PASSO = 10, FLECHA = 0.01, PASSO_MINIMO = 0.05;

/** Contorno recuado de `t` na estação `x`. */
const anel = (f: FormaFuselagem, x: number, t: number) => contornoDaFuselagem(f, x, t).map(([z, y]): V3 => [x, y, z]);

/** Distância de `p` ao segmento a–b, no plano da seção. */
function ateSegmento(p: V3, a: V3, b: V3): number {
  const uy = b[1] - a[1], uz = b[2] - a[2], k = Math.max(0, Math.min(1, ((p[1] - a[1]) * uy + (p[2] - a[2]) * uz) / (uy * uy + uz * uz || 1)));
  return Math.hypot(a[1] + k * uy - p[1], a[2] + k * uz - p[2]);
}

/** Anéis `em(x)` de `de` a `ate`, passando por `quebras`: mais juntos só onde a forma curva ao longo do eixo. */
function aneis(em: (x: number) => V3[], de: number, ate: number, quebras: number[] = []): V3[][] {
  const xs = [de, ...quebras.filter((q) => q > de + PASSO_MINIMO && q < ate - PASSO_MINIMO).sort((a, b) => a - b), ate].filter((x, i, l) => !i || x - l[i - 1] > 1e-6);
  const out = [em(xs[0])];
  const ligar = (a: V3[], b: V3[]) => {
    const passo = b[0][0] - a[0][0], m = em((a[0][0] + b[0][0]) / 2);
    // Desvio do meio até o contorno, e não até o ponto par, que pode só ter corrido ao longo dele. Vale o perpendicular à
    // pele: onde ela inclina, o desvio no plano da seção é maior que o real.
    const foge = m.some((p, i) => {
      const q: V3 = [p[0], (a[i][1] + b[i][1]) / 2, (a[i][2] + b[i][2]) / 2], n = m.length;
      return Math.min(ateSegmento(q, m[(i + n - 1) % n], p), ateSegmento(q, p, m[(i + 1) % n])) * passo > FLECHA * Math.hypot(passo, b[i][1] - a[i][1], b[i][2] - a[i][2]);
    });
    if (passo > PASSO || (foge && passo > 2 * PASSO_MINIMO)) { ligar(a, m); ligar(m, b); } else out.push(b);
  };
  for (let i = 1; i < xs.length; i++) ligar(out[out.length - 1], em(xs[i]));
  return out;
}

/** Fuselagem maciça, com a forma de fora. */
export const peleDaFuselagem = (k: OficinaMalha, f: FormaFuselagem): M => k.deAneis(aneis((x) => anel(f, x, 0), f.de, f.ate));

/** O que fica dentro da parede `t(x)`, nos `trechos` em que cabe; null = nenhum. `quebras`: onde `t` muda de inclinação. */
export function ocoDaFuselagem(k: OficinaMalha, f: FormaFuselagem, trechos: [number, number][], t: (x: number) => number, quebras: number[] = []): M | null {
  if (!trechos.length) return null;
  return k.escopo((g) => k.unir(trechos.map(([de, ate]) => g(k.deAneis(aneis((x) => anel(f, x, t(x)), de, ate, quebras))))));
}

/** De `a` a `b`, o túnel por onde a luva entra pela boca `c`, recuado `mais` (`contornoDoTunel`). */
export const tunelDaLuva = (k: OficinaMalha, f: FormaFuselagem, c: number, a: number, b: number, parede: number, mais: number): M =>
  k.deAneis(aneis((x) => contornoDoTunel(f, c, x, parede, mais).map(([z, y]): V3 => [x, y, z]), a, b, [c]));

/**
 * O que a junta da asa soma por dentro da parede (luvas do tubo e reforços do parafuso) e o que tira do corpo. A fuselagem
 * imprime em pé, com X para cima: cada peça desce a 45° até a parede, para não pedir suporte. O pé da luva é oco, com a
 * parede da casca: o teto do vão é uma quina a 45°, e uma nervura no meio a sustenta (sem ela, a quina começaria no ar).
 */
function pecasDoEncaixe(k: OficinaMalha, g: <T extends M>(m: T) => T, e: EncaixeDaJunta, parede: number, fora: number): { cheios: M[]; fura: M[] } {
  const { tubo: t, parafuso: b } = e, FINO = 0.01;
  const cil = ([x, y]: readonly [number, number], de: number, ate: number, raio: number) => g(k.cilindro([x, y, de], [x, y, ate], raio));
  const casco = (...ms: M[]) => g(k.wasm.Manifold.hull(ms));
  /** De |Z| = `z` até fora da pele: raio `r`, que cresce 45° até `r + boca` em `z`, e o pé do lado da mesa. */
  const apoiado = ([x, y]: readonly [number, number], z: number, r: number, boca: number) => {
    const m = z + boca, disco = (em: number, raio: number, desce: number) => cil([x - desce, y], em, em + FINO, raio);
    const corpo = casco(disco(m, r, 0), disco(m, r, 2 * boca), disco(fora, r, 0), disco(fora, r, fora - z + boca));
    return boca > 0 ? [corpo, casco(disco(z, r + boca, 0), disco(m, r, 0), disco(m, r, 2 * boca))] : [corpo];
  };
  /** O vão do pé, com `parede` em volta. */
  const vao = ([x, y]: readonly [number, number], z: number, r: number, boca: number) => {
    const m = z + boca, ri = r - parede, sobe = parede * (Math.SQRT2 - 1), quina = r * Math.SQRT2;
    if (ri <= parede) return null;
    const dentro = casco(...[m, fora].flatMap((em) => [0, em - z + boca - sobe].map((desce) => cil([x - desce, y], em, em + FINO, ri))));
    // a luva e, embaixo dela, a quina a 45°
    const reta = (alto: number, largo: number) => g(k.placa([x - alto / 2, y, (z + fora) / 2], [alto, largo, fora - z + 2]));
    return g(dentro.subtract(g(k.unir([casco(cil([x, y], z - 1, fora + 1, r), reta(quina, FINO)), reta(2 * (fora + r), parede)]))));
  };
  const lados = (m: M) => [m, g(m.mirror([0, 0, 1]))], r = t.furo / 2, luva = g(k.unir(apoiado(t.eixo, t.dentro, t.luva / 2, t.boca))), oca = vao(t.eixo, t.dentro, t.luva / 2, t.boca);
  return {
    cheios: [...lados(oca ? g(luva.subtract(oca)) : luva), ...lados(apoiado(b.eixo, b.apoio, b.disco, 0)[0])],
    // o funil guia o tubo que vem do outro lado; a passagem tira as nervuras do caminho da cabeça e da chave
    fura: [cil(t.eixo, -fora, fora, r), cil(b.eixo, -fora, fora, b.furo / 2), cil(b.eixo, -b.apoio, b.apoio, b.passagem),
      ...(t.boca > 0 ? lados(casco(cil(t.eixo, t.dentro - 2 * FINO, t.dentro, r + t.boca), cil(t.eixo, t.dentro + t.boca, t.dentro + t.boca + FINO, r))) : [])],
  };
}

/** Passa da pele, para o corte não acabar nela. */
const SOBRA = 5;

/**
 * A junta na fuselagem `inteira`, para conferir quem chega depois: o que não pode ser tomado (`luvas`, `reforcos`, só o que
 * existe na inteira) e o que não pode ser tapado (caminho do tubo; furo do parafuso, com o da cabeça e o da chave).
 */
export function juntaNaFuselagem(k: OficinaMalha, g: <T extends M>(m: T) => T, e: EncaixeDaJunta, parede: number, inteira: M): { luvas: M; reforcos: M; tubo: M; parafuso: M } {
  const fora = inteira.boundingBox().max[2] + SOBRA, { cheios, fura } = pecasDoEncaixe(k, g, e, parede, fora), { parafuso: b } = e, juntar = (l: M[]) => g(k.unir(l));
  const [doTubo, , , ...funis] = fura, cil = (de: number, ate: number, raio: number) => g(k.cilindro([...b.eixo, de], [...b.eixo, ate], raio));
  const lado = [cil(b.apoio - b.vao, b.apoio, b.passagem), cil(b.apoio, fora, b.furo / 2)];
  return {
    luvas: g(juntar(cheios.slice(0, 2)).intersect(inteira)), reforcos: g(juntar(cheios.slice(2)).intersect(inteira)),
    tubo: juntar([doTubo, ...funis]), parafuso: juntar([...lado, ...lado.map((m) => g(m.mirror([0, 0, 1])))]),
  };
}

/** Fuselagem inteira em casca, com as cavernas e nervuras do plano. Quem chama libera a malha. */
export function malhaDaFuselagem(k: OficinaMalha, p: PlanoDaParte): M {
  const f = p.forma;
  if (f.tipo !== "fuselagem") throw new ErroEstrutura("Esta parte não é fuselagem.");
  const cavernas = p.itens.filter((i): i is Caverna => i.tipo === "caverna"), nervuras = p.itens.filter((i): i is Nervura => i.tipo === "nervura");
  if (cavernas.length + nervuras.length < p.itens.length) throw new ErroEstrutura("Semimonocoque e treliça ainda não são geradas na fuselagem: use a casca com reforço.", true);
  return k.escopo((g) => {
    const pele = g(peleDaFuselagem(k, f)), parede = paredeAoLongo(p.parede, cavernas), oco = ocoDaFuselagem(k, f, p.ocos, parede.em, parede.quebras);
    if (!oco) return pele;
    g(oco);
    const { min, max } = pele.boundingBox(), sobra = SOBRA, encaixe = p.recebe && pecasDoEncaixe(k, g, p.recebe, p.parede, max[2] + sobra);
    const fechar = (vazio: M) => (encaixe ? g(pele.subtract(vazio)).subtract(g(k.unir(encaixe.fura))) : pele.subtract(vazio));
    if (!nervuras.length) return fechar(encaixe ? g(oco.subtract(g(k.unir(encaixe.cheios)))) : oco);
    // x = em + sentido·z, contendo Y; só do tamanho que cruza a parte, para as placas não se cortarem fora dela
    const placa = (n: Nervura) => {
      const [de, ate] = n.trecho, x = (de + ate) / 2;
      return g(k.placa([x, (min[1] + max[1]) / 2, n.sentido * (x - n.em)], [(ate - de) * Math.SQRT2 + 2 * (n.espessura + sobra), max[1] - min[1] + 2 * sobra, n.espessura], [0, -45 * n.sentido, 0]));
    };
    const faixas = new Map<number, Nervura[]>();
    // altura ausente = de um lado ao outro
    for (const n of nervuras) faixas.set(n.altura ?? Infinity, [...(faixas.get(n.altura ?? Infinity) ?? []), n]);
    const reforcos = [...faixas].map(([altura, ns]) => {
      const placas = g(k.unir(ns.map(placa)));
      const t = p.parede + altura, miolo = Number.isFinite(altura) ? ocoDaFuselagem(k, f, trechosOcos(f, t), () => t) : null;
      return miolo ? g(placas.subtract(g(miolo))) : placas;
    });
    return fechar(g(oco.subtract(g(k.unir([...reforcos, ...(encaixe?.cheios ?? [])])))));
  });
}
