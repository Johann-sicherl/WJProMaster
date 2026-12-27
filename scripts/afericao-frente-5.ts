// Aferição da frente 5 (geometria e massa do WJCAD): app contra solução fechada ou quadratura própria.
// Casos, referências e tolerâncias: docs/global/afericao/frente-5.md. Roda o worker real do kernel (src/kernel/worker.ts).
//   tsx scripts/afericao-frente-5.ts          → falha só se um caso aprovado deixar de passar
//   tsx scripts/afericao-frente-5.ts --tabela → tabela em Markdown, com todos
import { createRequire, registerHooks } from "node:module";
import { drawCircle, drawEllipse, draw, getOC, makeBox, makeCylinder, makeSphere, type Shape3D } from "replicad";
import { partesDoModelo } from "../src/aeronave/modelos";
import { carenagensQueFaltam } from "../src/aeronave/juncoes";
import { interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { criarAerofolio } from "../src/esboco/aerofolio";
import * as op from "../src/esboco/operacoes";
import { massa, medir, propriedadesSecao, type PropriedadesMassa } from "../src/kernel/avaliar";
import { cortarSolido, unirSolidos } from "../src/kernel/booleanas";
import { assinaturaAresta, assinaturaFace, listarTopo } from "../src/kernel/topologia";
import { massaDaMontagem } from "../src/montagem/modelo";
import { novaFeature, novoEsboco, novoId, paraBase64, type Feature, type FeatureEsboco, type Referencia, type Vec3 } from "../src/model";

/** Casos que reprovaram na aferição (erros do app ainda não corrigidos): aparecem na tabela, não derrubam o teste. */
const REPROVADOS = new Set<string>([
  "1.8", "1.13", "1.17", "1.18", "5.2b",
]);

// ---------- worker real no Node ----------
const req = createRequire(import.meta.url), g = globalThis as any; // eslint-disable-line @typescript-eslint/no-explicit-any
registerHooks({
  resolve: (s, c, n) => (s.endsWith("?url")
    ? { url: `data:text/javascript,${encodeURIComponent(`export default ${JSON.stringify(req.resolve(s.slice(0, -4)))}`)}`, format: "module", shortCircuit: true }
    : n(s, c)),
});
const respostas: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
g.self = g;
g.postMessage = (r: unknown) => respostas.push(r);
g.addEventListener = () => {};
const { solidosComponentes } = await import("../src/kernel/worker");
let seq = 0;
/** Um pedido ao worker; `erro` traz a mensagem quando ele recusa. */
async function pedir(p: object): Promise<{ dados?: any; erro?: string }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  respostas.length = 0;
  await g.onmessage({ data: { ...p, seq: ++seq } });
  const r = respostas.find((x) => x.tipo === "resposta" || x.tipo === "erro" || x.tipo === "regenerado");
  return r?.tipo === "erro" ? { erro: r.mensagem } : { dados: r?.dados ?? r?.resultado };
}
await pedir({ tipo: "verificar" }); // espera o kernel

// ---------- registro ----------
interface Linha { id: string; caso: string; app: string; ref: string; dif: string; tol: string; ok: boolean }
const linhas: Linha[] = [];
const fmt = (v: number) => (Number.isFinite(v) ? (Math.abs(v) >= 1e5 ? v.toFixed(1) : String(Number(v.toPrecision(7)))) : "não informado");
/** tolerância em % da referência */
const rel = (id: string, caso: string, app: number, ref: number, tol: number, escala = Math.abs(ref)) => {
  const d = (100 * (app - ref)) / escala;
  linhas.push({ id, caso, app: fmt(app), ref: fmt(ref), dif: Number.isFinite(d) ? `${d.toFixed(5)} %` : "—", tol: `${tol} %`, ok: Math.abs(d) <= tol });
};
/** tolerância absoluta, na unidade do caso */
const abs = (id: string, caso: string, app: number, ref: number, tol: number, un: string) =>
  linhas.push({ id, caso, app: Number.isFinite(app) ? `${fmt(app)} ${un}` : "não informado", ref: `${fmt(ref)} ${un}`, dif: Number.isFinite(app) ? (app - ref).toFixed(5) : "—", tol: `${tol} ${un}`, ok: Math.abs(app - ref) <= tol });
const fato = (id: string, caso: string, app: string, ref: string, ok: boolean) => linhas.push({ id, caso, app, ref, dif: "—", tol: "exato", ok });

// tolerâncias (motivos no documento)
const T_FECHADO = 0.001, T_MM = 0.0006, T_GRAU = 0.006, T_LIVRE = 0.1, T_W = 0.5;

// ---------- formas ----------
const Z: Vec3 = [0, 0, 1], PI = Math.PI;
const cx = (a: Vec3, b: Vec3) => makeBox(a, b) as unknown as Shape3D;
const cil = (r: number, h: number, p: Vec3 = [0, 0, 0], d: Vec3 = Z) => makeCylinder(r, h, p, d) as unknown as Shape3D;
const esf = (r: number, p: Vec3 = [0, 0, 0]) => makeSphere(r).translate(p) as unknown as Shape3D;
const girar = (ps: [number, number][]) => {
  const c = draw(ps[0]);
  for (const p of ps.slice(1)) c.lineTo(p);
  return (c.close().sketchOnPlane("XZ") as any).revolve() as Shape3D; // eslint-disable-line @typescript-eslint/no-explicit-any
};
const toro = (R: number, r: number) => (drawCircle(r).translate(R, 0).sketchOnPlane("XZ") as any).revolve() as Shape3D; // eslint-disable-line @typescript-eslint/no-explicit-any
const faces = (s: Shape3D) => listarTopo(s, "face") as any[]; // eslint-disable-line @typescript-eslint/no-explicit-any
const arestas = (s: Shape3D) => listarTopo(s, "aresta") as any[]; // eslint-disable-line @typescript-eslint/no-explicit-any
type F = ReturnType<typeof assinaturaFace>;
type A = ReturnType<typeof assinaturaAresta>;
const face = (s: Shape3D, q: (f: F) => boolean): Referencia => ({ tipo: "face", ass: faces(s).map((f) => assinaturaFace(f)).find(q)! });
const aresta = (s: Shape3D, q: (a: A) => boolean): Referencia => ({ tipo: "aresta", ass: arestas(s).map((e) => assinaturaAresta(e)).find(q)! });
const ponto = (p: Vec3): Referencia => ({ tipo: "vertice", p });
const perto = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const normal = (f: F, n: Vec3) => !!f.normal && f.normal.every((x, i) => Math.abs(x - n[i]) < 1e-6);
/** número da linha do Medir com este rótulo (como aparece na tela, pt-BR) */
function lido(s: Shape3D | null, a: Referencia, b: Referencia, rotulo: string): number {
  const v = medir(s, [a, b]).linhas.find((l) => l.rotulo === rotulo)?.valor;
  return v ? Number(v.replace(/ mm|°/g, "").replace(/\./g, "").replace(",", ".")) : NaN;
}

