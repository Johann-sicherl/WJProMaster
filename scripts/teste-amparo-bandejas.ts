// Componentes B10b: malhas das bandejas, do receptor e do berço de servo na fuselagem (src/aeronave/estrutura/amparo). Em Node.
// Esperado independente do motor: o volume vem de uma integral escrita à mão, a interferência usa o componente DESENHADO
// (e não as caixas do plano) e os furos são achados por ângulo sólido. A fuselagem é um cilindro de Ø100, parede de 0,9.
// As fichas de medidas redondas são FICTÍCIAS, só deste teste; as reais passam no fim.
import { readFileSync } from "node:fs";
import { cintas, malhaDaBandeja, malhasDasBandejasEBercos, type MalhasDosAmparos } from "../src/aeronave/estrutura/amparo/bandejas";
import { prepararFuselagem, type MalhaDoAmparo } from "../src/aeronave/estrutura/amparo/pernas";
import { planejarAmparos } from "../src/aeronave/estrutura/amparo/plano";
import { malhaDoBercoDeServo } from "../src/aeronave/estrutura/amparo/servo";
import type { AjusteAmparo, ComponenteAmparado, PlanoDoAmparo, PlanoDosAmparos } from "../src/aeronave/estrutura/amparo/tipos";
import { naMesa } from "../src/aeronave/estrutura/cortes";
import { formaDaAsa, formaDaFuselagem, type Forma } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha, conferir, lerStl, paraMalha, paraStl, type M, type Malha } from "../src/aeronave/estrutura/malha";
import { partesDaFuselagem } from "../src/aeronave/estrutura/partes";
import { planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import type { Caverna } from "../src/aeronave/estrutura/posicoes";
import { ErroEstrutura, espacoUtil, estruturaDaPartePadrao, impressora } from "../src/aeronave/estrutura/regras";
import type { EstruturaDaParte, TipoEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { fazerId } from "../src/componentes/base";
import { gerarBateria } from "../src/componentes/geradores/bateria";
import { gerarEsc } from "../src/componentes/geradores/esc";
import { gerarMotorEletrico } from "../src/componentes/geradores/motorEletrico";
import { gerarReceptor } from "../src/componentes/geradores/receptor";
import { gerarServo } from "../src/componentes/geradores/servo";
import { girar, lugarDaPose, type Lugar, type PoseLivre } from "../src/componentes/lugar";
import { malhaDaPrimitiva } from "../src/componentes/malha";
import { ehReceita, type Gerador } from "../src/componentes/receita";
import type { ArquivoDaBase, Categoria, Furo, Registro, V3 } from "../src/componentes/tipos";
import type { ParamAsa } from "../src/model";
import { MAQUINAS } from "../src/slicer/perfis";

let falhas = 0;
function ok(nome: string, cond: boolean, det: unknown = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det !== "" && !cond ? ` (${JSON.stringify(det)})` : ""}`);
}
const perto = (a: number, b: number, t = 0.02) => Math.abs(a - b) <= t;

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
interface Opcoes { tipo?: TipoEstrutura; impressora?: string; ajustes?: AjusteAmparo[]; mudar?(p: PlanoDaParte): void }
interface Feito { plano: PlanoDaParte; r: PlanoDosAmparos; m: MalhasDosAmparos; l: ComponenteAmparado[] }
const TUBO = cilindro(600), k = await abrirMalha();
function fazer(f: Forma, l: ComponenteAmparado[], o: Opcoes = {}): Feito {
  const g = { ...G, tipoEstrutura: o.tipo ?? "casca", impressora: o.impressora ?? G.impressora }, p: EstruturaDaParte = estruturaDaPartePadrao("f"), plano = planejarParte(g, p, f);
  o.mudar?.(plano);
  const r = planejarAmparos(g, p, plano, l, o.ajustes);
  return { plano, r, m: malhasDasBandejasEBercos(k, plano, r), l };
}

// ------------------------------------------------ medidas independentes do motor
/** Voltas da malha em torno do ponto (ângulo sólido ÷ 4π): 1 dentro, 0 fora, −1 se estivesse do avesso. */
function voltas({ pos, tri }: Malha, p: V3): number {
  let s = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((e) => pos[3 * tri[i + j] + e] - p[e]) as V3), [x, y, z] = [a, b, c].map((v) => Math.hypot(...v));
    const d = (u: V3, v: V3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], det = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    s += 2 * Math.atan2(det, x * y * z + d(a, b) * z + d(b, c) * x + d(c, a) * y);
  }
  return Math.round(s / (4 * Math.PI));
}
/** O componente desenhado, fios e antena também, andado `anda` na direção de saída: volume em comum com o amparo. */
function toca(m: M, c: ComponenteAmparado, a: PlanoDoAmparo, anda = 0): number {
  const x = GERADOR[c.ficha.categoria]!(c.ficha), s = girar(a.lugar, c.apoio.acesso.direcao), { r, t } = a.lugar;
  if (!ehReceita(x)) throw new Error("sem receita");
  return x.pecas.reduce((v, q) => v + k.escopo((g) => {
    const p = g(k.deMalha(malhaDaPrimitiva(q.p))), noLugar = g(p.transform([...[0, 1, 2].flatMap((j) => [r[0][j], r[1][j], r[2][j], 0]), ...t.map((y, i) => y + s[i] * anda), 1] as Parameters<M["transform"]>[0]));
    return k.interferencia(m, noLugar);
  }), 0);
}
/** Distância do eixo da fuselagem: o que passa de 50 está fora da pele. */
const raio = (m: Malha) => { let r = 0; for (let i = 0; i < m.pos.length; i += 3) r = Math.max(r, Math.hypot(m.pos[i + 1], m.pos[i + 2])); return r; };

/** O que vale para toda malha de amparo; devolve a malha para as contas de cada caso. */
function geral(nome: string, x: Feito, i = 0): { m: MalhaDoAmparo; malha: Malha; a: PlanoDoAmparo } {
  if (x.r.falhas.length + x.m.falhas.length || !x.m.malhas[i]) { ok(`${nome}: gerado`, false, [...x.r.falhas, ...x.m.falhas].map((f) => f.motivo)); process.exit(1); }
  const m = x.m.malhas[i], a = x.r.amparos.find((y) => y.componente === m.componente && y.lado === m.lado)!, comp = x.l.find((y) => y.componente === m.componente && y.lado === m.lado)!;
  // no STL relido, como vai para o fatiador
  const malha = lerStl(paraStl(m.corpo)), c = conferir(malha, { eixo: 0 });
  ok(`${nome}: 1 pedaço, fechada, volume positivo`, c.abertas === 0 && c.pedacos === 1 && c.volume > 0, c);
  const tri = paraMalha(m.corpo);
  let detalhe = "";
  // ponto a 0,01 mm de cada triângulo grande, dos dois lados: dentro dá 1 e fora dá 0
  let avesso = 0, vistos = 0;
  for (let t = 0; t < tri.tri.length; t += 3) {
    const [p, q, s] = [0, 1, 2].map((j) => [0, 1, 2].map((w) => tri.pos[3 * tri.tri[t + j] + w]) as V3), u = q.map((v, j) => v - p[j]), w = s.map((v, j) => v - p[j]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    if (l < 4) continue;
    const meio = (z: number) => p.map((v, j) => (v + q[j] + s[j]) / 3 + (z * n[j]) / l) as V3;
    vistos++;
    if (voltas(tri, meio(-0.01)) !== 1 || voltas(tri, meio(0.01)) !== 0) { avesso++; detalhe ||= JSON.stringify([p, q, s]); }
  }
  ok(`${nome}: nenhum triângulo invertido`, avesso === 0 && vistos > 20, { avesso, vistos, detalhe });
  ok(`${nome}: não toca no componente desenhado`, toca(m.corpo, comp, a) < 0.01, toca(m.corpo, comp, a));
  const curso = comp.apoio.acesso.curso, passos = [0.02, 0.1, 0.25, 0.5, 0.75, 1].map((f) => toca(m.corpo, comp, a, f * curso));
  ok(`${nome}: caminho de retirada livre`, passos.every((v) => v < 0.01), passos);
  return { m, malha, a };
}
/** Integral à mão: comprimento em X do material em cada (y, z), por pontos médios. Simétrica em Z. */
function integral(y0: number, y1: number, compr: (y: number, z: number) => number, dy = 0.02, dz = 0.05): number {
  let v = 0;
  const ny = Math.round((y1 - y0) / dy);
  for (let i = 0; i < ny; i++) { const y = y0 + ((i + 0.5) * (y1 - y0)) / ny, zm = Math.sqrt(Math.max(0, 2500 - y * y)), nz = Math.max(1, Math.ceil(zm / dz)), h = zm / nz; for (let j = 0; j < nz; j++) v += 2 * compr(y, (j + 0.5) * h) * h * ((y1 - y0) / ny); }
  return v;
}
const volume = (nome: string, m: MalhaDoAmparo, esperado: number) => { const v = conferir(m.corpo, { eixo: 0 }).volume, e = v / esperado - 1; ok(`${nome}: ${v.toFixed(0)} mm³ contra ${esperado.toFixed(0)} à mão (${(100 * e).toFixed(2)} %)`, Math.abs(e) < 0.01); };
/** Furos: vazios até a parede deles, com material em volta, nos pontos e no diâmetro dados à mão. */
function furos(nome: string, m: Malha, pontos: V3[], d: number, eixo: V3, prof: [number, number]) {
  const outros = [0, 1, 2].filter((i) => Math.abs(eixo[i]) < 0.5), anel = (p: V3, r: number, s: number) => Array.from({ length: 8 }, (_, i) => { const q = p.map((v, j) => v + s * eixo[j]) as V3, t = (i * Math.PI) / 4 + 0.2; q[outros[0]] += r * Math.cos(t); q[outros[1]] += r * Math.sin(t); return voltas(m, q); });
  const alturas = [prof[0] + 0.2, (prof[0] + prof[1]) / 2, prof[1] - 0.2];
  ok(`${nome}: ${pontos.length} furos de Ø${d} no lugar, com 0,85 mm em volta`, pontos.every((p) => alturas.every((s) => anel(p, d / 2 - 0.05, s).every((v) => v === 0) && anel(p, d / 2 + 0.05, s).every((v) => v === 1) && anel(p, d / 2 + 0.85, s).every((v) => v === 1))));
}
const RAIZ = Math.hypot(1, 1.4);

console.log("--- bandeja de bateria");
{
  // assento em y = −30; fundo de 1,8; meia largura 17 + 1 + 0,9 = 18,9; de 320 ± 51,9: 268,1 a 371,9. Batente de 10 no nariz.
  // rampa 1,4 a partir do topo do batente: em `s` abaixo do assento, começa em 268,1 − 1,4·(s + 10)
  const x = fazer(TUBO, [comp("bateria", BATERIA, pose({ x: 320, y: -30 }))]), { m, malha } = geral("bateria", x);
  // cintas de 20 + 1, a 1/4 e 3/4 do comprimento: 295 e 345. O rasgo tira 0,9 mm de cada beirada e abre 3 mm sob o fundo
  ok("bateria: duas cintas, em 1/4 e 3/4", JSON.stringify(cintas([270, 370])) === JSON.stringify([{ em: 295, largura: 21 }, { em: 345, largura: 21 }]));
  volume("bateria", m, integral(-50, -20, (y, z) => {
    const s = -30 - y, xr = 268.1 - 1.4 * (s + 10), beira = z > 18;
    if (z > 18.9) return 0;
    if (s < 0) return 269 - xr + (s > -3 ? (beira ? 371.9 - 269 - 42 : 0.9) : 0);
    if (s < 1.8) return 371.9 - xr - (beira ? 42 : 0);
    return beira ? 371.9 - xr - (s < 4.8 ? 42 : 0) : 1.8 * RAIZ;
  }));
  const em = (p: V3) => voltas(malha, p);
  ok("bateria: rasgo das cintas de lado a lado, nas beiradas e por baixo", [295, 345].every((c) => [-10, 0, 10].every((d) => [18.45, -18.45].every((z) => [-29, -31, -33, -34.7].every((y) => em([c + d, y, z]) === 0)) && em([c + d, -31, 0]) === 1)) && [18.45, -18.45].every((z) => em([320, -31, z]) === 1 && em([295, -35.2, z]) === 1));
  ok("bateria: batente de 10 mm na frente, na largura toda", [-18, 0, 18].every((z) => em([268.5, -20.1, z]) === 1 && em([268.5, -19.9, z]) === 0 && em([269.1, -25, z]) === 0));
  ok("bateria: não passa da pele de fora e entra na parede", raio(malha) <= 50 + 1e-3 && raio(malha) > 49.9, raio(malha));
  ok("bateria: a perna encosta na pele em toda a linha", [270, 295, 320, 345, 371].every((c) => [18.45, -18.45].every((z) => em([c, -Math.sqrt(49.5 ** 2 - z * z), z]) === 1)));
  ok("bateria: sem aviso de rampa curta nem de cinta", !m.avisos.some((t) => /rampa|cinta/.test(t)), m.avisos);

  const v = fazer(TUBO, [comp("bateria", BATERIA, pose({ x: 320, y: -30, ry: 180 }))]), y = geral("bateria com os cabos para o nariz", v);
  // cabo no meio da altura: 12,5 − 2,04 de raio − 1 = 9,46 acima do assento; o batente de 10 só perde a ponta
  ok("bateria com os cabos para o nariz: batente fica, com rasgo e aviso", voltas(y.malha, [268.5, -20.2, 18]) === 1 && voltas(y.malha, [268.5, -20.2, 0]) === 0 && voltas(y.malha, [268.5, -20.8, 0]) === 1 && y.m.avisos.some((t) => /lado do batente/.test(t)), y.m.avisos);
  geral("bateria atravessada", fazer(TUBO, [comp("b", com(BATERIA, { comprimento: 60 }), pose({ x: 320, y: -30, ry: 90 }))]));
  geral("bateria torta (7° e 4°)", fazer(TUBO, [comp("b", BATERIA, pose({ x: 320, y: -25, ry: 7, rz: 4 }))]));
  geral("bateria com a bandeja atrás", fazer(TUBO, [comp("b", com(BATERIA, { comprimento: 50 }), pose({ x: 300, rz: 90 }))]));
  // a 300, há 248,1 − 217 = 31,1 mm até o encaixe do corte de 200; a rampa pede 1,4 · (1,8 + 30,2…) e encurta
  const curta = geral("bateria no meio, perto do corte", fazer(TUBO, [comp("b", BATERIA, pose({ x: 300 }))]));
  ok("rampa sem lugar: encurta até o encaixe do corte e avisa", conferir(curta.m.corpo, { eixo: 0 }).min[0] >= 217 - 1e-3 && curta.m.avisos.some((t) => /31,1 mm até o encaixe do corte.*suporte/.test(t)) && !curta.m.avisos.some((t) => /cinta/.test(t)), curta.m.avisos);
  // assento em −47: 49,1 − 47 − 1,8 = 0,3 mm até a pele no meio
  const rente = fazer(TUBO, [comp("b", com(BATERIA, { largura: 12, altura: 12 }), pose({ x: 320, y: -46 }))]);
  ok("bateria rente à pele: avisa que a cinta não passa", geral("bateria rente à pele", rente).m.avisos.some((t) => /não há os 3 mm da cinta/.test(t)));
}

console.log("--- bandeja de ESC");
{
  // assento em −35; vão de 3 e fundo de 1,8. Meias medidas 25 + 3,9 = 28,9 e 12,5 + 3,9 = 16,4. Nervuras de 1,8 em 0 e ± 0,7 · 12,5
  const { m, malha } = geral("ESC", fazer(TUBO, [comp("esc", ESC, pose({ x: 300, y: -35 }))]));
  // fio dos dois lados: raio 0,6 · 0,13 · 25 = 1,95; rasgo de (15 + 3,9)/2 + 1 = 10,45, a partir de 24 do meio
  volume("ESC", m, integral(-50, -32.5, (y, z) => {
    const s = -35 - y, a = 271.1, b = 328.9, xr = a - 1.4 * (s - 3), lado = z > 15.5;
    if (z > 16.4) return 0;
    // acima do fundo: a ponta de cada parede sobe em rampa a partir dele
    if (s < 3) return lado ? b - (a + 1.4 * (3 - s)) - 13 : s > 0 && (z < 0.9 || Math.abs(z - 8.75) < 0.9) ? 324 - Math.max(276, a + 1.4 * (3 - s)) : 0;
    if (s < 4.8) return b - xr - (lado ? 13 : 0);
    return lado ? b - xr - (s < 7.8 ? 13 : 0) : 1.8 * RAIZ;
  }));
  const em = (p: V3) => voltas(malha, p), livre = (z: number) => Array.from({ length: 60 }, (_, i) => em([270.5 + i, -36.5, z])).every((v) => v === 0);
  ok("ESC: o ar passa por baixo de ponta a ponta, entre as nervuras", [4, -4, 12, -12].every(livre));
  ok("ESC: apoiado nas três nervuras", [0, 8.75, -8.75].every((z) => em([300, -35.1, z]) === 1));
  // furação fictícia: colunas do fundo ao assento
  const parafuso = [[-20, -9], [20, -9], [-20, 9], [20, 9]].map(([a, z]): Furo => ({ x: a, y: 0, z, d: 2.2, uso: "fixacao" })), p = geral("ESC com parafuso", fazer(TUBO, [comp("esc", { ...ESC, furos: { v: parafuso, f: 1, t: "medido" } }, pose({ x: 300, y: -35 }))], { ajustes: [{ componente: "esc", fixacao: "parafuso" }] }));
  furos("ESC com parafuso", p.malha, parafuso.map((f): V3 => [300 + f.x, -35, f.z]), 2.2, [0, -1, 0], [0, 4.8]);
}

console.log("--- apoio de receptor");
{
  // assento em −35, fundo de 1,8; 20 + 1,9 = 21,9 por 12,5 + 1,9 = 14,4; borda de 3 (= 12 ÷ 4). Conectores na ponta de trás
  const { m, malha } = geral("receptor", fazer(TUBO, [comp("rx", RECEPTOR, pose({ x: 320, y: -35 }))]));
  volume("receptor", m, integral(-50, -32, (y, z) => {
    const s = -35 - y, a = 298.1, b = 341.9, xr = a - 1.4 * (s + 3), beira = z > 13.5;
    if (z > 14.4) return 0;
    // antena no meio da frente: Ø1,2 + 1 de cada lado = 1,6. Atrás, os conectores (25 de largura) levam a borda
    if (s < 0) return (z < 1.6 ? 0 : a + 0.9 - xr) + (beira ? b - a - 0.9 - 13 : z > 12.5 ? 0.9 : 0);
    if (s < 1.8) return b - xr - (beira ? 13 : 0);
    return beira ? b - xr - (s < 4.8 ? 13 : 0) : 1.8 * RAIZ;
  }));
  ok("receptor: borda baixa, com saída para a antena na frente e os conectores atrás", voltas(malha, [298.5, -34, 5]) === 1 && voltas(malha, [298.5, -34, 0]) === 0 && voltas(malha, [341.5, -34, 0]) === 0 && voltas(malha, [310, -34, 14]) === 1);
  for (const lado of ["lateral", "cima"]) geral(`receptor com conectores: ${lado}`, fazer(TUBO, [comp("rx", com(RECEPTOR, { ladoConectores: lado }), pose({ x: 320, y: -35 }))]));
}

console.log("--- berço de servo");
{
  // assento em y = 27, berço de 6; de 71,8 a 128,2 por ± 11,2; vão do corpo ± 20,3 por ± 10,3. Pernas para os dois lados:
  // as rampas se encontram no meio da frente, em 71,8 − 1,4·|z|. Para o lado, almas de 0,9 e placa de 1,8
  const x = fazer(TUBO, [comp("servo", SERVO, pose({ x: 100 }))]), { m, malha } = geral("servo", x), PONTOS = [-24.5, 24.5].flatMap((a) => [-5, 5].map((z): V3 => [100 + a, 27, z]));
  // canal do fio: 2 de fundo; largura 7 (0,35 · 20) desce até sobrar 0,9 do furo: √(2,2² + (5 − w/2)²) ≥ 2,9 → w ≤ 6,2 → 6
  volume("servo", m, integral(21, 27, (y, z) => {
    const xr = 71.8 - 1.4 * z;
    if (z < 11.2) return 128.2 - xr - (z < 10.3 ? 40.6 : 0);
    return y < 21.9 || y > 26.1 ? 128.2 - xr : 1.8 * RAIZ;
  }) - 4 * Math.PI * 4 * 6 - 2 * 6 * 6);
  furos("servo", malha, PONTOS, 4, [0, -1, 0], [0, 6]);
  ok("servo: canal do fio do lado do eixo, em toda a altura", [21.1, 24, 26.9].every((y) => voltas(malha, [121.5, y, 0]) === 0 && voltas(malha, [122.6, y, 0]) === 1 && voltas(malha, [78.5, y, 0]) === 1));
  ok("servo: as duas pernas encostam na pele em toda a linha", [73, 100, 127].every((c) => [21.45, 26.55].every((y) => [1, -1].every((s) => voltas(malha, [c, y, s * Math.sqrt(49.5 ** 2 - y * y)]) === 1))));
  const guia = geral("servo com o furo guia", fazer(TUBO, [comp("servo", SERVO, pose({ x: 100 }))], { ajustes: [{ componente: "servo", furo: 2.2 }] }));
  furos("servo com o furo guia", guia.malha, PONTOS, 2.2, [0, -1, 0], [0, 6]);
  const ins = geral("servo com inserto", fazer(TUBO, [comp("servo", SERVO, pose({ x: 100 }))], { ajustes: [{ componente: "servo", fixacao: "inserto", inserto: { diametro: 4.2, profundidade: 5 } }] }));
  ok("inserto: furo cego de 5 mm", PONTOS.every(([a, , z]) => voltas(ins.malha, [a, 22.05, z]) === 0 && voltas(ins.malha, [a, 21.95, z]) === 1));

  // rasgo aberto: furo a 25,5 com Ø4,4 chega a 27,7 numa aba que acaba em 27; a base vai só até 28,2
  const rasgo = com(SERVO, { furosEntreX: 51, furoDiametro: 4.4 }), a = geral("servo de rasgo aberto", fazer(TUBO, [comp("servo", rasgo, pose({ x: 100 }))]));
  furos("servo de rasgo aberto", a.malha, [-25.5, 25.5].flatMap((c) => [-5, 5].map((z): V3 => [100 + c, 27, z])), 4.4, [0, -1, 0], [0, 6]);

  // de cabeça para baixo, de lado, com a perna por baixo e o pequeno, de um furo por aba
  for (const [n, p] of [["de cabeça para baixo", { rx: 180 }], ["de lado", { rx: 90 }], ["com a perna por baixo", { y: -40 }]] as [string, Partial<PoseLivre>][]) geral(`servo ${n}`, fazer(TUBO, [comp("servo", SERVO, pose({ x: 100, ...p }))]));
  // MICRO é deitado (forma "asa"); a aba tem a folga de 0,3 do plano, e o montante começa abaixo dela
  for (const [n, r, de] of [["servo pequeno", com(MICRO, {}, "padrao"), 0], ["servo pequeno deitado", MICRO, 0.3]] as [string, Registro, number][]) furos(n, geral(n, fazer(TUBO, [comp("servo", r, pose({ x: 120, y: -10 }))])).malha, [[106, 6, 0], [134, 6, 0]], 2, [0, -1, 0], [de, 6]);
  // deitado: assento na lateral, em y = −10 − 10 = −20; os furos correm em Z, a partir da aba em z = 27
  const d = geral("servo deitado", fazer(TUBO, [comp("servo", com(SERVO, {}, "asa"), pose({ x: 100, y: -10, rx: 90 }))]));
  const F0 = d.a.furos.map((f) => f.ponto);
  ok("servo deitado: furos do plano em z = ± 27, para dentro", d.a.furos.length === 4 && F0.every((p) => perto(Math.abs(p[2]), 27) && [75.5, 124.5].some((c) => perto(p[0], c)) && [-15, -5].some((c) => perto(p[1], c))), F0);
  furos("servo deitado", d.malha, F0, 4, d.a.furos[0].direcao, [0.3, 6]);

  // furos de Ø4,6 a 4,5 do meio: canal de 4 no meio ficaria a √(1,3² + 2,5²) − 2,3 = 0,52 deles, e fora deles não sobra largura
  const semCanal = geral("servo sem lugar para o canal", fazer(TUBO, [comp("servo", com(SERVO, { furosEntreX: 47.2, furosEntreZ: 9, furoDiametro: 4.6 }), pose({ x: 100 }))]));
  ok("sem lugar para o canal do fio: avisa", semCanal.m.avisos.some((t) => /canal do fio/.test(t)), semCanal.m.avisos);
}

console.log("--- cavernas");
{
  // a malha do semimonocoque na fuselagem ainda não existe: aqui, casca com as cavernas dele
  const soCavernas = (p: PlanoDaParte) => { p.itens = p.itens.filter((i) => i.tipo === "caverna"); }, x = fazer(TUBO, [comp("servo", SERVO, pose({ x: 100 }))], { tipo: "semimonocoque", mudar: soCavernas }), { m, a } = geral("servo entre cavernas", x);
  const c = a.ligacoes.map((l) => x.plano.itens.find((i) => i.id === l.id) as Caverna);
  // o anel vai do raio 44,1 ao 50; dele, só o que está dentro da parede de 0,9
  const noAnel = c.map((i) => k.escopo((g) => g(g(m.corpo.intersect(g(k.cilindro([i.em - i.espessura / 2, 0, 0], [i.em + i.espessura / 2, 0, 0], 49)))).subtract(g(k.cilindro([i.em - i.espessura, 0, 0], [i.em + i.espessura, 0, 0], 44.2)))).volume()));
  ok("a perna atravessa o anel das duas cavernas, nos dois lados", c.length === 2 && noAnel.every((v) => v > 4 * 0.9 * 1.8 * 4), noAnel);
  ok("e acaba na segunda caverna, dentro da faixa sem corte", perto(conferir(m.corpo, { eixo: 0 }).max[0], 150.9, 0.01) && a.faixa[1] >= 149);
}

console.log("--- na fuselagem, cortada para as duas impressoras");
for (const id of ["bbl-p1s", MAQUINAS.find((q) => /Kobra 3/.test(q.modelo))!.id]) {
  const x = fazer(TUBO, [comp("servo", SERVO, pose({ x: 100 })), comp("esc", ESC, pose({ x: 200, y: -35 })), comp("bateria", BATERIA, pose({ x: 330, y: -30 })), comp("rx", RECEPTOR, pose({ x: 480, y: -35 })), comp("motor", MOTOR, pose({ x: 30, ry: 180 }))], { impressora: id }), e = espacoUtil(impressora(id)), nome = impressora(id).modelo;
  ok(`${nome}: os quatro amparos; a parede de fogo não é daqui e passa calada`, x.r.amparos.length === 5 && x.m.malhas.length === 4 && !x.m.falhas.length, [...x.r.falhas, ...x.m.falhas].map((f) => f.motivo));
  k.escopo((g) => {
    const casca = g(malhaDaFuselagem(k, x.plano)), junta = g(k.unir([casca, ...x.m.malhas.map((m) => m.corpo)])), inteira = g(junta.subtract(g(k.unir(x.m.malhas.map((m) => m.vazio)))));
    const c = conferir(inteira, { eixo: 0 });
    ok(`${nome}: unida à parte, um corpo só e fechado`, c.pedacos === 1 && c.abertas === 0, c);
    ok(`${nome}: cada amparo compartilha a parede e nenhum passa da pele`, x.m.malhas.every((m) => k.interferencia(m.corpo, casca) > 20) && perto(c.max[1] - c.min[1], 100, 0.01));
    const partes = partesDaFuselagem(k, { ...x.plano, cortes: x.r.cortes, partes: x.r.partes }, inteira);
    for (const p of partes) {
      if (!p.corpo) { ok(`${nome}: parte ${p.numero}`, false, p.erro); continue; }
      const q = lerStl(paraStl(g(p.corpo))), t = conferir(q, { eixo: 0 }), chao = Array.from({ length: q.pos.length / 3 }, (_, i): [number, number] => [q.pos[3 * i + 2], q.pos[3 * i + 1]]);
      ok(`${nome}: parte ${p.numero} inteira e cabe com 10 mm de margem`, t.pedacos === 1 && t.abertas === 0 && t.max[0] - t.min[0] <= e.altura + 1e-3 && !!naMesa(chao, e.mesa), t);
    }
  });
}

console.log("--- um no lugar do outro, falhas e o que não é daqui");
{
  // a perna da bateria desce em rampa a partir de 278,1 e passa por onde está o receptor (244 a 266)
  const x = fazer(TUBO, [comp("bateria", BATERIA, pose({ x: 330, y: -24 })), comp("rx", com(RECEPTOR, { comprimento: 20 }), pose({ x: 255, y: -41 }))]);
  ok("a rampa é recortada no lugar do vizinho, ou o amparo é recusado com o motivo", x.m.malhas.every((m) => x.r.amparos.every((a) => a.componente === m.componente || toca(m.corpo, x.l.find((c) => c.componente === a.componente)!, a) < 0.01)) && [...x.m.malhas.flatMap((m) => m.avisos), ...x.m.falhas.map((f) => f.motivo)].some((t) => /no lugar d/.test(t)), [x.m.malhas.map((m) => m.avisos), x.m.falhas]);
  const y = fazer(TUBO, [comp("a", BATERIA, pose({ x: 320, y: -30 })), comp("b", SERVO, pose({ x: 100 }))]);
  // base virada em lugar impossível: só para ver a falha isolada
  const quebrado = { ...y.r, amparos: y.r.amparos.map((a) => (a.componente === "a" ? { ...a, base: { ...a.base, meia: [0.9, 51.9, NaN] as V3 } } : a)) }, z = malhasDasBandejasEBercos(k, y.plano, quebrado);
  ok("a falha de um não derruba o outro e traz o motivo", z.malhas.length === 1 && z.malhas[0].componente === "b" && z.falhas.length === 1 && z.falhas[0].componente === "a" && z.falhas[0].motivo.length > 10, z.falhas);
  const asa = formaDaAsa({ ...(partesDoModelo("convencional").find((q) => q.nome === "Asa") as unknown as ParamAsa), incidencia: 0, inteira: true, ponta: "reta" } as ParamAsa), w = malhasDasBandejasEBercos(k, { ...y.plano, forma: asa }, y.r);
  ok("na asa: recusa todos, com o motivo", !w.malhas.length && w.falhas.length === 2 && w.falhas.every((f) => /na asa ainda não/.test(f.motivo)), w.falhas);
}

console.log("--- fichas reais na fuselagem do convencional");
{
  const f = formaDaFuselagem(partesDoModelo("convencional").find((q) => q.tipo === "fuselagem") as unknown as FeatureFuselagem);
  // a fuselagem é preparada uma vez, como na entrada única; os cortes mudam a cada plano
  const g = { ...G, tipoEstrutura: "casca" as const }, p = estruturaDaPartePadrao("f"), plano = planejarParte(g, p, f), F = prepararFuselagem(k, plano, []);
  let ruim = "";
  for (const c of ["servo", "bateria", "esc", "receptor"] as Categoria[]) {
    const base = JSON.parse(readFileSync(new URL(`../src/componentes/dados/${c}.json`, import.meta.url), "utf8")) as ArquivoDaBase, conta = { planos: 0, malhas: 0 }, motivos: string[] = [];
    for (const r of base.registros) for (const onde of [0.33, 0.5]) {
      let l; const s = f.de + (f.ate - f.de) * onde;
      try { l = comp(r.id, r, pose({ x: s, y: f.pele.secaoEm(s).centroY - (c === "servo" ? 25 : 0) })); } catch { continue; }
      const x = planejarAmparos(g, p, plano, [l]), a = x.amparos[0];
      if (!a) continue;
      conta.planos++;
      try {
        const m = (c === "servo" ? malhaDoBercoDeServo : malhaDaBandeja)(k, { ...F, cortes: x.cortes }, a);
        conta.malhas++;
        const q = conferir(lerStl(paraStl(m.corpo)), { eixo: 0 }), curso = l.apoio.acesso.curso, t = [0, 0.3, 0.7, 1].map((v) => toca(m.corpo, l, a, v * curso));
        if (q.abertas || q.pedacos !== 1 || q.volume <= 0 || t.some((v) => v > 0.01)) ruim ||= `${r.id} em ${onde}: ${JSON.stringify({ q, t })}`;
        m.corpo.delete(); m.vazio.delete();
      } catch (e) { if (!(e instanceof ErroEstrutura)) throw e; motivos.push(`${r.modelo}: ${e.message}`); }
    }
    console.log(`     ${c}: ${conta.malhas} malhas de ${conta.planos} planos aceitos${motivos.length ? `; ${motivos.join(" | ")}` : ""}`);
    ok(`${c}: alguma ficha real vira malha`, conta.malhas > 0);
  }
  ok("fichas reais: toda malha com 1 pedaço, fechada, sem tocar no componente nem na saída dele", !ruim, ruim);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
