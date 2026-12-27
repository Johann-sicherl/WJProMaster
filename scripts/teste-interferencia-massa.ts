// Interferência e massa da Montagem: nada some em silêncio (src/kernel/conjunto.ts, pelo worker real do kernel).
// Referências por conta à mão. Tolerâncias, fixadas antes de rodar (as de docs/global/afericao/frente-5.md):
// volume, massa e inércia 0,001 %; posição 0,0006 mm; o resto é exato.
import { createRequire, registerHooks } from "node:module";
import { getOC, makeBox, makeCompound, type Shape3D } from "replicad";
import { partesDoModelo } from "../src/aeronave/modelos";
import { circulo, ponto } from "../src/esboco/operacoes";
import { massa } from "../src/kernel/avaliar";
import { massaDaMontagem, resumoInterferencia } from "../src/montagem/modelo";
import { novaFeature, novoEsboco, novoId, paraBase64, type Feature, type Vec3 } from "../src/model";

/* eslint-disable @typescript-eslint/no-explicit-any */
const req = createRequire(import.meta.url), g = globalThis as any;
registerHooks({
  resolve: (s, c, n) => (s.endsWith("?url")
    ? { url: `data:text/javascript,${encodeURIComponent(`export default ${JSON.stringify(req.resolve(s.slice(0, -4)))}`)}`, format: "module", shortCircuit: true }
    : n(s, c)),
});
const respostas: any[] = [];
g.self = g;
g.postMessage = (r: unknown) => respostas.push(r);
g.addEventListener = () => {};
const { solidosComponentes: G } = await import("../src/kernel/worker");
async function pedir(p: object): Promise<{ dados?: any; erro?: string }> {
  respostas.length = 0;
  await g.onmessage({ data: { ...p, seq: 1 } });
  const r = respostas.find((x) => x.tipo === "resposta" || x.tipo === "erro" || x.tipo === "regenerado");
  return r?.tipo === "erro" ? { erro: r.mensagem } : { dados: r?.dados ?? r?.resultado };
}
await pedir({ tipo: "verificar" }); // espera o kernel

let falhas = 0, total = 0;
const verdade = (nome: string, ok: boolean, obs: unknown = "") => {
  total++;
  if (!ok) falhas++;
  console.log(`${ok ? "✓" : "✗"} ${nome}${ok ? "" : ` — ${typeof obs === "string" ? obs : JSON.stringify(obs)}`}`);
};
const rel = (nome: string, app: number, ref: number) => verdade(`${nome}: ${ref.toFixed(3)}`, Math.abs(app - ref) <= 1e-5 * Math.abs(ref), `app ${app}`);
const mm = (nome: string, app: number, ref: number) => verdade(`${nome}: ${ref.toFixed(4)} mm`, Math.abs(app - ref) <= 0.0006, `app ${app}`);

const PI = Math.PI;
const cx = (a: Vec3, b: Vec3) => makeBox(a, b) as unknown as Shape3D;
const em = (pos: Vec3 = [0, 0, 0], graus = 0) => ({ pos, rot: [0, 0, Math.sin((graus * PI) / 360), Math.cos((graus * PI) / 360)] as [number, number, number, number] });
/** STL binário de uma caixa; `aberta` = sem o último triângulo */
function stl(a: Vec3, b: Vec3, aberta = false): Uint8Array {
  const v = (i: number): Vec3 => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]];
  const t = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([i, j, k, l]) => [[i, j, k], [i, k, l]]).slice(0, aberta ? 11 : 12);
  const d = new DataView(new ArrayBuffer(84 + 50 * t.length));
  d.setUint32(80, t.length, true);
  t.forEach((x, n) => x.forEach((i, c) => v(i).forEach((w, k) => d.setFloat32(96 + 50 * n + 12 * c + 4 * k, w, true))));
  return new Uint8Array(d.buffer);
}
const malha = (b: Uint8Array) => ({ id: novoId(), nome: "Malha1", suprimida: false, tipo: "importado", formato: "stl", arquivo: "a.stl", dados: paraBase64(b), malha: true }) as Feature;
/** cilindro Ø20 × 40 em Z, na origem: π·4000 mm³ */
function pino(): Feature[] {
  const e = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
  circulo(e, ponto(e, { x: 0, y: 0 }), 10);
  return [e, { ...novaFeature("extrusao", 1), esboco: e.id, profundidade: 40, distancia: 40 } as Feature];
}
const componente = async (chave: string, features: Feature[]) => {
  const r = await pedir({ tipo: "componente", chave, features });
  if (r.erro || r.dados.erros.length) throw new Error(`${chave}: ${r.erro ?? JSON.stringify(r.dados.erros)}`);
};
type Item = [comp: string, chave: string, t?: ReturnType<typeof em>];
const interferencia = (itens: Item[], x: object = {}) => pedir({ tipo: "interferencia", itens: itens.map(([comp, chave, t = em()]) => ({ comp, chave, t })), ...x });
const formas = () => {
  G.set("cubo", cx([0, 0, 0], [20, 20, 20]));
  G.set("dois soltos", makeCompound([cx([0, 0, 0], [20, 20, 20]), cx([30, 0, 0], [50, 20, 20])] as never) as unknown as Shape3D);
  G.set("dois sobrepostos", makeCompound([cx([0, 0, 0], [20, 20, 20]), cx([10, 0, 0], [30, 20, 20])] as never) as unknown as Shape3D);
  G.set("faixa", cx([-5, -5, 5], [60, 25, 15]));
};
const semelhantes = (r: any, esperado: [string, string, number | null][]) => Array.isArray(r) && r.length === esperado.length
  && esperado.every(([a, b, v]) => r.some((p: any) => p.a === a && p.b === b && (v === null ? p.volume === null && !!p.motivo : Math.abs(p.volume - v) <= 1e-5 * v)));

