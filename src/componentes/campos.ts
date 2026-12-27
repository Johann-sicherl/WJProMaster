// Parâmetros de cada categoria da base de componentes (docs/global/componentes-aeromodelo.md §1.2): todos os do pedido
// do Johann, mais os que a forma e o amparo usam. Fabricante, modelo, código, situação e fontes ficam no próprio Registro.
// O valor na base está SEMPRE na unidade daqui; a tela converte (unidades.ts).
import type { Campo, Categoria, Registro, Valor } from "./tipos";

type Extra = Omit<Campo, "rotulo" | "unidade" | "grupo">;
type Campos = Record<string, Campo>;

const num = (grupo: Campo["grupo"]) => (rotulo: string, unidade: string, extra: Extra = {}): Campo => ({ rotulo, unidade, grupo, ...extra });
const med = num("medidas");
const fix = num("fixacao");
const ele = num("eletrica");
const des = num("desempenho");
const out = num("outros");
const texto = (grupo: Campo["grupo"], rotulo: string, opcoes?: string[]): Campo => ({ rotulo, unidade: "", grupo, valor: "texto", ...(opcoes ? { opcoes, filtro: "lista" as const } : {}) });
const logico = (grupo: Campo["grupo"], rotulo: string): Campo => ({ rotulo, unidade: "", grupo, valor: "logico", filtro: "lista" });

const FORMA: Extra = { exige: "forma", filtro: "faixa" };
const APOIO: Extra = { exige: "apoio" };
const FAIXA: Extra = { filtro: "faixa" };
const ZERO: Extra = { aceita: "zero" };
const LIVRE: Extra = { aceita: "negativo" };

/** Em todas as categorias. Imagem, desenho e CAD são só o link: nada de terceiros entra no app. */
const COMUNS: Campos = {
  massa: med("Peso", "g", FAIXA),
  descricao: texto("outros", "Descrição"),
  codigoReferencia: texto("outros", "Código de referência do fabricante"),
  imagem: texto("outros", "Imagem (link)"),
  desenho: texto("outros", "Desenho técnico dimensional (link)"),
  arquivoCad: texto("outros", "Arquivo CAD, STEP ou STL (link)"),
  observacoes: texto("outros", "Observações"),
};

const caixa = (extra: Extra): Campos => ({
  comprimento: med("Comprimento", "mm", extra),
  largura: med("Largura", "mm", extra),
  altura: med("Altura", "mm", extra),
});

const tensoes = (): Campos => ({
  tensaoMin: ele("Tensão mínima de operação", "V", FAIXA),
  tensaoNominal: ele("Tensão nominal de operação", "V"),
  tensaoMax: ele("Tensão máxima de operação", "V", FAIXA),
});

const temperaturas = (): Campos => ({
  temperaturaMin: out("Temperatura mínima de operação", "°C", LIVRE),
  temperaturaMax: out("Temperatura máxima de operação", "°C", LIVRE),
});

const estrias = (): Campos => ({
  estrias: fix("Número de estrias", "", FAIXA),
  estriasDiametro: fix("Diâmetro das estrias", "mm"),
  estriasPerfil: { ...texto("fixacao", "Perfil das estrias"), filtro: "lista" },
  estriasProfundidade: fix("Profundidade das estrias", "mm"),
});

const consumo = (): Campos => ({
  consumoLenta: des("Consumo de combustível em marcha lenta", "ml/min"),
  consumoLentaMassa: des("Consumo de combustível em marcha lenta (massa)", "g/min"),
  consumoMax: des("Consumo de combustível em potência máxima", "ml/min"),
  consumoMaxMassa: des("Consumo de combustível em potência máxima (massa)", "g/min"),
  consumoHora: des("Consumo de combustível por hora", "L/h", { condicao: ["rotacao"] }),
  consumoHoraMassa: des("Consumo de combustível por hora (massa)", "kg/h", { condicao: ["rotacao"] }),
});

const ENSAIO_MOTOR: Extra = { condicao: ["tensao", "helice"] };
const POR_TENSAO: Extra = { condicaoSugerida: ["tensao"] };

