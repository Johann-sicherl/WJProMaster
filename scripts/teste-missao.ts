// Teste da escolha do perfil pela missão (src/aerofolios/missao.ts): exemplos do §9 e critérios 1 a 6 do §10 de
// docs/funcional/perfil-por-missao.md, com polares de tabela (hipóteses, não saída da rede). Não precisa dos pesos.
// No fim, com os pesos (`pnpm pesos`), os NACA de fábrica pela rede de verdade; sem eles essa parte é pulada com aviso.
import { existsSync, readFileSync } from "node:fs";
import {
  alfaNoCl, areaPelaEnvergadura, areaPeloEstol, avisosDaMissao, calcularMissao, CAMPOS_MISSAO, CONJUNTOS_PESOS, entradasIniciais, selecionarPerfis,
  validarMissao, type CampoMissao, type CandidatoMissao, type LimitesMissao, type Missao, type Pesos, type SelecaoMissao,
} from "../src/aerofolios/missao";
import { lerPesos } from "../src/aerofolios/neuralfoil";
import { perfilNaca } from "../src/aerofolios/perfil";
import { ORIGEM_PESOS } from "../src/aerofolios/pesosPolares";
import { resumirPolar, varrerPerfis, type CurvasPolar, type ResultadoVarredura } from "../src/aerofolios/polar";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number | null | undefined, esperado: number, tol: number) =>
  verdade(nome, v != null && Math.abs(v - esperado) <= tol, `${v} (esperado ${esperado} ± ${tol})`);
/** critério 1: erro < 0,1 % (mais meia unidade da última casa escrita no documento) */
const relativo = (nome: string, v: number, esperado: number, casa = 0) => perto(nome, v, esperado, 0.001 * Math.abs(esperado) + casa / 2);
const igual = (nome: string, v: unknown, esperado: unknown) => verdade(nome, JSON.stringify(v) === JSON.stringify(esperado), JSON.stringify(v));

type Linha = [nome: string, t: number, clMax: number, alfaZero: number, a0: number, cd: number, cm: number, confianca: number];

/** Tabela do §9: α de −8° a 18°, reta até o Cl máximo dado e queda depois; Cd, Cm e confiança constantes. */
function polar([, , clMax, zero, a0, cd, cm, conf]: Linha) {
  const alfa = Array.from({ length: 27 }, (_, i) => i - 8), alfaMax = zero + clMax / a0;
  const cl = alfa.map((a) => (a <= alfaMax ? a0 * (a - zero) : clMax - 0.05 * (a - alfaMax)));
  const k = (v: number) => alfa.map(() => v);
  const curvas: CurvasPolar = { alfa, cl, cd: k(cd), cm: k(cm), xtrSup: null, xtrInf: null, confianca: k(conf) };
  return { curvas, resumo: { ...resumirPolar(curvas), clMax: { cl: clMax, alfa: alfaMax, noLimite: false } } };
}
const candidato = (l: Linha): CandidatoMissao => ({ id: l[0], nome: l[0], espessura: l[1], bordoFuga: 0.3, estol: polar(l), cruzeiro: polar(l) });

const pesosDe = (id: string): Pesos => ({ ...CONJUNTOS_PESOS.find((c) => c.id === id)!.pesos });
const LIMITES: LimitesMissao = { narizMax: 12, espessuraMin: 7, bordoFugaMin: 0 };