console.log("\nInterferência");
{
  formas();
  await componente("vazia", []);
  await componente("stl", [malha(stl([0, 0, 0], [50, 40, 30]))]);
  await componente("pino e stl", [...pino(), malha(stl([100, 0, 0], [150, 40, 30]))]);

  // A em (0;0;0), B a (10;10;10) e C a (−10;−10;−10): A×B e A×C têm 10×10×10 em comum; B×C só o canto
  const tres: Item[] = [["A", "cubo"], ["B", "cubo", em([10, 10, 10])], ["C", "cubo", em([-10, -10, -10])]];
  let r = await interferencia(tres);
  verdade("três cubos: dois pares de 1000 mm³ e nada mais", semelhantes(r.dados, [["A", "B", 1000], ["A", "C", 1000]]), r);

  const falhar = async (erro: Error) => { // só a primeira booleana falha
    const O = getOC() as any, original = O.BRepAlgoAPI_Common;
    let n = 0;
    O.BRepAlgoAPI_Common = function (...a: unknown[]) {
      if (!n++) throw erro;
      return new original(...a);
    };
    const x = await interferencia(tres);
    O.BRepAlgoAPI_Common = original;
    return x;
  };
  r = await falhar(new Error("falha provocada"));
  verdade("booleano de A×B falha: A×B não verificado com motivo, A×C continua com 1000 mm³", semelhantes(r.dados, [["A", "B", null], ["A", "C", 1000]]), r);

  r = await interferencia([["A", "cubo"], ["B", "cubo", em([10, 10, 10])], ["S", "stl", em([15, 0, 0])]]);
  verdade("STL no meio: cubos com 1000 mm³; os dois pares do STL não verificados, pelo nome dele", semelhantes(r.dados, [["A", "B", 1000], ["A", "S", null], ["B", "S", null]]) && r.dados.filter((p: any) => p.volume === null).every((p: any) => p.de === "S"), r);
  r = await interferencia([["A", "cubo"], ["B", "cubo", em([10, 10, 10])], ["S", "stl", em([200, 0, 0])]]);
  verdade("STL longe (caixas separadas): conferido, sem interferência", semelhantes(r.dados, [["A", "B", 1000]]), r);
  r = await interferencia([["A", "cubo"], ["S", "stl", em([20, 0, 0])]]);
  verdade("STL só encostado no cubo: conferido", semelhantes(r.dados, []), r);
  // STL girado 45° em Z: vai de x = −40·cos45 a 50·cos45; com o cubo em x = −20 a 0 as caixas se cruzam
  r = await interferencia([["A", "cubo", em([-20, 0, 0])], ["S", "stl", em([0, 0, 0], 45)]]);
  verdade("STL girado: a caixa acompanha o giro", semelhantes(r.dados, [["A", "S", null]]), r);
  r = await interferencia([["S", "stl"], ["R", "stl", em([10, 0, 0])]]);
  verdade("dois STL que se cruzam: não verificado", semelhantes(r.dados, [["S", "R", null]]), r);
  r = await interferencia([["A", "cubo"], ["V", "vazia", em([500, 0, 0])]]);
  verdade("componente sem sólido: não verificado, pelo nome dele", semelhantes(r.dados, [["A", "V", null]]) && r.dados[0].de === "V", r);
  // peça mista: o cubo (−10 a 10 em X e Y, z 10 a 30) contém o pino nesse trecho: π·100·20; o STL dela fica longe do cubo
  r = await interferencia([["A", "cubo", em([-10, -10, 10])], ["M", "pino e stl"]]);
  verdade("peça com sólido e STL: o sólido é conferido (2000π mm³), o STL está longe", semelhantes(r.dados, [["A", "M", 2000 * PI]]), r);
  r = await interferencia([["F", "faixa", em([-5, 0, 0])], ["G", "cubo", em([110, 0, 0])], ["M", "pino e stl"]]);
  verdade("  e o par em que o STL dela encosta não é verificado", r.dados?.some((p: any) => p.a === "G" && p.b === "M" && p.volume === null && p.de === "M"), r);

  // faixa z 5 a 15: em cada cubo de 20 pega 20×20×10 = 4000
  r = await interferencia([["D", "dois soltos"], ["F", "faixa"]]);
  verdade("peça com dois corpos separados: 8000 mm³, exato", semelhantes(r.dados, [["D", "F", 8000]]) && !r.dados[0].emDobro, r);
  r = await interferencia([["D", "dois sobrepostos"], ["F", "faixa"]]);
  verdade("peça com dois corpos sobrepostos: aparece (soma 8000, real 6000) e diz que conta em dobro", semelhantes(r.dados, [["D", "F", 8000]]) && r.dados[0].emDobro === true, r);

  r = await falhar(new WebAssembly.RuntimeError("memory access out of bounds"));
  verdade("pane do kernel em A×B: os dois pares por conferir voltam não verificados", semelhantes(r.dados, [["A", "B", null], ["A", "C", null]]), r);
  r = await interferencia(tres);
  verdade("  depois da pane, peça que falta é erro (a interface recalcula)", /não calculada/.test(r.erro ?? ""), r);
  formas();
  r = await interferencia([...tres.slice(0, 2), ["Z", "sumida"]], { aceitarFaltas: true });
  verdade("  na segunda tentativa, só os pares da que faltou ficam não verificados", semelhantes(r.dados, [["A", "B", 1000], ["A", "Z", null], ["B", "Z", null]]), r);
}

