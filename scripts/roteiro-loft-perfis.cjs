// Roteiro do Loft com perfis aerodinâmicos (F5b-2), no tablet com toque: sem guia não há aviso; com curva-guia o
// painel avisa a deformação e recomenda a Asa; tirar a guia tira o aviso; fuga aberta com fechada avisa a abertura.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-loft-perfis.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (nome, cond, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => ok(`erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && ok(`erro no console: ${m.text().slice(0, 200)}`, false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.goto(`${URL}#novo`);
  await p.waitForFunction(() => !!window.__cad);
  await p.waitForTimeout(1500);

  const pronto = async () => {
    await p.waitForTimeout(400);
    await p.waitForFunction(() => !window.__cad.kernel().ocupado && !/Reconstruindo/i.test(document.body.innerText), null, { timeout: 60000 });
    await p.waitForTimeout(400);
  };
  /** peça com os esboços Raiz, Ponta (fuga aberta), PontaFechada e Guia (reta no bordo de ataque) */
  const abrir = async () => {
    await p.evaluate(async () => {
      const [m, a, n] = await Promise.all(["/src/model.ts", "/src/esboco/aerofolio.ts", "/src/aerofolios/perfil.ts"].map((u) => import(u)));
      const esboco = (nome, plano, deslocamento) => ({ ...m.novoEsboco(1, { tipo: "plano", plano, deslocamento }), nome });
      const perfil = (nome, corda, z, fuga) => {
        const e = esboco(nome, "XY", z), g = a.criarAerofolio({ x: 0, y: 0 }, { x: corda, y: 0 }, n.perfilNaca("2412", fuga), m.novoId, { fugaMinima: 0 });
        e.pontos.push(...g.pontos);
        e.geos.push(...g.geos);
        return e;
      };
      // eixo Z da peça = um dos eixos do plano YZ; a reta vai de z = 0 a z = 300 com y = 0
      const { referencial } = await import("/src/esboco/referencial.ts");
      const guia = esboco("Guia", "YZ", 0), r = referencial(guia.suporte, new Map());
      const p1 = m.novoId(), p2 = m.novoId();
      guia.pontos.push({ id: p1, x: 0, y: 0 }, { id: p2, x: 300 * r.x[2], y: 300 * r.y[2] });
      guia.geos.push({ id: m.novoId(), tipo: "linha", p1, p2 });
      const features = [perfil("Raiz", 200, 0, "aberto"), perfil("Ponta", 100, 300, "aberto"), perfil("PontaFechada", 100, 300, "fechado"), guia];
      window.__cad.abrir({ ...m.documentoVazio(), features });
    });
    await pronto();
  };
  const painel = p.locator("#painel-comando"), aviso = painel.locator(":scope > .prop-aviso");
  const textoAviso = async () => ((await aviso.count()) ? aviso.first().innerText() : "");
  const erro = () => painel.locator(":scope > .prop-erro").count();
  const comando = async () => {
    await p.getByRole("tab", { name: "Features" }).tap();
    await p.locator('#faixa-comandos [data-cmd="loft"], #faixa-comandos button:has-text("Loft")').first().tap();
    await pronto();
  };
  // com o painel aberto, os esboços são tocados na árvore flutuante, no canto da vista
  const mini = p.locator("#arvore-mini");
  const tocar = async (nome) => {
    if (!(await mini.isVisible())) await p.locator("#btn-arvore-flutuante").tap();
    await mini.getByText(nome, { exact: true }).last().tap();
    await pronto();
  };
  const caixa = async (rotulo) => {
    const a = painel.locator(".campo", { has: p.locator(".campo-rotulo", { hasText: rotulo }) }).locator(".pc-refs").first();
    if (!/ativ/.test(await a.getAttribute("class"))) await a.tap({ position: { x: 6, y: 6 } });
    await p.waitForTimeout(300);
  };
  const captura = async (nome) => PASTA && p.screenshot({ path: `${PASTA}/${nome}.png` });

  await abrir();
  await comando();
  ok("o comando Loft abre o painel", await painel.isVisible());
  await captura("0-inicio");
  await tocar("Raiz");
  await tocar("Ponta");
  ok("sem guia: sem aviso e sem erro", !(await textoAviso()) && !(await erro()), await textoAviso());
  const loft = () => p.evaluate(() => { const f = window.__cad.doc().features.find((x) => x.tipo === "loft"); return f && { perfis: f.perfis.length, guias: f.guias.length }; });

  await caixa("Curvas-guia");
  await tocar("Guia");
  let t = await textoAviso();
  ok("com curva-guia: o painel avisa a deformação em % da corda", /saiu da forma em até [\d,]+ % da corda/.test(t), t);
  ok("o aviso recomenda a Asa e não é erro", t.includes("recurso Asa") && !(await erro()));
  await mini.isVisible() && (await p.locator("#btn-arvore-flutuante").tap());
  await painel.evaluate((e) => (e.scrollTop = 0));
  await captura("1-com-guia");
  await p.locator("#cc-ok").tap();
  await pronto();
  const item = p.locator("#arvore li.com-aviso", { hasText: "Loft" });
  ok("✓ confirma, e o recurso fica marcado com aviso na árvore", (await item.count()) === 1 && (await loft())?.guias === 1);

  // sem a guia o aviso sai
  await abrir();
  await comando();
  await tocar("Raiz");
  await tocar("Ponta");
  await caixa("Curvas-guia");
  await tocar("Guia");
  const antes = !!(await textoAviso());
  await painel.locator(".pc-chip", { hasText: "Guia" }).locator(".pc-chip-x").tap();
  await pronto();
  ok("tirar a guia tira o aviso", antes && !(await textoAviso()) && (await loft())?.guias === 0, JSON.stringify(await loft()));
  await p.locator("#cc-ok").tap();
  await pronto();
  ok("✓ sem guia: recurso sem aviso na árvore", (await loft())?.perfis === 2 && !(await item.count()));

  // fuga aberta com fechada
  await abrir();
  await comando();
  await tocar("Raiz");
  await tocar("PontaFechada");
  t = await textoAviso();
  ok("fuga aberta com fechada: avisa a abertura de 0,1 mm e o esboço", t.includes("0,1 mm") && t.includes("PontaFechada") && !(await erro()), t);

  await b.close();
  console.log(`${total - falhas} de ${total} conferências`);
  process.exit(falhas ? 1 : 0);
})();
