// Aerofólios — polares (puro): curvas do perfil no Reynolds pedido, valores derivados, avisos e a varredura de muitos
// perfis em lotes. "Estimado": a referência da rede é o XFOIL. Serve à tela (F6b), à escolha do perfil (F6c) e à F7.

import { ajustarKulfan, contornoSelig, type AjusteKulfan } from "./kulfan";
import { avaliarRede, type Rede } from "./neuralfoil";
import type { PerfilAero } from "./perfil";

export const NCRIT_PADRAO = 9;
/** abaixo disto o trecho é mostrado como pouco confiável */
export const CONFIANCA_BAIXA = 0.9;
export const RE_BAIXO = 50_000;
export const MACH_MAXIMO = 0.3;
/** patamar: a subida do Cl nos `JANELA_PATAMAR` graus seguintes cai abaixo desta fração da reta da curva */
export const FRACAO_PATAMAR = 0.2;
const JANELA_PATAMAR = 2;
/** comprimento da reta da curva a partir de Cl = 0, graus */
const RETA = 6;
/** curva sem pico (em Re baixo, escoamento já descolado): não se conta com sustentação acima deste ângulo */
export const ALFA_SEM_ESTOL = 12;
/** −12° a 22°, de meio em meio grau */
export const ALFAS_PADRAO: readonly number[] = Array.from({ length: 69 }, (_, i) => -12 + i / 2);
/** −12° a 22°, de grau em grau: varredura de muitos perfis */
export const ALFAS_VARREDURA: readonly number[] = Array.from({ length: 35 }, (_, i) => -12 + i);

/** Uma lista por grandeza, na ordem de `alfa` (graus, crescente). null = o arquivo importado não traz. */
export interface CurvasPolar {
  alfa: number[];
  cl: number[];
  cd: number[];
  /** no ¼ da corda; positivo = nariz para cima */
  cm: number[] | null;
  /** transição no extradorso e no intradorso, fração da corda */
  xtrSup: number[] | null;
  xtrInf: number[] | null;
  /** 0–1; só nas calculadas */
  confianca: number[] | null;
}

export interface Polar {
  origem: "calculada" | "importada";
  nome: string;
  re: number | null;
  ncrit: number | null;
  mach: number | null;
  curvas: CurvasPolar;
  avisos: string[];
}

export interface CondicaoPolar {
  re: number;
  ncrit?: number;
  /** só para o aviso: a rede é incompressível */
  mach?: number;
  alfas?: readonly number[];
}

export interface ResumoPolar {
  /**
   * Cl máximo utilizável: o primeiro pico depois do trecho reto. `noLimite`: não houve pico na faixa de α, e o valor é
   * uma estimativa do lado seguro — o começo do patamar (`patamar`) ou, sem patamar até `ALFA_SEM_ESTOL`, o Cl ali.
   */
  clMax: { cl: number; alfa: number; noLimite: boolean; patamar?: boolean } | null;
  /** graus: o pico ou o começo do patamar; null se nenhum dos dois apareceu na faixa */
  alfaEstol: number | null;
  alfaClZero: number | null;
  melhor: { eficiencia: number; alfa: number; cl: number; cd: number } | null;
  /** por grau, na reta de Cl = 0 a 6° acima */
  dClDalfa: number | null;
  /** Cm no ¼ da corda com Cl = 0 e no α de melhor Cl/Cd */
  cmClZero: number | null;
  cmMelhor: number | null;
}

/** Valor em `x` por interpolação linear; null fora da faixa. `xs` crescente. */
export function interpolar(xs: readonly number[], ys: readonly number[], x: number): number | null {
  const i = xs.findIndex((v) => v >= x);
  if (i < 0 || (i === 0 && xs[0] !== x)) return null;
  if (i === 0) return ys[0];
  return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
}

/** Pico da parábola por três pontos vizinhos (o próprio ponto se ele está na borda ou não é pico). */
function pico(xs: readonly number[], ys: readonly number[], i: number): { x: number; y: number } {
  const ponto = { x: xs[i], y: ys[i] };
  if (i <= 0 || i >= xs.length - 1) return ponto;
  const h1 = xs[i] - xs[i - 1], h2 = xs[i + 1] - xs[i];
  const d1 = (ys[i] - ys[i - 1]) / h1, d2 = (ys[i + 1] - ys[i]) / h2;
  const a = (d2 - d1) / (h1 + h2);
  if (!(a < 0)) return ponto;
  const b = (d1 * h2 + d2 * h1) / (h1 + h2);
  const dx = Math.min(h2, Math.max(-h1, -b / (2 * a)));
  return { x: ponto.x + dx, y: ponto.y + b * dx + a * dx * dx };
}

