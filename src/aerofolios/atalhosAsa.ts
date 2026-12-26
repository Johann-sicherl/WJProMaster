// Atalhos da Asa (docs/funcional/aerofolios.md §7.1): "Distribuir torção" e as plantas prontas. Conta pura, sem DOM.
// Só preenchem a tabela de estações: tudo continua editável depois. O eixo da torção não muda.

import type { EstacaoAsa, ParamAsa } from "../model";
import { idEstacao, converterModo, planta } from "./asa";

const rad = (g: number) => (g * Math.PI) / 180;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/**
 * Torção em linha reta entre a raiz e a ponta, pela posição na envergadura. `posicoes` é a de cada estação
 * (a última é a ponta; na asa guiada ela é onde as curvas acabam, e o resto é cortado nela).
 */
export function distribuirTorcao(posicoes: number[], raiz: number, ponta: number): number[] {
  const z0 = posicoes[0], L = posicoes[posicoes.length - 1] - z0, n = posicoes.length - 1;
  return posicoes.map((z, i) => {
    if (!i) return r4(raiz);
    if (i === n) return r4(ponta);
    const t = L > 0 ? Math.min(1, Math.max(0, (z - z0) / L)) : 0;
    return r4(raiz + (ponta - raiz) * t);
  });
}

export const PLANTAS = [
  ["retangular", "Retangular"],
  ["trapezoidal", "Trapezoidal"],
  ["reta-afilada", "Reta + afilada"],
  ["eliptica", "Elíptica"],
  ["enflechada", "Enflechada"],
  ["delta", "Delta"],
] as const;
export type TipoPlanta = (typeof PLANTAS)[number][0];

export interface ParamPlanta {
  tipo: TipoPlanta;
  /** mm da raiz à ponta */
  comprimento: number;
  cordaRaiz: number;
  cordaPonta: number;
  /** ° no 1/4 da corda (nas plantas que o usam) */
  enflechamento: number;
  /** % do comprimento onde a parte reta acaba (reta + afilada) */
  quebra: number;
  /** estações da elíptica */
  estacoes: number;
}

export const ELIPSE_MIN = 8, ELIPSE_MAX = 40;

/** Os campos que cada planta pede, na ordem do painel. */
export const CAMPOS_PLANTA: Record<TipoPlanta, Exclude<keyof ParamPlanta, "tipo">[]> = {
  retangular: ["comprimento", "cordaRaiz"],
  trapezoidal: ["comprimento", "cordaRaiz", "cordaPonta", "enflechamento"],
  "reta-afilada": ["comprimento", "cordaRaiz", "cordaPonta", "quebra", "enflechamento"],
  eliptica: ["comprimento", "cordaRaiz", "cordaPonta", "estacoes"],
  enflechada: ["comprimento", "cordaRaiz", "cordaPonta", "enflechamento"],
  delta: ["comprimento", "cordaRaiz", "cordaPonta"],
};

/** Valores de partida: os da asa atual (ou uma proporção dela). */
export function plantaPadrao(asa: ParamAsa, tipo: TipoPlanta): ParamPlanta {
  const e = asa.estacoes, raiz = e[0].corda, ponta = e[e.length - 1].corda;
  const curta = tipo === "eliptica" ? 0.2 : tipo === "delta" ? 0.1 : 0;
  return {
    tipo,
    comprimento: e[e.length - 1].posicao,
    cordaRaiz: raiz,
    cordaPonta: curta ? r4(raiz * curta) : tipo === "retangular" ? raiz : ponta < raiz ? ponta : r4(raiz * 0.6),
    enflechamento: tipo === "enflechada" ? 25 : 0,
    quebra: 50,
    estacoes: 10,
  };
}

/** Explica o que impede a planta, ou null. */
export function conferirPlanta(p: ParamPlanta): string | null {
  const falta = CAMPOS_PLANTA[p.tipo].find((c) => !Number.isFinite(p[c]));
  if (falta) return "Preencha todos os campos da planta.";
  if (!(p.comprimento > 0)) return "O comprimento precisa ser maior que zero.";
  if (!(p.cordaRaiz > 0) || (p.tipo !== "retangular" && !(p.cordaPonta > 0))) return "As cordas precisam ser maiores que zero.";
  if (p.tipo === "eliptica") {
    if (!(p.cordaPonta < p.cordaRaiz)) return "Na elíptica, a corda da ponta precisa ser menor que a da raiz.";
    if (p.estacoes < ELIPSE_MIN || p.estacoes > ELIPSE_MAX) return `A elíptica usa de ${ELIPSE_MIN} a ${ELIPSE_MAX} estações.`;
  }
  if (p.tipo === "delta" && !(p.cordaPonta < p.cordaRaiz)) return "No delta, a corda da ponta precisa ser menor que a da raiz.";
  if (p.tipo === "reta-afilada" && !(p.quebra >= 1 && p.quebra <= 99)) return "A quebra fica entre 1 % e 99 % do comprimento.";
  if (CAMPOS_PLANTA[p.tipo].includes("enflechamento") && !(Math.abs(p.enflechamento) < 80)) return "O enflechamento precisa ficar entre −80° e 80°.";
  return null;
}