const TREINADOR: Missao = { massa: 1.5, vCruzeiro: 14, vEstol: 8, area: 42, alongamento: 5.5, temperatura: 25, altitude: 800, incidencia: 2, oswald: 0.8 };
const T: Linha[] = [
  ["T1", 12, 1.3, -2, 0.105, 0.013, -0.045, 0.95],
  ["T2", 15, 1.38, -4, 0.1, 0.0165, -0.095, 0.93],
  ["T3", 9, 1.05, -2, 0.108, 0.0105, -0.04, 0.95],
  ["T4", 6, 1.2, -3, 0.105, 0.011, -0.07, 0.9],
  ["T5", 12, 1.2, 0, 0.1, 0.012, 0, 0.96],
  ["T6", 11, 1.25, -2.5, 0.105, 0.0118, -0.06, 0.6],
];
const PLANADOR: Missao = { massa: 1.2, vCruzeiro: 10, vEstol: 7, area: 40, alongamento: 12, temperatura: 20, altitude: 0, incidencia: 2, oswald: 0.8 };
const P: Linha[] = [
  ["P1", 8.5, 1.25, -2.5, 0.105, 0.0121, -0.055, 0.93],
  ["P2", 9.6, 1.35, -3.5, 0.105, 0.0135, -0.085, 0.9],
  ["P3", 12, 1.3, -2, 0.105, 0.0165, -0.045, 0.95],
  ["P4", 7.5, 1.08, -2, 0.108, 0.0105, -0.03, 0.9],
  ["P5", 8, 1.22, -3, 0.105, 0.0118, -0.07, 0.72],
];
const treinador = T.map(candidato), planador = P.map(candidato);
const ids = (s: SelecaoMissao) => s.aprovados.map((p) => p.id).join();

