// Contas do arraste da Aeronave (src/aeronave/arraste.ts).
import { deltaNoEixo, deltaNoPlano, eixosDaVista, facesDaParte, passoDoZoom, posicaoArrastada, textoPosicao, valorArrastado } from "../src/aeronave/arraste";
import { aplicarPose } from "../src/aeronave/fuselagem";

let falhas = 0, total = 0;
const ok = (nome: string, cond: boolean, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const ordenado = (f: ReturnType<typeof facesDaParte>) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]));

// ---------- vistas ----------
ok("de frente (olhando em X) move em Y e Z", igual(eixosDaVista([1, 0, 0]), ["y", "z"]) && igual(eixosDaVista([-1, 0, 0]), ["y", "z"]));
ok("de lado move em X e Y; de cima, em X e Z", igual(eixosDaVista([0, 0, -1]), ["x", "y"]) && igual(eixosDaVista([0, -1, 0]), ["x", "z"]));
ok("vista inclinada: setas", eixosDaVista([1, 1, 1]) === null && eixosDaVista([1, 0.1, 0]) === null);

// ---------- passo e encaixe (escolhas nossas) ----------
ok("passo cresce ao afastar: 1-2-5, mínimo 0,1 mm", passoDoZoom(100) === 0.1 && passoDoZoom(3) === 1 && passoDoZoom(1) === 5 && passoDoZoom(0.1) === 50 && passoDoZoom(12) === 0.5,
  [100, 3, 1, 0.1, 12].map(passoDoZoom).join(" "));
ok("arredonda o valor ao passo", valorArrastado(10, 7.3, 3) === 17 && valorArrastado(12.37, 20, 3) === 32);
ok("encaixa no zero a até 10 px", valorArrastado(240, -238, 3) === 0 && valorArrastado(240, -235, 3) === 5);
ok("Shift solta passo e encaixe", valorArrastado(240, -238.123, 3, true) === 1.88);
ok("menos de meio passo não arredonda o que foi digitado", valorArrastado(12.37, 0.3, 3) === 12.37 && valorArrastado(0.4, 0, 3) === 0.4);

// ---------- eixos presos ----------
const de = { x: 1.25, y: 2, z: 3 };
const p = posicaoArrastada(de, { y: 10, z: 10 }, 3, { z: "Z segue Vao" });
ok("eixo preso e eixo fora do arraste não mudam", p.x === 1.25 && p.y === 12 && p.z === 3, textoPosicao(p));

// ---------- projeção ----------
const par = deltaNoPlano({ x: 30, y: -15 }, { x: 3, y: 0 }, { x: 0, y: -3 });
ok("ponteiro → mm nos dois eixos da tela", igual(par, [10, 5]), JSON.stringify(par));
ok("eixos paralelos na tela: nada", deltaNoPlano({ x: 1, y: 1 }, { x: 1, y: 0 }, { x: 2, y: 0 }) === null);
ok("seta: só a componente ao longo do eixo; eixo de topo não arrasta", deltaNoEixo({ x: 30, y: 99 }, { x: 3, y: 0 }) === 10 && deltaNoEixo({ x: 1, y: 1 }, { x: 0, y: 0 }) === null);

// ---------- digitada = arrastada ----------
for (const giro of [0, 90, 35]) {
  const antes = { x: 100, y: 0, z: 40, giro }, depois = { ...antes, ...posicaoArrastada(antes, { x: 30, y: -20 }, 3) };
  const a = aplicarPose(antes, [5, 7, 11]), b = aplicarPose(depois, [5, 7, 11]);
  ok(`giro ${giro}: a parte anda nos eixos da peça, o mesmo tanto da coordenada`, b.every((v, i) => Math.abs(v - a[i] - [30, -20, 0][i]) < 1e-9) && depois.x === 130 && depois.y === -20);
}

// ---------- o que se move ----------
// 0,1 = fuselagem · 2,3 = asa · 4 = filete na asa · 5,6 = cópia da asa · 7 = carenagem
const nomes = ["f1:esquerda", "f1:direita", "a1:extradorso2", "a1:extradorso2E", "r9:x", "a1:extradorso2M", "a1:extradorso2EM", "c1:cima"];
const base = {
  parte: { id: "a1", tipo: "asa" as const }, carenagens: ["c1"], outras: ["f1"], nomes,
  facesPorRecurso: { a1: [2, 3, 5, 6], f1: [0, 1], c1: [7], r9: [4] },
  corpos: [{ faces: [0, 1] }, { faces: [2, 3, 4] }, { faces: [5, 6] }, { faces: [7] }],
};
let f = ordenado(facesDaParte(base));
ok("asa: corpo dela (com o filete), cópia à parte e carenagem some", igual(f, { mover: [2, 3, 4], espelho: [5, 6], ocultar: [7] }), JSON.stringify(f));
f = ordenado(facesDaParte({ ...base, corpos: [{ faces: [0, 1, 2, 3, 5, 6, 7] }] }));
ok("unida à fuselagem: só as faces dela", igual(f, { mover: [2, 3], espelho: [5, 6], ocultar: [7] }), JSON.stringify(f));
f = ordenado(facesDaParte({ ...base, parte: { id: "f1", tipo: "fuselagem" }, outras: ["a1"] }));
ok("fuselagem: não leva a asa", igual(f, { mover: [0, 1], espelho: [], ocultar: [7] }), JSON.stringify(f));
f = ordenado(facesDaParte({ ...base, parte: { id: "f1", tipo: "fuselagem" }, outras: ["a1"], carenagens: [], nomes: ["f1:casco", "f1:cascoE"], facesPorRecurso: { f1: [0, 1] }, corpos: [{ faces: [0] }, { faces: [1] }] }));
ok("dois booms: o segundo espelha", igual(f, { mover: [0], espelho: [1], ocultar: [] }), JSON.stringify(f));

console.log(`\n${total - falhas}/${total}`);
if (falhas) process.exit(1);
