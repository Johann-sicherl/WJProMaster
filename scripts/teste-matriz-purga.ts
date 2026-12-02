// Testes da fatia X2 do WJSlicer3D: matriz de purga por par de cores (src/slicer/perfis.ts `purgaDoPar`, usada nas trocas de
// src/slicer/fatiar.ts), ordem das cores da camada pela menor purga, multiplicador, purga aproveitada por par, cone de
// estabilização da torre, projeto .wjslc antigo sem matriz e o custo que chega ao orçamento. Contas conferidas à mão.
import { fatiarPlaca, ajustesPadrao, type MalhaImpressao } from "../src/slicer/fatiar";
import { maquinaPorId, materialDa, matrizDe, matrizUniforme, multiplicadorDe, purgaDoPar, type ConfigTroca, type Maquina, type Processo } from "../src/slicer/perfis";
import { filamentosPadrao, topologia } from "../src/slicer/cores";
import { campoDe, ESQUEMA } from "../src/slicer/esquema";
import { desempacotar, empacotar } from "../src/slicer/projeto";
import { bibliotecaPadrao, calcular, orcamentoVazio, sincronizarImpressao } from "../src/slicer/orcamento";

let falhas = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) falhas++;
};
const perto = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

/** Cubo de lado L com d × d quadrados por face (malha soldada). */
function cuboDiv(L: number, d: number): MalhaImpressao {
  const pos: number[] = [], tri: number[] = [], idx = new Map<string, number>();
  const v = (x: number, y: number, z: number) => {
    const k = `${x},${y},${z}`;
    let i = idx.get(k);
    if (i === undefined) {
      i = pos.length / 3;
      idx.set(k, i);
      pos.push((x * L) / d, (y * L) / d, (z * L) / d);
    }
    return i;
  };
  const face = (f: (a: number, b: number) => [number, number, number], inv: boolean) => {
    for (let a = 0; a < d; a++)
      for (let b = 0; b < d; b++) {
        const p0 = v(...f(a, b)), p1 = v(...f(a + 1, b)), p2 = v(...f(a + 1, b + 1)), p3 = v(...f(a, b + 1));
        if (inv) tri.push(p0, p2, p1, p0, p3, p2);
        else tri.push(p0, p1, p2, p0, p2, p3);
      }
  };
  face((a, b) => [a, b, 0], true);
  face((a, b) => [a, b, d], false);
  face((a, b) => [a, 0, b], false);
  face((a, b) => [a, d, b], true);
  face((a, b) => [0, a, b], true);
  face((a, b) => [d, a, b], false);
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}

const p1s = maquinaPorId("bbl-p1s"), k3 = maquinaPorId("acu-k3");
const m = cuboDiv(20, 20), top = topologia(m), nTri = m.tri.length / 3;
const faixa = (c: number[]) => {
  const r = new Uint8Array(nTri);
  for (let t = 0; t < nTri; t++) r[t] = c.filter((x) => top.centro[t * 3 + 2] > x).length;
  return r;
};
/** as 4 laterais em 4 cores: 3 trocas por camada */
const lados = new Uint8Array(nTri);
for (let t = 0; t < nTri; t++) {
  const nx = top.normal[t * 3], ny = top.normal[t * 3 + 1];
  lados[t] = nx > 0.9 ? 0 : ny > 0.9 ? 1 : nx < -0.9 ? 2 : ny < -0.9 ? 3 : 0;
}
// filamentos com materiais e preços diferentes (a purga é do filamento que entra)
const fil = filamentosPadrao("pla", 120).map((f, i) => ({ ...f, material: (["pla", "petg", "pla", "petg"] as const)[i], precoKg: [120, 150, 90, 200][i] }));
function fatiar(maq: Maquina, cores: Uint8Array | undefined, troca: Partial<ConfigTroca> = {}, mm: Partial<Processo> = {}) {
  const q = { ...maq, processo: { ...maq.processo, ...mm } };
  return fatiarPlaca([{ nome: "cubo", malha: m, posicoes: [[0, 0]], cores }], q, materialDa(q, "pla"), ajustesPadrao(q.processo), undefined, { filamentos: fil, troca: { ...maq.troca, ...troca } }).r;
}
const assinatura = (r: ReturnType<typeof fatiar>) => JSON.stringify([r.tempoS, r.volumeMm3, r.massaG, r.custo, r.trocas, r.cores]);
/** a soma das trocas por par dá os totais */
function somaConfere(r: ReturnType<typeof fatiar>) {
  const t = r.trocas, s = (f: (p: (typeof t.pares)[number]) => number) => t.pares.reduce((a, p) => a + f(p), 0);
  return s((p) => p.trocas) === t.total && perto(s((p) => p.purgaMm3), t.purgaMm3, 1e-9) && perto(s((p) => p.tempoS), t.tempoS, 1e-9) && perto(s((p) => p.aproveitadaMm3), t.purgaAproveitadaMm3, 1e-9);
}

