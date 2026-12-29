// Aeronave — motor do Assistente de aeronave (docs/funcional/aerofolios.md §9, fatia F7): aeromodelo convencional
// (asa, fuselagem, estabilizador e deriva). Puro, sem DOM nem kernel.
//
//   dimensionar(entradas, polar)      massa, velocidades, envergadura e perfis → partes da Aeronave + números
//   dimensionarComPolares(e, polarDe) o mesmo, pedindo a polar no Reynolds do estol até a corda assentar
//   analisar(partes, condição, cg?)   os números das partes como estão agora (depois de uma edição, sem refazer nada)
//   conferirPelaMalha(partes, cond.)  as fórmulas fechadas ao lado da malha de vórtices (§13)
//
// `dimensionar` só escolhe medidas; todo número mostrado sai de `analisar`, lido das partes.
// Sistema da aeronave: x para trás, y para cima; x = 0 no bordo de ataque da raiz da asa (até alguém mover a asa).

import { ErroAerofolio } from "../aerofolios/curva";
import { conferirTabela, usarPerfil, valoresAsa } from "../aerofolios/asa";
import {
  areaPeloEstol, avisosDaMissao, calcularMissao, CAMPOS_MISSAO, erroDoCampo, FATOR_CL_ASA, GRAVIDADE,
  type DefinicaoCampo, type Missao,
} from "../aerofolios/missao";
import { TOL_SIMETRICO } from "../aerofolios/grandezas";
import { perfilNaca, type PerfilAero } from "../aerofolios/perfil";
import type { ResumoPolar } from "../aerofolios/polar";
import { malhaVortices, resolverVortices, superficieDaAsa } from "../aerofolios/vortices";
import { numerosDeVoo } from "../aerofolios/voo";
import { areaDaParte, asaPrincipal, partesDoModelo, VOLUME_CAUDA, volumesDeCauda, type Parte, type ParteAsa } from "./modelos";

/** Texto fixo da tela (§9). */
export const ROTULO_ASSISTENTE = "Pré-dimensionamento. Não substitui ensaio nem verificação estrutural.";
export const USO_ASSISTENTE = "Só para aeromodelo, drone e estudo; nada de aeronave tripulada.";

/** % da corda média */
export const MARGEM_FAIXA = [5, 15] as const;
/** Escolhas nossas (sem fonte). */
export const ASA_ASSISTENTE = {
  afilamento: 0.6,
  /** abaixo do primeiro recusa; abaixo do segundo só avisa */
  alongamentoMinimo: 3,
  alongamentoBaixo: 4.5,
} as const;

// ---------- entradas ----------

export type PerfilLados = Pick<PerfilAero, "nome" | "extradorso" | "intradorso">;

type CampoDaMissao = "massa" | "vCruzeiro" | "vEstol" | "altitude" | "temperatura" | "alongamento" | "incidencia" | "oswald";
export type CampoAssistente = CampoDaMissao | "envergaduraMax" | "vh" | "vv" | "eta" | "margemAlvo";

/** Rótulo, unidade, valor inicial e limites de cada campo; os que já existiam são os da missão. */
export const CAMPOS_ASSISTENTE: Readonly<Record<CampoAssistente, DefinicaoCampo>> = {
  massa: CAMPOS_MISSAO.massa,
  vCruzeiro: CAMPOS_MISSAO.vCruzeiro,
  vEstol: CAMPOS_MISSAO.vEstol,
  envergaduraMax: { rotulo: "Envergadura máxima", unidade: "mm", inicial: null, min: 200, max: 8000 },
  altitude: CAMPOS_MISSAO.altitude,
  temperatura: CAMPOS_MISSAO.temperatura,
  alongamento: { ...CAMPOS_MISSAO.alongamento, rotulo: "Alongamento desejado", min: ASA_ASSISTENTE.alongamentoMinimo },
  incidencia: CAMPOS_MISSAO.incidencia,
  oswald: CAMPOS_MISSAO.oswald,
  vh: { rotulo: "Volume de cauda horizontal", unidade: "", inicial: 0.5, min: 0.1, max: 1.5 },
  vv: { rotulo: "Volume de cauda vertical", unidade: "", inicial: 0.04, min: 0.01, max: 0.15 },
  eta: { rotulo: "Eficiência da cauda (η)", unidade: "", inicial: 0.9, min: 0.5, max: 1 },
  margemAlvo: { rotulo: "Margem estática desejada", unidade: "% da corda média", inicial: 10, min: MARGEM_FAIXA[0], max: MARGEM_FAIXA[1] },
};

