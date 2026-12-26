// Aeronave, fatia A12 (docs/funcional/aeronave.md §5, critérios 7, 8 e 9, no que cabe ao motor): todos os modelos
// prontos unidos num sólido só, em duas escalas. O kernel pode errar a união e dizer "válido": aqui o volume sai de
// outra conta, soma das partes menos o que elas têm em comum, medido por retas ao longo da fuselagem, sem booleana.
import opencascade from "replicad-opencascadejs";
import { cast, getOC, importSTEP, makeBox, setOC, type Shape3D } from "replicad";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { carenagensQueFaltam } from "../src/aeronave/juncoes";
import { partesDoModelo, PONTOS_DE_PARTIDA, TIPOS_CAUDA, trocarCauda, type Parte } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { areaDaMalha, compararPorRetas, faltasDaUniao, nomeDeRegiao, toleranciaStl } from "../src/aeronave/uniao";
import { solidoAsa } from "../src/kernel/asa";
import { volumeCentro, volumeFino } from "../src/kernel/avaliar";
import { solidoCarenagem } from "../src/kernel/carenagem";
import { solidoFuselagem } from "../src/kernel/fuselagem";
import { RegistroNomes } from "../src/kernel/nomes";
import { juntar } from "../src/kernel/partes";
import { posicionar } from "../src/kernel/pose";
import { cortarAsa, defletir } from "../src/kernel/superficies";
import { assinaturaFace, calcularTopologia, listarSolidos, listarTopo } from "../src/kernel/topologia";
import { ErroUniao, massaDaAeronave, stepDaAeronave, stlDaAeronave, stlDeSimulacao, unirAeronave, type AeronaveUnida, type ParteDaUniao } from "../src/kernel/uniao-aeronave";
import type { Feature, FeatureAsa, Vec3 } from "../src/model";

