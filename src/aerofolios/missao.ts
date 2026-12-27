// Aerofólios — escolha do perfil pela missão (puro, F6c-1): entradas e validação, conta de voo, cortes, nota, frase do
// motivo e o que mudar quando nenhum perfil passa. Especificação: docs/funcional/perfil-por-missao.md.
// "Pré-dimensionamento": corda média, asa sem flape, seção no CL da asa. Não calcula polares: quem chama (Worker, F6c-2)
// entrega as do Re do estol e as do Re do cruzeiro, com α da corda. As calculadas já vêm assim; as importadas não entram.

import { propriedadesAr } from "../comum/ar";
import { comoNaTela } from "./filtros";
import { CONFIANCA_BAIXA, interpolar, MACH_MAXIMO, RE_BAIXO, type CurvasPolar, type ResumoPolar } from "./polar";
import { CONDICAO_PADRAO, numerosDeVoo } from "./voo";

export const GRAVIDADE = 9.80665;
/** Cl máximo da asa ÷ Cl máximo do perfil */
export const FATOR_CL_ASA = 0.9;
/** abaixo disto o resultado serve só como triagem */
export const RE_TRIAGEM = 20_000;
/** desvio do ajuste da forma (÷ corda) acima do qual o perfil leva o selo "forma aproximada" */
export const DESVIO_FORMA = 0.005;

// ---------- entradas ----------

/** Condição de voo e asa. O Assistente de aeronave (F7) reaproveita. */
export interface Missao {
  /** kg */
  massa: number;
  /** m/s */
  vCruzeiro: number;
  /** m/s */
  vEstol: number;
  /** dm² */
  area: number;
  alongamento: number;
  /** °C */
  temperatura: number;
  /** m */
  altitude: number;
  /** incidência da asa, graus */
  incidencia: number;
  /** fator de Oswald */
  oswald: number;
}

export interface LimitesMissao {
  /** ângulo máximo do nariz na velocidade de estol, graus */
  narizMax: number;
  /** % da corda; 0 = desligado */
  espessuraMin: number;
  /** bordo de fuga original, mm na corda média; 0 = desligado */
  bordoFugaMin: number;
}

export type Criterio = "arrasto" | "estol" | "momento" | "estrutura";
export type Pesos = Record<Criterio, number>;

export const CRITERIOS: readonly Criterio[] = ["arrasto", "estol", "momento", "estrutura"];

export const CONJUNTOS_PESOS: readonly { id: string; rotulo: string; pesos: Readonly<Pesos> }[] = [
  { id: "equilibrado", rotulo: "Equilibrado", pesos: { arrasto: 50, estol: 30, momento: 10, estrutura: 10 } },
  { id: "treinador", rotulo: "Treinador", pesos: { arrasto: 25, estol: 50, momento: 10, estrutura: 15 } },
  { id: "planador", rotulo: "Planador", pesos: { arrasto: 65, estol: 20, momento: 10, estrutura: 5 } },
];

export type CampoMissao = keyof Missao | keyof LimitesMissao;

export interface DefinicaoCampo {
  rotulo: string;
  unidade: string;
  /** null = começa vazio */
  inicial: number | null;
  min: number;
  max: number;
}

export const CAMPOS_MISSAO: Readonly<Record<CampoMissao, DefinicaoCampo>> = {
  massa: { rotulo: "Massa em voo", unidade: "kg", inicial: null, min: 0.05, max: 25 },
  vCruzeiro: { rotulo: "Velocidade de cruzeiro", unidade: "m/s", inicial: CONDICAO_PADRAO.velocidade, min: 3, max: 60 },
  vEstol: { rotulo: "Velocidade de estol", unidade: "m/s", inicial: null, min: 2, max: 40 },
  area: { rotulo: "Área da asa", unidade: "dm²", inicial: null, min: 2, max: 500 },
  alongamento: { rotulo: "Alongamento", unidade: "", inicial: 6, min: 2, max: 30 },
  narizMax: { rotulo: "Ângulo máximo do nariz", unidade: "°", inicial: 12, min: 3, max: 25 },
  temperatura: { rotulo: "Temperatura", unidade: "°C", inicial: CONDICAO_PADRAO.temperatura, min: -20, max: 50 },
  altitude: { rotulo: "Altitude", unidade: "m", inicial: CONDICAO_PADRAO.altitude, min: 0, max: 5000 },
  incidencia: { rotulo: "Incidência da asa", unidade: "°", inicial: 0, min: -5, max: 10 },
  oswald: { rotulo: "Fator de Oswald", unidade: "", inicial: 0.8, min: 0.5, max: 1 },
  espessuraMin: { rotulo: "Espessura mínima", unidade: "% da corda", inicial: 7, min: 0, max: 25 },
  bordoFugaMin: { rotulo: "Bordo de fuga mínimo original", unidade: "mm", inicial: 0, min: 0, max: 5 },
};

