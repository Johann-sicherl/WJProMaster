// Testes da fila 1 das ferramentas da mesa do WJSlicer3D (src/slicer/transformar.ts): caixa do objeto, faces candidatas do
// "Apoiar na face", Organizar com opções (espaçamento, auto-girar, alinhar ao Y), alinhar na mesa, giro absoluto e
// escala por tamanho. Tudo puro; tempo e massa não são tocados.
import type { MalhaImpressao } from "../src/slicer/caminhos";
import { centralizar, girarGraus, girarMatriz, organizar } from "../src/slicer/malha";
import { alinharNaMesa, caixa3D, cantosDaCaixa, eulerDe, facesCandidatas, fatoresPorTamanho, giroParaAlvo, IDENTIDADE, matrizDeEuler, multiplicar, planejarOrganizacao } from "../src/slicer/transformar";

let falhas = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) falhas++;
};
const perto = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function caixas(lista: [number, number, number, number, number, number][]): MalhaImpressao {
  const pos: number[] = [], tri: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1] of lista) {
    const b = pos.length / 3;
    for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) pos.push(x, y, z);
    for (const [a, bb, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) tri.push(b + a, b + bb, b + c, b + a, b + c, b + d);
  }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}

// ---------- caixa e cantos ----------
{
  const c = caixa3D(caixas([[0, 0, 0, 20, 10, 40]]));
  ok(c.min.join() === "0,0,0" && c.max.join() === "20,10,40", "caixa 3D do bloco 20 × 10 × 40");
  const seg = cantosDaCaixa(c.min, c.max);
  ok(seg.length === 24 * 6, `24 traços (8 cantos × 3 arestas): ${seg.length / 6}`);
  let dentro = true, curtos = true;
  for (let i = 0; i < seg.length; i += 6) {
    for (let k = 0; k < 6; k++) {
      const e = k % 3;
      if (seg[i + k] < c.min[e] - 1e-6 || seg[i + k] > c.max[e] + 1e-6) dentro = false;
    }
    const l = Math.hypot(seg[i + 3] - seg[i], seg[i + 4] - seg[i + 1], seg[i + 5] - seg[i + 2]);
    if (l > 15 + 1e-6 || l < 1.5 - 1e-6 && l < Math.min(20, 10, 40) / 2) curtos = false;
  }
  ok(dentro, "traços dos cantos ficam dentro da caixa");
  ok(curtos, "traços entre 1,5 e 15 mm (nunca mais da metade da aresta)");
  // aresta de 2 mm: traço de 1 mm (metade), não 1,5
  const fino = cantosDaCaixa([0, 0, 0], [2, 50, 50]);
  const lx = Math.hypot(fino[3] - fino[0], fino[4] - fino[1], fino[5] - fino[2]);
  ok(perto(lx, 1), `peça fina: traço limitado à metade da aresta (${lx})`);
}

// ---------- faces candidatas ----------
{
  const cubo = centralizar(caixas([[0, 0, 0, 20, 20, 20]]));
  const f = facesCandidatas(cubo);
  ok(f.length === 5, `cubo na mesa: 5 faces candidatas (a de baixo já está na mesa): ${f.length}`);
  ok(f.every((x) => x.tris.length === 2 && x.area > 399 && x.area < 401), "cada face do cubo = 2 triângulos, 400 mm²");
  ok(!f.some((x) => x.normal[2] < -0.99), "nenhuma candidata com a normal para baixo (já na mesa)");
  // poste 5 × 5 × 40: lados 200 mm², topo 25 mm² (≥ 1,5 % da superfície)
  const poste = centralizar(caixas([[0, 0, 0, 5, 5, 40]]));
  const fp = facesCandidatas(poste);
  ok(fp.length === 5 && fp[0].area > 190, `poste: 4 lados + o topo: ${fp.length}`);
  // pecinha torta: uma saliência pequena e longe do centro não é face estável
  const bar = caixas([[0, 0, 0, 100, 10, 10], [0, 0, 10, 10, 10, 20]]);
  const fb = facesCandidatas(centralizar(bar));
  const topoPequeno = fb.find((x) => x.normal[2] > 0.99 && x.area < 120 && x.area > 90);
  ok(!topoPequeno, "topo da saliência (longe do centro de massa) não é candidato: tombaria");
  ok(facesCandidatas(poste, 2).length === 2, "limite de faces (max)");
  ok(facesCandidatas({ pos: new Float32Array(0), tri: new Uint32Array(0) }).length === 0, "malha vazia: sem candidatas");
}

