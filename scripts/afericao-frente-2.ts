// Aferição independente da frente 2 (asa pela malha de vórtices e valores da planta). Casos e tolerâncias, fixados
// antes da comparação: docs/global/afericao/frente-2.md. As referências estão todas aqui e não usam nada do motor.
// Sem argumento: só falha com caso que não esteja em REPROVADOS (os conhecidos). `--tabela`: linhas do documento.
import type { EstacaoAsa, ParamAsa } from "../src/model";
import { propriedadesAr } from "../src/comum/ar";
import { paramAsaPadrao, valoresAsa } from "../src/aerofolios/asa";
import { conferirVoo, contaVortices, montarConfig, type EntradaConta, type PontoEscolhido } from "../src/aerofolios/contaVortices";
import { perfilNaca } from "../src/aerofolios/perfil";
import { malhaVortices, resolverVortices } from "../src/aerofolios/vortices";

/** casos que reprovaram na aferição, à espera de correção no app (motivos no documento) */
const REPROVADOS = new Set<string>([
  "B2 NACA 4412: Cm no ¼",
  "C1 elíptica A = 8, 4°: CDi",
  "C3 elíptica: maior diferença da carga",
  "D1 retangular: CLα (1/rad)",
  "D1 retangular: maior diferença da carga",
  "J2 ρ a 0 m, dia padrão",
  "J2 ρ a 500 m, dia padrão",
  "J2 ρ a 1000 m, dia padrão",
  "J2 ρ a 2000 m, dia padrão",
  "J2 ρ a 3000 m, dia padrão",
  "J3 ρ a 0 m com 0 °C",
  "J3 ρ a 0 m com 35 °C",
  "J3 ρ a 1000 m com 30 °C",
]);

const RAD = Math.PI / 180, PI = Math.PI;
const linhas: { id: string; nome: string; app: number; ref: number; dif: number; tol: number; un: string; ok: boolean }[] = [];
/** `un` "%": diferença relativa; outra: absoluta nessa unidade */
function caso(id: string, nome: string, app: number | null, ref: number, tol: number, un = "%") {
  const a = app ?? NaN, dif = un === "%" ? 100 * (a / ref - 1) : a - ref;
  linhas.push({ id, nome, app: a, ref, dif, tol, un, ok: Math.abs(dif) <= tol });
}

// ---------- referências ----------

/** Eliminação de Gauss com troca de linhas; `bs` são vários lados direitos. */
function resolver(A: number[][], bs: number[][]): number[][] {
  const n = A.length, M = A.map((l, i) => Float64Array.from([...l, ...bs.map((b) => b[i])])), w = n + bs.length;
  for (let k = 0; k < n; k++) {
    let m = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[m][k])) m = i;
    [M[k], M[m]] = [M[m], M[k]];
    for (let i = k + 1; i < n; i++) {
      const f = M[i][k] / M[k][k];
      if (f) for (let j = k; j < w; j++) M[i][j] -= f * M[k][j];
    }
  }
  return bs.map((_, q) => {
    const x = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let s = M[i][n + q];
      for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
      x[i] = s / M[i][i];
    }
    return x;
  });
}

/** [P] Linha sustentadora de Prandtl, asa simétrica: corda e torção (rad) em função de η = |2y/b|. */
function prandtl(b: number, S: number, corda: (e: number) => number, torcao: (e: number) => number, N = 80) {
  const A: number[][] = [], um: number[] = [], tor: number[] = [];
  for (let i = 1; i <= N; i++) {
    const t = (i * PI) / (2 * N), e = Math.cos(t), mu = (2 * PI * corda(e)) / (4 * b);
    A.push(Array.from({ length: N }, (_, k) => Math.sin((2 * k + 1) * t) * (mu * (2 * k + 1) + Math.sin(t))));
    um.push(mu * Math.sin(t));
    tor.push(mu * Math.sin(t) * torcao(e));
  }
  const [a, d] = resolver(A, [um, tor]), AR = (b * b) / S;
  const CLalfa = PI * AR * a[0], alfa0 = -d[0] / a[0];
  const em = (CL: number) => {
    const al = alfa0 + CL / CLalfa, An = a.map((v, k) => v * al + d[k]);
    return {
      CDi: PI * AR * An.reduce((s, v, k) => s + (2 * k + 1) * v * v, 0),
      /** cl·c (mm) em η */
      carga: (e: number) => 4 * b * An.reduce((s, v, k) => s + v * Math.sin((2 * k + 1) * Math.acos(e)), 0),
    };
  };
  return { CLalfa, alfa0, em };
}

