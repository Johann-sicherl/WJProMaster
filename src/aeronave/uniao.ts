// União da Aeronave — contas puras (docs/funcional/aeronave.md §3.5, §3.6 e §6, A12): conferência da união por retas,
// sem booleana, tolerância do STL e os dois formatos de STL. Sem kernel e sem DOM.

import type { Vec3 } from "../model";

/** Triângulos com os vértices repetidos por face, como saem do kernel. */
export interface MalhaDeTriangulos { vertices: ArrayLike<number>; triangulos: ArrayLike<number> }

export interface Conferencia {
  /** mm³ medidos pelas retas: das partes juntas (o que é comum conta uma vez) e da união */
  volumePartes: number;
  volumeUniao: number;
  /** mm³ de cada parte sozinha */
  volumes: number[];
  /** mm³ de cada parte que a união não tem */
  falta: number[];
  /** mm³ da união que não são de parte nenhuma */
  sobra: number;
}

export function limites(ms: MalhaDeTriangulos[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { vertices: v } of ms) for (let i = 0; i < v.length; i++) {
    min[i % 3] = Math.min(min[i % 3], v[i]);
    max[i % 3] = Math.max(max[i % 3], v[i]);
  }
  return { min, max };
}

/** mm² */
export function areaDaMalha({ vertices: v, triangulos: t }: MalhaDeTriangulos): number {
  let soma = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [P, Q, R] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]], a = [0, 1, 2].map((k) => v[Q + k] - v[P + k]), b = [0, 1, 2].map((k) => v[R + k] - v[P + k]);
    soma += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
  }
  return soma;
}

/**
 * Índices das partes a que falta material na união. O limite é 1 % da parte mais o que a tolerância da malha explica
 * na pele dela (numa asa fina pesa mais que o 1 %). `sobra` = a união tem material que não é de parte nenhuma.
 */
export function faltasDaUniao(c: Conferencia, areas: number[], tolerancia: number): { partes: number[]; sobra: boolean } {
  return {
    partes: c.falta.flatMap((f, i) => (f > 0.01 * c.volumes[i] + 0.25 * areas[i] * tolerancia ? [i] : [])),
    sobra: c.sobra > 0.002 * c.volumePartes + 0.25 * areas.reduce((s, a) => s + a, 0) * tolerancia,
  };
}

/** Onde cada reta paralela a `eixo` cruza a malha: chave da reta → posições em ordem. */
function cruzamentos(m: MalhaDeTriangulos, eixo: 0 | 1 | 2, origem: Vec3, passo: number, colunas: number): Map<number, number[]> {
  const { vertices: v, triangulos: t } = m, a = (eixo + 1) % 3, b = (eixo + 2) % 3, out = new Map<number, number[]>();
  for (let i = 0; i < t.length; i += 3) {
    const P = 3 * t[i], Q = 3 * t[i + 1], R = 3 * t[i + 2];
    const pa = v[P + a], pb = v[P + b], qa = v[Q + a] - pa, qb = v[Q + b] - pb, ra = v[R + a] - pa, rb = v[R + b] - pb, det = qa * rb - ra * qb;
    if (Math.abs(det) < 1e-14) continue;
    const i0 = Math.ceil((pa + Math.min(0, qa, ra) - origem[a]) / passo), i1 = Math.floor((pa + Math.max(0, qa, ra) - origem[a]) / passo);
    const j0 = Math.ceil((pb + Math.min(0, qb, rb) - origem[b]) / passo), j1 = Math.floor((pb + Math.max(0, qb, rb) - origem[b]) / passo);
    for (let x = i0; x <= i1; x++) for (let y = j0; y <= j1; y++) {
      const da = origem[a] + x * passo - pa, db = origem[b] + y * passo - pb;
      const r = (da * rb - ra * db) / det, s = (qa * db - da * qb) / det;
      if (r < 0 || s < 0 || r + s > 1) continue;
      const k = x * colunas + y, l = out.get(k), z = v[P + eixo] + r * (v[Q + eixo] - v[P + eixo]) + s * (v[R + eixo] - v[P + eixo]);
      if (l) l.push(z);
      else out.set(k, [z]);
    }
  }
  for (const l of out.values()) l.sort((x, y) => x - y);
  return out;
}

/**
 * Compara a união com as partes por retas paralelas a `eixo`, sem booleana. A mesma reta passa pelas duas: o erro da
 * amostra não entra na diferença, só o da malha. Diz também a que parte pertence o que falta.
 */