// ---------- organizar com opções ----------
const sobrepoe = (caixas2: { x: number; y: number; w: number; d: number }[], folga = 0) => {
  for (let i = 0; i < caixas2.length; i++)
    for (let j = i + 1; j < caixas2.length; j++) {
      const a = caixas2[i], b = caixas2[j];
      if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + folga - 1e-6 && Math.abs(a.y - b.y) < (a.d + b.d) / 2 + folga - 1e-6) return true;
    }
  return false;
};
const caixasDo = (pecas: { w: number; d: number; copias: number }[], pos: [number, number][][]) => pecas.flatMap((p, k) => pos[k].map(([x, y]) => ({ x, y, w: p.w, d: p.d })));
{
  const lista = [{ w: 30, d: 20, copias: 2 }, { w: 10, d: 40, copias: 3 }, { w: 25, d: 25, copias: 1 }, { w: 50, d: 10, copias: 2 }];
  const malhas = lista.map((p) => ({ malha: caixas([[0, 0, 0, p.w, p.d, 5]]), copias: p.copias }));
  const velho = organizar(malhas, [200, 200], 6);
  const novo = planejarOrganizacao(lista, [200, 200], { espaco: 6, autoGirar: false, alinharY: false });
  ok(velho.every((v, k) => v.every((q, c) => perto(q[0], novo.pos[k][c][0], 1e-9) && perto(q[1], novo.pos[k][c][1], 1e-9))), "sem opções: o mesmo arranjo do Organizar de antes");
  ok(novo.cabe && novo.girar.every((g) => !g), "sem opções: cabe e ninguém gira");
  // espaçamento
  for (const esp of [2, 6, 15]) {
    const r = planejarOrganizacao(lista, [300, 300], { espaco: esp, autoGirar: false, alinharY: false });
    ok(!sobrepoe(caixasDo(lista, r.pos), esp) && r.cabe, `espaçamento ${esp} mm: nenhuma caixa mais perto que isso e tudo cabe`);
  }
  const apertado = planejarOrganizacao(lista, [300, 300], { espaco: 2, autoGirar: false, alinharY: false });
  const largo = planejarOrganizacao(lista, [300, 300], { espaco: 20, autoGirar: false, alinharY: false });
  ok(largo.largura * largo.profundidade > apertado.largura * apertado.profundidade, "espaçamento maior ocupa mais mesa");
}
{
  // auto-girar: barra de 110 mm numa mesa de 100 de largura só cabe girada
  const lista = [{ w: 110, d: 10, copias: 2 }];
  const sem = planejarOrganizacao(lista, [100, 120], { espaco: 6, autoGirar: false, alinharY: false });
  const com = planejarOrganizacao(lista, [100, 120], { espaco: 6, autoGirar: true, alinharY: false });
  ok(!sem.cabe, "barra 110 mm numa mesa de 100: sem girar não cabe");
  ok(com.cabe && com.girar[0], "auto-girar: gira 90° e passa a caber");
  const c = caixasDo([{ w: 10, d: 110, copias: 2 }], com.pos);
  ok(!sobrepoe(c, 6) && c.every((q) => Math.abs(q.x) + q.w / 2 <= 50 + 1e-6 && Math.abs(q.y) + q.d / 2 <= 60 + 1e-6), "auto-girar: caixas girados dentro da mesa e sem se tocar");
  // base quadrada não gira; peça já boa não gira
  const q = planejarOrganizacao([{ w: 20, d: 20, copias: 3 }], [200, 200], { espaco: 6, autoGirar: true, alinharY: false });
  ok(!q.girar[0], "base quadrada: não gira");
}
{
  // alinhar ao Y: colunas ao longo de Y
  const lista = [{ w: 20, d: 20, copias: 6 }];
  const x = planejarOrganizacao(lista, [200, 60], { espaco: 10, autoGirar: false, alinharY: false });
  const y = planejarOrganizacao(lista, [200, 60], { espaco: 10, autoGirar: false, alinharY: true });
  const ys = new Set(y.pos[0].map((p) => Math.round(p[0] * 100)));
  ok(x.cabe && y.cabe, "as duas formas cabem na mesa 200 × 60");
  ok(new Set(x.pos[0].map((p) => Math.round(p[1] * 100))).size === 1, "padrão: uma fileira só (mesmo Y)");
  ok(ys.size === 3 && y.pos[0].every((p) => Math.abs(p[1]) + 10 <= 30 + 1e-6), `alinhar ao Y: 3 colunas dentro da profundidade (${ys.size})`);
  ok(!sobrepoe(caixasDo(lista, y.pos), 10), "alinhar ao Y: sem tocar");
  ok(y.profundidade <= 60 && y.largura < x.largura, "alinhar ao Y: mais fundo, menos largo");
  // as duas opções juntas funcionam
  const j = planejarOrganizacao([{ w: 90, d: 10, copias: 2 }, { w: 20, d: 20, copias: 1 }], [60, 120], { espaco: 6, autoGirar: true, alinharY: true });
  ok(j.cabe && j.girar[0], "auto-girar com alinhar ao Y: barra de 90 numa mesa de 60 de largura gira e cabe");
}

