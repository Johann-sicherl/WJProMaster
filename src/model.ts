// Modelo paramétrico: a peça é uma lista ordenada de features (árvore de histórico).
// Regenerar = executar as features em ordem a partir do zero.
// Especificação campo a campo de cada comando: docs/funcional/.

export type Plano = "XY" | "XZ" | "YZ";

/** Planos de referência com nomes de vista (Y para cima). */
/** Y para cima (como nos CADs profissionais): Frontal = XY, Superior = XZ, Lateral = YZ. */
export const NOME_PLANO: Record<Plano, string> = { XY: "Frontal", XZ: "Superior", YZ: "Lateral" };

import { lerPose, lerSuperficies, lerWinglet } from "./aeronave/grupo";
import { secoesDoModelo } from "./aeronave/fuselagem";
import type { AsaNaAeronave, FeatureAeronave, FeatureCarenagem, FeatureFuselagem } from "./aeronave/tipos";
import type { FeatureEstrutura } from "./aeronave/estrutura/tipos";
import { estruturaNeutra, lerEstrutura } from "./aeronave/estrutura/regras";
import type { PoseLivre } from "./componentes/lugar";
import { componenteNeutro, lerComponente, lerFichas } from "./componentes/recurso";
import type { Registro } from "./componentes/tipos";
import { contarTriangulosStl, LIMITE_TRIANGULOS_SOLIDO } from "./kernel/stl";
import type { Configuracao } from "./configuracoes";
import { EIXO_TORCAO, paramAsaPadrao } from "./aerofolios/asa";

export type Vec3 = [number, number, number];

export type Perfil =
  | { tipo: "retangulo"; largura: number; altura: number; raioCanto: number }
  | { tipo: "circulo"; diametro: number }
  | { tipo: "poligono"; lados: number; diametro: number };

export interface FeatureBase {
  id: string;
  nome: string;
  suprimida: boolean;
}

// ---------- referências a geometria ----------
// Faces/arestas da peça têm NOME PERSISTENTE pela história (src/kernel/nomes.ts): face = recurso +
// entidade do esboço que a gerou (ou início/fim da extrusão); aresta = par de faces. A "assinatura"
// geométrica fica de reserva (faces sem nome, como as de STEP importado) e para desempatar.

export interface AssinaturaFace {
  geom: "plano" | "cilindro" | "cone" | "esfera" | "outra";
  centro: Vec3;
  area: number;
  normal?: Vec3; // plano: normal para fora
  eixo?: Vec3; // cilindro/cone: direção do eixo
  pontoEixo?: Vec3;
  raio?: number;
  /** nome persistente: `<id do recurso>:<id da entidade do esboço | inicio | fim | fim2>`; na Asa, extradorso2, fuga2, ponta… */
  nome?: string;
}

export interface AssinaturaAresta {
  geom: "linha" | "circulo" | "outra";
  meio: Vec3;
  a: Vec3;
  b: Vec3;
  comprimento: number;
  centro?: Vec3; // círculo
  eixo?: Vec3;
  raio?: number;
  /** nome persistente: os nomes (ordenados) das duas faces que se encontram na aresta */
  nome?: [string, string];
}

/**
 * Referências a geometria. `ctx` = a entidade é de OUTRO componente da montagem (escolhida ao
 * editar a peça em contexto): a assinatura guarda a geometria já no sistema da peça; o kernel usa
 * essa geometria (não procura na própria peça) e ela só se atualiza na edição em contexto.
 */
export type Referencia =
  | { tipo: "face"; ass: AssinaturaFace; ctx?: string }
  | { tipo: "aresta"; ass: AssinaturaAresta; ctx?: string }
  | { tipo: "vertice"; p: Vec3; ctx?: string }
  /** Plano principal (XY/XZ/YZ) ou recurso de plano de referência (id). */
  | { tipo: "plano"; id: string }
  /** Eixo principal (X/Y/Z) ou recurso de eixo de referência (id). */
  | { tipo: "eixo"; id: string }
  | { tipo: "esboco"; id: string }
  /** Linha de um esboço (eixo de revolução, direção). */
  | { tipo: "linhaEsboco"; esboco: string; geo: string }
  | { tipo: "recurso"; id: string }
  /** Recurso de ponto de referência (vale onde um vértice é aceito). */
  | { tipo: "ponto"; id: string }
  /**
   * Corpo sólido da peça (multicorpo): reencontrado pelo corpo de centro e volume mais parecidos.
   * `malha` = corpo de malha (STL) do recurso importado com esse id (`copia` = cópia de Mover/Copiar).
   */
  | { tipo: "corpo"; centro: Vec3; volume: number; malha?: string; copia?: number }
  /** Recurso de curva 3D (hélice, composta, por pontos, projetada). */
  | { tipo: "curva"; id: string };

// ---------- esboço ----------

/** Onde o esboço está: num plano principal (com afastamento), num plano de referência ou numa face. */
export type SuporteEsboco =
  | { tipo: "plano"; plano: Plano; deslocamento: number }
  | { tipo: "planoRef"; id: string }
  /** face plana da peça: o plano acompanha a face na reconstrução (`face` = assinatura dela) */
  /** `ctx`: face de outro componente (edição em contexto): o plano não acompanha a própria peça */
  | { tipo: "face"; origem: Vec3; normal: Vec3; eixoX: Vec3; face?: AssinaturaFace; ctx?: string };

export interface PontoEsboco {
  id: string;
  x: number; // coordenadas no plano do esboço (mm)
  y: number;
}

interface GeoBase {
  id: string;
  construcao?: boolean; // geometria de construção: não vira perfil (ex.: linha de centro)
  /** Referência do modelo 3D (aresta/vértice da peça projetado no plano): fica fixa. */
  externa?: Referencia;
  /**
   * Referência só de cota/eixo (aresta/vértice da peça usado numa cota, espelho ou direção de padrão):
   * não aparece, não é selecionável nem encaixável e nunca entra no perfil. Some quando ninguém a usa.
   */
  oculta?: boolean;
}

export type GeoEsboco =
  | (GeoBase & { tipo: "linha"; p1: string; p2: string })
  | (GeoBase & { tipo: "circulo"; c: string; r: number })
  /** Arco anti-horário do ponto `ini` ao ponto `fim`, com centro `c`. */
  | (GeoBase & { tipo: "arco"; c: string; ini: string; fim: string; r: number })
  /** Curva suave que passa pelos pontos (Catmull-Rom → Bézier cúbica). */
  | (GeoBase & { tipo: "spline"; pontos: string[] })
  /**
   * Elipse pelo centro e pelas pontas dos eixos: m1/m2 no eixo maior (m1 = lado positivo),
   * n1/n2 no menor (n1 = 90° anti-horário do maior). As pontas ficam presas à curva no solver.
   */
  | (GeoBase & { tipo: "elipse"; c: string; m1: string; m2: string; n1: string; n2: string })
  /** Elipse parcial: como a elipse, percorrida no sentido anti-horário de `ini` a `fim`. */
  | (GeoBase & { tipo: "arcoElipse"; c: string; m1: string; m2: string; n1: string; n2: string; ini: string; fim: string })
  /** Arco de parábola pelo vértice `v` e foco `f`, de `ini` a `fim` (parâmetro crescente). */
  | (GeoBase & { tipo: "parabola"; v: string; f: string; ini: string; fim: string })
  /**
   * Texto: contornos das letras (gerados da fonte no editor e guardados, para o arquivo abrir
   * igual em qualquer aparelho), relativos ao ponto `p`. Com `curva`, segue a linha/arco/círculo.
   * `transf` é a matriz 2×2 de cópias giradas/espelhadas.
   */
  | (GeoBase & { tipo: "texto"; p: string; opc: OpcoesTexto; curva?: string; contornos: ComandoTexto[][]; transf?: [number, number, number, number] })
  /**
   * Perfil aerodinâmico do bordo de ataque `ba` ao de fuga `bf` (a corda; o solver só conhece os dois pontos).
   * O perfil fica guardado aqui (corda 1, do ataque à fuga): reabrir não depende do catálogo.
   */
  | (GeoBase & {
      tipo: "aerofolio"; ba: string; bf: string; perfil: PerfilEsboco;
      /** extradorso para o outro lado da corda */
      inverter?: boolean;
      /** só um lado + a reta da corda (perfil simétrico): contorno da revolução */
      metade?: boolean;
      /** espessura mínima do bordo de fuga (mm); 0 = original */
      fugaMinima: number;
    })
  /** Ponto solto (posição de furo, referência). */
  | (GeoBase & { tipo: "ponto"; p: string });

export type PerfilEsboco = Pick<PerfilAsa, "nome" | "extradorso" | "intradorso">;

export interface OpcoesTexto {
  texto: string;
  /** Altura das maiúsculas (mm). */
  altura: number;
  negrito: boolean;
  italico: boolean;
  /** Giro do texto (graus); sem curva. */
  angulo: number;
  alinhamento: "esquerda" | "centro" | "direita" | "justificado";
  inverterV: boolean;
  inverterH: boolean;
  /** Fator de largura das letras (%). */
  largura: number;
  /** Espaçamento entre letras (%). */
  espacamento: number;
  fonte: "noto-sans";
}

/** Comandos de contorno (como no SVG): mover, linha, Bézier quadrática e cúbica, fechar. */
export type ComandoTexto =
  | ["M", number, number]
  | ["L", number, number]
  | ["Q", number, number, number, number]
  | ["C", number, number, number, number, number, number]
  | ["Z"];

