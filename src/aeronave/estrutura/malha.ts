// Estrutura da Aeronave: malha comum à asa (E2) e à fuselagem (E3), pelo manifold-3d que a joia já usa.
// Sem kernel, sem tela. Interface resumida em docs/funcional/estrutura-aeronave.md §10.4. Unidades: mm, mm², mm³.
// Dono do objeto: todo Manifold devolvido aqui é de quem chamou, que libera com .delete() ou cria dentro de `escopo`.

import type { Manifold, ManifoldToplevel } from "manifold-3d";
import { carregarManifold, stlBinario } from "../../joia/uniao";

export type M = Manifold;
export type V3 = [number, number, number];
/** Malha solta: 3 coordenadas por vértice, 3 índices por triângulo. */
export interface Malha { pos: Float32Array; tri: Uint32Array }

export class ErroMalha extends Error {}

export interface OpcoesConferencia {
  /** direção de impressão: 0 = X, 1 = Y, 2 = Z */
  eixo: 0 | 1 | 2;
  /** 1 = imprime de menos para mais no eixo (padrão); −1 = ao contrário */
  sentido?: 1 | -1;
  /** volume da mesma parte sem oco: liga a detecção de "cheia" */
  cheia?: number;
}
export interface Conferencia {
  /** arestas sem par no sentido contrário; acima de 0, volume e pedaços não valem */
  abertas: number;
  /** corpos soltos; cavidade fechada não conta */
  pedacos: number;
  volume: number;
  /** o oco sumiu: volume ≥ 99,5 % do da forma cheia */
  cheia: boolean;
  /** área mais inclinada que 47° da vertical, virada para a mesa, fora a que encosta nela */
  balanco: number;
  area: number;
  triangulos: number;
  min: V3;
  max: V3;
}

/** 47° e não 45°: a rampa de 45° arredondada em 32 bits não pode virar balanço. */
const LIMITE_BALANCO = Math.sin((47 * Math.PI) / 180);
const NA_MESA = 0.05, QUASE_CHEIA = 0.995, PONTO_IGUAL = 1e-5;
/** Flecha máxima do cilindro facetado (mm). */
const FLECHA = 0.005;

export type OficinaMalha = Awaited<ReturnType<typeof abrirMalha>>;

