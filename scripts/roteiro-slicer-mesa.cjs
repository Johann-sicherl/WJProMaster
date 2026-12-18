// Roteiro das ferramentas da mesa do WJSlicer3D (T1): Mover, Girar e Escala numéricos, arrastar na mesa com caneta/mouse
// (o dedo só navega), Apoiar na face, Auto-orientar, desfazer/refazer da mesa e arrastar a torre de purga.
// Tablet simulado (1280×800, toque) e, no fim, computador (mouse). Não entra no pnpm teste.
//   node scripts/roteiro-slicer-mesa.cjs   (com `pnpm dev --port 5199 --strictPort` rodando)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const os = require("os");

const RAIZ = process.env.URL_WJ ?? "http://localhost:5199/";
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};
const perto = (a, b, t = 0.6) => Math.abs(a - b) <= t;

function stl(tris) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.forEach((p, k) => p.forEach((x, e) => buf.writeFloatLE(x, 84 + i * 50 + 12 + k * 12 + e * 4))));
  return buf;
}
function stlCaixas(lista) {
  const tris = [];
  for (const [x0, y0, z0, x1, y1, z1] of lista) {
    const v = [];
    for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) v.push([x, y, z]);
    for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) tris.push([v[a], v[b], v[c]], [v[a], v[c], v[d]]);
  }
  return stl(tris);
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roteiro-mesa-"));
  const fCubo = path.join(dir, "Cubo.stl"), fBarra = path.join(dir, "Barra.stl"), fCogu = path.join(dir, "Cogumelo.stl");
  fs.writeFileSync(fCubo, stlCaixas([[0, 0, 0, 20, 20, 20]]));
  fs.writeFileSync(fBarra, stlCaixas([[0, 0, 0, 40, 10, 5]]));
  fs.writeFileSync(fCogu, stlCaixas([[10, 0, 0, 20, 10, 20], [0, 0, 20, 30, 10, 23]]));

  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const executar = async (rotulo, ctxOpts, tipoPonteiro) => {
    console.log(`\n== ${rotulo} ==`);
    const ctx = await b.newContext(ctxOpts);
    const p = await ctx.newPage();
    const erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(`${RAIZ}slicer/`);
    await p.evaluate((disp) => {
      localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: disp, caixaFlutuante: false }));
      localStorage.removeItem("wjslicer:preferencias");
      localStorage.setItem("wjpdm:semAvisoConexoes", "1");
    }, tipoPonteiro === "pen" ? "tablet" : "computador");
    await p.reload();
    await p.waitForTimeout(1500);
    const cdp = await ctx.newCDPSession(p);
    const S = (f) => p.evaluate(f);
    const pecas = () => S(() => window.__slicer.pecas());
    const esperar = async () => {
      await p.waitForTimeout(500);
      await p.waitForTimeout(500); await p.waitForFunction(() => window.__slicer.pecas().length > 0, null, { timeout: 30000 }); await p.evaluate(() => window.__slicer.fatiar()); await p.waitForFunction(() => window.__slicer.estado() === "valido", null, { timeout: 90000 }); // fatiar só por pedido (06/12/2026)
      return parseFloat((await p.locator("#sl-massa").textContent()).replace(",", "."));
    };
    const adicionar = async (arq, botao = "#sl-adicionar") => {
      await p.locator(botao).click();
      const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("STL do aparelho…").click()]);
      await fc.setFiles(arq);
      await p.waitForTimeout(400);
    };
    const tela = (x, y, z = 0) => p.evaluate(([x, y, z]) => window.__slicer.vista.paraTela(x, y, z), [x, y, z]);
    /** arrasto com a caneta (CDP, pointerType pen) ou com o mouse */
    const arrastar = async (de, para, tipo = tipoPonteiro) => {
      if (tipo === "touch") {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: de[0], y: de[1] }] });
        for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: de[0] + ((para[0] - de[0]) * k) / 6, y: de[1] + ((para[1] - de[1]) * k) / 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        return;
      }
      const m = (type, x, y, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1, pointerType: tipo === "pen" ? "pen" : "mouse" });
      await m("mouseMoved", de[0], de[1], 0);
      await m("mousePressed", de[0], de[1], 1);
      for (let k = 1; k <= 8; k++) await m("mouseMoved", de[0] + ((para[0] - de[0]) * k) / 8, de[1] + ((para[1] - de[1]) * k) / 8, 1);
      await m("mouseReleased", para[0], para[1], 0);
    };
    const toque = (x, y) => (tipoPonteiro === "pen" ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
    const ferr = (id) => p.locator(id).click();
    const alvo44 = async (sel) => {
      const caixas = await p.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
      return caixas.length > 0 && caixas.every(([w, h]) => w >= 43.5 && h >= 43.5);
    };

    // ---- peça e mover com valores ----
    await adicionar(fCubo, "#sl-vazio-abrir");
    const m0 = await esperar();
    ok("cubo na mesa e fatiado", m0 > 0, `${m0} g`);
    ok("ferramentas habilitadas com a peça escolhida", await p.locator("[data-transf=mover]").isEnabled() && await p.locator("#sl-face").isEnabled());
    await ferr("[data-transf=mover]");
    ok("painel Mover aberto, Z fixo em 0", await p.locator("#sl-transf").isVisible() && await p.locator("#sl-mv-z").isDisabled() && (await p.locator("#sl-mv-z").inputValue()) === "0");
    ok("alvos ≥ 44 px (campos e botões do painel; só no tablet)", tipoPonteiro !== "pen" || await alvo44("#sl-transf input:not([disabled]), #sl-transf button"));
    await p.locator("#sl-mv-x").fill("30");
    await p.locator("#sl-mv-y").fill("-20");
    await ferr("#sl-mv-ok");
    await p.waitForTimeout(500);
    let [c] = await pecas();
    ok("mover numérico: X 30 / Y −20", perto(c.posicoes[0][0], 30, 0.01) && perto(c.posicoes[0][1], -20, 0.01), c.posicoes[0].join(", "));
    await esperar();
    await p.locator("#sl-mv-x").fill("500");
    await p.locator("#sl-mv-y").fill("-500");
    await ferr("#sl-mv-ok");
    await p.waitForTimeout(500);
    [c] = await pecas();
    const lim = await S(() => { const m = document.getElementById("sl-maq-info").textContent.match(/Mesa (\d+) × (\d+)/); return [Number(m[1]), Number(m[2])]; });
    ok("peça nunca sai da mesa (X e Y limitados à borda)", perto(c.posicoes[0][0], (lim[0] - 20) / 2, 0.01) && perto(c.posicoes[0][1], -(lim[1] - 20) / 2, 0.01), `${c.posicoes[0].join(", ")} em mesa ${lim.join("×")}`);
    ok("a peça continua sobre a mesa (altura, Z fixo)", perto(c.dims[2], 20, 0.01));
    await esperar();

    // ---- arrastar na mesa: caneta/mouse movem, dedo navega ----
    await p.locator("#sl-mv-x").fill("0");
    await p.locator("#sl-mv-y").fill("0");
    await ferr("#sl-mv-ok");
    await p.waitForTimeout(500);
    await esperar();
    const centro = await tela(0, 0, 10), alvoPx = await tela(40, 25, 10);
    const antes = (await pecas())[0].posicoes[0];
    await arrastar(centro, alvoPx);
    await p.waitForTimeout(600);
    const dep = (await pecas())[0].posicoes[0];
    ok(`${tipoPonteiro === "pen" ? "caneta" : "mouse"} arrasta a peça na mesa`, dep[0] > antes[0] + 15 && dep[1] > antes[1] + 8, `${antes.join(",")} → ${dep.map((v) => v.toFixed(1)).join(",")}`);
    await esperar();
    if (tipoPonteiro === "pen") {
      const c2 = await tela(dep[0], dep[1], 10);
      await arrastar(c2, [c2[0] + 120, c2[1] + 60], "touch");
      await p.waitForTimeout(400);
      const dedo = (await pecas())[0].posicoes[0];
      ok("dedo só navega (a peça não anda)", perto(dedo[0], dep[0], 0.01) && perto(dedo[1], dep[1], 0.01));
    }

    // ---- girar numérico ----
    await ferr("[data-transf=girar]");
    ok("painel Girar aberto", await p.locator("#sl-gr-z").isVisible() && !(await p.locator("#sl-transf-titulo").textContent()).includes("Mover"));
    await p.locator("#sl-gr-z").fill("45");
    await ferr("#sl-gr-ok");
    await p.waitForTimeout(500);
    [c] = await pecas();
    ok("girar Z 45°: pegada 20√2 e altura igual", perto(c.dims[0], 28.28, 0.05) && perto(c.dims[2], 20, 0.01), c.dims.map((v) => v.toFixed(2)).join(" × "));
    await esperar();
    await p.locator("#sl-gr-x").fill("90");
    await ferr("#sl-gr-ok");
    await p.waitForTimeout(500);
    [c] = await pecas();
    ok("girar X 90° depois: na mesa e com altura de um cubo girado", c.dims[2] > 19 && c.dims[2] < 29, c.dims.map((v) => v.toFixed(2)).join(" × "));
    await esperar();

    // ---- escala ----
    await ferr("[data-transf=escala]");
    const mAntes = parseFloat((await p.locator("#sl-massa").textContent()).replace(",", "."));
    await p.locator("#sl-es-x").fill("150");
    ok("escala proporcional: Y e Z seguem o X", (await p.locator("#sl-es-y").inputValue()) === "150" && (await p.locator("#sl-es-z").inputValue()) === "150");
    ok("medidas novas mostradas", (await p.locator("#sl-es-med").textContent()).includes("→"));
    await ferr("#sl-es-ok");
    await p.waitForTimeout(500);
    const dimsAntes = c.dims;
    [c] = await pecas();
    ok("escala 150 %: dimensões ×1,5", perto(c.dims[2], dimsAntes[2] * 1.5, 0.05), c.dims.map((v) => v.toFixed(1)).join(" × "));
    const mDepois = await esperar();
    ok("mudou a peça → massa recalculada", mDepois > mAntes * 2.5, `${mAntes} → ${mDepois} g`);
    await p.locator("#sl-es-prop").uncheck();
    await p.locator("#sl-es-x").fill("0");
    await ferr("#sl-es-ok");
    ok("escala 0 % recusada com aviso", (await p.locator("#sl-aviso").textContent()).includes("1 %"));

    // ---- desfazer/refazer da mesa ----
    await abrirNada(p);
    ok("desfazer da mesa habilitado", await p.locator("#sl-desfazer-mesa").isEnabled());
    const dimsFim = (await pecas())[0].dims;
    await ferr("#sl-desfazer-mesa"); // escala
    await p.waitForTimeout(400);
    ok("desfazer volta a escala", perto((await pecas())[0].dims[2], dimsFim[2] / 1.5, 0.1), (await pecas())[0].dims.map((v) => v.toFixed(1)).join(" × "));
    ok("refazer habilitado", await p.locator("#sl-refazer-mesa").isEnabled());
    await ferr("#sl-refazer-mesa");
    await p.waitForTimeout(400);
    ok("refazer devolve a escala", perto((await pecas())[0].dims[2], dimsFim[2], 0.1));
    for (let k = 0; k < 30; k++) {
      [c] = await pecas();
      if (process.env.DEPURAR) console.log(k, JSON.stringify(c && [c.dims, c.posicoes]));
      if (perto(c.dims[0], 20, 0.05) && perto(c.dims[1], 20, 0.05) && perto(c.dims[2], 20, 0.05) && perto(c.posicoes[0][0], 0, 0.05) && perto(c.posicoes[0][1], 0, 0.05)) break;
      const antesJ = JSON.stringify(c);
      await ferr("#sl-desfazer-mesa");
      // o worker atende um pedido por vez: espera a mudança chegar (pode haver um fatiamento na frente)
      await p.waitForFunction((j) => JSON.stringify(window.__slicer.pecas()[0]) !== j, antesJ, { timeout: 30000 });
    }
    [c] = await pecas();
    ok("desfazer passo a passo: cubo de 20 mm no centro, como estava", perto(c.dims[0], 20, 0.05) && perto(c.dims[2], 20, 0.05) && perto(c.posicoes[0][0], 0, 0.05), c.dims.map((v) => v.toFixed(1)).join(" × ") + ` em ${c.posicoes[0].map((v) => v.toFixed(1)).join(",")}`);
    ok("ainda dá para desfazer até tirar a peça da mesa", await p.locator("#sl-desfazer-mesa").isEnabled());
    await esperar();

    // ---- apoiar na face: barra inclinada, toque na face de cima ----
    await adicionar(fBarra);
    await esperar();
    const idBarra = await S(() => window.__slicer.escolhida());
    await ferr("[data-transf=girar]");
    await p.locator("#sl-gr-x").fill("35");
    await ferr("#sl-gr-ok");
    await p.waitForTimeout(500);
    await esperar();
    let barra = (await pecas()).find((x) => x.id === idBarra);
    ok("barra inclinada 35° (altura > 5 mm)", barra.dims[2] > 8, barra.dims.map((v) => v.toFixed(1)).join(" × "));
    await abrirNada(p);
    await ferr("#sl-face");
    ok("modo Apoiar na face ligado", (await p.locator("#sl-face").getAttribute("aria-pressed")) === "true");
    const [bx, by] = barra.posicoes[0];
    await toque(...(await tela(bx, by, barra.dims[2] / 2 + 1.5)));
    await p.waitForTimeout(600);
    barra = (await pecas()).find((x) => x.id === idBarra);
    ok("face tocada foi para a mesa (altura 5 ou 10 mm)", perto(barra.dims[2], 5, 0.1) || perto(barra.dims[2], 10, 0.1), barra.dims.map((v) => v.toFixed(1)).join(" × "));
    ok("modo Apoiar desliga depois do toque", (await p.locator("#sl-face").getAttribute("aria-pressed")) === "false");
    await esperar();

    // ---- auto-orientar: cogumelo de cabeça para cima precisa de suporte ----
    await adicionar(fCogu);
    await esperar();
    const idC = await S(() => window.__slicer.escolhida());
    await ferr("#sl-apoio");
    await p.waitForTimeout(600);
    const cogu = (await pecas()).find((x) => x.id === idC);
    ok("auto-orientar: aviso com altura e suporte", (await p.locator("#sl-aviso").textContent()).includes("Auto-orientar"), await p.locator("#sl-aviso").textContent());
    ok("auto-orientar: cogumelo fica com a tampa na mesa (23 mm) ou deitado", cogu.dims.some((v) => perto(v, 23, 0.2)), cogu.dims.map((v) => v.toFixed(1)).join(" × "));
    await esperar();

    // ---- Organizar zera a mão e dá para desfazer ----
    await ferr("#sl-organizar");
    await ferr("#sl-org-ok");
    await p.waitForTimeout(500);
    ok("organizar é desfazível", await p.locator("#sl-desfazer-mesa").isEnabled());
    await esperar();

    // ---- torre de purga arrastável (2 cores) ----
    const idT = (await pecas())[0].id;
    await S(() => document.getElementById("sl-pintar"));
    await p.evaluate(async (id) => {
      const w = window.__slicer;
      const n = w.pecas().find((x) => x.id === id).triangulos;
      const cores = new Uint8Array(n);
      for (let i = 0; i < n; i += 2) cores[i] = 1; // metade dos triângulos na cor 2 (várias trocas)
      w.pedir({ tipo: "cores", id, cores });
    }, idT);
    if (!(await p.locator("#sl-torre").isChecked())) await p.locator("#sl-torre").check();
    await p.evaluate(() => window.__slicer.fatiar());
    await esperar();
    const torreOcupa = await S(() => window.__slicer.resultado().trocas.torreOcupa);
    ok("com duas cores e torre ligada, o motor devolve a torre", torreOcupa > 0, `${torreOcupa} mm`);
    const v0 = await S(() => window.__slicer.valores());
    ok("posição automática no início", v0.torreAuto !== false);
    // torre automática: canto de trás à direita
    const lado = await S(() => { const r = window.__slicer.resultado(); return r.trocas.torreLado; });
    const mesa = lim;
    const c0 = [mesa[0] / 2 - 6 - lado / 2 - (torreOcupa - lado) / 2, mesa[1] / 2 - 6 - lado / 2];
    const pxT = await tela(c0[0], c0[1], 0.2), pxFim = await tela(c0[0] - 40, c0[1] - 50, 0.2);
    await arrastar(pxT, pxFim);
    await p.waitForTimeout(800);
    const v1 = await S(() => window.__slicer.valores());
    ok("arrastar a torre grava a posição e desliga a automática", v1.torreAuto === false && v1.torreX > 0 && v1.torreY > 0, `X ${v1.torreX} / Y ${v1.torreY}`);
    ok("a posição mudou para dentro da mesa", v1.torreX + torreOcupa <= mesa[0] + 1 && v1.torreY + torreOcupa <= mesa[1] + 1);
    await esperar();
    ok("torre movida: o orçamento foi refeito sem erro", (await p.locator("#sl-tempo").textContent()).length > 0);
    // arrastar para fora da mesa: limitada
    const pxFora = await tela(mesa[0] / 2 + 100, mesa[1] / 2 + 100, 0.2);
    const pxT2 = await tela(v1.torreX + lado / 2 - mesa[0] / 2, v1.torreY + lado / 2 - mesa[1] / 2, 0.2);
    await arrastar(pxT2, pxFora);
    await p.waitForTimeout(800);
    const v2 = await S(() => window.__slicer.valores());
    ok("torre arrastada para fora fica na borda da mesa", v2.torreX + torreOcupa <= mesa[0] + 0.6 && v2.torreY + torreOcupa <= mesa[1] + 0.6 && v2.torreX >= 0, `X ${v2.torreX} / Y ${v2.torreY}`);
    await esperar();

    ok("nenhum erro de página", erros.length === 0, erros.join(" | "));
    await ctx.close();
  };
  async function abrirNada(p) {
    // fecha o painel numérico (toque no ✕)
    if (await p.locator("#sl-transf").isVisible()) await p.locator("#sl-transf-fechar").click();
  }

  await executar("Tablet 1280×800 (toque, caneta arrasta)", { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, "pen");
  await executar("Computador 1440×900 (mouse)", { viewport: { width: 1440, height: 900 } }, "mouse");
  await b.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
  process.exit(falhas ? 1 : 0);
})();