const servo: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de servo", ["analógico", "digital"]),
  ...caixa(FORMA),
  comprimentoComAbas: fix("Comprimento total com as abas", "mm", APOIO),
  abaEspessura: fix("Espessura da aba", "mm", APOIO),
  abaAltura: fix("Altura da base até a face de baixo da aba", "mm", APOIO),
  dimensoesMontagem: texto("fixacao", "Dimensões de montagem"),
  furosEntreX: fix("Distância entre furos de fixação no comprimento", "mm", APOIO),
  furosEntreZ: fix("Distância entre furos de fixação na largura (0 = um furo por aba)", "mm", { ...APOIO, ...ZERO }),
  furoDiametro: fix("Diâmetro dos furos de fixação", "mm", APOIO),
  eixoBorda: fix("Posição do eixo: distância até a ponta mais próxima do corpo, sem a aba", "mm", APOIO),
  alturaComEixo: med("Altura total com o eixo", "mm"),
  ...tensoes(),
  torque: des("Torque", "N·m", { filtro: "faixa", condicao: ["tensao"] }),
  velocidade: des("Velocidade", "s/60°", { filtro: "faixa", condicao: ["tensao"] }),
  amplitude: des("Amplitude angular de operação", "°", FAIXA),
  limiteMecanico: des("Limite mecânico de rotação", "°"),
  frequenciaMin: ele("Frequência mínima de atualização do sinal", "Hz"),
  frequenciaMax: ele("Frequência máxima de atualização do sinal", "Hz", FAIXA),
  pulsoMin: ele("Largura mínima do pulso PWM", "µs"),
  pulsoMax: ele("Largura máxima do pulso PWM", "µs"),
  pulsoNeutro: ele("Largura do pulso de posição neutra", "µs"),
  tensaoSinal: ele("Tensão do sinal de comando", "V"),
  corrente: ele("Corrente de operação", "A", POR_TENSAO),
  correnteRepouso: ele("Corrente em repouso", "A", POR_TENSAO),
  correnteSemCarga: ele("Corrente sem carga", "A", POR_TENSAO),
  correnteBloqueio: ele("Corrente de bloqueio", "A", POR_TENSAO),
  tipoMotor: texto("eletrica", "Tipo de motor", ["com escovas", "sem núcleo", "sem escovas"]),
  tipoEngrenagem: texto("material", "Tipo de engrenagem"),
  materialEngrenagem: { ...texto("material", "Material das engrenagens"), filtro: "lista" },
  material: { ...texto("material", "Material da carcaça"), filtro: "lista" },
  rolamentos: out("Número de rolamentos", "", ZERO),
  ...estrias(),
  roscaBraco: texto("fixacao", "Rosca do parafuso de fixação do braço"),
  modulacao: texto("eletrica", "Tipo de modulação"),
  resolucao: ele("Resolução", "passos"),
  deadband: ele("Deadband", "µs", ZERO),
  protocolo: { ...texto("eletrica", "Protocolo de comunicação"), filtro: "lista" },
  sentido: texto("desempenho", "Sentido de rotação", ["horário", "anti-horário", "reversível"]),
  programavel: logico("eletrica", "Possibilidade de programação"),
  ...temperaturas(),
  caboComprimento: ele("Comprimento dos cabos", "mm", ZERO),
  conector: { ...texto("eletrica", "Tipo de conector"), filtro: "lista" },
  protecao: texto("outros", "Grau de proteção"),
};

const motorEletrico: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de motor", ["com escovas", "sem escovas", "inrunner", "outrunner", "EDF", "helicóptero", "avião", "drone", "com caixa de redução"]),
  diametro: med("Diâmetro externo", "mm", FORMA),
  comprimento: med("Comprimento total", "mm", FORMA),
  comprimentoCarcaca: med("Comprimento da carcaça", "mm"),
  eixoDiametro: med("Diâmetro do eixo", "mm", FORMA),
  eixoComprimento: med("Comprimento do eixo", "mm", ZERO),
  estatorDiametro: med("Diâmetro do estator", "mm", FAIXA),
  estatorComprimento: med("Comprimento do estator", "mm"),
  dimensoesMontagem: texto("fixacao", "Dimensões de montagem"),
  furosPcd: fix("Diâmetro do círculo dos furos de fixação (PCD)", "mm", APOIO),
  furosX: fix("Distância entre furos de fixação, primeira direção", "mm", APOIO),
  furosY: fix("Distância entre furos de fixação, segunda direção", "mm", APOIO),
  furosQuantidade: fix("Número de furos de fixação", ""),
  rosca: { ...texto("fixacao", "Rosca dos furos de fixação"), exige: "apoio" },
  livreAtras: fix("Diâmetro livre atrás do motor (eixo e trava)", "mm", { ...APOIO, ...ZERO }),
  kv: ele("Constante KV (RPM/V)", "RPM/V", FAIXA),
  kt: ele("Constante de torque", "N·m/A"),
  polos: ele("Número de polos", ""),
  ranhuras: ele("Número de ranhuras do estator", ""),
  ...tensoes(),
  celulasMin: ele("Número mínimo de células da bateria", "", FAIXA),
  celulasMax: ele("Número máximo de células da bateria", "", FAIXA),
  correnteMax: ele("Corrente máxima", "A", FAIXA),
  correnteContinua: ele("Corrente contínua", "A", FAIXA),
  correnteSemCarga: ele("Corrente sem carga", "A", POR_TENSAO),
  correntePico: ele("Corrente de pico", "A", { condicaoSugerida: ["tempo"] }),
  resistencia: ele("Resistência interna", "mΩ"),
  potenciaMax: des("Potência máxima", "W", FAIXA),
  potenciaContinua: des("Potência contínua", "W", FAIXA),
  rotacaoMax: des("Rotação máxima", "RPM"),
  torqueMax: des("Torque máximo", "N·m"),
  torqueContinuo: des("Torque contínuo", "N·m"),
  eficiencia: des("Eficiência", "%"),
  temperaturaMax: out("Temperatura máxima de operação", "°C", LIVRE),
  refrigeracao: texto("outros", "Tipo de refrigeração"),
  helicesRecomendadas: texto("outros", "Hélices recomendadas"),
  escsRecomendados: texto("outros", "ESCs recomendados"),
  bateriasRecomendadas: texto("outros", "Baterias recomendadas"),
  empuxo: des("Empuxo estático", "N", { filtro: "faixa", ...ENSAIO_MOTOR }),
  empuxoDinamico: des("Empuxo dinâmico", "N", { condicao: ["tensao", "helice", "velocidade"] }),
  correnteEnsaio: des("Consumo elétrico: corrente no ensaio", "A", ENSAIO_MOTOR),
  potenciaEnsaio: des("Consumo elétrico: potência no ensaio", "W", ENSAIO_MOTOR),
  rotacaoEnsaio: des("Rotação no ensaio", "RPM", ENSAIO_MOTOR),
  material: texto("material", "Material"),
};