// ---------- critérios 1 e 2: exemplos do §9 ----------
{
  const n = calcularMissao(TREINADOR);
  relativo("treinador: ρ", n.rho, 1.0759);
  relativo("treinador: μ", n.mu, 1.8371e-5);
  relativo("treinador: b", n.envergadura, 1.52);
  relativo("treinador: c", n.corda, 0.2763);
  relativo("treinador: carga alar", n.cargaAlar, 35.7);
  relativo("treinador: Re no estol", n.reEstol, 129_463);
  relativo("treinador: Re no cruzeiro", n.reCruzeiro, 226_560);
  relativo("treinador: CL no estol", n.clEstol, 1.0173);
  relativo("treinador: Cl exigido do perfil", n.clPerfil, 1.1304);
  relativo("treinador: CL de cruzeiro", n.clCruzeiro, 0.3322);
  relativo("treinador: CD induzido", n.cdInduzido, 0.00798, 1e-5);

  const s = selecionarPerfis(TREINADOR, LIMITES, pesosDe("treinador"), treinador);
  igual("treinador: ordem", ids(s), "T2,T1,T6");
  igual("treinador: contadores", s.cortes, { espessura: 1, bordoFuga: 0, semPolar: 0, estol: 1, nariz: 1, cruzeiro: 0 });
  verdade("treinador: total = cortes + aprovados", s.total === 6 && s.aprovados.length === 3 && !s.faltam.estol.length && !s.faltam.cruzeiro.length && !s.sugestoes.length);
  const esperado: Record<string, [nota: number, folga: number, nariz: number, n: number[]]> = {
    T1: [64.7, 15, 9.91, [0.908, 0.5, 0.7, 0.667]],
    T2: [73.4, 22.1, 8.39, [0.715, 0.736, 0.367, 1]],
    T6: [51.3, 10.6, 9.41, [1, 0.353, 0.6, 0.556]],
  };
  for (const p of s.aprovados) {
    const [nota, folga, nariz, n4] = esperado[p.id];
    perto(`${p.id}: nota`, p.nota, nota, 0.1);
    perto(`${p.id}: folga de estol %`, 100 * p.folgaEstol, folga, 0.06);
    perto(`${p.id}: ângulo do nariz`, p.anguloNariz, nariz, 0.01);
    [p.n.arrasto, p.n.estol, p.n.momento, p.n.estrutura].forEach((v, i) => perto(`${p.id}: n${i + 1}`, v, n4[i], 0.0006));
  }
  const t2 = s.aprovados[0];
  perto("T2: CD da asa", t2.cdAsa, 0.0245, 5e-5);
  perto("T2: arrasto da asa (N)", t2.arrastoAsa, 1.08, 0.005);
  perto("T2: L/D só da asa", t2.eficienciaAsa, 13.6, 0.05);
  perto("T2: ângulo do perfil (1,0173/0,1 − 4)", t2.alfaPerfil, 6.173, 0.001);
  verdade("posição e selos", s.aprovados.map((p) => p.posicao).join() === "1,2,3" && !t2.confiancaBaixa && s.aprovados[2].confiancaBaixa && !t2.formaAproximada);
  // os cortados também conferem: sem limites de espessura e de ângulo, T5 e T4 aparecem com os valores da tabela
  const todos = selecionarPerfis(TREINADOR, { narizMax: 25, espessuraMin: 0, bordoFugaMin: 0 }, pesosDe("treinador"), treinador).aprovados;
  perto("T5: ângulo do nariz", todos.find((p) => p.id === "T5")?.anguloNariz, 12.39, 0.01);
  perto("T4: ângulo do nariz", todos.find((p) => p.id === "T4")?.anguloNariz, 8.91, 0.01);

  // ---------- critério 5: a frase ----------
  igual("frase do T2 (exemplo do §5.3)", t2.motivo, "Espesso (15 %), bom para a longarina, e estol com 22 % de folga; pede mais do estabilizador (Cm −0,095).");
  igual("frase do T1 (sem ressalva)", s.aprovados[1].motivo, "Arrasto 10 % acima do menor e momento baixo (Cm −0,045).");
  igual("frase do T6 (confiança baixa)", s.aprovados[2].motivo, "O menor arrasto no cruzeiro e momento baixo (Cm −0,060); pouca folga de estol (11 %) (estimativa incerta neste Re).");
  const soMomento = selecionarPerfis(TREINADOR, LIMITES, { arrasto: 0, estol: 0, momento: 10, estrutura: 0 }, treinador).aprovados.find((p) => p.id === "T2")!;
  igual("frase sem ponto forte: só a ressalva", soMomento.motivo, "Pede mais do estabilizador (Cm −0,095).");
  const outraOrdem = selecionarPerfis(TREINADOR, LIMITES, pesosDe("treinador"), [...treinador].reverse());
  igual("mesmos números em outra ordem de entrada: mesma lista", outraOrdem.aprovados, s.aprovados);
}
{
  const n = calcularMissao(PLANADOR);
  relativo("planador: ρ", n.rho, 1.2041);
  relativo("planador: μ", n.mu, 1.8133e-5);
  relativo("planador: b", n.envergadura, 2.191);
  relativo("planador: c", n.corda, 0.1826);
  relativo("planador: carga alar", n.cargaAlar, 30);
  relativo("planador: Re no estol", n.reEstol, 84_866);
  relativo("planador: Re no cruzeiro", n.reCruzeiro, 121_237);
  relativo("planador: CL no estol", n.clEstol, 0.9973);
  relativo("planador: Cl exigido do perfil", n.clPerfil, 1.1081);
  relativo("planador: CL de cruzeiro", n.clCruzeiro, 0.4887);
  relativo("planador: CD induzido", n.cdInduzido, 0.00792, 1e-5);
  const s = selecionarPerfis(PLANADOR, LIMITES, pesosDe("planador"), planador);
  igual("planador: ordem", ids(s), "P1,P2,P5,P3");
  igual("planador: contadores", s.cortes, { espessura: 0, bordoFuga: 0, semPolar: 0, estol: 1, nariz: 0, cruzeiro: 0 });
  const esperado: Record<string, [number, number, number]> = { P1: [79.7, 12.8, 6.89], P2: [77.7, 21.8, 5.89], P3: [68.4, 17.3, 7.39], P5: [73.5, 10.1, 6.39] };
  for (const p of s.aprovados) {
    perto(`${p.id}: nota`, p.nota, esperado[p.id][0], 0.1);
    perto(`${p.id}: folga de estol %`, 100 * p.folgaEstol, esperado[p.id][1], 0.06);
    perto(`${p.id}: ângulo do nariz`, p.anguloNariz, esperado[p.id][2], 0.01);
  }
  verdade("arrasto relativo ao melhor aprovado (P5), não ao P4 cortado", s.aprovados.find((p) => p.id === "P5")!.n.arrasto === 1);
}

// ---------- critério 3: §9.3, nenhum passa ----------
const aplicar = (m: Missao, l: LimitesMissao, campo: CampoMissao, valor: number): [Missao, LimitesMissao] =>
  campo in l ? [m, { ...l, [campo]: valor }] : [{ ...m, [campo]: valor }, l];
