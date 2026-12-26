// Aeronave, fatia A12 (docs/funcional/aeronave.md §5, critérios 7, 8 e 9, no que cabe ao motor): todos os modelos
// prontos unidos num sólido só, em duas escalas. O kernel pode errar a união e dizer "válido": aqui o volume sai de
// outra conta, soma das partes menos o que elas têm em comum, medido por retas ao longo da fuselagem, sem booleana.
import opencascade from "replicad-opencascadejs";
import { cast, getOC, importSTEP, makeBox, setOC, type Face, type Shape3D } from "replicad";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { carenagensQueFaltam } from "../src/aeronave/juncoes";
import { partesDoModelo, PONTOS_DE_PARTIDA, TIPOS_CAUDA, trocarCauda, type Parte } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { nomeDeRegiao, toleranciaStl } from "../src/aeronave/uniao";
import { solidoAsa } from "../src/kernel/asa";
import { volumeCentro, volumeFino } from "../src/kernel/avaliar";
import { solidoCarenagem } from "../src/kernel/carenagem";
import { solidoFuselagem } from "../src/kernel/fuselagem";
import { RegistroNomes } from "../src/kernel/nomes";
import { juntar } from "../src/kernel/partes";
import { calcularTopologia, listarSolidos, listarTopo } from "../src/kernel/topologia";
import { ErroUniao, massaDaAeronave, stepDaAeronave, stlDaAeronave, stlDeSimulacao, unirAeronave, type AeronaveUnida, type ParteDaUniao } from "../src/kernel/uniao-aeronave";
import type { Feature, FeatureAsa, Vec3 } from "../src/model";

// sem argumento, roda os quatro grupos ao mesmo tempo, cada um com o próprio kernel; "1" a "4" roda só aquele
const GRUPO = Number(process.argv[2] ?? 0), GRUPOS = [1, 2, 3, 4], t0 = performance.now();
const segundos = (t: number) => `${((performance.now() - t) / 1000).toFixed(1)} s`;
if (!GRUPO) {
  const codigos = await Promise.all(GRUPOS.map((g) => new Promise<number>((fim) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], String(g)]);
    let texto = "";
    for (const q of [p.stdout, p.stderr]) q.on("data", (d) => { texto += d; });
    p.on("close", (c) => { console.log(texto.trim()); fim(c ?? 1); });
  })));
  const ruins = codigos.filter(Boolean).length;
  console.log(ruins ? `\n${ruins} grupo(s) com falha` : `\ntudo certo em ${segundos(t0)}`);
  process.exit(ruins ? 1 : 0);
}

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const oc = getOC() as any;
let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const valido = (s: Shape3D) => new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid(s.wrapped) as boolean;
const texto = (s: Shape3D) => oc.BRepToolsWrapper.Write(s.wrapped) as string;
const pct = (x: number) => `${(100 * x).toFixed(4)} %`;

// ---------- partes prontas ----------
/** As partes do modelo como a árvore as tem: com ids, grupo e as carenagens automáticas. */
function naArvore(partes: Parte[]): Feature[] {
  const fs = [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: true, unir: "aoExportar" },
    ...partes.map((p, i) => ({ ...p, id: `p${i}`, suprimida: false, aeronave: "g" }))] as Feature[];
  return [...fs, ...carenagensQueFaltam(fs).map((c) => c.carenagem)];
}
const recusadas: string[] = [];
function prontas(fs: Feature[]): ParteDaUniao[] {
  const achar = <T,>(id: string) => fs.find((f) => f.id === id) as T;
  return fs.flatMap((f): ParteDaUniao[] => {
    if (f.tipo === "asa") return [{ id: f.id, nome: f.nome, tipo: "asa", ...solidoAsa(f), espelhada: f.espelhar }];
    if (f.tipo === "fuselagem") { const r = solidoFuselagem(f); return [{ id: f.id, nome: f.nome, tipo: "fuselagem", solido: juntar(r.solidos), faces: r.faces }]; }
    if (f.tipo !== "carenagem") return [];
    try {
      const r = solidoCarenagem(f, achar<FeatureAsa>(f.asa), achar<FeatureFuselagem>(f.fuselagem));
      return [{ id: f.id, nome: f.nome, tipo: "carenagem", solido: juntar(r.solidos), faces: r.faces, asa: f.asa, trechos: r.trechos }];
    } catch (e) {
      if (!/^Carenagem: não há espaço/.test((e as Error).message)) throw e;
      recusadas.push(f.nome);
      return []; // recusada com motivo: a asa entra inteira
    }
  });
}

