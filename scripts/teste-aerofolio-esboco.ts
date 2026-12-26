// Perfil aerodinâmico no esboço (src/esboco/aerofolio.ts, docs/funcional/aerofolios.md §6) em Node: contorno exato,
// corda por cota, incidência, metade, inverter, espelho, cópia, padrão, extrusão, corte, revolução, varredura e loft,
// nomes de faces, salvar/reabrir, Definir totalmente, CG do WJCalcEng e ornamento da joia.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { areaComSinal } from "../src/aerofolios/curva";
import { contornoNaca, interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { aplicarEquacoes } from "../src/equacoes";
import { calcular, docNovo, regioesDoEsboco } from "../src/calceng/cg2d";
import { documentoVazio, novaFeature, novoEsboco, novoId, validarDocumento, type Feature, type FeatureEsboco, type FeatureExtrusao } from "../src/model";
import { avaliarBSpline, contornoAerofolio, criarAerofolio, motivoMetade, type GeoAerofolio } from "../src/esboco/aerofolio";
import { areaAssinada, encontrarLacos, mapaPontos, maisPertoNaPolilinha, type P2 } from "../src/esboco/geometria";
import * as op from "../src/esboco/operacoes";
import { ornamentar } from "../src/joia/ornamento";
import { SolverEsboco } from "../src/esboco/solver";
import { definirTotalmente, RELACOES_DEFINIR } from "../src/esboco/definirTotal";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { massa, verificar } from "../src/kernel/avaliar";
import { registroAtual } from "../src/kernel/nomes";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const solver = await SolverEsboco.criar();

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number, esperado: number, tol: number) =>
  verdade(nome, Math.abs(v - esperado) <= tol, `${v.toFixed(5)} (esperado ${esperado.toFixed(5)} ± ${tol.toPrecision(2)})`);
function recusa(nome: string, f: () => unknown, ...trechos: string[]) {
  let msg = "(não recusou)";
  try { f(); } catch (e) { msg = (e as Error).message; }
  verdade(`recusa: ${nome}`, trechos.every((t) => msg.includes(t)), `→ "${msg}"`);
}
type Opc = Parameters<typeof criarAerofolio>[4];
type Plano = "XY" | "XZ" | "YZ";
const esboco = (plano: Plano = "XY", deslocamento = 0) => novoEsboco(1, { tipo: "plano", plano, deslocamento });
function por(e: FeatureEsboco, naca: string, ba: P2, bf: P2, opc: Opc = {}, fuga: "aberto" | "fechado" = "aberto") {
  const n = criarAerofolio(ba, bf, perfilNaca(naca, fuga), novoId, opc);
  e.pontos.push(...n.pontos);
  e.geos.push(...n.geos);
  return { linha: n.geos[0].id, g: n.geos[1] as GeoAerofolio };
}
const O = { x: 0, y: 0 };
const area = (e: FeatureEsboco) => Math.abs(areaAssinada(encontrarLacos(e)[0].poligono));
/** área da fórmula NACA (corda c), pelo contorno fino */
const areaNaca = (naca: string, c: number, fuga: "aberto" | "fechado" = "aberto") => Math.abs(areaComSinal(contornoNaca(interpretarNaca(naca), fuga, 4001))) * c * c;
const extrusao = (e: FeatureEsboco, d: number, x: Partial<FeatureExtrusao> = {}) => ({ ...(novaFeature("extrusao", 1) as FeatureExtrusao), esboco: e.id, profundidade: d, distancia: d, ...x }) as FeatureExtrusao;
/** regenera, confere que não há erro e que o corpo é um sólido válido; devolve o resultado */
function solido(nome: string, fs: Feature[], vol: number, tol = 1e-3) {
  const r = regenerar(fs), erros = r.erros.map((x) => x.mensagem), forma = pecaAtual();
  verdade(`${nome}: sem erro e sólido válido`, !erros.length && !!forma && verificar(forma).valida, erros.join(" | ").slice(0, 300));
  if (forma) perto(`${nome}: volume`, massa(forma).volume, vol, Math.abs(vol) * tol);
  return r;
}

