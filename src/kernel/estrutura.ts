// Estrutura da Aeronave no documento (docs/funcional/estrutura-aeronave.md §10.9): lê o recurso, calcula as partes que
// mudaram e guarda o resultado. Roda no Worker do kernel, mas não usa o OpenCascade: a malha é do manifold-3d, carregado
// só quando há o que calcular.
//
// Dois passos: `conferir` entra em toda reconstrução, só compara chaves e devolve o que está guardado, no lugar certo da
// peça; `gerar` é o pedido do usuário, com progresso e Cancelar. Mudou a parte, a estrutura dela não se refaz sozinha.

import type { CurvasDaAsa } from "../aerofolios/asaCurvas";
import { asaPorCurvas } from "../aerofolios/asaCurvas";
import { malhaDaAsa } from "../aeronave/estrutura/asa";
import { formaDaAsa, formaDaFuselagem, type Forma } from "../aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../aeronave/estrutura/fuselagem";
import { abrirMalha, conferir as medir, ErroMalha, paraMalha, paraStl, type M, type Malha, type OficinaMalha } from "../aeronave/estrutura/malha";
import { massaDaParte, partesDaAsa, partesDaFuselagem } from "../aeronave/estrutura/partes";
import { planejarParte, type PlanoDaParte } from "../aeronave/estrutura/plano";
import { ErroEstrutura, estruturaDaPartePadrao, NOMES_TIPO } from "../aeronave/estrutura/regras";
import type { EstruturaDaParte, FeatureEstrutura } from "../aeronave/estrutura/tipos";
import { estaSuprimida, partesDe } from "../aeronave/grupo";
import type { FeatureFuselagem, Pose } from "../aeronave/tipos";
import { descarregarManifold } from "../joia/uniao";
import type { Feature, FeatureAsa, Vec3 } from "../model";
import { dadosDoRecurso } from "./partes";
import type { MalhaStl } from "./stl";

/** PLA, g/cm³: o recurso ainda não tem material. */
export const DENSIDADE_ESTRUTURA = 1.26;
/** Triângulos guardados do que não está no documento (retrocesso, Ctrl+Z); passou disto, sai o mais antigo. */
export const LIMITE_FORA = 2_000_000;

/** O que a reconstrução já leu de cada parte (`ctx.prontas`); a que está com erro não aparece. */
export type PartesLidas = ReadonlyMap<string, { asa: FeatureAsa; curvas?: CurvasDaAsa | null } | { fuselagem: FeatureFuselagem }>;

export type LadoDaPeca = "esquerda" | "direita" | "cima" | "baixo";
export interface PecaDaEstrutura {
  /** a partir de 1, da raiz ou do nariz */
  numero: number;
  /** ausente = a parte existe uma vez só */
  lado?: LadoDaPeca;
  /** corpo na vista: o mesmo `copia` da malha em `corpos`; ausente = a peça falhou */
  copia?: number;
  /** a peça não saiu; as outras valem */
  erro?: string;
  /** mm³ */
  volume: number;
  /** g */
  massa: number;
  /** centro de massa na peça (mm) */
  centro: Vec3;
  /** caixa no sistema da parte (mm) */
  tamanho: Vec3;
  /** altura na impressora com a luva, o que ocupa da mesa e o giro para caber nela */
  impressao: { altura: number; mesa: [number, number]; giro: number };
}
export interface ParteDaEstrutura {
  parte: string;
  nome: string;
  /** "desatualizada" = a parte ou a estrutura mudou depois de gerada; a malha antiga não aparece */
  estado: "naoGerada" | "desatualizada" | "pronta" | "falhou";
  motivo?: string;
  /** o tipo escolhido não serve, mas a casca com reforço pode servir */
  oferecerCasca: boolean;
  avisos: string[];
  pecas: PecaDaEstrutura[];
}
export interface ResultadoEstrutura {
  /** "pronta" = nenhuma parte por gerar (pode haver parte com falha) */
  estado: "naoGerada" | "desatualizada" | "pronta";
  partes: ParteDaEstrutura[];
  /** do conjunto; os de cada parte ficam nela */
  avisos: string[];
  /** g, só da estrutura gerada: não entra na massa da peça */
  massa: number;
  /** centro de massa na peça; ausente sem peça gerada */
  centro?: Vec3;
}
/** Corpo de malha pronto para a vista, já no lugar dele na peça. */
export type CorpoDaEstrutura = MalhaStl & { idCorpo: string; copia: number };

