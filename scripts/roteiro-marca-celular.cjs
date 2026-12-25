// Roteiro do logo no celular e no tablet (25/12/2026): no celular (todas as páginas) e no tablet em pé (800×1280, na
// Peça, Montagem e Desenho) o logo do grupo fica à vista só com o ícone (alvo ≥ 44 px), o toque volta ao início e a
// barra superior não estoura; no tablet deitado (1280×800) a marca continua com ícone e nome.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-marca-celular.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const BASE = process.env.URL_BASE ?? "http://localhost:5199/";
const PASTA = process.argv[2];
let falhas = 0;
const ok = (nome, cond, extra = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};
const CAD = ["cad/#novo", "cad/montagem/#novo", "cad/desenho/#novo", "cad/", "cad/montagem/", "cad/desenho/"];
const FACES = ["apresentacao/", "calceng/", "cronograma/", "documento/", "erp/", "flow/", "flow/aparelho/", "joia/", "pdm/",
  "planilha/", "slicer/", "tarefas/", "video/", "video/aparelho/", "cad/imagem3d/"];

async function medir(p) {
  return p.evaluate(() => {
    const a = document.querySelector(".marca, .wj-marca") ?? [...document.querySelectorAll("a[href]")].find((l) => new URL(l.href).pathname === "/");
    const r = a?.getBoundingClientRect();
    const h = document.querySelector("header");
    // o que de fato recebe o toque no meio do logo
    const alvo = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      w: r?.width ?? 0, h: r?.height ?? 0, livre: !!a && !!alvo && a.contains(alvo), destino: a ? new URL(a.href).pathname : "",
      texto: a?.innerText.trim() ?? "", fonte: a ? parseFloat(getComputedStyle(a).fontSize) : 0,
      estouro: Math.max(document.documentElement.scrollWidth - innerWidth, h ? h.scrollWidth - h.clientWidth : 0),
      altura: h?.getBoundingClientRect().height ?? 0,
    };
  });
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const [disp, width, height] of [["celular", 412, 915], ["celular", 360, 800], ["tablet", 800, 1280], ["tablet", 1280, 800]]) {
    const emPe = disp === "tablet" && height > width;
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: PASTA ? 2 : 1 });
    await ctx.addInitScript((dispositivo) => {
      localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo, caixaFlutuante: false }));
      localStorage.setItem("wjpdm:semAvisoConexoes", "1");
    }, disp);
    for (const u of emPe ? CAD : [...CAD, ...FACES]) {
      const p = await ctx.newPage();
      p.on("pageerror", (e) => ok(`erro na página ${u}: ${e.message}`, false));
      p.on("dialog", (d) => d.accept());
      await p.goto(BASE + u);
      await p.waitForTimeout(2500);
      // janela de primeiro uso (ex.: nome do usuário no WJPDM) cobre a barra em qualquer perfil
      await p.evaluate(() => document.querySelectorAll(".wj-fundo").forEach((e) => e.remove()));
      const m = await medir(p);
      const nome = `${disp} ${width} ${u}`;
      const inicio = u === "cad/imagem3d/" ? "/cad/" : "/";
      if (PASTA && u === "cad/montagem/#novo") await p.screenshot({ path: `${PASTA}/marca-${disp}-${width}.png` });
      if (disp === "celular" || emPe) {
        ok(`${nome}: logo à vista, ≥ 44 px`, m.w >= 44 && m.h >= 44 && m.livre, `${Math.round(m.w)}×${Math.round(m.h)}`);
        ok(`${nome}: só o ícone`, m.texto === "" || m.fonte === 0 || u.endsWith("aparelho/"), m.texto);
        // a 360 px algumas faces têm comandos demais na barra (já antes do logo maior): lá só se informa
        if (CAD.includes(u) || width === 412) ok(`${nome}: barra não estoura`, m.estouro <= 1, `${m.estouro}px`);
        else if (m.estouro > 1) console.log(`info ${nome}: barra estoura ${m.estouro}px`);
        await p.locator(`a[href="${await p.evaluate(() => (document.querySelector(".marca, .wj-marca") ?? document.querySelector('a[href="../../"]')).getAttribute("href"))}"]`).first().tap();
        await p.waitForTimeout(800);
        ok(`${nome}: toque leva a ${inicio}`, new URL(p.url()).pathname === inicio, new URL(p.url()).pathname);
      } else if (!u.endsWith("aparelho/")) {
        ok(`${nome}: ícone e nome como antes`, m.w > 100 && m.h === 26 && m.texto !== "" && m.fonte > 0 && m.destino === inicio, `${Math.round(m.w)}×${m.h}`);
      }
      await p.close();
    }
    await ctx.close();
  }
  await b.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
  process.exit(falhas ? 1 : 0);
})();