const esc: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de ESC", ["para motor com escovas", "para motor sem escovas"]),
  ...caixa(FORMA),
  massa: med("Peso com cabos", "g", FAIXA),
  massaSemCabos: med("Peso sem cabos", "g"),
  ladoDissipador: texto("fixacao", "Lado do dissipador"),
  ...tensoes(),
  celulasMin: ele("Número mínimo de células suportadas", "", FAIXA),
  celulasMax: ele("Número máximo de células suportadas", "", FAIXA),
  correnteContinua: ele("Corrente contínua", "A", FAIXA),
  correntePico: ele("Corrente de pico", "A", { condicaoSugerida: ["tempo"] }),
  tempoPico: ele("Tempo máximo em corrente de pico", "s"),
  potenciaMax: des("Potência máxima", "W"),
  resistencia: ele("Resistência interna", "mΩ"),
  frequenciaPwm: ele("Frequência PWM de chaveamento", "Hz"),
  frequenciaSinal: ele("Frequência do sinal de comando", "Hz"),
  pulsoMin: ele("Largura mínima de pulso de comando", "µs"),
  pulsoMax: ele("Largura máxima de pulso de comando", "µs"),
  tensaoSinal: ele("Tensão do sinal de comando", "V"),
  temBec: logico("eletrica", "ESC com ou sem BEC"),
  becTipo: texto("eletrica", "Tipo de BEC", ["linear", "chaveado"]),
  becTensao: ele("Tensão de saída do BEC (a maior, se ajustável)", "V", FAIXA),
  becTensoes: texto("eletrica", "Tensões ajustáveis do BEC"),
  becCorrente: ele("Corrente contínua do BEC", "A", FAIXA),
  becCorrentePico: ele("Corrente de pico do BEC", "A"),
  opto: logico("eletrica", "Isolamento óptico (OPTO)"),
  motorSuportado: texto("eletrica", "Tipo de motor suportado"),
  rotacaoEletricaMax: des("Rotação elétrica máxima", "RPM"),
  polosCompativeis: texto("eletrica", "Compatibilidade com número de polos do motor"),
  timing: texto("eletrica", "Timing"),
  governor: logico("eletrica", "Modo Governor"),
  governorTipos: texto("eletrica", "Tipos de Governor"),
  softStart: logico("eletrica", "Soft Start"),
  freio: logico("eletrica", "Freio eletrônico"),
  reversao: logico("eletrica", "Reversão de rotação"),
  protSobrecorrente: logico("eletrica", "Proteção contra sobrecorrente"),
  protSobretensao: logico("eletrica", "Proteção contra sobretensão"),
  protSubtensao: logico("eletrica", "Proteção contra subtensão"),
  protTermica: logico("eletrica", "Proteção térmica"),
  protPerdaSinal: logico("eletrica", "Proteção contra perda de sinal"),
  telemetria: logico("eletrica", "Telemetria"),
  protocolo: { ...texto("eletrica", "Protocolos de comunicação"), filtro: "lista" },
  refrigeracao: texto("outros", "Tipo de refrigeração"),
  temperaturaMax: out("Temperatura máxima de operação", "°C", LIVRE),
  conector: { ...texto("eletrica", "Tipo de conector"), filtro: "lista" },
  caboBitola: ele("Bitola dos cabos", "AWG", ZERO),
  caboComprimento: ele("Comprimento dos cabos", "mm", ZERO),
  programavel: logico("eletrica", "Possibilidade de programação"),
  interfaceProgramacao: texto("eletrica", "Interface de programação"),
  material: texto("material", "Material"),
};

