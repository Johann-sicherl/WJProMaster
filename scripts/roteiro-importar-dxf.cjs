// Roteiro do "Importar DXF como esboço" (lacuna 2 do comparacao-comandos.md), no tablet simulado (1280×800,
// toque, perfil Tablet) e no Computador (mouse):
//  Tablet — aba Sketch → Importar DXF → "deste aparelho" → janela (polegada pelo $INSUNITS, camadas, origem,
//           relatório das não suportadas) → toca o plano na árvore → o desenho entra no esboço, fecha e extruda.
//  Computador — menu Arquivo → Importar DXF como esboço… com o plano já escolhido, arquivo do cofre, perfil
//           com arcos e polilinha com bojo, e a extrusão do contorno importado.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-importar-dxf.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};
const perto = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

// ---------- DXF de exemplo ----------
const par = (ps) => ps.map(([c, v]) => `${c}\n${v}`).join("\n");
const ent = (tipo, camada, ps) => par([[0, tipo], [8, camada], ...ps]);
const linha = (c, x0, y0, x1, y1) => ent("LINE", c, [[10, x0], [20, y0], [30, 0], [11, x1], [21, y1], [31, 0]]);
const lwpoli = (c, pts, fechada) =>
  ent("LWPOLYLINE", c, [[90, pts.length], [70, fechada ? 1 : 0], ...pts.flatMap(([x, y, b]) => [[10, x], [20, y], ...(b ? [[42, b]] : [])])]);
const dxf = (corpo, insunits) =>
  [
    par([[0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, "AC1015"], ...(insunits === undefined ? [] : [[9, "$INSUNITS"], [70, insunits]])]),
    par([[0, "ENDSEC"], [0, "SECTION"], [2, "ENTITIES"]]),
    ...corpo,
    par([[0, "ENDSEC"], [0, "EOF"]]),
  ].join("\n") + "\n";
