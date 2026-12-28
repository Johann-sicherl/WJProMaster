// Bandejas de bateria e de ESC e apoio de receptor na fuselagem (docs/global/componentes-aeromodelo.md §5.2 e §5.10), e a
// entrada única da B11, que gera também os berços de servo e isola a falha de cada amparo.

import { escalar, girar } from "../../../componentes/lugar";
import type { V3 } from "../../../componentes/tipos";
import type { P2 } from "../../../aerofolios/curva";
import { conferir, type M, type OficinaMalha } from "../malha";
import type { PlanoDaParte } from "../plano";
import { ErroEstrutura } from "../regras";
import { acabar, daCaixa, direcoesDasPernas, fazerPernas, furosDoPlano, ladoDaMesa, PASSA, prepararFuselagem, quadroDo, semLascas, type Fuselagem, type MalhaDoAmparo, type Quadro } from "./pernas";
import { NOMES_AMPARO, REGRAS_AMPARO } from "./regras";
import { malhaDoBercoDeServo } from "./servo";
import type { FalhaDoAmparo, PlanoDoAmparo, PlanoDosAmparos } from "./tipos";

/** Todas são escolha nossa, a ensaiar (mm). */
const BANDEJA = {
  /** borda em volta; nunca mais que 1/4 da altura do componente */
  borda: 3,
  /** cinta: espaço para a espessura dela, sobra na largura, e a largura por comprimento do componente */
  cinta: { espessura: 3, sobra: 1, larguras: [[80, 20], [40, 12], [16, 8]] as [number, number][] },
  /** a partir deste comprimento, duas cintas */
  duasCintas: 60,
  /** em volta do fio que passa pela borda */
  fio: 1,
  /** nervuras sob o ESC: posição na largura dele */
  nervuras: [-0.35, 0, 0.35],
};

/** O rasgo passa isto da face de dentro da borda (mm): no mesmo plano dela, sobraria um filme sem espessura. */
const LASCA = 0.02;

const menos = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Posição e largura das cintas ao longo de `u`. */
export function cintas([a, b]: [number, number]): { em: number; largura: number }[] {
  const c = b - a, w = BANDEJA.cinta.larguras.find(([de]) => c >= de)?.[1] ?? c / 2, largura = w + BANDEJA.cinta.sobra;
  return (c >= BANDEJA.duasCintas ? [0.25, 0.75] : [0.5]).map((x) => ({ em: a + x * c, largura }));
}

