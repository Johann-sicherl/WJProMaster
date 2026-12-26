// As partes geradas passam no motor do WJSlicer3D (P1S, PLA, 2 paredes, sem suporte): tempo, massa e o quanto do volume sai.
import { readFileSync } from "node:fs";
import { ajustesPadrao, estimar } from "../../src/slicer/fatiar";
import { maquinaPorId, materialDa } from "../../src/slicer/perfis";
const eixo = Number(process.argv[2]), maq = maquinaPorId("bbl-p1s"), mat = materialDa(maq, "pla");
for (const arq of process.argv.slice(3)) for (const [nome, extra, paredes] of [["clássico, 2 paredes", {}, 2], ["largura variável, 2 paredes", { geradorParedes: "larguraVariavel" as const }, 2]] as const) {
  const b = readFileSync(arq), n = b.readUInt32LE(80), id = new Map<string, number>(), pos: number[] = [], tri: number[] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const o = 84 + i * 50 + 12 + 12 * k, s = b.toString("latin1", o, o + 12);
    let j = id.get(s);
    if (j === undefined) { id.set(s, (j = id.size)); const q = [0, 4, 8].map((d) => b.readFloatLE(o + d)); pos.push(...(eixo === 2 ? q : [q[1], q[2], q[0]])); }
    tri.push(j);
  }
  for (const e of [0, 1, 2]) { let m = Infinity; for (let i = e; i < pos.length; i += 3) m = Math.min(m, pos[i]); for (let i = e; i < pos.length; i += 3) pos[i] -= m; }
  const m2 = { ...maq, processo: { ...maq.processo, ...extra } }, t0 = performance.now();
  const r = estimar({ pos: Float32Array.from(pos), tri: Uint32Array.from(tri) }, m2, mat, { ...ajustesPadrao(m2.processo), paredes });
  console.log(`${arq.split("/").slice(-2).join("/")} ${nome}: ${(r.tempoS / 3600).toFixed(2)} h, ${r.massaG.toFixed(0)} g, material ÷ peça ${(100 * r.volumeMm3 / mat.fluxo / (r.volumePeca ?? NaN)).toFixed(0)} %, ${r.camadas} camadas, conta em ${((performance.now() - t0) / 1000).toFixed(1)} s ${r.avisos.join("; ")}`);
}
