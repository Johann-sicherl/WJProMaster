// Corpo aerodinâmico (src/aerofolios/corpo.ts, docs/funcional/aerofolios.md §7.2) em Node: volume contra π·∫y²dx, nariz a
// 90°, recusa do arqueado, diâmetro travado e livre, ângulo parcial, furo traseiro, salvar/reabrir e editar o esboço.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { alturaContorno, alturaCorpo, corpoPadrao, diametroCorpo, erroCorpo, montarCorpo, perfilDoCorpo, recuoDoFuro, type ParamCorpo } from "../src/aerofolios/corpo";
import { contornoNaca, interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { avaliarBSpline, contornoAerofolio, noVao, type GeoAerofolio } from "../src/esboco/aerofolio";
import { mapaPontos } from "../src/esboco/geometria";
import { SolverEsboco } from "../src/esboco/solver";
import { massa, verificar } from "../src/kernel/avaliar";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { documentoVazio, validarDocumento, type Feature, type FeatureEsboco } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const solver = await SolverEsboco.criar();
let falhas = 0;
const verdade = (nome: string, v: boolean, extra = "") => {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
};
const perto = (nome: string, v: number, esperado: number, tol: number) =>
  verdade(nome, Math.abs(v - esperado) <= tol, `${v.toFixed(4)} (esperado ${esperado.toFixed(4)} ± ${tol.toPrecision(2)})`);

/** meio contorno da fórmula: [x, y] com corda 1, do nariz à cauda */
const meio = (naca: string) => contornoNaca(interpretarNaca(naca), "aberto", 8001).filter(([, y]) => y >= 0).sort((p, q) => p[0] - q[0]);
/** π·∫(y² − r²)dx de x0 a x1 (corda 1, y escalado por k) */
function integral(naca: string, x0 = 0, x1 = 1, k = 1, r = 0) {
  const l = meio(naca);
  let v = 0;
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i];
    if (a[0] < x0 || b[0] > x1) continue;
    v += (((k * a[1]) ** 2 + (k * b[1]) ** 2) / 2 - r * r) * (b[0] - a[0]);
  }
  return Math.PI * v;
}
function solido(nome: string, fs: Feature[], vol: number, tol = 2e-3) {
  const r = regenerar(fs), forma = pecaAtual();
  verdade(`${nome}: sem erro e sólido válido`, !r.erros.length && !!forma && verificar(forma).valida, r.erros.map((x) => x.mensagem).join(" | ").slice(0, 300));
  if (forma) perto(`${nome}: volume (≤ ${100 * tol} %)`, massa(forma).volume, vol, vol * tol);
  return forma;
}
const corpo = (naca: string, x: Partial<ParamCorpo> = {}) => ({ ...corpoPadrao(perfilNaca(naca, "aberto")), ...x });
const extr = (naca: string, x: Partial<ParamCorpo> = {}) => corpo(naca, { forma: "extrusao", ...x });
/** área do contorno inteiro (curva exata, corda L, com a fuga), por amostragem densa */
function area(p: ParamCorpo) {
  const g: GeoAerofolio = { id: "", tipo: "aerofolio", ba: "", bf: "", perfil: perfilDoCorpo(p), fugaMinima: p.fuga };
  const l = contornoAerofolio(g, { x: 0, y: 0 }, { x: p.comprimento, y: 0 }, false)
    .flatMap(({ trecho: t }) => (t.tipo === "linha" ? [t.a, t.b] : avaliarBSpline(t, 64)));
  return Math.abs(l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
}
const esb = (fs: Feature[], i = 0) => fs[i] as FeatureEsboco;
const V12 = integral("0012");

// critério 9 e campos
{
  const p = corpo("0012"), fs = montarCorpo(p), e = esb(fs), g = e.geos[1] as GeoAerofolio, m = mapaPontos(e);
  verdade("só esboço e Revolução, com linha de construção na corda", fs.map((f) => f.tipo).join() === "esboco,revolucao" && (e.geos[0] as any).construcao === true && g.metade === true);
  perto("diâmetro travado = 12 % do comprimento", diametroCorpo(p), 24, 0.03);
  solido("0012 a 360°", fs, V12 * 200 ** 3);
  const nariz = contornoAerofolio(g, m.get(g.ba)!, m.get(g.bf)!)[0].trecho as any, { d } = noVao(nariz, 0, 0);
  perto("tangente no nariz (graus com o eixo)", (Math.atan2(d.y, d.x) * 180) / Math.PI, 90, 0.5);
  verdade("esboço totalmente definido", (solver.resolver(e) as any).gl === 0);
  const cx = pecaAtual()!.boundingBox;
  perto("nariz em −200, cauda na origem", cx.bounds[0][0], -200, 0.05);
  perto("diâmetro no sólido", cx.bounds[1][2] - cx.bounds[0][2], diametroCorpo(p), 0.05);
}
// critério 10
{
  const p = corpo("2412", { forma: "revolucao" });
  let msg = "";
  try { montarCorpo(p); } catch (x) { msg = (x as Error).message; }
  verdade("2412 é recusado com o motivo", msg.includes("2412") && msg.includes("arqueado") && msg.includes("simétrico"), `→ "${msg}"`);
}
// diâmetro livre
{
  const p = corpo("0012", { travado: false, diametro: 40 });
  verdade("nome diz que foi escalado", /0012.*escalada para 20 %/.test(perfilDoCorpo(p).nome), perfilDoCorpo(p).nome);
  const f = solido("diâmetro livre de 40 mm", montarCorpo(p), integral("0012", 0, 1, 40 / diametroCorpo(corpo("0012"))) * 200 ** 3);
  const b = f!.boundingBox.bounds;
  perto("diâmetro livre no sólido", b[1][2] - b[0][2], 40, 0.08);
  verdade("livre na mesma proporção não muda o perfil", perfilDoCorpo(corpo("0012", { travado: false, diametro: diametroCorpo(corpo("0012")) })) .nome.includes("escalada") === false);
}
solido("ângulo de 90°", montarCorpo(corpo("0012", { angulo: 90 })), (V12 * 200 ** 3) / 4);
// furo traseiro
{
  const p = corpo("0015", { furo: { ativo: true, diametro: 8, profundidade: 25 } });
  const boca = 1 - recuoDoFuro(p) / 200, fundo = boca - 25 / 200, r = 4 / 200;
  const vol = (integral("0015", 0, fundo) + integral("0015", fundo, boca, 1, r)) * 200 ** 3;
  const fs = montarCorpo(p);
  verdade("furo = outro esboço e corte em Revolução", fs.map((f) => f.tipo).join() === "esboco,revolucao,esboco,revolucao" && (fs[3] as any).operacao === "cortar");
  verdade("esboço do furo totalmente definido", (solver.resolver(esb(fs, 2)) as any).gl === 0);
  const f = solido("furo traseiro", fs, vol);
  perto("o corpo termina na boca do furo", f!.boundingBox.bounds[1][0], -recuoDoFuro(p), 0.1);
  verdade("furo maior que o corpo é recusado", erroCorpo({ ...p, furo: { ...p.furo, diametro: 31 } })!.includes("menor que o do corpo"));
  verdade("furo que atravessa o nariz é recusado", erroCorpo({ ...p, furo: { ...p.furo, profundidade: 177 } })!.includes("nariz"));
  verdade("furo desligado não é conferido", erroCorpo({ ...p, furo: { ativo: false, diametro: 99, profundidade: 0 } }) === null);
  // corda mudada no esboço: o furo continua na cauda
  const e = esb(fs);
  (e.restricoes.find((x) => x.tipo === "distancia") as any).valor = 260;
  solver.resolver(e);
  const g = regenerar(fs), b = pecaAtual()!.boundingBox.bounds;
  verdade("corda mudada para 260: furo segue na cauda, um corpo só", !g.erros.length && Math.abs(b[0][0] + 260) < 0.1 && b[1][0] < -5 && verificar(pecaAtual()!).valida, JSON.stringify(b));
}
// Extrusão plano médio: simétrico e arqueado, altura, largura em Z, volume = área × largura, fuga 0 e 0,8
for (const naca of ["0012", "4412"]) {
  for (const fuga of [0, 0.8]) {
    const p = extr(naca, { largura: 30, fuga }), fs = montarCorpo(p), nome = `extrusão ${naca}, fuga ${fuga}`;
    verdade(`${nome}: esboço + Extrusão plano médio`, fs.map((f) => f.tipo).join() === "esboco,extrusao" && (fs[1] as any).condicao.tipo === "planoMedio");
    verdade(`${nome}: perfil inteiro, esboço definido`, !(esb(fs).geos[1] as GeoAerofolio).metade && (solver.resolver(esb(fs)) as any).gl === 0);
    const f = solido(nome, fs, area(p) * 30)!, b = f.boundingBox.bounds;
    perto(`${nome}: altura no sólido`, b[1][1] - b[0][1], alturaCorpo(p), 0.02);
    perto(`${nome}: −Z`, b[0][2], -15, 1e-3);
    perto(`${nome}: +Z`, b[1][2], 15, 1e-3);
    perto(`${nome}: nariz e cauda (o nariz arqueado passa um pouco de x = 0)`, b[1][0] - b[0][0], 200, 0.15);
  }
}
{
  perto("altura do 0012 = 12 % (fuga 0)", alturaCorpo(extr("0012", { fuga: 0 })), 24, 0.03);
  verdade("fuga 0,8 muda pouco a altura", alturaCorpo(extr("0012")) > alturaCorpo(extr("0012", { fuga: 0 })));
  const p = extr("4412", { travado: false, altura: 50, largura: 20 });
  verdade("altura livre: o nome diz", /4412.*altura escalada para 25 %/.test(perfilDoCorpo(p).nome), perfilDoCorpo(p).nome);
  perto("altura livre de 50 mm no contorno", alturaContorno(perfilDoCorpo(p), 200, p.fuga), 50, 1e-4);
  const f = solido("altura livre de 50 mm", montarCorpo(p), area(p) * 20)!, b = f.boundingBox.bounds;
  perto("altura livre no sólido", b[1][1] - b[0][1], 50, 0.02);
  verdade("arqueado abre em Extrusão, simétrico em Revolução", corpo("2412").forma === "extrusao" && corpo("0012").forma === "revolucao");
  verdade("Revolução com arqueado segura com o motivo", erroCorpo({ ...corpo("2412"), forma: "revolucao" })!.includes("arqueado"));
  verdade("largura zero é recusada", erroCorpo(extr("0012", { largura: 0 }))!.includes("largura"));
  verdade("altura menor que a fuga é recusada", erroCorpo(extr("0012", { travado: false, altura: 0.5 }))!.includes("altura"));
  verdade("furo e ângulo não entram na extrusão", montarCorpo(extr("0012", { angulo: 0, furo: { ativo: true, diametro: 99, profundidade: 0 } })).length === 2);
  const doc = documentoVazio();
  doc.features = montarCorpo(extr("2412", { largura: 40 }));
  solido("extrusão: salvar e reabrir", validarDocumento(JSON.parse(JSON.stringify(doc))).features, area(extr("2412", { largura: 40 })) * 40);
}
// salvar, reabrir e editar
{
  const doc = documentoVazio();
  doc.features = montarCorpo(corpo("0012"));
  const volta = validarDocumento(JSON.parse(JSON.stringify(doc)));
  solido("salvar e reabrir", volta.features, V12 * 200 ** 3);
  const e = esb(volta.features);
  (e.restricoes.find((x) => x.tipo === "distancia") as any).valor = 100;
  solver.resolver(e);
  solido("editar a corda no esboço para 100", volta.features, V12 * 100 ** 3);
}
console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo");
process.exit(falhas ? 1 : 0);