/** Como sai da tela: null ou NaN = vazio. Sem perfil, NACA 2412 na asa e NACA 0009 na cauda. */
export interface EntradasAssistente extends Record<CampoAssistente, number | null> {
  perfilAsa?: PerfilLados;
  perfilCauda?: PerfilLados;
}

export const entradasIniciais = (): EntradasAssistente =>
  Object.fromEntries(Object.entries(CAMPOS_ASSISTENTE).map(([k, d]) => [k, d.inicial])) as Record<CampoAssistente, number | null>;

export type ErrosAssistente = Partial<Record<CampoAssistente | "perfilAsa" | "partes" | "cg", string>>;
export type Recusa = { ok: false; erros: ErrosAssistente };

const br = (v: number, casas = 2) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas }).replace("-", "−");

function erroNoCampo(campo: CampoAssistente, v: number | null | undefined): string | null {
  if (campo in CAMPOS_MISSAO && campo !== "alongamento") return erroDoCampo(campo as CampoDaMissao, v);
  const { min, max, unidade } = CAMPOS_ASSISTENTE[campo];
  if (v == null || Number.isNaN(v)) return "Preencha este campo.";
  return v >= min && v <= max ? null : `Use de ${br(min)} a ${br(max)}${unidade && ` ${unidade}`}.`;
}

/** Uma mensagem por campo; null = pode calcular. */
export function validarEntradas(e: EntradasAssistente): ErrosAssistente | null {
  const erros: ErrosAssistente = {};
  for (const campo of Object.keys(CAMPOS_ASSISTENTE) as CampoAssistente[]) {
    const erro = erroNoCampo(campo, e[campo]);
    if (erro) erros[campo] = erro;
  }
  if (!erros.vEstol && !erros.vCruzeiro && e.vEstol! >= e.vCruzeiro!) erros.vEstol = "A velocidade de estol precisa ser menor que a de cruzeiro.";
  return Object.keys(erros).length ? erros : null;
}

// ---------- fórmulas fechadas do §9 ----------

/** Inclinação da curva de sustentação da asa finita, por radiano (alongamento efetivo; perfil com 2π). */
export const inclinacaoAsa = (alongamento: number) => (2 * Math.PI * alongamento) / (2 + Math.sqrt(alongamento ** 2 + 4));

/** dε/dα na cauda, longe atrás da asa. */
export const deflexaoNaCauda = (aAsa: number, alongamento: number) => (2 * aAsa) / (Math.PI * alongamento);

/** Ponto neutro em fração da corda média, desde o ataque dela, com o centro aerodinâmico da asa a 1/4. */
export const pontoNeutro = (d: { vh: number; aAsa: number; aCauda: number; deflexao: number; eta: number }) =>
  0.25 + d.eta * d.vh * (d.aCauda / d.aAsa) * (1 - d.deflexao);

export interface MassaPontual {
  nome?: string;
  /** kg */
  massa: number;
  /** mm, no sistema da aeronave */
  x: number;
  /** não foi pesada: de onde saiu a conta (mostrado embaixo do valor até a massa ser digitada) */
  estimativa?: string;
}

/** Centro do conjunto: o da Peça e as massas informadas (bateria, motor…). null se não há massa ou algum valor não serve. */
export function centroDeMassa(itens: readonly MassaPontual[]): { massa: number; x: number } | null {
  if (!itens.every((i) => i.massa >= 0 && Number.isFinite(i.massa) && Number.isFinite(i.x))) return null;
  const massa = itens.reduce((s, i) => s + i.massa, 0);
  return massa > 0 ? { massa, x: itens.reduce((s, i) => s + i.massa * i.x, 0) / massa } : null;
}

// ---------- análise das partes ----------

/** O que a análise precisa além das partes; `EntradasAssistente` validada serve. */
export interface CondicaoAssistente extends Omit<Missao, "area" | "alongamento" | "incidencia"> {
  eta: number;
  margemAlvo: number;
  /** Cl máximo do perfil da asa no Reynolds do estol */
  clMaxPerfil: number;
}

