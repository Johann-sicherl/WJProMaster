// Roteiro da Régua em escala real (WJCAD, tablet 1280×800, toque; celular e mouse também) com o Playwright.
// Calibração simulada (TCL TAB A1 Plus: 4,6541 px/mm). Não entra no pnpm teste.
//   node scripts/roteiro-regua.cjs   (com `pnpm dev --port 5199 --strictPort` rodando)
const { chromium } = require("playwright");
const RAIZ = process.env.URL_WJ ?? "http://localhost:5199/";
const PX = 4.6541;
let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };
const perto = (a, b, t = 1e-3) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));

async function preparar(b, viewport, dispositivo, toque) {
  const ctx = await b.newContext({ viewport, hasTouch: toque });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(`${RAIZ}cad/`);
  await p.evaluate(([px, d]) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("jlscad:pxPorMm", String(px));
    localStorage.removeItem("wjcad:regua");
  }, [PX, dispositivo]);
  await p.reload();
  await p.waitForTimeout(2000);
  await p.evaluate(() => window.__cad.abrirExemplo());
  await p.waitForTimeout(2000);
  return { p, erros, ctx };
}
const botao = (p) => p.locator('#barra-vistas button[aria-label^="Régua"]');
const abrirBarra = async (p) => { if ((await p.locator("#barra-vistas .caixa-vistas").count()) === 0) await p.locator("#barra-vistas .seta-vistas").tap(); };
const lerMm = (p) => p.evaluate(() => document.querySelector(".regua [data-mm]")?.textContent ?? "");
const centro = async (p, sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  // ---- tablet, toque ----
  {
    const { p, erros } = await preparar(b, { width: 1280, height: 800 }, "tablet", true);
    await abrirBarra(p);
    await botao(p).tap();
    await p.waitForTimeout(500);
    ok("abre a régua", (await p.locator(".regua").count()) === 1);
    ok("botão pressionado", (await botao(p).getAttribute("aria-pressed")) === "true");
    ok("leitura inicial 80,0 mm (ponteiros em 20 e 100)", (await lerMm(p)) === "80,0 mm", await lerMm(p));
    // 100 mm na régua = 465,41 px na tela
    const pa = await centro(p, '[data-pino="a"]'), pb = await centro(p, '[data-pino="b"]');
    ok("80 mm = 372,3 px entre os ponteiros", perto(pb.x - pa.x, 80 * PX, 2e-3), `${(pb.x - pa.x).toFixed(1)} px`);
    // arrastar o fim com o toque (CDP): de 100 mm para 150 mm
    const cdp = await p.context().newCDPSession(p);
    const f0 = await centro(p, '[data-pino="b"] span');
    const x1 = f0.x + 50 * PX;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: f0.x, y: f0.y }] });
    for (let i = 1; i <= 6; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: f0.x + ((x1 - f0.x) * i) / 6, y: f0.y }] }); await p.waitForTimeout(40); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(200);
    ok("arrasto do fim (toque): ≈ 130 mm de distância", /^1[23]\d,\d mm$/.test(await lerMm(p)) && perto(parseFloat((await lerMm(p)).replace(",", ".")), 130, 0.01), await lerMm(p));
    // arrastar pela própria faixa: dedo na faixa em 40 mm e vai até 70 mm → o ponteiro mais próximo segue
    const fx = await p.locator("[data-faixa]").boundingBox();
    const ya = fx.y + 50;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fx.x + 40 * PX, y: ya }] });
    for (let i = 1; i <= 6; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: fx.x + (40 + 5 * i) * PX, y: ya }] }); await p.waitForTimeout(40); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(200);
    const pf = await centro(p, '[data-pino="a"]');
    ok("arrasto pela faixa: ponteiro mais próximo (início) vai a 70 mm", perto(pf.x - fx.x, 70 * PX, 4e-3), `${((pf.x - fx.x) / PX).toFixed(1)} mm`);
    // ajuste fino
    const antes = parseFloat((await lerMm(p)).replace(",", "."));
    await p.locator('[data-a="mais"]').tap();
    await p.waitForTimeout(150);
    const depois = parseFloat((await lerMm(p)).replace(",", "."));
    ok("+0,1 mm no ponteiro escolhido (início, o último tocado): distância muda 0,1", Math.abs(Math.abs(depois - antes) - 0.1) < 0.011, `${antes} → ${depois}`);
    // toque na faixa move o ponteiro mais próximo
    const fb = await p.locator("[data-faixa]").boundingBox();
    await p.touchscreen.tap(fb.x + 60 * PX, fb.y + 10);
    await p.waitForTimeout(200);
    const pa2 = await centro(p, '[data-pino="a"]');
    ok("toque na faixa leva o ponteiro mais próximo (início) a 60 mm", perto(pa2.x - fb.x, 60 * PX, 4e-3), `${((pa2.x - fb.x) / PX).toFixed(1)} mm`);
    // mm inteiro
    await p.locator("[data-travar]").tap();
    await p.waitForTimeout(150);
    ok("mm inteiro: leitura sem fração", /,0 mm$/.test(await lerMm(p)), await lerMm(p));
    // girar
    await p.locator('[data-a="girar"]').tap();
    await p.waitForTimeout(300);
    ok("gira para vertical", (await p.locator(".regua.regua-v").count()) === 1);
    const va = await centro(p, '[data-pino="a"]'), vb = await centro(p, '[data-pino="b"]');
    ok("vertical: mesma distância em px no eixo Y", perto(Math.abs(vb.y - va.y), Math.abs(parseFloat((await lerMm(p)).replace(",", "."))) * PX, 3e-3), `${Math.abs(vb.y - va.y).toFixed(1)} px`);
    await p.screenshot({ path: "docs/global/capturas/regua/tablet-vertical.png" });
    await p.locator('[data-a="girar"]').tap();
    await p.waitForTimeout(300);
    await p.locator('[data-a="zerar"]').tap();
    await p.waitForTimeout(200);
    ok("zerar volta a 80,0 mm", (await lerMm(p)) === "80,0 mm", await lerMm(p));
    await p.locator("[data-travar]").tap();
    await p.screenshot({ path: "docs/global/capturas/regua/tablet-horizontal.png" });
    // o modelo não mudou e a régua some ao fechar
    await p.locator('[data-a="x"]').tap();
    await p.waitForTimeout(200);
    ok("fecha e remove a régua", (await p.locator(".regua").count()) === 0);
    ok("botão solto ao fechar", (await botao(p).getAttribute("aria-pressed")) === "false");
    ok("sem erros de página (tablet)", erros.length === 0, erros.join(" | "));
  }
  // ---- celular 390×844 ----
  {
    const { p, erros } = await preparar(b, { width: 390, height: 844 }, "celular", true);
    await abrirBarra(p);
    await botao(p).tap();
    await p.waitForTimeout(500);
    ok("celular: abre a régua", (await p.locator(".regua").count()) === 1);
    const r = await p.locator("[data-faixa]").boundingBox();
    ok("celular: faixa dentro da tela, sem rolagem lateral", r.x >= 0 && r.x + r.width <= 391 && (await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)), `${r.width.toFixed(0)} px`);
    const pn = await p.locator("[data-painel]").boundingBox();
    ok("celular: painel cabe na tela", pn.x >= 0 && pn.x + pn.width <= 391 && pn.y + pn.height <= 845, `${pn.width.toFixed(0)}×${pn.height.toFixed(0)}`);
    const fim = await p.locator('[data-pino="b"] span').boundingBox();
    ok("celular: ponteiro de fim visível por inteiro", fim.x >= 0 && fim.x + fim.width <= 391, `${fim.x.toFixed(0)}…${(fim.x + fim.width).toFixed(0)}`);
    ok("celular: ponteiros ≥ 44 px", (await p.locator('[data-pino="a"] span').boundingBox()).width >= 44);
    await p.screenshot({ path: "docs/global/capturas/regua/celular.png" });
    ok("sem erros de página (celular)", erros.length === 0, erros.join(" | "));
  }
  // ---- computador, mouse ----
  {
    const { p, erros } = await preparar(b, { width: 1440, height: 900 }, "computador", false);
    console.log("barra:", await p.evaluate(() => document.querySelector("#barra-vistas")?.className + " | " + document.querySelectorAll("#barra-vistas button").length));
    if ((await p.locator("#barra-vistas .caixa-vistas").count()) === 0) await p.locator("#barra-vistas .seta-vistas").click();
    await botao(p).click();
    await p.waitForTimeout(400);
    const fb = await p.locator("[data-faixa]").boundingBox();
    // mouse: arrasta o início com o mouse
    const a0 = await centro(p, '[data-pino="a"]');
    await p.mouse.move(a0.x, a0.y);
    await p.mouse.down();
    await p.mouse.move(a0.x + 30 * PX, a0.y, { steps: 6 });
    await p.mouse.up();
    ok("mouse: início arrastado 30 mm (distância 50 mm)", perto(parseFloat((await lerMm(p)).replace(",", ".")), 50, 0.01), await lerMm(p));
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    ok("Esc fecha a régua", (await p.locator(".regua").count()) === 0);
    ok("sem erros de página (computador)", erros.length === 0, erros.join(" | "));
  }
  await b.close();
  if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
  console.log("\nrégua: roteiro ok");
})();
