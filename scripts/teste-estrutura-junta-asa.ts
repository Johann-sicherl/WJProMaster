// Malha da meia asa com a junta desmontável (docs/funcional/estrutura-aeronave.md §10.10, `asa.ts` e `junta.ts`).
// Sem junta: as malhas são as mesmas de antes da E5d-1, pelo resumo guardado aqui (`--gravar` mostra a tabela de agora).
import { malhaDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir } from "../src/aeronave/estrutura/malha";
import { partesDaAsa } from "../src/aeronave/estrutura/partes";
import { planejarParte, type GeralEstrutura } from "../src/aeronave/estrutura/plano";
import { erroDaEstrutura, estruturaDaPartePadrao, estruturaNeutra, juntaPadrao, lerEstrutura, tuboPadrao } from "../src/aeronave/estrutura/regras";
import type { FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { asaPrincipal, partesDoModelo, type ParteAsa, type PontoDePartida } from "../src/aeronave/modelos";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
}
const k = await abrirMalha();
const GERAL: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
const modelo = (t: PontoDePartida, envergadura = 1000) => asaPrincipal(partesDoModelo(t, { envergadura }))!;
const CONV = modelo("convencional");
const asa = (l: number[][], x: Partial<ParteAsa> = {}): ParteAsa => ({ ...CONV, ...x, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...CONV.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });

// ---------- sem junta, nada muda ----------
{
  // triângulos, volume, área e caixa da meia asa inteira e de cada parte cortada
  const ANTES: Record<string, number[][]> = {
    "convencional, sem tubo": [[36526,89963.932,393980.742,-0.011,-8.508,0,200.017,15.892,500],[18926,44375.273,165775.311,-0.011,-8.508,0,200.017,15.892,178.667],[20166,36825.707,137356.631,6.657,-7.385,166.667,180.015,13.791,345.333],[13714,24052.189,105623,13.325,-6.262,333.333,160.012,11.69,500]],
    "convencional, Ø8 a 60 %": [[39270,93335.841,408871.111,-0.011,-8.508,0,200.017,15.892,500],[20584,46250.463,174080.429,-0.011,-8.508,0,200.017,15.892,178.667],[21798,38322.426,143966.325,6.657,-7.385,166.667,180.015,13.791,345.333],[13720,24052.19,105623,13.325,-6.262,333.333,160.012,11.69,500]],
    "convencional, Ø12 inteiro, dois filetes": [[41320,182639.752,416902.631,-0.011,-8.508,0,200.017,15.892,500],[20808,80783.694,173082.951,-0.011,-8.508,0,200.017,15.892,178.667],[22134,67253.404,145248.987,6.657,-7.385,166.667,180.015,13.791,345.333],[15872,49200.518,113932.376,13.325,-6.262,333.333,160.012,11.69,500]],
    "cauda em T, Ø8": [[40372,95588.131,418835.484,-0.011,-8.508,0,200.017,15.892,500],[20584,46250.463,174080.429,-0.011,-8.508,0,200.017,15.892,178.667],[21788,38700.58,145659.049,6.657,-7.385,166.667,180.015,13.791,345.333],[15352,25926.325,113919.092,13.325,-6.262,333.333,160.012,11.69,500]],
    "asa voadora, Ø6 a 40 %": [[39576,86495.822,378756.15,-0.142,-9.095,0,359.57,15.531,500],[20106,45162.702,170147.203,-0.142,-9.095,0,254.056,15.531,178.667],[22100,34753.241,130190.583,85.767,-7.409,166.667,307.219,13.001,345.333],[14324,21029.058,92291.904,171.675,-5.795,333.333,359.57,10.521,500]],
    "flecha, diedro e torção, Ø6 a 40 %": [[38620,189670.45,416694.41,-0.012,-9.35,0,220.018,68.214,500],[20476,90153.749,189315.571,-0.012,-9.35,0,220.018,22.033,178.667],[21604,73301.823,152147.074,26.656,-1.56,166.667,220.016,39.799,345.333],[14062,42004.746,91721.656,70.008,20.18,333.333,219.948,68.214,500]],
    "ponta arredondada, Ø8": [[42126,186405.932,409544.059,-0.011,-8.508,0,200.017,15.892,507.278],[20420,80189.208,169706.158,-0.011,-8.508,0,200.017,15.892,178.667],[21682,66658.505,141870.505,6.657,-7.385,166.667,180.015,13.791,345.333],[17184,54156.079,113306.45,13.325,-6.262,333.333,160.012,11.69,507.278]],
  };
  const casos: [string, ParteAsa, 1 | 2, [number, number][]][] = [
    ["convencional, sem tubo", CONV, 1, []],
    ["convencional, Ø8 a 60 %", CONV, 1, [[8, 60]]],
    ["convencional, Ø12 inteiro, dois filetes", CONV, 2, [[12, 100]]],
    ["cauda em T, Ø8", modelo("caudaT"), 1, [[8, 100]]],
    ["asa voadora, Ø6 a 40 %", modelo("asaVoadora"), 1, [[6, 40]]],
    ["flecha, diedro e torção, Ø6 a 40 %", asa([[0, 220, 0], [250, 180, 40, 10], [500, 90, 130, 60, -4]]), 2, [[6, 40]]],
    ["ponta arredondada, Ø8", { ...CONV, ponta: "arredondada" }, 2, [[8, 100]]],
  ];
  const linha = (m: Parameters<typeof conferir>[0]) => { const c = conferir(m, { eixo: 2 }); return [c.triangulos, c.volume, c.area, ...c.min, ...c.max].map((v) => Number(v.toFixed(3))); };
  for (const [nome, a, paredes, tubos] of casos) k.escopo((g) => {
    const p = planejarParte({ ...GERAL, paredes }, { ...estruturaDaPartePadrao("a1"), tubos: tubos.map(([d, ate], i) => ({ ...tuboPadrao(i + 1, d), ate })) }, formaDaAsa(a));
    const corpo = g(malhaDaAsa(k, p)), agora = [linha(corpo), ...partesDaAsa(k, p, corpo).map((x) => linha(g(x.corpo)))];
    if (process.argv.includes("--gravar")) console.log(`    ${JSON.stringify(nome)}: ${JSON.stringify(agora)},`);
    else verdade(`sem junta, igual a antes: ${nome}`, JSON.stringify(agora) === JSON.stringify(ANTES[nome]), `${agora.length} malhas, ${agora[0][0]} triângulos`);
  });
}

