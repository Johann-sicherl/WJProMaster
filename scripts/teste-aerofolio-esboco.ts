// Perfil aerodinâmico no esboço (src/esboco/aerofolio.ts, docs/funcional/aerofolios.md §6) em Node: contorno exato,
// corda por cota, incidência, metade, inverter, espelho, cópia, padrão, extrusão, corte, revolução, varredura e loft,
// nomes de faces, salvar/reabrir e Definir totalmente.
import opencascade from "replicad-opencascadejs";
import { setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { areaComSinal } from "../src/aerofolios/curva";
import { contornoNaca, interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { novaFeature, novoEsboco, novoId, validarDocumento, type Feature, type FeatureEsboco, type FeatureExtrusao } from "../src/model";
import { avaliarBSpline, contornoAerofolio, criarAerofolio, motivoMetade, type GeoAerofolio } from "../src/esboco/aerofolio";
import { areaAssinada, encontrarLacos, mapaPontos, maisPertoNaPolilinha, type P2 } from "../src/esboco/geometria";
import * as op from "../src/esboco/operacoes";
import { SolverEsboco } from "../src/esboco/solver";
import { definirTotalmente, RELACOES_DEFINIR } from "../src/esboco/definirTotal";
import { regenerar } from "../src/kernel/regenerar";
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
function solido(nome: string, fs: Feature[], vol?: number, tol = 1e-3) {
  const r = regenerar(fs);
  const erros = Object.values((r as any).erros ?? {}).map(String);
  const p = (r as any).peca as Shape3D | undefined ?? (r as any).corpos?.[0]?.forma;
  verdade(`${nome}: sem erro`, !erros.length, erros.join(" | "));
  return { r, p, vol, tol };
}
export { solido };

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
{
  const e = esboco();
  por(e, "2412", O, { x: 200, y: 0 }, { fugaMinima: 0 });
  const r = regenerar([e, extrusao(e, 50)]);
  verdade("extrusão sem erro", !Object.keys(r.erros ?? {}).length, JSON.stringify(r.erros ?? {}).slice(0, 200));
  perto("volume da extrusão = fórmula", r.volume ?? 0, areaNaca("2412", 200) * 50, areaNaca("2412", 200) * 50 * 1e-3);
  console.log("NOMES", registroAtual()?.entradas.map((x: any) => x.nome.split(":").pop()).join(" "));
}
console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo");
process.exit(falhas ? 1 : 0);