export function malhaDaBandeja(k: OficinaMalha, F: Fuselagem, a: PlanoDoAmparo): MalhaDoAmparo {
  const esc = a.tipo === "bandejaEsc", bateria = a.tipo === "bandejaBateria";
  if (!esc && !bateria && a.tipo !== "apoioReceptor") throw new ErroEstrutura("Este amparo não é uma bandeja.");
  return k.escopo((g) => {
    const q = quadroDo(k, a), avisos: string[] = [], [n0] = q.limites(a.base, q.n), bu = q.limites(a.base, q.u), bv = q.limites(a.base, q.v), corpo = a.vaos[0], cu = q.limites(corpo, q.u), cv = q.limites(corpo, q.v), alto = q.limites(corpo, q.n)[1] - a.folga;
    const e = a.parede, topo = esc ? -REGRAS_AMPARO.vaoDoEsc : 0, borda = Math.min(BANDEJA.borda, alto / 4), mesa = ladoDaMesa(q), batente = a.batente && Math.abs(escalar(a.batente.direcao, q.n)) < 0.5 ? a.batente : null;
    const partes: M[] = [g(q.bloco([n0, topo], bu, bv))], tirar: M[] = furosDoPlano(k, a).map((m) => g(m));

    // o que sobe do lado da mesa manda na altura da rampa
    const frente = batente ? batente.altura : esc ? topo : borda, pernas = fazerPernas(k, g, F, a, q, frente, [n0, topo]), r = pernas.rampa;
    // em pé, a ponta de baixo de cada parede entra em rampa a partir do fundo
    const parede = (h: number, l: [number, number], v: [number, number]): M => {
      const s = mesa?.eixo === "u" ? r * (h - topo) : 0, [x, y] = mesa && mesa.s > 0 ? [l[0], l[1] - s] : [l[0] + s, l[1]];
      return g(q.prisma([[l[0], topo - e / 2], [l[1], topo - e / 2], [l[1], topo], [y, h], [x, h], [l[0], topo]] as P2[], q.u, q.n, q.v, v[0], v[1]));
    };
    if (esc) {
      // o ar entra e sai pelas pontas, entre as nervuras; as bordas são só as duas laterais
      const meia = a.base.meia[2] - e - a.folga, meio = (bv[0] + bv[1]) / 2;
      for (const x of BANDEJA.nervuras) partes.push(parede(0, bu, [meio + 2 * x * meia - e, meio + 2 * x * meia + e]));
      for (const v of [[bv[0], bv[0] + e], [bv[1] - e, bv[1]]] as [number, number][]) partes.push(parede(borda, bu, v));
      // em volta do parafuso, uma coluna do fundo até o assento
      for (const f of a.furos) if (f.uso === "fixacao") partes.push(g(k.cilindro(f.ponto, [0, 1, 2].map((i) => f.ponto[i] + f.direcao[i] * (2 * a.base.meia[0])) as V3, f.diametro / 2 + 2 * e)));
    } else {
      const lados = [{ d: "u", s: -1, n: [bu[0], bu[0] + e] }, { d: "u", s: 1, n: [bu[1] - e, bu[1]] }, { d: "v", s: -1, n: [bv[0], bv[0] + e] }, { d: "v", s: 1, n: [bv[1] - e, bv[1]] }] as { d: "u" | "v"; s: 1 | -1; n: [number, number] }[];
      for (const l of lados) {
        const doBatente = batente && escalar(batente.direcao, q[l.d]) * l.s > 0.5, h = doBatente ? batente.altura : borda;
        partes.push(g(l.d === "u" ? q.bloco([-e / 2, h], l.n, bv) : q.bloco([-e / 2, h], bu, l.n)));
      }
      // pernas para os lados não alcançam o que sobe na frente: ele ganha a rampa dele, apoiada na ponta da base
      if (mesa && !pernasPorBaixo(a, q)) {
        const x = mesa.s > 0 ? q.limites(a.base, q[mesa.eixo])[1] : -q.limites(a.base, q[mesa.eixo])[0], l = mesa.eixo === "u" ? bv : bu, outro = mesa.eixo === "u" ? q.v : q.u;
        if (r * frente > 0.01) partes.push(g(q.prisma([[x - e / 2, n0], [x + r * frente, n0], [x + r * frente, 0], [x, frente], [x - e / 2, frente]], mesa.d, q.n, outro, l[0], l[1])));
      }
    }

    if (a.fixacao === "cinta") {
      // a cinta dá a volta no componente e na base: rasgo nas duas beiradas e passagem por baixo
      const t = BANDEJA.cinta.espessura, alem = alto + a.folga + 20;
      const aneis = (ate: number) => cintas([cu[0] + a.folga, cu[1] - a.folga]).flatMap(({ em, largura }) => {
        const u: [number, number] = [em - largura / 2, em + largura / 2];
        return [q.bloco([n0 - t, ate], u, [cv[0] - t, cv[0] + LASCA]), q.bloco([n0 - t, ate], u, [cv[1] - LASCA, cv[1] + t]), q.bloco([n0 - t, n0], u, [cv[0] - t, cv[1] + t])].map((m) => g(m));
      });
      if (aneis(alto).some((m) => g(m.intersect(F.casca)).volume() > 1)) avisos.push(`Entre a bandeja e a pele não há os ${t} mm da cinta em toda a volta: passe uma cinta mais fina ou afaste o componente da pele.`);
      tirar.push(...aneis(alem));
    }

    // conectores e ar: sem material. Na bateria o cabo sai pelo meio da face, e a borda só ganha o rasgo dele
    if (!bateria) for (const c of a.livres) tirar.push(g(daCaixa(k, c)));
    for (const p of a.passagens) {
      if (p.que !== "fio" || Math.abs(escalar(p.direcao, q.n)) > 0.5) continue;
      const deLado = Math.abs(escalar(p.direcao, girar(a.lugar, [0, 0, 1]))) > 0.5, w = girar(a.lugar, deLado ? [1, 0, 0] : [0, 0, 1]), c = menos(p.ponto, q.origem), x = escalar(c, p.direcao), y = escalar(c, w), m = p.largura / 2 + BANDEJA.fio;
      // aberto por cima, por onde o componente sai; no receptor e no ESC, até o fundo
      const de = bateria ? Math.max(0, escalar(c, q.n) - p.altura / 2 - BANDEJA.fio) : topo;
      tirar.push(g(q.prisma([[x - PASSA, de], [x + 60, de], [x + 60, alto + 60], [x - PASSA, alto + 60]], p.direcao, q.n, w, y - m, y + m)));
      if (batente && escalar(p.direcao, batente.direcao) > 0.5) avisos.push("Os cabos saem do lado do batente: ele ganhou um rasgo. Virando a bateria, o batente fica inteiro.");
    }
    return acabar(k, F, a, partes, tirar, pernas, avisos);
  });
}

