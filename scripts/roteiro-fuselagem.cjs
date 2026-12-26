// Roteiro da Fuselagem ligada ao app (A7a-2, docs/funcional/aeronave.md §6) no tablet (1280×800, toque) e o essencial no
// celular (390×844): duplo toque na árvore e na face, seção que muda o sólido, somar/remover, ↶, recusa do motor uma vez
// só, extrusão de esboço, revolução, ✓ e ✕, alvos ≥ 44 px (também os − e + da Asa) e nenhum erro no console.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-fuselagem.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };

async function abrir(b, dispositivo, viewport) {
  const ctx = await b.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => ok(`[${dispositivo}] erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && ok(`[${dispositivo}] erro no console: ${m.text().slice(0, 200)}`, false));
  p.on("dialog", (d) => d.accept());
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, dispositivo);
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForTimeout(3000);
  return { ctx, p };
}

const pronto = async (p) => {
  await p.waitForTimeout(600);
  for (let i = 0; i < 300; i++) { if (!(await p.evaluate(() => window.__cad.kernel().ocupado))) break; await p.waitForTimeout(150); }
  await p.waitForTimeout(500);
};

/** Esboço (retângulo no plano YZ), grupo Aeronave e a fuselagem pronta. */
const montar = (p, comAsa) => p.evaluate(async (comAsa) => {
  const m = await import("/src/model.ts"), a = await import("/src/aerofolios/asa.ts"), per = await import("/src/aerofolios/perfil.ts");
  const pontos = [[-40, -30], [40, -30], [40, 30], [-40, 30]].map(([x, y], i) => ({ id: `p${i}`, x, y }));
  const esboco = {
    id: "esb1", tipo: "esboco", nome: "Esboço1", suprimida: false, suporte: { tipo: "plano", plano: "YZ", deslocamento: 0 },
    pontos, geos: pontos.map((v, i) => ({ id: `l${i}`, tipo: "linha", p1: v.id, p2: `p${(i + 1) % 4}` })), restricoes: [],
  };
  const g = { ...m.novaFeature("aeronave", 1), id: "aer1" };
  const fus = { ...m.novaFeature("fuselagem", 1), id: "fus1", aeronave: "aer1" };
  const extras = [];
  if (comAsa) {
    const f = { ...m.novaFeature("asa", 1), id: "asa1", nome: "Asa 1", mesclar: false, aeronave: "aer1", papel: "asa" };
    const base = f.estacoes[0]; f.estacoes = [];
    for (const l of [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 400 }]) {
      f.estacoes.push({ ...base, id: a.idEstacao(f.estacoes), ...l }); a.usarPerfil(f, f.estacoes.length - 1, per.perfilNaca("2412"));
    }
    extras.push(f);
  }
  window.__cad.abrir({ ...m.documentoVazio(), features: [esboco, g, fus, ...extras] });
}, comAsa);

const volume = async (p) => parseFloat(((await p.locator("#st-volume").innerText().catch(() => "")) || "0").replace(/^\D+/, "").replace(/\./g, "").replace(",", ".")) || 0;
const fus = (p) => p.evaluate(() => window.__cad.doc().features.find((f) => f.id === "fus1"));

async function tablet(b) {
  const { ctx, p } = await abrir(b, "tablet", { width: 1280, height: 800 });
  await montar(p, false);
  await pronto(p);
  const painel = p.locator("#painel-comando");
  const item = (re) => p.locator("#painel-arvore li, #arvore li").filter({ hasText: re }).first();
  const captura = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/tablet-${nome}.png` }); };
  const v0 = await volume(p);
  ok("a fuselagem aparece com volume", v0 > 0, `${v0} cm³`);
  await captura("0-arvore");
  if (PASTA) await item(/Fuselagem1/).screenshot({ path: `${PASTA}/tablet-icone.png` });

  const aberto = async () => (await painel.isVisible()) && /Fuselagem/.test(await painel.innerText());
  const tocarDuas = async (x, y) => {
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(120);
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(900);
  };
  const okBtn = () => painel.locator('button[title^="OK"], button[aria-label^="OK"], .pc-ok, button:has-text("✓")').first();
  const xBtn = () => painel.locator('button[title^="Cancelar"], button[aria-label^="Cancelar"], .pc-cancelar, button:has-text("✕")').first();

  // ---------- duplo toque na árvore e na face ----------
  const li = await item(/Fuselagem1/).boundingBox();
  await tocarDuas(li.x + li.width * 0.5, li.y + li.height / 2);
  ok("duplo toque na árvore abre o painel", await aberto());
  await captura("1-painel");
  await xBtn().tap(); await pronto(p);
  ok("✕ fecha o painel", !(await painel.isVisible()));
  // uma face da fuselagem: procura na tela um ponto em que o toque acerte o corpo (a fuselagem fica no meio)
  await p.evaluate(() => window.__cad.viewport.enquadrar());
  await p.waitForTimeout(800);
  const pontos = await p.evaluate(() => {
    const v = window.__cad.viewport, r = document.querySelector("#viewport canvas, canvas").getBoundingClientRect(), l = [];
    for (let j = 3; j < 8; j++) for (let i = 3; i < 8; i++) {
      const x = r.left + (r.width * i) / 10, y = r.top + (r.height * j) / 10;
      if (v.picarEntidade(x, y, new Set(["face"]), 2)?.tipo === "face") l.push({ x, y });
    }
    return l;
  });
  ok("há face da peça sob a vista", pontos.length > 0);
  if (pontos.length) {
    const c = pontos[Math.floor(pontos.length / 2)];
    await tocarDuas(c.x, c.y);
    ok("duplo toque na face abre o painel", await aberto());
  }
  if (!(await aberto())) { const l2 = await item(/Fuselagem1/).boundingBox(); await tocarDuas(l2.x + l2.width / 2, l2.y + l2.height / 2); }

  // ---------- seção muda o sólido ----------
  const linhas = painel.locator(".fus-tabela tbody tr");
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first().locator("input").first();
  const digitar = async (rot, v) => { const i = campo(rot); await i.fill(String(v)); await i.dispatchEvent("change"); await pronto(p); };
  const botao = (nome) => painel.getByRole("button", { name: nome, exact: true });
  const erros = () => painel.locator(".prop-erro").allInnerTexts();
  const n0 = await linhas.count();
  await linhas.nth(2).tap(); await p.waitForTimeout(300);
  const h0 = Number((await campo("Altura").inputValue()).replace(",", "."));
  const va = await volume(p);
  await digitar("Altura", h0 + 60);
  const vb = await volume(p);
  ok("mudar a altura da seção muda o sólido", vb > va, `${va} → ${vb} cm³`);
  const tempo = await p.evaluate(() => window.__cad.kernel().ms);
  console.log(`     reconstrução: ${Math.round(tempo)} ms`);
  await captura("2-secao-maior");
  // − e + da seção
  await botao("Nova seção depois da escolhida").tap(); await pronto(p);
  ok("+ Seção entra na tabela", (await linhas.count()) === n0 + 1);
  await painel.getByRole("button", { name: /^Remover a seção/ }).tap(); await pronto(p);
  ok("Remover tira a seção", (await linhas.count()) === n0);
  // ↶ do painel / da barra
  const desfazer = () => p.locator('button[title^="Desfazer"]:visible').first().tap();
  await desfazer(); await pronto(p);
  ok("↶ desfaz a remoção com o painel aberto", (await linhas.count()) === n0 + 1 && (await aberto()), `${await linhas.count()} linhas`);
  await desfazer(); await pronto(p);
  ok("↶ desfaz a seção somada", (await linhas.count()) === n0 && (await aberto()));

  // ---------- recusa do motor, uma vez só ----------
  await linhas.nth(3).tap(); await p.waitForTimeout(300);
  const h3 = await campo("Altura").inputValue();
  await digitar("Altura", "0,05");
  let e = await erros();
  ok("altura 0,05 no meio: motivo do motor uma vez só", e.filter((t) => /pelo menos/.test(t)).length === 1 && e.length === 1, JSON.stringify(e));
  await campo("Altura").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await captura("3-recusa");
  await digitar("Altura", "0");
  e = await erros();
  ok("altura 0 no meio: só o aviso do painel", e.length === 1 && /Altura maior que zero|só a primeira/i.test(e[0]), JSON.stringify(e));
  await captura("4-altura-zero");
  await digitar("Altura", h3);
  ok("com a altura de volta, sem erro", !(await erros()).length && (await volume(p)) > 0, JSON.stringify(await erros()));

  // ---------- alvos ----------
  const pequenos = () => painel.evaluate((raiz) => [...raiz.querySelectorAll("button, select, input:not([type=checkbox]), .interruptor, .fus-tabela tbody tr")]
    .filter((el) => { const c = el.getBoundingClientRect(); return c.width && (c.height < 43.5 || (el.tagName === "BUTTON" && c.width < 43.5)); })
    .map((el) => { const c = el.getBoundingClientRect(); return `${el.tagName} "${(el.textContent || el.title).trim().slice(0, 20)}" ${Math.round(c.width)}x${Math.round(c.height)}`; }));
  let peq = await pequenos();
  ok("painel da Fuselagem: alvos ≥ 44 px", !peq.length, peq.slice(0, 6).join("; "));

  // ---------- ✓ guarda ----------
  await digitar("Altura", Number(h3.replace(",", ".")) + 10);
  await okBtn().tap(); await pronto(p);
  ok("✓ fecha e guarda", !(await painel.isVisible()) && (await fus(p)).secoes[3].altura === Number(h3.replace(",", ".")) + 10);
  const reabrir = async () => { const l = await item(/Fuselagem1/).boundingBox(); await tocarDuas(l.x + l.width * 0.5, l.y + l.height / 2); };
  await reabrir();
  const antes = JSON.stringify(await fus(p));
  await linhas.nth(2).tap();
  await digitar("Largura", "150");
  await xBtn().tap(); await pronto(p);
  ok("✕ desfaz o que foi mudado", JSON.stringify(await fus(p)) === antes);

  // ---------- extrusão ----------
  await reabrir();
  const modo = painel.locator("select").first();
  await modo.selectOption("extrusao"); await pronto(p);
  await captura("5-extrusao-sem-esboco");
  await okBtn().tap(); await p.waitForTimeout(500);
  ok("✓ sem esboço avisa e não fecha", (await aberto()) && /escolha o esboço/i.test(await p.locator("body").innerText()));
  await painel.locator(".asa-perfil button, button:has-text('sboço')").first().tap(); await p.waitForTimeout(500);
  const dlg = p.locator(".dialogo-esbocos");
  ok("o diálogo lista o esboço", (await dlg.isVisible()) && /Esboço1/.test(await dlg.innerText()));
  const alvos = await dlg.locator("button").evaluateAll((l) => l.map((x) => Math.round(x.getBoundingClientRect().height)));
  ok("diálogo: alvos ≥ 44 px", alvos.every((h) => h >= 44), alvos.join(","));
  await captura("6-dialogo");
  await dlg.locator("button", { hasText: "Esboço1" }).tap(); await pronto(p);
  ok("esboço escolhido gera o sólido", (await fus(p)).esboco === "esb1" && (await volume(p)) > 0 && !(await erros()).length, `${await volume(p)} cm³ ${JSON.stringify(await erros())}`);
  peq = await pequenos();
  ok("extrusão: alvos ≥ 44 px", !peq.length, peq.slice(0, 6).join("; "));
  await captura("7-extrusao");
  await okBtn().tap(); await pronto(p);
  ok("✓ da extrusão fecha", !(await painel.isVisible()) && (await fus(p)).modo === "extrusao");

  // ---------- revolução ----------
  await reabrir();
  await modo.selectOption("revolucao"); await pronto(p);
  await captura("8-revolucao-sem-perfil");
  await okBtn().tap(); await p.waitForTimeout(500);
  ok("✓ sem perfil avisa e não fecha", (await aberto()) && /escolha um perfil/i.test(await p.locator("body").innerText()));
  const f = await fus(p);
  console.log("     revolução:", f.comprimento, f.diametro, f.perfil?.nome);
  await painel.locator(".asa-perfil button").first().tap(); await p.waitForTimeout(800);
  await captura("9-escolha-perfil");
  const naca = await p.locator(".pf-linha", { hasText: "NACA 0012" }).first().boundingBox();
  await tocarDuas(naca.x + naca.width / 2, naca.y + naca.height / 2);
  await pronto(p);
  ok("revolução com perfil simétrico gera o sólido", /0012/.test((await fus(p)).perfil?.nome ?? "") && (await volume(p)) > 0 && !(await erros()).length, `${(await fus(p)).perfil?.nome} ${await volume(p)} cm³ ${JSON.stringify(await erros())}`);
  peq = await pequenos();
  ok("revolução: alvos ≥ 44 px", !peq.length, peq.slice(0, 6).join("; "));
  await captura("10-revolucao");
  await okBtn().tap(); await pronto(p);
  ok("✓ da revolução fecha", !(await painel.isVisible()) && (await fus(p)).modo === "revolucao");

  // ---------- − e + da Asa ----------
  await montar(p, true);
  await pronto(p);
  const la = await item(/Asa 1/).boundingBox();
  await tocarDuas(la.x + la.width * 0.5, la.y + la.height / 2);
  const num = await painel.locator(".num button").evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().width).map((x) => { const c = x.getBoundingClientRect(); return [Math.round(c.width), Math.round(c.height)]; }));
  ok("Asa: − e + ≥ 44 px", num.length > 0 && num.every(([w, h]) => w >= 44 && h >= 44), `${num.length} botões, menor ${Math.min(...num.map((n) => Math.min(...n)))}`);
  await captura("11-asa");
  await ctx.close();
}