interface Plana { b2: number; corda: (y: number) => number; ataque: (y: number) => number; altura?: number }
/** [M] Ferraduras planas, linearizadas em α = 0; recuo de 1/4 de faixa na ponta. Tudo sobre a área `S`, por radiano. */
function ferraduras(sup: Plana[], S: number, nc: number, ns: number) {
  type F = { s: number; x1: number; x2: number; y1: number; y2: number; h: number; xc: number; yc: number; faixa: number };
  const fs: F[] = [];
  let faixa = 0;
  sup.forEach((p, s) => {
    const d = p.b2 / (ns + 0.25);
    for (let j = 0; j < ns; j++, faixa++) {
      const y1 = j * d, y2 = y1 + d, yc = y1 + d / 2;
      const x = (y: number, f: number) => p.ataque(y) + p.corda(y) * f;
      for (let i = 0; i < nc; i++) fs.push({ s, faixa, y1, y2, yc, h: p.altura ?? 0, x1: x(y1, (i + 0.25) / nc), x2: x(y2, (i + 0.25) / nc), xc: x(yc, (i + 0.75) / nc) });
    }
  });
  /** velocidade vertical em (X, Y, H) de uma ferradura unitária (x1,y1)→(x2,y2), pernas para +x */
  const desce = (X: number, Y: number, H: number, x1: number, y1: number, x2: number, y2: number, h: number) => {
    const ax = X - x1, ay = Y - y1, bx = X - x2, by = Y - y2, z = H - h;
    const a = Math.hypot(ax, ay, z), b = Math.hypot(bx, by, z), lx = x2 - x1, ly = y2 - y1;
    const cx = ay * z - z * by, cy = z * bx - ax * z, cz = ax * by - ay * bx, c2 = cx * cx + cy * cy + cz * cz;
    let w = c2 > 1e-12 ? (cz / c2) * ((lx * ax + ly * ay) / a - (lx * bx + ly * by) / b) : 0;
    // perna que chega do infinito em 1 e perna que sai em 2
    w += (ay / (ay * ay + z * z)) * (1 + ax / a) * -1;
    w += (by / (by * by + z * z)) * (1 + bx / b);
    return w / (4 * PI);
  };
  // o sentido (1 → 2, para a direita) dá circulação positiva = sustentação com w para baixo entre as pernas
  const infl = (p: F, q: F) => desce(p.xc, p.yc, p.h, q.x1, q.y1, q.x2, q.y2, q.h) + desce(p.xc, p.yc, p.h, q.x2, -q.y2, q.x1, -q.y1, q.h);
  const [g] = resolver(fs.map((p) => fs.map((q) => infl(p, q))), [fs.map(() => -1)]);
  const CLs = sup.map(() => 0), G: number[] = new Array(faixa).fill(0), da: F[] = [];
  let M = 0;
  fs.forEach((f, i) => {
    const L = (4 * g[i] * (f.y2 - f.y1)) / S;
    CLs[f.s] += L;
    M += (L * (f.x1 + f.x2)) / 2;
    G[f.faixa] += g[i];
    da[f.faixa] = f;
  });
  const CL = CLs.reduce((a, v) => a + v, 0);
  let CDi = 0;
  da.forEach((p, i) => da.forEach((q, j) => {
    const f = (y: number) => (p.yc - y) / ((p.yc - y) ** 2 + (p.h - q.h) ** 2);
    const w = (G[j] / (2 * PI)) * (f(q.y2) - f(q.y1) + f(-q.y1) - f(-q.y2));
    CDi += (-2 * G[i] * w * (p.y2 - p.y1)) / S;
  }));
  return [CL, CDi / CL ** 2, M / CL, ...CLs];
}
/** [M] em três malhas e extrapolação (Aitken quando a sequência é regular; senão, a mais fina). */
function malhaPropria(sup: Plana[], S: number, base = [4, 15]) {
  const [a, b, c] = [1, 2, 4].map((k) => ferraduras(sup, S, base[0] * k, base[1] * k));
  const r = c.map((v, i) => {
    const d1 = b[i] - a[i], d2 = v - b[i], q = d2 / d1;
    return q > 0 && q < 0.7 ? v + (d2 * q) / (1 - q) : v;
  });
  return { CLalfa: r[0], k: r[1], pn: r[2], CLs: r.slice(3) };
}
const trapezio = (b2: number, c0: number, c1: number, recuo: number, x = 0, altura = 0): Plana => ({ b2, altura, corda: (y) => c0 + ((c1 - c0) * y) / b2, ataque: (y) => x + (recuo * y) / b2 });

