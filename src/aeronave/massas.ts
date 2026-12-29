// Lista de massas da aeronave (docs/funcional/aeronave.md, "CG1"): cada item com origem, massa e ponto. Puro: do kernel só
// vêm os tipos. A soma é de `cg.ts`; aqui nenhuma massa ausente vira zero: o item fica com `massa` ou `centro` null e o motivo.
// Unidades: g e mm. Pontos no sistema da aeronave (X do nariz para a cauda, Y para cima, Z para a esquerda).

import { colocadosDe, fichaDe } from "../componentes/edicao";
import { receitaDa } from "../componentes/geradores/registro";
import { aplicar, massaDoComponente, unidades, type Lado } from "../componentes/lugar";
import { ehReceita } from "../componentes/receita";
import type { V3 } from "../componentes/tipos";
import type { ResultadoEstrutura } from "../kernel/estrutura";
import type { Documento, Feature, FeatureComponente } from "../model";
import { massaPorMetroDoTubo } from "./estrutura/longarina";
import { nomeDaPeca } from "./estrutura/resumo";

export type OrigemDaMassa = "estrutura" | "casca" | "componente" | "tubo" | "lastro" | "digitada";

export interface ItemDeMassa {
  /** `origem:id`; as duas unidades de um item espelhado têm a mesma chave e andam juntas */
  chave: string;
  origem: OrigemDaMassa;
  nome: string;
  lado: Lado;
  /** g; null = sem dado (nunca zero) */
  massa: number | null;
  /** centro de massa na aeronave (mm); null = lugar desconhecido */
  centro: V3 | null;
  /** calculada ou estimada, não pesada nem do fabricante */
  aprox: boolean;
  /** por que falta a massa ou o lugar */
  motivo?: string;
}

const serve = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const ponto = (p: readonly number[] | null | undefined): p is V3 => !!p && p.length === 3 && p.every(Number.isFinite);

/** Um item, ou dois se espelhado em Z = 0. Massa que não é número maior que zero e ponto torto viram falta, com motivo. */
function item(origem: OrigemDaMassa, d: { id: string; nome: string; massa: number | null; centro: V3 | null; aprox?: boolean; motivo?: string; espelhar?: boolean }): ItemDeMassa[] {
  const massa = serve(d.massa) ? d.massa : null, centro = ponto(d.centro) ? d.centro : null;
  const motivo = massa === null ? d.motivo ?? "Sem massa informada." : centro ? undefined : d.motivo ?? "Sem posição informada.";
  const um: ItemDeMassa = { chave: `${origem}:${d.id}`, origem, nome: d.nome, lado: "original", massa, centro, aprox: !!d.aprox, ...(motivo && { motivo }) };
  return d.espelhar ? [um, { ...um, lado: "espelho", centro: centro && [centro[0], centro[1], 0 - centro[2]] }] : [um];
}

// ---------- impressos ----------

/** `enchimento` de 0 a 1 (ausente = 1, maciço); abaixo de 1, `parede` (mm) é a casca maciça em volta. */
export interface MaterialDaMassa { /** g/cm³ */ densidade: number; enchimento?: number; parede?: number }

/**
 * g de um sólido impresso: parede maciça (área × espessura, sem passar do volume) mais o miolo no enchimento pedido.
 * Texto = por que não dá para calcular. A área × espessura conta os cantos duas vezes: erra para mais em peça pequena.
 */
export function massaImpressa(volume: number, area: number | undefined, m: MaterialDaMassa | undefined): number | string {
  if (!serve(volume)) return "O corpo não tem volume.";
  if (!m || !serve(m.densidade)) return "Sem material: informe a densidade.";
  const e = m.enchimento ?? 1;
  if (!(e >= 0 && e <= 1)) return "O enchimento vai de 0 a 100 %.";
  if (e === 1) return (volume / 1000) * m.densidade;
  if (!serve(area) || !serve(m.parede)) return "Com enchimento abaixo de 100 %, falta a área do corpo ou a espessura da parede.";
  const cheio = Math.min(volume, area * m.parede);
  return ((cheio + e * (volume - cheio)) / 1000) * m.densidade;
}

/**
 * As peças da estrutura gerada. A parte sem geração em dia e a peça que falhou entram como falta. Sem `densidade` (g/cm³),
 * vale a da própria estrutura. O enchimento não entra: a malha da estrutura já é só parede e reforço, tudo maciço.
 */
export function massasDaEstrutura(r: ResultadoEstrutura | undefined, densidade?: number): ItemDeMassa[] {
  return (r?.partes ?? []).flatMap((p) => {
    const falta = (motivo: string) => item("estrutura", { id: p.parte, nome: p.nome, massa: null, centro: null, motivo });
    if (p.estado === "naoGerada") return falta("A estrutura desta parte ainda não foi gerada.");
    if (p.estado === "desatualizada") return falta("A parte mudou depois de gerada: atualize a estrutura.");
    if (p.estado === "falhou" || !p.pecas.length) return falta(p.motivo ?? "A estrutura desta parte não saiu.");
    return p.pecas.flatMap((x) => {
      const id = [p.parte, x.lado, x.numero].filter((v) => v !== undefined).join("#"), nome = nomeDaPeca(p, x);
      if (x.erro !== undefined || x.copia === undefined) return item("estrutura", { id, nome, massa: null, centro: null, motivo: x.erro ?? "A peça não saiu." });
      return item("estrutura", { id, nome, massa: densidade === undefined ? x.massa : (x.volume / 1000) * densidade, centro: x.centro, aprox: true });
    });
  });
}

