// Booleano com faces curvas (src/kernel/booleanas.ts): união, corte e comum de esfera, toro, cilindro e cone em posições em que
// o kernel errava calado (docs/global/afericao/frente-5.md §8). Referências, nenhuma vinda do kernel: esfera × esfera pela
// fórmula da lente; esfera × caixa pela da calota; os outros pares por integral dupla das cordas em Z, com a equação de cada sólido.
// Tolerâncias: fórmula 0,001 % do maior corpo; integral 0,1 % do comum + 0,01 % do maior corpo; pelos recursos da Peça 0,1 %,
// porque ali o volume é o que o app mostra (`volume` da reconstrução), que em esfera recortada erra até 0,03 % na medida.
//   tsx scripts/teste-booleanas.ts
import opencascade from "replicad-opencascadejs";
import { createRequire } from "node:module";
import { draw, drawCircle, getOC, makeBox, makeCylinder, makeSphere, setOC, type Shape3D } from "replicad";
import { arco, linha, ponto } from "../src/esboco/operacoes";
import { comumSolidos, cortarSolido, unirSolidos } from "../src/kernel/booleanas";
import { regenerar } from "../src/kernel/regenerar";
import { novaFeature, novoEsboco, type Feature, type Referencia, type Vec3 } from "../src/model";

/* eslint-disable @typescript-eslint/no-explicit-any */
const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const oc = getOC() as any;

let falhas = 0, total = 0;
const verdade = (nome: string, ok: boolean, obs = "") => {
  total++;
  if (!ok) falhas++;
  console.log(`${ok ? "✓" : "✗"} ${nome}${ok || !obs ? "" : ` — ${obs}`}`);
};
/** volume com erro controlado do próprio kernel (o comum erra até 0,03 % em esfera recortada) */
const volume = (s: Shape3D) => {
  const g = new oc.GProp_GProps();
  oc.BRepGProp.VolumeProperties(s.wrapped, g, 1e-6, false, false);
  const v = g.Mass() as number;
  g.delete();
  return v;
};
const valido = (s: Shape3D) => {
  const a = new oc.BRepCheck_Analyzer(s.wrapped, true, false, false), v = a.IsValid(s.wrapped) as boolean;
  a.delete();
  return v;
};

// ---------- sólidos: forma, corda em Z no ponto (x; y) e volume ----------
type Corda = [number, number] | null;
interface Solido { forma: () => Shape3D; corda: (x: number, y: number) => Corda; raio: number; vol: number }
const PI = Math.PI, em = (h2: number): Corda => (h2 > 0 ? [-Math.sqrt(h2), Math.sqrt(h2)] : null);
const esfera = (r: number): Solido => ({ forma: () => makeSphere(r) as unknown as Shape3D, corda: (x, y) => em(r * r - x * x - y * y), raio: r, vol: (4 / 3) * PI * r ** 3 });
const cilindro = (r: number, l: number, eixo: "x" | "y" | "z"): Solido => ({
  forma: () => makeCylinder(r, l, eixo === "x" ? [-l / 2, 0, 0] : eixo === "y" ? [0, -l / 2, 0] : [0, 0, -l / 2], eixo === "x" ? [1, 0, 0] : eixo === "y" ? [0, 1, 0] : [0, 0, 1]) as unknown as Shape3D,
  corda: (x, y) => (eixo === "z" ? (x * x + y * y < r * r ? [-l / 2, l / 2] : null) : Math.abs(eixo === "x" ? x : y) < l / 2 ? em(r * r - (eixo === "x" ? y : x) ** 2) : null),
  raio: Math.max(r, l / 2), vol: PI * r * r * l,
});
const toro: Solido = { forma: () => (drawCircle(10).translate(30, 0).sketchOnPlane("XZ") as any).revolve() as Shape3D, corda: (x, y) => em(100 - (Math.hypot(x, y) - 30) ** 2), raio: 40, vol: 2 * PI * PI * 30 * 100 };
const cone: Solido = { // tronco Ø40 → Ø10 em 40
  forma: () => (draw([0, 0]).lineTo([20, 0]).lineTo([5, 40]).lineTo([0, 40]).close().sketchOnPlane("XZ") as any).revolve() as Shape3D,
  corda: (x, y) => { const h = Math.hypot(x, y); return h < 20 ? [0, h < 5 ? 40 : ((20 - h) * 40) / 15] : null; },
  raio: 20, vol: ((PI * 40) / 3) * (400 + 100 + 25),
};

