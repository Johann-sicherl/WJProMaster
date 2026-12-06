// Teste do esboço em Node: solver PlaneGCS, operações (aparar, offset, espelhar)
// e geração de sólidos a partir de esboços no kernel.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { novaFeature, novoEsboco, type AssinaturaAresta, type FeatureEsboco, type Referencia, type FeatureExtrusao, type FeatureRevolucao } from "../src/model";
import { regenerar } from "../src/kernel/regenerar";
import { SolverEsboco } from "../src/esboco/solver";
import * as op from "../src/esboco/operacoes";
import { aninhamento, areaAssinada, encontrarLacos, idsNaSelecao, pontosDaGeo, ORIGEM, EIXO_H, EIXO_V } from "../src/esboco/geometria";
import { apararConvertida, atualizarExternas, criarExterna, idsOcultos, ocultarRefsAuxiliares, ocultarRefsDeCota, podarExternas, projetar } from "../src/esboco/externas";
import { referencial } from "../src/esboco/referencial";
import { cortarMalha, entidadesDe, silhuetaMalha } from "../src/esboco/malhaPlano";
import { ajustarTextoCota, desenharCota, geometriaAngulo, medirCota, PASSO_COTA_PX, textoComprimentoSelecao, textoPadrao } from "../src/esboco/cotas";
import { aplicarValorGradual } from "../src/esboco/solver";
import { avaliarTeclado } from "../src/ui/tecladoCota";
import { readFileSync } from "node:fs";
import * as opentype from "opentype.js";
import { gerarContornos, OPCOES_TEXTO_PADRAO } from "../src/esboco/texto";
import { passoAte } from "../src/esboco/padraoAte";

const require = createRequire(import.meta.url);
const OC = await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
setOC(OC);
const solver = await SolverEsboco.criar();

let falhas = 0;
function confere(nome: string, obtido: number, esperado: number, tol = 1e-3) {
  const ok = Math.abs(obtido - esperado) <= tol * Math.max(1, Math.abs(esperado));
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}: ${obtido.toFixed(3)} (esperado ${esperado.toFixed(3)})`);
}
function verdade(nome: string, v: boolean) {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}`);
}

const plano = (p: "XY" | "XZ" | "YZ" = "XY", d = 0) => novoEsboco(1, { tipo: "plano", plano: p, deslocamento: d });
const extrusao = (esb: FeatureEsboco, prof: number, cortar = false): FeatureExtrusao => ({
  ...(novaFeature("extrusao", 1) as FeatureExtrusao), esboco: esb.id, profundidade: prof, operacao: cortar ? "cortar" : "adicionar",
});

// 1. Retângulo 60×40 com canto na origem, furo Ø20 no centro: tudo cotado → totalmente definido
{
  const e = plano();
  const a = op.ponto(e, { x: 1, y: 2 }), c = op.ponto(e, { x: 50, y: 35 });
  const [l1, l2] = op.retangulo(e, a, c);
  op.restringir(e, { tipo: "coincidente", a, b: ORIGEM });
  op.restringir(e, { tipo: "distancia", a: l1.id, valor: 60 });
  op.restringir(e, { tipo: "distancia", a: l2.id, valor: 40 });
  const cc = op.ponto(e, { x: 25, y: 18 });
  const furo = op.circulo(e, cc, 8);
  op.restringir(e, { tipo: "diametro", a: furo.id, valor: 20 });
  op.restringir(e, { tipo: "distanciaH", a, b: cc, valor: 30 });
  op.restringir(e, { tipo: "distanciaV", a, b: cc, valor: 20 });
  const r = solver.resolver(e);
  verdade("retângulo com furo totalmente definido", r.definicao === "definido" && r.gl === 0);
  verdade("análise por entidade: nada livre", solver.livres(e).size === 0);
  const sol = regenerar([e, extrusao(e, 10)]);
  confere("volume placa com furo", sol.volume ?? 0, 60 * 40 * 10 - Math.PI * 100 * 10);

  // cota extra conflitante
  e.restricoes.push({ id: "x", tipo: "distanciaH", a, b: cc, valor: 10 });
  verdade("cota conflitante detectada", solver.resolver(e).conflitantes.includes("x"));
}

// 2. Rasgo: comprimento entre centros 40, raio 6 → área = 40·12 + π·36
{
  const e = plano();
  const c1 = op.ponto(e, { x: 0, y: 0 }, ORIGEM), c2 = op.ponto(e, { x: 38, y: 1 });
  const geos = op.rasgo(e, c1, c2, 5);
  op.restringir(e, { tipo: "horizontal", a: c1, b: c2 });
  op.restringir(e, { tipo: "distancia", a: c1, b: c2, valor: 40 });
  op.restringir(e, { tipo: "raio", a: geos[1].id, valor: 6 });
  const r = solver.resolver(e);
  verdade(`rasgo resolvido (${r.definicao}, ${r.gl} GL)`, r.ok && r.definicao === "definido");
  const sol = regenerar([e, extrusao(e, 5)]);
  confere("volume rasgo", sol.volume ?? 0, (40 * 12 + Math.PI * 36) * 5);
}

// 3. Polígono hexagonal de circunraio 10 → área = 3√3/2 · r²
{
  const e = plano("XZ", 0);
  const c = op.ponto(e, { x: 0, y: 0 }, ORIGEM);
  const g = op.poligono(e, c, { x: 9, y: 0 }, 6);
  op.restringir(e, { tipo: "raio", a: g[0].id, valor: 10 });
  solver.resolver(e);
  const sol = regenerar([e, extrusao(e, 4)]);
  confere("volume hexágono", sol.volume ?? 0, ((3 * Math.sqrt(3)) / 2) * 100 * 4);
}

// 4. Revolução: retângulo 10×20 afastado 10 do eixo (linha de construção vertical) → tubo
{
  const e = plano("XZ");
  const a = op.ponto(e, { x: 10, y: 0 }), c = op.ponto(e, { x: 20, y: 20 });
  op.retangulo(e, a, c);
  const o = op.ponto(e, { x: 0, y: 0 }, ORIGEM), t = op.ponto(e, { x: 0, y: 30 });
  op.linha(e, o, t, true);
  const rev: FeatureRevolucao = { ...(novaFeature("revolucao", 1) as FeatureRevolucao), esboco: e.id };
  const sol = regenerar([e, rev]);
  confere("volume revolução", sol.volume ?? 0, Math.PI * (400 - 100) * 20);
}

// 5. Aparar: duas linhas em cruz; aparar um braço deixa 3 segmentos
{
  const e = plano();
  const h = op.linha(e, op.ponto(e, { x: -10, y: 0 }), op.ponto(e, { x: 10, y: 0 }));
  op.linha(e, op.ponto(e, { x: 0, y: -10 }), op.ponto(e, { x: 0, y: 10 }));
  op.aparar(e, h.id, { x: 5, y: 0 });
  const comp = e.geos.map((g) => (g.tipo === "linha" ? Math.hypot(...[g.p1, g.p2].map((id) => e.pontos.find((p) => p.id === id)!).reduce((d, p, i) => (i ? [p.x - d[0], p.y - d[1]] : [p.x, p.y]), [0, 0] as number[])) : 0));
  verdade("aparar linha em cruz", e.geos.length === 2 && Math.abs(comp[0] - 10) < 1e-9);
  // círculo cortado por linha vira arco
  const e2 = plano();
  const ci = op.circulo(e2, op.ponto(e2, { x: 0, y: 0 }), 10);
  op.linha(e2, op.ponto(e2, { x: -20, y: 5 }), op.ponto(e2, { x: 20, y: 5 }));
  op.aparar(e2, ci.id, { x: 0, y: 10 });
  verdade("aparar círculo vira arco", e2.geos.find((g) => g.id === ci.id)?.tipo === "arco");
}

// 4c. Cota angular entre linhas quase paralelas (1°): o arco fica no setor do ângulo cotado, junto
// das linhas, mesmo com o texto ao lado (antes desenhava o setor de 179° atravessando a tela)
{
  const e = plano();
  const a = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 0, y: 100 }));
  const s1 = Math.sin(Math.PI / 180), c1 = Math.cos(Math.PI / 180);
  const b = op.linha(e, op.ponto(e, { x: 2, y: 0 }), op.ponto(e, { x: 2 + 100 * s1, y: 100 * c1 }));
  const cota = { id: "ang", tipo: "angulo", a: a.id, b: b.id, valor: 1, texto: { x: 40, y: 80 } } as const;
  confere("cota angular de 1°: valor medido", medirCota(cota as never, e), 1, 1e-6);
  const g = geometriaAngulo(cota as never, e)!;
  confere("cota angular: abertura do setor = 1°", ((g.a1 - g.a0) * 180) / Math.PI, 1, 1e-6);
  const d = desenharCota(cota as never, e, 0.2)!;
  const angs = d.segmentos.map((p) => Math.atan2(p.y - g.O.y, p.x - g.O.x));
  const leque = ((Math.max(...angs) - Math.min(...angs)) * 180) / Math.PI;
  // o arco vai só até o texto (extensão) e cobre o setor de 1°: nunca os 179° do outro lado
  const ateTexto = (Math.abs(Math.atan2(80 - g.O.y, 40 - g.O.x) - (g.a0 + g.a1) / 2) * 180) / Math.PI;
  verdade(`cota angular: traços só entre as linhas e o texto (${leque.toFixed(2)}° ≤ ${(ateTexto + 2).toFixed(2)}°, não 179°)`, leque <= ateTexto + 2);
  const tp = textoPadrao(cota as never, e, 0.2);
  const at = Math.atan2(tp.y - g.O.y, tp.x - g.O.x);
  verdade("cota angular: texto padrão dentro do setor", at >= Math.min(g.a0, g.a1) - 1e-9 && at <= Math.max(g.a0, g.a1) + 1e-9);
  // ângulo de 90° num canto: o setor é o de 90°, do lado das linhas
  const e2 = plano();
  const o = op.ponto(e2, { x: 0, y: 0 });
  const h = op.linha(e2, o, op.ponto(e2, { x: 50, y: 0 })), v = op.linha(e2, o, op.ponto(e2, { x: 0, y: 50 }));
  const g2 = geometriaAngulo({ id: "a2", tipo: "angulo", a: h.id, b: v.id, valor: 90 } as never, e2)!;
  confere("cota angular de 90°: setor no 1º quadrante (início)", (g2.a0 * 180) / Math.PI, 0, 1e-6);
  confere("cota angular de 90°: setor no 1º quadrante (fim)", (g2.a1 * 180) / Math.PI, 90, 1e-6);
}

// 4d. Cota aplicada em passos: chega no valor e a geometria fica do mesmo lado
{
  const e = plano();
  const o = op.ponto(e, { x: 0, y: 0 }), pa = op.ponto(e, { x: 50, y: 0 }), pb = op.ponto(e, { x: 28, y: 28 });
  const la = op.linha(e, o, pa), lb = op.linha(e, o, pb);
  op.restringir(e, { tipo: "coincidente", a: o, b: ORIGEM });
  op.restringir(e, { tipo: "horizontal", a: la.id });
  op.restringir(e, { tipo: "distancia", a: la.id, valor: 50 });
  op.restringir(e, { tipo: "distancia", a: lb.id, valor: 40 });
  const id = op.restringir(e, { tipo: "angulo", a: la.id, b: lb.id, valor: 45 });
  solver.resolver(e);
  const c = e.restricoes.find((r) => r.id === id) as { valor: number; tipo: string };
  const r = aplicarValorGradual(solver, e, c, 170);
  const q = e.pontos.find((p) => p.id === pb)!;
  verdade("cota em passos: resolveu", r.ok);
  confere("cota em passos: ângulo final 170°", medirCota(c as never, e), 170, 1e-4);
  verdade("cota em passos: braço continua em cima (y > 0)", q.y > 0);
}

// 4d2. Perfil do Johann (10/11/2026): aba de cima com cota 80, perna à direita com cota 3 entre as
// verticais, canto interno na origem. Reduzir 80 → 30 de uma vez espelhava a perna (canto em x = −3)
// e o contorno se cruzava; em passos a perna fica do lado certo (x = +3) e nada cruza.
{
  const { encontrarLacos, cruzamentoDoLaco } = await import("../src/esboco/geometria");
  const e = novoEsboco(1, { tipo: "plano", plano: "YZ", deslocamento: 0 });
  const P = [[-77, 3], [3, 3], [3, -52], [0, -52], [0, 0], [-77, 0]].map(([x, y], i) => (i === 4 ? ORIGEM : op.ponto(e, { x, y })));
  const L = P.map((p, i) => op.linha(e, p, P[(i + 1) % 6]));
  L.forEach((l, i) => op.restringir(e, { tipo: i % 2 ? "vertical" : "horizontal", a: l.id }));
  const id80 = op.restringir(e, { tipo: "distancia", a: L[0].id, valor: 80 });
  op.restringir(e, { tipo: "distancia", a: L[1].id, b: L[3].id, valor: 3 });
  solver.resolver(e);
  const c = e.restricoes.find((r) => r.id === id80) as { valor: number; tipo: string };
  const r = aplicarValorGradual(solver, e, c, 30);
  const canto = e.pontos.find((q) => q.id === P[1])!;
  verdade("perfil 80 → 30: resolveu", r.ok);
  confere("perfil 80 → 30: perna do lado certo (canto em x = +3)", canto.x, 3, 1e-6);
  verdade("perfil 80 → 30: contorno sem cruzamento", !encontrarLacos(e).some((l) => cruzamentoDoLaco(l)));
  const linha0 = e.geos.find((g) => g.id === L[0].id) as { p1: string; p2: string };
  const pt = (id: string) => (id === ORIGEM ? { x: 0, y: 0 } : e.pontos.find((q) => q.id === id)!);
  confere("perfil 80 → 30: aba com 30", Math.hypot(pt(linha0.p2).x - pt(linha0.p1).x, pt(linha0.p2).y - pt(linha0.p1).y), 30, 1e-6);
}

