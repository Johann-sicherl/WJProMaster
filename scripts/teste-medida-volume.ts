// Medida única de volume, centro e inércia (propriedadesVolume, src/kernel/avaliar.ts) em Node, contra a fórmula:
// extrusão, loft, revolução e Asa com NACA 0006, 0009 e 2412, e as misturas com Asa (colada, corpo separado, furada,
// inteira). Volume da peça, soma dos corpos e painel de massa têm de ser o mesmo número; peça comum não muda.
import opencascade from "replicad-opencascadejs";
import { measureVolume, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { areaComSinal } from "../src/aerofolios/curva";
import { contornoNaca, interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { idEstacao, montarAsa, pontaRedonda, usarPerfil } from "../src/aerofolios/asa";
import { criarAerofolio } from "../src/esboco/aerofolio";
import * as op from "../src/esboco/operacoes";
import { massa } from "../src/kernel/avaliar";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { novaFeature, novoEsboco, novoId, type Feature, type FeatureAsa, type FeatureEsboco, type Vec3 } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
/** diferença em % da referência */
const pct = (nome: string, v: number, ref: number, tol: number) => verdade(nome, Math.abs(100 * (v / ref - 1)) <= tol, `${(100 * (v / ref - 1)).toFixed(4)} % (limite ${tol} %)`);

const nf = (tipo: Parameters<typeof novaFeature>[0], x: object) => ({ ...novaFeature(tipo, 1), ...x }) as Feature;
const esboco = (z = 0) => novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: z });
const refEsboco = (e: FeatureEsboco) => ({ tipo: "esboco" as const, id: e.id });
function perfil(naca: string, corda: number, z = 0, y = 0, opc: object = {}) {
  const e = esboco(z), n = criarAerofolio({ x: 0, y }, { x: corda, y }, perfilNaca(naca, "aberto"), novoId, { fugaMinima: 0, ...opc });
  e.pontos.push(...n.pontos);
  e.geos.push(...n.geos);
  return e;
}
const extrusao = (e: FeatureEsboco, d: number, x: object = {}) => nf("extrusao", { esboco: e.id, profundidade: d, distancia: d, ...x });
const girado = (naca: string, x: object = {}) => {
  const e = perfil(naca, 100, 0, 0, { metade: true });
  return [e, nf("revolucao", { esboco: e.id, eixo: { tipo: "eixo", id: "X" }, angulo: 360, ...x })];
};
function asa(naca: string, c1: number, c2: number, comprimento: number, geral: Partial<FeatureAsa> = {}) {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), fugaMinima: 0, inteira: false, ...geral }, base = f.estacoes[0];
  f.estacoes = [];
  for (const [corda, posicao] of [[c1, 0], [c2, comprimento]]) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), corda, posicao });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  }
  return f;
}

// ---------- referências pela fórmula do NACA (corda 1, 4001 pontos por lado) ----------
const contorno = (naca: string) => contornoNaca(interpretarNaca(naca), "aberto", 4001);
const area = (naca: string) => Math.abs(areaComSinal(contorno(naca)));
const tronco = (naca: string, c1: number, c2: number, h: number) => (area(naca) * h * (c1 * c1 + c1 * c2 + c2 * c2)) / 3;
/** metade de cima girada em torno da corda */
function volumeGirado(naca: string, c: number) {
  const p = contorno(naca).filter(([, y]) => y >= 0).sort((a, b) => a[0] - b[0]);
  let v = 0;
  for (let i = 1; i < p.length; i++) v += (Math.PI / 3) * (p[i][0] - p[i - 1][0]) * (p[i][1] ** 2 + p[i][1] * p[i - 1][1] + p[i - 1][1] ** 2);
  return v * c ** 3;
}
/** área, centroide e momentos centrais ∫x², ∫y², ∫xy da seção de corda c */
function secao(naca: string, c: number) {
  const p = contorno(naca).map(([x, y]) => [x * c, y * c]);
  let A = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
  p.forEach(([x0, y0], i) => {
    const [x1, y1] = p[(i + 1) % p.length], k = x0 * y1 - x1 * y0;
    A += k / 2; sx += (k * (x0 + x1)) / 6; sy += (k * (y0 + y1)) / 6;
    xx += (k * (x0 * x0 + x0 * x1 + x1 * x1)) / 12; yy += (k * (y0 * y0 + y0 * y1 + y1 * y1)) / 12;
    xy += (k * (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0)) / 24;
  });
  const s = Math.sign(A), gx = sx / A, gy = sy / A;
  return { A: A * s, gx, gy, xx: s * (xx - A * gx * gx), yy: s * (yy - A * gy * gy), xy: s * (xy - A * gx * gy) };
}

