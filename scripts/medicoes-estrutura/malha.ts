// Caminho por malha: Manifold (manifold-3d, já usado na joia). As faces saem do kernel uma vez, trianguladas.
import Module from "manifold-3d";
import type { Shape3D } from "replicad";
import { agora, malhar } from "./comum";
export const wasm = await Module();
wasm.setup();
export const { Manifold, Mesh, CrossSection } = wasm;
export type M = InstanceType<typeof Manifold>;
export const memoriaMalha = () => Math.round(((wasm as any).HEAPU8?.length ?? 0) / 1048576);

/** Malha do kernel soldada e entregue ao Manifold. */
export function deSolido(s: Shape3D, tol = 0.02, ang = 0.3): M {
  const m = malhar(s, tol, ang), id = new Map<string, number>(), v: number[] = [], t: number[] = [];
  const rep = Array.from({ length: m.vertices.length / 3 }, (_, i) => {
    const q = m.vertices.slice(3 * i, 3 * i + 3), k = q.map((x) => Math.round(x * 1e5)).join();
    let j = id.get(k);
    if (j === undefined) { id.set(k, (j = v.length / 3)); v.push(...q); }
    return j;
  });
  for (let i = 0; i < m.triangulos.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => rep[m.triangulos[i + k]]); if (a !== b && b !== c && a !== c) t.push(a, b, c); }
  return new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(v), triVerts: new Uint32Array(t) }));
}

export type V3 = [number, number, number];
/** Pele por anéis (mesma quantidade de pontos em cada um), fechada nas duas pontas: não passa pelo kernel. */
export function deAneis(aneis: V3[][]): M {
  const n = aneis[0].length, v: number[] = [], t: number[] = [];
  aneis.forEach((a) => a.forEach((q) => v.push(...q)));
  for (let i = 0; i + 1 < aneis.length; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n;
    t.push(a, b, d, a, d, c);
  }
  const contorno = (k: number) => aneis[k];
  // tampas planas por orelhas, no plano que melhor mostra o anel
  for (const k of [0, aneis.length - 1]) {
    const an = contorno(k), ex = [0, 1, 2].map((e) => Math.max(...an.map((q) => q[e])) - Math.min(...an.map((q) => q[e])));
    const fora = ex.indexOf(Math.min(...ex)), [e, f] = [0, 1, 2].filter((x) => x !== fora);
    const area = an.reduce((s, q, i) => { const r = an[(i + 1) % n]; return s + q[e] * r[f] - r[e] * q[f]; }, 0);
    const idx = an.map((_, i) => i), pol = (area > 0 ? idx : [...idx].reverse());
    const tri = wasm.triangulate([pol.map((i) => [an[i][e], an[i][f]] as [number, number])], 1e-9) as number[][];
    // anel e tampa usam a aresta em sentidos opostos
    for (const [a, b, c] of tri) {
      const q = [pol[a], pol[b], pol[c]].map((x) => x + k * n), dirAnel = area > 0;
      const comAnel = k === 0 ? !dirAnel : dirAnel; // k = 0: a pele usa a→b
      t.push(...(comAnel ? q : [q[0], q[2], q[1]]));
    }
  }
  let m = new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(v), triVerts: new Uint32Array(t) }));
  if (m.volume() < 0) { const u = t.slice(); for (let i = 0; i < u.length; i += 3) [u[i + 1], u[i + 2]] = [u[i + 2], u[i + 1]]; m = new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(v), triVerts: new Uint32Array(u) })); }
  return m;
}
export function placaM(cx: number, cz: number, compr: number, esp: number, graus: number, alt = 300, cy = 0): M {
  return Manifold.cube([compr, alt, esp], true).rotate([0, graus, 0]).translate([cx, cy, cz]);
}
export const tuboM = (r: number, c: V3, z0: number, z1: number) => Manifold.cylinder(z1 - z0, r, r, 48).translate([c[0], c[1], z0]);
/** Força a conta (o Manifold é preguiçoso) e mostra o resultado. */
export function mostrar(nome: string, m: M, t0: number, extra = "") {
  const n = m.numTri(), st = m.status(), ms = agora() - t0;
  console.log(`${nome.padEnd(40)} ${(ms / 1000).toFixed(3)} s | ${st} | ${m.decompose().length} peça(s) | ${(m.volume() / 1000).toFixed(2)} cm³ | ${n} tri${extra ? ` | ${extra}` : ""}`);
  return ms;
}
