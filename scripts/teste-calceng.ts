// Teste do WJCalcEng em Node: centro de gravidade em 2D a partir de esboços do WJCAD (regiões
// fechadas, furos por aninhamento, figuras encostadas, linha que divide, arcos, elipse, spline),
// contra as fórmulas de tabela; modo massa por figura; inércia de massa; arquivo da versão 1.
import { calcular, calcularDoc, docNovo, integraisPoligono, nomearRegioes, regioesDoEsboco, validarDoc, type DocCg2d } from "../src/calceng/cg2d";
import * as op from "../src/esboco/operacoes";
import { buscarCalculadoras, MATERIAS } from "../src/calceng/modulos";
import { CALCULADORAS, fracao, valoresDe, type Valores } from "../src/calceng/calculadoras";
import { avaliar, ler, lerEquacao, latex, simplificar, texto, ErroExpressao } from "../src/calceng/expressao";
import { CALCULO, conferir, derivar, integrar, integralNumerica } from "../src/calceng/calculo";
import type { FeatureEsboco } from "../src/model";

let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown, tol = 1e-9) {
  const ok = typeof esperado === "number" && typeof obtido === "number" ? Math.abs(obtido - esperado) <= tol * Math.max(1, Math.abs(esperado)) : String(obtido) === String(esperado);
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}: ${String(obtido)}${ok ? "" : ` (esperado ${String(esperado)})`}`);
}
const PI = Math.PI;
const novo = (): DocCg2d => ({ ...docNovo().cg2d, material: { modo: "densidade", densidade: 7850, espessura: 10 } });
const P = (e: FeatureEsboco, x: number, y: number) => op.ponto(e, { x, y });
const ret = (e: FeatureEsboco, x0: number, y0: number, x1: number, y1: number) => op.retangulo(e, P(e, x0, y0), P(e, x1, y1));
function poli(e: FeatureEsboco, pts: [number, number][]) {
  const ids = pts.map(([x, y]) => P(e, x, y));
  ids.forEach((id, i) => op.linha(e, id, ids[(i + 1) % ids.length]));
  return ids;
}

// --- retângulo 100 × 50 ---
{
  const d = novo();
  ret(d.esboco, 0, 0, 100, 50);
  const r = calcularDoc(d);
  const f = r.figuras[0];
  igual("retângulo: uma região", r.figuras.length, 1);
  igual("retângulo: área", f.A, 5000);
  igual("retângulo: x̄", f.x, 50);
  igual("retângulo: ȳ", f.y, 25);
  igual("retângulo: Ix' = b·h³/12", f.Ix, (100 * 50 ** 3) / 12);
  igual("retângulo: Iy' = h·b³/12", f.Iy, (50 * 100 ** 3) / 12);
  igual("retângulo: Ixy' = 0", f.Ixy, 0);
  igual("retângulo: massa = ρ·t·A", r.m, 7850 * 10 * 5000 * 1e-9);
  igual("retângulo: Ix na origem = b·h³/3", r.areaOrigem!.Ix, (100 * 50 ** 3) / 3);
  igual("retângulo: Iz de massa (placa)", r.massaCg!.Iz, (r.m * (100 ** 2 + 50 ** 2)) / 12);
  igual("retângulo: nome padrão", f.nome, "Figura 1");
}

// --- círculo, semicírculo (arco + linha), quarto de círculo ---
{
  const d = novo();
  op.circulo(d.esboco, P(d.esboco, 5, -3), 10);
  const c = calcularDoc(d).figuras[0];
  igual("círculo: área", c.A, PI * 100);
  igual("círculo: centro x", c.x, 5);
  igual("círculo: centro y", c.y, -3);
  igual("círculo: I = π·r⁴/4", c.Ix, (PI * 1e4) / 4);

  const s = novo();
  const ini = P(s.esboco, 10, 0), fim = P(s.esboco, -10, 0);
  op.arco(s.esboco, P(s.esboco, 0, 0), ini, fim);
  op.linha(s.esboco, fim, ini);
  const fs = calcularDoc(s).figuras[0];
  igual("semicírculo: área", fs.A, (PI * 100) / 2);
  igual("semicírculo: ȳ = 4r/3π", fs.y, 40 / (3 * PI));
  igual("semicírculo: x̄ = 0", fs.x, 0);
  igual("semicírculo: Ix' = (π/8 − 8/9π)·r⁴", fs.Ix, (PI / 8 - 8 / (9 * PI)) * 1e4);
  igual("semicírculo: Iy' = π·r⁴/8", fs.Iy, (PI * 1e4) / 8);

  const q = novo();
  const o = P(q.esboco, 0, 0), a = P(q.esboco, 10, 0), b = P(q.esboco, 0, 10);
  op.linha(q.esboco, o, a);
  op.arco(q.esboco, o, a, b);
  op.linha(q.esboco, b, o);
  const fq = calcularDoc(q).figuras[0];
  igual("quarto de círculo: x̄ = 4r/3π", fq.x, 40 / (3 * PI));
  igual("quarto de círculo: ȳ = 4r/3π", fq.y, 40 / (3 * PI));
  igual("quarto de círculo: Ix (origem) = π·r⁴/16", fq.Ix + fq.A * fq.y ** 2, (PI * 1e4) / 16);
}

// --- triângulo retângulo b = 30, h = 60 ---
{
  const d = novo();
  poli(d.esboco, [[0, 0], [0, 60], [30, 0]]);
  const t = calcularDoc(d).figuras[0];
  igual("triângulo: área", t.A, 900);
  igual("triângulo: x̄ = b/3", t.x, 10);
  igual("triângulo: ȳ = h/3", t.y, 20);
  igual("triângulo: Ix' = b·h³/36", t.Ix, (30 * 60 ** 3) / 36);
  igual("triângulo: Ixy' = −b²h²/72", t.Ixy, -(30 ** 2 * 60 ** 2) / 72);
}

// --- chapa 100 × 100 com furo Ø40 fora do centro: o círculo de dentro é furo ---
{
  const d = novo();
  ret(d.esboco, 0, 0, 100, 100);
  op.circulo(d.esboco, P(d.esboco, 70, 50), 20);
  const r = calcularDoc(d);
  const Af = PI * 400, A = 1e4 - Af;
  igual("furo: duas regiões", r.figuras.length, 2);
  igual("furo: o círculo é furo", r.figuras.find((f) => f.A < 2000)!.furo, true);
  igual("furo: área líquida", r.A, A);
  igual("furo: X = ΣA·x/ΣA", r.cg!.x, (1e4 * 50 - Af * 70) / A);
  igual("furo: Y = 50", r.cg!.y, 50);
  igual("furo: memória com chapa (+) e furo (−)", r.linhas.map((l) => Math.sign(l.A)).join(), "1,-1");
  igual("furo: Ix = b·h³/12 − π·r⁴/4", r.areaCentroide!.Ix, 1e8 / 12 - (PI * 20 ** 4) / 4);
  // o círculo vira sólido (peça encaixada): volta a área cheia
  const chaveFuro = r.figuras.find((f) => f.furo)!.chave;
  d.regioes[chaveFuro].furo = false;
  const r2 = calcularDoc(d);
  igual("furo → sólido: área cheia", r2.A, 1e4);
  igual("furo → sólido: X = 50", r2.cg!.x, 50);
}

// --- figuras encostadas (retângulo + triângulo com vértices em comum) e linha que divide ---
{
  const d = novo();
  const e = d.esboco;
  const a = P(e, 0, 0), b = P(e, 120, 0), c = P(e, 120, 80), dd = P(e, 0, 80), t = P(e, 180, 0);
  op.linha(e, a, b);
  op.linha(e, b, c);
  op.linha(e, c, dd);
  op.linha(e, dd, a);
  op.linha(e, b, t);
  op.linha(e, t, c);
  const r = calcularDoc(d);
  igual("encostadas: duas regiões", r.figuras.length, 2);
  igual("encostadas: áreas", r.figuras.map((f) => Math.round(f.A)).sort((x, y) => x - y).join(), "2400,9600");
  igual("encostadas: X", r.cg!.x, (9600 * 60 + 2400 * 140) / 12000);
  igual("encostadas: nenhuma é furo", r.figuras.some((f) => f.furo), false);

  const s = novo();
  ret(s.esboco, 0, 0, 100, 40);
  op.linha(s.esboco, P(s.esboco, 30, 0), P(s.esboco, 30, 40));
  const rs = calcularDoc(s);
  igual("linha com as pontas nas bordas divide o retângulo", rs.figuras.map((f) => Math.round(f.A)).sort((x, y) => x - y).join(), "1200,2800");
  igual("dividido: X igual ao inteiro", rs.cg!.x, 50);
  // círculo atravessando a borda: vira três regiões, área = união
  const u = novo();
  ret(u.esboco, 0, 0, 100, 100);
  op.circulo(u.esboco, P(u.esboco, 100, 50), 20);
  const ru = calcularDoc(u);
  igual("círculo sobre a borda: três regiões", ru.figuras.length, 3);
  igual("círculo sobre a borda: área da união", ru.A, 1e4 + (PI * 400) / 2);
  igual("círculo sobre a borda: X da união", ru.cg!.x, (1e4 * 50 + (PI * 200) * (100 + 80 / (3 * PI))) / (1e4 + PI * 200));
}

// --- elipse e spline fechada ---
{
  const d = novo();
  const e = d.esboco;
  const c = P(e, 10, 20);
  e.geos.push({ id: "el", tipo: "elipse", c, m1: P(e, 40, 20), n1: P(e, 10, 30) } as FeatureEsboco["geos"][number]);
  const f = calcularDoc(d).figuras[0];
  igual("elipse: área = π·a·b", f.A, PI * 30 * 10);
  igual("elipse: Ix' = π·a·b³/4", f.Ix, (PI * 30 * 1000) / 4);
  igual("elipse: Iy' = π·a³·b/4", f.Iy, (PI * 27000 * 10) / 4);
  // spline: a quadratura de Green coincide com o polígono bem fino da mesma curva
  const s = novo();
  const ids = [[0, 0], [50, -10], [80, 30], [40, 60], [0, 0]].map(([x, y]) => P(s.esboco, x, y));
  ids[4] = ids[0];
  op.spline(s.esboco, ids);
  const rs = regioesDoEsboco(s.esboco).regioes;
  igual("spline fechada: uma região", rs.length, 1);
  igual("spline fechada: área como o polígono amostrado", rs[0].contorno.A, integraisPoligono(rs[0].poligono).A, 5e-3);
}

// --- modo massa por figura ---
{
  const d = novo();
  d.material.modo = "massa";
  ret(d.esboco, 0, 0, 10, 10);
  op.circulo(d.esboco, P(d.esboco, 40, 5), 5);
  const { regioes } = regioesDoEsboco(d.esboco);
  nomearRegioes(regioes, d.regioes);
  const falta = calcular(regioes, d.regioes, d.material);
  igual("massa: sem massa não há CG", falta.cg, null);
  igual("massa: aviso", /Falta a massa/.test(falta.avisos.join()), true);
  for (const r of regioes) d.regioes[r.chave].massa = r.liquida.A > 90 ? 2 : 1;
  const r = calcularDoc(d);
  igual("massa: total", r.m, 3);
  igual("massa: X = Σm·x/Σm", r.cg!.x, (2 * 5 + 1 * 40) / 3);
  igual("massa: centroide de área é outro", r.centroide!.x, (100 * 5 + 25 * PI * 40) / (100 + 25 * PI));
  igual("massa: Iz pelo CG", r.massaCg!.Iz, (2 * 200) / 12 + 2 * (5 - r.cg!.x) ** 2 + (1 * 25) / 2 + 1 * (40 - r.cg!.x) ** 2);
}

// --- arquivo: ida e volta e conversão da versão 1 ---
{
  const d = docNovo();
  ret(d.cg2d.esboco, 0, 0, 10, 10);
  const lido = validarDoc(JSON.parse(JSON.stringify(d)));
  igual("arquivo: ida e volta", JSON.stringify(lido), JSON.stringify(d));
  const v1 = validarDoc({ versao: 1, nome: "Antigo", modulo: "cg2d", cg2d: { figuras: [{ tipo: "retangulo", x: 0, y: 0, l: 100, a: 50 }, { tipo: "setor", cx: 50, cy: 50, r: 20, a0: 0, varre: 180 }], cotas: [], material: { modo: "densidade", densidade: 7850, espessura: 1 } } });
  const r = calcularDoc(v1.cg2d);
  igual("versão 1: vira esboço com duas regiões", r.figuras.length, 2);
  igual("versão 1: área total", r.A, 5000 + (PI * 400) / 2);
  let erro = "";
  try {
    validarDoc({ formato: "outro" });
  } catch (z) {
    erro = (z as Error).message;
  }
  igual("arquivo inválido recusado", /não é um cálculo/.test(erro), true);
}

// --- catálogo por matéria e busca da lupa ---
{
  const nomes = (t: string) => buscarCalculadoras(t).flatMap((m) => m.calculadoras.map((c) => c.id)).join();
  igual("busca vazia: as seis matérias", buscarCalculadoras("").length, 6);
  igual("busca sem acento acha 'Equação do 2º grau'", nomes("equacao 2"), "eq2");
  igual("busca por palavra-chave (bhaskara)", nomes("Bhaskara"), "eq2");
  igual("busca por 'centroide'", nomes("centróide"), "cg2d");
  igual("busca por 3x3 acha Cramer e Gauss", nomes("3x3"), "cramer,gauss,mult");
  igual("busca pelo nome da matéria", nomes("dinâmica"), "newton,plano,atrito,trabalho");
  igual("busca sem resultado", buscarCalculadoras("xyzw").length, 0);
  igual("todas as calculadoras pedidas no catálogo", MATERIAS.flatMap((m) => m.calculadoras).length, 16);
  igual("busca 'bhaskara' também acha o editor? não", nomes("primitiva"), "integralIndefinida");
}

// --- calculadoras de álgebra, matrizes e física ---
{
  const R = (id: string, v: Valores = {}) => CALCULADORAS[id].resolver({ ...valoresDe(CALCULADORAS[id]), ...v });
  igual("fração 2,5 = 5/2", fracao(2.5), "5/2");
  igual("fração de 1/3", fracao(-1 / 3), "−1/3");
  igual("fração de π: nenhuma", fracao(Math.PI), null);
  igual("1º grau: 2x + 3 = 11 → x = 4", R("eq1").numeros.x, 4);
  igual("1º grau: 3x − 1 = x + 4 → x = 5/2", R("eq1", { a: 3, b: -1, c: 1, d: 4 }).numeros.x, 2.5);
  igual("1º grau: 0x = 0 → ℝ", R("eq1", { a: 1, b: 1, c: 1, d: 1 }).textos.solucao, "R");
  igual("1º grau: 0x = 3 → ∅", R("eq1", { a: 1, b: 1, c: 1, d: 4 }).textos.solucao, "vazio");
  const e2 = R("eq2");
  igual("2º grau: x² − 5x + 6 → Δ = 1", e2.numeros.delta, 1);
  igual("2º grau: raízes 2 e 3", `${e2.numeros.x1} ${e2.numeros.x2}`, "2 3");
  igual("2º grau: vértice (2,5; −0,25)", `${e2.numeros.xv} ${e2.numeros.yv}`, "2.5 -0.25");
  igual("2º grau: Δ < 0 → complexas −1 ± 2i", (() => { const x = R("eq2", { a: 1, b: 2, c: 5 }).numeros; return `${x.re} ${x.im}`; })(), "-1 2");
  igual("2º grau: raiz dupla", R("eq2", { a: 1, b: -4, c: 4 }).numeros.x1, 2);
  igual("2º grau com a = 0 vira 1º grau", R("eq2", { a: 0, b: 2, c: -8 }).numeros.x, 4);
  const sis = R("sistemas");
  igual("sistema 3×3: x, y, z = 1, 2, 3", [sis.numeros.x, sis.numeros.y, sis.numeros.z].map((x) => Math.round(x * 1e9) / 1e9).join(), "1,2,3");
  igual("sistema SPI", R("sistemas", { m: [[1, 1, 2], [2, 2, 4]] }).textos.tipo, "SPI");
  igual("sistema SI", R("sistemas", { m: [[1, 1, 2], [1, 1, 5]] }).textos.tipo, "SI");
  const s4 = R("sistemas", { m: [[1, 0, 0, 1, 2], [0, 2, 0, 0, 4], [0, 0, 3, 0, 9], [1, 1, 1, 0, 6]] }).numeros;
  igual("sistema 4×4", [s4["x₁"], s4["x₂"], s4["x₃"], s4["x₄"]].map((x) => Math.round(x * 1e9) / 1e9).join(), "1,2,3,1");
  const cr = R("cramer");
  igual("Cramer: D = −1", cr.numeros.D, -1);
  igual("Cramer: x, y, z = 2, 3, −1", [cr.numeros.x, cr.numeros.y, cr.numeros.z].map((x) => Math.round(x * 1e9) / 1e9).join(), "2,3,-1");
  igual("Cramer: D = 0 → SI", R("cramer", { m: [[1, 1, 1, 1], [2, 2, 2, 5], [1, 0, 1, 1]] }).textos.tipo, "SI");
  const ga = R("gauss");
  igual("Gauss: x, y, z = 2, 3, −1", [ga.numeros.x, ga.numeros.y, ga.numeros.z].map((x) => Math.round(x * 1e9) / 1e9).join(), "2,3,-1");
  igual("Gauss com pivô zero (troca de linha)", (() => { const x = R("gauss", { m: [[0, 1, 1, 5], [1, 0, 1, 4], [1, 1, 0, 3]] }).numeros; return [x.x, x.y, x.z].map((q) => Math.round(q * 1e9) / 1e9).join(); })(), "1,2,3");
  // E3 da aferição: o que conta como zero não depende da unidade de cada linha ou coluna
  {
    const resp = (id: string, m: number[][]) => {
      const r = R(id, { m }), n = m.length, nomes = n > 3 ? ["x₁", "x₂", "x₃", "x₄", "x₅", "x₆"] : ["x", "y", "z"];
      return r.textos.tipo === "SPD" ? nomes.slice(0, n).map((v) => +r.numeros[v].toPrecision(9)).join() : r.textos.tipo;
    };
    const misto = [[1e4, 0, 0, 2e4], [0, 1, 0, 300], [0, 0, 1e-3, 4]];
    const base = [[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]];
    const vezes = (m: number[][], l: number[], c: number[]) => m.map((q, i) => q.map((x, j) => +`${x}e${l[i] + c[j]}`));
    for (const id of ["sistemas", "cramer", "gauss"]) {
      igual(`E3 ${id}: 10⁴x = 2·10⁴; y = 300; 10⁻³z = 4`, resp(id, misto), "2,300,4000");
      igual(`E3 ${id}: coeficientes na casa de 10⁻⁴`, resp(id, vezes(base, [-4, -4, -4], [0, 0, 0, 0])), "2,3,-1");
      igual(`E3 ${id}: coeficientes na casa de 10⁻⁹`, resp(id, vezes(base, [-9, -9, -9], [0, 0, 0, 0])), "2,3,-1");
      igual(`E3 ${id}: uma linha em Pa, outra em 10⁻⁶`, resp(id, vezes(base, [11, 0, -6], [0, 0, 0, 0])), "2,3,-1");
      igual(`E3 ${id}: incógnitas em unidades diferentes`, resp(id, vezes(base, [0, 0, 0], [8, 0, -8, 0])), "2e-8,3,-100000000");
      // o outro lado: sem solução única continua sem, em qualquer unidade e com decimais que não fecham em binário
      const semUnica = id === "cramer" ? "SPI?" : "SPI";
      for (const [nome, l] of [["unidade", [0, 0, 0]], ["décimos", [-1, -1, -1]], ["linhas misturadas", [11, -7, 0]]] as [string, number[]][]) {
        igual(`E3 ${id}: indeterminado, ${nome}`, resp(id, vezes([[1, 2, 3, 6], [4, 5, 6, 15], [7, 8, 9, 24]], l, [0, 0, 0, 0])), semUnica);
        igual(`E3 ${id}: impossível, ${nome}`, resp(id, vezes([[1, 2, 3, 1], [4, 5, 6, 1], [7, 8, 9, 2]], l, [0, 0, 0, 0])), "SI");
      }
      igual(`E3 ${id}: 1/3 digitado como conta continua indeterminado`, resp(id, [[1 / 3, 1, 2, 3], [1, 3, 6, 9], [1, 1, 1, 1]]), semUnica);
    }
    igual("E3 sistemas: 2,1·10¹¹x = 4,2·10⁸; y = 3", resp("sistemas", [[2.1e11, 0, 4.2e8], [0, 1, 3]]), "0.002,3");
    const cm = R("cramer", { m: misto });
    igual("E3 cramer: D na tela", cm.destaques.find((d) => d[0] === "D")?.[1], "10");
    const pequeno = R("cramer", { m: vezes(base, [-5, -5, -5], [0, 0, 0, 0]) });
    igual("E3 cramer: D = −10⁻¹⁵ não aparece como 0", pequeno.destaques.find((d) => d[0] === "D")?.[1], "−1 × 10⁻¹⁵");
    igual("E3 cramer: nem na conta de x", pequeno.passos.find((q) => q.titulo === "Regra de Cramer")?.linhas?.[0], "x = Dx / D = −2 × 10⁻¹⁵ / (−1 × 10⁻¹⁵) = 2");
    igual("E3 sistemas: coeficiente pequeno não some da solução geral", R("sistemas", { m: [[2e11, -1, 0], [4e11, -2, 0]] }).passos.at(-1)?.linhas?.[0], "x = 5 × 10⁻¹²·y");
    igual("E3 gauss: pivô 10⁻¹⁴ troca de linha", resp("gauss", [[1e-14, 1, 1, 2], [1, 1, 1, 3], [1, 2, -1, 2]]), "1,1,1");
    const hilbert = Array.from({ length: 6 }, (_, i) => [...Array.from({ length: 6 }, (_, j) => 1 / (i + j + 1)), 1]);
    igual("E3 sistemas: Hilbert 6×6 é determinado", R("sistemas", { m: hilbert }).numeros["x₆"], 2772, 1e-4);
  }
  const mu = R("mult").numeros;
  igual("multiplicação (2×3)·(3×2)", [mu.c11, mu.c12, mu.c21, mu.c22].join(), "58,64,139,154");
  igual("multiplicação com dimensões erradas", R("mult", { A: [[1, 2]], B: [[1, 2]] }).avisos.length, 1);
  igual("inequação x² − 5x + 6 < 0", R("inequacoes").textos.solucao, "]2; 3[");
  igual("inequação x² − 5x + 6 ≥ 0", R("inequacoes", { op: ">=" }).textos.solucao, "]−∞; 2] ∪ [3; +∞[");
  igual("inequação −2x + 4 > 0 (1º grau, inverte)", R("inequacoes", { grau: "1", op: ">", a: -2, b: 4, c: 0 }).textos.solucao, "]−∞; 2[");
  igual("inequação x² + 1 < 0 → ∅", R("inequacoes", { a: 1, b: 0, c: 1 }).textos.solucao, "∅");
  igual("inequação (x−2)² > 0", R("inequacoes", { op: ">", a: 1, b: -4, c: 4 }).textos.solucao, "ℝ − {2}");
  igual("Newton: a = F/m = 5", R("newton", { calc: "a", F: 50, m: 10 }).numeros.a, 5);
  igual("Newton: F = m·a", R("newton", { calc: "F", m: 3, a: 4 }).numeros.F, 12);
  const fr = R("newton", { modo: "forcas", m: 10 }).numeros;
  igual("Newton: resultante 3-4-5 → 50 N", fr.R, 50);
  igual("Newton: a = 5 m/s²", fr.a, 5);
  const pl = R("plano").numeros;
  igual("plano: P∥ = m·g·sen 30°", pl.Px, 10 * 9.81 * 0.5);
  igual("plano: escorrega (tg 30° > 0,3)", pl.move, 1);
  igual("plano: a = g(sen θ − μc cos θ)", pl.a, 9.81 * (0.5 - 0.2 * Math.cos(Math.PI / 6)));
  igual("plano: parado com μe = 0,7", R("plano", { us: 0.7 }).numeros.move, 0);
  igual("plano: ângulo crítico", R("plano", { us: 1 }).numeros.thetaC, 45);
  const at = R("atrito").numeros;
  igual("atrito: 60 N > 49,05 N → move", at.move, 1);
  igual("atrito: a = (60 − 0,4·98,1)/10", at.a, (60 - 0.4 * 98.1) / 10);
  igual("atrito: força inclinada reduz a normal", R("atrito", { th: 30 }).numeros.N, 98.1 - 30);
  igual("trabalho: F·d", R("trabalho").numeros.W, 500);
  igual("trabalho: 60° → metade", R("trabalho", { th: 60 }).numeros.W, 250);
  igual("trabalho: ΔEc", R("trabalho", { modo: "cinetica" }).numeros.W, 100);
  igual("trabalho do peso na subida", R("trabalho", { modo: "peso" }).numeros.W, -2 * 9.81 * 5);
  // E4 da aferição: 2º grau com Δ pequeno ou raízes de tamanhos muito diferentes (esperados: conta com 60 algarismos, fora do app)
  const rel = (nome: string, obtido: number | undefined, esperado: number, tol = 1e-14) => igual(nome, (obtido ?? NaN) / esperado, 1, tol);
  {
    const casos: [string, number, number, number, number, number, number, number][] = [
      // a, b, c → Δ, x₁, x₂, yv
      ["10⁻⁵x² + 10⁻⁶x + 2·10⁻⁸", 1e-5, 1e-6, 2e-8, 2e-13, -0.072360679774997896, -0.027639320225002102, -5e-9],
      ["x² + 10⁷x + 1", 1, 1e7, 1, 99999999999996, -9999999.9999998994, -1.00000000000001e-7, -24999999999999],
      ["x² − 10⁸x + 1", 1, -1e8, 1, 9999999999999996, 1e-8, 99999999.999999985, -2499999999999999],
      ["x² − 10⁻¹³", 1, 0, -1e-13, 4e-13, -3.1622776601683792e-7, 3.1622776601683792e-7, -1e-13],
      ["3x² + 10⁹x − 7", 3, 1e9, -7, 1000000000000000084, -333333333.33333331, 7e-9, -83333333333333344],
      ["10⁻¹¹x² − 3·10⁻¹¹x + 2·10⁻¹¹", 1e-11, -3e-11, 2e-11, 1e-22, 1, 2, -2.5e-12],
      ["inteiros grandes com Δ = 1", 1, 180000001, 8100000090000000, 1, -90000001, -90000000, -0.25],
      ["inteiros com Δ = 16 e b² acima de 2⁵³", 94906265, 189812534, 94906269, 16, -1.0000000421468487, -1, -4.214684878811741e-8],
      ["raízes −1,0000002 e −1", 1, 2.0000002, 1.0000002, 4e-14, -1.0000002, -1, -1e-14],
    ];
    for (const [nome, a, b, c, delta, x1, x2, yv] of casos) {
      const n = R("eq2", { a, b, c }).numeros, i = R("inequacoes", { a, b, c, op: "<" });
      // com decimais e raízes quase iguais, o próprio dado digitado só garante parte dos algarismos
      const tol = Number.isInteger(a) && Number.isInteger(b) && Number.isInteger(c) ? 2e-15 : delta < 1e-13 && a === 1 && b ? 5e-2 : 1e-12;
      rel(`E4: Δ de ${nome}`, n.delta, delta, tol);
      rel(`E4: x₁ de ${nome}`, n.x1, x1, Math.min(tol, 1e-8));
      rel(`E4: x₂ de ${nome}`, n.x2, x2, Math.min(tol, 1e-8));
      rel(`E4: yv de ${nome}`, n.yv, yv, tol);
      igual(`E4: inequação com as mesmas raízes, ${nome}`, `${i.numeros.r1} ${i.numeros.r2}`, `${n.x1} ${n.x2}`);
    }
    // o outro lado: raiz dupla continua dupla, com decimais que não fecham em binário e com números grandes
    for (const [a, b, c, x] of [[0.1, 0.2, 0.1, -1], [0.7, -4.2, 6.3, 3], [1, 2.0000002, 1.00000020000001, -1.0000001], [1 / 3, 2 / 3, 1 / 3, -1], [1e-7, -2e-7, 1e-7, 1], [1.21e12, -2.2e6, 1, 1 / 1.1e6]]) {
      const n = R("eq2", { a, b, c }).numeros;
      igual(`E4: raiz dupla de ${a}x² + ${b}x + ${c}`, `${n.delta} ${n.x1 === n.x2} ${n.yv}`, "0 true 0");
      rel(`E4: valor da raiz dupla de ${a}x² + ${b}x + ${c}`, n.x1, x);
    }
    const im = R("eq2", { a: 1, b: 0, c: 1e-13 });
    rel("E4: x² + 10⁻¹³ tem raízes complexas", im.numeros.im, 3.1622776601683792e-7);
    igual("E4: x² + 10⁻¹³ na tela", im.destaques.find((d) => d[0] === "Complexas")?.[1], "0 ± 3,162 × 10⁻⁷·i");
    igual("E4: 10⁻⁵x² + 10⁻⁶x + 2·10⁻⁸ < 0 tem intervalo", R("inequacoes", { a: 1e-5, b: 1e-6, c: 2e-8 }).textos.solucao.startsWith("]−0,07"), true);
    igual("E4: Δ de x² − 10⁻¹³ não aparece como 0", R("eq2", { a: 1, b: 0, c: -1e-13 }).passos[1].linhas?.[1], "Δ = 0² − 4·1·(−1 × 10⁻¹³) = 4 × 10⁻¹³");
    igual("E4: raiz zero", (() => { const n = R("eq2", { a: 1, b: -3, c: 0 }).numeros; return `${n.x1} ${n.x2}`; })(), "0 3");
    igual("E4: 10⁻¹¹x² não vira 1º grau", R("eq2", { a: 1e-11, b: 1, c: 0 }).avisos.length, 0);
    igual("E4: com a < 0 o passo de Bhaskara dá a raiz que mostra", R("eq2", { a: -1, b: 0, c: 4 }).passos.find((q) => q.titulo.startsWith("Fórmula"))?.linhas?.slice(1).join(" | "), "x₁ = (0 + 4) / (−2) = −2 | x₂ = (0 − 4) / (−2) = 2");
    igual("E4: 1º grau, 10⁻¹¹x = 10⁻¹¹", R("eq1", { a: 1e-11, b: 0, c: 0, d: 1e-11 }).numeros.x, 1);
    igual("E4: 1º grau, 0,3x = (0,1 + 0,2)x + 1 é impossível", R("eq1", { a: 0.3, b: 0, c: 0.1 + 0.2, d: 1 }).textos.solucao, "vazio");
  }
  // E5 da aferição: número pequeno aparece com 4 algarismos significativos
  {
    const tela = (d: number) => R("eq1", { a: 1, b: 0, c: 0, d }).destaques[0][1].replace(/ \(.*/, "");
    for (const [d, t] of [[0.00015, "0,00015"], [0.000149, "0,000149"], [0.00149, "0,00149"], [0.00055, "0,00055"], [0.000335462628, "0,0003355"], [-0.0012345678, "−0,001235"], [0.0123456, "0,01235"], [0.00099996, "0,001"], [0.123456, "0,1235"], [12.345678, "12,3457"], [1234.56789, "1.234,5679"], [1e-4, "0,0001"], [9.9999e-5, "1 × 10⁻⁴"], [-2.34567e-5, "−2,346 × 10⁻⁵"], [3.4e12, "3,4 × 10¹²"], [0, "0"]] as [number, string][]) igual(`E5: ${d} na tela`, tela(d), t);
    igual("E5: aceleração 0,00015 m/s²", R("newton", { calc: "a", F: 0.0003, m: 2 }).destaques[0][1], "0,00015 m/s²");
    igual("E5: tangente a e⁻ˣ em 8", CALCULO.derivada.resolver({ f: "e^(-x)", x: "x", ordem: "1", x0: "8" }).destaques.at(-1)?.[1], "y = −0,0003355x + 0,003019");
  }
  // E8 da aferição: a fração ao lado do número é igual a ele
  for (const v of [100000.1234567, 123456.7891, 25000.31831, 0.333333333, 0.33333333333333, 2.7182818284, 1234567890.1234567, 1e5 * PI]) igual(`E8: ${v} não é fração`, fracao(v), null);
  for (const [v, t] of [[100000 / 3, "100000/3"], [1e9 / 7, "1000000000/7"], [25000.125, "200001/8"], [1234567890.125, "9876543121/8"], [0.142857142857143, "1/7"], [8325106 / 333, "8325106/333"], [0.1 + 0.2, "3/10"], [1 - 2 / 3, "1/3"], [-0.001, "−1/1000"], [123456.75, "493827/4"], [Math.sin(PI / 6), "1/2"]] as [number, string][]) igual(`E8: ${v} = ${t}`, fracao(v), t);
  // E7 da aferição: atrito com entrada que não existe avisa e não dá resultado
  {
    const nada = (r: { avisos: string[]; destaques: unknown[]; svg?: string; numeros: Record<string, number> }, motivo: RegExp) => `${r.avisos.some((a) => motivo.test(a))} ${r.destaques.length} ${r.svg ?? "sem desenho"} ${Object.keys(r.numeros).length}`;
    for (const id of ["plano", "atrito"]) {
      // 60 N (ou 10·9,81·sen 60° = 84,96 N) vencem o atrito máximo: 0,5·98,1 = 49,05 N (ou 0,5·49,05)
      const anda = R(id, { us: 0.5, uk: 0.9, F: id === "plano" ? 0 : 60, th: id === "plano" ? 60 : 0 }), para = R(id, { us: 0.8, uk: 0.9 });
      igual(`E7 ${id}: μc 0,9 > μe 0,5 avisa e não dá atrito nem aceleração`, `${/cinético não pode ser maior.*μc = 0,9 e μe = 0,5/.test(anda.avisos.join())} ${anda.numeros.move} ${anda.numeros.a} ${anda.numeros.fat}`, "true 1 undefined undefined");
      igual(`E7 ${id}: μc > μe, mas parado: vale, com aviso`, `${para.avisos.length} ${para.numeros.move} ${para.numeros.a}`, "1 0 0");
      igual(`E7 ${id}: μe negativo`, nada(R(id, { us: -0.5, uk: -0.6 }), /negativo/), "true 0 sem desenho 0");
      igual(`E7 ${id}: só μc negativo`, nada(R(id, { us: 0.5, uk: -0.1 }), /negativo/), "true 0 sem desenho 0");
      igual(`E7 ${id}: g negativa`, nada(R(id, { g: -9.81 }), /gravidade/), "true 0 sem desenho 0");
      igual(`E7 ${id}: massa negativa`, nada(R(id, { m: -1 }), /massa/), "true 0 sem desenho 0");
      igual(`E7 ${id}: μc = μe vale`, R(id, { us: 0.3, uk: 0.3 }).avisos.length, 0);
      igual(`E7 ${id}: sem atrito vale`, `${R(id, { us: 0, uk: 0 }).avisos.length} ${R(id, { us: 0, uk: 0 }).numeros.fat}`, "0 0");
    }
    for (const th of [-36.87, 90.5, 120, 180]) igual(`E7 plano: θ = ${th}°`, nada(R("plano", { th }), /de 0° .* a 90°/), "true 0 sem desenho 0");
    for (const th of [0, 90]) igual(`E7 plano: θ = ${th}° vale`, R("plano", { th }).avisos.length, 0);
    // F empurrando para trás a 180°: 60 N contra 0,5·98,1; o atrito aponta para a frente
    const tras = R("atrito", { th: 180 });
    igual("E7 atrito: F a 180° move como a 0°", tras.numeros.a, (60 - 39.24) / 10);
    const setaFat = (r: { svg?: string }) => { const m = /x1="([\d.]+)" y1="145.0" x2="([\d.]+)"/.exec(r.svg ?? ""); return m ? Math.sign(+m[2] - +m[1]) : 0; };
    igual("E7 atrito: seta do atrito contra F", `${setaFat(R("atrito"))} ${setaFat(tras)}`, "-1 1");
  }
  // E9 da aferição: trabalho nulo não é motor nem resistente
  {
    const tipo = (v: Valores) => { const r = R("trabalho", v); return `${r.numeros.W} ${r.passos[0].linhas?.[1]}`; };
    for (const [th, t] of [[90, "90"], [-90, "−90"], [270, "270"], [-270, "−270"], [450, "450"], [-450, "−450"]] as [number, string][]) igual(`E9: θ = ${th}°`, tipo({ F: 1e6, d: 1000, th }), `0 θ = ${t}°: a força é perpendicular ao deslocamento e não realiza trabalho.`);
    igual("E9: F = 0", tipo({ F: 0, th: 180 }), "0 Trabalho nulo: sem força ou sem deslocamento.");
    igual("E9: θ = 0° continua motor", /motor/.test(tipo({})), true);
    igual("E9: θ = −180° continua resistente", /^-500 .*resistente/.test(tipo({ th: -180 })), true);
    igual("E9: θ = 89,99° é motor", /motor/.test(tipo({ th: 89.99 })), true);
  }
  // E10 da aferição: massa que não existe, derivada onde f não existe e tg(π/2)
  {
    const recusa = (id: string, v: Valores, motivo: RegExp) => { const r = R(id, v); return `${r.avisos.some((a) => motivo.test(a))} ${r.destaques.length} ${Object.keys(r.numeros).length}`; };
    igual("E10 Newton: m de −10 N e 2 m/s²", recusa("newton", { calc: "m", F: -10, a: 2 }, /sinais opostos/), "true 0 0");
    igual("E10 Newton: m de 0 N e 2 m/s²", recusa("newton", { calc: "m", F: 0, a: 2 }, /F = 0/), "true 0 0");
    igual("E10 Newton: m de −10 N e −2 m/s² vale 5 kg", R("newton", { calc: "m", F: -10, a: -2 }).numeros.m, 5);
    igual("E10 Newton: F com massa negativa", recusa("newton", { calc: "F", m: -5, a: 2 }, /massa/), "true 0 0");
    const forcas = R("newton", { modo: "forcas", m: -5 });
    igual("E10 Newton: várias forças com massa negativa dá só a resultante", `${forcas.avisos.length} ${forcas.numeros.R} ${forcas.numeros.a}`, "1 50 undefined");
    for (const modo of ["cinetica", "peso"]) igual(`E10 trabalho, ${modo}: massa negativa`, recusa("trabalho", { modo, m: -3 }, /massa/), "true 0 0");

    const D = (f: string, x0: string, ordem = "1") => CALCULO.derivada.resolver({ f, x: "x", ordem, x0 });
    const ponto = (f: string, x0: string, ordem = "1") => { const r = D(f, x0, ordem); return `${r.destaques[1]?.[1]} ${r.destaques.length} ${r.numeros.valorNoPonto} ${r.avisos.length} ${!!r.svg}`; };
    for (const [f, a] of [["ln(x)", "-1"], ["ln(x)", "0"], ["√(x)·√(x)", "-2"], ["1/x", "0"], ["x²/x", "0"], ["tg(x)", "pi/2"], ["sec(x)", "3pi/2"], ["cotg(x)", "pi"], ["ln(sen(x))", "pi"], ["arctg(1/x)", "0"], ["1/(x - 0,1)", "0,1"], ["arcsen(x)", "2"]]) igual(`E10: ${f} não existe em ${a}`, ponto(f, a), "não existe 2 undefined 1 true");
    igual("E10: também na 2ª derivada", ponto("ln(x)", "-1", "2"), "não existe 2 undefined 1 true");
    igual("E10: e^x em 1000 estoura, mas existe", ponto("e^x", "1000"), "não calculada 2 undefined 1 true");
    igual("E10: ponto que não é número", `${D("x^2", "1/0").avisos.join()} ${D("x^2", "1/0").destaques.length}`, "Ponto: 1/0 não é um número. 1");
    // o outro lado: f existe e a derivada sai (∛x em −8: 1/(3·4); tg em 1,5: 1/cos²1,5; e^x/x em 1: 0)
    for (const [f, a, d] of [["x^(1/3)", "-8", 1 / 12], ["x^(2/3)", "-8", -1 / 3], ["tg(x)", "pi/4", 2], ["tg(x)", "1,5", 199.8500445264925], ["ln(x)", "0,1", 10], ["e^x/x", "1", 0], ["x·ln(x)", "1", 1], ["√x", "4", 0.25], ["1/x", "0,001", -1e6]] as [string, string, number][]) {
      igual(`E10: derivada de ${f} em ${a}`, D(f, a).numeros.valorNoPonto, d, 1e-10);
      igual(`E10: sem aviso para ${f} em ${a}`, D(f, a).avisos.length, 0);
    }
    const E = (eq: string) => { const r = CALCULO.editor.resolver({ eq }); return `${r.destaques.find((q) => q[0] === "Valor")?.[1]} ${r.numeros.valor} ${r.avisos.length}`; };
    for (const eq of ["tg(pi/2)", "tg(-pi/2)", "tg(5pi/2)", "sec(pi/2)", "cotg(pi)", "cossec(0)", "cotg(0)", "1/cos(pi/2)", "ln(sen(pi))", "1/0", "√(-4)", "√(-2)·√(-2)", "0·ln(0)"]) igual(`E10: ${eq} não existe`, E(eq), "não existe undefined 1");
    igual("E10: e^1000 é grande demais, não inexistente", E("e^1000"), "grande demais undefined 1");
    for (const [eq, val] of [["tg(pi/4)", 1], ["tg(pi)", 0], ["cotg(pi/2)", 0], ["(-8)^(1/3)", -2], ["ln(1)", 0], ["tg(1,57)", 1255.7655915007897], ["sec(pi)", -1]] as [string, number][]) igual(`E10: ${eq}`, CALCULO.editor.resolver({ eq }).numeros.valor, val, 1e-9);
  }
  igual("todas as calculadoras do catálogo existem", MATERIAS.flatMap((m) => m.calculadoras).every((c) => c.id === "cg2d" || CALCULADORAS[c.id] || CALCULO[c.id]), true);
}

// --- expressões: leitura, simplificação e impressão ---
{
  const T = (s: string) => texto(simplificar(ler(s)));
  igual("lê 2x + 3x = 5x", T("2x + 3x"), "5x");
  igual("frações exatas: x/3 + x/6 = x/2", T("x/3 + x/6"), "x/2");
  igual("potências: x²·x³ = x⁵", T("x^2·x^3"), "x⁵");
  igual("sobrescrito digitado: x² + x²", T("x² + x²"), "2x²");
  igual("sen 2x sem parênteses", T("sen 2x"), "sen(2x)");
  igual("sen x cos x", T("sen x cos x"), "cos(x)·sen(x)");
  igual("raiz: √(x+1)", T("√(x+1)"), "√(x + 1)");
  igual("raiz exata: √(4/9)", T("√(4/9)"), "2/3");
  igual("√2·√2 = 2", T("√2·√2"), "2");
  igual("decimal com vírgula: 0,5x", T("0,5x"), "x/2");
  igual("e^x·e^(2x) = e^(3x)", T("e^x·e^(2x)"), "e^(3x)");
  igual("ln(e) = 1", T("ln(e)"), "1");
  igual("sen(π) = 0, cos(π) = −1", `${T("sen(pi)")} ${T("cos(pi)")}`, "0 −1");
  igual("fração com denominador composto", T("1/(2x)"), "1/(2x)");
  igual("negativos: x − 3", T("x - 3"), "x − 3");
  igual("−x² (o menos vale depois da potência)", avaliar(ler("-x^2"), { x: 3 }), -9);
  igual("valor numérico", avaliar(ler("2^10 + √(16)"), {}), 1028);
  igual("|x| com barras", avaliar(ler("|x - 5|"), { x: 2 }), 3);
  igual("LaTeX de fração e raiz", latex(simplificar(ler("√x/(x+1)"))), "\\frac{\\sqrt{x}}{x + 1}");
  igual("equação com dois lados", lerEquacao("x^2 = 4").length, 2);
  let erro = "";
  try {
    ler("(x + 1");
  } catch (e) {
    erro = e instanceof ErroExpressao ? e.message : "outro";
  }
  igual("parêntese aberto avisa", erro, "Falta fechar um parêntese.");
}

// --- derivadas (resultados de tabela) ---
{
  const D = (s: string) => texto(derivar(ler(s), "x"));
  const DN = (s: string, t: number) => avaliar(derivar(ler(s), "x"), { x: t });
  igual("d(x³ − 2x)", D("x^3 - 2x"), "3x² − 2");
  igual("d(sen x) = cos x", D("sen(x)"), "cos(x)");
  igual("d(e^(x²)) = 2x·e^(x²)", D("e^(x^2)"), "2x·e^(x²)");
  igual("d(ln x) = 1/x", D("ln(x)"), "1/x");
  igual("d(√x) = 1/(2√x)", D("√x"), "1/(2√x)");
  igual("produto: d(x²·sen x)", D("x^2·sen(x)"), "x²·cos(x) + 2x·sen(x)");
  igual("cadeia: d(sen(3x))", D("sen(3x)"), "3cos(3x)");
  igual("d(tg x) = sec² x", D("tg(x)"), "sec²(x)");
  igual("d(arctg x)", D("arctg(x)"), "1/(x² + 1)");
  igual("d(2^x) = 2^x·ln 2", D("2^x"), "2^x·ln(2)");
  igual("quociente: d(ln x / x) em x = 2", DN("ln(x)/x", 2), (1 - Math.log(2)) / 4);
  igual("d(x^x) em x = 2 (logarítmica)", DN("x^x", 2), 4 * (Math.log(2) + 1));
  igual("d(ln|x|) = 1/x", D("ln(|x|)"), "1/x");
  const calc = CALCULO.derivada.resolver({ ...valoresDe(CALCULO.derivada), f: "x^3", ordem: "2", x0: "1" });
  igual("2ª derivada de x³ = 6x", calc.textos.derivada, "6x");
  igual("2ª derivada em x = 1", calc.numeros.valorNoPonto, 6);
  const tg = CALCULO.derivada.resolver({ ...valoresDe(CALCULO.derivada), f: "x^2", x0: "3" });
  igual("reta tangente de x² em 3: y = 6x − 9", tg.destaques.find((d) => d[0] === "Reta tangente")?.[1], "y = 6x − 9");
  igual("derivada mostra a regra do produto", CALCULO.derivada.resolver(valoresDe(CALCULO.derivada)).passos.some((p) => p.titulo.startsWith("Regra do produto")), true);
}

// --- integrais (primitivas conferidas derivando) ---
{
  const I = (s: string) => {
    const r = integrar(ler(s), "x");
    return r ? texto(r.F) : "—";
  };
  const ok = (s: string) => {
    const f = ler(s);
    const r = integrar(f, "x");
    return !!r && conferir(r.F, f, "x");
  };
  igual("∫x² = x³/3", I("x^2"), "x³/3");
  igual("∫(3x² + 2) = x³ + 2x", I("3x^2 + 2"), "x³ + 2x");
  igual("∫1/x = ln|x|", I("1/x"), "ln|x|");
  igual("∫e^(3x) = e^(3x)/3", I("e^(3x)"), "e^(3x)/3");
  igual("∫cos(2x) = sen(2x)/2", I("cos(2x)"), "sen(2x)/2");
  igual("∫(2x + 1)^5", I("(2x+1)^5"), "(2x + 1)⁶/12");
  igual("∫sec² x = tg x", I("sec(x)^2"), "tg(x)");
  igual("∫1/(1 + x²) = arctg x", I("1/(1 + x^2)"), "arctg(x)");
  igual("∫1/√(1 − x²) = arcsen x", I("1/√(1 - x^2)"), "arcsen(x)");
  igual("substituição: ∫2x·e^(x²)", I("2x·e^(x^2)"), "e^(x²)");
  igual("∫2x/(x² + 1) = ln(x² + 1)", I("2x/(x^2+1)"), "ln(x² + 1)");
  igual("substituição: ∫x(x² + 1)³", ok("x(x^2+1)^3"), true);
  igual("substituição: ∫sen x·cos x", ok("sen(x)·cos(x)"), true);
  igual("substituição: ∫ln(x)/x = ln²x/2", I("ln(x)/x"), "ln²(x)/2");
  igual("por partes: ∫x·e^x = x·e^x − e^x", ok("x·e^x"), true);
  igual("por partes: ∫x·cos x", ok("x·cos(x)"), true);
  igual("por partes duas vezes: ∫x²·e^x", ok("x^2·e^x"), true);
  igual("por partes: ∫x·ln x", ok("x·ln(x)"), true);
  igual("∫ln x = x·ln x − x", ok("ln(x)"), true);
  igual("cíclica: ∫e^x·sen x", ok("e^x·sen(x)"), true);
  igual("frações parciais: ∫1/(x² − 1)", ok("1/(x^2 - 1)"), true);
  igual("frações parciais: ∫(x + 3)/(x² + 3x + 2)", ok("(x + 3)/(x^2 + 3x + 2)"), true);
  igual("raiz dupla: ∫1/(x² + 2x + 1)", ok("1/(x^2 + 2x + 1)"), true);
  igual("completar quadrado: ∫1/(x² + 2x + 5)", ok("1/(x^2 + 2x + 5)"), true);
  igual("divisão: ∫(x³ + 1)/(x + 2)", ok("(x^3 + 1)/(x + 2)"), true);
  igual("∫sen²x", ok("sen(x)^2"), true);
  igual("∫sen³x (potência ímpar)", ok("sen(x)^3"), true);
  igual("∫sen(3x)·cos(x) (produto em soma)", ok("sen(3x)·cos(x)"), true);
  igual("∫tg x = −ln|cos x|", I("tg(x)"), "−ln|cos(x)|");
  igual("∫√x = 2x√x/3", ok("√x"), true);
  igual("∫a·x (parâmetro) = ax²/2", I("a·x"), "ax²/2");
  igual("polinômio expandido: ∫x(x + 1)", I("x(x + 1)"), "x³/3 + x²/2");
  igual("e^(x²) não tem primitiva elementar", integrar(ler("e^(x^2)"), "x"), null);
  igual("passos da substituição aparecem", CALCULO.integralIndefinida.resolver({ ...valoresDe(CALCULO.integralIndefinida), f: "2x·cos(x^2)" }).passos.some((p) => p.titulo.startsWith("Substituição")), true);
  igual("passos de por partes aparecem", CALCULO.integralIndefinida.resolver(valoresDe(CALCULO.integralIndefinida)).passos.some((p) => p.titulo.startsWith("Por partes")), true);
}

// --- integral definida ---
{
  const R = (f: string, a: string, b: string) => CALCULO.integralDefinida.resolver({ ...valoresDe(CALCULO.integralDefinida), f, a, b });
  igual("∫₀² x² = 8/3", R("x^2", "0", "2").textos.exato, "8/3");
  igual("∫₀^π sen x = 2", R("sen(x)", "0", "pi").textos.exato, "2");
  igual("∫₁^e 1/x = 1", R("1/x", "1", "e").textos.exato, "1");
  igual("∫₀¹ 1/(1 + x²) = π/4", R("1/(1 + x^2)", "0", "1").textos.exato, "π/4");
  igual("∫₀¹ e^(x²) numérica", R("e^(x^2)", "0", "1").numeros.valor, 1.4626517459071817, 1e-9);
  igual("imprópria avisa: ∫₋₁¹ 1/x", R("1/x", "-1", "1").avisos.some((a) => /imprópria/.test(a)), true);
  igual("troca de sinal: área total de sen em [0, 2π]", R("sen(x)", "0", "2pi").numeros.areaTotal, 4, 1e-8);
  igual("conta numérica: e^x de 0 a 1", integralNumerica(ler("e^x"), "x", 0, 1).valor, Math.E - 1, 1e-10);

  const V = (f: string, a: string, b: string) => R(f, a, b).numeros.valor;
  const mostra = (f: string, a: string, b: string) => R(f, a, b).destaques.find((d) => d[0] === "Valor")?.[1];
  // E1 da aferição: função periódica com os limites em múltiplos do período
  igual("E1: ∫ sen² em 2 períodos, exato", R("sen(x)^2", "0", "4pi").textos.exato, "2π");
  igual("E1: ∫ sen² em 2 períodos, sem aviso", R("sen(x)^2", "0", "4pi").avisos.length, 0);
  igual("E1: ∫ |sen x| de 0 a 4π (sem primitiva)", V("|sen(x)|", "0", "4pi"), 8, 1e-9);
  igual("E1: área total de sen em 10 períodos", R("sen(x)", "0", "20pi").numeros.areaTotal, 40, 1e-9);
  let erradas = 0;
  for (let k = 1; k <= 8; k++) for (let m = 1; m <= 8; m++) for (const fn of ["sen", "cos"]) if (!(Math.abs(V(`${fn}(${k}x)^2`, "0", `${m}pi`) - (m * PI) / 2) < 1e-9 * m)) erradas++;
  igual("E1: sen² e cos² (kx) de 0 a mπ, k e m de 1 a 8: erradas em 128", erradas, 0);
  igual("E1: 100 períodos", V("sen(100x)^2", "0", "2pi"), PI, 1e-9);
  igual("E1: 1.000 períodos", V("|cos(1000x)|", "0", "2pi"), 4, 1e-9);
  // primitiva que salta (−1/x) num pico estreito: a segunda conta decide, e o aviso diz por quê
  const salto = R("1/(x^2 + 10^(-30))", "-1", "1");
  igual("E1: primitiva com salto não vence a conta numérica", salto.numeros.valor, 1e15 * PI, 1e-6);
  igual("E1: o aviso cita as duas contas", salto.avisos.some((a) => /duas contas numéricas/.test(a)), true);

  // E2: descontinuidade entre os pontos da amostra
  for (const [f, a, b] of [["1/x^2", "-1", "2"], ["1/x", "-1", "2"], ["tg(x)", "0", "2"], ["sec(x)", "0", "3"], ["1/(x - 1/3)", "0", "1"], ["1/(3x - 1)^2", "0", "1"], ["1/(9x^2 - 6x + 1)", "0", "1"], ["1/(x^2 - 2)", "0", "2"], ["tg(x)", "0", "pi/2"], ["1/(1 - cos(x))", "0", "1"], ["e^(1/x)", "0", "1"], ["1/(x·ln(x))", "1", "2"]]) {
    const r = R(f, a, b);
    igual(`E2: ∫ ${f} de ${a} a ${b} diverge e avisa`, `${mostra(f, a, b)} ${Number.isFinite(r.numeros.valor)} ${r.numeros.areaTotal} ${r.avisos.some((q) => /imprópria.*diverge/.test(q))}`, "não existe (diverge) false undefined true");
  }
  // o outro lado: função contínua com pico estreito tem valor
  const pico = (w: number) => (Math.atan(1 / (3 * w)) + Math.atan(2 / (3 * w))) / w;
  igual("E2: pico de largura 10⁻⁵ fora da amostra", V("1/((x - 1/3)^2 + 10^(-10))", "0", "1"), pico(1e-5), 1e-9);
  igual("E2: pico de largura 10⁻¹⁰", V("1/((x - 1/3)^2 + 10^(-20))", "0", "1"), pico(1e-10), 1e-6);
  igual("E2: gaussiana de largura 10⁻⁵", V("e^(-10^10·(x - 1/3)^2)", "0", "1"), Math.sqrt(PI) / 1e5, 1e-9);
  igual("E2: gaussiana de largura 10⁻⁵, relativo", V("e^(-10^10·(x - 1/3)^2)", "0", "1") / (Math.sqrt(PI) / 1e5), 1, 1e-6);
  igual("E2: 1/(1,000001 − cos x) em 3 períodos", V("1/(1,000001 - cos(x))", "0", "6pi"), (6 * PI) / Math.sqrt(1.000001 ** 2 - 1), 1e-7);
  igual("E2: pico mais estreito que a conta não vira divergente", mostra("1/((x - 1/3)^2 + 10^(-32))", "0", "1"), "não foi possível decidir");
  igual("E2: furo que não altera, sen(x)/x", V("sen(x)/x", "-1", "1"), 1.8921661407343662, 1e-9);
  igual("E2: furo que não altera, sem aviso de imprópria", R("sen(x)/x", "-1", "1").avisos.some((a) => /imprópria/.test(a)), false);
  igual("E2: 1/(1 + x²) em intervalo enorme", V("1/(1 + x^2)", "0", "10^6"), Math.atan(1e6), 1e-9);
  igual("E2: f não definida em parte", /não está definida/.test(mostra("√x", "-1", "1") ?? ""), true);
  const t0 = performance.now();
  R("1/(x^2 - 2)", "0", "2");
  R("sen(1/x)^2/x", "0", "1");
  igual("E2: conta difícil tem teto (levava 4,7 s)", performance.now() - t0 < 2000, true);

  // E6: imprópria que converge
  for (const [f, a, b, ref] of [["1/√x", "0", "1", 2], ["1/√x", "1", "0", -2], ["ln(x)", "0", "1", -1], ["1/√|x - 1/3|", "0", "1", 2 * (Math.sqrt(1 / 3) + Math.sqrt(2 / 3))], ["1/√(1 - x^2)", "-1", "1", PI], ["x^(-0,9)", "0", "1", 10], ["ln(sen(x))", "0", "pi", -PI * Math.LN2]] as [string, string, string, number][]) {
    igual(`E6: ∫ ${f} de ${a} a ${b} converge`, V(f, a, b), ref, 1e-7);
    igual(`E6: ∫ ${f} avisa que é imprópria e converge`, R(f, a, b).avisos.some((q) => /imprópria.*converge/.test(q)), true);
  }
  igual("E6: 1/√x com valor exato", R("1/√x", "0", "1").textos.exato, "2");
  for (const [f, a, b] of [["1/(x·ln(x))", "0", "0,5"], ["1/(x·ln(x)^2)", "0", "0,5"], ["cos(1/x)/x", "0", "1"], ["e^(x^2)", "0", "50"]]) igual(`E6: ∫ ${f} de ${a} a ${b}: sem conclusão, diz que não decidiu`, mostra(f, a, b), "não foi possível decidir");
}

// --- editor de equações ---
{
  const r = CALCULO.editor.resolver({ eq: "x^2 + 2x + 1 = 0" });
  igual("editor: texto", r.textos.texto, "x² + 2x + 1 = 0");
  igual("editor: LaTeX", r.textos.latex, "x^{2} + 2 \\cdot x + 1 = 0".replace(" \\cdot ", ""));
  igual("editor: valor de expressão numérica", CALCULO.editor.resolver({ eq: "2^10 - 24" }).numeros.valor, 1000);
  igual("editor: ± (Bhaskara)", CALCULO.editor.resolver({ eq: "x = (−b ± √(b² − 4ac))/(2a)" }).textos.texto.includes("±"), true);
}

if (falhas) {
  console.error(`\n${falhas} falha(s) no WJCalcEng`);
  process.exit(1);
}
console.log("\nWJCalcEng: centro de gravidade 2D ok");