const bateria: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de bateria", ["LiPo", "LiHV", "Li-ion", "LiFePO4", "NiMH", "NiCd"]),
  quimica: texto("material", "Composição química"),
  ...caixa(FORMA),
  massa: med("Peso", "g", FORMA),
  capacidade: ele("Capacidade nominal", "mAh", FAIXA),
  capacidadeMedida: ele("Capacidade real medida", "mAh"),
  celulaTensaoNominal: ele("Tensão nominal por célula", "V"),
  celulaTensaoMax: ele("Tensão máxima por célula", "V"),
  celulaTensaoMin: ele("Tensão mínima por célula", "V"),
  tensaoNominal: ele("Tensão nominal do conjunto", "V", FAIXA),
  tensaoMax: ele("Tensão máxima do conjunto", "V"),
  tensaoMin: ele("Tensão mínima do conjunto", "V"),
  celulas: ele("Número de células em série", "", FAIXA),
  celulasParalelo: ele("Número de células em paralelo", ""),
  descargaC: ele("Taxa de descarga contínua (C)", "C", FAIXA),
  descargaPicoC: ele("Taxa de descarga de pico (C)", "C", { condicaoSugerida: ["tempo"] }),
  correnteContinua: ele("Corrente máxima de descarga contínua", "A"),
  correntePico: ele("Corrente máxima de descarga de pico", "A", { condicaoSugerida: ["tempo"] }),
  correnteCarga: ele("Corrente máxima de carregamento", "A"),
  cargaC: ele("Taxa máxima de carregamento", "C"),
  resistenciaCelula: ele("Resistência interna por célula", "mΩ"),
  resistencia: ele("Resistência interna total", "mΩ"),
  energia: ele("Energia armazenada (Wh)", "Wh"),
  energiaEspecifica: ele("Energia específica (Wh/kg)", "Wh/kg"),
  conector: { ...texto("eletrica", "Tipo de conector de potência"), filtro: "lista" },
  conectorBalanco: { ...texto("eletrica", "Tipo de conector de balanceamento"), filtro: "lista" },
  caboComprimento: ele("Comprimento dos cabos", "mm", ZERO),
  caboBitola: ele("Bitola dos cabos", "AWG", ZERO),
  ...temperaturas(),
  tensaoArmazenamento: ele("Tensão de armazenamento, por célula", "V"),
  vidaUtil: texto("outros", "Vida útil estimada"),
  ciclos: out("Número de ciclos", ""),
  material: texto("material", "Material"),
};

const receptor: Campos = {
  ...COMUNS,
  ...caixa(FORMA),
  ladoConectores: { ...texto("fixacao", "Lado dos conectores", ["ponta", "lateral", "em cima"]), exige: "apoio" },
  ...tensoes(),
  corrente: ele("Corrente de consumo", "A", POR_TENSAO),
  canais: ele("Número de canais", "", FAIXA),
  saidasPwm: ele("Número de saídas PWM", "", { filtro: "faixa", ...ZERO }),
  frequencia: ele("Frequência de transmissão", "MHz"),
  protocolo: { ...texto("eletrica", "Protocolo de comunicação"), filtro: "lista" },
  alcance: des("Alcance declarado", "m"),
  antenas: ele("Número de antenas", "", ZERO),
  antenaComprimento: ele("Comprimento das antenas", "mm", ZERO),
  frequenciaCanais: ele("Frequência de atualização dos canais", "Hz"),
  resolucao: ele("Resolução dos canais", "passos"),
  pulsoMin: ele("Largura mínima de pulso dos canais", "µs"),
  pulsoMax: ele("Largura máxima de pulso dos canais", "µs"),
  transmissores: texto("outros", "Compatibilidade com transmissores"),
  pwm: logico("eletrica", "Saída PWM"),
  ppm: logico("eletrica", "Saída PPM"),
  sbus: logico("eletrica", "S.Bus"),
  sbus2: logico("eletrica", "S.Bus2"),
  srxl: logico("eletrica", "SRXL"),
  srxl2: logico("eletrica", "SRXL2"),
  crsf: logico("eletrica", "CRSF"),
  expressLrs: logico("eletrica", "ExpressLRS"),
  telemetria: logico("eletrica", "Telemetria"),
  giroscopio: logico("eletrica", "Giroscópio integrado"),
  estabilizacao: logico("eletrica", "Estabilização de voo"),
  failsafe: logico("eletrica", "Failsafe"),
  redundancia: logico("eletrica", "Redundância de alimentação"),
  satelites: texto("eletrica", "Compatibilidade com receptores satélites"),
  conector: { ...texto("eletrica", "Tipo de conector"), filtro: "lista" },
  correnteBarramento: ele("Corrente máxima suportada pelo barramento de alimentação", "A"),
  ...temperaturas(),
  material: texto("material", "Material"),
};

