// Asa em casca com superfícies móveis articuladas (docs/funcional/estrutura-aeronave.md §10.13, E11a parte 1): o recorte
// fechado na asa e a móvel como sólido à parte. A conta do eixo, da folga e do curso é de `prepararSuperficies`; aqui só
// se faz a malha, no sistema local da forma. O corte em partes e a dobradiça ficam para a parte 2.
//
//   asa   = (pele − abertura) − (vazio − abertura engrossada da parede)
//   móvel = pele ∩ ferramenta − (oco ∩ ferramenta encolhida da parede − nervuras)

import { montarAsa, type AsaGuiada } from "../../aerofolios/asa";
import type { ParamAsa } from "../../model";
import { envoltoria, prepararSuperficies, type Ferramenta, type SuperficiePronta } from "../superficies";
import { cilindrosDosTubos, malhaDaAsa, ocoDaAsa, peleDaAsa, placaDaNervura, CELULA_MINIMA } from "./asa";
import type { M, OficinaMalha, V3 } from "./malha";
import type { PlanoDaParte } from "./plano";
import { ErroEstrutura, mm } from "./regras";

/** Flecha máxima do arco do nariz e do berço (mm). */
const FLECHA = 0.003;
/** Menor raio do oco no nariz da móvel (mm); abaixo dele o trecho sai maciço. */
const RAIO_MINIMO = 0.2;
/** Aberturas encostadas acabam no mesmo plano: crescer um pouco evita uma película entre as duas (mm). */
const EMENDA = 0.01;

/** As superfícies da meia asa no sistema de `formaDaAsa`. Lança o motivo da primeira que não serve. */
export function superficiesDaAsa(p: ParamAsa, inteira: boolean, guiada?: AsaGuiada): SuperficiePronta[] {
  if (!p.superficies?.length) return [];
  const reta = { ...p, incidencia: 0, vertical: false }, m = montarAsa(reta, guiada && { ...guiada, lado: 1 });
  const { prontas, falhas } = prepararSuperficies(envoltoria(reta, m), p.superficies, inteira);
  if (falhas.length) throw new ErroEstrutura(falhas[0].motivo);
  const outra = prontas.find((s) => s.tipo.forma !== "articulada");
  if (outra) throw new ErroEstrutura(`A estrutura ainda não vale para ${outra.nome}: por enquanto, só para superfície articulada (aileron, elevon, profundor, leme e flap simples).`);
  return prontas;
}

/**
 * Ferramenta em malha. `mais` afasta o raio, as pontas e os planos (negativo encolhe). `porFora`: o arco sai circunscrito;
 * sem ele, inscrito. A abertura por fora e a móvel por dentro: a corda entre os nós nunca come a folga.
 * null = encolhida, não sobra nada.
 */
export function malhaDaFerramenta(k: OficinaMalha, s: SuperficiePronta, f: Ferramenta, mais: number, porFora: boolean): M | null {
  const { origem, a, e1, e2 } = s.eixo, [s0, s1] = f.secoes, [t0, t1] = f.t, cone = (s1.raio - s0.raio) / (t1 - t0);
  const engorda = mais * Math.hypot(1, cone), raioEm = (t: number) => s0.raio + cone * (t - t0) + engorda;
  let [de, ate] = [t0 - mais, t1 + mais];
  // encolhida e afilada: o oco acaba onde o nariz fica fino demais
  if (raioEm(de) < RAIO_MINIMO || raioEm(ate) < RAIO_MINIMO) {
    if (Math.max(raioEm(de), raioEm(ate)) <= RAIO_MINIMO) return null;
    const fim = t0 + (RAIO_MINIMO - engorda - s0.raio) / cone;
    if (cone > 0) de = fim; else ate = fim;
  }
  if (ate - de < 1) return null;
  const n = Math.max(12, Math.ceil(Math.PI / (2 * Math.acos(1 - Math.min(0.5, FLECHA / Math.max(raioEm(de), raioEm(ate)))))));
  const anel = (t: number): V3[] => {
    const r = raioEm(t), u = (t - t0) / (t1 - t0), passo = Math.PI / n, R = porFora ? r / Math.cos(passo / 2) : r;
    // de (0, −raio) a (0, +raio) pela frente; por fora, os nós ficam entre os pontos em que os lados tocam o círculo
    const nos = porFora ? Array.from({ length: n }, (_, i) => i + 0.5) : Array.from({ length: n - 1 }, (_, i) => i + 1);
    const arco = [[0, -r], ...nos.map((i) => [-R * Math.sin(i * passo), -R * Math.cos(i * passo)]), [0, r]];
    const atras = s0.atras.map(([x, y], i) => [x + (s1.atras[i][0] - x) * u, y + (s1.atras[i][1] - y) * u + Math.sign(y) * engorda]);
    return [...arco, ...atras].map(([x, y]) => origem.map((o, i) => o + a[i] * t + e1[i] * x + e2[i] * y) as V3);
  };
  return k.escopo((g) => {
    let m = k.deAneis([anel(de), anel(ate)]);
    for (const p of f.planos) m = g(m).trimByPlane(p.n as V3, p.d - mais);
    return m;
  });
}

