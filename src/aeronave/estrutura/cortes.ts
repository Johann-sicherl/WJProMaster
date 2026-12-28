// Cortes em partes que cabem na impressora (docs/funcional/estrutura-aeronave.md §3.4 e §5). Puro.
// Toda parte menos a última leva a luva, que passa `luva` mm do corte: ela conta na altura.

import type { P2 } from "../../aerofolios/curva";
import { pegada, type Forma } from "./forma";
import { afastar } from "./posicoes";
import { ErroEstrutura, mm, REGRAS } from "./regras";

export interface ParteImpressa {
  /** a partir de 1, da raiz ou do nariz */
  numero: number;
  de: number;
  ate: number;
  /** altura na impressora, com a luva e a ponta arredondada (mm) */
  altura: number;
  /** o que ocupa da mesa, já girada `giro` ° (mm) */
  mesa: [number, number];
  giro: number;
}
export interface Espaco { mesa: [number, number]; altura: number }

/** Menor giro (°, de 5 em 5) em que os pontos cabem na mesa; null = em nenhum. `mesa` sai com as medidas nesse giro. */
export function naMesa(pontos: P2[], mesa: [number, number]): { giro: number; mesa: [number, number] } | null {
  for (let g = 0; g < 180; g += 5) {
    const c = Math.cos((g * Math.PI) / 180), s = Math.sin((g * Math.PI) / 180);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of pontos) { const u = x * c - y * s, v = x * s + y * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    if (x1 - x0 <= mesa[0] && y1 - y0 <= mesa[1]) return { giro: g, mesa: [x1 - x0, y1 - y0] };
  }
  return null;
}

/** O que um trecho ocupa da mesa e, quando não é a do trecho em pé, a altura dele já com a luva. `ate` já conta a luva. */
export type Contorno = (de: number, ate: number, primeira: boolean) => { pontos: P2[]; altura?: number };

const LUVA = REGRAS.luva.comprimento, LONGE = LUVA + REGRAS.longeDoCorte;

/** Partes entre os cortes; o texto diz a primeira que não cabe. */
function montar(f: Forma, cortes: number[], e: Espaco, sobra: number, contorno: Contorno = (a, b) => ({ pontos: pegada(f, a, b) })): ParteImpressa[] | string {
  const g = [f.de, ...cortes, f.ate], out: ParteImpressa[] = [];
  for (let i = 1; i < g.length; i++) {
    const ultima = i === g.length - 1, emPe = g[i] - g[i - 1] + (ultima ? sobra : LUVA), nome = `A parte ${i} de ${g.length - 1}`;
    const alta = (altura: number) => `${nome} tem ${mm(altura)}${ultima ? "" : " com a luva"} e a impressora aceita ${mm(e.altura)} de altura.`;
    if (emPe > e.altura + 1e-9) return alta(emPe);
    const { pontos, altura = emPe } = contorno(g[i - 1], ultima ? g[i] : Math.min(f.ate, g[i] + LUVA), i === 1), m = naMesa(pontos, e.mesa);
    if (altura > e.altura + 1e-9) return alta(altura);
    if (!m) { const l = [0, 1].map((k) => { const v = pontos.map((p) => p[k]); return Math.max(...v) - Math.min(...v); }); return `${nome} ocupa ${mm(l[0])} × ${mm(l[1])} e não cabe na mesa de ${mm(e.mesa[0])} × ${mm(e.mesa[1])}, nem girada.`; }
    out.push({ numero: i, de: g[i - 1], ate: g[i], altura, mesa: m.mesa, giro: m.giro });
  }
  return out;
}

/**
 * Corta a parte no menor número de pedaços que cabem, o mais iguais possível, longe das pontas e de `longe` (cavernas e
 * quebras de painel). `aMao` com cortes: usa esses, e recusa os que não servem. `contorno`: o que um trecho ocupa da mesa,
 * quando não é a seção inteira de `f`.
 */
