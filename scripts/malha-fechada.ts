// Malha de um sólido para os testes em Node: volume pelos triângulos e arestas soltas.
import type { Shape3D } from "replicad";

const malhas = new WeakMap<Shape3D, { volume: number; soltas: number }>();
/** Volume e arestas soltas (sem o par no sentido contrário) da malha de triângulos a 0,03 mm. */
export function daMalha(s: Shape3D) {
  const pronta = malhas.get(s);
  if (pronta) return pronta;
  const m = s.mesh({ tolerance: 0.03, angularTolerance: 0.5 }), P = m.vertices, T = m.triangles;
  const ids = new Map<string, number>(), id = (i: number) => {
    const k = [0, 1, 2].map((e) => Math.round(P[3 * i + e] * 1e4)).join();
    return ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1);
  };
  const arestas = new Map<string, number>();
  let v = 0;
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map((k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]]);
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    const t = [id(T[i]), id(T[i + 1]), id(T[i + 2])];
    if (new Set(t).size < 3) continue;
    t.forEach((x, k) => {
      const y = t[(k + 1) % 3], k2 = x < y ? `${x},${y}` : `${y},${x}`;
      arestas.set(k2, (arestas.get(k2) ?? 0) + (x < y ? 1 : -1));
    });
  }
  const r = { volume: v, soltas: [...arestas.values()].filter((n) => n !== 0).length };
  malhas.set(s, r);
  return r;
}
