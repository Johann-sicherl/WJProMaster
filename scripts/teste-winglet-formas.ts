// Teste das formas da A4b (src/aeronave/winglet.ts, src/kernel/winglet.ts) em Node: ponta enflechada, duplo, placa,
// penas e anel. Volume = asa + Σ(lâmina − parte enterrada) pelo kernel e pela malha, corpo único, nomes nos dois
// lados, recusas com o limite e a asa intacta. Com `completo` no fim do comando, também os casos lentos repetidos.
import opencascade from "replicad-opencascadejs";
import { importSTEP, setOC } from "replicad";
import { createRequire } from "node:module";
import { paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { aplicarPose } from "../src/aeronave/fuselagem";
import type { Pose, Winglet } from "../src/aeronave/tipos";
import { montarWinglet } from "../src/aeronave/winglet";
import { solidoAsa, type SolidoAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { posicionar } from "../src/kernel/pose";
import { comWinglet } from "../src/kernel/winglet";
import type { ParamAsa } from "../src/model";
import { daMalha } from "./malha-fechada";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

const completo = process.argv.includes("completo");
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

function conferir(nome: string, a: Asa, w: Winglet, malha = false): SolidoAsa {
  const t = performance.now(), r = comWinglet(a.asa, a.p, w), dt = performance.now() - t;
  const novos = r.avisos.filter((x) => !a.asa.avisos.includes(x));
  if (novos.length) return verdade(nome, false, novos.join(" | ")), r;
  const teorico = montarWinglet(a.p, w).volume * (a.p.inteira ? 2 : 1), fs = r.solido.faces;
  const dv = 100 * ((volumeFino(r.solido) - volumeFino(a.asa.solido)) / teorico - 1);
  // erro da malha além do que a asa sozinha já tem, em relação ao winglet. O kernel divide menos a pele recortada pela
  // união (docs/funcional/aeronave.md, A4b): até 0,8 % nas penas, com todo vértice na superfície
  let dm = 0, soltas = 0;
  if (malha) {
    const m = daMalha(r.solido);
    soltas = m.soltas;
    dm = 100 * ((m.volume - volumeFino(r.solido) - daMalha(a.asa.solido).volume + volumeFino(a.asa.solido)) / teorico);
  }
  const nomes = new Set(r.faces.map((f) => f.entidade)), par = (n: string) => nomes.has(n.endsWith("E") ? n.slice(0, -1) : `${n}E`);
  const ok = Math.abs(dv) < 0.2 && Math.abs(dm) < 1 && !soltas && verificar(r.solido).valida && r.solido.solids.length === 1 && r.faces.length === fs.length
    && r.faces.every((f) => fs.some((x) => x.isSame(f.face))) && (!a.p.inteira || [...nomes].filter((n) => n.startsWith("winglet")).every(par))
    && r.faces.every((f) => !f.entidade.startsWith("winglet") || (f.rotulo.includes("winglet") && f.entidade.endsWith("E") === f.rotulo.endsWith("(lado espelhado)")));
  verdade(nome, ok, `(volume ${dv.toFixed(3)} %${malha ? `, malha ${dm.toFixed(3)} %, ${soltas} arestas soltas` : ""}, ${fs.length} faces, ${nomes.size} nomes, ${dt.toFixed(0)} ms)`);
  return r;
}
function recusa(nome: string, a: Asa, w: Winglet, trechos: string[]) {
  const r = comWinglet(a.asa, a.p, w), msg = r.avisos.filter((x) => !a.asa.avisos.includes(x)).join(" | ");
  verdade(`recusa: ${nome}`, msg.startsWith("A asa ficou sem o winglet: ") && trechos.every((t) => msg.includes(t)) && r.solido === a.asa.solido && r.faces === a.asa.faces, `→ "${msg}"`);
}

const reta = asaDe(), arqueada = { incidencia: 3 }, diedro = { altura: 40, torcao: -3 };
const torta = asaDe(arqueada, "2412", diedro), meia = asaDe({ ...arqueada, inteira: false }, "2412", diedro);

// ---------- ponta enflechada ----------
for (const inclinacao of [0, 10]) conferir(`ponta enflechada a ${inclinacao}°`, reta, forma(reta, { forma: "pontaEnflechada", inclinacao, enflechamento: 60, cordaPonta: 30 }), completo);
conferir("ponta enflechada na asa arqueada", meia, forma(meia, { forma: "pontaEnflechada", inclinacao: 0, enflechamento: 50 }), true);

// ---------- duplo, placa, penas e anel: os dois lados na asa reta; a malha, mais lenta, num lado só da arqueada ----------
const duplo = (a: Asa, inclinacao: number, w: Partial<Winglet> = {}) => forma(a, { forma: "duplo", baixo: { altura: 40, inclinacao }, ...w });
const penas = (a: Asa, de: number, ate = 0) => forma(a, { forma: "penas", inclinacao: de, baixo: { altura: 0, inclinacao: ate } });
const unido = conferir("duplo, de baixo a 60°", reta, duplo(reta, 60), completo);
conferir("duplo na asa arqueada, de baixo a 75°", meia, duplo(meia, 75), true);
conferir("placa", reta, forma(reta, { forma: "placa", espessura: 1.5 }), completo);
conferir("placa na asa arqueada, espessura vazia", meia, forma(meia, { forma: "placa" }), true);
conferir("penas de 60° a 0°", reta, forma(reta, { forma: "penas", inclinacao: 60 }), completo);
conferir("penas de 40° a −20° na asa arqueada", meia, penas(meia, 40, -20), true);
conferir("anel", reta, forma(reta, { forma: "anel" }), completo);
conferir("anel maior na asa arqueada", meia, forma(meia, { forma: "anel", altura: 120, cordaPonta: 40 }), true);
if (completo) {
  conferir("placa nos dois lados da arqueada", torta, forma(torta, { forma: "placa" }), true);
  for (const g of [90, 30]) conferir(`duplo, de baixo a ${g}°`, reta, duplo(reta, g), true);
  conferir("duplo nos dois lados da arqueada", torta, duplo(torta, 75), true);
  conferir("penas nos dois lados da arqueada", torta, penas(torta, 40, -20), true);
  conferir("anel nos dois lados da arqueada", torta, forma(torta, { forma: "anel", altura: 120, cordaPonta: 40 }), true);
}

// ---------- posição na aeronave, STEP, deriva e asa suave ----------
{
  const pose: Pose = { x: 700, y: 60, z: 20, giro: 30 }, q = posicionar(unido.solido, unido.faces, pose), v = volumeFino(unido.solido);
  const no = (r: { faces: SolidoAsa["faces"] }) => { const c = r.faces.find((f) => f.entidade === "wingletBaixoPonta")!.face.center; return [c.x, c.y, c.z] as [number, number, number]; };
  const alvo = aplicarPose(pose, no(unido)), fs = q.solido.faces;
  verdade("pose depois do winglet", verificar(q.solido).valida && Math.abs(volumeFino(q.solido) / v - 1) < 1e-6 && Math.hypot(...no(q).map((x, i) => x - alvo[i])) < 1e-6
    && q.faces.every((f) => fs.some((x) => x.isSame(f.face))));
  const passo = (await importSTEP(unido.solido.blobSTEP())) as typeof unido.solido;
  verdade("STEP de ida e volta", verificar(passo).valida && passo.solids.length === 1 && passo.faces.length === unido.solido.faces.length && Math.abs(volumeFino(passo) / v - 1) < 1e-6,
    `(volume ${(100 * (volumeFino(passo) / v - 1)).toExponential(1)} %, ${passo.faces.length} faces)`);
}
{
  const deriva = asaDe({ vertical: true, inteira: false }), suave = asaDe({ transicao: "suave", inteira: false });
  suave.p.estacoes.splice(1, 0, { ...suave.p.estacoes[1], id: 9, posicao: 250, corda: 175, recuo: 8 });
  suave.asa = solidoAsa(suave.p);
  for (const [onde, a] of [["na deriva", deriva], ["na asa suave", suave]] as const) {
    conferir(`ponta enflechada ${onde}`, a, forma(a, { forma: "pontaEnflechada", inclinacao: 0, enflechamento: 50 }));
    conferir(`placa ${onde}`, a, forma(a, { forma: "placa" }));
    conferir(`duplo ${onde}`, a, duplo(a, 60));
    if (!completo) continue;
    conferir(`penas ${onde}`, a, penas(a, 60));
    conferir(`anel ${onde}`, a, forma(a, { forma: "anel" }));
  }
}

recusa("duplo sem a lâmina de baixo", reta, forma(reta, { forma: "duplo" }), ["lâmina de baixo", "maior que 0"]);
recusa("placa baixa", reta, forma(reta, { forma: "placa", altura: 10 }), ["altura mínima aqui é"]);
recusa("placa sem espessura", reta, forma(reta, { forma: "placa", espessura: 0 }), ["maior que 0"]);
recusa("anel pequeno", reta, forma(reta, { forma: "anel", altura: 12 }), ["o mínimo aqui é"]);
recusa("anel com corda grande", reta, forma(reta, { forma: "anel", cordaPonta: 140 }), ["corda da ponta até"]);
{
  const fina = asaDe({}, "0012", { espessura: 30 });
  recusa("raiz grossa demais para a ponta", fina, forma(fina, { forma: "penas" }), ["da pena 3 não cabe", "faltam"]);
}

console.log(`\n${falhas ? `${falhas} FALHA(S)` : "Winglet, formas da A4b: tudo certo"} em ${((performance.now() - t0) / 1000).toFixed(1)} s`);
process.exit(falhas ? 1 : 0);