// ---------- contorno ----------
{
  const e = esboco();
  const { g } = por(e, "2412", O, { x: 200, y: 0 }, { fugaMinima: 0 });
  const teo = contornoNaca(interpretarNaca("2412"), "aberto", 4001).map(([x, y]) => ({ x: x * 200, y: y * 200 }));
  const pts = mapaPontos(e);
  const lados = contornoAerofolio(g, pts.get(g.ba)!, pts.get(g.bf)!);
  verdade("completo aberto = extradorso + fuga + intradorso", lados.map((l) => l.parte).join() === "extradorso,fuga,intradorso");
  let pior = 0;
  for (const { trecho: t } of lados) if (t.tipo === "bspline") for (const p of avaliarBSpline(t, 5)) pior = Math.max(pior, maisPertoNaPolilinha([...teo, teo[0]], p).d);
  verdade("contorno a menos de 0,01 % da corda da curva teórica", pior / 200 < 1e-4, `${((100 * pior) / 200).toFixed(5)} %`);
  perto("área do contorno = fórmula", area(e), areaNaca("2412", 200), areaNaca("2412", 200) * 5e-4);
  const f = por(esboco(), "2412", O, { x: 200, y: 0 }, { fugaMinima: 0 }, "fechado").g;
  verdade("fuga fechada: só os dois lados", contornoAerofolio(f, O, { x: 200, y: 0 }).length === 2);
  const m = por(esboco(), "2412", O, { x: 100, y: 0 }, {}, "fechado").g, fu = contornoAerofolio(m, O, { x: 100, y: 0 })[1].trecho;
  perto("fuga mínima padrão 0,8 mm", Math.hypot(fu.a.x - fu.b.x, fu.a.y - fu.b.y), 0.8, 1e-9);
  recusa("corda nula", () => encontrarLacos({ pontos: e.pontos.map((p) => ({ ...p, x: 3, y: 3 })), geos: e.geos }), "2412", "mesmo ponto");
}

// ---------- corda, incidência, inverter, espelho, cópia e padrão ----------
{
  const e = esboco();
  const { linha, g } = por(e, "2412", { x: 5, y: 5 }, { x: 105, y: 5 }, { fugaMinima: 0 });
  op.restringir(e, { tipo: "coincidente", a: g.ba, b: "origem" });
  op.restringir(e, { tipo: "horizontal", a: linha });
  const cid = op.restringir(e, { tipo: "distancia", a: g.ba, b: g.bf, valor: 150 } as any);
  const st = solver.resolver(e);
  const bf = () => mapaPontos(e).get(g.bf)!;
  perto("corda por cota", bf().x, 150, 1e-6);
  verdade("origem + horizontal + cota da corda = totalmente definido", (st as any).gl === 0, `GL ${(st as any).gl}`);
  perto("área acompanha a corda", area(e), areaNaca("2412", 150), 1);
  (e.restricoes.find((r) => r.id === cid) as any).valor = 90; // é por aqui que a variável global chega ao esboço
  solver.resolver(e);
  perto("mudar o valor da cota muda a corda", bf().x, 90, 1e-6);

  const inc = esboco(), a = (-4 * Math.PI) / 180;
  por(inc, "2412", O, { x: 100 * Math.cos(a), y: 100 * Math.sin(a) }, { fugaMinima: 0 });
  perto("incidência não muda a área", area(inc), areaNaca("2412", 100), 1);
  const cy = (x: FeatureEsboco) => { const p = encontrarLacos(x)[0].poligono; return p.reduce((s, q) => s + q.y, 0) / p.length; };
  verdade("bordo de ataque para cima com incidência de 4°", cy(inc) < 0);

  const n = esboco(), i = esboco();
  por(n, "4412", O, { x: 100, y: 0 });
  por(i, "4412", O, { x: 100, y: 0 }, { inverter: true });
  perto("inverter espelha pela corda", cy(i), -cy(n), 1e-9);
  const [id] = op.espelhar(n, [n.geos[1].id], "eixoH");
  const esp = n.geos.find((x) => x.id === id) as GeoAerofolio;
  const pn = mapaPontos(n);
  verdade("espelho alterna o inverter", esp.inverter === true);
  const pe = contornoAerofolio(esp, pn.get(esp.ba)!, pn.get(esp.bf)!)[0].trecho as any, po = contornoAerofolio(n.geos[1] as GeoAerofolio, O, { x: 100, y: 0 })[0].trecho as any;
  verdade("espelho reflete o contorno ponto a ponto", pe.polos.every((p: P2, k: number) => Math.hypot(p.x - po.polos[k].x, p.y + po.polos[k].y) < 1e-6));

  const c = esboco(), k = por(c, "2412", O, { x: 100, y: 0 });
  const novas = op.transformar(c, [k.g.id], op.transladar({ x: 0, y: 50 }), true);
  const cop = c.geos.find((x) => x.id === novas[0]) as GeoAerofolio;
  verdade("cópia leva o perfil e a corda", cop?.tipo === "aerofolio" && cop.ba !== k.g.ba && encontrarLacos(c).length === 2 && JSON.stringify(cop.perfil) === JSON.stringify(k.g.perfil));
  recusa("aparar", () => op.aparar(c, k.g.id, { x: 50, y: 6 }), "não pode ser aparado");
  recusa("deslocar", () => op.deslocar(c, [k.g.id], 2), "não pode ser deslocado");
  op.excluir(c, [k.g.id]);
  verdade("excluir o perfil deixa a linha da corda (pode ter cotas)", c.geos.some((x) => x.id === k.linha) && c.pontos.some((p) => p.id === k.g.ba));
}