// ---------- leitura e conferência dos campos ----------
{
  const ler = (junta?: unknown) => { const f = { id: "e1", nome: "E", suprimida: false, tipo: "estrutura", aeronave: "g1", ...estruturaNeutra(), ...(junta === undefined ? {} : { junta }) } as FeatureEstrutura; lerEstrutura(f); return f; };
  const igual = (nome: string, a: unknown, b: unknown) => verdade(nome, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a));
  verdade("documento antigo continua sem junta", !("junta" in ler()));
  for (const x of [null, 3, "sim", []]) verdade(`junta ${JSON.stringify(x)} vira sem junta`, !("junta" in ler(x)));
  igual("junta vazia ganha a de fábrica", ler({}).junta, juntaPadrao());
  const boa = { tubo: { id: 1, diametro: 6, folga: 0.05, corda: 28, ate: 45 }, cordaDoParafuso: 60 };
  igual("junta boa volta igual", ler(structuredClone(boa)).junta, boa);
  igual("campo torto ganha o de fábrica, o resto fica", ler({ tubo: { diametro: 6, folga: "x" }, cordaDoParafuso: "y" }).junta, { tubo: { ...juntaPadrao().tubo, diametro: 6 } });
  const erro = (x: object) => erroDaEstrutura({ ...estruturaNeutra(), junta: { ...boa, ...x } }) ?? "";
  verdade("junta boa passa na conferência", erro({}) === "");
  verdade("diâmetro errado fica e é recusado", erro({ tubo: { ...boa.tubo, diametro: 0 } }).startsWith("Tubo da junta: o diâmetro"));
  verdade("parafuso fora da corda é recusado", erro({ cordaDoParafuso: 95 }).includes("5 a 90 %"));
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