const AVANCO: Extra = { ...ZERO, condicao: ["rotacao", ["velocidade", "avanco"]] };

const helice: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de hélice", ["passo fixo", "passo variável", "dobrável", "tratora", "propulsora", "acrobático", "3D", "F3A", "IMAC", "escala", "drone"]),
  familia: { ...texto("outros", "Família da hélice"), filtro: "lista" },
  diametro: med("Diâmetro", "mm", FORMA),
  passo: med("Passo", "mm", FORMA),
  pas: med("Número de pás", "", FORMA),
  material: texto("material", "Material", ["madeira", "nylon", "plástico", "fibra de vidro", "fibra de carbono", "compósito"]),
  inercia: med("Momento de inércia", "kg·m²"),
  cuboDiametro: fix("Diâmetro do cubo", "mm"),
  cuboEspessura: fix("Espessura do cubo", "mm"),
  furoCentral: fix("Diâmetro do furo central", "mm"),
  furoDiametro: fix("Diâmetro dos furos de fixação", "mm"),
  furosQuantidade: fix("Número de furos de fixação", "", ZERO),
  furosPcd: fix("Diâmetro do círculo de furação (PCD)", "mm"),
  dimensoesMontagem: texto("fixacao", "Dimensões de fixação"),
  paLargura: med("Largura das pás", "mm"),
  paEspessura: med("Espessura das pás", "mm"),
  perfil: texto("medidas", "Perfil aerodinâmico"),
  sentido: texto("outros", "Sentido de rotação (CW ou CCW)", ["CW", "CCW"]),
  rotacaoMax: des("Rotação máxima admissível", "RPM"),
  aplicacao: texto("outros", "Aplicação em motor elétrico ou a combustão", ["elétrico", "combustão"]),
  empuxo: des("Empuxo estático", "N", { condicao: ["rotacao"] }),
  empuxoDinamico: des("Empuxo dinâmico", "N", { ...AVANCO, aceita: "negativo" }),
  torque: des("Torque necessário", "N·m", { ...AVANCO, aceita: "negativo" }),
  potencia: des("Potência absorvida", "W", { ...AVANCO, aceita: "negativo" }),
  eficiencia: des("Eficiência aerodinâmica", "%", { ...AVANCO, aceita: "negativo" }),
  ct: des("Coeficiente de empuxo (Ct)", "", { ...AVANCO, aceita: "negativo" }),
  cp: des("Coeficiente de potência (Cp)", "", { ...AVANCO, aceita: "negativo" }),
  avancoMax: des("Coeficiente de avanço (J) com empuxo zero", ""),
  velocidadePasso: des("Velocidade teórica de passo", "m/s", { condicao: ["rotacao"] }),
  velocidadePonta: des("Velocidade da ponta da pá", "m/s", { condicao: ["rotacao"] }),
};

const braco: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de braço", ["simples", "duplo", "cruz", "circular", "estrela", "deslocado", "ajustável", "duplo para pull-pull", "aperto lateral", "reforçado", "com proteção mecânica"]),
  material: texto("material", "Material", ["nylon", "ABS", "polímero reforçado", "alumínio", "alumínio 6061-T6", "alumínio 7075-T6", "fibra de carbono", "aço", "titânio"]),
  massa: med("Peso sem parafusos", "g", FAIXA),
  massaComParafusos: med("Peso com parafusos", "g"),
  comprimento: med("Comprimento total", "mm"),
  largura: med("Largura total", "mm"),
  altura: med("Altura total", "mm"),
  espessura: med("Espessura", "mm", { exige: "forma" }),
  comprimentoUtil: med("Comprimento útil do braço", "mm", FORMA),
  furosEntre: fix("Distância entre furos", "mm"),
  furosQuantidade: fix("Quantidade de furos", ""),
  cuboDiametro: fix("Diâmetro externo do cubo", "mm"),
  ...estrias(),
  offset: med("Ângulo de deslocamento (offset)", "°", LIVRE),
  fixacaoEixo: texto("fixacao", "Tipo de fixação no eixo"),
  roscaCentral: texto("fixacao", "Rosca do parafuso central"),
  parafusoCentral: texto("fixacao", "Dimensões do parafuso central"),
  parafusoAperto: texto("fixacao", "Dimensões dos parafusos de aperto lateral"),
  torqueMax: des("Torque máximo admissível", "N·m"),
  forcaMax: des("Força máxima admissível", "N"),
  fabricantesCompativeis: texto("outros", "Compatibilidade com fabricantes de servos"),
  servosCompativeis: texto("outros", "Compatibilidade com modelos específicos de servos"),
};

