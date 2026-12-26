// Roteiro do painel da Aeronave (A8a), no tablet (dedo), no celular (dedo) e no computador (mouse). O painel ainda não está
// ligado ao app: o roteiro o carrega por import dinâmico na página do WJCAD e o monta no lugar do painel de comando, com um
// app de mentira que guarda o que o painel pede (e confirma sozinho).
//   pnpm dev --port 5199 e depois: node scripts/roteiro-painel-aeronave.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (nome, cond, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

const TELAS = {
  tablet: { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, dispositivo: "tablet" },
  celular: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, dispositivo: "celular" },
  computador: { viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false, dispositivo: "computador" },
};

async function rodar(b, modo) {
  const { dispositivo, ...tela } = TELAS[modo];
  const toque = modo !== "computador";
  const R = (n) => `[${modo}] ${n}`;
  const ctx = await b.newContext({ ...tela, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => ok(R(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(R(`erro no console: ${m.text().slice(0, 200)}`), false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, dispositivo);
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);

  await p.evaluate(async () => {
    const { renderizarFormulario } = await import("/src/ui/formulario.ts");
    const m = await import("/src/ui/painelAeronave.ts");
    const { avaliarExpressao } = await import("/src/equacoes.ts");
    const painel = document.getElementById("painel-comando");
    const arvore = document.getElementById("arvore");
    arvore.hidden = true;
    painel.hidden = false;
    let n = 0;
    const h = (window.__aer = {
      chamadas: [], partes: [], eq: {}, avisos: {},
      grupo: { id: "a1", nome: "Aeronave", suprimida: false, tipo: "aeronave", carenagemAutomatica: true, unir: "aoExportar" },
    });
    const dar = (l) => l.map((x) => (x.id ? x : { ...x, id: `p${++n}`, aeronave: "a1", suprimida: false }));
    const o = {
      partes: () => h.partes,
      aviso: (id) => h.avisos[id],
      abrirParte: (id) => h.chamadas.push(["abrir", id]),
      suprimir: (id, s) => { h.chamadas.push(["suprimir", id, s]); h.partes.find((x) => x.id === id).suprimida = s; h.desenhar(); },
      criarPartes: (l) => { h.chamadas.push(["criar", l.map((x) => x.nome)]); h.partes = [...h.partes, ...dar(l)]; h.desenhar(); },
      aplicarModelo: (ponto, l) => { h.chamadas.push(["modelo", ponto, l.length, h.partes.length]); h.partes = dar(l); h.desenhar(); },
      trocarPartes: (mud) => { h.chamadas.push(["trocar", mud.removidas.map((x) => x.nome)]); h.partes = dar(mud.partes); h.desenhar(); },
    };
    const contexto = {
      aoMudar: (final) => {
        h.chamadas.push(["mudar", final]);
        if (final) return h.desenhar();
        const v = painel.querySelector(".aer-vistas");
        if (v) m.preencherVistasAeronave(v, m.formAeronave(h.grupo, o), o);
      },
      redesenhar: () => h.desenhar(),
      ok: () => {}, cancelar: () => {},
      campoAtivo: null, ativarCampo: () => {}, rotuloRef: () => "", realcarRef: () => {},
      equacao: (c) => h.eq[c],
      definirEquacao: (c, e) => (e ? (h.eq[c] = e) : delete h.eq[c]),
      avaliar: (t) => avaliarExpressao(t, new Map()),
      recolhidas: new Set(),
    };
    h.desenhar = () => {
      const forma = m.formAeronave(h.grupo, o);
      const rolagem = painel.scrollTop;
      renderizarFormulario(painel, forma, m.esquemaAeronave(forma, o), contexto);
      painel.scrollTop = rolagem;
    };
    h.desenhar();
  });

  // no celular o painel é uma gaveta: abre se estiver fora da tela
  if (dispositivo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));
  const espera = (ms = 250) => p.waitForTimeout(ms);
  const painel = p.locator("#painel-comando");
  const clicar = async (l) => {
    if (toque) await l.tap();
    else await l.click();
    await espera();
  };
  const estado = () => p.evaluate(() => ({ partes: window.__aer.partes, chamadas: window.__aer.chamadas, grupo: window.__aer.grupo }));
  const ultima = async (tipo) => (await estado()).chamadas.filter((c) => c[0] === tipo).pop();
  const botao = (nome) => painel.getByRole("button", { name: nome, exact: true });
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first().locator("input").first();
  const digitar = async (rot, v) => {
    const i = campo(rot);
    await i.fill(String(v));
    await i.dispatchEvent("change");
    await espera();
  };
  const selecionar = async (rot, v) => {
    await painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first().locator("select").selectOption(v);
    await espera();
  };
  const captura = async (nome, alvo) => {
    if (!PASTA) return;
    if (alvo) await alvo.evaluate((e) => e.scrollIntoView({ block: "start" }));
    else await p.evaluate(() => { document.getElementById("painel-comando").scrollTop = 0; });
    await espera();
    await p.screenshot({ path: `${PASTA}/${modo}-${nome}.png` });
  };
  const medir = async (onde) => {
    const r = await p.evaluate(() => {
      const painel = document.getElementById("painel-comando"), pequenos = [], cortados = [];
      for (const e of painel.querySelectorAll("button, select, input:not([type=checkbox]), .interruptor")) {
        const c = e.getBoundingClientRect();
        if (c.width && (c.height < 43.5 || (e.tagName === "BUTTON" && c.width < 43.5))) pequenos.push(`${e.tagName} "${(e.textContent || e.title).trim().slice(0, 30)}" ${Math.round(c.width)}x${Math.round(c.height)}`);
      }
      for (const b of painel.querySelectorAll("button:not(.aer-nome)")) if (b.scrollWidth > b.clientWidth + 1 && b.clientWidth) cortados.push(`${b.tagName} ${b.textContent}`);
      for (const i of painel.querySelectorAll(".num input")) if (i.clientWidth < 48) cortados.push(`campo estreito ${i.clientWidth}`);
      const borda = painel.getBoundingClientRect().right;
      const largura = Math.max(0, ...[...painel.querySelectorAll("*")].filter((e) => !e.closest(".pc-cabecalho") && !e.closest("svg") && e.getClientRects().length).map((e) => e.getBoundingClientRect().right - borda));
      return { pequenos, cortados, largura: Math.floor(largura), pagina: document.documentElement.scrollWidth - innerWidth };
    });
    if (toque) ok(R(`${onde}: alvos ≥ 44 px`), !r.pequenos.length, r.pequenos.slice(0, 8).join("; "));
    ok(R(`${onde}: sem texto cortado nem rolagem lateral`), !r.cortados.length && r.largura <= 0 && r.pagina <= 0, `${r.cortados.slice(0, 6).join("; ")} +${r.largura} +${r.pagina}`);
  };

  // ---------- 1. ponto de partida com o grupo vazio ----------
  ok(R("vazio: ponto de partida e medidas com calculadora"), (await campo("Envergadura").inputValue()) === "1000" && (await painel.locator(".num input[data-calculadora]").count()) === 3);
  await captura("1-vazio");
  await medir("vazio");
  await selecionar("Ponto de partida", "vazio");
  ok(R("vazio escolhido: nada a criar"), await botao("Criar as partes do ponto de partida").isDisabled());
  await selecionar("Ponto de partida", "convencional");
  await digitar("Envergadura", "0");
  ok(R("envergadura mínima 1"), (await campo("Envergadura").inputValue()) === "1");
  await digitar("Envergadura", "1200");
  await digitar("Corda na raiz", "240");
  await digitar("Corda na ponta", "150");
  await clicar(botao("Criar as partes do ponto de partida"));
  let e = await estado();
  ok(R("criou pelo callback com as medidas"), e.partes.length === 4 && e.partes[1].estacoes[1].posicao === 600 && e.partes[1].estacoes[0].corda === 240, e.partes.map((x) => x.nome).join());
  ok(R("lista, três vistas e volumes"), (await painel.locator(".aer-parte").count()) === 4 && (await painel.locator(".aer-vista").count()) === 3 && /Volume de cauda: horizontal 0,50/.test(await painel.innerText()));
  await captura("2-criada");
  await medir("criada");

  // ---------- 2. lista e vistas ----------
  const id = (nome) => e.partes.find((x) => x.nome === nome).id;
  await clicar(botao("Abrir o painel de Asa"));
  ok(R("tocar na lista abre a parte"), (await ultima("abrir"))?.[1] === id("Asa"));
  // na vista de cima, um ponto da asa longe da fuselagem
  const tocarNaVista = async (vista, parte) => {
    const alvo = painel.locator(`.aer-vista[data-vista="${vista}"] g[data-parte="${parte}"] polygon`).last();
    await alvo.evaluate((el) => el.closest("svg").scrollIntoView({ block: "center" }));
    const c = await alvo.boundingBox();
    const x = c.x + c.width / 2, y = c.y + c.height / 2;
    if (toque) await p.touchscreen.tap(x, y);
    else await p.mouse.click(x, y);
    await espera();
  };
  await tocarNaVista("cima", id("Asa"));
  ok(R("tocar na vista escolhe a parte"), (await painel.locator(".aer-parte.escolhida").getAttribute("data-parte")) === id("Asa") && (await painel.locator(".aer-desenho.escolhida").count()) === 3 && (await campo("X \\(para trás").count()) === 1);
  await clicar(botao("Escolher Estabilizador (posição)"));
  ok(R("o botão de posição escolhe pela lista sem abrir"), (await painel.locator(".aer-parte.escolhida").getAttribute("data-parte")) === id("Estabilizador") && (await ultima("abrir"))?.[1] === id("Asa"));

  // ---------- 3. posição ----------
  const caminho = () => painel.locator(`.aer-vista[data-vista="lado"] g[data-parte="${id("Estabilizador")}"] polygon`).first().getAttribute("points");
  const antes = await caminho();
  await campo("Y \\(para cima").fill("80");
  await espera();
  ok(R("a vista acompanha a digitação"), (await caminho()) !== antes && (await estado()).partes.find((x) => x.nome === "Estabilizador").pose.y === 80);
  await digitar("Y \\(para cima", "=50+40");
  await digitar("Z \\(envergadura", "-20");
  await digitar("Giro em torno", "270");
  e = await estado();
  const pose = e.partes.find((x) => x.nome === "Estabilizador").pose;
  ok(R("posição e giro gravados (equação; giro limitado a 180)"), pose.y === 90 && pose.z === -20 && pose.giro === 180, JSON.stringify(pose));
  ok(R("os quatro campos têm calculadora"), (await painel.locator(".pc-caixa", { hasText: "Parte escolhida" }).locator("input[data-calculadora]").count()) === 4);
  await captura("3-escolhida", painel.locator(".pc-caixa", { hasText: "Parte escolhida" }));
  await medir("escolhida");

  // ---------- 4. olho e avisos ----------
  await clicar(botao("Ocultar (suprimir) Estabilizador"));
  ok(R("olho suprime pelo callback e tira do desenho"), (await ultima("suprimir"))?.[2] === true && (await painel.locator(`g[data-parte="${id("Estabilizador")}"]`).count()) === 0);
  await clicar(botao("Mostrar Estabilizador"));
  ok(R("mostrar devolve"), (await painel.locator(`g[data-parte="${id("Estabilizador")}"]`).count()) === 3);
  await p.evaluate((i) => { window.__aer.avisos[i] = "A carenagem encolheu 2 mm."; window.__aer.desenhar(); }, id("Asa"));
  ok(R("aviso com o motivo embaixo da parte"), /⚠ Asa: A carenagem encolheu 2 mm\./.test(await painel.innerText()));

  // ---------- 5. novas partes ----------
  await clicar(botao("Acrescentar uma fuselagem"));
  await clicar(botao("Acrescentar uma asa"));
  ok(R("+ Fuselagem e + Asa pelo callback"), (await painel.locator(".aer-parte").count()) === 6 && (await painel.locator('.aer-parte', { hasText: "Fuselagem 2" }).count()) === 1 && (await painel.locator(".aer-parte", { hasText: "Asa 2" }).count()) === 1);
  await selecionar("Tipo de cauda", "v");
  await clicar(botao("Trocar o tipo de cauda"));
  e = await estado();
  ok(R("trocar para V: avisa quem sai"), e.partes.some((x) => x.papel === "v") && !e.partes.some((x) => x.papel === "deriva") && /Saem da aeronave: .*Deriva/.test(await painel.innerText()));
  await captura("4-cauda-v", painel.locator(".pc-caixa", { hasText: "Cauda" }).first());

  // ---------- 6. união e carenagem ----------
  await clicar(painel.locator(".interruptor", { hasText: "Carenagem automática" }));
  await selecionar("Unir as partes", "sempre");
  e = await estado();
  ok(R("carenagem e união gravadas no grupo"), e.grupo.carenagemAutomatica === false && e.grupo.unir === "sempre");

  // ---------- 7. trocar o ponto de partida ----------
  ok(R("com partes, o ponto de partida fica recolhido"), (await campo("Envergadura").count()) === 0);
  await clicar(painel.locator(".pc-caixa-titulo input"));
  await selecionar("Ponto de partida", "doisBooms");
  const quantas = (await estado()).partes.length;
  await clicar(botao("Propor a troca das partes pelo ponto de partida"));
  const c = await ultima("modelo");
  ok(R("propõe pelo callback, com as partes que existiam"), c?.[1] === "doisBooms" && c[3] === quantas && /Nada é apagado sem confirmação/.test(await painel.innerText()));
  await captura("5-booms-vistas", painel.locator(".pc-caixa", { hasText: "Vistas" }));
  await medir("dois booms");
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  for (const modo of (process.env.MODOS ?? "tablet,celular,computador").split(",")) {
    try {
      await rodar(b, modo);
    } catch (e) {
      ok(`[${modo}] roteiro interrompido: ${e.message.slice(0, 600)}`, false);
    }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total} ok`);
  process.exit(falhas ? 1 : 0);
})();