// ---------- NACA de 4 dígitos, fórmula própria (bordo de fuga aberto), independente de src/aerofolios ----------
function naca(cod: string, c: number, n = 20000): [number, number][] {
  const m = Number(cod[0]) / 100, p = Number(cod[1]) / 10, t = Number(cod.slice(2)) / 100;
  const cima: [number, number][] = [], baixo: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos((PI * i) / n)) / 2;
    const e = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = !m ? 0 : x < p ? (m / p ** 2) * (2 * p * x - x * x) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x);
    const th = !m ? 0 : Math.atan(x < p ? ((2 * m) / p ** 2) * (p - x) : ((2 * m) / (1 - p) ** 2) * (p - x));
    cima.push([c * (x - e * Math.sin(th)), c * (yc + e * Math.cos(th))]);
    baixo.push([c * (x + e * Math.sin(th)), c * (yc - e * Math.cos(th))]);
  }
  return [...baixo, ...cima.reverse()]; // anti-horário a partir do bordo de ataque
}
const seg = (p: [number, number][]) => p.map((a, i) => [a, p[(i + 1) % p.length]] as const);
const perimetro = (p: [number, number][]) => seg(p).reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
function poligono(p: [number, number][]) {
  let S = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
  for (const [[x0, y0], [x1, y1]] of seg(p)) {
    const k = x0 * y1 - x1 * y0;
    S += k / 2; sx += (k * (x0 + x1)) / 6; sy += (k * (y0 + y1)) / 6;
    xx += (k * (x0 * x0 + x0 * x1 + x1 * x1)) / 12; yy += (k * (y0 * y0 + y0 * y1 + y1 * y1)) / 12;
    xy += (k * (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0)) / 24;
  }
  const gx = sx / S, gy = sy / S;
  return { S, gx, gy, xx: xx - S * gx * gx, yy: yy - S * gy * gy, xy: xy - S * gx * gy };
}
/** recorte do polígono pela faixa x0 ≤ x ≤ x1 */
function faixa(p: [number, number][], x0: number, x1: number) {
  for (const [lim, s] of [[x0, 1], [x1, -1]]) p = seg(p).flatMap(([a, b]) => {
    const da = s * (a[0] - lim), db = s * (b[0] - lim), k = da / (da - db);
    return [...(da >= 0 ? [a] : []), ...(da * db < 0 ? [[a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])] as [number, number]] : [])];
  });
  return p;
}

// ---------- recursos do app ----------
const nf = (tipo: Parameters<typeof novaFeature>[0], x: object) => ({ ...novaFeature(tipo, 1), ...x }) as Feature;
const esboco = (z = 0) => novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: z });
function perfil(cod: string, corda: number, z = 0, metade = false) {
  interpretarNaca(cod);
  const e = esboco(z), n = criarAerofolio({ x: 0, y: 0 }, { x: corda, y: 0 }, perfilNaca(cod, "aberto"), novoId, { fugaMinima: 0, ...(metade && { metade }) });
  e.pontos.push(...n.pontos);
  e.geos.push(...n.geos);
  return e;
}
function circulo(x: number, y: number, r: number, z = 0) {
  const e = esboco(z);
  op.circulo(e, op.ponto(e, { x, y }), r);
  return e;
}
const extrusao = (e: FeatureEsboco, d: number, x: object = {}) => nf("extrusao", { esboco: e.id, profundidade: d, distancia: d, ...x });
const IDT = { pos: [0, 0, 0] as Vec3, rot: [0, 0, 0, 1] as [number, number, number, number] };
const em = (pos: Vec3, eixo: Vec3 = Z, graus = 0) => {
  const a = (graus * PI) / 360, n = Math.hypot(...eixo), s = Math.sin(a) / n;
  return { pos, rot: [eixo[0] * s, eixo[1] * s, eixo[2] * s, Math.cos(a)] as [number, number, number, number] };
};
/** componente calculado pelo worker, como a Montagem faz */
async function componente(chave: string, features: Feature[]) {
  const r = await pedir({ tipo: "componente", chave, features });
  if (r.erro || r.dados.erros.length) throw new Error(`${chave}: ${r.erro ?? r.dados.erros.map((e: { mensagem: string }) => e.mensagem).join("; ")}`);
  return r.dados;
}
async function interferencia(a: string, b: string, ta = IDT, tb = IDT) {
  return pedir({ tipo: "interferencia", itens: [{ comp: "A", chave: a, t: ta }, { comp: "B", chave: b, t: tb }] });
}

