// Roteiro do STL por peça da Estrutura (E8, docs/funcional/estrutura-aeronave.md §10.10), com o Worker de verdade, no tablet
// (1280×800, dedo), no celular (390×844) e no computador: gerar, salvar uma peça e todas no cofre, reler cada STL (fechado),
// abrir no WJSlicer3D e conferir a parede usada, aviso com a estrutura desatualizada e alvos ≥ 44 px.
//   pnpm dev --port 5199 e depois: SO=tablet node scripts/roteiro-estrutura-stl.cjs [pasta-das-capturas]
// SO= tablet | celular | computador (vazio: os três, um depois do outro).
const { chromium } = require("playwright");
const BASE = process.env.URL_BASE ?? "http://localhost:5199";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };
const TELAS = { tablet: { width: 1280, height: 800 }, celular: { width: 390, height: 844 }, computador: { width: 1366, height: 768 } };

async function pronto(p) {
  await p.waitForTimeout(350);
  await p.waitForFunction(() => { const c = window.__cad; return !c.kernel().ocupado && !c.gerando(); }, null, { timeout: 180000, polling: 100 });
  await p.waitForTimeout(200);
}

/** STL binário: triângulos, arestas que não têm exatamente um par no sentido contrário e volume. */
function conferirStl(b) {
  const n = b.readUInt32LE(80);
  if (b.length !== 84 + 50 * n || !n) return { n: 0, abertas: -1, volume: 0 };
  const arestas = new Map();
  let volume = 0;
  for (let i = 0; i < n; i++) {
    const v = [0, 1, 2].map((k) => [0, 1, 2].map((e) => b.readFloatLE(96 + 50 * i + 12 * k + 4 * e)));
    const id = v.map((q) => q.map((x) => Math.round(x * 1000)).join(","));
    for (let k = 0; k < 3; k++) {
      const a = id[k], c = id[(k + 1) % 3];
      if (a === c) continue;
      const chave = a < c ? `${a}|${c}` : `${c}|${a}`;
      arestas.set(chave, (arestas.get(chave) ?? 0) + (a < c ? 1 : -1));
    }
    const [p, q, r] = v;
    volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }
  return { n, abertas: [...arestas.values()].filter((s) => s !== 0).length, volume };
}

/** Arquivos STL do cofre, com o conteúdo (base64) para reler aqui. */
const stlsDoCofre = (p) => p.evaluate(async () => {
  const m = await import("/src/comum/cofre.ts");
  const db = await m.abrirCofre();
  const saida = [];
  for (const a of (await db.todos("arquivos")).filter((x) => !x.lixeira && /\.stl$/i.test(x.nome))) {
    const { bytes } = await m.lerBytesDoCofre(a.id);
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    saida.push({ nome: a.nome, versoes: a.versoes.length, base64: btoa(s) });
  }
  return saida;
});

