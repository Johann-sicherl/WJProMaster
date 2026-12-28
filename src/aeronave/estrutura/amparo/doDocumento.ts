// Amparo: do documento ao plano (docs/global/componentes-aeromodelo.md §5.11). Quais componentes pedem amparo, em que
// parte da Aeronave cada um está e o que, mudando nele, muda a malha. Puro, sem kernel nem DOM.

import { medidorDaCasca } from "../../../componentes/avisos";
import { faltaPara } from "../../../componentes/campos";
import { colocadosDe } from "../../../componentes/edicao";
import { receitaDa } from "../../../componentes/geradores/registro";
import { aplicar, compor, espelharLugar, inverso, lugarDaParte, lugarDaPose, unidades, type Lado, type Lugar } from "../../../componentes/lugar";
import { ehReceita } from "../../../componentes/receita";
import type { Categoria, V3 } from "../../../componentes/tipos";
import type { Documento, Feature, FeatureAsa, FeatureComponente, Ficha } from "../../../model";
import { estaSuprimida, lerPose } from "../../grupo";
import type { FeatureFuselagem } from "../../tipos";
import type { Forma } from "../forma";
import type { FeatureEstrutura } from "../tipos";
import { tipoDoAmparo } from "./regras";
import type { AjusteAmparo, ComponenteAmparado, FalhaDoAmparo } from "./tipos";

/** O que vai ao kernel: os componentes com amparo, quem os carrega (`amparo: "nenhum"`) e as fichas deles. */
export interface AmparosPedidos { componentes: FeatureComponente[]; fichas: Ficha[] }

/** Motor a combustão pede amparo e é recusado com motivo; hélice, braço e horn não pedem. */
function pede(c: Categoria): boolean {
  try { return tipoDoAmparo(c, "fuselagem") !== null; } catch { return true; }
}

/**
 * Só o que pode mudar a estrutura: sem Estrutura ativa na Aeronave, com amparo "nenhum", suprimido ou sem ficha no
 * arquivo, o componente fica de fora. Peso e fórmula não vão: mexer neles não conversa com o kernel.
 */
export function amparosPedidos(features: readonly Feature[], fichas: readonly Ficha[] | undefined): AmparosPedidos | undefined {
  if (!fichas?.length || !features.some((f) => f.tipo === "componente")) return undefined;
  const lista = features as Feature[], grupos = new Set(lista.flatMap((f) => (f.tipo === "estrutura" && !estaSuprimida(f, lista) ? [f.aeronave] : [])));
  const porId = new Map(lista.flatMap((f) => (f.tipo === "componente" && grupos.has(f.aeronave) ? [[f.id, f] as const] : []))), ficha = new Map(fichas.map((x) => [x.id, x]));
  const saem = new Map<string, FeatureComponente>();
  for (const c of porId.values()) {
    const x = ficha.get(c.ficha);
    if (c.amparo === "nenhum" || estaSuprimida(c, lista) || !x || !pede(x.categoria)) continue;
    saem.set(c.id, c);
    // a posição de um montado depende de quem o carrega
    for (let m = porId.get(c.montadoEm ?? ""); m && !saem.has(m.id); m = porId.get(m.montadoEm ?? "")) if (m.amparo === "nenhum" || !pede(ficha.get(m.ficha)?.categoria as Categoria) || estaSuprimida(m, lista)) saem.set(m.id, { ...m, amparo: "nenhum" }); else break;
  }
  if (!saem.size) return undefined;
  const componentes = [...saem.values()].map(({ id, tipo, nome, aeronave, ficha, em, montadoEm, pose, espelhar, amparo }): FeatureComponente =>
    ({ id, tipo, nome, suprimida: false, aeronave, ficha, ...(em !== undefined && { em }), ...(montadoEm !== undefined && { montadoEm }), pose, espelhar, amparo }));
  const usadas = new Set(componentes.map((c) => c.ficha));
  return { componentes, fichas: fichas.filter((x) => usadas.has(x.id)) };
}

export interface AmparosDaParte { amparados: ComponenteAmparado[]; recusados: FalhaDoAmparo[] }
export interface AmparosDaAeronave { partes: Map<string, AmparosDaParte>; semParte: FalhaDoAmparo[] }

const ajusteDe = (l: readonly AjusteAmparo[] | undefined, componente: string, lado: Lado) => {
  const n = lado === "original" ? 1 : -1;
  return l?.find((a) => a.componente === componente && a.lado === n) ?? l?.find((a) => a.componente === componente && a.lado === undefined);
};
/** Os ajustes que o plano precisa ver: o suprimido já tirou o componente da lista. */
export const ajustesQueValem = (l: readonly AjusteAmparo[] | undefined): AjusteAmparo[] => (l ?? []).filter((a) => !a.suprimido);

const redondo = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
const numeros = ({ r, t }: Lugar) => [...r.flat(), ...t].map(redondo);

/**
 * Cada unidade física na parte em que o amparo dela entra: a parte a que está presa ou, sem ela, a que contém o assento.
 * Na parte com cópia do outro lado, o amparo é feito uma vez e a cópia já o leva. `formaDe` devolve null na parte com erro.
 */