/** Perfil fino: α₀ (rad) e Cm no 1/4, da linha média NACA de 4 dígitos (m, p). */
function perfilFino(m: number, p: number) {
  const N = 20000;
  let a0 = 0, A1 = 0, A2 = 0;
  for (let i = 0; i < N; i++) {
    const t = ((i + 0.5) * PI) / N, x = (1 - Math.cos(t)) / 2, dy = ((2 * m) / (x < p ? p * p : (1 - p) ** 2)) * (p - x);
    a0 -= (dy * (Math.cos(t) - 1)) / N;
    A1 += (2 * dy * Math.cos(t)) / N;
    A2 += (2 * dy * Math.cos(2 * t)) / N;
  }
  return { alfa0: a0, Cm: (-PI / 4) * (A1 - A2) };
}
/** [I] atmosfera padrão pela hidrostática, até 11 km. */
function isa(h: number) {
  const T = 288.15 - 0.0065 * h, p = 101325 * (T / 288.15) ** (9.80665 / (287.05287 * 0.0065));
  return { T, p, rho: p / (287.05287 * T) };
}

// ---------- o app ----------

type Est = Partial<EstacaoAsa> & { posicao: number; corda: number };
function asa(est: Est[], naca = "0012", mais: Partial<ParamAsa> = {}): ParamAsa {
  const p = paramAsaPadrao(), { nome, extradorso, intradorso } = perfilNaca(naca), base = { ...p.estacoes[0], recuo: 0 };
  return { ...p, fugaMinima: 0, perfis: [{ ...p.perfis[0], nome, extradorso, intradorso }], estacoes: est.map((e, i) => ({ ...base, ...e, id: i + 1 })), ...mais };
}
function app(asas: ParamAsa[], alfa: number, mais: Partial<EntradaConta> = {}): PontoEscolhido {
  const g = contaVortices({ asas: asas.map((param, i) => ({ nome: `Asa ${i + 1}`, param })), somarOutroLado: true, modo: "alfa", alfa, cl: 0, velocidade: 0.001, altitude: 0, malha: "normal", ...mais });
  const r = g.next().value as { tipo: string; ponto: PontoEscolhido };
  return r.ponto;
}
const paraCL = (asas: ParamAsa[], cl: number, mais: Partial<EntradaConta> = {}) => app(asas, 0, { modo: "cl", cl, ...mais });
/** maior diferença da carga (% da maior da referência), até 95 % da ponta */
function difCarga(p: PontoEscolhido, ref: (e: number) => number) {
  const f = p.faixas.filter((x) => x.superficie === 0 && x.pos <= 0.475 * p.envergadura);
  const max = Math.max(...f.map((x) => ref((2 * x.pos) / p.envergadura)));
  let pior = 0;
  for (const x of f) {
    const d = (100 * (x.carga * p.corda - ref((2 * x.pos) / p.envergadura))) / max;
    if (Math.abs(d) > Math.abs(pior)) pior = d;
  }
  return pior;
}
const retangular = (AR: number, c = 200, naca = "0012") => asa([{ posicao: 0, corda: c }, { posicao: (AR * c) / 2, corda: c }], naca);
const helmbold = (A: number) => (2 * PI * A) / (2 + Math.sqrt(A * A + 4));

