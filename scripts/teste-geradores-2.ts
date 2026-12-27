// Componentes B2c: geradores de ESC, bateria, receptor, braço e horn. Medida da ficha a 0,01 mm, simetria ou mão, teto de triângulos, furos e apoio.
// Fichas FICTÍCIAS ("Fábrica de Teste"): os números não são de produto nenhum.
import { readFileSync } from "node:fs";
import { conferir, type Malha } from "../src/aeronave/estrutura/malha";
import { conferirBase, fazerId } from "../src/componentes/base";
import { ALTERNATIVAS, CAMPOS } from "../src/componentes/campos";
import { ErroReceita, malhaDaPrimitiva, malhaDaReceita } from "../src/componentes/malha";
import { DESVIO, ehReceita, type Gerador, type Receita } from "../src/componentes/receita";
import type { ArquivoDaBase, Categoria, Furo, Registro, V3 } from "../src/componentes/tipos";
import { gerarBateria } from "../src/componentes/geradores/bateria";
import { gerarBraco } from "../src/componentes/geradores/braco";
import { gerarEsc } from "../src/componentes/geradores/esc";
import { gerarHorn } from "../src/componentes/geradores/horn";
import { gerarReceptor } from "../src/componentes/geradores/receptor";

let falhas = 0;
const ok = (nome: string, cond: boolean, det = "") => { if (!cond) falhas++; console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det && !cond ? ` (${det})` : ""}`); };
const GER: Partial<Record<Categoria, [Gerador, number]>> = { esc: [gerarEsc, 500], bateria: [gerarBateria, 400], receptor: [gerarReceptor, 400], braco: [gerarBraco, 700], horn: [gerarHorn, 600] };
type P = Record<string, number | string>;
const ficha = (c: Categoria, forma: string, p: P, furos?: Furo[]): Registro => ({
  id: fazerId(c, "Fábrica de Teste", `${c} ${forma}`), categoria: c, forma, fabricante: "Fábrica de Teste", modelo: `${c} ${forma}`, estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO: ficha inventada para o teste", data: "2026-12-27", oficial: false }],
  p: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { v, f: 1, t: "medido" }])) as Registro["p"],
  ...(furos ? { furos: { v: furos, f: 1, t: "medido" as const } } : {}),
});
const ac = (x: number, y: number, z: number, d = 1.6): Furo => ({ x, y, z, d, uso: "acionamento" }), fx = (x: number, z: number, d = 2.2): Furo => ({ x, y: 0, z, d, uso: "fixacao" });
const receita = (r: Registro): Receita => { const x = GER[r.categoria]![0](r); if (!ehReceita(x)) throw new Error(x.falta.join()); return x; };
const malhaDe = (r: Receita, nome: (n: string) => boolean): Malha => malhaDaReceita({ ...r, pecas: r.pecas.filter((p) => nome(p.nome)) }).malha;
const medir = (m: Malha) => conferir(m, { eixo: 1 });
const igual = (a: number, b: number) => Math.abs(a - b) <= 0.01;
function simetrica(m: Malha): boolean {
  const c = (x: number) => Math.round(x * 1e3) + 0, V: number[][] = [];
  for (let i = 0; i < m.pos.length; i += 3) V.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
  return V.every((a) => V.some((b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] + b[2]) < 2e-3)) && c(0) === 0;
}
function voltas(m: Malha, p: V3): number {
  let s = 0;
  for (let i = 0; i < m.tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((e) => m.pos[3 * m.tri[i + k] + e] - p[e])), e = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    const la = Math.hypot(...a), lb = Math.hypot(...b), lc = Math.hypot(...c);
    s += 2 * Math.atan2(a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]), la * lb * lc + e(a, b) * lc + e(b, c) * la + e(c, a) * lb);
  }
  return Math.round(s / (4 * Math.PI));
}
/** Vazio por dentro (menos `desvio`) e cheio logo fora do diâmetro. */
function furoCerto(m: Malha, o: V3, d: number, eixo: number, desvio = DESVIO): boolean {
  const [a, b] = [0, 1, 2].filter((k) => k !== eixo), em = (r: number, i: number): V3 => { const p = [...o] as V3; p[a] += r * Math.cos(i + 0.3); p[b] += r * Math.sin(i + 0.3); return p; };
  return voltas(m, o) === 0 && Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).every((i) => voltas(m, em(d / 2 - desvio - 0.02, i)) === 0 && voltas(m, em(d / 2 + 0.02, i)) === 1);
}

const CX = { comprimento: 60, largura: 30, altura: 14 }, HB = { espessura: 2, baseComprimento: 26, baseLargura: 18, alturaUtil: 20 };
const H3 = [ac(0, 12, 0), ac(0, 16, 0), ac(0, 20, 0)], F4 = [fx(10, 6), fx(10, -6), fx(-10, 6), fx(-10, -6)], BR = { espessura: 1.8, comprimentoUtil: 18, altura: 4.5, cuboDiametro: 8, estriasDiametro: 5.9 };
// y do furo = face da placa voltada ao servo: 1,9 deixa cubo abaixo (1,9) e acima (0,8) da placa; 2,7 encosta a placa no topo
const X3 = [10, 14, 18], cruz = [0, 1, 2, 3].flatMap((k) => X3.map((r) => ac([r, 0, -r, 0][k], 1.9, [0, r, 0, -r][k])));
/** [nome, ficha, mão esperada] */
const CASOS: [string, Registro, string?][] = [
  ["ESC caixa", ficha("esc", "caixa", CX)], ["ESC padrao", ficha("esc", "padrao", { ...CX, caboBitola: 10 })],
  ["ESC dissipador em cima", ficha("esc", "comDissipador", { ...CX, ladoDissipador: "em cima", caboBitola: 8 })], ["ESC dissipador embaixo", ficha("esc", "comDissipador", { ...CX, ladoDissipador: "embaixo" })],
  ["ESC dissipador lateral", ficha("esc", "comDissipador", { ...CX, ladoDissipador: "lateral" }), "direita"],
  ["Bateria caixa", ficha("bateria", "caixa", { comprimento: 105, largura: 34, altura: 25, massa: 180, celulas: 3, tipo: "LiPo", caboBitola: 12 })],
  ["Bateria feixe 3 × 2 deitado", ficha("bateria", "cilindrica", { comprimento: 66, largura: 55.5, altura: 37, massa: 290, celulas: 3, celulasParalelo: 2, tipo: "Li-ion" })],
  ["Bateria feixe 6 lado a lado", ficha("bateria", "cilindrica", { comprimento: 86, largura: 50, altura: 14.5, massa: 150, celulas: 6, tipo: "NiMH" })],
  ...[[10, 145], [9, 130], [20, 290]].map(([q, w]): [string, Registro] => [`Bateria feixe ${q} em fila`, ficha("bateria", "cilindrica", { comprimento: 50, largura: w, altura: 14.5, massa: 200, celulas: q, tipo: "NiMH", caboBitola: 8 })]),
  ["Bateria feixe sem número de células", ficha("bateria", "cilindrica", { comprimento: 50, largura: 58, altura: 29, massa: 150 })],
  ...["ponta", "em cima"].map((l): [string, Registro] => [`Receptor ${l}`, ficha("receptor", "caixa", { comprimento: 47, largura: 25, altura: 14, ladoConectores: l, canais: 16, antenas: 2 })]),
  ["Receptor lateral", ficha("receptor", "caixa", { comprimento: 47, largura: 25, altura: 14, ladoConectores: "lateral", canais: 8 }), "direita"],
  ["Braço simples", ficha("braco", "simples", { ...BR, comprimento: 24.5 }, X3.map((x) => ac(x, 1.9, 0)))], ["Braço duplo", ficha("braco", "bracoDuplo", { ...BR, comprimento: 41 }, X3.flatMap((x) => [ac(x, 2.7, 0), ac(-x, 2.7, 0)]))],
  ["Braço cruz", ficha("braco", "cruz", { ...BR, comprimento: 41, largura: 40 }, cruz)], ["Braço círculo", ficha("braco", "circulo", { ...BR, comprimento: 42, largura: 42 }, cruz)],
  ["Braço estrela", ficha("braco", "estrela", { ...BR, comprimento: 41 }, [0, 1, 2, 3, 4, 5].map((k) => ac(18 * Math.cos((k * Math.PI) / 3), 1.9, 18 * Math.sin((k * Math.PI) / 3))))],
  ["Braço deslocado", ficha("braco", "deslocado", { ...BR, offset: 20 }, [12, 18].map((q) => ac(q * Math.cos(0.349), 1.9, q * Math.sin(0.349)))), "direita"],
  ["Braço padrao só com o que a forma exige", ficha("braco", "padrao", { espessura: 2, comprimentoUtil: 15 }, [ac(15, 2.4, 0)])],
  ["Braço com a placa embaixo", ficha("braco", "simples", BR, [ac(18, 0, 0)])],
  ["Horn base plana", ficha("horn", "basePlana", { ...HB, altura: 23 }, [...H3, ...F4])], ["Horn base T", ficha("horn", "baseT", HB, [...H3, fx(9, 0)].concat(fx(-9, 0)))],
  ["Horn embutido", ficha("horn", "embutido", { ...HB, insercao: 8 }, H3)], ["Horn duplo", ficha("horn", "duplo", HB, [...H3.flatMap((f) => [{ ...f, z: 4 }, { ...f, z: -4 }]), fx(11, 0), fx(-11, 0)])],
  ["Horn haste roscada", ficha("horn", "hasteRoscada", { ...HB, espessura: 3 }, [ac(0, 20, 0, 2)])], ["Horn padrao sem furos", ficha("horn", "padrao", HB)],
];
for (const [nome, r, mao] of CASOS) {
  const erros = conferirBase([{ formato: "wjcomponentes", versao: 1, categoria: r.categoria, data: "2026-12-27", registros: [r] }]).filter((p) => p.nivel === "erro");
  if (erros.length) ok(`${nome}: ficha aceita pela base`, false, erros.map((e) => e.texto).join());
  try {
    const x = receita(r), { malha } = malhaDaReceita(x), c = medir(malha), nt = malha.tri.length / 3, teto = GER[r.categoria]![1];
    ok(`${nome}: ${nt} triângulos (teto ${teto})`, nt <= teto);
    ok(`${nome}: cada peça fechada e com volume positivo`, x.pecas.every((p) => { const q = medir(malhaDaPrimitiva(p.p)); return q.abertas === 0 && q.volume > 0; }));
    ok(`${nome}: ${mao ? `mão ${mao}` : "simétrico em Z"}`, x.mao === mao && simetrica(malha) === !mao, `${x.mao}`);
    const n = (k: string) => { const v = r.p[k]; return v && typeof v === "object" && !Array.isArray(v) ? (v.v as number) : NaN; }, a = x.apoio, cp = a.blocos[0];
    ok(`${nome}: assento em Y = 0, bloco do corpo sobre ele, centro de massa dentro`, a.assento.ponto.every((v) => v === 0) && igual(cp.centro[1] - cp.meia[1], 0) && a.acesso.curso > 0 && [0, 1, 2].every((k) => x.centroDeMassa[k] >= c.min[k] && x.centroDeMassa[k] <= c.max[k]));
    if (["esc", "bateria", "receptor"].includes(r.categoria)) {
      const s = medir(malhaDe(x, (q) => !/^cabo|^antena/.test(q))), D = [n("comprimento"), n("altura"), n("largura")];
      ok(`${nome}: C × L × A da ficha, na malha e no bloco`, D.every((d, k) => igual(s.max[k] - s.min[k], d) && igual(2 * cp.meia[k], d)) && igual(s.min[1], 0) && igual(s.max[2], D[2] / 2), `${s.min} ${s.max}`);
      ok(`${nome}: saídas na face do corpo, para fora`, a.saidas.length > 0 && a.saidas.every((q) => { const i = q.direcao.findIndex((v) => v !== 0); return igual(q.ponto[i], cp.centro[i] + q.direcao[i] * cp.meia[i]) && q.largura > 0 && q.altura > 0; }));
    } else if (r.categoria === "braco") {
      const placa = malhaDe(x, (q) => q === "placa"), s = medir(placa), y = (s.min[1] + s.max[1]) / 2, y0 = r.furos!.v[0].y, y1 = y0 + n("espessura"), alto = r.p.altura ? n("altura") : y1;
      const anel = (yy: number) => voltas(malha, [0.4, yy, 3.3]) === 1;
      ok(`${nome}: placa no y da ficha, cubo de Y = 0 ao topo`, igual(s.min[1], y0) && igual(s.max[1], y1) && igual(c.min[1], 0) && igual(c.max[1], alto) && igual(2 * cp.meia[1], alto) && (y0 === 0 || anel(y0 / 2)) && (alto - y1 < 0.01 || anel((y1 + alto) / 2)), `placa ${s.min[1]} a ${s.max[1]}, tudo ${c.min[1]} a ${c.max[1]}`);
      ok(`${nome}: espessura, altura e totais da ficha`, igual(s.max[1] - s.min[1], n("espessura")) && (!r.p.altura || igual(c.max[1] - c.min[1], n("altura"))) && (!r.p.comprimento || igual(c.max[0] - c.min[0], n("comprimento"))) && (!r.p.largura || igual(c.max[2] - c.min[2], n("largura"))), `${c.min} ${c.max}`);
      ok(`${nome}: ${r.furos!.v.length} furos no lugar, na malha e no apoio`, r.furos!.v.every((f) => furoCerto(placa, [f.x, y, f.z], f.d, 1, 0.25)) && a.furos.length === r.furos!.v.length && JSON.stringify(a.furos) === JSON.stringify(r.furos!.v));
    } else {
      const fin = malhaDe(x, (q) => /^aleta|^terminal/.test(q)), base = malhaDe(x, (q) => q === "base"), b = medir(base), f = medir(fin), haste = r.forma === "hasteRoscada";
      ok(`${nome}: base, espessura e altura da ficha`, igual(b.max[0] - b.min[0], 26) && igual(b.max[2] - b.min[2], 18) && (haste || igual(b.max[1], n("espessura"))) && f.max[1] >= 20 && (!r.p.altura || igual(f.max[1], n("altura"))));
      ok(`${nome}: furos no lugar, na aleta e na base`, a.furos.every((q) => (q.uso === "fixacao" ? furoCerto(base, [q.x, b.max[1] / 2, q.z], q.d, 1, 0.25) && voltas(fin, [q.x, b.max[1] - 0.1, q.z]) === 0 : furoCerto(fin, [q.x, q.y, q.z], q.d, 2, 0.25))));
      if (r.forma === "embutido") ok(`${nome}: entra 8 mm`, igual(c.min[1], -8) && igual(a.blocos[2].centro[1] - a.blocos[2].meia[1], -8));
    }
  } catch (e) { ok(`${nome}: gera sem erro`, false, (e as Error).message); }
}
const ilus = (r: Registro) => receita(r).apoio.ilustrativas, fora = (r: Registro) => ilus(r).filter((k) => k !== "saidaDoFio" && !(k in CAMPOS[r.categoria]));
const ruins = CASOS.filter(([, r]) => fora(r).length || new Set(ilus(r)).size !== ilus(r).length);
ok("ilustrativas: só chaves de CAMPOS (ou saidaDoFio), sem repetir", !ruins.length, ruins.map(([n, r]) => `${n}: ${ilus(r)}`).join(" | "));
ok("ilustrativas: lado do dissipador e dos conectores só quando faltam", ilus(ficha("esc", "comDissipador", CX)).includes("ladoDissipador") && !ilus(CASOS[2][1]).includes("ladoDissipador") && ilus(ficha("receptor", "caixa", CX)).includes("ladoConectores") && !ilus(CASOS[12][1]).includes("ladoConectores"));
ok("cargas: nenhum traz o peso, que depende da posição na aeronave", CASOS.every(([, r]) => receita(r).apoio.cargas.every((c) => c.que !== "peso")));
{ // furo nunca é inventado
  const horn = (forma: string, p: P = {}, furos?: Furo[]) => ficha("horn", forma, { ...HB, ...p }, furos), furosNaMalha = (r: Registro) => receita(r).pecas.reduce((k, p) => k + (p.p.tipo === "extrusao" ? p.p.furos?.length ?? 0 : 0), 0);
  for (const forma of ["basePlana", "baseT", "embutido", "duplo", "hasteRoscada"]) {
    const so = horn(forma), conta = horn(forma, { furosQuantidade: 3, furosEntre: 3, furosFixacaoQuantidade: 4, furosFixacaoEntre: 18, furoFixacaoDiametro: 2 });
    ok(`horn ${forma} sem a lista de furos: nenhum furo, nem com quantidade, distância e diâmetro`, [so, conta].every((r) => furosNaMalha(r) === 0 && !receita(r).apoio.furos.length), `${furosNaMalha(so)} e ${furosNaMalha(conta)}`);
    ok(`horn ${forma}: a quantidade sem as posições entra em ilustrativas`, ["furosQuantidade", "furosFixacaoQuantidade"].every((k) => ilus(conta).includes(k) && !ilus(so).includes(k)), ilus(conta).join());
    ok(`horn ${forma} sem furos: fechado, simétrico e até a altura útil`, (() => { const x = receita(so), m = malhaDaReceita(x).malha, c = medir(m); return c.abertas === 0 && c.max[1] >= 20 && simetrica(m) && !x.mao; })());
  }
  ok("horn sem furos com a altura total igual à útil: fechado e com 20 de altura", (() => { const c = medir(malhaDaReceita(receita(horn("basePlana", { altura: 20 }))).malha); return c.abertas === 0 && igual(c.max[1], 20); })());
  ok("horn só com a fixação na ficha: só ela sai furada", furosNaMalha(horn("basePlana", {}, F4)) === 4 && receita(horn("basePlana", {}, F4)).apoio.furos.length === 4);
  ok("Apoio.furos é a lista da ficha", CASOS.every(([, r]) => JSON.stringify(receita(r).apoio.furos) === JSON.stringify(r.furos?.v ?? [])));
  ok("braço sem o diâmetro da estria: cubo sem furo no eixo", voltas(malhaDaReceita(receita(ficha("braco", "simples", { ...BR, estriasDiametro: "na" }, [ac(18, 1.9, 0)]))).malha, [0.03, 2.5, 0.02]) === 1);
}
const recusa = (nome: string, r: Registro, parte: string) => {
  let msg = "aceitou";
  try { malhaDaReceita(receita(r)); } catch (e) { msg = e instanceof ErroReceita ? e.message : `erro de outro tipo: ${e}`; }
  ok(`recusa ${nome}`, msg.includes(parte), msg);
};
recusa("braço com furos em alturas diferentes", ficha("braco", "simples", BR, [ac(14, 1.9, 0), ac(18, 2.4, 0)]), "alturas (y) diferentes");
recusa("braço com a placa acima do topo do cubo", ficha("braco", "simples", BR, [ac(18, 3, 0)]), "topo do cubo");
recusa("braço com a placa abaixo do cubo", ficha("braco", "simples", BR, [ac(18, -1, 0)]), "abaixo do cubo");
recusa("horn mais baixo que a altura útil", ficha("horn", "basePlana", { ...HB, altura: 18 }), "altura útil");
recusa("horn com furo que passa do topo", ficha("horn", "basePlana", { ...HB, altura: 20.4 }, H3), "passa do topo");
for (const [c, p, furos] of [["esc", CX], ["bateria", { ...CX, massa: 100 }], ["receptor", CX], ["braco", BR, [ac(18, 1.9, 0)]], ["horn", HB]] as [Categoria, P, Furo[]?][]) {
  const chaves = c === "braco" ? ["espessura", "comprimentoUtil"] : Object.keys(p);
  const ruim = chaves.filter((k) => { const q = { ...p }; delete q[k]; const x = GER[c]![0](ficha(c, "padrao", q, furos)); return ehReceita(x) || x.falta.length !== 1; });
  ok(`${c}: sem uma medida da forma, diz só a que falta (${chaves.length} medidas)`, !ruim.length, ruim.join());
  const dupla = chaves.filter((k) => { const q = ficha(c, "padrao", p, furos), v = q.p[k] as { v: number; f: number; t: "medido" }; q.p[k] = [v, { ...v, v: v.v + 1 }]; try { const x = GER[c]![0](q); return ehReceita(x) || x.falta.join() !== CAMPOS[c][k].rotulo; } catch { return true; } });
  ok(`${c}: dois valores para uma medida da forma contam como falta dela`, !dupla.length, dupla.join());
}
{ const x = gerarBraco(ficha("braco", "simples", BR)); ok("braço sem furos: recusa pela posição dos furos", !ehReceita(x) && /furo/i.test(x.falta.join())); }
// fichas reais: nenhum valor fixado aqui, porque a releitura pode corrigi-los
for (const c of Object.keys(GER) as Categoria[]) {
  const { registros } = JSON.parse(readFileSync(new URL(`../src/componentes/dados/${c}.json`, import.meta.url), "utf8")) as ArquivoDaBase, [gerar, teto] = GER[c]!;
  const rotulos = [...Object.values(CAMPOS[c]), ...ALTERNATIVAS.filter((a) => a.categoria === c)].filter((x) => x.exige === "forma").map((x) => x.rotulo), erros: string[] = [];
  let desenham = 0;
  for (const r of registros) try {
    const x = gerar(r);
    if (!ehReceita(x)) { if (!x.falta.length || x.falta.some((f) => !rotulos.includes(f))) erros.push(`${r.id}: falta "${x.falta}"`); continue; }
    desenham++;
    const { malha } = malhaDaReceita(x), abertas = x.pecas.filter((p) => { const q = medir(malhaDaPrimitiva(p.p)); return q.abertas !== 0 || !(q.volume > 0); });
    if (abertas.length || malha.tri.length / 3 > teto || fora(r).length || JSON.stringify(x.apoio.furos) !== JSON.stringify(r.furos?.v ?? [])) erros.push(`${r.id}: ${malha.tri.length / 3} triângulos, abertas: ${abertas.map((p) => p.nome)}, ilustrativas: ${fora(r)}`);
    if (c === "braco") { const s = medir(malhaDe(x, (q) => q === "placa")), f = r.furos!.v.filter((q) => q.uso === "acionamento"); if (!f.every((q) => igual(q.y, s.min[1]))) erros.push(`${r.id}: placa em ${s.min[1]}, furos em ${f[0].y}`); }
  } catch (e) { erros.push(`${r.id}: ${(e as Error).message}`); }
  ok(`fichas reais de ${c}: ${desenham} de ${registros.length} desenham, as outras dizem o que falta`, registros.length > 0 && !erros.length, erros.join(" | "));
}
if (falhas) { console.error(`\n${falhas} falha(s)`); process.exit(1); }
console.log("\ngeradores de ESC, bateria, receptor, braço e horn: tudo certo");
