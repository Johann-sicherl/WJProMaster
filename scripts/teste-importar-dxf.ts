// Teste do "Importar DXF como esboço" em Node: o leitor ASCII, as unidades ($INSUNITS), as camadas, a origem,
// a união das pontas, o relatório das não suportadas e a extrusão de contornos importados no kernel.
//   (os DXF de exemplo são gerados aqui mesmo)
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { novaFeature, novoEsboco, type FeatureEsboco, type FeatureExtrusao } from "../src/model";
import { regenerar } from "../src/kernel/regenerar";
import { SolverEsboco } from "../src/esboco/solver";
import {
  importarDxfNoEsboco, lerDxf, LIMITE_ENTIDADES_DXF, resumoImportacao, unidadeDoArquivo, UNIDADES_DXF,
  type DxfLido, type OpcoesImportarDxf,
} from "../src/esboco/importarDxf";
import { mapaPontos } from "../src/esboco/geometria";

const require = createRequire(import.meta.url);
const OC = await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") });
setOC(OC);
const solver = await SolverEsboco.criar();

let falhas = 0;
function confere(nome: string, obtido: number, esperado: number, tol = 1e-3) {
  const ok = Math.abs(obtido - esperado) <= tol * Math.max(1, Math.abs(esperado));
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}: ${obtido.toFixed(3)} (esperado ${esperado.toFixed(3)})`);
}
function verdade(nome: string, v: boolean) {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}`);
}

// ---------- gerador de DXF de exemplo ----------
type Par = [number, string | number];
const par = (ps: Par[]) => ps.map(([c, v]) => `${c}\n${v}`).join("\n");
const ent = (tipo: string, camada: string, ps: Par[]): string => par([[0, tipo], [8, camada], ...ps]);
const linha = (c: string, x0: number, y0: number, x1: number, y1: number) => ent("LINE", c, [[10, x0], [20, y0], [30, 0], [11, x1], [21, y1], [31, 0]]);
const circulo = (c: string, x: number, y: number, r: number, extra: Par[] = []) => ent("CIRCLE", c, [[10, x], [20, y], [30, 0], [40, r], ...extra]);
const arco = (c: string, x: number, y: number, r: number, a0: number, a1: number, extra: Par[] = []) =>
  ent("ARC", c, [[10, x], [20, y], [30, 0], [40, r], [50, a0], [51, a1], ...extra]);
const lwpoli = (c: string, pts: [number, number, number?][], fechada: boolean) =>
  ent("LWPOLYLINE", c, [[90, pts.length], [70, fechada ? 1 : 0], ...pts.flatMap(([x, y, b]): Par[] => [[10, x], [20, y], ...(b ? ([[42, b]] as Par[]) : [])])]);
const dxf = (corpo: string[], insunits?: number, extraHeader = "") =>
  [
    par([[0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, "AC1015"], ...(insunits === undefined ? [] : ([[9, "$INSUNITS"], [70, insunits]] as Par[]))]),
    extraHeader,
    par([[0, "ENDSEC"], [0, "SECTION"], [2, "ENTITIES"]]),
    ...corpo,
    par([[0, "ENDSEC"], [0, "EOF"]]),
  ].filter(Boolean).join("\n") + "\n";

const plano = () => novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
const extrusao = (esb: FeatureEsboco, prof: number): FeatureExtrusao => ({
  ...(novaFeature("extrusao", 1) as FeatureExtrusao), esboco: esb.id, profundidade: prof, operacao: "adicionar",
});
const opc = (l: DxfLido, o: Partial<OpcoesImportarDxf> = {}): OpcoesImportarDxf => ({
  fator: 1, camadas: new Set(l.camadas.keys()), origem: "arquivo", tol: 0.01, ...o,
});
function importar(texto: string, o: Partial<OpcoesImportarDxf> = {}) {
  const l = lerDxf(texto);
  const e = plano();
  const rel = importarDxfNoEsboco(e, l, opc(l, o));
  const r = solver.resolver(e);
  return { l, e, rel, r };
}
function lanca(nome: string, f: () => unknown, trecho: RegExp) {
  try {
    f();
    verdade(`${nome}: devia falhar`, false);
  } catch (err) {
    const m = (err as Error).message;
    verdade(`${nome}: "${m.slice(0, 80)}"`, trecho.test(m));
  }
}

