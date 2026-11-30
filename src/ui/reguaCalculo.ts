// Régua em escala real: contas puras (sem DOM), testadas em Node (scripts/teste-regua.ts).
// px = pixels CSS; mm = milímetros físicos; pxPorMm vem da calibração da tela (escalaReal.ts).

export interface Traco {
  mm: number;
  /** 0 = milímetro, 1 = meio centímetro (5 mm), 2 = centímetro (10 mm) */
  nivel: 0 | 1 | 2;
  /** número escrito (em cm) nos centímetros */
  rotulo?: string;
}

export const mmParaPx = (mm: number, pxPorMm: number) => mm * pxPorMm;
export const pxParaMm = (px: number, pxPorMm: number) => px / pxPorMm;

/** Arredonda ao passo (0,1 ou 1 mm) sem sobra de ponto flutuante (12,300000001 → 12,3). */
export function arredondarMm(mm: number, passo: number): number {
  if (!(passo > 0)) return mm;
  return Math.round(Math.round(mm / passo + 1e-9) * passo * 1e6) / 1e6;
}

/** Mantém o valor dentro de 0…comp. */
export const limitarMm = (mm: number, comp: number) => Math.min(Math.max(mm, 0), Math.max(comp, 0));

/** Distância entre os dois ponteiros (sempre positiva). */
export const distanciaMm = (a: number, b: number) => Math.abs(b - a);

/** Número com vírgula e casas fixas: 12,3. */
export const numeroBR = (v: number, casas = 1) => v.toFixed(casas).replace(".", ",");

/** "12,3 mm" e "1,23 cm" para a leitura. */
export function textoMedida(mm: number): { mm: string; cm: string } {
  return { mm: `${numeroBR(mm, 1)} mm`, cm: `${numeroBR(mm / 10, 2)} cm` };
}

/**
 * Traços da régua de 0 a `compMm`. Com a tela muito "apertada" (< 3 px por mm) os traços de 1 mm
 * ficam colados: só entram os de 5 mm e 10 mm.
 */
export function tracosDaRegua(compMm: number, pxPorMm: number): Traco[] {
  const comMilimetros = pxPorMm >= 3;
  const fim = Math.floor(compMm);
  const lista: Traco[] = [];
  for (let k = 0; k <= fim; k++) {
    const nivel = k % 10 === 0 ? 2 : k % 5 === 0 ? 1 : 0;
    if (nivel === 0 && !comMilimetros) continue;
    lista.push({ mm: k, nivel, rotulo: nivel === 2 ? String(k / 10) : undefined });
  }
  return lista;
}

/** Quantos mm cabem em `px` pixels (régua que ocupa a tela). */
export const comprimentoMm = (px: number, pxPorMm: number) => Math.floor(px / pxPorMm);