// ---------- volume por retas ao longo de X ----------
type Retas = Map<number, number[]>;
function retasEmX(s: Shape3D, h: number, tol: number): Retas {
  const m = s.clone().mesh({ tolerance: tol, angularTolerance: 0.3 }), v = m.vertices, out: Retas = new Map();
  oc.BRepTools.Clean(s.wrapped, true);
  for (let i = 0; i < m.triangles.length; i += 3) {
    const [a, b, c] = m.triangles.slice(i, i + 3).map((k) => [v[3 * k], v[3 * k + 1] / h + 0.371, v[3 * k + 2] / h + 0.283]);
    const area = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]);
    if (Math.abs(area) < 1e-12) continue;
    for (let y = Math.ceil(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) for (let z = Math.ceil(Math.min(a[2], b[2], c[2])); z <= Math.max(a[2], b[2], c[2]); z++) {
      const p = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / area, q = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / area;
      if (p < 0 || q < 0 || p + q > 1) continue;
      const k = (y + 50000) * 100000 + z + 50000;
      out.set(k, [...(out.get(k) ?? []), a[0] + p * (b[0] - a[0]) + q * (c[0] - a[0])]);
    }
  }
  for (const l of out.values()) l.sort((a, b) => a - b);
  return out;
}
/** mm³ que os corpos têm em comum: soma dos comprimentos menos o da reunião deles, reta por reta. */
function emComum(corpos: Shape3D[], h: number, tol: number): number {
  const ls = corpos.map((s) => retasEmX(s, h, tol));
  let total = 0;
  for (const k of new Set(ls.flatMap((m) => [...m.keys()]))) {
    const trechos = ls.flatMap((m) => { const l = m.get(k) ?? []; return l.length % 2 ? [] : l.flatMap((x, i) => (i % 2 ? [] : [[x, l[i + 1]]])); }).sort((a, b) => a[0] - b[0]);
    let fim = -Infinity;
    for (const [a, b] of trechos) {
      total += Math.max(0, Math.min(b, fim) - a);
      fim = Math.max(fim, b);
    }
  }
  return total * h * h;
}

// ---------- modelos prontos ----------
const conv = (b: number) => partesDoModelo("convencional", { envergadura: b });
const MODELOS: [string, (b: number) => Parte[]][] = [
  ...PONTOS_DE_PARTIDA.filter(([t]) => t !== "vazio").map(([t, n]): [string, (b: number) => Parte[]] => [n, (b) => partesDoModelo(t, { envergadura: b })]),
  ...TIPOS_CAUDA.map(([t, n]): [string, (b: number) => Parte[]] => [`convencional com cauda ${n}`, (b) => trocarCauda(conv(b), t).partes]),
];
// o mesmo modelo aparece nas duas listas (T, convencional): unido uma vez
const casos: { nome: string; b: number; partes: Parte[] }[] = [];
const vistos = new Set<string>();
for (const [nome, f] of MODELOS) for (const b of [1000, 250]) {
  const partes = f(b), chave = JSON.stringify(partes);
  if (vistos.has(chave)) continue;
  vistos.add(chave);
  casos.push({ nome: `${nome}, ${b} mm`, b, partes });
}
function provar({ nome, b, partes }: (typeof casos)[number]): AeronaveUnida {
  recusadas.length = 0;
  const ps = prontas(naArvore(partes)), antes = ps.map((p) => texto(p.solido)), t = performance.now(), u = unirAeronave(ps), tempo = segundos(t);
  verdade(`${nome}: um sólido válido`, valido(u.solido) && listarSolidos(u.solido).length === 1 && !u.moveis.length, `${ps.length} partes, ${u.faces.length} faces, ${tempo}${recusadas.length ? ` (sem ${recusadas.length} carenagem, recusada por falta de espaço)` : ""}`);
  const corpos = ps.flatMap((p) => listarSolidos(p.solido)), soma = corpos.reduce((s, c) => s + volumeFino(c), 0), comum = emComum(corpos, b / 800, b / 20000);
  const d = u.volume / (soma - comum) - 1;
  verdade(`${nome}: volume igual ao das retas`, Math.abs(d) < 5e-4, `${(u.volume / 1000).toFixed(2)} cm³, ${pct(d)}; em comum ${((100 * comum) / soma).toFixed(1)} % da soma`);
  verdade(`${nome}: simétrica, centro de gravidade em Z = 0`, Math.abs(u.centro[2]) < 1e-3 * b / 100, `X ${u.centro[0].toFixed(1)}, Y ${u.centro[1].toFixed(1)}, Z ${u.centro[2].toExponential(0)} mm`);
  verdade(`${nome}: partes de entrada intactas`, ps.every((p, i) => texto(p.solido) === antes[i]));
  const todas = listarTopo(u.solido, "face");
  verdade(`${nome}: toda face com parte e nome, na ordem do sólido`, u.faces.length === todas.length && u.faces.every((f, i) => f.entidade && f.face.isSame(todas[i])), u.faces.filter((f) => !f.entidade).map((f) => f.parte).join());
  return u;
}
casos.forEach((c, i) => { if (i % GRUPOS.length === GRUPO - 1) provar(c); });

console.log(`grupo ${GRUPO}: ${falhas ? `${falhas} falha(s)` : "tudo certo"} em ${segundos(t0)}`);
process.exit(falhas ? 1 : 0);
