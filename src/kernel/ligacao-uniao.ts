// Liga o motor da união da Aeronave (uniao-aeronave.ts) às partes guardadas (partes.ts): quando unir, o que reaproveitar,
// quais corpos da peça cada união substitui e o que avisar (docs/funcional/aeronave.md §6, "A12, ligação").

import type { Shape3D } from "replicad";
import type { FeatureFuselagem } from "../aeronave/tipos";
import { volumeCentro } from "./avaliar";
import { toleranciaStl } from "../aeronave/uniao";
import type { TrechoDaAsa } from "./carenagem";
import { chaveDaParte, dadosDoRecurso, juntar, type PartesDaReconstrucao, type PedidoParte } from "./partes";
import { ehFatal, type ErroFeature } from "./regenerar";
import { listarSolidos, listarTopo } from "./topologia";
import { ErroUniao, maiorMedida, stepDaAeronave, stlDaAeronave, stlDeCorpos, unirAeronave, type AeronaveUnida, type ParteDaUniao } from "./uniao-aeronave";
import { comumSolidos } from "./booleanas";

/** Parte fixa entregue nesta reconstrução. As superfícies móveis não entram: ficam corpos à parte e não refazem a união. */
export interface PecaDaUniao extends Pick<ParteDaUniao, "id" | "nome" | "espelhada" | "asa"> {
  tipo: "fuselagem" | "asa" | "carenagem";
  trechos?: TrechoDaAsa[];
  /** fuselagem: o recurso, que dá a tolerância da malha da tela */
  fuselagem?: FeatureFuselagem;
}

export interface GrupoDaUniao {
  id: string;
  partes: PecaDaUniao[];
  /** superfícies móveis: `chave` = `chaveDaParte`, `asa` = id da asa dona, `nome` = como aparece no aviso */
  moveis: { chave: string; asa: string; nome: string }[];
  /** `unir: "sempre"` que deu certo: a peça já tem o corpo unido */
  naArvore: boolean;
}

/** O que uma reconstrução deixou para unir ao exportar e ao medir. */
export interface AeronavesDaPeca { partes: PartesDaReconstrucao; grupos: GrupoDaUniao[] }

interface Extra { maior: number; donas: string[] }
type Unida = Pick<AeronaveUnida, "solido" | "faces" | "maior">;

const ITEM = "uniao";
/** Última recusa de cada grupo: a união que falha leva segundos e não é tentada de novo sem mudança. */
const recusas = new Map<string, { chave: string; erro: ErroUniao }>();

function pedido(g: GrupoDaUniao): PedidoParte<Extra> {
  const fus = g.partes.find((p) => p.fuselagem)?.fuselagem;
  return {
    recurso: g.id, item: ITEM, depende: g.partes.map((p) => p.id),
    // a fuselagem primeiro: `toleranciaDaTela`. Os trechos já estão na chave da carenagem
    dados: [fus ? dadosDoRecurso(fus) : null, g.partes.map(({ id, tipo, espelhada, asa }) => [id, tipo, !!espelhada, asa])],
    calcular(forma) {
      const copias = g.partes.map((p) => forma(p.id));
      try {
        const u = unirAeronave(g.partes.map((p, i): ParteDaUniao => ({ id: p.id, nome: p.nome, tipo: p.tipo, espelhada: p.espelhada, asa: p.asa, trechos: p.trechos, solido: copias[i] })));
        // nomes de face: os das partes já estão no registro, que reconhece as faces da união pela posição
        return { solido: u.solido, faces: [], avisos: u.avisos, extra: { maior: u.maior, donas: u.faces.map((f) => f.parte) } };
      } finally {
        for (const s of copias) s.delete();
      }
    },
  };
}

