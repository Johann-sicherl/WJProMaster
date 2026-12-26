// PROVISÓRIO (A5b): prova rápida dos quatro tipos com fenda; trocar por scripts/teste-fenda.ts e apagar.
// Uso: pnpm exec tsx scripts/_prova.ts flapFenda flapFowler slat slot
import opencascade from "replicad-opencascadejs";
import { measureDistanceBetween, setOC } from "replicad";
import { createRequire } from "node:module";
import { perfilNaca } from "../src/aerofolios/perfil";
import { idEstacao, montarAsa, paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { envoltoria, prepararSuperficies } from "../src/aeronave/superficies";
import { solidoAsa } from "../src/kernel/asa";
import { volumeFino } from "../src/kernel/avaliar";
import { cortarAsa, defletir } from "../src/kernel/superficies";
const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
for (const tipo of process.argv.slice(2)) {
  const s: any = { id: 1, tipo, de: 50, ate: 250, corda: tipo.startsWith("flap") ? 30 : 15, folga: 0.5, deflexao: 0, ladoOposto: "igual" };
  const p: any = { ...paramAsaPadrao(), inteira: false, superficies: [s] }, b = p.estacoes[0]; p.estacoes = [];
  for (const l of [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 20 }]) { p.estacoes.push({ ...b, id: idEstacao(p.estacoes), ...l }); usarPerfil(p, p.estacoes.length - 1, perfilNaca("2412")); }
  const t0 = performance.now(), pr = prepararSuperficies(envoltoria(p, montarAsa(p)), [s], false), ms = performance.now() - t0;
  const g = pr.prontas[0]; if (!g) { console.log(tipo, pr.falhas); continue; }
  console.log(tipo, ms.toFixed(0) + "ms", JSON.stringify(g.posicao, (_, v) => typeof v === "number" ? +v.toFixed(2) : v), "livre", g.livre, "vão", g.vao.map((x) => x.toFixed(1)).join(), "vol", g.volumeAbertura.toFixed(0), g.volumeMovel.toFixed(0));
  const a = solidoAsa(p), t1 = performance.now(), c = cortarAsa(p, a);
  console.log("  ", (performance.now() - t1).toFixed(0) + "ms", c.falhas.map((f) => f.motivo).join(), "sobra", (volumeFino(c.solido) + c.moveis.reduce((v, m) => v + volumeFino(m.solido), 0) + g.volumeAbertura - g.volumeMovel - volumeFino(a.solido)).toFixed(2));
  console.log("  ", c.faces.map((f) => f.entidade).join(" "), "|", c.moveis[0]?.faces.map((f) => f.entidade).join(" "));
  for (const m of c.moveis) console.log("   dist", [0, .1, .25, .5, .75, 1].map((k) => measureDistanceBetween(defletir(p, m, 1, k * g.faixa[1]).solido, c.solido).toFixed(3)).join(" "));
}