interface LugarPlanta {
  z: number;
  corda: number;
  recuo: number;
}

/** Onde fica cada estação da planta: posição, corda e recuo do bordo de ataque. */
export function lugaresDaPlanta(p: ParamPlanta): LugarPlanta[] {
  const { comprimento: L, cordaRaiz: cr } = p, tan = Math.tan(rad(p.enflechamento));
  // bordo de ataque com o 1/4 da corda em reta, a partir de `z0`
  const quarto = (z: number, c: number, z0 = 0) => cr / 4 + (z - z0) * tan - c / 4;
  const at = (z: number, corda: number, recuo: number): LugarPlanta => ({ z: r4(z), corda: r4(corda), recuo: r4(recuo) });
  if (p.tipo === "retangular") return [at(0, cr, 0), at(L, cr, 0)];
  if (p.tipo === "trapezoidal" || p.tipo === "enflechada") return [at(0, cr, 0), at(L, p.cordaPonta, quarto(L, p.cordaPonta))];
  if (p.tipo === "delta") return [at(0, cr, 0), at(L, p.cordaPonta, cr - p.cordaPonta)]; // bordo de fuga reto
  if (p.tipo === "reta-afilada") {
    const zb = (L * p.quebra) / 100;
    return [at(0, cr, 0), at(zb, cr, 0), at(L, p.cordaPonta, quarto(L, p.cordaPonta, zb))];
  }
  // elíptica: corda = cr·√(1−η²), parando na η em que ela vale a da ponta; estações mais juntas perto da ponta
  const n = Math.round(p.estacoes), fim = Math.sqrt(1 - (p.cordaPonta / cr) ** 2);
  return Array.from({ length: n }, (_, i) => {
    const t = Math.sin(((i / (n - 1)) * Math.PI) / 2), c = i === n - 1 ? p.cordaPonta : cr * Math.sqrt(1 - (t * fim) ** 2);
    return at(L * t, c, i ? cr / 4 - c / 4 : 0);
  });
}

export interface TabelaPlanta {
  estacoes: EstacaoAsa[];
  /** para cada estação nova, a antiga de onde vêm torção, eixo, espessura e perfil (só raiz e ponta) */
  origem: (number | undefined)[];
}

/**
 * Tabela nova da planta. A raiz e a ponta continuam as mesmas estações (mesmo id: as faces nomeadas e os filetes
 * seguem), com perfil, torção, eixo e espessura; as do meio recebem o perfil da raiz e a torção e a espessura
 * em linha reta entre as duas. O diedro mantém a inclinação atual, da raiz à ponta.
 */
export function tabelaDaPlanta(asa: ParamAsa, p: ParamPlanta): TabelaPlanta {
  const lugares = lugaresDaPlanta(p), velhas = asa.estacoes, n = lugares.length - 1;
  const raiz = velhas[0], ponta = velhas[velhas.length - 1], antes = planta(asa);
  const topo = antes[antes.length - 1], inclina = topo.z > 0 ? topo.y / topo.z : 0;
  const origem = lugares.map((_, i) => (i === 0 ? 0 : i === n ? velhas.length - 1 : undefined));
  const usados = new Set([raiz.id, ponta.id]), meio = velhas.slice(1, -1).map((e) => e.id);
  const estacoes: EstacaoAsa[] = [];
  let novo = idEstacao(velhas);
  lugares.forEach((l, i) => {
    const base = i === n ? ponta : raiz;
    const t = l.z / lugares[n].z, entre = (a: number, b: number) => r4(a + (b - a) * t);
    let id = i === 0 ? raiz.id : i === n ? ponta.id : 0;
    if (!id) {
      id = meio.shift() ?? novo++;
      while (usados.has(id)) id = meio.shift() ?? novo++;
      usados.add(id);
    }
    estacoes.push({
      ...base, id, posicao: l.z, corda: l.corda, recuo: l.recuo, enflechamento: 0, altura: i ? r4(inclina * l.z) : 0, diedro: 0,
      ...(i && i < n ? { torcao: entre(raiz.torcao, ponta.torcao), eixoTorcao: entre(raiz.eixoTorcao, ponta.eixoTorcao), espessura: entre(raiz.espessura, ponta.espessura) } : {}),
    });
  });
  // a tabela nasce em altura: sai na medida de diedro que a asa já usa, sem mudar a forma
  if (asa.modoDiedro !== "altura") converterModo({ estacoes, modoEnflechamento: "recuo", modoDiedro: "altura" } as unknown as ParamAsa, "modoDiedro", asa.modoDiedro);
  return { estacoes, origem };
}