// ================= S1 e S5b: interferência =================
{
  const G = solidosComponentes;
  G.set("cubo", cx([0, 0, 0], [20, 20, 20])); G.set("esfera", esf(20)); G.set("cil", cil(10, 60, [0, 0, -30])); G.set("cil20", cil(20, 30));
  G.set("cil10", cil(10, 30)); G.set("toro", toro(40, 10)); G.set("cone", girar([[0, 0], [30, 0], [0, 60]]));
  G.set("eixo", cil(5.01, 20)); G.set("cubo com furo", cortarSolido(cx([-15, -15, 0], [15, 15, 20]), cil(5, 20)));
  const e = perfil("0009", 100); await componente("asa", [e, extrusao(e, 50)]);
  const V = poligono(naca("0009", 100)).S * 50;
  const pares: [string, string, string, typeof IDT, number, number][] = [
    ["cubos de 20 mm sobrepostos em 10×10×10", "cubo", "cubo", em([10, 10, 10]), 1000, T_FECHADO],
    ["cubo repetido no mesmo lugar", "cubo", "cubo", IDT, 8000, T_FECHADO],
    ["cubo repetido a 0,00001 mm", "cubo", "cubo", em([1e-5, 1e-5, 1e-5]), 8000, T_FECHADO],
    ["cilindro repetido no mesmo lugar", "cil", "cil", IDT, PI * 6000, T_FECHADO],
    ["cilindros Ø20 em cruz a 90°", "cil", "cil", em([0, 0, 0], [1, 0, 0], 90), 16000 / 3, T_FECHADO],
    ["cilindros coaxiais, 10 mm em comum", "cil", "cil", em([0, 0, 50]), PI * 1000, T_FECHADO],
    ["cilindro Ø20 tangente por dentro de Ø40", "cil20", "cil10", em([10, 0, 0]), PI * 3000, T_FECHADO],
    ["esferas R20 a 10 mm (lente)", "esfera", "esfera", em([10, 0, 0]), (PI * 90 * 30 ** 2) / 12, T_FECHADO],
    ["esfera repetida, girada 30°", "esfera", "esfera", em([0, 0, 0], [1, 0, 0], 30), (4 / 3) * PI * 8000, T_FECHADO],
    ["toro repetido, girado 37° no eixo", "toro", "toro", em([0, 0, 0], Z, 37), 2 * PI * PI * 4000, T_FECHADO],
    ["cone repetido, girado 45° no eixo", "cone", "cone", em([0, 0, 0], Z, 45), PI * 900 * 20, T_FECHADO],
    ["eixo Ø10,02 em furo Ø10", "eixo", "cubo com furo", IDT, PI * (5.01 ** 2 - 25) * 20, T_LIVRE],
    ["asa NACA 0009 repetida no mesmo lugar", "asa", "asa", IDT, V, T_LIVRE],
    ["asa NACA 0009 repetida a 0,001 mm", "asa", "asa", em([0, 0.001, 0]), V, T_LIVRE],
  ];
  let i = 0;
  for (const [nome, a, b, t, ref, tol] of pares) {
    const r = await interferencia(a, b, IDT, t);
    rel(`1.${++i}`, `Interferência: ${nome} [mm³]`, r.dados?.[0]?.volume ?? NaN, ref, tol);
  }
  const enc = await interferencia("cubo", "cubo", IDT, em([20, 0, 0]));
  fato(`1.${++i}`, "Interferência: cubos só encostados", `${enc.dados?.length} par(es)`, "0 par(es)", enc.dados?.length === 0);
  // falha do booleano provocada: o construtor do comum lança, como o kernel faz numa forma que não aceita
  const O = getOC() as any, original = O.BRepAlgoAPI_Common; // eslint-disable-line @typescript-eslint/no-explicit-any
  O.BRepAlgoAPI_Common = function () { throw new Error("falha provocada"); };
  const f = await interferencia("cubo", "cubo", IDT, em([10, 10, 10]));
  O.BRepAlgoAPI_Common = original;
  const calado = !f.erro && Array.isArray(f.dados) && !f.dados.length;
  fato(`1.${++i}`, "Interferência: booleano do par falha (provocado; comum real 1000 mm³)", calado ? "lista vazia, sem aviso" : JSON.stringify(f), "par marcado como não verificado", !calado);
  // acrescentados depois da primeira rodada (ver §4 do documento), nas mesmas tolerâncias
  G.set("esfera15", esf(15));
  const n = await interferencia("esfera", "esfera15", IDT, em([20, -15, 0]));
  rel(`1.${++i}`, "Interferência: esferas R20 e R15, a segunda em (20; −15; 0) [mm³]", n.dados?.[0]?.volume ?? NaN, (PI * 100 * (625 + 750 - 675 + 1000 + 1800 - 1200)) / 300, T_FECHADO);
  rel(`1.${++i}`, "Corte: esfera R20 menos outra igual em (−10; 0; 0) [mm³]", massa(cortarSolido(esf(20), esf(20, [-10, 0, 0]))).volume, (4 / 3) * PI * 8000 - (PI * 90 * 900) / 12, T_FECHADO);
}