/** Relações geométricas e cotas. Referências são ids de pontos ou de geometrias. */
export type RestricaoEsboco =
  | { id: string; tipo: "coincidente"; a: string; b: string } // ponto-ponto ou ponto-curva
  | { id: string; tipo: "horizontal" | "vertical"; a: string; b?: string } // linha, ou dois pontos
  | { id: string; tipo: "paralelo" | "perpendicular" | "colinear"; a: string; b: string }
  | { id: string; tipo: "tangente" | "igual" | "concentrico"; a: string; b: string }
  | { id: string; tipo: "pontoMedio"; p: string; g: string }
  | { id: string; tipo: "simetrico"; a: string; b: string; g: string }
  | { id: string; tipo: "fixo"; a: string; x: number; y: number; r?: number }
  /**
   * Padrão linear de esboço: o ponto `b` (cópia) = ponto `a` (semente) + (i−1)·esp1 na direção ang1
   * + (j−1)·esp2 na direção ang2 (graus). Com `cota1`/`cota2` (id da cota do passo), o passo vem da cota.
   * `inst` agrupa os pontos da mesma instância (um símbolo só na tela).
   */
  | {
    id: string; tipo: "padraoLinear"; a: string; b: string; inst: string;
    i: number; esp1: number; ang1: number; cota1?: string;
    j?: number; esp2?: number; ang2?: number; cota2?: string;
  }
  /**
   * Padrão circular de esboço: o ponto `b` (cópia) = ponto `a` (semente) girado `ang` graus em torno do
   * centro — o ponto `p` do esboço, se houver (move junto), senão (cx, cy).
   */
  | { id: string; tipo: "padraoCircular"; a: string; b: string; inst: string; p?: string; cx: number; cy: number; ang: number }
  | CotaEsboco;

export type CotaEsboco = {
  id: string;
  /** Posição do texto da cota no plano (mm) — só visual. */
  texto?: { x: number; y: number };
  /** Cota de referência: só mede, não comanda a geometria. */
  referencia?: boolean;
  valor: number; // mm ou graus
  /** Expressão (ex.: "=largura/2") avaliada com as variáveis globais. */
  expr?: string;
} & (
  | { tipo: "distancia"; a: string; b?: string } // comprimento de linha, ponto-ponto ou ponto-linha
  | { tipo: "distanciaH" | "distanciaV"; a: string; b: string } // entre pontos (b − a)
  | { tipo: "raio" | "diametro"; a: string }
  | { tipo: "angulo"; a: string; b: string } // entre duas linhas
);

export const TIPOS_COTA = ["distancia", "distanciaH", "distanciaV", "raio", "diametro", "angulo"] as const;
export const ehCota = (r: RestricaoEsboco): r is CotaEsboco =>
  (TIPOS_COTA as readonly string[]).includes(r.tipo);

export interface FeatureEsboco extends FeatureBase {
  tipo: "esboco";
  suporte: SuporteEsboco;
  pontos: PontoEsboco[];
  geos: GeoEsboco[];
  restricoes: RestricaoEsboco[];
  /**
   * Padrões de esboço editáveis (03/12/2026): o grupo guarda a semente e as opções do painel; as cópias
   * de cada instância são achadas pelas relações `padraoLinear`/`padraoCircular` (`inst` = "<id>:<chave>").
   */
  padroes?: GrupoPadraoEsboco[];
}

/** Opções do padrão linear de esboço (ângulos em graus, já com a inversão; direção 2 só com n2 > 1). */
export interface OpcoesPadraoLinear {
  n1: number;
  esp1: number;
  ang1: number;
  n2?: number;
  esp2?: number;
  ang2?: number;
  /** Instâncias a pular, como (i, j) a partir de (1, 1) = a semente. */
  pular?: [number, number][];
  cotar1?: boolean;
  cotar2?: boolean;
  /** Só para reabrir o painel: referência de direção e "Inverter direção" de cada direção. */
  ref1?: string | null;
  ref2?: string | null;
  inv1?: boolean;
  inv2?: boolean;
  /**
   * "Até a referência" (direção 1): id da linha do esboço, eixo ou aresta da peça (externa) onde fica a
   * última instância, + `offset1` (mm, com sinal: positivo passa da referência). O passo `esp1` é
   * recalculado a cada resolução (vínculo vivo) e a cota do passo vira cota de referência.
   */
  ate1?: string;
  offset1?: number;
}

/** Opções do padrão circular de esboço (ângulos em graus, já com o sinal da inversão). */
export interface OpcoesPadraoCircular {
  centro: { x: number; y: number };
  n: number;
  /** Com espaçamento igual: ângulo total (360 = volta completa); sem: ângulo entre instâncias. */
  angulo: number;
  igual?: boolean;
  /** Instâncias a pular (1 = a semente). */
  pular?: number[];
  /** Ponto do esboço no centro (o padrão acompanha o ponto). */
  centroId?: string | null;
  cotarRaio?: boolean;
  /** Só para reabrir o painel: "Inverter direção". */
  inv?: boolean;
}

export type GrupoPadraoEsboco =
  | { id: string; tipo: "linear"; semente: string[]; opc: OpcoesPadraoLinear }
  | { id: string; tipo: "circular"; semente: string[]; opc: OpcoesPadraoCircular };

// ---------- extrusão / corte ----------

export type TipoCondicao =
  | "cego" | "passante" | "passanteAmbos" | "proximo" | "vertice" | "superficie" | "deslocSuperficie" | "planoMedio";

export interface Condicao {
  tipo: TipoCondicao;
  dist: number; // profundidade (cego/plano médio) ou deslocamento (deslocSuperficie)
  ref?: Referencia; // vértice ou face/plano
  inverterDesloc?: boolean;
}

export interface Inclinacao {
  ativa: boolean;
  angulo: number; // graus
  paraFora: boolean;
}

export interface RecursoFino {
  ativo: boolean;
  tipo: "uma" | "medio" | "duas";
  t1: number;
  t2: number;
  inverter: boolean;
}

export interface FeatureExtrusao extends FeatureBase {
  tipo: "extrusao";
  /** false: o ressalto vira um corpo separado (multicorpo); padrão true = funde na peça */
  mesclar?: boolean;
  operacao: "adicionar" | "cortar";
  /** Esboço usado como perfil. Sem esboço, usa o perfil rápido abaixo. */
  esboco?: string;
  plano: Plano;
  deslocamento: number; // distância do plano à origem (mm)
  centroU: number;      // posição do centro do perfil no plano (mm)
  centroV: number;
  perfil: Perfil;
  /** Profundidade da direção 1 (cego). Valores negativos de arquivos antigos viram `inverter`. */
  profundidade: number;
  /** Início: plano do esboço, deslocado dele, ou numa face/plano/vértice. */
  de?: { tipo: "plano" | "deslocamento" | "superficie" | "vertice"; dist: number; inverter: boolean; ref?: Referencia };
  inverter?: boolean;
  condicao?: Condicao;
  inclinacao?: Inclinacao;
  direcao2?: { ativa: boolean; condicao: Condicao; inclinacao?: Inclinacao };
  fino?: RecursoFino;
  /** Índices dos contornos do esboço usados, como texto (vazio/ausente = todos). */
  contornos?: string[];
  /** Corte: remove o material de fora do perfil. */
  inverterLadoCorte?: boolean;
}

export interface FeatureRevolucao extends FeatureBase {
  tipo: "revolucao";
  /** false: o ressalto vira um corpo separado (multicorpo); padrão true = funde na peça */
  mesclar?: boolean;
  operacao: "adicionar" | "cortar";
  /** Esboço usado como perfil. */
  esboco?: string;
  /** Eixo: linha do esboço ou eixo de referência. Sem eixo: 1ª linha de construção (ou eixo V). */
  eixo?: Referencia;
  plano: Plano;
  raioInterno: number;  // perfil retangular rápido (sem esboço)
  largura: number;
  altura: number;
  angulo: number;       // graus (direção 1)
  inverter?: boolean;
  planoMedio?: boolean;
  direcao2?: { ativa: boolean; angulo: number };
  fino?: RecursoFino;
  contornos?: string[];
}

// ---------- filete, chanfro, casca, inclinação, nervura ----------

export interface FeatureFilete extends FeatureBase {
  tipo: "filete";
  raio: number;
  /** Arestas e faces (todas as arestas da face). Vazio = todas as arestas da peça. */
  itens?: Referencia[];
  /** Raio por item (filete de múltiplos raios); ausente = `raio`. */
  raios?: (number | null)[];
  multiplosRaios?: boolean;
  /** Raio variável: `raio` no início da aresta e `raio2` no fim (variação linear). Nome antigo mantido
   * nos arquivos: o OpenCascade sempre fez raio variável com esse par (não um filete assimétrico). */
  assimetrico?: boolean;
  raio2?: number;
  /** Raio variável: troca o início pelo fim da aresta. */
  inverterSentido?: boolean;
  propagarTangente?: boolean;
}

export interface FeatureChanfro extends FeatureBase {
  tipo: "chanfro";
  /** vertice: corta o canto por um plano a D1, D2 e D3 do vértice, ao longo das três arestas */
  modo?: "anguloDistancia" | "distanciaDistancia" | "vertice";
  distancia: number;
  distancia2?: number;
  distancia3?: number;
  /** vértice: D1 = D2 = D3 */
  distanciasIguais?: boolean;
  angulo?: number;
  assimetrico?: boolean;
  inverter?: boolean;
  itens?: Referencia[];
  propagarTangente?: boolean;
}

export interface FeatureCasca extends FeatureBase {
  tipo: "casca";
  espessura: number;
  faces: Referencia[]; // faces removidas
  paraFora: boolean;
}

/**
 * Edição direta (corpos sem árvore, ex.: STEP/STL importados): docs/funcional/features.md §18.
 * Mover face: faces planas andam ao longo da normal; furos/pinos mudam de raio. `distancia` > 0 =
 * para fora do material (o material cresce); `inverter` troca o sentido.
 */