// 1. Retângulo 100×60 com furo Ø20 (polilinha fechada + círculo), mais texto e cota que não importamos
{
  const t = dxf([
    lwpoli("CORTE", [[0, 0], [100, 0], [100, 60], [0, 60]], true),
    circulo("CORTE", 50, 30, 10),
    ent("TEXT", "ANOTACAO", [[10, 5], [20, 5], [40, 3], [1, "peça 1"]]),
    ent("DIMENSION", "ANOTACAO", [[10, 0], [20, 0]]),
    ent("INSERT", "CORTE", [[2, "BLOCO"], [10, 0], [20, 0]]),
  ], 4);
  const { l, e, rel, r } = importar(t, { camadas: new Set(["CORTE"]) });
  verdade("1: DXF lido (7 camadas/entidades: 2 ok + 1 INSERT na camada CORTE)", l.ents.length === 2 && l.nao.length === 3);
  verdade("1: relatório conta 4 linhas + 1 círculo", rel.linhas === 4 && rel.circulos === 1);
  verdade("1: 4 pontas unidas (retângulo fecha)", rel.unidas === 4);
  verdade("1: só o INSERT (da camada escolhida) entra no relatório", rel.naoSuportadas.size === 1 && rel.naoSuportadas.get("INSERT") === 1);
  verdade("1: resumo cita o que ficou de fora", /Não suportadas.*1 INSERT/.test(resumoImportacao(rel)));
  verdade("1: sem relações (pontas compartilham o ponto) e sem conflito", e.restricoes.length === 0 && r.conflitantes.length === 0 && r.ok);
  verdade("1: camadas listadas com contagem", l.camadas.get("CORTE")!.ok === 2 && l.camadas.get("ANOTACAO")!.nao === 2);
  const sol = regenerar([e, extrusao(e, 5)]);
  confere("1: volume da placa com furo", sol.volume ?? 0, (100 * 60 - Math.PI * 100) * 5);
}

// 2. Perfil com arcos e polilinha com bojo: pista de 80×20 (retas + ARC + LWPOLYLINE de bojo 1)
{
  const t = dxf([
    linha("0", 10, 0, 70, 0),
    arco("0", 70, 10, 10, 270, 90),
    linha("0", 70, 20, 10, 20),
    lwpoli("0", [[10, 20, 1], [10, 0]], false), // semicírculo anti-horário pela esquerda
  ]);
  const { rel, e, r } = importar(t);
  verdade("2: 2 linhas + 2 arcos (bojo virou arco)", rel.linhas === 2 && rel.arcos === 2 && rel.unidas === 4);
  verdade("2: resolvido sem conflito", r.ok && r.conflitantes.length === 0);
  const sol = regenerar([e, extrusao(e, 4)]);
  confere("2: volume da pista", sol.volume ?? 0, (60 * 20 + Math.PI * 100) * 4);
}

// 2b. Bojo negativo (horário) e polilinha fechada com bojo no último vértice
{
  // quadrado 20×20 com o lado direito abaulado para fora (bojo − de baixo para cima? usa horário: de cima para baixo é +)
  const t = dxf([lwpoli("0", [[0, 0], [20, 0, 0.5], [20, 20], [0, 20]], true)]); // lado direito: de (20,0) a (20,20) CCW bojo 0,5 → abaula para a direita
  const { e, rel } = importar(t);
  verdade("2b: 3 linhas + 1 arco", rel.linhas === 3 && rel.arcos === 1);
  // segmento de circunferência: θ = 4·atan(0,5), corda 20
  const theta = 4 * Math.atan(0.5), r = 20 / (2 * Math.sin(theta / 2));
  const seg = (r * r * (theta - Math.sin(theta))) / 2;
  const sol = regenerar([e, extrusao(e, 3)]);
  confere("2b: volume com o abaulado", sol.volume ?? 0, (400 + seg) * 3, 5e-3);
  const t2 = dxf([lwpoli("0", [[0, 0], [20, 0], [20, 20, -0.5], [0, 20]], true)]); // abaulado horário: lado de cima entra? (20,20)→(0,20) bojo − : para baixo
  const r2 = importar(t2);
  const sol2 = regenerar([r2.e, extrusao(r2.e, 3)]);
  confere("2b: bojo negativo abaula para o lado oposto", sol2.volume ?? 0, (400 - seg) * 3, 5e-3);
}