function comumPorIntegral(a: Solido, b: Solido, q: Vec3, N = 900): number {
  const x0 = Math.max(-a.raio, q[0] - b.raio), x1 = Math.min(a.raio, q[0] + b.raio), y0 = Math.max(-a.raio, q[1] - b.raio), y1 = Math.min(a.raio, q[1] + b.raio);
  if (x0 >= x1 || y0 >= y1) return 0;
  const hx = (x1 - x0) / N, hy = (y1 - y0) / N;
  let s = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = x0 + (i + 0.5) * hx, y = y0 + (j + 0.5) * hy, p = a.corda(x, y), r = p && b.corda(x - q[0], y - q[1]);
    if (p && r) s += Math.max(0, Math.min(p[1], r[1] + q[2]) - Math.max(p[0], r[0] + q[2]));
  }
  return s * hx * hy;
}
const lente = (R: number, r: number, d: number) => (d >= R + r ? 0 : d <= Math.abs(R - r) ? (4 / 3) * PI * Math.min(R, r) ** 3
  : (PI * (R + r - d) ** 2 * (d * d + 2 * d * (R + r) - 3 * (R - r) ** 2)) / (12 * d));

const OPS = { comum: comumSolidos, corte: cortarSolido, união: unirSolidos };
/** As três operações, seguidas, com as MESMAS entradas: a anterior não pode estragar a seguinte. Devolve o que saiu errado. */
function tres(a: Solido, b: Solido, q: Vec3, ref: number, tol: number): string[] {
  const A = a.forma(), B = b.forma().translate(q) as unknown as Shape3D, erros: string[] = [];
  const certo = { comum: ref, corte: a.vol - ref, união: a.vol + b.vol - ref };
  for (const op of Object.keys(OPS) as (keyof typeof OPS)[]) {
    try {
      const r = OPS[op](A, B), v = volume(r);
      if (Math.abs(v - certo[op]) > tol) erros.push(`${op} ${v.toFixed(2)}, certo ${certo[op].toFixed(2)}`);
      else if (!valido(r)) erros.push(`${op} inválido`);
      r.delete();
    } catch (e) {
      erros.push(`${op}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (Math.abs(volume(A) - a.vol) > 1e-5 * a.vol || Math.abs(volume(B) - b.vol) > 1e-5 * b.vol) erros.push("entrada estragada");
  A.delete();
  B.delete();
  return erros.map((e) => `(${q.join("; ")}) ${e}`);
}
const resumo = (e: string[]) => `${e.length} erro(s): ${e.slice(0, 4).join(" | ")}`;

console.log("Esfera × esfera, pela fórmula da lente");
{
  const E20 = esfera(20), E15 = esfera(15), tol = 1e-5 * E20.vol, erros: string[] = [];
  let n = 0;
  for (let x = -30; x <= 30; x += 10) for (let y = -30; y <= 30; y += 15) for (let z = 0; z <= 30; z += 15) {
    const d = Math.hypot(x, y, z);
    if (d >= 35 || d <= 5) continue; // só as que se cortam
    n++;
    erros.push(...tres(E20, E15, [x, y, z], lente(20, 15, d), tol));
  }
  verdade(`R20 × R15 em ${n} posições da grade, 3 operações cada`, !erros.length, resumo(erros));
  for (const [nome, r, q] of [["R20 × R20 a 10 mm (aferição 1.8)", 20, [10, 0, 0]], ["R20 × R20 em (−10; 0; 0) (1.18)", 20, [-10, 0, 0]], ["R20 × R15 em (20; −15; 0) (1.17)", 15, [20, -15, 0]]] as [string, number, Vec3][]) {
    const e = tres(E20, esfera(r), q, lente(20, r, Math.hypot(...q)), tol);
    verdade(nome, !e.length, resumo(e));
  }
}

console.log("\nEsfera × caixa, pela fórmula da calota");
{
  // esfera R20 cortada a 15 mm do centro: h = 5, V = π·h²·(3R − h)/3 = 1439,897 mm³
  const R = 20, h = 5, calota = (PI * h * h * (3 * R - h)) / 3, tol = 1e-5 * esfera(R).vol;
  verdade("calota pela fórmula: 1439,897 mm³", Math.abs(calota - 1439.897) < 1e-3, String(calota));
  // as seis direções: os polos e a emenda da esfera ficam em lugares diferentes em relação ao corte
  for (const [nome, eixo, lado] of [["x ≥ 15", 0, 1], ["x ≤ −15", 0, -1], ["y ≥ 15", 1, 1], ["y ≤ −15", 1, -1], ["z ≥ 15", 2, 1], ["z ≤ −15", 2, -1]] as [string, number, number][]) {
    const p = [-30, -30, -30], q = [30, 30, 30];
    if (lado > 0) p[eixo] = 15;
    else q[eixo] = -15;
    const caixa: Solido = { forma: () => makeBox(p as Vec3, q as Vec3) as unknown as Shape3D, corda: () => null, raio: 30, vol: 60 * 60 * 15 };
    const e = tres(esfera(R), caixa, [0, 0, 0], calota, tol);
    verdade(`esfera R20 e caixa ${nome}, 3 operações`, !e.length, resumo(e));
  }
}

console.log("\nOutras faces curvas, pela integral");
const PARES: [string, Solido, Solido, Vec3[]][] = [
  ["esfera R20 × cilindro R20", esfera(20), cilindro(20, 60, "x"), [[15, -20, 20], [5, 10, 0], [-20, 15, 10]]],
  ["toro × esfera R15", toro, esfera(15), [[25, 25, 15], [5, 25, 5], [-15, -25, 5], [-20, 0, 15]]],
  ["toro × cilindro R5", toro, cilindro(5, 60, "x"), [[-25, -30, 5], [-20, -30, 5], [0, 10, 0]]],
  ["cilindros R20 × R10 a 90°", cilindro(20, 60, "x"), cilindro(10, 80, "y"), [[10, -5, 10], [20, 5, 0], [30, 20, 10], [20, 10, 0], [10, 20, 10]]],
  ["cilindros R20 em pé × R10 deitado", cilindro(20, 60, "z"), cilindro(10, 80, "y"), [[20, -30, 0], [10, -35, 15], [-10, -20, 30]]],
  ["cilindro R20 × cone, eixos paralelos deslocados", cilindro(20, 60, "z"), cone, [[0, -7.5, 10], [10, 0, -20]]],
  ["cone × cilindro R20", cone, cilindro(20, 60, "x"), [[0, 10, 10], [10, -15, 25]]],
  ["cone × esfera R15", cone, esfera(15), [[10, 5, 20], [0, 15, 5]]],
];
for (const [nome, a, b, qs] of PARES) {
  const e = qs.flatMap((q) => {
    const ref = comumPorIntegral(a, b, q);
    return tres(a, b, q, ref, 1e-3 * ref + 1e-4 * Math.max(a.vol, b.vol));
  });
  verdade(`${nome}, ${qs.length} posições`, !e.length, resumo(e));
}

console.log("\nSuperfícies repetidas: a face não pode perder a borda (o volume fica certo, mas ela some da tela e do STL)");
{
  const tri = (s: Shape3D) => s.mesh({ tolerance: 0.3, angularTolerance: 0.5 }).triangles.length / 3;
  const T = toro.forma, giro = (s: Shape3D) => (s as any).rotate(37, [0, 0, 0], [0, 0, 1]) as Shape3D;
  for (const [nome, r, v] of [["comum do toro com ele mesmo girado 37°", comumSolidos(T(), giro(T())), toro.vol], ["união do toro com ele mesmo", unirSolidos(T(), T()), toro.vol],
    ["cilindro com um toro vazio dentro", cortarSolido(makeCylinder(50, 30, [0, 0, -15], [0, 0, 1]) as unknown as Shape3D, T()), PI * 2500 * 30 - toro.vol]] as [string, Shape3D, number][]) {
    verdade(nome, valido(r) && Math.abs(volume(r) - v) < 1e-5 * v && tri(r) > 1000, `volume ${volume(r)} certo ${v}, ${tri(r)} triângulos`);
  }
  const vazio = cortarSolido(T(), T());
  verdade("toro menos ele mesmo: vazio", Math.abs(volume(vazio)) < 1e-6, String(volume(vazio)));
}

console.log("\nRebaixo de esfera num bloco e corte seguinte");
{
  // esfera R15 com o centro na face lateral −X: sai meia esfera; o furo Ø10 em Z não encosta nela
  const bloco = makeBox([-30, -30, -30], [30, 30, 30]) as unknown as Shape3D, V = 60 ** 3 - (2 / 3) * PI * 15 ** 3;
  const e = (makeSphere(15) as any).translate([-30, 0, 0]) as Shape3D, r = cortarSolido(bloco, e);
  verdade("bloco − esfera na lateral", valido(r) && Math.abs(volume(r) - V) < 1e-5 * V, `${volume(r)} certo ${V}`);
  const f = cortarSolido(r, makeCylinder(5, 80, [10, 0, -40], [0, 0, 1]) as unknown as Shape3D), Vf = V - PI * 25 * 60;
  verdade("  e o furo depois dele", valido(f) && Math.abs(volume(f) - Vf) < 1e-5 * Vf, `${volume(f)} certo ${Vf}`);
}

console.log("\nPelos recursos da Peça");
{
  let k = 0;
  /** esfera por Revolução de meio círculo em torno da própria linha */
  const bola = (r: number, x: number, y: number, z: number, mod: object = {}): Feature[] => {
    const s = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: z }), c = ponto(s, { x, y }), p = ponto(s, { x: x + r, y }), q = ponto(s, { x: x - r, y });
    s.id = `e${++k}`;
    arco(s, c, p, q);
    const l = linha(s, q, p);
    return [s, { ...novaFeature("revolucao", 1), id: `r${k}`, esboco: s.id, eixo: { tipo: "linhaEsboco", esboco: s.id, geo: l.id }, angulo: 360, ...mod } as Feature];
  };
  const vE = (r: number) => (4 / 3) * PI * r ** 3, L = lente(20, 15, Math.hypot(12, 6));
  const conferir = (nome: string, fs: Feature[], ref: number) => {
    const r = regenerar(structuredClone(fs));
    const v = r.volume ?? NaN; // medida do app: 0,03 % em esfera recortada
    verdade(`${nome}: ${ref.toFixed(2)} mm³`, !r.erros.length && Math.abs(v - ref) <= 1e-3 * vE(20), `${v.toFixed(2)}; erros ${JSON.stringify(r.erros)}`);
  };
  // as quatro primeiras saíam erradas em silêncio (a esfera inteira no lugar do corte)
  for (const [x, y, z] of [[0, -15, 0], [0, -10, 15], [10, -15, 15]]) conferir(`corte por revolução em (${x}; ${y}; ${z})`, [...bola(20, 0, 0, 0), ...bola(15, x, y, z, { operacao: "cortar" })], vE(20) - lente(20, 15, Math.hypot(x, y, z)));
  conferir("revolução que mescla em (0; 5; 6)", [...bola(20, 0, 0, 0), ...bola(15, 0, 5, 6)], vE(20) + vE(15) - lente(20, 15, Math.hypot(5, 6)));
  conferir("revolução que mescla", [...bola(20, 0, 0, 0), ...bola(15, 12, 0, 6)], vE(20) + vE(15) - L);
  conferir("corte por revolução", [...bola(20, 0, 0, 0), ...bola(15, 12, 0, 6, { operacao: "cortar" })], vE(20) - L);
  const dois = [...bola(20, 0, 0, 0), ...bola(15, 12, 0, 6, { mesclar: false })];
  const corpos: Referencia[] = regenerar(structuredClone(dois)).corpos!.map((c) => ({ tipo: "corpo", centro: c.centro, volume: c.volume }));
  verdade("dois corpos separados", corpos.length === 2, String(corpos.length));
  conferir("Combinar: comum", [...dois, { ...novaFeature("combinar", 1), id: "comb", operacao: "comum", corpos } as Feature], L);
}

console.log(falhas ? `\n${falhas} falha(s) em ${total}` : `\nTudo certo (${total}).`);
process.exit(falhas ? 1 : 0);
