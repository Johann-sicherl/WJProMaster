// Roteiro de interface (02/12/2026, tablet do Johann): "Sincronizar agora" em Cópias do cofre ficava em
// "Sincronizando…" por minutos, sem erro nem "Última: …", e o GO-IN não chegava ao Drive.
// Simula, no tablet (1280×800, toque), a pasta padrão do dispositivo que nunca termina de gravar
// (createWritable pendurado, como no Android) e o Google Drive que nunca responde. Confere que a
// sincronia termina sozinha, mostra o motivo de cada cópia e preenche a linha "Última: …".
// Uso: pnpm dev --port 5199 e depois  node scripts/roteiro-sincronia-pendurada.cjs   (~3 min)
const { chromium } = require("playwright");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const falhas = [];
const conferir = (ok, texto) => {
  console.log(`${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) falhas.push(texto);
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
    localStorage.setItem("wjgoogle:autorizado", "1");
    localStorage.setItem("wjgoogle:acesso", JSON.stringify({ token: "valido", expira: Date.now() + 3600000 }));
    // pasta do dispositivo pendurada: gravar um arquivo nunca termina
    if (self.FileSystemFileHandle) FileSystemFileHandle.prototype.createWritable = () => new Promise(() => {});
  });
  // Google Drive que nunca responde (rede pendurada)
  await ctx.route(/googleapis\.com/, () => {});
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("erro na página:", e.message));
  await p.goto(BASE + "pdm/");
  await p.waitForTimeout(1500);
  // arquivo publicado no cofre (como o PROJETO_CARGA_CACAMBA v2) e a pasta do dispositivo escolhida
  await p.evaluate(async () => {
    const { Armazem } = await import("/src/comum/armazem.ts");
    const db = await Armazem.abrir();
    const t = new Date().toISOString();
    await db.porBlob("b1", new Blob(["v1"]));
    await db.porBlob("b2", new Blob(["v2"]));
    await db.por("pastas", { id: "fac", nome: "FACULDADE", pai: null, mod: t });
    await db.por("arquivos", { id: "carga", nome: "PROJETO_CARGA_CACAMBA.wjcad", pasta: "fac", revisao: "", estado: "trabalho", cartao: {}, mod: t, historico: [],
      versoes: [1, 2].map((n) => ({ n, blob: `b${n}`, tamanho: 2, autor: "Usuário", data: t, comentario: "", revisao: "", estado: "trabalho" })) });
    const locais = await Armazem.abrir("wjlocais", ["pastas"]);
    await locais.por("pastas", { id: "cofre:tablet", pasta: await navigator.storage.getDirectory() });
  });
  await p.reload();
  await p.waitForTimeout(1500);
  await p.evaluate(async () => (await import("/src/comum/cofre.ts")).abrirCopias());
  const sinc = p.locator("button[data-b=sinc]");
  await sinc.waitFor();
  await sinc.tap();
  const linha = p.locator("[data-r]");
  conferir(/Sincronizando/.test(await linha.textContent()), "toque em Sincronizar agora mostra Sincronizando…");
  const t0 = Date.now();
  await p.waitForFunction(() => !/Sincronizando/.test(document.querySelector("[data-r]")?.textContent ?? ""), null, { timeout: 8 * 60000 }).catch(() => {});
  const s = Math.round((Date.now() - t0) / 1000);
  const texto = (await linha.textContent()) ?? "";
  console.log(`   (${s} s) ${texto}`);
  conferir(!/Sincronizando/.test(texto), `a sincronia termina sozinha (${s} s)`);
  conferir(/pasta do dispositivo (não respondeu|ainda sem resposta)/.test(texto), "diz que a pasta do dispositivo não respondeu");
  conferir(s < 200, "o toque não espera o prazo duas vezes (a cópia pendurada fica de fora por 2 min)");
  conferir(/Google Drive/.test(texto), "diz o que houve com o Google Drive");
  conferir(await linha.evaluate((e) => e.classList.contains("wjc-nao")), "mensagem em destaque de erro");
  // reabrir a janela: a linha "Última: …" fica preenchida
  await p.locator("button[data-b=fechar]").tap();
  await p.evaluate(async () => (await import("/src/comum/cofre.ts")).abrirCopias());
  await p.locator("[data-r]").waitFor();
  const ultima = (await p.locator("[data-r]").textContent()) ?? "";
  conferir(/^Última: /.test(ultima) && /não respondeu|sem resposta/.test(ultima), `reaberta, mostra a Última: ${ultima.slice(0, 90)}…`);
  await p.screenshot({ path: "/tmp/sincronia-pendurada.png" });
  await b.close();
  console.log(falhas.length ? `\n${falhas.length} falha(s)` : "\nroteiro: tudo certo");
  process.exit(falhas.length ? 1 : 0);
})();
