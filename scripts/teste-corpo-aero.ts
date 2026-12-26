// Corpo aerodinâmico (src/aerofolios/corpo.ts, docs/funcional/aerofolios.md §7.2) em Node: volume contra π·∫y²dx, nariz a
// 90°, recusa do arqueado, diâmetro travado e livre, ângulo parcial, furo traseiro, salvar/reabrir e editar o esboço.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { corpoPadrao, diametroCorpo, erroCorpo, montarCorpo, perfilDoCorpo, recuoDoFuro, type ParamCorpo } from "../src/aerofolios/corpo";
import { contornoNaca, interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { contornoAerofolio, noVao, type GeoAerofolio } from "../src/esboco/aerofolio";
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
  const p = corpo("2412");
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
