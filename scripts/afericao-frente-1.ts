// Aferição da frente 1 (perfis: geometria e polares) contra referências independentes do código do app: fórmulas NACA,
// perfil fino, painéis de vórtice, placa plana, atmosfera padrão (escritas aqui) e XFOIL 6.99 (scripts/referencia-xfoil.json).
// Casos, tolerâncias (fixadas antes de comparar) e resultados: docs/global/afericao/frente-1.md.
// `--xfoil` refaz a referência (precisa do programa: apt-get install xfoil); `--tabela` imprime em Markdown.
// Sem os pesos (`pnpm pesos`) a parte das polares é pulada com aviso.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { P2 } from "../src/aerofolios/curva";
import { contorno as contornoApp, linhaMedia } from "../src/aerofolios/desenho";
import { noAlfaDaCorda } from "../src/aerofolios/graficosPolar";
import { lerPesos } from "../src/aerofolios/neuralfoil";
import { perfilDeTexto, perfilNaca, type PerfilAero } from "../src/aerofolios/perfil";
import { ORIGEM_PESOS } from "../src/aerofolios/pesosPolares";
import { ALFAS_PADRAO, ALFAS_VARREDURA, calcularPolar } from "../src/aerofolios/polar";
import { lerPolarTexto } from "../src/aerofolios/polarTexto";
import { numerosDeVoo } from "../src/aerofolios/voo";
import { propriedadesAr } from "../src/comum/ar";

/** Casos que reprovaram na aferição (listados no documento): não derrubam o teste, mas avisam se passarem a passar. */
const REPROVADOS = new Set<string>([
  "G 6409 raio do ataque [% c]",
  "P painéis × Joukowski (e 0.1, f 0.1, α 0°) Cl",
  "P painéis × Joukowski (e 0.1, f 0.1, α 5°) Cl",
  "P 0012 α 2° Cl",
  "P 0012 α 4° Cl",
  "P 0012 α 6° Cl",
  "P 0012 α 6° Cm",
  "P 2412 α 2° Cl",
  "P 2412 α 4° Cl",
  "P 2412 α 4° Cm",
  "P 2412 α 6° Cm",
  "P 4415 α 0° Cl",
  "P 4415 α 0° Cm",
  "P 4415 α 2° Cl",
  "P 4415 α 2° Cm",
  "P 4415 α 4° Cl",
  "P 4415 α 4° Cm",
  "P 4415 α 6° Cl",
  "P 4415 α 6° Cm",
  "P 6409 α 2° Cm",
  "P 6409 α 4° Cm",
  "P 6409 α 6° Cm",
  "X 0012 Re 50000 α de Cl = 0 [°]",
  "X 0012 Re 50000 dCl/dα [1/°]",
  "X 0012 Re 200000 dCl/dα [1/°]",
  "X 2412 Re 200000 dCl/dα [1/°]",
  "X 4415 Re 50000 Cl máximo",
  "X 4415 Re 50000 α de estol [°]",
  "X 4415 Re 50000 dCl/dα [1/°]",
  "X 4415 Re 200000 dCl/dα [1/°]",
  "X 6409 Re 50000 dCl/dα [1/°]",
  "X 6409 Re 200000 dCl/dα [1/°]",
  "X 23012 Re 50000 α de Cl = 0 [°]",
  "X 23012 Re 200000 dCl/dα [1/°]",
  "X 0012 fuga fechada Re 3000000 dCl/dα [1/°]",
  "X 2412 fuga fechada Re 200000 dCl/dα [1/°]",
  "X 2412 fuga fechada Re 3000000 dCl/dα [1/°]",
  "X 4415 fuga fechada Re 1000000 dCl/dα [1/°]",
]);

const { PI, sqrt, sin, cos, abs, max, min, hypot, atan2, log } = Math;
const RAD = PI / 180;

interface Caso { id: string; app: number; ref: number; dif: string; tol: string; ok: boolean; nota?: string }
const casos: Caso[] = [];
const medidas: string[] = [];
const n = (v: number) => (v === 0 ? "0" : abs(v) >= 1000 ? v.toFixed(0) : abs(v) >= 10 ? v.toFixed(2) : abs(v) >= 0.1 ? v.toFixed(4) : abs(v) >= 1e-3 ? v.toFixed(5) : v.toExponential(2));
/** Diferença absoluta. */
function dif(id: string, app: number | null | undefined, ref: number, tol: number, nota?: string) {
  const a = app ?? NaN;
  casos.push({ id, app: a, ref, dif: n(a - ref), tol: `± ${n(tol)}`, ok: abs(a - ref) <= tol, nota });
}
/** Diferença relativa, em %. */
function rel(id: string, app: number | null | undefined, ref: number, tol: number, nota?: string) {
  const a = app ?? NaN, d = 100 * (a / ref - 1);
  casos.push({ id, app: a, ref, dif: `${d.toFixed(2)} %`, tol: `± ${tol} %`, ok: abs(d) <= tol, nota });
}
/** Faixa [a, b]. */
function faixa(id: string, app: number, a: number, b: number, ref: number, nota?: string) {
  casos.push({ id, app, ref, dif: `${(100 * (app / ref - 1)).toFixed(2)} %`, tol: `${n(a)} a ${b === Infinity ? "∞" : n(b)}`, ok: app >= a && app <= b, nota });
}

