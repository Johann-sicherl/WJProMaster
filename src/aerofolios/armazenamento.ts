// Aerofólios — catálogo importado guardado no aparelho (IndexedDB "wjaerofolios"): índice leve numa loja e
// coordenadas em outra, lidas só sob demanda. Não vai para o cofre (docs/funcional/aerofolios.md §4.7).

import { Armazem } from "../comum/armazem";
import type { ArquivoCatalogo, ItemIndice, PerfilGuardado } from "./catalogo";

const abrir = () => Armazem.abrir("wjaerofolios", ["indice", "perfis"]);
let banco: Promise<Armazem> | null = null;
const armazem = () => (banco ??= abrir());

type Linha = { id: string; item: ItemIndice };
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
  await a.porVarios("indice", novos.map((n) => ({ id: n.item.id, item: n.item })));
}
