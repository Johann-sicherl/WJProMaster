// Edição do grupo Aeronave no documento (docs/funcional/aeronave.md, "Como ficou a A8b"): partes novas, troca de partes
// e a carenagem automática no mesmo passo. Funções puras (sem DOM e sem kernel), testadas em Node.

import { citaId, excluirRecursos } from "../dependencias";
import { esbocosAbsorvidos, nomeUnico, novaFeature, type Documento, type Feature } from "../model";
import { idDaAeronave } from "./grupo";
import { anotarSemCarenagem, inserirCarenagens } from "./juncoes";
import type { Parte } from "./modelos";
import type { ParteOuNova } from "./painel";

const foraDoSolido = (f: Feature) => f.tipo === "estrutura" || f.tipo === "componente";

/** Logo depois da última parte do grupo (ou dele), antes da estrutura e dos componentes, sem passar da barra de retrocesso. */
function posicao(doc: Documento, grupo: string): number {
  const limite = doc.retrocesso ?? doc.features.length;
  let pos = limite;
  for (let i = 0; i < limite; i++) if (doc.features[i].id === grupo || (!foraDoSolido(doc.features[i]) && idDaAeronave(doc.features[i]) === grupo)) pos = i + 1;
  return pos;
}

/** Põe as partes novas (sem `id`) no grupo, com nomes livres no documento. */
export function acrescentarPartes(doc: Documento, grupo: string, partes: Parte[]): Feature[] {
  return partes.map((p) => {
    const base = novaFeature(p.tipo, 1);
    const f = { ...base, ...structuredClone(p), id: base.id, aeronave: grupo, suprimida: false } as Feature;
    f.nome = nomeUnico(doc.features.map((x) => x.nome), p.nome);
    doc.features.splice(posicao(doc, grupo), 0, f);
    if (doc.retrocesso !== undefined) doc.retrocesso++;
    return f;
  });
}

/** Aplica a lista nova do grupo (troca de cauda): tira `removidas`, atualiza as que ficam e acrescenta as sem `id`. */
export function aplicarTroca(doc: Documento, grupo: string, lista: ParteOuNova[], removidas: string[]) {
  excluirRecursos(doc, new Set(removidas));
  for (const p of lista) {
    const id = (p as { id?: string }).id;
    if (!id) continue;
    const i = doc.features.findIndex((f) => f.id === id);
    if (i >= 0) doc.features[i] = p as Feature;
  }
  acrescentarPartes(doc, grupo, lista.filter((p) => !(p as { id?: string }).id) as Parte[]);
}

// ---------- excluir partes ----------

/** O recurso usa uma face ou aresta feita por `id` (nome persistente `<id>:<entidade>`). */
function usaFaceDe(f: Feature, id: string): boolean {
  const busca = (v: unknown): boolean => (typeof v === "string" ? v.startsWith(`${id}:`) : !!v && typeof v === "object" && Object.values(v).some(busca));
  return busca(f);
}

const eForma = (f: Feature) => f.tipo === "asa" || f.tipo === "fuselagem";

/**
 * O que sai junto com a parte, na ordem da árvore: a carenagem presa a ela, o que foi feito nas faces dela, o que depende
 * desses, e a estrutura para impressão quando não sobra asa nem fuselagem. A estrutura que ainda tem parte fica.
 * Componente comprado não sai com ninguém nem leva ninguém: `excluirRecursos` o solta no lugar.
 */
export function saiComAParte(features: Feature[], id: string): Feature[] {
  const fora = new Set([id]), parte = features.find((f) => f.id === id), grupo = parte && idDaAeronave(parte);
  if (parte?.tipo === "componente") return [];
  for (let antes = 0; antes !== fora.size; ) {
    antes = fora.size;
    for (const f of features) {
      if (fora.has(f.id) || f.tipo === "aeronave" || f.tipo === "estrutura") continue;
      if ([...fora].some((x) => citaId(f, x) || usaFaceDe(f, x))) fora.add(f.id);
    }
  }
  const sobra = features.some((f) => eForma(f) && !fora.has(f.id) && idDaAeronave(f) === grupo);
  if (grupo && !sobra) for (const f of features) if (f.tipo === "estrutura" && idDaAeronave(f) === grupo) fora.add(f.id);
  return features.filter((f) => f.id !== id && fora.has(f.id));
}

/** Tira os recursos sem deixar rastro: a carenagem excluída não volta sozinha e a estrutura esquece as partes que saíram. */
export function excluirDaAeronave(doc: Documento, ids: Set<string>) {
  anotarSemCarenagem(doc.features, ids);
  for (const f of doc.features) if (f.tipo === "estrutura") f.partes = f.partes.filter((p) => !ids.has(p.parte));
  excluirRecursos(doc, ids);
}

/** O que a pessoa lê antes de confirmar. */
export function textoDaExclusao(features: Feature[], id: string): string {
  const parte = features.find((f) => f.id === id);
  if (!parte) return "";
  const junto = saiComAParte(features, id), saem = new Set([id, ...junto.map((f) => f.id)]), nomes = (l: Feature[]) => l.map((f) => f.nome).join(", ");
  const l = [junto.length ? `Junto com ${parte.nome} ${junto.length > 1 ? "saem" : "sai"}: ${nomes(junto)}.` : `Só ${parte.nome} sai da aeronave.`];
  if (features.some((f) => f.tipo === "estrutura" && !saem.has(f.id) && f.partes.some((p) => p.parte === id))) l.push("A estrutura para impressão deixa de incluir esta parte.");
  const esbocos = features.filter((f) => esbocosAbsorvidos(parte).includes(f.id) && !saem.has(f.id));
  if (esbocos.length) l.push(`${nomes(esbocos)} continua na árvore.`);
  if (parte.tipo === "carenagem" && features.some((f) => f.tipo === "aeronave" && f.id === parte.aeronave && f.carenagemAutomatica))
    l.push("A carenagem automática não a cria de novo; para trazer de volta, use “Recriar as excluídas” no painel da Aeronave.");
  const soltos = features.filter((f) => f.tipo === "componente" && !saem.has(f.id) && [f.em, f.montadoEm].some((x) => x !== undefined && saem.has(x)));
  if (soltos.length) l.push(`${nomes(soltos)} ${soltos.length > 1 ? "ficam no lugar, soltos" : "fica no lugar, solto"} do que saiu.`);
  if (eForma(parte) && !features.some((f) => eForma(f) && !saem.has(f.id) && idDaAeronave(f) === idDaAeronave(parte)))
    l.push("É a última parte: a Aeronave fica vazia na árvore, pronta para recomeçar.");
  return [...l, "Dá para desfazer com ↶. Para só esconder, use o olho."].join("\n");
}

const retrato = (features: Feature[]) =>
  JSON.stringify(features.filter((f) => f.tipo === "aeronave" || (f.tipo !== "carenagem" && !foraDoSolido(f) && idDaAeronave(f))));

/**
 * Carenagem automática no passo que está sendo gravado: só quando um grupo ou parte mudou desde o passo anterior
 * (nunca ao abrir o documento, que não tem anterior, nem ao editar outra coisa da peça).
 */
export function completarCarenagens(doc: Documento, anterior: () => Feature[] | undefined) {
  if (!doc.features.some((f) => f.tipo === "aeronave")) return;
  const antes = anterior();
  if (antes && retrato(antes) !== retrato(doc.features)) inserirCarenagens(doc);
}
