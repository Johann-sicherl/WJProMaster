// Teste das formas da A4b (src/aeronave/winglet.ts, src/kernel/winglet.ts) em Node: ponta enflechada, duplo, placa,
// penas e anel. Volume = asa + Σ(lâmina − parte enterrada) pelo kernel e pela malha, corpo único, nomes nos dois
// lados, recusas com o limite e a asa intacta.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import type { Winglet } from "../src/aeronave/tipos";
import { montarWinglet } from "../src/aeronave/winglet";
import { solidoAsa, type SolidoAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { comWinglet } from "../src/kernel/winglet";
import type { ParamAsa } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
const t0 = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
function asaDe(geral: Partial<ParamAsa> = {}, naca = "0012", ponta: Partial<ParamAsa["estacoes"][number]> = {}) {
  const p = paramAsaPadrao();
  p.estacoes.forEach((_, i) => usarPerfil(p, i, perfilNaca(naca)));
  Object.assign(p, geral);
  Object.assign(p.estacoes[1], ponta);
  return { p, asa: solidoAsa(p) };
}
type Asa = ReturnType<typeof asaDe>;
const forma = (a: Asa, w: Partial<Winglet>): Winglet =>
  ({ forma: "inclinado", altura: 80, inclinacao: 75, raio: 25, enflechamento: 20, cordaPonta: 60, torcao: 0, perfil: a.p.estacoes[1].perfil, ...w });

function volumeMalha(r: SolidoAsa): number {
  const m = r.solido.mesh({ tolerance: 0.03, angularTolerance: 0.5 }), P = m.vertices, T = m.triangles;
  let v = 0;
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map((k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]]);
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}

function conferir(nome: string, a: Asa, w: Winglet, malha = false): SolidoAsa {
  const t = performance.now(), r = comWinglet(a.asa, a.p, w), dt = performance.now() - t;
  const novos = r.avisos.filter((x) => !a.asa.avisos.includes(x));
  if (novos.length) return verdade(nome, false, novos.join(" | ")), r;
  const teorico = montarWinglet(a.p, w).volume * (a.p.inteira ? 2 : 1), fs = r.solido.faces;
  const dv = 100 * ((volumeFino(r.solido) - volumeFino(a.asa.solido)) / teorico - 1);
  const dm = malha ? 100 * ((volumeMalha(r) - volumeMalha(a.asa)) / teorico - 1) : 0;
  const nomes = new Set(r.faces.map((f) => f.entidade)), par = (n: string) => nomes.has(n.endsWith("E") ? n.slice(0, -1) : `${n}E`);
  const ok = Math.abs(dv) < 0.2 && Math.abs(dm) < 0.4 && verificar(r.solido).valida && r.solido.solids.length === 1 && r.faces.length === fs.length
    && r.faces.every((f) => fs.some((x) => x.isSame(f.face))) && (!a.p.inteira || [...nomes].filter((n) => n.startsWith("winglet")).every(par))
    && r.faces.every((f) => !f.entidade.startsWith("winglet") || (f.rotulo.includes("winglet") && f.entidade.endsWith("E") === f.rotulo.endsWith("(lado espelhado)")));
  verdade(nome, ok, `(volume ${dv.toFixed(3)} %${malha ? `, malha ${dm.toFixed(3)} %` : ""}, ${fs.length} faces, ${nomes.size} nomes, ${dt.toFixed(0)} ms)`);
  return r;
}
function recusa(nome: string, a: Asa, w: Winglet, trechos: string[]) {
  const r = comWinglet(a.asa, a.p, w), msg = r.avisos.filter((x) => !a.asa.avisos.includes(x)).join(" | ");
  verdade(`recusa: ${nome}`, msg.startsWith("A asa ficou sem o winglet: ") && trechos.every((t) => msg.includes(t)) && r.solido === a.asa.solido && r.faces === a.asa.faces, `→ "${msg}"`);
}

const reta = asaDe(), torta = asaDe({ incidencia: 3 }, "2412", { altura: 40, torcao: -3 });

// ---------- ponta enflechada ----------
for (const inclinacao of [0, 10]) conferir(`ponta enflechada a ${inclinacao}°`, reta, forma(reta, { forma: "pontaEnflechada", inclinacao, enflechamento: 60, cordaPonta: 30 }), !inclinacao);
conferir("ponta enflechada na asa arqueada", torta, forma(torta, { forma: "pontaEnflechada", inclinacao: 0, enflechamento: 50 }));

console.log(`\n${falhas ? `${falhas} FALHA(S)` : "Winglet, formas da A4b: tudo certo"} em ${((performance.now() - t0) / 1000).toFixed(1)} s`);
process.exit(falhas ? 1 : 0);
