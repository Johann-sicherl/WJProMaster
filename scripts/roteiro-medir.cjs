// Roteiro das convenções do Medir (27/12/2026), tablet 1280×800 com toque: ângulo face × aresta numa cunha de 30°,
// "Centro a centro" entre cilindros paralelos e coaxiais, "Menor distância entre eixos" nos não paralelos e W de um círculo.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-medir.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (n, c, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${x ? ` (${x})` : ""}`); };
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.addInitScript(() => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  });
  await p.goto(URL);
  await p.waitForTimeout(2500);
  const abrir = async (peca) => {
    await p.evaluate(async (qual) => {
      const m = await import("/src/model.ts");
      const op = await import("/src/esboco/operacoes.ts");
      let n = 0;
      const features = [];
      const extrudar = (plano, deslocamento, profundidade, desenhar) => {
        const e = m.novoEsboco(++n, { tipo: "plano", plano, deslocamento });
        desenhar(e);
        features.push(e, { ...m.novaFeature("extrusao", n), esboco: e.id, profundidade });
      };
      const disco = (x, y, r) => (e) => op.circulo(e, op.ponto(e, { x, y }), r);
      if (qual === "cunha") {
        extrudar("XY", 0, 20, (e) => {
          const [a, c, d] = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 0, y: 60 * Math.tan(Math.PI / 6) }].map((q) => op.ponto(e, q));
          op.linha(e, a, c); op.linha(e, c, d); op.linha(e, d, a);
        });
      } else if (qual === "disco") extrudar("XY", 0, 10, disco(0, 0, 20));
      else {
        extrudar("XY", 0, 10, (e) => op.retangulo(e, op.ponto(e, { x: -20, y: -20 }), op.ponto(e, { x: 50, y: 20 })));
        extrudar("XY", 10, 30, disco(0, 0, 8)); // pino do plano z = 10
        extrudar("XY", 0, 40, disco(30, 0, 8)); // pino do plano z = 0, eixo a 30
        extrudar("XY", 40, 25, disco(0, 0, 5)); // coaxial com o primeiro
        extrudar("YZ", 50, 40, disco(-5, 12, 4)); // deitado em X, eixo em y = 12, z = 5
      }
      window.__cad.abrir({ formato: "wjcad", versao: 3, nome: qual, features });
    }, peca);
    for (let i = 0; i < 120; i++) { await p.waitForTimeout(150); if (!(await p.evaluate(() => /Reconstruindo/i.test(document.body.innerText)))) break; }
    await p.waitForTimeout(700);
    await p.evaluate(() => window.__cad.viewport.enquadrar?.());
    await p.waitForTimeout(400);
  };
  const tocar = async (q, dx = 0) => {
    const cv = await p.locator("#viewport canvas").first().boundingBox();
    const t = await p.evaluate((x) => window.__cad.viewport.mundoParaTela(x), q);
    await p.touchscreen.tap(cv.x + t.x + dx, cv.y + t.y);
    await p.waitForTimeout(500);
  };
  const comando = async (nome) => {
    await p.locator("#abas button", { hasText: "Avaliar" }).first().tap();
    await p.locator("#faixa-comandos button", { hasText: nome }).first().tap();
    await p.waitForTimeout(400);
  };
  const tabela = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("table.tabela tr")].map((l) => [l.cells[0].innerText.trim(), l.cells[1].innerText.trim()])));
  const captura = async (n) => { if (PASTA) await p.screenshot({ path: `${PASTA}/${n}.png` }); };
  const par = async (nome, a, c, rotulo, certo, itens, foto, dx = 0) => {
    // abre e fecha o Medir a cada par: tocar de novo num item já escolhido tira da seleção
    await comando("Medir");
    await tocar(a);
    await tocar(c, dx);
    const t = await tabela(), sel = await p.evaluate(() => document.querySelector("table.tabela")?.previousElementSibling?.textContent ?? "");
    ok(`${nome}: ${rotulo} ${certo}`, t[rotulo] === certo && sel === itens, sel + " " + JSON.stringify(t));
    if (foto) await captura(foto);
    await comando("Medir");
    return t;
  };

  await abrir("cunha");
  const h = 60 * Math.tan(Math.PI / 6), RAMPA = [30, h / 2, 10], FRENTE = [15, 10, 20];
  await par("rampa × aresta da base", RAMPA, [30, 0, 20], "Ângulo", "30°", "Face<1> · Aresta<2>", "1-face-aresta-30");
  await par("rampa × aresta vertical", RAMPA, [0, h / 2, 20], "Ângulo", "60°", "Face<1> · Aresta<2>", "", -4);
  await par("frente × aresta da rampa (paralela)", FRENTE, [30, h / 2, 20], "Ângulo", "0°", "Face<1> · Aresta<2>");
  await par("frente × aresta em Z (perpendicular)", FRENTE, [60, 0, 10], "Ângulo", "90°", "Face<1> · Aresta<2>");

  await abrir("pinos");
  // ponto do cilindro em pé virado para a vista
  const lado = (x, r, z) => [x + r * Math.SQRT1_2, r * Math.SQRT1_2, z];
  await par("pinos de planos diferentes, eixos a 30", lado(0, 8, 25), lado(30, 8, 25), "Centro a centro", "30 mm", "Face<1> · Face<2>", "2-centro-a-centro");
  await par("dois diâmetros do mesmo eixo", lado(0, 8, 25), lado(0, 5, 53), "Centro a centro", "0 mm", "Face<1> · Face<2>");
  const t = await par("pino em pé × pino deitado", lado(0, 8, 25), [70, 12 + 4 * Math.SQRT1_2, 5 + 4 * Math.SQRT1_2], "Menor distância entre eixos", "12 mm", "Face<1> · Face<2>", "3-eixos-nao-paralelos");
  ok("não paralelos: sem a linha Centro a centro", !("Centro a centro" in t));
  await abrir("disco");
  await comando("Prop. de seção");
  await tocar([0, 0, 10]);
  const s = await tabela(), w = Math.round((Math.PI * 20 ** 3 / 4) * 100) / 100;
  ok("face do disco R20: W = πr³/4", Object.entries(s).filter(([k]) => /^W[XY] /.test(k)).every(([, v]) => v === `${w.toLocaleString("pt-BR")} mm³`) && Object.keys(s).some((k) => /^WX /.test(k)), JSON.stringify(s));
  await captura("4-secao-circulo");
  ok("sem erro de JS", !erros.length, erros.join(" | "));
  await b.close();
  console.log(falhas ? `${falhas} falha(s)` : "roteiro: tudo certo");
  process.exit(falhas ? 1 : 0);
})();
