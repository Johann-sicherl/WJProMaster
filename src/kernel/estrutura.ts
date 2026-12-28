// Estrutura da Aeronave no documento (docs/funcional/estrutura-aeronave.md §10.9): lê o recurso, calcula as partes que
// mudaram e guarda o resultado. Roda no Worker do kernel, mas não usa o OpenCascade: a malha é do manifold-3d, carregado
// só quando há o que calcular.
//
// Dois passos: `conferir` entra em toda reconstrução, só compara chaves e devolve o que está guardado, no lugar certo da
// peça; `gerar` é o pedido do usuário, com progresso e Cancelar. Mudou a parte, a estrutura dela não se refaz sozinha.

import type { CurvasDaAsa } from "../aerofolios/asaCurvas";
import { asaPorCurvas } from "../aerofolios/asaCurvas";
import { ajustesQueValem, amparosDaAeronave, chaveDosAmparos, type AmparosDaAeronave, type AmparosPedidos } from "../aeronave/estrutura/amparo/doDocumento";
import type { AjusteAmparo, ComponenteAmparado, FalhaDoAmparo, PlanoDoAmparo, TipoAmparo } from "../aeronave/estrutura/amparo/tipos";
import { semEles, unirAmparos } from "../aeronave/estrutura/amparo/unir";
import { formaDaAsa, formaDaFuselagem, type Forma } from "../aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../aeronave/estrutura/fuselagem";
import { juntaDaAsa, type Junta } from "../aeronave/estrutura/junta";
import { abrirMalha, conferir as medir, ErroMalha, paraMalha, paraStl, type M, type Malha, type OficinaMalha } from "../aeronave/estrutura/malha";
import { asaComRecortes, encostadas, maiuscula } from "../aeronave/estrutura/moveis";
import { massaDaParte, partesDaAsa, partesDaFuselagem, partesDaMovel, type ParteCortada } from "../aeronave/estrutura/partes";
import { medidasDaParte, planejarParte, planoComJunta, planoDaFuselagemComJunta, type PlanoDaParte } from "../aeronave/estrutura/plano";
import { ErroEstrutura, espacoUtil, estruturaDaPartePadrao, impressora, NOMES_TIPO } from "../aeronave/estrutura/regras";
import type { EstruturaDaParte, FeatureEstrutura } from "../aeronave/estrutura/tipos";
import { estaSuprimida, partesDe } from "../aeronave/grupo";
import { paraCorte } from "../aeronave/superficies";
import type { FeatureFuselagem, Pose } from "../aeronave/tipos";
import { aplicar, type Lado, type Lugar as LugarRigido } from "../componentes/lugar";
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
  /** a partir de 1, da raiz ou do nariz; as móveis e as placas vêm depois das partes */
  numero: number;
  /** placa da parede de fogo deste motor: impressa à parte, deitada, e colada no batente */
  placa?: { componente: string; lado: Lado; nome: string };
  /** peça de uma superfície móvel (`Superficie.id`), impressa à parte e sem deflexão */
  movel?: { superficie: number; nome: string };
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
/** O amparo de uma unidade de componente (o espelho é outra). */
export interface AmparoDaEstrutura {
  componente: string;
  lado: Lado;
  nome: string;
  /** "recusado" = a parte saiu sem ele, pelo `motivo`; as outras peças e os outros amparos valem */
  estado: "pronto" | "recusado";
  motivo?: string;
  tipo?: TipoAmparo;
  /** peça impressa em que ele está (`PecaDaEstrutura.numero`) */
  numero?: number;
  avisos: string[];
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
  /** da última geração, mais os que a ficha ou o lugar já recusam; só os de agora, nunca de uma parte desatualizada */
  amparos: AmparoDaEstrutura[];
}
/** Junta desmontável (§10.11): o que comprar, ou por que não sai. Medidas em mm; o tubo atravessa a fuselagem numa peça só. */
export type JuntaDaEstrutura = { motivo: string } | {
  motivo?: undefined;
  tubo: { diametro: number; comprimento: number };
  parafuso: { medida: string; comprimento: number; quantidade: number };
  porca: { medida: string; quantidade: number };
  avisos: string[];
};
export interface ResultadoEstrutura {
  /** "pronta" = nenhuma parte por gerar (pode haver parte com falha) */
  estado: "naoGerada" | "desatualizada" | "pronta";
  partes: ParteDaEstrutura[];
  /** do conjunto; os de cada parte ficam nela */
  avisos: string[];
  /** componentes com amparo que não estão dentro de nenhuma parte */
  amparosSemParte: AmparoDaEstrutura[];
  /** só com a junta ligada; vale o documento de agora, mesmo antes de gerar */
  junta?: JuntaDaEstrutura;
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
interface PecaGuardada extends Pick<PecaDaEstrutura, "numero" | "placa" | "movel" | "erro" | "volume" | "massa" | "centro" | "tamanho" | "impressao"> {
  malha?: Malha;
  area: number;
  /** da forma para a mesa, com Z para cima; ausente = em pé pelo eixo da parte */
  deitar?: LugarRigido;
}
interface Guardada {
  chave: string;
  naPeca: Lugar;
  avisos: string[];
  pecas: PecaGuardada[];
  amparos: AmparoDaEstrutura[];
  motivo?: string;
  oferecerCasca: boolean;
  triangulos: number;
  /** malhas da vista do último lugar */
  vista?: { lugar: string; corpos: (MalhaStl | null)[][] };
}
type Parte = FeatureAsa | FeatureFuselagem;
interface Pedida {
  parte: Parte;
  linha: EstruturaDaParte;
  chave: string;
  /** a chave sem os amparos: a parte inteira só depende dela */
  base: string;
  lida: NonNullable<ReturnType<PartesLidas["get"]>>;
  amparados: ComponenteAmparado[];
  ajustes: AjusteAmparo[];
  /** só na asa principal e na fuselagem central, com a junta ligada */
  junta?: JuntaPronta;
}
/** A conta da junta, com a fuselagem na origem e a asa em relação a ela: mover a aeronave inteira não muda nada. */
interface JuntaPronta { chave: string; junta?: Junta; pose: Pose; motivo?: string }
/** O motor de malhas durante um `gerar`: `largar` joga fora a memória do wasm depois de uma pane. */
interface Motor { abrir(): Promise<OficinaMalha>; largar(): void }
type Etapa = (n: ProgressoEstrutura["etapa"]) => Promise<void>;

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

/** O que o recurso tem de forma: mover ou espelhar a parte fica de fora. */
function formaDoRecurso(parte: Parte) {
  const { pose, espelhar, inteira, ...dados } = dadosDoRecurso(parte);
  void [pose, espelhar, inteira];
  return dados;
}

/** O mesmo, para a malha: a móvel sai sem deflexão, e a outra metade muda o recorte que chega à raiz. */
function formaDaMalha(parte: Parte) {
  const dados = formaDoRecurso(parte);
  return parte.tipo === "asa" && parte.superficies?.length ? { ...dados, superficies: parte.superficies.map(paraCorte), inteira: !!parte.inteira } : dados;
}

/** Tudo o que muda a malha. Mover ou espelhar a parte, massa e fator de carga ficam de fora. */
function chaveDe(e: FeatureEstrutura, parte: Parte, linha: EstruturaDaParte, curvas: unknown): string {
  return JSON.stringify([
    formaDaMalha(parte), curvas ?? null, linha.tipoEstrutura ?? e.tipoEstrutura, e.impressora, e.filete, e.paredes, e.folga,
    linha.passo ?? null, linha.altura ?? null, linha.itens, linha.cortes, linha.tubos, linha.aberturas,
  ]);
}

function formaDe(lida: Pedida["lida"]): Forma {
  if ("fuselagem" in lida) return formaDaFuselagem(lida.fuselagem);
  const { asa, curvas } = lida;
  // recusa pelo motivo certo antes de resolver as curvas
  return formaDaAsa(asa, curvas && !asa.winglet ? asaPorCurvas(asa, curvas) : undefined);
}

/** Pane do manifold (memória do wasm suspeita), e não recusa nossa. */
const ehPane = (x: unknown) => !(x instanceof ErroEstrutura || x instanceof ErroMalha);
/** Deixa o Worker atender o Cancelar. */
const pausa = () => new Promise<void>((r) => setTimeout(r));

class Cancelada extends Error {}

const PANE = "O cálculo da malha desta parte falhou. Gere de novo; se repetir, mude a parede ou os cortes.";
const contar = (l: PecaGuardada[]) => l.reduce((s, x) => s + (x.malha ? x.malha.tri.length / 3 : 0), 0);
const recusado = ({ componente, lado, nome, motivo }: FalhaDoAmparo): AmparoDaEstrutura => ({ componente, lado, nome, estado: "recusado", motivo, avisos: [] });

const SEM_ASA = "A junta desmontável não vale agora: não há asa principal ativa na Aeronave.";
function resumoDaJunta(p: JuntaPronta | undefined): JuntaDaEstrutura {
  if (!p?.junta) return { motivo: p?.motivo ?? SEM_ASA };
  const { tubo, parafuso: { medida, comprimento }, avisos } = p.junta;
  return { tubo: { diametro: tubo.diametro, comprimento: tubo.comprimento }, parafuso: { medida, comprimento, quantidade: 2 }, porca: { medida, quantidade: 2 }, avisos };
}

/** Mede a peça e tira a malha dela do wasm; aberta ou em pedaços, fica só o motivo. `nome` com o artigo. */
function medirPeca(corpo: M | undefined, numero: number, nome: string, eixo: 0 | 2, impressao: PecaDaEstrutura["impressao"], erro?: string, conselho = "Mude o corte de lugar."): PecaGuardada {
  const vazia = { numero, volume: 0, massa: 0, centro: [0, 0, 0] as Vec3, tamanho: [0, 0, 0] as Vec3, area: 0, impressao };
  if (!corpo) return { ...vazia, erro };
  const m = paraMalha(corpo), malha: Malha = { pos: m.pos.slice(), tri: m.tri.slice() }, r = medir(malha, { eixo });
  if (r.abertas || r.pedacos !== 1) return { ...vazia, erro: r.abertas ? `${nome} saiu com a malha aberta. ${conselho}` : `${nome} saiu em ${r.pedacos} pedaços soltos. ${conselho}` };
  const { volume, massa, centro } = massaDaParte(malha, DENSIDADE_ESTRUTURA);
  return { ...vazia, volume, massa, centro, area: r.area, tamanho: r.max.map((v, j) => v - r.min[j]) as Vec3, malha };
}
const medirPartes = (cortadas: ParteCortada[], plano: PlanoDaParte): PecaGuardada[] => cortadas.map((c, i) => {
  const { altura, mesa, giro } = plano.partes[i];
  return medirPeca(c.corpo, c.numero, `A parte ${c.numero}`, plano.forma.tipo === "asa" ? 2 : 0, { altura, mesa, giro }, c.erro);
});

/** As móveis da asa, cada uma com os cortes dela; a que falha não derruba as outras. */
function pecasDasMoveis(k: OficinaMalha, e: FeatureEstrutura, plano: PlanoDaParte, primeiro: number, soltos: M[]): { pecas: PecaGuardada[]; avisos: string[] } {
  const f = plano.forma, pecas: PecaGuardada[] = [], avisos: string[] = [], moveis = (f.tipo === "asa" && f.moveis) || [];
  for (const s of moveis) {
    const movel = { superficie: s.sup.id, nome: s.nome }, nome = maiuscula(s.nome);
    try {
      const r = partesDaMovel(k, plano, s, espacoUtil(impressora(e.impressora)));
      for (const c of r.partes) if (c.corpo) soltos.push(c.corpo);
      avisos.push(...r.avisos);
      r.partes.forEach((c, i) => {
        const { altura, mesa, giro } = r.impressao[i];
        pecas.push({ ...medirPeca(c.corpo, primeiro + pecas.length, r.partes.length > 1 ? `${nome}, parte ${c.numero},` : nome, 2, { altura, mesa, giro }, c.erro && `${nome}: ${c.erro}`, "Mude o trecho ou a corda da superfície."), movel });
      });
    } catch (x) {
      if (ehPane(x)) throw x;
      pecas.push({ ...medirPeca(undefined, primeiro + pecas.length, nome, 2, { altura: 0, mesa: [0, 0], giro: 0 }, (x as Error).message), movel });
    }
    if (!s.naPonta && !moveis.some((o) => encostadas(s, o))) avisos.push(`${nome}: onde o recorte acaba, a fuga da asa recomeça no ar. Imprima essa peça da asa com suporte ali.`);
  }
  return { pecas, avisos };
}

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

/** A malha levada pelo giro e pela mudança de lugar. */
const deitada = ({ pos, tri }: Malha, l: LugarRigido): Malha => {
  const novo = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) novo.set(aplicar(l, [pos[i], pos[i + 1], pos[i + 2]]), i);
  return { pos: novo, tri };
};

