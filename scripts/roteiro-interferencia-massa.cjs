// Roteiro de interface: Interferência, Propriedades de massa e Lista de materiais da Montagem sem silêncio (27/12/2026).
// Tablet 1280×800 com toque (e em pé), celular e computador, ao mesmo tempo. Uso: pnpm dev --port 5199 e depois
//   node scripts/roteiro-interferencia-massa.cjs [pasta das capturas]
const { chromium } = require("playwright");
const path = require("node:path");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const PASTA = process.argv[2];
const falhas = [];
const APARELHOS = {
  tablet: { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true },
  celular: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  "tablet em pé": { viewport: { width: 800, height: 1280 }, hasTouch: true, isMobile: true },
  computador: { viewport: { width: 1440, height: 900 } },
};

/** Na página: monta o documento pedido e abre. */
async function abrir(p, qual) {
  await p.evaluate(async (qual) => {
    const { montagemVazia, embutirPeca, inserirComponente } = await import("/src/montagem/modelo.ts");
    const { novoEsboco, novaFeature, novoId, paraBase64 } = await import("/src/model.ts");
    const op = await import("/src/esboco/operacoes.ts");
    // cilindro Ø20 × 40: π·4000 mm³
    const pino = () => {
      const e = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
      op.circulo(e, op.ponto(e, { x: 0, y: 0 }), 10);
      return [e, { ...novaFeature("extrusao", 1), esboco: e.id, profundidade: 40, distancia: 40 }];
    };
    const stl = (b, aberta) => { // caixa da origem até b
      const v = (i) => [i & 1 ? b[0] : 0, i & 2 ? b[1] : 0, i & 4 ? b[2] : 0];
      const t = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([i, j, k, l]) => [[i, j, k], [i, k, l]]).slice(0, aberta ? 11 : 12);
      const d = new DataView(new ArrayBuffer(84 + 50 * t.length));
      d.setUint32(80, t.length, true);
      t.forEach((x, n) => x.forEach((i, c) => v(i).forEach((w, k) => d.setFloat32(96 + 50 * n + 12 * c + 4 * k, w, true))));
      return [{ id: novoId(), nome: "Malha1", suprimida: false, tipo: "importado", formato: "stl", arquivo: "a.stl", dados: paraBase64(new Uint8Array(d.buffer)), malha: true }];
    };
    const m = montagemVazia("Conjunto");
    const por = (nome, features, ...xs) => {
      const pc = embutirPeca(m, { formato: "wjcad", versao: 3, nome, features, material: "aluminio-6061" });
      for (const pos of xs) inserirComponente(m, pc).t = { pos, rot: [0, 0, 0, 1] };
    };
    if (qual === "limpa") por("Pino", pino(), [0, 0, 0], [100, 0, 0]);
    if (qual === "mista") {
      por("Pino", pino(), [0, 0, 0], [0, 0, 30]); // 10 mm em comum: π·1000 = 3141,593 mm³
      por("Suporte impresso", stl([50, 40, 35]), [5, 0, 0]);
      por("Carcaça escaneada do cliente", stl([20, 20, 20], true), [200, 0, 0]);
    }
    if (qual === "aeronave") {
      const { partesDoModelo } = await import("/src/aeronave/modelos.ts");
      const ps = partesDoModelo("convencional", { envergadura: 400 }).filter((x, i, l) => l.findIndex((y) => y.tipo === x.tipo) === i);
      por("Aeromodelo", [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" }, ...ps.map((x, i) => ({ ...x, id: `p${i}`, suprimida: false, aeronave: "g" }))], [0, 0, 0]);
      por("Pino", pino(), [0, 300, 0]);
    }
    window.__asm.abrir(m);
  }, qual);
  await p.waitForFunction((n) => window.__asm.cena()?.mapa.comps.length === n, { limpa: 2, mista: 4, aeronave: 2 }[qual], { timeout: 60000 });
}

async function rodar(b, nome) {
  const conferir = (ok, texto) => {
    console.log(`${ok ? "✓" : "✗"} [${nome}] ${texto}`);
    if (!ok) falhas.push(`[${nome}] ${texto}`);
  };
  const ctx = await b.newContext(APARELHOS[nome]);
  await ctx.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d.split(" ")[0], caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, nome);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => conferir(false, `erro na página: ${e.message}`));
  await p.goto(BASE + "cad/montagem/");
  await p.waitForSelector("#carregando", { state: "detached", timeout: 90000 });
  const tocar = (l) => (nome === "computador" ? l.click() : l.tap());
  const foto = async (x) => PASTA && p.screenshot({ path: path.join(PASTA, `${nome.replace(/ /g, "-")}-${x}.png`) });
  const comando = async (rotulo, titulo) => {
    if (await p.locator("#janela").isVisible()) await tocar(p.locator("#janela-fechar"));
    await tocar(p.locator("#abas button", { hasText: "Avaliar" }));
    await tocar(p.locator(`#faixa-comandos [title*="${rotulo}"], #faixa-comandos button:has-text("${rotulo}")`).first());
    await p.waitForFunction((t) => !document.querySelector("#janela").hidden && document.querySelector("#janela-titulo").textContent === t, titulo, { timeout: 60000 });
    return (await p.locator("#janela-corpo").innerText()).replace(/\s+/g, " ");
  };
  const naTela = async (o) => {
    const r = await p.evaluate(() => {
      const j = document.querySelector("#janela"), c = j.getBoundingClientRect(), f = document.querySelector("#janela-fechar").getBoundingClientRect(), aba = document.querySelector(".wjc-aba")?.getBoundingClientRect();
      return { dentro: c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight && (!aba || c.right <= aba.left), lado: j.scrollWidth <= j.clientWidth, linhas: [...j.querySelectorAll("tr.clicavel")].map((x) => x.getBoundingClientRect().height), fechar: Math.min(f.width, f.height) };
    });
    conferir(r.dentro && r.lado, `${o}: janela inteira na tela, fora da aba Cofre, sem rolar de lado`);
    if (nome !== "computador") conferir(r.linhas.every((h) => h >= 44) && r.fechar >= 44, `${o}: alvos ≥ 44 px (linhas ${r.linhas.map(Math.round).join("/") || "—"}, fechar ${Math.round(r.fechar)})`);
  };

  await abrir(p, "limpa");
  let t = await comando("Interferência", "Interferências");
  conferir(/^Nenhuma interferência entre os 2 componentes\.$/.test(t.trim()), `todos conferidos: "${t}"`);

  await abrir(p, "mista");
  t = await comando("Interferência", "Interferências");
  conferir(/Pino<1> × Pino<2> 3\.?141,59/.test(t), "mista: Pino × Pino com 3141,59 mm³");
  conferir(/2 de 6 par\(es\) não verificado/.test(t) && /Pino<1> × Suporte impresso<1> Suporte impresso<1>: tem corpo de malha/.test(t), "mista: 2 de 6 pares não verificados, com nome e motivo");
  conferir(!/nenhuma interfer/i.test(t), "mista: não diz “nenhuma interferência”");
  await naTela("Interferência");
  await foto("interferencia");
  await tocar(p.locator("#janela-corpo tr.clicavel").nth(1));
  await p.waitForTimeout(300);
  conferir((await p.locator("#janela").isVisible()), "tocar a linha não verificada destaca o par e mantém a janela");
  await foto("destaque");

  // alumínio 6061, 2,7 g/cm³: (2·4000π + 70000)·2,7/1000 = 256,86 g
  t = await comando("Propriedades de massa", "Propriedades de massa da montagem");
  conferir(/Massa 256,86 g/.test(t), `massa 256,86 g (pinos + STL fechado): ${t.match(/Massa [\d.,]+ k?g/)?.[0]}`);
  conferir(/Fora da soma: Carcaça escaneada do cliente<1> \(a malha \(STL\) é aberta, sem volume\)/.test(t) && /Componentes somados 3 de 4/.test(t), "massa: o STL aberto é citado pelo nome, 3 de 4 somados");
  await naTela("Massa");
  await foto("massa");

  if (nome === "tablet") {
    t = await comando("Lista de materiais", "Lista de materiais (nível superior)").catch(() => "");
    conferir(/Massa em branco: Carcaça escaneada do cliente/.test(t), "lista de materiais: diz por que a massa está em branco");
    await foto("lista");
    await abrir(p, "aeronave");
    t = await comando("Propriedades de massa", "Propriedades de massa da montagem");
    conferir(/Componentes somados 2/.test(t) && !/em dobro/.test(t) && (await p.locator("#aviso").isHidden()), "aeronave: unida, sem aviso de material em dobro, aviso de espera fechado");
    await foto("aeronave");
  }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const rs = await Promise.allSettled(Object.keys(APARELHOS).map((n) => rodar(b, n)));
  rs.forEach((r, i) => r.status === "rejected" && (falhas.push(String(r.reason)), console.log(`✗ [${Object.keys(APARELHOS)[i]}] ${r.reason}`)));
  await b.close();
  console.log(falhas.length ? `${falhas.length} falha(s)` : "Tudo certo");
  process.exit(falhas.length ? 1 : 0);
})();