/** Carrega o manifold-3d (no Worker, `local` = URL do .wasm) e devolve as ferramentas. */
export async function abrirMalha(local?: string) {
  const wasm = (await carregarManifold(local)) as unknown as ManifoldToplevel;
  const { Manifold, Mesh } = wasm;

  /** Libera no fim, com erro ou não, tudo o que passou por `g`, menos o devolvido (sozinho, em lista ou em objeto). */
  function escopo<T>(f: (g: <O extends { delete(): void }>(o: O) => O) => T): T {
    const meus = new Set<{ delete(): void }>();
    try {
      const r = f((o) => (meus.add(o), o));
      if (r && typeof r === "object") for (const x of [r, ...Object.values(r)]) meus.delete(x as M);
      return r;
    } finally {
      for (const x of meus) x.delete();
    }
  }

  /** Pele fechada por anéis com o mesmo número de pontos, na mesma ordem; pontas tampadas. O lado de fora se acerta sozinho. */
  function deAneis(aneis: V3[][]): M {
    const total = aneis[0]?.length ?? 0;
    if (aneis.length < 2 || aneis.some((a) => a.length !== total)) throw new ErroMalha("Os anéis precisam ser dois ou mais, todos com o mesmo número de pontos.");
    if (aneis.some((a) => a.some((p) => !p.every(Number.isFinite)))) throw new ErroMalha("Há um ponto inválido num dos anéis.");
    // fuga de espessura 0: o ponto se repete em todos os anéis e sai de todos
    const fica = Array.from({ length: total }, (_, j) => j).filter((j) => aneis.some((a) => distancia(a[j], a[(j + 1) % total]) > PONTO_IGUAL));
    const n = fica.length, ultimo = (aneis.length - 1) * n;
    if (n < 3) throw new ErroMalha("Os anéis têm menos de três pontos diferentes.");
    const limpos = aneis.map((a) => fica.map((j) => a[j])), t: number[] = [];
    for (let i = 0; i < ultimo; i += n) for (let j = 0; j < n; j++) {
      const a = i + j, b = i + ((j + 1) % n);
      t.push(a, b, b + n, a, b + n, a + n);
    }
    // a pele percorre o primeiro anel na ordem dele e o último ao contrário; a tampa, o inverso
    for (const [a, b, c] of tampa(limpos[0])) t.push(a, c, b);
    for (const [a, b, c] of tampa(limpos[limpos.length - 1])) t.push(ultimo + a, ultimo + b, ultimo + c);
    const pos = new Float32Array(limpos.flat(2)), tri = new Uint32Array(t);
    if (volumeDe({ pos, tri }) < 0) for (let i = 0; i < tri.length; i += 3) [tri[i + 1], tri[i + 2]] = [tri[i + 2], tri[i + 1]];
    return deMalha({ pos, tri });
  }

  /** Triângulos do anel, na ordem dele. Anel que fechou num ponto ou numa linha: leque sem área, só para fechar. */
  function tampa(anel: V3[]): number[][] {
    const n = [0, 0, 0], o = anel[0];
    anel.forEach((p, i) => {
      const q = anel[(i + 1) % anel.length], c = vetorial(menos(p, o), menos(q, o));
      for (let k = 0; k < 3; k++) n[k] += c[k];
    });
    const c = Math.hypot(...n);
    const leque = () => anel.slice(2).map((_, i) => [0, i + 1, i + 2]);
    if (c < 1e-9) return leque();
    const N = n.map((x) => x / c) as V3, menor = N.map(Math.abs).indexOf(Math.min(...N.map(Math.abs)));
    const u0 = vetorial([0, 1, 2].map((k) => (k === menor ? 1 : 0)) as V3, N), l = Math.hypot(...u0), u = u0.map((x) => x / l) as V3, v = vetorial(N, u);
    return wasm.triangulate([anel.map((p) => { const d = menos(p, o); return [escalar(d, u), escalar(d, v)] as [number, number]; })]);
  }

  /** Malha solta para sólido; aberta ou inválida é recusada. */
  function deMalha(m: Malha): M {
    try {
      return new Manifold(new Mesh({ numProp: 3, vertProperties: m.pos, triVerts: m.tri }));
    } catch (e) {
      throw new ErroMalha(`A malha não fecha um sólido (${(e as Error).message || "inválida"}).`);
    }
  }

  /** Bloco pelo centro; giros em graus em torno de X, depois Y, depois Z. */
  const placa = (centro: V3, tamanho: V3, giro: V3 = [0, 0, 0]): M => escopo((g) => g(g(Manifold.cube(tamanho, true)).rotate(giro)).translate(centro));

  /** Cilindro entre dois pontos, com `sobra` a mais em cada ponta. */
  function cilindro(de: V3, ate: V3, raio: number, sobra = 0): M {
    const d = menos(ate, de), c = Math.hypot(...d);
    if (!(c > 0) || !(raio > 0)) throw new ErroMalha("O cilindro precisa de comprimento e raio maiores que zero.");
    const graus = 180 / Math.PI, lados = Math.max(48, 4 * Math.ceil(Math.PI / Math.acos(1 - Math.min(1, FLECHA / raio)) / 4));
    return escopo((g) => {
      const z = g(g(Manifold.cylinder(c + 2 * sobra, raio, raio, lados)).translate([0, 0, -sobra]));
      return g(z.rotate([-Math.atan2(d[1], Math.hypot(d[0], d[2])) * graus, Math.atan2(d[0], d[2]) * graus, 0])).translate(de);
    });
  }

  const unir = (ms: M[]): M => Manifold.union(ms);

  /** Tira os pedaços soltos menores que `volMin` (mm³). Sempre devolve um objeto novo. */
  function semRestos(m: M, volMin = 50): M {
    return escopo((g) => {
      const restos = m.decompose().map((x) => g(x)).filter((x) => { const v = x.volume(); return v > 0 && v < volMin; });
      // subtrair em vez de recompor com o que fica: Manifold.compose perde as cavidades fechadas
      return m.subtract(g(unir(restos)));
    });
  }

  /** Volume em comum (mm³); encostar face com face dá 0. */
  function interferencia(a: M, b: M): number {
    return escopo((g) => {
      const c = g(a.intersect(b)), s = c.status();
      if (s !== "NoError") throw new ErroMalha(`A interferência não pôde ser medida (${s}).`);
      return c.volume();
    });
  }

  return { wasm, escopo, deAneis, deMalha, placa, cilindro, unir, semRestos, interferencia };
}

/** Malha solta de um sólido. */
export function paraMalha(m: M): Malha {
  const s = m.status();
  if (s !== "NoError") throw new ErroMalha(`A conta da malha falhou (${s}).`);
  const g = m.getMesh(), np = g.numProp;
  if (np === 3) return { pos: g.vertProperties, tri: g.triVerts };
  return { pos: Float32Array.from({ length: g.numVert * 3 }, (_, i) => g.vertProperties[Math.floor(i / 3) * np + (i % 3)]), tri: g.triVerts };
}

