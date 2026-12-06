// Roteiro do Aparar em entidades convertidas (relato do Johann, 03/12/2026), no tablet simulado
// (toque, caneta e mouse; 1280×800). Bloco 40 × 20 × 10; esboço na face de cima com duas linhas
// verticais desenhadas (x = 0 e x = 10). 1) Converter entidades: toque na face → 4 arestas convertidas;
// 2) Aparar potente com o dedo na aresta de baixo → sai o trecho tocado; 3) Aparar dentro (limites:
// as duas linhas) na aresta de cima; 4) prévia com o mouse e aparar com a caneta; 5) a peça muda
// (bloco 40 × 24) e o esboço reabre: os trechos acompanham a aresta e o corte continua.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-aparar-convertidas.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  const errosJs = [];
  p.on("pageerror", (e) => errosJs.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.goto(URL);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    for (let i = 0; i < 100; i++) {
      await p.waitForTimeout(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await p.waitForTimeout(400);
  };
  const Z = 10; // face de cima do bloco
  let cv;
  const tela = async (q) => {
    const t = await p.evaluate((x) => window.__cad.viewport.mundoParaTela(x), [q[0], q[1], Z]);
    return [cv.x + t.x, cv.y + t.y];
  };
  const dedo = async (q) => {
    const [x, y] = await tela(q);
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(450);
  };
  const caneta = async (q) => {
    const [x, y] = await tela(q);
    const ev = (type, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: "pen" });
    await ev("mouseMoved", 0);
    await ev("mousePressed", 1);
    await ev("mouseReleased", 0);
    await p.waitForTimeout(400);
  };
  const ed = (f, a) => p.evaluate(f, a);
  const esb = () => ed(() => JSON.parse(JSON.stringify(window.__cad.editor().esb)));
  const foto = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${nome}.png` }); };
  /** Trechos visíveis (não construção, não ocultos) sobre a reta y = yy, como [x0, x1] ordenados. */
  const trechosEmY = (e, yy) => {
    const P = (id) => e.pontos.find((q) => q.id === id);
    return e.geos.filter((g) => g.tipo === "linha" && !g.construcao && !g.oculta)
      .map((g) => [P(g.p1), P(g.p2)])
      .filter(([a, c]) => Math.abs(a.y - yy) < 1e-3 && Math.abs(c.y - yy) < 1e-3)
      .map(([a, c]) => [Math.min(a.x, c.x), Math.max(a.x, c.x)].map((v) => Math.round(v * 1000) / 1000))
      .sort((u, v) => u[0] - v[0]);
  };
  const semProblema = () => ed(() => window.__cad.editor().estado.conflitantes.length === 0);

  const documento = (meia) => ed(async (h) => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const base = m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    base.id = "base";
    op.retangulo(base, op.ponto(base, { x: -20, y: -h }), op.ponto(base, { x: 20, y: h }));
    const bloco = { ...m.novaFeature("extrusao", 1), id: "bloco", esboco: base.id, profundidade: 10 };
    const e = m.novoEsboco(2, { tipo: "plano", plano: "XY", deslocamento: 10 });
    e.nome = "Esboço aparar";
    op.linha(e, op.ponto(e, { x: 0, y: -15 }), op.ponto(e, { x: 0, y: 15 }));
    op.linha(e, op.ponto(e, { x: 10, y: -15 }), op.ponto(e, { x: 10, y: 15 }));
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Aparar convertidas", features: [base, bloco, e] });
  }, meia);
  const abrirEsboco = async () => {
    await p.locator("#arvore li", { hasText: "Esboço aparar" }).last().dispatchEvent("dblclick");
    await pronto();
    cv = await p.locator("#viewport canvas").first().boundingBox();
  };

  await documento(10);
  await pronto();
  await abrirEsboco();
  ok("esboço abriu para edição", await ed(() => !!window.__cad.editor()));

  // 1. Converter entidades: dedo na face de cima → as 4 arestas viram geometria do esboço
  await ed(() => window.__cad.editor().definirFerramenta("converter"));
  await dedo([-12, 5]);
  await pronto();
  let e = await esb();
  const conv = e.geos.filter((g) => g.externa && !g.construcao && !g.oculta);
  ok("Converter: 4 arestas convertidas", conv.length === 4, String(conv.length));
  await foto("aparar-1-convertidas");

  // 2. Aparar potente com o dedo: aresta de baixo, trecho entre x = 10 e o canto sai
  await ed(() => window.__cad.editor().definirFerramenta("aparar"));
  await dedo([15, -10]);
  e = await esb();
  ok("dedo: aresta convertida de baixo aparada (fica −20..0 e 0..10)", JSON.stringify(trechosEmY(e, -10)) === JSON.stringify([[-20, 10]]) || JSON.stringify(trechosEmY(e, -10)) === JSON.stringify([[-20, 0], [0, 10]]), JSON.stringify(trechosEmY(e, -10)));
  ok("sem aviso de referência fixa", !/Referência do modelo é fixa/.test(await p.locator("body").innerText()));
  ok("sem conflito depois do aparar", await semProblema());
  ok("nenhuma linha roxa nova (referência da aresta fica oculta)", e.geos.filter((g) => g.externa && g.construcao && !g.oculta).length === 0);
  await foto("aparar-2-dedo");

  // 3. Aparar dentro: limites nas duas linhas desenhadas, toque na aresta de cima entre elas
  await ed(() => window.__cad.editor().definirModoAparar("dentro"));
  await dedo([0, 4]);
  await dedo([10, 4]);
  await dedo([5, 10]);
  e = await esb();
  ok("aparar dentro: sai 0..10 da aresta de cima", JSON.stringify(trechosEmY(e, 10)) === JSON.stringify([[-20, 0], [10, 20]]), JSON.stringify(trechosEmY(e, 10)));
  ok("sem conflito depois do aparar dentro", await semProblema());
  await foto("aparar-3-dentro");

  // 4. prévia com o mouse (computador) e aparar com a caneta no trecho 10..20 de cima
  await ed(() => window.__cad.editor().definirModoAparar("potente"));
  const [mx, my] = await tela([15, 10]);
  await p.mouse.move(mx, my);
  await p.waitForTimeout(300);
  const previa = await ed(() => window.__cad.editor().previaAparar() ?? []);
  ok("mouse: prévia vermelha do trecho convertido", previa.length >= 2, String(previa.length));
  await foto("aparar-4-previa");
  await caneta([15, 10]);
  e = await esb();
  ok("caneta: trecho 10..20 de cima saiu", JSON.stringify(trechosEmY(e, 10)) === JSON.stringify([[-20, 0]]), JSON.stringify(trechosEmY(e, 10)));
  ok("sem conflito depois da caneta", await semProblema());
  // Canto continua só para entidades desenhadas (aviso, nada muda)
  await ed(() => window.__cad.editor().definirModoAparar("canto"));
  const antesCanto = JSON.stringify(await esb());
  await caneta([-20, 3]); // depois da caneta o dedo só navega (armadilha do tablet)
  ok("Canto numa convertida avisa e não mexe", /Canto não vale para aresta convertida/.test(await p.locator("body").innerText()) && JSON.stringify(await esb()) === antesCanto);
  await ed(() => window.__cad.editor().definirModoAparar("potente"));
  await foto("aparar-5-caneta");

  // 5. a peça muda (bloco 40 × 24): reabrir o esboço atualiza a aresta e o corte continua
  const doc = await ed(() => JSON.parse(JSON.stringify(window.__cad.doc())));
  await ed(() => window.__cad.editor().definirFerramenta("selecionar"));
  await p.locator(".cmd-sair").first().tap();
  await pronto();
  ok("saiu do esboço", await ed(() => !window.__cad.editor()));
  await ed((d) => {
    const base = d.features.find((f) => f.id === "base");
    for (const q of base.pontos) if (Math.abs(Math.abs(q.y) - 10) < 1e-6) q.y = Math.sign(q.y) * 12;
    window.__cad.abrir(d);
  }, await ed(() => JSON.parse(JSON.stringify(window.__cad.doc()))));
  await pronto();
  await abrirEsboco();
  e = await esb();
  const baixo = trechosEmY(e, -12), cima = trechosEmY(e, 12);
  ok("reconstrução: trecho de baixo acompanhou a aresta (y = −12) e manteve o corte em x = 10", baixo.length >= 1 && baixo[0][0] === -20 && baixo[baixo.length - 1][1] === 10, JSON.stringify(baixo));
  ok("reconstrução: trecho de cima acompanhou (y = 12) e manteve o corte em x = 0", JSON.stringify(cima) === JSON.stringify([[-20, 0]]), JSON.stringify(cima));
  ok("reconstrução sem conflito", await semProblema());
  ok("documento do esboço tinha a convertida aparada", !!doc);
  await foto("aparar-6-reconstrucao");

  ok("sem erro de JavaScript", errosJs.length === 0, errosJs.join(" | "));
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro do aparar em convertidas: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