// ================= S2: ângulos do Medir =================
{
  // cunha: base no plano z = 0, rampa a 30° subindo em x; lados em y = 0 e y = 20
  const h = 60 * Math.tan(PI / 6);
  const s = (draw([0, 0]).lineTo([60, 0]).lineTo([60, h]).close().sketchOnPlane("XZ") as any).extrude(20) as Shape3D; // eslint-disable-line @typescript-eslint/no-explicit-any
  const base = face(s, (f) => normal(f, [0, 0, -1])), fundo = face(s, (f) => normal(f, [1, 0, 0])), rampa = face(s, (f) => !!f.normal && f.normal[2] > 0.5);
  const dir = (a: A, d: Vec3) => { const v = [0, 1, 2].map((k) => a.b[k] - a.a[k]), n = Math.hypot(...v); return a.geom === "linha" && perto(Math.abs(v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / n, 1); };
  const ax = aresta(s, (a) => dir(a, [1, 0, 0])), az = aresta(s, (a) => dir(a, Z)), ar = aresta(s, (a) => dir(a, [Math.cos(PI / 6), 0, 0.5]));
  abs("2.1", "Ângulo face × aresta paralela a ela", lido(s, base, ax, "Ângulo"), 0, T_GRAU, "°");
  abs("2.2", "Ângulo face × aresta perpendicular", lido(s, base, az, "Ângulo"), 90, T_GRAU, "°");
  abs("2.3", "Ângulo face da base × aresta da rampa de 30°", lido(s, base, ar, "Ângulo"), 30, T_GRAU, "°");
  abs("2.4", "Ângulo base × rampa de 30° (faces)", lido(s, base, rampa, "Ângulo"), 30, T_GRAU, "°");
  abs("2.5", "Ângulo fundo vertical × rampa (faces)", lido(s, fundo, rampa, "Ângulo"), 60, T_GRAU, "°");
  abs("2.6", "Ângulo aresta × aresta, 30°", lido(s, ax, ar, "Ângulo"), 30, T_GRAU, "°");
}

// ================= S3: centro a centro =================
{
  const eixoZ = (x: number) => (f: F) => f.geom === "cilindro" && perto(f.pontoEixo![0], x);
  const placa = (furos: Shape3D[]) => furos.reduce((s, f) => cortarSolido(s, f), cx([-20, -20, 0], [60, 20, 40]));
  const mesma = placa([cil(5, 15), cil(5, 15, [30, 0, 0])]), opostas = placa([cil(5, 15), cil(5, 15, [30, 0, 40], [0, 0, -1])]);
  abs("3.1", "Centro a centro: dois furos da mesma face, entre eixos 30", lido(mesma, face(mesma, eixoZ(0)), face(mesma, eixoZ(30)), "Centro a centro"), 30, T_MM, "mm");
  abs("3.2", "Centro a centro: furos cegos de faces opostas (placa de 40), entre eixos 30", lido(opostas, face(opostas, eixoZ(0)), face(opostas, eixoZ(30)), "Centro a centro"), 30, T_MM, "mm");
  // o mesmo pelos recursos do app: ressalto Ø10 no plano z = 0 e outro Ø10 no plano z = 25, corpos separados
  const a = circulo(0, 0, 5), b = circulo(30, 0, 5, 25);
  const r = await pedir({ tipo: "regenerar", features: [a, extrusao(a, 50), b, extrusao(b, 10, { mesclar: false })] });
  // uma face de cada pino (o corpo separado sai com o cilindro em duas metades)
  const fs = [0, 30].map((x) => (r.dados.topologia.faces as F[]).find(eixoZ(x))!);
  const m = (await pedir({ tipo: "medir", refs: fs.map((ass) => ({ tipo: "face", ass })) })).dados.linhas.find((l: { rotulo: string }) => l.rotulo === "Centro a centro")?.valor;
  abs("3.3", "Centro a centro: dois pinos por Extrusão, esboços em z = 0 e z = 25, entre eixos 30", Number(m.replace(" mm", "").replace(",", ".")), 30, T_MM, "mm");
  const degrau = unirSolidos(cil(10, 20), cil(5, 30, [0, 0, 20]));
  const cilr = (x: number) => (f: F) => f.geom === "cilindro" && perto(f.raio!, x);
  abs("3.4", "Centro a centro: dois diâmetros do mesmo eixo (coaxiais)", lido(degrau, face(degrau, cilr(10)), face(degrau, cilr(5)), "Centro a centro"), 0, T_MM, "mm");
  const circ = (x: number, z: number) => (e: A) => e.geom === "circulo" && perto(e.centro![0], x) && perto(e.centro![2], z);
  abs("3.5", "Centro a centro: bordas circulares na mesma face", lido(mesma, aresta(mesma, circ(0, 0)), aresta(mesma, circ(30, 0)), "Centro a centro"), 30, T_MM, "mm");
  abs("3.6", "Centro a centro: bordas circulares em faces opostas (distância no espaço, 30 e 40)", lido(opostas, aresta(opostas, circ(0, 0)), aresta(opostas, circ(30, 40)), "Centro a centro"), 50, T_MM, "mm");
  const cupula = cortarSolido(esf(20), cx([-30, -30, -30], [30, 30, 0]));
  abs("3.7", "Centro a centro: meia esfera R20 na origem × ponto (100; 0; 0)", lido(cupula, face(cupula, (f) => f.geom === "esfera"), ponto([100, 0, 0]), "Centro a centro"), 100, T_MM, "mm");
  // cilindro com o que não é cilindro: a distância é ao eixo (reta sem fim), sem o desvio ao longo dele; nas duas ordens de toque
  const misto = (inclinado: number) => [
    cil(5, 20), esf(5, [0, 40, 70]),
    (girar([[0, 0], [10, 0], [5, 20], [0, 20]]) as any).rotate(inclinado, [0, 0, 0], [0, 1, 0]).translate([30, 0, 50]) as Shape3D, // eslint-disable-line @typescript-eslint/no-explicit-any
  ].reduce((x, y) => unirSolidos(x, y));
  const reto = misto(0), torto = misto(90), tipo = (s: Shape3D, x: string) => face(s, (f) => f.geom === x);
  const pares: [string, Shape3D, Referencia, string, number][] = [
    ["ponto (30; 40; 70)", reto, ponto([30, 40, 70]), "Centro a centro", 50],
    ["ponto sobre o eixo, 70 acima", reto, ponto([0, 0, 70]), "Centro a centro", 0],
    ["borda circular com centro em (30; 0; 70)", reto, aresta(reto, circ(30, 70)), "Centro a centro", 30],
    ["esfera com centro em (0; 40; 70)", reto, tipo(reto, "esfera"), "Centro a centro", 40],
    ["cone de eixo paralelo a 30, 50 acima", reto, tipo(reto, "cone"), "Centro a centro", 30],
    ["cone de eixo que cruza o do cilindro", torto, tipo(torto, "cone"), "Menor distância entre eixos", 0],
  ];
  pares.forEach(([nome, s, r, rot, ref], k) => {
    const c = tipo(s, "cilindro");
    abs(`3.${8 + k}a`, `${rot}: cilindro na origem × ${nome}`, lido(s, c, r, rot), ref, T_MM, "mm");
    abs(`3.${8 + k}b`, "  na outra ordem de toque", lido(s, r, c, rot), ref, T_MM, "mm");
  });
  // cone de eixo reverso ao do cilindro (a 30) e meio cone, em que o centro da área da face sai do eixo
  const reverso = unirSolidos(cil(5, 20), (girar([[0, 0], [10, 0], [5, 20], [0, 20]]) as any).rotate(90, [0, 0, 0], [1, 0, 0]).translate([30, 0, 50]) as Shape3D); // eslint-disable-line @typescript-eslint/no-explicit-any
  abs("3.14", "Menor distância entre eixos: cilindro × cone de eixo reverso, a 30", lido(reverso, tipo(reverso, "cilindro"), tipo(reverso, "cone"), "Menor distância entre eixos"), 30, T_MM, "mm");
  const meio = unirSolidos(cil(5, 20), cortarSolido(girar([[0, 0], [10, 0], [5, 20], [0, 20]]), cx([-20, -20, -1], [0, 20, 30])).translate([30, 0, 50]) as Shape3D);
  abs("3.15", "Centro a centro: cilindro × meio cone de eixo paralelo a 30", lido(meio, tipo(meio, "cilindro"), tipo(meio, "cone"), "Centro a centro"), 30, T_MM, "mm");
}

// ================= S4: massa da montagem =================
{
  /** STL binário de uma caixa, com as faces para fora (ou para dentro) */
  const stl = (a: Vec3, b: Vec3, dentro = false) => {
    const v = (i: number): Vec3 => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]];
    const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
    const t = q.flatMap(([i, j, k, l]) => [[i, j, k], [i, k, l]]).map((x) => (dentro ? [x[0], x[2], x[1]] : x));
    const d = new DataView(new ArrayBuffer(84 + 50 * t.length));
    d.setUint32(80, t.length, true);
    t.forEach((x, n) => x.forEach((i, c) => v(i).forEach((w, k) => d.setFloat32(84 + 50 * n + 12 + 12 * c + 4 * k, w, true))));
    return new Uint8Array(d.buffer);
  };
  const malha = (b: Uint8Array) => ({ id: novoId(), nome: "Malha1", suprimida: false, tipo: "importado", formato: "stl", arquivo: "a.stl", dados: paraBase64(b), malha: true }) as Feature;
  /** a conta de src/montagem/main.ts (mostrarMassa): soma os que o kernel devolveu, densidade 1 */
  const somar = async (cs: { chave: string; t: typeof IDT }[]) => {
    const mp = (await pedir({ tipo: "massaPecas", chaves: [...new Set(cs.map((c) => c.chave))] })).dados;
    const itens = cs.flatMap((c) => (mp[c.chave] ? [{ m: { ...mp[c.chave], densidade: 1 }, t: c.t }] : []));
    return { ...massaDaMontagem(itens), n: itens.length };
  };
  const c10 = circulo(0, 0, 10);
  await componente("pino", [c10, extrusao(c10, 40)]);
  const vp = PI * 4000;
  const s1 = await somar([{ chave: "pino", t: em([0, 0, 0]) }, { chave: "pino", t: em([100, 0, 0], [0, 1, 0], 90) }]);
  rel("4.1", "Massa da montagem: dois pinos [g]", s1.massa, (2 * vp) / 1000, T_FECHADO);
  abs("4.2", "Centro de massa X: pino em pé na origem + pino deitado em x = 100", s1.centro[0], 60, T_MM, "mm");
  abs("4.3", "Centro de massa Z do mesmo conjunto", s1.centro[2], 10, T_MM, "mm");
  const rm = await componente("stl", [malha(stl([0, 0, 0], [50, 40, 30]))]);
  abs("4.4", "Volume do componente STL na reconstrução", rm.volume, 60000, 0.01, "mm³");
  const s2 = await somar([{ chave: "pino", t: IDT }, { chave: "stl", t: em([0, 0, 40]) }]);
  rel("4.5", "Massa da montagem: pino + peça só de malha STL [g]", s2.massa, (vp + 60000) / 1000, T_FECHADO);
  fato("4.6", "Componentes somados nesse conjunto", String(s2.n), "2 (ou aviso do que ficou fora)", s2.n === 2);
  const itf = await pedir({ tipo: "interferencia", itens: [{ comp: "A", chave: "cubo", t: IDT }, { comp: "B", chave: "cubo", t: em([10, 10, 10]) }, { comp: "C", chave: "stl", t: em([200, 0, 0]) }] });
  fato("4.7", "Interferência com um componente STL na montagem (os outros dois têm 1000 mm³ em comum)", itf.erro ?? `${itf.dados.length} par(es)`, "1 par", itf.dados?.length === 1);
  // peça com sólido e malha: a massa da peça
  await pedir({ tipo: "regenerar", features: [c10, extrusao(c10, 40), malha(stl([100, 0, 0], [150, 40, 30]))] });
  const pm = await pedir({ tipo: "massa" });
  rel("4.8", "Volume em Propriedades de massa: peça com sólido e corpo STL [mm³]", pm.dados?.volume ?? NaN, vp + 60000, T_FECHADO);
  if (process.argv.includes("--tabela")) { // demora: fica fora do teste do dia a dia
  // aeronave: partes em corpos separados que se sobrepõem; na Peça são unidas, na Montagem não se sabe
  const base = [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: true, unir: "aoExportar" },
    ...partesDoModelo("convencional", { envergadura: 1000 }).map((p, i) => ({ ...p, id: `p${i}`, suprimida: false, aeronave: "g" }))] as Feature[];
  const av = [...base, ...carenagensQueFaltam(base).map((c) => c.carenagem)];
  await pedir({ tipo: "regenerar", features: av });
  const naPeca = (await pedir({ tipo: "massa" })).dados as PropriedadesMassa;
  await componente("aviao", av);
  const naMont = await somar([{ chave: "aviao", t: IDT }]);
  rel("4.9", "Aeronave convencional de 1000 mm: volume na Montagem × na Peça (partes unidas) [mm³]", naMont.volume, naPeca.volume, T_LIVRE);
  }

  // malha STL: solução fechada
  const mm = async (b: Uint8Array) => { await pedir({ tipo: "regenerar", features: [malha(b)] }); return (await pedir({ tipo: "massa" })).dados as PropriedadesMassa; };
  for (const [id, nome, dentro] of [["4.10", "faces para fora", false], ["4.11", "faces para dentro", true]] as const) {
    const m = await mm(stl([100, 50, -30], [150, 90, 0], dentro));
    rel(`${id}a`, `Malha STL 50×40×30 fora da origem, ${nome}: volume [mm³]`, m.volume, 60000, T_FECHADO);
    rel(`${id}b`, `  área [mm²]`, m.area, 9400, T_FECHADO);
    abs(`${id}c`, `  centro X`, m.centro[0], 125, T_MM, "mm");
    rel(`${id}d`, `  Lxx [mm⁵]`, m.inercia[0], 60000 * (1600 + 900) / 12, T_FECHADO);
    rel(`${id}e`, `  Lzz [mm⁵]`, m.inercia[2], 60000 * (2500 + 1600) / 12, T_FECHADO);
  }
}