/** Como sai da tela: null ou NaN = vazio. */
export type EntradasMissao = Record<CampoMissao, number | null>;

export const entradasIniciais = (): EntradasMissao =>
  Object.fromEntries(Object.entries(CAMPOS_MISSAO).map(([k, d]) => [k, d.inicial])) as EntradasMissao;

export type ErrosMissao = Partial<Record<CampoMissao | "pesos", string>>;

export type ValidacaoMissao = { ok: true; missao: Missao; limites: LimitesMissao; pesos: Pesos } | { ok: false; erros: ErrosMissao };

const br = (v: number, max = 2, min = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max }).replace("-", "−");

/** Mensagem de um campo sozinho; null = serve. */
export function erroDoCampo(campo: CampoMissao, valor: number | null | undefined): string | null {
  const { min, max, unidade } = CAMPOS_MISSAO[campo];
  if (valor == null || Number.isNaN(valor)) return "Preencha este campo.";
  return valor >= min && valor <= max ? null : `Use de ${br(min)} a ${br(max)}${unidade === "°" || !unidade ? unidade : ` ${unidade}`}.`;
}

/** Nunca lança: devolve os valores prontos ou uma mensagem por campo. */
export function validarMissao(e: Partial<EntradasMissao>, pesos: Partial<Pesos>): ValidacaoMissao {
  const erros: ErrosMissao = {};
  for (const campo of Object.keys(CAMPOS_MISSAO) as CampoMissao[]) {
    const erro = erroDoCampo(campo, e[campo]);
    if (erro) erros[campo] = erro;
  }
  if (!erros.vEstol && !erros.vCruzeiro && e.vEstol! >= e.vCruzeiro!) erros.vEstol = "A velocidade de estol precisa ser menor que a de cruzeiro.";
  if (CRITERIOS.some((c) => !(pesos[c]! >= 0 && pesos[c]! <= 100))) erros.pesos = "Cada peso vai de 0 a 100.";
  else if (CRITERIOS.every((c) => pesos[c] === 0)) erros.pesos = "Dê peso maior que zero a pelo menos um critério.";
  if (Object.keys(erros).length) return { ok: false, erros };
  const { narizMax, espessuraMin, bordoFugaMin, ...missao } = e as Record<CampoMissao, number>;
  return { ok: true, missao, limites: { narizMax, espessuraMin, bordoFugaMin }, pesos: { ...(pesos as Pesos) } };
}

// ---------- conta de voo (§4) ----------

export interface NumerosMissao {
  /** kg/m³ */
  rho: number;
  /** Pa·s */
  mu: number;
  /** N */
  peso: number;
  /** corda média geométrica, m */
  corda: number;
  /** m */
  envergadura: number;
  /** g/dm² */
  cargaAlar: number;
  reEstol: number;
  reCruzeiro: number;
  /** no cruzeiro */
  mach: number;
  /** CL máximo exigido da asa */
  clEstol: number;
  clCruzeiro: number;
  /** Cl máximo exigido do perfil */
  clPerfil: number;
  /** arrasto induzido no cruzeiro: igual para todos os perfis */
  cdInduzido: number;
}

