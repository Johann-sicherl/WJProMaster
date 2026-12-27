// Aerofólios — contas da tela das polares (puro, sem DOM): quais gráficos existem, escalas, trechos tracejados de
// confiança baixa, ponto mais próximo do toque, polar importada levada para o α do app e a tabela de valores.

import { CONFIANCA_BAIXA, interpolar, type CurvasPolar, type Polar, type ResumoPolar } from "./polar";

export type Ponto = [x: number, y: number];

export interface Grafico {
  id: string;
  titulo: string;
  rotuloX: string;
  /** curva sem um dos valores (Cm de um arquivo importado, por exemplo) = vazia */
  pontos: (c: CurvasPolar) => { p: Ponto; alfa: number; baixa: boolean }[];
  /** eixo com Cd: o pós-estol não pode achatar o trecho de uso */
  eixoCd?: "x" | "y";
  casasX: number;
  casasY: number;
}

const baixa = (c: CurvasPolar, i: number) => (c.confianca ? c.confianca[i] < CONFIANCA_BAIXA : false);

function montar(c: CurvasPolar, x: readonly number[] | null, y: readonly (number | null)[] | null) {
  if (!x || !y) return [];
  return c.alfa.flatMap((alfa, i) => {
    const a = x[i], b = y[i];
    return Number.isFinite(a) && b !== null && Number.isFinite(b) ? [{ p: [a, b] as Ponto, alfa, baixa: baixa(c, i) }] : [];
  });
}

export const GRAFICOS: readonly Grafico[] = [
  { id: "cl-alfa", titulo: "Cl × α", rotuloX: "α (°)", casasX: 1, casasY: 2, pontos: (c) => montar(c, c.alfa, c.cl) },
  { id: "cd-alfa", titulo: "Cd × α", rotuloX: "α (°)", casasX: 1, casasY: 4, eixoCd: "y", pontos: (c) => montar(c, c.alfa, c.cd) },
  { id: "cl-cd", titulo: "Cl × Cd", rotuloX: "Cd", casasX: 4, casasY: 2, eixoCd: "x", pontos: (c) => montar(c, c.cd, c.cl) },
  { id: "cm-alfa", titulo: "Cm (¼ da corda) × α", rotuloX: "α (°)", casasX: 1, casasY: 3, pontos: (c) => montar(c, c.alfa, c.cm) },
  { id: "ef-alfa", titulo: "Cl/Cd × α", rotuloX: "α (°)", casasX: 1, casasY: 1, pontos: (c) => montar(c, c.alfa, c.cd.map((d, i) => (d > 0 ? c.cl[i] / d : null))) },
];

/** Trechos contínuos de mesma confiança; o ponto da fronteira entra nos dois, para a linha não abrir. */
export function trechos(pontos: readonly { p: Ponto; baixa: boolean }[]): { pontos: Ponto[]; baixa: boolean }[] {
  const saida: { pontos: Ponto[]; baixa: boolean }[] = [];
  for (let i = 1; i < pontos.length; i++) {
    const b = pontos[i - 1].baixa || pontos[i].baixa;
    const ultimo = saida.at(-1);
    if (ultimo && ultimo.baixa === b) ultimo.pontos.push(pontos[i].p);
    else saida.push({ pontos: [pontos[i - 1].p, pontos[i].p], baixa: b });
  }
  return saida;
}

/** Marcas "redondas" (1, 2, 2,5 ou 5 × 10ⁿ) cobrindo [min; max]; os extremos são o domínio do eixo. */
export function marcas(min: number, max: number, alvo = 5): number[] {
  if (!(max > min)) [min, max] = [min - 1, max + 1];
  const bruto = (max - min) / alvo;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = base * ([1, 2, 2.5, 5, 10].find((m) => m * base >= bruto * 0.999) ?? 10);
  const de = Math.floor(min / passo + 1e-9), ate = Math.ceil(max / passo - 1e-9);
  return Array.from({ length: ate - de + 1 }, (_, i) => Number(((de + i) * passo).toPrecision(12)));
}

export interface Dominio {
  x: [number, number];
  y: [number, number];
  marcasX: number[];
  marcasY: number[];
}

