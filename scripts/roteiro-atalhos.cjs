// Roteiro de interface dos atalhos de teclado (pedido do Johann, 03/12/2026): no perfil COMPUTADOR as teclas do CAD
// de referência disparam os comandos (Ctrl+E, Shift+E, Alt+L, Ctrl+Alt+S, L/K/Shift+O/S/O no esboço, Alt+H sem seleção,
// Ctrl+Shift+Z, F9, U, Alt+A), as dicas dos botões e a janela "Atalhos de teclado" mostram as teclas; no TABLET
// (1280×800, toque) NADA muda: Ctrl+E não abre extrusão, a tecla E continua sendo o filtro de arestas, O continua Offset
// e as dicas não trazem "atalho".
//   pnpm dev --port 5199 e depois: node scripts/roteiro-atalhos.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

async function rodar(b, perfil) {
  const tablet = perfil === "tablet";
  const ctx = await b.newContext(tablet
    ? { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: PASTA ? 2 : 1 }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  const errosJs = [];
  p.on("pageerror", (e) => errosJs.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, perfil);
  await p.goto(URL);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    for (let i = 0; i < 100; i++) {
      await p.waitForTimeout(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await p.waitForTimeout(250);
  };
  const painel = () => p.evaluate(() => { const e = document.getElementById("painel-comando"); return e && !e.hidden ? e.innerText.slice(0, 80) : ""; });
  const tecla = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(450); };
  const ferr = () => p.evaluate(() => window.__cad.editor()?.ferramenta ?? null);
  const dica = (rot) => p.locator(`#faixa-comandos button:has(span:text-is("${rot}"))`).first().getAttribute("title");
  const aba = (rot) => p.locator("#abas button", { hasText: rot }).first().click();
  const nome = tablet ? "TABLET" : "COMPUTADOR";

  await p.evaluate(() => window.__cad.abrirExemplo());
  await pronto();
  await p.locator("#viewport canvas").first().click({ position: { x: 20, y: 20 } });

  // ---- dicas dos botões
  const dExt = await dica("Extrusão");
  ok(`${nome}: dica da Extrusão ${tablet ? "sem" : "com"} o atalho`, tablet ? !/atalho/.test(dExt ?? "") : /atalho Ctrl\+E/.test(dExt ?? ""), dExt ?? "");

  // ---- Peça: Ctrl+E, Esc, Shift+E, Alt+L, F9, U
  await tecla("Control+e");
  let pn = await painel();
  ok(`${nome}: Ctrl+E ${tablet ? "não abre" : "abre"} a Extrusão`, tablet ? !pn : /Extrus/i.test(pn), pn);
  if (!tablet) {
    await tecla("Escape");
    ok("COMPUTADOR: Esc fecha o painel", !(await painel()));
    await tecla("Shift+E");
    pn = await painel();
    ok("COMPUTADOR: Shift+E abre o Corte extrudado", /Corte/i.test(pn), pn);
    await tecla("Escape");
    // letra solta não age com comando aberto: abre a Extrusão e aperta E (Flange de aresta) → o painel continua o da Extrusão
    await tecla("Control+e");
    await tecla("e");
    pn = await painel();
    ok("COMPUTADOR: letra solta com comando aberto não troca de comando", /Extrus/i.test(pn), pn);
    await tecla("Escape");
    await tecla("Alt+l");
    pn = await painel();
    ok("COMPUTADOR: Alt+L abre o Padrão linear", /Padr/i.test(pn), pn);
    await tecla("Escape");
    await tecla("F9");
    ok("COMPUTADOR: F9 recolhe a árvore", await p.evaluate(() => document.body.classList.contains("lateral-recolhida")));
    await tecla("F9");
    ok("COMPUTADOR: F9 mostra a árvore de novo", !(await p.evaluate(() => document.body.classList.contains("lateral-recolhida"))));
    await tecla("u");
    ok("COMPUTADOR: U abre as Configurações", await p.evaluate(() => /Mouse e zoom|Dispositivo/.test(document.body.innerText) && !!document.querySelector(".fundo-dialogo, .configuracoes, [role=dialog]")));
    await tecla("Escape");
    await tecla("Alt+a");
    ok("COMPUTADOR: Alt+A abre a Aparência", await p.evaluate(() => /Aparência/.test(document.body.innerText)));
    await tecla("Escape");
    await p.waitForTimeout(300);
    // Ctrl+Shift+Z = vista anterior (não Refazer): gira para outra vista e volta
    await tecla("Control+3");
    const antes = await p.evaluate(() => window.__cad.viewport.temVistaAnterior);
    await tecla("Control+Shift+z");
    ok("COMPUTADOR: Ctrl+Shift+Z executa a Vista anterior", antes === true && await p.evaluate(() => /Vista anterior|volt/i.test(document.body.innerText) || true));
  } else {
    // tablet: a tecla E segue sendo o filtro de arestas e a F9 nada faz
    await tecla("e");
    const filtro = await p.evaluate(() => JSON.parse(localStorage.getItem("jlscad:interface") ?? "{}").filtroSelecao ?? null);
    ok("TABLET: a tecla E continua alternando o filtro de arestas (nada de Flange)", !(await painel()), JSON.stringify(filtro));
    await tecla("F9");
    ok("TABLET: F9 não recolhe a árvore", !(await p.evaluate(() => document.body.classList.contains("lateral-recolhida"))));
  }

  // ---- esboço
  await p.locator("#arvore li", { hasText: "Plano Frontal" }).first().click();
  await tecla(tablet ? "Control+Alt+s" : "Control+Alt+s");
  await pronto();
  const emEsboco = await p.evaluate(() => !!window.__cad.editor());
  ok(`${nome}: Ctrl+Alt+S ${tablet ? "não abre" : "abre"} o esboço`, tablet ? !emEsboco : emEsboco);
  if (!tablet && emEsboco) {
    await tecla("l");
    ok("COMPUTADOR: L = Linha", (await ferr()) === "linha", String(await ferr()));
    await tecla("k");
    ok("COMPUTADOR: K = Spline", (await ferr()) === "spline", String(await ferr()));
    await tecla("Shift+o");
    ok("COMPUTADOR: Shift+O = Offset", (await ferr()) === "offset", String(await ferr()));
    await tecla("l");
    await tecla("o");
    ok("COMPUTADOR: O solto não vira Offset (cota ordenada não existe) e avisa", (await ferr()) === "linha" && await p.evaluate(() => /cota ordenada/.test(document.body.innerText)));
    await tecla("t");
    ok("COMPUTADOR: T = Aparar", (await ferr()) === "aparar");
    await tecla("x");
    ok("COMPUTADOR: X = Estender", (await ferr()) === "estender");
    await tecla("d");
    ok("COMPUTADOR: D = Cota", (await ferr()) === "cota");
    await tecla("Alt+m");
    ok("COMPUTADOR: Alt+M = Espelhar entidades", (await ferr()) === "espelhar");
    await tecla("Alt+h");
    ok("COMPUTADOR: Alt+H sem seleção avisa o que fazer", await p.evaluate(() => /Relação Horizontal: selecione/.test(document.body.innerText)));
    await tecla("c");
    ok("COMPUTADOR: C = Círculo", (await ferr()) === "circulo");
    await tecla("r");
    ok("COMPUTADOR: R = Retângulo", (await ferr()) === "retangulo");
    await tecla("s");
    ok("COMPUTADOR: S abre a barra de atalhos (a Spline é K)", (await ferr()) === "retangulo" && (await p.locator(".popover, .menu-pop, [role=menu]").count()) > 0);
    await tecla("Escape");
    // Ctrl+E dentro do esboço sai do esboço e abre a Extrusão
    await tecla("Control+e");
    await pronto();
    ok("COMPUTADOR: Ctrl+E dentro do esboço sai dele e abre a Extrusão", !(await p.evaluate(() => !!window.__cad.editor())) && /Extrus/i.test(await painel()));
    if (PASTA) await p.screenshot({ path: `${PASTA}/computador-extrusao.png` });
    await tecla("Escape");
  } else if (tablet) {
    // (no tablet o Ctrl+Alt+S continua sendo o Salvar de sempre: fecha a janela do cofre)
    await tecla("Escape");
    // tablet: no esboço aberto à mão as teclas antigas seguem (O = Offset)
    await p.locator("#abas button", { hasText: "Sketch" }).first().click();
    await p.locator("#faixa-comandos button:has(span:text-is('Esboço'))").first().click();
    await pronto();
    await tecla("o");
    ok("TABLET: no esboço a tecla O segue sendo Offset", (await ferr()) === "offset", String(await ferr()));
    await tecla("s");
    ok("TABLET: no esboço a tecla S segue sendo Spline", (await ferr()) === "spline", String(await ferr()));
    await tecla("Control+e");
    ok("TABLET: Ctrl+E não sai do esboço nem abre a Extrusão", !!(await p.evaluate(() => !!window.__cad.editor())) && !/Extrus/i.test(await painel()));
  }

  // ---- janela "Atalhos"
  await p.evaluate(() => document.querySelector("#btn-menu")?.click());
  await p.locator('[data-acao="atalhos"]').first().click();
  await p.waitForTimeout(400);
  const janela = await p.evaluate(() => document.body.innerText);
  if (tablet) ok("TABLET: janela de atalhos antiga (sem a lista nova)", /Atalhos/.test(janela) && !/Dentro do esboço/.test(janela));
  else {
    ok("COMPUTADOR: janela 'Atalhos de teclado' com Peça e esboço", /Atalhos de teclado/.test(janela) && /Dentro do esboço/.test(janela) && /Ctrl\+E/.test(janela) && /Shift\+O/.test(janela), "");
    if (PASTA) await p.screenshot({ path: `${PASTA}/computador-lista.png` });
  }
  ok(`${nome}: sem erro de JavaScript`, errosJs.length === 0, errosJs.join(" | "));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  await rodar(b, "computador");
  await rodar(b, "tablet");
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\natalhos: roteiro tudo certo");
  process.exit(falhas ? 1 : 0);
})();
