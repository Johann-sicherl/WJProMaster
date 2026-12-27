// Teste do motor das polares (src/aerofolios/polar.ts, neuralfoil.ts, kulfan.ts, polarTexto.ts): critério 12 de
// docs/funcional/aerofolios.md §10 contra o pacote Python original (scripts/referencia-polares.json), valores
// derivados, leitor de texto do XFOIL/XFLR5 e varredura com progresso, cancelamento e tempo.
// Sem os pesos (`pnpm pesos`), a parte da rede é pulada com aviso.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { P2 } from "../src/aerofolios/curva";
import { dominio, GRAFICOS, lerEmAlfa, maisProximo, marcas, noAlfaDaCorda, tabelaValores, trechos } from "../src/aerofolios/graficosPolar";
import { ajustarKulfan, contornoSelig } from "../src/aerofolios/kulfan";
import { avaliarRede, lerPesos } from "../src/aerofolios/neuralfoil";
import { perfilDeTexto, perfilNaca } from "../src/aerofolios/perfil";
import { ORIGEM_PESOS } from "../src/aerofolios/pesosPolares";
import { ALFAS_PADRAO, ALFAS_VARREDURA, avisosDaPolar, calcularPolar, interpolar, resumirPolar, varrerPerfis, type CurvasPolar, type ResultadoVarredura } from "../src/aerofolios/polar";
import { lerPolarTexto } from "../src/aerofolios/polarTexto";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number | null | undefined, esperado: number, tol: number) =>
  verdade(nome, v != null && Math.abs(v - esperado) <= tol, `${v?.toFixed(5)} (esperado ${esperado} ± ${tol})`);
function recusa(nome: string, f: () => unknown, trecho: string) {
  let msg = "(não recusou)";
  try {
    f();
  } catch (e) {
    msg = (e as Error).message;
  }
  verdade(`recusa: ${nome}`, msg.includes(trecho), `→ "${msg}"`);
}

const naca = (d: string, fuga: "aberto" | "fechado" = "aberto") => contornoSelig(perfilNaca(d, fuga));
/** Contornos da referência; o último, girado, deslocado e em outra escala, confere a normalização e a correção do Cm. */
const CONTORNOS: Record<string, P2[]> = {
  "0012": naca("0012"), "2412": naca("2412"), "4415": naca("4415"), "6409": naca("6409"), "23012": naca("23012"), "23112": naca("23112"),
  "2424": naca("2424"), "4412 fechado": naca("4412", "fechado"),
  "4412 girado": naca("4412").map(([x, y]) => [0.1 + 1.2 * (0.996 * x + 0.0894 * y), -0.03 + 1.2 * (0.996 * y - 0.0894 * x)]),
};
const arg = process.argv.indexOf("--coordenadas");
if (arg > 0) {
  writeFileSync(process.argv[arg + 1], JSON.stringify(CONTORNOS));
  process.exit(0);
}

// ---------- ajuste de Kulfan ----------
for (const d of ["0012", "4415", "6409", "23012"]) {
  const a = ajustarKulfan(CONTORNOS[d]);
  verdade(`Kulfan NACA ${d}: ajuste sobre o contorno`, a.erro < 3e-3, `desvio vertical máximo ${(100 * a.erro).toFixed(4)} % da corda`);
}
{
  const { kulfan } = ajustarKulfan(CONTORNOS["0012"]);
  verdade("Kulfan simétrico: lados espelhados", kulfan.superior.every((v, i) => Math.abs(v + kulfan.inferior[i]) < 1e-9) && Math.abs(kulfan.ataque) < 1e-9);
  perto("Kulfan: espessura da fuga do 0012 aberto", kulfan.fuga, 0.00252, 2e-4);
  recusa("contorno com poucos pontos", () => ajustarKulfan([[1, 0], [0, 0], [1, 0]]), "Poucos pontos");
  recusa("contorno sem corda", () => ajustarKulfan(Array.from({ length: 40 }, (): P2 => [0, 0])), "sem corda");
  recusa("placa vertical", () => ajustarKulfan(Array.from({ length: 40 }, (_, i): P2 => [i % 2, 0])), "não permite");
}