export function amparosDaAeronave(e: Pick<FeatureEstrutura, "aeronave" | "partes">, features: readonly Feature[], pedidos: AmparosPedidos | undefined, formaDe: (id: string) => Forma | null): AmparosDaAeronave {
  const partes = new Map<string, AmparosDaParte>(), semParte: FalhaDoAmparo[] = [], meus = pedidos?.componentes.filter((c) => c.aeronave === e.aeronave) ?? [];
  if (!meus.length) return { partes, semParte };
  const lista = features as Feature[], doc = { features: [...lista, ...meus], fichas: pedidos!.fichas } as Documento, colocados = colocadosDe(doc, e.aeronave);
  // a fuselagem vem antes: onde as duas se atravessam, é nela que o componente assenta
  const ativas = lista.filter((f): f is FeatureAsa | FeatureFuselagem => (f.tipo === "asa" || f.tipo === "fuselagem") && f.aeronave === e.aeronave && !estaSuprimida(f, lista)).sort((a, b) => Number(a.tipo === "asa") - Number(b.tipo === "asa"));
  const medidores = new Map<string, ((p: V3) => number) | null>();
  const dentro = (p: FeatureAsa | FeatureFuselagem, q: V3) => {
    if (!medidores.has(p.id)) { const forma = formaDe(p.id); medidores.set(p.id, forma && medidorDaCasca({ forma, parede: 0, inteira: p.tipo === "asa" && !!p.inteira })); }
    const medir = medidores.get(p.id);
    return !!medir && medir(q) <= 1e-6;
  };
  const naParte = (p: FeatureAsa | FeatureFuselagem, l: Lugar) => compor(inverso(lugarDaParte(lerPose(p.pose ?? {}))), l);
  const lugares = new Set<string>();

  // a ordem da árvore não muda a peça
  for (const u of unidades(colocados.componentes, colocados.partes).unidades.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.lado === "original" ? -1 : 1))) {
    const c = meus.find((x) => x.id === u.id)!, ficha = pedidos!.fichas.find((x) => x.id === c.ficha)!, quem = { componente: c.id, lado: u.lado, nome: c.nome };
    if (c.amparo === "nenhum") continue;
    const receita = receitaDa(ficha), assento: V3 = ehReceita(receita) ? receita.apoio.assento.ponto : [0, 0, 0];
    const presa = c.montadoEm === undefined && c.em !== undefined && colocados.partes.has(c.em) ? c.em : undefined;
    let parte = u.lado === "original" ? ativas.find((p) => p.id === presa) : undefined, lugar = parte ? lugarDaPose(c.pose) : u.lugar;
    if (!parte && presa !== undefined && !ativas.some((p) => p.id === presa)) continue; // a parte dele está suprimida: sem estrutura, sem amparo
    if (!parte) {
      // a cópia de uma parte espelhada é a mesma malha virada: o componente que cai nela vale do lado de cá
      const tentativas = [...ativas].sort((a, b) => Number(b.id === presa) - Number(a.id === presa)).flatMap((p) => [u.lugar, ...(p.espelhar ? [espelharLugar(u.lugar)] : [])].map((l) => ({ p, l: naParte(p, l) })));
      const achada = tentativas.find(({ p, l }) => dentro(p, aplicar(l, assento)));
      if (!achada) { semParte.push({ ...quem, motivo: "O componente não está dentro de nenhuma fuselagem nem asa desta Aeronave: leve-o para dentro de uma delas." }); continue; }
      ({ p: parte, l: lugar } = achada);
    }
    if (ajusteDe(e.partes.find((p) => p.parte === parte!.id)?.amparos, c.id, u.lado)?.suprimido) continue;
    // original e espelho que dão no mesmo lugar da parte são um amparo só
    const repetido = JSON.stringify([parte.id, c.id, numeros(lugar)]);
    if (lugares.has(repetido)) continue;
    lugares.add(repetido);
    if (!partes.has(parte.id)) partes.set(parte.id, { amparados: [], recusados: [] });
    const r = partes.get(parte.id)!;
    if (parte.tipo === "asa") r.recusados.push({ ...quem, motivo: "O amparo dentro da asa ainda não é gerado: por enquanto, só na fuselagem." });
    else if (!ehReceita(receita)) r.recusados.push({ ...quem, motivo: `A ficha não dá para o amparo. Falta: ${receita.falta.join("; ")}.` });
    else r.amparados.push({ ...quem, ficha, apoio: receita.apoio, lugar });
  }
  return { partes, semParte };
}

/** O que muda a malha: posição na parte, forma do apoio e medidas que faltam. Peso, nome e fontes da ficha, não. */
export const chaveDosAmparos = (l: readonly ComponenteAmparado[], ajustes: readonly AjusteAmparo[]) => [
  l.map(({ componente, lado, ficha, apoio, lugar }) => [componente, lado, ficha.categoria, { ...apoio, cargas: undefined }, faltaPara(ficha, "apoio"), numeros(lugar)]), ajustes,
];
