// O que a tela mostra da Estrutura (src/aeronave/estrutura/resumo.ts): nomes, estado, botão, formas cobertas, o que
// cancela a geração e a malha sem a estrutura. Sem kernel.
import { acaoDeGerar, avisosJuntos, fracaoDoProgresso, malhaSemEstrutura, nomeDaPeca, nomeDoCorpo, partesCobertas, retratoDaGeracao, textoDaPeca, textoDoProgresso, textoDoTotal, tomDaPeca } from "../src/aeronave/estrutura/resumo";
import { estruturaNeutra } from "../src/aeronave/estrutura/regras";
import type { ParteDaEstrutura, PecaDaEstrutura, ResultadoEstrutura } from "../src/kernel/estrutura";
import { novaFeature, type Feature } from "../src/model";

let falhas = 0;
const verdade = (n: string, c: boolean, x = "") => { if (!c) falhas++; console.log(`${c ? "ok  " : "FALHA"} ${n}${c || !x ? "" : ` (${x})`}`); };
const peca = (numero: number, copia: number | undefined, o: Partial<PecaDaEstrutura> = {}): PecaDaEstrutura =>
  ({ numero, copia, volume: 1000, massa: 20, centro: [0, 0, 0], tamanho: [1, 1, 1], impressao: { altura: 201.4, mesa: [184.6, 24], giro: 0 }, ...o });
const parte = (nome: string, pecas: PecaDaEstrutura[], o: Partial<ParteDaEstrutura> = {}): ParteDaEstrutura => ({ parte: nome.toLowerCase(), nome, estado: "pronta", oferecerCasca: false, avisos: [], pecas, ...o });
const res = (partes: ParteDaEstrutura[], o: Partial<ResultadoEstrutura> = {}): ResultadoEstrutura => ({ estado: "pronta", partes, avisos: [], massa: 100, ...o });

const asa = parte("Asa", [peca(1, 0, { lado: "esquerda" }), peca(2, 1, { lado: "esquerda" }), peca(1, 2, { lado: "direita" }), peca(2, 3, { lado: "direita" })], { avisos: ["fino", "outro"] });
const deriva = parte("Deriva", [peca(1, 4)], { avisos: ["fino"] }), r = res([asa, deriva]);
verdade("nome com lado e contagem por lado", nomeDaPeca(asa, asa.pecas[3]) === "Asa · direita 2 de 2", nomeDaPeca(asa, asa.pecas[3]));
verdade("peça única não repete o nome do sólido", nomeDoCorpo(r, 4) === "Deriva · peça única");
verdade("corpo que não é da estrutura", nomeDoCorpo(r, 9) === undefined && nomeDoCorpo(undefined, 0) === undefined);
verdade("vizinhas em tons diferentes", tomDaPeca(r, 0) !== tomDaPeca(r, 1) && tomDaPeca(r, 0) === tomDaPeca(r, 2));
verdade("medidas e massa em pt-BR", textoDaPeca(asa.pecas[0]) === "185 × 24 mm na mesa, 201 mm de altura · 20 g", textoDaPeca(asa.pecas[0]));
verdade("total", textoDoTotal(r).startsWith("5 peças, 100 g em PLA") && textoDoTotal(res([])) === "");
verdade("mesmo aviso uma vez só", JSON.stringify([...avisosJuntos(r.partes)]) === JSON.stringify([["fino", ["Asa", "Deriva"]], ["outro", ["Asa"]]]));
verdade("progresso", textoDoProgresso(null) === "Preparando…" && textoDoProgresso({ feitas: 1, total: 4, parte: "Asa", etapa: "cortes" }) === "Asa: cortando em peças (2 de 4)" && fracaoDoProgresso({ feitas: 1, total: 4, parte: "Asa", etapa: "cortes" }) === 0.375);

const comErro = parte("Asa", [peca(1, 0), peca(2, undefined, { erro: "não coube" })]);
verdade("botão: gerar, atualizar, tentar de novo, em dia", acaoDeGerar(undefined) === "Gerar estrutura" && acaoDeGerar(res([], { estado: "naoGerada" })) === "Gerar estrutura" && acaoDeGerar(res([asa], { estado: "desatualizada" })) === "Atualizar estrutura"
  && acaoDeGerar(res([comErro])) === "Tentar de novo" && acaoDeGerar(res([parte("X", [], { estado: "falhou" })])) === "Tentar de novo" && acaoDeGerar(r) === null);
verdade("forma só sai da frente com todas as peças prontas", partesCobertas(r).join() === "asa,deriva" && !partesCobertas(res([comErro, parte("Y", [], { estado: "desatualizada" })])).length);

const aer = { ...novaFeature("aeronave", 1), id: "g" } as Feature, a = { ...novaFeature("asa", 1), id: "a", aeronave: "g" } as Feature, solta = { ...novaFeature("asa", 2), id: "s" } as Feature;
const e = { ...novaFeature("estrutura", 1), ...estruturaNeutra(), id: "e", aeronave: "g" } as Feature, fs = [aer, a, solta, e], base = retratoDaGeracao("e", fs);
const com = (id: string, o: object) => retratoDaGeracao("e", fs.map((f) => (f.id === id ? { ...f, ...o } : f) as Feature));
verdade("nome, posição e parte de fora não cancelam a geração", [com("a", { nome: "Outra" }), com("a", { pose: { x: 5, y: 0, z: 0, giro: 0 } }), com("s", { incidencia: 9 }), com("g", { unir: "sempre" })].every((x) => x === base));
verdade("parte, supressão, grupo e campos da estrutura cancelam", [com("a", { incidencia: 9 }), com("a", { suprimida: true }), com("g", { suprimida: true }), com("e", { paredes: 3 })].every((x) => x !== base) && retratoDaGeracao("e", [aer, a]) === "");

const m = { vertices: new Float32Array(18), normais: new Float32Array(18), triangulos: new Uint32Array([0, 1, 2, 3, 4, 5]) }, f = malhaSemEstrutura(m, 3)!;
verdade("malha sem a estrutura: só os triângulos e vértices do sólido", f.triangulos.length === 3 && f.vertices.length === 9 && f.normais.length === 9 && m.triangulos.length === 6);
verdade("sem estrutura é a mesma malha; só estrutura é nada", malhaSemEstrutura(m, 6) === m && malhaSemEstrutura(m, 0) === null);
console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
