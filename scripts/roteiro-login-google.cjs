// Roteiro de interface (06/12/2026): "Conectar agora" e o login do Google quando a renovação silenciosa
// falha. Google simulado (sem credencial real): a janela com `prompt: none` fecha em branco
// (popup_closed) ou devolve interaction_required; só a escolha de conta interativa conecta.
// Confere, no computador (1440×900, mouse) e no tablet (1280×800, toque):
// 1) o primeiro toque tenta a renovação silenciosa (none) e, ao falhar, a faixa mostra o MOTIVO;
// 2) a renovação automática para (não repete em laço);
// 3) "Conectar agora" abre a escolha de conta (prompt select_account, nunca none), mesmo com trava presa
//    de outra janela, e a faixa conecta;
// 4) o registro "Login do Google" guarda cada tentativa e o erro.
// Uso: pnpm dev --port 5199 e depois  node scripts/roteiro-login-google.cjs
const { chromium } = require("playwright");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const falhas = [];
const conferir = (ok, texto) => {
  console.log(`${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) falhas.push(texto);
};

const GOOGLE_FALSO = () => {
  window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: (r) => {
    const reg = JSON.parse(localStorage.getItem("teste:pedidos") ?? "[]");
    reg.push({ prompt: r?.prompt, hint: r?.login_hint ?? o.login_hint });
    localStorage.setItem("teste:pedidos", JSON.stringify(reg));
    const falha = localStorage.getItem("teste:falha") ?? "popup_closed";
    if (r?.prompt === "none") {
      if (falha === "interaction_required") return setTimeout(() => o.callback({ error: "interaction_required" }), 300);
      return setTimeout(() => o.error_callback?.({ type: "popup_closed" }), 300); // janela em branco que fecha sozinha
    }
    setTimeout(() => o.callback({ access_token: "novo", expires_in: 3600 }), 400);
  } }) } } };
};

async function responder(r) {
  const u = r.request().url();
  const m = r.request().method();
  const j = (o) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
  if (m === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  if (/about/.test(u)) return j({ user: { emailAddress: "johann@teste.com" } });
  if (m === "GET") return j({ files: [] });
  return j({ id: "id" + Math.random().toString(36).slice(2, 8) });
}

async function cenario(b, nome, opcoes, falha) {
  const ctx = await b.newContext(opcoes);
  await ctx.addInitScript(([falha]) => {
    if (!sessionStorage.getItem("teste:iniciado")) {
      sessionStorage.setItem("teste:iniciado", "1");
      localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
      localStorage.setItem("wjgoogle:autorizado", "1");
      localStorage.setItem("wjgoogle:conta", "johann@teste.com");
      localStorage.setItem("wjgoogle:acesso", JSON.stringify({ token: "velho", expira: Date.now() - 1000 })); // vencido
      localStorage.setItem("teste:falha", falha);
      // trava presa de outra janela (janela fechada no meio do pedido)
      localStorage.setItem("wjgoogle:trava", JSON.stringify({ dono: "fantasma", ate: Date.now() + 40000 }));
    }
  }, [falha]);
  await ctx.addInitScript(GOOGLE_FALSO);
  await ctx.route(/googleapis\.com|accounts\.google\.com/, responder);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log(`erro na página (${nome}):`, e.message));
  await p.goto(BASE);
  const faixa = p.locator(".wjc-faixa");
  await faixa.waitFor({ timeout: 15000 });
  conferir(await p.locator(".wjc-faixa [data-s]").isVisible(), `${nome}: faixa com "Conectar agora" (acesso vencido)`);
  const pedidos = () => p.evaluate(() => JSON.parse(localStorage.getItem("teste:pedidos") ?? "[]"));

  // 1) primeiro toque: renovação silenciosa (a trava de outra janela expirou? ainda vale → pode ser evitada)
  await p.evaluate(() => localStorage.removeItem("wjgoogle:trava"));
  await p.keyboard.press("Shift");
  await p.waitForFunction(() => localStorage.getItem("wjgoogle:erro"), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(800); // a faixa se redesenha
  let ps = await pedidos();
  conferir(ps.length === 1 && ps[0].prompt === "none", `${nome}: 1º toque tenta a renovação silenciosa (prompt none) — ${JSON.stringify(ps)}`);
  const texto1 = await faixa.innerText();
  conferir(/Google/.test(texto1) && /Conectar agora/.test(texto1), `${nome}: faixa continua pedindo "Conectar agora"`);
  const esperado = falha === "interaction_required" ? /pediu para entrar de novo/ : /fechada|não respondeu/;
  conferir(esperado.test(texto1), `${nome}: faixa mostra o motivo — "${(texto1.match(/⚠ [^\n]*/) ?? [""])[0]}"`);
  // 2) nada de laço: outro toque 10 min depois não repete a silenciosa
  await p.evaluate(() => localStorage.removeItem("wjgoogle:ultimaAuto"));
  await p.keyboard.press("Shift");
  await p.waitForTimeout(1500);
  ps = await pedidos();
  conferir(ps.length === 1, `${nome}: renovação automática parou depois da falha (${ps.length} pedido)`);

  // 3) "Conectar agora" com trava presa de outra janela
  await p.evaluate(() => localStorage.setItem("wjgoogle:trava", JSON.stringify({ dono: "fantasma", ate: Date.now() + 40000 })));
  if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}/${nome.replace("/", "-")}.png` });
  const botao = p.locator(".wjc-faixa [data-s]");
  if (opcoes.hasTouch) await botao.tap();
  else await botao.click();
  conferir(/Conectando/.test(await botao.innerText().catch(() => "Conectando")), `${nome}: botão vira "Conectando…"`);
  await p.waitForTimeout(3500);
  ps = await pedidos();
  const ultimo = ps[ps.length - 1];
  conferir(ps.length === 2 && ultimo.prompt === "select_account" && ultimo.hint === "johann@teste.com", `${nome}: Conectar agora abre a escolha de conta (select_account, nunca none) apesar da trava — ${JSON.stringify(ultimo)}`);
  const conectado = await p.evaluate(() => JSON.parse(localStorage.getItem("wjgoogle:acesso") ?? "{}").token === "novo");
  conferir(conectado, `${nome}: token novo gravado`);
  await p.waitForTimeout(1500);
  const sumiu = (await p.locator(".wjc-faixa [data-s]").count()) === 0;
  conferir(sumiu, `${nome}: faixa já sem "Conectar agora"`);
  // 4) registro
  const reg = await p.evaluate(() => JSON.parse(localStorage.getItem("wjgoogle:aberturas") ?? "[]"));
  conferir(reg.length === 2 && reg[1].resultado === "recusado" && !!reg[1].erro && reg[0].resultado === "ok" && reg[0].explicito === true && reg[0].modo === "select_account", `${nome}: registro com a falha (${reg[1]?.erro}) e a conexão explícita — ${reg.length} entradas`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const falha of ["popup_closed", "interaction_required"]) {
    await cenario(b, `computador/${falha}`, { viewport: { width: 1440, height: 900 } }, falha);
    await cenario(b, `tablet/${falha}`, { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true }, falha);
  }
  await b.close();
  console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\nlogin do Google: tudo certo");
  process.exit(falhas.length ? 1 : 0);
})();
