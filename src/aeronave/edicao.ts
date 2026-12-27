// Edição do grupo Aeronave no documento (docs/funcional/aeronave.md, "Como ficou a A8b"): partes novas, troca de partes
// e a carenagem automática no mesmo passo. Funções puras (sem DOM e sem kernel), testadas em Node.

import { excluirRecursos } from "../dependencias";
import { nomeUnico, novaFeature, type Documento, type Feature } from "../model";
import { idDaAeronave } from "./grupo";
import { inserirCarenagens } from "./juncoes";
import type { Parte } from "./modelos";
import type { ParteOuNova } from "./painel";

/** Logo depois da última parte do grupo (ou dele), antes da estrutura e sem passar da barra de retrocesso. */
function posicao(doc: Documento, grupo: string): number {
  const limite = doc.retrocesso ?? doc.features.length;
  let pos = limite;
  for (let i = 0; i < limite; i++) if (doc.features[i].id === grupo || (doc.features[i].tipo !== "estrutura" && idDaAeronave(doc.features[i]) === grupo)) pos = i + 1;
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

const retrato = (features: Feature[]) =>
  JSON.stringify(features.filter((f) => f.tipo === "aeronave" || (f.tipo !== "carenagem" && f.tipo !== "estrutura" && idDaAeronave(f))));

/**
 * Carenagem automática no passo que está sendo gravado: só quando um grupo ou parte mudou desde o passo anterior
 * (nunca ao abrir o documento, que não tem anterior, nem ao editar outra coisa da peça).
 */
export function completarCarenagens(doc: Documento, anterior: () => Feature[] | undefined) {
  if (!doc.features.some((f) => f.tipo === "aeronave")) return;
  const antes = anterior();
  if (antes && retrato(antes) !== retrato(doc.features)) inserirCarenagens(doc);
}
