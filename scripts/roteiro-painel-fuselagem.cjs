// Roteiro do painel da Fuselagem (adiantamento da A7), no tablet (caneta e dedo) e no computador (mouse). O painel ainda não
// está ligado ao app: o roteiro carrega o módulo por import dinâmico na página do WJCAD e o monta no lugar do painel de
// comando, com um contexto de teste (equações, avisos do motor e escolha do esboço).
//   pnpm dev --port 5199 e depois: node scripts/roteiro-painel-fuselagem.cjs [pasta-das-capturas]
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
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: tablet, isMobile: tablet, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const cdp = await ctx.newCDPSession(p);
  p.on("pageerror", (e) => ok(R(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(R(`erro no console: ${m.text().slice(0, 200)}`), false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, tablet ? "tablet" : "computador");
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);

  await p.evaluate(async () => {
    const { renderizarFormulario } = await import("/src/ui/formulario.ts");
    const m = await import("/src/ui/painelFuselagem.ts");
    const { avaliarExpressao } = await import("/src/equacoes.ts");
    const painel = document.getElementById("painel-comando");
    document.getElementById("arvore").hidden = true;
    painel.hidden = false;
    const tab = [[0, 0, 0, 0, 0], [30, 60, 55, 0, 0], [120, 100, 85, 0, 20], [300, 120, 100, 5, 30], [500, 90, 75, 8, 20], [750, 50, 40, 15, 0], [900, 30, 16, 20, 0]];
    const h = (window.__fus = {
      mudancas: [], eq: {}, avisos: [], pediuEsboco: 0,
      f: {
        id: "f1", nome: "Fuselagem 1", suprimida: false, tipo: "fuselagem", aeronave: "a1",
        pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes",
        secoes: tab.map(([x, altura, largura, centroY, canto], i) => ({ id: i + 1, x, altura, largura, centroY, canto })),
      },
    });
    const contexto = {
      aoMudar: (final) => {
        h.mudancas.push(final);
        if (final) return h.desenhar();
        const v = painel.querySelector(".fus-vistas");
        if (v) m.preencherVistasFuselagem(v, h.f);
      },
      redesenhar: () => h.desenhar(),
      ok: () => {}, cancelar: () => {},
      campoAtivo: null, ativarCampo: () => {}, rotuloRef: () => "", realcarRef: () => {},
      equacao: (c) => h.eq[c],
      definirEquacao: (c, e) => (e ? (h.eq[c] = e) : delete h.eq[c]),
      avaliar: (t) => avaliarExpressao(t, new Map()),
      recolhidas: new Set(),
    };
    h.desenhar = () => renderizarFormulario(painel, h.f, m.esquemaFuselagem(h.f, {
      avisos: h.avisos,
      escolherEsboco: () => { h.pediuEsboco++; h.f.esboco = "e1"; h.desenhar(); },
      nomeDoEsboco: (id) => (id === "e1" ? "Esboço da seção" : undefined),
    }), contexto);
    h.desenhar();
  });

  const espera = (ms = 250) => p.waitForTimeout(ms);
  const painel = p.locator("#painel-comando");
  const clicar = async (l) => {
    if (modo === "computador") await l.click();
    else if (modo === "dedo") await l.tap();
    else {
      await l.evaluate((e) => e.scrollIntoView({ block: "center", inline: "nearest" }));
      const c = await l.boundingBox();
      const ev = (type, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x: c.x + c.width / 2, y: c.y + c.height / 2, button: "left", buttons, clickCount: 1, pointerType: "pen" });
      await ev("mouseMoved", 0);
      await ev("mousePressed", 1);
      await ev("mouseReleased", 0);
    }
    await espera();
  };
  const estado = () => p.evaluate(() => ({ f: window.__fus.f, eq: window.__fus.eq, pediu: window.__fus.pediuEsboco }));
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first().locator("input").first();
  const digitar = async (rot, v) => {
    const i = campo(rot);
    await i.fill(String(v));
    await i.dispatchEvent("change");
    await espera();
  };
  const botao = (nome) => painel.getByRole("button", { name: nome, exact: true });
  const linhas = painel.locator(".fus-tabela tbody tr");
  const titulo = () => painel.locator(".fus-nav b").innerText();
  const erros = () => painel.locator(".prop-erro").allInnerTexts();
  const contornos = () => painel.locator(".fus-contorno").evaluateAll((l) => l.map((e) => e.getAttribute("points")).join(" | "));
  const captura = async (nome, alvo) => {
    if (!PASTA) return;
    if (alvo) await alvo.evaluate((e) => e.scrollIntoView({ block: "start" }));
    else await painel.evaluate((e) => e.closest("[class*=lateral], aside, #lateral")?.scrollTo(0, 0) ?? e.scrollIntoView({ block: "start" }));
    await espera();
    await p.screenshot({ path: `${PASTA}/${modo}-${nome}.png` });
  };
  /** alvos de 44 px, nada cortado e sem rolagem lateral */
  const medir = async (onde) => {
    const r = await p.evaluate(() => {
      const painel = document.getElementById("painel-comando"), pequenos = [], cortados = [];
      for (const e of painel.querySelectorAll("button, select, input:not([type=checkbox]), .interruptor, .fus-tabela tbody tr")) {
        const c = e.getBoundingClientRect();
        if (c.width && (c.height < 43.5 || (e.tagName === "BUTTON" && c.width < 43.5))) pequenos.push(`${e.tagName} "${(e.textContent || e.title).trim().slice(0, 20)}" ${Math.round(c.width)}x${Math.round(c.height)}`);
      }
      const tela = document.createElement("canvas").getContext("2d");
      for (const s of painel.querySelectorAll("select")) {
        tela.font = getComputedStyle(s).font;
        for (const o of s.options) if (tela.measureText(o.text).width > s.clientWidth - 32) cortados.push(`opção ${o.text}`);
      }
      for (const b of painel.querySelectorAll("button, td, th")) if (b.scrollWidth > b.clientWidth + 1 && b.clientWidth) cortados.push(`${b.tagName} ${b.textContent}`);
      for (const i of painel.querySelectorAll(".num input")) if (i.clientWidth < 48) cortados.push(`campo estreito ${i.clientWidth}`);
      // o cabeçalho de todo painel sai 6 px pela direita (margem negativa em style.css): fica de fora da conta
      const borda = painel.getBoundingClientRect().right;
      const largura = Math.max(0, ...[...painel.querySelectorAll("*")].filter((e) => !e.closest(".pc-cabecalho") && e.getClientRects().length).map((e) => e.getBoundingClientRect().right - borda));
      return { pequenos, cortados, largura: Math.floor(largura) };
    });
    if (tablet) ok(R(`${onde}: alvos ≥ 44 px`), !r.pequenos.length, r.pequenos.slice(0, 6).join("; "));
    ok(R(`${onde}: sem texto cortado nem rolagem lateral`), !r.cortados.length && r.largura <= 0, `${r.cortados.slice(0, 6).join("; ")} +${r.largura}`);
  };

  // ---------- 1. seções: vistas, tabela e escolha ----------
  ok(R("duas vistas e 7 linhas"), (await painel.locator(".fus-vista").count()) === 2 && (await linhas.count()) === 7);
  ok(R("a primeira seção aberta vem escolhida e destacada nas duas vistas"), (await titulo()).startsWith("Seção 2 de 7") && (await painel.locator(".fus-secao.escolhida").count()) === 2);
  ok(R("campos com calculadora"), (await painel.locator(".num .calc-abrir, .num button[aria-label*=alculadora], .num button[title*=alculadora]").count()) >= 9);
  await captura("1-secoes");
  await medir("seções");
  await clicar(linhas.nth(3));
  ok(R("tocar na linha escolhe a seção"), (await titulo()) === "Seção 4 de 7" && (await campo("Altura").inputValue()) === "120");
  await clicar(painel.locator('.fus-vista rect[data-secao="4"]').first());
  ok(R("tocar na seção na vista escolhe"), (await titulo()) === "Seção 5 de 7" && (await campo("Posição X").inputValue()) === "500");
  await clicar(botao("Seção anterior"));
  ok(R("‹ volta uma seção"), (await titulo()) === "Seção 4 de 7");

  // ---------- 2. editar ----------
  const antes = await contornos();
  await campo("Altura").fill("150");
  await espera();
  ok(R("a vista acompanha a digitação"), (await contornos()) !== antes && (await estado()).f.secoes[3].altura === 150);
  await digitar("Altura", "140");
  await digitar("Largura", "110");
  await digitar("Centro em Y", "-4");
  await digitar("Canto", "250");
  const s3 = (await estado()).f.secoes[3];
  ok(R("altura, largura, centro e canto (limitado a 100) gravados"), s3.altura === 140 && s3.largura === 110 && s3.centroY === -4 && s3.canto === 100, JSON.stringify(s3));
  await clicar(campo("Altura").locator("xpath=..").locator("button", { hasText: "+" }).last());
  ok(R("+ do campo soma o passo"), (await estado()).f.secoes[3].altura === 145);
  await digitar("Altura", "=100+20");
  ok(R("equação gravada no índice da seção"), (await estado()).eq["secoes.3.altura"] === "=100+20" && (await estado()).f.secoes[3].altura === 120);

  // ---------- 3. somar, remover, ordenar ----------
  await clicar(linhas.nth(1));
  await clicar(botao("Nova seção depois da escolhida"));
  let e = await estado();
  ok(R("+ Seção entra no meio e fica escolhida"), e.f.secoes.length === 8 && e.f.secoes[2].x === 75 && e.f.secoes[2].altura === 80 && (await titulo()) === "Seção 3 de 8", JSON.stringify(e.f.secoes[2]));
  ok(R("a equação anda com a seção"), e.eq["secoes.4.altura"] === "=100+20" && !e.eq["secoes.3.altura"], JSON.stringify(e.eq));
  await clicar(botao("Remover a seção 3"));
  e = await estado();
  ok(R("Remover tira a seção e devolve a equação"), e.f.secoes.length === 7 && e.eq["secoes.3.altura"] === "=100+20", JSON.stringify(e.eq));
  ok(R("Ordenar por X desligado com a tabela em ordem"), await botao("Põe as seções do nariz para a cauda").isDisabled());
  await clicar(linhas.nth(2));
  await digitar("Posição X", "600");
  ok(R("fora de ordem: erro na seção, linha marcada"), (await erros()).some((t) => /Fora de ordem/.test(t)) && (await painel.locator(".fus-tabela tr.com-erro").count()) === 2, (await erros()).join("; "));
  await campo("Posição X").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await captura("2-fora-de-ordem", painel.locator(".pc-caixa", { hasText: "Seção escolhida" }));
  await clicar(botao("Põe as seções do nariz para a cauda"));
  e = await estado();
  ok(R("ordenou e a escolha segue a mesma seção"), e.f.secoes.map((s) => s.x).join() === "0,30,300,500,600,750,900" && (await titulo()) === "Seção 5 de 7" && !(await erros()).length, e.f.secoes.map((s) => s.x).join());
  ok(R("a equação seguiu a seção ao ordenar"), e.eq["secoes.2.altura"] === "=100+20", JSON.stringify(e.eq));
  await digitar("Posição X", "500");
  ok(R("duas seções no mesmo X: erro"), (await erros()).some((t) => /Mesma posição X/.test(t)));
  await digitar("Posição X", "600");
  await digitar("Altura", "0");
  ok(R("altura zero no meio: erro ao lado da altura"), (await erros()).some((t) => /Altura maior que zero/.test(t)));
  await digitar("Altura", "70");
  // ponta fechada na cauda: a nova entra antes dela
  await clicar(linhas.nth(6));
  await digitar("Altura", "0");
  await digitar("Largura", "0");
  await clicar(botao("Nova seção depois da escolhida"));
  e = await estado();
  ok(R("+ Seção depois de uma ponta fechada entra antes dela"), e.f.secoes.length === 8 && e.f.secoes[6].x === 825 && e.f.secoes[7].altura === 0 && !(await erros()).length, `${e.f.secoes[6].x} ${(await erros()).join()}`);

  // ---------- 4. avisos do motor ----------
  await p.evaluate(() => {
    window.__fus.avisos = ["Seção 2: aviso do motor na seção.", { campo: "pose.y", texto: "Aviso no Y." }, "Os dois booms se cruzam."];
    window.__fus.desenhar();
  });
  await clicar(linhas.nth(1));
  const caixaDe = async (texto) => painel.locator(".pc-caixa", { has: p.locator(".prop-erro", { hasText: texto }) }).locator(".pc-caixa-titulo").innerText();
  ok(R("aviso de seção na seção escolhida"), /Seção escolhida/.test(await caixaDe("aviso do motor na seção")));
  ok(R("aviso com campo na caixa dele; o geral no alto"), /Posição/.test(await caixaDe("Aviso no Y")) && /Forma/.test(await caixaDe("booms se cruzam")));
  await p.evaluate(() => { window.__fus.avisos = []; window.__fus.desenhar(); });

  // ---------- 5. posição e espelhar ----------
  const chave = painel.locator(".interruptor", { hasText: "Espelhar" });
  await clicar(chave);
  ok(R("espelhar com Z = 0: erro no Z"), (await estado()).f.espelhar && (await erros()).some((t) => /Z diferente de 0/.test(t)));
  await digitar("Z \\(envergadura\\)", "150");
  await digitar("X \\(para trás\\)", "40");
  await digitar("Y \\(para cima\\)", "-10");
  await digitar("Giro", "5");
  e = await estado();
  ok(R("posição gravada e erro some"), JSON.stringify(e.f.pose) === '{"x":40,"y":-10,"z":150,"giro":5}' && !(await erros()).length, JSON.stringify(e.f.pose));
  await captura("3-posicao", painel.locator(".pc-caixa", { hasText: "Posição" }).last());

  // ---------- 6. revolução ----------
  const modoSel = painel.locator("label.campo", { hasText: /^\s*Modo/ }).locator("select");
  await modoSel.selectOption("revolucao");
  await espera();
  e = await estado();
  ok(R("revolução herda comprimento e diâmetro da tabela"), e.f.comprimento === 900 && e.f.diametro > 100 && !e.f.perfil, `${e.f.comprimento} ${e.f.diametro}`);
  ok(R("aviso de só simétricos e pede o perfil"), /Só perfis simétricos/.test(await painel.innerText()) && (await erros()).some((t) => /Escolha um perfil/.test(t)));
  await clicar(botao("Escolher o perfil da revolução"));
  const seletor = p.locator(".dialogo-perfis");
  await seletor.waitFor();
  await p.locator("#pf-nome").fill("0012");
  await espera(500);
  await clicar(seletor.getByText("NACA 0012", { exact: true }).first());
  await clicar(seletor.locator('button[data-b="usar"]').first());
  await espera(600);
  e = await estado();
  ok(R("perfil escolhido, vistas desenhadas, sem erro"), e.f.perfil?.nome === "NACA 0012" && (await painel.locator(".fus-vista").count()) === 2 && !(await erros()).length, `${e.f.perfil?.nome} ${(await erros()).join()}`);
  await digitar("Diâmetro máximo", "90");
  ok(R("diâmetro máximo na legenda"), /altura máx\. 90 mm · largura máx\. 90 mm/.test(await painel.innerText()));
  await captura("4-revolucao");
  await medir("revolução");
  await digitar("Comprimento", "0");
  ok(R("comprimento zero: erro"), (await erros()).some((t) => /comprimento precisa ser maior/.test(t)));
  await digitar("Comprimento", "800");
  await p.evaluate(() => {
    const f = window.__fus.f;
    f.perfil = { ...f.perfil, nome: "Arqueado", extradorso: f.perfil.extradorso.map(([x, y]) => [x, y + 0.03 * Math.sin(Math.PI * x)]) };
    window.__fus.desenhar();
  });
  ok(R("perfil arqueado: recusa em português"), (await erros()).some((t) => /arqueado/.test(t)));

  // ---------- 7. extrusão ----------
  await modoSel.selectOption("extrusao");
  await espera();
  ok(R("extrusão sem esboço: erro e sem vistas"), (await erros()).some((t) => /Escolha um esboço/.test(t)) && !(await painel.locator(".fus-vista").count()));
  await clicar(botao("Escolher o esboço da extrusão"));
  e = await estado();
  ok(R("esboço pelo callback"), e.pediu === 1 && e.f.esboco === "e1" && /Esboço da seção/.test(await painel.innerText()) && !(await erros()).length);
  await captura("5-extrusao");
  await medir("extrusão");
  await p.evaluate(() => { window.__fus.f.esboco = "sumiu"; window.__fus.desenhar(); });
  ok(R("esboço apagado: erro"), (await erros()).some((t) => /não existe mais/.test(t)));

  await modoSel.selectOption("secoes");
  await espera();
  ok(R("voltar a Por seções mantém a tabela"), (await linhas.count()) === 8);
  await captura("6-tabela", painel.locator(".pc-caixa", { hasText: "Tabela de seções" }));
  // remover até sobrar duas
  for (let i = 0; i < 6; i++) await clicar(painel.getByRole("button", { name: /^Remover a seção/ }));
  ok(R("com duas seções, Remover desliga"), (await linhas.count()) === 2 && (await botao("A fuselagem precisa de pelo menos duas seções").isDisabled()));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  for (const modo of (process.env.MODOS ?? "caneta,dedo,computador").split(",")) {
    try {
      await rodar(b, modo);
    } catch (e) {
      ok(`[${modo}] roteiro interrompido: ${e.message.slice(0, 400)}`, false);
    }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total} ok`);
  process.exit(falhas ? 1 : 0);
})();