// 3. Folga entre as pontas: a tolerância une; sem ela o contorno não fecha
{
  const t = dxf([
    linha("0", 0, 0, 40, 0),
    linha("0", 40.004, 0.003, 40, 20),
    linha("0", 40, 20.002, 0, 20),
    linha("0", 0.003, 20, 0, 0.004),
  ]);
  const a = importar(t, { tol: 0.01 });
  verdade("3: tolerância 0,01 une as 4 quinas", a.rel.unidas === 4 && a.e.pontos.length === 4);
  const sol = regenerar([a.e, extrusao(a.e, 2)]);
  confere("3: extruda 40×20×2", sol.volume ?? 0, 1600, 5e-3);
  const b = importar(t, { tol: 0.0005 });
  verdade("3: tolerância 0,0005 deixa 8 pontas soltas", b.rel.unidas === 0 && b.e.pontos.length === 8);
}

// 4. Unidades: polegada pelo $INSUNITS, escolha manual e arquivo sem unidade
{
  const quad = [lwpoli("0", [[0, 0], [2, 0], [2, 1], [0, 1]], true)];
  const l = lerDxf(dxf(quad, 1));
  const u = unidadeDoArquivo(l);
  verdade("4: $INSUNITS = 1 → polegada declarada", l.unidade === 1 && u.codigo === 1 && u.declarada);
  const mm = UNIDADES_DXF.find((x) => x.codigo === u.codigo)!.mm;
  const e = plano();
  importarDxfNoEsboco(e, l, opc(l, { fator: mm }));
  solver.resolver(e);
  const sol = regenerar([e, extrusao(e, 2)]);
  confere("4: 2×1 pol extruda 50,8×25,4×2 mm", sol.volume ?? 0, 50.8 * 25.4 * 2);
  const semUnidade = lerDxf(dxf(quad));
  verdade("4: sem $INSUNITS → mm, não declarada", unidadeDoArquivo(semUnidade).codigo === 4 && !unidadeDoArquivo(semUnidade).declarada);
  const cm = importar(dxf(quad, 5), { fator: UNIDADES_DXF.find((x) => x.codigo === 5)!.mm });
  confere("4: escolher cm multiplica por 10", Math.max(...cm.e.pontos.map((p) => p.x)), 20);
}

// 5. Camadas e origem
{
  const t = dxf([
    lwpoli("CORTE", [[1000, 2000], [1100, 2000], [1100, 2060], [1000, 2060]], true),
    linha("GRAVACAO", 1010, 2010, 1090, 2010),
  ]);
  const so = importar(t, { camadas: new Set(["CORTE"]) });
  verdade("5: só a camada CORTE entra (4 linhas, não 5)", so.rel.linhas === 4);
  const arq = importar(t, { camadas: new Set(["CORTE"]), origem: "arquivo" });
  confere("5: origem do arquivo mantém x = 1000", Math.min(...arq.e.pontos.map((p) => p.x)), 1000);
  const canto = importar(t, { camadas: new Set(["CORTE"]), origem: "canto" });
  confere("5: canto na origem: x mínimo 0", Math.min(...canto.e.pontos.map((p) => p.x)), 0);
  confere("5: canto na origem: y mínimo 0", Math.min(...canto.e.pontos.map((p) => p.y)), 0);
  const cen = importar(t, { camadas: new Set(["CORTE"]), origem: "centro" });
  confere("5: centro na origem: x de −50 a 50", Math.min(...cen.e.pontos.map((p) => p.x)), -50);
  verdade("5: caixa do relatório", cen.rel.caixa!.x1 - cen.rel.caixa!.x0 === 100 && cen.rel.caixa!.y1 - cen.rel.caixa!.y0 === 60);
  lanca("5: camada sem nada", () => importar(t, { camadas: new Set(["NAOEXISTE"]) }), /Nada para importar/);
}