/** Vale sem polares (mostrada ao vivo na tela). Os valores já vêm de `validarMissao`. */
export function calcularMissao(m: Missao): NumerosMissao {
  const { rho, mu } = propriedadesAr(m.temperatura, m.altitude);
  const s = m.area / 100;
  const peso = m.massa * GRAVIDADE;
  const corda = Math.sqrt(s / m.alongamento);
  const voo = (velocidade: number) => numerosDeVoo({ cordaMm: 1000 * corda, velocidade, altitude: m.altitude, temperatura: m.temperatura })!;
  const cl = (v: number) => (2 * peso) / (rho * v * v * s);
  const cruzeiro = voo(m.vCruzeiro);
  const clEstol = cl(m.vEstol), clCruzeiro = cl(m.vCruzeiro);
  return {
    rho, mu, peso, corda,
    envergadura: Math.sqrt(m.alongamento * s),
    cargaAlar: (1000 * m.massa) / m.area,
    reEstol: voo(m.vEstol).re,
    reCruzeiro: cruzeiro.re,
    mach: cruzeiro.mach,
    clEstol, clCruzeiro,
    clPerfil: clEstol / FATOR_CL_ASA,
    cdInduzido: (clCruzeiro * clCruzeiro) / (Math.PI * m.oswald * m.alongamento),
  };
}

export const CL_ASA_PADRAO = 1;
export const CL_ASA_FAIXA: readonly [number, number] = [0.6, 1.4];

/** Área (dm²) para voar na velocidade de estol com o CL máximo da asa dado. */
export const areaPeloEstol = (m: Pick<Missao, "massa" | "vEstol" | "temperatura" | "altitude">, clMaxAsa = CL_ASA_PADRAO): number =>
  (200 * m.massa * GRAVIDADE) / (propriedadesAr(m.temperatura, m.altitude).rho * m.vEstol ** 2 * clMaxAsa);

/** Área (dm²) pela envergadura (m). */
export const areaPelaEnvergadura = (envergadura: number, alongamento: number): number => (100 * envergadura * envergadura) / alongamento;

/** Avisos do topo da lista (não impedem o cálculo). */
export function avisosDaMissao(m: Missao, n: NumerosMissao = calcularMissao(m)): string[] {
  const avisos: string[] = [];
  if (m.vCruzeiro < 1.3 * m.vEstol) avisos.push("Cruzeiro muito perto do estol: o usual é voar a pelo menos 1,3 vez a velocidade de estol.");
  if (n.reEstol < RE_BAIXO) avisos.push(`Reynolds muito baixo: a ordem pode não se confirmar no voo.${n.reEstol < RE_TRIAGEM ? " Use o resultado só como triagem." : ""}`);
  if (n.mach > MACH_MAXIMO) avisos.push("Mach acima de 0,3: a estimativa não considera a compressibilidade do ar.");
  return avisos;
}

// ---------- leitura das polares ----------

/** Um item de `ResultadoVarredura` (polar.ts) serve direto. */
export type ResultadoPolar = { resumo: ResumoPolar; curvas: CurvasPolar } | { erro: string };

export interface CandidatoMissao {
  id: string;
  nome: string;
  /** % da corda (`Grandezas`) */
  espessura: number;
  /** % da corda (`Grandezas`) */
  bordoFuga: number;
  /** desvio do ajuste da forma, ÷ corda (`AjusteKulfan.erro`) */
  desvioForma?: number;
  /** polar no Re do estol e no do cruzeiro; ausente = ainda não calculada */
  estol?: ResultadoPolar;
  cruzeiro?: ResultadoPolar;
}

/**
 * α (graus) em que o Cl chega a `alvo` pela primeira vez, subindo de Cl = 0 até o estol. null = não chega. O alvo
 * entre o maior ponto lido e o pico da parábola (`clMax`) também não é lido; com a folga de 10 % isso não acontece.
 */