export interface ProgressoEstrutura { feitas: number; total: number; parte: string; etapa: "forma" | "malha" | "cortes" | "medidas" }
export interface OpcoesGerar {
  aoProgredir?(p: ProgressoEstrutura): void;
  cancelado?(): boolean;
}

/** Transformação 3×4 por linhas. */
type Lugar = readonly number[];
interface PecaGuardada extends Pick<PecaDaEstrutura, "numero" | "erro" | "volume" | "massa" | "centro" | "tamanho" | "impressao"> { malha?: Malha; area: number }
interface Guardada {
  chave: string;
  naPeca: Lugar;
  avisos: string[];
  pecas: PecaGuardada[];
  motivo?: string;
  oferecerCasca: boolean;
  triangulos: number;
  /** malhas da vista do último lugar */
  vista?: { lugar: string; corpos: (MalhaStl | null)[][] };
}
type Parte = FeatureAsa | FeatureFuselagem;
interface Pedida { parte: Parte; linha: EstruturaDaParte; chave: string; lida: NonNullable<ReturnType<PartesLidas["get"]>> }

const IGUAL: Lugar = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], ESPELHO_Z: Lugar = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0];
/** `a` depois de `b`. */
const compor = (a: Lugar, b: Lugar): Lugar =>
  Array.from({ length: 12 }, (_, i) => { const l = i - (i % 4), c = i % 4; return a[l] * b[c] + a[l + 1] * b[4 + c] + a[l + 2] * b[8 + c] + (c === 3 ? a[l + 3] : 0); });
const levar = (m: Lugar, [x, y, z]: ArrayLike<number> & Iterable<number>): Vec3 => [0, 4, 8].map((l) => m[l] * x + m[l + 1] * y + m[l + 2] * z + m[l + 3]) as Vec3;
const determinante = (m: Lugar) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);

/** A mesma conta de `posicionar` (src/kernel/pose.ts). */
function daPose(p: Pose | undefined): Lugar {
  if (!p) return IGUAL;
  const c = Math.cos((p.giro * Math.PI) / 180), s = Math.sin((p.giro * Math.PI) / 180);
  return [1, 0, 0, p.x, 0, c, s, p.y, 0, -s, c, p.z];
}

/** Lugar da forma na peça antes da pose, lido dos quatro pontos que o definem. */
function daForma(f: Forma): Lugar {
  if (f.tipo === "fuselagem") return IGUAL;
  const o = f.naPeca([0, 0, 0]), e = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).map((v) => f.naPeca(v));
  return [0, 1, 2].flatMap((i) => [...e.map((v) => v[i] - o[i]), o[i]]);
}

/** Onde cada cópia da parte fica: a outra metade nasce antes da pose, a cópia de `espelhar` depois dela. */
function lugares(p: Parte, naPeca: Lugar): Lugar[] {
  const pose = daPose(p.pose), l = compor(pose, naPeca);
  return [l, ...(p.tipo === "asa" && p.inteira ? [compor(l, ESPELHO_Z)] : []), ...(p.espelhar ? [compor(ESPELHO_Z, l)] : [])];
}

/** Lado das duas cópias, pelo centro delas: esquerda = +Z. */
function lados([a, b]: Vec3[]): (LadoDaPeca | undefined)[] {
  if (!b) return [undefined];
  const y = a[1] - b[1], z = a[2] - b[2];
  if (Math.abs(z) >= Math.abs(y)) return z >= 0 ? ["esquerda", "direita"] : ["direita", "esquerda"];
  return y >= 0 ? ["cima", "baixo"] : ["baixo", "cima"];
}