/** Janela de cerca de 4° com a maior subida média de Cl, em |α| ≤ 10° (na faixa toda se ela não alcançar isso). */
function trechoReto(alfa: readonly number[], cl: readonly number[]): { inicio: number; fim: number; subida: number } {
  const n = alfa.length;
  let melhor = { inicio: 0, fim: n - 1, subida: -Infinity };
  for (const limite of [10, Infinity]) {
    for (let i = 0, j = 1; i < n - 1; i++) {
      while (j < n - 1 && alfa[j] - alfa[i] < 4 - 1e-9) j++;
      if (j <= i) j = i + 1;
      if (Math.abs(alfa[i]) > limite || Math.abs(alfa[j]) > limite || alfa[j] - alfa[i] < Math.min(3, (alfa[n - 1] - alfa[0]) / 2)) continue;
      const subida = (cl[j] - cl[i]) / (alfa[j] - alfa[i]);
      if (subida > melhor.subida) melhor = { inicio: i, fim: j, subida };
    }
    if (melhor.subida > -Infinity) break;
  }
  return melhor;
}

/** Perfil simétrico, visto só pela curva: Cl(−α) = −Cl(α) em toda a faixa comum (até 10°). */
function curvaImpar(alfa: readonly number[], cl: readonly number[]): boolean {
  let pares = 0;
  for (let i = 0; i < alfa.length; i++) {
    if (alfa[i] < 0 || alfa[i] > 10) continue;
    const oposto = interpolar(alfa, cl, -alfa[i]);
    if (oposto === null) continue;
    if (Math.abs(oposto + cl[i]) > 0.002) return false;
    pares++;
  }
  return pares >= 4;
}

