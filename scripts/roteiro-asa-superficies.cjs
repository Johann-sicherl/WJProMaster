// Roteiro das caixas "Superfícies móveis" e "Winglet" do painel da Asa (A10/A11, tela) no tablet (1280×800, toque),
// no celular e no computador: criar, editar, recusar e remover superfícies; variável global e calculadora; formas de
// winglet com os campos de cada uma; desenho em planta; ↶; e a asa de uma Aeronave.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-asa-superficies.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

async function sessao(b, perfil) {
  const toque = perfil !== "computador";
  const vista = perfil === "celular" ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const ctx = await b.newContext({ viewport: vista, hasTouch: toque, isMobile: toque, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => ok(`${perfil}: erro na página: ${e.message}`, false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, perfil);
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    await p.waitForTimeout(500);
    for (let i = 0; i < 300; i++) {
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
      await p.waitForTimeout(150);
    }
    await p.waitForTimeout(400);
  };
  const tocar = (l) => (toque ? l.tap() : l.click());
  const painel = p.locator("#painel-comando");
  const foto = async (nome) => PASTA && p.screenshot({ path: `${PASTA}/${perfil}-${nome}.png` });
  const asa = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__cad.doc().features.find((f) => f.tipo === "asa") ?? null)));
  const caixa = (titulo) => painel.locator(".pc-caixa", { has: p.locator(".pc-caixa-titulo span", { hasText: new RegExp(`^${titulo}$`) }) });
  const campo = (titulo, rot) => caixa(titulo).locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).locator("input");
  const digitar = async (c, v) => {
    await c.scrollIntoViewIfNeeded();
    await tocar(c);
    await c.fill(String(v));
    await c.press("Tab");
    await pronto();
  };
  const abrirCaixa = async (titulo) => {
    const t = caixa(titulo).locator(".pc-caixa-titulo");
    await t.scrollIntoViewIfNeeded();
    if ((await t.innerText()).includes("▸")) await tocar(t);
  };
  const botao = async (l) => {
    await l.scrollIntoViewIfNeeded();
    await tocar(l);
    await pronto();
  };
  const criarAsa = async () => {
    if (perfil === "celular") {
      // no celular a faixa de abas rola; o caminho é o mesmo
    }
    await tocar(p.getByRole("tab", { name: "Toolbox" }));
    await tocar(p.locator("#faixa-comandos button", { hasText: "Perfis aerodinâmicos" }).first());
    await p.locator(".dialogo-perfis").waitFor();
    await p.waitForTimeout(1000);
    await tocar(p.locator(".dialogo-perfis").getByText("NACA 2412", { exact: true }).first());
    await p.waitForTimeout(400);
    await tocar(p.locator(".dialogo-perfis button", { hasText: /^Usar/ }).first());
    await pronto();
  };
  return { ctx, p, toque, pronto, tocar, painel, foto, asa, caixa, campo, digitar, abrirCaixa, botao, criarAsa };
}