// sem argumento, roda os quatro grupos ao mesmo tempo, cada um com o próprio kernel; "1" a "4" roda só aquele
// (um segundo argumento limita aos modelos com aquele texto no nome)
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
/** BREP sem as marcas de uso de cada forma (linhas de sete 0/1), que a booleana liga sem mudar a geometria. */
const texto = (s: Shape3D) => (oc.BRepToolsWrapper.Write(s.wrapped) as string).replace(/^[01]{7}$/gm, "");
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
  const m = s.clone().mesh({ tolerance: tol, angularTolerance: 15 }), v = m.vertices, out: Retas = new Map();
  oc.BRepTools.Clean(s.wrapped, true);
  for (let i = 0; i < m.triangles.length; i += 3) {
    const [a, b, c] = [m.triangles[i], m.triangles[i + 1], m.triangles[i + 2]].map((k) => [v[3 * k], v[3 * k + 1] / h + 0.371, v[3 * k + 2] / h + 0.283]);
    const area = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]);
    if (Math.abs(area) < 1e-12) continue;
    for (let y = Math.ceil(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) for (let z = Math.ceil(Math.min(a[2], b[2], c[2])); z <= Math.max(a[2], b[2], c[2]); z++) {
      const p = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / area, q = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / area;
      if (p < 0 || q < 0 || p + q > 1) continue;
      const k = (y + 50000) * 100000 + z + 50000;
      const x = a[0] + p * (b[0] - a[0]) + q * (c[0] - a[0]), l = out.get(k);
      if (l) l.push(x);
      else out.set(k, [x]);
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
  const corpos = ps.flatMap((p) => listarSolidos(p.solido)), soma = corpos.reduce((s, c) => s + volumeFino(c), 0), comum = emComum(corpos, b / 800, b / 16000);
  const d = u.volume / (soma - comum) - 1;
  verdade(`${nome}: volume igual ao das retas`, Math.abs(d) < 5e-4, `${(u.volume / 1000).toFixed(2)} cm³, ${pct(d)}; em comum ${((100 * comum) / soma).toFixed(1)} % da soma`);
  verdade(`${nome}: simétrica, centro de gravidade em Z = 0`, Math.abs(u.centro[2]) < 1e-3 * b / 100, `X ${u.centro[0].toFixed(1)}, Y ${u.centro[1].toFixed(1)}, Z ${u.centro[2].toExponential(0)} mm`);
  verdade(`${nome}: partes de entrada intactas`, ps.every((p, i) => texto(p.solido) === antes[i]));
  const todas = listarTopo(u.solido, "face");
  verdade(`${nome}: toda face com parte e nome, na ordem do sólido`, u.faces.length === todas.length && u.faces.every((f, i) => f.entidade && f.face.isSame(todas[i])), u.faces.filter((f) => !f.entidade).map((f) => f.parte).join());
  return u;
}
// espalhados: os de 1000 mm e os de dois booms são os mais demorados
casos.forEach((c, i) => { if ((i + (i >> 2)) % GRUPOS.length === GRUPO - 1 && c.nome.includes(process.argv[3] ?? "")) provar(c); });


const daPronta = (b: number, muda: (fs: Feature[]) => void = () => {}, partes = conv(b)) => { const fs = naArvore(partes); muda(fs); return prontas(fs); };
const chamada = (fs: Feature[], nome: string) => fs.find((f) => f.nome === nome) as FeatureAsa;
function recusa(nome: string, ps: ParteDaUniao[], trecho: RegExp, culpadas: string[]) {
  const antes = ps.map((p) => texto(p.solido));
  let e: unknown;
  try { unirAeronave(ps); } catch (x) { e = x; }
  const ids = culpadas.map((n) => ps.find((p) => p.nome === n)!.id).sort().join();
  verdade(`recusa: ${nome}`, e instanceof ErroUniao && trecho.test(e.message) && [...e.partes].sort().join() === ids, (e as Error)?.message ?? "(não recusou)");
  verdade("  as partes continuam inteiras e exportam separadas", ps.every((p, i) => texto(p.solido) === antes[i]) && juntar(ps.flatMap((p) => listarSolidos(p.solido))).blobSTEP().size > 10000);
}

// ---------- exportação e massa ----------
interface Tri { v: Float32Array; n: number }
/** Arestas que não estão em exatamente dois triângulos, com sentidos opostos, e o volume que a malha fecha. */
function conferirStl({ v, n }: Tri): { abertas: number; volume: number } {
  const pontos = new Map<string, number>(), arestas = new Map<string, number>();
  let volume = 0;
  for (let i = 0; i < n; i++) {
    const q = v.subarray(9 * i, 9 * i + 9), k = [0, 3, 6].map((j) => { const c = `${q[j]},${q[j + 1]},${q[j + 2]}`; return pontos.get(c) ?? pontos.set(c, pontos.size).get(c)!; });
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const c = k[a] < k[b] ? `${k[a]} ${k[b]}` : `${k[b]} ${k[a]}`; arestas.set(c, (arestas.get(c) ?? 0) + (k[a] < k[b] ? 1 : 1000)); }
    volume += (q[0] * (q[4] * q[8] - q[5] * q[7]) - q[1] * (q[3] * q[8] - q[5] * q[6]) + q[2] * (q[3] * q[7] - q[4] * q[6])) / 6;
  }
  return { abertas: [...arestas.values()].filter((x) => x !== 1001).length, volume };
}
async function lerStl(b: Blob): Promise<Tri & { bytes: number }> {
  const d = new DataView(await b.arrayBuffer()), n = d.getUint32(80, true), v = new Float32Array(9 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) v[9 * i + k] = d.getFloat32(96 + 50 * i + 4 * k, true);
  return { v, n, bytes: 84 + 50 * n === d.byteLength ? d.byteLength : -1 };
}
async function exportacao(nome: string, u: AeronaveUnida, ps: ParteDaUniao[]) {
  const n = 1 + u.moveis.length, perto = (a: number, tol: number) => Math.abs(a / u.volume - 1) < tol;
  const lida = (await importSTEP(stepDaAeronave(u))) as Shape3D, m = volumeCentro(lida);
  verdade(`${nome}, STEP: reabre com ${n} sólido(s) válido(s), mesmo volume e centro`, listarSolidos(lida).length === n && valido(lida) && perto(m.volume, 1e-5) && m.centro.every((c, k) => Math.abs(c - u.centro[k]) < 0.01), pct(m.volume / u.volume - 1));
  const t = performance.now(), stl = await lerStl(stlDaAeronave(u)), tempo = segundos(t), c = conferirStl(stl);
  verdade(`${nome}, STL: toda aresta em dois triângulos, mesmo volume`, stl.bytes > 0 && c.abertas === 0 && perto(c.volume, 2e-3), `${stl.n} triângulos, ${(stl.bytes / 1e6).toFixed(1)} MB a ${toleranciaStl(u.maior).toFixed(3)} mm em ${tempo}, volume ${pct(c.volume / u.volume - 1)}, ${c.abertas} abertas`);
  verdade(`${nome}, STL: até 12 MB, em qualquer tamanho`, stl.bytes < 12e6);
  const nomes = new Map(ps.map((p) => [p.id, p.nome])), txt = await stlDeSimulacao(u, nomes, 4 * toleranciaStl(u.maior)).text();
  const regioes = [...txt.matchAll(/^solid (\S+)$([\s\S]*?)^endsolid \1$/gm)], nums = regioes.flatMap((r) => [...r[2].matchAll(/vertex (\S+) (\S+) (\S+)/g)].flatMap((x) => [Number(x[1]), Number(x[2]), Number(x[3])]));
  const juntas = conferirStl({ v: Float32Array.from(nums), n: nums.length / 9 }), querem = new Set(ps.map((p) => nomeDeRegiao(p.nome)));
  verdade(`${nome}, STL de simulação: uma região por parte; juntas, fecham o volume`, regioes.length === ps.flatMap((p) => (p.tipo === "movel" ? listarSolidos(p.solido) : [p])).length && regioes.every((r) => querem.has(r[1].replace(/_\d+$/, "")) || querem.has(r[1])) && juntas.abertas === 0 && perto(juntas.volume, 5e-3),
    `${regioes.map((r) => r[1]).join(" ")}, ${(txt.length / 1e6).toFixed(1)} MB, ${juntas.abertas} abertas`);
}
if (GRUPO === 1) {
  // asa com flap e aileron: as móveis ficam fora da união e entram na massa e nos arquivos
  const fs = naArvore(conv(1000)), asa = chamada(fs, "Asa"), sup = { corda: 25, folga: 0.5, ladoOposto: "igual" as const };
  const p: FeatureAsa = { ...asa, pose: undefined, superficies: [{ id: 1, tipo: "flap", de: 90, ate: 250, deflexao: 20, ...sup }, { id: 2, tipo: "aileron", de: 260, ate: 440, deflexao: 10, ...sup, ladoOposto: "contrario" }] };
  const corte = cortarAsa(p, solidoAsa(p)), ps = prontas(fs).map((x): ParteDaUniao => (x.id === asa.id ? { ...x, ...posicionar(corte.solido, corte.faces, asa.pose) } : x));
  const moveis = corte.moveis.map((m): ParteDaUniao => ({ id: `${asa.id}#${m.prefixo}`, nome: m.nome, tipo: "movel", ...(() => { const d = defletir(p, m, m.espelhada ? -1 : 1); return posicionar(d.solido, d.faces, asa.pose); })() }));
  const t = performance.now(), u = unirAeronave([...ps, ...moveis]), so = volumeCentro(u.solido);
  verdade("com flap e aileron: quatro móveis fora da união", u.moveis.length === 4 && listarSolidos(u.solido).length === 1 && !corte.falhas.length, segundos(t));
  const vm = moveis.reduce((s, m) => s + volumeFino(m.solido), 0), cx = (so.volume * so.centro[0] + moveis.reduce((s, m) => { const q = volumeCentro(m.solido); return s + q.volume * q.centro[0]; }, 0)) / (so.volume + vm);
  verdade("volume, centro e massa contam as móveis", Math.abs(u.volume - so.volume - vm) < 1e-3 && Math.abs(u.centro[0] - cx) < 1e-6 && u.centro[0] > so.centro[0] && Math.abs(massaDaAeronave(u, 1.24) - u.volume * 1.24e-3) < 1e-6, `PLA maciço: ${massaDaAeronave(u, 1.24).toFixed(0)} g`);
  await exportacao("1000 mm com superfícies", u, [...ps, ...moveis]);
}
if (GRUPO === 2) {
  // móvel sem folga (asa partida por um plano): unida, dá a asa inteira
  const ps = daPronta(1000, undefined, partesDoModelo("asaVoadora")), [a] = ps, M = 5000, caixaDoFlap = makeBox([160, -M, 60], [M, M, 200]) as Shape3D;
  const op = (c: string) => cast(new oc[c](a.solido.wrapped, caixaDoFlap.wrapped, new oc.Message_ProgressRange()).Shape()) as Shape3D;
  const partida: ParteDaUniao = { ...a, solido: op("BRepAlgoAPI_Cut"), faces: undefined }, movel: ParteDaUniao = { id: "m", nome: "Flap", tipo: "movel", solido: op("BRepAlgoAPI_Common") };
  const u = unirAeronave([partida, { ...movel, unir: true }]), fora = unirAeronave([partida, movel]), v = volumeFino(a.solido);
  verdade("versão de simulação: móvel sem folga entra no volume único", listarSolidos(u.solido).length === 1 && !u.moveis.length && Math.abs(u.volume / v - 1) < 1e-5 && u.faces.some((f) => f.parte === "m"), pct(u.volume / v - 1));
  verdade("sem `unir`, a mesma móvel fica fora", fora.moveis.length === 1 && Math.abs(fora.volume / v - 1) < 1e-5 && volumeFino(fora.solido) < 0.99 * v);
  // móvel mandada para dentro da união com a folga aberta: não encosta, e a recusa diz qual
  const curta = cast(new oc.BRepAlgoAPI_Common(a.solido.wrapped, (makeBox([160.5, -M, 60.5], [M, M, 199.5]) as Shape3D).wrapped, new oc.Message_ProgressRange()).Shape()) as Shape3D;
  recusa("versão de simulação com a folga aberta", [partida, { ...movel, solido: curta, unir: true }], /sem contato com as outras partes: Flap\./, ["Flap"]);
  const ps250 = daPronta(250), u250 = unirAeronave(ps250);
  await exportacao("250 mm", u250, ps250);
}

