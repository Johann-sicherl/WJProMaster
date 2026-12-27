// Roteiro do Assistente de aeronave (F8, docs/funcional/aerofolios.md §9.2), no tablet (1280×800, dedo), no celular
// (390×844, dedo) e no computador (mouse): Toolbox → Aeronave → Assistente → erro no campo → Calcular → Criar as partes →
// pré-dimensionamento no painel, massas, marcas nas vistas, edição que muda os números, ↶ e "Trocar as partes".
//   pnpm pesos && pnpm dev --port 5199 e depois: node scripts/roteiro-assistente-aeronave.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (nome, cond, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

const TELAS = {
  tablet: { viewport: { width: 1280, height: 800 }, toque: true },
  celular: { viewport: { width: 390, height: 844 }, toque: true },
  computador: { viewport: { width: 1280, height: 800 }, toque: false },
};

async function pronto(p) {
  await p.waitForTimeout(400);
  for (let i = 0; i < 400; i++) { if (!(await p.evaluate(() => window.__cad.kernel().ocupado))) break; await p.waitForTimeout(150); }
  await p.waitForTimeout(300);
}

async function rodar(b, modo) {
  const { viewport, toque } = TELAS[modo];
  const R = (n) => `[${modo}] ${n}`;
  const ctx = await b.newContext({ viewport, hasTouch: toque, isMobile: toque, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => ok(R(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(R(`erro no console: ${m.text().slice(0, 200)}`), false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, modo);
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForTimeout(3000);
  await pronto(p);

  const painel = p.locator("#painel-comando"), janela = p.locator(".dialogo-assistente");
  const tocar = async (l) => { await l.scrollIntoViewIfNeeded(); await (toque ? l.tap() : l.click()); await p.waitForTimeout(250); };
  const doc = () => p.evaluate(() => window.__cad.doc());
  const partes = async () => (await doc()).features.filter((f) => f.aeronave);
  const grupo = async () => (await doc()).features.find((f) => f.tipo === "aeronave");
  const captura = async (nome, alvo) => {
    if (!PASTA) return;
    if (alvo) await alvo.evaluate((e) => e.scrollIntoView({ block: "start" }));
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${PASTA}/${modo}-${nome}.png` });
  };
  // alvos de 44 px (toque) e nada cortado/saindo pela direita
  const medir = async (onde, seletor) => {
    const r = await p.evaluate((s) => {
      const raiz = document.querySelector(s), borda = raiz.getBoundingClientRect().right, pequenos = [], cortados = [];
      let largura = 0;
      for (const e of raiz.querySelectorAll("button, select, input:not([type=checkbox]), summary")) {
        const c = e.getBoundingClientRect();
        if (c.width && e.offsetParent && !e.disabled && (c.height < 43.5 || (e.tagName === "BUTTON" && c.width < 43.5))) pequenos.push(`${e.tagName} "${(e.textContent || e.title || e.id).trim().slice(0, 30)}" ${Math.round(c.width)}x${Math.round(c.height)}`);
      }
      for (const e of raiz.querySelectorAll("button:not(.aer-nome), th, td, .mv-cartao b, .campo-rotulo")) if (e.clientWidth && e.scrollWidth > e.clientWidth + 1) cortados.push(`${e.tagName} ${e.textContent.slice(0, 30)}`);
      for (const e of raiz.querySelectorAll("*")) if (!e.closest("svg") && !e.closest(".pc-cabecalho") && e.getClientRects().length) largura = Math.max(largura, e.getBoundingClientRect().right - borda);
      for (const i of raiz.querySelectorAll(".aer-massa input, .pf-num input")) if (i.offsetParent && i.clientWidth < 48) cortados.push(`campo estreito ${i.clientWidth}`);
      return { pequenos, cortados, largura: Math.floor(largura), pagina: document.documentElement.scrollWidth - innerWidth };
    }, seletor);
    if (toque) ok(R(`${onde}: alvos ≥ 44 px`), !r.pequenos.length, r.pequenos.slice(0, 8).join("; "));
    ok(R(`${onde}: nada cortado nem rolagem lateral`), !r.cortados.length && r.largura <= 1 && r.pagina <= 0, `${r.cortados.slice(0, 6).join("; ")} +${r.largura} +${r.pagina}`);
  };
  // tarefas longas da thread da tela: a conta pesada tem de estar nos Workers
  const vigiar = () => p.evaluate(() => {
    window.__longas = [];
    window.__vigia ??= new PerformanceObserver((l) => window.__longas.push(...l.getEntries().map((e) => Math.round(e.duration))));
    window.__vigia.observe({ type: "longtask" });
  });
  const maiorTarefa = () => p.evaluate(() => Math.max(0, ...window.__longas));

  // ---------- do Toolbox ao assistente ----------
  await tocar(p.getByRole("tab", { name: "Toolbox" }).or(p.locator("button", { hasText: /^Toolbox$/ })).first());
  await tocar(p.locator("button", { hasText: /^Aeronave$/ }).first());
  if (modo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));
  const abrirBotao = painel.locator("button", { hasText: "Assistente de aeronave…" });
  ok(R("o painel da Aeronave tem o botão do assistente"), await abrirBotao.isVisible());
  await captura("1-painel");
  await medir("painel vazio", "#painel-comando");
  await tocar(abrirBotao);
  await janela.waitFor();
  ok(R("a janela abre"), await janela.isVisible());
  await captura("2-janela");
  await medir("janela", ".dialogo-assistente");

  // ---------- erro no campo ----------
  const campo = (c) => janela.locator(`#as-${c}`);
  const calcular = janela.locator('[data-b="calcular"]');
  await tocar(calcular);
  ok(R("massa e envergadura vazias: erro no campo"), (await janela.locator('[data-erro="massa"]:not([hidden]), [data-erro="envergaduraMax"]:not([hidden])').count()) === 2);
  await campo("massa").fill("1,5");
  await campo("envergaduraMax").fill("1500");
  await campo("vEstol").fill("40");
  await tocar(calcular);
  const erroCampo = janela.locator("[data-erro]:not([hidden])");
  ok(R("estol ≥ cruzeiro: erro no campo"), (await erroCampo.count()) > 0, (await erroCampo.first().innerText().catch(() => "")));
  await captura("3-erro", erroCampo.first());
  await campo("vEstol").fill("9");

  // ---------- calcular ----------
  await vigiar();
  let t0 = Date.now();
  await tocar(calcular);
  const aplicar = janela.locator('[data-b="aplicar"]');
  await aplicar.waitFor({ timeout: 90000 });
  const tCalc = Date.now() - t0;
  const longa = await maiorTarefa();
  ok(R("calcular não trava a tela (tarefa mais longa < 200 ms)"), longa < 200, `${longa} ms; resultado em ${(tCalc / 1000).toFixed(1)} s`);
  const cartao = async (v) => (await janela.locator(`[data-v="${v}"] b`).innerText()).trim();
  for (const v of ["area", "envergadura", "estol", "cg", "margem", "pn", "pnFormula", "pnMalha", "cauda"]) ok(R(`cartão ${v} preenchido`), /\d/.test(await cartao(v)), await cartao(v));
  await captura("4-resultado", aplicar);
  await medir("resultado", ".dialogo-assistente");

  // campo editado invalida o resultado
  await campo("massa").fill("1,6");
  ok(R("mudou um campo: Criar fica desligado"), await aplicar.isDisabled());
  await campo("massa").fill("1,5");
  await tocar(calcular);
  await janela.locator('[data-b="aplicar"]:not([disabled])').waitFor({ timeout: 90000 });

  // ---------- criar ----------
  t0 = Date.now();
  await tocar(aplicar);
  await janela.waitFor({ state: "detached" });
  await pronto(p);
  const tipos = (await partes()).map((f) => f.tipo).sort().join(",");
  ok(R("a aeronave nasce com as partes"), (await partes()).length >= 4, `${tipos}; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok(R("os dados do assistente ficam no grupo"), !!(await grupo())?.assistente?.condicao);
  ok(R("sem peça com erro"), (await p.locator(".com-erro, .erro-recurso").count()) === 0);
  if (modo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));

  // ---------- pré-dimensionamento no painel ----------
  const previa = painel.locator(".aer-previs");
  await previa.waitFor();
  const semEspera = async () => { await p.waitForFunction(() => !document.querySelector(".aer-espera"), null, { timeout: 90000 }); await p.waitForTimeout(300); };
  await semEspera();
  const numero = async (k) => (await previa.locator(`tr[data-n="${k}"] td`).first().innerText()).trim();
  ok(R("o bloco mostra o rótulo e a margem"), /Pré-dimensionamento/.test(await previa.innerText()) && /\d/.test(await numero("margem")), await numero("margem"));
  ok(R("ponto neutro da malha no painel"), /\d/.test(await numero("hNeutroMalha").catch(() => "")));
  ok(R("vistas com PN e CM"), (await painel.locator(".aer-vistas .aer-pn").count()) >= 1 && (await painel.locator(".aer-vistas .aer-cg").count()) >= 1);
  await captura("5-previa", previa);
  await captura("6-vistas", painel.locator(".aer-vistas"));
  await medir("painel com o pré-dimensionamento", "#painel-comando");

  // massa informada: o centro de massa passa a ser medido
  await tocar(previa.getByRole("button", { name: "+ Massa", exact: true }));
  const linha = previa.locator(".aer-massa").first();
  await linha.locator('[data-m="massa"]').fill("300");
  await linha.locator('[data-m="x"]').fill("40");
  await linha.locator('[data-m="x"]').dispatchEvent("change");
  await p.waitForTimeout(400);
  await semEspera();
  ok(R("massa informada: x do centro de massa 40 mm"), /^40\b/.test(await numero("xCg")), await numero("xCg"));
  await tocar(previa.getByRole("button", { name: "+ Massa da Peça" }));
  await previa.locator(".aer-massa").nth(1).waitFor({ timeout: 60000 });
  await semEspera();
  ok(R("massa da Peça entra como ponto"), (await grupo()).assistente.massas.length === 2, JSON.stringify((await grupo()).assistente.massas[1]));
  ok(R("massa da Peça sem material diz que é estimativa"), /não é peso medido.*1 g\/cm³.*maciço/.test(await previa.locator(".aer-massa").nth(1).innerText()));
  await captura("7-massas", previa.locator(".aer-massa").first());
  await medir("massas", "#painel-comando");
  await tocar(previa.locator(".aer-massa").nth(1).locator(":scope > button"));
  await semEspera();
  ok(R("✕ tira a massa"), (await grupo()).assistente.massas.length === 1);

  // ---------- editar uma parte muda os números, sem refazer o assistente ----------
  const margem0 = await numero("margem"), area0 = await numero("area");
  const asa = (await partes()).find((f) => f.tipo === "asa" && f.papel !== "estabilizador" && f.papel !== "deriva");
  await tocar(painel.locator(".aer-nome", { hasText: new RegExp(`^${asa.nome}$`) }).first());
  await p.waitForTimeout(600);
  await pronto(p);
  if (modo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));
  const corda = painel.locator("table input, .asa-tabela input, input").filter({ hasNot: p.locator("x") });
  const mudou = await p.evaluate((id) => {
    // a corda de todas as estações da asa, 20 % maior, pelo mesmo caminho de um campo do painel
    const i = [...document.querySelectorAll("#painel-comando input")].find((e) => /corda/i.test(e.getAttribute("aria-label") || e.closest("label")?.textContent || ""));
    if (!i) return [...document.querySelectorAll("#painel-comando input")].map((e) => e.getAttribute("aria-label") || e.closest("label")?.textContent?.trim()).slice(0, 30).join("|");
    i.value = String(Math.round(parseFloat(i.value.replace(",", ".")) * 1.2));
    i.dispatchEvent(new Event("input", { bubbles: true }));
    i.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, asa.id);
  ok(R("corda da asa editada no painel da parte"), mudou === true, String(mudou));
  await pronto(p);
  await tocar(painel.locator(".pc-ok"));
  await pronto(p);
  if (modo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));
  await previa.waitFor();
  await semEspera();
  ok(R("os números acompanham a edição"), (await numero("area")) !== area0, `área ${area0} → ${await numero("area")}; margem ${margem0} → ${await numero("margem")}`);

  // ---------- trocar as partes ----------
  const idsAntes = (await partes()).map((f) => f.id).join();
  await tocar(abrirBotao);
  await janela.waitFor();
  await tocar(calcular);
  await janela.locator('[data-b="aplicar"]').waitFor({ timeout: 90000 });
  ok(R('com partes o botão diz "Trocar as partes"'), /Trocar as partes/.test(await aplicar.innerText()));
  await tocar(aplicar);
  await p.locator(".wjc-pergunta").waitFor();
  await captura("8-confirmar");
  await tocar(p.locator(".wjc-pergunta button", { hasText: "Manter como está" }));
  await p.waitForTimeout(500);
  ok(R("recusar mantém as partes e a janela"), (await janela.isVisible()) && (await partes()).map((f) => f.id).join() === idsAntes);
  await tocar(aplicar);
  await p.locator(".wjc-pergunta").waitFor();
  await tocar(p.locator(".wjc-pergunta button", { hasText: /^Trocar$/ }));
  await janela.waitFor({ state: "detached" });
  await pronto(p);
  ok(R("confirmar troca as partes e mantém as massas"), (await partes()).map((f) => f.id).join() !== idsAntes && (await grupo()).assistente.massas.length === 1);

  // ---------- ✓, ↶ ----------
  if (modo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));
  await tocar(painel.locator(".pc-ok"));
  await pronto(p);
  ok(R("✓ fecha com a aeronave na peça"), (await partes()).length >= 4);
  await captura("9-peca");
  await tocar(p.locator("#btn-desfazer"));
  await pronto(p);
  ok(R("um ↶ depois do ✓ tira o que o painel fez"), (await doc()).features.length === 0, `${(await doc()).features.length}`);

  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  for (const modo of (process.env.SO ?? "tablet,celular,computador").split(",")) {
    try { await rodar(b, modo); }
    catch (e) { ok(`[${modo}] roteiro parou: ${e.message.split("\n").slice(0, 3).join(" ")}`, false); }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total} verificações`);
  process.exit(falhas ? 1 : 0);
})();
