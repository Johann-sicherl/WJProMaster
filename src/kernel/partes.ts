// Partes guardadas da Aeronave (docs/funcional/aeronave.md §4.2, fatia A2). O kernel refaz a árvore inteira a cada
// mudança; aqui ficam, por parte, o sólido, a malha, a topologia e o volume já calculados. A parte só é refeita quando
// a CHAVE dela muda: o JSON de tudo que a define (`dados`) mais a chave das partes de que ela depende.
//
// O sólido é guardado como texto BREP, fora da memória do kernel, e cada reconstrução lê uma cópia própria dele: as
// booleanas do OpenCascade podem mexer nas tolerâncias das formas de entrada e o STL fino grava a malha dentro da
// forma, então a guardada nunca sai daqui. A ida e volta é exata (mesma malha, bit a bit) e leva de 2 a 4 ms por asa;
// copiar pelo BRepBuilderAPI_Transform mudava a área da ponta arredondada em 4e-5 mm².
// Falha não é guardada: a parte que falhou é tentada de novo na reconstrução seguinte.
//
// Parte intacta na peça final (ninguém a fundiu, cortou ou filetou) entra com a malha e a topologia guardadas; o resto
// da peça é calculado como sempre. Nomes de face não são guardados: dependem das partes anteriores da árvore.

import { cast, getOC, makeCompound, type Edge, type Face, type Shape3D } from "replicad";
import type { FeatureFuselagem } from "../aeronave/tipos";
import type { AssinaturaFace, Feature, Vec3 } from "../model";
import { ligarFace, type RegistroNomes } from "./nomes";
import type { MalhaPeca } from "./regenerar";
import { volumeCentro } from "./avaliar";
import { calcularTopologia, definirMontador, listarSolidos, listarTopo, semRepetirPontos, topologia, type Topologia, type TopologiaComFormas } from "./topologia";

/** Face com nome, dada pelo motor da parte. */
export interface FaceDaParte {
  /** vira o nome persistente `<recurso>:<entidade>` */
  entidade: string;
  rotulo: string;
  face: Face;
}

/** O que o motor da parte devolve. As formas passam a ser deste módulo, que as apaga: o motor não as usa depois. */
export interface ParteCalculada<X = unknown> {
  solido: Shape3D;
  faces: FaceDaParte[];
  avisos: string[];
  /** dados a mais, sem formas do kernel (ex.: estações da asa guiada); devolvidos iguais a cada pedido */
  extra?: X;
}

export interface PedidoParte<X = unknown> {
  /** `id` do recurso na árvore; dá o nome das faces e diz quando a memória é liberada */
  recurso: string;
  /** parte dentro do recurso (`flap1`, `winglet`); sem ele, o recurso inteiro */
  item?: string;
  /**
   * TUDO que muda o sólido, já resolvido (variáveis, configurações, pontos das curvas dos esboços, pose). Vai para a
   * chave como JSON: campo a mais só refaz à toa, campo a menos devolve uma parte velha.
   */
  dados: unknown;
  /** partes já entregues nesta reconstrução, pela `chaveDaParte`; mudou uma delas, esta é refeita */
  depende?: string[];
  /** Só roda quando a chave mudou. `forma` dá uma cópia da parte de que esta depende; quem pede apaga. */
  calcular(forma: (parte: string) => Shape3D): ParteCalculada<X>;
}

export interface ParteEntregue<X = unknown> {
  /** cópia desta reconstrução: pode ser fundida, cortada ou apagada por quem recebe */
  solido: Shape3D;
  avisos: string[];
  extra?: X;
}

/** O que a última reconstrução fez (testes e medição). */
export interface ContagemPartes {
  /** partes com o sólido calculado de novo */
  refeitas: string[];
  /** partes que vieram prontas */
  reaproveitadas: string[];
  /** partes com malha e topologia calculadas de novo */
  malhas: string[];
  /** partes na memória depois da reconstrução */
  guardadas: number;
}

export const chaveDaParte = (recurso: string, item?: string) => (item ? `${recurso}#${item}` : recurso);

/** Campos do recurso que não mudam a forma dele. */
const FORA_DA_CHAVE = ["nome", "suprimida", "mesclar", "aeronave"];
/** `dados` de um recurso: todos os campos menos os que não mudam a forma (campo novo entra sozinho na chave). */
export function dadosDoRecurso(f: Feature): Record<string, unknown> {
  return Object.fromEntries(Object.entries(f).filter(([k]) => !FORA_DA_CHAVE.includes(k)));
}

/** Partes guardadas ao mesmo tempo; as que passam disto são calculadas a cada reconstrução. */
export const MAX_PARTES = 64;