// ---------- falhas ----------
if (GRUPO === 2) {
  const T = () => partesDoModelo("caudaT", { envergadura: 250 });
  const alta = (dy: number) => daPronta(250, (fs) => { chamada(fs, "Estabilizador").pose!.y += dy; }, T());
  recusa("estabilizador do T acima da deriva", alta(3), /sem contato com as outras partes: Estabilizador\. Aproxime/, ["Estabilizador"]);
  const vazia = daPronta(250);
  vazia[1] = { ...vazia[1], solido: juntar([listarTopo(vazia[1].solido, "face")[0] as unknown as Shape3D]) };
  let e: unknown;
  try { unirAeronave(vazia); } catch (x) { e = x; }
  verdade("recusa: parte sem sólido", e instanceof ErroUniao && /sem sólido/.test(e.message) && e.partes.join() === vazia[1].id, (e as Error)?.message);
  try { e = null; unirAeronave([]); } catch (x) { e = x; }
  verdade("recusa: aeronave vazia", e instanceof ErroUniao);
}
if (GRUPO === 4) {
  // O kernel devolve união errada e válida: simulado tirando uma parte de cada vez da união; a conferência diz qual falta
  const ps = daPronta(250), malha = (s: Shape3D) => { const m = s.clone().mesh({ tolerance: 0.05, angularTolerance: 15 }); return { vertices: m.vertices, triangulos: m.triangles }; };
  const corpos = ps.flatMap((p) => listarSolidos(p.solido).map((s) => ({ p, m: malha(s) }))), areas = corpos.map((c) => areaDaMalha(c.m)), ms = corpos.map((c) => c.m);
  const ver = (u: Shape3D, l = ms, a = areas) => { const m = malha(u); return ([1, 2] as const).map((eixo) => faltasDaUniao(compararPorRetas(l, m, eixo), a, 0.05)); };
  const certa = unirAeronave(ps).solido, r = ver(certa);
  verdade("conferência: união certa passa", r.every((x) => !x.partes.length && !x.sobra));
  for (const [i, c] of corpos.entries()) {
    if (c.p.tipo === "fuselagem" || c.p.tipo === "asa") continue;
    // sem a carenagem, o trecho da asa que ela substitui fica aberto
    const sem = cast(new oc.BRepAlgoAPI_Cut(certa.wrapped, listarSolidos(c.p.solido)[corpos.slice(0, i).filter((x) => x.p === c.p).length].wrapped, new oc.Message_ProgressRange()).Shape()) as Shape3D;
    verdade(`conferência: sem ${c.p.nome} (corpo ${i}), diz que é ela`, ver(sem).some((x) => x.partes.includes(i)));
  }
  verdade("conferência: material a mais é acusado", ver(certa, ms.slice(1), areas.slice(1)).every((x) => x.sobra));
}

