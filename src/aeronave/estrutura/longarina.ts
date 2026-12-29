// Longarina da meia asa: um tubo redondo do centro da aeronave para fora (docs/funcional/estrutura-aeronave.md, E10a).
// Estimativa para orientar a escolha do tubo. Puro, sem DOM nem kernel.
// Unidades: mm, g, N, N·mm e MPa (= N/mm²). A tela divide o momento por 1.000 para mostrar N·m.
// Material e medidas do tubo vêm sempre de fora: aqui não há valor de fábrica.

import { planta, type FormaAsa } from "./forma";
import { tubosDaAsa } from "./posicoes";
import { ErroEstrutura, mm } from "./regras";
import type { TuboEstrutura } from "./tipos";

/** m/s² */
const GRAVIDADE = 9.80665;
/** intervalos da integração ao longo da meia asa */
const PASSOS = 200;
/** acima desta fração da meia envergadura, a viga de pequenos deslocamentos já erra */
const FLECHA_GRANDE = 0.1;

/** Corda em cada estação; `y` em mm desde o centro da aeronave. Entre duas estações ela varia em linha reta. */
export interface CordaEm { y: number; corda: number }

export interface CargaLongarina {
  /** massa da aeronave inteira, pronta para voar (g): `massaTotal` da Estrutura */
  massaTotal: number;
  /** quantas vezes o peso a asa sustenta: `fatorCarga` da Estrutura */
  fatorCarga: number;
  /** do centro (y = 0) à ponta; a última dá a meia envergadura. De asa desenhada: `cordasDaAsa` */
  cordas: CordaEm[];
  /** até onde o tubo vai, % da meia envergadura: `ate` do tubo da Estrutura */
  ate: number;
}

export interface TuboLongarina {
  /** diâmetros (mm); `interno` 0 = vareta maciça */
  externo: number;
  interno: number;
  /** módulo de elasticidade ao longo do tubo (MPa), da ficha do fabricante */
  modulo: number;
  /** tensão de flexão que se aceita no tubo (MPa), já com a reserva de quem escolhe */
  tensaoAdmissivel: number;
  /** g por metro, da ficha; vence a densidade */
  massaPorMetro?: number;
  /** g/cm³ */
  densidade?: number;
}

export type Distribuicao = "eliptica" | "corda";

export interface CasoLongarina {
  /** no centro: N·mm, MPa */
  momento: number;
  tensao: number;
  /** quanto a ponta da asa sobe (mm) */
  flecha: number;
  /** o que sobra para a casca no fim do tubo (N·mm); 0 com o tubo até a ponta */
  momentoNoFim: number;
}

export interface ResultadoLongarina {
  /** sustentação de cada meia asa (N) */
  forca: number;
  meiaEnvergadura: number;
  /** tubo de cada meia asa: comprimento (mm) e massa (g; null sem massa por metro nem densidade) */
  comprimento: number;
  massa: number | null;
  casos: Record<Distribuicao, CasoLongarina>;
  /** a distribuição de maior momento no centro; tensão e margem abaixo são dela, e a flecha é a maior das duas */
  governa: Distribuicao;
  tensao: number;
  flecha: number;
  /** tensão admissível ÷ tensão − 1: 0 = no limite, negativa = passou */
  margem: number;
  /** momento ao longo da meia asa (N·mm), para o gráfico */
  pontos: ({ y: number } & Record<Distribuicao, number>)[];
  avisos: string[];
  /** o que a conta supõe e o que não vê: mostrar sempre junto do resultado */
  hipoteses: readonly string[];
}