/** Malha da vista: um vértice por canto, com a normal da face. */
function paraVista({ pos, tri }: Malha, m: Lugar, volume: number, area: number): MalhaStl {
  const n = tri.length, vertices = new Float32Array(3 * n), normais = new Float32Array(3 * n), espelha = determinante(m) < 0;
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < n; t += 3) {
    for (let q = 0; q < 3; q++) {
      const i = 3 * tri[t + (espelha ? 2 - q : q)], o = 3 * (t + q);
      for (let k = 0; k < 3; k++) {
        const v = m[4 * k] * pos[i] + m[4 * k + 1] * pos[i + 1] + m[4 * k + 2] * pos[i + 2] + m[4 * k + 3];
        vertices[o + k] = v;
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    const o = 3 * t, d = (i: number, k: number) => vertices[o + i + k] - vertices[o + k];
    const nx = d(3, 1) * d(6, 2) - d(3, 2) * d(6, 1), ny = d(3, 2) * d(6, 0) - d(3, 0) * d(6, 2), nz = d(3, 0) * d(6, 1) - d(3, 1) * d(6, 0), l = Math.hypot(nx, ny, nz) || 1;
    for (let q = 0; q < 9; q += 3) { normais[o + q] = nx / l; normais[o + q + 1] = ny / l; normais[o + q + 2] = nz / l; }
  }
  return { vertices, normais, triangulos: Uint32Array.from({ length: n }, (_, i) => i), min, max, volume, area };
}

const linhaDe = (e: FeatureEstrutura, id: string) => e.partes.find((p) => p.parte === id) ?? estruturaDaPartePadrao(id);

/** Tudo o que muda a malha. Mover ou espelhar a parte, massa e fator de carga ficam de fora. */
function chaveDe(e: FeatureEstrutura, parte: Parte, linha: EstruturaDaParte, curvas: unknown): string {
  const { pose, espelhar, inteira, ...dados } = dadosDoRecurso(parte);
  void [pose, espelhar, inteira];
  return JSON.stringify([
    dados, curvas ?? null, linha.tipoEstrutura ?? e.tipoEstrutura, e.impressora, e.filete, e.paredes, e.folga,
    linha.passo ?? null, linha.altura ?? null, linha.itens, linha.cortes, linha.tubos, linha.aberturas,
  ]);
}

function formaDe(lida: Pedida["lida"]): Forma {
  if ("fuselagem" in lida) return formaDaFuselagem(lida.fuselagem);
  const { asa, curvas } = lida;
  // recusa pelo motivo certo antes de resolver as curvas
  return formaDaAsa(asa, curvas && !asa.superficies?.length && !asa.winglet ? asaPorCurvas(asa, curvas) : undefined);
}

/** Pane do manifold (memória do wasm suspeita), e não recusa nossa. */
const ehPane = (x: unknown) => !(x instanceof ErroEstrutura || x instanceof ErroMalha);
/** Deixa o Worker atender o Cancelar. */
const pausa = () => new Promise<void>((r) => setTimeout(r));

class Cancelada extends Error {}

/**
 * A peça em pé para imprimir (Z para cima): o eixo da parte sobe, com o lado de trás do corte (liso) na mesa e a luva no
 * topo; gira `giro`° para caber, e a cópia espelhada na peça sai espelhada, com as faces para fora. Base em Z = 0 e
 * centro da caixa em X = Y = 0.
 */
export function emPe({ pos, tri }: Malha, eixo: 0 | 2, giro: number, espelha: boolean): Malha {
  const c = Math.cos((giro * Math.PI) / 180), s = Math.sin((giro * Math.PI) / 180), novo = new Float32Array(pos.length);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    // fuselagem: X dela sobe; rotação própria (não espelha)
    const [x, y, z] = eixo ? [pos[i], pos[i + 1], pos[i + 2]] : [-pos[i + 2], pos[i + 1], pos[i]];
    const p = [(x * c - y * s) * (espelha ? -1 : 1), x * s + y * c, z];
    for (let k = 0; k < 3; k++) { novo[i + k] = p[k]; min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  }
  const tira = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  for (let i = 0; i < novo.length; i++) novo[i] -= tira[i % 3];
  const t = tri.slice();
  if (espelha) for (let i = 0; i < t.length; i += 3) [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]];
  return { pos: novo, tri: t };
}

