// Roteiro da distância entre faces paralelas na barra de status (pedido do Johann, 03/12/2026), tablet 1280×800 com toque:
// base 40 × 25 × 8 com ressalto de 5 mm: Medir + toque nos dois topos → "Distância 5 mm"; topo e frente → texto normal; fechar o Medir limpa;
// pré-seleção com Shift (mesmos topos) → "Distância 5 mm"; três faces → texto normal.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-distancia-faces.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.goto(URL);
  await p.waitForTimeout(2500);
  const pronto = async () => { for (let i = 0; i < 120; i++) { await p.waitForTimeout(150); if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break; } await p.waitForTimeout(700); };
  const status = () => p.locator("#st-estado").innerText();
  await p.evaluate(async () => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const base = m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    op.retangulo(base, op.ponto(base, { x: -20, y: -12.5 }), op.ponto(base, { x: 20, y: 12.5 }));
    const ex = { ...m.novaFeature("extrusao", 1), esboco: base.id, profundidade: 8 };
    // degrau: topo da base em z = 8 e topo do ressalto 20 × 10 em z = 13 (as duas ficam visíveis na vista)
    const esb2 = m.novoEsboco(2, { tipo: "plano", plano: "XY", deslocamento: 8 });
    op.retangulo(esb2, op.ponto(esb2, { x: -5, y: -5 }), op.ponto(esb2, { x: 15, y: 5 }));
    const ex2 = { ...m.novaFeature("extrusao", 2), esboco: esb2.id, profundidade: 5 };
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Degrau", features: [base, ex, esb2, ex2] });
  });
  await pronto();
  await p.evaluate(() => window.__cad.viewport.enquadrar?.());
  await p.waitForTimeout(300);
  const tocar = async (q, tipo = "dedo", shift = false) => {
    const cv = await p.locator("#viewport canvas").first().boundingBox();
    const t = await p.evaluate((x) => window.__cad.viewport.mundoParaTela(x), q);
    const x = cv.x + t.x, y = cv.y + t.y;
    if (tipo === "dedo") await p.touchscreen.tap(x, y);
    else { if (shift) await p.keyboard.down("Shift"); await p.mouse.click(x, y); if (shift) await p.keyboard.up("Shift"); }
    await p.waitForTimeout(500);
  };
  // 1) Medir (única forma de somar por toque)
  await p.locator("#abas button", { hasText: "Avaliar" }).first().tap();
  await p.locator("#faixa-comandos button", { hasText: "Medir" }).first().tap();
  await p.waitForTimeout(400);
  const BASE = [-15, -8, 8], RESS = [5, 0, 13], FRENTE = [-10, -12.5, 4];
  await tocar(BASE);
  ok("uma face: texto normal", !/Distância/.test(await status()), await status());
  await tocar(RESS);
  ok("dois topos (toque): Distância 5 mm", (await status()).includes("Distância 5 mm"), await status());
  if (PASTA) await p.screenshot({ path: `${PASTA}/1-medir-distancia.png` });
  await tocar(FRENTE);
  ok("terceiro toque recomeça: 1 face, texto normal", !/Distância/.test(await status()), await status());
  await tocar(BASE);
  ok("frente + topo (perpendiculares): texto normal", !/Distância/.test(await status()), await status());
  await p.locator("#abas button", { hasText: "Avaliar" }).first().tap();
  await p.locator("#faixa-comandos button", { hasText: "Medir" }).first().tap();
  await p.waitForTimeout(400);
  ok("fechar o Medir sem faces paralelas: texto normal", !/Distância/.test(await status()), await status());
  // 2) pré-seleção com Shift (mouse/teclado)
  await tocar(BASE, "mouse");
  await tocar(RESS, "mouse", true);
  ok("dois topos (Shift): Distância 5 mm", (await status()).includes("Distância 5 mm"), await status());
  if (PASTA) await p.screenshot({ path: `${PASTA}/2-preselecao-distancia.png` });
  await tocar([20, 0, 4], "mouse", true);
  ok("três faces: texto normal", /3 entidades/.test(await status()), await status());
  ok("sem erro de JS", !erros.length, erros.join(" | "));
  await b.close();
  console.log(falhas ? `${falhas} falha(s)` : "roteiro: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
