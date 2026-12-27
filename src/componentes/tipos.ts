// Contrato da base de componentes de aeromodelo (docs/global/componentes-aeromodelo.md §1.1). Só tipos.

export type Categoria =
  | "servo" | "motorEletrico" | "esc" | "bateria" | "receptor" | "helice" | "braco" | "horn"  // 1ª leva
  | "motorCombustao" | "turbina";                                                             // 2ª leva

/** De onde o número veio. "medido" = pelo Johann ou por nós na peça; "calculado" e "estimado" dizem a conta em `nota`. */
export type TipoDado = "catalogo" | "medido" | "ensaio" | "simulacao" | "calculado" | "estimado";

export interface Fonte {
  id: number;
  especie: "pagina" | "catalogo" | "manual" | "desenho" | "baseAberta" | "medicao";
  titulo: string;
  url?: string;
  /** AAAA-MM-DD em que a página foi lida */
  data: string;
  oficial: boolean;
  /** só para base aberta: "CC BY 4.0" e o crédito */
  licenca?: string;
}

/** V, A, RPM, m/s, °C, células; `avanco` = J da hélice (adimensional); `tempo` em s (corrente de pico por 10 s). */
export type Condicao = Partial<Record<"tensao" | "corrente" | "rotacao" | "velocidade" | "temperatura" | "celulas" | "avanco" | "tempo", number>> & { helice?: string };
export type ChaveCondicao = keyof Condicao;

/** Um valor com origem. `v` sempre na unidade do campo (`CAMPOS`). */
export interface Valor<T = number> {
  v: T;
  /** `id` em `fontes`; a data do valor é a da fonte */
  f: number;
  t: TipoDado;
  /** como estava escrito na fonte: "2.4 in" */
  orig?: string;
  /** mostra "≈" */
  aprox?: true;
  cond?: Condicao;
  nota?: string;
  /** outra fonte que discorda; a tela mostra as duas */
  diverge?: { v: T; f: number }[];
}

/** Sem a chave = sem dado. "na" = não se aplica. Lista = um valor por condição (torque em 4,8 V e em 6 V). */
export type Parametro = Valor | Valor<string> | Valor<boolean> | Valor[] | "na";

/** Furos no sistema local do gerador (§2.1), mm. */
export interface Furo { x: number; y: number; z: number; d: number; rosca?: string; uso: "fixacao" | "acionamento" | "eixo" }

export interface Registro {
  /** "servo:fabricante:modelo:revisao", minúsculo e sem acento; nunca muda nem é reaproveitado */
  id: string;
  categoria: Categoria;
  /** variante do gerador: "outrunner", "bracoDuplo"… */
  forma: string;
  fabricante: string;
  modelo: string;
  codigo?: string;
  situacao?: "emLinha" | "foraDeLinha";
  estado: "rascunho" | "conferido" | "divergente";
  /** muda a cada correção; o motivo fica em `historico` */
  revisao: number;
  historico?: { revisao: number; data: string; motivo: string }[];
  fontes: Fonte[];
  /** chaves de `CAMPOS[categoria]` */
  p: Record<string, Parametro>;
  furos?: Valor<Furo[]>;
}

export interface ArquivoDaBase { formato: "wjcomponentes"; versao: 1; categoria: Categoria; data: string; registros: Registro[] }

export interface Campo {
  rotulo: string;
  unidade: string;
  grupo: "medidas" | "fixacao" | "eletrica" | "desempenho" | "material" | "outros";
  /** `forma` = sem ele o componente não pode ser desenhado; `apoio` = sem ele não há amparo */
  exige?: "forma" | "apoio";
  filtro?: "faixa" | "lista";
  /** ausente = número; "texto" com vários itens usa "; " entre eles */
  valor?: "texto" | "logico";
  /** textos esperados; fora deles a conferência só avisa */
  opcoes?: string[];
  /** ausente = só número maior que zero */
  aceita?: "zero" | "negativo";
  /** condições sem as quais o valor é recusado; uma lista dentro da lista = basta uma delas */
  condicao?: (ChaveCondicao | ChaveCondicao[])[];
  /** condições que faltando só geram aviso */
  condicaoSugerida?: ChaveCondicao[];
}

export type V3 = [number, number, number];
/** Caixa orientada, no sistema local. */
export interface Bloco { centro: V3; meia: V3; giro?: V3; que: "corpo" | "folga" | "varredura" }

/** O que o amparo e os avisos precisam. Calculado do registro, nunca digitado na base. */
export interface Apoio {
  blocos: Bloco[];
  furos: Furo[];
  /** face que encosta no apoio */
  assento: { ponto: V3; normal: V3 };
  /** por onde o componente entra e sai do berço, e quanto precisa de caminho livre */
  acesso: { direcao: V3; curso: number };
  saidas: { que: "fio" | "braco" | "eixo" | "ar"; ponto: V3; direcao: V3; largura: number; altura: number }[];
  cargas: { que: "empuxo" | "torque" | "peso" | "haste"; direcao: V3; ponto: V3 }[];
  /** medidas que não tinham fonte e saíram de proporção de desenho: com alguma de fixação aqui, o amparo é recusado */
  ilustrativas: string[];
  podeFicarFora: boolean;
}