// 2 × 1 polegada com furo Ø0,5 pol, mais gravação em outra camada, texto e cota (não suportados)
const PLACA_POL = dxf(
  [
    lwpoli("CORTE", [[10, 20], [12, 20], [12, 21], [10, 21]], true),
    ent("CIRCLE", "CORTE", [[10, 11], [20, 20.5], [30, 0], [40, 0.25]]),
    linha("GRAV", 10.2, 20.2, 11.8, 20.2),
    ent("TEXT", "GRAV", [[10, 10.5], [20, 20.5], [40, 0.1], [1, "PLACA"]]),
    ent("DIMENSION", "COTAS", [[10, 10], [20, 20]]),
  ],
  1,
);
// pista 80 × 20 mm: duas retas, um ARC e uma polilinha com bojo (semicírculo)
const PISTA_MM = dxf(
  [
    linha("0", 10, 0, 70, 0),
    ent("ARC", "0", [[10, 70], [20, 10], [30, 0], [40, 10], [50, 270], [51, 90]]),
    linha("0", 70, 20, 10, 20),
    lwpoli("0", [[10, 20, 1], [10, 0]], false),
    linha("MARCA", 0, -5, 5, -5),
    ent("TEXT", "0", [[10, 40], [20, 25], [40, 3], [1, "PISTA"]]),
  ],
  4,
);

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const novaPagina = async (dispositivo, tablet) => {
    const ctx = await b.newContext({
      viewport: { width: 1280, height: 800 }, deviceScaleFactor: PASTA ? 2 : 1, ...(tablet ? { hasTouch: true, isMobile: true } : {}),
    });
    const p = await ctx.newPage();
    p.__erros = [];
    p.on("pageerror", (e) => p.__erros.push(e.message));
    p.on("dialog", (d) => d.accept());
    await p.addInitScript((disp) => {
      localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: disp, caixaFlutuante: false }));
      localStorage.setItem("wjpdm:semAvisoConexoes", "1");
    }, dispositivo);
    await p.goto(URL);
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Importar DXF", features: [] }));
    await p.waitForTimeout(800);
    return p;
  };
  const pronto = async (p) => {
    for (let i = 0; i < 100; i++) {
      await p.waitForTimeout(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await p.waitForTimeout(400);
  };
  const toque = (p, tablet) => async (loc) => (tablet ? loc.tap() : loc.click());
  const esb = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__cad.editor().esb)));
  /** Sai do esboço e extruda o contorno pelo comando de Features; devolve o volume da barra de status. */
  const extrudar = async (p, tocar) => {
    await tocar(p.locator("#cc-ok"));
    await pronto(p);
    await tocar(p.locator(".aba", { hasText: /^Features$/ }).first());
    await p.waitForTimeout(300);
    const cmd = p.locator("button.cmd", { hasText: "Extrusão" }).first();
    await cmd.scrollIntoViewIfNeeded();
    await tocar(cmd);
    await pronto(p);
    await tocar(p.locator("#cc-ok"));
    await pronto(p);
    await pronto(p);
    return p.evaluate(() => ({
      vol: document.querySelector("#st-volume")?.textContent ?? "",
      prof: window.__cad.doc().features.find((f) => f.tipo === "extrusao")?.profundidade,
      erro: window.__cad.doc().features.find((f) => f.tipo === "extrusao")?.erro ?? null,
    }));
  };
  const caixa = (e) => {
    const xs = e.pontos.map((q) => q.x), ys = e.pontos.map((q) => q.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };

  // ================= TABLET =================
  {
    const p = await novaPagina("tablet", true);
    const tocar = toque(p, true);
    // aba Sketch → Importar DXF (nenhum plano escolhido ainda)
    await tocar(p.locator("#abas button, .aba", { hasText: /^Sketch$/ }).first());
    await p.waitForTimeout(400);
    const btn = p.locator("button.cmd", { hasText: "Importar DXF" }).first();
    await btn.scrollIntoViewIfNeeded();
    ok("botão 'Importar DXF' na aba Sketch", (await btn.count()) === 1);
    const caixaBtn = await btn.boundingBox();
    ok("botão de toque com ≥ 44 px", caixaBtn.height >= 44 && caixaBtn.width >= 44, `${Math.round(caixaBtn.width)}×${Math.round(caixaBtn.height)}`);
    await tocar(btn);
    await p.waitForTimeout(300);
    ok("popover: do cofre e deste aparelho", (await p.locator(".popover button", { hasText: /cofre/ }).count()) === 1 && (await p.locator(".popover button", { hasText: /aparelho/ }).count()) === 1);
    const [seletor] = await Promise.all([p.waitForEvent("filechooser"), tocar(p.locator(".popover button", { hasText: /aparelho/ }))]);
    await seletor.setFiles({ name: "placa-pol.dxf", mimeType: "application/dxf", buffer: Buffer.from(PLACA_POL) });
    await p.locator(".dialogo-dxf").waitFor({ timeout: 5000 });
    ok("janela de importação aberta", true);
    const unidade = await p.locator("#dxf-unidade option:checked").textContent();
    ok("unidade lida do cabeçalho: polegada", /polegada/.test(unidade), unidade);
    ok("nota diz que veio do cabeçalho", /cabeçalho/.test(await p.locator("#dxf-unidade-nota").textContent()));
    const camadas = await p.locator(".dxf-camada span").allTextContents();
    ok("camadas CORTE e GRAV listadas (COTAS só tem cota: fica de fora)", camadas.includes("CORTE") && camadas.includes("GRAV") && !camadas.includes("COTAS"), camadas.join(","));
    const nao = await p.locator("#dxf-nao").textContent();
    ok("relatório prévio: 1 TEXT e 1 DIMENSION não suportados", /1 TEXT/.test(nao) && /1 DIMENSION/.test(nao), nao);
    const h = await p.locator(".dxf-camada").first().boundingBox();
    ok("linhas das camadas com ≥ 44 px de altura", h.height >= 44, `${Math.round(h.height)}`);
    if (PASTA) await p.screenshot({ path: `${PASTA}/1-tablet-janela.png` });
    // sem a gravação (camada GRAV desmarcada pelo toque); canto na origem
    await tocar(p.locator(".dxf-camada", { hasText: "GRAV" }).locator("input"));
    await p.locator("#dxf-origem").selectOption("canto");
    await tocar(p.locator("#dxf-ok"));
    await p.waitForTimeout(500);
    ok("sem plano escolhido: pede o plano ou a face", /Toque o plano/.test(await p.evaluate(() => document.body.innerText)));
    // toca o Plano Frontal na árvore
    await tocar(p.locator("#arvore li", { hasText: "Plano Frontal" }).first());
    await pronto(p);
    ok("esboço aberto com o DXF importado", await p.evaluate(() => !!window.__cad.editor()));
    let e = await esb(p);
    const cx = caixa(e);
    ok("2 × 1 pol = 50,8 × 25,4 mm com o canto na origem", perto(cx.x0, 0) && perto(cx.y0, 0) && perto(cx.x1, 50.8) && perto(cx.y1, 25.4), JSON.stringify(cx));
    ok("4 linhas + 1 círculo (GRAV desmarcada ficou de fora)", e.geos.filter((g) => g.tipo === "linha").length === 4 && e.geos.filter((g) => g.tipo === "circulo").length === 1);
    const furo = e.geos.find((g) => g.tipo === "circulo");
    ok("furo Ø12,7 mm (0,5 pol) no centro", perto(furo.r * 2, 12.7) && perto(e.pontos.find((q) => q.id === furo.c).x, 25.4), `r=${furo.r}`);
    ok("quinas unidas: 4 + 1 centro = 5 pontos, sem relações", e.pontos.length === 5 && e.restricoes.length === 0, `${e.pontos.length} pontos`);
    ok("sem conflito no solver", await p.evaluate(() => window.__cad.editor().estado.conflitantes.length === 0));
    ok("nada não suportado nas camadas escolhidas: sem janela de relatório", await p.locator("#janela").isHidden());
    if (PASTA) await p.screenshot({ path: `${PASTA}/2-tablet-importado.png` });
    const ext = await extrudar(p, tocar);
    const esperado = ((50.8 * 25.4 - Math.PI * 6.35 * 6.35) * ext.prof) / 1000;
    const vol = parseFloat(ext.vol.replace(/[^\d,]/g, "").replace(",", "."));
    ok("o contorno importado extruda (sem erro) com o volume certo", !ext.erro && perto(vol, esperado, 0.02 + esperado * 0.01), `${ext.vol} · profundidade ${ext.prof} · esperado ${esperado.toFixed(2)} cm³ · erro ${ext.erro}`);
    if (PASTA) await p.screenshot({ path: `${PASTA}/3-tablet-extrudado.png` });
    ok("sem erro de JavaScript (tablet)", p.__erros.length === 0, p.__erros.join(" | "));
    await p.context().close();
  }

  // ================= COMPUTADOR =================
  {
    const p = await novaPagina("computador", false);
    const tocar = toque(p, false);
    // o DXF vai para o cofre do aparelho e é escolhido por lá
    await p.evaluate(async (texto) => {
      const m = await import("/src/comum/cofre.ts");
      await m.gravarArquivoFixo("cad", "pista.dxf", new Blob([texto], { type: "application/dxf" }));
    }, PISTA_MM);
    // plano escolhido na árvore antes → o esboço abre direto
    await tocar(p.locator("#arvore li", { hasText: "Plano Frontal" }).first());
    await tocar(p.locator("#btn-menu"));
    await tocar(p.locator("[data-acao=importarDxf]").first());
    await p.waitForTimeout(300);
    await tocar(p.locator(".popover button", { hasText: /cofre/ }));
    await p.waitForTimeout(1200);
    // explorador do cofre: acha o arquivo (pode estar numa subpasta) e escolhe
    const item = p.locator(".explorador-lista, .exp-lista, [class*=explorador]").locator("text=pista.dxf").first();
    if (!(await item.count())) {
      for (const pasta of ["CAD", "Cad"]) {
        const x = p.locator("[class*=explorador] >> text=" + pasta).first();
        if (await x.count()) await x.dblclick();
        await p.waitForTimeout(400);
      }
    }
    await p.locator("text=pista.dxf").first().dblclick();
    await p.locator(".dialogo-dxf").waitFor({ timeout: 8000 });
    ok("arquivo do cofre lido: janela de importação", true);
    ok("camadas 0 e MARCA", (await p.locator(".dxf-camada span").allTextContents()).join() === "0,MARCA");
    await tocar(p.locator(".dxf-camada", { hasText: "MARCA" }).locator("input"));
    ok("unidade mm pelo $INSUNITS = 4", /milímetro/.test(await p.locator("#dxf-unidade option:checked").textContent()));
        if (PASTA) await p.screenshot({ path: `${PASTA}/3-computador-janela.png` });
    ok("aviso prévio: TEXT não suportado", /1 TEXT/.test(await p.locator("#dxf-nao").textContent()));
    await tocar(p.locator("#dxf-ok"));
    await pronto(p);
    ok("relatório: TEXT da camada 0 ficou de fora", /TEXT/.test(await p.locator("#janela-corpo").textContent()) && !(await p.locator("#janela").isHidden()));
    if (PASTA) await p.screenshot({ path: `${PASTA}/4-computador-relatorio.png` });
    await tocar(p.locator("#janela-fechar"));
    ok("esboço abriu direto (plano já escolhido)", await p.evaluate(() => !!window.__cad.editor()));
    let e = await esb(p);
    ok("camada MARCA desmarcada: 2 linhas + 2 arcos (ARC e polilinha com bojo)", e.geos.filter((g) => g.tipo === "linha").length === 2 && e.geos.filter((g) => g.tipo === "arco").length === 2, JSON.stringify(e.geos.map((g) => g.tipo)));
    const cx = caixa(e);
    ok("pista nas coordenadas do arquivo (x 10…70 nas pontas e centros, y 0…20)", perto(cx.x0, 10) && perto(cx.x1, 70) && perto(cx.y0, 0) && perto(cx.y1, 20), JSON.stringify(cx));
    ok("4 pontas unidas, sem conflito", e.pontos.filter((q) => e.geos.some((g) => g.tipo === "linha" && (g.p1 === q.id || g.p2 === q.id))).length === 4 && (await p.evaluate(() => window.__cad.editor().estado.conflitantes.length === 0)));
    if (PASTA) await p.screenshot({ path: `${PASTA}/5-computador-importado.png` });
    const ext = await extrudar(p, tocar);
    const esperado = ((60 * 20 + Math.PI * 100) * ext.prof) / 1000;
    const vol = parseFloat(ext.vol.replace(/[^\d,]/g, "").replace(",", "."));
    ok("a pista (retas, arco e bojo) extruda com o volume certo", !ext.erro && perto(vol, esperado, 0.02 + esperado * 0.01), `${ext.vol} · profundidade ${ext.prof} · esperado ${esperado.toFixed(2)} cm³ · erro ${ext.erro}`);
    if (PASTA) await p.screenshot({ path: `${PASTA}/6-computador-extrudado.png` });
    ok("sem erro de JavaScript (computador)", p.__erros.length === 0, p.__erros.join(" | "));
    await p.context().close();
  }

  await b.close();
  if (falhas) {
    console.error(`\n${falhas} verificação(ões) falharam`);
    process.exit(1);
  }
  console.log("\nimportar DXF no navegador: tudo certo");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