// 4d3. Filete de esboço no canto da origem (Johann, 10/11/2026): o canto vira canto virtual; mudar o raio
// 3 → 8 não "puxa" o esboço e a cota de 67 (comprimento da linha) passa a medir do canto virtual
{
  for (const modo of ["origem como ponta", "coincidente com a origem", "chanfro"]) {
    const e = plano();
    const xy = [[0, 0], [67, 0], [67, -41], [40, -41], [40, -67], [0, -67]];
    const P = xy.map(([x, y], i) => (i === 0 && modo === "origem como ponta" ? ORIGEM : op.ponto(e, { x, y })));
    if (modo !== "origem como ponta") op.restringir(e, { tipo: "coincidente", a: P[0], b: ORIGEM });
    const L = P.map((p, i) => op.linha(e, p, P[(i + 1) % 6]));
    L.forEach((l, i) => op.restringir(e, { tipo: i % 2 ? "vertical" : "horizontal", a: l.id }));
    op.restringir(e, { tipo: "distancia", a: L[0].id, valor: 67 });
    op.restringir(e, { tipo: "distancia", a: L[1].id, valor: 41 });
    solver.resolver(e);
    const pt = (id: string) => (id === ORIGEM ? { x: 0, y: 0 } : e.pontos.find((q) => q.id === id)!);
    if (modo === "chanfro") {
      op.chanfroEsboco(e, P[0], 5);
      const r = solver.resolver(e);
      verdade(`chanfro no canto da origem: resolve e o canto oposto fica em (67; −41)`, r.ok && Math.abs(pt(P[2]).x - 67) < 1e-6 && Math.abs(pt(P[2]).y + 41) < 1e-6);
      continue;
    }
    op.fileteEsboco(e, P[0], 3, true);
    solver.resolver(e);
    confere(`filete (${modo}): canto oposto x antes do raio mudar`, pt(P[2]).x, 67, 1e-6);
    const cota = e.restricoes.find((r) => r.tipo === "raio") as { valor: number; tipo: string };
    const r = aplicarValorGradual(solver, e, cota, 8);
    verdade(`filete (${modo}): raio 3 → 8 resolve`, r.ok);
    confere(`filete (${modo}): canto oposto x depois do raio 8`, pt(P[2]).x, 67, 1e-6);
    confere(`filete (${modo}): canto oposto y depois do raio 8`, pt(P[2]).y, -41, 1e-6);
    if (modo !== "origem como ponta") confere(`filete (${modo}): canto virtual continua na origem`, Math.hypot(pt(P[0]).x, pt(P[0]).y), 0, 1e-6);
  }
}

// 4d4. "Entidades a filetar": vários cantos de uma vez, filetes iguais com uma cota só (mudar a cota
// muda todos); sem iguais, cada um com a sua cota
{
  const ret = () => {
    const e = plano();
    const a = op.ponto(e, { x: 0, y: 0 }), c = op.ponto(e, { x: 60, y: 40 });
    const ls = op.retangulo(e, a, c);
    op.restringir(e, { tipo: "coincidente", a, b: ORIGEM });
    op.restringir(e, { tipo: "distancia", a: ls[0].id, valor: 60 });
    op.restringir(e, { tipo: "distancia", a: ls[1].id, valor: 40 });
    solver.resolver(e);
    const cantos = [...new Set(ls.flatMap((l) => [(l as { p1: string }).p1, (l as { p2: string }).p2]))].filter((p) => op.ehCantoDeLinhas(e, p));
    return { e, cantos };
  };
  const g = ret();
  verdade("retângulo: 4 cantos aceitam filete", g.cantos.length === 4);
  const r = op.filetesEsboco(g.e, g.cantos, 5, true, true);
  verdade("4 filetes criados de uma vez", r.arcos.length === 4 && !r.falharam.length);
  const cotasR = g.e.restricoes.filter((x) => x.tipo === "raio");
  verdade("filetes iguais: uma cota de raio só e 3 relações de igualdade", cotasR.length === 1 && g.e.restricoes.filter((x) => x.tipo === "igual").length === 3);
  const c = cotasR[0] as { valor: number; tipo: string };
  verdade("grupo resolve", aplicarValorGradual(solver, g.e, c, 8).ok);
  const raios = g.e.geos.filter((x) => x.tipo === "arco").map((x) => (x as { r: number }).r);
  verdade(`mudar a cota de um filete muda todos (${raios.map((x) => x.toFixed(2)).join(", ")})`, raios.length === 4 && raios.every((x) => Math.abs(x - 8) < 1e-6));
  const pt = (id: string) => (id === ORIGEM ? { x: 0, y: 0 } : g.e.pontos.find((q) => q.id === id)!);
  const oposto = g.cantos.map(pt).reduce((m, q) => (q.x + q.y > m.x + m.y ? q : m));
  verdade("retângulo continua 60 × 40 (cantos virtuais)", Math.abs(oposto.x - 60) < 1e-6 && Math.abs(oposto.y - 40) < 1e-6);
  const h = ret();
  const r2 = op.filetesEsboco(h.e, h.cantos, 5, true, false);
  verdade("sem iguais: cada filete com a sua cota", r2.arcos.length === 4 && h.e.restricoes.filter((x) => x.tipo === "raio").length === 4);
  const k = ret();
  const r3 = op.filetesEsboco(k.e, k.cantos, 45, true, true);
  verdade("raio grande demais: os cantos que não cabem são avisados", r3.falharam.length === 4 && !r3.arcos.length);
}

// 4d5. Canto formado por pontos coincidentes por RELAÇÃO (passos do Johann): duas linhas desenhadas
// separadas → Coincidente entre as pontas → Coincidente do canto com a origem → filete/chanfro tocando
// o canto. Antes: "Esse ponto não é um canto entre duas linhas." O canto continua preso à origem.
{
  const montar = (origemEm: "ponta1" | "ponta2") => {
    const e = plano();
    const a1 = op.ponto(e, { x: 40, y: 1.2 }), a2 = op.ponto(e, { x: 0.8, y: 0.6 });
    const b1 = op.ponto(e, { x: -0.5, y: 0.3 }), b2 = op.ponto(e, { x: 0.4, y: 30 });
    const L1 = op.linha(e, a1, a2), L2 = op.linha(e, b1, b2);
    op.restringir(e, { tipo: "horizontal", a: L1.id });
    op.restringir(e, { tipo: "vertical", a: L2.id });
    op.restringir(e, { tipo: "coincidente", a: a2, b: b1 }); // une as pontas
    op.restringir(e, { tipo: "coincidente", a: origemEm === "ponta1" ? a2 : b1, b: ORIGEM }); // canto na origem
    op.restringir(e, { tipo: "distancia", a: L1.id, valor: 40 });
    op.restringir(e, { tipo: "distancia", a: L2.id, valor: 30 });
    const r0 = solver.resolver(e);
    return { e, a1, a2, b1, b2, L1, L2, ok0: r0.ok && r0.definicao === "definido" };
  };
  const pt = (e: FeatureEsboco, id: string) => (id === ORIGEM ? { x: 0, y: 0 } : e.pontos.find((q) => q.id === id)!);
  const distOrigemReta = (e: FeatureEsboco, l: { p1: string; p2: string }) => {
    const p = pt(e, l.p1), q = pt(e, l.p2);
    return Math.abs(p.x * q.y - p.y * q.x) / Math.hypot(q.x - p.x, q.y - p.y);
  };
  for (const origemEm of ["ponta1", "ponta2"] as const)
    for (const tocado of ["a2", "b1", "origem"] as const) {
      const g = montar(origemEm);
      const nome = `canto por relação (origem na ${origemEm}, toque em ${tocado})`;
      const id = tocado === "a2" ? g.a2 : tocado === "b1" ? g.b1 : ORIGEM;
      verdade(`${nome}: esboço inicial totalmente definido`, g.ok0);
      verdade(`${nome}: aceito como canto`, op.ehCantoDeLinhas(g.e, id));
      const arco = op.fileteEsboco(g.e, id, 3, true);
      const r = solver.resolver(g.e);
      verdade(`${nome}: filete criado e resolve sem conflito`, !!arco && r.ok && !r.conflitantes.length && r.definicao === "definido");
      verdade(`${nome}: as linhas continuam passando pela origem (canto virtual preso)`, distOrigemReta(g.e, g.L1) < 1e-6 && distOrigemReta(g.e, g.L2) < 1e-6);
      confere(`${nome}: ponta oposta da horizontal`, pt(g.e, g.a1).x, 40, 1e-6);
      confere(`${nome}: ponta oposta da vertical`, pt(g.e, g.b2).y, 30, 1e-6);
      const cota = g.e.restricoes.find((x) => x.tipo === "raio") as { valor: number; tipo: string };
      verdade(`${nome}: raio 3 → 6 resolve e o canto fica na origem`, aplicarValorGradual(solver, g.e, cota, 6).ok && distOrigemReta(g.e, g.L1) < 1e-6 && Math.abs(pt(g.e, g.a1).x - 40) < 1e-6);
    }
  {
    const g = montar("ponta1");
    const l = op.chanfroEsboco(g.e, g.b1, 5);
    const r = solver.resolver(g.e);
    verdade("chanfro no canto por relação: criado, resolve e continua preso à origem", !!l && r.ok && !r.conflitantes.length && distOrigemReta(g.e, g.L1) < 1e-6 && distOrigemReta(g.e, g.L2) < 1e-6);
    confere("chanfro no canto por relação: ponta oposta da horizontal", pt(g.e, g.a1).x, 40, 1e-6);
  }
  {
    // canto fora da origem, só com a relação entre as pontas, e uma cota até o canto
    const e = plano();
    const a1 = op.ponto(e, { x: 50, y: 10 }), a2 = op.ponto(e, { x: 10, y: 10 });
    const b1 = op.ponto(e, { x: 10.5, y: 9.7 }), b2 = op.ponto(e, { x: 10, y: 40 });
    const L1 = op.linha(e, a1, a2), L2 = op.linha(e, b1, b2);
    op.restringir(e, { tipo: "coincidente", a: a2, b: b1 });
    op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: b1, valor: 10 });
    solver.resolver(e);
    verdade("canto solto por relação: aceito", op.ehCantoDeLinhas(e, a2));
    verdade("três linhas no mesmo grupo não são canto", (() => {
      const e2 = structuredClone(e);
      const c3 = op.ponto(e2, { x: 10, y: 10 }), c4 = op.ponto(e2, { x: 0, y: 0 });
      op.linha(e2, c3, c4);
      op.restringir(e2, { tipo: "coincidente", a: c3, b: a2 });
      return !op.ehCantoDeLinhas(e2, a2);
    })());
    const arco = op.fileteEsboco(e, a2, 2);
    const r = solver.resolver(e);
    const cotaH = e.restricoes.find((x) => x.tipo === "distanciaH")!;
    verdade("canto solto por relação: filete resolve e a cota até o canto continua (no canto virtual)",
      !!arco && r.ok && !!cotaH && op.referencias(cotaH).every((x) => x === ORIGEM || e.pontos.some((q) => q.id === x)));
    verdade("canto solto por relação: as duas pontas viraram um canto virtual só (sem coincidência sobrando)",
      !e.restricoes.some((x) => x.tipo === "coincidente" && x.a === x.b) && [a2, b1].filter((x) => e.pontos.some((q) => q.id === x)).length === 1 && !!L1 && !!L2);
  }
}

// 4e. Teclado-calculadora das cotas: normal e científico (trigonométricas em graus)
{
  const casos: [string, number][] = [
    ["12,5", 12.5], ["20÷2", 10], ["3×4+1", 13], ["−4×2", -8], ["2π", 2 * Math.PI], ["sin(30)", 0.5], ["cos(60)", 0.5],
    ["tan(45)", 1], ["√(16)+1", 5], ["3^2", 9], ["2^0,5", Math.SQRT2], ["asin(1)", 90], ["acos(0)", 90], ["atan(1)", 45],
    ["log(100)", 2], ["ln(1)", 0], ["2(3+1)", 8], ["(60−10)÷2", 25],
  ];
  for (const [t, v] of casos) confere(`teclado: ${t}`, avaliarTeclado(t), v, 1e-9);
  verdade("teclado: expressão incompleta (5+) é inválida", Number.isNaN(avaliarTeclado("5+")));
  verdade("teclado: vazio é inválido", Number.isNaN(avaliarTeclado("")));
}

// 5a. Dividir entidades: linha em 30/70 e arco ao meio, com o ponto em comum
{
  const e = plano();
  const l = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 10, y: 0 }));
  const pid = op.dividir(e, l.id, { x: 3, y: 0.2 });
  const p = e.pontos.find((x) => x.id === pid);
  const linhas = e.geos.filter((g) => g.tipo === "linha");
  verdade("dividir linha: duas linhas e ponto em (3; 0)", linhas.length === 2 && !!p && Math.abs(p.x - 3) < 1e-9 && Math.abs(p.y) < 1e-9);
  verdade("dividir linha: partes colineares", e.restricoes.some((r) => r.tipo === "colinear"));
  verdade("dividir na ponta não faz nada", op.dividir(e, l.id, { x: 0, y: 0 }) === null);
  const e2 = plano();
  const c = op.ponto(e2, { x: 0, y: 0 });
  const ar = op.arco(e2, c, op.ponto(e2, { x: 10, y: 0 }), op.ponto(e2, { x: -10, y: 0 }));
  const q = op.dividir(e2, ar.id, { x: 0, y: 11 });
  const pq = e2.pontos.find((x) => x.id === q);
  verdade("dividir arco: dois arcos e ponto em (0; 10)", e2.geos.filter((g) => g.tipo === "arco").length === 2 && !!pq && Math.abs(pq.x) < 1e-9 && Math.abs(pq.y - 10) < 1e-9);
  verdade("dividir círculo: não divide (sem início/fim)", op.dividir(e2, op.circulo(e2, c, 5).id, { x: 5, y: 0 }) === null);
}