export class EstruturasGuardadas {
  /** por `estrutura#parte`, da mais antiga à mais nova */
  private guardadas = new Map<string, Guardada>();
  private ultima: { features: Feature[]; lidas: PartesLidas } = { features: [], lidas: new Map() };
  private pedido = 0;
  /** chaves de `guardadas` que a última `conferir` mostrou */
  private mostradas = new Set<string>();
  /** peças da última `conferir` que podem virar STL, por `estrutura#copia` */
  private paraExportar = new Map<string, { malha: Malha; eixo: 0 | 2; giro: number; espelha: boolean }>();

  /** `local` = URL do manifold.wasm (no navegador); `abrir` só muda nos testes. */
  constructor(private local?: string, private abrir: (local?: string) => Promise<OficinaMalha> = abrirMalha) {}

  /** O que cada estrutura tem agora e os corpos para a vista. Não calcula malha. Chamar no fim de toda reconstrução. */
  conferir(features: Feature[], lidas: PartesLidas): { estruturas: Record<string, ResultadoEstrutura>; corpos: CorpoDaEstrutura[] } {
    this.ultima = { features, lidas: new Map(lidas) };
    this.mostradas.clear();
    this.paraExportar.clear();
    const estruturas: Record<string, ResultadoEstrutura> = {}, corpos: CorpoDaEstrutura[] = [];
    for (const e of features) if (e.tipo === "estrutura" && !estaSuprimida(e, features)) estruturas[e.id] = this.resultado(e, corpos);
    // a malha da vista é a parte cara (84 bytes por triângulo e cópia) e sai da malha local: só a de quem aparece fica
    for (const [c, g] of this.guardadas) if (!this.mostradas.has(c)) delete g.vista;
    this.liberarFora();
    return { estruturas, corpos };
  }

  /** STL binário, em mm, da peça `copia` mostrada na última `conferir` (ver `emPe`). Desatualizada não sai. */
  stl(id: string, copia: number): ArrayBuffer {
    const p = this.paraExportar.get(`${id}#${copia}`);
    if (!p) throw new ErroEstrutura("Esta peça mudou ou não existe mais: gere a estrutura de novo antes de exportar.");
    return paraStl(emPe(p.malha, p.eixo, p.giro, p.espelha));
  }

  /**
   * Calcula as partes não geradas, mudadas ou que falharam, lidas na última `conferir`. Pedido novo cancela o anterior; o que
   * terminou antes fica guardado. Depois dele, reconstruir para ver. Só lança quando o manifold não carrega ou a estrutura
   * não existe: falha de parte fica na parte.
   */
  async gerar(id: string, o: OpcoesGerar = {}): Promise<{ cancelado: boolean; refeitas: string[] }> {
    const meu = ++this.pedido, { features, lidas } = this.ultima, e = features.find((f): f is FeatureEstrutura => f.id === id && f.tipo === "estrutura");
    if (!e) throw new ErroEstrutura("Esta estrutura não existe mais na peça.");
    if (estaSuprimida(e, features)) throw new ErroEstrutura("A estrutura está suprimida: ative-a para gerar.");
    const fila = this.partes(e, features, lidas).flatMap(({ pedida }) => (pedida && this.precisa(id, pedida) ? [pedida] : []));
    const refeitas: string[] = [];
    let k: OficinaMalha | null = null;
    for (const [feitas, p] of fila.entries()) {
      const etapa = async (nome: ProgressoEstrutura["etapa"]) => {
        o.aoProgredir?.({ feitas, total: fila.length, parte: p.parte.nome, etapa: nome });
        await pausa();
        if (meu !== this.pedido || o.cancelado?.()) throw new Cancelada();
      };
      try {
        const { g, pane } = await this.calcular(e, p, etapa, async () => (k ??= await this.carregar()));
        if (pane) { descarregarManifold(); k = null; }
        const chave = `${id}#${p.parte.id}`;
        this.guardadas.delete(chave);
        this.guardadas.set(chave, g);
        refeitas.push(p.parte.id);
      } catch (x) {
        if (x instanceof Cancelada) return { cancelado: true, refeitas };
        throw x;
      }
    }
    return { cancelado: false, refeitas };
  }

