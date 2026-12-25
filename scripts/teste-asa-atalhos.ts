// Atalhos da Asa (src/aerofolios/atalhosAsa.ts, F4): "Distribuir torção" conferida à mão com estações desiguais e
// cada atalho de planta dando sólido válido no kernel, sem mexer na raiz, na ponta nem no eixo da torção.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { conferirTabela, paramAsaPadrao, planta, usarPerfil, valoresAsa } from "../src/aerofolios/asa";
import { conferirPlanta, distribuirTorcao, lugaresDaPlanta, PLANTAS, plantaPadrao, tabelaDaPlanta, type ParamPlanta } from "../src/aerofolios/atalhosAsa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { novaFeature, type FeatureAsa } from "../src/model";
import { regenerar, pecaAtual } from "../src/kernel/regenerar";
import { verificar } from "../src/kernel/avaliar";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const t0 = performance.now();

// ---------- distribuir torção: estações em posições desiguais ----------
// raiz 2°, ponta −4°, comprimento 1000: z=100 → 2−0,6 = 1,4; z=700 → 2−4,2 = −2,2
const t = distribuirTorcao([0, 100, 700, 1000], 2, -4);
verdade("torção pela posição, não pela ordem", t.join() === "2,1.4,-2.2,-4", t.join());
verdade("estação além da ponta (asa guiada) para no valor da ponta", distribuirTorcao([0, 1200, 1000], 0, -3).join() === "0,-3,-3");
verdade("duas estações: só raiz e ponta", distribuirTorcao([0, 500], 3, 1).join() === "3,1");

// ---------- plantas ----------
function asaBase(): FeatureAsa {
  const f = novaFeature("asa", 1) as FeatureAsa;
  usarPerfil(f, 1, perfilNaca("0009"));
  f.estacoes[0].torcao = 2;
  f.estacoes[1].torcao = -4;
  f.estacoes[1].eixoTorcao = 40;
  f.estacoes[1].altura = 50; // diedro de 1:10
  f.estacoes[1].posicao = 500;
  return f;
}

const esperado: Record<string, (p: ParamPlanta) => boolean> = {
  retangular: () => true,
  trapezoidal: () => true,
  "reta-afilada": () => true,
  eliptica: () => true,
  enflechada: () => true,
  delta: () => true,
};
for (const [tipo, nome] of PLANTAS) {
  const f = asaBase(), p = plantaPadrao(f, tipo);
  verdade(`${nome}: valores de partida valem`, conferirPlanta(p) === null && esperado[tipo](p), conferirPlanta(p) ?? "");
  const tab = tabelaDaPlanta(f, p);
  const ids = tab.estacoes.map((e) => e.id);
  verdade(`${nome}: raiz e ponta continuam (id, perfil, torção e eixo), ids sem repetir`,
    ids[0] === f.estacoes[0].id && ids[ids.length - 1] === f.estacoes[1].id && new Set(ids).size === ids.length &&
    tab.estacoes[0].torcao === 2 && tab.estacoes[tab.estacoes.length - 1].torcao === -4 && tab.estacoes[tab.estacoes.length - 1].eixoTorcao === 40 &&
    tab.estacoes[tab.estacoes.length - 1].perfil === f.estacoes[1].perfil);
  f.estacoes = tab.estacoes;
  f.perfis = f.perfis.filter((x) => f.estacoes.some((e) => e.perfil === x.id));
  const pl = planta(f), fim = pl[pl.length - 1];
  verdade(`${nome}: comprimento ${p.comprimento}, corda da raiz e da ponta`, fim.z === p.comprimento && pl[0].corda === p.cordaRaiz && fim.corda === (tipo === "retangular" ? p.cordaRaiz : p.cordaPonta), `${fim.z} ${fim.corda}`);
  verdade(`${nome}: diedro mantido (1:10)`, Math.abs(fim.y - p.comprimento / 10) < 1e-3, `${fim.y}`);
  verdade(`${nome}: tabela válida`, conferirTabela(f) === null, conferirTabela(f) ?? "");
  const r = regenerar([f]);
  verdade(`${nome}: sólido sem erro`, !r.erros.length, r.erros.map((e) => e.mensagem).join(" | "));
  const s = pecaAtual();
  verdade(`${nome}: válido, 1 corpo`, !!s && verificar(s).valida && s.solids.length === 1);
}

// ---------- formas ----------
{
  const f = asaBase();
  const el = plantaPadrao(f, "eliptica");
  verdade("elíptica: pelo menos 8 estações e cordas que diminuem", lugaresDaPlanta(el).length >= 8 && lugaresDaPlanta(el).every((l, i, a) => !i || l.corda < a[i - 1].corda));
  verdade("elíptica com menos de 8 estações é recusada", !!conferirPlanta({ ...el, estacoes: 5 }));
  const d = lugaresDaPlanta(plantaPadrao(f, "delta"));
  verdade("delta: bordo de fuga reto", d[0].recuo + d[0].corda === d[1].recuo + d[1].corda);
  const enf = lugaresDaPlanta({ ...plantaPadrao(f, "enflechada"), comprimento: 500, cordaRaiz: 200, cordaPonta: 100, enflechamento: 30 });
  verdade("enflechada: 30° no 1/4 da corda", Math.abs((Math.atan2(enf[1].recuo + 25 - 50, 500) * 180) / Math.PI - 30) < 0.001);
  const ra = lugaresDaPlanta({ ...plantaPadrao(f, "reta-afilada"), comprimento: 1000, quebra: 40 });
  verdade("reta + afilada: quebra em 40 %, parte reta com a corda da raiz", ra.length === 3 && ra[1].z === 400 && ra[1].corda === ra[0].corda && ra[1].recuo === 0);
  verdade("corda da ponta zero é recusada", !!conferirPlanta({ ...el, cordaPonta: 0 }));
  verdade("campo apagado é recusado", !!conferirPlanta({ ...el, comprimento: NaN }));
}

// área à mão da trapezoidal: meia asa (200+100)/2·1000 → S = 0,3 m²
{
  const f = { ...asaBase(), ...paramAsaPadrao() } as FeatureAsa;
  f.estacoes = tabelaDaPlanta(f, { ...plantaPadrao(f, "trapezoidal"), comprimento: 1000, cordaRaiz: 200, cordaPonta: 100 }).estacoes;
  verdade("área da trapezoidal conferida à mão", Math.abs(valoresAsa(f).area - 300000) < 1e-6, `${valoresAsa(f).area}`);
}

console.log(`\n${((performance.now() - t0) / 1000).toFixed(1)} s · ${falhas ? `${falhas} FALHA(S)` : "tudo certo"}`);
process.exit(falhas ? 1 : 0);