const horn: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de horn", ["simples", "duplo", "ajustável", "base plana", "base em T", "embutido", "haste roscada", "pull-pull", "terminal esférico", "terminal garfo"]),
  material: texto("material", "Material", ["nylon", "plástico reforçado", "fibra de carbono", "fibra de vidro", "alumínio", "aço", "G10", "FR4"]),
  massa: med("Peso unitário", "g", FAIXA),
  massaComFixacao: med("Peso com elementos de fixação", "g"),
  comprimento: med("Comprimento total", "mm"),
  largura: med("Largura total", "mm"),
  altura: med("Altura total", "mm"),
  espessura: med("Espessura", "mm", { exige: "forma" }),
  baseComprimento: med("Comprimento da base", "mm", { exige: "forma" }),
  baseLargura: med("Largura da base", "mm", { exige: "forma" }),
  alturaUtil: med("Altura útil", "mm", FORMA),
  furosQuantidade: fix("Número de furos de acionamento", ""),
  furosEntre: fix("Distância entre furos", "mm"),
  offset: fix("Deslocamento do furo em relação à linha de articulação (offset)", "mm", LIVRE),
  furosFixacaoQuantidade: fix("Número de furos de fixação", "", ZERO),
  furoFixacaoDiametro: fix("Diâmetro dos furos de fixação", "mm"),
  furosFixacaoEntre: fix("Espaçamento dos furos de fixação", "mm"),
  insercao: fix("Profundidade de inserção", "mm", ZERO),
  colagemComprimento: fix("Dimensões da região de colagem: comprimento", "mm", APOIO),
  colagemLargura: fix("Dimensões da região de colagem: largura", "mm", APOIO),
  inclinacao: med("Ângulo de inclinação", "°", LIVRE),
  fixacao: texto("fixacao", "Tipo de fixação", ["parafusos", "colagem", "embutido"]),
  forcaMax: des("Força máxima admissível", "N"),
  torqueMax: des("Torque máximo admissível", "N·m"),
  terminais: texto("outros", "Compatibilidade com terminais de comando"),
  superficies: texto("outros", "Compatibilidade com superfícies de comando"),
};

// 2ª leva: os campos já ficam prontos; geradores, dados e o que o amparo exige são da fatia B14.
const motorCombustao: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de motor", ["glow", "gasolina", "diesel", "dois tempos", "quatro tempos", "monocilíndrico", "bicilíndrico", "boxer", "em linha", "radial", "Wankel"]),
  combustivel: { ...texto("outros", "Tipo de combustível"), filtro: "lista" },
  ignicao: { ...texto("outros", "Tipo de ignição"), filtro: "lista" },
  cilindrada: med("Cilindrada", "cm³", FAIXA),
  cilindros: med("Número de cilindros", "", FAIXA),
  cilindroDiametro: med("Diâmetro do cilindro", "mm"),
  curso: med("Curso do pistão", "mm"),
  taxaCompressao: med("Taxa de compressão", ""),
  potenciaMax: des("Potência máxima", "W", { filtro: "faixa", condicaoSugerida: ["rotacao"] }),
  rotacaoPotenciaMax: des("Rotação correspondente à potência máxima", "RPM"),
  torqueMax: des("Torque máximo", "N·m", { condicaoSugerida: ["rotacao"] }),
  rotacaoTorqueMax: des("Rotação correspondente ao torque máximo", "RPM"),
  rotacaoMin: des("Rotação mínima", "RPM"),
  rotacaoMax: des("Rotação máxima", "RPM"),
  rotacaoLenta: des("Rotação de marcha lenta", "RPM"),
  massa: med("Peso do motor sem escapamento", "g", FAIXA),
  massaComEscapamento: med("Peso do motor com escapamento", "g"),
  massaIgnicao: med("Peso do sistema de ignição", "g"),
  massaInstalada: med("Peso total instalado", "g"),
  ...caixa(FORMA),
  diametro: med("Diâmetro externo", "mm"),
  dimensoesMontagem: texto("fixacao", "Dimensões de montagem"),
  furosX: fix("Distância entre furos de fixação, primeira direção", "mm"),
  furosY: fix("Distância entre furos de fixação, segunda direção", "mm"),
  furoDiametro: fix("Diâmetro dos furos de fixação", "mm"),
  eixoDiametro: med("Diâmetro do eixo", "mm"),
  eixoComprimento: med("Comprimento do eixo", "mm"),
  eixoRosca: texto("fixacao", "Rosca do eixo"),
  cuboHelice: texto("fixacao", "Dimensões do cubo da hélice"),
  carburador: texto("outros", "Tipo de carburador"),
  escapamento: texto("outros", "Tipo de escapamento"),
  vela: texto("outros", "Tipo de vela"),
  ignicaoTensaoMin: ele("Tensão mínima de alimentação do sistema de ignição", "V"),
  ignicaoTensaoMax: ele("Tensão máxima de alimentação do sistema de ignição", "V"),
  ignicaoCorrente: ele("Consumo elétrico da ignição", "A", { condicaoSugerida: ["tensao", "rotacao"] }),
  oleo: out("Percentual de óleo no combustível", "%", ZERO),
  nitrometano: out("Percentual de nitrometano", "%", ZERO),
  ...consumo(),
  consumoEspecifico: des("Consumo específico de combustível", "g/kWh", { condicao: ["rotacao"] }),
  tanque: out("Capacidade recomendada do tanque", "cm³"),
  helicesRecomendadas: texto("outros", "Hélices recomendadas"),
  ...temperaturas(),
  manutencao: out("Intervalo de manutenção", "h"),
  material: texto("material", "Material"),
};

