// Testes da fatia T1 do WJSlicer3D (src/slicer/malha.ts): girar por ângulo, escala por eixo, apoiar numa face,
// auto-orientar (menor altura / menos suporte), limitar na mesa e achar lugar. A peça sempre volta para a mesa
// (Z mínimo = 0, caixa centrada em X e Y) e o volume só muda pela escala. Mudou a peça → tempo e massa mudam.
import type { MalhaImpressao } from "../src/slicer/caminhos";
import { acharLugar, apoiarNaFace, autoOrientar, caixaXY, escalarMalha, girarGraus, limitarNaMesa, normalDoTriangulo, orientarMalha, volumeDaMalha } from "../src/slicer/malha";
import { estimar, ajustesPadrao } from "../src/slicer/fatiar";
import { maquinaPorId, materialDa } from "../src/slicer/perfis";

let falhas = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) falhas++;
};
const perto = (a: number, b: number, tol = 1e-3) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function caixas(lista: [number, number, number, number, number, number][]): MalhaImpressao {
  const pos: number[] = [], tri: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1] of lista) {
    const b = pos.length / 3;
    for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) pos.push(x, y, z);
    for (const [a, bb, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) tri.push(b + a, b + bb, b + c, b + a, b + c, b + d);
  }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}
function cilindro(R: number, H: number, n = 64): MalhaImpressao {
  const pos: number[] = [0, 0, 0, 0, 0, H], tri: number[] = [];
  for (let k = 0; k < n; k++) pos.push(R * Math.cos((2 * Math.PI * k) / n), R * Math.sin((2 * Math.PI * k) / n), 0, R * Math.cos((2 * Math.PI * k) / n), R * Math.sin((2 * Math.PI * k) / n), H);
  for (let k = 0; k < n; k++) {
    const a = 2 + k * 2, b = 2 + ((k + 1) % n) * 2;
    tri.push(0, b, a, 1, a + 1, b + 1, a, b, b + 1, a, b + 1, a + 1);
  }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}
function caixa3(m: MalhaImpressao) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.pos[i + k]); mx[k] = Math.max(mx[k], m.pos[i + k]); }
  return { mn, mx, d: mx.map((v, k) => v - mn[k]) };
}
/** na mesa: Z mínimo 0 e caixa centrada em X e Y */
function naMesa(m: MalhaImpressao): boolean {
  const c = caixa3(m);
  return Math.abs(c.mn[2]) < 1e-3 && Math.abs(c.mn[0] + c.mx[0]) < 1e-3 && Math.abs(c.mn[1] + c.mx[1]) < 1e-3;
}

// ---------- girar por ângulo ----------
const cubo = caixas([[0, 0, 0, 20, 20, 20]]);
const v0 = volumeDaMalha(cubo);
ok(perto(v0, 8000, 1e-4), `volume do cubo 20 mm = ${v0.toFixed(1)} mm³`);
const g45 = girarGraus(cubo, "z", 45);
ok(perto(caixa3(g45).d[0], 20 * Math.SQRT2, 1e-3) && perto(caixa3(g45).d[2], 20, 1e-4), `Girar Z 45°: pegada ${caixa3(g45).d[0].toFixed(2)} mm (20√2), altura igual`);
ok(naMesa(g45) && perto(volumeDaMalha(g45), v0, 1e-4), "girado fica na mesa e o volume não muda");
const prisma = caixas([[0, 0, 0, 40, 10, 5]]);
const g90 = girarGraus(prisma, "z", 90), q90 = orientarMalha(prisma, "z", 1);
ok(perto(caixa3(g90).d[0], 10) && perto(caixa3(g90).d[1], 40) && perto(caixa3(g90).d[0], caixa3(q90).d[0]) && perto(caixa3(g90).d[1], caixa3(q90).d[1]), "Girar Z 90° por ângulo = giro de 90° de antes");
const gx30 = girarGraus(prisma, "x", 30);
ok(naMesa(gx30) && caixa3(gx30).d[2] > 5 && perto(volumeDaMalha(gx30), volumeDaMalha(prisma), 1e-4), `Girar X 30°: sobe (${caixa3(gx30).d[2].toFixed(2)} mm) mas a base continua na mesa`);
ok(perto(caixa3(girarGraus(girarGraus(prisma, "y", 33), "y", -33)).d[0], 40, 1e-3), "girar e desgirar volta às medidas");
ok(naMesa(girarGraus(prisma, "y", 360)) && perto(caixa3(girarGraus(prisma, "y", 360)).d[0], 40), "360° = nada muda");