export interface NumerosAssistente {
  rho: number; peso: number;
  clMaxPerfil: number; clMaxAsa: number; vEstol: number;
  area: number; envergadura: number; alongamento: number; cordaRaiz: number; cordaPonta: number;
  cordaMedia: number; xCordaMedia: number; zCordaMedia: number; cargaAlar: number;
  reEstol: number; reCruzeiro: number; mach: number;
  clCruzeiro: number; cdInduzido: number; arrastoInduzido: number;
  areaH: number; areaV: number; bracoH: number; bracoV: number; vh: number; vv: number;
  aAsa: number; aCauda: number; deflexao: number;
  hNeutro: number; xNeutro: number;
  /** % da corda média: o da fórmula e, se veio, o da malha de vórtices; `hNeutro` é o mais à frente dos dois */
  hNeutroFormula: number; hNeutroMalha?: number;
  xCg: number; margem: number; xCgMin: number; xCgMax: number;
}

/** Rótulo e unidade de cada número (a tela mostra daqui; `NumerosAssistente` sem unidade não compila). */
export const GRANDEZAS: Readonly<Record<keyof NumerosAssistente, { rotulo: string; unidade: string; casas: number }>> = {
  rho: { rotulo: "Densidade do ar", unidade: "kg/m³", casas: 3 },
  peso: { rotulo: "Peso", unidade: "N", casas: 2 },
  clMaxPerfil: { rotulo: "Cl máximo do perfil", unidade: "", casas: 2 },
  clMaxAsa: { rotulo: "CL máximo da asa", unidade: "", casas: 2 },
  vEstol: { rotulo: "Velocidade de estol", unidade: "m/s", casas: 1 },
  area: { rotulo: "Área da asa", unidade: "dm²", casas: 1 },
  envergadura: { rotulo: "Envergadura", unidade: "mm", casas: 0 },
  alongamento: { rotulo: "Alongamento", unidade: "", casas: 1 },
  cordaRaiz: { rotulo: "Corda da raiz", unidade: "mm", casas: 0 },
  cordaPonta: { rotulo: "Corda da ponta", unidade: "mm", casas: 0 },
  cordaMedia: { rotulo: "Corda média aerodinâmica", unidade: "mm", casas: 0 },
  xCordaMedia: { rotulo: "Ataque da corda média (x)", unidade: "mm", casas: 0 },
  zCordaMedia: { rotulo: "Corda média, distância do centro (z)", unidade: "mm", casas: 0 },
  cargaAlar: { rotulo: "Carga alar", unidade: "g/dm²", casas: 0 },
  reEstol: { rotulo: "Reynolds no estol", unidade: "", casas: 0 },
  reCruzeiro: { rotulo: "Reynolds no cruzeiro", unidade: "", casas: 0 },
  mach: { rotulo: "Mach no cruzeiro", unidade: "", casas: 3 },
  clCruzeiro: { rotulo: "CL de cruzeiro", unidade: "", casas: 2 },
  cdInduzido: { rotulo: "CD induzido no cruzeiro", unidade: "", casas: 4 },
  arrastoInduzido: { rotulo: "Arrasto induzido no cruzeiro", unidade: "N", casas: 2 },
  areaH: { rotulo: "Área do estabilizador", unidade: "dm²", casas: 1 },
  areaV: { rotulo: "Área da deriva", unidade: "dm²", casas: 1 },
  bracoH: { rotulo: "Braço do estabilizador", unidade: "mm", casas: 0 },
  bracoV: { rotulo: "Braço da deriva", unidade: "mm", casas: 0 },
  vh: { rotulo: "Volume de cauda horizontal", unidade: "", casas: 2 },
  vv: { rotulo: "Volume de cauda vertical", unidade: "", casas: 3 },
  aAsa: { rotulo: "Inclinação da asa", unidade: "/rad", casas: 2 },
  aCauda: { rotulo: "Inclinação do estabilizador", unidade: "/rad", casas: 2 },
  deflexao: { rotulo: "Deflexão na cauda (dε/dα)", unidade: "", casas: 2 },
  hNeutro: { rotulo: "Ponto neutro (o mais à frente)", unidade: "% da corda média", casas: 1 },
  hNeutroFormula: { rotulo: "Ponto neutro pela fórmula", unidade: "% da corda média", casas: 1 },
  hNeutroMalha: { rotulo: "Ponto neutro pela malha de vórtices", unidade: "% da corda média", casas: 1 },
  xNeutro: { rotulo: "Ponto neutro (x)", unidade: "mm", casas: 0 },
  xCg: { rotulo: "Centro de massa (x)", unidade: "mm", casas: 0 },
  margem: { rotulo: "Margem estática", unidade: "% da corda média", casas: 1 },
  xCgMin: { rotulo: "Centro de massa mais à frente (x)", unidade: "mm", casas: 0 },
  xCgMax: { rotulo: "Centro de massa mais atrás (x)", unidade: "mm", casas: 0 },
};