export interface FeatureMoverFace extends FeatureBase {
  tipo: "moverFace";
  faces: Referencia[];
  distancia: number;
  inverter: boolean;
}
/** Excluir face: furo (preenche), pino (remove) ou filete de raio constante (a quina volta). */
export interface FeatureExcluirFace extends FeatureBase {
  tipo: "excluirFace";
  faces: Referencia[];
}
/** Substituir face: faces planas vão até o plano de uma face plana paralela (`alvo`). */
export interface FeatureSubstituirFace extends FeatureBase {
  tipo: "substituirFace";
  faces: Referencia[];
  alvo?: Referencia;
}

export interface FeatureInclinacao extends FeatureBase {
  tipo: "inclinacao";
  angulo: number;
  planoNeutro?: Referencia;
  faces: Referencia[];
  inverter: boolean;
}

/**
 * Varredura (ressalto ou corte): perfil levado ao longo de uma trajetória, opcionalmente
 * escalado para seguir curvas-guia. Campos: docs/funcional/features.md §4.
 */
export interface FeatureVarredura extends FeatureBase {
  tipo: "varredura";
  /** false: o ressalto vira um corpo separado (multicorpo); padrão true = funde na peça */
  mesclar?: boolean;
  operacao: "adicionar" | "cortar";
  tipoPerfil: "esboco" | "circular";
  /** Perfil de esboço: esboço fechado (ou aberto com recurso fino). */
  perfil?: Referencia;
  /** Perfil circular: diâmetro do círculo criado no início da trajetória, normal a ela. */
  diametro: number;
  /** Trajetória: um esboço (linhas/arcos/splines encadeados) ou arestas do modelo encadeadas. */
  trajetoria: Referencia[];
  /** Curvas-guia (esboços ou arestas), em ordem: o perfil escala para tocá-las. */
  guias: Referencia[];
  /** Com guias: uma face suave contínua (ligado) ou faces separadas por trecho da trajetória. */
  mesclarFacesSuaves: boolean;
  tangenciaInicio: "nenhuma" | "trajetoria";
  tangenciaFim: "nenhuma" | "trajetoria";
  fino?: RecursoFino;
}

/** Restrição de início/fim do loft (direção com que ele sai do perfil). */
export interface RestricaoLoft {
  tipo: "nenhuma" | "vetor" | "normal";
  /** Vetor de direção: aresta reta, eixo, plano ou face plana (normal). */
  ref?: Referencia;
  /** Comprimento da tangente (fator; 1 = padrão). */
  comprimento: number;
  inverter: boolean;
}

/** Loft (ressalto ou corte): transição entre perfis. Campos: docs/funcional/features.md §5. */
export interface FeatureLoft extends FeatureBase {
  tipo: "loft";
  /** false: o ressalto vira um corpo separado (multicorpo); padrão true = funde na peça */
  mesclar?: boolean;
  operacao: "adicionar" | "cortar";
  /** Esboços dos perfis, na ordem do loft. */
  perfis: Referencia[];
  restricaoInicio: RestricaoLoft;
  restricaoFim: RestricaoLoft;
  guias: Referencia[];
  influenciaGuias: "proximaGuia" | "proximaArestaViva" | "proximaAresta" | "global";
  /** Linha de centro (esboço ou arestas) e nº de seções ao longo dela. */
  linhaCentro: Referencia[];
  secoesLinhaCentro: number;
  mesclarFacesTangentes: boolean;
  fecharLoft: boolean;
  /** Desligado: o modelo só se atualiza ao confirmar o comando. */
  mostrarPrevia: boolean;
  microtolerancia: boolean;
  fino?: RecursoFino;
}

export interface FeatureNervura extends FeatureBase {
  tipo: "nervura";
  esboco?: string;
  espessura: number;
  lado: "primeiro" | "ambos" | "segundo";
  direcao: "paralela" | "normal";
  inverterMaterial: boolean;
}

// ---------- furo assistido ----------

export type TipoFuro = "simples" | "rebaixado" | "escareado" | "roscado";

export interface FeatureFuro extends FeatureBase {
  tipo: "furo";
  tipoFuro: TipoFuro;
  norma: "ISO";
  fixador: string; // ex.: "ISO 4762 cabeça cilíndrica"
  tamanho: string; // ex.: "M6"
  ajuste: "apertado" | "normal" | "folgado";
  /** Esboço com os pontos de posição (criado junto, na face escolhida). */
  esboco?: string;
  condicao: { tipo: "cego" | "passante" | "proximo"; profundidade: number; anguloPonta: number };
  personalizado?: {
    ativo: boolean;
    diametro: number;
    diamRebaixo: number;
    profRebaixo: number;
    diamEscareado: number;
    anguloEscareado: number;
  };
  rosca?: { profundidade: number; cosmetica: boolean; removerRosca: boolean };
  escareadoProximo?: { ativo: boolean; diametro: number; angulo: number };
}

// ---------- padrões e espelho ----------

export interface DirecaoPadrao {
  ref?: Referencia; // aresta linear, eixo, plano (normal) ou linha de esboço
  inverter: boolean;
  espacamento: number;
  instancias: number;
}

export interface FeaturePadraoLinear extends FeatureBase {
  tipo: "padraoLinear";
  recursos: string[];
  dir1: DirecaoPadrao;
  dir2?: DirecaoPadrao & { ativa: boolean; somenteSemente: boolean };
  pular: string[]; // "i,j"
}

export interface FeaturePadraoCircular extends FeatureBase {
  tipo: "padraoCircular";
  recursos: string[];
  eixo?: Referencia;
  inverter: boolean;
  igual: boolean; // espaçamento igual: `angulo` é o total
  angulo: number;
  instancias: number;
  pular: string[]; // "i"
}

export interface FeatureEspelhar extends FeatureBase {
  tipo: "espelhar";
  plano?: Referencia; // plano principal/de referência ou face plana
  recursos: string[];
  corpo: boolean; // espelha a peça inteira (até aqui) e une
}

// ---------- geometria de referência ----------

export interface FeaturePlanoRef extends FeatureBase {
  tipo: "planoRef";
  modo: "deslocamento" | "angulo" | "medio";
  ref1?: Referencia; // plano/face
  ref2?: Referencia; // eixo/aresta (ângulo) ou 2º plano (médio)
  distancia: number;
  angulo: number;
  inverter: boolean;
  /**
   * Origem do esboço = projeção da origem da peça no plano (fixa: não anda quando a face de
   * referência muda). Planos criados a partir de 10/11/2026; os antigos ficam sem (origem no
   * centro da face), para nada mudar de lugar nos arquivos existentes.
   */
  origemFixa?: boolean;
}

/** Ponto de referência (features.md §15). */
export interface FeaturePontoRef extends FeatureBase {
  tipo: "pontoRef";
  modo: "centroArco" | "centroFace" | "intersecao" | "projecao" | "aoLongo" | "coordenadas";
  ref1?: Referencia;
  ref2?: Referencia;
  /** ao longo da aresta: distância do início (mm) ou porcentagem */
  distancia: number;
  porcentagem: boolean;
  /** coordenadas */
  x: number;
  y: number;
  z: number;
}

/** Sistema de coordenadas (features.md §15): origem e direções X/Y; Z = X × Y. */
export interface FeatureSistemaCoord extends FeatureBase {
  tipo: "sistemaCoord";
  origem?: Referencia;
  eixoX?: Referencia;
  eixoY?: Referencia;
  inverterX: boolean;
  inverterY: boolean;
}

/** Escala uniforme da peça (features.md §13). */
export interface FeatureEscala extends FeatureBase {
  tipo: "escala";
  centro: "centroide" | "origem" | "sistema";
  /** id do recurso Sistema de coordenadas (centro = "sistema") */
  sistema?: string;
  fator: number;
}

/**
 * Mover/Copiar corpo (features.md §13): desloca e gira a peça inteira — sólidos e corpos de
 * malha (STL) — em torno da origem ou do centroide; com cópias, repete o movimento N vezes.
 * Rotação aplicada em X, depois Y, depois Z (graus), antes do deslocamento.
 */
export interface FeatureMoverCorpo extends FeatureBase {
  tipo: "moverCorpo";
  /** corpos a mover (vazio = todos) */
  corpos?: Referencia[];
  dx: number;
  dy: number;
  dz: number;
  rx: number;
  ry: number;
  rz: number;
  centro: "origem" | "centroide";
  copiar: boolean;
  copias: number;
}

/** Excluir/Manter corpo (features.md §13): tira os corpos escolhidos, ou mantém só eles. */
export interface FeatureExcluirCorpo extends FeatureBase {
  tipo: "excluirCorpo";
  corpos: Referencia[];
  manter: boolean;
}

/** Combinar corpos (features.md §13): adicionar, subtrair do corpo principal ou ficar com o comum. */
export interface FeatureCombinar extends FeatureBase {
  tipo: "combinar";
  operacao: "adicionar" | "subtrair" | "comum";
  /** subtrair: corpo de onde os outros saem */
  principal?: Referencia;
  corpos: Referencia[];
}

/**
 * Região resultante do Dividir: reencontrada ao reconstruir pela assinatura (centro e volume mais
 * parecidos); `separar` = vira um corpo à parte; desmarcada = volta a se unir às outras desmarcadas.
 */
export interface RegiaoDividir {
  centro: Vec3;
  volume: number;
  separar: boolean;
}

/**
 * Dividir (features.md §13): os planos/faces planas cortam os corpos em regiões (num "S" o plano pode
 * cruzar a peça várias vezes); cada região marcada vira um corpo, as desmarcadas ficam juntas.
 * Sem `regioes` (ou região nova que não estava na lista): vira corpo separado.
 */
export interface FeatureDividir extends FeatureBase {
  tipo: "dividir";
  ferramentas: Referencia[];
  regioes?: RegiaoDividir[];
}

