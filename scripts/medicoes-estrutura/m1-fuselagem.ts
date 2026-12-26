// Medição 1, fuselagem: casca do kernel × segunda fuselagem por tabela deslocada.
import type { Shape3D } from "replicad";
import { partesDoModelo, type ParteFuselagem } from "../../src/aeronave/modelos";
import { secoesDoModelo, superficieFuselagem, type ModeloFuselagem } from "../../src/aeronave/fuselagem";
import type { FeatureFuselagem, SecaoFuselagem } from "../../src/aeronave/tipos";
import { volumeFino } from "../../src/kernel/avaliar";
import { booleana, distanciaPele, espessuraReal, fus, resumo, s1, secoesInternas, tempo } from "./comum";
const conv = (partesDoModelo("convencional").find((p) => p.nome === "Fuselagem") as ParteFuselagem).secoes;
const casos: [string, SecaoFuselagem[]][] = [["convencional 1 m", conv], ...(["aeromodelo", "caixote", "planador", "boom"] as ModeloFuselagem[]).map((m): [string, SecaoFuselagem[]] => [m, secoesDoModelo(m)])];
const [de, ate] = (process.argv[2] ?? "0-5").split("-").map(Number);
/** Medidas da pele em x, lidas da superfície do motor (e, m são o canto; aqui só altura, largura e centro). */
export function leitor(secoes: SecaoFuselagem[]) {
  const s = superficieFuselagem({ modo: "secoes", secoes, pose: { x: 0, y: 0, z: 0, giro: 0 } } as unknown as FeatureFuselagem)!;
  return (x: number) => {
    const q = s.secaoEm(x), i = Math.max(1, secoes.findIndex((v) => v.x >= x)), a = secoes[i - 1], b = secoes[i];
    return { altura: 2 * q.meiaAltura, largura: 2 * q.meiaLargura, centroY: q.centroY, canto: a.canto + ((b.canto - a.canto) * (x - a.x)) / (b.x - a.x) };
  };
}
const tenta = (nome: string, f: () => void) => { try { f(); } catch (e) { console.log(`${nome.padEnd(46)} FALHOU: ${String((e as Error)?.message ?? e).slice(0, 150)}`); } };
if (process.argv[1].includes("m1-fuselagem")) for (const [nome, sec] of casos.slice(de, ate)) {
  const [ext, te] = tempo(() => fus(sec));
  console.log(`\n# ${nome}: ${(volumeFino(ext) / 1000).toFixed(1)} cm³, ${s1(te)}`);
  const pele = superficieFuselagem({ modo: "secoes", secoes: sec } as unknown as FeatureFuselagem)!;
  const x0 = sec[0].x, x1 = sec[sec.length - 1].x;
  for (const t of (process.argv[3] ?? "0.9").split(",").map(Number)) {
    tenta(`kernel, ${t}`, () => {
      const bocas = ext.faces.filter((f) => f.geomType === "PLANE");
      if (!bocas.length) throw new Error("sem face plana para abrir");
      const [c, tc] = tempo(() => (ext.clone() as Shape3D).shell(t, (fi) => (fi as any).inList(bocas)));
      resumo(`kernel, ${t}`, c, tc);
    });
    for (const fina of process.argv[4] ? [true] : [false, true]) tenta(`segunda fuselagem ${fina ? "fina" : "mesmas seções"}, ${t}`, () => {
      const [i, ti] = tempo(() => fus(secoesInternas(sec, t, fina, leitor(sec))));
      const [c, tc] = tempo(() => booleana("Cut", [ext], [i]));
      const e = espessuraReal(ext, i, (v) => v[0] > x0 + 6 && v[0] < x1 - 6, 150, (q) => distanciaPele(q, pele));
      resumo(`segunda fuselagem ${fina ? "fina" : "mesmas seções"}, ${t}`, c, ti + tc, `parede ${e.min.toFixed(3)}/${e.med.toFixed(3)}/${e.max.toFixed(3)} (mín. em x ${e.ondeMin[0].toFixed(0)}, máx. ${e.ondeMax[0].toFixed(0)})`);
    });
  }
}