const turbina: Campos = {
  ...COMUNS,
  tipo: texto("outros", "Tipo de turbina", ["turbojato", "turboélice", "turboeixo"]),
  diametro: med("Diâmetro externo", "mm", FORMA),
  comprimento: med("Comprimento total", "mm", FORMA),
  dimensoesMontagem: texto("fixacao", "Dimensões de montagem"),
  massa: med("Peso da turbina", "g", FAIXA),
  massaEcu: med("Peso da ECU", "g"),
  massaBomba: med("Peso da bomba de combustível", "g"),
  massaAcessorios: med("Peso dos acessórios", "g"),
  massaInstalada: med("Peso total instalado", "g"),
  empuxoMin: des("Empuxo mínimo", "N", ZERO),
  empuxoNominal: des("Empuxo nominal", "N"),
  empuxoMax: des("Empuxo máximo", "N", { filtro: "faixa", condicaoSugerida: ["rotacao"] }),
  rotacaoMin: des("Rotação mínima", "RPM"),
  rotacaoMax: des("Rotação máxima", "RPM"),
  rotacaoLenta: des("Rotação de marcha lenta", "RPM"),
  ...consumo(),
  consumoEspecifico: des("Consumo específico de combustível (SFC)", "kg/(N·h)", { condicao: ["rotacao"] }),
  gasesTemperaturaMin: des("Temperatura mínima dos gases de escape", "°C", LIVRE),
  gasesTemperaturaMax: des("Temperatura máxima dos gases de escape (EGT)", "°C", LIVRE),
  vazaoAr: des("Vazão mássica de ar", "kg/s"),
  taxaCompressao: des("Taxa de compressão", ""),
  tempoAceleracao: des("Tempo de aceleração", "s"),
  tempoDesaceleracao: des("Tempo de desaceleração", "s"),
  tempoPartida: des("Tempo de partida", "s"),
  combustivel: { ...texto("outros", "Tipo de combustível"), filtro: "lista" },
  oleo: out("Percentual de óleo", "%", ZERO),
  partida: { ...texto("outros", "Tipo de partida"), filtro: "lista" },
  ecuModelo: texto("eletrica", "Modelo da ECU"),
  ecuTensaoMin: ele("Tensão mínima de alimentação da ECU", "V"),
  ecuTensaoMax: ele("Tensão máxima de alimentação da ECU", "V"),
  corrente: ele("Consumo elétrico", "A", { condicaoSugerida: ["tensao", "rotacao"] }),
  bomba: texto("outros", "Tipo de bomba de combustível"),
  entradaDiametro: med("Diâmetro da entrada de ar", "mm"),
  saidaDiametro: med("Diâmetro da saída de gases", "mm"),
  tuboEscape: texto("fixacao", "Dimensões recomendadas do tubo de escape"),
  manutencao: out("Intervalo de manutenção", "h"),
  vidaUtil: out("Vida útil declarada", "h"),
  material: texto("material", "Material"),
};