/** Rosca modelada (features.md §13): sulco ISO em V de 60° numa face cilíndrica (pino ou furo). */
export interface FeatureRosca extends FeatureBase {
  tipo: "rosca";
  face?: Referencia;
  /** tamanho ISO (preenche o passo) ou "personalizado" */
  tamanho: string;
  passo: number;
  comprimento: number;
  esquerda: boolean;
  /** começa na outra ponta da face */
  inverter: boolean;
}

/** Tipos do gerador de engrenagens (biblioteca.md §Engrenagens). */
export type TipoEngrenagem = "reta" | "helicoidal" | "cremalheira" | "conica" | "semFim" | "coroa" | "interna";

/**
 * Parâmetros de uma engrenagem: só o necessário; diâmetros, distância entre centros e razão são
 * calculados (src/biblioteca/engrenagens.ts). Eixo da peça = Y; face de referência em y = 0.
 */
export interface ParamEngrenagem {
  tipoEngrenagem: TipoEngrenagem;
  /** módulo normal (mm); sem-fim e coroa: módulo axial do sem-fim (= transversal da coroa) */
  modulo: number;
  /** nº de dentes; sem-fim: nº de entradas */
  dentes: number;
  /** ângulo de pressão normal (graus), 20 padrão */
  angPressao: number;
  /** largura do dente (mm); sem-fim: comprimento */
  largura: number;
  /** ângulo de hélice (graus; helicoidal, interna e cremalheira) */
  helice: number;
  sentido: "direita" | "esquerda";
  /** coeficiente de deslocamento de perfil x */
  deslocamento: number;
  /** Ø do furo (0 = maciço) */
  furo: number;
  /** rasgo de chaveta DIN 6885 no furo */
  chaveta: boolean;
  /** cubo (0 = sem cubo), do lado y < 0 */
  cuboDiametro: number;
  cuboComprimento: number;
  /** cremalheira: comprimento e altura total */
  comprimento: number;
  altura: number;
  /** cônica: nº de dentes da outra e ângulo entre eixos */
  dentesPar: number;
  anguloEixos: number;
  /** sem-fim e coroa: coeficiente de diâmetro q (d1 = q·m) */
  coefDiametro: number;
  /** coroa: nº de entradas do sem-fim */
  entradas: number;
  /** interna: Ø externo do aro (0 = automático) */
  aro: number;
}

/** Valores de fábrica do gerador de engrenagens (reta m2 z20, 20°, largura 20). */
export const PARAM_ENGRENAGEM_PADRAO: ParamEngrenagem = {
  tipoEngrenagem: "reta", modulo: 2, dentes: 20, angPressao: 20, largura: 20, helice: 0, sentido: "direita", deslocamento: 0,
  furo: 0, chaveta: false, cuboDiametro: 0, cuboComprimento: 0, comprimento: 200, altura: 20, dentesPar: 40, anguloEixos: 90,
  coefDiametro: 10, entradas: 1, aro: 0,
};

/** Engrenagem paramétrica (perfil evolvente gerado no kernel); valores guardados no recurso. */
export interface FeatureEngrenagem extends FeatureBase, ParamEngrenagem {
  tipo: "engrenagem";
}

/** Perfil aerodinâmico guardado dentro da peça (a peça abre sem o catálogo): lados do ataque (0; 0) à fuga, corda 1. */
export interface PerfilAsa {
  id: number;
  nome: string;
  extradorso: [number, number][];
  intradorso: [number, number][];
}

/** Estação da Asa (docs/funcional/aerofolios.md §7.1). */
export interface EstacaoAsa {
  /** fixo enquanto a estação existir: dá nome às faces do painel que termina nela */
  id: number;
  /** `id` em `perfis` */
  perfil: number;
  /** mm */
  corda: number;
  /** mm na envergadura; a raiz é 0 e as seguintes crescem */
  posicao: number;
  /** recuo do bordo de ataque em relação ao da raiz (mm); vale com `modoEnflechamento` = "recuo" */
  recuo: number;
  /** enflechamento no 1/4 da corda do painel que termina aqui (°); vale com "angulo" */
  enflechamento: number;
  /** altura em relação à raiz (mm); vale com `modoDiedro` = "altura" */
  altura: number;
  /** ângulo de diedro (°): do painel que termina aqui ("angulo") ou da raiz até esta estação ("anguloRaiz") */
  diedro: number;
  /** ° em torno de `eixoTorcao`; positivo = nariz para cima (wash-in), negativo = washout */
  torcao: number;
  /** onde a torção gira, em % da corda: 0 = bordo de ataque, 100 = bordo de fuga */
  eixoTorcao: number;
  /** % da espessura original do perfil */
  espessura: number;
}

/** Parâmetros da Asa. X = corda (ataque → fuga), Y = para cima, Z = envergadura; origem no ataque da raiz. */
export interface ParamAsa extends AsaNaAeronave {
  perfis: PerfilAsa[];
  estacoes: EstacaoAsa[];
  modoEnflechamento: "recuo" | "angulo";
  /** medida do diedro: altura desde a raiz (mm), ângulo desde a raiz (°) ou ângulo do painel (°) */
  modoDiedro: "altura" | "anguloRaiz" | "angulo";
  /** true: asa inteira (espelhada na raiz); false: meia asa (lado +Z) */
  inteira: boolean;
  /** deriva: envergadura para cima (+Y) */
  vertical: boolean;
  /** ° da asa toda em torno do bordo de ataque da raiz; positivo = nariz para cima */
  incidencia: number;
  /** espessura mínima do bordo de fuga (mm); 0 = original do perfil */
  fugaMinima: number;
  ponta: "reta" | "arredondada";
  transicao: "regrada" | "suave";
  mesclar: boolean;
  /** true: planta e diedro saem das curvas abaixo (aerofolios.md §7.4); sem curva, vale a tabela */
  guiada: boolean;
  /** esboços abertos: bordos vistos de cima (envergadura × corda) e diedro visto de frente (envergadura × altura) */
  curvaAtaque?: Referencia;
  curvaFuga?: Referencia;
  curvaDiedro?: Referencia;
  /** mm da raiz à ponta; 0 = até onde as curvas vão */
  envergaduraMax: number;
}

/** Asa por tabela de estações, num recurso só. */
export interface FeatureAsa extends FeatureBase, ParamAsa {
  tipo: "asa";
}

/** Linha de partição (features.md §16): projeta o esboço nas faces e as divide. */
export interface FeatureLinhaParticao extends FeatureBase {
  tipo: "linhaParticao";
  esboco?: string;
  faces: Referencia[];
}

/**
 * Inserir peça (features.md §13): outra peça do cofre entra como corpo (cópia da árvore dela,
 * atualizável), opcionalmente espelhada (lado esquerdo/direito) e deslocada.
 */
export interface FeatureInserirPeca extends FeatureBase {
  tipo: "inserirPeca";
  /** id do arquivo no cofre e nome para mostrar */
  arquivo: string;
  nomeArquivo: string;
  versao?: number;
  features: Feature[];
  espelhar: boolean;
  planoEspelho: Plano;
  dx: number;
  dy: number;
  dz: number;
  mesclar: boolean;
}

/** Domo sobre faces planas (features.md §13). */
export interface FeatureDomo extends FeatureBase {
  tipo: "domo";
  faces: Referencia[];
  altura: number;
  /** côncavo: tira a calota para dentro da peça */
  inverter: boolean;
}

export interface FeatureEixoRef extends FeatureBase {
  tipo: "eixoRef";
  modo: "aresta" | "doisPlanos" | "cilindro" | "doisPontos";
  ref1?: Referencia;
  ref2?: Referencia;
}

/**
 * Curva 3D (menu Curvas ▾): usada como trajetória, guia ou linha de centro em varredura e loft.
 * Campos e comportamento: docs/funcional/features.md §16.
 */
export interface FeatureCurva extends FeatureBase {
  tipo: "curva";
  modo: "helice" | "xyz" | "pontosRef" | "composta" | "projetada";
  // hélice e espiral: base = esboço com um círculo (centro, raio e plano)
  base?: Referencia;
  definicao: "passoRevolucao" | "alturaRevolucao" | "alturaPasso" | "espiral";
  passo: number;
  revolucoes: number;
  altura: number;
  anguloInicial: number; // graus
  horario: boolean;
  inverter: boolean;
  conica: { ativa: boolean; angulo: number; paraFora: boolean };
  /** Pontos XYZ, um por linha: "x; y; z" (mm). */
  pontosTexto: string;
  fechada: boolean;
  /** Pontos de referência (vértices) em ordem. */
  pontos: Referencia[];
  /** Composta: esboços, arestas e curvas que se ligam pelas pontas. */
  itens: Referencia[];
  // projetada
  projecao: "esbocoEmFaces" | "esbocoEmEsboco";
  esboco?: Referencia;
  esboco2?: Referencia;
  faces: Referencia[];
  bidirecional: boolean;
}

// ---------- chapa metálica (Fase 4, docs/funcional/chapa.md) ----------

export type PosicaoFlange = "materialInterno" | "materialExterno" | "dobraExterna";

/** Flange base: esboço fechado (placa) ou aberto (perfil dobrado, extrudado na profundidade). */
export interface FeatureFlangeBase extends FeatureBase {
  tipo: "flangeBase";
  esboco?: string;
  /** Linha da tabela de chapas ("material|espessura") ou vazio = personalizado. */
  tabela: string;
  espessura: number;
  raio: number;
  fatorK: number;
  /** Lado do material em relação ao esboço. */
  inverter: boolean;
  /** Perfil aberto: profundidade (Direção 1) e plano médio. */
  profundidade: number;
  planoMedio: boolean;
  inverterDirecao: boolean;
}