async function perfil(b, d) {
  const toque = d !== "computador";
  const ctx = await b.newContext({ viewport: TELAS[d], hasTouch: toque, isMobile: toque, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript((disp) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: disp, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, d);
  const vigiar = (pg, quem) => {
    pg.on("pageerror", (e) => ok(`[${d}] erro na página ${quem}: ${e.message}`, false));
    pg.on("console", (m) => m.type() === "error" && ok(`[${d}] erro no console ${quem}: ${m.text().slice(0, 200)}`, false));
  };
  const p = await ctx.newPage();
  vigiar(p, "do CAD");
  p.setDefaultTimeout(20000);
  await p.goto(`${BASE}/cad/#novo`);
  await p.waitForFunction(() => window.__cad?.kernel().ms !== null, null, { timeout: 90000 });
  await pronto(p);
  const painel = p.locator("#painel-comando");
  const tocar = async (l, esperar = true) => { await l.scrollIntoViewIfNeeded(); await (toque ? l.tap() : l.click()); if (esperar) await pronto(p); };
  const foto = async (nome, pg = p) => { if (PASTA) await pg.screenshot({ path: `${PASTA}/${d}-${nome}.png` }); };
  const aviso = () => p.locator("#aviso").innerText();
  const toolbox = async (item) => {
    await tocar(p.getByRole("tab", { name: "Toolbox" }).first());
    if (!item) return tocar(p.locator("button", { hasText: /^Aeronave$/ }).first());
    await tocar(p.getByRole("button", { name: "Aeronave: outras opções" }));
    await tocar(p.locator(".popover button", { hasText: item }).first());
  };
  const est = () => p.evaluate(() => { const e = window.__cad.doc().features.find((f) => f.tipo === "estrutura"); return { e, r: window.__cad.estruturas()[e.id] }; });
  /** Botões visíveis do seletor com menos de 44 px. */
  const menores = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent)
    .map((e) => [e.textContent.trim().slice(0, 30), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)])
    .filter(([, w, h]) => Math.min(w, h) < 44), sel);

  await toolbox();
  await tocar(painel.getByRole("button", { name: "Criar as partes do ponto de partida", exact: true }));
  await tocar(painel.locator(".pc-ok"));
  await toolbox("Estrutura para impressão");
  await tocar(painel.locator(".est-gerar"));
  let { e, r } = await est();
  const pecas = r.partes.flatMap((x) => x.pecas);
  ok(`[${d}] gerada`, r.estado === "pronta" && pecas.length >= 3, `${pecas.length} peças`);
  const parte = painel.locator("details.est-parte").first();
  await tocar(parte.locator("summary"), false);
  await p.waitForTimeout(300);
  await parte.evaluate((x) => x.scrollIntoView({ block: "start" }));
  await foto("1-lista");
  if (toque) {
    const m = await menores("#painel-comando .est-stl-todas, #painel-comando .est-acoes button, #painel-comando summary");
    ok(`[${d}] botões da lista de partes ≥ 44 px`, !m.length, JSON.stringify(m));
  }
  const cortados = await painel.evaluate((x) => [...x.querySelectorAll(".est-acoes button, .est-stl-todas")].filter((q) => q.offsetParent && (q.scrollWidth > q.clientWidth + 1 || q.getBoundingClientRect().right > x.getBoundingClientRect().right + 1)).map((q) => q.textContent));
  ok(`[${d}] nenhum botão da lista cortado`, !cortados.length, cortados.join());

  // ---------- salvar uma peça no cofre ----------
  await tocar(painel.locator(".est-stl").first(), false);
  const salvar = p.getByRole("button", { name: "Salvar no cofre", exact: true });
  await salvar.waitFor();
  await foto("2-salvar-uma");
  if (toque) { const m = await menores(".wje-barra button, [data-a], .wjc-nome input, [data-filtro]"); ok(`[${d}] alvos da janela de salvar ≥ 44 px`, !m.length, JSON.stringify(m)); }
  await tocar(salvar, false);
  await p.waitForFunction(() => /✓|Não|recus/.test(document.querySelector("#aviso")?.textContent ?? ""), null, { timeout: 60000 });
  ok(`[${d}] salvar uma peça avisa onde chegou`, /✓/.test(await aviso()), await aviso());
  let arqs = await stlsDoCofre(p);
  ok(`[${d}] a peça está no cofre`, arqs.length === 1, arqs.map((a) => a.nome).join(" | "));

  // ---------- salvar todas ----------
  await tocar(painel.locator(".est-stl-todas"), false);
  await salvar.waitFor();
  await foto("3-salvar-todas");
  await tocar(salvar, false);
  await p.waitForFunction((n) => new RegExp(`✓ ${n} arquivos`).test(document.querySelector("#aviso")?.textContent ?? ""), pecas.length, { timeout: 120000 }).catch(() => {});
  ok(`[${d}] salvar todas: aviso com a quantidade`, new RegExp(`✓ ${pecas.length} arquivos`).test(await aviso()), await aviso());
  arqs = await stlsDoCofre(p);
  // a peça salva antes tem o mesmo nome no lote: vira a versão 2, sem arquivo repetido
  ok(`[${d}] as ${pecas.length} peças estão no cofre, sem nome repetido`, arqs.length === pecas.length && new Set(arqs.map((a) => a.nome)).size === arqs.length && arqs.filter((a) => a.versoes === 2).length === 1, arqs.map((a) => `${a.nome} v${a.versoes}`).join(" | "));
  const lidos = arqs.map((a) => ({ nome: a.nome, ...conferirStl(Buffer.from(a.base64, "base64")) }));
  ok(`[${d}] cada STL relido do cofre é fechado e tem volume positivo`, lidos.length && lidos.every((x) => x.abertas === 0 && x.volume > 0), lidos.map((x) => `${x.n} tri, ${x.abertas} abertas, ${(x.volume / 1000).toFixed(1)} cm³`).join(" | "));
  const vols = pecas.map((x) => x.volume).sort((a, c) => a - c), dosArqs = lidos.map((x) => x.volume).sort((a, c) => a - c);
  ok(`[${d}] volumes dos arquivos = volumes das peças`, vols.length === dosArqs.length && vols.every((v, i) => Math.abs(v - dosArqs[i]) < 1e-3 * v));

  // ---------- no dispositivo ----------
  await tocar(painel.locator(".est-stl").first(), false);
  const baixa = p.waitForEvent("download", { timeout: 60000 });
  await tocar(p.getByRole("button", { name: "No dispositivo", exact: true }), false);
  const arquivo = await baixa;
  const baixado = conferirStl(require("fs").readFileSync(await arquivo.path()));
  ok(`[${d}] No dispositivo baixa o STL fechado`, /\.stl$/i.test(arquivo.suggestedFilename()) && baixado.abertas === 0, arquivo.suggestedFilename());
  await pronto(p);

  // ---------- WJSlicer3D, com 2 filetes de 0,45 ----------
  await painel.locator("label.campo", { hasText: /^\s*Parede/ }).locator("select").selectOption("2");
  await pronto(p);
  ok(`[${d}] mudar a parede tira as peças da lista`, !(await painel.locator(".est-slicer").count()) || (await est()).r.partes.every((x) => x.estado === "desatualizada"));
  await tocar(painel.locator(".est-gerar"));
  ({ e, r } = await est());
  if (!(await painel.locator("details.est-parte").first().evaluate((x) => x.open))) await tocar(painel.locator("details.est-parte summary").first(), false);
  const nova = ctx.waitForEvent("page", { timeout: 60000 });
  await tocar(painel.locator(".est-slicer").first(), false);
  const s = await nova;
  vigiar(s, "do WJSlicer3D");
  await s.setViewportSize(TELAS[d]);
  await s.waitForFunction(() => window.__slicer?.pecas().length > 0, null, { timeout: 60000 });
  await s.waitForTimeout(800);
  const v = await s.evaluate(() => window.__slicer.valores());
  ok(`[${d}] WJSlicer3D: parede e filete da estrutura, Largura variável, sem suporte`, Number(v.paredes) === 2 && Number(v.lParedeExt) === e.filete && Number(v.lParedeInt) === e.filete && v.geradorParedes === "larguraVariavel" && v.suporte === "nenhum",
    JSON.stringify({ paredes: v.paredes, ext: v.lParedeExt, int: v.lParedeInt, gerador: v.geradorParedes, suporte: v.suporte }));
  const nomes = await s.evaluate(() => window.__slicer.pecas().map((x) => x.nome));
  ok(`[${d}] WJSlicer3D: uma peça, com o nome dela`, nomes.length === 1 && / - /.test(nomes[0]), nomes.join());
  await foto("4-slicer", s);
  if (process.env.FATIAR) {
    const t0 = Date.now();
    await s.evaluate(() => window.__slicer.fatiar());
    await s.waitForFunction(() => window.__slicer.estado() === "valido", null, { timeout: 600000, polling: 1000 }).catch(() => {});
    ok(`[${d}] WJSlicer3D: fatiou a peça`, (await s.evaluate(() => window.__slicer.estado())) === "valido", `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await s.waitForTimeout(800);
    await foto("5-fatiada", s);
  }
  await s.close();

  // ---------- estrutura desatualizada ----------
  await tocar(painel.locator(".pc-ok"));
  const duplo = async (re) => {
    if (d === "celular" && !(await p.locator("body").evaluate((e) => e.classList.contains("lateral-aberta")))) await tocar(p.locator("#btn-lateral"));
    const l = p.locator("#arvore li .item-texto strong", { hasText: re }).first();
    await l.scrollIntoViewIfNeeded();
    if (!toque) { await l.dblclick(); return pronto(p); }
    const q = await l.boundingBox();
    for (let i = 0; i < 2; i++) { await p.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); await p.waitForTimeout(110); }
    await pronto(p);
  };
  await duplo(/^Aeronave1/);
  await tocar(painel.locator(".aer-nome", { hasText: /^Asa$/ }).first());
  const inc = painel.locator("label.campo", { hasText: /^\s*Incidência/ }).locator("input").first();
  await inc.fill("3");
  await inc.dispatchEvent("change");
  await pronto(p);
  await tocar(painel.locator(".pc-ok"));
  await tocar(painel.locator(".pc-ok"));
  await duplo(/^Estrutura1/);
  ({ r } = await est());
  ok(`[${d}] só a asa desatualizada`, r.partes.filter((x) => x.estado === "desatualizada").map((x) => x.nome).join() === "Asa", r.partes.map((x) => `${x.nome}: ${x.estado}`).join());
  await painel.locator(".est-parte[data-estado=desatualizada]").first().evaluate((x) => x.scrollIntoView({ block: "start" }));
  await foto("6-desatualizada");
  ok(`[${d}] a parte desatualizada não oferece peça para salvar`, !(await painel.locator(".est-parte[data-estado=desatualizada] .est-stl").count()));
  await tocar(painel.locator(".est-stl-todas"), false);
  const pergunta = p.getByText("Estrutura fora de dia");
  await pergunta.waitFor({ timeout: 30000 });
  await foto("7-aviso");
  if (toque) { const m = await menores(".wjc-janela footer button, .dialogo footer button"); ok(`[${d}] botões do aviso ≥ 44 px`, !m.length, JSON.stringify(m)); }
  const antes = (await stlsDoCofre(p)).reduce((n, a) => n + a.versoes, 0);
  await tocar(p.getByRole("button", { name: "Cancelar", exact: true }).last(), false);
  await p.waitForTimeout(800);
  ok(`[${d}] Cancelar no aviso não exporta nada`, !(await salvar.count()) && (await stlsDoCofre(p)).reduce((n, a) => n + a.versoes, 0) === antes);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } }); // sem isso, nome com acento baixa como "download"
  for (const d of process.env.SO ? [process.env.SO] : Object.keys(TELAS)) {
    try { await perfil(b, d); } catch (e) { ok(`[${d}] roteiro parou: ${e.message.split("\n").slice(0, 4).join(" ")}`, false); }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
})();