// ---------- metade ----------
{
  verdade("0012 é simétrico", motivoMetade(perfilNaca("0012")) === null);
  recusa("metade de perfil arqueado", () => criarAerofolio(O, { x: 100, y: 0 }, perfilNaca("2412"), novoId, { metade: true }), "2412", "arqueado", "2 %");
  const e = esboco(), { g } = por(e, "0012", O, { x: 100, y: 0 }, { metade: true });
  verdade("metade aberta = extradorso + meia fuga + corda", contornoAerofolio(g, O, { x: 100, y: 0 }).map((l) => l.parte).join() === "extradorso,fuga,corda");
  g.fugaMinima = 0;
  perto("área da metade", area(e), areaNaca("0012", 100) / 2, areaNaca("0012", 100) * 5e-4);
  g.perfil = perfilNaca("2412");
  recusa("trocar por perfil arqueado com a metade ligada", () => encontrarLacos(e), "arqueado");
}

// ---------- Definir totalmente ----------
for (const comLinha of [true, false]) {
  const e = esboco(), { linha } = por(e, "2412", { x: 12, y: 7 }, { x: 131, y: 22 });
  if (!comLinha) op.excluir(e, [linha]);
  const r = definirTotalmente(e, solver, { relacoes: RELACOES_DEFINIR, cotas: true, esquema: "base", mmPx: 0.2 });
  const gl = (solver.resolver(e) as any).gl;
  verdade(`Definir totalmente ${comLinha ? "com" : "sem"} a linha da corda: grau de liberdade zero`, r.estado === "definiu" && gl === 0, `${r.estado}, GL ${gl}`);
}