export class EstruturasGuardadas {
  /** por `estrutura#parte`, da mais antiga à mais nova */
  private guardadas = new Map<string, Guardada>();
  private ultima: { features: Feature[]; lidas: PartesLidas; amparos?: AmparosPedidos } = { features: [], lidas: new Map() };
  private pedido = 0;
  /** chaves de `guardadas` que a última `conferir` mostrou */
  private mostradas = new Set<string>();
  /** peças da última `conferir` que podem virar STL, por `estrutura#copia` */
  private paraExportar = new Map<string, { malha: Malha; eixo: 0 | 2; giro: number; espelha: boolean; deitar?: LugarRigido }>();
  /** a última fuselagem inteira com amparo, antes dele: mexer no componente não refaz o oco nem as nervuras */
  private inteira: { chave: string; de: OficinaMalha["wasm"]; corpo: M } | null = null;
  /** formas já lidas para achar em que parte um componente está, por parte */
  private formas = new Map<string, { chave: string; forma: Forma | null }>();
  /** a última junta de cada estrutura */
  private juntas = new Map<string, JuntaPronta>();
  /** fuselagens inteiras calculadas para receber amparo (testes) */
  inteirasFeitas = 0;

  /** `local` = URL do manifold.wasm (no navegador); `abrir` só muda nos testes. */
  constructor(private local?: string, private abrir: (local?: string) => Promise<OficinaMalha> = abrirMalha) {}

