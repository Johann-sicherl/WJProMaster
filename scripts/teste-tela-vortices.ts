// Contas da tela da malha de vórtices (src/aerofolios/contaVortices.ts e graficosVortices.ts) contra o motor
// chamado direto. Rodar: pnpm exec tsx scripts/teste-tela-vortices.ts

import { paramAsaPadrao } from "../src/aerofolios/asa";
import { asasDaPeca } from "../src/aerofolios/asasDaPeca";
import {
  ANGULOS_CURVA, contaVortices, ehMeiaAsa, montarConfig, type AsaParaConta, type EntradaConta, type PontoCurva, type PontoEscolhido,
} from "../src/aerofolios/contaVortices";
import { dominioDe, eliptica, graficosDaCurva, graficosDaEnvergadura } from "../src/aerofolios/graficosVortices";
import { malhaVortices, resolverVortices, superficieDaAsa } from "../src/aerofolios/vortices";
import { propriedadesAr } from "../src/comum/ar";
import { perfilNaca } from "../src/aerofolios/perfil";
import * as op from "../src/esboco/operacoes";
import { novaFeature, novoEsboco, type Feature, type FeatureAsa, type FeatureEsboco, type ParamAsa } from "../src/model";

let falhas = 0;
const verdade = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${nome}${extra ? `  (${extra})` : ""}`);
  if (!ok) falhas++;
};
const perto = (nome: string, a: number, b: number, tol: number) => verdade(nome, Math.abs(a - b) <= tol, `${a} × ${b}`);
const recusa = (nome: string, f: () => unknown, trecho: string) => {
  try {
    f();
    verdade(nome, false, "não recusou");
  } catch (e) {
    verdade(nome, (e as Error).message.includes(trecho), (e as Error).message);
  }
};

const asa = (nome: string, mais: Partial<ParamAsa> = {}): AsaParaConta => ({ nome, param: { ...paramAsaPadrao(), ...mais } });
const entrada = (mais: Partial<EntradaConta> = {}): EntradaConta => ({
  asas: [asa("Asa")], somarOutroLado: true, modo: "alfa", alfa: 3, cl: 0.5, velocidade: 15, altitude: 0, malha: "normal", ...mais,
});
const rodar = (e: EntradaConta) => {
  const curva: PontoCurva[] = [];
  let p: PontoEscolhido | null = null;
  for (const x of contaVortices(e)) {
    if (x.tipo === "escolhido") p = x.ponto;
    else curva.push(x.ponto);
  }
  return { p: p!, curva };
};

console.log("# Contra o motor chamado direto");
{
  const { p, curva } = rodar(entrada());
  const m = malhaVortices({ superficies: [superficieDaAsa(paramAsaPadrao())], simetria: true, mach: 15 / propriedadesAr(20, 0).som });
  const r = resolverVortices(m, 3);
  for (const k of ["CL", "CDi", "Cm"] as const) perto(k, p[k], r[k], 1e-12);
  perto("ponto neutro", p.pontoNeutro!, r.pontoNeutro!, 1e-9);
  perto("Oswald", p.oswald!, r.oswald!, 1e-12);
  const ar = propriedadesAr(20, 0), qd = 0.5 * ar.rho * 15 ** 2;
  perto("sustentação (N) = q·S·CL", p.sustentacaoN, (qd * r.ref.area * r.CL) / 1e6, 1e-9);
  perto("arrasto induzido (N)", p.arrastoN, (qd * r.ref.area * r.CDi) / 1e6, 1e-9);
  perto("momento (N·m) = q·S·c·Cm", p.momentoNm, (qd * r.ref.area * r.ref.corda * r.Cm) / 1e9, 1e-9);
  verdade("uma faixa por faixa do motor, na envergadura", p.faixas.length === r.faixas.length && p.faixas.every((f) => f.pos >= 0 && f.pos <= 500), String(p.faixas.length));
  verdade("curva nos ângulos pedidos e CL crescente", curva.map((c) => c.alfa).join() === ANGULOS_CURVA.join() && curva.every((c, i) => !i || c.CL > curva[i - 1].CL));
  perto("curva em 0°", curva[2].CL, resolverVortices(m, 0).CL, 1e-12);

  const alto = rodar(entrada({ altitude: 3000 })).p;
  verdade("em altitude o ar é mais fino: menos força", alto.sustentacaoN < p.sustentacaoN * 0.8, `${alto.sustentacaoN.toFixed(2)} N`);
  const calor = rodar(entrada({ temperatura: 35 })).p;
  verdade("sem temperatura = 20 °C, igual a antes", rodar(entrada({ temperatura: 20 })).p.sustentacaoN === p.sustentacaoN && p.rho === ar.rho);
  perto("35 °C ao nível do mar: ρ = p/(R·T)", calor.rho, 101325 / (287.05 * 308.15), 1e-9);
  perto("35 °C: 4,9 % menos força que a 20 °C", calor.sustentacaoN / p.sustentacaoN, 293.15 / 308.15, 1e-4);
  perto("e os coeficientes não mudam", calor.CL, p.CL, 1e-4);
  recusa("temperatura fora", () => rodar(entrada({ temperatura: 80 })), "−60 a 60 °C");
  recusa("temperatura em branco", () => rodar(entrada({ temperatura: NaN })), "−60 a 60 °C");
  const rapido = rodar(entrada({ velocidade: 30 })).p;
  perto("dobro da velocidade: cerca de 4 × a força", rapido.sustentacaoN / p.sustentacaoN, 4, 0.02);
}

console.log("\n# CL desejado");
{
  const p = rodar(entrada({ modo: "cl", cl: 0.6 })).p;
  perto("o ângulo achado dá o CL pedido", p.CL, 0.6, 1e-6);
  perto("e o motor confirma nesse ângulo", resolverVortices(malhaVortices({ superficies: [superficieDaAsa(paramAsaPadrao())], simetria: true, mach: 15 / propriedadesAr(20, 0).som }), p.alfa).CL, 0.6, 1e-6);
  verdade("CL alto avisa que já estolou", rodar(entrada({ modo: "cl", cl: 1.6 })).p.avisos.some((a) => a.includes("estolou")));
  recusa("CL fora do alcance", () => rodar(entrada({ modo: "cl", cl: 9 })), "fora do que o método calcula");
}

console.log("\n# Várias superfícies e posição");
{
  const estab = asa("Estabilizador", { pose: { x: 600, y: 40, z: 0, giro: 0 }, papel: "estabilizador" });
  const deriva = asa("Deriva", { vertical: true, inteira: false, pose: { x: 600, y: 40, z: 0, giro: 0 } });
  const so = rodar(entrada()).p, p = rodar(entrada({ asas: [asa("Asa"), estab, deriva] })).p;
  verdade("deriva no plano fica de fora, com aviso", p.superficies.length === 2 && p.avisos.some((a) => a.startsWith("Deriva: deriva no plano")));
  verdade("o estabilizador recua o ponto neutro", p.pontoNeutro! > so.pontoNeutro! + 10, `${so.pontoNeutro!.toFixed(1)} → ${p.pontoNeutro!.toFixed(1)} mm`);
  verdade("a referência continua sendo a da principal", Math.abs(p.area - so.area) < 1e-6 && Math.abs(p.envergadura - so.envergadura) < 1e-6);
  perto("a soma das superfícies é o total", p.superficies[0].CL + p.superficies[1].CL, p.CL, 1e-9);
  const g90 = montarConfig([asa("Asa"), asa("Deriva", { inteira: false, pose: { x: 600, y: 0, z: 100, giro: 90 } })], true, 0, "normal");
  verdade("pose com giro de 90° vira deriva", g90.superficies[1].vertical);
  const emV = (giro: number, mais: Partial<ParamAsa> = {}) => asa("Cauda em V", { inteira: false, espelhar: true, incidencia: -2, papel: "v", pose: { x: 600, y: 40, z: 0, giro }, ...mais });
  const v = rodar(entrada({ asas: [asa("Asa"), emV(35)] })).p, mach = 15 / propriedadesAr(20, 0).som;
  const direto = resolverVortices(malhaVortices({ superficies: [superficieDaAsa(paramAsaPadrao()), { ...superficieDaAsa(emV(35).param), giro: 35, origem: [600, 40, 0] }], simetria: true, mach }), 3);
  for (const k of ["CL", "CDi", "Cm", "pontoNeutro"] as const) perto(`asa e cauda em V = motor: ${k}`, v[k]!, direto[k]!, 1e-9);
  const deitada = rodar(entrada({ asas: [asa("Asa"), emV(0)] })).p;
  verdade("a cauda em V recua o ponto neutro menos que deitada", v.pontoNeutro! > so.pontoNeutro! + 10 && v.pontoNeutro! < deitada.pontoNeutro!, `${so.pontoNeutro!.toFixed(1)} < ${v.pontoNeutro!.toFixed(1)} < ${deitada.pontoNeutro!.toFixed(1)} mm`);
  verdade("não é tratada como deriva, e a posição na envergadura é a distância ao plano", !v.superficies[1].vertical && v.faixas.filter((f) => f.superficie === 1).every((f) => f.pos > 0 && f.pos < 500 * Math.cos((35 * Math.PI) / 180)));
  verdade("V invertido (giro −35°) também entra", rodar(entrada({ asas: [asa("Asa"), emV(-35)] })).p.superficies[1].CL !== v.superficies[1].CL);
  const sozinha = rodar(entrada({ asas: [emV(35)] })).p, ge = graficosDaEnvergadura(sozinha), el = eliptica(sozinha);
  const soma = (q: [number, number][]) => q.slice(1).reduce((t, a, i) => t + ((a[1] + q[i][1]) / 2) * (a[0] - q[i][0]), 0);
  perto("V como principal: envergadura de ponta a ponta", sozinha.envergadura, 1000 * Math.cos((35 * Math.PI) / 180), 0.5);
  perto("V como principal: elíptica de mesma sustentação", soma(el as [number, number][]) / ((sozinha.CL * sozinha.area) / (2 * sozinha.corda)), 1, 0.003);
  verdade("V como principal: gráficos com a elíptica", ge[0].series.length === 2);
  verdade("meia cauda em V sem espelho: pergunta pelo outro lado", ehMeiaAsa(emV(35, { espelhar: false }).param) && !ehMeiaAsa(emV(35).param) && !ehMeiaAsa(emV(90, { espelhar: false }).param));
  recusa("asa inteira girada", () => montarConfig([asa("Asa"), emV(35, { inteira: true, espelhar: false })], true, 0, "normal"), "asa inteira girada 35°");
  recusa("os dois lados do V como partes separadas", () => rodar(entrada({ asas: [asa("Asa"), emV(35, { espelhar: false }), emV(145, { espelhar: false, incidencia: 2 })] })), "deixe só um deles");
  recusa("deriva como principal, no plano", () => montarConfig([deriva], true, 0, "normal"), "não recebe carga sem vento lateral");
}

console.log("\n# Meia asa, malha e recusas");
{
  const meia = asa("Meia", { inteira: false });
  verdade("meia asa reconhecida", ehMeiaAsa(meia.param) && !ehMeiaAsa(paramAsaPadrao()));
  const dois = rodar(entrada({ asas: [meia] })).p, um = rodar(entrada({ asas: [meia], somarOutroLado: false })).p;
  perto("somando o outro lado = asa inteira", dois.CL, rodar(entrada()).p.CL, 1e-12);
  verdade("sem somar: metade da área e menos sustentação por área", Math.abs(um.area - dois.area / 2) < 1e-6 && um.CL < dois.CL);
  const arqueada = (d: string, malha: "normal" | "fina" = "normal") => montarConfig([asa("Asa", { perfis: [{ ...perfilNaca(d), id: "n" }], estacoes: paramAsaPadrao().estacoes.map((e) => ({ ...e, perfil: "n" })) })], true, 0, malha).config.superficies[0].nCorda;
  verdade("perfil muito arqueado ganha 12 painéis na corda; o comum fica com 6", [arqueada("0012"), arqueada("2412"), arqueada("4412"), arqueada("6409"), arqueada("4412", "fina")].join() === "6,6,12,12,12", [arqueada("0012"), arqueada("2412"), arqueada("4412"), arqueada("6409"), arqueada("4412", "fina")].join());
  const fina = rodar(entrada({ malha: "fina" })).p;
  verdade("malha fina: 4 × os painéis, CL a menos de 1 %", fina.paineis === 4 * dois.paineis && Math.abs(fina.CL / dois.CL - 1) < 0.01, `${dois.paineis} → ${fina.paineis}`);
  recusa("corda zero", () => rodar(entrada({ asas: [asa("Asa", { estacoes: paramAsaPadrao().estacoes.map((e) => ({ ...e, corda: 0 })) })] })), "corda");
  recusa("guiada sem as curvas", () => rodar(entrada({ asas: [asa("Guiada", { guiada: true })] })), "guiada por curvas");
  recusa("velocidade zero", () => rodar(entrada({ velocidade: 0 })), "maior que 0");
  recusa("acima de Mach 0,7", () => rodar(entrada({ velocidade: 300 })), "Mach 0,7");
  recusa("altitude fora", () => rodar(entrada({ altitude: 20000 })), "11 000");
  recusa("ângulo fora", () => rodar(entrada({ alfa: 60 })), "−45° a 45°");
}

{
  const grande = rodar(entrada({ asas: [asa("Asa"), asa("Estabilizador", { pose: { x: 600, y: 40, z: 0, giro: 0 } })], malha: "fina" }));
  verdade("malha grande: curva de 4 em 4 graus", grande.curva.map((c) => c.alfa).join() === "-4,0,4,8,12", `${grande.p.paineis} painéis`);
}

console.log("\n# Asas da peça (botão e Toolbox)");
{
  // esboço no plano Superior (XZ): x do esboço = x da peça, y do esboço = −z da peça
  const esboco = (i: number, x0: number, x1: number): FeatureEsboco => {
    const e = novoEsboco(i, { tipo: "plano", plano: "XZ", deslocamento: 0 });
    op.linha(e, op.ponto(e, { x: x0, y: 0 }), op.ponto(e, { x: x1, y: -500 }));
    return e;
  };
  const ataque = esboco(1, 0, 60), fuga = esboco(2, 200, 160);
  const nova = (i: number, mais: Partial<FeatureAsa> = {}) => ({ ...(novaFeature("asa", i) as FeatureAsa), ...mais }) as FeatureAsa;
  const guiada = nova(1, { guiada: true, curvaAtaque: { tipo: "esboco", id: ataque.id }, curvaFuga: { tipo: "esboco", id: fuga.id } });
  const comum = nova(2), semCurva = nova(3, { guiada: true }), oculta = nova(4, { suprimida: true });
  const arvore: Feature[] = [ataque, fuga, guiada, comum, semCurva, oculta];
  const { asas, guiadas } = asasDaPeca(arvore, arvore);
  verdade("entram as três ativas; a suprimida fica fora", asas.map((a) => a.id).join() === [guiada.id, comum.id, semCurva.id].join());
  verdade("só a guiada com curvas ganha estações", Object.keys(guiadas).join() === guiada.id && guiadas[guiada.id].estacoes.length >= 8);
  verdade("guiada sem curva escolhida vale a tabela", asas[2].guiada === false && !asas[2].recusa);
  const est = guiadas[guiada.id].estacoes;
  perto("corda na raiz vem das curvas", est[0].corda, 200, 1e-6);
  perto("corda na ponta vem das curvas", est.at(-1)!.corda, 100, 1e-6);
  const conta = (a: (typeof asas)[number]) => rodar(entrada({ asas: [{ nome: "Asa", param: a, guiada: guiadas[a.id], recusa: a.recusa }] })).p;
  perto("área da conta = planta das curvas (dm²)", conta(asas[0]).area / 1e4, 15, 0.01);
  verdade("asa comum calcula", conta(asas[1]).CL > 0);
  const antes = asasDaPeca([guiada, ataque, fuga], arvore);
  verdade("esboço depois da asa não vale (como no kernel)", !antes.guiadas[guiada.id] && antes.asas[0].guiada === false);
  const fechada = { ...ataque, geos: [{ id: "c", tipo: "circulo" as const, c: ataque.pontos[0].id, r: 10 }] };
  const ruim = asasDaPeca([fechada, fuga, guiada], arvore);
  recusa("curva fechada recusada com o motivo", () => conta(ruim.asas[0]), "a curva é fechada");
  const v = (i: number, giro: number) => nova(i, { espelhar: false, inteira: false, pose: { x: 600, y: 40, z: 0, giro } });
  const lados = asasDaPeca([comum, v(5, 35), v(6, 145)], []).asas;
  recusa("os dois lados do V como partes separadas", () => rodar(entrada({ asas: lados.map((a) => ({ nome: a.nome, param: a })) })), "dois lados da mesma superfície");
}

console.log("\n# Gráficos");
{
  const { p, curva } = rodar(entrada({ alfa: 3 }));
  const g = graficosDaCurva(curva, p);
  verdade("três curvas, com o ponto pedido na linha e marcado", g.length === 3 && g[0].series[0].pontos.length === ANGULOS_CURVA.length + 1 && g[0].series[0].destaque![0] === 3);
  const e = eliptica(p), ult = e.at(-1)!;
  // ∫ carga dz (meia envergadura) = CL·S / (2·c̄)
  const area = e.slice(1).reduce((s, q, i) => s + ((q[1] + e[i][1]) / 2) * (q[0] - e[i][0]), 0);
  perto("elíptica: mesma sustentação da asa", area / ((p.CL * p.area) / (2 * p.corda)), 1, 0.003);
  verdade("elíptica vai da raiz à ponta e zera", e[0][0] === 0 && Math.abs(ult[0] - p.envergadura / 2) < 1e-9 && ult[1] < 1e-6);
  const env = graficosDaEnvergadura(p);
  verdade("carga e cl na envergadura, com a elíptica só na carga", env[0].series.length === 2 && env[1].series.length === 1);
  verdade("todos os domínios cobrem os pontos", [...g, ...env].every((x) => {
    const d = dominioDe(x)!;
    return x.series.every((s) => s.pontos.every(([a, b]) => a >= d.x[0] - 1e-9 && a <= d.x[1] + 1e-9 && b >= d.y[0] - 1e-9 && b <= d.y[1] + 1e-9));
  }));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
