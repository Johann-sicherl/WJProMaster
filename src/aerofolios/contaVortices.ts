// Malha de vórtices — o que a tela pede ao motor (puro, sem DOM): asas da peça → superfícies, condição de voo,
// ângulo para um CL desejado, curva em ângulo e forças em newton. Roda no Worker (src/aerofolios/vorticesWorker.ts).
// O motor é src/aerofolios/vortices.ts; docs/funcional/aerofolios.md §13.

import type { ParamAsa, Vec3 } from "../model";
import { propriedadesAr } from "../comum/ar";
import type { AsaGuiada } from "./asa";
import { ErroAerofolio } from "./curva";
import {
  giroTotal, MACH_MAXIMO, malhaVortices, resolverVortices, superficieDaAsa,
  type ConfigVortices, type MalhaVortices, type ResultadoVortices, type SuperficieVortices,
} from "./vortices";
import { CONDICAO_PADRAO } from "./voo";

export interface AsaParaConta {
  nome: string;
  param: ParamAsa;
  /** obrigatória quando `param.guiada` */
  guiada?: AsaGuiada;
  /** a tela não conseguiu preparar esta asa (curva guia inválida): o motivo vira o erro da conta */
  recusa?: string;
}

export type MalhaEscolhida = "normal" | "fina";
export const MALHAS: Record<MalhaEscolhida, { nCorda: number; nEnvergadura: number }> = {
  normal: { nCorda: 6, nEnvergadura: 20 },
  fina: { nCorda: 12, nEnvergadura: 40 },
};
/** % da corda: a partir daqui 6 painéis na corda erram o Cm em mais de 4 % (a linha média curva demais entre eles) */
const ARQUEAMENTO_ALTO = 3;
const N_CORDA_ARQUEADO = 12;

/** Maior arqueamento das estações (% da corda), pela linha média que o motor usa. */
function arqueamentoDe({ estacoes }: SuperficieVortices): number {
  return Math.max(0, ...estacoes.map(({ inclinacao: t = [] }) => {
    let y = 0, maior = 0;
    for (let i = 1; i < t.length; i++) {
      y += ((t[i][1] + t[i - 1][1]) / 2) * (t[i][0] - t[i - 1][0]);
      maior = Math.max(maior, Math.abs(y));
    }
    return 100 * maior;
  }));
}

/** Painéis de uma superfície: a malha escolhida, com mais painéis na corda se o perfil é muito arqueado. */
function paineisDe(s: SuperficieVortices, malha: MalhaEscolhida) {
  const { nCorda, nEnvergadura } = MALHAS[malha];
  return { nCorda: arqueamentoDe(s) >= ARQUEAMENTO_ALTO ? Math.max(nCorda, N_CORDA_ARQUEADO) : nCorda, nEnvergadura };
}

export interface EntradaConta {
  /** a primeira é a principal: dá a área, a corda média e a envergadura de referência */
  asas: AsaParaConta[];
  /** meia asa deitada: somar o outro lado (asa inteira e espelhada sempre somam) */
  somarOutroLado: boolean;
  modo: "alfa" | "cl";
  alfa: number;
  cl: number;
  /** m/s */
  velocidade: number;
  /** m */
  altitude: number;
  /** °C; sem ela, `CONDICAO_PADRAO.temperatura` */
  temperatura?: number;
  malha: MalhaEscolhida;
}

/** °C: a altitude vai até 11 000 m, onde a atmosfera padrão tem −56,5 °C */
const TEMPERATURAS = [-60, 60] as const;
/** ângulos da curva (graus) */
export const ANGULOS_CURVA = [-4, -2, 0, 2, 4, 6, 8, 10, 12];
/** com mais painéis que isto a curva sai de 4 em 4 graus (cada ângulo leva segundos no tablet) */
export const PAINEIS_CURVA_CURTA = 800;
/** acima disto a asa de aeromodelo costuma estar perto do estol, que o método não vê */
export const ALFA_ESTOL_PROVAVEL = 12;

export interface SuperficieMontada {
  nome: string;
  vertical: boolean;
}

export interface Montagem {
  config: ConfigVortices;
  superficies: SuperficieMontada[];
  /** de cada superfície, a posição na lista de asas pedida (a deriva sem carga sai da conta) */
  indices: number[];
  avisos: string[];
}

const graus = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

const giroDa = (p: ParamAsa) => giroTotal({ vertical: p.vertical, giro: p.pose?.giro });

/** Meia asa deitada ou inclinada, sem espelho: a tela pergunta se soma o outro lado. */
export const ehMeiaAsa = (p: ParamAsa) => giroDa(p) % 180 !== 90 && !p.inteira && !p.espelhar;

