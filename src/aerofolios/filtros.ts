// Aerofólios — filtros, ordenação, favoritos/recentes e atalhos "Escolher pela necessidade" (puro).
// Comportamento: docs/funcional/aerofolios.md §5.

import type { ItemIndice } from "./catalogo";
import type { Familia } from "./grandezas";

export interface Filtros {
  nome: string;
  familia: Familia | "";
  /** % da corda; null = sem limite */
  espMin: number | null;
  espMax: number | null;
  /** módulo do arqueamento, % da corda */
  arqMin: number | null;
  arqMax: number | null;
  soSimetricos: boolean;
  /** espessura mínima do bordo de fuga, em mm na corda da condição de voo; 0 = desligado */
  bfMinMm: number;
  favoritos: boolean;
  recentes: boolean;
}

export const filtrosVazios = (): Filtros => ({
  nome: "", familia: "", espMin: null, espMax: null, arqMin: null, arqMax: null,
  soSimetricos: false, bfMinMm: 0, favoritos: false, recentes: false,
});

export type Ordem = "nome" | "espessura" | "arqueamento";

export interface Contexto {
  favoritos: ReadonlySet<string>;
  recentes: readonly string[];
  cordaMm: number;
}

/** Sem acentos, caixa, espaço, hífen e sublinhado: "naca2412" acha "NACA 2412". */
export const chaveDeBusca = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s_-]+/g, "");

const chaves = new WeakMap<ItemIndice, string>();
const chaveDoItem = (i: ItemIndice) => {
  let k = chaves.get(i);
  if (k === undefined) chaves.set(i, (k = chaveDeBusca(i.nome)));
  return k;
};

const comparador = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

const EPS = 1e-9;
/** Os filtros comparam o valor como a tela mostra (1 casa): 11,998 % e 12,004 % são "12,0". */
export const comoNaTela = (v: number) => Math.round(v * 10) / 10;

export function filtrar(itens: readonly ItemIndice[], f: Filtros, ctx: Contexto, ordem: Ordem = "nome", decrescente = false): ItemIndice[] {
  const nome = chaveDeBusca(f.nome);
  const recentes = f.recentes ? new Set(ctx.recentes) : null;
  const r = itens.filter((i) => {
    const g = i.grandezas;
    const esp = comoNaTela(g.espessura), arq = comoNaTela(Math.abs(g.arqueamento));
    return (
      (!nome || chaveDoItem(i).includes(nome)) &&
      (!f.familia || i.familia === f.familia) &&
      (f.espMin === null || esp >= f.espMin - EPS) &&
      (f.espMax === null || esp <= f.espMax + EPS) &&
      (f.arqMin === null || arq >= f.arqMin - EPS) &&
      (f.arqMax === null || arq <= f.arqMax + EPS) &&
      (!f.soSimetricos || g.simetrico) &&
      (!(f.bfMinMm > 0) || (g.bordoFuga / 100) * ctx.cordaMm >= f.bfMinMm - EPS) &&
      (!f.favoritos || ctx.favoritos.has(i.id)) &&
      (!recentes || recentes.has(i.id))
    );
  });
  const porNome = (a: ItemIndice, b: ItemIndice) => comparador.compare(a.nome, b.nome);
  const valor = ordem === "espessura" ? (i: ItemIndice) => i.grandezas.espessura : ordem === "arqueamento" ? (i: ItemIndice) => Math.abs(i.grandezas.arqueamento) : null;
  const sinal = decrescente ? -1 : 1;
  return r.sort(valor ? (a, b) => sinal * (valor(a) - valor(b)) || porNome(a, b) : (a, b) => sinal * porNome(a, b));
}

export const MAXIMO_RECENTES = 12;

/** O id vai para o começo da lista, sem repetir. */
export const comRecente = (recentes: readonly string[], id: string): string[] => [id, ...recentes.filter((r) => r !== id)].slice(0, MAXIMO_RECENTES);

export interface Atalho {
  id: string;
  rotulo: string;
  /** só preenche filtros e ordenação (sempre editáveis) */
  filtros: Partial<Filtros>;
  ordem?: Ordem;
  /** o critério principal depende das polares, que ainda não existem */
  aviso?: string;
}

export const DICA_ATALHOS = "Ponto de partida para aeromodelo";

export const ATALHOS_NECESSIDADE: Atalho[] = [
  { id: "treinador", rotulo: "Treinador / voo lento", filtros: { espMin: 12, espMax: 16 }, aviso: "Cl máximo alto chega com as polares; por enquanto só a espessura 12–16 %." },
  { id: "planador", rotulo: "Planador", filtros: {}, aviso: "Melhor Cl/Cd chega com as polares; nenhum filtro geométrico aplicado." },
  { id: "acrobatico", rotulo: "Acrobático", filtros: { soSimetricos: true, espMin: 10, espMax: 15 } },
  { id: "velocidade", rotulo: "Velocidade", filtros: { espMin: 6, espMax: 10 }, ordem: "espessura", aviso: "Cd baixo em Cl pequeno chega com as polares; por enquanto só a espessura 6–10 %." },
  { id: "asa-voadora", rotulo: "Asa voadora", filtros: {}, aviso: "Cm próximo de zero chega com as polares; nenhum filtro geométrico aplicado." },
  { id: "empenagem", rotulo: "Empenagem", filtros: { soSimetricos: true, espMin: 6, espMax: 10 } },
  { id: "carenagem", rotulo: "Carenagem / corpo", filtros: { soSimetricos: true } },
];

/** Começa do zero (favoritos/recentes e o nome também saem) e aplica a parte geométrica do atalho. */
export const aplicarAtalho = (a: Atalho): Filtros => ({ ...filtrosVazios(), ...a.filtros });
