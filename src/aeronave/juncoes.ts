// Carenagem automática do grupo Aeronave (docs/funcional/aeronave.md §6, "Como ficou a A7b"): recurso de verdade na
// árvore, um por par asa + fuselagem que se encostam. Funções puras; quem chama é a edição, nunca a abertura do arquivo.

import { novaFeature, type Documento, type Feature, type FeatureAsa } from "../model";
import { encosta } from "./carenagem";
import { aeronaveDe, idDaAeronave } from "./grupo";
import type { FeatureCarenagem, FeatureFuselagem } from "./tipos";

/** `depoisDe` = id da última parte do par na árvore. */
export interface CarenagemQueFalta { depoisDe: string; carenagem: FeatureCarenagem }

const doPar = (c: Feature, asa: string, fuselagem: string): c is FeatureCarenagem => c.tipo === "carenagem" && c.asa === asa && c.fuselagem === fuselagem;
/** A asa guiada por curvas só tem forma no kernel: a carenagem dela é criada à mão. */
const porCurvas = (a: FeatureAsa) => a.guiada && !!(a.curvaAtaque || a.curvaFuga || a.curvaDiedro);

/**
 * Carenagens a criar, na ordem da árvore. A mesma lista dá sempre o mesmo resultado, ids inclusive. Manual ou suprimida
 * conta como existente; grupo, asa e fuselagem precisam estar ativos.
 */
export function carenagensQueFaltam(features: Feature[]): CarenagemQueFalta[] {
  const ids = new Set(features.map((f) => f.id)), out: CarenagemQueFalta[] = [];
  let n = Math.max(0, ...features.map((f) => (f.tipo === "carenagem" ? Number(/^Carenagem(\d+)$/.exec(f.nome)?.[1] ?? 0) : 0)));
  features.forEach((ultima, i) => {
    if ((ultima.tipo !== "asa" && ultima.tipo !== "fuselagem") || ultima.suprimida) return;
    const g = aeronaveDe(ultima, features);
    if (!g || g.suprimida || !g.carenagemAutomatica) return;
    for (const par of features.slice(0, i)) {
      if (par.tipo !== (ultima.tipo === "asa" ? "fuselagem" : "asa") || par.suprimida || idDaAeronave(par) !== g.id) continue;
      const [asa, fus] = (ultima.tipo === "asa" ? [ultima, par] : [par, ultima]) as [FeatureAsa, FeatureFuselagem];
      if (features.some((c) => doPar(c, asa.id, fus.id)) || porCurvas(asa) || !encosta(asa, fus)) continue;
      let id = `car_${asa.id}_${fus.id}`; // livre, a menos que uma carenagem tenha trocado de par
      while (ids.has(id)) id += "_";
      ids.add(id);
      out.push({ depoisDe: ultima.id, carenagem: { ...(novaFeature("carenagem", ++n) as FeatureCarenagem), id, aeronave: g.id, asa: asa.id, fuselagem: fus.id } });
    }
  });
  return out;
}

/** Põe no documento as que faltam entre os recursos antes da barra de retrocesso; devolve as criadas. */
export function inserirCarenagens(doc: Pick<Documento, "features" | "retrocesso">): FeatureCarenagem[] {
  const novas = carenagensQueFaltam(doc.features.slice(0, doc.retrocesso));
  if (!novas.length) return [];
  doc.features = doc.features.flatMap((f) => [f, ...novas.filter((n) => n.depoisDe === f.id).map((n) => n.carenagem)]);
  if (doc.retrocesso !== undefined) doc.retrocesso += novas.length;
  return novas.map((n) => n.carenagem);
}

/**
 * Das que o usuário mandou excluir, as que devem ser suprimidas: com a automática do grupo ligada, a próxima edição
 * criaria de novo. Excluída junto com a asa, a fuselagem ou o grupo, ou havendo outra do mesmo par, sai de verdade.
 */
export function suprimirEmVezDeExcluir(features: Feature[], excluir: Set<string>): Set<string> {
  const ficam = features.filter((f) => !excluir.has(f.id)), out = new Set<string>();
  for (const c of features) {
    if (c.tipo !== "carenagem" || !excluir.has(c.id) || !aeronaveDe(c, ficam)?.carenagemAutomatica) continue;
    const [asa, fus] = [c.asa, c.fuselagem].map((id) => ficam.find((f) => f.id === id && idDaAeronave(f) === c.aeronave));
    if (asa?.tipo !== "asa" || fus?.tipo !== "fuselagem" || porCurvas(asa) || fus.modo === "extrusao") continue;
    if (![...ficam, ...features.filter((f) => out.has(f.id))].some((x) => doPar(x, c.asa, c.fuselagem))) out.add(c.id);
  }
  return out;
}