console.log("\nFrase da janela");
{
  const nada = new Map<string, string>(), cs = ["A", "B", "C"];
  const ruim = { a: "A", b: "B", volume: null, motivo: "x" };
  verdade("todos conferidos: Nenhuma interferência", /^Nenhuma interferência/.test(resumoInterferencia([], cs, nada).frase));
  const p = resumoInterferencia([ruim], cs, nada);
  verdade("um par sem conferir: a frase não aparece e conta 2 de 3", !/nenhuma interfer/i.test(p.frase) && p.conferidos === 2 && p.total === 3, p);
  const f = resumoInterferencia([], cs, new Map([["C", "a peça não foi calculada"]]));
  verdade("peça não calculada: os dois pares dela aparecem com o motivo", f.naoVerificados.length === 2 && f.naoVerificados.every((x) => x.de === "C" && !!x.motivo) && !/nenhuma interfer/i.test(f.frase), f);
  const t = resumoInterferencia([ruim], ["A", "B"], nada);
  verdade("nenhum conferido: diz isso", t.conferidos === 0 && !/nenhuma interfer/i.test(t.frase), t);
  const d = resumoInterferencia([{ a: "A", b: "B", volume: 5 }, ruim], ["A", "B"], nada);
  verdade("par com volume e parte sem conferir: aparece nas duas listas", d.achadas.length === 1 && d.naoVerificados.length === 1 && d.conferidos === 0, d);
}