// ---------- alinhar na mesa ----------
{
  const mesa: [number, number] = [256, 256];
  ok(alinharNaMesa(50, 40, 20, 30, mesa, "centro").join() === "0,0", "alinhar: centro da mesa");
  ok(alinharNaMesa(50, 40, 20, 30, mesa, "esquerda", 3).join() === `${-128 + 10 + 3},40`, "alinhar: esquerda muda só X (margem 3)");
  ok(alinharNaMesa(50, 40, 20, 30, mesa, "direita", 3).join() === `${128 - 10 - 3},40`, "alinhar: direita");
  ok(alinharNaMesa(50, 40, 20, 30, mesa, "frente", 3).join() === `50,${-128 + 15 + 3}`, "alinhar: frente muda só Y");
  ok(alinharNaMesa(50, 40, 20, 30, mesa, "fundo", 3).join() === `50,${128 - 15 - 3}`, "alinhar: fundo");
  ok(alinharNaMesa(0, 0, 300, 10, mesa, "esquerda").join() === "0,0", "peça maior que a mesa fica centrada naquele eixo");
}

// ---------- giro absoluto ----------
{
  for (const [gx, gy, gz] of [[0, 0, 0], [30, 0, 0], [0, 45, 0], [0, 0, 90], [20, 40, 60], [-35, 70, 120], [90, 10, -45], [179, -60, 5]]) {
    const r = matrizDeEuler(gx, gy, gz), [a, b, c] = eulerDe(r);
    const volta = matrizDeEuler(a, b, c);
    ok(r.every((v, i) => perto(v, volta[i], 1e-9)), `Euler ${gx}/${gy}/${gz}: matriz → ângulos → a mesma matriz (${a}/${b}/${c})`);
  }
  const g = eulerDe(matrizDeEuler(25, -40, 70));
  ok(perto(g[0], 25, 1e-9) && perto(g[1], -40, 1e-9) && perto(g[2], 70, 1e-9), "ângulos dentro da faixa voltam iguais");
  const trava = eulerDe(matrizDeEuler(30, 90, 0));
  ok(perto(trava[1], 90, 1e-6) && trava[2] === 0, "Y = 90°: trava resolvida com Z = 0");
  // a matriz de Euler é o mesmo que girar X, depois Y, depois Z
  const base = centralizar(caixas([[0, 0, 0, 30, 20, 10], [5, 5, 10, 15, 15, 40]]));
  let seq = base;
  for (const [e, gr] of [["x", 20], ["y", 40], ["z", 60]] as const) seq = girarGraus(seq, e, gr);
  const mat = girarMatriz(base, matrizDeEuler(20, 40, 60));
  ok(seq.pos.every((v, i) => perto(v, mat.pos[i], 1e-5)), "matriz de Euler = girar X, depois Y, depois Z (mesma malha)");
  // absoluto: peça que já girou 20/40/60 vai a 0/0/90
  const atual = matrizDeEuler(20, 40, 60), alvo = matrizDeEuler(0, 0, 90);
  const delta = giroParaAlvo(atual, alvo);
  const chegou = multiplicar(delta, atual);
  ok(chegou.every((v, i) => perto(v, alvo[i], 1e-9)), "giro absoluto: delta × atual = alvo");
  const malha = girarMatriz(base, atual), final = girarMatriz(malha, delta), direto = girarMatriz(base, alvo);
  ok(final.pos.every((v, i) => perto(v, direto.pos[i], 1e-4)), "giro absoluto: a malha chega onde o ângulo absoluto manda");
  ok(eulerDe(IDENTIDADE).every((v) => v === 0), "identidade = 0°, 0°, 0°");
}

// ---------- escala por tamanho ----------
{
  const dims = [20, 40, 10];
  const u = fatoresPorTamanho(dims, [30, null, null], true);
  ok(u.every((v) => perto(v, 1.5)), "uniforme: 30 mm no X → 150 % nos três eixos");
  const livre = fatoresPorTamanho(dims, [null, 20, 5], false);
  ok(perto(livre[0], 1) && perto(livre[1], 0.5) && perto(livre[2], 0.5), "por eixo: só os eixos dados mudam");
  const u2 = fatoresPorTamanho(dims, [null, 80, null], true);
  ok(u2.every((v) => perto(v, 2)), "uniforme: o primeiro tamanho dado manda (Y 80 → 200 %)");
  ok(fatoresPorTamanho(dims, [null, null, null], true).every((v) => v === 1), "nada dado: 100 %");
  ok(fatoresPorTamanho([0, 40, 10], [5, null, null], false)[0] === 1, "eixo sem medida: não divide por zero");
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