/** Cada valor proposto, sozinho, precisa aprovar ao menos um e caber no campo. */
function confereSugestao(nome: string, m: Missao, l: LimitesMissao, itens: CandidatoMissao[], corte: string, campos: string) {
  const s = selecionarPerfis(m, l, pesosDe("planador"), itens);
  const g = s.sugestoes[0];
  verdade(`${nome}: nenhum passa, corte principal ${corte}`, s.aprovados.length === 0 && g?.corte === corte, JSON.stringify(g));
  igual(`${nome}: campos propostos`, g.valores.map((v) => v.campo).join(), campos);
  for (const { campo, valor } of g.valores) {
    const [m2, l2] = aplicar(m, l, campo, valor);
    const r = selecionarPerfis(m2, l2, pesosDe("planador"), itens);
    verdade(`${nome}: ${campo} = ${valor} aprova`, r.aprovados.length > 0 && validarMissao({ ...m2, ...l2 }, pesosDe("planador")).ok, ids(r));
  }
  return s;
}
{
  const lento = { ...PLANADOR, vEstol: 5.5 };
  const n = calcularMissao(lento);
  relativo("Vs 5,5: CL no estol", n.clEstol, 1.615, 1e-3);
  relativo("Vs 5,5: Cl exigido", n.clPerfil, 1.795, 1e-3);
  const s = confereSugestao("planador a 5,5 m/s", lento, LIMITES, planador, "estol", "vEstol,area");
  igual("os cinco caem no estol", s.cortes.estol, 5);
  // mínimo exato 6,3418: 6,34 ainda exige mais que 0,9 × 1,35, por isso o valor sai arredondado para cima
  perto("Vs exato pelo Clmáx 1,35", 5.5 * Math.sqrt(n.clEstol / (0.9 * 1.35)), 6.3418, 1e-4);
  igual("Vs e área propostos", s.sugestoes[0].valores.map((v) => v.valor), [6.35, 53.2]);
  igual("texto do estol", s.sugestoes[0].texto, "O melhor perfil aceita Vs ≥ 6,35 m/s ou área ≥ 53,2 dm².");
  igual("com 6,34 ainda não passa nenhum", selecionarPerfis({ ...lento, vEstol: 6.34 }, LIMITES, pesosDe("planador"), planador).cortes.estol, 5);

  // nariz apertado: o Clmáx sozinho proporia um Vs em que o ângulo ainda corta
  confereSugestao("estol com nariz ≤ 6°", lento, { ...LIMITES, narizMax: 6 }, planador, "estol", "vEstol,area");
  confereSugestao("ângulo", PLANADOR, { ...LIMITES, narizMax: 4 }, planador, "nariz", "narizMax,incidencia");
  confereSugestao("espessura", PLANADOR, { ...LIMITES, espessuraMin: 20 }, planador, "espessura", "espessuraMin");
  confereSugestao("bordo de fuga", PLANADOR, { ...LIMITES, bordoFugaMin: 2 }, planador, "bordoFuga", "bordoFugaMin");
  const pesado = selecionarPerfis({ ...lento, massa: 25, area: 40, vCruzeiro: 6 }, LIMITES, pesosDe("planador"), planador);
  igual("Vs proposto acima do cruzeiro e área fora da faixa não são oferecidos", pesado.sugestoes[0].valores, []);

  perto("área pelo estol: treinador", areaPeloEstol(TREINADOR), 42.73, 0.005);
  perto("área pelo estol: planador", areaPeloEstol(PLANADOR), 39.89, 0.005);
  perto("área pelo estol: CL 1,0 devolve CL 1,0", calcularMissao({ ...TREINADOR, area: areaPeloEstol(TREINADOR) }).clEstol, 1, 1e-12);
  perto("área pela envergadura", areaPelaEnvergadura(calcularMissao(TREINADOR).envergadura, 5.5), 42, 1e-9);
}