export type Analise = {
  ok: true;
  numeros: NumerosAssistente;
  /** "recomendado": ninguém informou o centro de massa; `xCg` é onde ele deve ficar para a margem desejada */
  cg: "recomendado" | "informado";
  /** margem ≤ 0 */
  instavel: boolean;
  avisos: string[];
  hipoteses: string[];
} | Recusa;

const xQuarto = (p: ParteAsa) => (p.pose?.x ?? 0) + valoresAsa(p).quartoMedia[0];

/** Asa, estabilizador e deriva prontos para a conta, ou o motivo de não dar. */
function lerPartes(partes: readonly Parte[]): { asa: ParteAsa; h: ParteAsa; v: ParteAsa; avisos: string[] } | string {
  const lista = [...partes], asas = lista.filter((p): p is ParteAsa => p.tipo === "asa");
  const asa = asaPrincipal(lista), [h] = asas.filter((p) => p.papel === "estabilizador"), [v] = asas.filter((p) => p.papel === "deriva");
  if (!asa || !h || !v) return `Falta ${!asa ? "a asa" : !h ? "o estabilizador" : "a deriva"}: a conta é do aeromodelo convencional (asa, estabilizador e deriva).`;
  for (const p of [asa, h, v]) {
    if (p.guiada) return `${p.nome}: guiada por curvas ainda não entra nesta conta; use a tabela de estações.`;
    const erro = conferirTabela(p);
    if (erro) return `${p.nome}: ${erro}`;
  }
  if (!(xQuarto(h) > xQuarto(asa)) || !(xQuarto(v) > xQuarto(asa))) return "A cauda precisa ficar atrás da asa.";
  const outras = asas.filter((p) => p !== asa && (p.papel ?? "asa") === "asa");
  return { asa, h, v, avisos: outras.length ? [`Só ${asa.nome} entrou na conta: ${outras.map((p) => p.nome).join(", ")} ficou de fora.`] : [] };
}

/**
 * `cg.massa` (kg), se vier, é comparada com a massa em voo. `malha` = ponto neutro da malha de vórtices em % da
 * corda média (`conferirPelaMalha(...).hNeutro[1]`): a margem usa o mais à frente entre ele e o da fórmula.
 */
