// Roteiro do Corpo aerodinâmico (F5b-1 e F5b-1b), no tablet (caneta e dedo) e no computador (mouse): criar, Forma
// (Revolução só com simétricos × Extrusão plano médio com qualquer perfil) e a troca entre elas, diâmetro travado/livre, ângulo, furo (e o inválido), "=variável", WJFlow, ✕, ↶, Ctrl+Z, editar o
// esboço e a Revolução, e a regressão dos comandos comuns (Extrusão e Asa: criar, cancelar, confirmar, editar).
//   pnpm dev --port 5199 e depois: node scripts/roteiro-corpo-aero.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (nome, cond, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

async function rodar(b, modo) {
  const tablet = modo !== "computador";
  const R = (n) => `[${modo}] ${n}`;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: tablet, isMobile: tablet, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const cdp = await ctx.newCDPSession(p);
  p.on("pageerror", (e) => ok(R(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(R(`erro no console: ${m.text().slice(0, 200)}`), false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, tablet ? "tablet" : "computador");
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);

  const espera = (ms = 500) => p.waitForTimeout(ms);
  const pronto = async () => {
    for (let i = 0; i < 150; i++) {
      await espera(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await espera(400);
  };
  const clicar = async (l) => {
    if (modo === "computador") await l.click();
    else if (modo === "dedo") await l.tap();
    else {
      await l.evaluate((e) => e.scrollIntoView({ block: "center", inline: "nearest" })); // fora de baixo do cabeçalho fixo do painel
      const c = await l.boundingBox();
      const ev = (type, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x: c.x + c.width / 2, y: c.y + c.height / 2, button: "left", buttons, clickCount: 1, pointerType: "pen" });
      await ev("mouseMoved", 0);
      await ev("mousePressed", 1);
      await ev("mouseReleased", 0);
    }
    await espera(400);
  };
  const doc = () => p.evaluate(() => {
    const d = window.__cad.doc();
    const e = d.features.find((f) => f.nome === "Perfil do corpo");
    const rev = d.features.find((f) => f.nome === "Corpo aerodinâmico");
    return {
      tipos: d.features.map((f) => f.tipo), nomes: d.features.map((f) => f.nome), angulo: rev?.angulo,
      corda: e?.restricoes.find((r) => r.tipo === "distancia")?.valor, expr: e?.restricoes.find((r) => r.tipo === "distancia")?.expr,
      perfil: e?.geos.find((g) => g.tipo === "aerofolio")?.perfil.nome,
      altura: Math.max(0, ...(e?.geos.find((g) => g.tipo === "aerofolio")?.perfil.extradorso.map((q) => q[1]) ?? [0])),
      metade: e?.geos.find((g) => g.tipo === "aerofolio")?.metade,
      fuga: e?.geos.find((g) => g.tipo === "aerofolio")?.fugaMinima,
      largura: d.features.find((f) => f.tipo === "extrusao")?.profundidade,
      condicao: d.features.find((f) => f.tipo === "extrusao")?.condicao?.tipo,
    };
  });
  const erros = () => p.evaluate(() => [...document.querySelectorAll("#arvore li.com-erro, #arvore li.com-aviso")].map((li) => li.title || li.textContent));
  const painel = p.locator("#painel-comando");
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first().locator("input").first();
  const chave = (rot) => painel.locator(":has(> input[type=checkbox])", { hasText: rot }).first().locator("input[type=checkbox]");
  const digitar = async (rot, v) => {
    const i = campo(rot);
    await clicar(i);
    await i.fill(String(v));
    await i.dispatchEvent("change");
    await i.evaluate((e) => e.blur());
    await pronto();
  };
  const texto = () => painel.innerText();
  const okCmd = async () => { await clicar(p.locator("#cc-ok")); await pronto(); };
  const xCmd = async () => { await clicar(p.locator("#cc-cancelar")); await pronto(); };
  const aberto = () => p.locator("#painel-comando:visible").count().then((n) => n > 0);
  const tecla = async (t) => { await p.keyboard.press(t); await pronto(); };
  const faixa = async (aba, nome) => {
    await clicar(p.getByRole("tab", { name: aba }));
    await clicar(p.locator("#faixa-comandos button", { hasText: nome }).first());
  };
  // Asa e Corpo ficam no menu ▾ do botão Aeronave
  const doMenuAeronave = async (nome) => {
    await clicar(p.getByRole("tab", { name: "Toolbox" }));
    await clicar(p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]'));
    await clicar(p.locator(".popover button", { hasText: nome }).first());
  };
  const seletor = p.locator(".dialogo-perfis");
  const escolher = async (digitos) => {
    await seletor.waitFor();
    await p.locator("#pf-nome").fill(digitos);
    await espera();
    await clicar(seletor.getByText(`NACA ${digitos}`, { exact: true }).first());
    await clicar(seletor.locator('button[data-b="usar"]').first());
    await pronto();
  };
  const novoCorpo = async () => { await doMenuAeronave("Corpo aerodinâmico"); await escolher("0012"); };
  const item = (nome) => p.locator("#arvore li", { hasText: nome }).last();
  const expandir = async (nome) => {
    const seta = p.locator("#arvore li", { hasText: nome }).first().locator(".item-seta");
    if (await seta.count()) await clicar(seta);
  };
  const editarRecurso = async (nome) => {
    const li = p.locator("#arvore li", { hasText: nome }).first();
    await clicar(li);
    const botao = p.locator('button:visible[title*="Editar recurso"], button:visible:has-text("Editar recurso")').first();
    if (!(await botao.count())) await li.click({ button: "right" });
    await clicar(botao);
    await pronto();
  };

  const forma = () => painel.locator("label.campo", { hasText: /^\s*Forma/ }).locator("select");
  const mudarForma = async (v) => { await forma().selectOption(v); await pronto(); };

  // ---------- 1. botão, seletor com todos os perfis ----------
  await clicar(p.getByRole("tab", { name: "Toolbox" }));
  ok(R("Asa e Corpo não aparecem soltos na faixa"), !(await p.locator("#faixa-comandos button", { hasText: /^\s*(Asa|Corpo aerodinâmico)\s*$/ }).count()));
  const seta = p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]'), bs = await seta.boundingBox();
  if (tablet) ok(R("seta do botão Aeronave com 44 px ou mais"), bs.height >= 43.5 && bs.width >= 43.5, `${bs.width}×${bs.height}`);
  await clicar(seta);
  ok(R("menu com Aeronave, Asa e Corpo aerodinâmico"), (await p.locator(".popover button").allInnerTexts()).map((x) => x.trim()).join() === "Aeronave,Asa,Corpo aerodinâmico");
  const botaoCorpo = p.locator(".popover button", { hasText: "Corpo aerodinâmico" });
  await clicar(botaoCorpo);
  await seletor.waitFor();
  ok(R("o botão continua Aeronave depois de usar o menu"), (await p.locator("#faixa-comandos button[title^='Aeronave — ']").count()) === 1);
  ok(R("seletor mostra todos os perfis"), !(await p.locator("#pf-sim").isDisabled()));
  await p.locator("#pf-nome").fill("2412");
  await espera(700);
  ok(R("2412 aparece no seletor"), (await seletor.getByText("NACA 2412", { exact: true }).count()) === 1);
  await p.keyboard.press("Escape");
  await espera(700);
  ok(R("cancelar o seletor não cria nada"), !(await doc()).tipos.length && !(await aberto()));

  // ---------- 1b. arqueado abre em Extrusão; troca para Revolução segura o ✓ ----------
  await doMenuAeronave("Corpo aerodinâmico");
  await escolher("2412");
  let d = await doc();
  ok(R("arqueado abre em Extrusão plano médio"), d.tipos.join() === "esboco,extrusao" && d.condicao === "planoMedio" && !d.metade && d.fuga === 0.8 && !(await erros()).length, JSON.stringify(d));
  ok(R("painel da extrusão: altura e largura, sem ângulo nem furo"), (await forma().inputValue()) === "extrusao" && /Altura:/.test(await texto()) && /Largura total/.test(await texto()) && !/Furo traseiro/.test(await texto()) && !/Ângulo/.test(await texto()));
  await digitar("Largura", 40);
  ok(R("largura 40"), (await doc()).largura === 40 && !(await erros()).length);
  await digitar("Bordo de fuga", 0);
  ok(R("fuga 0"), (await doc()).fuga === 0);
  await clicar(chave("proporção do perfil"));
  await pronto();
  await digitar("Altura", 50);
  d = await doc();
  ok(R("altura livre de 50 com o nome dizendo"), /altura escalada para 25 %/.test(d.perfil) && !(await erros()).length, d.perfil);
  await mudarForma("revolucao");
  ok(R("Revolução com arqueado: motivo no painel"), /arqueado/.test(await texto()), (await texto()).slice(0, 200));
  ok(R("a forma não muda sozinha nem o perfil"), (await forma().inputValue()) === "revolucao" && (await doc()).tipos.join() === "esboco,extrusao");
  await okCmd();
  ok(R("✓ fica seguro"), await aberto());
  if (PASTA && modo === "caneta") await p.screenshot({ path: `${PASTA}/corpo-motivo.png` });
  await tecla("Control+z");
  ok(R("↶ volta para a Extrusão"), (await forma().inputValue()) === "extrusao" && !/arqueado/.test(await texto()));
  await mudarForma("revolucao");
  await clicar(painel.locator("button", { hasText: "Trocar perfil" }));
  await seletor.waitFor();
  ok(R("Trocar perfil na Revolução trava em simétricos"), (await p.locator("#pf-sim").isChecked()) && (await p.locator("#pf-sim").isDisabled()));
  await escolher("0012");
  d = await doc();
  ok(R("com perfil simétrico vira Revolução, sem sobra"), d.tipos.join() === "esboco,revolucao" && d.metade && !(await erros()).length, JSON.stringify([d.tipos, await erros()]));
  await mudarForma("extrusao");
  d = await doc();
  ok(R("de volta à Extrusão, mesmos nomes"), d.tipos.join() === "esboco,extrusao" && d.nomes.join() === "Perfil do corpo,Corpo aerodinâmico" && d.largura === 40, JSON.stringify([d.tipos, d.nomes, d.largura]));
  if (PASTA && modo === "caneta") await p.screenshot({ path: `${PASTA}/corpo-extrusao.png` });
  await okCmd();
  ok(R("✓ confirma a extrusão"), !(await aberto()) && !(await erros()).length);
  await tecla("Control+z");
  ok(R("Ctrl+Z depois do ✓ desfaz tudo"), !(await doc()).tipos.length, `${(await doc()).tipos}`);
  await novoCorpo();
  await mudarForma("extrusao");
  await xCmd();
  ok(R("✕ depois de trocar de forma não deixa nada"), !(await doc()).tipos.length && !(await aberto()));

  // ---------- 2. criar, ✕ ----------
  await novoCorpo();
  d = await doc();
  ok(R("cria esboço + Revolução"), d.tipos.join() === "esboco,revolucao" && d.corda === 200 && d.angulo === 360 && !(await erros()).length, JSON.stringify([d.tipos, d.corda, await erros()]));
  ok(R("painel aberto com o diâmetro travado"), (await aberto()) && /Diâmetro máximo: 24/.test(await texto()));
  if (tablet) {
    const baixos = await p.evaluate(() => [...document.querySelectorAll("#painel-comando button, #painel-comando label.interruptor, #painel-comando label.campo, #cc-ok, #cc-cancelar")]
      .filter((e) => e.offsetParent && !e.closest(".num button")).map((e) => [(e.textContent || e.id).trim().slice(0, 25), e.getBoundingClientRect().height]).filter(([, h]) => h > 0 && h < 43.5));
    ok(R("alvos do painel com 44 px ou mais"), !baixos.length, JSON.stringify(baixos));
  }
  if (PASTA && modo === "caneta") await p.screenshot({ path: `${PASTA}/corpo-1.png` });
  await xCmd();
  d = await doc();
  ok(R("✕ não deixa nada na árvore"), !d.tipos.length && !(await aberto()) && !(await item("Corpo aerodinâmico").count()), `${d.tipos}`);

  // ---------- 3. campos, ↶ ----------
  await novoCorpo();
  await digitar("Comprimento", 300);
  ok(R("comprimento 300"), (await doc()).corda === 300 && /36/.test(await texto()));
  await tecla("Control+z");
  ok(R("↶ no painel volta o passo sem fechar"), (await doc()).corda === 200 && (await aberto()) && (await campo("Comprimento").inputValue()) === "200", `${(await doc()).corda}`);
  await tecla("Control+y");
  ok(R("refazer no painel"), (await doc()).corda === 300 && (await aberto()));

  const alturaTravada = (await doc()).altura;
  await clicar(chave("proporção do perfil"));
  await pronto();
  await digitar("Diâmetro máximo", 60);
  d = await doc();
  ok(R("diâmetro livre escala a espessura"), /escalada/.test(d.perfil) && Math.abs(d.altura - alturaTravada * (60 / 36)) < 0.002 && !(await erros()).length, JSON.stringify([d.perfil, d.altura]));
  await digitar("Ângulo", 270);
  ok(R("ângulo menor que 360°"), (await doc()).angulo === 270 && !(await erros()).length, JSON.stringify(await erros()));

  // ---------- 4. furo ----------
  await clicar(chave("Furo traseiro"));
  await pronto();
  d = await doc();
  ok(R("furo cria esboço + corte"), d.tipos.join() === "esboco,revolucao,esboco,revolucao" && !(await erros()).length, JSON.stringify([d.tipos, await erros()]));
  ok(R("painel diz quanto a ponta recua"), /antes da cauda/.test(await texto()));
  if (PASTA && modo === "caneta") await p.screenshot({ path: `${PASTA}/corpo-2.png` });
  await digitar("Diâmetro(?! máximo| na)", 80);
  ok(R("furo maior que o corpo mostra o motivo"), /precisa ser menor/.test(await texto()), (await texto()).replace(/\n+/g, " | ").slice(0, 300) + " campos " + (await campo("Diâmetro(?! máximo| na)").inputValue()) + "/" + (await campo("Diâmetro máximo").inputValue()));
  await okCmd();
  ok(R("furo inválido segura o ✓"), await aberto());
  await digitar("Diâmetro(?! máximo| na)", 6);
  ok(R("furo válido de novo, sem erro"), !/precisa ser menor/.test(await texto()) && !(await erros()).length);
  await okCmd();
  d = await doc();
  ok(R("✓ confirma o corpo com furo"), !(await aberto()) && d.tipos.length === 4 && !(await erros()).length, JSON.stringify([d.tipos, await erros()]));
  await tecla("Control+z");
  d = await doc();
  ok(R("Ctrl+Z depois do ✓ desfaz o corpo inteiro"), !d.tipos.length, `${d.tipos}`);
  await tecla("Control+y");
  ok(R("Ctrl+Y devolve o corpo"), (await doc()).tipos.length === 4);
  await tecla("Control+z");

  // ---------- 5. expressão e WJFlow ----------
  await p.evaluate(() => {
    const d = JSON.parse(JSON.stringify(window.__cad.doc()));
    d.variaveis = [{ nome: "Fus", expr: "250" }];
    window.__cad.abrir(d);
  });
  await pronto();
  await novoCorpo();
  await digitar("Comprimento", "=Fus");
  d = await doc();
  ok(R("=variável comanda a corda e fica na cota"), d.corda === 250 && d.expr === "=Fus" && !(await erros()).length, JSON.stringify([d.corda, d.expr]));
  const [nova] = await Promise.all([
    ctx.waitForEvent("page", { timeout: 6000 }).catch(() => null),
    clicar(painel.locator("button", { hasText: "Abrir no WJFlow" })),
  ]);
  await espera(1500);
  const urlFlow = nova?.url() ?? p.url();
  ok(R("Abrir no WJFlow abre o WJFlow"), /\/flow\//.test(urlFlow), urlFlow);
  await nova?.close();
  await okCmd();
  ok(R("✓ com expressão"), !(await aberto()) && (await doc()).expr === "=Fus");

  // ---------- 6. editar o esboço e a Revolução depois ----------
  await editarRecurso("Corpo aerodinâmico");
  ok(R("editar a Revolução abre o painel dela"), (await aberto()) && /Revolu/.test(await texto()), (await texto()).slice(0, 30).replace(/\n/g, " "));
  await digitar("Ângulo", 180);
  await okCmd();
  ok(R("ângulo editado"), (await doc()).angulo === 180 && !(await erros()).length);
  await expandir("Corpo aerodinâmico");
  await item("Perfil do corpo").dispatchEvent("dblclick");
  await pronto();
  ok(R("o esboço do corpo abre para editar, sem conflito"), await p.evaluate(() => !!window.__cad.editor() && !window.__cad.editor().estado.conflitantes.length));
  await clicar(p.locator("#canto-confirmacao button:visible").first());
  await pronto();
  ok(R("sai do esboço sem erro"), !(await erros()).length && (await doc()).tipos.join() === "esboco,revolucao");

  // ---------- 7. regressão: Extrusão ----------
  await p.evaluate(async () => {
    const m = await import("/src/model.ts");
    const e = m.novoEsboco(9, { tipo: "plano", plano: "XY", deslocamento: 0 });
    e.nome = "Retângulo";
    e.pontos.push({ id: "q1", x: 0, y: 0 }, { id: "q2", x: 40, y: 0 }, { id: "q3", x: 40, y: 20 }, { id: "q4", x: 0, y: 20 });
    [["q1", "q2"], ["q2", "q3"], ["q3", "q4"], ["q4", "q1"]].forEach(([p1, p2], i) => e.geos.push({ id: `l${i}`, tipo: "linha", p1, p2 }));
    const d = JSON.parse(JSON.stringify(window.__cad.doc()));
    d.features = [e];
    window.__cad.abrir(d);
  });
  await pronto();
  const extrudar = async () => {
    await clicar(item("Retângulo"));
    await faixa("Features", /Ressalto|Extru/);
    await pronto();
  };
  await extrudar();
  ok(R("Extrusão: painel abre"), await aberto());
  await xCmd();
  ok(R("Extrusão: ✕ não deixa recurso"), (await doc()).tipos.join() === "esboco" && !(await aberto()), `${(await doc()).tipos}`);
  await extrudar();
  await okCmd();
  ok(R("Extrusão: ✓ confirma"), (await doc()).tipos.join() === "esboco,extrusao" && !(await erros()).length);
  const extr = () => p.evaluate(() => JSON.stringify(window.__cad.doc().features.find((f) => f.tipo === "extrusao")));
  const antes = await extr();
  await editarRecurso(/Extrus/);
  await digitar("(D1|Profundidade)", 33);
  ok(R("Extrusão: edição muda o valor"), (await extr()) !== antes);
  await xCmd();
  ok(R("Extrusão: ✕ na edição volta ao que era"), (await extr()) === antes);
  await tecla("Control+z");
  ok(R("Extrusão: Ctrl+Z desfaz a criação"), (await doc()).tipos.join() === "esboco", `${(await doc()).tipos}`);

  // ---------- 8. regressão: Asa ----------
  const novaAsa = async () => { await doMenuAeronave(/^\s*Asa\s*$/); if (await seletor.count()) await escolher("0012"); await pronto(); };
  await novaAsa();
  ok(R("Asa: painel abre"), (await aberto()) && (await doc()).tipos.includes("asa"), `${(await doc()).tipos}`);
  await xCmd();
  ok(R("Asa: ✕ não deixa recurso"), !(await doc()).tipos.includes("asa") && !(await aberto()));
  await novaAsa();
  await okCmd();
  ok(R("Asa: ✓ confirma"), (await doc()).tipos.includes("asa") && !(await aberto()) && !(await erros()).length, JSON.stringify(await erros()));
  await editarRecurso("Asa");
  ok(R("Asa: edição abre o painel"), await aberto());
  await okCmd();
  ok(R("Asa: ✓ da edição"), !(await aberto()) && !(await erros()).length);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const a of (process.env.MODOS ?? "caneta,dedo,computador").split(",")) {
    try {
      await rodar(b, a);
    } catch (e) {
      ok(`[${a}] roteiro interrompido: ${e.message.split("\n").slice(0, 4).join(" | ")}`, false);
    }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total} conferências ok`);
  process.exit(falhas ? 1 : 0);
})();