console.log("\nMassa");
{
  const vp = 4000 * PI, vs = 60000;
  await componente("vazia", []);
  await componente("pino", pino());
  await componente("stl", [malha(stl([0, 0, 0], [50, 40, 30]))]);
  await componente("aberto", [malha(stl([0, 0, 0], [50, 40, 30], true))]);
  await componente("misto", [...pino(), malha(stl([100, 0, 0], [150, 40, 30]))]);
  await componente("misto aberto", [...pino(), malha(stl([100, 0, 0], [150, 40, 30], true))]);
  const mp = (await pedir({ tipo: "massaPecas", chaves: ["pino", "stl", "aberto", "misto", "misto aberto", "vazia"] })).dados;
  const soma = (xs: [string, Vec3][]) => massaDaMontagem(xs.map(([k, pos]) => ({ m: { ...mp[k], densidade: 1 }, t: em(pos) })));

  // pino na origem (centro z = 20) + STL 50×40×30 em z = 40 (centro 25; 20; 55)
  const s = soma([["pino", [0, 0, 0]], ["stl", [0, 0, 40]]]);
  rel("pino + STL: massa em g (12,566 + 60)", s.massa, (vp + vs) / 1000);
  mm("  centro X", s.centro[0], (vs * 25) / (vp + vs));
  mm("  centro Y", s.centro[1], (vs * 20) / (vp + vs));
  mm("  centro Z", s.centro[2], (vp * 20 + vs * 55) / (vp + vs));
  verdade("STL aberto: fora da soma, com motivo", /aberta/.test(mp.aberto.fora) && mp.aberto.volume === 0, mp.aberto);
  verdade("componente sem sólido: fora da soma, com motivo", !!mp.vazia.fora, mp.vazia);
  rel("sólido + STL aberto na mesma peça: soma o sólido", mp["misto aberto"].volume, vp);
  verdade("  e avisa quantas malhas ficaram fora", mp["misto aberto"].malhasAbertas === 1 && !mp["misto aberto"].fora, mp["misto aberto"]);
  rel("sólido + STL fechado na mesma peça: volume", mp.misto.volume, vp + vs);
  rel("  área", mp.misto.area, 2 * PI * 10 * 50 + 9400);
  mm("  centro X", mp.misto.centro[0], (vs * 125) / (vp + vs));

  await pedir({ tipo: "regenerar", features: [...pino(), malha(stl([100, 0, 0], [150, 40, 30]))] });
  const pm = (await pedir({ tipo: "massa" })).dados, V = vp + vs, c = [(vs * 125) / V, (vs * 20) / V, (vp * 20 + vs * 15) / V];
  const dp = [0, 0, 20].map((x, k) => x - c[k]), ds = [125, 20, 15].map((x, k) => x - c[k]);
  rel("Peça com sólido e STL, em Propriedades de massa: volume", pm.volume, V);
  rel("  Lzz (Steiner)", pm.inercia[2], vp * 50 + vp * (dp[0] ** 2 + dp[1] ** 2) + (vs * (2500 + 1600)) / 12 + vs * (ds[0] ** 2 + ds[1] ** 2));
  rel("  Lxz (−∫xz)", pm.inercia[4], -(vp * dp[0] * dp[2] + vs * ds[0] * ds[2]));
  await pedir({ tipo: "regenerar", features: [malha(stl([0, 0, 0], [1, 1, 1], true))] });
  verdade("Peça só com STL aberto: continua recusando com o motivo", /não é fechado/.test((await pedir({ tipo: "massa" })).erro ?? ""));

  // duas malhas fechadas, uma do avesso: os sinais não podem se cancelar (1 × 1 × 1 cada)
  const cubo = (x: number, avesso: boolean) => {
    const vertices = new Float32Array([0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [x + (i & 1), (i >> 1) & 1, i >> 2]));
    const t = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([i, j, k, l]) => [[i, j, k], [i, k, l]]).flatMap(([i, j, k]) => (avesso ? [i, k, j] : [i, j, k]));
    return { vertices, triangulos: new Uint32Array(t), volume: 1 };
  };
  const dm = massa(null, [cubo(0, false), cubo(3, true)]);
  rel("duas malhas, uma do avesso: volume", dm.volume, 2);
  mm("  centro X", dm.centro[0], 2);

  let r = await pedir({ tipo: "massaPecas", chaves: ["pino", "sumida"] });
  verdade("peça que o kernel não tem: erro (a interface recalcula), nunca silêncio", /não calculada/.test(r.erro ?? ""), r);
  r = await pedir({ tipo: "massaPecas", chaves: ["pino", "sumida"], aceitarFaltas: true });
  verdade("  na segunda tentativa: fora da soma, com motivo", !!r.dados?.sumida.fora && Math.abs(r.dados.pino.volume - vp) < 0.1, r);
}

console.log("\nAeronave (comparação com a conta da Peça)");
{
  const partes = partesDoModelo("convencional", { envergadura: 400 }).filter((p, i, l) => l.findIndex((x) => x.tipo === p.tipo) === i);
  const av = [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" },
    ...partes.map((p, i) => ({ ...p, id: `p${i}`, suprimida: false, aeronave: "g" }))] as Feature[];
  await componente("aviao", av);
  await componente("outra", pino()); // a última peça do kernel deixa de ser a aeronave
  const lista = (await pedir({ tipo: "massaPecas", chaves: ["aviao"], semUnir: true })).dados.aviao;
  verdade("sem unir (lista de materiais): diz que conta em dobro", lista.emDobro === true && !lista.aeronaveUnida, lista);
  const unida = (await pedir({ tipo: "massaPecas", chaves: ["aviao"] })).dados.aviao;
  await pedir({ tipo: "regenerar", features: av });
  const naPeca = (await pedir({ tipo: "massa" })).dados;
  verdade(`Propriedades de massa: unida, menor que a soma das partes (${unida.volume.toFixed(0)} < ${lista.volume.toFixed(0)} mm³)`, unida.aeronaveUnida === true && unida.volume < lista.volume * 0.999, unida);
  rel("  volume igual ao da Peça", unida.volume, naPeca.volume);
  const t = performance.now(), depois = (await pedir({ tipo: "massaPecas", chaves: ["aviao"], semUnir: true })).dados.aviao;
  verdade("  segunda vez: resultado guardado, também para a lista", depois.aeronaveUnida === true && performance.now() - t < 100, depois);
}

console.log(`\n${total - falhas} de ${total} verificações certas`);
process.exit(falhas ? 1 : 0);
