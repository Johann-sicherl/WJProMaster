// Medição 2: nervuras na asa. Caminho A = unir placas recortadas; caminho B = tirar da asa cheia só as células vazias.
import { makeCylinder, type Shape3D } from "replicad";
import { partesDoModelo, type ParteAsa } from "../../src/aeronave/modelos";
import type { ParamAsa } from "../../src/model";
import { listarSolidos } from "../../src/kernel/topologia";
import { asaExterna, asaInterna, booleana, placa, resumo, s1, tempo } from "./comum";
import { volumeFino } from "../../src/kernel/avaliar";

const caso = process.argv[2] ?? "retas";
const p = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as ParamAsa;
const L = 500, T = 0.9, E = 0.9;
export function placasCruzadas(passo: number, esp = E): Shape3D[] {
  const out: Shape3D[] = [];
  // passo medido na envergadura; cada placa contém o eixo Y, a ±45° da envergadura
  for (const g of [45, -45]) for (let z = -100 + passo / 2; z < L + 100; z += passo) out.push(placa(100, z, 700, esp, g));
  return out;
}
export const placasRetas = (passo: number, esp = E) => Array.from({ length: Math.round(L / passo) - 1 }, (_, i) => placa(100, (i + 1) * passo, 400, esp, 0));

const [ext, te] = tempo(() => asaExterna(p)), [oco, ti] = tempo(() => asaInterna(p, T));
console.log(`externa ${s1(te)}, interna ${s1(ti)}`);
/** luva do tubo Ø8 a 28 % da corda da raiz, reta e paralela à envergadura */
const eixo = (r: number, a = -2, b = L + 4) => makeCylinder(r, b - a, [56, 5.2, a], [0, 0, 1]) as Shape3D;

if (caso === "retas" || caso === "cruz") {
  const placas = caso === "retas" ? placasRetas(62.5) : placasCruzadas(100);
  console.log(`${placas.length} placas`);
  const [a, ta] = tempo(() => {
    const maior = asaInterna(p, T - 0.3);
    const nerv = booleana("Common", [maior], placas);
    return booleana("Fuse", [booleana("Cut", [ext], [oco])], listarSolidos(nerv));
  });
  resumo(`A unir, ${caso}`, a, ta);
}
if (caso !== "alivio") {
  const placas = caso === "retas" ? placasRetas(62.5) : placasCruzadas(100);
  const [cel, tc] = tempo(() => booleana("Cut", [oco], caso === "tubo" ? [...placas, eixo(5)] : placas));
  const [b, tb] = tempo(() => booleana("Cut", [ext], caso === "tubo" ? [...listarSolidos(cel), eixo(4.1)] : listarSolidos(cel)));
  resumo(`B células, ${caso}`, b, tc + tb, `${listarSolidos(cel).length} células; células ${s1(tc)} + corte ${s1(tb)}; conta ${((volumeFino(ext) - volumeFino(cel)) / 1000).toFixed(2)}`);
}
if (caso === "alivio") {
  // miolo vazado: a nervura vira uma faixa de 5 mm presa à casca
  const placas = placasCruzadas(100);
  const [r, t] = tempo(() => {
    const miolo = asaInterna(p, T + 5, { vaoFuga: 1 });
    const cel = booleana("Cut", [oco], placas);
    const luva = eixo(5);
    const vazio = booleana("Fuse", [miolo], listarSolidos(cel));
    return booleana("Cut", [ext], [booleana("Cut", [vazio], [luva]), eixo(4.1)]);
  });
  resumo("B com miolo vazado e luva", r, t);
}
