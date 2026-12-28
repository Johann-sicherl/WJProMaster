// Roteiro dos Componentes ligados ao app (B7a-1, docs/global/componentes-aeromodelo.md §3.7), no tablet (1280×800, dedo)
// e no celular (390×844): abrir pelo menu, pôr, editar, espelhar, ↶ e ↷ dentro e fora do painel, pasta na árvore, toque
// duplo, seção, enquadrar, excluir, ficha própria, salvar no cofre e abrir de novo.
//   pnpm dev --port 5199 e depois: SO=tablet node scripts/roteiro-componentes-app.cjs [pasta-das-capturas]
// SO= tablet | celular | computador (vazio: todos ao mesmo tempo). PARTE= app | vista (vazio: as duas).
// "vista": tocar, arrastar, avisos, posição sugerida e 60 componentes; é a única parte do computador (mouse).
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/", PASTA = process.argv[2];
let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x !== "" ? ` (${x})` : ""}`); };

async function rodar(b, disp, viewport) {
  const ctx = await b.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await ctx.newPage(), celular = disp === "celular";
  const t = (n) => `[${disp}] ${n}`;
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => ok(t(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(t(`erro no console: ${m.text().slice(0, 200)}`), false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, disp);
  const pronto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.__cad.kernel().ocupado, null, { timeout: 60000 }); await p.waitForTimeout(150); };
  const chegar = async () => { await p.waitForFunction(() => window.__cad?.kernel().ms !== null, null, { timeout: 60000 }); await pronto(); };
  await p.goto(`${URL_CAD}#novo`);
  await chegar();

  const painel = p.locator("#painel-comando"), base = p.locator(".comp"), arvore = p.locator("#arvore");
  const doc = () => p.evaluate(() => window.__cad.doc()), comps = async () => (await doc()).features.filter((f) => f.tipo === "componente");
  const tocar = async (l) => { await l.scrollIntoViewIfNeeded(); await l.tap(); await pronto(); };
  const captura = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${disp}-${nome}.png` }); };
  const gaveta = async (abrir) => { if (celular && (await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta"))) !== abrir) await tocar(p.locator("#btn-lateral")); };
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).locator("input").first();
  const digitar = async (rot, v) => { const i = campo(rot); await i.scrollIntoViewIfNeeded(); await i.fill(String(v)); await i.dispatchEvent("change"); await pronto(); };
  const item = (re) => arvore.locator("li", { has: p.locator("strong", { hasText: re }) }).first();
  const duplo = async (l) => {
    await l.scrollIntoViewIfNeeded();
    const r = await l.boundingBox();
    for (let i = 0; i < 2; i++) { await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(110); }
    await pronto();
  };
  const toolbox = async (nome) => {
    await gaveta(false);
    await tocar(p.getByRole("tab", { name: "Toolbox" }).first());
    if (!nome) return tocar(p.locator("button", { hasText: /^Aeronave$/ }).first());
    await tocar(p.getByRole("button", { name: "Aeronave: outras opções" }));
    await tocar(p.locator(".popover button", { hasText: nome }).first());
  };
  const translucida = () => p.evaluate(() => { const m = window.__cad.viewport.modoTri; return !!m && m.every((x) => x === 2); });
  /** Onde estão as unidades desenhadas: [componente, x, y, z]. */
  const naVista = () => p.evaluate(() => window.__cad.viewport.grupoComponentes.children.filter((m) => m.isMesh).map((m) => [m.userData.componente, ...m.matrix.elements.slice(12, 15).map((v) => Math.round(v * 1000) / 1000 + 0)]));
  const pequenos = (onde) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent && !e.disabled).map((e) => { const r = e.getBoundingClientRect(); return [(e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30), Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => Math.min(w, h) < 44), onde);
  const alvos = async (nome, onde) => { const l = await pequenos(onde); ok(t(`${nome}: alvos ≥ 44 px`), !l.length, l.length ? JSON.stringify(l) : ""); };
  const PAINEL = "#painel-comando button, #painel-comando input:not([type=checkbox]), #painel-comando select";
  const escolher = async (categoria, qual = 0) => {
    await tocar(base.getByRole("button", { name: categoria }).first());
    await tocar(typeof qual === "number" ? base.locator(".comp-abrir").nth(qual) : base.locator(".comp-abrir", { hasText: qual }).first());
  };
  const por = async () => { await tocar(base.getByRole("button", { name: "Pôr na aeronave" })); };

  // ---------- sem aeronave ----------
  await toolbox("Componentes");
  ok(t("sem aeronave: diz o que falta e não abre a base"), /precisa de uma Aeronave/.test(await p.locator("#aviso").innerText()) && !(await base.count()));
  await toolbox();
  await tocar(painel.getByRole("button", { name: "Criar as partes do ponto de partida" }));
  await tocar(painel.locator(".pc-ok"));

  // ---------- pôr ----------
  await toolbox("Componentes");
  ok(t("abre a base pelo menu, com toque"), await base.isVisible());
  const abaDoCofre = () => p.locator(".wjc-aba").isVisible();
  if (celular) ok(t("a aba do cofre não cobre a base"), !(await abaDoCofre()));
  await alvos("categorias da base", ".comp button");
  await captura("01-base");
  await escolher("Servos");
  await alvos("ficha da base", ".comp button");
  await captura("02-ficha");
  await por();
  let c = await comps();
  ok(t("posto na aeronave, com a ficha no arquivo e a base fechada"), c.length === 1 && c[0].aeronave === (await doc()).features.find((f) => f.tipo === "aeronave").id && (await doc()).fichas.length === 1 && !(await base.count()));
  ok(t("o painel abre"), (await painel.locator(".pc-titulo").innerText()) === "Componente");
  await captura("03-painel");
  await alvos("painel", PAINEL);
  const estreito = await painel.evaluate((e) => [...e.querySelectorAll("*")].filter((x) => x.offsetParent && !x.closest(".pc-cabecalho") && x.getBoundingClientRect().right > e.getBoundingClientRect().right + 1).map((x) => `${x.tagName}.${x.className}`));
  ok(t("nada passa da largura do painel"), !estreito.length, estreito.join());

  // ---------- editar, espelhar, ↶ e ↷ no painel ----------
  const servo = c[0].id;
  await digitar("X", 2500);
  ok(t("enquadrar conta o componente longe da peça"), await p.evaluate(() => {
    const v = window.__cad.viewport, { y, z } = window.__cad.doc().features.find((f) => f.tipo === "componente").pose, dentro = () => { const q = v.mundoParaTela([2500, y, z]); return q.x > 0 && q.y > 0 && q.x < v.container.clientWidth && q.y < v.container.clientHeight; };
    const antes = dentro();
    v.enquadrar(false);
    return !antes && dentro();
  }));
  await tocar(p.locator("#btn-desfazer"));
  await p.evaluate(() => window.__cad.viewport.enquadrar(false));
  await digitar("X", 260);
  await digitar("Y", 0);
  await digitar("Z", 0);
  await digitar("Z", 120);
  ok(t("X e Z editados"), (await comps())[0].pose.x === 260 && JSON.stringify(await naVista()) === JSON.stringify([[servo, 260, 0, 120]]), JSON.stringify(await naVista()));
  await tocar(painel.locator("label", { hasText: "Espelhar do outro lado" }).first());
  ok(t("espelhado: um de cada lado"), (await comps())[0].espelhar && JSON.stringify(await naVista()) === JSON.stringify([[servo, 260, 0, 120], [servo, 260, 0, -120]]), JSON.stringify(await naVista()));
  await captura("04-espelhado");
  await tocar(p.locator("#btn-desfazer"));
  ok(t("↶ no painel desfaz só o espelho"), !(await comps())[0].espelhar && (await comps())[0].pose.z === 120 && (await naVista()).length === 1 && (await painel.isVisible()));
  await tocar(p.locator("#btn-desfazer"));
  ok(t("↶ de novo: o Z volta"), (await comps())[0].pose.z === 0 && (await comps())[0].pose.x === 260);
  await tocar(p.locator("#btn-refazer")); await tocar(p.locator("#btn-refazer"));
  ok(t("↷ duas vezes: Z e espelho de volta"), (await comps())[0].pose.z === 120 && (await comps())[0].espelhar && (await naVista()).length === 2);
  await digitar("Giro em Y", 90);
  await digitar("Peso na balança", 9.5);
  await gaveta(true);
  await tocar(painel.locator(".pc-ok"));
  ok(t("✓ guarda tudo"), !(await painel.isVisible()) && (await comps())[0].pose.ry === 90 && (await comps())[0].massa === 9.5);

  // ---------- ↶ e ↷ fora do painel ----------
  await gaveta(false);
  await tocar(p.locator("#btn-desfazer"));
  ok(t("↶ fora: o componente sai inteiro, da árvore e da vista"), !(await comps()).length && !(await naVista()).length);
  await tocar(p.locator("#btn-refazer"));
  ok(t("↷ fora: volta como estava"), (await comps())[0]?.pose.ry === 90 && (await comps())[0].espelhar && (await naVista()).length === 2);

  // ---------- segundo, por outra categoria; ✕ não deixa nada ----------
  await toolbox("Componentes"); await escolher("Motores elétricos"); await por();
  await tocar(painel.locator(".pc-cancelar"));
  ok(t("✕ no novo não deixa componente"), (await comps()).length === 1 && (await naVista()).length === 2);
  await toolbox("Componentes"); await escolher("Motores elétricos"); await por();
  ok(t("ficha sem medida: diz o que falta, no painel e na árvore"), /Sem desenho: falta na ficha Comprimento total/.test(await painel.innerText()) && (await naVista()).length === 2);
  await tocar(painel.locator(".pc-cancelar"));
  await toolbox("Componentes"); await escolher("Motores elétricos", "SII-2215-900KV"); await por();
  ok(t("com o painel aberto a peça fica translúcida: vê-se o de dentro"), await translucida());
  await captura("04b-motor-dentro");
  ok(t("motor nasce no nariz, com o eixo para a frente"), await p.evaluate(() => { const l = window.__cad.doc().features, m = l.findLast((f) => f.tipo === "componente"), f = l.find((x) => x.tipo === "fuselagem"); return m.pose.ry === 180 && Math.abs(m.pose.x - f.pose.x - f.secoes[0].x) <= 1; }));
  for (const [k, v] of [["X", -30], ["Y", 0], ["Giro em Y", 0]]) await digitar(k, v);
  await tocar(painel.locator(".pc-ok"));
  c = await comps();
  ok(t("motor posto, e a peça volta a ser opaca"), c.length === 2 && c[1].pose.x === -30 && (await naVista()).length === 3 && !(await translucida()));
  const motor = c[1];

  // ---------- árvore ----------
  await gaveta(true);
  const pasta = item(/^Componentes$/);
  ok(t("árvore: pasta Componentes dentro da aeronave, por categoria"), /2 itens/.test(await pasta.innerText()) && /Servo/.test(await item(new RegExp(`^${c[0].nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)).innerText()));
  await pasta.scrollIntoViewIfNeeded();
  await captura("05-arvore");
  await alvos("pasta e itens", "#arvore .pasta-componentes, #arvore .pasta-componentes .item-seta, #arvore .item.componente");
  const daArvore = (f) => item(new RegExp(`^${f.nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  await tocar(pasta.locator(".item-seta"));
  ok(t("a seta recolhe a pasta"), !(await daArvore(motor).count()));
  await tocar(pasta.locator(".item-seta"));
  await duplo(daArvore(motor));
  ok(t("toque duplo reabre o painel"), (await painel.isVisible()) && (await campo("X").inputValue()) === "-30");
  await digitar("Y", 6);
  await tocar(painel.locator(".pc-cancelar"));
  ok(t("✕ numa edição volta ao que era"), (await comps())[1].pose.y === 0 && (await naVista()).some(([id, x, y]) => id === motor.id && x === -30 && y === 0));

  // ---------- seção e enquadrar ----------
  await gaveta(false);
  await p.evaluate(() => window.__cad.viewport.enquadrar(false));
  await p.waitForTimeout(300);
  await captura("06-vista");
  await p.evaluate(() => window.__cad.viewport.definirSecao({ normal: [0, 0, 1], ponto: [0, 0, 0] }));
  await p.waitForTimeout(300);
  // 3 unidades: cada uma cortada e contada dos dois lados, e uma tampa só
  const cortes = () => p.evaluate(() => { const v = window.__cad.viewport; return [v.grupoComponentes.children.filter((m) => m.isMesh).map((m) => m.material.every((x) => x.clippingPlanes.length === 1)), v.grupoSecaoComponentes.children.length]; });
  ok(t("a seção corta e tampa também os componentes"), JSON.stringify(await cortes()) === "[[true,true,true],7]", JSON.stringify(await cortes()));
  await captura("07-secao");
  await p.evaluate(() => window.__cad.viewport.definirSecao(null));
  ok(t("sem seção, nada fica cortado"), JSON.stringify(await cortes()) === "[[false,false,false],0]");
  // de perto, para olhar cor, sentido das faces e o corte: motor (no plano de simetria) e servo
  const perto = async (nome, [x, y, z], meio) => {
    await p.evaluate(([q, m]) => {
      const v = window.__cad.viewport, r = v.container.getBoundingClientRect(), a = v.mundoParaTela([q[0] - m, q[1] - m, q[2]]), b = v.mundoParaTela([q[0] + m, q[1] + m, q[2]]);
      v.ampliarArea(r.left + Math.min(a.x, b.x), r.top + Math.min(a.y, b.y), r.left + Math.max(a.x, b.x), r.top + Math.max(a.y, b.y));
    }, [[x, y, z], meio]);
    await p.waitForTimeout(600);
    await captura(nome);
  };
  if (PASTA) {
    await perto("07b-servo-perto", [260, 0, 120], 40);
    await p.evaluate(() => window.__cad.viewport.enquadrar(false));
    await p.evaluate(() => window.__cad.viewport.definirSecao({ normal: [0, 0, 1], ponto: [0, 0, 0] }));
    await perto("07c-motor-cortado", [-15, 0, 0], 45);
    await p.evaluate(() => { window.__cad.viewport.definirSecao(null); window.__cad.viewport.enquadrar(false); });
    await p.waitForTimeout(300);
  }

  // ---------- excluir ----------
  await gaveta(true);
  await tocar(daArvore(motor));
  // já selecionado (é o último editado), o 1º toque tira a seleção; o 2º abre a barra
  if (!(await p.locator("#barra-contexto").isVisible())) await tocar(daArvore(motor));
  await captura("08a-barra");
  await tocar(p.locator("#barra-contexto button", { hasText: "Excluir" }));
  await captura("08-excluir");
  if (celular) ok(t("nem o diálogo de excluir"), !(await abaDoCofre()));
  await tocar(p.locator('.dialogo-excluir [data-b="ok"]'));
  ok(t("a aba do cofre volta"), await abaDoCofre());
  ok(t("excluído pela árvore: sai da vista também"), (await comps()).length === 1 && !(await naVista()).some(([id]) => id === motor.id));
  await gaveta(false);
  await tocar(p.locator("#btn-desfazer"));
  ok(t("↶ da exclusão devolve"), (await comps()).length === 2 && (await naVista()).length === 3);
  await tocar(p.locator("#btn-refazer"));
  ok(t("↷ exclui de novo"), (await comps()).length === 1 && (await naVista()).length === 2);

  // ---------- ficha própria sem uso ----------
  await gaveta(true);
  await tocar(item(/^Componentes$/).locator(".item-texto"));
  await tocar(p.locator("#barra-contexto button", { hasText: "Pôr componente" }));
  ok(t("a pasta da árvore também abre a base"), await base.isVisible());
  await escolher("Receptores");
  await tocar(base.getByRole("button", { name: "Copiar e editar" }));
  await tocar(base.locator(".comp-salvar"));
  await tocar(base.locator(".comp-fechar"));
  const antes = (await doc()).fichas.map((f) => f.origem).sort();
  ok(t("antes de salvar: servo em uso, dois motores sem uso e a própria sem uso"), JSON.stringify(antes) === '["base","base","base","propria"]', antes.join());

  // ---------- salvar no cofre e abrir de novo ----------
  await gaveta(false);
  if (celular) { await tocar(p.locator("#btn-menu")); await tocar(p.locator('#menu-arquivo [data-acao="salvar"]')); }
  else await tocar(p.locator('.rapidas [data-acao="salvar"]'));
  await p.locator("[data-nome]").fill(`Aviao ${disp}`);
  await tocar(p.locator('footer [data-a="ok"]'));
  await p.waitForFunction(() => /salv|GO-OUT/i.test(document.querySelector("#aviso")?.textContent ?? "") && !/Salvando/.test(document.querySelector("#aviso").textContent), null, { timeout: 30000 });
  const salvo = await doc(), vistaSalva = await naVista();
  ok(t("no arquivo: a ficha em uso e a própria; a da base sem uso sai"), JSON.stringify(salvo.fichas.map((f) => f.origem).sort()) === '["base","propria"]' && salvo.fichas.some((f) => f.id === salvo.features.find((x) => x.tipo === "componente").ficha));
  const q = await ctx.newPage();
  await p.close();
  q.setDefaultTimeout(15000);
  q.on("pageerror", (e) => ok(t(`erro na página reaberta: ${e.message}`), false));
  await q.goto(URL_CAD);
  await q.waitForFunction(() => !!window.__cad);
  await q.waitForTimeout(800);
  ok(t("janela nova começa sem documento"), !(await q.evaluate(() => window.__cad.doc().features.length)));
  await q.locator("#ti-abrir").tap();
  const arq = q.locator(".wje-lista li", { hasText: `Aviao ${disp}` });
  await arq.tap();
  await q.locator('footer [data-a="ok"]').tap();
  // o cofre pergunta: abrir com GO-OUT ou só para consulta
  await Promise.race([q.waitForFunction(() => window.__cad?.doc().features.length > 0), q.locator(".wjc-pergunta").waitFor()]);
  if (await q.locator(".wjc-pergunta").count()) await q.locator(".wjc-pergunta button.destaque").first().tap();
  await q.waitForFunction(() => window.__cad?.doc().features.length > 0);
  await q.waitForTimeout(500);
  await q.waitForFunction(() => window.__cad?.kernel().ms !== null && !window.__cad.kernel().ocupado, null, { timeout: 60000 });
  await q.waitForTimeout(300);
  const volta = await q.evaluate(() => ({ d: window.__cad.doc(), v: window.__cad.viewport.grupoComponentes.children.filter((m) => m.isMesh).map((m) => [m.userData.componente, ...m.matrix.elements.slice(12, 15).map((v) => Math.round(v * 1000) / 1000 + 0)]) }));
  ok(t("aberto do cofre: componentes e fichas iguais"), JSON.stringify([volta.d.features, volta.d.fichas]) === JSON.stringify([salvo.features, salvo.fichas]));
  ok(t("aberto do cofre: desenhados no mesmo lugar"), JSON.stringify(volta.v) === JSON.stringify(vistaSalva) && volta.v.length === 2, JSON.stringify(volta.v));
  if (PASTA) await q.screenshot({ path: `${PASTA}/${disp}-09-reaberto.png` });
  await ctx.close();
}

// ---------- na vista: tocar, arrastar, avisos e posição sugerida ----------
/** `entrada`: "touch" (dedo), "pen" ou "mouse". */
async function naVista(b, disp, viewport) {
  const mouse = disp === "computador", celular = disp === "celular";
  const ctx = await b.newContext({ viewport, hasTouch: !mouse, isMobile: !mouse, deviceScaleFactor: 1 }), p = await ctx.newPage();
  const t = (n) => `[${disp}, vista] ${n}`;
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => ok(t(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(t(`erro no console: ${m.text().slice(0, 200)}`), false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, disp);
  const pronto = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.__cad.kernel().ocupado, null, { timeout: 60000 }); await p.waitForTimeout(150); };
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForFunction(() => window.__cad?.kernel().ms !== null, null, { timeout: 60000 });
  await pronto();
  const painel = p.locator("#painel-comando"), base = p.locator(".comp"), barra = p.locator("#barra-contexto"), aviso = p.locator("#aviso");
  const apertar = async (l) => { await l.scrollIntoViewIfNeeded(); await (mouse ? l.click() : l.tap()); await pronto(); };
  const captura = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${disp}-${nome}.png` }); };
  const gaveta = async (abrir) => { if (celular && (await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta"))) !== abrir) await apertar(p.locator("#btn-lateral")); };
  const doc = () => p.evaluate(() => window.__cad.doc()), comps = async () => (await doc()).features.filter((f) => f.tipo === "componente");
  const abrir = async (d) => { await p.evaluate((x) => window.__cad.abrir(x), d); await pronto(); };
  /** Ponto do mundo → tela (px da janela). */
  const tela = (q) => p.evaluate((x) => { const v = window.__cad.viewport, r = v.container.getBoundingClientRect(), s = v.mundoParaTela(x); return { x: r.left + s.x, y: r.top + s.y }; }, q);
  const noPonto = async ({ x, y }, vezes = 1) => {
    for (let i = 0; i < vezes; i++) { await (mouse ? p.mouse.click(x, y) : p.touchscreen.tap(x, y)); if (vezes > 1) await p.waitForTimeout(110); }
    if (vezes === 1) await p.waitForTimeout(450); // o próximo toque não vira duplo
    await pronto();
  };
  const vista = async (v) => { await p.evaluate((x) => { window.__cad.viewport.definirVista(x); }, v); await p.waitForTimeout(700); };
  /** Aproxima em volta de um ponto: `meio` mm para cada lado. */
  const perto = async (q, meio) => {
    await p.evaluate(([c, m]) => {
      const v = window.__cad.viewport, r = v.container.getBoundingClientRect(), a = v.mundoParaTela(c.map((k) => k - m)), z = v.mundoParaTela(c.map((k) => k + m));
      v.ampliarArea(r.left + Math.min(a.x, z.x), r.top + Math.min(a.y, z.y), r.left + Math.max(a.x, z.x), r.top + Math.max(a.y, z.y));
    }, [q, meio]);
    await p.waitForTimeout(700);
  };
  const toolbox = async (nome) => {
    await gaveta(false);
    await apertar(p.getByRole("tab", { name: "Toolbox" }).first());
    if (!nome) return apertar(p.locator("button", { hasText: /^Aeronave$/ }).first());
    await apertar(p.getByRole("button", { name: "Aeronave: outras opções" }));
    await apertar(p.locator(".popover button", { hasText: nome }).first());
  };
  const por = async (categoria, qual = 0) => {
    await toolbox("Componentes");
    await apertar(base.getByRole("button", { name: categoria }).first());
    await apertar(typeof qual === "number" ? base.locator(".comp-abrir").nth(qual) : base.locator(".comp-abrir", { hasText: qual }).first());
    await apertar(base.getByRole("button", { name: "Pôr na aeronave" }));
  };
  const okDoPainel = async () => { await gaveta(true); await apertar(painel.locator(".pc-ok")); await gaveta(false); };
  const selecionado = () => p.evaluate(() => [...document.querySelectorAll("#arvore .item.componente.ativo strong")].map((e) => e.textContent));

  await toolbox();
  await apertar(painel.getByRole("button", { name: "Criar as partes do ponto de partida" }));
  await okDoPainel();
  await por("Baterias");
  await okDoPainel();
  await por("Servos");
  await okDoPainel();
  /** O documento com a bateria e o servo onde o teste quer. */
  const [bat, ser] = await comps();
  const montar = async (pb, ps) => {
    const d = await doc();
    for (const [id, q] of [[bat.id, pb], [ser.id, ps]]) Object.assign(d.features.find((f) => f.id === id).pose, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, q);
    await abrir(d);
  };

  // ---------- tocar ----------
  const FORA = { x: 100, y: 0, z: 400 }, DENTRO = { x: 150, y: 0, z: 0 };
  await montar(DENTRO, { x: FORA.x, y: 150, z: 0 });
  await vista("frontal");
  await perto([130, 60, 0], 160);
  await captura("20-toque");
  const pServo = [FORA.x, 155, 0], pBat = [DENTRO.x, 6, 0];
  await noPonto(await tela(pServo));
  ok(t("tocar no componente à vista o seleciona, com a barra dele"), JSON.stringify(await selecionado()) === JSON.stringify([ser.nome]) && (await barra.isVisible()) && /Excluir/.test(await barra.innerText()), (await selecionado()).join());
  if (!celular) ok(t("a árvore rola até o item marcado"), await p.evaluate(() => { const r = document.querySelector("#arvore .item.componente.ativo").getBoundingClientRect(); return r.top > 100 && r.bottom <= innerHeight; }));
  await captura("21-selecionado");
  await noPonto(await tela(pBat));
  ok(t("dentro da peça opaca, o toque é da peça"), !(await selecionado()).length && /1 entidade/.test(await p.locator("#st-estado").innerText()), await p.locator("#st-estado").innerText());
  await p.evaluate(() => window.__cad.viewport.definirSecao({ normal: [0, 0, 1], ponto: [0, 0, 0] }));
  await noPonto(await tela(pBat));
  ok(t("na seção, tocar no componente cortado o seleciona"), JSON.stringify(await selecionado()) === JSON.stringify([bat.nome]), (await selecionado()).join());
  await captura("22-secao");
  await p.evaluate(() => window.__cad.viewport.definirSecao(null));
  await noPonto(await tela(pServo), 2);
  ok(t("toque duplo abre o painel dele"), (await painel.isVisible()) && (await painel.locator(".pc-titulo").innerText()) === "Componente" && (await selecionado())[0] === ser.nome);
  await gaveta(false);
  await noPonto(await tela(pBat));
  ok(t("com o painel aberto, tocar noutro diz para concluir"), (await aviso.innerText()).includes(`antes de escolher ${bat.nome}`), await aviso.innerText());
  await okDoPainel();
  // ---------- arrastar ----------
  const cdp = await ctx.newCDPSession(p);
  /** Um ponteiro: "mouse", "pen" ou "touch". `fim`: "soltar", "Escape" ou "segundo" (outro dedo encosta). `no` = no meio do arraste. */
  const arrastar = async (tipo, de, ate, { fim = "soltar", no } = {}) => {
    const ev = (type, q) => (tipo === "touch"
      ? cdp.send("Input.dispatchTouchEvent", { type: { mousePressed: "touchStart", mouseMoved: "touchMove", mouseReleased: "touchEnd" }[type], touchPoints: type === "mouseReleased" ? [] : [{ x: q.x, y: q.y, id: 1 }] })
      : cdp.send("Input.dispatchMouseEvent", { type, x: q.x, y: q.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: tipo }));
    await ev("mousePressed", de);
    for (let i = 1; i <= 8; i++) { await ev("mouseMoved", { x: de.x + ((ate.x - de.x) * i) / 8, y: de.y + ((ate.y - de.y) * i) / 8 }); await p.waitForTimeout(16); }
    const meio = no ? await no() : undefined;
    if (fim === "Escape") await p.keyboard.press("Escape");
    if (fim === "segundo") await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...ate, id: 1 }, { x: ate.x + 60, y: ate.y + 60, id: 2 }] });
    await ev("mouseReleased", ate);
    await pronto();
    return meio;
  };
  const naCena = () => p.evaluate(() => window.__cad.viewport.grupoComponentes.children.filter((m) => m.isMesh).map((m) => [m.userData.componente, m.userData.lado, ...m.matrix.elements.slice(12, 15).map((v) => Math.round(v * 100) / 100 + 0)]));
  const onde = async (id, lado = "original") => (await naCena()).find((x) => x[0] === id && x[1] === lado).slice(2);
  const pose = async (id) => { const { x, y, z } = (await comps()).find((c) => c.id === id).pose; return [x, y, z]; };
  const nosCampos = () => painel.locator('input[data-cam^="pose."]').evaluateAll((l) => l.slice(0, 3).map((i) => Number(i.value.replace(",", "."))));
  const direcao = () => p.evaluate(() => window.__cad.viewport.eixosCamera().dir.map((v) => Math.round(v * 1000) / 1000 + 0).join());
  const reconstrucoes = () => p.evaluate(() => window.__cad.kernel().ms);
  const TIPOS = mouse ? ["mouse"] : ["touch", "pen"];
  await vista("frontal"); await perto([130, 60, 0], 160);
  await noPonto(await tela(pServo), 2);
  await gaveta(false);
  for (const tipo of TIPOS) {
    const antes = await pose(ser.id), dir = await direcao(), k0 = await reconstrucoes();
    const pega = [antes[0], antes[1] + 5, antes[2]], de = await tela(pega), ate = await tela([pega[0] + 40, pega[1] - 30, pega[2]]);
    const meio = await arrastar(tipo, de, ate, { no: async () => { await captura(`23-arraste-${tipo}`); return { vista: await onde(ser.id), doc: await pose(ser.id), campos: await nosCampos() }; } });
    const d = await pose(ser.id);
    ok(t(`${tipo}: arrastar no componente o move no plano da tela`), Math.abs(d[0] - antes[0] - 40) <= 2 && Math.abs(d[1] - antes[1] + 30) <= 2 && d[2] === antes[2] && (await direcao()) === dir, `${antes} → ${d}`);
    ok(t(`${tipo}: no meio, a vista e os campos já acompanham, e o documento não`), JSON.stringify(meio.vista) === JSON.stringify(d) && JSON.stringify(meio.campos) === JSON.stringify(d) && JSON.stringify(meio.doc) === JSON.stringify(antes), JSON.stringify(meio));
    ok(t(`${tipo}: sem pedir nada ao kernel`), (await reconstrucoes()) === k0);
    await apertar(p.locator("#btn-desfazer"));
    ok(t(`${tipo}: um arraste é um passo do ↶, com o painel aberto`), JSON.stringify(await pose(ser.id)) === JSON.stringify(antes) && JSON.stringify(await onde(ser.id)) === JSON.stringify(antes) && (await painel.count()) === 1);
    await arrastar(tipo, de, ate, { fim: "Escape" });
    ok(t(`${tipo}: Esc cancela e o painel continua`), JSON.stringify(await pose(ser.id)) === JSON.stringify(antes) && JSON.stringify(await onde(ser.id)) === JSON.stringify(antes) && JSON.stringify(await nosCampos()) === JSON.stringify(antes) && (await p.locator("#st-estado").innerText()).startsWith("Componente"));
  }
  if (!mouse) {
    const antes = await pose(ser.id), de = await tela([antes[0], antes[1] + 5, 0]);
    await arrastar("touch", de, { x: de.x + 50, y: de.y + 40 }, { fim: "segundo" });
    ok(t("segundo dedo cancela o arraste"), JSON.stringify(await pose(ser.id)) === JSON.stringify(antes) && JSON.stringify(await onde(ser.id)) === JSON.stringify(antes));
    // pinça que começa com um dedo em cima do componente
    const zoom = () => p.evaluate(() => window.__cad.viewport.camera.zoom), z0 = await zoom();
    const dois = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x: de.x, y: de.y, id: 1 }, { x: de.x + 40 + k, y: de.y + 40 + k, id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: de.x, y: de.y, id: 1 }] });
    await dois("touchStart", 0);
    for (let i = 1; i <= 6; i++) { await dois("touchMove", i * 8); await p.waitForTimeout(16); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await pronto();
    ok(t("pinça com um dedo no componente aproxima a vista e não o move"), (await zoom()) > z0 * 1.2 && JSON.stringify(await pose(ser.id)) === JSON.stringify(antes), `${z0} → ${await zoom()}`);
    await vista("frontal"); await perto([130, 60, 0], 160);
    const dir = await direcao(), vazio = await tela([200, 170, 0]);
    await arrastar("touch", vazio, { x: vazio.x + 60, y: vazio.y + 30 });
    ok(t("fora do componente o dedo gira a vista"), (await direcao()) !== dir && JSON.stringify(await pose(ser.id)) === JSON.stringify(antes));
  }
  await vista("iso");
  {
    const antes = await pose(ser.id), seta = p.locator(".arraste-aer-seta.eixo-z"), c = await seta.boundingBox();
    ok(t("na vista inclinada, uma seta por eixo"), (await p.locator(".arraste-aer-seta:visible").count()) === 3);
    await captura("24-setas");
    const de = { x: c.x + c.width / 2, y: c.y + c.height / 2 }, a = await tela(antes), b1 = await tela([antes[0], antes[1], antes[2] + 60]);
    await arrastar(TIPOS[0], de, { x: de.x + b1.x - a.x, y: de.y + b1.y - a.y });
    const d = await pose(ser.id);
    ok(t("a seta Z move só em Z"), d[0] === antes[0] && d[1] === antes[1] && Math.abs(d[2] - antes[2] - 60) <= 5, `${antes} → ${d}`);
  }
  await okDoPainel();
  // espelhado: puxar a cópia para fora leva o original para o outro lado
  {
    const d = await doc();
    Object.assign(d.features.find((f) => f.id === ser.id), { espelhar: true, pose: { x: 100, y: 150, z: 60, rx: 0, ry: 0, rz: 0 } });
    await abrir(d);
    await vista("superior"); await perto([100, 150, 0], 160);
    await noPonto(await tela([100, 155, -60]), 2);
    await gaveta(false);
    await arrastar(TIPOS[0], await tela([100, 155, -60]), await tela([100, 155, -90]));
    const q = await pose(ser.id);
    ok(t("arrastar a cópia espelhada move o par"), Math.abs(q[2] - 90) <= 2 && (await onde(ser.id, "espelho"))[2] === -q[2], q.join());
    await captura("25-espelho");
    await okDoPainel();
  }
  // ---------- avisos ----------
  const avisosDaCena = () => p.evaluate(() => [...window.__cad.viewport.compComAviso]);
  const conferido = async () => { await p.waitForTimeout(700); await pronto(); };
  {
    const tocam = `${bat.nome} e ${ser.nome} podem se tocar`;
    const d = await doc();
    d.features.find((f) => f.id === ser.id).espelhar = false;
    await abrir(d);
    await montar(DENTRO, { x: 100, y: 150, z: 0 });
    await conferido();
    ok(t("fora da casca: aviso no componente, e nenhum no que está dentro"), (await avisosDaCena()).includes(ser.id) && !(await avisosDaCena()).includes(bat.id), (await avisosDaCena()).join());
    await vista("frontal"); await perto([130, 60, 0], 160);
    await noPonto(await tela([100, 155, 0]));
    ok(t("tocar nele diz o motivo"), (await aviso.innerText()).includes(`${ser.nome} passa`), await aviso.innerText());
    await noPonto(await tela([100, 155, 0]), 2);
    await gaveta(false);
    const meio = await arrastar(TIPOS[0], await tela([100, 155, 0]), await tela([160, 25, 0]), { no: async () => { await p.waitForTimeout(200); return avisosDaCena(); } });
    ok(t("no meio do arraste nada é recalculado"), JSON.stringify(meio) === JSON.stringify([ser.id]), meio.join());
    await conferido();
    ok(t("ao soltar em cima do outro: aviso no painel, com os dois nomes"), (await painel.innerText()).includes(tocam) && (await avisosDaCena()).length === 2, (await painel.innerText()).replace(/\s+/g, " ").slice(0, 120));
    await captura("26-aviso");
    if (celular) { await gaveta(true); await captura("26b-aviso-painel"); }
    const campoY = painel.locator('input[data-cam="pose.y"]');
    await campoY.scrollIntoViewIfNeeded(); await campoY.fill("150"); await campoY.dispatchEvent("change");
    await conferido();
    ok(t("ao confirmar um campo o aviso de toque some"), !(await painel.innerText()).includes("podem se tocar") && (await painel.innerText()).includes("da casca"));
    await apertar(p.locator("#btn-desfazer"));
    await conferido();
    ok(t("↶ traz o aviso de volta"), (await painel.innerText()).includes(tocam));
    await okDoPainel();
    await gaveta(true);
    const marcados = await p.evaluate(() => [...document.querySelectorAll("#arvore .item.componente.com-aviso")].map((e) => e.title));
    ok(t("na árvore, os dois marcados com o motivo"), marcados.length === 2 && marcados.every((x) => x.includes(tocam)), marcados.join(" | "));
    await p.locator("#arvore .item.componente").first().scrollIntoViewIfNeeded();
    await captura("27-aviso-arvore");
    await gaveta(false);
  }

  // ---------- 60 componentes ----------
  {
    const d = await doc(), modelo = d.features.filter((f) => f.tipo === "componente"), resto = d.features.filter((f) => f.tipo !== "componente");
    const sessenta = Array.from({ length: 60 }, (_, i) => ({ ...structuredClone(modelo[i % 2]), id: `c60_${i}`, nome: `Componente ${i + 1}`, espelhar: false, pose: { x: (i % 10) * 200 - 700, y: 250 + Math.floor(i / 10) * 80, z: 0, rx: 0, ry: 0, rz: 0 } }));
    await abrir({ ...d, features: resto });
    // mediana e pior intervalo entre quadros enquanto `fn` roda, e a maior tarefa que segurou a tela
    const medir = async (fn) => {
      await p.evaluate(() => {
        const q = (window.__q = { l: [], longa: 0, on: true });
        let a = performance.now();
        const passo = () => { const n = performance.now(); q.l.push(n - a); a = n; if (q.on) requestAnimationFrame(passo); };
        requestAnimationFrame(passo);
        q.obs = new PerformanceObserver((x) => { for (const e of x.getEntries()) q.longa = Math.max(q.longa, e.duration); });
        q.obs.observe({ entryTypes: ["longtask"] });
      });
      await fn();
      return p.evaluate(() => { const q = window.__q; q.on = false; q.obs.disconnect(); const l = q.l.slice(1).sort((a, b) => a - b); return { quadro: Math.round(l[l.length >> 1]), pior: Math.round(l[l.length - 1]), longa: Math.round(q.longa) }; });
    };
    const girar = () => medir(async () => {
      const v = await p.evaluate(() => { const r = window.__cad.viewport.container.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 60 }; });
      await arrastar(TIPOS[0], v, { x: v.x + 80, y: v.y - 30 });
    });
    const semNenhum = await girar();
    await abrir({ ...d, features: [...resto, ...sessenta] });
    await conferido();
    await vista("frontal");
    await p.evaluate(() => window.__cad.viewport.enquadrar(false));
    await p.waitForTimeout(400);
    const chamadas = await p.evaluate(() => { const v = window.__cad.viewport; return v.grupoComponentes.children.filter((m) => m.isMesh).reduce((s, m) => [s[0] + m.material.length, s[1] + m.geometry.attributes.position.count / 3], [0, 0]); });
    console.log(`     ${t("60 componentes")}: ${chamadas[0]} trechos, ${chamadas[1]} triângulos`);
    await captura("28-sessenta");
    const alvo = sessenta[1], onde1 = [alvo.pose.x, alvo.pose.y + 8, 0];
    const orbita = await girar();
    await vista("frontal");
    await p.evaluate(() => window.__cad.viewport.enquadrar(false));
    await p.waitForTimeout(300);
    await noPonto(await tela(onde1), 2);
    await gaveta(false);
    ok(t("60 componentes: toque duplo abre o certo"), (await p.locator("#st-estado").innerText()).includes(alvo.nome), await p.locator("#st-estado").innerText());
    const de60 = await tela(onde1), ate60 = await tela([onde1[0], onde1[1] - 60, 0]);
    const arraste = await medir(() => arrastar(TIPOS[0], de60, ate60));
    ok(t("60 componentes: o arraste move só o escolhido"), (await pose(alvo.id))[1] !== alvo.pose.y && JSON.stringify(await pose(sessenta[2].id)) === JSON.stringify([sessenta[2].pose.x, sessenta[2].pose.y, 0]));
    await okDoPainel();
    const por60 = await medir(async () => { await por("Receptores"); });
    ok(t("60 componentes: pôr mais um"), (await comps()).length === 61);
    console.log(`     ${t("60 componentes, ms")}: orbitar sem nenhum ${JSON.stringify(semNenhum)}, orbitar ${JSON.stringify(orbita)}, arrastar ${JSON.stringify(arraste)}, pôr ${JSON.stringify(por60)}`);
    await okDoPainel();
  }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch(), so = process.env.SO, so1 = process.env.PARTE;
  const parou = (d) => (e) => ok(`[${d}] parou: ${e.stack.split("\n").filter((l, i) => !i || /roteiro-componentes/.test(l)).join(" ").slice(0, 900)}`, false);
  await Promise.all([["tablet", { width: 1280, height: 800 }], ["celular", { width: 390, height: 844 }], ["computador", { width: 1440, height: 900 }]].filter(([d]) => !so || d === so)
    .map(async ([d, v]) => {
      if (d !== "computador" && so1 !== "vista") await rodar(b, d, v).catch(parou(d));
      if (so1 !== "app") await naVista(b, d, v).catch(parou(`${d}, vista`));
    }));
  await b.close();
  console.log(falhas ? `${falhas} falha(s).` : "Tudo certo.");
  process.exit(falhas ? 1 : 0);
})();