// 6. Splines: pontos de ajuste e NURBS de controle (parábola exata)
{
  const t = dxf([
    ent("SPLINE", "0", [[70, 8], [71, 2], [72, 6], [73, 3], [40, 0], [40, 0], [40, 0], [40, 1], [40, 1], [40, 1],
      [10, 0], [20, 0], [10, 25], [20, 20], [10, 50], [20, 0]]),
    linha("0", 50, 0, 0, 0),
  ]);
  const { rel, e } = importar(t);
  verdade("6: spline de controle: 1 spline aproximada + o fecho da base", rel.splines === 1 && rel.splinesAproximadas === 1 && rel.linhas === 1);
  const sol = regenerar([e, extrusao(e, 1)]);
  confere("6: área sob a parábola (2/3 · 50 · 10)", sol.volume ?? 0, (2 / 3) * 50 * 10, 0.01);
  const t2 = dxf([
    ent("SPLINE", "0", [[70, 0], [71, 3], [74, 4], [11, 0], [21, 0], [11, 10], [21, 8], [11, 30], [21, 8], [11, 40], [21, 0]]),
    linha("0", 40, 0, 0, 0),
  ]);
  const b = importar(t2);
  verdade("6: spline por pontos de ajuste usa os 4 pontos", b.rel.splines === 1 && b.rel.splinesAproximadas === 0 && b.e.pontos.length >= 4);
  verdade("6: extruda", (regenerar([b.e, extrusao(b.e, 1)]).volume ?? 0) > 200);
}

// 7. Elipses: inteira e meia elipse fechada por linha
{
  const inteira = dxf([ent("ELLIPSE", "0", [[10, 0], [20, 0], [30, 0], [11, 20], [21, 0], [31, 0], [40, 0.5], [41, 0], [42, 2 * Math.PI]])]);
  const a = importar(inteira);
  verdade("7: elipse inteira", a.rel.elipses === 1 && a.r.ok);
  confere("7: volume da elipse a=20 b=10", regenerar([a.e, extrusao(a.e, 2)]).volume ?? 0, Math.PI * 200 * 2, 2e-3);
  const meia = dxf([
    ent("ELLIPSE", "0", [[10, 0], [20, 0], [30, 0], [11, 20], [21, 0], [31, 0], [40, 0.5], [41, 0], [42, Math.PI]]),
    linha("0", -20, 0, 20, 0),
  ]);
  const b = importar(meia);
  verdade("7: meia elipse + linha: pontas ligadas por Coincidente", b.rel.elipses === 1 && b.e.restricoes.filter((x) => x.tipo === "coincidente").length === 2);
  confere("7: volume da meia elipse", regenerar([b.e, extrusao(b.e, 2)]).volume ?? 0, Math.PI * 100 * 2, 5e-3);
}