/** Domínio comum às séries. No eixo do Cd, o teto é o maior Cd com |α| ≤ 12° (o resto é cortado na borda). */
export function dominio(g: Grafico, series: readonly CurvasPolar[]): Dominio | null {
  const todos = series.flatMap((c) => g.pontos(c));
  if (!todos.length) return null;
  const eixo = (k: 0 | 1, cd: boolean) => {
    const uso = cd ? todos.filter((q) => Math.abs(q.alfa) <= 12) : [];
    const max = Math.max(...(uso.length ? uso : todos).map((q) => q.p[k]));
    const min = cd ? 0 : Math.min(...todos.map((q) => q.p[k]));
    // α de 5 em 5 graus; os demais eixos com menos marcas
    const m = marcas(min, max, k === 0 && !cd ? 7 : 5);
    return { m, d: [m[0], m.at(-1)!] as [number, number] };
  };
  const x = eixo(0, g.eixoCd === "x"), y = eixo(1, g.eixoCd === "y");
  return { x: x.d, y: y.d, marcasX: x.m, marcasY: y.m };
}

/** Índice do ponto mais perto de (x; y), em distância na tela. -1 se não há pontos. */
export function maisProximo(pontos: readonly Ponto[], x: number, y: number): number {
  let k = -1, menor = Infinity;
  pontos.forEach(([a, b], i) => {
    const d = (a - x) ** 2 + (b - y) ** 2;
    if (d < menor) [menor, k] = [d, i];
  });
  return k;
}

export interface LeituraAlfa {
  cl: number | null;
  cd: number | null;
  cm: number | null;
}

/** Valores da polar num α, para o balão dos gráficos × α. */
export function lerEmAlfa(c: CurvasPolar, alfa: number): LeituraAlfa {
  return { cl: interpolar(c.alfa, c.cl, alfa), cd: interpolar(c.alfa, c.cd, alfa), cm: c.cm && interpolar(c.alfa, c.cm, alfa) };
}

/**
 * Polar publicada usa o eixo x do arquivo do perfil; o app mede α da corda. `angulo` é a inclinação da corda no
 * arquivo (`PerfilAero.transformacao.angulo`, anti-horário = bordo de fuga acima): α da corda = α do arquivo − angulo.
 */
export function noAlfaDaCorda(polar: Polar, angulo: number): Polar {
  if (!(Math.abs(angulo) > 0.005)) return polar;
  return { ...polar, curvas: { ...polar.curvas, alfa: polar.curvas.alfa.map((a) => a - angulo) } };
}

const br = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const formatar = br;

/** Linhas da tabela de valores: uma coluna por série. "—" = não saiu na faixa (nada é inventado). */
export function tabelaValores(resumos: readonly ResumoPolar[]): { rotulo: string; valores: string[] }[] {
  const g = (v: number | null | undefined, casas: number, sufixo = "") => (v === null || v === undefined ? "—" : br(v, casas) + sufixo);
  const linha = (rotulo: string, f: (r: ResumoPolar) => string) => ({ rotulo, valores: resumos.map(f) });
  return [
    linha("Cl máximo", (r) => (r.clMax ? `${r.clMax.noLimite ? "≈ " : ""}${br(r.clMax.cl, 2)} a ${br(r.clMax.alfa, 1)}°${r.clMax.patamar ? " (patamar)" : r.clMax.noLimite ? " (sem pico)" : ""}` : "—")),
    linha("α de estol", (r) => g(r.alfaEstol, 1, "°")),
    linha("α de Cl = 0", (r) => g(r.alfaClZero, 1, "°")),
    linha("Melhor Cl/Cd", (r) => (r.melhor ? `${br(r.melhor.eficiencia, 1)} a ${br(r.melhor.alfa, 1)}°` : "—")),
    linha("dCl/dα (por grau)", (r) => g(r.dClDalfa, 3)),
    linha("Cm com Cl = 0", (r) => g(r.cmClZero, 3)),
    linha("Cm no melhor Cl/Cd", (r) => g(r.cmMelhor, 3)),
  ];
}
