// Roteiro da malha de vórtices ligada ao app (docs/funcional/aerofolios.md §13.1), no tablet 1280×800 (dedo): a janela
// "Sustentação e arrasto" pela Toolbox e pelo painel da Asa, a asa comum, a asa guiada por curvas, a recusa dos dois
// lados do V e o tempo. Uso: pnpm dev --port 5199 e depois: node scripts/roteiro-vortices-botao.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: PASTA ? 2 : 1, serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => ok(`erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && ok(`erro no console: ${m.text().slice(0, 200)}`, false));
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForTimeout(3000);

  const pronto = async () => {
    await p.waitForTimeout(400);
    for (let i = 0; i < 400; i++) { if (!(await p.evaluate(() => window.__cad.kernel().ocupado))) break; await p.waitForTimeout(150); }
    await p.waitForTimeout(300);
  };
  const tocar = async (l) => { await l.scrollIntoViewIfNeeded(); await l.tap(); };
  const captura = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${nome}.png` }); };
  const janela = p.locator(".dialogo-vortices");
  const terminou = async () => {
    await p.waitForSelector(".mv-andamento", { state: "hidden", timeout: 90000 });
    await p.waitForFunction(() => document.querySelector("[data-tempo]")?.textContent && !document.querySelector("[data-saida]").classList.contains("mv-velho"), null, { timeout: 90000 });
  };
  const cartao = (id) => p.locator(`.mv-cartao[data-v="${id}"] b`).innerText();
  const fechar = () => tocar(janela.locator('[data-b="fechar"]'));
  const aba = async () => tocar(p.getByRole("tab", { name: "Toolbox" }).or(p.locator("button", { hasText: /^Toolbox$/ })).first());
  const botaoToolbox = () => p.locator("button", { hasText: /^Sustentação e arrasto…/ }).first();
  const menores = () => p.evaluate(() => [...document.querySelectorAll(".dialogo-vortices :is(button, input:not([type=checkbox]), select, label.pf-chave)")]
    .filter((e) => e.offsetParent && Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height) < 43.5).map((e) => e.outerHTML.slice(0, 80)));
  const cortados = () => p.evaluate(() => [".dialogo-vortices", ".mv-corpo", ".mv-resultados", ".mv-entradas"].filter((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return e.scrollWidth - e.clientWidth > 1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }));

  // ---------- Toolbox sem asa ----------
  await aba();
  await captura("1-toolbox");
  const bt = botaoToolbox();
  await bt.scrollIntoViewIfNeeded();
  const r = await bt.boundingBox();
  ok("Toolbox: botão com alvo de 44 px ou mais", r.width >= 43.5 && r.height >= 43.5, `${Math.round(r.width)}×${Math.round(r.height)}`);
  await tocar(bt);
  await janela.waitFor();
  await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.includes("não tem asa"));
  ok("Toolbox sem asa: a janela diz para criar uma", true);
  await captura("2-sem-asa");
  await fechar();
  ok("fechou", (await p.locator(".vortices-fundo").count()) === 0);

  // ---------- asa comum, pelo painel ----------
  await aba();
  await tocar(p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]'));
  await tocar(p.locator(".popover button", { hasText: /^\s*Asa\s*$/ }).first());
  await pronto();
  const painel = p.locator("#painel-comando");
  ok("painel da Asa aberto", (await painel.locator(".pc-titulo").innerText()) === "Asa");
  const doPainel = painel.getByRole("button", { name: "Sustentação, arrasto induzido, momento e ponto neutro" });
  await doPainel.scrollIntoViewIfNeeded();
  const rp = await doPainel.boundingBox();
  ok("painel: botão com alvo de 44 px ou mais", rp.height >= 43.5, `${Math.round(rp.width)}×${Math.round(rp.height)}`);
  await captura("3-painel-asa");
  let t0 = Date.now();
  await tocar(doPainel);
  await janela.waitFor();
  await terminou();
  console.log(`  asa comum, do toque à curva pronta: ${Date.now() - t0} ms; ${await p.locator("[data-tempo]").innerText()}`);
  ok("cinco gráficos", (await p.locator(".pl-grafico").count()) === 5);
  const hip = await p.locator("[data-hipoteses]").innerText();
  ok("hipóteses em texto curto", ["Ar seco", "1/4 da corda", "soma o outro lado", "−4° a 12°", "Winglet e superfícies móveis"].every((t) => hip.includes(t)), hip);
  ok("alvos de 44 px na janela", !(await menores()).length, JSON.stringify(await menores()));
  ok("nada cortado", !(await cortados()).length, JSON.stringify(await cortados()));
  await captura("4-asa-comum");
  await p.locator("[data-g=mv-cl-alfa]").scrollIntoViewIfNeeded();
  await tocar(p.locator("[data-g=mv-cl-alfa] .pl-svg"));
  ok("toque lê a curva", (await p.locator("[data-g=mv-cl-alfa] .pl-balao").innerText()).includes("α "));
  await captura("5-curvas");
  await fechar();
  ok("fechou e o painel da Asa continua", (await p.locator(".vortices-fundo").count()) === 0 && (await painel.locator(".pc-titulo").innerText()) === "Asa");
  await tocar(painel.locator(".pc-ok"));
  await pronto();

  // ---------- asa guiada por curvas e V em duas partes ----------
  await p.evaluate(async () => {
    const M = await import("/src/model.ts"), op = await import("/src/esboco/operacoes.ts");
    const { asaRetangular } = await import("/src/aerofolios/asa.ts");
    const { perfilNaca } = await import("/src/aerofolios/perfil.ts");
    const d = M.documentoVazio();
    const curva = (i, x0, x1) => {
      const e = M.novoEsboco(i, { tipo: "plano", plano: "XZ", deslocamento: 0 });
      op.linha(e, op.ponto(e, { x: x0, y: 0 }), op.ponto(e, { x: x1, y: -500 }));
      return e;
    };
    const ataque = curva(1, 0, 60), fuga = curva(2, 200, 160);
    const asa = (i, nome, mais) => {
      const f = M.novaFeature("asa", i);
      asaRetangular(f, perfilNaca("2412"));
      return Object.assign(f, { nome }, mais);
    };
    const v = (i, nome, giro) => asa(i, nome, { espelhar: false, inteira: false, pose: { x: 600, y: 40, z: 0, giro } });
    d.features.push(ataque, fuga,
      asa(1, "Asa guiada", { guiada: true, curvaAtaque: { tipo: "esboco", id: ataque.id }, curvaFuga: { tipo: "esboco", id: fuga.id } }),
      v(2, "V esquerdo", 35), v(3, "V direito", 145));
    window.__cad.abrir(d);
  });
  await pronto();
  await aba();
  t0 = Date.now();
  await tocar(botaoToolbox());
  await janela.waitFor();
  await terminou();
  console.log(`  asa guiada, do toque à curva pronta: ${Date.now() - t0} ms; ${await p.locator("[data-tempo]").innerText()}`);
  const ref = await cartao("ref");
  ok("asa guiada entra com a planta das curvas (15 dm², 1 000 mm)", ref === "15,00 dm²", ref);
  ok("sem erro", (await p.locator(".mv-erro").innerText()) === "");
  await captura("6-asa-guiada");
  await tocar(janela.locator("label.pf-chave", { hasText: "V esquerdo" }));
  await terminou();
  await tocar(janela.locator("label.pf-chave", { hasText: "V direito" }));
  await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.includes("dois lados"), null, { timeout: 60000 });
  const msg = await p.locator(".mv-erro").innerText();
  ok("os dois lados do V como partes separadas: recusados com mensagem clara", msg.includes("V esquerdo") && msg.includes("V direito") && msg.includes("deixe só um"), msg);
  ok("sem números da conta recusada", (await p.locator(".mv-cartao").count()) === 0);
  await captura("7-recusa-v");
  await fechar();

  await b.close();
  console.log(`\n${total - falhas}/${total} conferências`);
  process.exit(falhas ? 1 : 0);
})();