export const HIPOTESES_LONGARINA = [
  "Estimativa para orientar a escolha do tubo. Ensaie antes de voar.",
  "O tubo leva sozinho toda a flexão, preso no centro da aeronave; a ajuda da casca impressa não entra.",
  "O peso da própria asa, que alivia a flexão, não é descontado.",
  "A sustentação é calculada elíptica e proporcional à corda, e vale a pior das duas. Torção da asa, flaps e ailerons mudam a distribuição.",
  "O tubo é tomado perpendicular ao plano de simetria. Inclinado com o enflechamento, ele recebe mais flexão, e também torção.",
  "É um tubo por meia asa, do mesmo diâmetro em todo o comprimento. Emenda no centro não é calculada.",
  "Módulo e tensão admissível são os digitados. A conta não acrescenta coeficiente de segurança.",
  "Não entram: torção, cortante, colagem e folga no encaixe, flambagem local da parede do tubo, esmagamento nos apoios, rajada, pouso, vibração e fadiga.",
] as const;

/** g por metro: o da ficha ou o da densidade; undefined sem nenhum dos dois. */
export const massaPorMetroDoTubo = (t: Pick<TuboLongarina, "externo" | "interno" | "massaPorMetro" | "densidade">): number | undefined =>
  t.massaPorMetro ?? (t.densidade === undefined ? undefined : (t.densidade * Math.PI * (t.externo ** 2 - t.interno ** 2)) / 4);

/** Cordas da asa já desenhada. A raiz dela é o centro da aeronave; a sobra da ponta arredondada não conta. */
export const cordasDaAsa = (f: FormaAsa): CordaEm[] => planta(f).map((p) => ({ y: p.s - f.de, corda: p.max - p.min }));

/** Motivo de um tubo deste diâmetro não caber na asa, no lugar e no alcance de `t`; null = cabe. */
export function motivoDeNaoCaber(f: FormaAsa, t: TuboEstrutura, externo: number, parede: number, filete: number): string | null {
  try { tubosDaAsa(f, [{ ...t, diametro: externo }], parede, filete); return null; } catch (e) {
    if (e instanceof ErroEstrutura) return e.message;
    throw e;
  }
}

const positivo = (v: number | undefined) => Number.isFinite(v) && v! > 0;

/** Primeiro campo errado da carga e da asa, em texto para o usuário; null = pode. */
export function erroDaCarga(c: CargaLongarina): string | null {
  if (!positivo(c.massaTotal)) return "Informe a massa total da aeronave, em gramas, maior que zero.";
  if (!positivo(c.fatorCarga)) return "Informe o fator de carga, maior que zero.";
  if (!Number.isFinite(c.ate) || c.ate < 1 || c.ate > 100) return "O alcance do tubo vai de 1 a 100 % da meia envergadura.";
  if (!Array.isArray(c.cordas) || c.cordas.length < 2) return "A asa precisa da corda em pelo menos duas posições: no centro e na ponta.";
  if (c.cordas[0].y !== 0) return "A primeira corda tem de ser a do centro da aeronave (posição 0).";
  if (c.cordas.some((q, i) => !Number.isFinite(q.y) || (i > 0 && q.y <= c.cordas[i - 1].y))) return "As posições das cordas têm de crescer do centro para a ponta.";
  if (c.cordas.some((q) => !Number.isFinite(q.corda) || q.corda < 0) || c.cordas.every((q) => q.corda === 0)) return "As cordas da asa têm de ser números maiores que zero (só a ponta pode terminar em zero).";
  if (c.cordas.slice(0, -1).some((q) => q.corda === 0)) return "Só a corda da ponta pode ser zero.";
  return null;
}