// ================= referências =================

interface Naca { t: number; yc: (x: number) => number; dyc: (x: number) => number }
function nacaRef(d: string): Naca {
  if (d === "23012") {
    const r = 0.2025, k = 15.957 / 6;
    return {
      t: 0.12,
      yc: (x) => (x <= r ? k * (x * x * x - 3 * r * x * x + r * r * (3 - r) * x) : k * r ** 3 * (1 - x)),
      dyc: (x) => (x <= r ? k * (3 * x * x - 6 * r * x + r * r * (3 - r)) : -k * r ** 3),
    };
  }
  const m = +d[0] / 100, p = +d[1] / 10, t = +d.slice(2) / 100;
  if (!m) return { t, yc: () => 0, dyc: () => 0 };
  return {
    t,
    yc: (x) => (x <= p ? (m / (p * p)) * (2 * p * x - x * x) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x)),
    dyc: (x) => (x <= p ? ((2 * m) / (p * p)) * (p - x) : ((2 * m) / (1 - p) ** 2) * (p - x)),
  };
}
/** Lados teóricos do ataque à fuga, espessura perpendicular à linha média. */
function ladosRef(d: string, pontos: number, fechado = false): { cima: P2[]; baixo: P2[] } {
  const { t, yc, dyc } = nacaRef(d), a4 = fechado ? 0.1036 : 0.1015;
  const lado = (s: number) => Array.from({ length: pontos + 1 }, (_, i): P2 => {
    const x = 0.5 * (1 - cos((PI * i) / pontos));
    const yt = (t / 0.2) * (0.2969 * sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - a4 * x ** 4);
    const h = hypot(1, dyc(x));
    return [x - (s * yt * dyc(x)) / h, yc(x) + (s * yt) / h];
  });
  return { cima: lado(1), baixo: lado(-1) };
}
const correr = (l: { cima: P2[]; baixo: P2[] }): P2[] => [...[...l.cima].reverse(), ...l.baixo.slice(1)];

/** y de um lado em x, vindo da fuga (o trecho do nariz com x < 0 fica de fora). */
function yEm(l: P2[], x: number): number {
  let a = 0, b = l.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (l[m][0] < x) a = m;
    else b = m;
  }
  return l[a][1] + ((l[b][1] - l[a][1]) * (x - l[a][0])) / (l[b][0] - l[a][0]);
}
function geometriaRef(d: string, fechado: boolean) {
  const l = ladosRef(d, 20000, fechado);
  let esp = 0, pe = 0, arq = 0, pa = 0;
  for (let i = 5; i < 9950; i++) {
    const x = i / 10000, c = yEm(l.cima, x), b = yEm(l.baixo, x);
    if (c - b > esp) [esp, pe] = [c - b, x];
    if ((c + b) / 2 > arq + 1e-12) [arq, pa] = [(c + b) / 2, x];
  }
  const p = correr(l);
  let a = 0, mx = 0, my = 0;
  p.forEach(([x0, y0], i) => {
    const [x1, y1] = p[(i + 1) % p.length], q = x0 * y1 - x1 * y0;
    a += q / 2;
    mx += ((x0 + x1) * q) / 6;
    my += ((y0 + y1) * q) / 6;
  });
  const f = p.length - 1, t = nacaRef(d).t;
  return { l, p, espessura: 100 * esp, posEspessura: 100 * pe, arqueamento: 100 * arq, posArqueamento: 100 * pa, raio: 100 * 1.1019 * t * t, fuga: 100 * hypot(p[0][0] - p[f][0], p[0][1] - p[f][1]), area: abs(a), cx: (100 * mx) / a, cy: (100 * my) / a };
}
function distanciaAoContorno(q: P2, p: P2[]): number {
  let m = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay;
    const u = max(0, min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / (dx * dx + dy * dy)));
    m = min(m, hypot(ax + u * dx - q[0], ay + u * dy - q[1]));
  }
  return m;
}

/** Perfil fino: α de Cl = 0 [°] e Cm no ¼ da corda, pelas integrais da linha média. */
function perfilFino(d: string) {
  const { dyc } = nacaRef(d), N = 20000;
  let i0 = 0, a1 = 0, a2 = 0;
  for (let k = 0; k < N; k++) {
    const th = (PI * (k + 0.5)) / N, z = dyc(0.5 * (1 - cos(th)));
    i0 += (z * (cos(th) - 1)) / N;
    a1 += (2 * z * cos(th)) / N;
    a2 += (2 * z * cos(2 * th)) / N;
  }
  return { alfa0: -i0 / RAD, cm: (PI / 4) * (a2 - a1) };
}