export function analisar(partes: readonly Parte[], c: CondicaoAssistente, cg?: { x: number; massa?: number }, malha?: number): Analise {
  const recusa = (erros: ErrosAssistente): Recusa => ({ ok: false, erros });
  for (const campo of ["massa", "vCruzeiro", "vEstol", "altitude", "temperatura", "oswald", "eta", "margemAlvo"] as const) {
    const erro = erroNoCampo(campo, c[campo]);
    if (erro) return recusa({ [campo]: erro });
  }
  if (!(c.clMaxPerfil > 0 && c.clMaxPerfil < Infinity)) return recusa({ perfilAsa: SEM_CL_MAXIMO });
  if (cg && !Number.isFinite(cg.x)) return recusa({ cg: "O centro de massa não é um número." });
  const lidas = lerPartes(partes);
  if (typeof lidas === "string") return recusa({ partes: lidas });
  const { asa, h, v } = lidas, va = valoresAsa(asa), vh = valoresAsa(h);

  const missao: Missao = { ...c, area: va.area / 1e4, alongamento: va.alongamento, incidencia: asa.incidencia };
  const voo = calcularMissao(missao), volumes = volumesDeCauda([...partes])!;
  const clMaxAsa = FATOR_CL_ASA * c.clMaxPerfil;
  const vEstol = c.vEstol * Math.sqrt(voo.clEstol / clMaxAsa);
  const aAsa = inclinacaoAsa(va.alongamento), aCauda = inclinacaoAsa(vh.alongamento), deflexao = deflexaoNaCauda(aAsa, va.alongamento);
  const hFormula = pontoNeutro({ vh: volumes.vh, aAsa, aCauda, deflexao, eta: c.eta });
  const temMalha = malha !== undefined && Number.isFinite(malha);
  const hn = temMalha ? Math.min(hFormula, malha! / 100) : hFormula;
  const cm = va.cordaMedia, xCordaMedia = xQuarto(asa) - cm / 4, xNeutro = xCordaMedia + hn * cm;
  const comMargem = (m: number) => xNeutro - (m / 100) * cm;
  const xCg = cg ? cg.x : comMargem(c.margemAlvo);
  const numeros: NumerosAssistente = {
    rho: voo.rho, peso: voo.peso, clMaxPerfil: c.clMaxPerfil, clMaxAsa, vEstol,
    area: missao.area, envergadura: va.envergadura, alongamento: va.alongamento,
    cordaRaiz: asa.estacoes[0].corda, cordaPonta: asa.estacoes[asa.estacoes.length - 1].corda,
    cordaMedia: cm, xCordaMedia, zCordaMedia: va.quartoMedia[2], cargaAlar: voo.cargaAlar,
    reEstol: voo.reEstol, reCruzeiro: voo.reCruzeiro, mach: voo.mach,
    clCruzeiro: voo.clCruzeiro, cdInduzido: voo.cdInduzido, arrastoInduzido: (voo.peso * voo.cdInduzido) / voo.clCruzeiro,
    areaH: areaDaParte(h) / 1e4, areaV: areaDaParte(v) / 1e4, bracoH: xQuarto(h) - xQuarto(asa), bracoV: xQuarto(v) - xQuarto(asa),
    vh: volumes.vh, vv: volumes.vv, aAsa, aCauda, deflexao, hNeutro: 100 * hn, xNeutro,
    hNeutroFormula: 100 * hFormula, ...(temMalha ? { hNeutroMalha: malha! } : {}),
    xCg, margem: (100 * (xNeutro - xCg)) / cm, xCgMin: comMargem(MARGEM_FAIXA[1]), xCgMax: comMargem(MARGEM_FAIXA[0]),
  };
  const ruim = (Object.keys(numeros) as (keyof NumerosAssistente)[]).find((k) => !Number.isFinite(numeros[k]));
  if (ruim) return recusa({ partes: `Não foi possível calcular: ${GRANDEZAS[ruim].rotulo.toLowerCase()}.` });

  const avisos = [...lidas.avisos], faixa = `${MARGEM_FAIXA[0]} a ${MARGEM_FAIXA[1]} %`, { margem } = numeros;
  // folga de 1e-9: a margem desejada pode ser o próprio limite da faixa
  const instavel = margem <= 1e-9;
  if (instavel) avisos.push(`Instável: o centro de massa está ${br(xCg - xNeutro, 1)} mm atrás do ponto neutro. Leve massa para a frente até x = ${br(numeros.xCgMax, 0)} mm ou menos, ou aumente o estabilizador.`);
  else if (margem < MARGEM_FAIXA[0] - 1e-9) avisos.push(`Margem estática baixa (${br(margem, 1)} %): o usual é de ${faixa}. Leve massa para a frente.`);
  else if (margem > MARGEM_FAIXA[1] + 1e-9) avisos.push(`Margem estática alta (${br(margem, 1)} %): o usual é de ${faixa}. O nariz fica pesado; leve massa para trás.`);
  if (!cg) avisos.push(`Centro de massa ainda não informado: distribua as massas para ele ficar em x = ${br(xCg, 0)} mm (de ${br(numeros.xCgMin, 0)} a ${br(numeros.xCgMax, 0)} mm).`);
  if (cg?.massa !== undefined && !(Math.abs(cg.massa / c.massa - 1) <= 0.1)) avisos.push(`A massa somada (${br(cg.massa)} kg) difere da massa em voo (${br(c.massa)} kg).`);
  if (vEstol > c.vEstol * 1.01) avisos.push(`Com estas medidas o estol é a ${br(vEstol, 1)} m/s, acima dos ${br(c.vEstol, 1)} m/s pedidos.`);
  if (vEstol >= c.vCruzeiro) avisos.push("A asa estola antes de chegar à velocidade de cruzeiro: aumente a área.");
  avisos.push(...avisosDaMissao({ ...missao, vEstol }));
  for (const [nome, valor, [de, ate]] of [["horizontal", volumes.vh, VOLUME_CAUDA.faixaVh], ["vertical", volumes.vv, VOLUME_CAUDA.faixaVv]] as const) {
    if (valor < de - 5e-4 || valor > ate + 5e-4) avisos.push(`Volume de cauda ${nome} de ${br(valor, 3)}: o usual em aeromodelos é de ${br(de)} a ${br(ate)}.`);
  }
  if (va.alongamento < ASA_ASSISTENTE.alongamentoBaixo) avisos.push(`Alongamento baixo (${br(va.alongamento, 1)}): o arrasto induzido cresce e a conta da cauda perde precisão.`);
  if (!simetrico(v)) avisos.push(`${v.nome}: o perfil não é simétrico e a deriva puxaria para um lado.`);
  return { ok: true, numeros, cg: cg ? "informado" : "recomendado", instavel, avisos, hipoteses: hipoteses(c, temMalha) };
}