  /** Triângulos guardados (medição e testes). */
  get triangulos(): number { return [...this.guardadas.values()].reduce((s, g) => s + g.triangulos, 0); }
  get quantas(): number { return this.guardadas.size; }
  get comVista(): number { return [...this.guardadas.values()].filter((g) => g.vista).length; }

  /** Esquece tudo e cancela o cálculo em curso (troca de documento). */
  esvaziar() { this.pedido++; this.guardadas.clear(); this.paraExportar.clear(); this.ultima = { features: [], lidas: new Map() }; }

  private async carregar(): Promise<OficinaMalha> {
    try { return await this.abrir(this.local); }
    catch {
      descarregarManifold(); // senão a falha de rede ficaria guardada
      throw new ErroEstrutura("Não foi possível carregar o motor de malhas. Confira a conexão e gere de novo.");
    }
  }

  private precisa(id: string, p: Pedida): boolean {
    const g = this.guardadas.get(`${id}#${p.parte.id}`);
    return !g || g.chave !== p.chave || !!g.motivo || g.pecas.some((x) => x.erro);
  }

  /** Asas e fuselagens ativas do grupo; sem `pedida`, a parte está com erro. */
  private partes(e: FeatureEstrutura, features: Feature[], lidas: PartesLidas): { parte: Parte; pedida?: Pedida }[] {
    return (e.aeronave ? partesDe(e.aeronave, features) : []).flatMap((parte) => {
      if ((parte.tipo !== "asa" && parte.tipo !== "fuselagem") || estaSuprimida(parte, features)) return [];
      const lida = lidas.get(parte.id), linha = linhaDe(e, parte.id);
      return [{ parte, pedida: lida && { parte, linha, lida, chave: chaveDe(e, parte, linha, "curvas" in lida ? lida.curvas : null) } }];
    });
  }

