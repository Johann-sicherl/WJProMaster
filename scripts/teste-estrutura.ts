// Estrutura da Aeronave, fatia E1 (docs/funcional/estrutura-aeronave.md §6): conta pura do oco, dos reforços e dos
// cortes. A parede é medida em 3D, do oco até triângulos da pele tirados de `montarAsa` e de `pontoDaSecao`, e não com
// as contas de `src/aeronave/estrutura/`. Sem kernel.
import { montarAsa, type AsaGuiada } from "../src/aerofolios/asa";
import { MODELOS_FUSELAGEM, pontoDaSecao, secoesDoModelo, superficieFuselagem, type SuperficieFuselagem } from "../src/aeronave/fuselagem";
import { partesDoModelo, type ParteAsa } from "../src/aeronave/modelos";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { cortar, naMesa } from "../src/aeronave/estrutura/cortes";
import { formaDaAsa, formaDaFuselagem, pegada, secaoDaAsa, type Forma, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { planejarEstrutura, planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { afastar, paredeAoLongo, type Caverna, type Janela, type Nervura, type Quadro } from "../src/aeronave/estrutura/posicoes";
import { espacoUtil, estruturaDaPartePadrao, impressora, posicaoDaMarca, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { anelInterno, cabeOco, secaoInterna, trechosOcos, VAO_FUGA } from "../src/aeronave/estrutura/secao";
import type { EstruturaDaParte, TipoEstrutura } from "../src/aeronave/estrutura/tipos";
import type { ParamAsa, Vec3 } from "../src/model";
import { secaoLivre } from "./medicoes-estrutura/secao";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
function recusa(nome: string, f: () => unknown, trecho: RegExp, casca?: boolean) {
  let m = "(não recusou)", c: unknown;
  try { f(); } catch (e) { m = (e as Error).message; c = (e as { oferecerCasca?: boolean }).oferecerCasca; }
  verdade(`recusa: ${nome}`, trecho.test(m) && (casca === undefined || c === casca), m);
}
const n3 = (v: number) => v.toFixed(3), perto = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

// ---------- medida independente ----------
type P2 = [number, number];
type Tri = [Vec3, Vec3, Vec3];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Distância de um ponto a um triângulo (regiões de Voronoi). */
function aoTriangulo(p: Vec3, [a, b, c]: Tri): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const ate = (q: Vec3) => Math.hypot(...sub(p, q)), em = (o: Vec3, u: Vec3, k: number, v?: Vec3, l = 0): Vec3 => [0, 1, 2].map((i) => o[i] + u[i] * k + (v ? v[i] * l : 0)) as Vec3;
  if (d1 <= 0 && d2 <= 0) return ate(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return ate(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return ate(em(a, ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return ate(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return ate(em(a, ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return ate(em(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
  const s = 1 / (va + vb + vc);
  return ate(em(a, ab, vb * s, ac, vc * s));
}
/** caixa de cada triângulo: pula os que não podem ser o mais perto */
const caixas = new WeakMap<Tri[], Float64Array>();
function menor(p: Vec3, t: Tri[]): number {
  let c = caixas.get(t), m = Infinity;
  if (!c) { c = new Float64Array(t.length * 6); t.forEach((q, i) => { for (let k = 0; k < 3; k++) { c![6 * i + k] = Math.min(q[0][k], q[1][k], q[2][k]); c![6 * i + 3 + k] = Math.max(q[0][k], q[1][k], q[2][k]); } }); caixas.set(t, c); }
  for (let i = 0; i < t.length; i++) {
    let d = 0;
    for (let k = 0; k < 3; k++) { const a = c[6 * i + k] - p[k], b = p[k] - c[6 * i + 3 + k], v = a > b ? a : b; if (v > 0) d += v * v; }
    if (d < m * m) m = Math.min(m, aoTriangulo(p, t[i]));
  }
  return m;
}
/** Tiras de triângulos entre anéis de pontos. */
const tiras = (an: Vec3[][]): Tri[] => an.slice(1).flatMap((b, i) => b.slice(1).flatMap((q, j): Tri[] => [[an[i][j], an[i][j + 1], q], [an[i][j], q, b[j]]]));

/** Pele da meia asa em volta de `z`, com a face da fuga, direto das seções de `montarAsa`. */
function peleAsa(p: ParamAsa, z: number, folga: number): Tri[] {
  const s = montarAsa({ ...p, incidencia: 0, vertical: false }).secoes, out: Tri[] = [];
  for (let k = 1; k < s.length; k++) {
    const [a, b] = [s[k - 1], s[k]], de = Math.max(a.z, z - folga), ate = Math.min(b.z, z + folga);
    if (ate <= de) continue;
    const volta = (q: typeof a) => [...[...q.extradorso].reverse(), ...q.intradorso.slice(1), q.extradorso[q.extradorso.length - 1]], [A, B] = [volta(a), volta(b)];
    out.push(...tiras(Array.from({ length: 9 }, (_, i) => { const u = (de + ((ate - de) * i) / 8 - a.z) / (b.z - a.z); return A.map((q, j) => q.map((v, c) => v + (B[j][c] - v) * u) as Vec3); })));
  }
  return out;
}
/** Valores de t para a seção: um ponto a cada 2 mm ou 2° de curva. De t em t igual, a quina quase viva ficaria sem ponto e a pele, para dentro. */
function amostras(f: SuperficieFuselagem, x: number): number[] {
  const s = f.secaoEm(x), N = 4000, p = Array.from({ length: N + 1 }, (_, k) => pontoDaSecao(s, x, k / N, "esquerda")), rumo = (k: number) => Math.atan2(p[k][1] - p[k - 1][1], p[k][2] - p[k - 1][2]), out = [0];
  let u = 0, a = rumo(1);
  for (let k = 1; k <= N; k++) { const g = rumo(k), v = Math.abs(Math.atan2(Math.sin(g - a), Math.cos(g - a))); if (k === N || v > Math.PI / 90 || Math.hypot(...sub(p[k], p[u])) > 2) { out.push(k / N); u = k; a = g; } }
  return out;
}
/** Pele da fuselagem em volta de `x`, com as tampas planas das pontas à parte. */
function peleFus(f: SuperficieFuselagem, x: number, folga: number): Tri[] {
  const de = Math.max(f.x0, x - folga), ate = Math.min(f.x1, x + folga), n = Math.max(8, Math.ceil((ate - de) / 0.4)), ts = amostras(f, x);
  return (["esquerda", "direita"] as const).flatMap((l) => tiras(Array.from({ length: n + 1 }, (_, i) => { const X = de + ((ate - de) * i) / n, s = f.secaoEm(X); return ts.map((t) => pontoDaSecao(s, X, t, l)); })));
}
const faixa = (d: number[]) => ({ min: Math.min(...d), max: Math.max(...d), texto: `${n3(Math.min(...d))} a ${n3(Math.max(...d))}` });
const dentro = ([x, y]: P2, l: P2[]) => { let d = false; l.forEach((a, i) => { const b = l[(i + 1) % l.length]; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) d = !d; }); return d; };

// ---------- casos ----------
const partes = partesDoModelo("convencional"), parte = (n: string) => ({ ...(partes.find((x) => x.nome === n) as ParteAsa), inteira: false }) as unknown as ParamAsa;
const ASA = parte("Asa");
/** a asa do Convencional com outras estações: [posição, corda, recuo, altura, torção] */
const asa = (l: number[][], x: Partial<ParamAsa> = {}): ParamAsa => ({ ...ASA, ...x, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...ASA.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const fus = (secoes: SecaoFuselagem[], x: Partial<FeatureFuselagem> = {}) => ({ id: "f1", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a1", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes", secoes, ...x }) as FeatureFuselagem;
const fCONV = fus((partes.find((x) => x.nome === "Fuselagem") as unknown as { secoes: SecaoFuselagem[] }).secoes), FUS = formaDaFuselagem(fCONV);

const ASAS: [string, ParamAsa][] = [
  ["reta", asa([[0, 200, 0], [500, 200, 0]])],
  ["afilada", ASA],
  ["torcida −6°", asa([[0, 200, 0], [500, 120, 20, 0, -6]])],
  ["enflechada 45°", asa([[0, 200, 0], [500, 120, 500]])],
  ["3 estações, diedro e torção", asa([[0, 220, 0], [250, 180, 40, 10], [500, 90, 130, 60, -4]])],
  ["fuga de 3 mm", asa([[0, 200, 0], [500, 120, 20]], { fugaMinima: 3 })],
];

console.log("--- parede da asa, em 3D (±0,05 mm)");
for (const [nome, p] of ASAS) for (const t of [0.45, 0.9]) {
  const f = formaDaAsa(p), d: number[] = [], entre: number[] = [];
  let sobra = 0, faltou = 0;
  for (const z of [30, 137, 249, 251, 380, 470]) {
    const s = secaoInterna(secaoDaAsa(f, z), t)!, pele = peleAsa(p, z, 6 * t);
    d.push(...[...s.ext, ...s.int].map(([x, y]) => menor([x, y, z], pele)));
    // completo: todo ponto da seção com mais de t até a pele está no oco, fora a ponta fina em que ele acaba
    const volta = [...s.ext, ...[...s.int].reverse()], xs = volta.map((q) => q[0]), [x0, x1] = [Math.min(...xs), Math.max(...xs)], e = secaoDaAsa(f, z), ys = [...e.ext, ...e.int].map((q) => q[1]), [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    for (let i = 0; i < 40; i++) for (let j = 0; j < 14; j++) {
      const q: P2 = [e.ext[0][0] + ((e.ext[e.ext.length - 1][0] - e.ext[0][0]) * (i + 0.5)) / 40, y0 + ((y1 - y0) * (j + 0.5)) / 14];
      if (!dentro(q, [...e.ext, ...[...e.int].reverse()]) || menor([...q, z], pele) < t + 0.05) continue;
      sobra++;
      if (!dentro(q, volta) && q[0] > x0 && q[0] < x1) faltou++;
      if (q[0] <= x0 || (q[0] >= x1 && s.ext[s.ext.length - 1][1] - s.int[s.int.length - 1][1] > VAO_FUGA + 1e-3 && menor([...q, z], pele) > t + 0.2)) faltou++;
    }
  }
  // entre dois anéis a 10 mm, a malha liga em linha reta
  for (const z of [60, 300, 450]) {
    const [a, b] = [z, z + 10].map((q) => secaoInterna(secaoDaAsa(f, q), t)!), pele = peleAsa(p, z + 5, 6 * t);
    for (const l of ["ext", "int"] as const) a[l].forEach((q, i) => { if (i % 3 === 0) entre.push(menor([(q[0] + b[l][i][0]) / 2, (q[1] + b[l][i][1]) / 2, z + 5], pele)); });
  }
  const r = faixa(d), m = faixa(entre);
  verdade(`asa ${nome}, parede ${t}`, r.min >= t - 0.05 && r.max <= t + 0.05, r.texto);
  verdade(`asa ${nome}, parede ${t}: entre anéis a 10 mm`, m.min >= t - 0.05 && m.max <= t + 0.05, m.texto);
  verdade(`asa ${nome}, parede ${t}: nada do miolo ficou cheio`, sobra > 200 && faltou === 0, `${faltou} de ${sobra} pontos`);
}

console.log("--- o que o protótipo das medições errava");
{
  const [p, g] = [ASAS[3][1], ASAS[5][1]], t = 0.9, z = 250;
  const mede = (q: ParamAsa) => { const s = secaoDaAsa(formaDaAsa(q), z), pele = peleAsa(q, z, 6), l = secaoLivre(s.ext, s.int, t, VAO_FUGA, 61); return faixa([...l.ext, ...l.int].map(([x, y]) => menor([x, y, z], pele))); };
  const a = mede(p), b = mede(g);
  verdade("ataque a 45° pelo protótipo: 0,71 da parede", perto(a.min / t, Math.SQRT1_2, 0.03), n3(a.min / t));
  verdade("fuga de 3 mm pelo protótipo: o oco invade a parede da fuga", b.min < 0.5 * t, n3(b.min));
}

/** entre anéis (mm): com 6 a curva do nariz do Aeromodelo já sai da tolerância (0,513 com 0,45 pedido) */
const PASSO = 3;
console.log("--- parede das fuselagens, em 3D (±0,05 mm)");
for (const [nome, ff] of [...MODELOS_FUSELAGEM.map((m) => [m.nome, fus(secoesDoModelo(m.id))] as const), ["Convencional", fCONV] as const]) for (const t of [0.45, 0.9]) {
  const f = formaDaFuselagem(ff), s = superficieFuselagem(ff)!, d: number[] = [], entre: number[] = [], [o0, o1] = [trechosOcos(f, t)[0][0], trechosOcos(f, t).at(-1)![1]];
  for (const u of [0.03, 0.11, 0.24, 0.4, 0.55, 0.72, 0.88, 0.97]) {
    const x = o0 + (o1 - o0) * u, pele = peleFus(s, x, 5 * t);
    // as tampas são planos em x0 e x1
    for (const [z, y] of anelInterno(f, x, t)!) d.push(Math.min(menor([x, y, z], pele), x - s.x0, s.x1 - x));
    if (u < 0.9) { const [a, b] = [x, x + PASSO].map((q) => anelInterno(f, q, t)!), pm = peleFus(s, x + PASSO / 2, 5 * t); a.forEach((q, i) => { if (i % 3 === 0) entre.push(menor([x + PASSO / 2, (q[1] + b[i][1]) / 2, (q[0] + b[i][0]) / 2], pm)); }); }
  }
  const r = faixa(d), m = faixa(entre);
  verdade(`fuselagem ${nome}, parede ${t}`, r.min >= t - 0.05 && r.max <= t + 0.05, r.texto);
  verdade(`fuselagem ${nome}, parede ${t}: entre anéis a ${PASSO} mm`, m.min >= t - 0.05 && m.max <= t + 0.05, m.texto);
}

console.log("--- lugar na peça: incidência, deriva e metade negativa");
for (const [nome, x, lado] of [["incidência 3°", { incidencia: 3 }, 1], ["deriva em pé", { vertical: true }, 1], ["em pé com incidência", { vertical: true, incidencia: -2 }, 1], ["curvas no lado negativo", { incidencia: 3 }, -1]] as [string, Partial<ParamAsa>, 1 | -1][]) {
  const p = { ...ASAS[4][1], ...x }, base = montarAsa(p), g: AsaGuiada | undefined = lado < 0 ? { estacoes: base.estacoes.map((e) => ({ ...e, x: e.x + 7, y: e.y - 3 })), lado, desvio: 0, limite: null, avisos: [] } : undefined;
  const f = formaDaAsa(p, g), m = montarAsa(p, g).secoes;
  const e = Math.max(...m.flatMap((s, k) => [...s.extradorso.map((q, i) => Math.hypot(...sub(q, f.naPeca([...f.ext[k][i], f.z[k]])))), ...s.intradorso.map((q, i) => Math.hypot(...sub(q, f.naPeca([...f.int[k][i], f.z[k]]))))]));
  verdade(nome, e < 1e-9, `erro ${e.toExponential(1)} mm`);
}

// ---------- plano ----------
const G: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 }, TIPOS: TipoEstrutura[] = ["casca", "semimonocoque", "trelica"];
const ed = (x: Partial<EstruturaDaParte> = {}): EstruturaDaParte => ({ ...estruturaDaPartePadrao("p"), ...x }), plano = (f: Forma, x: Partial<EstruturaDaParte> = {}, g: Partial<GeralEstrutura> = {}) => planejarParte({ ...G, ...g }, ed(x), f);
const fASA = formaDaAsa(ASA), dos = <T,>(p: PlanoDaParte, t: string) => p.itens.filter((i) => i.tipo === t) as unknown as T[];
const erroDasPartes = (p: PlanoDaParte, maq: string): string => {
  const m = impressora(maq), f = p.forma, u = p.partes.length;
  for (const [i, q] of p.partes.entries()) {
    if (!perto(q.de, i ? p.partes[i - 1].ate : f.de) || (i === u - 1 && !perto(q.ate, f.ate)) || q.numero !== i + 1) return `parte ${i + 1} não emenda`;
    const alt = q.ate - q.de + (i < u - 1 ? 12 : f.tipo === "asa" ? f.sobra : 0);
    if (!perto(alt, q.altura) || alt > m.alturaMax - 10 + 1e-9) return `parte ${i + 1} com ${n3(alt)} de altura`;
    // gira os pontos aqui, sem usar as medidas do plano
    const c = Math.cos((q.giro * Math.PI) / 180), s = Math.sin((q.giro * Math.PI) / 180), pt = pegada(f, q.de, Math.min(f.ate, q.ate + (i < u - 1 ? 12 : 0))).map(([x, y]) => [x * c - y * s, x * s + y * c]);
    const l = [0, 1].map((k) => Math.max(...pt.map((v) => v[k])) - Math.min(...pt.map((v) => v[k])));
    if (l.some((v, k) => v > m.mesa[k] - 10 + 1e-9 || !perto(v, q.mesa[k]))) return `parte ${i + 1} ocupa ${l.map(n3)}`;
    const cav = p.itens.find((k) => k.tipo === "caverna" && i && Math.abs(k.em - q.de) < 17 - 1e-9);
    if (cav) return `corte a menos de 17 mm de ${cav.id}`;
  }
  return "";
};

console.log("--- aeronave de 1 m nos três tipos e nas duas impressoras (§3.4: 3 e 4 partes, até 232 mm)");
for (const maq of ["bbl-p1s", "acu-k3"]) for (const tipo of TIPOS) for (const [nome, f, n] of [["asa", fASA, 3], ["fuselagem", FUS, 4]] as [string, Forma, number][]) {
  const p = plano(f, {}, { tipoEstrutura: tipo, impressora: maq }), e = erroDasPartes(p, maq);
  verdade(`${maq}, ${tipo}, ${nome}: ${n} partes que cabem`, p.partes.length === n && !e, `${e} maior ${Math.max(...p.partes.map((q) => q.altura)).toFixed(1)}`);
}
{
  const l = espacoUtil(impressora("bbl-p1s")), k = espacoUtil(impressora("acu-k3"));
  verdade("espaço útil: 240 de altura na P1S e 250 na Kobra 3", l.altura === 240 && l.mesa[0] === 246 && k.altura === 250 && k.mesa[0] === 245);
  const meia = asa([[0, 200, 0], [472, 200, 0]]);
  verdade("meia asa de 472 mm: 3 partes na P1S e 2 na Kobra 3", plano(formaDaAsa(meia)).partes.length === 3 && plano(formaDaAsa(meia), {}, { impressora: "acu-k3" }).partes.length === 2);
  const larga = plano(formaDaAsa(asa([[0, 310, 0], [200, 310, 0]])));
  verdade("corda de 310 cabe girada", larga.partes[0].giro > 0 && !erroDasPartes(larga, "bbl-p1s"), `${larga.partes[0].giro}°`);
  recusa("corda de 400 não cabe na mesa", () => plano(formaDaAsa(asa([[0, 400, 0], [200, 400, 0]]))), /não cabe na mesa de 246 mm × 246 mm, nem girada/);
  verdade("mesa: quadrado de 100 numa de 100 sem girar, e 101 em nenhuma", naMesa([[0, 0], [100, 0], [100, 100], [0, 100]], [100, 100])?.giro === 0 && naMesa([[0, 0], [101, 0], [101, 101], [0, 101]], [100, 100]) === null);
  const q = plano(formaDaAsa(asa([[0, 200, 0], [255, 180, 5], [510, 120, 20]])));
  verdade("corte se afasta 17 mm da quebra de painel", q.cortes.every((c) => Math.abs(c - 255) >= 17 - 1e-9), q.cortes.map(n3).join(" "));
}

console.log("--- cortes à mão");
{
  const c = (l: [("mm" | "fracao"), number][]) => l.map(([modo, valor], i) => ({ id: i + 1, modo, valor }));
  const p = plano(fASA, { cortes: c([["fracao", 0.6], ["mm", 150]]) });
  verdade("fração e mm, em qualquer ordem", perto(p.cortes[0], 150) && perto(p.cortes[1], 300) && !erroDasPartes(p, "bbl-p1s"));
  verdade("na fuselagem a marca conta do nariz (x = −200)", perto(posicaoDaMarca({ id: 1, modo: "mm", valor: 200 }, FUS.de, FUS.ate), 0) && perto(posicaoDaMarca({ id: 1, modo: "fracao", valor: 0.5 }, FUS.de, FUS.ate), (FUS.de + FUS.ate) / 2));
  recusa("corte que deixa parte alta demais", () => plano(fASA, { cortes: c([["mm", 250]]) }), /parte 1 de 2 tem 262 mm com a luva.*240 mm/);
  recusa("corte a 10 mm da raiz", () => plano(fASA, { cortes: c([["mm", 10]]) }), /17 mm ou mais das pontas/);
  recusa("cortes a 10 mm um do outro", () => plano(fASA, { cortes: c([["mm", 200], ["mm", 210], ["mm", 350]]) }), /perto demais/);
  const s = plano(fASA, { cortes: c([["mm", 170], ["mm", 335]]) }, { tipoEstrutura: "semimonocoque" });
  verdade("caverna automática sai de perto do corte à mão", dos<Caverna>(s, "caverna").every((k) => s.cortes.every((x) => Math.abs(x - k.em) >= 17 - 1e-9)) && !erroDasPartes(s, "bbl-p1s"));
  verdade("afastar: perto do ideal, empate para a frente, sem lugar", afastar(50, [50], 17, 0, 100) === 67 && afastar(50, [45], 17, 0, 100) === 62 && afastar(50, [50], 60, 0, 100) === null);
  recusa("sem lugar para cortar", () => cortar(fASA, { mesa: [246, 246], altura: 240 }, Array.from({ length: 50 }, (_, i) => i * 10)), /Não há lugar para os cortes/);
}

console.log("--- seção fina, ponta e corda");
{
  const fina = formaDaAsa(asa([[0, 200, 0], [500, 8, 100]], { fugaMinima: 0.3 })), p = plano(fina), fim = p.ocos[0][1];
  verdade("ponta fina: oco acaba onde não cabe mais, com aviso", p.ocos.length === 1 && fim < 499 && cabeOco(fina, fim - 0.1, 0.45) && !cabeOco(fina, fim + 0.1, 0.45) && p.avisos.some((a) => /últimos .* maciços/.test(a)), n3(fim));
  recusa("asa toda fina", () => plano(formaDaAsa(asa([[0, 8, 0], [100, 8, 0]], { fugaMinima: 0.3 })), {}, { paredes: 3 }), /Não cabe oco com parede de 1,35 mm/);
  recusa("semimonocoque em ponta fina oferece a casca", () => plano(formaDaAsa(asa([[0, 200, 0], [500, 40, 50]])), { altura: 2 }, { tipoEstrutura: "semimonocoque" }), /a ponta tem 5,02 mm de altura.*casca com reforço/, true);
  const r = formaDaAsa({ ...ASA, ponta: "arredondada" }), q = plano(r);
  verdade("ponta arredondada: conta na altura da última parte, com aviso", r.sobra > 1 && perto(q.partes.at(-1)!.altura, q.partes.at(-1)!.ate - q.partes.at(-1)!.de + r.sobra) && q.avisos.some((a) => /arredondada.*maciça/.test(a)), n3(r.sobra));
  const k = formaDaAsa(asa([[0, 120, 0], [250, 200, -20], [500, 90, 30]])), [u] = trechosOcos(k, 0.45);
  verdade("corda que cresce e diminui: oca de ponta a ponta e dividida", u[0] === 0 && u[1] === 500 && !erroDasPartes(plano(k), "bbl-p1s"));
  verdade("fuselagem: maciça só nas tampas", perto(trechosOcos(FUS, 0.45)[0][0], FUS.de + 0.45, 1e-3) && perto(trechosOcos(FUS, 0.45)[0][1], FUS.ate - 0.45, 1e-3));
  recusa("fora da asa", () => secaoDaAsa(fASA, 501), /já está fora da asa/);
}

console.log("--- semimonocoque na cauda: aceito com passo 60 e 80");
for (const nome of ["Estabilizador", "Deriva"]) for (const passo of [60, 80]) {
  const f = formaDaAsa(parte(nome)), p = plano(f, { passo }, { tipoEstrutura: "semimonocoque" });
  verdade(`${nome}, passo ${passo}`, dos(p, "caverna").length > 0 && cabeOco(f, f.ate, 0.45 + dos<Caverna>(p, "caverna")[0].altura) && !cabeOco(f, f.ate, 0.45 + 2.5) && p.avisos.some((a) => /reforçadores de cima e de baixo se encontram/.test(a)));
}
verdade("na asa de 1 m os reforçadores não se encontram", !plano(fASA, {}, { tipoEstrutura: "semimonocoque" }).avisos.some((a) => /se encontram/.test(a)));

console.log("--- reforços");
{
  const p = plano(fASA), nv = dos<Nervura>(p, "nervura"), xs = (z: number) => { const s = secaoDaAsa(fASA, z), x = [...s.ext, ...s.int].map((q) => q[0]); return [Math.min(...x), Math.max(...x)]; };
  // amostra: a placa está dentro da planta exatamente no trecho dito
  const ruim = nv.filter((n) => Array.from({ length: 501 }, (_, z) => z).some((z) => { const x = n.x0 + n.sentido * (z - n.em), [a, b] = xs(z), d = x > a + 0.01 && x < b - 0.01; return d !== (z > n.trecho[0] && z < n.trecho[1]) && Math.min(Math.abs(z - n.trecho[0]), Math.abs(z - n.trecho[1])) > 1; }));
  verdade("nervuras cruzadas a cada 80 mm, dentro da planta no trecho dito", nv.length > 12 && !ruim.length && nv.every((n) => perto(n.em % 80, 0)) && new Set(nv.map((n) => n.id)).size === nv.length, `${nv.length} nervuras ${ruim.map((n) => n.id)}`);
  const maior = dos<Nervura>(plano(formaDaAsa(asa([[0, 200, 0], [600, 120, 20]]))), "nervura");
  verdade("asa mais comprida: as que existiam guardam nome e lugar", nv.every((n) => maior.some((m) => m.id === n.id && perto(m.em, n.em))) && maior.length > nv.length);
  const s = plano(fASA, {}, { tipoEstrutura: "semimonocoque" }), cs = dos<Caverna>(s, "caverna"), w = paredeAoLongo(0.45, cs), c = cs[0];
  verdade("cavernas da asa: 5 com 3 % da corda da ponta", cs.length === 5 && perto(c.altura, 3.6, 0.01), cs.map((k) => k.em.toFixed(1)).join(" "));
  const b = c.espessura / 2, r = 1.4 * c.altura;
  verdade("parede em rampa de 1,4 × a altura", perto(w.em(c.em), 0.45 + c.altura) && perto(w.em(c.em + b), 0.45 + c.altura) && perto(w.em(c.em + b + r / 2), 0.45 + c.altura / 2) && perto(w.em(c.em - b - r), 0.45) && w.quebras.length === 20);
  const fs = plano(FUS, {}, { tipoEstrutura: "semimonocoque" });
  verdade("fuselagem: 9 cavernas (§3.3) menos as que não cabem, com aviso, e 8 reforçadores", dos(fs, "caverna").length + fs.avisos.filter((a) => /Ficou de fora/.test(a)).length === 9 && dos(fs, "reforcador").length === 8, `${dos(fs, "caverna").length} cavernas`);
  const t = plano(FUS, {}, { tipoEstrutura: "trelica" }), jan = dos<Janela>(t, "janela"), qd = dos<Quadro>(t, "quadro");
  verdade("treliça: quadro nas duas pontas de cada parte e janelas entre eles", t.partes.every((q) => qd.some((k) => perto(k.de, q.de)) && qd.some((k) => perto(k.ate, q.ate))) && jan.length === 8 && jan.every((j) => t.partes.some((q) => j.de >= q.de + 4 - 1e-9 && j.ate <= q.ate - 4 + 1e-9)));
  // barra entre dois losangos vizinhos, medida na perpendicular
  const [a, h] = [20, 18], n = [h, a].map((v) => v / Math.hypot(a, h)), m = jan[0].meia, barra = a * n[0] + h * n[1] - 2 * m[0] * n[0];
  verdade("barra de 3 mm a menos de 45° da vertical", perto(barra, 3) && (Math.atan2(h, a) * 180) / Math.PI < 45, n3(barra));
}

console.log("--- tubo");
{
  const p = plano(fASA, { tubos: [tuboPadrao(1, 8)] }), t = p.tubos[0], pele = [0, 100, 200, 300, 400, 500].map((z) => peleAsa(ASA, z, 12)).flat(), R = t.furo / 2;
  const d = [2, 100, 200, 300, 400, 498].flatMap((z) => Array.from({ length: 48 }, (_, i) => { const u = (z - t.de[2]) / (t.ate[2] - t.de[2]), a = (i * Math.PI) / 24; return menor([t.de[0] + (t.ate[0] - t.de[0]) * u + R * Math.cos(a), t.de[1] + (t.ate[1] - t.de[1]) * u + R * Math.sin(a), z], pele); }));
  verdade("Ø8 cabe na asa de 1 m e o furo fica a uma parede ou mais da pele", Math.min(...d) >= 0.45 && Math.abs(Math.min(...d) - t.pele) < 0.3, `medido ${n3(Math.min(...d))}, dito ${n3(t.pele)}`);
  verdade("furo 8,2 e luva 9,1", perto(t.furo, 8.2) && perto(t.luva, 9.1));
  for (const n of ["Estabilizador", "Deriva"]) verdade(`Ø4 cabe: ${n} (§3.5)`, plano(formaDaAsa(parte(n)), { tubos: [tuboPadrao(1, 4)] }).tubos.length === 1);
  let m = ""; try { plano(fASA, { tubos: [tuboPadrao(1, 14)] }); } catch (e) { m = (e as Error).message; }
  const ate = Number(/cabe até (\d+) %/.exec(m)?.[1]);
  verdade("Ø14 não cabe inteiro, e o alcance sugerido cabe", ate > 0 && plano(fASA, { tubos: [{ ...tuboPadrao(1, 14), ate }] }).tubos.length === 1, m);
  recusa("Ø30 nem na raiz", () => plano(fASA, { tubos: [tuboPadrao(1, 30)] }), /nem na raiz/);
  recusa("dois tubos no mesmo lugar", () => plano(fASA, { tubos: [tuboPadrao(1, 6), { ...tuboPadrao(2, 6), corda: 33 }] }), /se encontram/);
  recusa("tubo na fuselagem", () => plano(FUS, { tubos: [tuboPadrao(1, 6)] }), /só vale para asa/);
}

console.log("--- mudança à mão, órfãos e falha isolada (§6, 7 e 8)");
{
  const semi = { tipoEstrutura: "semimonocoque" as const }, itens = [{ id: "caverna:2", em: { id: 1, modo: "mm" as const, valor: 190 } }, { id: "caverna:3", suprimido: true }, { id: "caverna:5", espessura: 1.5 }];
  const antes = plano(fASA, { itens }, semi), depois = plano(formaDaAsa(asa([[0, 200, 0], [300, 120, 20]])), { itens }, semi), em = (p: PlanoDaParte, id: string) => dos<Caverna>(p, "caverna").find((c) => c.id === id);
  verdade("mover, suprimir e engrossar", em(antes, "caverna:2")?.em === 190 && !em(antes, "caverna:3") && em(antes, "caverna:5")?.espessura === 1.5 && !antes.avisos.some((a) => /não existe/.test(a)));
  verdade("asa mais curta: a mudança que sobrou vale e a órfã vira aviso", em(depois, "caverna:2")?.em === 190 && depois.avisos.filter((a) => /não existe/.test(a)).length === 1 && depois.avisos.some((a) => /"caverna:5"/.test(a)));
  const f = plano(fASA, { itens: [{ id: "caverna:2", em: { id: 1, modo: "fracao", valor: 0.4 } }] }, semi);
  verdade("posição em fração acompanha a forma", perto(em(f, "caverna:2")!.em, 200));
  verdade("trocar de tipo deixa as mudanças do outro como órfãs", plano(fASA, { itens }).avisos.filter((a) => /não existe/.test(a)).length === 3);
  recusa("cavernas encostadas", () => plano(fASA, { itens: [{ id: "caverna:2", em: { id: 1, modo: "mm", valor: 90 } }] }, semi), /rampas se encontram/);
  recusa("caverna fora da asa", () => plano(fASA, { itens: [{ id: "caverna:2", em: { id: 1, modo: "mm", valor: 900 } }] }, semi), /sai da parte/);
  const comMovel = (tipo: string) => ({ ...ASA, superficies: [{ id: 1, tipo, de: 100, ate: 200, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario" }] }) as unknown as ParamAsa;
  const r = planejarEstrutura({ ...G, partes: [ed({ parte: "asa" }), ed({ parte: "sumiu" }), ed({ parte: "cauda", passo: 3 })] }, [
    { id: "asa", forma: () => fASA }, { id: "quebrada", forma: () => { throw new Error("esboço perdido"); } }, { id: "fus", forma: () => FUS }, { id: "cauda", forma: () => formaDaAsa(parte("Deriva")) },
    { id: "fenda", forma: () => formaDaAsa(comMovel("flapFenda")) }, { id: "movel", forma: () => formaDaAsa(comMovel("aileron")) }]);
  verdade("uma falha não derruba as outras", r.planos.map((p) => p.parte).join() === "asa,fus,movel" && r.falhas.map((x) => x.parte).join() === "quebrada,cauda,fenda,sumiu", r.falhas.map((x) => x.motivo).join(" | "));
  const f2 = r.planos.find((p) => p.parte === "movel")?.forma as FormaAsa | undefined;
  verdade("asa com aileron tem plano, com a móvel na forma; a fenda é recusada pelo motivo dela", f2?.moveis?.length === 1 && Math.abs(f2.moveis[0].vao[0] - 100) < 5 && Math.abs(f2.moveis[0].vao[1] - 200) < 5 && /só para superfície articulada/.test(r.falhas[2].motivo), `${f2?.moveis?.map((m) => m.vao.join(" a "))}; ${r.falhas[2].motivo}`);
}

console.log("--- o que a E1 recusa");
recusa("winglet", () => formaDaAsa({ ...ASA, winglet: {} } as unknown as ParamAsa), /winglet/);
recusa("suave com 3 estações", () => formaDaAsa({ ...ASAS[4][1], transicao: "suave" }), /transição suave/);
recusa("fuselagem por extrusão", () => formaDaFuselagem(fus([], { modo: "extrusao" } as unknown as Partial<FeatureFuselagem>)), /extrusão/);
recusa("impressora desconhecida", () => plano(fASA, {}, { impressora: "x" }), /desconhecida/);
recusa("4 filetes", () => plano(fASA, {}, { paredes: 4 as 3 }), /1, 2 ou 3 filetes/);
{
  const p = plano(fASA, { aberturas: [{ id: 1, em: { id: 1, modo: "mm", valor: 50 }, lado: "cima", forma: "circulo", comprimento: 10, largura: 10, reforco: 1 }] });
  verdade("avisos: um filete pede largura variável; abertura ainda não é gerada", p.avisos.some((a) => /largura variável/.test(a)) && p.avisos.some((a) => /abertura ainda não/.test(a)));
  verdade("dois filetes: parede de 0,9 e sem aviso", plano(fASA, {}, { paredes: 2 }).parede === 0.9 && !plano(fASA, {}, { paredes: 2 }).avisos.length);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