/** Linha média a até 0,1 % da corda (o critério do §4.4), em todos os perfis da parte. */
const simetrico = (p: ParteAsa) => p.perfis.every((q) => q.extradorso.every(([, y], i) => Math.abs(y + (q.intradorso[i]?.[1] ?? -y)) / 2 <= TOL_SIMETRICO));

const hipoteses = (c: CondicaoAssistente, comMalha: boolean): string[] => [
  `Ar seco a ${br(c.temperatura)} °C e ${br(c.altitude)} m de altitude; g = ${br(GRAVIDADE)} m/s².`,
  `CL máximo da asa = ${br(FATOR_CL_ASA)} do Cl máximo do perfil, sem flape.`,
  "Toda a sustentação na asa; voo nivelado e sem compressibilidade.",
  `Fator de Oswald ${br(c.oswald)} e eficiência da cauda ${br(c.eta)}, os dois editáveis.`,
  "Centro aerodinâmico da asa e da cauda a 25 % da corda média; perfis com 2π por radiano.",
  comMalha
    ? "Margem pelo ponto neutro mais à frente entre a fórmula fechada e a malha de vórtices (que não vê a perda de pressão na cauda)."
    : "Ponto neutro pela fórmula fechada: a malha de vórtices o põe de 2 a 5 % da corda mais à frente com alongamento de 6 a 10 (menos margem).",
  "A fuselagem e a hélice não entram no ponto neutro: na prática ele costuma ficar mais à frente, e a margem real é menor.",
];

// ---------- dimensionamento ----------

const SEM_CL_MAXIMO = "O perfil da asa não tem Cl máximo na polar: escolha outro perfil.";

/** Polar do perfil da asa perto do Reynolds do estol (`PolarCalculada` serve). */
export interface PolarDoEstol {
  resumo: Pick<ResumoPolar, "clMax">;
  polar?: { re: number | null; avisos: string[] };
}

export type Dimensionamento = (Extract<Analise, { ok: true }> & {
  /** fuselagem, asa, estabilizador e deriva; sem `id` nem `aeronave`, como em `partesDoModelo` */
  partes: Parte[];
  /** para chamar `analisar` depois que uma parte mudar */
  condicao: CondicaoAssistente;
}) | Recusa;

type Validas = Record<CampoAssistente, number>;
interface Planta {
  /** mm², inteira */
  area: number;
  /** mm */
  envergadura: number;
  alongamento: number;
}

/** Área pelo estol; envergadura pelo alongamento desejado, até a máxima (em mm inteiros, para baixo). */
function plantaPeloEstol(e: Validas, clMaxPerfil: number): Planta {
  const area = 1e4 * areaPeloEstol(e, FATOR_CL_ASA * clMaxPerfil);
  const envergadura = Math.floor(Math.min(e.envergaduraMax, Math.sqrt(e.alongamento * area)) + 1e-9);
  return { area, envergadura, alongamento: envergadura ** 2 / area };
}

