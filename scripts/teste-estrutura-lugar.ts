// Lugar da estrutura na peça (docs/funcional/estrutura-aeronave.md §10.9): cada cópia contra a casca do kernel (OpenCascade),
// pelo alcance em 26 direções. As 6 dos eixos são a caixa; as 20 tortas acusam peça virada com a mesma caixa.
// Rodar: pnpm exec tsx scripts/teste-estrutura-lugar.ts
import opencascade from "replicad-opencascadejs";
import { setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { asaPorCurvas, type CurvasDaAsa } from "../src/aerofolios/asaCurvas";
import { estruturaNeutra } from "../src/aeronave/estrutura/regras";
import type { FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { solidoAsa } from "../src/kernel/asa";
import { EstruturasGuardadas } from "../src/kernel/estrutura";
import { solidoFuselagem } from "../src/kernel/fuselagem";
import type { Feature, FeatureAsa, Vec3 } from "../src/model";

/** mm, fixada antes de medir: a pele facetada fica a menos de 0,05 da exata, e a malha do kernel, a menos de 0,01. */
const TOLERANCIA = 0.1;
let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${nome} ${extra}`); }
const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") })); // eslint-disable-line @typescript-eslint/no-explicit-any

const DIRECOES = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z]))).filter((d) => d.some(Boolean)).map((d) => d.map((v) => v / Math.hypot(...d)) as Vec3);
const alcance = (listas: ArrayLike<number>[]) => DIRECOES.map((d) => { let m = -Infinity; for (const v of listas) for (let i = 0; i < v.length; i += 3) m = Math.max(m, d[0] * v[i] + d[1] * v[i + 1] + d[2] * v[i + 2]); return m; });
const doKernel = (ss: Shape3D[]) => alcance(ss.map((s) => s.mesh({ tolerance: 0.01, angularTolerance: 0.1 }).vertices));

const modelo = partesDoModelo("convencional", { envergadura: 600 }), base = { suprimida: false, aeronave: "g" };
// nada simétrico: enflechada, afilada, com diedro e incidência
const w = { ...modelo.find((p) => p.tipo === "asa")!, ...base, id: "p", nome: "Asa" } as unknown as FeatureAsa;
const asa = (o: Partial<FeatureAsa>): FeatureAsa => ({ ...w, inteira: false, espelhar: false, vertical: false, incidencia: 4, pose: undefined, modoEnflechamento: "recuo", modoDiedro: "altura",
  estacoes: w.estacoes.map((e, i, l) => ({ ...e, recuo: (40 * i) / (l.length - 1), altura: (25 * i) / (l.length - 1) })), ...o }) as FeatureAsa;
const fus = { ...modelo.find((p) => p.tipo === "fuselagem")!, ...base, id: "p", nome: "Fuselagem" } as unknown as FeatureFuselagem;
const POSE = { x: 130, y: 45, z: 60, giro: 35 };
/** Ataque e fuga retos, para o lado negativo da envergadura. */
const curvas = (vertical: boolean): CurvasDaAsa => { const p = (x: number, s: number): Vec3 => (vertical ? [x, -s, 0] : [x, 0, -s]); return { ataque: [p(0, 0), p(35, 280)], fuga: [p(110, 0), p(100, 280)] }; };

const casos: [string, FeatureAsa | FeatureFuselagem, (string | undefined)[], CurvasDaAsa?][] = [
  ["meia asa", asa({}), [undefined]],
  ["meia asa com pose", asa({ pose: POSE }), [undefined]],
  ["asa inteira com pose", asa({ inteira: true, pose: POSE }), ["esquerda", "direita"]],
  ["asa vertical", asa({ vertical: true }), [undefined]],
  ["asa vertical inteira com pose", asa({ vertical: true, inteira: true, pose: { ...POSE, giro: 10 } }), ["cima", "baixo"]],
  ["cauda em V: espelhar depois da pose", asa({ espelhar: true, pose: POSE }), ["esquerda", "direita"]],
  ["vertical espelhada (duas derivas)", asa({ vertical: true, espelhar: true, pose: { ...POSE, giro: 0 } }), ["esquerda", "direita"]],
  ["guiada, lado −1", asa({ guiada: true }), [undefined], curvas(false)],
  ["guiada, lado −1, inteira com pose", asa({ guiada: true, inteira: true, pose: POSE }), ["direita", "esquerda"], curvas(false)],
  ["guiada, lado −1, espelhar com pose", asa({ guiada: true, espelhar: true, pose: { ...POSE, z: -60 } }), ["direita", "esquerda"], curvas(false)],
  ["guiada vertical, lado −1", asa({ guiada: true, vertical: true, pose: POSE }), [undefined], curvas(true)],
  ["fuselagem com pose", { ...fus, pose: POSE }, [undefined]],
  ["fuselagem espelhada (dois booms)", { ...fus, pose: { ...POSE, z: 90 }, espelhar: true }, ["esquerda", "direita"]],
];
for (const [nome, parte, ladosCertos, cs] of casos) {
  const e: FeatureEstrutura = { ...estruturaNeutra(), id: "e", nome: "Estrutura", suprimida: false, tipo: "estrutura", aeronave: "g" };
  const fs = [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" }, parte, e] as Feature[];
  const lidas = new Map([["p", parte.tipo === "asa" ? { asa: parte, curvas: cs } : { fuselagem: parte }]]), n = new EstruturasGuardadas();
  const guiada = parte.tipo === "asa" && cs ? asaPorCurvas(parte, cs) : undefined;
  n.conferir(fs, lidas);
  await n.gerar("e");
  const { estruturas, corpos } = n.conferir(fs, lidas), r = estruturas.e.partes[0];
  if (r.estado !== "pronta" || r.pecas.some((p) => p.erro) || (cs && guiada!.lado !== -1)) { verdade(nome, false, JSON.stringify([r.motivo, r.pecas.map((p) => p.erro), guiada?.lado])); continue; }
  const k = doKernel(parte.tipo === "asa" ? [solidoAsa(parte, guiada).solido] : solidoFuselagem(parte).solidos), m = alcance(corpos.map((c) => c.vertices));
  const pior = Math.max(...k.map((v, i) => Math.abs(v - m[i])));
  verdade(`${nome}: mesma forma e lugar do kernel`, pior <= TOLERANCIA, `(pior ${pior.toFixed(3)} mm)`);
  // volume pelas normais da vista: negativo = malha do avesso; errado = normal que não é a da face
  let virados = 0, centro = 0;
  for (const p of r.pecas) {
    const { vertices: v, normais: q, volume } = corpos.find((c) => c.copia === p.copia)!, s = [0, 0, 0];
    let vol = 0;
    for (let i = 0; i < v.length; i += 9) {
      const a = [3, 4, 5].map((j) => v[i + j] - v[i + j - 3]), b = [6, 7, 8].map((j) => v[i + j] - v[i + j - 6]);
      const x = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = (Math.hypot(...x) * (v[i] * q[i] + v[i + 1] * q[i + 1] + v[i + 2] * q[i + 2])) / 6;
      vol += d;
      for (let j = 0; j < 3; j++) s[j] += (d * (v[i + j] + v[i + 3 + j] + v[i + 6 + j])) / 4;
    }
    if (Math.abs(vol / volume - 1) > 1e-3) virados++;
    centro = Math.max(centro, ...s.map((x, j) => Math.abs(x / vol - p.centro[j])));
  }
  verdade(`${nome}: normais para fora e centro de massa no lugar`, !virados && centro < 0.05, virados ? `(${virados} do avesso)` : "");
  const porLado = [...new Set(r.pecas.map((p) => p.lado))];
  const certo = ladosCertos.length < 2 || r.pecas.every((p) => { const o = r.pecas.find((x) => x.numero === p.numero && x.lado !== p.lado)!, i = p.lado === "cima" || p.lado === "baixo" ? 1 : 2; return (p.centro[i] > o.centro[i]) === (p.lado === "cima" || p.lado === "esquerda"); });
  verdade(`${nome}: lado de cada cópia`, porLado.join() === ladosCertos.join() && certo, porLado.join());
}
console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
