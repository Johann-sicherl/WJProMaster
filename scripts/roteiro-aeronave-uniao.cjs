// Roteiro da tela da união e do arraste da Aeronave no app real (A8c e A12, docs/funcional/aeronave.md), no tablet
// (1280×800, caneta e dedo), no celular (390×844) e no computador (mouse): arrastar fuselagem, asa e asa com winglet,
// um ↶ por arraste, eixo preso por variável, exportar unindo e sem contato, massa com aviso, "Unir as partes" mantida
// ao reabrir e o curso livre da asa guiada por curvas.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-aeronave-uniao.cjs [pasta-das-capturas]   (SO=tablet|celular|computador)
const { chromium } = require("playwright");
const URL_CAD = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };

async function abrir(b, dispositivo, viewport) {
  const toque = dispositivo !== "computador";
  const ctx = await b.newContext({ viewport, hasTouch: toque, isMobile: toque, acceptDownloads: true, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on("pageerror", (e) => ok(`[${dispositivo}] erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && ok(`[${dispositivo}] erro no console: ${m.text().slice(0, 200)}`, false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, dispositivo);
  await p.goto(`${URL_CAD}#novo`);
  await p.waitForTimeout(3000);
  const c = comandos(p, toque);
  await c.pronto();
  c.cdp = await ctx.newCDPSession(p);
  return { ctx, p, c };
}

function comandos(p, toque) {
  const painel = p.locator("#painel-comando");
  const pronto = async () => {
    await p.waitForTimeout(600);
    for (let i = 0; i < 600; i++) { if (!(await p.evaluate(() => window.__cad.kernel().ocupado))) break; await p.waitForTimeout(150); }
    await p.waitForTimeout(400);
  };
  const tocar = async (l) => { await l.scrollIntoViewIfNeeded(); await (toque ? l.tap() : l.click()); await pronto(); };
  const campo = (rot) => painel.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first();
  const caixa = (titulo) => painel.locator(".pc-caixa").filter({ has: p.locator(".pc-caixa-titulo", { hasText: titulo }) }).first();
  return {
    pronto, painel, tocar, campo, caixa,
    botao: (nome) => tocar(painel.getByRole("button", { name: nome, exact: true }).first()),
    ok: () => tocar(painel.locator(".pc-ok")),
    desfazer: () => tocar(p.locator("#btn-desfazer")),
    digitar: async (rot, v, onde = painel) => { const i = onde.locator("label.campo", { hasText: new RegExp(`^\\s*${rot}`) }).first().locator("input").first(); await i.scrollIntoViewIfNeeded(); await i.fill(String(v)); await i.dispatchEvent("change"); await pronto(); },
    valor: (rot) => campo(rot).locator("input").first().inputValue(),
    abrirCaixa: async (titulo) => {
      const t = caixa(titulo).locator(".pc-caixa-titulo");
      await t.scrollIntoViewIfNeeded();
      if ((await t.innerText()).includes("▸")) await tocar(t);
    },
    titulo: async () => ((await painel.isVisible()) ? (await painel.locator(".pc-titulo").innerText()) : ""),
    aba: (nome) => tocar(p.getByRole("tab", { name: nome }).first()),
    comando: (nome) => tocar(p.locator("#faixa-comandos button", { hasText: new RegExp(`${nome}$`) }).first()),
    escolherParte: (nome) => tocar(painel.getByRole("button", { name: `Escolher ${nome} (posição)`, exact: true })),
    abrirParte: (nome) => tocar(painel.locator(".aer-nome", { hasText: new RegExp(`^${nome}$`) }).first()),
  };
}

const doc = (p) => p.evaluate(() => window.__cad.doc());
const volume = async (p) => parseFloat(((await p.locator("#st-volume").innerText().catch(() => "")) || "0").replace(/^\D+/, "").replace(/\./g, "").replace(",", ".")) || 0;
const parte = async (p, id) => (await doc(p)).features.find((f) => f.id === id);
const aviso = (p) => p.evaluate(() => { const a = document.getElementById("aviso"); return a.hidden ? "" : a.textContent; });
const esconderAviso = (p) => p.evaluate(() => (document.getElementById("aviso").hidden = true));

async function criarAeronave(c) {
  await c.aba("Toolbox");
  await c.comando("Aeronave");
  await c.botao("Criar as partes do ponto de partida");
}

const idDe = async (p, tipo, papel) => (await doc(p)).features.find((f) => f.tipo === tipo && (!papel || f.papel === papel))?.id;

async function vista(c, p, v) {
  await p.waitForTimeout(1200); // a inércia do giro anterior acaba antes de pôr a vista de frente
  await p.evaluate((v) => { window.__cad.viewport.definirVista(v, false); window.__cad.viewport.enquadrar(false); }, v);
  await p.waitForTimeout(600);
}

/** Ponto da tela sobre uma face da parte (não a cópia espelhada), o mais longe do meio, sem nada por cima. */
const naParte = (p, id) => p.evaluate((id) => {
  const v = window.__cad.viewport;
  v.atualizarCamera();
  const faces = v.topologia.faces.map((f, i) => (f.nome?.startsWith(`${id}:`) && !/[ME]$/.test(f.nome) ? i : -1)).filter((i) => i >= 0);
  const f = new Set(faces), cv = v.canvas(), r = cv.getBoundingClientRect();
  const meio = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  // `mundoParaTela` é relativo ao canvas
  const pontos = faces.map((i) => v.centroFaces([i])).filter(Boolean).map((c) => v.mundoParaTela(c)).map((t) => ({ x: r.left + t.x, y: r.top + t.y }));
  pontos.sort((a, b) => Math.hypot(b.x - meio.x, b.y - meio.y) - Math.hypot(a.x - meio.x, a.y - meio.y));
  for (const c of pontos)
    for (let raio = 0; raio <= 24; raio += 3) for (let k = 0; k < (raio ? 8 : 1); k++) {
      const q = { x: Math.round(c.x + raio * Math.cos((k * Math.PI) / 4)), y: Math.round(c.y + raio * Math.sin((k * Math.PI) / 4)) };
      if (q.x > r.left + 20 && q.x < r.right - 80 && q.y > r.top + 20 && q.y < r.bottom - 80 && document.elementFromPoint(q.x, q.y) === cv && f.has(v.faceSob(q.x, q.y))) return q;
    }
  return null;
}, id);

/** Arrasta com o ponteiro pedido (`pen` | `mouse`) pelo CDP; devolve a leitura de posição vista no meio do caminho. */
async function arrastar(c, p, a, dx, dy, pointerType = "pen") {
  const ev = (type, x, y) => c.cdp.send("Input.dispatchMouseEvent", { type, x, y, pointerType, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await ev("mousePressed", a.x, a.y);
  for (let i = 1; i <= 8; i++) await ev("mouseMoved", a.x + (dx * i) / 8, a.y + (dy * i) / 8);
  await p.waitForTimeout(150);
  const leitura = await p.evaluate(() => document.querySelector(".arraste-aer-leitura:not([hidden])")?.textContent ?? null);
  await ev("mouseReleased", a.x + dx, a.y + dy);
  await c.pronto();
  return leitura;
}

async function dedo(c, p, a, dx, dy) {
  const ev = (type, x, y) => c.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 3 }] });
  await ev("touchStart", a.x, a.y);
  for (let i = 1; i <= 8; i++) await ev("touchMove", a.x + (dx * i) / 8, a.y + (dy * i) / 8);
  await ev("touchEnd");
  await c.pronto();
}

const xyz = (f) => ({ x: f.pose?.x ?? 0, y: f.pose?.y ?? 0, z: f.pose?.z ?? 0 });
const igual = (a, b) => JSON.stringify(xyz(a)) === JSON.stringify(xyz(b));

/** Exporta pelo botão Exportar, "No dispositivo": devolve o download, o tempo e o texto de espera. */
async function exportar(c, p, tipo) {
  await c.tocar(p.locator('button.btn-ic[data-acao="exportar"]'));
  await p.locator("select[data-filtro]").selectOption(tipo);
  const baixou = p.waitForEvent("download", { timeout: 180000 });
  const t0 = Date.now();
  await p.locator('button[data-a="disp"]').tap();
  await p.waitForTimeout(150);
  const espera = await aviso(p);
  const d = await baixou;
  await c.pronto();
  const dados = require("node:fs").readFileSync(await d.path());
  return { nome: d.suggestedFilename(), inicio: dados.subarray(0, 12).toString("latin1"), tamanho: dados.length, s: (Date.now() - t0) / 1000, espera };
}

const janela = async (p) => ((await p.locator("#janela").isVisible()) ? await p.locator("#janela").innerText() : "");
const fecharJanela = (p) => p.evaluate(() => (document.getElementById("janela").hidden = true));

async function massa(c, p) {
  await c.aba("Avaliar");
  await c.comando("Massa");
  await p.locator("#janela").waitFor({ state: "visible", timeout: 180000 });
  return janela(p);
}

async function tablet(b) {
  const { ctx, p, c } = await abrir(b, "tablet", { width: 1280, height: 800 });
  const captura = async (nome) => { if (PASTA) await p.screenshot({ path: `${PASTA}/tablet-${nome}.png` }); };
  await criarAeronave(c);
  const asa = await idDe(p, "asa", "asa"), fus = await idDe(p, "fuselagem"), grupo = await idDe(p, "aeronave");

  // ---------- arraste: caneta move, dedo gira ----------
  await c.escolherParte("Asa");
  await vista(c, p, "superior");
  let a0 = await parte(p, asa);
  let q = await naParte(p, asa);
  ok("há um ponto da asa à vista", !!q);
  const leitura = await arrastar(c, p, q, 60, 0);
  let a1 = await parte(p, asa);
  ok("caneta arrasta a asa e a pose fica gravada", !igual(a0, a1), `${JSON.stringify(xyz(a0))} → ${JSON.stringify(xyz(a1))}`);
  ok("leitura X · Y · Z durante o arraste", !!leitura && /X .*Y .*Z /.test(leitura), leitura);
  const campos = await Promise.all(["X ", "Y ", "Z "].map((r) => c.valor(r)));
  ok("os campos de posição mostram o valor novo", campos.every((v, i) => Math.abs(Number(v.replace(",", ".")) - Object.values(xyz(a1))[i]) < 0.01), campos.join(" | "));
  await captura("1-asa-arrastada");
  await c.desfazer();
  ok("um ↶ desfaz o arraste inteiro, com o painel aberto", igual(await parte(p, asa), a0) && (await c.titulo()) === "Aeronave");

  q = await naParte(p, asa);
  const camera = () => p.evaluate(() => JSON.stringify(window.__cad.viewport.eixosCamera()));
  const cam0 = await camera();
  await dedo(c, p, q, 110, 70);
  ok("dedo sobre a parte gira a vista e não move (o dedo só navega)", igual(await parte(p, asa), a0) && (await camera()) !== cam0);

  // vista inclinada: uma seta por eixo, com a caneta
  await vista(c, p, "iso");
  const setas = p.locator(".arraste-aer-seta:visible");
  const n = await setas.count();
  const tam = await setas.evaluateAll((l) => l.map((e) => Math.min(e.offsetWidth, e.offsetHeight)));
  ok("vista inclinada: setas de eixo com 44 px ou mais", n >= 2 && tam.every((t) => t >= 44), `${n} setas, ${tam.join()}`);
  await captura("2-setas");

  // ---------- fuselagem ----------
  await c.escolherParte("Fuselagem");
  await vista(c, p, "frontal");
  const lado = await p.evaluate(() => Math.abs(window.__cad.viewport.eixosCamera().dir[0]));
  await vista(c, p, lado > 0.9 ? "superior" : "frontal");
  const f0 = await parte(p, fus);
  q = await naParte(p, fus);
  ok("há um ponto da fuselagem à vista", !!q);
  if (q) await arrastar(c, p, q, 0, -50);
  const f1 = await parte(p, fus);
  ok("caneta arrasta a fuselagem", !igual(f0, f1), `${JSON.stringify(xyz(f0))} → ${JSON.stringify(xyz(f1))}`);
  await captura("3-fuselagem-arrastada");
  await c.desfazer();
  ok("↶ devolve a fuselagem", igual(await parte(p, fus), f0));

  // ---------- eixo preso por variável ----------
  await c.escolherParte("Asa");
  await p.evaluate(() => { const d = window.__cad.doc(); d.variaveis = [...(d.variaveis ?? []), { nome: "PosAsa", expr: String(d.features.find((f) => f.tipo === "asa" && f.papel === "asa").pose.x) }]; });
  await c.digitar("X ", "=PosAsa");
  await vista(c, p, "superior");
  a0 = await parte(p, asa);
  const eixoX = await p.evaluate(() => { const v = window.__cad.viewport, a = v.mundoParaTela([0, 0, 0]), b = v.mundoParaTela([100, 0, 0]); return Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? "h" : "v"; });
  await esconderAviso(p);
  q = await naParte(p, asa);
  await arrastar(c, p, q, eixoX === "h" ? 60 : 0, eixoX === "h" ? 0 : 60);
  const av = await aviso(p);
  a1 = await parte(p, asa);
  ok("eixo preso não anda", xyz(a1).x === xyz(a0).x, `${xyz(a0).x} → ${xyz(a1).x}`);
  ok("e avisa o motivo", /X de Asa/.test(av) && /PosAsa/.test(av), av);
  await captura("4-preso");
  await c.desfazer(); // tira a expressão

  // ---------- asa com winglet ----------
  await c.abrirParte("Asa");
  await c.abrirCaixa("Winglet");
  await c.tocar(c.caixa("Winglet").locator('.asa-formas button[data-forma="inclinado"]'));
  await c.ok();
  ok("winglet na asa da aeronave", (await parte(p, asa)).winglet?.forma === "inclinado" && (await c.titulo()) === "Aeronave");
  await c.escolherParte("Asa");
  await vista(c, p, "superior");
  a0 = await parte(p, asa);
  q = await naParte(p, asa);
  await arrastar(c, p, q, 0, 50);
  a1 = await parte(p, asa);
  ok("caneta arrasta a asa com winglet", !igual(a0, a1), `${JSON.stringify(xyz(a0))} → ${JSON.stringify(xyz(a1))}`);
  await vista(c, p, "iso");
  await captura("5-winglet-arrastada");
  await c.desfazer();
  ok("↶ devolve a asa com winglet", igual(await parte(p, asa), a0) && (await parte(p, asa)).winglet?.forma === "inclinado");

  // ---------- Unir as partes: os dois valores ----------
  const rotulo = await c.campo("Unir as partes").locator("select").inputValue();
  ok("Unir as partes começa em ao exportar", rotulo === "aoExportar", rotulo);
  const separado = await volume(p);
  await c.tocar(c.painel.locator(".pc-ok"));

  // ---------- exportar e massa com a aeronave que une ----------
  const e1 = await exportar(c, p, "step");
  ok("exporta STEP da aeronave que une", e1.inicio.startsWith("ISO-10303") && e1.tamanho > 10000, `${e1.nome}, ${e1.tamanho} B, ${e1.s.toFixed(1)} s`);
  ok("mostra que está trabalhando", /unindo as partes/.test(e1.espera), e1.espera);
  ok("sem janela de aviso quando une", !(await janela(p)), await janela(p));
  const m1 = await massa(c, p);
  ok("massa diz que as partes estão unidas, sem aviso", /unidas num corpo só/.test(m1) && !/não un/i.test(m1), m1.slice(0, 160).replace(/\n/g, " | "));
  await captura("6-massa-unida");
  await fecharJanela(p);

  // ---------- sempre: une a cada reconstrução, e o valor fica ao reabrir ----------
  const item = p.locator("#arvore li .item-texto strong", { hasText: /^Aeronave1/ }).first();
  const abrirGrupo = async () => { await item.tap(); await item.tap(); await c.pronto(); };
  await abrirGrupo();
  await c.campo("Unir as partes").locator("select").selectOption("sempre");
  await c.pronto();
  const junto = await volume(p);
  ok("Sempre: a tela mostra o corpo unido (volume menor que a soma)", (await parte(p, grupo)).unir === "sempre" && junto > 0 && junto < separado, `${separado} → ${junto} cm³`);
  ok("texto curto explica a diferença", /mais lenta/.test(await c.caixa("União").innerText()));
  await c.caixa("União").scrollIntoViewIfNeeded();
  await captura("7-sempre");
  await c.ok();
  const salvo = await p.evaluate(() => JSON.stringify(window.__cad.doc()));
  await p.evaluate((s) => window.__cad.abrir(JSON.parse(s)), salvo);
  await c.pronto();
  await abrirGrupo();
  ok("reaberto: Unir as partes continua em Sempre", (await c.campo("Unir as partes").locator("select").inputValue()) === "sempre");
  await c.escolherParte("Asa");
  await vista(c, p, "superior");
  a0 = await parte(p, asa);
  q = await naParte(p, asa);
  if (q) await arrastar(c, p, q, 40, 0);
  ok("Sempre: a asa unida também se arrasta, e a união é refeita", !!q && !igual(a0, await parte(p, asa)), JSON.stringify(xyz(await parte(p, asa))));
  await captura("7b-sempre-arrastada");
  await c.desfazer();
  ok("Sempre: ↶ devolve a asa unida", igual(await parte(p, asa), a0));

  // ---------- parte sem contato ----------
  await c.campo("Unir as partes").locator("select").selectOption("aoExportar");
  await c.pronto();
  await c.escolherParte("Asa");
  await c.digitar("Y ", 700);
  await c.ok();
  const e2 = await exportar(c, p, "stl");
  const j = await janela(p);
  ok("sem contato: o arquivo sai mesmo assim", e2.tamanho > 1000, `${e2.tamanho} B, ${e2.s.toFixed(1)} s`);
  ok("sem contato: janela com o aviso", /Exportado com aviso/.test(j) && j.length > 60, j.replace(/\n/g, " | ").slice(0, 300));
  await captura("8-exportado-com-aviso");
  await fecharJanela(p);
  const m2 = await massa(c, p);
  ok("massa com aviso", !/unidas num corpo só/.test(m2) && /Aeronave1:/.test(m2), m2.replace(/\n/g, " | ").slice(0, 300));
  await captura("9-massa-aviso");
  await fecharJanela(p);
  await abrirGrupo();
  await c.campo("Unir as partes").locator("select").selectOption("sempre");
  await c.pronto();
  const au = c.caixa("União").locator(".aer-aviso-uniao");
  ok("Sempre sem contato: o painel diz o motivo", (await au.isVisible()) && (await au.innerText()).length > 20, (await au.isVisible()) ? await au.innerText() : "escondido");
  await au.scrollIntoViewIfNeeded().catch(() => {});
  await captura("10-aviso-no-painel");
  const menores = await p.evaluate(() => [...document.querySelectorAll("#painel-comando button, #painel-comando select, #painel-comando input:not([type=checkbox])")]
    .filter((e) => e.offsetParent && !e.disabled).map((e) => [(e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30), e.getBoundingClientRect()])
    .filter(([, r]) => r.width > 0 && Math.min(r.width, r.height) < 44).map(([t, r]) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`));
  ok("alvos do painel ≥ 44 px", !menores.length, menores.join(", "));
  await c.ok();

  // ---------- asa guiada por curvas: curso livre ----------
  await p.evaluate(async () => {
    const m = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const esb = (n, nome, plano, pts) => {
      const e = m.novoEsboco(n, { tipo: "plano", plano, deslocamento: 0 });
      e.nome = nome;
      op.spline(e, pts.map(([x, y]) => op.ponto(e, { x, y })));
      return e;
    };
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Asa por curvas", features: [
      esb(1, "Ataque", "XZ", [[0, 0], [8, -200], [40, -400], [110, -560], [170, -620]]),
      esb(2, "Fuga", "XZ", [[220, 0], [222, -200], [220, -400], [208, -560], [190, -620]]),
      esb(3, "Diedro", "YZ", [[0, 0], [-200, 6], [-400, 30], [-620, 95]]),
    ] });
  });
  await c.pronto();
  await c.aba("Toolbox");
  await c.tocar(p.locator('#faixa-comandos button[aria-label="Aeronave: outras opções"]'));
  await c.tocar(p.locator(".popover button", { hasText: /^\s*Asa\s*$/ }));
  const curvas = c.painel.locator(".pc-caixa", { hasText: "Guiar por curvas" });
  await curvas.locator(".pc-caixa-titulo input").scrollIntoViewIfNeeded();
  await curvas.locator(".pc-caixa-titulo input").tap();
  await c.pronto();
  for (const nome of ["Ataque", "Fuga", "Diedro"]) {
    if (await p.locator("#arvore-mini").isHidden()) await p.locator("#btn-arvore-flutuante").tap();
    await p.locator("#arvore-mini li", { hasText: nome }).first().tap();
    await c.pronto();
  }
  if (await p.locator("#arvore-mini").isVisible()) await p.locator("#btn-arvore-flutuante").tap();
  await c.abrirCaixa("Superfícies móveis");
  await c.tocar(c.caixa("Superfícies móveis").locator(".asa-sup-mais").getByText("+ Flap", { exact: true }));
  const flap = c.caixa("Flap 1");
  await c.digitar("Fim na envergadura", 180, flap); // trecho sem mudança de forma nas curvas
  const texto = async () => (await flap.innerText()).replace(/\n/g, " | ");
  ok("asa guiada por curvas: curso livre vindo da reconstrução", /Gira sem encostar de [-−]?\d+° a [-−]?\d+°/.test(await texto()), (await texto()).slice(-500));
  await flap.locator("[data-sup][data-campo=curso]").scrollIntoViewIfNeeded();
  await captura("11-curso-curvas");
  await ctx.close();
}

async function celular(b) {
  const { ctx, p, c } = await abrir(b, "celular", { width: 390, height: 844 });
  await criarAeronave(c);
  const asa = await idDe(p, "asa", "asa");
  await c.escolherParte("Asa");
  await c.caixa("União").scrollIntoViewIfNeeded();
  ok("[celular] opção Unir as partes no painel", await c.campo("Unir as partes").locator("select").isVisible());
  if (PASTA) await p.screenshot({ path: `${PASTA}/celular-1-uniao.png` });
  await p.locator("#btn-lateral").tap(); // recolhe a gaveta: o modelo fica livre
  await c.pronto();
  await vista(c, p, "superior");
  const a0 = await parte(p, asa);
  const q = await naParte(p, asa);
  if (q) await arrastar(c, p, q, 30, 0);
  ok("[celular] caneta arrasta a asa", !!q && !igual(a0, await parte(p, asa)), q ? "" : "sem ponto à vista");
  if (PASTA) await p.screenshot({ path: `${PASTA}/celular-2-arraste.png` });
  await ctx.close();
}

async function computador(b) {
  const { ctx, p, c } = await abrir(b, "computador", { width: 1366, height: 768 });
  await criarAeronave(c);
  const asa = await idDe(p, "asa", "asa");
  await c.escolherParte("Asa");
  await vista(c, p, "superior");
  const a0 = await parte(p, asa);
  const q = await naParte(p, asa);
  if (q) await arrastar(c, p, q, 60, 0, "mouse");
  ok("[computador] mouse arrasta a asa", !!q && !igual(a0, await parte(p, asa)));
  await p.keyboard.press("Control+z");
  await c.pronto();
  ok("[computador] um Ctrl+Z desfaz o arraste", igual(await parte(p, asa), a0));
  await c.ok();
  ok("[computador] ✓ fecha o painel e as setas somem", !(await c.painel.isVisible()) && (await p.locator(".arraste-aer").count()) === 0);
  if (PASTA) await p.screenshot({ path: `${PASTA}/computador.png` });
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const todos = { tablet, celular, computador };
  for (const f of process.env.SO ? [todos[process.env.SO]] : Object.values(todos)) {
    try { await f(b); } catch (e) {
      if (PASTA) for (const pg of b.contexts().flatMap((x) => x.pages())) await pg.screenshot({ path: `${PASTA}/falha-${f.name}.png` }).catch(() => {}); ok(`[${f.name}] roteiro parou: ${e.message.split("\n").slice(0, 4).join(" ")}`, false); }
  }
  await b.close();
  console.log(`\n${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
})();
