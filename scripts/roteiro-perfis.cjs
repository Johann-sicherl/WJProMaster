// Roteiro de interface (F2 dos aerofólios): Perfis aerodinâmicos no tablet 1280×800 (toque, sem teclado), no
// computador, no celular e na Montagem. Importa um .zip com 1.700 perfis sintéticos (CPU 4× mais lenta no
// tablet) e mede a filtragem. Uso: pnpm dev --port 5199 e depois  node scripts/roteiro-perfis.cjs
const { chromium } = require("playwright");
const { crc32 } = require("node:zlib");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const CAPTURAS = path.join(__dirname, "..", "docs", "global", "capturas", "perfis");
const falhas = [];
const conferir = (ok, texto) => {
  console.log(`${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) falhas.push(texto);
};

/** .dat no formato Selig de um NACA de 4 dígitos com espessura e arqueamento quaisquer. */
function dat(nome, t, m) {
  const xs = Array.from({ length: 36 }, (_, i) => (1 - Math.cos((Math.PI * i) / 35)) / 2);
  const meia = (x) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
  const media = (x) => (x < 0.4 ? (m / 0.16) * (0.8 * x - x * x) : (m / 0.36) * (0.2 + 0.8 * x - x * x));
  const l = [nome];
  for (const x of [...xs].reverse()) l.push(`${x.toFixed(6)} ${(media(x) + meia(x)).toFixed(6)}`);
  for (const x of xs.slice(1)) l.push(`${x.toFixed(6)} ${(media(x) - meia(x)).toFixed(6)}`);
  return l.join("\n");
}

/** .zip sem compressão. */
function zip(arquivos) {
  const locais = [], central = [];
  let pos = 0;
  for (const [nome, texto] of arquivos) {
    const n = Buffer.from(nome), d = Buffer.from(texto), c = crc32(d);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt32LE(c, 14); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
    const h = Buffer.alloc(46);
    h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(20, 6); h.writeUInt32LE(c, 16); h.writeUInt32LE(d.length, 20); h.writeUInt32LE(d.length, 24); h.writeUInt16LE(n.length, 28); h.writeUInt32LE(pos, 42);
    locais.push(l, n, d);
    central.push(h, n);
    pos += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(central), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, dir, fim]);
}

const catalogo = zip([
  ...Array.from({ length: 1700 }, (_, i) => [`s${i}.dat`, dat(`Teste ${String(i).padStart(4, "0")}`, 0.06 + (i % 170) / 1000, ((Math.floor(i / 170) % 10) + (i % 7) / 10) / 100)]),
  ["vazio.dat", ""],
]);

const arquivoZip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "perfis-")), "catalogo.zip");
fs.writeFileSync(arquivoZip, catalogo);

async function abrir(b, pagina, perfil, viewport, toque) {
  const ctx = await b.newContext({ viewport, hasTouch: toque, isMobile: toque, acceptDownloads: true, deviceScaleFactor: 1 });
  await ctx.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, perfil);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => conferir(false, `erro na página: ${e.message}`));
  await p.goto(BASE + pagina + "#novo");
  await p.waitForTimeout(2500);
  return { ctx, p };
}

async function abrirPerfis(p, tocar) {
  await tocar(p.getByRole("tab", { name: "Toolbox" }));
  await tocar(p.locator("#faixa-comandos button", { hasText: "Perfis aerodinâmicos" }));
  await p.waitForSelector(".dialogo-perfis .pf-linha", { timeout: 15000 });
}
const contagem = (p) => p.locator(".pf-contagem").innerText();
const visivel = async (p) => Number((await contagem(p)).split(" ")[0].replace(/\./g, ""));
const msFiltro = (p) => p.locator(".perfis-fundo").getAttribute("data-ms-filtro").then(Number);
const linha = (p, nome) => p.locator(".pf-linha", { has: p.locator(".pf-nome", { hasText: new RegExp(`^(★ )?${nome}$`) }) });
const captura = (p, nome) => p.screenshot({ path: path.join(CAPTURAS, `${nome}.png`) });

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

  // ---------- tablet: tudo por toque ----------
  {
    const { ctx, p } = await abrir(b, "cad/", "tablet", { width: 1280, height: 800 }, true);
    const tap = (l) => l.tap();
    await abrirPerfis(p, tap);
    const n0 = await visivel(p);
    conferir(n0 > 30, `tablet: catálogo de fábrica (${n0} perfis)`);
    const alvos = await p.evaluate(() => [...document.querySelectorAll(".dialogo-perfis button, .dialogo-perfis select, .dialogo-perfis input:not([type=file]):not([type=checkbox]), .dialogo-perfis .pf-chave")]
      .filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.outerHTML.slice(0, 80)));
    conferir(!alvos.length, `tablet: alvos ≥ 44 px ${alvos.join(" | ")}`);
    conferir((await p.locator("[data-re]").innerText()).includes("Re "), "tablet: Re e Mach mostrados");
    conferir(await p.locator("#pf-corda ~ button.calc-campo, .calc-envolve:has(#pf-corda) .calc-campo").count() > 0, "tablet: campo numérico tem a calculadora");

    await tap(p.locator('[data-atalho="planador"]'));
    conferir((await p.locator("[data-aviso]").innerText()).includes("polares"), "tablet: atalho que depende de polar avisa na janela");
    await tap(p.locator('[data-atalho="acrobatico"]'));
    const n1 = await visivel(p);
    conferir(n1 < n0 && n1 > 0 && (await p.locator("#pf-sim").isChecked()) && (await p.locator("#pf-espmin").inputValue()) === "10", `tablet: atalho Acrobático preenche os filtros (${n1})`);

    await tap(linha(p, "NACA 0012"));
    await p.waitForSelector(".pf-detalhe .perfil-svg");
    await tap(p.locator('[data-b="comparar"]'));
    await tap(linha(p, "NACA 0015"));
    await p.waitForSelector('.pf-detalhe h2:has-text("NACA 0015")');
    await tap(p.locator('[data-b="comparar"]'));
    conferir(await p.locator(".pf-comparar polygon").count() === 2, "tablet: dois perfis sobrepostos na comparação");
    await tap(p.locator('[data-b="favorito"]'));
    conferir((await linha(p, "NACA 0015").innerText()).includes("★"), "tablet: favorito marcado na lista");
    const [baixado] = await Promise.all([p.waitForEvent("download"), tap(p.locator('[data-b="dat"]'))]);
    const texto = fs.readFileSync(await baixado.path(), "utf8");
    conferir(baixado.suggestedFilename() === "NACA 0015.dat" && texto.startsWith("NACA 0015\n1.000000 "), "tablet: Exportar .dat");
    await captura(p, "tablet-comparar");

    // importar 1.700 perfis com a CPU 4× mais lenta
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await p.evaluate(() => {
      window.__longas = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__longas = Math.max(window.__longas, e.duration)))).observe({ entryTypes: ["longtask"] });
    });
    await tap(p.locator('[data-b="limpar"]'));
    const t0 = Date.now();
    // pelo caminho: com o conteúdo, o próprio Playwright montaria o arquivo na tela e sujaria a medida
    await p.locator("[data-arquivo]").setInputFiles(arquivoZip);
    await p.waitForSelector(".pf-relatorio:not([hidden]) p", { timeout: 180000 });
    const tImport = (Date.now() - t0) / 1000;
    const resumo = await p.locator(".pf-relatorio p").innerText();
    conferir(/1\.700 perfis importados; 1 ficou de fora/.test(resumo), `tablet: relatório da importação (${tImport.toFixed(1)} s, CPU 4×): ${resumo}`);
    console.log(`  maior tarefa na tela durante a importação: ${Math.round(await p.evaluate(() => window.__longas))} ms`);
    await captura(p, "tablet-importacao");
    await tap(p.locator('[data-b="fechar-relatorio"]'));
    const nTotal = await visivel(p);
    conferir(nTotal === n0 + 1700, `tablet: ${nTotal} perfis depois de importar`);

    const tempos = [];
    for (const a of ["treinador", "acrobatico", "empenagem", "carenagem"]) {
      await tap(p.locator(`[data-atalho="${a}"]`));
      tempos.push(await msFiltro(p));
    }
    await tap(p.locator('[data-b="limpar"]'));
    tempos.push(await msFiltro(p));
    await p.locator("#pf-ordem").selectOption("espessura");
    tempos.push(await msFiltro(p));
    console.log(`  filtragem de ${nTotal} perfis no navegador (CPU 4×): ${tempos.map((t) => t.toFixed(1)).join(" / ")} ms`);
    conferir(Math.max(...tempos) < 150, "tablet: filtrar 1.700 perfis não trava");
    conferir(await p.locator(".pf-linha").count() < 40, `tablet: lista virtualizada (${await p.locator(".pf-linha").count()} linhas no documento)`);
    await p.locator(".pf-rolagem").evaluate((e) => (e.scrollTop = e.scrollHeight));
    await p.waitForTimeout(400);
    conferir((await p.locator(".pf-linha").last().innerText()).length > 0, "tablet: rolar até o fim desenha as últimas linhas");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

    // filtrar → comparar → Usar, sem teclado
    await tap(p.locator('[data-atalho="empenagem"]'));
    await tap(p.locator(".pf-linha").first());
    await p.waitForSelector(".pf-detalhe .perfil-svg");
    const nome = await p.locator(".pf-detalhe h2").innerText();
    await captura(p, "tablet-detalhe");
    await tap(p.locator('[data-b="usar"]'));
    await p.waitForSelector(".dialogo-perfis", { state: "detached" });
    await p.waitForTimeout(1500);
    const criada = await p.evaluate(() => window.__cad.doc().features.find((f) => f.tipo === "asa")?.perfis.map((x) => x.nome).join());
    conferir(criada === nome, `tablet: Usar cria a Asa com ${nome}`);

    // recarregar: importados, favoritos e recentes continuam
    await p.goto(BASE + "cad/?2#novo");
    await p.waitForTimeout(2500);
    await abrirPerfis(p, tap);
    await p.waitForFunction(() => /1\.7\d\d/.test(document.querySelector(".pf-contagem").textContent));
    conferir(await visivel(p) === nTotal, "tablet: catálogo importado guardado no aparelho");
    await tap(p.locator(".pf-chave", { hasText: "Só favoritos" }));
    conferir(await visivel(p) === 1, "tablet: favorito guardado");
    await tap(p.locator(".pf-chave", { hasText: "Só favoritos" }));
    await tap(p.locator(".pf-chave", { hasText: "Usados recentemente" }));
    conferir(await visivel(p) === 1, "tablet: usado recentemente guardado");
    await tap(p.locator(".pf-chave", { hasText: "Usados recentemente" }));
    // duplo toque usa direto
    await tap(p.locator(".pf-linha").first());
    await tap(p.locator(".pf-linha").first());
    await p.waitForSelector(".dialogo-perfis", { state: "detached" });
    conferir(true, "tablet: duplo toque usa o perfil");
    await ctx.close();
  }

  // ---------- computador: mouse e teclado ----------
  {
    const { ctx, p } = await abrir(b, "cad/", "computador", { width: 1440, height: 900 }, false);
    await abrirPerfis(p, (l) => l.click());
    await p.locator("#pf-nome").fill("6412");
    conferir(await visivel(p) === 1 && (await p.locator(".pf-nome").innerText()) === "NACA 6412", "computador: nome digitado");
    await p.locator("#pf-nome").fill("2312");
    conferir((await p.locator(".pf-nome").allInnerTexts()).includes("NACA 2312"), "computador: NACA fora de fábrica é gerado ao digitar");
    await p.locator("#pf-nome").fill("");
    await p.locator("#pf-unvel").selectOption("kmh");
    conferir((await p.locator("#pf-vel").inputValue()) === "54", "computador: 15 m/s = 54 km/h");
    await p.locator(".pf-linha").first().click();
    await p.locator(".pf-rolagem").focus();
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("ArrowDown");
    await p.waitForTimeout(100);
    const terceiro = await p.locator(".pf-nome").nth(2).innerText();
    conferir((await p.locator(".pf-detalhe h2").innerText()) === terceiro, "computador: setas movem a seleção");
    await captura(p, "computador");
    await p.keyboard.press("Escape");
    conferir(await p.locator(".dialogo-perfis").count() === 0, "computador: Esc fecha");
    await ctx.close();
  }

  // ---------- celular: uma coluna por vez ----------
  {
    const { ctx, p } = await abrir(b, "cad/", "celular", { width: 390, height: 844 }, true);
    await abrirPerfis(p, (l) => l.tap());
    await p.locator(".pf-linha").first().tap();
    await p.waitForSelector(".pf-detalhe .perfil-svg");
    const larg = await p.evaluate(() => document.querySelector(".dialogo-perfis").scrollWidth - document.querySelector(".dialogo-perfis").clientWidth);
    conferir(larg <= 1, "celular: sem rolagem lateral");
    await captura(p, "celular-detalhe");
    await p.locator('.pf-telas [data-tela="filtros"]').tap();
    conferir(await p.locator("#pf-corda").isVisible() && !(await p.locator(".pf-rolagem").isVisible()), "celular: troca para Filtros");
    await ctx.close();
  }

  // ---------- Montagem ----------
  {
    const { ctx, p } = await abrir(b, "cad/montagem/", "tablet", { width: 1280, height: 800 }, true);
    await abrirPerfis(p, (l) => l.tap());
    conferir(await visivel(p) > 30, "Montagem: a mesma janela abre pela Toolbox");
    await ctx.close();
  }

  await b.close();
  if (falhas.length) {
    console.error(`${falhas.length} falha(s)`);
    process.exit(1);
  }
  console.log("Roteiro dos perfis: tudo certo.");
})();
