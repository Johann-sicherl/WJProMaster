// Teste automático de tela (31/12/2026): abre Peça, Montagem e Desenho como no tablet (1280×800, toque, perfil Tablet) e
// confere o básico: a página abre sem erro, o kernel responde, o modelo aparece e o toque funciona. Roda no GitHub em
// .github/workflows/tela.yml, sem barrar o merge até se mostrar estável. Não substitui o roteiro de cada entrega.
//   node scripts/tela-tablet.cjs [pasta das capturas]   (sobe o servidor sozinho; com URL_BASE usa o que já estiver no ar)
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

const PORTA = 5187;
const BASE = process.env.URL_BASE ?? `http://localhost:${PORTA}/`;
const PASTA = process.argv[2];
const PRAZO = Number(process.env.PRAZO ?? 45_000); // máquina sem placa de vídeo e com o servidor frio
const VOLUME = Math.PI * 1 * 4; // cilindro Ø20 × 40, em cm³
let falhas = 0;
const conferir = (ok, texto) => {
  if (!ok) falhas++;
  console.log(`${ok ? "ok   " : "FALHA"} ${texto}`);
};

async function servidor() {
  if (process.env.URL_BASE) return null;
  const s = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", String(PORTA), "--strictPort"], { stdio: ["ignore", "ignore", "inherit"] });
  for (const fim = Date.now() + 60_000; Date.now() < fim; await new Promise((r) => setTimeout(r, 200))) {
    if (s.exitCode !== null) break;
    if (await fetch(BASE).then((r) => r.ok, () => false)) return s;
  }
  s.kill();
  throw new Error("o servidor de desenvolvimento não respondeu");
}

/** Abre uma página do app no perfil Tablet; os erros de JavaScript contam como falha. */
async function abrirPagina(ctx, nome, caminho) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(PRAZO);
  p.on("pageerror", (e) => conferir(false, `${nome}: erro na página: ${e.message}`));
  await p.goto(BASE + caminho);
  await p.waitForSelector("#carregando", { state: "detached" });
  conferir(await p.evaluate(() => document.body.classList.contains("disp-tablet")), `${nome}: abriu no perfil Tablet`);
  return p;
}

/** Botões à vista da faixa com pelo menos 44 px de altura (regras.md §3). As abas têm 36 px hoje: fora, até haver decisão. */
async function alvos(p, nome) {
  const baixos = await p.evaluate(() => [...document.querySelectorAll("#faixa-comandos button")]
    .map((b) => ({ r: b.getBoundingClientRect(), t: b.title || b.textContent.trim() }))
    .filter(({ r }) => r.width > 0 && r.height > 0 && r.height < 43.5).map(({ r, t }) => `${t} ${Math.round(r.height)}`));
  conferir(baixos.length === 0, `${nome}: botões da faixa com 44 px ou mais${baixos.length ? ` (${baixos.slice(0, 5).join(", ")})` : ""}`);
}

async function peca(ctx) {
  const p = await abrirPagina(ctx, "Peça", "cad/");
  conferir(await p.locator("#tela-inicial").isVisible(), "Peça: começa sem documento, com Novo e Abrir");
  await p.evaluate(async () => {
    const { novoEsboco, novaFeature } = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const e = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    op.circulo(e, op.ponto(e, { x: 0, y: 0 }), 10);
    window.__cad.abrir({ formato: "wjcad", versao: 3, nome: "Pino", features: [e, { ...novaFeature("extrusao", 1), esboco: e.id, profundidade: 40, distancia: 40 }] });
  });
  await p.waitForFunction(() => /Volume: \d/.test(document.querySelector("#st-volume").textContent));
  const v = await p.evaluate(() => Number(document.querySelector("#st-volume").textContent.match(/Volume: ([\d.,]+)/)[1].replace(/\./g, "").replace(",", ".")));
  conferir(Math.abs(v - VOLUME) < 0.006, `Peça: volume do cilindro ${v} cm³ (conta: ${VOLUME.toFixed(3)})`);
  await alvos(p, "Peça");
  // Toque de verdade no meio do cilindro: seleciona a face e mostra a barra de contexto.
  const alvo = await p.evaluate(() => window.__cad.viewport.mundoParaTela([0, 0, 20]));
  const c = await p.locator("#viewport canvas").first().boundingBox();
  await p.touchscreen.tap(c.x + alvo.x, c.y + alvo.y);
  await p.locator("#barra-contexto").waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
  conferir(await p.locator("#barra-contexto").isVisible(), "Peça: tocar na face mostra a barra de contexto");
  return p;
}

