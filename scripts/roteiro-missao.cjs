// Roteiro de interface da escolha do perfil pela missão (F6c-3): tablet 1280×800 (toque), celular e computador.
// Uso: pnpm pesos; pnpm dev --port 5199  e depois  node scripts/roteiro-missao.cjs
// Capturas em docs/global/capturas/missao/ (PASTA=outra para trocar).
const { chromium } = require("playwright");
const { crc32 } = require("node:zlib");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");
const BASE = (process.env.URL_BASE ?? "http://localhost:5199/") + "cad/";
const CAPTURAS = process.env.PASTA ?? path.join(__dirname, "..", "docs", "global", "capturas", "missao");
fs.mkdirSync(CAPTURAS, { recursive: true });
const falhas = [];
const conferir = (ok, texto, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${texto}${extra ? ` (${extra})` : ""}`);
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
const catalogo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "missao-")), "catalogo.zip");
fs.writeFileSync(catalogo, zip(Array.from({ length: 1500 }, (_, i) =>
  [`s${i}.dat`, dat(`Teste ${String(i).padStart(4, "0")}`, 0.07 + (i % 150) / 1000, ((Math.floor(i / 150) % 10) / 2 + (i % 7) / 10) / 100)])));

const TREINADOR = { massa: 1.5, vCruzeiro: 14, vEstol: 8, alongamento: 5.5, temperatura: 25, altitude: 800, incidencia: 2 };

async function abrir(b, perfil, viewport, toque, semPesos = false) {
  const ctx = await b.newContext({ viewport, hasTouch: toque, isMobile: toque, deviceScaleFactor: 1, serviceWorkers: "block" });
  await ctx.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, perfil);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => conferir(false, `erro na página: ${e.message}`));
  if (semPesos) await ctx.route("**/polares/*.bin", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" }));
  await p.goto(BASE + "#novo");
  await p.waitForTimeout(2500);
  const tocar = (l) => (toque ? l.tap() : l.click());
  return { ctx, p, tocar };
}

async function abrirMissao(p, tocar) {
  await tocar(p.getByRole("tab", { name: "Toolbox" }));
  await tocar(p.locator("#faixa-comandos button", { hasText: "Perfis aerodinâmicos" }));
  await p.waitForSelector(".dialogo-perfis .pf-linha", { timeout: 15000 });
  await tocar(p.locator('[data-b="missao"]'));
  await p.locator(".pm").waitFor();
}

const campo = (p, id) => p.locator(`#pm-${id}`);
async function preencher(p, valores) {
  for (const [id, v] of Object.entries(valores)) {
    if (["incidencia", "oswald", "espessuraMin", "bordoFugaMin"].includes(id)) await p.locator('details[data-d="avancado"]').evaluate((d) => (d.open = true));
    await campo(p, id).fill(String(v).replace(".", ","));
    await campo(p, id).press("Tab");
  }
}
const itens = (p) => p.locator(".pm-item");
const terminou = (p, t = 240000) => p.waitForFunction(() => document.querySelector("[data-pm-progresso]").hidden && document.querySelector(".pm-contadores"), null, { timeout: t });
const nomes = (p) => p.locator(".pm-item .pm-nome").allInnerTexts();
const foto = (p, nome) => p.screenshot({ path: path.join(CAPTURAS, `${nome}.png`) });
/** alvos tocáveis da janela menores que 44 px e rolagem lateral */
const alvos = (p) => p.evaluate(() => {
  const raiz = document.querySelector(".dialogo-perfis");
  const pequenos = [...raiz.querySelectorAll("button, input, select, summary")].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width && r.height && (r.height < 43.5 || r.width < 43.5) && e.type !== "checkbox";
  }).map((e) => `${e.tagName}.${e.className} ${e.textContent.trim().slice(0, 20)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
  const largos = [...raiz.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === "auto").map((e) => e.className);
  return { pequenos, largos };
});
const asa = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__cad.doc().features.find((f) => f.tipo === "asa") ?? null)));
async function pronto(p) {
  await p.waitForTimeout(500);
  await p.waitForFunction(() => !/Reconstruindo/i.test(document.body.innerText), null, { timeout: 60000 });
  await p.waitForTimeout(300);
}

async function tablet(b) {
  console.log("— tablet 1280×800, toque");
  const { ctx, p, tocar } = await abrir(b, "tablet", { width: 1280, height: 800 }, true);
  await abrirMissao(p, tocar);
  conferir((await p.locator("#pf-titulo").innerText()).includes("Pré-dimensionamento"), "título com Pré-dimensionamento");
  const calcular = p.locator('.pm-entradas [data-m="calcular"]');
  conferir(await calcular.isDisabled(), "Calcular desligado com a missão vazia");
  conferir(!(await p.locator(".pm-erro:visible").count()), "nenhum erro em campo ainda não tocado");

  // massa pela calculadora do app, sem teclado físico
  await tocar(p.locator('[data-campo="massa"] .calc-campo'));
  await p.locator(".tc").waitFor();
  for (const t of ["1", ",", "5"]) await tocar(p.locator(".tc button", { hasText: new RegExp(t === "," ? "^,$" : `^${t}$`) }).first());
  await foto(p, "tablet-calculadora");
  await tocar(p.locator(".tc button", { hasText: /^(✓|OK)$/ }).first());
  await p.waitForTimeout(800);
  conferir(/^1[,.]5$/.test(await campo(p, "massa").inputValue()), "massa digitada pela calculadora", await campo(p, "massa").inputValue());

  await preencher(p, { vCruzeiro: 14, vEstol: 15 });
  conferir((await p.locator('[data-campo="vEstol"] .pm-erro').innerText()).includes("menor que a de cruzeiro"), "Vs ≥ Vc: mensagem no campo");
  await preencher(p, TREINADOR);
  await tocar(p.locator('details[data-d="area"] summary'));
  await tocar(p.locator('[data-m="area-estol"]'));
  conferir((await campo(p, "area").inputValue()) === "42,73" && (await p.locator(".pm-calculada").isVisible()), "área pelo estol = 42,73 dm², marcada calculada", await campo(p, "area").inputValue());
  await preencher(p, { area: 42 });
  conferir(!(await p.locator(".pm-calculada").isVisible()), "digitar por cima volta a manual");
  const d = await p.locator("[data-derivados]").innerText();
  conferir(/1,52 m/.test(d) && /276 mm/.test(d) && /35,7 g/.test(d), "b, c e carga ao vivo", d.replace(/\s+/g, " "));
  await p.selectOption("#pm-conjunto", "treinador");
  await tocar(p.locator('details[data-d="area"] summary'));
  await foto(p, "tablet-missao");

  // catálogo NACA de fábrica
  await tocar(calcular);
  await terminou(p);
  conferir((await itens(p).count()) === 10, "10 linhas", (await p.locator(".pm-contadores").innerText()));
  await foto(p, "tablet-resultados");
  const a1 = await alvos(p);
  conferir(!a1.pequenos.length && !a1.largos.length, "alvos ≥ 44 px e sem rolagem lateral", [...a1.pequenos, ...a1.largos].join("; "));
  await tocar(p.locator('[data-m="mais"]'));
  conferir((await itens(p).count()) === 20, "Ver mais 10");

  // catálogo grande: progresso, parcial, cancelar, tela respondendo
  await tocar(p.locator('[data-b="lista-completa"]'));
  await p.setInputFiles(".dialogo-perfis input[data-arquivo]", catalogo);
  await p.waitForSelector("[data-relatorio]:not([hidden])", { timeout: 120000 });
  await tocar(p.locator('[data-b="missao"]'));
  conferir(/^1[,.]5$/.test(await campo(p, "massa").inputValue()), "voltar à missão mantém os campos");
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p.evaluate(() => {
    window.__longas = [];
    new PerformanceObserver((l) => window.__longas.push(...l.getEntries().map((e) => e.duration))).observe({ type: "longtask" });
  });
  await preencher(p, { massa: 1.4 });
  conferir(await p.locator('[data-marca="desatualizado"]').isVisible(), "mudar a massa marca desatualizado");
  await foto(p, "tablet-desatualizado");
  await tocar(calcular);
  await p.locator("[data-pm-progresso]").waitFor();
  await p.waitForFunction(() => /Perfil [1-9]/.test(document.querySelector("[data-andamento]").textContent) && document.querySelector(".pm-item"), null, { timeout: 240000 });
  await p.waitForTimeout(2500);
  const barra = await p.locator("[data-andamento]").innerText();
  conferir(/Perfil .* de .* faltam cerca de/.test(barra), "barra com N de M e previsão", barra);
  conferir(await p.locator('[data-marca="parcial"]').isVisible(), "lista marcada parcial durante a conta");
  await foto(p, "tablet-progresso");
  await tocar(p.locator('[data-m="cancelar"]'));
  await p.waitForFunction(() => document.querySelector("[data-pm-progresso]").hidden, null, { timeout: 30000 });
  conferir((await p.locator('[data-marca="parcial"]').innerText()).includes("cancelado") && (await itens(p).count()) > 0, "cancelar mantém o parcial marcado", await p.locator(".pm-contadores").innerText());
  await foto(p, "tablet-cancelado");
  const pior = await p.evaluate(() => Math.max(0, ...window.__longas));
  conferir(pior <= 200 * 4, "tarefas longas na tela (CPU 4× mais lenta)", `pior ${Math.round(pior)} ms`);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const t0 = Date.now();
  await tocar(p.locator('.pm-rolagem [data-m="calcular"]'));
  await terminou(p);
  conferir(!(await p.locator('[data-marca="parcial"]').count()), "Continuar o cálculo termina", `${((Date.now() - t0) / 1000).toFixed(0)} s; ${await p.locator(".pm-contadores").innerText()}`);

  // pesos e limites atualizam sozinhos
  const antes = (await nomes(p)).join();
  await p.selectOption("#pm-conjunto", "planador");
  await p.waitForTimeout(2500);
  conferir((await nomes(p)).join() !== antes && !(await p.locator('[data-marca="desatualizado"]').count()), "mudar a prioridade reordena sozinho");
  const c1 = await p.locator(".pm-contadores").innerText();
  await preencher(p, { narizMax: 8 });
  await p.waitForTimeout(3000);
  await terminou(p);
  const c2 = await p.locator(".pm-contadores").innerText();
  conferir(c1 !== c2 && c2.includes("ângulo"), "apertar o ângulo corta sozinho", c2);
  await preencher(p, { narizMax: 12 });
  await p.waitForTimeout(3000);
  await terminou(p);

  // detalhe
  const primeiro = (await nomes(p))[0].replace("★ ", "");
  await tocar(p.locator(".pm-perfil").first());
  await p.waitForSelector('.pf-detalhe [data-b="usar"]');
  await p.waitForTimeout(2500);
  conferir((await p.locator(".pf-detalhe h2").innerText()) === primeiro && (await p.locator('.pf-detalhe [data-b="usar"]').innerText()) === "Usar este perfil", "tocar na linha abre o detalhe", primeiro);
  await tocar(p.locator('.pf-detalhe [data-b="favorito"]'));
  await foto(p, "tablet-detalhe");
  await tocar(p.locator('[data-b="voltar-missao"]'));
  conferir((await nomes(p))[0].startsWith("★"), "Voltar mostra a lista, com o favorito");

  // Usar este perfil pela Toolbox → asa com b, c e incidência da missão
  await tocar(p.locator(".pm-item [data-usar]").first());
  await pronto(p);
  let a = await asa(p);
  conferir(!!a && Math.abs(a.estacoes[0].corda - 276.3) < 0.2 && a.estacoes[1].corda === a.estacoes[0].corda && Math.abs(a.estacoes[1].posicao - 759.9) < 0.3 && a.incidencia === 2,
    "asa com c, b/2 e incidência da missão", a && `c ${a.estacoes[0].corda}, b/2 ${a.estacoes[1].posicao}, i ${a.incidencia}`);
  conferir(!!a && a.perfis.length === 1 && a.perfis[0].nome === primeiro, "com o perfil escolhido", a?.perfis[0]?.nome);
  await foto(p, "tablet-asa");

  // pela estação (asa já concluída e reaberta): só o perfil muda; corda diferente avisa; ↶ desfaz
  await tocar(p.locator("#painel-comando .pc-ok"));
  await pronto(p);
  const naArvore = await p.locator("#arvore li", { hasText: "Asa" }).first().boundingBox();
  for (let i = 0; i < 2; i++) {
    await p.touchscreen.tap(naArvore.x + 60, naArvore.y + 14);
    await p.waitForTimeout(120);
  }
  await pronto(p);
  const botaoPerfil = p.locator("#painel-comando .asa-perfil button").first();
  await botaoPerfil.scrollIntoViewIfNeeded();
  await tocar(botaoPerfil);
  await tocar(p.locator('[data-b="missao"]'));
  await preencher(p, { area: 25, vEstol: 11 });
  await tocar(calcular);
  await terminou(p);
  const segundo = (await nomes(p)).map((n) => n.replace("★ ", "")).find((n) => n !== primeiro);
  await tocar(p.locator(".pm-item", { hasText: segundo }).locator("[data-usar]"));
  conferir(await p.locator(".pf-alerta").isVisible(), "corda da estação difere > 25 %: avisa antes", await p.locator(".pf-alerta p").innerText());
  await foto(p, "tablet-aviso-corda");
  await tocar(p.locator('[data-b="usar-assim"]'));
  await pronto(p);
  const a2 = await asa(p);
  const nomeDa = (x, i) => x.perfis.find((q) => q.id === x.estacoes[i].perfil).nome;
  conferir(nomeDa(a2, 0) === segundo && nomeDa(a2, 1) === primeiro && a2.estacoes[0].corda === a.estacoes[0].corda && a2.estacoes[1].posicao === a.estacoes[1].posicao,
    "da estação: só o perfil dela muda", `${nomeDa(a2, 0)} / ${nomeDa(a2, 1)}`);
  await tocar(p.locator("#painel-comando .pc-ok"));
  await pronto(p);
  await p.keyboard.press("Control+z");
  await pronto(p);
  const a3 = await asa(p);
  conferir(!!a3 && nomeDa(a3, 0) === primeiro, "↶ volta o perfil da estação", a3 ? nomeDa(a3, 0) : "sem asa");

  // no Corpo aerodinâmico o botão não aparece
  await tocar(p.getByRole("tab", { name: "Toolbox" }));
  await tocar(p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]'));
  await tocar(p.locator(".popover button", { hasText: "Corpo aerodinâmico" }));
  await p.locator(".dialogo-perfis").waitFor();
  conferir(!(await p.locator('[data-b="missao"]').count()), "Corpo aerodinâmico sem o botão Pela missão");
  await ctx.close();
}

async function nenhumPassa(b) {
  console.log("— computador 1440×900");
  const { ctx, p, tocar } = await abrir(b, "computador", { width: 1440, height: 900 }, false);
  await abrirMissao(p, tocar);
  await preencher(p, { massa: 1.2, vCruzeiro: 10, vEstol: 5.5, area: 40, alongamento: 12, incidencia: 2 });
  await campo(p, "area").press("Enter");
  await terminou(p);
  conferir((await p.locator(".pm-nenhum").count()) === 1 && !(await itens(p).count()), "Enter calcula; nenhum perfil passa", await p.locator(".pm-nenhum").innerText().then((t) => t.replace(/\s+/g, " ")));
  await foto(p, "computador-nenhum");
  await tocar(p.locator(".pm-sugestao button", { hasText: /velocidade de estol/i }));
  await terminou(p);
  conferir((await itens(p).count()) > 0, "aplicar a sugestão aprova ao menos um", `Vs ${await campo(p, "vEstol").inputValue()}`);
  await p.selectOption("#pm-unvel", "kmh");
  conferir((await campo(p, "vCruzeiro").inputValue()) === "36" && !(await p.locator('[data-marca="desatualizado"]').count()), "km/h converte sem desatualizar");
  await foto(p, "computador-resultados");
  await p.keyboard.press("Escape");
  conferir(!(await p.locator(".dialogo-perfis").count()), "Esc fecha");
  await ctx.close();
}

async function celular(b) {
  console.log("— celular 390×844");
  const { ctx, p, tocar } = await abrir(b, "celular", { width: 390, height: 844 }, true);
  await abrirMissao(p, tocar);
  await preencher(p, TREINADOR);
  await preencher(p, { area: 42 });
  conferir(!(await p.locator(".pm-resultados").isVisible()), "uma tela por vez: Missão");
  await foto(p, "celular-missao");
  await tocar(p.locator('.pm-entradas [data-m="calcular"]'));
  await terminou(p);
  conferir((await itens(p).count()) > 0 && !(await p.locator(".pm-entradas").isVisible()), "Calcular leva aos Resultados");
  const a = await alvos(p);
  conferir(!a.pequenos.length && !a.largos.length, "alvos ≥ 44 px e sem rolagem lateral", [...a.pequenos, ...a.largos].join("; "));
  await foto(p, "celular-resultados");
  await tocar(p.locator('.pm-abas [data-aba="missao"]'));
  conferir(await p.locator(".pm-entradas").isVisible(), "aba Missão volta aos campos");
  await ctx.close();
}

async function semPesos(b) {
  console.log("— sem os pesos (tablet)");
  const { ctx, p, tocar } = await abrir(b, "tablet", { width: 1280, height: 800 }, true, true);
  await abrirMissao(p, tocar);
  await preencher(p, TREINADOR);
  await preencher(p, { area: 42 });
  await tocar(p.locator('.pm-entradas [data-m="calcular"]'));
  await p.waitForSelector('.pm-marca [data-m="calcular"]', { timeout: 30000 });
  conferir(!(await itens(p).count()), "sem pesos: mensagem, cortes geométricos e nenhum top 10", (await p.locator(".pm-rolagem").innerText()).replace(/\s+/g, " "));
  await foto(p, "tablet-sem-pesos");
  await ctx.unroute("**/polares/*.bin");
  await tocar(p.locator('.pm-marca [data-m="calcular"]'));
  await terminou(p);
  conferir((await itens(p).count()) > 0, "Tentar de novo calcula", `${await itens(p).count()} linhas`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const parte of [tablet, nenhumPassa, celular, semPesos]) {
    if (process.env.SO && process.env.SO !== parte.name) continue;
    try {
      await parte(b);
    } catch (e) {
      conferir(false, `${parte.name}: ${e.message.split("\n").slice(0, 6).join(" | ")}`);
    }
  }
  await b.close();
  console.log(falhas.length ? `\n${falhas.length} falha(s): ${falhas.join(" | ")}` : "\nTudo certo.");
  process.exit(falhas.length ? 1 : 0);
})();