  /** O que cada estrutura tem agora e os corpos para a vista. Não calcula malha. Chamar no fim de toda reconstrução. */
  conferir(features: Feature[], lidas: PartesLidas, amparos?: AmparosPedidos): { estruturas: Record<string, ResultadoEstrutura>; corpos: CorpoDaEstrutura[] } {
    this.ultima = { features, lidas: new Map(lidas), amparos };
    this.mostradas.clear();
    this.paraExportar.clear();
    const estruturas: Record<string, ResultadoEstrutura> = {}, corpos: CorpoDaEstrutura[] = [];
    for (const e of features) if (e.tipo === "estrutura" && !estaSuprimida(e, features)) estruturas[e.id] = this.resultado(e, corpos);
    // a malha da vista é a parte cara (84 bytes por triângulo e cópia) e sai da malha local: só a de quem aparece fica
    for (const [c, g] of this.guardadas) if (!this.mostradas.has(c)) delete g.vista;
    this.liberarFora();
    return { estruturas, corpos };
  }

  /** O mesmo, com a peça da última `conferir` e outros componentes. */
  reconferir(amparos?: AmparosPedidos) { return this.conferir(this.ultima.features, this.ultima.lidas, amparos); }
  get features(): Feature[] { return this.ultima.features; }

  /** STL binário, em mm, da peça `copia` mostrada na última `conferir` (ver `emPe`). Desatualizada não sai. */
  stl(id: string, copia: number): ArrayBuffer {
    const p = this.paraExportar.get(`${id}#${copia}`);
    if (!p) throw new ErroEstrutura("Esta peça mudou ou não existe mais: gere a estrutura de novo antes de exportar.");
    return paraStl(p.deitar ? emPe(deitada(p.malha, p.deitar), 2, p.giro, p.espelha) : emPe(p.malha, p.eixo, p.giro, p.espelha));
  }