/** Mede uma parte. Aceita também a malha relida do STL, que pode vir aberta. */
export function conferir(m: M | Malha, o: OpcoesConferencia): Conferencia {
  const malha = "tri" in m ? m : paraMalha(m), { pos, tri } = malha;
  const nv = pos.length / 3, nt = tri.length / 3, sentido = o.sentido ?? 1;
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < min[k]) min[k] = pos[i]; if (pos[i] > max[k]) max[k] = pos[i]; }

  // ida e volta de cada aresta se anulam; triângulos com aresta em comum são do mesmo corpo
  const arestas = new Map<number, { saldo: number; t: number }>(), pai = Uint32Array.from({ length: nt }, (_, i) => i);
  const raiz = (i: number) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  for (let i = 0; i < tri.length; i++) {
    const t = Math.floor(i / 3), a = tri[i], b = tri[i % 3 === 2 ? i - 2 : i + 1];
    if (a === b) continue;
    const k = Math.min(a, b) * nv + Math.max(a, b), passo = a < b ? 1 : -1, x = arestas.get(k);
    if (x) { x.saldo += passo; pai[raiz(t)] = raiz(x.t); } else arestas.set(k, { saldo: passo, t });
  }
  let abertas = 0;
  for (const x of arestas.values()) if (x.saldo) abertas++;

  const porCorpo = new Map<number, number>(), e = o.eixo;
  let volume = 0, area = 0, balanco = 0;
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = cantos(malha, t), n = vetorial(menos(b, a), menos(c, a)), dobro = Math.hypot(...n), v = escalar(menos(a, min), n) / 6, r = raiz(t);
    volume += v;
    porCorpo.set(r, (porCorpo.get(r) ?? 0) + v);
    area += dobro / 2;
    const naMesa = sentido > 0 ? Math.max(a[e], b[e], c[e]) < min[e] + NA_MESA : Math.min(a[e], b[e], c[e]) > max[e] - NA_MESA;
    if (!naMesa && -sentido * n[e] > LIMITE_BALANCO * dobro) balanco += dobro / 2;
  }
  // cavidade fechada é um corpo de volume negativo
  const pedacos = [...porCorpo.values()].filter((v) => v > 1e-6).length;
  return { abertas, pedacos, volume, cheia: o.cheia !== undefined && volume >= QUASE_CHEIA * o.cheia, balanco, area, triangulos: nt, min, max };
}

/** STL binário, em mm. */
export const paraStl = (m: M | Malha): ArrayBuffer => stlBinario("tri" in m ? m : paraMalha(m));

/** Lê o STL binário e solda os vértices de posição igual. Não conserta nem reorienta nada: serve para conferir o arquivo que saiu. */
export function lerStl(buf: ArrayBuffer): Malha {
  const dv = new DataView(buf), nt = buf.byteLength >= 84 ? dv.getUint32(80, true) : -1;
  if (nt < 0 || buf.byteLength !== 84 + 50 * nt) throw new ErroMalha("O arquivo não é um STL binário completo.");
  const pos: number[] = [], tri = new Uint32Array(3 * nt), vistos = new Map<string, number>();
  for (let i = 0; i < 3 * nt; i++) {
    const o = 96 + 50 * Math.floor(i / 3) + 12 * (i % 3), p = [0, 4, 8].map((k) => dv.getFloat32(o + k, true)), chave = p.join();
    let j = vistos.get(chave);
    if (j === undefined) { vistos.set(chave, (j = pos.length / 3)); pos.push(...p); }
    tri[i] = j;
  }
  return { pos: new Float32Array(pos), tri };
}

const menos = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const escalar = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const distancia = (a: V3, b: V3) => Math.hypot(...menos(a, b));
const cantos = (m: Malha, t: number) => [0, 1, 2].map((k) => { const j = 3 * m.tri[3 * t + k]; return [m.pos[j], m.pos[j + 1], m.pos[j + 2]] as V3; });
/** Volume com sinal (positivo = normais para fora). */
function volumeDe(m: Malha): number {
  let v = 0;
  const o = cantos(m, 0)[0];
  for (let t = 0; t < m.tri.length / 3; t++) { const [a, b, c] = cantos(m, t).map((p) => menos(p, o)); v += escalar(a, vetorial(b, c)) / 6; }
  return v;
}
