// Roteiro das duas correções de 28/12/2026 na Aeronave: comprimento e diâmetro da revolução na proporção do perfil, e
// excluir cada tipo de parte pela lista (botão, toque longo ou botão direito, Delete), com ↶, ✕, salvar e reabrir.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-excluir-proporcao.cjs <tablet|celular|computador> [pasta]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const D = process.argv[2] ?? "tablet", PASTA = process.argv[3], TOQUE = D !== "computador";
const TELA = { tablet: { width: 1280, height: 800 }, celular: { width: 390, height: 844 }, computador: { width: 1366, height: 768 } }[D];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} [${D}] ${n}${x ? ` (${x})` : ""}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: TELA, hasTouch: TOQUE, isMobile: TOQUE, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => ok(`erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && ok(`erro no console: ${m.text().slice(0, 200)}`, false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, D);
  const pronto = async () => {
    await p.waitForTimeout(350);
    await p.waitForFunction(() => !window.__cad.kernel().ocupado, null, { timeout: 60000, polling: 100 });
    await p.waitForTimeout(250);
  };
  const foto = async (n) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${D}-${n}.png` }); };
  const doc = () => p.evaluate(() => window.__cad.doc());
  const nomes = async () => (await doc()).features.map((f) => f.nome).join(",");
  const painel = p.locator("#painel-comando");
  const tocar = async (l) => { await l.scrollIntoViewIfNeeded(); await (TOQUE ? l.tap() : l.click()); await pronto(); };
  const botao = (nome) => tocar(painel.getByRole("button", { name: nome, exact: true }).first());
  const desfazer = () => tocar(p.locator("#btn-desfazer"));
  const responder = (r) => tocar(p.locator(`.wjc-pergunta [data-r="${r}"]`));
  const pergunta = () => p.locator(".wjc-pergunta").innerText();
  const recusas = async () => (await painel.locator(".prop-erro, .aer-aviso:not([hidden])").allInnerTexts()).filter((t) => t.trim());

  await p.goto(`${URL_CAD}#novo`);
  await p.waitForFunction(() => window.__cad, null, { timeout: 60000 });
  await p.waitForTimeout(2000);
  await pronto();

  // ---------- 1. proporção ----------
  /** abre uma peça com uma fuselagem por revolução, e o painel dela */
  const abrirRevolucao = async (naca, comprimento, diametro) => {
    await p.evaluate(async ([naca, comprimento, diametro]) => {
      const { perfilNaca } = await import("/src/aerofolios/perfil.ts"), m = await import("/src/model.ts");
      const d = m.documentoVazio();
      d.features.push({ ...m.novaFeature("aeronave", 1), id: "g1" }, { ...m.novaFeature("fuselagem", 1), id: "f1", aeronave: "g1", modo: "revolucao", perfil: perfilNaca(naca), comprimento, diametro });
      window.__cad.abrir(d);
    }, [naca, comprimento, diametro]);
    await pronto();
    await abrirItem(/^Aeronave1/);
    await tocar(painel.locator(".aer-nome").first());
  };
  const abrirItem = async (re) => {
    if (D === "celular" && !(await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta")))) await tocar(p.locator("#btn-lateral, .btn-lateral, [title*='rvore']").first());
    const l = p.locator("#arvore li .item-texto strong", { hasText: re }).first();
    await l.scrollIntoViewIfNeeded();
    const r = await l.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (TOQUE) { await p.touchscreen.tap(x, y); await p.waitForTimeout(120); await p.touchscreen.tap(x, y); } else await p.mouse.dblclick(x, y);
    await pronto();
  };
  const fus = async () => (await doc()).features.find((f) => f.tipo === "fuselagem");
  const medidas = async () => { const f = await fus(); return `${f.comprimento}x${f.diametro}`; };
  const campo = (cam) => painel.locator(`input[data-cam="${cam}"]`);
  const digitar = async (cam, v) => { await campo(cam).scrollIntoViewIfNeeded(); await campo(cam).fill(String(v)); await campo(cam).dispatchEvent("change"); await pronto(); };

  await abrirRevolucao("0010", 1000, 100);
  await campo("comprimento").scrollIntoViewIfNeeded();
  await campo("comprimento").fill("800");
  ok("digitando 800, o diâmetro na tela já é 80", (await campo("diametro").inputValue()) === "80", await campo("diametro").inputValue());
  await campo("comprimento").dispatchEvent("change"); await pronto();
  ok("perfil de 10 %: 1000 → 800 dá diâmetro 80", (await medidas()) === "800x80", await medidas());
  await foto("1-proporcao");
  await desfazer();
  ok("↶ devolve os dois juntos", (await medidas()) === "1000x100", await medidas());
  await digitar("diametro", 80);
  ok("diâmetro 100 → 80 dá comprimento 800", (await medidas()) === "800x80", await medidas());
  const linha = (cam) => painel.locator("label.campo", { has: p.locator(`input[data-cam="${cam}"]`) });
  await tocar(linha("comprimento").locator(".num button", { hasText: "+" }).first());
  ok("botão + do comprimento", (await medidas()) === "810x81", await medidas());
  await tocar(linha("diametro").locator(".num button", { hasText: "−" }).first());
  ok("botão − do diâmetro", (await medidas()) === "760x76", await medidas());
  await tocar(painel.locator(".interruptor", { hasText: "Manter a proporção do perfil" }));
  await digitar("comprimento", 1000);
  ok("caixa desligada: diâmetro livre", (await medidas()) === "1000x76", await medidas());
  await tocar(painel.locator(".interruptor", { hasText: "Manter a proporção do perfil" }));
  ok("caixa ligada de novo: diâmetro na proporção", (await medidas()) === "1000x100", await medidas());
  await p.evaluate(() => { window.__cad.doc().variaveis = [{ nome: "Diam", expr: "100" }, { nome: "Comp", expr: "1000" }]; });
  await digitar("diametro", "=Diam");
  await digitar("comprimento", 900);
  ok("diâmetro com variável: fica, com a fórmula, e o painel explica", (await medidas()) === "900x100" && (await doc()).equacoes["f1.diametro"] === "=Diam" && /segue “Diam”/.test(await painel.innerText()));
  await foto("2-formula");
  await tocar(linha("diametro").locator(".campo-desv"));
  await digitar("comprimento", "=Comp");
  await digitar("comprimento", 700);
  ok("comprimento ligado a variável: muda a global e o diâmetro vai junto", (await medidas()) === "700x70" && (await doc()).variaveis[1].expr === "700", await medidas());

  await abrirRevolucao("0009", 800, 64);
  ok("arquivo antigo 800 × 64 abre igual", (await medidas()) === "800x64" && /Agora está em 8 %/.test(await painel.innerText()), await medidas());
  await campo("comprimento").scrollIntoViewIfNeeded();
  await foto("3-antigo");
  await tocar(painel.locator(".pc-ok"));
  await tocar(painel.locator(".pc-ok"));
  ok("✓ sem editar: continua 800 × 64", (await medidas()) === "800x64");

  // ---------- 2. excluir ----------
  await p.evaluate(async () => {
    const m = await import("/src/model.ts"), { partesDoModelo } = await import("/src/aeronave/modelos.ts"), e = await import("/src/aeronave/edicao.ts");
    const d = m.documentoVazio();
    d.features.push({ ...m.novaFeature("aeronave", 1), id: "g1" });
    e.acrescentarPartes(d, "g1", partesDoModelo("doisBooms"));
    e.completarCarenagens(d, () => []);
    window.__cad.abrir(d);
  });
  await pronto();
  await abrirItem(/^Aeronave1/);
  const todas = await nomes(), inicial = JSON.stringify((await doc()).features);
  console.log(`     partes: ${todas}`);
  const lixeiras = painel.locator('.aer-parte button[aria-label^="Excluir "]');
  await lixeiras.nth(3).evaluate((e) => e.scrollIntoView({ block: "center" }));
  const cx = await painel.locator(".aer-parte button").evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
  if (TOQUE) ok("alvos da lista ≥ 44 px", Math.min(...cx) >= 44, `${Math.min(...cx)}`);
  const cortados = await painel.locator(".aer-nome span").evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().height > 34).map((e) => e.textContent));
  ok("nomes inteiros na lista", !cortados.length, cortados.join());
  await foto("4-lista");
  for (const nome of todas.split(",").slice(1)) {
    await botao(`Excluir ${nome}`);
    const t = await pergunta();
    if (nome === "Asa") await foto("5-pergunta");
    await responder("excluir");
    const depois = await nomes(), ruins = await recusas();
    const junto = /Junto com .* sa(?:i|em): (.*)\./.exec(t)?.[1].split(", ") ?? [];
    const esperado = todas.split(",").filter((n) => n !== nome && !junto.includes(n)).join();
    ok(`excluir ${nome}: sai com ${junto.join(", ") || "nada"} e sem erro`, depois === esperado && !ruins.length, `${depois} ${ruins.join(" | ")}`);
    await desfazer();
    ok(`↶ devolve ${nome}`, JSON.stringify((await doc()).features) === inicial);
  }

  // menu: toque longo ou botão direito
  const daAsa = painel.locator(".aer-parte", { has: p.getByRole("button", { name: "Abrir o painel de Asa", exact: true }) });
  await daAsa.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const r = await daAsa.locator(".aer-nome").boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (TOQUE) {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await p.waitForTimeout(900);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else await p.mouse.click(x, y, { button: "right" });
  await p.waitForTimeout(400);
  await foto("6-menu");
  ok("menu da parte aberto, sem abrir o painel dela", (await p.locator(".popover").innerText()).includes("Excluir…") && (await painel.locator(".pc-titulo").innerText()) === "Aeronave");
  if (TOQUE) ok("alvos do menu ≥ 44 px", Math.min(...(await p.locator(".popover button").evaluateAll((l) => l.map((e) => e.getBoundingClientRect().height)))) >= 44);
  await tocar(p.locator(".popover button", { hasText: "Excluir…" }));
  await responder("manter");
  ok("Cancelar não muda nada", (await nomes()) === todas);

  // Delete com a parte escolhida; Esc e Enter na pergunta
  await botao("Escolher Asa (posição)");
  await p.keyboard.press("Delete");
  await p.waitForTimeout(300);
  ok("Delete pergunta", /Excluir Asa/.test(await pergunta()));
  await p.keyboard.press("Escape"); await pronto();
  ok("Esc fecha só a pergunta", (await p.locator(".wjc-pergunta").count()) === 0 && (await painel.isVisible()) && (await nomes()) === todas);
  await p.keyboard.press("Delete"); await p.waitForTimeout(300);
  await p.keyboard.press("Enter"); await pronto();
  ok("Enter na pergunta exclui e o painel continua aberto", !(await nomes()).split(",").includes("Asa") && (await painel.isVisible()), await nomes());
  await tocar(painel.locator(".pc-cancelar"));
  ok("✕ do painel cancela a exclusão", JSON.stringify((await doc()).features) === inicial);

  // carenagem: não volta com outra edição, volta pelo botão; salvar e reabrir
  await abrirItem(/^Aeronave1/);
  const car = todas.split(",").find((n) => /^Carenagem/.test(n));
  await botao(`Excluir ${car}`); await responder("excluir");
  await botao("Escolher Asa (posição)");
  await digitar("parte.pose.y", 1);
  ok("carenagem excluída não volta ao mover a asa", !(await nomes()).split(",").includes(car), await nomes());
  await tocar(painel.locator(".pc-ok"));
  const salvo = JSON.stringify(await doc());
  await p.evaluate((s) => window.__cad.abrir(JSON.parse(s)), salvo); await pronto();
  ok("salvo e reaberto: igual, sem a carenagem", JSON.stringify((await doc()).features) === JSON.stringify(JSON.parse(salvo).features));
  await abrirItem(/^Aeronave1/);
  await botao("Recriar as excluídas (1)");
  ok("Recriar as excluídas traz de volta", (await doc()).features.filter((f) => f.tipo === "carenagem").length === todas.split(",").filter((n) => /^Carenagem/.test(n)).length, await nomes());

  // até a última
  for (let i = 0; i < 12 && (await lixeiras.count()); i++) {
    await tocar(lixeiras.last());
    if ((await lixeiras.count()) === 1) ok("a última parte avisa que a Aeronave fica vazia", /última parte/.test(await pergunta()));
    await responder("excluir");
  }
  ok("sem partes: fica o grupo e o ponto de partida", (await nomes()) === "Aeronave1" && /Nenhuma parte ainda/.test(await painel.innerText()));
  await foto("7-vazia");
  await tocar(painel.locator(".pc-ok"));
  ok("✓ na Aeronave vazia fecha sem erro", !(await painel.isVisible()) && !(await p.locator("#arvore .com-erro").count()));
  await b.close();
  console.log(`${total - falhas}/${total} ok [${D}]`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(`FALHA [${D}]`, e.message); process.exit(1); });
