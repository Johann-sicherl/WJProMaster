// O que a tela mostra da Estrutura (docs/funcional/estrutura-aeronave.md §10.9): nomes das peças, estado de cada parte e
// quais formas externas a estrutura já cobre. Puro: do kernel só vêm os tipos.

import type { ParteDaEstrutura, PecaDaEstrutura, ProgressoEstrutura, ResultadoEstrutura } from "../../kernel/estrutura";
import type { Feature } from "../../model";
import type { FeatureEstrutura } from "./tipos";

export const AVISO_ESTRUTURA = "Disposição por regras de proporção. Não é cálculo estrutural: ensaie antes de voar.";
export const RECUSA_CORPO = "Corpo da estrutura: é malha para imprimir e não aceita mover, combinar, excluir nem cortar. Mude pelo recurso Estrutura.";

const LADOS = { esquerda: "esquerda", direita: "direita", cima: "de cima", baixo: "de baixo" } as const;
const gramas = (g: number) => `${g.toLocaleString("pt-BR", { maximumFractionDigits: g < 10 ? 1 : 0 })} g`;

/** "Asa · esquerda 2 de 3"; "Asa · esquerda aileron 1, 2 de 2" na móvel; "Deriva · peça única", para não repetir o nome do corpo sólido. */
export function nomeDaPeca(p: ParteDaEstrutura, x: PecaDaEstrutura): string {
  if (x.placa) return `${p.nome} · ${[x.lado && LADOS[x.lado], `parede de fogo de ${x.placa.nome}${x.placa.lado === "espelho" ? " (espelho)" : ""}`].filter(Boolean).join(" ")}`;
  if (x.movel) {
    const dela = p.pecas.filter((y) => y.movel?.superficie === x.movel!.superficie && y.lado === x.lado).map((y) => y.numero);
    return `${p.nome} · ${[x.lado && LADOS[x.lado], x.movel.nome].filter(Boolean).join(" ")}${dela.length > 1 ? `, ${dela.indexOf(x.numero) + 1} de ${dela.length}` : ""}`;
  }
  const total = p.pecas.filter((y) => !y.placa && !y.movel && y.lado === x.lado).length;
  return `${p.nome} · ${[x.lado && LADOS[x.lado], total > 1 && `${x.numero} de ${total}`].filter(Boolean).join(" ") || "peça única"}`;
}