  /**
   * Calcula as partes não geradas, mudadas ou que falharam, lidas na última `conferir`. Pedido novo cancela o anterior; o que
   * terminou antes fica guardado. Depois dele, reconstruir para ver. Só lança quando o manifold não carrega ou a estrutura
   * não existe: falha de parte fica na parte.
   */
  async gerar(id: string, o: OpcoesGerar = {}): Promise<{ cancelado: boolean; refeitas: string[] }> {
    const meu = ++this.pedido, { features, lidas, amparos } = this.ultima, e = features.find((f): f is FeatureEstrutura => f.id === id && f.tipo === "estrutura");
    if (!e) throw new ErroEstrutura("Esta estrutura não existe mais na peça.");
    if (estaSuprimida(e, features)) throw new ErroEstrutura("A estrutura está suprimida: ative-a para gerar.");
    const fila = this.partes(e, features, lidas, this.amparosDe(e, features, lidas, amparos)).flatMap(({ pedida }) => (pedida && this.precisa(id, pedida) ? [pedida] : []));
    const refeitas: string[] = [];
    let k: OficinaMalha | null = null;
    const motor: Motor = { abrir: async () => (k ??= await this.carregar()), largar: () => { descarregarManifold(); k = null; this.inteira = null; } };
    for (const [feitas, p] of fila.entries()) {
      const etapa = async (nome: ProgressoEstrutura["etapa"]) => {
        o.aoProgredir?.({ feitas, total: fila.length, parte: p.parte.nome, etapa: nome });
        await pausa();
        if (meu !== this.pedido || o.cancelado?.()) throw new Cancelada();
      };
      try {
        const { g, pane } = await this.calcular(e, p, etapa, motor);
        if (pane) motor.largar();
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
  esvaziar() { this.pedido++; this.guardadas.clear(); this.paraExportar.clear(); this.formas.clear(); this.juntas.clear(); this.soltarInteira(); this.ultima = { features: [], lidas: new Map() }; }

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

  /** Em que parte entra o amparo de cada componente. A forma de cada parte só é lida se houver componente solto na aeronave. */
  private amparosDe(e: FeatureEstrutura, features: Feature[], lidas: PartesLidas, pedidos: AmparosPedidos | undefined): AmparosDaAeronave {
    return amparosDaAeronave(e, features, pedidos, (id) => this.formaGuardada(id, lidas));
  }

  private formaGuardada(id: string, lidas: PartesLidas): Forma | null {
    const lida = lidas.get(id);
    if (!lida) return null;
    const chave = JSON.stringify(lida), pronta = this.formas.get(id);
    if (pronta?.chave === chave) return pronta.forma;
    let forma: Forma | null = null;
    try { forma = formaDe(lida); } catch { /* a parte sem forma não recebe componente nem junta, e a estrutura dela já diz por quê */ }
    this.formas.set(id, { chave, forma });
    return forma;
  }

  /** A junta e as duas partes dela; null = desligada ou sem asa principal ativa. Só refaz a conta quando algo dela muda. */
  private juntaDe(e: FeatureEstrutura, features: Feature[], lidas: PartesLidas): { asa: string; fuselagem?: string; pronta: JuntaPronta } | null {
    if (!e.junta || !e.aeronave) return null;
    // o mesmo critério de `asaPrincipal` e `fuselagemCentral` (src/aeronave/modelos.ts), entre as ativas
    const ativas = partesDe(e.aeronave, features).filter((p) => !estaSuprimida(p, features));
    const asa = ativas.find((p): p is FeatureAsa => p.tipo === "asa" && (p.papel ?? "asa") === "asa"), fus = ativas.find((p): p is FeatureFuselagem => p.tipo === "fuselagem" && !p.espelhar);
    if (!asa) return null;
    const lugar = (p: Parte | undefined): Pose => p?.pose ?? { x: 0, y: 0, z: 0, giro: 0 }, a = lugar(asa), f = lugar(fus), perto = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
    const poseAsa: Pose = { x: perto(a.x - f.x), y: perto(a.y - f.y), z: a.z, giro: a.giro }, pose: Pose = { x: 0, y: 0, z: f.z, giro: f.giro };
    const formaAsa = this.formaGuardada(asa.id, lidas), formaFus = fus ? this.formaGuardada(fus.id, lidas) : null, lidaAsa = lidas.get(asa.id);
    const parede = (p: Parte, forma: Forma) => medidasDaParte(e, linhaDe(e, p.id), forma).parede;
    const paredes = [formaAsa && parede(asa, formaAsa), fus && formaFus && parede(fus, formaFus)];
    const chave = JSON.stringify([
      e.junta, e.filete, e.folga, paredes, { ...formaDoRecurso(asa), superficies: undefined }, (lidaAsa && "curvas" in lidaAsa && lidaAsa.curvas) || null, !!asa.inteira, poseAsa,
      fus ? [formaDoRecurso(fus), pose] : null,
    ]);
    let pronta = this.juntas.get(e.id);
    if (pronta?.chave !== chave) {
      pronta = { chave, pose };
      const comErro = formaAsa?.tipo !== "asa" ? asa : fus && formaFus?.tipo !== "fuselagem" ? fus : null;
      if (comErro) pronta.motivo = `A junta da asa espera "${comErro.nome}", que está com erro ou não pode receber estrutura.`;
      else try {
        pronta.junta = juntaDaAsa(
          { forma: formaAsa as Extract<Forma, { tipo: "asa" }>, pose: poseAsa, inteira: !!asa.inteira }, fus ? { forma: formaFus as Extract<Forma, { tipo: "fuselagem" }>, pose } : null,
          { ...e.junta, filete: e.filete, folga: e.folga, paredeAsa: paredes[0] as number, paredeFuselagem: (paredes[1] ?? 0) as number },
        );
      } catch (x) { pronta.motivo = x instanceof Error ? x.message : String(x); }
      this.juntas.set(e.id, pronta);
    }
    return { asa: asa.id, fuselagem: fus?.id, pronta };
  }

  /** Asas e fuselagens ativas do grupo; sem `pedida`, a parte está com erro. */
  private partes(e: FeatureEstrutura, features: Feature[], lidas: PartesLidas, amparos: AmparosDaAeronave): { parte: Parte; pedida?: Pedida }[] {
    const j = this.juntaDe(e, features, lidas);
    return (e.aeronave ? partesDe(e.aeronave, features) : []).flatMap((parte) => {
      if ((parte.tipo !== "asa" && parte.tipo !== "fuselagem") || estaSuprimida(parte, features)) return [];
      const lida = lidas.get(parte.id), linha = linhaDe(e, parte.id);
      if (!lida) return [{ parte }];
      const amparados = amparos.partes.get(parte.id)?.amparados ?? [], ajustes = ajustesQueValem(linha.amparos), propria = chaveDe(e, parte, linha, "curvas" in lida ? lida.curvas : null);
      // sem junta e sem componente amparado, a chave é a de sempre
      const junta = j && (parte.id === j.asa || parte.id === j.fuselagem) ? j.pronta : undefined, base = junta ? `${propria}#junta${junta.chave}` : propria;
      return [{ parte, pedida: { parte, linha, lida, base, junta, amparados, ajustes, chave: amparados.length ? `${base}#${JSON.stringify(chaveDosAmparos(amparados, ajustes))}` : base } }];
    });
  }

  private async calcular(
    e: FeatureEstrutura, p: Pedida, etapa: Etapa, motor: Motor,
  ): Promise<{ g: Guardada; pane: boolean }> {
    const g: Guardada = { chave: p.chave, naPeca: IGUAL, avisos: [], pecas: [], amparos: [], oferecerCasca: false, triangulos: 0 }, soltos: M[] = [];
    let pane = false;
    await etapa("forma");
    let plano: PlanoDaParte;
    try {
      const forma = formaDe(p.lida), tipo = p.linha.tipoEstrutura ?? e.tipoEstrutura;
      g.naPeca = daForma(forma);
      if (tipo !== "casca") throw new ErroEstrutura(`${NOMES_TIPO[tipo]} ainda não é gerada: use a casca com reforço.`, true);
      const { junta, pose, motivo } = p.junta ?? {};
      if (motivo) throw new ErroEstrutura(motivo);
      plano = !junta ? planejarParte(e, p.linha, forma) : forma.tipo === "asa" ? planoComJunta(planejarParte(e, p.linha, forma), junta) : planoDaFuselagemComJunta(e, p.linha, forma, junta, pose!);
      g.avisos = plano.avisos;
    } catch (x) {
      g.motivo = x instanceof Error ? x.message : String(x);
      g.oferecerCasca = x instanceof ErroEstrutura && x.oferecerCasca;
      return { g, pane };
    }
    if (p.amparados.length) return this.comAmparos(e, p, plano, g, etapa, motor);
    const asa = plano.forma.tipo === "asa", k = await motor.abrir();
    try {
      await etapa("malha");
      const corpo = (asa ? asaComRecortes : malhaDaFuselagem)(k, plano);
      soltos.push(corpo);
      await etapa("cortes");
      const cortadas = (asa ? partesDaAsa : partesDaFuselagem)(k, plano, corpo);
      for (const c of cortadas) if (c.corpo) soltos.push(c.corpo);
      const moveis = pecasDasMoveis(k, e, plano, cortadas.length + 1, soltos);
      // `cortarEmPartes` segura o erro de cada peça: não dá para saber se foi recusa ou pane
      pane = cortadas.some((c) => c.erro) || moveis.pecas.some((c) => c.erro);
      await etapa("medidas");
      g.pecas = [...medirPartes(cortadas, plano), ...moveis.pecas];
      g.avisos = [...g.avisos, ...moveis.avisos];
      g.triangulos = contar(g.pecas);
    } catch (x) {
      if (x instanceof Cancelada) throw x;
      pane = ehPane(x);
      g.pecas = [];
      g.motivo = pane ? PANE : (x as Error).message;
      g.oferecerCasca = x instanceof ErroEstrutura && x.oferecerCasca;
    } finally {
      for (const m of soltos) try { m.delete(); } catch { /* depois de pane a memória do manifold já não vale */ }
    }
    return { g, pane };
  }

  private soltarInteira() {
    try { this.inteira?.corpo.delete(); } catch { /* a memória do manifold já não vale */ }
    this.inteira = null;
  }

  /** A fuselagem sem amparo, guardada entre um `gerar` e outro. */
  private inteiraDe(k: OficinaMalha, chave: string, plano: PlanoDaParte): M {
    if (this.inteira?.chave === chave && this.inteira.de === k.wasm) return this.inteira.corpo;
    this.soltarInteira();
    const corpo = malhaDaFuselagem(k, plano);
    this.inteirasFeitas++;
    this.inteira = { chave, de: k.wasm, corpo };
    return corpo;
  }

  /**
   * Fuselagem com componentes amparados. O amparo que estraga uma peça sai, com o motivo, e a parte é refeita sem ele: a
   * falha de um não derruba a parte nem os outros. Só refaz quando há peça ruim, e nunca deixa a parte pior.
   */
  private async comAmparos(e: FeatureEstrutura, p: Pedida, plano: PlanoDaParte, g: Guardada, etapa: Etapa, motor: Motor): Promise<{ g: Guardada; pane: boolean }> {
    interface Tentativa { pecas: PecaGuardada[]; plano: PlanoDaParte; prontos: PlanoDoAmparo[]; falhas: FalhaDoAmparo[]; avisos: string[]; ruins: number; motivo?: string; oferecerCasca?: boolean }
    type Quem = Pick<ComponenteAmparado, "componente" | "lado">;
    const mesmo = (a: Quem, b: Quem) => a.componente === b.componente && a.lado === b.lado;
    const tentar = async (fora: readonly Quem[]): Promise<Tentativa> => {
      const k = await motor.abrir(), soltos: M[] = [], [componentes, ajustes] = semEles(p.amparados, p.ajustes, fora);
      let suspeita = false;
      try {
        await etapa("malha");
        const inteira = this.inteiraDe(k, p.base, plano), r = unirAmparos(k, e, p.linha, plano, inteira, componentes, ajustes);
        soltos.push(...r.placas.map((x) => x.placa));
        if (r.corpo) soltos.push(r.corpo);
        // o gerador de cada amparo segura o erro dele; se não foi recusa nossa, a memória é suspeita
        suspeita = r.falhas.some((x) => /^(Não foi possível gerar|A malha de) .*(memory access|unreachable|table index)/.test(x.motivo));
        await etapa("cortes");
        const cortadas = partesDaFuselagem(k, r.plano, r.corpo ?? inteira);
        for (const c of cortadas) if (c.corpo) soltos.push(c.corpo);
        suspeita ||= cortadas.some((c) => c.erro);
        await etapa("medidas");
        const pecas = [...medirPartes(cortadas, r.plano), ...r.placas.map((x, i): PecaGuardada => ({
          ...medirPeca(x.placa, cortadas.length + i + 1, "A placa da parede de fogo", 0, x.mesa), placa: { componente: x.componente, lado: x.lado, nome: x.nome }, deitar: x.deitar,
        }))];
        return { pecas, plano: r.plano, prontos: r.prontos, falhas: r.falhas, avisos: r.avisos, ruins: pecas.filter((x) => x.erro).length };
      } catch (x) {
        if (x instanceof Cancelada) throw x;
        suspeita = ehPane(x);
        return { pecas: [], plano, prontos: [], falhas: [], avisos: [], ruins: Infinity, motivo: suspeita ? PANE : (x as Error).message, oferecerCasca: x instanceof ErroEstrutura && x.oferecerCasca };
      } finally {
        for (const m of soltos) try { m.delete(); } catch { /* depois de pane a memória do manifold já não vale */ }
        if (suspeita) motor.largar();
      }
    };

    let t = await tentar([]);
    const fora: FalhaDoAmparo[] = [];
    for (let livre = true; t.ruins && livre;) {
      livre = false;
      const ruins = t.pecas.flatMap((x, i) => (x.erro ? [{ x, trecho: t.plano.partes[i] }] : []));
      // sem peça nenhuma não dá para saber de quem é a culpa
      const suspeitos: (Quem & { nome: string })[] = t.motivo ? p.amparados.filter((c) => !fora.some((x) => mesmo(x, c)))
        : t.prontos.filter((a) => ruins.some(({ x, trecho }) => (x.placa ? mesmo(x.placa, a) : a.faixa[1] > trecho.de && a.faixa[0] < trecho.ate)));
      if (!suspeitos.length) break;
      const erro = t.motivo ?? ruins[0].x.erro!;
      let melhor = await tentar([...fora, ...suspeitos]), culpados = suspeitos;
      // a peça continua ruim sem eles: o defeito é da parte, e eles ficam
      if (melhor.ruins >= t.ruins) break;
      if (suspeitos.length > 1) for (const s of suspeitos) {
        const so = await tentar([...fora, s]);
        if (so.ruins <= melhor.ruins) { melhor = so; culpados = [s]; break; }
      }
      fora.push(...culpados.map(({ componente, lado, nome }) => ({ componente, lado, nome, motivo: `Com este amparo a peça não sai: ${erro}` })));
      t = melhor;
      livre = true;
    }

    g.pecas = t.pecas;
    g.triangulos = contar(t.pecas);
    g.avisos = [...plano.avisos, ...t.avisos];
    if (t.motivo) { g.motivo = t.motivo; g.oferecerCasca = !!t.oferecerCasca; }
    g.amparos = [
      ...t.prontos.map(({ componente, lado, nome, tipo, avisos, faixa }): AmparoDaEstrutura => {
        const meio = (faixa[0] + faixa[1]) / 2, em = t.plano.partes.find((x) => meio < x.ate) ?? t.plano.partes[t.plano.partes.length - 1];
        return { componente, lado, nome, estado: "pronto", tipo, numero: em.numero, avisos };
      }),
      ...[...t.falhas, ...fora].map(recusado),
    ];
    return { g, pane: false };
  }

  private resultado(e: FeatureEstrutura, corpos: CorpoDaEstrutura[]): ResultadoEstrutura {
    const { features, lidas, amparos: pedidos } = this.ultima, amparos = this.amparosDe(e, features, lidas, pedidos), doGrupo = e.aeronave ? partesDe(e.aeronave, features) : [], avisos: string[] = [];
    let copia = 0, massa = 0, falhas = 0;
    const soma: Vec3 = [0, 0, 0];
    // o nome pode ter mudado depois de gerada
    const nome = (id: string, antigo: string) => pedidos?.componentes.find((c) => c.id === id)?.nome ?? antigo, comNome = (a: AmparoDaEstrutura) => ({ ...a, nome: nome(a.componente, a.nome) });
    const partes = this.partes(e, features, lidas, amparos).map(({ parte, pedida }): ParteDaEstrutura => {
      const g = this.guardadas.get(`${e.id}#${parte.id}`), r: ParteDaEstrutura = { parte: parte.id, nome: parte.nome, estado: "naoGerada", oferecerCasca: false, avisos: [], pecas: [], amparos: (amparos.partes.get(parte.id)?.recusados ?? []).map(recusado) };
      if (!pedida) return { ...r, estado: "falhou", motivo: `${parte.nome} está com erro. A estrutura dela volta quando ele for corrigido.` };
      if (!g) return r;
      if (g.chave !== pedida.chave) return { ...r, estado: "desatualizada" };
      r.amparos = [...g.amparos.map(comNome), ...r.amparos];
      if (g.motivo) return { ...r, estado: "falhou", motivo: g.motivo, oferecerCasca: g.oferecerCasca, avisos: g.avisos };
      this.mostradas.add(`${e.id}#${parte.id}`);
      const onde = lugares(parte, g.naPeca), lugar = JSON.stringify(onde);
      if (g.vista?.lugar !== lugar) g.vista = { lugar, corpos: onde.map((l) => g.pecas.map((x) => x.malha ? paraVista(x.malha, l, x.volume, x.area) : null)) };
      const certa = g.pecas.find((x) => x.malha), nomes = lados(onde.map((l) => levar(l, certa?.centro ?? [0, 0, 1])));
      falhas += g.pecas.filter((x) => x.erro).length;
      const pecas = onde.flatMap((l, i) => g.pecas.map((x, j): PecaDaEstrutura => {
        const { numero, erro, volume, tamanho, impressao, movel } = x, centro = levar(l, x.centro), vista = g.vista!.corpos[i][j];
        const comum = { numero, ...(x.placa && { placa: { ...x.placa, nome: nome(x.placa.componente, x.placa.nome) } }), ...(movel && { movel }), ...(nomes[i] && { lado: nomes[i] }), volume, massa: x.massa, centro, tamanho, impressao };
        if (!vista) return { ...comum, erro };
        massa += x.massa;
        for (let q = 0; q < 3; q++) soma[q] += x.massa * centro[q];
        corpos.push({ ...vista, idCorpo: e.id, copia });
        this.paraExportar.set(`${e.id}#${copia}`, { malha: x.malha!, eixo: parte.tipo === "asa" ? 2 : 0, giro: impressao.giro, espelha: determinante(l) < 0, deitar: x.deitar });
        return { ...comum, copia: copia++ };
      }));
      return { ...r, estado: "pronta", avisos: g.avisos, pecas };
    });
    if (!partes.length) avisos.push("Não há asa nem fuselagem ativa nesta Aeronave para receber a estrutura.");
    if (doGrupo.some((f) => f.tipo === "carenagem" && !estaSuprimida(f, features))) avisos.push("A carenagem não entra na estrutura.");
    const pronta = e.junta && this.juntaDe(e, features, lidas)?.pronta;
    if (e.junta && !pronta && doGrupo.length) avisos.push(SEM_ASA);
    const orfas = e.partes.filter((l) => !doGrupo.some((f) => f.id === l.parte)).length;
    if (orfas) avisos.push(orfas > 1 ? `As mudanças feitas em ${orfas} partes que não existem mais na Aeronave não valem.` : "As mudanças feitas numa parte que não existe mais na Aeronave não valem.");
    if (falhas) avisos.push(falhas > 1 ? `${falhas} peças não puderam ser geradas.` : "Uma peça não pôde ser gerada.");
    const tem = (...s: ParteDaEstrutura["estado"][]) => partes.some((p) => s.includes(p.estado));
    const estado = !tem("naoGerada", "desatualizada") ? (partes.length ? "pronta" : "naoGerada") : tem("pronta", "desatualizada") ? "desatualizada" : "naoGerada";
    return { estado, partes, avisos, amparosSemParte: amparos.semParte.map(recusado), ...(e.junta && { junta: resumoDaJunta(pronta || undefined) }), massa, ...(massa > 0 && { centro: soma.map((v) => v / massa) as Vec3 }) };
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
  const dosAmparos = ({ nome, lado, motivo, avisos }: AmparoDaEstrutura) => {
    const quem = `${nome}${lado === "espelho" ? " (espelho)" : ""}`;
    return [...(motivo ? [`${quem}, sem amparo: ${motivo}`] : []), ...avisos.map((a) => `${quem}, amparo: ${a}`)];
  };
  return [
    ...(r.estado === "naoGerada" && r.partes.length ? ["Estrutura ainda não gerada."] : falta ? [`Falta gerar a estrutura: ${falta}.`] : []),
    ...(mudou ? [`Mudou depois de gerada: ${mudou}. Gere a estrutura de novo.`] : []),
    ...r.partes.flatMap((p) => [
      ...(p.motivo ? [`${p.nome}: ${p.motivo}`] : []),
      ...[...new Set(p.pecas.flatMap((x) => (x.erro ? [x.erro] : [])))].map((m) => `${p.nome}: ${m}`),
      ...p.avisos.map((a) => `${p.nome}: ${a}`),
      ...p.amparos.flatMap(dosAmparos),
    ]),
    ...r.amparosSemParte.flatMap(dosAmparos),
    ...r.avisos,
  ];
}