/** Meia asa em casca com os recortes fechados, num sólido só. O devolvido é de quem chamou. */
export function asaComRecortes(k: OficinaMalha, p: PlanoDaParte, moveis: SuperficiePronta[]): M {
  if (!moveis.length) return malhaDaAsa(k, p);
  return k.escopo((g) => {
    const { furos, luvas } = cilindrosDosTubos(k, p);
    furos.forEach(g);
    luvas.forEach(g);
    const fora: M[] = [], cheios: M[] = [];
    for (const s of moveis) {
      const inicio = p.junta && p.junta.lado.max + p.folga;
      if (inicio !== undefined && s.vao[0] < inicio) throw new ErroEstrutura(`${maiuscula(s.nome)}: o recorte começa dentro da fuselagem. Comece o trecho a partir de ${mm(Math.ceil(inicio - s.vao[0] + s.sup.de))}.`);
      const a = g(malhaDaFerramenta(k, s, s.abertura, moveis.some((o) => o !== s && Math.min(Math.abs(o.sup.de - s.sup.ate), Math.abs(o.sup.ate - s.sup.de)) < 0.1) ? EMENDA : 0, true)!);
      if (luvas.some((l) => k.interferencia(l, a) > 1e-3)) throw new ErroEstrutura(`${maiuscula(s.nome)}: o tubo atravessa o recorte. Mude o tubo de lugar, encurte-o ou diminua a corda da superfície.`);
      fora.push(a);
      cheios.push(g(malhaDaFerramenta(k, s, s.abertura, p.parede, true)!));
    }
    return malhaDaAsa(k, p, { cheios, fora });
  });
}

export interface MovelPronta { corpo: M; macica: boolean; avisos: string[] }

/** A parte móvel, sem deflexão, no lugar dela na asa. `corpo` é de quem chamou. */
export function malhaDaMovel(k: OficinaMalha, p: PlanoDaParte, s: SuperficiePronta): MovelPronta {
  const f = p.forma;
  if (f.tipo !== "asa" || p.tipo !== "casca") throw new ErroEstrutura("Esta malha só vale para asa em casca com reforço.");
  return k.escopo((g) => {
    const cheia = g(g(peleDaAsa(k, f)).intersect(g(malhaDaFerramenta(k, s, s.movel, 0, false)!)));
    const dentro = malhaDaFerramenta(k, s, s.movel, -p.parede, false);
    if (dentro) {
      let vazio = g(g(ocoDaAsa(k, f, p.ocos, { em: () => p.parede, quebras: [] })).intersect(g(dentro)));
      const placas = p.itens.flatMap((i) => (i.tipo === "nervura" ? [g(placaDaNervura(k, f, i))] : []));
      if (placas.length) vazio = g(vazio.subtract(g(k.unir(placas))));
      vazio = g(k.semRestos(vazio, CELULA_MINIMA));
      if (vazio.volume() > CELULA_MINIMA) return { corpo: cheia.subtract(vazio), macica: false, avisos: [] };
    }
    return { corpo: cheia, macica: true, avisos: [`${maiuscula(s.nome)}: sai em peça maciça, porque não cabe oco com parede de ${mm(p.parede)}.`] };
  });
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
