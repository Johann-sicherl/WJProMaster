// Conferência dos componentes de uma peça: quem pode se tocar e quem passa da casca (docs/global/componentes-aeromodelo.md
// §3.6 e §3.7). Junta o documento às contas de `avisos.ts`. Conta pura, em pedaços: quem chama decide quando parar.

import { formaDaAsa, formaDaFuselagem } from "../aeronave/estrutura/forma";
import { estaSuprimida, lerPose } from "../aeronave/grupo";
import type { FeatureFuselagem } from "../aeronave/tipos";
import type { Documento, Feature, FeatureAsa, FeatureComponente } from "../model";
import { colisoes, foraDasCascas, type Avaliado, type Aviso, type CascaDaPeca } from "./avisos";
import { colocadosDe, fichaDe } from "./edicao";
import { encaixeDa, receitaDa } from "./geradores/registro";
import { aplicar, compor, unidades, type Lugar, type Unidade } from "./lugar";
import { ehReceita } from "./receita";
import type { Apoio, Categoria } from "./tipos";

export interface Conferencia {
  /** por componente, do pior para o menor */
  avisos: Map<string, string[]>;
  /** componentes que passam das cascas conferidas numa peça com parte que não dá para conferir, e o motivo */
  naoConferidos: Map<string, string>;
}

/** Avisos por componente; o resto vira "e mais N". */
const QUANTOS = 3;
/** mm entre a origem de um e o encaixe do outro para valer como montado, sem o vínculo no documento */
const NO_ENCAIXE = 1;
const MONTA_EM: Partial<Record<Categoria, Categoria>> = { helice: "motorEletrico", braco: "servo" };

const guardar = <V>(teto: number) => {
  const m = new Map<string, V>();
  return (chave: string, criar: () => V): V => {
    let v = m.get(chave);
    if (v === undefined) {
      v = criar();
      if (m.size >= teto) m.clear();
      m.set(chave, v);
    }
    return v;
  };
};
const apoios = guardar<{ apoio: Apoio; encaixe: Lugar } | null>(200);
/** O caro (volta da casca, componente a componente) não se repete: arrastar um refaz a conta só dele. */
const passagens = guardar<{ medida: number; texto: string } | null>(500);
let medidas: { chave: string; medir: (a: Avaliado, em?: string) => Aviso | null; usos: number } | null = null;

type Dona = FeatureAsa | FeatureFuselagem;
/** As partes que dão para conferir e as que não dão, com o motivo. */
function cascasDe(doc: Documento, ativas: readonly Feature[], grupo: string) {
  const estrutura = ativas.find((f) => f.tipo === "estrutura" && f.aeronave === grupo && !f.suprimida), cascas: CascaDaPeca[] = [], fora: string[] = [];
  const parede = estrutura?.tipo === "estrutura" ? estrutura.filete * estrutura.paredes : 0;
  const partes = ativas.filter((f): f is Dona => (f.tipo === "asa" || f.tipo === "fuselagem") && f.aeronave === grupo && !estaSuprimida(f, doc.features));
  const chave = JSON.stringify([parede, partes]);
  const montar = () => {
    for (const f of partes) {
      try {
        if (f.tipo === "asa" && f.guiada) throw new Error("A forma dela sai de curvas do esboço.");
        const pose = lerPose(f.pose ?? {});
        cascas.push({ id: f.id, forma: f.tipo === "asa" ? formaDaAsa(f) : formaDaFuselagem(f), parede, pose, inteira: f.tipo === "asa" && f.inteira, espelhar: !!f.espelhar });
      } catch (e) { fora.push(`${f.nome}: ${(e as Error).message}`); }
    }
    return { cascas, fora };
  };
  return { chave, montar };
}
const lidas = guardar<ReturnType<ReturnType<typeof cascasDe>["montar"]>>(8);