// ---------- valores derivados numa curva conhecida ----------
{
  const alfa = Array.from({ length: 41 }, (_, i) => -10 + i * 0.75);
  // reta 0,1/grau com Cl = 0 em −2° até 10°, parábola com pico em 13° e queda
  const f = (a: number) => (a < 10 ? 0.1 * (a + 2) : 1.2 + 0.1 * (a - 10) - (0.1 / 6) * (a - 10) ** 2);
  const cl = alfa.map(f), cd = cl.map((c) => 0.01 + 0.01 * c * c);
  const c: CurvasPolar = { alfa, cl, cd, cm: alfa.map((a) => -0.05 + 0.001 * (a + 2)), xtrSup: null, xtrInf: null, confianca: null };
  const r = resumirPolar(c);
  perto("α de Cl = 0", r.alfaClZero, -2, 1e-9);
  perto("Cl máximo (parábola)", r.clMax?.cl, 1.35, 1e-9);
  perto("α de estol", r.alfaEstol, 13, 1e-9);
  perto("dCl/dα", r.dClDalfa, 0.1, 0.002);
  perto("melhor Cl/Cd", r.melhor?.eficiencia, 50, 0.1);
  perto("α do melhor Cl/Cd", r.melhor?.alfa, 8, 0.3);
  perto("Cm com Cl = 0", r.cmClZero, -0.05, 1e-9);
  const corte = alfa.findIndex((a) => a > 9);
  const sem = resumirPolar({ ...c, alfa: alfa.slice(0, corte), cl: cl.slice(0, corte), cd: cd.slice(0, corte), cm: null });
  verdade("estol fora da faixa: Clmáx marcado como limite", sem.alfaEstol === null && sem.clMax?.noLimite === true && sem.cmClZero === null);
  // degrau da bolha laminar: 0,08/° com um salto de 0,3 entre 4° e 6°; a reta não pode ser a do salto (0,23/°)
  const bolha = resumirPolar({ ...c, cl: alfa.map((a) => 0.08 * (a + 2) + (a < 4 ? 0 : a > 6 ? 0.3 : 0.15 * (a - 4)) - (a > 13 ? 0.2 * (a - 13) : 0)) });
  verdade("degrau da bolha laminar não vira a inclinação da curva", bolha.dClDalfa! < 0.1, String(bolha.dClDalfa));
  // sem pico: reta 0,1/° até 6°, depois sobe devagar até o fim da faixa
  const semPico = (depois: number) => ({ ...c, cl: alfa.map((a) => (a < 6 ? 0.1 * (a + 2) : 0.8 + depois * (a - 6))) });
  const pat = resumirPolar(semPico(0.015)), sobe = resumirPolar(semPico(0.03));
  verdade("sem queda, achatou: Clmáx e estol no começo do patamar, não no fim da faixa", pat.clMax!.noLimite && pat.clMax!.patamar === true && Math.abs(pat.clMax!.alfa - 6) < 0.8 && pat.clMax!.cl < 0.83 && pat.alfaEstol === pat.clMax!.alfa, JSON.stringify(pat.clMax));
  verdade("sem queda nem patamar: Clmáx é o Cl até 12°, sem estol inventado", sobe.clMax!.noLimite && !sobe.clMax!.patamar && sobe.clMax!.alfa <= 12 && sobe.clMax!.alfa > 11 && sobe.clMax!.cl < 0.99 && sobe.alfaEstol === null, JSON.stringify(sobe.clMax));
  verdade("os dois avisam sem sugerir folga", avisosDaPolar(semPico(0.015), pat, 1e5).some((a) => a.includes("achata perto de")) && avisosDaPolar(semPico(0.03), sobe, 1e5).some((a) => a.includes("o real pode ser menor")));
  const tremor = resumirPolar({ ...c, cl: cl.map((v, i) => (Math.abs(alfa[i] - 5) < 0.3 ? cl[i - 1] - 0.005 : v)) });
  perto("tremor pequeno em Re baixo não vira estol", tremor.alfaEstol, 13, 1e-9);
  // perfil muito arqueado: degrau no estol negativo (com queda de Cl depois de Cl = 0) não é o estol
  const degrau = alfa.map((a, i) => (a < -5 ? [-0.1, -0.05, 0.02, 0.08, 0.04, 0.03, 0.05][i] : cl[i] + 0.4));
  const rd = resumirPolar({ ...c, cl: degrau });
  perto("degrau no estol negativo não vira o estol", rd.alfaEstol, 13, 1e-9);
  verdade("curva que só desce: sem estol nem Cl/Cd inventado", ((q) => q.clMax === null && q.melhor === null && q.dClDalfa === null)(resumirPolar({ ...c, cl: alfa.map((a) => -a) })));
  verdade("interpolar fora da faixa = null", interpolar([0, 1], [0, 1], 2) === null && interpolar([0, 1], [0, 1], 0) === 0 && interpolar([0, 1], [0, 2], 0.25) === 0.5);
}

