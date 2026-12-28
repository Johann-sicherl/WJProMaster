// Componentes B11: amparo ligado à estrutura no kernel (docs/global/componentes-aeromodelo.md §5.11). Do documento à
// malha final relida do STL, com o motor de malhas de verdade; no fim, `cliente.ts` e `worker.ts` no mesmo processo.
// A fuselagem é um tubo de Ø100 e as fichas são FICTÍCIAS. Rodar: pnpm exec tsx scripts/teste-amparo-estrutura.ts
import { existsSync } from "node:fs";
import * as modulo from "node:module";
import { join } from "node:path";
import { malhasDasBandejasEBercos } from "../src/aeronave/estrutura/amparo/bandejas";
import { amparosDaAeronave, amparosPedidos } from "../src/aeronave/estrutura/amparo/doDocumento";
import { malhasDosMotores } from "../src/aeronave/estrutura/amparo/motor";
import { planejarAmparos } from "../src/aeronave/estrutura/amparo/plano";
import { unirAmparos } from "../src/aeronave/estrutura/amparo/unir";
import { malhaDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, formaDaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha, conferir, lerStl, paraMalha, paraStl, type M, type Malha, type OficinaMalha } from "../src/aeronave/estrutura/malha";
import { partesDaAsa, partesDaFuselagem } from "../src/aeronave/estrutura/partes";
import { planejarParte, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, estruturaNeutra } from "../src/aeronave/estrutura/regras";
import { nomeDaPeca } from "../src/aeronave/estrutura/resumo";
import type { EstruturaDaParte, FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { receitaDa } from "../src/componentes/geradores/registro";
import { espelharLugar, lugarDaPose, type Lugar, type PoseLivre } from "../src/componentes/lugar";
import { malhaDaPrimitiva } from "../src/componentes/malha";
import { ehReceita } from "../src/componentes/receita";
import type { V3 } from "../src/componentes/tipos";
import { avisosDaEstrutura, emPe, EstruturasGuardadas, type PartesLidas, type ResultadoEstrutura } from "../src/kernel/estrutura";
import type { ResultadoRegeneracao } from "../src/kernel/regenerar";
import { documentoVazio, validarDocumento, type Feature, type FeatureAsa, type FeatureComponente, type Ficha } from "../src/model";

let falhas = 0;
function ok(nome: string, v: boolean, extra: unknown = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${v || extra === "" ? "" : ` ${JSON.stringify(extra)}`}`);
}
const copiar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// ---------- documento ----------
const ficha = (id: string, categoria: string, forma: string, m: Record<string, number | string>): Ficha => ({
  id, categoria, forma, fabricante: "Fábrica de Teste", modelo: "FICTICIO", estado: "rascunho", revisao: 1, origem: "propria",
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO", data: "2026-12-28", oficial: false }], p: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { v, f: 1, t: "medido" }])),
}) as unknown as Ficha;
const FICHAS = [
  ficha("SERVO", "servo", "asa", { comprimento: 23, largura: 12, altura: 22, comprimentoComAbas: 32, abaEspessura: 2, abaAltura: 16, furosEntreX: 28, furosEntreZ: 0, furoDiametro: 2, eixoBorda: 6, alturaComEixo: 26, estriasDiametro: 4 }),
  ficha("MOTOR", "motorEletrico", "outrunner", { diametro: 35, comprimento: 50, comprimentoCarcaca: 36, eixoDiametro: 5, furosPcd: 25, furosQuantidade: 4, rosca: "M3", livreAtras: 8 }),
  ficha("BATERIA", "bateria", "caixa", { comprimento: 100, largura: 34, altura: 25, massa: 180, celulas: 3 }),
  ficha("ESC", "esc", "caixa", { comprimento: 50, largura: 25, altura: 10 }),
  ficha("RX", "receptor", "caixa", { comprimento: 40, largura: 25, altura: 12, ladoConectores: "ponta" }),
  ficha("SEMFUROS", "motorEletrico", "outrunner", { diametro: 35, comprimento: 50, comprimentoCarcaca: 36, eixoDiametro: 5 }),
  ficha("HELICE", "helice", "bipa", { diametro: 254, passo: 127 }),
];
const comp = (id: string, f: string, pose: Partial<PoseLivre>, o: Partial<FeatureComponente> = {}): FeatureComponente => ({
  id, tipo: "componente", nome: id, suprimida: false, aeronave: "g", ficha: f, em: "fus", pose: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...pose }, espelhar: false, amparo: "automatico", ...o,
});
const AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const modelo = partesDoModelo("convencional", { envergadura: 600 }), base = { suprimida: false, aeronave: "g" };
const TUBO = { ...modelo.find((p) => p.tipo === "fuselagem")!, ...base, id: "fus", nome: "Fuselagem", modo: "secoes", pose: { x: 0, y: 0, z: 0, giro: 0 }, secoes: [0, 600].map((x, i) => ({ id: i + 1, x, altura: 100, largura: 100, centroY: 0, canto: 0 })) } as unknown as FeatureFuselagem;
const ASA = { ...modelo.find((p) => p.tipo === "asa")!, ...base, id: "asa", nome: "Asa" } as unknown as FeatureAsa;
const estrutura = (o: Partial<FeatureEstrutura> = {}) => ({ ...estruturaNeutra(), ...base, paredes: 2, id: "e", nome: "Estrutura", tipo: "estrutura", ...o }) as FeatureEstrutura;
const E = estrutura(), linha = (o: Partial<EstruturaDaParte>) => estrutura({ partes: [{ ...estruturaDaPartePadrao("fus"), ...o }] });
const lidasDe = (l: Feature[]): PartesLidas => new Map(l.flatMap((f) => (f.tipo === "asa" ? [[f.id, { asa: f }] as const] : f.tipo === "fuselagem" ? [[f.id, { fuselagem: f }] as const] : [])));

let etapas = 0;
/** Confere, gera e confere de novo, como a tela faz. */
async function gerar(g: EstruturasGuardadas, partes: Feature[], cs: FeatureComponente[], fichas = FICHAS): Promise<{ r: ResultadoEstrutura; refeitas: string }> {
  const am = amparosPedidos([...partes, ...cs], fichas);
  g.conferir(partes, lidasDe(partes), am);
  etapas = 0;
  const { refeitas } = await g.gerar("e", { aoProgredir: () => { etapas++; } });
  return { r: g.reconferir(am).estruturas.e, refeitas: refeitas.join() };
}
const novo = async (partes: Feature[], cs: FeatureComponente[], abrir?: () => Promise<OficinaMalha>) => { const g = new EstruturasGuardadas(undefined, abrir); return { g, ...(await gerar(g, partes, cs)) }; };
const daFus = (r: ResultadoEstrutura) => r.partes.find((p) => p.parte === "fus")!;
const resumoDe = (r: ResultadoEstrutura) => daFus(r).amparos.map((a) => `${a.componente}${a.lado === "espelho" ? "'" : ""}:${a.estado}`).sort().join(" ");
const motivoDe = (r: ResultadoEstrutura, id: string) => daFus(r).amparos.find((a) => a.componente === id)?.motivo ?? "";

// ---------- medidas independentes ----------
/** Voltas da malha em torno do ponto (ângulo sólido ÷ 4π): 1 dentro, 0 fora. */
function voltas({ pos, tri }: Malha, p: V3): number {
  let s = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const A = 3 * tri[i], B = 3 * tri[i + 1], C = 3 * tri[i + 2], ax = pos[A] - p[0], ay = pos[A + 1] - p[1], az = pos[A + 2] - p[2], bx = pos[B] - p[0], by = pos[B + 1] - p[1], bz = pos[B + 2] - p[2], cx = pos[C] - p[0], cy = pos[C + 1] - p[1], cz = pos[C + 2] - p[2];
    const x = Math.hypot(ax, ay, az), y = Math.hypot(bx, by, bz), z = Math.hypot(cx, cy, cz);
    s += 2 * Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), x * y * z + (ax * bx + ay * by + az * bz) * z + (bx * cx + by * cy + bz * cz) * x + (cx * ax + cy * ay + cz * az) * y);
  }
  return Math.round(s / (4 * Math.PI));
}
/** Até `n` triângulos grandes espalhados: a 0,01 mm deles, dentro dá 1 e fora dá 0. Trinca ou avesso aparece aqui. */
function trincas(m: Malha, n = 150): { vistos: number; ruins: number } {
  const bons: { c: V3; u: V3 }[] = [];
  for (let t = 0; t < m.tri.length; t += 3) {
    const [p, q, s] = [0, 1, 2].map((j) => [0, 1, 2].map((w) => m.pos[3 * m.tri[t + j] + w]) as V3), u = q.map((v, j) => v - p[j]), w = s.map((v, j) => v - p[j]);
    const v: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...v);
    if (l > 4) bons.push({ c: p.map((x, j) => (x + q[j] + s[j]) / 3) as V3, u: v.map((x) => x / l) as V3 });
  }
  const salto = Math.max(1, Math.floor(bons.length / n)), l = bons.filter((_, i) => i % salto === 0);
  return { vistos: l.length, ruins: l.filter(({ c, u }) => voltas(m, c.map((x, j) => x - 0.01 * u[j]) as V3) !== 1 || voltas(m, c.map((x, j) => x + 0.01 * u[j]) as V3) !== 0).length };
}
/** A peça do STL de volta ao lugar dela na fuselagem, casando com a caixa da peça na vista. */
function doStl(g: EstruturasGuardadas, r: ResultadoEstrutura, i: number): Malha {
  const x = daFus(r).pecas[i], m = lerStl(g.stl("e", x.copia!)), s = [0, 0, 0], c = Math.cos((-x.impressao.giro * Math.PI) / 180), d = Math.sin((-x.impressao.giro * Math.PI) / 180), pos = new Float32Array(m.pos.length);
  // em pé: (−Z, Y, X) da forma
  for (let j = 0; j < pos.length; j += 3) { const [a, b, z] = m.pos.subarray(j, j + 3), u = a * c - b * d, v = a * d + b * c; pos[j] = z; pos[j + 1] = v; pos[j + 2] = -u; }
  const q = conferir({ pos, tri: m.tri }, { eixo: 0 }), vista = g.reconferir(pedidosAgora).corpos.find((y) => y.copia === x.copia)!;
  for (let k = 0; k < 3; k++) s[k] = vista.min[k] - q.min[k];
  for (let j = 0; j < pos.length; j++) pos[j] += s[j % 3];
  return { pos, tri: m.tri };
}
let pedidosAgora = amparosPedidos([], FICHAS);

const k = await abrirMalha();
/** O componente desenhado, com fios e antena, no lugar dele. */
const desenhado = (f: string, l: Lugar): M[] => {
  const x = receitaDa(FICHAS.find((y) => y.id === f)!);
  if (!ehReceita(x)) throw new Error("sem receita");
  return x.pecas.map((q) => k.escopo((s) => s(k.deMalha(malhaDaPrimitiva(q.p))).transform([...[0, 1, 2].flatMap((j) => [l.r[0][j], l.r[1][j], l.r[2][j], 0]), ...l.t, 1] as Parameters<M["transform"]>[0])));
};
const planoDe = (e: FeatureEstrutura, f: FeatureFuselagem = TUBO): PlanoDaParte => planejarParte(e, e.partes[0] ?? estruturaDaPartePadrao("fus"), formaDaFuselagem(f));
const perto = (a: number, b: number, t: number) => Math.abs(a - b) <= t;

// ---------- 1. os cinco amparos, medidos no STL ----------
const CS = [comp("motor", "MOTOR", { x: 60 }), comp("bateria", "BATERIA", { x: 300, y: -20 }), comp("esc", "ESC", { x: 470, y: -25 }), comp("servo", "SERVO", { x: 565, y: -15, z: 20 }, { espelhar: true }), comp("rx", "RX", { x: 470, y: 10 })];
const DOC: Feature[] = [AERONAVE, TUBO, E], A = await novo(DOC, CS), fus = daFus(A.r);
pedidosAgora = amparosPedidos([...DOC, ...CS], FICHAS);
ok("os cinco componentes saem, o servo dos dois lados", A.r.estado === "pronta" && resumoDe(A.r) === "bateria:pronto esc:pronto motor:pronto rx:pronto servo':pronto servo:pronto", fus.amparos);
ok("cada um diz o tipo e a peça em que está", JSON.stringify(fus.amparos.map((a) => [a.tipo, a.numero]).sort()) === JSON.stringify([["bandejaBateria", 2], ["bandejaEsc", 3], ["apoioReceptor", 3], ["bercoServo", 3], ["bercoServo", 3], ["paredeDeFogo", 1]].sort()), fus.amparos);
const placa = fus.pecas.findIndex((x) => x.placa), partes = fus.pecas.filter((x) => !x.placa);
ok("três partes e a placa do motor, à parte e com nome próprio", partes.length === 3 && placa === 3 && fus.pecas.length === 4 && nomeDaPeca(fus, fus.pecas[3]) === "Fuselagem · parede de fogo de motor" && nomeDaPeca(fus, fus.pecas[1]) === "Fuselagem · 2 de 3", fus.pecas.map((x) => nomeDaPeca(fus, x)));
{
  const { r: torto, g: gt } = await novo(DOC, [comp("motor", "MOTOR", { x: 60, rz: 10 })]);
  for (const [nome, g, p] of [["reta", A.g, fus], ["de motor inclinado 10°", gt, daFus(torto)]] as const) {
    const x = p.pecas.find((y) => y.placa);
    if (!x) { ok(`placa ${nome}: gerada`, false, p.amparos); continue; }
    const m = lerStl(g.stl("e", x.copia!)), c = conferir(m, { eixo: 2 });
    ok(`placa ${nome} no STL: deitada na mesa, 1 pedaço, fechada`, c.pedacos === 1 && !c.abertas && perto(c.min[2], 0, 1e-4) && perto(c.max[2], x.impressao.altura, 0.01) && perto(c.max[0] - c.min[0], x.impressao.mesa[0], 0.05), c);
    // face do nariz na mesa: quase a seção toda encosta (π·47,7² menos furos)
    let na = 0;
    for (let t = 0; t < m.tri.length; t += 3) { const [a, b, d] = [0, 1, 2].map((j) => m.pos.subarray(3 * m.tri[t + j], 3 * m.tri[t + j] + 3)); if (Math.max(a[2], b[2], d[2]) < 0.001) na += Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) / 2; }
    ok(`placa ${nome}: a face do motor é a que vai na mesa`, na > 5500 && na < (Math.PI * 47.75 ** 2) / Math.cos(Math.PI / 18), na);
  }
}

const plano = planoDe(E), am = amparosDaAeronave(E, DOC, pedidosAgora, () => formaDaFuselagem(TUBO)).partes.get("fus")!.amparados, conta = planejarAmparos(E, estruturaDaPartePadrao("fus"), plano, am);
const pecas = partes.map((_, i) => doStl(A.g, A.r, i));
pecas.forEach((m, i) => {
  const c = conferir(m, { eixo: 0 }), t = trincas(m);
  ok(`parte ${i + 1} no STL: 1 pedaço, zero aresta aberta`, c.pedacos === 1 && c.abertas === 0, c);
  ok(`parte ${i + 1}: zero trinca em ${t.vistos} lugares`, t.ruins === 0 && t.vistos > 100, t);
});
{
  // os cortes, lidos nas peças: a de trás começa neles, e a da frente passa os 12 mm da luva
  const caixas = pecas.map((m) => conferir(m, { eixo: 0 })), cortes = caixas.slice(1).map((c) => c.min[0]);
  ok("o corte das peças é o do plano", cortes.every((c, i) => perto(c, conta.cortes[i], 1e-3) && perto(caixas[i].max[0], c + 12, 1e-3)), [cortes, conta.cortes]);
  ok("cortes a 17 mm ou mais de todo amparo", conta.amparos.length === 6 && conta.amparos.every((a) => cortes.every((c) => c <= a.faixa[0] - 17 + 1e-3 || c >= a.faixa[1] + 17 - 1e-3)));
  // sem olhar o plano: a bateria vai de 250 a 350
  ok("e a 17 mm da bateria, pela medida dela", cortes.every((c) => c <= 250 - 17 || c >= 350 + 17), cortes);
}

// volume: a parte sem amparo, com os mesmos cortes, mais o que entrou, menos o que saiu
const inteira = malhaDaFuselagem(k, plano), comCortes: PlanoDaParte = { ...plano, cortes: conta.cortes, partes: conta.partes };
const lisas = partesDaFuselagem(k, comCortes, inteira), motores = malhasDosMotores(k, E, comCortes, conta.amparos), outras = malhasDasBandejasEBercos(k, comCortes, conta);
const vol = (m: M) => m.volume(), comum = (a: M, b: M) => k.interferencia(a, b);
const soma = [0, 0, 0], emQual = (id: string, lado: string) => { const a = conta.amparos.find((x) => x.componente === id && x.lado === lado)!, meio = (a.faixa[0] + a.faixa[1]) / 2; return conta.partes.findIndex((p) => meio < p.ate); };
for (const m of outras.malhas) soma[emQual(m.componente, m.lado)] += vol(m.corpo) - comum(m.corpo, inteira) - comum(inteira, m.vazio);
for (const w of motores.paredes) k.escopo((s) => { const aberto = s(inteira.subtract(w.abrir)); soma[emQual(w.componente, w.lado)] += vol(w.batente) - comum(w.batente, aberto) - comum(inteira, w.abrir); });
pecas.forEach((m, i) => {
  const v = conferir(m, { eixo: 0 }).volume, espera = vol(lisas[i].corpo!) + soma[i];
  console.log(`     parte ${i + 1}: ${v.toFixed(0)} mm³ contra ${espera.toFixed(0)} (sem amparo ${vol(lisas[i].corpo!).toFixed(0)})`);
  ok(`parte ${i + 1}: volume da conta à parte até 1 %`, perto(v / espera, 1, 0.01) && Math.abs(soma[i]) > 500, [v, espera]);
  ok(`parte ${i + 1}: volume, massa e malha do recurso são os do STL`, perto(partes[i].volume / v, 1, 1e-4) && perto(partes[i].massa, (v / 1000) * 1.26, 0.01));
});
ok("massa do conjunto conta a placa", perto(A.r.massa, fus.pecas.reduce((s, x) => s + x.massa, 0), 1e-9) && fus.pecas[placa].massa > 10);

// vão livre, no STL
const solidas = pecas.map((m) => k.deMalha(m));
for (const c of CS) for (const l of [lugarDaPose(c.pose), ...(c.espelhar ? [espelharLugar(lugarDaPose(c.pose))] : [])]) {
  const v = desenhado(c.ficha, l).reduce((s, p) => s + solidas.reduce((q, m) => q + comum(p, m), 0), 0);
  ok(`${c.nome}${l.t[2] < 0 ? " (espelho)" : ""}: o componente desenhado cabe no vão`, v < 0.01, v);
}
{
  const w = motores.paredes[0].placa, passos = [0, 0.5, 5, 20, 60, 100, 140, 180];
  const v = passos.map((d) => k.escopo((s) => comum(s(w.translate([d, 0, 0])), solidas[0])));
  ok("a placa encosta no batente e sai por trás da parte 1 sem tocar em nada", v.every((x) => x < 0.01), v);
  ok("e o batente está lá: 1 mm para o nariz ela já bate", k.escopo((s) => comum(s(w.translate([-1, 0, 0])), solidas[0])) > 100);
  // bandeja unida, e não encostada: o fundo dela existe entre a bateria e a pele
  ok("a bandeja existe sob a bateria", voltas(pecas[1], [300, -21, 0]) === 1);
}

// ---------- 1b. onde os vãos e os cortes de fábrica atrapalham ----------
{
  // bateria no fundo do tubo, na altura das nervuras (5 mm junto da pele) e em cima do corte de fábrica, que é em 200;
  // e o fundo do receptor entra 0,8 mm na folga de ar do ESC
  const cs = [comp("bateria", "BATERIA", { x: 205, y: -43 }), comp("esc", "ESC", { x: 480, y: -25 }), comp("rx", "RX", { x: 480, y: -11 })], x = await novo(DOC, cs), p = daFus(x.r);
  pedidosAgora = amparosPedidos([...DOC, ...cs], FICHAS);
  ok("bateria no fundo, ESC e receptor: saem os três", resumoDe(x.r) === "bateria:pronto esc:pronto rx:pronto" && p.pecas.every((y) => !y.erro), p.amparos.map((a) => a.motivo));
  const ms = p.pecas.map((_, i) => doStl(x.g, x.r, i)), cx = ms.map((y) => conferir(y, { eixo: 0 })), cortes = cx.slice(1).map((c) => c.min[0]);
  ok("o corte de fábrica, em 200, sai de cima da bateria (155 a 255) e fica a 17 mm dela", plano.cortes[0] === 200 && cortes.length > 0 && cortes.every((c) => c <= 155 - 17 || c >= 255 + 17), cortes);
  ok("tudo fechado, em 1 pedaço e sem trinca", cx.every((c) => !c.abertas && c.pedacos === 1) && ms.every((y) => trincas(y, 60).ruins === 0));
  // a caixa do componente com a folga (1 mm na bateria, 3 no ESC), escrita à mão: nada da peça dentro dela
  const vazio = (de: V3, ate: V3) => ms.reduce((s, y) => s + k.escopo((q) => comum(q(k.deMalha(y)), q(k.placa(de.map((v, i) => (v + ate[i]) / 2) as V3, de.map((v, i) => ate[i] - v) as V3)))), 0);
  const caixa: [V3, V3] = [[154, -43, -18], [256, -17, 18]], naInteira = k.escopo((q) => comum(inteira, q(k.placa([205, -30, 0], [102, 26, 36]))));
  ok("as nervuras passavam no lugar da bateria", naInteira > 20, naInteira);
  ok("e o vão dela sai limpo, com a folga", vazio(...caixa) < 0.05, vazio(...caixa));
  ok("a folga de ar do ESC também, apesar do fundo do receptor", vazio([452, -25, -15.5], [508, -12, 15.5]) < 0.05, vazio([452, -25, -15.5], [508, -12, 15.5]));
}

// ---------- 2. sem componentes, igual byte a byte ----------
{
  const cru = async (l: Feature[], fs: Ficha[] | undefined, cs: FeatureComponente[] = []) => { const g = new EstruturasGuardadas(), am2 = amparosPedidos([...l, ...cs], fs); g.conferir(l, lidasDe(l), am2); await g.gerar("e"); const r = g.reconferir(am2).estruturas.e; return { r, stl: r.partes.flatMap((p) => p.pecas.map((x) => Buffer.from(g.stl("e", x.copia!)))) }; };
  const l: Feature[] = [AERONAVE, ASA, TUBO, E], a = await cru(l, undefined), b = await cru(l, FICHAS, [comp("bateria", "BATERIA", { x: 300, y: -20 }, { amparo: "nenhum" }), comp("h", "HELICE", { x: -5 }), comp("s", "BATERIA", { x: 200 }, { suprimida: true })]);
  // o caminho de antes, direto nos geradores
  const pa = planejarParte(E, estruturaDaPartePadrao("asa"), formaDaAsa(ASA)), ca = malhaDaAsa(k, pa), feitas = partesDaAsa(k, pa, ca), qs = [1, -1].slice(0, ASA.inteira || ASA.espelhar ? 2 : 1);
  const direto = [...qs.flatMap((s) => feitas.map((c, i) => paraStl(emPe(paraMalha(c.corpo!), 2, pa.partes[i].giro, s < 0)))), ...partesDaFuselagem(k, plano, inteira).map((c, i) => paraStl(emPe(paraMalha(c.corpo!), 0, plano.partes[i].giro, false)))].map((x) => Buffer.from(x));
  const iguais = (x: Buffer[], y: Buffer[]) => x.length === y.length && x.every((v, i) => v.equals(y[i]));
  // a asa com a outra metade sai espelhada; a ordem das cópias não importa aqui
  const chave = (v: Buffer[]) => v.map((x) => x.toString("base64")).sort();
  ok("sem componentes: STL idêntico, byte a byte, ao dos geradores de antes", a.stl.length === direto.length && JSON.stringify(chave(a.stl)) === JSON.stringify(chave(direto)), [a.stl.length, direto.length]);
  ok("componente sem amparo, hélice e suprimido: byte a byte igual a nenhum", iguais(a.stl, b.stl) && b.r.partes.every((p) => !p.amparos.length));
}

// ---------- 3. guarda: o que refaz e o que não refaz ----------
{
  const partesDoc: Feature[] = [AERONAVE, ASA, TUBO, E], solto = comp("solto", "BATERIA", { x: 500 }, { amparo: "nenhum" });
  const cs = [comp("bateria", "BATERIA", { x: 300, y: -20 }), solto], g = new EstruturasGuardadas(), um = await gerar(g, partesDoc, cs);
  ok("primeira vez: gera a asa e a fuselagem, com uma casca inteira", um.refeitas === "asa,fus" && g.inteirasFeitas === 1, [um.refeitas, g.inteirasFeitas]);
  const estados = (l: Feature[], c: FeatureComponente[], fichas = FICHAS) => { const x = g.conferir(l, lidasDe(l), amparosPedidos([...l, ...c], fichas)); return { txt: x.estruturas.e.partes.map((p) => p.estado).join(), corpos: x.corpos.length }; };
  const mexe = (o: Partial<FeatureComponente>) => [{ ...cs[0], ...o }, solto];
  const movida = mexe({ pose: { ...cs[0].pose, x: 310 } });
  ok("mover a bateria: a fuselagem fica desatualizada e some da vista; a asa continua", estados(partesDoc, movida).txt === "pronta,desatualizada" && estados(partesDoc, movida).corpos < estados(partesDoc, cs).corpos);
  ok("voltar atrás traz a malha sem gerar", estados(partesDoc, cs).txt === "pronta,pronta");
  const pesada = copiar(FICHAS); (pesada[2].p as Record<string, unknown>).massa = { v: 999, f: 1, t: "medido" }; pesada[2].modelo = "OUTRO";
  const maior = copiar(FICHAS); (maior[2].p as Record<string, unknown>).comprimento = { v: 110, f: 1, t: "medido" };
  for (const [nome, l, c, f, muda] of [
    ["mover o componente sem amparo", partesDoc, [cs[0], { ...solto, pose: { ...solto.pose, x: 100 } }], FICHAS, false], ["excluir o componente sem amparo", partesDoc, [cs[0]], FICHAS, false],
    ["mudar a massa", partesDoc, mexe({ massa: 500 }), FICHAS, false], ["mudar o nome", partesDoc, mexe({ nome: "Outra" }), FICHAS, false], ["mudar o peso e o modelo da ficha", partesDoc, cs, pesada, false],
    ["trocar a ordem na árvore", partesDoc, [solto, cs[0]], FICHAS, false], ["mover a fuselagem com o componente preso a ela", partesDoc.map((p) => (p.id === "fus" ? { ...p, pose: { x: 50, y: 3, z: 0, giro: 0 } } as Feature : p)), cs, FICHAS, false],
    ["girar", partesDoc, mexe({ pose: { ...cs[0].pose, ry: 5 } }), FICHAS, true], ["trocar a ficha", partesDoc, mexe({ ficha: "ESC" }), FICHAS, true], ["mudar a medida da ficha", partesDoc, cs, maior, true],
    ["desligar o amparo", partesDoc, mexe({ amparo: "nenhum" }), FICHAS, true], ["suprimir", partesDoc, mexe({ suprimida: true }), FICHAS, true], ["excluir", partesDoc, [solto], FICHAS, true], ["espelhar o que está fora do plano", partesDoc, mexe({ espelhar: true, pose: { ...cs[0].pose, z: 2 } }), FICHAS, true],
    ["folga do ajuste", [AERONAVE, ASA, TUBO, linha({ amparos: [{ componente: "bateria", folga: 1.5 }] })], cs, FICHAS, true],
  ] as [string, Feature[], FeatureComponente[], Ficha[], boolean][]) { const x = estados(l, c, f).txt; ok(`${nome}: ${muda ? "desatualiza só a fuselagem" : "não desatualiza nada"}`, x === (muda ? "pronta,desatualizada" : "pronta,pronta"), x); }
  const dois = await gerar(g, partesDoc, movida);
  ok("refaz só a fuselagem, e a casca inteira vem da guarda", dois.refeitas === "fus" && g.inteirasFeitas === 1 && etapas === 4, [dois.refeitas, g.inteirasFeitas, etapas]);
  const doZero = await novo(partesDoc, movida), bytes = (x: EstruturasGuardadas, r: ResultadoEstrutura) => daFus(r).pecas.map((p) => Buffer.from(x.stl("e", p.copia!)).toString("base64")).join();
  ok("com a casca guardada sai o mesmo STL de quem gera do zero", bytes(g, dois.r) === bytes(doZero.g, doZero.r));
  ok("de novo sem mudar nada: não refaz", (await gerar(g, partesDoc, movida)).refeitas === "");
  ok("componente sem amparo: não refaz", (await gerar(g, partesDoc, [movida[0]])).refeitas === "");
  await gerar(g, [AERONAVE, ASA, { ...TUBO, secoes: TUBO.secoes!.map((s) => ({ ...s, altura: 102 })) } as Feature, E], movida);
  ok("mudou a fuselagem: a casca inteira é refeita", g.inteirasFeitas === 2, g.inteirasFeitas);
}

// ---------- 4. falha isolada ----------
{
  const b = comp("bateria", "BATERIA", { x: 300, y: -20 });
  const { g, r } = await novo(DOC, [b, comp("ruim", "SEMFUROS", { x: 60 }), comp("fora", "ESC", { x: 900 }, { em: undefined }), comp("longe", "MOTOR", { x: 470, rz: 40 })]), p = daFus(r);
  ok("os recusados não derrubam a parte nem a bateria", p.estado === "pronta" && p.pecas.every((x) => !x.erro) && resumoDe(r) === "bateria:pronto longe:recusado ruim:recusado", resumoDe(r));
  ok("cada um traz o motivo em português, junto do componente", /^Falta medida com fonte|^A ficha não dá/.test(motivoDe(r, "ruim")) && motivoDe(r, "longe").length > 20, p.amparos);
  ok("quem não está em parte nenhuma também é dito", r.amparosSemParte.length === 1 && r.amparosSemParte[0].componente === "fora" && /não está dentro/.test(r.amparosSemParte[0].motivo!));
  const avisos = avisosDaEstrutura(r).join("\n");
  ok("os motivos chegam aos avisos do recurso", /ruim, sem amparo: /.test(avisos) && /longe, sem amparo: /.test(avisos) && /fora, sem amparo: /.test(avisos), avisos);
  const so = await novo(DOC, [b]), stl = (x: EstruturasGuardadas, y: ResultadoEstrutura) => daFus(y).pecas.map((q) => Buffer.from(x.stl("e", q.copia!)).toString("base64")).join();
  ok("a peça sai igual à de quem só tem a bateria", stl(g, r) === stl(so.g, so.r));

  // bateria atrás da placa na mesma peça impressa: a placa não teria por onde entrar
  const m = comp("motor", "MOTOR", { x: 60 }), c = await novo(DOC, [m, comp("bateria", "BATERIA", { x: 160, y: -20 })]);
  ok("bateria no caminho da placa: recusada com a saída, e o motor fica", resumoDe(c.r) === "bateria:recusado motor:pronto" && /caminho por onde a placa.*Afaste-o do motor pelo menos/.test(motivoDe(c.r, "bateria")), daFus(c.r).amparos);
  const falta = Number(/pelo menos ([\d,]+) mm, para caber um corte/.exec(motivoDe(c.r, "bateria"))?.[1].replace(",", ".")), afastada = await novo(DOC, [m, comp("bateria", "BATERIA", { x: 160 + falta + 0.1, y: -20 })]);
  ok("e afastada quanto a mensagem diz, sai", falta > 30 && falta < 40 && resumoDe(afastada.r) === "bateria:pronto motor:pronto", [falta, daFus(afastada.r).amparos.map((a) => a.motivo)]);
  const semEla = await novo(DOC, [m]);
  ok("e ela deixa de empurrar os cortes", stl(c.g, c.r) === stl(semEla.g, semEla.r));
  // ESC mais atrás: antes também era recusado, e pedia o corte à mão
  const e180 = comp("esc", "ESC", { x: 180, y: -20 }), aMao = (...l: number[]) => [AERONAVE, TUBO, linha({ cortes: l.map((valor, i) => ({ id: i + 1, modo: "mm", valor })) })];
  const junto = await novo(DOC, [m, e180]);
  ok("com lugar entre os dois, o corte automático os separa", resumoDe(junto.r) === "esc:pronto motor:pronto" && daFus(junto.r).amparos.every((a) => a.numero === (a.componente === "motor" ? 1 : 2)) && daFus(junto.r).pecas.every((x) => !x.erro), daFus(junto.r).amparos);
  const preso = await novo(aMao(226, 412), [m, e180]), dica = /corte à mão entre ([\d,]+) mm e ([\d,]+) mm/.exec(motivoDe(preso.r, "esc")), corte = dica ? (Number(dica[1].replace(",", ".")) + Number(dica[2].replace(",", "."))) / 2 : 0;
  const feito = await novo(aMao(corte, 330, 460), [m, e180]);
  ok("corte à mão não muda; o que a mensagem sugere resolve", !!dica && resumoDe(preso.r) === "esc:recusado motor:pronto" && daFus(preso.r).pecas.filter((x) => !x.placa).length === 3 && resumoDe(feito.r) === "esc:pronto motor:pronto" && daFus(feito.r).pecas.every((x) => !x.erro), [motivoDe(preso.r, "esc"), daFus(feito.r).amparos.map((a) => a.motivo)]);
  // o lugar entre os dois tomado pela junta da asa: recusa com a medida
  const doisJuntos = amparosDaAeronave(E, DOC, amparosPedidos([...DOC, m, e180], FICHAS), () => formaDaFuselagem(TUBO)).partes.get("fus")!.amparados, tomado = unirAmparos(k, E, estruturaDaPartePadrao("fus"), { ...plano, evitar: [130] }, inteira, doisJuntos, []);
  ok("sem lugar para o corte automático: recusado, dizendo entre que medidas ele procurou", tomado.prontos.map((x) => x.componente).join() === "motor" && /corte automático não achou lugar entre [\d,]+ mm e [\d,]+ mm do começo/.test(tomado.falhas[0]?.motivo ?? ""), tomado.falhas);
  tomado.corpo?.delete();
  tomado.placas.forEach((x) => x.placa.delete());

  // Amparo que estraga a peça depois de unido. Nenhuma ficha faz isso hoje: a oficina solta um bloco no ar quando ele entra.
  const sabotada = (x: number, cai = false) => async () => {
    const o = await abrirMalha();
    return { ...o, semRestos: (q: M, v?: number) => {
      const l = o.semRestos(q, v);
      return o.escopo((s) => {
        // o miolo do tubo ali só tem material se a bandeja estiver unida
        const sonda = s(o.placa([x, -21, 0], [4, 2, 4]));
        if (conferir(l, { eixo: 0 }).max[0] < 599 || o.interferencia(l, sonda) < 1) return l;
        if (cai) throw new WebAssembly.RuntimeError("memory access out of bounds");
        return o.unir([s(l), s(o.placa([x, 25, 0], [6, 6, 6]))]);
      });
    } } as OficinaMalha;
  };
  const esc = comp("esc", "ESC", { x: 470, y: -20 }), s1 = await novo(DOC, [b, esc], sabotada(300));
  ok("amparo que estraga a peça sai sozinho, e o outro fica", resumoDe(s1.r) === "bateria:recusado esc:pronto" && daFus(s1.r).pecas.every((x) => !x.erro) && /pedaço solto/.test(motivoDe(s1.r, "bateria")), daFus(s1.r));
  const s2 = await novo(DOC, [b, esc], sabotada(300, true));
  ok("pane do motor de malhas ao unir: idem, com a memória refeita", resumoDe(s2.r) === "bateria:recusado esc:pronto" && daFus(s2.r).estado === "pronta" && daFus(s2.r).pecas.length === 3 && daFus(s2.r).pecas.every((x) => !x.erro), daFus(s2.r));
  // defeito que não é do amparo: o corte cai onde a pele inclina demais, na mesma peça da bateria
  const garrafa = { ...TUBO, secoes: ([[0, 100], [600, 100], [640, 40], [800, 40]] as const).map(([x, d], i) => ({ id: i + 1, x, altura: d, largura: d, centroY: 0, canto: 0 })) } as Feature;
  const s3 = await novo([AERONAVE, garrafa, linha({ cortes: [200, 400, 620].map((valor, i) => ({ id: i + 1, modo: "mm", valor })) })], [comp("bateria", "BATERIA", { x: 500, y: -20 })]);
  ok("peça que já era ruim por causa do corte: o erro é dela, e o amparo não leva a culpa", resumoDe(s3.r) === "bateria:pronto" && daFus(s3.r).amparos[0].numero === 3 && /inclina/.test(daFus(s3.r).pecas[2].erro ?? "") && !daFus(s3.r).pecas[0].erro, daFus(s3.r));
}

// ---------- 4b. motor a 60 com a bateria logo atrás, na mesma peça se o corte não procurasse lugar ----------
{
  const CONE = { ...TUBO, secoes: [100, 60].map((d, i) => ({ id: i + 1, x: 600 * i, altura: d, largura: d, centroY: 0, canto: 0 })) } as unknown as FeatureFuselagem;
  const nariz = comp("motor", "MOTOR", { x: 60, ry: 180 }), bat = comp("bateria", "BATERIA", { x: 160, y: -20 });
  const casos: [string, FeatureFuselagem, string, FeatureComponente[]][] = [
    ["tubo na P1S", TUBO, "bbl-p1s", [nariz, bat]], ["tubo na Kobra 3", TUBO, "acu-k3", [nariz, bat]], ["cone na P1S", CONE, "bbl-p1s", [nariz, bat]], ["cone na Kobra 3", CONE, "acu-k3", [nariz, bat]],
    ["dois motores no tubo", TUBO, "bbl-p1s", [comp("motor", "MOTOR", { x: 60 }), comp("outro", "MOTOR", { x: 150 })]],
  ];
  for (const [nome, f, imp, cs] of casos) {
    const e = estrutura({ impressora: imp }), l: Feature[] = [AERONAVE, f, e], { g, r } = await novo(l, cs), p = daFus(r);
    ok(`${nome}: os dois saem prontos, em peças diferentes`, p.amparos.length === 2 && p.amparos.every((a) => a.estado === "pronto") && p.amparos[0].numero !== p.amparos[1].numero && p.pecas.every((x) => !x.erro), p.amparos);
    pedidosAgora = amparosPedidos([...l, ...cs], FICHAS);
    const am = amparosDaAeronave(e, l, pedidosAgora, () => formaDaFuselagem(f)).partes.get("fus")!.amparados, linhaP = estruturaDaPartePadrao("fus"), pl = planoDe(e, f), q = planejarAmparos(e, linhaP, pl, am), ms = malhasDosMotores(k, e, { ...pl, cortes: q.cortes, partes: q.partes }, q.amparos);
    for (const w of ms.paredes) k.escopo((s) => {
      s(w.placa); s(w.batente); s(w.abrir);
      const numero = p.amparos.find((a) => a.componente === w.componente)!.numero!, stl = doStl(g, r, p.pecas.findIndex((x) => !x.placa && x.numero === numero)), c = conferir(stl, { eixo: 0 }), peca = s(k.deMalha(stl)), x0 = conferir(w.placa, { eixo: 0 }).min[0];
      ok(`${nome}: a peça de ${w.nome}, no STL, tem 1 pedaço e zero aresta aberta`, c.pedacos === 1 && c.abertas === 0, c);
      // o que a placa varre, do lugar dela até sair inteira
      const varrido = s(k.wasm.Manifold.hull([s(w.placa.translate([0.05, 0, 0])), s(w.placa.translate([c.max[0] + 1 - x0, 0, 0]))]));
      ok(`${nome}: a placa de ${w.nome} entra por trás sem tocar em nada`, comum(varrido, peca) < 0.01, comum(varrido, peca));
    });
  }
}

// ---------- 5. em que parte, espelho, asa e treliça ----------
{
  const lugarNa = (cs: FeatureComponente[], partes: Feature[], e = E) => amparosDaAeronave(e, partes, amparosPedidos([...partes, e, ...cs], FICHAS), (id) => { const f = partes.find((p) => p.id === id); return f?.tipo === "asa" ? formaDaAsa(f) : f?.tipo === "fuselagem" ? formaDaFuselagem(f) : null; });
  const deLado = { ...TUBO, pose: { x: 100, y: 0, z: 200, giro: 0 }, espelhar: true } as Feature, r1 = lugarNa([comp("b", "BATERIA", { x: 400, z: 200, y: -20 }, { em: undefined })], [AERONAVE, deLado]);
  ok("sem parte escolhida: entra na que contém o assento, na posição dela", JSON.stringify(r1.partes.get("fus")?.amparados[0]?.lugar.t) === "[300,-20,0]", r1.partes.get("fus")?.amparados[0]?.lugar);
  const r2 = lugarNa([comp("b", "BATERIA", { x: 400, z: -200, y: -20 }, { em: undefined })], [AERONAVE, deLado]);
  ok("na cópia do outro lado: vale o lugar igual da parte de cá", JSON.stringify(r2.partes.get("fus")?.amparados.map((a) => a.lugar.t)) === "[[300,-20,0]]", r2);
  const r3 = lugarNa([comp("b", "BATERIA", { x: 300, y: -20 }, { espelhar: true })], [AERONAVE, deLado]);
  ok("componente e parte espelhados: um amparo só, que a cópia da peça já leva", r3.partes.get("fus")?.amparados.length === 1 && !r3.semParte.length, r3);
  const r4 = lugarNa([comp("s", "SERVO", { x: 40, y: 0, z: 100 }, { em: "asa" })], [AERONAVE, ASA, TUBO]);
  ok("na asa: recusado com o motivo, sem entrar na chave dela", /asa ainda não/.test(r4.partes.get("asa")?.recusados[0]?.motivo ?? "") && !r4.partes.get("asa")!.amparados.length);
  const r5 = lugarNa([comp("m", "BATERIA", { x: 300 }, { amparo: "nenhum" }), comp("b", "RX", { x: 5, y: 30 }, { em: undefined, montadoEm: "m" })], [AERONAVE, TUBO]);
  ok("montado noutro: acompanha quem o carrega, mesmo sem amparo nele", r5.partes.get("fus")?.amparados.length === 1 && perto(r5.partes.get("fus")!.amparados[0].lugar.t[0], 305, 1e-9), r5);
  ok("ajuste suprimido só de um lado: tira só aquele", (() => { const x = lugarNa([comp("s", "SERVO", { x: 300, z: 20 }, { espelhar: true })], [AERONAVE, TUBO], linha({ amparos: [{ componente: "s", lado: -1, suprimido: true }] })); return x.partes.get("fus")!.amparados.map((a) => a.lado).join() === "original"; })());

  const t = await novo([AERONAVE, TUBO, estrutura({ tipoEstrutura: "trelica" })], [comp("bateria", "BATERIA", { x: 300, y: -20 })]);
  ok("treliça na fuselagem: recusada com motivo, sem peça errada", daFus(t.r).estado === "falhou" && /Treliça.*ainda não é gerada/.test(daFus(t.r).motivo!) && !daFus(t.r).pecas.length);
  const u = unirAmparos(k, E, estruturaDaPartePadrao("fus"), { ...plano, tipo: "trelica" }, inteira, am, []);
  ok("e, no dia em que a malha dela existir, o amparo é recusado até alguém refazer os quadros", u.corpo === null && u.falhas.length === am.length && /casca/.test(u.falhas[0].motivo) && u.plano.cortes === plano.cortes);

  const lido = validarDocumento({ ...documentoVazio(), features: copiar([AERONAVE, TUBO, linha({ amparos: [{ componente: "b", folga: "x", ligar: "nada", fixacao: "cinta", suprimido: 1 }, { folga: 2 }, 7] as never })]) }), l = lido.features.find((f): f is FeatureEstrutura => f.tipo === "estrutura")!;
  ok("ajustes lidos do arquivo: o torto sai, o resto fica", JSON.stringify(l.partes[0].amparos) === JSON.stringify([{ componente: "b", fixacao: "cinta", suprimido: false }]), l.partes[0].amparos);
}

// ---------- 6. cliente e Worker: mexer no componente não reconstrói a peça ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
const require = modulo.createRequire(import.meta.url);
(modulo as any).registerHooks({
  resolve(e: string, c: unknown, proximo: (e: string, c: unknown) => unknown) {
    if (!e.endsWith("?url")) return proximo(e, c);
    const nome = e.slice(0, -4), direto = join(process.cwd(), "node_modules", nome);
    return { url: `data:text/javascript,export default ${encodeURIComponent(JSON.stringify(existsSync(direto) ? direto : require.resolve(nome)))}`, format: "module", shortCircuit: true };
  },
});
const mandadas: any[] = [];
let naInterface: { onmessage?: (e: unknown) => void };
const noWorker: any = { __proto__: globalThis, addEventListener() {}, postMessage: (m: unknown, transfer: ArrayBuffer[] = []) => { const data = structuredClone(m, { transfer }); setImmediate(() => naInterface.onmessage?.({ data })); } };
(globalThis as any).self = noWorker;
(globalThis as any).Worker = class { constructor() { naInterface = this as any; } postMessage(m: unknown) { mandadas.push(m); const data = structuredClone(m); setImmediate(() => noWorker.onmessage({ data })); } };
{
  const { ClienteKernel } = await import("../src/kernel/cliente");
  let chegou: (r: ResultadoRegeneracao) => void = () => {};
  const cliente = new ClienteKernel((r) => chegou(r));
  await import("../src/kernel/worker");
  await cliente.pronto;
  const l: Feature[] = [AERONAVE, TUBO, E], b = comp("bateria", "BATERIA", { x: 300, y: -20 }), h = comp("h", "HELICE", { x: -5 }), movida = { ...b, pose: { ...b.pose, x: 305 } };
  const reconstruir = (cs: FeatureComponente[], fichas: Ficha[] | undefined = FICHAS, partes = l) => new Promise<ResultadoRegeneracao>((ok2) => { chegou = ok2; cliente.regenerar(copiar([...partes, ...cs]), false, undefined, fichas); });
  /** o que a interface usa, sem os tempos */
  const conteudo = (r: ResultadoRegeneracao) => JSON.stringify({ ...r, previaRemovido: 0, tempos: 0, etapas: 0, partes: 0 }, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v as Float32Array) : v));
  const tipos = () => { const t = mandadas.map((m) => m.tipo).join(); mandadas.length = 0; return t; };
  await reconstruir([b, h]);
  mandadas.length = 0;
  await cliente.gerarEstrutura("e");
  const pronta = await reconstruir([b, h]);
  ok("cliente: com as fichas, a estrutura sai com o amparo", pronta.estruturas!.e.estado === "pronta" && pronta.estruturas!.e.partes[0].amparos[0]?.estado === "pronto" && tipos() === "gerarEstrutura,regenerar");
  await reconstruir([b, { ...h, pose: { ...h.pose, x: -9 } }]); await reconstruir([{ ...b, massa: 300 }]);
  ok("cliente: hélice, peso e componente sem amparo não mandam nada ao Worker", tipos() === "");
  const mexida = await reconstruir([movida]);
  ok("cliente: mover o amparado só confere a estrutura", tipos() === "reconferir" && mexida.estruturas!.e.estado !== "pronta" && !mexida.corpos!.some((c) => c.malha) && mexida.topologia!.faces.length === pronta.topologia!.faces.length && (mexida.avisos ?? []).some((a) => /^Mudou depois de gerada/.test(a.mensagem)));
  const volta = await reconstruir([b]);
  ok("cliente: de volta ao lugar, a estrutura reaparece sem gerar, igual à de antes", tipos() === "reconferir" && conteudo(volta) === conteudo(pronta));
  await reconstruir([movida]);
  await cliente.gerarEstrutura("e");
  const leve = await (async () => { await reconstruir([movida]); await reconstruir([b]); return reconstruir([movida]); })();
  tipos();
  await cliente.componente("k", l); // esquece a última: força a reconstrução inteira
  tipos();
  const inteiraDeNovo = await reconstruir([movida]);
  ok("cliente: o caminho leve entrega o mesmo resultado da reconstrução inteira", tipos() === "regenerar" && conteudo(leve) === conteudo(inteiraDeNovo) && leve.estruturas!.e.estado === "pronta");
  // vários toques com a reconstrução em voo: só o último vale
  const fim = new Promise<ResultadoRegeneracao>((ok2) => { chegou = ok2; });
  for (const x of [301, 302, 305]) cliente.regenerar(copiar([...l, { ...b, pose: { ...b.pose, x } }]), false, undefined, FICHAS);
  ok("cliente: três toques seguidos terminam no último", (await fim).estruturas!.e.estado === "pronta" && /reconferir/.test(tipos()));
  mandadas.length = 0;
  const calado = await new Promise<ResultadoRegeneracao>((ok2) => { chegou = ok2; cliente.regenerar(copiar([...l, movida])); });
  ok("cliente: quem não passa as fichas (a tela de hoje) não tem amparo nenhum", !calado.estruturas!.e.partes[0].amparos.length && !JSON.stringify(mandadas).includes("bateria"));
}

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
