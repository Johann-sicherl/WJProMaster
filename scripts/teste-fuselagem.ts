// Aeronave, fatia A3 (docs/funcional/aeronave.md §5, critério 2): motor da fuselagem. O volume e as seções do sólido
// são conferidos contra uma conta refeita aqui (polígono da curva da seção), não contra a função que o motor usa.
import { perfilDaRevolucao } from "../src/esboco/aerofolio";
import opencascade from "replicad-opencascadejs";
import { getOC, makeBox, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import {
  aplicarPose, areaDaSecao, desfazerPose, erroSecoes, meiaLarguraEm, MODELOS_FUSELAGEM, secoesDoModelo, superficieFuselagem, volumeDasSecoes,
} from "../src/aeronave/fuselagem";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { perfilNaca } from "../src/aerofolios/perfil";
import { referencial } from "../src/esboco/referencial";
import { volumeCentro, volumeFino } from "../src/kernel/avaliar";
import { solidoFuselagem } from "../src/kernel/fuselagem";
import { listarSolidos } from "../src/kernel/topologia";
import { novoEsboco, type FeatureEsboco, type Plano, type Vec3 } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const oc = getOC() as any;

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
function recusa(nome: string, f: () => unknown, trecho: RegExp) {
  let m = "(não recusou)";
  try { f(); } catch (e) { m = (e as Error).message; }
  verdade(`recusa: ${nome}`, trecho.test(m), m);
}
type S = [number, number, number, number, number];
const tabela = (l: S[]): SecaoFuselagem[] => l.map(([x, altura, largura, centroY, canto], i) => ({ id: i + 1, x, altura, largura, centroY, canto }));
const fus = (secoes: SecaoFuselagem[], x: Partial<FeatureFuselagem> = {}): FeatureFuselagem => ({
  id: "f1", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a1", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes", secoes, ...x,
} as FeatureFuselagem);
const valido = (s: Shape3D) => new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid(s.wrapped) as boolean;
const nomes = (r: ReturnType<typeof solidoFuselagem>) => r.faces.map((f) => f.entidade).sort().join(" ");
const dv = (v: number, t: number) => Math.abs(v / t - 1);

/** Volume por fatias: área do polígono da seção, fórmula do cadarço, 60 fatias de Simpson por vão. */
function volumeIndependente(f: FeatureFuselagem): number {
  const s = superficieFuselagem(f)!;
  const area = (x: number) => {
    const p = Array.from({ length: 1201 }, (_, i) => { const u = i / 1200; return s.ponto(x, u * u * (3 - 2 * u), "esquerda"); });
    return Math.abs(p.slice(1).reduce((a, q, i) => a + p[i][2] * q[1] - q[2] * p[i][1], 0));
  };
  let v = 0;
  for (let i = 1; i < f.secoes.length; i++) {
    const a = f.secoes[i - 1].x, h = (f.secoes[i].x - a) / 60;
    for (let k = 0; k <= 60; k++) v += ((k % 60 ? (k % 2 ? 4 : 2) : 1) * h * area(Math.min(a + k * h, s.x1))) / 3;
  }
  return v;
}
/** Corta o sólido no plano X e devolve a caixa exata do corte (pontos da curva), sem usar a tabela. */
function corte(s: Shape3D, x: number): Vec3[] {
  const pl = new oc.gp_Pln(new oc.gp_Pnt(x, 0, 0), new oc.gp_Dir(1, 0, 0));
  const sec = new oc.BRepAlgoAPI_Section(s.wrapped, pl, false);
  sec.ComputePCurveOn1(false);
  sec.Approximation(false);
  sec.Build(new oc.Message_ProgressRange());
  const pts: Vec3[] = [];
  const ex = new oc.TopExp_Explorer(sec.Shape(), oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) {
    const c = new oc.BRepAdaptor_Curve(oc.TopoDS.Edge ? oc.TopoDS.Edge(ex.Current()) : oc.TopoDS_Cast.Edge_1(ex.Current()));
    const [a, b] = [c.FirstParameter(), c.LastParameter()];
    for (let i = 0; i <= 400; i++) { const p = c.Value(a + ((b - a) * i) / 400); pts.push([p.X(), p.Y(), p.Z()]); }
  }
  return pts;
}

// ---------- seções: volume, forma e nomes ----------
const base = tabela([[0, 0, 0, 0, 0], [60, 70, 60, 0, 0], [200, 120, 100, 0, 0], [450, 120, 100, 5, 0], [650, 80, 60, 15, 0], [800, 50, 36, 20, 0], [900, 30, 16, 24, 0]]);
const sobe = (c: number) => base.map((s) => ({ ...s, canto: c }));
const casos: [string, SecaoFuselagem[], string][] = [
  ["7 seções, nariz em ponto, cauda aberta, centroY variável", base, "cauda direita esquerda"],
  ["canto 0, 100, 40 na mesma peça", base.map((s, i) => ({ ...s, canto: [0, 0, 100, 100, 40, 0, 0][i] })), "cauda direita esquerda"],
  ["canto 100 em todas", sobe(100), "cauda direita esquerda"],
  ["canto 50 em todas", sobe(50), "cauda direita esquerda"],
  ["nariz e cauda em ponto", [...base.slice(0, 6), { ...base[6], altura: 0, largura: 0 }], "direita esquerda"],
  ["nariz e cauda abertos", base.slice(1), "cauda direita esquerda nariz"],
  ["duas seções, abertas", tabela([[0, 20, 20, 0, 0], [600, 14, 14, 0, 0]]), "cauda direita esquerda nariz"],
  ["duas seções, cone", tabela([[0, 0, 0, 0, 0], [100, 40, 40, 0, 0]]), "cauda direita esquerda"],
  ["duas seções, elipse → retângulo", tabela([[-50, 40, 60, 0, 0], [100, 80, 30, 30, 100]]), "cauda direita esquerda nariz"],
  ...MODELOS_FUSELAGEM.map((m): [string, SecaoFuselagem[], string] => {
    const s = secoesDoModelo(m.id);
    return [`modelo ${m.nome}`, s, ["cauda direita esquerda", ...(s[0].altura ? ["nariz"] : [])].join(" ")];
  }),
];
for (const [nome, secoes, esperado] of casos) {
  const f = fus(secoes), t0 = performance.now(), r = solidoFuselagem(f), ms = performance.now() - t0, s = r.solidos[0];
  const v = volumeFino(s), t = volumeIndependente(f);
  verdade(`${nome}: válido, um corpo, volume a < 0,2 % da integral`, valido(s) && listarSolidos(s).length === 1 && dv(v, t) < 0.002, `${(100 * dv(v, t)).toFixed(5)} % · ${ms.toFixed(0)} ms`);
  verdade(`${nome}: integral do motor = a independente`, dv(volumeDasSecoes(secoes), t) < 1e-4, `${(100 * dv(volumeDasSecoes(secoes), t)).toFixed(5)} %`);
  verdade(`${nome}: faces`, nomes(r) === esperado && r.faces.length === s.faces.length && r.faces.every((a) => s.faces.some((b) => b.isSame(a.face))), nomes(r));
  // seção medida no corte do sólido; nas pontas o corte é logo dentro
  let pior = 0, fora = 0;
  secoes.forEach((q, i) => {
    if (!i || i === secoes.length - 1) return;
    const p = corte(s, q.x), ys = p.map((a) => a[1]), zs = p.map((a) => a[2]);
    pior = Math.max(pior, ...[[Math.max(...ys), q.centroY + q.altura / 2], [Math.min(...ys), q.centroY - q.altura / 2], [Math.max(...zs), q.largura / 2], [Math.min(...zs), -q.largura / 2]].map(([a, b]) => Math.abs(a - b)));
  });
  const sup = superficieFuselagem(f)!;
  for (const k of [0.13, 0.37, 0.71, 0.9]) {
    const x = sup.x0 + k * (sup.x1 - sup.x0);
    for (const [, y, z] of corte(s, x)) {
      const w = meiaLarguraEm(sup, x, y), c = sup.secaoEm(x);
      // perto de cima e de baixo a largura muda rápido com y: ali conta a distância em y
      const dy = Math.min(Math.abs(c.centroY + c.meiaAltura - y), Math.abs(c.centroY - c.meiaAltura - y));
      fora = Math.max(fora, w === null ? dy : Math.min(Math.abs(w - Math.abs(z)), dy > 0.02 * c.meiaAltura ? Infinity : dy));
    }
  }
  verdade(`${nome}: seção na posição pedida e pele calculada = sólido, < 0,05 mm`, pior < 0.05 && fora < 0.05 && Number.isFinite(pior + fora), `${pior.toExponential(1)} · ${fora.toExponential(1)} mm`);
}

// ---------- a pele aguenta operação do kernel (com canto alto ele já devolveu sólido errado sem acusar) ----------
for (const [nome, cantos] of [["canto 100", base.map(() => 100)], ["canto 0, 100 e 40", [0, 0, 100, 100, 40, 0, 0]], ["canto 85", base.map(() => 85)]] as [string, number[]][]) {
  const f = fus(base.map((s, i) => ({ ...s, canto: cantos[i] }))), s = solidoFuselagem(f).solidos[0], sup = superficieFuselagem(f)!;
  const soma = (n: number, a: number, b: number, g: (x: number) => number) => Array.from({ length: n }, (_, i) => g(a + ((i + 0.5) * (b - a)) / n)).reduce((x, y) => x + y, 0) * (b - a) / n;
  const frente = soma(400, 0, 333, (x) => areaDaSecao(sup.secaoEm(x)));
  const meia = volumeFino(s.clone().cut(makeBox([333, -300, -300], [2000, 300, 300])) as Shape3D);
  verdade(`${nome}: cortada em X = 333, o volume bate com a conta`, dv(meia, frente) < 0.002, `${(100 * dv(meia, frente)).toFixed(4)} %`);
  // placa que atravessa de lado, como uma asa
  const comum = soma(40, 250, 400, (x) => soma(30, -6, 9, (y) => 2 * meiaLarguraEm(sup, x, y)!));
  const unida = s.clone().fuse(makeBox([250, -6, -300], [400, 9, 300])) as Shape3D, alvo = volumeDasSecoes(f.secoes) + 150 * 15 * 600 - comum;
  verdade(`${nome}: unida a uma placa que atravessa, um corpo e volume certo`, listarSolidos(unida).length === 1 && valido(unida) && dv(volumeFino(unida), alvo) < 0.002, `${(100 * dv(volumeFino(unida), alvo)).toFixed(4)} %`);
}

// ---------- forma da seção ----------
const elipse = superficieFuselagem(fus(tabela([[0, 120, 100, 7, 0], [10, 120, 100, 7, 0]])))!;
const desvio = Math.max(...Array.from({ length: 101 }, (_, i) => { const [, y, z] = elipse.ponto(5, i / 100, "direita"); return Math.abs(Math.hypot((y - 7) / 60, z / 50) - 1); }));
verdade("canto 0 é elipse exata, e a área é πab", desvio < 1e-12 && dv(areaDaSecao(elipse.secaoEm(5)), Math.PI * 60 * 50) < 1e-8);
const areas = [0, 25, 50, 75, 100].map((c) => areaDaSecao(superficieFuselagem(fus(tabela([[0, 2, 2, 0, c], [10, 2, 2, 0, c]])))!.secaoEm(3)) / 4);
verdade("canto sobe: a área cresce até perto do retângulo", areas.every((a, i) => !i || a > areas[i - 1]) && areas[4] > 0.96 && areas[4] < 1, areas.map((a) => a.toFixed(3)).join(" "));
const meio = superficieFuselagem(fus(tabela([[0, 10, 10, 0, 0], [10, 10, 10, 0, 100]])))!.secaoEm(5);
verdade("canto no meio de 0 e 100 é 50", Math.abs(areaDaSecao(meio) / 100 - areas[2]) < 1e-9);
const tubo = superficieFuselagem(fus(base))!;
verdade("entre seções de mesma altura e largura o trecho é reto, e nada passa da maior", [210, 300, 440].every((x) => Math.abs(tubo.secaoEm(x).meiaAltura - 60) < 1e-9)
  && Array.from({ length: 901 }, (_, x) => tubo.secaoEm(x)).every((s) => s.meiaAltura <= 60 + 1e-9 && s.meiaLargura <= 50 + 1e-9 && s.meiaAltura >= 0));
verdade("pele lisa: a tangente não salta nas seções", base.slice(1, -1).every(({ x }) => [0.1, 0.3, 0.5, 0.8].every((t) => {
  const h = 1e-4, [a, b, c] = [x - h, x, x + h].map((v) => tubo.ponto(v, t, "esquerda"));
  return [1, 2].every((k) => Math.abs((c[k] - b[k]) - (b[k] - a[k])) / h < 1e-3);
})));
verdade("fora do comprimento ou da altura não há pele", meiaLarguraEm(tubo, -1, 0) === null && meiaLarguraEm(tubo, 901, 0) === null && meiaLarguraEm(tubo, 300, 90) === null
  && Math.abs(meiaLarguraEm(tubo, 200, 0)! - 50) < 1e-9);

// ---------- recusas ----------
const troca = (i: number, x: Partial<SecaoFuselagem>) => () => solidoFuselagem(fus(base.map((s, k) => (k === i ? { ...s, ...x } : s))));
recusa("fora de ordem", troca(3, { x: 100 }), /Seção 4 fora de ordem/);
recusa("repetida", troca(3, { x: 200 }), /seções 3 e 4 estão na mesma posição/);
recusa("uma seção só", () => solidoFuselagem(fus(base.slice(2, 3))), /pelo menos duas/);
recusa("nenhuma seção", () => solidoFuselagem(fus([])), /pelo menos duas/);
recusa("ponto no meio", troca(3, { altura: 0, largura: 0 }), /só a primeira e a última/);
recusa("largura 0 com altura", troca(6, { largura: 0 }), /Seção 7.*use 0 nas duas/);
recusa("altura negativa", troca(2, { altura: -5 }), /negativas/);
recusa("canto acima de 100", troca(2, { canto: 101 }), /0 \(elipse\) a 100/);
recusa("campo sem número", troca(2, { centroY: NaN }), /sem número/);
recusa("duas pontas", () => solidoFuselagem(fus(tabela([[0, 0, 0, 0, 0], [100, 0, 0, 0, 0]]))), /fecham em ponto/);
verdade("tabela boa não tem erro", erroSecoes(base) === null);

// ---------- revolução ----------
const rev = (x: Partial<FeatureFuselagem> = {}) => fus([], { modo: "revolucao", perfil: perfilNaca("0012"), comprimento: 300, diametro: 40, ...x });
{
  const f = rev(), t0 = performance.now(), r = solidoFuselagem(f), ms = performance.now() - t0, [[x0, y0, z0], [x1, y1, z1]] = r.solidos[0].boundingBox.bounds;
  verdade("revolução: válida, nariz na origem, comprimento e diâmetro pedidos", valido(r.solidos[0]) && [x0, x1 - 300, y1 - 20, z1 - 20, y0 + 20, z0 + 20].every((v) => Math.abs(v) < 0.05), `${ms.toFixed(0)} ms`);
  verdade("revolução: faces casco e cauda", nomes(r) === "casco cauda" && nomes(solidoFuselagem(rev({ comprimento: 420, diametro: 55 }))) === "casco cauda", nomes(r));
  const s = superficieFuselagem(f)!, p = corte(r.solidos[0], 90), m = Math.max(...p.map((q) => Math.abs(Math.hypot(q[1], q[2]) - s.secaoEm(90).meiaAltura)));
  verdade("revolução: a pele calculada é a do sólido", p.length > 0 && m < 1e-4, `${m.toExponential(1)} mm`);
}
{ // arqueado: gira a espessura, sem a curvatura; o simétrico não muda
  const simetrico = perfilNaca("0012");
  verdade("revolução: perfil simétrico passa sem ser tocado", perfilDaRevolucao(simetrico) === simetrico);
  for (const n of ["2412", "4415", "23012"]) {
    const p = perfilNaca(n), f = rev({ perfil: p }), r = solidoFuselagem(f), [[x0, y0], [x1, y1]] = r.solidos[0].boundingBox.bounds;
    verdade(`revolução com ${n}: sólido válido nas medidas pedidas`, valido(r.solidos[0]) && nomes(r) === "casco cauda" && [x0, x1 - 300, y1 - 20, y0 + 20].every((v) => Math.abs(v) < 0.05));
    const q = perfilDaRevolucao(p), alto = 2 * Math.max(...q.extradorso.map((v) => v[1])), pedido = Number(n.slice(-2)) / 100;
    verdade(`revolução com ${n}: espessura do perfil mantida`, Math.abs(alto - pedido) < 0.002 && q.extradorso.every((v, i) => v[1] >= 0 && v[1] === Math.abs(q.intradorso[i][1])), alto.toFixed(4));
  }
}
recusa("revolução sem perfil", () => solidoFuselagem(rev({ perfil: undefined })), /escolha um perfil/);
recusa("revolução sem comprimento", () => solidoFuselagem(rev({ comprimento: 0 })), /comprimento/);
recusa("revolução sem diâmetro", () => solidoFuselagem(rev({ diametro: undefined })), /diâmetro/);

// ---------- extrusão ----------
function retangulo(plano: Plano, a: number, b: number, w: number, h: number, aberto = false) {
  const suporte = { tipo: "plano", plano, deslocamento: 0 } as const, e: FeatureEsboco = novoEsboco(1, suporte);
  [[a, b], [a + w, b], [a + w, b + h], [a, b + h]].forEach(([x, y], i) => e.pontos.push({ id: `p${i}`, x, y }));
  for (let i = 0; i < (aberto ? 3 : 4); i++) e.geos.push({ id: `l${i}`, tipo: "linha", p1: `p${i}`, p2: `p${(i + 1) % 4}` });
  return { esboco: e, referencial: referencial(suporte) };
}
const ext = (x: Partial<FeatureFuselagem> = {}) => fus([], { modo: "extrusao", esboco: "e1", comprimento: 50, ...x });
{
  const r = solidoFuselagem(ext(), retangulo("XY", 0, -20, 300, 40)), [[x0, y0, z0], [x1, y1, z1]] = r.solidos[0].boundingBox.bounds;
  verdade("extrusão de lado: metade para cada lado, volume exato", valido(r.solidos[0]) && dv(volumeFino(r.solidos[0]), 300 * 40 * 50) < 1e-9 && [x0, x1 - 300, y0 + 20, y1 - 20, z0 + 25, z1 - 25].every((v) => Math.abs(v) < 1e-3));
  verdade("extrusão: faces pelo id da linha", nomes(r) === "fim inicio l0 l1 l2 l3", nomes(r));
  const baixo = r.faces.find((q) => q.entidade === "l0")!.face.center, topo = r.faces.find((q) => q.entidade === "l2")!.face.center;
  verdade("extrusão: cada nome na face certa", Math.abs(baixo.y + 20) < 1e-6 && Math.abs(topo.y - 20) < 1e-6);
  const t = solidoFuselagem(ext({ comprimento: 400 }), retangulo("YZ", -10, -15, 20, 30)), [[a], [b]] = t.solidos[0].boundingBox.bounds;
  verdade("extrusão da seção: do esboço para trás", valido(t.solidos[0]) && Math.abs(a) < 1e-3 && Math.abs(b - 400) < 1e-3 && dv(volumeFino(t.solidos[0]), 20 * 30 * 400) < 1e-9);
  verdade("extrusão não tem pele por seções", superficieFuselagem(ext()) === null);
}
{
  const suporte = { tipo: "plano", plano: "YZ" as Plano, deslocamento: 0 } as const, e = novoEsboco(1, suporte);
  e.pontos.push({ id: "c", x: 0, y: 0 });
  e.geos.push({ id: "k", tipo: "circulo", c: "c", r: 12 });
  const r = solidoFuselagem(ext({ comprimento: 100 }), { esboco: e, referencial: referencial(suporte) });
  verdade("extrusão de círculo: tubo", nomes(r) === "fim inicio k" && dv(volumeFino(r.solidos[0]), Math.PI * 144 * 100) < 1e-6);
}
recusa("extrusão sem esboço", () => solidoFuselagem(ext({ esboco: undefined })), /escolha um esboço/);
recusa("extrusão com contorno aberto", () => solidoFuselagem(ext(), retangulo("XY", 0, 0, 30, 10, true)), /aberto/);
recusa("extrusão sem comprimento", () => solidoFuselagem(ext({ comprimento: 0 }), retangulo("XY", 0, 0, 30, 10)), /comprimento/);

// ---------- pose, espelhar e nomes estáveis ----------
{
  const pose = { x: 120, y: 30, z: 90, giro: 35 }, f = fus(base), g = fus(base, { pose });
  const a = solidoFuselagem(f), b = solidoFuselagem(g), ca = volumeCentro(a.solidos[0]), cb = volumeCentro(b.solidos[0]), p = aplicarPose(pose, ca.centro);
  verdade("pose com giro: mesmo volume, válido, centro girado em X e depois deslocado", valido(b.solidos[0]) && dv(cb.volume, ca.volume) < 1e-9 && p.every((v, i) => Math.abs(v - cb.centro[i]) < 1e-6));
  verdade("pose: faces são do sólido e com os mesmos nomes", nomes(a) === nomes(b) && b.faces.every((q) => b.solidos[0].faces.some((h) => h.isSame(q.face))));
  verdade("desfazerPose volta ao sistema local", desfazerPose(pose, p).every((v, i) => Math.abs(v - ca.centro[i]) < 1e-9));

  const t0 = performance.now(), d = solidoFuselagem(fus(base, { pose, espelhar: true })), ms = performance.now() - t0, cd = volumeCentro(d.solidos[1]);
  verdade("dois booms: dois corpos válidos e iguais, um em cada lado", d.solidos.length === 2 && d.solidos.every(valido) && dv(cd.volume, ca.volume) < 1e-9
    && Math.abs(cd.centro[2] + cb.centro[2]) < 1e-6 && Math.abs(cd.centro[1] - cb.centro[1]) < 1e-6 && !d.avisos.length, `${ms.toFixed(0)} ms`);
  verdade("dois booms: nomes da cópia com E, cada um na face certa", nomes(d) === "cauda caudaE direita direitaE esquerda esquerdaE" && d.faces.filter((q) => q.entidade.endsWith("E")).every((q) => {
    const o = d.faces.find((h) => `${h.entidade}E` === q.entidade)!.face.center, c = q.face.center;
    return d.solidos[1].faces.some((h) => h.isSame(q.face)) && Math.hypot(c.x - o.x, c.y - o.y, c.z + o.z) < 1e-4;
  }));
  verdade("dois booms que se cruzam: aviso", /se cruzam/.test(solidoFuselagem(fus(base, { pose: { x: 0, y: 0, z: 20, giro: 0 }, espelhar: true })).avisos.join()));
  recusa("espelhar no plano de simetria", () => solidoFuselagem(fus(base, { espelhar: true })), /plano de simetria/);
  const revE = solidoFuselagem(rev({ pose: { x: 0, y: 0, z: 80, giro: 0 }, espelhar: true }));
  verdade("revolução espelhada", revE.solidos.every(valido) && nomes(revE) === "casco cascoE cauda caudaE");
  const eE = solidoFuselagem(ext({ pose: { x: 0, y: 0, z: 80, giro: 20 }, espelhar: true }), retangulo("XY", 0, -20, 300, 40));
  verdade("extrusão espelhada", eE.solidos.every(valido) && eE.faces.length === 12);

  const lado = (r: ReturnType<typeof solidoFuselagem>, n: string) => r.faces.find((q) => q.entidade === n)!.face.center;
  const mudadas = [base.map((s, i) => (i === 3 ? { ...s, largura: 140, centroY: 20 } : s)), base.filter((_, i) => i !== 4), base.map((s) => ({ ...s, canto: 70 })),
    [...base.slice(0, 2), { id: 9, x: 130, altura: 100, largura: 85, centroY: 0, canto: 10 }, ...base.slice(2)]].map((s) => solidoFuselagem(fus(s)));
  verdade("nomes não mudam ao mudar medida, tirar ou pôr seção", mudadas.every((r) => nomes(r) === nomes(a) && lado(r, "esquerda").z > 0 && lado(r, "direita").z < 0 && lado(r, "cauda").x > 899));
}

// ---------- tempo ----------
{
  const t: number[] = [];
  for (let i = 0; i < 15; i++) { const t0 = performance.now(); solidoFuselagem(fus(base)); t.push(performance.now() - t0); }
  console.log(`     tempo de 7 seções, mediana de 15: ${t.sort((a, b) => a - b)[7].toFixed(0)} ms`);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nFuselagem: tudo certo.");
process.exit(falhas ? 1 : 0);
