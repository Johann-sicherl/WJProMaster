// Fuselagem por revolução: comprimento e diâmetro presos pela proporção do perfil (docs/funcional/aeronave.md, "Como
// ficou a proporção da revolução"). Só age quando um dos dois muda: abrir um arquivo nunca altera as medidas gravadas.

import { proporcaoCorpo } from "../aerofolios/corpo";
import { perfilDaRevolucao } from "../esboco/aerofolio";
import type { Feature, PerfilEsboco } from "../model";
import type { FeatureFuselagem } from "./tipos";

export type MedidaRevolucao = "comprimento" | "diametro";
type Medidas = Pick<FeatureFuselagem, "perfil" | "comprimento" | "diametro" | "diametroLivre">;

const calculadas = new WeakMap<PerfilEsboco, number>();

/**
 * Diâmetro ÷ comprimento do perfil; null = sem perfil (do arqueado vale a espessura). A curva por pontos passa um triz do nominal (10,003 %
 * num perfil de 10 %): a menos de 0,01 ponto de um décimo de %, vale o décimo, e 1000 mm dão 100 e não 100,03.
 */
export function proporcaoDaRevolucao(perfil: PerfilEsboco | undefined): number | null {
  if (!perfil) return null;
  let p = calculadas.get(perfil);
  if (p === undefined) {
    const exata = proporcaoCorpo(perfilDaRevolucao(perfil)), decimo = Math.round(exata * 1000) / 1000;
    p = decimo > 0 && Math.abs(exata - decimo) <= 1e-4 ? decimo : Math.round(exata * 1e4) / 1e4;
    calculadas.set(perfil, p);
  }
  return p > 0 && Number.isFinite(p) ? p : null;
}

const arred = (v: number) => Math.round(v * 1e4) / 1e4;

/** As duas medidas já estão na proporção do perfil (a menos do arredondamento dos campos)? */
export function naProporcao(f: Medidas): boolean {
  const p = proporcaoDaRevolucao(f.perfil), { comprimento: L, diametro: d } = f;
  return p !== null && L !== undefined && d !== undefined && Math.abs(d - L * p) <= 1e-3;
}

/**
 * `mudou` acabou de receber valor novo: a outra medida vai para a proporção do perfil. A que está presa (fórmula ou
 * variável) não é mexida. Devolve a medida que mudou junto.
 */
export function acompanharProporcao(f: Medidas, mudou: MedidaRevolucao, presa: (m: MedidaRevolucao) => boolean): MedidaRevolucao | null {
  const p = proporcaoDaRevolucao(f.perfil), v = f[mudou], outra = mudou === "comprimento" ? "diametro" : "comprimento";
  if (f.diametroLivre || p === null || v === undefined || !Number.isFinite(v) || presa(outra)) return null;
  f[outra] = arred(outra === "diametro" ? v * p : v / p);
  return outra;
}

/** O mesmo para medida gravada fora do painel (variável, configuração). `antes` = valor que ela tinha. */
export function acompanharGravacao(f: Feature, campo: string, antes: unknown, presa: (m: MedidaRevolucao) => boolean) {
  if (f.tipo !== "fuselagem" || (campo !== "comprimento" && campo !== "diametro")) return;
  // o painel guarda 4 casas e a fórmula dá todas: essa diferença não é mudança
  if (typeof antes === "number" && Math.abs(antes - (f[campo] ?? 0)) <= 1e-4) return;
  acompanharProporcao(f, campo, presa);
}
