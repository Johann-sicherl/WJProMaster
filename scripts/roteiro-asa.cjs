// Roteiro da Asa (F3b dos aerofólios) no tablet simulado (1280×800, toque): Toolbox → Perfis aerodinâmicos → Usar
// cria a asa; duplo toque reabre o painel; filete continua no lugar quando a corda e a envergadura mudam (critério
// 17); estações (pôr, reordenar, remover); três perfis com torções e eixos diferentes (F3c); atalhos de planta, Distribuir torção e desfazer no painel (F4); asa guiada por três curvas de esboço; curva apagada avisa pelo nome.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-asa.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => ok(`erro na página: ${e.message}`, false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    await p.waitForTimeout(500);
    for (let i = 0; i < 200; i++) {
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
      await p.waitForTimeout(150);
    }
    await p.waitForTimeout(500);
  };
  const foto = async (nome) => PASTA && p.screenshot({ path: `${PASTA}/${nome}.png` });
  const painel = p.locator("#painel-comando");
  const asa = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__cad.doc().features.find((f) => f.tipo === "asa") ?? null)));
  const comando = (rot) => p.locator("#faixa-comandos button", { hasText: rot }).first();
  const campo = (estacao, rot) => painel.locator(".pc-caixa", { hasText: `Estação ${estacao}` }).locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).locator("input");
  const digitar = async (c, v) => {
    await c.scrollIntoViewIfNeeded();
    await c.tap();
    await c.fill(String(v));
    await c.press("Tab");
    await pronto();
  };
  const okPainel = async () => {
    await painel.locator(".pc-ok").tap();
    await pronto();
  };
  const naArvore = (nome) => p.locator("#arvore li", { hasText: nome }).first();
  const comErro = () => p.evaluate(() => [...document.querySelectorAll("#arvore li.com-erro, #arvore li.com-aviso")].map((li) => li.title || li.textContent));
  const duploToque = async (l) => {
    // o toque simulado não gera dblclick sozinho: dois toques seguidos no mesmo item
    const c = await l.boundingBox();
    const [x, y] = [c.x + Math.min(90, c.width / 2), c.y + Math.min(14, c.height / 2)];
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(120);
    await p.touchscreen.tap(x, y);
    await pronto();
  };

  // ---------- 1. seletor → Usar → Asa ----------
  await p.getByRole("tab", { name: "Toolbox" }).tap();
  await comando("Perfis aerodinâmicos").tap();
  await p.locator(".dialogo-perfis").waitFor();
  await p.waitForTimeout(1000);
  await p.locator(".dialogo-perfis").getByText("NACA 0012", { exact: true }).first().tap();
  await p.waitForTimeout(400);
  await p.locator(".dialogo-perfis button", { hasText: /^Usar/ }).first().tap();
  await pronto();
  let a = await asa();
  ok("Usar cria uma asa retangular com o perfil escolhido", a && a.perfis.length === 1 && a.perfis[0].nome === "NACA 0012" && a.estacoes[0].corda === a.estacoes[1].corda && a.estacoes[1].recuo === 0, a?.perfis[0]?.nome);
  ok("painel da Asa aberto, sem erro", (await painel.locator(".pc-titulo").innerText()) === "Asa" && !(await painel.locator(".prop-erro").count()));
  const valores = async () => (await painel.locator(".asa-valores").innerText()).replace(/\s+/g, " ");
  ok("valores calculados: 1000 × 200", /Envergadura 1\.000 mm/.test(await valores()) && /Alongamento 5,00/.test(await valores()), (await valores()).slice(0, 90));
  const alvos = await painel.locator("button:not(.pc-chip-x), .asa-botoes button").evaluateAll((l) => l.filter((e) => e.offsetParent && !e.closest(".num, .pc-cabecalho")).map((e) => [e.textContent, e.getBoundingClientRect().height]).filter(([, h]) => h < 43.5));
  ok("botões do painel com 44 px ou mais", !alvos.length, JSON.stringify(alvos));
  const sobra = await painel.evaluate((e) => e.scrollWidth - e.clientWidth);
  const largos = await painel.evaluate((e) => [...e.querySelectorAll("*")].filter((x) => x.getBoundingClientRect().right > e.getBoundingClientRect().left + e.clientWidth + 0.5).map((x) => `${x.tagName}.${x.className}`));
  ok("painel sem rolagem para o lado", !largos.filter((x) => !x.includes("pc-cabecalho")).length, `${sobra} px ${largos.slice(0, 5)}`);
  await foto("asa-1-usar");
  // diedro nos três modos, no alto do painel, antes das estações
  const titulos = await painel.locator(".pc-caixa-titulo").allInnerTexts();
  const secao = titulos.findIndex((t) => t.includes("Diedro e enflechamento"));
  ok("seção “Diedro e enflechamento” no alto, antes das estações", secao === 0 && titulos.findIndex((t) => t.includes("Estação 1")) > secao, titulos.slice(0, 3).join(" | "));
  const diedroEm = painel.locator("label.campo", { hasText: "Diedro em" }).locator("select");
  const opcoes = await diedroEm.locator("option").allInnerTexts();
  ok("três medidas de diedro", opcoes.length === 3 && /Altura desde a raiz/.test(opcoes[0]) && /Ângulo desde a raiz/.test(opcoes[1]) && /Ângulo do painel/.test(opcoes[2]), opcoes.join(" | "));
  ok("selects do diedro com 44 px ou mais", (await diedroEm.boundingBox()).height >= 43.5);
  await digitar(campo(2, "Altura desde a raiz"), 40);
  for (const [modo, rot] of [["anguloRaiz", "Ângulo desde a raiz"], ["angulo", "Ângulo do painel"]]) {
    await diedroEm.selectOption(modo);
    await pronto();
    a = await asa();
    ok(`${rot}: converte sem mudar a asa (atan 40/500 = 4,5739°)`, a.modoDiedro === modo && Math.abs(a.estacoes[1].diedro - 4.5739) < 1e-3 && (await campo(2, rot).count()) === 1, `${a.modoDiedro} ${a.estacoes[1].diedro}`);
  }
  await diedroEm.selectOption("anguloRaiz");
  await pronto();
  await digitar(campo(2, "Ângulo desde a raiz"), "-5");
  await painel.locator(".pc-caixa", { hasText: "Estação 1" }).locator(".asa-botoes button", { hasText: "+ Estação" }).tap();
  await pronto();
  a = await asa();
  ok("anedro + estação no meio: segue o mesmo ângulo desde a raiz", a.estacoes.length === 3 && Math.abs(a.estacoes[1].diedro + 5) < 0.01 && !(await painel.locator(".prop-erro").count()), a.estacoes.map((e) => e.diedro).join());
  await foto("asa-1b-diedro");
  await painel.locator(".pc-caixa", { hasText: "Estação 2" }).locator(".asa-botoes button", { hasText: "Remover" }).tap();
  await pronto();
  await diedroEm.selectOption("altura");
  await pronto();
  a = await asa();
  ok("volta para altura: −43,74 mm (500 · tan −5°)", Math.abs(a.estacoes[1].altura + 43.7443) < 0.01, `${a.estacoes[1].altura}`);
  await digitar(campo(2, "Altura desde a raiz"), 0);
  await okPainel();
  ok("asa na árvore, sem aviso", (await naArvore("Asa1").count()) === 1 && !(await comErro()).length);

  // ---------- 2. filete na emenda do extradorso com a ponta; duplo toque e edição ----------
  await p.evaluate(async () => {
    const { novaFeature } = await import("/src/model.ts");
    const d = JSON.parse(JSON.stringify(window.__cad.doc())), w = d.features.find((f) => f.tipo === "asa");
    w.fugaMinima = 1.5;
    const y = w.estacoes[1].posicao;
    // assinatura com o nome persistente da aresta, como a seleção grava
    d.features.push({ ...novaFeature("filete", 1), raio: 0.5, itens: [{ tipo: "aresta", ass: { geom: "outra", a: [0, 0, y], b: [200, 0, y], meio: [100, 11, y], comprimento: 200, nome: [`${w.id}:extradorso2`, `${w.id}:ponta`] } }] });
    window.__cad.abrir(d);
  });
  await pronto();
  await pronto();
  const filete = () => p.evaluate(() => window.__cad.doc().features.find((f) => f.tipo === "filete").itens[0].ass);
  const f0 = await filete();
  ok("filete na ponta, sem erro", !(await comErro()).length, (await comErro()).join(" | "));
  await duploToque(naArvore("Asa1"));
  ok("duplo toque na árvore abre o painel", await painel.locator(".pc-titulo", { hasText: "Asa" }).isVisible());
  await digitar(campo(2, "Corda"), 120);
  await digitar(campo(2, "Posição"), 700);
  ok("valores mudam com a tabela", /Envergadura 1\.400 mm/.test(await valores()) && /Afilamento 0,60/.test(await valores()), (await valores()).slice(0, 60));
  await okPainel();
  await pronto();
  const f1 = await filete();
  ok("critério 17: o filete acompanhou a corda e a envergadura", !(await comErro()).length && Math.abs(f1.meio[2] - 700) < 0.01 && Math.abs(f0.meio[2] - 500) < 0.01 && f1.nome[0] === f0.nome[0], `z ${f0.meio[2]} → ${f1.meio[2]} ${(await comErro()).join(" | ")}`);
  await foto("asa-2-filete");

  // duplo toque no modelo
  const c = await p.locator("#viewport canvas, canvas#viewport").first().boundingBox();
  const alvo = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
  await p.touchscreen.tap(alvo.x, alvo.y);
  await p.waitForTimeout(120);
  await p.touchscreen.tap(alvo.x, alvo.y);
  await pronto();
  ok("duplo toque na asa, na vista, abre o painel", await painel.locator(".pc-titulo", { hasText: "Asa" }).isVisible().catch(() => false));
  if (!(await painel.locator(".pc-titulo", { hasText: "Asa" }).isVisible().catch(() => false))) await duploToque(naArvore("Asa1"));

  // ---------- 3. estações ----------
  const botaoEst = (n, rot) => painel.locator(".pc-caixa", { hasText: `Estação ${n}` }).locator(".asa-botoes button", { hasText: rot });
  await botaoEst(1, "+ Estação").tap();
  await pronto();
  a = await asa();
  ok("+ Estação na raiz põe uma no meio do painel", a.estacoes.length === 3 && a.estacoes[1].posicao === 350 && a.estacoes[1].corda === 160);
  await digitar(campo(2, "Torção"), "-2");
  await botaoEst(2, "↓").tap();
  await pronto();
  a = await asa();
  ok("↓ troca perfil, corda e torção; a posição fica", a.estacoes[2].torcao === -2 && a.estacoes[2].corda === 160 && a.estacoes.map((e) => e.posicao).join() === "0,350,700", JSON.stringify(a.estacoes.map((e) => [e.id, e.corda, e.posicao, e.torcao])));
  await botaoEst(2, "↓").tap();
  await pronto();
  await botaoEst(2, "Remover").tap();
  await pronto();
  a = await asa();
  ok("Remover tira a estação", a.estacoes.length === 2 && a.estacoes[1].corda === 120, JSON.stringify(a.estacoes.map((e) => [e.id, e.corda])));
  // ponta arredondada
  await painel.locator("label.campo", { hasText: "Ponta" }).first().locator("select").selectOption("arredondada");
  await pronto();
  ok("ponta arredondada sem erro", !(await painel.locator(".prop-erro").count()), await painel.locator(".prop-erro, .prop-aviso").allInnerTexts().then((t) => t.join()));
  await painel.locator(".pc-cancelar").tap();
  await pronto();

  // ---------- 3b. três perfis na mesma asa, com torção e eixo da torção por estação ----------
  await p.evaluate(() => window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Asa com três perfis", features: [] }));
  await pronto();
  await p.getByRole("tab", { name: "Toolbox" }).tap();
  await p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]').tap();
  await p.locator(".popover button", { hasText: /^\s*Asa\s*$/ }).tap();
  await pronto();
  await botaoEst(1, "+ Estação").tap();
  await pronto();
  a = await asa();
  ok("asa nova: eixo da torção em 25 % em toda estação", a.estacoes.length === 3 && a.estacoes.every((e) => e.eixoTorcao === 25));
  const escolher = async (n, nome) => {
    const bt = painel.locator(".pc-caixa", { hasText: `Estação ${n}` }).locator(".asa-perfil button");
    await bt.scrollIntoViewIfNeeded();
    await bt.tap();
    const janela = p.locator(".dialogo-perfis");
    await janela.locator(".pf-linha").first().waitFor();
    await janela.locator("#pf-nome").fill(nome.replace("NACA ", ""));
    await janela.locator(".pf-nome").getByText(nome, { exact: true }).first().tap();
    await p.waitForTimeout(300);
    await janela.locator("button", { hasText: /^Usar/ }).first().tap();
    await janela.waitFor({ state: "detached" });
    await pronto();
  };
  const tres = [["NACA 4415", 2, 0], ["NACA 2412", -1, 50], ["NACA 0009", -4, 100]];
  for (const [i, [nome, torcao, eixo]] of tres.entries()) {
    await escolher(i + 1, nome);
    await digitar(campo(i + 1, "Torção"), torcao);
    await digitar(campo(i + 1, "Eixo da torção"), eixo);
  }
  a = await asa();
  const lidos = a.estacoes.map((e) => [a.perfis.find((x) => x.id === e.perfil)?.nome, e.torcao, e.eixoTorcao]);
  ok("três perfis, torções e eixos diferentes, um por estação", JSON.stringify(lidos) === JSON.stringify(tres) && a.perfis.length === 3, JSON.stringify(lidos));
  ok("painel sem erro nem aviso", !(await painel.locator(".prop-erro, .prop-aviso").count()), (await painel.locator(".prop-erro, .prop-aviso").allInnerTexts()).join());
  ok("o campo do eixo tem 44 px ou mais", (await campo(2, "Eixo da torção").boundingBox()).height >= 43.5);
  await campo(3, "Eixo da torção").scrollIntoViewIfNeeded();
  await foto("asa-5-tres-perfis-painel");
  await okPainel();
  ok("asa com três perfis na árvore, sem erro nem aviso", (await naArvore("Asa1").count()) === 1 && !(await comErro()).length, (await comErro()).join(" | "));
  // sólido de verdade: o arquivo do app regenerado no kernel, fora da tela
  if (process.env.SAIDA_ASA) require("node:fs").writeFileSync(process.env.SAIDA_ASA, JSON.stringify(await p.evaluate(() => window.__cad.doc())));
  await p.keyboard.press("Control+7");
  await p.keyboard.press("f");
  await p.waitForTimeout(800);
  await foto("asa-6-tres-perfis");
  // o eixo anda com a estação ao reordenar e volta com ela
  await duploToque(naArvore("Asa1"));
  await botaoEst(2, "↓").tap();
  await pronto();
  a = await asa();
  ok("↓ leva o eixo da torção junto", a.estacoes.map((e) => e.eixoTorcao).join() === "0,100,50", a.estacoes.map((e) => e.eixoTorcao).join());
  await painel.locator(".pc-cancelar").tap();
  await pronto();

  // ---------- 3c. F4: atalhos de planta, Distribuir torção, desfazer e variável ligada ----------
  await p.evaluate(() => window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Asa atalhos", variaveis: [{ nome: "CordaR", expr: "200" }], features: [] }));
  await pronto();
  await p.getByRole("tab", { name: "Toolbox" }).tap();
  await p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]').tap();
  await p.locator(".popover button", { hasText: /^\s*Asa\s*$/ }).tap();
  await pronto();
  await digitar(campo(1, "Corda"), "=CordaR");
  const caixaDe = (titulo) => painel.locator(".pc-caixa").filter({ has: p.locator(".pc-caixa-titulo", { hasText: titulo }) }).first();
  const abrirCaixa = async (titulo) => {
    const t = painel.locator(".pc-caixa-titulo", { hasText: titulo }).first();
    await t.scrollIntoViewIfNeeded();
    if (!(await caixaDe(titulo).locator(".asa-atalho").isVisible().catch(() => false))) await t.tap();
  };
  ok("planta desenhada com as estações no painel", (await painel.locator(".asa-planta polygon").count()) === 2 && (await painel.locator(".asa-indice button").count()) === 2);
  await abrirCaixa("Atalhos de planta");
  const atalho = caixaDe("Atalhos de planta").locator(".asa-atalho");
  const numero = async (rot, v) => {
    const c = atalho.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).locator("input");
    await c.scrollIntoViewIfNeeded();
    await c.tap();
    await c.fill(String(v));
    await c.press("Tab");
    await p.waitForTimeout(150);
  };
  const preencher = async () => {
    const bt = atalho.locator("button", { hasText: "Preencher a tabela" });
    await bt.scrollIntoViewIfNeeded();
    await bt.tap();
    await pronto();
  };
  const escolherPlanta = async (v) => {
    await atalho.locator("select").first().selectOption(v);
    await p.waitForTimeout(150);
  };
  await escolherPlanta("eliptica");
  await numero("Comprimento", 600);
  await numero("Corda na raiz", 180);
  ok("aviso diz o campo ligado a variável que vira número", /corda da estação 1/.test(await atalho.innerText()), (await atalho.locator(".prop-aviso").allInnerTexts()).join());
  const antes = await asa();
  await preencher();
  a = await asa();
  ok("elíptica: 10 estações na tabela", a.estacoes.length === 10 && a.estacoes[0].corda === 180 && a.estacoes[9].posicao === 600, `${a.estacoes.length}`);
  ok("painel sem erro na elíptica", !(await painel.locator(".prop-erro").count()), (await painel.locator(".prop-erro").allInnerTexts()).join());
  console.log("    elíptica de 10: " + (await p.locator("#st-tempo").innerText()));
  await foto("asa-7-eliptica");
  const eqAntes = await p.evaluate(() => Object.keys(window.__cad.doc().equacoes ?? {}).length);
  ok("o vínculo da corda que mudou saiu", eqAntes === 0, `${eqAntes}`);
  await p.locator("#btn-desfazer").tap();
  await pronto();
  a = await asa();
  const eqDepois = await p.evaluate(() => Object.keys(window.__cad.doc().equacoes ?? {}).length);
  ok("um Ctrl+Z desfaz o atalho inteiro, com o vínculo e o painel aberto", JSON.stringify(a.estacoes) === JSON.stringify(antes.estacoes) && eqDepois === 1 && (await painel.locator(".pc-titulo").isVisible()), `${a.estacoes.length} ${eqDepois}`);
  await p.locator("#btn-refazer").tap();
  await pronto();
  a = await asa();
  ok("refazer volta à elíptica", a.estacoes.length === 10, `${a.estacoes.length}`);
  await abrirCaixa("Atalhos de planta");
  for (const [v, n] of [["retangular", 2], ["trapezoidal", 2], ["reta-afilada", 3], ["enflechada", 2], ["delta", 2]]) {
    await escolherPlanta(v);
    await preencher();
    a = await asa();
    ok(`${v}: ${n} estações, sem erro`, a.estacoes.length === n && !(await painel.locator(".prop-erro").count()), `${a.estacoes.length} ${(await painel.locator(".prop-erro").allInnerTexts()).join()}`);
  }
  // Distribuir torção em posições desiguais
  await escolherPlanta("reta-afilada");
  await numero("Comprimento", 1000);
  await numero("Parte reta", 10);
  await preencher();
  await painel.locator(".pc-caixa-titulo", { hasText: "Distribuir torção" }).first().tap();
  const torcao = caixaDe("Distribuir torção").locator(".asa-atalho");
  for (const [rot, v] of [["Torção na raiz", 2], ["Torção na ponta", -4]]) {
    const c = torcao.locator("label.campo", { hasText: rot }).locator("input");
    await c.scrollIntoViewIfNeeded();
    await c.tap();
    await c.fill(String(v));
    await c.press("Tab");
  }
  await torcao.locator("button", { hasText: "Distribuir torção" }).tap();
  await pronto();
  a = await asa();
  ok("torção em posições 0/100/1000: 2, 1,4 e −4", a.estacoes.map((e) => e.torcao).join() === "2,1.4,-4", a.estacoes.map((e) => `${e.posicao}:${e.torcao}`).join());
  await digitar(campo(2, "Torção"), "-1");
  a = await asa();
  ok("o valor distribuído continua editável", a.estacoes[1].torcao === -1);
  await p.locator("#btn-desfazer").tap();
  await pronto();
  await p.locator("#btn-desfazer").tap();
  await pronto();
  a = await asa();
  ok("dois ↶: desfaz a edição e a distribuição", a.estacoes.every((e) => e.torcao === 0), a.estacoes.map((e) => e.torcao).join());
  const botoesAtalho = await painel.locator(".asa-atalho button, .asa-indice button, .asa-atalho select, .asa-atalho input").evaluateAll((l) => l.filter((e) => e.offsetParent).map((e) => [e.textContent || e.tagName, e.getBoundingClientRect().height]).filter(([, h]) => h < 43.5));
  ok("atalhos e índice com 44 px ou mais", !botoesAtalho.length, JSON.stringify(botoesAtalho));
  const largos2 = await painel.evaluate((e) => [...e.querySelectorAll("*")].filter((x) => x.getBoundingClientRect().right > e.getBoundingClientRect().left + e.clientWidth + 0.5 && !x.closest(".pc-cabecalho")).map((x) => `${x.tagName}.${x.className}`));
  ok("painel sem rolagem para o lado com os atalhos abertos", !largos2.length, largos2.slice(0, 5).join());
  await painel.locator(".asa-indice button").last().tap();
  await p.waitForTimeout(700);
  await foto("asa-8-painel-atalhos");
  await okPainel();
  // critério 16: duplo toque, editar corda, ✓, desfazer e refazer
  await duploToque(naArvore("Asa1"));
  await digitar(campo(1, "Corda"), 210);
  await okPainel();
  await p.keyboard.press("Control+z");
  await pronto();
  a = await asa();
  ok("critério 16: desfazer a corda", a.estacoes[0].corda !== 210, `${a.estacoes[0].corda}`);
  await p.keyboard.press("Control+y");
  await pronto();
  a = await asa();
  ok("critério 16: refazer a corda", a.estacoes[0].corda === 210, `${a.estacoes[0].corda}`);
  if (process.env.SAIDA_ASA_F4) require("node:fs").writeFileSync(process.env.SAIDA_ASA_F4, JSON.stringify(await p.evaluate(() => window.__cad.doc())));

  // ---------- 4. asa guiada por curvas ----------
  await p.evaluate(async () => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const esb = (n, nome, plano, tipo, pts) => {
      const e = m.novoEsboco(n, { tipo: "plano", plano, deslocamento: 0 });
      e.nome = nome;
      const ids = pts.map(([x, y]) => op.ponto(e, { x, y }));
      if (tipo === "spline") op.spline(e, ids);
      else ids.slice(1).forEach((q, i) => op.linha(e, ids[i], q));
      return e;
    };
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Asa por curvas", features: [
      esb(1, "Ataque", "XZ", "spline", [[0, 0], [8, -200], [40, -400], [110, -560], [170, -620]]),
      esb(2, "Fuga", "XZ", "spline", [[220, 0], [222, -200], [220, -400], [208, -560], [190, -620]]),
      esb(3, "Diedro", "YZ", "spline", [[0, 0], [-200, 6], [-400, 30], [-620, 95]]),
    ] });
  });
  await pronto();
  await p.getByRole("tab", { name: "Toolbox" }).tap();
  await p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]').tap();
  await p.locator(".popover button", { hasText: /^\s*Asa\s*$/ }).tap();
  await pronto();
  const curvas = painel.locator(".pc-caixa", { hasText: "Guiar por curvas" });
  await curvas.locator(".pc-caixa-titulo input").scrollIntoViewIfNeeded();
  await curvas.locator(".pc-caixa-titulo input").tap();
  await pronto();
  ok("ligar as curvas ativa a caixa do bordo de ataque", (await curvas.locator(".pc-refs.ativo").count()) === 1);
  // árvore flutuante sobre a vista: fica aberta entre um toque e outro
  for (const nome of ["Ataque", "Fuga", "Diedro"]) {
    if (await p.locator("#arvore-mini").isHidden()) await p.locator("#btn-arvore-flutuante").tap();
    await p.locator("#arvore-mini li", { hasText: nome }).first().tap();
    await pronto();
  }
  if (await p.locator("#arvore-mini").isVisible()) await p.locator("#btn-arvore-flutuante").tap();
  a = await asa();
  ok("três toques na árvore enchem as três caixas", !!a.curvaAtaque && !!a.curvaFuga && !!a.curvaDiedro);
  // cada toque numa referência é um passo do desfazer dentro do painel
  await p.keyboard.press("Control+z");
  await pronto();
  a = await asa();
  ok("um Ctrl+Z desfaz só a última curva tocada", !!a.curvaAtaque && !!a.curvaFuga && !a.curvaDiedro);
  await p.keyboard.press("Control+y");
  await pronto();
  a = await asa();
  ok("refazer devolve a curva", !!a.curvaDiedro);
  const v = await valores();
  ok("valores pelas curvas: envergadura 1.240 mm e estações geradas", /Envergadura 1\.240 mm/.test(v) && /\d+ estações geradas/.test(v), v.slice(-150));
  ok("corda, recuo e altura somem da tabela", !(await painel.locator(".pc-caixa", { hasText: "Estação 2" }).locator("label.campo", { hasText: /Corda|Recuo|Altura|Posição/ }).count()));
  ok("sem erro nem aviso", !(await painel.locator(".prop-erro, .prop-aviso").count()), (await painel.locator(".prop-erro, .prop-aviso").allInnerTexts()).join());
  await curvas.scrollIntoViewIfNeeded();
  await foto("asa-3-curvas-painel");
  await okPainel();
  await p.keyboard.press("Control+7");
  await p.keyboard.press("f");
  await p.waitForTimeout(800);
  await foto("asa-4-curvas");
  console.log("    " + (await p.locator("#st-tempo").innerText()));

  // esboço apagado: aviso com o nome da curva, a asa fica
  await p.evaluate(() => {
    const d = JSON.parse(JSON.stringify(window.__cad.doc()));
    d.features = d.features.filter((f) => f.nome !== "Fuga");
    window.__cad.abrir(d);
  });
  await pronto();
  await duploToque(naArvore("Asa1"));
  const aviso = (await painel.locator(".prop-aviso").allInnerTexts()).join();
  ok("curva apagada: o painel diz qual", aviso.includes("Bordo de fuga"), aviso);
  ok("a corda da tabela volta a aparecer", (await campo(1, "Corda").count()) === 1);

  await b.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
  process.exit(falhas ? 1 : 0);
})();