// 5b. Prévia do aparar/estender: mostra o trecho certo sem mexer no esboço
{
  const e = plano();
  const h = op.linha(e, op.ponto(e, { x: -10, y: 0 }), op.ponto(e, { x: 10, y: 0 }));
  op.linha(e, op.ponto(e, { x: 0, y: -10 }), op.ponto(e, { x: 0, y: 10 }));
  op.linha(e, op.ponto(e, { x: 5, y: -10 }), op.ponto(e, { x: 5, y: 10 }));
  const antes = JSON.stringify(e);
  const [t1] = op.trechoAparado(e, h.id, { x: 2, y: 0 });
  verdade("prévia do aparar: trecho entre as interseções (0 a 5)", t1.length === 2 && Math.abs(t1[0].x) < 1e-9 && Math.abs(t1[1].x - 5) < 1e-9);
  const [t2] = op.trechoAparado(e, h.id, { x: 8, y: 0 });
  verdade("prévia do aparar: ponta solta (5 a 10)", Math.abs(t2[0].x - 5) < 1e-9 && Math.abs(t2[1].x - 10) < 1e-9);
  verdade("prévia do aparar não altera o esboço", JSON.stringify(e) === antes);
  const c = plano();
  const ci = op.circulo(c, op.ponto(c, { x: 0, y: 0 }), 10);
  op.linha(c, op.ponto(c, { x: -20, y: 5 }), op.ponto(c, { x: 20, y: 5 }));
  const [arco] = op.trechoAparado(c, ci.id, { x: 0, y: 10 });
  verdade("prévia do aparar no círculo: arco de cima (y ≥ 5)", arco.every((p) => p.y >= 5 - 1e-9) && arco.length > 10);
  const x = plano();
  const lx = op.linha(x, op.ponto(x, { x: 0, y: 0 }), op.ponto(x, { x: 10, y: 0 }));
  op.linha(x, op.ponto(x, { x: 30, y: -10 }), op.ponto(x, { x: 30, y: 10 }));
  const est = op.trechoEstendido(x, lx.id, { x: 9, y: 0 });
  verdade("prévia do estender: de 10 até 30", !!est && Math.abs(est[0].x - 10) < 1e-9 && Math.abs(est[1].x - 30) < 1e-9);
}

// 6. Offset de retângulo 20×10 para fora em 2 → 24×14
{
  const e = plano();
  const ls = op.retangulo(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 20, y: 10 }));
  const novas = op.deslocar(e, ls.map((l) => l.id), 2);
  const e2: FeatureEsboco = { ...e, geos: e.geos.filter((g) => novas.includes(g.id)) };
  const area = encontrarLacos(e2)[0].poligono;
  let A = 0;
  for (let i = 0; i < area.length; i++) A += area[i].x * area[(i + 1) % area.length].y - area[(i + 1) % area.length].x * area[i].y;
  confere("offset para fora", Math.abs(A / 2), 24 * 14);
  verdade("offset resolve sem conflito", solver.resolver(e).conflitantes.length === 0);
}

// 7. Espelhar meio perfil em torno do eixo V e extrudar: retângulo 2×(10×10)
{
  const e = plano();
  const p0 = op.ponto(e, { x: 0, y: 0 }), p1 = op.ponto(e, { x: 10, y: 0 }), p2 = op.ponto(e, { x: 10, y: 10 }), p3 = op.ponto(e, { x: 0, y: 10 });
  const ids = [op.linha(e, p0, p1), op.linha(e, p1, p2), op.linha(e, p2, p3)].map((g) => g.id);
  op.espelhar(e, ids, EIXO_V);
  const r = solver.resolver(e);
  verdade("espelhar resolve", r.ok && r.conflitantes.length === 0);
  const sol = regenerar([e, extrusao(e, 1)]);
  confere("volume espelhado", sol.volume ?? 0, 200);
  void EIXO_H;
}

// 8. Arrasto: ponto livre segue o dedo; ponto fixado na origem não sai
{
  const e = plano();
  const a = op.ponto(e, { x: 0, y: 0 }), b = op.ponto(e, { x: 10, y: 0 });
  op.linha(e, a, b);
  op.restringir(e, { tipo: "coincidente", a, b: ORIGEM });
  solver.resolver(e, { pontos: [{ id: b, x: 20, y: 5 }] });
  const pb = e.pontos.find((p) => p.id === b)!, pa = e.pontos.find((p) => p.id === a)!;
  verdade("arrasto move ponto livre", Math.abs(pb.x - 20) < 1e-6 && Math.abs(pb.y - 5) < 1e-6);
  verdade("origem continua presa", Math.hypot(pa.x, pa.y) < 1e-9);
}

// 9. Perfil aberto dá erro claro
{
  const e = plano();
  op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 10, y: 0 }));
  const sol = regenerar([e, extrusao(e, 3)]);
  verdade(`perfil aberto → erro "${sol.erros[0]?.mensagem}"`, /aberto/.test(sol.erros[0]?.mensagem ?? ""));
}

// 10. Ferramentas da Fase 3: retângulo pelo centro, filete/chanfro de esboço, círculo perimetral,
//     arco tangente, estender, padrões e girar
{
  const e = plano();
  const c = op.ponto(e, { x: 0, y: 0 }, ORIGEM);
  const ls = op.retanguloCentro(e, c, { x: 20, y: 10 });
  const r = solver.resolver(e);
  verdade("retângulo pelo centro resolve", r.ok && r.conflitantes.length === 0);
  const canto = (ls[1] as { p1: string }).p1;
  verdade("filete de esboço no canto", !!op.fileteEsboco(e, canto, 3, true));
  verdade("chanfro de esboço no canto oposto", !!op.chanfroEsboco(e, (ls[3] as { p1: string }).p1, 2));
  const r2 = solver.resolver(e);
  verdade(`filete/chanfro resolvem (${r2.definicao})`, r2.ok && r2.conflitantes.length === 0);
  const sol = regenerar([e, extrusao(e, 1)]);
  confere("área com filete r3 e chanfro 2", sol.volume ?? 0, 40 * 20 - (9 - (Math.PI * 9) / 4) - 2);

  const e2 = plano();
  const ci = op.circulo3Pontos(e2, { x: 10, y: 0 }, { x: 0, y: 10 }, { x: -10, y: 0 });
  confere("círculo perimetral: raio", ci?.r ?? 0, 10);
  const l = op.linha(e2, op.ponto(e2, { x: 30, y: 0 }), op.ponto(e2, { x: 40, y: 0 }));
  const at = op.arcoTangente(e2, l.p2, { x: 40, y: 20 });
  confere("arco tangente: raio", at?.r ?? 0, 10);
  verdade("arco tangente resolve", solver.resolver(e2).conflitantes.length === 0);

  const e3 = plano();
  const h = op.linha(e3, op.ponto(e3, { x: 0, y: 0 }), op.ponto(e3, { x: 5, y: 0 }));
  op.linha(e3, op.ponto(e3, { x: 20, y: -5 }), op.ponto(e3, { x: 20, y: 5 }));
  op.estender(e3, h.id, { x: 5, y: 0 });
  const p2 = e3.pontos.find((p) => p.id === h.p2)!;
  confere("estender até a linha vertical", p2.x, 20);

  const e4 = plano();
  const cc = op.circulo(e4, op.ponto(e4, { x: 20, y: 0 }), 2);
  op.padraoCircularEsboco(e4, [cc.id], { centro: { x: 0, y: 0 }, n: 6, angulo: 360 });
  verdade("padrão circular de esboço: 6 círculos", e4.geos.filter((g) => g.tipo === "circulo").length === 6);
  op.padraoLinearEsboco(e4, [cc.id], { n1: 3, esp1: 10, ang1: 90 });
  verdade("padrão linear de esboço: +2", e4.geos.filter((g) => g.tipo === "circulo").length === 8);
  op.transformar(e4, [cc.id], op.girar({ x: 0, y: 0 }, 90), false);
  const centro = e4.pontos.find((p) => p.id === (cc as { c: string }).c)!;
  verdade("girar 90° move o centro para (0; 20)", Math.abs(centro.x) < 1e-9 && Math.abs(centro.y - 20) < 1e-9);
}

// 11. Referências do modelo 3D: aresta/vértice projetados no plano do esboço, fixos
{
  const e = plano("XY", 10);
  const r = referencial(e.suporte);
  const aresta = { tipo: "aresta" as const, ass: { geom: "linha" as const, a: [-40, -25, 10] as [number, number, number], b: [40, -25, 10] as [number, number, number], meio: [0, -25, 10] as [number, number, number], comprimento: 80 } };
  const pr = projetar(aresta, r);
  verdade("aresta reta projeta como linha", pr?.tipo === "linha");
  const ext = criarExterna(e, pr!, aresta);
  verdade("referência é construção e externa", !!ext.construcao && !!ext.externa);
  // linha do esboço colinear com a aresta do modelo
  const l = op.linha(e, op.ponto(e, { x: -10, y: -20 }), op.ponto(e, { x: 10, y: -18 }));
  op.restringir(e, { tipo: "colinear", a: l.id, b: ext.id });
  verdade("colinear com a aresta resolve", solver.resolver(e).conflitantes.length === 0);
  confere("linha foi para y = −25", e.pontos.find((p) => p.id === l.p1)!.y, -25);
  const pe = e.pontos.find((p) => p.id === (ext as { p1: string }).p1)!;
  confere("referência não se mexe", pe.x, -40);
  const circ = { tipo: "aresta" as const, ass: { geom: "circulo" as const, a: [20, 0, 10] as [number, number, number], b: [20, 0, 10] as [number, number, number], meio: [-10, 0, 10] as [number, number, number], comprimento: 2 * Math.PI * 10, centro: [10, 0, 10] as [number, number, number], eixo: [0, 0, 1] as [number, number, number], raio: 10 } };
  verdade("círculo paralelo projeta como círculo", projetar(circ, r)?.tipo === "circulo");
  const inclinado = { ...circ, ass: { ...circ.ass, eixo: [1, 0, 0] as [number, number, number] } };
  verdade("círculo inclinado não projeta (elipse)", projetar(inclinado, r) === null);
  // peça mudou: a aresta foi para y = −30
  const topo = { vertices: [], arestas: [{ ...aresta.ass, a: [-40, -30, 10] as [number, number, number], b: [40, -30, 10] as [number, number, number], meio: [0, -30, 10] as [number, number, number] }] };
  const res = atualizarExternas(e, topo, r);
  verdade("atualizar: 1 referência mudou", res.mudaram === 1 && res.perdidas === 0);
  solver.resolver(e);
  confere("linha acompanhou a aresta (y = −30)", e.pontos.find((p) => p.id === l.p1)!.y, -30);
  // referência sem uso some ao podar
  const v = criarExterna(e, { tipo: "ponto", p: { x: 5, y: 5 } }, { tipo: "vertice", p: [5, 5, 10] });
  verdade("vértice vira ponto", v.tipo === "ponto");
  podarExternas(e, new Set());
  verdade("podar: vértice sem uso removido, aresta usada fica", !e.geos.some((g) => g.id === v.id) && e.geos.some((g) => g.id === ext.id));
}

// 11b. Cota até a aresta da peça (10/11/2026): a referência fica oculta — não aparece, não se
// seleciona e nunca entra no perfil; a extrusão (cego e até o próximo) sai sem erro.
{
  const base = plano();
  op.retangulo(base, op.ponto(base, { x: -20, y: -10 }), op.ponto(base, { x: 20, y: 10 }));
  const bloco = extrusao(base, 10);
  const topo = regenerar([base, bloco]).topologia!;
  const arestaTopo = topo.arestas.find((a) => a.geom === "linha" && Math.abs(a.a[1] + 10) < 1e-6 && Math.abs(a.b[1] + 10) < 1e-6
    && Math.abs(a.a[2] - 10) < 1e-6 && Math.abs(a.b[2] - 10) < 1e-6)!;
  verdade("aresta de cima (y = −10, z = 10) encontrada", !!arestaTopo);
  const e = novoEsboco(3, { tipo: "face", origem: [0, 0, 10], normal: [0, 0, 1], eixoX: [1, 0, 0] } as never);
  const r = referencial(e.suporte);
  const ls = op.retangulo(e, op.ponto(e, { x: -10, y: -5 }), op.ponto(e, { x: 0, y: 3 }));
  const ref = { tipo: "aresta" as const, ass: arestaTopo };
  const ext = criarExterna(e, projetar(ref, r)!, ref, true);
  verdade("referência da cota é oculta e de construção", !!ext.oculta && !!ext.construcao && !!ext.externa);
  const canto = (ls[0] as { p1: string }).p1;
  e.restricoes.push({ id: "cotaPeca", tipo: "distancia", a: canto, b: ext.id, valor: 4 });
  verdade("cota até a aresta resolve sem conflito", solver.resolver(e).conflitantes.length === 0);
  confere("canto foi para 4 mm da aresta (y = −6)", e.pontos.find((p) => p.id === canto)!.y, -6);
  const lacos = encontrarLacos(e);
  const ocultos = idsOcultos(e);
  // a referência (y = −10, de x = −20 a 20) não pode aparecer em nenhum trecho do perfil
  const l0 = lacos[0];
  verdade("perfil: 1 contorno de 4 linhas, sem a referência", lacos.length === 1 && l0.tipo === "trechos" && l0.trechos.length === 4
    && l0.trechos.every((t) => t.a.y > -6.01 && t.b.y > -6.01 && Math.abs(t.a.x) <= 10.01 && Math.abs(t.b.x) <= 10.01));
  const tudo = idsNaSelecao(e, { tipo: "caixa", a: { x: -100, y: -100 }, b: { x: 100, y: 100 }, cruzando: true });
  verdade("caixa não pega a referência oculta", tudo.length === 4 && tudo.every((id) => !ocultos.has(id)));
  const area = 10 * 9;
  const ressalto = { ...extrusao(e, 5), id: "ressalto" };
  const rr = regenerar([base, bloco, e, ressalto]);
  verdade("extrusão com cota até a peça: sem erro", rr.erros.length === 0);
  confere("extrusão com cota até a peça: volume", rr.volume ?? NaN, 8000 + area * 5);
  const corte = { ...extrusao(e, 1, true), id: "corteProx", inverter: true, condicao: { tipo: "proximo" as const, dist: 0 } };
  const rc = regenerar([base, bloco, e, corte]);
  verdade("corte até o próximo com cota até a peça: sem erro", rc.erros.length === 0);
  confere("corte até o próximo: volume", rc.volume ?? NaN, 8000 - area * 10);
  // selecionar a mesma aresta (uso visível) cria outra referência: a da cota continua oculta
  const visivel = criarExterna(e, projetar(ref, r)!, ref);
  verdade("uso visível da mesma aresta não revela a referência da cota", visivel.id !== ext.id && !visivel.oculta && !!ext.oculta);
  verdade("cota de novo até a mesma aresta reaproveita a oculta", criarExterna(e, projetar(ref, r)!, ref, true).id === ext.id);
  // apagar a cota: a referência sem uso sai
  e.restricoes = e.restricoes.filter((x) => x.id !== "cotaPeca");
  podarExternas(e, new Set());
  verdade("sem a cota, a referência oculta é removida", !e.geos.some((g) => g.id === ext.id));

  // esboço antigo: linha visível criada só pela cota vira oculta; desde 03/12/2026 a usada só por relação também
  const velho = novoEsboco(4, { tipo: "face", origem: [0, 0, 10], normal: [0, 0, 1], eixoX: [1, 0, 0] } as never);
  const lv = op.retangulo(velho, op.ponto(velho, { x: -10, y: -5 }), op.ponto(velho, { x: 0, y: 3 }));
  const soCota = criarExterna(velho, projetar(ref, r)!, ref);
  velho.restricoes.push({ id: "cv", tipo: "distancia", a: (lv[0] as { p1: string }).p1, b: soCota.id, valor: 5 });
  const refV = { tipo: "vertice" as const, p: [20, 10, 10] as [number, number, number] };
  const comRel = criarExterna(velho, projetar(refV, r)!, refV);
  op.restringir(velho, { tipo: "coincidente", a: (lv[1] as { p2: string }).p2, b: (comRel as { p: string }).p });
  verdade("esboço antigo: referências só de cota/relação ocultadas (2)", ocultarRefsDeCota(velho) === 2 && !!soCota.oculta && !!comRel.oculta);
  verdade("esboço antigo: resolve e o perfil continua sem a referência", solver.resolver(velho).conflitantes.length === 0 && encontrarLacos(velho).length === 1);
}

