// Componentes B2b: ficha → receita de servo, motor elétrico e hélice. Medidas a 0,01 mm medidas na malha, simetria em Z, malha fechada,
// teto de triângulos (§2.2) e falta de medida (§2.3). As fichas são FICTÍCIAS: não podem ir para src/componentes/dados.
import { conferir, type Malha } from "../src/aeronave/estrutura/malha";
import { conferirBase, fazerId } from "../src/componentes/base";
import { CAMPOS } from "../src/componentes/campos";
import { gerarHelice } from "../src/componentes/geradores/helice";
import { gerarMotorEletrico } from "../src/componentes/geradores/motorEletrico";
import { gerarServo } from "../src/componentes/geradores/servo";
import { ErroReceita, malhaDaReceita } from "../src/componentes/malha";
import { ehReceita, type Gerador, type Receita } from "../src/componentes/receita";
import type { Categoria, Furo, Registro } from "../src/componentes/tipos";

let falhas = 0;
function ok(nome: string, cond: boolean, det = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det && !cond ? ` (${det})` : ""}`);
}
const GERADOR: Partial<Record<Categoria, Gerador>> = { servo: gerarServo, motorEletrico: gerarMotorEletrico, helice: gerarHelice };
const TETO: Partial<Record<Categoria, number>> = { servo: 800, motorEletrico: 1200, helice: 1500 };

type Medidas = Record<string, number | string>;
const ficha = (categoria: Categoria, modelo: string, forma: string, medidas: Medidas, furos?: Furo[]): Registro => ({
  id: fazerId(categoria, "Fábrica de Teste", modelo), categoria, forma, fabricante: "Fábrica de Teste", modelo, estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO: ficha inventada para o teste", data: "2026-12-27", oficial: false }],
  p: Object.fromEntries(Object.entries(medidas).map(([k, v]) => [k, v === "na" ? "na" : { v, f: 1, t: "medido" }])) as Registro["p"],
  ...(furos ? { furos: { v: furos, f: 1, t: "medido" as const } } : {}),
});
const sem = (r: Registro, ...chaves: string[]): Registro => ({ ...r, p: Object.fromEntries(Object.entries(r.p).filter(([k]) => !chaves.includes(k))) });
const com = (r: Registro, medidas: Medidas, forma = r.forma): Registro => ({ ...r, forma, p: { ...r.p, ...ficha(r.categoria, "x", forma, medidas).p } });
const receita = (r: Registro): Receita => { const x = GERADOR[r.categoria]!(r); if (!ehReceita(x)) throw new Error(`falta ${x.falta.join()}`); return x; };

// ------------------------------------------------ medidas tiradas da malha
interface Caixa { min: number[]; max: number[] }
function trecho(r: Registro, nome: string): number[][] {
  const { malha, pecas } = malhaDaReceita(receita(r)), p = pecas.find((x) => x.nome === nome);
  if (!p) return [];
  return [...new Set(malha.tri.subarray(p.inicio, p.inicio + p.total))].map((i) => [...malha.pos.subarray(3 * i, 3 * i + 3)]);
}
const caixa = (pts: number[][]): Caixa => ({ min: [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]))) });
const igual = (a: number, b: number) => Math.abs(a - b) <= 0.01;
const limites = (r: Registro, nome: string, min: number[], max: number[]): boolean => { const c = caixa(trecho(r, nome)); return min.every((v, k) => igual(c.min[k], v)) && max.every((v, k) => igual(c.max[k], v)); };
/** Vértices da peça a exatamente d/2 do centro, no plano perpendicular a `eixo`, e nenhum mais perto: é um furo daquele diâmetro. */
function furoNoLugar(r: Registro, nome: string, centro: [number, number], d: number, eixo: 0 | 1): boolean {
  const [u, v] = eixo === 0 ? [1, 2] : [0, 2], ds = trecho(r, nome).map((p) => Math.hypot(p[u] - centro[0], p[v] - centro[1])), borda = ds.filter((x) => igual(x, d / 2));
  return borda.length >= 24 && Math.min(...ds) >= d / 2 - 0.01;
}
const raioMaior = (pts: number[][]) => Math.max(...pts.map((p) => Math.hypot(p[1], p[2])));

function aberta(m: Malha): boolean {
  const n = new Map<string, number>();
  for (let i = 0; i < m.tri.length; i += 3) for (let k = 0; k < 3; k++) { const c = `${m.tri[i + k]},${m.tri[i + ((k + 1) % 3)]}`; n.set(c, (n.get(c) ?? 0) + 1); }
  return [...n].some(([c, q]) => q !== 1 || n.get(c.split(",").reverse().join()) !== 1);
}
function simetrica(m: Malha): boolean {
  const c = (x: number) => (Math.round(x * 1e3) / 1e3 + 0).toFixed(3), todos = new Set<string>(), pts: number[][] = [];
  for (let i = 0; i < m.pos.length; i += 3) { pts.push([...m.pos.subarray(i, i + 3)]); todos.add(pts[pts.length - 1].map(c).join()); }
  return pts.every(([x, y, z]) => todos.has([x, y, -z].map(c).join()));
}
/** O que vale para toda ficha que desenha. */
function geral(nome: string, r: Registro) {
  const erros = conferirBase([{ formato: "wjcomponentes", versao: 1, categoria: r.categoria, data: "2026-12-27", registros: [r] }]).filter((p) => p.nivel === "erro");
  ok(`${nome}: a ficha passa na conferência da base`, !erros.length, erros.map((e) => `${e.campo} ${e.texto}`).join("; "));
  const q = receita(r), { malha, pecas } = malhaDaReceita(q), n = malha.tri.length / 3, c = conferir(malha, { eixo: 1 });
  ok(`${nome}: fechada, ${pecas.length} peças`, !aberta(malha) && c.volume > 0 && c.pedacos === pecas.length, `${c.pedacos} pedaços`);
  ok(`${nome}: ${n} triângulos, teto ${TETO[r.categoria]}`, n <= TETO[r.categoria]!);
  ok(`${nome}: ${q.mao ? `declara a mão ${q.mao}` : "simétrico em Z"}`, r.categoria === "helice" ? !!q.mao : !q.mao && simetrica(malha));
}
/** Sem cada medida da forma (e com "na", e com dois valores), diz exatamente qual falta. */
function faltas(r: Registro) {
  for (const [k, c] of Object.entries(CAMPOS[r.categoria])) {
    if (c.exige !== "forma") continue;
    const dois = { ...r, p: { ...r.p, [k]: [{ v: 10, f: 1, t: "medido" }, { v: 12, f: 1, t: "medido" }] } } as Registro;
    const certo = [sem(r, k), com(r, { [k]: "na" }), dois].every((x) => { const y = GERADOR[r.categoria]!(x); return !ehReceita(y) && y.falta.length === 1 && y.falta[0] === c.rotulo; });
    ok(`${r.categoria}: sem "${c.rotulo}" não desenha e diz qual falta`, certo);
  }
  const vazia = GERADOR[r.categoria]!({ ...r, p: {} });
  ok(`${r.categoria}: ficha vazia lista as três`, !ehReceita(vazia) && vazia.falta.length === 3);
}
const recusa = (nome: string, r: Registro, parte: string) => {
  let msg = "aceitou";
  try { malhaDaReceita(receita(r)); } catch (e) { msg = e instanceof ErroReceita ? e.message : `erro de outro tipo: ${e}`; }
  ok(`recusa ${nome}`, msg.includes(parte), msg);
};
const ilustra = (r: Registro) => receita(r).apoio.ilustrativas;

// ------------------------------------------------ servo
const servo = ficha("servo", "Servo de Exemplo", "padrao", { comprimento: 40.37, largura: 20.13, altura: 36.21, comprimentoComAbas: 54.46, abaEspessura: 2.53, abaAltura: 26.17, furosEntreX: 48.4, furosEntreZ: 10.2, furoDiametro: 4.4, eixoBorda: 10.1, alturaComEixo: 42.7, estriasDiametro: 5.92 });
const micro = ficha("servo", "Micro de Exemplo", "padrao", { comprimento: 22.8, largura: 12.2, altura: 22.7, comprimentoComAbas: 32.2, abaEspessura: 2.4, abaAltura: 15.9, furosEntreX: 27.6, furosEntreZ: 0, furoDiametro: 2, eixoBorda: 6 });
const minimo = ficha("servo", "Servo Mínimo", "padrao", { comprimento: 40, largura: 20, altura: 36 });
geral("servo padrão", servo); geral("micro, um furo por aba", micro); geral("servo só com o corpo", minimo);
geral("servo de asa", com(servo, {}, "asa")); geral("servo sem abas", com(servo, {}, "semAbas"));
ok("servo: corpo 40,37 × 36,21 × 20,13", limites(servo, "corpo", [-20.185, 0, -10.065], [20.185, 36.21, 10.065]));
ok("servo: abas 54,46 × 2,53 a 26,17 do fundo", limites(servo, "abas", [-27.23, 26.17, -10.065], [27.23, 28.7, 10.065]));
ok("servo: 4 furos de 4,4 a 48,4 × 10,2", [[24.2, 5.1], [24.2, -5.1], [-24.2, 5.1], [-24.2, -5.1]].every((c) => furoNoLugar(servo, "abas", c as [number, number], 4.4, 1)));
ok("micro: um furo por aba, no meio", receita(micro).apoio.furos.length === 2 && [13.8, -13.8].every((x) => furoNoLugar(micro, "abas", [x, 0], 2, 1)));
const eixoS = caixa(trecho(servo, "eixo"));
ok("servo: eixo a 10,1 da ponta, topo a 42,7 e estria de 5,92", igual((eixoS.min[0] + eixoS.max[0]) / 2, 10.085) && igual(eixoS.max[1], 42.7) && igual(eixoS.max[0] - eixoS.min[0], 5.92));
ok("servo: assento na aba; de asa, na lateral; sem abas, no fundo", receita(servo).apoio.assento.ponto[1] === 26.17 && receita(com(servo, {}, "asa")).apoio.assento.normal[2] === 1 && receita(com(servo, {}, "semAbas")).apoio.assento.ponto[1] === 0);
ok("servo completo: só a saída do fio é ilustrativa", ilustra(servo).join() === "saidaDoFio", ilustra(servo).join());
ok("servo só com o corpo: abas claras, sem furo inventado, e diz o que saiu de proporção", receita(minimo).pecas.find((p) => p.nome === "abas")!.ilustrativa === true && !receita(minimo).apoio.furos.length && ["comprimentoComAbas", "abaEspessura", "abaAltura", "eixoBorda", "alturaComEixo"].every((k) => ilustra(minimo).includes(k)));
ok("servo sem o Ø do furo: aba sem furo", !receita(sem(servo, "furoDiametro")).apoio.furos.length);
ok("servo: a lista de furos da ficha manda", furoNoLugar({ ...servo, furos: { v: [{ x: 23, y: 26.17, z: 0, d: 3.1, uso: "fixacao" }], f: 1, t: "medido" } }, "abas", [23, 0], 3.1, 1));
faltas(servo);
recusa("abas menores que o corpo", com(servo, { comprimentoComAbas: 38 }), "maior que o do corpo");
recusa("aba acima do topo", com(servo, { abaAltura: 35 }), "topo do corpo");
recusa("eixo fora do corpo", com(servo, { eixoBorda: 60 }), "fora do corpo");
recusa("eixo mais baixo que o corpo", com(servo, { alturaComEixo: 30 }), "altura com o eixo");
recusa("furo com o centro além da ponta da aba", com(servo, { furosEntreX: 60 }), "abas: ");
recusa("rasgo que passa da lateral da aba", com(servo, { furosEntreX: 54, furosEntreZ: 18 }), "abas: ");

// ------------------------------------------------ motor
const motor = ficha("motorEletrico", "Motor de Exemplo", "outrunner", { diametro: 27.93, comprimento: 44.18, comprimentoCarcaca: 30.06, eixoDiametro: 4, furosX: 16, furosY: 19, rosca: "M3", livreAtras: 9 });
const grande = ficha("motorEletrico", "Motor Grande", "outrunner", { diametro: 63.4, comprimento: 90, comprimentoCarcaca: 62, eixoDiametro: 8, furosPcd: 44, furosQuantidade: 8, rosca: "M4 x 0,7" });
const inr = ficha("motorEletrico", "Inrunner de Exemplo", "inrunner", { diametro: 36, comprimento: 72.5, comprimentoCarcaca: 56.2, eixoDiametro: 5, furosPcd: 25, furosQuantidade: 3, rosca: "M3" });
geral("outrunner", motor); geral("outrunner grande, 8 furos", grande); geral("inrunner, 3 furos", inr); geral("motor só com a forma", sem(motor, "comprimentoCarcaca", "furosX", "furosY", "rosca", "livreAtras"));
const todo = (r: Registro) => caixa(receita(r).pecas.flatMap((p) => trecho(r, p.nome)));
const tm = todo(motor), ti = todo(inr);
ok("outrunner: 44,18 de comprimento total e ø27,93", igual(tm.min[0], 0) && igual(tm.max[0], 44.18) && igual(tm.max[1] - tm.min[1], 27.93) && igual(tm.max[2] - tm.min[2], 27.93));
ok("outrunner: carcaça até 30,06 e eixo de ø4", igual(caixa(trecho(motor, "sino")).max[0], 30.06) && limites(motor, "eixo", [30.06, -2, -2], [44.18, 2, 2]));
ok("outrunner: furos em cruz de 16 × 19, M3", ([[8, 0], [0, 9.5], [-8, 0], [0, -9.5]] as [number, number][]).every((c) => furoNoLugar(motor, "base", c, 3, 0)));
ok("outrunner: Ø livre atrás vai para o amparo", receita(motor).apoio.furos.some((f) => f.uso === "eixo" && f.d === 9));
ok("motor grande: 8 furos de 4 num círculo de 44", Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).every((a) => furoNoLugar(grande, "base", [22 * Math.cos(a), 22 * Math.sin(a)], 4, 0)));
ok("inrunner: face do eixo em X = 0, corpo até −56,2 e total de 72,5", igual(ti.min[0], -56.2) && igual(ti.max[0], 16.3) && receita(inr).apoio.assento.normal[0] === -1 && furoNoLugar(inr, "base", [12.5, 0], 3, 0));
const semCarcaca = sem(motor, "comprimentoCarcaca");
ok("motor sem a carcaça: total mantido e carcaça ilustrativa", igual(todo(semCarcaca).max[0], 44.18) && ilustra(semCarcaca).includes("comprimentoCarcaca") && receita(semCarcaca).pecas.every((p) => p.ilustrativa));
ok("motor sem a quantidade de furos: sem furo, e diz", !receita(sem(grande, "furosQuantidade")).apoio.furos.length && ilustra(sem(grande, "furosQuantidade")).includes("furosQuantidade"));
ok("motor com rosca que não se lê: sem furo, e diz", !receita(com(grande, { rosca: "6-32" })).apoio.furos.length && ilustra(com(grande, { rosca: "6-32" })).includes("rosca"));
ok("motor completo: nada de fixação ilustrativo", !ilustra(motor).length, ilustra(motor).join());
faltas(motor);
recusa("carcaça maior que o total", com(motor, { comprimentoCarcaca: 50 }), "mais comprida");
recusa("eixo mais grosso que o motor", com(motor, { eixoDiametro: 30 }), "mais grosso");

// ------------------------------------------------ hélice
const helice = ficha("helice", "Hélice de Exemplo", "fixa", { diametro: 254, passo: 152.4, pas: 2, furoCentral: 6.35, cuboDiametro: 20.3, cuboEspessura: 9.7, paLargura: 25, paEspessura: 2.6, sentido: "CCW" });
const cw = com(helice, { sentido: "CW" }), seis = com(helice, { pas: 6, furosPcd: 14, furosQuantidade: 4, furoDiametro: 2 });
const pequena = ficha("helice", "Hélice Mínima", "dobravel", { diametro: 127, passo: 76.2, pas: 3 }), larga = com(helice, { paLargura: 60, passo: 300 });
geral("hélice CCW", helice); geral("hélice CW", cw); geral("hélice de 6 pás com 4 furos", seis); geral("hélice só com a forma, 3 pás", pequena); geral("hélice de pá larga", larga);
for (const [nome, r, R] of [["CCW", helice, 127], ["CW", cw, 127], ["6 pás", seis, 127], ["3 pás", pequena, 63.5], ["pá larga", larga, 127]] as [string, Registro, number][]) {
  const raios = receita(r).pecas.filter((p) => p.nome.startsWith("pá")).map((p) => raioMaior(trecho(r, p.nome)));
  ok(`hélice ${nome}: cada pá vai até o raio de ${R}, com a quina`, raios.length === (r.p.pas as { v: number }).v && raios.every((x) => igual(2 * x, 2 * R)), raios.join());
}
ok("hélice: cubo ø20,3 × 9,7 e furo de 6,35", limites(helice, "cubo", [0, -10.15, -10.15], [9.7, 10.15, 10.15]) && furoNoLugar(helice, "cubo", [0, 0], 6.35, 0));
ok("hélice: 4 furos de 2 num círculo de 14", ([[7, 0], [0, 7], [-7, 0], [0, -7]] as [number, number][]).every((c) => furoNoLugar(seis, "cubo", c, 2, 0)));
{
  // Independente do gerador: na pá 1 (+Y), a borda da frente em X é a de ataque; o lado Z dela dá o sentido do giro.
  // Girar de +Y para +Z com X para o observador é anti-horário visto de frente.
  const lado = (r: Registro) => { const p = trecho(r, "pá 1").filter((q) => q[1] > 60 && q[1] < 110); return Math.sign(p.reduce((s, q) => s + (q[0] - 4.85) * q[2], 0)); };
  ok("hélice CCW: ataque para +Z, passo positivo, mão direita", lado(helice) === 1 && receita(helice).mao === "direita");
  ok("hélice CW: ataque para −Z, passo negativo, mão esquerda", lado(cw) === -1 && receita(cw).mao === "esquerda");
  const a = trecho(helice, "pá 1"), b = trecho(cw, "pá 1");
  ok("hélice CW é o espelho da CCW", a.length === b.length && a.every((p) => b.some((q) => igual(p[0], q[0]) && igual(p[1], q[1]) && igual(p[2], -q[2]))));
  // torção: a corda na estação dá atan(passo ÷ 2πr); face plana medida entre a fuga e o ponto a 60 % da corda
  const ys = [...new Set(a.map((p) => p[1].toFixed(3)))].map(Number).sort((p, q) => p - q), y = ys[ys.length - 3], est = a.filter((p) => Math.abs(p[1] - y) < 1e-3);
  const beta = Math.atan(152.4 / (2 * Math.PI * y)), fora = est.map((p) => (p[0] - 4.85) * Math.cos(beta) - p[2] * Math.sin(beta)), face = Math.min(...fora);
  ok("hélice: a face plana da pá está em β = atan(passo ÷ 2πr)", est.length === 7 && fora.filter((h) => Math.abs(h - face) < 0.01).length === 3, `${est.length} pontos`);
}
ok("hélice: a pá mais larga tem 25 mm", (() => { const p = trecho(helice, "pá 1"), ys = new Set(p.map((q) => q[1].toFixed(3))); const cordas = [...ys].map((y) => { const e = p.filter((q) => q[1].toFixed(3) === y); return Math.max(...e.flatMap((s) => e.map((t) => { const b = Math.atan(152.4 / (2 * Math.PI * +y)); return Math.abs((s[2] - t[2]) * Math.cos(b) + (s[0] - t[0]) * Math.sin(b)); }))); }); return igual(Math.max(...cordas), 25); })());
ok("hélice: toda pá é ilustrativa", receita(helice).pecas.every((p) => !p.nome.startsWith("pá") || p.ilustrativa));
ok("hélice sem sentido: sai a comum, e diz", receita(sem(helice, "sentido")).mao === "direita" && ilustra(sem(helice, "sentido")).includes("sentido") && !ilustra(helice).length);
ok("hélice sem furo central: sem furo inventado", !receita(pequena).apoio.furos.length);
ok("hélice: a varredura cobre todas as pás", [helice, seis, larga].every((r) => { const v = receita(r).apoio.blocos.find((b) => b.que === "varredura")!, c = todo(r); return [0, 1, 2].every((k) => c.min[k] >= v.centro[k] - v.meia[k] - 0.01 && c.max[k] <= v.centro[k] + v.meia[k] + 0.01); }));
faltas(helice);
for (const pas of [1, 2.5, 7]) recusa(`hélice de ${pas} pás`, com(helice, { pas }), "número de pás");
recusa("pá mais larga que o raio", com(helice, { paLargura: 130 }), "mais larga");
recusa("cubo maior que a pá", com(helice, { cuboDiametro: 200 }), "cubo");

if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log("\ngeradores de servo, motor e hélice: tudo certo");
