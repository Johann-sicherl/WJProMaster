// Roteiro dos Componentes ligados ao app (B7a-1): abrir, pôr, editar e ↶. INCOMPLETO: para em "Criar aeronave"; faltam
// abrir pelo menu com toque, espelhar, excluir, desfazer fora do painel, salvar e reabrir. `pnpm dev --port 5199` e: SO=tablet|celular node scripts/roteiro-componentes-app.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/", PASTA = process.argv[2];
let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x !== "" ? ` (${x})` : ""}`); };
async function rodar(b, disp, viewport) {
  const p = await (await b.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => ok(`[${disp}] erro na página: ${e.message}`, false));
  await p.addInitScript((d) => { localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false })); localStorage.setItem("wjpdm:semAvisoConexoes", "1"); }, disp);
  const pronto = async () => { await p.waitForTimeout(400); await p.waitForFunction(() => !window.__cad.kernel().ocupado, null, { timeout: 60000 }); await p.waitForTimeout(150); };
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForFunction(() => window.__cad?.kernel().ms !== null, null, { timeout: 60000 });
  const comp = () => p.evaluate(() => window.__cad.doc().features.filter((f) => f.tipo === "componente"));
  const abrir = () => p.evaluate(() => window.__cad.criar({ id: "componentes-aero" }));
  const t = (n) => `[${disp}] ${n}`;
  const painel = p.locator("#painel-comando"), base = p.locator(".comp");
  await abrir();
  ok(t("sem aeronave não abre a base"), (await base.count()) === 0);
  await p.evaluate(() => window.__cad.criar({ id: "aeronave" }));
  await pronto();
  await painel.getByRole("button", { name: "Criar aeronave", exact: true }).tap(); await pronto();
  await painel.locator(".pc-ok").tap(); await pronto();
  await abrir();
  await base.getByRole("button", { name: "Servos" }).tap();
  await base.locator(".comp-item, .comp-lista button").first().tap();
  const por = base.getByRole("button", { name: "Pôr na aeronave" });
  ok(t("Pôr com 44 px"), (await por.boundingBox()).height >= 44);
  await por.tap(); await pronto();
  ok(t("posto"), (await comp()).length === 1 && (await base.count()) === 0);
  const x = painel.locator("label.campo", { hasText: /^\s*X/ }).locator("input").first();
  await x.fill("120"); await x.press("Tab"); await pronto();
  ok(t("editado"), (await comp())[0].pose.x === 120);
  await painel.locator('button[title^="Desfazer"]').first().tap(); await pronto();
  ok(t("↶ no painel"), (await comp())[0]?.pose.x === 0);
  if (PASTA) await p.screenshot({ path: `${PASTA}/${disp}.png` });
  await painel.locator(".pc-ok").tap(); await pronto();
}
(async () => {
  const b = await chromium.launch(), so = process.env.SO;
  await Promise.all([["tablet", { width: 1280, height: 800 }], ["celular", { width: 390, height: 844 }]].filter(([d]) => !so || d === so)
    .map(([d, v]) => rodar(b, d, v).catch((e) => ok(`[${d}] parou: ${e.message.split("\n").slice(0, 3).join(" ").slice(0, 260)}`, false))));
  await b.close();
  process.exit(falhas ? 1 : 0);
})();