/** Flange de aresta: aba dobrada a partir de arestas retas da chapa. */
export interface FeatureFlangeAresta extends FeatureBase {
  tipo: "flangeAresta";
  arestas: Referencia[];
  angulo: number;
  comprimento: number;
  medicao: "externoVirtual" | "internoVirtual" | "tangente";
  posicao: PosicaoFlange;
  inverter: boolean;
  raioProprio: boolean;
  raio: number;
  deslocInicio: number;
  deslocFim: number;
  /** Distância de folga entre flanges vizinhas desta mesma flange (canto automático). */
  folga?: number;
}

/** Bainha: dobra a borda sobre ela mesma. */
export interface FeatureBainha extends FeatureBase {
  tipo: "bainha";
  arestas: Referencia[];
  estilo: "fechada" | "aberta" | "enrolada";
  comprimento: number;
  folga: number;
  angulo: number;
  raio: number;
  inverter: boolean;
  posicao: "materialInterno" | "materialExterno";
}

/** Aba (esboço fechado numa face da chapa, mesma espessura) e corte através da chapa. */
export interface FeatureAbaChapa extends FeatureBase {
  tipo: "abaChapa" | "corteChapa";
  esboco?: string;
}

/** Dobra esboçada: linha(s) de esboço numa face plana da chapa dobram a parede ali. */
export interface FeatureDobraEsboco extends FeatureBase {
  tipo: "dobraEsboco";
  esboco?: string;
  angulo: number;
  /** Onde a dobra fica em relação à linha do esboço. */
  posicao: "centro" | "materialInterno" | "materialExterno" | "dobraExterna";
  inverter: boolean;
  /** Lado que fica parado: padrão = o maior; marcado = o outro. */
  inverterFixo: boolean;
  raioProprio: boolean;
  raio: number;
}

/** Junta: degrau na chapa (duas dobras opostas) a partir de uma linha de esboço numa face. */
export interface FeatureJunta extends FeatureBase {
  tipo: "junta";
  esboco?: string;
  /** Altura do degrau, medida conforme `medicao`. */
  deslocamento: number;
  /** mesmoLado: entre faces do mesmo lado · interno: vão entre as faces · total: de fora a fora. */
  medicao: "mesmoLado" | "interno" | "total";
  angulo: number;
  posicao: "centro" | "materialInterno" | "materialExterno" | "dobraExterna";
  inverter: boolean;
  inverterFixo: boolean;
  raioProprio: boolean;
  raio: number;
}

/** Flange de meia-esquadria: perfil aberto de esboço levado ao longo de arestas da chapa. */
export interface FeatureMeiaEsquadria extends FeatureBase {
  tipo: "meiaEsquadria";
  esboco?: string;
  arestas: Referencia[];
  posicao: PosicaoFlange;
  inverter: boolean;
  raioProprio: boolean;
  raio: number;
  /** Distância de folga entre as abas nos cantos. */
  folga: number;
}

/** Fechar canto: trata os cantos entre abas vizinhas (do mesmo recurso ou de recursos diferentes). */
export interface FeatureFecharCanto extends FeatureBase {
  tipo: "fecharCanto";
  /** Meia-esquadria · sobreposto (a 1ª aba cobre a ponta da 2ª) · subposto (o contrário). */
  tipoCanto: "meiaEsquadria" | "sobreposto" | "subposto";
  folga: number;
}

/** Alívio de canto (2 dobras) em todos os cantos entre abas vizinhas. */
export interface FeatureAlivioCanto extends FeatureBase {
  tipo: "alivioCanto";
  tipoAlivio: "retangular" | "circular" | "rasgado";
  /** Lado (retangular) ou diâmetro (circular), mm; 0 = automático (maior BA + 2t). */
  tamanho: number;
}

/** Quebrar canto: chanfro ou filete em cantos do contorno das paredes. */
export interface FeatureQuebrarCanto extends FeatureBase {
  tipo: "quebrarCanto";
  /** Arestas da espessura (ou vértices) dos cantos. */
  arestas: Referencia[];
  tipoQuebra: "chanfro" | "filete";
  /** Distância do chanfro ou raio do filete. */
  distancia: number;
}

/** Desdobrar: dobras escolhidas (ou todas) ficam planas no 3D — para cortes que atravessam dobras. */
export interface FeatureDesdobrar extends FeatureBase {
  tipo: "desdobrar";
  /** Face plana que fica parada (vazia = parede inicial da chapa). */
  faceFixa?: Referencia;
  /** Faces cilíndricas das dobras a desdobrar (com `todas`, ignoradas). */
  dobras: Referencia[];
  todas: boolean;
}

/** Dobrar: volta a dobrar tudo o que foi desdobrado; os cortes feitos no plano acompanham. */
export interface FeatureDobrar extends FeatureBase {
  tipo: "dobrar";
}

/**
 * Converter em chapa: um sólido de faces planas vira chapa. A face fixa e as faces ligadas a ela
 * pelas arestas de dobra viram paredes; as arestas entre paredes que não dobram são rasgadas
 * (folga), e os cantos entre abas vizinhas ficam em meia-esquadria.
 */
export interface FeatureConverterChapa extends FeatureBase {
  tipo: "converterChapa";
  faceFixa?: Referencia;
  arestas: Referencia[];
  /** Mesmos parâmetros globais da Flange base. */
  tabela: string;
  espessura: number;
  raio: number;
  fatorK: number;
  /** false: espessura para dentro do sólido (medidas externas mantidas); true: para fora. */
  inverter: boolean;
  /** Folga dos rasgos (arestas entre paredes que não dobram). */
  folga: number;
}

/**
 * Componente comprado dentro da Aeronave (docs/global/componentes-aeromodelo.md §3): servo, motor, bateria… Malha leve
 * fora do kernel: não entra no sólido, na união nem no STEP. Um recurso por componente.
 */
export interface FeatureComponente extends FeatureBase {
  tipo: "componente";
  aeronave: string;
  /** `id` em `Documento.fichas` */
  ficha: string;
  /** asa ou fuselagem: `pose` vale no sistema dela e o componente a acompanha; ausente = sistema da aeronave */
  em?: string;
  /** mm e graus, mão direita (`src/componentes/lugar.ts`) */
  pose: PoseLivre;
  /** outro igual do outro lado de Z = 0 */
  espelhar: boolean;
  /** hélice no motor, braço no servo: não conta como colisão e a pose vale no encaixe dele */
  montadoEm?: string;
  /** g; peso na balança, vence o da ficha */
  massa?: number;
  amparo: "automatico" | "nenhum";
}

/** Cópia do que foi usado, dentro do arquivo: abre igual offline e quando a base mudar. */
export interface Ficha extends Registro { origem: "base" | "propria"; copiadaDe?: string }

export type Feature =
  | FeatureEsboco | FeatureExtrusao | FeatureRevolucao | FeatureFilete | FeatureChanfro
  | FeatureCasca | FeatureInclinacao | FeatureNervura | FeatureFuro | FeatureVarredura | FeatureLoft
  | FeaturePadraoLinear | FeaturePadraoCircular | FeatureEspelhar | FeaturePlanoRef | FeatureEixoRef | FeatureCurva
  | FeatureFlangeBase | FeatureFlangeAresta | FeatureBainha | FeatureAbaChapa | FeatureDobraEsboco | FeatureJunta | FeatureMeiaEsquadria
  | FeatureFecharCanto | FeatureAlivioCanto | FeatureQuebrarCanto | FeatureDesdobrar | FeatureDobrar | FeatureConverterChapa
  | FeatureImportado | FeatureMoverFace | FeatureExcluirFace | FeatureSubstituirFace
  | FeaturePontoRef | FeatureSistemaCoord | FeatureEscala | FeatureDomo | FeatureMoverCorpo
  | FeatureExcluirCorpo | FeatureCombinar | FeatureDividir | FeatureRosca | FeatureLinhaParticao | FeatureInserirPeca | FeatureEngrenagem | FeatureAsa | FeatureAeronave | FeatureFuselagem | FeatureCarenagem | FeatureEstrutura | FeatureComponente;

/**
 * Corpo importado de um arquivo neutro (STEP ou STL, de qualquer CAD): o sólido entra na árvore
 * como recurso, sem a árvore de origem; dá para modelar por cima (cortes, furos, filetes…).
 * O conteúdo do arquivo fica no próprio .wjcad (base64).
 */
export interface FeatureImportado extends FeatureBase {
  tipo: "importado";
  formato: "step" | "stl";
  /** nome do arquivo de origem */
  arquivo: string;
  dados: string;
  /**
   * Corpo de malha: STL grande (escaneamento 3D) que não vira sólido — só é exibido (com volume
   * se a malha for fechada); recursos sólidos não atuam nele.
   */
  malha?: boolean;
}

/** Recurso que cria a chapa e guarda os parâmetros globais dela (bitola, espessura, raio, K). */
export type FeatureBaseChapa = FeatureFlangeBase | FeatureConverterChapa;
export const ehBaseChapa = (f: Feature): f is FeatureBaseChapa => f.tipo === "flangeBase" || f.tipo === "converterChapa";

/**
 * Tabela de chapas: valores de referência para dobra no ar (raio interno ≈ espessura).
 * Ajuste raio e fator K conforme a dobradeira/ferramental de quem vai fabricar.
 */
export const TABELA_CHAPA: { material: string; espessura: number; raio: number; k: number }[] = [
  ...[0.5, 0.75, 0.9, 1.2, 1.5, 1.9, 2, 2.65, 3, 3.35, 4.25, 4.75, 6.3].map((e) => ({ material: "Aço carbono", espessura: e, raio: e, k: 0.44 })),
  ...[0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3].map((e) => ({ material: "Aço inox", espessura: e, raio: Number((1.5 * e).toFixed(2)), k: 0.45 })),
  ...[0.5, 0.8, 1, 1.5, 2, 2.5, 3, 4].map((e) => ({ material: "Alumínio", espessura: e, raio: e, k: 0.43 })),
];

