// Seção interna de um perfil: conjunto dos pontos a pelo menos t do contorno (erosão por um disco), em conta pura.
// Não usa deslocar curva: o deslocado do nariz se cruza quando o raio do ataque é menor que t, e a erosão não.
export type P2 = [number, number];

const densa = (l: P2[], passo: number): P2[] => l.flatMap((p, i) => {
  if (!i) return [p];
  const a = l[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / passo));
  return Array.from({ length: n }, (_, k): P2 => [a[0] + ((p[0] - a[0]) * (k + 1)) / n, a[1] + ((p[1] - a[1]) * (k + 1)) / n]);
});

export function secaoLivre(ext: P2[], int: P2[], t: number, vaoFuga: number, n: number): { ext: P2[]; int: P2[] } {
  const e = densa(ext, 0.05), i = densa(int, 0.05);
  const fim = Math.min(e[e.length - 1][0], i[i.length - 1][0]);
  // teto: o mais baixo dos discos do extradorso; piso: o mais alto dos discos do intradorso
  const teto = (x: number) => { let m = Infinity; for (const [a, b] of e) { const d = x - a; if (d * d < t * t) m = Math.min(m, b - Math.sqrt(t * t - d * d)); } return m; };
  const piso = (x: number) => { let m = -Infinity; for (const [a, b] of i) { const d = x - a; if (d * d < t * t) m = Math.max(m, b + Math.sqrt(t * t - d * d)); } return m; };
  const vao = (x: number) => teto(x) - piso(x);
  const x0 = Math.min(...e.map((p) => p[0]), ...i.map((p) => p[0]));
  const N = 400, xs = Array.from({ length: N + 1 }, (_, k) => x0 + ((fim - x0) * k) / N);
  let pico = 0;
  xs.forEach((x, k) => { if (vao(x) > vao(xs[pico])) pico = k; });
  if (!(vao(xs[pico]) > vaoFuga * 2)) throw new Error(`a seção tem ${(vao(xs[pico]) + 2 * t).toFixed(2)} mm no ponto mais alto: não cabe oco com parede de ${t} mm`);
  const raiz = (a: number, b: number, alvo: number) => { for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (vao(m) > alvo) b = m; else a = m; } return b; };
  const xa = raiz(x0, xs[pico], 0), xb = raiz(fim, xs[pico], vaoFuga);
  const f = Array.from({ length: n }, (_, k) => (1 - Math.cos((Math.PI * k) / (n - 1))) / 2);
  const ex = f.map((u): P2 => { const x = xa + (xb - xa) * u; return [x, teto(x)]; }), it = f.map((u): P2 => { const x = xa + (xb - xa) * u; return [x, piso(x)]; });
  const y = (ex[0][1] + it[0][1]) / 2;
  ex[0] = [xa, y]; it[0] = [xa, y];
  return { ext: ex, int: it };
}
