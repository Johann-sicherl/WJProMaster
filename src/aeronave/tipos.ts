// Aeronave — contrato de tipos (docs/funcional/aeronave.md §4.2). As fatias A2 a A12 partem daqui: mudou um campo,
// mudar o §4.2 junto.
// Sistema da aeronave = o da peça: X para trás (ataque → fuga), Y para cima, Z na envergadura.

import type { FeatureBase, PerfilEsboco } from "../model";
import type { DadosAssistente } from "./dadosAssistente";

/**
 * Posição da parte na aeronave: gira em torno do eixo X local e depois desloca (mm). Corpo rígido, aplicado à parte
 * pronta e antes de nomear as faces (src/kernel/pose.ts); sem pose, a parte fica onde nasce.
 */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** ° em torno de X, levando a envergadura (+Z) para cima (+Y): 90 = deriva, 35 = meia cauda em V */
  giro: number;
}

/** Grupo na árvore da Peça; as partes apontam para o `id` dele. Não tem geometria própria. */
export interface FeatureAeronave extends FeatureBase {
  tipo: "aeronave";
  carenagemAutomatica: boolean;
  /** partes em corpos separados até exportar ou medir a massa, ou unidas sempre */
  unir: "aoExportar" | "sempre";
  /** o que o Assistente de aeronave usou, para os números serem refeitos a cada edição (src/aeronave/dadosAssistente.ts) */
  assistente?: DadosAssistente;
  /** junções cuja carenagem foi excluída (`parDaJuncao`): a automática não as cria de novo */
  semCarenagem?: string[];
}

export type PapelAsa = "asa" | "estabilizador" | "deriva" | "v";

export type FormaWinglet = "vertical" | "inclinado" | "curvo" | "paraBaixo" | "duplo" | "placa" | "pontaEnflechada" | "pontaCurvada" | "penas" | "anel";

/** Sai da ponta da asa, no sistema local dela (antes da pose). Medidas em mm e °. */
export interface Winglet {
  forma: FormaWinglet;
  altura: number;
  /** ° do plano da asa: 90 = em pé, negativo = para baixo */
  inclinacao: number;
  /** raio da curva entre a asa e o winglet; menor que a meia espessura é recusado */
  raio: number;
  enflechamento: number;
  cordaPonta: number;
  torcao: number;
  /** `id` em `perfis` da asa */
  perfil: number;
  /** lâmina de baixo do winglet duplo */
  baixo?: { altura: number; inclinacao: number };
  /** espessura da chapa (mm); só na placa de ponta */
  espessura?: number;
}

export type TipoSuperficie =
  | "aileron" | "flap" | "flapBipartido" | "flapFenda" | "flapFowler" | "slot" | "slat" | "freio" | "profundor" | "leme" | "movelV";

/** Superfície da asa, no sistema local dela (antes da pose). */
export interface Superficie {
  /** fixo enquanto existir: dá nome às faces */
  id: number;
  tipo: TipoSuperficie;
  /** trecho na envergadura, mm desde a raiz */
  de: number;
  ate: number;
  /** % da corda */
  corda: number;
  /** freio: % da corda em que fica a articulação; ausente = 60. As outras articulam em 100 − `corda` */
  posicao?: number;
  /** mm */
  folga: number;
  /** °; positivo = bordo de fuga para baixo; no freio, positivo = aberto para cima */
  deflexao: number;
  /** mm: Fowler e slat; ausente = calculado */
  avanco?: number;
  descida?: number;
  /** asa inteira ou com `espelhar`: o outro lado deflete igual (flap) ou ao contrário (aileron); freio e bipartido ao contrário = o outro lado fechado */
  ladoOposto: "igual" | "contrario";
}

/** Campos opcionais da Asa (`ParamAsa`): sem eles, a asa sai igual à de antes da Aeronave. */
export interface AsaNaAeronave {
  /** `id` do recurso "aeronave" */
  aeronave?: string;
  papel?: PapelAsa;
  pose?: Pose;
  /**
   * Repete a asa já posicionada do outro lado do plano Z = 0 da aeronave (com `inteira` = false): cauda em V,
   * derivas gêmeas. Sai um conjunto de dois corpos separados (`corposDaAsa`, src/kernel/asa.ts).
   */
  espelhar?: boolean;
  winglet?: Winglet;
  superficies?: Superficie[];
}

export interface SecaoFuselagem {
  id: number;
  x: number;
  altura: number;
  largura: number;
  centroY: number;
  /** 0 = elipse, 100 = quase retangular */
  canto: number;
}

export interface FeatureFuselagem extends FeatureBase {
  tipo: "fuselagem";
  aeronave: string;
  pose: Pose;
  /** outra igual do outro lado do plano Z = 0 (dois booms) */
  espelhar: boolean;
  modo: "secoes" | "extrusao" | "revolucao";
  secoes: SecaoFuselagem[];
  /** revolução: só simétrico */
  perfil?: PerfilEsboco;
  comprimento?: number;
  diametro?: number;
  /** revolução: true = comprimento e diâmetro independentes; ausente = um acompanha o outro pela proporção do perfil */
  diametroLivre?: boolean;
  /** extrusão: `id` do esboço */
  esboco?: string;
}

/** Peça de transição entre uma asa (ou cauda) e uma fuselagem do mesmo grupo. */
export interface FeatureCarenagem extends FeatureBase {
  tipo: "carenagem";
  aeronave: string;
  asa: string;
  fuselagem: string;
  /** mm; com `automatica`, fica guardado e sem uso, como a cauda */
  raio: number;
  /** mm que ela segue atrás do bordo de fuga */
  cauda: number;
  /** tamanho pela corda, diminuindo até caber */
  automatica: boolean;
}