/** O mesmo para o tubo. */
export function erroDoTubo(t: TuboLongarina): string | null {
  if (!positivo(t.externo)) return "Informe o diâmetro externo do tubo, em mm, maior que zero.";
  if (!Number.isFinite(t.interno) || t.interno < 0) return "Informe o diâmetro interno do tubo, em mm (0 = vareta maciça).";
  if (t.interno >= t.externo) return `O diâmetro interno (${mm(t.interno)}) tem de ser menor que o externo (${mm(t.externo)}).`;
  if (!positivo(t.modulo)) return "Informe o módulo de elasticidade do tubo, em MPa, da ficha do fabricante.";
  if (t.modulo < 500) return "O módulo de elasticidade é em MPa: 1 GPa são 1.000 MPa.";
  if (!positivo(t.tensaoAdmissivel)) return "Informe a tensão admissível do tubo, em MPa, a partir da ficha do fabricante.";
  if (t.massaPorMetro !== undefined && !positivo(t.massaPorMetro)) return "A massa por metro do tubo tem de ser maior que zero.";
  if (t.densidade !== undefined && !positivo(t.densidade)) return "A densidade do tubo tem de ser maior que zero, em g/cm³.";
  return null;
}

/** Momento da sustentação elíptica em t = y ÷ meia envergadura, para força 1 e meia envergadura 1; no centro, 4/(3π). */
function momentoEliptico(t: number): number {
  const r = Math.sqrt(Math.max(0, 1 - t * t));
  return (4 / Math.PI) * (r ** 3 / 3 - (t / 2) * (Math.acos(Math.min(1, t)) - t * r));
}

/** Momento da carga proporcional à corda em cada `y`, da ponta para o centro: exato, a carga é reta entre dois pontos. */
function momentosPelaCorda(ys: number[], cordas: CordaEm[], forca: number): number[] {
  let k = 1;
  const c = ys.map((y) => {
    while (k < cordas.length - 1 && y > cordas[k].y) k++;
    const a = cordas[k - 1], b = cordas[k];
    return a.corda + ((b.corda - a.corda) * (y - a.y)) / (b.y - a.y);
  });
  const m = ys.map(() => 0);
  let area = 0;
  for (let i = ys.length - 2; i >= 0; i--) {
    const h = ys[i + 1] - ys[i];
    m[i] = m[i + 1] + area * h + h * h * (c[i] / 6 + c[i + 1] / 3);
    area += (h * (c[i] + c[i + 1])) / 2;
  }
  return m.map((v) => (v * forca) / area);
}

/** Carga, tensão e flecha de um tubo. Entrada errada sai como `ErroEstrutura`, com o motivo. */
export function calcularLongarina(c: CargaLongarina, t: TuboLongarina): ResultadoLongarina {
  const erro = erroDaCarga(c) ?? erroDoTubo(t);
  if (erro) throw new ErroEstrutura(erro);
  const s = c.cordas[c.cordas.length - 1].y, fim = c.ate === 100 ? s : (s * c.ate) / 100;
  const forca = ((c.massaTotal / 1000) * GRAVIDADE * c.fatorCarga) / 2;
  const ys = [...new Set([...Array.from({ length: PASSOS + 1 }, (_, i) => (s * i) / PASSOS), ...c.cordas.map((q) => q.y), fim])].sort((a, b) => a - b), noFim = ys.indexOf(fim);
  const momentos: Record<Distribuicao, number[]> = { eliptica: ys.map((y) => forca * s * momentoEliptico(y / s)), corda: momentosPelaCorda(ys, c.cordas, forca) };

  const d4 = t.externo ** 4 - t.interno ** 4, inercia = (Math.PI * d4) / 64, resistencia = (Math.PI * d4) / (32 * t.externo);
  const caso = (m: number[]): CasoLongarina => {
    // cada pedaço de tubo curva M/(E·I) e levanta a ponta com o braço que falta até ela; do fim do tubo para fora a asa segue reta
    let flecha = 0;
    for (let i = 0; i < noFim; i++) flecha += ((ys[i + 1] - ys[i]) * (m[i] * (s - ys[i]) + m[i + 1] * (s - ys[i + 1]))) / 2;
    return { momento: m[0], tensao: m[0] / resistencia, flecha: flecha / (t.modulo * inercia), momentoNoFim: m[noFim] };
  };
  const casos = { eliptica: caso(momentos.eliptica), corda: caso(momentos.corda) };
  const governa: Distribuicao = casos.corda.momento > casos.eliptica.momento ? "corda" : "eliptica";
  const tensao = casos[governa].tensao, flecha = Math.max(casos.eliptica.flecha, casos.corda.flecha);
  const porMetro = massaPorMetroDoTubo(t);

  const avisos: string[] = [];
  if (fim < s) {
    const resto = Math.max(casos.eliptica.momentoNoFim, casos.corda.momentoNoFim) / 1000;
    avisos.push(`O tubo para a ${mm(fim)} do centro. Dali para fora só a casca sustenta a asa: ela recebe ${resto.toLocaleString("pt-BR", { maximumSignificantDigits: 2 })} N·m, e a flecha não conta quanto ela dobra.`);
  }
  if (flecha > FLECHA_GRANDE * s) avisos.push(`A flecha passa de ${FLECHA_GRANDE * 100} % da meia envergadura: a conta vale para flechas pequenas, e o valor é só indicação.`);
  return {
    forca, meiaEnvergadura: s, comprimento: fim, massa: porMetro === undefined ? null : (porMetro * fim) / 1000, casos, governa, tensao, flecha,
    margem: t.tensaoAdmissivel / tensao - 1, pontos: ys.map((y, i) => ({ y, eliptica: momentos.eliptica[i], corda: momentos.corda[i] })), avisos, hipoteses: HIPOTESES_LONGARINA,
  };
}