// ---------- leitor de polar em texto ----------
const XFOIL = ` \n       XFOIL         Version 6.99\n  \n Calculated polar for: NACA 0012                                       \n  \n 1 1 Reynolds number fixed          Mach number fixed         \n  \n xtrf =   1.000 (top)        1.000 (bottom)  \n Mach =   0.000     Re =     0.200 e 6     Ncrit =   9.000\n  \n   alpha    CL        CD       CDp       CM     Top_Xtr  Bot_Xtr\n  ------ -------- --------- --------- -------- -------- --------\n   1.000   0.1200   0.01050   0.00400  -0.0010   0.6000   0.8000\n   0.000   0.0000   0.01000   0.00390   0.0000   0.7000   0.7000\n  -1.000  -0.1200   0.01050   0.00400   0.0010   0.8000   0.6000\n`;
{
  const p = lerPolarTexto(XFOIL, "a.txt");
  verdade("XFOIL: cabeçalho", p.nome === "NACA 0012" && p.re === 200_000 && p.mach === 0 && p.ncrit === 9 && p.origem === "importada", JSON.stringify([p.nome, p.re, p.mach, p.ncrit]));
  verdade("XFOIL: colunas em ordem crescente de α", p.curvas.alfa.join() === "-1,0,1" && p.curvas.cl[2] === 0.12 && p.curvas.cm?.[0] === 0.001 && p.curvas.xtrSup?.[0] === 0.8 && p.curvas.xtrInf?.[0] === 0.6 && p.curvas.confianca === null);
  const xflr = `xflr5 v6.47\n\n Calculated polar for: Meu perfil\n\n 1 1 Reynolds number fixed          Mach number fixed\n\n xtrf =   1.000 (top)        1.000 (bottom)\n Mach =   0.000     Re =     0.100 e 6     Ncrit =   7.000\n\n  alpha     CL        CD       CDp       Cm    Top Xtr Bot Xtr   Cpmin    Chinge     XCp    \n ------- -------- --------- --------- -------- ------- ------- -------- --------- ---------\n  -1.000   0.1000   0.02000   0.01000  -0.0500  0.9000  0.3000  -1.0000   0.0000   0.5000\n   0.000   0.2000   0.02100   0.01000  -0.0510  0.8000  0.4000  -1.0000   0.0000   0.5000\n`;
  const x = lerPolarTexto(xflr, "b.txt");
  verdade("XFLR5: 'Top Xtr' separado", x.re === 100_000 && x.ncrit === 7 && x.curvas.xtrSup?.join() === "0.9,0.8" && x.curvas.xtrInf?.join() === "0.3,0.4" && x.curvas.cm?.[1] === -0.051);
  const virgula = lerPolarTexto(xflr.replace(/(\d)\.(\d)/g, "$1,$2"), "b.txt");
  verdade("XFLR5 com vírgula decimal", virgula.re === 100_000 && JSON.stringify(virgula.curvas) === JSON.stringify(x.curvas));
  const csv = lerPolarTexto("alpha,CL,CD\n0,0.1,0.01\n1,0.2,0.011\n1,0.2,0.011\n2,0.3,0.012\n", "medida.csv");
  verdade("CSV com vírgula, sem cabeçalho e com repetido", csv.nome === "medida" && csv.re === null && csv.curvas.alfa.length === 3 && csv.curvas.cm === null && csv.avisos.length === 2, csv.avisos.join(" | "));
  const pv = lerPolarTexto("alpha;CL;CD;Cm\n0,5;0,1;0,01;-0,05\n1,5;0,2;0,011;-0,05\n", "x.csv");
  verdade("CSV com ponto e vírgula e vírgula decimal", pv.curvas.alfa.join() === "0.5,1.5" && pv.curvas.cm?.[0] === -0.05);
  const colado = lerPolarTexto(XFOIL.replace("  -1.000  -0.1200", " -10.000 -0.1200").replace("0.00400   0.0010", "0.00400-10.0010"), "a.txt");
  verdade("XFOIL: colunas coladas pelo sinal", colado.curvas.alfa[0] === -10 && colado.curvas.cm?.[0] === -10.001);
  verdade("Reynolds variável vira aviso", lerPolarTexto(XFOIL.replace("1 1 Reynolds number fixed", "2 1 Reynolds number ~ 1/sqrt(CL)"), "").avisos.some((a) => a.includes("Reynolds varia")));
  verdade("linha estragada é pulada com aviso", lerPolarTexto(XFOIL.replace("0.01000", "*******"), "").avisos.some((a) => a.includes("1 linha")));
  recusa("texto sem tabela", () => lerPolarTexto("oi\ntudo bem", "x"), "tabela");
  recusa("tabela sem pontos", () => lerPolarTexto(XFOIL.split("------ ")[0], "x"), "pontos");
  recusa("arquivo grande demais", () => lerPolarTexto("x".repeat(3e6), "x"), "grande");
}