// ---------- 1. funções puras da matriz ----------
{
  const t: ConfigTroca = { ...p1s.troca };
  ok(JSON.stringify(matrizDe(t)) === JSON.stringify(matrizUniforme(280)) && matrizDe(t)[2][2] === 0, "sem matriz: todo par usa o valor único (P1S 280 mm³), diagonal 0");
  ok(purgaDoPar(t, 0, 3) === 280 && purgaDoPar(t, 1, 1) === 0 && purgaDoPar({ ...k3.troca }, 3, 0) === 250, "padrão por impressora: P1S 280 e Kobra 3 250 em todos os pares; mesma cor não purga");
  const mz = matrizUniforme(280);
  mz[0][1] = 500;
  mz[1][0] = 120;
  const t2: ConfigTroca = { ...t, matriz: mz, multiplicador: 1.5 };
  ok(purgaDoPar(t2, 0, 1) === 750 && purgaDoPar(t2, 1, 0) === 180 && purgaDoPar(t2, 2, 3) === 420 && multiplicadorDe(t2) === 1.5, "matriz editada × multiplicador (500 × 1,5 = 750; 120 × 1,5 = 180; 280 × 1,5 = 420)");
  const torta = { ...t, matriz: [[0, -5], [Number.NaN]] as number[][], multiplicador: -2 };
  ok(purgaDoPar(torta, 0, 1) === 280 && purgaDoPar(torta, 1, 0) === 280 && purgaDoPar(torta, 3, 2) === 280 && multiplicadorDe(torta) === 1, "matriz incompleta ou inválida: a casa cai no valor único e o multiplicador em 1");
}

// ---------- 2. matriz de valor único = resultado de antes (nenhum caso muda) ----------
{
  let iguais = 0, total = 0;
  for (const maq of [p1s, k3])
    for (const cores of [undefined, faixa([10]), faixa([5, 10, 15]), lados]) {
      total++;
      const a = fatiar(maq, cores), b = fatiar(maq, cores, { matriz: matrizUniforme(maq.troca.purgaMm3), multiplicador: 1 });
      if (assinatura(a) === assinatura(b)) iguais++;
    }
  ok(iguais === total, `matriz com o valor único em todos os pares dá o mesmo resultado de antes (${iguais} de ${total}: sem pintura, 2 cores, 4 faixas, 4 laterais; P1S e Kobra 3)`);
}