function superficie(a: AsaParaConta): { s: SuperficieVortices; origem: Vec3; vertical: boolean } {
  const p = a.param;
  if (a.recusa) throw new ErroAerofolio(`${a.nome}: ${a.recusa}`);
  if (p.guiada && !a.guiada) throw new ErroAerofolio(`${a.nome}: a asa guiada por curvas ainda não entra na conta por aqui.`);
  const giro = giroDa(p), vertical = giro % 180 === 90;
  if (p.inteira && giro % 90) throw new ErroAerofolio(`${a.nome}: é uma asa inteira girada ${graus(p.pose?.giro ?? 0)}°, com um lado para cima e o outro para baixo, e a conta só vale com os dois lados iguais. Para a cauda em V, desligue Asa inteira e ligue Espelhar.`);
  const origem: Vec3 = [p.pose?.x ?? 0, p.pose?.y ?? 0, p.pose?.z ?? 0];
  return { s: { ...superficieDaAsa(p, a.guiada), giro: p.pose?.giro ?? 0, nome: a.nome, origem }, origem, vertical };
}

/** Asas escolhidas → configuração do motor. Lança `ErroAerofolio` com o motivo em português. */
export function montarConfig(asas: AsaParaConta[], somarOutroLado: boolean, mach: number, malha: MalhaEscolhida): Montagem {
  if (!asas.length) throw new ErroAerofolio("Escolha uma asa da peça.");
  const lidas = asas.map((a) => ({ a, ...superficie(a) }));
  if (lidas[0].vertical) throw new ErroAerofolio(`${lidas[0].a.nome}: a deriva não recebe carga sem vento lateral. Escolha uma asa ou um estabilizador como principal.`);
  const simetria = lidas.some(({ a, vertical }) => !vertical && (a.param.inteira || !!a.param.espelhar || somarOutroLado));
  const avisos: string[] = [];
  const usadas = lidas.filter(({ a, origem, vertical }) => {
    if (!simetria || !vertical || a.param.espelhar || Math.abs(origem[2]) > 1e-6) return true;
    avisos.push(`${a.nome}: deriva no plano de simetria, sem carga sem vento lateral; ficou fora da conta.`);
    return false;
  });
  for (const { a, origem, vertical } of usadas) {
    if (simetria && vertical && !a.param.espelhar && Math.abs(origem[2]) > 1e-6) avisos.push(`${a.nome}: fora do plano de simetria, conta nos dois lados.`);
    if (simetria && ehMeiaAsa(a.param)) avisos.push(`${a.nome}: é meia asa na peça; a conta usou os dois lados.`);
    if (a.param.winglet) avisos.push(`${a.nome}: o winglet não entra na conta.`);
    if (a.param.superficies?.some((s) => s.deflexao)) avisos.push(`${a.nome}: a deflexão das superfícies de comando não entra na conta.`);
  }
  if (mach > MACH_MAXIMO) throw new ErroAerofolio(`A velocidade passa de Mach ${String(MACH_MAXIMO).replace(".", ",")}, o limite do método.`);
  return {
    config: { superficies: usadas.map((u) => ({ ...u.s, ...paineisDe(u.s, malha) })), simetria, mach },
    superficies: usadas.map((u) => ({ nome: u.a.nome, vertical: u.vertical })),
    indices: usadas.map((u) => asas.indexOf(u.a)),
    avisos,
  };
}

export interface FaixaTela {
  superficie: number;
  /** posição na envergadura (mm) */
  pos: number;
  cl: number;
  carga: number;
}

/** O ponto pedido pelo usuário. */
export interface PontoEscolhido {
  alfa: number;
  CL: number;
  CDi: number;
  Cm: number;
  CLalfa: number;
  Cmalfa: number;
  oswald: number | null;
  pontoNeutro: number | null;
  /** corda média, área e envergadura de referência (mm, mm²) e ponto do momento */
  area: number;
  corda: number;
  envergadura: number;
  momentoEm: number;
  simetria: boolean;
  mach: number;
  /** densidade usada nas forças (kg/m³) */
  rho: number;
  paineis: number;
  /** força (N) e momento (N·m) na velocidade e altitude pedidas */
  sustentacaoN: number;
  arrastoN: number;
  momentoNm: number;
  superficies: (SuperficieMontada & { CL: number; CDi: number; Cm: number })[];
  faixas: FaixaTela[];
  avisos: string[];
}

export interface PontoCurva {
  alfa: number;
  CL: number;
  CDi: number;
  Cm: number;
}