interface NomeGuardado {
  nome: string;
  rotulo: string;
  ass: AssinaturaFace;
  caixa: Parameters<RegistroNomes["registrar"]>[2];
  /** face curva: de onde ela é lida e a posição na lista */
  curva?: { de: "solido" | "avulsas"; i: number };
}

/** Malha, topologia (sem nomes) e medidas da parte inteira. */
interface Derivados {
  tolerancia: number;
  malha: MalhaPeca;
  topo: Topologia;
  medidas: Medida[];
}
type Medida = { volume: number; centro: Vec3 };

/** Forma fora do kernel: texto BREP sem a posição, que fica à parte (no texto ela perderia casas). */
interface FormaGuardada {
  texto: string;
  /** TopLoc_Location do kernel */
  posicao: { delete(): void };
}

interface Guardada {
  chave: string;
  solido: FormaGuardada;
  /** faces curvas com nome que não estão no sólido (costura e fusão as refazem): reconhecidas pela distância */
  avulsas?: FormaGuardada;
  nomes: NomeGuardado[];
  avisos: string[];
  extra: unknown;
  /** `toleranciaDaTela` */
  tolMinima: number;
  derivados?: Derivados;
}

const guardadas = new Map<string, Guardada>();
/** OpenCascade a que as formas guardadas pertencem */
let kernel: unknown = null;

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function guardar(s: Shape3D): FormaGuardada {
  const oc = getOC() as unknown as OC, nula = new oc.TopLoc_Location(), local = s.wrapped.Located(nula, false);
  try {
    return { texto: oc.BRepToolsWrapper.Write(local), posicao: s.wrapped.Location() };
  } finally {
    local.delete();
    nula.delete();
  }
}

function ler(f: FormaGuardada): Shape3D {
  const oc = getOC() as unknown as OC, local = oc.BRepToolsWrapper.Read(f.texto), forma = local.Located(f.posicao, false);
  try {
    return cast(forma) as Shape3D;
  } finally {
    forma.delete();
    local.delete();
  }
}

function soltar(id: string) {
  const g = guardadas.get(id);
  g?.solido.posicao.delete();
  g?.avulsas?.posicao.delete();
  guardadas.delete(id);
}

/** Esquece todas as partes guardadas. */
export function esquecerPartes() {
  for (const id of [...guardadas.keys()]) soltar(id);
}

let contagem: ContagemPartes = { refeitas: [], reaproveitadas: [], malhas: [], guardadas: 0 };
/** Contagem da última reconstrução. */
export const contagemPartes = (): ContagemPartes => contagem;

/** Peça final montada com as partes guardadas. */
export interface PecaMontada {
  malha: MalhaPeca;
  /** volume e centro da peça e de cada sólido, na ordem de `listarSolidos` */
  total: Medida;
  medidas: Medida[];
}

/** Trecho seguido de sólidos da peça: uma parte intacta ou sólidos que não são de parte nenhuma. */
interface Trecho {
  parte?: Entrega;
  solidos: Shape3D[];
}

interface Entrega {
  id: string;
  g: Guardada;
  /** cópia entregue, em referências próprias (quem recebeu pode apagar a dele) */
  forma: Shape3D;
  solidos: Shape3D[];
}

/** Partes de uma reconstrução. */
export class PartesDaReconstrucao {
  private entregas = new Map<string, Entrega>();
  private porHash = new Map<number, Entrega>();
  /** peças cuja topologia saiu das partes: só nelas a malha pode sair também */
  private montadas = new WeakSet<Shape3D>();
  readonly contagem: ContagemPartes = (contagem = { refeitas: [], reaproveitadas: [], malhas: [], guardadas: guardadas.size });

  constructor(private tolerancia: number, private reg: RegistroNomes) {
    // kernel recarregado depois de uma pane: recomeça do zero, sem tocar no que era do antigo
    if (kernel !== getOC()) guardadas.clear();
    else for (const e of emCurso?.entregas.values() ?? []) for (const s of [e.forma, ...e.solidos]) s.delete();
    kernel = getOC();
    emCurso = this;
  }

  /** Alguma parte foi entregue nesta reconstrução. */
  get usadas(): boolean {
    return this.entregas.size > 0;
  }
  entregou(id: string): boolean {
    return this.entregas.has(id);
  }

  /** Sólidos entregues da parte; vazio se ela não saiu nesta reconstrução. */
  solidosDe(id: string): Shape3D[] {
    return this.entregas.get(id)?.solidos ?? [];
  }
  extraDe(id: string): unknown {
    return this.entregas.get(id)?.g.extra;
  }