/** A união do grupo: guardada, ou calculada agora. Recusa é `ErroUniao`. */
function unir(partes: PartesDaReconstrucao, g: GrupoDaUniao): Unida & { avisos: string[] } {
  const p = pedido(g), chave = `${partes.chave(p)}\n${g.partes.map((x) => x.nome).join("\n")}`, r = recusas.get(g.id);
  if (r?.chave === chave) throw r.erro;
  recusas.delete(g.id);
  try {
    const { solido, avisos, extra } = partes.obter(p), { maior, donas } = extra!;
    return { solido: listarSolidos(solido)[0], avisos, maior, faces: listarTopo(solido, "face").map((face, i) => ({ parte: donas[i], face })) };
  } catch (e) {
    if (ehFatal(e)) throw e;
    const erro = e instanceof ErroUniao ? e : new ErroUniao("União da aeronave: o kernel não conseguiu unir as partes. Mude um pouco a posição ou as medidas.", g.partes.map((x) => x.id));
    recusas.set(g.id, { chave, erro });
    throw erro;
  }
}

/** Volume comum (mm³) de cada par móvel × parte, pela chave das duas: a booleana leva segundos. */
const comuns = new Map<string, number>();
const SEM_CONTATO = 1; // mm³: encosto e ruído não são invasão

const caixasSeCruzam = (a: Shape3D, b: Shape3D) => {
  const [p, q] = [a, b].map((s) => s.boundingBox.bounds);
  return [0, 1, 2].every((k) => p[0][k] < q[1][k] && q[0][k] < p[1][k]);
};

function volumeComum(partes: PartesDaReconstrucao, movel: string, parte: string): number {
  const chave = partes.chave({ dados: null, depende: [movel, parte] });
  let v = comuns.get(chave);
  if (v !== undefined) return v;
  v = 0;
  for (const a of partes.solidosDe(movel)) {
    for (const b of partes.solidosDe(parte)) {
      if (!caixasSeCruzam(a, b)) continue;
      try {
        // cópias: a booleana do replicad não pode mexer nos sólidos da peça
        const x = a.clone(), y = b.clone(), c = comumSolidos(x, y);
        for (const s of listarSolidos(c)) v += volumeCentro(s).volume;
        for (const s of [x, y, c]) s.delete();
      } catch (e) {
        if (ehFatal(e)) throw e;
      }
    }
  }
  if (comuns.size >= 500) comuns.clear();
  comuns.set(chave, v);
  return v;
}

/**
 * Superfícies móveis que invadem outra parte da aeronave (a própria asa não conta: o lugar delas é cortado nela). A união
 * sai mesmo assim; um aviso por superfície, com a cópia espelhada junto.
 */
function invasoes(partes: PartesDaReconstrucao, g: GrupoDaUniao) {
  const achadas = new Map<string, Set<PecaDaUniao>>();
  for (const m of g.moveis) {
    for (const p of g.partes) {
      if (p.id === m.asa || volumeComum(partes, m.chave, p.id) <= SEM_CONTATO) continue;
      achadas.set(m.nome, (achadas.get(m.nome) ?? new Set()).add(p));
    }
  }
  return [...achadas].map(([nome, ps]) => ({
    mensagem: `${nome} invade ${nomes([...ps])}: a aeronave foi unida, mas os dois ocupam o mesmo espaço (conta duas vezes na massa). Mude o começo ou o fim da superfície, ou a posição das partes.`,
    partes: [...ps].map((p) => p.id),
  }));
}

const hashes = (s: Shape3D[]) => new Set(s.map((x) => x.hashCode));
/** Partes que não estão na peça como saíram do motor delas (cortadas, filetadas, movidas, fundidas ou apagadas). */
const mexidas = (partes: PartesDaReconstrucao, g: GrupoDaUniao, naPeca: Set<number>) =>
  g.partes.filter((p) => !partes.solidosDe(p.id).every((s) => naPeca.has(s.hashCode)));

function facesDe(s: Shape3D): number[] {
  return listarTopo(s, "face").map((f) => {
    const h = f.hashCode;
    f.delete();
    return h;
  });
}

/**
 * Corpos da peça que são de um grupo que não uniu (partes e superfícies móveis), com a regra de tolerância da aeronave:
 * o corpo intacto; o cortado ou filetado, pelas faces que sobraram; o movido, pelo volume, se não houver outro igual.
 * Na dúvida o corpo fica fora, na tolerância fina. A medida é a da maior parte, não a do conjunto: uma parte perdida
 * longe das outras não engrossa a malha.
 */
