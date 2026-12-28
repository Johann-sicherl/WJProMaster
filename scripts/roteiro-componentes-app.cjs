// Roteiro dos Componentes ligados ao app (B7a-1, docs/global/componentes-aeromodelo.md §3.7), no tablet (1280×800, dedo)
// e no celular (390×844): abrir pelo menu, pôr, editar, espelhar, ↶ e ↷ dentro e fora do painel, pasta na árvore, toque
// duplo, seção, enquadrar, excluir, ficha própria, salvar no cofre e abrir de novo.
//   pnpm dev --port 5199 e depois: SO=tablet node scripts/roteiro-componentes-app.cjs [pasta-das-capturas]
// SO= tablet | celular (vazio: os dois ao mesmo tempo).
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
    const v = window.__cad.viewport, dentro = () => { const q = v.mundoParaTela([2500, 0, 0]); return q.x > 0 && q.y > 0 && q.x < v.container.clientWidth && q.y < v.container.clientHeight; };
    const antes = dentro();
    v.enquadrar(false);
    return !antes && dentro();
  }));
  await tocar(p.locator("#btn-desfazer"));
  await p.evaluate(() => window.__cad.viewport.enquadrar(false));
  await digitar("X", 260);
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
  await digitar("X", -30);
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
  await tocar(p.locator('.dialogo-excluir [data-b="ok"]'));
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

(async () => {
  const b = await chromium.launch(), so = process.env.SO;
  await Promise.all([["tablet", { width: 1280, height: 800 }], ["celular", { width: 390, height: 844 }]].filter(([d]) => !so || d === so)
    .map(([d, v]) => rodar(b, d, v).catch((e) => ok(`[${d}] parou: ${e.stack.split("\n").filter((l, i) => !i || /roteiro-componentes/.test(l)).join(" ").slice(0, 900)}`, false))));
  await b.close();
  console.log(falhas ? `${falhas} falha(s).` : "Tudo certo.");
  process.exit(falhas ? 1 : 0);
})();