async function montagem(ctx) {
  const p = await abrirPagina(ctx, "Montagem", "cad/montagem/");
  await p.evaluate(async () => {
    const { montagemVazia, embutirPeca, inserirComponente } = await import("/src/montagem/modelo.ts");
    const { novoEsboco, novaFeature } = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    const e = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
    op.circulo(e, op.ponto(e, { x: 0, y: 0 }), 10);
    const m = montagemVazia("Conjunto");
    const pino = embutirPeca(m, { formato: "wjcad", versao: 3, nome: "Pino", material: "aluminio-6061", features: [e, { ...novaFeature("extrusao", 1), esboco: e.id, profundidade: 40, distancia: 40 }] });
    for (const x of [0, 100]) inserirComponente(m, pino).t = { pos: [x, 0, 0], rot: [0, 0, 0, 1] };
    window.__asm.abrir(m);
  });
  await p.waitForFunction(() => window.__asm.cena()?.mapa.comps.length === 2);
  conferir(true, "Montagem: os dois componentes apareceram");
  await alvos(p, "Montagem");
  await p.locator("#abas button", { hasText: "Avaliar" }).tap();
  await p.locator('#faixa-comandos button:has-text("Interferência")').first().tap();
  await p.waitForFunction(() => !document.querySelector("#janela").hidden && document.querySelector("#janela-corpo").innerText.trim() !== "");
  const t = (await p.locator("#janela-corpo").innerText()).trim();
  conferir(/^Nenhuma interferência entre os 2 componentes/.test(t), `Montagem: Interferência pelo toque respondeu "${t.slice(0, 60)}"`);
  return p;
}

async function desenho(ctx) {
  const p = await abrirPagina(ctx, "Desenho", "cad/desenho/#de-peca"); // a peça que a página da Peça deixou guardada
  await p.waitForFunction(() => window.__drw.projecoes.size >= 4 && document.querySelectorAll("#folha path, #folha circle, #folha line").length > 0);
  const vistas = await p.evaluate(() => window.__drw.doc().folhas[0].vistas.length);
  conferir(vistas === 4, `Desenho: folha com ${vistas} vistas projetadas da peça (esperadas 4)`);
  await alvos(p, "Desenho");
  return p;
}

(async () => {
  const inicio = Date.now();
  const s = await servidor();
  const b = await chromium.launch({ channel: process.env.CANAL || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    /** Um tablet limpo; as telas da lista rodam em ordem, porque o Desenho usa a peça que a Peça deixou guardada. */
    const tablet = async (telas) => {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(() => {
        localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
        localStorage.setItem("wjpdm:semAvisoConexoes", "1");
      });
      for (const [nome, roteiro] of telas) {
        const p = await roteiro(ctx).catch((e) => conferir(false, `${nome}: ${e.message.split("\n")[0]}`));
        if (PASTA) await (p ?? ctx.pages().at(-1))?.screenshot({ path: path.join(PASTA, `${nome}.png`) }).catch(() => {});
      }
    };
    if (PASTA) mkdirSync(PASTA, { recursive: true });
    await Promise.all([tablet([["peca", peca], ["desenho", desenho]]), tablet([["montagem", montagem]])]);
  } finally {
    await b.close();
    s?.kill();
  }
  console.log(falhas ? `\n${falhas} falha(s)` : `\ntela no tablet: ok (${((Date.now() - inicio) / 1000).toFixed(0)} s)`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