export interface Variavel {
  nome: string;
  expr: string; // "50" ou "=largura*2"
}

export interface Documento {
  formato: "wjcad";
  /** 3: Y para cima. Até a 2 o modelo era Z para cima (migrado ao abrir). */
  versao: 1 | 2 | 3;
  nome: string;
  features: Feature[];
  /** Material da peça (chave de MATERIAIS). */
  material?: string;
  /** Variáveis globais usadas em equações (`=nome`). */
  variaveis?: Variavel[];
  /** Expressões dos campos numéricos: `idFeature.caminho` → expressão. */
  equacoes?: Record<string, string>;
  /** Fichas dos componentes da Aeronave (`FeatureComponente.ficha`); ausente = nenhum. */
  fichas?: Ficha[];
  /** Barra de retrocesso: só as primeiras N features regeneram (ausente = todas). */
  retrocesso?: number;
  /** Configurações da peça (variações no mesmo arquivo); ausente = só a "Padrão". */
  configuracoes?: Configuracao[];
  configAtiva?: string;
  /** Parâmetros que mudam de uma configuração para outra (chaves de `configuracoes.ts`). */
  parametrosConfigurados?: string[];
  /** Aparência (cor) da peça inteira: vence a cor do material. */
  corPeca?: number;
  /** Aparências de corpos e faces (a face vence o corpo, que vence a peça). */
  aparencias?: Aparencia[];
  /** true = ignora as cores que vieram do arquivo importado (STEP AP214) */
  semCoresArquivo?: boolean;
  /**
   * Propriedades personalizadas da peça (texto): a biblioteca de fixação grava norma, descrição, tamanho,
   * comprimento, passo e rosca; a lista de materiais da montagem lê daqui (docs/funcional/biblioteca.md).
   */
  propriedades?: Record<string, string>;
}

/** Cor 0xRRGGBB aplicada a um corpo ou a uma face (por assinatura, como as referências). */
export type Aparencia =
  | { alvo: "corpo"; corpo: Extract<Referencia, { tipo: "corpo" }>; cor: number }
  | { alvo: "face"; ass: AssinaturaFace; cor: number };

export interface Material {
  nome: string;
  densidade: number; // g/cm³
  cor: number;
}

export const MATERIAIS: Record<string, Material> = {
  "aco-1020": { nome: "Aço 1020", densidade: 7.87, cor: 0xb4bcc6 },
  "aco-1045": { nome: "Aço 1045", densidade: 7.85, cor: 0xaeb6c0 },
  "inox-304": { nome: "Aço inox 304", densidade: 8.0, cor: 0xc8ced6 },
  "aluminio-6061": { nome: "Alumínio 6061", densidade: 2.7, cor: 0xd3d9df },
  "aluminio-5052": { nome: "Alumínio 5052", densidade: 2.68, cor: 0xd6dce2 },
  latao: { nome: "Latão", densidade: 8.5, cor: 0xd8bf6a },
  cobre: { nome: "Cobre", densidade: 8.96, cor: 0xc98a5a },
  "ferro-fundido": { nome: "Ferro fundido cinzento", densidade: 7.2, cor: 0x8f969e },
  titanio: { nome: "Titânio Ti-6Al-4V", densidade: 4.43, cor: 0xb0b4b8 },
  abs: { nome: "ABS", densidade: 1.05, cor: 0xe8e4d8 },
  nylon: { nome: "Nylon (PA6)", densidade: 1.14, cor: 0xf0eee6 },
  pom: { nome: "POM (acetal)", densidade: 1.41, cor: 0xf4f4f0 },
  pp: { nome: "Polipropileno", densidade: 0.9, cor: 0xeef0f2 },
  pla: { nome: "PLA", densidade: 1.24, cor: 0xdfe8f0 },
};

export function novoId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function documentoVazio(): Documento {
  return { formato: "wjcad", versao: 3, nome: "Peça1", features: [] };
}

export function documentoExemplo(): Documento {
  return {
    formato: "wjcad",
    versao: 3,
    nome: "Peça exemplo",
    features: [
      {
        id: novoId(), nome: "Base", tipo: "extrusao", suprimida: false,
        operacao: "adicionar", plano: "XZ", deslocamento: 0, centroU: 0, centroV: 0,
        perfil: { tipo: "retangulo", largura: 80, altura: 50, raioCanto: 0 },
        profundidade: 12,
      },
      {
        id: novoId(), nome: "Ressalto", tipo: "extrusao", suprimida: false,
        operacao: "adicionar", plano: "XZ", deslocamento: 12, centroU: 0, centroV: 0,
        perfil: { tipo: "circulo", diametro: 30 },
        profundidade: 18,
      },
      {
        id: novoId(), nome: "Furo central", tipo: "extrusao", suprimida: false,
        operacao: "cortar", plano: "XZ", deslocamento: 30, centroU: 0, centroV: 0,
        perfil: { tipo: "circulo", diametro: 14 },
        profundidade: 30, inverter: true,
      },
    ],
  };
}

export function novoEsboco(indice: number, suporte: SuporteEsboco): FeatureEsboco {
  return {
    id: novoId(), tipo: "esboco", nome: `Esboço${indice}`, suprimida: false,
    suporte, pontos: [], geos: [], restricoes: [],
  };
}

const COND_PADRAO = (dist: number): Condicao => ({ tipo: "cego", dist });
const FINO_PADRAO = (): RecursoFino => ({ ativo: false, tipo: "uma", t1: 2, t2: 2, inverter: false });

/** Tamanho pela corda; raio e cauda são os da corda de 200 mm, para quem desligar a automática. */
const CARENAGEM_NEUTRA = { raio: 16, cauda: 30, automatica: true };