// ================= S5 e S6: superfície livre — área, interferência e seção =================
{
  const C = 100, L = 50;
  let i = 0;
  for (const cod of ["0006", "0009", "2412"]) {
    const p = naca(cod, C), q = poligono(p), e = perfil(cod, C), k = ++i;
    await componente(`p${cod}`, [e, extrusao(e, L)]);
    const s = solidosComponentes.get(`p${cod}`)!, m = massa(s);
    rel(`5.${k}a`, `Extrusão NACA ${cod}, corda 100 × 50: área de superfície [mm²]`, m.area, perimetro(p) * L + 2 * q.S, T_LIVRE);
    solidosComponentes.set("tudo", cx([-10, -30, 0], [110, 30, L])); solidosComponentes.set("meio", cx([30, -30, 10], [70, 30, 40]));
    rel(`5.${k}b`, `  interferência com um bloco que a contém [mm³]`, (await interferencia(`p${cod}`, "tudo")).dados?.[0]?.volume ?? NaN, q.S * L, T_LIVRE);
    rel(`5.${k}c`, `  interferência com um bloco de x 30 a 70, z 10 a 40 [mm³]`, (await interferencia(`p${cod}`, "meio")).dados?.[0]?.volume ?? NaN, poligono(faixa(p, 30, 70)).S * 30, T_LIVRE);
    const w = propriedadesSecao(s, face(s, (f) => normal(f, [0, 0, 1])));
    rel(`5.${k}d`, `  seção: área [mm²]`, w.area, q.S, T_LIVRE);
    rel(`5.${k}e`, `  seção: Iu = ∫y² [mm⁴]`, w.Iu, q.yy, T_LIVRE);
    rel(`5.${k}f`, `  seção: Iv = ∫x² [mm⁴]`, w.Iv, q.xx, T_LIVRE);
    rel(`5.${k}g`, `  seção: Iuv, em % de Iv [mm⁴]`, w.Iuv, q.xy, T_LIVRE, q.xx);
    rel(`5.${k}h`, `  seção: Wu [mm³]`, w.Wu, q.yy / Math.max(...p.map(([, y]) => Math.abs(y - q.gy))), T_W);
    rel(`5.${k}i`, `  seção: Wv [mm³]`, w.Wv, q.xx / Math.max(...p.map(([x]) => Math.abs(x - q.gx))), T_W);
  }
  // loft 2412 de corda 100 a 60 em 80 mm: tronco de cone de vértice em z = 200 (área lateral por setores)
  const a = perfil("2412", 100), b = perfil("2412", 60, 80), p = naca("2412", 100), H = 200, l2 = 0.36;
  await componente("loft", [a, b, nf("loft", { perfis: [{ tipo: "esboco", id: a.id }, { tipo: "esboco", id: b.id }] })]);
  const lado = seg(p).reduce((s, [u, v]) => s + Math.hypot(H * (v[1] - u[1]), H * (v[0] - u[0]), u[0] * v[1] - u[1] * v[0]) / 2, 0) * (1 - l2), S = poligono(p).S;
  solidosComponentes.set("tudo", cx([-10, -30, 0], [110, 30, 80]));
  rel("5.4a", "Loft NACA 2412, corda 100 → 60 em 80 mm: área [mm²]", massa(solidosComponentes.get("loft")!).area, lado + S * (1 + l2), T_LIVRE);
  rel("5.4b", "  interferência com um bloco que o contém [mm³]", (await interferencia("loft", "tudo")).dados?.[0]?.volume ?? NaN, (S * 80 * (1 + 0.6 + l2)) / 3, T_LIVRE);
  // corpo de revolução: metade do 0009 em torno da corda
  const mt = perfil("0009", 100, 0, true), up = naca("0009", 100).slice(20001).reverse();
  await componente("giro", [mt, nf("revolucao", { esboco: mt.id, eixo: { tipo: "eixo", id: "X" }, angulo: 360 })]);
  let ar = PI * up[up.length - 1][1] ** 2, vo = 0;
  for (let k = 1; k < up.length; k++) { const [u, v] = [up[k - 1], up[k]]; ar += PI * (u[1] + v[1]) * Math.hypot(v[0] - u[0], v[1] - u[1]); vo += (PI / 3) * (v[0] - u[0]) * (u[1] ** 2 + u[1] * v[1] + v[1] ** 2); }
  solidosComponentes.set("tudo", cx([-10, -30, -30], [110, 30, 30]));
  rel("5.5a", "Revolução da metade do NACA 0009, corda 100: área [mm²]", massa(solidosComponentes.get("giro")!).area, ar, T_LIVRE);
  rel("5.5b", "  interferência com um bloco que a contém [mm³]", (await interferencia("giro", "tudo")).dados?.[0]?.volume ?? NaN, vo, T_LIVRE);
}