// 8. POLYLINE antiga (VERTEX/SEQEND) e normal de extrusão −Z (espelho)
{
  const vert = (x: number, y: number) => ent("VERTEX", "0", [[10, x], [20, y], [30, 0]]);
  const t = dxf([
    ent("POLYLINE", "0", [[66, 1], [70, 1]]), vert(0, 0), vert(30, 0), vert(30, 10), vert(0, 10), par([[0, "SEQEND"], [8, "0"]]),
  ]);
  const { rel, e } = importar(t);
  verdade("8: POLYLINE fechada → 4 linhas unidas", rel.linhas === 4 && rel.unidas === 4);
  confere("8: volume 30×10×2", regenerar([e, extrusao(e, 2)]).volume ?? 0, 600);
  const esp = importar(dxf([circulo("0", 10, 5, 3, [[210, 0], [220, 0], [230, -1]])]));
  confere("8: normal −Z espelha o centro do círculo em x", esp.e.pontos[0].x, -10);
  const espArco = importar(dxf([arco("0", 0, 0, 10, 0, 90, [[230, -1]])]));
  const pm = mapaPontos(espArco.e);
  const g = espArco.e.geos.find((x) => x.tipo === "arco")!;
  const ini = pm.get((g as any).ini)!, fim = pm.get((g as any).fim)!;
  verdade("8: arco de 0° a 90° com normal −Z vira de 90° a 180° (ini em (0,10), fim em (−10,0))",
    Math.abs(ini.x) < 1e-6 && Math.abs(ini.y - 10) < 1e-6 && Math.abs(fim.x + 10) < 1e-6 && Math.abs(fim.y) < 1e-6);
  const tipos = (id: string) => lerDxf(dxf([ent(id, "0", [])])).nao.map((x) => x.tipo);
  verdade("8: POLYLINE 3D e malha entram no relatório", lerDxf(dxf([ent("POLYLINE", "0", [[70, 8]]), vert(0, 0), par([[0, "SEQEND"]])])).nao[0]?.tipo === "POLYLINE 3D" && tipos("HATCH")[0] === "HATCH");
}

// 9. Repetidas, nulas e relatório
{
  const t = dxf([
    linha("0", 0, 0, 50, 0), linha("0", 50, 0, 0, 0), // a mesma reta duas vezes
    linha("0", 5, 5, 5, 5), // comprimento zero
    circulo("0", 25, 25, 4), circulo("0", 25, 25, 4), // círculo repetido
    ent("ARC", "0", [[10, 0], [20, 0], [40, 5], [50, 0], [51, 360]]), // volta inteira vira círculo
    ent("SPLINE", "0", [[70, 0], [71, 3]]), // spline vazia
  ]);
  const { rel } = importar(t);
  verdade("9: 1 linha, 2 círculos (o repetido some)", rel.linhas === 1 && rel.circulos === 2);
  verdade("9: 2 repetidas e 2 nulas contadas", rel.repetidas === 2 && rel.degeneradas === 2);
  verdade("9: resumo fala de repetidas e nulas", /2 repetidas ignoradas/.test(resumoImportacao(rel)) && /2 de tamanho nulo/.test(resumoImportacao(rel)));
}

// 10. Erros claros: binário, DWG, vazio, sem desenho, entidades demais
{
  lanca("10: DXF binário", () => lerDxf("AutoCAD Binary DXF\r\n\x1a\x00"), /binário/);
  lanca("10: DWG", () => lerDxf("AC1027\x00\x00\x00lixo"), /DWG/);
  lanca("10: vazio", () => lerDxf(""), /vazio/);
  lanca("10: texto qualquer", () => lerDxf("isto não é um DXF\nde jeito nenhum\n"), /DXF/);
  lanca("10: só texto e cota", () => importar(dxf([ent("TEXT", "0", [[10, 0], [20, 0]])])), /só entidades não suportadas: 1 TEXT/);
  const muitas = dxf(Array.from({ length: LIMITE_ENTIDADES_DXF + 1 }, (_, i) => linha("0", i, 0, i, 1)));
  lanca("10: entidades demais", () => importar(muitas), /limite/);
}

// 11. Arquivo com CRLF e espaços, como o de muitos CADs
{
  const t = dxf([linha("0", 0, 0, 10, 0), linha("0", 10, 0, 10, 10), linha("0", 10, 10, 0, 0)], 4).replace(/\n/g, "\r\n").replace(/^(\d+)\r\n/gm, "  $1\r\n");
  const { rel } = importar(t);
  verdade("11: CRLF e códigos com espaço à esquerda", rel.linhas === 3 && rel.unidas === 3);
}

if (falhas) {
  console.error(`\n${falhas} verificação(ões) falharam`);
  process.exit(1);
}
console.log("\nimportar DXF: tudo certo");