export type Parcial = { tipo: "escolhido"; ponto: PontoEscolhido } | { tipo: "curva"; ponto: PontoCurva; feitos: number; total: number };

export function conferirVoo({ temperatura = CONDICAO_PADRAO.temperatura, ...e }: Pick<EntradaConta, "velocidade" | "altitude" | "temperatura">): { mach: number; rho: number } {
  if (!(e.velocidade > 0 && e.velocidade < Infinity)) throw new ErroAerofolio("A velocidade precisa ser maior que 0.");
  if (!(e.altitude >= -500 && e.altitude <= 11000)) throw new ErroAerofolio("A altitude vai de −500 a 11 000 m.");
  if (!(temperatura >= TEMPERATURAS[0] && temperatura <= TEMPERATURAS[1])) throw new ErroAerofolio(`A temperatura vai de −${-TEMPERATURAS[0]} a ${TEMPERATURAS[1]} °C.`);
  const ar = propriedadesAr(temperatura, e.altitude);
  return { mach: e.velocidade / ar.som, rho: ar.rho };
}

/** Ângulo que dá o CL pedido: a relação é quase reta, duas correções bastam. */
export function paraCL(m: MalhaVortices, cl: number): ResultadoVortices {
  let r = resolverVortices(m, 0);
  for (let i = 0; i < 4 && Math.abs(r.CL - cl) > 1e-6; i++) {
    const porGrau = (r.CLalfa * Math.PI) / 180;
    if (!(Math.abs(porGrau) > 1e-4)) throw new ErroAerofolio("Com estas superfícies o CL não muda com o ângulo: não há ângulo para o CL pedido.");
    const alfa = r.alfa + (cl - r.CL) / porGrau;
    if (!(Math.abs(alfa) <= 45)) throw new ErroAerofolio(`Para CL ${cl.toLocaleString("pt-BR")} seriam precisos cerca de ${graus(alfa)}°, fora do que o método calcula.`);
    r = resolverVortices(m, alfa);
  }
  return r;
}

/** Calcula o ponto pedido (primeiro) e depois a curva em ângulo, um ponto por vez. */
export function* contaVortices(e: EntradaConta): Generator<Parcial> {
  if (e.modo === "alfa" && !(Math.abs(e.alfa) <= 45)) throw new ErroAerofolio("O ângulo de ataque vai de −45° a 45°.");
  if (e.modo === "cl" && !Number.isFinite(e.cl)) throw new ErroAerofolio("Digite o CL desejado.");
  const { mach, rho } = conferirVoo(e);
  const mont = montarConfig(e.asas, e.somarOutroLado, mach, e.malha);
  const malha = malhaVortices(mont.config);
  const r = e.modo === "cl" ? paraCL(malha, e.cl) : resolverVortices(malha, e.alfa);
  const { area, corda, envergadura, ponto } = r.ref;
  const q = 0.5 * rho * e.velocidade ** 2, S = area / 1e6;
  const avisos = [...mont.avisos, ...r.avisos];
  if (Math.abs(r.alfa) > ALFA_ESTOL_PROVAVEL) avisos.push(`A ${graus(r.alfa)}° a asa real provavelmente já estolou; o método não vê isso.`);
  yield {
    tipo: "escolhido",
    ponto: {
      alfa: r.alfa, CL: r.CL, CDi: r.CDi, Cm: r.Cm, CLalfa: r.CLalfa, Cmalfa: r.Cmalfa, oswald: r.oswald, pontoNeutro: r.pontoNeutro,
      area, corda, envergadura, momentoEm: ponto[0], simetria: !!mont.config.simetria, mach, rho, paineis: malha.paineis,
      sustentacaoN: q * S * r.CL, arrastoN: q * S * r.CDi, momentoNm: q * S * (corda / 1000) * r.Cm,
      superficies: r.superficies.map((s, i) => ({ ...mont.superficies[i], CL: s.CL, CDi: s.CDi, Cm: s.Cm })),
      faixas: r.faixas.map((f) => ({ superficie: f.superficie, pos: mont.superficies[f.superficie].vertical ? f.ponto[1] : Math.abs(f.ponto[2]), cl: f.cl, carga: f.carga })),
      avisos,
    },
  };
  const angulos = malha.paineis > PAINEIS_CURVA_CURTA ? ANGULOS_CURVA.filter((a) => a % 4 === 0) : ANGULOS_CURVA;
  let feitos = 0;
  for (const alfa of angulos) {
    const p = resolverVortices(malha, alfa);
    yield { tipo: "curva", ponto: { alfa, CL: p.CL, CDi: p.CDi, Cm: p.Cm }, feitos: ++feitos, total: angulos.length };
  }
}