/** Parte impressa como modelada, sem Estrutura. Com `enchimento` abaixo de 1 o centro do sólido é aproximação do centro de massa. */
export interface CascaDaMassa { /** `id` da parte */ parte: string; nome: string; /** mm³ */ volume: number; /** mm² */ area?: number; centro: V3; material?: MaterialDaMassa }
export const massasDasCascas = (cascas: readonly CascaDaMassa[]): ItemDeMassa[] => cascas.flatMap((c) => {
  const m = massaImpressa(c.volume, c.area, c.material);
  return item("casca", { id: c.parte, nome: c.nome, centro: c.centro, aprox: true, ...(typeof m === "string" ? { massa: null, motivo: m } : { massa: m }) });
});

// ---------- componentes, tubos e digitadas ----------

/** Os componentes ativos da aeronave, com os espelhados. `ativas` = o que está acima da barra de retrocesso; ausente = todos. */
export function massasDosComponentes(doc: Documento, aeronave: string, ativas: readonly Feature[] = doc.features): ItemDeMassa[] {
  const { componentes, partes } = colocadosDe(doc, aeronave), r = unidades(componentes, partes), soltos = new Set(r.soltos);
  const vivos = new Map(ativas.filter((f): f is FeatureComponente => f.tipo === "componente" && !f.suprimida).map((f) => [f.id, f]));
  return r.unidades.flatMap((u) => {
    const f = vivos.get(u.id);
    if (!f) return [];
    const ficha = fichaDe(doc, f), massa = massaDoComponente(f.massa, ficha), receita = receitaDa(ficha), solto = soltos.has(f.id);
    const motivo = !massa ? "Sem massa na ficha: pese e digite no componente."
      : solto ? "A parte ou o componente em que ele se prende não existe mais: não dá para saber onde ele fica."
        : ehReceita(receita) ? undefined : `Sem centro de massa: ${receita.falta.join("; ")}.`;
    const centro = !solto && ehReceita(receita) ? aplicar(u.lugar, receita.centroDeMassa) : null;
    return item("componente", { id: f.id, nome: f.nome, massa: massa?.massa ?? null, centro, aprox: massa?.aprox, motivo }).map((i) => ({ ...i, lado: u.lado }));
  });
}

/** Tubo reto entre dois pontos da aeronave (mm). `interno` 0 = vareta maciça; `massaPorMetro` (g/m) vence a densidade (g/cm³). */
export interface TuboDaMassa { id: string; nome: string; de: V3; ate: V3; externo: number; interno?: number; massaPorMetro?: number; densidade?: number; espelhar?: boolean }
export const massasDosTubos = (tubos: readonly TuboDaMassa[]): ItemDeMassa[] => tubos.flatMap((t) => {
  const { id, nome, de, ate, espelhar, interno } = t, comprimento = Math.hypot(...de.map((v, i) => ate[i] - v)), porFicha = serve(t.massaPorMetro);
  const porMetro = porFicha ? t.massaPorMetro
    : serve(t.densidade) && serve(t.externo) && interno !== undefined && interno >= 0 && interno < t.externo ? massaPorMetroDoTubo({ externo: t.externo, interno, densidade: t.densidade }) : undefined;
  return item("tubo", {
    id, nome, espelhar, massa: porMetro === undefined ? null : (porMetro * comprimento) / 1000, centro: de.map((v, i) => (v + ate[i]) / 2) as V3, aprox: !porFicha,
    motivo: porMetro === undefined ? "Informe os gramas por metro, ou a densidade com os diâmetros externo e interno." : "O tubo não tem comprimento.",
  });
});

/** Lastro ou massa digitada (cola, pintura, fios…), num ponto da aeronave. */
export interface MassaDigitada { id: string; nome: string; massa: number | null; centro: V3 | null; espelhar?: boolean }
export const massasDigitadas = (origem: "lastro" | "digitada", l: readonly MassaDigitada[]): ItemDeMassa[] => l.flatMap((d) => item(origem, d));

// ---------- tudo junto ----------

export interface FontesDeMassa {
  estrutura?: ItemDeMassa[];
  cascas?: CascaDaMassa[];
  componentes?: ItemDeMassa[];
  tubos?: TuboDaMassa[];
  lastros?: MassaDigitada[];
  digitadas?: MassaDigitada[];
}

/** Junta as fontes. A casca de uma parte que tem Estrutura fica de fora, gerada ou não: é a mesma parte, e somaria duas vezes. */
export function juntarMassas(f: FontesDeMassa): ItemDeMassa[] {
  const estrutura = f.estrutura ?? [], comEstrutura = new Set(estrutura.map((i) => i.chave.slice("estrutura:".length).split("#")[0]));
  return [
    ...estrutura, ...massasDasCascas((f.cascas ?? []).filter((c) => !comEstrutura.has(c.parte))), ...(f.componentes ?? []),
    ...massasDosTubos(f.tubos ?? []), ...massasDigitadas("lastro", f.lastros ?? []), ...massasDigitadas("digitada", f.digitadas ?? []),
  ];
}
