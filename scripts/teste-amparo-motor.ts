// Componentes B10a: malha da parede de fogo (src/aeronave/estrutura/amparo/motor.ts), conferida no STL relido.
// O esperado não usa o motor de malha: a fuselagem do teste é um cilindro de Ø100 com parede de 0,9, e a placa e o batente
// são descritos aqui por fórmula de ponto ("está dentro?"), somada em cubinhos; o batente reto também sai por conta fechada.
// Nenhuma ficha real de motor passa no plano hoje (falta o diâmetro livre atrás). Aqui há uma ficha FICTÍCIA e as reais da
// Scorpion com essa única medida INVENTADA para o teste.
// Rodar: pnpm exec tsx scripts/teste-amparo-motor.ts (com um número de 1 a 7, só aquele grupo: dá para rodar em paralelo)
import { readFileSync } from "node:fs";
import { comBatente, malhaDaParedeDeFogo, malhasDosMotores, REGRAS_PLACA, type ParedeDeFogo } from "../src/aeronave/estrutura/amparo/motor";
import { planejarAmparos } from "../src/aeronave/estrutura/amparo/plano";
import type { AjusteAmparo, ComponenteAmparado, PlanoDoAmparo } from "../src/aeronave/estrutura/amparo/tipos";
import { formaDaAsa, formaDaFuselagem, type Forma, type FormaAsa, type FormaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha, conferir, lerStl, paraMalha, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { partesDaFuselagem } from "../src/aeronave/estrutura/partes";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import { planejarParte, planoDaFuselagemComJunta, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, tuboPadrao } from "../src/aeronave/estrutura/regras";
import type { EstruturaDaParte } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { fazerId } from "../src/componentes/base";
import { gerarMotorEletrico } from "../src/componentes/geradores/motorEletrico";
import { aplicar, lugarDaPose, type PoseLivre } from "../src/componentes/lugar";
import { ehReceita } from "../src/componentes/receita";
import type { ArquivoDaBase, Registro } from "../src/componentes/tipos";
import type { ParamAsa } from "../src/model";

let falhas = 0;
const GRUPO = Number(process.argv[2] ?? 0), grupo = (n: number, nome: string) => { const vai = !GRUPO || GRUPO === n; if (vai) console.log(`--- ${nome}`); return vai; };
function ok(nome: string, cond: boolean, det: unknown = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det === "" ? "" : ` (${typeof det === "string" ? det : JSON.stringify(det)})`}`);
}
const perto = (a: number, b: number, t = 0.02) => Math.abs(a - b) <= t, n2 = (v: number) => v.toFixed(2);

// ---------- fichas e fuselagens
const medido = (v: number | string) => ({ v, f: 1, t: "medido" as const });
const FICTICIO: Registro = {
  id: fazerId("motorEletrico", "Fábrica de Teste", "FICTICIO"), categoria: "motorEletrico", forma: "outrunner", fabricante: "Fábrica de Teste", modelo: "FICTICIO", estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO: ficha inventada para o teste", data: "2026-12-28", oficial: false }],
  p: { diametro: medido(35), comprimento: medido(50), comprimentoCarcaca: medido(36), eixoDiametro: medido(5), furosPcd: medido(25), furosQuantidade: medido(4), rosca: medido("M3"), livreAtras: medido(8) },
};
const com = (r: Registro, m: Record<string, number | string>, forma = r.forma): Registro => ({ ...r, forma, p: { ...r.p, ...Object.fromEntries(Object.entries(m).map(([k, v]) => [k, medido(v)])) } });
const comp = (ficha: Registro, p: Partial<PoseLivre>, componente = "motor"): ComponenteAmparado => {
  const x = gerarMotorEletrico(ficha);
  if (!ehReceita(x)) throw new Error(x.falta.join());
  return { componente, lado: "original", nome: componente, ficha, apoio: x.apoio, lugar: lugarDaPose({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...p }) };
};
const secoes = (...l: [number, number, number, number?][]): Forma => formaDaFuselagem({
  id: "f", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes",
  secoes: l.map(([x, altura, largura, canto = 0], i): SecaoFuselagem => ({ id: i + 1, x, altura, largura, centroY: 0, canto })),
} as unknown as FeatureFuselagem);
const TUBO = secoes([0, 100, 100], [600, 100, 100]), CONVENCIONAL = formaDaFuselagem(partesDoModelo("convencional").find((x) => x.tipo === "fuselagem") as unknown as FeatureFuselagem);
const G: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 2, folga: 0.2 };

const k = await abrirMalha();
interface Caso { plano: PlanoDaParte; amparo: PlanoDoAmparo; w: ParedeDeFogo }
function planejar(f: Forma, l: ComponenteAmparado[], ajustes: AjusteAmparo[] = [], g = G, parte: Partial<EstruturaDaParte> = {}) {
  const p = { ...estruturaDaPartePadrao("f"), ...parte }, plano = planejarParte(g, p, f), r = planejarAmparos(g, p, plano, l, ajustes);
  return { plano: { ...plano, cortes: r.cortes, partes: r.partes }, r };
}
function fazer(f: Forma, c: ComponenteAmparado, ajustes?: AjusteAmparo[], g = G, parte?: Partial<EstruturaDaParte>): Caso {
  const { plano, r } = planejar(f, [c], ajustes, g, parte);
  if (r.amparos.length !== 1) throw new Error(`o plano recusou: ${r.falhas.map((x) => x.motivo).join()}`);
  return { plano, amparo: r.amparos[0], w: malhaDaParedeDeFogo(k, g, plano, r.amparos[0]) };
}
// a fuselagem de cada forma é feita uma vez só: aqui nenhum caso muda os itens nem a parede dela
const corpos = new Map<Forma, M>();
const corpo = (p: PlanoDaParte): M => { let m = corpos.get(p.forma); if (!m) corpos.set(p.forma, (m = malhaDaFuselagem(k, p))); return m; };
const soltar = ({ w }: Caso) => { w.placa.delete(); w.batente.delete(); w.abrir.delete(); };

// ---------- medida independente
/**
 * Quanto a placa encolhe no tubo de Ø100 com emenda atrás, à mão: a luva fica com 50 − 0,9 (parede) − 0,2 (folga) − 0,9
 * (luva) = 48,0 de raio por dentro e a placa teria 50 − 0,9 − 0,3 = 48,8. Faltam 0,8 e mais 0,3 de folga: 1,1, e raio de
 * 47,7. O batente sobe o mesmo: 2 + 1,1 = 3,1.
 */
const RECUO = 1.1;
/** Meridiano da placa redonda, no sistema da placa (s para a cauda, r do eixo da fuselagem); o raio perde o recuo. */
const RP = 50 - 0.9 - 0.3, W = 1.8, RAIO = 2, E = 3.6, TOPO = 11.6;
/** altura do raio de concordância a `d` mm da face do reforço */
const pe = (d: number) => (d <= 0 ? Infinity : d >= RAIO ? 0 : RAIO - Math.sqrt(RAIO ** 2 - (RAIO - d) ** 2));
interface Furo { u: number; v: number; d: number; de: number; ate: number }
interface Descricao { recuo: number; inclina: number; miolo: number; nervuras: number; furos: Furo[] }
/**
 * O ponto (u, v, s) é material? `v` é o eixo em torno do qual a placa se inclina. A parede da saia é o cilindro da
 * fuselagem, e não o plano da placa: longe dele se mede ao eixo da fuselagem, com o ponto levado para o sistema dela.
 */
function dentro(o: Descricao, u: number, v: number, s: number): boolean {
  if (s < 0 || s > TOPO) return false;
  const c = Math.cos(o.inclina), t = Math.sin(o.inclina), R = Math.hypot(u * c + s * t, v), rp = RP - o.recuo;
  if (R > rp) return false;
  if (o.furos.some((f) => s >= f.de && s <= f.ate && Math.hypot(u - f.u, v - f.v) < f.d / 2)) return false;
  if (s <= E + pe(rp - W - R)) return true;
  const r = Math.hypot(u, v), a = Math.atan2(v, u), passo = (2 * Math.PI) / o.nervuras;
  if (r < o.miolo || s > E + (r - o.miolo) / 1.4) return false;
  const meio = (Math.floor(a / passo) + 0.5) * passo, lado = Math.abs(r * Math.sin(a - meio));
  return s <= E + pe(lado - W / 2);
}
/** Volume em cubinhos, por ponto do meio. */
function volume(o: Descricao, h = 0.3, hs = 0.2): number {
  let n = 0;
  const m = Math.ceil(54 / h), q = Math.round(TOPO / hs);
  for (let i = -m; i < m; i++) for (let j = -m; j < m; j++) for (let l = 0; l < q; l++) if (dentro(o, (i + 0.5) * h, (j + 0.5) * h, (l + 0.5) * hs)) n++;
  return n * h * h * hs;
}
/** Vértices no sistema da mesa: u, v, s. */
const naMesaDela = (w: ParedeDeFogo): Malha => { const m = paraMalha(w.placa), pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) pos.set(aplicar(w.deitar, [m.pos[i], m.pos[i + 1], m.pos[i + 2]]), i); return { pos, tri: m.tri }; };
/**
 * Trincas e triângulos invertidos. Trinca = faces coladas opostas dentro da peça, onde dois corpos só se encostam. Volume e pedaços não mostram. A 0,01 mm
 * de cada face, para dentro a malha tem de dar uma volta e, para fora, nenhuma; na trinca, fora também é dentro. Quatro
 * pontos por triângulo, nos que tocam o trecho [de, ate] do eixo; as voltas se contam pelos cruzamentos de um raio, com a peça girada para ele não correr em aresta.
 */
function trincas({ pos, tri }: Malha, [de, ate]: [number, number] = [-Infinity, Infinity]): { ruins: number; vistos: number; onde: string } {
  const [ca, sa, cb, sb] = [Math.cos(0.7123), Math.sin(0.7123), Math.cos(0.4317), Math.sin(0.4317)], q = new Float64Array(pos.length), n = tri.length / 3, B = 2;
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], x1 = ca * x - sa * y; q[i] = cb * x1 - sb * z; q[i + 1] = sa * x + ca * y; q[i + 2] = sb * x1 + cb * z; }
  const caixas = new Map<number, number[]>(), chave = (y: number, z: number) => (y + 5000) * 10000 + z + 5000, V = (t: number, j: number): V3 => { const i = 3 * tri[3 * t + j]; return [q[i], q[i + 1], q[i + 2]]; };
  for (let t = 0; t < n; t++) {
    const l = [0, 1, 2].map((j) => V(t, j)), faixa = (e: number) => [Math.min(...l.map((p) => p[e])), Math.max(...l.map((p) => p[e]))].map((v) => Math.floor(v / B)), [y0, y1] = faixa(1), [z0, z1] = faixa(2);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const c = chave(y, z), o = caixas.get(c); if (o) o.push(t); else caixas.set(c, [t]); }
  }
  const voltas = ([x, y, z]: V3): number => {
    let s = 0;
    for (const t of caixas.get(chave(Math.floor(y / B), Math.floor(z / B))) ?? []) {
      const [a, b, c] = [V(t, 0), V(t, 1), V(t, 2)], lado = (p: V3, r: V3) => (r[1] - p[1]) * (z - p[2]) - (r[2] - p[2]) * (y - p[1]);
      const u = lado(b, c), v = lado(c, a), w = lado(a, b), area = u + v + w;
      if (!((u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0))) continue;
      if ((u * a[0] + v * b[0] + w * c[0]) / area > x) s += Math.sign(area);
    }
    return s;
  };
  let ruins = 0, vistos = 0, onde = "";
  for (let t = 0; t < n; t++) {
    const xs = [0, 1, 2].map((j) => pos[3 * tri[3 * t + j]]);
    if (Math.max(...xs) < de || Math.min(...xs) > ate) continue;
    const l = [0, 1, 2].map((j) => V(t, j)), [u, w] = [1, 2].map((j) => l[j].map((v, e) => v - l[0][e])), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], area2 = Math.hypot(...m);
    const volta = Math.hypot(...u) + Math.hypot(...w) + Math.hypot(...u.map((v, e) => v - w[e]));
    // raio do círculo inscrito: numa farpa, 0,01 mm de lado já pode ser outra face
    if (!(area2 / volta >= 0.1)) continue;
    vistos++;
    for (const k of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
      const ponto = (h: number) => [0, 1, 2].map((e) => k[0] * l[0][e] + k[1] * l[1][e] + k[2] * l[2][e] + (h * m[e]) / area2) as V3;
      if (voltas(ponto(-0.01)) === 1 && voltas(ponto(0.01)) === 0) continue;
      ruins++; onde ||= [0, 1, 2].map((j) => Array.from(pos.slice(3 * tri[3 * t + j], 3 * tri[3 * t + j] + 3), (v) => v.toFixed(2)).join(" ")).join(" | ");
      break;
    }
  }
  return { ruins, vistos, onde };
}
/** Furo medido na malha: raio do menor e do maior vértice em volta do centro, na face `s`. */
function medirFuro(m: Malha, u: number, v: number, s: number, ate: number): { menor: number; maior: number; quantos: number } {
  const r: number[] = [];
  for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i + 2] - s) < 1e-3) { const d = Math.hypot(m.pos[i] - u, m.pos[i + 1] - v); if (d < ate) r.push(d); }
  return { menor: Math.min(...r), maior: Math.max(...r), quantos: r.length };
}
const corpoDoMotor = (c: ComponenteAmparado): M => k.escopo((g) => k.unir(c.apoio.blocos.filter((b) => b.que === "corpo").map((b) => g(k.cilindro(aplicar(c.lugar, [b.centro[0] - b.meia[0], b.centro[1], b.centro[2]]), aplicar(c.lugar, [b.centro[0] + b.meia[0], b.centro[1], b.centro[2]]), b.meia[1])))));

/** O que vale para qualquer motor em qualquer fuselagem. */
function conferirTudo(nome: string, { plano, amparo, w }: Caso, c: ComponenteAmparado, ponte = 0) {
  const lidas = { placa: lerStl(paraStl(w.placa)), batente: lerStl(paraStl(w.batente)) };
  for (const [q, m] of Object.entries(lidas)) {
    const r = conferir(m, { eixo: 0 }), t = trincas(m);
    ok(`${nome}: ${q} com 1 pedaço, fechado, sem trinca nem triângulo invertido`, r.pedacos === 1 && r.abertas === 0 && r.volume > 0 && t.ruins === 0 && t.vistos > 100, `${n2(r.volume / 1000)} cm³, ${r.triangulos} triângulos${r.abertas ? `, ${r.abertas} abertas` : ""}${t.ruins ? `, ${t.ruins} ruins em ${t.onde}` : ""}`);
  }
  k.escopo((g) => {
    const motor = g(corpoDoMotor(c)), inteira = corpo(plano), pronta = g(comBatente(k, inteira, w)), v = (a: M, b: M) => k.interferencia(a, b);
    const zero = { placaMotor: v(w.placa, motor), batenteMotor: v(w.batente, motor), placaPele: v(w.placa, pronta), motorPele: v(motor, pronta) };
    ok(`${nome}: interferência zero da placa e do motor com o corpo já com o batente`, Object.values(zero).every((x) => x < 0.02), Object.values(zero).map(n2).join(" "));
    const r = conferir(pronta, { eixo: 0 });
    ok(`${nome}: o batente se une à fuselagem: 1 pedaço, fechado`, r.pedacos === 1 && r.abertas === 0, `${r.pedacos} pedaço(s)`);
    const b = conferir(w.batente, { eixo: 0 }), t = trincas(paraMalha(pronta), nome === "puxando" ? undefined : [b.min[0] - 3, conferir(w.placa, { eixo: 0 }).max[0] + 3]);
    ok(`${nome}: corpo com batente sem trinca nem triângulo invertido`, t.ruins === 0 && t.vistos > 100, t.onde);
    ok(`${nome}: o batente não passa da pele de fora`, v(w.batente, inteira) >= 0 && g(w.batente.subtract(g(k.wasm.Manifold.hull([inteira])))).volume() < 0.02);
    // a placa recuada 0,01 mm para o nariz bate no batente em toda a volta
    const N = amparo.assento.normal.map((x) => x * Math.sign(amparo.assento.normal[0])) as V3, empurrada = g(w.placa.translate(N.map((x) => -0.1 * x) as V3));
    ok(`${nome}: 0,1 mm para o nariz e a placa já aperta o batente`, v(empurrada, w.batente) > 1, n2(v(empurrada, w.batente)));
  });
  const m = naMesaDela(w), b = conferir(m, { eixo: 2 });
  ok(`${nome}: deitada na mesa em Z = 0, com ${n2(w.mesa.altura)} mm de altura e sem balanço${ponte ? ", fora o fundo dos furos cegos" : ""}`, perto(b.min[2], 0, 1e-3) && perto(b.max[2], w.mesa.altura, 1e-3) && perto(b.balanco, ponte, 0.05 + 0.01 * ponte), `balanço ${n2(b.balanco)} mm²`);
}

console.log("--- a própria conferência de trincas");
{
  // dois blocos com uma face em comum, sem união: é a trinca; e um bloco só, do mesmo tamanho
  const [a, b, um] = [k.placa([0, 0, 0], [10, 20, 30]), k.placa([10, 0, 0], [10, 20, 30]), k.placa([5, 0, 0], [20, 20, 30])], [x, y] = [paraMalha(a), paraMalha(b)];
  const coladas: Malha = { pos: new Float32Array([...x.pos, ...y.pos]), tri: new Uint32Array([...x.tri, ...Array.from(y.tri, (i) => i + x.pos.length / 3)]) };
  ok("acha a trinca entre dois blocos encostados, e só ela", trincas(coladas).ruins === 4 && trincas(paraMalha(um)).ruins === 0, trincas(coladas));
  for (const m of [a, b, um]) m.delete();
}

const erros: Record<string, number> = {};
const conta = (nome: string, m: M, esperado: number) => { const v = conferir(lerStl(paraStl(m)), { eixo: 0 }).volume, e = (100 * (v - esperado)) / esperado; erros[nome] = e; ok(`${nome}: volume ${n2(v)} mm³ contra ${n2(esperado)} da conta`, Math.abs(e) <= 1, `${n2(e)} %`); };
/** O plano como era antes do recuo: placa inteira e batente de 2 mm. */
const semRecuo = (a: PlanoDoAmparo): PlanoDoAmparo => ({ ...a, recuo: 0, batente: { ...a.batente!, altura: 2 } });
/** O que a placa do motor FICTÍCIO tem; tudo sai das medidas dele, à mão. */
const NERVURAS = 8;
function furosDoFicticio(naFrente: boolean, recuo: number): { furos: Furo[]; miolo: number } {
  // M3 passante de 3,3 no círculo de 25; porca: (2 × 3,3 + 1,5) = 8,1 atrás da placa; centro livre 8 + 2 × 0,3
  const furos: Furo[] = [0, 1, 2, 3].flatMap((i) => { const a = (i * Math.PI) / 2, [u, v] = [12.5 * Math.cos(a), 12.5 * Math.sin(a)]; return [{ u, v, d: 3.3, de: -1, ate: E }, ...(naFrente ? [{ u, v, d: 8.1, de: E, ate: 99 }] : [])]; });
  // passagem de 12 encostada no pé da saia (48,8 − 1,8 − 2 = 45): centro a 39; com o recuo de 1,1, pé a 43,9 e centro a 37,9
  const c = 39 - recuo;
  for (const [u, v] of [[c, 0], [0, c], [-c, 0], [0, -c]]) furos.push({ u, v, d: 12, de: -1, ate: 99 });
  furos.push({ u: 0, v: 0, d: 8.6, de: -1, ate: 99 });
  // nervura: a partir da porca (12,5 + 4,05) ou do corpo do motor (17,5 + 0,3), mais 1
  return { furos, miolo: (naFrente ? 16.55 : 17.8) + 1 };
}
if (grupo(1, "puxando, reto, no cilindro de Ø100")) {
  const c = comp(FICTICIO, { x: 60, ry: 180 }), r = fazer(TUBO, c), { w } = r, m = naMesaDela(w), { furos, miolo } = furosDoFicticio(true, RECUO);
  conferirTudo("puxando", r, c);
  ok("recuo de 1,1 e batente de 3,1", perto(r.amparo.recuo, RECUO, 1e-3) && perto(r.amparo.batente!.altura, 2 + RECUO, 1e-3), [r.amparo.recuo, r.amparo.batente!.altura]);
  ok("contorno: Ø95,4 = 100 − 2 × (0,9 + 0,3 + 1,1)", (() => { let x = 0; for (let i = 0; i < m.pos.length; i += 3) x = Math.max(x, Math.hypot(m.pos[i], m.pos[i + 1])); return perto(x, RP - RECUO, 0.01); })());
  ok("quatro furos M3 de 3,3, no círculo de 25", furos.filter((f) => f.d === 3.3).every((f) => { const q = medirFuro(m, f.u, f.v, 0, 3); return q.quantos >= 48 && perto(q.menor, 1.65, 0.01) && perto(q.maior, 1.65, 0.01); }), medirFuro(m, 12.5, 0, 0, 3));
  ok("furo central de 8,6", ((q) => q.quantos >= 48 && perto(q.menor, 4.3, 0.01) && perto(q.maior, 4.3, 0.01))(medirFuro(m, 0, 0, 0, 6)));
  const pas = medidasDasPassagens(w);
  // a mais de fora possível: 43,9 − 6 = 37,9 do centro; a busca anda de 0,25 em 0,25
  ok("quatro passagens de Ø12 encostadas no pé da saia, em cima, embaixo e dos lados", pas.length === 4 && pas.every((f) => perto(f.d, 12, 0.03) && Math.hypot(f.u, f.v) > 37.6 && Math.hypot(f.u, f.v) <= 37.91), pas.map((f) => [n2(f.u), n2(f.v), n2(f.d)]));
  ok("furos redondos: em pé na mesa nenhum pede a gota", r.amparo.furos.every((q) => perto(Math.abs(w.deitar.r[2].reduce((s, x, i) => s + x * q.direcao[i], 0)), 1, 1e-9)));
  conta("placa puxando", w.placa, volume({ recuo: RECUO, inclina: 0, miolo, nervuras: NERVURAS, furos }));
  // conta fechada: batente de 3,1 = anel de 49,55 a 49,1 − 3,1 = 46,0 em 2 mm, mais a rampa de 1,4 × 3,1 = 4,34 mm até 49,1
  // (tronco de cone por dentro). π × (49,55² × 6,34 − 46² × 2) − 30 839 = 4 768 mm³; com o de 2 mm eram 2 730
  const cone = (Math.PI * 4.34 * (46 ** 2 + 46 * 49.1 + 49.1 ** 2)) / 3;
  conta("batente", w.batente, Math.PI * 49.55 ** 2 * 6.34 - Math.PI * 46 ** 2 * 2 - cone);
  const b = conferir(w.batente, { eixo: 0 });
  ok("batente de x = 53,66 a 60: 2 mm de encosto e 4,34 de rampa", perto(b.min[0], 53.66, 1e-3) && perto(b.max[0], 60, 1e-3), [b.min[0], b.max[0]]);
  k.escopo((g) => {
    const antes = corpo(r.plano), depois = g(comBatente(k, antes, w)), faixa = (q: M) => conferir(g(g(q.trimByPlane([1, 0, 0], 50)).trimByPlane([-1, 0, 0], -59.99)), { eixo: 0 }).balanco;
    ok("o batente imprime sem suporte: não põe balanço no corpo", faixa(depois) - faixa(antes) < 1, n2(faixa(depois) - faixa(antes)));
  });
  ok("o caminho avisa das nervuras que saem", w.avisos.some((x) => /as nervuras da fuselagem saem do caminho/.test(x)), w.avisos);
  ok("o plano avisa que a placa saiu 1,1 menor por causa da luva, e a malha não avisa mais que ela não passa", r.amparo.avisos.some((x) => /1,1 mm menor.*luva da emenda.*3,1 mm/.test(x)) && !w.avisos.some((x) => /não passa/.test(x)), [r.amparo.avisos, w.avisos]);
  // a mesma placa sem o recuo: a luva fica a 0,9 + 0,2 + 0,9 = 2,0 da pele e a placa a 1,2. Falta 0,8 de cada lado
  const cheia = malhaDaParedeDeFogo(k, G, r.plano, semRecuo(r.amparo));
  ok("sem o recuo a malha avisa: a luva é 0,8 mm mais estreita de um lado", cheia.avisos.some((x) => /não passa por trás.*luva da emenda.*0,8 mm mais estreita/.test(x)), cheia.avisos);
  soltar({ ...r, w: cheia });
  // andando para trás até antes da luva, a placa não toca em nada
  k.escopo((g) => {
    const unido = g(comBatente(k, corpo(r.plano), w)), ate = r.plano.cortes[0] - 14;
    const pior = [5, 20, 50, ate - 60 - TOPO].map((d) => k.interferencia(g(w.placa.translate([d, 0, 0])), unido));
    ok("caminho livre atrás da placa até a emenda", Math.max(...pior) < 0.02, pior.map(n2).join(" "));
    const partes = partesDaFuselagem(k, r.plano, unido);
    partes.forEach((p) => p.corpo && g(p.corpo));
    ok("o corpo com o batente ainda é cortado em partes", partes.every((p) => !p.erro), partes.map((p) => p.erro ?? "ok").join());
  });
  soltar(r);
}

if (grupo(2, "empurrando, na cauda; inrunner; os dois lados")) {
  const c = comp(FICTICIO, { x: 500 }), r = fazer(TUBO, c), { furos, miolo } = furosDoFicticio(false, 0);
  conferirTudo("empurrando", r, c);
  ok("empurrando na última parte: sem corte atrás não há recuo", r.amparo.recuo === 0 && r.amparo.batente!.altura === 2);
  const b = conferir(r.w.batente, { eixo: 0 }), p = conferir(r.w.placa, { eixo: 0 });
  ok("empurrando: o motor encosta em x = 500, a placa vai de 496,4 a 508 e o batente acaba em 496,4", perto(p.min[0], 496.4, 1e-3) && perto(p.max[0], 508, 1e-3) && perto(b.max[0], 496.4, 1e-3));
  const esperado = volume({ recuo: 0, inclina: 0, miolo, nervuras: NERVURAS, furos });
  conta("placa empurrando", r.w.placa, esperado);
  ok("parte da cauda é fechada atrás: avisa", r.w.avisos.some((x) => /não tem por onde entrar/.test(x)), r.w.avisos);
  soltar(r);
  const ci = comp(com(FICTICIO, {}, "inrunner"), { x: 60, ry: 180 }), i = fazer(TUBO, ci);
  conferirTudo("inrunner", i, ci);
  // a 60 mm do nariz há emenda atrás: a mesma placa do empurrando, 1,1 menor
  const menor = volume({ recuo: RECUO, inclina: 0, miolo, nervuras: NERVURAS, furos: furosDoFicticio(false, RECUO).furos });
  ok("inrunner: recuo de 1,1", perto(i.amparo.recuo, RECUO, 1e-3), i.amparo.recuo);
  conta("placa do inrunner, com o corpo do lado das nervuras", i.w.placa, menor);
  soltar(i);
}

if (grupo(3, "inclinado até 15°")) for (const graus of [3, 10, 15]) {
  // rz negativo e positivo; ry = 180 deixa a ponta do eixo para o nariz
  const c = comp(FICTICIO, { x: 80, ry: 180, rz: graus }), r = fazer(TUBO, c);
  conferirTudo(`${graus}°`, r, c);
  const q = (graus * Math.PI) / 180, { furos } = furosDoFicticio(true, RECUO), sinal = r.amparo.base.eixos[1];
  // o plano escolhe os eixos do assento: aqui só o corpo sem furos nem nervuras entra na conta, pela diferença
  const cheio = conferir(paraMalha(r.w.placa), { eixo: 0 }).volume, passagens = medidasDasPassagens(r.w);
  // a borda da placa está no cilindro da fuselagem e a luva é reta: o recuo é o mesmo 1,1 em qualquer inclinação
  const esperado = volume({ recuo: RECUO, inclina: q, miolo: 16.55 + 1, nervuras: NERVURAS, furos: [...furos.filter((f) => f.d !== 12), ...passagens] });
  const erro = (100 * (cheio - esperado)) / esperado;
  ok(`${graus}°: recuo de 1,1`, perto(r.amparo.recuo, RECUO, 1e-3), r.amparo.recuo);
  ok(`${graus}°: volume ${n2(cheio)} contra ${n2(esperado)}`, Math.abs(erro) <= 1, `${n2(erro)} %, eixo u ${sinal.map(n2).join(" ")}`);
  const m = naMesaDela(r.w);
  ok(`${graus}°: furos no lugar, perpendiculares à placa`, furos.filter((f) => f.d === 3.3).every((f) => [0, E].every((s) => ((x) => x.quantos >= 48 && perto(x.menor, 1.65, 0.01))(medirFuro(m, f.u, f.v, s, 3)))));
  k.escopo((g) => {
    const antes = corpo(r.plano), depois = g(comBatente(k, antes, r.w)), faixa = (x: M) => conferir(g(x.trimByPlane([-1, 0, 0], -(80 - 60 * Math.sin(q)))), { eixo: 0 }).balanco;
    ok(`${graus}°: a rampa do batente continua sem balanço`, faixa(depois) - faixa(antes) < 1, n2(faixa(depois) - faixa(antes)));
  });
  soltar(r);
}
/** Centro e Ø das passagens, lidos da face de baixo da malha: o lugar delas é escolha do motor, e não conta. */
function medidasDasPassagens(w: ParedeDeFogo): Furo[] {
  const m = naMesaDela(w), out: Furo[] = [];
  for (const [i, j] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    // vértices da face de baixo perto do raio (±7 mm), fora da borda e dos parafusos
    const l: [number, number][] = [];
    for (let q = 0; q < m.pos.length; q += 3) { const [u, v, s] = [m.pos[q], m.pos[q + 1], m.pos[q + 2]], ao = u * i + v * j; if (Math.abs(s) < 1e-3 && ao > 20 && ao < 46.5 && Math.abs(u * j - v * i) < 6.5) l.push([ao, u * j - v * i]); }
    const a = l.map((x) => x[0]), d = Math.max(...a) - Math.min(...a), c = (Math.max(...a) + Math.min(...a)) / 2;
    out.push({ u: i * c, v: j * c, d, de: -1, ate: 99 });
  }
  return out;
}

if (grupo(4, "mesa das duas impressoras")) for (const [nome, id, mesa] of [["P1S", "bbl-p1s", 246], ["Kobra 3", "acu-k3", 245]] as const) {
  const g = { ...G, impressora: id }, c = comp(FICTICIO, { x: 60, ry: 180 }), r = fazer(TUBO, c, [], g), b = conferir(naMesaDela(r.w), { eixo: 2 });
  ok(`${nome}: a placa cabe com margem de 10 mm`, b.max[0] - b.min[0] <= mesa && b.max[1] - b.min[1] <= mesa && r.w.mesa.mesa.every((x) => x <= mesa) && perto(r.w.mesa.mesa[0], b.max[0] - b.min[0], 0.05), r.w.mesa);
  // o plano recusa antes uma fuselagem destas: aqui a forma é trocada depois do plano, só para chegar à conta da mesa
  const trocada = (alto: number) => ({ ...r.plano, forma: secoes([0, alto, 280], [200, alto, 280]), ocos: [[0.9, 199.1]], cortes: [], partes: [{ ...r.plano.partes[0], de: 0, ate: 200 }] }) as PlanoDaParte;
  let motivo = "";
  try { malhaDaParedeDeFogo(k, g, trocada(280), r.amparo); } catch (e) { motivo = (e as Error).message; }
  ok(`${nome}: placa de Ø277,6 é recusada com o motivo`, /não cabe na mesa/.test(motivo), motivo);
  const deitada = malhaDaParedeDeFogo(k, g, trocada(80), r.amparo);
  // elipse de 277,6 × 77,6: a 45° ocupa √((277,6² + 77,6²) ÷ 2) = 203,8
  ok(`${nome}: a de 277,6 × 77,6 cabe girada`, deitada.mesa.giro > 0 && deitada.mesa.mesa.every((x) => x <= mesa), deitada.mesa);
  soltar({ ...r, w: deitada });
  soltar(r);
}

if (grupo(4, "ajustes, avisos e falhas")) {
  const c = comp(FICTICIO, { x: 60, ry: 180 }), ins = fazer(TUBO, c, [{ componente: "motor", fixacao: "inserto", parede: 5.4, inserto: { diametro: 4, profundidade: 4 } }]), m = naMesaDela(ins.w);
  // o fundo do furo cego fica para baixo e sai em ponte: quatro círculos de Ø4
  conferirTudo("inserto", ins, c, 4 * Math.PI * 4);
  ok("inserto: furo cego de Ø4 com 4 de fundo numa placa de 5,4", perto(medirFuro(m, 12.5, 0, 0, 3).menor, 2, 0.01) && medirFuro(m, 12.5, 0, 4, 3).quantos >= 48 && medirFuro(m, 12.5, 0, 5.4, 3).quantos === 0);
  soltar(ins);
  // batente de 2 mm: com 1 de folga a placa ainda pega 1; com 1,5, só 0,5
  const folgada = planejar(TUBO, [c], [{ componente: "motor", folga: 1.5 }]), lf = malhasDosMotores(k, G, folgada.plano, folgada.r.amparos);
  ok("recusa: folga de 1,5 mm, em que a placa escaparia do batente", folgada.r.amparos.length === 1 && !lf.paredes.length && /folga de 1,5 mm/.test(lf.falhas[0].motivo), lf.falhas);
  const l1 = fazer(TUBO, c, [{ componente: "motor", folga: 1 }]);
  conferirTudo("folga de 1 mm", l1, c);
  soltar(l1);
  // empurrando, com corte atrás: por dentro da saia sobram 49,1 − raio − 0,3 e ela pede 0,3 + 1,1 + 1,8 = 3,2.
  // Ø92 deixa 2,8 e é recusado; Ø90 deixa 3,8: o corpo passa rente à saia e as nervuras não cabem (45,3 + 1 + 4 > 45,9)
  const grande = (diametro: number) => comp(com(FICTICIO, { diametro }), { x: 300 }), largo = planejar(TUBO, [grande(92)]).r;
  ok("recusa: motor de Ø92 atrás da placa come a saia", !largo.amparos.length && /sobram 2,8 mm.*saia.*pede 3,2 mm.*luva/.test(largo.falhas[0].motivo), largo.falhas);
  const cg = grande(90), gr = fazer(TUBO, cg);
  conferirTudo("motor de Ø90 atrás da placa", gr, cg);
  ok("motor de Ø90 atrás da placa: sem nervuras, com aviso", gr.w.avisos.some((x) => /não sobra lugar para as nervuras/.test(x)), gr.w.avisos);
  soltar(gr);
  const pq = secoes([0, 44, 44], [300, 44, 44]), cp = comp(com(FICTICIO, { furosPcd: 28 }), { x: 60, ry: 180 }), pe = fazer(pq, cp);
  conferirTudo("fuselagem de Ø44", pe, cp);
  ok("fuselagem de Ø44: avisa da porca junto da saia e da falta de passagem", pe.w.avisos.some((x) => /porca/.test(x)) && pe.w.avisos.some((x) => /passagem de fio/.test(x)), pe.w.avisos);
  soltar(pe);
  const caixote = secoes([0, 90, 80, 0.8], [400, 130, 110, 0.8]), cc = comp(FICTICIO, { x: 40, y: 8, ry: 180, rz: -4 }), cx = fazer(caixote, cc);
  conferirTudo("caixote que engorda, motor fora do centro e a −4°", cx, cc);
  ok("fuselagem que engorda para trás: a placa passa até pela luva, sem encolher", cx.amparo.recuo === 0 && !cx.w.avisos.some((x) => /não passa/.test(x)), cx.w.avisos);
  soltar(cx);
  // um bom e um com o plano estragado de propósito (sem batente)
  const { plano, r } = planejar(TUBO, [comp(FICTICIO, { x: 60, ry: 180 }, "bom"), comp(FICTICIO, { x: 150, ry: 180 }, "ruim")]), ruim = { ...r.amparos[1], batente: null };
  const l = malhasDosMotores(k, G, plano, [ruim, r.amparos[0]]);
  ok("a falha de um não derruba o outro, e sai com o motivo", l.paredes.length === 1 && l.paredes[0].componente === "bom" && l.falhas.length === 1 && l.falhas[0].componente === "ruim" && /[.]$/.test(l.falhas[0].motivo), l.falhas);
  l.paredes.forEach((w) => { w.placa.delete(); w.batente.delete(); w.abrir.delete(); });
}

if (grupo(5, "fichas reais (Scorpion) com o diâmetro livre atrás INVENTADO, no nariz do convencional")) {
  const base = JSON.parse(readFileSync(new URL("../src/componentes/dados/motorEletrico.json", import.meta.url), "utf8")) as ArquivoDaBase;
  let feitas = 0, puras = 0;
  for (const r of base.registros) {
    let x; try { x = gerarMotorEletrico(r); } catch { continue; }
    if (!ehReceita(x)) continue;
    const pose = (f: Registro) => { const s = CONVENCIONAL.de + 90; return comp(f, { x: s, y: CONVENCIONAL.tipo === "fuselagem" ? CONVENCIONAL.pele.secaoEm(s).centroY : 0, ry: 180 }); };
    puras += planejar(CONVENCIONAL, [pose(r)]).r.amparos.length;
    const c = pose(com(r, { livreAtras: 8 })), q = planejar(CONVENCIONAL, [c]);
    if (!q.r.amparos.length) { console.log(`     ${r.modelo}: o plano recusa: ${q.r.falhas[0].motivo}`); continue; }
    const t = performance.now(), caso = fazer(CONVENCIONAL, c), ms = performance.now() - t;
    conferirTudo(r.modelo, caso, c);
    console.log(`     ${ms.toFixed(0)} ms; ${caso.w.avisos.join(" | ")}`);
    feitas++;
    soltar(caso);
  }
  {
    // bico em cone de Ø40 (x = 0) a Ø100 (x = 60), reto depois; placa a 90, motor de Ø60 com folga de 0,3 (Ø60,6) no eixo.
    // O cone tem Ø60,6 em x = 20,6: corpo de 80 (de 10 a 90) solta a ponta; de 65 (de 25 a 90) só entra no oco; de 95 abre o nariz
    const BICO = secoes([0, 40, 40], [60, 100, 100], [600, 100, 100]), motor = (l: number) => planejar(BICO, [comp(com(FICTICIO, { diametro: 60, comprimentoCarcaca: l, comprimento: l + 5 }), { x: 90, ry: 180 })]).r;
    const solta = motor(80), dentroDele = motor(65), aberto = motor(95);
    ok("motor mais largo que o bico: recusa, com o motivo, em vez de soltar a ponta", !solta.amparos.length && /mais larg.*a (9|1\d|20)(,\d+)? mm do começo.*ponta sairia solta/.test(solta.falhas[0]?.motivo ?? ""), solta.falhas);
    ok("mais curto, para onde o cone já é mais largo; ou mais comprido, abrindo o nariz: aceita", dentroDele.amparos.length === 1 && aberto.amparos.length === 1, [...dentroDele.falhas, ...aberto.falhas]);
    for (const l of [65, 95]) { const c = comp(com(FICTICIO, { diametro: 60, comprimentoCarcaca: l, comprimento: l + 5 }), { x: 90, ry: 180 }), q = fazer(BICO, c); k.escopo((g) => { const r = conferir(g(comBatente(k, corpo(q.plano), q.w)), { eixo: 0 }); ok(`corpo de ${l}: a fuselagem sai num pedaço só`, r.pedacos === 1 && !r.abertas, r.pedacos); }); soltar(q); }
  }
  ok("há ficha real, completada, com placa e batente", feitas > 0, `${feitas} feitas`);
  console.log(`     sem a medida inventada, o plano aceita ${puras}`);
}
/** A parte cortada de verdade, no STL relido, e o caminho da placa por dentro dela até sair pela luva. */
function entraPorTras(nome: string, r: Caso, c: ComponenteAmparado, [menor, maior]: [number, number]) {
  const pede = r.amparo.folga;
  ok(`${nome}: recuo entre ${menor} e ${maior}`, r.amparo.recuo >= menor && r.amparo.recuo <= maior, r.amparo.recuo);
  conferirTudo(nome, r, c);
  k.escopo((g) => {
    const x = conferir(r.w.placa, { eixo: 0 }), partes = partesDaFuselagem(k, r.plano, g(comBatente(k, corpo(r.plano), r.w)));
    partes.forEach((p) => p.corpo && g(p.corpo));
    const i = r.plano.partes.findIndex((p) => x.min[0] >= p.de && x.min[0] < p.ate), parte = partes[i];
    if (!parte?.corpo) return ok(`${nome}: a parte da placa foi cortada`, false, parte?.erro);
    const m = lerStl(paraStl(parte.corpo)), q = conferir(m, { eixo: 0 }), t = trincas(m, [r.plano.partes[i].ate - 16, Infinity]);
    ok(`${nome}: a parte cortada, com batente e luva, tem 1 pedaço, fechado e sem trinca na luva`, q.pedacos === 1 && q.abertas === 0 && t.ruins === 0 && t.vistos > 100, `${q.pedacos} pedaço(s), ${q.abertas} abertas, ${t.vistos} vistos ${t.onde}`);
    ok(`${nome}: a luva sai 12 mm da parte`, perto(q.max[0], r.plano.partes[i].ate + 12, 0.01), q.max[0]);
    // tudo o que a placa varre do lugar dela (1 mm atrás do batente) até sair inteira: a casca convexa das duas pontas
    const varre = (placa: M) => g(k.wasm.Manifold.hull([g(placa.translate([1, 0, 0])), g(placa.translate([q.max[0] + 1 - x.min[0], 0, 0]))]));
    const passa = varre(r.w.placa), vao = passa.minGap(parte.corpo, 5);
    // sem recuo ela passa com o vão que tiver, às vezes menor que a folga (o plano avisa que talvez precise lixar)
    ok(`${nome}: no caminho todo a placa não toca em nada e o menor vão é ${r.amparo.recuo ? `a folga de ${pede}` : "maior que 0,1"}`, k.interferencia(passa, parte.corpo) < 1e-6 && vao >= (r.amparo.recuo ? pede - 0.01 : 0.1) && vao <= pede + 0.02, vao);
    if (!r.amparo.recuo) return;
    // a conferência tem de saber reprovar: a placa de antes, sem recuo, bate na luva
    const antiga = malhaDaParedeDeFogo(k, G, r.plano, semRecuo(r.amparo));
    [antiga.placa, antiga.batente, antiga.abrir].forEach(g);
    ok(`${nome}: a placa sem o recuo bateria`, k.interferencia(varre(antiga.placa), parte.corpo) > 10, n2(k.interferencia(varre(antiga.placa), parte.corpo)));
  });
}

if (grupo(6, "a placa entra por trás, medido na malha das partes cortadas")) {
  const cortes = (...l: number[]): Partial<EstruturaDaParte> => ({ cortes: l.map((valor, i) => ({ id: i + 1, modo: "mm" as const, valor })) });
  const casos: [nome: string, f: Forma, c: ComponenteAmparado, recuo: [number, number], ajustes?: AjusteAmparo[], parte?: Partial<EstruturaDaParte>][] = [
    ["tubo", TUBO, comp(FICTICIO, { x: 60, ry: 180 }), [1.09, 1.11]],
    ["tubo, 15°", TUBO, comp(FICTICIO, { x: 80, ry: 180, rz: 15 }), [1.09, 1.11]],
    ["tubo, folga de 0,6", TUBO, comp(FICTICIO, { x: 60, ry: 180 }), [1.09, 1.11], [{ componente: "motor", folga: 0.6 }]],
    // faces planas: os mesmos 0,8 + 0,3 do tubo, com o canto um pouco pior
    ["caixote de 110 × 80", secoes([0, 110, 80, 0.8], [600, 110, 80, 0.8]), comp(FICTICIO, { x: 60, ry: 180 }), [1.09, 1.12]],
    // cone de Ø100 a Ø60 em 600 e corte a 401: (413 − 296,4) ÷ 30 + 1,1 = 4,987, logo abaixo do teto de 5
    ["cone, logo abaixo do teto", secoes([0, 100, 100], [600, 60, 60]), comp(com(FICTICIO, {}, "inrunner"), { x: 300, ry: 180 }), [4.97, 5], undefined, cortes(200, 401)],
  ];
  for (const [nome, f, c, faixa, ajustes, parte] of casos) {
    const r = fazer(f, c, ajustes, G, parte);
    entraPorTras(nome, r, c, faixa);
    soltar(r);
  }
}
if (grupo(7, "o corte automático que a busca achou, medido na malha")) {
  // cone que perde `k` de raio por mm: a placa que começa em x0 encolhe (corte + 12 − x0) k + 1,1
  const conta = (corte: number, x0: number, k: number): [number, number] => { const v = (corte + 12 - x0) * k + 1.1; return [v - 0.02, v + 0.02]; };
  const conferirPlano = (nome: string, plano: PlanoDaParte, l: ComponenteAmparado[], amparos: PlanoDoAmparo[], falhas: unknown, ks: [number, number][]) => {
    ok(`${nome}: todos planejados sem corte à mão`, amparos.length === l.length, falhas);
    amparos.forEach((amparo, i) => {
      const c = l.find((x) => x.componente === amparo.componente)!, r = { plano, amparo, w: malhaDaParedeDeFogo(k, G, plano, amparo) }, [x0, afina] = ks[i];
      entraPorTras(l.length > 1 ? `${nome}, ${c.componente}` : nome, r, c, conta(plano.cortes.find((x) => x > x0)!, x0, afina));
      soltar(r);
    });
  };
  const CONE = secoes([0, 100, 100], [600, 60, 60]), nariz = comp(FICTICIO, { x: 60, ry: 180 }), meio = comp(com(FICTICIO, {}, "inrunner"), { x: 280, ry: 180 }, "do meio");
  const casos: [nome: string, f: Forma, l: ComponenteAmparado[], partes: number, ks: [number, number][], g: GeralEstrutura][] = [
    ["cone na P1S", CONE, [nariz], 3, [[60, 1 / 30]], G],
    ["cone na Kobra 3", CONE, [nariz], 3, [[60, 1 / 30]], { ...G, impressora: "acu-k3" }],
    ["cone agudo, uma parte a mais", secoes([0, 100, 100], [600, 30, 30]), [nariz], 4, [[60, 35 / 600]], G],
    ["cone com dois motores", CONE, [nariz, meio], 3, [[60, 1 / 30], [276.4, 1 / 30]], G],
  ];
  for (const [nome, f, l, partes, ks, g] of casos) {
    const { plano, r } = planejar(f, l, [], g);
    ok(`${nome}: ${partes} partes`, plano.partes.length === partes, plano.cortes);
    conferirPlano(nome, plano, l, r.amparos, r.falhas, ks);
  }
  // o caminho da placa acabava no plano do corte e deixava ali uma película de nervura: 101 e 113 tinham, 105 não
  for (const c of [101, 105, 113]) {
    const { plano, r } = planejar(CONE, [nariz], [], G, { cortes: [c, c + (600 - c) / 3, c + (2 * (600 - c)) / 3].map((valor, i) => ({ id: i + 1, modo: "mm" as const, valor })) }), w = malhaDaParedeDeFogo(k, G, plano, r.amparos[0]);
    k.escopo((g) => {
      const l = partesDaFuselagem(k, plano, g(comBatente(k, corpo(plano), w)));
      l.forEach((x) => x.corpo && g(x.corpo));
      const ruins = l.slice(0, 2).map((x) => (x.corpo ? trincas(lerStl(paraStl(x.corpo)), [c - 3, c + 14]).ruins : -1));
      ok(`corte a ${c}: nenhuma película no plano dele, dos dois lados`, ruins.join() === "0,0", ruins);
    });
    soltar({ plano, amparo: r.amparos[0], w });
  }
  // a placa que passa inteira, sem recuo, também: a fuselagem engorda para trás. A 144 a película de antes fechava a passagem
  const ENGORDA = secoes([0, 90, 80, 0.8], [400, 130, 110, 0.8]), noCaixote = comp(FICTICIO, { x: 40, ry: 180 });
  for (const c of [130, 144]) {
    const r = fazer(ENGORDA, noCaixote, [], G, { cortes: [{ id: 1, modo: "mm", valor: c }, { id: 2, modo: "mm", valor: 270 }] });
    entraPorTras(`sem recuo, corte a ${c}`, r, noCaixote, [0, 0]);
    k.escopo((g) => {
      const l = partesDaFuselagem(k, r.plano, g(comBatente(k, corpo(r.plano), r.w)));
      l.forEach((x) => x.corpo && g(x.corpo));
      const ruins = l.slice(0, 2).map((x) => (x.corpo ? trincas(lerStl(paraStl(x.corpo)), [c - 3, c + 14]).ruins : -1));
      ok(`sem recuo, corte a ${c}: nenhuma película no plano dele, dos dois lados`, ruins.join() === "0,0", ruins);
    });
    soltar(r);
  }
  // com a junta da asa na mesma fuselagem: Ø130 a Ø60 em 836 mm, tubo de Ø8
  const [asa, fus] = ["asa", "fuselagem"].map((q) => partesDoModelo("convencional").find((x) => x.tipo === q)!) as [ParamAsa & { pose: FeatureFuselagem["pose"] }, FeatureFuselagem];
  const afina = { ...fus, secoes: [[-200, 130], [636, 60]].map(([x, d], i) => ({ ...fus.secoes[0], id: i + 1, x, altura: d, largura: d, canto: 0 })) } as FeatureFuselagem;
  const ff = formaDaFuselagem(afina) as FormaFuselagem, linha = estruturaDaPartePadrao("f");
  const j = juntaDaAsa({ forma: formaDaAsa(asa) as FormaAsa, pose: asa.pose, inteira: true }, { forma: ff, pose: afina.pose }, { tubo: { ...tuboPadrao(1, 8), ate: 60 }, filete: G.filete, folga: G.folga, paredeAsa: 0.9, paredeFuselagem: 0.9 });
  const p = planoDaFuselagemComJunta(G, linha, ff, j, afina.pose), motor = comp(FICTICIO, { x: -160, ry: 180 }), r = planejarAmparos(G, linha, p, [motor]), plano = { ...p, cortes: r.cortes, partes: r.partes };
  conferirPlano("com a junta da asa", plano, [motor], r.amparos, r.falhas, [[-160, 35 / 836]]);
  k.escopo((g) => {
    const l = partesDaFuselagem(k, plano, corpo(plano));
    l.forEach((x) => x.corpo && g(x.corpo));
    const { tubo, parafuso } = plano.recebe!, com = l.filter((x, i) => [tubo.eixo[0], parafuso.eixo[0]].some((v) => v > plano.partes[i].de && v < plano.partes[i].ate));
    ok("com a junta da asa: todas as partes saem, e a junta inteira fica numa só", l.every((x) => x.corpo) && com.length === 1, l.map((x) => x.erro));
  });
}

ok("regras: placa de 3,6, reforço de 1,8 e raio de 2", perto(E, 8 * G.filete, 1e-9) && perto(REGRAS_PLACA.filetes.reforco * G.filete, W, 1e-9) && REGRAS_PLACA.raio === RAIO);
ok("regras: a placa encolhe até 5 mm de cada lado", REGRAS_PLACA.recuoMaximo === 5);

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
