// Aerofólios — catálogo importado guardado no aparelho (IndexedDB "wjaerofolios"): índice leve numa loja e
// coordenadas em outra, lidas só sob demanda. Não vai para o cofre (docs/funcional/aerofolios.md §4.7).

import { Armazem } from "../comum/armazem";
import { formaDoPerfil, type LojaGuarda } from "./guardaPolares";
import type { ArquivoCatalogo, ItemIndice, PerfilGuardado } from "./catalogo";

const abrir = () => Armazem.abrir("wjaerofolios", ["indice", "perfis"]);
let banco: Promise<Armazem> | null = null;
const armazem = () => (banco ??= abrir());

/** `forma`: resumo das coordenadas, para a guarda das polares; falta nos importados antes da F6c-2 */
type Linha = { id: string; item: ItemIndice; forma?: string };
type Registro = { id: string; perfil: PerfilGuardado };

export async function lerIndice(): Promise<ItemIndice[]> {
  return (await (await armazem()).todos<Linha>("indice")).map((l) => l.item);
}

export async function lerPerfilGuardado(id: string): Promise<PerfilGuardado | null> {
  return (await (await armazem()).ler<Registro>("perfis", id))?.perfil ?? null;
}

/** Tudo o que já foi importado, para a importação reconhecer repetidos. */
export async function lerCatalogoGuardado(): Promise<ArquivoCatalogo> {
  const a = await armazem();
  const [itens, perfis] = await Promise.all([a.todos<Linha>("indice"), a.todos<Registro>("perfis")]);
  return { formato: "wjaerofolios", versao: 1, itens: itens.map((l) => l.item), perfis: Object.fromEntries(perfis.map((r) => [r.id, r.perfil])) };
}

/** Coordenadas primeiro: o índice nunca aponta para um perfil que não existe. */
export async function gravarPerfis(novos: { item: ItemIndice; perfil: PerfilGuardado }[]): Promise<void> {
  const a = await armazem();
  await a.porVarios("perfis", novos.map((n) => ({ id: n.item.id, perfil: n.perfil })));
  await a.porVarios("indice", novos.map((n) => ({ id: n.item.id, item: n.item, forma: formaDoPerfil(n.perfil) })));
}

/** Forma de cada perfil pedido, sem ler as coordenadas. As que faltam (importados antigos) são completadas uma vez. */
export async function lerFormas(ids: string[]): Promise<Map<string, string>> {
  const a = await armazem();
  const linhas = new Map((await a.todos<Linha>("indice")).map((l) => [l.id, l]));
  const formas = new Map<string, string>();
  const completadas: Linha[] = [];
  for (const id of ids) {
    const l = linhas.get(id);
    if (!l) continue;
    if (!l.forma) {
      const perfil = await lerPerfilGuardado(id);
      if (!perfil) continue;
      completadas.push({ ...l, forma: (l.forma = formaDoPerfil(perfil)) });
    }
    formas.set(id, l.forma);
  }
  if (completadas.length) await a.porVarios("indice", completadas).catch(() => {});
  return formas;
}

/** Guarda das polares: banco próprio, para um problema nela nunca atingir o catálogo. */
export async function lojaDasPolares(): Promise<LojaGuarda> {
  const a = await Armazem.abrir("wjpolares", ["condicoes"]);
  return {
    ler: (id) => a.ler("condicoes", id),
    por: (r) => a.porVarios("condicoes", [r]),
    apagar: (id) => a.apagar("condicoes", id),
    chaves: () => a.chaves("condicoes"),
  };
}