function recusaDaPlanta(e: Validas, p: Planta): ErrosAssistente | null {
  const min = ASA_ASSISTENTE.alongamentoMinimo, { max } = CAMPOS_MISSAO.area;
  if (p.area > max * 1e4) return { vEstol: `A asa precisaria de ${br(p.area / 1e4, 0)} dm² (o limite é ${max} dm²): aumente a velocidade de estol ou reduza a massa.` };
  if (e.envergaduraMax ** 2 / p.area < min) {
    const cabe = e.envergaduraMax ** 2 / min, vs = Math.ceil(10 * e.vEstol * Math.sqrt(p.area / cabe)) / 10;
    const saidas = [
      `envergadura de ${br(Math.ceil(Math.sqrt(min * p.area)), 0)} mm ou mais`,
      ...(vs < e.vCruzeiro ? [`estol a ${br(vs, 1)} m/s ou mais`] : []),
      `massa de até ${br(Math.floor((100 * e.massa * cabe) / p.area) / 100)} kg`,
    ];
    return { envergaduraMax: `Envergadura pequena demais para esta massa: a asa precisa de ${br(p.area / 1e4, 1)} dm² e ficaria com alongamento ${br(e.envergaduraMax ** 2 / p.area, 1)} (o mínimo é ${min}). Serve, aproximadamente: ${saidas.join("; ou ")}.` };
  }
  const { min: menor } = CAMPOS_MISSAO.area;
  if (p.area < menor * 1e4) return { vEstol: `A asa sairia com só ${br(p.area / 1e4, 1)} dm² (o mínimo é ${menor} dm²): diminua a velocidade de estol.` };
  return null;
}

/** Medidas e partes. Nunca lança: entrada impossível volta em `erros`, no campo que resolve. */
export function dimensionar(e: EntradasAssistente, polar: PolarDoEstol): Dimensionamento {
  const erros = validarEntradas(e);
  if (erros) return { ok: false, erros };
  const v = e as EntradasAssistente & Validas, clMax = polar.resumo.clMax;
  if (!clMax || !(clMax.cl > 0 && clMax.cl < Infinity)) return { ok: false, erros: { perfilAsa: SEM_CL_MAXIMO } };
  const p = plantaPeloEstol(v, clMax.cl), recusa = recusaDaPlanta(v, p);
  if (recusa) return { ok: false, erros: recusa };

  const cordaRaiz = (2 * p.area) / (p.envergadura * (1 + ASA_ASSISTENTE.afilamento));
  const partes = partesDoModelo("convencional", {
    envergadura: p.envergadura, cordaRaiz, cordaPonta: cordaRaiz * ASA_ASSISTENTE.afilamento, volume: { vh: v.vh, vv: v.vv },
  });
  for (const parte of partes) {
    if (parte.tipo !== "asa") continue;
    const perfil = parte.papel === "asa" ? e.perfilAsa : e.perfilCauda;
    if (perfil) parte.estacoes.forEach((_, i) => usarPerfil(parte, i, perfil));
    if (parte.papel === "asa") parte.incidencia = v.incidencia;
  }
  const { massa, vCruzeiro, vEstol, altitude, temperatura, oswald, eta, margemAlvo } = v;
  const condicao: CondicaoAssistente = { massa, vCruzeiro, vEstol, altitude, temperatura, oswald, eta, margemAlvo, clMaxPerfil: clMax.cl };
  const r = analisar(partes, condicao);
  if (!r.ok) return r;

  const avisos = [...r.avisos];
  if (p.alongamento < v.alongamento * 0.98) avisos.push(`A envergadura máxima limitou a asa: alongamento ${br(p.alongamento, 1)} em vez de ${br(v.alongamento, 1)}.`);
  if (clMax.noLimite) avisos.push("O estol do perfil não apareceu na polar: o Cl máximo é uma estimativa, e a área pode faltar. Escolha outro perfil ou uma velocidade de estol menor, que dá mais área.");
  const re = polar.polar?.re;
  if (re && Math.abs(re / r.numeros.reEstol - 1) > 0.1) avisos.push(`A polar é de Reynolds ${br(re, 0)} e a asa estola a ${br(r.numeros.reEstol, 0)}: recalcule a polar.`);
  avisos.push(...(polar.polar?.avisos ?? []).filter((a) => !avisos.includes(a)));
  return { ...r, avisos, partes, condicao };
}

export const perfilAsaPadrao = () => perfilNaca("2412");

/**
 * Pede a polar no Reynolds do estol, dimensiona e repete até a corda assentar (a corda depende do Cl máximo, que
 * depende dela). `MotorPolares.polar` serve de `polarDe`. Falha da polar (sem pesos, perfil ruim) volta em `perfilAsa`.
 */
