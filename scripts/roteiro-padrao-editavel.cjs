// Roteiro do padrão de esboço editável (pedido do Johann, 03/12/2026), no tablet simulado (1280×800,
// toque e caneta) e com mouse: padrão linear de 3 → duplo toque da caneta numa cópia reabre o painel com
// N = 3 → N = 5 e ✓ cria as cópias novas presas → Ctrl+Z desfaz a edição inteira → duplo toque do dedo no
// símbolo ⊞ reabre → ✕ não muda nada → N = 2 e ✓ apaga a cópia extra → sair e reabrir o esboço mantém o
// padrão editável (duplo clique do mouse numa cópia) → circular de 4 para 6.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-padrao-editavel.cjs [pasta-das-capturas]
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

  // documento: esboço no plano frontal com um círculo Ø 6 em (10; 5), cotado (semente definida)
  await ed(async () => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const e = m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    const cc = op.ponto(e, { x: 10, y: 5 });
    const c = op.circulo(e, cc, 3);
    op.restringir(e, { tipo: "distanciaH", a: "origem", b: cc, valor: 10 });
    op.restringir(e, { tipo: "distanciaV", a: "origem", b: cc, valor: 5 });
    op.restringir(e, { tipo: "diametro", a: c.id, valor: 6 });
    e.nome = "Furos";
    window.__semente = c.id;
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Padrão editável", features: [e] });
  });
  await pronto();
  cv = await p.locator("#viewport canvas").first().boundingBox();
  const semente = await ed(() => window.__semente);
  await abrirEsboco();
  ok("esboço abriu para edição", await ed(() => !!window.__cad.editor()));

  // 1. padrão linear de 3 a 20 mm pelo painel
  await ed(() => window.__cad.editor().definirFerramenta("padraoLinearEsboco"));
  await caneta([10, 2]); // contorno embaixo (a cota do diâmetro fica do lado)
  ok("caneta no contorno põe a semente na lista", (await ed(() => [...window.__cad.editor().selecao])).includes(semente));
  await okFerr();
  let cs = circulos(await esb());
  ok("padrão linear: 3 círculos", cs.length === 3, JSON.stringify(cs));
  ok("padrão linear: grupo guardado no esboço", (await esb()).padroes?.length === 1);

  // 2. duplo toque da caneta numa cópia (a 3ª, em x = 50) reabre o painel com os valores de hoje
  await ed(() => window.__cad.editor().definirFerramenta("selecionar"));
  await duploCaneta([50, 2]);
  let st = await estado();
  ok("duplo toque na cópia: painel do padrão reaberto", st.ferr === "padraoLinearEsboco" && !!st.editando, JSON.stringify(st));
  ok("painel com N = 3 e passo 20", st.n === 3 && st.esp === 20, JSON.stringify(st));
  ok("painel mostra 'Aplicar alterações'", await p.locator("button", { hasText: "Aplicar alterações" }).count() === 1);
  if (PASTA) await p.screenshot({ path: `${PASTA}/1-edicao-reaberta.png` });

  // 3. N = 5 e passo 15 → ✓: cópias novas presas, sem conflito
  await campo("Nº de instâncias", 5);
  await campo("Espaçamento", 15);
  await okFerr();
  let e = await esb();
  cs = circulos(e);
  st = await estado();
  ok("N = 5: 5 círculos", cs.length === 5, JSON.stringify(cs));
  ok("N = 5: passo 15 em todas", cs.every((c, k) => perto(c.x, 10 + 15 * k) && perto(c.y, 5)), JSON.stringify(cs));
  ok("N = 5: sem conflito e saiu da edição", st.conflitos === 0 && st.ferr === "selecionar" && !st.editando, JSON.stringify(st));
  ok("N = 5: esboço totalmente definido", await ed(() => window.__cad.editor().estado.definicao === "definido"));
  if (PASTA) await p.screenshot({ path: `${PASTA}/2-cinco-instancias.png` });

  // 4. Ctrl+Z desfaz a edição inteira (volta a 3 a 20 mm)
  await p.keyboard.press("Control+z");
  await p.waitForTimeout(700);
  cs = circulos(await esb());
  ok("Ctrl+Z: volta a 3 círculos a 20 mm", cs.length === 3 && perto(cs[2].x, 50), JSON.stringify(cs));

  // 5. duplo toque do dedo no símbolo ⊞ reabre; ✕ sai sem mudar nada
  const simbolo = p.locator("button.relacao", { hasText: "⊞" }).first();
  await simbolo.tap();
  await p.waitForTimeout(150);
  await p.locator("button.relacao", { hasText: "⊞" }).first().tap();
  await p.waitForTimeout(500);
  st = await estado();
  ok("duplo toque no ⊞: painel reaberto", st.ferr === "padraoLinearEsboco" && !!st.editando, JSON.stringify(st));
  await campo("Nº de instâncias", 2);
  await p.locator(".esb-ferr-cancelar").first().tap();
  await p.waitForTimeout(600);
  cs = circulos(await esb());
  st = await estado();
  ok("✕: nada mudou (3 círculos)", cs.length === 3 && st.ferr === "selecionar" && !st.editando, JSON.stringify(cs));

  // 6. N = 2 → ✓ apaga a 3ª cópia com as relações dela
  await p.locator("button.relacao", { hasText: "⊞" }).first().tap();
  await p.waitForTimeout(150);
  await p.locator("button.relacao", { hasText: "⊞" }).first().tap();
  await p.waitForTimeout(500);
  await campo("Nº de instâncias", 2);
  await okFerr();
  e = await esb();
  cs = circulos(e);
  ok("N = 2: 2 círculos", cs.length === 2, JSON.stringify(cs));
  ok("N = 2: sem relação nem ponto órfão", e.restricoes.filter((r) => r.tipo === "padraoLinear").length === 1 && e.pontos.length === 2);

  // 7. sair do esboço e reabrir: duplo clique do mouse numa cópia ainda edita
  await p.locator("#cc-ok").tap();
  await pronto();
  const salvo = await ed(() => window.__cad.doc().features.find((f) => f.tipo === "esboco"));
  ok("documento guarda o grupo do padrão", salvo.padroes?.length === 1 && salvo.padroes[0].opc.n1 === 2);
  await abrirEsboco();
  const [mx, my] = await tela([30, 2]);
  await p.mouse.dblclick(mx, my);
  await p.waitForTimeout(600);
  st = await estado();
  ok("reaberto: duplo clique do mouse reabre o padrão com N = 2", st.ferr === "padraoLinearEsboco" && !!st.editando && st.n === 2, JSON.stringify(st));
  await campo("Nº de instâncias", 4);
  await okFerr();
  cs = circulos(await esb());
  ok("reaberto: N = 4 com passo 20", cs.length === 4 && perto(cs[3].x, 70), JSON.stringify(cs));
  ok("semente continua a mesma", cs[0].id === semente);

  // 8. circular de 4 em torno da origem → editar para 6
  await ed(async () => {
    const ed = window.__cad.editor();
    const op = await import("/src/esboco/operacoes.ts");
    const c = op.circulo(ed.esb, op.ponto(ed.esb, { x: 0, y: -40 }), 2);
    op.padraoCircularEsboco(ed.esb, [c.id], { centro: { x: 0, y: 0 }, n: 4, angulo: 360, igual: true, centroId: "origem" });
    ed.resolver(true);
  });
  await ed(() => window.__cad.editor().definirFerramenta("selecionar"));
  await duploCaneta([2, 40]); // cópia a 180° (contorno à direita do centro em (0; 40))
  st = await ed(() => ({ ferr: window.__cad.editor().ferramenta, n: window.__cad.editor().padraoCirc.n }));
  ok("circular: duplo toque reabre com N = 4", st.ferr === "padraoCircularEsboco" && st.n === 4, JSON.stringify(st));
  await campo("Nº de instâncias", 6);
  await okFerr();
  e = await esb();
  const peq = circulos(e).filter((c) => perto(c.r, 2));
  ok("circular: 6 instâncias a 40 mm do centro", peq.length === 6 && peq.every((c) => perto(Math.hypot(c.x, c.y), 40)), JSON.stringify(peq));
  ok("circular: sem conflito", await ed(() => window.__cad.editor().estado.conflitantes.length === 0));
  if (PASTA) await p.screenshot({ path: `${PASTA}/3-circular-seis.png` });

  ok("sem erro de JavaScript", errosJs.length === 0, errosJs.join(" | "));
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro do padrão editável: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
