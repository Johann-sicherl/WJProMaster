// Regeneração da peça a partir da árvore de features, usando o kernel B-Rep
// (OpenCascade via replicad). Não depende do navegador: roda no Web Worker e nos testes.
// Campos e comportamento de cada recurso: docs/funcional/features.md.

import { asaCompleta, deflexaoDaMovel, movelNaAsa, semDeflexao, superficiesNaCarenagem, type AsaCompleta } from "./asaCompleta";
import { solidoEngrenagem } from "./engrenagem";
import { casarFaces, type CorDeFace } from "../aparencia";
import { coresDoStep } from "./coresImportadas";
import {
  Curve2D,
  draw,
  drawFaceOutline,
  drawCircle,
  drawEllipse,
  drawPolysides,
  drawRoundedRectangle,
  drawRectangle,
  makeBox,
  makeCylinder,
  makePolygon,
  makeSolid,
  makeSphere,
  measureVolume,
  Plane,
  type Drawing,
  type Edge,
  type Face,
  type Shape3D,
  type Sketch,
  cast,
  getOC,
  makeCompound,
} from "replicad";
import type {
  Condicao, Feature, FeatureAbaChapa, FeatureConverterChapa, FeatureDesdobrar, FeatureAlivioCanto, FeatureBainha, FeatureFecharCanto, FeatureQuebrarCanto, FeatureDobraEsboco, FeatureJunta, FeatureMeiaEsquadria, FeatureCurva, FeatureEsboco, FeatureFlangeAresta, FeatureFlangeBase, FeatureExtrusao, FeatureFuro, FeatureImportado, FeatureNervura, FeatureRevolucao, FeatureVarredura, FeatureLoft, FeaturePontoRef, FeatureMoverCorpo, FeatureCombinar, FeatureDividir, RegiaoDividir, FeatureExcluirCorpo, FeatureRosca, FeatureLinhaParticao, FeatureInserirPeca,
  Inclinacao, Perfil, Plano, Referencia, RecursoFino, SuporteEsboco, Vec3,
} from "../model";
import { assinaturaDados, deBase64, PREFIXO_ENVIADO } from "../model";
import { distanciaAtePlano, excluirFace, moverCilindro, moverFacePlana } from "./edicaoDireta";
import { malhaDoStl, type MalhaStl } from "./stl";
import { centroDeMassa, dividirFaces, domo, eixosDoSistema, escalar, ferramentaRosca, projetarNoPlano, retaComPlano, retaComReta } from "./recursosExtras";
import { aninhamento, cadeiaAberta, cruzamentoDoLaco, encontrarLacos, limparLacos, mapaPontos, pontoNoPoligono, type Laco, type P2, type Trecho as TrechoPlano } from "../esboco/geometria";
import { FUGA_MISTA, igualarFugas, perfisDoEsboco } from "../esboco/aerofolio";
import { cruz, eixoXParaNormal, normalizar, paraMundo, referencial, type Referencial } from "../esboco/referencial";
import { medidasFuro } from "./furos";
import { RastreadorFaces } from "./facesRecurso";
import { asaPorCurvas, PASSO_ELIPSE, pontosDosTrechos, ROTULO_CURVA, type CurvasDaAsa, type NomeCurva } from "../aerofolios/asaCurvas";
import { montarAsa, type AsaCalculada } from "../aerofolios/asa";
import { tituloSuperficie } from "../aeronave/superficies";
import type { FeatureAsa } from "../model";
import type { FeatureCarenagem, FeatureFuselagem } from "../aeronave/tipos";
import { aeronaveDe, avisoSemAeronave, estaSuprimida, idDaAeronave } from "../aeronave/grupo";
import { chaveDaParte, dadosDoRecurso, juntar as juntarCorpos, malhaDe, PartesDaReconstrucao, type ContagemPartes, type ParteCalculada } from "./partes";
import { avisosDaEstrutura, type CorpoDaEstrutura, type EstruturasGuardadas, type ResultadoEstrutura } from "./estrutura";
import { solidoFuselagem } from "./fuselagem";
import { arquivoDaAeronave, corposParaSair, juntarCorpos as juntarSaida, toleranciaDosOutros, unirNaPeca, type AeronavesDaPeca, type CorposDaPeca, type GrupoDaUniao, type PecaDaUniao } from "./ligacao-uniao";
import { comumSolidos, cortarSolido, simplificar, soltar, unirSolidos } from "./booleanas";
import { fazerCasca } from "./casca";
import { solidoCarenagem, type SolidoCarenagem } from "./carenagem";
import { arestaDe, encadear, trechoDaAresta, trechosDoEsboco, varrer, type Trecho } from "./varredura";
import {
  areaContorno, circuloAlivio, comprimentoReto, desenhoDoPoligono, local3, ModeloChapa, normalExterna, recortarPoligono, recuo, retanguloDesenho,
  transformarDesenho, type Canto, type Corte, type Dobra, type Parede,
} from "./chapa";
import { dxfDoPlanificado, lacosDoDesenho, type ResumoPlanificado } from "./dxf";
import { cruzarEsbocos, curvaPorPontos, lerPontosXYZ, pontosHelice, polilinhasDe, projetarEmFaces } from "./curvas";
import { avisoDeformacao, lofting } from "./loft";
import { massa, volumeCentro, volumeFino, type PropriedadesMassa } from "./avaliar";
import {
  acharAresta, acharFace, arestasDosItens, assinaturaAresta, assinaturaFace, ErroReferencia,
  indiceDaAresta, indiceDaFace, indicesDasFaces, listarSolidos, listarTopo, propagarTangente, topologia, type Topologia,
} from "./topologia";
import { nomearExtrusao, novoRegistro, registroAtual, type RegistroNomes } from "./nomes";
import { acharNaTopologia, atualizarExternas } from "../esboco/externas";
import type { SolverEsboco } from "../esboco/solver";

/**
 * Atualização de uma referência guardada no documento, feita pela reconstrução (nome persistente
 * novo, geometria de reserva nova, esboço resolvido de novo porque a peça andou). A interface grava
 * `valor` em `caminho` do recurso `id` só se lá ainda estiver `antes` (JSON): edição feita enquanto a
 * reconstrução rodava não é desfeita. Caminho vazio = esboço (pontos, geometrias e relações).
 */
export interface AtualizacaoRef {
  id: string;
  caminho: string[];
  valor: unknown;
  antes: string;
}

/** Solver do esboço no kernel: as referências do modelo andam com a peça e o esboço se resolve na hora. */
let solverKernel: Pick<SolverEsboco, "resolver"> | null = null;
export function definirSolverEsboco(s: Pick<SolverEsboco, "resolver"> | null) {
  solverKernel = s;
}

export interface ErroFeature {
  id: string;
  mensagem: string;
  /** união da Aeronave: `id` das partes que a impediram, para a árvore marcar */
  partes?: string[];
}

export interface MalhaPeca {
  vertices: Float32Array;
  normais: Float32Array;
  triangulos: Uint32Array;
  arestas: Float32Array; // pares de pontos (x,y,z) formando segmentos
  /** Faces B-Rep: trincas (início, quantidade, id) em índices de `triangulos`. */
  faces: Uint32Array;
  /** Arestas B-Rep: pares (início, quantidade) em vértices de `arestas` (ordem de `topologia.arestas`). */
  gruposArestas: Uint32Array;
}

export type InfoReferencia =
  | { id: string; tipo: "plano"; ref: Referencial; tamanho: number }
  | { id: string; tipo: "eixo"; origem: Vec3; dir: Vec3; comprimento: number }
  /** Curva 3D: polilinhas para desenhar e tocar no viewport. */
  | { id: string; tipo: "curva"; linhas: Vec3[][] }
  | { id: string; tipo: "ponto"; p: Vec3 }
  /** Sistema de coordenadas: origem e eixos X, Y, Z. */
  | { id: string; tipo: "sistema"; ref: Referencial; tamanho: number };

/** Corpo da peça (pasta "Corpos sólidos" da árvore). */
export interface InfoCorpo {
  /** recurso mais recente que mexeu no corpo (nome do corpo na árvore) */
  recurso?: string;
  /** faces do corpo (índices de `topologia.faces`) */
  faces: number[];
  volume: number;
  centro: Vec3;
  /** corpo de malha (STL): recurso importado, cópia e trecho de `malha.triangulos` (índices) */
  malha?: { id: string; copia: number; ini: number; qtd: number };
}

export interface ResultadoRegeneracao {
  /** corpos sólidos e de malha, na ordem da peça */
  corpos?: InfoCorpo[];
  malha: MalhaPeca | null;
  erros: ErroFeature[];
  /**
   * Avisos que não impedem o recurso (ex.: "mesclar" que deixou um corpo separado porque não há
   * face em comum). Mostrados na árvore e no painel do recurso, sem marcá-lo como erro.
   */
  avisos?: ErroFeature[];
  volume: number | null; // mm³
  topologia: Topologia | null;
  /** cor de cada face (índices de `topologia.faces`; -1 = sem cor) vinda do arquivo importado */
  coresFaces?: number[];
  referencias: InfoReferencia[];
  tempos: { id: string; ms: number }[];
  /** Faces da peça final (índices de `topologia.faces`) de cada recurso: destaque na árvore. */
  facesPorRecurso: Record<string, number[]>;
  /**
   * Prévia do recurso em edição (opção `previa`): o material que ele tira (peça antes − peça
   * depois), para ver cortes, furos, filetes etc. antes de confirmar.
   */
  previaRemovido?: MalhaSimples | null;
  /** Tempo (ms) de cada etapa da reconstrução: recursos, prévia, malha, topologia (medição de desempenho). */
  etapas?: { recursos: number; previa: number; malha: number; topologia: number };
  /** esboços em face cujo plano mudou porque a face andou (a interface grava no documento) */
  suportes?: Record<string, SuporteEsboco>;
  /** Dividir em edição (prévia): as regiões resultantes, na ordem da lista do painel */
  regioes?: RegiaoDividirInfo[];
  /** asas guiadas por curvas: estações geradas (valores calculados do painel) */
  asas?: Record<string, AsaCalculada>;
  /** carenagens geradas: raio e cauda usados (com `automatica`, os calculados) */
  carenagens?: Record<string, TamanhoCarenagem>;
  /** superfícies móveis cortadas em cada asa; a recusada não aparece (o motivo vai em `avisos`) */
  superficies?: Record<string, CursoSuperficie[]>;
  /** estruturas da Aeronave: estado e peças de cada uma (os corpos delas vêm em `corpos`, com `malha.copia` = `copia` da peça) */
  estruturas?: Record<string, ResultadoEstrutura>;
  /** referências do documento que a reconstrução atualizou (a interface grava no documento) */
  atualizacoes?: AtualizacaoRef[];
  /** as referências do modelo dos esboços já foram atualizadas e resolvidas no kernel */
  externasNoKernel?: boolean;
  /** partes da Aeronave refeitas e aproveitadas (só quando há partes) */
  partes?: ContagemPartes;
}

export interface TamanhoCarenagem { raio: number; cauda: number }
/** Curso da superfície móvel até encostar na asa (°), para a tela. */
export interface CursoSuperficie { id: number; livre: [number, number] }
interface AsaPronta { asa: FeatureAsa; curvas: CurvasDaAsa | null; moveis: AsaCompleta["moveis"] }
interface FuselagemPronta { fuselagem: FeatureFuselagem }

/** Região do Dividir para o painel: assinatura, se vira corpo separado e a malha para o destaque. */
export interface RegiaoDividirInfo extends RegiaoDividir {
  malha: MalhaSimples;
}

/** Malha só de triângulos (prévia). */
export interface MalhaSimples {
  vertices: Float32Array;
  normais: Float32Array;
  triangulos: Uint32Array;
  arestas: Float32Array;
}

// ---------- vetores ----------

const soma3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const esc3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const neg3 = (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]];

type Sk = { extrude(d: number): Shape3D; revolve(e: Vec3, o: { origin: Vec3; angle: number }): Shape3D };
const noPlano = (d: Drawing, r: Referencial, desloc = 0): Sk =>
  d.sketchOnPlane(new Plane(soma3(r.origem, mul3(r.normal, desloc)), r.x, r.normal)) as unknown as Sk;

// ---------- contexto da regeneração ----------

interface Ferramenta {
  tool: Shape3D;
  op: "adicionar" | "cortar";
}

/** Corpo de malha com a origem (recurso importado e nº da cópia de Mover/Copiar). */
type MalhaCorpo = MalhaStl & { idCorpo?: string; copia?: number };

interface Ctx {
  peca: Shape3D | null;
  /**
   * Mover corpo / Escala: o movimento aplicado à peça (uma função por cópia). As faces dos recursos
   * anteriores vão junto no rastreador, para a face movida continuar do recurso que a criou.
   */
  transporte?: ((s: Shape3D) => Shape3D)[];
  /** id do recurso em edição (prévia) */
  previa?: string;
  /** regiões do Dividir em edição, para a lista do painel */
  regioes?: RegiaoDividirInfo[];
  /** asas guiadas por curvas: estações geradas (valores calculados do painel) */
  asas?: Record<string, AsaCalculada>;
  /** avisos dos recursos que não impedem a peça (ex.: sólido de STL inválido) */
  avisos?: ErroFeature[];
  /** corpos de malha (só exibidos) */
  malhas: MalhaCorpo[];
  esbocos: Map<string, FeatureEsboco>;
  ferramentas: Map<string, Ferramenta[]>;
  planos: Map<string, Referencial>;
  eixos: Map<string, { origem: Vec3; dir: Vec3 }>;
  /** Curvas 3D já calculadas (recursos de curva), como trechos. */
  curvas: Map<string, Trecho[]>;
  /** Chapa metálica (paredes + dobras), criada pela flange base. */
  chapa: ModeloChapa | null;
  /** Sólido que já existia antes da flange base (a chapa é somada a ele). */
  corpoAntesChapa: Shape3D | null;
  /** Ferramentas de recursos comuns depois da chapa (reaplicadas quando a chapa muda). */
  opsAposChapa: Ferramenta[];
  refsSaida: InfoReferencia[];
  /** pontos de referência e sistemas de coordenadas já calculados */
  pontos: Map<string, Vec3>;
  sistemas: Map<string, Referencial>;
  /** suportes de esboço que mudaram ao acompanhar a face (a interface guarda no documento) */
  suportes: Record<string, SuporteEsboco>;
  /** cores das faces vindas dos arquivos importados (STEP AP214) */
  coresArquivo: CorDeFace[];
  carenagens?: Record<string, TamanhoCarenagem>;
  superficies?: Record<string, CursoSuperficie[]>;
  /** lista em reconstrução, e as asas e fuselagens dela que deram certo, para as carenagens */
  features: Feature[];
  prontas: Map<string, AsaPronta | FuselagemPronta>;
  /** partes guardadas da Aeronave; numa peça inserida não há (a peça dela já é guardada inteira) */
  partes?: PartesDaReconstrucao;
  /** por grupo Aeronave, o que a união recebe */
  aeronaves: Map<string, GrupoDaUniao>;
}

/** Parte da Aeronave pronta: entra na união do grupo dela. Sem grupo no documento, é um corpo comum. */
function paraUnir(ctx: Ctx, f: Feature, parte?: Omit<PecaDaUniao, "id" | "nome">, movel?: GrupoDaUniao["moveis"][number]) {
  const id = ctx.partes && aeronaveDe(f, ctx.features)?.id;
  if (!id) return;
  const g = ctx.aeronaves.get(id) ?? ctx.aeronaves.set(id, { id, partes: [], moveis: [], naArvore: false }).get(id)!;
  if (parte) g.partes.push({ id: f.id, nome: f.nome, ...parte });
  if (movel) g.moveis.push(movel);
}

function novoCtx(features: Feature[]): Ctx {
  const planos = new Map<string, Referencial>();
  for (const p of ["XY", "XZ", "YZ"] as Plano[]) planos.set(p, referencial({ tipo: "plano", plano: p, deslocamento: 0 }));
  const eixos = new Map<string, { origem: Vec3; dir: Vec3 }>([
    ["X", { origem: [0, 0, 0], dir: [1, 0, 0] }],
    ["Y", { origem: [0, 0, 0], dir: [0, 1, 0] }],
    ["Z", { origem: [0, 0, 0], dir: [0, 0, 1] }],
  ]);
  return { features, prontas: new Map(), aeronaves: new Map(), peca: null, esbocos: new Map(), ferramentas: new Map(), planos, eixos, curvas: new Map(), chapa: null, corpoAntesChapa: null, opsAposChapa: [], suportes: {}, refsSaida: [], malhas: [], pontos: new Map(), sistemas: new Map(), coresArquivo: [] };
}

function exigirPeca(ctx: Ctx, oque = "Este recurso"): Shape3D {
  if (!ctx.peca) throw new Error(`${oque} precisa de um sólido antes dele na árvore.`);
  return ctx.peca;
}

/**
 * Folga que o "mesclar" fecha sozinho: só ruído numérico do kernel (≤ 0,001 mm). Folga real fica
 * como corpo separado, com aviso no recurso (decisão do Johann, 10/11/2026: não esconder folgas).
 */
export const FOLGA_NUMERICA = 1e-3;

/**
 * União do "mesclar". Face com face (ou sobreposição) já vira um corpo na fusão comum; se a
 * ferramenta ficou solta (mais corpos que antes), tenta de novo colando só o ruído numérico.
 */
export function fundir(peca: Shape3D, tool: Shape3D): Shape3D {
  const r = unirSolidos(peca, tool);
  const n = listarSolidos(r).length;
  if (n <= Math.max(1, listarSolidos(peca).length)) return r;
  const c = fundirComFolga(peca, tool, FOLGA_NUMERICA);
  if (!c || listarSolidos(c).length >= n) return r;
  // a colagem não pode mudar a peça além do ruído (senão fica a fusão comum)
  const vr = measureVolume(r), vc = measureVolume(c);
  return Math.abs(vc - vr) <= 1e-4 * Math.abs(vr) + 1e-3 ? c : r;
}

function fundirComFolga(a: Shape3D, b: Shape3D, folga: number): Shape3D | null {
  const oc = getOC() as never as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const op = new oc.BRepAlgoAPI_Fuse();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const ferr = new oc.NCollection_List_TopoDS_Shape();
  try {
    args.Append(a.wrapped);
    ferr.Append(b.wrapped);
    op.SetArguments(args);
    op.SetTools(ferr);
    op.SetFuzzyValue(folga);
    op.SetRunParallel(false);
    op.Build();
    if (!op.IsDone() || op.HasErrors()) return null;
    return simplificar(op);
  } catch (e) {
    if (ehFatal(e)) throw e;
    return null;
  } finally {
    soltar(op, args, ferr);
  }
}

/** Recursos cujo material novo deve se unir à peça (opção "mesclar"/unir). */
function mesclaNaPeca(f: Feature): boolean {
  switch (f.tipo) {
    case "extrusao": case "revolucao": case "varredura": case "loft":
      return f.operacao === "adicionar" && f.mesclar !== false;
    case "inserirPeca":
      return f.mesclar === true;
    case "asa":
      return f.mesclar;
    case "nervura": case "espelhar": case "padraoLinear": case "padraoCircular":
      return true;
    default:
      return false;
  }
}