// ================= 6: seções planas de solução fechada =================
{
  const topo = (s: Shape3D) => propriedadesSecao(s, face(s, (f) => normal(f, [0, 0, 1])));
  const r = topo(cx([0, 0, 0], [30, 50, 10]).rotate(30, [0, 0, 0], Z) as Shape3D), Saa = (50 * 30 ** 3) / 12, Sbb = (30 * 50 ** 3) / 12;
  rel("6.1a", "Retângulo 30×50 girado 30°: Iu [mm⁴]", r.Iu, Sbb * 0.75 + Saa * 0.25, T_FECHADO);
  rel("6.1b", "  Iv [mm⁴]", r.Iv, Saa * 0.75 + Sbb * 0.25, T_FECHADO);
  rel("6.1c", "  Iuv [mm⁴]", r.Iuv, (Saa - Sbb) * (Math.sqrt(3) / 4), T_FECHADO);
  rel("6.1d", "  I1 [mm⁴]", r.I1, Sbb, T_FECHADO);
  rel("6.1e", "  I2 [mm⁴]", r.I2, Saa, T_FECHADO);
  abs("6.1f", "  ângulo do eixo 1", r.angulo, 30, T_GRAU, "°");
  rel("6.1g", "  Wu [mm³]", r.Wu, (Sbb * 0.75 + Saa * 0.25) / (25 * Math.cos(PI / 6) + 15 * 0.5), T_W);
  // cantoneira 60×40×5 (perna de 60 em Y): composição de dois retângulos
  const l = topo((draw([0, 0]).lineTo([40, 0]).lineTo([40, 5]).lineTo([5, 5]).lineTo([5, 60]).lineTo([0, 60]).close().sketchOnPlane("XY") as any).extrude(10)); // eslint-disable-line @typescript-eslint/no-explicit-any
  const q = [[40, 5, 20, 2.5], [5, 55, 2.5, 32.5]], At = 475, gx = (200 * 20 + 275 * 2.5) / At, gy = (200 * 2.5 + 275 * 32.5) / At;
  const Iu = q.reduce((s, [b, h, , y]) => s + (b * h ** 3) / 12 + b * h * (y - gy) ** 2, 0), Iv = q.reduce((s, [b, h, x]) => s + (h * b ** 3) / 12 + b * h * (x - gx) ** 2, 0), Iuv = q.reduce((s, [b, h, x, y]) => s + b * h * (x - gx) * (y - gy), 0);
  rel("6.2a", "Cantoneira 60×40×5: área [mm²]", l.area, At, T_FECHADO);
  abs("6.2b", "  centroide X", l.centroide[0], gx, T_MM, "mm");
  abs("6.2c", "  centroide Y", l.centroide[1], gy, T_MM, "mm");
  rel("6.2d", "  Iu [mm⁴]", l.Iu, Iu, T_FECHADO);
  rel("6.2e", "  Iv [mm⁴]", l.Iv, Iv, T_FECHADO);
  rel("6.2f", "  Iuv [mm⁴]", l.Iuv, Iuv, T_FECHADO);
  rel("6.2g", "  I2 (eixo fraco) [mm⁴]", l.I2, (Iu + Iv) / 2 - Math.hypot((Iu - Iv) / 2, Iuv), T_FECHADO);
  rel("6.2h", "  Wu [mm³]", l.Wu, Iu / (60 - gy), T_W);
  const c = topo(cil(20, 10));
  rel("6.3a", "Círculo R20: Iu [mm⁴]", c.Iu, (PI * 20 ** 4) / 4, T_FECHADO);
  rel("6.3b", "  J [mm⁴]", c.J, (PI * 20 ** 4) / 2, T_FECHADO);
  rel("6.3c", "  Wu [mm³]", c.Wu, (PI * 8000) / 4, T_W);
  const cg = topo(cil(20, 10).rotate(11.25, [0, 0, 0], Z) as Shape3D);
  rel("6.4", "Círculo R20 com a emenda girada 11,25°: Wu [mm³]", cg.Wu, (PI * 8000) / 4, T_W);
  // I1 = I2: todo eixo do centroide é principal, e o ângulo é 0 por convenção (antes saía do ruído do kernel)
  const flange = () => [0, 1, 2, 3, 4, 5].reduce((x, k) => cortarSolido(x, cil(4, 10, [35 * Math.cos((k * PI) / 3), 35 * Math.sin((k * PI) / 3), 0])), cil(50, 10));
  const iguais: [string, Shape3D][] = [
    ["círculo R20 com a emenda girada 33°", cil(20, 10).rotate(33, [0, 0, 0], Z) as Shape3D],
    ["círculo R0,5 em (30; 7), emenda girada 33°", cil(0.5, 10, [30, 7, 0]).rotate(33, [0, 0, 0], Z) as Shape3D],
    ["círculo R0,5 a 1,2 m da origem", cil(0.5, 10, [1000, 700, 0])],
    ["quadrado de 20 girado 17°", cx([0, 0, 0], [20, 20, 10]).rotate(17, [0, 0, 0], Z) as Shape3D],
    ["tubo Ø40/Ø30 girado 17°", cortarSolido(cil(20, 10), cil(15, 10)).rotate(17, [0, 0, 0], Z) as Shape3D],
    ["flange Ø100 com 6 furos, girada 17°", flange().rotate(17, [0, 0, 0], Z) as Shape3D],
  ];
  iguais.forEach(([nome, s], k) => abs(`6.${6 + k}`, `Ângulo do eixo 1, I1 = I2: ${nome}`, topo(s).angulo, 0, 0, "°"));
  // quase circular: o ângulo é de verdade. Maior semieixo a 20° de X; o eixo 1 (I máximo) é o perpendicular, a −70°
  [0.1, 0.01, 0.001, 0.0001].forEach((d, k) => [[0, 0, 0], [1000, 700, 0]].forEach((p, j) => {
    const s = (drawEllipse(20, 20 - d).sketchOnPlane("XY") as any).extrude(10).rotate(20, [0, 0, 0], Z).translate(p); // eslint-disable-line @typescript-eslint/no-explicit-any
    abs(`6.${12 + k}${"ab"[j]}`, j ? "  a 1,2 m da origem" : `Ângulo do eixo 1: elipse de semieixos 20 e ${20 - d}, girada 20°`, topo(s).angulo, -70, T_GRAU, "°");
  }));
  const el = topo((drawEllipse(40, 10).sketchOnPlane("XY") as any).extrude(10).rotate(20, [0, 0, 0], Z)); // eslint-disable-line @typescript-eslint/no-explicit-any
  const s2 = Math.sin(PI / 9) ** 2, IeU = (PI * 40 * 10 * (1600 * s2 + 100 * (1 - s2))) / 4;
  rel("6.5a", "Elipse 40×10 girada 20°: Iu [mm⁴]", el.Iu, IeU, T_LIVRE);
  rel("6.5b", "  Wu [mm³]", el.Wu, IeU / Math.sqrt(1600 * s2 + 100 * (1 - s2)), T_W);
}

