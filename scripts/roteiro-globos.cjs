// Roteiro do globo nas cotas ligadas a variável global (decisão do Johann, 11/12/2026), tablet (toque) e computador:
// 2 cotas do esboço ligadas a "=Vao" mostram o globo → duplo toque 14,5 → 15,5 muda as duas → Ctrl+Z volta →
// Desvincular tira o globo só de uma; e as cotas do recurso no modelo (campo "=Vao") também.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-globos.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};
const DOC = JSON.parse(execFileSync("npx", ["tsx", "scripts/doc-globais.ts"], { encoding: "utf8" }).trim().split("\n").pop());

async function perfil(b, dispositivo) {
  const toque = dispositivo === "tablet";
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: toque, isMobile: toque, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, dispositivo);
  await p.goto(URL);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    for (let i = 0; i < 100; i++) {
      await p.waitForTimeout(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await p.waitForTimeout(300);
  };
  const doc = () => p.evaluate(() => window.__cad.doc());
  const cotas = async () => (await doc()).features.find((f) => f.tipo === "esboco").restricoes.filter((r) => r.valor !== undefined && r.tipo === "distancia");
  const tocar = async (loc) => {
    if (toque) await loc.tap(); else await loc.click();
  };
  // com Selecionar, o 1º toque na cota já abre a caixa (o 2º fecharia aplicando): um toque basta
  const duplo = async (loc) => {
    await tocar(loc);
    await p.waitForTimeout(400);
  };

  await p.evaluate((d) => window.__cad.abrir(d), DOC);
  await pronto();
  console.log(`\n--- ${dispositivo} ---`);
  await p.locator("#arvore li", { hasText: "Esboço1" }).first().dispatchEvent("dblclick");
  await p.waitForTimeout(900);
  await p.evaluate(() => window.__cad.viewport.enquadrar?.(false));
  await p.waitForTimeout(400);

  ok("2 cotas ligadas: globo SVG nas duas", (await p.locator(".cota-rotulo svg.globo").count()) === 2);
  const rot = p.locator(".cota-rotulo", { has: p.locator("svg.globo") });
  ok("rótulo mostra o valor depois do globo", /14,5/.test(await rot.first().innerText()));
  ok("dica: Variável global Vao = 14,5", (await rot.first().getAttribute("title")) === "Variável global Vao = 14,5");
  if (PASTA) await p.screenshot({ path: `${PASTA}/globo-cota-${dispositivo}.png` });

  // duplo toque: caixa "🌐 Vao = 14,5" + aviso "Muda também 2"
  await duplo(rot.first());
  const caixa = p.locator(".cota-edicao.com-globo");
  ok("caixa abre com o globo e o nome", (await caixa.count()) === 1 && /Vao =/.test(await caixa.innerText()));
  ok("caixa mostra o número da global", (await caixa.locator("input").inputValue()) === "14,5");
  ok("aviso 'Muda também'", /Muda também 2/.test(await caixa.innerText()), await caixa.innerText());
  if (PASTA) await p.screenshot({ path: `${PASTA}/globo-caixa-${dispositivo}.png` });
  await caixa.locator("input").fill("15,5");
  await tocar(caixa.locator(".ce-ok"));
  await pronto();
  const d1 = await doc();
  ok("a variável global Vao virou 15,5", Number(String(d1.variaveis[0].expr).replace(",", ".")) === 15.5, d1.variaveis[0].expr);
  const c1 = await cotas();
  ok("as duas cotas passaram a 15,5", c1.length === 2 && c1.every((c) => Math.abs(c.valor - 15.5) < 1e-6), JSON.stringify(c1.map((c) => c.valor)));
  ok("o recurso Base acompanha (profundidade 15,5)", Math.abs(d1.features.find((f) => f.id === "base").profundidade - 15.5) < 1e-6);

  // Ctrl+Z desfaz a mudança da global inteira
  await p.keyboard.press("Control+z");
  await pronto();
  const d2 = await doc();
  ok("Ctrl+Z volta a global para 14,5", String(d2.variaveis[0].expr).replace(",", ".") === "14.5" || d2.variaveis[0].expr === "14,5", d2.variaveis[0].expr);
  ok("Ctrl+Z volta as duas cotas", (await cotas()).every((c) => Math.abs(c.valor - 14.5) < 1e-6));

  // Desvincular: só uma perde o globo
  await duplo(p.locator(".cota-rotulo", { has: p.locator("svg.globo") }).first());
  await tocar(p.locator(".cota-edicao .ce-desv"));
  await pronto();
  const c2 = await cotas();
  ok("Desvincular tira a expressão só desta cota", c2.filter((c) => c.expr).length === 1);
  ok("sobra 1 globo no esboço", (await p.locator(".cota-rotulo svg.globo").count()) === 1);
  ok("a cota desvinculada mantém o valor", c2.every((c) => Math.abs(c.valor - 14.5) < 1e-6));

  // cotas do recurso no modelo: Base com campo "=Vao"
  await p.evaluate((d) => window.__cad.abrir(d), DOC);
  await pronto();
  await p.locator("#arvore li", { hasText: "Base" }).first().dispatchEvent("dblclick");
  await p.waitForTimeout(900);
  ok("cota do recurso no modelo com globo", (await p.locator(".cota-modelo svg.globo").count()) >= 1);
  if (PASTA) await p.screenshot({ path: `${PASTA}/globo-modelo-${dispositivo}.png` });
  const cm = p.locator(".cota-modelo", { has: p.locator("svg.globo") }).first();
  await cm.dispatchEvent("pointerdown"); // a edição abre no pointerdown (o rótulo ainda se ajusta à câmera)
  await p.waitForTimeout(300);
  ok("edição no modelo mostra o nome e o Desvincular", (await p.locator(".cota-modelo-extra .cme-desv").count()) === 1 && /Vao/.test(await p.locator(".cota-modelo-extra").innerText()));
  await p.locator(".cota-modelo-edicao").fill("16");
  await p.keyboard.press("Enter");
  await pronto();
  const d3 = await doc();
  ok("pelo modelo, a global muda e leva o esboço", Number(String(d3.variaveis[0].expr).replace(",", ".")) === 16 && (await cotas()).every((c) => c.expr ? Math.abs(c.valor - 16) < 1e-6 : true));
  ok("sem erros de JS", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  await perfil(b, "tablet");
  await perfil(b, "computador");
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nGlobos: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