  private dependencias(p: Pick<PedidoParte, "depende">): Entrega[] {
    return (p.depende ?? []).map((d) => {
      const e = this.entregas.get(d);
      if (!e) throw new Error("Uma parte de que esta depende está suprimida, com erro ou depois dela na árvore.");
      return e;
    });
  }
  /** Muda quando a parte precisa ser refeita. */
  chave(p: Pick<PedidoParte, "dados" | "depende">): string {
    return [JSON.stringify(p.dados), ...this.dependencias(p).map((d) => `${d.id}=${d.g.chave}`)].join("\n");
  }

  /** A parte pronta: guardada, se a chave é a mesma, ou calculada agora. Falha sai como erro e não fica guardada. */
  obter<X>(p: PedidoParte<X>): ParteEntregue<X> {
    const id = chaveDaParte(p.recurso, p.item), deps = this.dependencias(p), chave = this.chave(p);
    // pedida de novo na mesma reconstrução (a união, a cada arquivo e medida): a mesma cópia
    const ja = this.entregas.get(id);
    if (ja?.g.chave === chave) return { solido: ja.forma.clone() as Shape3D, avisos: ja.g.avisos, extra: ja.g.extra as X };
    let g = guardadas.get(id);
    if (g?.chave !== chave) {
      soltar(id);
      const r = p.calcular((d) => {
        const e = deps.find((x) => x.id === d);
        if (!e) throw new Error(`Parte ${d} fora de "depende".`);
        return ler(e.g.solido);
      });
      g = { chave, solido: guardar(r.solido), ...this.nomear(p.recurso, r), avisos: r.avisos, extra: r.extra, tolMinima: toleranciaDaTela(p.dados) };
      for (const s of [r.solido, ...r.faces.map((f) => f.face)]) s.delete();
      this.contagem.refeitas.push(id);
    } else this.contagem.reaproveitadas.push(id);
    const forma = ler(g.solido);
    this.registrarNomes(g, forma);
    if (guardadas.has(id) || guardadas.size < MAX_PARTES) guardadas.set(id, g);
    const e: Entrega = { id, g, forma, solidos: listarSolidos(forma) };
    this.entregas.set(id, e);
    for (const s of e.solidos) this.porHash.set(s.hashCode, e);
    return { solido: forma.clone() as Shape3D, avisos: g.avisos, extra: g.extra as X };
  }

  /** Mede as faces com nome (≈ 1 ms cada) uma vez só. */
  private nomear(recurso: string, r: ParteCalculada): Pick<Guardada, "nomes" | "avulsas"> {
    const doSolido = r.faces.length ? listarTopo(r.solido, "face") : [], avulsas: Shape3D[] = [];
    const nomes = r.faces.map(({ entidade, rotulo, face }): NomeGuardado => {
      this.reg.registrarFace(`${recurso}:${entidade}`, face, rotulo);
      const { nome, ass, caixa, face: curva } = this.reg.entradas.pop()!;
      if (!curva) return { nome, rotulo, ass, caixa };
      const i = doSolido.findIndex((x) => x.isSame(face));
      return { nome, rotulo, ass, caixa, curva: i >= 0 ? { de: "solido", i } : { de: "avulsas", i: avulsas.push(curva as unknown as Shape3D) - 1 } };
    });
    if (!avulsas.length) return { nomes };
    const junta = makeCompound(avulsas) as unknown as Shape3D; // apaga as faces recebidas
    try {
      return { nomes, avulsas: guardar(junta) };
    } finally {
      junta.delete();
    }
  }

  /** Repete os nomes no registro desta reconstrução, com as faces da cópia lida. */
  private registrarNomes(g: Guardada, forma: Shape3D) {
    const { reg } = this;
    const junta = g.avulsas && ler(g.avulsas);
    const faces = { solido: g.nomes.length ? listarTopo(forma, "face") : [], avulsas: junta ? listarTopo(junta, "face") : [] };
    junta?.delete();
    for (const n of g.nomes) {
      reg.registrar(n.nome, n.ass, n.caixa, n.rotulo);
      if (n.curva) reg.entradas[reg.entradas.length - 1].face = faces[n.curva.de][n.curva.i];
    }
  }

