// Estrutura da Aeronave: contrato de tipos (docs/funcional/estrutura-aeronave.md §4.3). As fatias E2 a E10 partem daqui:
// mudou um campo, mudar o §4.3 junto. O recurso só entra em `Feature` (src/model.ts) na E6.

import type { FeatureBase } from "../../model";
import type { AjusteAmparo } from "./amparo/tipos";

export type TipoEstrutura = "casca" | "semimonocoque" | "trelica";

/** Um por Aeronave, na árvore depois das partes. Não muda a forma: lê as partes e gera corpos próprios. */
export interface FeatureEstrutura extends FeatureBase {
  tipo: "estrutura";
  aeronave: string;
  tipoEstrutura: TipoEstrutura;
  /** `id` da máquina do WJSlicer3D: dá a mesa e a altura */
  impressora: string;
  /** largura do filete (mm) */
  filete: number;
  /** parede = paredes × filete */
  paredes: 1 | 2 | 3;
  /** encaixe entre partes, mm por lado */
  folga: number;
  /** g; só para o aviso e a longarina */
  massaTotal?: number;
  /** só para a longarina */
  fatorCarga?: number;
  /** junta desmontável da asa principal com a fuselagem; ausente = sem junta */
  junta?: JuntaEstrutura;
  partes: EstruturaDaParte[];
}

export interface EstruturaDaParte {
  /** `id` da asa ou fuselagem */
  parte: string;
  /** ausente = o da aeronave */
  tipoEstrutura?: TipoEstrutura;
  /** mm; ausente = pela regra */
  passo?: number;
  /** mm: faixa da nervura (fuselagem), caverna e reforçador */
  altura?: number;
  /** só o que foi mexido à mão */
  itens: ItemEstrutura[];
  /** vazio = automático */
  cortes: Marca[];
  tubos: TuboEstrutura[];
  aberturas: AberturaEstrutura[];
  /** amparos mexidos à mão; ausente = tudo automático */
  amparos?: AjusteAmparo[];
}

export interface TuboEstrutura {
  id: number;
  diametro: number;
  /** mm por lado */
  folga: number;
  /** % da corda */
  corda: number;
  /** alcance, % da meia envergadura */
  ate: number;
}

/** Tubo reto que atravessa a fuselagem e um parafuso por lado (§10.11). */
export interface JuntaEstrutura {
  /** `ate` = alcance em cada meia asa, % da meia envergadura */
  tubo: TuboEstrutura;
  /** % da corda; ausente = pela regra */
  cordaDoParafuso?: number;
}

export interface AberturaEstrutura {
  id: number;
  em: Marca;
  lado: "cima" | "baixo" | "esquerda" | "direita";
  forma: "retangulo" | "circulo";
  comprimento: number;
  largura: number;
  reforco: number;
}

/** Posição ao longo da parte. `fracao` (0 a 1 do comprimento) acompanha a forma; `mm`, medidos do começo dela, fica no lugar. */
export type Marca = { id: number; modo: "fracao" | "mm"; valor: number };
export type ItemEstrutura = { id: string; em?: Marca; espessura?: number; suprimido?: boolean };