export function alfaNoCl({ alfa, cl }: CurvasPolar, r: ResumoPolar, alvo: number): number | null {
  if (!r.clMax || alvo > r.clMax.cl) return null;
  const zero = r.alfaClZero;
  let a0 = zero ?? alfa[0], c0 = zero === null ? cl[0] : 0;
  if (alvo <= c0) return alvo === c0 ? a0 : null;
  for (let i = 0; i < alfa.length; i++) {
    if (alfa[i] <= a0) continue;
    if (cl[i] >= alvo) return a0 + ((alfa[i] - a0) * (alvo - c0)) / (cl[i] - c0);
    if (alfa[i] > r.clMax.alfa) return null;
    [a0, c0] = [alfa[i], cl[i]];
  }
  return null;
}

/** Ângulo do nariz (graus) voando nivelado com o CL dado: α do perfil + induzido − incidência. */
const nariz = (alfa2D: number, cl: number, m: Missao) => alfa2D + ((180 / Math.PI) * cl) / (Math.PI * m.oswald * m.alongamento) - m.incidencia;

// ---------- cortes, nota e frase (§5) ----------

export type Corte = "espessura" | "bordoFuga" | "semPolar" | "estol" | "nariz" | "cruzeiro";
/** na ordem em que são aplicados */
export const CORTES: readonly Corte[] = ["espessura", "bordoFuga", "semPolar", "estol", "nariz", "cruzeiro"];

export interface PerfilAprovado {
  id: string;
  nome: string;
  /** posição, a partir de 1 */
  posicao: number;
  /** 0 a 100; mostrar sem casas */
  nota: number;
  /** cada critério de 0 a 1 */
  n: Record<Criterio, number>;
  espessura: number;
  /** Cl máximo do perfil no Re do estol. `clMaxPiso`: a polar não tem pico; o valor (e a folga) é a estimativa segura de `ResumoPolar`. */
  clMax: number;
  clMaxPiso: boolean;
  /** 0,22 = 22 % */
  folgaEstol: number;
  /** graus, na velocidade de estol: ângulo do perfil e do avião */
  alfaPerfil: number;
  anguloNariz: number;
  /** no cruzeiro: do perfil e da asa (perfil + induzido) */
  cd: number;
  cdAsa: number;
  /** N */
  arrastoAsa: number;
  /** só da asa (otimista) */
  eficienciaAsa: number;
  cm: number;
  /** 0 a 1; o menor entre o cruzeiro e o Cl máximo */
  confianca: number;
  confiancaBaixa: boolean;
  formaAproximada: boolean;
  motivo: string;
}

export interface Sugestao {
  corte: Corte;
  quantos: number;
  texto: string;
  /** cada um é uma alternativa que o botão aplica; já arredondado para o lado que aprova */
  valores: { campo: CampoMissao; valor: number }[];
}

export interface SelecaoMissao {
  numeros: NumerosMissao;
  avisos: string[];
  total: number;
  cortes: Record<Corte, number>;
  /** todos, do melhor para o pior (a tela mostra 10 de cada vez) */
  aprovados: PerfilAprovado[];
  /** ids que passaram até aqui e esperam a polar daquele Reynolds. Os dois vazios = seleção completa. */
  faltam: { estol: string[]; cruzeiro: string[] };
  /** só com a seleção completa e sem aprovados: do corte que mais tirou ao que menos tirou */
  sugestoes: Sugestao[];
}

const de0a1 = (v: number) => Math.min(1, Math.max(0, v));
const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

type SemOrdem = Omit<PerfilAprovado, "posicao" | "nota" | "n" | "motivo">;

/** "X % acima do menor", sem mostrar 0 % para quem não é o menor. */
function acimaDoMenor(n: number): string {
  const x = 100 * (1 / n - 1);
  return `arrasto ${x < 0.5 ? "menos de 1" : br(x, 0)} % acima do menor`;
}