// ---------- par espelhado que se cruza ----------
if (GRUPO === 4) {
  const f = chamada(naArvore(conv(250)), "Asa");
  const par = (nome: string, z: number, giro: number) => {
    const p: ParteDaUniao = { id: "a", nome: "Asa", tipo: "asa", espelhada: true, ...solidoAsa({ ...f, inteira: false, espelhar: true, pose: { x: 0, y: 0, z, giro } }) }, l = listarSolidos(p.solido);
    const u = unirAeronave([p]), conta = l.reduce((s, c) => s + volumeFino(c), 0) - emComum(l, 0.2, 0.01);
    verdade(`par espelhado, ${nome}: um sólido válido, nada se perde`, valido(u.solido) && listarSolidos(u.solido).length === 1 && Math.abs(u.volume / conta - 1) < 2e-3, pct(u.volume / conta - 1));
  };
  // a união direta destes sai errada: cada corpo é aparado no lado dele de Z = 0
  for (const giro of [20, 40, 60]) par(`a ${giro}° com a raiz na linha de centro`, 0, giro);
  // começando 40 mm do outro lado, aparar perderia a raiz larga: a união é refeita sem aparar
  par("raiz 40 mm além da linha de centro", -40, 0);
}

// ---------- nomes ----------
if (GRUPO === 3) {
  /** Une pelo caminho da árvore: sem nomes na entrada, com o registro da reconstrução reconhecendo as faces. */
  const comRegistro = (ps: ParteDaUniao[]) => {
    const reg = new RegistroNomes();
    for (const p of ps) for (const f of p.faces!) reg.registrarFace(`${p.id}:${f.entidade}`, f.face, f.rotulo);
    const sem = unirAeronave(ps.map((p) => ({ ...p, faces: undefined }))), t = calcularTopologia(sem.solido);
    reg.nomearTopologia(t.topo);
    return { sem, t };
  };
  const nome = (f: AeronaveUnida["faces"][number]) => `${f.parte}:${f.entidade}`;
  const x: Vec3[] = [], achadas: string[] = [];
  let nomesDaPrimeira: string[] = [];
  for (const dy of [0, 4]) {
    const ps = daPronta(250, (fs) => { const a = chamada(fs, "Asa"); a.pose = { ...a.pose!, x: a.pose!.x + 2 * dy, y: a.pose!.y + dy }; }), asa = ps.find((p) => p.nome === "Asa")!.id;
    const { sem, t } = comRegistro(ps), u = dy ? null : unirAeronave(ps), pelaHistoria = u?.faces.map(nome), peloRegistro = t.topo.faces.map((f) => f.nome);
    const diferentes = (pelaHistoria ?? nomesDaPrimeira).flatMap((n, i) => (n === peloRegistro[i] ? [] : [`${n} ≠ ${peloRegistro[i]}`]));
    if (pelaHistoria) nomesDaPrimeira = pelaHistoria;
    verdade(`asa ${dy} mm acima: o registro da árvore dá às faces os mesmos nomes da história`, !diferentes.length, diferentes.join("; "));
    verdade("  sem nomes na entrada, cada face ainda diz a parte", sem.faces.every((f, i) => !f.entidade && f.parte === nomesDaPrimeira[i].split(":")[0]));
    // filete na aresta da ponta, achada pelo par de nomes
    const i = t.topo.arestas.findIndex((a) => a.nome && [...a.nome].sort().join() === [`${asa}:extradorso2`, `${asa}:ponta`].sort().join());
    achadas.push(String(i >= 0));
    if (i < 0) continue;
    const alvo = t.arestas[i], mk = new oc.BRepFilletAPI_MakeFillet(sem.solido.wrapped, oc.ChFi3d_FilletShape.ChFi3d_Rational), antes = volumeFino(sem.solido);
    mk.Add(0.3, alvo.wrapped);
    mk.Build(new oc.Message_ProgressRange());
    const s = cast(mk.Shape()) as Shape3D, velhas = listarTopo(sem.solido, "face").map((v) => v.center).map((c): Vec3 => [c.x, c.y, c.z]);
    // a face do filete: a menor das que não existiam
    const doFilete = listarTopo(s, "face").map((g) => assinaturaFace(g)).filter((g) => !velhas.some((v) => Math.hypot(...v.map((q, k) => q - g.centro[k])) < 0.05)).sort((a, b) => a.area - b.area)[0];
    x.push(doFilete.centro);
    verdade(`  filete de 0,3 mm na ponta: válido, um sólido`, valido(s) && listarSolidos(s).length === 1 && volumeFino(s) < antes, `centro ${x[x.length - 1].map((q) => q.toFixed(2)).join(", ")}`);
  }
  verdade("asa movida: o filete continua na ponta dela", x.length === 2 && [8, 4, 0].every((d, k) => Math.abs(x[1][k] - x[0][k] - d) < 1e-3), achadas.join());
}