// ---------- critério 4: validação ----------
{
  const bons = { ...TREINADOR, ...LIMITES }, pesos = pesosDe("equilibrado");
  const erros = (e: Parameters<typeof validarMissao>[0], p: Partial<Pesos> = pesos) => ((r) => (r.ok ? {} : r.erros))(validarMissao(e, p));
  verdade("entradas boas passam", validarMissao(bons, pesos).ok);
  igual("campos que começam vazios", Object.keys(erros(entradasIniciais())), ["massa", "vEstol", "area"]);
  igual("nada preenchido: mensagem em todos", Object.keys(erros({})).length, Object.keys(CAMPOS_MISSAO).length);
  const passouReto = (Object.keys(CAMPOS_MISSAO) as CampoMissao[]).filter((c) => {
    const { min, max } = CAMPOS_MISSAO[c];
    return ![min - 0.01, max + 0.01, NaN, Infinity, -Infinity, null].every((v) => c in erros({ ...bons, [c]: v })) || [min, max].some((v) => c in erros({ ...bons, vEstol: 2, vCruzeiro: 60, [c]: v }));
  });
  igual("faixa de cada campo: pontas valem, fora delas não", passouReto, []);
  igual("mensagem da faixa", erros({ ...bons, massa: 30 }).massa, "Use de 0,05 a 25 kg.");
  igual("mensagem da faixa com sinal", erros({ ...bons, incidencia: 11 }).incidencia, "Use de −5 a 10°.");
  igual("Vs = Vc", Object.keys(erros({ ...bons, vEstol: 14 })), ["vEstol"]);
  igual("pesos todos 0", Object.keys(erros(bons, { arrasto: 0, estol: 0, momento: 0, estrutura: 0 })), ["pesos"]);
  verdade("peso fora da faixa, vazio ou NaN", [-1, 101, NaN, undefined].every((v) => "pesos" in erros(bons, { ...pesos, arrasto: v })));

  const avisos = (m: Partial<Missao>) => avisosDaMissao({ ...TREINADOR, ...m });
  igual("sem avisos no treinador", avisos({}), []);
  verdade("Vc < 1,3·Vs só avisa", avisos({ vCruzeiro: 10 }).length === 1 && validarMissao({ ...bons, vCruzeiro: 10 }, pesos).ok);
  verdade("Re do estol abaixo de 50 mil", avisos({ area: 5 }).some((a) => a.includes("não se confirmar") && !a.includes("triagem")));
  verdade("Re do estol abaixo de 20 mil: triagem", avisos({ area: 2, alongamento: 20 }).some((a) => a.includes("triagem")));
  // nas pontas das faixas o Reynolds ainda serve ao motor das polares (1.000 a 10⁹) e o Mach fica abaixo de 0,3
  const menor = calcularMissao({ ...TREINADOR, vEstol: 2, area: 2, alongamento: 30, temperatura: 50, altitude: 5000 });
  const maior = calcularMissao({ ...TREINADOR, vCruzeiro: 60, area: 500, alongamento: 2, temperatura: -20, altitude: 0 });
  verdade("Reynolds e Mach nas pontas das faixas", menor.reEstol > 1000 && maior.reCruzeiro < 1e9 && maior.mach < 0.3, `${menor.reEstol.toFixed(0)} a ${maior.reCruzeiro.toFixed(0)}, Mach ${maior.mach.toFixed(2)}`);
}

