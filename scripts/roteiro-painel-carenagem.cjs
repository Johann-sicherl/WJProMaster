// Roteiro do painel da Carenagem, no tablet (dedo), no celular (dedo) e no computador (mouse). O painel ainda não está
// ligado ao app: o roteiro o carrega por import dinâmico na página do WJCAD e o monta no lugar do painel de comando, com um
// app de mentira.   pnpm dev --port 5199 e depois: node scripts/roteiro-painel-carenagem.cjs [pasta-das-capturas]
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
    const m = await import("/src/ui/painelCarenagem.ts");
    const { novaFeature } = await import("/src/model.ts");
    const { avaliarExpressao } = await import("/src/equacoes.ts");
    const painel = document.getElementById("painel-comando");
    document.getElementById("arvore").hidden = true;
    painel.hidden = false;
    const asa = novaFeature("asa", 1), deriva = { ...novaFeature("asa", 2), nome: "Deriva" }, fus = novaFeature("fuselagem", 1);
    const h = (window.__car = {
      finais: 0, eq: {}, asa, fus,
      c: { ...novaFeature("carenagem", 1), aeronave: "a1" },
      opcoes: { partes: [asa, deriva, fus], usado: undefined, avisos: undefined },
    });
    const contexto = {
      aoMudar: (final) => {
        if (!final) return;
        h.finais++;
        h.desenhar();
      },
      redesenhar: () => h.desenhar(),
      ok: () => {}, cancelar: () => {},
      campoAtivo: null, ativarCampo: () => {}, rotuloRef: () => "", realcarRef: () => {},
      equacao: (c) => h.eq[c],
      definirEquacao: (c, e) => (e ? (h.eq[c] = e) : delete h.eq[c]),
      avaliar: (t) => avaliarExpressao(t, new Map()),
      recolhidas: new Set(),
    };
    h.desenhar = () => renderizarFormulario(painel, h.c, m.esquemaCarenagem(h.c, h.opcoes), contexto);
    h.desenhar();
  });

  // no celular o painel é uma gaveta: abre se estiver fora da tela
  if (dispositivo === "celular") await p.evaluate(() => document.body.classList.add("lateral-aberta"));
  const espera = (ms = 250) => p.waitForTimeout(ms);
  await espera(600);
  const painel = p.locator("#painel-comando");
  const clicar = async (l) => {
    if (toque) await l.tap();
    else await l.click();
    await espera();
  };
  const c = () => p.evaluate(() => window.__car.c);
  const texto = () => painel.innerText();
  const campo = (rot) => painel.locator("label.campo", { hasText: rot });
  const foto = async (nome) => PASTA && (await p.screenshot({ path: `${PASTA}/${modo}-${nome}.png` }));

  ok(R("explica para que serve"), (await texto()).includes("Suaviza o encontro da asa com a fuselagem."));
  ok(R("sem escolha, pede a asa e a fuselagem"), (await texto()).includes("Falta escolher a asa.") && (await texto()).includes("Falta escolher a fuselagem."));
  const ids = await p.evaluate(() => [window.__car.asa.id, window.__car.fus.id]);
  await campo("Asa ou cauda").locator("select").selectOption(ids[0]);
  await espera();
  await campo("Fuselagem").locator("select").selectOption(ids[1]);
  await espera();
  ok(R("escolher grava na carenagem"), (await c()).asa === ids[0] && (await c()).fuselagem === ids[1]);
  ok(R("completa, não sobra aviso"), !(await texto()).includes("⚠"));
  ok(R("automático: sem campos de raio e cauda"), (await painel.locator(".num").count()) === 0);
  await p.evaluate(() => { window.__car.opcoes.usado = { raio: 16, cauda: 30 }; window.__car.desenhar(); });
  ok(R("automático: mostra o tamanho usado"), (await texto()).includes("Em uso: raio 16 mm e cauda 30 mm."));
  await foto("automatico");

  await clicar(painel.locator("label.interruptor", { hasText: "Tamanho automático" }));
  ok(R("desligar o automático abre raio e cauda"), !(await c()).automatica && (await painel.locator(".num").count()) === 2);
  const raio = campo("Raio").locator("input[inputmode=decimal]");
  await clicar(campo("Raio").getByRole("button", { name: "+", exact: true }));
  ok(R("+ aumenta o raio"), (await c()).raio === 17, `${(await c()).raio}`);
  await raio.fill("12,5");
  await raio.blur();
  await espera();
  ok(R("digitar grava o raio"), (await c()).raio === 12.5, `${(await c()).raio}`);
  ok(R("os dois campos têm a calculadora"), (await painel.locator(".num .calc-botao, .num [title*=alculadora]").count()) === 2);
  await raio.fill("0");
  await raio.blur();
  await espera();
  ok(R("raio zero avisa antes do OK"), (await texto()).includes("O raio precisa ser maior que zero."));
  await raio.fill("10");
  await raio.blur();
  await espera();

  // alvos de toque: botões, seleções e a linha da caixa de marcar
  if (toque) {
    const pequenos = await painel.evaluate((el) => [...el.querySelectorAll("button, select, label.interruptor")]
      .map((e) => [e.textContent.trim().slice(0, 20) || e.tagName, Math.round(e.getBoundingClientRect().height)])
      .filter(([, h]) => h > 0 && h < 44));
    ok(R("alvos de toque >= 44 px"), !pequenos.length, JSON.stringify(pequenos));
  }

  await p.evaluate(() => { window.__car.opcoes.avisos = ["Carenagem: a asa não encosta na fuselagem; faltam 12 mm. Aproxime a raiz ou aumente a fuselagem."]; window.__car.desenhar(); });
  ok(R("aviso do motor em linguagem simples"), (await texto()).includes("A asa não encosta na fuselagem; faltam 12 mm."));
  await foto("aviso");
  await p.evaluate(() => { window.__car.fus.modo = "extrusao"; window.__car.opcoes.avisos = ["Carenagem: repetido do motor"]; window.__car.desenhar(); });
  ok(R("fuselagem por extrusão avisa e não repete o motor"), (await texto()).includes("fuselagem por extrusão") && !(await texto()).includes("epetido do motor"));
  await p.evaluate(() => { window.__car.opcoes.partes = []; window.__car.desenhar(); });
  ok(R("aeronave sem partes diz o que falta"), (await texto()).includes("ainda não tem asa") && (await texto()).includes("ainda não tem fuselagem"));
  await foto("vazia");
  // o cabeçalho ✓/✕ é comum a todos os painéis (sangra 6 px de cada lado): aqui só as caixas deste
  const fora = await painel.evaluate((el) => [...el.querySelectorAll(".pc-caixa *")]
    .filter((e) => e.getBoundingClientRect().right > el.getBoundingClientRect().right + 1)
    .map((e) => `${e.tagName}.${e.className}`).slice(0, 6));
  ok(R("nada das caixas passa da largura do painel"), !fora.length, `${fora}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  for (const modo of Object.keys(TELAS)) await rodar(b, modo);
  await b.close();
  console.log(`\n${total - falhas}/${total} passaram`);
  process.exit(falhas ? 1 : 0);
})();