// ---------- escala ----------
const e200 = escalarMalha(cubo, 2, 2, 2);
ok(perto(caixa3(e200).d[0], 40) && perto(volumeDaMalha(e200), v0 * 8, 1e-3) && naMesa(e200), "Escala 200 %: dimensões ×2, volume ×8, na mesa");
const e3 = escalarMalha(cubo, 0.5, 1, 1.5);
ok(perto(caixa3(e3).d[0], 10) && perto(caixa3(e3).d[1], 20) && perto(caixa3(e3).d[2], 30) && perto(volumeDaMalha(e3), v0 * 0.75, 1e-3) && naMesa(e3), "Escala por eixo 50/100/150 %");
ok(perto(caixa3(escalarMalha(cubo, 0, -3, NaN)).d[0], 20 * 0.01, 1e-3) && Number.isFinite(caixa3(escalarMalha(cubo, 0, -3, NaN)).d[2]), "fator 0, negativo ou NaN é limitado (nunca espelha nem zera)");
ok(perto(caixa3(escalarMalha(cubo, 1000, 1, 1)).d[0], 20 * 100, 1e-3), "fator máximo de 10 000 %");

// ---------- apoiar na face ----------
// cunha: base 40×20, rampa que sobe de 0 a 20 mm: face inclinada
const cunha: MalhaImpressao = {
  pos: Float32Array.from([0, 0, 0, 40, 0, 0, 40, 20, 0, 0, 20, 0, 0, 0, 20, 0, 20, 20]),
  // prisma triangular: base (0..3), topo só em x = 0 (4, 5)
  tri: Uint32Array.from([0, 2, 1, 0, 3, 2, 0, 1, 4, 3, 5, 2, 0, 4, 5, 0, 5, 3, 1, 2, 5, 1, 5, 4, 3, 2, 5]),
};
const cunhaFechada = (() => {
  // monta o prisma de forma robusta: triângulo (0,0)-(40,0)-(0,20) no plano XZ extrudado em Y
  const pos = [0, 0, 0, 40, 0, 0, 0, 0, 20, 0, 20, 0, 40, 20, 0, 0, 20, 20];
  const tri = [0, 1, 2, 3, 5, 4, 0, 4, 1, 0, 3, 4, 0, 5, 3, 0, 2, 5, 1, 5, 2, 1, 4, 5];
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
})();
void cunha;
const vc = volumeDaMalha(cunhaFechada);
ok(perto(vc, 0.5 * 40 * 20 * 20, 1e-3), `cunha: volume ${vc.toFixed(0)} mm³`);
// acha o triângulo da face inclinada (normal com nx > 0 e nz > 0)
let triRampa = -1;
for (let t = 0; t < cunhaFechada.tri.length / 3; t++) {
  const n = normalDoTriangulo(cunhaFechada, t);
  if (n[0] > 0.1 && n[2] > 0.1) triRampa = t;
}
ok(triRampa >= 0, "achou a face inclinada da cunha");
const ap = apoiarNaFace(cunhaFechada, triRampa);
const nApos = normalDoTriangulo(ap, triRampa);
ok(perto(nApos[2], -1, 1e-4) && naMesa(ap) && perto(volumeDaMalha(ap), vc, 1e-3), `apoiada na rampa: a normal dela aponta para baixo (nz ${nApos[2].toFixed(4)}), na mesa, volume igual`);
const apBase = apoiarNaFace(ap, 0);
ok(naMesa(apBase) && caixa3(apBase).d[2] > 0, "apoiar de novo noutra face também funciona");
const apOposta = apoiarNaFace(cubo, 3), apTopo = (() => { let t = -1; for (let i = 0; i < cubo.tri.length / 3; i++) if (normalDoTriangulo(cubo, i)[2] > 0.99) t = i; return apoiarNaFace(cubo, t); })();
ok(naMesa(apOposta) && naMesa(apTopo) && perto(caixa3(apTopo).d[2], 20), "face do topo do cubo vira o fundo (meia-volta): continua com 20 mm de altura");
ok(apoiarNaFace(cubo, -1) === cubo && apoiarNaFace(cubo, 9999) === cubo, "triângulo inexistente: nada muda");