/** A perna sai do verso do assento? */
const pernasPorBaixo = (a: PlanoDoAmparo, q: Quadro) => direcoesDasPernas(a).some(({ d }) => escalar(d, q.n) < -0.5);

export interface MalhasDosAmparos { malhas: MalhaDoAmparo[]; falhas: FalhaDoAmparo[] }

/**
 * Bandejas, apoios e berços de uma fuselagem já planejada por `planejarAmparos`. Parede de fogo e nacele não são daqui e
 * passam caladas. `corpo` e `vazio` de cada malha são de quem chamou. A falha de um não derruba os outros.
 */
export function malhasDasBandejasEBercos(k: OficinaMalha, plano: PlanoDaParte, r: Pick<PlanoDosAmparos, "amparos" | "cortes">): MalhasDosAmparos {
  const meus = r.amparos.filter((a) => a.tipo !== "paredeDeFogo" && a.tipo !== "nacele"), malhas: MalhaDoAmparo[] = [], falhas: FalhaDoAmparo[] = [];
  if (!meus.length) return { malhas, falhas };
  const falhar = (a: PlanoDoAmparo, e: unknown) => falhas.push({ componente: a.componente, lado: a.lado, nome: a.nome, motivo: e instanceof ErroEstrutura ? e.message : `A malha de "${NOMES_AMPARO[a.tipo]}" falhou: ${e instanceof Error ? e.message : String(e)}` });
  let F: Fuselagem;
  try { F = prepararFuselagem(k, plano, r.cortes); } catch (e) { for (const a of meus) falhar(a, e); return { malhas, falhas }; }
  try {
    for (const a of meus) try { malhas.push(a.tipo === "bercoServo" ? malhaDoBercoDeServo(k, F, a) : malhaDaBandeja(k, F, a)); } catch (e) { falhar(a, e); }
    // a rampa pode ir longe: não ocupa o lugar de outro componente, e avisa se fecha a saída dele
    for (const m of [...malhas]) for (const o of meus) {
      if (o.componente === m.componente && o.lado === m.lado) continue;
      k.escopo((g) => {
        const lugar = g(k.unir(o.vaos.map((c) => g(daCaixa(k, c)))));
        if (k.interferencia(m.corpo, lugar) > 0.01) {
          const novo = semLascas(k, g(m.corpo.subtract(lugar)));
          m.corpo.delete();
          m.corpo = novo;
          m.avisos.push(`O amparo foi recortado no lugar de ${o.nome}.`);
        }
        if (o.retirada.some((c) => k.interferencia(m.corpo, g(daCaixa(k, c))) > 0.01)) m.avisos.push(`O amparo está no caminho de saída de ${o.nome}.`);
      });
    }
    for (const m of [...malhas]) if (conferir(m.corpo, { eixo: 0 }).pedacos !== 1) {
      falhas.push({ componente: m.componente, lado: m.lado, nome: m.nome, motivo: "Recortado no lugar dos outros componentes, o amparo sairia em pedaços soltos: afaste-os." });
      malhas.splice(malhas.indexOf(m), 1);
      m.corpo.delete();
      m.vazio.delete();
    }
  } finally { F.pele.delete(); F.casca.delete(); }
  return { malhas, falhas };
}