/** Hélice no eixo do motor e braço na estria do servo: contam como montados. */
function noEncaixe(itens: { a: Avaliado; categoria: string; encaixe: Lugar }[]) {
  for (const x of itens) {
    const em = MONTA_EM[x.categoria as Categoria];
    if (!em || x.a.unidade.montadoEm) continue;
    const mae = itens.find((y) => y.categoria === em && y.a.unidade !== x.a.unidade
      && Math.hypot(...aplicar(compor(y.a.unidade.lugar, y.encaixe), [0, 0, 0]).map((v, i) => v - x.a.unidade.lugar.t[i])) <= NO_ENCAIXE);
    if (mae) x.a.unidade = { ...x.a.unidade, montadoEm: { id: mae.a.unidade.id, lado: mae.a.unidade.lado } };
  }
}

/** Um passo por componente; o valor final é o resultado. */
export function* conferirComponentes(doc: Documento, ativas: readonly Feature[]): Generator<void, Conferencia> {
  const achados = new Map<string, { medida: number; texto: string }[]>(), naoConferidos = new Map<string, string>();
  const juntar = (id: string, a: { medida: number; texto: string }) => { const l = achados.get(id); if (l) l.push(a); else achados.set(id, [a]); };
  const vivos = new Map(ativas.filter((f): f is FeatureComponente => f.tipo === "componente" && !f.suprimida).map((f) => [f.id, f]));
  for (const grupo of new Set([...vivos.values()].map((f) => f.aeronave))) {
    const dona = ativas.find((f) => f.id === grupo && f.tipo === "aeronave");
    if (!dona || dona.suprimida) continue;
    const { componentes, partes } = colocadosDe(doc, grupo), r = unidades(componentes, partes), soltos = new Set(r.soltos);
    const itens = r.unidades.flatMap((unidade: Unidade) => {
      const f = vivos.get(unidade.id), ficha = f && !soltos.has(f.id) ? fichaDe(doc, f) : undefined;
      if (!f || !ficha) return [];
      const g = apoios(JSON.stringify(ficha), () => { const x = receitaDa(ficha); return ehReceita(x) ? { apoio: x.apoio, encaixe: encaixeDa(ficha) } : null; });
      return g ? [{ a: { unidade, nome: f.nome, apoio: g.apoio } as Avaliado, categoria: ficha.categoria, encaixe: g.encaixe }] : [];
    });
    noEncaixe(itens);
    yield;
    for (const a of colisoes(itens.map((x) => x.a))) for (const id of new Set(a.quem.map((q) => q.id))) juntar(id, a);
    const c = cascasDe(doc, ativas, grupo), { cascas, fora } = lidas(c.chave, c.montar);
    if (!cascas.length && !fora.length) continue;
    // as voltas guardadas pelo medidor crescem com o uso
    if (medidas?.chave !== c.chave || medidas.usos > 300) medidas = { chave: c.chave, medir: foraDasCascas(cascas), usos: 0 };
    const { medir } = medidas;
    for (const { a } of itens) {
      if (a.unidade.lado === "espelho" || a.apoio.podeFicarFora) continue;
      yield;
      const { em, montadoEm } = vivos.get(a.unidade.id)!, preso = montadoEm === undefined ? em : undefined;
      const p = passagens(JSON.stringify([c.chave, preso, a.nome, a.unidade.lugar, a.apoio.blocos]), () => { if (medidas) medidas.usos++; return medir(a, preso); });
      if (!p) continue;
      if (fora.length) naoConferidos.set(a.unidade.id, `Dentro ou fora da casca: não conferido. ${fora.join(" ")}`);
      else juntar(a.unidade.id, p);
    }
  }
  const avisos = new Map([...achados].map(([id, l]) => {
    l.sort((a, b) => b.medida - a.medida);
    return [id, [...l.slice(0, QUANTOS).map((x) => x.texto), ...(l.length > QUANTOS ? [`E mais ${l.length - QUANTOS}.`] : [])]];
  }));
  return { avisos, naoConferidos };
}