/** Nome da peça num arquivo: "Asa esquerda 2 de 3", sem o que o sistema de arquivos recusa. */
export const nomeDeArquivoDaPeca = (p: ParteDaEstrutura, x: PecaDaEstrutura) => nomeDaPeca(p, x).replace(" · ", " ").replace(/[\\/:*?"<>|]/g, "_");

/** Peças que podem virar STL (as que estão na vista). */
export const pecasProntas = (r: ResultadoEstrutura | undefined) =>
  (r?.partes ?? []).flatMap((p) => p.pecas.filter((x) => x.copia !== undefined).map((x) => ({ p, x, nome: nomeDeArquivoDaPeca(p, x) })));

/** O que avisar antes de exportar; null = tudo em dia. */
export function pendenciaDaExportacao(r: ResultadoEstrutura): string | null {
  const nomes = (l: ParteDaEstrutura[]) => l.map((p) => p.nome).join(", ");
  const de = (s: ParteDaEstrutura["estado"]) => r.partes.filter((p) => p.estado === s);
  const falhas = r.partes.filter((p) => p.estado === "falhou" || p.pecas.some((x) => x.erro));
  const l = [
    de("desatualizada").length && `A estrutura está desatualizada: ${nomes(de("desatualizada"))} mudou depois de gerada.`,
    de("naoGerada").length && `Falta gerar: ${nomes(de("naoGerada"))}.`,
    falhas.length && `Há peças que não saíram: ${nomes(falhas)}.`,
  ].filter(Boolean);
  return l.length ? l.join(" ") : null;
}

/** Nome do corpo `copia` na vista; undefined = não é desta estrutura. */
export function nomeDoCorpo(r: ResultadoEstrutura | undefined, copia: number): string | undefined {
  for (const p of r?.partes ?? []) for (const x of p.pecas) if (x.copia === copia) return nomeDaPeca(p, x);
  return undefined;
}

/** "185 × 24 mm na mesa, 201 mm de altura · 38 g", ou o motivo da falha. */
export function textoDaPeca(x: PecaDaEstrutura): string {
  if (x.erro) return x.erro;
  const [a, b] = x.impressao.mesa.map((v) => Math.round(v).toLocaleString("pt-BR"));
  return `${a} × ${b} mm na mesa, ${Math.round(x.impressao.altura).toLocaleString("pt-BR")} mm de altura · ${gramas(x.massa)}`;
}

export function textoDaParte(p: ParteDaEstrutura): string {
  if (p.estado === "naoGerada") return "Ainda não gerada";
  if (p.estado === "desatualizada") return "Mudou depois de gerada";
  if (p.estado === "falhou") return "Não gerada";
  const n = p.pecas.length;
  return `${n} ${n === 1 ? "peça" : "peças"} · ${gramas(p.pecas.reduce((s, x) => s + (x.erro ? 0 : x.massa), 0))}`;
}

export function textoDoTotal(r: ResultadoEstrutura): string {
  const n = r.partes.reduce((s, p) => s + p.pecas.filter((x) => !x.erro).length, 0);
  return n ? `${n} ${n === 1 ? "peça" : "peças"}, ${gramas(r.massa)} em PLA (só a estrutura; não entra na massa da peça).` : "";
}

const ETAPAS: Record<ProgressoEstrutura["etapa"], string> = { forma: "lendo a forma", malha: "criando a malha", cortes: "cortando em peças", medidas: "medindo e conferindo" };
export const textoDoProgresso = (p: ProgressoEstrutura | null) => (p ? `${p.parte}: ${ETAPAS[p.etapa]} (${p.feitas + 1} de ${p.total})` : "Preparando…");
/** 0 a 1; as etapas não duram o mesmo, serve só para mostrar que anda. */
export const fracaoDoProgresso = (p: ProgressoEstrutura | null) => (p ? (p.feitas + Object.keys(ETAPAS).indexOf(p.etapa) / 4) / p.total : 0);

/** O que o botão do painel faz agora; null = em dia, nada a gerar. */
export function acaoDeGerar(r: ResultadoEstrutura | undefined): string | null {
  if (!r || r.estado === "naoGerada") return "Gerar estrutura";
  if (r.estado === "desatualizada") return "Atualizar estrutura";
  return r.partes.some((p) => p.estado === "falhou" || p.pecas.some((x) => x.erro)) ? "Tentar de novo" : null;
}

/** Partes com todas as peças na vista: a forma externa delas coincide com a casca e pode sair da frente. */
export const partesCobertas = (r: ResultadoEstrutura): string[] =>
  r.partes.filter((p) => p.estado === "pronta" && p.pecas.length > 0 && p.pecas.every((x) => x.copia !== undefined)).map((p) => p.parte);

/** O que, mudando no documento, torna inútil a geração em curso: a estrutura, o grupo e as partes, sem nome nem posição. */
export function retratoDaGeracao(id: string, features: Feature[]): string {
  const e = features.find((f): f is FeatureEstrutura => f.id === id && f.tipo === "estrutura");
  if (!e) return "";
  return JSON.stringify(features.filter((f) => f === e || f.id === e.aeronave || ((f.tipo === "asa" || f.tipo === "fuselagem") && f.aeronave === e.aeronave))
    .map((f) => ({ ...f, nome: "", pose: undefined, unir: undefined, assistente: undefined })));
}

/** A malha da peça sem os corpos da estrutura, que vêm no fim (`inicio` = índice do primeiro triângulo deles). */
export function malhaSemEstrutura<T extends { vertices: Float32Array; normais: Float32Array; triangulos: Uint32Array }>(m: T, inicio: number): T | null {
  if (inicio >= m.triangulos.length) return m;
  if (!inicio) return null;
  const triangulos = m.triangulos.slice(0, inicio);
  let n = 0;
  for (const i of triangulos) if (i >= n) n = i + 1;
  return { ...m, triangulos, vertices: m.vertices.slice(0, 3 * n), normais: m.normais.slice(0, 3 * n) };
}

/** Tom da peça na vista: vizinhas alternam, senão o corte entre elas não se vê (a casca tem a mesma forma do sólido). */
export function tomDaPeca(r: ResultadoEstrutura | undefined, copia: number): number {
  for (const p of r?.partes ?? []) for (const x of p.pecas) if (x.copia === copia) return x.numero % 2 ? 0x9cc3e6 : 0xe8c48f;
  return 0x9cc3e6;
}

/** Avisos das partes com os nomes de quem os tem: o mesmo aviso em quatro partes aparece uma vez. */
export function avisosJuntos(partes: ParteDaEstrutura[]): Map<string, string[]> {
  const saida = new Map<string, string[]>();
  for (const p of partes) for (const a of new Set(p.avisos)) saida.set(a, [...(saida.get(a) ?? []), p.nome]);
  return saida;
}