// 11c. Relação com a peça não cria linha no esboço (03/12/2026, relato do Johann: linhas e pontos roxos
// "do nada" num esboço de retângulos sobre a face). Esboços antigos se corrigem ao abrir, sem perder nada.
{
  const e = plano("XY", 10);
  const r = referencial(e.suporte);
  const aresta = { tipo: "aresta" as const, ass: { geom: "linha" as const, a: [-40, -25, 10] as [number, number, number], b: [40, -25, 10] as [number, number, number], meio: [0, -25, 10] as [number, number, number], comprimento: 80 } };
  // como o encaixe antigo deixava: referência VISÍVEL + Colinear de um lado do retângulo
  const ls = op.retangulo(e, op.ponto(e, { x: -10, y: -24 }), op.ponto(e, { x: 10, y: -5 }));
  const lado = ls.find((g) => g.tipo === "linha" && Math.abs(e.pontos.find((q) => q.id === (g as { p1: string }).p1)!.y + 24) < 1e-9)!;
  const ext = criarExterna(e, projetar(aresta, r)!, aresta);
  op.restringir(e, { tipo: "colinear", a: lado.id, b: ext.id });
  // vértice da peça que virou o canto de outro retângulo (encaixe antigo no vértice)
  const v = criarExterna(e, { tipo: "ponto", p: { x: 30, y: 20 } }, { tipo: "vertice", p: [30, 20, 10] });
  const vp = (v as { p: string }).p;
  const ls2 = op.retangulo(e, vp, op.ponto(e, { x: 20, y: 12 }));
  // referência convertida de propósito (Converter entidades) com relação: continua visível
  const arestaC = { tipo: "aresta" as const, ass: { ...aresta.ass, a: [-40, 25, 10] as [number, number, number], b: [40, 25, 10] as [number, number, number], meio: [0, 25, 10] as [number, number, number] } };
  const conv = criarExterna(e, projetar(arestaC, r)!, arestaC);
  delete conv.construcao;
  const lc = op.linha(e, op.ponto(e, { x: -5, y: 22 }), op.ponto(e, { x: 5, y: 22 }));
  op.restringir(e, { tipo: "paralela", a: lc.id, b: conv.id });
  // referência sem uso (recém-escolhida para uma relação): não some antes da relação
  const solta = criarExterna(e, { tipo: "ponto", p: { x: -30, y: 0 } }, { tipo: "vertice", p: [-30, 0, 10] });
  const nRel = e.restricoes.filter((x) => x.tipo !== "fixo").length;
  const n = ocultarRefsAuxiliares(e, true);
  verdade("abrir: referência da relação e vértice do canto ficam ocultos (2)", n === 2 && !!ext.oculta && !!v.oculta, `n = ${n}`);
  verdade("convertida e referência sem uso continuam visíveis", !conv.oculta && !solta.oculta);
  const ocultos = idsOcultos(e);
  const canto = ls2.flatMap(pontosDaGeo);
  verdade("canto do retângulo ganhou ponto próprio, visível", !canto.includes(vp) && canto.every((id) => !ocultos.has(id)));
  verdade("nenhuma relação perdida (+1 Coincidente do canto)", e.restricoes.filter((x) => x.tipo !== "fixo").length === nRel + 1);
  const res = solver.resolver(e);
  verdade("resolve sem conflito", res.ok && !res.conflitantes.length, res.conflitantes.join(","));
  confere("lado continua colinear com a aresta (y = −25)", e.pontos.find((q) => q.id === (lado as { p1: string }).p1)!.y, -25);
  const c0 = e.pontos.find((q) => q.id === canto.find((id) => { const q = e.pontos.find((w) => w.id === id)!; return Math.hypot(q.x - 30, q.y - 20) < 1e-6; }))!;
  verdade("canto continua preso ao vértice da peça (30; 20)", !!c0);
  const lacos = encontrarLacos({ ...e, geos: e.geos.filter((g) => g.id !== conv.id && g.id !== lc.id) });
  verdade("perfis: os 2 retângulos, sem referência oculta", lacos.length === 2 && lacos.every((l) => l.tipo === "trechos" && l.trechos.length === 4));
  verdade("de novo: nada mais a ocultar", ocultarRefsAuxiliares(e, true) === 0);
}

// 12. Distanciador automático das cotas (mmPx = 0,1 → passo de 2,6 mm)
{
  const e = plano();
  const l = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 40, y: 0 }));
  const c = { id: "c", tipo: "distancia" as const, a: l.id, valor: 40 };
  const passo = PASSO_COTA_PX * 0.1;
  const perto = ajustarTextoCota(c, e, { x: 12, y: 0.8 }, 0.1);
  confere("cota perto da linha vai para 1 passo", perto.y, passo);
  confere("texto centrado na linha", perto.x, 20);
  confere("perto de 2 passos encaixa", ajustarTextoCota(c, e, { x: 30, y: -2 * passo - 0.3 }, 0.1).y, -2 * passo);
  confere("longe dos encaixes fica livre", ajustarTextoCota(c, e, { x: 30, y: 2.5 * passo }, 0.1).y, 2.5 * passo);
  const ci = op.circulo(e, op.ponto(e, { x: 100, y: 0 }), 10);
  const d = ajustarTextoCota({ id: "d", tipo: "diametro", a: ci.id, valor: 20 }, e, { x: 111, y: 0 }, 0.1);
  confere("diâmetro: 1 passo fora do círculo", d.x, 110 + passo);
}

// 13. Subfunções dos menus ▾: linha de ponto médio, paralelogramo, retângulo pelo centro por
// 3 pontos e rasgo em arco (área conferida pela extrusão de 1 mm)
{
  const e = plano();
  const m = op.ponto(e, { x: 5, y: 5 });
  const l = op.linhaPontoMedio(e, m, { x: 15, y: 5 });
  verdade("linha de ponto médio resolve", solver.resolver(e).conflitantes.length === 0);
  const p1 = e.pontos.find((p) => p.id === l.p1)!;
  confere("linha de ponto médio: ponta oposta em x = −5", p1.x, -5);

  const e2 = plano();
  op.paralelogramo(e2, op.ponto(e2, { x: 0, y: 0 }), op.ponto(e2, { x: 20, y: 0 }), { x: 25, y: 10 });
  verdade("paralelogramo resolve", solver.resolver(e2).conflitantes.length === 0);
  confere("paralelogramo: área base × altura", regenerar([e2, extrusao(e2, 1)]).volume ?? 0, 20 * 10);

  const e3 = plano();
  op.retanguloCentro3Pontos(e3, op.ponto(e3, { x: 0, y: 0 }), { x: 0, y: 5 }, { x: 8, y: 5 });
  verdade("retângulo pelo centro (3 pontos) resolve", solver.resolver(e3).conflitantes.length === 0);
  confere("retângulo pelo centro (3 pontos): 16 × 10", regenerar([e3, extrusao(e3, 1)]).volume ?? 0, 16 * 10);

  const e4 = plano();
  const c = op.ponto(e4, { x: 0, y: 0 });
  verdade("rasgo em arco criado", op.rasgoArco(e4, c, 20, 0, Math.PI / 2, 3).length === 4);
  verdade("rasgo em arco resolve", solver.resolver(e4).conflitantes.length === 0);
  // faixa anular de 90° (r 17..23) + duas meias-pontas de raio 3 (= um círculo)
  confere("rasgo em arco: área", regenerar([e4, extrusao(e4, 1)]).volume ?? 0, (Math.PI / 2) * (23 * 23 - 17 * 17) / 2 + Math.PI * 9);
}

// 14. Offset de entidades: bidirecional com tampas em arco (vira um rasgo) e um só lado com
// tampas em linha (retângulo); "geometria base" vira construção
{
  const e = plano();
  const l = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 40, y: 0 }));
  const novas = op.deslocar(e, [l.id], 3, { bidirecional: true, tampar: "arcos", baseConstrucao: true });
  verdade("offset bidirecional: 2 linhas + 2 arcos", novas.length === 4);
  verdade("geometria base vira construção", !!e.geos.find((g) => g.id === l.id)?.construcao);
  verdade("offset bidirecional resolve", solver.resolver(e).conflitantes.length === 0);
  confere("offset bidirecional com arcos: área do rasgo", regenerar([e, extrusao(e, 1)]).volume ?? 0, 40 * 6 + Math.PI * 9);

  const e2 = plano();
  const l2 = op.linha(e2, op.ponto(e2, { x: 0, y: 0 }), op.ponto(e2, { x: 40, y: 0 }));
  op.deslocar(e2, [l2.id], 3, { tampar: "linhas", cotar: false });
  verdade("offset sem cota", !e2.restricoes.some((r) => r.tipo === "distancia"));
  verdade("offset com tampas em linha resolve", solver.resolver(e2).conflitantes.length === 0);
  confere("offset com tampas em linha: 40 × 3", regenerar([e2, extrusao(e2, 1)]).volume ?? 0, 40 * 3);

  const e3 = plano();
  const ci = op.circulo(e3, op.ponto(e3, { x: 0, y: 0 }), 10);
  op.deslocar(e3, [ci.id], 2, { bidirecional: true, construcao: true });
  verdade("círculo bidirecional: r 8 e 12 de construção",
    e3.geos.filter((g) => g.tipo === "circulo" && g.construcao).map((g) => (g as { r: number }).r).sort().join() === "12,8");
}

// 15. Aparar: canto (duas linhas viram um L), dentro/fora entre dois limites e manter o
// trecho aparado como construção
{
  const e = plano();
  const h = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 30, y: 0 }));
  const v = op.linha(e, op.ponto(e, { x: 20, y: -10 }), op.ponto(e, { x: 20, y: 5 }));
  verdade("canto entre duas linhas", op.canto(e, h.id, { x: 5, y: 0 }, v.id, { x: 20, y: 3 }));
  const pts = new Map(e.pontos.map((p) => [p.id, p]));
  const comprimento = (l: { p1: string; p2: string }) => Math.hypot(pts.get(l.p2)!.x - pts.get(l.p1)!.x, pts.get(l.p2)!.y - pts.get(l.p1)!.y);
  confere("canto: horizontal até x = 20", comprimento(e.geos.find((g) => g.id === h.id) as never), 20);
  confere("canto: vertical de y = 0 a 5", comprimento(e.geos.find((g) => g.id === v.id) as never), 5);
  verdade("canto: ponto compartilhado", (e.geos.find((g) => g.id === h.id) as { p2: string }).p2 === (e.geos.find((g) => g.id === v.id) as { p1: string }).p1);

  const linhas = (fora: boolean, construcao: boolean) => {
    const e2 = plano();
    const b1 = op.linha(e2, op.ponto(e2, { x: 10, y: -5 }), op.ponto(e2, { x: 10, y: 5 }));
    const b2 = op.linha(e2, op.ponto(e2, { x: 30, y: -5 }), op.ponto(e2, { x: 30, y: 5 }));
    const alvo = op.linha(e2, op.ponto(e2, { x: 0, y: 0 }), op.ponto(e2, { x: 40, y: 0 }));
    const ok = op.apararEntre(e2, alvo.id, [b1.id, b2.id], !fora, construcao);
    const m = new Map(e2.pontos.map((p) => [p.id, p]));
    const soma = (c: boolean) => e2.geos.filter((g) => g.tipo === "linha" && !!g.construcao === c && g.id !== b1.id && g.id !== b2.id)
      .reduce((t, g) => t + Math.hypot(m.get((g as { p2: string }).p2)!.x - m.get((g as { p1: string }).p1)!.x, m.get((g as { p2: string }).p2)!.y - m.get((g as { p1: string }).p1)!.y), 0);
    return { ok, normal: soma(false), construcao: soma(true) };
  };
  const dentro = linhas(false, false);
  verdade("aparar dentro", dentro.ok);
  confere("aparar dentro: sobra 10 + 10", dentro.normal, 20);
  const fora = linhas(true, true);
  confere("aparar fora: sobra o trecho de 20 entre os limites", fora.normal, 20);
  confere("aparar fora: pontas viram construção (10 + 10)", fora.construcao, 20);

  const e3 = plano();
  const l = op.linha(e3, op.ponto(e3, { x: 0, y: 0 }), op.ponto(e3, { x: 10, y: 0 }));
  op.aparar(e3, l.id, { x: 5, y: 0 }, { construcao: true });
  verdade("aparar sem cortes com construção: vira construção", !!e3.geos.find((g) => g.id === l.id)?.construcao);
}

