// Roteiro do "Definir totalmente" do esboço (25/12/2026): tablet 1280×800 com toque e computador 1440×900.
// Painel e alvos, ✕/Esc, seleção por toque e por caixa, ✓, geometria parada, cotas na vista e editáveis, um Ctrl+Z.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-definir-total.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (n, c, extra = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${!c && extra ? ` (${extra})` : ""}`); };

async function rodar(b, tablet) {
  const nome = tablet ? "tablet" : "computador";
  const ctx = await b.newContext(tablet ? { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, nome);
  await p.goto(URL);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    for (let i = 0; i < 100; i++) {
      await p.waitForTimeout(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await p.waitForTimeout(400);
  };
  await p.evaluate(async () => {
    const m = await import("/src/model.ts"), op = await import("/src/esboco/operacoes.ts");
    const e = m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    const pt = (x, y) => op.ponto(e, { x, y });
    op.retangulo(e, pt(10, 5), pt(70, 45));
    op.circulo(e, pt(25, 25), 5);
    op.circulo(e, pt(55, 25), 5);
    e.nome = "Chapa";
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Definir", features: [e] });
  });
  await pronto();
  const cv = await p.locator("#viewport canvas").first().boundingBox();
  const tela = async (x, y) => { const t = await p.evaluate((q) => window.__cad.viewport.mundoParaTela(q), [x, y, 0]); return [cv.x + t.x, cv.y + t.y]; };
  // no tablet o dedo no vazio gira a vista e a caneta abre a caixa; depois da caneta, o dedo só navega
  let caneta = false;
  const pen = (type, x, y, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: "pen" });
  const tocar = async (x, y) => {
    const q = await tela(x, y);
    if (caneta) { await pen("mouseMoved", ...q, 0); await pen("mousePressed", ...q, 1); await pen("mouseReleased", ...q, 0); }
    else await (tablet ? p.touchscreen.tap(...q) : p.mouse.click(...q));
    await p.waitForTimeout(400);
  };
  const caixa = async (a, c) => {
    const [x0, y0] = await tela(...a), [x1, y1] = await tela(...c), k = [...Array(10)].map((_, i) => (i + 1) / 10);
    caneta = tablet;
    if (tablet) { await pen("mouseMoved", x0, y0, 0); await pen("mousePressed", x0, y0, 1); } else { await p.mouse.move(x0, y0); await p.mouse.down(); }
    for (const f of k) { const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f; if (tablet) await pen("mouseMoved", x, y, 1); else await p.mouse.move(x, y); }
    if (tablet) await pen("mouseReleased", x1, y1, 0); else await p.mouse.up();
    await p.waitForTimeout(400);
  };
  const clicar = async (l) => { await (tablet ? l.tap() : l.click()); await p.waitForTimeout(500); };
  const est = () => p.evaluate(() => { const ed = window.__cad.editor(); return { f: ed.ferramenta, sel: ed.selecao.size, def: ed.estado.definicao, gl: ed.estado.gl, alvo: ed.definir.alvo, pts: ed.esb.pontos.map((q) => [q.x, q.y]), rs: ed.esb.restricoes, res: ed.resultadoDefinir?.texto }; });
  const n = (t) => `${nome}: ${t}`;
  await p.locator("#arvore li", { hasText: "Chapa" }).last().dispatchEvent("dblclick");
  await pronto();
  const ini = await est();
  const abrir = () => clicar(p.locator(".esb-definir"));

  await abrir();
  ok(n("botão do painel abre o comando"), (await est()).f === "definirTotal");
  if (tablet) {
    const peq = await p.evaluate(() => {
      const painel = document.querySelector(".esb-definir-relacoes").parentElement;
      return [...painel.querySelectorAll("button, select, label")].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).map((x) => `${x.tagName}.${x.className} ${x.textContent.slice(0, 18)} ${x.getBoundingClientRect().height.toFixed(0)}`);
    });
    ok(n("alvos ≥ 44 px"), !peq.length, peq.join(" | "));
  }
  if (PASTA) await p.screenshot({ path: `${PASTA}/${nome}-painel.png` });
  await tocar(30, 25);
  let s = await est();
  ok(n("toque seleciona e muda para “só as selecionadas”"), s.sel === 1 && s.alvo === "selecao", `${s.sel} ${s.alvo}`);
  await tocar(30, 25);
  ok(n("tocar de novo tira"), (await est()).sel === 0);
  await caixa([5, -8], [40, 52]);
  ok(n("caixa seleciona"), (await est()).sel >= 1, `${(await est()).sel}`);
  await clicar(p.locator(".esb-ferr-cancelar").first());
  s = await est();
  ok(n("✕ sai sem criar nada"), s.f === "selecionar" && JSON.stringify(s.rs) === JSON.stringify(ini.rs));
  await p.evaluate(() => { const ed = window.__cad.editor(); ed.selecao.clear(); ed.definirFerramenta("definirTotal"); });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  s = await est();
  ok(n("Esc sai sem criar nada"), s.f === "selecionar" && s.rs.length === ini.rs.length, `${s.f}`);

  await p.evaluate(() => window.__cad.editor().limparSelecao());
  await abrir();
  await clicar(p.locator(".esb-ferr-ok").first());
  await p.waitForTimeout(1200);
  s = await est();
  ok(n("✓ define totalmente"), s.def === "definido" && s.gl === 0 && s.f === "selecionar", `${s.def} ${s.gl} ${s.f}`);
  ok(n("geometria parada"), s.pts.every((q, i) => Math.hypot(q[0] - ini.pts[i][0], q[1] - ini.pts[i][1]) < 1e-3));
  ok(n("resultado no painel"), !!s.res && (await p.locator(".esb-definir-resultado").innerText()).includes("totalmente definido"), s.res);
  const fora = await p.evaluate(async () => {
    const { desenharCota } = await import("/src/esboco/cotas.ts"), { ehCota } = await import("/src/model.ts");
    const ed = window.__cad.editor(), v = window.__cad.viewport, c = document.querySelector("#viewport canvas").getBoundingClientRect();
    const ts = ed.esb.restricoes.filter(ehCota).map((r) => { const t = desenharCota(r, ed.esb, v.mmPorPixel(ed.ref)).texto; return v.mundoParaTela([t.x, t.y, 0]); });
    let sobre = 0;
    ts.forEach((a, i) => ts.slice(0, i).forEach((b) => { if (Math.abs(a.x - b.x) < 24 && Math.abs(a.y - b.y) < 14) sobre++; }));
    return { n: ts.length, fora: ts.filter((t) => t.x < 0 || t.y < 0 || t.x > c.width || t.y > c.height).length, sobre };
  });
  ok(n("cotas dentro da vista e sem sobrepor"), fora.n > 0 && !fora.fora && !fora.sobre, JSON.stringify(fora));
  if (PASTA) await p.screenshot({ path: `${PASTA}/${nome}-definido.png` });
  const cota = await p.evaluate(async () => {
    const { desenharCota } = await import("/src/esboco/cotas.ts"), { ehCota } = await import("/src/model.ts");
    const ed = window.__cad.editor(), r = ed.esb.restricoes.find(ehCota), t = desenharCota(r, ed.esb, window.__cad.viewport.mmPorPixel(ed.ref)).texto;
    return { id: r.id, valor: r.valor, x: t.x, y: t.y };
  });
  await tocar(cota.x, cota.y);
  const campo = p.locator(".cota-edicao input").first();
  await campo.fill(String(cota.valor + 2));
  await campo.press("Enter");
  await p.waitForTimeout(700);
  s = await est();
  ok(n("cota criada é editável pelo toque"), Math.abs(s.rs.find((r) => r.id === cota.id).valor - cota.valor - 2) < 1e-6 && s.gl === 0, JSON.stringify(cota));
  await p.keyboard.press("Control+z");
  await p.waitForTimeout(500);
  await p.keyboard.press("Control+z");
  await p.waitForTimeout(500);
  s = await est();
  ok(n("um Ctrl+Z desfaz o comando inteiro"), s.rs.length === ini.rs.length && s.gl === ini.gl, `${s.rs.length} × ${ini.rs.length}`);
  ok(n("sem erro de JavaScript"), !erros.length, erros.join(" | "));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const t of [true, false]) await rodar(b, t).catch((e) => ok(`${t ? "tablet" : "computador"}: roteiro completo`, false, e.message.slice(0, 400)));
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro do Definir totalmente: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
