// Roteiro da Estrutura ligada ao app (E6b-2, docs/funcional/estrutura-aeronave.md §10.9), com o Worker de verdade, no
// tablet (1280×800, dedo), no celular (390×844) e no computador: criar pelo Toolbox, gerar com progresso e Cancelar,
// parede e impressora, ↶ dentro e fora do painel, forma externa, corpos recusados, parte mudada, salvar e reabrir.
//   pnpm dev --port 5199 e depois: SO=tablet node scripts/roteiro-estrutura.cjs [pasta-das-capturas]
// SO= tablet | arvore (segunda metade do tablet) | celular | computador (vazio: todos ao mesmo tempo).
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };

async function pronto(p) {
  await p.waitForTimeout(350);
  await p.waitForFunction(() => { const c = window.__cad; return !c.kernel().ocupado && !c.gerando(); }, null, { timeout: 120000, polling: 100 });
  await p.waitForTimeout(200);
}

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
  await p.waitForFunction(() => window.__cad?.kernel().ms !== null, null, { timeout: 60000 });
  await pronto(p);
  const painel = p.locator("#painel-comando");
  const tocar = async (l, esperar = true) => { await l.scrollIntoViewIfNeeded(); await (toque ? l.tap() : l.click()); if (esperar) await pronto(p); };
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first();
  const c = {
    p, painel, tocar, toque,
    captura: async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${dispositivo}-${nome}.png` }); },
    doc: () => p.evaluate(() => window.__cad.doc()),
    est: async () => (await c.doc()).features.find((f) => f.tipo === "estrutura"),
    res: async () => { const e = await c.est(); return e && p.evaluate((id) => window.__cad.estruturas()[id], e.id); },
    corpos: () => p.evaluate(() => window.__cad.corpos()),
    escondidos: async () => (await c.corpos()).filter((x) => !x.malha && x.escondido).length,
    titulo: async () => ((await painel.isVisible()) ? painel.locator(".pc-titulo").innerText() : ""),
    botao: (nome, esperar) => tocar(painel.getByRole("button", { name: nome, exact: true }).first(), esperar),
    tem: (nome) => painel.getByRole("button", { name: nome, exact: true }).count(),
    ok: () => tocar(painel.locator(".pc-ok")),
    cancelar: () => tocar(painel.locator(".pc-cancelar")),
    desfazer: () => tocar(p.locator("#btn-desfazer")),
    escolher: async (rot, v) => { await campo(rot).locator("select").first().selectOption(v); await pronto(p); },
    digitar: async (rot, v) => { const i = campo(rot).locator("input").first(); await i.scrollIntoViewIfNeeded(); await i.fill(String(v)); await i.dispatchEvent("change"); await pronto(p); },
    aviso: () => p.locator("#aviso").innerText(),
    toolbox: async (item) => {
      await tocar(p.getByRole("tab", { name: "Toolbox" }).first());
      if (!item) return tocar(p.locator("button", { hasText: /^Aeronave$/ }).first());
      await tocar(p.getByRole("button", { name: "Aeronave: outras opções" }));
      await tocar(p.locator(".popover button", { hasText: item }).first());
    },
    aeronave: async () => { await c.toolbox(); await c.botao("Criar as partes do ponto de partida"); await c.ok(); },
    item: (re) => p.locator("#arvore li .item-texto strong", { hasText: re }).first(),
    duplo: async (l) => {
      await l.scrollIntoViewIfNeeded();
      if (!toque) { await l.dblclick(); return pronto(p); }
      const r = await l.boundingBox();
      for (let i = 0; i < 2; i++) { await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(110); }
      await pronto(p);
    },
    menores: () => p.evaluate(() => [...document.querySelectorAll("#painel-comando button, #painel-comando select, #painel-comando input:not([type=checkbox]), #painel-comando summary")].filter((e) => e.offsetParent)
      .map((e) => [(e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)])
      .filter(([, w, h]) => w > 0 && Math.min(w, h) < 44)),
  };
  return { ctx, p, c };
}

async function tablet(b) {
  const { ctx, p, c } = await abrir(b, "tablet", { width: 1280, height: 800 });
  await c.toolbox("Estrutura para impressão");
  ok("sem aeronave: diz o que falta e não cria nada", /precisa de uma Aeronave/.test(await c.aviso()) && !(await c.est()));
  await c.aeronave();

  // ---------- criar, gerar, cancelar ----------
  await c.toolbox("Estrutura para impressão");
  ok("abre o painel da Estrutura", (await c.titulo()) === "Estrutura" && (await c.painel.innerText()).includes("Não é cálculo estrutural"));
  ok("de fábrica: 1 filete, casca, ligada à aeronave", await c.est().then(async (e) => e.paredes === 1 && e.tipoEstrutura === "casca" && e.aeronave === (await c.doc()).features.find((f) => f.tipo === "aeronave").id));
  await c.captura("1-painel");
  await c.botao("Gerar estrutura", false);
  await p.waitForFunction(() => /\(1 de \d\)/.test(document.querySelector(".est-progresso p")?.textContent ?? ""));
  await c.captura("2-progresso");
  const t0 = Date.now();
  await p.getByRole("button", { name: "Cancelar a geração" }).tap();
  await pronto(p);
  let r = await c.res();
  ok("Cancelar no meio: nada pela metade, o painel volta a oferecer a geração", r.partes.some((x) => x.estado === "naoGerada") && /cancelada/i.test(await c.aviso()) && (await c.tem("Gerar estrutura")) + (await c.tem("Atualizar estrutura")) === 1, `${Date.now() - t0} ms, ${r.partes.map((x) => x.estado)}`);
  const t1 = Date.now();
  await c.painel.locator(".est-gerar").tap();
  await pronto(p);
  r = await c.res();
  const pecas = r.partes.flatMap((x) => x.pecas);
  ok("todas as partes prontas", r.estado === "pronta" && r.partes.length >= 3 && r.partes.every((x) => x.estado === "pronta") && pecas.every((x) => !x.erro), `${((Date.now() - t1) / 1000).toFixed(1)} s, ${pecas.length} peças, ${r.massa.toFixed(0)} g`);
  ok("em dia: o botão desliga", await c.painel.locator(".est-gerar").isDisabled());
  let cs = await c.corpos();
  ok("as peças são corpos da vista", cs.filter((x) => x.malha).length === pecas.length, `${cs.length} corpos`);
  ok("asa, fuselagem e cauda saem da frente", (await c.escondidos()) === r.partes.length, cs.filter((x) => x.escondido).map((x) => x.nome).join());
  await c.captura("3-gerada");
  await c.painel.locator("summary").first().tap();
  ok("tocar numa parte lista as peças com medidas e massa", /\d+ × \d+ mm na mesa, \d+ mm de altura · [\d,]+ g/.test(await c.painel.locator(".est-peca").first().innerText()), (await c.painel.locator(".est-peca").first().innerText()).replace(/\n/g, " "));
  await c.tocar(c.painel.locator(".pc-caixa-titulo, .pc-caixa button, .pc-caixa h3", { hasText: "Mais opções" }).first());
  const pequenos = await c.menores();
  ok("alvos do painel ≥ 44 px, com tudo aberto", !pequenos.length, JSON.stringify(pequenos));
  await c.painel.evaluate((e) => (e.parentElement.scrollTop = e.scrollHeight));
  await c.captura("4-partes");
  await c.botao("Mostrar a forma externa");
  ok("Mostrar a forma externa devolve as formas", (await c.escondidos()) === 0);
  await c.captura("5-forma-e-casca");
  await c.botao("Ocultar a forma externa");

  // ---------- editar e ↶ no painel ----------
  await c.escolher("Parede", "2");
  r = await c.res();
  ok("mudar a parede: desatualizada, a casca some e a forma volta", (await c.est()).paredes === 2 && r.partes.every((x) => x.estado === "desatualizada") && !(await c.corpos()).some((x) => x.malha) && (await c.escondidos()) === 0 && (await c.tem("Atualizar estrutura")) === 1);
  await c.desfazer();
  ok("↶ no painel devolve a parede e a casca, sem recalcular", (await c.est()).paredes === 1 && (await c.res()).estado === "pronta" && (await c.titulo()) === "Estrutura");
  await c.digitar("Folga do encaixe", 0.3);
  ok("folga por número", (await c.est()).folga === 0.3);
  await c.cancelar();
  ok("✕ de estrutura que acabou de ser criada não deixa nada", !(await c.est()) && !(await c.corpos()).some((x) => x.malha) && (await c.escondidos()) === 0);

  // ---------- ✓ gera; ↶ e refazer ----------
  await c.toolbox("Estrutura para impressão");
  await c.painel.locator(".pc-ok").tap();
  await p.waitForFunction(() => /Gerando a estrutura/.test(document.querySelector("#aviso")?.textContent ?? "") && window.__cad.gerando());
  ok("✓ de uma nova gera com o painel fechado, dizendo o andamento", !(await c.painel.isVisible()));
  await c.captura("6-gerando-fechado");
  await pronto(p);
  r = await c.res();
  ok("gerada", r.estado === "pronta" && (await c.est()).suprimida === false);
  await c.desfazer();
  ok("↶ tira a estrutura e as peças, e a aeronave volta à vista", !(await c.est()) && !(await c.corpos()).some((x) => x.malha) && (await c.escondidos()) === 0);
  await c.tocar(p.locator("#btn-refazer"));
  ok("refazer devolve tudo, já calculado", (await c.res()).estado === "pronta" && (await c.corpos()).some((x) => x.malha));
  await ctx.close();
}

async function arvore(b) {
  const { ctx, p, c } = await abrir(b, "tablet", { width: 1280, height: 800 });
  await c.aeronave();
  await c.toolbox("Estrutura para impressão");
  await c.ok();
  let r = await c.res();

  // ---------- árvore e corpos ----------
  ok("a Estrutura fica dentro da Aeronave na árvore", await p.evaluate(() => { const l = [...document.querySelectorAll("#arvore li")].find((x) => /^Estrutura1/.test(x.querySelector("strong")?.textContent ?? "")); return !!l && l.classList.contains("filho"); }));
  await c.tocar(c.item(/^Corpos \(/));
  const nomes = await p.locator("#arvore li.corpo strong").allInnerTexts();
  ok("corpos com o nome da peça", nomes.some((n) => /^Asa · (esquerda|direita) 1 de \d$/.test(n)) && new Set(nomes).size === nomes.length, nomes.join(" | "));
  await c.captura("7-arvore");
  const caixa = await p.locator("#arvore li.corpo", { hasText: "Peça da estrutura" }).first().boundingBox();
  await p.locator("#arvore li.corpo", { hasText: "Peça da estrutura" }).first().dispatchEvent("contextmenu", { clientX: caixa.x + 40, clientY: caixa.y + 10 });
  const menu = await p.locator(".menu-corpo").innerText();
  ok("menu da peça: só exibição, Aparência e o recurso", /Aparência/.test(menu) && /Editar recurso/.test(menu) && !/Mover|Combinar|Excluir|Manter/.test(menu), menu.replace(/\n/g, " | "));
  await c.captura("8-menu");
  await p.locator(".menu-corpo button", { hasText: "Editar recurso" }).tap();
  await pronto(p);
  ok("Editar recurso abre o painel", (await c.titulo()) === "Estrutura");
  const antes = JSON.stringify((await c.doc()).features);
  await c.ok();
  ok("abrir e ✓ sem mudar nada não recalcula nem muda o documento", JSON.stringify((await c.doc()).features) === antes && (await c.res()).estado === "pronta");
  await c.tocar(p.getByRole("tab", { name: "Features" }).first());
  await p.evaluate(() => window.__cad.criar("mover-corpo"));
  await pronto(p);
  ok("Mover corpo aberto", /Mover/.test(await c.titulo()), await c.titulo());
  await p.evaluate(() => window.__cad.tocarCorpo(window.__cad.corpos().findIndex((x) => x.malha)));
  ok("Mover corpo recusa a peça da estrutura, com o motivo", /não aceita mover/.test(await c.aviso()) && !(await c.doc()).features.at(-1).corpos?.length);
  await c.cancelar();
  await c.duplo(c.item(/^Estrutura1/));
  ok("duplo toque na árvore abre o painel", (await c.titulo()) === "Estrutura");
  await c.cancelar();
  await c.toolbox("Estrutura para impressão");
  ok("pedir outra abre a que já existe", (await c.titulo()) === "Estrutura" && (await c.doc()).features.filter((f) => f.tipo === "estrutura").length === 1);
  await c.cancelar();

  // ---------- mudar a aeronave ----------
  await c.duplo(c.item(/^Aeronave1/));
  ok("a Estrutura não aparece como parte no painel da Aeronave", !(await c.painel.locator(".aer-nome").allInnerTexts()).some((n) => /Estrutura/.test(n)));
  await c.tocar(c.painel.locator(".aer-nome", { hasText: /^Asa$/ }).first());
  await c.digitar("Incidência", 3);
  await c.ok();
  await c.ok();
  r = await c.res();
  ok("mudou a asa: só ela fica desatualizada, e nada se refaz sozinho", r.partes.filter((x) => x.estado === "desatualizada").map((x) => x.nome).join() === "Asa" && r.partes.filter((x) => x.estado === "pronta").length === r.partes.length - 1, r.partes.map((x) => `${x.nome}: ${x.estado}`).join());
  await c.captura("9-desatualizada");
  await c.tocar(c.item(/^Estrutura1/));
  await p.getByRole("button", { name: "Atualizar estrutura" }).first().tap();
  await pronto(p);
  ok("Atualizar estrutura pela barra do recurso", (await c.res()).estado === "pronta");

  // ---------- salvar e reabrir ----------
  const salvo = await p.evaluate(() => JSON.stringify(window.__cad.doc()));
  await p.evaluate((s) => window.__cad.abrir(JSON.parse(s)), salvo);
  await pronto(p);
  r = await c.res();
  ok("reaberta: o recurso igual, a gerar de novo, com aviso", (await p.evaluate(() => JSON.stringify(window.__cad.doc()))) === salvo && r.estado === "naoGerada" && !(await c.corpos()).some((x) => x.malha) && (await c.escondidos()) === 0);
  await c.duplo(c.item(/^Estrutura1/));
  await c.botao("Gerar estrutura");
  ok("gerada de novo", (await c.res()).estado === "pronta");
  await c.captura("10-reaberta");
  await ctx.close();
}

async function celular(b) {
  const { ctx, p, c } = await abrir(b, "celular", { width: 390, height: 844 });
  await c.aeronave();
  await c.toolbox("Estrutura para impressão");
  ok("[celular] painel na gaveta", (await c.titulo()) === "Estrutura" && (await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta"))));
  await c.captura("1-painel");
  await c.botao("Gerar estrutura");
  ok("[celular] gerada", (await c.res()).estado === "pronta");
  await c.painel.locator("summary").first().tap();
  const pequenos = await c.menores();
  ok("[celular] alvos ≥ 44 px", !pequenos.length, JSON.stringify(pequenos));
  const largos = await c.painel.evaluate((e) => [...e.querySelectorAll("*")].filter((x) => x.offsetParent && !x.closest(".pc-cabecalho") && x.getBoundingClientRect().right > e.getBoundingClientRect().right + 1).map((x) => `${x.tagName}.${x.className}`));
  ok("[celular] nada passa da largura do painel", !largos.length, largos.join());
  await c.captura("2-gerada");
  await c.ok();
  ok("[celular] ✓", !(await c.painel.isVisible()) && !!(await c.est()));
  await c.captura("3-vista");
  await ctx.close();
}

async function computador(b) {
  const { ctx, p, c } = await abrir(b, "computador", { width: 1366, height: 768 });
  await c.aeronave();
  await c.toolbox("Estrutura para impressão");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => window.__cad.gerando());
  await p.keyboard.press("Control+z");
  await pronto(p);
  ok("[computador] Ctrl+Z durante a geração cancela e não deixa nada", !(await c.est()) && !(await c.corpos()).some((x) => x.malha));
  await p.keyboard.press("Control+y");
  await pronto(p);
  await c.duplo(c.item(/^Estrutura1/));
  await c.escolher("Impressora", (await c.est()).impressora === "bbl-p1s" ? { index: 1 } : { index: 0 });
  await p.keyboard.press("Enter");
  await pronto(p);
  ok("[computador] impressora trocada e ✓: gera", (await c.res()).estado === "pronta" && (await c.est()).impressora !== "bbl-p1s");
  await c.captura("1-gerada");
  const salvo = await p.evaluate(() => JSON.stringify(window.__cad.doc()));
  await c.duplo(c.item(/^Estrutura1/));
  await c.escolher("Parede", "3");
  await c.painel.locator(".est-gerar").click();
  await p.waitForFunction(() => /\(1 de/.test(document.querySelector(".est-progresso p")?.textContent ?? ""));
  await c.escolher("Parede", "2");
  ok("[computador] mudar um campo no meio cancela e avisa", /cancelada: a aeronave ou a estrutura mudou/.test(await c.aviso()) && (await c.res()).partes.some((x) => x.estado === "desatualizada"), await c.aviso());
  await p.keyboard.press("Escape");
  await pronto(p);
  ok("[computador] Esc devolve a estrutura de antes, pronta ou a atualizar", (await p.evaluate(() => JSON.stringify(window.__cad.doc()))) === salvo);
  await c.duplo(c.item(/^Estrutura1/));
  if (!(await c.painel.locator(".est-gerar").isDisabled())) await c.painel.locator(".est-gerar").click();
  await p.evaluate(() => window.__cad.abrir({ ...JSON.parse(JSON.stringify(window.__cad.doc())), nome: "Outra", features: [], variaveis: [], equacoes: {} }));
  await pronto(p);
  ok("[computador] trocar de documento no meio não traz nada do anterior", (await c.corpos()).length === 0 && (await c.doc()).nome === "Outra");
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const todos = { tablet, arvore, celular, computador };
  await Promise.all((process.env.SO ? [todos[process.env.SO]] : Object.values(todos)).map(async (f) => {
    try { await f(b); } catch (e) { ok(`[${f.name}] roteiro parou: ${e.message.split("\n").slice(0, 3).join(" ")}`, false); }
  }));
  await b.close();
  console.log(`\n${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
})();
