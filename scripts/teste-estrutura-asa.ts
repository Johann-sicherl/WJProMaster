// Malha da meia asa em casca (docs/funcional/estrutura-aeronave.md §6, critérios 1, 2, 3 e 5): o STL é relido e medido.
// Parede por raios que partem da pele de `montarAsa`; volume por integração em fatias, sem usar malha nenhuma.
import { montarAsa } from "../src/aerofolios/asa";
import { malhaDaAsa, peleDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, secaoDaAsa, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir, lerStl, paraStl, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import type { Nervura } from "../src/aeronave/estrutura/posicoes";
import { estruturaDaPartePadrao, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { secaoInterna } from "../src/aeronave/estrutura/secao";
import type { TuboEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo, type ParteAsa } from "../src/aeronave/modelos";
import type { ParamAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
type P2 = [number, number];
const n3 = (v: number) => v.toFixed(3), sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vet = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Distância do ponto ao eixo do tubo, e onde a reta x, z constantes corta o cilindro de raio R (em y). */
function corte(t: PlanoDaParte["tubos"][number], R: number, x: number, z: number): P2 | null {
  const d = sub(t.ate, t.de), c = Math.hypot(...d), u = d.map((v) => v / c) as V3, w = sub([x, 0, z], t.de), k = dot(w, u);
  // |w + y·Y − ((w + y·Y)·u)u|² = R²
  const A = 1 - u[1] ** 2, B = w[1] - k * u[1], C = dot(w, w) - k * k - R * R, D = B * B - A * C;
  return D <= 0 ? null : [(-B - Math.sqrt(D)) / A, (-B + Math.sqrt(D)) / A];
}
const naNervura = (n: Nervura, x: number, z: number, mais = 0) => Math.abs(z - n.em - n.sentido * (x - n.x0)) / Math.SQRT2 < n.espessura / 2 + mais;
const emX = (l: P2[], x: number) => { let i = 1; while (i < l.length - 1 && l[i][0] < x) i++; const [a, b] = [l[i - 1], l[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); };
const comum = (a: P2, b: P2) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
/** Lado como função de x; o ataque torcido recua um pouco e é cortado em x crescente. */
const subindo = (l: P2[]) => l.filter((p, i) => !i || l.slice(0, i).every((q) => q[0] < p[0]));

/** Volume do corpo por fatias em z e colunas em x: pele − (oco fora das nervuras e da luva) − furo. */
function volumePorFatias(f: FormaAsa, p: PlanoDaParte): number {
  const nz = 701, dz = (f.ate - f.de) / nz, ribs = p.itens as Nervura[];
  let v = 0;
  for (let i = 0; i < nz; i++) {
    const z = f.de + (i + 0.5) * dz, s = secaoDaAsa(f, z), volta = [...s.ext, ...[...s.int].reverse()];
    v += (Math.abs(volta.reduce((m, a, j) => { const b = volta[(j + 1) % volta.length]; return m + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2) * dz;
    const o = p.ocos.some(([a, b]) => z > a && z < b) ? secaoInterna(s, p.parede) : null;
    const [E, I] = [subindo(s.ext), subindo(s.int)], dx = 0.137, x1 = s.ext.at(-1)![0];
    // a grade anda a cada fatia: presa ao ataque, ela se alinharia com as nervuras na asa a 45°
    const x0 = s.ext[0][0] - 1 + ((i * 0.618034) % 1) * dx;
    for (let x = x0; x < x1; x += dx) {
      const tubos = p.tubos.map((t) => ({ luva: z < t.ate[2] + p.parede ? corte(t, t.luva / 2, x, z) : null, furo: z < t.ate[2] ? corte(t, t.furo / 2, x, z) : null }));
      for (const t of tubos) if (t.furo) v -= comum(t.furo, [emX(I, x), emX(E, x)]) * dx * dz;
      if (!o || x < o.ext[0][0] || x > o.ext.at(-1)![0] || ribs.some((n) => naNervura(n, x, z))) continue;
      const g: P2 = [emX(o.int, x), emX(o.ext, x)];
      v -= (g[1] - g[0] - tubos.reduce((m, t) => m + (t.luva ? comum(g, t.luva) : 0), 0)) * dx * dz;
    }
  }
  return v;
}

/** Espessura da parede no STL: raio da pele para dentro, contra os triângulos perto do ponto. */
function parede(asa: ParamAsa, p: PlanoDaParte, m: Malha): { min: number; max: number; raios: number; semSaida: number } {
  const secoes = montarAsa({ ...asa, incidencia: 0, vertical: false }).secoes, d: number[] = [], f = p.forma as FormaAsa, t = p.parede;
  let semSaida = 0;
  const canto = (i: number): V3 => [m.pos[3 * m.tri[i]], m.pos[3 * m.tri[i] + 1], m.pos[3 * m.tri[i] + 2]];
  for (const fr of [0.053, 0.171, 0.289, 0.437, 0.513, 0.671, 0.793]) {
    const z = f.de + fr * (f.ate - f.de), perto: V3[][] = [];
    for (let i = 0; i < m.tri.length; i += 3) { const q = [canto(i), canto(i + 1), canto(i + 2)], zs = q.map((v) => v[2]); if (Math.max(...zs) > z - 6 * t && Math.min(...zs) < z + 6 * t) perto.push(q); }
    const k = secoes.findIndex((s) => s.z > z), [A, B] = [secoes[k - 1], secoes[k]], u = (z - A.z) / (B.z - A.z), o = secaoInterna(secaoDaAsa(f, z), t);
    if (!o) continue;
    for (const [la, lb, lado] of [[A.extradorso, B.extradorso, 1], [A.intradorso, B.intradorso, -1]] as const) for (let j = 1; j < la.length; j++) {
      const em = (q: number, w: number) => la[q].map((v, c) => v + (lb[q][c] - v) * w) as V3, a = em(j - 1, u), b = em(j, u), meio = a.map((v, c) => (v + b[c]) / 2) as V3;
      const n = vet(sub(b, a), sub(lb[j] as V3, la[j] as V3)), c = Math.hypot(...n) * (n[1] * lado > 0 ? -1 : 1), dentro = n.map((v) => v / c) as V3;
      // longe da fuga; no ataque, só onde a normal ainda aponta para o oco
      if (meio[0] < o.ext[0][0] + t || meio[0] > o.ext.at(-1)![0] - 4 * t) continue;
      const alvo = meio.map((v, q) => v + dentro[q] * t) as V3;
      if ((p.itens as Nervura[]).some((r) => naNervura(r, alvo[0], alvo[2], 0.15))) continue;
      if (p.tubos.some((q) => alvo[2] < q.ate[2] + 2 && (() => { const c = corte(q, q.luva / 2 + 0.3, alvo[0], alvo[2]); return c && alvo[1] > c[0] && alvo[1] < c[1]; })())) continue;
      // parte um pouco de dentro da pele: não conta a própria pele
      let menor = Infinity;
      for (const [q0, q1, q2] of perto) {
        const e1 = sub(q1, q0), e2 = sub(q2, q0), h = vet(dentro, e2), det = dot(e1, h);
        if (Math.abs(det) < 1e-12) continue;
        const s = sub(meio, q0), x = dot(s, h) / det, w = vet(s, e1), y = dot(dentro, w) / det, l = dot(e2, w) / det;
        if (x >= -1e-6 && y >= -1e-6 && x + y <= 1 + 1e-6 && l > 0.1 && l < menor) menor = l;
      }
      if (menor > 5 * t) semSaida++; else d.push(menor);
    }
  }
  return { min: Math.min(...d), max: Math.max(...d), raios: d.length, semSaida };
}

const ASA = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as unknown as ParamAsa;
const asa = (l: number[][], x: Partial<ParamAsa> = {}): ParamAsa => ({ ...ASA, ...x, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...ASA.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const tubo = (d: number, ate = 100): TuboEstrutura => ({ ...tuboPadrao(1, d), ate });
const CASOS: [string, ParamAsa, 1 | 2, TuboEstrutura[]][] = [
  ["reta, sem tubo", asa([[0, 200, 0], [500, 200, 0]]), 2, []],
  ["reta, tubo Ø8", asa([[0, 200, 0], [500, 200, 0]]), 2, [tubo(8)]],
  ["afilada, tubo Ø8, um filete", ASA, 1, [tubo(8)]],
  ["afilada, tubo Ø8 até 60 %", ASA, 2, [tubo(8, 60)]],
  ["torcida −6°", asa([[0, 200, 0], [500, 120, 20, 0, -6]]), 2, [tubo(6, 50)]],
  ["enflechada 30°", asa([[0, 200, 0], [500, 120, 289]]), 2, [tubo(8, 60)]],
  ["enflechada 45°", asa([[0, 200, 0], [500, 120, 500]]), 2, []],
  ["3 estações, diedro e torção", asa([[0, 220, 0], [250, 180, 40, 10], [500, 90, 130, 60, -4]]), 2, [tubo(8, 45)]],
  ["ponta arredondada", { ...ASA, ponta: "arredondada" } as ParamAsa, 2, [tubo(8)]],
  ["ponta fina, maciça no fim", asa([[0, 200, 0], [500, 12, 60]]), 2, [tubo(8, 40)]],
];

const k = await abrirMalha();
for (const [nome, param, paredes, tubos] of CASOS) {
  const f = formaDaAsa(param), geral: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes, folga: 0.15 };
  const p = planejarParte(geral, { ...estruturaDaPartePadrao("a1"), tubos }, f);
  const t0 = performance.now(), corpo = malhaDaAsa(k, p), pele = peleDaAsa(k, f), cheia = pele.volume();
  const m = lerStl(paraStl(corpo)), c = conferir(m, { eixo: 2, cheia }), ms = performance.now() - t0;
  console.log(`--- ${nome}: ${Math.round(ms)} ms, ${c.triangulos} triângulos, ${(c.volume / 1000).toFixed(2)} cm³ de ${(cheia / 1000).toFixed(2)}`);
  verdade("STL fechado, num pedaço só, com oco", c.abertas === 0 && c.pedacos === 1 && !c.cheia, `(abertas ${c.abertas}, pedaços ${c.pedacos})`);
  const w = parede(param, p, m);
  verdade(`parede de ${p.parede} mm a ±0,05`, w.raios > 150 && w.semSaida === 0 && w.min >= p.parede - 0.05 && w.max <= p.parede + 0.05, `${n3(w.min)} a ${n3(w.max)} em ${w.raios} raios (${w.semSaida} sem saída)`);
  // a cúpula da ponta arredondada não entra nas fatias: entra pela conta fechada dela
  const ultimo = f.ext.length - 1, meio = (j: number) => [0, 1].map((q) => (f.ext[ultimo][j][q] + f.int[ultimo][j][q]) / 2), h = (j: number) => Math.hypot(f.ext[ultimo][j][0] - f.int[ultimo][j][0], f.ext[ultimo][j][1] - f.int[ultimo][j][1]) / 2;
  const cupula = f.sobra ? f.ext[ultimo].slice(1).reduce((s, _, j) => { const [a, b] = [meio(j), meio(j + 1)]; return s + (Math.PI / 6) * Math.hypot(b[0] - a[0], b[1] - a[1]) * (h(j) ** 2 + h(j) * h(j + 1) + h(j + 1) ** 2); }, 0) : 0;
  const v = volumePorFatias(f, p) + cupula, erro = (100 * (c.volume - v)) / v;
  verdade("volume contra as fatias, até 0,5 %", Math.abs(erro) < 0.5, `${erro.toFixed(3)} %`);
  verdade("balanço até 1 % da área", c.balanco <= 0.01 * c.area, `${((100 * c.balanco) / c.area).toFixed(3)} %`);
  verdade("altura da asa inteira", Math.abs(c.min[2] - f.de) < 1e-3 && Math.abs(c.max[2] - f.ate - f.sobra) < 0.02 * (f.sobra || 0.05), `${n3(c.min[2])} a ${n3(c.max[2])}`);
  for (const x of [corpo, pele]) x.delete();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