async function completo(b, perfil) {
  const s = await sessao(b, perfil);
  const { p, painel, asa, caixa, campo, digitar, botao, foto, tocar, pronto } = s;
  const sup = "Superfícies móveis", win = "Winglet";
  await s.criarAsa();
  ok(`${perfil}: painel da Asa aberto`, (await painel.locator(".pc-titulo").innerText()) === "Asa");
  const recolhidas = async () => (await painel.locator(".pc-caixa-titulo").allInnerTexts()).filter((t) => /Superfícies móveis|Winglet/.test(t));
  ok(`${perfil}: caixas recolhidas quando vazias`, (await recolhidas()).every((t) => t.includes("▸")), (await recolhidas()).join(" | "));

  // ---------- superfícies ----------
  await s.abrirCaixa(sup);
  const mais = async (nome) => botao(caixa(sup).locator(".asa-sup-mais").getByText(nome, { exact: true }));
  await mais("+ Flap");
  await mais("+ Aileron");
  let a = await asa();
  ok(`${perfil}: flap e aileron criados com medidas que cabem`, a.superficies?.length === 2 && a.superficies[0].tipo === "flap" && a.superficies[1].tipo === "aileron" && a.superficies[0].ate < a.superficies[1].de && !(await painel.locator("[data-sup] .prop-erro").count()), JSON.stringify(a.superficies?.map((x) => [x.tipo, x.de, x.ate])));
  ok(`${perfil}: desenho em planta com as superfícies nos dois lados`, (await caixa(sup).locator(".asa-planta-movel").count()) === 4);
  ok(`${perfil}: sem campo de outro tipo (articulação só no freio)`, !(await caixa("Flap 1").locator("label.campo", { hasText: "Articulação do freio" }).count()));
  const alvos = await painel.locator(".asa-sup-item, .asa-sup-mais button, .asa-formas button").evaluateAll((l) => l.filter((e) => e.offsetParent).map((e) => [e.textContent, e.getBoundingClientRect().height]).filter(([, h]) => h < 43.5));
  if (s.toque) ok(`${perfil}: botões com 44 px ou mais`, !alvos.length, JSON.stringify(alvos));
  await s.abrirCaixa(sup);
  await caixa(sup).scrollIntoViewIfNeeded();
  await foto("1-superficies");

  // recusa ao lado do campo, antes do ✓, e desenho atualizado a cada número
  await digitar(campo("Aileron 2", "Fim na envergadura"), 900);
  const erro = await caixa("Aileron 2").locator("[data-sup] .prop-erro").allInnerTexts();
  ok(`${perfil}: recusa em frase, ao lado do fim do trecho`, erro.some((t) => /ponta da asa fica a 500 mm/.test(t)), erro.join());
  ok(`${perfil}: lista marca a recusada`, (await caixa(sup).locator(".asa-sup-item.recusada").count()) === 1);
  await foto("2-recusa");
  await digitar(campo("Aileron 2", "Fim na envergadura"), 460);
  ok(`${perfil}: corrigido, a recusa sai`, !(await caixa("Aileron 2").locator("[data-sup] .prop-erro").count()));

  // deflexão, lado oposto, tipo
  await digitar(campo("Flap 1", "Deflexão"), 20);
  a = await asa();
  ok(`${perfil}: deflexão gravada`, a.superficies[0].deflexao === 20);
  ok(`${perfil}: curso livre informado`, /Gira sem encostar/.test(await caixa("Flap 1").innerText()));
  await caixa("Flap 1").locator("label.campo", { hasText: "Do outro lado" }).locator("select").selectOption("contrario");
  await pronto();
  ok(`${perfil}: lado oposto gravado`, (await asa()).superficies[0].ladoOposto === "contrario");
  await caixa("Flap 1").locator("label.campo", { hasText: "Tipo" }).locator("select").selectOption("freio");
  await pronto();
  a = await asa();
  ok(`${perfil}: trocar para freio traz a articulação e a faixa`, a.superficies[0].tipo === "freio" && a.superficies[0].corda <= 40 && a.superficies[0].posicao === 60 && (await caixa("Freio aerodinâmico 1").locator("label.campo", { hasText: "Articulação do freio" }).count()) === 1);
  ok(`${perfil}: rolagem mantida`, (await painel.evaluate((e) => e.parentElement.scrollTop)) > 100);
  await foto("3-freio");

  // ↶ desfaz só o último passo
  await botao(p.locator("#btn-desfazer, [title^='Desfazer']").first());
  ok(`${perfil}: ↶ devolve o flap`, (await asa()).superficies[0].tipo === "flap" && (await painel.locator(".pc-titulo").innerText()) === "Asa");

  // variável global e calculadora
  await p.evaluate(() => {
    const d = JSON.parse(JSON.stringify(window.__cad.doc()));
    d.variaveis = [...(d.variaveis ?? []), { nome: "Corte", expr: "30" }];
    window.__cad.doc().variaveis = d.variaveis;
  });
  await digitar(campo("Aileron 2", "Corda da superfície"), "=Corte");
  ok(`${perfil}: variável global no campo`, (await asa()).superficies[1].corda === 30 && (await caixa("Aileron 2").locator(".campo-globo").count()) === 1);
  ok(`${perfil}: calculadora no campo`, (await caixa("Aileron 2").locator("button.calc-botao, button[title*='alculadora'], button[aria-label*='alculadora']").count()) >= 5);
  await botao(caixa("Flap 1").locator("button", { hasText: /^Remover$/ }));
  a = await asa();
  ok(`${perfil}: remover leva a variável do aileron junto`, a.superficies.length === 1 && (await p.evaluate(() => Object.keys(window.__cad.doc().equacoes ?? {}).map((k) => k.split(".").slice(1).join(".")))).join() === "superficies.0.corda");

  // ---------- winglet ----------
  await s.abrirCaixa(win);
  const forma = async (f) => botao(caixa(win).locator(`.asa-formas button[data-forma="${f}"]`));
  ok(`${perfil}: nove formas e "nenhum", cada uma com desenho`, (await caixa(win).locator(".asa-formas button svg").count()) === 10);
  await caixa(win).scrollIntoViewIfNeeded();
  await foto("4-formas");
  await botao(caixa(sup).locator(".asa-sup-item").first());
  await digitar(campo("Aileron 2", "Fim na envergadura"), 440);
  await forma("inclinado");
  a = await asa();
  const rotulos = async () => (await caixa(win).locator(".campo .campo-rotulo").allInnerTexts()).map((t) => t.split(" (")[0]);
  ok(`${perfil}: inclinado com os campos dele e sem recusa`, a.winglet?.forma === "inclinado" && (await rotulos()).join("|") === "Altura|Inclinação|Raio da curva|Enflechamento no ¼ da corda|Corda na ponta|Torção|Perfil da ponta do winglet" && !(await caixa(win).locator("[data-winglet] .prop-erro").count()), (await rotulos()).join("|"));
  ok(`${perfil}: desenho com a ponta, em planta e de frente`, (await caixa(win).locator(".asa-planta-ponta").count()) === 2 && (await caixa(win).locator(".asa-planta-ponta-linha").count()) === 2);
  await caixa(win).scrollIntoViewIfNeeded();
  await foto("5-inclinado");
  await forma("placa");
  ok(`${perfil}: placa só com altura e espessura`, (await rotulos()).join("|") === "Altura da placa|Espessura da chapa", (await rotulos()).join("|"));
  await forma("duplo");
  ok(`${perfil}: duplo com a lâmina de baixo`, (await asa()).winglet.baixo.altura > 0 && (await rotulos()).some((t) => t.startsWith("Lâmina de baixo")));
  await forma("penas");
  ok(`${perfil}: penas com a inclinação da última, sem raio`, (await rotulos()).includes("Inclinação da última pena") && !(await rotulos()).includes("Raio da curva"));
  await foto("6-penas");
  await forma("vertical");
  await digitar(campo(win, "Raio da curva"), 1);
  const r = await caixa(win).locator("[data-winglet='raio'] .prop-erro").allInnerTexts();
  ok(`${perfil}: raio pequeno diz o mínimo, ao lado do raio`, r.some((t) => /mínimo aqui é/.test(t)), r.join());
  await foto("7-raio");
  await digitar(campo(win, "Raio da curva"), 20);
  // superfície até a ponta: o winglet não entra, e diz por quê
  await digitar(campo("Aileron 2", "Fim na envergadura"), 500);
  const t = await caixa(win).locator("[data-winglet] .prop-erro").allInnerTexts();
  ok(`${perfil}: aileron até a ponta avisa no winglet`, t.some((x) => /Termine a superfície antes/.test(x)), t.join());
  await digitar(campo("Aileron 2", "Fim na envergadura"), 440);
  await forma("nenhum");
  a = await asa();
  ok(`${perfil}: sem winglet, sem resto`, !a.winglet && a.perfis.length === 1 && !(await p.evaluate(() => Object.keys(window.__cad.doc().equacoes ?? {}).some((k) => k.includes("winglet")))));
  await forma("inclinado");
  await botao(painel.locator(".pc-ok"));
  a = await asa();
  ok(`${perfil}: ✓ grava superfície e winglet`, a.superficies?.length === 1 && a.winglet?.forma === "inclinado");
  // salvar e reabrir o documento guarda os campos
  const texto = await p.evaluate(() => JSON.stringify(window.__cad.doc()));
  await p.evaluate((t) => window.__cad.abrir(JSON.parse(t)), texto);
  await pronto();
  a = await asa();
  ok(`${perfil}: reaberto, igual`, a.superficies?.length === 1 && a.winglet?.forma === "inclinado");
  await s.ctx.close();
}