// ---------- kernel ----------
const nf = (tipo: Parameters<typeof novaFeature>[0], x: object) => ({ ...novaFeature(tipo, 1), ...x }) as Feature;
const eixo = (id: string) => ({ tipo: "eixo" as const, id }), refEsboco = (e: FeatureEsboco) => ({ tipo: "esboco" as const, id: e.id });
const linhaReta = (e: FeatureEsboco, a: P2, b: P2) => {
  const p1 = novoId(), p2 = novoId();
  e.pontos.push({ id: p1, ...a }, { id: p2, ...b });
  e.geos.push({ id: novoId(), tipo: "linha", p1, p2 });
  return e;
};
const perfilEm = (naca: string, c: number, desl = 0, opc: Opc = { fugaMinima: 0 }, ba: P2 = O) => {
  const e = esboco("XY", desl);
  por(e, naca, ba, { x: ba.x + c, y: ba.y }, opc);
  return e;
};
const A200 = areaNaca("2412", 200), A100 = areaNaca("2412", 100);
{
  // extrusão e nomes estáveis ao mudar a corda
  const e = perfilEm("2412", 200), ext = extrusao(e, 50);
  const nomes = () => (registroAtual()?.entradas ?? []).map((x) => x.nome).sort().join(" ");
  solido("extrusão", [e, ext], A200 * 50);
  const antes = nomes();
  verdade("5 faces com nome próprio", new Set(antes.split(" ")).size === 5, antes);
  e.pontos[1].x = 120;
  solido("extrusão com a corda mudada", [e, ext], areaNaca("2412", 120) * 50);
  verdade("nomes das faces iguais depois de mudar a corda", nomes() === antes);

  // corte num bloco
  const base = nf("extrusao", { plano: "XY", centroU: 50, centroV: 0, perfil: { tipo: "retangulo", largura: 140, altura: 60, raioCanto: 0 }, profundidade: 20, distancia: 20 });
  const bloco = regenerar([base]).volume ?? 0, f = perfilEm("2412", 100);
  solido("corte passante no bloco", [base, f, extrusao(f, 20, { operacao: "cortar" })], bloco - A100 * 20);

  // padrões do recurso
  const s = perfilEm("2412", 100), x = extrusao(s, 10);
  solido("padrão linear de 3", [s, x, nf("padraoLinear", { recursos: [x.id], dir1: { ref: eixo("Y"), inverter: false, espacamento: 40, instancias: 3 } })], 3 * A100 * 10);
  const sc = perfilEm("2412", 100, 0, { fugaMinima: 0 }, { x: 60, y: 0 }), xc = extrusao(sc, 10);
  solido("padrão circular de 4", [sc, xc, nf("padraoCircular", { recursos: [xc.id], eixo: eixo("Z"), instancias: 4, angulo: 360, igual: true })], 4 * A100 * 10);
}
{
  // revolução da metade em torno da corda: V = π·∫y²dx
  const met = (naca: string, c: number) => {
    const pts = contornoNaca(interpretarNaca(naca), "aberto", 4001).filter(([, y]) => y >= 0).sort((p, q) => p[0] - q[0]);
    let v = 0;
    for (let i = 1; i < pts.length; i++) v += ((pts[i][1] ** 2 + pts[i - 1][1] ** 2) / 2) * (pts[i][0] - pts[i - 1][0]);
    return Math.PI * v * c ** 3;
  };
  const e = perfilEm("0012", 100, 0, { metade: true, fugaMinima: 0 });
  solido("revolução da metade em torno da corda", [e, nf("revolucao", { esboco: e.id, eixo: eixo("X"), angulo: 360 })], met("0012", 100));
  const c = massa(pecaAtual()).centro;
  verdade("centro do corpo de revolução sobre a corda", Math.hypot(c[1], c[2]) < 1e-3 && c[0] > 30 && c[0] < 50, c.map((v) => v.toFixed(3)).join(", "));
  const linha = e.geos[0].id;
  solido("revolução pela própria linha da corda", [e, nf("revolucao", { esboco: e.id, eixo: { tipo: "linhaEsboco", esboco: e.id, geo: linha }, angulo: 360 })], met("0012", 100));

  // varredura reta e loft entre dois perfis semelhantes (tronco): V = h/3·(A1 + √(A1·A2) + A2)
  const p = perfilEm("2412", 100), t = linhaReta(esboco("YZ"), O, { x: 80, y: 0 });
  solido("varredura reta de 80 mm", [p, t, nf("varredura", { perfil: refEsboco(p), trajetoria: [refEsboco(t)] })], A100 * 80);
  const l1 = perfilEm("2412", 200), l2 = perfilEm("2412", 100, 300);
  solido("loft entre cordas 200 e 100", [l1, l2, nf("loft", { perfis: [refEsboco(l1), refEsboco(l2)] })], (300 / 3) * (A200 + Math.sqrt(A200 * A100) + A100));
  const l3 = perfilEm("4412", 100, 300);
  const rl = regenerar([l1, l3, nf("loft", { perfis: [refEsboco(l1), refEsboco(l3)] })]);
  verdade("loft entre perfis diferentes: sólido válido", !rl.erros.length && verificar(pecaAtual()).valida && (rl.volume ?? 0) > 100 * (A200 + A100), rl.erros.map((x) => x.mensagem).join(" | "));
}