export function novaFeature(tipo: Exclude<Feature["tipo"], "esboco" | "importado">, indice: number): Feature {
  const base = { id: novoId(), suprimida: false };
  switch (tipo) {
    case "extrusao":
      return {
        ...base, tipo, nome: `Extrusão${indice}`, mesclar: true, operacao: "adicionar",
        plano: "XZ", deslocamento: 0, centroU: 0, centroV: 0,
        perfil: { tipo: "retangulo", largura: 40, altura: 40, raioCanto: 0 },
        profundidade: 10,
        de: { tipo: "plano", dist: 0, inverter: false },
        condicao: COND_PADRAO(10),
        inclinacao: { ativa: false, angulo: 5, paraFora: false },
        direcao2: { ativa: false, condicao: COND_PADRAO(10), inclinacao: { ativa: false, angulo: 5, paraFora: false } },
        fino: FINO_PADRAO(),
      };
    case "revolucao":
      return {
        ...base, tipo, nome: `Revolução${indice}`, mesclar: true, operacao: "adicionar",
        plano: "XY", raioInterno: 10, largura: 10, altura: 20, angulo: 360,
        direcao2: { ativa: false, angulo: 90 }, fino: FINO_PADRAO(),
      };
    case "filete":
      return { ...base, tipo, nome: `Filete${indice}`, raio: 1, itens: [], propagarTangente: true };
    case "chanfro":
      return { ...base, tipo, nome: `Chanfro${indice}`, distancia: 1, modo: "distanciaDistancia", angulo: 45, distancia2: 1, itens: [], propagarTangente: true };
    case "casca":
      return { ...base, tipo, nome: `Casca${indice}`, espessura: 2, faces: [], paraFora: false };
    case "inclinacao":
      return { ...base, tipo, nome: `Inclinação${indice}`, angulo: 3, faces: [], inverter: false };
    case "moverFace":
      return { ...base, tipo, nome: `MoverFace${indice}`, faces: [], distancia: 5, inverter: false };
    case "excluirFace":
      return { ...base, tipo, nome: `ExcluirFace${indice}`, faces: [] };
    case "pontoRef":
      return { ...base, tipo, nome: `Ponto${indice}`, modo: "centroArco", distancia: 50, porcentagem: true, x: 0, y: 0, z: 0 };
    case "sistemaCoord":
      return { ...base, tipo, nome: `SistemaDeCoordenadas${indice}`, inverterX: false, inverterY: false };
    case "escala":
      return { ...base, tipo, nome: `Escala${indice}`, centro: "centroide", fator: 1 };
    case "domo":
      return { ...base, tipo, nome: `Domo${indice}`, faces: [], altura: 5, inverter: false };
    case "excluirCorpo":
      return { ...base, tipo, nome: `ExcluirCorpo${indice}`, corpos: [], manter: false };
    case "combinar":
      return { ...base, tipo, nome: `Combinar${indice}`, operacao: "adicionar", corpos: [] };
    case "dividir":
      return { ...base, tipo, nome: `Dividir${indice}`, ferramentas: [] };
    case "rosca":
      return { ...base, tipo, nome: `Rosca${indice}`, tamanho: "M10", passo: 1.5, comprimento: 10, esquerda: false, inverter: false };
    case "linhaParticao":
      return { ...base, tipo, nome: `LinhaDePartição${indice}`, faces: [] };
    case "engrenagem":
      return { ...base, tipo, nome: `Engrenagem${indice}`, ...PARAM_ENGRENAGEM_PADRAO };
    case "asa":
      return { ...base, tipo, nome: `Asa${indice}`, ...paramAsaPadrao() };
    case "aeronave":
      return { ...base, tipo, nome: `Aeronave${indice}`, carenagemAutomatica: true, unir: "aoExportar" };
    case "fuselagem": // quem cria põe o grupo em `aeronave`
      return { ...base, tipo, nome: `Fuselagem${indice}`, aeronave: "", pose: lerPose({}), espelhar: false, modo: "secoes", secoes: secoesDoModelo("aeromodelo") };
    case "carenagem": // quem cria põe o grupo, a asa e a fuselagem
      return { ...base, tipo, nome: `Carenagem${indice}`, aeronave: "", asa: "", fuselagem: "", ...CARENAGEM_NEUTRA };
    case "estrutura": // quem cria põe o grupo
      return { ...base, tipo, nome: `Estrutura${indice}`, aeronave: "", ...estruturaNeutra() };
    case "componente": // quem cria põe o grupo e a ficha
      return { ...base, tipo, nome: `Componente${indice}`, ...componenteNeutro() };
    case "inserirPeca":
      return { ...base, tipo, nome: `Peça${indice}`, arquivo: "", nomeArquivo: "", features: [], espelhar: false, planoEspelho: "YZ", dx: 0, dy: 0, dz: 0, mesclar: false };
    case "moverCorpo":
      return { ...base, tipo, nome: `MoverCorpo${indice}`, dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, centro: "origem", copiar: false, copias: 1 };
    case "substituirFace":
      return { ...base, tipo, nome: `SubstituirFace${indice}`, faces: [] };
    case "varredura":
      return {
        ...base, tipo, nome: `Varredura${indice}`, mesclar: true, operacao: "adicionar", tipoPerfil: "esboco",
        diametro: 10, trajetoria: [], guias: [], mesclarFacesSuaves: true,
        tangenciaInicio: "nenhuma", tangenciaFim: "nenhuma", fino: FINO_PADRAO(),
      };
    case "loft": {
      const rest = (): RestricaoLoft => ({ tipo: "nenhuma", comprimento: 1, inverter: false });
      return {
        ...base, tipo, nome: `Loft${indice}`, mesclar: true, operacao: "adicionar", perfis: [],
        restricaoInicio: rest(), restricaoFim: rest(), guias: [], influenciaGuias: "proximaGuia",
        linhaCentro: [], secoesLinhaCentro: 20, mesclarFacesTangentes: true, fecharLoft: false,
        mostrarPrevia: true, microtolerancia: false, fino: FINO_PADRAO(),
      };
    }
    case "nervura":
      return { ...base, tipo, nome: `Nervura${indice}`, espessura: 3, lado: "ambos", direcao: "normal", inverterMaterial: false };
    case "furo":
      return {
        ...base, tipo, nome: `Furo${indice}`, tipoFuro: "simples", norma: "ISO", fixador: "Broca (passagem ISO 273)",
        tamanho: "M6", ajuste: "normal", condicao: { tipo: "passante", profundidade: 10, anguloPonta: 118 },
        rosca: { profundidade: 12, cosmetica: true, removerRosca: false },
      };
    case "padraoLinear":
      return {
        ...base, tipo, nome: `PadrãoLinear${indice}`, recursos: [],
        dir1: { inverter: false, espacamento: 20, instancias: 3 },
        dir2: { ativa: false, somenteSemente: false, inverter: false, espacamento: 20, instancias: 2 },
        pular: [],
      };
    case "padraoCircular":
      return { ...base, tipo, nome: `PadrãoCircular${indice}`, recursos: [], inverter: false, igual: true, angulo: 360, instancias: 6, pular: [] };
    case "espelhar":
      return { ...base, tipo, nome: `Espelhar${indice}`, recursos: [], corpo: false };
    case "planoRef":
      return { ...base, tipo, nome: `Plano${indice}`, modo: "deslocamento", distancia: 20, angulo: 45, inverter: false, origemFixa: true };
    case "eixoRef":
      return { ...base, tipo, nome: `Eixo${indice}`, modo: "aresta" };
    case "flangeBase":
      return {
        ...base, tipo, nome: `FlangeBase${indice}`, tabela: "Aço carbono|2", espessura: 2, raio: 2, fatorK: 0.44,
        inverter: false, profundidade: 50, planoMedio: false, inverterDirecao: false,
      };
    case "flangeAresta":
      return {
        ...base, tipo, nome: `FlangeAresta${indice}`, arestas: [], angulo: 90, comprimento: 20, medicao: "externoVirtual",
        posicao: "materialInterno", inverter: false, raioProprio: false, raio: 2, deslocInicio: 0, deslocFim: 0, folga: 0.25,
      };
    case "bainha":
      return {
        ...base, tipo, nome: `Bainha${indice}`, arestas: [], estilo: "fechada", comprimento: 10, folga: 1, angulo: 270, raio: 3,
        inverter: false, posicao: "materialInterno",
      };
    case "abaChapa":
      return { ...base, tipo, nome: `Aba${indice}` };
    case "corteChapa":
      return { ...base, tipo, nome: `CorteChapa${indice}` };
    case "meiaEsquadria":
      return {
        ...base, tipo, nome: `FlangeMeiaEsquadria${indice}`, arestas: [], posicao: "materialInterno", inverter: false,
        raioProprio: false, raio: 2, folga: 0.25,
      };
    case "junta":
      return {
        ...base, tipo, nome: `Junta${indice}`, deslocamento: 10, medicao: "mesmoLado", angulo: 90, posicao: "centro",
        inverter: false, inverterFixo: false, raioProprio: false, raio: 2,
      };
    case "dobraEsboco":
      return {
        ...base, tipo, nome: `DobraEsboçada${indice}`, angulo: 90, posicao: "centro", inverter: false, inverterFixo: false,
        raioProprio: false, raio: 2,
      };
    case "fecharCanto":
      return { ...base, tipo, nome: `FecharCanto${indice}`, tipoCanto: "meiaEsquadria", folga: 0.25 };
    case "alivioCanto":
      return { ...base, tipo, nome: `AlívioDeCanto${indice}`, tipoAlivio: "retangular", tamanho: 0 };
    case "quebrarCanto":
      return { ...base, tipo, nome: `QuebrarCanto${indice}`, arestas: [], tipoQuebra: "chanfro", distancia: 5 };
    case "desdobrar":
      return { ...base, tipo, nome: `Desdobrar${indice}`, dobras: [], todas: true };
    case "dobrar":
      return { ...base, tipo, nome: `Dobrar${indice}` };
    case "converterChapa":
      return {
        ...base, tipo, nome: `ConverterEmChapa${indice}`, arestas: [], tabela: "Aço carbono|2", espessura: 2, raio: 2, fatorK: 0.44,
        inverter: false, folga: 0.25,
      };
    case "curva":
      return {
        ...base, tipo, nome: `Curva${indice}`, modo: "helice", definicao: "passoRevolucao", passo: 5, revolucoes: 4, altura: 20,
        anguloInicial: 0, horario: false, inverter: false, conica: { ativa: false, angulo: 10, paraFora: false },
        pontosTexto: "0; 0; 0\n20; 0; 10\n40; 20; 10", fechada: false, pontos: [], itens: [],
        projecao: "esbocoEmFaces", faces: [], bidirecional: false,
      };
  }
}

export const ROTULO_TIPO: Record<Feature["tipo"], string> = {
  esboco: "Esboço",
  extrusao: "Extrusão",
  revolucao: "Revolução",
  filete: "Filete",
  chanfro: "Chanfro",
  casca: "Casca",
  inclinacao: "Inclinação",
  nervura: "Nervura",
  furo: "Furo",
  varredura: "Varredura",
  loft: "Loft",
  padraoLinear: "Padrão linear",
  padraoCircular: "Padrão circular",
  espelhar: "Espelhar",
  planoRef: "Plano",
  eixoRef: "Eixo",
  curva: "Curva",
  flangeBase: "Flange base",
  flangeAresta: "Flange de aresta",
  bainha: "Bainha",
  abaChapa: "Aba",
  corteChapa: "Corte na chapa",
  dobraEsboco: "Dobra esboçada",
  junta: "Junta",
  meiaEsquadria: "Flange de meia-esquadria",
  fecharCanto: "Fechar canto",
  alivioCanto: "Alívio de canto",
  quebrarCanto: "Quebrar canto",
  desdobrar: "Desdobrar",
  dobrar: "Dobrar",
  converterChapa: "Converter em chapa",
  importado: "Corpo importado",
  moverFace: "Mover face",
  excluirFace: "Excluir face",
  substituirFace: "Substituir face",
  pontoRef: "Ponto",
  sistemaCoord: "Sistema de coordenadas",
  escala: "Escala",
  domo: "Domo",
  moverCorpo: "Mover/Copiar corpo",
  excluirCorpo: "Excluir/Manter corpo",
  combinar: "Combinar",
  dividir: "Dividir",
  rosca: "Rosca",
  engrenagem: "Engrenagem",
  asa: "Asa",
  aeronave: "Aeronave",
  fuselagem: "Fuselagem",
  carenagem: "Carenagem",
  estrutura: "Estrutura",
  componente: "Componente",
  linhaParticao: "Linha de partição",
  inserirPeca: "Peça inserida",
};

/**
 * Esboços consumidos pelo recurso (aparecem aninhados nele na árvore e podem ser excluídos
 * junto como "absorvidos").
 */
export function esbocosAbsorvidos(f: Feature): string[] {
  if (f.tipo === "loft") {
    return [...f.perfis, ...f.guias, ...f.linhaCentro]
      .flatMap((r) => (r.tipo === "esboco" ? [r.id] : []))
      .filter((id, i, a) => a.indexOf(id) === i);
  }
  if (f.tipo === "varredura") {
    return [f.perfil, ...f.trajetoria, ...f.guias]
      .flatMap((r) => (r?.tipo === "esboco" ? [r.id] : []))
      .filter((id, i, a) => a.indexOf(id) === i);
  }
  if (f.tipo === "curva") {
    return [f.base, f.esboco, f.esboco2].flatMap((r) => (r?.tipo === "esboco" ? [r.id] : []));
  }
  if (f.tipo === "asa") {
    return [f.curvaAtaque, f.curvaFuga, f.curvaDiedro]
      .flatMap((r) => (r?.tipo === "esboco" ? [r.id] : []))
      .filter((id, i, a) => a.indexOf(id) === i);
  }
  // o esboço continua guardado ao trocar o modo, mas só a extrusão o usa
  if (f.tipo === "fuselagem" && f.modo !== "extrusao") return [];
  return "esboco" in f && f.esboco ? [f.esboco] : [];
}

