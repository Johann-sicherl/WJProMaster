// Memória do kernel (wasm): a mesma reconstrução, repetida, não pode prender memória. Duas causas conhecidas: builder de
// booleana apagado sem Clear() (src/kernel/booleanas.ts) e consulta de distância apagada em vez de reaproveitada
// (src/kernel/consulta.ts); o coletor de lixo do JS não recolhe nenhuma das duas. O limite de cada peça fica entre o
// medido com as correções e o medido sem elas: sobra um resto espalhado do próprio OpenCascade (cópias, topologia).
// Confere também volume, nº de faces e nº de nomes de face, iguais aos de antes das correções.
//   tsx scripts/teste-memoria-kernel.ts [nome do caso] [repetições]     GRAVAR=arquivo.json guarda as assinaturas
import opencascade from "replicad-opencascadejs";
import { makeBox, makeCylinder, makeSphere, makeVertex, setOC, type Shape3D } from "replicad";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import * as op from "../src/esboco/operacoes";
import { comumSolidos, cortarSolido, unirSolidos } from "../src/kernel/booleanas";
import { ConsultaDistancia } from "../src/kernel/consulta";
import { regenerar } from "../src/kernel/regenerar";
import type { Feature, FeatureEsboco, Referencia } from "../src/model";
import { novaFeature, novoEsboco } from "../src/model";