const volTexto = (v: number) => `${Math.max(0, v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm³`;
const mmTexto = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 0.1 ? 4 : 2 })} mm`;

/**
 * Aviso para o "mesclar" que deixou corpo separado: mede a menor distância de cada corpo aos outros
 * e diz a maior delas (o corpo mais solto). Distância ~0 = encosta só por aresta ou ponto.
 */
function avisoCorpoSeparado(peca: Shape3D, nAntes: number): string {
  const sol = listarSolidos(peca);
  const novos = sol.length - nAntes;
  const quem = novos === 1 ? "Um corpo ficou separado" : `${novos} corpos ficaram separados`;
  let motivo = "não há face em comum com a peça";
  if (sol.length <= 12) {
    const oc = getOC() as never as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const minimo = sol.map(() => Infinity);
    // um objeto só para todos os pares: cada um apagado prende memória (consulta.ts)
    const d = new oc.BRepExtrema_DistShapeShape();
    try {
      for (let i = 0; i < sol.length; i++) for (let j = i + 1; j < sol.length; j++) {
        d.LoadS1(sol[i].wrapped);
        d.LoadS2(sol[j].wrapped);
        d.Perform();
        if (!d.IsDone()) continue;
        const v = d.Value() as number;
        minimo[i] = Math.min(minimo[i], v);
        minimo[j] = Math.min(minimo[j], v);
      }
    } finally {
      d.delete();
    }
    const folga = Math.max(...minimo.filter(Number.isFinite));
    if (Number.isFinite(folga)) {
      motivo = folga <= FOLGA_NUMERICA
        ? "ele encosta na peça só por uma aresta ou um ponto, sem face em comum"
        : `há uma folga de ${mmTexto(folga)} até a peça (não encosta)`;
    }
  }
  return `${quem} (a peça tem ${sol.length} corpos): ${motivo}. Para unir, faça o perfil tocar a peça por uma face (por exemplo, relação Coincidente no esboço).`;
}

function aplicar(ctx: Ctx, id: string, ferramentas: Ferramenta[], mesclar = true) {
  for (const f of ferramentas) {
    // "Mesclar resultado" desmarcado: o ressalto vira um corpo separado (multicorpo)
    if (f.op === "adicionar" && !mesclar && ctx.peca) ctx.peca = makeCompound([...listarSolidos(ctx.peca), f.tool] as never) as unknown as Shape3D;
    else if (f.op === "adicionar") ctx.peca = ctx.peca ? fundir(ctx.peca, f.tool) : f.tool;
    else ctx.peca = cortarSolido(exigirPeca(ctx, "O corte"), f.tool);
  }
  ctx.ferramentas.set(id, ferramentas);
  if (ctx.chapa) ctx.opsAposChapa.push(...ferramentas);
}

function caixa(ctx: Ctx): { min: Vec3; max: Vec3; diag: number } | null {
  if (!ctx.peca) return null;
  const b = ctx.peca.boundingBox.bounds as [Vec3, Vec3];
  return { min: b[0], max: b[1], diag: Math.hypot(...sub3(b[1], b[0])) };
}

// ---------- resolução de referências ----------

function planoDeRef(ref: Referencia | undefined, ctx: Ctx): Referencial {
  if (!ref) throw new Error("Escolha um plano ou uma face plana.");
  if (ref.tipo === "plano") {
    const r = ctx.planos.get(ref.id);
    if (!r) throw new ErroReferencia("Plano de referência não encontrado (excluído ou depois deste recurso).");
    return r;
  }
  if (ref.tipo === "face") {
    // face de outro componente (edição em contexto): a geometria guardada vale
    const a = ref.ctx ? ref.ass : assinaturaFace(acharFace(exigirPeca(ctx), ref.ass));
    if (a.geom !== "plano" || !a.normal) throw new Error("A face escolhida não é plana.");
    const x = eixoXParaNormal(a.normal);
    return { origem: a.centro, normal: a.normal, x, y: cruz(a.normal, x) };
  }
  throw new Error("A referência escolhida não é um plano.");
}

function eixoDeRef(ref: Referencia | undefined, ctx: Ctx): { origem: Vec3; dir: Vec3 } {
  if (!ref) throw new Error("Escolha um eixo, aresta ou linha.");
  switch (ref.tipo) {
    case "eixo": {
      const e = ctx.eixos.get(ref.id);
      if (!e) throw new ErroReferencia("Eixo de referência não encontrado.");
      return e;
    }
    case "aresta": {
      const a = ref.ctx ? ref.ass : assinaturaAresta(acharAresta(exigirPeca(ctx), ref.ass));
      if (a.geom === "circulo" && a.centro && a.eixo) return { origem: a.centro, dir: a.eixo };
      return { origem: a.a, dir: normalizar(sub3(a.b, a.a)) };
    }
    case "face": {
      const a = ref.ctx ? ref.ass : assinaturaFace(acharFace(exigirPeca(ctx), ref.ass));
      if (a.eixo && a.pontoEixo) return { origem: a.pontoEixo, dir: a.eixo };
      if (a.normal) return { origem: a.centro, dir: a.normal };
      throw new Error("Essa face não define um eixo.");
    }
    case "plano": {
      const r = planoDeRef(ref, ctx);
      return { origem: r.origem, dir: r.normal };
    }
    case "linhaEsboco": {
      const esb = ctx.esbocos.get(ref.esboco);
      const g = esb?.geos.find((x) => x.id === ref.geo);
      if (!esb || !g || g.tipo !== "linha") throw new ErroReferencia("Linha do esboço não encontrada.");
      const r = referencial(esb.suporte, ctx.planos);
      const pts = mapaPontos(esb);
      const a = paraMundo(r, pts.get(g.p1)!.x, pts.get(g.p1)!.y);
      const b = paraMundo(r, pts.get(g.p2)!.x, pts.get(g.p2)!.y);
      return { origem: a, dir: normalizar(sub3(b, a)) };
    }
    default:
      throw new Error("A referência escolhida não define uma direção.");
  }
}

function pontoDeRef(ref: Referencia | undefined, ctx: Ctx): Vec3 {
  if (!ref) throw new Error("Escolha um vértice.");
  if (ref.tipo === "vertice") return ref.p;
  if (ref.tipo === "ponto") {
    const p = ctx.pontos.get(ref.id);
    if (!p) throw new ErroReferencia("Ponto de referência não encontrado (excluído ou depois deste recurso).");
    return p;
  }
  if (ref.tipo === "aresta") {
    const a = ref.ctx ? ref.ass : assinaturaAresta(acharAresta(exigirPeca(ctx), ref.ass));
    return a.centro ?? a.meio;
  }
  throw new Error("A referência escolhida não é um vértice.");
}

function esbocoDe(id: string | undefined, ctx: Ctx): FeatureEsboco {
  const e = id ? ctx.esbocos.get(id) : undefined;
  if (!e) throw new Error("Escolha um esboço (ele precisa vir antes deste recurso e não estar suprimido).");
  return e;
}

/** Por que a asa ou a fuselagem da carenagem não serve agora; null = pronta nesta reconstrução. */
function faltaNaCarenagem(f: FeatureCarenagem, tipo: "asa" | "fuselagem", ctx: Ctx): string | null {
  if (!f[tipo]) return `Carenagem: escolha a ${tipo}.`;
  const x = ctx.features.find((q) => q.id === f[tipo] && q.tipo === tipo);
  if (!x) return `Carenagem: a ${tipo} dela não foi encontrada (excluída ou depois da barra de retrocesso). Escolha outra ou exclua a carenagem.`;
  if (!f.aeronave || idDaAeronave(x) !== f.aeronave) return `Carenagem: ${x.nome} não é da mesma aeronave que ela.`;
  if (estaSuprimida(x, ctx.features)) return `Carenagem: ${x.nome} está suprimida. A carenagem volta junto com ela.`;
  if (ctx.features.indexOf(x) > ctx.features.indexOf(f)) return `Carenagem: ${x.nome} está depois dela na árvore. Ponha a carenagem depois da asa e da fuselagem.`;
  return ctx.prontas.has(x.id) ? null : `Carenagem: ${x.nome} está com erro. A carenagem volta quando ela for corrigida.`;
}

/** Corpo separado, por cima do encontro da asa com a fuselagem. O que impede a carenagem é aviso: o resto da aeronave continua (§4.1). */
function carenagem(f: FeatureCarenagem, ctx: Ctx) {
  const avisar = (mensagem: string) => (ctx.avisos ??= []).push({ id: f.id, mensagem });
  const falta = faltaNaCarenagem(f, "asa", ctx) ?? faltaNaCarenagem(f, "fuselagem", ctx);
  if (falta) return void avisar(falta);
  const { asa, curvas, moveis } = ctx.prontas.get(f.asa) as AsaPronta, { fuselagem } = ctx.prontas.get(f.fuselagem) as FuselagemPronta;
  const guiada = () => (curvas ? asaPorCurvas(asa, curvas) : undefined);
  let r: ParteCalculada<TamanhoCarenagem & Pick<SolidoCarenagem, "trechos">>;
  try {
    const calcular = () => {
      const { solidos, faces, avisos, raio, cauda, trechos } = solidoCarenagem(f, asa, fuselagem, guiada());
      const solido = juntarCorpos(solidos);
      if (solidos.length > 1) for (const s of solidos) s.delete();
      return { solido, faces, avisos, extra: { raio, cauda, trechos } };
    };
    // a chave da asa já traz as curvas dela; numa peça inserida não há partes guardadas
    r = ctx.partes ? { ...ctx.partes.obter({ recurso: f.id, dados: dadosDoRecurso(f), depende: [f.asa, f.fuselagem], calcular }), faces: [] } : calcular();
  } catch (e) {
    if (ehFatal(e)) throw e;
    return void avisar(traduzirErro(e, f.tipo));
  }
  const { raio, cauda, trechos } = r.extra!;
  (ctx.carenagens ??= {})[f.id] = { raio, cauda };
  r.avisos.forEach(avisar);
  if (moveis.length) superficiesNaCarenagem(asa, moveis, montarAsa(asa, guiada()).secoes.at(-1)!.z, trechos).forEach(avisar);
  const reg = registroAtual();
  for (const x of reg ? r.faces : []) reg!.registrarFace(`${f.id}:${x.entidade}`, x.face, x.rotulo);
  aplicar(ctx, f.id, [{ tool: r.solido, op: "adicionar" }], false);
  paraUnir(ctx, f, { tipo: "carenagem", asa: f.asa, trechos });
}

/** Curvas da Asa em pontos; a que sumiu vira aviso com o nome dela, e a asa segue com a tabela no lugar. null = nenhuma. */
function curvasDaAsa(f: FeatureAsa, ctx: Ctx): CurvasDaAsa | null {
  const out: CurvasDaAsa = {};
  const avisar = (mensagem: string) => (ctx.avisos ??= []).push({ id: f.id, mensagem });
  const refs: [NomeCurva, Referencia | undefined, string][] = [
    ["ataque", f.curvaAtaque, "o enflechamento"], ["fuga", f.curvaFuga, "a corda"], ["diedro", f.curvaDiedro, "o diedro"],
  ];
  for (const [nome, ref, daTabela] of refs) {
    if (!ref) continue;
    const esb = ref.tipo === "esboco" ? ctx.esbocos.get(ref.id) : undefined;
    const rotulo = ROTULO_CURVA[nome];
    if (!esb) {
      avisar(`${rotulo}: a curva não foi encontrada (esboço excluído, suprimido ou depois da asa). Valeu ${daTabela} da tabela; escolha a curva de novo.`);
      continue;
    }
    const trechos = trechosDoEsboco(esb, referencial(esb.suporte, ctx.planos), PASSO_ELIPSE);
    if (!trechos.length) {
      avisar(`${rotulo}: o esboço ${esb.nome} está vazio. Valeu ${daTabela} da tabela.`);
      continue;
    }
    try {
      const cadeia = encadear(trechos, null);
      if (cadeia.fechada) throw new Error("a curva é fechada; use uma curva aberta, da raiz à ponta.");
      out[nome] = pontosDosTrechos(cadeia.trechos);
    } catch (e) {
      throw new Error(`${rotulo} (${esb.nome}): ${(e as Error).message.replace("A trajetória", "a curva")}`);
    }
  }
  if (Object.keys(out).length) return out;
  if (!refs.some(([, r]) => r)) avisar("Nenhuma curva escolhida: a asa usa só a tabela.");
  return null;
}

// ---------- perfis ----------

function desenharPerfil(p: Perfil): Drawing {
  switch (p.tipo) {
    case "retangulo":
      return p.raioCanto > 0 ? drawRoundedRectangle(p.largura, p.altura, p.raioCanto) : drawRectangle(p.largura, p.altura);
    case "circulo":
      return drawCircle(p.diametro / 2);
    case "poligono":
      return drawPolysides(p.diametro / 2, Math.max(3, Math.round(p.lados)));
  }
}

/** A pena do replicad não tem B-spline por polos: a curva exata do OpenCascade entra direto na lista dela. */
function bsplineNaPena(pen: ReturnType<typeof draw>, t: Extract<TrechoPlano, { tipo: "bspline" }>, fim: [number, number]) {
  const oc = getOC() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const P = new oc.NCollection_Array1_gp_Pnt2d(1, t.polos.length);
  const K = new oc.NCollection_Array1_double(1, t.nos.length), M = new oc.NCollection_Array1_int(1, t.nos.length);
  t.polos.forEach((q, i) => {
    const g = new oc.gp_Pnt2d(q.x, q.y);
    P.SetValue(i + 1, g);
    g.delete();
  });
  t.nos.forEach((u, i) => {
    K.SetValue(i + 1, u);
    M.SetValue(i + 1, i && i < t.nos.length - 1 ? 1 : 4);
  });
  const pena = pen as unknown as { pendingCurves: Curve2D[]; pointer: [number, number] };
  pena.pendingCurves.push(new Curve2D(new oc.Geom2d_BSplineCurve(P, K, M, 3, false)));
  pena.pointer = fim;
  for (const x of [P, K, M]) x.delete();
}

function desenhoDoLaco(l: Laco): Drawing {
  if (l.tipo === "circulo") return drawCircle(l.r).translate(l.c.x, l.c.y);
  if (l.tipo === "elipse") {
    const { c, u, a, b } = l.e;
    return drawEllipse(a, b).rotate((Math.atan2(u.y, u.x) * 180) / Math.PI, [0, 0]).translate(c.x, c.y);
  }
  const ts = l.trechos;
  const ini = ts[0].a;
  const pen = draw([ini.x, ini.y]);
  ts.forEach((t, i) => {
    // o último trecho termina exatamente no início (pontos coincidentes podem diferir no 1e-9)
    const b = i === ts.length - 1 ? ini : t.b;
    if (t.tipo === "linha") pen.lineTo([b.x, b.y]);
    else if (t.tipo === "arco") pen.threePointsArcTo([b.x, b.y], [t.meio.x, t.meio.y]);
    else if (t.tipo === "quad") pen.quadraticBezierCurveTo([b.x, b.y], [t.c1.x, t.c1.y]);
    else if (t.tipo === "elipse") {
      const { u, a, b: rb } = t.e;
      const varr = t.t1 - t.t0;
      // como no arco elíptico do SVG: grande = mais de meia volta; sentido = anti-horário
      pen.ellipseTo([b.x, b.y], a, rb, (Math.atan2(u.y, u.x) * 180) / Math.PI, Math.abs(varr) > Math.PI, varr > 0);
    }
    else if (t.tipo === "bspline") bsplineNaPena(pen, t, [b.x, b.y]);
    else pen.cubicBezierCurveTo([b.x, b.y], [t.c1.x, t.c1.y], [t.c2.x, t.c2.y]);
  });
  return pen.close();
}

/** Contornos do esboço → região plana: externos somam, internos viram furos (ilhas voltam a somar). */
export function desenhoDoEsboco(esb: FeatureEsboco, contornos?: (string | number)[]): Drawing {
  let lacos = encontrarLacos(esb);
  if (contornos?.length) lacos = lacos.filter((_, i) => contornos.map(Number).includes(i));
  if (!lacos.length) throw new Error("Nenhum contorno selecionado.");
  // contorno que cruza a si mesmo daria sólido inválido (sem as tampas na tela): avisa onde
  for (const l of lacos) {
    const x = cruzamentoDoLaco(l);
    if (x) throw new Error(`O contorno do esboço cruza a si mesmo perto de (${x.x.toFixed(1)}; ${x.y.toFixed(1)}) mm — por exemplo, uma spline passando por cima de uma linha. Ajuste a curva para não cruzar (o ponto aparece com ✕ vermelho no esboço).`);
  }
  const prof = aninhamento(lacos);
  // cada região (laço externo ou ilha) menos os seus furos diretos; depois une as regiões.
  // Cortar furos de um desenho com várias regiões separadas perde regiões no replicad.
  let res: Drawing | null = null;
  lacos.forEach((l, i) => {
    if (prof[i] % 2) return;
    let regiao = desenhoDoLaco(l);
    lacos.forEach((h, j) => {
      if (prof[j] === prof[i] + 1 && pontoNoPoligono(h.poligono[0], l.poligono)) regiao = regiao.cut(desenhoDoLaco(h));
    });
    res = res ? res.fuse(regiao) : regiao;
  });
  return res!;
}

function poligonoDesenho(pts: P2[]): Drawing {
  const pen = draw([pts[0].x, pts[0].y]);
  for (const p of pts.slice(1)) pen.lineTo([p.x, p.y]);
  return pen.close();
}

/** Desloca uma polilinha aberta para a esquerda (d > 0) ou direita, com cantos em meia-esquadria. */
function deslocarPolilinha(pl: P2[], d: number): P2[] {
  return limparLacos(deslocarBruto(pl, d), Math.max(1, Math.abs(d)) * 12); // laço de offset é da ordem da espessura
}

/** Deslocamento ponto a ponto (mesmo índice da polilinha original), sem limpar laços. */
function deslocarBruto(pl: P2[], d: number): P2[] {
  const n = (a: P2, b: P2) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  };
  return pl.map((p, i) => {
    const n1 = i > 0 ? n(pl[i - 1], p) : n(p, pl[i + 1]);
    const n2 = i < pl.length - 1 ? n(p, pl[i + 1]) : n1;
    const m = { x: n1.x + n2.x, y: n1.y + n2.y };
    const lm = Math.hypot(m.x, m.y) || 1;
    const cos = Math.max(0.2, (m.x * n1.x + m.y * n1.y) / lm);
    return { x: p.x + (m.x / lm) * (d / cos), y: p.y + (m.y / lm) * (d / cos) };
  });
}

/** O polígono fechado cruza a si mesmo? */
function poligonoSeCruza(pts: P2[]): boolean {
  const N = pts.length;
  const cruza = (a: P2, b: P2, c: P2, d: P2) => {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-14) return false;
    const q = { x: c.x - a.x, y: c.y - a.y };
    const t = (q.x * s.y - q.y * s.x) / den, u = (q.x * r.y - q.y * r.x) / den;
    return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9;
  };
  for (let i = 0; i < N; i++)
    for (let j = i + 2; j < N; j++) {
      if (i === 0 && j === N - 1) continue;
      if (cruza(pts[i], pts[(i + 1) % N], pts[j], pts[(j + 1) % N])) return true;
    }
  return false;
}

/**
 * Faixa de um perfil aberto (recurso fino) entre os deslocamentos `fora` (esquerda) e `dentro`.
 * Faixa simples: um polígono. Faixa que se sobrepõe (canto agudo em "V", curva voltando sobre a
 * linha, pontos de spline muito juntos): pedaços simples — partidos nos cantos agudos e a cada
 * poucos segmentos — unidos pelo kernel, o que dá a região certa sem autointerseção (com o
 * polígono único o sólido saía com faces viradas, que somem na tela).
 */
function faixaAberta(pl: P2[], fora: number, dentro: number): Drawing {
  const esq = deslocarPolilinha(pl, fora), dir = deslocarPolilinha(pl, -dentro);
  const simples = [...esq, ...dir.slice().reverse()];
  if (!poligonoSeCruza(simples)) return poligonoDesenho(simples);
  const e = deslocarBruto(pl, fora), d = deslocarBruto(pl, -dentro);
  // cortes: cantos agudos (> 60°) e a cada 12 segmentos
  const cortes = [0];
  for (let i = 1; i < pl.length - 1; i++) {
    const u = { x: pl[i].x - pl[i - 1].x, y: pl[i].y - pl[i - 1].y }, v = { x: pl[i + 1].x - pl[i].x, y: pl[i + 1].y - pl[i].y };
    const cos = (u.x * v.x + u.y * v.y) / ((Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)) || 1);
    if (cos < 0.5 || i - cortes[cortes.length - 1] >= 12) cortes.push(i);
  }
  cortes.push(pl.length - 1);
  const pedacos: Drawing[] = [];
  const pedaco = (a: number, b: number) => {
    const pts = [...e.slice(a, b + 1), ...d.slice(a, b + 1).reverse()];
    if (b - a > 1 && poligonoSeCruza(pts)) {
      // ainda se cruza (laço local): segmento a segmento
      for (let k = a; k < b; k++) pedaco(k, k + 1);
      return;
    }
    if (poligonoSeCruza(pts)) return; // segmento degenerado: os vizinhos cobrem
    // anti-horário (área positiva): pedaço "ao avesso" estraga a união
    let area = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[(k + 1) % pts.length];
      area += p.x * q.y - q.x * p.y;
    }
    if (Math.abs(area) < 1e-9) return;
    pedacos.push(poligonoDesenho(area > 0 ? pts : pts.slice().reverse()));
  };
  for (let k = 0; k < cortes.length - 1; k++) pedaco(cortes[k], cortes[k + 1]);
  if (!pedacos.length) throw new Error("O perfil aberto não forma uma faixa válida para o recurso fino.");
  // união robusta em 3D (a booleana 2D falha com arestas coincidentes entre pedaços vizinhos):
  // prismas de 1 mm unidos em árvore, faces coplanares fundidas; a face de cima volta a ser desenho
  let nivel = pedacos.map((D) => (D.sketchOnPlane("XY") as Sketch).extrude(1) as Shape3D);
  while (nivel.length > 1) {
    const prox: Shape3D[] = [];
    for (let k = 0; k < nivel.length; k += 2) prox.push(k + 1 < nivel.length ? unirSolidos(nivel[k], nivel[k + 1]) : nivel[k]);
    nivel = prox;
  }
  const uniao = nivel[0].simplify();
  const topo = (listarTopo(uniao, "face") as Face[]).filter((f) => f.geomType === "PLANE" && Math.abs(f.center.z - 1) < 1e-6);
  if (topo.length !== 1) throw new Error("O perfil aberto não forma uma faixa válida para o recurso fino.");
  // contorno externo; anéis (a faixa fechando sobre si) deixam furos: contornos internos saem
  let D = drawFaceOutline(topo[0]);
  const oc = getOC() as never as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const externo = oc.BRepTools.OuterWire(topo[0].wrapped);
  const exp = new oc.TopExp_Explorer(topo[0].wrapped, oc.TopAbs_ShapeEnum.TopAbs_WIRE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  try {
    for (; exp.More(); exp.Next()) {
      const w = oc.TopoDS.Wire(exp.Current());
      if (w.IsSame(externo)) continue;
      const mf = new oc.BRepBuilderAPI_MakeFace(w, true);
      D = D.cut(drawFaceOutline(cast(mf.Face()) as unknown as Face));
      mf.delete();
    }
  } finally {
    exp.delete();
  }
  return D;
}

/** Região do recurso fino: anel em contorno fechado, faixa em perfil aberto. */
function desenhoFino(esb: FeatureEsboco | null, base: Drawing | null, fino: RecursoFino, contornos?: (string | number)[]): Drawing {
  const [fora, dentro] =
    fino.tipo === "uma" ? (fino.inverter ? [0, fino.t1] : [fino.t1, 0])
    : fino.tipo === "medio" ? [fino.t1 / 2, fino.t1 / 2]
    : [fino.t1, fino.t2];
  if (fora < 0 || dentro < 0 || fora + dentro <= 0) throw new Error("Espessura do recurso fino deve ser positiva.");
  let fechado: Drawing | null = base;
  if (!fechado && esb) {
    try {
      fechado = desenhoDoEsboco(esb, contornos);
    } catch {
      fechado = null;
    }
  }
  if (fechado) {
    const ext = fora > 0 ? fechado.offset(fora, { lineJoinType: "miter" }) : fechado;
    return dentro > 0 ? ext.cut(fechado.offset(-dentro, { lineJoinType: "miter" })) : ext.cut(fechado);
  }
  const pl = esb && cadeiaAberta(esb);
  if (!pl) throw new Error("O esboço não tem contorno fechado nem um perfil aberto contínuo.");
  // perfil aberto: esquerda = "fora"
  return faixaAberta(pl, fora, dentro);
}

// ---------- raio contra a malha (até o próximo) ----------

function cortesDoRaio(peca: Shape3D, o: Vec3, d: Vec3): number[] {
  const m = peca.mesh({ tolerance: 0.2, angularTolerance: 20 });
  const v = m.vertices, t = m.triangles;
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 3) {
    const a: Vec3 = [v[t[i] * 3], v[t[i] * 3 + 1], v[t[i] * 3 + 2]];
    const b: Vec3 = [v[t[i + 1] * 3], v[t[i + 1] * 3 + 1], v[t[i + 1] * 3 + 2]];
    const c: Vec3 = [v[t[i + 2] * 3], v[t[i + 2] * 3 + 1], v[t[i + 2] * 3 + 2]];
    const e1 = sub3(b, a), e2 = sub3(c, a);
    const p = cruz(d, e2);
    const det = esc3(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub3(o, a);
    const u = esc3(s, p) / det;
    if (u < 0 || u > 1) continue;
    const q = cruz(s, e1);
    const w = esc3(d, q) / det;
    if (w < 0 || u + w > 1) continue;
    const tt = esc3(e2, q) / det;
    if (tt > 1e-6) out.push(tt);
  }
  out.sort((x, y) => x - y);
  // descarta repetidos (raio passando em aresta compartilhada por dois triângulos)
  return out.filter((x, i) => i === 0 || x - out[i - 1] > 1e-6);
}

// ---------- extrusão ----------

interface Limite {
  comp: number;
  /** Plano que apara o prisma (até a superfície não paralela ao esboço). */
  aparar?: Referencial;
}

function semiespaco(p: Referencial, ladoPonto: Vec3, tam: number): Shape3D {
  const lado = Math.sign(esc3(sub3(ladoPonto, p.origem), p.normal)) || 1;
  return noPlano(drawRectangle(4 * tam, 4 * tam), p).extrude(lado * 2 * tam);
}

function limiteDa(
  c: Condicao, o: Vec3, d: Vec3, ctx: Ctx, op: "adicionar" | "cortar", centroPerfil: Vec3,
): Limite {
  const cx = caixa(ctx);
  switch (c.tipo) {
    case "cego":
    case "planoMedio":
      if (!(c.dist > 0)) throw new Error("A profundidade deve ser maior que zero.");
      return { comp: c.dist };
    case "passante":
    case "passanteAmbos": {
      if (!cx) throw new Error("Passante precisa de um sólido para atravessar.");
      let m = 0;
      for (const x of [cx.min[0], cx.max[0]]) for (const y of [cx.min[1], cx.max[1]]) for (const z of [cx.min[2], cx.max[2]]) {
        m = Math.max(m, esc3(sub3([x, y, z], o), d));
      }
      if (m <= 1e-6) throw new Error("Não há material nesse sentido: inverta a direção.");
      return { comp: m + 1 };
    }
    case "vertice": {
      const t = esc3(sub3(pontoDeRef(c.ref, ctx), o), d);
      if (t <= 1e-6) throw new Error("O vértice está do outro lado: inverta a direção.");
      return { comp: t };
    }
    case "superficie":
    case "deslocSuperficie": {
      let p = planoDeRef(c.ref, ctx);
      if (c.tipo === "deslocSuperficie") {
        const s = (c.inverterDesloc ? -1 : 1) * c.dist;
        p = { ...p, origem: soma3(p.origem, mul3(p.normal, s)) };
      }
      const dn = esc3(d, p.normal);
      if (Math.abs(dn) < 1e-9) throw new Error("A superfície é paralela à direção da extrusão.");
      const t = esc3(sub3(p.origem, o), p.normal) / dn;
      if (Math.abs(Math.abs(dn) - 1) < 1e-6) {
        if (t <= 1e-6) throw new Error("A superfície está do outro lado: inverta a direção.");
        return { comp: t };
      }
      // plano inclinado: extrude além dele e apara
      return { comp: Math.max(Math.abs(t), cx?.diag ?? 0) * 2 + 10, aparar: p };
    }
    case "proximo": {
      const peca = exigirPeca(ctx, "Até o próximo");
      const hits = cortesDoRaio(peca, centroPerfil, d);
      if (!hits.length) throw new Error("Nada à frente do perfil: inverta a direção.");
      // corte: atravessa o primeiro trecho de material; ressalto: vai até tocar a peça
      const dentro = hits.length % 2 === 1;
      const t = op === "cortar" ? (dentro ? hits[0] : hits[1] ?? hits[0]) : hits[0];
      return { comp: t };
    }
  }
}

function aplicarInclinacao(tool: Shape3D, inc: Inclinacao | undefined, r: Referencial, inicio: Vec3, d: Vec3): Shape3D {
  if (!inc?.ativa || !inc.angulo) return tool;
  const neutro = new Plane(inicio, r.x, d);
  const ang = inc.paraFora ? -inc.angulo : inc.angulo;
  type Ff = { not(f: (g: Ff) => Ff): Ff; parallelTo(p: Plane): Ff };
  return tool.draft(ang, (f) => (f as unknown as Ff).not((g) => g.parallelTo(neutro)) as never, neutro);
}

/**
 * Condições "até o vértice / superfície / deslocamento da superfície": a própria referência diz
 * para que lado extrudar (não é preciso inverter a direção). Null = decide o botão Inverter.
 */
function sentidoDaReferencia(cond: Condicao, r: Referencial, inicio: Vec3, centro: Vec3, ctx: Ctx): 1 | -1 | null {
  let t: number;
  if (cond.tipo === "vertice") {
    t = esc3(sub3(pontoDeRef(cond.ref, ctx), inicio), r.normal);
  } else if (cond.tipo === "superficie" || cond.tipo === "deslocSuperficie") {
    let p = planoDeRef(cond.ref, ctx);
    if (cond.tipo === "deslocSuperficie") {
      p = { ...p, origem: soma3(p.origem, mul3(p.normal, (cond.inverterDesloc ? -1 : 1) * cond.dist)) };
    }
    const dn = esc3(r.normal, p.normal);
    if (Math.abs(dn) < 1e-9) return null;
    // onde a reta normal ao esboço, saindo do centro do perfil, encontra a superfície
    t = esc3(sub3(p.origem, centro), p.normal) / dn;
  } else return null;
  return Math.abs(t) > 1e-6 ? (t > 0 ? 1 : -1) : null;
}

function prismaDirecao(
  D: Drawing, r: Referencial, s0: number, sentido: 1 | -1, cond: Condicao, inc: Inclinacao | undefined,
  ctx: Ctx, op: "adicionar" | "cortar", centro2: P2,
): Shape3D {
  const inicio = soma3(r.origem, mul3(r.normal, s0));
  const centro = paraMundo({ ...r, origem: inicio }, centro2.x, centro2.y);
  sentido = sentidoDaReferencia(cond, r, inicio, centro, ctx) ?? sentido;
  const d = mul3(r.normal, sentido);
  if (cond.tipo === "planoMedio") {
    const t = noPlano(D, r, s0 - cond.dist / 2).extrude(cond.dist);
    return aplicarInclinacao(t, inc, r, inicio, d);
  }
  const lim = limiteDa(cond, inicio, d, ctx, op, centro);
  let t = noPlano(D, r, s0).extrude(sentido * lim.comp);
  t = aplicarInclinacao(t, inc, r, inicio, d);
  if (lim.aparar) t = comumSolidos(t, semiespaco(lim.aparar, inicio, lim.comp));
  return t;
}

function centroDoDesenho(D: Drawing): P2 {
  const b = (D as unknown as { boundingBox: { center: [number, number] } }).boundingBox;
  return { x: b.center[0], y: b.center[1] };
}

function extrusao(f: FeatureExtrusao, ctx: Ctx): Ferramenta[] {
  let r: Referencial;
  let D: Drawing;
  let esb: FeatureEsboco | null = null;
  if (f.esboco) {
    esb = esbocoDe(f.esboco, ctx);
    r = referencial(esb.suporte, ctx.planos);
  } else {
    r = referencial({ tipo: "plano", plano: f.plano, deslocamento: f.deslocamento });
  }
  const base = esb ? null : desenharPerfil(f.perfil).translate(f.centroU, f.centroV);
  if (f.fino?.ativo) D = desenhoFino(esb, base, f.fino, f.contornos);
  else D = base ?? desenhoDoEsboco(esb!, f.contornos);

  // corte com lado invertido: remove tudo o que está fora do perfil
  if (f.operacao === "cortar" && f.inverterLadoCorte) {
    const cx = caixa(ctx);
    const L = (cx?.diag ?? 100) * 4;
    D = drawRectangle(L, L).cut(D);
  }

  // início
  let s0 = 0;
  const de = f.de ?? { tipo: "plano", dist: 0, inverter: false };
  if (de.tipo === "deslocamento") s0 = (de.inverter ? -1 : 1) * de.dist;
  else if (de.tipo === "superficie") {
    const p = planoDeRef(de.ref, ctx);
    if (Math.abs(Math.abs(esc3(p.normal, r.normal)) - 1) > 1e-6) throw new Error("O início deve ser paralelo ao plano do esboço.");
    s0 = esc3(sub3(p.origem, r.origem), r.normal);
  } else if (de.tipo === "vertice") s0 = esc3(sub3(pontoDeRef(de.ref, ctx), r.origem), r.normal);

  const sentido: 1 | -1 = f.inverter ? -1 : 1;
  // a profundidade da direção 1 (cego/plano médio) é sempre `profundidade`;
  // condicao.dist fica para o deslocamento em "deslocamento da superfície"
  const cond: Condicao = { ...(f.condicao ?? { tipo: "cego", dist: 0 }) };
  if (cond.tipo === "cego" || cond.tipo === "planoMedio") cond.dist = Math.abs(f.profundidade);
  if (f.profundidade < 0) throw new Error("Use \"Inverter direção\" em vez de profundidade negativa.");
  const centro2 = centroDoDesenho(D);
  let tool: Shape3D;
  const nomear = (t: Shape3D) => {
    const reg = registroAtual();
    // inclinação, recurso fino e corte invertido mudam as faces: ficam pela assinatura
    if (!reg || f.inclinacao?.ativa || f.fino?.ativo || (f.operacao === "cortar" && f.inverterLadoCorte)) return;
    const inicio = soma3(r.origem, mul3(r.normal, s0));
    const sent = sentidoDaReferencia(cond, r, inicio, paraMundo({ ...r, origem: inicio }, centro2.x, centro2.y), ctx) ?? sentido;
    try {
      nomearExtrusao(reg, f.id, t, esb, r, s0, sent);
    } catch {
      /* sem nomes: as referências usam a assinatura */
    }
  };
  if (cond.tipo === "passanteAmbos") {
    // um dos lados pode não ter material (perfil numa face da peça): usa só o que existir
    const lados = ([1, -1] as const).flatMap((sg) => {
      try {
        return [prismaDirecao(D, r, s0, sg, { ...cond, tipo: "passante" }, f.inclinacao, ctx, f.operacao, centro2)];
      } catch {
        return [];
      }
    });
    if (!lados.length) throw new Error("Não há material para atravessar.");
    tool = lados.length === 2 ? unirSolidos(lados[0], lados[1]) : lados[0];
  } else {
    tool = prismaDirecao(D, r, s0, sentido, cond, f.inclinacao, ctx, f.operacao, centro2);
    if (f.direcao2?.ativa && cond.tipo !== "planoMedio") {
      const t2 = prismaDirecao(D, r, s0, sentido === 1 ? -1 : 1, f.direcao2.condicao, f.direcao2.inclinacao, ctx, f.operacao, centro2);
      tool = unirSolidos(tool, t2);
    }
  }
  nomear(tool);
  return [{ tool, op: f.operacao }];
}

// ---------- revolução ----------

function revolucao(f: FeatureRevolucao, ctx: Ctx): Ferramenta[] {
  if (!f.esboco) return [{ tool: revolucaoRapida(f), op: f.operacao }];
  const esb = esbocoDe(f.esboco, ctx);
  const r = referencial(esb.suporte, ctx.planos);
  let eixo: { origem: Vec3; dir: Vec3 };
  if (f.eixo) eixo = eixoDeRef(f.eixo, ctx);
  else {
    // sem eixo escolhido: 1ª linha de construção do esboço; sem ela, o eixo V do esboço
    const pts = mapaPontos(esb);
    const lc = esb.geos.find((g) => g.tipo === "linha" && g.construcao && !g.externa);
    if (lc && lc.tipo === "linha") {
      const a = paraMundo(r, pts.get(lc.p1)!.x, pts.get(lc.p1)!.y);
      const b = paraMundo(r, pts.get(lc.p2)!.x, pts.get(lc.p2)!.y);
      eixo = { origem: a, dir: normalizar(sub3(b, a)) };
    } else eixo = { origem: r.origem, dir: r.y };
  }
  const D = f.fino?.ativo ? desenhoFino(esb, null, f.fino, f.contornos) : desenhoDoEsboco(esb, f.contornos);
  const sk = () => noPlano(D, r);
  const ang = Math.min(360, Math.max(0.1, f.angulo));
  const sentido = f.inverter ? -1 : 1;
  let tool = sk().revolve(mul3(eixo.dir, sentido), { origin: eixo.origem, angle: ang });
  if (f.planoMedio && ang < 360) tool = tool.rotate((-sentido * ang) / 2, eixo.origem, eixo.dir);
  else if (f.direcao2?.ativa && ang < 360 && f.direcao2.angulo > 0) {
    const t2 = sk().revolve(mul3(eixo.dir, -sentido), { origin: eixo.origem, angle: Math.min(360 - ang, f.direcao2.angulo) });
    tool = unirSolidos(tool, t2);
  }
  return [{ tool, op: f.operacao }];
}

function revolucaoRapida(f: FeatureRevolucao): Shape3D {
  if (f.largura <= 0 || f.altura <= 0) throw new Error("Largura e altura devem ser positivas.");
  if (f.raioInterno < 0) throw new Error("O perfil não pode cruzar o eixo.");
  const desenho = drawRectangle(f.largura, f.altura).translate(f.raioInterno + f.largura / 2, f.altura / 2);
  // mesma base dos esboços; o eixo é o "vertical" (y) do plano, passando pela origem
  const r = referencial({ tipo: "plano", plano: f.plano, deslocamento: 0 });
  const esboco = noPlano(desenho, r) as unknown as Sk;
  return esboco.revolve(r.y, { origin: [0, 0, 0], angle: Math.min(360, Math.max(1, f.angulo)) });
}

// ---------- chapa metálica (docs/funcional/chapa.md) ----------

function exigirChapa(ctx: Ctx, oque: string): ModeloChapa {
  if (!ctx.chapa) throw new Error(`${oque} precisa de uma Flange base (ou Converter em chapa) antes dele na árvore.`);
  return ctx.chapa;
}

/** Recursos que criam paredes ou cortam por planos 3D só valem com a chapa dobrada. */
function exigirChapaDobrada(ctx: Ctx, oque: string): ModeloChapa {
  const m = exigirChapa(ctx, oque);
  if (m.planas.size) throw new Error(`${oque}: a chapa está desdobrada — coloque um Dobrar antes deste recurso.`);
  return m;
}

/** Peça = chapa (+ corpo anterior) com os recursos comuns que vieram depois reaplicados. */
function reconstruirChapa(ctx: Ctx) {
  let p = ctx.chapa!.solido();
  if (ctx.corpoAntesChapa) p = unirSolidos(ctx.corpoAntesChapa, p);
  for (const f of ctx.opsAposChapa) p = f.op === "adicionar" ? unirSolidos(p, f.tool) : cortarSolido(p, f.tool);
  ctx.peca = p;
}

const grausRad = (g: number) => (g * Math.PI) / 180;
type V2 = { x: number; y: number };
const unit2 = (a: V2): V2 => {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
};

function flangeBase(f: FeatureFlangeBase, ctx: Ctx): ModeloChapa {
  if (!(f.espessura > 0)) throw new Error("A espessura da chapa deve ser maior que zero.");
  if (!(f.raio >= 0)) throw new Error("O raio de dobra não pode ser negativo.");
  if (!(f.fatorK >= 0 && f.fatorK <= 1)) throw new Error("O fator K fica entre 0 e 1 (típico 0,3 a 0,5).");
  const esb = esbocoDe(f.esboco, ctx);
  const r = referencial(esb.suporte, ctx.planos);
  const m = new ModeloChapa({ t: f.espessura, r: f.raio, k: f.fatorK });
  let lacos: Laco[] | null = null;
  try {
    lacos = encontrarLacos(esb);
  } catch {
    lacos = null;
  }
  if (lacos) {
    // perfil fechado: uma placa no plano do esboço
    m.raiz(`${f.id}:0`, { o: r.origem, u: r.x, v: r.y, n: r.normal }, f.inverter ? -1 : 1, desenhoDoEsboco(esb), lacos.map((l) => l.poligono));
    return m;
  }
  // perfil aberto (só linhas): paredes ao longo do perfil, dobras com o raio da chapa nos cantos
  const linhas = esb.geos.filter((g) => !g.construcao && !g.oculta && g.tipo !== "ponto");
  if (!linhas.length || linhas.some((g) => g.tipo !== "linha")) {
    throw new Error("Flange base: use um contorno fechado (placa) ou um perfil aberto só de linhas (perfil dobrado).");
  }
  const pl = cadeiaAberta(esb);
  if (!pl || pl.length < 2) throw new Error("O perfil aberto deve ser uma cadeia única de linhas.");
  if (!(f.profundidade > 0)) throw new Error("A profundidade deve ser maior que zero.");
  const t = f.espessura;
  const U = mul3(r.normal, f.inverterDirecao ? -1 : 1);
  const [u0, u1] = f.planoMedio ? [-f.profundidade / 2, f.profundidade / 2] : [0, f.profundidade];
  const segs = pl.slice(1).map((b, i) => {
    const a = pl[i];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    return { a, L, d: { x: (b.x - a.x) / L, y: (b.y - a.y) / L } };
  }).filter((sg) => sg.L > 1e-9);
  const em3 = (d: V2): Vec3 => soma3(mul3(r.x, d.x), mul3(r.y, d.y));
  // cantos: ângulo e se a dobra vai para o lado do material
  const v0 = em3(segs[0].d);
  const n0 = cruz(U, v0);
  const lado = em3({ x: -segs[0].d.y, y: segs[0].d.x });
  const s0: 1 | -1 = esc3(n0, lado) * (f.inverter ? -1 : 1) >= 0 ? 1 : -1;
  // recuos dos cantos: a linha do esboço é a face de referência (canto vivo virtual)
  const cantos = segs.slice(1).map((sg, i) => {
    const ant = segs[i];
    const cos = Math.max(-1, Math.min(1, ant.d.x * sg.d.x + ant.d.y * sg.d.y));
    const theta = Math.acos(cos);
    if (theta > grausRad(175)) throw new Error("Ângulo do perfil fechado demais (dobra acima de 175°).");
    const vira = ant.d.x * sg.d.y - ant.d.y * sg.d.x; // + = vira à esquerda no esboço
    return { theta, vira };
  });
  const recuoCanto = (i: number, paraMaterial: boolean) => {
    const c = cantos[i];
    if (!c || c.theta < 1e-9) return 0;
    return (paraMaterial ? t + f.raio : f.raio) * Math.tan(c.theta / 2);
  };
  // a primeira parede define o lado do material; os cantos seguintes viram para dentro/fora dele
  const ladoEsq = s0 * esc3(n0, lado) >= 0; // material à esquerda do perfil?
  const paraMat = cantos.map((c) => (c.vira > 0) === ladoEsq);
  const rect = (y1: number) => retanguloDesenho(u0, u1, 0, y1);
  const cont = (y1: number) => [[{ x: u0, y: 0 }, { x: u1, y: 0 }, { x: u1, y: y1 }, { x: u0, y: y1 }]];
  const comp = (i: number) => segs[i].L - (i > 0 ? recuoCanto(i - 1, paraMat[i - 1]) : 0) - (i < cantos.length ? recuoCanto(i, paraMat[i]) : 0);
  if (segs.some((_, i) => comp(i) <= 1e-6)) throw new Error("Um trecho do perfil é curto demais para as dobras (raio + espessura).");
  const p0 = soma3(r.origem, em3(segs[0].a));
  let w = m.raiz(`${f.id}:0`, { o: p0, u: U, v: v0, n: n0 }, s0, rect(comp(0)), cont(comp(0)));
  for (let i = 1; i < segs.length; i++) {
    const L0 = comp(i - 1);
    w = m.dobrar({
      pai: w, idDobra: `${f.id}:d${i}`, idFilha: `${f.id}:${i}`, e0: { x: 0, y: L0 }, e: { x: 1, y: 0 }, d: { x: 0, y: 1 },
      s0: u0, s1: u1, theta: cantos[i - 1].theta, r: f.raio, paraMaterial: paraMat[i - 1], forma: rect(comp(i)), contornos: cont(comp(i)),
    });
  }
  return m;
}

/** Parede e aresta da chapa para cada aresta escolhida (antes de mexer em qualquer parede). */
function arestasDaChapa(m: ModeloChapa, refs: Referencia[], ctx: Ctx, oque: string) {
  if (!refs.length) throw new Error(`${oque}: escolha as arestas.`);
  const peca = exigirPeca(ctx, oque);
  return refs.map((ref) => {
    if (ref.tipo !== "aresta") throw new Error(`${oque}: escolha arestas retas da chapa.`);
    const ass = assinaturaAresta(acharAresta(peca, ref.ass));
    if (ass.geom !== "linha") throw new Error(`${oque}: a aresta precisa ser reta.`);
    const h = m.acharAresta(ass.a, ass.b);
    if (!h) throw new Error(`${oque}: a aresta precisa ser uma borda reta de uma parede plana da chapa (não de uma dobra).`);
    const L = Math.hypot(h.q.x - h.p.x, h.q.y - h.p.y);
    const e = unit2({ x: h.q.x - h.p.x, y: h.q.y - h.p.y });
    const d = normalExterna(h.p, h.q, areaContorno(h.contorno));
    return { ...h, L, e, d };
  });
}

/** Dobra uma aba em cada aresta (flange de aresta e bainha). */
function dobrarArestas(
  m: ModeloChapa, f: { id: string }, arestas: ReturnType<typeof arestasDaChapa>,
  o: {
    theta: number; r: number; inverter: boolean; setback: number; compReto: number; desloc0: number; desloc1: number; folga?: number;
    /** Lado da dobra fixo (meia-esquadria: vem do perfil), em vez de pela face da aresta. */
    paraMaterial?: boolean;
  },
): AbaFeita[] {
  const t = m.p.t;
  const feitas: AbaFeita[] = [];
  arestas.forEach((h, i) => {
    const s0 = h.ta * h.L + o.desloc0, s1 = h.tb * h.L - o.desloc1;
    if (s1 - s0 <= 1e-6) throw new Error("Os deslocamentos são maiores que a aresta.");
    // na face de cima, a aba sobe; na de referência, desce (Inverter troca)
    const paraMaterial = o.paraMaterial ?? (h.noTopo !== o.inverter);
    const noLocal = (a0: number, a1: number, b0: number, b1: number) =>
      transformarDesenho(retanguloDesenho(a0, a1, b0, b1), h.e.x, h.d.x, h.e.y, h.d.y, h.p.x, h.p.y);
    if (o.setback > 1e-9) {
      m.recortar(h.parede.id, noLocal(s0, s1, -o.setback, 0.01));
      // alívio retangular nas pontas quando a aba não ocupa a aresta toda
      if (s0 > 1e-6) m.recortar(h.parede.id, noLocal(s0 - t, s0, -(o.setback + t), 0.01));
      if (s1 < h.L - 1e-6) m.recortar(h.parede.id, noLocal(s1, s1 + t, -(o.setback + t), 0.01));
    }
    const e0 = { x: h.p.x - h.d.x * o.setback, y: h.p.y - h.d.y * o.setback };
    const forma = o.compReto > 1e-6 ? retanguloDesenho(s0, s1, 0, o.compReto) : null;
    const filha = m.dobrar({
      pai: h.parede, idDobra: `${f.id}:d${i}`, idFilha: `${f.id}:${i}`, e0, e: h.e, d: h.d, s0, s1, theta: o.theta, r: o.r,
      paraMaterial, forma, contornos: forma ? [[{ x: s0, y: 0 }, { x: s1, y: 0 }, { x: s1, y: o.compReto }, { x: s0, y: o.compReto }]] : [],
    });
    feitas.push({ h, filha, dobra: m.dobras[m.dobras.length - 1], s0, s1, comParede: !!forma });
  });
  if (o.folga !== undefined) cantosAutomaticos(m, feitas, Math.max(0, o.folga));
  return feitas;
}

interface AbaFeita {
  h: ReturnType<typeof arestasDaChapa>[number];
  filha: Parede;
  dobra: Dobra;
  s0: number;
  s1: number;
  comParede: boolean;
}

/**
 * Canto automático: abas da mesma flange em arestas que se encontram num canto são aparadas
 * pelo plano bissetor das duas paredes (meia-esquadria), afastadas pela folga. O corte pega a
 * parede e a dobra de cada aba; no planificado vira corte perpendicular à chapa.
 */
function cantosAutomaticos(m: ModeloChapa, feitas: AbaFeita[], folga: number) {
  const t = m.p.t;
  const ponta = (f: AbaFeita, s: number) => ({ x: f.h.p.x + f.h.e.x * s, y: f.h.p.y + f.h.e.y * s });
  const meio = (w: Parede) => ({ p: local3(w.q, { x: 0, y: 0 }, (w.s * t) / 2), n: w.q.n });
  const longe = (f: AbaFeita) => local3(f.filha.q, { x: (f.s0 + f.s1) / 2, y: 0 }, (f.filha.s * t) / 2);
  for (let i = 0; i < feitas.length; i++) {
    for (let j = i + 1; j < feitas.length; j++) {
      const A = feitas[i], B = feitas[j];
      if (A.h.parede !== B.h.parede || !A.comParede || !B.comParede) continue;
      const pa = [ponta(A, A.s0), ponta(A, A.s1)], pb = [ponta(B, B.s0), ponta(B, B.s1)];
      let canto: { x: number; y: number } | null = null;
      for (const p of pa) for (const q of pb) if (Math.hypot(p.x - q.x, p.y - q.y) < 1e-3) canto = p;
      if (!canto) continue;
      const mA = meio(A.filha), mB = meio(B.filha), fA = longe(A), fB = longe(B);
      // bissetor: nA·(x − pA) = σ·nB·(x − pB); o certo deixa cada aba de um lado
      let melhor: { N: Vec3; K: number; sep: number; lado: number } | null = null;
      for (const sg of [1, -1]) {
        const N = sub3(mA.n, mul3(mB.n, sg));
        const l = Math.hypot(...N);
        if (l < 1e-6) continue;
        const K = esc3(mA.n, mA.p) - sg * esc3(mB.n, mB.p);
        const vA = (esc3(N, fA) - K) / l, vB = (esc3(N, fB) - K) / l;
        if (vA * vB >= 0) continue;
        const sep = Math.min(Math.abs(vA), Math.abs(vB));
        if (!melhor || sep > melhor.sep) melhor = { N, K, sep, lado: Math.sign(vA) };
      }
      let p0: Vec3, n: Vec3;
      if (melhor) {
        const l2 = esc3(melhor.N, melhor.N);
        p0 = mul3(melhor.N, melhor.K / l2);
        n = mul3(melhor.N, melhor.lado / Math.sqrt(l2));
      } else {
        // paredes paralelas (bainhas): plano perpendicular à mãe pela bissetriz do canto
        const W = A.h.parede;
        const sai = (f: AbaFeita) => {
          const outra = Math.hypot(ponta(f, f.s0).x - canto!.x, ponta(f, f.s0).y - canto!.y) < 1e-3 ? f.s1 : f.s0;
          const q = ponta(f, outra);
          const l = Math.hypot(q.x - canto!.x, q.y - canto!.y);
          return { x: (q.x - canto!.x) / l, y: (q.y - canto!.y) / l };
        };
        const uA = sai(A), uB = sai(B);
        const d = { x: uA.x - uB.x, y: uA.y - uB.y };
        const l = Math.hypot(d.x, d.y);
        if (l < 1e-6) continue;
        p0 = local3(W.q, canto, 0);
        n = sub3(local3(W.q, { x: d.x / l, y: d.y / l }, 0), local3(W.q, { x: 0, y: 0 }, 0));
      }
      const chave = `${A.dobra.id}|${B.dobra.id}`;
      const corteA = { p: soma3(p0, mul3(n, folga / 2)), m: n, canto: chave };
      const corteB = { p: soma3(p0, mul3(n, -folga / 2)), m: mul3(n, -1), canto: chave };
      for (const [f, c] of [[A, corteA], [B, corteB]] as const) {
        (f.filha.cortes ??= []).push(c);
        (f.dobra.cortes ??= []).push(c);
      }
    }
  }
}

function flangeAresta(f: FeatureFlangeAresta, ctx: Ctx) {
  const m = exigirChapaDobrada(ctx, "A flange de aresta");
  if (!(f.angulo > 0 && f.angulo <= 180)) throw new Error("O ângulo da flange fica entre 0° e 180°.");
  const theta = grausRad(f.angulo);
  const r = f.raioProprio ? f.raio : m.p.r;
  const arestas = arestasDaChapa(m, f.arestas, ctx, "Flange de aresta");
  dobrarArestas(m, f, arestas, {
    theta, r, inverter: f.inverter, setback: recuo(f.posicao, theta, r, m.p.t),
    compReto: comprimentoReto(f.medicao, f.comprimento, theta, r, m.p.t), desloc0: f.deslocInicio, desloc1: f.deslocFim,
    folga: f.folga ?? 0.25,
  });
}

/**
 * Flange de meia-esquadria: o perfil aberto (linhas) desenhado num plano perpendicular à 1ª
 * aresta, começando nela, é levado ao longo de cada aresta escolhida. A 1ª linha vira a aba
 * (como uma flange de aresta, medida até o canto vivo virtual externo); cada canto do perfil
 * vira uma dobra com o raio da chapa e cada linha seguinte, uma parede (também medida até os
 * cantos vivos virtuais externos). Arestas que se encontram num canto: todas as paredes e dobras
 * das duas abas são aparadas pelo plano bissetor do canto, afastadas pela folga.
 */
function meiaEsquadria(f: FeatureMeiaEsquadria, ctx: Ctx) {
  const m = exigirChapaDobrada(ctx, "A flange de meia-esquadria");
  const t = m.p.t;
  const r = f.raioProprio ? f.raio : m.p.r;
  if (!(r > 0)) throw new Error("O raio de dobra deve ser maior que zero.");
  const arestas = arestasDaChapa(m, f.arestas, ctx, "Flange de meia-esquadria");
  // perfil: cadeia de linhas no espaço, começando na ponta mais perto da 1ª aresta
  const esb = esbocoDe(f.esboco, ctx);
  const rs = referencial(esb.suporte, ctx.planos);
  if (esb.geos.some((g) => !g.construcao && !g.externa && g.tipo !== "linha" && g.tipo !== "ponto")) {
    throw new Error("Flange de meia-esquadria: o perfil deve ter só linhas (arcos: próxima versão).");
  }
  const cadeia = cadeiaAberta(esb);
  if (!cadeia || cadeia.length < 2) throw new Error("Flange de meia-esquadria: desenhe um perfil aberto (cadeia de linhas) começando na aresta.");
  const h0 = arestas[0], W0 = h0.parede;
  const A0 = local3(W0.q, h0.p), B0 = local3(W0.q, h0.q);
  const eixo = normalizar(sub3(B0, A0));
  if (Math.abs(esc3(rs.normal, eixo)) < 0.999) {
    throw new Error("Flange de meia-esquadria: desenhe o perfil num plano perpendicular à 1ª aresta (ex.: na face da ponta da chapa).");
  }
  let pts = cadeia.map((p) => paraMundo(rs, p.x, p.y));
  const distAresta = (P: Vec3) => {
    const v = sub3(P, A0);
    return Math.hypot(...sub3(v, mul3(eixo, esc3(v, eixo))));
  };
  if (distAresta(pts[pts.length - 1]) < distAresta(pts[0])) pts = pts.reverse();
  if (distAresta(pts[0]) > Math.max(1, 2 * t)) throw new Error("Flange de meia-esquadria: o perfil precisa começar na aresta escolhida.");
  const dirs = pts.slice(1).map((P, i) => sub3(P, pts[i]));
  const L = dirs.map((v) => Math.hypot(...v));
  if (L.some((x) => x < 1e-6)) throw new Error("Flange de meia-esquadria: o perfil tem linhas de comprimento zero.");
  const s = dirs.map((v, i) => mul3(v, 1 / L[i]));
  // 1ª aba: ângulo entre a direção de fora da aresta (no plano da chapa) e a 1ª linha
  const d3 = soma3(mul3(W0.q.u, h0.d.x), mul3(W0.q.v, h0.d.y));
  const cima = mul3(W0.q.n, W0.s);
  const theta1 = Math.atan2(Math.abs(esc3(s[0], cima)), esc3(s[0], d3));
  if (theta1 < 1e-3) throw new Error("Flange de meia-esquadria: a 1ª linha do perfil não pode seguir no plano da chapa.");
  const sobe = esc3(s[0], cima) > 0;
  const paraMaterial1 = sobe !== f.inverter;
  // cantos do perfil: ângulo e recuo (medida até o canto vivo virtual externo)
  const thetas = s.slice(1).map((v, i) => Math.acos(Math.max(-1, Math.min(1, esc3(s[i], v)))));
  if (thetas.some((x) => x > grausRad(175))) throw new Error("Flange de meia-esquadria: canto do perfil fechado demais (acima de 175°).");
  const tg = (x: number) => (x <= Math.PI / 2 + 1e-9 ? Math.tan(x / 2) : 1);
  const ded = thetas.map((x) => (r + t) * tg(x));
  const comp = L.map((x, i) => {
    let c = i === 0 ? comprimentoReto("externoVirtual", x, theta1, r, t) : x;
    if (i > 0) c -= ded[i - 1];
    if (i < ded.length) c -= ded[i];
    return c;
  });
  if (comp.some((c) => c <= 1e-6)) throw new Error("Flange de meia-esquadria: uma linha do perfil é curta demais para as dobras (raio + espessura).");
  const feitas = dobrarArestas(m, f, arestas, {
    theta: theta1, r, inverter: false, setback: recuo(f.posicao, theta1, r, t), compReto: comp[0], desloc0: 0, desloc1: 0,
    paraMaterial: paraMaterial1,
  });
  // paredes seguintes; o lado de cada dobra sai do perfil na 1ª aresta e vale para as outras
  const lados: boolean[] = [];
  const cadeias = feitas.map((fe, j) => {
    const paredes = [fe.filha], dobras = [fe.dobra];
    let atual = fe.filha;
    for (let k = 1; k < s.length; k++) {
      if (j === 0) {
        const b = sub3(s[k], mul3(s[k - 1], esc3(s[k], s[k - 1])));
        lados[k] = esc3(b, mul3(atual.q.n, atual.s)) > 0;
      }
      const forma = retanguloDesenho(fe.s0, fe.s1, 0, comp[k]);
      atual = m.dobrar({
        pai: atual, idDobra: `${f.id}:d${j}_${k}`, idFilha: `${f.id}:${j}_${k}`, e0: { x: 0, y: comp[k - 1] }, e: { x: 1, y: 0 },
        d: { x: 0, y: 1 }, s0: fe.s0, s1: fe.s1, theta: thetas[k - 1], r, paraMaterial: lados[k], forma,
        contornos: [[{ x: fe.s0, y: 0 }, { x: fe.s1, y: 0 }, { x: fe.s1, y: comp[k] }, { x: fe.s0, y: comp[k] }]],
      });
      paredes.push(atual);
      dobras.push(m.dobras[m.dobras.length - 1]);
    }
    return { fe, paredes, dobras };
  });
  // cantos entre arestas vizinhas da mesma parede: plano bissetor do canto (perpendicular à chapa)
  const ponta = (fe: AbaFeita, x: number) => ({ x: fe.h.p.x + fe.h.e.x * x, y: fe.h.p.y + fe.h.e.y * x });
  for (let i = 0; i < cadeias.length; i++) {
    for (let j = i + 1; j < cadeias.length; j++) {
      const A = cadeias[i], B = cadeias[j];
      if (A.fe.h.parede !== B.fe.h.parede) continue;
      let canto: V2 | null = null;
      for (const p of [ponta(A.fe, A.fe.s0), ponta(A.fe, A.fe.s1)]) {
        for (const q of [ponta(B.fe, B.fe.s0), ponta(B.fe, B.fe.s1)]) if (Math.hypot(p.x - q.x, p.y - q.y) < 1e-3) canto = p;
      }
      if (!canto) continue;
      const sai = (fe: AbaFeita) => {
        const outra = Math.hypot(ponta(fe, fe.s0).x - canto!.x, ponta(fe, fe.s0).y - canto!.y) < 1e-3 ? fe.s1 : fe.s0;
        return unit2({ x: ponta(fe, outra).x - canto!.x, y: ponta(fe, outra).y - canto!.y });
      };
      const uA = sai(A.fe), uB = sai(B.fe);
      const dl = unit2({ x: uA.x - uB.x, y: uA.y - uB.y });
      const W = A.fe.h.parede;
      const p0 = local3(W.q, canto, 0);
      const n = sub3(local3(W.q, dl, 0), local3(W.q, { x: 0, y: 0 }, 0));
      const g = Math.max(0, f.folga) / 2;
      const chave = `${A.dobras[0].id}|${B.dobras[0].id}`;
      const cA = { p: soma3(p0, mul3(n, g)), m: n, canto: chave }, cB = { p: soma3(p0, mul3(n, -g)), m: mul3(n, -1), canto: chave };
      for (const [cad, c] of [[A, cA], [B, cB]] as const) {
        for (const w of cad.paredes) (w.cortes ??= []).push(c);
        for (const b of cad.dobras) (b.cortes ??= []).push(c);
      }
    }
  }
}

function bainha(f: FeatureBainha, ctx: Ctx) {
  const m = exigirChapaDobrada(ctx, "A bainha");
  const t = m.p.t;
  const arestas = arestasDaChapa(m, f.arestas, ctx, "Bainha");
  let theta = Math.PI, r: number, compReto: number;
  if (f.estilo === "fechada") {
    r = 0.01 * t; // dobra sobre ela mesma (folga mínima para o sólido continuar válido)
    compReto = f.comprimento;
  } else if (f.estilo === "aberta") {
    if (!(f.folga > 0)) throw new Error("A folga da bainha aberta deve ser maior que zero.");
    r = f.folga / 2;
    compReto = f.comprimento;
  } else {
    if (!(f.angulo > 0 && f.angulo < 360)) throw new Error("O ângulo da bainha enrolada fica entre 0° e 360°.");
    if (!(f.raio > 0)) throw new Error("O raio da bainha enrolada deve ser maior que zero.");
    theta = grausRad(f.angulo);
    r = f.raio;
    compReto = 0;
  }
  if (f.estilo !== "enrolada" && !(f.comprimento > 0)) throw new Error("O comprimento da bainha deve ser maior que zero.");
  dobrarArestas(m, f, arestas, {
    theta, r, inverter: f.inverter, setback: f.posicao === "materialInterno" ? r + t : 0, compReto, desloc0: 0, desloc1: 0, folga: 0.25,
  });
}

// ---------- cantos (docs/funcional/chapa.md §9) ----------

/** Cantos entre abas vizinhas; sem nenhum, explica o que falta. */
function cantosDaChapa(m: ModeloChapa, oque: string): Canto[] {
  const ks = m.cantos();
  if (!ks.length) throw new Error(`${oque}: não há cantos entre abas vizinhas (flanges em arestas que se encontram).`);
  return ks;
}

/**
 * Fecha um canto entre as paredes-filhas das duas dobras. As dobras são sempre aparadas pelo
 * plano bissetor (afastadas pela folga). As paredes: meia-esquadria (mesmo plano) ou
 * sobreposta/subposta (uma vai até a face de fora da outra; a outra para na face de dentro da
 * primeira, menos a folga). Os cortes anteriores desse canto são trocados.
 */
function tratarCanto(m: ModeloChapa, k: Canto, tipo: FeatureFecharCanto["tipoCanto"], folga: number): boolean {
  const t = m.p.t;
  const wA = m.parede(k.a.filha!), wB = m.parede(k.b.filha!), mae = m.parede(k.a.pai)!;
  if (!wA || !wB) return false;
  // abas com mais paredes depois (perfil de meia-esquadria): ficam como estão
  if (m.dobras.some((d) => d.pai === wA.id || d.pai === wB.id)) return false;
  const chaves = [`${k.a.id}|${k.b.id}`, `${k.b.id}|${k.a.id}`];
  for (const x of [wA, wB, k.a, k.b]) x.cortes = x.cortes?.filter((c) => !c.canto || !chaves.includes(c.canto));
  // estende as duas abas além do canto (fecha frestas de abas feitas em recursos diferentes);
  // os planos do canto aparam o excesso
  const alem = (outra: Dobra) => 2 * (outra.ba + outra.r + t) + 1;
  m.estender(k.a, k.pontaA, k.pontaA === "s1" ? k.sa + alem(k.b) : k.sa - alem(k.b));
  m.estender(k.b, k.pontaB, k.pontaB === "s1" ? k.sb + alem(k.a) : k.sb - alem(k.a));
  const canto = chaves[0];
  const meio = (w: Parede) => ({ p: local3(w.q, { x: 0, y: 0 }, (w.s * t) / 2), n: w.q.n });
  const longe = (w: Parede, b: Dobra) => local3(w.q, { x: (b.s0 + b.s1) / 2, y: 0 }, (w.s * t) / 2);
  const mA = meio(wA), mB = meio(wB), fA = longe(wA, k.a), fB = longe(wB, k.b);
  // plano bissetor das linhas médias que deixa cada aba de um lado
  let melhor: { N: Vec3; K: number; sep: number; lado: number } | null = null;
  for (const sg of [1, -1]) {
    const N = sub3(mA.n, mul3(mB.n, sg));
    const l = Math.hypot(...N);
    if (l < 1e-6) continue;
    const K = esc3(mA.n, mA.p) - sg * esc3(mB.n, mB.p);
    const vA = (esc3(N, fA) - K) / l, vB = (esc3(N, fB) - K) / l;
    if (vA * vB >= 0) continue;
    const sep = Math.min(Math.abs(vA), Math.abs(vB));
    if (!melhor || sep > melhor.sep) melhor = { N, K, sep, lado: Math.sign(vA) };
  }
  let p0: Vec3, n: Vec3;
  if (melhor) {
    const l2 = esc3(melhor.N, melhor.N);
    p0 = mul3(melhor.N, melhor.K / l2);
    n = mul3(melhor.N, melhor.lado / Math.sqrt(l2));
  } else {
    // paredes paralelas (bainhas): plano perpendicular à mãe pela bissetriz do canto
    const sai = (b: Dobra, ponta: "s0" | "s1") => (ponta === "s1" ? { x: -b.e.x, y: -b.e.y } : b.e);
    const uA = sai(k.a, k.pontaA), uB = sai(k.b, k.pontaB);
    const dl = unit2({ x: uA.x - uB.x, y: uA.y - uB.y });
    p0 = local3(mae.q, k.c, 0);
    n = sub3(local3(mae.q, dl, 0), local3(mae.q, { x: 0, y: 0 }, 0));
  }
  const g = folga / 2;
  const miterA: Corte = { p: soma3(p0, mul3(n, g)), m: n, canto }, miterB: Corte = { p: soma3(p0, mul3(n, -g)), m: mul3(n, -1), canto };
  (k.a.cortes ??= []).push(miterA);
  (k.b.cortes ??= []).push(miterB);
  if (tipo === "meiaEsquadria" || !melhor) {
    (wA.cortes ??= []).push(miterA);
    (wB.cortes ??= []).push(miterB);
    return true;
  }
  // sobreposta: "cobre" vai até a face de fora da "coberta"; a coberta para na face de dentro
  const [cobre, coberta, fCobre, fCoberta] = tipo === "sobreposto" ? [wA, wB, fA, fB] : [wB, wA, fB, fA];
  const faces = (w: Parede) => [local3(w.q, { x: 0, y: 0 }, 0), local3(w.q, { x: 0, y: 0 }, w.s * t)];
  const dist = (w: Parede, P: Vec3, X: Vec3) => esc3(w.q.n, sub3(X, P));
  const [c0, c1] = faces(coberta);
  const fora = Math.abs(dist(coberta, c0, fCobre)) > Math.abs(dist(coberta, c1, fCobre)) ? c0 : c1;
  const mCobre = mul3(coberta.q.n, Math.sign(dist(coberta, fora, fCobre)) || 1);
  const [k0, k1] = faces(cobre);
  const dentro = Math.abs(dist(cobre, k0, fCoberta)) < Math.abs(dist(cobre, k1, fCoberta)) ? k0 : k1;
  const mCoberta = mul3(cobre.q.n, Math.sign(dist(cobre, dentro, fCoberta)) || 1);
  (cobre.cortes ??= []).push({ p: fora, m: mCobre, canto });
  (coberta.cortes ??= []).push({ p: soma3(dentro, mul3(mCoberta, folga)), m: mCoberta, canto });
  return true;
}

function fecharCanto(f: FeatureFecharCanto, ctx: Ctx) {
  const m = exigirChapaDobrada(ctx, "Fechar canto");
  if (!(f.folga >= 0)) throw new Error("A distância de folga não pode ser negativa.");
  let n = 0;
  for (const k of cantosDaChapa(m, "Fechar canto")) if (tratarCanto(m, k, f.tipoCanto, f.folga)) n++;
  if (!n) throw new Error("Fechar canto: os cantos encontrados são de flanges de meia-esquadria (já fechados pelo perfil).");
}

/**
 * Alívio de canto (2 dobras): recorte centrado no encontro das linhas de centro das dobras
 * (retangular ou circular, tamanho = lado/diâmetro; automático = maior BA + 2t) ou só a região
 * onde as duas dobras se cruzam (rasgado). Tira da parede-mãe, das dobras e das abas — o
 * planificado mostra o mesmo recorte.
 */
function alivioCanto(f: FeatureAlivioCanto, ctx: Ctx) {
  const m = exigirChapa(ctx, "Alívio de canto");
  const t = m.p.t;
  for (const k of cantosDaChapa(m, "Alívio de canto")) {
    const { a, b } = k;
    // ponto em que dA·(X − e0A) = u e dB·(X − e0B) = v
    const det = a.d.x * b.d.y - a.d.y * b.d.x;
    const ponto = (u: number, v: number): P2 => {
      const ra = u + a.d.x * a.e0.x + a.d.y * a.e0.y, rb = v + b.d.x * b.e0.x + b.d.y * b.e0.y;
      return { x: (ra * b.d.y - rb * a.d.y) / det, y: (a.d.x * rb - b.d.x * ra) / det };
    };
    if (f.tipoAlivio === "rasgado") {
      const poli = [ponto(0, 0), ponto(a.ba, 0), ponto(a.ba, b.ba), ponto(0, b.ba)];
      m.aliviar(k, poli, desenhoDoPoligono(poli));
      continue;
    }
    const lado = f.tamanho > 0 ? f.tamanho : Math.max(a.ba, b.ba) + 2 * t;
    const X = ponto(a.ba / 2, b.ba / 2);
    if (f.tipoAlivio === "circular") {
      const c = circuloAlivio(X, lado / 2);
      m.aliviar(k, c.poli, c.desenho);
    } else {
      const h = lado / 2;
      const q = (i: number, j: number): P2 => ({ x: X.x + i * h * a.e.x + j * h * b.e.x, y: X.y + i * h * a.e.y + j * h * b.e.y });
      const poli = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)];
      m.aliviar(k, poli, desenhoDoPoligono(poli));
    }
  }
}

/**
 * Quebrar canto: chanfro (distância) ou filete (raio) num canto do contorno de uma parede,
 * escolhido pela aresta da espessura (ou por um vértice). Canto convexo: tira material;
 * côncavo: completa. Vale no 3D e no planificado.
 */
function quebrarCanto(f: FeatureQuebrarCanto, ctx: Ctx) {
  const m = exigirChapa(ctx, "Quebrar canto");
  const t = m.p.t;
  if (!f.arestas.length) throw new Error("Quebrar canto: toque nas arestas da espessura (ou nos vértices) dos cantos.");
  if (!(f.distancia > 0)) throw new Error(`Quebrar canto: ${f.tipoQuebra === "filete" ? "o raio" : "a distância"} deve ser maior que zero.`);
  const peca = exigirPeca(ctx, "Quebrar canto");
  for (const ref of f.arestas) {
    let pts: Vec3[];
    if (ref.tipo === "vertice") pts = [ref.p];
    else if (ref.tipo === "aresta") {
      const ass = assinaturaAresta(acharAresta(peca, ref.ass));
      pts = [ass.a, ass.b];
    } else throw new Error("Quebrar canto: escolha arestas da espessura ou vértices.");
    // parede em que os pontos caem nas faces de cima/baixo com o mesmo (x, y) local
    let achou: { w: Parede; V: P2 } | null = null;
    for (const w of m.paredes) {
      const loc = pts.map((P) => ({ x: esc3(sub3(P, w.q.o), w.q.u), y: esc3(sub3(P, w.q.o), w.q.v), z: esc3(sub3(P, w.q.o), w.q.n) }));
      if (!loc.every((l) => Math.abs(l.z) < 1e-3 || Math.abs(l.z - w.s * t) < 1e-3)) continue;
      if (loc.some((l) => Math.hypot(l.x - loc[0].x, l.y - loc[0].y) > 1e-3)) continue;
      if (ref.tipo === "aresta" && Math.abs(Math.abs(loc[0].z - loc[1].z) - t) > 1e-3) continue;
      achou = { w, V: { x: loc[0].x, y: loc[0].y } };
      break;
    }
    if (!achou) throw new Error("Quebrar canto: escolha a aresta da espessura num canto de uma parede plana da chapa (ou o vértice do canto).");
    const { w, V } = achou;
    // as duas bordas que chegam ao canto (no contorno atual da parede)
    const lacos = lacosDoDesenho(w.forma);
    const lados: { dir: P2; L: number }[] = [];
    for (const l of lacos) {
      for (const e of l.ents) {
        if (e.tipo !== "linha") {
          const toca = [e.p0, e.p1].some((p) => Math.hypot(p.x - V.x, p.y - V.y) < 1e-3);
          if (toca) throw new Error("Quebrar canto: um dos lados do canto é curvo (só cantos entre retas).");
          continue;
        }
        for (const [p, q] of [[e.a, e.b], [e.b, e.a]] as const) {
          if (Math.hypot(p.x - V.x, p.y - V.y) > 1e-3) continue;
          const L = Math.hypot(q.x - p.x, q.y - p.y);
          if (L > 1e-6) lados.push({ dir: { x: (q.x - p.x) / L, y: (q.y - p.y) / L }, L });
        }
      }
    }
    if (lados.length !== 2) throw new Error("Quebrar canto: o ponto escolhido não é um canto do contorno da parede.");
    const [t1, t2] = lados.map((x) => x.dir);
    const alfa = Math.acos(Math.max(-1, Math.min(1, t1.x * t2.x + t1.y * t2.y)));
    if (alfa < 1e-3 || alfa > Math.PI - 1e-3) throw new Error("Quebrar canto: o canto escolhido é reto (180°) ou fechado demais.");
    const ub = unit2({ x: t1.x + t2.x, y: t1.y + t2.y });
    const dentro = (P: P2) => lacos.reduce((n, l) => n + (pontoNoPoligono(P, l.pol) ? 1 : 0), 0) % 2 === 1;
    const convexo = dentro({ x: V.x + ub.x * 1e-3, y: V.y + ub.y * 1e-3 });
    const d = f.tipoQuebra === "filete" ? f.distancia / Math.tan(alfa / 2) : f.distancia;
    if (d >= Math.min(lados[0].L, lados[1].L) - 1e-6) throw new Error(`Quebrar canto: ${f.tipoQuebra === "filete" ? "raio" : "distância"} grande demais para os lados do canto.`);
    const T1 = { x: V.x + t1.x * d, y: V.y + t1.y * d }, T2 = { x: V.x + t2.x * d, y: V.y + t2.y * d };
    const fim = convexo ? { x: V.x - ub.x * (d + t), y: V.y - ub.y * (d + t) } : V;
    let D;
    if (f.tipoQuebra === "chanfro") D = desenhoDoPoligono([T1, T2, fim]);
    else {
      const R = f.distancia, C = { x: V.x + (ub.x * R) / Math.sin(alfa / 2), y: V.y + (ub.y * R) / Math.sin(alfa / 2) };
      const M = { x: C.x - ub.x * R, y: C.y - ub.y * R };
      D = draw([T1.x, T1.y]).threePointsArcTo([T2.x, T2.y], [M.x, M.y]).lineTo([fim.x, fim.y]).close();
    }
    if (convexo) m.recortar(w.id, D);
    else m.somar(w.id, D, []);
  }
}

/** Linhas (não de construção) do esboço da dobra, no espaço. */
function linhasDoEsboco(esbId: string | undefined, ctx: Ctx, oque: string) {
  const esb = esbocoDe(esbId, ctx);
  const rs = referencial(esb.suporte, ctx.planos);
  const pts = mapaPontos(esb);
  const linhas = esb.geos.filter((g) => g.tipo === "linha" && !g.construcao && !g.externa);
  if (!linhas.length) throw new Error(`${oque}: desenhe uma linha no esboço, atravessando a face onde a chapa deve dobrar.`);
  return {
    rs,
    linhas: linhas.map((g) => {
      const l = g as Extract<typeof g, { tipo: "linha" }>;
      return { A: paraMundo(rs, pts.get(l.p1)!.x, pts.get(l.p1)!.y), B: paraMundo(rs, pts.get(l.p2)!.x, pts.get(l.p2)!.y) };
    }),
  };
}

/**
 * Parede da chapa onde está a linha AB (numa face de cima ou de baixo), a linha em coordenadas
 * locais (pa, e) e a normal no plano `d` que aponta para o lado que se move (o menor, ou o
 * maior com `inverterFixo`). Confere que as dobras já feitas na parede ficam do lado fixo.
 */
function linhaNaChapa(m: ModeloChapa, rs: Referencial, A: Vec3, B: Vec3, inverterFixo: boolean, oque: string) {
  const t = m.p.t;
  for (const w of m.paredes) {
    if (Math.abs(Math.abs(esc3(rs.normal, w.q.n)) - 1) > 1e-6) continue;
    const z = esc3(sub3(A, w.q.o), w.q.n);
    if (Math.abs(z) > 1e-4 && Math.abs(z - w.s * t) > 1e-4) continue;
    const loc = (P: Vec3): V2 => ({ x: esc3(sub3(P, w.q.o), w.q.u), y: esc3(sub3(P, w.q.o), w.q.v) });
    const pa = loc(A), pb = loc(B);
    const meio = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
    if (!w.contornos.some((c) => pontoNoPoligono(meio, c))) continue;
    const e = unit2({ x: pb.x - pa.x, y: pb.y - pa.y });
    let d = { x: -e.y, y: e.x };
    // lado que se move: o menor (pela área dos contornos), salvo "inverter lado fixo"
    const lado = (sg: number) => w.contornos.reduce((s, c) => {
      const parte = recortarPoligono(c, (q) => sg * ((q.x - pa.x) * d.x + (q.y - pa.y) * d.y));
      return s + (parte.length >= 3 ? Math.abs(areaContorno(parte)) : 0);
    }, 0);
    if ((lado(1) > lado(-1)) !== inverterFixo) d = { x: -d.x, y: -d.y };
    for (const b of m.dobras) {
      if (b.pai !== w.id) continue;
      const mb = { x: b.e0.x + (b.e.x * (b.s0 + b.s1)) / 2, y: b.e0.y + (b.e.y * (b.s0 + b.s1)) / 2 };
      if ((mb.x - pa.x) * d.x + (mb.y - pa.y) * d.y > 1e-6) {
        throw new Error(`${oque}: há flanges no lado que vai dobrar. Faça este recurso antes delas na árvore (ou inverta o lado fixo).`);
      }
    }
    return { w, pa, e, d, noTopo: Math.abs(z - w.s * t) <= 1e-4 };
  }
  throw new Error(`${oque}: a linha precisa estar numa face plana da chapa (de cima ou de baixo de uma parede).`);
}

/** Onde começa a faixa da dobra em relação à linha do esboço (ao longo de d). */
function inicioDaDobra(posicao: FeatureDobraEsboco["posicao"], theta: number, r: number, t: number, ba: number) {
  return posicao === "centro" ? -ba / 2 : posicao === "dobraExterna" ? 0 : -recuo(posicao, theta, r, t);
}

/**
 * Dobra esboçada: cada linha do esboço (numa face plana da chapa) dobra a parede ali. O lado
 * maior fica parado (ou o outro, com "inverter lado fixo"); a posição diz onde fica a faixa da
 * dobra em relação à linha: centrada, material interno/externo ou dobra externa.
 */
function dobraEsboco(f: FeatureDobraEsboco, ctx: Ctx) {
  const m = exigirChapaDobrada(ctx, "A dobra esboçada");
  if (!(f.angulo > 0 && f.angulo <= 180)) throw new Error("O ângulo da dobra fica entre 0° e 180°.");
  const { rs, linhas } = linhasDoEsboco(f.esboco, ctx, "Dobra esboçada");
  const t = m.p.t, theta = grausRad(f.angulo);
  const r = f.raioProprio ? f.raio : m.p.r;
  if (!(r > 0)) throw new Error("O raio de dobra deve ser maior que zero.");
  const a = inicioDaDobra(f.posicao, theta, r, t, theta * (r + m.p.k * t));
  linhas.forEach(({ A, B }, i) => {
    const l = linhaNaChapa(m, rs, A, B, f.inverterFixo, "Dobra esboçada");
    m.dobrarPorLinha({
      pai: l.w, idDobra: `${f.id}:d${i}`, idFilha: `${f.id}:${i}`, p0: l.pa, e: l.e, d: l.d, a, theta, r,
      paraMaterial: l.noTopo !== f.inverter,
    });
  });
}

/**
 * Junta: em cada linha, uma dobra de ângulo θ e, depois de um trecho reto, outra de −θ que
 * devolve a chapa paralela à original, deslocada da altura pedida. Altura entre faces do
 * mesmo lado: Z = (2R + t)(1 − cos θ) + L·sen θ, de onde sai o trecho reto L.
 */
function junta(f: FeatureJunta, ctx: Ctx) {
  const m = exigirChapaDobrada(ctx, "A junta");
  if (!(f.angulo > 0 && f.angulo < 180)) throw new Error("O ângulo da junta fica entre 0° e 180° (sem incluir).");
  const { rs, linhas } = linhasDoEsboco(f.esboco, ctx, "Junta");
  const t = m.p.t, theta = grausRad(f.angulo);
  const r = f.raioProprio ? f.raio : m.p.r;
  if (!(r > 0)) throw new Error("O raio de dobra deve ser maior que zero.");
  const Z = f.medicao === "interno" ? f.deslocamento + t : f.medicao === "total" ? f.deslocamento - t : f.deslocamento;
  const L = (Z - (2 * r + t) * (1 - Math.cos(theta))) / Math.sin(theta);
  if (!(L >= -1e-9)) {
    const min = (2 * r + t) * (1 - Math.cos(theta)) + (f.medicao === "interno" ? -t : f.medicao === "total" ? t : 0);
    throw new Error(`Junta: deslocamento pequeno demais para o raio e a espessura (mínimo ${Number(min.toFixed(2))} mm).`);
  }
  const a = inicioDaDobra(f.posicao, theta, r, t, theta * (r + m.p.k * t));
  linhas.forEach(({ A, B }, i) => {
    const l = linhaNaChapa(m, rs, A, B, f.inverterFixo, "Junta");
    const subida = m.dobrarPorLinha({
      pai: l.w, idDobra: `${f.id}:d${i}a`, idFilha: `${f.id}:${i}a`, p0: l.pa, e: l.e, d: l.d, a, theta, r,
      paraMaterial: l.noTopo !== f.inverter,
    });
    // segunda dobra: depois do trecho reto, volta para a direção original (para o lado de d)
    const d3 = soma3(mul3(l.w.q.u, l.d.x), mul3(l.w.q.v, l.d.y));
    try {
      m.dobrarPorLinha({
        pai: subida, idDobra: `${f.id}:d${i}b`, idFilha: `${f.id}:${i}b`, p0: { x: 0, y: Math.max(0, L) }, e: { x: 1, y: 0 }, d: { x: 0, y: 1 },
        a: 0, theta, r, paraMaterial: esc3(subida.q.n, d3) * subida.s > 0,
      });
    } catch {
      throw new Error("Junta: o lado que se move é curto demais para as duas dobras (diminua o deslocamento ou mude a linha).");
    }
  });
}

/** Aba (soma) ou corte (tira) a partir de um esboço feito numa face plana da chapa. */
function abaOuCorte(f: FeatureAbaChapa, ctx: Ctx) {
  const corte = f.tipo === "corteChapa";
  const m = exigirChapa(ctx, corte ? "O corte na chapa" : "A aba");
  const esb = esbocoDe(f.esboco, ctx);
  const rs = referencial(esb.suporte, ctx.planos);
  const t = m.p.t;
  const D = desenhoDoEsboco(esb);
  const lacos = encontrarLacos(esb);
  let usou = false;
  for (const w of m.paredes) {
    if (Math.abs(Math.abs(esc3(rs.normal, w.q.n)) - 1) > 1e-6) continue;
    const z = esc3(sub3(rs.origem, w.q.o), w.q.n);
    if (Math.abs(z) > 1e-4 && Math.abs(z - w.s * t) > 1e-4) continue;
    // esboço → coordenadas locais da parede (giro ou espelho + translação)
    const a = esc3(rs.x, w.q.u), b = esc3(rs.y, w.q.u), c = esc3(rs.x, w.q.v), d = esc3(rs.y, w.q.v);
    const tx = esc3(sub3(rs.origem, w.q.o), w.q.u), ty = esc3(sub3(rs.origem, w.q.o), w.q.v);
    const Dl = transformarDesenho(D, a, b, c, d, tx, ty);
    if (corte) {
      m.recortar(w.id, Dl);
      // dobras desdobradas que continuam esta parede: o corte também vale nelas
      const conts = lacos.map((l) => l.poligono.map((p) => ({ x: a * p.x + b * p.y + tx, y: c * p.x + d * p.y + ty })));
      for (const db of m.dobras) if (db.pai === w.id && m.planas.has(db.id)) m.cortarDobraPlana(db, Dl, conts);
    } else {
      const conts = lacos.map((l) => l.poligono.map((p) => ({ x: a * p.x + b * p.y + tx, y: c * p.x + d * p.y + ty })));
      m.somar(w.id, Dl, conts);
      usou = true;
      break; // a aba entra numa parede só
    }
    usou = true;
  }
  if (!usou) throw new Error("Faça o esboço numa face plana da chapa (de cima ou de baixo de uma parede).");
}

// ---------- desdobrar / dobrar (docs/funcional/chapa.md §11) ----------

function desdobrar(f: FeatureDesdobrar, ctx: Ctx) {
  const m = exigirChapa(ctx, "Desdobrar");
  const peca = exigirPeca(ctx, "Desdobrar");
  let fixa: string | undefined;
  if (f.faceFixa) {
    if (f.faceFixa.tipo !== "face") throw new Error("Desdobrar: a face fixa precisa ser uma face plana da chapa.");
    const a = assinaturaFace(acharFace(peca, f.faceFixa.ass));
    const w = a.geom === "plano" && a.normal ? m.paredeDaFace(a.centro, a.normal) : undefined;
    if (!w) throw new Error("Desdobrar: a face fixa precisa ser uma face plana de uma parede da chapa (não de uma dobra).");
    fixa = w.id;
  }
  let ids: string[];
  if (f.todas) ids = m.dobras.map((b) => b.id);
  else {
    if (!f.dobras.length) throw new Error("Desdobrar: toque nas faces curvas das dobras (ou marque Coletar todas as dobras).");
    ids = f.dobras.map((ref) => {
      if (ref.tipo !== "face") throw new Error("Desdobrar: escolha as faces curvas das dobras.");
      const a = assinaturaFace(acharFace(peca, ref.ass));
      const b = a.geom === "cilindro" && a.eixo && a.pontoEixo ? m.dobraDoEixo(a.pontoEixo, a.eixo) : undefined;
      if (!b) throw new Error("Desdobrar: a face escolhida não é a face curva de uma dobra.");
      return b.id;
    });
  }
  if (!ids.length) throw new Error("Desdobrar: a chapa não tem dobras.");
  m.desdobrar(ids, fixa);
}

// ---------- converter em chapa (docs/funcional/chapa.md §13) ----------

/** Contornos de uma face plana (externo primeiro) em 3D; círculos inteiros ficam exatos. */
function lacosDaFace(face: Face): { lacos: Vec3[][]; circulos: { c: Vec3; r: number }[] } {
  const ponto = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
  const perto = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-5;
  const lacos: Vec3[][] = [], circulos: { c: Vec3; r: number }[] = [];
  // outerWire/innerWires apagam a face (que fica no cache da topologia): usa cópias
  for (const fio of [face.clone().outerWire(), ...face.clone().innerWires()]) {
    const trechos = fio.edges.map((e) => {
      if (e.geomType === "LINE") return [ponto(e.startPoint), ponto(e.endPoint)];
      return Array.from({ length: 17 }, (_, i) => ponto(e.pointAt(i / 16)));
    });
    if (trechos.length === 1 && perto(trechos[0][0], trechos[0][trechos[0].length - 1])) {
      const ass = assinaturaAresta(fio.edges[0]);
      if (ass.geom === "circulo" && ass.centro && ass.raio) {
        circulos.push({ c: ass.centro, r: ass.raio });
        continue;
      }
    }
    // encadeia os trechos (cada um pode vir no sentido contrário)
    const resto = trechos.slice(1), laco = [...trechos[0]];
    while (resto.length) {
      const fim = laco[laco.length - 1];
      const i = resto.findIndex((t) => perto(t[0], fim) || perto(t[t.length - 1], fim));
      if (i < 0) break;
      const [t] = resto.splice(i, 1);
      laco.push(...(perto(t[0], fim) ? t : t.slice().reverse()).slice(1));
    }
    if (perto(laco[0], laco[laco.length - 1])) laco.pop();
    if (laco.length >= 3) lacos.push(laco);
  }
  return { lacos, circulos };
}

/**
 * Converter em chapa: a face fixa e as faces planas ligadas a ela pelas arestas de dobra viram
 * paredes (espessura para dentro do sólido, ou para fora), com dobras de raio R nas arestas
 * escolhidas (canto vivo virtual na face do sólido). Arestas entre paredes que não dobram viram
 * rasgos com folga; cantos entre abas vizinhas ficam em meia-esquadria.
 */
function converterChapa(f: FeatureConverterChapa, ctx: Ctx): ModeloChapa {
  const oque = "Converter em chapa";
  if (!(f.espessura > 0)) throw new Error("A espessura da chapa deve ser maior que zero.");
  if (!(f.raio >= 0)) throw new Error("O raio de dobra não pode ser negativo.");
  if (!(f.fatorK >= 0 && f.fatorK <= 1)) throw new Error("O fator K fica entre 0 e 1 (típico 0,3 a 0,5).");
  if (ctx.chapa) throw new Error(`${oque}: a peça já é de chapa.`);
  const peca = exigirPeca(ctx, oque);
  if (!f.faceFixa || f.faceFixa.tipo !== "face") throw new Error(`${oque}: escolha a face fixa (uma face plana do sólido).`);
  const { faces, arestas, topo } = topologia(peca);
  const indiceDe = <T extends Face | Edge>(lista: T[], x: T) => lista.findIndex((y) => y.isSame(x));
  const iFixa = indiceDe(faces, acharFace(peca, f.faceFixa.ass));
  if (iFixa < 0 || topo.faces[iFixa].geom !== "plano") throw new Error(`${oque}: a face fixa precisa ser plana.`);
  const t = f.espessura, R = f.raio;
  const plana = (i: number) => topo.faces[i].geom === "plano" && !!topo.faces[i].normal;
  const facesDaAresta = (k: number) => topo.arestasDaFace!.flatMap((l, i) => (l.includes(k) ? [i] : []));
  // arestas de dobra: cada uma entre duas faces planas
  const dobrasK = new Set<number>();
  for (const ref of f.arestas) {
    if (ref.tipo !== "aresta") throw new Error(`${oque}: as arestas de dobra precisam ser arestas retas do sólido.`);
    const k = indiceDe(arestas, acharAresta(peca, ref.ass));
    const fs = facesDaAresta(k);
    if (topo.arestas[k]?.geom !== "linha" || fs.length !== 2 || !fs.every(plana)) {
      throw new Error(`${oque}: cada aresta de dobra precisa ser reta e ficar entre duas faces planas.`);
    }
    dobrasK.add(k);
  }
  // paredes: faces ligadas à fixa pelas dobras (árvore em largura)
  const pai = new Map<number, { face: number; aresta: number }>();
  const ordem = [iFixa];
  for (let q = 0; q < ordem.length; q++) {
    for (const k of topo.arestasDaFace![ordem[q]]) {
      if (!dobrasK.has(k)) continue;
      for (const j of facesDaAresta(k)) {
        if (j === ordem[q] || ordem.includes(j)) continue;
        pai.set(j, { face: ordem[q], aresta: k });
        ordem.push(j);
      }
    }
  }
  if (pai.size < [...dobrasK].length) throw new Error(`${oque}: toda aresta de dobra precisa ligar (direta ou indiretamente) à face fixa, sem formar um anel.`);
  const N = (i: number) => topo.faces[i].normal!;
  const geo = new Map(ordem.map((i) => [i, lacosDaFace(faces[i])]));
  const centro = (i: number): Vec3 => {
    const l = geo.get(i)!.lacos[0];
    return mul3(l.reduce((a, p) => soma3(a, p), [0, 0, 0] as Vec3), 1 / l.length);
  };
  // cada dobra: ângulo, lado e recuo (canto vivo virtual na face do sólido)
  const s0: 1 | -1 = f.inverter ? 1 : -1; // −1: material para dentro (normal da face aponta para fora)
  const para = (i: number, k: number) => {
    // direção no plano da face i, perpendicular à aresta k, apontando para dentro da face
    const A = topo.arestas[k];
    const e = normalizar(sub3(A.b, A.a));
    let w = cruz(N(i), e);
    if (esc3(w, sub3(centro(i), A.a)) < 0) w = mul3(w, -1);
    return { e, w, a: A.a, b: A.b };
  };
  const infoDobra = new Map<number, { theta: number; paraMaterial: boolean; recuo: number }>();
  for (const [filha, { face: mae, aresta: k }] of pai) {
    const pm = para(mae, k), pf = para(filha, k);
    const d3 = mul3(pm.w, -1); // sai da mãe pela aresta
    const theta = Math.acos(Math.max(-1, Math.min(1, esc3(d3, pf.w))));
    if (theta < grausRad(1) || theta > grausRad(175)) throw new Error(`${oque}: o ângulo entre as faces de uma aresta de dobra precisa ficar entre 1° e 175°.`);
    const paraMaterial = esc3(pf.w, mul3(N(mae), s0)) > 0;
    infoDobra.set(k, { theta, paraMaterial, recuo: (paraMaterial ? R + t : R) * Math.tan(theta / 2) });
  }
  // contorno de cada face recortado nas suas arestas de dobra (recuo dos dois lados)
  const recorte = (i: number, P: Vec3[]) => {
    let pol = P;
    for (const k of topo.arestasDaFace![i]) {
      const inf = infoDobra.get(k);
      if (!inf) continue;
      const { w, a } = para(i, k);
      pol = recortarPoligono3(pol, (x) => esc3(sub3(x, a), w) - inf.recuo);
    }
    return pol;
  };
  const m = new ModeloChapa({ t, r: R, k: f.fatorK });
  const preencher = (w: Parede, i: number) => {
    const g = geo.get(i)!;
    const loc = (x: Vec3): P2 => ({ x: esc3(sub3(x, w.q.o), w.q.u), y: esc3(sub3(x, w.q.o), w.q.v) });
    const conts = g.lacos.map((l) => recorte(i, l).map(loc)).filter((c) => c.length >= 3);
    if (!conts.length) throw new Error(`${oque}: uma face ficou pequena demais para as dobras (raio + espessura).`);
    let D = desenhoDoPoligono(conts[0]);
    for (const c of conts.slice(1)) D = D.cut(desenhoDoPoligono(c));
    for (const c of g.circulos) {
      const p = loc(c.c);
      D = D.cut(drawCircle(c.r).translate(p.x, p.y));
      conts.push(Array.from({ length: 48 }, (_, j) => ({ x: p.x + c.r * Math.cos((j * Math.PI) / 24), y: p.y + c.r * Math.sin((j * Math.PI) / 24) })));
    }
    w.forma = D;
    w.contornos = conts;
  };
  const paredeDe = new Map<number, Parede>();
  const n0 = N(iFixa), u0 = eixoXParaNormal(n0);
  const raiz = m.raiz(`${f.id}:${iFixa}`, { o: centro(iFixa), u: u0, v: cruz(n0, u0), n: n0 }, s0, retanguloDesenho(0, 1, 0, 1), []);
  preencher(raiz, iFixa);
  paredeDe.set(iFixa, raiz);
  for (const i of ordem.slice(1)) {
    const { face: mae, aresta: k } = pai.get(i)!;
    const P = paredeDe.get(mae)!, inf = infoDobra.get(k)!;
    const loc = (x: Vec3): P2 => ({ x: esc3(sub3(x, P.q.o), P.q.u), y: esc3(sub3(x, P.q.o), P.q.v) });
    const pa = loc(topo.arestas[k].a), pb = loc(topo.arestas[k].b);
    const L = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    const e = { x: (pb.x - pa.x) / L, y: (pb.y - pa.y) / L };
    const cm = loc(centro(mae));
    let d = { x: e.y, y: -e.x };
    if ((cm.x - pa.x) * d.x + (cm.y - pa.y) * d.y > 0) d = { x: -d.x, y: -d.y };
    const filha = m.dobrar({
      pai: P, idDobra: `${f.id}:d${k}`, idFilha: `${f.id}:${i}`, e0: { x: pa.x - d.x * inf.recuo, y: pa.y - d.y * inf.recuo }, e, d,
      s0: 0, s1: L, theta: inf.theta, r: R, paraMaterial: inf.paraMaterial, forma: retanguloDesenho(0, 1, 0, 1), contornos: [],
    });
    // a filha precisa cair no plano da face do sólido (confere a conta da dobra)
    if (Math.abs(Math.abs(esc3(filha.q.n, N(i))) - 1) > 1e-6 || Math.abs(esc3(sub3(filha.q.o, topo.arestas[k].a), N(i))) > 1e-4) {
      throw new Error(`${oque}: não consegui posicionar a parede depois de uma dobra (geometria não suportada).`);
    }
    preencher(filha, i);
    paredeDe.set(i, filha);
  }
  // cantos entre abas vizinhas: meia-esquadria (paredes e dobras)
  const tratadas = new Set<string>();
  for (const k of m.cantos()) {
    if (tratarCanto(m, k, "meiaEsquadria", f.folga)) tratadas.add([k.a.filha, k.b.filha].sort().join("|"));
  }
  // rasgos: arestas entre duas paredes que não dobram → corte pelo plano bissetor, com folga
  const g = f.folga / 2;
  topo.arestas.forEach((A, k) => {
    if (dobrasK.has(k)) return;
    const fs = facesDaAresta(k).filter((i) => paredeDe.has(i));
    if (fs.length !== 2) return;
    const [wa, wb] = fs.map((i) => paredeDe.get(i)!);
    if (tratadas.has([wa.id, wb.id].sort().join("|"))) return;
    const ca = centro(fs[0]), cb = centro(fs[1]);
    let melhor: Vec3 | null = null, sep = 0;
    for (const n of [sub3(N(fs[0]), N(fs[1])), soma3(N(fs[0]), N(fs[1]))]) {
      if (Math.hypot(...n) < 1e-6) continue;
      const u = normalizar(n);
      const va = esc3(sub3(ca, A.a), u), vb = esc3(sub3(cb, A.a), u);
      if (va * vb < 0 && Math.min(Math.abs(va), Math.abs(vb)) > sep) (sep = Math.min(Math.abs(va), Math.abs(vb))), (melhor = mul3(u, Math.sign(va)));
    }
    if (!melhor) return;
    (wa.cortes ??= []).push({ p: soma3(A.a, mul3(melhor, g)), m: melhor });
    (wb.cortes ??= []).push({ p: soma3(A.a, mul3(melhor, -g)), m: mul3(melhor, -1) });
  });
  return m;
}

/** Recorta um polígono 3D (plano) no semiespaço f(x) ≥ 0. */
function recortarPoligono3(c: Vec3[], f: (x: Vec3) => number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < c.length; i++) {
    const p = c[i], q = c[(i + 1) % c.length];
    const fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) out.push(soma3(p, mul3(sub3(q, p), fp / (fp - fq))));
  }
  return out;
}

// ---------- curvas 3D ----------

function curvaRecurso(f: FeatureCurva, ctx: Ctx): Trecho[] {
  switch (f.modo) {
    case "helice": {
      if (f.base?.tipo !== "esboco") throw new Error("Escolha o esboço com o círculo de base da hélice.");
      const esb = esbocoDe(f.base.id, ctx);
      const r = referencial(esb.suporte, ctx.planos);
      const pts = mapaPontos(esb);
      const c = esb.geos.find((g) => g.tipo === "circulo") ?? esb.geos.find((g) => g.tipo === "arco");
      if (!c || (c.tipo !== "circulo" && c.tipo !== "arco")) throw new Error("O esboço da hélice precisa de um círculo (diâmetro e centro da hélice).");
      const cc = pts.get(c.c)!;
      const raio = c.tipo === "circulo" ? c.r : Math.hypot(pts.get(c.ini)!.x - cc.x, pts.get(c.ini)!.y - cc.y);
      return [{ tipo: "pontos", pts: pontosHelice(f, { c: paraMundo(r, cc.x, cc.y), r: raio, normal: r.normal, x: r.x }) }];
    }
    case "xyz":
      return curvaPorPontos(lerPontosXYZ(f.pontosTexto), f.fechada);
    case "pontosRef": {
      if (f.pontos.length < 2) throw new Error("Escolha pelo menos 2 pontos (vértices) em ordem.");
      return curvaPorPontos(f.pontos.map((p) => pontoDeRef(p, ctx)), f.fechada);
    }
    case "composta": {
      if (!f.itens.length) throw new Error("Escolha os esboços, arestas ou curvas a juntar.");
      // ligadas pelas pontas numa cadeia única (erro claro se houver vão ou ramificação)
      return encadear(trechosDe(f.itens, ctx, "A curva composta"), null).trechos;
    }
    case "projetada": {
      if (f.esboco?.tipo !== "esboco") throw new Error("Escolha o esboço a projetar.");
      const e1 = esbocoDe(f.esboco.id, ctx);
      const r1 = referencial(e1.suporte, ctx.planos);
      const arestas1 = trechosDoEsboco(e1, r1).map(arestaDe);
      if (!arestas1.length) throw new Error("O esboço a projetar não tem curvas (só construção?).");
      const L = tamanhoCena(ctx);
      if (f.projecao === "esbocoEmEsboco") {
        if (f.esboco2?.tipo !== "esboco") throw new Error("Escolha o segundo esboço.");
        const e2 = esbocoDe(f.esboco2.id, ctx);
        const r2 = referencial(e2.suporte, ctx.planos);
        return cruzarEsbocos(arestas1, r1.normal, trechosDoEsboco(e2, r2).map(arestaDe), r2.normal, L);
      }
      const peca = exigirPeca(ctx, "A curva projetada em faces");
      if (!f.faces.length) throw new Error("Escolha as faces onde projetar.");
      const faces = f.faces.map((x) => {
        if (x.tipo !== "face") throw new Error("Escolha faces da peça.");
        return acharFace(peca, x.ass);
      });
      return projetarEmFaces(arestas1, f.inverter ? mul3(r1.normal, -1) : r1.normal, faces, L, f.bidirecional);
    }
  }
}

/** Comprimento seguro para "paredes" de projeção: bem maior que a peça. */
function tamanhoCena(ctx: Ctx): number {
  try {
    const b = (ctx.peca?.boundingBox as unknown as { bounds: [Vec3, Vec3] } | undefined)?.bounds;
    if (b) return Math.max(100, 4 * Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]));
  } catch {
    /* sem peça: valor padrão */
  }
  return 2000;
}

// ---------- varredura ----------

/** Trechos de curva de uma lista de referências: esboços e/ou arestas do modelo. */
function trechosDe(refs: Referencia[], ctx: Ctx, oque: string): Trecho[] {
  const out: Trecho[] = [];
  for (const r of refs) {
    if (r.tipo === "esboco") {
      const esb = esbocoDe(r.id, ctx);
      out.push(...trechosDoEsboco(esb, referencial(esb.suporte, ctx.planos)));
    } else if (r.tipo === "aresta") {
      out.push(trechoDaAresta(acharAresta(exigirPeca(ctx, oque), r.ass)));
    } else if (r.tipo === "curva") {
      const c = ctx.curvas.get(r.id);
      if (!c) throw new Error(`${oque}: a curva precisa vir antes deste recurso (e não estar suprimida ou com erro).`);
      out.push(...c);
    } else throw new Error(`${oque}: use esboços, arestas ou curvas.`);
  }
  return out;
}

function varredura(f: FeatureVarredura, ctx: Ctx): Shape3D {
  let perfil: { D: Drawing; r: Referencial } | null = null;
  if (f.tipoPerfil === "esboco") {
    if (f.perfil?.tipo !== "esboco") throw new Error("Escolha o perfil: um esboço fechado.");
    const esb = esbocoDe(f.perfil.id, ctx);
    const r = referencial(esb.suporte, ctx.planos);
    // perfil aberto só com recurso fino (vira faixa); fechado: as regiões do esboço
    perfil = { D: f.fino?.ativo ? desenhoFino(esb, null, f.fino) : desenhoDoEsboco(esb), r };
  }
  const trajetoria = trechosDe(f.trajetoria, ctx, "A trajetória");
  if (!trajetoria.length) throw new Error("Escolha a trajetória (esboço ou arestas).");
  return varrer({
    f,
    perfil,
    trajetoria,
    guias: f.guias.map((g) => trechosDe([g], ctx, "A curva-guia")),
    afinar: (D) => desenhoFino(null, D, f.fino!),
    faces: facesDoDesenho,
  });
}

// ---------- loft ----------

function loftRecurso(f: FeatureLoft, ctx: Ctx) {
  const avisar = (mensagem: string) => (ctx.avisos ??= []).push({ id: f.id, mensagem });
  const escolhidos = f.perfis.map((ref) => {
    if (ref.tipo !== "esboco") throw new Error("Perfis do loft: escolha esboços.");
    return esbocoDe(ref.id, ctx);
  });
  const guiado = f.guias.length > 0 || f.linhaCentro.length > 0;
  const { esbocos, abertas } = guiado ? { esbocos: escolhidos, abertas: [] } : igualarFugas(escolhidos, mapaPontos);
  if (abertas.length) avisar(`Há perfis com o bordo de fuga aberto e outros com ele fechado: a fuga fechada foi aberta em ${mmTexto(FUGA_MISTA)} para o loft (${abertas.join(", ")}). Para escolher outra medida, mude a Fuga mínima do perfil no esboço.`);
  const perfis = esbocos.map((esb) => {
    const r = referencial(esb.suporte, ctx.planos), pts = mapaPontos(esb);
    const D = f.fino?.ativo ? desenhoFino(esb, null, f.fino) : desenhoDoEsboco(esb);
    const cordas = perfisDoEsboco(esb).map((g) => Math.hypot(pts.get(g.bf)!.x - pts.get(g.ba)!.x, pts.get(g.bf)!.y - pts.get(g.ba)!.y));
    return { faces: facesDoDesenho(D, r), normal: r.normal, cordas };
  });
  const vetor = (rest: FeatureLoft["restricaoInicio"]): Vec3 | null => {
    if (rest.tipo !== "vetor" || !rest.ref) return null;
    const ref = rest.ref;
    if (ref.tipo === "aresta" || ref.tipo === "eixo") return eixoDeRef(ref, ctx).dir;
    return planoDeRef(ref, ctx).normal;
  };
  let deformacao = 0;
  const solido = lofting({
    f,
    perfis,
    guias: f.guias.map((g) => trechosDe([g], ctx, "A curva-guia")),
    linhaCentro: f.linhaCentro.length ? trechosDe(f.linhaCentro, ctx, "A linha de centro") : null,
    vetorInicio: vetor(f.restricaoInicio),
    vetorFim: vetor(f.restricaoFim),
    medida: (d) => { deformacao = Math.max(deformacao, d); },
  });
  const aviso = avisoDeformacao(deformacao, f.guias.length > 0, f.linhaCentro.length > 0);
  if (aviso) avisar(aviso);
  return solido;
}

/** Desenho 2D no plano → faces (várias regiões → várias faces; furos ficam na face). */
function facesDoDesenho(D: Drawing, r: Referencial): Face[] {
  const s = noPlano(D, r) as unknown as { faces?: () => { faces: Face[] }; face(): Face };
  return typeof s.faces === "function" ? s.faces().faces : [s.face()];
}

// ---------- nervura ----------

function nervura(f: FeatureNervura, ctx: Ctx): Ferramenta[] {
  const peca = exigirPeca(ctx, "A nervura");
  const esb = esbocoDe(f.esboco, ctx);
  const r = referencial(esb.suporte, ctx.planos);
  const pl = cadeiaAberta(esb);
  if (!pl || pl.length < 2) throw new Error("A nervura precisa de um esboço aberto (linha ou arcos encadeados).");
  if (!(f.espessura > 0)) throw new Error("Espessura deve ser positiva.");
  const cx = caixa(ctx)!;
  const L = cx.diag * 2 + 10;
  const t = f.espessura;
  const [s0, comp] = f.lado === "ambos" ? [-t / 2, t] : f.lado === "primeiro" ? [0, t] : [-t, t];
  let tool: Shape3D;
  if (f.direcao === "normal") {
    // região no plano: do perfil até o material, limitada pela caixa da peça; espessura na normal
    const a = pl[0], b = pl[pl.length - 1];
    const ul = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: (b.x - a.x) / ul, y: (b.y - a.y) / ul };
    // lado do material: o lado em que um raio a partir do meio do perfil encontra a peça primeiro
    let m = { x: -u.y, y: u.x };
    const meio = pl[Math.floor(pl.length / 2)];
    const o3 = paraMundo(r, meio.x, meio.y);
    const dir3 = (v: P2): Vec3 => normalizar(soma3(mul3(r.x, v.x), mul3(r.y, v.y)));
    const hA = cortesDoRaio(peca, o3, dir3(m))[0] ?? Infinity;
    const hB = cortesDoRaio(peca, o3, dir3({ x: -m.x, y: -m.y }))[0] ?? Infinity;
    if (hB < hA) m = { x: -m.x, y: -m.y };
    if (f.inverterMaterial) m = { x: -m.x, y: -m.y };
    const poli: P2[] = [
      { x: a.x - u.x * L, y: a.y - u.y * L },
      ...pl,
      { x: b.x + u.x * L, y: b.y + u.y * L },
      { x: b.x + u.x * L + m.x * L, y: b.y + u.y * L + m.y * L },
      { x: a.x - u.x * L + m.x * L, y: a.y - u.y * L + m.y * L },
    ];
    tool = noPlano(poligonoDesenho(poli), r, s0).extrude(comp);
  } else {
    // espessura no plano; extrusão na normal do esboço até atravessar a peça
    const faixa = poligonoDesenho([...deslocarPolilinha(pl, t / 2), ...deslocarPolilinha(pl, -t / 2).reverse()]);
    tool = noPlano(faixa, r).extrude((f.inverterMaterial ? -1 : 1) * L);
  }
  tool = comumSolidos(tool, makeBox(cx.min, cx.max));
  return [{ tool, op: "adicionar" }];
}

// ---------- furo assistido ----------

function furo(f: FeatureFuro, ctx: Ctx): Ferramenta[] {
  const peca = exigirPeca(ctx, "O furo");
  const esb = esbocoDe(f.esboco, ctx);
  const r = referencial(esb.suporte, ctx.planos);
  const pts = mapaPontos(esb);
  const posicoes = esb.geos.filter((g) => g.tipo === "ponto" && !g.construcao).map((g) => g.tipo === "ponto" ? pts.get(g.p)! : null).filter((p): p is P2 => !!p);
  if (!posicoes.length) throw new Error("Posicione os furos: aba Posições → toque na face para cada furo.");
  const m = medidasFuro(f);
  const cx = caixa(ctx)!;
  // furo maior que a peça inteira é erro de digitação (e derruba o kernel)
  const maior = Math.max(m.diametro, f.tipoFuro === "rebaixado" ? m.diamRebaixo : 0, f.tipoFuro === "escareado" ? m.diamEscareado : 0);
  if (!(maior > 0)) throw new Error("O diâmetro do furo deve ser maior que zero.");
  if (maior > 2 * cx.diag) throw new Error(`Furo de Ø${Number(maior.toFixed(2)).toLocaleString("pt-BR")} mm maior que a peça inteira: confira o diâmetro.`);
  if (f.condicao.tipo === "cego" && f.condicao.profundidade > 20 * cx.diag) throw new Error("Profundidade do furo muito maior que a peça: use Passante.");
  const baixo = neg3(r.normal); // furo entra contra a normal da face
  let tool: Shape3D | null = null;
  for (const q of posicoes) {
    const o = paraMundo(r, q.x, q.y);
    let prof: number;
    let ponta = true;
    if (f.condicao.tipo === "passante") {
      prof = cx.diag + 2;
      ponta = false;
    } else if (f.condicao.tipo === "proximo") {
      const hits = cortesDoRaio(peca, soma3(o, mul3(r.normal, 1e-3)), baixo);
      prof = (hits.length % 2 === 1 ? hits[0] : hits[1] ?? hits[0] ?? 10) + 0.01;
      ponta = false;
    } else prof = f.condicao.profundidade;
    if (!(prof > 0)) throw new Error("Profundidade do furo deve ser positiva.");
    // meio perfil (x = raio, y = profundidade para dentro), revolvido no eixo do furo
    const rr = m.diametro / 2;
    const perfil: P2[] = [{ x: 0, y: -0.05 }];
    const topo = (x: number) => perfil.push({ x, y: -0.05 });
    if (f.tipoFuro === "rebaixado") {
      topo(m.diamRebaixo / 2);
      perfil.push({ x: m.diamRebaixo / 2, y: m.profRebaixo }, { x: rr, y: m.profRebaixo });
    } else if (f.tipoFuro === "escareado" || f.escareadoProximo?.ativo) {
      const de = f.tipoFuro === "escareado" ? m.diamEscareado : f.escareadoProximo!.diametro;
      const ang = f.tipoFuro === "escareado" ? m.anguloEscareado : f.escareadoProximo!.angulo;
      topo(de / 2);
      perfil.push({ x: rr, y: (de / 2 - rr) / Math.tan(((ang / 2) * Math.PI) / 180) });
    } else topo(rr);
    perfil.push({ x: rr, y: prof });
    if (ponta) perfil.push({ x: 0, y: prof + rr / Math.tan(((f.condicao.anguloPonta / 2) * Math.PI) / 180) });
    else perfil.push({ x: 0, y: prof });
    const ux = r.x;
    const n = cruz(ux, baixo);
    const plano = new Plane(o, ux, n);
    const sk = poligonoDesenho(perfil).sketchOnPlane(plano) as unknown as Sk;
    const t = sk.revolve(baixo, { origin: o, angle: 360 });
    tool = tool ? unirSolidos(tool, t) : t;
  }
  return [{ tool: tool!, op: "cortar" }];
}

// ---------- padrões e espelho ----------

function ferramentasDe(ids: string[], ctx: Ctx): Ferramenta[] {
  if (!ids.length) throw new Error("Escolha os recursos a repetir.");
  const out: Ferramenta[] = [];
  for (const id of ids) {
    const f = ctx.ferramentas.get(id);
    if (!f) throw new Error("Só extrusões, revoluções, cortes, furos, nervuras e outros padrões podem ser repetidos.");
    out.push(...f);
  }
  return out;
}

function juntar(fs: Ferramenta[]): Ferramenta[] {
  // une ferramentas da mesma operação (uma booleana só na peça)
  const out: Ferramenta[] = [];
  for (const op of ["adicionar", "cortar"] as const) {
    const ts = fs.filter((f) => f.op === op).map((f) => f.tool);
    if (ts.length) out.push({ op, tool: uniaoEmArvore(ts) });
  }
  return out;
}

/**
 * União de muitos sólidos em pares (1+2, 3+4… depois os resultados): cada booleana opera em
 * peças pequenas. Somar um a um faz o resultado crescer a cada passo (custo quadrático).
 */
function uniaoEmArvore(ts: Shape3D[]): Shape3D {
  let lista = ts;
  while (lista.length > 1) {
    const prox: Shape3D[] = [];
    for (let k = 0; k < lista.length; k += 2) prox.push(k + 1 < lista.length ? unirSolidos(lista[k], lista[k + 1]) : lista[k]);
    lista = prox;
  }
  return lista[0];
}

// ---------- regeneração ----------

/**
 * Falha fatal do WebAssembly (acesso fora da memória, divisão por zero, função nula…): depois
 * dela a memória do OpenCascade pode ficar corrompida e toda regeneração seguinte falha. Quem
 * chama precisa reiniciar o kernel (ver regenerarComRecuperacao).
 */
export class KernelQuebrado extends Error {
  constructor(public culpado: string | null, causa: string) {
    super(`Falha interna do kernel: ${causa}`);
  }
}

const FATAL = /memory access out of bounds|table index is out of bounds|null function|function signature mismatch|unreachable|remainder by zero|divide by zero|integer overflow|call stack|out of memory|Aborted/i;
export function ehFatal(e: unknown): boolean {
  const W = (globalThis as { WebAssembly?: { RuntimeError?: new () => Error } }).WebAssembly;
  return (!!W?.RuntimeError && e instanceof W.RuntimeError) || (e instanceof Error && FATAL.test(e.message));
}

/**
 * Chanfro de vértice: em cada canto escolhido, tira o tetraedro entre o vértice e os pontos a D1,
 * D2 e D3 dele ao longo das três arestas retas que chegam ali (plano de corte pelos três pontos).
 */
function chanfroDeVertice(peca: Shape3D, f: Extract<Feature, { tipo: "chanfro" }>): Shape3D {
  const vs = (f.itens ?? []).filter((r) => r.tipo === "vertice") as Extract<Referencia, { tipo: "vertice" }>[];
  if (!vs.length) throw new Error("Selecione os vértices (cantos) a chanfrar.");
  const ds = f.distanciasIguais ? [f.distancia, f.distancia, f.distancia] : [f.distancia, f.distancia2 ?? f.distancia, f.distancia3 ?? f.distancia];
  if (ds.some((d) => !(d > 0))) throw new Error("As distâncias devem ser positivas.");
  let res = peca;
  for (const v of vs) {
    const p = v.p;
    const perto = (q: number[]) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1e-5;
    const direcoes: { d: Vec3; comp: number }[] = [];
    for (const e of peca.edges) {
      if (e.geomType !== "LINE") continue;
      const a = e.startPoint.toTuple(), b = e.endPoint.toTuple();
      const outro = perto(a) ? b : perto(b) ? a : null;
      if (!outro) continue;
      const d = sub3(outro as Vec3, p), comp = Math.hypot(...d);
      if (!direcoes.some((x) => esc3(x.d, d) / (Math.hypot(...x.d) * comp) > 1 - 1e-9)) direcoes.push({ d, comp });
    }
    if (direcoes.length !== 3)
      throw new Error(`Chanfro de vértice: o canto em (${p.map((x) => x.toFixed(1)).join("; ")}) precisa ter exatamente 3 arestas retas (tem ${direcoes.length}).`);
    const pts = direcoes.map((x, i) => {
      if (ds[i] >= x.comp - 1e-6) throw new Error(`Chanfro de vértice: D${i + 1} = ${ds[i]} mm não cabe na aresta de ${x.comp.toFixed(2)} mm.`);
      return soma3(p, mul3(x.d, ds[i] / x.comp));
    });
    const [a, b, c] = pts;
    const tetra = makeSolid([makePolygon([p, a, b]), makePolygon([p, b, c]), makePolygon([p, c, a]), makePolygon([a, b, c])]);
    res = cortarSolido(res, tetra as unknown as Shape3D);
  }
  return res;
}

/**
 * Opções da reconstrução. `previaDepois`: o material removido pela prévia não é calculado junto — fica
 * guardado e sai por `calcularPreviaAdiada` (o worker manda a peça primeiro e a prévia vermelha depois).
 */
type OpcoesRegenerar = {
  planificar?: boolean; previa?: string; previaDepois?: boolean;
  /** guarda das estruturas geradas; só a peça aberta a passa (numa peça inserida ou componente, a lista dela trocaria a do `gerar`) */
  estruturas?: EstruturasGuardadas;
};

/** Peça antes e depois do recurso em edição, para o material removido calculado depois da peça. */
let previaAdiada: { antes: Shape3D | null; depois: Shape3D | null; tolerancia: number } | null = null;

/** Há material removido esperando cálculo (da última reconstrução com `previaDepois`). */
export function temPreviaAdiada(): boolean {
  return !!previaAdiada;
}

/** Material removido da última reconstrução com `previaDepois` (e esquece). */
export function calcularPreviaAdiada(): MalhaSimples | null {
  const p = previaAdiada;
  previaAdiada = null;
  return p ? materialRemovido(p.antes, p.depois, p.tolerancia) : null;
}

export function descartarPreviaAdiada() {
  previaAdiada = null;
}

export function regenerar(features: Feature[], tolerancia = 0.05, opcoes: OpcoesRegenerar = {}): ResultadoRegeneracao {
  try {
    return regenerarBruto(features, tolerancia, opcoes);
  } catch (e) {
    if (e instanceof KernelQuebrado) throw e;
    // falha fora dos recursos (malha, topologia, volume): o recurso culpado é procurado
    throw new KernelQuebrado(null, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Regenera; se o kernel quebrar, reinicia o OpenCascade, suprime o recurso culpado (marcado com
 * erro) e tenta de novo — o resto da peça continua aparecendo. Sem culpado conhecido (a falha foi
 * ao gerar a malha), testa o recurso em edição e depois os últimos da árvore.
 */
export async function regenerarComRecuperacao(
  features: Feature[], tolerancia: number, opcoes: OpcoesRegenerar, reiniciar: () => Promise<void>,
): Promise<ResultadoRegeneracao> {
  let feats = features;
  const extras: ErroFeature[] = [];
  const msg = "O kernel não aguentou este recurso (geometria degenerada) e foi reiniciado. Mude os valores ou exclua o recurso.";
  const candidatos = [opcoes.previa, ...features.filter((f) => !f.suprimida && f.tipo !== "esboco" && f.tipo !== "componente").map((f) => f.id).reverse()].filter((x): x is string => !!x);
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    try {
      const r = regenerar(feats, tolerancia, opcoes);
      r.erros.push(...extras.filter((x) => !r.erros.some((y) => y.id === x.id)));
      return r;
    } catch (e) {
      if (!(e instanceof KernelQuebrado)) throw e;
      await reiniciar();
      ultimaPeca = null;
      ultimasAeronaves = null;
      ultimaChapa = null;
      // a união derrubou o kernel: a aeronave volta com as partes separadas
      if (feats.some((f) => f.id === e.culpado && f.tipo === "aeronave")) {
        extras.push({ id: e.culpado!, mensagem: "O kernel não aguentou unir esta aeronave e foi reiniciado. As partes continuam em corpos separados. Mude um pouco as medidas ou una só ao exportar." });
        feats = feats.map((f) => (f.id === e.culpado && f.tipo === "aeronave" ? { ...f, unir: "aoExportar" } : f));
        continue;
      }
      const culpado = e.culpado ?? candidatos.find((id) => !extras.some((x) => x.id === id));
      if (!culpado) throw e;
      extras.push({ id: culpado, mensagem: msg });
      feats = feats.map((f) => (f.id === culpado ? { ...f, suprimida: true } : f));
    }
  }
  throw new Error("O kernel falhou várias vezes seguidas: recarregue a página.");
}

/**
 * Malha do sólido + corpos de malha. Os triângulos dos corpos de malha ficam depois dos grupos de
 * faces: são desenhados, mas não são faces selecionáveis.
 */
function juntarMalhas(solido: MalhaPeca | null, malhas: MalhaStl[]): MalhaPeca {
  const partes = [...(solido ? [solido] : []), ...malhas];
  const nV = partes.reduce((s, x) => s + x.vertices.length, 0), nT = partes.reduce((s, x) => s + x.triangulos.length, 0);
  const vertices = new Float32Array(nV), normais = new Float32Array(nV), triangulos = new Uint32Array(nT);
  let ov = 0, ot = 0;
  for (const x of partes) {
    vertices.set(x.vertices, ov);
    normais.set(x.normais, ov);
    for (let i = 0; i < x.triangulos.length; i++) triangulos[ot + i] = x.triangulos[i] + ov / 3;
    ov += x.vertices.length;
    ot += x.triangulos.length;
  }
  return {
    vertices, normais, triangulos,
    arestas: solido?.arestas ?? new Float32Array(),
    faces: solido?.faces ?? new Uint32Array(),
    gruposArestas: solido?.gruposArestas ?? new Uint32Array(),
  };
}

function unirSempre(id: string, ctx: Ctx, tempos: { id: string; ms: number }[]) {
  const g = ctx.aeronaves.get(id), t0 = performance.now();
  if (!g?.partes.length || !ctx.peca) return;
  try {
    const r = unirNaPeca(ctx.partes!, g, ctx.peca);
    ctx.peca = r.peca;
    (ctx.avisos ??= []).push(...r.avisos);
  } catch (e) {
    throw ehFatal(e) ? new KernelQuebrado(id, (e as Error).message) : e;
  }
  tempos.push({ id, ms: performance.now() - t0 });
}

/**
 * Estruturas geradas, no fim da reconstrução. Não usa o OpenCascade: falha aqui vira aviso no recurso Estrutura, e a peça
 * sai como se ele não existisse (nunca `KernelQuebrado`, que reiniciaria o kernel e culparia um recurso).
 */
function conferirEstruturas(guardadas: EstruturasGuardadas | undefined, ctx: Ctx, avisos: ErroFeature[]): { estruturas?: Record<string, ResultadoEstrutura>; corpos: CorpoDaEstrutura[] } {
  if (!guardadas) return { corpos: [] };
  try {
    const { estruturas, corpos } = guardadas.conferir(ctx.features, ctx.prontas);
    for (const [id, r] of Object.entries(estruturas)) for (const mensagem of avisosDaEstrutura(r)) avisos.push({ id, mensagem });
    return { estruturas: Object.keys(estruturas).length ? estruturas : undefined, corpos };
  } catch (e) {
    console.error("Estrutura da Aeronave:", e);
    for (const f of ctx.features) if (f.tipo === "estrutura" && !estaSuprimida(f, ctx.features)) avisos.push({ id: f.id, mensagem: "Não foi possível mostrar a estrutura nesta reconstrução. O resto da peça não mudou; gere a estrutura de novo." });
    return { corpos: [] };
  }
}

function regenerarBruto(features: Feature[], tolerancia: number, opcoes: OpcoesRegenerar): ResultadoRegeneracao {
  previaAdiada = null;
  // componente comprado é malha à parte, fora do kernel
  features = features.filter((f) => f.tipo !== "componente");
  const erros: ErroFeature[] = [];
  const avisos: ErroFeature[] = [];
  const tempos: { id: string; ms: number }[] = [];
  const ctx = novoCtx(features);
  ctx.previa = opcoes.previa;
  const reg = novoRegistro(features);
  const partes = (ctx.partes = new PartesDaReconstrucao(tolerancia, reg));
  const ativos = new Set<string>();
  const rastreador = new RastreadorFaces();
  let previaRemovido: MalhaSimples | null | undefined;
  const etapas = { recursos: 0, previa: 0, malha: 0, topologia: 0 };
  const tIni = performance.now();

  // `unir: "sempre"`: a união entra depois da última parte do grupo, e os recursos seguintes valem no corpo unido
  const ultimaDoGrupo = new Map<string, string>(), porGrupo = new Map<string, string>();
  for (const f of features) {
    const g = estaSuprimida(f, features) ? undefined : aeronaveDe(f, features);
    // a estrutura não é parte do sólido: a união não espera por ela
    if (g?.unir === "sempre" && f.tipo !== "estrutura") porGrupo.set(g.id, f.id);
  }
  for (const [g, f] of porGrupo) ultimaDoGrupo.set(f, g);

  for (const f of features) {
    if (estaSuprimida(f, features)) continue;
    ativos.add(f.id);
    const semGrupo = avisoSemAeronave(f, features);
    if (semGrupo) avisos.push({ id: f.id, mensagem: semGrupo });
    const t0 = performance.now();
    try {
      const antes = ctx.peca;
      const nAntes = antes && mesclaNaPeca(f) ? listarSolidos(antes).length : 0;
      reg.marcar(antes);
      ctx.transporte = undefined;
      regenerarFeature(f, ctx);
      if (ctx.transporte) rastreador.transportar(ctx.transporte);
      ctx.transporte = undefined;
      rastreador.registrar(f.id, antes, ctx.peca);
      // "mesclar" que deixou corpo novo separado: avisa com a folga medida (não é erro)
      if (nAntes && ctx.peca && ctx.peca !== antes && listarSolidos(ctx.peca).length > nAntes) {
        avisos.push({ id: f.id, mensagem: avisoCorpoSeparado(ctx.peca, nAntes) });
      }
      // parte da Aeronave só soma material: não há o que mostrar em vermelho (a booleana levaria segundos)
      if (opcoes.previa === f.id && partes.entregou(chaveDaParte(f.id))) previaRemovido = null;
      else if (opcoes.previa === f.id && opcoes.previaDepois) previaAdiada = { antes, depois: ctx.peca, tolerancia };
      else if (opcoes.previa === f.id) {
        const tp = performance.now();
        previaRemovido = materialRemovido(antes, ctx.peca, tolerancia);
        etapas.previa = performance.now() - tp;
      }
    } catch (e) {
      // memória do kernel possivelmente corrompida: não dá para continuar nesta instância
      if (ehFatal(e)) throw new KernelQuebrado(f.id, (e as Error).message);
      // A feature com falha é ignorada e a regeneração continua com a peça anterior,
      // como um CAD faz ao marcar a feature em vermelho na árvore.
      erros.push({ id: f.id, mensagem: traduzirErro(e, f.tipo) });
    }
    tempos.push({ id: f.id, ms: performance.now() - t0 });
    const grupo = ultimaDoGrupo.get(f.id);
    if (grupo) unirSempre(grupo, ctx, tempos);
  }

  partes.terminar(new Set(features.map((f) => f.id)), ativos, new Set(ctx.aeronaves.keys()));
  etapas.recursos = performance.now() - tIni - etapas.previa;
  if (ctx.avisos) avisos.push(...ctx.avisos);
  const { estruturas, corpos: daEstrutura } = conferirEstruturas(opcoes.estruturas, ctx, avisos);
  reg.marcar(ctx.peca);
  const atualizacoes = atualizacoesDoDocumento(features, reg);
  const externasNoKernel = !!solverKernel;
  ultimaChapa = ctx.chapa;
  // chapa desdobrada no fim da árvore: linhas de dobra sobre as dobras planas
  if (!opcoes.planificar && ctx.chapa?.planas.size) ctx.refsSaida.push({ id: "__dobras", tipo: "curva", linhas: ctx.chapa.linhasDasPlanas() });
  // vista planificada: troca a peça pelo planificado e mostra as linhas de dobra
  let planificada = false;
  if (opcoes.planificar && ctx.chapa) {
    try {
      const { solido, linhas3D } = ctx.chapa.solidoPlanificado();
      ctx.peca = solido;
      ctx.refsSaida.push({ id: "__dobras", tipo: "curva", linhas: linhas3D });
      planificada = true;
    } catch (e) {
      erros.push({ id: "__planificado", mensagem: `Planificado: ${traduzirErro(e)}` });
    }
  }
  if (planificada) previaAdiada = null; // vista planificada não mostra o material removido

  // referências para a interface desenhar
  const tam = (caixa(ctx)?.diag ?? 100) * 0.6;
  for (const ri of ctx.refsSaida) {
    if (ri.tipo === "plano") ri.tamanho = Math.max(30, tam);
    else if (ri.tipo === "eixo") ri.comprimento = Math.max(40, tam * 1.4);
    else if (ri.tipo === "sistema") ri.tamanho = Math.max(15, tam * 0.35);
  }

  const peca = ctx.peca;
  ultimaPeca = peca;
  ultimasAeronaves = planificada || !ctx.aeronaves.size ? null : { partes, grupos: [...ctx.aeronaves.values()].filter((g) => g.partes.length) };
  ultimasMalhas = ctx.malhas; // sem a estrutura: ela tem massa própria
  const malhas = planificada ? ctx.malhas : [...ctx.malhas, ...daEstrutura];
  if (!peca) {
    // só corpos de malha: exibidos sem faces/arestas selecionáveis
    const malha = malhas.length ? juntarMalhas(null, malhas) : null;
    const volume = ctx.malhas.length && ctx.malhas.every((m) => m.volume !== null) ? ctx.malhas.reduce((s, m) => s + m.volume!, 0) : null;
    return { malha, erros, avisos, volume, topologia: null, referencias: ctx.refsSaida, tempos, facesPorRecurso: {}, suportes: ctx.suportes, corpos: corposDaMalha(malhas, 0), regioes: ctx.regioes, estruturas, asas: ctx.asas, carenagens: ctx.carenagens, superficies: ctx.superficies, atualizacoes, externasNoKernel };
  }

  const tMalha = performance.now();
  const montada = planificada ? null : partes.montar(peca);
  const malhaSolido = montada?.malha ?? malhaDe(peca, tolerancia);
  let medida: ReturnType<typeof volumeCentro> | null = null;
  try {
    medida = montada?.total ?? volumeCentro(peca);
  } catch {
    medida = null;
  }
  const volume = medida?.volume ?? null;
  const tTopo = performance.now();
  etapas.malha = tTopo - tMalha;
  const facesPorRecurso = planificada ? {} : rastreador.atribuir(peca);
  const topo = topologia(peca).topo;
  if (!planificada) reg.nomearTopologia(topo);
  const corposInfo = [...corposSolidos(peca, facesPorRecurso, features, medida, montada?.medidas), ...corposDaMalha(malhas, malhaSolido.triangulos.length)];
  etapas.topologia = performance.now() - tTopo;
  return {
    malha: malhas.length ? juntarMalhas(malhaSolido, malhas) : malhaSolido,
    erros,
    avisos,
    volume,
    topologia: topo,
    coresFaces: ctx.coresArquivo.length ? Array.from(casarFaces(topo.faces, ctx.coresArquivo)) : undefined,
    referencias: ctx.refsSaida,
    tempos,
    corpos: corposInfo,
    facesPorRecurso,
    previaRemovido: planificada ? null : previaRemovido,
    etapas,
    suportes: ctx.suportes,
    regioes: ctx.regioes,
    asas: ctx.asas,
    carenagens: ctx.carenagens,
    superficies: ctx.superficies,
    estruturas,
    atualizacoes,
    externasNoKernel,
    partes: partes.usadas ? partes.contagem : undefined,
  };
}

/**
 * O que a reconstrução mudou nas referências guardadas: esboços resolvidos de novo (inteiros) e cada
 * assinatura que ganhou nome ou geometria nova (pelo caminho dentro do recurso).
 */
function atualizacoesDoDocumento(features: Feature[], reg: RegistroNomes): AtualizacaoRef[] {
  const out: AtualizacaoRef[] = [];
  for (const [id, { esb, antes }] of reg.esbocos) {
    out.push({ id, caminho: [], valor: { pontos: esb.pontos, geos: esb.geos, restricoes: esb.restricoes }, antes });
  }
  if (!reg.alteradas.size) return out;
  const andar = (id: string, o: unknown, caminho: string[]) => {
    if (!o || typeof o !== "object" || ArrayBuffer.isView(o) || o instanceof ArrayBuffer) return;
    const antes = reg.alteradas.get(o);
    if (antes !== undefined) {
      out.push({ id, caminho, valor: o, antes });
      return;
    }
    for (const k of Object.keys(o)) andar(id, (o as Record<string, unknown>)[k], [...caminho, k]);
  };
  for (const f of features) if (!reg.esbocos.has(f.id)) andar(f.id, f, []);
  return out;
}

/** Corpos sólidos da peça final, com as faces e o recurso mais recente que mexeu em cada um. */
function corposSolidos(peca: Shape3D, facesPorRecurso: Record<string, number[]>, features: Feature[], medida: ReturnType<typeof volumeCentro> | null, medidas?: ReturnType<typeof volumeCentro>[]): InfoCorpo[] {
  const solidos = listarSolidos(peca);
  if (!solidos.length) return [];
  const todas = topologia(peca).faces as Face[];
  const ordem = new Map(features.map((f, i) => [f.id, i]));
  const dono = new Map<number, string>();
  for (const [id, fs] of Object.entries(facesPorRecurso)) for (const i of fs) {
    const atual = dono.get(i);
    if (!atual || (ordem.get(id) ?? -1) > (ordem.get(atual) ?? -1)) dono.set(i, id);
  }
  return solidos.map((s, i) => {
    const faces = solidos.length === 1 ? todas.map((_, i) => i) : indicesDasFaces(todas, listarTopo(s, "face"));
    let recurso: string | undefined;
    for (const i of faces) {
      const d = dono.get(i);
      if (d && (!recurso || (ordem.get(d) ?? -1) > (ordem.get(recurso) ?? -1))) recurso = d;
    }
    // um corpo só = a peça: não mede de novo
    return { recurso, faces, ...(medidas?.[i] ?? (solidos.length === 1 && medida ? medida : volumeCentro(s))) };
  });
}

/** Corpos de malha (STL), com o trecho de triângulos de cada um na malha exibida. */
function corposDaMalha(malhas: MalhaCorpo[], inicio: number): InfoCorpo[] {
  let ini = inicio;
  return malhas.map((m) => {
    const qtd = m.triangulos.length;
    const c: Vec3 = [(m.min[0] + m.max[0]) / 2, (m.min[1] + m.max[1]) / 2, (m.min[2] + m.max[2]) / 2];
    const info: InfoCorpo = { recurso: m.idCorpo, faces: [], volume: m.volume ?? 0, centro: c, malha: { id: m.idCorpo ?? "", copia: m.copia ?? 0, ini, qtd } };
    ini += qtd;
    return info;
  });
}

/** Material que um recurso tirou da peça (antes − depois), em malha; null se não tirou nada. */
function materialRemovido(antes: Shape3D | null, depois: Shape3D | null, tolerancia: number): MalhaSimples | null {
  if (!antes || !depois || antes === depois) return null;
  try {
    const r = cortarSolido(antes, depois);
    let v = 0;
    try {
      v = measureVolume(r);
    } catch {
      v = 0;
    }
    if (!(v > 1e-6)) return null;
    const m = r.mesh({ tolerance: tolerancia * 2, angularTolerance: 20 });
    const a = r.meshEdges({ tolerance: tolerancia * 2, angularTolerance: 20 });
    if (!m.triangles.length) return null;
    return { vertices: Float32Array.from(m.vertices), normais: Float32Array.from(m.normals), triangulos: Uint32Array.from(m.triangles), arestas: Float32Array.from(a.lines) };
  } catch (e) {
    if (ehFatal(e)) throw e;
    return null; // a prévia nunca impede a regeneração
  }
}

let ultimaChapa: ModeloChapa | null = null;

/** Limite de cópias do padrão linear (n1 × n2): acima disso a regeneração trava o aparelho. */
const MAX_COPIAS = 500;

/** DXF do planificado da última regeneração e o resumo para a lista de corte. */
export function exportarDxf(nome: string): { dxf: string; resumo: ResumoPlanificado } {
  if (!ultimaChapa) throw new Error("A peça não tem chapa metálica (comece por uma Flange base).");
  const { desenho, dobras } = ultimaChapa.planificado();
  return dxfDoPlanificado(desenho, dobras, nome, ultimaChapa.p, ultimaChapa.dobras.length);
}

/**
 * Esboço feito numa face plana acompanha a face: reencontra, na peça até este ponto da árvore,
 * a face plana mais parecida com a guardada (mesma normal; mais perto e de área parecida) e
 * leva o plano do esboço até ela. As coordenadas no plano ficam (origem = projeção da origem do
 * modelo), como nos CADs profissionais: o que estava cotado à peça continua no lugar certo.
 */
function acompanharFace(f: FeatureEsboco, ctx: Ctx) {
  const s = f.suporte;
  // face de outro componente (edição em contexto): o plano guardado vale, não segue a própria peça
  if (s.tipo !== "face" || s.ctx || !s.face?.normal || !ctx.peca) return;
  const ass = s.face;
  let melhor: (typeof faces)[number] | null = null, nota = Infinity;
  const faces = topologia(ctx.peca).topo.faces;
  const reg = registroAtual();
  // nome persistente: a face gerada pela mesma entidade da história, mesmo que tenha andado muito
  if (ass.nome && reg?.conhece(ctx.peca) && reg.temNome(ass.nome)) {
    const i = indiceDaFace(ctx.peca, { ...ass });
    if (i >= 0 && faces[i].geom === "plano" && faces[i].normal) melhor = faces[i];
  }
  if (!melhor) for (const fc of faces) {
    if (fc.geom !== "plano" || !fc.normal) continue;
    if (fc.normal[0] * ass.normal![0] + fc.normal[1] * ass.normal![1] + fc.normal[2] * ass.normal![2] < 0.9999) continue;
    const d = Math.hypot(fc.centro[0] - ass.centro[0], fc.centro[1] - ass.centro[1], fc.centro[2] - ass.centro[2]);
    const n = d + Math.abs(fc.area - ass.area) / Math.max(1, Math.sqrt(ass.area));
    if (n < nota) { nota = n; melhor = fc; }
  }
  if (!melhor) return; // a face sumiu: o esboço fica onde estava
  const nrm = melhor.normal!;
  const dist = melhor.centro[0] * nrm[0] + melhor.centro[1] * nrm[1] + melhor.centro[2] * nrm[2];
  const origem: Vec3 = [nrm[0] * dist, nrm[1] * dist, nrm[2] * dist];
  const mudou = Math.hypot(origem[0] - s.origem[0], origem[1] - s.origem[1], origem[2] - s.origem[2]) > 1e-7;
  // a face do suporte guarda o nome persistente (o esboço antigo ganha o nome na 1ª reconstrução)
  const nome = ass.nome ?? (reg?.conhece(ctx.peca) ? reg.nomeDaFace(melhor) : undefined);
  f.suporte = { ...s, origem, face: nome ? { ...melhor, nome } : { ...melhor } };
  if (mudou || nome !== ass.nome) ctx.suportes[f.id] = f.suporte;
}

/**
 * Resolve o esboço levando as referências do modelo (presas por "fixo") da posição antiga até a nova
 * em passos de ~2 mm: cota de distância não tem sinal e um salto grande "espelharia" o perfil para o
 * outro lado da aresta (mesma armadilha do `aplicarValorGradual` das cotas).
 */
function resolverAosPoucos(
  f: FeatureEsboco, solver: Pick<SolverEsboco, "resolver">, velhos: Map<string, { x: number; y: number }>, raiosVelhos: Map<string, number>,
) {
  const externas = f.geos.filter((g) => g.externa);
  const ids = new Set(externas.flatMap((g) => [g.id, ...("c" in g ? [g.c] : []), ...("p1" in g ? [g.p1, g.p2] : []), ...("p" in g ? [g.p] : []), ...("ini" in g ? [g.ini, g.fim] : [])]));
  type Fixo = Extract<FeatureEsboco["restricoes"][number], { tipo: "fixo" }>;
  const passos = f.restricoes.filter((x): x is Fixo => x.tipo === "fixo" && ids.has(x.a)).map((x) => {
    const g = externas.find((e) => e.id === x.a);
    const de = velhos.get(g && "c" in g ? g.c : x.a);
    return { x, alvo: { x: x.x, y: x.y, r: x.r }, de: de ?? { x: x.x, y: x.y }, r0: g ? raiosVelhos.get(g.id) ?? x.r : x.r };
  });
  let maior = 0;
  for (const p of passos) maior = Math.max(maior, Math.hypot(p.alvo.x - p.de.x, p.alvo.y - p.de.y), Math.abs((p.alvo.r ?? 0) - (p.r0 ?? 0)));
  // esboço grande (silhueta, texto convertido): menos passos, cada um custa mais
  const n = Math.min(f.pontos.length > 500 ? 5 : 40, Math.max(1, Math.ceil(maior / 2)));
  if (n === 1) return solver.resolver(f);
  // o solver parte do esboço como estava (referência na posição antiga): saindo da posição nova,
  // ele acharia a solução "espelhada"
  for (const p of f.pontos) {
    const v = ids.has(p.id) ? velhos.get(p.id) : undefined;
    if (v) { p.x = v.x; p.y = v.y; }
  }
  for (const g of externas) if ("r" in g && raiosVelhos.has(g.id)) (g as { r: number }).r = raiosVelhos.get(g.id)!;
  let res = { ok: true } as ReturnType<typeof solver.resolver>;
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    for (const p of passos) {
      p.x.x = p.de.x + (p.alvo.x - p.de.x) * t;
      p.x.y = p.de.y + (p.alvo.y - p.de.y) * t;
      if (p.alvo.r !== undefined && p.r0 !== undefined) p.x.r = p.r0 + (p.alvo.r - p.r0) * t;
    }
    res = solver.resolver(f);
  }
  return res;
}

/**
 * Referências do modelo do esboço (arestas/vértices da peça usados em relações e cotas): passam para
 * a peça como ela está NESTE ponto da árvore (pelo nome persistente) e o esboço é resolvido de novo,
 * antes dos recursos que o usam — o rasgo cotado a partir da borda acompanha a borda.
 */
function acompanharExternas(f: FeatureEsboco, ctx: Ctx) {
  const peca = ctx.peca;
  const reg = registroAtual();
  if (!solverKernel || !peca || !reg) return;
  if (!f.geos.some((g) => g.externa && !("ctx" in g.externa && g.externa.ctx))) return;
  const r = referencial(f.suporte, ctx.planos);
  const antes = JSON.stringify({ pontos: f.pontos, geos: f.geos, restricoes: f.restricoes });
  const topo = topologia(peca).topo;
  const perdidas: string[] = [];
  const achar = (ref: Referencia): Referencia | null => {
    if (ref.tipo === "aresta") {
      const i = indiceDaAresta(peca, ref.ass);
      if (i < 0) perdidas.push(reg.descrever(ref.ass, "aresta"));
      return i < 0 ? null : ref; // a assinatura guardada já foi atualizada (nome e geometria)
    }
    const v = acharNaTopologia(ref, topo);
    if (!v) perdidas.push("um vértice da peça");
    return v;
  };
  const velhos = new Map(f.pontos.map((p) => [p.id, { x: p.x, y: p.y }]));
  const raiosVelhos = new Map(f.geos.map((g) => [g.id, "r" in g ? g.r : 0]));
  const { mudaram } = atualizarExternas(f, topo, r, undefined, achar);
  if (mudaram) {
    const res = resolverAosPoucos(f, solverKernel, velhos, raiosVelhos);
    reg.esbocos.set(f.id, { esb: f, antes });
    if (!res.ok) (ctx.avisos ??= []).push({ id: f.id, mensagem: "A peça mudou e o esboço não fecha mais com as referências do modelo: abra o esboço e confira as relações." });
  } else if (JSON.stringify({ pontos: f.pontos, geos: f.geos, restricoes: f.restricoes }) !== antes) {
    reg.esbocos.set(f.id, { esb: f, antes });
  }
  if (perdidas.length) {
    (ctx.avisos ??= []).push({ id: f.id, mensagem: `Referência do modelo não encontrada (${[...new Set(perdidas)].join("; ")}): ficou onde estava. Abra o esboço e refaça a relação.` });
  }
}

/** Malhas (STL grande) já lidas: a leitura é só uma vez por arquivo. */
const malhasLidas = new Map<string, MalhaStl>();
function malhaImportada(f: FeatureImportado): MalhaStl {
  const chave = assinaturaDados(f.id, f.dados);
  let m = malhasLidas.get(chave);
  if (!m) {
    m = malhaDoStl(bytesDoImportado(f));
    malhasLidas.clear(); // uma de cada vez na memória (são grandes)
    malhasLidas.set(chave, m);
  }
  return m;
}

const ROTULO_DIRETA = { moverFace: "Mover face", excluirFace: "Excluir face", substituirFace: "Substituir face" } as const;

/** Sólidos importados já lidos (o arquivo é lido uma vez; cada regeneração usa uma cópia). */
const importados = new Map<string, Shape3D>();
/** cores das faces de cada STEP lido (mesma chave de `importados`) */
const coresImportados = new Map<string, CorDeFace[]>();

/**
 * Bytes dos arquivos importados, pela assinatura: a interface manda o conteúdo uma vez e, nas
 * reconstruções seguintes, só a assinatura (arquivos de dezenas de MB). No máximo 4 guardados.
 */
const bytesRecebidos = new Map<string, Uint8Array>();
export class FaltamDados extends Error {
  constructor() {
    super("__REENVIAR_DADOS__");
  }
}
function bytesDoImportado(f: FeatureImportado): Uint8Array {
  const sig = assinaturaDados(f.id, f.dados);
  let b = bytesRecebidos.get(sig);
  if (!b) {
    if (f.dados.startsWith(PREFIXO_ENVIADO)) throw new FaltamDados();
    b = deBase64(f.dados);
    bytesRecebidos.set(sig, b);
    while (bytesRecebidos.size > 4) bytesRecebidos.delete(bytesRecebidos.keys().next().value!);
  }
  return b;
}

/** Os conteúdos que a interface mandou só pela assinatura estão todos aqui? */
export function temDadosDe(features: Feature[]): boolean {
  return features.every((f) => f.tipo !== "importado" || !f.dados.startsWith(PREFIXO_ENVIADO) || bytesRecebidos.has(assinaturaDados(f.id, f.dados)) || importados.has(`${f.formato}:${assinaturaDados(f.id, f.dados)}`) || malhasLidas.has(assinaturaDados(f.id, f.dados)));
}

/** Kernel recarregado (pane do OpenCascade): os sólidos guardados eram do OpenCascade antigo. */
export function esquecerSolidosImportados() {
  importados.clear();
}

/** STL cujo sólido saiu inválido (chave de `importados`): aviso no recurso. */
const importadosInvalidos = new Set<string>();

/** Lê o STEP/STL guardado no recurso (OpenCascade: STEPControl_Reader / StlAPI_Reader). */
function corpoImportado(f: FeatureImportado): Shape3D {
  const chave = `${f.formato}:${assinaturaDados(f.id, f.dados)}`;
  let s = importados.get(chave);
  if (!s) {
    const oc = getOC() as never as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const nome = `/importado-${f.id}.${f.formato}`;
    oc.FS.writeFile(nome, bytesDoImportado(f));
    try {
      if (f.formato === "step") {
        const leitor = new oc.STEPControl_Reader();
        const ok = leitor.ReadFile(nome);
        if (ok !== oc.IFSelect_ReturnStatus?.IFSelect_RetDone && ok !== 1) { leitor.delete(); throw new Error(`Não foi possível ler o STEP "${f.arquivo}" (arquivo corrompido ou de outro tipo).`); }
        leitor.TransferRoots();
        const forma = cast(leitor.OneShape()) as unknown as Shape3D;
        leitor.delete();
        s = forma;
        try {
          coresImportados.set(chave, coresDoStep(bytesDoImportado(f), forma));
        } catch {
          coresImportados.set(chave, []); // cores são extra: sem elas a peça abre cinza
        }
      } else {
        // o STL é só uma malha de triângulos soltos: costura em cascas fechadas, um sólido por
        // casca, e une os triângulos coplanares em faces (fica editável como uma peça comum)
        const leitor = new oc.StlAPI_Reader();
        const tris = new oc.TopoDS_Shell();
        const lido = leitor.Read(tris, nome);
        leitor.delete();
        if (!lido) { tris.delete(); throw new Error(`Não foi possível ler o STL "${f.arquivo}".`); }
        const costura = new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false);
        costura.Add(tris);
        costura.Perform(new oc.Message_ProgressRange());
        const costurado = costura.SewedShape();
        const corpos: Shape3D[] = [];
        const exp = new oc.TopExp_Explorer(costurado, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
        const fix = new oc.ShapeFix_Solid();
        for (; exp.More(); exp.Next()) {
          const unir = new oc.ShapeUpgrade_UnifySameDomain(fix.SolidFromShell(oc.TopoDS.Shell(exp.Current())), true, true, false);
          unir.Build();
          corpos.push(cast(unir.Shape()) as unknown as Shape3D);
          unir.delete();
        }
        for (const x of [exp, fix, costura, tris]) x.delete();
        if (!corpos.length) throw new Error(`O STL "${f.arquivo}" não forma uma superfície fechada (malha aberta).`);
        s = corpos.length === 1 ? corpos[0] : (makeCompound(corpos) as unknown as Shape3D);
        // sólido inválido (malha com furos/dobras, típico de STL simplificado): as booleanas perdem material sem erro
        const an = new oc.BRepCheck_Analyzer(s.wrapped, true, false);
        if (!(an.IsValid_1 ? an.IsValid_1() : an.IsValid())) importadosInvalidos.add(chave);
        an.delete();
      }
    } finally {
      try { oc.FS.unlink(nome); } catch { /* já apagado */ }
    }
    if (!s || !listarTopo(s, "face").length) throw new Error(`O arquivo "${f.arquivo}" não tem sólido para importar.`);
    importados.set(chave, s);
  }
  return s.clone() as Shape3D;
}

/** Ponto de referência (features.md §15). */
function pontoRecurso(f: FeaturePontoRef, ctx: Ctx): Vec3 {
  switch (f.modo) {
    case "coordenadas":
      return [f.x, f.y, f.z];
    case "centroArco": {
      if (f.ref1?.tipo !== "aresta") throw new Error("Ponto: escolha uma aresta circular.");
      const a = f.ref1.ctx ? f.ref1.ass : assinaturaAresta(acharAresta(exigirPeca(ctx), f.ref1.ass));
      if (!a.centro) throw new Error("Ponto: a aresta escolhida não é um arco/círculo.");
      return a.centro;
    }
    case "centroFace": {
      if (f.ref1?.tipo !== "face") throw new Error("Ponto: escolha uma face.");
      return (f.ref1.ctx ? f.ref1.ass : assinaturaFace(acharFace(exigirPeca(ctx), f.ref1.ass))).centro;
    }
    case "projecao": {
      const p = pontoDeRef(f.ref1, ctx);
      const pl = planoDeRef(f.ref2, ctx);
      return projetarNoPlano(p, pl.origem, pl.normal);
    }
    case "intersecao": {
      const a = eixoDeRef(f.ref1, ctx);
      const r2 = f.ref2;
      if (r2?.tipo === "plano" || (r2?.tipo === "face" && r2.ass.geom === "plano")) {
        const pl = planoDeRef(r2, ctx);
        return retaComPlano(a.origem, a.dir, pl.origem, pl.normal);
      }
      const b = eixoDeRef(r2, ctx);
      return retaComReta(a.origem, a.dir, b.origem, b.dir);
    }
    case "aoLongo": {
      if (f.ref1?.tipo !== "aresta" || f.ref1.ctx) throw new Error("Ponto: escolha uma aresta da peça.");
      const e = acharAresta(exigirPeca(ctx), f.ref1.ass);
      const L = assinaturaAresta(e).comprimento || 1;
      const t = f.porcentagem ? f.distancia / 100 : f.distancia / L;
      if (!(t >= 0 && t <= 1)) throw new Error(`Ponto: a posição passa do comprimento da aresta (${L.toFixed(2)} mm).`);
      const v = e.pointAt(t);
      return [v.x, v.y, v.z];
    }
  }
}

/** Aplica uma transformação aos vértices (e outra às normais) de um corpo de malha. */
function transformarMalha(m: MalhaStl, ponto: (p: Vec3) => Vec3, direcao: (n: Vec3) => Vec3): MalhaStl {
  const vertices = new Float32Array(m.vertices.length), normais = new Float32Array(m.normais.length);
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) {
    const p = ponto([m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]]);
    const n = direcao([m.normais[i], m.normais[i + 1], m.normais[i + 2]]);
    for (let k = 0; k < 3; k++) {
      vertices[i + k] = p[k];
      normais[i + k] = n[k];
      if (p[k] < min[k]) min[k] = p[k];
      if (p[k] > max[k]) max[k] = p[k];
    }
  }
  // escala muda volume e área (a escala é uniforme: fator³ e fator²)
  const f0 = m.vertices.length >= 3 ? Math.hypot(...sub3(ponto([m.vertices[0], m.vertices[1], m.vertices[2]]), ponto([m.vertices[0] + 1, m.vertices[1], m.vertices[2]]))) : 1;
  return { ...m, vertices, normais, min, max, volume: m.volume === null ? null : m.volume * f0 ** 3, area: m.area * f0 ** 2 };
}

/** Rotação em torno de X, depois Y, depois Z (graus), aplicada a um vetor. */
function girarXYZ(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  const r = (a: number) => (a * Math.PI) / 180;
  let [x, y, z] = v;
  if (rx) { const c = Math.cos(r(rx)), s = Math.sin(r(rx)); [y, z] = [y * c - z * s, y * s + z * c]; }
  if (ry) { const c = Math.cos(r(ry)), s = Math.sin(r(ry)); [x, z] = [x * c + z * s, -x * s + z * c]; }
  if (rz) { const c = Math.cos(r(rz)), s = Math.sin(r(rz)); [x, y] = [x * c - y * s, x * s + y * c]; }
  return [x, y, z];
}

/** Mover/Copiar corpo: sólidos e corpos de malha juntos (features.md §13). */
function moverCorpo(f: FeatureMoverCorpo, ctx: Ctx) {
  if (ctx.chapa) throw new Error("Mover/Copiar corpo depois da chapa metálica não é suportado (as dobras são refeitas pela chapa).");
  if (!ctx.peca && !ctx.malhas.length) throw new Error("Mover/Copiar corpo: não há corpo antes dele na árvore.");
  const n = f.copiar ? Math.max(1, Math.min(50, Math.round(f.copias))) : 1;
  const c: Vec3 = f.centro === "centroide" && ctx.peca ? centroDeMassa(ctx.peca) : [0, 0, 0];
  const d: Vec3 = [f.dx, f.dy, f.dz];
  // transformação de ordem k (k-ésima repetição do movimento)
  const ponto = (k: number) => (p: Vec3): Vec3 => {
    let q = p;
    for (let i = 0; i < k; i++) q = soma3(soma3(c, girarXYZ(sub3(q, c), f.rx, f.ry, f.rz)), d);
    return q;
  };
  const direcao = (k: number) => (v: Vec3): Vec3 => {
    let w = v;
    for (let i = 0; i < k; i++) w = girarXYZ(w, f.rx, f.ry, f.rz);
    return w;
  };
  const solido = (s: Shape3D, k: number): Shape3D => {
    let t = s.clone() as Shape3D;
    for (let i = 0; i < k; i++) {
      if (f.rx) t = t.rotate(f.rx, c, [1, 0, 0]) as Shape3D;
      if (f.ry) t = t.rotate(f.ry, c, [0, 1, 0]) as Shape3D;
      if (f.rz) t = t.rotate(f.rz, c, [0, 0, 1]) as Shape3D;
      if (f.dx || f.dy || f.dz) t = t.translate(d) as Shape3D;
    }
    return t;
  };
  // corpos escolhidos (vazio = a peça inteira)
  const sel = f.corpos?.length ? corposEscolhidos(f.corpos, ctx) : null;
  const solidos = ctx.peca ? listarSolidos(ctx.peca) : [];
  const movS = sel ? sel.solidos.map((i) => solidos[i]) : solidos;
  const fixosS = sel ? solidos.filter((_, i) => !sel.solidos.includes(i)) : [];
  const movM = sel ? sel.malhas.map((i) => ctx.malhas[i]) : ctx.malhas;
  const fixosM = sel ? ctx.malhas.filter((_, i) => !sel.malhas.includes(i)) : [];
  const corpo = (k: number) => (movS.length ? (movS.length === 1 ? solido(movS[0], k) : solido(makeCompound(movS as never) as unknown as Shape3D, k)) : null);
  const malhaK = (k: number) => movM.map((m) => ({ ...transformarMalha(m, ponto(k), direcao(k)), idCorpo: m.idCorpo, copia: f.copiar ? (m.copia ?? 0) * 100 + k : m.copia }));
  ctx.transporte = Array.from({ length: f.copiar ? n : 1 }, (_, i) => (s: Shape3D) => solido(s, i + 1));
  if (!f.copiar) {
    const movido = corpo(1);
    const todos = [...fixosS, ...(movido ? listarSolidos(movido) : [])];
    ctx.peca = todos.length ? (todos.length === 1 ? todos[0] : (makeCompound(todos as never) as unknown as Shape3D)) : null;
    ctx.malhas = [...fixosM, ...malhaK(1)];
    return;
  }
  for (let k = 1; k <= n; k++) {
    const c2 = corpo(k);
    if (c2) ctx.peca = unirSolidos(ctx.peca as Shape3D, c2);
    ctx.malhas = [...ctx.malhas, ...malhaK(k)];
  }
}

/**
 * Corpos escolhidos (Referencia "corpo"): sólido de centro e volume mais parecidos; corpo de malha
 * pelo recurso importado e cópia. Índices em `listarSolidos(ctx.peca)` e em `ctx.malhas`.
 */
function corposEscolhidos(refs: Referencia[], ctx: Ctx): { solidos: number[]; malhas: number[] } {
  const solidos = ctx.peca ? listarSolidos(ctx.peca) : [];
  const props = solidos.map((s) => {
    const p = volumeCentro(s);
    return { v: p.volume, c: p.centro };
  });
  const out = { solidos: [] as number[], malhas: [] as number[] };
  for (const r of refs) {
    if (r.tipo !== "corpo") throw new Error("Escolha corpos (pasta Corpos sólidos da árvore, ou toque na peça).");
    if (r.malha) {
      const i = ctx.malhas.findIndex((m) => m.idCorpo === r.malha && (m.copia ?? 0) === (r.copia ?? 0));
      // a malha virou sólido (Converter em sólido): segue para o sólido mais parecido
      if (i < 0 && !solidos.length) throw new ErroReferencia("Corpo de malha não encontrado.");
      if (i >= 0) {
        if (!out.malhas.includes(i)) out.malhas.push(i);
        continue;
      }
    }
    let melhor = -1, nota = Infinity;
    props.forEach((p, i) => {
      const n = Math.hypot(...sub3(p.c, r.centro)) + Math.abs(p.v - r.volume) / Math.max(1, Math.cbrt(Math.abs(r.volume)) ** 2);
      if (n < nota) { nota = n; melhor = i; }
    });
    if (melhor < 0) throw new ErroReferencia("Corpo não encontrado (a peça mudou demais: escolha de novo).");
    if (!out.solidos.includes(melhor)) out.solidos.push(melhor);
  }
  return out;
}

const juntarSolidos = (l: Shape3D[]): Shape3D | null => (l.length ? (l.length === 1 ? l[0] : (makeCompound(l as never) as unknown as Shape3D)) : null);

/**
 * Conferência da rosca pelo volume (a booleana pode devolver a peça intacta, ou lixo, sem erro do
 * kernel): o volume tirado tem de ficar entre 20 % e 300 % do sulco estimado. Fora disso devolve o aviso
 * (e quem chama volta a peça de antes, sem derrubar os recursos seguintes); dentro, `null`.
 */
export function avisoRosca(tirado: number, estimado: number): string | null {
  if (tirado > 0.2 * estimado && tirado < 3 * estimado) return null;
  if (tirado > 0.2 * estimado) return `A rosca não cortou o material direito: o kernel tirou ${volTexto(tirado)} em vez de ~${volTexto(estimado)}. A peça ficou sem a rosca; mude o comprimento ou o passo.`;
  return `A rosca não cortou o material: o kernel não tirou volume (esperado ~${volTexto(estimado)}). A peça ficou sem a rosca; mude o comprimento um pouco ou use a rosca cosmética.`;
}

/**
 * Rosca modelada numa face cilíndrica (pino: externa; furo: interna). Devolve a ferramenta de corte,
 * a estimativa do volume do sulco (para conferir a booleana) e os avisos.
 *
 * A ferramenta vem em trechos de uma volta (armadilha da booleana em `ferramentaRosca`). Rosca até a
 * borda da face: a hélice passa um passo além dela, para o sulco sair limpo; se além de uma ponta houver
 * material (ressalto, cabeça do parafuso), a ferramenta é aparada no plano dessa ponta para não cortar
 * fora da face. A conferência pelo volume (`avisoRosca`) fica no `case "rosca"`.
 */
function rosca(f: FeatureRosca, ctx: Ctx): { tool: Shape3D; estimado: number; avisos: string[] } {
  const peca = exigirPeca(ctx, "A rosca");
  if (f.face?.tipo !== "face" || f.face.ctx) throw new Error("Rosca: escolha a face cilíndrica (pino ou furo) da peça.");
  const face = acharFace(peca, f.face.ass);
  const a = assinaturaFace(face);
  if (a.geom !== "cilindro" || !a.eixo || !a.pontoEixo || !a.raio) throw new Error("Rosca: a face escolhida não é cilíndrica.");
  if (!(f.passo > 0)) throw new Error("Rosca: o passo deve ser maior que zero.");
  if (!(f.comprimento > 0)) throw new Error("Rosca: o comprimento deve ser maior que zero.");
  // pontas da face ao longo do eixo (pelas arestas da face)
  const ts: number[] = [];
  for (const e of listarTopo(face, "aresta")) for (const k of [0, 0.5, 1]) {
    const p = e.pointAt(k);
    ts.push(esc3(sub3([p.x, p.y, p.z], a.pontoEixo), a.eixo));
  }
  const t0 = Math.min(...ts), t1 = Math.max(...ts);
  const altura = t1 - t0;
  const avisos: string[] = [];
  const tolBorda = Math.max(1e-6, 1e-3 * f.passo);
  if (f.comprimento > altura + tolBorda) avisos.push(`O comprimento da rosca (${mmTexto(f.comprimento)}) passa da face (${mmTexto(altura)}): a rosca foi feita até a borda.`);
  const comp = Math.min(f.comprimento, altura);
  const ateBorda = comp >= altura - tolBorda;
  const inicio = f.inverter ? soma3(a.pontoEixo, mul3(a.eixo, t1)) : soma3(a.pontoEixo, mul3(a.eixo, t0));
  const dir = f.inverter ? mul3(a.eixo, -1) : a.eixo;
  // furo: a normal da face aponta para o eixo
  const meio = face.pointOnSurface(0.5, 0.5);
  const pm: Vec3 = [meio.x, meio.y, meio.z];
  const nm = face.normalAt(meio);
  const radialM = sub3(pm, soma3(a.pontoEixo, mul3(a.eixo, esc3(sub3(pm, a.pontoEixo), a.eixo))));
  const interna = esc3([nm.x, nm.y, nm.z], radialM) < 0;
  const prof = (interna ? 0.5413 : 0.6134) * f.passo;
  let tool = ferramentaRosca(inicio, dir, a.raio, f.passo, comp, interna, f.esquerda, ateBorda ? f.passo : 0);
  // material logo além da ponta (no anel que o sulco ocuparia)? então apara a ferramenta no plano dela
  const ru = normalizar(radialM);
  const rTeste = a.raio + (interna ? 0.5 : -0.5) * prof;
  const temMaterialAlem = (base: Vec3, sentido: Vec3) => {
    // base fica no eixo (início/fim da rosca); esfera pequena meio passo além, no anel do sulco
    const centro = soma3(base, soma3(mul3(sentido, 0.5 * f.passo), mul3(ru, rTeste)));
    const rb = 0.15 * f.passo;
    const esfera = makeSphere(rb).translate(centro) as unknown as Shape3D;
    return measureVolume(comumSolidos(peca, esfera)) > 0.5 * (4 / 3) * Math.PI * rb ** 3;
  };
  const fimP = soma3(inicio, mul3(dir, comp));
  const apararInicio = temMaterialAlem(inicio, mul3(dir, -1));
  const apararFim = ateBorda && temMaterialAlem(fimP, dir);
  if (apararInicio || apararFim) {
    // cilindro que cobre só o trecho da rosca nas pontas com material (raio com folga para o perfil)
    const ini = apararInicio ? inicio : soma3(inicio, mul3(dir, -2 * f.passo));
    const ate = apararFim ? fimP : soma3(fimP, mul3(dir, 2 * f.passo));
    tool = comumSolidos(tool, makeCylinder(a.raio + 3 * f.passo, esc3(sub3(ate, ini), dir), ini, dir) as unknown as Shape3D);
  }
  // volume aproximado do sulco: triângulo do V dentro do material × desenvolvimento da hélice
  const rm = a.raio + (interna ? 0.5 : -0.5) * prof;
  const estimado = prof * prof * Math.tan(Math.PI / 6) * 2 * Math.PI * rm * (comp / f.passo);
  return { tool, estimado, avisos };
}

/** Linha de partição: o esboço projetado (nos dois sentidos da normal) divide as faces. */
function linhaParticao(f: FeatureLinhaParticao, ctx: Ctx) {
  const peca = exigirPeca(ctx, "A linha de partição");
  const esb = esbocoDe(f.esboco, ctx);
  if (!f.faces.length) throw new Error("Linha de partição: escolha as faces a dividir.");
  const r = referencial(esb.suporte, ctx.planos);
  const arestas = trechosDoEsboco(esb, r).map(arestaDe);
  if (!arestas.length) throw new Error("Linha de partição: o esboço não tem curvas (só construção?).");
  const faces = f.faces.map((x) => {
    if (x.tipo !== "face" || x.ctx) throw new Error("Linha de partição: escolha faces da própria peça.");
    return acharFace(peca, x.ass);
  });
  const curvas = projetarEmFaces(arestas, r.normal, faces, tamanhoCena(ctx), true).map(arestaDe);
  ctx.peca = dividirFaces(peca, curvas);
}

/** Peças inseridas já calculadas (a árvore delas não muda a cada regeneração desta peça). */
const pecasInseridas = new Map<string, Shape3D>();

/** Outra peça do cofre como corpo: a árvore dela calculada à parte, espelhada e deslocada. */
function pecaInserida(f: FeatureInserirPeca): Shape3D {
  if (!f.features.length) throw new Error("Inserir peça: escolha a peça no cofre.");
  const texto = JSON.stringify(f.features);
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  const chave = `${texto.length}:${h >>> 0}`;
  let base = pecasInseridas.get(chave);
  if (!base) {
    const sub = novoCtx(f.features);
    for (const g of f.features) {
      if (estaSuprimida(g, f.features)) continue;
      try {
        regenerarFeature(g, sub);
      } catch (e) {
        throw new Error(`Peça inserida (${f.nomeArquivo}), recurso ${g.nome}: ${traduzirErro(e, g.tipo)}`);
      }
    }
    if (!sub.peca) throw new Error(`Peça inserida (${f.nomeArquivo}): a peça não tem sólido.`);
    base = sub.peca;
    if (pecasInseridas.size > 4) pecasInseridas.clear();
    pecasInseridas.set(chave, base);
  }
  let s = base.clone() as Shape3D;
  if (f.espelhar) s = s.mirror(f.planoEspelho) as Shape3D;
  if (f.dx || f.dy || f.dz) s = s.translate([f.dx, f.dy, f.dz]) as Shape3D;
  return s;
}

/** Excluir/Manter corpo. */
function excluirCorpo(f: FeatureExcluirCorpo, ctx: Ctx) {
  if (!f.corpos.length) throw new Error("Excluir/Manter corpo: escolha os corpos.");
  const sel = corposEscolhidos(f.corpos, ctx);
  const solidos = ctx.peca ? listarSolidos(ctx.peca) : [];
  const fica = (i: number, l: number[]) => (f.manter ? l.includes(i) : !l.includes(i));
  ctx.peca = juntarSolidos(solidos.filter((_, i) => fica(i, sel.solidos)));
  ctx.malhas = ctx.malhas.filter((_, i) => fica(i, sel.malhas));
}

/** Combinar corpos: adicionar, subtrair do principal, ou o comum entre eles. */
function combinar(f: FeatureCombinar, ctx: Ctx) {
  const solidos = ctx.peca ? listarSolidos(ctx.peca) : [];
  const sel = corposEscolhidos(f.corpos, ctx);
  if (sel.malhas.length) throw new Error("Combinar: corpos de malha (STL) não entram em booleanas; simplifique o STL para virar sólido.");
  let usados = sel.solidos;
  let res: Shape3D;
  if (f.operacao === "subtrair") {
    if (!f.principal) throw new Error("Combinar: escolha o corpo principal (de onde os outros saem).");
    const p = corposEscolhidos([f.principal], ctx).solidos[0];
    const tirar = usados.filter((i) => i !== p);
    if (!tirar.length) throw new Error("Combinar: escolha os corpos a subtrair.");
    res = solidos[p];
    for (const i of tirar) res = cortarSolido(res, solidos[i]);
    usados = [p, ...tirar];
  } else {
    if (usados.length < 2) throw new Error("Combinar: escolha pelo menos dois corpos.");
    res = solidos[usados[0]];
    for (const i of usados.slice(1)) res = f.operacao === "adicionar" ? unirSolidos(res, solidos[i]) : comumSolidos(res, solidos[i]);
    if (f.operacao === "comum" && !(measureVolume(res) > 1e-9)) throw new Error("Combinar: os corpos não têm volume em comum.");
  }
  ctx.peca = juntarSolidos([...solidos.filter((_, i) => !usados.includes(i)), ...listarSolidos(res)]);
}

/**
 * Corta um sólido pelas faces dadas (um "Splitter" só, todas as faces de uma vez) e devolve as partes.
 * Conferido pelo volume: a soma das partes tem de dar o sólido (sólido inválido, como STL simplificado
 * que abriu a malha, perde material sem erro do kernel) — senão é erro, nunca peça faltando.
 */
function cortarPorFaces(s0: Shape3D, faces: { wrapped: unknown }[]): Shape3D[] {
  const oc = getOC() as never as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const sp = new oc.BRepAlgoAPI_Splitter();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const ferr = new oc.NCollection_List_TopoDS_Shape();
  const prog = new oc.Message_ProgressRange();
  let partes: Shape3D[];
  try {
    args.Append(s0.wrapped);
    for (const f of faces) ferr.Append(f.wrapped);
    sp.SetArguments(args);
    sp.SetTools(ferr);
    sp.SetRunParallel(false);
    sp.Build(prog);
    if (!sp.IsDone() || sp.HasErrors()) throw new Error("Dividir: o kernel não conseguiu cortar este corpo.");
    partes = listarSolidos(cast(sp.Shape()) as unknown as Shape3D);
  } finally {
    soltar(sp, args, ferr, prog);
  }
  const v0 = volumeFino(s0);
  const vols = partes.map((p) => volumeFino(p));
  const soma = vols.reduce((a, b) => a + b, 0);
  if (Math.abs(soma - v0) > 1e-4 * Math.abs(v0) + 1e-3 || vols.some((v) => !(v > 1e-9))) {
    throw new Error(`Dividir: o corte perderia material (${soma.toFixed(1)} de ${v0.toFixed(1)} mm³): o sólido é inválido. Se veio de um STL simplificado, converta a malha em sólido sem simplificar.`);
  }
  return partes;
}

/**
 * Casa as regiões calculadas agora com as guardadas no recurso (assinatura: centro e volume mais
 * parecidos, um para um, dentro de uma tolerância proporcional ao tamanho). Devolve, para cada região
 * calculada, se ela vira corpo separado: região sem par (a peça mudou) → separada (o padrão).
 */
export function casarRegioes(calc: { centro: Vec3; volume: number }[], salvas: RegiaoDividir[] | undefined): boolean[] {
  const out = calc.map(() => true);
  if (!salvas?.length) return out;
  const pares: { n: number; i: number; k: number }[] = [];
  calc.forEach((c, i) => salvas.forEach((r, k) => {
    const lado = Math.cbrt(Math.max(Math.abs(c.volume), 1e-9));
    const d = Math.hypot(...sub3(c.centro, r.centro));
    const dv = Math.abs(c.volume - r.volume) / Math.max(Math.abs(c.volume), 1e-9);
    // fora da tolerância: é outra região (a peça mudou demais para reconhecer)
    if (d > 0.5 * lado + 0.5 || dv > 0.5) return;
    pares.push({ n: d / lado + dv, i, k });
  }));
  pares.sort((a, b) => a.n - b.n);
  const usadasC = new Set<number>(), usadasS = new Set<number>();
  for (const p of pares) {
    if (usadasC.has(p.i) || usadasS.has(p.k)) continue;
    usadasC.add(p.i);
    usadasS.add(p.k);
    out[p.i] = salvas[p.k].separar !== false;
  }
  return out;
}

/**
 * Dividir: os planos cortam os corpos que atravessam em regiões (todas as partes, também quando o
 * plano cruza a peça várias vezes). Região marcada → corpo próprio; as desmarcadas do mesmo corpo
 * original voltam a se unir. Na prévia (recurso em edição) devolve a lista com a malha de cada região
 * para a interface destacar.
 */
function dividir(f: FeatureDividir, ctx: Ctx, comMalhas: boolean) {
  if (!ctx.peca) {
    if (ctx.malhas.length) throw new Error("Dividir: o corpo é de malha (STL), que não se corta. Converta a malha em sólido (botão no painel do Dividir) e divida de novo.");
    exigirPeca(ctx, "Dividir");
  }
  const peca = ctx.peca!;
  if (!f.ferramentas.length) throw new Error("Dividir: escolha planos ou faces planas de corte.");
  const cx = caixa(ctx)!;
  const L = cx.diag * 4 + 10;
  const meio = cx.min.map((v, i) => (v + cx.max[i]) / 2) as Vec3;
  // ferramentas: faces planas grandes, centradas na projeção do meio da peça em cada plano
  const facesCorte = f.ferramentas.map((r) => {
    const p = planoDeRef(r, ctx);
    const o = soma3(meio, mul3(p.normal, -esc3(sub3(meio, p.origem), p.normal)));
    return (drawRectangle(L, L).sketchOnPlane(new Plane(o, p.x, p.normal)) as unknown as { face(): { wrapped: unknown } }).face();
  });
  const originais = listarSolidos(peca);
  const intactos: Shape3D[] = [];
  const regioes: { origem: number; s: Shape3D; volume: number; centro: Vec3 }[] = [];
  originais.forEach((s0, k) => {
    const partes = cortarPorFaces(s0, facesCorte);
    if (partes.length < 2) return void intactos.push(s0);
    for (const s of partes) {
      regioes.push({ origem: k, s, ...volumeCentro(s) });
    }
  });
  if (!regioes.length) throw new Error("Dividir: o plano não atravessa nenhum corpo.");
  const separar = casarRegioes(regioes, f.regioes);
  // malhas antes de juntar: o composto apaga as formas de entrada
  if (comMalhas) {
    ctx.regioes = regioes.map((r, i) => ({ centro: r.centro, volume: r.volume, separar: separar[i], malha: malhaSimples(r.s, 0.1) }));
  }
  const corpos: Shape3D[] = [...intactos];
  for (let k = 0; k < originais.length; k++) {
    const juntas = regioes.filter((r, i) => r.origem === k && !separar[i]).map((r) => r.s);
    regioes.forEach((r, i) => { if (r.origem === k && separar[i]) corpos.push(r.s); });
    if (!juntas.length) continue;
    let u = juntas[0];
    for (const s of juntas.slice(1)) u = fundir(u, s);
    corpos.push(...listarSolidos(u));
  }
  ctx.peca = juntarSolidos(corpos);
}

/** Malha leve de um sólido (prévias e destaques). */
function malhaSimples(s: Shape3D, tolerancia: number): MalhaSimples {
  const m = s.mesh({ tolerance: tolerancia, angularTolerance: 20 });
  const a = s.meshEdges({ tolerance: tolerancia, angularTolerance: 20 });
  return { vertices: Float32Array.from(m.vertices), normais: Float32Array.from(m.normals), triangulos: Uint32Array.from(m.triangles), arestas: Float32Array.from(a.lines) };
}

/**
 * Arestas do filete/chanfro. Item não achado (nem pelo nome nem pela assinatura) não derruba o recurso:
 * os outros são feitos e o recurso ganha um aviso dizendo qual item se perdeu. Nenhum achado = erro.
 */
function itensAchados(peca: Shape3D, itens: Referencia[], id: string, ctx: Ctx, oque: string): Edge[] {
  const perdidos: { i: number; mensagem: string }[] = [];
  const arestas = arestasDosItens(peca, itens, perdidos);
  if (!perdidos.length) return arestas;
  const lista = perdidos.map((p) => `item ${p.i + 1} de ${itens.length}: ${p.mensagem.replace(/: reselecione\.$/, "")}`).join("; ");
  if (!arestas.length) throw new ErroReferencia(`Nenhuma aresta do ${oque} foi encontrada (${lista}). Reselecione.`);
  (ctx.avisos ??= []).push({ id, mensagem: `O ${oque} foi feito sem ${perdidos.length === 1 ? "um item" : `${perdidos.length} itens`} (${lista}). Reselecione no recurso.` });
  return arestas;
}

function regenerarFeature(f: Feature, ctx: Ctx) {
  switch (f.tipo) {
    case "esboco":
      // não gera sólido; fica disponível para as features seguintes
      acompanharFace(f, ctx);
      referencial(f.suporte, ctx.planos);
      acompanharExternas(f, ctx);
      ctx.esbocos.set(f.id, f);
      return;
    case "extrusao":
      return aplicar(ctx, f.id, extrusao(f, ctx), f.mesclar !== false);
    case "revolucao":
      return aplicar(ctx, f.id, revolucao(f, ctx), f.mesclar !== false);
    case "varredura":
      return aplicar(ctx, f.id, [{ tool: varredura(f, ctx), op: f.operacao }], f.mesclar !== false);
    case "loft":
      return aplicar(ctx, f.id, [{ tool: loftRecurso(f, ctx), op: f.operacao }], f.mesclar !== false);
    case "nervura":
      return aplicar(ctx, f.id, nervura(f, ctx));
    case "furo":
      return aplicar(ctx, f.id, furo(f, ctx));

    case "filete": {
      const peca = exigirPeca(ctx, "O filete");
      if (!(f.raio > 0)) throw new Error("Raio deve ser positivo.");
      if (!f.itens?.length) throw new Error("Selecione as arestas (ou faces) a filetar.");
      let arestas = itensAchados(peca, f.itens, f.id, ctx, "filete");
      // raio por item (múltiplos raios): arestas vindas de cada item
      const raioDe = new Map<Edge, number>();
      f.itens.forEach((it, i) => {
        const r = f.multiplosRaios ? f.raios?.[i] ?? f.raio : f.raio;
        for (const e of arestasDosItens(peca, [it], [])) raioDe.set(e, r);
      });
      if (f.propagarTangente) arestas = propagarTangente(peca, arestas);
      const raio = (e: Edge) => {
        for (const [k, r] of raioDe) if (k.isSame(e)) return r;
        return f.raio;
      };
      ctx.peca = peca.fillet((e) => {
        if (!arestas.some((x) => x.isSame(e))) return null;
        if (!f.assimetrico) return raio(e);
        // raio variável: linear do início ao fim da aresta (BRepFilletAPI_MakeFillet.Add(r1, r2, aresta))
        const r2 = f.raio2 ?? raio(e);
        return f.inverterSentido ? [r2, raio(e)] : [raio(e), r2];
      });
      return;
    }

    case "chanfro": {
      const peca = exigirPeca(ctx, "O chanfro");
      if (!(f.distancia > 0)) throw new Error("Distância deve ser positiva.");
      if (f.modo === "vertice") {
        ctx.peca = chanfroDeVertice(peca, f);
        return;
      }
      if (!f.itens?.length) throw new Error("Selecione as arestas (ou faces) a chanfrar.");
      let arestas = itensAchados(peca, f.itens, f.id, ctx, "chanfro");
      if (f.propagarTangente) arestas = propagarTangente(peca, arestas);
      const faceDe = (e: Edge): Face => {
        const adj = peca.faces.filter((fc) => fc.edges.some((x) => x.isSame(e)));
        return adj[f.inverter ? 1 : 0] ?? adj[0];
      };
      type Ff = { inList(l: Face[]): Ff };
      ctx.peca = peca.chamfer((e) => {
        if (!arestas.some((x) => x.isSame(e))) return null;
        const face = faceDe(e);
        const sel = (fi: unknown) => (fi as Ff).inList([face]) as never;
        if (f.modo === "anguloDistancia") return { distance: f.distancia, angle: f.angulo ?? 45, selectedFace: sel };
        if (f.assimetrico) return { distances: [f.distancia, f.distancia2 ?? f.distancia], selectedFace: sel };
        return f.distancia;
      });
      return;
    }

    case "casca": {
      const peca = exigirPeca(ctx, "A casca");
      if (!(f.espessura > 0)) throw new Error("Espessura deve ser positiva.");
      const faces = f.faces.map((r) => {
        if (r.tipo !== "face") throw new Error("Selecione faces.");
        return acharFace(peca, r.ass);
      });
      ctx.peca = fazerCasca(peca, faces, f.espessura, !!f.paraFora, ehFatal);
      return;
    }

    case "moverFace":
    case "excluirFace":
    case "substituirFace": {
      const peca = exigirPeca(ctx, ROTULO_DIRETA[f.tipo]);
      if (!f.faces.length) throw new Error(`${ROTULO_DIRETA[f.tipo]}: selecione as faces.`);
      const faces = f.faces.map((r) => {
        if (r.tipo !== "face" || r.ctx) throw new Error(`${ROTULO_DIRETA[f.tipo]}: escolha faces da própria peça.`);
        return acharFace(peca, r.ass);
      });
      // furo/pino dividido em duas faces pelo kernel: uma ferramenta por cilindro
      const vistos: string[] = [];
      const umaVezPorCilindro = (fc: Face) => {
        const a = assinaturaFace(fc);
        if (a.geom !== "cilindro" || !a.eixo || !a.pontoEixo) return true;
        // mesmo cilindro = mesmo raio, mesma reta do eixo (direção sem sinal + ponto do eixo mais perto da origem)
        const s = a.eixo[0] < 0 || (a.eixo[0] === 0 && (a.eixo[1] < 0 || (a.eixo[1] === 0 && a.eixo[2] < 0))) ? -1 : 1;
        const e = a.eixo.map((x) => x * s) as Vec3;
        const t = a.pontoEixo[0] * e[0] + a.pontoEixo[1] * e[1] + a.pontoEixo[2] * e[2];
        const pe = [0, 1, 2].map((i) => a.pontoEixo![i] - e[i] * t);
        const k = `${a.raio?.toFixed(5)}|${e.map((x) => x.toFixed(5))}|${pe.map((x) => x.toFixed(4))}`;
        if (vistos.some((v) => v === k)) return false;
        vistos.push(k);
        return true;
      };
      let ferramentas: Ferramenta[];
      if (f.tipo === "excluirFace") ferramentas = faces.filter(umaVezPorCilindro).map((fc) => excluirFace(peca, fc));
      else if (f.tipo === "moverFace") {
        const d = f.inverter ? -f.distancia : f.distancia;
        ferramentas = faces.filter(umaVezPorCilindro).map((fc) => (assinaturaFace(fc).geom === "cilindro" ? moverCilindro(peca, fc, d) : moverFacePlana(peca, fc, d)));
      } else {
        if (f.alvo?.tipo !== "face") throw new Error("Substituir face: escolha a face substituta (campo azul).");
        const alvo = f.alvo.ctx ? f.alvo.ass : assinaturaFace(acharFace(peca, f.alvo.ass));
        ferramentas = faces.map((fc) => moverFacePlana(peca, fc, distanciaAtePlano(fc, alvo)));
      }
      aplicar(ctx, f.id, ferramentas);
      // faces coplanares que a booleana deixou divididas viram uma só (a peça fica limpa para editar)
      ctx.peca = (ctx.peca as Shape3D).simplify();
      return;
    }

    case "inclinacao": {
      const peca = exigirPeca(ctx, "A inclinação");
      if (!f.faces.length) throw new Error("Selecione as faces a inclinar.");
      const p = planoDeRef(f.planoNeutro, ctx);
      const faces = f.faces.map((r) => {
        if (r.tipo !== "face") throw new Error("Selecione faces.");
        return acharFace(peca, r.ass);
      });
      const n = f.inverter ? neg3(p.normal) : p.normal;
      type Ff = { inList(l: Face[]): Ff };
      ctx.peca = peca.draft(f.angulo, (fi) => (fi as unknown as Ff).inList(faces) as never, new Plane(p.origem, p.x, n));
      return;
    }

    case "padraoLinear": {
      const base = ferramentasDe(f.recursos, ctx);
      const d1 = mul3(eixoDeRef(f.dir1.ref, ctx).dir, f.dir1.inverter ? -1 : 1);
      const n1 = Math.max(1, Math.round(f.dir1.instancias));
      const usa2 = !!f.dir2?.ativa;
      const d2 = usa2 ? mul3(eixoDeRef(f.dir2!.ref, ctx).dir, f.dir2!.inverter ? -1 : 1) : [0, 0, 0] as Vec3;
      const n2 = usa2 ? Math.max(1, Math.round(f.dir2!.instancias)) : 1;
      if (!(n1 * n2 <= MAX_COPIAS)) throw new Error(`Padrão grande demais (${n1} × ${n2} = ${n1 * n2} instâncias): o máximo é ${MAX_COPIAS}.`);
      const copias: Ferramenta[] = [];
      for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) {
        if ((i === 0 && j === 0) || f.pular.includes(`${i},${j}`)) continue;
        if (usa2 && f.dir2!.somenteSemente && i > 0 && j > 0) continue;
        const v = soma3(mul3(d1, i * f.dir1.espacamento), mul3(d2, j * (f.dir2?.espacamento ?? 0)));
        for (const b of base) copias.push({ op: b.op, tool: b.tool.clone().translate(v) });
      }
      if (!copias.length) throw new Error("O padrão precisa de pelo menos 2 instâncias.");
      return aplicar(ctx, f.id, juntar(copias));
    }

    case "padraoCircular": {
      const base = ferramentasDe(f.recursos, ctx);
      const ax = eixoDeRef(f.eixo, ctx);
      const n = Math.max(1, Math.round(f.instancias));
      if (!(n <= 360)) throw new Error(`Padrão grande demais (${n} instâncias): o máximo é 360.`);
      const passo = (f.igual ? (Math.abs(f.angulo) >= 360 ? f.angulo / n : f.angulo / Math.max(1, n - 1)) : f.angulo) * (f.inverter ? -1 : 1);
      // cópias quase no mesmo lugar: o booleano degenera (e pode derrubar o kernel)
      if (n > 1 && !(Math.abs(passo) >= 0.5)) throw new Error(`Ângulo entre as instâncias pequeno demais (${Math.abs(passo).toFixed(3)}°): o mínimo é 0,5°.`);
      const copias: Ferramenta[] = [];
      for (let i = 1; i < n; i++) {
        if (f.pular.includes(String(i))) continue;
        for (const b of base) copias.push({ op: b.op, tool: b.tool.clone().rotate(passo * i, ax.origem, ax.dir) });
      }
      if (!copias.length) throw new Error("O padrão precisa de pelo menos 2 instâncias.");
      return aplicar(ctx, f.id, juntar(copias));
    }

    case "espelhar": {
      const p = planoDeRef(f.plano, ctx);
      const pl = new Plane(p.origem, p.x, p.normal);
      if (f.corpo) {
        const peca = exigirPeca(ctx, "Espelhar corpo");
        ctx.peca = fundir(peca, peca.clone().mirror(pl));
        return;
      }
      const base = ferramentasDe(f.recursos, ctx);
      return aplicar(ctx, f.id, juntar(base.map((b) => ({ op: b.op, tool: b.tool.clone().mirror(pl) }))));
    }

    case "planoRef": {
      const p1 = planoDeRef(f.ref1, ctx);
      let r: Referencial;
      if (f.modo === "deslocamento") {
        r = { ...p1, origem: soma3(p1.origem, mul3(p1.normal, (f.inverter ? -1 : 1) * f.distancia)) };
      } else if (f.modo === "medio") {
        const p2 = planoDeRef(f.ref2, ctx);
        r = { ...p1, origem: mul3(soma3(p1.origem, p2.origem), 0.5) };
      } else {
        // gira o plano em torno do eixo/aresta
        const ax = eixoDeRef(f.ref2, ctx);
        const a = (((f.inverter ? -1 : 1) * f.angulo) * Math.PI) / 180;
        const rot = (v: Vec3): Vec3 => {
          const k = ax.dir, c = Math.cos(a), s = Math.sin(a);
          const kxv = cruz(k, v);
          const kv = esc3(k, v);
          return [v[0] * c + kxv[0] * s + k[0] * kv * (1 - c), v[1] * c + kxv[1] * s + k[1] * kv * (1 - c), v[2] * c + kxv[2] * s + k[2] * kv * (1 - c)];
        };
        const normal = normalizar(rot(p1.normal));
        const x = normalizar(ax.dir);
        r = { origem: ax.origem, normal, x, y: cruz(normal, x) };
      }
      // origem fixa: projeção da origem da peça no plano (não depende do centro da face)
      if (f.origemFixa) r = { ...r, origem: mul3(r.normal, esc3(r.origem, r.normal)) };
      ctx.planos.set(f.id, r);
      ctx.refsSaida.push({ id: f.id, tipo: "plano", ref: r, tamanho: 0 });
      return;
    }

    case "flangeBase":
      ctx.corpoAntesChapa = ctx.peca;
      ctx.opsAposChapa = [];
      ctx.chapa = flangeBase(f, ctx);
      return reconstruirChapa(ctx);
    case "flangeAresta":
      flangeAresta(f, ctx);
      return reconstruirChapa(ctx);
    case "bainha":
      bainha(f, ctx);
      return reconstruirChapa(ctx);
    case "dobraEsboco":
      dobraEsboco(f, ctx);
      return reconstruirChapa(ctx);
    case "junta":
      junta(f, ctx);
      return reconstruirChapa(ctx);
    case "meiaEsquadria":
      meiaEsquadria(f, ctx);
      return reconstruirChapa(ctx);
    case "converterChapa":
      ctx.chapa = converterChapa(f, ctx);
      ctx.corpoAntesChapa = null; // o sólido vira a chapa
      ctx.opsAposChapa = [];
      return reconstruirChapa(ctx);
    case "desdobrar":
      desdobrar(f, ctx);
      return reconstruirChapa(ctx);
    case "dobrar":
      exigirChapa(ctx, "Dobrar").dobrarDeVolta();
      return reconstruirChapa(ctx);
    case "fecharCanto":
      fecharCanto(f, ctx);
      reconstruirChapa(ctx);
      return;
    case "alivioCanto":
      alivioCanto(f, ctx);
      reconstruirChapa(ctx);
      return;
    case "quebrarCanto":
      quebrarCanto(f, ctx);
      reconstruirChapa(ctx);
      return;
    case "abaChapa":
    case "corteChapa":
      abaOuCorte(f, ctx);
      return reconstruirChapa(ctx);
    case "importado":
      if (f.malha) return void ctx.malhas.push({ ...malhaImportada(f), idCorpo: f.id, copia: 0 });
      aplicar(ctx, f.id, [{ tool: corpoImportado(f), op: "adicionar" }]);
      if (f.formato === "stl" && importadosInvalidos.has(`stl:${assinaturaDados(f.id, f.dados)}`)) {
        (ctx.avisos ??= []).push({ id: f.id, mensagem: "O sólido deste STL ficou inválido (a simplificação abriu a malha): cortes, Dividir e furos podem falhar. Abra o STL de novo escolhendo \"sem simplificar\"." });
      }
      ctx.coresArquivo.push(...(coresImportados.get(`${f.formato}:${assinaturaDados(f.id, f.dados)}`) ?? []));
      return;
    case "curva": {
      const t = curvaRecurso(f, ctx);
      ctx.curvas.set(f.id, t);
      ctx.refsSaida.push({ id: f.id, tipo: "curva", linhas: polilinhasDe(t, arestaDe) });
      return;
    }

    case "pontoRef": {
      const p = pontoRecurso(f, ctx);
      ctx.pontos.set(f.id, p);
      ctx.refsSaida.push({ id: f.id, tipo: "ponto", p });
      return;
    }
    case "sistemaCoord": {
      const origem = f.origem ? pontoDeRef(f.origem, ctx) : [0, 0, 0] as Vec3;
      const dir = (r: Referencia | undefined, inv: boolean): Vec3 | null => {
        if (!r) return null;
        const d = r.tipo === "plano" || (r.tipo === "face" && r.ass.geom === "plano") ? planoDeRef(r, ctx).normal : eixoDeRef(r, ctx).dir;
        return inv ? mul3(d, -1) : d;
      };
      const ex = eixosDoSistema(dir(f.eixoX, f.inverterX) ?? (f.inverterX ? [-1, 0, 0] : null), dir(f.eixoY, f.inverterY) ?? (f.inverterY ? [0, -1, 0] : null));
      const r: Referencial = { origem, x: ex.x, y: ex.y, normal: ex.z };
      ctx.sistemas.set(f.id, r);
      ctx.refsSaida.push({ id: f.id, tipo: "sistema", ref: r, tamanho: 0 });
      return;
    }
    case "escala": {
      if (ctx.chapa) throw new Error("Escala depois da chapa metálica não é suportada (as dobras são refeitas pela chapa).");
      const peca = ctx.peca;
      if (!peca && !ctx.malhas.length) throw new Error("A escala precisa de um corpo antes dela na árvore.");
      let c: Vec3 = [0, 0, 0];
      if (f.centro === "centroide" && peca) c = centroDeMassa(peca);
      else if (f.centro === "sistema") {
        const s = f.sistema ? ctx.sistemas.get(f.sistema) : undefined;
        if (!s) throw new ErroReferencia("Escolha um sistema de coordenadas criado antes da escala.");
        c = s.origem;
      }
      if (peca) {
        ctx.peca = escalar(peca, f.fator, c);
        if (ctx.peca !== peca) ctx.transporte = [(s) => escalar(s.clone() as Shape3D, f.fator, c)];
      }
      ctx.malhas = ctx.malhas.map((m) => ({ ...transformarMalha(m, (p) => soma3(c, mul3(sub3(p, c), f.fator)), (n) => n), idCorpo: m.idCorpo, copia: m.copia }));
      return;
    }
    case "domo": {
      const peca = exigirPeca(ctx, "O domo");
      if (!f.faces.length) throw new Error("Domo: selecione faces planas.");
      const ferr = f.faces.map((r) => {
        if (r.tipo !== "face" || r.ctx) throw new Error("Domo: escolha faces planas da própria peça.");
        const fc = acharFace(peca, r.ass);
        const a = assinaturaFace(fc);
        if (a.geom !== "plano" || !a.normal) throw new Error("Domo: a face escolhida não é plana.");
        return domo(fc, a.normal, f.altura, f.inverter);
      });
      return aplicar(ctx, f.id, ferr);
    }
    case "moverCorpo":
      return moverCorpo(f, ctx);
    case "excluirCorpo":
      return excluirCorpo(f, ctx);
    case "rosca":
    {
      const { tool, estimado, avisos } = rosca(f, ctx);
      for (const m of avisos) (ctx.avisos ??= []).push({ id: f.id, mensagem: m });
      const antes = ctx.peca as Shape3D;
      const v0 = measureVolume(antes);
      // cilindro extrudado de esboço tem a lateral em duas metades: a booleana com a hélice falha
      // na costura; unificar as faces do mesmo cilindro antes resolve
      ctx.peca = antes.simplify();
      aplicar(ctx, f.id, [{ tool, op: "cortar" }]);
      // conferida pelo volume: a booleana pode devolver o mesmo sólido (ou lixo) sem erro do kernel
      const aviso = avisoRosca(v0 - measureVolume(ctx.peca as Shape3D), estimado);
      if (aviso) {
        ctx.peca = antes;
        (ctx.avisos ??= []).push({ id: f.id, mensagem: aviso });
      }
      return;
    }
    case "linhaParticao":
      return linhaParticao(f, ctx);
    case "engrenagem":
      return aplicar(ctx, f.id, [{ tool: solidoEngrenagem(f), op: "adicionar" }]);
    case "aeronave": // só agrupa: a geometria é das partes
    case "componente": // fora do kernel; já filtrado
    case "estrutura": // malha à parte, conferida no fim da reconstrução
      return;
    case "asa": {
      const curvas = f.guiada ? curvasDaAsa(f, ctx) : null;
      const calcular = () => {
        const guiada = curvas ? asaPorCurvas(f, curvas) : undefined;
        const calculada: AsaCalculada | undefined = guiada && { estacoes: guiada.estacoes.map(({ x, y, z, corda }) => ({ x, y, z, corda })), desvio: guiada.desvio, limite: guiada.limite };
        const { moveis, winglets, ...asa } = asaCompleta(f, guiada);
        return { ...asa, extra: { calculada, moveis, winglets } };
      };
      const partes = idDaAeronave(f) ? ctx.partes : undefined, reg = registroAtual();
      const avisar = (m: string) => {
        if (!ctx.avisos?.some((a) => a.id === f.id && a.mensagem === m)) (ctx.avisos ??= []).push({ id: f.id, mensagem: m });
      };
      const nomear = (faces: ParteCalculada["faces"]) => {
        for (const x of reg ? faces : []) reg!.registrarFace(`${f.id}:${x.entidade}`, x.face, x.rotulo);
      };
      const { solido, faces, avisos, extra } = partes ? { ...partes.obter({ recurso: f.id, dados: [dadosDoRecurso(semDeflexao(f)), curvas], calcular }), faces: [] } : calcular();
      const { calculada, moveis, winglets } = extra!;
      if (calculada) (ctx.asas ??= {})[f.id] = calculada;
      avisos.forEach(avisar);
      nomear(faces);
      aplicar(ctx, f.id, [{ tool: solido, op: "adicionar" }], f.mesclar);
      ctx.prontas.set(f.id, { asa: f, curvas, moveis });
      paraUnir(ctx, f, { tipo: "asa", espelhada: f.espelhar });
      if (!moveis.length) return;
      // corpos separados, cada um uma parte: a deflexão entra só na chave dela
      const daAsa = ctx.ferramentas.get(f.id)!, soltas: Ferramenta[] = [];
      for (const m of moveis) {
        const deflexao = deflexaoDaMovel(f, m), calcular = () => movelNaAsa(f, m, winglets, deflexao);
        try {
          const r = partes ? { ...partes.obter({ recurso: f.id, item: m.item, dados: [deflexao], depende: [f.id], calcular }), faces: [] } : calcular();
          r.avisos.forEach(avisar);
          nomear(r.faces);
          soltas.push({ tool: r.solido, op: "adicionar" });
          paraUnir(ctx, f, undefined, { chave: chaveDaParte(f.id, m.item), asa: f.id, nome: `${tituloSuperficie(m.geometria.sup)} (${f.nome})` });
        } catch (e) {
          if (ehFatal(e)) throw e;
          avisar(`${tituloSuperficie(m.geometria.sup)}: não foi possível pôr a parte móvel no lugar; a abertura ficou vazia.`);
        }
      }
      aplicar(ctx, f.id, soltas, false);
      ctx.ferramentas.set(f.id, [...daAsa, ...soltas]);
      (ctx.superficies ??= {})[f.id] = moveis.filter((m) => !m.espelhada && !m.copia).map((m) => ({ id: m.geometria.sup.id, livre: m.geometria.livre }));
      return;
    }
    case "fuselagem": {
      const esboco = f.modo === "extrusao" && f.esboco ? esbocoDe(f.esboco, ctx) : undefined;
      const ent = esboco && { esboco, referencial: referencial(esboco.suporte, ctx.planos) };
      const calcular = () => {
        const { solidos, faces, avisos } = solidoFuselagem(f, ent);
        const solido = juntarCorpos(solidos);
        if (solidos.length > 1) for (const s of solidos) s.delete();
        return { solido, faces, avisos };
      };
      const dados = [dadosDoRecurso(f), ent && [ent.esboco.pontos, ent.esboco.geos, ent.referencial]];
      // numa peça inserida não há partes guardadas
      const { solido, faces, avisos } = ctx.partes ? { ...ctx.partes.obter({ recurso: f.id, dados, calcular }), faces: [] } : calcular();
      for (const m of avisos) (ctx.avisos ??= []).push({ id: f.id, mensagem: m });
      const reg = registroAtual();
      for (const x of reg ? faces : []) reg!.registrarFace(`${f.id}:${x.entidade}`, x.face, x.rotulo);
      aplicar(ctx, f.id, [{ tool: solido, op: "adicionar" }], false);
      ctx.prontas.set(f.id, { fuselagem: f });
      paraUnir(ctx, f, { tipo: "fuselagem", fuselagem: f });
      return;
    }
    case "carenagem":
      return carenagem(f, ctx);
    case "inserirPeca":
      return aplicar(ctx, f.id, [{ tool: pecaInserida(f), op: "adicionar" }], f.mesclar);
    case "combinar":
      return combinar(f, ctx);
    case "dividir":
      return dividir(f, ctx, ctx.previa === f.id);

    case "eixoRef": {
      let e: { origem: Vec3; dir: Vec3 };
      if (f.modo === "doisPlanos") {
        const a = planoDeRef(f.ref1, ctx), b = planoDeRef(f.ref2, ctx);
        const dir = cruz(a.normal, b.normal);
        if (Math.hypot(...dir) < 1e-9) throw new Error("Os planos são paralelos.");
        // ponto na interseção: resolve no plano perpendicular à direção
        const n1 = a.normal, n2 = b.normal, d1 = esc3(n1, a.origem), d2 = esc3(n2, b.origem);
        const u = cruz(n1, n2), uu = esc3(u, u);
        const p = mul3(soma3(mul3(cruz(n2, u), d1), mul3(cruz(u, n1), d2)), 1 / uu);
        e = { origem: p, dir: normalizar(dir) };
      } else if (f.modo === "doisPontos") {
        const a = pontoDeRef(f.ref1, ctx), b = pontoDeRef(f.ref2, ctx);
        e = { origem: a, dir: normalizar(sub3(b, a)) };
      } else e = eixoDeRef(f.ref1, ctx);
      ctx.eixos.set(f.id, e);
      ctx.refsSaida.push({ id: f.id, tipo: "eixo", origem: e.origem, dir: e.dir, comprimento: 0 });
      return;
    }
  }
}

let ultimaPeca: Shape3D | null = null;
/** corpos de malha da última regeneração (propriedades de massa de STL) */
let ultimasMalhas: MalhaStl[] = [];

export function malhasAtuais(): MalhaStl[] {
  return ultimasMalhas;
}

export function pecaAtual(): Shape3D | null {
  return ultimaPeca;
}

/** Aeronaves da última peça, para unir ao exportar e ao medir a massa */
let ultimasAeronaves: AeronavesDaPeca | null = null;
const corposDaSaida = (): CorposDaPeca | null => (ultimaPeca && ultimasAeronaves?.grupos.length ? corposParaSair(ultimasAeronaves, ultimaPeca) : null);

export interface ArquivoExportado {
  arquivo: Blob;
  /** o que saiu diferente do pedido (aeronave que não uniu): mostrar sempre; `id` = grupo, `partes` = as que impediram */
  avisos: ErroFeature[];
}

/** Arquivo da peça; com Aeronave, a versão unida. */
export function exportarComAvisos(formato: "step" | "stl"): ArquivoExportado {
  if (!ultimaPeca) throw new Error("Não há peça para exportar.");
  const c = corposDaSaida();
  const arquivo = (c && arquivoDaAeronave(c, formato)) ?? (formato === "step"
    ? ultimaPeca.blobSTEP()
    : ultimaPeca.blobSTL({ tolerance: c ? toleranciaDosOutros(c) : 0.01, angularTolerance: 5, binary: true } as never));
  return { arquivo, avisos: c?.avisos ?? [] };
}
export const exportar = (formato: "step" | "stl"): Blob => exportarComAvisos(formato).arquivo;

export interface MassaDaPeca extends PropriedadesMassa {
  /** a conta usou a aeronave unida (sem material em dobro) */
  aeronaveUnida: boolean;
  avisos: ErroFeature[];
}

/** Volume, área, centro e inércia da peça; com Aeronave, da versão unida com as superfícies móveis e os outros corpos. */
export function massaDaPeca(): MassaDaPeca {
  const c = corposDaSaida();
  return { ...massa(c ? juntarSaida(c) : ultimaPeca, ultimasMalhas), aeronaveUnida: !!c && (!!c.aeronave || c.maior > 0), avisos: c?.avisos ?? [] };
}

/** Quando o kernel falha sem texto: o que costuma causar a falha em cada recurso. */
const DICA_FALHA: Partial<Record<Feature["tipo"], string>> = {
  extrusao: "Não foi possível extrudar: confira se o perfil é fechado e sem auto-interseção, e a condição final.",
  revolucao: "Não foi possível revolver: o perfil não pode cruzar o eixo de revolução.",
  filete: "Raio grande demais para as arestas escolhidas (ou arestas que não aceitam filete).",
  chanfro: "Distância grande demais para as arestas escolhidas.",
  casca: "Não foi possível fazer a casca: espessura grande demais para a peça ou face que não pode ser removida.",
  inclinacao: "Não foi possível inclinar essas faces: escolha faces laterais (não paralelas ao plano neutro) e um ângulo menor.",
  nervura: "Não foi possível fazer a nervura: o esboço precisa ficar sobre a peça e a nervura precisa encostar nela.",
  furo: "Não foi possível fazer o furo: confira se os pontos estão sobre a face e a profundidade.",
  varredura: "Não foi possível varrer: o perfil não pode ser maior que a curvatura da trajetória nem se cruzar.",
  fuselagem: "Não foi possível gerar a fuselagem: confira as medidas das seções, o perfil ou o esboço.",
  carenagem: "Não foi possível gerar a carenagem: mude o raio, a cauda ou a posição da asa.",
  asa: "Não foi possível gerar a asa: confira as cordas, as posições e a torção das estações.",
  loft: "Não foi possível fazer o loft: confira a ordem dos perfis e se eles não se cruzam.",
  padraoLinear: "Não foi possível repetir: as cópias precisam encostar na peça (ou mude o espaçamento).",
  padraoCircular: "Não foi possível repetir: as cópias precisam encostar na peça (ou mude o ângulo/quantidade).",
  espelhar: "Não foi possível espelhar: a cópia precisa encostar na peça ou ficar separada dela sem sobrepor faces.",
};

function traduzirErro(e: unknown, tipo?: Feature["tipo"]): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/fillet|chamfer/i.test(msg)) return "Raio/distância grande demais para as arestas escolhidas.";
  if (/shell|thick/i.test(msg)) return "Não foi possível fazer a casca (espessura grande demais para a peça?).";
  if (/draft/i.test(msg)) return "Não foi possível inclinar essas faces (verifique o plano neutro).";
  if (/boolean|fuse(?!lagem)|cut|intersect/i.test(msg)) return "Falha na operação booleana.";
  // Exceções C++ do OpenCascade chegam como números ou WebAssembly.Exception, sem texto útil.
  // forma vazia/nula devolvida pelo kernel (replicad em inglês): mesma dica da falha sem texto
  if (typeof e === "number" || /WebAssembly|object|has not type|is null|null shape|not a valid/i.test(msg)) {
    return (tipo && DICA_FALHA[tipo]) ?? "O kernel não conseguiu gerar esta geometria (valor grande demais ou perfil inválido).";
  }
  return msg;
}
