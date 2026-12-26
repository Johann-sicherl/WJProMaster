// Roteiro da Aeronave ligada ao app (A8b, docs/funcional/aeronave.md §6), no tablet (1280×800, dedo), no celular
// (390×844) e um passo no computador: Toolbox → aeronave convencional sem teclado físico, posição por número e variável
// global, cauda com e sem confirmação, 2ª fuselagem, olho, carenagem automática, abrir parte e voltar, ↶, ✕, ✓, um
// Ctrl+Z, salvar e reabrir.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-aeronave-toolbox.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };

async function abrir(b, dispositivo, viewport) {
  const toque = dispositivo !== "computador";
  const ctx = await b.newContext({ viewport, hasTouch: toque, isMobile: toque, deviceScaleFactor: PASTA && toque ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => ok(`[${dispositivo}] erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && ok(`[${dispositivo}] erro no console: ${m.text().slice(0, 200)}`, false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, dispositivo);
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForTimeout(3000);
  await pronto(p);
  return { ctx, p };
}

async function pronto(p) {
  await p.waitForTimeout(500);
  for (let i = 0; i < 400; i++) { if (!(await p.evaluate(() => window.__cad.kernel().ocupado))) break; await p.waitForTimeout(150); }
  await p.waitForTimeout(400);
}

const doc = (p) => p.evaluate(() => window.__cad.doc());
const doTipo = async (p, t) => (await doc(p)).features.filter((f) => f.tipo === t);
const volume = async (p) => parseFloat(((await p.locator("#st-volume").innerText().catch(() => "")) || "0").replace(/^\D+/, "").replace(/\./g, "").replace(",", ".")) || 0;
const nomes = async (p) => (await doc(p)).features.map((f) => f.nome).join(",");

function comandos(p, toque) {
  const painel = p.locator("#painel-comando");
  const tocar = async (l) => { await l.scrollIntoViewIfNeeded(); await (toque ? l.tap() : l.click()); await pronto(p); };
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first();
  return {
    painel,
    tocar,
    botao: (nome) => tocar(painel.getByRole("button", { name: nome, exact: true }).first()),
    ok: () => tocar(painel.locator(".pc-ok")),
    cancelar: () => tocar(painel.locator(".pc-cancelar")),
    desfazer: () => tocar(p.locator("#btn-desfazer")),
    digitar: async (rot, v) => { const i = campo(rot).locator("input").first(); await i.scrollIntoViewIfNeeded(); await i.fill(String(v)); await i.dispatchEvent("change"); await pronto(p); },
    valor: (rot) => campo(rot).locator("input").first().inputValue(),
    escolher: async (rot, v) => { await campo(rot).locator("select").first().selectOption(v); await pronto(p); },
    titulo: async () => ((await painel.isVisible()) ? (await painel.locator(".pc-titulo").innerText()) : ""),
    toolbox: async () => {
      await tocar(p.getByRole("tab", { name: "Toolbox" }).or(p.locator("button", { hasText: /^Toolbox$/ })).first());
      await tocar(p.locator("button", { hasText: /^Aeronave$/ }).first());
    },
    parte: (nome) => tocar(painel.locator(".aer-nome", { hasText: new RegExp(`^${nome}$`) }).first()),
    escolherParte: (nome) => tocar(painel.getByRole("button", { name: `Escolher ${nome} (posição)`, exact: true })),
    pergunta: async (resposta) => { await tocar(p.locator(`.wjc-pergunta [data-r="${resposta}"]`)); },
    temPergunta: () => p.locator(".wjc-pergunta").count(),
  };
}

async function menores(p, seletor) {
  return p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent && !e.disabled)
    .map((e) => [(e.getAttribute("aria-label") || e.textContent || e.type || e.tagName).trim().slice(0, 30), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)])
    .filter(([, w, h]) => w > 0 && Math.min(w, h) < 44), seletor);
}

async function tablet(b) {
  const { ctx, p } = await abrir(b, "tablet", { width: 1280, height: 800 });
  const c = comandos(p, true);
  const captura = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/tablet-${nome}.png` }); };

  // ---------- do Toolbox à aeronave ----------
  const t0 = Date.now();
  await c.toolbox();
  ok("o botão Aeronave abre o painel do grupo", (await c.titulo()) === "Aeronave");
  ok("com ponto de partida escolhível", await c.painel.getByRole("button", { name: "Criar as partes do ponto de partida" }).isVisible());
  await captura("1-inicio");
  await c.ok();
  ok("✓ sem partes não fecha", (await c.titulo()) === "Aeronave");
  await c.botao("Criar as partes do ponto de partida");
  console.log(`     tempo do toque no Toolbox à aeronave pronta: ${((Date.now() - t0) / 1000).toFixed(1)} s (com as esperas do roteiro)`);
  let fs = (await doc(p)).features;
  const tipos = () => fs.map((f) => f.tipo).join(",");
  ok("grupo, fuselagem, asa, duas caudas e carenagens", fs.filter((f) => f.tipo === "asa").length === 3 && fs.filter((f) => f.tipo === "fuselagem").length === 1 && fs.filter((f) => f.tipo === "carenagem").length >= 1, tipos());
  const v0 = await volume(p);
  ok("as partes aparecem no viewport", v0 > 0, `${v0} cm³`);
  await captura("2-criada");
  const small = await menores(p, "#painel-comando button, #painel-comando select, #painel-comando input:not([type=checkbox])");
  ok("alvos do painel ≥ 44 px", !small.length, JSON.stringify(small));
  await c.painel.evaluate((e) => (e.parentElement.scrollTop = e.scrollHeight));
  await captura("3-fim-do-painel");

  // ---------- posição por número, ↶ e variável ----------
  const asaP = () => doTipo(p, "asa").then((l) => l.find((a) => a.papel === "asa"));
  const x0 = (await asaP()).pose.x;
  await c.escolherParte("Asa");
  await captura("4-asa-escolhida");
  await c.painel.locator("label.campo", { hasText: /^\s*X / }).first().scrollIntoViewIfNeeded();
  const antes = await c.painel.evaluate((e) => e.parentElement.scrollTop);
  await c.digitar("X ", x0 + 40);
  ok("X por número move a asa", (await asaP()).pose.x === x0 + 40, `${x0} → ${(await asaP()).pose.x}`);
  ok("o painel mantém a rolagem", Math.abs((await c.painel.evaluate((e) => e.parentElement.scrollTop)) - antes) < 80 && antes > 0, `${antes}`);
  await c.desfazer();
  ok("↶ desfaz só o movimento, com o painel aberto", (await asaP()).pose.x === x0 && (await c.titulo()) === "Aeronave");
  await p.evaluate(() => { const d = window.__cad.doc(); d.variaveis = [...(d.variaveis ?? []), { nome: "PosAsa", expr: "150" }]; });
  await c.digitar("X ", "=PosAsa");
  let d = await doc(p);
  ok("X com variável global", (await asaP()).pose.x === 150 && Object.entries(d.equacoes ?? {}).some(([k, v]) => k === `${d.features.find((f) => f.papel === "asa").id}.pose.x` && v === "=PosAsa"), JSON.stringify(d.equacoes));

  // ---------- abrir parte e voltar ----------
  await c.parte("Fuselagem");
  ok("tocar na parte abre o painel dela", (await c.titulo()) === "Fuselagem", await c.titulo());
  await c.ok();
  ok("✓ da parte volta à aeronave", (await c.titulo()) === "Aeronave");
  const inc = async () => (await asaP()).incidencia;
  await c.parte("Asa");
  const i0 = await inc();
  await c.digitar("Incidência", 3);
  await c.cancelar();
  ok("✕ da parte desfaz e volta à aeronave", (await c.titulo()) === "Aeronave" && (await inc()) === i0, `${await inc()}`);
  await c.parte("Asa");
  await c.digitar("Incidência", 2);
  await c.ok();
  ok("✓ da parte mantém", (await inc()) === 2);
  await c.desfazer();
  ok("↶ no painel da aeronave desfaz a edição da parte", (await inc()) === i0);

  // ---------- 2ª fuselagem, olho ----------
  await c.botao("Acrescentar uma fuselagem");
  ok("2ª fuselagem", (await doTipo(p, "fuselagem")).length === 2);
  const v2 = await volume(p);
  await c.botao("Ocultar (suprimir) Fuselagem 2");
  ok("olho esconde a parte", (await doTipo(p, "fuselagem"))[1].suprimida && (await volume(p)) < v2, `${v2} → ${await volume(p)}`);
  await c.botao("Mostrar Fuselagem 2");
  ok("olho mostra de novo", !(await doTipo(p, "fuselagem"))[1].suprimida);
  await captura("5-duas-fuselagens");

  // ---------- cauda ----------
  const antesCauda = await nomes(p);
  await c.escolher("Tipo de cauda", "v");
  ok("escolher o tipo não muda nada", (await nomes(p)) === antesCauda);
  await c.botao("Trocar o tipo de cauda");
  ok("trocar a cauda pergunta antes", (await c.temPergunta()) === 1);
  await captura("6-confirmar");
  await c.pergunta("manter");
  ok("Manter como está não muda nada", (await nomes(p)) === antesCauda);
  await c.botao("Trocar o tipo de cauda");
  await c.pergunta("trocar");
  fs = (await doc(p)).features;
  ok("cauda em V trocada", fs.some((f) => f.papel === "v") && !fs.some((f) => f.papel === "deriva" || f.papel === "estabilizador"), await nomes(p));
  ok("as carenagens apontam para partes que existem", fs.filter((f) => f.tipo === "carenagem").every((k) => fs.some((f) => f.id === k.asa) && fs.some((f) => f.id === k.fuselagem)));

  // ---------- ✓ é um passo só; Ctrl+Z ----------
  await c.ok();
  ok("✓ fecha", !(await c.painel.isVisible()));
  await captura("7-arvore");
  const pronta = await nomes(p);
  await c.desfazer();
  ok("um ↶ depois do ✓ tira a aeronave inteira", (await doc(p)).features.length === 0, await nomes(p));
  await p.keyboard.press("Control+y");
  await pronto(p);
  ok("refazer devolve", (await nomes(p)) === pronta);

  // ---------- árvore: grupo e carenagem; ✕ de aeronave existente ----------
  const item = (re) => p.locator("#arvore li .item-texto strong", { hasText: re }).first();
  const duploToque = async (l) => {
    const r = await l.boundingBox();
    await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await p.waitForTimeout(120);
    await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await pronto(p);
  };
  await duploToque(item(/^Carenagem1/));
  ok("duplo toque na carenagem abre o painel dela", (await c.titulo()) === "Carenagem", await c.titulo());
  await captura("8-carenagem");
  const car1 = async () => (await doTipo(p, "carenagem")).find((f) => f.nome === "Carenagem1");
  const usado = await c.painel.innerText().then((t) => /raio ([\d,]+) mm e cauda ([\d,]+) mm/.exec(t)?.slice(1).map((v) => Number(v.replace(",", "."))));
  const vAuto = await volume(p);
  await c.tocar(c.painel.locator(".interruptor", { hasText: "Tamanho automático" }));
  const k = await car1();
  ok("desligar o tamanho automático parte dos valores em uso", !!usado && !k.automatica && Math.abs(k.raio - usado[0]) < 0.1 && Math.abs(k.cauda - usado[1]) < 0.1 && Math.abs((await volume(p)) - vAuto) < 1, `${usado} → ${k.raio}, ${k.cauda}`);
  await p.evaluate(() => { window.__cad.doc().variaveis.push({ nome: "RaioCar", expr: "12" }); });
  await c.digitar("Raio", "=RaioCar");
  ok("variável global no raio da carenagem", (await car1()).raio === 12 && (await doc(p)).equacoes?.[`${k.id}.raio`] === "=RaioCar", JSON.stringify((await doc(p)).equacoes));
  await c.cancelar();
  const antesX = JSON.stringify((await doc(p)).features);
  await duploToque(item(/^Aeronave1/));
  ok("duplo toque no grupo abre o painel dele", (await c.titulo()) === "Aeronave", await c.titulo());
  await c.parte("Asa");
  await c.digitar("Incidência", 4);
  await c.ok();
  await c.botao("Acrescentar uma asa");
  await c.cancelar();
  ok("✕ de aeronave existente devolve tudo, inclusive a parte editada", JSON.stringify((await doc(p)).features) === antesX);

  // ---------- excluir a carenagem automática ----------
  await item(/^Carenagem1/).tap();
  await p.waitForTimeout(600);
  await p.getByRole("button", { name: /Excluir/ }).first().tap();
  await p.locator('.dialogo-excluir [data-b="ok"]').tap();
  await pronto(p);
  const car = (await doTipo(p, "carenagem")).find((f) => f.nome === "Carenagem1");
  ok("excluir carenagem automática só a suprime (não volta)", car?.suprimida === true);
  await c.desfazer();

  // ---------- ✕ de aeronave nova ----------
  const n = (await doc(p)).features.length;
  await c.toolbox();
  await c.botao("Criar as partes do ponto de partida");
  ok("segunda aeronave criada", (await doc(p)).features.length > n);
  await c.cancelar();
  ok("✕ de aeronave nova não deixa nada", (await doc(p)).features.length === n);

  // ---------- salvar e reabrir ----------
  const salvo = await p.evaluate(() => JSON.stringify(window.__cad.doc()));
  const vf = await volume(p);
  await p.evaluate((s) => window.__cad.abrir(JSON.parse(s)), salvo);
  await pronto(p);
  ok("reaberto: mesmo documento e mesmo volume", (await p.evaluate(() => JSON.stringify(window.__cad.doc()))) === salvo && (await volume(p)) === vf, `${vf} cm³`);
  await captura("9-reaberto");
  await ctx.close();
}