// 16. Padrões de esboço: linear 3 × 2 pulando (2, 2) com cota de espaçamento; circular sem
// espaçamento igual (passo de 30°) pulando a 3ª instância
{
  const e = plano();
  const c = op.circulo(e, op.ponto(e, { x: 0, y: 0 }), 2);
  const novas = op.padraoLinearEsboco(e, [c.id], { n1: 3, esp1: 10, ang1: 0, n2: 2, esp2: 15, ang2: 90, pular: [[2, 2]], cotar1: true, cotar2: true });
  verdade("linear 3 × 2 menos 1 pulada = 4 cópias", novas.length === 4);
  verdade("linear: cotas de espaçamento H e V", e.restricoes.some((r) => r.tipo === "distanciaH" && r.valor === 10) && e.restricoes.some((r) => r.tipo === "distanciaV" && r.valor === 15));
  const centros = e.geos.filter((g) => g.tipo === "circulo").map((g) => e.pontos.find((p) => p.id === (g as { c: string }).c)!);
  verdade("linear: (2, 2) ficou de fora", !centros.some((p) => Math.abs(p.x - 10) < 1e-9 && Math.abs(p.y - 15) < 1e-9));
  verdade("linear resolve", solver.resolver(e).conflitantes.length === 0);

  const e2 = plano();
  const c2 = op.circulo(e2, op.ponto(e2, { x: 20, y: 0 }), 2);
  const n2 = op.padraoCircularEsboco(e2, [c2.id], { centro: { x: 0, y: 0 }, n: 4, angulo: 30, igual: false, pular: [3], centroId: ORIGEM, cotarRaio: true });
  verdade("circular: 4 instâncias menos a 3ª = 2 cópias", n2.length === 2);
  const ult = e2.geos.find((g) => g.id === n2[1]) as { c: string };
  const q = e2.pontos.find((p) => p.id === ult.c)!;
  confere("circular: 4ª instância a 90°", (Math.atan2(q.y, q.x) * 180) / Math.PI, 90);
  verdade("circular: cota do raio", e2.restricoes.some((r) => r.tipo === "distancia" && r.a === ORIGEM && Math.abs((r as { valor: number }).valor - 20) < 1e-9));
}

// 16b. Padrões de esboço presos à semente (03/12/2026): as cópias seguem a semente, ficam sem grau de
// liberdade e o vínculo continua depois de salvar/reabrir; esboços antigos (sem o vínculo) seguem abrindo
{
  const P = (e: FeatureEsboco, id: string) => e.pontos.find((p) => p.id === id)!;
  const cota = (e: FeatureEsboco, id: string) => e.restricoes.find((r) => r.id === id) as { valor: number };
  const reabrir = (e: FeatureEsboco): FeatureEsboco => JSON.parse(JSON.stringify(e));

  // linear 1D: retângulo 10 × 5 totalmente definido, 3 instâncias a cada 20 mm
  {
    const e = plano();
    const a = op.ponto(e, { x: 0, y: 0 }), c = op.ponto(e, { x: 10, y: 5 });
    const [l1, l2] = op.retangulo(e, a, c);
    op.restringir(e, { tipo: "coincidente", a, b: ORIGEM });
    const largura = op.restringir(e, { tipo: "distancia", a: l1.id, valor: 10 });
    op.restringir(e, { tipo: "distancia", a: l2.id, valor: 5 });
    verdade("linear 1D: semente definida", solver.resolver(e).definicao === "definido");
    const ids = e.geos.map((g) => g.id);
    const novas = op.padraoLinearEsboco(e, ids, { n1: 3, esp1: 20, ang1: 0 });
    verdade("linear 1D: 8 linhas novas", novas.length === 8);
    verdade("linear 1D: relações de padrão criadas", e.restricoes.filter((r) => r.tipo === "padraoLinear").length === 8);
    const r = solver.resolver(e);
    verdade("linear 1D: esboço todo definido (cópias sem grau de liberdade)", r.definicao === "definido" && r.gl === 0 && r.redundantes.length === 0);
    verdade("linear 1D: nada livre", solver.livres(e).size === 0);
    // mudar a largura da semente: as cópias acompanham (largura e posição pelo passo)
    cota(e, largura).valor = 14;
    verdade("linear 1D: resolve com a largura nova", solver.resolver(e).ok);
    const l3a = e.geos.find((g) => g.id === novas[4]) as { p1: string; p2: string };
    confere("linear 1D: 3ª instância com 14 mm", Math.abs(P(e, l3a.p2).x - P(e, l3a.p1).x), 14);
    confere("linear 1D: 3ª instância começa em 40 mm", Math.min(P(e, l3a.p1).x, P(e, l3a.p2).x), 40);
  }

  // linear 2D com instância pulada e cotas de passo: a cota comanda todas as cópias
  {
    const e = plano();
    const cc = op.ponto(e, { x: 5, y: 5 });
    const c = op.circulo(e, cc, 2);
    op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: cc, valor: 5 });
    op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: cc, valor: 5 });
    const diam = op.restringir(e, { tipo: "diametro", a: c.id, valor: 4 });
    const novas = op.padraoLinearEsboco(e, [c.id], { n1: 3, esp1: 10, ang1: 0, n2: 2, esp2: 15, ang2: 90, pular: [[2, 2]], cotar1: true, cotar2: true });
    verdade("linear 2D: 4 cópias (uma pulada)", novas.length === 4);
    const r = solver.resolver(e);
    verdade("linear 2D: definido, sem conflito nem redundância", r.definicao === "definido" && r.gl === 0 && r.redundantes.length === 0);
    const passo1 = e.restricoes.find((x) => x.tipo === "distanciaH" && x.valor === 10)!;
    const passo2 = e.restricoes.find((x) => x.tipo === "distanciaV" && x.valor === 15)!;
    cota(e, passo1.id).valor = 12;
    cota(e, passo2.id).valor = 20;
    cota(e, diam).valor = 6;
    verdade("linear 2D: resolve com os passos novos", solver.resolver(e).ok);
    const centro = (id: string) => P(e, (e.geos.find((g) => g.id === id) as { c: string }).c);
    const raio = (id: string) => (e.geos.find((g) => g.id === id) as { r: number }).r;
    // ordem das cópias: (2,1), (3,1), (1,2), (3,2)
    confere("linear 2D: (3,1) em x = 5 + 2·12", centro(novas[1]).x, 29);
    confere("linear 2D: (1,2) em y = 5 + 20", centro(novas[2]).y, 25);
    confere("linear 2D: (3,2) em x", centro(novas[3]).x, 29);
    confere("linear 2D: (3,2) em y", centro(novas[3]).y, 25);
    verdade("linear 2D: todas as cópias com Ø 6", novas.every((id) => Math.abs(raio(id) - 3) < 1e-6));
    // mover a semente (cotas de posição) leva tudo junto
    const posH = e.restricoes.find((x) => x.tipo === "distanciaH" && x.a === ORIGEM)!;
    cota(e, posH.id).valor = 8;
    solver.resolver(e);
    confere("linear 2D: semente andou 3 mm, (3,2) também", centro(novas[3]).x, 32);
    // salvar e reabrir: o vínculo continua (inclusive a cota do passo)
    const e2 = reabrir(e);
    cota(e2, passo1.id).valor = 10;
    verdade("linear 2D reaberto: resolve", solver.resolver(e2).definicao === "definido");
    confere("linear 2D reaberto: (3,1) segue a cota do passo", P(e2, (e2.geos.find((g) => g.id === novas[1]) as { c: string }).c).x, 28);
    // a cota do passo apagada: o padrão guarda o último passo e as cópias continuam presas
    op.excluir(e2, [passo1.id]);
    const r2 = solver.resolver(e2);
    verdade("linear 2D sem a cota do passo: continua definido no último passo", r2.definicao === "definido");
    confere("linear 2D sem a cota do passo: (3,1) no lugar", P(e2, (e2.geos.find((g) => g.id === novas[1]) as { c: string }).c).x, 28);
    // apagar uma cópia leva só as relações dela
    const antes = e2.restricoes.length;
    op.excluir(e2, [novas[0]]);
    verdade("apagar uma cópia: as outras continuam presas", solver.resolver(e2).definicao === "definido" && e2.restricoes.length < antes);
  }

  // circular em torno da origem: raio e posição da semente comandam as 3 cópias
  {
    const e = plano();
    const cc = op.ponto(e, { x: 20, y: 0 });
    const c = op.circulo(e, cc, 2);
    const posX = op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: cc, valor: 20 });
    op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: cc, valor: 0 });
    const diam = op.restringir(e, { tipo: "diametro", a: c.id, valor: 4 });
    const novas = op.padraoCircularEsboco(e, [c.id], { centro: { x: 0, y: 0 }, n: 4, angulo: 360, centroId: ORIGEM });
    const r = solver.resolver(e);
    verdade("circular: definido, sem redundância", r.definicao === "definido" && r.gl === 0 && r.redundantes.length === 0);
    cota(e, posX).valor = 30;
    cota(e, diam).valor = 8;
    verdade("circular: resolve com a semente nova", solver.resolver(e).ok);
    const centro = (id: string) => P(e, (e.geos.find((g) => g.id === id) as { c: string }).c);
    confere("circular: 2ª cópia (90°) em y = 30", centro(novas[0]).y, 30);
    confere("circular: 2ª cópia (90°) em x = 0", centro(novas[0]).x, 0);
    confere("circular: 3ª cópia (180°) em x = −30", centro(novas[1]).x, -30);
    confere("circular: 4ª cópia (270°) em y = −30", centro(novas[2]).y, -30);
    verdade("circular: cópias com Ø 8", novas.every((id) => Math.abs((e.geos.find((g) => g.id === id) as { r: number }).r - 4) < 1e-6));
    const e2 = reabrir(e);
    cota(e2, posX).valor = 25;
    solver.resolver(e2);
    confere("circular reaberto: 3ª cópia segue a semente", P(e2, (e2.geos.find((g) => g.id === novas[1]) as { c: string }).c).x, -25);
  }

  // circular sem espaçamento igual, pulando a 3ª, em torno de um ponto do esboço: mover o centro gira junto
  {
    const e = plano();
    const ctr = op.ponto(e, { x: 10, y: 10 });
    op.pontoSolto(e, ctr);
    op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: ctr, valor: 10 });
    const ctrV = op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: ctr, valor: 10 });
    // semente: linha radial de 5 mm a 10 mm do centro, cotada a partir do centro
    const p1 = op.ponto(e, { x: 15, y: 10 }), p2 = op.ponto(e, { x: 20, y: 10 });
    op.linha(e, p1, p2);
    const sem = e.geos[e.geos.length - 1].id;
    op.restringir(e, { tipo: "distanciaH", a: ctr, b: p1, valor: 5 });
    op.restringir(e, { tipo: "distanciaV", a: ctr, b: p1, valor: 0 });
    op.restringir(e, { tipo: "distanciaH", a: ctr, b: p2, valor: 10 });
    op.restringir(e, { tipo: "distanciaV", a: ctr, b: p2, valor: 0 });
    const novas = op.padraoCircularEsboco(e, [sem], { centro: { x: 10, y: 10 }, n: 4, angulo: 30, igual: false, pular: [3], centroId: ctr });
    verdade("circular pulando a 3ª: 2 cópias", novas.length === 2);
    verdade("circular em ponto do esboço: definido", solver.resolver(e).definicao === "definido");
    cota(e, ctrV).valor = 20;
    solver.resolver(e);
    const l = e.geos.find((g) => g.id === novas[1]) as { p1: string; p2: string };
    // 4ª instância a 90°: a linha fica vertical acima do centro (10, 20)
    confere("centro movido: 4ª cópia em x = 10", P(e, l.p2).x, 10);
    confere("centro movido: 4ª cópia em y = 30", P(e, l.p2).y, 30);
  }

  // centro solto (sem ponto no esboço) e semente com ponto no centro do padrão
  {
    const e = plano();
    const cc = op.ponto(e, { x: 5, y: 5 });
    const grande = op.circulo(e, cc, 4);
    const fur = op.circulo(e, op.ponto(e, { x: 12, y: 5 }), 1);
    const novas = op.padraoCircularEsboco(e, [grande.id, fur.id], { centro: { x: 5, y: 5 }, n: 3, angulo: 360 });
    verdade("centro solto: resolve sem conflito", solver.resolver(e).conflitantes.length === 0);
    const f2 = P(e, (e.geos.find((g) => g.id === novas[1]) as { c: string }).c);
    confere("centro solto: furo a 120°", (Math.atan2(f2.y - 5, f2.x - 5) * 180) / Math.PI, 120);
  }

  // esboço antigo (padrão feito antes do vínculo): continua abrindo e resolvendo, cópias no lugar
  {
    const e = plano();
    const c = op.circulo(e, op.ponto(e, { x: 0, y: 0 }), 2);
    const novas = op.padraoLinearEsboco(e, [c.id], { n1: 3, esp1: 10, ang1: 0, cotar1: true });
    e.restricoes = e.restricoes.filter((r) => r.tipo !== "padraoLinear" && r.tipo !== "igual");
    const antigo = reabrir(e);
    const r = solver.resolver(antigo);
    verdade("esboço antigo: resolve sem conflito", r.ok && r.conflitantes.length === 0);
    confere("esboço antigo: 3ª instância continua em x = 20", P(antigo, (antigo.geos.find((g) => g.id === novas[1]) as { c: string }).c).x, 20);
  }
}