/** Volume contra a fórmula; painel, reconstrução e soma dos corpos têm de dar o mesmo número. */
function confere(nome: string, fs: Feature[], ref: number | null, corpos = 1) {
  const r = regenerar(fs), peca = pecaAtual();
  if (r.erros.length || !peca) return void verdade(`${nome}: sem erro`, false, r.erros.map((e) => e.mensagem).join(" | "));
  const m = massa(peca), soma = r.corpos.reduce((s, c) => s + c.volume, 0);
  if (ref !== null) pct(`${nome}: volume`, m.volume, ref, 0.1);
  verdade(`${nome}: ${corpos} corpo(s); reconstrução = painel = soma dos corpos`, r.corpos.length === corpos && Math.abs(r.volume! / m.volume - 1) < 1e-9 && Math.abs(soma / m.volume - 1) < 1e-6, `${r.corpos.length} corpo(s), ${r.volume} / ${m.volume} / ${soma}`);
  const cg = [0, 1, 2].map((k) => r.corpos.reduce((s, c) => s + c.volume * c.centro[k], 0) / soma);
  verdade(`${nome}: centro da peça = média dos corpos`, Math.hypot(...cg.map((x, k) => x - m.centro[k])) < 1e-3, m.centro.map((x) => x.toFixed(3)).join("; "));
  return m;
}

// ---------- um recurso só ----------
for (const n of ["0006", "0009", "2412"]) {
  const e = perfil(n, 100), a = perfil(n, 100), b = perfil(n, 60, 80);
  const m = confere(`extrusão ${n}`, [e, extrusao(e, 50)], area(n) * 1e4 * 50);
  if (m) {
    const s = secao(n, 100), h = 50, [ix, iy, iz, ixy] = m.inercia;
    verdade(`extrusão ${n}: centro pela fórmula`, Math.hypot(m.centro[0] - s.gx, m.centro[1] - s.gy, m.centro[2] - h / 2) < 0.02, m.centro.map((x) => x.toFixed(4)).join("; "));
    const zz = (s.A * h ** 3) / 12;
    pct(`extrusão ${n}: Ixx`, ix, s.yy * h + zz, 0.1);
    pct(`extrusão ${n}: Iyy`, iy, s.xx * h + zz, 0.1);
    pct(`extrusão ${n}: Izz`, iz, (s.xx + s.yy) * h, 0.1);
    verdade(`extrusão ${n}: Ixy`, Math.abs(ixy + s.xy * h) < 1e-3 * ix, `${ixy.toFixed(2)} (fórmula ${(-s.xy * h).toFixed(2)})`);
  }
  confere(`loft ${n}`, [a, b, nf("loft", { perfis: [refEsboco(a), refEsboco(b)] })], tronco(n, 100, 60, 80));
  // meia seção só existe em perfil simétrico; o perfil inteiro gira em torno de um eixo afastado 50 mm (Pappus)
  if (n !== "2412") confere(`revolução da metade ${n}`, girado(n), volumeGirado(n, 100));
  const anel = perfil(n, 100, 0, 50), s = secao(n, 100);
  confere(`revolução ${n} em anel`, [anel, nf("revolucao", { esboco: anel.id, eixo: { tipo: "eixo", id: "X" }, angulo: 360 })], 2 * Math.PI * (50 + s.gy) * s.A);
  confere(`Asa ${n}`, [asa(n, 200, 120, 500)], tronco(n, 200, 120, 500));
}

// ---------- ponta arredondada (B-spline racional): asa reta pela fórmula + meia elipse da ponta ----------
for (const [n, c2] of [["0006", 200], ["2412", 120], ["4415", 40]] as [string, number][]) {
  const f = asa(n, 200, c2, 500, { inteira: true }), pontas = 2 * pontaRedonda(montarAsa(f), f).volume, reta = 2 * tronco(n, 200, c2, 500);
  const m = confere(`Asa ${n} com ponta arredondada de corda ${c2}`, [{ ...f, ponta: "arredondada" }], reta + pontas);
  if (m) pct(`Asa ${n} com ponta arredondada de corda ${c2}: volume total`, m.volume, reta + pontas, 0.01);
}