function corposSeparados(partes: PartesDaReconstrucao, g: GrupoDaUniao, corpos: Shape3D[]): CorposSeparados {
  const meus = [...g.partes.map((p) => p.id), ...g.moveis.map((m) => m.chave)].flatMap((id) => partes.solidosDe(id)), inteiros = hashes(meus), naPeca = hashes(corpos);
  const achados = new Set(corpos.filter((s) => inteiros.has(s.hashCode)));
  let somem = meus.filter((s) => !naPeca.has(s.hashCode));
  if (somem.length) {
    const dona = new Map(somem.flatMap((s) => facesDe(s).map((h) => [h, s] as const))), cortadas = new Set<Shape3D>();
    for (const s of corpos) {
      const d = achados.has(s) ? [] : facesDe(s).flatMap((h) => dona.get(h) ?? []);
      if (d.length) achados.add(s);
      for (const x of d) cortadas.add(x);
    }
    somem = somem.filter((s) => !cortadas.has(s));
  }
  if (somem.length) {
    const medir = (l: Shape3D[]) => l.map((s) => ({ s, v: volumeCentro(s).volume })), movidas = medir(somem), livres = medir(corpos.filter((s) => !achados.has(s)));
    const iguais = (l: typeof livres, v: number) => l.filter((x) => Math.abs(x.v / v - 1) < 1e-6);
    for (const { s, v } of livres) {
      const n = iguais(movidas, v).length;
      if (n && iguais(livres, v).length <= n) achados.add(s);
    }
  }
  return { corpos: [...achados], tolerancia: toleranciaStl(Math.max(...g.partes.map((p) => maiorMedida(partes.solidosDe(p.id))))) };
}

const nomes = (ps: PecaDaUniao[]) => ps.map((p) => p.nome).join(", ");

/** União na reconstrução: a peça com o corpo unido no lugar das partes, ou a mesma peça e o aviso. */
export function unirNaPeca(partes: PartesDaReconstrucao, g: GrupoDaUniao, peca: Shape3D): { peca: Shape3D; avisos: ErroFeature[] } {
  const corpos = listarSolidos(peca), ruins = mexidas(partes, g, hashes(corpos)), avisar = (mensagem: string, ids?: string[]) => ({ id: g.id, mensagem, partes: ids });
  if (ruins.length) return { peca, avisos: [avisar(`A aeronave não foi unida: um recurso entre as partes mexeu em ${nomes(ruins)}. Ponha esse recurso depois de todas as partes. Os corpos continuam separados.`, ruins.map((p) => p.id))] };
  try {
    const u = unir(partes, g), saem = hashes(g.partes.flatMap((p) => partes.solidosDe(p.id)));
    g.naArvore = true;
    const avisos = [...u.avisos.map((m) => avisar(m)), ...invasoes(partes, g).map((i) => avisar(i.mensagem, i.partes))];
    return { peca: juntar([u.solido, ...corpos.filter((s) => !saem.has(s.hashCode))]), avisos };
  } catch (e) {
    if (!(e instanceof ErroUniao)) throw e;
    return { peca, avisos: [avisar(`${e.message} As partes continuam em corpos separados.`, e.partes)] };
  }
}

interface CorposSeparados { corpos: Shape3D[]; tolerancia: number }

/** Corpos que valem na exportação e na massa. */
export interface CorposDaPeca {
  /** uma aeronave unida por grupo que uniu; null = nenhuma, e vale a peça como está na tela */
  aeronave: AeronaveUnida | null;
  /** corpos que não são da aeronave, e os de grupo que não uniu */
  outros: Shape3D[];
  /** maior medida das uniões que já estão na árvore (0 = nenhuma): a pele da fuselagem pede a tolerância delas */
  maior: number;
  /** os de cada grupo que não uniu (estão também em `outros`); só o STL precisa */
  separados: () => CorposSeparados[];
  avisos: ErroFeature[];
}