export interface LinhaSugestao<T extends TuboLongarina = TuboLongarina> {
  tubo: T;
  /** ausente quando a linha da lista está errada */
  resultado?: ResultadoLongarina;
  /** por que não serve; vazio = dentro dos limites pedidos */
  motivos: string[];
}

/**
 * Compara os tubos da lista e aponta o mais leve dentro da tensão admissível e da flecha máxima (mm, na ponta).
 * As linhas saem do mais leve ao mais pesado, com o motivo de cada recusa; as erradas, no fim.
 * `naoCabe`: por que um diâmetro externo não entra na asa (`motivoDeNaoCaber`). Sem ele, a sugestão pode não caber.
 */
export function sugerirTubo<T extends TuboLongarina>(c: CargaLongarina, tubos: T[], flechaMaxima: number, naoCabe?: (externo: number) => string | null): { sugerido: LinhaSugestao<T> | null; linhas: LinhaSugestao<T>[] } {
  const erro = erroDaCarga(c) ?? (positivo(flechaMaxima) ? null : "Informe a flecha máxima na ponta, em mm, maior que zero.") ?? (tubos.length ? null : "Informe pelo menos um tubo para comparar.");
  if (erro) throw new ErroEstrutura(erro);
  const linhas = tubos.map((tubo): LinhaSugestao<T> => {
    const errado = erroDoTubo(tubo) ?? (tubo.massaPorMetro === undefined && tubo.densidade === undefined ? "Informe a massa por metro ou a densidade do tubo: sem ela não dá para saber qual é o mais leve." : null);
    if (errado) return { tubo, motivos: [errado] };
    const resultado = calcularLongarina(c, tubo), motivos: string[] = [], n = (v: number) => v.toLocaleString("pt-BR", { maximumSignificantDigits: 3 });
    if (resultado.margem < 0) motivos.push(`Tensão de ${n(resultado.tensao)} MPa, acima dos ${n(tubo.tensaoAdmissivel)} MPa admissíveis.`);
    if (resultado.flecha > flechaMaxima) motivos.push(`Flecha de ${n(resultado.flecha)} mm, acima dos ${n(flechaMaxima)} mm pedidos.`);
    const fora = naoCabe?.(tubo.externo);
    if (fora) motivos.push(fora);
    return { tubo, resultado, motivos };
  });
  linhas.sort((a, b) => (a.resultado?.massa ?? Infinity) - (b.resultado?.massa ?? Infinity) || 0);
  return { sugerido: linhas.find((l) => !l.motivos.length) ?? null, linhas };
}
