// Pernas do amparo na fuselagem, e o que a malha das bandejas (bandejas.ts) e do berço (servo.ts) tem em comum.
// docs/global/componentes-aeromodelo.md §5.3, §5.5 e §5.10. Medidas em mm, no sistema da forma: X do nariz para a cauda.
//
// Tudo sai do PlanoDoAmparo. A parte é impressa em pé, com o nariz na mesa: o que fica virado para −X precisa de rampa.
// A perna é um caixote aberto para a cauda: uma placa em rampa do lado da mesa e duas almas, da base até a pele.

import type { Caixa } from "../../../componentes/avisos";
import { escalar } from "../../../componentes/lugar";
import type { P2 } from "../../../aerofolios/curva";
import type { FormaFuselagem } from "../forma";
import { ocoDaFuselagem, peleDaFuselagem } from "../fuselagem";
import { conferir, type M, type OficinaMalha, type V3 } from "../malha";
import type { PlanoDaParte } from "../plano";
import type { Caverna } from "../posicoes";
import { ErroEstrutura, mm, REGRAS } from "../regras";
import { LONGE_DO_AMPARO } from "./regras";
import type { Candidato, PlanoDoAmparo } from "./tipos";

export interface MalhaDoAmparo {
  componente: string;
  lado: PlanoDoAmparo["lado"];
  nome: string;
  /** para unir à parte inteira, antes dos cortes; já sem o componente, os furos e as passagens, e aparado na pele de fora */
  corpo: M;
  /** o lugar do componente com a folga: subtrair da parte inteira depois de unir */
  vazio: M;
  avisos: string[];
}

/** Da fuselagem, uma vez para todos os amparos dela. Quem chama libera `pele` e `casca`. */
export interface Fuselagem { plano: PlanoDaParte; forma: FormaFuselagem; cortes: number[]; /** maciça */ pele: M; /** só a parede */ casca: M }

/** `cortes`: os refeitos por `planejarAmparos`. */
export function prepararFuselagem(k: OficinaMalha, plano: PlanoDaParte, cortes: number[]): Fuselagem {
  const f = plano.forma;
  if (f.tipo !== "fuselagem") throw new ErroEstrutura("O amparo na asa ainda não é gerado.");
  return { plano, forma: f, cortes, ...k.escopo((g) => {
    const pele = g(peleDaFuselagem(k, f)), oco = ocoDaFuselagem(k, f, plano.ocos, () => plano.parede);
    return { pele, casca: oco ? g(pele.subtract(g(oco))) : g(pele.translate([0, 0, 0])) };
  }) };
}

const MESA: V3 = [-1, 0, 0];
/** Área (mm²) virada para a mesa sem apoio a partir da qual vale avisar. */
const BALANCO = 60;
/** Inclinação de 47°, o limite de `conferir`: rampa mais curta que isto sai com suporte. */
const RAMPA_MINIMA = Math.tan((43 * Math.PI) / 180);
/** Entre as almas da perna, abaixo disto ela sai maciça. */
const VAO_ENTRE_ALMAS = 1.5;
/** Folga para cortes que precisam passar da face. */
export const PASSA = 1;

const vezes = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const soma = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const menos = (a: V3, b: V3): V3 => soma(a, b, -1);

/** Do assento: `n` aponta para o componente; `p` corre ao longo da parte, para longe da mesa. */
export interface Quadro {
  origem: V3;
  n: V3; u: V3; v: V3;
  /** [mínimo, máximo] da caixa na direção, a partir do assento */
  limites(c: Caixa, d: V3): [number, number];
  /** bloco nos eixos n, u e v */
  bloco(n: [number, number], u: [number, number], v: [number, number]): M;
  /** contorno no plano (a, b), extrudado em c; limites a partir do assento */
  prisma(contorno: P2[], a: V3, b: V3, c: V3, de: number, ate: number): M;
}

