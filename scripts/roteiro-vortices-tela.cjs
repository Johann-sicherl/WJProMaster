// Roteiro de interface da malha de vórtices: janela "Sustentação e arrasto" no tablet 1280×800 (toque), no celular e
// no computador. A janela é aberta pela função de entrada, no servidor de desenvolvimento (o botão do app é
// conferido em scripts/roteiro-vortices-botao.cjs). Uso: pnpm dev --port 5199 e depois  node scripts/roteiro-vortices-tela.cjs
// Capturas na pasta temporária do sistema (CAPTURAS=outra/pasta muda).
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const CAPTURAS = process.env.CAPTURAS ?? path.join(require("node:os").tmpdir(), "capturas-vortices");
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
  p.on("console", (m) => m.type() === "error" && conferir(false, `console: ${m.text()}`));
  await p.goto(BASE + "cad/#novo");
  await p.waitForTimeout(2500);
  return { ctx, p };
}

/** abre a janela com as asas dadas: cada uma é { id, nome, ...mudanças sobre a asa de fábrica } */
const janela = (p, asas, op) =>
  p.evaluate(async ([asas, op]) => {
    const { paramAsaPadrao } = await import("/src/aerofolios/asa.ts");
    const { abrirMalhaVortices } = await import("/src/ui/malhaVortices.ts");
    void abrirMalhaVortices(asas.map((a) => ({ ...paramAsaPadrao(), ...a })), op);
  }, [asas, op]);

/** o motor chamado direto, sem a camada da tela: os números a conferir */
const motor = (p, alfa, velocidade, temperatura = 20, altitude = 0) =>
  p.evaluate(async ([alfa, velocidade, temperatura, altitude]) => {
    const { paramAsaPadrao } = await import("/src/aerofolios/asa.ts");
    const { malhaVortices, resolverVortices, superficieDaAsa } = await import("/src/aerofolios/vortices.ts");
    const { propriedadesAr } = await import("/src/comum/ar.ts");
    const ar = propriedadesAr(temperatura, altitude);
    const r = resolverVortices(malhaVortices({ superficies: [superficieDaAsa(paramAsaPadrao())], simetria: true, mach: velocidade / ar.som }), alfa);
    const qs = (0.5 * ar.rho * velocidade ** 2 * r.ref.area) / 1e6;
    const n = (v, c) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
    return { alfa: `${n(alfa, 2)}°`, cl: n(r.CL, 3), cdi: n(r.CDi, 5), cm: n(r.Cm, 4), oswald: n(r.oswald, 3), pn: `x = ${n(r.pontoNeutro, 1)} mm`, sust: `${n(qs * r.CL, 2)} N`, arrasto: `${n(qs * r.CDi, 3)} N`, ar: `${n(ar.rho, 3)} kg/m³` };
  }, [alfa, velocidade, temperatura, altitude]);

const tela = (p) =>
  p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".mv-cartao")].map((c) => [c.dataset.v, { b: c.querySelector("b").textContent, s: c.querySelector("small")?.textContent ?? "" }])));

/** espera a conta terminar (a linha do tempo aparece no fim) */
const pronta = async (p) => {
  await p.waitForSelector(".mv-andamento", { state: "hidden", timeout: 60000 });
  await p.waitForFunction(() => document.querySelector("[data-tempo]")?.textContent && !document.querySelector("[data-saida]").classList.contains("mv-velho"), null, { timeout: 60000 });
};

async function conferirNumeros(p, alfa, velocidade, rotulo, temperatura) {
  const m = await motor(p, alfa, velocidade, temperatura), t = await tela(p);
  for (const k of ["alfa", "cl", "cdi", "cm", "oswald", "pn", "ar"]) conferir(t[k]?.b === m[k], `${rotulo}: ${k} na tela = motor (${t[k]?.b} × ${m[k]})`);
  conferir(t.cl.s.startsWith(m.sust) && t.cdi.s === m.arrasto, `${rotulo}: forças (${t.cl.s} · ${t.cdi.s})`);
}

const alvosPequenos = (p) => p.evaluate(() => [...document.querySelectorAll(".dialogo-vortices :is(button, input:not([type=checkbox]), select, label.pf-chave)")]
  .filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.outerHTML.slice(0, 80)));
const semRolagemLateral = (p) => p.evaluate(() => [".mv-corpo", ".mv-resultados", ".mv-entradas"].every((s) => { const e = document.querySelector(s); return e.scrollWidth - e.clientWidth <= 1; }));
const captura = async (p, nome, seletor) => {
  if (seletor) await p.locator(seletor).first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: path.join(CAPTURAS, `${nome}.png`) });
};
const escrever = async (p, tocar, id, valor) => {
  await tocar(p.locator(`#mv-${id}`));
  await p.locator(`#mv-${id}`).fill(valor);
};

