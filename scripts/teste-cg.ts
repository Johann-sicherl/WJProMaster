// CG da aeronave (CG1): lista de massas, soma e conta inversa. Em Node, sem kernel. Aeronave e fichas inventadas; os
// valores esperados são contas à mão, escritas ao lado.
// Rodar: pnpm exec tsx scripts/teste-cg.ts
import { calcularCg, lastroParaCg, moverParaCg } from "../src/aeronave/cg";
import { juntarMassas, massaImpressa, massasDaEstrutura, massasDasCascas, massasDigitadas, massasDosComponentes, massasDosTubos } from "../src/aeronave/massas";
import servos from "../src/componentes/dados/servo.json";
import { componenteNeutro } from "../src/componentes/recurso";
import { receitaDa } from "../src/componentes/geradores/registro";
import { ehReceita } from "../src/componentes/receita";
import type { V3 } from "../src/componentes/tipos";
import type { ParteDaEstrutura, PecaDaEstrutura, ResultadoEstrutura } from "../src/kernel/estrutura";
import { documentoVazio, type Documento, type Feature, type FeatureComponente, type Ficha } from "../src/model";

let falhas = 0;
function ok(nome: string, cond: boolean, det: unknown = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${!cond ? ` (${JSON.stringify(det)})` : ""}`);
}
const perto = (a: number | null | undefined, b: number, t = 1e-9) => typeof a === "number" && Math.abs(a - b) <= t;
const iguais = (a: readonly number[] | null, b: readonly number[], t = 1e-9) => !!a && a.length === b.length && a.every((v, i) => perto(v, b[i], t));
const massa = (id: string, m: number | null, centro: V3 | null, espelhar = false) => ({ id, nome: id, massa: m, centro, espelhar });
const digitadas = (...l: ReturnType<typeof massa>[]) => massasDigitadas("digitada", l);

console.log("--- soma");
// 300 g em (100, 0, 0) e 100 g em (−100, 40, 20): x = (30.000 − 10.000) ÷ 400 = 50; y = 4.000 ÷ 400 = 10; z = 2.000 ÷ 400 = 5
const BASE = digitadas(massa("bateria", 300, [100, 0, 0]), massa("motor", 100, [-100, 40, 20]));
{
  const r = calcularCg(BASE);
  ok("massa e CG em X, Y e Z", r.massa === 400 && iguais(r.centro, [50, 10, 5]) && r.completo && !r.aviso && !r.aprox, r);
  // par espelhado de 50 g em z = ±200: x = (20.000 + 100 · 30) ÷ 500 = 46; y = 4.000 ÷ 500 = 8; z = 2.000 ÷ 500 = 4
  const e = calcularCg([...BASE, ...digitadas(massa("ponta", 50, [30, 0, 200], true))]);
  ok("espelhado conta dos dois lados", e.massa === 500 && iguais(e.centro, [46, 8, 4]), e);
  const v = calcularCg([]);
  ok("lista vazia: null, nunca zero", v.massa === null && v.centro === null && !v.completo && !!v.aviso, v);
}

console.log("--- faltantes");
for (const [nome, m, c] of [["sem massa", null, [9999, 0, 0]], ["zero", 0, [9999, 0, 0]], ["negativa", -5, [9999, 0, 0]], ["NaN", NaN, [9999, 0, 0]], ["sem ponto", 80, null], ["ponto torto", 80, [NaN, 0, 0]]] as [string, number | null, V3 | null][]) {
  const r = calcularCg([...BASE, ...digitadas(massa("x", m, c))]);
  ok(`${nome}: fora da conta, com motivo e incompleto`, r.massa === 400 && iguais(r.centro, [50, 10, 5]) && !r.completo && r.faltantes.length === 1 && !!r.faltantes[0].motivo && r.aviso!.startsWith("Incompleto: 1 item"), r);
}

console.log("--- impressos");
// 100 cm³ × 1,2 = 120 g; parede de 1 mm em 20.000 mm² = 20 cm³; miolo de 80 cm³ a 25 % = 20 cm³; 40 cm³ × 1,2 = 48 g
ok("maciço", massaImpressa(100_000, undefined, { densidade: 1.2 }) === 120);
ok("com enchimento", perto(massaImpressa(100_000, 20_000, { densidade: 1.2, enchimento: 0.25, parede: 1 }) as number, 48));
ok("parede maior que o corpo = maciço", perto(massaImpressa(100_000, 20_000, { densidade: 1.2, enchimento: 0, parede: 50 }) as number, 120));
ok("sem material, sem parede e enchimento fora da faixa: texto", [undefined, { densidade: 0 }, { densidade: 1.2, enchimento: 0.2 }, { densidade: 1.2, enchimento: 1.5 }].every((m) => typeof massaImpressa(100_000, 20_000, m) === "string"));
{
  const [semMaterial] = massasDasCascas([{ parte: "asa", nome: "Asa", volume: 1000, centro: [0, 0, 0] }]);
  ok("casca sem material é falta", semMaterial.massa === null && semMaterial.motivo!.includes("material"), semMaterial);
}
const peca = (numero: number, m: number, centro: V3, o: Partial<PecaDaEstrutura> = {}): PecaDaEstrutura =>
  ({ numero, copia: numero, volume: m * 1000, massa: m, centro, tamanho: [1, 1, 1], impressao: { altura: 1, mesa: [1, 1], giro: 0 }, ...o });
const parte = (id: string, estado: ParteDaEstrutura["estado"], pecas: PecaDaEstrutura[] = []): ParteDaEstrutura =>
  ({ parte: id, nome: id, estado, oferecerCasca: false, avisos: [], pecas, amparos: [] });
const estrutura = (partes: ParteDaEstrutura[]): ResultadoEstrutura => ({ estado: "pronta", partes, avisos: [], amparosSemParte: [], massa: 0 });
{
  const r = estrutura([
    parte("asa", "pronta", [peca(1, 40, [100, 0, 150], { lado: "esquerda" }), peca(1, 40, [100, 0, -150], { lado: "direita" }), peca(2, 0, [0, 0, 0], { lado: "direita", copia: undefined, erro: "Malha aberta." })]),
    parte("fus", "desatualizada"), parte("cauda", "naoGerada"), parte("deriva", "falhou"),
  ]);
  const itens = massasDaEstrutura(r), cg = calcularCg(itens);
  ok("peças prontas somam; erro, desatualizada, não gerada e falha faltam", cg.massa === 80 && iguais(cg.centro, [100, 0, 0]) && cg.faltantes.length === 4 && cg.faltantes.every((f) => !!f.motivo) && cg.aprox, cg);
  ok("cada peça com a própria chave", new Set(itens.map((i) => i.chave)).size === itens.length);
  ok("outra densidade refaz pelo volume", calcularCg(massasDaEstrutura(r, 1.5)).massa === 120);
  const cascas = ["asa", "fus", "carenagem"].map((p) => ({ parte: p, nome: p, volume: 10_000, centro: [0, 0, 0] as V3, material: { densidade: 1 } }));
  ok("a casca da parte com Estrutura não soma de novo", juntarMassas({ estrutura: itens, cascas }).filter((i) => i.origem === "casca").map((i) => i.chave).join() === "casca:carenagem");
  const total = calcularCg(juntarMassas({ estrutura: itens, cascas, lastros: [massa("l", 20, [-50, 0, 0])] }));
  ok("massa por origem", JSON.stringify(total.porOrigem.map((o) => [o.origem, o.massa])) === '[["estrutura",80],["casca",10],["lastro",20]]', total.porOrigem);
}

console.log("--- tubos");
{
  const de: V3 = [50, 0, 0], ate: V3 = [50, 30, 400];  // comprimento √(900 + 160.000)
  const c = Math.sqrt(160_900), t = (o: object) => massasDosTubos([{ id: "t", nome: "Tubo", de, ate, externo: 8, ...o }]);
  ok("gramas por metro e centro no meio", perto(t({ massaPorMetro: 30 })[0].massa, 0.03 * c) && iguais(t({ massaPorMetro: 30 })[0].centro, [50, 15, 200]) && !t({ massaPorMetro: 30 })[0].aprox);
  // 1,5 g/cm³ × π(8² − 6²) ÷ 4 mm² = 32,99 g/m
  ok("pela densidade", perto(t({ densidade: 1.5, interno: 6 })[0].massa, (1.5 * Math.PI * 7 * c) / 1000) && t({ densidade: 1.5, interno: 6 })[0].aprox);
  ok("sem diâmetro interno, falta", t({ densidade: 1.5 })[0].massa === null && t({ densidade: 1.5, interno: 9 })[0].massa === null);
  ok("sem comprimento, falta", massasDosTubos([{ id: "t", nome: "Tubo", de, ate: de, externo: 8, massaPorMetro: 30 }])[0].motivo === "O tubo não tem comprimento.");
  ok("dois lados", iguais(calcularCg(t({ massaPorMetro: 30, espelhar: true })).centro, [50, 15, 0]));
}

console.log("--- componentes do documento");
{
  const copiar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
  const ficha = (servos as unknown as { registros: Ficha[] }).registros.map((x) => ({ ...copiar(x), origem: "base" }) as Ficha).find((x) => ehReceita(receitaDa(x)))!;
  const receita = receitaDa(ficha), cm = ehReceita(receita) ? receita.centroDeMassa : ([NaN, NaN, NaN] as V3);
  const semMassa = { ...copiar(ficha), id: "servo:x:sem-massa:1" };
  delete semMassa.p.massa;
  const comp = (id: string, o: Partial<FeatureComponente> = {}): Feature => ({ id, nome: id, suprimida: false, tipo: "componente", ...componenteNeutro(), aeronave: "g", ficha: ficha.id, massa: 10, ...o });
  const em = (x: number, z: number) => ({ x, y: 0, z, rx: 0, ry: 0, rz: 0 });
  const grupo = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
  const doc: Documento = { ...documentoVazio(), fichas: [ficha, semMassa], features: [grupo,
    comp("par", { pose: em(200, 300), espelhar: true }), comp("faltando", { ficha: semMassa.id, massa: undefined }), comp("solto", { em: "naoExiste" }),
    comp("semFicha", { ficha: "nada" }), comp("suprimido", { suprimida: true }), comp("outra", { aeronave: "h" })] };
  const itens = massasDosComponentes(doc, "g"), r = calcularCg(itens);
  ok("par espelhado: 20 g, CG em Z = 0, com o centro do gerador", r.massa === 20 && iguais(r.centro, [200 + cm[0], cm[1], 0]), r);
  ok("sem massa, solto e sem ficha faltam; suprimido e de outra aeronave não aparecem", r.faltantes.map((f) => f.nome).sort().join() === "faltando,semFicha,solto" && r.faltantes.every((f) => !!f.motivo), r.faltantes);
  ok("barra de retrocesso", massasDosComponentes(doc, "g", doc.features.slice(0, 2)).length === 2);
}

console.log("--- inverso: mover");
{
  // 400 g de 50 para 35: 400 · (−15) ÷ 300 = −20 mm
  const r = moverParaCg(BASE, "digitada:bateria", 35);
  ok("bateria 20 mm para a frente", r.ok && perto(r.deslocamento, -20) && r.massa === 300 && iguais(r.cg.centro, [35, 10, 5]), r);
  const junto = moverParaCg(BASE, ["digitada:bateria", "digitada:motor"], 35);
  ok("tudo junto anda o mesmo que o CG", junto.ok && perto(junto.deslocamento, -15), junto);
  const par = [...BASE, ...digitadas(massa("ponta", 50, [30, 0, 200], true))], p = moverParaCg(par, "digitada:ponta", 47); // 500 · 1 ÷ 100 = 5
  ok("os dois lados do par andam juntos", p.ok && perto(p.deslocamento, 5) && p.massa === 100 && iguais(p.cg.centro, [47, 8, 4]), p);
  const curto = moverParaCg(BASE, "digitada:bateria", 35, { min: -12, max: 40 }); // chega a 50 − 12 · 300 ÷ 400 = 41
  ok("fora do espaço: recusa e diz até onde vai", !curto.ok && curto.motivo.includes("20 mm") && curto.motivo.includes("x = 41 mm"), curto);
  ok("no limite exato, aceita", moverParaCg(BASE, "digitada:bateria", 35, { min: -20, max: 0 }).ok);
  const parado = moverParaCg(BASE, "digitada:bateria", 50);
  ok("já no lugar: 0", parado.ok && parado.deslocamento === 0);
  const comFalta = [...BASE, ...digitadas(massa("esc", null, [0, 0, 0]))], f = moverParaCg(comFalta, "digitada:bateria", 35);
  ok("lista incompleta: responde e continua dizendo que falta", f.ok && !f.cg.completo && f.cg.faltantes.length === 1);
  const nao = [moverParaCg(comFalta, "digitada:esc", 35), moverParaCg(BASE, "digitada:nada", 35), moverParaCg(BASE, [], 35), moverParaCg([], "a", 35), moverParaCg(BASE, "digitada:bateria", NaN), moverParaCg(BASE, "digitada:bateria", 35, { min: 5 })];
  ok("item sem massa, fora da lista, lista vazia, CG torto e limite torto: recusa com motivo", nao.every((x) => !x.ok && x.motivo.length > 10), nao);
}

console.log("--- inverso: lastro");
{
  // 400 · (35 − 50) ÷ (−165 − 35) = 30 g; y = 4.000 ÷ 430; z = (2.000 + 30 · 86) ÷ 430
  const r = lastroParaCg(BASE, [-165, 0, 86], 35);
  ok("30 g no nariz, e o CG novo em X, Y e Z", r.ok && perto(r.massa, 30) && perto(r.cg.massa, 430) && iguais(r.cg.centro, [35, 4000 / 430, 4580 / 430]), r);
  // 400 · 10 ÷ (260 − 60) = 20 g
  const tras = lastroParaCg(BASE, [260, 0, 0], 60);
  ok("20 g na cauda para trazer o CG para trás", tras.ok && perto(tras.massa, 20), tras);
  ok("já no lugar: 0 g", (() => { const x = lastroParaCg(BASE, [0, 0, 0], 50); return x.ok && x.massa === 0 && x.cg.massa === 400; })());
  const errado = lastroParaCg(BASE, [200, 0, 0], 35), entre = lastroParaCg(BASE, [40, 0, 0], 35), em = lastroParaCg(BASE, [35, 0, 0], 35);
  ok("do lado errado, entre os dois CGs e no próprio ponto: recusa", [errado, entre, em].every((x) => !x.ok && x.motivo.includes("à frente")), [errado, entre, em]);
  const cheio = lastroParaCg(BASE, [-200, 0, 0], 35, 10); // (20.000 − 2.000) ÷ 410 = 43,9
  ok("acima do que cabe: recusa e diz até onde vai", !cheio.ok && cheio.motivo.includes("43,9"), cheio);
  ok("ponto torto e lista vazia: recusa", !lastroParaCg(BASE, [NaN, 0, 0], 35).ok && !lastroParaCg([], [0, 0, 0], 35).ok);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
