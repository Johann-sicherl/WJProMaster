// medida.ts <pasta do repositório>: tempo (ms, menor e mediana) das booleanas e de peças inteiras
import opencascade from "replicad-opencascadejs";
import { makeBox, makeCylinder, makeSphere, setOC } from "replicad";
import { createRequire } from "node:module";
const R = process.argv[2], require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const { unirSolidos, cortarSolido, comumSolidos } = await import(`${R}/src/kernel/booleanas.ts`);
const { regenerar, definirSolverEsboco } = await import(`${R}/src/kernel/regenerar.ts`);
const { SolverEsboco } = await import(`${R}/src/esboco/solver.ts`);
const { documentoExemplo } = await import(`${R}/src/model.ts`);
const { partesDoModelo, PONTOS_DE_PARTIDA } = await import(`${R}/src/aeronave/modelos.ts`);
const { carenagensQueFaltam } = await import(`${R}/src/aeronave/juncoes.ts`);
definirSolverEsboco(await SolverEsboco.criar());
const cx = (a: any, b: any) => makeBox(a, b) as any, cil = (r: number, l: number, p: any, d: any) => makeCylinder(r, l, p, d) as any;
function medir(nome: string, preparar: () => any, op: (x: any) => any, n: number) {
  const t: number[] = [];
  for (let i = -2; i < n; i++) { const x = preparar(), t0 = performance.now(), r = op(x), d = performance.now() - t0; if (i >= 0) t.push(d); r?.delete?.(); }
  t.sort((a, b) => a - b);
  console.log(`${nome}\t${t[0].toFixed(1)}\t${t[t.length >> 1].toFixed(1)}`);
}
const placa = () => { let p = cx([0, 0, 0], [100, 60, 10]); for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) p = cortarSolido(p, cil(3, 20, [8 + 12 * i, 8 + 11 * j, -5], [0, 0, 1])); return p; };
const bloco = () => cx([-30, -30, -30], [30, 30, 30]), P = placa(), furado = cortarSolido(bloco(), cil(10, 80, [0, 0, -40], [0, 0, 1]));
const N = 25;
medir("bloco − cilindro", () => [bloco(), cil(8, 80, [0, 0, -40], [0, 0, 1])], ([a, b]) => cortarSolido(a, b), N);
medir("bloco ∪ bloco", () => [bloco(), cx([0, 0, 0], [50, 50, 50])], ([a, b]) => unirSolidos(a, b), N);
medir("placa 40 furos − furo", () => [P.clone(), cil(1.5, 20, [14, 13.5, -5], [0, 0, 1])], ([a, b]) => cortarSolido(a, b), N);
medir("placa 40 furos − furo transversal", () => [P.clone(), cil(2, 120, [-10, 8, 5], [1, 0, 0])], ([a, b]) => cortarSolido(a, b), 9);
medir("bloco furado − furo cruzado", () => [furado.clone(), cil(6, 80, [-40, 0, 0], [1, 0, 0])], ([a, b]) => cortarSolido(a, b), N);
medir("esfera R20 − esfera R15", () => [makeSphere(20), (makeSphere(15) as any).translate([12, 0, 6])], ([a, b]) => cortarSolido(a, b), N);
medir("esfera R20 ∩ caixa x ≥ 15", () => [makeSphere(20), cx([15, -30, -30], [40, 30, 30])], ([a, b]) => comumSolidos(a, b), N);
medir("placa 40 furos − esfera", () => [P.clone(), (makeSphere(8) as any).translate([50, 30, 12])], ([a, b]) => cortarSolido(a, b), N);
medir("peça de exemplo inteira", () => documentoExemplo().features, (f) => { const r = regenerar(f); if (r.erros.length) throw new Error(JSON.stringify(r.erros)); }, 15);
const chaves = Array.isArray(PONTOS_DE_PARTIDA) ? PONTOS_DE_PARTIDA : Object.keys(PONTOS_DE_PARTIDA);
for (const unir of ["aoExportar", "sempre"]) {
  const k = chaves[0], partes = partesDoModelo(k[0]);
  const fs: any[] = [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: true, unir }, ...partes.map((p: any, i: number) => ({ ...p, id: `p${i}`, suprimida: false, aeronave: "g" }))];
  fs.push(...carenagensQueFaltam(fs).map((c: any) => c.carenagem));
  medir(`aeronave ${k[0]} ${unir}`, () => structuredClone(fs), (f) => { const r = regenerar(f); if (r.erros.length) console.log("ERROS", JSON.stringify(r.erros).slice(0, 200)); }, 3);
}
process.exit(0);