  /** Sólidos da peça em trechos, ou null se nenhuma parte está intacta nela. */
  private trechos(peca: Shape3D): Trecho[] | null {
    if (!this.usadas) return null;
    const out: Trecho[] = [];
    const solidos = listarSolidos(peca);
    let achou = false;
    for (let i = 0; i < solidos.length;) {
      const e = this.porHash.get(solidos[i].hashCode);
      // a parte inteira, na ordem dela
      if (e?.solidos.every((s, k) => solidos[i + k]?.isSame(s))) {
        out.push({ parte: e, solidos: solidos.slice(i, (i += e.solidos.length)) });
        achou = true;
        continue;
      }
      const u = out[out.length - 1];
      if (u && !u.parte) u.solidos.push(solidos[i]);
      else out.push({ solidos: [solidos[i]] });
      i++;
    }
    return achou ? out : null;
  }

  private topologiaDaParte(e: Entrega): TopologiaComFormas {
    // assinaturas novas a cada vez: o nome é gravado nelas e o resultado de uma reconstrução não muda na seguinte
    const topo = structuredClone(this.derivados(e).topo), faces = listarTopo(e.forma, "face");
    topo.faces.forEach((a, i) => ligarFace(a, faces[i]));
    return { faces, arestas: listarTopo(e.forma, "aresta"), topo };
  }

  private derivados(e: Entrega): Derivados {
    let d = e.g.derivados;
    if (d?.tolerancia !== this.tolerancia) {
      d = e.g.derivados = {
        tolerancia: this.tolerancia, malha: malhaDe(e.forma, Math.max(this.tolerancia, e.g.tolMinima)), topo: calcularTopologia(e.forma).topo, medidas: e.solidos.map(volumeCentro),
      };
      // a triangulação não sai da memória junto com a forma (≈ 2 MB por asa a cada vez): tirada agora, com a malha já copiada
      (getOC() as unknown as OC).BRepTools.Clean(e.forma.wrapped, true);
      this.contagem.malhas.push(e.id);
    }
    return d;
  }

  /** Topologia da peça com as partes intactas prontas (chamado por `topologia`). */
  topologia(peca: Shape3D): TopologiaComFormas | null {
    const ts = this.trechos(peca);
    if (!ts) return null;
    const faces: Face[] = [], arestas: Edge[] = [];
    const topo: Topologia & { arestasDaFace: number[][] } = { faces: [], arestas: [], vertices: [], arestasDaFace: [] };
    for (const t of ts) {
      const p = t.parte ? this.topologiaDaParte(t.parte) : calcularTopologia(juntar(t.solidos));
      const n = arestas.length;
      faces.push(...p.faces);
      arestas.push(...p.arestas);
      topo.faces.push(...p.topo.faces);
      topo.arestas.push(...p.topo.arestas);
      topo.vertices.push(...p.topo.vertices);
      topo.arestasDaFace.push(...p.topo.arestasDaFace!.map((l) => l.map((i) => i + n)));
    }
    // face solta fora dos sólidos, ou dividida entre dois trechos: calcula a peça inteira
    if (listarTopo(peca, "face").length !== faces.length || listarTopo(peca, "aresta").length !== arestas.length) return null;
    topo.vertices = semRepetirPontos(topo.vertices);
    this.montadas.add(peca);
    return { faces, arestas, topo };
  }

  /** Malha e medidas da peça final; null = nenhuma parte intacta (a peça é calculada inteira). */
  montar(peca: Shape3D): PecaMontada | null {
    const ts = this.trechos(peca);
    topologia(peca);
    if (!ts || !this.montadas.has(peca)) return null;
    const malhas: MalhaPeca[] = [], medidas: Medida[] = [];
    for (const t of ts) {
      if (t.parte) {
        const d = this.derivados(t.parte);
        malhas.push(d.malha);
        medidas.push(...d.medidas);
      } else {
        malhas.push(malhaDe(juntar(t.solidos), this.tolerancia));
        medidas.push(...t.solidos.map(volumeCentro));
      }
    }
    return { malha: concatenar(malhas), medidas, total: somar(medidas) };
  }

  /** Fim da reconstrução: libera as partes que saíram do documento. A suprimida fica, para voltar na hora;
   *  `adiadas` = recursos com parte calculada só depois (a união ao exportar), que fica até o próximo cálculo. */
  terminar(noDocumento: Set<string>, ativos: Set<string>, adiadas: Set<string> = new Set()) {
    for (const id of [...guardadas.keys()]) {
      const recurso = id.split("#")[0];
      if (!noDocumento.has(recurso) || (ativos.has(recurso) && !adiadas.has(recurso) && !this.entregas.has(id))) soltar(id);
    }
    this.contagem.guardadas = guardadas.size;
  }
}

let emCurso: PartesDaReconstrucao | null = null;
definirMontador((peca) => emCurso?.topologia(peca) ?? null);