// ---------- 3. custo por par de cores ----------
{
  // 2 cores em faixa: 1 troca 1 → 2 na camada de 10 mm
  const base = fatiar(p1s, faixa([10]));
  const mz = matrizUniforme(280);
  mz[0][1] = 500;
  mz[1][0] = 10; // não é usado (não há troca 2 → 1)
  const r = fatiar(p1s, faixa([10]), { matriz: mz });
  const par = r.trocas.pares;
  const dens2 = materialDa(p1s, "petg").densidade;
  ok(par.length === 1 && par[0].de === 0 && par[0].para === 1 && par[0].trocas === 1 && par[0].purgaMm3 === 500, "2 cores: um par (1 → 2), 1 troca, purga 500 mm³ (da matriz)");
  ok(perto(r.trocas.tempoS - base.trocas.tempoS, 220 / p1s.troca.vazaoPurga) && perto(r.tempoS - base.tempoS, 220 / 9, 1e-9), "tempo: +220 mm³ ÷ 9 mm³/s = +24,4 s na troca e no total");
  ok(perto(r.cores[1].volumeMm3 - base.cores[1].volumeMm3, 220, 1e-9) && perto(r.cores[0].volumeMm3, base.cores[0].volumeMm3, 1e-12), "material: +220 mm³ só na cor que entra (cor 2)");
  const gPar = (500 / 1000) * dens2;
  ok(perto(par[0].massaG, gPar, 1e-12) && perto(par[0].custo, (gPar / 1000) * 150, 1e-12), `custo do par 1 → 2: 500 mm³ × ${dens2} g/cm³ = ${gPar.toFixed(3)} g × R$ 150/kg = R$ ${((gPar / 1000) * 150).toFixed(4)}`);
  ok(perto(r.custo - base.custo, (0.22 * dens2 * 150) / 1000, 1e-9) && perto(r.massaG - base.massaG, 0.22 * dens2, 1e-9), "custo e massa totais sobem exatamente a purga a mais do par, no preço da cor 2");

  // 4 faixas: 1 → 2, 2 → 3, 3 → 4 com valores diferentes
  const m4 = matrizUniforme(280);
  m4[0][1] = 100;
  m4[1][2] = 200;
  m4[2][3] = 400;
  const r4 = fatiar(p1s, faixa([5, 10, 15]), { matriz: m4 });
  const chaves = r4.trocas.pares.map((p) => `${p.de + 1}→${p.para + 1}:${p.trocas}:${p.purgaMm3}`).join(" ");
  ok(chaves === "1→2:1:100 2→3:1:200 3→4:1:400" && r4.trocas.purgaMm3 === 700, `4 faixas: cada troca com o volume do seu par (${chaves}; total 700 mm³)`);
  ok(somaConfere(r4) && somaConfere(r), "total = soma das trocas por par (quantidade, purga, tempo)");
  const custoPares = r4.trocas.pares.reduce((a, p) => a + p.custo, 0);
  const esperado = (100 * materialDa(p1s, "petg").densidade * 150 + 200 * materialDa(p1s, "pla").densidade * 90 + 400 * materialDa(p1s, "petg").densidade * 200) / 1e6;
  ok(perto(custoPares, esperado, 1e-9), `custo da purga por par conferido à mão: R$ ${esperado.toFixed(4)} (cada par no preço do filamento que entra)`);

  // multiplicador
  const rm = fatiar(p1s, faixa([5, 10, 15]), { matriz: m4, multiplicador: 2 });
  ok(rm.trocas.purgaMm3 === 1400 && perto(rm.trocas.tempoS - r4.trocas.tempoS, 700 / 9, 1e-9), "multiplicador 2: purga 1 400 mm³ e +77,8 s");
  ok([r, r4, rm].every((x) => Object.values(x.trocas).every((v) => typeof v !== "number" || Number.isFinite(v))), "sem NaN");
}