async function celular(b) {
  const { ctx, p } = await abrir(b, "celular", { width: 390, height: 844 });
  const c = comandos(p, true);
  await c.toolbox();
  ok("[celular] painel aberto na gaveta", (await c.titulo()) === "Aeronave" && (await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta"))));
  await c.botao("Criar as partes do ponto de partida");
  ok("[celular] aeronave criada, gaveta aberta", (await doTipo(p, "asa")).length === 3 && (await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta"))));
  if (PASTA) await p.screenshot({ path: `${PASTA}/celular-1.png` });
  await c.parte("Asa");
  await c.ok();
  ok("[celular] abrir parte e voltar", (await c.titulo()) === "Aeronave");
  await c.ok();
  ok("[celular] ✓", !(await c.painel.isVisible()));
  if (PASTA) await p.screenshot({ path: `${PASTA}/celular-2.png` });
  await ctx.close();
}

async function computador(b) {
  const { ctx, p } = await abrir(b, "computador", { width: 1366, height: 768 });
  const c = comandos(p, false);
  await c.toolbox();
  await c.botao("Criar as partes do ponto de partida");
  await c.botao("Trocar o tipo de cauda");
  ok("[computador] mesma cauda: sem pergunta", (await c.temPergunta()) === 0);
  await c.escolher("Tipo de cauda", "t");
  await c.botao("Trocar o tipo de cauda");
  if (await c.temPergunta()) { await p.keyboard.press("Escape"); await pronto(p); }
  ok("[computador] Esc na pergunta mantém o painel", (await c.titulo()) === "Aeronave");
  await p.keyboard.press("Enter");
  await pronto(p);
  ok("[computador] Enter confirma a aeronave", !(await c.painel.isVisible()) && (await doTipo(p, "aeronave")).length === 1);
  await p.keyboard.press("Control+z");
  await pronto(p);
  ok("[computador] um Ctrl+Z tira a aeronave", (await doc(p)).features.length === 0);
  if (PASTA) await p.screenshot({ path: `${PASTA}/computador.png` });
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  for (const f of (process.env.SO ? [{ tablet, celular, computador }[process.env.SO]] : [tablet, celular, computador])) {
    try { await f(b); } catch (e) { ok(`[${f.name}] roteiro parou: ${e.message.split("\n").slice(0, 3).join(" ")}`, false); }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
})();