const require = createRequire(import.meta.url);
let semente = 1;
// ids iguais em toda execução, para comparar os nomes de face
Math.random = () => (semente = (semente * 48271) % 2147483647) / 2147483647;
let M: any;
/** Kernel novo a cada caso: a fragmentação deixada por um não entra na conta do outro. */
async function kernelNovo() {
  M = await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
  setOC(M);
}
setFlagsFromString("--expose-gc");
const coletar = runInNewContext("gc") as () => void;

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` — ${extra}` : ""}`);
}

const MB = 1048576, total = () => (M.wasmMemory as WebAssembly.Memory).buffer.byteLength;
/**
 * Memória ocupada de verdade (MB): recolhe o lixo do JS e enche o que está livre com blocos de 64 KB até a memória
 * crescer. A própria medida mexe na memória: usar só duas vezes por kernel (antes e depois).
 */
async function ocupada(): Promise<number> {
  for (let i = 0; i < 3; i++) {
    coletar();
    await new Promise((r) => setTimeout(r, 0));
  }
  const blocos: number[] = [], t0 = total();
  while (total() === t0) blocos.push(M.___libc_malloc(65536));
  for (const b of blocos) M._emscripten_builtin_free(b);
  return (t0 - (blocos.length - 1) * 65536) / MB;
}

// ---------- peças ----------
type P = [number, number];
const nf = (tipo: Parameters<typeof novaFeature>[0], id: string, mod: object) => ({ ...novaFeature(tipo, 1), id, ...mod }) as unknown as Feature;
function ret(id: string, w: number, h: number, [x, y]: P = [0, 0]): FeatureEsboco {
  const e = { ...novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 }), id } as FeatureEsboco;
  op.retangulo(e, op.ponto(e, { x: x - w / 2, y: y - h / 2 }), op.ponto(e, { x: x + w / 2, y: y + h / 2 }));
  return e;
}
function circ(id: string, r: number, [x, y]: P): FeatureEsboco {
  const e = { ...novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 }), id } as FeatureEsboco;
  op.circulo(e, op.ponto(e, { x, y }), r);
  return e;
}
const ext = (id: string, esboco: string, profundidade: number, mod: object = {}) => nf("extrusao", id, { esboco, profundidade, ...mod });
const cortar = { operacao: "cortar", inverter: false };
const bloco: Feature[] = [ret("eb", 40, 20), ext("bloco", "eb", 10)];
const placa: Feature[] = [ret("ep", 200, 100), ext("placa", "ep", 6)];
const dir = (id: string, espacamento: number, instancias: number) => ({ ref: { tipo: "eixo", id }, inverter: false, espacamento, instancias });
const arestasDe = (fs: Feature[], quais: (a: { a: number[]; b: number[] }) => boolean) =>
  regenerar(structuredClone(fs)).topologia!.arestas.filter((a) => quais(a as never)).map((ass) => ({ tipo: "aresta", ass }));
const corpos = (fs: Feature[]): Referencia[] => regenerar(structuredClone(fs)).corpos!.map((c) => ({ tipo: "corpo", centro: c.centro, volume: c.volume }));
const dois = [...bloco, ret("e2", 20, 20, [25, 0]), ext("outro", "e2", 14, { mesclar: false })];
const varios = (): Feature[] => {
  const fs = [...bloco, ret("e2", 10, 10), ext("torre", "e2", 25), circ("e3", 3, [0, 0]), ext("furo", "e3", 25, cortar), circ("e4", 2, [-14, 0]), ext("pino", "e4", 16)];
  fs.push(nf("espelhar", "esp", { recursos: ["pino"], plano: { tipo: "plano", id: "YZ" } }));
  const quinas = arestasDe(fs, (a) => Math.abs(Math.abs(a.a[0]) - 20) < 1e-6 && Math.abs(a.a[0] - a.b[0]) < 1e-6 && Math.abs(a.a[1] - a.b[1]) < 1e-6);
  return [...fs, nf("filete", "fil", { raio: 2, itens: quinas })];
};
const CASOS: Record<string, { limite: number; esperado: [volume: number, faces: number, nomes: number]; fs: () => Feature[]; n: number }> = {
  corte: { limite: 0.12, esperado: [8000 - 160 * Math.PI, 7, 7], n: 40, fs: () => [...bloco, circ("e2", 4, [5, 0]), ext("furo", "e2", 10, cortar)] },
  fusão: { limite: 0.14, esperado: [8000 + 128 * Math.PI, 8, 8], n: 40, fs: () => [...bloco, circ("e2", 4, [5, 0]), ext("pino", "e2", 18)] },
  "combinar (comum)": { limite: 0.13, esperado: [1000, 6, 6], n: 40, fs: () => [...dois, nf("combinar", "comb", { operacao: "comum", corpos: corpos(dois) })] },
  dividir: { limite: 0.13, esperado: [8000, 11, 7], n: 40, fs: () => [...bloco, nf("dividir", "div", { ferramentas: [{ tipo: "plano", id: "YZ" }] })] },
  "padrão de 50 furos": { limite: 2, esperado: [120000 - 50 * 54 * Math.PI, 56, 8], n: 6, fs: () => [...placa, circ("e2", 3, [-90, -40]), ext("furo", "e2", 6, cortar), nf("padraoLinear", "pad", { recursos: ["furo"], dir1: dir("X", 20, 10), dir2: { ...dir("Y", 20, 5), ativa: true, somenteSemente: false } })] },
  "padrão de 50 pinos": { limite: 3, esperado: [120000 + 50 * 90 * Math.PI, 106, 9], n: 6, fs: () => [...placa, circ("e2", 3, [-90, -40]), ext("pino", "e2", 16), nf("padraoLinear", "pad", { recursos: ["pino"], dir1: dir("X", 20, 10), dir2: { ...dir("Y", 20, 5), ativa: true, somenteSemente: false } })] },
  "vários recursos": { limite: 0.9, esperado: [8909.602, 20, 15], n: 15, fs: varios },
  domo: { limite: 0.2, esperado: [3992.284, 4, 4], n: 40, fs: () => {
    const cil = [circ("e1", 10, [0, 0]), ext("cil", "e1", 10)], topo = regenerar(structuredClone(cil)).topologia!.faces.find((f) => f.normal && f.normal[2] > 0.99 && f.centro[2] > 9);
    return [...cil, nf("domo", "domo", { faces: [{ tipo: "face", ass: topo }], altura: 5 })];
  } },
  "só extrusão": { limite: 0.05, esperado: [8000, 6, 6], n: 40, fs: () => bloco },
};

/** Cada correção sozinha: repete a operação e mede o que ela prendeu ao todo. */
async function direto(nome: string, n: number, limite: number, montar: () => () => void) {
  await kernelNovo();
  const f = montar();
  f();
  const antes = await ocupada();
  for (let i = 0; i < n; i++) {
    f();
    if (i % 100 === 99) {
      coletar();
      await new Promise((k) => setTimeout(k, 0));
    }
  }
  const preso = (await ocupada()) - antes;
  verdade(`${nome} × ${n}: nada preso`, preso < limite, `${preso.toFixed(1)} MB (limite ${limite})`);
}
const [soCaso, vezes] = process.argv.slice(2), gravadas: Record<string, unknown> = {};
for (const [nome, c] of Object.entries(CASOS)) {
  if (soCaso && !nome.startsWith(soCaso)) continue;
  await kernelNovo();
  const fs = c.fs(), n = Number(vezes ?? c.n);
  const uma = () => regenerar(structuredClone(fs), 0.05);
  let r = uma();
  uma();
  const antes = await ocupada();
  let ms = 0;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    r = uma();
    ms += performance.now() - t0;
    // devolve as formas soltas, que só saem pelo coletor do JS: o que sobrar é o que o kernel prendeu
    if (i % 5 === 4) {
      coletar();
      await new Promise((k) => setTimeout(k, 0));
    }
  }
  const preso = ((await ocupada()) - antes) / n;
  const faces = r.topologia?.faces ?? [], nomes = faces.map((f) => f.nome ?? "-");
  gravadas[nome] = { arestas: r.topologia?.arestas.map((a) => [a.geom, a.meio, a.comprimento, (a as { nome?: unknown }).nome]), volume: r.volume, faces: faces.map((f) => [f.geom, f.nome, f.area, f.centro]), corpos: r.corpos?.length };
  verdade(`${nome}: memória estável`, preso < c.limite, `${preso.toFixed(3)} MB por reconstrução (limite ${c.limite}), ${(ms / n).toFixed(1)} ms, memória total ${(total() / MB).toFixed(0)} MB`);
  const [vol, nf, nn] = c.esperado, nomesDiferentes = new Set(nomes).size;
  verdade(`${nome}: mesma peça`, !r.erros.length && Math.abs((r.volume ?? 0) - vol) < 1e-3 && faces.length === nf && nomesDiferentes === nn, `${r.volume?.toFixed(3)} mm³, ${faces.length} faces, ${nomesDiferentes} nomes ${r.erros.map((e) => e.mensagem).join(" ")}`);
}
if (!soCaso) {
  await direto("união, corte e comum", 200, 15, () => {
    const a = makeBox([0, 0, 0], [40, 20, 10]) as unknown as Shape3D, b = makeCylinder(3, 30, [20, 10, -5], [0, 0, 1]) as unknown as Shape3D;
    return () => { for (const op of [unirSolidos, cortarSolido, comumSolidos]) op(a, b).delete(); };
  });
  // faces curvas: cópias, malhas e tentativas da conferência
  await direto("união, corte e comum de esferas", 60, 15, () => {
    const a = makeSphere(20) as unknown as Shape3D, b = makeSphere(15).translate([20, -15, 0]) as unknown as Shape3D;
    return () => { for (const op of [unirSolidos, cortarSolido, comumSolidos]) op(a, b).delete(); };
  });
  await direto("consulta de distância", 8000, 15, () => {
    const a = makeBox([0, 0, 0], [40, 20, 10]).faces[0], p = makeVertex([1, 2, 30]);
    return () => { const q = new ConsultaDistancia(a); q.distanceTo(p); q.delete(); };
  });
}
if (process.env.GRAVAR) writeFileSync(process.env.GRAVAR, JSON.stringify(gravadas, null, 1));
console.log(falhas ? `${falhas} falha(s)` : "Tudo certo.");
process.exit(falhas ? 1 : 0);