// ---------- auto-orientar ----------
const placaEmPe = caixas([[0, 0, 0, 100, 2, 60]]); // 100 × 2 × 60: em pé
const aoPlaca = autoOrientar(placaEmPe);
ok(perto(caixa3(aoPlaca.malha).d[2], 2) && naMesa(aoPlaca.malha), `placa em pé deita: altura ${caixa3(aoPlaca.malha).d[2].toFixed(2)} mm`);
const tubo = cilindro(5, 60); // alto e fino, em pé
const aoTubo = autoOrientar(girarGraus(tubo, "x", 90)); // deitado
ok(perto(caixa3(aoTubo.malha).d[2], 60, 1e-3) && aoTubo.escolhida.suporte < 1, `cilindro deitado volta a ficar em pé (sem suporte): altura ${caixa3(aoTubo.malha).d[2].toFixed(1)} mm`);
// cogumelo: haste 10×10×20 com tampa 30×10×3 em cima: de cabeça para cima precisa de suporte sob a tampa
const cogumelo = caixas([[10, 0, 0, 20, 10, 20], [0, 0, 20, 30, 10, 23]]);
const semOrientar = autoOrientar(cogumelo, 45);
ok(semOrientar.escolhida.suporte < 1, `cogumelo: nova orientação sem suporte (${semOrientar.escolhida.suporte.toFixed(1)} mm³)`);
ok(perto(caixa3(semOrientar.malha).d[2], 23, 1e-3) || perto(caixa3(semOrientar.malha).d[0], 23, 1e-3) || perto(caixa3(semOrientar.malha).d[1], 23, 1e-3), "…numa das posições de 23 mm de altura (tampa na mesa) ou deitado");
ok(naMesa(semOrientar.malha) && perto(volumeDaMalha(semOrientar.malha), volumeDaMalha(cogumelo), 1e-3), "orientada fica na mesa e o volume não muda");
// já bem orientada: o cubo não ganha suporte e a altura fica a mesma
const aoCubo = autoOrientar(cubo);
ok(perto(caixa3(aoCubo.malha).d[2], 20) && aoCubo.escolhida.suporte < 1e-6, "cubo: continua com 20 mm e nenhum suporte");
// L deitado: a perna longa na mesa e a curta para cima dá menos suporte que o contrário
const ele = caixas([[0, 0, 0, 60, 10, 10], [0, 0, 10, 10, 10, 40]]);
const aoL = autoOrientar(girarGraus(ele, "y", 180));
ok(aoL.escolhida.suporte < 1, "L de cabeça para baixo (balanço) volta a ficar sem suporte");
ok(aoL.candidatas >= 6, `${aoL.candidatas} orientações testadas`);
// peça grande: rápido (milhares de triângulos)
const esfera = (() => {
  const n = 120, m = 60, pos: number[] = [], tri: number[] = [];
  for (let i = 0; i <= m; i++) for (let j = 0; j < n; j++) {
    const th = (Math.PI * i) / m, ph = (2 * Math.PI * j) / n;
    pos.push(20 * Math.sin(th) * Math.cos(ph), 20 * Math.sin(th) * Math.sin(ph), 20 * Math.cos(th));
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + j, d = (i + 1) * n + ((j + 1) % n);
    tri.push(a, c, b, b, c, d);
  }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
})();
const t0 = performance.now();
const aoEsf = autoOrientar(esfera);
const dt = performance.now() - t0;
ok(aoEsf.malha.tri.length === esfera.tri.length && dt < 800, `esfera de ${esfera.tri.length / 3} triângulos orientada em ${dt.toFixed(0)} ms`);

// ---------- mesa: limitar e achar lugar ----------
const mesa: [number, number] = [256, 256];
ok(limitarNaMesa(500, -500, 40, 20, mesa).join() === [108, -118].join(), "limitar: o centro nunca deixa a caixa passar da borda (108, −118)");
ok(limitarNaMesa(10, 10, 40, 20, mesa).join() === "10,10", "limitar: dentro da mesa, não mexe");
ok(limitarNaMesa(50, 50, 300, 300, mesa).join() === "0,0", "limitar: peça maior que a mesa fica centrada (e vermelha na tela)");
const ocup = [{ x: -108, y: -118, w: 40, d: 20 }];
const lugar = acharLugar(40, 20, ocup, mesa, 6);
ok(!!lugar && (Math.abs(lugar[0] - ocup[0].x) >= 46 || Math.abs(lugar[1] - ocup[0].y) >= 26), `achar lugar: ${lugar?.join(", ")} (fora da peça existente, com 6 mm de folga)`);
ok(acharLugar(300, 10, [], mesa, 6) === null, "achar lugar: não cabe → null (a mesa reorganiza)");
ok(acharLugar(250, 250, [{ x: 0, y: 0, w: 10, d: 10 }], mesa, 6) === null, "achar lugar: mesa tomada → null");

// ---------- tempo e massa seguem a peça ----------
const maq = maquinaPorId("p1s"), mat = materialDa(maq, "pla"), aj = ajustesPadrao(maq.processo);
const rBase = estimar(cubo, maq, mat, aj);
const rGrande = estimar(escalarMalha(cubo, 1.5, 1.5, 1.5), maq, mat, aj);
ok(rGrande.massaG > rBase.massaG * 2.5 && rGrande.tempoS > rBase.tempoS * 1.5, `cubo 150 %: massa ${rBase.massaG.toFixed(1)} → ${rGrande.massaG.toFixed(1)} g, tempo ${(rBase.tempoS / 60).toFixed(0)} → ${(rGrande.tempoS / 60).toFixed(0)} min`);
const rGirado = estimar(girarGraus(cubo, "z", 45), maq, mat, aj);
ok(perto(rGirado.massaG, rBase.massaG, 0.06), `cubo girado 45°: mesma massa (${rGirado.massaG.toFixed(1)} g)`);
const rCogu = estimar(cogumelo, maq, mat, { ...aj, suporte: true } as typeof aj), rCoguOr = estimar(semOrientar.malha, maq, mat, { ...aj, suporte: true } as typeof aj);
ok(rCoguOr.massaG <= rCogu.massaG + 1e-6, `auto-orientar não gasta mais material com suporte (${rCogu.massaG.toFixed(2)} → ${rCoguOr.massaG.toFixed(2)} g)`);
void caixaXY;

if (falhas) {
  console.log(`\n${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nTodos os testes da mesa passaram.");