// 16c. Padrão de esboço editável (03/12/2026): o grupo fica no esboço; mudar N, passo, direção ou puladas
// regenera as cópias presas à semente; N menor apaga as cópias extras com as relações/cotas delas
{
  const P = (e: FeatureEsboco, id: string) => e.pontos.find((p) => p.id === id)!;
  const reabrir = (e: FeatureEsboco): FeatureEsboco => JSON.parse(JSON.stringify(e));
  const centro = (e: FeatureEsboco, id: string) => P(e, (e.geos.find((g) => g.id === id) as { c: string }).c);
  const circulos = (e: FeatureEsboco) => e.geos.filter((g) => g.tipo === "circulo");
  const xs = (e: FeatureEsboco) => circulos(e).map((g) => centro(e, g.id).x).sort((a, b) => a - b);
  const semente = () => {
    const e = plano();
    const cc = op.ponto(e, { x: 5, y: 5 });
    const c = op.circulo(e, cc, 2);
    op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: cc, valor: 5 });
    op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: cc, valor: 5 });
    op.restringir(e, { tipo: "diametro", a: c.id, valor: 4 });
    return { e, c };
  };

  // linear: grupo guardado; aumentar N cria cópias presas; diminuir apaga as extras com as cotas delas
  {
    const { e, c } = semente();
    const novas = op.padraoLinearEsboco(e, [c.id], { n1: 3, esp1: 10, ang1: 0, cotar1: true });
    const gid = e.padroes?.[0]?.id ?? "";
    verdade("editável: grupo do padrão guardado no esboço", e.padroes?.length === 1 && e.padroes[0].semente[0] === c.id);
    verdade("editável: cópia acha o grupo", op.grupoDaCopia(e, novas[1]) === gid && op.grupoDaCopia(e, c.id) === null);
    // relação extra numa cópia que vai ficar e cota extra numa que vai sair
    const pl = op.ponto(e, { x: 15, y: 20 });
    op.linha(e, op.ponto(e, { x: 15, y: 30 }), pl, true);
    const diamCopia = op.restringir(e, { tipo: "coincidente", a: pl, b: (e.geos.find((g) => g.id === novas[0]) as { c: string }).c });
    const cotaExtra = op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: (e.geos.find((g) => g.id === novas[1]) as { c: string }).c, valor: 5 });
    solver.resolver(e);
    // aumentar N para 5 e mudar o passo para 12
    const opc = op.opcoesAtuaisPadrao(e, gid)!;
    verdade("editável: opções atuais = as do painel", opc.tipo === "linear" && opc.opc.n1 === 3 && opc.opc.esp1 === 10);
    const criadas = op.editarPadraoEsboco(e, gid, { ...(opc.opc as op.OpcoesPadraoLinear), n1: 5, esp1: 12 })!;
    verdade("aumentar N: 2 cópias novas", criadas.length === 2 && circulos(e).length === 5);
    let r = solver.resolver(e);
    verdade("aumentar N: tudo resolve sem conflito", r.ok && r.conflitantes.length === 0);
    xs(e).forEach((x, k) => confere(`aumentar N: instância ${k + 1} no passo 12`, x, 5 + 12 * k));
    verdade("aumentar N: relação extra da cópia que ficou continua", e.restricoes.some((x) => x.id === diamCopia));
    verdade("aumentar N: cota do passo com 12", (e.restricoes.find((x) => x.tipo === "distanciaH" && x.a !== ORIGEM) as { valor: number })?.valor === 12);
    // as cópias novas seguem a semente
    const posH = e.restricoes.find((x) => x.tipo === "distanciaH" && x.a === ORIGEM)! as { valor: number };
    posH.valor = 8;
    solver.resolver(e);
    confere("aumentar N: 5ª cópia (nova) segue a semente", xs(e)[4], 8 + 48);
    // diminuir N para 2: some a 3ª (com a cota extra dela), a 4ª e a 5ª
    const nRel = e.restricoes.length;
    op.editarPadraoEsboco(e, gid, { ...(op.opcoesAtuaisPadrao(e, gid)!.opc as op.OpcoesPadraoLinear), n1: 2 });
    r = solver.resolver(e);
    verdade("diminuir N: sobram semente + 1 cópia", circulos(e).length === 2 && r.ok && r.conflitantes.length === 0);
    verdade("diminuir N: cota extra da cópia apagada saiu", !e.restricoes.some((x) => x.id === cotaExtra) && e.restricoes.length < nRel);
    verdade("diminuir N: sem relação de padrão órfã", e.restricoes.every((x) => op.referencias(x).every((id) => id === ORIGEM || e.pontos.some((p) => p.id === id) || e.geos.some((g) => g.id === id))));
    verdade("diminuir N: sem ponto solto sobrando", e.pontos.length === 4);
    confere("diminuir N: 2ª instância no lugar", xs(e)[1], 8 + 12);
    // salvar e reabrir: continua editável (pular a 2ª de 4, mudar direção para 90°)
    const e2 = reabrir(e);
    const o2 = op.opcoesAtuaisPadrao(e2, gid)!;
    verdade("reaberto: grupo continua", o2.tipo === "linear" && o2.opc.n1 === 2);
    op.editarPadraoEsboco(e2, gid, { ...(o2.opc as op.OpcoesPadraoLinear), n1: 4, ang1: 90, pular: [[2, 1]] });
    r = solver.resolver(e2);
    verdade("reaberto: resolve sem conflito (só a linha extra fica solta)", r.ok && r.conflitantes.length === 0 && r.gl === 4);
    const ys = circulos(e2).map((g) => centro(e2, g.id).y).sort((a, b) => a - b);
    verdade("reaberto: 3 círculos (2ª pulada)", ys.length === 3);
    confere("reaberto: 3ª instância em y = 5 + 24", ys[1], 29);
    confere("reaberto: 4ª instância em y = 5 + 36", ys[2], 41);
    verdade("reaberto: todas na vertical da semente", circulos(e2).every((g) => Math.abs(centro(e2, g.id).x - 8) < 1e-6));
  }

  // direção 2 ligada depois e cópia apagada à mão: conta como pulada (não volta sozinha)
  {
    const { e, c } = semente();
    const novas = op.padraoLinearEsboco(e, [c.id], { n1: 3, esp1: 10, ang1: 0 });
    const gid = e.padroes![0].id;
    op.excluir(e, [novas[0]]);
    const o = op.opcoesAtuaisPadrao(e, gid)!;
    verdade("apagada à mão: vira pulada", o.tipo === "linear" && JSON.stringify(o.opc.pular) === "[[2,1]]");
    op.editarPadraoEsboco(e, gid, { ...(o.opc as op.OpcoesPadraoLinear), n2: 2, esp2: 15, ang2: 90 });
    const r = solver.resolver(e);
    verdade("direção 2: 5 círculos (3×2 menos a pulada)", circulos(e).length === 5 && r.definicao === "definido");
  }

  // circular: N de 4 para 6 (espaçamento igual) e de volta para 3; centro num ponto do esboço
  {
    const e = plano();
    const ctr = op.ponto(e, { x: 0, y: 0 });
    op.pontoSolto(e, ctr);
    op.restringir(e, { tipo: "coincidente", a: ctr, b: ORIGEM });
    const cc = op.ponto(e, { x: 20, y: 0 });
    const c = op.circulo(e, cc, 2);
    op.restringir(e, { tipo: "distanciaH", a: ctr, b: cc, valor: 20 });
    op.restringir(e, { tipo: "distanciaV", a: ctr, b: cc, valor: 0 });
    op.restringir(e, { tipo: "diametro", a: c.id, valor: 4 });
    const novas = op.padraoCircularEsboco(e, [c.id], { centro: { x: 0, y: 0 }, n: 4, angulo: 360, igual: true, centroId: ctr });
    const gid = op.grupoDaCopia(e, novas[0])!;
    const ang = () => circulos(e).map((g) => { const p = centro(e, g.id); return ((Math.atan2(p.y, p.x) * 180) / Math.PI + 360) % 360; }).sort((a, b) => a - b);
    op.editarPadraoEsboco(e, gid, { ...(op.opcoesAtuaisPadrao(e, gid)!.opc as op.OpcoesPadraoCircular), n: 6 });
    let r = solver.resolver(e);
    verdade("circular N 6: definido", circulos(e).length === 6 && r.definicao === "definido" && r.conflitantes.length === 0);
    ang().forEach((a, k) => confere(`circular N 6: instância a ${k * 60}°`, a, k * 60));
    op.editarPadraoEsboco(e, gid, { ...(op.opcoesAtuaisPadrao(e, gid)!.opc as op.OpcoesPadraoCircular), n: 3 });
    r = solver.resolver(e);
    verdade("circular N 3: definido", circulos(e).length === 3 && r.definicao === "definido");
    ang().forEach((a, k) => confere(`circular N 3: instância a ${k * 120}°`, a, k * 120));
    const e2 = reabrir(e);
    const o = op.opcoesAtuaisPadrao(e2, gid)!;
    verdade("circular reaberto: opções guardadas", o.tipo === "circular" && o.opc.n === 3 && o.opc.igual === true && o.opc.angulo === 360);
  }

  // padrão preso de antes do grupo (sem `padroes`): o grupo é refeito pelas relações e fica editável;
  // padrão solto (sem relações) não tem grupo
  {
    const { e, c } = semente();
    const novas = op.padraoLinearEsboco(e, [c.id], { n1: 3, esp1: 10, ang1: 0 });
    delete e.padroes;
    const gid = op.grupoDaCopia(e, novas[1])!;
    const o = op.opcoesAtuaisPadrao(e, gid)!;
    verdade("sem grupo salvo: refeito pelas relações", o.tipo === "linear" && o.opc.n1 === 3 && o.opc.esp1 === 10 && o.semente[0] === c.id);
    op.editarPadraoEsboco(e, gid, { ...(o.opc as op.OpcoesPadraoLinear), n1: 4 });
    verdade("sem grupo salvo: N 4 e grupo guardado", circulos(e).length === 4 && e.padroes?.length === 1 && solver.resolver(e).definicao === "definido");
    const { e: s, c: c2 } = semente();
    const soltas = op.padraoLinearEsboco(s, [c2.id], { n1: 3, esp1: 10, ang1: 0 });
    s.restricoes = s.restricoes.filter((r) => r.tipo !== "padraoLinear" && r.tipo !== "igual");
    op.limpar(s);
    verdade("padrão solto: sem grupo (continua solto)", op.grupoDaCopia(s, soltas[0]) === null && !s.padroes);
  }
}

// 16d. Padrão linear "até a referência" (03/12/2026): a última cópia fica na referência (linha do esboço,
// eixo ou aresta da peça) + offset; vínculo vivo — mover a referência leva as cópias; cota do passo dirigida
{
  const P = (e: FeatureEsboco, id: string) => e.pontos.find((p) => p.id === id)!;
  const reabrir = (e: FeatureEsboco): FeatureEsboco => JSON.parse(JSON.stringify(e));
  const xs = (e: FeatureEsboco) => e.geos.filter((g) => g.tipo === "circulo").map((g) => P(e, (g as { c: string }).c).x).sort((a, b) => a - b);
  const semente = () => {
    const e = plano();
    const cc = op.ponto(e, { x: 5, y: 5 });
    const c = op.circulo(e, cc, 2);
    op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: cc, valor: 5 });
    op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: cc, valor: 5 });
    op.restringir(e, { tipo: "diametro", a: c.id, valor: 4 });
    return { e, c };
  };

  // referência = linha do esboço vertical em x = 45, presa por cota: 5 instâncias → passo 10
  {
    const { e, c } = semente();
    const l = op.linha(e, op.ponto(e, { x: 45, y: -10 }), op.ponto(e, { x: 45, y: 30 }));
    op.restringir(e, { tipo: "vertical", a: l.id });
    const cx = op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: l.p1, valor: 45 });
    op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: l.p1, valor: -10 });
    op.restringir(e, { tipo: "distancia", a: l.id, valor: 40 });
    const o: op.OpcoesPadraoLinear = { n1: 5, esp1: 99, ang1: 0, cotar1: true, ate1: l.id, offset1: 0 };
    confere("até: passo calculado antes de aplicar = 10", passoAte(e, [c.id], o)!, 10);
    op.padraoLinearEsboco(e, [c.id], o);
    let r = solver.resolver(e);
    verdade("até: resolve sem conflito e totalmente definido", r.ok && r.conflitantes.length === 0 && r.gl === 0);
    xs(e).forEach((x, k) => confere(`até: instância ${k + 1} em x = 5 + 10·${k}`, x, 5 + 10 * k));
    const cotaPasso = e.restricoes.find((x) => x.tipo === "distanciaH" && x.a !== ORIGEM) as { id: string; valor: number; referencia?: boolean };
    verdade("até: cota do passo é de referência (dirigida)", !!cotaPasso?.referencia && Math.abs(cotaPasso.valor - 10) < 1e-9);
    verdade("até: a cota do passo não pode virar cota que comanda", op.cotaPassoAte(e, cotaPasso.id));
    // mover a referência (cota da linha 45 → 65): as cópias acompanham, a última fica na linha
    (e.restricoes.find((x) => x.id === cx) as { valor: number }).valor = 65;
    r = solver.resolver(e);
    verdade("mover a referência: resolve", r.ok && r.conflitantes.length === 0);
    confere("mover a referência: última cópia na linha (x = 65)", xs(e)[4], 65);
    confere("mover a referência: 3ª cópia no meio (x = 35)", xs(e)[2], 35);
    confere("mover a referência: cota do passo (referência) = 15", cotaPasso.valor, 15);
    // mover a semente: a última continua na referência
    (e.restricoes.find((x) => x.tipo === "distanciaH" && x.a === ORIGEM && x.b !== l.p1) as { valor: number }).valor = 25;
    solver.resolver(e);
    confere("mover a semente: última cópia continua em x = 65", xs(e)[4], 65);
    confere("mover a semente: passo (65 − 25)/4 = 10", xs(e)[1], 35);
    // offset +5 (passa da referência) e −5 (antes dela), pela edição do grupo
    const gid = e.padroes![0].id;
    const ed = (extra: Partial<op.OpcoesPadraoLinear>) => {
      op.editarPadraoEsboco(e, gid, { ...(op.opcoesAtuaisPadrao(e, gid)!.opc as op.OpcoesPadraoLinear), ...extra });
      return solver.resolver(e);
    };
    ed({ offset1: 5 });
    confere("offset +5: última cópia em x = 70", xs(e)[4], 70);
    ed({ offset1: -5 });
    confere("offset −5: última cópia em x = 60", xs(e)[4], 60);
    verdade("offset: guardado no grupo", (op.opcoesAtuaisPadrao(e, gid)!.opc as op.OpcoesPadraoLinear).offset1 === -5);
    // editar N: 5 → 3, a última continua na referência − 5
    r = ed({ n1: 3 });
    verdade("editar N: 3 instâncias, resolve", xs(e).length === 3 && r.ok && r.conflitantes.length === 0);
    confere("editar N: última em x = 60", xs(e)[2], 60);
    confere("editar N: do meio em x = 42,5", xs(e)[1], 42.5);
    // salvar e reabrir: o vínculo continua vivo
    const e2 = reabrir(e);
    (e2.restricoes.find((x) => x.id === cx) as { valor: number }).valor = 85;
    r = solver.resolver(e2);
    verdade("reaberto: resolve", r.ok && r.conflitantes.length === 0);
    confere("reaberto: mover a referência para 85 → última em 80", xs(e2)[2], 80);
    verdade("reaberto: opções com a referência", (op.opcoesAtuaisPadrao(e2, gid)!.opc as op.OpcoesPadraoLinear).ate1 === l.id);
    // desligar o "até": volta a passo fixo e a cota volta a comandar
    op.editarPadraoEsboco(e2, gid, { ...(op.opcoesAtuaisPadrao(e2, gid)!.opc as op.OpcoesPadraoLinear), ate1: undefined, offset1: undefined, esp1: 12 });
    solver.resolver(e2);
    const cp2 = e2.restricoes.find((x) => x.tipo === "distanciaH" && x.a !== ORIGEM && x.b !== l.p1) as { valor: number; referencia?: boolean };
    verdade("sem o até: cota do passo comanda de novo (12)", !cp2.referencia && cp2.valor === 12);
    confere("sem o até: 3ª em x = 25 + 24", xs(e2)[2], 49);
    // referência paralela à direção: sem passo (fica o último)
    verdade("referência paralela: passo indefinido", passoAte(e2, [c.id], { n1: 3, esp1: 10, ang1: 90, ate1: l.id }) === null);
  }

  // referência = aresta da peça (externa oculta): a peça muda e as cópias acompanham; a aresta não é podada
  {
    const { e, c } = semente();
    const r0 = referencial(e.suporte);
    const ass = (x: number) => ({ geom: "linha" as const, a: [x, -20, 0] as [number, number, number], b: [x, 20, 0] as [number, number, number], meio: [x, 0, 0] as [number, number, number], comprimento: 40 });
    const ref = { tipo: "aresta" as const, ass: ass(40) };
    const ext = criarExterna(e, projetar(ref, r0)!, ref, true);
    op.padraoLinearEsboco(e, [c.id], { n1: 4, esp1: 1, ang1: 0, ate1: ext.id, offset1: -2 });
    let r = solver.resolver(e);
    verdade("aresta: resolve sem conflito", r.ok && r.conflitantes.length === 0);
    confere("aresta: última em x = 40 − 2", xs(e)[3], 38);
    podarExternas(e, new Set());
    verdade("aresta: referência do padrão não é podada", e.geos.some((g) => g.id === ext.id));
    const res = atualizarExternas(e, { vertices: [], arestas: [ass(50)] }, r0);
    verdade("aresta: peça mudou (1 referência)", res.mudaram === 1);
    r = solver.resolver(e);
    verdade("aresta: resolve depois da mudança", r.ok && r.conflitantes.length === 0);
    confere("aresta: última acompanhou (x = 48)", xs(e)[3], 48);
    confere("aresta: 2ª no passo (48 − 5)/3", xs(e)[1], 5 + 43 / 3);
    // referência atrás da semente (direção invertida pela referência): as cópias vão para lá
    const e3 = reabrir(e);
    const atras = { tipo: "aresta" as const, ass: ass(-25) };
    const ext3 = criarExterna(e3, projetar(atras, r0)!, atras, true);
    const gid = e3.padroes![0].id;
    op.editarPadraoEsboco(e3, gid, { ...(op.opcoesAtuaisPadrao(e3, gid)!.opc as op.OpcoesPadraoLinear), ate1: ext3.id, offset1: 0 });
    solver.resolver(e3);
    confere("referência atrás: última em x = −25", xs(e3)[0], -25);
  }
}

