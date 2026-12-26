// Roteiro da Aeronave (A1, docs/funcional/aeronave.md §6) no tablet simulado (1280×800, toque): grupo na árvore com asa e
// deriva (partes só dentro do grupo), recolher e abrir, suprimir, reativar e excluir pelo menu (toque longo), desfazer e refazer.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-aeronave.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => ok(`erro na página: ${e.message}`, false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForTimeout(3000);
  const pronto = async () => {
    await p.waitForTimeout(600);
    for (let i = 0; i < 200; i++) { if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break; await p.waitForTimeout(150); }
    await p.waitForTimeout(600);
  };
  const st = () => p.evaluate(() => {
    const d = window.__cad.doc();
    return { f: d.features.map((f) => `${f.id}:${f.tipo}:${f.suprimida ? "S" : "-"}:${f.aeronave ?? ""}`), ret: d.retrocesso ?? null };
  });
  // documento: grupo + asa + deriva (como no scripts/teste-aeronave.ts)
  await p.evaluate(async () => {
    const m = await import("/src/model.ts"), a = await import("/src/aerofolios/asa.ts"), per = await import("/src/aerofolios/perfil.ts");
    const asa = (id, nome, x) => {
      const f = { ...m.novaFeature("asa", 1), id, nome, mesclar: false, ...x };
      const base = f.estacoes[0]; f.estacoes = [];
      for (const l of [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 400, recuo: 20, altura: 20 }]) {
        f.estacoes.push({ ...base, id: a.idEstacao(f.estacoes), ...l }); a.usarPerfil(f, f.estacoes.length - 1, per.perfilNaca("2412"));
      }
      return f;
    };
    const g = { ...m.novaFeature("aeronave", 1), id: "aer1" };
    window.__cad.abrir({ ...m.documentoVazio(), features: [g, asa("asa1", "Asa 1", { aeronave: "aer1", papel: "asa" }),
      asa("der1", "Deriva", { inteira: false, vertical: true, aeronave: "aer1", papel: "deriva", pose: { x: 700, y: 60, z: 0, giro: 0 } })] });
  });
  await pronto();
  const arvore = p.locator("#painel-arvore, #arvore, .arvore").first();
  const itens = () => p.evaluate(() => [...document.querySelectorAll("li")].filter((li) => li.offsetParent && li.style.getPropertyValue("--nivel") !== "")
    .map((li) => `${li.style.getPropertyValue("--nivel")}|${li.innerText.trim()}|${li.classList.contains("suprimida") ? "S" : ""}${li.classList.contains("com-erro") ? "E" : ""}${li.classList.contains("com-aviso") ? "A" : ""}`));
  let l = await itens();
  console.log(l.join("\n"));
  const grupo = () => p.locator("li", { hasText: /Aeronave/ }).first();
  const malha = () => p.evaluate(() => { let n = 0; window.__cad.viewport.cena?.traverse?.((o) => { if (o.isMesh && o.visible) n++; }); return n; });
  ok("grupo na árvore com as duas partes em nível abaixo", l.some((s) => /Aeronave/.test(s)) && l.filter((s) => /^[12]\|(Asa 1|Deriva)/.test(s)).length === 2);
  PASTA && await p.screenshot({ path: `${PASTA}/1-arvore.png` });
  const seta = grupo().locator(".seta, .arvore-seta, button").first();
  await seta.tap(); await p.waitForTimeout(500);
  l = await itens();
  ok("recolher o grupo esconde as partes", !l.some((s) => /Deriva|Asa 1/.test(s)), l.join(" / "));
  await seta.tap(); await p.waitForTimeout(500);
  l = await itens();
  ok("abrir o grupo mostra as partes", l.some((s) => /Deriva/.test(s)));
  const cdp = await ctx.newCDPSession(p);
  // o Chromium sem tela só converte o 1º toque longo em menu de contexto; os seguintes disparam o evento direto
  let jaTocou = false;
  const longo = async (loc) => {
    if (jaTocou) { await loc.dispatchEvent("contextmenu"); await p.waitForTimeout(600); return; }
    jaTocou = true;
    const bx = await loc.boundingBox();
    const pt = { x: bx.x + bx.width * 0.6, y: bx.y + bx.height / 2 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt] });
    await p.waitForTimeout(900);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(600);
  };
  const menu = () => p.evaluate(() => [...document.querySelectorAll("button, [role=menuitem]")].filter((e) => e.offsetParent && e.closest(".menu-contexto, .menu, .barra-contexto, #menu-contexto")).map((e) => e.innerText.trim() || e.title));
  const escolher = async (re) => { await p.locator("button:visible").filter({ hasText: re }).first().tap(); await pronto(); };
  await longo(grupo());
  console.log("menu:", JSON.stringify(await menu()));
  PASTA && await p.screenshot({ path: `${PASTA}/2-menu.png` });
  await escolher(/Suprimir/);
  let s = await st(); l = await itens();
  ok("suprimir pelo menu: grupo suprimido e partes apagadas na árvore", s.f[0].includes(":S:") && l.filter((x) => x.endsWith("S")).length === 3, l.join(" / "));
  PASTA && await p.screenshot({ path: `${PASTA}/3-suprimido.png` });
  await longo(grupo());
  console.log("menu:", JSON.stringify(await menu()));
  await escolher(/Reativar|Cancelar supressão|Suprimir/);
  s = await st(); l = await itens();
  ok("reativar o grupo", !s.f[0].includes(":S:") && !l.some((x) => x.endsWith("S")));
  const desfazer = () => p.locator('button[title^="Desfazer"]:visible').first().tap();
  const refazer = () => p.locator('button[title^="Refazer"]:visible').first().tap();
  await desfazer(); await pronto();
  ok("desfazer a reativação volta a suprimir", (await st()).f[0].includes(":S:"));
  await refazer(); await pronto();
  ok("refazer reativa", !(await st()).f[0].includes(":S:"));
  const antes = (await st()).f.join();
  await longo(grupo());
  await escolher(/Excluir/);
  PASTA && await p.screenshot({ path: `${PASTA}/4-excluir.png` });
  const dialogo = p.locator(".dialogo-excluir");
  console.log("diálogo:", (await dialogo.innerText().catch(() => "-")).replace(/\n+/g, " | "));
  await dialogo.locator("button", { hasText: /^(Excluir|Sim|OK)/ }).first().tap(); await pronto();
  l = await itens();
  console.log("depois de excluir:", JSON.stringify(await st()), l.join(" / "));
  ok("excluir o grupo leva as partes junto (dependentes marcados)", (await st()).f.length === 0, l.join(" / "));
  await desfazer(); await pronto();
  l = await itens();
  ok("desfazer a exclusão devolve o grupo e as partes dentro dele", (await st()).f.join() === antes && l.filter((s) => /^1\|(Asa 1|Deriva)/.test(s)).length === 2 && !l.some((s) => /^0\|(Asa 1|Deriva)/.test(s)), l.join(" / "));
  await refazer(); await pronto();
  ok("refazer exclui de novo", (await st()).f.length === 0);
  await desfazer(); await pronto();
  PASTA && await p.screenshot({ path: `${PASTA}/5-desfeito.png` });
  await b.close();
  console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo.");
})();