// ---------- memória ----------
if (GRUPO === 2) {
  setFlagsFromString("--expose-gc");
  const gc = runInNewContext("gc") as () => void, total = () => oc.wasmMemory.buffer.byteLength / 2 ** 20;
  const ps = daPronta(250, undefined, conv(250).slice(0, 2));
  let inicio = 0;
  for (let i = 0; i < 7; i++) {
    unirAeronave(ps);
    gc();
    await new Promise((ok) => setTimeout(ok, 0));
    if (i !== 1) continue;
    // ocupa quase toda a memória livre: o que ficar preso daqui em diante faz o kernel crescer
    const antes = total();
    while (total() === antes) oc.___libc_malloc(2 ** 20);
    for (let k = total() - antes - 41; k > 0; k--) oc.___libc_malloc(2 ** 20);
    inicio = total();
  }
  // medido: de 0 a ≈ 7 MB por união (corte de `tirarTrecho`); sem soltar a booleana, ≈ 45
  verdade("5 uniões seguidas: o kernel cresce menos de 12 MB por união", total() - inicio < 60, `(${(total() - inicio).toFixed(0)} MB)`);
}

console.log(`grupo ${GRUPO}: ${falhas ? `${falhas} falha(s)` : "tudo certo"} em ${segundos(t0)}`);
process.exit(falhas ? 1 : 0);