const FORTE: Record<Criterio, (p: SemOrdem, n: number) => string> = {
  arrasto: (_, n) => (n === 1 ? "o menor arrasto no cruzeiro" : acimaDoMenor(n)),
  estol: (p) => `estol com ${br(100 * p.folgaEstol, 0)} % de folga`,
  momento: (p) => `momento baixo (Cm ${br(p.cm, 3, 3)})`,
  estrutura: (p) => `espesso (${br(p.espessura, 1)} %), bom para a longarina`,
};
const RESSALVA: Record<Criterio, (p: SemOrdem, n: number) => string> = {
  arrasto: (_, n) => acimaDoMenor(n),
  estol: (p) => `pouca folga de estol (${br(100 * p.folgaEstol, 0)} %)`,
  momento: (p) => `pede mais do estabilizador (Cm ${br(p.cm, 3, 3)})`,
  estrutura: (p) => `fino (${br(p.espessura, 1)} %), longarina apertada`,
};

/** Até dois pontos fortes (n ≥ 0,5, peso > 0) e a ressalva (menor n, se < 0,5). */
function motivo(p: SemOrdem, n: Record<Criterio, number>, pesos: Pesos): string {
  const fortes = CRITERIOS.filter((c) => pesos[c] > 0 && n[c] >= 0.5)
    .sort((a, b) => n[b] - n[a] || pesos[b] - pesos[a])
    .slice(0, 2)
    .map((c) => FORTE[c](p, n[c]));
  const pior = CRITERIOS.reduce((a, b) => (n[b] < n[a] ? b : a));
  const partes = fortes.length ? [fortes.join(fortes[0].includes(",") ? ", e " : " e ")] : [];
  if (n[pior] < 0.5) partes.push(RESSALVA[pior](p, n[pior]));
  return `${maiuscula(partes.join("; "))}${p.confiancaBaixa ? " (estimativa incerta neste Re)" : ""}.`;
}

/** Nota decrescente; diferença < 0,05 para o primeiro do grupo é empate: menor Cd, depois o nome. */
function ordenar<T extends { nota: number; cd: number; nome: string }>(itens: T[]): T[] {
  const porNome = new Intl.Collator("pt-BR", { numeric: true });
  const lista = [...itens].sort((a, b) => b.nota - a.nota);
  const saida: T[] = [];
  for (let i = 0; i < lista.length; ) {
    let j = i + 1;
    while (j < lista.length && lista[i].nota - lista[j].nota < 0.05) j++;
    saida.push(...lista.slice(i, j).sort((a, b) => a.cd - b.cd || porNome.compare(a.nome, b.nome)));
    i = j;
  }
  return saida;
}

type Polares = { resumo: ResumoPolar; curvas: CurvasPolar };

/**
 * Corta, dá nota e ordena. Recebe valores já validados. Pode ser chamada quantas vezes for preciso com o que já se
 * tem de polares: `faltam` diz o que calcular (primeiro o estol, depois o cruzeiro de quem passou nele). Mudar só
 * pesos ou limites usa as mesmas polares; afrouxar um limite pode trazer de volta perfis que ainda não as têm.
 */