/** Com o motor: sólidos na tela, deflexão mudando a peça, winglet, os dois, espelhada, salvar e reabrir. */
async function solidos(b) {
  const s = await sessao(b, "tablet");
  const { p, painel, asa, caixa, campo, digitar, botao, pronto, foto } = s;
  const sup = "Superfícies móveis", win = "Winglet";
  const corpos = async () => {
    const t = await p.locator("#arvore", { hasText: "Corpos sólidos" }).innerText().catch(() => "");
    return Number(/Corpos sólidos \((\d+)\)/.exec(t)?.[1] ?? 1);
  };
  const volume = async () => Number((/Volume:\s*([\d.,]+)/.exec(await p.locator("body").innerText())?.[1] ?? "0").replace(/\./g, "").replace(",", "."));
  // medidas da malha da peça na tela
  const caixaDaPeca = () => p.evaluate(() => {
    const v = window.__cad.viewport.grupoPeca.children.find((o) => o.name === "solido").geometry.attributes.position.array;
    const y = [Infinity, -Infinity], z = [Infinity, -Infinity];
    for (let i = 0; i < v.length; i += 3) {
      y[0] = Math.min(y[0], v[i + 1]);
      y[1] = Math.max(y[1], v[i + 1]);
      z[0] = Math.min(z[0], v[i + 2]);
      z[1] = Math.max(z[1], v[i + 2]);
    }
    return { y, z };
  });
  const erros = () => painel.locator(":scope > .prop-erro, :scope > .prop-aviso").allInnerTexts();
  const esperar = async () => {
    await pronto();
    await pronto();
  };
  await s.criarAsa();
  const v0 = await volume();
  await s.abrirCaixa(sup);
  await botao(caixa(sup).locator(".asa-sup-mais").getByText("+ Flap", { exact: true }));
  await botao(caixa(sup).locator(".asa-sup-mais").getByText("+ Aileron", { exact: true }));
  await esperar();
  const v1 = await volume();
  ok("motor: flap e aileron dos dois lados, sem aviso", !(await erros()).length, (await erros()).join());
  ok("motor: a folga tira volume", v1 < v0 && v1 > v0 * 0.97, `${v0} → ${v1}`);
  const b0 = await caixaDaPeca();
  await digitar(campo("Flap 1", "Deflexão"), 40);
  await esperar();
  const b1 = await caixaDaPeca();
  ok("motor: a deflexão do flap muda a peça (desce)", b1.y[0] < b0.y[0] - 10, `${b0.y[0].toFixed(1)} → ${b1.y[0].toFixed(1)}`);
  await foto("9-flap40");
  await s.abrirCaixa(win);
  await botao(caixa(win).locator('.asa-formas button[data-forma="vertical"]'));
  await esperar();
  const b2 = await caixaDaPeca(), v2 = await volume();
  ok("motor: winglet aparece junto das superfícies", b2.y[1] > b1.y[1] + 30 && v2 > v1 && !(await erros()).length, `${b1.y[1].toFixed(1)} → ${b2.y[1].toFixed(1)}; ${v1} → ${v2}; ${(await erros()).join()}`);
  await foto("10-flap-winglet");
  await botao(painel.locator(".pc-ok"));
  await esperar();
  ok("motor: asa e quatro móveis são corpos separados", (await corpos()) === 5, `${await corpos()}`);
  // salvar e reabrir
  const texto = await p.evaluate(() => JSON.stringify(window.__cad.doc()));
  await p.evaluate((t) => window.__cad.abrir(JSON.parse(t)), texto);
  await esperar();
  ok("motor: reaberto, mesmos corpos e volume", (await corpos()) === 5 && Math.abs((await volume()) - v2) < 0.05, `${await corpos()} ${await volume()}`);
  // meia asa espelhada (cauda em V, derivas gêmeas)
  await p.evaluate((t) => {
    const d = JSON.parse(t), w = d.features.find((f) => f.tipo === "asa");
    w.inteira = false;
    w.espelhar = true;
    w.pose = { x: 0, y: 0, z: 0, giro: 35 };
    window.__cad.abrir(d);
  }, texto);
  await esperar();
  const bm = await caixaDaPeca();
  ok("motor: espelhada com pose: os dois lados com superfícies", (await corpos()) === 6 && bm.z[0] < -300 && bm.z[1] > 300, `${await corpos()} ${JSON.stringify(bm.z.map(Math.round))}`);
  await foto("11-espelhada");
  await s.ctx.close();
}