// ---------- casos ----------

// elíptica: corda da raiz 200, 1/4 da corda reto
const bEl = (AR: number) => (AR * PI * 200) / 4;
const cEl = (y: number, b: number) => 200 * Math.sqrt(Math.max(0, 1 - ((2 * y) / b) ** 2));
const asaEl = (AR: number, n: number) => asa(Array.from({ length: n + 1 }, (_, i) => {
  const y = (bEl(AR) / 2) * Math.sin((i * PI) / (2 * n)), corda = Math.max(1, cEl(y, bEl(AR)));
  return { posicao: y, corda, recuo: 50 - corda / 4 };
}));

{ // R: a malha própria contra as fórmulas
  const b = bEl(8), S = (PI * 200 * b) / 4, e = malhaPropria([{ b2: b / 2, corda: (y) => cEl(y, b), ataque: (y) => 50 - cEl(y, b) / 4 }], S);
  caso("R1", "[M] elíptica A = 8: CDi/CL²", e.k, 1 / (PI * 8), 1);
  caso("R2", "[M] esbelta A = 0,1: CLα", malhaPropria([trapezio(50, 1000, 1000, 0)], 1e5, [8, 4]).CLalfa, (PI * 0.1) / 2, 2);
  caso("R3", "[M] retangular A = 20: CLα", malhaPropria([trapezio(2000, 200, 200, 0)], 8e5).CLalfa, prandtl(4000, 8e5, () => 200, () => 0).CLalfa, 2);
}
const A2 = asa([{ posicao: 0, corda: 200 }, { posicao: 500, corda: 120, recuo: 20 }]);
const A3 = asa([{ posicao: 0, corda: 250 }, { posicao: 400, corda: 250 }, { posicao: 800, corda: 150, recuo: 60, diedro: 5 }], "0012", { modoDiedro: "angulo" });
{ // A: planta à mão
  const v = valoresAsa(retangular(5));
  caso("A1", "área (dm²)", v.area / 1e4, 20, 0.01);
  caso("A1", "alongamento", v.alongamento, 5, 0.01);
  caso("A1", "corda média (mm)", v.cordaMedia, 200, 0.01);
  caso("A1", "x do ¼ (mm)", v.quartoMedia[0], 50, 0.01);
  const t = valoresAsa(A2);
  caso("A2", "área (dm²)", t.area / 1e4, 16, 0.01);
  caso("A2", "alongamento", t.alongamento, 6.25, 0.01);
  caso("A2", "corda média (mm)", t.cordaMedia, 163.3333, 0.01);
  caso("A2", "x do ¼ (mm)", t.quartoMedia[0], 50, 0.01);
  caso("A2", "afilamento", t.afilamento, 0.6, 0.01);
  caso("A2", "enflechamento", t.enflechamento, 0, 0.001, "°");
  const q = valoresAsa(A3);
  caso("A3", "área (dm²)", q.area / 1e4, 36, 0.01);
  caso("A3", "envergadura (mm)", q.envergadura, 1600, 0.01);
  caso("A3", "alongamento", q.alongamento, 7.11111, 0.01);
  caso("A3", "corda média (mm)", q.cordaMedia, 229.6296, 0.01);
  caso("A3", "x do ¼ (mm)", q.quartoMedia[0], 69.6296, 0.01);
  caso("A3", "y do ¼ (mm)", q.quartoMedia[1], 7.12871, 0.01);
  caso("A3", "enflechamento", q.enflechamento, Math.atan2(35, 800) / RAD, 0.001, "°");
  const e = valoresAsa(asaEl(8, 40));
  caso("A4", "elíptica: área (dm²)", e.area / 1e4, (PI * 200 * bEl(8)) / 4 / 1e4, 0.5);
  caso("A4", "elíptica: corda média (mm)", e.cordaMedia, 1600 / (3 * PI), 0.5);
  const m = app([A3], 2);
  caso("A5", "malha, área (dm²)", m.area / 1e4, 36, 0.01);
  caso("A5", "malha, corda média (mm)", m.corda, 229.6296, 0.01);
  caso("A5", "malha, envergadura (mm)", m.envergadura, 1600, 0.01);
  caso("A5", "malha, x do momento (mm)", m.momentoEm, 69.6296, 0.01);
}
{ // B: quase bidimensional
  const r = app([retangular(5000)], 0);
  caso("B1", "A = 5000: CLα (1/rad)", r.CLalfa, 2 * PI, 0.5);
  caso("B1", "A = 5000: ponto neutro (% c)", r.pontoNeutro! / 2, 25, 0.5, "% c");
  for (const [naca, m, p] of [["2412", 0.02, 0.4], ["4412", 0.04, 0.4]] as const) {
    const f = perfilFino(m, p), x = paraCL([retangular(5000, 200, naca)], 0);
    caso("B2", `NACA ${naca}: α de CL 0`, x.alfa, f.alfa0 / RAD, 0.1, "°");
    caso("B2", `NACA ${naca}: Cm no ¼`, x.Cm, f.Cm, 0.003, "-");
  }
  const som = propriedadesAr(20, 0).som;
  caso("B3", "Mach 0,5: CLα (1/rad)", app([retangular(5000)], 0, { velocidade: som / 2 }).CLalfa, (2 * PI) / Math.sqrt(0.75), 0.5);
}
{ // C: elíptica e asa esbelta
  const r = app([asaEl(8, 16)], 4), AR = r.envergadura ** 2 / r.area;
  caso("C1", "elíptica A = 8, 4°: CDi", r.CDi, r.CL ** 2 / (PI * AR), 1);
  caso("C2", "elíptica A = 8: CLα (1/rad)", app([asaEl(8, 16)], 0).CLalfa, helmbold(AR), 3);
  caso("C3", "elíptica: maior diferença da carga", difCarga(r, (e) => ((4 * r.CL * r.area) / (PI * r.envergadura)) * Math.sqrt(1 - e * e)), 0, 2, "% da máxima");
  const s = app([retangular(0.1, 1000)], 1);
  caso("C4", "esbelta A = 0,1: CLα (1/rad)", app([retangular(0.1, 1000)], 0).CLalfa, (PI * 0.1) / 2, 2);
  caso("C4", "esbelta A = 0,1: CDi", s.CDi, s.CL ** 2 / (PI * 0.1), 2);
}
{ // D: linha sustentadora de Prandtl, A = 20
  const casos: [string, string, number, number][] = [["D1", "retangular", 1, 0], ["D2", "trapézio 0,4", 0.4, 0], ["D3", "trapézio 0,4 torcido −3°", 0.4, -3]];
  for (const [id, nome, l, tor] of casos) {
    const S = 20 * (100 * (1 + l)) ** 2, b = S / (100 * (1 + l)), c = (e: number) => 200 * (1 - (1 - l) * e);
    // superfície regrada: o bordo de fuga desce em linha reta, então o ângulo local é o da ponta × λη/(c/c₀)
    const ref = prandtl(b, S, c, (e) => (tor * RAD * e * l * 200) / c(e));
    const p = [asa([{ posicao: 0, corda: 200 }, { posicao: b / 2, corda: 200 * l, recuo: 50 * (1 - l), torcao: tor }])];
    const r = paraCL(p, 0.5), q = ref.em(0.5);
    caso(id, `${nome}: CLα (1/rad)`, app(p, 0).CLalfa, ref.CLalfa, 2);
    caso(id, `${nome}: CDi em CL 0,5`, r.CDi, q.CDi, 5);
    caso(id, `${nome}: maior diferença da carga`, difCarga(r, q.carga), 0, 3, "% da máxima");
    if (tor) caso(id, `${nome}: α de CL 0`, paraCL(p, 0).alfa, ref.alfa0 / RAD, 0.05, "°");
  }
}
{ // E: malha própria extrapolada
  const S6 = 6 * 150 ** 2, b6 = 900, recuo30 = 450 * Math.tan(30 * RAD) + 25;
  const lista: [string, string, ParamAsa, Plana, number, number][] = [
    ["E1", "retangular A = 6", retangular(6), trapezio(600, 200, 200, 0), 24e4, 200],
    ["E2", "trapézio do A2", A2, trapezio(500, 200, 120, 20), 16e4, 163.3333],
    ["E3", "30°, λ = 0,5, A = 6", asa([{ posicao: 0, corda: 200 }, { posicao: b6 / 2, corda: 100, recuo: recuo30 }]), trapezio(b6 / 2, 200, 100, recuo30), S6, 155.5556],
  ];
  for (const [id, nome, p, pl, S, mac] of lista) {
    const m = malhaPropria([pl], S), r0 = app([p], 0), r = app([p], 2);
    caso(id, `${nome}: CLα (1/rad)`, r0.CLalfa, m.CLalfa, 1);
    caso(id, `${nome}: CDi/CL²`, r.CDi / r.CL ** 2, m.k, 2);
    caso(id, `${nome}: ponto neutro (% c̄, da raiz)`, (100 * r0.pontoNeutro!) / mac, (100 * m.pn) / mac, 1, "% c̄");
  }
  const cauda = asa([{ posicao: 0, corda: 100 }, { posicao: 200, corda: 100 }], "0012", { pose: { x: 500, y: 60, z: 0, giro: 0 } } as Partial<ParamAsa>);
  const m = malhaPropria([trapezio(500, 200, 120, 20), trapezio(200, 100, 100, 0, 500, 60)], 16e4), r = app([A2, cauda], 0);
  const cl = (a: number) => app([A2, cauda], a).superficies[1].CL;
  caso("E4", "asa + estabilizador: CLα (1/rad)", r.CLalfa, m.CLalfa, 1);
  caso("E4", "CLα do estabilizador (1/rad, área da asa)", (cl(0.5) - cl(-0.5)) / RAD, m.CLs[1], 3);
  caso("E4", "ponto neutro (% c̄, da raiz da asa)", (100 * r.pontoNeutro!) / 163.3333, (100 * m.pn) / 163.3333, 1, "% c̄");
}
{ // F: convergência da malha do app
  const cfg = montarConfig([{ nome: "Asa", param: A2 }], true, 0, "fina").config;
  cfg.superficies = cfg.superficies.map((s) => ({ ...s, nCorda: 18, nEnvergadura: 60 }));
  const x = resolverVortices(malhaVortices(cfg), 4), n = app([A2], 4), f = app([A2], 4, { malha: "fina" });
  for (const [q, r] of [["normal", n], ["fina", f]] as const) {
    caso("F1", `malha ${q} × 18 × 60: CL`, r.CL, x.CL, 1);
    caso("F1", `malha ${q} × 18 × 60: CDi`, r.CDi, x.CDi, 2);
    caso("F1", `malha ${q} × 18 × 60: ponto neutro`, (100 * (r.pontoNeutro! - x.pontoNeutro!)) / 163.3333, 0, 0.5, "% c̄");
  }
}
{ // G: descida do ar muito atrás da asa elíptica
  const b = bEl(8), w = asaEl(8, 16), da = 0.01;
  for (const [id, h] of [["G1", 0], ["G2", 0.1]] as const) {
    const cauda = asa([{ posicao: 0, corda: 60 }, { posicao: 0.1 * b, corda: 60 }], "0012", { pose: { x: 10 * b, y: h * b, z: 0, giro: 0 } } as Partial<ParamAsa>);
    const com = (a: number) => app([w, cauda], a), so = app([cauda], 0), p = com(da), n = com(-da);
    const razao = ((p.superficies[1].CL - n.superficies[1].CL) / (2 * da * RAD)) * (p.area / so.area) / so.CLalfa;
    const CLw = (p.superficies[0].CL - n.superficies[0].CL) / (2 * da * RAD), eps = ((2 * CLw) / (PI * (p.envergadura ** 2 / p.area))) * (1 - h / Math.hypot(h, 0.5));
    caso(id, `1 − dε/dα, altura ${String(h).replace(".", ",")}·b`, razao, 1 - eps, 5);
  }
}
{ // H: diedro e cauda em V
  const plana = app([retangular(10)], 0).CLalfa, est = [{ posicao: 0, corda: 200 }, { posicao: 1000, corda: 200 }];
  const d10 = asa([est[0], { ...est[1], diedro: 10 }], "0012", { modoDiedro: "angulo" });
  caso("H1", "diedro de 10°: CLα ÷ plana", app([d10], 0).CLalfa / plana, Math.cos(10 * RAD), 2);
  const v = asa(est, "0012", { inteira: false, espelhar: true, pose: { x: 0, y: 0, z: 0, giro: 35 } } as Partial<ParamAsa>);
  caso("H2", "cauda em V a 35°: CLα ÷ plana", app([v], 0).CLalfa / plana, Math.cos(35 * RAD) ** 2, 4);
}
{ // I: unidades
  const r = paraCL([A2], 0.5, { velocidade: 15 }), rho = 101325 / (287.05287 * 293.15), qS = 0.5 * rho * 225 * 0.16, m = app([A2], 4, { velocidade: 15 });
  caso("I1", "CL pedido 0,5", r.CL, 0.5, 1e-4, "-");
  caso("I2", "sustentação em CL 0,5 (N)", r.sustentacaoN, qS * 0.5, 0.1);
  caso("I2", "arrasto a 4° (N)", m.arrastoN, qS * m.CDi, 0.1);
  caso("I2", "momento a 4° (N·m)", m.momentoNm, qS * 0.1633333 * m.Cm, 0.1);
}
{ // J: ar
  const usada = (h: number) => conferirVoo({ velocidade: 15, altitude: h }).rho;
  for (const h of [0, 500, 1000, 2000, 3000]) {
    caso("J1", `pressão a ${h} m (Pa)`, propriedadesAr(20, h).p, isa(h).p, 0.1);
    caso("J2", `ρ a ${h} m, dia padrão`, usada(h), isa(h).rho, 1);
  }
  for (const [t, h] of [[0, 0], [35, 0], [30, 1000]]) caso("J3", `ρ a ${h} m com ${t} °C`, usada(h), isa(h).p / (287.05287 * (t + 273.15)), 1);
}

