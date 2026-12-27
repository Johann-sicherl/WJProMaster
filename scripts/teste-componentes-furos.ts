// Editor de furos da ficha própria (braço e horn), parte pura: o que se pede, o que se recusa, a origem gravada, a prévia.
// Medidas FICTÍCIAS.
import assert from "node:assert/strict";
import { conferirRegistro } from "../src/componentes/base";
import type { Categoria, Furo, Registro } from "../src/componentes/tipos";
import { coordenadas, duplicar, furoVazio, furosDaFicha, hornDuplo, lerFuros, previaDaFicha, projetar, rascunhoDeFuros, VISTAS, type LinhaFuro } from "../src/ui/furosComponentes";

const linha = (uso: Furo["uso"], campos: Partial<LinhaFuro>): LinhaFuro => ({ ...furoVazio(uso), ...campos });
const v = (n: number) => ({ v: n, f: 1, t: "medido" as const });
const ficha = (categoria: Categoria, p: Record<string, number>, furos?: Furo[]): Registro => ({
  id: `${categoria}:ficticio:x:1`, categoria, forma: "padrao", fabricante: "FICTÍCIO", modelo: "X", estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "régua FICTÍCIA", data: "2026-01-01", oficial: false }],
  p: Object.fromEntries(Object.entries(p).map(([k, n]) => [k, v(n)])),
  ...(furos ? { furos: { v: furos, f: 1, t: "catalogo" as const } } : {}),
});

// o que se pede
assert.deepEqual(coordenadas("braco", "acionamento", false).map((c) => c.eixo), ["x", "z"]);
assert.deepEqual(coordenadas("braco", "eixo", false), []);
assert.deepEqual(coordenadas("horn", "acionamento", false).map((c) => c.eixo), ["x", "y"]);
assert.deepEqual(coordenadas("horn", "acionamento", true).map((c) => c.eixo), ["x", "y", "z"]);
assert.deepEqual(coordenadas("horn", "fixacao", false).map((c) => c.eixo), ["x", "z"]);
assert.equal(hornDuplo({ forma: "duplo", p: {} }), true);
assert.equal(hornDuplo({ forma: "padrao", p: {} }), false);

// braço: a altura da placa vale para todos; vazio não vira zero
const r = rascunhoDeFuros();
r.linhas.push(linha("acionamento", { x: "10", z: "0", d: "1,6" }), linha("acionamento", { x: "1,4 cm", z: "0", d: "1,6", rosca: " M2 " }), linha("eixo", { d: "5" }));
let lidos = lerFuros("braco", false, r);
assert.match(lidos[0].motivo, /falta a altura da placa/);
assert.equal(lidos[0].furo, undefined);
assert.deepEqual(lidos[2].furo, { x: 0, y: 0, z: 0, d: 5, uso: "eixo" });
r.placa = "3";
lidos = lerFuros("braco", false, r);
assert.deepEqual(lidos.map((x) => x.motivo), ["", "", ""]);
assert.deepEqual(lidos[1].furo, { x: 14, y: 3, z: 0, d: 1.6, rosca: "M2", uso: "acionamento" });

// incompleto, ilegível, diâmetro zero, repetido
r.linhas.push(furoVazio("acionamento"), linha("acionamento", { x: "abc", z: "0", d: "0" }), duplicar(r.linhas[0]));
lidos = lerFuros("braco", false, r);
assert.match(lidos[3].motivo, /falta X, Z, o diâmetro/);
assert.match(lidos[4].motivo, /não dá para ler X "abc".*maior que zero/);
assert.match(lidos[5].motivo, /mesmo lugar do furo 1/);

// origem: lista nova é medida
const nova = furosDaFicha(undefined, lidos.slice(0, 3), 7);
assert.equal(nova.digitado, true);
assert.equal(nova.furos!.t, "medido");
assert.equal(nova.furos!.f, 7);

// cópia: intacta fica igual; tirar mantém a origem; acrescentar vira medida e diz o que veio
const base = ficha("braco", { espessura: 2, comprimentoUtil: 14 }, [{ x: 10, y: 3, z: 0, d: 1.6, uso: "acionamento" }, { x: 14, y: 3, z: 0, d: 1.6, uso: "acionamento" }]);
const copia = rascunhoDeFuros(base);
assert.equal(copia.placa, "3");
assert.strictEqual(furosDaFicha(base, lerFuros("braco", false, copia), 2).furos, base.furos);
const sem = furosDaFicha(base, lerFuros("braco", false, { ...copia, linhas: [copia.linhas[1]] }), 2);
assert.deepEqual([sem.furos!.t, sem.furos!.f, sem.furos!.v.length, sem.digitado], ["catalogo", 1, 1, false]);
const mais = furosDaFicha(base, lerFuros("braco", false, { ...copia, linhas: [...copia.linhas, linha("acionamento", { x: "-10", z: "0", d: "1,6" })] }), 2);
assert.deepEqual([mais.furos!.t, mais.furos!.f, mais.digitado], ["medido", 2, true]);
assert.match(mais.furos!.nota!, /sem mudança de: régua FICTÍCIA/);
assert.equal(furosDaFicha(base, [], 2).furos, undefined);
// mudar a altura da placa muda todos os furos da haste
const alta = lerFuros("braco", false, { ...copia, placa: "4" });
assert.deepEqual(alta.map((x) => [x.furo!.y, x.intacto]), [[4, false], [4, false]]);
// a ficha original não muda
assert.deepEqual(base.furos!.v.map((f) => f.y), [3, 3]);

// horn: z e y não pedidos saem da própria peça
const h = rascunhoDeFuros();
h.linhas.push(linha("acionamento", { x: "0", y: "14", d: "1,6" }), linha("fixacao", { x: "-7", z: "0", d: "2" }));
const lh = lerFuros("horn", false, h);
assert.deepEqual(lh.map((x) => x.furo), [{ x: 0, y: 14, z: 0, d: 1.6, uso: "acionamento" }, { x: -7, y: 0, z: 0, d: 2, uso: "fixacao" }]);

// prévia: desenha, ou diz por quê
const braco = ficha("braco", { espessura: 2, comprimentoUtil: 14 }, lidos.slice(0, 3).map((x) => x.furo!));
assert.deepEqual(conferirRegistro(braco).filter((x) => x.nivel === "erro"), []);
const pb = previaDaFicha(braco);
assert.ok("desenho" in pb);
assert.ok(projetar(pb.desenho, VISTAS.braco![0]).length > 20);
const semFuro = previaDaFicha(ficha("braco", { espessura: 2, comprimentoUtil: 14 }));
assert.ok("motivo" in semFuro && /furo de acionamento/.test(semFuro.motivo));
const ph = previaDaFicha(ficha("horn", { espessura: 2, baseComprimento: 18, baseLargura: 6, alturaUtil: 14 }, lh.map((x) => x.furo!)));
assert.ok("desenho" in ph);
for (const vista of VISTAS.horn!) assert.ok(projetar(ph.desenho, vista).length > 2);
const recusa = previaDaFicha(ficha("horn", { espessura: 2, baseComprimento: 18, baseLargura: 6, alturaUtil: 14, altura: 10 }, lh.map((x) => x.furo!)));
assert.ok("motivo" in recusa && /altura total é menor/.test(recusa.motivo));

console.log("teste-componentes-furos: ok");
