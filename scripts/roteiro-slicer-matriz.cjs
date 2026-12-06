// Roteiro da matriz de purga (X2) do WJSlicer3D no tablet simulado (1280×800, toque, perfil tablet): grade 4 × 4 no
// cartão "Custo das trocas de cor" (valor único em todos os pares), tabela "Trocas por par de cores" no resultado,
// casa editada muda a massa, o valor único não mexe na matriz editada, "Preencher com o valor único", multiplicador,
// alvos ≥ 44 px, projeto salvo no cofre e reaberto com a matriz. Não entra no pnpm teste (precisa do navegador).
//   node scripts/roteiro-slicer-matriz.cjs   (com `pnpm dev --port 5199 --strictPort` rodando)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const os = require("os");

const RAIZ = process.env.URL_WJ ?? "http://localhost:5199/";
const SAIDA = process.env.SAIDA ?? ".";
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

/** STL binário de um cubo de lado L com n × n quadrados por face. */
function stlCubo(L, n) {
  const tris = [];
  const face = (f, inv) => {
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        const p = (i, j) => f(i, j).map((v) => (v * L) / n);
        const p0 = p(a, b), p1 = p(a + 1, b), p2 = p(a + 1, b + 1), p3 = p(a, b + 1);
        tris.push(inv ? [p0, p2, p1] : [p0, p1, p2], inv ? [p0, p3, p2] : [p0, p2, p3]);
      }
  };
  face((a, b) => [a, b, 0], true);
  face((a, b) => [a, b, n], false);
  face((a, b) => [a, 0, b], false);
  face((a, b) => [a, n, b], true);
  face((a, b) => [0, a, b], true);
  face((a, b) => [n, a, b], false);
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.forEach((q, k) => q.forEach((x, e) => buf.writeFloatLE(x, 84 + i * 50 + 12 + k * 12 + e * 4))));
  return buf;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roteiro-matriz-"));
  const fCubo = path.join(dir, "Cubo.stl");
  fs.writeFileSync(fCubo, stlCubo(20, 8));

  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(`${RAIZ}slicer/`);
  await p.evaluate(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.removeItem("wjslicer:preferencias");
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.reload();
  await p.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(p);

  const esperarResultado = async () => {
    await p.waitForTimeout(900);
    await p.waitForTimeout(500); await p.waitForFunction(() => window.__slicer.pecas().length > 0, null, { timeout: 30000 }); await p.evaluate(() => window.__slicer.fatiar()); await p.waitForFunction(() => window.__slicer.estado() === "valido", null, { timeout: 90000 }); // fatiar só por pedido (06/12/2026)
    return { tempo: await p.locator("#sl-tempo").textContent(), massa: parseFloat((await p.locator("#sl-massa").textContent()).replace(",", ".")) };
  };
  const porCorOculto = () => p.evaluate(() => document.getElementById("sl-por-cor").hidden);
  const centro = async () => {
    const r = await p.locator("#sl-vista").boundingBox();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, r };
  };
  /** traço de caneta (ou toque) pelos pontos */
  const traco = async (pts, tipo = "pen") => {
    if (tipo === "touch") {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
      for (const [x, y] of pts.slice(1)) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      return;
    }
    const m = (type, x, y, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1, pointerType: "pen" });
    await m("mouseMoved", pts[0][0], pts[0][1], 0);
    await m("mousePressed", pts[0][0], pts[0][1], 1);
    for (const [x, y] of pts.slice(1)) await m("mouseMoved", x, y, 1);
    await m("mouseReleased", pts[pts.length - 1][0], pts[pts.length - 1][1], 0);
  };

  const casas = () => p.locator("#sl-matriz input").evaluateAll((l) => l.map((e) => Number(e.value)));
  const mudarCampo = async (sel, valor) => {
    await p.locator(sel).tap();
    await p.locator(sel).fill(String(valor));
    await p.locator(sel).dispatchEvent("change");
  };

  // peça: cubo de 20 mm, pintado com a caneta (2 cores)
  await p.locator("#sl-vazio-abrir").tap();
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("STL do aparelho…").tap()]);
  await fc.setFiles(fCubo);
  const r0 = await esperarResultado();
  ok("cubo fatiado", r0.massa > 0, `${r0.tempo}, ${r0.massa} g`);
  await p.locator("#sl-pintar").tap();
  const c = await centro();
  await p.locator("#sl-paleta [data-cor='1']").tap();
  await p.locator("#sl-pincel").fill("30");
  await p.locator("#sl-pincel").dispatchEvent("input");
  await traco([[c.x - 20, c.y - 20], [c.x, c.y], [c.x + 20, c.y + 20], [c.x + 30, c.y - 10]]);
  const r1 = await esperarResultado();
  const pares = await p.locator("#sl-por-cor .sl-pares tbody tr").evaluateAll((l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
  ok("resultado: tabela \"Trocas por par de cores\"", pares.length >= 1 && /→/.test(pares[0]), pares.join(" | "));
  const par = pares[0].match(/(\d)\s*→\s*(\d)/);
  const de = Number(par[1]) - 1, para = Number(par[2]) - 1;
  await p.locator("#sl-pintar").tap(); // fecha a pintura

  // cartão: matriz com o valor único
  await p.locator("#sl-det-troca summary").scrollIntoViewIfNeeded();
  await p.locator("#sl-det-troca summary").tap();
  let v = await casas();
  ok("matriz 4 × 4: 12 casas (diagonal sem campo), todas 280 mm³ (P1S)", v.length === 12 && v.every((x) => x === 280), v.join(","));
  ok("cabeçalho com as cores dos filamentos", (await p.locator("#sl-matriz .sl-mz-cor").count()) === 8);
  ok("aviso: todos os pares usam o valor único", /Todos os pares usam a purga por troca \(280/.test(await p.locator("#sl-matriz-info").textContent()));
  const pequenos = await p.evaluate(() =>
    [...document.querySelectorAll("#sl-matriz input, #sl-mult, #sl-matriz-unico, #sl-troca-padrao, #sl-purga")].filter((e) => e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5).map((e) => e.id || e.getAttribute("aria-label")));
  ok("alvos de toque ≥ 44 px", pequenos.length === 0, pequenos.join(", "));
  const larg = await p.evaluate(() => { const l = document.querySelector(".sl-lateral"); return [l.scrollWidth, l.clientWidth]; });
  ok("barra lateral sem rolagem para o lado", larg[0] <= larg[1] + 1, larg.join(" × "));
  await p.locator("#sl-det-troca").screenshot({ path: path.join(SAIDA, "matriz-purga-tablet.png") });

  // casa do par usado: 1 500 mm³
  const sel = `#sl-matriz input[data-de='${de}'][data-para='${para}']`;
  await mudarCampo(sel, 1500);
  const r2 = await esperarResultado();
  ok(`casa ${de + 1} → ${para + 1} = 1 500 mm³ aumenta a massa`, r2.massa > r1.massa + 0.5, `${r1.massa} → ${r2.massa} g`);
  ok("casa editada marcada e aviso de matriz editada", (await p.locator(sel).getAttribute("class"))?.includes("sl-mz-editada") && /Matriz editada/.test(await p.locator("#sl-matriz-info").textContent()));

  // o valor único não mexe na matriz editada
  await mudarCampo("#sl-purga", 400);
  await esperarResultado();
  v = await casas();
  ok("valor único 400: a matriz editada fica como está", Number(await p.locator(sel).inputValue()) === 1500 && v.filter((x) => x === 280).length === 11, v.join(","));

  // Preencher com o valor único
  await p.locator("#sl-matriz-unico").tap();
  const r3 = await esperarResultado();
  v = await casas();
  ok("Preencher com o valor único: todas as casas 400 mm³", v.every((x) => x === 400), v.join(","));
  ok("massa volta a seguir o valor único", r3.massa < r2.massa, `${r3.massa} g`);

  // multiplicador
  await mudarCampo("#sl-mult", 2);
  const r4 = await esperarResultado();
  ok("multiplicador 2 aumenta a massa", r4.massa > r3.massa + 0.3, `${r3.massa} → ${r4.massa} g`);
  await mudarCampo("#sl-mult", 1);
  await esperarResultado();

  // projeto salvo com a casa editada e reaberto depois do "Padrão de fábrica"
  await mudarCampo(sel, 900);
  const rS = await esperarResultado();
  await p.locator("#sl-salvar").tap();
  await p.waitForSelector('.wjc-fundo [data-a="ok"]', { timeout: 15000 });
  await p.locator('.wjc-fundo [data-a="ok"]').tap();
  await p.waitForFunction(() => /Salvo/.test(document.getElementById("sl-aviso").textContent), null, { timeout: 30000 });
  ok("projeto salvo no cofre (.wjslc)", /\.wjslc/.test(await p.locator("#sl-aviso").textContent()));
  await p.locator("#sl-troca-padrao").tap();
  await esperarResultado();
  ok("Padrão de fábrica: matriz volta a 280 em todos os pares", (await casas()).every((x) => x === 280));
  await p.locator("#sl-lista li[data-id] [data-acao=remover]").last().tap();
  await p.waitForTimeout(500);
  await p.locator("#sl-aba-bancada").tap();
  await p.locator("#sl-abrir-projeto").tap();
  await p.waitForSelector(".wje-lista li[data-k^='a:']", { timeout: 15000 });
  await p.locator(".wje-lista li[data-k^='a:']").first().dblclick();
  await p.waitForLoadState("load");
  await p.waitForTimeout(2500);
  await p.waitForTimeout(500); await p.waitForFunction(() => window.__slicer.pecas().length > 0, null, { timeout: 30000 }); await p.evaluate(() => window.__slicer.fatiar()); await p.waitForFunction(() => window.__slicer.estado() === "valido", null, { timeout: 90000 }); // fatiar só por pedido (06/12/2026)
  const rA = parseFloat((await p.locator("#sl-massa").textContent()).replace(",", "."));
  await p.locator("#sl-aba-preparar").tap();
  if (!(await p.locator("#sl-det-troca").evaluate((d) => d.open))) await p.locator("#sl-det-troca summary").tap();
  ok("projeto reaberto: a matriz volta (casa 900) e a massa é a mesma", Number(await p.locator(sel).inputValue()) === 900 && Math.abs(rA - rS.massa) < 0.02, `${rA} g contra ${rS.massa} g`);

  ok("sem erros na página", erros.length === 0, erros.join(" | "));
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro da matriz de purga do WJSlicer3D: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
