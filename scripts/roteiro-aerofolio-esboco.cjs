// Roteiro do perfil aerodinâmico no esboço (F5a-2), no tablet (toque e caneta) e no computador (mouse): NACA digitado,
// dois toques, cota na corda, inverter, metade (e a recusa do arqueado), fuga mínima, trocar perfil, duplo toque, ✓/✕,
// desfazer/refazer, Esc/Enter no seletor, extrudar e reabrir.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-aerofolio-esboco.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (nome, cond, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

async function rodar(b, aparelho) {
  const tablet = aparelho === "tablet";
  const R = (n) => `[${aparelho}] ${n}`;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: tablet, isMobile: tablet, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  p.on("pageerror", (e) => ok(R(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(R(`erro no console: ${m.text().slice(0, 200)}`), false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, aparelho);
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);
  const pronto = async () => {
    for (let i = 0; i < 150; i++) {
      await p.waitForTimeout(150);
      if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break;
    }
    await p.waitForTimeout(300);
  };
  const foto = async (nome) => PASTA && tablet && p.screenshot({ path: `${PASTA}/${nome}.png` });
  const clicar = (l) => (tablet ? l.tap() : l.click());
  let cv;
  const tela = async (q) => {
    const t = await p.evaluate((x) => window.__cad.viewport.mundoParaTela(x), [q[0], q[1], 0]);
    return [cv.x + t.x, cv.y + t.y];
  };
  const ponteiro = async (q, vezes = 1) => {
    const [x, y] = await tela(q);
    const ev = (type, buttons) => cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1, pointerType: tablet ? "pen" : "mouse" });
    await ev("mouseMoved", 0);
    for (let k = 0; k < vezes; k++) {
      await ev("mousePressed", 1);
      await ev("mouseReleased", 0);
      await p.waitForTimeout(80);
    }
    await p.waitForTimeout(vezes > 1 ? 600 : 450);
  };
  const passar = async (q) => {
    const [x, y] = await tela(q);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, pointerType: tablet ? "pen" : "mouse" });
    await p.waitForTimeout(300);
  };
  const dado = () => p.evaluate(() => {
    const e = window.__cad.editor();
    const g = e.esb.geos.filter((x) => x.tipo === "aerofolio");
    const pt = new Map(e.esb.pontos.map((q) => [q.id, q]));
    return {
      ferr: e.ferramenta, editando: e.editandoAerofolio, n: g.length, geos: e.esb.geos.length, conflitos: e.estado.conflitantes.length,
      nome: g[0]?.perfil.nome, inv: !!g[0]?.inverter, metade: !!g[0]?.metade, fuga: g[0]?.fugaMinima, id: g[0]?.id,
      ba: g[0] && { ...pt.get(g[0].ba) }, bf: g[0] && { ...pt.get(g[0].bf) },
      corda: g[0] ? Math.hypot(pt.get(g[0].bf).x - pt.get(g[0].ba).x, pt.get(g[0].bf).y - pt.get(g[0].ba).y) : 0,
      cotas: e.esb.restricoes.filter((r) => r.valor !== undefined).map((r) => r.valor),
    };
  });
  const seletor = p.locator(".dialogo-perfis");
  const escolher = async (digitos) => {
    await seletor.waitFor();
    await p.locator("#pf-nome").fill(digitos);
    await p.waitForTimeout(500);
    await clicar(seletor.getByText(`NACA ${digitos}`, { exact: true }).first());
    await p.waitForTimeout(300);
    await clicar(seletor.locator('button[data-b="usar"]').first());
    await p.waitForTimeout(700);
  };
  const painel = () => p.locator(".esb-ferr-ok").first();
  const lateral = (rot) => p.locator("label.campo", { hasText: rot }).first();
  const botao = (rot) => p.locator("button:visible", { hasText: rot }).first();
  const okFerr = async () => { await clicar(painel()); await p.waitForTimeout(600); };
  const xFerr = async () => { await clicar(p.locator(".esb-ferr-cancelar").first()); await p.waitForTimeout(600); };
  const desfazer = async () => { await p.keyboard.press("Control+z"); await p.waitForTimeout(600); };
  const refazer = async () => { await p.keyboard.press("Control+y"); await p.waitForTimeout(600); };
  const faixaAero = () => p.locator("#faixa-comandos button", { hasText: "Perfil aerodinâmico" }).first();
  const fuga = async (v) => {
    const inp = lateral("Fuga mínima").locator("input");
    await clicar(inp);
    await inp.fill(String(v));
    await inp.press("Enter");
    await inp.dispatchEvent("change");
    await p.waitForTimeout(500);
  };
  const metade = async (v) => { await lateral("Contorno").locator("select").selectOption(v); await p.waitForTimeout(500); };
  const inverter = async () => { await clicar(p.getByText("Inverter (extradorso", { exact: false }).first()); await p.waitForTimeout(500); };

  // documento com um esboço vazio no plano frontal
  await p.evaluate(async () => {
    const m = await import("/src/model.ts");
    const d = JSON.parse(JSON.stringify(window.__cad.doc()));
    d.features.push(m.novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 }));
    window.__cad.abrir(d);
  });
  await pronto();
  await p.locator("#arvore li", { hasText: "Esboço1" }).last().dispatchEvent("dblclick");
  await pronto();
  cv = await p.locator("#viewport canvas").first().boundingBox();
  ok(R("esboço aberto"), await p.evaluate(() => !!window.__cad.editor()));

  // ---------- 1. botão, seletor cancelado, Esc e Enter no seletor ----------
  await p.getByRole("tab", { name: "Sketch" }).click();
  if (tablet) {
    const h = (await faixaAero().boundingBox()).height;
    ok(R("botão da faixa com 44 px ou mais"), h >= 43.5, `${h}`);
  }
  await clicar(faixaAero());
  await seletor.waitFor();
  await p.keyboard.press("Escape");
  await p.waitForTimeout(600);
  let d = await dado();
  ok(R("Esc no seletor: fecha, sai da ferramenta e não deixa nada"), !(await seletor.count()) && d.ferr === "selecionar" && d.geos === 0 && (await p.evaluate(() => !!window.__cad.editor())), JSON.stringify([d.ferr, d.geos]));
  await clicar(faixaAero());
  await seletor.waitFor();
  await p.locator("#pf-nome").fill("2412");
  await p.locator("#pf-nome").press("Enter");
  await p.waitForTimeout(500);
  d = await dado();
  ok(R("Enter na busca do seletor não conclui a ferramenta por baixo"), d.ferr === "aerofolio", `${d.ferr}, seletor ${await seletor.count()}`);
  if (!(await seletor.count())) await clicar(botao("Trocar perfil"));
  await escolher("2412");
  d = await dado();
  ok(R("NACA digitado escolhido; painel mostra o nome"), d.ferr === "aerofolio" && (await p.locator(".aero-nome").innerText()) === "NACA 2412" && d.geos === 0);

  // ---------- 2. dois toques ----------
  await ponteiro([-40, 0]);
  await passar([40, 0]);
  await foto("aero-1-previa");
  await ponteiro([40, 0]);
  d = await dado();
  ok(R("dois toques criam o perfil e a corda"), d.n === 1 && d.geos === 2 && Math.abs(d.corda - 80) < 1.5, JSON.stringify([d.n, d.geos, d.corda]));
  ok(R("sem conflito"), d.conflitos === 0);
  ok(R("painel mostra a corda"), /Corda: \d/.test(await p.locator(".aero-corda").innerText()));
  if (tablet) {
    const baixos = await p.evaluate(() => [...document.querySelectorAll(".aero-nome")].map((s) => s.closest(".campo").parentElement).flatMap((pn) => [...pn.querySelectorAll("button.aero-trocar, select.aero-contorno, label.interruptor, label.campo input, label.campo button")]).filter((e) => e.offsetParent && !e.closest(".num")).map((e) => [e.textContent.slice(0, 20), e.getBoundingClientRect().height]).filter(([, h]) => h > 0 && h < 43.5));
    ok(R("controles do painel com 44 px ou mais"), !baixos.length, JSON.stringify(baixos));
  }
  const corte = await p.evaluate(() => [...document.querySelectorAll(".aero-nome, .aero-corda")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.className));
  ok(R("nome e corda sem corte"), !corte.length, `${corte}`);
  await foto("aero-2-criado");

  // ---------- 3. ajustes no painel, ✓, desfazer e refazer ----------
  await inverter();
  ok(R("inverter"), (await dado()).inv);
  await metade("metade");
  d = await dado();
  ok(R("metade de arqueado é recusada"), !d.metade && (await lateral("Contorno").locator("select").inputValue()) === "completo");
  await fuga(2);
  ok(R("fuga mínima 2"), (await dado()).fuga === 2, `${(await dado()).fuga}`);
  ok(R("campo da fuga tem o botão da calculadora"), (await lateral("Fuga mínima").locator("button").count()) > 0);
  await desfazer();
  d = await dado();
  ok(R("Ctrl+Z com a ferramenta ativa e ajuste pendente desfaz os ajustes e mantém o perfil"), d.n === 1 && !d.inv && d.fuga === 0.8, JSON.stringify([d.n, d.inv, d.fuga]));
  await refazer();
  d = await dado();
  ok(R("Ctrl+Y refaz os ajustes"), d.n === 1 && d.inv && d.fuga === 2, JSON.stringify([d.n, d.inv, d.fuga]));
  if (d.ferr === "aerofolio") await okFerr();
  d = await dado();
  ok(R("✓ sai mantendo"), d.ferr === "selecionar" && d.n === 1);

  // ---------- 4. cota na corda ----------
  await p.evaluate(() => window.__cad.editor().definirFerramenta("cota"));
  const meio = [(d.ba.x + d.bf.x) / 2, (d.ba.y + d.bf.y) / 2];
  await ponteiro([d.ba.x, d.ba.y]);
  await ponteiro([d.bf.x, d.bf.y]);
  await ponteiro([meio[0], meio[1] - 18]);
  const caixa = p.locator(".cota-edicao input");
  ok(R("cota entre os dois pontos abre a caixa"), await caixa.isVisible().catch(() => false));
  if (await caixa.isVisible().catch(() => false)) {
    await caixa.fill("100");
    await caixa.press("Enter");
    await p.waitForTimeout(700);
  }
  d = await dado();
  ok(R("a cota comanda a corda"), Math.abs(d.corda - 100) < 0.01 && d.conflitos === 0, `${d.corda}`);
  await p.evaluate(() => window.__cad.editor().definirFerramenta("selecionar"));

  // ---------- 5. duplo toque, trocar perfil, metade, ✓ e ✕ ----------
  const noPerfil = async () => {
    // um ponto sobre o contorno desenhado (e não sobre a corda)
    return p.evaluate(async () => {
      const e = window.__cad.editor();
      const g = e.esb.geos.find((x) => x.tipo === "aerofolio");
      const { polilinhaAerofolio } = await import("/src/esboco/aerofolio.ts");
      const pt = new Map(e.esb.pontos.map((q) => [q.id, q]));
      const a = pt.get(g.ba), b = pt.get(g.bf), l = polilinhaAerofolio(g, a, b);
      const fora = (q) => Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
      const q = l.reduce((m, x) => (fora(x) > fora(m) ? x : m));
      return [q.x, q.y];
    });
  };
  await ponteiro(await noPerfil(), 2);
  d = await dado();
  ok(R("duplo toque no contorno reabre o painel"), d.ferr === "aerofolio" && d.editando, JSON.stringify([d.ferr, d.editando]));
  await foto("aero-3-editando");
  const antes = d;
  await clicar(botao("Trocar perfil"));
  await escolher("0012");
  d = await dado();
  ok(R("trocar perfil mantém pontos e cota"), d.nome === "NACA 0012" && d.n === 1 && Math.abs(d.corda - 100) < 0.01 && d.cotas.includes(100) && d.id === antes.id && d.ba.x === antes.ba.x, JSON.stringify([d.nome, d.corda, d.cotas]));
  await metade("metade");
  ok(R("metade com simétrico"), (await dado()).metade);
  await foto("aero-4-metade");
  await clicar(botao("Trocar perfil"));
  await seletor.waitFor();
  ok(R("em metade o seletor só mostra simétricos"), await p.locator("#pf-sim").isChecked());
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
  ok(R("cancelar a troca mantém a edição"), (await dado()).ferr === "aerofolio" && (await dado()).nome === "NACA 0012");
  await okFerr();
  d = await dado();
  ok(R("✓ da edição mantém"), d.ferr === "selecionar" && d.metade && d.nome === "NACA 0012");

  await ponteiro(await noPerfil(), 2);
  await metade("completo");
  await fuga(3);
  await xFerr();
  d = await dado();
  ok(R("✕ volta ao que era"), d.ferr === "selecionar" && d.metade && d.fuga === 2, JSON.stringify([d.metade, d.fuga]));
  await desfazer();
  d = await dado();
  ok(R("Ctrl+Z depois do ✕ desfaz a edição anterior (sem passo vazio)"), d.nome === "NACA 2412" && !d.metade, JSON.stringify([d.nome, d.metade]));
  await refazer();
  ok(R("Ctrl+Y refaz"), (await dado()).nome === "NACA 0012" && (await dado()).metade);

  // ---------- 6. ✕ em perfil novo ----------
  await clicar(faixaAero());
  await escolher("0009");
  await ponteiro([-30, -35]);
  await ponteiro([30, -35]);
  ok(R("segundo perfil criado"), (await dado()).n === 2, `${(await dado()).n}`);
  await xFerr();
  ok(R("✕ tira o que foi criado na ferramenta"), (await dado()).n === 1, `${(await dado()).n}`);

  // ---------- 7. sair, extrudar, reabrir ----------
  await p.evaluate(() => window.__cad.editor().definirFerramenta("selecionar"));
  await clicar(p.locator("#canto-confirmacao button:visible").first());
  await pronto();
  ok(R("saiu do esboço"), !(await p.evaluate(() => window.__cad.editor())));
  await p.getByRole("tab", { name: "Features" }).click();
  if (!(await p.locator("#painel-comando:visible").count())) {
    await p.locator("#arvore li", { hasText: "Esboço1" }).last().click();
    await clicar(p.locator("#faixa-comandos button", { hasText: /Ressalto|Extru/ }).first());
  }
  await p.waitForTimeout(800);
  await clicar(p.locator("#painel-comando .pc-ok"));
  await pronto();
  const peca = () => p.evaluate(() => ({
    tipos: window.__cad.doc().features.map((f) => f.tipo),
    erros: [...document.querySelectorAll("#arvore li.com-erro, #arvore li.com-aviso")].map((li) => li.title || li.textContent),
    perfil: window.__cad.doc().features.find((f) => f.tipo === "esboco").geos.find((g) => g.tipo === "aerofolio")?.perfil.nome,
  }));
  let r = await peca();
  ok(R("extrusão do perfil sem erro"), r.tipos.includes("extrusao") && !r.erros.length, JSON.stringify(r));
  await foto("aero-5-extrusao");
  await p.evaluate(() => window.__cad.abrir(JSON.parse(JSON.stringify(window.__cad.doc()))));
  await pronto();
  r = await peca();
  ok(R("salvar e reabrir mantém o perfil, sem erro"), r.perfil === "NACA 0012" && !r.erros.length, JSON.stringify(r));
  // o esboço consumido fica aninhado no recurso: abre a seta ▾ antes
  await p.locator("#arvore li", { hasText: /Extrus/ }).first().locator(".item-seta").click();
  await p.waitForTimeout(500);
  await p.locator("#arvore li", { hasText: "Esboço1" }).last().dispatchEvent("dblclick");
  await pronto();
  cv = await p.locator("#viewport canvas").first().boundingBox();
  await p.waitForTimeout(800);
  await ponteiro(await noPerfil(), 2);
  d = await dado();
  ok(R("reaberto, o perfil continua editável"), d.ferr === "aerofolio" && d.editando, JSON.stringify([d.ferr, d.editando]));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const a of ["tablet", "computador"]) {
    try {
      await rodar(b, a);
    } catch (e) {
      ok(`[${a}] roteiro interrompido: ${e.message.split("\n").slice(0, 3).join(" | ")}`, false);
    }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total} conferências ok`);
  process.exit(falhas ? 1 : 0);
})();