export async function dimensionarComPolares(
  e: EntradasAssistente, polarDe: (perfil: PerfilLados, c: { re: number; mach: number }) => Promise<PolarDoEstol> | PolarDoEstol,
): Promise<Dimensionamento> {
  const erros = validarEntradas(e);
  if (erros) return { ok: false, erros };
  const v = e as EntradasAssistente & Validas, perfil = e.perfilAsa ?? perfilAsaPadrao();
  // corda média geométrica, como em `calcularMissao`
  const vooNoEstol = (cl: number) => {
    const p = plantaPeloEstol(v, cl);
    return numerosDeVoo({ cordaMm: p.area / p.envergadura, velocidade: v.vEstol, altitude: v.altitude, temperatura: v.temperatura });
  };
  let voo = vooNoEstol(1.2), pior: PolarDoEstol | null = null;
  for (let i = 0; i < 10; i++) {
    if (!voo || !(voo.re >= 1000)) return { ok: false, erros: { perfilAsa: "O Reynolds no estol é baixo demais para calcular a polar." } };
    let p: PolarDoEstol;
    try {
      p = await polarDe(perfil, voo);
    } catch (x) {
      return { ok: false, erros: { perfilAsa: `Não foi possível calcular a polar do perfil da asa: ${(x as Error)?.message ?? x}` } };
    }
    const cl = p.resumo.clMax?.cl;
    if (!(cl! > 0 && cl! < Infinity)) return { ok: false, erros: { perfilAsa: SEM_CL_MAXIMO } };
    const novo = vooNoEstol(cl!);
    if (novo && Math.abs(novo.re / voo.re - 1) < 0.01) return dimensionar(e, p);
    // nas últimas voltas guarda a de menor Cl máximo: se oscilar, sobra área em vez de faltar
    if (i >= 6 && !(pior && pior.resumo.clMax!.cl <= cl!)) pior = p;
    voo = novo;
  }
  const r = dimensionar(e, pior!);
  if (r.ok) r.avisos.push("O Cl máximo do perfil muda muito perto deste Reynolds: foi usado o menor valor encontrado.");
  return r;
}

// ---------- conferência pela malha de vórtices ----------

export interface ComparacaoMalha {
  /** por radiano: fórmula e malha */
  aAsa: [number, number];
  /** CD induzido no CL de cruzeiro. A malha não tem viscosidade: compare com a fórmula em e = 1 */
  cdInduzido: [number, number];
  /** % da corda média, com η = 1 nos dois (a malha não vê a perda de pressão na cauda) */
  hNeutro: [number, number];
  /** fator de Oswald da asa sozinha na malha (sem viscosidade) */
  oswaldMalha: number;
}

/** Asa sozinha e asa + estabilizador na malha de vórtices, sem fuselagem. Centenas de ms: chamar em Worker na tela. */
export function conferirPelaMalha(partes: readonly Parte[], c: CondicaoAssistente): ComparacaoMalha {
  const a = analisar(partes, c), lidas = lerPartes(partes);
  if (!a.ok || typeof lidas === "string") throw new ErroAerofolio(a.ok ? String(lidas) : Object.values(a.erros)[0]!);
  const n = a.numeros, naAeronave = (p: ParteAsa) => ({ ...superficieDaAsa(p), nome: p.nome, origem: [p.pose?.x ?? 0, p.pose?.y ?? 0, p.pose?.z ?? 0] as [number, number, number] });
  const asa = naAeronave(lidas.asa), sozinha = malhaVortices({ superficies: [asa], simetria: true, mach: n.mach });
  // ângulo do CL de cruzeiro: a curva é quase reta
  const r0 = resolverVortices(sozinha, 0), alfa = ((n.clCruzeiro - r0.CL) / r0.CLalfa) * (180 / Math.PI);
  const r = resolverVortices(sozinha, alfa);
  const todas = resolverVortices(malhaVortices({ superficies: [asa, naAeronave(lidas.h)], simetria: true, mach: n.mach }), alfa);
  if (todas.pontoNeutro === null || !r.oswald) throw new ErroAerofolio("A malha de vórtices não deu o ponto neutro.");
  return {
    aAsa: [n.aAsa, r.CLalfa],
    cdInduzido: [n.clCruzeiro ** 2 / (Math.PI * n.alongamento), r.CDi],
    hNeutro: [100 * pontoNeutro({ ...n, eta: 1 }), (100 * (todas.pontoNeutro - n.xCordaMedia)) / n.cordaMedia],
    oswaldMalha: r.oswald,
  };
}