export function cortar(f: Forma, e: Espaco, longe: number[], aMao: number[] = [], contorno?: Contorno): { cortes: number[]; partes: ParteImpressa[]; avisos: string[] } {
  const L = f.ate - f.de, sobra = f.tipo === "asa" ? f.sobra : 0, a = f.de + LONGE, b = f.ate - LONGE;
  if (aMao.length) {
    const cortes = [...aMao].sort((x, y) => x - y), avisos: string[] = [];
    cortes.forEach((c, i) => {
      if (c < a - 1e-9 || c > b + 1e-9) throw new ErroEstrutura(`O corte a ${mm(c - f.de)} precisa ficar a ${mm(LONGE)} ou mais das pontas da parte, que tem ${mm(L)}.`);
      if (i && c - cortes[i - 1] < LONGE) throw new ErroEstrutura(`Os cortes a ${mm(cortes[i - 1] - f.de)} e ${mm(c - f.de)} estão perto demais: a luva pede ${mm(LONGE)}.`);
      const p = longe.find((x) => Math.abs(x - c) < LONGE - 1e-9);
      if (p !== undefined) avisos.push(`O corte a ${mm(c - f.de)} está a ${mm(Math.abs(p - c))} de uma caverna ou quebra de painel; a luva pede ${mm(LONGE)}.`);
    });
    const partes = montar(f, cortes, e, sobra);
    if (typeof partes === "string") throw new ErroEstrutura(`${partes} Mude os cortes ou deixe no automático.`);
    return { cortes, partes, avisos };
  }
  let motivo = "";
  for (let n = Math.max(1, Math.ceil((L + sobra - LUVA) / (e.altura - LUVA) - 1e-9)); n === 1 || L / n >= LONGE; n++) {
    const cortes: number[] = [];
    for (let i = 1; i < n; i++) {
      const c = afastar(f.de + (L * i) / n, longe, LONGE, i === 1 ? a : cortes[i - 2] + LONGE, b);
      if (c === null) break;
      cortes.push(c);
    }
    if (cortes.length < n - 1) continue;
    const partes = montar(f, cortes, e, sobra, contorno);
    if (typeof partes !== "string") return { cortes, partes, avisos: [] };
    motivo = partes;
  }
  throw new ErroEstrutura(motivo ? `Não há como dividir em partes que caibam. ${motivo}` : `Não há lugar para os cortes: as cavernas e quebras de painel estão a menos de ${mm(2 * LONGE)} umas das outras.`);
}

/** Do começo e do fim da parte, a grade em que `cortarPeloCusto` procura (mm). */
const PASSO_DA_BUSCA = 1;

/**
 * Os cortes em `n` partes com o menor custo total; no empate, as partes mais iguais. Mesmas regras de `cortar`: longe das
 * pontas, de `longe` e uns dos outros, e cada parte cabendo na impressora. `custo(de, ate)` é o de uma parte, inteiro;
 * `Infinity` = não pode. Olha a grade de 1 em 1 mm e os lugares em que a parte enche a impressora: sempre dá o mesmo
 * resultado. null = não há como.
 */
export function cortarPeloCusto(f: Forma, e: Espaco, longe: number[], n: number, custo: (de: number, ate: number) => number): { cortes: number[]; partes: ParteImpressa[]; custo: number } | null {
  const sobra = f.tipo === "asa" ? f.sobra : 0, a = f.de + LONGE, b = f.ate - LONGE, cheia = e.altura - LUVA;
  const lugares = [
    ...Array.from({ length: Math.max(0, Math.floor((b - a) / PASSO_DA_BUSCA) + 1) }, (_, i) => a + i * PASSO_DA_BUSCA),
    ...Array.from({ length: n }, (_, i) => [f.de + (i + 1) * cheia, f.ate + sobra - e.altura - i * cheia]).flat(),
    ...longe.flatMap((p) => [p - LONGE, p + LONGE]),
  ].filter((x) => x >= a - 1e-9 && x <= b + 1e-9 && longe.every((p) => Math.abs(x - p) >= LONGE - 1e-9)).sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 1e-6);
  const g = [f.de, ...lugares, f.ate], fim = g.length - 1, folgada = naMesa(pegada(f, f.de, f.ate), e.mesa) !== null;
  const cabe = (i: number, j: number) => g[j] - g[i] + (j === fim ? sobra : LUVA) <= e.altura + 1e-9 && (folgada || naMesa(pegada(f, g[i], j === fim ? g[j] : Math.min(f.ate, g[j] + LUVA)), e.mesa) !== null);
  // quem cabe até um lugar cabe até todos os de antes: acha o último por metades
  const alcance = g.map((_, i) => { let p = i, q = fim; while (p < q) { const m = Math.ceil((p + q) / 2); if (m < fim && cabe(i, m)) p = m; else q = m - 1; } return p; });

  interface Estado { custo: number; desigual: number; antes: number }
  let atual: (Estado | null)[] = g.map((_, i) => (i ? null : { custo: 0, desigual: 0, antes: 0 }));
  const camadas = [atual];
  for (let k = 1; k <= n; k++) {
    const novo: (Estado | null)[] = g.map(() => null);
    atual.forEach((s, i) => {
      if (!s) return;
      const ir = (j: number) => {
        if (i && g[j] - g[i] < LONGE - 1e-9) return;
        const c = s.custo + custo(g[i], g[j]), desigual = s.desigual + (g[j] - g[i]) ** 2, m = novo[j];
        if (c < Infinity && (!m || c < m.custo || (c === m.custo && desigual < m.desigual - 1e-6))) novo[j] = { custo: c, desigual, antes: i };
      };
      if (k === n) { if (cabe(i, fim)) ir(fim); } else for (let j = i + 1; j <= alcance[i]; j++) ir(j);
    });
    camadas.push((atual = novo));
  }
  const ultimo = atual[fim];
  if (!ultimo) return null;
  const cortes: number[] = [];
  for (let k = n, j = fim; k > 1; k--) { j = camadas[k][j]!.antes; cortes.unshift(g[j]); }
  const partes = montar(f, cortes, e, sobra);
  return typeof partes === "string" ? null : { cortes, partes, custo: ultimo.custo };
}