// ---------- variável global, arquivo e WJCalcEng ----------
{
  const e = esboco(), { linha, g } = por(e, "2412", O, { x: 100, y: 0 }, { fugaMinima: 0 });
  op.restringir(e, { tipo: "coincidente", a: g.ba, b: "origem" });
  op.restringir(e, { tipo: "horizontal", a: linha });
  const cid = op.restringir(e, { tipo: "distancia", a: g.ba, b: g.bf, valor: 100 } as any);
  (e.restricoes.find((r) => r.id === cid) as any).expr = "=corda";
  const doc = { ...documentoVazio(), features: [e, extrusao(e, 50)], variaveis: [{ nome: "corda", expr: "200" }] };
  const eq = aplicarEquacoes(doc);
  verdade("variável global alcança a cota da corda", eq.esbocosAlterados.includes(e.id) && !eq.erros.length);
  solver.resolver(e);
  solido("corda pela variável global", doc.features, A200 * 50);

  const lido = validarDocumento(JSON.parse(JSON.stringify(doc)));
  verdade("salvar e reabrir mantém o perfil inteiro", JSON.stringify((lido.features[0] as FeatureEsboco).geos) === JSON.stringify(e.geos));
  solido("peça reaberta", lido.features, A200 * 50);
  const antigo = { ...documentoVazio(), features: [linhaReta(esboco(), O, { x: 10, y: 0 })] };
  verdade("arquivo sem perfil abre igual", JSON.stringify(validarDocumento(JSON.parse(JSON.stringify(antigo))).features) === JSON.stringify(antigo.features));

  // CG da área contra a integral do contorno fino da fórmula
  const q = contornoNaca(interpretarNaca("2412"), "aberto", 4001);
  let A = 0, X = 0, Y = 0;
  q.forEach(([x0, y0], i) => { const [x1, y1] = q[(i + 1) % q.length], k = x0 * y1 - x1 * y0; A += k / 2; X += ((x0 + x1) * k) / 6; Y += ((y0 + y1) * k) / 6; });
  const { regioes, avisos } = regioesDoEsboco(e), cg = calcular(regioes, {}, { ...docNovo().cg2d.material, espessura: 1 });
  verdade("WJCalcEng: uma região, sem avisos", regioes.length === 1 && !avisos.length, avisos.join(" | "));
  perto("WJCalcEng: área", Math.abs(regioes[0].contorno.A), A200, A200 * 5e-4);
  perto("WJCalcEng: CG x", cg.cg!.x, (200 * X) / A, 0.02);
  perto("WJCalcEng: CG y", cg.cg!.y, (200 * Y) / A, 0.02);
}
{
  // CG: furo dentro do perfil desconta; círculo atravessando o contorno avisa
  const e = perfilEm("2412", 100), circulo = (x: number, r: number) => { const c = novoId(); e.pontos.push({ id: c, x, y: 1 }); e.geos.push({ id: novoId(), tipo: "circulo", c, r }); };
  circulo(30, 3);
  const f = regioesDoEsboco(e), maior = f.regioes.find((r) => r.profundidade === 0)!;
  perto("WJCalcEng: furo dentro do perfil desconta a área", maior.liquida.A, A100 - Math.PI * 9, 0.5);
  verdade("WJCalcEng: furo de dentro não gera aviso", !f.avisos.length);
  circulo(100, 8);
  verdade("WJCalcEng: contorno cruzado avisa", regioesDoEsboco(e).avisos.some((a) => a.includes("perfil aerodinâmico")));

  // WJGoldDiamond: o perfil não vira fio, avisa e não derruba os outros fios
  const j = perfilEm("2412", 5);
  linhaReta(j, { x: 0, y: 2 }, { x: 4, y: 2 });
  const o = ornamentar([{ id: "o", nome: "Ornamento 1", ativo: true, esboco: j, altura: 0.1, diametro: 0.6, simetria: "nenhuma", envolver: true, pontas: true, fios: {}, pontos: {} }], 9, () => 1.7);
  verdade("joia: perfil fica de fora com aviso, a linha continua", o.fios.length === 1 && o.avisos.some((a) => a.includes("perfil aerodinâmico")), o.avisos.join(" | "));
}
console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo");
process.exit(falhas ? 1 : 0);
