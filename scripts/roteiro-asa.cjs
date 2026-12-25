// Roteiro da Asa (F3b dos aerofólios) no tablet simulado (1280×800, toque): Toolbox → Perfis aerodinâmicos → Usar
// cria a asa; duplo toque reabre o painel; filete continua no lugar quando a corda e a envergadura mudam (critério
// 17); estações (pôr, reordenar, remover); três perfis com torções e eixos diferentes (F3c); asa guiada por três curvas de esboço; curva apagada avisa pelo nome.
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
  await p.locator("#faixa-comandos button").filter({ hasText: /^Asa$/ }).tap();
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
  await p.locator("#faixa-comandos button").filter({ hasText: /^Asa$/ }).tap();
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
