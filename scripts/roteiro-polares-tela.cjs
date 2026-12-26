// Roteiro de interface das polares (F6b): seletor de perfis no tablet 1280×800 (toque), no computador e no celular.
// Uso: pnpm pesos; pnpm dev --port 5199 e depois  node scripts/roteiro-polares-tela.cjs
// Capturas na pasta temporária do sistema (CAPTURAS=outra/pasta muda).
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const CAPTURAS = process.env.CAPTURAS ?? path.join(require("node:os").tmpdir(), "capturas-polares");
fs.mkdirSync(CAPTURAS, { recursive: true });
let falhas = 0;
const conferir = (ok, texto) => {
  console.log(`${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) falhas++;
};

async function abrir(b, perfil, viewport, toque) {
  const ctx = await b.newContext({ viewport, hasTouch: toque, isMobile: toque, deviceScaleFactor: 1, serviceWorkers: "block" });
  await ctx.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, perfil);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => conferir(false, `erro na página: ${e.message}`));
  await p.goto(BASE + "cad/#novo");
  await p.waitForTimeout(2500);
  return { ctx, p };
}

async function abrirSeletor(p, tocar) {
  await tocar(p.getByRole("tab", { name: "Toolbox" }));
  await tocar(p.locator("#faixa-comandos button", { hasText: "Perfis aerodinâmicos" }));
  await p.waitForSelector(".dialogo-perfis .pf-linha", { timeout: 15000 });
}

async function escolher(p, tocar, nome) {
  await p.locator("#pf-nome").fill(nome);
  await tocar(p.locator(".pf-linha").first());
  await p.waitForSelector(`.pf-detalhe h2:has-text("NACA ${nome}")`);
}

const graficos = (p) => p.locator(".pl-grafico").count();
const alvosPequenos = (p) => p.evaluate(() => [...document.querySelectorAll(".pf-polares button, .pf-polares input:not([type=file])")]
  .filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.outerHTML.slice(0, 80)));
const semRolagemLateral = (p) => p.evaluate(() => { const e = document.querySelector(".pf-detalhe"); return e.scrollWidth - e.clientWidth <= 1; });
const captura = async (p, nome, seletor) => {
  if (seletor) await p.locator(seletor).first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: path.join(CAPTURAS, `${nome}.png`) });
};
/** polar no formato do XFOIL, inventada: só para conferir a sobreposição */
const polarTexto = ` XFOIL polar for: NACA 2412 teste

 Mach =   0.000     Re =     1.000 e 6     Ncrit =   9.000

   alpha    CL        CD       CDp       CM     Top_Xtr  Bot_Xtr
  ------ -------- --------- --------- -------- -------- --------
${Array.from({ length: 15 }, (_, i) => { const a = -6 + i * 1.5; return `  ${a.toFixed(3)}  ${(0.22 + 0.105 * a).toFixed(4)}  ${(0.006 + 0.00007 * a * a).toFixed(5)}  0.0020  -0.0500  0.5000  0.8000`; }).join("\n")}
`;

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

  // ---------- tablet: tudo por toque ----------
  {
    const { ctx, p } = await abrir(b, "tablet", { width: 1280, height: 800 }, true);
    const tap = (l) => l.tap();
    let pesos = 0;
    ctx.on("request", (r) => r.url().endsWith(".bin") && pesos++);
    p.on("request", (r) => r.url().endsWith(".bin") && pesos++);
    await abrirSeletor(p, tap);
    await escolher(p, tap, "2412");
    conferir(pesos === 0 && (await graficos(p)) === 0, "tablet: navegar não baixa os pesos nem calcula");

    // sem os pesos
    await p.route("**/polares/*.bin", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" }));
    await tap(p.locator('[data-p="abrir"]'));
    await p.waitForSelector('[data-p="denovo"]:not([hidden])');
    conferir((await p.locator('[data-p="estado"]').innerText()).includes("não estão disponíveis"), "tablet: sem os pesos, mensagem na tela");
    await captura(p, "tablet-sem-pesos", '[data-p="estado"]');
    await p.unroute("**/polares/*.bin");
    await tap(p.locator('[data-p="denovo"]'));
    await p.waitForSelector(".pl-grafico", { timeout: 20000 });
    conferir((await graficos(p)) === 5, "tablet: cinco gráficos");
    conferir((await p.locator(".pl-selo").innerText()) === "estimado", "tablet: etiqueta estimado");
    conferir((await p.locator(".pl-tabela").innerText()).includes("Melhor Cl/Cd"), "tablet: tabela de valores");
    const alvos = await alvosPequenos(p);
    conferir(!alvos.length, `tablet: alvos ≥ 44 px ${alvos.join(" | ")}`);
    conferir(await semRolagemLateral(p), "tablet: detalhe sem rolagem lateral");
    await captura(p, "tablet-graficos", '[data-g="cl-alfa"]');

    // toque num gráfico: balão
    const g = p.locator('[data-g="cl-alfa"]');
    await g.scrollIntoViewIfNeeded();
    await g.locator(".pl-svg").tap({ position: { x: 150, y: 80 } });
    const balao = await g.locator(".pl-balao").innerText();
    conferir(/α .*°/.test(balao), `tablet: toque lê o valor (${balao.replace(/\n/g, " ")})`);
    const polarDo = p.locator('[data-g="cl-cd"]');
    await polarDo.scrollIntoViewIfNeeded();
    await polarDo.locator(".pl-svg").tap({ position: { x: 120, y: 80 } });
    conferir((await polarDo.locator(".pl-balao").innerText()).includes("Cd "), "tablet: Cl × Cd lê o ponto mais próximo");
    await captura(p, "tablet-leitura");

    // importar polar
    await p.locator('[data-p="arquivo"]').setInputFiles({ name: "p.txt", mimeType: "text/plain", buffer: Buffer.from(polarTexto) });
    await p.waitForSelector(".pl-importada");
    conferir((await p.locator(".pl-legenda").innerText()).includes("(importada)"), "tablet: polar importada identificada na legenda");
    conferir((await p.locator(".pl-tabela tr").first().locator("th").count()) === 3, "tablet: importada ganha coluna na tabela");
    await captura(p, "tablet-importada", ".pl-legenda");
    await p.locator('[data-p="arquivo"]').setInputFiles({ name: "ruim.txt", mimeType: "text/plain", buffer: Buffer.from("nada") });
    await p.waitForSelector("p.pl-avisos");
    conferir((await p.locator("p.pl-avisos").innerText()).includes("Não achei a tabela"), "tablet: arquivo ruim dá o motivo");
    await tap(p.locator("[data-tirar-polar]"));
    await p.waitForSelector(".pl-importada", { state: "detached" });
    conferir(true, "tablet: tirar a importada");

    // comparar 4
    await tap(p.locator('[data-b="comparar"]'));
    for (const n of ["0012", "4415", "6409"]) {
      await escolher(p, tap, n);
      await tap(p.locator('[data-b="comparar"]'));
    }
    await p.waitForFunction(() => document.querySelectorAll(".pl-tabela tr:first-child th").length === 5, null, { timeout: 15000 });
    const cores = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".pl-legenda li")].filter((l) => l.querySelector("i")).map((l) => [l.textContent, l.querySelector("i").style.background])));
    const antes = await cores();
    conferir(new Set(Object.values(antes)).size === 4, "tablet: 4 perfis, 4 cores");
    await captura(p, "tablet-comparacao", '[data-g="cl-alfa"]');
    await tap(p.locator('[data-tirar="naca:0012"]'));
    await p.waitForFunction(() => document.querySelectorAll(".pl-tabela tr:first-child th").length === 4);
    const depois = await cores();
    conferir(Object.entries(depois).every(([n, c]) => antes[n] === c), "tablet: tirar um da comparação não repinta os outros");

    // Re e Ncrit sem travar; confiança baixa
    const nitido = await p.locator(".pl-cond").innerText();
    await p.evaluate(() => {
      window.maior = 0;
      let t = performance.now();
      const bater = () => { const n = performance.now(); window.maior = Math.max(window.maior, n - t); t = n; requestAnimationFrame(bater); };
      requestAnimationFrame(bater);
    });
    await p.locator("#pf-vel").fill("0,3"); // Re ≈ 1.600: a rede perde a confiança
    await p.locator("#pf-corda").fill("80");
    await p.locator('[data-p="ncrit"]').fill("5");
    await p.waitForFunction((a) => { const e = document.querySelector(".pl-cond"); return e && e.textContent !== a && e.textContent.includes("Ncrit 5"); }, nitido, { timeout: 15000 });
    const maior = await p.evaluate(() => window.maior);
    conferir(maior < 250, `tablet: mudar Re e Ncrit não trava a tela (maior quadro ${maior.toFixed(0)} ms)`);
    conferir((await p.locator("ul.pl-avisos").innerText()).includes("Reynolds muito baixo"), "tablet: aviso de Reynolds baixo");
    conferir((await p.locator(".pl-curva.pl-baixa").count()) > 0, "tablet: trecho de confiança baixa tracejado");
    await captura(p, "tablet-confianca-baixa", '[data-g="cl-alfa"]');
    await captura(p, "tablet-avisos", "ul.pl-avisos");
    await p.locator('[data-p="ncrit"]').fill("99");
    await p.waitForTimeout(100);
    conferir((await p.locator('[data-p="estado"]').innerText()).includes("Ncrit vai de 1 a 20"), "tablet: Ncrit fora da faixa avisado");
    await p.locator('[data-p="ncrit"]').fill("9");

    // fechar no meio de um cálculo (o pedido fica preso no carregamento dos pesos)
    await tap(p.locator('[data-b="fechar"]'));
    await p.evaluate(() => caches.delete("wjpolares"));
    await p.route("**/polares/*.bin", () => {});
    await abrirSeletor(p, tap);
    await escolher(p, tap, "2412");
    await p.waitForSelector('[data-p="estado"]:has-text("Calculando")');
    await tap(p.locator('[data-b="fechar"]'));
    await p.waitForTimeout(500);
    conferir((await p.locator(".dialogo-perfis").count()) === 0, "tablet: fechar no meio do cálculo, sem erro na página");
    await p.unroute("**/polares/*.bin");
    await abrirSeletor(p, tap);
    await escolher(p, tap, "2412");
    await p.waitForSelector(".pl-grafico", { timeout: 20000 });
    conferir((await graficos(p)) === 5, "tablet: reabrir calcula de novo");
    await ctx.close();
  }

  // ---------- computador: mouse ----------
  {
    const { ctx, p } = await abrir(b, "computador", { width: 1440, height: 900 }, false);
    const clicar = (l) => l.click();
    await abrirSeletor(p, clicar);
    await escolher(p, clicar, "2412");
    await clicar(p.locator('[data-p="abrir"]'));
    await p.waitForSelector(".pl-grafico", { timeout: 20000 });
    const g = p.locator('[data-g="ef-alfa"]');
    await g.scrollIntoViewIfNeeded();
    await g.locator(".pl-svg").hover({ position: { x: 100, y: 60 } });
    conferir(await g.locator(".pl-balao").isVisible(), "computador: passar o mouse mostra o balão");
    await captura(p, "computador");
    await p.mouse.move(5, 5);
    conferir(!(await g.locator(".pl-balao").isVisible()), "computador: mouse fora esconde o balão");
    await ctx.close();
  }

  // ---------- celular ----------
  {
    const { ctx, p } = await abrir(b, "celular", { width: 390, height: 844 }, true);
    const tap = (l) => l.tap();
    await abrirSeletor(p, tap);
    await tap(p.locator(".pf-linha").nth(3));
    await p.waitForSelector(".pf-detalhe .perfil-svg");
    await tap(p.locator('[data-p="abrir"]'));
    await p.waitForSelector(".pl-grafico", { timeout: 20000 });
    conferir(await semRolagemLateral(p), "celular: sem rolagem lateral");
    const alvos = await alvosPequenos(p);
    conferir(!alvos.length, `celular: alvos ≥ 44 px ${alvos.join(" | ")}`);
    await captura(p, "celular-graficos", '[data-g="cl-alfa"]');
    await captura(p, "celular-tabela", ".pl-tabela");
    await ctx.close();
  }

  await b.close();
  if (falhas) {
    console.error(`${falhas} falha(s)`);
    process.exit(1);
  }
  console.log("Roteiro da tela das polares: tudo certo.");
})();