// ---------- Asa com outros recursos ----------
for (const n of ["0006", "0009", "2412"]) {
  const e = perfil(n, 100, 200), l = perfil(n, 100, 0, 300);
  confere(`Asa ${n} + extrusão do mesmo perfil colada na ponta`, [asa(n, 100, 100, 200), e, extrusao(e, 200)], area(n) * 1e4 * 400);
  confere(`Asa ${n} + extrusão em outro corpo`, [asa(n, 200, 120, 500), l, extrusao(l, 50)], tronco(n, 200, 120, 500) + area(n) * 5e5, 2);
}
{
  const v = tronco("2412", 200, 120, 500);
  for (const n of ["0006", "0009"]) confere(`Asa + revolução ${n} em outro corpo`, [...girado(n), nf("asa", { ...asa("2412", 200, 120, 500), mesclar: false })], v + volumeGirado(n, 100), 2);
  // spline fechada de esboço: a área vem da extrusão sozinha, que a medida padrão do kernel acerta (poucos nós)
  const spline = () => {
    const e = esboco(), ids = [[0, 300], [30, 310], [60, 295], [70, 330], [40, 350], [5, 335]].map(([x, y]) => op.ponto(e, { x, y }));
    e.geos.push({ id: novoId(), tipo: "spline", pontos: [...ids, ids[0]] } as FeatureEsboco["geos"][number]);
    return [e, extrusao(e, 40)];
  };
  confere("extrusão de spline", spline(), null);
  const vs = measureVolume(pecaAtual() as Shape3D);
  confere("Asa + extrusão de spline", [asa("2412", 200, 120, 500), ...spline()], v + vs, 2);
  // furo de ponta a ponta: tampas cortadas e um cilindro junto das faces livres
  const furo = esboco(-10);
  op.circulo(furo, op.ponto(furo, { x: 40, y: 2 }), 3);
  const e = perfil("2412", 100, 200), base = [asa("2412", 100, 100, 200), e, extrusao(e, 200), furo, extrusao(furo, 500, { operacao: "cortar" })];
  confere("Asa + extrusão com furo ao longo", base, area("2412") * 4e6 - Math.PI * 9 * 400);
  const lado = perfil("0009", 100, 0, 300);
  confere("Asa inteira (dois lados) + extrusão em outro corpo", [asa("2412", 200, 120, 500, { inteira: true }), lado, extrusao(lado, 80)], 2 * v + area("0009") * 8e5, 2);
  const meio = perfil("0009", 100);
  const m = confere("extrusão 0009 pelo plano médio", [meio, extrusao(meio, 60, { condicao: { tipo: "planoMedio", dist: 60 } })], area("0009") * 6e5);
  if (m) verdade("plano médio: centro em Z = 0", Math.abs(m.centro[2]) < 1e-6, String(m.centro[2]));
}

// ---------- peça comum: o mesmo número da medida padrão ----------
{
  const b = esboco(), f = esboco();
  op.retangulo(b, op.ponto(b, { x: 0, y: 0 }), op.ponto(b, { x: 60, y: 40 }));
  op.circulo(f, op.ponto(f, { x: 30, y: 20 }), 8);
  const bloco = [b, extrusao(b, 25)], r = regenerar(bloco);
  const itens = r.topologia!.arestas.filter((a) => Math.abs(a.a![2] - a.b![2]) > 1).map((ass) => ({ tipo: "aresta" as const, ass }));
  const fs = [...bloco, nf("filete", { raio: 5, itens }), f, extrusao(f, 30, { operacao: "cortar" })];
  const m = confere("caixa com filetes e furo", fs, 25 * (2400 - (4 - Math.PI) * 25 - Math.PI * 64));
  if (m) verdade("caixa com filetes e furo: igual à medida padrão", m.volume === measureVolume(pecaAtual() as Shape3D));
}

// ---------- tempo: asa de 40 painéis com extrusão (a Gauss-Kronrod na peça inteira levava mais de 6 s) ----------
{
  const f = asa("0012", 200, 60, 500), base = f.estacoes[0], l = perfil("0009", 100, 0, 300);
  f.estacoes = Array.from({ length: 41 }, (_, i) => ({ ...base, id: i + 1, corda: 200 * Math.sqrt(1 - (0.95 * i / 40) ** 2), posicao: 12.5 * i }));
  const r = regenerar([f, l, extrusao(l, 50)]);
  let ms = Infinity, centro: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const t = performance.now();
    centro = massa(pecaAtual()!).centro;
    ms = Math.min(ms, performance.now() - t);
  }
  verdade("40 painéis + extrusão: propriedades de massa em até 2 s", !r.erros.length && centro[2] > 0 && ms < 2000, `${ms.toFixed(0)} ms`);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nMedida de volume: tudo certo");
process.exit(falhas ? 1 : 0);
