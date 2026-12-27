// Aeronave, motor do Assistente (docs/funcional/aerofolios.md §9, F7): cada fórmula contra um caso calculado à parte
// (Python avulso, só com as expressões do §9; os números estão escritos aqui), um aeromodelo inteiro, sinal da margem
// estática, recusas sem NaN, leitura do documento, edição de uma parte e conferência pela malha de vórtices. Sem kernel.
// A parte com a rede das polares é pulada, com aviso, sem os pesos (`pnpm pesos`).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import {
  analisar, centroDeMassa, conferirPelaMalha, deflexaoNaCauda, dimensionar, dimensionarComPolares, entradasIniciais, GRANDEZAS,
  inclinacaoAsa, pontoNeutro, ROTULO_ASSISTENTE, type Analise, type Dimensionamento, type EntradasAssistente, type NumerosAssistente, type PolarDoEstol,
} from "../src/aeronave/assistente";
import { lerDadosAssistente } from "../src/aeronave/dadosAssistente";
import { partesDoModelo, trocarCauda, type Parte, type ParteAsa } from "../src/aeronave/modelos";
import { erroSecoes } from "../src/aeronave/fuselagem";
import { montarAsa, valoresAsa } from "../src/aerofolios/asa";
import { lerPesos } from "../src/aerofolios/neuralfoil";
import { perfilNaca } from "../src/aerofolios/perfil";
import { calcularPolar } from "../src/aerofolios/polar";
import { documentoVazio, validarDocumento, type FeatureAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra: unknown = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra !== "" ? ` ${extra}` : ""}`);
}
/** tolerância relativa */
const igual = (nome: string, v: number, alvo: number, tol = 1e-4) => verdade(nome, Math.abs(v - alvo) <= tol * Math.max(1e-9, Math.abs(alvo)), `${v} × ${alvo}`);
const polarFixa = (cl: number, noLimite = false): PolarDoEstol => ({ resumo: { clMax: { cl, alfa: 14, noLimite } } });
const entradas = (o: Partial<EntradasAssistente> = {}): EntradasAssistente => ({ ...entradasIniciais(), massa: 1.5, vEstol: 9, envergaduraMax: 1500, ...o });
function certo<T extends Analise | Dimensionamento>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`recusado: ${JSON.stringify(r.erros)}`);
  return r as Extract<T, { ok: true }>;
}
const papel = (p: Parte[], n: string) => p.find((x): x is ParteAsa => x.tipo === "asa" && x.papel === n)!;
const temAviso = (r: { avisos: string[] }, trecho: string) => r.avisos.some((a) => a.includes(trecho));

// ---------- fórmulas, alongamento 6 e 4 (o exemplo passo a passo do documento) ----------
igual("inclinação da asa, alongamento 6", inclinacaoAsa(6), 4.528664);
igual("inclinação da cauda, alongamento 4", inclinacaoAsa(4), 3.883222);
igual("dε/dα", deflexaoNaCauda(4.528664, 6), 0.480506);
igual("ponto neutro", pontoNeutro({ vh: 0.5, aAsa: 4.528664, aCauda: 3.883222, deflexao: 0.480506, eta: 0.9 }), 0.450454);
igual("asa muito longa tende a 2π", inclinacaoAsa(1e6), 2 * Math.PI, 1e-5);
{
  const cg = centroDeMassa([{ massa: 1.1, x: 100 }, { nome: "bateria", massa: 0.3, x: -150 }, { nome: "motor", massa: 0.1, x: -250 }])!;
  igual("centro de massa: (110 − 45 − 25) ÷ 1,5", cg.x, 26.666667);
  igual("massa somada", cg.massa, 1.5);
  verdade("centro de massa sem massa ou com NaN: null", centroDeMassa([]) === null && centroDeMassa([{ massa: 1, x: NaN }]) === null && centroDeMassa([{ massa: -1, x: 0 }]) === null);
}

// ---------- um aeromodelo inteiro: 1,5 kg, 15 e 9 m/s, 20 °C ao nível do mar, Cl máximo 1,4 ----------
const base = certo(dimensionar(entradas(), polarFixa(1.4)));
const ESPERADO: Partial<Record<keyof NumerosAssistente, number>> = {
  rho: 1.204118, peso: 14.709975, clMaxPerfil: 1.4, clMaxAsa: 1.26, vEstol: 9, area: 23.939617,
  envergadura: 1198, alongamento: 5.9951, cordaRaiz: 249.7873, cordaPonta: 149.8724, cordaMedia: 203.993, xCordaMedia: 10.98167,
  zCordaMedia: 274.5417, cargaAlar: 62.65764, reEstol: 119425.5, reCruzeiro: 199042.5, mach: 0.0437022, clCruzeiro: 0.4536,
  cdInduzido: 0.01365557, arrastoInduzido: 0.4428419, areaH: 3.989936, areaV: 1.874552, bracoH: 611.979, bracoV: 611.979,
  vh: 0.5, vv: 0.04, aAsa: 4.527493, aCauda: 3.883222, deflexao: 0.4807746, hNeutro: 45.04024, hNeutroFormula: 45.04024,
  xNeutro: 102.8606, xCg: 82.46129, margem: 10, xCgMin: 72.26164, xCgMax: 92.66094,
};
// posições em x: 0,05 mm, porque o enflechamento da asa é guardado com duas casas de grau; o resto, 0,03 %
for (const [k, v] of Object.entries(ESPERADO)) igual(`aeromodelo: ${GRANDEZAS[k as keyof NumerosAssistente].rotulo}`, base.numeros[k as keyof NumerosAssistente], v!, k.startsWith("x") ? 0.05 / v! : 3e-4);
{
  const resto = (Object.keys(GRANDEZAS) as (keyof NumerosAssistente)[]).filter((k) => ESPERADO[k] === undefined && k !== "hNeutroMalha"); // sem malha, não há o número dela
  verdade("todos os números do aeromodelo foram conferidos", resto.length === 0, resto.join(", "));
  verdade("sem centro de massa informado: recomendado, na margem desejada", base.cg === "recomendado" && !base.instavel && temAviso(base, "ainda não informado"));
  verdade("quatro partes, na ordem da Aeronave", base.partes.map((p) => p.nome).join() === "Fuselagem,Asa,Estabilizador,Deriva");
  verdade("hipóteses à vista e texto fixo", base.hipoteses.length >= 6 && ROTULO_ASSISTENTE === "Pré-dimensionamento. Não substitui ensaio nem verificação estrutural.");
}
igual("altitude de 1.500 m e 25 °C: área maior", certo(dimensionar(entradas({ altitude: 1500, temperatura: 25 }), polarFixa(1.4))).numeros.area, 29.176578, 3e-4);
{
  const curta = certo(dimensionar(entradas({ envergaduraMax: 1000 }), polarFixa(1.4)));
  verdade("envergadura máxima respeitada, com aviso", valoresAsa(papel(curta.partes, "asa")).envergadura === 1000 && temAviso(curta, "envergadura máxima limitou"));
  igual("e a área continua a do estol", curta.numeros.area, base.numeros.area, 3e-4);
}

// ---------- margem estática: sinal e faixas ----------
{
  const n = base.numeros, em = (margem: number) => certo(analisar(base.partes, base.condicao, { x: n.xNeutro - (margem / 100) * n.cordaMedia }));
  for (const [m, instavel, trecho] of [[-4, true, "Instável"], [0, true, "Instável"], [3, false, "Margem estática baixa"], [20, false, "Margem estática alta"]] as const) {
    const r = em(m);
    verdade(`margem ${m} %: ${trecho}`, Math.abs(r.numeros.margem - m) < 1e-9 && r.instavel === instavel && temAviso(r, trecho), r.numeros.margem);
  }
  const boa = em(10);
  verdade("margem 10 %: estável e sem aviso de margem", !boa.instavel && boa.cg === "informado" && !boa.avisos.some((a) => /Instável|Margem|Centro de massa/.test(a)), boa.avisos.join(" | "));
  verdade("levar massa para trás diminui a margem", certo(analisar(base.partes, base.condicao, { x: n.xCg + 10 })).numeros.margem < 10);
  verdade("massa somada diferente avisa", temAviso(certo(analisar(base.partes, base.condicao, { x: n.xCg, massa: 2 })), "A massa somada"));
  const errada = analisar(base.partes, base.condicao, { x: NaN });
  verdade("centro de massa que não é número: recusa", !errada.ok && !!errada.erros.cg);
}

// ---------- documento: leitura, validação e edição uma a uma ----------
const comoDocumento = (partes: Parte[]) => {
  const d = documentoVazio();
  d.features.push({ id: "av", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: true, unir: "aoExportar" });
  partes.forEach((p, i) => d.features.push({ ...p, id: `p${i}`, suprimida: false, aeronave: "av" } as (typeof d.features)[number]));
  return validarDocumento(JSON.parse(JSON.stringify(d)));
};
{
  const d = comoDocumento(base.partes), lidas = d.features.slice(1) as unknown as Parte[];
  const semLigacao = (p: object) => JSON.stringify({ ...p, id: undefined, suprimida: undefined, aeronave: undefined }, Object.keys(p).sort());
  verdade("documento lido devolve as mesmas partes", lidas.length === 4 && lidas.every((p, i) => semLigacao(p) === semLigacao({ ...base.partes[i], id: 0, suprimida: 0, aeronave: 0 })));
  let erro = "";
  for (const p of lidas) try {
    if (p.tipo === "asa") montarAsa(p);
    else erro ||= erroSecoes(p.secoes) ?? "";
  } catch (x) { erro = `${p.nome}: ${(x as Error).message}`; }
  verdade("cada parte lida monta sozinha", !erro, erro);
  verdade("números iguais depois de reabrir", JSON.stringify(certo(analisar(lidas, base.condicao)).numeros) === JSON.stringify(base.numeros));

  const antes = JSON.stringify(lidas.filter((p) => p.nome !== "Estabilizador")), h = papel(lidas, "estabilizador") as FeatureAsa;
  h.pose!.x += 100;
  const depois = certo(analisar(comoDocumento(lidas).features.slice(1) as unknown as Parte[], base.condicao));
  verdade("editar o estabilizador não mexe nas outras partes", antes === JSON.stringify(lidas.filter((p) => p.nome !== "Estabilizador")));
  igual("e o braço, o volume e o ponto neutro acompanham", depois.numeros.vh / base.numeros.vh, depois.numeros.bracoH / base.numeros.bracoH, 1e-9);
  verdade("cauda mais longe: ponto neutro mais atrás", Math.abs(depois.numeros.bracoH - base.numeros.bracoH - 100) < 1e-6 && depois.numeros.xNeutro > base.numeros.xNeutro);
  // asa menor: o estol sobe e a tela é avisada
  const asa = papel(lidas, "asa");
  for (const e of asa.estacoes) e.corda *= 0.8;
  const menor = certo(analisar(lidas, base.condicao));
  igual("asa com 80 % da corda: estol × 1/√0,8", menor.numeros.vEstol, 9 / Math.sqrt(0.8), 3e-4);
  verdade("com aviso", temAviso(menor, "acima dos 9 m/s pedidos"));
}
{
  const s = perfilNaca("4415"), r = certo(dimensionar(entradas({ perfilAsa: s, perfilCauda: s, incidencia: 2 }), polarFixa(1.4)));
  const asa = papel(r.partes, "asa");
  verdade("perfis trocados em todas as estações, e incidência", asa.perfis.length === 1 && asa.perfis[0].nome === s.nome && papel(r.partes, "estabilizador").perfis[0].nome === s.nome && asa.incidencia === 2);
  verdade("deriva com perfil arqueado avisa; a padrão não", temAviso(r, "não é simétrico") && !temAviso(base, "não é simétrico"));
  const vol = certo(dimensionar(entradas({ vh: 0.8, vv: 0.03 }), polarFixa(1.4)));
  verdade("volumes de cauda pedidos, com aviso fora da faixa", Math.abs(vol.numeros.vh - 0.8) < 1e-3 && Math.abs(vol.numeros.vv - 0.03) < 1e-4 && temAviso(vol, "Volume de cauda horizontal de 0,8") && !temAviso(vol, "Volume de cauda vertical"));
  verdade("cauda em T continua na conta", analisar(trocarCauda(base.partes, "t").partes, base.condicao).ok);
}

// ---------- entradas impossíveis: recusa no campo certo, nunca NaN ----------
const recusado = (nome: string, r: Dimensionamento | Analise, campo: string, trecho: string) =>
  verdade(`recusa: ${nome}`, !r.ok && ((r.erros as Record<string, string>)[campo] ?? "").includes(trecho), r.ok ? "passou" : JSON.stringify(r.erros));
recusado("envergadura pequena demais para a massa", dimensionar(entradas({ envergaduraMax: 700 }), polarFixa(1.4)), "envergaduraMax", "Envergadura pequena demais");
recusado("estol acima do cruzeiro", dimensionar(entradas({ vEstol: 16 }), polarFixa(1.4)), "vEstol", "menor que a de cruzeiro");
recusado("estol igual ao cruzeiro", dimensionar(entradas({ vEstol: 15 }), polarFixa(1.4)), "vEstol", "menor que a de cruzeiro");
recusado("perfil sem Cl máximo", dimensionar(entradas(), { resumo: { clMax: null } }), "perfilAsa", "não tem Cl máximo");
recusado("Cl máximo NaN", dimensionar(entradas(), polarFixa(NaN)), "perfilAsa", "não tem Cl máximo");
recusado("massa vazia", dimensionar(entradas({ massa: null }), polarFixa(1.4)), "massa", "Preencha");
recusado("massa NaN", dimensionar(entradas({ massa: NaN }), polarFixa(1.4)), "massa", "Preencha");
recusado("massa de aeronave tripulada", dimensionar(entradas({ massa: 400 }), polarFixa(1.4)), "massa", "Use de");
recusado("envergadura infinita", dimensionar(entradas({ envergaduraMax: Infinity }), polarFixa(1.4)), "envergaduraMax", "Use de");
recusado("asa além do limite de área", dimensionar(entradas({ massa: 25, vEstol: 3, envergaduraMax: 8000 }), polarFixa(1.4)), "vEstol", "precisaria de");
recusado("asa pequena demais", dimensionar(entradas({ massa: 0.05, vEstol: 14 }), polarFixa(1.4)), "vEstol", "diminua a velocidade de estol");
recusado("sem estabilizador", analisar(base.partes.filter((p) => p.nome !== "Estabilizador"), base.condicao), "partes", "Falta o estabilizador");
recusado("cauda em V", analisar(partesDoModelo("caudaV"), base.condicao), "partes", "convencional");
recusado("cauda à frente da asa", analisar(base.partes.map((p) => (p.nome === "Estabilizador" ? { ...p, pose: { x: -900, y: 0, z: 0, giro: 0 } } : p)), base.condicao), "partes", "atrás da asa");
{
  verdade("a sugestão da recusa resolve", (() => {
    const r = dimensionar(entradas({ envergaduraMax: 700 }), polarFixa(1.4)), t = r.ok ? "" : r.erros.envergaduraMax!;
    const [, b, vs, m] = t.match(/envergadura de ([\d.]+) mm.*estol a ([\d,]+) m\/s.*massa de até ([\d,]+) kg/)!.map((x) => Number(x.replace(".", "").replace(",", ".")));
    return [{ envergaduraMax: b }, { envergaduraMax: 700, vEstol: vs }, { envergaduraMax: 700, massa: m }].every((o) => dimensionar(entradas(o), polarFixa(1.4)).ok);
  })());
  let ruins = 0, prontas = 0;
  for (const massa of [0.05, 0.4, 3, 25]) for (const vEstol of [2, 6, 14, 40]) for (const vCruzeiro of [3, 15, 60]) for (const envergaduraMax of [200, 900, 3000, 8000]) for (const cl of [0.3, 1.2, 2.5]) {
    const r = dimensionar(entradas({ massa, vEstol, vCruzeiro, envergaduraMax }), polarFixa(cl));
    const texto = JSON.stringify(r);
    if (/NaN|Infinity|null|undefined/.test(r.ok ? JSON.stringify([r.numeros, r.avisos, r.partes]) : texto) || (!r.ok && !Object.keys(r.erros).length)) ruins++;
    if (r.ok) prontas++;
  }
  verdade("576 combinações: número ou motivo, nunca NaN", ruins === 0 && prontas > 50, `${prontas} prontas`);
}

// ---------- polar no Reynolds do estol ----------
async function polares() {
  let vezes = 0;
  // Cl máximo que cresce com o Reynolds: a conta tem de assentar
  const r = certo(await dimensionarComPolares(entradas(), (_, { re }) => (vezes++, { resumo: { clMax: { cl: 0.9 + 0.1 * Math.log10(re), alfa: 13, noLimite: false } }, polar: { re, avisos: [] } })));
  igual("Cl máximo no Reynolds da própria asa", r.numeros.clMaxPerfil, 0.9 + 0.1 * Math.log10(r.numeros.reEstol), 1e-3);
  verdade("em poucas polares e sem aviso de Reynolds", vezes <= 4 && !temAviso(r, "recalcule"), vezes);
  vezes = 0;
  // degrau: 1,6 acima de Re 125.000 (a corda encolhe e o Re cai) e 1,0 abaixo (a corda cresce e o Re sobe): nunca assenta
  const s = certo(await dimensionarComPolares(entradas(), (_, { re }) => (vezes++, polarFixa(re > 125000 ? 1.6 : 1))));
  verdade("Cl máximo que oscila: usa o menor e avisa", vezes === 10 && s.numeros.clMaxPerfil === 1 && temAviso(s, "muda muito perto"), vezes);
  recusado("polar que falha", await dimensionarComPolares(entradas(), () => Promise.reject(new Error("faltam os pesos"))), "perfilAsa", "faltam os pesos");
  recusado("polar sem Cl máximo", await dimensionarComPolares(entradas(), () => ({ resumo: { clMax: null } })), "perfilAsa", "não tem Cl máximo");
  verdade("polar de outro Reynolds avisa", temAviso(certo(dimensionar(entradas(), { ...polarFixa(1.4), polar: { re: 500000, avisos: [] } })), "recalcule a polar"));
  verdade("estol fora da faixa da polar avisa", temAviso(certo(dimensionar(entradas(), polarFixa(1.4, true))), "não apareceu na polar"));
  verdade("e diz que a área pode faltar, não sobrar", temAviso(certo(dimensionar(entradas(), polarFixa(1.4, true))), "a área pode faltar"));

  const pasta = new URL("../public/polares/", import.meta.url), arquivo = existsSync(pasta) && readdirSync(pasta).find((f) => f.endsWith(".bin"));
  if (!arquivo) return console.warn("AVISO: assistente não testado com a rede: faltam os pesos (rode `pnpm pesos`).");
  const b = readFileSync(new URL(arquivo, pasta)), rede = lerPesos(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)!;
  const real = certo(await dimensionarComPolares(entradas(), (p, c) => calcularPolar(rede, p, c)));
  verdade("NACA 2412 pela rede: Cl máximo e área plausíveis", real.numeros.clMaxPerfil > 1.1 && real.numeros.clMaxPerfil < 1.5 && real.numeros.area > 22 && real.numeros.area < 31, `${real.numeros.clMaxPerfil} ${real.numeros.area} dm²`);
}

// ---------- a margem usa o ponto neutro mais à frente ----------
{
  const r = certo(dimensionar(entradas(), polarFixa(1.4))), c = r.condicao, f = r.numeros.hNeutroFormula;
  const frente = certo(analisar(r.partes, c, undefined, f - 3)), atras = certo(analisar(r.partes, c, undefined, f + 3));
  igual("malha à frente: vale a malha", frente.numeros.hNeutro, f - 3, 1e-9);
  igual("malha à frente: o outro número continua o da fórmula", frente.numeros.hNeutroFormula, f, 1e-9);
  igual("malha à frente: ponto neutro em mm anda 3 % da corda", r.numeros.xNeutro - frente.numeros.xNeutro, 0.03 * r.numeros.cordaMedia, 1e-9);
  igual("sem centro de massa: o recomendado anda junto", r.numeros.xCg - frente.numeros.xCg, 0.03 * r.numeros.cordaMedia, 1e-9);
  igual("malha atrás: vale a fórmula", atras.numeros.hNeutro, f, 1e-9);
  verdade("malha atrás: os dois números à mostra", atras.numeros.hNeutroMalha === f + 3 && atras.hipoteses.some((h) => h.includes("mais à frente entre")));
  const comCg = certo(analisar(r.partes, c, { x: r.numeros.xCg }, f - 15));
  verdade("com o centro de massa informado, a malha à frente pode tornar instável", comCg.instavel && temAviso(comCg, "Instável"));
}

// ---------- massa estimada guardada no grupo (tela, §9.2) ----------
{
  const condicao = certo(dimensionar(entradas(), polarFixa(1.4))).condicao;
  const lidas = lerDadosAssistente({ condicao, massas: [{ nome: "Peça", massa: 13, x: 10, estimativa: "Estimativa" }, { massa: 0.1, x: 0, estimativa: 3 }] })!.massas;
  verdade("o aviso de estimativa volta com o documento; valor que não é texto sai", lidas[0].estimativa === "Estimativa" && !("estimativa" in lidas[1]), JSON.stringify(lidas));
}

// ---------- fórmulas fechadas × malha de vórtices ----------
for (const [alongamento, deMenos, ateMenos] of [[6, 1.5, 3.5], [10, 3.5, 5.5]] as const) {
  const r = certo(dimensionar(entradas({ alongamento, envergaduraMax: 3000 }), polarFixa(1.4))), m = conferirPelaMalha(r.partes, r.condicao);
  const erro = ([f, v]: [number, number]) => 100 * (f / v - 1);
  verdade(`malha, alongamento ${alongamento}: inclinação da asa`, erro(m.aAsa) > 0 && erro(m.aAsa) < 7, `${m.aAsa} (${erro(m.aAsa).toFixed(1)} %)`);
  verdade(`malha, alongamento ${alongamento}: CD induzido com e = 1`, Math.abs(erro(m.cdInduzido)) < 2.5, `${m.cdInduzido} (${erro(m.cdInduzido).toFixed(1)} %)`);
  // divergência conhecida (documento, "Como ficou (F7)"): a fórmula põe o ponto neutro mais atrás
  const d = m.hNeutro[0] - m.hNeutro[1];
  verdade(`malha, alongamento ${alongamento}: ponto neutro da fórmula ${deMenos} a ${ateMenos} % da corda mais atrás`, d > deMenos && d < ateMenos, `${m.hNeutro} (${d.toFixed(1)})`);
}

polares().then(() => {
  console.log(falhas ? `\n${falhas} falha(s)` : "\nAssistente de aeronave: tudo certo");
  process.exit(falhas ? 1 : 0);
});