// ================= 7: sólidos de solução fechada =================
{
  /** V, A, centro e tensor [xx, yy, zz, xy, xz, yz] no centro de massa, com Ixy = −∫xy */
  function solido(id: string, nome: string, s: Shape3D, V: number, Ar: number, c: Vec3, I: number[]) {
    const m = massa(s), esc = Math.max(...I.map(Math.abs));
    rel(`${id}a`, `${nome}: volume [mm³]`, m.volume, V, T_FECHADO);
    rel(`${id}b`, `  área [mm²]`, m.area, Ar, T_FECHADO);
    const pior = [0, 1, 2].reduce((a, k) => (Math.abs(m.centro[k] - c[k]) > Math.abs(m.centro[a] - c[a]) ? k : a), 0);
    abs(`${id}c`, `  centro (pior coordenada, ${"XYZ"[pior]})`, m.centro[pior], c[pior], T_MM, "mm");
    const pi = I.reduce((a, _, k) => (Math.abs(m.inercia[k] - I[k]) > Math.abs(m.inercia[a] - I[a]) ? k : a), 0);
    rel(`${id}d`, `  tensor de inércia (pior termo, L${["xx", "yy", "zz", "xy", "xz", "yz"][pi]}) [mm⁵]`, m.inercia[pi], I[pi], T_FECHADO, esc);
    return m;
  }
  const rot = (Iz: number, Ix: number) => [Ix, Ix, Iz, 0, 0, 0];
  let r = 30, h = 60, V = (PI * r * r * h) / 3;
  solido("7.1", "Cone R30 × 60", girar([[0, 0], [r, 0], [0, h]]), V, PI * r * (r + Math.hypot(r, h)), [0, 0, h / 4], rot(0.3 * V * r * r, (3 / 80) * V * (4 * r * r + h * h)));
  {
    const R1 = 30, R2 = 15, H = 40, k = (R2 - R1) / H, v = (PI * H * (R1 * R1 + R1 * R2 + R2 * R2)) / 3;
    const zc = (H * (R1 * R1 + 2 * R1 * R2 + 3 * R2 * R2)) / (4 * (R1 * R1 + R1 * R2 + R2 * R2)), Iz = (PI * H * (R1 ** 5 - R2 ** 5)) / (10 * (R1 - R2));
    const zz = PI * ((R1 * R1 * H ** 3) / 3 + (2 * R1 * k * H ** 4) / 4 + (k * k * H ** 5) / 5) - v * zc * zc;
    solido("7.2", "Tronco de cone R30 → R15 × 40", girar([[0, 0], [R1, 0], [R2, H], [0, H]]), v, PI * (R1 * R1 + R2 * R2 + (R1 + R2) * Math.hypot(R1 - R2, H)), [0, 0, zc], rot(Iz, Iz / 2 + zz));
  }
  r = 25; V = (4 / 3) * PI * r ** 3;
  solido("7.3", "Esfera R25 em (10; −20; 30)", esf(r, [10, -20, 30]), V, 4 * PI * r * r, [10, -20, 30], rot(0.4 * V * r * r, 0.4 * V * r * r));
  V = (2 / 3) * PI * r ** 3;
  solido("7.4", "Meia esfera R25", cortarSolido(esf(r), cx([-30, -30, -30], [30, 30, 0])), V, 3 * PI * r * r, [0, 0, (3 * r) / 8], rot(0.4 * V * r * r, (83 / 320) * V * r * r));
  const R = 40; r = 10; V = 2 * PI * PI * R * r * r;
  solido("7.5", "Toro R40, r10", toro(R, r), V, 4 * PI * PI * R * r, [0, 0, 0], rot(V * (R * R + 0.75 * r * r), V * (R * R / 2 + (5 / 8) * r * r)));
  {
    const v = PI * (900 - 400) * 100;
    solido("7.6", "Tubo Ø60/Ø40 × 100", cortarSolido(cil(30, 100), cil(20, 100)), v, 2 * PI * 50 * 100 + 2 * PI * 500, [0, 0, 50], rot((v * 1300) / 2, (v * (3 * 1300 + 10000)) / 12));
  }
  {
    // cilindro inclinado: J = Ix·(1 − nnᵀ) + Ia·nnᵀ
    const n = [1, 2, 2].map((x) => x / 3), v = PI * 100 * 80, Ia = (v * 100) / 2, It = (v * (300 + 6400)) / 12, j = (p: number, q: number) => (p === q ? It : 0) + (Ia - It) * n[p] * n[q];
    const m = solido("7.7", "Cilindro R10 × 80 no eixo (1; 2; 2)", cil(10, 80, [5, 5, 5], n as Vec3), v, 2 * PI * 10 * 90, n.map((x) => 5 + 40 * x) as Vec3, [j(0, 0), j(1, 1), j(2, 2), j(0, 1), j(0, 2), j(1, 2)]);
    rel("7.7e", "  menor momento principal [mm⁵]", m.principais[0], Ia, T_FECHADO);
    rel("7.7f", "  maior momento principal [mm⁵]", m.principais[2], It, T_FECHADO);
    abs("7.7g", "  eixo principal 1 × eixo do cilindro", (Math.acos(Math.min(1, Math.abs(m.eixos[0].reduce((s, x, k) => s + x * n[k], 0)))) * 180) / PI, 0, T_GRAU, "°");
  }
  {
    // bloco 100×60×20 com furo passante Ø20 em (75; 40): bloco menos cilindro, por Steiner
    const vb = 120000, vf = PI * 2000, v = vb - vf, c = [0, 1, 2].map((k) => (vb * [50, 30, 10][k] - vf * [75, 40, 10][k]) / v);
    const db = [50 - c[0], 30 - c[1]], df = [75 - c[0], 40 - c[1]];
    const If = (vf * (300 + 400)) / 12;
    solido("7.8", "Bloco 100×60×20 com furo Ø20 fora do centro", cortarSolido(cx([0, 0, 0], [100, 60, 20]), cil(10, 20, [75, 40, 0])), v, 2 * (6000 + 2000 + 1200) - 2 * PI * 100 + 2 * PI * 10 * 20, c as Vec3, [
      (vb * 4000) / 12 + vb * db[1] ** 2 - If - vf * df[1] ** 2, (vb * 10400) / 12 + vb * db[0] ** 2 - If - vf * df[0] ** 2,
      (vb * 13600) / 12 + vb * (db[0] ** 2 + db[1] ** 2) - (vf * 100) / 2 - vf * (df[0] ** 2 + df[1] ** 2), -(vb * db[0] * db[1] - vf * df[0] * df[1]), 0, 0]);
  }
}

