// Roteiro do "Fatiar só por pedido" e do suporte na prévia do WJSlicer3D (06/12/2026), com o Playwright do
// ambiente (não entra no pnpm teste), no tablet (1280×800, toque, perfil Tablet) e no computador (mouse, Ctrl+R):
// carregar STL não fatia; o botão Fatiar fatia; mudar ajuste ou girar marca o resultado como desatualizado (não
// some); mudança durante o fatiamento cancela (nada velho por cima); Prévia sem fatiamento válido mostra o botão;
// o suporte (normal e árvore, P1S e Kobra 3) aparece na Prévia em cada camada e na mesa do Preparar; o orçamento
// avisa quando o resultado está desatualizado.
//   node scripts/roteiro-slicer-fatiar.cjs   (com `pnpm dev --port 5199 --strictPort` rodando)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const os = require("os");

const RAIZ = process.env.URL_WJ ?? "http://localhost:5199/";
const SAIDA = process.env.SAIDA ?? "";
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

function stl(tris) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.forEach((p, k) => p.forEach((x, e) => buf.writeFloatLE(x, 84 + i * 50 + 12 + k * 12 + e * 4))));
  return buf;
}
function stlCaixas(lista) {
  const tris = [];
  for (const [x0, y0, z0, x1, y1, z1] of lista) {
    const v = [];
    for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) v.push([x, y, z]);
    for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) tris.push([v[a], v[b], v[c]], [v[a], v[c], v[d]]);
  }
  return stl(tris);
}

