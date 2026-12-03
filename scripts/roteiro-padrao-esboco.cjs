// Roteiro do padrão de esboço preso à semente (pedido do Johann, 03/12/2026), no tablet simulado
// (1280×800, toque e caneta): padrão linear de um círculo pelo painel (✓) → as cópias ganham a relação
// "Padrão" → arrastar o centro da semente leva as cópias junto → arrastar o contorno com a caneta
// muda o raio de todas →
// sair do esboço e reabrir mantém o vínculo → padrão circular em torno da origem segue a semente.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-padrao-esboco.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};
const perto = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;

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
  let cv;
  const tela = async (q) => {
    const t = await p.evaluate((x) => window.__cad.viewport.mundoParaTela(x), [q[0], q[1], 0]);
    return [cv.x + t.x, cv.y + t.y];
  };
  const dedo = async (q) => {
    const [x, y] = await tela(q);
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(450);
  };
  /** Arraste de dedo de verdade (pointerType "touch") de q0 a q1 no plano do esboço. */
  const arrastar = async (q0, q1) => {
    const [x0, y0] = await tela(q0), [x1, y1] = await tela(q1);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0, id: 1 }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * i) / 12, id: 1 }] });
      await p.waitForTimeout(25);
    }
    await p.waitForTimeout(150);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(500);
  };
  /** Traço de caneta de verdade (pointerType "pen") de q0 a q1; q1 omitido = toque. */
  const caneta = async (q0, q1) => {
    const [x0, y0] = await tela(q0);
    const [x1, y1] = q1 ? await tela(q1) : [x0, y0];
    const ev = (type, x, y, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: "pen" });
    await ev("mouseMoved", x0, y0, 0);
    await ev("mousePressed", x0, y0, 1);
    if (q1) for (let i = 1; i <= 10; i++) await ev("mouseMoved", x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10, 1);
    await ev("mouseReleased", x1, y1, 0);
    await p.waitForTimeout(500);
  };
  const ed = (f, a) => p.evaluate(f, a);
  const esb = () => ed(() => JSON.parse(JSON.stringify(window.__cad.editor().esb)));
  const circulos = (e) => {
    const m = new Map(e.pontos.map((q) => [q.id, q]));
    return e.geos.filter((g) => g.tipo === "circulo").map((g) => ({ id: g.id, r: g.r, x: m.get(g.c).x, y: m.get(g.c).y }));
  };
  const abrirEsboco = async () => {
    await p.locator("#arvore li", { hasText: "Furos" }).last().dispatchEvent("dblclick");
    await pronto();
  };

  // documento: um esboço no plano frontal com um círculo Ø 6 em (10; 5), sem cotas (semente livre)
  await ed(async () => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const e = m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    const c = op.circulo(e, op.ponto(e, { x: 10, y: 5 }), 3);
    e.nome = "Furos";
    window.__semente = c.id;
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Padrão de esboço", features: [e] });
  });
  await pronto();
  cv = await p.locator("#viewport canvas").first().boundingBox();
  const semente = await ed(() => window.__semente);
  await abrirEsboco();
  ok("esboço abriu para edição", await ed(() => !!window.__cad.editor()));

  // 1. padrão linear pelo painel: 3 instâncias a 20 mm (cota do passo ligada, como vem de fábrica)
  await ed(() => window.__cad.editor().definirFerramenta("padraoLinearEsboco"));
  await caneta([13, 5]);
  ok("caneta no contorno põe a semente na lista", (await ed(() => [...window.__cad.editor().selecao])).includes(semente));
  await p.locator(".esb-ferr-ok").first().tap();
  await p.waitForTimeout(600);
  let e = await esb();
  let cs = circulos(e);
  ok("padrão linear: 3 círculos", cs.length === 3, JSON.stringify(cs));
  ok("padrão linear: relações Padrão linear nas cópias", e.restricoes.filter((r) => r.tipo === "padraoLinear").length === 2);
  ok("padrão linear: sem conflito", await ed(() => window.__cad.editor().estado.conflitantes.length === 0));
  if (PASTA) await p.screenshot({ path: `${PASTA}/1-padrao-linear.png` });

  // 2. arrastar o centro da semente com o dedo: as cópias vão junto, mantendo o passo de 20 mm
  await ed(() => window.__cad.editor().definirFerramenta("selecionar"));
  await caneta([10, 5], [10, 15]); // com a caneta em uso o dedo só navega (regra do tablet)
  e = await esb();
  cs = circulos(e);
  const s0 = cs.find((c) => c.id === semente);
  const outras = cs.filter((c) => c.id !== semente).sort((a, b) => a.x - b.x);
  ok("semente arrastada para cima", s0 && s0.y > 10, JSON.stringify(s0));
  ok("cópias acompanham a altura da semente", outras.every((c) => perto(c.y, s0.y)), JSON.stringify(cs));
  ok("cópias mantêm o passo de 20 mm", perto(outras[0].x - s0.x, 20) && perto(outras[1].x - s0.x, 40), JSON.stringify(cs));
  if (PASTA) await p.screenshot({ path: `${PASTA}/2-semente-arrastada.png` });

  // 3. arrastar o contorno da semente muda o raio de todas
  await caneta([s0.x + 3, s0.y], [s0.x + 5, s0.y]);
  cs = circulos(await esb());
  const rS = cs.find((c) => c.id === semente).r;
  ok("raio da semente mudou", !perto(rS, 3, 0.2), String(rS));
  ok("cópias com o mesmo raio da semente", cs.every((c) => perto(c.r, rS, 1e-3)), JSON.stringify(cs.map((c) => c.r)));

  // 4. sair do esboço e reabrir: o vínculo continua no arquivo e funciona
  await p.locator("#cc-ok").tap(); // canto da vista: Sair do esboço
  await pronto();
  ok("saiu do esboço", !(await ed(() => !!window.__cad.editor())));
  const salvo = await ed(() => window.__cad.doc().features.find((f) => f.tipo === "esboco"));
  ok("documento guarda as relações de padrão", salvo.restricoes.filter((r) => r.tipo === "padraoLinear").length === 2);
  await abrirEsboco();
  ok("esboço reaberto", await ed(() => !!window.__cad.editor()));
  e = await esb();
  const s1 = circulos(e).find((c) => c.id === semente);
  await arrastar([s1.x, s1.y], [s1.x - 5, s1.y]); // editor novo, sem caneta ainda: o dedo arrasta
  cs = circulos(await esb());
  const s2 = cs.find((c) => c.id === semente);
  const o2 = cs.filter((c) => c.id !== semente).sort((a, b) => a.x - b.x);
  ok("reaberto: arrastar a semente ainda leva as cópias", perto(o2[1].x - s2.x, 40) && perto(o2[1].y, s2.y), JSON.stringify(cs));

  // 5. padrão circular da semente em torno da origem (4 instâncias, volta completa)
  await ed(() => window.__cad.editor().definirFerramenta("padraoCircularEsboco"));
  await caneta([s2.x + s2.r, s2.y]);
  await ed(() => Object.assign(window.__cad.editor().padraoCirc, { centro: null, cx: 0, cy: 0, n: 4, angulo: 360, igual: true }));
  await p.locator(".esb-ferr-ok").first().tap();
  await p.waitForTimeout(600);
  e = await esb();
  ok("padrão circular: relações Padrão circular nas cópias", e.restricoes.filter((r) => r.tipo === "padraoCircular").length === 3);
  ok("padrão circular: sem conflito", await ed(() => window.__cad.editor().estado.conflitantes.length === 0));
  await ed(() => window.__cad.editor().definirFerramenta("selecionar"));
  const s3 = circulos(e).find((c) => c.id === semente);
  await caneta([s3.x, s3.y], [s3.x + 4, s3.y + 2]);
  e = await esb();
  cs = circulos(e);
  const s4 = cs.find((c) => c.id === semente);
  const rel = e.restricoes.filter((r) => r.tipo === "padraoCircular" && Math.abs(r.ang - 180) < 1e-6)[0];
  const oposta = rel && cs.find((c) => e.geos.find((g) => g.id === c.id).c === rel.b);
  ok("padrão circular: semente arrastada", perto(s4.x, s3.x + 4, 0.3) && perto(s4.y, s3.y + 2, 0.3), JSON.stringify({ s3, s4 }));
  ok("padrão circular: a cópia a 180° segue a semente arrastada", !!oposta && perto(oposta.x, -s4.x) && perto(oposta.y, -s4.y), JSON.stringify({ s4, oposta }));
  if (PASTA) await p.screenshot({ path: `${PASTA}/3-padrao-circular.png` });

  ok("sem erro de JavaScript", errosJs.length === 0, errosJs.join(" | "));
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro do padrão de esboço: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