// ---------- saída ----------
const n = (v: number, c = 5) => (Number.isFinite(v) ? Number(v.toPrecision(c)).toString() : "—").replace(".", ",").replace("-", "−");
const chave = (l: (typeof linhas)[number]) => `${l.id} ${l.nome}`;
for (const l of linhas) {
  if (process.argv.includes("--tabela")) console.log(`| ${l.id} | ${l.nome} | ${n(l.app)} | ${n(l.ref)} | ${l.dif > 0 ? "+" : ""}${n(l.dif, 3)} ${l.un} | ${n(l.tol)} ${l.un} | ${l.ok ? "passou" : "**reprovou**"} |`);
  else console.log(`${l.ok ? "ok   " : REPROVADOS.has(chave(l)) ? "conhecido" : "FALHA"} ${chave(l)}: ${n(l.app)} × ${n(l.ref)} (${n(l.dif, 3)}; até ${n(l.tol)} ${l.un})`);
}
const novas = linhas.filter((l) => !l.ok && !REPROVADOS.has(chave(l))), passou = linhas.filter((l) => l.ok).length;
console.log(`\n${passou} de ${linhas.length} comparações dentro da tolerância; ${linhas.length - passou} fora (${novas.length} não listadas).`);
if (novas.length) process.exit(1);