export function corposParaSair(a: AeronavesDaPeca, peca: Shape3D): CorposDaPeca {
  const { partes } = a, corpos = listarSolidos(peca), naPeca = hashes(corpos), avisos: ErroFeature[] = [], recusados: GrupoDaUniao[] = [];
  const separados = () => recusados.map((g) => corposSeparados(partes, g, corpos));
  const unidas: (Unida & { id: string })[] = [], saem = new Set<number>(), daAeronave = new Map<number, string>();
  let maior = 0;
  for (const g of a.grupos) {
    const avisar = (mensagem: string, ids?: string[]) => avisos.push({ id: g.id, mensagem, partes: ids });
    if (g.naArvore) maior = Math.max(maior, (partes.extraDe(chaveDaParte(g.id, ITEM)) as Extra).maior);
    const ruins = g.naArvore ? [] : mexidas(partes, g, naPeca);
    if (ruins.length) {
      recusados.push(g);
      avisar(`A aeronave não foi unida: um recurso mexeu em ${nomes(ruins)} (corte, filete, mover, mesclar…). Os corpos saem separados, como na tela, e o material em comum conta duas vezes na massa. Para o recurso valer na aeronave unida, escolha unir sempre no grupo e deixe o recurso depois das partes.`, ruins.map((p) => p.id));
      continue;
    }
    const ids = g.naArvore ? [chaveDaParte(g.id, ITEM)] : g.partes.map((p) => p.id), meus = ids.flatMap((id) => partes.solidosDe(id));
    // unida na árvore e depois filetada ou cortada: o corpo da peça já é o certo
    if (!meus.every((s) => naPeca.has(s.hashCode))) continue;
    try {
      const u = unir(partes, g);
      u.avisos.forEach((m) => avisar(m));
      invasoes(partes, g).forEach((i) => avisar(i.mensagem, i.partes));
      unidas.push({ ...u, id: g.id });
      for (const s of meus) saem.add(s.hashCode);
      for (const m of g.moveis) for (const s of partes.solidosDe(m.chave)) daAeronave.set(s.hashCode, m.chave);
    } catch (e) {
      if (!(e instanceof ErroUniao)) throw e;
      recusados.push(g);
      avisar(`${e.message} Os corpos saem separados, como na tela, e o material em comum conta duas vezes na massa.`, e.partes);
    }
  }
  if (!unidas.length) return { aeronave: null, outros: corpos, maior, separados, avisos };
  const ficam = corpos.filter((s) => !saem.has(s.hashCode)), moveis = ficam.filter((s) => daAeronave.has(s.hashCode));
  const [u, ...mais] = unidas;
  return {
    aeronave: {
      solido: u.solido, faces: u.faces, maior: Math.max(...unidas.map((x) => x.maior)), avisos: [], volume: 0, centro: [0, 0, 0],
      moveis: [...mais.map((x) => ({ parte: x.id, solido: x.solido })), ...moveis.map((s) => ({ parte: daAeronave.get(s.hashCode)!, solido: s }))],
    },
    outros: ficam.filter((s) => !daAeronave.has(s.hashCode)), maior, separados, avisos,
  };
}

/** Um corpo só com tudo o que sai, para medir a massa. */
export const juntarCorpos = (c: CorposDaPeca): Shape3D => juntar([...(c.aeronave ? [c.aeronave.solido, ...c.aeronave.moveis.map((m) => m.solido)] : []), ...c.outros]);

/** Arquivo com a aeronave unida, ou com as partes separadas no STL; null = a peça sai pelo caminho comum. */
export function arquivoDaAeronave(c: CorposDaPeca, formato: "step" | "stl"): Blob | null {
  if (formato === "step") return c.aeronave && stepDaAeronave(c.aeronave, c.outros);
  const separados = c.separados();
  if (!c.aeronave && !separados.length) return null;
  const tolerancias = new Map(separados.flatMap((g) => g.corpos.map((s) => [s.hashCode, g.tolerancia])));
  const outros = c.outros.map((solido) => ({ solido, tolerancia: tolerancias.get(solido.hashCode) ?? toleranciaDosOutros(c) }));
  return c.aeronave ? stlDaAeronave(c.aeronave, undefined, outros) : stlDeCorpos(outros);
}

/** Os outros corpos têm a tolerância de toda peça (0,01 mm), a menos que um deles seja uma aeronave já unida. */
export const toleranciaDosOutros = (c: Pick<CorposDaPeca, "maior">) => (c.maior ? toleranciaStl(c.maior) : 0.01);