/** Um corpo só, ou o conjunto de CÓPIAS deles (`makeCompound` apaga as formas que recebe). */
export const juntar = (s: Shape3D[]): Shape3D => (s.length === 1 ? s[0] : (makeCompound(s.map((x) => x.clone())) as unknown as Shape3D));

/** Volume e centro do conjunto. */
function somar(ms: Medida[]): Medida {
  const volume = ms.reduce((s, m) => s + m.volume, 0);
  const centro = [0, 1, 2].map((k) => ms.reduce((s, m) => s + m.volume * m.centro[k], 0) / volume) as Vec3;
  return { volume, centro };
}

/**
 * Numa superfície de grau 2 ou mais nas duas direções, o malhador do kernel refina com triângulos quase equiláteros: um
 * tubo reto de 900 mm em grau 3 dá 44 mil por lado, e em grau 1, 106. Mais nós, eixos trocados e limite de ângulo não
 * mudam isso (aeronave.md §6, A7a). A contagem só depende de comprimento ÷ tolerância: 1/4500 (0,2 mm em 900 mm) a segura
 * perto de 40 mil em qualquer tamanho. Só na tela: o sólido, a massa e o STL exportado não mudam.
 */
const FRACAO_TELA = 1 / 4500;
/** Tolerância mínima da malha da tela: 0, menos na fuselagem de pele curva. `dados` = `dadosDoRecurso`, sozinho ou primeiro da
 *  lista. As medidas saem da tabela: a caixa do kernel leva até 1,4 s nessa pele. */
function toleranciaDaTela(dados: unknown): number {
  const f = (Array.isArray(dados) ? dados[0] : dados) as FeatureFuselagem | null;
  if (f?.tipo !== "fuselagem" || f.modo === "extrusao") return 0;
  const medidas = f.modo === "revolucao" ? [f.comprimento, f.diametro] : [f.secoes[f.secoes.length - 1].x - f.secoes[0].x, ...f.secoes.flatMap((s) => [s.altura, s.largura])];
  return Math.max(...medidas.map((m) => m ?? 0)) * FRACAO_TELA;
}

/** Malha para a tela: triângulos por face e segmentos por aresta. O ângulo do kernel é em RADIANOS: 15 = sem limite. */
export function malhaDe(s: Shape3D, tolerancia: number): MalhaPeca {
  const m = s.mesh({ tolerance: tolerancia, angularTolerance: 15 });
  const a = s.meshEdges({ tolerance: tolerancia, angularTolerance: 15 });
  return {
    vertices: Float32Array.from(m.vertices),
    normais: Float32Array.from(m.normals),
    triangulos: Uint32Array.from(m.triangles),
    arestas: Float32Array.from(a.lines),
    faces: Uint32Array.from(m.faceGroups.flatMap((g) => [g.start, g.count, g.faceId >>> 0])),
    gruposArestas: Uint32Array.from(a.edgeGroups.flatMap((g) => [g.start, g.count])),
  };
}

/** Junta as malhas em matrizes novas (as da parte guardada não podem ser transferidas para a interface). */
function concatenar(ms: MalhaPeca[]): MalhaPeca {
  const soma = (k: keyof MalhaPeca) => ms.reduce((s, m) => s + m[k].length, 0);
  const r: MalhaPeca = {
    vertices: new Float32Array(soma("vertices")), normais: new Float32Array(soma("normais")), triangulos: new Uint32Array(soma("triangulos")),
    arestas: new Float32Array(soma("arestas")), faces: new Uint32Array(soma("faces")), gruposArestas: new Uint32Array(soma("gruposArestas")),
  };
  const o = { vertices: 0, triangulos: 0, arestas: 0, faces: 0, gruposArestas: 0 };
  for (const m of ms) {
    r.vertices.set(m.vertices, o.vertices);
    r.normais.set(m.normais, o.vertices);
    r.arestas.set(m.arestas, o.arestas);
    const v0 = o.vertices / 3, a0 = o.arestas / 3;
    for (let i = 0; i < m.triangulos.length; i++) r.triangulos[o.triangulos + i] = m.triangulos[i] + v0;
    for (let i = 0; i < m.faces.length; i += 3) r.faces.set([m.faces[i] + o.triangulos, m.faces[i + 1], m.faces[i + 2]], o.faces + i);
    for (let i = 0; i < m.gruposArestas.length; i += 2) r.gruposArestas.set([m.gruposArestas[i] + a0, m.gruposArestas[i + 1]], o.gruposArestas + i);
    for (const k of Object.keys(o) as (keyof typeof o)[]) o[k] += m[k].length;
  }
  return r;
}
