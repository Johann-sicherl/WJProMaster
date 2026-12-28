// Roteiro da tela da base de componentes (fatia B6) em tablet (1280×800, toque), celular e computador: categorias, base
// vazia, medir o meu, desfazer, busca, filtros, "Sem este dado", comparar, ficha com fonte e tipo, copiar e editar,
// excluir; furos de braço e horn (acrescentar, duplicar, remover, recusa, prévia, gravar e reabrir). O módulo ainda não está ligado ao app (B7a): o roteiro serve uma página só dele pela rota do Playwright, sobre
// o servidor de desenvolvimento, sem publicar página nova.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-componentes.cjs [pasta-das-capturas]
// TODAS AS FICHAS ABAIXO SÃO FICTÍCIAS (fabricante "FICTÍCIO"): só existem aqui, para o teste; nunca entram no app.
const { chromium } = require("playwright");
const ORIGEM = process.env.URL_BASE ?? "http://localhost:5199";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

const fontes = [
  { id: 1, especie: "manual", titulo: "Folha FICTÍCIA de teste", data: "2026-01-10", oficial: true },
  { id: 2, especie: "pagina", titulo: "Loja FICTÍCIA", url: "https://exemplo.invalid/ficha", data: "2026-02-01", oficial: false },
];
const v = (n, extra = {}) => ({ v: n, f: 1, t: "catalogo", ...extra });
const kgf = (n) => (n * 9.80665) / 100;
const servo = (modelo, p, extra = {}) => ({
  id: `servo:ficticio:${modelo.toLowerCase()}:1`, categoria: "servo", forma: "padrao", fabricante: "FICTÍCIO", modelo,
  estado: "conferido", revisao: 1, fontes, p, ...extra,
});
const SERVOS = [
  servo("T-09", {
    massa: v(9, { orig: "9 g", diverge: [{ v: 10.5, f: 2 }] }), comprimento: v(23), largura: v(12), altura: v(24),
    torque: [v(kgf(1.6), { cond: { tensao: 4.8 } }), v(kgf(2), { cond: { tensao: 6 } })], tensaoMin: v(4.8), tensaoMax: v(6),
  }, { estado: "divergente", furos: v([{ x: 0, y: 0, z: 0, d: 2, uso: "fixacao" }]) }),
  servo("T-20", { massa: v(20), comprimento: v(29), largura: v(13), altura: v(30), torque: v(kgf(5), { cond: { tensao: 6 }, t: "ensaio" }), tensaoMin: v(4.8), tensaoMax: v(8.4) }),
  servo("T-55", { massa: v(55), comprimento: v(40), largura: v(20), altura: v(38), torque: v(kgf(15), { cond: { tensao: 7.4 }, t: "estimado", nota: "conta FICTÍCIA" }), tensaoMin: v(6), tensaoMax: v(8.4) }),
  servo("T-SEM", { massa: v(12), largura: v(11.5), tipoEngrenagem: "na" }, { estado: "rascunho" }),
];

const pagina = (perfil, vazio) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body class="disp-${perfil}"><div id="h" style="position:fixed;inset:0"></div>
<script type="module">
import "/src/style.css";
import { abrirComponentes } from "/src/ui/painelComponentes.ts";
const servos = ${vazio ? "[]" : JSON.stringify(SERVOS)};
window.__fichas = [];
window.__postos = [];
window.__fechado = 0;
window.__painel = abrirComponentes(document.getElementById("h"), {
  carregar: async (c) => (c === "servo" ? servos : []),
  fichas: () => window.__fichas,
  gravarFichas: (l) => { window.__fichas = l; },
  usados: () => ["servo:ficticio:t-55:1"],
  aoPor: (r) => window.__postos.push(r.id),
  aoFechar: () => window.__fechado++,
});
</script></body></html>`;

/** Alvos de toque visíveis menores que 44 px (o link e o que está fora da tela também contam). */
const pequenos = (p) => p.evaluate(() => [...document.querySelectorAll(".comp button, .comp select, .comp summary, .comp a, .comp input:not([type=checkbox]), .comp .comp-check")]
  .filter((e) => e.checkVisibility())
  .map((e) => ({ r: e.getBoundingClientRect(), t: (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30) }))
  .filter(({ r }) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
  .map(({ r, t }) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`));
