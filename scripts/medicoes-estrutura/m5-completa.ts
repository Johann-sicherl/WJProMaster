// Medições 4 e 5: asa e fuselagem completas do modelo convencional de 1 m, por malha: gerar, dividir, encaixar, conferir e gravar STL.
import { mkdirSync, writeFileSync } from "node:fs";
import { partesDoModelo, type ParteAsa, type ParteFuselagem } from "../../src/aeronave/modelos";
import { agora, memoria, s1 } from "./comum";
import { memoriaMalha } from "./malha";
import { balanco, centro, cortes, fatia, dividir, estruturaAsa, estruturaFuselagem, PADRAO, type Peca, type Tipo } from "./gerar";
const tipo = (process.argv[2] ?? "casca") as Tipo, dir = process.argv[3], DENS = 1.26;
const nParede = Number(process.argv[4] ?? 0.9), OP = { ...PADRAO, parede: nParede, nervura: nParede, passo: Number(process.argv[5] ?? PADRAO.passo) };
const partes = partesDoModelo("convencional"), asa = partes.find((p) => p.nome === "Asa") as ParteAsa, fusel = partes.find((p) => p.nome === "Fuselagem") as ParteFuselagem;
/** STL binário e conferência do que foi gravado: cada aresta em dois triângulos, em sentidos opostos */
function stl(p: Peca): { bytes: Buffer; abertas: number; tri: number } {
  const g = p.corpo.getMesh(), v = g.vertProperties, t = g.triVerts, np = g.numProp, b = Buffer.alloc(84 + (t.length / 3) * 50);
  b.writeUInt32LE(t.length / 3, 80);
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) b.writeFloatLE(v[t[i + k] * np + e], 84 + (i / 3) * 50 + 12 + 12 * k + 4 * e);
  const id = new Map<string, number>(), ar = new Map<string, number>();
  for (let i = 0; i < t.length / 3; i++) {
    const q = [0, 1, 2].map((k) => { const s = b.toString("latin1", 84 + i * 50 + 12 + 12 * k, 84 + i * 50 + 24 + 12 * k); let j = id.get(s); if (j === undefined) id.set(s, (j = id.size)); return j; });
    for (const [x, y] of [[q[0], q[1]], [q[1], q[2]], [q[2], q[0]]]) if (x !== y) { const s = x < y ? `${x}_${y}` : `${y}_${x}`; ar.set(s, (ar.get(s) ?? 0) + (x < y ? 1 : -1)); }
  }
  return { bytes: b, abertas: [...ar.values()].filter(Boolean).length, tri: t.length / 3 };
}
function rodar(nome: string, eixo: 0 | 2, gera: () => { corpo: any; pele: (t: number) => any; de: number; ate: number; cavernas?: number[] }, luva: boolean) {
  const t0 = agora(), g = gera(), c0 = centro(g.corpo), t1 = agora();
  const cs = cortes(g.de, g.ate, PADRAO.mesa, [g.de, ...(g.cavernas ?? [])], PADRAO.luva);
  const pc = dividir(nome, g.corpo, eixo, g.de, g.ate, cs, g.pele, luva ? OP : { ...OP, luva: 0.001 });
  pc.forEach((p) => p.corpo.numTri());
  const t2 = agora();
  console.log(`\n# ${nome}, ${tipo}: gerar ${s1(t1 - t0)}, dividir ${s1(t2 - t1)}; inteira ${c0.v.toFixed(1)} cm³ = ${(c0.v * DENS).toFixed(0)} g, centro ${c0.c.map((x) => x.toFixed(1))}; cortes ${cs.map((x) => x.toFixed(0))}`);
  let tri = 0, mb = 0, ab = 0, tS = 0;
  pc.forEach((p, i) => {
    const t = agora(), s = stl(p), b = p.corpo.boundingBox(), bal = balanco(p), soltas = p.corpo.decompose().filter((x: any) => x.volume() > 0);
    tS += agora() - t; tri += s.tri; mb += s.bytes.length / 1048576; ab += s.abertas;
    // só o macho, longe da face do corte: a face encosta de propósito
    const folga = i && luva ? p.corpo.minGap(pc[i - 1].corpo.intersect(fatia(eixo, cs[i - 1] + 1, cs[i - 1] + 50)), 2) : NaN, cruza = i ? p.corpo.intersect(pc[i - 1].corpo).volume() : 0;
    console.log(`  ${p.nome}: ${[0, 1, 2].map((e) => (b.max[e] - b.min[e]).toFixed(0)).join("×")} mm, ${(p.corpo.volume() / 1000).toFixed(1)} cm³, ${s.tri} tri, ${s.abertas} abertas, ${soltas.length} pedaço(s)${soltas.length > 1 ? ` (${soltas.map((x: any) => (x.volume() / 1000).toFixed(2)).join("; ")})` : ""}, balanço ${bal.area.toFixed(1)} de ${bal.total.toFixed(0)} cm²${i ? `, cruza ${cruza.toFixed(3)} mm³, folga da luva ${folga.toFixed(3)}` : ""}`);
    if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${tipo}-${p.nome.replace(/ /g, "-")}.stl`, s.bytes); }
  });
  console.log(`  total ${s1(t2 - t0)} + conferir e STL ${s1(tS)}; ${tri} tri, ${mb.toFixed(1)} MB, ${ab} abertas; memória do processo ${memoria()} MB, Manifold ${memoriaMalha()} MB`);
}
const T0 = agora();
rodar("asa", 2, () => estruturaAsa(asa, tipo, OP), tipo !== "trelica");
rodar("fuselagem", 0, () => estruturaFuselagem(fusel, tipo, OP), tipo !== "trelica");
console.log(`tudo ${s1(agora() - T0)}`);