// ---------- 4. ordem das cores da camada pela menor purga ----------
{
  // 4 laterais: 4 cores por camada, 3 trocas. A matriz encarece 4 → 1 e 1 → 2 (a ordem de antes, 1→2→3→4 e volta 4→1)
  const caro = matrizUniforme(100);
  caro[3][0] = 3000;
  caro[0][1] = 3000;
  const uni = fatiar(p1s, lados);
  const r = fatiar(p1s, lados, { matriz: caro });
  // custo que a ordem de antes teria com esta matriz (mesmos pares que o resultado de valor único)
  const ordemAntes = uni.trocas.pares.reduce((a, p) => a + p.trocas * caro[p.de][p.para], 0);
  ok(r.trocas.total === uni.trocas.total, `mesmo nº de trocas (${r.trocas.total}): a ordem nunca acrescenta troca`);
  ok(r.trocas.purgaMm3 < ordemAntes * 0.2, `a ordem da camada foge dos pares caros: ${r.trocas.purgaMm3} mm³ contra ${ordemAntes} mm³ na ordem de antes`);
  ok(!r.trocas.pares.some((p) => (p.de === 3 && p.para === 0) || (p.de === 0 && p.para === 1)), "nenhuma troca 4 → 1 nem 1 → 2 (as caras)");
  ok(somaConfere(r) && r.tempoS < fatiar(p1s, lados, { matriz: caro, multiplicador: 1 }).tempoS + 1e-9, "total = soma das trocas por par");
}

// ---------- 5. purga aproveitada com a matriz ----------
{
  const mz = matrizUniforme(280);
  mz[0][1] = 30;
  const r = fatiar(p1s, faixa([10]), { matriz: mz }, { purgarNoPreenchimento: true });
  const p = r.trocas.pares[0];
  ok(p.aproveitadaMm3 > 0 && p.aproveitadaMm3 <= 30 + 1e-9 && perto(p.purgaMm3 + p.aproveitadaMm3, 30, 1e-12), `purgar no preenchimento: aproveitada ${p.aproveitadaMm3.toFixed(1)} mm³ nunca passa da purga do par (30 mm³)`);
  ok(somaConfere(r), "com purga aproveitada, total = soma das trocas por par");
}

// ---------- 6. cone de estabilização da torre ----------
{
  const sem = fatiar(p1s, faixa([10]));
  const com = fatiar(p1s, faixa([10]), {}, { torreAnguloCone: 30 });
  ok(sem.trocas.torreConeMm3 === 0 && JSON.stringify(fatiar(p1s, faixa([10]), {}, { torreAnguloCone: 0 }).trocas) === JSON.stringify(sem.trocas), "cone 0°: nada muda");
  ok(com.trocas.torreConeMm3 > 0 && perto(com.trocas.torreMm3 - sem.trocas.torreMm3, com.trocas.torreConeMm3, 1e-9) && com.trocas.torreTempoS > sem.trocas.torreTempoS && com.massaG > sem.massaG && com.tempoS > sem.tempoS, `cone 30°: +${com.trocas.torreConeMm3.toFixed(0)} mm³ na torre, no material e no tempo`);
  // afastamento na 1ª camada = (altura da torre − 1ª camada) × tan(15°); a área ocupada cresce 2 × isso
  const alturaTorre = com.alturas[com.trocas.torreCamadas - 1], d0 = (alturaTorre - com.alturas[0]) * Math.tan((15 * Math.PI) / 180);
  ok(perto(com.trocas.torreOcupa - sem.trocas.torreOcupa, 2 * d0, 1e-9), `base do cone: a torre ocupa +${(2 * d0).toFixed(1)} mm (2 × ${(alturaTorre - com.alturas[0]).toFixed(1)} mm × tan 15°)`);
  const maior = fatiar(p1s, faixa([10]), {}, { torreAnguloCone: 60 });
  ok(maior.trocas.torreConeMm3 > com.trocas.torreConeMm3, "ângulo maior = cone maior");
  ok(campoDe("torreAnguloCone")?.estado === "motor" && campoDe("torreParede")?.estado === "oculto" && campoDe("torreDistPonte")?.estado === "oculto", "esquema: cone ✅; nervura e distância de ponte congeladas (ocultas)");
  ok(!ESQUEMA.some((c) => c.id.startsWith("matrizPurga")), "esquema: a matriz não é campo do processo (mora na troca de cada impressora)");
}