// ---------- rede ----------
const caminho = new URL(`../public/polares/${ORIGEM_PESOS.arquivo}`, import.meta.url);
verdade("arquivo que não é de pesos é recusado", lerPesos(new TextEncoder().encode("<!doctype html><p>página").buffer as ArrayBuffer) === null);
if (!existsSync(caminho)) {
  console.warn(`${process.env.GITHUB_ACTIONS ? "::warning::" : "AVISO: "}polares não testadas: faltam os pesos (rode \`pnpm pesos\`).`);
} else {
  const lido = readFileSync(caminho);
  const dados = lido.buffer.slice(lido.byteOffset, lido.byteOffset + lido.byteLength) as ArrayBuffer;
  const rede = lerPesos(dados)!;
  verdade("pesos: versão e licença no arquivo", rede.versao === ORIGEM_PESOS.versao && rede.licenca.includes("MIT License"));
  verdade("pesos cortados são recusados", lerPesos(dados.slice(0, -4)) === null);

  type Referencia = { origem: string; versao: string; alfas: number[]; condicoes: [number, number][]; perfis: Record<string, number[][][]> };
  const ref = JSON.parse(readFileSync(new URL("referencia-polares.json", import.meta.url), "utf8")) as Referencia;
  verdade("referência da mesma versão dos pesos", ref.versao === ORIGEM_PESOS.versao, ref.origem);
  const nomes = ["Cl", "Cd", "Cm", "transição sup.", "transição inf.", "confiança"];
  const maximo = nomes.map(() => 0);
  let cdRelativo = 0, casos = 0;
  for (const [nome, contorno] of Object.entries(CONTORNOS)) {
    const ajuste = ajustarKulfan(contorno);
    ref.condicoes.forEach(([re, ncrit], k) => {
      const s = avaliarRede(rede, ajuste, ref.alfas, { re, ncrit });
      [s.cl, s.cd, s.cm, s.xtrSup, s.xtrInf, s.confianca].forEach((v, g) => v.forEach((x, i) => {
        const e = ref.perfis[nome][k][g][i];
        maximo[g] = Math.max(maximo[g], Math.abs(x - e));
        if (g === 1) [cdRelativo, casos] = [Math.max(cdRelativo, Math.abs(x / e - 1)), casos + 1];
      }));
    });
  }
  // critério 12 pede "diferença desprezível": 1e-6 é bem menor que qualquer casa mostrada
  nomes.forEach((n, g) => verdade(`critério 12: ${n} contra o Python em ${casos} casos`, maximo[g] < 1e-6, `erro máximo ${maximo[g].toExponential(1)}`));
  verdade("critério 12: Cd, erro relativo", cdRelativo < 1e-6, cdRelativo.toExponential(1));

  // ---------- polar de um perfil ----------
  const p12 = calcularPolar(rede, perfilNaca("0012"), { re: 1e6 });
  perto("0012: α de Cl = 0", p12.resumo.alfaClZero, 0, 1e-6);
  perto("0012: dCl/dα perto do perfil fino (0,11/°)", p12.resumo.dClDalfa, 0.11, 0.01);
  perto("0012: Clmáx em Re 1 milhão", p12.resumo.clMax?.cl, 1.4, 0.15);
  perto("0012: Cm com Cl = 0", p12.resumo.cmClZero, 0, 1e-6);
  verdade("0012: polar simétrica", p12.polar.curvas.alfa.every((a, i) => Math.abs(a) > 12 || Math.abs(p12.polar.curvas.cl[i] + interpolar(p12.polar.curvas.alfa, p12.polar.curvas.cl, -a)!) < 1e-9));
  const p24 = calcularPolar(rede, perfilNaca("2412"), { re: 1e6 }), p64 = calcularPolar(rede, perfilNaca("6409"), { re: 1e6 });
  perto("2412: α de Cl = 0 perto da teoria (−2,1°)", p24.resumo.alfaClZero, -2.1, 0.3);
  verdade("arqueamento maior: α de Cl = 0 menor e Cm mais negativo", p64.resumo.alfaClZero! < p24.resumo.alfaClZero! && p64.resumo.cmClZero! < p24.resumo.cmClZero! && p24.resumo.cmClZero! < 0);
  const baixo = calcularPolar(rede, perfilNaca("2412"), { re: 4e4, mach: 0.4 });
  verdade("Reynolds menor: Clmáx e Cl/Cd menores", baixo.resumo.clMax!.cl < p24.resumo.clMax!.cl && baixo.resumo.melhor!.eficiencia < p24.resumo.melhor!.eficiencia);
  verdade("avisos de Reynolds baixo e de Mach", baixo.polar.avisos.some((a) => a.includes("Reynolds")) && baixo.polar.avisos.some((a) => a.includes("Mach")) && !p24.polar.avisos.some((a) => /Reynolds|Mach/.test(a)));
  for (const re of [4e4, 5e4, 7e4, 2e5]) for (const alfas of [undefined, ALFAS_VARREDURA]) {
    const s = calcularPolar(rede, perfilNaca("0012"), { re, alfas }).resumo;
    verdade(`0012 em Re ${re}${alfas ? ", malha da missão" : ""}: α de Cl = 0 é 0`, s.alfaClZero === 0 && Math.abs(s.cmClZero!) < 1e-6, `${s.alfaClZero}`);
  }
  verdade("quase simétrico (1 % de arqueamento) não vira simétrico", calcularPolar(rede, perfilNaca("1412"), { re: 5e4 }).resumo.alfaClZero !== 0);
  perto("0012 em Re 200 mil: dCl/dα do XFOIL (0,117), não o degrau da bolha (0,151)", calcularPolar(rede, perfilNaca("0012"), { re: 2e5 }).resumo.dClDalfa, 0.117, 0.004);
  // XFOIL: 0,82 a 10,5° e 0,87 a 14°, depois cai; a rede segue subindo até 1,06 a 22° (docs/global/afericao/frente-1.md)
  for (const alfas of [undefined, ALFAS_VARREDURA]) {
    const { clMax } = calcularPolar(rede, perfilNaca("4415"), { re: 5e4, alfas }).resumo;
    verdade(`4415 em Re 50 mil${alfas ? ", malha da missão" : ""}: Clmáx no patamar, não acima do XFOIL`, clMax!.cl > 0.72 && clMax!.cl <= 0.87 && clMax!.alfa >= 9 && clMax!.alfa <= 14, JSON.stringify(clMax));
  }
  const turbulento = calcularPolar(rede, perfilNaca("2412"), { re: 1e6, ncrit: 4 });
  verdade("Ncrit menor adianta a transição", interpolar(turbulento.polar.curvas.alfa, turbulento.polar.curvas.xtrSup!, 2)! < interpolar(p24.polar.curvas.alfa, p24.polar.curvas.xtrSup!, 2)!);
  recusa("Reynolds zero", () => calcularPolar(rede, perfilNaca("2412"), { re: 0 }), "Reynolds");
  recusa("Ncrit absurdo", () => calcularPolar(rede, perfilNaca("2412"), { re: 1e6, ncrit: 0 }), "Ncrit");
  recusa("ângulos fora de ordem", () => calcularPolar(rede, perfilNaca("2412"), { re: 1e6, alfas: [2, 1] }), "crescentes");

  // ---------- varredura ----------
  const variados = Array.from({ length: 1650 }, (_, i) => `${1 + (i % 7)}${2 + (i % 6)}${String(6 + (i % 19)).padStart(2, "0")}`);
  const perfis = new Map([...new Set(variados)].map((d) => [d, perfilNaca(d)]));
  const itens = variados.map((d, i) => ({ id: `${i}`, perfil: () => (i === 7 ? null : perfis.get(d)!) }));
  const lista: ResultadoVarredura[] = [];
  const passos: number[] = [];
  const t0 = performance.now();
  const terminou = await varrerPerfis(rede, itens, { re: 3e5, aoLote: (r, feitos) => (lista.push(...r), passos.push(feitos)) });
  const ms = performance.now() - t0;
  verdade("varredura: todos os 1.650 perfis, na ordem, com progresso", terminou && lista.length === 1650 && lista.every((r, i) => r.id === `${i}`) && passos.length === 66 && passos.at(-1) === 1650);
  verdade("varredura: perfil que falta não para os outros", lista.filter((r) => "erro" in r).length === 1 && "erro" in lista[7]);
  console.log(`     tempo: ${(ms / 1000).toFixed(1)} s (${(ms / 1650).toFixed(1)} ms por perfil, ${ALFAS_VARREDURA.length} ângulos)`);
  let lotes = 0;
  verdade("varredura: cancelada entre lotes", !(await varrerPerfis(rede, itens, { re: 3e5, aoLote: () => void lotes++, cancelado: () => lotes >= 2 })) && lotes === 2);

  // passo de 1° da varredura contra o de 0,5° da polar
  let dCl = 0, dEf = 0;
  for (const d of ["0012", "2412", "4415", "6409", "23012"]) for (const re of [2e5, 1e6]) {
    const fino = calcularPolar(rede, perfilNaca(d), { re, alfas: ALFAS_PADRAO }).resumo, grosso = calcularPolar(rede, perfilNaca(d), { re, alfas: ALFAS_VARREDURA }).resumo;
    dCl = Math.max(dCl, Math.abs(fino.clMax!.cl - grosso.clMax!.cl));
    dEf = Math.max(dEf, Math.abs(grosso.melhor!.eficiencia / fino.melhor!.eficiencia - 1));
  }
  verdade("passo de 1° da varredura: Clmáx e Cl/Cd próximos do passo de 0,5°", dCl < 0.02 && dEf < 0.03, `ΔClmáx ${dCl.toFixed(4)}, ΔCl/Cd ${(100 * dEf).toFixed(2)} %`);
}

