// Roteiro do "Aplicar padrão até" do padrão linear de esboço (pedido do Johann, 03/12/2026), no tablet
// simulado (1280×800, caneta e dedo): semente Ø 6 em (10; 5) e linha vertical em x = 70 → Padrão linear,
// N = 4, dedo na chave "Até a referência", caneta na linha → passo calculado 20 (só leitura) → Offset −5 pelo
// campo (com o botão da calculadora) → 18,333 → ✓: última cópia em x = 65, cota do passo de referência →
// arrastar a linha com a caneta: as cópias acompanham (vínculo vivo) → duplo toque do dedo no ⊞ reabre com a
// referência e o offset → N = 3 e ✓ → sair e reabrir o esboço mantém o vínculo.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-padrao-ate.cjs [pasta-das-capturas]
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
  /** Toque de caneta de verdade (pointerType "pen"); `espera` = pausa depois. */
  const caneta = async (q, espera = 500) => {
    const [x, y] = await tela(q);
    const ev = (type, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: "pen" });
    await ev("mouseMoved", 0);
    await ev("mousePressed", 1);
    await ev("mouseReleased", 0);
    await p.waitForTimeout(espera);
  };
  /** Dois toques de caneta seguidos no mesmo lugar (bem dentro dos 0,45 s do duplo toque). */
  const duploCaneta = async (q) => {
    const [x, y] = await tela(q);
    const ev = (type, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: "pen" });
    await ev("mouseMoved", 0);
    for (let k = 0; k < 2; k++) {
      await ev("mousePressed", 1);
      await ev("mouseReleased", 0);
      await p.waitForTimeout(80);
    }
    await p.waitForTimeout(600);
  };
  const ed = (f, a) => p.evaluate(f, a);
  const esb = () => ed(() => JSON.parse(JSON.stringify(window.__cad.editor().esb)));
  const circulos = (e) => {
    const m = new Map(e.pontos.map((q) => [q.id, q]));
    return e.geos.filter((g) => g.tipo === "circulo").map((g) => ({ id: g.id, r: g.r, x: m.get(g.c).x, y: m.get(g.c).y })).sort((a, b) => a.x - b.x || a.y - b.y);
  };
  const estado = () => ed(() => {
    const e = window.__cad.editor();
    return { ferr: e.ferramenta, editando: e.editandoPadrao, n: e.padraoLin.dir1.n, esp: e.padraoLin.dir1.esp, conflitos: e.estado.conflitantes.length };
  });
  const abrirEsboco = async () => {
    await p.locator("#arvore li", { hasText: "Furos" }).last().dispatchEvent("dblclick");
    await pronto();
  };
  /** Muda o campo numérico do painel pelo rótulo (o primeiro com esse rótulo). */
  const campo = async (rotulo, valor) => {
    const inp = p.locator("label.campo", { hasText: rotulo }).first().locator("input");
    await inp.tap();
    await inp.fill(String(valor));
    await inp.press("Enter");
    await inp.dispatchEvent("change");
    await p.waitForTimeout(300);
  };
  const okFerr = async () => {
    await p.locator(".esb-ferr-ok").first().tap();
    await p.waitForTimeout(600);
  };

  const circX = async () => circulos(await esb()).map((c) => c.x);
  const textoPasso = () => p.locator(".passo-ate").first().innerText().catch(() => "");
  /** Arrasto de caneta (pointerType "pen") de q0 a q1 em passos. */
  const arrastoCaneta = async (q0, q1, passos = 8) => {
    const [x0, y0] = await tela(q0), [x1, y1] = await tela(q1);
    const ev = (type, x, y, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: "pen" });
    await ev("mouseMoved", x0, y0, 0);
    await ev("mousePressed", x0, y0, 1);
    for (let k = 1; k <= passos; k++) {
      await ev("mouseMoved", x0 + ((x1 - x0) * k) / passos, y0 + ((y1 - y0) * k) / passos, 1);
      await p.waitForTimeout(40);
    }
    await ev("mouseReleased", x1, y1, 0);
    await p.waitForTimeout(700);
  };

  // documento: semente Ø 6 em (10; 5) cotada e linha vertical em x = 70 (comprimento 40, presa só em y)
  await ed(async () => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const e = m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    const cc = op.ponto(e, { x: 10, y: 5 });
    const c = op.circulo(e, cc, 3);
    op.restringir(e, { tipo: "distanciaH", a: "origem", b: cc, valor: 10 });
    op.restringir(e, { tipo: "distanciaV", a: "origem", b: cc, valor: 5 });
    op.restringir(e, { tipo: "diametro", a: c.id, valor: 6 });
    const l = op.linha(e, op.ponto(e, { x: 70, y: -10 }), op.ponto(e, { x: 70, y: 30 }));
    op.restringir(e, { tipo: "vertical", a: l.id });
    op.restringir(e, { tipo: "distanciaV", a: "origem", b: l.p1, valor: -10 });
    op.restringir(e, { tipo: "distancia", a: l.id, valor: 40 });
    e.nome = "Furos";
    window.__semente = c.id;
    window.__linha = l.id;
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Padrão até", features: [e] });
  });
  await pronto();
  cv = await p.locator("#viewport canvas").first().boundingBox();
  const semente = await ed(() => window.__semente);
  const idLinha = await ed(() => window.__linha);
  const xLinha = async () => {
    const e = await esb();
    const l = e.geos.find((g) => g.id === idLinha);
    return e.pontos.find((q) => q.id === l.p1).x;
  };
  await abrirEsboco();
  ok("esboço abriu para edição", await ed(() => !!window.__cad.editor()));

  // 1. Padrão linear: semente pela caneta, N = 4, chave "Até a referência" pelo dedo, referência pela caneta
  await ed(() => window.__cad.editor().definirFerramenta("padraoLinearEsboco"));
  await caneta([10, 2]);
  ok("caneta no contorno põe a semente na lista", (await ed(() => [...window.__cad.editor().selecao])).includes(semente));
  // a chave tem de estar à vista ao abrir o painel, sem rolar (o Johann não a encontrava)
  const chave = await p.evaluate(() => {
    const l = [...document.querySelectorAll("label.interruptor")].find((x) => /Até a referência/.test(x.textContent));
    const r = l?.getBoundingClientRect();
    return r ? { topo: Math.round(r.top), base: Math.round(r.bottom), alt: Math.round(r.height), tela: innerHeight } : null;
  });
  ok("chave 'Até a referência' visível sem rolar, alvo ≥ 44 px", !!chave && chave.base <= chave.tela && chave.topo >= 0 && chave.alt >= 44, JSON.stringify(chave));
  if (PASTA) await p.screenshot({ path: `${PASTA}/0-painel-aberto.png` });
  await campo("Nº de instâncias", 4);
  await p.locator("label.interruptor", { hasText: "Até a referência" }).first().tap();
  await p.waitForTimeout(400);
  let st = await ed(() => ({ campo: window.__cad.editor().campoPadrao, usar: window.__cad.editor().padraoLin.dir1.usarAte }));
  ok("dedo na chave: 'Até a referência' ligada e campo Referência ativo", st.usar && st.campo === "ate1", JSON.stringify(st));
  ok("Espaçamento da direção 1 some (passo vem da referência; fica o da direção 2)", await p.locator("label.campo", { hasText: "Espaçamento" }).count() === 1);
  await caneta([70, 20]);
  st = await ed(() => ({ ate: window.__cad.editor().padraoLin.dir1.ate, campo: window.__cad.editor().campoPadrao }));
  ok("caneta na linha: referência escolhida", st.ate === idLinha && st.campo === "entidades", JSON.stringify(st));
  let t = await textoPasso();
  ok("passo calculado só leitura = 20", /Passo calculado: 20\.000 mm/.test(t), t);
  ok("Offset tem o botão da calculadora", await p.locator("label.campo", { hasText: "Offset" }).first().locator(".calc-campo").count() === 1);
  await campo("Offset", -5);
  t = await textoPasso();
  ok("offset −5: passo calculado = 18,333", /Passo calculado: 18\.333 mm/.test(t), t);
  if (PASTA) await p.screenshot({ path: `${PASTA}/1-painel-ate.png` });
  await okFerr();
  let xs = await circX();
  ok("✓: 4 círculos, última em x = 65", xs.length === 4 && perto(xs[3], 65) && perto(xs[1], 10 + 55 / 3), JSON.stringify(xs));
  let e = await esb();
  const cotaPasso = e.restricoes.find((r) => r.tipo === "distanciaH" && r.a !== "origem");
  ok("cota do passo é de referência (dirigida)", !!cotaPasso?.referencia && perto(cotaPasso.valor, 55 / 3), JSON.stringify(cotaPasso));
  ok("grupo guarda referência e offset", e.padroes?.[0]?.opc.ate1 === idLinha && e.padroes[0].opc.offset1 === -5);
  ok("sem conflito", await ed(() => window.__cad.editor().estado.conflitantes.length === 0));

  // 2. arrastar a linha com a caneta (x 70 → ~90): as cópias acompanham
  await ed(() => window.__cad.editor().definirFerramenta("selecionar"));
  await arrastoCaneta([70, 0], [90, 0]);
  const xl = await xLinha();
  xs = await circX();
  ok("arrasto: a linha andou", xl > 80, `x = ${xl}`);
  ok("arrasto: última cópia acompanhou (linha − 5)", perto(xs[3], xl - 5, 0.01), JSON.stringify({ xl, xs }));
  ok("arrasto: cópias com passo igual", perto(xs[2] - xs[1], xs[1] - xs[0], 0.01) && perto(xs[3] - xs[2], xs[1] - xs[0], 0.01), JSON.stringify(xs));
  e = await esb();
  const cp = e.restricoes.find((r) => r.id === cotaPasso.id);
  ok("arrasto: cota do passo (referência) acompanha", perto(cp.valor, (xl - 5 - 10) / 3, 0.01), JSON.stringify(cp));
  ok("arrasto: semente no lugar", perto(xs[0], 10));
  if (PASTA) await p.screenshot({ path: `${PASTA}/2-linha-arrastada.png` });

  // 3. duplo toque do dedo no ⊞ reabre com a referência e o offset; N = 3 e ✓
  await p.locator("button.relacao", { hasText: "⊞" }).first().tap();
  await p.waitForTimeout(150);
  await p.locator("button.relacao", { hasText: "⊞" }).first().tap();
  await p.waitForTimeout(500);
  st = await ed(() => {
    const ed = window.__cad.editor(), d = ed.padraoLin.dir1;
    return { ferr: ed.ferramenta, editando: ed.editandoPadrao, usar: d.usarAte, ate: d.ate, offset: d.offset, n: d.n };
  });
  ok("duplo toque no ⊞: reabre com 'Até a referência', a linha e offset −5", st.ferr === "padraoLinearEsboco" && !!st.editando && st.usar
    && st.ate === idLinha && st.offset === -5 && st.n === 4, JSON.stringify(st));
  await campo("Nº de instâncias", 3);
  t = await textoPasso();
  ok("N = 3: passo calculado recalculado", t.includes(((xl - 15) / 2).toFixed(3)), t);
  await okFerr();
  xs = await circX();
  ok("N = 3: 3 círculos, última na linha − 5", xs.length === 3 && perto(xs[2], xl - 5, 0.01), JSON.stringify(xs));

  // 4. sair e reabrir o esboço: o vínculo continua (mudar a posição da linha pelo modelo e resolver)
  await p.locator("#cc-ok").tap();
  await pronto();
  const salvo = await ed(() => window.__cad.doc().features.find((f) => f.tipo === "esboco"));
  ok("documento guarda referência e offset", salvo.padroes?.[0]?.opc.ate1 === idLinha && salvo.padroes[0].opc.offset1 === -5);
  await abrirEsboco();
  await arrastoCaneta([xl, 0], [xl - 30, 0]);
  const xl2 = await xLinha();
  xs = await circX();
  ok("reaberto: arrastar de novo, a última acompanha", xl2 < xl - 15 && perto(xs[2], xl2 - 5, 0.01), JSON.stringify({ xl2, xs }));
  if (PASTA) await p.screenshot({ path: `${PASTA}/3-reaberto.png` });

  ok("sem erro de JavaScript", errosJs.length === 0, errosJs.join(" | "));
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro do padrão até a referência: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