// 17. Elipse, elipse parcial e parábola: solver, cotas pelos eixos e área do perfil
{
  const e = plano();
  const c = op.ponto(e, { x: 10, y: 5 });
  const [el, eixoM, eixoN] = op.elipse(e, c, { x: 30, y: 5 }, 8);
  verdade("elipse resolve", solver.resolver(e).conflitantes.length === 0);
  confere("elipse: área π·a·b", regenerar([e, extrusao(e, 1)]).volume ?? 0, Math.PI * 20 * 8);
  // centro e eixos cotados → totalmente definida
  op.restringir(e, { tipo: "distanciaH", a: ORIGEM, b: c, valor: 10 });
  op.restringir(e, { tipo: "distanciaV", a: ORIGEM, b: c, valor: 5 });
  op.restringir(e, { tipo: "horizontal", a: eixoM.id });
  op.restringir(e, { tipo: "distancia", a: eixoM.id, valor: 50 });
  op.restringir(e, { tipo: "distancia", a: eixoN.id, valor: 20 });
  const r = solver.resolver(e);
  verdade("elipse cotada pelos eixos: totalmente definida", r.ok && r.definicao === "definido");
  confere("elipse: diâmetro maior vira 50", regenerar([e, extrusao(e, 1)]).volume ?? 0, Math.PI * 25 * 10);
  // ponto sobre a elipse
  const q = op.ponto(e, { x: 10, y: 20 });
  op.pontoSolto(e, q);
  op.restringir(e, { tipo: "coincidente", a: q, b: el.id });
  solver.resolver(e);
  const qq = e.pontos.find((p) => p.id === q)!;
  confere("ponto sobre a elipse", ((qq.x - 10) / 25) ** 2 + ((qq.y - 5) / 10) ** 2, 1);

  // meia elipse fechada por uma linha (anti-horário de +a até −a: metade de cima)
  const e2 = plano();
  const c2 = op.ponto(e2, { x: 0, y: 0 });
  const [ae] = op.arcoElipse(e2, c2, { x: 20, y: 0 }, 10, { x: 20, y: 0 }, { x: -20, y: 0 });
  const a2 = ae as Extract<typeof ae, { tipo: "arcoElipse" }>;
  op.linha(e2, a2.fim, a2.ini);
  verdade("elipse parcial resolve", solver.resolver(e2).conflitantes.length === 0);
  confere("meia elipse: área π·a·b/2", regenerar([e2, extrusao(e2, 1)]).volume ?? 0, (Math.PI * 20 * 10) / 2);
  const e3 = plano();
  const c3 = op.ponto(e3, { x: 0, y: 0 });
  const [ae3] = op.arcoElipse(e3, c3, { x: 20, y: 0 }, 10, { x: 0, y: 10 }, { x: 0, y: -10 });
  const a3 = ae3 as Extract<typeof ae3, { tipo: "arcoElipse" }>;
  op.linha(e3, a3.fim, a3.ini);
  confere("elipse parcial de 90° a 270° (lado esquerdo)", regenerar([e3, extrusao(e3, 1)]).volume ?? 0, (Math.PI * 20 * 10) / 2);
  const e3b = plano();
  const c3b = op.ponto(e3b, { x: 0, y: 0 });
  // de t = −0,5 até t = −π/2 no sentido anti-horário (mais de meia volta), fechada pela corda
  const P = (t: number) => ({ x: 20 * Math.cos(t), y: 10 * Math.sin(t) });
  const [ae3b] = op.arcoElipse(e3b, c3b, { x: 20, y: 0 }, 10, P(-0.5), P(-Math.PI / 2));
  const a3b = ae3b as Extract<typeof ae3b, { tipo: "arcoElipse" }>;
  op.linha(e3b, a3b.fim, a3b.ini);
  const [p0, p1] = [P(-0.5), P(-Math.PI / 2)];
  // área = setor em parâmetro excêntrico (½·a·b·Δt) + parcela da corda (½·(x1·y0 − x0·y1))
  confere("elipse parcial maior que meia volta", regenerar([e3b, extrusao(e3b, 1)]).volume ?? 0,
    0.5 * 20 * 10 * (1.5 * Math.PI + 0.5) + 0.5 * (p1.x * p0.y - p0.x * p1.y));

  // parábola foco (0,1), vértice (0,0), de x = −2 a 2, fechada pela corda y = 1: área 2/3·4·1
  const e4 = plano();
  const f = op.ponto(e4, { x: 0, y: 1 });
  op.pontoSolto(e4, f, true);
  const pb = op.parabola(e4, f, { x: 0, y: 0 }, { x: 2, y: 1 }, { x: -2, y: 1 });
  op.linha(e4, pb.fim, pb.ini);
  verdade("parábola resolve", solver.resolver(e4).conflitantes.length === 0);
  confere("segmento de parábola: 2/3 · base · altura", regenerar([e4, extrusao(e4, 1)]).volume ?? 0, (2 / 3) * 4 * 1);
  // espelhar e copiar elipse parcial mantém a forma (o solver não vira a elipse)
  const novas = op.espelhar(e2, [ae.id], EIXO_V);
  verdade("elipse parcial espelhada resolve", solver.resolver(e2).conflitantes.length === 0 && novas.length === 1);
}

// 18a. Duas regiões separadas, cada uma com furo (duas arruelas): nenhuma se perde
{
  const e = plano();
  for (const x of [0, 30]) {
    const c = op.ponto(e, { x, y: 0 });
    op.circulo(e, c, 10);
    op.circulo(e, c, 5);
  }
  confere("duas arruelas no mesmo esboço", regenerar([e, extrusao(e, 1)]).volume ?? 0, 2 * Math.PI * (100 - 25));
}

// 18. Texto de esboço com a fonte OFL do pacote: contornos, furos das letras e área extrudada
{
  const buf = readFileSync(require.resolve("@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff"));
  // em Node o pacote vem como CommonJS (sem exportações nomeadas)
  const ot = ((opentype as unknown as { default?: typeof opentype }).default ?? opentype);
  const fonte = ot.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  const area = (e: FeatureEsboco) => {
    const lacos = encontrarLacos(e);
    const prof = aninhamento(lacos);
    return lacos.reduce((t, l, i) => t + (prof[i] % 2 ? -1 : 1) * Math.abs(areaAssinada(l.poligono)), 0);
  };
  const e = plano();
  const opc = { ...OPCOES_TEXTO_PADRAO, texto: "Aço 8", altura: 10 };
  const cs = gerarContornos(fonte, opc);
  op.texto(e, op.ponto(e, { x: 5, y: 5 }), opc, cs);
  verdade("texto: contornos das letras (A 2, ç 1, o 2, 8 3)", cs.length === 8);
  const altura = Math.max(...cs.flat().filter((c) => c[0] === "L").map((c) => c[2] as number));
  confere("texto: altura das maiúsculas", altura, 10, 0.02);
  const v = regenerar([e, extrusao(e, 1)]).volume ?? 0;
  confere("texto extrudado: área das letras (furos descontados)", v, area(e), 0.01);
  verdade("texto extrudado tem volume", v > 50);

  // centralizado e girado 90°: a mesma área, e o meio do texto sobre o ponto
  const e2 = plano();
  const o2 = { ...opc, alinhamento: "centro" as const, angulo: 90 };
  op.texto(e2, op.ponto(e2, { x: 0, y: 0 }), o2, gerarContornos(fonte, o2));
  confere("texto girado: mesma área", regenerar([e2, extrusao(e2, 1)]).volume ?? 0, v, 0.01);
  const ys = encontrarLacos(e2).flatMap((l) => l.poligono.map((p) => p.y));
  // centralizado pelo avanço das letras (inclui os espaços laterais da fonte), não pela tinta
  confere("texto centralizado no ponto", (Math.min(...ys) + Math.max(...ys)) / 2, 0, 0.5);

  // ao longo de um arco de raio 30 (de 0° a 180°), justificado
  const e3 = plano();
  const o3 = { ...opc, texto: "ABC", alinhamento: "justificado" as const };
  const c3 = op.ponto(e3, { x: 0, y: 0 });
  const cs3 = gerarContornos(fonte, o3, { tipo: "arco", c: { x: 0, y: 0 }, r: 30, a0: 0, a1: Math.PI });
  op.texto(e3, c3, o3, cs3);
  const raios = encontrarLacos(e3).flatMap((l) => l.poligono.map((p) => Math.hypot(p.x, p.y)));
  verdade("texto no arco: letras entre r 30 e 40", Math.min(...raios) > 29.5 && Math.max(...raios) < 41);
  verdade("texto no arco extruda", (regenerar([e3, extrusao(e3, 1)]).volume ?? 0) > 50);

  // espelhar e copiar levam as letras junto
  const novas = op.espelhar(e, e.geos.filter((g) => g.tipo === "texto").map((g) => g.id), EIXO_V);
  confere("texto espelhado: área dobra", regenerar([e, extrusao(e, 1)]).volume ?? 0, 2 * v, 0.01);
  verdade("texto espelhado criado", novas.length === 1);
}

// seleção múltipla: traço, caixa (dentro / cruzando), laço
{
  const e = plano();
  const p = (x: number, y: number) => op.ponto(e, { x, y });
  const h = op.linha(e, p(0, 0), p(20, 0)); // horizontal embaixo
  const v = op.linha(e, p(40, -10), p(40, 10)); // vertical à direita
  const c = op.circulo(e, p(10, 30), 5); // círculo em cima
  const pt = op.pontoSolto(e, p(60, 60));
  const tem = (ids: string[], ...esp: string[]) => esp.every((x) => ids.includes(x)) && ids.length === esp.length;
  const traco = idsNaSelecao(e, { tipo: "traco", pts: [{ x: 10, y: -5 }, { x: 10, y: 5 }, { x: 45, y: 5 }], tol: 0.5 });
  verdade("traço pega a horizontal e a vertical que cruzou", tem(traco, h.id, v.id));
  verdade("traço que passa perto (dentro da tolerância) pega", tem(idsNaSelecao(e, { tipo: "traco", pts: [{ x: 5, y: 25.3 }, { x: 15, y: 25.3 }], tol: 0.5 }), c.id));
  verdade("caixa da esquerda para a direita: só o que fica dentro", tem(idsNaSelecao(e, { tipo: "caixa", a: { x: -1, y: -1 }, b: { x: 30, y: 40 }, cruzando: false }), h.id, c.id));
  verdade("caixa cruzando: também o que corta a borda", tem(idsNaSelecao(e, { tipo: "caixa", a: { x: 30, y: 5 }, b: { x: 50, y: -50 }, cruzando: true }), v.id));
  verdade("caixa sem cruzar não pega o que só corta a borda", idsNaSelecao(e, { tipo: "caixa", a: { x: 30, y: 5 }, b: { x: 50, y: -50 }, cruzando: false }).length === 0);
  const laco = idsNaSelecao(e, { tipo: "laco", pts: [{ x: 0, y: 20 }, { x: 25, y: 20 }, { x: 25, y: 45 }, { x: 55, y: 70 }, { x: 70, y: 55 }, { x: 0, y: 40 }] });
  verdade("laço pega o círculo e o ponto solto (pelo id do ponto)", tem(laco, c.id, pt.p));
}

