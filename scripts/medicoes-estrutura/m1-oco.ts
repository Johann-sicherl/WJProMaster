// Medição 1: oco com espessura constante. Casca do kernel × segunda forma deslocada e subtraída.
import { makeOffset, type Face, type Shape3D } from "replicad";
import { partesDoModelo, type ParteAsa } from "../../src/aeronave/modelos";
import { volumeFino } from "../../src/kernel/avaliar";
import type { ParamAsa } from "../../src/model";
import { asaExterna, asaInterna, booleana, espessuraReal, resumo, s1, tempo } from "./comum";

const [de, ate] = (process.argv[2] ?? "0-6").split("-").map(Number);
const conv = partesDoModelo("convencional").find((p) => p.nome === "Asa") as ParteAsa;
const meia = { ...conv, inteira: false } as ParamAsa;
const est = (i: number, m: object) => ({ ...meia.estacoes[i], ...m });
const ASAS: [string, ParamAsa][] = [
  ["reta 200", { ...meia, estacoes: [est(0, {}), est(1, { corda: 200, recuo: 0 })] }],
  ["afilada 200→120", meia],
  ["afilada, torção −3°, fuga 0,8", { ...meia, estacoes: [est(0, {}), est(1, { torcao: -3 })] }],
  ["afilada 3 estações, torção, diedro", { ...meia, estacoes: [est(0, {}), est(1, { id: 3, corda: 180, posicao: 250, recuo: 5, altura: 10 }), est(1, { torcao: -4, altura: 30 })] }],
  ["enflechada 25°, torção −3°", { ...meia, estacoes: [est(0, {}), est(1, { recuo: 233, torcao: -3 })] }],
  ["fuga original (fechada em 0,25)", { ...meia, fugaMinima: 0 }],
];
const tenta = (nome: string, f: () => void) => { try { f(); } catch (e) { console.log(`${nome.padEnd(46)} FALHOU: ${String((e as Error)?.message ?? e).slice(0, 150)}`); } };

for (const [nome, p] of ASAS.slice(de, ate)) {
  const [ext, te] = tempo(() => asaExterna(p));
  console.log(`\n# ${nome}: ${(volumeFino(ext) / 1000).toFixed(1)} cm³, ${s1(te)}`);
  for (const t of (process.argv[3] ?? "0.45,0.9,1.35").split(",").map(Number)) {
    tenta(`kernel, bocas na raiz e na ponta, ${t}`, () => {
      const zf = Math.max(...ext.faces.map((f) => f.center.z)), zi = Math.min(...ext.faces.map((f) => f.center.z));
      const bocas = ext.faces.filter((f) => f.center.z > zf - 1e-6 || f.center.z < zi + 1e-6);
      const [c, tc] = tempo(() => (ext.clone() as Shape3D).shell(t, (fi) => (fi as any).inList(bocas)));
      resumo(`kernel, bocas na raiz e na ponta, ${t}`, c, tc);
    });
    if (t === 0.9) tenta(`kernel fechada, ${t}`, () => {
      const [c, tc] = tempo(() => booleana("Cut", [ext], [makeOffset(ext.clone() as unknown as Face, -t) as Shape3D]));
      resumo(`kernel fechada, ${t}`, c, tc);
    });
    tenta(`segunda asa, ${t}`, () => {
      const [i, ti] = tempo(() => asaInterna(p, t));
      const [c, tc] = tempo(() => booleana("Cut", [ext], [i]));
      const L = p.estacoes[p.estacoes.length - 1].posicao;
      // fora: pontas e a face reta do fim do oco, que não é parede de casca
      const e = t === 0.9 ? espessuraReal(ext, i, (v) => v[2] > 5 && v[2] < L - 5) : null;
      resumo(`segunda asa, ${t}`, c, ti + tc, e ? `parede ${e.min.toFixed(3)}/${e.med.toFixed(3)}/${e.max.toFixed(3)} (mín. em ${e.ondeMin.map((v) => v.toFixed(0))}; máx. em ${e.ondeMax.map((v) => v.toFixed(0))})` : "");
    });
  }
}