// ---------- 7. projeto .wjslc: antigo sem matriz abre com a matriz do valor único; novo guarda a matriz ----------
{
  const peca = { nome: "Cubo", copias: 1, pos: m.pos, tri: m.tri, cores: faixa([5, 10, 15]) };
  const antigaTroca = { purgaMm3: 400, tempoS: 30, vazaoPurga: 9, torre: true, larguraTorre: 35 };
  const texto = await empacotar({ nome: "Antigo", maquina: "bbl-p1s", material: "pla", perfil: {}, precos: {}, filamentos: fil, trocas: { "bbl-p1s": antigaTroca }, pecas: [peca] });
  // como gravava o app antes da X2 (sem matriz nem multiplicador)
  const j = JSON.parse(texto);
  ok(!("matriz" in j.config.trocas["bbl-p1s"]), "projeto sem matriz grava a troca como antes");
  const p = await desempacotar(texto);
  const t = { ...p1s.troca, ...p.trocas["bbl-p1s"] };
  ok(JSON.stringify(matrizDe(t)) === JSON.stringify(matrizUniforme(400)), ".wjslc antigo: a matriz sai do valor único (400 mm³ em todos os pares)");
  const r = fatiar(p1s, p.pecas[0].cores, t), ru = fatiar(p1s, p.pecas[0].cores, { ...t, matriz: matrizUniforme(400) });
  ok(assinatura(r) === assinatura(ru) && r.trocas.purgaMm3 === 1200, ".wjslc antigo fatia igual à matriz uniforme (3 trocas × 400 = 1 200 mm³)");
  const sem = await desempacotar(JSON.stringify({ ...j, config: { ...j.config, trocas: undefined } }));
  ok(JSON.stringify(sem.trocas) === "{}", ".wjslc sem trocas abre com as de fábrica");
  const mz = matrizUniforme(400);
  mz[2][3] = 90;
  const novo = await desempacotar(await empacotar({ ...p, trocas: { "bbl-p1s": { ...t, matriz: mz, multiplicador: 1.2 } } }));
  ok(JSON.stringify(novo.trocas["bbl-p1s"].matriz) === JSON.stringify(mz) && novo.trocas["bbl-p1s"].multiplicador === 1.2, "projeto novo: matriz e multiplicador salvos e lidos iguais");
  const rn = fatiar(p1s, novo.pecas[0].cores, novo.trocas["bbl-p1s"]);
  ok(perto(rn.trocas.purgaMm3, (400 + 400 + 90) * 1.2, 1e-12), "projeto reaberto fatia com a matriz gravada ((400 + 400 + 90) × 1,2)");
}

// ---------- 8. o custo chega ao orçamento ----------
{
  const mz = matrizUniforme(280);
  mz[0][1] = 2000;
  const a = fatiar(p1s, faixa([10])), b = fatiar(p1s, faixa([10]), { matriz: mz });
  const orc = (r: ReturnType<typeof fatiar>) =>
    calcular(sincronizarImpressao(orcamentoVazio(), { cores: r.cores.map((c, i) => ({ indice: i, nome: fil[i].nome, material: fil[i].material, massaG: c.massaG })).filter((_, i) => r.cores[i].usada), horasMesa: r.tempoS / 3600 }, bibliotecaPadrao()));
  const oa = orc(a), ob = orc(b);
  ok(ob.custo > oa.custo && ob.precoFinal > oa.precoFinal, `orçamento: purga maior no par 1 → 2 aumenta o custo (R$ ${oa.custo.toFixed(2)} → R$ ${ob.custo.toFixed(2)}) e o preço`);
}

if (falhas) {
  console.error(`\n${falhas} falha(s) na matriz de purga (X2).`);
  process.exit(1);
}
console.log("\nMatriz de purga (X2): tudo certo.");