export function quadroDo(k: OficinaMalha, a: PlanoDoAmparo): Quadro {
  const [n, u, v] = a.base.eixos, origem = a.assento.ponto;
  const prisma: Quadro["prisma"] = (contorno, x, y, z, de, ate) => {
    if (!(ate > de)) throw new ErroEstrutura("Um pedaço do amparo ficou sem espessura.");
    return k.escopo((g) => {
      const area = contorno.reduce((s, p, i) => { const q = contorno[(i + 1) % contorno.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
      const m = g(k.wasm.Manifold.extrude([area < 0 ? [...contorno].reverse() : contorno], ate - de)), o = soma(origem, z, de);
      return m.transform([...x, 0, ...y, 0, ...z, 0, ...o, 1]);
    });
  };
  return {
    origem, n, u, v, prisma,
    limites: (c, d) => { const m = escalar(menos(c.centro, origem), d), r = c.eixos.reduce((s, e, i) => s + c.meia[i] * Math.abs(escalar(e, d)), 0); return [m - r, m + r]; },
    bloco: (ln, lu, lv) => prisma([[ln[0], lu[0]], [ln[1], lu[0]], [ln[1], lu[1]], [ln[0], lu[1]]], n, u, v, lv[0], lv[1]),
  };
}

/** Sólido de uma caixa do plano. */
export const daCaixa = (k: OficinaMalha, c: Caixa): M => k.escopo((g) => {
  const cubo = g(k.wasm.Manifold.cube(vezes(c.meia, 2), true));
  return cubo.transform([...c.eixos[0], 0, ...c.eixos[1], 0, ...c.eixos[2], 0, ...c.centro, 1]);
});

/** Para onde a base se estende até a pele: `d` sai dela, `p` corre pela linha de contato. */
export interface Direcao { d: V3; p: V3; w: V3; /** mm da base à pele, a maior na linha */ distancia: number }

/** Sem ligação à casca, a perna vai pela pele até as cavernas: usa o lado (ou o par de lados) mais perto dela. */
export function direcoesDasPernas(a: PlanoDoAmparo): Direcao[] {
  const E = a.base.eixos;
  const ler = (c: Candidato): Direcao & { eixo: number } => {
    const l = c.linha!, meio = vezes(soma(l[0].de, l[l.length - 1].de), 0.5), r = menos(meio, a.base.centro);
    // o meio da linha é o meio da face: nos outros dois eixos ele não anda
    const eixo = [0, 1, 2].reduce((x, i) => (Math.abs(escalar(r, E[i])) > Math.abs(escalar(r, E[x])) ? i : x), 0);
    const d = vezes(E[eixo], Math.sign(escalar(r, E[eixo]))), ao = menos(l[l.length - 1].de, l[0].de), c1 = Math.hypot(...ao), p = vezes(ao, (ao[0] < 0 ? -1 : 1) / c1);
    return { d, p, w: E.find((e, i) => i !== eixo && Math.abs(escalar(e, p)) < 0.5)!, distancia: c.distancia, eixo };
  };
  const casca = (l: Candidato[]) => l.filter((c) => c.ligar === "casca" && c.linha).map(ler), diretas = casca(a.ligacoes);
  if (diretas.length) return diretas;
  const todas = casca(a.candidatos), pares = [0, 1, 2].map((i) => todas.filter((x) => x.eixo === i)).filter((l) => l.length), pior = (l: Direcao[]) => Math.max(...l.map((x) => x.distancia));
  if (!pares.length) throw new ErroEstrutura("Não há pele contínua por onde levar a perna até a caverna.");
  return pares.reduce((x, y) => (pior(y) < pior(x) - 1e-9 ? y : x));
}

/** Guarda a malha para liberar no fim (`escopo`). */
export type Guardar = (m: M) => M;
export interface Pernas { solidos: M[]; /** mm ao longo da parte por mm para a pele */ rampa: number; /** contato com a parede, um por perna: precisa ficar de pé no corpo final */ ate: M[]; avisos: string[] }

/**
 * Pernas da base até passar da pele; quem chama apara. `alto`: quanto o amparo sobe acima do assento do lado da mesa
 * (batente ou borda); `fundo`: limites do material da base na direção n.
 */
export function fazerPernas(k: OficinaMalha, guardar: Guardar, F: Fuselagem, a: PlanoDoAmparo, q: Quadro, alto: number, fundo: [number, number]): Pernas {
  const { plano } = F, dirs = direcoesDasPernas(a), { p } = dirs[0], [pa, pb] = q.limites(a.base, p), avisos: string[] = [];
  const solidos: M[] = [], ate: M[] = [], almas = a.parede, placa = 2 * a.parede;

  // até onde a rampa pode ir para o lado da mesa: a boca do corte anterior ou, na treliça, o quadro
  const x0 = q.origem[0] + pa * p[0], corte = Math.max(F.forma.de, ...F.cortes.filter((c) => c < x0).map((c) => c + LONGE_DO_AMPARO));
  const inicio = Math.max(corte, ...(plano.tipo === "trelica" ? plano.itens.flatMap((i) => (i.tipo === "quadro" && i.de <= x0 + 1e-6 && i.ate >= x0 - 1e-6 ? [i.de] : [])) : []));
  const lugar = Math.max(0, (x0 - inicio) / p[0]);
  const cavernas = a.ligacoes.flatMap((l) => plano.itens.filter((i): i is Caverna => l.ligar === "caverna" && i.tipo === "caverna" && i.id === l.id));
  const daCaverna = (x: number) => (x - q.origem[0]) / p[0];

  const medidas = dirs.map((s) => {
    // `sob`: a perna sai do verso do assento; senão, sai do lado, e as duas rampas se encontram no meio da base
    const sob = escalar(s.d, q.n) < -0.5, fora = q.limites(a.base, s.d)[1], meio = (q.limites(a.base, s.d)[0] + fora) / 2;
    return { ...s, sob, fora, D: fora + s.distancia, q0: sob ? -Math.max(alto, fundo[1]) : meio };
  });
  // com o componente do lado da mesa, a rampa não pode passar por ele: sai da beirada da base
  const naFrente = escalar(q.n, p) < -0.5, deLado = Math.abs(escalar(q.n, p)) < 0.5, sobe = deLado ? Math.max(0, alto) : 0;
  const altura = Math.max(...medidas.map((m) => (m.sob ? m.D - m.q0 : m.D - (naFrente ? m.fora : m.q0) + sobe))), r = Math.min(REGRAS.rampa, lugar / altura);
  if (r < RAMPA_MINIMA) avisos.push(`A rampa da perna ficou curta: há ${mm(lugar)} até ${inicio > F.forma.de ? "o encaixe do corte" : "o nariz"} e ela pede ${mm(REGRAS.rampa * altura)}. Imprima com suporte ou leve o componente para a cauda.`);

  for (const m of medidas) {
    const { sob, D } = m, q0 = !sob && naFrente ? m.fora : m.q0, ponta = sob ? pa : pa - r * sobe, Q = D + plano.parede + 10 + 0.2 * D;
    // `w` corre na largura da perna; do lado, ela tem a altura do material da base
    const lw: [number, number] = Math.abs(escalar(m.w, q.n)) > 0.5 ? fundo : q.limites(a.base, m.w), eixoW = Math.abs(escalar(m.w, q.n)) > 0.5 ? q.n : m.w;
    const naRampa = (y: number): P2 => [ponta - r * (y - q0), y], dentro = sob ? -fundo[1] : m.fora - a.parede;
    // a ponta entra na base: só encostada, a face de uma e a da outra ficariam como uma trinca dentro da peça
    const entra = pa + a.parede / 2;
    const contorno: P2[] = [[ponta, q0], naRampa(Q), [pb, Q], [pb, dentro], ...(dentro > q0 + 1e-9 ? [[entra, dentro] as P2, [entra, q0] as P2] : [[pa, dentro] as P2])];
    const limpo = contorno.filter((c, i) => { const o = contorno[(i + 1) % contorno.length]; return Math.hypot(c[0] - o[0], c[1] - o[1]) > 1e-6; });
    solidos.push(guardar(k.escopo((g) => {
      const cheia = g(q.prisma(limpo, p, m.d, eixoW, lw[0], lw[1]));
      if (lw[1] - lw[0] < 2 * almas + VAO_ENTRE_ALMAS) return cheia;
      const e = placa * Math.hypot(1, r), oco: P2[] = [[ponta - r * (m.fora - q0) + e, m.fora], [ponta - r * (Q + PASSA - q0) + e, Q + PASSA], [pb + PASSA, Q + PASSA], [pb + PASSA, m.fora]];
      return cheia.subtract(g(q.prisma(oco, p, m.d, eixoW, lw[0] + almas, lw[1] - almas)));
    })));
    // tiras junto da pele, até as cavernas de um e do outro lado
    if (cavernas.length) {
      const h = Math.min(D - 0.1, Math.max(m.fora - a.parede, D - Math.max(...cavernas.map((c) => c.altura)))), de = Math.min(pa, ...cavernas.map((c) => daCaverna(c.em - c.espessura / 2))), fim = Math.max(pb, ...cavernas.map((c) => daCaverna(c.em + c.espessura / 2)));
      const tira: P2[] = [[de, h], [de, Q], [fim, Q], [fim, h], ...(fim > pb + 1e-6 ? [[pb, m.fora - a.parede] as P2] : []), [pa, h]].filter((c, i, l) => { const o = l[(i + 1) % l.length]; return Math.hypot(c[0] - o[0], c[1] - o[1]) > 1e-6; }) as P2[];
      const larga = lw[1] - lw[0] >= 2 * almas + VAO_ENTRE_ALMAS;
      for (const [x, y] of larga ? [[lw[0], lw[0] + almas], [lw[1] - almas, lw[1]]] : [lw]) solidos.push(guardar(q.prisma(tira, p, m.d, eixoW, x, y)));
    }
    // da base à pele, em toda a largura: o contato é conferido aqui
    ate.push(guardar(q.prisma([[pa - r * altura - PASSA, m.fora], [pa - r * altura - PASSA, Q], [pb, Q], [pb, m.fora]], p, m.d, eixoW, lw[0], lw[1])));
  }
  if (inicio <= F.forma.de) return { solidos, ate, avisos, rampa: r };
  const antes = guardar(k.placa([inicio - 2000, 0, 0], [4000, 4000, 4000]));
  return { solidos: solidos.map((s) => guardar(s.subtract(antes))), ate, avisos, rampa: r };
}

/** Os furos do plano, prontos para subtrair. */
export function furosDoPlano(k: OficinaMalha, a: PlanoDoAmparo): M[] {
  return a.furos.map((f) => {
    // passante: só a espessura do amparo; o que houver mais adiante (perna, pele) não é furado
    const fundo = f.profundidade ?? 2 * a.base.meia[0] + PASSA;
    return k.cilindro(soma(f.ponto, f.direcao, -PASSA), soma(f.ponto, f.direcao, fundo), f.diametro / 2);
  });
}

/** Migalhas menores que isto (mm³) saem. */
const MIGALHA = 50;
/** `semRestos` deixa a casca de volume zero que sobra entre faces quase no mesmo plano (componente torto): aqui ela sai também. */
export function semLascas(k: OficinaMalha, m: M): M {
  return k.escopo((g) => {
    const l = m.decompose().map((x) => g(x)), ficam = l.filter((x) => Math.abs(x.volume()) >= MIGALHA);
    // vazio fechado é um pedaço de volume negativo, que a união perderia
    return ficam.some((x) => x.volume() < 0) ? k.semRestos(m, MIGALHA) : k.unir(ficam);
  });
}

/** Une, tira, apara na pele de fora e confere: um pedaço, fechado e preso em todas as pernas.  */
export function acabar(k: OficinaMalha, F: Fuselagem, a: PlanoDoAmparo, partes: M[], tirar: M[], pernas: Pernas, avisos: string[]): MalhaDoAmparo {
  return k.escopo((g) => {
    const vaos = a.vaos.map((c) => g(daCaixa(k, c))), vazio = g(k.unir(vaos)), saida = a.retirada.map((c) => g(daCaixa(k, c)));
    const cheio = g(g(k.unir([...partes, ...pernas.solidos])).subtract(g(k.unir([...vaos, ...saida, ...tirar])))), corpo = g(semLascas(k, g(cheio.intersect(F.pele))));
    const estado = corpo.status();
    if (estado !== "NoError" || corpo.isEmpty()) throw new ErroEstrutura("A malha do amparo não fechou.");
    const c = conferir(corpo, { eixo: 0 });
    if (c.abertas) throw new ErroEstrutura("A malha do amparo não fechou.");
    if (c.pedacos !== 1) throw new ErroEstrutura(`O amparo sairia em ${c.pedacos} pedaços soltos: afaste o componente da pele ou mude a folga.`);
    for (const x of pernas.ate) if (g(g(corpo.intersect(x)).intersect(F.casca)).volume() < 1) throw new ErroEstrutura("Uma perna do amparo não chega à pele: o lugar do componente, a saída dele ou a cinta a cortam. Afaste o componente da pele ou vire-o.");
    const todos = [...pernas.avisos, ...avisos];
    if (c.balanco > BALANCO) todos.push(`Na impressão em pé, ${c.balanco.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mm² do amparo ficam em ponte ou em balanço: confira o suporte no fatiador.`);
    return { componente: a.componente, lado: a.lado, nome: a.nome, corpo, vazio, avisos: todos };
  });
}

/** Lado da base virado para a mesa, em ± u ou ± v; null = o próprio fundo ou o componente. */
export function ladoDaMesa(q: Quadro): { d: V3; eixo: "u" | "v"; s: 1 | -1 } | null {
  const l = (["u", "v"] as const).flatMap((eixo) => ([1, -1] as const).map((s) => ({ d: vezes(q[eixo], s), eixo, s }))), m = l.reduce((x, y) => (escalar(y.d, MESA) > escalar(x.d, MESA) ? y : x));
  return escalar(m.d, MESA) > Math.SQRT1_2 - 1e-9 ? m : null;
}
