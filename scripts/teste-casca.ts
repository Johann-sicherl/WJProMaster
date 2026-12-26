// Casca (docs/funcional/features.md §10): quando a parede não cabe, o kernel pode devolver a peça cheia, válida e sem
// erro. A árvore tem de dizer que a casca não foi feita; e a casca que cabe tem de continuar saindo certa.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import * as op from "../src/esboco/operacoes";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import type { AssinaturaFace, Feature, FeatureAsa, FeatureEsboco } from "../src/model";
import { novaFeature, novoEsboco } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));
type Filtro = (f: AssinaturaFace) => boolean;
const para = (z: number, em?: number): Filtro => (f) => !!f.normal && f.normal[2] * z > 0.99 && (em === undefined || Math.abs(f.centro[2] - em) < 1e-6);

/** Regenera a peça sem e com a casca. */
function casca(fs: Feature[], espessura: number, bocas: Filtro | null, paraFora = false) {
  const b = regenerar(copia(fs), 0.05), antes = volumeFino(pecaAtual()!);
  const faces = bocas ? b.topologia!.faces.filter(bocas).map((ass) => ({ tipo: "face", ass })) : [];
  const r = regenerar(copia([...fs, { ...novaFeature("casca", 1), id: "casca1", espessura, faces, paraFora } as Feature]), 0.05);
  return { antes, depois: volumeFino(pecaAtual()!), valida: verificar(pecaAtual()!).valida, bocas: faces.length, erro: [...b.erros, ...r.erros].map((e) => `${e.id}: ${e.mensagem}`).join(" | ") };
}
const mm3 = (c: ReturnType<typeof casca>) => `${c.antes.toFixed(1)} → ${c.depois.toFixed(1)} mm³ ${c.erro}`;
function feita(nome: string, c: ReturnType<typeof casca>, volume: number, tol = 1e-6) {
  verdade(nome, !c.erro && Math.abs(c.depois / volume - 1) <= tol, mm3(c));
}
function recusada(nome: string, c: ReturnType<typeof casca>, texto: RegExp) {
  verdade(nome, c.erro.startsWith("casca1: ") && texto.test(c.erro) && c.depois === c.antes, mm3(c));
}
const CHEIA = /não foi feita: a peça voltou cheia.*Diminua a espessura/;

function bloco(w: number, h: number, altura: number, n: number): Feature[] {
  const e = novoEsboco(n, { tipo: "plano", plano: "XY", deslocamento: 0 }) as FeatureEsboco;
  op.retangulo(e, op.ponto(e, { x: -w / 2, y: -h / 2 }), op.ponto(e, { x: w / 2, y: h / 2 }));
  return [e, { ...novaFeature("extrusao", n), esboco: e.id, profundidade: altura } as Feature];
}
function filetada(fs: Feature[], raio: number, arestas: (a: { a: number[]; b: number[] }) => boolean): Feature[] {
  const itens = regenerar(copia(fs)).topologia!.arestas.filter((a) => arestas(a as never)).map((ass) => ({ tipo: "aresta", ass }));
  return [...fs, { ...novaFeature("filete", 1), raio, itens } as unknown as Feature];
}

// ---------- caixa 40 × 20 × 10 ----------
const caixa = bloco(40, 20, 10, 1);
feita("caixa, parede 1, sem o topo", casca(caixa, 1, para(1)), 8000 - 38 * 18 * 9);
feita("caixa, parede 1, fechada", casca(caixa, 1, null), 8000 - 38 * 18 * 8);
// a parede para fora ocupa menos que a caixa cheia: o volume cai e a casca está certa
const fora = 2 * 10 * (40 + 20) + 40 * 20 + (Math.PI / 4) * (4 * 10 + 2 * (40 + 20)) + (4 * Math.PI) / 3 / 2;
feita("caixa, parede 1 para fora, sem o topo", casca(caixa, 1, para(1), true), fora, 1e-4);
feita("caixa, parede 9,9 de 10: tira só 0,4 mm³ e vale", casca(caixa, 9.9, para(1)), 8000 - 20.2 * 0.2 * 0.1);
recusada("caixa, parede 12 (maior que a altura): recusa", casca(caixa, 12, para(1)), CHEIA);
recusada("caixa, parede 5, fechada (o oco some): recusa", casca(caixa, 5, null), CHEIA);

// ---------- nervura sobre a base ----------
const comNervura = (e: number) => [...caixa, ...bloco(40, e, 30, 2)];
// o canto reentrante dos dois lados da nervura arredonda o oco por dentro (parede constante): (1 − π/4) · 38 cada
feita("nervura de 3, parede 1, sem o fundo", casca(comNervura(3), 1, para(-1)), 8000 + 40 * 3 * 20 - 38 * 18 * 9 - 38 * 1 * 20 - 2 * 38 * (1 - Math.PI / 4));
const fina = casca(comNervura(1.5), 1, para(1, 30));
recusada("nervura de 1,5, parede 1, sem o topo da nervura: recusa", fina, CHEIA);
verdade("o motivo e a espessura estão na mensagem", /casca de 1 mm.*mais fino que duas paredes/.test(fina.erro));

// ---------- para fora ----------
const todas = filetada(caixa, 2, () => true);
recusada("caixa toda filetada, para fora: recusa", casca(todas, 1, para(1), true), CHEIA);
const verticais = casca(filetada(caixa, 2, (a) => Math.abs(a.a[2] - a.b[2]) > 5), 1, para(1), true);
verdade("só as verticais filetadas, para fora: faz", !verticais.erro && verticais.depois < 0.5 * verticais.antes, mm3(verticais));

// ---------- asa afilada 230 → 140 (fuga de 0,8 e de 3 mm) ----------
function asa(fugaMinima: number): Feature[] {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", fugaMinima, inteira: false };
  const base = f.estacoes[0];
  f.estacoes = [];
  for (const l of [{ corda: 230, posicao: 0 }, { corda: 140, posicao: 500, recuo: 20 }]) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca("2412"));
  }
  return [f];
}
const pontas: Filtro = (f) => !!f.normal && Math.abs(f.normal[2]) > 0.99;
{
  const c = casca(asa(0.8), 0.9, pontas);
  recusada("asa com fuga de 0,8, parede 0,9, aberta nas pontas: recusa", c, CHEIA);
  verdade("as duas pontas foram escolhidas", c.bocas === 2);
  const g = casca(asa(3), 0.9, pontas);
  verdade("asa com fuga de 3, parede 0,9: oca e válida", !g.erro && g.valida && g.depois > 0.05 * g.antes && g.depois < 0.25 * g.antes, mm3(g));
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nCasca: tudo certo");
if (falhas) process.exit(1);
