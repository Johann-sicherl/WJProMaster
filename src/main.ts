import { tornarFaixaRolavel } from "./comum/faixaRolavel";
import { aeronaveDe, estaSuprimida, partesDe } from "./aeronave/grupo";
import { acrescentarPartes, aplicarTroca, completarCarenagens, excluirDaAeronave, saiComAParte, textoDaExclusao } from "./aeronave/edicao";
import type { Parte } from "./aeronave/modelos";
import type { ParteDoGrupo } from "./aeronave/painel";
import { lerDadosAssistente } from "./aeronave/dadosAssistente";
import type { FeatureAeronave } from "./aeronave/tipos";
import { acaoDeGerar, malhaSemEstrutura, nomeDoCorpo, pecasProntas, pendenciaDaExportacao, partesCobertas, RECUSA_CORPO, retratoDaGeracao, textoDoProgresso, tomDaPeca } from "./aeronave/estrutura/resumo";
import { erroDaEstrutura } from "./aeronave/estrutura/regras";
import type { FeatureEstrutura } from "./aeronave/estrutura/tipos";
import type { ProgressoEstrutura } from "./kernel/estrutura";
import { atualizarExternas } from "./esboco/externas";
import { abrirCalibracao, lerPxPorMm, pxPorMmAutomatico } from "./esboco/escalaReal";
import { alternarRegua, reguaAberta } from "./ui/regua";
import { abrirEditorCor } from "./ui/editorCor";
import { casarFaces } from "./aparencia";
import { trechosDeCor } from "./aparencia";
import { deixar, deixarArquivo, esquecer, pegar, pegarArquivo } from "./comum/transferir";
import { atualizarRefsDeContexto, devolverPeca, itensDoContexto, type PedidoContexto, type VoltaContexto } from "./montagem/contexto";
import { juntar, localDaEntidade, type Cena } from "./montagem/cena";
import type { Topologia } from "./kernel/topologia";
import { rotuloComponente, validarMontagem, type DocumentoMontagem } from "./montagem/modelo";
import { contarTriangulosStl, LIMITE_SOLIDO_EXATO, LIMITE_TRIANGULOS_SOLIDO, triangulosDoStlBase64, triangulosVaziosStl } from "./kernel/stl";
import { pecasDoStep } from "./montagem/step";
import "./style.css";
import "./ui/painelFuselagem.css";
import { ABAS, type Comando, type IdAba } from "./comandos";
import { ICONES, type NomeIcone } from "./icones";
import { iconeFeature } from "./ui/iconeRecurso";
import { ClienteKernel } from "./kernel/cliente";
import { marcar } from "./comum/medicao";
import type { AtualizacaoRef, ErroFeature, InfoCorpo, InfoReferencia, RegiaoDividirInfo, ResultadoRegeneracao } from "./kernel/regenerar";
import {
  documentoExemplo,
  documentoImportado,
  temReferenciaDeContexto,
  fotografiaLeve,
  revelarFotografia,
  documentoVazio,
  ehCota,
  esbocosAbsorvidos,
  MATERIAIS,
  NOME_PLANO,
  novaFeature,
  novoEsboco,
  ROTULO_TIPO,
  TABELA_CHAPA,
  validarDocumento,
  type Documento,
  type Feature,
  type FeatureEsboco,
  type FeatureCurva,
  type FeatureExtrusao,
  type FeatureFuro,
  type FeatureBaseChapa,
  ehBaseChapa,
  type Plano,
  type Referencia,
  type Aparencia,
  type SuporteEsboco,
  type Vec3, nomeUnico, type AssinaturaFace,
  deBase64,
  paraBase64,
  type FeatureComponente, type Ficha,
} from "./model";
import { Viewport, type Entidade, type EstiloExibicao, type IdReferencia, type TipoEntidade, type Vista } from "./viewport";
import { EditorEsboco, type Ferramenta, type Hospedeiro } from "./esboco/editor";
import { renderizarPainelEsboco } from "./esboco/painel";
import { eixoXParaNormal, escalar, paraMundo, planosResolvidos, referencial } from "./esboco/referencial";
import { desenharCota, textoComprimentoSelecao, textoCota } from "./esboco/cotas";
import { textoAnguloPrincipal, textoDistanciaSelecao } from "./distanciaFaces";
import { CotasNoModelo, type RotuloModelo } from "./ui/cotasModelo";
import { asaRetangular, type AsaCalculada } from "./aerofolios/asa";
import { alturaCorpo, corpoPadrao, diametroCorpo, erroCorpo, montarCorpo, type ParamCorpo } from "./aerofolios/corpo";
import { esquemaCorpo } from "./ui/painelCorpo";
import { motivoMetade } from "./esboco/aerofolio";
import { atualizarPainelAsa, caixasRecolhidasDaAsa } from "./ui/painelAsa";
import { preencherVistasFuselagem, type AvisoFuselagem } from "./ui/painelFuselagem";
import { esquemaAeronave, formAeronave, preencherVistasAeronave, type OpcoesAeronave } from "./ui/painelAeronave";
import { facesDaParte } from "./aeronave/arraste";
import { ligarArrasteAeronave, type ArrasteAeronave, type ParteArrastavel } from "./ui/arrasteAeronave";
import { esquemaCarenagem } from "./ui/painelCarenagem";
import { abrirComponentes, type FichaPropria, type PainelComponentes } from "./ui/painelComponentes";
import { arrasteDoComponente, componentesDaPeca, componentesPorCategoria, esquemaComponente, rotuloDaCategoria } from "./ui/painelComponente";
import { conferirComponentes, type Conferencia } from "./componentes/conferencia";
import { fichasParaGravar, porComponente } from "./componentes/edicao";
import { posicaoSugerida } from "./componentes/sugestao";
import { esquemaEstrutura, mostrarProgresso, RECOLHIDAS_ESTRUTURA } from "./ui/painelEstrutura";
import { CotasEngrenagemNaVista } from "./biblioteca/desenhoCotasEngrenagem";
import { aoMudarCotasEngrenagem, cotasDasPrefs, cotasMarcadas } from "./biblioteca/painelEngrenagens";
import { ISO } from "./kernel/furos";
import { lerDxf, resumoImportacao, type DxfLido, type OpcoesImportarDxf, type RelatorioDxf } from "./esboco/importarDxf";
import { abrirDialogoImportarDxf } from "./ui/importarDxf";
import { escolherArquivo } from "./comum/casca";
import { abrirCopias, abrirDoCofre, desligar, escolherDoCofre, exportarComo, exportarVarios, instalarPainelCofre, lerDoCofre, ligar, perguntar, salvarNoCofre, sincronizarAoAbrir } from "./comum/cofre";
import { botaoDiagnostico, registrarMetrica } from "./comum/diagnostico";
import { Armazem } from "./comum/armazem";
import {
  ativarConfiguracao, capturarAtiva, configurarParametro, definirSupressao, definirValorNaConfiguracao, desconfigurarParametro,
  excluirConfiguracao, limparConfiguracoes, listarParametros, novaConfiguracao, PARAMETROS_RECURSO, prepararConfiguracoes,
  valorNaConfiguracao,
} from "./configuracoes";
import type * as THREE from "three";
import { SolverEsboco } from "./esboco/solver";
import { construirCamada, descartarCamada } from "./esboco/visual";
import { aninhamento, encontrarLacos } from "./esboco/geometria";
import * as op from "./esboco/operacoes";
import wasmPlaneGcs from "@salusoft89/planegcs/dist/planegcs_dist/planegcs.wasm?url";
import { esquemaDe, esquemaParametrosChapa, valorAceito, type DadosEsquema } from "./ui/esquemas";
import { lugarDasCotas } from "./cotasRecurso";
import { ler, renderizarFormulario, type ContextoFormulario, type Esquema, type TipoSel } from "./ui/formulario";
import { ajustarCampo, campoInicial, camposDeSelecao, proximoCampo } from "./ui/caixasSelecao";
import { opcoesSelecaoRapida } from "./selecaoArestas";
import { aplicarEquacoes, avaliarExpressao, resolverVariaveis } from "./equacoes";
import { avisoMudaTambem, definirGlobal, dicaGlobal, infoGlobal, planoDeEdicao } from "./globais";
import type { Analise } from "./analises";
import { absorvidosDe, excluirRecursos, filhosDe } from "./dependencias";
import { registrarComAtualizacao } from "./comum/atualizacao";
import { instalarCalculadoras } from "./comum/calculadora";
import { instalarLateralAjustavel } from "./ui/lateral";
import { abrirConfiguracoesCad, type IdSecao } from "./ui/configuracoesCad";
import { acharAtalho, acharSubstituido, combinacao, listaParaJanela, teclasDoComando, type AcaoAtalho } from "./ui/atalhosCad";
import { aoMudarPrefsCad, relacoesAutoLigadas, type PrefsCad } from "./ui/preferenciasCad";
import { abrirEmNovaJanela, gravarNaJanela, lerDaJanela, podarJanelas } from "./comum/janelas";

const CHAVE_AUTOSAVE = "jlscad:documento";
const CHAVE_PREFS = "jlscad:interface";
// nome antigo do programa: traz o que estava guardado neste aparelho
try {
  for (const k of ["documento", "interface"]) {
    const antigo = localStorage.getItem(`cad-tablet:${k}`);
    if (antigo && !localStorage.getItem(`jlscad:${k}`)) localStorage.setItem(`jlscad:${k}`, antigo);
    localStorage.removeItem(`cad-tablet:${k}`);
  }
} catch {
  /* armazenamento indisponível */
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- preferências de interface (só deste aparelho) ----------
interface Prefs {
  aba: IdAba;
  estilo: EstiloExibicao;
  refsVisiveis: Record<IdReferencia, boolean>;
  refsOcultas: string[]; // planos/eixos de referência criados pelo usuário e ocultos
  /** Escolhido na janela inicial: adapta a interface só para esse tipo de operador. */
  dispositivo?: Dispositivo;
  /** Botões com menu ▾: última subfunção usada de cada um (id do botão → id da subfunção). */
  ultimoMenu?: Record<string, string>;
  /** Barra de vistas aberta (recolhida, só a setinha aparece). */
  barraVistasAberta?: boolean;
  /** Ocultar/mostrar itens: tipos ocultos de uma vez e "ocultar todos os tipos". */
  tiposOcultos?: TipoItem[];
  ocultarTudo?: boolean;
  /** Filtro de seleção: só estes tipos podem ser tocados no modelo (vazio = desligado). */
  filtroSelecao?: TipoFiltro[];
  filtroAnterior?: TipoFiltro[];
  /** Toque longo (caneta/dedo parado) abre o menu de contexto: tempo em ms (0 = desligado). */
  toqueLongoMs?: number;
  /** Comandos com caixa flutuante perto da peça (padrão: celular e tablet). */
  caixaFlutuante?: boolean;
  /** Onde a caixa flutuante foi largada pela última vez (px dentro do viewport). */
  posCaixaFlutuante?: { x: number; y: number };
  /** Esboço em escala real 1:1 (vista travada em tamanho real, com a calibração da tela). */
  escalaReal?: boolean;
  /** Configurações → Esboço: relações automáticas ao desenhar/arrastar (sem escolha = ligadas). */
  relacoesAuto?: boolean;
  /** Configurações → Mouse e zoom: sentido da roda e passo do zoom por clique (%). */
  rodaFrenteAfasta?: boolean;
  passoZoom?: number;
  /** Toolbox de Engrenagens: cotas de diâmetro no modelo (a Peça regrava este objeto inteiro: manter igual ao guardado). */
  engCotas?: string[];
  /** já aplicou "planos ocultos por padrão" (04/11/2026) nas preferências antigas */
  planosOcultosPadrao?: boolean;
}
type TipoFiltro = "face" | "aresta" | "vertice" | "plano" | "eixo" | "curva";
type TipoItem = "planos" | "eixos" | "origem" | "esbocos";
type Dispositivo = "celular" | "tablet" | "computador";
const prefs: Prefs = {
  aba: "features",
  estilo: "sombreado-arestas",
  // planos padrão começam ocultos (pedido do Johann); a origem fica visível
  refsVisiveis: { XZ: false, XY: false, YZ: false, origem: true },
  refsOcultas: [],
  ...lerJSON<Partial<Prefs>>(CHAVE_PREFS),
};
if (!prefs.planosOcultosPadrao) {
  // preferências de antes: os planos passam a começar ocultos uma vez (o olho mostra de novo)
  prefs.refsVisiveis = { ...prefs.refsVisiveis, XZ: false, XY: false, YZ: false };
  prefs.planosOcultosPadrao = true;
  gravarJSON(CHAVE_PREFS, prefs);
}
const salvarPrefs = () => gravarJSON(CHAVE_PREFS, prefs);

/** O tipo de item está oculto pela barra de vistas (por tipo ou por "ocultar todos os tipos")? */
const tipoOculto = (t: TipoItem) => !!prefs.ocultarTudo || (prefs.tiposOcultos ?? []).includes(t);

/** Planos padrão e origem: visibilidade de cada um (árvore) combinada com a dos tipos. */
function aplicarVisibilidadeRefs() {
  for (const id of Object.keys(prefs.refsVisiveis) as IdReferencia[]) {
    viewport.definirVisibilidadeReferencia(id, prefs.refsVisiveis[id] && !tipoOculto(id === "origem" ? "origem" : "planos"));
  }
}

// ---------- estado ----------
/** Item selecionado na árvore (recurso ou plano principal). */
type Selecao = { tipo: "feature"; id: string } | { tipo: "ref"; id: IdReferencia } | null;

interface ComandoAtivo {
  f: Feature;
  novo: boolean;
  snapshot: string;
  campo: { cam: string; aceita: TipoSel[]; multiplo: boolean } | null;
  aba?: string;
  recolhidas: Set<string>;
  /** "chapa": item "Chapa metálica" da árvore (só os parâmetros globais da flange base). */
  modo?: "chapa" | "corpo";
  /** Corpo aerodinâmico em criação: os campos do painel (`f` é a Revolução dele) e os valores em cada passo do ↶. */
  corpo?: { p: ParamCorpo; fotos: Map<string, string> };
  /** Caixas de seleção vazias no último desenho do painel (a que aparecer vazia depois fica ativa). */
  vazias?: string[];
  /** Fuselagem: recusa e avisos do motor no último desenho do painel (mudou depois da reconstrução = redesenhar). */
  mensagens?: string;
  /** Asa e Fuselagem: fotografias do documento a cada mudança do painel, para o ↶ desfazer dentro dele. */
  passos?: { feitos: string[]; desfeitos: string[] };
  /** Parte aberta pelo painel da Aeronave: o ✓ e o ✕ dela voltam a este comando. */
  pai?: ComandoAtivo;
  /** Aeronave: documento da última reconstrução pedida (mudar só a tela não reconstrói). */
  ultima?: string;
  /** rolagem do painel a repor ao voltar de uma parte */
  rolagem?: number;
}

type FerramentaAvaliar =
  | { tipo: "medir"; refs: Referencia[] }
  | { tipo: "propSecao"; ref: Referencia | null }
  | { tipo: "secao"; plano: Plano; desloc: number; inverter: boolean }
  | { tipo: "analise"; analise: Analise; plano: Plano };

/** Sem documento aberto o app mostra só a área de trabalho limpa (Novo / Abrir). */
let aberto = false;
let doc: Documento = documentoVazio();
/** Tempo (ms) da última reconstrução, para a janela de diagnóstico. */
let ultimaReconstrucao: number | null = null;
let ultimasEtapas: ResultadoRegeneracao["etapas"];
/** Malha triangulada da peça na última reconstrução (vai para o WJFlow). */
let ultimaMalha: ResultadoRegeneracao["malha"] = null;
let ultimaTopologia: ResultadoRegeneracao["topologia"] | null = null;
let selecao: Selecao = null;
/** Outros itens da seleção múltipla da árvore (Ctrl/Shift); `selecao` é o último tocado. */
let selExtras: NonNullable<Selecao>[] = [];
function definirSel(s: Selecao) {
  selecao = s;
  selExtras = [];
}
/** Todos os itens selecionados na árvore, na ordem em que foram tocados. */
function selArvore(): NonNullable<Selecao>[] {
  const existe = (s: NonNullable<Selecao>) => s.tipo === "ref" || doc.features.some((f) => f.id === s.id);
  const lista = selExtras.filter(existe);
  if (selecao && existe(selecao)) lista.push(selecao);
  return lista;
}
/** Faces/arestas/vértices selecionados no modelo (pré-seleção para comandos). */
let selPeca: Referencia[] = [];
/** Ponto tocado na última face selecionada (posição inicial de furo). */
let pontoTocado: Vec3 | null = null;
let errosPorFeature = new Map<string, string>();
/** avisos que não impedem o recurso (corpo separado no "mesclar"); um por linha */
let avisosPorFeature = new Map<string, string>();
/** os mesmos sem a conferência dos componentes, que chega depois */
let avisosSemConferencia = new Map<string, string>();
let tempos: { id: string; ms: number }[] = [];
let referenciasKernel: InfoReferencia[] = [];
/** Faces da peça final de cada recurso (destaque ao selecionar na árvore). */
let facesPorRecurso: Record<string, number[]> = {};
// ---------- multicorpo (pasta Corpos sólidos) ----------
let corpos: InfoCorpo[] = [];
/** exibição de cada corpo (chave estável entre regenerações) */
const corposOcultos = new Set<string>();
const corposTransparentes = new Set<string>();
let pastaCorposAberta = false;
/** corpo selecionado na pasta (índice em `corpos`) */
let corpoSel: number | null = null;
/** Dividir em edição: regiões da última prévia e a destacada na vista (índice) */
let regioesDividir: RegiaoDividirInfo[] | null = null;
let regiaoDestaque: number | null = null;
const historico: string[] = [];
const refazer: string[] = [];
let primeiraRegeneracao = true;
let estadoKernel: "iniciando" | "pronto" | "regenerando" | "erro" = "iniciando";
let editor: EditorEsboco | null = null;
/** Ao entrar no esboço guarda o documento para "descartar alterações". */
let snapshotEsboco: string | null = null;
/** Esboço aberto a partir das posições do furo: ao sair, volta ao painel do furo. */
let voltarParaFuro: string | null = null;
/** Comando de chapa (aba, corte, flange base) esperando o esboço: abre ao sair dele. */
let recursoAposEsboco: string | null = null;
/** Arestas escolhidas antes de abrir o esboço do perfil (meia-esquadria): voltam ao comando. */
let arestasAposEsboco: Referencia[] = [];
let comando: ComandoAtivo | null = null;
let avaliacao: FerramentaAvaliar | null = null;
/** Esperando o usuário tocar um plano/face para começar um esboço ou furo. */
let aguardando: { para: "esboco" | "furo"; ferramenta?: Ferramenta; dxf?: DxfPronto } | null = null;
/** DXF já lido e configurado, esperando o esboço abrir (plano/face ainda por escolher). */
type DxfPronto = { l: DxfLido; o: OpcoesImportarDxf };
let dxfPendente: DxfPronto | null = null;

const viewport = new Viewport($("viewport"));

// ---------- escala real 1:1 na vista 3D (estado por janela) ----------
const CHAVE_ESCALA_3D = "wjcad:escala3d";
let escala3D = (() => {
  try {
    return sessionStorage.getItem(CHAVE_ESCALA_3D) === "1";
  } catch {
    return false;
  }
})();
viewport.aoTentarZoom = () => avisar("Escala real ligada: o zoom está travado. Desligue o botão 1:1 (tecla 1) para aproximar.", 3500);

const kernel = new ClienteKernel(aoRegenerar);
// material removido da prévia (vermelho): chega logo depois da peça da mesma reconstrução
kernel.aoPrevia = (m) => {
  if (!previaAtiva()) return;
  viewport.mostrarPrevia(m);
  requestAnimationFrame(() => marcar("previa:tela"));
};

viewport.definirEstilo(prefs.estilo);
aplicarVisibilidadeRefs();
aplicarMaterial();

kernel.pronto
  .then(() => {
    $("carregando").remove();
    estadoKernel = "pronto";
    atualizarStatus();
    regenerar();
  })
  .catch((e) => {
    $("carregando").textContent = "Falha ao carregar o kernel: " + e.message;
    estadoKernel = "erro";
    atualizarStatus();
  });

const idSelecionado = () => (selecao?.tipo === "feature" ? selecao.id : null);
const featureSelecionada = () => doc.features.find((x) => x.id === idSelecionado());
const ativas = () => doc.features.slice(0, doc.retrocesso ?? doc.features.length);

// ---------- regeneração ----------
let temporizador: number | undefined;
function regenerar(atraso = 0) {
  clearTimeout(temporizador);
  temporizador = window.setTimeout(reconstruir, atraso);
}

/** Manda a reconstrução ao kernel já. */
async function reconstruir() {
  const { esbocosAlterados } = aplicarEquacoes(doc);
  if (esbocosAlterados.length) {
    const s = await obterSolver();
    for (const id of esbocosAlterados) {
      const e = doc.features.find((f) => f.id === id);
      if (e?.tipo === "esboco") s.resolver(e);
    }
  }
  pararGeracaoInutil();
  if (estadoKernel === "pronto") estadoKernel = "regenerando";
  atualizarStatus();
  kernel.regenerar(ativas(), planificado, previaAtiva() ? comando!.f.id : undefined);
}

/** Depois de mudar uma variável global: campos e cotas ligados acompanham; esboços alterados são resolvidos. */
function propagarGlobal() {
  const { esbocosAlterados } = aplicarEquacoes(doc);
  if (!esbocosAlterados.length) return;
  void obterSolver().then((sv) => {
    for (const id of esbocosAlterados) {
      const e = doc.features.find((f) => f.id === id);
      if (e?.tipo === "esboco") sv.resolver(e);
    }
  });
}

/** Ligação a global de uma cota/campo, para o rótulo e a caixa de edição no modelo (undefined: sem vínculo). */
function ligacaoGlobal(expr: string | undefined, desvincular: () => void): RotuloModelo["global"] {
  const info = infoGlobal(expr, doc.variaveis);
  if (!info) return undefined;
  return { dica: dicaGlobal(info), nome: info.simples, aviso: info.simples ? avisoMudaTambem(doc, info.simples) : "", desvincular };
}
/** Texto da caixa de edição: o número da global (variável simples) ou a expressão com conta. */
const edicaoLigada = (expr: string | undefined, valor: number) => {
  const info = infoGlobal(expr, doc.variaveis);
  if (!info) return expr ?? String(Number(valor.toFixed(4)));
  return info.simples ? String(Number((info.valor ?? valor).toFixed(4))) : info.expr;
};

/** Prévia ligada: há um comando aberto e o recurso não pediu para escondê-la. */
function previaAtiva() {
  return !!comando && (comando.f as { mostrarPrevia?: boolean }).mostrarPrevia !== false;
}

/** Reconstruções seguidas feitas só para os esboços acompanharem a peça (limite contra laço). */
let passesDeAcompanhar = 0;

/**
 * Depois de reconstruir: (1) esboços em face guardam o plano novo (a face andou); (2) as
 * referências do modelo nos esboços (arestas da peça usadas em cotas e relações) passam para a
 * peça nova e o esboço é resolvido de novo. Se algo mudou, reconstrói mais uma vez — assim um
 * furo cotado a partir da aresta acompanha a peça que cresceu. Sem passo de desfazer.
 */
async function acompanharPeca(r: ResultadoRegeneracao): Promise<boolean> {
  let mudou = false;
  for (const [id, s] of Object.entries(r.suportes ?? {})) {
    const e = doc.features.find((f) => f.id === id);
    if (e?.tipo === "esboco" && JSON.stringify(e.suporte) !== JSON.stringify(s)) {
      e.suporte = s;
      mudou = true;
    }
  }
  // o kernel já levou as referências do modelo à peça e resolveu os esboços (aplicarAtualizacoes)
  if (r.topologia && !r.externasNoKernel) {
    const comExternas = ativas().filter((f): f is FeatureEsboco => f.tipo === "esboco" && !f.suprimida && f.geos.some((g) => g.externa) && f.id !== editor?.esb.id);
    if (comExternas.length) {
      const s = await obterSolver();
      for (const e of comExternas) {
        let ref;
        try {
          ref = referencial(e.suporte);
        } catch {
          continue;
        }
        if (atualizarExternas(e, r.topologia, ref).mudaram) {
          s.resolver(e);
          mudou = true;
        }
      }
    }
  }
  return mudou;
}

/**
 * Grava no documento o que a reconstrução atualizou nas referências (nome persistente das faces e
 * arestas, geometria de reserva, esboços resolvidos porque a peça andou). Só onde o documento ainda
 * tem o valor antigo e fora do recurso/esboço em edição; sem passo de desfazer (é a mesma peça).
 */
function aplicarAtualizacoes(lista: AtualizacaoRef[] | undefined): boolean {
  let n = 0;
  for (const a of lista ?? []) {
    if (a.id === comando?.f.id || a.id === editor?.esb.id) continue;
    const f = doc.features.find((x) => x.id === a.id);
    if (!f) continue;
    if (!a.caminho.length) {
      if (f.tipo !== "esboco") continue;
      if (JSON.stringify({ pontos: f.pontos, geos: f.geos, restricoes: f.restricoes }) !== a.antes) continue;
      const v = a.valor as Pick<FeatureEsboco, "pontos" | "geos" | "restricoes">;
      f.pontos = v.pontos;
      f.geos = v.geos;
      f.restricoes = v.restricoes;
      n++;
      continue;
    }
    let o: unknown = f;
    for (const k of a.caminho.slice(0, -1)) o = o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined;
    const k = a.caminho[a.caminho.length - 1];
    if (!o || typeof o !== "object" || JSON.stringify((o as Record<string, unknown>)[k]) !== a.antes) continue;
    (o as Record<string, unknown>)[k] = a.valor;
    n++;
  }
  return n > 0;
}

function aoRegenerar(r: ResultadoRegeneracao, ms: number) {
  if (aplicarAtualizacoes(r.atualizacoes)) salvarAutosave();
  // a peça mudou e os esboços precisaram acompanhar: grava e reconstrói de novo (no máximo 2 vezes)
  if (passesDeAcompanhar < 2) {
    void acompanharPeca(r).then((mudou) => {
      if (mudou) {
        passesDeAcompanhar++;
        salvarAutosave();
        regenerar();
      } else passesDeAcompanhar = 0;
    });
  } else passesDeAcompanhar = 0;
  estadoKernel = "pronto";
  // resultado reaproveitado (✓ logo depois da prévia): a mesma malha já está na tela
  if (r.malha !== ultimaMalha || !r.malha) {
    arraste?.cancelar(); // a geometria vai ser trocada no meio de um arraste
    viewport.mostrarMalha(r.malha, r.topologia);
  }
  ultimaMalha = r.malha;
  ultimaTopologia = r.topologia;
  corpos = r.corpos ?? [];
  estruturasCalculadas = r.estruturas ?? {};
  if (geracao?.fim) geracao = null; // o que foi gerado já está nesta reconstrução
  facesPorRecurso = r.facesPorRecurso ?? {}; // a exibição dos corpos usa
  coresDoArquivo = r.coresFaces;
  if (corpoSel !== null && corpoSel >= corpos.length) corpoSel = null;
  aplicarExibicaoCorpos();
  aplicarCores();
  if (contexto) desenharContexto(); // outras instâncias desta peça na montagem acompanham
  if (enquadrarContexto && contexto && r.malha) {
    enquadrarContexto = false;
    viewport.enquadrar(false); // peça e montagem em volta
  }
  if (atualizarRefsPendente && contexto) {
    atualizarRefsPendente = false;
    void atualizarReferenciasDoContexto();
  }
  const comps = componentesDaPeca(doc, ativas());
  viewport.mostrarComponentes(comps.itens); // antes de enquadrar: contam na caixa
  viewport.mostrarPrevia(previaAtiva() ? r.previaRemovido : null);
  const regioesMudaram = atualizarRegioesDividir(comando?.f.tipo === "dividir" ? r.regioes ?? null : null);
  if (primeiraRegeneracao && r.malha) {
    viewport.enquadrar(false);
    primeiraRegeneracao = false;
  }
  // shaders dos destaques e da prévia compilados antes do 1º toque de seleção (no tablet, ≈ 1 s)
  if (r.malha) requestAnimationFrame(() => viewport.aquecerShaders());
  errosPorFeature = new Map(r.erros.map((e) => [e.id, e.mensagem]));
  avisosPorFeature = new Map();
  for (const a of r.avisos ?? []) {
    const antes = avisosPorFeature.get(a.id);
    avisosPorFeature.set(a.id, antes ? `${antes}\n${a.mensagem}` : a.mensagem);
  }
  for (const [id, m] of comps.avisos) avisosPorFeature.set(id, m);
  avisosSemConferencia = avisosPorFeature;
  juntarConferencia(); // a anterior vale até a nova chegar
  agendarConferencia();
  tempos = r.tempos;
  referenciasKernel = r.referencias;
  planosResolvidos.clear();
  for (const ri of r.referencias) if (ri.tipo === "plano") planosResolvidos.set(ri.id, ri.ref);
  $("st-volume").textContent =
    r.volume !== null ? `Volume: ${(r.volume / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} cm³` : "";
  $("st-tempo").textContent = `Reconstrução: ${ms.toFixed(0)} ms`;
  ultimaReconstrucao = ms;
  ultimasEtapas = r.etapas;
  atualizarStatus();
  renderizarArvore();
  if (!editor) desenharEsbocos();
  atualizarDestaques();
  asasCalculadas = r.asas ?? {};
  superficiesCalculadas = r.superficies ?? {};
  carenagensCalculadas = r.carenagens ?? {};
  atualizarValoresAsa();
  if (comando && regioesMudaram) renderizarComando();
  else if (comando && redesenhaPorMensagens(comando.f)) {
    // o painel põe cada mensagem no campo dela: redesenha, menos no meio da digitação (o fim dela já redesenha)
    const digitando = document.activeElement instanceof HTMLInputElement && $("painel-comando").contains(document.activeElement);
    if (comando.mensagens !== mensagensDoComando(comando.f) && !digitando) renderizarComando();
  } else if (comando) {
    const msg = erroDoPainel(comando);
    const el = $("painel-comando").querySelector<HTMLElement>(":scope > .prop-erro"); // só o do cabeçalho: há recusas por campo
    if (msg && !el) renderizarComando();
    else if (el) msg ? (el.textContent = msg) : el.remove();
    if (!msg) {
      const aviso = avisosPorFeature.get(comando.f.id);
      const ea = $("painel-comando").querySelector<HTMLElement>(":scope > .prop-aviso");
      if (aviso && !ea) renderizarComando();
      else if (ea) aviso ? (ea.textContent = `⚠ ${aviso}`) : ea.remove();
    }
  }
  if (avaliacao?.tipo === "analise") mostrarLegendaAnalise();
  // cotas abertas sobre o modelo: refeitas na peça nova (posições mudam com os valores)
  requestAnimationFrame(() => marcar("peca:tela"));
  if (recursoComCotas === TODAS_AS_COTAS) mostrarTodasAsCotas();
  else if (recursoComCotas === COTAS_DO_CORPO && cotasDoCorpo) {
    const ids = new Set(cotasDoCorpo.ids);
    mostrarCotasDosRecursos(ativas().filter((x) => ids.has(x.id)), cotasDoCorpo.titulo, true);
  } else if (recursoComCotas) {
    const f = doc.features.find((x) => x.id === recursoComCotas);
    if (f) mostrarCotasNoModelo(f, true);
    else fecharCotasNoModelo();
  }
  atualizarAlcas();
  atualizarArraste(); // setas e faces da malha nova
}

/** Componentes que podem se tocar ou passam da casca; refeita depois de cada reconstrução, fora do arraste. */
let conferencia: Conferencia = { avisos: new Map(), naoConferidos: new Map() };
let conferindo = 0;
function juntarConferencia() {
  avisosPorFeature = new Map(avisosSemConferencia);
  for (const [id, l] of conferencia.avisos) if (doc.features.some((f) => f.id === id)) avisosPorFeature.set(id, [avisosPorFeature.get(id), ...l].filter(Boolean).join("\n"));
}
/** Em pedaços de até 8 ms, para a vista não travar; reconstruir de novo larga a conta no meio. */
function agendarConferencia() {
  clearTimeout(conferindo);
  const passos = conferirComponentes(doc, ativas());
  const andar = () => {
    const fim = performance.now() + 8;
    let r = passos.next();
    while (!r.done && performance.now() < fim) r = passos.next();
    if (!r.done) {
      conferindo = window.setTimeout(andar);
      return;
    }
    conferindo = 0;
    const texto = (c: Conferencia) => JSON.stringify([[...c.avisos], [...c.naoConferidos]]), mudou = texto(r.value) !== texto(conferencia);
    conferencia = r.value;
    if (!mudou) return;
    juntarConferencia();
    atualizarStatus();
    renderizarArvore();
    atualizarDestaques();
    const digitando = document.activeElement instanceof HTMLInputElement && $("painel-comando").contains(document.activeElement);
    if (comando?.f.tipo === "componente" && comando.mensagens !== mensagensDoComando(comando.f) && !digitando) renderizarComando();
  };
  conferindo = window.setTimeout(andar);
}

function atualizarStatus() {
  // filtro de seleção ligado: aviso fixo na barra de status (toque desliga)
  const fs = $("st-filtro");
  fs.hidden = !filtroLigado();
  if (filtroLigado()) fs.textContent = `Filtro: ${prefs.filtroSelecao!.map((x) => TIPOS_FILTRO.find((y) => y[0] === x)![1].toLowerCase()).join(", ")} ✕`;
  const k = $("st-kernel");
  k.textContent = {
    iniciando: "Kernel: iniciando…",
    pronto: "Kernel: pronto",
    regenerando: "Reconstruindo…",
    erro: "Kernel: erro",
  }[estadoKernel];
  k.dataset.estado = estadoKernel;

  const nErros = errosPorFeature.size;
  let estado = aberto ? "Editando peça" : "Nenhum documento aberto";
  if (comando) estado = `${ROTULO_TIPO[comando.f.tipo]}: ${comando.f.nome}`;
  else if (selecao?.tipo === "ref") estado = `Selecionado: ${rotuloReferencia(selecao.id)}`;
  else if (selecao?.tipo === "feature") {
    const f = featureSelecionada();
    if (f) estado = `Selecionado: ${f.nome}`;
  }
  if (selPeca.length) estado = `${selPeca.length} entidade${selPeca.length > 1 ? "s" : ""} selecionada${selPeca.length > 1 ? "s" : ""}`;
  // duas faces planas paralelas: pré-selecionadas (Ctrl/Shift) ou tocadas no Medir (a única soma por toque)
  const distFaces = textoDistanciaSelecao(avaliacao?.tipo === "medir" ? avaliacao.refs : selPeca);
  if (distFaces) estado = distFaces;
  if (nErros) estado += ` · ${nErros} recurso${nErros > 1 ? "s" : ""} com erro`;
  const nAvisos = [...avisosPorFeature.keys()].filter((id) => !errosPorFeature.has(id)).length;
  if (nAvisos) estado += ` · ${nAvisos} aviso${nAvisos > 1 ? "s" : ""}`;
  if (doc.retrocesso !== undefined) estado += " · retrocedido";
  if (aguardando) estado = aguardando.para === "furo" ? "Furo: toque a face plana onde ficam os furos" : "Novo esboço: toque um plano na árvore ou uma face plana";
  if (editor) {
    const compr = textoComprimentoSelecao(editor.esb, editor.selecao);
    estado = `Editando ${editor.esb.nome} · ${editor.textoDefinicao}${compr ? ` · ${compr}` : ""}${viewport.escalaReal ? " · Escala real 1:1" : ""}`;
  }
  const st = $("st-estado");
  st.textContent = estado;
  st.classList.toggle("com-erro", !editor && nErros > 0);
  st.dataset.definicao = editor && editor.esb.geos.length ? editor.estado.definicao : "";
  const mat = doc.material ? MATERIAIS[doc.material] : undefined;
  $("st-material").textContent = !aberto ? "" : mat ? `${mat.nome} (${mat.densidade.toLocaleString("pt-BR")} g/cm³)` : "Material não especificado";
}

// ---------- histórico (desfazer/refazer) ----------
/** Conteúdo dos corpos importados (STEP/STL) guardado uma vez para todas as fotografias do desfazer. */
const dadosImportados = new Map<string, string>();
const fotografar = (d: Documento) => fotografiaLeve(d, dadosImportados);
const revelar = (json: string): Documento => revelarFotografia(json, dadosImportados);

function registrarPasso() {
  completarCarenagens(doc, () => (historico.length ? revelar(historico[historico.length - 1]).features : undefined));
  historico.push(fotografar(doc));
  if (historico.length > 100) historico.shift();
  refazer.length = 0;
}

function alterou(final: boolean) {
  if (final) registrarPasso();
  salvarAutosave();
  regenerar(final ? 0 : 250);
  renderizarArvore();
  if (!editor) desenharEsbocos();
}

function restaurar(json: string) {
  doc = revelar(json);
  if (selecao?.tipo === "feature" && !doc.features.some((f) => f.id === idSelecionado())) definirSel(null);
  if (comando) fecharComando();
  if (editor) {
    const e = doc.features.find((f): f is FeatureEsboco => f.id === editor!.esb.id && f.tipo === "esboco");
    if (e) editor.reatar(e);
    else sairEsboco();
  }
  $<HTMLInputElement>("nome-doc").value = doc.nome;
  aplicarMaterial();
  salvarAutosave();
  renderizarTudo();
  regenerar();
}

/** Passos do painel em comando (Asa): desfazer e refazer mexem só nele. */
function guardarPassoDoComando() {
  const p = comando?.passos;
  if (!p) return;
  completarCarenagens(doc, () => revelar(p.feitos[p.feitos.length - 1]).features);
  let foto = fotografar(doc);
  const corpo = comando!.corpo;
  if (corpo) {
    // o corpo é refeito com ids novos: passo igual se mede pelos campos, não pelo documento
    const campos = JSON.stringify(corpo.p);
    if (corpo.fotos.get(p.feitos[p.feitos.length - 1]) === campos) return;
    // campos inválidos não mudam o documento: o espaço (ignorado pelo JSON) separa os passos com a mesma peça
    while (corpo.fotos.has(foto) && corpo.fotos.get(foto) !== campos) foto += " ";
    corpo.fotos.set(foto, campos);
  }
  if (p.feitos[p.feitos.length - 1] === foto) return;
  p.feitos.push(foto);
  if (p.feitos.length > 50) p.feitos.splice(1, 1);
  p.desfeitos.length = 0;
}

function irParaPassoDoComando(foto: string) {
  doc = revelar(foto);
  comando!.f = doc.features.find((f) => f.id === comando!.f.id)!;
  comando!.ultima = foto;
  if (comando!.corpo) comando!.corpo.p = JSON.parse(comando!.corpo.fotos.get(foto)!);
  salvarAutosave();
  renderizarComando();
  renderizarArvore();
  regenerar();
}

function desfazer() {
  const p = comando?.passos;
  if (p && p.feitos.length > 1) {
    p.desfeitos.push(p.feitos.pop()!);
    return irParaPassoDoComando(p.feitos[p.feitos.length - 1]);
  }
  if (comando?.pai) return avisar("Nada mais a desfazer nesta parte: ✓ ou ✕ volta à aeronave.");
  editor?.gravarPendente(); // ajustes do painel do perfil ainda sem passo
  if (historico.length < 2) return;
  refazer.push(historico.pop()!);
  restaurar(historico[historico.length - 1]);
}
function refazerPasso() {
  const passo = comando?.passos?.desfeitos.pop();
  if (passo) {
    comando!.passos!.feitos.push(passo);
    return irParaPassoDoComando(passo);
  }
  const p = refazer.pop();
  if (!p) return;
  historico.push(p);
  restaurar(p);
}
$("btn-desfazer").onclick = desfazer;
$("btn-refazer").onclick = refazerPasso;

// ---------- abas e linha de comandos ----------
const mapaAnalise: Record<Analise["tipo"], string> = {
  inclinacao: "analise-inclinacao", espessura: "analise-espessura", zebra: "zebra", curvatura: "curvatura",
};

function renderizarAbas() {
  const abas = $("abas");
  abas.innerHTML = "";
  for (const a of ABAS) {
    const b = document.createElement("button");
    b.className = "aba";
    b.role = "tab";
    b.textContent = a.rotulo;
    b.setAttribute("aria-selected", String(a.id === prefs.aba));
    b.onclick = () => {
      prefs.aba = a.id;
      salvarPrefs();
      renderizarAbas();
    };
    abas.appendChild(b);
  }

  const faixa = $("faixa-comandos");
  tornarFaixaRolavel(faixa);
  faixa.innerHTML = "";
  const aba = ABAS.find((a) => a.id === prefs.aba) ?? ABAS[0];
  let grupo = aba.comandos[0]?.grupo;
  for (const c of aba.comandos) {
    if (c.grupo !== grupo) {
      faixa.appendChild(Object.assign(document.createElement("span"), { className: "sep" }));
      grupo = c.grupo;
    }
    // botão com menu ▾: mostra (e executa) a última subfunção usada
    const atual = c.itens ? (!c.fixo && c.itens.find((i) => i.id === prefs.ultimoMenu?.[c.id])) || c.itens[0] : c;
    const b = botaoComando(atual, aba.id);
    if (c.itens) {
      // rótulo curto do grupo (cabe na faixa); o ícone e a dica são da subfunção atual
      const span = b.querySelector("span");
      if (span && !b.classList.contains("cmd-sair")) span.textContent = c.rotulo;
      b.title = `${atual.rotulo} — ${b.title}`;
    }
    if (!c.itens) {
      faixa.appendChild(b);
      continue;
    }
    const caixa = document.createElement("span");
    caixa.className = c.fixo ? "cmd-menu fixo" : "cmd-menu";
    const seta = document.createElement("button");
    seta.className = "cmd-seta";
    seta.title = `${c.rotulo}: outras opções`;
    seta.setAttribute("aria-label", seta.title);
    seta.textContent = "▾";
    seta.onclick = () => abrirPopover(seta, c.itens!.map((it) => ({
      rotulo: (it.emBreve ? `${it.rotulo} (em breve)` : it.rotulo) + dicaAtalho(aba.id, it.id, "").replace(" — atalho ", "  ·  "),
      icone: it.icone,
      marcado: !c.fixo && it.id === atual.id,
      acao: () => {
        // ações de um toque (Selecionar tudo) não viram o padrão do botão
        if (!c.fixo && !it.emBreve && it.id !== "selecionarTudo" && it.id !== "calibrarTela" && it.id !== "regua") {
          prefs.ultimoMenu = { ...prefs.ultimoMenu, [c.id]: it.id };
          salvarPrefs();
          renderizarAbas();
        }
        executarComando(it, aba.id, seta);
      },
    })));
    caixa.append(b, seta);
    faixa.appendChild(caixa);
  }
}

/** No perfil Computador a dica do botão mostra o atalho de teclado do comando (tablet e celular: nada). */
function dicaAtalho(aba: string, id: string, dica: string): string {
  if (!document.body.classList.contains("disp-computador")) return "";
  const t = teclasDoComando(aba, id);
  return t && !dica.includes(`(${t})`) ? ` — atalho ${t}` : "";
}

/** Botão da faixa de comandos (estado "pressionado" da ferramenta/variante de esboço ativa). */
function botaoComando(c: Comando, aba: IdAba): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "cmd";
  b.title = c.fase ? `${c.dica} — chega na Fase ${c.fase}` : c.emBreve ? `${c.dica} — em breve` : c.dica;
  b.title += dicaAtalho(aba, c.id, b.title);
  const sairDoEsboco = aba === "sketch" && c.id === "esboco" && editor;
  b.innerHTML = sairDoEsboco ? `${ICONES.concluir}<span>Sair do esboço</span>` : `${ICONES[c.icone]}<span>${c.rotulo}</span>`;
  if (c.fase || c.emBreve || c.soMontagem) {
    b.setAttribute("aria-disabled", "true");
    b.insertAdjacentHTML("beforeend", `<em class="selo">${c.fase ? `F${c.fase}` : c.soMontagem ? "Montagem" : "breve"}</em>`);
  }
  if (aba === "sketch" && editor) {
    const [ferr, variante] = c.id.split(":");
    const ativo = (ferr === editor.ferramenta && (!variante || editor.variante(ferr) === variante))
      || (c.id === "construcao" && editor.construcao);
    b.setAttribute("aria-pressed", String(ativo));
  }
  if (aba === "sketch" && c.id === "escalaReal") b.setAttribute("aria-pressed", String(!!prefs.escalaReal));
  if (aba === "avaliar" && avaliacao) {
    const ativo = (c.id === "medir" && avaliacao.tipo === "medir") || (c.id === "prop-secao" && avaliacao.tipo === "propSecao") || (c.id === "vista-secao" && avaliacao.tipo === "secao") ||
      (avaliacao.tipo === "analise" && c.id === mapaAnalise[avaliacao.analise.tipo]);
    b.setAttribute("aria-pressed", String(ativo));
  }
  if (aba === "avaliar" && c.id === "escala3d") b.setAttribute("aria-pressed", String(escala3D));
  if (aba === "avaliar" && c.id === "regua") b.setAttribute("aria-pressed", String(reguaAberta()));
  if (aba === "chapa" && c.id === "planificar") b.setAttribute("aria-pressed", String(planificado));
  if (sairDoEsboco) b.classList.add("cmd-sair");
  b.onclick = () => executarComando(c, aba, b);
  return b;
}

function executarComando(c: Comando, aba: IdAba, botao: HTMLElement) {
  if (c.fase) {
    avisar(`${c.rotulo}: previsto para a Fase ${c.fase} do roteiro.`);
    return;
  }
  if (c.emBreve) {
    avisar(`${c.rotulo}: em breve.`);
    return;
  }
  if (c.soMontagem) {
    avisar(`${c.rotulo}: disponível na Montagem (os itens são inseridos como componentes e encaixados nos furos). Nesta Peça, use Engrenagem.`, 6000);
    return;
  }
  esconderBarraContexto();
  if (c.id === "perfis-aero") return void abrirPerfisAero();
  if (c.id === "corpo-aero") return void criarCorpoAero();
  if (c.id === "estrutura") return criarEstrutura();
  if (c.id === "componentes-aero") return escolherComponente();
  if (c.id === "sustentacao") return void abrirSustentacao(selecao?.tipo === "feature" ? selecao.id : undefined);
  if (aba === "sketch") return void comandoEsboco(c, botao);
  if (aba === "avaliar") return comandoAvaliar(c.id);
  if (aba === "chapa" && ["planificar", "dxf", "material"].includes(c.id)) return comandoChapa(c.id);
  prepararComandoDeRecurso();
  criarRecurso(c.id);
}

/** Catálogo de perfis (janela carregada só quando pedida): Usar cria uma asa retangular com o perfil. */
async function abrirPerfisAero() {
  const { abrirSeletorPerfis } = await import("./ui/seletorPerfis");
  const p = await abrirSeletorPerfis();
  if (!p) return;
  prepararComandoDeRecurso();
  limparSelPeca();
  criarRecurso("asa", (f) => {
    if (f.tipo === "asa") asaRetangular(f, p);
  });
}

/** Janela de sustentação e arrasto (malha de vórtices) com as asas da peça; carregada só quando pedida. */
async function abrirSustentacao(selecionada?: string) {
  const [{ asasDaPeca }, { abrirMalhaVortices }] = await Promise.all([import("./aerofolios/asasDaPeca"), import("./ui/malhaVortices")]);
  const { asas, guiadas } = asasDaPeca(ativas(), doc.features);
  await abrirMalhaVortices(asas, { selecionada, guiadas });
}

/** Perfil do catálogo para o Corpo aerodinâmico; na Revolução o seletor trava em simétricos e o arqueado é recusado. */
async function escolherPerfilCorpo(somenteSimetricos: boolean): Promise<ParamCorpo["perfil"] | null> {
  const { abrirSeletorPerfis } = await import("./ui/seletorPerfis");
  const p = await abrirSeletorPerfis({ somenteSimetricos });
  const motivo = somenteSimetricos && p && motivoMetade(p);
  if (motivo) avisar(motivo, 8000);
  return motivo ? null : p;
}

/** Corpo aerodinâmico: os recursos da forma escolhida (Revolução ou Extrusão), refeitos a cada mudança do painel. */
async function criarCorpoAero() {
  const perfil = await escolherPerfilCorpo(false);
  if (!perfil) return;
  prepararComandoDeRecurso();
  limparSelPeca();
  const p = corpoPadrao(perfil), snapshot = JSON.stringify(doc);
  montarCorpo(p).forEach(inserirFeature);
  abrirComando(doc.features.find((f) => f.id === p.ids.solido)!, true, "corpo", [], { p, snapshot });
}

/** Refaz os recursos do corpo no mesmo lugar da árvore. Campos inválidos: fica o último corpo bom, e o ✓ espera. */
function refazerCorpo(c: ComandoAtivo) {
  const p = c.corpo!.p;
  if (p.expr.comprimento) p.comprimento = avaliarExpressao(p.expr.comprimento, resolverVariaveis(doc.variaveis).valores);
  p.diametro = diametroCorpo(p);
  if (erroCorpo(p)) return;
  if (p.forma === "extrusao") p.altura = alturaCorpo(p);
  const ids = new Set(Object.values(p.ids)), nomes = new Map(doc.features.map((f) => [f.id, f.nome]));
  const pos = doc.features.findIndex((f) => ids.has(f.id)), antes = doc.features.length;
  const resto = doc.features.filter((f) => !ids.has(f.id));
  const novas = montarCorpo(p);
  for (const f of novas) f.nome = nomes.get(f.id) ?? nomeUnico(resto.map((x) => x.nome), f.nome);
  resto.splice(pos, 0, ...novas);
  if (doc.retrocesso !== undefined) doc.retrocesso += resto.length - antes;
  doc.features = resto;
  c.f = novas[1];
}

function prepararComandoDeRecurso() {
  if (editor) sairEsboco();
  if (planificado) alternarPlanificado(false);
  concluirComandos();
}

/** ✓ no comando aberto e, se ele era uma parte da aeronave, também no da aeronave. */
function concluirComandos() {
  while (comando) {
    const c = comando;
    confirmarComando();
    if (comando === c) break; // ficou aberto: falta escolher algo
  }
}

// ---------- criação de recursos ----------

const TIPO_POR_COMANDO: Record<string, Exclude<Feature["tipo"], "esboco" | "importado">> = {
  extrusao: "extrusao", corte: "extrusao", revolucao: "revolucao", "corte-revolucao": "revolucao",
  filete: "filete", chanfro: "chanfro", casca: "casca", nervura: "nervura", inclinacao: "inclinacao",
  "mover-face": "moverFace", "excluir-face": "excluirFace", "substituir-face": "substituirFace",
  furo: "furo", "padrao-linear": "padraoLinear", "padrao-circular": "padraoCircular", espelhar: "espelhar",
  plano: "planoRef", eixo: "eixoRef", "ponto-ref": "pontoRef", "sistema-coord": "sistemaCoord",
  "mover-corpo": "moverCorpo", escala: "escala", domo: "domo", combinar: "combinar", dividir: "dividir", "excluir-corpo": "excluirCorpo",
  rosca: "rosca", engrenagem: "engrenagem", asa: "asa", "linha-particao": "linhaParticao", "inserir-peca": "inserirPeca", varredura: "varredura", "corte-varredura": "varredura",
  loft: "loft", "corte-loft": "loft",
  aeronave: "aeronave",
  "flange-base": "flangeBase", "flange-aresta": "flangeAresta", bainha: "bainha", "aba-chapa": "abaChapa", "corte-chapa": "corteChapa", dobra: "dobraEsboco", junta: "junta", "meia-esquadria": "meiaEsquadria",
  "fechar-canto": "fecharCanto", "alivio-canto": "alivioCanto", "quebrar-canto": "quebrarCanto",
  desdobrar: "desdobrar", dobrar: "dobrar", "converter-chapa": "converterChapa",
  helice: "curva", "curva-xyz": "curva", "curva-pontos": "curva", "curva-composta": "curva", "curva-projetada": "curva",
};

/** Modo de curva de cada item do menu Curvas ▾. */
const MODO_CURVA: Record<string, FeatureCurva["modo"]> = {
  helice: "helice", "curva-xyz": "xyz", "curva-pontos": "pontosRef", "curva-composta": "composta", "curva-projetada": "projetada",
};

function ultimoEsbocoLivre(): FeatureEsboco | null {
  const usados = new Set(doc.features.flatMap(esbocosAbsorvidos));
  const livres = ativas().filter((f): f is FeatureEsboco => f.tipo === "esboco" && !f.suprimida && !usados.has(f.id));
  return livres[livres.length - 1] ?? null;
}

function inserirFeature(f: Feature) {
  f.nome = nomeUnico(doc.features.map((x) => x.nome), f.nome);
  const pos = doc.retrocesso ?? doc.features.length;
  doc.features.splice(pos, 0, f);
  if (doc.retrocesso !== undefined) doc.retrocesso++;
}

function nomeNovo(tipo: Feature["tipo"]) {
  return doc.features.filter((f) => f.tipo === tipo).length + 1;
}

function criarRecurso(id: string, ajustar?: (f: Feature) => void) {
  // com a chapa já criada, a Flange base vira Aba (como nos CADs profissionais)
  if (id === "flange-base" && ativas().some((x) => ehBaseChapa(x) && !x.suprimida)) id = "aba-chapa";
  const tipo = TIPO_POR_COMANDO[id];
  if (!tipo) return;
  if (tipo === "furo") return iniciarFuro();
  if (tipo === "inserirPeca") return void iniciarInserirPeca();
  const f = novaFeature(tipo, nomeNovo(tipo));
  ajustar?.(f);
  // pré-seleção: itens da árvore (Ctrl/Shift soma) e geometria tocada no modelo
  const naArvore = selArvore();
  const featsSel = naArvore.flatMap((s) => (s.tipo === "feature" ? doc.features.filter((x) => x.id === s.id) : []));
  const esbocoSel = featsSel.find((x): x is FeatureEsboco => x.tipo === "esboco");
  const sel = esbocoSel ?? featureSelecionada();
  const faces = selPeca.filter((r) => r.tipo === "face");
  const itens = selPeca.filter((r) => r.tipo === "face" || r.tipo === "aresta");
  const planosArvore: Referencia[] = naArvore.flatMap((s): Referencia[] =>
    s.tipo === "ref" ? (s.id === "origem" ? [] : [{ tipo: "plano", id: s.id }])
      : featsSel.some((x) => x.id === s.id && x.tipo === "planoRef") ? [{ tipo: "plano", id: s.id }] : []);
  const eixosArvore: Referencia[] = featsSel.filter((x) => x.tipo === "eixoRef").map((x) => ({ tipo: "eixo", id: x.id }));
  const facesPlanas = faces.filter((r) => r.tipo === "face" && r.ass.geom === "plano");
  const planoSel: Referencia | undefined = planosArvore[0] ?? facesPlanas[0] ?? faces[0];
  const repetir = featsSel.filter((x) => REPETIVEIS.includes(x.tipo)).map((x) => x.id);
  /** Caixas que ficaram com o valor de fábrica (sem pré-seleção): a 1ª vira a ativa se nenhuma estiver vazia. */
  const comPadrao: string[] = [];
  switch (f.tipo) {
    case "extrusao":
    case "revolucao": {
      const perfil = (sel?.tipo === "esboco" ? sel : null) ?? ultimoEsbocoLivre();
      if (perfil) f.esboco = perfil.id;
      if (f.tipo === "revolucao") {
        // eixo pré-selecionado: eixo de referência na árvore ou aresta do modelo
        const ax = eixosArvore[0] ?? selPeca.find((r) => r.tipo === "aresta");
        if (ax) f.eixo = ax;
      }
      if (id === "corte" || id === "corte-revolucao") {
        f.operacao = "cortar";
        f.nome = f.tipo === "extrusao" ? "Corte1" : "CorteRevolução1"; // nomeUnico (inserirFeature) numera
        if (f.tipo === "extrusao") {
          f.inverter = true; // corte entra no material: contra a normal do esboço
          if (!perfil) {
            f.perfil = { tipo: "circulo", diametro: 10 };
            f.deslocamento = 30;
          }
        }
      }
      if (!perfil) avisar("Sem esboço livre: usando perfil rápido. Para perfil próprio, crie um esboço (aba Sketch).");
      break;
    }
    case "varredura": {
      if (id === "corte-varredura") {
        f.operacao = "cortar";
        f.nome = "CorteVarredura1";
      }
      // pré-seleção na ordem tocada: 1º esboço fechado = perfil, o próximo = trajetória,
      // os demais = curvas-guia; sem esboço de trajetória, arestas do modelo selecionadas
      const esbs = featsSel.filter((x): x is FeatureEsboco => x.tipo === "esboco");
      const fechado = (e: FeatureEsboco) => {
        try {
          return encontrarLacos(e).length > 0;
        } catch {
          return false;
        }
      };
      const perfil = esbs.find(fechado);
      if (perfil) f.perfil = { tipo: "esboco", id: perfil.id };
      const resto = esbs.filter((e) => e !== perfil);
      const arestas = selPeca.filter((r) => r.tipo === "aresta");
      if (resto.length) f.trajetoria = [{ tipo: "esboco", id: resto[0].id }];
      else if (arestas.length) f.trajetoria = arestas;
      f.guias = resto.slice(1).map((e) => ({ tipo: "esboco", id: e.id }));
      break;
    }
    case "loft": {
      if (id === "corte-loft") {
        f.operacao = "cortar";
        f.nome = "CorteLoft1";
      }
      // esboços selecionados (Ctrl/Shift, na ordem tocada) viram os perfis
      f.perfis = featsSel.filter((x) => x.tipo === "esboco").map((x) => ({ tipo: "esboco", id: x.id }));
      break;
    }
    case "filete":
    case "chanfro":
      f.itens = itens;
      break;
    case "casca":
    case "moverFace":
    case "excluirFace":
    case "domo":
      f.faces = faces;
      break;
    case "dividir":
      f.ferramentas = [...planosArvore, ...facesPlanas];
      break;
    case "rosca": {
      const cil = faces.find((r) => r.tipo === "face" && r.ass.geom === "cilindro");
      if (cil) f.face = cil;
      // tamanho ISO pelo diâmetro da face (pino: nominal; furo: o da broca é menor)
      if (cil?.tipo === "face" && cil.ass.raio) {
        const d = 2 * cil.ass.raio;
        const iso = Object.keys(ISO).map((k) => [k, Number(k.replace(/^M/i, "").replace(",", "."))] as const);
        const perto = iso.reduce((m, x) => (Math.abs(x[1] - d) < Math.abs(m[1] - d) ? x : m));
        const acima = iso.find((x) => x[1] > d + 1e-6 && x[1] - ISO[x[0]].passo * 1.0825 <= d + 0.2);
        const k = Math.abs(perto[1] - d) < 0.3 ? perto[0] : acima?.[0] ?? perto[0];
        f.tamanho = k;
        f.passo = ISO[k].passo;
      }
      break;
    }
    case "linhaParticao": {
      const esb = esbocoSel ?? ultimoEsbocoLivre();
      if (esb) f.esboco = esb.id;
      f.faces = faces;
      break;
    }
    case "combinar":
    case "excluirCorpo":
    case "moverCorpo":
      if (corpoSel !== null && corpos[corpoSel] && !estruturaDoCorpo(corpoSel)) f.corpos = [refDoCorpo(corpoSel)];
      if (f.tipo === "combinar" && f.corpos.length) f.principal = f.corpos[0];
      break;
    case "pontoRef": {
      // pré-seleção: aresta circular = centro do arco; face = centro; vértice + plano = projeção;
      // aresta + plano = interseção; aresta sozinha = ao longo dela
      const ar = selPeca.find((r) => r.tipo === "aresta");
      const vt = selPeca.find((r) => r.tipo === "vertice");
      const pl = planosArvore[0] ?? facesPlanas[0];
      if (vt && pl) Object.assign(f, { modo: "projecao", ref1: vt, ref2: pl });
      else if (ar?.tipo === "aresta" && ar.ass.geom === "circulo") Object.assign(f, { modo: "centroArco", ref1: ar });
      else if (ar && pl) Object.assign(f, { modo: "intersecao", ref1: ar, ref2: pl });
      else if (ar) Object.assign(f, { modo: "aoLongo", ref1: ar });
      else if (faces[0]) Object.assign(f, { modo: "centroFace", ref1: faces[0] });
      else f.modo = "coordenadas";
      break;
    }
    case "sistemaCoord": {
      const vt = selPeca.find((r) => r.tipo === "vertice");
      const dirs = [...selPeca.filter((r) => r.tipo === "aresta"), ...eixosArvore, ...planosArvore];
      if (vt) f.origem = vt;
      if (dirs[0]) f.eixoX = dirs[0];
      if (dirs[1]) f.eixoY = dirs[1];
      break;
    }
    case "substituirFace":
      // duas ou mais faces tocadas: a última é a substituta
      f.faces = faces.length > 1 ? faces.slice(0, -1) : faces;
      if (faces.length > 1) f.alvo = faces[faces.length - 1];
      break;
    case "inclinacao":
      // plano neutro: plano escolhido na árvore; faces: as tocadas no modelo
      f.faces = faces;
      f.planoNeutro = planosArvore[0] ?? { tipo: "plano", id: "XZ" }; // Superior
      if (!planosArvore[0]) comPadrao.push("planoNeutro");
      break;
    case "flangeBase":
    case "abaChapa":
    case "corteChapa":
    case "dobraEsboco":
    case "junta": {
      const perfil = (sel?.tipo === "esboco" ? sel : null) ?? ultimoEsbocoLivre();
      if (!perfil) {
        // sem esboço: pede o plano/face, abre o esboço e, ao sair dele, volta para este comando
        recursoAposEsboco = id;
        definirSel(null);
        void iniciarEsboco().then((abriu) => {
          const oque = f.tipo === "dobraEsboco" || f.tipo === "junta" ? "a linha da dobra" : "o contorno fechado";
          avisar(abriu
            ? `${ROTULO_TIPO[f.tipo]}: desenhe ${oque}. Ao sair do esboço, o comando abre com ele.`
            : `${ROTULO_TIPO[f.tipo]}: toque uma face plana da chapa (ou um plano) para desenhar ${oque}.`);
        });
        return;
      }
      f.esboco = perfil.id;
      break;
    }
    case "nervura": {
      const perfil = (sel?.tipo === "esboco" ? sel : null) ?? ultimoEsbocoLivre();
      if (perfil) f.esboco = perfil.id;
      break;
    }
    case "flangeAresta":
    case "bainha":
      f.arestas = selPeca.filter((r) => r.tipo === "aresta");
      break;
    case "quebrarCanto":
      f.arestas = selPeca.filter((r) => r.tipo === "aresta" || r.tipo === "vertice");
      break;
    case "converterChapa":
      // seleção feita antes: 1ª face = face fixa, arestas = dobras
      f.faceFixa = faces[0];
      f.arestas = selPeca.filter((r) => r.tipo === "aresta");
      break;
    case "desdobrar":
      f.faceFixa = faces.find((r) => r.tipo === "face" && r.ass.geom === "plano");
      f.dobras = faces.filter((r) => r.tipo === "face" && r.ass.geom === "cilindro");
      if (f.dobras.length) f.todas = false;
      break;
    case "meiaEsquadria": {
      f.arestas = selPeca.filter((r) => r.tipo === "aresta");
      const perfil = (sel?.tipo === "esboco" ? sel : null) ?? ultimoEsbocoLivre();
      if (!perfil) {
        const a0 = f.arestas[0];
        if (!a0 || a0.tipo !== "aresta" || a0.ass.geom !== "linha") {
          return avisar("Flange de meia-esquadria: selecione a aresta reta da chapa onde o perfil começa (Ctrl/Shift soma as outras) e toque o comando de novo.");
        }
        // como nos CADs profissionais: esboço num plano perpendicular à aresta, na ponta dela
        const p = a0.ass.a, q = a0.ass.b;
        const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        const n: Vec3 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L, (q[2] - p[2]) / L];
        recursoAposEsboco = id;
        arestasAposEsboco = f.arestas;
        definirSel(null);
        limparSelPeca();
        void suporteEscolhido({ tipo: "face", origem: p, normal: n, eixoX: eixoXParaNormal(n) }, null).then(() =>
          avisar("Meia-esquadria: desenhe o perfil aberto (linhas) começando na origem do esboço, que está na ponta da aresta. Ao sair do esboço, o comando abre."));
        return;
      }
      f.esboco = perfil.id;
      break;
    }
    case "padraoLinear":
    case "padraoCircular":
    case "espelhar":
      // recursos já selecionados entram direto na lista (vários com Ctrl/Shift)
      f.recursos = repetir;
      if (f.tipo === "padraoLinear") {
        const dir = selPeca.find((r) => r.tipo === "aresta") ?? eixosArvore[0] ?? planosArvore[0];
        if (dir) f.dir1.ref = dir;
      }
      if (f.tipo === "padraoCircular") {
        const ax = eixosArvore[0] ?? selPeca.find((r) => r.tipo === "aresta" || r.tipo === "face");
        if (ax) f.eixo = ax;
      }
      if (f.tipo === "espelhar") {
        f.plano = planoSel ?? { tipo: "plano", id: "YZ" };
        if (!planoSel) comPadrao.push("plano");
      }
      break;
    case "planoRef": {
      const planos = [...planosArvore, ...facesPlanas];
      f.ref1 = planos[0] ?? { tipo: "plano", id: "XZ" }; // Superior
      if (!planos[0]) comPadrao.push("ref1");
      // dois planos: plano médio; plano + aresta/eixo: em ângulo
      const linha = selPeca.find((r) => r.tipo === "aresta") ?? eixosArvore[0];
      if (planos.length >= 2) {
        f.modo = "medio";
        f.ref2 = planos[1];
      } else if (linha) {
        f.modo = "angulo";
        f.ref2 = linha;
      }
      break;
    }
    case "eixoRef": {
      const planos = [...planosArvore, ...facesPlanas];
      const vertices = selPeca.filter((x) => x.tipo === "vertice");
      const r = selPeca.find((x) => x.tipo !== "vertice" && !(x.tipo === "face" && x.ass.geom === "plano"));
      if (planos.length >= 2) {
        f.modo = "doisPlanos";
        f.ref1 = planos[0];
        f.ref2 = planos[1];
      } else if (vertices.length >= 2) {
        f.modo = "doisPontos";
        f.ref1 = vertices[0];
        f.ref2 = vertices[1];
      } else if (r) {
        f.ref1 = r;
        if (r.tipo === "face") f.modo = r.ass.geom === "cilindro" ? "cilindro" : "aresta";
      }
      break;
    }
    case "curva": {
      f.modo = MODO_CURVA[id];
      // pré-seleção: esboço (base da hélice / esboço a projetar), vértices, arestas e faces tocados
      const esb = esbocoSel ?? ultimoEsbocoLivre();
      if (f.modo === "helice" && esb) f.base = { tipo: "esboco", id: esb.id };
      if (f.modo === "projetada") {
        if (esbocoSel) f.esboco = { tipo: "esboco", id: esbocoSel.id };
        f.faces = faces;
      }
      if (f.modo === "pontosRef") f.pontos = selPeca.filter((x) => x.tipo === "vertice");
      if (f.modo === "composta") {
        f.itens = [
          ...featsSel.flatMap((x): Referencia[] => (x.tipo === "esboco" ? [{ tipo: "esboco", id: x.id }] : x.tipo === "curva" ? [{ tipo: "curva", id: x.id }] : [])),
          ...selPeca.filter((x) => x.tipo === "aresta"),
        ];
      }
      break;
    }
  }
  limparSelPeca();
  inserirFeature(f);
  abrirComando(f, true, undefined, comPadrao);
}

/** Tipos de recurso que padrões e espelhar sabem repetir. */
const REPETIVEIS: Feature["tipo"][] = ["extrusao", "revolucao", "varredura", "loft", "furo", "nervura", "padraoLinear", "padraoCircular", "espelhar"];

/**
 * Com um padrão/espelhar aberto, tocar um recurso (anterior) na árvore o põe ou tira da lista
 * "Recursos", sem precisar ativar a caixa — como nos CADs profissionais.
 */
function alternarRecursoNoComando(x: Feature): boolean {
  const c = comando;
  if (!c || editor || !("recursos" in c.f) || x.id === c.f.id) return false;
  if (!REPETIVEIS.includes(x.tipo) || doc.features.indexOf(x) > doc.features.indexOf(c.f)) return false;
  const lista = c.f.recursos;
  const i = lista.indexOf(x.id);
  if (i >= 0) lista.splice(i, 1);
  else lista.push(x.id);
  salvarAutosave();
  regenerar(80);
  renderizarComando();
  renderizarArvore();
  return true;
}

// ---------- Dividir: corpos resultantes (regiões) ----------

/** Guarda as regiões da prévia do Dividir e refaz o destaque; true se a lista mudou (redesenhar o painel). */
function atualizarRegioesDividir(novas: RegiaoDividirInfo[] | null): boolean {
  const chave = (l: RegiaoDividirInfo[] | null) => (l ? l.map((r) => `${r.volume.toFixed(3)}:${r.centro.map((v) => v.toFixed(3)).join(",")}:${r.separar}`).join("|") : "");
  const mudou = chave(novas) !== chave(regioesDividir);
  regioesDividir = novas;
  if (regiaoDestaque !== null && !novas?.[regiaoDestaque]) regiaoDestaque = null;
  viewport.mostrarRegiao(regiaoDestaque !== null && novas ? novas[regiaoDestaque].malha : null);
  return mudou;
}

/**
 * Lista do painel do Dividir: uma linha por região (trecho da peça entre os cortes). A marca diz se
 * a região vira corpo separado; as desmarcadas ficam juntas. Tocar no nome destaca a região na vista.
 */
function listaRegioesDividir(f: Feature, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div");
  box.className = "lista-regioes";
  const regs = regioesDividir;
  if (f.tipo !== "dividir" || !regs?.length) {
    const p = document.createElement("p");
    p.className = "dica";
    p.textContent = f.tipo === "dividir" && f.ferramentas.length ? "Calculando as regiões…" : "Escolha o plano de corte: as regiões resultantes aparecem aqui.";
    box.append(p);
    return box;
  }
  const gravarEscolha = (sep: boolean[]) => {
    f.regioes = regs.map((r, i) => ({ centro: r.centro, volume: r.volume, separar: sep[i] }));
    ctx.aoMudar(true);
  };
  const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: v < 100 ? 2 : 0 });
  regs.forEach((r, i) => {
    const linha = document.createElement("div");
    linha.className = "regiao";
    linha.classList.toggle("ativa", regiaoDestaque === i);
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = r.separar;
    cb.title = "Marcada: vira um corpo separado";
    cb.setAttribute("aria-label", `Região ${i + 1}: corpo separado`);
    cb.onchange = () => {
      regiaoDestaque = i;
      gravarEscolha(regs.map((x, k) => (k === i ? cb.checked : x.separar)));
    };
    const nome = document.createElement("button");
    nome.className = "regiao-nome";
    nome.innerHTML = `<strong></strong><small></small>`;
    nome.querySelector("strong")!.textContent = `Região ${i + 1}`;
    nome.querySelector("small")!.textContent = `${fmt(r.volume)} mm³ · ${r.separar ? "corpo separado" : "junta"}`;
    nome.title = "Destacar no modelo";
    nome.onclick = () => {
      regiaoDestaque = regiaoDestaque === i ? null : i;
      viewport.mostrarRegiao(regiaoDestaque === null ? null : r.malha);
      box.querySelectorAll(".regiao").forEach((el, k) => el.classList.toggle("ativa", k === regiaoDestaque));
    };
    linha.append(cb, nome);
    box.append(linha);
  });
  const nSep = regs.filter((r) => r.separar).length, nJunta = regs.length - nSep;
  const resumo = document.createElement("p");
  resumo.className = "dica";
  resumo.textContent = `${regs.length} regiões: ${nSep} ${nSep === 1 ? "vira corpo separado" : "viram corpos separados"}${nJunta ? `; ${nJunta} ficam juntas${nJunta > 1 ? " (unidas entre si)" : " (com o resto do corpo)"}` : ""}. Marque as que viram corpos; toque no nome para ver a região.`;
  const botoes = document.createElement("div");
  botoes.className = "regioes-botoes";
  for (const [rot, v] of [["Separar todas", true], ["Juntar todas", false]] as const) {
    const b = document.createElement("button");
    b.textContent = rot;
    b.onclick = () => gravarEscolha(regs.map(() => v));
    botoes.append(b);
  }
  box.append(resumo, botoes);
  return box;
}

/**
 * Corpo de malha (STL) → sólido. Forma exata: o mesmo conteúdo vira sólido (todos os triângulos);
 * simplificado: até o limite do sólido (a conta da janela "STL grande"). Refs ao corpo de malha seguem
 * para o sólido. A troca entra no desfazer.
 */
async function converterMalhaEmSolido(id: string, simplificar: boolean) {
  const f = doc.features.find((x) => x.id === id);
  if (f?.tipo !== "importado" || !f.malha) return;
  const fmt = (x: number) => x.toLocaleString("pt-BR");
  try {
    if (!simplificar) {
      delete f.malha;
      f.nome = f.nome.replace(/^Malha/, "Importado");
      alterou(true);
      if (comando) renderizarComando();
      avisar(`${f.nome}: convertendo a malha em sólido na forma exata (pode levar alguns segundos)…`, 8000);
      return;
    }
    const original = deBase64(f.dados);
    const n = contarTriangulosStl(original);
    avisar(`Convertendo ${f.nome} em sólido (${fmt(n)} → até ${fmt(LIMITE_TRIANGULOS_SOLIDO)} triângulos)…`, 15000);
    await kernel.pronto;
    let alvo = LIMITE_TRIANGULOS_SOLIDO;
    let r = await kernel.simplificarStl(original.slice(), alvo); // a cópia vai transferida ao kernel
    for (let k = 0; k < 3 && r.triangulos > LIMITE_TRIANGULOS_SOLIDO; k++) {
      alvo = Math.floor(alvo * 0.9);
      r = await kernel.simplificarStl(original.slice(), alvo);
    }
    if (r.triangulos > LIMITE_TRIANGULOS_SOLIDO) throw new Error("não foi possível simplificar o bastante");
    f.dados = paraBase64(r.bytes);
    delete f.malha;
    f.nome = f.nome.replace(/^Malha/, "Importado");
    f.arquivo = f.arquivo.replace(/( \(simplificado \d+\))?\.stl$/i, ` (simplificado ${r.triangulos}).stl`);
    alterou(true);
    if (comando) renderizarComando();
    avisar(`${f.nome}: malha convertida em sólido (${fmt(n)} → ${fmt(r.triangulos)} triângulos).`);
  } catch (e) {
    avisar(`Não foi possível converter a malha em sólido: ${e instanceof Error ? e.message : String(e)}`, 10000);
  }
}

// ---------- painel de comando ----------

function dadosEsquema(f: Feature): DadosEsquema {
  const idx = doc.features.indexOf(f);
  const antes = doc.features.slice(0, idx < 0 ? undefined : idx);
  return {
    esbocosAntes: antes.filter((x) => x.tipo === "esboco").map((x) => [x.id, x.nome]),
    recursosAntes: antes.filter((x) => REPETIVEIS.includes(x.tipo)).map((x) => [x.id, x.nome]),
    atualizarPecaInserida: (x) => {
      if (x.tipo !== "inserirPeca") return;
      void lerPecaParaInserir(x.arquivo).then((l) => {
        if (!l) return;
        x.features = l.features;
        x.versao = l.versao;
        avisar(`${x.nome}: atualizada para a versão ${l.versao} do cofre.`);
        if (comando) renderizarComando();
        alterou(true);
        regenerar();
      });
    },
    asaCalculada: asasCalculadas[f.id],
    sustentacao: () => void abrirSustentacao(f.id),
    fuselagem: f.tipo !== "fuselagem" ? undefined : {
      avisos: mensagensDaFuselagem(f.id),
      escolherEsboco: () => escolherEsbocoDaFuselagem(f),
      nomeDoEsboco: (id) => antes.find((x) => x.id === id && x.tipo === "esboco")?.nome,
    },
    sistemasAntes: antes.filter((x) => x.tipo === "sistemaCoord" && !x.suprimida).map((x) => [x.id, x.nome]),
    regioesDividir: f.tipo === "dividir" ? listaRegioesDividir : undefined,
    malhasAntes: antes.flatMap((x): [string, string, number][] => (x.tipo === "importado" && x.malha && !x.suprimida ? [[x.id, x.nome, triangulosDoStlBase64(x.dados)]] : [])),
    converterMalha: (id, simplificar) => void converterMalhaEmSolido(id, simplificar),
    linhasEsboco: (id) => {
      const e = doc.features.find((x) => x.id === id);
      if (e?.tipo !== "esboco") return [];
      let n = 0, nc = 0;
      return e.geos.filter((g) => g.tipo === "linha").map((g) => [g.id, g.construcao ? `Linha de centro ${++nc}` : `Linha ${++n}`]);
    },
    contornos: (id) => {
      const e = doc.features.find((x) => x.id === id);
      if (e?.tipo !== "esboco") return [];
      try {
        const ls = encontrarLacos(e);
        const prof = aninhamento(ls);
        return ls.map((_, i) => [String(i), `Contorno ${i + 1}${prof[i] % 2 ? " (furo)" : ""}`]);
      } catch {
        return [];
      }
    },
    editarPosicoesFuro: (fu) => {
      const e = doc.features.find((x): x is FeatureEsboco => x.id === fu.esboco && x.tipo === "esboco");
      if (!e) return avisar("O esboço de posições não existe mais.");
      voltarParaFuro = fu.id;
      confirmarComando();
      void editarEsboco(e, "ponto");
    },
  };
}

const mensagensDe = (id: string) => JSON.stringify([errosPorFeature.get(id), avisosPorFeature.get(id)]);

/** Recusa e avisos do motor para o painel da Fuselagem, que os põe na seção ou no campo. */
function mensagensDaFuselagem(id: string): AvisoFuselagem[] {
  const erro = errosPorFeature.get(id), avisos = avisosPorFeature.get(id)?.split("\n") ?? [];
  return [...(erro ? [{ texto: erro, recusa: true }] : []), ...avisos.map((texto) => ({ texto }))];
}

/** Extrusão da fuselagem: o contorno é escolhido numa lista dos esboços de antes dela (um toque). */
function escolherEsbocoDaFuselagem(f: Feature) {
  const esbocos = dadosEsquema(f).esbocosAntes;
  if (!esbocos.length) return avisar("Não há esboço antes da fuselagem: ✕, desenhe o contorno fechado, suba-o para antes da aeronave e volte.", 6000);
  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo";
  const dlg = document.createElement("div");
  dlg.className = "dialogo dialogo-esbocos";
  dlg.setAttribute("role", "dialog");
  dlg.setAttribute("aria-modal", "true");
  dlg.innerHTML = `<header><strong>Esboço da extrusão</strong></header><div class="esbocos-lista"></div><footer><button type="button">Cancelar</button></footer>`;
  fundo.append(dlg);
  const fechar = () => fundo.remove();
  for (const [id, nome] of esbocos) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.onclick = () => {
      fechar();
      if (comando?.f.id !== f.id || comando.f.tipo !== "fuselagem") return;
      comando.f.esboco = id;
      aoMudarComando(true);
    };
    dlg.querySelector(".esbocos-lista")!.append(b);
  }
  dlg.querySelector<HTMLButtonElement>("footer button")!.onclick = fechar;
  fundo.onclick = (e) => e.target === fundo && fechar();
  document.body.append(fundo);
}

/** Esquema do painel do comando ativo (o item "Chapa metálica" mostra só os parâmetros da chapa). */
function esquemaComando(c: { f: Feature; modo?: "chapa" | "corpo" }): Esquema<Feature> {
  if (c.f.tipo === "aeronave") {
    const o = opcoesAeronave(c.f.id);
    return esquemaAeronave(formAeronave(c.f, o), o) as unknown as Esquema<Feature>;
  }
  if (c.f.tipo === "carenagem") {
    const f = c.f;
    return esquemaCarenagem(f, {
      partes: partesDe(f.aeronave, doc.features),
      avisos: avisosPorFeature.get(f.id)?.split("\n"),
      usado: carenagensCalculadas[f.id],
    }) as unknown as Esquema<Feature>;
  }
  if (c.f.tipo === "componente") return esquemaComponente(c.f, doc, avisosPorFeature.get(c.f.id), conferencia.naoConferidos.get(c.f.id)) as unknown as Esquema<Feature>;
  if (c.f.tipo === "estrutura") return esquemaEstrutura(c.f, opcoesEstrutura(c.f)) as unknown as Esquema<Feature>;
  if (c.modo === "corpo") {
    const corpo = (c as ComandoAtivo).corpo!;
    return esquemaCorpo(corpo.p, {
      trocarPerfil: () => void escolherPerfilCorpo(corpo.p.forma === "revolucao").then((perfil) => {
        if (!perfil || comando?.corpo !== corpo) return;
        corpo.p.perfil = { nome: perfil.nome, extradorso: perfil.extradorso, intradorso: perfil.intradorso };
        aoMudarComando(true);
      }),
      abrirNoWJFlow: () => void abrirNoWJFlow(),
    }, erroCorpo(corpo.p)) as unknown as Esquema<Feature>;
  }
  return c.modo === "chapa" ? esquemaParametrosChapa() : (esquemaDe(c.f, dadosEsquema(c.f)) as Esquema<Feature>);
}

/**
 * Abre o painel do recurso. `comPadrao`: caixas de seleção que o comando novo preencheu com o valor de
 * fábrica (sem pré-seleção); sem caixa vazia, a primeira delas fica ativa (o toque troca o padrão).
 */
function abrirComando(f: Feature, novo: boolean, modo?: "chapa" | "corpo", comPadrao: string[] = [], corpo?: { p: ParamCorpo; snapshot: string }) {
  marcar("cmd:abrir");
  if (editor) sairEsboco();
  fecharCotasNoModelo();
  fecharAvaliacao();
  // recurso novo já entra no documento antes do painel abrir: a fotografia do ✕ é o documento sem
  // ele (cancelar não deixa recurso com erro na árvore; o esboço volta a ficar solto)
  const fotografia = corpo ? corpo.snapshot : novo ? JSON.stringify({ ...doc, features: doc.features.filter((x) => x !== f) }) : JSON.stringify(doc);
  comando = {
    f, novo, snapshot: fotografia, campo: null, recolhidas: new Set(f.tipo === "asa" ? caixasRecolhidasDaAsa(f) : f.tipo === "estrutura" ? RECOLHIDAS_ESTRUTURA : []),
    aba: f.tipo === "furo" ? "Tipo" : undefined, modo,
    // Asa e Fuselagem: cada mudança do painel é um passo, para o ↶ (Ctrl+Z) desfazer só ela, sem fechar o painel
    passos: f.tipo === "asa" || f.tipo === "fuselagem" || f.tipo === "aeronave" || f.tipo === "carenagem" || f.tipo === "estrutura" || f.tipo === "componente" || corpo ? { feitos: [fotografar(doc)], desfeitos: [] } : undefined,
    corpo: corpo && { p: corpo.p, fotos: new Map([[fotografar(doc), JSON.stringify(corpo.p)]]) },
    ultima: f.tipo === "aeronave" ? fotografar(doc) : undefined,
  };
  // caixa de seleção ativa (rosa): a primeira vazia; sem vazia, a que ficou com o padrão de fábrica
  comando.campo = campoInicial(camposDeSelecao(esquemaComando(comando), f, comando.aba), f, novo ? comPadrao : []);
  definirSel({ tipo: "feature", id: f.id });
  mostrarPainel("comando");
  renderizarComando();
  // celular: comando começa pedindo geometria → modelo livre para tocar
  if (comando.campo) recolherGavetaParaSelecionar();
  regenerar();
  atualizarStatus();
  renderizarArvore();
}

function aoMudarComando(final: boolean) {
  if (comando?.corpo) refazerCorpo(comando);
  if (final) partirDoTamanhoEmUso();
  if (final) guardarPassoDoComando();
  salvarAutosave();
  // Aeronave: mudar só a tela (modelo, tipo de cauda, parte escolhida) não reconstrói a peça
  const foto = comando?.f.tipo === "aeronave" ? fotografar(doc) : undefined;
  if (foto === undefined || foto !== comando!.ultima) regenerarPrevia(final ? 0 : 300);
  if (comando) comando.ultima = foto;
  if (final) renderizarComando();
  else {
    if (comando?.f.tipo === "aeronave") {
      const box = $("painel-comando").querySelector<HTMLElement>(".aer-vistas"), o = opcoesAeronave(comando.f.id);
      if (box) preencherVistasAeronave(box, formAeronave(comando.f, o), o);
    }
    atualizarValoresAsa();
    const vistas = $("painel-comando").querySelector<HTMLElement>(".fus-vistas");
    if (vistas && comando?.f.tipo === "fuselagem") preencherVistasFuselagem(vistas, comando.f);
  }
  renderizarArvore();
}

/** Ao desligar o tamanho automático da carenagem, Raio e Cauda começam nos valores em uso: a forma não pula. */
function partirDoTamanhoEmUso() {
  const f = comando?.f, foto = comando?.passos?.feitos.at(-1);
  if (f?.tipo !== "carenagem" || f.automatica || !foto) return;
  const antes = revelar(foto).features.find((x) => x.id === f.id), usado = carenagensCalculadas[f.id];
  if (antes?.tipo !== "carenagem" || !antes.automatica || !usado) return;
  f.raio = Number(usado.raio.toFixed(2));
  f.cauda = Number(usado.cauda.toFixed(2));
}

/** Erro do painel: no Corpo aerodinâmico valem também os campos e o furo, que são de outro recurso. */
function erroDoPainel(c: ComandoAtivo): string | undefined {
  const p = c.corpo?.p;
  return (p && (erroCorpo(p) ?? errosPorFeature.get(p.ids.corte))) || errosPorFeature.get(c.f.id);
}

function renderizarComando() {
  if (!comando) return;
  const c = comando;
  const esq = esquemaComando(c);
  const aj = ajustarCampo(camposDeSelecao(esq, c.f, c.aba), c.f, c.campo, c.vazias);
  c.campo = aj.campo;
  c.vazias = aj.vazias;
  const corpo = c.corpo?.p;
  // no Corpo aerodinâmico, a expressão do comprimento vai para a cota da corda; a do ângulo, para a Revolução
  // no painel da Aeronave os campos são da tela (forma): a posição é da parte escolhida, o resto do grupo
  const aer = c.f.tipo === "aeronave" ? formAeronave(c.f, opcoesAeronave(c.f.id)) : undefined;
  const chave = (cam: string): string | undefined => {
    if (!aer) return `${c.f.id}.${cam}`;
    const [dono, ...resto] = cam.split(".");
    if (dono === "parte") return aer.parte && `${aer.parte.id}.${resto.join(".")}`;
    return dono === "grupo" ? `${c.f.id}.${resto.join(".")}` : undefined; // "modelo.*" é só da tela
  };
  const exprDe = (cam: string) => (corpo && cam !== "angulo" ? corpo.expr[cam] : doc.equacoes?.[chave(cam) ?? ""]);
  const proprio = redesenhaPorMensagens(c.f);
  if (proprio) c.mensagens = mensagensDoComando(c.f);
  const ctx: ContextoFormulario = {
    // a Fuselagem recebe recusa e avisos pelo esquema, para mostrar uma vez só, no lugar certo
    erro: proprio ? undefined : erroDoPainel(c),
    aviso: proprio ? undefined : avisosPorFeature.get(c.f.id),
    aoMudar: aoMudarComando,
    ok: confirmarComando,
    cancelar: cancelarComando,
    redesenhar: renderizarComando,
    campoAtivo: c.campo?.cam ?? null,
    ativarCampo: (cam, aceita, multiplo) => {
      c.campo = cam ? { cam, aceita, multiplo } : null;
      renderizarComando();
      // celular: campo de seleção ativo → recolhe a gaveta para tocar no modelo
      if (cam) recolherGavetaParaSelecionar();
    },
    rotuloRef,
    realcarRef: (r) => atualizarDestaques(r),
    equacao: exprDe,
    definirEquacao: (cam, expr) => {
      if (corpo && cam !== "angulo") {
        if (expr && cam === "comprimento") corpo.expr[cam] = expr;
        else delete corpo.expr[cam];
        return;
      }
      const k = chave(cam);
      if (!k) return;
      doc.equacoes ??= {};
      if (expr) doc.equacoes[k] = expr;
      else delete doc.equacoes[k];
    },
    avaliar: (t) => avaliarExpressao(t, resolverVariaveis(doc.variaveis).valores),
    globalDe: (cam) => {
      const info = infoGlobal(exprDe(cam), doc.variaveis);
      return info ? { nome: info.simples, dica: dicaGlobal(info), aviso: info.simples ? avisoMudaTambem(doc, info.simples) : "" } : null;
    },
    definirGlobal: (nome, valor) => {
      if (!definirGlobal(doc, nome, valor)) return;
      if (corpo) refazerCorpo(c);
      propagarGlobal();
    },
    abaAtiva: c.aba,
    mudarAba: (a) => {
      c.aba = a;
      renderizarComando();
    },
    recolhidas: c.recolhidas,
  };
  // redesenhar não pode jogar o painel de volta ao topo
  const painel = $("painel-comando"), lateral = painel.parentElement!; // quem rola é a lateral
  const rolagem = painel.dataset.de === c.f.id ? lateral.scrollTop : c.rolagem ?? 0;
  renderizarFormulario(painel, (aer ?? corpo ?? c.f) as Feature, esq, ctx);
  atualizarValoresAsa();
  painel.dataset.de = c.f.id;
  lateral.scrollTop = rolagem;
  const apareceu = renderizarCaixaFlutuante(esq, ctx);
  atualizarDestaques();
  atualizarAlcas();
  atualizarCotasEngrenagem();
  atualizarArraste();
  if (apareceu) posicionarCaixaFlutuante();
}

// ---------- Aeronave (painel do grupo e das partes) ----------

/** Carenagens da última reconstrução: raio e cauda usados. */
let carenagensCalculadas: NonNullable<ResultadoRegeneracao["carenagens"]> = {};

/** Painéis que mostram as próprias recusas e avisos: redesenham quando eles mudam. */
const redesenhaPorMensagens = (f: Feature) => f.tipo === "fuselagem" || f.tipo === "aeronave" || f.tipo === "carenagem" || f.tipo === "estrutura" || f.tipo === "componente";

function mensagensDoComando(f: Feature): string {
  if (f.tipo === "aeronave") return partesDe(f.id, doc.features).map((p) => mensagensDe(p.id)).join() + mensagensDe(f.id);
  if (f.tipo === "carenagem") return mensagensDe(f.id) + JSON.stringify(carenagensCalculadas[f.id]);
  if (f.tipo === "componente") return mensagensDe(f.id) + (conferencia.naoConferidos.get(f.id) ?? "");
  if (f.tipo === "estrutura") return mensagensDe(f.id) + JSON.stringify(estruturasCalculadas[f.id]) + (geracao?.id === f.id);
  return mensagensDe(f.id);
}

/** Arraste das partes e dos componentes na vista 3D: ligado só com o painel da Aeronave ou do componente aberto. */
let arraste: ArrasteAeronave | null = null;

const EIXOS_DA_POSE = ["x", "y", "z"] as const;
/** Eixo cujo campo segue uma expressão não se arrasta: o motivo, por eixo. */
function eixosPresos(f: Feature): ParteArrastavel["presos"] {
  return Object.fromEntries(EIXOS_DA_POSE.flatMap((e) => {
    const expr = doc.equacoes?.[`${f.id}.pose.${e}`];
    return expr ? [[e, `${e.toUpperCase()} de ${f.nome} segue a expressão "${expr}": mude no campo.`]] : [];
  }));
}

/** O componente do painel aberto; o que está montado nele anda junto. */
function componenteDoArraste(): ParteArrastavel | null {
  const f = comando?.f;
  if (f?.tipo !== "componente" || !viewport.centroDoComponente(f.id)) return null;
  const { ids, eixos } = arrasteDoComponente(doc, f);
  return {
    id: f.id, pose: f.pose, eixos, dedo: true, presos: eixosPresos(f),
    alvo: {
      sob: (x, y) => { const c = viewport.picarComponente(x, y, 0, f.id); return c && (c.lado === "espelho" ? "copia" : "parte"); },
      centro: () => viewport.centroDoComponente(f.id),
      deslocar: () => viewport.deslocarComponentes(ids),
    },
  };
}

/** A parte escolhida no painel, com as faces que andam com ela. */
function parteDoArraste(): ParteArrastavel | null {
  const c = comando;
  if (c?.f.tipo !== "aeronave" || !ultimaTopologia) return null;
  const p = formAeronave(c.f, opcoesAeronave(c.f.id)).parte;
  if (!p || p.tipo === "carenagem" || estaSuprimida(p, doc.features)) return null;
  const todas = partesDe(c.f.id, doc.features);
  const faces = facesDaParte({
    parte: p,
    carenagens: todas.filter((x) => x.tipo === "carenagem" && (x.asa === p.id || x.fuselagem === p.id)).map((x) => x.id),
    outras: doc.features.filter((x) => (x.tipo === "asa" || x.tipo === "fuselagem") && x.id !== p.id).map((x) => x.id),
    facesPorRecurso, corpos, nomes: ultimaTopologia.faces.map((x) => x.nome),
  });
  if (!faces.mover.length && !faces.espelho.length) return null;
  return { id: p.id, pose: p.pose ?? { x: 0, y: 0, z: 0 }, faces, presos: eixosPresos(p) };
}

/** Liga ou desliga o arraste conforme o painel aberto e redesenha as setas. */
function atualizarArraste() {
  if (comando?.f.tipo !== "aeronave" && comando?.f.tipo !== "componente") {
    arraste?.desligar();
    arraste = null;
    return;
  }
  arraste ??= ligarArrasteAeronave(viewport, {
    parte: () => componenteDoArraste() ?? parteDoArraste(),
    avisar: (t) => avisar(t, 5000),
    // os campos de posição acompanham (os presos ficam com a expressão deles)
    aoArrastar: (id, pos) => {
      const cam = comando?.f.tipo === "componente" ? "pose" : "parte.pose";
      for (const e of EIXOS_DA_POSE) {
        const campo = $("painel-comando").querySelector<HTMLInputElement>(`input[data-cam="${cam}.${e}"]`);
        if (campo && !doc.equacoes?.[`${id}.pose.${e}`]) campo.value = pos[e].toLocaleString("pt-BR", { maximumFractionDigits: 3, useGrouping: false });
      }
    },
    aoSoltar: (id, pos) => {
      const p = doc.features.find((x) => x.id === id);
      if (p?.tipo === "componente") Object.assign(p.pose, pos);
      else if (p?.tipo === "asa" || p?.tipo === "fuselagem") Object.assign((p.pose ??= { x: 0, y: 0, z: 0, giro: 0 }), pos);
      else return;
      aoMudarComando(true); // um passo só do ↶
    },
  });
  arraste.atualizar();
}

function opcoesAeronave(grupo: string): OpcoesAeronave {
  const partes = () => partesDe(grupo, doc.features).filter((f) => f.tipo !== "estrutura") as ParteDoGrupo[];
  const aeronave = () => doc.features.find((f): f is FeatureAeronave => f.id === grupo && f.tipo === "aeronave");
  const criar = (novas: Parte[]) => {
    if (!partes().length) primeiraRegeneracao = true; // enquadra quando a aeronave aparecer
    acrescentarPartes(doc, grupo, novas);
  };
  /** Pergunta antes de tirar partes; false = o usuário manteve (ou o comando acabou enquanto a janela estava aberta). */
  const confirmarSaida = async (titulo: string, saem: ParteDoGrupo[]) => {
    const c = comando;
    const r = await perguntar(titulo, `Saem da aeronave: ${saem.map((p) => p.nome).join(", ")}.\nDá para desfazer com ↶.`,
      [["manter", "Manter como está"], ["trocar", "Trocar", true]]);
    return r === "trocar" && comando === c;
  };
  return {
    partes,
    aviso: (id) => [errosPorFeature.get(id), avisosPorFeature.get(id)].filter(Boolean).join(" ") || undefined,
    abrirParte: (id) => {
      const pai = comando, f = doc.features.find((x) => x.id === id);
      if (!pai || !f) return;
      pai.rolagem = $("painel-comando").parentElement!.scrollTop;
      abrirComando(f, false);
      comando!.pai = pai;
    },
    suprimir: (id, suprimida) => {
      const f = doc.features.find((x) => x.id === id);
      if (!f) return;
      f.suprimida = suprimida;
      aoMudarComando(true);
    },
    excluir: (id) => void (async () => {
      const c = comando, f = doc.features.find((x) => x.id === id);
      if (!f || document.querySelector(".wjc-pergunta")) return;
      const r = await perguntar(`Excluir ${f.nome}`, textoDaExclusao(doc.features, id), [["manter", "Cancelar"], ["excluir", "Excluir", true]]);
      if (r !== "excluir" || comando !== c || !doc.features.some((x) => x.id === id)) return;
      const ids = [id, ...saiComAParte(doc.features, id).map((x) => x.id)];
      excluirDaAeronave(doc, new Set(ids));
      aoMudarComando(true);
      avisar(ids.length > 1 ? `${f.nome} e mais ${ids.length - 1} excluídos. ↶ desfaz.` : `${f.nome}: parte excluída. ↶ desfaz.`);
    })(),
    menu: (linha, itens) => {
      let longo = false;
      const abrir = (x: number, y: number) => { fecharPopover(); abrirPopover({ x, y }, itens()); popoverAberto?.classList.add("menu-parte"); };
      linha.oncontextmenu = (ev) => { ev.preventDefault(); if (!longo) abrir(ev.clientX, ev.clientY); };
      linha.addEventListener("pointerdown", () => (longo = false), true);
      aoToqueLongo(linha, (x, y) => { longo = true; abrir(x, y); });
      // o dedo que abriu o menu, ao levantar, não toca o botão embaixo dele
      linha.addEventListener("click", (ev) => { if (longo) { longo = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
    },
    recriarCarenagens: () => {
      delete aeronave()?.semCarenagem;
      aoMudarComando(true);
    },
    criarPartes: (novas) => {
      criar(novas);
      aoMudarComando(true);
    },
    aplicarModelo: (_ponto, novas) => void (async () => {
      const atuais = partes();
      if (atuais.length) {
        if (!(await confirmarSaida("Trocar o ponto de partida", atuais))) return;
        excluirRecursos(doc, new Set(atuais.map((p) => p.id)));
      }
      criar(novas);
      aoMudarComando(true);
    })(),
    aplicarAssistente: async (novas, dados) => {
      const atuais = partes();
      if (atuais.length && !(await confirmarSaida("Aplicar o assistente", atuais))) return false;
      const massas = lerDadosAssistente(aeronave()?.assistente)?.massas ?? [];
      if (atuais.length) excluirRecursos(doc, new Set(atuais.map((p) => p.id)));
      else primeiraRegeneracao = true;
      criar(novas);
      const g = aeronave();
      if (g) g.assistente = { ...dados, massas };
      aoMudarComando(true);
      return true;
    },
    // só dados do centro de massa: a geometria não muda, então não reconstrói
    gravarMassas: (massas) => {
      const g = aeronave();
      if (!g?.assistente || !comando) return;
      g.assistente = { ...g.assistente, massas };
      guardarPassoDoComando();
      salvarAutosave();
      comando.ultima = fotografar(doc);
    },
    massaDaPeca: async () => {
      try {
        const p = await kernel.massa(), m = doc.material ? MATERIAIS[doc.material] : undefined;
        const massa = (p.volume * (m?.densidade ?? 1)) / 1e6; // g/cm³ × mm³ → kg
        if (!(massa > 0)) throw new Error("a peça não tem volume");
        const origem = m ? `volume maciço × densidade de ${m.nome}` : "sem material definido: 1 g/cm³ e corpo maciço";
        return { nome: m ? `Peça (${m.nome})` : "Peça (estimada)", massa, x: p.centro[0], estimativa: `Estimativa, não é peso medido (${origem}).` };
      } catch (e) {
        avisar(`Massa da peça: ${(e as Error).message}`, 6000);
        return null;
      }
    },
    trocarPartes: async (m) => {
      if (m.removidas.length && !(await confirmarSaida("Trocar a cauda", m.removidas))) return false;
      aplicarTroca(doc, grupo, m.partes, m.removidas.map((p) => p.id));
      aoMudarComando(true);
      return true;
    },
  };
}

// ---------- Estrutura da Aeronave (docs/funcional/estrutura-aeronave.md §10.9) ----------

/** O que cada Estrutura tinha na última reconstrução. */
let estruturasCalculadas: NonNullable<ResultadoRegeneracao["estruturas"]> = {};
/** Geração em curso; `fim`: o kernel terminou e falta a reconstrução que mostra o resultado. */
let geracao: { id: string; controle: AbortController; retrato: string; progresso: ProgressoEstrutura | null; mudou?: boolean; fim?: boolean } | null = null;
/** Estruturas com a forma externa à vista, a pedido (só nesta janela): de fábrica a casca gerada fica no lugar dela. */
const formasAVista = new Set<string>();

let baseAberta: PainelComponentes | null = null;
/** Toolbox → Componentes: escolher a ficha na base e pôr em `dona`, ou na aeronave selecionada (ou na última da árvore). */
function escolherComponente(dona?: string) {
  prepararComandoDeRecurso();
  if (comando) return;
  baseAberta?.fechar();
  const grupos = ativas().filter((f): f is FeatureAeronave => f.tipo === "aeronave" && !f.suprimida);
  if (!grupos.length) return avisar("O componente precisa de uma Aeronave ativa na peça: crie uma no botão Aeronave.", 6000);
  const sel = dona ? grupos.find((g) => g.id === dona) : featureSelecionada(), grupo = grupos.find((g) => g === sel || (!!sel && aeronaveDe(sel, doc.features) === g)) ?? grupos[grupos.length - 1];
  baseAberta = abrirComponentes($("viewport").parentElement!, {
    fichas: () => (doc.fichas ?? []).filter((x): x is FichaPropria => x.origem === "propria"),
    gravarFichas: (l) => {
      doc.fichas = [...(doc.fichas ?? []).filter((x) => x.origem !== "propria"), ...l];
      registrarPasso();
      salvarAutosave();
      regenerar();
    },
    usados: () => doc.features.flatMap((f) => (f.tipo === "componente" ? [f.ficha] : [])),
    aoPor: (r) => {
      baseAberta?.fechar();
      baseAberta = null;
      if (!doc.features.some((f) => f.id === grupo.id)) return avisar("A Aeronave não existe mais.", 6000);
      const origem = (r as Partial<FichaPropria>).origem === "propria" ? "propria" : "base";
      const ficha = { ...r, origem } as Ficha;
      abrirComando(porComponente(doc, grupo.id, ficha, { pose: posicaoSugerida(doc, grupo.id, ficha) }), true);
    },
    aoFechar: () => { baseAberta = null; },
  });
}

/** Toolbox → Estrutura para impressão: na aeronave selecionada (ou na última da árvore); cada uma tem só uma. */
function criarEstrutura() {
  prepararComandoDeRecurso();
  if (comando) return; // o ✓ do comando aberto foi recusado, com o motivo na tela
  const vivas = ativas(), grupos = vivas.filter((f): f is FeatureAeronave => f.tipo === "aeronave" && !f.suprimida);
  if (!grupos.length) return avisar("A Estrutura precisa de uma Aeronave ativa na peça: crie uma no botão Aeronave.", 6000);
  const sel = featureSelecionada(), grupo = grupos.find((g) => g === sel || (!!sel && aeronaveDe(sel, doc.features) === g)) ?? grupos[grupos.length - 1];
  const tem = partesDe(grupo.id, doc.features).find((f) => f.tipo === "estrutura");
  if (tem && !vivas.includes(tem)) return avisar(`${grupo.nome} já tem ${tem.nome}, abaixo da barra de retrocesso.`, 6000);
  if (tem) return abrirComando(tem, false);
  if (!partesDe(grupo.id, vivas).some((f) => (f.tipo === "asa" || f.tipo === "fuselagem") && !f.suprimida)) return avisar(`${grupo.nome} não tem asa nem fuselagem ativa.`, 6000);
  const f = novaFeature("estrutura", nomeNovo("estrutura")) as FeatureEstrutura;
  f.aeronave = grupo.id;
  inserirFeature(f);
  abrirComando(f, true);
}

function opcoesEstrutura(f: FeatureEstrutura): Parameters<typeof esquemaEstrutura>[1] {
  return {
    aeronave: aeronaveDe(f, doc.features)?.nome,
    resultado: estruturasCalculadas[f.id],
    avisos: avisosPorFeature.get(f.id)?.split("\n"),
    progresso: geracao?.id === f.id ? geracao.progresso : undefined,
    formaAVista: formasAVista.has(f.id),
    gerar: () => void gerarEstrutura(f.id),
    cancelar: () => geracao?.controle.abort(),
    mostrarForma: (v) => mostrarForma(f.id, v),
    salvarStl: (copia) => void exportarEstrutura(f.id, copia),
    abrirNoSlicer: (copia) => void abrirPecaNoSlicer(f.id, copia),
  };
}

/**
 * Peças da estrutura prontas para sair em STL, com a reconstrução em dia; desatualizada (ou faltando) avisa antes e nada é
 * refeito sozinho. `copia` = só aquela peça. null = não exportar.
 */
async function pecasParaExportar(id: string, copia?: number) {
  if (geracao && !geracao.fim) return void avisar("A estrutura está sendo gerada: espere ou cancele."), null;
  // quem foi tocado, pelo nome: a numeração dos corpos pode mudar na reconstrução
  const tocada = copia === undefined ? undefined : pecasProntas(estruturasCalculadas[id]).find((a) => a.x.copia === copia)?.nome;
  clearTimeout(temporizador);
  await reconstruir();
  const r = estruturasCalculadas[id];
  if (!r) return void avisar("A estrutura ainda não foi gerada."), null;
  const todas = pecasProntas(r), pecas = copia === undefined ? todas : todas.filter((a) => a.nome === tocada);
  const pendencia = pendenciaDaExportacao(r);
  if (!pecas.length) return void avisar(`${pendencia ?? "Não há peça pronta."} Gere a estrutura antes de exportar.`, 8000), null;
  if (pendencia && (await perguntar("Estrutura fora de dia", `${pendencia} Nada é refeito sozinho: para levar tudo, toque Atualizar estrutura antes.`,
    [["sim", pecas.length > 1 ? `Exportar as ${pecas.length} peças em dia` : "Exportar esta peça, que está em dia", true], ["nao", "Cancelar"]])) !== "sim") return null;
  return pecas;
}

const stlDaPeca = async (id: string, copia: number) => new Blob([await kernel.stlDaPeca(id, copia)], { type: "model/stl" });

async function exportarEstrutura(id: string, copia?: number) {
  try {
    const pecas = await pecasParaExportar(id, copia);
    if (!pecas) return;
    if (copia !== undefined) {
      return avisar(await exportarComo("cad", `${doc.nome} - ${pecas[0].nome}`, [{ ext: "stl", rotulo: "STL (*.stl) — em pé, para imprimir" }], () => stlDaPeca(id, pecas[0].x.copia!)), 9000);
    }
    const itens = pecas.map((a) => ({ nome: a.nome, gerar: () => stlDaPeca(id, a.x.copia!) }));
    avisar(await exportarVarios("cad", doc.nome, "stl", itens, (n) => avisar(`Exportando ${n + 1} de ${itens.length}…`, 60_000)), 9000);
  } catch (e) {
    avisar(`Não foi possível exportar: ${(e as Error).message}`, 9000);
  }
}

/** A peça vai em pé, já com a parede da estrutura: o WJSlicer3D ajusta filetes, largura do filete e gerador de paredes. */
async function abrirPecaNoSlicer(id: string, copia: number) {
  try {
    const pecas = await pecasParaExportar(id, copia);
    const e = doc.features.find((f): f is FeatureEstrutura => f.id === id && f.tipo === "estrutura");
    if (!pecas || !e) return;
    const stl = new Uint8Array(await kernel.stlDaPeca(id, pecas[0].x.copia!));
    await deixar("slicer:peca", { nome: `${doc.nome} - ${pecas[0].nome}`, stl, parede: { paredes: e.paredes, filete: e.filete } });
    abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}slicer/#peca-do-cad`, location.href).href);
  } catch (e) {
    avisar(`Não foi possível abrir no WJSlicer3D: ${(e as Error).message}`, 9000);
  }
}

function mostrarForma(id: string, v: boolean) {
  if (v) formasAVista.add(id);
  else formasAVista.delete(id);
  aplicarExibicaoCorpos();
  if (comando?.f.id === id) renderizarComando();
  renderizarArvore();
}

/** Calcula as partes que faltam ou mudaram. Continua com o painel fechado; mudar a aeronave no meio cancela. */
async function gerarEstrutura(id: string) {
  if (geracao && !geracao.fim) return avisar("Já há uma estrutura sendo gerada: espere ou cancele.");
  if (planificado) alternarPlanificado(false);
  const g: NonNullable<typeof geracao> = (geracao = { id, controle: new AbortController(), retrato: "", progresso: null });
  const noPainel = () => comando?.f.id === id;
  if (noPainel()) renderizarComando();
  let texto = "";
  try {
    // o kernel calcula com a última reconstrução que recebeu: a que espera vai antes
    clearTimeout(temporizador);
    await reconstruir();
    g.retrato = retratoDaGeracao(id, doc.features);
    const r = await kernel.gerarEstrutura(id, {
      sinal: g.controle.signal,
      aoProgredir: (p) => {
        if (geracao !== g) return;
        g.progresso = p;
        if (noPainel()) mostrarProgresso($("painel-comando"), p);
        else avisar(`Gerando a estrutura. ${textoDoProgresso(p)}. Para cancelar, abra a Estrutura.`, 60_000);
      },
    });
    const prontas = r.refeitas.length ? ` ${r.refeitas.length === 1 ? "A parte já calculada ficou" : `As ${r.refeitas.length} partes já calculadas ficaram`}.` : "";
    texto = r.cancelado ? `${g.mudou ? "Geração cancelada: a aeronave ou a estrutura mudou." : "Geração cancelada."}${prontas}` : "Estrutura gerada.";
  } catch (e) {
    texto = `Estrutura não gerada: ${(e as Error).message}`;
  }
  if (geracao !== g) return; // o documento já é outro
  g.fim = true;
  if (doc.features.some((f) => f.id === id)) avisar(texto, texto === "Estrutura gerada." ? 3200 : 6000);
  regenerar(); // sempre, também no cancelado e no erro: é ela que mostra o que ficou
}

/** Antes de cada reconstrução: se a aeronave ou a estrutura mudou, o que está sendo calculado não serve mais. */
function pararGeracaoInutil() {
  if (!geracao?.retrato || geracao.fim || retratoDaGeracao(geracao.id, doc.features) === geracao.retrato) return;
  geracao.mudou = true;
  geracao.controle.abort();
}

/** Troca de documento: o cálculo em curso e o guardado são da peça que saiu. */
function esquecerEstruturas() {
  geracao?.controle.abort();
  geracao = null;
  estruturasCalculadas = {};
  formasAVista.clear();
  kernel.esquecerEstruturas().catch(() => {}); // kernel que não abriu já avisa por conta própria
}

/** A Estrutura dona do corpo de malha; undefined = corpo comum. */
function estruturaDoCorpo(i: number): FeatureEstrutura | undefined {
  const id = corpos[i]?.malha?.id;
  return id ? doc.features.find((f): f is FeatureEstrutura => f.id === id && f.tipo === "estrutura") : undefined;
}

/** Corpos sólidos que a estrutura gerada cobre (a casca coincide com a pele deles) → id da estrutura. */
function corposCobertos(): Map<number, string> {
  const saida = new Map<number, string>();
  for (const [id, r] of Object.entries(estruturasCalculadas)) {
    const faces = new Set(partesCobertas(r).flatMap((p) => facesPorRecurso[p] ?? []));
    // corpo unido a outra coisa, ou com furo feito depois, tem face que a estrutura não tem: continua à vista
    if (faces.size) corpos.forEach((c, i) => { if (!c.malha && c.faces.length && c.faces.every((k) => faces.has(k))) saida.set(i, id); });
  }
  return saida;
}
const cobertaPor = (i: number) => {
  const id = corposCobertos().get(i);
  return id && !formasAVista.has(id) ? id : undefined;
};

/** Malha da peça sem as da estrutura, para quem trabalha com a forma externa (WJFlow, WJSlicer3D, montagem). */
function malhaDaForma() {
  const i = corpos.findIndex((_, k) => estruturaDoCorpo(k));
  return ultimaMalha && i >= 0 ? malhaSemEstrutura(ultimaMalha, corpos[i].malha!.ini) : ultimaMalha;
}

/** ✓ ou ✕ numa parte aberta pelo painel: volta à aeronave; o que ficou mudado é um passo do ↶ dela. */
function voltarAoGrupo(pai: ComandoAtivo) {
  const f = doc.features.find((x) => x.id === pai.f.id);
  if (!f) return;
  comando = pai;
  pai.f = f;
  guardarPassoDoComando();
  pai.ultima = fotografar(doc);
  salvarAutosave();
  definirSel({ tipo: "feature", id: f.id });
  mostrarPainel("comando");
  $("painel-comando").dataset.de = "";
  renderizarComando();
  renderizarArvore();
  regenerar();
}

/** Asas por curvas: estações geradas na última reconstrução. */
let asasCalculadas: Record<string, AsaCalculada> = {};
/** Curso livre das superfícies móveis cortadas na última reconstrução. */
let superficiesCalculadas: NonNullable<ResultadoRegeneracao["superficies"]> = {};
/** Valores calculados do painel da Asa, sem redesenhar os campos (a cada tecla e a cada reconstrução). */
function atualizarValoresAsa() {
  const f = comando?.f;
  if (f?.tipo !== "asa") return;
  const antes = dadosEsquema(f).esbocosAntes;
  atualizarPainelAsa($("painel-comando"), f, asasCalculadas[f.id], (r) => r?.tipo === "esboco" && antes.some(([id]) => id === r.id), superficiesCalculadas[f.id]);
}

/** Cotas de diâmetro da engrenagem em edição (caixas "Cotas no modelo" do painel): só a vista, sem regenerar. */
const cotasEngrenagem = new CotasEngrenagemNaVista(viewport, $("viewport").parentElement!);
function atualizarCotasEngrenagem() {
  const f = comando?.f;
  if (f?.tipo === "engrenagem") cotasEngrenagem.mostrar([{ p: f }], cotasMarcadas(f.tipoEngrenagem));
  else cotasEngrenagem.limpar();
}
aoMudarCotasEngrenagem(() => {
  prefs.engCotas = cotasDasPrefs(); // salvarPrefs regrava `prefs` inteiro: não pode desfazer a escolha
  atualizarCotasEngrenagem();
});

// ---------- caixa flutuante do comando (celular/tablet: opções perto da peça) ----------

/** Comandos com caixa flutuante (piloto: extrusão) e as caixas do painel que ela repete. */
const CAIXAS_FLUTUANTES: Partial<Record<Feature["tipo"], string[]>> = { extrusao: ["Direção 1", "Direção 2"] };

const caixaFlutuante = Object.assign(document.createElement("div"), { className: "caixa-flutuante", hidden: true });
$("viewport").parentElement!.appendChild(caixaFlutuante);

function caixasFlutuantesDoComando(): string[] | undefined {
  return comando && !comando.modo && caixaFlutuanteLigada() ? CAIXAS_FLUTUANTES[comando.f.tipo] : undefined;
}

/** Desenha a caixa com as opções principais do comando; true se ela acabou de aparecer. */
function renderizarCaixaFlutuante(esq: Esquema<Feature>, ctx: ContextoFormulario): boolean {
  const titulos = caixasFlutuantesDoComando();
  if (!comando || !titulos) {
    esconderCaixaFlutuante();
    return false;
  }
  const estava = !caixaFlutuante.hidden;
  renderizarFormulario(caixaFlutuante, comando.f, { titulo: esq.titulo, caixas: esq.caixas.filter((x) => titulos.includes(x.titulo)) }, ctx);
  const cab = caixaFlutuante.querySelector<HTMLElement>(".pc-cabecalho")!;
  cab.classList.add("cf-alca");
  cab.title = "Arraste para mudar a caixa de lugar";
  if (prefs.dispositivo === "celular") {
    const tudo = document.createElement("button");
    tudo.className = "cf-tudo";
    tudo.textContent = "☰";
    tudo.title = "Todas as opções (painel completo)";
    tudo.onclick = () => abrirGaveta(true);
    cab.insertBefore(tudo, cab.querySelector(".pc-ok"));
  }
  arrastarCaixaFlutuante(cab);
  caixaFlutuante.hidden = false;
  $("canto-confirmacao").hidden = true; // ✓/✕ já estão na caixa
  return !estava;
}

function esconderCaixaFlutuante() {
  if (!caixaFlutuante.hidden && comando) $("canto-confirmacao").hidden = false;
  caixaFlutuante.hidden = true;
  caixaFlutuante.innerHTML = "";
}

/** Na posição largada da última vez; sem ela, ao lado da peça na tela (sem cobri-la), na altura da seta. */
function posicionarCaixaFlutuante() {
  if (prefs.posCaixaFlutuante) return colocarCaixaFlutuante(prefs.posCaixaFlutuante.x, prefs.posCaixaFlutuante.y);
  const area = caixaFlutuante.parentElement!.getBoundingClientRect();
  const w = caixaFlutuante.offsetWidth, h = caixaFlutuante.offsetHeight;
  const peca = viewport.retanguloDaPeca();
  const alca = posicaoDaAlca ? viewport.mundoParaTela(posicaoDaAlca) : null;
  const y = (alca?.y ?? (peca ? (peca.y0 + peca.y1) / 2 : 64)) - h / 2;
  // direita da peça (abaixo do canto ✓/✕), senão esquerda, senão canto inferior direito
  const direita = Math.max(peca?.x1 ?? 0, alca?.x ?? 0) + 24;
  const esquerda = Math.min(peca?.x0 ?? area.width, alca?.x ?? area.width) - 24 - w;
  if (direita + w <= area.width - 70) colocarCaixaFlutuante(direita, y);
  else if (esquerda >= 6) colocarCaixaFlutuante(esquerda, y);
  else colocarCaixaFlutuante(area.width - w - 12, area.height - h - 12);
}

function colocarCaixaFlutuante(x: number, y: number) {
  const area = caixaFlutuante.parentElement!.getBoundingClientRect();
  const w = caixaFlutuante.offsetWidth, h = caixaFlutuante.offsetHeight;
  x = Math.max(6, Math.min(x, area.width - w - 6));
  y = Math.max(56, Math.min(y, area.height - h - 6));
  caixaFlutuante.style.left = `${x}px`;
  caixaFlutuante.style.top = `${y}px`;
  return { x, y };
}

/** O cabeçalho arrasta a caixa (dedo, caneta ou mouse); a posição fica guardada nas preferências. */
function arrastarCaixaFlutuante(cab: HTMLElement) {
  cab.onpointerdown = (e) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    cab.setPointerCapture(e.pointerId);
    const x0 = caixaFlutuante.offsetLeft - e.clientX, y0 = caixaFlutuante.offsetTop - e.clientY;
    cab.onpointermove = (m) => colocarCaixaFlutuante(x0 + m.clientX, y0 + m.clientY);
    cab.onpointerup = cab.onpointercancel = () => {
      cab.onpointermove = cab.onpointerup = cab.onpointercancel = null;
      prefs.posCaixaFlutuante = { x: caixaFlutuante.offsetLeft, y: caixaFlutuante.offsetTop };
      salvarPrefs();
    };
  };
}

function confirmarComando() {
  if (!comando) return;
  marcar("cmd:ok");
  esconderBarraContexto(); // a seleção rápida do Filete/Chanfro não sobra depois do comando
  const f = comando.f;
  const erroDoCorpo = comando.corpo && erroCorpo(comando.corpo.p);
  if (erroDoCorpo) return avisar(erroDoCorpo, 6000);
  // a expressão do ângulo era da Revolução: na Extrusão não sobra
  if (comando.corpo?.p.forma === "extrusao") delete doc.equacoes?.[`${f.id}.angulo`];
  // como nos CADs profissionais, o OK só vale com a seleção obrigatória feita
  if ((f.tipo === "flangeBase" || f.tipo === "abaChapa" || f.tipo === "corteChapa" || f.tipo === "dobraEsboco" || f.tipo === "junta") && !f.esboco) {
    return avisar(`${ROTULO_TIPO[f.tipo]}: escolha o esboço (ou ✕ e desenhe um numa face da chapa).`);
  }
  if ((f.tipo === "flangeAresta" || f.tipo === "bainha") && !f.arestas.length) {
    return avisar(`${ROTULO_TIPO[f.tipo]}: toque nas arestas da chapa.`);
  }
  if (f.tipo === "converterChapa" && (!f.faceFixa || !f.arestas.length)) {
    return avisar("Converter em chapa: escolha a face fixa e as arestas de dobra do sólido.");
  }
  if (f.tipo === "desdobrar" && !f.todas && !f.dobras.length) {
    return avisar("Desdobrar: toque nas faces curvas das dobras (ou marque Coletar todas as dobras).");
  }
  if (f.tipo === "quebrarCanto" && !f.arestas.length) {
    return avisar("Quebrar canto: toque nas arestas da espessura (ou nos vértices) dos cantos da chapa.");
  }
  if (f.tipo === "meiaEsquadria" && (!f.esboco || !f.arestas.length)) {
    return avisar("Flange de meia-esquadria: escolha o esboço do perfil e as arestas.");
  }
  // como nos outros comandos, o OK só vale com a seleção obrigatória feita
  if (f.tipo === "fuselagem" && f.modo === "extrusao" && !(f.esboco && dadosEsquema(f).esbocosAntes.some(([id]) => id === f.esboco))) {
    return avisar("Fuselagem por extrusão: escolha o esboço do contorno.");
  }
  if (f.tipo === "fuselagem" && f.modo === "revolucao" && !f.perfil) return avisar("Fuselagem por revolução: escolha um perfil simétrico.");
  if (f.tipo === "aeronave" && comando.novo && !partesDe(f.id, doc.features).some((p) => p.tipo !== "estrutura")) return avisar("Aeronave sem partes: toque Criar aeronave ou + Fuselagem (ou ✕).");
  const pai = comando.pai;
  // Estrutura: o ✓ de uma nova, ou de campos mudados, já gera; só abrir e fechar não recalcula nada
  const gerar = f.tipo === "estrutura" && !!acaoDeGerar(estruturasCalculadas[f.id]) && !erroDaEstrutura(f) && !geracao
    && (comando.novo || JSON.stringify((JSON.parse(comando.snapshot) as Documento).features.find((x) => x.id === f.id)) !== JSON.stringify(f));
  fecharComando();
  if (pai) return voltarAoGrupo(pai);
  registrarPasso();
  salvarAutosave();
  definirSel({ tipo: "feature", id: f.id });
  renderizarTudo();
  if (gerar) return void gerarEstrutura(f.id);
  regenerar();
}

function cancelarComando() {
  if (!comando) return;
  esconderBarraContexto(); // a seleção rápida do Filete/Chanfro não sobra depois do comando
  doc = JSON.parse(comando.snapshot);
  const novo = comando.novo, pai = comando.pai;
  fecharComando();
  if (pai) return voltarAoGrupo(pai);
  if (novo) definirSel(null);
  salvarAutosave();
  renderizarTudo();
  regenerar();
}

function fecharComando() {
  comando = null;
  esconderCaixaFlutuante();
  cotasDoComando.limpar();
  cotasEngrenagem.limpar();
  atualizarArraste();
  viewport.mostrarPrevia(null);
  atualizarRegioesDividir(null);
  viewport.mostrarAlcas([]);
  mostrarPainel(editor ? "esboco" : "arvore");
  atualizarDestaques();
}

/** Mostra árvore ou painel no lado esquerdo; durante comandos a árvore flutua no viewport. */
function mostrarPainel(modo: "arvore" | "comando" | "esboco") {
  const emComando = modo !== "arvore";
  $("arvore").hidden = emComando;
  $("painel-comando").hidden = !emComando;
  $("arvore-flutuante").hidden = !emComando;
  $("arvore-mini").hidden = true;
  $("canto-confirmacao").hidden = !emComando;
  rotularCantoConfirmacao(modo === "esboco");
  if (!emComando) $("painel-comando").innerHTML = "";
  // celular: o painel do comando abre a gaveta (menos com a caixa flutuante); esboço e árvore deixam o modelo livre
  abrirGaveta(modo === "comando" && !caixasFlutuantesDoComando());
}

$("st-filtro").onclick = () => {
  prefs.filtroAnterior = prefs.filtroSelecao;
  alternarFiltro("limpar");
};
/** Ícones próprios do canto no esboço: folha de esboço com ✓ (sair) e com ✕ (descartar). */
const ICONE_SAIR_ESBOCO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h11v6M4 4v16h8"/><path d="M7 15l4-6 3 3"/><path d="M14 18l3 3 5-6"/></svg>`;
const ICONE_DESCARTAR_ESBOCO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h11v6M4 4v16h8"/><path d="M7 15l4-6 3 3"/><path d="M15 15l6 6M21 15l-6 6"/></svg>`;
let cantoEmEsboco: boolean | null = null;

/** Canto da vista: no esboço o par é Sair do esboço / Descartar (lado a lado); nos comandos, OK / Cancelar. */
function rotularCantoConfirmacao(esboco: boolean) {
  if (cantoEmEsboco === esboco) return;
  cantoEmEsboco = esboco;
  const ok = $("cc-ok"), x = $("cc-cancelar");
  $("canto-confirmacao").classList.toggle("modo-esboco", esboco);
  if (esboco) {
    ok.innerHTML = `${ICONE_SAIR_ESBOCO}<span class="cc-rotulo">Sair do esboço</span>`;
    ok.title = "Sair do esboço (guarda as alterações do esboço inteiro)";
    x.innerHTML = `${ICONE_DESCARTAR_ESBOCO}<span class="cc-rotulo">Descartar</span>`;
    x.title = "Descartar todas as alterações do esboço e sair";
  } else {
    ok.textContent = "✓";
    ok.title = "OK (Enter)";
    x.textContent = "✕";
    x.title = "Cancelar (Esc)";
  }
  ok.setAttribute("aria-label", ok.title);
  x.setAttribute("aria-label", x.title);
}

$("cc-ok").onclick = () => (editor ? sairEsboco() : avaliacao && !comando ? fecharAvaliacaoMantendo() : confirmarComando());
$("cc-cancelar").onclick = () => (editor ? descartarEsboco() : avaliacao && !comando ? fecharAvaliacao() : cancelarComando());
$("btn-arvore-flutuante").innerHTML = ICONES.peca;
$("btn-arvore-flutuante").onclick = () => {
  const mini = $("arvore-mini");
  mini.hidden = !mini.hidden;
  if (!mini.hidden) renderizarArvore();
};

// ---------- referências ↔ entidades na tela ----------

function rotuloReferencia(id: IdReferencia) {
  return id === "origem" ? "Origem" : `Plano ${NOME_PLANO[id]}`;
}

function rotuloRef(r: Referencia, i: number): string {
  // geometria de outro componente: "Face<1>@Placa<1>" (ou "@?" fora da montagem dela)
  const ctx = "ctx" in r ? r.ctx : undefined;
  if (ctx) {
    const c = contexto?.montagem.componentes.find((x) => x.id === ctx);
    return `${rotuloRefBase(r, i)}@${c && contexto ? rotuloComponente(contexto.montagem, c) : "?"}`;
  }
  return rotuloRefBase(r, i);
}

function rotuloRefBase(r: Referencia, i: number): string {
  switch (r.tipo) {
    case "face": return `Face<${i + 1}>`;
    case "aresta": return `Aresta<${i + 1}>`;
    case "vertice": return `Vértice<${i + 1}>`;
    case "ponto": return doc.features.find((f) => f.id === r.id)?.nome ?? "Ponto?";
    case "corpo": {
      const i = indiceDoCorpo(r);
      return i >= 0 ? nomeCorpo(i) : `Corpo<${i + 1}>`;
    }
    case "plano": return ["XY", "XZ", "YZ"].includes(r.id) ? `Plano ${NOME_PLANO[r.id as Plano]}` : doc.features.find((f) => f.id === r.id)?.nome ?? "Plano?";
    case "eixo": return ["X", "Y", "Z"].includes(r.id) ? `Eixo ${r.id}` : doc.features.find((f) => f.id === r.id)?.nome ?? "Eixo?";
    case "esboco": return doc.features.find((f) => f.id === r.id)?.nome ?? "Esboço?";
    case "linhaEsboco": return "Linha do esboço";
    case "recurso": return doc.features.find((f) => f.id === r.id)?.nome ?? "Recurso?";
    case "curva": return doc.features.find((f) => f.id === r.id)?.nome ?? "Curva?";
  }
}

const d3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function entidadeDeRef(r: Referencia): Entidade | null {
  const t = viewport.topologia;
  if (!t) return null;
  let melhor = -1, dm = Infinity;
  if (r.tipo === "face") {
    t.faces.forEach((f, i) => {
      if (f.geom !== r.ass.geom) return;
      const d = d3(f.centro, r.ass.centro) + Math.abs(f.area - r.ass.area) / Math.max(1, Math.sqrt(r.ass.area));
      if (d < dm) { dm = d; melhor = i; }
    });
    return melhor >= 0 && dm < Math.max(2, 0.25 * Math.sqrt(r.ass.area)) ? { tipo: "face", indice: melhor } : null;
  }
  if (r.tipo === "aresta") {
    t.arestas.forEach((a, i) => {
      const d = d3(a.meio, r.ass.meio) + Math.abs(a.comprimento - r.ass.comprimento) * 0.5;
      if (d < dm) { dm = d; melhor = i; }
    });
    return melhor >= 0 && dm < Math.max(1, 0.3 * r.ass.comprimento) ? { tipo: "aresta", indice: melhor } : null;
  }
  if (r.tipo === "vertice") {
    t.vertices.forEach((v, i) => {
      const d = d3(v, r.p);
      if (d < dm) { dm = d; melhor = i; }
    });
    return melhor >= 0 && dm < 1e-3 ? { tipo: "vertice", indice: melhor } : null;
  }
  return null;
}

function refDeEntidade(e: Entidade): Referencia | null {
  const t = viewport.topologia;
  if (!t) return null;
  if (e.tipo === "face") return { tipo: "face", ass: t.faces[e.indice] };
  if (e.tipo === "aresta") return { tipo: "aresta", ass: t.arestas[e.indice] };
  return { tipo: "vertice", p: t.vertices[e.indice] };
}

const mesmaRef = (a: Referencia, b: Referencia) => JSON.stringify(a) === JSON.stringify(b);

/** Refs que o comando ativo usa (para pintar no modelo). */
function refsDoComando(): Referencia[] {
  if (!comando) return [];
  const esq = esquemaComando(comando);
  const out: Referencia[] = [];
  for (const cx of esq.caixas) {
    if (cx.vis && !cx.vis(comando.f)) continue;
    for (const c of cx.campos) {
      if (c.t !== "refs" || (c.vis && !c.vis(comando.f))) continue;
      const v = ler(comando.f, c.cam);
      if (Array.isArray(v)) out.push(...(v as Referencia[]));
      else if (v) out.push(v as Referencia);
    }
  }
  return out;
}

function refsDestacadas(): Referencia[] {
  if (avaliacao?.tipo === "propSecao") return avaliacao.ref ? [avaliacao.ref] : [];
  return comando ? refsDoComando() : avaliacao?.tipo === "medir" ? avaliacao.refs : selPeca;
}

function atualizarDestaques(realce: Referencia | Referencia[] | null = null) {
  const refs = refsDestacadas();
  const ents = refs.map(entidadeDeRef).filter((e): e is Entidade => !!e);
  const real = Array.isArray(realce) ? realce.map(entidadeDeRef).filter((e): e is Entidade => !!e) : realce ? entidadeDeRef(realce) : null;
  viewport.destacarEntidades(ents, real, facesDosSelecionados(), facesDaPrevia());
  viewport.destacarComponentes(new Set(comando ? [comando.f.id] : selArvore().map((s) => s.id)), new Set(avisosPorFeature.keys()));
  // planos de referência usados pelo comando aparecem destacados
  const planoUsado = refs.find((r): r is Extract<Referencia, { tipo: "plano" }> => r.tipo === "plano");
  const principal = planoUsado && ["XY", "XZ", "YZ"].includes(planoUsado.id) ? (planoUsado.id as Plano) : null;
  viewport.destacarReferencia(principal ?? (selecao?.tipo === "ref" ? selecao.id : null));
  mostrarReferenciasExtras(planoUsado && !principal ? planoUsado.id : undefined);
}

/** Faces dos recursos selecionados na árvore (fora de comandos): mostram onde eles estão. */
/** Faces criadas pelo recurso em edição (prévia em âmbar, antes do OK). */
function facesDaPrevia(): Entidade[] {
  if (!previaAtiva()) return [];
  return (facesPorRecurso[comando!.f.id] ?? []).map((indice) => ({ tipo: "face" as const, indice }));
}

function facesDosSelecionados(): Entidade[] {
  if (comando || editor) return [];
  const ids = new Set(selArvore().filter((s) => s.tipo === "feature").map((s) => s.id));
  // esboço selecionado: destaca o recurso que o consome
  for (const f of doc.features) if (esbocosAbsorvidos(f).some((e) => ids.has(e))) ids.add(f.id);
  return [...ids].flatMap((id) => (facesPorRecurso[id] ?? []).map((indice) => ({ tipo: "face" as const, indice })));
}

function mostrarReferenciasExtras(destaque?: string) {
  const sel = destaque ?? idSelecionado();
  const tipo = new Map(referenciasKernel.map((r) => [r.id, r.tipo]));
  viewport.mostrarReferenciasExtras(
    referenciasKernel,
    (id) => !prefs.refsOcultas.includes(id) && !tipoOculto(tipo.get(id) === "eixo" ? "eixos" : "planos"),
    sel ?? null,
  );
}

// ---------- multicorpo: pasta Corpos sólidos, exibição e menu do corpo ----------

/** Nome do corpo na árvore: o recurso mais recente que mexeu nele (como nos CADs profissionais). */
function nomeCorpo(i: number): string {
  const c = corpos[i];
  const daEstrutura = c?.malha && nomeDoCorpo(estruturasCalculadas[c.malha.id], c.malha.copia);
  if (daEstrutura) return daEstrutura;
  const f = c?.recurso ? doc.features.find((x) => x.id === c.recurso) : undefined;
  const base = f?.nome ?? `Corpo${i + 1}`;
  const iguais = corpos.filter((x) => x.recurso === c?.recurso);
  return iguais.length > 1 ? `${base}[${iguais.indexOf(c) + 1}]` : base;
}

/** Chave estável do corpo entre regenerações (exibição oculta/transparente). */
function chaveCorpo(i: number): string {
  const c = corpos[i];
  if (c.malha) return `m:${c.malha.id}:${c.malha.copia}`;
  return `s:${c.recurso ?? ""}:${corpos.filter((x, k) => k < i && !x.malha && x.recurso === c.recurso).length}`;
}

function refDoCorpo(i: number): Referencia {
  const c = corpos[i];
  return c.malha
    ? { tipo: "corpo", centro: c.centro, volume: c.volume, malha: c.malha.id, copia: c.malha.copia }
    : { tipo: "corpo", centro: c.centro, volume: c.volume };
}

/** Corpo (índice em `corpos`) mais parecido com a referência. */
function indiceDoCorpo(r: Extract<Referencia, { tipo: "corpo" }>): number {
  if (r.malha) return corpos.findIndex((c) => c.malha?.id === r.malha && c.malha?.copia === (r.copia ?? 0));
  let melhor = -1, nota = Infinity;
  corpos.forEach((c, i) => {
    if (c.malha) return;
    const n = Math.hypot(c.centro[0] - r.centro[0], c.centro[1] - r.centro[1], c.centro[2] - r.centro[2]) + Math.abs(c.volume - r.volume) / Math.max(1, Math.cbrt(Math.abs(r.volume)) ** 2);
    if (n < nota) { nota = n; melhor = i; }
  });
  return melhor;
}

/** Corpo sob um triângulo da malha exibida. */
function corpoDoTriangulo(tri: number): number {
  const idx = tri * 3;
  const faces = ultimaMalha?.faces;
  return corpos.findIndex((c) => {
    if (c.malha) return idx >= c.malha.ini && idx < c.malha.ini + c.malha.qtd;
    if (!faces) return false;
    return c.faces.some((fi) => idx >= faces[fi * 3] && idx < faces[fi * 3] + faces[fi * 3 + 1]);
  });
}

/** Trechos de triângulos e arestas de cada corpo oculto/transparente → viewport. */
function aplicarExibicaoCorpos() {
  const faces = ultimaMalha?.faces;
  const trechos: { ini: number; qtd: number; modo: 1 | 2 }[] = [];
  const facesOcultas = new Set<number>(), cobertos = corposCobertos();
  // com o painel de um componente aberto a peça fica translúcida: quase todos vão por dentro dela
  const verDentro = comando?.f.tipo === "componente";
  corpos.forEach((c, i) => {
    const k = chaveCorpo(i), por = cobertos.get(i);
    const modo = corposOcultos.has(k) || (por && !formasAVista.has(por)) ? 1 : verDentro || corposTransparentes.has(k) ? 2 : 0;
    if (!modo) return;
    if (c.malha) trechos.push({ ini: c.malha.ini, qtd: c.malha.qtd, modo });
    else if (faces) for (const fi of c.faces) {
      trechos.push({ ini: faces[fi * 3], qtd: faces[fi * 3 + 1], modo });
      if (modo === 1) facesOcultas.add(fi);
    }
  });
  // aresta oculta: só quando todas as faces dela estão ocultas
  const arestas: number[] = [];
  const topo = viewport.topologia;
  if (facesOcultas.size && topo?.arestasDaFace) {
    const visivel = new Set<number>();
    topo.arestasDaFace.forEach((es, fi) => { if (!facesOcultas.has(fi)) for (const e of es) visivel.add(e); });
    for (const fi of facesOcultas) for (const e of topo.arestasDaFace[fi] ?? []) if (!visivel.has(e)) arestas.push(e);
  }
  viewport.exibirCorpos(trechos, arestas, arestasSuaves());
}

/**
 * Arestas entre faces planas quase tangentes (até 20°): num sólido que veio de STL cada triângulo
 * vira uma face, e desenhar todas as arestas deixava as partes curvas listradas de preto.
 * Calculado uma vez por topologia.
 */
let suavesCache: { topo: unknown; lista: number[] } | null = null;
function arestasSuaves(): number[] {
  const topo = viewport.topologia;
  if (!topo?.arestasDaFace) return [];
  if (suavesCache?.topo === topo) return suavesCache.lista;
  const facesDa = new Map<number, number[]>();
  topo.arestasDaFace.forEach((es, fi) => { for (const e of es) { const l = facesDa.get(e); if (l) l.push(fi); else facesDa.set(e, [fi]); } });
  const cos20 = Math.cos((20 * Math.PI) / 180);
  const lista: number[] = [];
  for (const [e, fs] of facesDa) {
    if (fs.length !== 2) continue;
    const a = topo.faces[fs[0]], b = topo.faces[fs[1]];
    if (a?.geom !== "plano" || b?.geom !== "plano" || !a.normal || !b.normal) continue;
    if (a.normal[0] * b.normal[0] + a.normal[1] * b.normal[1] + a.normal[2] * b.normal[2] >= cos20) lista.push(e);
  }
  suavesCache = { topo, lista };
  return lista;
}

function alternarCorpo(conj: Set<string>, i: number) {
  // escondido só porque a estrutura está no lugar dele: Mostrar traz a forma externa de volta
  const por = conj === corposOcultos && !corposOcultos.has(chaveCorpo(i)) && cobertaPor(i);
  if (por) return mostrarForma(por, true);
  const k = chaveCorpo(i);
  if (conj.has(k)) conj.delete(k);
  else conj.add(k);
  aplicarExibicaoCorpos();
  renderizarArvore();
}

/** Isolar: só o corpo fica visível (de novo: mostra todos). */
function isolarCorpo(i: number) {
  const outros = corpos.map((_, k) => chaveCorpo(k)).filter((_, k) => k !== i);
  const isolado = outros.length > 0 && outros.every((k) => corposOcultos.has(k)) && !corposOcultos.has(chaveCorpo(i));
  corposOcultos.clear();
  if (!isolado) for (const k of outros) corposOcultos.add(k);
  aplicarExibicaoCorpos();
  renderizarArvore();
  avisar(isolado ? "Todos os corpos visíveis." : `${nomeCorpo(i)} isolado (toque Isolar de novo para ver todos).`);
}

/** Recurso de corpo já preenchido com o corpo do menu. */
function recursoComCorpo(id: string, i: number, mod: Partial<Record<string, unknown>> = {}) {
  corpoSel = i;
  criarRecurso(id);
  if (comando && "corpos" in comando.f) {
    Object.assign(comando.f, { corpos: [refDoCorpo(i)], ...mod });
    if (comando.f.tipo === "combinar") comando.f.principal = comando.f.corpos[0];
    renderizarComando();
    regenerar();
  }
}

/** Explorador do cofre para escolher a peça (.wjcad) a inserir. */
async function escolherPecaDoCofre(): Promise<{ id: string; nome: string } | null> {
  const a = await escolherDoCofre("cad", "Inserir peça do cofre", ["wjcad", "jlscad"], "Peças (WJCAD): .wjcad");
  return a ? { id: a.id, nome: a.nome } : null;
}

/** Lê a peça do cofre (árvore até a barra de retrocesso dela) para a Peça inserida. */
async function lerPecaParaInserir(id: string): Promise<{ features: Feature[]; versao: number; nome: string } | null> {
  const r = await lerDoCofre(id);
  if (!r) {
    avisar("Não foi possível ler a peça no cofre.");
    return null;
  }
  const d = validarDocumento(JSON.parse(r.texto));
  const fs = d.retrocesso !== undefined ? d.features.slice(0, d.retrocesso) : d.features;
  return { features: fs, versao: r.versao, nome: r.arquivo.nome };
}

/** Inserir peça: escolhe a peça no cofre e abre o comando (espelhar, posição, mesclar). */
async function iniciarInserirPeca() {
  const esc = await escolherPecaDoCofre();
  if (!esc) return;
  const lida = await lerPecaParaInserir(esc.id);
  if (!lida) return;
  const f = novaFeature("inserirPeca", nomeNovo("inserirPeca")) as Extract<Feature, { tipo: "inserirPeca" }>;
  f.arquivo = esc.id;
  f.nomeArquivo = lida.nome;
  f.versao = lida.versao;
  f.features = lida.features;
  f.nome = lida.nome.replace(/\.[^.]+$/, "");
  inserirFeature(f);
  abrirComando(f, true);
}

/** Nova peça só com este corpo (peça derivada: mesma árvore + Manter corpo), em outra aba. */
async function corpoEmNovaPeca(i: number) {
  const copia = validarDocumento(JSON.parse(JSON.stringify(doc)));
  const manter = novaFeature("excluirCorpo", 1) as Extract<Feature, { tipo: "excluirCorpo" }>;
  manter.nome = "ManterCorpo1";
  manter.manter = true;
  manter.corpos = [refDoCorpo(i)];
  copia.features.push(manter);
  delete copia.retrocesso;
  copia.nome = `${doc.nome} - ${nomeCorpo(i)}`;
  await deixar("nova-peca", copia);
  window.open(new URL(`${import.meta.env.BASE_URL}cad/#nova-peca`, location.href).href, "_blank");
}

/** Menu do corpo (botão direito; no tablet, toque longo do dedo ou da caneta): ícones no topo + lista. */
function menuDoCorpo(i: number, x: number, y: number) {
  fecharPopover();
  esconderBarraContexto();
  const k = chaveCorpo(i);
  const oculto = corposOcultos.has(k) || !!cobertaPor(i), transp = corposTransparentes.has(k), daEstrutura = !!estruturaDoCorpo(i);
  const f = corpos[i].recurso ? doc.features.find((z) => z.id === corpos[i].recurso) : undefined;
  const p = document.createElement("div");
  p.className = "popover menu-corpo";
  p.dataset.ancora = "corpo";
  const icones: [NomeIcone, string, () => void][] = [
    [oculto ? "olho" : "olhoFechado", oculto ? "Mostrar" : "Ocultar", () => alternarCorpo(corposOcultos, i)],
    ["isolar", "Isolar", () => isolarCorpo(i)],
    ["transparencia", transp ? "Opaco" : "Transparência", () => alternarCorpo(corposTransparentes, i)],
    ["enquadrar", "Enquadrar", () => { viewport.enquadrar(); }],
  ];
  const lista: [NomeIcone, string, () => void][] = daEstrutura ? [["aparencia", "Aparência…", () => abrirAparencia({ corpo: i })]] : [
    ["moverCorpo", "Mover/Copiar corpo…", () => recursoComCorpo("mover-corpo", i)],
    ["combinar", "Combinar…", () => recursoComCorpo("combinar", i)],
    ["excluirCorpo", "Excluir corpo…", () => recursoComCorpo("excluir-corpo", i)],
    ["excluirCorpo", "Manter só este corpo…", () => recursoComCorpo("excluir-corpo", i, { manter: true })],
    ["nova", "Inserir em nova peça", () => void corpoEmNovaPeca(i)],
    ["aparencia", "Aparência…", () => abrirAparencia({ corpo: i })],
  ];
  p.innerHTML = `<div class="menu-corpo-icones"></div><div class="menu-corpo-sec">Corpo · ${escapar(nomeCorpo(i))}</div>`;
  const barra = p.querySelector(".menu-corpo-icones")!;
  for (const [ic, rot, acao] of icones) {
    const b = document.createElement("button");
    b.innerHTML = ICONES[ic];
    b.title = rot;
    b.setAttribute("aria-label", rot);
    b.onclick = () => { fecharPopover(); acao(); };
    barra.appendChild(b);
  }
  const item = (ic: NomeIcone, rot: string, acao: () => void) => {
    const b = document.createElement("button");
    b.innerHTML = `${ICONES[ic]}<span>${rot}</span>`;
    b.onclick = () => { fecharPopover(); acao(); };
    p.appendChild(b);
  };
  for (const [ic, rot, acao] of lista) item(ic, rot, acao);
  if (f) {
    const sec = document.createElement("div");
    sec.className = "menu-corpo-sec";
    sec.textContent = `Recurso · ${f.nome}`;
    p.appendChild(sec);
    item(iconeFeature(f), "Editar recurso", () => abrirComando(f, false));
    item("arvore", "Mostrar na árvore", () => { definirSel({ tipo: "feature", id: f.id }); renderizarTudo(); });
  }
  document.body.appendChild(p);
  p.style.top = `${Math.max(8, Math.min(y, window.innerHeight - p.offsetHeight - 8))}px`;
  p.style.left = `${Math.max(8, Math.min(x, window.innerWidth - p.offsetWidth - 8))}px`;
  popoverAberto = p;
}

/** Toque longo (dedo ou caneta) num item: o mesmo que o botão direito. */
function aoToqueLongo(el: HTMLElement, acao: (x: number, y: number) => void) {
  let t = 0, x0 = 0, y0 = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    x0 = e.clientX; y0 = e.clientY;
    clearTimeout(t);
    t = window.setTimeout(() => { t = 0; acao(x0, y0); }, prefs.toqueLongoMs || 600);
  });
  const cancelar = () => { clearTimeout(t); t = 0; };
  el.addEventListener("pointerup", cancelar);
  el.addEventListener("pointercancel", cancelar);
  el.addEventListener("pointermove", (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancelar(); });
}

/** Pasta "Corpos sólidos (N)" no alto da árvore. */
function pastaCorpos(lista: HTMLElement) {
  if (!corpos.length) return;
  const li = document.createElement("li");
  li.className = "item ref pasta-corpos";
  li.innerHTML = `<span class="item-seta">${pastaCorposAberta ? "▾" : "▸"}</span><span class="item-ic">${ICONES.corpos}</span><span class="item-texto"><strong></strong></span>`;
  li.querySelector("strong")!.textContent = `${corpos.some((_, i) => estruturaDoCorpo(i)) ? "Corpos" : "Corpos sólidos"} (${corpos.length})`;
  li.onclick = () => { pastaCorposAberta = !pastaCorposAberta; renderizarArvore(); };
  lista.appendChild(li);
  if (!pastaCorposAberta) return;
  const cobertos = corposCobertos();
  corpos.forEach((c, i) => {
    const coberto = cobertos.has(i) && !formasAVista.has(cobertos.get(i)!);
    const it = document.createElement("li");
    it.className = "item filho corpo";
    it.style.setProperty("--nivel", "1");
    const k = chaveCorpo(i);
    it.classList.toggle("oculta", corposOcultos.has(k) || coberto);
    it.classList.toggle("ativo", corpoSel === i);
    it.innerHTML = `<span class="item-seta vazia"></span><span class="item-ic">${estruturaDoCorpo(i) ? ICONES.estrutura : c.malha ? ICONES.abrir : ICONES.peca}</span><span class="item-texto"><strong></strong><small></small></span>`;
    it.querySelector("strong")!.textContent = nomeCorpo(i);
    it.querySelector("small")!.textContent = `${estruturaDoCorpo(i) ? "Peça da estrutura" : c.malha ? "Corpo de malha" : "Corpo sólido"}${corposOcultos.has(k) ? " · oculto" : coberto ? " · atrás da estrutura" : corposTransparentes.has(k) ? " · transparente" : ""}`;
    it.onclick = (ev) => {
      ev.stopPropagation();
      if (comando?.campo?.aceita.includes("corpo")) return adicionarAoCampo(refDoCorpo(i));
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de selecionar outro item.");
      corpoSel = corpoSel === i ? null : i;
      definirSel(null);
      limparSelPeca();
      viewport.destacarEntidades(corpoSel === null ? [] : c.faces.map((indice) => ({ tipo: "face" as const, indice })), null, [], []);
      renderizarArvore();
    };
    it.ondblclick = (ev) => {
      ev.stopPropagation();
      if (editor || comando) return;
      // cotas de todos os recursos que fizeram o corpo (os que têm faces nele)
      const fs = new Set(c.faces);
      const recursos = ativas().filter((x) => facesPorRecurso[x.id]?.some((k) => fs.has(k)));
      if (!recursos.length) return avisar(`${nomeCorpo(i)}: sem cotas para mostrar.`);
      mostrarCotasDosRecursos(recursos, nomeCorpo(i));
    };
    it.oncontextmenu = (ev) => {
      ev.preventDefault();
      if (!editor && !comando) menuDoCorpo(i, ev.clientX, ev.clientY);
    };
    aoToqueLongo(it, (x, y) => { if (!editor && !comando) menuDoCorpo(i, x, y); });
    lista.appendChild(it);
  });
}

// ---------- toques no modelo ----------

function filtroEntidades(aceita: TipoSel[]): Set<TipoEntidade> {
  const s = new Set<TipoEntidade>();
  if (aceita.includes("face") || aceita.includes("plano")) s.add("face");
  if (aceita.includes("aresta") || aceita.includes("eixo")) s.add("aresta");
  if (aceita.includes("vertice")) s.add("vertice");
  return s;
}

const TODAS: Set<TipoEntidade> = new Set(["face", "aresta", "vertice"]);

// ---------- filtro de seleção ----------

const TIPOS_FILTRO: [TipoFiltro, string, NomeIcone, string][] = [
  ["face", "Faces", "face", "X"], ["aresta", "Arestas", "aresta", "E"], ["vertice", "Vértices", "vertice", "V"],
  ["plano", "Planos", "plano", ""], ["eixo", "Eixos", "eixoRef", ""], ["curva", "Curvas 3D", "helice", ""],
];
const filtroLigado = () => !!prefs.filtroSelecao?.length;
/** Tira do conjunto pedido os tipos que o filtro de seleção bloqueia. */
function filtrar(s: Set<TipoEntidade>): Set<TipoEntidade> {
  if (!filtroLigado()) return s;
  return new Set([...s].filter((t) => prefs.filtroSelecao!.includes(t)));
}
/** Ponto de referência entra onde um vértice é aceito (campos e filtro de seleção). */
const tipoSelDe = (tipo: "plano" | "eixo" | "curva" | "ponto"): TipoSel => (tipo === "ponto" ? "vertice" : tipo);
const refPermitida = (tipo: "plano" | "eixo" | "curva" | "ponto") => !filtroLigado() || (prefs.filtroSelecao as string[]).includes(tipo === "ponto" ? "vertice" : tipo);

function alternarFiltro(t: TipoFiltro | "limpar") {
  if (t === "limpar") prefs.filtroSelecao = [];
  else {
    const l = new Set(prefs.filtroSelecao ?? []);
    if (l.has(t)) l.delete(t);
    else l.add(t);
    prefs.filtroSelecao = [...l];
  }
  salvarPrefs();
  renderizarBarraVistas();
  atualizarStatus();
  const lig = prefs.filtroSelecao!;
  avisar(lig.length ? `Filtro de seleção: só ${lig.map((x) => TIPOS_FILTRO.find((y) => y[0] === x)![1].toLowerCase()).join(", ")}` : "Filtro de seleção desligado: tudo pode ser selecionado.");
}

function abrirFiltroSelecao(b: HTMLElement) {
  abrirPopover(b, [
    ...TIPOS_FILTRO.map(([t, r, ic, k]) => ({
      rotulo: `${r}${k ? `  ·  ${k}` : ""}`,
      icone: ic,
      marcado: !!prefs.filtroSelecao?.includes(t),
      acao: () => alternarFiltro(t),
    })),
    { rotulo: "Limpar filtros", icone: "fechar" as NomeIcone, acao: () => alternarFiltro("limpar") },
  ]);
}

/** Componente de aeromodelo que se vê sob o ponteiro (regra em `picarComponente`); com o filtro de seleção ligado, nenhum. */
function componenteSob(e: MouseEvent): FeatureComponente | undefined {
  if (filtroLigado()) return undefined;
  // com um comando aberto não há aresta a disputar o toque
  const id = viewport.picarComponente(e.clientX, e.clientY, comando ? 0 : "pointerType" in e && e.pointerType === "touch" ? 22 : 9)?.id;
  return id === undefined ? undefined : doc.features.find((f): f is FeatureComponente => f.id === id && f.tipo === "componente");
}

/** Componente tocado, na vista ou na árvore: o motivo do contorno âmbar. */
function dizerAvisos(f: Feature) {
  const m = avisosPorFeature.get(f.id);
  if (f.tipo === "componente" && m) avisar(m, 6000);
}

function instalarToqueCurto() {
  viewport.aoToqueDuplo = (e) => {
    // duplo clique numa face: mostra as cotas do recurso que a criou, para editar no modelo
    if (editor || comando || aguardando) return;
    const comp = componenteSob(e);
    if (comp) {
      esconderBarraContexto();
      limparSelPeca();
      return abrirComando(comp, false);
    }
    const ent = viewport.picarEntidade(e.clientX, e.clientY, new Set<TipoEntidade>(["face"]), e.pointerType === "touch" ? 22 : 9);
    const f = ent?.tipo === "face" ? recursoDaFace(ent.indice) : null;
    if (!f) {
      fecharCotasNoModelo();
      const tri = viewport.picarTriangulo(e.clientX, e.clientY), est = tri === null ? undefined : estruturaDoCorpo(corpoDoTriangulo(tri));
      if (est) return abrirComando(est, false);
      viewport.enquadrar();
      return;
    }
    esconderBarraContexto();
    limparSelPeca();
    definirSel({ tipo: "feature", id: f.id });
    renderizarTudo();
    // engrenagem: os valores ficam no painel do recurso (não há esboço com cotas)
    // asa e fuselagem: idem, também quando os esboços que as formam têm cotas
    if (f.tipo === "asa" || f.tipo === "fuselagem" || f.tipo === "carenagem") return abrirComando(f, false);
    if (!mostrarCotasNoModelo(f, false, f.tipo === "engrenagem") && f.tipo === "engrenagem") abrirComando(f, false);
  };
  viewport.aoToqueCurto = (e) => {
    marcar("toque");
    const tol = e.pointerType === "touch" ? 22 : 9;
    esconderBarraContexto();
    if (!comando) fecharCotasNoModelo();
    const refBruta = viewport.picarReferencia(e.clientX, e.clientY, tol);
    // escolher plano/face para um esboço não passa pelo filtro; o resto, sim
    const refViewport = refBruta && (aguardando || refPermitida(refBruta.tipo)) ? refBruta : null;
    // prioridade sobre a peça: borda de qualquer plano, ou a área de um plano/eixo criado pelo
    // usuário que esteja na frente (os planos principais atravessam a peça: só pela borda)
    const refPrioritaria = refViewport && (refViewport.borda || !["XY", "XZ", "YZ"].includes(refViewport.id)) ? refViewport : null;
    if (aguardando) {
      if (refPrioritaria?.tipo === "plano") return void suporteEscolhido(suporteDoPlano(refPrioritaria.id), null);
      // face de outro componente na frente da peça (edição em contexto): plano do esboço "->"
      const faceCtx = contexto ? viewport.picarFaceContexto(e.clientX, e.clientY) : null;
      if (faceCtx) {
        if (aguardando.para === "furo") return avisar("O furo vai numa face da própria peça.");
        const r = faceCtx.indice !== undefined ? refDoContexto({ tipo: "face", indice: faceCtx.indice }) : null;
        if (r?.tipo === "face") return void suporteEscolhido(faceComoSuporte(faceCtx.origem, faceCtx.normal, r.ass, r.ctx), faceCtx.origem);
        if (faceCtx.indice !== undefined) return;
      }
      const face = viewport.picarFace(e.clientX, e.clientY);
      if (face) return void suporteEscolhido(faceComoSuporte(face.origem, face.normal, face.indice !== undefined ? viewport.topologia?.faces[face.indice] : undefined), face.origem);
      if (refViewport?.tipo === "plano") return void suporteEscolhido(suporteDoPlano(refViewport.id), null);
      return avisar("Toque uma face plana ou um plano.");
    }
    if (comando) {
      const c = comando.campo;
      if (comando.f.tipo === "componente") {
        const outro = componenteSob(e);
        return outro && outro.id !== comando.f.id ? avisar(`Conclua ${comando.f.nome} (✓) antes de escolher ${outro.nome}.`) : undefined;
      }
      if (!c) return avisar("Toque um campo de seleção (rosa) no painel para escolher geometria.");
      if (c.aceita.includes("corpo")) {
        const tri = viewport.picarTriangulo(e.clientX, e.clientY);
        const i = tri === null ? -1 : corpoDoTriangulo(tri);
        if (i >= 0) return adicionarAoCampo(refDoCorpo(i));
        if (c.aceita.length === 1) return avisar("Toque um corpo da peça (ou na pasta Corpos sólidos).");
      }
      const refAceita = refViewport && c.aceita.includes(tipoSelDe(refViewport.tipo)) ? refViewport : null;
      if (refAceita && refAceita === refPrioritaria) return adicionarAoCampo({ tipo: refAceita.tipo, id: refAceita.id });
      const filtroCampo = filtrar(filtroEntidades(c.aceita));
      // condição final / início "De": também face ou vértice de outro componente (contexto)
      if (contexto && CAMPOS_COM_CONTEXTO.test(c.cam)) {
        const entCtx = viewport.picarNoContexto(e.clientX, e.clientY, filtroCampo, tol);
        const entPeca = viewport.picarEntidade(e.clientX, e.clientY, filtroCampo, tol);
        // face do outro componente na frente da peça ganha; aresta/vértice: a peça primeiro
        if (entCtx && (entCtx.tipo === "face" || !entPeca)) {
          const r = refDoContexto(entCtx);
          if (!r) return;
          if (c.aceita.includes("plano") && (r.tipo !== "face" || r.ass.geom !== "plano")) return avisar("Escolha uma face plana.");
          adicionarAoCampo(r);
          return;
        }
      }
      const ent = viewport.picarEntidade(e.clientX, e.clientY, filtroCampo, tol);
      if (!ent) {
        // planos e eixos de referência clicados no viewport
        if (refViewport && c.aceita.includes(tipoSelDe(refViewport.tipo))) adicionarAoCampo({ tipo: refViewport.tipo, id: refViewport.id });
        return;
      }
      const r = refDeEntidade(ent)!;
      if (c.aceita.includes("plano") && !c.aceita.includes("face") && (r.tipo !== "face" || r.ass.geom !== "plano")) return avisar("Escolha uma face plana.");
      // Filete/Chanfro: a seleção rápida (opções a partir da aresta) usa a topologia de antes do toque
      const rapida = ent.tipo === "aresta" ? preparoSelecaoRapida(ent.indice) : null;
      adicionarAoCampo(r);
      if (rapida && comando?.campo?.cam === "itens" && ((comando.f as { itens?: Referencia[] }).itens ?? []).some((x) => mesmaRef(x, r))) {
        mostrarSelecaoRapida(rapida, e.clientX, e.clientY);
      }
      return;
    }
    if (avaliacao?.tipo === "propSecao") {
      const ent = viewport.picarEntidade(e.clientX, e.clientY, filtrar(TODAS), tol);
      const r = ent ? refDeEntidade(ent) : null;
      if (!r || r.tipo !== "face" || r.ass.geom !== "plano") return avisar("Toque numa face plana.");
      avaliacao.ref = r;
      atualizarDestaques();
      void mostrarPropSecao();
      return;
    }
    if (avaliacao?.tipo === "medir") {
      const ent = viewport.picarEntidade(e.clientX, e.clientY, filtrar(TODAS), tol);
      // corpo de malha (STL) não tem faces/arestas: o toque vira um ponto da superfície
      const naMalha = !ent ? viewport.picarPontoSuperficie(e.clientX, e.clientY, tol) : null;
      if (!ent && !naMalha) {
        avaliacao.refs = [];
      } else {
        const r: Referencia = ent ? refDeEntidade(ent)! : { tipo: "vertice", p: naMalha!.p };
        const i = avaliacao.refs.findIndex((x) => mesmaRef(x, r));
        if (i >= 0) avaliacao.refs.splice(i, 1);
        else {
          if (avaliacao.refs.length >= 2) avaliacao.refs = [];
          avaliacao.refs.push(r);
        }
      }
      atualizarDestaques();
      atualizarStatus();
      void atualizarMedida();
      return;
    }
    // modo peça: pré-seleção (Ctrl/Shift soma)
    const comp = componenteSob(e);
    if (comp) {
      const somar = e.ctrlKey || e.shiftKey || e.metaKey;
      if (!somar) limparSelPeca();
      selecionar({ tipo: "feature", id: comp.id }, somar);
      $("arvore").querySelector(".item.componente.ativo")?.scrollIntoView({ block: "nearest" });
      dizerAvisos(comp);
      return mostrarBarra(acoesDaFeature(comp), e.clientX, e.clientY);
    }
    const ent = refPrioritaria ? null : viewport.picarEntidade(e.clientX, e.clientY, filtrar(TODAS), tol);
    if (!ent && refViewport) {
      // plano/eixo de referência: seleciona como na árvore (Esboço, Normal a, Ocultar…)
      const somar = e.ctrlKey || e.shiftKey || e.metaKey;
      if (!somar) limparSelPeca();
      if (refViewport.id === "XY" || refViewport.id === "XZ" || refViewport.id === "YZ") {
        const id = refViewport.id;
        selecionar({ tipo: "ref", id }, somar);
        mostrarBarra(acoesDaReferencia(id), e.clientX, e.clientY);
      } else {
        const f = doc.features.find((x) => x.id === refViewport.id);
        if (!f) return;
        selecionar({ tipo: "feature", id: f.id }, somar);
        mostrarBarra(acoesDaFeature(f), e.clientX, e.clientY);
      }
      return;
    }
    if (!ent) {
      limparSelPeca();
      definirSel(null);
      renderizarTudo();
      return;
    }
    const r = refDeEntidade(ent)!;
    pontoTocado = ent.tipo === "face" ? viewport.picarFace(e.clientX, e.clientY)?.origem ?? null : null;
    const soma = e.ctrlKey || e.shiftKey || e.metaKey;
    const i = selPeca.findIndex((x) => mesmaRef(x, r));
    if (i >= 0) selPeca.splice(i, 1);
    else selPeca = soma ? [...selPeca, r] : [r];
    if (!soma) definirSel(null); // Ctrl/Shift: mantém o que foi escolhido na árvore
    renderizarArvore();
    atualizarStatus();
    atualizarDestaques();
    renderizarBarraVistas();
    if (selPeca.length) mostrarBarra(acoesDoModelo(), e.clientX, e.clientY);
  };
}
instalarToqueCurto();

// ---------- Filete/Chanfro: barra de seleção rápida de arestas ----------

const GEOM_FACE: Record<string, string> = { plano: "face plana", cilindro: "face cilíndrica", cone: "face cônica", esfera: "face esférica" };

/** Opções para a aresta tocada (índice da topologia atual), já como referências: a prévia muda a topologia logo depois. */
function preparoSelecaoRapida(aresta: number): { rotulo: string; refs: Referencia[] }[] | null {
  const c = comando;
  if (!c || (c.f.tipo !== "filete" && c.f.tipo !== "chanfro") || c.campo?.cam !== "itens" || !c.campo.aceita.includes("aresta")) return null;
  const topo = viewport.topologia;
  if (!ultimaMalha || !topo?.arestasDaFace) return null;
  const idx = doc.features.indexOf(c.f);
  const antes = (idx < 0 ? doc.features : doc.features.slice(0, idx)).filter((x) => !x.suprimida && x.tipo !== "esboco" && facesPorRecurso[x.id]?.length);
  const opcoes = opcoesSelecaoRapida({
    malha: ultimaMalha, topo, aresta,
    facesPorRecurso: antes.map((x) => [x.id, x.nome, facesPorRecurso[x.id]]),
    facesExcluidas: new Set(facesPorRecurso[c.f.id] ?? []),
    rotuloFace: (f) => GEOM_FACE[topo.faces[f]?.geom] ?? "face",
  });
  const out = opcoes.map((o) => ({ rotulo: o.rotulo, refs: o.arestas.map((a) => refDeEntidade({ tipo: "aresta", indice: a })).filter((r): r is Referencia => !!r) }));
  return out.length ? out : null;
}

/** Mesma aresta: pelo nome persistente (par de faces) quando os dois têm; senão pelo meio. */
function mesmaAresta(a: Referencia, b: Referencia) {
  if (a.tipo !== "aresta" || b.tipo !== "aresta") return mesmaRef(a, b);
  if (a.ass.nome && b.ass.nome) return a.ass.nome[0] === b.ass.nome[0] && a.ass.nome[1] === b.ass.nome[1];
  return Math.hypot(a.ass.meio[0] - b.ass.meio[0], a.ass.meio[1] - b.ass.meio[1], a.ass.meio[2] - b.ass.meio[2]) < 1e-6 && Math.abs(a.ass.comprimento - b.ass.comprimento) < 1e-6;
}

/**
 * Barra ao lado da aresta tocada: todas as arestas de cada face dela, as do recurso que a criou e todas
 * as côncavas / convexas do corpo, com a quantidade. Mouse/caneta sobre a opção = prévia das arestas
 * no modelo; tocar soma as arestas à caixa (a prévia do recurso se refaz) e a barra oferece Desfazer.
 * Nada é confirmado antes do ✓ do comando.
 */
function mostrarSelecaoRapida(opcoes: { rotulo: string; refs: Referencia[] }[], x: number, y: number) {
  const c = comando;
  if (!c || !("itens" in c.f)) return;
  const alvo = c.f;
  const atuais = () => (comando?.f === alvo ? (alvo as { itens: Referencia[] }).itens : []);
  mostrarBarra(opcoes.map((o) => {
    const novas = () => o.refs.filter((r) => !atuais().some((a) => mesmaAresta(a, r)));
    return {
      rotulo: `${o.rotulo} (${o.refs.length})`,
      icone: "aresta" as NomeIcone,
      aoPassar: () => atualizarDestaques(novas()),
      aoSair: () => atualizarDestaques(),
      acao: () => {
        if (comando?.f !== alvo) return;
        const antes = atuais().slice();
        const soma = novas();
        if (!soma.length) return avisar(`${o.rotulo}: as arestas já estão na lista.`);
        (alvo as { itens: Referencia[] }).itens = [...antes, ...soma];
        alterouComando();
        avisar(`${o.rotulo}: ${soma.length} ${soma.length === 1 ? "aresta somada" : "arestas somadas"} (prévia no modelo; ✓ confirma).`);
        mostrarBarra([{
          rotulo: `Desfazer: ${o.rotulo.charAt(0).toLowerCase()}${o.rotulo.slice(1)}`,
          icone: "desfazer",
          acao: () => {
            if (comando?.f !== alvo) return;
            (alvo as { itens: Referencia[] }).itens = antes;
            alterouComando();
            avisar(`${o.rotulo}: desfeito.`);
          },
        }], x, y);
      },
    };
  }), x, y);
}

/** Mudança feita fora do painel (seleção rápida): grava, redesenha o painel e refaz a prévia. */
function alterouComando() {
  salvarAutosave();
  renderizarComando();
  renderizarArvore();
  regenerarPrevia(0);
}

function adicionarAoCampo(r: Referencia) {
  if (!comando?.campo) return;
  if (r.tipo === "corpo" && corpos.some((c, i) => c.malha?.id === r.malha && estruturaDoCorpo(i))) return avisar(RECUSA_CORPO, 6000);
  const { cam, multiplo } = comando.campo;
  const f = comando.f as unknown as Record<string, unknown>;
  if (multiplo) {
    const lista = ((ler(f, cam) as Referencia[] | undefined) ?? []).slice();
    const i = lista.findIndex((x) => mesmaRef(x, r));
    if (i >= 0) lista.splice(i, 1);
    else lista.push(r);
    gravarCaminho(f, cam, lista);
  } else {
    gravarCaminho(f, cam, r);
    // seleção única: a vez passa para a próxima caixa vazia (nenhuma = nenhuma ativa)
    comando.campo = proximoCampo(camposDeSelecao(esquemaComando(comando), comando.f, comando.aba), comando.f, cam);
  }
  guardarPassoDoComando();
  renderizarComando();
  // sem espera: o cliente do kernel já deixa só a mais nova na fila quando os toques vêm seguidos
  regenerarPrevia(0);
}

/** Durante um comando: "Mostrar pré-visualização" desligado adia a reconstrução até o OK. */
function regenerarPrevia(atraso: number) {
  if (comando && (comando.f as { mostrarPrevia?: boolean }).mostrarPrevia === false) return;
  regenerar(atraso);
}

function gravarCaminho(obj: Record<string, unknown>, cam: string, v: unknown) {
  const partes = cam.split(".");
  const ult = partes.pop()!;
  let o = obj;
  for (const k of partes) o = (o[k] ??= {}) as Record<string, unknown>;
  o[ult] = v;
}

function limparSelPeca() {
  selPeca = [];
  atualizarDestaques();
}

// realce sob o cursor (mouse/caneta pairando)
let quadroRealce = 0;
viewport.canvas().addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch" || e.buttons || editor) return;
  if (quadroRealce) return;
  quadroRealce = requestAnimationFrame(() => {
    quadroRealce = 0;
    const filtro = filtrar(comando?.campo ? filtroEntidades(comando.campo.aceita) : comando ? new Set<TipoEntidade>() : TODAS);
    // componente à vista: o toque vai nele, e não na face de trás
    const ent = (!comando || comando.f.tipo === "componente") && componenteSob(e) ? null : viewport.picarEntidade(e.clientX, e.clientY, filtro, 9);
    viewport.destacarEntidades(refsDestacadas().map(entidadeDeRef).filter((x): x is Entidade => !!x), ent, facesDosSelecionados(), facesDaPrevia());
    const refB = !ent && (!comando || comando.campo?.aceita.some((a) => a === "plano" || a === "eixo" || a === "curva" || a === "vertice")) ? viewport.picarReferencia(e.clientX, e.clientY, 9) : null;
    const ref = refB && refPermitida(refB.tipo) ? refB : null;
    viewport.canvas().style.cursor = ent || ref ? "pointer" : "";
  });
});

// ---------- barra de contexto e menu do botão direito ----------

interface AcaoContexto {
  rotulo: string;
  icone: NomeIcone;
  acao: () => void;
  /** mouse/caneta sobre o botão: prévia no modelo (sair do botão desfaz a prévia) */
  aoPassar?: () => void;
  aoSair?: () => void;
}

function acoesDoModelo(): AcaoContexto[] {
  const out: AcaoContexto[] = [];
  const faces = selPeca.filter((r): r is Extract<Referencia, { tipo: "face" }> => r.tipo === "face");
  const arestas = selPeca.filter((r) => r.tipo === "aresta");
  if (faces.length === 1 && selPeca.length === 1 && faces[0].ass.geom === "plano" && faces[0].ass.normal) {
    const ass = faces[0].ass;
    out.push(
      { rotulo: "Esboço", icone: "esboco", acao: () => void suporteEscolhido(faceComoSuporte(ass.centro, ass.normal!, ass), null) },
      { rotulo: "Normal a", icone: "normalA", acao: () => viewport.olharPlano(referencial(faceComoSuporte(ass.centro, ass.normal!))) },
      { rotulo: "Furo", icone: "furo", acao: () => iniciarFuro() },
    );
  }
  if (arestas.length || faces.length) {
    out.push({ rotulo: "Filete", icone: "filete", acao: () => criarRecurso("filete") }, { rotulo: "Chanfro", icone: "chanfro", acao: () => criarRecurso("chanfro") });
  }
  if (faces.length) out.push({ rotulo: "Casca", icone: "casca", acao: () => criarRecurso("casca") });
  if (faces.length === 1 && selPeca.length === 1) {
    const fi = indiceDaFace(faces[0].ass);
    if (fi >= 0) out.push({ rotulo: "Aparência", icone: "aparencia", acao: () => abrirAparencia({ face: fi }) });
  }
  out.push({
    rotulo: "Medir", icone: "medir", acao: () => {
      const refs = selPeca.slice(0, 2);
      comandoAvaliar("medir");
      if (avaliacao?.tipo === "medir") {
        avaliacao.refs = refs;
        atualizarDestaques();
        void atualizarMedida();
      }
    },
  });
  return out;
}

function acoesDaFeature(f: Feature): AcaoContexto[] {
  const out: AcaoContexto[] = [];
  if (f.tipo === "esboco") out.push({ rotulo: "Editar esboço", icone: "esboco", acao: () => void editarEsboco(f) });
  else out.push({ rotulo: "Editar recurso", icone: iconeFeature(f), acao: () => abrirComando(f, false) });
  for (const id of esbocosAbsorvidos(f)) {
    const e = doc.features.find((x): x is FeatureEsboco => x.id === id && x.tipo === "esboco");
    if (e) out.push({ rotulo: `Editar ${e.nome}`, icone: "esboco", acao: () => void editarEsboco(e) });
  }
  const gerar = f.tipo === "estrutura" && !f.suprimida && geracao?.id !== f.id && ativas().includes(f) ? acaoDeGerar(estruturasCalculadas[f.id]) : null;
  if (gerar) out.push({ rotulo: gerar, icone: "estrutura", acao: () => void gerarEstrutura(f.id) });
  if (f.tipo === "planoRef") out.push({ rotulo: "Esboço", icone: "esboco", acao: () => void suporteEscolhido({ tipo: "planoRef", id: f.id }, null) });
  if (REPETIVEIS.includes(f.tipo)) {
    // atalhos: o recurso (e os outros selecionados com Ctrl/Shift) já entram na lista
    out.push(
      { rotulo: "Espelhar", icone: "espelhar", acao: () => criarRecurso("espelhar") },
      { rotulo: "Padrão linear", icone: "padraoLinear", acao: () => criarRecurso("padrao-linear") },
      { rotulo: "Padrão circular", icone: "padraoCircular", acao: () => criarRecurso("padrao-circular") },
    );
  }
  if (f.tipo === "planoRef" || f.tipo === "eixoRef") {
    const oculto = prefs.refsOcultas.includes(f.id);
    out.push({
      rotulo: oculto ? "Mostrar" : "Ocultar", icone: oculto ? "olho" : "olhoFechado", acao: () => {
        prefs.refsOcultas = oculto ? prefs.refsOcultas.filter((x) => x !== f.id) : [...prefs.refsOcultas, f.id];
        salvarPrefs();
        mostrarReferenciasExtras();
      },
    });
  }
  out.push(
    { rotulo: f.suprimida ? "Reativar" : "Suprimir", icone: "olhoFechado", acao: () => { f.suprimida = !f.suprimida; alterou(true); renderizarTudo(); } },
    { rotulo: "Retroceder aqui", icone: "retrocesso", acao: () => { doc.retrocesso = doc.features.indexOf(f); alterou(true); renderizarTudo(); } },
    { rotulo: "Excluir", icone: "olhoFechado", acao: () => excluirFeature(f) },
  );
  return out;
}

function acoesDaReferencia(id: IdReferencia): AcaoContexto[] {
  const vis = prefs.refsVisiveis[id];
  const out: AcaoContexto[] = [];
  if (id !== "origem") {
    out.push(
      { rotulo: "Esboço", icone: "esboco", acao: () => void suporteEscolhido({ tipo: "plano", plano: id, deslocamento: 0 }, null) },
      { rotulo: "Normal a", icone: "normalA", acao: () => viewport.vistaNormalA(id) },
      { rotulo: "Plano", icone: "plano", acao: () => criarRecurso("plano") },
    );
  }
  out.push({ rotulo: vis ? "Ocultar" : "Mostrar", icone: vis ? "olhoFechado" : "olho", acao: () => alternarReferencia(id) });
  return out;
}

function mostrarBarra(acoes: AcaoContexto[], x: number, y: number) {
  const barra = $("barra-contexto");
  barra.innerHTML = "";
  for (const a of acoes) {
    const b = document.createElement("button");
    b.innerHTML = `${ICONES[a.icone]}<span>${a.rotulo}</span>`;
    b.title = a.rotulo;
    b.onclick = () => {
      esconderBarraContexto();
      a.aoSair?.();
      a.acao();
    };
    if (a.aoPassar) {
      b.onpointerenter = (e) => {
        if (e.pointerType !== "touch") a.aoPassar!();
      };
      b.onpointerleave = () => a.aoSair?.();
    }
    barra.appendChild(b);
  }
  const wrap = $("viewport").getBoundingClientRect();
  barra.hidden = false;
  const w = barra.offsetWidth, h = barra.offsetHeight;
  barra.style.left = `${Math.max(6, Math.min(x - wrap.left + 12, wrap.width - w - 6))}px`;
  barra.style.top = `${Math.max(56, Math.min(y - wrap.top - h - 12, wrap.height - h - 6))}px`;
}

function esconderBarraContexto() {
  $("barra-contexto").hidden = true;
}

viewport.aoMenuContexto = (e) => {
  if (editor) return;
  const outros = viewport.entidadesSobCursor(e.clientX, e.clientY, 9).filter((x) => !filtroLigado() || prefs.filtroSelecao!.includes(x.tipo));
  const itemOutro = outros.length > 1
    ? [{ rotulo: "Selecionar outro…", icone: "selecionar" as NomeIcone, acao: () => selecionarOutro(outros, e.clientX, e.clientY) }]
    : [];
  if (comando) {
    mostrarBarra([
      { rotulo: "OK", icone: "concluir", acao: confirmarComando },
      { rotulo: "Cancelar", icone: "fechar", acao: cancelarComando },
      ...itemOutro,
      { rotulo: "Enquadrar", icone: "enquadrar", acao: () => viewport.enquadrar() },
    ], e.clientX, e.clientY);
    return;
  }
  const comp = componenteSob(e);
  if (comp) {
    limparSelPeca();
    selecionar({ tipo: "feature", id: comp.id });
    return mostrarBarra(acoesDaFeature(comp), e.clientX, e.clientY);
  }
  const ent = viewport.picarEntidade(e.clientX, e.clientY, filtrar(TODAS), 9);
  if (ent) {
    const r = refDeEntidade(ent)!;
    if (!selPeca.some((x) => mesmaRef(x, r))) selPeca = [r];
    atualizarDestaques();
  }
  mostrarBarra([
    ...(selPeca.length ? acoesDoModelo() : []),
    ...itemOutro,
    recursoComCotas === TODAS_AS_COTAS
      ? { rotulo: "Esconder cotas", icone: "cota", acao: () => fecharCotasNoModelo() }
      : { rotulo: "Todas as cotas", icone: "cota", acao: () => mostrarTodasAsCotas() },
    { rotulo: "Enquadrar", icone: "enquadrar", acao: () => viewport.enquadrar() },
    { rotulo: "Orientação…", icone: "vistas", acao: () => abrirSeletorVistas($("barra-vistas")) },
    { rotulo: "Medir", icone: "medir", acao: () => comandoAvaliar("medir") },
    { rotulo: "Desfazer", icone: "desfazer", acao: () => desfazer() },
  ], e.clientX, e.clientY);
};

/** Lista as entidades sob o cursor (inclusive escondidas); passar o dedo/mouse realça cada uma. */
function selecionarOutro(lista: ReturnType<Viewport["entidadesSobCursor"]>, x: number, y: number) {
  const nomeGeom: Record<string, string> = { plano: "plana", cilindro: "cilíndrica", cone: "cônica", esfera: "esférica", toro: "toroidal", linha: "reta", circulo: "circular" };
  const cont = { face: 0, aresta: 0, vertice: 0 };
  const itens = lista.map((ent) => {
    const r = refDeEntidade(ent)!;
    const n = ++cont[ent.tipo];
    const geom = "ass" in r ? nomeGeom[(r.ass as { geom?: string }).geom ?? ""] : undefined;
    const tipo = ent.tipo === "face" ? "Face" : ent.tipo === "aresta" ? "Aresta" : "Vértice";
    return {
      rotulo: `${tipo} ${n}${geom ? ` (${geom})` : ""}${n === 1 && ent.tipo === "face" ? " · frente" : ""}`,
      icone: (ent.tipo === "face" ? "face" : ent.tipo === "aresta" ? "aresta" : "vertice") as NomeIcone,
      aoPassar: () => atualizarDestaques(r),
      acao: () => {
        if (comando?.campo) {
          const c = comando.campo;
          if (!c.aceita.includes(ent.tipo)) return avisar("Esse tipo de entidade não serve para o campo ativo.");
          adicionarAoCampo(r);
          return;
        }
        selPeca = [r];
        definirSel(null);
        renderizarArvore();
        atualizarStatus();
        atualizarDestaques();
        mostrarBarra(acoesDoModelo(), x, y);
      },
    };
  });
  abrirPopover({ x, y }, itens);
}

// ---------- configurações da peça ----------

function menuConfiguracoes(ancora: HTMLElement) {
  prepararConfiguracoes(doc);
  abrirPopover(ancora, [
    ...doc.configuracoes!.map((c) => ({
      rotulo: c.nome,
      icone: "configuracoes" as NomeIcone,
      marcado: c.id === doc.configAtiva,
      acao: () => void trocarConfiguracao(c.id),
    })),
    { rotulo: "Nova configuração…", icone: "nova" as NomeIcone, acao: () => criarConfiguracao() },
    { rotulo: "Tabela de configurações…", icone: "equacoes" as NomeIcone, acao: () => abrirTabelaConfiguracoes() },
  ]);
}

/** Resolve os esboços cujas cotas mudaram e reconstrói. */
async function aplicarMudancaDeConfiguracao(esbocos: string[]) {
  if (esbocos.length) {
    const s = await obterSolver();
    for (const id of esbocos) {
      const e = doc.features.find((f) => f.id === id);
      if (e?.tipo === "esboco") s.resolver(e);
    }
  }
  registrarPasso();
  salvarAutosave();
  renderizarTudo();
  regenerar();
}

async function trocarConfiguracao(id: string) {
  if (id === doc.configAtiva) return;
  fecharCotasNoModelo();
  const esbocos = ativarConfiguracao(doc, id);
  await aplicarMudancaDeConfiguracao(esbocos);
  avisar(`Configuração ativa: ${doc.configuracoes!.find((c) => c.id === id)!.nome}`);
  if (!$("janela").hidden && $("janela-titulo").textContent === "Tabela de configurações") abrirTabelaConfiguracoes();
}

function criarConfiguracao() {
  prepararConfiguracoes(doc);
  const nome = prompt("Nome da nova configuração (ela começa igual à ativa):", `Configuração ${doc.configuracoes!.length + 1}`)?.trim();
  if (!nome) return;
  const c = novaConfiguracao(doc, nome);
  void trocarConfiguracao(c.id).then(() => abrirTabelaConfiguracoes());
}

/**
 * Tabela: colunas = configurações; linhas = parâmetros que variam (cotas e valores dos recursos)
 * e recursos que podem ser suprimidos. Editar a coluna da configuração ativa muda a peça na hora.
 */
function abrirTabelaConfiguracoes() {
  prepararConfiguracoes(doc);
  capturarAtiva(doc);
  limparConfiguracoes(doc);
  const cs = doc.configuracoes!;
  abrirJanela("Tabela de configurações", "");
  $("janela").classList.add("larga");
  const corpo = $("janela-corpo");
  const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = "", txt?: string) => {
    const e = document.createElement(t);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  };
  const fmt = (v: number | undefined) => (v === undefined ? "" : String(Number(v.toFixed(4))));
  const todos = listarParametros(doc);
  const nomeDe = new Map(todos.map((p) => [p.chave, p]));
  const recarregar = () => abrirTabelaConfiguracoes();

  corpo.append(el("p", "dica", "Cada coluna é uma configuração. A ativa (★) é a que está na tela; mudar um valor nela atualiza a peça. Toque no nome de uma coluna para ativá-la."));
  const wrap = el("div", "tabela-config-wrap");
  const tab = el("table", "tabela-config");
  const cab = el("tr");
  cab.append(el("th", "", "Parâmetro"));
  for (const c of cs) {
    const th = el("th", c.id === doc.configAtiva ? "ativa" : "");
    const nome = el("button", "nome-config", `${c.id === doc.configAtiva ? "★ " : ""}${c.nome}`);
    nome.title = c.id === doc.configAtiva ? "Configuração ativa" : "Ativar esta configuração";
    nome.onclick = () => void trocarConfiguracao(c.id);
    th.append(nome);
    const ren = el("button", "btn-mini", "✎");
    ren.title = "Renomear";
    ren.onclick = () => {
      const n = prompt("Novo nome da configuração:", c.nome)?.trim();
      if (!n) return;
      c.nome = n;
      registrarPasso();
      salvarAutosave();
      renderizarArvore();
      recarregar();
    };
    th.append(ren);
    if (cs.length > 1) {
      const x = el("button", "btn-mini", "✕");
      x.title = "Excluir configuração";
      x.onclick = () => {
        if (!confirm(`Excluir a configuração "${c.nome}"?`)) return;
        void aplicarMudancaDeConfiguracao(excluirConfiguracao(doc, c.id)).then(recarregar);
      };
      th.append(x);
    }
    cab.append(th);
  }
  tab.append(cab);

  // parâmetros que variam
  for (const k of doc.parametrosConfigurados ?? []) {
    const p = nomeDe.get(k);
    if (!p) continue;
    const tr = el("tr");
    const td0 = el("td", "rotulo-param");
    td0.append(el("span", "", `${p.rotulo}${p.unidade ? ` (${p.unidade})` : ""}`));
    const x = el("button", "btn-mini", "✕");
    x.title = "Parar de variar (o valor atual vale para todas)";
    x.onclick = () => {
      desconfigurarParametro(doc, k);
      registrarPasso();
      salvarAutosave();
      recarregar();
    };
    td0.append(x);
    tr.append(td0);
    for (const c of cs) {
      const td = el("td", c.id === doc.configAtiva ? "ativa" : "");
      const inp = el("input");
      inp.inputMode = "decimal";
      inp.value = fmt(valorNaConfiguracao(doc, c, k));
      inp.onchange = () => {
        const v = avaliarExpressao(inp.value, resolverVariaveis(doc.variaveis).valores);
        if (!Number.isFinite(v)) return inp.classList.add("invalido");
        inp.classList.remove("invalido");
        const e = definirValorNaConfiguracao(doc, c, k, k.endsWith("instancias") ? Math.max(1, Math.round(v)) : v);
        if (c.id === doc.configAtiva) void aplicarMudancaDeConfiguracao(e ? [e] : []);
        else {
          registrarPasso();
          salvarAutosave();
        }
      };
      td.append(inp);
      tr.append(td);
    }
    tab.append(tr);
  }

  // adicionar parâmetro
  const livres = todos.filter((p) => !(doc.parametrosConfigurados ?? []).includes(p.chave));
  if (livres.length) {
    const tr = el("tr", "linha-adicionar");
    const td = el("td");
    td.colSpan = cs.length + 1;
    const sel = el("select");
    sel.add(new Option("+ Variar um parâmetro…", ""));
    for (const p of livres) sel.add(new Option(`${p.rotulo} = ${fmt(p.valor)}${p.unidade ? ` ${p.unidade}` : ""}`, p.chave));
    sel.onchange = () => {
      if (!sel.value) return;
      configurarParametro(doc, sel.value);
      registrarPasso();
      salvarAutosave();
      recarregar();
    };
    td.append(sel);
    tr.append(td);
    tab.append(tr);
  }

  // supressão por configuração
  const recursos = doc.features.filter((f) => f.tipo !== "esboco");
  if (recursos.length) {
    const sep = el("tr", "secao");
    sep.append(Object.assign(el("td", "", "Suprimido em"), { colSpan: cs.length + 1 }));
    tab.append(sep);
    for (const f of recursos) {
      const tr = el("tr");
      tr.append(el("td", "rotulo-param", f.nome));
      for (const c of cs) {
        const td = el("td", c.id === doc.configAtiva ? "ativa" : "");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = c.suprimidos.includes(f.id);
        cb.onchange = () => {
          definirSupressao(doc, c, f.id, cb.checked);
          if (c.id === doc.configAtiva) void aplicarMudancaDeConfiguracao([]);
          else {
            registrarPasso();
            salvarAutosave();
          }
        };
        td.append(cb);
        tr.append(td);
      }
      tab.append(tr);
    }
  }
  wrap.append(tab);
  corpo.append(wrap);
  const nova = el("button", "largo", "+ Nova configuração");
  nova.onclick = () => criarConfiguracao();
  corpo.append(nova);
}

// ---------- cotas do recurso sobre o modelo (duplo clique) ----------

let recursoComCotas: string | null = null;
const camadaCotasModelo = Object.assign(document.createElement("div"), { className: "camada-cotas-modelo" });
$("viewport").parentElement!.appendChild(camadaCotasModelo);
const cotasNoModelo = new CotasNoModelo(viewport, camadaCotasModelo);
let camadasCotasModelo: THREE.Group[] = [];

/** O recurso mais recente que tem a face entre as "suas" faces. */
function recursoDaFace(indice: number): Feature | null {
  let achado: Feature | null = null;
  for (const f of ativas()) if (facesPorRecurso[f.id]?.includes(indice)) achado = f;
  return achado;
}

/** Valores do próprio recurso mostrados no modelo: os mesmos que as configurações podem variar. */
const PARAMETROS_NO_MODELO = PARAMETROS_RECURSO;

function fecharCotasNoModelo() {
  recursoComCotas = null;
  cotasNoModelo.limpar();
  for (const c of camadasCotasModelo) {
    viewport.grupoEsboco.remove(c);
    descartarCamada(c);
  }
  camadasCotasModelo = [];
  viewport.pedirRender();
}

/** "Exibir todas as cotas": em vez de um recurso, todos os ativos (esboços e valores dos recursos). */
const TODAS_AS_COTAS = "*todas*";

/** Recursos com valores que não tinham onde aparecer no modelo (preenchido por `rotulosDoRecurso`). */
let semLugarParaCotas: string[] = [];
const avisoSemLugar = () => (semLugarParaCotas.length ? ` Sem lugar no modelo para os valores de: ${semLugarParaCotas.join(", ")} (edite pelo painel do recurso).` : "");

/** Mostra as cotas do recurso no modelo; false se ele não tem nenhuma (`semAviso`: quem chamou decide). */
function mostrarCotasNoModelo(f: Feature, silencioso = false, semAviso = false): boolean {
  fecharCotasNoModelo();
  if (editor) return false; // editando um esboço, as cotas aparecem no próprio editor
  recursoComCotas = f.id;
  semLugarParaCotas = [];
  const rotulos = rotulosDoRecurso(f, new Set());
  if (!rotulos.length) {
    recursoComCotas = null;
    if (!semAviso) avisar(`${f.nome}: sem cotas para mostrar.${avisoSemLugar()}`);
    return false;
  }
  cotasNoModelo.mostrar(rotulos);
  viewport.pedirRender();
  if (!silencioso) avisar(`${f.nome}: ${rotulos.length} cota(s) no modelo; toque numa para editar (o recurso inteiro: Editar na barra).${avisoSemLugar()}`);
  return true;
}

/** Cotas de um corpo (os recursos que o fizeram), refeitas a cada reconstrução. */
const COTAS_DO_CORPO = "*corpo*";
let cotasDoCorpo: { ids: string[]; titulo: string } | null = null;

/** Cotas de vários recursos juntos (duplo toque num corpo da pasta Corpos sólidos). */
function mostrarCotasDosRecursos(fs: Feature[], titulo: string, silencioso = false) {
  fecharCotasNoModelo();
  if (editor || !fs.length) return;
  const vistos = new Set<string>();
  semLugarParaCotas = [];
  const rotulos = fs.flatMap((f) => rotulosDoRecurso(f, vistos));
  if (!rotulos.length) return avisar(`${titulo}: sem cotas para mostrar.${avisoSemLugar()}`);
  recursoComCotas = COTAS_DO_CORPO;
  cotasDoCorpo = { ids: fs.map((f) => f.id), titulo };
  cotasNoModelo.mostrar(rotulos);
  viewport.pedirRender();
  if (!silencioso) avisar(`${titulo}: ${rotulos.length} cota(s) no modelo; toque numa para editar.${avisoSemLugar()}`);
}

/** Cotas de todos os esboços e recursos ativos, editáveis no lugar (sem caçar recurso por recurso). */
function mostrarTodasAsCotas() {
  fecharCotasNoModelo();
  if (editor) return;
  recursoComCotas = TODAS_AS_COTAS;
  const vistos = new Set<string>();
  semLugarParaCotas = [];
  const rotulos = ativas().flatMap((f) => rotulosDoRecurso(f, vistos));
  if (!rotulos.length) {
    recursoComCotas = null;
    return avisar(`O modelo não tem cotas para mostrar.${avisoSemLugar()}`);
  }
  cotasNoModelo.mostrar(rotulos);
  viewport.pedirRender();
  avisar(`${rotulos.length} cota(s) no modelo: toque numa para editar. Toque no vazio para esconder.${avisoSemLugar()}`);
}

/** Rótulos de um recurso: cotas dos esboços que ele usa (os de `vistos` são pulados) e os próprios valores. */
function rotulosDoRecurso(f: Feature, vistos: Set<string>): RotuloModelo[] {
  const fmt = (v: number) => Number(v.toFixed(3)).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const rotulos: RotuloModelo[] = [];
  const { w, h } = viewport.tamanho();

  // cotas dos esboços usados pelo recurso (ou do próprio esboço)
  const ids = f.tipo === "esboco" ? [f.id] : esbocosAbsorvidos(f);
  for (const id of ids) {
    if (vistos.has(id)) continue;
    vistos.add(id);
    const esb = doc.features.find((x): x is FeatureEsboco => x.id === id && x.tipo === "esboco");
    if (!esb) continue;
    let ref;
    try {
      ref = referencial(esb.suporte);
    } catch {
      continue;
    }
    const mmPx = viewport.mmPorPixel(ref);
    const camada = construirCamada(esb, { ref, mmPx, resolucao: { w, h }, editando: false, mostrarCotas: true });
    viewport.grupoEsboco.add(camada);
    camadasCotasModelo.push(camada);
    for (const c of esb.restricoes) {
      if (!ehCota(c)) continue;
      const d = desenharCota(c, esb, mmPx);
      if (!d) continue;
      rotulos.push({
        texto: textoCota(c),
        edicao: edicaoLigada(c.expr, c.valor),
        pos: paraMundo(ref, d.texto.x, d.texto.y),
        fixo: !!c.referencia,
        global: c.referencia ? undefined : ligacaoGlobal(c.expr, () => {
          delete c.expr;
          alterou(true);
        }),
        aplicar: (t) => {
          // número em cota ligada a variável muda a global (leva as outras); "=…" vale só para esta
          const p = planoDeEdicao(c.expr, t, doc.variaveis);
          if (p.acao === "invalido" || p.valor <= 0) return false;
          if (p.acao === "global") {
            if (!definirGlobal(doc, p.nome, p.valor)) return false;
            propagarGlobal();
          } else {
            c.valor = p.valor;
            if (p.acao === "expr") c.expr = p.expr;
            else delete c.expr;
          }
          void obterSolver().then((s) => {
            s.resolver(esb);
            alterou(true);
          });
          return true;
        },
      });
    }
  }
  // valores do recurso: no centro das faces dele ou, se ele não tiver faces próprias (Mover corpo,
  // Escala, plano…), no lugar de reserva (esboço, referência, itens usados, meio da peça)
  const params = (PARAMETROS_NO_MODELO[f.tipo] ?? []).filter(([cam, , , vis]) => (!vis || vis(f as never)) && typeof ler(f as unknown as Record<string, unknown>, cam) === "number");
  const lugar = params.length ? lugarDasCotas(f, doc.features, facesPorRecurso, referenciasKernel, (fs) => viewport.centroFaces(fs)) : null;
  if (params.length && !lugar) semLugarParaCotas.push(f.nome);
  params.forEach(([cam, rot, un], i) => {
    const v = ler(f as unknown as Record<string, unknown>, cam) as number;
    if (!lugar) return;
    const chave = `${f.id}.${cam}`;
    rotulos.push({
      texto: `${rot} ${fmt(v)}${un ? (un === "°" ? "°" : ` ${un}`) : ""}`,
      edicao: edicaoLigada(doc.equacoes?.[chave], v),
      pos: lugar.pos,
      desloc: (i - (params.length - 1) / 2) * 30,
      global: ligacaoGlobal(doc.equacoes?.[chave], () => {
        delete doc.equacoes?.[chave];
        alterou(true);
      }),
      aplicar: (t) => {
        const p = planoDeEdicao(doc.equacoes?.[chave], t, doc.variaveis);
        // conforme o campo do painel: ΔX = −20 vale no Mover corpo; profundidade zero, não
        if (p.acao === "invalido" || !valorAceito(f, cam, p.valor)) return false;
        if (p.acao === "global") {
          if (!definirGlobal(doc, p.nome, p.valor)) return false;
          propagarGlobal();
        } else {
          gravarCaminho(f as unknown as Record<string, unknown>, cam, p.valor);
          doc.equacoes ??= {};
          if (p.acao === "expr") doc.equacoes[chave] = p.expr;
          else delete doc.equacoes[chave];
        }
        alterou(true);
        return true;
      },
    });
  });
  return rotulos;
}

// ---------- alças de arrasto do comando (profundidade da extrusão) ----------

let valorNoInicioDaAlca = 0;

/** Cotas do próprio comando sobre o modelo (D1/D2 da extrusão), editáveis no lugar. */
const camadaCotasComando = Object.assign(document.createElement("div"), { className: "camada-cotas-modelo" });
$("viewport").parentElement!.appendChild(camadaCotasComando);
const cotasDoComando = new CotasNoModelo(viewport, camadaCotasComando);
/** Ponta da seta D1 (a caixa flutuante aparece ao lado dela). */
let posicaoDaAlca: Vec3 | null = null;

function semAlcas() {
  posicaoDaAlca = null;
  cotasDoComando.limpar();
  viewport.mostrarAlcas([]);
}

/** Setas nas pontas da extrusão (direção 1 e 2), em cego ou plano médio. */
function atualizarAlcas() {
  const f = comando?.f;
  // Corpo aerodinâmico: a largura é do painel dele, que refaz a Extrusão
  if (!f || f.tipo !== "extrusao" || !f.esboco || comando!.corpo) return semAlcas();
  const esb = doc.features.find((x): x is FeatureEsboco => x.id === f.esboco && x.tipo === "esboco");
  if (!esb) return semAlcas();
  let ref, lacos;
  try {
    ref = referencial(esb.suporte);
    lacos = encontrarLacos(esb);
  } catch {
    return semAlcas();
  }
  const pts = lacos.flatMap((l) => l.poligono);
  if (!pts.length) return semAlcas();
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const c2 = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const de = f.de ?? { tipo: "plano", dist: 0, inverter: false };
  const s0 = de.tipo === "deslocamento" ? (de.inverter ? -1 : 1) * de.dist : 0;
  const base = paraMundo(ref, c2.x, c2.y);
  const n = ref.normal;
  const sentido = f.inverter ? -1 : 1;
  const em = (s: number): Vec3 => [base[0] + n[0] * s, base[1] + n[1] * s, base[2] + n[2] * s];
  const dir = (sg: number): Vec3 => [n[0] * sg, n[1] * sg, n[2] * sg];
  const cond = f.condicao?.tipo ?? "cego";
  const alcas: { id: string; pos: Vec3; dir: Vec3 }[] = [];
  if (cond === "cego") alcas.push({ id: "profundidade", pos: em(s0 + sentido * f.profundidade), dir: dir(sentido) });
  else if (cond === "planoMedio") alcas.push({ id: "profundidade", pos: em(s0 + sentido * (f.profundidade / 2)), dir: dir(sentido) });
  if (f.direcao2?.ativa && cond !== "planoMedio" && f.direcao2.condicao.tipo === "cego") {
    alcas.push({ id: "direcao2.condicao.dist", pos: em(s0 - sentido * f.direcao2.condicao.dist), dir: dir(-sentido) });
  }
  viewport.mostrarAlcas(alcas);
  posicaoDaAlca = alcas[0]?.pos ?? null;

  // cotas D1/D2 no meio de cada direção: tocar edita (aceita "=expressão"), como no painel
  if (cotasDoComando.editando) return cotasDoComando.posicionar();
  const fmt = (v: number) => Number(v.toFixed(3)).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const cota = (cam: "profundidade" | "direcao2.condicao.dist", rot: string, meio: number): RotuloModelo => {
    const v = ler(f, cam) as number;
    return {
      texto: `${rot} ${fmt(v)} mm`,
      edicao: edicaoLigada(doc.equacoes?.[`${f.id}.${cam}`], v),
      pos: em(meio),
      global: ligacaoGlobal(doc.equacoes?.[`${f.id}.${cam}`], () => {
        delete doc.equacoes?.[`${f.id}.${cam}`];
        salvarAutosave();
        renderizarComando();
        atualizarAlcas();
      }),
      aplicar: (t) => {
        const p = planoDeEdicao(doc.equacoes?.[`${f.id}.${cam}`], t, doc.variaveis);
        if (p.acao === "invalido" || p.valor <= 0) return false;
        if (p.acao === "global") {
          if (!definirGlobal(doc, p.nome, p.valor)) return false;
          propagarGlobal();
        } else {
          gravarCaminho(f as unknown as Record<string, unknown>, cam, Number(p.valor.toFixed(4)));
          doc.equacoes ??= {};
          if (p.acao === "expr") doc.equacoes[`${f.id}.${cam}`] = p.expr;
          else delete doc.equacoes[`${f.id}.${cam}`];
        }
        salvarAutosave();
        renderizarComando();
        regenerarPrevia(0);
        return true;
      },
    };
  };
  const rotulos: RotuloModelo[] = [];
  if (cond === "cego") rotulos.push(cota("profundidade", "D1", s0 + (sentido * f.profundidade) / 2));
  else if (cond === "planoMedio") rotulos.push(cota("profundidade", "D1", s0 + (sentido * f.profundidade) / 4));
  if (alcas.length > 1) rotulos.push(cota("direcao2.condicao.dist", "D2", s0 - (sentido * f.direcao2!.condicao.dist) / 2));
  cotasDoComando.mostrar(rotulos);
}

viewport.aoArrastarAlca = (id, delta, fim) => {
  const f = comando?.f as unknown as Record<string, unknown> | undefined;
  if (!f) return;
  const atual = ler(f, id) as number;
  if (!fim && !alcaEmArraste) {
    alcaEmArraste = true;
    valorNoInicioDaAlca = atual;
  }
  // plano médio: a seta fica na metade, então o arraste vale o dobro
  const fator = id === "profundidade" && (comando!.f as FeatureExtrusao).condicao?.tipo === "planoMedio" ? 2 : 1;
  const passo = viewport.mmPorPixel(referencialPadrao()) < 0.05 ? 0.1 : 0.5;
  const v = Math.max(passo, Math.round((valorNoInicioDaAlca + delta * fator) / passo) * passo);
  gravarCaminho(f, id, Number(v.toFixed(4)));
  delete doc.equacoes?.[`${comando!.f.id}.${id}`];
  avisar(`${id === "profundidade" ? "D1" : "D2"}: ${v.toLocaleString("pt-BR")} mm`);
  if (fim) {
    alcaEmArraste = false;
    renderizarComando();
    regenerarPrevia(0);
  } else {
    atualizarAlcas();
    regenerarPrevia(120);
  }
};
let alcaEmArraste = false;

/** Referencial qualquer (plano frontal) para medir mm por pixel na tela. */
const referencialPadrao = () => referencial({ tipo: "plano", plano: "XY", deslocamento: 0 });

// ---------- árvore do modelo ----------
const REFERENCIAS: IdReferencia[] = ["XY", "XZ", "YZ", "origem"]; // Frontal, Superior, Lateral

function renderizarArvore() {
  for (const lista of [$("arvore"), $("arvore-mini")]) {
    if (!lista.hidden) preencherArvore(lista, lista.id === "arvore-mini");
  }
}

function preencherArvore(lista: HTMLElement, mini: boolean) {
  lista.innerHTML = "";
  const raiz = document.createElement("li");
  raiz.className = "raiz";
  raiz.innerHTML = `${ICONES.peca}<strong></strong>`;
  raiz.querySelector("strong")!.textContent = doc.nome;
  lista.appendChild(raiz);

  if (!mini) {
    pastaCorpos(lista);
    const mat = document.createElement("li");
    mat.className = "item ref";
    const m = doc.material ? MATERIAIS[doc.material] : undefined;
    mat.innerHTML = `<span class="item-ic">${ICONES.materialPeca}</span><span class="item-texto"><strong>${m ? m.nome : "Material &lt;não especificado&gt;"}</strong></span>`;
    mat.onclick = () => {
      if (!editor && !comando) escolherMaterial(mat);
    };
    lista.appendChild(mat);
    // configuração ativa (só aparece o nome quando há mais de uma)
    const cfg = document.createElement("li");
    cfg.className = "item ref item-config";
    const ativa = doc.configuracoes?.find((c) => c.id === doc.configAtiva);
    const n = doc.configuracoes?.length ?? 0;
    cfg.innerHTML = `<span class="item-ic">${ICONES.configuracoes}</span><span class="item-texto"><strong></strong><small></small></span>`;
    cfg.querySelector("strong")!.textContent = `Configuração: ${ativa?.nome ?? "Padrão"}`;
    cfg.querySelector("small")!.textContent = n > 1 ? `${n} configurações` : "toque para criar variações";
    cfg.onclick = () => {
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de trocar de configuração.");
      menuConfiguracoes(cfg);
    };
    lista.appendChild(cfg);
  }

  for (const id of REFERENCIAS) {
    const li = document.createElement("li");
    li.className = "item ref";
    li.classList.toggle("ativo", selArvore().some((s) => s.tipo === "ref" && s.id === id));
    li.classList.toggle("oculta", !prefs.refsVisiveis[id]);
    const vis = prefs.refsVisiveis[id];
    li.innerHTML = `
      <span class="item-ic">${id === "origem" ? ICONES.origem : ICONES.plano}</span>
      <span class="item-texto"><strong>${rotuloReferencia(id)}</strong></span>
      ${mini ? "" : `<button class="item-olho" aria-label="${vis ? "Ocultar" : "Mostrar"}">${vis ? ICONES.olho : ICONES.olhoFechado}</button>`}`;
    li.onclick = (ev) => {
      if ((ev.target as HTMLElement).closest(".item-olho")) return alternarReferencia(id);
      if (id === "origem") return;
      if (aguardando) return void suporteEscolhido({ tipo: "plano", plano: id, deslocamento: 0 }, null);
      if (comando?.campo && comando.campo.aceita.includes("plano")) return adicionarAoCampo({ tipo: "plano", id });
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de selecionar outro item.");
      const somar = ev.ctrlKey || ev.shiftKey || ev.metaKey;
      if (somar) return selecionar({ tipo: "ref", id }, true);
      limparSelPeca();
      selecionar(selecao?.tipo === "ref" && selecao.id === id ? null : { tipo: "ref", id });
      if (selecao) mostrarBarraNoItem(li, acoesDaReferencia(id));
    };
    li.oncontextmenu = (ev) => {
      ev.preventDefault();
      if (!editor && !comando) mostrarBarraNoItem(li, acoesDaReferencia(id));
    };
    lista.appendChild(li);
  }

  // esboços consumidos aparecem dentro do recurso que os usa
  const filhos = new Set<string>();
  for (const f of doc.features) for (const e of esbocosAbsorvidos(f)) filhos.add(e);
  // partes da aeronave aparecem dentro do grupo
  for (const f of doc.features) if (aeronaveDe(f, doc.features)) filhos.add(f.id);
  const limite = doc.retrocesso ?? doc.features.length;

  const itemFeature = (f: Feature, i: number, nivel: number, seta: boolean | null) => {
    const filho = nivel > 0;
    const li = document.createElement("li");
    li.className = "item";
    li.classList.toggle("filho", filho);
    li.style.setProperty("--nivel", String(nivel));
    li.classList.toggle("ativo", selArvore().some((s) => s.tipo === "feature" && s.id === f.id) || f.id === comando?.f.id
      || (!!comando && "recursos" in comando.f && comando.f.recursos.includes(f.id)));
    li.classList.toggle("suprimida", estaSuprimida(f, doc.features));
    li.classList.toggle("retrocedida", i >= limite);
    li.classList.toggle("com-erro", errosPorFeature.has(f.id));
    li.classList.toggle("com-aviso", !errosPorFeature.has(f.id) && avisosPorFeature.has(f.id));
    li.classList.toggle("editando", f.id === editor?.esb.id);
    li.classList.toggle("componente", f.tipo === "componente");
    li.innerHTML = `
      ${seta === null ? `<span class="item-seta vazia"></span>` : `<button class="item-seta" aria-expanded="${seta}" aria-label="${seta ? "Recolher" : "Mostrar elementos usados"}">${seta ? "▾" : "▸"}</button>`}
      <span class="item-ic">${ICONES[iconeFeature(f)]}</span>
      <span class="item-texto"><strong></strong><small></small></span>
      ${mini || filho ? "" : `<span class="item-mover"><button data-mover="-1" aria-label="Subir">▲</button><button data-mover="1" aria-label="Descer">▼</button></span>`}`;
    // "->": usa geometria de outro componente da montagem; "->?": fora do contexto (peça aberta sozinha)
    li.querySelector("strong")!.textContent = temReferenciaDeContexto(f) ? `${f.nome} ${contexto ? "->" : "->?"}` : f.nome;
    const opr = "operacao" in f && f.operacao === "cortar" ? " · corte" : "";
    const ms = tempos.find((t) => t.id === f.id)?.ms;
    li.querySelector("small")!.textContent = `${f.tipo === "componente" ? rotuloDaCategoria(doc, f) : ROTULO_TIPO[f.tipo]}${opr}${f.id === editor?.esb.id ? " · editando" : ""}${ms && ms > 300 ? ` · ${(ms / 1000).toFixed(1)} s` : ""}`;
    li.title = errosPorFeature.get(f.id) ?? avisosPorFeature.get(f.id) ?? "";
    li.onclick = (ev) => {
      if ((ev.target as HTMLElement).closest(".item-seta")) {
        if (expandidos.has(f.id)) expandidos.delete(f.id);
        else expandidos.add(f.id);
        return renderizarArvore();
      }
      const mover = (ev.target as HTMLElement).closest<HTMLElement>("[data-mover]");
      if (mover) return moverFeature(i, Number(mover.dataset.mover));
      if (comando?.campo && comando.campo.aceita.includes("esboco") && f.tipo === "esboco" && f.id !== comando.f.id) return adicionarAoCampo({ tipo: "esboco", id: f.id });
      if (comando?.campo && comando.campo.aceita.includes("curva") && f.tipo === "curva" && f.id !== comando.f.id) return adicionarAoCampo({ tipo: "curva", id: f.id });
      if (comando?.campo && comando.campo.aceita.includes("plano") && f.tipo === "planoRef") return adicionarAoCampo({ tipo: "plano", id: f.id });
      if (comando?.campo && comando.campo.aceita.includes("eixo") && f.tipo === "eixoRef") return adicionarAoCampo({ tipo: "eixo", id: f.id });
      if (aguardando && f.tipo === "planoRef") return void suporteEscolhido({ tipo: "planoRef", id: f.id }, null);
      if (comando && alternarRecursoNoComando(f)) return;
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de selecionar outro recurso.");
      if (ev.ctrlKey || ev.shiftKey || ev.metaKey) return selecionar({ tipo: "feature", id: f.id }, true);
      limparSelPeca();
      selecionar(f.id === idSelecionado() ? null : { tipo: "feature", id: f.id });
      if (selecao) {
        mostrarBarraNoItem(li, acoesDaFeature(f));
        dizerAvisos(f);
      }
    };
    li.ondblclick = () => {
      esconderBarraContexto();
      if (editor || comando) return;
      if (f.tipo === "esboco") return void editarEsboco(f);
      // como no CAD de referência: duplo clique no recurso mostra as cotas dele no modelo (esboços e
      // D1/D2, ângulos…); recurso sem cotas abre o painel
      limparSelPeca();
      definirSel({ tipo: "feature", id: f.id });
      renderizarTudo();
      if (f.tipo === "asa" || f.tipo === "fuselagem" || f.tipo === "aeronave" || f.tipo === "carenagem" || f.tipo === "estrutura" || f.tipo === "componente" || !mostrarCotasNoModelo(f, false, true)) abrirComando(f, false);
    };
    li.oncontextmenu = (ev) => {
      ev.preventDefault();
      if (!editor && !comando) mostrarBarraNoItem(li, acoesDaFeature(f));
    };
    return li;
  };

  /** Recurso na árvore, com seta para mostrar os elementos usados para criá-lo. */
  const adicionar = (f: Feature, i: number, nivel: number) => {
    if (f.tipo === "aeronave") {
      const partes = partesDe(f.id, doc.features);
      // o grupo nasce aberto: aqui `expandidos` guarda o que foi recolhido
      const comps = componentesPorCategoria(doc, f.id), compAVista = comps.some((c) => c.id === idSelecionado() || c.id === comando?.f.id);
      const aberto = !expandidos.has(f.id) || compAVista || partes.some((p) => p.id === idSelecionado());
      lista.appendChild(itemFeature(f, i, nivel, partes.length || comps.length ? aberto : null));
      if (!aberto) return;
      for (const p of partes) adicionar(p, doc.features.indexOf(p), nivel + 1);
      if (!comps.length) return;
      const pastaAberta = !expandidos.has(`${f.id}:componentes`) || compAVista;
      lista.appendChild(pastaDeComponentes(f, comps.length, pastaAberta, nivel + 1));
      if (pastaAberta) for (const c of comps) adicionar(c, doc.features.indexOf(c), nivel + 2);
      return;
    }
    const u = elementosUsados(f);
    const tem = u.esbocos.length + u.recursos.length + u.refs.length > 0;
    // esboço filho selecionado ou em edição: abre o pai para ele ficar visível
    const aberto = expandidos.has(f.id) || u.esbocos.some((e) => e.id === idSelecionado() || e.id === editor?.esb.id);
    lista.appendChild(itemFeature(f, i, nivel, tem ? aberto : null));
    if (!tem || !aberto) return;
    for (const e of u.esbocos) adicionar(e, doc.features.indexOf(e), nivel + 1);
    for (const x of u.recursos) lista.appendChild(itemUsado({ tipo: "recurso", id: x.id }, 0, nivel + 1));
    const contagem = new Map<string, number>();
    for (const ref of u.refs) {
      const k = contagem.get(ref.tipo) ?? 0;
      contagem.set(ref.tipo, k + 1);
      lista.appendChild(itemUsado(ref, k, nivel + 1));
    }
  };

  /** Pasta "Componentes" da aeronave: nasce aberta, como o grupo. */
  const pastaDeComponentes = (grupo: Feature, quantos: number, aberta: boolean, nivel: number) => {
    const li = document.createElement("li");
    li.className = "item filho pasta-componentes";
    li.style.setProperty("--nivel", String(nivel));
    li.classList.toggle("suprimida", estaSuprimida(grupo, doc.features));
    li.innerHTML = `<button class="item-seta" aria-expanded="${aberta}" aria-label="${aberta ? "Recolher" : "Mostrar"} componentes">${aberta ? "▾" : "▸"}</button>
      <span class="item-ic">${ICONES.pasta}</span><span class="item-texto"><strong>Componentes</strong><small>${quantos === 1 ? "1 item" : `${quantos} itens`}</small></span>`;
    const chave = `${grupo.id}:componentes`, por = () => mostrarBarraNoItem(li, [{ rotulo: "Pôr componente", icone: "componenteAeronave", acao: () => escolherComponente(grupo.id) }]);
    li.onclick = (ev) => {
      if ((ev.target as HTMLElement).closest(".item-seta")) {
        if (aberta) {
          expandidos.add(chave);
          // o item selecionado segura a pasta aberta: recolher tira a seleção dele
          const sel = featureSelecionada();
          if (!comando && sel?.tipo === "componente" && sel.aeronave === grupo.id) {
            definirSel(null);
            esconderBarraContexto();
            atualizarStatus();
          }
        } else expandidos.delete(chave);
        return renderizarArvore();
      }
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de selecionar outro item.");
      por();
    };
    li.oncontextmenu = (ev) => {
      ev.preventDefault();
      if (!editor && !comando) por();
    };
    return li;
  };

  /** Elemento usado (face, aresta, plano, recurso…): toque destaca/seleciona. */
  const itemUsado = (ref: Referencia, k: number, nivel: number) => {
    const li = document.createElement("li");
    li.className = "item filho usado";
    li.style.setProperty("--nivel", String(nivel));
    const alvo = ref.tipo === "recurso" || ref.tipo === "esboco" || ref.tipo === "curva" || ref.tipo === "ponto" || (ref.tipo === "plano" || ref.tipo === "eixo") && !["XY", "XZ", "YZ", "X", "Y", "Z"].includes(ref.id)
      ? doc.features.find((x) => x.id === (ref as { id: string }).id) : undefined;
    const icone: NomeIcone = alvo ? iconeFeature(alvo)
      : ({ face: "peca", aresta: "linha", vertice: "ponto", plano: "plano", eixo: "eixoRef", linhaEsboco: "linha", esboco: "esboco", recurso: "peca", curva: "helice", ponto: "pontoRef", corpo: "peca" } as const)[ref.tipo];
    li.innerHTML = `<span class="item-seta vazia"></span><span class="item-ic">${ICONES[icone]}</span><span class="item-texto"><strong></strong><small></small></span>`;
    li.querySelector("strong")!.textContent = rotuloRef(ref, k);
    li.querySelector("small")!.textContent = descricaoUsado(ref);
    li.onclick = () => {
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de selecionar outro item.");
      if (ref.tipo === "face" || ref.tipo === "aresta" || ref.tipo === "vertice") {
        definirSel(null);
        selPeca = [ref];
        renderizarArvore();
        atualizarStatus();
        atualizarDestaques();
        if (!entidadeDeRef(ref)) avisar("Esse elemento não existe mais na peça atual.");
      } else if (ref.tipo === "plano" && (ref.id === "XY" || ref.id === "XZ" || ref.id === "YZ")) {
        limparSelPeca();
        selecionar({ tipo: "ref", id: ref.id });
      } else if (alvo) {
        limparSelPeca();
        selecionar({ tipo: "feature", id: alvo.id });
      }
    };
    return li;
  };

  /** Item fixo da árvore (Chapa metálica, Padrão planificado): ícone, nome, detalhe e ações. */
  const itemFixo = (icone: NomeIcone, nome: string, detalhe: string, acoes: () => AcaoContexto[], duplo: () => void, apagado = false) => {
    const li = document.createElement("li");
    li.className = "item";
    li.classList.toggle("suprimida", apagado);
    li.innerHTML = `<span class="item-seta vazia"></span><span class="item-ic">${ICONES[icone]}</span><span class="item-texto"><strong></strong><small></small></span>`;
    li.querySelector("strong")!.textContent = nome;
    li.querySelector("small")!.textContent = detalhe;
    li.onclick = () => {
      if (editor || comando) return avisar("Conclua o comando atual (✓) antes de selecionar outro item.");
      limparSelPeca();
      definirSel(null);
      mostrarBarraNoItem(li, acoes());
    };
    li.ondblclick = () => {
      esconderBarraContexto();
      if (!editor && !comando) duplo();
    };
    li.oncontextmenu = (ev) => {
      ev.preventDefault();
      if (!editor && !comando) mostrarBarraNoItem(li, acoes());
    };
    return li;
  };
  const fmt = (v: number) => Number(v.toFixed(3)).toLocaleString("pt-BR");
  // "Chapa metálica": parâmetros globais (guardados na primeira flange base), antes dela
  const base = doc.features.find(ehBaseChapa);
  const editarChapa = () => base && abrirComando(base, false, "chapa");

  doc.features.forEach((f, i) => {
    if (i === limite) lista.appendChild(barraRetrocesso());
    if (filhos.has(f.id) && (f.tipo === "esboco" || aeronaveDe(f, doc.features))) return; // aparece dentro do recurso ou do grupo
    if (f === base && !mini) {
      lista.appendChild(itemFixo("chapa", "Chapa metálica", `t ${fmt(f.espessura)} · R ${fmt(f.raio)} · K ${fmt(f.fatorK)}`, () => [
        { rotulo: "Editar parâmetros", icone: "chapa", acao: editarChapa },
        { rotulo: "Material / K", icone: "material", acao: abrirTabelaChapa },
      ], editarChapa, f.suprimida));
    }
    adicionar(f, i, 0);
  });
  // "Padrão planificado": no fim, apagado enquanto a peça está dobrada (toque duplo alterna)
  if (base && !mini && temChapa()) {
    lista.appendChild(itemFixo("planificar", "Padrão planificado", planificado ? "planificado — toque duas vezes para dobrar" : "toque duas vezes para planificar", () => [
      { rotulo: planificado ? "Dobrar" : "Planificar", icone: "planificar", acao: () => alternarPlanificado() },
      { rotulo: "Exportar DXF", icone: "dxf", acao: () => void comandoChapa("dxf") },
    ], () => alternarPlanificado(), !planificado));
  }
  if (limite >= doc.features.length && doc.features.length) lista.appendChild(barraRetrocesso());

  if (!doc.features.length) {
    lista.insertAdjacentHTML("beforeend", `<li class="dica">Nenhum recurso ainda. Selecione um plano e toque Esboço (aba Sketch).</li>`);
  }
}

/** Recursos da árvore expandidos (seta ▾): mostram os elementos usados para criá-los. */
const expandidos = new Set<string>();

/**
 * Elementos usados para criar o recurso: esboço(s) absorvido(s), recursos de padrão/espelho e
 * referências escolhidas (faces, arestas, vértices, planos, eixos). Esboço: o plano/face de apoio.
 */
function elementosUsados(f: Feature): { esbocos: FeatureEsboco[]; recursos: Feature[]; refs: Referencia[] } {
  const esbocos = esbocosAbsorvidos(f)
    .map((id) => doc.features.find((x): x is FeatureEsboco => x.id === id && x.tipo === "esboco"))
    .filter((x): x is FeatureEsboco => !!x);
  const recursos = "recursos" in f ? f.recursos.map((id) => doc.features.find((x) => x.id === id)).filter((x): x is Feature => !!x) : [];
  const refs: Referencia[] = [];
  if (f.tipo === "esboco") {
    const s = f.suporte;
    if (s.tipo === "plano") refs.push({ tipo: "plano", id: s.plano });
    else if (s.tipo === "planoRef") refs.push({ tipo: "plano", id: s.id });
    // face: guardada como plano no momento da criação (sem assinatura da face)
  } else {
    const ehRef = (v: unknown): v is Referencia => {
      const o = v as Record<string, unknown>;
      if (!o || typeof o !== "object" || typeof o.tipo !== "string") return false;
      if (o.tipo === "face" || o.tipo === "aresta") return typeof o.ass === "object";
      if (o.tipo === "vertice") return Array.isArray(o.p);
      if (o.tipo === "linhaEsboco") return typeof o.geo === "string";
      return ["plano", "eixo", "esboco", "recurso"].includes(o.tipo) && typeof o.id === "string";
    };
    const varrer = (v: unknown) => {
      if (ehRef(v)) {
        const jaAninhado = v.tipo === "esboco" && esbocos.some((e) => e.id === v.id);
        if (!jaAninhado && !refs.some((r) => mesmaRef(r, v))) refs.push(v);
        return;
      }
      if (Array.isArray(v)) v.forEach(varrer);
      else if (v && typeof v === "object") Object.values(v).forEach(varrer);
    };
    varrer(f);
  }
  return { esbocos, recursos, refs };
}

function descricaoUsado(r: Referencia): string {
  switch (r.tipo) {
    case "face": return `Face (${({ plano: "plana", cilindro: "cilíndrica", cone: "cônica", esfera: "esférica", outra: "curva" } as const)[r.ass.geom]})`;
    case "aresta": return `Aresta (${({ linha: "reta", circulo: "circular", outra: "curva" } as const)[r.ass.geom]})`;
    case "vertice": return "Vértice";
    case "ponto": return "Ponto de referência";
    case "corpo": return r.malha ? "Corpo de malha" : "Corpo sólido";
    case "plano": return "Plano";
    case "eixo": return "Eixo";
    case "linhaEsboco": return "Linha do esboço";
    case "esboco": return "Esboço";
    case "recurso": return "Recurso";
    case "curva": return "Curva 3D";
  }
}

function barraRetrocesso(): HTMLElement {
  const li = document.createElement("li");
  li.className = "barra-retrocesso";
  const fim = doc.retrocesso === undefined;
  li.innerHTML = `<span></span>${fim ? "" : "<button>▼ 1</button><button>Ir para o fim</button>"}`;
  li.title = "Barra de retrocesso: recursos abaixo dela não são reconstruídos; novos recursos entram aqui.";
  const [btnDesce, btnFim] = [...li.querySelectorAll("button")];
  if (btnFim) btnFim.onclick = () => { delete doc.retrocesso; alterou(true); renderizarTudo(); };
  if (btnDesce) btnDesce.onclick = () => {
    doc.retrocesso = (doc.retrocesso ?? 0) + 1;
    if (doc.retrocesso >= doc.features.length) delete doc.retrocesso;
    alterou(true);
    renderizarTudo();
  };
  return li;
}

function mostrarBarraNoItem(li: HTMLElement, acoes: AcaoContexto[]) {
  const r = li.getBoundingClientRect();
  mostrarBarra(acoes, r.right - 10, r.bottom + 60);
}

/**
 * Excluir com confirmação, como nos CADs profissionais: lista os recursos filhos (dependem do
 * excluído e saem junto, por padrão) e os absorvidos (esboço consumido; opcional).
 */
function excluirFeature(f: Feature) {
  esconderBarraContexto();
  const filhos = aeronaveDe(f, doc.features) && f.tipo !== "estrutura" ? saiComAParte(doc.features, f.id) : filhosDe(doc.features, f.id);
  let comFilhos = true;
  let comAbsorvidos = false;
  const alvo = () => new Set([f.id, ...(comFilhos ? filhos.map((x) => x.id) : [])]);
  const absorvidos = () => absorvidosDe(doc.features, alvo());

  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo";
  const dlg = document.createElement("div");
  dlg.className = "dialogo dialogo-excluir";
  dlg.setAttribute("role", "dialog");
  dlg.setAttribute("aria-modal", "true");
  fundo.append(dlg);
  const item = (x: Feature) => `<li>${ICONES[iconeFeature(x)]}<span>${escapar(x.nome)}</span><small>${ROTULO_TIPO[x.tipo]}</small></li>`;
  const montar = () => {
    const abs = absorvidos();
    dlg.innerHTML = `
      <header><strong>Confirmar exclusão</strong></header>
      <div class="excluir-corpo">
        <ul class="excluir-lista">${item(f)}</ul>
        ${filhos.length ? `
          <label class="excluir-opcao"><input type="checkbox" data-op="filhos" ${comFilhos ? "checked" : ""}/>Excluir também os recursos filhos (${filhos.length})</label>
          <ul class="excluir-lista filhos${comFilhos ? "" : " mantidos"}">${filhos.map(item).join("")}</ul>` : ""}
        ${abs.length ? `
          <label class="excluir-opcao"><input type="checkbox" data-op="absorvidos" ${comAbsorvidos ? "checked" : ""}/>Excluir também os recursos absorvidos (${abs.length})</label>
          <ul class="excluir-lista${comAbsorvidos ? "" : " mantidos"}">${abs.map(item).join("")}</ul>` : ""}
        ${filhos.length && !comFilhos ? `<p class="dialogo-nota">Os filhos mantidos ficarão com erro na árvore.</p>` : ""}
      </div>
      <footer><button data-b="cancelar">Cancelar</button><button data-b="ok" class="perigo">Excluir</button></footer>`;
    dlg.querySelector<HTMLInputElement>('[data-op="filhos"]')?.addEventListener("change", (e) => {
      comFilhos = (e.target as HTMLInputElement).checked;
      montar();
    });
    dlg.querySelector<HTMLInputElement>('[data-op="absorvidos"]')?.addEventListener("change", (e) => {
      comAbsorvidos = (e.target as HTMLInputElement).checked;
      montar();
    });
    dlg.querySelector<HTMLButtonElement>('[data-b="cancelar"]')!.onclick = fechar;
    const ok = dlg.querySelector<HTMLButtonElement>('[data-b="ok"]')!;
    ok.onclick = confirmar;
    ok.focus();
  };
  const fechar = () => {
    fundo.remove();
    document.removeEventListener("keydown", teclas, true);
  };
  const confirmar = () => {
    const ids = alvo();
    if (comAbsorvidos) for (const e of absorvidos()) ids.add(e.id);
    fechar();
    if (comando && ids.has(comando.f.id)) fecharComando();
    if (editor && ids.has(editor.esb.id)) sairEsboco();
    excluirDaAeronave(doc, ids);
    definirSel(null);
    alterou(true);
    renderizarTudo();
    avisar(ids.size > 1 ? `${ids.size} recursos excluídos.` : `${f.nome} excluído.`);
  };
  const teclas = (e: KeyboardEvent) => {
    if (e.key === "Escape") fechar();
    else if (e.key === "Enter" && !(e.target as HTMLElement).matches("input[type=checkbox]")) confirmar();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  fundo.onclick = (e) => e.target === fundo && fechar();
  document.addEventListener("keydown", teclas, true);
  document.body.append(fundo);
  montar();
}

function alternarReferencia(id: IdReferencia) {
  prefs.refsVisiveis[id] = !prefs.refsVisiveis[id];
  salvarPrefs();
  aplicarVisibilidadeRefs();
  renderizarTudo();
}

function moverFeature(i: number, delta: number) {
  const j = i + delta;
  if (j < 0 || j >= doc.features.length) return;
  [doc.features[i], doc.features[j]] = [doc.features[j], doc.features[i]];
  alterou(true);
}

/**
 * Seleção na árvore. Com `somar` (Ctrl/Shift) o item entra ou sai de uma seleção múltipla —
 * comandos como padrões e espelhar pegam os recursos já selecionados.
 */
function selecionar(s: Selecao, somar = false) {
  if (somar && s) {
    const lista = selArvore();
    const i = lista.findIndex((x) => x.tipo === s.tipo && x.id === s.id);
    if (i >= 0) lista.splice(i, 1);
    else lista.push(s);
    selecao = lista.pop() ?? null;
    selExtras = lista;
  } else definirSel(s);
  renderizarTudo();
}

function renderizarTudo() {
  renderizarArvore();
  atualizarStatus();
  renderizarBarraVistas();
  atualizarDestaques();
  if (!editor) desenharEsbocos();
  else renderizarPainelEdicaoEsboco();
}

// ---------- material ----------

function aplicarMaterial() {
  const m = doc.material ? MATERIAIS[doc.material] : undefined;
  viewport.definirCorPeca(doc.corPeca ?? m?.cor ?? 0xd0d7df);
}

/** Cores das faces vindas do arquivo importado (STEP AP214), da última reconstrução. */
let coresDoArquivo: number[] | undefined;

/** Aparências → viewport: cores do arquivo, corpos e faces pintados (a face vence o corpo). */
function aplicarCores() {
  const m = ultimaMalha, topo = viewport.topologia;
  if (!m) return;
  // peças da estrutura em dois tons, por baixo das aparências do documento
  const tons = corpos.flatMap(({ malha: c }, i) => (c && estruturaDoCorpo(i) ? [{ ini: c.ini, qtd: c.qtd, cor: tomDaPeca(estruturasCalculadas[c.id], c.copia) }] : []));
  viewport.definirCores([...tons, ...trechosDeCor(m.faces, topo?.faces ?? [], doc.semCoresArquivo ? undefined : coresDoArquivo, doc.aparencias, corpos, (a) => indiceDoCorpo(a.corpo))]);
}

/** Índice (em `topologia.faces`) da face guardada por assinatura; -1 se não está na peça. */
function indiceDaFace(ass: AssinaturaFace): number {
  return casarFaces(viewport.topologia?.faces ?? [], [{ ass, cor: 0 }]).indexOf(0);
}

/**
 * Aparência (cor) da face, do corpo ou da peça inteira: painel com paleta, RGB/HSV e "Remover
 * aparência"; o modelo muda enquanto se escolhe (prévia) e só grava no OK.
 */
function abrirAparencia(alvo: { face?: number; corpo?: number }) {
  esconderBarraContexto();
  fecharPopover();
  const topo = viewport.topologia;
  const fi = alvo.face ?? -1;
  const corpo = alvo.corpo ?? (fi >= 0 ? corpos.findIndex((c) => c.faces.includes(fi)) : corpos.length === 1 ? 0 : -1);
  const antes = JSON.stringify({ c: doc.corPeca, a: doc.aparencias, s: doc.semCoresArquivo });
  const mat = doc.material ? MATERIAIS[doc.material] : undefined;
  const corDaFace = () => {
    if (fi < 0 || !topo) return undefined;
    const u = (doc.aparencias ?? []).filter((a) => a.alvo === "face" && indiceDaFace(a.ass) === fi).pop();
    return u?.cor;
  };
  const corDoCorpo = () => (doc.aparencias ?? []).filter((a) => a.alvo === "corpo" && indiceDoCorpo(a.corpo) === corpo).pop()?.cor;
  const definir = (nivel: string, cor: number | null) => {
    let ap = doc.aparencias ?? [];
    if (nivel === "peca") {
      if (cor === null) delete doc.corPeca;
      else doc.corPeca = cor;
    } else if (nivel === "corpo" && corpo >= 0) {
      ap = ap.filter((a) => !(a.alvo === "corpo" && indiceDoCorpo(a.corpo) === corpo));
      if (cor !== null) ap.push({ alvo: "corpo", corpo: refDoCorpo(corpo) as Extract<Referencia, { tipo: "corpo" }>, cor });
    } else if (nivel === "face" && fi >= 0 && topo) {
      ap = ap.filter((a) => !(a.alvo === "face" && indiceDaFace(a.ass) === fi));
      if (cor !== null) ap.push({ alvo: "face", ass: topo.faces[fi], cor });
    }
    if (ap.length) doc.aparencias = ap;
    else delete doc.aparencias;
    aplicarMaterial();
    aplicarCores();
  };
  const niveis = [
    ...(fi >= 0 ? [{ id: "face", rotulo: "Face", cor: corDaFace() }] : []),
    ...(corpo >= 0 && corpos.length > 1 ? [{ id: "corpo", rotulo: `Corpo (${nomeCorpo(corpo)})`, cor: corDoCorpo() }] : []),
    { id: "peca", rotulo: "Peça", cor: doc.corPeca },
  ];
  const temArquivo = !!coresDoArquivo?.some((c) => c >= 0);
  abrirEditorCor({
    titulo: "Aparência",
    niveis,
    nivel: fi >= 0 ? "face" : alvo.corpo !== undefined && corpos.length > 1 ? "corpo" : "peca",
    corPadrao: (fi >= 0 && !doc.semCoresArquivo && coresDoArquivo?.[fi] !== undefined && coresDoArquivo[fi] >= 0 ? coresDoArquivo[fi] : undefined) ?? doc.corPeca ?? mat?.cor ?? 0xd0d7df,
    previa: definir,
    confirmar: (nivel, cor) => {
      definir(nivel, cor);
      if (JSON.stringify({ c: doc.corPeca, a: doc.aparencias, s: doc.semCoresArquivo }) === antes) return;
      registrarPasso();
      salvarAutosave();
      avisar("Aparência aplicada.");
    },
    cancelar: () => {
      const v = JSON.parse(antes) as { c?: number; a?: Aparencia[]; s?: boolean };
      doc.corPeca = v.c;
      doc.aparencias = v.a;
      doc.semCoresArquivo = v.s;
      if (doc.corPeca === undefined) delete doc.corPeca;
      if (!doc.aparencias) delete doc.aparencias;
      if (!doc.semCoresArquivo) delete doc.semCoresArquivo;
      aplicarMaterial();
      aplicarCores();
    },
    extra: temArquivo ? {
      rotulo: "Usar as cores do arquivo importado",
      marcado: !doc.semCoresArquivo,
      aoMudar: (v) => {
        if (v) delete doc.semCoresArquivo;
        else doc.semCoresArquivo = true;
        aplicarCores();
      },
    } : undefined,
  });
}

function escolherMaterial(ancora: HTMLElement) {
  abrirPopover(ancora, [
    { rotulo: "Não especificado", marcado: !doc.material, acao: () => definirMaterial(undefined) },
    ...Object.entries(MATERIAIS).map(([k, m]) => ({
      rotulo: `${m.nome} · ${m.densidade.toLocaleString("pt-BR")} g/cm³`,
      marcado: doc.material === k,
      acao: () => definirMaterial(k),
    })),
    { rotulo: "Aparência (cor) da peça…", acao: () => abrirAparencia({}) },
  ]);
}

function definirMaterial(k: string | undefined) {
  doc.material = k;
  aplicarMaterial();
  alterou(true);
  atualizarStatus();
  if (!$("janela").hidden && $("janela-titulo").textContent === "Propriedades de massa") void mostrarMassa();
}

// ---------- esboço ----------
let solver: Promise<SolverEsboco> | null = null;
const obterSolver = () => (solver ??= SolverEsboco.criar(() => wasmPlaneGcs));

async function comandoEsboco(c: Comando, botao: HTMLElement) {
  concluirComandos();
  fecharAvaliacao();
  switch (c.id) {
    case "esboco":
      if (editor) sairEsboco();
      else await iniciarEsboco();
      return;
    case "relacao": {
      if (!editor) return avisar("Relações: abra um esboço primeiro.");
      const ops = editor.relacoesPossiveis();
      if (!ops.length) return avisar("Selecione entidades para relacionar (ex.: duas linhas → Paralelo).");
      abrirPopover(botao, ops.map((o) => ({ rotulo: `${o.simbolo}   ${o.rotulo}`, acao: o.aplicar })));
      return;
    }
    case "construcao":
      if (!editor) return avisar("Construção: abra um esboço primeiro.");
      if (editor.geosSelecionadas().length) editor.alternarConstrucaoSelecao();
      else {
        editor.construcao = !editor.construcao;
        avisar(editor.construcao ? "Próximas entidades serão de construção." : "Próximas entidades serão normais.");
        renderizarAbas();
        renderizarPainelEdicaoEsboco();
      }
      return;
    case "espelhoDinamico":
      if (!editor) return avisar("Espelhamento dinâmico: abra um esboço primeiro.");
      editor.alternarEspelhoDinamico();
      return;
    case "silhueta":
    case "intersecao":
      // um toque: abre o esboço (se preciso) e já traz o contorno/corte da peça
      if (!editor && !(await iniciarEsboco())) return;
      if (editor) {
        editor.trazerDoModelo(c.id);
        renderizarPainelEdicaoEsboco();
      }
      return;
    case "importarDxf":
      return escolherFonteDxf(botao);
    case "escalaReal":
      return void alternarEscalaReal();
    case "calibrarTela":
      return void calibrarTela();
    case "selecionarTudo":
      if (!editor) return avisar("Selecionar tudo: abra um esboço primeiro.");
      editor.selecionarTudo();
      return;
    case "exibirRelacoes":
      if (!editor) return avisar("Relações: abra um esboço primeiro.");
      editor.definirFerramenta(c.id);
      return;
    case "definirTotal":
      if (!editor) return avisar("Definir totalmente: abra um esboço primeiro.");
      editor.definirFerramenta(c.id);
      return;
    case "padraoLinearEsboco":
    case "padraoCircularEsboco":
      if (!editor) return avisar("Padrão de esboço: abra um esboço primeiro.");
      editor.definirFerramenta(c.id);
      return;
    default: {
      // "ferramenta:variante" (ex.: retangulo:centro) — a variante vai para o editor antes
      const [ferr, variante] = c.id.split(":") as [Ferramenta, string | undefined];
      if (!editor && !(await iniciarEsboco(ferr))) return;
      if (variante) editor!.definirVariante(ferr, variante);
      editor!.definirFerramenta(ferr);
    }
  }
}

/** Esboço selecionado (edita), ou novo no plano/face selecionado; senão pede plano/face. */
async function iniciarEsboco(ferramenta?: Ferramenta, dxf?: DxfPronto): Promise<boolean> {
  const f = featureSelecionada();
  if (f?.tipo === "esboco") {
    await editarEsboco(f, ferramenta);
    return true;
  }
  const abs = f ? esbocosAbsorvidos(f)[0] : undefined;
  if (abs) {
    const e = doc.features.find((x): x is FeatureEsboco => x.id === abs && x.tipo === "esboco");
    if (e) {
      await editarEsboco(e, ferramenta);
      return true;
    }
  }
  if (f?.tipo === "planoRef") {
    await suporteEscolhido({ tipo: "planoRef", id: f.id }, null, ferramenta);
    return true;
  }
  if (selecao?.tipo === "ref" && selecao.id !== "origem") {
    await suporteEscolhido({ tipo: "plano", plano: selecao.id, deslocamento: 0 }, null, ferramenta);
    return true;
  }
  const face = selPeca.length === 1 && selPeca[0].tipo === "face" && selPeca[0].ass.geom === "plano" ? selPeca[0] : null;
  if (face && face.tipo === "face" && face.ass.normal) {
    await suporteEscolhido(faceComoSuporte(face.ass.centro, face.ass.normal, face.ass), null, ferramenta);
    return true;
  }
  aguardando = { para: "esboco", ferramenta, ...(dxf ? { dxf } : {}) };
  avisar(dxf ? "Toque o plano na árvore ou a face plana da peça onde o DXF será importado." : "Toque um plano na árvore ou uma face plana da peça para esboçar.");
  atualizarStatus();
  return false;
}

/** Face plana → suporte de esboço com origem = projeção da origem do modelo. */
/** Suporte de esboço para um plano principal (XY/XZ/YZ) ou um plano de referência criado. */
function suporteDoPlano(id: string): SuporteEsboco {
  return id === "XY" || id === "XZ" || id === "YZ" ? { tipo: "plano", plano: id, deslocamento: 0 } : { tipo: "planoRef", id };
}

/** `ctx`: a face é de outro componente da montagem (edição em contexto). */
function faceComoSuporte(ponto: Vec3, normal: Vec3, face?: AssinaturaFace, ctx?: string): SuporteEsboco {
  const d = escalar(ponto, normal);
  return { tipo: "face", origem: normal.map((v) => v * d) as Vec3, normal, eixoX: eixoXParaNormal(normal), ...(face ? { face } : {}), ...(ctx ? { ctx } : {}) };
}

async function suporteEscolhido(suporte: SuporteEsboco, pontoTocado: Vec3 | null, ferramenta?: Ferramenta) {
  const para = aguardando?.para ?? "esboco";
  ferramenta ??= aguardando?.ferramenta;
  if (aguardando?.dxf) dxfPendente = aguardando.dxf;
  aguardando = null;
  limparSelPeca();
  if (para === "furo") return criarFuro(suporte, pontoTocado);
  const esb = novoEsboco(nomeNovo("esboco"), suporte);
  inserirFeature(esb);
  definirSel({ tipo: "feature", id: esb.id });
  alterou(true);
  await editarEsboco(esb, ferramenta);
}

async function editarEsboco(esb: FeatureEsboco, ferramenta?: Ferramenta) {
  if (editor) sairEsboco();
  concluirComandos();
  fecharAvaliacao();
  let s: SolverEsboco;
  try {
    s = await obterSolver();
  } catch (e) {
    avisar("Não foi possível carregar o solver de esboço: " + (e as Error).message);
    return;
  }
  try {
    referencial(esb.suporte);
  } catch (e) {
    return avisar((e as Error).message);
  }
  limparEsbocos();
  // as cotas no modelo trazem uma cópia fixa do esboço: sem tirar, o que for aparado/apagado
  // continuaria aparecendo por baixo do esboço em edição
  fecharCotasNoModelo();
  esconderBarraContexto();
  limparSelPeca();
  definirSel({ tipo: "feature", id: esb.id });
  snapshotEsboco = JSON.stringify(doc);
  const host: Hospedeiro = {
    viewport,
    solver: s,
    overlay: $("overlay-esboco"),
    alterou: (final) => alterou(final),
    atualizarInterface: () => {
      renderizarAbas();
      renderizarPainelEdicaoEsboco();
      atualizarStatus();
    },
    avisar,
    documento: () => doc,
    definirGlobal: (nome, valor) => {
      // as cotas ligadas acompanham já; o esboço em edição o editor resolve a seguir
      if (definirGlobal(doc, nome, valor)) propagarGlobal();
    },
    // edição em contexto: arestas, vértices e faces dos outros componentes (converter entidades)
    ...(contexto ? {
      refDoContexto: (x: number, y: number, filtro: TipoEntidade[], tolPx: number) => {
        const en = viewport.picarNoContexto(x, y, new Set(filtro), tolPx);
        return en ? refDoContexto(en) : null;
      },
      arestasDaFaceContexto: (x: number, y: number, tolPx: number) => {
        const en = viewport.picarNoContexto(x, y, new Set<TipoEntidade>(["face"]), tolPx);
        const t = viewport.topologiaContexto;
        if (!en || !t?.arestasDaFace) return null;
        const r = refDoContexto(en);
        if (!r) return [];
        const ctx = (r as { ctx?: string }).ctx;
        return (t.arestasDaFace[en.indice] ?? []).map((i) => ({ tipo: "aresta", ass: t.arestas[i], ctx }) as Referencia);
      },
    } : {}),
  };
  editor = new EditorEsboco(host, esb);
  editor.relacoesAuto = relacoesAutoLigadas(prefs);
  // a seleção acima redesenha os esboços da peça (ainda sem editor): tira essas cópias fixas,
  // senão o que for aparado/apagado continua aparecendo por baixo do esboço em edição
  limparEsbocos();
  fecharCotasNoModelo();
  aplicarDispositivo();
  renderizarPainelEdicaoEsboco();
  if (ferramenta) editor.definirFerramenta(ferramenta);
  prefs.aba = "sketch";
  salvarPrefs();
  mostrarPainel("esboco");
  aplicarEscalaReal();
  renderizarAbas();
  renderizarTudo();
  aplicarDxfPendente();
}

// ---------- importar DXF como esboço ----------

/** Escolhe de onde vem o DXF (cofre ou aparelho); o plano/face vem depois, como no Esboço novo. */
function escolherFonteDxf(ancora: HTMLElement = $("btn-menu")) {
  abrirPopover(ancora, [
    { rotulo: "Importar DXF do cofre (WJPDM)…", icone: "pasta", acao: () => void importarDxfDe("cofre") },
    { rotulo: "Importar DXF deste aparelho…", icone: "abrir", acao: () => void importarDxfDe("aparelho") },
  ]);
}

async function importarDxfDe(fonte: "cofre" | "aparelho") {
  let nome: string, texto: string;
  try {
    if (fonte === "cofre") {
      const a = await escolherDoCofre("cad", "Importar DXF do cofre", ["dxf"], "Desenhos DXF: .dxf", "Importar");
      if (!a) return;
      const r = await lerDoCofre(a.id);
      if (!r) return avisar("Não foi possível ler o DXF no cofre.");
      nome = a.nome;
      texto = r.texto;
    } else {
      const r = await escolherArquivo();
      if (!r?.texto && r?.texto !== "") return;
      nome = r.nome;
      texto = r.texto ?? "";
    }
  } catch (e) {
    return avisar(`Importar DXF: ${(e as Error).message}`);
  }
  let l: DxfLido;
  try {
    l = lerDxf(texto);
  } catch (e) {
    return avisar(`Importar DXF: ${(e as Error).message}`);
  }
  if (!l.ents.length) {
    abrirRelatorioDxf(nome, null, l);
    return;
  }
  const o = await abrirDialogoImportarDxf(nome, l);
  if (!o) return;
  const dxf: DxfPronto = { l, o };
  if (editor) {
    dxfPendente = dxf;
    return aplicarDxfPendente();
  }
  dxfPendente = dxf;
  const aberto = await iniciarEsboco(undefined, dxf);
  if (aberto) aplicarDxfPendente(); // caminhos sem editarEsboco no meio já consumiram; o resto fica nulo
  else dxfPendente = null; // esperando o plano/face: o pedido segue em `aguardando`
}

/** Importa no esboço aberto o DXF que estava esperando (e mostra o que entrou e o que ficou de fora). */
function aplicarDxfPendente() {
  const p = dxfPendente;
  dxfPendente = null;
  if (!p || !editor) return;
  try {
    const rel = editor.importarDxf(p.l, p.o);
    renderizarPainelEdicaoEsboco();
    avisar(resumoImportacao(rel));
    if (rel.naoSuportadas.size || rel.splinesAproximadas) abrirRelatorioDxf("", rel, p.l);
  } catch (e) {
    avisar(`Importar DXF: ${(e as Error).message}`);
  }
}

/** Relatório claro: o que entrou, o que foi aproximado e o que não é suportado (por tipo e camada). */
function abrirRelatorioDxf(nome: string, rel: RelatorioDxf | null, l: DxfLido) {
  const porTipo = new Map<string, Map<string, number>>();
  for (const n of l.nao) {
    const m = porTipo.get(n.tipo) ?? new Map<string, number>();
    m.set(n.camada, (m.get(n.camada) ?? 0) + 1);
    porTipo.set(n.tipo, m);
  }
  const linhasNao = [...porTipo].map(([t, m]): [string, string] => [t, [...m].map(([c, q]) => `${q} em ${c}`).join(", ")]);
  abrirJanela(
    "Importar DXF — relatório",
    `${rel ? `<p>${escapar(resumoImportacao(rel).split(" ⚠")[0])}</p>` : `<p><strong>${escapar(nome)}</strong>: não há nenhuma entidade que eu saiba importar.</p>`}
     ${linhasNao.length ? `<p><strong>Não suportadas, ficaram de fora do esboço:</strong></p>${tabela(linhasNao)}
     <p class="dica">Suportado: linha, arco, círculo, polilinha (com bojo), spline, elipse e ponto. Blocos (INSERT): explodir no CAD de origem. Texto, cotas e hachuras não entram no esboço.</p>` : ""}
     ${rel?.splinesAproximadas ? `<p class="dica">${rel.splinesAproximadas} spline(s) definida(s) por pontos de controle (NURBS) virou spline do esboço passando por pontos da curva (aproximação fiel).</p>` : ""}`,
  );
}

function renderizarPainelEdicaoEsboco() {
  if (!editor) return;
  const ed = editor;
  renderizarPainelEsboco(
    $("painel-comando"),
    ed,
    sairEsboco,
    (nome) => {
      ed.esb.nome = nome;
      alterou(true);
      atualizarStatus();
    },
    (ancora) => abrirPopover(ancora, ed.relacoesPossiveis().map((r) => ({ rotulo: `${r.simbolo}   ${r.rotulo}`, acao: r.aplicar }))),
  );
}

// ---------- escala real 1:1 ----------

/**
 * Liga/desliga a escala real: no esboço a vista fica de frente para o plano e travada em tamanho
 * real (1 mm na tela = 1 mm no esboço, pela calibração da tela); o dedo só arrasta a vista. A
 * escolha fica guardada e vale para os próximos esboços.
 */
async function alternarEscalaReal(ligar = !prefs.escalaReal) {
  let fonte = "";
  if (ligar && lerPxPorMm() === null) {
    // aparelho conhecido: calibra sozinho pela ficha da tela; senão, calibração com o usuário
    const auto = await pxPorMmAutomatico();
    if (auto) fonte = auto.fonte;
    else {
      avisar("Antes, calibre a escala da tela (uma vez por aparelho).", 6000);
      if ((await abrirCalibracao()) === null) return;
    }
  }
  prefs.escalaReal = ligar;
  salvarPrefs();
  aplicarEscalaReal();
  renderizarAbas();
  atualizarStatus();
  avisar(!ligar ? "Escala real desligada: zoom e rotação livres de novo."
    : `${fonte ? `Escala calibrada pela ficha do ${fonte}. ` : ""}${editor ? "Escala real 1:1: 1 mm na tela = 1 mm no esboço. Desenhe com a caneta (a régua pode ficar sobre a tela); um dedo arrasta a vista." : "Escala real 1:1 ligada: vale ao abrir um esboço."}`, 8000);
}

async function calibrarTela() {
  const v = await abrirCalibracao();
  if (v === null) return;
  aplicarEscalaReal();
  atualizarStatus();
  avisar(prefs.escalaReal ? "Calibração salva: a escala real 1:1 já usa o valor novo." : "Calibração salva. Ligue Escala real 1:1 para desenhar em tamanho real.");
}

/** Aplica a escala real: no esboço aberto (de frente, sem giro) ou na vista 3D (giro livre, zoom travado). */
/**
 * "Só o modelo": com a Escala 1:1 da peça ligada, um botão no canto superior direito da vista recolhe todas as
 * barras (topo, comandos, abas, árvore, vistas, rodapé) e deixa só o modelo em 1:1. Sai sozinho ao desligar a
 * escala ou abrir um esboço.
 */
function sincronizarSoModelo(forcarSair = false) {
  const wrap = document.querySelector(".viewport-wrap") as HTMLElement | null;
  if (!wrap) return;
  let b = document.getElementById("btn-so-modelo") as HTMLButtonElement | null;
  const pode = escala3D && !editor;
  if (!pode || forcarSair) document.body.classList.remove("so-modelo");
  if (!pode) return void b?.setAttribute("hidden", "");
  if (!b) {
    b = document.createElement("button");
    b.id = "btn-so-modelo";
    b.className = "btn-ic btn-so-modelo";
    b.onclick = () => {
      document.body.classList.toggle("so-modelo");
      sincronizarSoModelo();
      window.dispatchEvent(new Event("resize"));
    };
    wrap.appendChild(b);
  }
  const so = document.body.classList.contains("so-modelo");
  b.hidden = false;
  b.title = so ? "Mostrar as barras de novo" : "Só o modelo em 1:1: recolhe todas as barras";
  b.setAttribute("aria-label", b.title);
  b.setAttribute("aria-pressed", String(so));
  b.innerHTML = ICONES[so ? "recolher" : "maximizar"];
}

function aplicarEscalaReal() {
  sincronizarSoModelo();
  const px = lerPxPorMm();
  if (editor && prefs.escalaReal && px) {
    viewport.olharPlano(editor.referencial);
    viewport.travarEscala(px, editor.referencial);
  } else if (!editor && escala3D && px) viewport.travarEscala(px, null, true);
  else viewport.travarEscala(null);
}

/**
 * Liga/desliga a escala real 1:1 na vista 3D: 1 mm da peça = 1 mm medido na tela (calibração da
 * tela, a mesma do esboço). Zoom travado; girar e arrastar seguem livres. Desligar volta ao zoom anterior.
 */
async function alternarEscala3D(ligar = !escala3D) {
  if (editor) return avisar("No esboço use Escala 1:1 da aba Sketch.");
  let fonte = "";
  if (ligar && lerPxPorMm() === null) {
    const auto = await pxPorMmAutomatico();
    if (auto) fonte = auto.fonte;
    else {
      avisar("Antes, calibre a escala da tela (uma vez por aparelho).", 6000);
      if ((await abrirCalibracao()) === null) return;
    }
  }
  escala3D = ligar;
  try {
    if (ligar) sessionStorage.setItem(CHAVE_ESCALA_3D, "1");
    else sessionStorage.removeItem(CHAVE_ESCALA_3D);
  } catch {
    /* sem armazenamento: vale só agora */
  }
  aplicarEscalaReal();
  renderizarBarraVistas();
  renderizarAbas();
  avisar(!ligar ? "Escala real desligada: zoom livre, de volta ao zoom anterior."
    : `${fonte ? `Escala calibrada pela ficha do ${fonte}. ` : ""}Escala real 1:1: 50 mm na peça = 50 mm na tela. Zoom travado; gire e arraste à vontade; F centraliza o ponto tocado.`, 6000);
}

function sairEsboco() {
  if (!editor) return;
  const id = editor.esb.id;
  editor.gravarPendente();
  editor.fechar();
  editor = null;
  aplicarEscalaReal(); // volta à escala real da vista 3D, se estiver ligada nesta janela
  snapshotEsboco = null;
  instalarToqueCurto();
  definirSel({ tipo: "feature", id });
  mostrarPainel("arvore");
  renderizarAbas();
  renderizarTudo();
  regenerar();
  if (voltarParaFuro) {
    const f = doc.features.find((x) => x.id === voltarParaFuro);
    voltarParaFuro = null;
    if (f) {
      prefs.aba = "features";
      renderizarAbas();
      abrirComando(f, false);
      if (comando) comando.aba = "Posições";
      renderizarComando();
    }
  }
  if (recursoAposEsboco) {
    const cmd = recursoAposEsboco;
    recursoAposEsboco = null;
    if (arestasAposEsboco.length) selPeca = arestasAposEsboco;
    arestasAposEsboco = [];
    prefs.aba = "chapa";
    renderizarAbas();
    criarRecurso(cmd);
  }
}

/** ✕ no canto de confirmação: sai do esboço desfazendo tudo o que foi feito nele. */
function descartarEsboco() {
  if (!editor || !snapshotEsboco) return;
  if (!confirm("Descartar as alterações deste esboço?")) return;
  viewport.travarEscala(null);
  const s = snapshotEsboco;
  editor.fechar();
  editor = null;
  snapshotEsboco = null;
  voltarParaFuro = null;
  recursoAposEsboco = null;
  arestasAposEsboco = [];
  instalarToqueCurto();
  doc = JSON.parse(s);
  mostrarPainel("arvore");
  registrarPasso();
  salvarAutosave();
  renderizarAbas();
  renderizarTudo();
  regenerar();
}

// esboços visíveis fora da edição: os que ainda não viraram recurso e o selecionado
let camadasEsbocos: ReturnType<typeof construirCamada>[] = [];
function limparEsbocos() {
  for (const c of camadasEsbocos) {
    viewport.grupoEsboco.remove(c);
    descartarCamada(c);
  }
  camadasEsbocos = [];
}
function desenharEsbocos() {
  limparEsbocos();
  const usados = new Set(doc.features.flatMap(esbocosAbsorvidos));
  const { w, h } = viewport.tamanho();
  for (const f of ativas()) {
    if (f.tipo !== "esboco" || f.suprimida) continue;
    if (usados.has(f.id) && f.id !== idSelecionado()) continue;
    if (tipoOculto("esbocos") && f.id !== idSelecionado()) continue;
    let ref;
    try {
      ref = referencial(f.suporte);
    } catch {
      continue;
    }
    const c = construirCamada(f, { ref, mmPx: viewport.mmPorPixel(ref), resolucao: { w, h }, editando: false });
    viewport.grupoEsboco.add(c);
    camadasEsbocos.push(c);
  }
  viewport.pedirRender();
}

// ---------- furo assistido ----------

function iniciarFuro() {
  const face = selPeca.find((r): r is Extract<Referencia, { tipo: "face" }> => r.tipo === "face" && r.ass.geom === "plano");
  if (face?.ass.normal) {
    limparSelPeca();
    return criarFuro(faceComoSuporte(face.ass.centro, face.ass.normal, face.ass), pontoTocado ?? face.ass.centro);
  }
  aguardando = { para: "furo" };
  avisar("Furo: toque a face plana onde ficam os furos.");
  atualizarStatus();
}

/** Cria o esboço de posições na face (com um ponto onde se tocou) e abre o painel do furo. */
function criarFuro(suporte: SuporteEsboco, ponto: Vec3 | null) {
  const antes = JSON.stringify(doc);
  const esb = novoEsboco(nomeNovo("esboco"), suporte);
  esb.nome = `Posições do furo ${nomeNovo("furo")}`;
  const r = referencial(suporte);
  const rel: Vec3 = ponto ? [ponto[0] - r.origem[0], ponto[1] - r.origem[1], ponto[2] - r.origem[2]] : [0, 0, 0];
  op.pontoSolto(esb, op.ponto(esb, { x: escalar(rel, r.x), y: escalar(rel, r.y) }));
  inserirFeature(esb);
  const f = novaFeature("furo", nomeNovo("furo")) as FeatureFuro;
  f.esboco = esb.id;
  inserirFeature(f);
  abrirComando(f, true);
  if (comando) comando.snapshot = antes;
}

// ---------- Avaliar ----------

function comandoAvaliar(id: string) {
  // régua e escala real 1:1 só ligam/desligam a vista: não fecham o esboço nem outro comando
  if (id === "regua") return void alternarRegua(avisar);
  if (id === "escala3d") return void alternarEscala3D();
  if (editor) sairEsboco();
  concluirComandos();
  switch (id) {
    case "medir":
      if (avaliacao?.tipo === "medir") return fecharAvaliacao();
      {
        // entidades já selecionadas no modelo entram na medição (até duas)
        const pre = selPeca.slice(0, 2);
        fecharAvaliacao();
        avaliacao = { tipo: "medir", refs: pre };
        limparSelPeca();
        abrirJanela("Medir", "<p class='dica'>Toque faces, arestas ou vértices (até dois). Toque no vazio para limpar.</p>");
        if (pre.length) void atualizarMedida();
      }
      break;
    case "prop-secao":
      if (avaliacao?.tipo === "propSecao") return fecharAvaliacao();
      {
        const pre = selPeca.find((r) => r.tipo === "face" && r.ass.geom === "plano") ?? null;
        fecharAvaliacao();
        avaliacao = { tipo: "propSecao", ref: pre };
        limparSelPeca();
        if (pre) void mostrarPropSecao();
        else abrirJanela("Propriedades de seção", "<p class='dica'>Toque numa face plana (seção de um perfil, face de corte…).</p>");
      }
      break;
    case "massa":
      return void mostrarMassa();
    case "verificar":
      return void mostrarVerificacao();
    case "desempenho":
      return mostrarDesempenho();
    case "vista-secao":
      if (avaliacao?.tipo === "secao") return fecharAvaliacao();
      fecharAvaliacao();
      fecharJanela();
      avaliacao = { tipo: "secao", plano: "XY", desloc: 0, inverter: false };
      aplicarSecao();
      renderizarPainelAvaliacao();
      break;
    case "analise-inclinacao":
    case "analise-espessura":
    case "zebra":
    case "curvatura": {
      const tipo = Object.entries(mapaAnalise).find(([, v]) => v === id)![0] as Analise["tipo"];
      if (avaliacao?.tipo === "analise" && avaliacao.analise.tipo === tipo) return fecharAvaliacao();
      fecharAvaliacao();
      fecharJanela();
      const analise: Analise = tipo === "inclinacao" ? { tipo, direcao: [0, 1, 0], angulo: 1 }
        : tipo === "espessura" ? { tipo, alvo: 2 } : tipo === "zebra" ? { tipo, listras: 12 } : { tipo };
      avaliacao = { tipo: "analise", analise, plano: "XY" };
      viewport.definirAnalise(analise);
      renderizarPainelAvaliacao();
      break;
    }
  }
  renderizarAbas();
  renderizarBarraVistas();
}

function fecharAvaliacao() {
  if (!avaliacao) return;
  if (avaliacao.tipo === "secao") viewport.definirSecao(null);
  if (avaliacao.tipo === "analise") viewport.definirAnalise(null);
  avaliacao = null;
  atualizarStatus();
  fecharJanela();
  if (!comando && !editor) mostrarPainel("arvore");
  atualizarDestaques();
  renderizarAbas();
  renderizarBarraVistas();
}

/** ✓ na vista de seção/análise: fecha o painel mantendo o efeito (desliga tocando de novo). */
function fecharAvaliacaoMantendo() {
  mostrarPainel("arvore");
  avisar("Efeito mantido. Toque de novo no comando para desligar.");
}

async function atualizarMedida() {
  if (avaliacao?.tipo !== "medir") return;
  atualizarStatus();
  const refs = avaliacao.refs;
  if (!refs.length) return abrirJanela("Medir", "<p class='dica'>Toque faces, arestas ou vértices (até dois).</p>");
  try {
    const r = await kernel.medir(refs);
    const nomes = refs.map((x, i) => rotuloRef(x, i)).join(" · ");
    abrirJanela("Medir", `<p class="dica">${nomes}</p>${tabela(r.linhas.map((l) => [l.rotulo, l.valor]))}`);
  } catch (e) {
    abrirJanela("Medir", `<p class="prop-erro">${(e as Error).message}</p>`);
  }
}

function tabela(linhas: [string, string][]) {
  return `<table class="tabela">${linhas.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</table>`;
}

const num = (v: number, casas = 3) => (Math.abs(v) < 0.5 * 10 ** -casas ? 0 : v).toLocaleString("pt-BR", { maximumFractionDigits: casas });

/** Propriedades de seção da face plana escolhida (momentos de área no centroide). */
async function mostrarPropSecao() {
  if (avaliacao?.tipo !== "propSecao" || !avaliacao.ref) return;
  const titulo = "Propriedades de seção";
  try {
    const p = await kernel.propSecao(avaliacao.ref);
    const mm4 = (v: number) => `${num(v, 2)} mm⁴`, mm3 = (v: number) => `${num(v, 2)} mm³`;
    const U = p.nomeU, V = p.nomeV;
    abrirJanela(titulo, `${tabela([
      ["Área", `${num(p.area, 3)} mm²`],
      ["Centroide (X; Y; Z)", `${p.centroide.map((v) => num(v, 3)).join("; ")} mm`],
      ...(U === "u" ? [["Eixos do plano u / v", `${p.u.map((x) => num(x, 3)).join("; ")} / ${p.v.map((x) => num(x, 3)).join("; ")}`] as [string, string]] : []),
    ])}
    <p class="dica">No centroide, eixos paralelos a ${U} e ${V}:</p>
    ${tabela([
      [`I${U} (em torno de ${U})`, mm4(p.Iu)],
      [`I${V} (em torno de ${V})`, mm4(p.Iv)],
      [`I${U}${V} (produto)`, mm4(p.Iuv)],
      ["J polar", mm4(p.J)],
      [`W${U} (módulo de resistência)`, mm3(p.Wu)],
      [`W${V} (módulo de resistência)`, mm3(p.Wv)],
      [`k${U} / k${V} (raio de giração)`, `${num(p.ku, 3)} / ${num(p.kv, 3)} mm`],
    ])}
    <p class="dica">Principais:</p>
    ${tabela([
      ["I1 (máximo)", mm4(p.I1)],
      ["I2 (mínimo)", mm4(p.I2)],
      [`Ângulo de ${U} ao eixo 1`, textoAnguloPrincipal(p)],
    ])}
    <p class="dica">Toque outra face plana para trocar. W = I ÷ distância do centroide à fibra mais afastada.</p>`);
  } catch (e) {
    abrirJanela(titulo, `<p class="prop-erro">${(e as Error).message}</p>`);
  }
}

/** Avisos da saída (aeronave que não uniu…), com o nome do recurso. */
const textosDosAvisos = (avisos: ErroFeature[]) => avisos.map((a) => {
  const nome = doc.features.find((f) => f.id === a.id)?.nome;
  return nome ? `${nome}: ${a.mensagem}` : a.mensagem;
});
const htmlDosAvisos = (avisos: string[]) => avisos.map((t) => `<p class="prop-aviso">${escapar(t)}</p>`).join("");

async function mostrarMassa() {
  let p: Awaited<ReturnType<typeof kernel.massa>>;
  const une = ativas().some((f) => f.tipo === "aeronave" && !f.suprimida);
  if (une) avisar("Calculando a massa: unindo as partes da aeronave, pode levar alguns segundos.", 600_000);
  try {
    p = await kernel.massa();
    if (une) $("aviso").hidden = true;
  } catch (e) {
    if (une) $("aviso").hidden = true;
    return abrirJanela("Propriedades de massa", `<p class="prop-erro">${(e as Error).message}</p>`);
  }
  const m = doc.material ? MATERIAIS[doc.material] : undefined;
  const rho = (m?.densidade ?? 1) * 1e-3; // g/mm³
  const massa = p.volume * rho;
  const I = p.inercia.map((v) => v * rho);
  const linhas: [string, string][] = [
    ["Material", m ? m.nome : "não especificado (densidade 1 g/cm³)"],
    ["Densidade", `${num(m?.densidade ?? 1)} g/cm³`],
    ["Massa", `${num(massa, 2)} g`],
    ["Volume", `${num(p.volume, 2)} mm³`],
    ["Área de superfície", `${num(p.area, 2)} mm²`],
    ["Centro de massa (mm)", p.centro.map((v) => num(v)).join("; ")],
    ["Momentos principais (g·mm²)", p.principais.map((v) => num(v * rho, 1)).join("; ")],
    ["Eixos principais", p.eixos.map((e) => `(${e.map((v) => num(v)).join("; ")})`).join(" ")],
    ["Lxx; Lyy; Lzz no CM (g·mm²)", I.slice(0, 3).map((v) => num(v, 1)).join("; ")],
    ["Lxy; Lxz; Lyz", I.slice(3).map((v) => num(v, 1)).join("; ")],
  ];
  if (p.aeronaveUnida) linhas.unshift(["Aeronave", "partes unidas num corpo só (material comum contado uma vez)"]);
  const avisos = textosDosAvisos(p.avisos ?? []);
  if (p.malhasAbertas) avisos.push(`${p.malhasAbertas} corpo(s) de malha (STL) aberto(s) ficaram fora da conta: sem volume não há massa.`);
  abrirJanela("Propriedades de massa", `${htmlDosAvisos(avisos)}${tabela(linhas)}
    <div class="prop-rodape"><button id="massa-material">Material…</button><button id="massa-copiar">Copiar</button></div>`);
  $("massa-material").onclick = () => escolherMaterial($("massa-material"));
  $("massa-copiar").onclick = () => void navigator.clipboard?.writeText([...avisos, ...linhas.map((l) => l.join(": "))].join("\n"));
}

async function mostrarVerificacao() {
  try {
    const v = await kernel.verificar();
    abrirJanela("Verificar", tabela([
      ["Resultado", v.valida ? "✅ Geometria válida" : "❌ Geometria inválida"],
      ["Faces", String(v.faces)],
      ["Arestas", String(v.arestas)],
      ["Arestas curtas (< 0,01 mm)", String(v.arestasCurtas)],
      ["Menor aresta", `${num(v.menorAresta, 4)} mm`],
      ["Menor face", `${num(v.menorFace, 4)} mm²`],
    ]));
  } catch (e) {
    abrirJanela("Verificar", `<p class="prop-erro">${(e as Error).message}</p>`);
  }
}

function mostrarDesempenho() {
  const total = tempos.reduce((s, t) => s + t.ms, 0);
  const linhas = [...tempos].sort((a, b) => b.ms - a.ms).map((t): [string, string] => [
    doc.features.find((f) => f.id === t.id)?.nome ?? t.id, `${num(t.ms, 0)} ms (${num((100 * t.ms) / (total || 1), 0)}%)`,
  ]);
  abrirJanela("Desempenho da reconstrução", `<p class="dica">Total: ${num(total, 0)} ms · ${tempos.length} recursos</p>${tabela(linhas)}`);
}

const NORMAL_PLANO: Record<Plano, Vec3> = { XY: [0, 0, 1], XZ: [0, 1, 0], YZ: [1, 0, 0] };

function aplicarSecao() {
  if (avaliacao?.tipo !== "secao") return;
  const n = NORMAL_PLANO[avaliacao.plano];
  const s = avaliacao.inverter ? -1 : 1;
  const d = avaliacao.desloc;
  viewport.definirSecao({ normal: n.map((v) => v * s) as Vec3, ponto: n.map((v) => v * d) as Vec3 });
}

function renderizarPainelAvaliacao() {
  const a = avaliacao;
  if (!a || a.tipo === "medir" || a.tipo === "propSecao") return;
  mostrarPainel("comando");
  const painel = $("painel-comando");
  const titulo = a.tipo === "secao" ? "Vista de seção"
    : { inclinacao: "Análise de inclinação", espessura: "Análise de espessura", zebra: "Listras zebra", curvatura: "Curvatura" }[a.analise.tipo];
  painel.innerHTML = `<div class="pc-cabecalho"><h2 class="pc-titulo">${titulo}</h2><button class="pc-ok" title="Manter">✓</button><button class="pc-cancelar" title="Desligar">✕</button></div>`;
  painel.querySelector<HTMLElement>(".pc-ok")!.onclick = fecharAvaliacaoMantendo;
  painel.querySelector<HTMLElement>(".pc-cancelar")!.onclick = fecharAvaliacao;
  const caixa = document.createElement("section");
  caixa.className = "pc-caixa";
  const corpo = document.createElement("div");
  corpo.className = "pc-caixa-corpo";
  caixa.append(corpo);
  painel.append(caixa);
  const campoSel = (rot: string, valor: string, ops: [string, string][], mudar: (v: string) => void) => {
    const l = document.createElement("label");
    l.className = "campo";
    l.innerHTML = `<span class="campo-rotulo">${rot}</span>`;
    const s = document.createElement("select");
    for (const [v, r] of ops) s.add(new Option(r, v));
    s.value = valor;
    s.onchange = () => mudar(s.value);
    l.append(s);
    corpo.append(l);
  };
  const campoNum = (rot: string, valor: number, un: string, mudar: (v: number) => void, faixa?: [number, number]) => {
    const l = document.createElement("label");
    l.className = "campo";
    l.innerHTML = `<span class="campo-rotulo">${rot}</span>`;
    const g = document.createElement("div");
    g.className = "num";
    const inp = document.createElement("input");
    inp.inputMode = "decimal";
    inp.value = String(valor);
    inp.onchange = () => {
      const v = avaliarExpressao(inp.value, new Map());
      if (Number.isFinite(v)) mudar(v);
    };
    g.append(inp, Object.assign(document.createElement("span"), { className: "unidade", textContent: un }));
    l.append(g);
    if (faixa) {
      const r = document.createElement("input");
      r.type = "range";
      r.min = String(faixa[0]);
      r.max = String(faixa[1]);
      r.step = "0.1";
      r.value = String(valor);
      r.oninput = () => {
        inp.value = r.value;
        mudar(Number(r.value));
      };
      l.append(r);
    }
    corpo.append(l);
  };
  const inverter = (rot: string, acao: () => void) => {
    const b = document.createElement("button");
    b.className = "pc-inverter";
    b.textContent = `⇅ ${rot}`;
    b.onclick = acao;
    corpo.append(b);
  };
  const planos: [string, string][] = [["XY", "Plano Frontal"], ["XZ", "Plano Superior"], ["YZ", "Plano Lateral"]];
  if (a.tipo === "secao") {
    const t = viewport.topologia;
    const ext = t?.vertices.length ? Math.max(...t.vertices.flatMap((v) => v.map(Math.abs)), 10) : 50;
    campoSel("Seção 1: plano", a.plano, planos, (v) => { a.plano = v as Plano; aplicarSecao(); });
    campoNum("Deslocamento", a.desloc, "mm", (v) => { a.desloc = v; aplicarSecao(); }, [-ext, ext]);
    inverter("Inverter lado", () => { a.inverter = !a.inverter; aplicarSecao(); });
    corpo.insertAdjacentHTML("beforeend", "<p class='dica'>A tampa laranja mostra o material cortado (só visual; a peça não muda).</p>");
  } else {
    const an = a.analise;
    const atualizar = () => {
      viewport.definirAnalise(an);
      mostrarLegendaAnalise();
    };
    if (an.tipo === "inclinacao") {
      campoSel("Direção de extração (normal do plano)", a.plano, planos, (v) => { a.plano = v as Plano; an.direcao = NORMAL_PLANO[a.plano]; atualizar(); });
      campoNum("Ângulo de inclinação", an.angulo, "°", (v) => { an.angulo = v; atualizar(); });
      inverter("Inverter direção", () => { an.direcao = an.direcao.map((x) => -x) as Vec3; atualizar(); });
    } else if (an.tipo === "espessura") {
      campoNum("Espessura alvo", an.alvo, "mm", (v) => { an.alvo = v; atualizar(); });
    } else if (an.tipo === "zebra") {
      campoNum("Nº de listras", an.listras, "", (v) => { an.listras = Math.max(2, Math.round(v)); atualizar(); });
    }
    corpo.insertAdjacentHTML("beforeend", `<p class="dica legenda-analise"></p>`);
    mostrarLegendaAnalise();
  }
}

function mostrarLegendaAnalise() {
  const el = $("painel-comando").querySelector(".legenda-analise");
  if (el) el.textContent = viewport.infoAnalise;
}

/**
 * STL grande ao abrir: simplificar para quantos triângulos (0 = abrir como está; -1 = sólido na forma
 * exata, sem simplificar; null = desistir).
 * Até o limite do sólido o STL vira sólido editável; acima, corpo de malha (ver e medir).
 */
/** STL com triângulos vazios (0, 0, 0): o arquivo veio incompleto do programa que o exportou. */
function textoVazios(vazios: number, n: number): string {
  return `Atenção: ${vazios.toLocaleString("pt-BR")} dos ${n.toLocaleString("pt-BR")} triângulos (${Math.round((vazios / n) * 100)}%) deste STL estão vazios (todos os vértices em 0, 0, 0). O arquivo veio incompleto do programa que o exportou, e a peça mostra falhas onde esses triângulos deveriam estar. Exporte de novo (de preferência em STEP).`;
}

function escolherSimplificacao(nome: string, n: number, tamanho: number, vazios = 0): Promise<number | null> {
  const fmt = (x: number) => x.toLocaleString("pt-BR");
  const todas: [number, string][] = [
    [5000, "sólido editável, mais rápido de editar"],
    [LIMITE_TRIANGULOS_SOLIDO, "sólido editável, mais detalhe"],
    [50000, "corpo de malha leve (ver e medir)"],
    [200000, "corpo de malha detalhado (ver e medir)"],
  ];
  const opcoes = todas.filter(([x]) => x < n);
  // diálogo próprio sobre a página inteira: funciona também na tela inicial (sem documento aberto)
  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo";
  fundo.innerHTML = `
    <div class="dialogo dialogo-stl" role="dialog" aria-modal="true" aria-labelledby="simp-titulo">
      <header><strong id="simp-titulo">STL grande</strong></header>
      <div class="dialogo-corpo">
        <p><strong>${escapar(nome)}</strong>: ${fmt(n)} triângulos (${(tamanho / 1e6).toFixed(0)} MB).</p>
        ${vazios ? `<p class="aviso-stl">${textoVazios(vazios, n)}</p>` : ""}
        <p class="dica">Até ${fmt(LIMITE_TRIANGULOS_SOLIDO)} triângulos o STL vira <strong>sólido editável</strong>
          (cortes, furos, filetes, mover/deslocar faces). Acima disso fica como corpo de malha: só ver e medir.
          Simplificar junta vértices próximos e mantém a forma (o volume muda pouco), mas pode abrir a malha:
          para cortar/dividir prefira a <strong>forma exata</strong>.</p>
        <div class="lista-simplificar">
          ${n <= LIMITE_SOLIDO_EXATO ? `<button data-alvo="-1">Sólido editável sem simplificar — forma exata (${fmt(n)} triângulos; abrir e editar ficam mais lentos)</button>` : ""}
          ${opcoes.map(([x, d]) => `<button data-alvo="${x}">Simplificar para ${fmt(x)} — ${d}</button>`).join("")}
          <label class="campo">Outro número de triângulos <input id="simp-outro" type="number" min="100" step="1000" value="20000" inputmode="numeric"></label>
          <button data-alvo="outro">Simplificar para o número acima</button>
          <button data-alvo="0">Abrir como está (${fmt(n)} triângulos, corpo de malha)</button>
        </div>
      </div>
      <footer><button data-alvo="cancelar">Cancelar</button></footer>
    </div>`;
  document.body.append(fundo);
  return new Promise((ok) => {
    const fim = (v: number | null) => {
      fundo.remove();
      ok(v);
    };
    fundo.querySelectorAll<HTMLButtonElement>("[data-alvo]").forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.alvo;
        if (a === "cancelar") return fim(null);
        if (a !== "outro") return fim(Number(a));
        const v = Math.round(Number(fundo.querySelector<HTMLInputElement>("#simp-outro")!.value));
        if (!Number.isFinite(v) || v < 100) return avisar("Escolha pelo menos 100 triângulos.");
        fim(v >= n ? 0 : v);
      };
    });
  });
}

function abrirJanela(titulo: string, html: string) {
  $("janela").classList.remove("larga");
  $("janela-titulo").textContent = titulo;
  $("janela-corpo").innerHTML = html;
  $("janela").hidden = false;
}
function fecharJanela() {
  $("janela").hidden = true;
  $("janela").classList.remove("larga");
}
$("janela-fechar").onclick = () => {
  fecharJanela();
  if (avaliacao?.tipo === "medir" || avaliacao?.tipo === "propSecao") fecharAvaliacao();
};

// ---------- chapa metálica: planificar, DXF, tabela ----------

/** Vista planificada da chapa ligada (o kernel troca a peça pelo planificado). */
let planificado = false;
const temChapa = () => ativas().some((x) => ehBaseChapa(x) && !x.suprimida);

function alternarPlanificado(liga = !planificado) {
  if (liga && !temChapa()) return avisar("Planificar: a peça não tem chapa metálica (comece por uma Flange base).");
  if (liga === planificado) return;
  planificado = liga;
  limparSelPeca();
  renderizarAbas();
  renderizarArvore();
  regenerar();
  primeiraRegeneracao = true; // enquadra a peça na nova forma
  avisar(liga ? "Vista planificada (linhas de dobra em laranja). Toque Planificar de novo para dobrar." : "Chapa dobrada.");
}

async function comandoChapa(id: string) {
  if (editor) sairEsboco();
  concluirComandos();
  if (id === "planificar") return alternarPlanificado();
  if (id === "material") return abrirTabelaChapa();
  if (!temChapa()) return avisar("Exportar DXF: a peça não tem chapa metálica (comece por uma Flange base).");
  try {
    const { dxf, resumo } = await kernel.dxf(doc.nome);
    baixar(new Blob([dxf], { type: "application/dxf" }), "dxf");
    const mat = MATERIAIS[doc.material ?? ""];
    const massa = mat ? (resumo.area * resumo.espessura * mat.densidade) / 1000 : null;
    abrirJanela("Lista de corte (planificado)", `
      <table class="tabela">
        <tr><td>Caixa delimitadora</td><td>${num(resumo.largura)} × ${num(resumo.altura)} mm</td></tr>
        <tr><td>Espessura</td><td>${num(resumo.espessura)} mm</td></tr>
        <tr><td>Raio de dobra · fator K</td><td>${num(resumo.raio)} mm · ${num(resumo.fatorK)}</td></tr>
        <tr><td>Nº de dobras</td><td>${resumo.dobras}</td></tr>
        <tr><td>Comprimento de corte</td><td>${num(resumo.comprimentoCorte)} mm</td></tr>
        <tr><td>Recortes internos</td><td>${resumo.recortes}</td></tr>
        <tr><td>Área da chapa</td><td>${num(resumo.area)} mm²</td></tr>
        <tr><td>Material · massa</td><td>${mat ? `${escapar(mat.nome)} · ${num(massa!)} g` : "— (defina em Avaliar → Massa)"}</td></tr>
      </table>
      <p class="dica">DXF R12 em mm baixado. Camadas: CONTORNO, DOBRA_CIMA, DOBRA_BAIXO e NOTAS (ângulo, raio e sentido de cada dobra).</p>`);
  } catch (e) {
    avisar("Exportar DXF: " + (e as Error).message);
  }
}

/** Tabela de material/espessura: toca numa linha para aplicar na Flange base. */
function abrirTabelaChapa() {
  const fb = ativas().find((x): x is FeatureBaseChapa => ehBaseChapa(x) && !x.suprimida);
  const atual = fb ? `${fb.espessura}|${fb.raio}|${fb.fatorK}` : "";
  const linhas = TABELA_CHAPA.map((l, i) => {
    const sel = atual === `${l.espessura}|${l.raio}|${l.k}` && fb?.tabela.startsWith(l.material);
    return `<tr data-i="${i}" class="${sel ? "sel" : ""}" style="cursor:pointer"><td>${l.material}</td><td>${num(l.espessura)}</td><td>${num(l.raio)}</td><td>${num(l.k)}</td></tr>`;
  }).join("");
  abrirJanela("Material / espessura / fator K", `
    <p class="dica">${fb ? `Toque numa linha para aplicar em <b>${escapar(fb.nome)}</b> (vale para toda a chapa). Valores próprios: edite a Flange base.` : "Crie uma Flange base para aplicar a tabela."}</p>
    <table class="tabela"><tr><th>Material</th><th>Espessura</th><th>Raio interno</th><th>Fator K</th></tr>${linhas}</table>
    <p class="dica">Referência para dobra no ar com raio ≈ espessura. Ajuste raio e K ao ferramental de quem vai dobrar.</p>`);
  if (!fb) return;
  $("janela-corpo").querySelectorAll<HTMLTableRowElement>("tr[data-i]").forEach((tr) => {
    tr.onclick = () => {
      const l = TABELA_CHAPA[Number(tr.dataset.i)];
      Object.assign(fb, { tabela: `${l.material}|${l.espessura}`, espessura: l.espessura, raio: l.raio, fatorK: l.k });
      alterou(true);
      abrirTabelaChapa();
    };
  });
}

// ---------- equações ----------

const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function abrirEquacoes() {
  const vars = doc.variaveis ?? [];
  const { valores, erros } = resolverVariaveis(vars);
  const eqs = Object.entries(doc.equacoes ?? {});
  const linhasVars = vars.map((v, i) => `
    <tr><td><input data-i="${i}" data-k="nome" value="${escapar(v.nome)}" /></td>
    <td><input data-i="${i}" data-k="expr" value="${escapar(v.expr)}" /></td>
    <td>${erros.includes(v.nome) ? "⚠" : num(valores.get(v.nome) ?? NaN)}</td>
    <td><button data-x="${i}" class="btn-ic">✕</button></td></tr>`).join("");
  const linhasEq = eqs.map(([k, e]) => {
    const [fid, ...cam] = k.split(".");
    const f = doc.features.find((x) => x.id === fid);
    return `<tr><td>${escapar(f?.nome ?? "?")} · ${escapar(cam.join("."))}</td><td>${escapar(e)}</td><td>${num(avaliarExpressao(e, valores))}</td><td><button data-eq="${escapar(k)}" class="btn-ic">✕</button></td></tr>`;
  }).join("");
  abrirJanela("Equações e variáveis globais", `
    <p class="dica">Use nos campos numéricos como <b>=nome</b> (ex.: <b>=largura/2</b>). Funções: sin, cos, tan (graus), sqrt, abs, min, max, round, if(cond; a; b).</p>
    <table class="tabela edicao"><tr><th>Nome</th><th>Valor / expressão</th><th>=</th><th></th></tr>${linhasVars}</table>
    <div class="prop-rodape"><button id="eq-nova">+ Variável</button><button id="eq-aplicar" class="destaque">Aplicar</button></div>
    ${eqs.length ? `<h3 class="prop-titulo">Equações nos recursos</h3><table class="tabela">${linhasEq}</table>` : ""}`);
  const corpo = $("janela-corpo");
  const lerTabela = () => {
    const novas = vars.map((v) => ({ ...v }));
    corpo.querySelectorAll<HTMLInputElement>("input[data-i]").forEach((inp) => {
      const v = novas[Number(inp.dataset.i)];
      if (inp.dataset.k === "nome") v.nome = inp.value.trim().replace(/[^\wÀ-ſ]/g, "_");
      else v.expr = inp.value.trim();
    });
    return novas;
  };
  $("eq-nova").onclick = () => {
    doc.variaveis = [...lerTabela(), { nome: `var${vars.length + 1}`, expr: "10" }];
    abrirEquacoes();
  };
  $("eq-aplicar").onclick = () => {
    doc.variaveis = lerTabela();
    alterou(true);
    abrirEquacoes();
  };
  corpo.querySelectorAll<HTMLElement>("[data-x]").forEach((b) => (b.onclick = () => {
    doc.variaveis = lerTabela().filter((_, i) => i !== Number(b.dataset.x));
    alterou(true);
    abrirEquacoes();
  }));
  corpo.querySelectorAll<HTMLElement>("[data-eq]").forEach((b) => (b.onclick = () => {
    delete doc.equacoes![b.dataset.eq!];
    alterou(true);
    abrirEquacoes();
  }));
}

// ---------- barra de vistas (flutuante no viewport) ----------
const VISTAS: [Vista, string, string][] = [
  ["frontal", "Frontal", "Ctrl+1"],
  ["traseira", "Posterior", "Ctrl+2"],
  ["esquerda", "Esquerda", "Ctrl+3"],
  ["direita", "Direita", "Ctrl+4"],
  ["superior", "Superior", "Ctrl+5"],
  ["inferior", "Inferior", "Ctrl+6"],
  ["iso", "Isométrica", "Ctrl+7"],
];
const ESTILOS: [EstiloExibicao, string, NomeIcone][] = [
  ["sombreado-arestas", "Sombreado com arestas", "estiloSombreadoArestas"],
  ["sombreado", "Sombreado", "estiloSombreado"],
  ["arestas", "Só arestas", "estiloArestas"],
];

/** Plano associado à seleção atual (para "Normal a"). */
function planoDaSelecao(): SuporteEsboco | null {
  if (selecao?.tipo === "ref") return selecao.id === "origem" ? null : { tipo: "plano", plano: selecao.id, deslocamento: 0 };
  const face = selPeca.find((r): r is Extract<Referencia, { tipo: "face" }> => r.tipo === "face" && r.ass.geom === "plano");
  if (face?.ass.normal) return faceComoSuporte(face.ass.centro, face.ass.normal);
  const f = featureSelecionada();
  if (f?.tipo === "esboco") return f.suporte;
  if (f?.tipo === "planoRef") return { tipo: "planoRef", id: f.id };
  const abs = f ? esbocosAbsorvidos(f)[0] : undefined;
  if (abs) {
    const e = doc.features.find((x) => x.id === abs);
    if (e?.tipo === "esboco") return e.suporte;
  }
  return null;
}

function normalA() {
  const p = editor ? editor.esb.suporte : planoDaSelecao();
  if (!p) return avisar("Selecione um plano, face plana ou esboço.");
  try {
    viewport.olharPlano(referencial(p));
  } catch (e) {
    avisar((e as Error).message);
  }
}

function abrirSeletorVistas(ancora: HTMLElement) {
  abrirPopover(ancora, [
    ...VISTAS.map(([v, r, k]) => ({ rotulo: `${r}  ·  ${k}`, acao: () => viewport.definirVista(v) })),
    { rotulo: "Normal a  ·  Ctrl+8", icone: "normalA" as NomeIcone, acao: normalA },
  ]);
}

const TIPOS_ITENS: [TipoItem, string][] = [["planos", "Planos"], ["eixos", "Eixos"], ["origem", "Origem"], ["esbocos", "Esboços"]];

/**
 * Barra de vistas no topo do viewport, recolhida numa setinha para não ocupar a tela:
 * ampliar para caber, zoom por área, vista de seção, orientação, ocultar/mostrar itens e
 * configurações de vista.
 */
// a régua liga/desliga o botão da barra de vistas
window.addEventListener("wjcad:regua", () => { renderizarBarraVistas(); renderizarAbas(); });

function renderizarBarraVistas() {
  sincronizarSoModelo();
  const barra = $("barra-vistas");
  barra.innerHTML = "";
  const aberta = !!prefs.barraVistasAberta;
  barra.classList.toggle("aberta", aberta);
  const seta = document.createElement("button");
  seta.className = "btn-ic seta-vistas";
  seta.title = aberta ? "Recolher a barra de vistas" : "Ferramentas de vista";
  seta.setAttribute("aria-label", seta.title);
  seta.setAttribute("aria-expanded", String(aberta));
  seta.innerHTML = ICONES[aberta ? "setaCima" : "setaBaixo"];
  seta.onclick = () => {
    prefs.barraVistasAberta = !aberta;
    salvarPrefs();
    fecharPopover();
    renderizarBarraVistas();
  };
  barra.appendChild(seta);
  if (!aberta) return;

  const caixa = document.createElement("div");
  caixa.className = "caixa-vistas";
  barra.appendChild(caixa);
  const botao = (icone: NomeIcone, titulo: string, acao: (b: HTMLButtonElement) => void, pressionado = false, menu = false) => {
    const b = document.createElement("button");
    b.className = `btn-ic${menu ? " com-menu" : ""}`;
    b.title = titulo;
    b.setAttribute("aria-label", titulo);
    b.setAttribute("aria-pressed", String(pressionado));
    b.innerHTML = ICONES[icone] + (menu ? `<span class="mini-seta">▾</span>` : "");
    b.onclick = () => acao(b);
    caixa.appendChild(b);
    return b;
  };

  botao("enquadrar", escala3D ? "Centralizar o ponto tocado (F) — escala real ligada, o zoom não muda" : "Ampliar para caber (F)", () => viewport.enquadrar());
  botao("escalaReal", "Escala real 1:1 (1): a peça no tamanho real da tela; zoom travado, gira e arrasta livre", () => void alternarEscala3D(), escala3D);
  botao("regua", "Régua em escala real: ponteiros de início e fim para medir objetos", () => void alternarRegua(avisar), reguaAberta());
  botao("vistaAnterior", "Vista anterior (volta o último giro, zoom ou troca de vista)", () => (viewport.temVistaAnterior ? viewport.vistaAnterior() : avisar("Não há vista anterior.")));
  botao("zoomArea", "Zoom por área: arraste um retângulo", () => iniciarZoomArea(), zoomAreaAtivo);
  botao("vistaSecao", "Vista de seção", () => comandoAvaliar("vista-secao"), avaliacao?.tipo === "secao");
  botao("vistas", "Orientação da vista (Espaço)", (b) => abrirSeletorVistas(b), false, true);
  const algoOculto = !!prefs.ocultarTudo || !!prefs.tiposOcultos?.length;
  botao(algoOculto ? "olhoFechado" : "olho", "Ocultar/mostrar itens", (b) => abrirOcultarItens(b), algoOculto, true);
  botao("configVista", "Configurações de vista", (b) => abrirConfigVista(b), false, true);
  botao("filtroSelecao", filtroLigado() ? "Filtro de seleção (ligado) · F5" : "Filtro de seleção · F5", (b) => abrirFiltroSelecao(b), filtroLigado(), true);
}

function alternarTipoOculto(t: TipoItem | "tudo") {
  if (t === "tudo") prefs.ocultarTudo = !prefs.ocultarTudo;
  else {
    const lista = new Set(prefs.tiposOcultos ?? []);
    if (lista.has(t)) lista.delete(t);
    else lista.add(t);
    prefs.tiposOcultos = [...lista];
  }
  salvarPrefs();
  aplicarVisibilidadeRefs();
  mostrarReferenciasExtras();
  if (!editor) desenharEsbocos();
  renderizarBarraVistas();
}

function abrirOcultarItens(b: HTMLElement) {
  abrirPopover(b, [
    {
      rotulo: prefs.ocultarTudo ? "Mostrar os tipos de novo" : "Ocultar todos os tipos",
      icone: prefs.ocultarTudo ? "olho" : "olhoFechado",
      marcado: !!prefs.ocultarTudo,
      acao: () => alternarTipoOculto("tudo"),
    },
    ...TIPOS_ITENS.map(([t, r]) => ({
      rotulo: `${r}${prefs.ocultarTudo ? " (ocultos por \"todos os tipos\")" : ""}`,
      icone: (tipoOculto(t) ? "olhoFechado" : "olho") as NomeIcone,
      marcado: !tipoOculto(t),
      acao: () => alternarTipoOculto(t),
    })),
  ]);
}

function abrirConfigVista(b: HTMLElement) {
  abrirPopover(b, [
    ...ESTILOS.map(([e, r, ic]) => ({
      rotulo: r,
      icone: ic,
      marcado: e === prefs.estilo,
      acao: () => {
        prefs.estilo = e;
        salvarPrefs();
        viewport.definirEstilo(e);
        renderizarBarraVistas();
      },
    })),
  ]);
}

// ---------- zoom por área ----------

let zoomAreaAtivo = false;

/** Arrastar um retângulo no viewport para ampliá-lo (Esc ou toque sem arrastar cancela). */
function iniciarZoomArea() {
  if (zoomAreaAtivo) return;
  zoomAreaAtivo = true;
  renderizarBarraVistas();
  avisar("Zoom por área: arraste um retângulo sobre a região a ampliar.");
  const vp = $("viewport");
  const capa = document.createElement("div");
  capa.className = "capa-zoom-area";
  const ret = document.createElement("div");
  ret.className = "retangulo-zoom";
  capa.appendChild(ret);
  vp.appendChild(capa);
  let ini: { x: number; y: number } | null = null;
  const fim = () => {
    zoomAreaAtivo = false;
    capa.remove();
    document.removeEventListener("keydown", esc, true);
    renderizarBarraVistas();
  };
  const esc = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    fim();
  };
  document.addEventListener("keydown", esc, true);
  capa.onpointerdown = (e) => {
    ini = { x: e.clientX, y: e.clientY };
    capa.setPointerCapture(e.pointerId);
  };
  capa.onpointermove = (e) => {
    if (!ini) return;
    const r = vp.getBoundingClientRect();
    Object.assign(ret.style, {
      display: "block",
      left: `${Math.min(ini.x, e.clientX) - r.left}px`,
      top: `${Math.min(ini.y, e.clientY) - r.top}px`,
      width: `${Math.abs(e.clientX - ini.x)}px`,
      height: `${Math.abs(e.clientY - ini.y)}px`,
    });
  };
  capa.onpointerup = (e) => {
    if (ini) viewport.ampliarArea(ini.x, ini.y, e.clientX, e.clientY);
    fim();
  };
  capa.onpointercancel = fim;
}

interface ItemPopover {
  rotulo: string;
  icone?: NomeIcone;
  marcado?: boolean;
  acao: () => void;
  /** Ponteiro sobre o item (ex.: realçar a entidade no modelo). */
  aoPassar?: () => void;
}

let popoverAberto: HTMLElement | null = null;
function fecharPopover() {
  popoverAberto?.remove();
  popoverAberto = null;
}

function abrirPopover(ancora: HTMLElement | { x: number; y: number }, itens: ItemPopover[]) {
  const titulo = ancora instanceof HTMLElement ? ancora.title || ancora.textContent || "" : "cursor";
  const reabrir = popoverAberto?.dataset.ancora !== titulo;
  fecharPopover();
  if (!reabrir) return;
  const p = document.createElement("div");
  p.className = "popover";
  p.dataset.ancora = titulo;
  for (const it of itens) {
    const b = document.createElement("button");
    b.innerHTML = `${it.icone ? ICONES[it.icone] : ""}<span>${it.rotulo}</span>${it.marcado ? "<b>✓</b>" : ""}`;
    b.onclick = () => {
      fecharPopover();
      it.acao();
    };
    if (it.aoPassar) b.onpointerenter = it.aoPassar;
    p.appendChild(b);
  }
  document.body.appendChild(p);
  const r = ancora instanceof HTMLElement ? ancora.getBoundingClientRect() : { left: ancora.x, bottom: ancora.y };
  const largura = p.offsetWidth, altura = p.offsetHeight;
  p.style.top = `${Math.max(8, Math.min(r.bottom + 6, window.innerHeight - altura - 8))}px`;
  p.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - largura - 8))}px`;
  popoverAberto = p;
}

document.addEventListener("pointerdown", (e) => {
  const alvo = e.target as HTMLElement;
  const b = alvo.closest("button");
  const ehAncora = !!b && (b.title || b.textContent) === popoverAberto?.dataset.ancora;
  if (popoverAberto && !popoverAberto.contains(alvo) && !ehAncora) fecharPopover();
  const menu = $("menu-arquivo");
  if (!menu.hidden && !alvo.closest(".menu-wrap")) fecharMenu();
  if (!$("barra-contexto").hidden && !alvo.closest(".barra-contexto") && !alvo.closest("canvas") && !alvo.closest(".arvore")) esconderBarraContexto();
});

// ---------- aviso flutuante ----------
let tempoAviso: number | undefined;
function avisar(texto: string, ms = 3200) {
  const el = $("aviso");
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(tempoAviso);
  tempoAviso = window.setTimeout(() => (el.hidden = true), ms);
}

// ---------- arquivo ----------
const nomeDoc = $<HTMLInputElement>("nome-doc");
nomeDoc.value = doc.nome;
nomeDoc.onchange = () => {
  doc.nome = nomeDoc.value.trim() || "Peça";
  nomeDoc.value = doc.nome;
  alterou(true);
};

/** Salva no cofre do WJPDM: no dispositivo, em GO-OUT (o GO-IN publica no pendrive e no Drive). */
function salvarPeca(): Promise<string> {
  // editando em contexto: 💾 salva a montagem (que pergunta pelas peças alteradas), como no CAD de referência
  if (contexto) {
    void voltarDoContexto(true);
    return Promise.resolve("Voltando à montagem para salvar…");
  }
  capturarAtiva(doc);
  limparConfiguracoes(doc);
  const fichas = fichasParaGravar(doc);
  if (fichas) doc.fichas = fichas; else delete doc.fichas;
  const dados = new Blob([JSON.stringify(doc, null, 2)], { type: "application/octet-stream" });
  avisar("Salvando no cofre…");
  const p = salvarNoCofre("cad", `${doc.nome}.wjcad`, dados, (nome) => {
    doc.nome = nome;
    nomeDoc.value = nome;
    salvarAutosave();
    renderizarArvore();
  });
  p.then(avisar, (e) => avisar(`Não foi possível salvar: ${(e as Error).message}`));
  return p;
}

const ACOES: Record<string, { rotulo: string; icone: NomeIcone; fazer: () => void }> = {
  novo: { rotulo: "Novo…", icone: "nova", fazer: abrirDialogoNovo },
  abrir: { rotulo: "Abrir arquivo do aparelho (.wjcad, STEP, STL)…", icone: "abrir", fazer: () => $<HTMLInputElement>("arquivo").click() },
  importarDxf: { rotulo: "Importar DXF como esboço…", icone: "importarDxf", fazer: () => escolherFonteDxf() },
  salvar: {
    rotulo: "Salvar (.wjcad)",
    icone: "salvar",
    // octet-stream: o Android não troca a extensão .wjcad por .json
    fazer: () => void salvarPeca(),
  },
  locais: { rotulo: "Cópias do cofre (pendrive, Drive, tablet)…", icone: "pasta", fazer: () => void abrirCopias() },
  abrirCofre: { rotulo: "Abrir do cofre (WJPDM)…", icone: "pasta", fazer: () => void abrirDoCofre("cad", temDocumento()) },
  exportar: { rotulo: "Exportar (STEP, STL)…", icone: "exportar", fazer: () => void abrirExportar() },
  fluxo: { rotulo: "Abrir no WJFlow (escoamento de ar)", icone: "exportar", fazer: () => void abrirNoWJFlow() },
  slicer: { rotulo: "Estimar impressão 3D (WJSlicer3D)", icone: "exportar", fazer: () => void abrirNoWJSlicer3D() },
  vistaproposta: { rotulo: "Guardar esta vista para a proposta (WJSlicer3D)", icone: "exportar", fazer: () => void guardarVistaParaProposta() },
  imagem3d: { rotulo: "Imagens → modelo 3D (fotos das vistas)…", icone: "abrir", fazer: () => void abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}cad/imagem3d/`, location.href).href) },
  desenho: { rotulo: "Criar desenho desta peça", icone: "desenho", fazer: () => {
    salvarAutosave();
    abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}cad/desenho/#de-peca`, location.href).href);
  } },
  equacoes: { rotulo: "Equações…", icone: "equacoes", fazer: abrirEquacoes },
  material: { rotulo: "Material…", icone: "materialPeca", fazer: () => escolherMaterial($("btn-menu")) },
  cotas: { rotulo: "Exibir todas as cotas", icone: "cota", fazer: () => (recursoComCotas === TODAS_AS_COTAS ? fecharCotasNoModelo() : mostrarTodasAsCotas()) },
  reconstruir: { rotulo: "Reconstruir (Ctrl+B)", icone: "desempenho", fazer: () => regenerar() },
  fechar: { rotulo: "Fechar documento", icone: "fechar", fazer: fecharDocumento },
  configuracoes: { rotulo: "Configurações…", icone: "engrenagem", fazer: () => abrirConfiguracoes() },
  atalhos: { rotulo: "Atalhos de teclado e mouse", icone: "menu", fazer: mostrarAtalhos },
  sobre: { rotulo: "Sobre e licenças", icone: "menu", fazer: mostrarSobre },
};

/** Guarda a vista que está na tela (junto do nome da peça) para o WJSlicer3D pôr na proposta comercial. */
async function guardarVistaParaProposta() {
  try {
    const url = await viewport.capturarVista();
    const lista = (await pegar<{ nome: string; peca: string; url: string }[]>("slicer:vistas", false)) ?? [];
    lista.push({ nome: `Vista ${lista.filter((v) => v.peca === doc.nome).length + 1} — ${doc.nome}`, peca: doc.nome, url });
    await deixar("slicer:vistas", lista);
    avisar(`Vista guardada para a proposta (${lista.length} no total). No WJSlicer3D, em Proposta, ela aparece para escolher.`);
  } catch (e) {
    avisar(`Não foi possível guardar a vista: ${(e as Error).message}`);
  }
}

/** Manda a malha da peça para o WJFlow (IndexedDB do aparelho) e abre o WJFlow com ela. */
async function abrirNoWJFlow() {
  const m = malhaDaForma();
  if (!m) return avisar("A peça ainda não tem sólido para analisar.");
  try {
    const b = await Armazem.abrir("wjflow", ["estudos"]);
    await b.por("estudos", { id: "do-cad", nome: doc.nome, vertices: m.vertices, triangulos: m.triangulos } as { id: string });
    abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}flow/#peca-do-cad`, location.href).href);
  } catch (e) {
    avisar(`Não foi possível abrir no WJFlow: ${(e as Error).message}`);
  }
}

/**
 * Manda a malha da peça para o WJSlicer3D (tempo e material de impressão 3D) e abre o app com ela.
 * A malha vai em Y para cima (como no WJCAD); o WJSlicer3D a põe em pé (Z para cima) ao receber.
 */
async function abrirNoWJSlicer3D() {
  const m = malhaDaForma();
  if (!m) return avisar("A peça ainda não tem sólido para estimar.");
  try {
    await deixar("slicer:peca", { nome: doc.nome, vertices: m.vertices, triangulos: m.triangulos });
    abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}slicer/#peca-do-cad`, location.href).href);
  } catch (e) {
    avisar(`Não foi possível abrir no WJSlicer3D: ${(e as Error).message}`);
  }
}

/** Componentes de terceiros usados no app (com as licenças). */
function mostrarSobre() {
  abrirJanela("Sobre o WJCAD", `<p>WJCAD — CAD paramétrico do WJProMaster, para tablet, celular e computador. Funciona offline. Abre também arquivos .jlscad e .cadt das versões antigas.</p>
  ${tabela([
    ["OpenCascade (replicad-opencascadejs)", "Núcleo de sólidos — LGPL 2.1 com exceção"],
    ["replicad", "Ponte com o OpenCascade — MIT"],
    ["PlaneGCS (@salusoft89/planegcs, do FreeCAD)", "Solver do esboço — LGPL 2.0 ou posterior"],
    ["Three.js", "Visualização 3D — MIT"],
    ["opentype.js", "Leitura de fontes do texto de esboço — MIT"],
    ["Noto Sans (@fontsource/noto-sans)", "Fonte do texto de esboço — SIL Open Font License 1.1, © The Noto Project Authors"],
  ])}
  <p class="dica">As fontes OFL podem ser usadas, embutidas e redistribuídas livremente com o programa; não podem ser vendidas sozinhas.</p>`);
}

document.querySelectorAll<HTMLButtonElement>("[data-acao]").forEach((b) => {
  const a = ACOES[b.dataset.acao!];
  if (b.classList.contains("btn-ic")) b.innerHTML = ICONES[a.icone];
  else if (b.role === "menuitem") b.innerHTML = `${ICONES[a.icone]}<span>${a.rotulo}</span>`;
  b.onclick = () => {
    fecharMenu();
    a.fazer();
  };
});
$("btn-config").innerHTML = ICONES.engrenagem;
$("btn-config").onclick = () => abrirConfiguracoes();
$("btn-desfazer").innerHTML = ICONES.desfazer;
$("btn-refazer").innerHTML = ICONES.refazer;

const btnMenu = $("btn-menu");
btnMenu.innerHTML = ICONES.menu;
btnMenu.onclick = () => {
  const menu = $("menu-arquivo");
  menu.hidden = !menu.hidden;
  btnMenu.setAttribute("aria-expanded", String(!menu.hidden));
};
function fecharMenu() {
  $("menu-arquivo").hidden = true;
  btnMenu.setAttribute("aria-expanded", "false");
}

function mostrarAtalhos() {
  if (document.body.classList.contains("disp-computador")) {
    // perfil Computador: os atalhos do CAD de referência, gerados da mesma tabela que os aplica
    abrirJanela("Atalhos de teclado", tabela([
      ["Mouse: botão do meio", "Girar (Ctrl + meio: arrastar a vista)"],
      ["Mouse: roda", "Aproximar/afastar no cursor (sentido e passo na ⚙ Configurações)"],
      ["Mouse: botão direito", "Menu de contexto"],
    ]) + listaParaJanela().map((g) => `<h4>${g.grupo}</h4>${tabela(g.linhas)}`).join("")
      + `<p class="dica">Só no perfil Computador. Teclas sem Ctrl/Alt não agem com um comando aberto. Tablet e celular não usam estes atalhos.</p>`);
    return;
  }
  abrirJanela("Atalhos", tabela([
    ["Mouse: botão do meio", "Girar (Ctrl + meio: arrastar a vista)"],
    ["Mouse: roda", "Aproximar/afastar no cursor (sentido e passo na ⚙ Configurações)"],
    ["Mouse: botão direito", "Menu de contexto"],
    ["Toque: 1 dedo / 2 dedos", "Girar / aproximar e arrastar"],
    ["Ctrl+1…7 · Ctrl+8", "Vistas padrão · Normal a"],
    ["Espaço", "Orientação da vista"],
    ["F", "Ampliar para caber"],
    ["S", "Barra de atalhos no cursor"],
    ["F5 · X · E · V", "Filtro de seleção: liga/desliga · só faces · só arestas · só vértices"],
    ["Ctrl+B", "Reconstruir"],
    ["Enter / Esc", "OK / Cancelar no comando"],
    ["Ctrl+Z / Ctrl+Y / Ctrl+S", "Desfazer / Refazer / Salvar"],
    ["Esboço: L R C A S P T D O M V", "Linha, Retângulo, Círculo, Arco, Spline, Polígono, Aparar, Cota, Offset, Espelhar, Selecionar"],
  ]));
}

// ---------- documento: novo, abrir, fechar ----------

/** Ambientes de documento (chapa metálica é feita dentro da peça). Montagem e Desenho têm páginas próprias. */
const AMBIENTES = [
  { id: "peca", rotulo: "Peça", descricao: "Sólido 3D a partir de esboços e recursos", icone: "peca" as NomeIcone },
  { id: "montagem", rotulo: "Montagem", descricao: "Peças posicionadas entre si (componentes e posicionamentos)", icone: "montagem" as NomeIcone },
  { id: "desenho", rotulo: "Desenho", descricao: "Folha ABNT com vistas da peça ou montagem, legenda e PDF", icone: "desenho" as NomeIcone },
];
let contadorPecas = 0;

function abrirDialogoNovo() {
  const dlg = $("dialogo-novo");
  const lista = $("dn-ambientes");
  lista.innerHTML = "";
  let escolhido = AMBIENTES[0].id;
  for (const a of AMBIENTES) {
    const b = document.createElement("button");
    b.className = "ambiente";
    b.setAttribute("aria-pressed", String(a.id === escolhido));
    b.innerHTML = `${ICONES[a.icone]}<strong>${a.rotulo}</strong><small>${a.descricao}</small>`;
    b.onclick = () => {
      escolhido = a.id;
      lista.querySelectorAll(".ambiente").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    b.ondblclick = () => ok();
    lista.append(b);
  }
  const fechar = () => {
    dlg.hidden = true;
    document.removeEventListener("keydown", teclas, true);
  };
  const ok = () => {
    if (escolhido !== "peca") {
      // montagem e desenho: páginas do WJCAD (a peça aberta continua no salvamento automático)
      salvarAutosave();
      const url = new URL(`${import.meta.env.BASE_URL}cad/${escolhido}/#novo`, location.href).href;
      // com uma peça aberta, a montagem/desenho abre noutra janela (esta continua)
      if (temDocumento()) {
        fechar();
        abrirEmNovaJanela(url);
      } else location.href = url;
      return;
    }
    if (temDocumento()) {
      // peça nova numa janela nova: a atual continua aberta
      fechar();
      abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}cad/#novo`, location.href).href);
      return;
    }
    fechar();
    const d = documentoVazio();
    desligar("cad"); // peça nova: o próximo salvar cria um arquivo no cofre
    d.nome = `Peça${++contadorPecas}`;
    abrirDocumento(d);
  };
  const teclas = (e: KeyboardEvent) => {
    if (e.key === "Escape") fechar();
    else if (e.key === "Enter") ok();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  $("dn-ok").onclick = ok;
  $("dn-cancelar").onclick = fechar;
  dlg.onclick = (e) => e.target === dlg && fechar();
  document.addEventListener("keydown", teclas, true);
  dlg.hidden = false;
  lista.querySelector<HTMLElement>(".ambiente")?.focus();
}

/** Mostra o documento na área de trabalho (novo, aberto de arquivo ou recuperado). */
function abrirDocumento(d: Documento) {
  if (contexto && !entrandoNoContexto) {
    if (!confirm(`Sair da edição em contexto (${contexto.nomeMontagem}) sem levar as alterações da peça à montagem?`)) return;
    sairDoContexto();
  }
  if (editor) sairEsboco();
  if (comando) fecharComando();
  fecharAvaliacao();
  fecharJanela();
  doc = d;
  planificado = false;
  aberto = true;
  definirSel(null);
  selPeca = [];
  historico.length = 0;
  refazer.length = 0;
  dadosImportados.clear();
  esquecerEstruturas();
  primeiraRegeneracao = true;
  nomeDoc.value = doc.nome;
  aplicarMaterial();
  atualizarAreaDeTrabalho();
  registrarPasso();
  salvarAutosave();
  renderizarTudo();
  regenerar();
}

function fecharDocumento() {
  if (!aberto) return;
  if (contexto) {
    if (!confirm(`Sair da edição em contexto (${contexto.nomeMontagem}) sem levar as alterações da peça à montagem?`)) return;
    sairDoContexto();
  }
  if (doc.features.length && !confirm("Fechar a peça? (o que não foi salvo em arquivo se perde)")) return;
  if (editor) sairEsboco();
  if (comando) fecharComando();
  fecharAvaliacao();
  fecharJanela();
  aberto = false;
  doc = documentoVazio();
  definirSel(null);
  selPeca = [];
  historico.length = 0;
  refazer.length = 0;
  dadosImportados.clear();
  esquecerEstruturas();
  atualizarAreaDeTrabalho();
  viewport.mostrarMalha(null);
  ultimaMalha = null;
  limparEsbocos();
  $("st-volume").textContent = "";
  $("st-tempo").textContent = "";
  atualizarStatus();
}

// ---------- dispositivo: celular, tablet ou computador ----------

const DISPOSITIVOS: { id: Dispositivo; rotulo: string; icone: NomeIcone; descricao: string }[] = [
  { id: "celular", rotulo: "Celular", icone: "celular", descricao: "Tela pequena e dedo: ícones sem texto, árvore e painéis em gaveta, o dedo desenha" },
  { id: "tablet", rotulo: "Tablet", icone: "tablet", descricao: "Caneta e dedo: a caneta desenha e o dedo navega, alvos grandes e lupa" },
  { id: "computador", rotulo: "Computador", icone: "computador", descricao: "Mouse e teclado: botões compactos, atalhos, botão do meio gira" },
];

/** Sugestão pelo aparelho (só para marcar o cartão; quem decide é o usuário). */
function dispositivoProvavel(): Dispositivo {
  const toque = matchMedia("(pointer: coarse)").matches;
  if (!toque) return "computador";
  return Math.min(screen.width, screen.height) < 600 ? "celular" : "tablet";
}

/** Caixa flutuante nos comandos: escolha do usuário ou, sem escolha, só em celular e tablet. */
const caixaFlutuanteLigada = () => prefs.caixaFlutuante ?? (prefs.dispositivo ?? "tablet") !== "computador";

function aplicarDispositivo() {
  const d = prefs.dispositivo ?? "tablet";
  viewport.tempoToqueLongo = prefs.toqueLongoMs ?? 600;
  for (const x of DISPOSITIVOS) document.body.classList.toggle(`disp-${x.id}`, x.id === d);
  if (d !== "celular") document.body.classList.remove("lateral-aberta");
  if (editor) {
    editor.opcaoDedo = d === "tablet";
    if (d !== "tablet") editor.dedoDesenha = true;
  }
}

/** Janela de escolha do dispositivo (obrigatória na primeira vez). */
function escolherDispositivo(obrigatorio: boolean) {
  fecharMenu();
  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo";
  const provavel = dispositivoProvavel();
  let escolhido = prefs.dispositivo ?? provavel;
  fundo.innerHTML = `
    <div class="dialogo" role="dialog" aria-modal="true">
      <header><strong>Onde você vai usar o WJProMaster?</strong></header>
      <div class="ambientes dispositivos"></div>
      <div class="opcoes-toque">
        <label class="campo"><span class="campo-rotulo">Segurar a caneta/dedo parado abre o menu</span>
          <select data-c="longo">${[[0, "Desligado"], [400, "0,4 s"], [600, "0,6 s (padrão)"], [1000, "1 s"], [1500, "1,5 s"], [3000, "3 s"], [5000, "5 s"]]
            .map(([v, r]) => `<option value="${v}"${v === (prefs.toqueLongoMs ?? 600) ? " selected" : ""}>${r}</option>`).join("")}</select></label>
        <label class="interruptor"><input type="checkbox" data-c="caixa"${caixaFlutuanteLigada() ? " checked" : ""}><span>Comandos com caixa flutuante perto da peça</span></label>
      </div>
      <p class="dialogo-nota">A interface se adapta só ao aparelho escolhido. Dá para trocar depois na ⚙ Configurações (barra superior).</p>
      <footer>${obrigatorio ? "" : `<button data-b="cancelar">Cancelar</button>`}<button data-b="ok" class="destaque">OK</button></footer>
    </div>`;
  const lista = fundo.querySelector(".dispositivos")!;
  for (const d of DISPOSITIVOS) {
    const b = document.createElement("button");
    b.className = "ambiente";
    b.setAttribute("aria-pressed", String(d.id === escolhido));
    b.innerHTML = `${ICONES[d.icone]}<strong>${d.rotulo}</strong><small>${d.descricao}</small>${d.id === provavel ? `<em class="sugerido">sugerido</em>` : ""}`;
    b.onclick = () => {
      escolhido = d.id;
      lista.querySelectorAll(".ambiente").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    b.ondblclick = () => ok();
    lista.append(b);
  }
  const fechar = () => {
    fundo.remove();
    document.removeEventListener("keydown", teclas, true);
  };
  const caixa = fundo.querySelector<HTMLInputElement>('[data-c="caixa"]')!;
  const caixaAntes = caixa.checked;
  const ok = () => {
    prefs.dispositivo = escolhido;
    prefs.toqueLongoMs = Number(fundo.querySelector<HTMLSelectElement>('[data-c="longo"]')!.value);
    // só grava a caixa se o usuário mexeu: senão ela segue o aparelho escolhido
    if (caixa.checked !== caixaAntes) prefs.caixaFlutuante = caixa.checked;
    salvarPrefs();
    fechar();
    aplicarPrefsGerais();
  };
  const teclas = (e: KeyboardEvent) => {
    if (e.key === "Enter") ok();
    else if (e.key === "Escape" && !obrigatorio) fechar();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  fundo.querySelector<HTMLButtonElement>('[data-b="ok"]')!.onclick = ok;
  const cancelar = fundo.querySelector<HTMLButtonElement>('[data-b="cancelar"]');
  if (cancelar) cancelar.onclick = fechar;
  document.addEventListener("keydown", teclas, true);
  document.body.append(fundo);
}

/** Perfil, toque longo, caixa flutuante e mouse mudaram: aplica em toda a interface. */
function aplicarPrefsGerais() {
  aplicarDispositivo();
  atualizarAreaDeTrabalho();
  renderizarAbas();
  if (editor) renderizarPainelEdicaoEsboco();
  if (comando) renderizarComando();
}

/** Campos que valem para a Peça, a Montagem e o Desenho (as outras preferências são só da Peça). */
const GERAIS = ["dispositivo", "toqueLongoMs", "caixaFlutuante"] as const;
const DA_RODA = ["rodaFrenteAfasta", "passoZoom"] as const;

/** ⚙ Configurações do WJCAD (barra superior): todas as opções do aparelho, por seção. */
function abrirConfiguracoes(secao?: IdSecao) {
  fecharMenu();
  abrirConfiguracoesCad({
    ambiente: "peca",
    ler: () => prefs,
    mudar: (m) => {
      Object.assign(prefs, m);
      salvarPrefs();
      if ("relacoesAuto" in m) {
        if (editor) editor.relacoesAuto = relacoesAutoLigadas(prefs);
        return;
      }
      if (GERAIS.some((k) => k in m)) aplicarPrefsGerais();
      else viewport.definirRoda(prefs);
    },
    caixaFlutuante: caixaFlutuanteLigada,
    estilo: {
      atual: () => prefs.estilo,
      mudar: (e) => {
        prefs.estilo = e as EstiloExibicao;
        salvarPrefs();
        viewport.definirEstilo(prefs.estilo);
        renderizarBarraVistas();
      },
    },
    escalaReal: (ligar) => alternarEscalaReal(ligar),
    calibrar: calibrarTela,
    copias: () => void abrirCopias(),
  }, secao);
}

/** Outra janela (Peça, Montagem ou Desenho) mudou as opções gerais: segue aqui também. */
aoMudarPrefsCad((p: PrefsCad) => {
  const mudou = (ks: readonly (keyof PrefsCad)[]) => ks.filter((k) => prefs[k] !== p[k]);
  const gerais = mudou(GERAIS), roda = mudou(DA_RODA);
  if (prefs.relacoesAuto !== p.relacoesAuto) {
    prefs.relacoesAuto = p.relacoesAuto;
    if (editor) editor.relacoesAuto = relacoesAutoLigadas(prefs);
  }
  for (const k of [...gerais, ...roda]) Object.assign(prefs, { [k]: p[k] });
  if (gerais.length) aplicarPrefsGerais();
  else if (roda.length) viewport.definirRoda(prefs);
});

/** Celular: fecha a gaveta para o usuário tocar faces/arestas; ☰ ou ✓ continuam acessíveis. */
function recolherGavetaParaSelecionar() {
  if (prefs.dispositivo !== "celular" || !document.body.classList.contains("lateral-aberta")) return;
  abrirGaveta(false);
  avisar("Toque no modelo para selecionar. O painel volta no botão da árvore (canto superior esquerdo).");
}

/** Celular: árvore/painel em gaveta sobre o modelo. */
function abrirGaveta(aberta: boolean) {
  document.body.classList.toggle("lateral-aberta", aberta && prefs.dispositivo === "celular");
}

/** Liga/desliga a interface de edição conforme haja documento aberto. */
function atualizarAreaDeTrabalho() {
  document.body.classList.toggle("sem-documento", !aberto);
  $("tela-inicial").hidden = aberto;
  if (aberto) return;
  $("ti-novo").innerHTML = `${ICONES.nova}<span>Novo…</span>`;
  $("ti-abrir").innerHTML = `${ICONES.pasta}<span>Abrir do cofre…</span>`;
  $("ti-novo").onclick = abrirDialogoNovo;
  $("ti-abrir").onclick = ACOES.abrirCofre.fazer;
  const disp = DISPOSITIVOS.find((d) => d.id === prefs.dispositivo);
  $("ti-dispositivo").innerHTML = disp ? `${ICONES[disp.icone]}<span>Usando: ${disp.rotulo} · trocar</span>` : "";
  $("ti-dispositivo").onclick = () => abrirConfiguracoes("dispositivo");
  const recentes = $("ti-recentes");
  recentes.innerHTML = "";
  const ultimo = carregarAutosave();
  const itens: [string, string, () => void][] = [];
  if (ultimo && ultimo.features.length) itens.push([ultimo.nome, "último documento", () => abrirDocumento(ultimo)]);
  itens.push(["Peça exemplo", "exemplo", () => (desligar("cad"), abrirDocumento(documentoExemplo()))]);
  recentes.append(Object.assign(document.createElement("h3"), { textContent: "Recentes" }));
  for (const [nome, nota, fazer] of itens) {
    const b = document.createElement("button");
    b.innerHTML = `${ICONES.peca}<span></span><small>${nota}</small>`;
    b.querySelector("span")!.textContent = nome;
    b.onclick = fazer;
    recentes.append(b);
  }
}

/** Há uma peça aberta com conteúdo: abrir outra vai para uma janela nova. */
function temDocumento(): boolean {
  return aberto && doc.features.length > 0;
}

$<HTMLInputElement>("arquivo").onchange = async (ev) => {
  const arq = (ev.target as HTMLInputElement).files?.[0];
  if (!arq) return;
  (ev.target as HTMLInputElement).value = ""; // o mesmo arquivo pode ser escolhido de novo
  if (temDocumento()) {
    // outra peça aberta: o arquivo vai para uma janela nova (esta continua como está)
    await deixarArquivo(arq.name, new Uint8Array(await arq.arrayBuffer()));
    abrirEmNovaJanela(new URL(`${import.meta.env.BASE_URL}cad/#abrir-arquivo`, location.href).href);
    return;
  }
  await abrirArquivoEscolhido(arq);
};

async function abrirArquivoEscolhido(arq: File) {
  desligar("cad"); // veio do aparelho: ao salvar entra no cofre como arquivo novo
  try {
    // STEP/STL de qualquer CAD: vira peça nova com o corpo importado (salvar grava .wjcad)
    if (/\.(step|stp|stl)$/i.test(arq.name)) {
      const ehStl = /\.stl$/i.test(arq.name);
      // STL grande: a janela de simplificação já mostra o tamanho e as opções
      if (!ehStl && arq.size > 30e6 && !confirm(`O arquivo tem ${(arq.size / 1e6).toFixed(0)} MB; a importação pode ficar lenta e o .wjcad ficará grande. Continuar?`)) return;
      let bytes: Uint8Array = new Uint8Array(await arq.arrayBuffer());
      // STEP de montagem (árvore de produtos): oferece abrir no ambiente Montagem, peça por peça
      if (!/\.stl$/i.test(arq.name)) {
        const pecas = pecasDoStep(new TextDecoder().decode(bytes));
        const n = pecas.reduce((s, x) => s + x.n, 0);
        if (n && confirm(`Este STEP é uma montagem (${pecas.length} peças, ${n} componentes). Abrir no ambiente Montagem, com cada peça separada?\n\nCancelar: abre tudo como um corpo só nesta peça.`)) {
          await deixarArquivo(arq.name, bytes);
          const url = new URL(`${import.meta.env.BASE_URL}cad/montagem/#importar-step`, location.href).href;
          if (temDocumento()) abrirEmNovaJanela(url);
          else location.href = url;
          return;
        }
      }
      // STL acima do limite do sólido: simplificar antes de abrir (ou abrir como está)
      let simplificado: { de: number; para: number } | null = null;
      let solidoExato = false;
      const nTri = ehStl ? contarTriangulosStl(bytes) : 0;
      const vazios = ehStl ? triangulosVaziosStl(bytes) : 0;
      if (nTri > LIMITE_TRIANGULOS_SOLIDO) {
        const alvo = await escolherSimplificacao(arq.name, nTri, arq.size, vazios);
        if (alvo === null) return;
        if (alvo < 0) solidoExato = true;
        else if (alvo > 0) {
          avisar(`Simplificando ${nTri.toLocaleString("pt-BR")} → ${alvo.toLocaleString("pt-BR")} triângulos…`);
          await kernel.pronto;
          const r = await kernel.simplificarStl(bytes, alvo); // os bytes vão transferidos ao kernel
          bytes = r.bytes;
          simplificado = { de: r.original, para: r.triangulos };
        }
      }
      avisar(`Lendo ${arq.name}…`);
      // conteúdo original grande: base64 pelo leitor do navegador (não trava a tela)
      const base64 = simplificado ? undefined : await new Promise<string>((ok, erro) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
        r.onerror = () => erro(r.error);
        r.readAsDataURL(arq);
      });
      const d = documentoImportado(simplificado ? arq.name.replace(/\.stl$/i, ` (simplificado ${simplificado.para}).stl`) : arq.name, bytes, base64);
      if (simplificado) d.nome = arq.name.replace(/\.[^.]+$/, "");
      const imp = d.features[0];
      if (solidoExato && imp.tipo === "importado") {
        delete imp.malha;
        imp.nome = "Importado1";
        avisar(`STL com ${nTri.toLocaleString("pt-BR")} triângulos: abrindo como sólido na forma exata (pode levar alguns segundos)…`, 8000);
      } else if (simplificado)
        avisar(`Simplificado: ${simplificado.de.toLocaleString("pt-BR")} → ${simplificado.para.toLocaleString("pt-BR")} triângulos — ${imp.tipo === "importado" && imp.malha ? "corpo de malha (ver e medir)" : "sólido editável (cortes, furos, filetes, edição de faces)"}.`);
      else if (imp.tipo === "importado" && imp.malha)
        avisar(`STL com ${contarTriangulosStl(bytes).toLocaleString("pt-BR")} triângulos: entra como corpo de malha (só exibição e volume; acima de ${LIMITE_TRIANGULOS_SOLIDO.toLocaleString("pt-BR")} triângulos não vira sólido).`);
      if (!aberto || !doc.features.length || confirm("Fechar a peça atual e abrir o arquivo?")) {
        abrirDocumento(d);
        if (vazios) avisar(textoVazios(vazios, nTri), 15000);
      }
      return;
    }
    let dados: unknown;
    try {
      dados = JSON.parse(await arq.text());
    } catch {
      throw new Error("Arquivo não é uma peça WJCAD válida (.wjcad).");
    }
    const d = validarDocumento(dados);
    if (!aberto || !doc.features.length || confirm("Fechar a peça atual e abrir o arquivo?")) abrirDocumento(d);
  } catch (e) {
    alert((e as Error).message);
  }
}

/**
 * Exportar como um "Salvar como": o explorador do cofre abre na pasta onde a peça está, com o tipo
 * (STEP ou STL) à escolha; "No dispositivo" baixa para a pasta Downloads.
 */
async function abrirExportar() {
  if (!aberto) return;
  // com Aeronave, exportar une as partes (segundos): o aviso fica na tela até terminar
  const une = ativas().some((f) => f.tipo === "aeronave" && !f.suprimida);
  let avisos: string[] = [];
  try {
    const msg = await exportarComo("cad", doc.nome, [
      { ext: "step", rotulo: "STEP (*.step) — sólido para outros CADs" },
      { ext: "stl", rotulo: "STL (*.stl) — malha para impressão 3D" },
    ], (f) => {
      avisar(`Exportando ${f.toUpperCase()}…${une ? " unindo as partes da aeronave, pode levar alguns segundos." : ""}`, 600_000);
      return kernel.exportarComAvisos(f === "stl" ? "stl" : "step").then((r) => {
        avisos = textosDosAvisos(r.avisos);
        return r.arquivo;
      });
    });
    avisar(msg, 9000);
    if (avisos.length) abrirJanela("Exportado com aviso", `${htmlDosAvisos(avisos)}<p class="dica">${escapar(msg)}</p>`);
  } catch (e) {
    avisar(`Não foi possível exportar: ${(e as Error).message}`, 9000);
  }
}

function baixar(blob: Blob, extensao: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${doc.nome.replace(/[\\/:*?"<>|]/g, "_")}.${extensao}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- teclado (tablet com teclado ou computador) ----------
let cursor = { x: 200, y: 200 };
document.addEventListener("pointermove", (e) => (cursor = { x: e.clientX, y: e.clientY }));

document.addEventListener("keydown", (e) => {
  // janela de pergunta aberta: Enter e Esc são dela, não do comando que está atrás
  if ((e.target as HTMLElement).closest("input, select, textarea, .wjc-janela")) return;
  if (!aberto) return; // sem documento não há o que editar
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (document.body.classList.contains("disp-computador") && atalhoComputador(e)) {
    e.preventDefault();
    return;
  }
  if (ctrl && /^[1-8]$/.test(e.key)) {
    const i = Number(e.key) - 1;
    if (i === 7) normalA();
    else viewport.definirVista(VISTAS[i][0]);
  } else if (ctrl && k === "z" && !e.shiftKey) desfazer();
  else if (ctrl && (k === "y" || (k === "z" && e.shiftKey))) refazerPasso();
  else if (ctrl && k === "s") ACOES.salvar.fazer();
  else if (ctrl && (k === "b" || k === "q")) regenerar();
  else if (ctrl && k === "a" && editor) {
    e.preventDefault();
    editor.selecionarTudo();
  }
  else if (editor && editor.teclado(e)) {
    /* atalhos do esboço */
  } else if (e.key === " ") abrirSeletorVistas($("barra-vistas"));
  else if (k === "f" && !ctrl) viewport.enquadrar();
  else if (e.key === "1" && !ctrl && !e.altKey && !e.shiftKey) void alternarEscala3D();
  else if (e.key === "F5") {
    // liga/desliga o filtro guardando a última escolha
    e.preventDefault();
    if (filtroLigado()) {
      prefs.filtroAnterior = prefs.filtroSelecao;
      alternarFiltro("limpar");
    } else if (prefs.filtroAnterior?.length) {
      prefs.filtroSelecao = [...prefs.filtroAnterior];
      salvarPrefs();
      renderizarBarraVistas();
      atualizarStatus();
      avisar("Filtro de seleção ligado de novo.");
    } else abrirFiltroSelecao($("barra-vistas"));
  } else if (!ctrl && (k === "x" || k === "e" || k === "v")) alternarFiltro(k === "x" ? "face" : k === "e" ? "aresta" : "vertice");
  else if (k === "s" && !ctrl) barraDeAtalhos();
  else if (e.key === "Enter" && comando) confirmarComando();
  else if (e.key === "Delete" && !comando) {
    const f = featureSelecionada();
    if (f) excluirFeature(f);
  } else if (e.key === "Delete" && comando?.f.tipo === "aeronave") {
    const o = opcoesAeronave(comando.f.id), p = formAeronave(comando.f, o).parte;
    if (p) o.excluir(p.id);
    else avisar("Escolha a parte (toque na posição ou no desenho) antes de Delete.");
  } else if (e.key === "Escape") {
    fecharPopover();
    esconderBarraContexto();
    fecharCotasNoModelo();
    if (comando) cancelarComando();
    else if (avaliacao) fecharAvaliacao();
    else if (aguardando) {
      aguardando = null;
      atualizarStatus();
    } else {
      limparSelPeca();
      selecionar(null);
    }
  } else return;
  e.preventDefault();
});

/** Procura um comando da faixa pelo id (inclusive dentro dos menus ▾). */
function acharComandoDaFaixa(aba: IdAba, id: string): Comando | undefined {
  const rec = (l: Comando[]): Comando | undefined => {
    for (const c of l) {
      if (c.id === id) return c;
      const f = c.itens && rec(c.itens);
      if (f) return f;
    }
    return undefined;
  };
  return rec(ABAS.find((a) => a.id === aba)?.comandos ?? []);
}

/**
 * Atalhos do CAD de referência (só perfil Computador; tabela em `src/ui/atalhosCad.ts`).
 * Devolve `true` quando tratou a tecla (o `keydown` então não segue para o tratamento antigo).
 * Teclas sem Ctrl/Alt não agem com um comando aberto (não confirmam sem querer).
 */
function atalhoComputador(e: KeyboardEvent): boolean {
  const teclas = combinacao(e);
  if (!teclas) return false;
  const ctx = editor ? "esboco" : "peca";
  const solta = !(e.ctrlKey || e.metaKey || e.altKey);
  if (solta && comando) return false;
  const sub = acharSubstituido(ctx, teclas);
  if (sub) {
    if (sub.avisa) avisar(sub.avisa);
    return true;
  }
  const a = acharAtalho(ctx, teclas);
  if (!a) return false;
  executarAtalho(a.faz);
  return true;
}

function executarAtalho(f: AcaoAtalho) {
  if ("comando" in f) {
    const c = acharComandoDaFaixa(f.aba, f.comando);
    if (c) executarComando(c, f.aba, $("faixa-comandos"));
  } else if ("relacao" in f) {
    const op = editor?.relacoesPossiveis().find((o) => o.rotulo.startsWith(f.relacao));
    if (op) op.aplicar();
    else avisar(`Relação ${f.relacao}: selecione no esboço as entidades que cabem nela.`);
  } else {
    switch (f.acao) {
      case "aparencia": return abrirAparencia({});
      case "opcoes": return abrirConfiguracoes();
      case "vistaAnterior": return viewport.temVistaAnterior ? viewport.vistaAnterior() : avisar("Não há vista anterior.");
      case "arvore": return document.querySelector<HTMLElement>(".lateral-recolher")?.click();
      case "zoomArea": return iniciarZoomArea();
      case "seletorVistas": return abrirSeletorVistas($("barra-vistas"));
      case "barraAtalhos": return barraDeAtalhos();
    }
  }
}

/** Tecla S: comandos mais usados do contexto, no cursor. */
function barraDeAtalhos() {
  const itens: ItemPopover[] = editor
    ? (["linha", "retangulo", "circulo", "arco", "cota", "aparar", "offset"] as Ferramenta[]).map((f) => ({
      rotulo: f[0].toUpperCase() + f.slice(1), acao: () => editor?.definirFerramenta(f),
    }))
    : [
      { rotulo: "Esboço", icone: "esboco", acao: () => void iniciarEsboco() },
      { rotulo: "Extrusão", icone: "extrusao", acao: () => criarRecurso("extrusao") },
      { rotulo: "Corte extrudado", icone: "corte", acao: () => criarRecurso("corte") },
      { rotulo: "Furo assistido", icone: "furo", acao: () => criarRecurso("furo") },
      { rotulo: "Filete", icone: "filete", acao: () => criarRecurso("filete") },
      { rotulo: "Chanfro", icone: "chanfro", acao: () => criarRecurso("chanfro") },
      { rotulo: "Medir", icone: "medir", acao: () => comandoAvaliar("medir") },
    ];
  abrirPopover({ x: cursor.x, y: cursor.y }, itens);
}

// ---------- persistência local ----------
function salvarAutosave() {
  if (!aberto) return;
  marcar("salvar:ini");
  capturarAtiva(doc);
  // cada janela tem o seu salvamento automático (várias peças abertas ao mesmo tempo)
  try {
    gravarNaJanela(CHAVE_AUTOSAVE, JSON.stringify(doc));
  } catch {
    gravarJSON(CHAVE_AUTOSAVE, doc); // sem espaço: o caminho antigo avisa e limpa
  }
  marcar("salvar:fim");
}

/** `comum`: o documento que outro app deixou para esta janela abrir (#abrir-autosave). */
function carregarAutosave(comum = false): Documento | null {
  let d: unknown = null;
  try {
    const t = comum ? localStorage.getItem(CHAVE_AUTOSAVE) : lerDaJanela(CHAVE_AUTOSAVE);
    d = t ? JSON.parse(t) : null;
  } catch {
    d = null;
  }
  try {
    return d ? validarDocumento(d) : null;
  } catch {
    return null;
  }
}

function lerJSON<T>(chave: string): T | null {
  try {
    const t = localStorage.getItem(chave);
    return t ? (JSON.parse(t) as T) : null;
  } catch {
    return null;
  }
}

function gravarJSON(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // sem espaço (peça com STEP grande): a cópia velha sai para não voltar no lugar desta
    try {
      localStorage.removeItem(chave);
    } catch {
      /* armazenamento indisponível */
    }
    if (chave === CHAVE_AUTOSAVE && !avisouAutosave) {
      avisouAutosave = true;
      setTimeout(() => avisar("Peça grande demais para o salvamento automático do navegador: salve no cofre (💾) para não perder."), 0);
    }
  }
}
let avisouAutosave = false;

// ---------- testes automatizados (só em desenvolvimento) ----------
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__cad = { viewport, doc: () => doc, editor: () => editor, abrirExemplo: () => abrirDocumento(documentoExemplo()), abrir: (d: Documento) => abrirDocumento(validarDocumento(d)),
    // roteiro de desempenho: tempo e etapas da última reconstrução e quantas foram ao worker
    kernel: () => ({ ms: ultimaReconstrucao, etapas: ultimasEtapas, contagem: { ...kernel.contagem }, ocupado: estadoKernel === "regenerando" }),
    // roteiro da Estrutura
    gerando: () => !!geracao, estruturas: () => estruturasCalculadas, criar: criarRecurso, tocarCorpo: (i: number) => adicionarAoCampo(refDoCorpo(i)),
    corpos: () => corpos.map((c, i) => ({ nome: nomeCorpo(i), malha: !!c.malha, escondido: corposOcultos.has(chaveCorpo(i)) || !!cobertaPor(i) })) };
}

// ---------- início ----------
instalarLateralAjustavel("peca");
instalarCalculadoras();
podarJanelas();
$("btn-lateral").innerHTML = ICONES.arvore;
$("btn-lateral").onclick = () => abrirGaveta(!document.body.classList.contains("lateral-aberta"));
aplicarDispositivo();
atualizarAreaDeTrabalho();
if (!prefs.dispositivo) escolherDispositivo(true);
// ---------- editar peça em contexto (vindo da montagem) ----------

/** Peça editada com a montagem em volta: a montagem (cópia) e o componente cuja peça é esta. */
let contexto: { montagem: DocumentoMontagem; comp: string; nomeMontagem: string } | null = null;
let entrandoNoContexto = false;
/** malha e topologia das outras peças da montagem (cada peça uma vez) */
const malhasContexto = new Map<string, { malha: NonNullable<ResultadoRegeneracao["malha"]>; topo: Topologia }>();
/** o contexto como a cena da montagem (malha + topologia juntas, no sistema da peça) */
let cenaContexto: Cena | null = null;
let contextoVisivel = true;
let enquadrarContexto = false;
/** ao chegar a primeira reconstrução em contexto: atualizar as referências a outros componentes */
let atualizarRefsPendente = false;
const TOPO_VAZIA_CTX: Topologia = { faces: [], arestas: [], vertices: [], arestasDaFace: [] };

function desenharContexto() {
  cenaContexto = null;
  const info = contexto && contextoVisivel ? itensDoContexto(contexto.montagem, contexto.comp) : null;
  if (!info) return viewport.mostrarContexto(null);
  const propria = malhaDaForma(); // a montagem não mostra a estrutura
  const itens = info.itens.flatMap((it) => {
    const r = it.mesmaPeca ? (propria ? { malha: propria, topo: viewport.topologia ?? TOPO_VAZIA_CTX } : null) : malhasContexto.get(it.peca.id);
    return r ? [{ comp: it.comp, malha: r.malha, topo: r.topo, t: it.t }] : [];
  });
  cenaContexto = itens.length ? juntar(itens) : null;
  viewport.mostrarContexto(cenaContexto);
}

/** Topologia de um componente do contexto, no sistema da peça (null: não está na montagem). */
function topoDoComponente(comp: string): Topologia | null {
  const c = cenaContexto;
  const k = c ? c.mapa.comps.indexOf(comp) : -1;
  if (!c || k < 0) return null;
  return {
    faces: c.topo.faces.slice(c.mapa.faces[k], c.mapa.faces[k + 1]),
    arestas: c.topo.arestas.slice(c.mapa.arestas[k], c.mapa.arestas[k + 1]),
    vertices: c.topo.vertices.slice(c.mapa.vertices[k], c.mapa.vertices[k + 1]),
  };
}

/**
 * Entidade de outro componente → referência com a geometria dele (no sistema da peça) e o
 * componente de onde veio. Outra instância da própria peça não pode ser referência (laço).
 */
function refDoContexto(e: Entidade): Referencia | null {
  if (!cenaContexto || !contexto) return null;
  const l = localDaEntidade(cenaContexto.mapa, e.tipo, e.indice);
  if (!l) return null;
  const editado = contexto.montagem.componentes.find((x) => x.id === contexto!.comp);
  const c = contexto.montagem.componentes.find((x) => x.id === l.comp);
  if (!c || !editado || c.peca === editado.peca) {
    avisar("Outra instância da própria peça não pode ser referência (ela depende desta).");
    return null;
  }
  const t = cenaContexto.topo;
  if (e.tipo === "face") return { tipo: "face", ass: t.faces[e.indice], ctx: l.comp };
  if (e.tipo === "aresta") return { tipo: "aresta", ass: t.arestas[e.indice], ctx: l.comp };
  return { tipo: "vertice", p: t.vertices[e.indice], ctx: l.comp };
}

/** Campos de comando que aceitam geometria de outro componente (o kernel usa a geometria guardada). */
const CAMPOS_COM_CONTEXTO = /^(condicao|direcao2\.condicao|de)\.ref$/;

/**
 * Primeira reconstrução em contexto: referências a outros componentes passam a usar a geometria
 * atual deles (e a peça é reconstruída de novo se algo mudou).
 */
async function atualizarReferenciasDoContexto() {
  const res = atualizarRefsDeContexto(doc, topoDoComponente);
  if (!res.mudou) return;
  if (res.esbocos.length) {
    const s = await obterSolver();
    for (const id of res.esbocos) {
      const e = doc.features.find((f) => f.id === id);
      if (e?.tipo === "esboco") s.resolver(e);
    }
  }
  salvarAutosave();
  regenerar();
  renderizarArvore();
  avisar("Referências a outros componentes (->) atualizadas com a montagem.");
}

/**
 * Entra na edição em contexto: abre a peça do componente (ou, numa recarga da página, o que já
 * estava sendo editado) e calcula as outras peças da montagem para mostrar em volta.
 */
async function entrarNoContexto(retomar: boolean): Promise<boolean> {
  const ped = await pegar<PedidoContexto>("contexto", false);
  const m = ped ? validarMontagem(ped.montagem) : null;
  const info = m && ped ? itensDoContexto(m, ped.comp) : null;
  if (!m || !ped || !info) return false;
  contexto = { montagem: m, comp: ped.comp, nomeMontagem: m.nome };
  sessionStorage.setItem("wjcad:emContexto", "1");
  if (info.peca.arquivo) ligar("cad", info.peca.arquivo);
  else desligar("cad");
  entrandoNoContexto = true;
  try {
    abrirDocumento((retomar && carregarAutosave()) || validarDocumento(JSON.parse(JSON.stringify(info.peca.doc))));
  } finally {
    entrandoNoContexto = false;
  }
  instalarBarraContexto();
  avisar(`Editando ${info.peca.nome} no contexto de ${m.nome}: o resto da montagem aparece transparente. "Voltar à montagem" leva as alterações.`);
  await kernel.pronto;
  const outras = new Map(info.itens.filter((i) => !i.mesmaPeca).map((i) => [i.peca.id, i.peca]));
  for (const p of outras.values()) {
    try {
      const r = await kernel.componente(`contexto:${p.id}:${p.marca ?? ""}`, p.doc.features.slice(0, p.doc.retrocesso ?? p.doc.features.length));
      if (r.malha) malhasContexto.set(p.id, { malha: r.malha, topo: r.topologia ?? TOPO_VAZIA_CTX });
    } catch {
      /* peça vizinha que não reconstrói: fica de fora do contexto */
    }
  }
  // o kernel guarda a última peça calculada (medir, exportar): reconstrói a editada por último;
  // ao chegar, desenha a montagem em volta e enquadra tudo
  enquadrarContexto = true;
  atualizarRefsPendente = true;
  regenerar();
  return true;
}

function instalarBarraContexto() {
  document.querySelectorAll(".btn-contexto").forEach((b) => b.remove());
  const voltar = document.createElement("button");
  voltar.className = "btn-ic btn-voltar btn-contexto";
  voltar.title = `Voltar à montagem ${contexto?.nomeMontagem ?? ""} levando as alterações da peça (💾 também volta e salva a montagem)`;
  voltar.innerHTML = `${ICONES.montagem}<span>Voltar à montagem</span>`;
  voltar.onclick = () => void voltarDoContexto(false);
  const ver = document.createElement("button");
  ver.className = "btn-ic btn-voltar btn-contexto";
  const rotular = () => {
    ver.title = contextoVisivel ? "Ocultar o resto da montagem" : "Mostrar o resto da montagem (transparente)";
    ver.innerHTML = `${ICONES[contextoVisivel ? "olho" : "olhoFechado"]}<span>Montagem</span>`;
  };
  rotular();
  ver.onclick = () => {
    contextoVisivel = !contextoVisivel;
    rotular();
    desenharContexto();
  };
  document.querySelector(".rapidas")?.prepend(voltar, ver);
}

/** Sai do contexto sem voltar (outro documento aberto): tira a montagem e os botões. */
function sairDoContexto() {
  contexto = null;
  cenaContexto = null;
  malhasContexto.clear();
  sessionStorage.removeItem("wjcad:emContexto");
  void esquecer("contexto");
  document.querySelectorAll(".btn-contexto").forEach((b) => b.remove());
  viewport.mostrarContexto(null);
}

/** Leva a peça editada de volta à montagem (todas as instâncias); `salvar`: a montagem salva ao abrir. */
async function voltarDoContexto(salvar: boolean) {
  if (!contexto) return;
  if (editor || comando) return avisar("Conclua o esboço ou o comando (✓) antes de voltar à montagem.");
  capturarAtiva(doc);
  const m = contexto.montagem;
  const alterada = devolverPeca(m, contexto.comp, doc);
  const volta: VoltaContexto = { montagem: m, comp: contexto.comp, alterada, salvar };
  await deixar("contexto-volta", volta);
  await esquecer("contexto");
  sessionStorage.removeItem("wjcad:emContexto");
  sessionStorage.removeItem("wjcad:voltarMontagem");
  location.href = new URL(`${import.meta.env.BASE_URL}cad/montagem/#voltar-contexto`, location.href).href;
}

const pedidoDeContexto = location.hash === "#editar-contexto";
const emContexto = pedidoDeContexto || !!sessionStorage.getItem("wjcad:emContexto");
if (emContexto) {
  if (pedidoDeContexto) history.replaceState(null, "", location.pathname + location.search);
  void entrarNoContexto(!pedidoDeContexto).then((ok) => {
    if (!ok) {
      sessionStorage.removeItem("wjcad:emContexto");
      avisar("A montagem da edição em contexto não está mais disponível.");
    }
  });
}
// vindo do WJPDM ("Abrir no app"): abre direto o documento que o cofre deixou no salvamento automático
else if (location.hash === "#abrir-autosave") {
  history.replaceState(null, "", location.pathname + location.search);
  const doCofre = carregarAutosave(true);
  if (doCofre) abrirDocumento(doCofre);
} else if (location.hash === "#abrir-arquivo") {
  // arquivo escolhido numa janela que já tinha uma peça aberta
  history.replaceState(null, "", location.pathname + location.search);
  void pegarArquivo().then((a) => {
    if (a) void abrirArquivoEscolhido(new File([a.bytes as BlobPart], a.nome));
  });
} else if (location.hash === "#nova-peca") {
  // "Inserir em nova peça" do menu do corpo: peça derivada só com aquele corpo
  history.replaceState(null, "", location.pathname + location.search);
  void pegar<Documento>("nova-peca").then((d) => {
    if (d) abrirDocumento(validarDocumento(d));
  });
} else if (location.hash === "#novo") {
  // Novo → Peça nas páginas de montagem/desenho
  history.replaceState(null, "", location.pathname + location.search);
  const d = documentoVazio();
  desligar("cad");
  d.nome = `Peça${++contadorPecas}`;
  abrirDocumento(d);
}
// peça aberta a partir de uma montagem ou de um desenho: botão para voltar (o mais recente primeiro)
if (emContexto) {
  /* em contexto: o botão é "Voltar à montagem" (leva a peça editada) */
} else if (sessionStorage.getItem("wjcad:voltarMontagem")) {
  const b = document.createElement("button");
  b.className = "btn-ic btn-voltar";
  b.title = "Voltar à montagem (salve a peça antes: a montagem se atualiza do cofre)";
  b.innerHTML = `${ICONES.montagem}<span>Montagem</span>`;
  b.onclick = () => {
    sessionStorage.removeItem("wjcad:voltarMontagem");
    location.href = new URL(`${import.meta.env.BASE_URL}cad/montagem/#abrir-autosave`, location.href).href;
  };
  document.querySelector(".rapidas")?.prepend(b);
} else if (sessionStorage.getItem("wjcad:voltarDesenho")) {
  const b = document.createElement("button");
  b.className = "btn-ic btn-voltar";
  b.title = "Voltar ao desenho (salve a peça antes: as vistas se atualizam do cofre)";
  b.innerHTML = `${ICONES.desenho}<span>Desenho</span>`;
  b.onclick = () => (location.href = new URL(`${import.meta.env.BASE_URL}cad/desenho/#abrir-autosave`, location.href).href);
  document.querySelector(".rapidas")?.prepend(b);
}
mostrarPainel("arvore");
renderizarAbas();
renderizarTudo();
if (escala3D) aplicarEscalaReal(); // esta janela já estava com a escala real ligada
// painel do cofre na lateral direita: GO-OUT / GO-IN e arquivos em GO-OUT
instalarPainelCofre("cad", salvarPeca);
// sincronia global do cofre a cada abertura, depois que o kernel carregou (não disputa a rede)
void sincronizarAoAbrir(kernel.pronto)?.catch(() => {});

// diagnóstico do aparelho (só onde o Johann ligou o modo: ?diag=1)
{
  const b = botaoDiagnostico("btn-ic");
  if (b) {
    document.querySelector(".barra-topo")!.append(b);
    registrarMetrica("Última reconstrução", () => (ultimaReconstrucao === null ? null : `${ultimaReconstrucao.toFixed(0)} ms (${doc.features.length} recursos)`));
  }
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  registrarComAtualizacao();
  // service worker guardou o kernel pela primeira vez: avisa que já funciona sem internet
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.tipo === "offline-pronto") avisar("WJCAD pronto para usar sem internet neste aparelho.");
  });
  // kernel carregado: pede ao service worker para guardá-lo (vem do cache HTTP, sem baixar de novo)
  void kernel.pronto.then(async () => {
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ tipo: "guardar" });
  }).catch(() => {});
}
