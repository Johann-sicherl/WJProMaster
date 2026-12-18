// Roteiro da fila 1 das ferramentas da mesa do WJSlicer3D (06/12/2026): caixa do objeto, Apoiar na face com faces candidatas,
// menu Organizar (espaçamento, auto-girar, alinhar ao Y, Repor), Mover (setas + alinhar na mesa), Girar (anéis + relativo/absoluto)
// e Escala (alças + % e mm + uniforme). Tablet 1280×800 (caneta arrasta, dedo navega) e computador (mouse). Fatiar só por pedido.
// Não entra no pnpm teste:  node scripts/roteiro-slicer-transformar.cjs   (com `pnpm dev --port 5199 --strictPort` rodando)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const os = require("os");

const RAIZ = process.env.URL_WJ ?? "http://localhost:5199/";
const CAPTURAS = path.join(__dirname, "..", "docs", "global", "capturas", "slicer-transformar");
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roteiro-transformar-"));
  const fCubo = path.join(dir, "Cubo.stl"), fBarra = path.join(dir, "Barra.stl");
  fs.writeFileSync(fCubo, stlCaixas([[0, 0, 0, 20, 20, 20]]));
  fs.writeFileSync(fBarra, stlCaixas([[0, 0, 0, 40, 10, 5]]));
  fs.mkdirSync(CAPTURAS, { recursive: true });

  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const executar = async (rotulo, prefixo, ctxOpts, tipo) => {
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
    }, tipo === "pen" ? "tablet" : "computador");
    await p.reload();
    await p.waitForTimeout(1500);
    const cdp = await ctx.newCDPSession(p);
    const S = (f, a) => p.evaluate(f, a);
    const pecas = () => S(() => window.__slicer.pecas());
    const pausa = (ms = 600) => p.waitForTimeout(ms);
    const fatiar = async () => {
      await pausa(500);
      await p.evaluate(() => window.__slicer.fatiar());
      await p.waitForFunction(() => window.__slicer.estado() === "valido", null, { timeout: 90000 });
    };
    const estado = () => S(() => window.__slicer.estado());
    const adicionar = async (arq, botao = "#sl-adicionar") => {
      await p.locator(botao).click();
      const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("STL do aparelho…").click()]);
      await fc.setFiles(arq);
      await pausa(500);
    };
    const tela = (x, y, z = 0) => p.evaluate(([x, y, z]) => window.__slicer.vista.paraTela(x, y, z), [x, y, z]);
    const arrastar = async (de, para, como = tipo) => {
      if (como === "touch") {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: de[0], y: de[1] }] });
        for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: de[0] + ((para[0] - de[0]) * k) / 6, y: de[1] + ((para[1] - de[1]) * k) / 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        return;
      }
      const m = (type, x, y, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1, pointerType: como === "pen" ? "pen" : "mouse" });
      await m("mouseMoved", de[0], de[1], 0);
      await m("mousePressed", de[0], de[1], 1);
      for (let k = 1; k <= 10; k++) await m("mouseMoved", de[0] + ((para[0] - de[0]) * k) / 10, de[1] + ((para[1] - de[1]) * k) / 10, 1);
      await m("mouseReleased", para[0], para[1], 0);
    };
    const toque = (x, y) => (tipo === "pen" ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
    const clicar = (sel) => p.locator(sel).click();
    const alvo44 = async (sel) => {
      const caixas = await p.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
      return caixas.length > 0 && caixas.every(([w, h]) => w >= 43.5 && h >= 43.5);
    };
    const foto = async (nome) => {
      if (!prefixo) return;
      // aproxima a vista só para a captura (a peça é pequena na mesa de 256 mm); a vista volta ao normal depois
      await p.evaluate(() => { const v = window.__slicer.vista; v.camera.zoom = 3; v.camera.updateProjectionMatrix(); v.desenhar(); });
      await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(CAPTURAS, `${prefixo}-${nome}.png`) });
      await p.evaluate(() => { const v = window.__slicer.vista; v.camera.zoom = 1; v.camera.updateProjectionMatrix(); v.desenhar(); });
      await p.waitForTimeout(200);
    };
    const alcas = (t) => S((t) => window.__slicer.vista.alcas.filter((a) => a.tipo === t).map((a) => ({ eixo: a.eixo, ponto: a.ponto && [a.ponto.x, a.ponto.y, a.ponto.z], linha: a.linha && a.linha.map((v) => [v.x, v.y, v.z]) })), t);
    const fechar = async () => {
      for (const id of ["#sl-transf-fechar", "#sl-org-fechar"]) if (await p.locator(id).isVisible()) await p.locator(id).click();
    };
    const mesa = await (async () => { await pausa(100); return null; })();
    void mesa;

    // ---- caixa do objeto ----
    await adicionar(fCubo, "#sl-vazio-abrir");
    await fatiar();
    const lim = await S(() => { const m = document.getElementById("sl-maq-info").textContent.match(/Mesa (\d+) × (\d+)/); return [Number(m[1]), Number(m[2])]; });
    ok("cubo fatiado (resultado válido)", (await estado()) === "valido");
    const caixaN = await S(() => window.__slicer.vista.gizmo.children.filter((c) => c.isLineSegments).length);
    ok("caixa do objeto escolhido: cantos marcados na mesa", caixaN === 1, `${caixaN} caixa(s)`);
    const traços = await S(() => window.__slicer.vista.gizmo.children.find((c) => c.isLineSegments).geometry.getAttribute("position").count / 2);
    ok("24 traços nos 8 cantos", traços === 24, String(traços));
    await foto("01-caixa");
    // transformar não fatia sozinho: só marca desatualizado
    await clicar("[data-girar=z]");
    await pausa(800);
    ok("transformar só marca desatualizado (não fatia sozinho, #188)", (await estado()) === "desatualizado");
    await fatiar();

    // ---- Apoiar na face: faces candidatas ----
    await clicar("[data-transf=girar]");
    await p.locator("#sl-gr-x").fill("35");
    await clicar("#sl-gr-ok");
    await pausa(700);
    await fechar();
    await clicar("#sl-face");
    await pausa(400);
    const nFaces = await S(() => window.__slicer.faces().length);
    const nOverlay = await S(() => window.__slicer.vista.facesGrupo.children.length);
    ok("cubo inclinado 35°: 6 faces candidatas (nenhuma está na mesa, ele apoia numa aresta)", nFaces === 6, String(nFaces));
    ok("faces candidatas destacadas na peça (uma sobreposição por face)", nOverlay === 6, String(nOverlay));
    ok("aviso diz quantas faces", (await p.locator("#sl-aviso").textContent()).includes("6 faces"), await p.locator("#sl-aviso").textContent());
    await foto("02-faces");
    const alvoFace = await S(() => {
      const w = window.__slicer, id = w.escolhida(), m = w.malha(id), pc = w.pecas().find((x) => x.id === id);
      const cand = w.faces().slice().sort((a, b) => b.normal[2] - a.normal[2])[0];
      const t = cand.tri, c = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) c[e] += m.pos[m.tri[t * 3 + k] * 3 + e] / 3;
      return w.vista.paraTela(c[0] + pc.posicoes[0][0], c[1] + pc.posicoes[0][1], c[2]);
    });
    await toque(...alvoFace);
    await pausa(700);
    let [c] = await pecas();
    ok("tocar numa face candidata: apoiada, cubo volta a 20 × 20 × 20", perto(c.dims[0], 20, 0.05) && perto(c.dims[1], 20, 0.05) && perto(c.dims[2], 20, 0.05), c.dims.map((v) => v.toFixed(2)).join(" × "));
    ok("modo Apoiar desliga e as faces somem", (await p.locator("#sl-face").getAttribute("aria-pressed")) === "false" && (await S(() => window.__slicer.vista.facesGrupo.children.length)) === 0);

    // ---- Organizar ----
    await adicionar(fBarra);
    await pausa(300);
    await S(() => { const w = window.__slicer; for (const x of w.pecas()) w.pedir({ tipo: "copias", id: x.id, n: x.id === w.escolhida() ? 2 : 3 }); });
    await pausa(900);
    await clicar("#sl-organizar");
    ok("menu Organizar aberto", await p.locator("#sl-org").isVisible() && (await p.locator("#sl-organizar").getAttribute("aria-pressed")) === "true");
    ok("campos do menu: espaçamento (0 = automático), auto-girar, alinhar ao Y, Organizar e Repor", (await p.locator("#sl-org-auto").textContent()).includes("Automático") && await p.locator("#sl-org-girar").isVisible() && await p.locator("#sl-org-y").isVisible() && await p.locator("#sl-org-ok").isVisible() && await p.locator("#sl-org-repor").isVisible());
    ok("alvos ≥ 44 px no menu (tablet)", tipo !== "pen" || (await alvo44("#sl-org input:not([type=checkbox]), #sl-org button")));
    await foto("03-organizar");
    const antesOrg = await pecas();
    await p.locator("#sl-org-esp").fill("15");
    await clicar("#sl-org-ok");
    await pausa(700);
    const depOrg = await pecas();
    const caixasP = (ps) => ps.flatMap((q) => q.posicoes.map(([x, y]) => ({ x, y, w: q.dims[0], d: q.dims[1] })));
    const folgaMin = (cs) => { let m = Infinity; for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) m = Math.min(m, Math.max(Math.abs(cs[i].x - cs[j].x) - (cs[i].w + cs[j].w) / 2, Math.abs(cs[i].y - cs[j].y) - (cs[i].d + cs[j].d) / 2)); return m; };
    const dentro = (cs) => cs.every((q) => Math.abs(q.x) + q.w / 2 <= lim[0] / 2 + 1e-6 && Math.abs(q.y) + q.d / 2 <= lim[1] / 2 + 1e-6);
    ok("espaçamento 15 mm: nenhuma peça mais perto que isso", folgaMin(caixasP(depOrg)) >= 15 - 1e-6, folgaMin(caixasP(depOrg)).toFixed(2));
    ok("tudo dentro da mesa", dentro(caixasP(depOrg)));
    ok("Organizar não fatia sozinho", (await estado()) === "desatualizado");
    await clicar("#sl-org-repor");
    await pausa(700);
    const depRepor = await pecas();
    ok("Repor: volta às posições de antes do Organizar", JSON.stringify(depRepor.map((q) => q.posicoes)) === JSON.stringify(antesOrg.map((q) => q.posicoes)));
    ok("Repor zera as opções do menu", (await p.locator("#sl-org-esp").inputValue()) === "0" && !(await p.locator("#sl-org-girar").isChecked()) && !(await p.locator("#sl-org-y").isChecked()));
    // auto-girar + alinhar ao Y num caso de uma peça só: cubos em coluna
    await S(() => { const w = window.__slicer; const [a, ...resto] = w.pecas(); for (const x of resto) w.pedir({ tipo: "remover", id: x.id }); w.pedir({ tipo: "copias", id: a.id, n: 5 }); });
    await pausa(900);
    await p.locator("#sl-org-y").check();
    await p.locator("#sl-org-girar").check();
    await clicar("#sl-org-ok");
    await pausa(700);
    const col = (await pecas())[0].posicoes;
    ok("alinhar ao Y: 5 cubos em coluna (mesmo X, Y diferentes)", new Set(col.map((q) => q[0].toFixed(2))).size === 1 && new Set(col.map((q) => q[1].toFixed(2))).size === 5, JSON.stringify(col.map((q) => q.map((v) => +v.toFixed(1)))));
    await p.locator("#sl-org-y").uncheck();
    await clicar("#sl-org-ok");
    await pausa(700);
    const fila = (await pecas())[0].posicoes;
    ok("sem alinhar ao Y: uma fileira (mesmo Y)", new Set(fila.map((q) => q[1].toFixed(2))).size === 1 && new Set(fila.map((q) => q[0].toFixed(2))).size === 5);
    await clicar("#sl-org-repor");
    await pausa(600);
    await S(() => { const w = window.__slicer; w.pedir({ tipo: "copias", id: w.pecas()[0].id, n: 1 }); });
    await pausa(800);
    await fechar();

    // ---- Mover: setas + painel + alinhar na mesa ----
    await clicar("[data-transf=mover]");
    ok("Mover: setas X e Y no corpo da peça", (await alcas("seta")).map((a) => a.eixo).sort().join() === "x,y");
    ok("painel X/Y/Z: Z fixo em 0 (a peça fica na mesa)", await p.locator("#sl-mv-z").isDisabled() && (await p.locator("#sl-mv-z").inputValue()) === "0");
    ok("botões Alinhar na mesa (5)", (await p.locator("[data-alinhar]").count()) === 5);
    ok("alvos ≥ 44 px no painel Mover (tablet)", tipo !== "pen" || (await alvo44("#sl-transf input:not([disabled]):not([type=checkbox]), #sl-transf button, #sl-transf select")));
    await foto("04-mover");
    await p.locator("#sl-mv-x").fill("0");
    await p.locator("#sl-mv-y").fill("0");
    await clicar("#sl-mv-ok");
    await pausa(600);
    const setaX = (await alcas("seta")).find((a) => a.eixo === "x");
    const meio = await tela(...[0, 1, 2].map((k) => (setaX.linha[0][k] + setaX.linha[1][k]) / 2));
    await arrastar(meio, [meio[0] + 50, meio[1] + 22]);
    await pausa(700);
    [c] = await pecas();
    ok("arrastar a seta X move só em X", c.posicoes[0][0] > 4 && perto(c.posicoes[0][1], 0, 0.01), c.posicoes[0].map((v) => v.toFixed(2)).join(", "));
    if (tipo === "pen") {
      const antes = c.posicoes[0].slice();
      const m2 = await tela(...[0, 1, 2].map((k) => (setaX.linha[0][k] + setaX.linha[1][k]) / 2 + (k === 0 ? c.posicoes[0][0] : 0)));
      await arrastar(m2, [m2[0] + 60, m2[1] + 30], "touch");
      await pausa(500);
      ok("dedo só navega (a seta não move a peça)", perto((await pecas())[0].posicoes[0][0], antes[0], 0.01));
    }
    await clicar("[data-alinhar=esquerda]");
    await pausa(500);
    [c] = await pecas();
    ok("alinhar à esquerda: encosta na borda (margem 3 mm), Y igual", perto(c.posicoes[0][0], -lim[0] / 2 + c.dims[0] / 2 + 3, 0.01) && perto(c.posicoes[0][1], 0, 0.01), c.posicoes[0].map((v) => v.toFixed(2)).join(", "));
    await clicar("[data-alinhar=fundo]");
    await pausa(500);
    [c] = await pecas();
    ok("alinhar ao fundo: Y na borda de trás, X igual", perto(c.posicoes[0][1], lim[1] / 2 - c.dims[1] / 2 - 3, 0.01) && perto(c.posicoes[0][0], -lim[0] / 2 + c.dims[0] / 2 + 3, 0.01));
    await clicar("[data-alinhar=centro]");
    await pausa(500);
    [c] = await pecas();
    ok("alinhar ao centro da mesa", perto(c.posicoes[0][0], 0, 0.01) && perto(c.posicoes[0][1], 0, 0.01));
    ok("Mover não fatiou sozinho", (await estado()) === "desatualizado");

    // ---- Girar: anéis + relativo/absoluto ----
    await clicar("[data-transf=girar]");
    const aneis = await alcas("anel");
    ok("Girar: anéis X, Y e Z no corpo", aneis.map((a) => a.eixo).sort().join() === "x,y,z");
    ok("Girar: modo Relativo ligado por padrão, Absoluto à vista", (await p.locator("#sl-gr-rel").getAttribute("aria-pressed")) === "true" && await p.locator("#sl-gr-abs").isVisible());
    ok("alvos ≥ 44 px no painel Girar (tablet)", tipo !== "pen" || (await alvo44("#sl-transf input:not([disabled]):not([type=checkbox]), #sl-transf label.sl-linha, #sl-transf button")));
    await foto("05-girar");
    const aZ = aneis.find((a) => a.eixo === "z").linha;
    const angAntes = (await pecas())[0].angulos;
    const p0 = await tela(...aZ[0]), p1 = await tela(...aZ[24]);
    await arrastar(p0, p1);
    await pausa(800);
    [c] = await pecas();
    const mudouAng = (a, b) => a.map((v, k) => Math.abs(v - b[k]));
    ok("arrastar o anel Z gira a peça (≈ 90°)", mudouAng(c.angulos, angAntes).some((v) => v > 70), `ângulos ${angAntes.join(", ")} → ${c.angulos.join(", ")}`);
    if (tipo === "pen") {
      const antes = JSON.stringify((await pecas())[0].angulos);
      await arrastar(p0, p1, "touch");
      await pausa(500);
      ok("dedo só navega (o anel não gira a peça)", JSON.stringify((await pecas())[0].angulos) === antes);
    }
    const aX = (await alcas("anel")).find((a) => a.eixo === "x").linha;
    await arrastar(await tela(...aX[0]), await tela(...aX[12]));
    await pausa(800);
    const aposX = (await pecas())[0].angulos;
    ok("arrastar o anel X também gira", Math.abs(aposX[0]) > 20 || Math.abs(aposX[1]) > 20, `ângulos ${aposX.join(", ")}`);
    await clicar("#sl-gr-abs");
    ok("modo Absoluto: os campos mostram os ângulos da peça", (await p.locator("#sl-gr-z").inputValue()) !== "0" || (await p.locator("#sl-gr-x").inputValue()) !== "0");
    for (const i of ["x", "y", "z"]) await p.locator(`#sl-gr-${i}`).fill("0");
    await clicar("#sl-gr-ok");
    await pausa(800);
    [c] = await pecas();
    ok("absoluto 0/0/0: a peça volta à orientação do arquivo", c.angulos.every((v) => perto(v, 0, 0.01)) && perto(c.dims[0], 20, 0.05) && perto(c.dims[2], 20, 0.05), `${c.angulos.join(", ")} · ${c.dims.map((v) => v.toFixed(1)).join(" × ")}`);
    await p.locator("#sl-gr-x").fill("30");
    await clicar("#sl-gr-ok");
    await pausa(800);
    [c] = await pecas();
    ok("absoluto X = 30°: altura 20(cos30 + sen30) = 27,32", perto(c.angulos[0], 30, 0.01) && perto(c.dims[2], 27.32, 0.05), `${c.angulos.join(", ")} · ${c.dims[2].toFixed(2)}`);
    await clicar("#sl-gr-rel");
    ok("modo Relativo: campos voltam a 0", (await p.locator("#sl-gr-x").inputValue()) === "0");
    await p.locator("#sl-gr-z").fill("45");
    await clicar("#sl-gr-ok");
    await pausa(800);
    [c] = await pecas();
    ok("relativo Z 45° depois do X 30°: ângulos absolutos 30 / 0 / 45", perto(c.angulos[0], 30, 0.05) && perto(c.angulos[1], 0, 0.05) && perto(c.angulos[2], 45, 0.05), c.angulos.join(", "));
    for (const i of ["x", "y", "z"]) await p.locator(`#sl-gr-${i}`).fill("0");
    await clicar("#sl-gr-abs");
    for (const i of ["x", "y", "z"]) await p.locator(`#sl-gr-${i}`).fill("0");
    await clicar("#sl-gr-ok");
    await pausa(800);
    await clicar("#sl-gr-rel");

    // ---- Escala: alças + % + mm + uniforme ----
    await clicar("[data-transf=escala]");
    const alE = await alcas("escala");
    ok("Escala: 4 alças (X, Y, Z e canto uniforme)", alE.map((a) => a.eixo).sort().join() === "uni,x,y,z");
    ok("campos em % e em mm", (await p.locator("#sl-es-mx").inputValue()) === "20" && (await p.locator("#sl-es-x").inputValue()) === "100");
    ok("alvos ≥ 44 px no painel Escala (tablet)", tipo !== "pen" || (await alvo44("#sl-transf input:not([disabled]):not([type=checkbox]), #sl-transf label.sl-linha, #sl-transf button")));
    await foto("06-escala");
    await p.locator("#sl-es-mx").fill("40");
    ok("uniforme: 40 mm no X → 200 % e 40 mm nos três", (await p.locator("#sl-es-y").inputValue()) === "200" && (await p.locator("#sl-es-mz").inputValue()) === "40" && (await p.locator("#sl-es-z").inputValue()) === "200");
    await clicar("#sl-es-ok");
    await pausa(800);
    [c] = await pecas();
    ok("aplicar: cubo de 40 mm", c.dims.every((v) => perto(v, 40, 0.05)), c.dims.map((v) => v.toFixed(2)).join(" × "));
    await p.locator("#sl-es-prop").uncheck();
    await p.locator("#sl-es-mz").fill("20");
    ok("por eixo: só o Z vai a 50 %", (await p.locator("#sl-es-z").inputValue()) === "50" && (await p.locator("#sl-es-x").inputValue()) === "100");
    await clicar("#sl-es-ok");
    await pausa(800);
    [c] = await pecas();
    ok("aplicar por eixo: 40 × 40 × 20", perto(c.dims[0], 40, 0.05) && perto(c.dims[1], 40, 0.05) && perto(c.dims[2], 20, 0.05), c.dims.map((v) => v.toFixed(2)).join(" × "));
    // alça Z (por eixo): sobe a altura
    const hZ = (await alcas("escala")).find((a) => a.eixo === "z").ponto;
    const pz = await tela(...hZ);
    await arrastar(pz, [pz[0], pz[1] - 40]);
    await pausa(800);
    const dz = (await pecas())[0].dims;
    ok("arrastar a alça Z (por eixo) muda só a altura", dz[2] > 20.5 && perto(dz[0], 40, 0.05) && perto(dz[1], 40, 0.05), dz.map((v) => v.toFixed(2)).join(" × "));
    // alça do canto: sempre uniforme
    const canto = (await alcas("escala")).find((a) => a.eixo === "uni").ponto;
    const pc = await tela(...canto);
    const antesU = (await pecas())[0].dims;
    await arrastar(pc, [pc[0] + 30, pc[1] + 15]);
    await pausa(800);
    const dU = (await pecas())[0].dims;
    ok("alça do canto: uniforme (as proporções ficam)", !perto(dU[0], antesU[0], 0.3) && perto(dU[0] / dU[2], antesU[0] / antesU[2], 0.02), `${antesU.map((v) => v.toFixed(1)).join("×")} → ${dU.map((v) => v.toFixed(1)).join("×")}`);
    if (tipo === "pen") {
      const antes = JSON.stringify((await pecas())[0].dims);
      const h = (await alcas("escala")).find((a) => a.eixo === "x").ponto;
      const ph = await tela(...h);
      await arrastar(ph, [ph[0] + 40, ph[1]], "touch");
      await pausa(500);
      ok("dedo só navega (a alça não escala)", JSON.stringify((await pecas())[0].dims) === antes);
    }
    await fechar();

    // ---- fecha: tudo marcou desatualizado e só o botão Fatiar recalcula ----
    ok("depois de tudo isso o resultado só está desatualizado (nunca fatiou sozinho)", (await estado()) === "desatualizado");
    await fatiar();
    ok("Fatiar por pedido volta ao resultado válido", (await estado()) === "valido");
    ok("nenhum erro de página", erros.length === 0, erros.join(" | "));
    await ctx.close();
  };

  await executar("Tablet 1280×800 (toque, caneta arrasta)", "tablet", { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, "pen");
  await executar("Computador 1440×900 (mouse)", "", { viewport: { width: 1440, height: 900 } }, "mouse");
  await b.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
  process.exit(falhas ? 1 : 0);
})();