function resolver(a: number[][], b: number[]): number[] {
  const N = b.length;
  for (let k = 0; k < N; k++) {
    let p = k;
    for (let i = k + 1; i < N; i++) if (abs(a[i][k]) > abs(a[p][k])) p = i;
    [a[k], a[p]] = [a[p], a[k]];
    [b[k], b[p]] = [b[p], b[k]];
    for (let i = k + 1; i < N; i++) {
      const f = a[i][k] / a[k][k];
      if (!f) continue;
      for (let j = k; j < N; j++) a[i][j] -= f * a[k][j];
      b[i] -= f * b[k];
    }
  }
  for (let k = N - 1; k >= 0; k--) {
    for (let j = k + 1; j < N; j++) b[k] -= a[k][j] * b[j];
    b[k] /= a[k][k];
  }
  return b;
}
/** Painéis de vórtice com intensidade linear (sem atrito); contorno fechado fuga → intradorso → ataque → extradorso → fuga. */
function paineis(c: P2[], alfaGraus: number): { cl: number; cm: number } {
  const al = alfaGraus * RAD, m = c.length - 1;
  const X = c.map((p) => p[0]), Y = c.map((p) => p[1]);
  const S: number[] = [], T: number[] = [], x: number[] = [], y: number[] = [];
  for (let i = 0; i < m; i++) {
    S.push(hypot(X[i + 1] - X[i], Y[i + 1] - Y[i]));
    T.push(atan2(Y[i + 1] - Y[i], X[i + 1] - X[i]));
    x.push((X[i] + X[i + 1]) / 2);
    y.push((Y[i] + Y[i + 1]) / 2);
  }
  const N = Array.from({ length: m + 1 }, () => new Array<number>(m + 1).fill(0)), At = Array.from({ length: m }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i < m; i++)
    for (let j = 0; j < m; j++) {
      let n1 = -1, n2 = 1, t1 = PI / 2, t2 = PI / 2;
      if (i !== j) {
        const dx = x[i] - X[j], dy = y[i] - Y[j], s = S[j];
        const A = -dx * cos(T[j]) - dy * sin(T[j]), B = dx * dx + dy * dy, C = sin(T[i] - T[j]), D = cos(T[i] - T[j]), E = dx * sin(T[j]) - dy * cos(T[j]);
        const F = log(1 + (s * (s + 2 * A)) / B), G = atan2(E * s, B + A * s);
        const P = dx * sin(T[i] - 2 * T[j]) + dy * cos(T[i] - 2 * T[j]), Q = dx * cos(T[i] - 2 * T[j]) - dy * sin(T[i] - 2 * T[j]);
        n2 = D + (0.5 * Q * F) / s - ((A * C + D * E) * G) / s;
        n1 = 0.5 * D * F + C * G - n2;
        t2 = C + (0.5 * P * F) / s + ((A * D - C * E) * G) / s;
        t1 = 0.5 * C * F - D * G - t2;
      }
      N[i][j] += n1;
      N[i][j + 1] += n2;
      At[i][j] += t1;
      At[i][j + 1] += t2;
    }
  N[m][0] = N[m][m] = 1; // Kutta
  const g = resolver(N, [...T.map((t) => sin(t - al)), 0]);
  let fx = 0, fy = 0, cm = 0;
  for (let i = 0; i < m; i++) {
    const v = cos(T[i] - al) + At[i].reduce((s, a, j) => s + a * g[j], 0), cp = 1 - v * v;
    const dfx = cp * S[i] * sin(T[i]), dfy = -cp * S[i] * cos(T[i]); // força da pressão, normal para fora (−sen; cos)
    fx += dfx;
    fy += dfy;
    cm -= (x[i] - 0.25) * dfy - y[i] * dfx;
  }
  return { cl: fy * cos(al) - fx * sin(al), cm };
}
/** Joukowski: círculo por (1; 0) com centro (−e; f). Cl exato e contorno na ordem dos painéis. */
function joukowski(e: number, f: number, alfaGraus: number, m = 200) {
  const R = hypot(1 + e, f), beta = Math.asin(f / R);
  const z = (th: number): P2 => {
    const a = -e + R * cos(th), b = f + R * sin(th), q = a * a + b * b;
    return [a + a / q, b - b / q];
  };
  const c = Array.from({ length: m + 1 }, (_, i) => z(-beta - (2 * PI * i) / m));
  let x0 = 0;
  for (let i = 0; i < 20000; i++) x0 = min(x0, z((2 * PI * i) / 20000)[0]);
  const corda = 2 - x0;
  return { c: c.map(([a, b]): P2 => [(a - x0) / corda, b / corda]), cl: 8 * PI * (R / corda) * sin(alfaGraus * RAD + beta) };
}

/** Atmosfera padrão pelas constantes de base (troposfera). */
function isa(h: number) {
  const g = 9.80665, R = 287.05287, L = 0.0065, T = 288.15 - L * h;
  const p = 101325 * (T / 288.15) ** (g / (R * L)), rho = p / (R * T), mu = (1.458e-6 * T ** 1.5) / (T + 110.4);
  return { T, p, rho, mu, som: sqrt(1.4 * R * T) };
}

