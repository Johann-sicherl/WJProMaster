// Amparo dos componentes: contrato entre o plano (plano.ts) e as malhas (B10a, B10b e B13).
// docs/global/componentes-aeromodelo.md §5 e §5.8. Medidas em mm, no sistema da FORMA da parte (eixo X na fuselagem, Z na asa).

import type { Caixa } from "../../../componentes/avisos";
import type { Lado, Lugar } from "../../../componentes/lugar";
import type { Apoio, Registro, V3 } from "../../../componentes/tipos";
import type { ParteImpressa } from "../cortes";

export type TipoAmparo = "bercoServo" | "paredeDeFogo" | "nacele" | "bandejaBateria" | "bandejaEsc" | "apoioReceptor";
export type Ligar = "casca" | "caverna" | "nervura" | "longarina";
export type Fixacao = "parafuso" | "inserto" | "cinta";

/** Em `EstruturaDaParte.amparos` (B11): só o que foi mexido à mão. O resto sai da regra. */
export interface AjusteAmparo {
  componente: string;
  /** 1 = original, −1 = espelho; ausente = os dois */
  lado?: 1 | -1;
  ligar?: Ligar;
  /** mm por lado em volta do componente */
  folga?: number;
  /** mm; na parede de fogo, a espessura da placa */
  parede?: number;
  fixacao?: Fixacao;
  /** Ø (mm) de todos os furos de fixação, como o furo guia do parafuso do servo; ausente = passante, pela ficha */
  furo?: number;
  /** medidas do fabricante do inserto (mm) */
  inserto?: { diametro: number; profundidade: number };
  suprimido?: boolean;
}

/** Uma unidade física presa à parte. */
export interface ComponenteAmparado {
  componente: string;
  lado: Lado;
  nome: string;
  ficha: Registro;
  /** o da receita dessa ficha */
  apoio: Apoio;
  /** componente → parte, no sistema da PEÇA (como `FeatureComponente.pose` com `em`) */
  lugar: Lugar;
}

/** Um lugar em que o amparo pode se prender. */
export interface Candidato {
  ligar: Ligar;
  /** item do plano da parte ("caverna:2", "nervura+:3") ou "tubo:1"; ausente na casca */
  id?: string;
  /** caverna e nervura: de que lado do amparo ela está, ao longo do eixo da parte */
  sentido?: 1 | -1;
  /** do amparo até a face da estrutura; na casca, o par mais afastado da linha */
  de: V3;
  ate: V3;
  /** mm; na casca, a maior ao longo da linha */
  distancia: number;
  /** casca: a linha contínua em que a perna corre, do lado do amparo e do lado da pele. Parede de fogo: a volta toda */
  linha?: { de: V3; ate: V3 }[];
}

export interface FuroDoAmparo {
  /** na face em que o componente encosta */
  ponto: V3;
  /** para dentro do amparo, unitária */
  direcao: V3;
  /** mm, já com o acréscimo de impressão */
  diametro: number;
  /** mm; ausente = passante */
  profundidade?: number;
  uso: "fixacao" | "eixo";
}

export interface PlanoDoAmparo {
  componente: string;
  lado: Lado;
  nome: string;
  tipo: TipoAmparo;
  /** componente → forma */
  lugar: Lugar;
  /** `normal` aponta do amparo para o componente */
  assento: { ponto: V3; normal: V3 };
  /** mm por lado */
  folga: number;
  /** parede em volta do componente; na parede de fogo, a placa */
  parede: number;
  fixacao: Fixacao;
  /** material atrás do assento. `eixos` = [normal, u, v]. Parede de fogo: a caixa em volta da seção, que a malha recorta */
  base: Caixa;
  /** base, componente e parede em volta: o que o amparo pode ocupar, sem as pernas */
  envelope: Caixa;
  /** a subtrair: corpo com a folga (sem folga na face do assento) */
  vaos: Caixa[];
  /** cabos, conectores e ar: sem material do amparo */
  livres: Caixa[];
  furos: FuroDoAmparo[];
  passagens: Apoio["saidas"];
  /** corpo mais o caminho de saída */
  retirada: Caixa[];
  /** o caminho de saída atravessa a pele: falta uma tampa */
  tampa: boolean;
  /** parede de fogo: mm por lado que a placa encolhe, além da folga, para entrar pela luva da emenda; o batente cresce igual. Nos outros, 0 */
  recuo: number;
  /** batente na frente (bateria) ou onde a placa encosta (parede de fogo). `direcao`: do amparo para ele */
  batente: { direcao: V3; comprimento: number; altura: number } | null;
  /** todos os achados, do mais perto ao mais longe */
  candidatos: Candidato[];
  /** os que valem */
  ligacoes: Candidato[];
  /** trecho do eixo da parte em que não pode haver corte; o corte ainda fica `LONGE_DO_AMPARO` mm além dele */
  faixa: [number, number];
  avisos: string[];
}

export interface FalhaDoAmparo { componente: string; lado: Lado; nome: string; motivo: string }

export interface PlanoDosAmparos {
  amparos: PlanoDoAmparo[];
  /** a falha de um não derruba a parte nem os outros */
  falhas: FalhaDoAmparo[];
  /** substituem os do plano da parte */
  cortes: number[];
  partes: ParteImpressa[];
  avisos: string[];
}