export function selecionarPerfis(m: Missao, limites: LimitesMissao, pesos: Pesos, candidatos: readonly CandidatoMissao[]): SelecaoMissao {
  const numeros = calcularMissao(m);
  const { clEstol, clCruzeiro, cdInduzido, corda } = numeros;
  const cortes = Object.fromEntries(CORTES.map((c) => [c, 0])) as Record<Corte, number>;
  const faltam: SelecaoMissao["faltam"] = { estol: [], cruzeiro: [] };
  const passaram: SemOrdem[] = [];
  // o que as sugestões precisam dos cortados
  const doEstol: Polares[] = [];
  let maisEspesso = 0, maiorFuga = 0, menorNariz = Infinity;

  const avaliar = (c: CandidatoMissao): Corte | SemOrdem | null => {
    const espessura = comoNaTela(c.espessura);
    if (espessura < limites.espessuraMin - 1e-9) {
      maisEspesso = Math.max(maisEspesso, espessura);
      return "espessura";
    }
    const fuga = 10 * c.bordoFuga * corda; // % da corda em m → mm
    if (limites.bordoFugaMin > 0 && fuga < limites.bordoFugaMin - 1e-9) {
      maiorFuga = Math.max(maiorFuga, fuga);
      return "bordoFuga";
    }
    const e = c.estol;
    if (!e) return faltam.estol.push(c.id), null;
    if ("erro" in e || !e.resumo.clMax) return "semPolar";
    const { cl: clMax, alfa: alfaMax, noLimite } = e.resumo.clMax;
    if (FATOR_CL_ASA * clMax < clEstol * (1 - 1e-9)) {
      doEstol.push(e);
      return "estol";
    }
    const alfaPerfil = alfaNoCl(e.curvas, e.resumo, clEstol);
    if (alfaPerfil === null) return "semPolar";
    const anguloNariz = nariz(alfaPerfil, clEstol, m);
    if (anguloNariz > limites.narizMax + 1e-9) {
      menorNariz = Math.min(menorNariz, anguloNariz);
      return "nariz";
    }
    const v = c.cruzeiro;
    if (!v) return faltam.cruzeiro.push(c.id), null;
    if ("erro" in v || !v.resumo.clMax) return "semPolar";
    const a = alfaNoCl(v.curvas, v.resumo, clCruzeiro);
    if (a === null) return "cruzeiro";
    const ler = (ys: readonly number[] | null, x: number, p: Polares) => (ys ? interpolar(p.curvas.alfa, ys, x) : null);
    const cd = ler(v.curvas.cd, a, v), cm = ler(v.curvas.cm, a, v);
    const cCruzeiro = ler(v.curvas.confianca, a, v), cEstol = ler(e.curvas.confianca, alfaMax, e);
    if (cd === null || !(cd > 0) || cm === null || cCruzeiro === null || cEstol === null) return "semPolar";
    const cdAsa = cd + cdInduzido, confianca = Math.min(cCruzeiro, cEstol);
    return {
      id: c.id, nome: c.nome, espessura: c.espessura,
      clMax, clMaxPiso: noLimite, folgaEstol: (FATOR_CL_ASA * clMax) / clEstol - 1,
      alfaPerfil, anguloNariz, cd, cdAsa,
      arrastoAsa: (numeros.peso * cdAsa) / clCruzeiro, eficienciaAsa: clCruzeiro / cdAsa,
      cm, confianca, confiancaBaixa: confianca < CONFIANCA_BAIXA, formaAproximada: (c.desvioForma ?? 0) > DESVIO_FORMA,
    };
  };
  for (const c of candidatos) {
    const r = avaliar(c);
    if (typeof r === "string") cortes[r]++;
    else if (r) passaram.push(r);
  }

  const cdMin = passaram.reduce((v, p) => Math.min(v, p.cd), Infinity);
  const somaPesos = CRITERIOS.reduce((s, c) => s + pesos[c], 0);
  const comNota = passaram.map((p) => {
    const n: Record<Criterio, number> = {
      arrasto: cdMin / p.cd,
      estol: de0a1(p.folgaEstol / 0.3),
      momento: de0a1(1 - Math.abs(p.cm) / 0.15),
      estrutura: de0a1((p.espessura - 6) / 9),
    };
    const fator = 0.7 + 0.3 * de0a1(p.confianca / CONFIANCA_BAIXA);
    return { ...p, n, nota: (100 * fator * CRITERIOS.reduce((s, c) => s + pesos[c] * n[c], 0)) / somaPesos, motivo: motivo(p, n, pesos) };
  });
  const completa = !faltam.estol.length && !faltam.cruzeiro.length;
  return {
    numeros, avisos: avisosDaMissao(m, numeros), total: candidatos.length, cortes,
    aprovados: ordenar(comNota).map((p, i) => ({ ...p, posicao: i + 1 })),
    faltam,
    sugestoes: completa && !comNota.length ? sugerir(m, limites, numeros, cortes, { doEstol, maisEspesso, maiorFuga, menorNariz }) : [],
  };
}

// ---------- nenhum perfil passa (§5.4) ----------