async function rodar(b, perfil, arquivos) {
  const tablet = perfil === "tablet";
  console.log(`\n== ${tablet ? "Tablet 1280×800 (toque)" : "Computador 1440×900 (mouse)"} ==`);
  const ctx = await b.newContext(tablet ? { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(`${RAIZ}slicer/`);
  await p.evaluate((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.removeItem("wjslicer:preferencias");
  }, perfil);
  await p.reload();
  await p.waitForTimeout(1500);
  const toque = (sel) => (tablet ? p.locator(sel).first().tap() : p.locator(sel).first().click());
  const estado = () => p.evaluate(() => window.__slicer.estado());
  const esperarEstado = (e, t = 90000) => p.waitForFunction((x) => window.__slicer.estado() === x, e, { timeout: t });
  const resultado = () => p.evaluate(() => window.__slicer.resultado());
  const adicionar = async (arquivo) => {
    await toque("#sl-adicionar");
    const [fc] = await Promise.all([p.waitForEvent("filechooser"), tablet ? p.getByText("STL do aparelho…").tap() : p.getByText("STL do aparelho…").click()]);
    await fc.setFiles(arquivo);
    await p.waitForFunction(() => window.__slicer.pecas().length > 0, null, { timeout: 30000 });
  };
  const campoSuporte = async (v) => {
    await toque("#sl-pabs [data-pab=suporte]");
    await p.locator("[data-campo=suporte]").selectOption(v);
  };
  /** a pilha do suporte desenhada na vista: visível e com segmentos dentro da faixa desenhada */
  const suporteNaVista = () =>
    p.evaluate(() => {
      const s = window.__slicer.vista.suporte;
      return s ? { visivel: s.visible, desenhados: Math.min(s.geometry.drawRange.count, s.geometry.attributes.position.count) / 2 } : { visivel: false, desenhados: 0 };
    });

  // 1) carregar não fatia
  await adicionar(arquivos.T);
  await p.waitForTimeout(2500);
  ok("carregar STL não fatia", (await estado()) === "sem-resultado" && !(await resultado()), await estado());
  ok("resumo flutuante pede para fatiar", (await p.locator("#sl-mini-texto").textContent()) === "Pronto para fatiar");
  const alvo = await p.locator("#sl-mini [data-fatiar]").boundingBox();
  ok("botão Fatiar ≥ 44 px", alvo && alvo.height >= 44 && alvo.width >= 44, alvo && `${Math.round(alvo.width)}×${Math.round(alvo.height)}`);
  await campoSuporte("normal");
  await p.waitForTimeout(1200);
  ok("mudar ajuste sem resultado continua sem fatiar", (await estado()) === "sem-resultado");
  await toque("#sl-aba-previa");
  ok("Prévia sem fatiamento mostra o botão Fatiar", await p.locator("#sl-fatiar-faixa [data-fatiar]").isVisible());
  await toque("#sl-aba-preparar");

  // 2) Fatiar (botão no tablet; Ctrl+R no computador)
  if (tablet) await toque("#sl-mini [data-fatiar]");
  else await p.keyboard.press("Control+r");
  await esperarEstado("valido");
  const r1 = await resultado();
  ok(`${tablet ? "botão Fatiar" : "Ctrl+R"} fatia`, r1 && r1.massaG > 0, r1 && `${Math.round(r1.tempoS)} s, ${r1.massaG.toFixed(2)} g`);
  ok("suporte no tempo e na massa", r1.partes.suporte.tempo > 0 && r1.partes.suporte.volume > 0, `${Math.round(r1.partes.suporte.tempo)} s, ${Math.round(r1.partes.suporte.volume)} mm³`);
  const naMesa = await suporteNaVista();
  ok("Preparar: mesa mostra a pilha do suporte", naMesa.visivel && naMesa.desenhados > 100, `${naMesa.desenhados} segmentos`);
  if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `fatiar-${perfil}-preparar.png`) });

  // 3) Prévia: suporte em cada camada
  await toque("#sl-aba-previa");
  await p.waitForTimeout(600);
  await p.locator("#sl-camada").evaluate((e) => {
    e.value = "50";
    e.dispatchEvent(new Event("input"));
  });
  await p.waitForTimeout(800);
  const naPrevia = await suporteNaVista();
  ok("Prévia: suporte das camadas de baixo em pilha", naPrevia.visivel && naPrevia.desenhados > 50, `${naPrevia.desenhados} segmentos abaixo da camada 51`);
  const legenda = await p.locator("#sl-legenda").textContent();
  ok("Prévia: legenda com Suporte", legenda.includes("Suporte"));
  if (SAIDA) await p.screenshot({ path: path.join(SAIDA, `fatiar-${perfil}-previa.png`) });
  await toque("#sl-aba-preparar");

  // 4) girar marca desatualizado (o resultado não some)
  await toque("[data-girar=z]");
  await p.waitForTimeout(1200);
  ok("girar marca desatualizado", (await estado()) === "desatualizado" && !!(await resultado()));
  ok("resumo: Mudou algo — toque Fatiar", (await p.locator("#sl-mini-texto").textContent()) === "Mudou algo — toque Fatiar");
  ok("pilha do suporte escondida com resultado velho", !(await suporteNaVista()).visivel);
  await toque("#sl-aba-previa");
  ok("Prévia desatualizada: faixa com Fatiar e resultado esmaecido", (await p.locator("#sl-fatiar-faixa").isVisible()) && (await p.locator("#sl-resultado.sl-desatualizado").isVisible()));
  await toque("#sl-aba-inicio");
  ok("Início avisa desatualizado", (await p.locator("#sl-ini-resumo").textContent()).includes("desatualizado"));
  await toque("#sl-aba-bancada");
  await toque("#sl-orcamento");
  await p.waitForTimeout(400);
  ok("orçamento usa o último resultado e avisa", await p.locator("[data-desatualizado]").isVisible());
  await toque(".or-tela [data-fechar]");
  await toque("#sl-aba-preparar");

  // 5) mudança durante o fatiamento cancela (nada velho por cima)
  await campoSuporte("arvore");
  await toque("#sl-mini [data-fatiar]");
  ok("fatiando", (await estado()) === "fatiando");
  await campoSuporte("normal"); // mudou no meio
  ok("mudança cancela o fatiamento", (await estado()) === "desatualizado");
  await p.waitForTimeout(6000); // o worker termina a conta velha em segundo plano
  ok("resultado cancelado não entra", (await estado()) === "desatualizado");
  await toque("#sl-mini [data-fatiar]");
  await esperarEstado("valido");

  // 6) árvore e Kobra 3: suporte aparece
  for (const [maq, tipo] of [["bbl-p1s", "arvore"], ["acu-k3", "normal"], ["acu-k3", "arvore"]]) {
    if ((await p.locator("#sl-maquina").inputValue()) !== maq) {
      await p.locator("#sl-maquina").selectOption(maq);
      await p.waitForTimeout(1200);
    }
    await campoSuporte(tipo);
    await p.waitForTimeout(300);
    await toque("#sl-mini [data-fatiar]");
    await esperarEstado("valido");
    const r = await resultado(), v = await suporteNaVista();
    ok(`${maq} ${tipo}: suporte no resultado e na mesa`, r.partes.suporte.volume > 0 && v.visivel && v.desenhados > 50, `${Math.round(r.partes.suporte.volume)} mm³, ${v.desenhados} segmentos`);
  }

  // 7) cubo: sem suporte desenhado
  await toque("#sl-lista [data-acao=remover]");
  await p.waitForTimeout(800);
  await adicionar(arquivos.cubo);
  await toque("#sl-mini [data-fatiar]");
  await esperarEstado("valido");
  ok("cubo: nada de suporte", (await resultado()).partes.suporte.volume === 0 && !(await suporteNaVista()).visivel);

  ok("sem erros na página", erros.length === 0, erros.join(" | "));
  await ctx.close();
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "roteiro-fatiar-"));
  const T = path.join(dir, "T.stl"), cubo = path.join(dir, "Cubo.stl");
  fs.writeFileSync(T, stlCaixas([[10, 0, 0, 20, 10, 20], [0, 0, 20, 30, 10, 23]]));
  fs.writeFileSync(cubo, stlCaixas([[0, 0, 0, 20, 20, 20]]));
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const perfil of ["tablet", "computador"]) await rodar(b, perfil, { T, cubo });
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nroteiro Fatiar/suporte: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