export function resumirPolar({ alfa, cl, cd, cm }: CurvasPolar): ResumoPolar {
  const vazio: ResumoPolar = { clMax: null, alfaEstol: null, alfaClZero: null, melhor: null, dClDalfa: null, cmClZero: null, cmMelhor: null };
  const n = alfa.length;
  if (n < 3) return vazio;

  // Trecho reto (escoamento colado): os 4° de maior subida, com |α| até 10°. Tudo parte dele, não de Cl = 0: em
  // perfil muito arqueado o Cl = 0 cai no estol negativo, onde a curva tem degraus que não são o estol de verdade.
  const { inicio: r0, fim: r1, subida } = trechoReto(alfa, cl);

  // Cl = 0: cruzamento subindo mais perto do trecho reto
  let alfaClZero: number | null = null;
  const meio = (alfa[r0] + alfa[r1]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (!(cl[i] <= 0 && cl[i + 1] > 0)) continue;
    const a = alfa[i] - (cl[i] * (alfa[i + 1] - alfa[i])) / (cl[i + 1] - cl[i]);
    if (alfaClZero === null || Math.abs(a - meio) < Math.abs(alfaClZero - meio)) alfaClZero = a;
  }
  // simétrico: em Re baixo o Cl quase não sai de zero perto de 0° e cruza mais de uma vez; o valor é 0
  if (alfaClZero !== null && curvaImpar(alfa, cl)) alfaClZero = 0;
  if (!(subida > 0)) return { ...vazio, alfaClZero };

  // estol: primeiro pico de Cl seguido de queda real (tremor da bolha laminar em Re baixo não conta)
  let m = r1, caiu = false;
  for (let i = r1 + 1; i < n && !caiu; i++) {
    if (cl[i] > cl[m]) m = i;
    else caiu = cl[m] - cl[i] > Math.max(0.01, 0.015 * cl[m]);
  }
  // dCl/dα: reta por mínimos quadrados de Cl = 0 a 6° acima (ou até 2° antes do pico). Não os 4° mais íngremes: em
  // Re baixo eles são o degrau da bolha laminar, não a inclinação da curva.
  const zero = alfaClZero ?? alfa[r0], fimDaReta = zero + RETA;
  const ateOnde = caiu ? Math.min(fimDaReta, alfa[m] - 2) : fimDaReta;
  let naReta = alfa.map((_, i) => i).filter((i) => alfa[i] >= zero - 1e-9 && alfa[i] <= ateOnde + 1e-9);
  if (naReta.length < 3) naReta = alfa.map((_, i) => i).slice(r0, r1 + 1);
  const media = (v: readonly number[]) => naReta.reduce((t, i) => t + v[i], 0) / naReta.length;
  const am = media(alfa), clm = media(cl);
  const dClDalfa = naReta.reduce((t, i) => t + (alfa[i] - am) * (cl[i] - clm), 0) / naReta.reduce((t, i) => t + (alfa[i] - am) ** 2, 0);
  // sem queda: em Re baixo o Cl segue subindo devagar com o escoamento já descolado, e o maior valor lido não é
  // sustentação com que se conte. Vale o começo do patamar, passada a reta; sem patamar até ALFA_SEM_ESTOL, o Cl ali.
  let patamar = false;
  if (!caiu) {
    const minima = FRACAO_PATAMAR * (dClDalfa > 0 ? dClDalfa : subida) * JANELA_PATAMAR;
    const depoisDaReta = Math.max(alfa[r1], fimDaReta);
    const achata = (i: number) => {
      const depois = alfa[i] < depoisDaReta ? null : interpolar(alfa, cl, alfa[i] + JANELA_PATAMAR);
      return depois !== null && depois - cl[i] < minima;
    };
    m = r1;
    while (!(patamar = achata(m)) && m < n - 1 && alfa[m + 1] <= ALFA_SEM_ESTOL) m++;
  }
  const topo = caiu ? pico(alfa, cl, m) : { x: alfa[m], y: cl[m] };

  // melhor Cl/Cd de Cl = 0 (ou do começo do trecho reto) até o estol
  const inicio = alfaClZero === null ? r0 : alfa.findIndex((a) => a >= alfaClZero);
  const eficiencia = cl.map((v, i) => (cd[i] > 0 ? v / cd[i] : 0));
  let e = inicio;
  for (let i = inicio; i <= m; i++) if (eficiencia[i] > eficiencia[e]) e = i;
  const p = pico(alfa, eficiencia, e);
  const clE = interpolar(alfa, cl, p.x) ?? cl[e];
  const melhor = p.y > 0 ? { eficiencia: p.y, alfa: p.x, cl: clE, cd: clE / p.y } : null;

  const cmEm = (a: number | null | undefined) => (cm && a != null ? interpolar(alfa, cm, a) : null);
  return {
    clMax: { cl: topo.y, alfa: topo.x, noLimite: !caiu, ...(patamar && { patamar }) },
    alfaEstol: caiu || patamar ? topo.x : null,
    alfaClZero,
    melhor,
    dClDalfa,
    cmClZero: cmEm(alfaClZero),
    cmMelhor: cmEm(melhor?.alfa),
  };
}

const umaCasa = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Avisos de validade para mostrar junto da polar calculada. */
export function avisosDaPolar(c: CurvasPolar, r: ResumoPolar, re: number, mach?: number): string[] {
  const avisos: string[] = [];
  if (re < RE_BAIXO) avisos.push(`Reynolds muito baixo (abaixo de ${RE_BAIXO.toLocaleString("pt-BR")}): o erro da estimativa cresce.`);
  if (mach !== undefined && mach > MACH_MAXIMO) avisos.push("Mach acima de 0,3: a estimativa não considera a compressibilidade do ar.");
  if (r.clMax?.patamar) avisos.push(`A curva não tem pico de estol: achata perto de ${umaCasa(r.clMax.alfa)}°. O Cl máximo é o desse ponto; não conte com mais que isso.`);
  else if (r.alfaEstol === null && r.clMax && c.alfa.at(-1)! > r.clMax.alfa) avisos.push(`O estol não apareceu na faixa de ângulos calculada: o ar provavelmente já está descolado. O Cl máximo é o lido a ${umaCasa(r.clMax.alfa)}°; o real pode ser menor.`);
  else if (r.alfaEstol === null) avisos.push("O estol não apareceu na faixa de ângulos calculada.");
  else avisos.push("Perto do estol a estimativa é menos precisa.");
  // confiança só no trecho de uso: de Cl = 0 a 2° antes do estol (o estol já tem aviso próprio)
  const de = r.alfaClZero ?? c.alfa[0], ate = (r.clMax?.alfa ?? c.alfa.at(-1)!) - (r.alfaEstol === null ? 0 : 2);
  if (c.confianca?.some((v, i) => v < CONFIANCA_BAIXA && c.alfa[i] >= de && c.alfa[i] <= ate)) avisos.push("Há trecho com confiança baixa na faixa de uso.");
  return avisos;
}

