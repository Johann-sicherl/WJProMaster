// Régua em escala real: contas puras (px↔mm, arredondamento, leitura, traços). Em Node.
import { arredondarMm, comprimentoMm, distanciaMm, limitarMm, mmParaPx, numeroBR, pxParaMm, textoMedida, tracosDaRegua } from "../src/ui/reguaCalculo";

let falhas = 0;
function ok(nome: string, cond: boolean, det = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det ? ` (${det})` : ""}`);
}
const perto = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));

// TCL TAB A1 Plus (calibração pela ficha): 4,6541 px/mm
const PX = 4.6541;
ok("100 mm = 465,41 px", perto(mmParaPx(100, PX), 465.41, 1e-6), String(mmParaPx(100, PX)));
ok("ida e volta px↔mm", perto(pxParaMm(mmParaPx(37.3, PX), PX), 37.3));
ok("distância entre ponteiros é positiva", distanciaMm(100, 20) === 80 && distanciaMm(20, 100) === 80);
ok("arredonda a 0,1 sem sobra", arredondarMm(12.3000000001, 0.1) === 12.3 && arredondarMm(12.349, 0.1) === 12.3 && arredondarMm(12.35, 0.1) === 12.4);
ok("arredonda ao mm inteiro", arredondarMm(12.5, 1) === 13 && arredondarMm(12.49, 1) === 12);
ok("passo inválido não mexe", arredondarMm(1.234, 0) === 1.234);
ok("limita a 0…comp", limitarMm(-3, 100) === 0 && limitarMm(120, 100) === 100 && limitarMm(50, 100) === 50);
ok("formato com vírgula", numeroBR(12.34) === "12,3" && numeroBR(1.234, 2) === "1,23");
const t = textoMedida(80);
ok("leitura 80 mm = 8,00 cm", t.mm === "80,0 mm" && t.cm === "8,00 cm", `${t.mm} / ${t.cm}`);
// tela de 1200 px CSS (lado maior): quantos mm cabem
ok("mm que cabem em 1200 px", comprimentoMm(1200, PX) === 257, String(comprimentoMm(1200, PX)));

// traços: 0…25 mm com 4,65 px/mm → todos os mm
const tr = tracosDaRegua(25, PX);
ok("26 traços de 0 a 25 mm", tr.length === 26);
ok("níveis: 0 e 10 e 20 são cm; 5, 15, 25 são meio cm", tr[0].nivel === 2 && tr[10].nivel === 2 && tr[20].nivel === 2 && tr[5].nivel === 1 && tr[15].nivel === 1 && tr[25].nivel === 1 && tr[1].nivel === 0);
ok("rótulo em cm nos centímetros", tr[10].rotulo === "1" && tr[20].rotulo === "2" && tr[5].rotulo === undefined);
// tela apertada (2 px/mm): só 5 mm e 10 mm
const ap = tracosDaRegua(25, 2);
ok("tela apertada: sem traços de 1 mm", ap.every((x) => x.nivel > 0) && ap.length === 6, String(ap.length));
// escala de outra tela (3,78 px/mm, CSS nominal 96 dpi): 100 mm = 377,95 px
ok("CSS nominal 96 dpi: 100 mm = 377,95 px", perto(mmParaPx(100, 96 / 25.4), 377.9527559, 1e-6));

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log("\nrégua: tudo certo");