// ================= 8: distâncias =================
{
  const junto = (...s: Shape3D[]) => s.reduce((a, b) => unirSolidos(a, b));
  const a = junto(cx([0, 0, 0], [10, 10, 10]), cx([13, 14, 10], [30, 30, 30]));
  abs("8.1", "Distância mínima entre faces de duas caixas (3; 4; 0)", lido(a, face(a, (f) => normal(f, [1, 0, 0]) && perto(f.centro[0], 10)), face(a, (f) => normal(f, [-1, 0, 0]) && perto(f.centro[0], 13)), "Distância mínima"), 5, T_MM, "mm");
  abs("8.2", "Distância normal entre as mesmas faces", lido(a, face(a, (f) => normal(f, [1, 0, 0]) && perto(f.centro[0], 10)), face(a, (f) => normal(f, [-1, 0, 0]) && perto(f.centro[0], 13)), "Distância normal"), 3, T_MM, "mm");
  const b = junto(esf(15, [0, 0, 40]), cx([-50, -50, -10], [50, 50, 0]));
  abs("8.3", "Distância mínima esfera R15 (centro a 40) × plano", lido(b, face(b, (f) => f.geom === "esfera"), face(b, (f) => normal(f, [0, 0, 1])), "Distância mínima"), 25, T_MM, "mm");
  const c = junto(cil(5, 100, [0, 0, -50]), cil(8, 100, [30, -50, 0], [0, 1, 0]));
  abs("8.4", "Distância mínima entre cilindros reversos R5 e R8, eixos a 30", lido(c, face(c, (f) => f.geom === "cilindro" && perto(f.raio!, 5)), face(c, (f) => f.geom === "cilindro" && perto(f.raio!, 8)), "Distância mínima"), 17, T_MM, "mm");
  const t = (cx([0, 0, 0], [10, 10, 10]).rotate(40, [0, 0, 0], [1, 2, 3])) as Shape3D, inc = faces(t).map((f) => assinaturaFace(f))[0], n = inc.normal!;
  abs("8.5", "Distância de ponto a face inclinada (12,5 na normal)", lido(t, { tipo: "face", ass: inc }, ponto(inc.centro.map((x, k) => x + 12.5 * n[k]) as Vec3), "Distância mínima"), 12.5, T_MM, "mm");
  // faces opostas de um bloco girado em 50 posições: a linha "Distância normal" tem de aparecer em todas
  let certas = 0;
  for (let k = 1; k <= 50; k++) {
    const s = cx([0, 0, 0], [40, 30, 20]).rotate(7 * k, [0, 0, 0], [1, 2, 3]) as Shape3D, fs = faces(s).map((f) => assinaturaFace(f)).filter((f) => perto(f.area, 1200));
    if (Math.abs(lido(s, { tipo: "face", ass: fs[0] }, { tipo: "face", ass: fs[1] }, "Distância normal") - 20) <= T_MM) certas++;
  }
  abs("8.6", "Faces paralelas a 20 mm num bloco girado em 50 posições: quantas mostram a distância normal", certas, 50, 0, "de 50");
}

// ---------- saída ----------
if (process.argv.includes("--tabela")) {
  console.log("| # | Caso | App | Referência | Diferença | Tolerância | Passou |\n|---|---|---|---|---|---|---|");
  for (const l of linhas) console.log(`| ${l.id} | ${l.caso.trim()} | ${l.app} | ${l.ref} | ${l.dif} | ${l.tol} | ${l.ok ? "sim" : "**não**"} |`);
}
let falhas = 0;
for (const l of linhas) {
  const sabido = REPROVADOS.has(l.id);
  if (!l.ok && !sabido) falhas++;
  if (!process.argv.includes("--tabela") && (!l.ok || sabido)) console.log(`${l.ok ? "PASSOU AGORA (tirar de REPROVADOS)" : sabido ? "reprovado conhecido" : "FALHA"} ${l.id} ${l.caso.trim()}: app ${l.app}, referência ${l.ref}, ${l.dif} (${l.tol})`);
}
console.log(`${linhas.filter((l) => l.ok).length} de ${linhas.length} casos dentro da tolerância; ${falhas} falha(s) nova(s)`);
process.exit(falhas ? 1 : 0);