// ---------- contas da tela (F6b) ----------
{
  const c: CurvasPolar = { alfa: [-2, 0, 2, 4], cl: [0, 0.2, 0.4, 0.6], cd: [0.01, 0.008, 0.009, 0.012], cm: null, xtrSup: null, xtrInf: null, confianca: [0.5, 0.99, 0.99, 0.5] };
  const t = trechos(GRAFICOS[0].pontos(c));
  verdade("tracejado onde a confiança é baixa, sem abrir a linha", t.length === 3 && t[0].baixa && !t[1].baixa && t[2].baixa && t[0].pontos.at(-1)![0] === t[1].pontos[0][0]);
  verdade("importada sem confiança: linha inteira cheia", trechos(GRAFICOS[0].pontos({ ...c, confianca: null })).every((x) => !x.baixa));
  verdade("polar sem Cm não desenha Cm × α", GRAFICOS[3].pontos(c).length === 0 && dominio(GRAFICOS[3], [c]) === null);
  const m = marcas(-0.13, 1.47);
  verdade("marcas redondas cobrindo os dados", m[0] <= -0.13 && m.at(-1)! >= 1.47 && m.includes(0) && m.length <= 9, m.join(" "));
  const longa: CurvasPolar = { ...c, alfa: [0, 8, 20], cl: [0, 1, 1], cd: [0.01, 0.02, 0.4], confianca: null };
  verdade("o pós-estol não achata o eixo do Cd", dominio(GRAFICOS[1], [longa])!.y[1] <= 0.025 && dominio(GRAFICOS[2], [longa])!.x[0] === 0);
  verdade("ponto mais próximo do toque", maisProximo([[0, 0], [5, 5], [10, 0]], 6, 4) === 1 && maisProximo([], 0, 0) === -1);
  verdade("leitura num α, fora da faixa = nada", Math.abs(lerEmAlfa(c, 1).cl! - 0.3) < 1e-9 && lerEmAlfa(c, 9).cd === null && lerEmAlfa(c, 1).cm === null);
  // arquivo girado: bordo de fuga 3° acima do eixo x. O α da corda é o do arquivo MENOS os 3°.
  const reto = perfilNaca("2412");
  const g = (3 * Math.PI) / 180;
  const dat = [...[...reto.extradorso].reverse(), ...reto.intradorso.slice(1)].map(([x, y]) => `${(x * Math.cos(g) - y * Math.sin(g)).toFixed(6)} ${(x * Math.sin(g) + y * Math.cos(g)).toFixed(6)}`);
  const girado = perfilDeTexto(["girado", ...dat].join("\n"), "girado.dat");
  verdade("ângulo da corda no arquivo girado", Math.abs(girado.transformacao.angulo - 3) < 0.05, girado.transformacao.angulo.toFixed(3));
  const imp = lerPolarTexto("alpha CL CD\n0 0.2 0.01\n5 0.7 0.012", "x.txt");
  const na = noAlfaDaCorda(imp, 3);
  verdade("polar importada vai para o α da corda sem mexer no original", na.curvas.alfa[0] === -3 && na.curvas.alfa[1] === 2 && imp.curvas.alfa[0] === 0 && noAlfaDaCorda(imp, 0) === imp);
  const tab = tabelaValores([resumirPolar(c), resumirPolar({ ...c, alfa: [0, 1], cl: [0, 0.1], cd: [0.01, 0.01] })]);
  verdade("tabela: uma coluna por série; o que não saiu vira —", tab.length === 7 && tab.every((l) => l.valores.length === 2) && tab[1].valores[1] === "—");
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nPolares: tudo certo.");
process.exit(falhas ? 1 : 0);