  private async calcular(
    e: FeatureEstrutura, p: Pedida, etapa: (n: ProgressoEstrutura["etapa"]) => Promise<void>, abrir: () => Promise<OficinaMalha>,
  ): Promise<{ g: Guardada; pane: boolean }> {
    const g: Guardada = { chave: p.chave, naPeca: IGUAL, avisos: [], pecas: [], oferecerCasca: false, triangulos: 0 }, soltos: M[] = [];
    let pane = false;
    await etapa("forma");
    let plano: PlanoDaParte;
    try {
      const forma = formaDe(p.lida), tipo = p.linha.tipoEstrutura ?? e.tipoEstrutura;
      g.naPeca = daForma(forma);
      if (tipo !== "casca") throw new ErroEstrutura(`${NOMES_TIPO[tipo]} ainda não é gerada: use a casca com reforço.`, true);
      plano = planejarParte(e, p.linha, forma);
      g.avisos = plano.avisos;
    } catch (x) {
      g.motivo = x instanceof Error ? x.message : String(x);
      g.oferecerCasca = x instanceof ErroEstrutura && x.oferecerCasca;
      return { g, pane };
    }
    const asa = plano.forma.tipo === "asa", k = await abrir();
    try {
      await etapa("malha");
      const corpo = (asa ? malhaDaAsa : malhaDaFuselagem)(k, plano);
      soltos.push(corpo);
      await etapa("cortes");
      const cortadas = (asa ? partesDaAsa : partesDaFuselagem)(k, plano, corpo);
      for (const c of cortadas) if (c.corpo) soltos.push(c.corpo);
      // `cortarEmPartes` segura o erro de cada peça: não dá para saber se foi recusa ou pane
      pane = cortadas.some((c) => c.erro);
      await etapa("medidas");
      g.pecas = cortadas.map((c, i): PecaGuardada => {
        const { altura, mesa, giro } = plano.partes[i], vazia = { numero: c.numero, volume: 0, massa: 0, centro: [0, 0, 0] as Vec3, tamanho: [0, 0, 0] as Vec3, area: 0, impressao: { altura, mesa, giro } };
        if (!c.corpo) return { ...vazia, erro: c.erro };
        const m = paraMalha(c.corpo), malha: Malha = { pos: m.pos.slice(), tri: m.tri.slice() }, r = medir(malha, { eixo: asa ? 2 : 0 });
        if (r.abertas || r.pedacos !== 1) return { ...vazia, erro: r.abertas ? `A parte ${c.numero} saiu com a malha aberta. Mude o corte de lugar.` : `A parte ${c.numero} saiu em ${r.pedacos} pedaços soltos. Mude o corte de lugar.` };
        const { volume, massa, centro } = massaDaParte(malha, DENSIDADE_ESTRUTURA);
        return { ...vazia, volume, massa, centro, area: r.area, tamanho: r.max.map((v, j) => v - r.min[j]) as Vec3, malha };
      });
      g.triangulos = g.pecas.reduce((s, x) => s + (x.malha ? x.malha.tri.length / 3 : 0), 0);
    } catch (x) {
      if (x instanceof Cancelada) throw x;
      pane = ehPane(x);
      g.pecas = [];
      g.motivo = pane ? "O cálculo da malha desta parte falhou. Gere de novo; se repetir, mude a parede ou os cortes." : (x as Error).message;
      g.oferecerCasca = x instanceof ErroEstrutura && x.oferecerCasca;
    } finally {
      for (const m of soltos) try { m.delete(); } catch { /* depois de pane a memória do manifold já não vale */ }
    }
    return { g, pane };
  }