// ---------- critério 6: polares incompletas ou com erro ----------
{
  const pesos = pesosDe("treinador");
  const um = (c: Partial<CandidatoMissao>, l = LIMITES) => selecionarPerfis(TREINADOR, l, pesos, [{ ...treinador[0], ...c }]);
  const cortado = (s: SelecaoMissao) => Object.entries(s.cortes).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join();
  const comPico = (cl: number, noLimite: boolean) => ((p) => ({ ...p, resumo: { ...p.resumo, clMax: { ...p.resumo.clMax!, cl, noLimite } } }))(polar(T[0]));
  const piso = um({ estol: comPico(1.3, true) }).aprovados[0];
  verdade("sem pico, maior Cl basta: passa e sai marcado como piso", piso?.clMaxPiso === true && Math.abs(piso.folgaEstol - 0.15) < 0.001);
  igual("sem pico, maior Cl não basta: estol", cortado(um({ estol: comPico(1.1, true) })), "estol 1");
  igual("erro no estol: sem polar", cortado(um({ estol: { erro: "x" } })), "semPolar 1");
  igual("erro no cruzeiro: sem polar", cortado(um({ cruzeiro: { erro: "x" } })), "semPolar 1");
  const curva = polar(T[0]);
  igual("curva que não sobe: sem polar", cortado(um({ estol: { ...curva, resumo: resumirPolar({ ...curva.curvas, cl: curva.curvas.alfa.map((a) => -a) }) } })), "semPolar 1");
  igual("polar sem Cm ou sem confiança (não calculada): sem polar", [cortado(um({ cruzeiro: { ...curva, curvas: { ...curva.curvas, cm: null } } })), cortado(um({ cruzeiro: { ...curva, curvas: { ...curva.curvas, confianca: null } } }))], ["semPolar 1", "semPolar 1"]);
  igual("não chega ao CL de cruzeiro", cortado(um({ cruzeiro: polar(["", 12, 0.3, -2, 0.105, 0.013, 0, 0.95]) })), "cruzeiro 1");
  igual("conta uma vez só, no primeiro corte", cortado(um({ espessura: 5, estol: { erro: "x" } })), "espessura 1");
  igual("bordo de fuga ligado", cortado(um({}, { ...LIMITES, bordoFugaMin: 1 })), "bordoFuga 1"); // 0,3 % de 276 mm = 0,83 mm
  igual("bordo de fuga no limite passa", um({}, { ...LIMITES, bordoFugaMin: 0.82 }).aprovados.length, 1);
  igual("espessura comparada como na tela (11,96 = 12,0)", um({ espessura: 11.96 }, { ...LIMITES, espessuraMin: 12 }).aprovados.length, 1);
  verdade("forma aproximada", um({ desvioForma: 0.006 }).aprovados[0].formaAproximada && !um({ desvioForma: 0.005 }).aprovados[0].formaAproximada);
  // confiança: vale a menor entre o cruzeiro e o Cl máximo do estol
  const semPicoConfiavel = { ...curva, curvas: { ...curva.curvas, confianca: curva.curvas.alfa.map((a) => (a > 9 ? 0.45 : 0.99)) } };
  perto("confiança no Cl máximo do estol", um({ estol: semPicoConfiavel }).aprovados[0].confianca, 0.45, 1e-9);

  // duas fases: o que falta calcular
  const semNada = selecionarPerfis(TREINADOR, LIMITES, pesos, treinador.map(({ estol: _e, cruzeiro: _c, ...c }) => c));
  igual("sem polares: só os cortes geométricos", [semNada.cortes.espessura, semNada.faltam.estol.join(), semNada.aprovados.length, semNada.sugestoes.length], [1, "T1,T2,T3,T5,T6", 0, 0]);
  const soEstol = treinador.map(({ cruzeiro: _c, ...c }) => c);
  igual("com o estol: cruzeiro só de quem passou", selecionarPerfis(TREINADOR, LIMITES, pesos, soEstol).faltam, { estol: [], cruzeiro: ["T1", "T2", "T6"] });
  igual("ângulo afrouxado depois: pede o cruzeiro do que voltou", selecionarPerfis(TREINADOR, { ...LIMITES, narizMax: 13 }, pesos, treinador.map((c) => (c.id === "T5" ? soEstol[4] : c))).faltam.cruzeiro, ["T5"]);
  igual("catálogo vazio não falha", ((s) => [s.total, s.aprovados.length, s.sugestoes.length])(selecionarPerfis(TREINADOR, LIMITES, pesos, [])), [0, 0, 0]);

  // empate: iguais em tudo menos no nome; e nota quase igual com Cd menor
  const gemeos = ["NACA 2412", "NACA 212", "AG 3"].map((nome) => ({ ...treinador[0], id: nome, nome }));
  igual("empate: ordem pelo nome", ids(selecionarPerfis(TREINADOR, LIMITES, pesos, gemeos)), "AG 3,NACA 212,NACA 2412");
  const l1: Linha = ["a", 12, 1.3, -2, 0.105, 0.013, -0.045, 0.95], l2: Linha = ["b", 12, 1.3, -2, 0.105, 0.01299, -0.0453, 0.95];
  const quase = selecionarPerfis(TREINADOR, LIMITES, pesos, [candidato(l1), candidato(l2)]).aprovados;
  verdade("empate por menos de 0,05: menor Cd na frente", quase[0].id === "b" && quase[0].nota < quase[1].nota && quase[1].nota - quase[0].nota < 0.05, quase.map((p) => p.nota.toFixed(4)).join(" | "));

  // leitura do α: primeira vez que chega ao Cl, sem cair na descida depois do estol
  perto("α no Cl", alfaNoCl(curva.curvas, curva.resumo, 0.525), 3, 1e-9);
  igual("α no Cl zero e acima do máximo", [alfaNoCl(curva.curvas, curva.resumo, 0), alfaNoCl(curva.curvas, curva.resumo, 1.31)], [-2, null]);
  const alto = { ...curva.curvas, cl: curva.curvas.alfa.map((a) => 0.9 + 0.02 * a) };
  igual("curva que já começa acima do Cl pedido", alfaNoCl(alto, resumirPolar(alto), 0.5), null);
}