// ---------- curva de interseção e silhueta sobre a malha (sólido ou STL) ----------
{
  // cubo 10 mm (12 triângulos, sem índice: como um STL solto) e esfera r = 10 em latitude/longitude
  const v = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const cubo = new Float32Array(f.flatMap((t) => t.flatMap((i) => v[i])));
  const meio = referencial({ tipo: "plano", plano: "XY", deslocamento: 5 });
  const corte = entidadesDe(cortarMalha(cubo, null, meio, 1e-4), 1e-3);
  const per = corte.reduce((s2, e) => s2 + (e.tipo === "linha" ? Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) : 0), 0);
  verdade("interseção do cubo em z = 5: quadrado 10 × 10 (4 linhas)", corte.length === 4 && Math.abs(per - 40) < 1e-6);
  const sil = entidadesDe(silhuetaMalha(cubo, null, referencial({ tipo: "plano", plano: "XY", deslocamento: 0 }), 1e-4), 1e-3);
  verdade("silhueta do cubo vista de frente: quadrado (4 linhas)", sil.length === 4 && sil.every((e) => e.tipo === "linha"));
  const pos: number[] = [], idx: number[] = [], N = 48, M = 24;
  for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) {
    const th = (Math.PI * i) / M, ph = (2 * Math.PI * j) / N;
    pos.push(10 * Math.sin(th) * Math.cos(ph), 10 * Math.sin(th) * Math.sin(ph), 10 * Math.cos(th));
  }
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
    const a = i * (N + 1) + j, b = a + N + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const silE = entidadesDe(silhuetaMalha(new Float32Array(pos), new Uint32Array(idx), referencial({ tipo: "plano", plano: "XY", deslocamento: 0 }), 1e-4), 0.05);
  verdade("silhueta da esfera de cima: um círculo de raio ≈ 10", silE.length === 1 && silE[0].tipo === "circulo" && Math.abs(silE[0].r - 10) < 0.2);
}

// Barra de status: comprimento da linha selecionada (só com exatamente uma linha)
{
  const e = plano();
  const l = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 30, y: 40 }));
  const c = op.circulo(e, op.ponto(e, { x: 100, y: 0 }), 5);
  const l2 = op.linha(e, op.ponto(e, { x: 0, y: 10 }), op.ponto(e, { x: 12.3456, y: 10 }));
  verdade("status: uma linha → comprimento", textoComprimentoSelecao(e, new Set([l.id])) === "Comprimento 50 mm");
  verdade("status: casas das cotas (pt-BR, até 3)", textoComprimentoSelecao(e, new Set([l2.id])) === "Comprimento 12,346 mm");
  verdade("status: nada selecionado → null", textoComprimentoSelecao(e, new Set()) === null);
  verdade("status: duas linhas → null", textoComprimentoSelecao(e, new Set([l.id, l2.id])) === null);
  verdade("status: círculo → null", textoComprimentoSelecao(e, new Set([c.id])) === null);
  verdade("status: ponto → null", textoComprimentoSelecao(e, new Set([l.p1])) === null);
  l.p2 && (e.pontos.find((p) => p.id === l.p2)!.x = 60);
  verdade("status: acompanha a alteração da linha", textoComprimentoSelecao(e, new Set([l.id])) === "Comprimento 72,111 mm");
}

// Aparar entidades convertidas (relato do Johann, 03/12/2026): a convertida é cortada como qualquer
// entidade; o trecho que fica continua preso à aresta da peça (referência oculta + relações), sem
// redundância, e a reconstrução da peça mantém o corte.
{
  type V3 = [number, number, number];
  const r = referencial(plano("XY", 0).suporte);
  const reta = (a: V3, b: V3) => ({ tipo: "aresta" as const, ass: { geom: "linha" as const, a, b, meio: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0] as V3, comprimento: Math.hypot(b[0] - a[0], b[1] - a[1]) } });
  const converter = (e: FeatureEsboco, ref: ReturnType<typeof reta> | Referencia) => {
    const g = criarExterna(e, projetar(ref, r)!, ref);
    g.construcao = undefined; // Converter entidades: geometria real, sem construção
    return g;
  };
  const P = (e: FeatureEsboco, id: string) => e.pontos.find((p) => p.id === id)!;
  const limpo = (nome: string, e: FeatureEsboco) => {
    const res = solver.resolver(e);
    // o "fixo" da própria referência da peça (arco: centro, raio e pontas) já era redundante antes e não aparece
    const fixosRef = new Set(e.restricoes.filter((x) => x.tipo === "fixo").map((x) => x.id));
    verdade(`${nome}: resolve sem conflito nem redundância`, res.ok && !res.conflitantes.length && res.redundantes.every((id) => fixosRef.has(id)));
    verdade(`${nome}: nenhuma linha roxa (referência fica oculta)`, e.geos.every((g) => !g.externa || g.oculta || !g.construcao));
  };

  // A. linha convertida cortada por linha desenhada: sai o trecho tocado, fica 0..40
  {
    const e = plano();
    const g = converter(e, reta([0, 0, 0], [100, 0, 0]));
    op.linha(e, op.ponto(e, { x: 40, y: -10 }), op.ponto(e, { x: 40, y: 10 }));
    const prev = op.trechoAparado(e, g.id, { x: 70, y: 0 });
    verdade("A: prévia mostra o trecho 40..100", prev.length === 1 && Math.abs(prev[0][0].x - 40) < 1e-6 && Math.abs(prev[0][1].x - 100) < 1e-6);
    verdade("A: aparar convertida", apararConvertida(e, g.id, () => op.aparar(e, g.id, { x: 70, y: 0 })));
    const gl = e.geos.find((x) => x.id === g.id) as { p1: string; p2: string; externa?: unknown };
    verdade("A: a entidade deixou de ser a referência fixa", !gl.externa);
    confere("A: ponta cortada em x = 40", P(e, gl.p2).x, 40);
    limpo("A", e);
    // a peça mudou: a aresta subiu para y = 5 → o trecho acompanha, o corte continua
    const topo = { vertices: [], arestas: [reta([0, 5, 0], [100, 5, 0]).ass] };
    verdade("A: reconstrução acha a aresta", atualizarExternas(e, topo, r).mudaram === 1);
    solver.resolver(e);
    confere("A: ponta original acompanhou (y = 5)", P(e, gl.p1).y, 5);
    confere("A: ponta cortada acompanhou (y = 5)", P(e, gl.p2).y, 5);
    confere("A: corte mantido (x = 40)", P(e, gl.p2).x, 40);
    // segundo corte na mesma entidade (já solta): continua presa à aresta
    op.linha(e, op.ponto(e, { x: 10, y: -10 }), op.ponto(e, { x: 10, y: 20 }));
    solver.resolver(e);
    verdade("A: segundo aparar na mesma entidade", apararConvertida(e, g.id, () => op.aparar(e, g.id, { x: 5, y: 5 })));
    limpo("A (2º corte)", e);
    confere("A: 2º corte em x = 10", P(e, gl.p1).x, 10);
  }

  // B. corte no meio (entre duas linhas desenhadas): vira dois trechos, ambos presos à peça
  {
    const e = plano();
    const g = converter(e, reta([0, 0, 0], [100, 0, 0]));
    op.linha(e, op.ponto(e, { x: 30, y: -10 }), op.ponto(e, { x: 30, y: 10 }));
    op.linha(e, op.ponto(e, { x: 60, y: -10 }), op.ponto(e, { x: 60, y: 10 }));
    apararConvertida(e, g.id, () => op.aparar(e, g.id, { x: 45, y: 0 }));
    const pecas = e.geos.filter((x) => x.tipo === "linha" && !x.construcao && !x.externa && Math.abs(P(e, (x as { p1: string }).p1).y) < 1e-6 && Math.abs(P(e, (x as { p2: string }).p2).y) < 1e-6);
    verdade("B: dois trechos sobre a aresta", pecas.length === 2);
    limpo("B", e);
    atualizarExternas(e, { vertices: [], arestas: [reta([0, -8, 0], [100, -8, 0]).ass] }, r);
    solver.resolver(e);
    verdade("B: os dois trechos acompanham a peça", pecas.every((x) => [(x as { p1: string }).p1, (x as { p2: string }).p2].every((p) => Math.abs(P(e, p).y + 8) < 1e-6)));
  }

  // C. convertida cortada por outra convertida (as duas da peça), e depois a outra também
  {
    const e = plano();
    const g1 = converter(e, reta([0, 0, 0], [100, 0, 0]));
    const g2 = converter(e, reta([50, -50, 0], [50, 50, 0]));
    verdade("C: aparar convertida na outra convertida", apararConvertida(e, g1.id, () => op.aparar(e, g1.id, { x: 80, y: 0 })));
    limpo("C (1ª)", e);
    verdade("C: aparar a segunda convertida", apararConvertida(e, g2.id, () => op.aparar(e, g2.id, { x: 50, y: 30 })));
    limpo("C (2ª)", e);
    confere("C: primeira termina em x = 50", P(e, (g1 as { p2: string }).p2).x, 50);
    confere("C: segunda termina em y = 0", P(e, (g2 as { p2: string }).p2).y, 0);
  }

  // D. arco convertido (quarto de círculo R20) cortado por linha desenhada a 45°
  {
    const e = plano();
    const ref: Referencia = { tipo: "aresta", ass: { geom: "circulo", a: [20, 0, 0], b: [0, 20, 0], meio: [20 * Math.SQRT1_2, 20 * Math.SQRT1_2, 0], comprimento: 10 * Math.PI, centro: [0, 0, 0], eixo: [0, 0, 1], raio: 20 } };
    const g = converter(e, ref) as { id: string; tipo: string; ini: string; fim: string };
    verdade("D: arco convertido", g.tipo === "arco");
    op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 30, y: 30 }));
    const toque = { x: 20 * Math.cos(0.3), y: 20 * Math.sin(0.3) };
    verdade("D: prévia do arco", op.trechoAparado(e, g.id, toque).length === 1);
    verdade("D: aparar arco convertido", apararConvertida(e, g.id, () => op.aparar(e, g.id, toque)));
    limpo("D", e);
    const pi = P(e, g.ini);
    confere("D: corte a 45°", Math.atan2(pi.y, pi.x), Math.PI / 4);
    // reconstrução: o raio passou a 25 → o trecho acompanha
    atualizarExternas(e, { vertices: [], arestas: [{ ...(ref as { ass: AssinaturaAresta }).ass, a: [25, 0, 0], b: [0, 25, 0], meio: [25 * Math.SQRT1_2, 25 * Math.SQRT1_2, 0], comprimento: 12.5 * Math.PI, raio: 25 }] }, r);
    solver.resolver(e);
    confere("D: ponta original acompanhou o raio 25", P(e, g.fim).y, 25);
    confere("D: ponto de corte no raio 25", Math.hypot(P(e, g.ini).x, P(e, g.ini).y), 25);
  }

  // E. círculo convertido cortado por duas linhas: vira arco de raio igual ao da peça
  {
    const e = plano();
    const ref: Referencia = { tipo: "aresta", ass: { geom: "circulo", a: [10, 0, 0], b: [10, 0, 0], meio: [-10, 0, 0], comprimento: 20 * Math.PI, centro: [0, 0, 0], eixo: [0, 0, 1], raio: 10 } };
    const g = converter(e, ref);
    op.linha(e, op.ponto(e, { x: -20, y: 2 }), op.ponto(e, { x: 20, y: 2 }));
    op.linha(e, op.ponto(e, { x: -20, y: -2 }), op.ponto(e, { x: 20, y: -2 }));
    verdade("E: aparar círculo convertido", apararConvertida(e, g.id, () => op.aparar(e, g.id, { x: 10, y: 0 })));
    verdade("E: virou arco", e.geos.find((x) => x.id === g.id)?.tipo === "arco");
    limpo("E", e);
  }

  // F. aparar dentro / fora numa convertida, com duas linhas desenhadas de limite
  for (const dentro of [true, false]) {
    const e = plano();
    const g = converter(e, reta([0, 0, 0], [100, 0, 0]));
    const l1 = op.linha(e, op.ponto(e, { x: 30, y: -10 }), op.ponto(e, { x: 30, y: 10 }));
    const l2 = op.linha(e, op.ponto(e, { x: 70, y: -10 }), op.ponto(e, { x: 70, y: 10 }));
    const nome = dentro ? "F dentro" : "F fora";
    verdade(`${nome}: aparou`, apararConvertida(e, g.id, () => op.apararEntre(e, g.id, [l1.id, l2.id], dentro)));
    limpo(nome, e);
    const comp = e.geos.filter((x) => x.tipo === "linha" && !x.construcao && x.id !== l1.id && x.id !== l2.id)
      .reduce((s, x) => s + Math.abs(P(e, (x as { p2: string }).p2).x - P(e, (x as { p1: string }).p1).x), 0);
    confere(`${nome}: comprimento que ficou`, comp, dentro ? 60 : 40);
  }

  // G. nada a aparar (limites não cruzam): o esboço fica intacto, a convertida segue fixa
  {
    const e = plano();
    const g = converter(e, reta([0, 0, 0], [100, 0, 0]));
    const l1 = op.linha(e, op.ponto(e, { x: 30, y: 5 }), op.ponto(e, { x: 30, y: 10 }));
    const l2 = op.linha(e, op.ponto(e, { x: 70, y: -10 }), op.ponto(e, { x: 70, y: 10 }));
    const antes = JSON.stringify(e);
    verdade("G: sem cruzar os dois limites não apara", !apararConvertida(e, g.id, () => op.apararEntre(e, g.id, [l1.id, l2.id], true)));
    verdade("G: esboço intacto", JSON.stringify(e) === antes);
  }

  // H. construção sem corte (manter como construção): volta a ser referência de construção da peça
  {
    const e = plano();
    const g = converter(e, reta([0, 0, 0], [100, 0, 0]));
    apararConvertida(e, g.id, () => op.aparar(e, g.id, { x: 50, y: 0 }, { construcao: true }));
    const gg = e.geos.find((x) => x.id === g.id)!;
    verdade("H: virou construção ainda presa à peça", !!gg.construcao && !!gg.externa && e.geos.length === 1);
  }

  // I. referência oculta (de cota) não corta outras entidades
  {
    const e = plano();
    criarExterna(e, projetar(reta([50, -50, 0], [50, 50, 0]), r)!, reta([50, -50, 0], [50, 50, 0]), true);
    const l = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 100, y: 0 }));
    verdade("I: referência oculta não corta (linha sai inteira)", op.trechoAparado(e, l.id, { x: 70, y: 0 })[0]?.length === 2 && Math.abs(op.trechoAparado(e, l.id, { x: 70, y: 0 })[0][0].x) < 1e-6);
  }
}

if (falhas) {
  console.error(`\n${falhas} verificação(ões) falharam`);
  process.exit(1);
}
console.log("\nesboço: tudo certo");