/** Maior CL da asa que o perfil aceita: 0,9·Clmáx, ou menos se o ângulo do nariz estourar antes. */
function maiorClAceito({ curvas, resumo }: Polares, m: Missao, narizMax: number): number {
  const passa = (cl: number) => {
    const a = alfaNoCl(curvas, resumo, cl);
    return a !== null && nariz(a, cl, m) <= narizMax;
  };
  const topo = FATOR_CL_ASA * resumo.clMax!.cl;
  if (passa(topo)) return topo;
  // o ângulo só cresce com o CL: bisseção
  let de = 0, ate = topo;
  for (let i = 0; i < 40; i++) {
    const meio = (de + ate) / 2;
    if (passa(meio)) de = meio;
    else ate = meio;
  }
  return de;
}

const paraCima = (v: number, casas: number) => Math.ceil(v * 10 ** casas - 1e-9) / 10 ** casas;
const paraBaixo = (v: number, casas: number) => Math.floor(v * 10 ** casas + 1e-9) / 10 ** casas;

function sugerir(
  m: Missao, limites: LimitesMissao, n: NumerosMissao, cortes: Record<Corte, number>,
  x: { doEstol: Polares[]; maisEspesso: number; maiorFuga: number; menorNariz: number },
): Sugestao[] {
  const cabe = (campo: CampoMissao, valor: number) => erroDoCampo(campo, valor) === null;
  const montar: Record<Corte, () => Omit<Sugestao, "corte" | "quantos">> = {
    espessura: () => ({ texto: `O perfil mais espesso tem ${br(x.maisEspesso, 1)} %. Baixe a espessura mínima para ${br(x.maisEspesso, 1)} %.`, valores: [{ campo: "espessuraMin", valor: x.maisEspesso }] }),
    bordoFuga: () => {
      const valor = paraBaixo(x.maiorFuga, 2);
      return { texto: valor > 0 ? `Baixe o bordo de fuga mínimo para ${br(valor)} mm.` : "Desligue o bordo de fuga mínimo (0 mm).", valores: [{ campo: "bordoFugaMin", valor }] };
    },
    semPolar: () => ({ texto: "A polar destes perfis não pôde ser calculada: confira as coordenadas do catálogo.", valores: [] }),
    estol: () => {
      const cl = x.doEstol.reduce((v, p) => Math.max(v, maiorClAceito(p, m, limites.narizMax)), 0);
      const valores: Sugestao["valores"] = [];
      if (cl > 0) {
        const vEstol = paraCima(m.vEstol * Math.sqrt(n.clEstol / cl), 2), area = paraCima((m.area * n.clEstol) / cl, 1);
        if (cabe("vEstol", vEstol) && vEstol < m.vCruzeiro) valores.push({ campo: "vEstol", valor: vEstol });
        if (cabe("area", area)) valores.push({ campo: "area", valor: area });
      }
      const opcoes = valores.map((v) => (v.campo === "vEstol" ? `Vs ≥ ${br(v.valor)} m/s` : `área ≥ ${br(v.valor)} dm²`));
      return { texto: opcoes.length ? `O melhor perfil aceita ${opcoes.join(" ou ")}.` : "Nenhum perfil sustenta este peso no estol: reduza a massa ou aumente a área e a velocidade de estol.", valores };
    },
    nariz: () => {
      const narizMax = paraCima(x.menorNariz, 1), incidencia = paraCima(m.incidencia + x.menorNariz - limites.narizMax, 1);
      const valores: Sugestao["valores"] = [];
      if (cabe("narizMax", narizMax)) valores.push({ campo: "narizMax", valor: narizMax });
      if (cabe("incidencia", incidencia)) valores.push({ campo: "incidencia", valor: incidencia });
      return { texto: `O menor ângulo encontrado é ${br(narizMax, 1)}°. ${valores.length ? "Aumente o limite ou a incidência." : "Aumente a área ou a velocidade de estol."}`, valores };
    },
    cruzeiro: () => ({ texto: "A polar não chega ao CL de cruzeiro: aumente a velocidade de cruzeiro ou a área.", valores: [] }),
  };
  return CORTES.filter((c) => cortes[c] > 0)
    .sort((a, b) => cortes[b] - cortes[a])
    .map((corte) => ({ corte, quantos: cortes[corte], ...montar[corte]() }));
}