export const CAMPOS: Record<Categoria, Campos> = { servo, motorEletrico, esc, bateria, receptor, helice, braco, horn, motorCombustao, turbina };

export const CATEGORIAS: { id: Categoria; rotulo: string; plural: string; leva: 1 | 2 }[] = [
  { id: "servo", rotulo: "Servo", plural: "Servos", leva: 1 },
  { id: "motorEletrico", rotulo: "Motor elétrico", plural: "Motores elétricos", leva: 1 },
  { id: "esc", rotulo: "ESC", plural: "ESCs", leva: 1 },
  { id: "bateria", rotulo: "Bateria", plural: "Baterias", leva: 1 },
  { id: "receptor", rotulo: "Receptor", plural: "Receptores", leva: 1 },
  { id: "helice", rotulo: "Hélice", plural: "Hélices", leva: 1 },
  { id: "braco", rotulo: "Braço de servo", plural: "Braços de servo", leva: 1 },
  { id: "horn", rotulo: "Horn de comando", plural: "Horns de comando", leva: 1 },
  { id: "motorCombustao", rotulo: "Motor a combustão", plural: "Motores a combustão", leva: 2 },
  { id: "turbina", rotulo: "Turbina", plural: "Turbinas", leva: 2 },
];

/** Grupo do que se troca entre si: basta UMA das opções completa. "furos:uso" = a lista `furos` do registro com aquele uso. */
type Alternativa = { categoria: Categoria; exige: "forma" | "apoio"; opcoes: string[][]; rotulo: string };
export const ALTERNATIVAS: Alternativa[] = [
  { categoria: "servo", exige: "apoio", rotulo: "Furos de fixação (entre eixos e diâmetro)", opcoes: [["furosEntreX", "furosEntreZ", "furoDiametro"], ["furos:fixacao"]] },
  { categoria: "motorEletrico", exige: "apoio", rotulo: "Furação (diâmetro do círculo ou X × Y, e rosca)", opcoes: [["furosPcd", "rosca"], ["furosX", "furosY", "rosca"], ["furos:fixacao"]] },
  { categoria: "braco", exige: "forma", rotulo: "Posição de cada furo de acionamento", opcoes: [["furos:acionamento"]] },
  { categoria: "horn", exige: "apoio", rotulo: "Furos de fixação ou região de colagem", opcoes: [["furos:fixacao"], ["colagemComprimento", "colagemLargura"]] },
];

/** O que não tem amparo próprio (§1.2) e a 2ª leva, que ainda não tem. */
export const SEM_AMPARO: ReadonlySet<Categoria> = new Set<Categoria>(["helice", "braco", "motorCombustao", "turbina"]);

const temValor = (r: Registro, chave: string): boolean => {
  if (chave.startsWith("furos:")) return !!r.furos?.v.some((f) => f.uso === chave.slice(6));
  const p = r.p[chave] as Registro["p"][string] | undefined;
  return p !== undefined && p !== "na" && (!Array.isArray(p) || p.length > 0);
};

/**
 * Rótulos do que falta para desenhar ("forma") ou para gerar o amparo ("apoio", que inclui a forma). Vazio = pode.
 * "Não se aplica" conta como falta: sem o número não há o que desenhar nem furar.
 */
export function faltaPara(r: Registro, exige: "forma" | "apoio"): string[] {
  const niveis = exige === "apoio" ? ["forma", "apoio"] : ["forma"];
  const grupos = ALTERNATIVAS.filter((a) => a.categoria === r.categoria && niveis.includes(a.exige));
  const emGrupo = new Set(ALTERNATIVAS.filter((a) => a.categoria === r.categoria).flatMap((a) => a.opcoes.flat()));
  const falta = Object.entries(CAMPOS[r.categoria])
    .filter(([k, c]) => c.exige && niveis.includes(c.exige) && !emGrupo.has(k) && !temValor(r, k))
    .map(([, c]) => c.rotulo);
  for (const g of grupos) if (!g.opcoes.some((o) => o.every((k) => temValor(r, k)))) falta.push(g.rotulo);
  if (exige === "apoio" && SEM_AMPARO.has(r.categoria)) falta.push("Esta categoria não tem amparo");
  return falta;
}

/** Itens de um campo de texto com vários valores ("S.Bus; SRXL"). */
export const itensDoTexto = (v: string): string[] => v.split(";").map((s) => s.trim()).filter(Boolean);

/** Valores do parâmetro como lista: vazia quando não há dado ou não se aplica. */
export function valoresDe(r: Registro, chave: string): Valor<number | string | boolean>[] {
  const p = r.p[chave] as Registro["p"][string] | undefined;
  return p === undefined || p === "na" ? [] : Array.isArray(p) ? p : [p];
}
