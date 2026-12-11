// Cotas e campos ligados a variáveis globais (Ferramentas › Equações). Funções puras (sem DOM):
// "esta expressão depende de global? qual? quantos usos?", o que fazer ao editar o número de algo
// ligado, e o ícone de globo (SVG nosso, traço fino, cor do texto). Decisão do Johann, 11/12/2026.

import type { Documento, Variavel } from "./model";
import { ehCota } from "./model";
import { avaliarExpressao, resolverVariaveis } from "./equacoes";

/** Globo em SVG: traço fino na cor do texto (`currentColor`), tamanho da letra. */
export const GLOBO_SVG =
  '<svg class="globo" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">'
  + '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>';

const NOME = "[A-Za-z_À-ſ][\\wÀ-ſ]*";

export interface InfoGlobal {
  /** Variáveis globais de que a expressão depende (sem repetir). */
  nomes: string[];
  /** Nome da variável quando a expressão é só ela ("=Vao"); senão null (expressão com conta). */
  simples: string | null;
  expr: string;
  /** Valor atual da expressão (null se não calculável). */
  valor: number | null;
}

/** Variáveis globais citadas na expressão (ignora funções, π e nomes que não são variáveis). */
export function variaveisUsadas(expr: string, vars: Variavel[] = []): string[] {
  const existentes = new Set(vars.map((v) => v.nome));
  const achados: string[] = [];
  const re = new RegExp(`(${NOME})(\\s*\\()?`, "g");
  for (const m of expr.replace(/^=/, "").matchAll(re)) {
    if (m[2]) continue; // função: sin(, if(…
    if (existentes.has(m[1]) && !achados.includes(m[1])) achados.push(m[1]);
  }
  return achados;
}

/** A cota/campo depende de global? Sem expressão (valor próprio) ou sem variável citada: null. */
export function infoGlobal(expr: string | undefined, vars: Variavel[] = []): InfoGlobal | null {
  if (!expr || !expr.trim().startsWith("=")) return null;
  const nomes = variaveisUsadas(expr, vars);
  if (!nomes.length) return null;
  const m = expr.trim().match(new RegExp(`^=\\s*(${NOME})\\s*$`));
  const simples = m && nomes.includes(m[1]) ? m[1] : null;
  const v = avaliarExpressao(expr, resolverVariaveis(vars).valores);
  return { nomes, simples, expr: expr.trim(), valor: Number.isFinite(v) ? v : null };
}

export interface UsosGlobal {
  cotas: number; // cotas de esboço
  campos: number; // campos de recursos (equacoes)
  variaveis: number; // outras variáveis que a citam
  total: number;
}

/** Quantas cotas, campos e variáveis dependem da global `nome` (citação direta). */
export function usosGlobal(doc: Documento, nome: string): UsosGlobal {
  const vars = doc.variaveis ?? [];
  const cita = (e: string | undefined) => !!e && variaveisUsadas(e, vars).includes(nome);
  let cotas = 0;
  for (const f of doc.features) {
    if (f.tipo !== "esboco") continue;
    for (const r of f.restricoes) if (ehCota(r) && !r.referencia && cita(r.expr)) cotas++;
  }
  const campos = Object.values(doc.equacoes ?? {}).filter(cita).length;
  const variaveis = vars.filter((v) => v.nome !== nome && cita(v.expr)).length;
  return { cotas, campos, variaveis, total: cotas + campos + variaveis };
}

/** Dica (title / toque longo): "Variável global Vao = 14,5" ou a expressão com conta. */
export function dicaGlobal(info: InfoGlobal): string {
  const v = info.valor === null ? "?" : fmtNum(info.valor);
  return info.simples ? `Variável global ${info.simples} = ${v}` : `Depende de global (${info.nomes.join(", ")}): ${info.expr} = ${v}`;
}

/** "Muda também 2 cotas" (outros usos além deste); "" quando só este usa. */
export function avisoMudaTambem(doc: Documento, nome: string): string {
  const n = usosGlobal(doc, nome).total - 1;
  return n > 0 ? `Muda também ${n} ${n === 1 ? "cota/campo" : "cotas/campos"}` : "";
}

export const fmtNum = (v: number) => Number(v.toFixed(4)).toLocaleString("pt-BR", { maximumFractionDigits: 4 });

export type PlanoEdicao =
  | { acao: "global"; nome: string; valor: number } // muda a variável global (leva as outras cotas)
  | { acao: "expr"; expr: string; valor: number } // nova expressão só desta cota/campo
  | { acao: "valor"; valor: number } // valor próprio (desvincula)
  | { acao: "invalido" };

/**
 * Decide o que fazer ao confirmar o texto digitado numa cota/campo:
 * - "=…" → nova expressão (vale só para ela);
 * - ligada a uma variável simples e número → muda a global;
 * - ligada a expressão com conta e número → valor próprio (sai do vínculo);
 * - sem vínculo → valor próprio.
 */
export function planoDeEdicao(exprAtual: string | undefined, texto: string, vars: Variavel[] = []): PlanoEdicao {
  const t = texto.trim();
  const valores = resolverVariaveis(vars).valores;
  const v = avaliarExpressao(t, valores);
  if (!Number.isFinite(v)) return { acao: "invalido" };
  if (t.startsWith("=")) return { acao: "expr", expr: t, valor: v };
  const info = infoGlobal(exprAtual, vars);
  if (info?.simples) return { acao: "global", nome: info.simples, valor: v };
  return { acao: "valor", valor: v };
}

/** Grava o número novo na variável global (vira valor fixo; ela deixa de ser expressão). */
export function definirGlobal(doc: Documento, nome: string, valor: number): boolean {
  const v = doc.variaveis?.find((x) => x.nome === nome);
  if (!v || !Number.isFinite(valor)) return false;
  v.expr = String(Number(valor.toFixed(6)));
  return true;
}