  private resultado(e: FeatureEstrutura, corpos: CorpoDaEstrutura[]): ResultadoEstrutura {
    const { features, lidas } = this.ultima, doGrupo = e.aeronave ? partesDe(e.aeronave, features) : [], avisos: string[] = [];
    let copia = 0, massa = 0, falhas = 0;
    const soma: Vec3 = [0, 0, 0];
    const partes = this.partes(e, features, lidas).map(({ parte, pedida }): ParteDaEstrutura => {
      const g = this.guardadas.get(`${e.id}#${parte.id}`), r: ParteDaEstrutura = { parte: parte.id, nome: parte.nome, estado: "naoGerada", oferecerCasca: false, avisos: [], pecas: [] };
      if (!pedida) return { ...r, estado: "falhou", motivo: `${parte.nome} está com erro. A estrutura dela volta quando ele for corrigido.` };
      if (!g) return r;
      if (g.chave !== pedida.chave) return { ...r, estado: "desatualizada" };
      if (g.motivo) return { ...r, estado: "falhou", motivo: g.motivo, oferecerCasca: g.oferecerCasca, avisos: g.avisos };
      this.mostradas.add(`${e.id}#${parte.id}`);
      const onde = lugares(parte, g.naPeca), lugar = JSON.stringify(onde);
      if (g.vista?.lugar !== lugar) g.vista = { lugar, corpos: onde.map((l) => g.pecas.map((x) => x.malha ? paraVista(x.malha, l, x.volume, x.area) : null)) };
      const certa = g.pecas.find((x) => x.malha), nomes = lados(onde.map((l) => levar(l, certa?.centro ?? [0, 0, 1])));
      falhas += g.pecas.filter((x) => x.erro).length;
      const pecas = onde.flatMap((l, i) => g.pecas.map((x, j): PecaDaEstrutura => {
        const { numero, erro, volume, tamanho, impressao } = x, centro = levar(l, x.centro), vista = g.vista!.corpos[i][j];
        const comum = { numero, ...(nomes[i] && { lado: nomes[i] }), volume, massa: x.massa, centro, tamanho, impressao };
        if (!vista) return { ...comum, erro };
        massa += x.massa;
        for (let q = 0; q < 3; q++) soma[q] += x.massa * centro[q];
        corpos.push({ ...vista, idCorpo: e.id, copia });
        this.paraExportar.set(`${e.id}#${copia}`, { malha: x.malha!, eixo: parte.tipo === "asa" ? 2 : 0, giro: impressao.giro, espelha: determinante(l) < 0 });
        return { ...comum, copia: copia++ };
      }));
      return { ...r, estado: "pronta", avisos: g.avisos, pecas };
    });
    if (!partes.length) avisos.push("Não há asa nem fuselagem ativa nesta Aeronave para receber a estrutura.");
    if (doGrupo.some((f) => f.tipo === "carenagem" && !estaSuprimida(f, features))) avisos.push("A carenagem não entra na estrutura.");
    const orfas = e.partes.filter((l) => !doGrupo.some((f) => f.id === l.parte)).length;
    if (orfas) avisos.push(orfas > 1 ? `As mudanças feitas em ${orfas} partes que não existem mais na Aeronave não valem.` : "As mudanças feitas numa parte que não existe mais na Aeronave não valem.");
    if (falhas) avisos.push(falhas > 1 ? `${falhas} peças não puderam ser geradas.` : "Uma peça não pôde ser gerada.");
    const tem = (...s: ParteDaEstrutura["estado"][]) => partes.some((p) => s.includes(p.estado));
    const estado = !tem("naoGerada", "desatualizada") ? (partes.length ? "pronta" : "naoGerada") : tem("pronta", "desatualizada") ? "desatualizada" : "naoGerada";
    return { estado, partes, avisos, massa, ...(massa > 0 && { centro: soma.map((v) => v / massa) as Vec3 }) };
  }

  /** O kernel não distingue apagar de retroceder a árvore: o que saiu do documento espera, até `LIMITE_FORA`, para poder voltar. */
  private liberarFora() {
    const ids = new Set(this.ultima.features.map((f) => f.id));
    const fora = [...this.guardadas].filter(([c]) => c.split("#").some((id) => !ids.has(id)));
    let total = fora.reduce((s, [, g]) => s + g.triangulos, 0);
    for (const [c, g] of fora) {
      if (total <= LIMITE_FORA) continue;
      this.guardadas.delete(c);
      total -= g.triangulos;
    }
  }
}

/** Textos para a lista de avisos do recurso na árvore. */
export function avisosDaEstrutura(r: ResultadoEstrutura): string[] {
  const nomes = (s: ParteDaEstrutura["estado"]) => r.partes.filter((p) => p.estado === s).map((p) => p.nome).join(", ");
  const mudou = nomes("desatualizada"), falta = nomes("naoGerada");
  return [
    ...(r.estado === "naoGerada" && r.partes.length ? ["Estrutura ainda não gerada."] : falta ? [`Falta gerar a estrutura: ${falta}.`] : []),
    ...(mudou ? [`Mudou depois de gerada: ${mudou}. Gere a estrutura de novo.`] : []),
    ...r.partes.flatMap((p) => [
      ...(p.motivo ? [`${p.nome}: ${p.motivo}`] : []),
      ...[...new Set(p.pecas.flatMap((x) => (x.erro ? [x.erro] : [])))].map((m) => `${p.nome}: ${m}`),
      ...p.avisos.map((a) => `${p.nome}: ${a}`),
    ]),
    ...r.avisos,
  ];
}