/** Asa de uma Aeronave: as mesmas caixas, e o ícone da carenagem na árvore é o do painel. */
async function naAeronave(b) {
  const s = await sessao(b, "tablet");
  const { p, painel, caixa, pronto, foto, tocar } = s;
  await tocar(p.getByRole("tab", { name: "Toolbox" }));
  await tocar(p.locator("#faixa-comandos button", { hasText: /^\s*Aeronave\s*$/ }).first());
  await pronto();
  await tocar(painel.getByRole("button", { name: "Criar as partes do ponto de partida" }));
  await pronto();
  await pronto();
  const icones = await p.evaluate(() => [...document.querySelectorAll("#arvore li, #painel-comando li, #painel-comando .aer-parte")].filter((e) => /carenagem/i.test(e.textContent)).map((e) => e.querySelector("svg")?.innerHTML).filter(Boolean));
  ok("aeronave: carenagem com um ícone só (painel e árvore)", new Set(icones).size <= 1, `${icones.length}`);
  const asas = await p.evaluate(() => window.__cad.doc().features.filter((f) => f.tipo === "asa").map((f) => f.nome));
  await tocar(painel.locator("button.aer-abrir, button", { hasText: asas[0] }).first());
  await pronto();
  ok("aeronave: asa aberta com as caixas novas", (await painel.locator(".pc-titulo").innerText()) === "Asa" && (await caixa("Winglet").count()) === 1 && (await caixa("Superfícies móveis").count()) === 1);
  await s.abrirCaixa("Superfícies móveis");
  await s.botao(caixa("Superfícies móveis").locator(".asa-sup-mais button", { hasText: "+ Aileron" }));
  await foto("8-aeronave");
  await s.ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const so = process.env.SO;
  for (const perfil of ["tablet", "celular", "computador"]) if (!so || so === perfil) await completo(b, perfil);
  if (!so || so === "solidos") await solidos(b);
  if (!so || so === "aeronave") await naAeronave(b);
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
  process.exit(falhas ? 1 : 0);
})();