/** Elementos que passam da largura do painel. */
const estourou = (p) => p.evaluate(() => [...document.querySelectorAll(".comp .comp-rolagem")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.scrollWidth}>${e.clientWidth}`));

async function cenario(b, nome, perfil, contexto) {
  console.log(`\n== ${nome} ==`);
  const ctx = await b.newContext({ ...contexto, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => ok(`erro na página: ${e.message}`, false));
  p.on("console", (m) => m.type() === "error" && !/favicon|404|websocket|\[vite\]|send error to Vite/i.test(m.text()) && ok(`erro no console: ${m.text()}`, false));
  let vazio = true;
  await p.route("**/__roteiro-componentes.html", (r) => r.fulfill({ contentType: "text/html", body: pagina(perfil, vazio) }));
  const toque = contexto.hasTouch;
  const tocar = (l) => (toque ? l.tap() : l.click());
  const q = (s, o) => p.locator(s, o);
  const botao = (t) => p.locator(".comp button", { hasText: t }).first();
  const titulo = () => q(".comp-topo h2").innerText();
  const foto = async (n) => PASTA && p.screenshot({ path: `${PASTA}/${nome}-${n}.png` });
  const conferirTela = async (onde) => {
    const m = await pequenos(p);
    const e = await estourou(p);
    if (toque) ok(`${onde}: alvos ≥ 44 px`, !m.length, m.slice(0, 6).join(", "));
    ok(`${onde}: nada passa da largura`, !e.length, e.join(", "));
  };
  const abrir = async () => {
    await p.goto(`${ORIGEM}/__roteiro-componentes.html`);
    await q(".comp-categoria").first().waitFor({ timeout: 60000 });
  };
  const categoria = async (t) => {
    await tocar(q(".comp-categoria", { hasText: t }));
    await q(".comp-busca").waitFor();
  };
  const medida = (k) => q(`.comp-medida[data-campo="${k}"] input`);
  const nomes = () => p.locator(".comp-resultados > .comp-lista .comp-nome").allInnerTexts();
  const filtro = (k) => q(`.comp-filtro[data-filtro="${k}"]`);

  // ---------- base vazia ----------
  await abrir();
  ok("oito categorias com ícone", (await q(".comp-categoria").count()) === 8 && (await q(".comp-categoria svg").count()) === 8);
  await conferirTela("categorias");
  await foto("1-categorias");
  await categoria("Servos");
  ok("base vazia explica e oferece medir", /Ainda não há fichas/.test(await q(".comp-resultados").innerText()) && (await botao("+ Medir o meu").count()) === 1);
  await conferirTela("lista vazia");
  await foto("2-vazia");
  await tocar(botao("+ Medir o meu"));
  await tocar(botao("✓ Salvar ficha"));
  ok("salvar vazio diz o que falta", /nome do modelo/.test(await q(".comp-erros").innerText()));
  await q(".comp-campo", { hasText: "Modelo" }).locator("input").fill("Meu servo");
  await medida("comprimento").fill("22,8");
  await medida("largura").fill("1,2 cm");
  await medida("massa").fill("9,4");
  await tocar(botao("✓ Salvar ficha"));
  ok('sem "como mediu" não salva', /como mediu/.test(await q(".comp-erros").innerText()) && (await p.evaluate(() => window.__fichas.length)) === 0);
  await q(".comp-campo", { hasText: "Como mediu" }).locator("input").fill("paquímetro");
  ok("campo de medida tem calculadora", (await q('.comp-medida[data-campo="altura"] button[aria-label*="alculadora"], .comp-medida[data-campo="altura"] .calc-campo').count()) >= 1);
  await medida("altura").scrollIntoViewIfNeeded();
  await tocar(q('.comp-medida[data-campo="altura"] button').first());
  await q(".tc").waitFor();
  ok("calculadora abre", await q(".tc").isVisible());
  await p.keyboard.press("Escape");
  if (await q(".tc").isVisible()) await p.mouse.click(2, 2);
  await medida("altura").fill("23");
  await tocar(q(".comp-col-ficha summary", { hasText: "Elétrica e desempenho" }));
  ok("torque é pedido em kgf·cm, como a tela mostra", /Torque \(kgf·cm\)/.test(await q('.comp-medida[data-campo="torque"] legend').innerText()));
  await medida("torque").first().fill("9");
  await medida("torque").nth(1).fill("6");
  await conferirTela("edição");
  await foto("3-editar");
  await tocar(botao("✓ Salvar ficha"));
  const f = await p.evaluate(() => window.__fichas[0]);
  ok("ficha própria gravada, com conversão e tipo medido", f?.origem === "propria" && f.p.largura.v === 12 && f.p.largura.t === "medido" && f.p.largura.orig === "1,2 cm" && f.p.comprimento.v === 22.8 && f.fontes[0].especie === "medicao" && f.fontes[0].titulo === "paquímetro", JSON.stringify(f?.p));
  ok("o que não foi medido fica sem dado, nunca 0", f && !("velocidade" in f.p) && /Comprimento total com as abas\s+sem dado/.test(await q(".comp-col-ficha").innerText()));
  ok("9 digitado no torque vale 9 kgf·cm, em 6 V", f && Math.abs(f.p.torque.v - 0.882599) < 1e-4 && f.p.torque.orig === "9 kgf·cm" && f.p.torque.cond.tensao === 6, JSON.stringify(f?.p.torque));
  await tocar(q('.comp-valor[data-campo="largura"]'));
  const det = await q(".comp-detalhe").innerText();
  ok("tocar no valor mostra a fonte, a data e o texto original", /Medição: paquímetro · lido em \d\d\/\d\d\/\d{4}/.test(det) && /“1,2 cm”/.test(det), det.replace(/\n/g, " | "));
  await tocar(q(".comp-desfazer"));
  ok("↶ desfaz a ficha criada", (await p.evaluate(() => window.__fichas.length)) === 0);

  // ---------- com fichas fictícias ----------
  vazio = false;
  await abrir();
  await categoria("Servos");
  await q(".comp-item").first().waitFor();
  ok("usado no arquivo vem primeiro", (await nomes())[0].includes("T-55"), (await nomes()).join(", "));
  await q(".comp-busca").fill("t20");
  ok("busca sem traço acha o modelo", (await nomes()).join() === "FICTÍCIO T-20");
  await q(".comp-busca").fill("");
  ok("quatro filtros à vista no servo", (await q(".comp-col-lista .comp-rolagem > .comp-filtros > .comp-filtro").count()) === 4);
  const torque = filtro("torque");
  await torque.locator("select").selectOption("6");
  await torque.locator("input").first().fill("2");
  ok("torque em 6 V ≥ 2 kgf·cm", (await nomes()).join() === "FICTÍCIO T-09,FICTÍCIO T-20", (await nomes()).join());
  ok('quem não tem o dado vai para "Sem este dado"', /Sem este dado \(2\)/.test(await q(".comp-sem").innerText()));
  await tocar(q(".comp-resultados .comp-sem summary"));
  ok("e continua acessível", (await q(".comp-resultados .comp-sem .comp-item").count()) === 2);
  await torque.locator("input").first().fill("4,5");
  ok("o mínimo aperta a lista", (await nomes()).join() === "FICTÍCIO T-20");
  await torque.locator("input").first().fill("");
  await torque.locator("select").selectOption("");
  await filtro("@tensao").locator("input").fill("8");
  ok('"Funciona em 8 V" usa mínimo e máximo', (await nomes()).join() === "FICTÍCIO T-55,FICTÍCIO T-20", (await nomes()).join());
  await filtro("@tensao").locator("input").fill("");
  await conferirTela("lista com fichas");
  await foto("4-lista");
  await tocar(q(".comp-mais summary"));
  await conferirTela("mais filtros");
  await tocar(q(".comp-mais summary"));
  await q(".comp-acoes select").selectOption("massa:+");
  ok("ordem por massa", (await nomes())[1].includes("T-09"), (await nomes()).join());

  // ---------- comparar ----------
  const maximo = { celular: 2, tablet: 3, computador: 4 }[perfil];
  for (const m of ["T-09", "T-20", "T-55"].slice(0, maximo)) await tocar(q(".comp-item", { hasText: m }).locator(".comp-marcar"));
  ok(`limite de ${maximo} colunas`, maximo === 4 || (await q(".comp-item", { hasText: "T-SEM" }).locator(".comp-marcar").isDisabled()));
  await tocar(botao("Ver comparação"));
  await q(".comp-tabela table").waitFor();
  ok("título Comparar e colunas", (await titulo()) === "Comparar" && (await q(".comp-tabela thead th[scope=col]").count()) === Math.min(maximo, 3));
  ok("diferenças destacadas", (await q('.comp-tabela tr.difere[data-campo="massa"]').count()) === 1);
  const linhasTorque = await q('.comp-tabela tr[data-campo="torque"]').allInnerTexts();
  ok("condições diferentes em linhas separadas", linhasTorque.length >= 2 && linhasTorque.some((t) => /sem dado nesta condição/.test(t)), `${linhasTorque.length} linhas`);
  await conferirTela("comparação");
  await foto("5-comparar");

  // ---------- ficha ----------
  await tocar(q(".comp-coluna-nome", { hasText: "T-09" }));
  await q(".comp-col-ficha h3").waitFor();
  const texto = await q(".comp-col-ficha").innerText();
  ok("selos de tipo na ficha", /Catálogo/.test(await q('.comp-valor[data-campo="massa"]').innerText()));
  ok("furos, condição e estado aparecem", /Lista de furos/.test(texto) && /em 4,8 V/.test(texto) && /Divergente/.test(texto));
  ok("torque em kgf·cm", /1,6 kgf·cm/.test(texto));
  await tocar(q('.comp-valor[data-campo="massa"]'));
  const d = await q(".comp-detalhe").first().innerText();
  ok("divergência mostra as duas fontes e o link", /Outra fonte diz 10,5 g/.test(d) && /exemplo\.invalid/.test(d), d.replace(/\n/g, " | "));
  await conferirTela("ficha");
  await foto("6-ficha");
  if (perfil === "computador") ok("lista e ficha lado a lado", (await q(".comp-col-lista").isVisible()) && (await q(".comp-col-ficha").isVisible()));
  else ok("uma coluna por vez", (await q(".comp-col-lista").count()) === 0);
  await tocar(botao("Pôr na aeronave"));
  ok("Pôr entrega o registro a quem ligar", (await p.evaluate(() => window.__postos.join())) === "servo:ficticio:t-09:1");

  // ---------- copiar e editar ----------
  await tocar(botao("Copiar e editar"));
  await medida("massa").fill("9,8");
  await q(".comp-campo", { hasText: "Como mediu" }).locator("input").fill("balança");
  await tocar(q(".comp-ok"));
  const copia = await p.evaluate(() => window.__fichas[0]);
  ok("cópia: medida nova é medida, o resto mantém a fonte", copia?.copiadaDe === "servo:ficticio:t-09:1" && copia.p.massa.t === "medido" && !copia.p.massa.diverge && copia.p.largura.t === "catalogo" && copia.p.torque.length === 2, JSON.stringify(copia?.p.massa));
  ok("a ficha copiada aparece como própria", /ficha própria · copiada de FICTÍCIO T-09/.test(await q(".comp-col-ficha .comp-sub").innerText()));
  await tocar(botao("Editar"));
  await medida("massa").fill("9,9");
  await q(".comp-campo", { hasText: "Como mediu" }).locator("input").fill("balança nova");
  await tocar(q(".comp-ok"));
  const editada = await p.evaluate(() => window.__fichas);
  ok("editar a própria sobe a revisão sem duplicar", editada.length === 1 && editada[0].revisao === 2 && editada[0].id === copia.id && editada[0].p.massa.v === 9.9);
  await tocar(q(".comp-excluir"));
  ok("excluir ficha própria", (await p.evaluate(() => window.__fichas.length)) === 0);
  await tocar(q(".comp-desfazer"));
  ok("↶ traz de volta", (await p.evaluate(() => window.__fichas.length)) === 1);
  await tocar(q(".comp-fechar"));
  ok("✕ fecha o painel", (await q(".comp").count()) === 0 && (await p.evaluate(() => window.__fechado)) === 1);
  // ---------- furos de braço e horn ----------
  await abrir();
  const escrever = async (rotulo, valor) => { await q(".comp-campo", { hasText: rotulo }).locator("input").first().fill(valor); };
  const furo = (n) => q(".comp-furo").nth(n - 1);
  const noFuro = (n, chave, valor) => furo(n).locator(`[data-furo="${chave}"] input`).fill(valor);
  const novoFuro = (uso) => tocar(q(`.comp-furo-novo[data-uso="${uso}"]`));
  const motivoDoFuro = async (n) => ((await furo(n).locator(".comp-furo-motivo").isVisible()) ? furo(n).locator(".comp-furo-motivo").innerText() : "");
  const avisoPrevia = async () => ((await q(".comp-previa-motivo").count()) ? q(".comp-previa-motivo").innerText() : "");
  const fichas = () => p.evaluate(() => window.__fichas);

  await categoria("Braços de servo");
  await tocar(botao("+ Medir o meu"));
  ok("braço: oferece furo da haste e central, sem fixação", (await q(".comp-furo-novo").count()) === 2 && (await q('.comp-furo-novo[data-uso="fixacao"]').count()) === 0);
  ok("prévia diz o que falta", /Para desenhar falta.*Espessura/.test(await avisoPrevia()), await avisoPrevia());
  await escrever("Modelo", "Braço medido");
  await escrever("Como mediu", "paquímetro");
  await medida("espessura").fill("2");
  await medida("comprimentoUtil").fill("18");
  await novoFuro("acionamento");
  await noFuro(1, "x", "10");
  await noFuro(1, "d", "1,6");
  ok("incompleto: o motivo aparece ao lado", /falta Z, a altura da placa/.test(await motivoDoFuro(1)), await motivoDoFuro(1));
  await tocar(botao("✓ Salvar ficha"));
  ok("furo incompleto não grava", /Furo 1: falta/.test(await q(".comp-erros").innerText()) && (await fichas()).length === 0);
  ok("e o digitado não se perde", (await furo(1).locator('[data-furo="x"] input').inputValue()) === "10" && (await medida("espessura").inputValue()) === "2");
  await noFuro(1, "z", "0");
  await q('.comp-placa input').fill("3");
  ok("completo, o motivo some", (await motivoDoFuro(1)) === "" && (await q(".comp-placa").count()) === 1);
  ok("prévia desenhada com o furo numerado", (await q(".comp-vista svg polygon").count()) > 20 && (await q(".comp-furo-numero").allTextContents()).join() === "1");
  await tocar(furo(1).locator(".comp-furo-duplicar"));
  ok("duplicado no mesmo lugar é recusado", /mesmo lugar do furo 1/.test(await motivoDoFuro(2)), await motivoDoFuro(2));
  await noFuro(2, "x", "14");
  await novoFuro("acionamento");
  await tocar(furo(3).locator(".comp-furo-remover"));
  ok("remover tira o furo", (await q(".comp-furo").count()) === 2);
  await novoFuro("eixo");
  ok("furo central só pede o diâmetro", (await furo(3).locator('[data-furo="x"], [data-furo="z"]').count()) === 0);
  await noFuro(3, "d", "4,8");
  await tocar(furo(1).locator('[data-furo="d"] button'));
  await q(".tc").waitFor();
  ok("calculadora no campo do furo", await q(".tc").isVisible());
  await p.keyboard.press("Escape");
  if (await q(".tc").isVisible()) await p.mouse.click(2, 2);
  await conferirTela("furos do braço");
  await furo(1).scrollIntoViewIfNeeded();
  await foto("7-braco-furos");
  await q(".comp-vista").first().scrollIntoViewIfNeeded();
  await foto("8-braco-previa");
  await q('.comp-placa input').fill("-1");
  ok("recusa do gerador aparece em português, sem derrubar a tela", /Não dá para desenhar: a placa fica abaixo do cubo/.test(await avisoPrevia()), await avisoPrevia());
  await foto("9-braco-recusa");
  await q('.comp-placa input').fill("3");
  await tocar(botao("✓ Salvar ficha"));
  const braco = (await fichas())[0];
  ok("braço gravado com os furos medidos", braco?.furos?.t === "medido" && braco.furos.v.length === 3 && braco.furos.v[1].x === 14 && braco.furos.v[0].y === 3 && braco.furos.v[2].uso === "eixo" && braco.fontes.some((x) => x.id === braco.furos.f && x.titulo === "paquímetro"), JSON.stringify(braco?.furos));
  await tocar(botao("Editar"));
  ok("reabrir traz os furos e a altura", (await q(".comp-furo").count()) === 3 && (await q(".comp-placa input").inputValue()) === "3" && (await furo(2).locator('[data-furo="x"] input').inputValue()) === "14");
  await tocar(q(".comp-ok"));
  ok("salvar sem mexer mantém a lista", JSON.stringify((await fichas())[0].furos) === JSON.stringify(braco.furos));

  // horn
  await abrir();
  await categoria("Horns de comando");
  await tocar(botao("+ Medir o meu"));
  await escrever("Modelo", "Horn medido");
  await escrever("Como mediu", "paquímetro");
  for (const [k, n] of [["espessura", "2"], ["baseComprimento", "18"], ["baseLargura", "6"], ["alturaUtil", "14"]]) await medida(k).fill(n);
  ok("sem furos o horn já desenha", (await q(".comp-vista").count()) === 2);
  await novoFuro("acionamento");
  await noFuro(1, "x", "0");
  await noFuro(1, "y", "14");
  await noFuro(1, "d", "1,6");
  ok("horn simples não pede o lado Z no furo da haste", (await furo(1).locator('[data-furo="z"]').count()) === 0);
  await novoFuro("fixacao");
  await noFuro(2, "x", "-7");
  await noFuro(2, "z", "0");
  await noFuro(2, "d", "2");
  await furo(2).locator('[data-furo="rosca"] input').fill("M2");
  await tocar(furo(2).locator(".comp-furo-duplicar"));
  await noFuro(3, "x", "7");
  ok("três furos aceitos", (await q(".comp-furo-motivo:visible").count()) === 0 && (await q(".comp-furo-numero").count()) === 3);
  await conferirTela("furos do horn");
  await furo(1).scrollIntoViewIfNeeded();
  await foto("10-horn-furos");
  await q(".comp-vista").last().scrollIntoViewIfNeeded();
  await foto("11-horn-previa");
  await tocar(q(".comp-ok"));
  const horn = (await fichas())[0];
  ok("horn gravado", horn?.furos?.v.length === 3 && horn.furos.v[1].x === -7 && horn.furos.v[1].rosca === "M2" && horn.furos.v[1].y === 0, JSON.stringify(horn?.furos));
  await tocar(botao("Editar"));
  ok("reabrir o horn traz os furos", (await q(".comp-furo").count()) === 3 && (await furo(3).locator('[data-furo="x"] input').inputValue()) === "7");
  await tocar(furo(3).locator(".comp-furo-remover"));
  await tocar(q(".comp-ok"));
  const menos = (await fichas())[0];
  ok("remover e salvar mantém a origem dos que ficaram", menos.furos.v.length === 2 && menos.revisao === 2 && menos.furos.f === horn.furos.f);
  await tocar(q(".comp-fechar"));
  ok("✕ fecha o painel no fim", (await q(".comp").count()) === 0);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await cenario(b, "tablet", "tablet", { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  await cenario(b, "celular", "celular", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await cenario(b, "computador", "computador", { viewport: { width: 1440, height: 900 } });
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
  process.exit(falhas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