// ================= XFOIL =================
const ARQ_XFOIL = new URL("./referencia-xfoil.json", import.meta.url);
type Linha = [alfa: number, cl: number, cd: number, cm: number, xs: number, xi: number];
interface RefXfoil { programa: string; polares: Record<string, Linha[]>; textoPlano: string; textoGirado: string }
const PERFIS = ["0012", "2412", "4415", "6409", "23012"], RES = [5e4, 2e5, 1e6, 3e6];
const FECHADOS: [string, number][] = [["0012", 3e6], ["2412", 2e5], ["2412", 3e6], ["4415", 1e6]];
const girar = (p: P2[], g: number) => p.map(([x, y]): P2 => [x * cos(g * RAD) - y * sin(g * RAD), x * sin(g * RAD) + y * cos(g * RAD)]);
const datDe = (nome: string, p: P2[]) => [nome, ...p.map(([x, y]) => `${x.toFixed(7)} ${y.toFixed(7)}`)].join("\n") + "\n";

/** O pacote do Ubuntu aborta em qualquer exceção de ponto flutuante (opção de compilação); o calço só desliga essa armadilha. */
let calco = "";
function calcoXfoil(): string {
  if (!calco) {
    const dir = mkdtempSync(join(tmpdir(), "calco-"));
    writeFileSync(join(dir, "c.c"), "void _gfortran_set_fpe(int x) { (void)x; }\n");
    execFileSync("gcc", ["-shared", "-fPIC", "-o", join(dir, "c.so"), join(dir, "c.c")]);
    calco = join(dir, "c.so");
  }
  return calco;
}
/** Subida e descida de α em processos separados; um que trave depois do estol é encerrado e fica com o que já gravou. */
async function rodarXfoil(rot: string, p: P2[], re: number, op: { ncrit?: number; mach?: number; paineis?: number; desvio?: number; completar?: boolean } = {}): Promise<string> {
  const d = op.desvio ?? 0;
  const textos = await Promise.all([`ASEQ ${d} ${20 + d} 0.5`, `ASEQ ${d - 0.5} ${d - 10} -0.5`].map((seq) => comVaga(() => new Promise<string>((pronto) => {
    const dir = mkdtempSync(join(tmpdir(), "xfoil-"));
    writeFileSync(join(dir, "p.dat"), datDe("perfil", p));
    const cmd = ["PLOP", "G F", "", "LOAD p.dat", ...(op.paineis ? ["PPAR", `N ${op.paineis}`, "", ""] : ["PANE"]), "OPER", `VISC ${re}`, `MACH ${op.mach ?? 0}`,
      "VPAR", `N ${op.ncrit ?? 9}`, "", "ITER 200", "PACC", "polar.txt", "", seq, ...(op.completar && seq.endsWith("-0.5") ? ["INIT", "ASEQ -10 -1 0.5"] : []), "PACC", "", "QUIT", ""];
    const f = spawn("xfoil", { cwd: dir, env: { ...process.env, LD_PRELOAD: calcoXfoil() }, stdio: ["pipe", "ignore", "ignore"], timeout: 25_000, killSignal: "SIGKILL" });
    f.on("close", (cod, sinal) => {
      const t = readFileSync(join(dir, "polar.txt"), "utf8");
      if (cod) console.warn(`${rot} (${seq}): encerrou com ${cod}`);
      if (sinal) console.warn(`${rot} (${seq}): parou por ${sinal}; último ângulo ${linhasXfoil(t).at(seq.endsWith("-0.5") ? 0 : -1)?.[0]}°`);
      pronto(t);
    });
    f.stdin.end(cmd.join("\n"));
  }))));
  return textos[0].trimEnd() + "\n" + textos[1].split("\n").slice(textos[1].split("\n").findIndex((l) => l.includes("------")) + 1).join("\n");
}
let livres = 4;
const fila: (() => void)[] = [];
async function comVaga<T>(f: () => Promise<T>): Promise<T> {
  if (livres > 0) livres--;
  else await new Promise<void>((r) => fila.push(r));
  try {
    return await f();
  } finally {
    const prox = fila.shift();
    if (prox) prox();
    else livres++;
  }
}
/** Leitura do arquivo do XFOIL independente da do app (colunas: alpha CL CD CDp CM Top_Xtr Bot_Xtr). */
const linhasXfoil = (t: string): Linha[] =>
  t.split("\n").slice(t.split("\n").findIndex((l) => l.includes("------")) + 1).map((l) => l.trim().split(/\s+/).map(Number)).filter((v) => v.length >= 7 && v.every(Number.isFinite))
    .map((v): Linha => [v[0], v[1], v[2], v[4], v[5], v[6]]).sort((a, b) => a[0] - b[0]);