function conferir({ re, ncrit = NCRIT_PADRAO, alfas = ALFAS_PADRAO }: CondicaoPolar) {
  if (!(re >= 1000 && re <= 1e9)) throw new RangeError("Reynolds fora da faixa (1.000 a 1.000.000.000).");
  if (!(ncrit >= 1 && ncrit <= 20)) throw new RangeError("Ncrit fora da faixa (1 a 20).");
  if (!alfas.length || alfas.some((a, i) => !(Math.abs(a) <= 90) || (i > 0 && !(a > alfas[i - 1])))) throw new RangeError("Os ângulos de ataque precisam ser crescentes, entre −90° e 90°.");
  return { re, ncrit, alfas };
}

const curvasDe = (rede: Rede, ajuste: AjusteKulfan, c: ReturnType<typeof conferir>): CurvasPolar => ({ alfa: [...c.alfas], ...avaliarRede(rede, ajuste, c.alfas, c) });

export type LadosPerfil = Pick<PerfilAero, "extradorso" | "intradorso">;

export interface PolarCalculada {
  polar: Polar;
  resumo: ResumoPolar;
}

/** Polar de um perfil. Lança `RangeError` (condição inválida) ou `ErroAerofolio` (contorno que não serve). */
export function calcularPolar(rede: Rede, perfil: LadosPerfil & { nome: string }, condicao: CondicaoPolar): PolarCalculada {
  const c = conferir(condicao);
  const ajuste = ajustarKulfan(contornoSelig(perfil));
  const curvas = curvasDe(rede, ajuste, c);
  const resumo = resumirPolar(curvas);
  const avisos = avisosDaPolar(curvas, resumo, c.re, condicao.mach);
  if (ajuste.erro > 0.005) avisos.push(`A forma foi aproximada para o cálculo (desvio de até ${(100 * ajuste.erro).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} % da corda).`);
  return { polar: { origem: "calculada", nome: perfil.nome, re: c.re, ncrit: c.ncrit, mach: condicao.mach ?? null, curvas, avisos }, resumo };
}

export interface ItemVarredura {
  id: string;
  /** coordenadas sob demanda; null = perfil não encontrado */
  perfil: () => LadosPerfil | null | Promise<LadosPerfil | null>;
}

/** `desvioForma`: distância entre o contorno e a forma usada na conta (÷ corda). */
export type ResultadoVarredura = { id: string; resumo: ResumoPolar; curvas: CurvasPolar; desvioForma: number } | { id: string; erro: string };

export interface OpcoesVarredura extends CondicaoPolar {
  /** perfis por lote (padrão 25) */
  lote?: number;
  aoLote?: (resultados: ResultadoVarredura[], feitos: number, total: number) => void;
  /** conferido antes de cada lote */
  cancelado?: () => boolean;
  /** devolve a vez entre lotes (no Worker, para as mensagens de cancelar e as polares avulsas entrarem) */
  ceder?: () => Promise<void>;
}

/** Muitos perfis na mesma condição. Um perfil ruim vira `erro` e não para os outros. Devolve false se foi cancelada. */
export async function varrerPerfis(rede: Rede, itens: readonly ItemVarredura[], opcoes: OpcoesVarredura): Promise<boolean> {
  const c = conferir({ ...opcoes, alfas: opcoes.alfas ?? ALFAS_VARREDURA });
  const lote = Math.max(1, Math.floor(opcoes.lote ?? 25));
  for (let i = 0; i < itens.length; i += lote) {
    if (opcoes.cancelado?.()) return false;
    const resultados: ResultadoVarredura[] = [];
    for (const { id, perfil } of itens.slice(i, i + lote)) {
      try {
        const lados = await perfil();
        if (!lados) throw new Error("Perfil não encontrado.");
        const ajuste = ajustarKulfan(contornoSelig(lados));
        const curvas = curvasDe(rede, ajuste, c);
        resultados.push({ id, resumo: resumirPolar(curvas), curvas, desvioForma: ajuste.erro });
      } catch (e) {
        resultados.push({ id, erro: (e as Error)?.message ?? String(e) });
      }
    }
    opcoes.aoLote?.(resultados, Math.min(i + lote, itens.length), itens.length);
    await opcoes.ceder?.();
  }
  return !opcoes.cancelado?.();
}
