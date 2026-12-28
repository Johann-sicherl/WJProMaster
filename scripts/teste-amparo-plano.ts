// Componentes B9: plano do amparo (src/aeronave/estrutura/amparo). Em Node, sem malha nem kernel. A fuselagem do teste é um
// cilindro de Ø100 com parede de 0,9: o miolo é um círculo de raio 49,1, e toda distância sai de Pitágoras, escrita ao lado.
// As fichas são FICTÍCIAS; no fim, as reais passam só para ver que nenhuma quebra a conta.
import { readFileSync } from "node:fs";
import { LONGE_DO_AMPARO, REGRAS_AMPARO } from "../src/aeronave/estrutura/amparo/regras";
import { planejarAmparos, pontosDaFaixa } from "../src/aeronave/estrutura/amparo/plano";
import type { AjusteAmparo, ComponenteAmparado, PlanoDoAmparo, PlanoDosAmparos } from "../src/aeronave/estrutura/amparo/tipos";
import { cortar, cortarPeloCusto } from "../src/aeronave/estrutura/cortes";
import { formaDaAsa, formaDaFuselagem, secaoDaAsa, type Forma, type FormaAsa, type FormaFuselagem } from "../src/aeronave/estrutura/forma";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import { planejarParte, planoDaFuselagemComJunta, type GeralEstrutura } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, REGRAS, tuboPadrao } from "../src/aeronave/estrutura/regras";
import type { EstruturaDaParte, Marca, TipoEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { fazerId } from "../src/componentes/base";
import { gerarBateria } from "../src/componentes/geradores/bateria";
import { gerarEsc } from "../src/componentes/geradores/esc";
import { gerarMotorEletrico } from "../src/componentes/geradores/motorEletrico";
import { gerarReceptor } from "../src/componentes/geradores/receptor";
import { gerarServo } from "../src/componentes/geradores/servo";
import { compor, espelharLugar, girar, lugarDaPose, type Lugar, type M3, type PoseLivre } from "../src/componentes/lugar";
import { ehReceita, type Gerador } from "../src/componentes/receita";
import type { ArquivoDaBase, Categoria, Furo, Registro, V3 } from "../src/componentes/tipos";
import type { ParamAsa } from "../src/model";

let falhas = 0;
function ok(nome: string, cond: boolean, det: unknown = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det !== "" && !cond ? ` (${JSON.stringify(det)})` : ""}`);
}
const perto = (a: number, b: number, t = 0.02) => Math.abs(a - b) <= t;
const iguais = (a: readonly number[], b: readonly number[], t = 0.02) => a.length === b.length && a.every((v, i) => perto(v, b[i], t));

// ------------------------------------------------ fichas e partes
const GERADOR: Partial<Record<Categoria, Gerador>> = { servo: gerarServo, motorEletrico: gerarMotorEletrico, esc: gerarEsc, bateria: gerarBateria, receptor: gerarReceptor };
type Medidas = Record<string, number | string>;
const ficha = (categoria: Categoria, forma: string, medidas: Medidas, furos?: Furo[]): Registro => ({
  id: fazerId(categoria, "Fábrica de Teste", "FICTICIO"), categoria, forma, fabricante: "Fábrica de Teste", modelo: "FICTICIO", estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO: ficha inventada para o teste", data: "2026-12-28", oficial: false }],
  p: Object.fromEntries(Object.entries(medidas).map(([k, v]) => [k, { v, f: 1, t: "medido" }])) as Registro["p"],
  ...(furos ? { furos: { v: furos, f: 1, t: "medido" as const } } : {}),
});
const com = (r: Registro, m: Medidas, forma = r.forma): Registro => ({ ...r, forma, p: { ...r.p, ...ficha(r.categoria, forma, m).p } });
const sem = (r: Registro, ...k: string[]): Registro => ({ ...r, p: Object.fromEntries(Object.entries(r.p).filter(([c]) => !k.includes(c))) });
const SERVO = ficha("servo", "padrao", { comprimento: 40, largura: 20, altura: 38, comprimentoComAbas: 54, abaEspessura: 2.5, abaAltura: 27, furosEntreX: 49, furosEntreZ: 10, furoDiametro: 4, eixoBorda: 10, alturaComEixo: 43, estriasDiametro: 6 });
const MICRO = ficha("servo", "asa", { comprimento: 23, largura: 12, altura: 22, comprimentoComAbas: 32, abaEspessura: 2, abaAltura: 16, furosEntreX: 28, furosEntreZ: 0, furoDiametro: 2, eixoBorda: 6, alturaComEixo: 26, estriasDiametro: 4 });
const MOTOR = ficha("motorEletrico", "outrunner", { diametro: 35, comprimento: 50, comprimentoCarcaca: 36, eixoDiametro: 5, furosPcd: 25, furosQuantidade: 4, rosca: "M3", livreAtras: 8 });
const BATERIA = ficha("bateria", "caixa", { comprimento: 100, largura: 34, altura: 25, massa: 180, celulas: 3 });
const ESC = ficha("esc", "caixa", { comprimento: 50, largura: 25, altura: 10 });
const RECEPTOR = ficha("receptor", "caixa", { comprimento: 40, largura: 25, altura: 12, ladoConectores: "ponta" });

const pose = (p: Partial<PoseLivre>): Lugar => lugarDaPose({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...p });
function comp(componente: string, r: Registro, lugar: Lugar, lado: "original" | "espelho" = "original"): ComponenteAmparado {
  const x = GERADOR[r.categoria]!(r);
  if (!ehReceita(x)) throw new Error(`falta ${x.falta.join()}`);
  return { componente, lado, nome: componente, ficha: r, apoio: x.apoio, lugar };
}
const cilindro = (comprimento: number, d0 = 100, d1 = d0): Forma => {
  const s = (id: number, x: number, d: number): SecaoFuselagem => ({ id, x, altura: d, largura: d, centroY: 0, canto: 0 });
  return formaDaFuselagem({ id: "f", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes", secoes: [s(1, 0, d0), s(2, comprimento, d1)] } as unknown as FeatureFuselagem);
};
const G: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 2, folga: 0.2 };
interface Opcoes { tipo?: TipoEstrutura; parte?: Partial<EstruturaDaParte>; ajustes?: AjusteAmparo[] }
function planejar(f: Forma, l: ComponenteAmparado[], o: Opcoes = {}): PlanoDosAmparos {
  const g = { ...G, tipoEstrutura: o.tipo ?? "casca" }, p = { ...estruturaDaPartePadrao("f"), ...o.parte };
  return planejarAmparos(g, p, planejarParte(g, p, f), l, o.ajustes);
}
function um(nome: string, r: PlanoDosAmparos): PlanoDoAmparo {
  if (r.amparos.length !== 1) { ok(`${nome}: planejado`, false, r.falhas.map((f) => f.motivo)); process.exit(1); }
  return r.amparos[0];
}
function recusa(nome: string, r: PlanoDosAmparos, trecho: RegExp) {
  ok(`recusa: ${nome}`, r.amparos.length === 0 && r.falhas.length === 1 && trecho.test(r.falhas[0].motivo), r.falhas.map((f) => f.motivo));
}
const R = 49.1, TUBO = cilindro(600), marca = (valor: number): Marca => ({ id: 1, modo: "mm", valor });
const longeDosCortes = (r: PlanoDosAmparos) => r.amparos.every((a) => r.cortes.every((c) => c <= a.faixa[0] - LONGE_DO_AMPARO + 1e-6 || c >= a.faixa[1] + LONGE_DO_AMPARO - 1e-6));

console.log("--- servo na fuselagem: candidatos");
{
  const s = comp("servo", SERVO, pose({ x: 100 })), a = um("casca", planejar(TUBO, [s]));
  // aba a 27 do fundo; berço de 6 → y 21 a 27. Abas ±27 e largura ±10, com 0,3 de folga e 0,9 de parede
  ok("assento em y = 27, normal para cima", iguais(a.assento.ponto, [100, 27, 0]) && iguais(a.assento.normal, [0, 1, 0]));
  ok("berço de 21 a 27, ±28,2 × ±11,2", iguais(a.base.centro, [100, 24, 0]) && iguais(a.base.meia, [3, 28.2, 11.2]), a.base);
  // para o lado, em y = 24: √(49,1² − 24²) − 11,2 = 42,834 − 11,2; para baixo: 49,1 + 21 = 70,1
  ok("casca: os dois lados a 31,63 mm", a.ligacoes.length === 2 && a.ligacoes.every((c) => c.ligar === "casca" && perto(c.distancia, 31.634)), a.ligacoes);
  ok("casca: para baixo também é candidato, a 70,1 mm", a.candidatos.some((c) => perto(c.distancia, 70.1)) && a.candidatos.length === 3);
  ok("casca: linha contínua no comprimento todo do berço", a.ligacoes.every((c) => perto(c.linha![0].de[0], 71.8) && perto(c.linha!.at(-1)!.de[0], 128.2) && c.linha!.every((l) => perto(Math.hypot(l.ate[1], l.ate[2]), R))));
  ok("faixa sem corte = o berço, 71,8 a 128,2", iguais(a.faixa, [71.8, 128.2]), a.faixa);
  // aba de Ø4 sem rosca: passante de 4; centro a 24,5, vão até 20,3 → 24,5 − 20,3 − 2 = 2,2 de parede
  ok("4 furos de Ø4 para baixo, sem aviso de parede fina", a.furos.length === 4 && a.furos.every((f) => f.diametro === 4 && iguais(f.direcao, [0, -1, 0]) && perto(f.ponto[1], 27)) && !a.avisos.some((x) => /Em volta/.test(x)), a.avisos);
  ok("avisa que o furo é passante; com o furo guia digitado, não", a.avisos.some((x) => /furo guia/.test(x)) && !um("guia", planejar(TUBO, [s], { ajustes: [{ componente: "servo", furo: 2.2 }] })).avisos.some((x) => /furo guia/.test(x)));
  // sobe 27 para sair: a ponta do eixo vai a 43 + 27 = 70, fora. Com o servo 25 abaixo vai a 45, com 9 de meia largura: raio 45,9
  ok("saída atravessa a pele: pede tampa; 25 mm mais baixo, não", a.tampa && !um("baixo", planejar(TUBO, [comp("servo", SERVO, pose({ x: 100, y: -25 }))])).tampa);

  // semimonocoque: cavernas a cada 75 (600 ÷ 8). Anel de 5 mm: miolo livre de raio 44,1. O canto do berço mais perto dele
  // está em (y 27; z 11,2), raio 29,231 → 14,869. A de x = 75 atravessa o berço; a de 150 começa em 149,1: √(20,9² + 14,869²)
  const c = um("cavernas", planejar(TUBO, [s], { tipo: "semimonocoque" }));
  ok("cavernas 1 e 2, uma de cada lado, a 14,87 e 25,65 mm", iguais(c.ligacoes.map((x) => x.distancia), [14.869, 25.649]) && c.ligacoes.map((x) => x.id).join() === "caverna:1,caverna:2" && c.ligacoes.map((x) => x.sentido).join() === "-1,1", c.ligacoes);
  ok("a faixa vai até a caverna 2: 71,8 a 149,1", iguais(c.faixa, [71.8, 149.1]), c.faixa);
  const k = um("à mão", planejar(TUBO, [s], { tipo: "semimonocoque", ajustes: [{ componente: "servo", ligar: "casca" }] }));
  ok("ligar à casca à mão vence a caverna", k.ligacoes.every((x) => x.ligar === "casca"));
}

console.log("--- a normal manda, não o eixo");
{
  // de cabeça para baixo (rx = 180): o assento vai para y = −27 e o berço, de −27 a −21
  const a = um("rx 180", planejar(TUBO, [comp("servo", SERVO, pose({ x: 100, rx: 180 }))]));
  ok("servo de cabeça para baixo: berço acima do assento", iguais(a.assento.normal, [0, -1, 0]) && iguais(a.base.centro, [100, -24, 0]) && a.furos.every((f) => iguais(f.direcao, [0, 1, 0])));
  // outrunner no nariz: ry = 180 leva +X para −X. Placa de 3,6 atrás do assento; batente de 2 na frente e saia de 8 atrás
  const o = um("outrunner", planejar(TUBO, [comp("motor", MOTOR, pose({ x: 30, ry: 180 }))]));
  ok("outrunner: corpo para o nariz, placa de 30 a 33,6", iguais(o.assento.normal, [-1, 0, 0]) && iguais([o.base.centro[0], o.base.meia[0]], [31.8, 1.8]) && iguais(o.base.meia, [1.8, 50, 50]), o.base);
  ok("outrunner: faixa da ponta do eixo (cortada no nariz) à saia: 0 a 41,6", iguais(o.faixa, [0, 41.6]), o.faixa);
  ok("outrunner: M3 vira Ø3,3 para dentro da placa, e o centro livre Ø8,6", o.furos.filter((f) => f.uso === "fixacao").length === 4 && o.furos.every((f) => iguais(f.direcao, [1, 0, 0]) && perto(f.diametro, f.uso === "eixo" ? 8.6 : 3.3)), o.furos);
  // inrunner na MESMA pose: a ponta do eixo aponta para o nariz, mas o corpo fica para a cauda e a placa, na frente do assento
  const i = um("inrunner", planejar(TUBO, [comp("motor", com(MOTOR, {}, "inrunner"), pose({ x: 30, ry: 180 }))]));
  ok("inrunner: normal para a cauda, placa de 26,4 a 30", iguais(i.assento.normal, [1, 0, 0]) && iguais([i.base.centro[0], i.base.meia[0]], [28.2, 1.8]), i.base);
  ok("inrunner: os furos entram para o nariz", i.furos.every((f) => iguais(f.direcao, [-1, 0, 0])));
  // eixo de 14 à frente do assento: 30 − 14 = 16; corpo de 36 atrás: 66
  ok("inrunner: faixa de 16 a 66", iguais(i.faixa, [16, 66]), i.faixa);
  ok("puxando ou empurrando, o batente fica do lado do nariz", [o, i, um("pusher", planejar(TUBO, [comp("motor", MOTOR, pose({ x: 560 }))]))].every((a) => iguais(a.batente!.direcao, [-1, 0, 0])));
  ok("parede de fogo presa em toda a volta", o.ligacoes.length === 1 && o.ligacoes[0].linha!.length === 96 && o.ligacoes[0].linha!.every((l) => perto(Math.hypot(l.ate[1], l.ate[2]), R)));
  // 90 de diâmetro: 49,1 − 45,3 = 3,8 (cabe); 95: 49,1 − 47,8 = 1,3 < 2. O inrunner fica do outro lado do batente
  const largo = com(MOTOR, { diametro: 95 });
  ok("motor de Ø90 deixa lugar para o batente", planejar(TUBO, [comp("motor", com(MOTOR, { diametro: 90 }), pose({ x: 60, ry: 180 }))]).amparos.length === 1);
  recusa("outrunner de Ø95: 1,3 mm para o batente", planejar(TUBO, [comp("motor", largo, pose({ x: 60, ry: 180 }))]), /sobram 1,3 mm.*pede 2 mm/);
  // corpo atrás da placa, dentro da saia: 49,1 − raio − 0,3 ≥ 0,3 + 1,1 + 1,8 = 3,2. Ø90 sobra 3,8; Ø92, 2,8; Ø95, 1,3
  const dentro = (diametro: number) => planejar(TUBO, [comp("motor", com(MOTOR, { diametro }, "inrunner"), pose({ x: 60, ry: 180 }))]);
  ok("inrunner de Ø90: o corpo cabe dentro da saia", dentro(90).amparos.length === 1);
  recusa("inrunner de Ø92: a placa menor não deixa a saia", dentro(92), /sobram 2,8 mm.*saia.*pede 3,2 mm.*luva/);
  recusa("inrunner de Ø95: o corpo come a saia", dentro(95), /sobram 1,3 mm.*saia/);

  // luva por fora: 50 − 0,9 − 0,2 − 0,9 = 48; placa: 50 − 0,9 − 0,3 = 48,8. Faltam 0,8; com 0,3 de folga, 1,1 e batente de 3,1
  ok("tubo com emenda atrás: placa 1,1 menor e batente de 3,1", perto(o.recuo, 1.1, 0.01) && perto(o.batente!.altura, 3.1, 0.01) && o.avisos.some((x) => /1,1 mm menor.*luva.*3,1 mm.*Centre/.test(x)), [o.recuo, o.batente, o.avisos]);
  const u = um("última parte", planejar(TUBO, [comp("motor", MOTOR, pose({ x: 560 }))]));
  ok("última parte, sem corte atrás: placa e batente de sempre", u.recuo === 0 && u.batente!.altura === 2, [u.recuo, u.batente]);
  recusa("motor de Ø93: cabe no batente de 2, não no de 3,1", planejar(TUBO, [comp("motor", com(MOTOR, { diametro: 93 }), pose({ x: 60, ry: 180 }))]), /sobram 2,3 mm.*pede 3,1 mm.*luva/);
  // cone que engorda 1 mm de raio a cada 10: no corte a luva já é mais larga que a placa
  const g = um("engorda", planejar(cilindro(400, 80, 160), [comp("motor", MOTOR, pose({ x: 60, ry: 180 }))]));
  ok("fuselagem que engorda atrás: sem recuo", g.recuo === 0 && g.batente!.altura === 2, g.avisos);

  // cone de Ø100 a Ø60 em 600: o raio perde 1/30 de mm por mm. A placa começa em 296,4 e a luva acaba 12 mm depois do
  // corte: recuo = (corte + 12 − 296,4) ÷ 30 + 0,8 + 0,3
  const BICO = cilindro(600, 100, 60), noBico = (cortes: number[], rz = 0, f = BICO) => planejar(f, [comp("motor", com(MOTOR, {}, "inrunner"), pose({ x: 300, ry: 180, rz }))], { parte: { cortes: cortes.map((v, k) => ({ ...marca(v), id: k + 1 })) } });
  const rb = noBico([]), b = { ...um("bico", rb), cortes: rb.cortes }, ponta = 300 - 3.6 - 2 - 1.4 * b.batente!.altura, antes = Math.max(0, ...b.cortes.filter((c) => c < 300)), depois = Math.min(...b.cortes.filter((c) => c > 300)), raioEm = (x: number) => 50 - x / 30;
  ok("bico: a placa passa no fim da luva com 0,3 de folga", raioEm(296.4) - 0.9 - 0.3 - b.recuo <= raioEm(depois + 12) - 0.9 - 0.2 - 0.9 - 0.3 + 0.05 && perto(b.recuo, (depois + 12 - 296.4) / 30 + 1.1, 0.01), [b.recuo, b.cortes]);
  ok("bico: a rampa fica a 12,2 mm ou mais do corte da frente", ponta - antes >= 12.2 - 1e-6 && longeDosCortes(rb), [ponta, antes, b.faixa]);
  // teto de 5 mm: a conta dá 4,987 com o corte em 401 e 5,02 em 402
  const quase = um("logo abaixo do teto", noBico([200, 401]));
  ok("logo abaixo do teto de 5 mm: recuo de 4,99 e batente de 6,99", perto(quase.recuo, 4.987, 0.005) && perto(quase.batente!.altura, 6.987, 0.005), [quase.recuo, quase.batente]);
  recusa("logo acima do teto de 5 mm: diz o motivo e o que mudar", noBico([200, 402]), /mais de 5 mm de cada lado.*fuselagem afina.*espaço do motor.*Mude o corte de trás de lugar/);
  // a 15° a rampa do batente é mais comprida e passa do que a faixa já guardava. Sem corte atrás não há recuo: é a referência
  const semRecuo = um("bico a 15°, sem recuo", noBico([200], 15, cilindro(360, 100, 76))), torto = um("bico a 15°", noBico([130, 250, 385], 15));
  ok("bico a 15°: a faixa cresce para o nariz com a rampa", semRecuo.recuo === 0 && torto.recuo > 4 && torto.faixa[0] < semRecuo.faixa[0] - 5, [semRecuo.faixa, torto.faixa]);
  ok("bico a 15°: sem o recuo, o corte a 262 passaria", 262 <= semRecuo.faixa[0] - LONGE_DO_AMPARO && 262 > torto.faixa[0] - LONGE_DO_AMPARO);
  recusa("bico a 15°: corte à mão onde a rampa chega", noBico([130, 262, 385], 15), /corte feito à mão a 262/);
  ok("motor inclinado 3° passa", planejar(TUBO, [comp("motor", MOTOR, pose({ x: 60, ry: 180, rz: 3 }))]).amparos.length === 1);
  recusa("motor a 20° do eixo", planejar(TUBO, [comp("motor", MOTOR, pose({ x: 60, ry: 180, rz: 20 }))]), /20°.*até 15°/);
  recusa("motor de lado", planejar(TUBO, [comp("motor", MOTOR, pose({ x: 60, ry: 90 }))]), /90°/);
  // corte automático em partes iguais a 200: (212 − 60) ÷ 30 + 1,1 = 6,2, acima do teto. À mão a 120, 72 ÷ 30 + 1,1 = 3,5
  const cone = (cortes: number[]) => planejar(BICO, [comp("motor", MOTOR, pose({ x: 60, ry: 180 }))], { parte: { cortes: cortes.map((v, k) => ({ ...marca(v), id: k + 1 })) } });
  ok("cone que afina atrás da placa avisa", um("cone", cone([])).avisos.some((x) => /afina/.test(x)) && !o.avisos.some((x) => /afina/.test(x)));
  const perto120 = um("cone com o corte mais perto", cone([120, 300, 450]));
  ok("cone com o corte mais perto: 3,5 mm menor, e avisa que a fuselagem afina", perto(perto120.recuo, 3.5, 0.01) && perto120.avisos.some((x) => /afina/.test(x)) && !o.avisos.some((x) => /afina/.test(x)), [perto120.recuo, perto120.avisos]);
}

const cabem = (r: PlanoDosAmparos, h: number) => r.partes.length === r.cortes.length + 1 && r.partes.every((q, i) => q.de === (r.cortes[i - 1] ?? q.de) && q.ate - q.de >= 17 - 1e-9 && q.ate - q.de + (i < r.cortes.length ? 12 : 0) <= h + 1e-9 && q.mesa.every((v) => v <= 246));
console.log("--- o corte automático procura lugar para a placa");
{
  // Cone de Ø100 a Ø(100 − 1200 k) em 600 mm: o raio perde k por mm, e a placa que começa em x0 encolhe (corte + 12 − x0) k + 1,1.
  // Altura útil: P1S 250 − 10 = 240, Kobra 3 260 − 10 = 250; toda parte menos a última leva 12 de luva.
  const M = (x: number, id = "motor", r = MOTOR, ry = 180) => comp(id, r, pose({ x, ry })), DENTRO = com(MOTOR, {}, "inrunner");
  const altura = { "bbl-p1s": 240, "acu-k3": 250 } as const, conta = (corte: number, x0: number, k = 1 / 30) => (corte + 12 - x0) * k + 1.1;
  const planos = (f: Forma, l: ComponenteAmparado[], impressora: keyof typeof altura = "bbl-p1s", tipo: TipoEstrutura = "casca", aMao: number[] = []) => {
    const g = { ...G, impressora, tipoEstrutura: tipo }, p = { ...estruturaDaPartePadrao("f"), cortes: aMao.map((v, k) => ({ ...marca(v), id: k + 1 })) }, antes = planejarParte(g, p, f);
    return { antes, r: planejarAmparos(g, p, antes, l) };
  };
  const CONE = cilindro(600, 100, 60), AGUDO = cilindro(600, 100, 30);

  for (const [id, h] of Object.entries(altura) as [keyof typeof altura, number][]) {
    // com 3 partes, a 2ª e a 3ª cheias deixam o 1º corte em 600 − h − (h − 12): 132 na P1S, 112 na Kobra 3
    const { antes, r } = planos(CONE, [M(60)], id), a = um(`cone na ${id}`, r), limite = 600 - h - (h - 12);
    ok(`cone na ${id}: passa sozinho, com as mesmas 3 partes e sem aviso de parte a mais`, antes.cortes.join() === "200,400" && r.falhas.length === 0 && r.partes.length === 3 && !r.avisos.length, [r.cortes, r.falhas, r.avisos]);
    ok(`cone na ${id}: o corte de trás vai para perto de ${limite}, o menor encolhimento que cabe (até 0,1 mm)`, r.cortes[0] >= limite && r.cortes[0] <= limite + 3 && a.recuo <= conta(limite, 60) + 0.1 && perto(a.recuo, conta(r.cortes[0], 60), 0.01), [r.cortes, a.recuo]);
    ok(`cone na ${id}: as partes cabem e os cortes ficam longe do amparo`, cabem(r, h) && longeDosCortes(r), r.partes);
  }
  const { r } = planos(CONE, [M(60)]), de = (x: PlanoDosAmparos) => JSON.stringify([x.cortes, x.partes, x.amparos.map((a) => a.recuo)]);
  ok("o mesmo pedido dá sempre o mesmo corte", de(planos(CONE, [M(60)]).r) === de(r));

  // Ø100 a Ø30: 35 ÷ 600 por mm. Com 3 partes o melhor corte é 132: 84 × 0,0583 + 1,1 = 6,0, acima do teto
  const mais = planos(AGUDO, [M(60)]).r, am = um("mais uma parte", mais);
  ok("sem lugar com 3 partes, usa 4 e avisa", mais.partes.length === 4 && conta(132, 60, 35 / 600) > 5 && am.recuo < 5 && perto(am.recuo, conta(mais.cortes[0], 60, 35 / 600), 0.02) && mais.avisos.length === 1 && /4 partes, uma a mais/.test(mais.avisos[0]), [mais.cortes, am.recuo, mais.avisos]);
  ok("com 4 partes, o corte de trás encosta no lugar proibido", mais.cortes[0] >= am.faixa[1] + LONGE_DO_AMPARO - 1e-6 && mais.cortes[0] <= am.faixa[1] + LONGE_DO_AMPARO + 2.5 && cabem(mais, 240), [mais.cortes, am.faixa]);

  // motor a 300 com o corpo atrás: a faixa acaba em 336 e o corte mais perto é 353; (365 − 296,4) × 0,0583 + 1,1 = 5,10
  const nada = planos(AGUDO, [M(300, "motor", DENTRO)]);
  recusa("nenhum lugar serve: explica e diz o melhor", nada.r, /mais de 5 mm.*afina.*Leve o motor.*já procurou.*a 353 mm do começo.*encolheria 5,1 mm/);
  ok("recusado: não manda mudar um corte que ninguém fez, e os cortes voltam aos do plano", !/Mude o corte/.test(nada.r.falhas[0].motivo) && nada.r.cortes === nada.antes.cortes && !nada.r.avisos.length, nada.r);

  // o tubo encolhe 1,1 em qualquer lugar: não há o que ganhar
  const tubo = planos(TUBO, [M(60)]);
  ok("tubo: nenhum corte melhora, ficam os de antes", tubo.r.amparos[0].recuo > 1 && tubo.r.cortes.join() === tubo.antes.cortes.join() && JSON.stringify(tubo.r.partes) === JSON.stringify(tubo.antes.partes), tubo.r.cortes);
  // com a bateria os cortes do tubo saem desiguais; partes mais iguais encolheriam o mesmo 1,1, e isso não é motivo para mudar
  const comBateria = planos(TUBO, [M(60), comp("bateria", BATERIA, pose({ x: 420, y: -20 }))]).r, deSempre = cortar(TUBO, { mesa: [246, 246], altura: 240 }, comBateria.amparos.flatMap((a) => pontosDaFaixa(a.faixa)));
  ok("tubo com bateria: empate não muda os cortes", comBateria.amparos.length === 2 && perto(comBateria.amparos[0].recuo, 1.1, 0.01) && comBateria.cortes.join() === deSempre.cortes.join(), [comBateria.cortes, deSempre.cortes]);
  // Ø100 a Ø30 em 300: cortando antes do motor ele ficaria na última parte, sem recuo e sem por onde a placa entrar
  recusa("deixar o motor na última parte não é saída", planos(cilindro(300, 100, 30), [M(100, "motor", DENTRO)]).r, /já procurou/);

  // fuselagem curva: Ø90, engorda até Ø120 em 250 e afina até Ø60 em 560. Contra todos os cortes à mão, de 2 em 2 mm
  const q = (id: number, x: number, d: number): SecaoFuselagem => ({ id, x, altura: d, largura: d, centroY: 0, canto: 0 });
  const curva = formaDaFuselagem({ ...(partesDoModelo("convencional").find((x) => x.tipo === "fuselagem") as FeatureFuselagem), secoes: [q(1, 0, 90), q(2, 250, 120), q(3, 560, 60)] });
  const sozinho = planos(curva, [M(290)]).r, aMao = Array.from({ length: 70 }, (_, i) => 316 + 2 * i).flatMap((c) => { try { return planos(curva, [M(290)], "bbl-p1s", "casca", [c / 2, c]).r.amparos.map((a) => a.recuo); } catch { return []; } });
  ok("fuselagem curva: nenhum corte à mão com as mesmas partes encolhe menos (até 0,1 mm)", sozinho.partes.length === 3 && aMao.length > 5 && sozinho.amparos[0].recuo > 0.5 && sozinho.amparos[0].recuo <= Math.min(...aMao) + 0.1, [sozinho.cortes, sozinho.amparos.map((a) => a.recuo), aMao.length, Math.min(...aMao)]);

  for (const [nome, f, l] of [["sem motor", CONE, [comp("servo", SERVO, pose({ x: 100 }))]], ["fuselagem que engorda", cilindro(600, 80, 160), [M(60), M(300, "b", DENTRO)]], ["motor na última parte", CONE, [M(560)]]] as [string, Forma, ComponenteAmparado[]][]) {
    // a regra de sempre, chamada direto: partes iguais, longe das faixas
    const x = planos(f, l).r, sempre = cortar(f, { mesa: [246, 246], altura: 240 }, x.amparos.flatMap((a) => pontosDaFaixa(a.faixa)));
    ok(`${nome}: os cortes de sempre, sem busca`, x.amparos.length === l.length && x.amparos.every((a) => a.recuo === 0) && JSON.stringify([x.cortes, x.partes]) === JSON.stringify([sempre.cortes, sempre.partes]), [x.cortes, sempre.cortes, x.falhas]);
  }

  // dois motores: 2ª parte cheia até o fim põe o 2º corte em 360, no mínimo, e o 1º em 132
  const dois = planos(CONE, [M(60, "a"), M(280, "b", DENTRO)]).r;
  ok("dois motores: os dois passam, cada um com o menor encolhimento que cabe", dois.amparos.length === 2 && dois.partes.length === 3 && perto(dois.amparos[0].recuo, conta(dois.cortes[0], 60), 0.01) && perto(dois.amparos[1].recuo, conta(dois.cortes[1], 276.4), 0.01) && dois.amparos[0].recuo <= conta(132, 60) + 0.1 && dois.amparos[1].recuo <= conta(360, 276.4) + 0.1, [dois.cortes, dois.amparos.map((a) => a.recuo)]);
  ok("dois motores: a ordem deles não muda os cortes", planos(CONE, [M(280, "b", DENTRO), M(60, "a")]).r.cortes.join() === dois.cortes.join());
  const umSo = planos(AGUDO, [M(60, "a"), M(300, "b", DENTRO)]).r;
  ok("um que não tem lugar não atrapalha o outro", umSo.falhas.length === 1 && umSo.falhas[0].componente === "b" && umSo.amparos.length === 1 && umSo.cortes.join() === mais.cortes.join(), [umSo.cortes, umSo.falhas]);
  const junto = planos(CONE, [M(60), comp("bateria", BATERIA, pose({ x: 160, y: -20 }))]).r;
  ok("com a bateria logo atrás: o corte sai do amparo dela também", junto.amparos.length === 2 && longeDosCortes(junto) && cabem(junto, 240), [junto.cortes, junto.amparos.map((a) => a.faixa), junto.falhas]);

  const semi = planos(CONE, [M(60)], "bbl-p1s", "semimonocoque"), cavernas = semi.antes.itens.flatMap((x) => (x.tipo === "caverna" ? [x.em] : []));
  ok("semimonocoque: o corte achado fica a 17 mm ou mais das cavernas", semi.r.amparos.length === 1 && cavernas.length > 3 && semi.r.cortes.every((c) => cavernas.every((x) => Math.abs(x - c) >= 17 - 1e-6)), [semi.r.cortes, cavernas]);

  // a busca sozinha, com a mesa apertada: fuselagem de Ø120 que sobe 160 mm não cabe inteira na mesa de 246
  const s = (id: number, x: number, centroY: number): SecaoFuselagem => ({ id, x, altura: 120, largura: 120, centroY, canto: 0 }), torta = formaDaFuselagem({ ...(partesDoModelo("convencional").find((x) => x.tipo === "fuselagem") as FeatureFuselagem), secoes: [s(1, 0, 0), s(2, 400, 160)] });
  const espaco = { mesa: [200, 200] as [number, number], altura: 240 }, livre = cortarPeloCusto(torta, espaco, [], 3, () => 0), apertado = cortarPeloCusto(torta, espaco, [], 3, (a, b) => (a === 0 ? Math.round(b) : 0));
  ok("busca sem custo: partes iguais", !!livre && livre.cortes.every((c, k) => perto(c, (400 * (k + 1)) / 3, 1)), livre?.cortes);
  ok("busca com custo: o 1º corte no menor lugar em que as outras duas ainda cabem na mesa", !!apertado && apertado.cortes[0] < livre!.cortes[0] - 20 && apertado.partes.every((q) => Math.max(...q.mesa) <= 200) && cortarPeloCusto(torta, espaco, [], 3, (a, b) => (a === 0 && b >= apertado.cortes[0] - 1e-6 ? Infinity : 0)) === null, apertado?.cortes);

  // à mão: 2ª parte de até 228 com o corte seguinte em 372 → de 144; teto de 5 → (corte + 12 − 60) ÷ 30 + 1,1 ≤ 5 → até 165
  const naMao = planos(CONE, [M(60)], "bbl-p1s", "casca", [200, 372]);
  recusa("corte à mão longe da placa: diz de onde a onde serve", naMao.r, /Mude o corte de trás.*de 144 mm a 164 mm do começo, a placa passa/);
  ok("corte à mão nunca muda de lugar", naMao.r.cortes === naMao.antes.cortes && naMao.r.cortes.join() === "200,372" && planos(CONE, [M(60)], "bbl-p1s", "casca", [144, 372]).r.amparos.length === 1 && planos(CONE, [M(60)], "bbl-p1s", "casca", [164, 372]).r.amparos.length === 1 && planos(CONE, [M(60)], "bbl-p1s", "casca", [166, 372]).r.amparos.length === 0, naMao.r.cortes);
  recusa("corte à mão: serviria, mas falta mais um corte", planos(CONE, [M(60)], "bbl-p1s", "casca", [200, 400]).r, /de \d+ mm a 164 mm do começo a placa passa, mas aí é preciso mais um corte/);
  recusa("corte à mão: nenhum lugar resolve", planos(AGUDO, [M(300, "motor", DENTRO)], "bbl-p1s", "casca", [190, 400]).r, /Nenhum lugar para o corte de trás resolve/);

  // a mesma fuselagem com a junta da asa: os cortes também fogem dela
  const [asa, fus] = ["asa", "fuselagem"].map((q) => partesDoModelo("convencional").find((x) => x.tipo === q)!) as [ParamAsa & { pose: FeatureFuselagem["pose"] }, FeatureFuselagem];
  const afina = { ...fus, secoes: [[-200, 130], [636, 60]].map(([x, d], k) => ({ ...fus.secoes[0], id: k + 1, x, altura: d, largura: d, canto: 0 })) } as FeatureFuselagem;
  const ff = formaDaFuselagem(afina) as FormaFuselagem, fa = formaDaAsa(asa) as FormaAsa, linha = estruturaDaPartePadrao("f");
  const junta = (x: number) => juntaDaAsa({ forma: fa, pose: { ...asa.pose, x }, inteira: true }, { forma: ff, pose: afina.pose }, { tubo: { ...tuboPadrao(1, 8), ate: 60 }, filete: G.filete, folga: G.folga, paredeAsa: 0.9, paredeFuselagem: 0.9 });
  const comJ = planoDaFuselagemComJunta(G, linha, ff, junta(asa.pose.x), afina.pose), motor = M(-160), rj = planejarAmparos(G, linha, comJ, [motor]), sem = planejarAmparos(G, linha, { ...comJ, evitar: undefined }, [motor]);
  // o lugar proibido sai do tubo e do parafuso, sem a conta do plano: a luva da emenda tem de passar longe dos dois
  const eixos = [comJ.recebe!.tubo.eixo[0], comJ.recebe!.parafuso.eixo[0]], [ja, jb] = [Math.min(...eixos) - 4 - 17, Math.max(...eixos) + 4 + 17];
  ok("com a junta da asa: a placa passa e nenhum corte cai na junta", rj.amparos.length === 1 && rj.cortes.every((c) => c < ja || c > jb) && longeDosCortes(rj) && cabem(rj, 240), [rj.cortes, ja, jb, rj.falhas]);
  // asa 90 mm adiante: o corte de sempre cairia na junta, e quem refaz os cortes por causa de um servo não pode levá-lo de volta
  const adiante = planoDaFuselagemComJunta(G, linha, ff, junta(asa.pose.x - 90), afina.pose), rs = planejarAmparos(G, linha, adiante, [comp("servo", SERVO, pose({ x: 200 }))]), e2 = [adiante.recebe!.tubo.eixo[0], adiante.recebe!.parafuso.eixo[0]];
  const naJunta = (l: number[]) => l.some((c) => c > Math.min(...e2) - 21 && c < Math.max(...e2) + 21);
  ok("servo na fuselagem com a junta: os cortes refeitos continuam fora dela", rs.amparos.length === 1 && !naJunta(rs.cortes) && naJunta(planejarAmparos(G, linha, { ...adiante, evitar: undefined }, [comp("servo", SERVO, pose({ x: 200 }))]).cortes), [rs.cortes, e2]);
  ok("sem o aviso da junta, um corte cairia nela", sem.cortes.some((c) => c > ja && c < jb), sem.cortes);
}

console.log("--- o corte automático entre a placa e quem está atrás dela");
{
  // motor no nariz a 60: a placa ocupa até 60 + 3,6 + 8 = 71,6 e o corte vai de 88,6 para trás. Bateria de 100 a `x`: começa em x − 50, menos folga e batente
  const M = (x: number, id = "motor", ry = 180) => comp(id, MOTOR, pose({ x, ry })), B = (x: number, id = "bateria") => comp(id, BATERIA, pose({ x, y: -20 }));
  const planos = (f: Forma, l: ComponenteAmparado[], impressora: "bbl-p1s" | "acu-k3" = "bbl-p1s", o: { aMao?: number[]; evitar?: number[] } = {}) => {
    const g = { ...G, impressora }, p = { ...estruturaDaPartePadrao("f"), cortes: (o.aMao ?? []).map((v, k) => ({ ...marca(v), id: k + 1 })) }, antes = planejarParte(g, p, f);
    return { antes, r: planejarAmparos(g, p, { ...antes, evitar: o.evitar }, l) };
  };
  /** os cortes sem olhar o caminho da placa: a regra de sempre */
  const deSempre = (f: Forma, altura: number, r: PlanoDosAmparos) => cortar(f, { mesa: [246, 246], altura }, r.amparos.flatMap((a) => pontosDaFaixa(a.faixa))).cortes;
  const separa = (r: PlanoDosAmparos, a: string, b: string) => { const [p, q] = [a, b].map((id) => r.amparos.find((x) => x.componente === id)!); return !!p && !!q && r.cortes.some((c) => c >= p.faixa[1] + 17 - 1e-6 && c <= q.faixa[0] - 17 + 1e-6); };
  for (const [nome, f] of [["tubo", TUBO], ["cone", cilindro(600, 100, 60)]] as const) for (const [imp, altura] of [["bbl-p1s", 240], ["acu-k3", 250]] as const) {
    const { r } = planos(f, [M(60), B(160)], imp);
    ok(`${nome} na ${imp}: motor a 60 e bateria a 160 saem em peças diferentes`, r.amparos.length === 2 && separa(r, "motor", "bateria") && longeDosCortes(r) && cabem(r, altura) && r.amparos[0].recuo <= 5, [r.cortes, r.falhas]);
  }
  const k3 = planos(TUBO, [M(60), B(160)], "acu-k3").r, sempre = deSempre(TUBO, 250, k3);
  ok("tubo na Kobra 3: a regra de sempre deixava os dois juntos; a busca soma uma parte e avisa", sempre.length === 2 && sempre[0] > 160 && k3.partes.length === 4 && k3.avisos.some((x) => /4 partes, uma a mais/.test(x)), [sempre, k3.cortes, k3.avisos]);
  ok("a ordem dos componentes não muda os cortes", planos(TUBO, [B(160), M(60)], "acu-k3").r.cortes.join() === k3.cortes.join());
  // a menos de 34 mm (17 de cada lado) não há corte que separe: tudo como antes
  const colada = planos(TUBO, [M(60), B(150)], "acu-k3").r;
  ok("bateria perto demais: não há corte que separe, e os cortes são os de sempre", colada.amparos.length === 2 && colada.cortes.join() === deSempre(TUBO, 250, colada).join() && !colada.avisos.length, [colada.cortes, colada.avisos]);
  // lugar tomado por outra coisa entre os dois (a junta da asa, uma caverna)
  const tomado = planos(TUBO, [M(60), B(160)], "acu-k3", { evitar: [90] }).r;
  ok("lugar proibido entre os dois: não corta ali nem soma parte", tomado.partes.length === 3 && !separa(tomado, "motor", "bateria") && tomado.cortes.every((c) => Math.abs(c - 90) >= 17), tomado.cortes);
  const mao = planos(TUBO, [M(60), B(160)], "acu-k3", { aMao: [230, 420] });
  ok("corte à mão nunca muda", mao.r.cortes === mao.antes.cortes && mao.r.cortes.join() === "230,420");
  const longe = planos(TUBO, [M(60), B(420)]).r;
  ok("bateria já noutra peça: os cortes de sempre", separa(longe, "motor", "bateria") && longe.cortes.join() === deSempre(TUBO, 240, longe).join(), longe.cortes);
  // motor na última parte, com a bateria atrás: agora há corte entre os dois, e a placa tem por onde entrar
  const fim = planos(TUBO, [M(440), B(545)]).r;
  ok("motor e bateria na última parte: o corte passa a ficar entre os dois", separa(fim, "motor", "bateria") && fim.amparos.length === 2, [fim.cortes, fim.falhas]);
  // dois motores que se fecham: o corpo do primeiro vai até 110 e o batente do segundo começa em 144
  const dois = planos(TUBO, [M(60, "a", 0), M(150, "b", 0)]).r;
  ok("dois motores que se fecham: mesma regra, uma parte a mais", separa(dois, "a", "b") && dois.partes.length === 4 && dois.avisos.length === 1 && cabem(dois, 240), [dois.cortes, dois.avisos]);
  // fuselagem que engorda depressa: a placa do primeiro passa por dentro do batente do segundo
  const engorda = planos(cilindro(400, 80, 160), [M(60, "a"), M(190, "b")]).r;
  ok("dois motores em fuselagem que engorda: ninguém fecha ninguém, e o corte é o da busca de antes (B10a-6)", engorda.amparos.length === 2 && engorda.cortes.join() === "222" && !separa(engorda, "a", "b"), [engorda.cortes, engorda.falhas]);
}

console.log("--- bandejas");
{
  const b = comp("bateria", BATERIA, pose({ x: 300, y: -30 })), a = um("bateria", planejar(TUBO, [b]));
  // fundo de 4 filetes: −31,8; para baixo, no meio: 49,1 − 31,8 = 17,3; para o lado, 38,16 − 18,9 = 19,26
  ok("bateria: preso para baixo, a 17,3 mm", a.ligacoes.length === 1 && perto(a.ligacoes[0].distancia, 17.3) && a.fixacao === "cinta" && a.furos.length === 0, a.ligacoes);
  ok("batente na frente da bateria", iguais(a.batente!.direcao, [-1, 0, 0]));
  ok("folga de 1 mm por lado e nenhuma no fundo", iguais(a.vaos[0].meia, [51, 13, 18]) && perto(a.vaos[0].centro[1] - a.vaos[0].meia[1], -30), a.vaos[0]);
  ok("bateria de trás para a frente: o batente continua no nariz", iguais(um("180", planejar(TUBO, [comp("b", BATERIA, pose({ x: 300, y: -30, ry: 180 }))])).batente!.direcao, [-1, 0, 0]));
  // normal para o nariz (rz = 90 leva +Y para −X): bandeja atrás
  ok("bandeja atrás da bateria: sem batente, com aviso", ((x) => x.batente === null && x.avisos.some((t) => /só a cinta/.test(t)))(um("atrás", planejar(TUBO, [comp("b", com(BATERIA, { comprimento: 50 }), pose({ x: 300, rz: 90 }))]))));
  const e = um("esc", planejar(TUBO, [comp("esc", ESC, pose({ x: 300 }))]));
  ok("ESC: fundo de 1,8 + vão de ar de 3, folga de 3", perto(2 * e.base.meia[0], 4.8) && e.folga === 3 && e.livres.length > 0);
  ok("receptor: fundo de 1,8", perto(2 * um("rx", planejar(TUBO, [comp("rx", RECEPTOR, pose({ x: 300 }))])).base.meia[0], 1.8));
  const par = planejar(TUBO, [b, comp("receptor", RECEPTOR, pose({ x: 300, y: -4 }))]);
  ok("receptor em cima da bateria está no caminho de saída dela", par.amparos[0].avisos.some((t) => /receptor está no caminho/.test(t)) && !a.avisos.some((t) => /caminho de saída\./.test(t)), par.amparos.map((x) => x.avisos));
}

console.log("--- faixa proibida e cortes");
{
  ok("LONGE = luva de 12 + 5", LONGE_DO_AMPARO === 17);
  const p = pontosDaFaixa([100, 160]);
  ok("pontos da faixa: das duas pontas, com no máximo 17 entre eles", p[0] === 100 && p.at(-1) === 160 && p.every((x, i) => !i || x - p[i - 1] <= 17 + 1e-9));
  ok("sem componente: cortes do plano, em 200 e 400", iguais(planejar(TUBO, []).cortes, [200, 400]));
  // servo em 200: faixa 171,8 a 228,2, corte proibido de 154,8 a 245,2. Em 3 partes nenhuma fecha (245,2 + 12 > 240 e
  // 400 − 154,8 + 12 > 240); em 4, 150 e 300 já servem
  const r = planejar(TUBO, [comp("servo", SERVO, pose({ x: 200 }))]);
  ok("servo em cima do corte: 150, 300 e 450", iguais(r.cortes, [150, 300, 450]) && r.partes.length === 4 && longeDosCortes(r), r.cortes);
  // servo em 230: proibido de 184,8 a 275,2; o corte ideal de 200 volta para 184,8
  const q = planejar(cilindro(400), [comp("servo", SERVO, pose({ x: 230 }))]);
  ok("servo perto do corte: ele anda só o preciso, para 184,8", iguais(q.cortes, [184.8]) && longeDosCortes(q), q.cortes);
  // bateria de 230: faixa 230 + 2 × 1,9 = 233,8; com 17 de cada lado passa dos 228 livres da P1S
  const grande = comp("bateria", com(BATERIA, { comprimento: 230 }), pose({ x: 300, y: -30 })), s = comp("servo", SERVO, pose({ x: 100 })), g = planejar(TUBO, [s, grande]);
  ok("sem lugar para o corte: diz qual componente impede e mantém o outro", g.amparos.length === 1 && g.amparos[0].componente === "servo" && g.falhas.length === 1 && g.falhas[0].componente === "bateria" && /impede o corte de 166,1 mm a 433,9 mm/.test(g.falhas[0].motivo) && longeDosCortes(g), g.falhas);
  ok("o que sobra é cortado longe do servo", g.partes.every((x) => x.altura <= 240 + 1e-9));
  const mao = (x: number) => planejar(cilindro(300), [comp("servo", SERVO, pose({ x: 100 }))], { parte: { cortes: [marca(x)] } });
  recusa("corte à mão a 16 da faixa", mao(144.2), /corte feito à mão a 144,2 mm.*17 mm ou mais/);
  ok("corte à mão a 17 da faixa passa e não muda", mao(145.2).amparos.length === 1 && iguais(mao(145.2).cortes, [145.2]));
}

console.log("--- recusas com motivo");
{
  const s = (r: Registro, p: Partial<PoseLivre> = {}, o: Opcoes = {}) => planejar(TUBO, [comp("c", r, pose({ x: 100, ...p }))], o), aj = (a: Partial<AjusteAmparo>): Opcoes => ({ ajustes: [{ componente: "c", ...a }] });
  recusa("servo sem os furos na ficha", s(sem(SERVO, "furosEntreX")), /Falta medida com fonte: .*Furos de fixação/);
  recusa("servo sem a altura da aba (sairia de proporção)", s(sem(SERVO, "abaAltura")), /Falta medida com fonte: .*face de baixo da aba/);
  recusa("motor com rosca ilegível", s(com(MOTOR, { rosca: "sim" }), { ry: 180 }), /Rosca/);
  recusa("motor sem o diâmetro livre atrás", s(sem(MOTOR, "livreAtras"), { ry: 180 }), /livre atrás/);
  // berço de 71,8 − 98 = −26,2 a 30,2; o oco começa em 0,9 → 27,1
  recusa("perto do nariz: diz quanto andar", s(SERVO, { x: 2 }), /Leve o componente 27,1 mm ou mais para a cauda/);
  ok("andando os 27,1 mm, cabe", s(SERVO, { x: 29.11 }).amparos.length === 1, s(SERVO, { x: 29.11 }).falhas);
  recusa("perto da cauda", s(SERVO, { x: 590 }), /para o nariz/);
  recusa("fora da parte", s(SERVO, { x: 900 }), /fora desta parte/);
  // assento a 27 + 30 = 57 → 57 − 49,1 = 7,9
  recusa("assento fora da casca", s(SERVO, { y: 30 }), /7,9 mm para fora/);
  recusa("bateria mais comprida que a fuselagem", planejar(cilindro(90), [comp("c", BATERIA, pose({ x: 45, y: -20 }))]), /Não cabe/);
  // furos a 43: centro a 21,5, vão até 20,3, raio 2 → menos que zero; a 46,5: 23,25 − 22,3 = 0,95; a 46: 0,7
  recusa("furo caindo no vão do servo", s(com(SERVO, { furosEntreX: 43 })), /cai no vão/);
  recusa("0,7 mm em volta do furo", s(com(SERVO, { furosEntreX: 46 })), /sobram 0,7 mm.*mínimo é 0,9 mm.*furo menor/);
  ok("com o furo guia de 3 mm, o mesmo servo cabe (1,2 mm)", s(com(SERVO, { furosEntreX: 46 }), {}, aj({ furo: 3 })).amparos.length === 1);
  ok("0,95 mm em volta do furo: aceita com aviso", um("0,95", s(com(SERVO, { furosEntreX: 46.5 }))).avisos.some((x) => /só 0,95 mm/.test(x)));
  recusa("inserto sem as medidas dele", s(SERVO, {}, aj({ fixacao: "inserto" })), /parafuso com porca/);
  recusa("inserto mais fundo que o berço", s(SERVO, {}, aj({ fixacao: "inserto", inserto: { diametro: 4, profundidade: 8 } })), /8 mm é mais fundo que o amparo, de 6 mm/);
  ok("inserto com as medidas: furo cego no diâmetro dele", um("inserto", s(SERVO, {}, aj({ fixacao: "inserto", inserto: { diametro: 4.2, profundidade: 5 } }))).furos.every((f) => f.diametro === 4.2 && f.profundidade === 5));
  recusa("cinta no servo", s(SERVO, {}, aj({ fixacao: "cinta" })), /não aceita a fixação/);
  recusa("parede de um filete", s(SERVO, {}, aj({ parede: 0.45 })), /0,9 mm \(2 filetes\)/);
  ok("parede de 1 mm passa para 3 filetes, com aviso", ((a) => perto(a.parede, 1.35, 1e-9) && a.avisos.some((x) => /1,35 mm/.test(x)))(um("parede", s(SERVO, {}, aj({ parede: 1 })))));
  recusa("folga negativa", s(SERVO, {}, aj({ folga: -1 })), /folga/);
  recusa("caverna à mão numa casca sem cavernas", s(SERVO, {}, aj({ ligar: "caverna" })), /caverna de cada lado/);
  recusa("nervura na fuselagem", s(SERVO, {}, aj({ ligar: "nervura" })), /ligue à casca/);
  recusa("longarina na fuselagem", s(SERVO, {}, aj({ ligar: "longarina" })), /tubo de longarina/);
  recusa("motor preso à caverna", s(MOTOR, { ry: 180 }, aj({ ligar: "caverna" })), /sempre à casca/);
  recusa("servo entre as janelas da treliça", s(SERVO, {}, { tipo: "trelica" }), /janelas da treliça/);
  ok("suprimido: nem amparo nem falha", ((r) => !r.amparos.length && !r.falhas.length)(s(SERVO, {}, aj({ suprimido: true }))));
  ok("ajuste sem componente vira aviso", planejar(TUBO, [], { ajustes: [{ componente: "sumiu", folga: 1 }] }).avisos.some((x) => /sumiu/.test(x)));
  ok("hélice é ignorada calada", ((r) => !r.amparos.length && !r.falhas.length)(planejar(TUBO, [{ ...comp("c", SERVO, pose({ x: 100 })), ficha: { ...SERVO, categoria: "helice" } }])));
  const dois = planejar(TUBO, [comp("ruim", sem(SERVO, "furosEntreX"), pose({ x: 100 })), comp("bom", RECEPTOR, pose({ x: 300 }))]);
  ok("a falha de um não derruba o outro", dois.amparos.length === 1 && dois.amparos[0].componente === "bom" && dois.falhas[0].componente === "ruim");
}

console.log("--- espelho e ajuste por lado");
{
  const l = pose({ x: 300, y: -10, z: 20 }), r = planejar(TUBO, [comp("rx", RECEPTOR, l), comp("rx", RECEPTOR, espelharLugar(l), "espelho")], { ajustes: [{ componente: "rx", lado: -1, folga: 2 }] });
  const r0 = planejar(TUBO, [comp("rx", RECEPTOR, l), comp("rx", RECEPTOR, espelharLugar(l), "espelho")]), [a, b] = r0.amparos;
  ok("o espelho sai do outro lado, com as mesmas distâncias e faixa", iguais(a.base.centro, [b.base.centro[0], b.base.centro[1], -b.base.centro[2]]) && iguais(a.candidatos.map((c) => c.distancia), b.candidatos.map((c) => c.distancia), 1e-6) && iguais(a.faixa, b.faixa));
  ok("ajuste com lado = −1 só muda o espelho", r.amparos[0].folga === 1 && r.amparos[1].folga === 2);
}

console.log("--- servo na asa: nervuras, longarina e pele");
{
  const asa = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as unknown as ParamAsa), incidencia: 3, inteira: true, ponta: "reta" } as ParamAsa, f = formaDaAsa(asa) as FormaAsa;
  const o = f.naPeca([0, 0, 0]), col = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((u) => f.naPeca(u).map((v, i) => v - o[i]) as V3), naPeca: Lugar = { r: [0, 1, 2].map((i) => col.map((c) => c[i])) as M3, t: o };
  const meio = (z: number) => { const s = secaoDaAsa(f, z), x = [...s.ext, ...s.int].map((q) => q[0]); return (Math.min(...x) + Math.max(...x)) / 2; }, x0 = meio(f.de), ys = secaoDaAsa(f, 120), no = (l: V3[] | [number, number][]) => (l as [number, number][]).reduce((a, b) => (Math.abs(b[0] - x0) < Math.abs(a[0] - x0) ? b : a))[1], y0 = (no(ys.ext) + no(ys.int)) / 2;
  // servo deitado (rx = −90): a lateral embaixo, o eixo de saída para a raiz. O berço vai de z − 27,2 a z + 1,2 (altura 26
  // com o eixo) e ±17,2 na corda. Com o meio dele em z = 120 e x = x0, está no meio de dois pares de nervuras (80 e 160):
  // (40 − 17,2 − 14,2) ÷ √2 − 0,45 = 5,631 até as quatro
  const servo = (dz = 0, dx = 0) => comp("aileron", MICRO, compor(naPeca, pose({ x: x0 + dx, y: y0, z: 133 + dz, rx: -90 }))), a = um("asa", planejar(f, [servo()]));
  ok("assento embaixo, com a incidência descontada", iguais(a.assento.normal, [0, 1, 0], 1e-9) && iguais(a.base.centro.filter((_, i) => i !== 1), [x0, 120], 1e-6), a.base);
  ok("duas nervuras vizinhas do mesmo sentido, a 5,63 mm", a.ligacoes.length === 2 && a.ligacoes.every((c) => c.ligar === "nervura" && perto(c.distancia, 5.631, 0.001)) && new Set(a.ligacoes.map((c) => c.id!.slice(0, 8))).size === 1 && a.ligacoes.map((c) => c.sentido).sort().join() === "-1,1", a.ligacoes);
  ok("furos ao longo da envergadura: o assento é a lateral, a aba não", a.furos.length === 2 && a.furos.every((q) => iguais(q.direcao, girar(pose({ rx: -90 }), [0, -1, 0]), 1e-9) && iguais(q.direcao, [0, 0, 1], 1e-9)), a.furos);
  // tubo a 10 % da corda, longe; e um deles no lugar do servo
  const comTubo = (corda: number, ajustes?: AjusteAmparo[]) => planejar(f, [servo()], { parte: { tubos: [{ ...tuboPadrao(1, 6), corda }] }, ajustes });
  const l = um("longarina", comTubo(25, [{ componente: "aileron", ligar: "longarina" }]));
  ok("longarina à mão: até a luva do tubo", l.ligacoes.length === 1 && l.ligacoes[0].id === "tubo:1" && l.ligacoes[0].distancia > 0, l.ligacoes);
  // do ponto do berço ao eixo do tubo, por produto vetorial, menos meia luva: (6 + 0,2 + 0,9) ÷ 2 = 3,55
  const t = planejarParte(G, { ...estruturaDaPartePadrao("f"), tubos: [{ ...tuboPadrao(1, 6), corda: 25 }] }, f).tubos[0], [u, w] = [t.ate.map((v, i) => v - t.de[i]), l.ligacoes[0].de.map((v, i) => v - t.de[i])];
  const aoEixo = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / Math.hypot(...u);
  ok("longarina: a distância desconta a meia luva de 3,55", perto(l.ligacoes[0].distancia, aoEixo - 3.55, 1e-6), [l.ligacoes[0].distancia, aoEixo]);
  recusa("tubo passando pelo servo", comTubo(50), /tubo 1 da asa passa por dentro/);
  const semNervuras = planejarParte(G, estruturaDaPartePadrao("f"), f).itens.map((i) => ({ id: i.id, suprimido: true })), pele = um("pele", planejar(f, [servo()], { parte: { itens: semNervuras } }));
  ok("sem nervura nem longarina: só a pele, com aviso", pele.ligacoes.every((c) => c.ligar === "casca") && pele.avisos.some((x) => /só na pele/.test(x)), pele.avisos);
  recusa("motor na asa: a nacele fica para depois", planejar(f, [comp("m", MOTOR, compor(naPeca, pose({ x: -40, z: 120, ry: 180 })))]), /nacele/);
  recusa("servo do outro lado da raiz", planejar(f, [servo(-300)]), /fora desta parte/);
}

console.log("--- fichas reais na fuselagem do convencional");
{
  const f = formaDaFuselagem(partesDoModelo("convencional").find((x) => x.tipo === "fuselagem") as unknown as FeatureFuselagem), contagem: Record<string, string> = {}, meio = (f.de + f.ate) / 3;
  let quebrou = "";
  for (const [k, gerar] of Object.entries(GERADOR) as [Categoria, Gerador][]) {
    const base = JSON.parse(readFileSync(new URL(`../src/componentes/dados/${k}.json`, import.meta.url), "utf8")) as ArquivoDaBase;
    let sim = 0, nao = 0, semForma = 0;
    for (const r of base.registros) {
      let x; try { x = gerar(r); } catch { semForma++; continue; }
      if (!ehReceita(x)) { semForma++; continue; }
      const p = planejar(f, [{ componente: r.id, lado: "original", nome: r.modelo, ficha: r, apoio: x.apoio, lugar: pose({ x: meio, y: f.pele.secaoEm(meio).centroY - (k === "servo" ? 25 : 0), ry: k === "motorEletrico" ? 180 : 0 }) }]);
      if (p.amparos.length) sim++; else nao++;
      const motivo = p.falhas[0]?.motivo ?? "";
      if (p.amparos.length + p.falhas.length !== 1 || (motivo && !/[.]$/.test(motivo)) || !longeDosCortes(p) || /undefined|NaN|Infinity/.test(JSON.stringify(p) + motivo)) quebrou ||= `${r.id}: ${motivo}`;
    }
    contagem[k] = `${sim} com amparo, ${nao} recusados, ${semForma} sem forma`;
  }
  console.log("    ", JSON.stringify(contagem));
  ok("toda ficha real dá um plano ou um motivo escrito", !quebrou, quebrou);
}
ok("regras: placa de 3,6 e parede de 0,9 com o filete de fábrica", perto(REGRAS_AMPARO.filetes.paredeDeFogo * REGRAS.filete, 3.6, 1e-9) && perto(REGRAS_AMPARO.filetes.parede * REGRAS.filete, 0.9, 1e-9));

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