const ASA = { id: "a1", nome: "Asa" };

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

  // ---------- tablet: tudo por toque ----------
  {
    const { ctx, p } = await abrir(b, "tablet", { width: 1280, height: 800 }, true);
    const tap = (l) => l.tap();
    await janela(p, [ASA]);
    await pronta(p);
    await conferirNumeros(p, 3, 15, "tablet, abrir");
    const tempo = await p.locator("[data-tempo]").textContent();
    console.log(`  tempo (malha normal, 1ª conta): ${tempo}`);
    conferir((await p.locator(".pl-grafico").count()) === 5, "tablet: cinco gráficos");
    conferir((await p.locator(".mv-limites").textContent()).includes("não vê estol"), "tablet: aviso dos limites à vista");
    await captura(p, "tablet-aberta");

    await escrever(p, tap, "alfa", "6,5");
    await pronta(p);
    await conferirNumeros(p, 6.5, 15, "tablet, ângulo 6,5°");
    await escrever(p, tap, "velocidade", "30");
    await pronta(p);
    await conferirNumeros(p, 6.5, 30, "tablet, 30 m/s");
    conferir((await p.locator("[data-kmh]").textContent()) === "= 108,0 km/h", "tablet: km/h ao lado");
    console.log(`  tempo (malha normal, repetida): ${await p.locator("[data-tempo]").textContent()}`);
    await captura(p, "tablet-curvas", "[data-g=mv-cl-alfa]");

    // dia quente
    await escrever(p, tap, "temperatura", "35");
    await pronta(p);
    await conferirNumeros(p, 6.5, 30, "tablet, 35 °C", 35);
    conferir((await tela(p)).ar.b === "1,146 kg/m³", "tablet: densidade a 35 °C à vista");
    await captura(p, "tablet-35-graus", '[data-c="temperatura"]');
    await escrever(p, tap, "temperatura", "80");
    await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.includes("−60 a 60"));
    conferir(true, "tablet: temperatura fora da faixa com mensagem");
    await escrever(p, tap, "temperatura", "20");
    await pronta(p);

    // toque num gráfico
    await p.locator("[data-g=mv-cl-alfa] .pl-svg").scrollIntoViewIfNeeded();
    await tap(p.locator("[data-g=mv-cl-alfa] .pl-svg"));
    conferir((await p.locator("[data-g=mv-cl-alfa] .pl-balao").innerText()).includes("α "), "tablet: toque lê o gráfico");
    await captura(p, "tablet-balao");

    // CL desejado
    await tap(p.locator('[data-modo="cl"]'));
    await escrever(p, tap, "cl", "0,6");
    await pronta(p);
    conferir((await tela(p)).cl.b === "0,600", `tablet: CL desejado 0,600 (ângulo ${(await tela(p)).alfa.b})`);

    // calculadora no campo
    conferir((await p.locator(".dialogo-vortices .calc-botao, .dialogo-vortices [class*=calc] button").count()) > 0, "tablet: botão de calculadora nos campos");
    conferir((await alvosPequenos(p)).length === 0, `tablet: alvos de 44 px ${JSON.stringify(await alvosPequenos(p))}`);
    conferir(await semRolagemLateral(p), "tablet: sem rolagem lateral");

    // erro do usuário
    await escrever(p, tap, "velocidade", "abc");
    await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.includes("velocidade"));
    conferir(true, "tablet: velocidade inválida com mensagem");
    await escrever(p, tap, "velocidade", "15");
    await pronta(p);
    conferir((await p.locator(".mv-erro").textContent()) === "", "tablet: corrigido, a mensagem some");

    // fechar
    await tap(p.locator('.dialogo-vortices [data-b="fechar"]'));
    conferir((await p.locator(".vortices-fundo").count()) === 0, "tablet: fechou");

    // várias superfícies, cancelar e cauda em V
    const outras = [
      { id: "e1", nome: "Estabilizador", aeronave: "av", papel: "estabilizador", pose: { x: 600, y: 40, z: 0, giro: 0 } },
      { id: "c1", nome: "Canard", aeronave: "av", papel: "estabilizador", pose: { x: -600, y: -40, z: 0, giro: 0 } },
    ];
    await janela(p, [{ ...ASA, aeronave: "av" }, ...outras], { selecionada: "a1" });
    await pronta(p);
    conferir((await p.locator(".mv-extras input:checked").count()) === 2, "tablet: as partes da mesma aeronave entram marcadas");
    conferir((await p.locator('[data-v="superficies"] tr').count()) === 4, "tablet: tabela por superfície");
    await captura(p, "tablet-varias");
    await p.locator("#mv-malha").selectOption("fina");
    await p.waitForSelector(".mv-andamento:not([hidden])");
    const t0 = Date.now();
    await p.waitForTimeout(350);
    await captura(p, "tablet-calculando");
    await tap(p.locator('[data-b="cancelar"]'));
    conferir((await p.locator(".mv-erro").textContent()) === "Conta cancelada." && (await p.locator(".mv-andamento").isHidden()), `tablet: cancelou (${Date.now() - t0} ms depois)`);
    await p.waitForTimeout(1500);
    conferir((await p.locator("[data-andamento]").isHidden()) && (await p.locator(".mv-erro").textContent()) === "Conta cancelada.", "tablet: nada do pedido cancelado chega depois");
    // trocar a entrada durante a conta cancela a anterior: vale só o último ângulo
    await tap(p.locator('[data-b="calcular"]'));
    await p.waitForTimeout(100);
    await escrever(p, tap, "cl", "0,45");
    await pronta(p);
    conferir((await tela(p)).cl.b === "0,450", "tablet: trocar a entrada durante a conta mostra só a nova");
    console.log(`  tempo (3 superfícies, malha fina, modo CL): ${await p.locator("[data-tempo]").textContent()}`);
    await p.locator("#mv-malha").selectOption("normal");
    await pronta(p);
    await tap(p.locator('.dialogo-vortices [data-b="fechar"]'));

    await janela(p, [{ id: "z", nome: "Asa sem corda", estacoes: [] }]);
    await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.length > 0);
    conferir(true, `tablet: asa inválida: "${await p.locator(".mv-erro").textContent()}"`);
    conferir((await p.locator(".mv-cartao").count()) === 0, "tablet: sem números de uma conta que não existe");
    await captura(p, "tablet-asa-invalida");
    await tap(p.locator('.dialogo-vortices [data-b="fechar"]'));

    const emV = { id: "v", nome: "Cauda em V", aeronave: "av", papel: "v", inteira: false, espelhar: true, pose: { x: 600, y: 40, z: 0, giro: 35 } };
    await janela(p, [{ ...ASA, aeronave: "av" }, emV], { selecionada: "a1" });
    await pronta(p);
    const comV = await p.locator('[data-v="superficies"]').textContent();
    conferir((await p.locator(".mv-erro").textContent()) === "" && comV.includes("Cauda em V"), "tablet: cauda em V entra na conta, com a linha dela na tabela");
    const xNeutro = async () => Number((await tela(p)).pn.b.replace(/[^\d,−-]/g, "").replace("−", "-").replace(",", "."));
    const pnV = await xNeutro();
    await captura(p, "tablet-cauda-v");
    await tap(p.locator('.dialogo-vortices [data-b="fechar"]'));
    await janela(p, [ASA]);
    await pronta(p);
    conferir(pnV > (await xNeutro()) + 10, `tablet: a cauda em V recua o ponto neutro (${await xNeutro()} → ${pnV} mm)`);
    await tap(p.locator('.dialogo-vortices [data-b="fechar"]'));

    await janela(p, [{ ...emV, nome: "V torto", inteira: true, espelhar: false }]);
    await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.includes("35°"));
    conferir(true, "tablet: asa inteira girada recusada com o motivo");
    await tap(p.locator('.dialogo-vortices [data-b="fechar"]'));

    await janela(p, []);
    await p.waitForFunction(() => document.querySelector(".mv-erro").textContent.includes("não tem asa"));
    conferir(true, "tablet: peça sem asa");
    await ctx.close();
  }

  // ---------- celular e computador ----------
  for (const [perfil, viewport, toque] of [["celular", { width: 390, height: 844 }, true], ["computador", { width: 1440, height: 900 }, false]]) {
    const { ctx, p } = await abrir(b, perfil, viewport, toque);
    const tocar = (l) => (toque ? l.tap() : l.click());
    await janela(p, [ASA]);
    await pronta(p);
    await conferirNumeros(p, 3, 15, perfil);
    await captura(p, `${perfil}-aberta`);
    await captura(p, `${perfil}-graficos`, "[data-g=mv-carga]");
    conferir(await semRolagemLateral(p), `${perfil}: sem rolagem lateral`);
    if (toque) conferir((await alvosPequenos(p)).length === 0, `${perfil}: alvos de 44 px ${JSON.stringify(await alvosPequenos(p))}`);
    await escrever(p, tocar, "temperatura", "35");
    await pronta(p);
    await conferirNumeros(p, 3, 15, `${perfil}, 35 °C`, 35);
    await captura(p, `${perfil}-35-graus`, '[data-c="temperatura"]');
    await escrever(p, tocar, "temperatura", "20");
    await escrever(p, tocar, "alfa", "8");
    await pronta(p);
    await conferirNumeros(p, 8, 15, `${perfil}, 8°`);
    if (!toque) {
      await p.keyboard.press("Escape");
      conferir((await p.locator(".vortices-fundo").count()) === 0, "computador: Esc fecha");
    }
    await ctx.close();
  }

  await b.close();
  console.log(`\nCapturas em ${CAPTURAS}`);
  console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo.");
  process.exit(falhas ? 1 : 0);
})();