async function celular(b) {
  const { ctx, p } = await abrir(b, "celular", { width: 390, height: 844 });
  await montar(p, false);
  await pronto(p);
  // no celular a árvore é uma gaveta
  const li = p.locator("#painel-arvore li, #arvore li").filter({ hasText: /Fuselagem1/ }).first();
  await p.locator("#btn-lateral").tap();
  await p.waitForTimeout(800);
  const c = await li.boundingBox();
  await p.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2);
  await p.waitForTimeout(120);
  await p.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2);
  await p.waitForTimeout(900);
  const painel = p.locator("#painel-comando");
  ok("[celular] duplo toque na árvore abre o painel", (await painel.isVisible()) && /Fuselagem/.test(await painel.innerText()));
  if (PASTA) await p.screenshot({ path: `${PASTA}/celular-1-painel.png` });
  const r = await painel.evaluate((raiz) => {
    const borda = raiz.getBoundingClientRect().right;
    return {
      pequenos: [...raiz.querySelectorAll("button, select, input:not([type=checkbox]), .fus-tabela tbody tr")]
        .filter((el) => { const c = el.getBoundingClientRect(); return c.width && (c.height < 43.5 || (el.tagName === "BUTTON" && c.width < 43.5)); })
        .map((el) => `${el.tagName} ${(el.textContent || el.title).trim().slice(0, 20)} ${Math.round(el.getBoundingClientRect().height)}`),
      sobra: Math.floor(Math.max(0, ...[...raiz.querySelectorAll("*")].filter((e) => !e.closest(".pc-cabecalho") && e.getClientRects().length).map((e) => e.getBoundingClientRect().right - borda))),
    };
  });
  ok("[celular] alvos ≥ 44 px", !r.pequenos.length, r.pequenos.slice(0, 6).join("; "));
  ok("[celular] sem rolagem lateral", r.sobra <= 0, `+${r.sobra}`);
  await painel.locator(".fus-tabela").evaluate((el) => el.scrollIntoView({ block: "center" }));
  if (PASTA) await p.screenshot({ path: `${PASTA}/celular-2-tabela.png` });
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const rodada of [tablet, celular]) {
    try { await rodada(b); } catch (e) { ok(`roteiro parou: ${e.message.split("\n").slice(0, 3).join(" | ")}`, false); }
  }
  await b.close();
  console.log(falhas ? `${falhas} FALHA(S) de ${total}` : `Tudo certo (${total}).`);
  process.exit(falhas ? 1 : 0);
})();
