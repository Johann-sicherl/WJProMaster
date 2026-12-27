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

const LUVA = REGRAS.luva.comprimento, LONGE = LUVA + REGRAS.longeDoCorte;

/** Partes entre os cortes; o texto diz a primeira que não cabe. */
function montar(f: Forma, cortes: number[], e: Espaco, sobra: number): ParteImpressa[] | string {
  const g = [f.de, ...cortes, f.ate], out: ParteImpressa[] = [];
  for (let i = 1; i < g.length; i++) {
    const ultima = i === g.length - 1, altura = g[i] - g[i - 1] + (ultima ? sobra : LUVA), nome = `A parte ${i} de ${g.length - 1}`;
    if (altura > e.altura + 1e-9) return `${nome} tem ${mm(altura)}${ultima ? "" : " com a luva"} e a impressora aceita ${mm(e.altura)} de altura.`;
    const pontos = pegada(f, g[i - 1], ultima ? g[i] : Math.min(f.ate, g[i] + LUVA)), m = naMesa(pontos, e.mesa);
    if (!m) { const l = [0, 1].map((k) => { const v = pontos.map((p) => p[k]); return Math.max(...v) - Math.min(...v); }); return `${nome} ocupa ${mm(l[0])} × ${mm(l[1])} e não cabe na mesa de ${mm(e.mesa[0])} × ${mm(e.mesa[1])}, nem girada.`; }
    out.push({ numero: i, de: g[i - 1], ate: g[i], altura, mesa: m.mesa, giro: m.giro });
  }
  return out;
}

/**
 * Corta a parte no menor número de pedaços que cabem, o mais iguais possível, longe das pontas e de `longe` (cavernas e
 * quebras de painel). `aMao` com cortes: usa esses, e recusa os que não servem.
 */
export function cortar(f: Forma, e: Espaco, longe: number[], aMao: number[] = []): { cortes: number[]; partes: ParteImpressa[]; avisos: string[] } {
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
    const partes = montar(f, cortes, e, sobra);
    if (typeof partes !== "string") return { cortes, partes, avisos: [] };
    motivo = partes;
  }
  throw new ErroEstrutura(motivo ? `Não há como dividir em partes que caibam. ${motivo}` : `Não há lugar para os cortes: as cavernas e quebras de painel estão a menos de ${mm(2 * LONGE)} umas das outras.`);
}