export function compararPorRetas(partes: MalhaDeTriangulos[], uniao: MalhaDeTriangulos, eixo: 0 | 1 | 2, linhas = 300): Conferencia {
  const { min, max } = limites([...partes, uniao]), passo = Math.max(...max.map((x, k) => x - min[k])) / linhas;
  // fora do passo redondo: a reta não cai em cima de aresta nem do plano de simetria
  const origem = min.map((x, k) => x - passo * [0.5137, 0.4719, 0.5371][k]) as Vec3, colunas = linhas + 5;
  const cp = partes.map((m) => cruzamentos(m, eixo, origem, passo, colunas)), cu = cruzamentos(uniao, eixo, origem, passo, colunas);
  const r: Conferencia = { volumePartes: 0, volumeUniao: 0, volumes: partes.map(() => 0), falta: partes.map(() => 0), sobra: 0 };
  const vazia: number[] = [], h = passo * passo;
  for (const k of new Set([...cp.flatMap((m) => [...m.keys()]), ...cu.keys()])) {
    const u = cu.get(k) ?? vazia, ps = cp.map((m) => m.get(k) ?? vazia);
    if (u.length % 2 || ps.some((l) => l.length % 2)) continue; // passou raspando numa aresta
    const cortes = [...new Set([...u, ...ps.flat()])].sort((x, y) => x - y);
    const dentro = (l: number[], z: number) => l.filter((x) => x < z).length % 2 === 1;
    for (let i = 0; i + 1 < cortes.length; i++) {
      const v = (cortes[i + 1] - cortes[i]) * h, z = (cortes[i] + cortes[i + 1]) / 2, naUniao = dentro(u, z);
      const donas = ps.flatMap((l, p) => (dentro(l, z) ? [p] : []));
      if (naUniao) r.volumeUniao += v;
      if (donas.length) r.volumePartes += v;
      else if (naUniao) r.sobra += v;
      for (const p of donas) {
        r.volumes[p] += v;
        if (!naUniao) r.falta[p] += v;
      }
    }
  }
  return r;
}

// ---------- STL ----------

/** Tolerância do STL da aeronave (mm): a maior medida ÷ 20 000, nunca abaixo da do app (0,01 mm). */
export const toleranciaStl = (maior: number) => Math.max(0.01, maior / 20000);

export interface GrupoStl { nome: string; vertices: ArrayLike<number>; triangulos: ArrayLike<number> }

/** Triângulos já na precisão do STL, sem os que perderam a área nela (dois vértices no mesmo ponto). */
function* triangulos(g: GrupoStl): Generator<Float32Array> {
  const { vertices: v, triangulos: t } = g, q = new Float32Array(12);
  const igual = (a: number, b: number) => q[a] === q[b] && q[a + 1] === q[b + 1] && q[a + 2] === q[b + 2];
  for (let i = 0; i < t.length; i += 3) {
    for (let k = 0; k < 9; k++) q[3 + k] = v[3 * t[i + Math.floor(k / 3)] + (k % 3)];
    if (igual(3, 6) || igual(6, 9) || igual(3, 9)) continue;
    const [ax, ay, az] = [q[6] - q[3], q[7] - q[4], q[8] - q[5]], [bx, by, bz] = [q[9] - q[3], q[10] - q[4], q[11] - q[5]];
    const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], m = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) q[k] = n[k] / m;
    yield q;
  }
}

/** STL binário: um sólido só, sem nomes. */
export function stlBinario(grupos: GrupoStl[]): ArrayBuffer {
  const total = grupos.reduce((s, g) => s + g.triangulos.length / 3, 0), b = new ArrayBuffer(84 + 50 * total), d = new DataView(b);
  let o = 84;
  for (const g of grupos) for (const q of triangulos(g)) {
    for (let k = 0; k < 12; k++) d.setFloat32(o + 4 * k, q[k], true);
    o += 50;
  }
  d.setUint32(80, (o - 84) / 50, true);
  return b.slice(0, o);
}

/** Nome de região aceito por qualquer programa: letras sem acento, números e _. */
export function nomeDeRegiao(nome: string): string {
  const s = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return /^[A-Za-z]/.test(s) ? s : `parte_${s}`;
}

/** STL em texto com uma região por grupo (`solid <nome>`); as regiões juntas fecham o volume. */
export function stlPorRegiao(grupos: GrupoStl[]): string[] {
  const usados = new Set<string>(), pedacos: string[] = [];
  for (const g of grupos) {
    const base = nomeDeRegiao(g.nome);
    let nome = base;
    for (let i = 2; usados.has(nome); i++) nome = `${base}_${i}`;
    usados.add(nome);
    const l = [`solid ${nome}`];
    for (const q of triangulos(g)) {
      l.push(`facet normal ${q[0]} ${q[1]} ${q[2]}`, "outer loop");
      for (let k = 3; k < 12; k += 3) l.push(`vertex ${q[k]} ${q[k + 1]} ${q[k + 2]}`);
      l.push("endloop", "endfacet");
    }
    l.push(`endsolid ${nome}`, "");
    pedacos.push(l.join("\n"));
  }
  return pedacos;
}