/** Lê arquivos antigos e completa campos novos com valores padrão. */
export function validarDocumento(dados: unknown): Documento {
  const d = dados as Documento;
  // nomes antigos do programa: "jlscad" (.jlscad) e "cad-tablet" (.cadt)
  if (!d || !["wjcad", "jlscad", "cad-tablet"].includes(d.formato as string) || !Array.isArray(d.features)) {
    throw new Error("Arquivo não é uma peça WJCAD válida.");
  }
  d.formato = "wjcad";
  if ((d.versao ?? 1) < 3) migrarParaYParaCima(d);
  if ("fichas" in d) {
    d.fichas = lerFichas(d.fichas);
    if (!d.fichas) delete d.fichas;
  }
  for (const f of d.features) {
    if (f.tipo === "flangeAresta") f.folga ??= 0.25;
    if (f.tipo === "asa") {
      f.guiada ??= false; // F3a: só tabela
      f.envergaduraMax ??= 0;
      for (const e of f.estacoes) e.eixoTorcao ??= EIXO_TORCAO; // até a F3b o eixo era fixo
      if (f.pose) f.pose = lerPose(f.pose);
      if ("superficies" in f) {
        f.superficies = lerSuperficies(f.superficies);
        if (!f.superficies) delete f.superficies;
      }
      if ("winglet" in f) {
        f.winglet = lerWinglet(f.winglet, f.estacoes[f.estacoes.length - 1].perfil);
        if (!f.winglet) delete f.winglet;
      }
    }
    if (f.tipo === "aeronave") {
      f.carenagemAutomatica ??= true;
      f.unir ??= "aoExportar";
      if (f.semCarenagem && !Array.isArray(f.semCarenagem)) delete f.semCarenagem;
    }
    if (f.tipo === "fuselagem") {
      // campo que falta ou veio torto ganha o neutro; medida errada fica, e o motor a recusa dizendo onde está
      f.pose = lerPose(f.pose ?? {});
      f.espelhar = f.espelhar === true;
      if (!["secoes", "extrusao", "revolucao"].includes(f.modo)) f.modo = "secoes";
      f.secoes = (Array.isArray(f.secoes) ? f.secoes : []).filter((s) => s && typeof s === "object");
      let id = Math.max(0, ...f.secoes.map((s) => (Number.isFinite(s.id) ? s.id : 0)));
      const usados = new Set<number>();
      for (const s of f.secoes) {
        s.centroY ??= 0;
        s.canto ??= 0;
        if (!Number.isFinite(s.id) || usados.has(s.id)) s.id = ++id;
        usados.add(s.id);
      }
    }
    if (f.tipo === "estrutura") lerEstrutura(f);
    if (f.tipo === "componente") lerComponente(f);
    if (f.tipo === "carenagem") {
      for (const k of ["aeronave", "asa", "fuselagem"] as const) if (typeof f[k] !== "string") f[k] = "";
      for (const k of ["raio", "cauda"] as const) if (typeof f[k] !== "number") f[k] = CARENAGEM_NEUTRA[k];
      if (typeof f.automatica !== "boolean") f.automatica = CARENAGEM_NEUTRA.automatica;
    }
    if (f.tipo === "extrusao" || f.tipo === "revolucao" || f.tipo === "varredura" || f.tipo === "loft") f.mesclar ??= true;
    if (f.tipo === "extrusao") {
      // versão 1: profundidade negativa = sentido oposto
      if (f.profundidade < 0) {
        f.profundidade = -f.profundidade;
        f.inverter = !f.inverter;
      }
      f.de ??= { tipo: "plano", dist: 0, inverter: false };
      f.condicao ??= { tipo: "cego", dist: f.profundidade };
      f.inclinacao ??= { ativa: false, angulo: 5, paraFora: false };
      f.direcao2 ??= { ativa: false, condicao: { tipo: "cego", dist: 10 }, inclinacao: { ativa: false, angulo: 5, paraFora: false } };
      f.fino ??= FINO_PADRAO();
    } else if (f.tipo === "revolucao") {
      f.direcao2 ??= { ativa: false, angulo: 90 };
      f.fino ??= FINO_PADRAO();
    } else if (f.tipo === "filete" || f.tipo === "chanfro") {
      f.itens ??= [];
    } else if (f.tipo === "loft") {
      f.guias ??= [];
      f.linhaCentro ??= [];
      f.fino ??= FINO_PADRAO();
    } else if (f.tipo === "varredura") {
      f.trajetoria ??= [];
      f.guias ??= [];
      f.fino ??= FINO_PADRAO();
    }
  }
  d.versao = 3;
  if (typeof d.corPeca !== "number") delete d.corPeca;
  if (!Array.isArray(d.aparencias)) delete d.aparencias;
  else d.aparencias = d.aparencias.filter((a) => a && typeof a.cor === "number" && ((a.alvo === "face" && a.ass?.centro) || (a.alvo === "corpo" && a.corpo?.centro)));
  return d;
}

/**
 * Arquivos até a versão 2 eram Z para cima. Gira o modelo −90° em X — (x, y, z) → (x, z, −y) —
 * e troca os planos XY ↔ XZ: as bases dos planos coincidem exatamente, então os esboços (2D)
 * continuam iguais e a peça só passa a ficar "de pé" com Y para cima.
 */
function migrarParaYParaCima(d: Documento) {
  const plano = (p: unknown) => (p === "XY" ? "XZ" : p === "XZ" ? "XY" : p);
  const ehVec3 = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number");
  const visitar = (o: unknown): unknown => {
    if (ehVec3(o)) return [o[0], o[2], -o[1]];
    if (Array.isArray(o)) return o.map(visitar);
    if (!o || typeof o !== "object") return o;
    const r = o as Record<string, unknown>;
    for (const [k, v] of Object.entries(r)) r[k] = visitar(v);
    if (typeof r.plano === "string") r.plano = plano(r.plano);
    if (r.tipo === "plano" && typeof r.id === "string") r.id = plano(r.id);
    if (r.tipo === "eixo" && (r.id === "Y" || r.id === "Z")) r.id = r.id === "Y" ? "Z" : "Y";
    return r;
  };
  d.features = d.features.map((f) => visitar(f) as Feature);
}

/**
 * Nome livre na árvore: se já existe, troca o número final pelo maior número da mesma base + 1
 * ("Corte4" com Corte4 existente → "Corte5"). Evita nomes repetidos depois de excluir recursos.
 */
export function nomeUnico(existentes: string[], nome: string): string {
  if (!existentes.includes(nome)) return nome;
  const base = nome.replace(/\s*\d+$/, "");
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let max = 0;
  for (const n of existentes) {
    const m = n.match(new RegExp(`^${esc}\\s*(\\d+)$`));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${base}${max + 1}`;
}

/** Bytes → base64 (em blocos: arquivos de vários MB não estouram a pilha). */
export function paraBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deBase64(t: string): Uint8Array {
  const s = atob(t);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

/** Documento novo com um corpo importado (STEP/STL) como primeiro recurso. */
/** `base64`: o conteúdo já codificado (no navegador, o FileReader faz isso sem travar a tela). */
export function documentoImportado(nomeArquivo: string, bytes: Uint8Array, base64?: string): Documento {
  const ext = nomeArquivo.toLowerCase().split(".").pop() ?? "";
  const formato = ext === "stl" ? "stl" : "step";
  const d = documentoVazio();
  d.nome = nomeArquivo.replace(/\.[^.]+$/, "") || "Importado";
  const malha = formato === "stl" && contarTriangulosStl(bytes) > LIMITE_TRIANGULOS_SOLIDO;
  d.features = [{ id: novoId(), nome: malha ? "Malha1" : "Importado1", suprimida: false, tipo: "importado", formato, arquivo: nomeArquivo, dados: base64 ?? paraBase64(bytes), ...(malha ? { malha } : {}) }];
  return d;
}

/**
 * Fotografia do documento (desfazer) sem repetir o conteúdo de corpos importados (vários MB):
 * cada `dados` grande vira uma etiqueta e o conteúdo fica uma vez só em `guardados`.
 */
export function fotografiaLeve(d: unknown, guardados: Map<string, string>): string {
  return JSON.stringify(d, function (k, v) {
    if (k !== "dados" || typeof v !== "string" || v.length < 4096) return v;
    const id = `@importado:${(this as { id?: string }).id}:${v.length}:${v.slice(-32)}`;
    guardados.set(id, v);
    return id;
  });
}
export function revelarFotografia<T>(json: string, guardados: Map<string, string>): T {
  return JSON.parse(json, (k, v) => (k === "dados" && typeof v === "string" && v.startsWith("@importado:") ? guardados.get(v) ?? v : v));
}

/** O recurso usa geometria de outro componente da montagem (marca "->" na árvore). */
export function temReferenciaDeContexto(f: Feature): boolean {
  return JSON.stringify(f).includes('"ctx":');
}

/** Prefixo do conteúdo importado já enviado ao kernel (vai só a assinatura). */
export const PREFIXO_ENVIADO = "@enviado:";
/** Conteúdo importado grande (base64) que vai ao kernel uma vez só. */
export const LIMITE_DADOS_UMA_VEZ = 1_000_000;

/** Assinatura do conteúdo de um corpo importado (igual na interface e no kernel). */
export function assinaturaDados(id: string, dados: string): string {
  return dados.startsWith(PREFIXO_ENVIADO) ? dados.slice(PREFIXO_ENVIADO.length) : `${id}:${dados.length}:${dados.slice(0, 64)}:${dados.slice(-64)}`;
}