if (process.argv.includes("--xfoil")) {
  const c = (d: string) => correr(ladosRef(d, 100));
  const polares: RefXfoil["polares"] = {};
  const guardar = async (k: string, d: string, re: number, op: { ncrit?: number; mach?: number; paineis?: number; fechado?: boolean; completar?: boolean } = {}) => {
    const l = linhasXfoil(await rodarXfoil(k, op.fechado ? correr(ladosRef(d, 100, true)) : c(d), re, op));
    polares[k] = l.filter((v, i) => i === 0 || v[0] !== l[i - 1][0]);
  };
  const [textoPlano, textoGirado] = await Promise.all([
    rodarXfoil("plano", c("2412"), 1e6), rodarXfoil("girado", girar(c("2412"), 2), 1e6, { desvio: 2 }),
    ...PERFIS.flatMap((d) => RES.map((re) => guardar(`${d} ${re}`, d, re, { completar: d === "6409" && re === 2e5 }))), // ali a descida parou em −4°
    ...FECHADOS.map(([d, re]) => guardar(`${d} fechado ${re}`, d, re, { fechado: true })),
    guardar("2412 200000 ncrit4", "2412", 2e5, { ncrit: 4 }),
    ...RES.map((re) => guardar(`2412 ${re} n240`, "2412", re, { paineis: 240 })),
    guardar("2412 1000000 mach0.3", "2412", 1e6, { mach: 0.3 }),
  ]) as [string, string];
  for (const [k, l] of Object.entries(polares)) console.log(k, l.length, "ângulos, de", l[0]?.[0], "a", l.at(-1)?.[0]);
  const ref: RefXfoil = { programa: "XFOIL 6.99.dfsg+1-3 (Ubuntu 24.04, universe)", polares, textoPlano, textoGirado };
  writeFileSync(ARQ_XFOIL, JSON.stringify(ref).replace(/("[^"]*":\[\[)/g, "\n$1") + "\n");
  process.exit(0);
}

// ================= G: geometria =================
function conferirGeometria(rot: string, p: PerfilAero, d: string, fechado: boolean, pobre = false) {
  const g = p.grandezas, r = geometriaRef(d, fechado);
  const tol = pobre ? { e: 0.05, p: 1.5, r: 20, f: 0.02, a: 1, x: 0.2, y: 0.05 } : { e: 0.02, p: 0.3, r: 5, f: 0.005, a: 0.3, x: 0.1, y: 0.03 };
  dif(`${rot} espessura máx. [% c]`, g.espessura, r.espessura, tol.e);
  dif(`${rot} posição da espessura [% c]`, g.posEspessura, r.posEspessura, tol.p);
  dif(`${rot} arqueamento máx. [% c]`, g.arqueamento, r.arqueamento, tol.e);
  if (r.arqueamento > 0) dif(`${rot} posição do arqueamento [% c]`, g.posArqueamento, r.posArqueamento, tol.p);
  rel(`${rot} raio do ataque [% c]`, g.raioAtaque, r.raio, tol.r);
  dif(`${rot} bordo de fuga [% c]`, g.bordoFuga, r.fuga, tol.f);
  rel(`${rot} área [c²]`, g.area, r.area, tol.a);
  dif(`${rot} centroide x [% c]`, 100 * g.centroide[0], r.cx, tol.x);
  dif(`${rot} centroide y [% c]`, 100 * g.centroide[1], r.cy, tol.y);
  if (pobre) return;
  dif(`${rot} contorno: maior desvio [% c]`, 100 * max(...contornoApp(p).map((q) => distanciaAoContorno(q, r.p))), 0, 0.02);
  dif(`${rot} linha média desenhada: maior desvio [% c]`, 100 * max(...linhaMedia(p).slice(1, -1).map(([x, y]) => abs(y - (yEm(r.l.cima, x) + yEm(r.l.baixo, x)) / 2))), 0, 0.1);
}
for (const d of PERFIS) conferirGeometria(`G ${d}`, perfilNaca(d), d, false);
conferirGeometria("G 4412 fechado", perfilNaca("4412", "fechado"), "4412", true);
{
  const p = correr(ladosRef("2412", 17));
  conferirGeometria("GA 2412 de arquivo", perfilDeTexto(["NACA 2412", ...p.map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`)].join("\n")), "2412", false, true);
}

// ================= A: ar =================
for (const h of [-500, 0, 1000, 3000, 8000, 11000]) {
  const r = isa(h), a = propriedadesAr(r.T - 273.15, h), v = numerosDeVoo({ cordaMm: 200, velocidade: 15, altitude: h, temperatura: r.T - 273.15 });
  rel(`A ${h} m pressão [Pa]`, a.p, r.p, 0.2);
  rel(`A ${h} m densidade [kg/m³]`, a.rho, r.rho, 0.2);
  rel(`A ${h} m viscosidade [Pa·s]`, a.mu, r.mu, 0.2);
  rel(`A ${h} m som [m/s]`, a.som, r.som, 0.2);
  rel(`A ${h} m Re`, v?.re, (r.rho * 15 * 0.2) / r.mu, 0.2);
  rel(`A ${h} m Mach`, v?.mach, 15 / r.som, 0.2);
  const quente = numerosDeVoo({ cordaMm: 200, velocidade: 15, altitude: h, temperatura: 20 })!;
  medidas.push(`Re com 20 °C fixos a ${h} m: ${n(quente.re)} contra ${n((r.rho * 15 * 0.2) / r.mu)} da atmosfera padrão (${(100 * (quente.re / ((r.rho * 15 * 0.2) / r.mu) - 1)).toFixed(1)} %); densidade ${(100 * (propriedadesAr(20, h).rho / r.rho - 1)).toFixed(1)} %`);
}

// ================= polares =================
const PESOS = new URL(`../public/polares/${ORIGEM_PESOS.arquivo}`, import.meta.url);
const b = existsSync(PESOS) ? readFileSync(PESOS) : null;
const rede = b && lerPesos(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
if (!rede) console.warn("AVISO: sem os pesos das polares (`pnpm pesos`): só a geometria e o ar foram conferidos.");
else {
  const app = (d: string, re: number, op: { ncrit?: number; fechado?: boolean; alfas?: readonly number[] } = {}) =>
    calcularPolar(rede, perfilNaca(d, op.fechado ? "fechado" : "aberto"), { re, ncrit: op.ncrit, alfas: op.alfas });
  const passo = (a: number, z: number, h: number) => Array.from({ length: Math.round((z - a) / h) + 1 }, (_, i) => a + i * h);

  // S: simetria
  {
    const { cl, cd, cm } = app("0012", 1e6, { alfas: passo(-16, 16, 1) }).polar.curvas, k = cl.length - 1;
    dif("S 0012 Cl(α) + Cl(−α), maior", max(...cl.map((v, i) => abs(v + cl[k - i]))), 0, 0.001);
    dif("S 0012 Cd(α) − Cd(−α), maior", max(...cd.map((v, i) => abs(v - cd[k - i]))), 0, 0.001);
    dif("S 0012 Cm(α) + Cm(−α), maior", max(...cm!.map((v, i) => abs(v + cm![k - i]))), 0, 0.001);
  }

  // T: perfil fino
  for (const d of PERFIS) {
    const r = perfilFino(d), { resumo } = app(d, 3e6);
    dif(`T ${d} α de Cl = 0 [°]`, resumo.alfaClZero, r.alfa0, 0.3 + 0.1 * abs(r.alfa0));
    faixa(`T ${d} dCl/dα [1/°]`, resumo.dClDalfa!, 0.9 * 2 * PI * RAD, 1.05 * 2 * PI * RAD, 2 * PI * RAD);
    dif(`T ${d} Cm com Cl = 0`, resumo.cmClZero, r.cm, 0.005 + 0.15 * abs(r.cm));
  }

  // P: painéis
  for (const [e, f, a] of [[0.1, 0, 5], [0.1, 0.1, 0], [0.1, 0.1, 5]]) {
    const j = joukowski(e, f, a);
    rel(`P painéis × Joukowski (e ${e}, f ${f}, α ${a}°) Cl`, paineis(j.c, a).cl, j.cl, 1, "confere a nossa referência");
  }
  for (const d of ["0012", "2412", "4415", "6409"]) {
    const c = correr(ladosRef(d, 90, true)).reverse(), k = app(d, 3e6, { fechado: true, alfas: [0, 2, 4, 6] }).polar.curvas;
    k.alfa.forEach((a, i) => {
      const r = paineis(c, a);
      const lo = min(0.9 * r.cl, r.cl - 0.02), hi = max(1.02 * r.cl, r.cl + 0.02);
      casos.push({ id: `P ${d} α ${a}° Cl`, app: k.cl[i], ref: r.cl, dif: abs(r.cl) > 0.01 ? `${(100 * (k.cl[i] / r.cl - 1)).toFixed(2)} %` : n(k.cl[i] - r.cl), tol: `${n(lo)} a ${n(hi)}`, ok: k.cl[i] >= lo && k.cl[i] <= hi });
      dif(`P ${d} α ${a}° Cm`, k.cm![i], r.cm, 0.015);
    });
  }

  // D: placa plana
  for (const d of ["0009", "0012"])
    for (const re of RES) {
      const cd = app(d, re, { alfas: [-1, 0, 1] }).polar.curvas.cd[1], t = +d.slice(2) / 100;
      const lam = (2 * 1.328) / sqrt(re), tur = ((2 * 0.074) / re ** 0.2) * (1 + 2 * t + 60 * t ** 4);
      faixa(`D ${d} Re ${re} Cd a α = 0`, cd, lam, re >= 1e6 ? tur : Infinity, lam, "diferença sobre a placa laminar");
    }

  // E: extração na própria curva
  for (const d of ["2412", "6409"])
    for (const re of [2e5, 1e6]) {
      const f = app(d, re, { alfas: passo(-12, 22, 0.05) }).polar.curvas;
      let i0 = f.cl.findIndex((v, i) => f.alfa[i] > -9 && v >= 0), m = i0;
      for (let i = i0; i < f.cl.length && f.cl[m] - f.cl[i] < 0.02 * f.cl[m] + 1e-9; i++) if (f.cl[i] > f.cl[m]) m = i;
      let e = i0;
      for (let i = i0; i <= m; i++) if (f.cl[i] / f.cd[i] > f.cl[e] / f.cd[e]) e = i;
      for (const [rot, alfas] of [["0,5°", ALFAS_PADRAO], ["1°", ALFAS_VARREDURA]] as const) {
        const { resumo: r } = app(d, re, { alfas });
        rel(`E ${d} Re ${re} malha ${rot} Cl máx.`, r.clMax?.cl, f.cl[m], 0.5);
        dif(`E ${d} Re ${re} malha ${rot} α de estol [°]`, r.alfaEstol, f.alfa[m], 0.3);
        rel(`E ${d} Re ${re} malha ${rot} melhor Cl/Cd`, r.melhor?.eficiencia, f.cl[e] / f.cd[e], 1);
        dif(`E ${d} Re ${re} malha ${rot} α de Cl = 0 [°]`, r.alfaClZero, f.alfa[i0] - (0.05 * f.cl[i0]) / (f.cl[i0] - f.cl[i0 - 1]), 0.05);
      }
    }

  // X: XFOIL
  const x = JSON.parse(readFileSync(ARQ_XFOIL, "utf8")) as RefXfoil;
  const resumoRef = (l: Linha[]) => {
    const z = l.findIndex((v, i) => i > 0 && l[i - 1][1] <= 0 && v[1] > 0 && v[0] > -9);
    const alfa0 = z < 0 ? NaN : l[z - 1][0] - (l[z - 1][1] * (l[z][0] - l[z - 1][0])) / (l[z][1] - l[z - 1][1]);
    let m = max(z, 0), caiu = false;
    for (let i = m; i < l.length && !caiu; i++) {
      if (l[i][1] > l[m][1]) m = i;
      else caiu = l[m][1] - l[i][1] > 0.02 * l[m][1] && l[i][0] > 5;
    }
    const reta = l.filter((v) => v[0] >= alfa0 && v[0] <= alfa0 + 6), ma = reta.reduce((s, v) => s + v[0], 0) / reta.length, mc = reta.reduce((s, v) => s + v[1], 0) / reta.length;
    let e = max(z, 0);
    for (let i = e; i <= m; i++) if (l[i][1] / l[i][2] > l[e][1] / l[e][2]) e = i;
    return { alfa0, clMax: l[m][1], estol: l[m][0], caiu, dcl: reta.reduce((s, v) => s + (v[0] - ma) * (v[1] - mc), 0) / reta.reduce((s, v) => s + (v[0] - ma) ** 2, 0), ld: l[e][1] / l[e][2], aLd: l[e][0] };
  };
  const TOL = (re: number) => re >= 1e6 ? { cl: 0.05, cd: 8, cm: 0.01, xtr: 0.03, max: 5, est: 1.5, a0: 0.3, dcl: 6, ld: 10, al: 1.5 }
    : re >= 2e5 ? { cl: 0.08, cd: 12, cm: 0.015, xtr: 0.05, max: 7, est: 2, a0: 0.3, dcl: 8, ld: 15, al: 1.5 }
    : { cl: 0.12, cd: 25, cm: 0.025, xtr: 0.1, max: 12, est: 3, a0: 0.6, dcl: 15, ld: 25, al: 2.5 };
  const inclinacoes: string[] = [];
  const colado = (l: Linha[]) => {
    const fim = min(10, resumoRef(l).estol - 2);
    return l.filter((v) => Number.isInteger(v[0]) && v[0] >= -4 && v[0] <= fim);
  };
  const comparar = (d: string, re: number, l: Linha[], rot: string, op: { ncrit?: number; fechado?: boolean } = {}) => {
    const t = TOL(re), pts = colado(l), r = resumoRef(l), { resumo: s } = app(d, re, op);
    const c = app(d, re, { ...op, alfas: pts.map((v) => v[0]) }).polar.curvas;
    const pior = (f: (v: Linha, i: number) => number) => pts.reduce((k, v, i) => (abs(f(v, i)) > abs(f(pts[k], k)) ? i : k), 0);
    const i1 = pior((v, i) => c.cl[i] - v[1]), i2 = pior((v, i) => c.cd[i] / v[2] - 1), i3 = pior((v, i) => c.cm![i] - v[3]);
    dif(`${rot} Cl, pior (α ${pts[i1][0]}°)`, c.cl[i1], pts[i1][1], t.cl);
    rel(`${rot} Cd, pior (α ${pts[i2][0]}°)`, c.cd[i2], pts[i2][2], t.cd);
    dif(`${rot} Cm, pior (α ${pts[i3][0]}°)`, c.cm![i3], pts[i3][3], t.cm);
    for (const [q, v, k] of [["sup.", c.xtrSup!, 4], ["inf.", c.xtrInf!, 5]] as const) dif(`${rot} transição ${q}, desvio médio`, pts.reduce((a, p, i) => a + abs(v[i] - p[k]), 0) / pts.length, 0, t.xtr);
    if (r.caiu) {
      rel(`${rot} Cl máximo`, s.clMax?.cl, r.clMax, t.max);
      dif(`${rot} α de estol [°]`, s.alfaEstol, r.estol, t.est);
    } else medidas.push(`${rot}: o XFOIL não mostrou queda depois do pico (maior Cl ${n(r.clMax)} a ${r.estol}°); app ${n(s.clMax!.cl)} a ${n(s.clMax!.alfa)}° — sem veredito`);
    dif(`${rot} α de Cl = 0 [°]`, s.alfaClZero, r.alfa0, t.a0);
    rel(`${rot} dCl/dα [1/°]`, s.dClDalfa, r.dcl, t.dcl);
    const completa = app(d, re, op).polar.curvas;
    const nossa = resumoRef(completa.alfa.map((a, i): Linha => [a, completa.cl[i], completa.cd[i], 0, 0, 0]));
    inclinacoes.push(`${rot.slice(2)} ${(100 * (nossa.dcl / r.dcl - 1)).toFixed(1)} %`);
    rel(`${rot} melhor Cl/Cd`, s.melhor?.eficiencia, r.ld, t.ld);
    dif(`${rot} α do melhor Cl/Cd [°]`, s.melhor?.alfa, r.aLd, t.al);
  };
  for (const d of PERFIS) for (const re of RES) comparar(d, re, x.polares[`${d} ${re}`], `X ${d} Re ${re}`);
  comparar("2412", 2e5, x.polares["2412 200000 ncrit4"], "X 2412 Re 200000 Ncrit 4", { ncrit: 4 });
  for (const [d, re] of FECHADOS) comparar(d, re, x.polares[`${d} fechado ${re}`], `X ${d} fuga fechada Re ${re}`, { fechado: true });

  medidas.push(`dCl/dα pela MESMA reta (α₀ a α₀ + 6°) na curva do app e na do XFOIL: ${inclinacoes.join(" · ")}`);

  const entre = (a: Linha[], z: Linha[]) => {
    const pares = colado(a).flatMap((v) => z.filter((w) => w[0] === v[0]).map((w) => [v, w]));
    const m = (f: (v: Linha, w: Linha) => number) => max(...pares.map(([v, w]) => abs(f(v, w))));
    const r = resumoRef(a), s = resumoRef(z);
    return `Cl até ${n(m((v, w) => w[1] - v[1]))}, Cd até ${(100 * m((v, w) => w[2] / v[2] - 1)).toFixed(1)} %, Cm até ${n(m((v, w) => w[3] - v[3]))}; Cl máx. ${n(r.clMax)} → ${n(s.clMax)}; melhor Cl/Cd ${n(r.ld)} → ${n(s.ld)}`;
  };
  for (const re of RES) medidas.push(`XFOIL, 2412 Re ${re}, 160 → 240 painéis: ${entre(x.polares[`2412 ${re}`], x.polares[`2412 ${re} n240`])}`);
  medidas.push(`XFOIL, 2412 Re 1000000, Mach 0 → 0,3: ${entre(x.polares["2412 1000000"], x.polares["2412 1000000 mach0.3"])}`);

  for (const d of ["0012", "2412", "23012"])
    medidas.push(`Valores mostrados para o ${d} por Re (α de Cl = 0; dCl/dα): ${[4e4, 5e4, 7e4, 1e5, 1.5e5, 2e5, 3e5, 5e5, 1e6, 3e6].map((re) => {
      const { resumo: r } = app(d, re);
      return `${re / 1000} mil ${r.alfaClZero?.toFixed(2)}°, ${r.dClDalfa?.toFixed(3)}`;
    }).join(" · ")}`);

  // I: polar importada
  {
    const p = lerPolarTexto(x.textoPlano), l = linhasXfoil(x.textoPlano);
    const cols = [p.curvas.alfa, p.curvas.cl, p.curvas.cd, p.curvas.cm!, p.curvas.xtrSup!, p.curvas.xtrInf!];
    dif("I linhas lidas", p.curvas.alfa.length, l.length, 0);
    dif("I colunas: maior diferença para o texto", max(...l.flatMap((v, i) => v.map((q, k) => abs(q - cols[k][i])))), 0, 1e-9);
    dif("I Re", p.re, 1e6, 1e-9);
    dif("I Mach", p.mach, 0, 1e-9);
    dif("I Ncrit", p.ncrit, 9, 1e-9);
    const g = perfilDeTexto(datDe("2412 girado", girar(correr(ladosRef("2412", 100)), 2)));
    const q = noAlfaDaCorda(lerPolarTexto(x.textoGirado), g.transformacao.angulo).curvas;
    const pares = colado(l).flatMap((v) => q.alfa.flatMap((a, i) => (abs(a - v[0]) < 0.02 ? [[v[1], q.cl[i], v[2], q.cd[i]]] : [])));
    dif("I girado 2°: ângulos casados", pares.length, colado(l).length, 0);
    dif("I girado 2°: Cl, pior", max(...pares.map((v) => abs(v[1] - v[0]))), 0, 0.01);
    dif("I girado 2°: Cd, pior [%]", 100 * max(...pares.map((v) => abs(v[3] / v[2] - 1))), 0, 3);
  }
}

// ================= saída =================
const tabela = process.argv.includes("--tabela");
let falhas = 0;
if (tabela) console.log("| Caso | App | Referência | Diferença | Tolerância | Passou |\n|---|---|---|---|---|---|");
for (const c of casos) {
  const conhecido = REPROVADOS.has(c.id);
  if (!c.ok && !conhecido) falhas++;
  if (tabela) console.log(`| ${c.id} | ${n(c.app)} | ${n(c.ref)} | ${c.dif} | ${c.tol} | ${c.ok ? "sim" : "**NÃO**"} |`);
  else if (!c.ok || conhecido) console.log(`${c.ok ? "PASSOU (tirar da lista de reprovados)" : conhecido ? "reprovado conhecido" : "FALHA"} ${c.id}: app ${n(c.app)}, referência ${n(c.ref)}, diferença ${c.dif} (${c.tol})`);
}
if (tabela) console.log("\n" + medidas.map((m) => `- ${m}`).join("\n"));
const ok = casos.filter((c) => c.ok).length;
console.log(`\n${ok} de ${casos.length} casos dentro da tolerância; ${casos.length - ok} fora (${falhas} não listados).`);
process.exit(falhas ? 1 : 0);