// ---------- com a rede: NACA nas duas missões, em duas fases ----------
const caminho = new URL(`../public/polares/${ORIGEM_PESOS.arquivo}`, import.meta.url);
if (!existsSync(caminho)) {
  console.warn(`${process.env.GITHUB_ACTIONS ? "::warning::" : "AVISO: "}missão com a rede não testada: faltam os pesos (rode \`pnpm pesos\`).`);
} else {
  const lido = readFileSync(caminho);
  const rede = lerPesos(lido.buffer.slice(lido.byteOffset, lido.byteOffset + lido.byteLength) as ArrayBuffer)!;
  const perfis = new Map(["0009", "0012", "2412", "2415", "4412", "4415", "6409", "23012", "4306"].map((d) => [d, perfilNaca(d)]));
  for (const [nome, m, conjunto] of [["treinador", TREINADOR, "treinador"], ["planador", PLANADOR, "planador"]] as const) {
    const itens = new Map([...perfis].map(([id, p]): [string, CandidatoMissao] => [id, { id, nome: p.nome, espessura: p.grandezas.espessura, bordoFuga: p.grandezas.bordoFuga }]));
    const n = calcularMissao(m);
    const escolher = () => selecionarPerfis(m, LIMITES, pesosDe(conjunto), [...itens.values()]);
    const calcular = (qual: "estol" | "cruzeiro", re: number) =>
      varrerPerfis(rede, escolher().faltam[qual].map((id) => ({ id, perfil: () => perfis.get(id)! })), {
        re, aoLote: (rs: ResultadoVarredura[]) => rs.forEach((r) => itens.set(r.id, { ...itens.get(r.id)!, [qual]: r })),
      });
    await calcular("estol", n.reEstol);
    await calcular("cruzeiro", n.reCruzeiro);
    const s = escolher();
    const soma = Object.values(s.cortes).reduce((a, b) => a + b, 0) + s.aprovados.length;
    verdade(`rede, ${nome}: fecha em duas fases`, !s.faltam.estol.length && !s.faltam.cruzeiro.length && soma === s.total && s.cortes.semPolar === 0 && s.cortes.espessura === 1);
    verdade(`rede, ${nome}: há aprovados com números plausíveis`, s.aprovados.length > 0 && s.aprovados.every((p) => p.nota > 0 && p.nota <= 100 && p.cd > 0.004 && p.cd < 0.05 && p.clMax < 2.2 && p.anguloNariz <= 12));
    for (const p of s.aprovados.slice(0, 3)) console.log(`     ${p.posicao}º ${p.nome}: ${p.nota.toFixed(1)}, Clmáx ${p.clMax.toFixed(2)}, Cd ${p.cd.toFixed(4)}, nariz ${p.anguloNariz.toFixed(1)}° — ${p.motivo}`);
  }
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nMissão: tudo certo");
if (falhas) process.exit(1);
