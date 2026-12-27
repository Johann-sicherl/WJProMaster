// Teste dos recursos da Fase 3 em Node: condições finais, direção 2, inclinação, recurso fino,
// filete/chanfro por aresta, casca, inclinação de faces, nervura, furo ISO, padrões, espelho,
// planos/eixos de referência. Volumes conferidos com conta de mão.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import {
  documentoExemplo, documentoImportado, nomeUnico, novaFeature, novoEsboco, validarDocumento, type Feature, type FeatureEsboco, type FeatureExcluirFace, type FeatureExtrusao, type FeatureFilete, type FeatureMoverFace, type FeatureSubstituirFace, type Referencia,
} from "../src/model";
import { avisoRosca, exportar, exportarDxf, fundir, regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { draw, makeBox, makeCylinder } from "replicad";
import { readFileSync } from "node:fs";
import { entidadesMinusculas } from "../src/esboco/geometria";
import { medidasFuro } from "../src/kernel/furos";
import { topologia } from "../src/kernel/topologia";
import * as op from "../src/esboco/operacoes";
import { ORIGEM } from "../src/esboco/geometria";
import { absorvidosDe, excluirRecursos, filhosDe } from "../src/dependencias";
import {
  ativarConfiguracao, configurarParametro, definirSupressao, definirValorNaConfiguracao, excluirConfiguracao, listarParametros,
  novaConfiguracao, prepararConfiguracoes,
} from "../src/configuracoes";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function confere(nome: string, obtido: number | null | undefined, esperado: number, tol = 2e-3) {
  const v = obtido ?? NaN;
  const ok = Math.abs(v - esperado) <= tol * Math.max(1, Math.abs(esperado));
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}: ${v.toFixed(2)} (esperado ${esperado.toFixed(2)})`);
}
function verdade(nome: string, v: boolean) {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}`);
}
function semErros(nome: string, r: ReturnType<typeof regenerar>) {
  if (r.erros.length) {
    falhas++;
    console.log(`FALHA ${nome}: ${r.erros.map((e) => e.mensagem).join(" | ")}`);
  }
}

/** Esboço com retângulo centrado W×H no plano dado. */
function retangulo(w: number, h: number, plano: "XY" | "XZ" | "YZ" = "XY", cx = 0, cy = 0): FeatureEsboco {
  const e = novoEsboco(1, { tipo: "plano", plano, deslocamento: 0 });
  op.retangulo(e, op.ponto(e, { x: cx - w / 2, y: cy - h / 2 }), op.ponto(e, { x: cx + w / 2, y: cy + h / 2 }));
  return e;
}
function circulo(r: number, cx = 0, cy = 0, plano: "XY" | "XZ" | "YZ" = "XY"): FeatureEsboco {
  const e = novoEsboco(2, { tipo: "plano", plano, deslocamento: 0 });
  op.circulo(e, op.ponto(e, { x: cx, y: cy }), r);
  return e;
}
const ext = (esb: FeatureEsboco, prof: number, mod: Partial<FeatureExtrusao> = {}): FeatureExtrusao => ({
  ...(novaFeature("extrusao", 1) as FeatureExtrusao), esboco: esb.id, profundidade: prof, ...mod,
});
/** Referência à face plana da peça cuja normal e centro batem com o pedido. */
function face(feats: Feature[], normal: [number, number, number], perto: [number, number, number]): Referencia {
  const r = regenerar(feats);
  const fs = r.topologia!.faces.filter((f) => f.normal && f.normal.every((v, i) => Math.abs(v - normal[i]) < 1e-6));
  fs.sort((a, b) => Math.hypot(...a.centro.map((v, i) => v - perto[i])) - Math.hypot(...b.centro.map((v, i) => v - perto[i])));
  return { tipo: "face", ass: fs[0] };
}
function arestasRetas(feats: Feature[], filtro: (a: { a: number[]; b: number[] }) => boolean): Referencia[] {
  const r = regenerar(feats);
  return r.topologia!.arestas.filter((a) => a.geom === "linha" && filtro(a)).map((ass) => ({ tipo: "aresta", ass }));
}

// ---------- extrusão: condições finais ----------
const base = retangulo(40, 20);
const bloco = ext(base, 10);
{
  confere("cego 10", regenerar([base, bloco]).volume, 40 * 20 * 10);
  confere("plano médio 10", regenerar([base, ext(base, 10, { condicao: { tipo: "planoMedio", dist: 0 } })]).volume, 8000);
  const d2 = ext(base, 10, { direcao2: { ativa: true, condicao: { tipo: "cego", dist: 5 } } });
  confere("direção 2 (+5)", regenerar([base, d2]).volume, 40 * 20 * 15);
  const desl = ext(base, 10, { de: { tipo: "deslocamento", dist: 5, inverter: false } });
  const r = regenerar([base, desl]);
  confere("início deslocado: volume", r.volume, 8000);
  confere("início deslocado: z mín", Math.min(...r.topologia!.vertices.map((v) => v[2])), 5);
  // corte passante, até o próximo e até o vértice num bloco 40×20×10
  const furo = circulo(4);
  const passante = ext(furo, 1, { operacao: "cortar", condicao: { tipo: "passanteAmbos", dist: 0 } });
  confere("corte passante (ambos)", regenerar([base, bloco, furo, passante]).volume, 8000 - Math.PI * 16 * 10);
  const furoTopo = { ...circulo(4), suporte: { tipo: "plano" as const, plano: "XY" as const, deslocamento: 10 } };
  const proximo = ext(furoTopo, 1, { operacao: "cortar", inverter: true, condicao: { tipo: "proximo", dist: 0 } });
  confere("corte até o próximo", regenerar([base, bloco, furoTopo, proximo]).volume, 8000 - Math.PI * 16 * 10);
  const vert = ext(base, 1, { condicao: { tipo: "vertice", dist: 0, ref: { tipo: "vertice", p: [0, 0, 7] } } });
  confere("até o vértice z=7", regenerar([base, vert]).volume, 40 * 20 * 7);
  const sup = ext(circulo(3), 1, { condicao: { tipo: "superficie", dist: 0, ref: { tipo: "plano", id: "pl" } } });
  const pl = { ...(novaFeature("planoRef", 1) as any), id: "pl", ref1: { tipo: "plano", id: "XY" }, distancia: 25 };
  const c3 = sup.esboco ? null : null; void c3;
  const ec = circulo(3);
  confere("até a superfície (plano a 25)", regenerar([pl, ec, { ...sup, esboco: ec.id }]).volume, Math.PI * 9 * 25);
  // sentido vem da referência: superfície/vértice abaixo do esboço, sem inverter (mesmo com inverter ligado)
  const plAbaixo = { ...pl, id: "plb", distancia: 15, inverter: true };
  const supAbaixo = { ...sup, esboco: ec.id, inverter: false, condicao: { tipo: "superficie", dist: 0, ref: { tipo: "plano", id: "plb" } } };
  confere("até a superfície abaixo, sem inverter", regenerar([plAbaixo, ec, supAbaixo]).volume, Math.PI * 9 * 15);
  confere("até a superfície acima, com inverter ligado", regenerar([pl, ec, { ...sup, esboco: ec.id, inverter: true }]).volume, Math.PI * 9 * 25);
  const vAbaixo = ext(base, 1, { condicao: { tipo: "vertice", dist: 0, ref: { tipo: "vertice", p: [0, 0, -6] } } });
  confere("até o vértice abaixo (z=−6), sem inverter", regenerar([base, vAbaixo]).volume, 40 * 20 * 6);
  const dsAbaixo = { ...supAbaixo, condicao: { tipo: "deslocSuperficie", dist: 5, inverterDesloc: false, ref: { tipo: "plano", id: "plb" } } };
  confere("deslocamento da superfície abaixo (−15 + 5)", regenerar([plAbaixo, ec, dsAbaixo]).volume, Math.PI * 9 * 10);
  const inc = ext(base, 10, { inclinacao: { ativa: true, angulo: 5, paraFora: false } });
  const vi = regenerar([base, inc]).volume ?? 0;
  if (!(vi < 8000 && vi > 7000)) { falhas++; console.log("FALHA inclinação para dentro", vi); } else console.log("ok   inclinação 5° para dentro:", vi.toFixed(1));
  const fino = ext(base, 10, { fino: { ativo: true, tipo: "uma", t1: 2, t2: 2, inverter: true } });
  confere("recurso fino 2 para dentro", regenerar([base, fino]).volume, (40 * 20 - 36 * 16) * 10);
  const aberta = novoEsboco(3, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.linha(aberta, op.ponto(aberta, { x: 0, y: 0 }), op.ponto(aberta, { x: 30, y: 0 }));
  confere("fino em perfil aberto (plano médio)", regenerar([aberta, ext(aberta, 5, { fino: { ativo: true, tipo: "medio", t1: 2, t2: 2, inverter: false } })]).volume, 30 * 2 * 5);
  // contornos selecionados: retângulo + círculo separado, usa só o círculo
  const dois = retangulo(10, 10);
  op.circulo(dois, op.ponto(dois, { x: 30, y: 0 }), 3);
  confere("contornos selecionados (só o 1)", regenerar([dois, ext(dois, 2, { contornos: ["0"] })]).volume, Math.PI * 9 * 2);
  confere("lado do corte invertido", regenerar([base, bloco, furo, ext(furo, 10, { operacao: "cortar", inverterLadoCorte: true })]).volume, Math.PI * 16 * 10);
}

// ---------- revolução ----------
{
  const e = novoEsboco(4, { tipo: "plano", plano: "XZ", deslocamento: 0 });
  op.retangulo(e, op.ponto(e, { x: 10, y: 0 }), op.ponto(e, { x: 20, y: 10 }));
  const linha = op.linha(e, op.ponto(e, { x: 0, y: 0 }, ORIGEM), op.ponto(e, { x: 0, y: 20 }), true);
  const rev = { ...(novaFeature("revolucao", 1) as any), esboco: e.id, angulo: 90, eixo: { tipo: "linhaEsboco", esboco: e.id, geo: linha.id } };
  const quarto = Math.PI * (400 - 100) * 10 / 4;
  confere("revolução 90°", regenerar([e, rev]).volume, quarto);
  confere("revolução 90° + direção 2 45°", regenerar([e, { ...rev, direcao2: { ativa: true, angulo: 45 } }]).volume, quarto * 1.5);
  confere("revolução plano médio", regenerar([e, { ...rev, planoMedio: true }]).volume, quarto);
}

// ---------- filete, chanfro, casca, inclinação ----------
{
  const feats: Feature[] = [base, bloco];
  const verticais = arestasRetas(feats, (a) => Math.abs(a.a[2] - a.b[2]) > 5); // 4 arestas de 10
  const fil = { ...(novaFeature("filete", 1) as any), raio: 2, itens: verticais };
  confere("filete r2 nas 4 verticais", regenerar([...feats, fil]).volume, 8000 - 4 * (4 - Math.PI) * 10);
  // raio variável 1 → 3 ao longo de cada aresta de 10: área tirada (1 − π/4)·r², média de r² = (1 + 3 + 9)/3
  const filVar = { ...fil, raio: 1, raio2: 3, assimetrico: true };
  confere("filete variável 1→3 nas 4 verticais", regenerar([...feats, filVar]).volume, 8000 - 4 * (1 - Math.PI / 4) * (13 / 3) * 10);
  confere("filete variável invertido (mesmo volume)", regenerar([...feats, { ...filVar, inverterSentido: true }]).volume, 8000 - 4 * (1 - Math.PI / 4) * (13 / 3) * 10);
  const topo = face(feats, [0, 0, 1], [0, 0, 10]);
  const filFace = { ...fil, itens: [topo], raio: 1 };
  const vf = regenerar([...feats, filFace]);
  semErros("filete por face", vf);
  const ch = { ...(novaFeature("chanfro", 1) as any), distancia: 1, itens: verticais };
  confere("chanfro 1 nas verticais", regenerar([...feats, ch]).volume, 8000 - 4 * 0.5 * 10);
  const chA = { ...ch, assimetrico: true, distancia2: 2 };
  confere("chanfro assimétrico 1×2", regenerar([...feats, chA]).volume, 8000 - 4 * 1 * 10);
  // chanfro de vértice: tira o tetraedro D1·D2·D3/6 do canto (arestas a 90°)
  const canto = (verticais[0] as { ass: { a: number[]; b: number[] } }).ass;
  const pCanto = (canto.a[2] > canto.b[2] ? canto.a : canto.b) as [number, number, number]; // canto de cima
  const chV = { ...ch, modo: "vertice", itens: [{ tipo: "vertice", p: pCanto }], distancia: 2, distancia2: 3, distancia3: 4 };
  confere("chanfro de vértice 2×3×4", regenerar([...feats, chV]).volume, 8000 - (2 * 3 * 4) / 6);
  confere("chanfro de vértice distâncias iguais 3", regenerar([...feats, { ...chV, distanciasIguais: true, distancia: 3 }]).volume, 8000 - 27 / 6);
  const chVGrande = regenerar([...feats, { ...chV, distancia: 50 }]);
  verdade("chanfro de vértice maior que a aresta: erro claro", chVGrande.erros.some((e) => /não cabe na aresta/.test(e.mensagem)));
  const casca = { ...(novaFeature("casca", 1) as any), espessura: 1, faces: [topo] };
  confere("casca 1 sem o topo", regenerar([...feats, casca]).volume, 8000 - 38 * 18 * 9);
  const fechada = { ...casca, faces: [] };
  confere("casca fechada 1 (oca, sem faces)", regenerar([...feats, fechada]).volume, 8000 - 38 * 18 * 8);
  confere("casca fechada 1 para fora", regenerar([...feats, { ...fechada, paraFora: true }]).volume,
    // caixa 42×22×12 com arestas e cantos arredondados (r = 1) menos a original
    40 * 20 * 10 + 2 * (40 * 20 + 40 * 10 + 20 * 10) + Math.PI * (40 + 20 + 10) + (4 / 3) * Math.PI - 8000);
  const lados = [face(feats, [1, 0, 0], [20, 0, 5]), face(feats, [-1, 0, 0], [-20, 0, 5])];
  const incl = { ...(novaFeature("inclinacao", 1) as any), angulo: 3, faces: lados, planoNeutro: { tipo: "plano", id: "XY" } };
  const vd = regenerar([...feats, incl]);
  semErros("inclinação de faces", vd);
  console.log("     inclinação 3° nos lados: volume", vd.volume?.toFixed(1));
}

// ---------- nervura ----------
{
  // L (Y para cima): base 40×20×5 no Superior + parede 5×20×30; nervura diagonal no Frontal
  const b1 = retangulo(40, 20, "XZ");
  const e1 = ext(b1, 5);
  const p = retangulo(5, 20, "XZ", -17.5, 0);
  const e2 = ext(p, 30);
  const s = novoEsboco(5, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.linha(s, op.ponto(s, { x: -15, y: 25 }), op.ponto(s, { x: 15, y: 5 }));
  const nerv = { ...(novaFeature("nervura", 1) as any), esboco: s.id, espessura: 4, inverterMaterial: false };
  const v0 = regenerar([b1, e1, p, e2]).volume!;
  const r = regenerar([b1, e1, p, e2, s, nerv]);
  semErros("nervura", r);
  const ganho = (r.volume ?? 0) - v0;
  // triângulo de catetos 30 (x) × 20 (y) × 4 de espessura
  confere("nervura (volume acrescentado)", ganho, 0.5 * 30 * 20 * 4, 0.02);
}

// ---------- furo ISO ----------
{
  const feats: Feature[] = [base, bloco];
  const topo = face(feats, [0, 0, 1], [0, 0, 10]);
  const pos = novoEsboco(6, { tipo: "face", origem: [0, 0, 10], normal: [0, 0, 1], eixoX: [1, 0, 0] });
  op.pontoSolto(pos, op.ponto(pos, { x: -10, y: 0 }));
  op.pontoSolto(pos, op.ponto(pos, { x: 10, y: 0 }));
  void topo;
  const furo = { ...(novaFeature("furo", 1) as any), esboco: pos.id, tamanho: "M6", tipoFuro: "simples", condicao: { tipo: "passante", profundidade: 0, anguloPonta: 118 } };
  const d = medidasFuro(furo).diametro;
  confere("furo M6 normal passante ×2 (Ø6,6)", regenerar([...feats, pos, furo]).volume, 8000 - 2 * Math.PI * (d / 2) ** 2 * 10);
  const reb = { ...furo, tipoFuro: "rebaixado" };
  const m = medidasFuro(reb);
  confere("furo rebaixado M6 ×2", regenerar([...feats, pos, reb]).volume,
    8000 - 2 * (Math.PI * (m.diamRebaixo / 2) ** 2 * m.profRebaixo + Math.PI * (m.diametro / 2) ** 2 * (10 - m.profRebaixo)));
  const ros = { ...furo, tipoFuro: "roscado", condicao: { tipo: "cego", profundidade: 6, anguloPonta: 118 } };
  confere("broca de rosca M6 = 5,0", medidasFuro(ros).diametro, 5);
  semErros("furo roscado cego", regenerar([...feats, pos, ros]));
}

// ---------- padrões, espelho, referências ----------
{
  const pino = circulo(2, -15, 0);
  const corte = ext(pino, 10, { operacao: "cortar", inverter: false });
  const feats: Feature[] = [base, bloco, pino, { ...corte, de: { tipo: "deslocamento", dist: 0, inverter: false } }];
  const v1 = 8000 - Math.PI * 4 * 10;
  confere("semente do padrão", regenerar(feats).volume, v1);
  const arestaX = arestasRetas(feats, (a) => Math.abs(a.a[1] - a.b[1]) < 1e-6 && Math.abs(a.a[2] - a.b[2]) < 1e-6)[0];
  const lin = { ...(novaFeature("padraoLinear", 1) as any), recursos: [corte.id], dir1: { ref: { tipo: "eixo", id: "X" }, inverter: false, espacamento: 10, instancias: 4 } };
  void arestaX;
  confere("padrão linear ×4", regenerar([...feats, lin]).volume, 8000 - 4 * Math.PI * 4 * 10);
  confere("padrão linear pulando 1", regenerar([...feats, { ...lin, pular: ["2,0"] }]).volume, 8000 - 3 * Math.PI * 4 * 10);
  const circ = { ...(novaFeature("padraoCircular", 1) as any), recursos: [corte.id], eixo: { tipo: "eixo", id: "Z" }, instancias: 2, angulo: 360, igual: true };
  confere("padrão circular ×2", regenerar([...feats, circ]).volume, 8000 - 2 * Math.PI * 4 * 10);
  const esp = { ...(novaFeature("espelhar", 1) as any), recursos: [corte.id], plano: { tipo: "plano", id: "YZ" } };
  confere("espelhar no plano lateral", regenerar([...feats, esp]).volume, 8000 - 2 * Math.PI * 4 * 10);
  const espCorpo = { ...(novaFeature("espelhar", 1) as any), corpo: true, plano: face([base, bloco], [1, 0, 0], [20, 0, 5]) };
  confere("espelhar corpo na face lateral", regenerar([base, bloco, espCorpo]).volume, 16000);
  const eixo = { ...(novaFeature("eixoRef", 1) as any), id: "ex", modo: "doisPlanos", ref1: { tipo: "plano", id: "XZ" }, ref2: { tipo: "plano", id: "YZ" } };
  const r = regenerar([eixo]);
  const e = r.referencias.find((x) => x.id === "ex");
  confere("eixo de 2 planos ∥ Z", e && e.tipo === "eixo" ? Math.abs(e.dir[2]) : 0, 1);
  const planoAng = { ...(novaFeature("planoRef", 1) as any), id: "pa", modo: "angulo", ref1: { tipo: "plano", id: "XZ" }, ref2: { tipo: "eixo", id: "Z" }, angulo: 90 };
  const pa = regenerar([planoAng]).referencias.find((x) => x.id === "pa");
  confere("plano a 90° do frontal em Z: |nx|", pa && pa.tipo === "plano" ? Math.abs(pa.ref.normal[0]) : 0, 1);
}

// ---------- referência persistente sobrevive a mudança de cota ----------
{
  const b = retangulo(40, 20);
  const blocoA = ext(b, 10);
  const topo = face([b, blocoA], [0, 0, 1], [0, 0, 10]);
  const casca = { ...(novaFeature("casca", 1) as any), espessura: 1, faces: [topo] };
  const blocoB = { ...blocoA, profundidade: 12 };
  confere("casca segue a face após mudar a altura", regenerar([b, blocoB, casca]).volume, 40 * 20 * 12 - 38 * 18 * 11, 0.01);
  void topologia;
}

// ---------- avaliar ----------
{
  const { massa, medir, verificar, propriedadesSecao } = await import("../src/kernel/avaliar");
  const { pecaAtual } = await import("../src/kernel/regenerar");
  const r = regenerar([base, bloco]);
  const mp = massa(pecaAtual());
  confere("massa: volume", mp.volume, 8000);
  confere("massa: área", mp.area, 2 * (40 * 20 + 40 * 10 + 20 * 10));
  confere("massa: Izz (densidade 1)", mp.inercia[2], (8000 * (40 * 40 + 20 * 20)) / 12);
  confere("massa: produto Ixy ≈ 0", mp.inercia[3], 0, 1e-6);
  confere("massa: principal menor = Ixx", mp.principais[0], (8000 * (20 * 20 + 10 * 10)) / 12);
  const topo = r.topologia!;
  const faces = topo.faces.filter((f) => f.normal && Math.abs(f.normal[2]) > 0.99);
  const m = medir(pecaAtual(), faces.map((ass) => ({ tipo: "face", ass })) as never);
  const dist = m.linhas.find((l) => l.rotulo === "Distância mínima")?.valor ?? "";
  confere("medir: distância entre topo e base", parseFloat(dist.replace(",", ".")), 10);
  // propriedades de seção da face de cima (40 × 20 no plano XY): b·h³/12
  const ps = propriedadesSecao(pecaAtual(), { tipo: "face", ass: faces.find((f) => f.normal![2] > 0)! } as never);
  confere("seção: área", ps.area, 800);
  confere("seção: Ix = 40·20³/12", ps.Iu, (40 * 20 ** 3) / 12);
  confere("seção: Iy = 20·40³/12", ps.Iv, (20 * 40 ** 3) / 12);
  confere("seção: Ixy = 0", ps.Iuv, 0, 1e-6);
  confere("seção: polar J = Ix + Iy", ps.J, (40 * 20 ** 3 + 20 * 40 ** 3) / 12);
  confere("seção: Wx = Ix/10", ps.Wu, (40 * 20 ** 3) / 12 / 10);
  confere("seção: Wy = Iy/20", ps.Wv, (20 * 40 ** 3) / 12 / 20);
  confere("seção: raio de giração kx = 20/√12", ps.ku, 20 / Math.sqrt(12));
  verdade("seção: eixos X e Y", ps.nomeU === "X" && ps.nomeV === "Y");
  const v = verificar(pecaAtual());
  if (!v.valida || v.faces !== 6 || v.arestas !== 12) { falhas++; console.log("FALHA verificar", v); } else console.log("ok   verificar: válida, 6 faces, 12 arestas");
  // eixos de dois cilindros: paralelos (coaxiais = 0), quase paralelos dentro e fora de 0,01°, cruzados e reversos
  const { assinaturaAresta, assinaturaFace } = await import("../src/kernel/topologia");
  const cil = (r: number, h: number, p: [number, number, number], d: [number, number, number]) => makeCylinder(r, h, p, d) as any;
  const ladoDe = (c: any) => c.faces.find((f: any) => f.geomType === "CYLINDRE");
  const eixos = (p: [number, number, number], d: [number, number, number]) => {
    const a = cil(5, 20, [0, 0, 0], [0, 0, 1]), b = cil(4, 20, p, d);
    const junto = a.fuse(b, { optimisation: "none" }), dois = [ladoDe(a), ladoDe(b)].map((f) => assinaturaFace(f));
    const ls = medir(junto, dois.map((ass) => ({ tipo: "face", ass })) as never).linhas;
    return ls.filter((l) => /^Centro a centro|entre eixos$/.test(l.rotulo)).map((l) => `${l.rotulo} ${l.valor}`).join(" | ");
  };
  const g = Math.PI / 180;
  for (const [nome, p, d, certo] of [
    ["paralelos a 30, um 70 acima e em sentido oposto", [30, 0, 70], [0, 0, -1], "Centro a centro 30 mm"],
    ["coaxiais", [0, 0, 50], [0, 0, 1], "Centro a centro 0 mm"],
    ["0,005° entre eixos: paralelos", [30, 0, 0], [0, Math.sin(0.005 * g), Math.cos(0.005 * g)], "Centro a centro 30 mm"],
    ["0,1° entre eixos: não paralelos", [30, 0, 0], [0, Math.sin(0.1 * g), Math.cos(0.1 * g)], "Menor distância entre eixos 30 mm"],
    ["reversos a 30", [30, -50, 7], [0, 1, 0], "Menor distância entre eixos 30 mm"],
    ["eixos que se cruzam", [40, 0, 10], [1, 0, 0], "Menor distância entre eixos 0 mm"],
  ] as const) {
    const lido = eixos([...p], [...d]);
    verdade(`medir: cilindros ${nome} (${lido})`, lido === certo);
  }
  // face × aresta: mesmo ângulo nas duas ordens de toque
  const h60 = 60 * Math.tan(30 * g), cunha = (draw([0, 0]).lineTo([60, 0]).lineTo([60, h60]).close().sketchOnPlane("XZ") as any).extrude(20);
  const base0 = { tipo: "face", ass: cunha.faces.map(assinaturaFace).find((f: any) => f.normal?.[2] < -0.99) };
  const inclinada = { tipo: "aresta", ass: cunha.edges.map(assinaturaAresta).find((a: any) => Math.abs(a.comprimento - 60 / Math.cos(30 * g)) < 1e-6) };
  for (const par of [[base0, inclinada], [inclinada, base0]]) {
    const v30 = medir(cunha, par as never).linhas.find((l) => l.rotulo === "Ângulo")?.valor;
    verdade(`medir: face × aresta a 30° (${par[0].tipo} primeiro): ${v30}`, v30 === "30°");
  }
  // fibra mais afastada (I ÷ W) num segmento de círculo R20: extremo dentro do arco, e fora dele (vale a ponta)
  for (const [de, ate] of [[37, 151], [100, 170], [200, 391]]) {
    const pt = (t: number): [number, number] => [20 * Math.cos(t * g), 20 * Math.sin(t * g)];
    const seg = (draw(pt(de)).threePointsArcTo(pt(ate), pt((de + ate) / 2)).close().sketchOnPlane("XY") as any).extrude(5);
    const p2 = propriedadesSecao(seg, { tipo: "face", ass: seg.faces.map(assinaturaFace).find((f: any) => f.normal?.[2] > 0.99) } as never);
    let lu = 0, lv = 0;
    for (let i = 0; i <= 100000; i++) {
      const [x, y] = pt(de + ((ate - de) * i) / 100000);
      lu = Math.max(lu, Math.abs(x - p2.centroide[0]));
      lv = Math.max(lv, Math.abs(y - p2.centroide[1]));
    }
    confere(`seção: fibra em Y, arco de ${de}° a ${ate}°`, p2.Iu / p2.Wu, lv);
    confere(`seção: fibra em X, arco de ${de}° a ${ate}°`, p2.Iv / p2.Wv, lu);
  }
}

// ---------- excluir pai leva os filhos ----------
{
  const e1 = retangulo(40, 20);
  const x1 = ext(e1, 10);
  const pl = { ...(novaFeature("planoRef", 1) as any), id: "plx", ref1: { tipo: "plano", id: "XY" }, distancia: 10 };
  const e2 = { ...circulo(3), id: "e2x", suporte: { tipo: "planoRef" as const, id: "plx" } };
  const x2 = ext(e2, 5);
  const pad = { ...(novaFeature("padraoLinear", 1) as any), recursos: [x2.id] };
  const feats: Feature[] = [e1, x1, pl, e2, x2, pad];
  const f1 = filhosDe(feats, pl.id).map((f) => f.id);
  const ok1 = f1.length === 3 && [e2.id, x2.id, pad.id].every((i) => f1.includes(i));
  if (!ok1) falhas++;
  console.log(`${ok1 ? "ok  " : "FALHA"} filhos do plano: esboço, extrusão e padrão (${f1.length})`);
  const f2 = filhosDe(feats, e1.id).map((f) => f.id);
  const ok2 = f2.length === 1 && f2[0] === x1.id;
  if (!ok2) falhas++;
  console.log(`${ok2 ? "ok  " : "FALHA"} filho do esboço: a extrusão`);
  const abs = absorvidosDe(feats, new Set([x1.id]));
  const ok3 = abs.length === 1 && abs[0].id === e1.id;
  if (!ok3) falhas++;
  console.log(`${ok3 ? "ok  " : "FALHA"} esboço absorvido pela extrusão`);
  const doc = { formato: "jlscad", versao: 2, nome: "t", features: [...feats], retrocesso: 5, equacoes: { [`${x2.id}.profundidade`]: "=2" } } as any;
  excluirRecursos(doc, new Set([pl.id, ...f1]));
  const ok4 = doc.features.length === 2 && doc.retrocesso === undefined && !Object.keys(doc.equacoes).length;
  if (!ok4) falhas++;
  console.log(`${ok4 ? "ok  " : "FALHA"} excluir: sobra base, retrocesso e equações ajustados`);
}

// ---------- faces de cada recurso (destaque na árvore) ----------
{
  const d = documentoExemplo();
  const r = regenerar(d.features);
  const n = d.features.map((f) => r.facesPorRecurso[f.id]?.length ?? 0);
  const ok = n[0] === 6 && n[1] === 2 && n[2] === 1;
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} faces por recurso (base 6, ressalto 2, furo 1): ${n.join(", ")}`);
}

// ---------- arquivo antigo (Z para cima) aberto com Y para cima ----------
{
  const e = retangulo(40, 20, "XY");
  const x = ext(e, 10);
  const antes = regenerar([e, x]);
  const d = validarDocumento(JSON.parse(JSON.stringify({ formato: "cad-tablet", versao: 2, nome: "antigo", features: [e, x] })));
  const sup = (d.features[0] as FeatureEsboco).suporte;
  const depois = regenerar(d.features);
  const ys = depois.topologia!.vertices.map((v) => v[1]);
  const ok = sup.tipo === "plano" && sup.plano === "XZ" && Math.abs((depois.volume ?? 0) - (antes.volume ?? 0)) < 1e-6
    && Math.abs(Math.max(...ys) - Math.min(...ys) - 10) < 1e-6 && d.versao === 3;
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} migração: esboço vai para o Superior e a altura fica em Y`);
}

// ---------- varredura ----------
{
  const circ = (r: number, plano: "XY" | "XZ" | "YZ" = "XZ", cx = 0, cy = 0, desl = 0) => {
    const e = novoEsboco(1, { tipo: "plano", plano, deslocamento: desl });
    op.circulo(e, op.ponto(e, { x: cx, y: cy }), r);
    return e;
  };
  const linhas = (pts: [number, number][], plano: "XY" | "XZ" | "YZ" = "XY") => {
    const e = novoEsboco(2, { tipo: "plano", plano, deslocamento: 0 });
    const ids = pts.map((p) => op.ponto(e, { x: p[0], y: p[1] }));
    for (let i = 0; i + 1 < ids.length; i++) op.linha(e, ids[i], ids[i + 1]);
    return e;
  };
  const sw = (o: object) => ({ ...(novaFeature("varredura", 1) as any), ...o });
  const esb = (e: FeatureEsboco) => ({ tipo: "esboco", id: e.id });
  const A = Math.PI * 25;
  const p = circ(5), L = linhas([[0, 0], [0, 50], [40, 50]]);
  confere("varredura: perfil de esboço em L (canto vivo)", regenerar([p, L, sw({ perfil: esb(p), trajetoria: [esb(L)] })]).volume, A * 90);
  confere("varredura: perfil circular Ø10 em L", regenerar([L, sw({ tipoPerfil: "circular", diametro: 10, trajetoria: [esb(L)] })]).volume, A * 90);
  const arco = novoEsboco(3, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.arco(arco, op.ponto(arco, { x: 30, y: 0 }), op.ponto(arco, { x: 30, y: 30 }), op.ponto(arco, { x: 0, y: 0 }));
  confere("varredura: arco R30 (Pappus)", regenerar([p, arco, sw({ perfil: esb(p), trajetoria: [esb(arco)] })]).volume, A * (Math.PI / 2) * 30);
  const reta = linhas([[0, 0], [0, 50]]);
  confere("varredura: recurso fino 1 para dentro (tubo)", regenerar([p, reta, sw({ perfil: esb(p), trajetoria: [esb(reta)], fino: { ativo: true, tipo: "uma", t1: 1, t2: 1, inverter: true } })]).volume, Math.PI * (25 - 16) * 50);
  confere("varredura: circular fino plano médio 2 (tubo)", regenerar([reta, sw({ tipoPerfil: "circular", diametro: 10, trajetoria: [esb(reta)], fino: { ativo: true, tipo: "medio", t1: 2, t2: 2, inverter: false } })]).volume, Math.PI * (36 - 16) * 50);
  const guia = linhas([[5, 0], [10, 50]]);
  confere("varredura: curva-guia (tronco de cone)", regenerar([p, reta, guia, sw({ perfil: esb(p), trajetoria: [esb(reta)], guias: [esb(guia)] })]).volume, (Math.PI / 3) * 50 * (25 + 50 + 100));
  const tang = regenerar([p, reta, guia, sw({ perfil: esb(p), trajetoria: [esb(reta)], guias: [esb(guia)], tangenciaInicio: "trajetoria", tangenciaFim: "trajetoria" })]);
  semErros("varredura: tangência início/fim", tang);
  const guiaL = linhas([[5, 0], [5, 45], [40, 45]]);
  const separadas = regenerar([p, L, guiaL, sw({ perfil: esb(p), trajetoria: [esb(L)], guias: [esb(guiaL)], mesclarFacesSuaves: false })]);
  semErros("varredura: guia em L com faces separadas", separadas);
  // corte: canal semicircular R2 no topo de um bloco 40×10×20 (Y para cima)
  const b = retangulo(40, 20, "XZ");
  const blocoY = ext(b, 10);
  const canal = linhas([[-20, 10], [20, 10]]);
  const pc = circ(2, "YZ", 0, 10, -20);
  const corte = sw({ operacao: "cortar", perfil: esb(pc), trajetoria: [esb(canal)] });
  confere("corte por varredura: canal R2", regenerar([b, blocoY, canal, pc, corte]).volume, 8000 - (Math.PI * 4 / 2) * 40);
  // trajetória por aresta do modelo: quarto de cilindro R2 tirado da aresta superior frontal (z = 10)
  const aresta = arestasRetas([b, blocoY], (a) => Math.abs(a.a[1] - 10) < 1e-6 && Math.abs(a.b[1] - 10) < 1e-6 && Math.abs(a.a[2] - 10) < 1e-6 && Math.abs(a.b[2] - 10) < 1e-6);
  const pa = circ(2, "YZ", -10, 10, -20);
  confere("corte por varredura: trajetória = aresta do modelo", regenerar([b, blocoY, pa, sw({ operacao: "cortar", perfil: esb(pa), trajetoria: aresta })]).volume, 8000 - (Math.PI * 4 / 4) * 40);
}

// ---------- loft ----------
{
  const quad = (l: number, y: number) => {
    const e = novoEsboco(1, { tipo: "plano", plano: "XZ", deslocamento: y });
    op.retangulo(e, op.ponto(e, { x: -l / 2, y: -l / 2 }), op.ponto(e, { x: l / 2, y: l / 2 }));
    return e;
  };
  const circ = (r: number, y: number) => {
    const e = novoEsboco(2, { tipo: "plano", plano: "XZ", deslocamento: y });
    op.circulo(e, op.ponto(e, { x: 0, y: 0 }), r);
    return e;
  };
  const lf = (o: object) => ({ ...(novaFeature("loft", 1) as any), ...o });
  const E = (e: FeatureEsboco) => ({ tipo: "esboco", id: e.id });
  const qa = quad(20, 0), qb = quad(10, 30);
  confere("loft: tronco de pirâmide 20→10, h30", regenerar([qa, qb, lf({ perfis: [E(qa), E(qb)] })]).volume, (30 / 3) * (400 + 100 + 200));
  const ca = circ(10, 0), cb = circ(5, 30);
  confere("loft: tronco de cone", regenerar([ca, cb, lf({ perfis: [E(ca), E(cb)] })]).volume, (Math.PI / 3) * 30 * (100 + 50 + 25));
  const cc = circ(8, 30);
  semErros("loft: quadrado → círculo", regenerar([qa, cc, lf({ perfis: [E(qa), E(cc)] })]));
  const norm = regenerar([qa, cc, lf({ perfis: [E(qa), E(cc)], restricaoInicio: { tipo: "normal", comprimento: 1, inverter: false }, restricaoFim: { tipo: "normal", comprimento: 1, inverter: false } })]);
  semErros("loft: restrição normal ao perfil", norm);
  semErros("loft: restrição vetor de direção", regenerar([qa, cc, lf({ perfis: [E(qa), E(cc)], restricaoInicio: { tipo: "vetor", ref: { tipo: "eixo", id: "Y" }, comprimento: 1, inverter: false } })]));
  semErros("loft: recurso fino", regenerar([qa, cc, lf({ perfis: [E(qa), E(cc)], fino: { ativo: true, tipo: "uma", t1: 1, t2: 1, inverter: true } })]));
  // cilindro R10 com guia que estufa até R18 no meio: volume maior que o cilindro
  const c1 = circ(10, 0), c2 = circ(10, 30);
  const g = novoEsboco(3, { tipo: "plano", plano: "XY", deslocamento: 0 });
  const g0 = op.ponto(g, { x: 10, y: 0 }), g1 = op.ponto(g, { x: 18, y: 15 }), g2 = op.ponto(g, { x: 10, y: 30 });
  op.linha(g, g0, g1);
  op.linha(g, g1, g2);
  const vg = regenerar([c1, c2, g, lf({ perfis: [E(c1), E(c2)], guias: [E(g)], influenciaGuias: "proximaGuia" })]);
  const okG = !vg.erros.length && (vg.volume ?? 0) > Math.PI * 100 * 30 * 1.05;
  if (!okG) falhas++;
  console.log(`${okG ? "ok  " : "FALHA"} loft: curva-guia estufa o perfil (${vg.volume?.toFixed(0)} > cilindro ${(Math.PI * 100 * 30).toFixed(0)})`);
  const lc = novoEsboco(4, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.linha(lc, op.ponto(lc, { x: 0, y: 0 }), op.ponto(lc, { x: 0, y: 30 }));
  confere("loft: linha de centro reta (cilindro)", regenerar([c1, c2, lc, lf({ perfis: [E(c1), E(c2)], linhaCentro: [E(lc)], secoesLinhaCentro: 10 })]).volume, Math.PI * 100 * 30);
  const q3 = quad(14, 20), q4 = quad(20, 40);
  semErros("loft: 3 perfis", regenerar([qa, q3, q4, lf({ perfis: [E(qa), E(q3), E(q4)] })]));
  semErros("loft: fechar loft (anel)", regenerar([qa, q3, q4, lf({ perfis: [E(qa), E(q3), E(q4)], fecharLoft: false })]));
  const corteL = lf({ operacao: "cortar", perfis: [E(circ(5, 0)), E(circ(5, 10))] });
  void corteL;
}

// ---------- curvas 3D (hélice, pontos XYZ, pontos de referência, composta, projetada) ----------
{
  const curva = (o: object) => ({ ...(novaFeature("curva", 1) as any), ...o });
  const sw = (o: object) => ({ ...(novaFeature("varredura", 1) as any), ...o });
  const esb = (e: FeatureEsboco) => ({ tipo: "esboco", id: e.id }) as Referencia;
  const comp = (pl: number[][]) => pl.reduce((t, p, k) => (k ? t + Math.hypot(p[0] - pl[k - 1][0], p[1] - pl[k - 1][1], p[2] - pl[k - 1][2]) : 0), 0);
  const linhasDe = (r: ReturnType<typeof regenerar>, id: string) => (r.referencias.find((x) => x.id === id) as { linhas: number[][][] } | undefined)?.linhas ?? [];

  // hélice: círculo R10 no plano Superior (normal +Y), passo 5, 4 voltas → sobe 20 em Y
  const base = circulo(10, 0, 0, "XZ");
  const h = curva({ modo: "helice", base: esb(base), definicao: "passoRevolucao", passo: 5, revolucoes: 4 });
  const rh = regenerar([base, h]);
  semErros("hélice", rh);
  const lh = linhasDe(rh, h.id).flat();
  confere("hélice: comprimento 4·√((2π·10)² + 5²)", comp(lh), 4 * Math.hypot(2 * Math.PI * 10, 5), 5e-3);
  confere("hélice: altura final", lh[lh.length - 1][1], 20);
  confere("hélice: raio constante", Math.hypot(lh[37][0], lh[37][2]), 10);
  // mola: perfil circular Ø2 varrido ao longo da hélice ≈ π·1²·comprimento
  const mola = regenerar([base, h, sw({ tipoPerfil: "circular", diametro: 2, trajetoria: [{ tipo: "curva", id: h.id }] })]);
  semErros("mola (varredura na hélice)", mola);
  confere("mola: volume ≈ π·1²·comprimento da hélice", mola.volume, Math.PI * 4 * Math.hypot(2 * Math.PI * 10, 5), 1e-2);
  const hc = curva({ modo: "helice", base: esb(base), definicao: "alturaRevolucao", altura: 20, revolucoes: 2, conica: { ativa: true, angulo: 10, paraFora: true } });
  const lc = linhasDe(regenerar([base, hc]), hc.id).flat();
  confere("hélice cônica: raio no topo = 10 + 20·tan 10°", Math.hypot(lc[lc.length - 1][0], lc[lc.length - 1][2]), 10 + 20 * Math.tan(Math.PI / 18));
  const esp = curva({ modo: "helice", base: esb(base), definicao: "espiral", passo: 3, revolucoes: 2 });
  const le = linhasDe(regenerar([base, esp]), esp.id).flat();
  confere("espiral: raio final 10 + 2·3", Math.hypot(le[le.length - 1][0], le[le.length - 1][2]), 16);
  confere("espiral: plana", Math.max(...le.map((p) => Math.abs(p[1]))), 0);

  // curva por pontos XYZ como trajetória: reta (0,0,0)→(0,30,0), perfil Ø4 no plano Superior
  const xyz = curva({ modo: "xyz", pontosTexto: "0; 0; 0\n0; 30; 0" });
  confere("curva XYZ como trajetória da varredura", regenerar([xyz, sw({ tipoPerfil: "circular", diametro: 4, trajetoria: [{ tipo: "curva", id: xyz.id }] })]).volume, Math.PI * 4 * 30);
  const xyz3 = curva({ modo: "xyz", pontosTexto: "0;0;0\n10;20;5\n30,5\t25\t-5\n40; 40; 0" });
  const l3 = linhasDe(regenerar([xyz3]), xyz3.id);
  const fimDe = (pl: number[][]) => pl[pl.length - 1];
  confere("curva XYZ passa pelo 3º ponto (x)", fimDe(l3[1])[0], 30.5);
  confere("curva XYZ passa pelo 3º ponto (z)", fimDe(l3[1])[2], -5);
  verdade("curva XYZ: tabela inválida vira erro", regenerar([curva({ modo: "xyz", pontosTexto: "1; 2" })]).erros.length === 1);

  // curva composta de dois esboços que se tocam (L) = mesma varredura que o esboço em L único
  const e1 = novoEsboco(3, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.linha(e1, op.ponto(e1, { x: 0, y: 0 }), op.ponto(e1, { x: 0, y: 50 }));
  const e2 = novoEsboco(4, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.linha(e2, op.ponto(e2, { x: 0, y: 50 }), op.ponto(e2, { x: 40, y: 50 }));
  const cmp = curva({ modo: "composta", itens: [esb(e2), esb(e1)] });
  confere("curva composta como trajetória (L 50 + 40)", regenerar([e1, e2, cmp, sw({ tipoPerfil: "circular", diametro: 10, trajetoria: [{ tipo: "curva", id: cmp.id }] })]).volume, Math.PI * 25 * 90);
  const e3 = novoEsboco(5, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.linha(e3, op.ponto(e3, { x: 100, y: 0 }), op.ponto(e3, { x: 120, y: 0 }));
  verdade("curva composta com vão vira erro", regenerar([e1, e3, curva({ modo: "composta", itens: [esb(e1), esb(e3)] })]).erros.length === 1);

  // pontos de referência: cantos de um bloco
  const blocoE = retangulo(40, 40, "XZ");
  const bloco = ext(blocoE, 20);
  const pr = curva({ modo: "pontosRef", pontos: [[-20, 20, -20], [20, 20, -20], [20, 20, 20]].map((p) => ({ tipo: "vertice", p })) });
  const lpr = linhasDe(regenerar([blocoE, bloco, pr]), pr.id);
  confere("curva por pontos de referência: termina no último vértice", fimDe(lpr[lpr.length - 1])[2], 20);

  // projetada: círculo R10 no plano Superior (y = 0) projetado na face de cima do bloco (y = 20)
  const cp = circulo(10, 0, 0, "XZ");
  const topo = face([blocoE, bloco], [0, 1, 0], [0, 20, 0]);
  const proj = curva({ modo: "projetada", projecao: "esbocoEmFaces", esboco: esb(cp), faces: [topo] });
  const rp = regenerar([blocoE, bloco, cp, proj]);
  semErros("curva projetada em face", rp);
  const lp = linhasDe(rp, proj.id).flat();
  confere("curva projetada: na face de cima (y = 20)", Math.min(...lp.map((p) => p[1])), 20);
  confere("curva projetada: raio 10", Math.hypot(lp[5][0], lp[5][2]), 10);

  // esboço em esboço: cilindro R10 (círculo no Frontal) × plano y = 5 (linha no Lateral)
  const s1 = circulo(10, 0, 0, "XY");
  const s2 = novoEsboco(6, { tipo: "plano", plano: "YZ", deslocamento: 0 });
  op.linha(s2, op.ponto(s2, { x: -30, y: 5 }), op.ponto(s2, { x: 30, y: 5 }));
  const cx = curva({ modo: "projetada", projecao: "esbocoEmEsboco", esboco: esb(s1), esboco2: esb(s2) });
  const rx = regenerar([s1, s2, cx]);
  semErros("esboço em esboço", rx);
  const lx = linhasDe(rx, cx.id).flat();
  confere("esboço em esboço: y = 5", Math.max(...lx.map((p) => Math.abs(p[1] - 5))) + 5, 5);
  confere("esboço em esboço: |x| = √(100 − 25)", Math.abs(lx[0][0]), Math.sqrt(75));
}

// ---------- configurações da peça ----------
{
  const doc = documentoExemplo();
  const vol = () => regenerar(doc.features.filter((f) => !f.suprimida)).volume ?? 0;
  const base = doc.features.find((f) => f.nome === "Base") as FeatureExtrusao;
  const furo = doc.features.find((f) => f.nome === "Furo central")!;
  const v0 = vol();
  const padrao = prepararConfiguracoes(doc);
  verdade("configuração Padrão criada e ativa", doc.configAtiva === padrao.id && padrao.nome === "Padrão");
  configurarParametro(doc, `${base.id}.profundidade`);
  const longa = novaConfiguracao(doc, "Longa");
  definirValorNaConfiguracao(doc, longa, `${base.id}.profundidade`, base.profundidade * 2);
  definirSupressao(doc, longa, furo.id, true);
  verdade("editar a configuração inativa não mexe na peça", vol() === v0);
  ativarConfiguracao(doc, longa.id);
  confere("ativar Longa: profundidade dobra", base.profundidade, (padrao.valores[`${base.id}.profundidade`] ?? 0) * 2);
  verdade("ativar Longa: furo suprimido", !!furo.suprimida);
  verdade("Longa tem mais volume", vol() > v0);
  // mudar ao vivo na ativa e voltar: o valor fica guardado na Longa
  base.profundidade = 33;
  ativarConfiguracao(doc, padrao.id);
  verdade("voltar à Padrão: valores e supressão originais", vol() === v0 && !furo.suprimida);
  confere("valor ao vivo da Longa foi guardado", longa.valores[`${base.id}.profundidade`], 33);
  // cota de esboço configurada (chave esboço#cota) e lista de parâmetros
  const ps = listarParametros(doc);
  verdade("lista de parâmetros inclui valores de recursos", ps.some((p) => p.chave === `${base.id}.profundidade` && p.rotulo === "D1@Base"));
  const e = novoEsboco(9, { tipo: "plano", plano: "XY", deslocamento: 0 });
  const l = op.linha(e, op.ponto(e, { x: 0, y: 0 }), op.ponto(e, { x: 10, y: 0 }));
  const cota = op.restringir(e, { tipo: "distancia", a: l.id, valor: 10 });
  doc.features.push(e);
  configurarParametro(doc, `${e.id}#${cota}`);
  definirValorNaConfiguracao(doc, longa, `${e.id}#${cota}`, 25);
  const alterados = ativarConfiguracao(doc, longa.id);
  verdade("cota configurada: esboço marcado para resolver", alterados.includes(e.id));
  confere("cota configurada: valor da Longa", (e.restricoes.find((r) => r.id === cota) as { valor: number }).valor, 25);
  // excluir a ativa volta para a primeira
  excluirConfiguracao(doc, longa.id);
  verdade("excluir a ativa: volta para a Padrão", doc.configAtiva === padrao.id && doc.configuracoes!.length === 1 && !furo.suprimida);
}

// ---------- chapa metálica (Fase 4) ----------
{
  const fb = (o: object) => ({ ...(novaFeature("flangeBase", 1) as any), ...o });
  const fa = (o: object) => ({ ...(novaFeature("flangeAresta", 1) as any), ...o });
  const placaE = retangulo(100, 50, "XY", 50, 25); // 0..100 × 0..50 no plano Frontal
  const base = fb({ esboco: placaE.id, espessura: 2, raio: 2, fatorK: 0.44 });
  const r0 = regenerar([placaE, base]);
  semErros("flange base (placa)", r0);
  confere("flange base: placa 100 × 50 × 2", r0.volume, 10000);
  const d0 = exportarDxf("teste").resumo;
  confere("planificado da placa: largura", d0.largura, 100);
  confere("planificado da placa: comprimento de corte", d0.comprimentoCorte, 300);

  // flange de aresta 90° na aresta de cima (y = 50, z = 2): material interno, 20 externo virtual
  const aresta = r0.topologia!.arestas.find((a) => a.geom === "linha" && Math.abs(a.a[1] - 50) < 1e-6 && Math.abs(a.b[1] - 50) < 1e-6 && Math.abs(a.a[2] - 2) < 1e-6)!;
  const flange = fa({ arestas: [{ tipo: "aresta", ass: aresta }], angulo: 90, comprimento: 20, medicao: "externoVirtual", posicao: "materialInterno" });
  const r1 = regenerar([placaE, base, flange]);
  semErros("flange de aresta", r1);
  // placa encolhe r + t = 4; dobra = 1/4 de coroa (R4 − R2) × 100; reto = 20 − 4
  confere("flange de aresta: volume", r1.volume, 100 * 46 * 2 + (Math.PI / 4) * (16 - 4) * 100 + 100 * 16 * 2);
  const ba = (Math.PI / 2) * (2 + 0.44 * 2);
  const d1 = exportarDxf("teste");
  confere("planificado com 1 dobra: 46 + BA + 16", d1.resumo.altura, 46 + ba + 16);
  verdade("DXF: linha de dobra para cima", d1.dxf.includes("DOBRA_CIMA") && d1.resumo.dobras === 1);
  const rp = regenerar([placaE, base, flange], 0.05, { planificar: true });
  confere("vista planificada: volume = área × t", rp.volume, 100 * (46 + ba + 16) * 2);
  verdade("vista planificada: linhas de dobra", rp.referencias.some((x) => x.id === "__dobras"));

  // perfil aberto em U (cantos para fora do material): paredes 29 + 38 + 29, duas dobras R1
  const u = novoEsboco(7, { tipo: "plano", plano: "XY", deslocamento: 0 });
  const pu = [[0, 0], [0, 30], [40, 30], [40, 0]].map(([x, y]) => op.ponto(u, { x, y }));
  for (let k = 0; k < 3; k++) op.linha(u, pu[k], pu[k + 1]);
  const ub = fb({ esboco: u.id, espessura: 1, raio: 1, fatorK: 0.44, profundidade: 50 });
  const ru = regenerar([u, ub]);
  semErros("flange base de perfil aberto", ru);
  confere("perfil em U: volume", ru.volume, 50 * 1 * (29 + 38 + 29) + 2 * (Math.PI / 4) * (4 - 1) * 50);
  confere("perfil em U: planificado", exportarDxf("u").resumo.largura + exportarDxf("u").resumo.altura - 50, 96 + 2 * (Math.PI / 2) * (1 + 0.44));

  // bainha enrolada (270°, R3) na aresta de baixo (y = 0, face de referência) — só dobra
  const a0 = r0.topologia!.arestas.find((a) => a.geom === "linha" && Math.abs(a.a[1]) < 1e-6 && Math.abs(a.b[1]) < 1e-6 && Math.abs(a.a[2]) < 1e-6 && Math.abs(a.b[2]) < 1e-6)!;
  const hem = { ...(novaFeature("bainha", 1) as any), arestas: [{ tipo: "aresta", ass: a0 }], estilo: "enrolada", angulo: 270, raio: 3, posicao: "materialExterno" };
  const rh = regenerar([placaE, base, hem]);
  semErros("bainha enrolada", rh);
  confere("bainha enrolada: volume", rh.volume, 10000 + 0.75 * Math.PI * (25 - 9) * 100);
  const hf = { ...(novaFeature("bainha", 1) as any), arestas: [{ tipo: "aresta", ass: a0 }], estilo: "fechada", comprimento: 10, posicao: "materialExterno" };
  semErros("bainha fechada", regenerar([placaE, base, hf]));

  // canto automático: caixa aberta com flanges de 90° nas 4 arestas de cima (folga 0,25)
  {
    const cima = r0.topologia!.arestas.filter((a) => a.geom === "linha" && Math.abs(a.a[2] - 2) < 1e-6 && Math.abs(a.b[2] - 2) < 1e-6);
    const cx = fa({ arestas: cima.map((ass) => ({ tipo: "aresta", ass })), angulo: 90, comprimento: 20, medicao: "externoVirtual", posicao: "materialInterno", folga: 0.25 });
    const rcx = regenerar([placaE, base, cx]);
    semErros("canto automático", rcx);
    // conta à mão (t 2, R 2, recuo 4): placa 92 × 42; dobras = ¼ coroa R2–R4 (3π mm²) com
    // comprimento L − 2δ − 2c (δ: recuo do centroide da coroa até a borda, c = folga/√2);
    // paredes 16 × 2 com comprimento L − 2·1 − 2c (meia-esquadria pela linha média)
    const c = 0.25 / Math.SQRT2;
    const yc = (4 * (64 - 8)) / (3 * Math.PI * (16 - 4)); // centroide da ¼ coroa a partir do eixo
    const delta = 4 - yc;
    const esperado = 92 * 42 * 2 + 3 * Math.PI * (2 * (100 - 2 * delta - 2 * c) + 2 * (50 - 2 * delta - 2 * c))
      + 32 * (2 * (98 - 2 * c) + 2 * (48 - 2 * c));
    confere("canto automático: volume (meia-esquadria com folga)", rcx.volume, esperado);
    // planificado: corte perpendicular pela face de dentro (sem colisão ao dobrar)
    const pc = exportarDxf("caixa").resumo;
    const ba = (Math.PI / 2) * (2 + 0.44 * 2);
    const dobraPlana = (L: number) => ba / (Math.PI / 2) * ((L - 8 - 2 * c) * (Math.PI / 2) + 4); // ∫ (L − 2(4 − 2 sen ψ) − 2c)
    const areaEsp = 92 * 42 + 2 * (dobraPlana(100) + dobraPlana(50)) + 16 * (2 * (96 - 2 * c) + 2 * (46 - 2 * c));
    confere("canto automático: área do planificado", pc.area, areaEsp);
    verdade("canto automático: 4 dobras no planificado", pc.dobras === 4);
    // folga 0: as abas encostam na meia-esquadria (volume = conta com c = 0, sem sobrepor)
    const sem = regenerar([placaE, base, { ...cx, folga: 0 }]);
    semErros("canto automático sem folga", sem);
    confere("canto automático: folga 0", sem.volume, 92 * 42 * 2 + 3 * Math.PI * (300 - 8 * delta) + 32 * 292);
    // bainhas em arestas vizinhas (paredes paralelas): canto pela bissetriz, sem sobrepor
    const baixo = r0.topologia!.arestas.filter((a) => a.geom === "linha" && Math.abs(a.a[2]) < 1e-6 && Math.abs(a.b[2]) < 1e-6
      && (Math.abs(a.a[1]) < 1e-6 && Math.abs(a.b[1]) < 1e-6 || Math.abs(a.a[0] - 100) < 1e-6 && Math.abs(a.b[0] - 100) < 1e-6));
    const hb = { ...(novaFeature("bainha", 1) as any), arestas: baixo.map((ass) => ({ tipo: "aresta", ass })), estilo: "aberta", comprimento: 8, folga: 1, posicao: "materialExterno" };
    const rh2 = regenerar([placaE, base, hb]);
    semErros("bainhas vizinhas", rh2);
    // cada bainha: dobra 180° R0,5 (½ coroa R0,5–R2,5) + parede 8 × 2, aparadas a 45° no canto
    const ch = 0.25 / Math.SQRT2;
    const semCanto = 10000 + (Math.PI / 2) * (6.25 - 0.25) * 150 + 8 * 2 * 150;
    verdade("bainhas vizinhas: canto aparado", (rh2.volume ?? 0) < semCanto - 1 && (rh2.volume ?? 0) > semCanto - 2 * (8 + 3) * (8 + 3) * 2 - 1);
    verdade("bainhas vizinhas: planificado", exportarDxf("h").resumo.dobras === 2 && ch > 0);
  }

  // dobra esboçada: linha em x = 60 na face de cima da placa, 90°, R2, K 0,44
  {
    const de = novoEsboco(10, { tipo: "face", origem: [0, 0, 2], normal: [0, 0, 1], eixoX: [1, 0, 0] } as any);
    op.linha(de, op.ponto(de, { x: 60, y: -10 }), op.ponto(de, { x: 60, y: 60 }));
    const dob = (o: object) => ({ ...(novaFeature("dobraEsboco", 1) as any), esboco: de.id, ...o });
    const ba = (Math.PI / 2) * (2 + 0.44 * 2);
    const maxX = (r: ReturnType<typeof regenerar>) => Math.max(...r.topologia!.arestas.flatMap((x) => [x.a[0], x.b[0]]));
    const maxZ = (r: ReturnType<typeof regenerar>) => Math.max(...r.topologia!.arestas.flatMap((x) => [x.a[2], x.b[2]]));
    const rd = regenerar([placaE, base, de, dob({ posicao: "centro" })]);
    semErros("dobra esboçada", rd);
    // retas: 100 − BA de chapa plana; dobra: ¼ coroa R2–R4 × 50
    confere("dobra esboçada: volume", rd.volume, 2 * 50 * (100 - ba) + 3 * Math.PI * 50);
    const pd = exportarDxf("dob").resumo;
    confere("dobra esboçada: planificado igual à placa (100)", pd.largura, 100);
    verdade("dobra esboçada: 1 dobra no DXF", pd.dobras === 1);
    // centrada: lado fixo (esquerdo, maior) vai até 60 − BA/2; face de fora da aba em +R+t
    confere("dobra esboçada (centro): face de fora", maxX(rd), 60 - ba / 2 + 4);
    confere("dobra esboçada (centro): altura da aba", maxZ(rd), 4 + (100 - 60 - ba / 2));
    // material interno: a face de fora da aba fica na linha
    confere("dobra esboçada (material interno): face de fora na linha", maxX(regenerar([placaE, base, de, dob({ posicao: "materialInterno" })])), 60);
    // dobra externa: a dobra começa na linha
    confere("dobra esboçada (dobra externa)", maxX(regenerar([placaE, base, de, dob({ posicao: "dobraExterna" })])), 64);
    // inverter lado fixo: o lado direito fica e o esquerdo sobe
    const ri = regenerar([placaE, base, de, dob({ posicao: "centro", inverterFixo: true })]);
    semErros("dobra esboçada (lado fixo invertido)", ri);
    confere("dobra esboçada (lado fixo invertido): altura", maxZ(ri), 4 + (60 - ba / 2));
  }

  // cantos (§9): fechar canto, alívio de canto e quebrar canto
  {
    const linhaEm = (fn: (p: number[]) => boolean) => r0.topologia!.arestas.find((x) => x.geom === "linha" && fn(x.a) && fn(x.b))!;
    const cY50 = linhaEm((p) => Math.abs(p[1] - 50) < 1e-6 && Math.abs(p[2] - 2) < 1e-6);
    const cX100 = linhaEm((p) => Math.abs(p[0] - 100) < 1e-6 && Math.abs(p[2] - 2) < 1e-6);
    const fl = (arestas: object[], o: object = {}) => fa({ arestas: arestas.map((ass) => ({ tipo: "aresta", ass })), angulo: 90, comprimento: 20, medicao: "externoVirtual", posicao: "materialInterno", ...o });
    const fc = (o: object) => ({ ...(novaFeature("fecharCanto", 1) as any), ...o });
    const al = (o: object) => ({ ...(novaFeature("alivioCanto", 1) as any), ...o });
    // referência: as duas abas no mesmo recurso (canto automático, folga 0,25)
    const junto = regenerar([placaE, base, fl([cY50, cX100])]);
    semErros("cantos: abas no mesmo recurso", junto);
    const areaJunto = exportarDxf("j").resumo.area;
    // fechar canto (meia-esquadria) sobre o canto automático não muda nada
    const refeito = regenerar([placaE, base, fl([cY50, cX100]), fc({ tipoCanto: "meiaEsquadria", folga: 0.25 })]);
    semErros("fechar canto sobre canto automático", refeito);
    confere("fechar canto sobre canto automático: mesmo volume", refeito.volume, junto.volume!);
    // abas em recursos diferentes: a 2ª nasce na aresta encurtada (fresta no canto); o fechar
    // canto estende as duas e apara em meia-esquadria — igual ao recurso único
    const separadas = [placaE, base, fl([cY50]), fl([cX100])];
    const semFechar = regenerar(separadas);
    semErros("cantos: abas em recursos separados", semFechar);
    verdade("abas separadas: fresta no canto (volume menor)", semFechar.volume! < junto.volume! - 1);
    const fechado = regenerar([...separadas, fc({ tipoCanto: "meiaEsquadria", folga: 0.25 })]);
    semErros("fechar canto (recursos separados)", fechado);
    confere("fechar canto (separadas) = recurso único: volume", fechado.volume, junto.volume!);
    confere("fechar canto (separadas) = recurso único: planificado", exportarDxf("f").resumo.area, areaJunto);
    // sobreposto/subposto sem folga: o quadrado t × t do canto fica todo numa das abas (mesmo volume)
    const mz = regenerar([...separadas, fc({ tipoCanto: "meiaEsquadria", folga: 0 })]).volume!;
    const so0 = regenerar([...separadas, fc({ tipoCanto: "sobreposto", folga: 0 })]);
    semErros("fechar canto sobreposto", so0);
    confere("sobreposto (folga 0) = meia-esquadria (folga 0)", so0.volume, mz);
    confere("subposto (folga 0) = meia-esquadria (folga 0)", regenerar([...separadas, fc({ tipoCanto: "subposto", folga: 0 })]).volume, mz);
    // folga 0,5 no sobreposto: a aba coberta encurta 0,5 (parede 16 × 2) e as dobras ficam como na meia-esquadria
    const mg = regenerar([...separadas, fc({ tipoCanto: "meiaEsquadria", folga: 0.5 })]).volume!;
    const so5 = regenerar([...separadas, fc({ tipoCanto: "sobreposto", folga: 0.5 })]).volume!;
    const c5 = 0.25 / Math.SQRT2; // recuo de cada parede pelo plano a 45° com folga 0,5
    confere("sobreposto (folga 0,5): parede coberta − 0,5 × 2 × 16", so5 - (mg - mz), mz - 16 + 2 * c5 * 32);
    // alívios: retangular, circular e rasgado no canto do recurso único
    // área da forma de cada alívio (automático: lado/diâmetro = BA + 2t); o recorte não passa dela
    const lado = ba + 4;
    const formas: [string, number][] = [["retangular", lado * lado], ["circular", (Math.PI * lado * lado) / 4], ["rasgado", ba * ba]];
    for (const [tipoAlivio, areaForma] of formas) {
      const ra = regenerar([placaE, base, fl([cY50, cX100]), al({ tipoAlivio })]);
      semErros(`alívio ${tipoAlivio}`, ra);
      const pa = exportarDxf("a").resumo;
      const dA = areaJunto - pa.area, dV = junto.volume! - ra.volume!;
      verdade(`alívio ${tipoAlivio}: planificado perde ${dA.toFixed(2)} mm² (0 < ΔA ≤ ${areaForma.toFixed(2)})`, dA > 0.5 && dA <= areaForma + 1e-6);
      // no 3D o canto em meia-esquadria é a 45° (no plano, perpendicular pela face de dentro): ΔV ≥ ΔA·t
      verdade(`alívio ${tipoAlivio}: 3D perde ${dV.toFixed(2)} mm³ (ΔA·t ≤ ΔV ≤ forma·t·1,05)`, dV >= 2 * dA - 0.2 && dV <= areaForma * 2 * 1.05);
      verdade(`alívio ${tipoAlivio}: 2 dobras no DXF`, pa.dobras === 2);
    }
    // retangular automático (BA + 2t, centrado nas linhas de centro): entra t na placa → tira 2 × 2 da placa
    const ret = regenerar([placaE, base, fl([cY50, cX100]), al({ tipoAlivio: "retangular" })]);
    const quinaPlaca = ret.topologia!.arestas.some((x) => x.geom === "linha" && [x.a, x.b].every((p) => Math.abs(p[0] - 94) < 1e-4 && Math.abs(p[1] - 44) < 1e-4));
    verdade("alívio retangular: quina da placa recuada para (94, 44)", quinaPlaca);
    // quebrar canto: chanfro 5 e filete R5 no canto (0, 0) da placa; filete R2 no canto interno de uma aba
    const qc = (ass: object[], o: object) => ({ ...(novaFeature("quebrarCanto", 1) as any), arestas: ass.map((a) => ({ tipo: "aresta", ass: a })), ...o });
    const quina = r0.topologia!.arestas.find((x) => x.geom === "linha" && [x.a, x.b].every((p) => Math.abs(p[0]) < 1e-6 && Math.abs(p[1]) < 1e-6))!;
    const ch = regenerar([placaE, base, qc([quina], { tipoQuebra: "chanfro", distancia: 5 })]);
    semErros("quebrar canto (chanfro)", ch);
    confere("quebrar canto: chanfro 5", ch.volume, 10000 - 12.5 * 2);
    confere("quebrar canto: chanfro no planificado", exportarDxf("q").resumo.area, 5000 - 12.5);
    const fi = regenerar([placaE, base, qc([quina], { tipoQuebra: "filete", distancia: 5 })]);
    semErros("quebrar canto (filete)", fi);
    confere("quebrar canto: filete R5", fi.volume, 10000 - 25 * (1 - Math.PI / 4) * 2);
    const ae2 = novoEsboco(13, { tipo: "face", origem: [0, 0, 2], normal: [0, 0, 1], eixoX: [1, 0, 0] } as any);
    op.retangulo(ae2, op.ponto(ae2, { x: 40, y: 50 }), op.ponto(ae2, { x: 60, y: 60 }));
    const comAba = [placaE, base, ae2, { ...(novaFeature("abaChapa", 1) as any), esboco: ae2.id }];
    const rAba = regenerar(comAba);
    const interno = rAba.topologia!.arestas.find((x) => x.geom === "linha" && [x.a, x.b].every((p) => Math.abs(p[0] - 40) < 1e-6 && Math.abs(p[1] - 50) < 1e-6))!;
    const fc2 = regenerar([...comAba, qc([interno], { tipoQuebra: "filete", distancia: 2 })]);
    semErros("quebrar canto interno (filete)", fc2);
    confere("quebrar canto interno: filete R2 completa material", fc2.volume, 10400 + 4 * (1 - Math.PI / 4) * 2);
  }

  // flange de meia-esquadria: perfil desenhado na face da ponta (x = 0), começando na aresta de cima
  {
    const perfil = (pts: [number, number][]) => {
      const e = novoEsboco(12, { tipo: "face", origem: [0, 0, 0], normal: [1, 0, 0], eixoX: [0, 1, 0] } as any); // x do esboço = Y, y = Z
      const ps = pts.map(([x, y]) => op.ponto(e, { x, y }));
      for (let k = 0; k + 1 < ps.length; k++) op.linha(e, ps[k], ps[k + 1]);
      return e;
    };
    const ar = (fn: (a: { a: number[]; b: number[] }) => boolean) => r0.topologia!.arestas.find((x) => x.geom === "linha" && fn(x))!;
    const cimaY50 = ar((x) => [x.a, x.b].every((p) => Math.abs(p[1] - 50) < 1e-6 && Math.abs(p[2] - 2) < 1e-6));
    const cimaX100 = ar((x) => [x.a, x.b].every((p) => Math.abs(p[0] - 100) < 1e-6 && Math.abs(p[2] - 2) < 1e-6));
    const me = (e: object, arestas: object[], o: object = {}) => ({ ...(novaFeature("meiaEsquadria", 1) as any), esboco: (e as any).id, arestas: arestas.map((ass) => ({ tipo: "aresta", ass })), ...o });
    // perfil de 1 linha (sobe 20) = flange de aresta de 20 (externo virtual, material interno)
    const p1 = perfil([[50, 2], [50, 22]]);
    const rm1 = regenerar([placaE, base, p1, me(p1, [cimaY50])]);
    semErros("meia-esquadria (1 linha)", rm1);
    confere("meia-esquadria (1 linha) = flange de aresta", rm1.volume, 100 * 46 * 2 + (Math.PI / 4) * (16 - 4) * 100 + 100 * 16 * 2);
    // perfil em L: sobe 20 e volta 10 para dentro (lábio); cantos medidos no canto vivo externo
    const p2 = perfil([[50, 2], [50, 22], [40, 22]]);
    const rm2 = regenerar([placaE, base, p2, me(p2, [cimaY50])]);
    semErros("meia-esquadria (perfil em L)", rm2);
    const quarto = (Math.PI / 4) * (16 - 4) * 100;
    confere("meia-esquadria (perfil em L): volume", rm2.volume, 100 * 46 * 2 + quarto + (20 - 4 - 4) * 2 * 100 + quarto + (10 - 4) * 2 * 100);
    verdade("meia-esquadria (perfil em L): 2 dobras", exportarDxf("me").resumo.dobras === 2);
    // duas arestas que se encontram no canto (x = 100, y = 50): aparadas, sem sobrepor
    const rm3 = regenerar([placaE, base, p2, me(p2, [cimaY50, cimaX100])]);
    semErros("meia-esquadria em canto", rm3);
    const pm3 = exportarDxf("me3").resumo;
    verdade("meia-esquadria em canto: 4 dobras no planificado", pm3.dobras === 4);
    // conta à mão: placa 96 × 46; cada elemento do perfil (¼ coroa, parede 12 × 2, lábio 6 × 2)
    // tem comprimento L − δ − c (δ: centroide até a aresta; c = folga/√2 pelo plano a 45°)
    const c = 0.25 / Math.SQRT2;
    const yc = (4 * (64 - 8)) / (3 * Math.PI * 12);
    const cad = (Lr: number) => 3 * Math.PI * 2 * (Lr - (4 - yc) - c) + 24 * (Lr - 1 - c) + 12 * (Lr - 7 - c);
    confere("meia-esquadria em canto: volume", rm3.volume, 96 * 46 * 2 + cad(100) + cad(50));
  }

  // junta: mesma linha (x = 60), degrau de 10 mm entre faces do mesmo lado, 90°, R2
  {
    const je = novoEsboco(11, { tipo: "face", origem: [0, 0, 2], normal: [0, 0, 1], eixoX: [1, 0, 0] } as any);
    op.linha(je, op.ponto(je, { x: 60, y: -10 }), op.ponto(je, { x: 60, y: 60 }));
    const jt = (o: object) => ({ ...(novaFeature("junta", 1) as any), esboco: je.id, ...o });
    const ba = (Math.PI / 2) * (2 + 0.44 * 2);
    const ext = (r: ReturnType<typeof regenerar>, k: 0 | 2) => Math.max(...r.topologia!.arestas.flatMap((x) => [x.a[k], x.b[k]]));
    const rj = regenerar([placaE, base, je, jt({ deslocamento: 10 })]);
    semErros("junta", rj);
    // trecho reto L = Z − (2R + t) = 4; duas ¼ coroas R2–R4; chapa reta = 100 − 2·BA
    confere("junta: volume", rj.volume, 2 * 50 * (100 - 2 * ba) + 2 * 3 * Math.PI * 50);
    confere("junta: degrau (face de cima da parte deslocada)", ext(rj, 2), 10 + 2);
    // fim da chapa: lado fixo até 60 − BA/2, avanço 2R + t, resto = 100 − 60 − BA/2 − L − BA
    confere("junta: comprimento projetado", ext(rj, 0), 60 - ba / 2 + 6 + (40 - ba / 2 - 4 - ba));
    const pj = exportarDxf("junta").resumo;
    verdade("junta: planificado 100 × 50 com 2 dobras", Math.abs(pj.largura - 100) < 1e-4 && Math.abs(pj.area - 5000) < 1e-3 && pj.dobras === 2);
    confere("junta: medida interna (vão 8 → mesmo degrau)", ext(regenerar([placaE, base, je, jt({ deslocamento: 8, medicao: "interno" })]), 2), 12);
    confere("junta: medida total (12 → mesmo degrau)", ext(regenerar([placaE, base, je, jt({ deslocamento: 12, medicao: "total" })]), 2), 12);
    const rp = regenerar([placaE, base, je, jt({ deslocamento: 4 })]);
    verdade("junta: deslocamento pequeno demais avisa", rp.erros.some((x) => /pequeno demais/.test(x.mensagem)));
  }

  // corte na chapa: círculo Ø10 desenhado na face de cima da placa
  const ce = novoEsboco(8, { tipo: "face", origem: [0, 0, 2], normal: [0, 0, 1], eixoX: [1, 0, 0] } as any);
  op.circulo(ce, op.ponto(ce, { x: 50, y: 25 }), 5);
  const corte = { ...(novaFeature("corteChapa", 1) as any), esboco: ce.id };
  const rc = regenerar([placaE, base, ce, corte]);
  semErros("corte na chapa", rc);
  confere("corte na chapa: furo Ø10", rc.volume, 10000 - Math.PI * 25 * 2);
  const dc = exportarDxf("c").resumo;
  verdade("planificado: 1 recorte", dc.recortes === 1);
  confere("planificado: comprimento de corte com o furo", dc.comprimentoCorte, 300 + Math.PI * 10);
  // aba: retângulo 20 × 10 colado na borda de cima da placa, na face de cima
  const ae = novoEsboco(9, { tipo: "face", origem: [0, 0, 2], normal: [0, 0, 1], eixoX: [1, 0, 0] } as any);
  op.retangulo(ae, op.ponto(ae, { x: 40, y: 50 }), op.ponto(ae, { x: 60, y: 60 }));
  const aba = { ...(novaFeature("abaChapa", 1) as any), esboco: ae.id };
  confere("aba: placa + 20 × 10 × 2", regenerar([placaE, base, ae, aba]).volume, 10000 + 400);
}

// ---------- converter em chapa, desdobrar e dobrar (chapa.md §11 e §13) ----------
{
  const ec = novoEsboco(20, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.retangulo(ec, op.ponto(ec, { x: -50, y: -30 }), op.ponto(ec, { x: 50, y: 30 }));
  const caixa = [ec, ext(ec, 40)];
  const r0 = regenerar(caixa);
  const fundo = r0.topologia!.faces.find((f) => f.normal && f.normal[2] < -0.99)!;
  const dobras = r0.topologia!.arestas.filter((a) => a.geom === "linha" && Math.abs(a.a[2]) < 1e-6 && Math.abs(a.b[2]) < 1e-6);
  const conv = { ...(novaFeature("converterChapa", 1) as any), faceFixa: { tipo: "face", ass: fundo }, arestas: dobras.map((ass) => ({ tipo: "aresta", ass })) };
  const lim = (r: ReturnType<typeof regenerar>, k: number) => {
    const v = r.topologia!.arestas.flatMap((a) => [a.a[k], a.b[k]]);
    return [Math.min(...v), Math.max(...v)];
  };
  const rc = regenerar([...caixa, conv]);
  semErros("converter em chapa (caixa aberta)", rc);
  verdade("converter: medidas externas mantidas (100 × 60 × 40)", [0, 1, 2].every((k, i) => Math.abs(lim(rc, k)[1] - lim(rc, k)[0] - [100, 60, 40][i]) < 1e-3));
  // R2, t2, K 0,44, 90°: recuo (R + t)·tg 45° = 4; planificado = fundo encurtado + 2 BA + 2 paredes de 36
  const ba = (Math.PI / 2) * (2 + 0.44 * 2);
  const pc = exportarDxf("conv").resumo;
  confere("converter: planificado em x", pc.largura, 92 + 2 * ba + 72);
  confere("converter: planificado em y", pc.altura, 52 + 2 * ba + 72);
  verdade("converter: 4 dobras", pc.dobras === 4);
  const des = novaFeature("desdobrar", 1) as any;
  const rd = regenerar([...caixa, conv, des]);
  semErros("desdobrar (todas)", rd);
  confere("desdobrar: chapa plana com o fundo parado (x)", lim(rd, 0)[1] - lim(rd, 0)[0], 92 + 2 * ba + 72);
  confere("desdobrar: espessura no lugar do fundo", lim(rd, 2)[1], 2);
  // corte 20 × 10 atravessando a dobra do lado +x (face de baixo do fundo), depois dobrar
  const ce = novoEsboco(21, { tipo: "face", origem: [0, 0, 0], normal: [0, 0, -1], eixoX: [1, 0, 0] } as any);
  op.retangulo(ce, op.ponto(ce, { x: 40, y: -5 }), op.ponto(ce, { x: 60, y: 5 }));
  const cc = { ...(novaFeature("corteChapa", 1) as any), esboco: ce.id };
  const rcd = regenerar([...caixa, conv, des, ce, cc]);
  semErros("corte com a chapa desdobrada", rcd);
  confere("corte desdobrado: tira 20 × 10 × 2", rd.volume! - rcd.volume!, 400);
  const rf = regenerar([...caixa, conv, des, ce, cc, novaFeature("dobrar", 1) as any]);
  semErros("dobrar de volta", rf);
  verdade("dobrar: medidas externas de volta", Math.abs(lim(rf, 2)[1] - 40) < 1e-3 && Math.abs(lim(rf, 0)[1] - 50) < 1e-3);
  verdade("dobrar: o corte atravessa a dobra no 3D", rf.volume! < rc.volume! - 390);
  const pf = exportarDxf("dobrado").resumo;
  confere("dobrar: planificado perde o retângulo inteiro", pc.area - pf.area, 200);
  verdade("dobrar: 1 recorte no planificado", pf.recortes === 1);
  // com a chapa desdobrada, flange de aresta pede Dobrar antes
  const fa = { ...(novaFeature("flangeAresta", 1) as any), arestas: [{ tipo: "aresta", ass: dobras[0] }] };
  verdade("desdobrada: flange de aresta avisa", regenerar([...caixa, conv, des, fa]).erros.some((e) => /desdobrada/.test(e.mensagem)));
}

// ---------- esboço numa face acompanha a face quando a peça muda (relato do Johann) ----------
{
  // base 100 × 50 com 10 de altura (plano Superior); bolso cego Ø20 × 5 esboçado na face de cima
  const base = retangulo(100, 50, "XZ");
  const b = ext(base, 10);
  const r0 = regenerar([base, b]);
  const topo = r0.topologia!.faces.find((f) => f.geom === "plano" && f.normal && f.normal[1] > 0.99)!;
  const furo = novoEsboco(3, { tipo: "face", origem: [0, 10, 0], normal: [0, 1, 0], eixoX: [1, 0, 0], face: topo });
  op.circulo(furo, op.ponto(furo, { x: 20, y: 0 }), 10);
  const bolso = ext(furo, 5, { operacao: "cortar", inverter: true });
  const fundo = (r: ReturnType<typeof regenerar>) => r.topologia!.faces.filter((f) => f.geom === "plano" && f.normal && f.normal[1] > 0.99).map((f) => Math.round(f.centro[1] * 1000) / 1000).sort((x, y) => x - y);
  const r1 = regenerar([base, b, furo, bolso]);
  confere("bolso na peça de 10: fundo em y = 5", fundo(r1)[0], 5);
  // a peça engrossa para 25: o esboço vai junto com a face de cima e o bolso continua com 5
  const b2 = { ...b, profundidade: 25, condicao: { ...b.condicao, profundidade: 25 } } as FeatureExtrusao;
  const r2 = regenerar([base, b2, furo, bolso]);
  semErros("peça engrossada", r2);
  confere("peça de 25: fundo do bolso em y = 20 (acompanhou a face)", fundo(r2)[0], 20);
  verdade("plano novo do esboço devolvido para a interface", Math.abs((r2.suportes?.[furo.id] as { origem: number[] } | undefined)?.origem[1] ?? 0) === 25);
  confere("volume = 100 × 50 × 25 − π·10²·5", r2.volume, 100 * 50 * 25 - Math.PI * 100 * 5, 0.5);
}

// ---------- nomes únicos na árvore ----------
verdade("nome repetido ganha o próximo número", nomeUnico(["Extrusão1", "Corte3", "Corte4"], "Corte4") === "Corte5" && nomeUnico(["Corte1"], "Corte2") === "Corte2" && nomeUnico(["Esboço 1"], "Esboço 1") === "Esboço2");

// ---------- corpo importado (STEP/STL de outro CAD) ----------
{
  // peça 60 × 40 × 20 exportada em STEP e STL; reimportada como recurso e cortada por cima
  const base = retangulo(60, 40, "XZ");
  const r0 = regenerar([base, ext(base, 20)]);
  semErros("peça para exportar", r0);
  const arquivos = { step: new Uint8Array(await exportar("step").arrayBuffer()), stl: new Uint8Array(await exportar("stl").arrayBuffer()) };
  for (const formato of ["step", "stl"] as const) {
    const bytes = arquivos[formato];
    const d = documentoImportado(`bloco.${formato === "step" ? "STP" : "stl"}`, bytes);
    verdade(`${formato}: documento novo com o corpo importado`, d.nome === "bloco" && d.features.length === 1 && d.features[0].tipo === "importado");
    const doc2 = validarDocumento(JSON.parse(JSON.stringify(d)));
    const imp = doc2.features[0];
    const r1 = regenerar([imp]);
    semErros(`${formato}: importado`, r1);
    confere(`${formato}: volume importado = 60 × 40 × 20`, r1.volume, 48000, 1e-3);
    // furo passante Ø10 por cima, esboçado no plano Superior
    const furo = novoEsboco(9, { tipo: "plano", plano: "XZ", deslocamento: 0 });
    op.circulo(furo, op.ponto(furo, { x: 0, y: 0 }), 5);
    const corte = ext(furo, 10, { operacao: "cortar", condicao: { tipo: "passanteAmbos", dist: 10 } } as Partial<FeatureExtrusao>);
    const r2 = regenerar([imp, furo, corte]);
    semErros(`${formato}: corte no importado`, r2);
    confere(`${formato}: volume com furo Ø10`, r2.volume, 48000 - Math.PI * 25 * 20, 1e-3);
    if (formato === "stl") verdade("stl: faces planas unidas (6 faces + furo)", (r1.topologia?.faces.length ?? 0) === 6);
    // edição direta no corpo importado: o topo (y = 20) sobe 5 e o furo é preenchido
    const topoImp = r2.topologia!.faces.find((x) => x.normal && x.normal[1] > 0.99)!;
    const moverImp = { ...(novaFeature("moverFace", 3) as FeatureMoverFace), faces: [{ tipo: "face", ass: topoImp }], distancia: 5 } as FeatureMoverFace;
    // a face do furo é escolhida no modelo como ele está depois de mover o topo (como na interface)
    const cilImp = regenerar([imp, furo, corte, moverImp]).topologia!.faces.find((x) => x.geom === "cilindro")!;
    const excluirImp = { ...(novaFeature("excluirFace", 3) as FeatureExcluirFace), faces: [{ tipo: "face", ass: cilImp }] } as FeatureExcluirFace;
    confere(`${formato}: editar o importado (topo +5 e furo preenchido)`, regenerar([imp, furo, corte, moverImp, excluirImp]).volume, 60 * 40 * 25, 1e-3);
  }
}

// ---------- referências a outros componentes (edição em contexto, "->") ----------
{
  // bloco 40 × 20 no plano Superior, extrudado "até a superfície" de OUTRO componente: a face
  // plana dele em y = 50 (normal −Y) vem com ctx e a geometria guardada; a peça reconstrói sozinha
  const base = retangulo(40, 20, "XZ");
  const faceVizinha: Referencia = { tipo: "face", ass: { geom: "plano", centro: [0, 50, 0], area: 900, normal: [0, -1, 0] }, ctx: "comp-vizinho" };
  const x = ext(base, 10, { condicao: { tipo: "superficie", dist: 0, ref: faceVizinha } } as Partial<FeatureExtrusao>);
  const r1 = regenerar([base, x]);
  semErros("até a superfície de outro componente", r1);
  confere("vai até y = 50: volume 40 × 20 × 50", r1.volume, 40 * 20 * 50, 1e-3);
  // esboço numa face de outro componente (plano y = 70, normal +Y): não segue faces da própria peça
  const sup = { tipo: "face" as const, origem: [0, 70, 0] as [number, number, number], normal: [0, 1, 0] as [number, number, number], eixoX: [1, 0, 0] as [number, number, number], face: { geom: "plano" as const, centro: [0, 70, 0] as [number, number, number], area: 400, normal: [0, 1, 0] as [number, number, number] }, ctx: "comp-vizinho" };
  const e2 = novoEsboco(3, sup);
  op.circulo(e2, op.ponto(e2, { x: 0, y: 0 }), 5);
  const x2 = ext(e2, 10);
  const r2 = regenerar([base, x, e2, x2]);
  semErros("esboço na face de outro componente", r2);
  verdade("plano do esboço ficou em y = 70 (não pulou para uma face da peça)", !r2.suportes?.[e2.id]);
  const ys = r2.topologia!.vertices.map((v) => v[1]);
  confere("cilindro vai de 70 a 80", Math.max(...ys), 80);
}

// ---------- edição direta de faces (§18): mover, excluir, substituir ----------
{
  // bloco 100 (x) × 50 (z) × 20 (y): esboço no Superior, extrudado em +Y
  const b0 = retangulo(100, 50, "XZ");
  const b = ext(b0, 20);
  const pecaBase = [b0, b] as Feature[];
  const V = 100 * 50 * 20;
  const faceCil = (feats: Feature[], raio: number, perto?: [number, number, number]): Referencia => {
    const r = regenerar(feats);
    const fs = r.topologia!.faces.filter((f) => f.geom === "cilindro" && f.raio !== undefined && Math.abs(f.raio - raio) < 1e-6);
    if (perto) fs.sort((x, y) => Math.hypot(...x.centro.map((v, i) => v - perto[i])) - Math.hypot(...y.centro.map((v, i) => v - perto[i])));
    return { tipo: "face", ass: fs[0] };
  };
  const topo = face(pecaBase, [0, 1, 0], [0, 20, 0]);
  const mover = (feats: Feature[], faces: Referencia[], d: number, inverter = false) => ({ ...(novaFeature("moverFace", 1) as FeatureMoverFace), faces, distancia: d, inverter });
  confere("mover face de cima +5 (põe material)", regenerar([...pecaBase, mover(pecaBase, [topo], 5)]).volume, 100 * 50 * 25);
  confere("mover face de cima 5 invertido (tira material)", regenerar([...pecaBase, mover(pecaBase, [topo], 5, true)]).volume, 100 * 50 * 15);
  // furo passante Ø10 no centro
  const fc = circulo(5, 0, 0, "XZ");
  const furo = ext(fc, 10, { operacao: "cortar", condicao: { tipo: "passanteAmbos", dist: 10 } } as Partial<FeatureExtrusao>);
  const comFuro = [...pecaBase, fc, furo] as Feature[];
  confere("bloco com furo Ø10", regenerar(comFuro).volume, V - Math.PI * 25 * 20);
  const fFuro = faceCil(comFuro, 5);
  confere("furo: mover +2 (fecha: raio 3)", regenerar([...comFuro, mover(comFuro, [fFuro], 2)]).volume, V - Math.PI * 9 * 20);
  confere("furo: mover 2 invertido (abre: raio 7)", regenerar([...comFuro, mover(comFuro, [fFuro], 2, true)]).volume, V - Math.PI * 49 * 20);
  const excluir = (faces: Referencia[]) => ({ ...(novaFeature("excluirFace", 1) as FeatureExcluirFace), faces });
  confere("excluir face do furo: preenche", regenerar([...comFuro, excluir([fFuro])]).volume, V);
  // dois furos iguais e paralelos: os dois mudam (não é o mesmo cilindro)
  const fc2 = circulo(5, 30, 0, "XZ");
  const furo2 = ext(fc2, 10, { operacao: "cortar", condicao: { tipo: "passanteAmbos", dist: 10 } } as Partial<FeatureExtrusao>);
  const doisFuros = [...comFuro, fc2, furo2] as Feature[];
  const fa = faceCil(doisFuros, 5, [0, 10, 0]), fb = faceCil(doisFuros, 5, [30, 10, 0]);
  confere("dois furos Ø10 paralelos: excluir os dois", regenerar([...doisFuros, excluir([fa, fb])]).volume, V);
  // pino Ø10 × 10 em cima
  const pc = novoEsboco(7, { tipo: "plano", plano: "XZ", deslocamento: 20 });
  op.circulo(pc, op.ponto(pc, { x: 0, y: 0 }), 5);
  const pino = ext(pc, 10);
  const comPino = [...pecaBase, pc, pino] as Feature[];
  confere("bloco com pino", regenerar(comPino).volume, V + Math.PI * 25 * 10);
  const fPino = faceCil(comPino, 5);
  confere("pino: mover +1 (raio 6)", regenerar([...comPino, mover(comPino, [fPino], 1)]).volume, V + Math.PI * 36 * 10);
  confere("excluir face do pino: sai", regenerar([...comPino, excluir([fPino])]).volume, V);
  // filete r5 numa aresta vertical (quina externa) e excluir o filete
  const vertical = arestasRetas(pecaBase, (x) => Math.abs(x.a[1] - x.b[1]) > 10 && x.a[0] > 40 && x.a[2] > 20);
  const fil = { ...(novaFeature("filete", 1) as FeatureFilete), raio: 5, itens: vertical.slice(0, 1) };
  const comFilete = [...pecaBase, fil] as Feature[];
  confere("bloco com filete r5 na quina", regenerar(comFilete).volume, V - (25 - Math.PI * 25 / 4) * 20);
  const fFil = faceCil(comFilete, 5);
  confere("excluir face do filete: a quina volta", regenerar([...comFilete, excluir([fFil])]).volume, V);
  // filete côncavo (quina interna de um L): degrau de 50 × 50 × 20 em cima da metade direita
  const d0 = retangulo(50, 50, "XZ", 25, 0);
  const degrau = ext(d0, 40);
  const L = [...pecaBase, d0, degrau] as Feature[];
  const VL = V + 50 * 50 * 20;
  const interna = arestasRetas(L, (x) => Math.abs(x.a[0]) < 1e-6 && Math.abs(x.b[0]) < 1e-6 && Math.abs(x.a[1] - 20) < 1e-6 && Math.abs(x.b[1] - 20) < 1e-6);
  const filL = { ...(novaFeature("filete", 2) as FeatureFilete), raio: 4, itens: interna.slice(0, 1) };
  const comFilL = [...L, filL] as Feature[];
  confere("L com filete côncavo r4", regenerar(comFilL).volume, VL + (16 - Math.PI * 16 / 4) * 50);
  confere("excluir filete côncavo: quina viva", regenerar([...comFilL, excluir([faceCil(comFilL, 4)])]).volume, VL);
  // substituir: o topo da esquerda (y = 20) vai até o topo do degrau (y = 40)
  const topoEsq = face(L, [0, 1, 0], [-25, 20, 0]), topoDir = face(L, [0, 1, 0], [25, 40, 0]);
  const subst = { ...(novaFeature("substituirFace", 1) as FeatureSubstituirFace), faces: [topoEsq], alvo: topoDir };
  confere("substituir: topo da esquerda sobe até o do degrau", regenerar([...L, subst]).volume, 100 * 50 * 40);
  // vizinha inclinada (chanfro na aresta de cima): mover a face de cima é recusado com mensagem
  const arestaTopo = arestasRetas(pecaBase, (x) => Math.abs(x.a[1] - 20) < 1e-6 && Math.abs(x.b[1] - 20) < 1e-6 && Math.abs(x.a[2] - 25) < 1e-6 && Math.abs(x.b[2] - 25) < 1e-6);
  const ch = { ...(novaFeature("chanfro", 1) as never as Record<string, unknown>), distancia: 3, itens: arestaTopo };
  const comChanfro = [...pecaBase, ch] as unknown as Feature[];
  const r = regenerar([...comChanfro, mover(comChanfro, [face(comChanfro, [0, 1, 0], [0, 20, 0])], 5)]);
  verdade("vizinha inclinada: recusa com mensagem clara (sem geometria errada)", r.erros.length === 1 && /perpendicular/.test(r.erros[0].mensagem));
  verdade("excluir face plana: recusa e aponta Mover face", /Mover face/.test(regenerar([...pecaBase, excluir([topo])]).erros[0]?.mensagem ?? ""));
}

// ---------- Inserir: escala, domo, mover/copiar corpo, ponto e sistema de coordenadas ----------
{
  const b0 = retangulo(10, 20, "XZ");
  const caixa = [b0, ext(b0, 30)] as Feature[]; // 10 × 30 × 20 = 6000
  const nf = <T,>(t: Parameters<typeof novaFeature>[0], mod: Partial<T>) => ({ ...(novaFeature(t, 1) as unknown as T), ...mod }) as unknown as Feature;
  confere("escala 2 no centroide: volume × 8", regenerar([...caixa, nf("escala", { fator: 2 })]).volume, 48000);
  const rE = regenerar([...caixa, nf("escala", { fator: 2, centro: "origem" })]);
  verdade("escala 2 na origem: topo vai de y = 30 a y = 60", (rE.topologia?.faces ?? []).some((x) => x.normal && x.normal[1] > 0.99 && Math.abs(x.centro[1] - 60) < 1e-6));
  // domo no topo de um cilindro Ø20 × 10: calota de altura 5 (esfera de raio 12,5)
  const c0 = novoEsboco(1, { tipo: "plano", plano: "XZ", deslocamento: 0 });
  op.circulo(c0, op.ponto(c0, { x: 0, y: 0 }), 10);
  const cil = [c0, ext(c0, 10)] as Feature[];
  const topoCil = face(cil, [0, 1, 0], [0, 10, 0]);
  const calota = (Math.PI * 25 * (3 * 12.5 - 5)) / 3;
  confere("domo h5 em Ø20: + calota esférica", regenerar([...cil, nf("domo", { faces: [topoCil], altura: 5 })]).volume, Math.PI * 1000 + calota, 1e-3);
  confere("domo côncavo: − calota", regenerar([...cil, nf("domo", { faces: [topoCil], altura: 5, inverter: true })]).volume, Math.PI * 1000 - calota, 1e-3);
  // mover/copiar: 2 cópias a 50 mm em X = 3 caixas; girar 90° em Z deita a caixa
  confere("copiar corpo 2× a 50 mm: volume × 3", regenerar([...caixa, nf("moverCorpo", { dx: 50, copiar: true, copias: 2 })]).volume, 18000);
  const rG = regenerar([...caixa, nf("moverCorpo", { rz: 90, dy: 5 })]);
  const yMax = Math.max(...(rG.topologia?.faces ?? []).map((x) => x.centro[1]));
  verdade("girar 90° em Z e subir 5: a altura de 30 vira largura (topo em y = 10)", Math.abs(yMax - 10) < 1e-6 && Math.abs((rG.volume ?? 0) - 6000) < 1e-3);
  // corpo de malha (STL grande) também se move
  const nT = 10001, binM = new Uint8Array(84 + 50 * nT), dvM = new DataView(binM.buffer);
  dvM.setUint32(80, nT, true);
  for (let i = 0; i < nT; i++) for (let k = 0; k < 9; k++) dvM.setFloat32(84 + i * 50 + 12 + k * 4, [i, 0, 0, i, 1, 0, i, 0, 1][k], true);
  const malhaF = documentoImportado("scan.stl", binM).features[0];
  const rM = regenerar([malhaF, nf("moverCorpo", { dx: 1000 })]);
  const xs = rM.malha!.vertices.filter((_, i) => i % 3 === 0);
  verdade("malha STL movida 1000 em X", rM.erros.length === 0 && Math.min(...xs) === 1000);
  // ponto e sistema de coordenadas
  const rP = regenerar([...caixa, nf("pontoRef", { modo: "coordenadas", x: 1, y: 2, z: 3 }), nf("sistemaCoord", {})]);
  const pt = rP.referencias.find((x) => x.tipo === "ponto") as { p: number[] } | undefined;
  const sc = rP.referencias.find((x) => x.tipo === "sistema") as { ref: { x: number[]; normal: number[] } } | undefined;
  verdade("ponto por coordenadas e sistema padrão (Z = X × Y)", pt?.p.join() === "1,2,3" && sc?.ref.x.join() === "1,0,0" && sc?.ref.normal.join() === "0,0,1");
  const arTopo = { tipo: "aresta", ass: regenerar(cil).topologia!.arestas.find((x) => x.geom === "circulo" && Math.abs((x.centro?.[1] ?? 0) - 10) < 1e-6)! } as Referencia;
  const pId = (novaFeature("pontoRef", 1) as { id: string }).id;
  const ptC = { ...nf("pontoRef", { modo: "centroArco", ref1: arTopo }), id: pId } as Feature;
  const eixoP = nf("eixoRef", { modo: "doisPontos", ref1: { tipo: "ponto", id: pId }, ref2: { tipo: "vertice", p: [0, 50, 0] } });
  const rC = regenerar([...cil, ptC, eixoP]);
  const ex = rC.referencias.find((x) => x.tipo === "eixo") as { origem: number[] } | undefined;
  verdade("centro do arco do topo (0, 10, 0) usado como ponto do eixo", rC.erros.length === 0 && ex?.origem.map((v) => Math.round(v)).join() === "0,10,0");
}

// ---------- multicorpo: mesclar resultado, excluir/manter, combinar, dividir, mover um corpo ----------
{
  const nf = <T,>(t: Parameters<typeof novaFeature>[0], mod: Partial<T>) => ({ ...(novaFeature(t, 1) as unknown as T), ...mod }) as unknown as Feature;
  // bloco A 20 × 20 × 20 na origem; bloco B 20 × 20 × 20 sobreposto em 10 mm (x de 10 a 30), separado
  const a0 = retangulo(20, 20, "XZ");
  const b0 = retangulo(20, 20, "XZ", 10, 0);
  const dois = [a0, ext(a0, 20), b0, ext(b0, 20, { mesclar: false })] as Feature[];
  const r = regenerar(dois);
  semErros("dois corpos", r);
  verdade("mesclar desmarcado: 2 corpos na pasta Corpos sólidos", r.corpos?.length === 2);
  confere("volumes somados (sobrepostos, sem fundir)", r.volume, 16000);
  const ref = (i: number): Referencia => ({ tipo: "corpo", centro: r.corpos![i].centro, volume: r.corpos![i].volume });
  const rca = regenerar([...dois, nf("combinar", { operacao: "adicionar", corpos: [ref(0), ref(1)] })]);
  semErros("combinar", rca);
  confere("combinar adicionar: um corpo de 30 × 20 × 20", rca.volume, 12000);
  confere("combinar subtrair B de A", regenerar([...dois, nf("combinar", { operacao: "subtrair", principal: ref(0), corpos: [ref(0), ref(1)] })]).volume, 4000);
  confere("combinar comum", regenerar([...dois, nf("combinar", { operacao: "comum", corpos: [ref(0), ref(1)] })]).volume, 4000);
  const rex = regenerar([...dois, nf("excluirCorpo", { corpos: [ref(1)] })]);
  verdade("excluir corpo B: fica 1 corpo de 8000", rex.corpos?.length === 1 && Math.abs((rex.volume ?? 0) - 8000) < 1e-3);
  confere("manter só o corpo B", regenerar([...dois, nf("excluirCorpo", { corpos: [ref(1)], manter: true })]).volume, 8000);
  const rdv = regenerar([a0, ext(a0, 20), nf("dividir", { ferramentas: [{ tipo: "plano", id: "YZ" }] })]);
  verdade("dividir o bloco pelo Plano Lateral: 2 corpos de 4000", rdv.corpos?.length === 2 && rdv.corpos.every((c) => Math.abs(c.volume - 4000) < 1e-3));
  const rmv = regenerar([...dois, nf("moverCorpo", { corpos: [ref(1)], dy: 100 })]);
  verdade("mover só o corpo B 100 em Y: A fica, B sobe", rmv.corpos?.length === 2 && rmv.corpos.some((c) => Math.abs(c.centro[1] - 10) < 1e-6) && rmv.corpos.some((c) => Math.abs(c.centro[1] - 110) < 1e-6));
}

// ---------- rosca, linha de partição, inserir peça ----------
{
  const nf = <T,>(t: Parameters<typeof novaFeature>[0], mod: Partial<T>) => ({ ...(novaFeature(t, 1) as unknown as T), ...mod }) as unknown as Feature;
  // pino Ø10 × 20 (eixo Y) com rosca M10 × 1,5 em 12 mm
  const c0 = novoEsboco(1, { tipo: "plano", plano: "XZ", deslocamento: 0 });
  op.circulo(c0, op.ponto(c0, { x: 0, y: 0 }), 5);
  const pino = [c0, ext(c0, 20)] as Feature[];
  const V = Math.PI * 25 * 20;
  const lateral = regenerar(pino).topologia!.faces.find((x) => x.geom === "cilindro")!;
  const rr = regenerar([...pino, nf("rosca", { face: { tipo: "face", ass: lateral }, passo: 1.5, comprimento: 12 })]);
  semErros("rosca externa", rr);
  const tirado = V - (rr.volume ?? V);
  // sulco: área do V dentro do pino ≈ 0,6134P × 0,354P × 2… ao longo de ~9 voltas de 2π·4,7 mm
  verdade(`rosca externa tira material do pino (${tirado.toFixed(1)} mm³, esperado 80 a 160)`, tirado > 80 && tirado < 160);
  // furo Ø8,5 passante numa placa 30 × 30 × 15, rosca interna M10 × 1,5
  const p0 = retangulo(30, 30, "XZ");
  const f0 = novoEsboco(2, { tipo: "plano", plano: "XZ", deslocamento: 0 });
  op.circulo(f0, op.ponto(f0, { x: 0, y: 0 }), 4.25);
  const placa = [p0, ext(p0, 15), f0, ext(f0, 15, { operacao: "cortar", condicao: { tipo: "passanteAmbos", dist: 15 } } as Partial<FeatureExtrusao>)] as Feature[];
  const rp = regenerar(placa);
  const furoF = rp.topologia!.faces.find((x) => x.geom === "cilindro")!;
  const ri = regenerar([...placa, nf("rosca", { face: { tipo: "face", ass: furoF }, passo: 1.5, comprimento: 15 })]);
  semErros("rosca interna", ri);
  verdade("rosca interna tira material da parede do furo", (rp.volume ?? 0) - (ri.volume ?? 0) > 40);
  // rosca até a borda (16/12/2026): furo Ø11,67 passante num bloco de 28 mm; antes 28/3,5 (e 28/3, 33/4
  // conforme o arranjo) não cortava nada, sem aviso. Volume conferido pela conta do sulco (±10 %).
  {
    const b0 = retangulo(40, 40, "XZ");
    const h0 = novoEsboco(2, { tipo: "plano", plano: "XZ", deslocamento: 0 });
    op.circulo(h0, op.ponto(h0, { x: 0, y: 0 }), 11.67 / 2);
    const bloco = [b0, ext(b0, 28), h0, ext(h0, 28, { operacao: "cortar", condicao: { tipo: "passanteAmbos", dist: 28 } } as Partial<FeatureExtrusao>)] as Feature[];
    const rb = regenerar(bloco);
    const furo = rb.topologia!.faces.find((x) => x.geom === "cilindro")!;
    /** sulco interno: triângulo do V no material (prof² · tg 30°) × hélice no raio médio; até a borda o
     *  sulco sai inteiro pela face (meio perfil a mais) */
    const sulco = (c: number, p: number) => {
      const prof = 0.5413 * p;
      return prof * prof * Math.tan(Math.PI / 6) * 2 * Math.PI * (11.67 / 2 + prof / 2) * (c / p);
    };
    for (const p of [3, 4, 3.5]) for (const [nome, c] of [["total", 28], ["total − ½ passo", 28 - p / 2], ["fração", 10.3], ["maior que a face", 33]] as const) for (const inverter of [false, true]) {
      const r = regenerar([...bloco, nf("rosca", { face: { tipo: "face", ass: furo }, passo: p, comprimento: c, inverter })]);
      semErros(`rosca ${nome} ${c}/${p}`, r);
      const tirado = (rb.volume ?? 0) - (r.volume ?? 0);
      const esperado = sulco(Math.min(c, 28), p);
      verdade(`rosca ${nome} ${c}/${p}${inverter ? " invertida" : ""}: tirou ${tirado.toFixed(1)} mm³ (conta ${esperado.toFixed(1)} ±10 %)`, Math.abs(tirado - esperado) <= 0.1 * esperado);
      const avs = (r.avisos ?? []).map((a) => a.mensagem);
      verdade(`rosca ${nome} ${c}/${p}: ${c > 28 ? "avisa que passou da face" : "sem aviso"}`, c > 28 ? avs.some((m) => m.includes("passa da face")) : avs.length === 0);
    }
  }
  // rosca externa até a borda num pino com cabeça: o sulco sai pela ponta livre e não corta a cabeça
  {
    const cab = novoEsboco(1, { tipo: "plano", plano: "XZ", deslocamento: 0 });
    op.circulo(cab, op.ponto(cab, { x: 0, y: 0 }), 10);
    const haste = novoEsboco(2, { tipo: "plano", plano: "XZ", deslocamento: 5 });
    op.circulo(haste, op.ponto(haste, { x: 0, y: 0 }), 5);
    const pc = [cab, ext(cab, 5), haste, ext(haste, 20)] as Feature[];
    const rpc = regenerar(pc);
    const lat = rpc.topologia!.faces.find((x) => x.geom === "cilindro" && Math.abs((x.raio ?? 0) - 5) < 1e-6)!;
    const prof = 0.6134 * 1.5;
    const conta = prof * prof * Math.tan(Math.PI / 6) * 2 * Math.PI * (5 - prof / 2) * (20 / 1.5);
    for (const inverter of [false, true]) {
      const r = regenerar([...pc, nf("rosca", { face: { tipo: "face", ass: lat }, passo: 1.5, comprimento: 20, inverter })]);
      semErros("rosca externa até a borda", r);
      const tirado = (rpc.volume ?? 0) - (r.volume ?? 0);
      verdade(`rosca externa até a borda${inverter ? " invertida" : ""}: tirou ${tirado.toFixed(1)} mm³ (conta ${conta.toFixed(1)} ±10 %)`, Math.abs(tirado - conta) <= 0.1 * conta);
      // mesmo pino sem cabeça: o sulco dentro da haste tem de ser o mesmo (a cabeça não perdeu nada)
      const solta = [haste, ext(haste, 20)] as Feature[];
      const rs0 = regenerar(solta);
      const latS = rs0.topologia!.faces.find((x) => x.geom === "cilindro")!;
      const rs = regenerar([...solta, nf("rosca", { face: { tipo: "face", ass: latS }, passo: 1.5, comprimento: 20, inverter })]);
      const tiradoSolta = (rs0.volume ?? 0) - (rs.volume ?? 0);
      verdade(`a cabeça do pino não foi cortada (${tirado.toFixed(1)} × ${tiradoSolta.toFixed(1)} mm³ sem cabeça)`, Math.abs(tirado - tiradoSolta) <= 0.01 * tiradoSolta);
    }
  }
  // nunca em silêncio: booleana sem volume tirado (ou fora da conta) vira aviso
  verdade("rosca que não tirou volume avisa", (avisoRosca(0, 500) ?? "").startsWith("A rosca não cortou o material"));
  verdade("rosca que tirou volume demais avisa", (avisoRosca(5000, 500) ?? "").includes("não cortou o material direito"));
  verdade("rosca coerente não avisa", avisoRosca(480, 500) === null);
  // linha de partição: círculo Ø10 no topo da placa divide a face de cima (volume igual, 1 face a mais)
  const lp = novoEsboco(3, { tipo: "plano", plano: "XZ", deslocamento: 15 });
  op.circulo(lp, op.ponto(lp, { x: 8, y: 8 }), 3);
  const topo = face(placa, [0, 1, 0], [10, 15, 10]);
  const rl = regenerar([...placa, lp, nf("linhaParticao", { esboco: lp.id, faces: [topo] })]);
  semErros("linha de partição", rl);
  verdade("linha de partição: mesma peça, uma face a mais", Math.abs((rl.volume ?? 0) - (rp.volume ?? 0)) < 1e-3 && (rl.topologia?.faces.length ?? 0) === (rp.topologia?.faces.length ?? 0) + 1);
  // inserir peça: o pino entra como corpo separado, espelhado no Plano Lateral e deslocado 40 em X
  const ins = nf("inserirPeca", { arquivo: "x", nomeArquivo: "pino", features: JSON.parse(JSON.stringify(pino)), espelhar: true, planoEspelho: "YZ", dx: 40 });
  const rI = regenerar([...placa, ins]);
  semErros("inserir peça", rI);
  verdade("peça inserida: corpo separado com o volume do pino", rI.corpos?.length === 2 && Math.abs((rI.volume ?? 0) - (rp.volume ?? 0) - V) < 1e-3);
}

// ---------- recurso fino em perfil aberto com spline e canto agudo (escala real 1:1) ----------
{
  // volume pela malha da tela (com o sinal dos triângulos): face virada para dentro muda a conta
  const volumeDaMalha = (m: NonNullable<ReturnType<typeof regenerar>["malha"]>) => {
    let v = 0;
    for (let t = 0; t < m.faces.length; t += 3) {
      const ini = m.faces[t], qtd = m.faces[t + 1];
      for (let k = ini; k < ini + qtd; k += 3) {
        const p = (i: number) => [m.vertices[i * 3], m.vertices[i * 3 + 1], m.vertices[i * 3 + 2]];
        const [a, b, c] = [p(m.triangulos[k]), p(m.triangulos[k + 1]), p(m.triangulos[k + 2])];
        v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      }
    }
    return v;
  };
  for (const [nome, fim] of [["spline voltando em V sobre a base", [60, 85]], ["spline encostando no começo da cadeia (anel)", [100, 100.1]]] as const) {
    const e = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 }) as FeatureEsboco;
    const P = (id: string, x: number, y: number) => e.pontos.push({ id, x, y });
    P("a", 100, 100); P("b", 0, 100); P("c", 0, 0); P("d", 80, 0);
    P("s1", 60, 5); P("s2", 25, 20); P("s3", 30, 60); P("s4", 70, 92); P("s5", fim[0], fim[1]);
    e.geos.push({ id: "l1", tipo: "linha", p1: "a", p2: "b" }, { id: "l2", tipo: "linha", p1: "b", p2: "c" }, { id: "l3", tipo: "linha", p1: "c", p2: "d" });
    e.geos.push({ id: "sp", tipo: "spline", pontos: ["d", "s1", "s2", "s3", "s4", "s5"] } as never);
    const x = novaFeature("extrusao", 1) as FeatureExtrusao;
    x.esboco = e.id;
    x.condicao = { tipo: "cego", dist: 10 };
    x.profundidade = 10;
    x.fino = { ativo: true, tipo: "uma", t1: 2, t2: 2, inverter: false };
    const r = regenerar([e, x]);
    const vm = r.malha ? volumeDaMalha(r.malha) : NaN;
    confere(`fino com ${nome}: sem erro, volume da malha = volume do sólido (nenhuma face virada)`, r.erros.length ? NaN : vm / (r.volume ?? NaN), 1, 0.02);
  }
}

// ---------- contorno fechado que cruza a si mesmo (peça do Johann, 06/11/2026) ----------
{
  // spline que volta quase em cima da linha de baixo e a cruza por décimos de mm: antes o sólido
  // saía sem as tampas na tela; agora o recurso dá erro dizendo onde, e a curva ajustada funciona
  const montar = (y2: number) => {
    const e = novoEsboco(1, { tipo: "plano", plano: "YZ", deslocamento: 0 }) as FeatureEsboco;
    e.pontos = ([{"id": "7y2fm83j", "x": 25.740559931286185, "y": -55.27609505434064}, {"id": "9sgbnhlb", "x": 8.712657591414672, "y": -55.07185952660236}, {"id": "omux7h4c", "x": -9.647333150525494, "y": -52.986998910712835}, {"id": "qeeqkykc", "x": -19.5847524971382, "y": -46.613926872491064}, {"id": "a62krhal", "x": -22.614343486075445, "y": -38.70415565793635}, {"id": "7qnp5xcj", "x": -21.249941684948983, "y": -28.494478300084204}, {"id": "3o955cl0", "x": -16.608877288452927, "y": -14.458900670818185}, {"id": "7f1b9nvn", "x": -9.20690571791273, "y": 0}, {"id": "n6twi90u", "x": 2.2667639611793895, "y": 13.838110114791323}, {"id": "6mnovzwc", "x": 15.126342736225428, "y": 23.123480025166035}, {"id": "lwc0o1j6", "x": 25.751366035516558, "y": 28.808700239751257}, {"id": "yw77ieyg", "x": 37.10690296350769, "y": 32.677630606937335}, {"id": "o6f33qee", "x": 46.57158147844984, "y": 34.1606995907347}, {"id": "3rjqgcya", "x": -44.259440068713815, "y": 34.1606995907347}, {"id": "hhmihypp", "x": -44.259440068713815, "y": -55.27609505434064}, {"id": "qim5be8a", "x": 25.740559931286185, "y": -55.27609505434064}] as { id: string; x: number; y: number }[]).map((q) => (q.id === "9sgbnhlb" ? { ...q, y: y2 } : q));
    e.geos = [{"id": "dz9f0qis", "tipo": "spline", "pontos": ["7y2fm83j", "9sgbnhlb", "omux7h4c", "qeeqkykc", "a62krhal", "7qnp5xcj", "3o955cl0", "7f1b9nvn", "n6twi90u", "6mnovzwc", "lwc0o1j6", "yw77ieyg", "o6f33qee"]}, {"id": "mfrx9ki2", "tipo": "linha", "p1": "o6f33qee", "p2": "3rjqgcya"}, {"id": "cavz9tqh", "tipo": "linha", "p1": "3rjqgcya", "p2": "hhmihypp"}, {"id": "t6gp4yzr", "tipo": "linha", "p1": "hhmihypp", "p2": "qim5be8a"}] as never;
    const x = novaFeature("extrusao", 1) as FeatureExtrusao;
    x.esboco = e.id;
    x.condicao = { tipo: "planoMedio", dist: 10 };
    return regenerar([e, x]);
  };
  const ruim = montar(-55.071859526602);
  verdade("contorno que se cruza: erro com o ponto do cruzamento", ruim.erros.length === 1 && /cruza a si mesmo perto de \(20\.4; -55\.3\)/.test(ruim.erros[0].mensagem));
  const bom = montar(-50);
  confere("curva ajustada: sem erro e 17 faces desenhadas (com as tampas)", bom.erros.length ? NaN : (bom.malha?.faces.length ?? 0) / 3, 17, 1e-9);
}

// ---------- "mesclar": face com face vira um corpo; folga real fica separada com aviso (10/11/2026) ----------
{
  const corpos = (r: ReturnType<typeof regenerar>) => (r.corpos ?? []).filter((c) => !c.malha).length;
  // (a) dois blocos face com face (encosto parcial) → 1 corpo, volume somado
  {
    const e1 = retangulo(20, 20, "XY"), x1 = ext(e1, 10);
    const e2 = retangulo(10, 6, "XY", 15, 2), x2 = ext(e2, 4);
    const r = regenerar([e1, x1, e2, x2]);
    semErros("blocos face com face", r);
    verdade("blocos face com face: 1 corpo, sem aviso", corpos(r) === 1 && !r.avisos?.length);
    confere("blocos face com face: volume = 4000 + 240", r.volume, 4240);
  }
  // ruído numérico (folga de 0,000001 mm) é colado; folga real (0,05 mm) não
  {
    const a = makeBox([0, 0, 0], [10, 10, 10]);
    verdade("folga de 1e-6 mm: colada num corpo só", listarSolidos(fundir(a, makeBox([10.000001, 2, 2], [20, 8, 8]))).length === 1);
    verdade("folga de 0,05 mm: continua separada", listarSolidos(fundir(a, makeBox([10.05, 2, 2], [20, 8, 8]))).length === 2);
    verdade("face com face: 1 corpo", listarSolidos(fundir(a, makeBox([10, 2, 2], [20, 8, 8]))).length === 1);
  }
  // (b) a situação da TAMPA_JANELA recriada: caixa com casca de 2 mm, gancho extrudado encostando
  // na parede interna (face com face, solto do piso) e espelhar o corpo → 1 corpo
  const caixaComGancho = (folga: number, corpo: boolean) => {
    const e1 = retangulo(60, 40, "XZ"), x1 = ext(e1, 12); // x −30…30, z −20…20, y 0…12
    const casca = { ...(novaFeature("casca", 1) as any), espessura: 2, faces: [face([e1, x1], [0, 1, 0], [0, 12, 0])] } as Feature;
    const e2 = retangulo(8, 10, "XZ", 24 - folga); // gancho x 20…28 encostando na parede interna x = 28
    const x2 = ext(e2, 6, { de: { tipo: "deslocamento", dist: 6, inverter: false } }); // y 6…12 (solto do piso)
    const esp = { ...(novaFeature("espelhar", 1) as any), plano: { tipo: "plano", id: "YZ" }, corpo, recursos: corpo ? [] : [x2.id] } as Feature;
    return { feats: [e1, x1, casca, e2, x2, esp], x2, esp };
  };
  for (const corpo of [true, false]) {
    const { feats, x2 } = caixaComGancho(0, corpo);
    const ate = feats.indexOf(x2) + 1;
    const r1 = regenerar(feats.slice(0, ate));
    verdade(`casca + gancho encostando: 1 corpo (${corpo ? "espelhar corpo" : "espelhar recurso"})`, corpos(r1) === 1);
    const r = regenerar(feats);
    semErros(`casca + gancho + espelhar (${corpo ? "corpo" : "recurso"})`, r);
    verdade(`casca + gancho + espelhar (${corpo ? "corpo" : "recurso"}): 1 corpo, sem aviso`, corpos(r) === 1 && !r.avisos?.length);
    // casca: 60·40·12 − 56·36·10 = 8640; gancho 8·10·6 = 480 (dois)
    confere(`casca + gancho + espelhar (${corpo ? "corpo" : "recurso"}): volume`, r.volume, 8640 + 2 * 480);
  }
  {
    const { feats, x2 } = caixaComGancho(0.05, false);
    const r = regenerar(feats);
    const av = r.avisos?.find((a) => a.id === x2.id)?.mensagem ?? "";
    verdade("gancho com folga de 0,05 mm: separado, com aviso dizendo a folga", corpos(r) === 3 && /folga de 0,05 mm/.test(av));
  }
  // a peça real do Johann (TAMPA_JANELA.wjcad, 10/11/2026): o 2º gancho do Esboço2 ficou 0,033 mm
  // acima do piso (perfil sem relações; o Plano1 tem origem no centro da face, que mudou) → avisos
  {
    const doc = validarDocumento(JSON.parse(readFileSync(new URL("./modelos/tampa-janela.wjcad", import.meta.url), "utf8")));
    const r = regenerar(doc.features);
    semErros("TAMPA_JANELA", r);
    const av = (nome: string) => r.avisos?.find((a) => a.id === doc.features.find((f) => f.nome === nome)?.id)?.mensagem ?? "";
    verdade("TAMPA_JANELA: Extrusão2 avisa a folga de 0,0328 mm até a peça", /folga de 0,0328 mm/.test(av("Extrusão2")));
    verdade("TAMPA_JANELA: Espelhar1 avisa que encosta só por aresta", /só por uma aresta ou um ponto/.test(av("Espelhar1")));
    confere("TAMPA_JANELA: volume (3 corpos, como no aparelho)", r.volume, 11799.615, 1e-5);
    // gancho corrigido (pontos de baixo do 2º perfil no piso, v = −1) → Extrusão2 vira 1 corpo
    const esb2 = doc.features.find((f) => f.nome === "Esboço2") as FeatureEsboco;
    const corr = structuredClone(doc.features);
    const e2c = corr.find((f) => f.id === esb2.id) as FeatureEsboco;
    for (const q of e2c.pontos) if (q.id === "dkiymt5y" || q.id === "w607iojr") q.y = -1;
    const ate = corr.findIndex((f) => f.nome === "Extrusão2") + 1;
    const rc = regenerar(corr.slice(0, ate));
    verdade("TAMPA_JANELA corrigida: Extrusão2 = 1 corpo, sem aviso", corpos(rc) === 1 && !rc.avisos?.length);
    // volume: casca 11171,948 + gancho A + gancho B (0,0328 mm mais alto: + 1 · 10 · 0,0328)
    confere("TAMPA_JANELA corrigida: volume da Extrusão2", rc.volume, 11385.795 + 0.328, 1e-5);
    const rf = regenerar(corr);
    verdade("TAMPA_JANELA corrigida inteira (até Espelhar1): 1 corpo, sem aviso", corpos(rf) === 1 && !rf.avisos?.length);
    // mesmo volume da peça com folga + os dois ganchos (original e espelhado) 0,0328 mm mais altos
    confere("TAMPA_JANELA corrigida: volume final", rf.volume, 11799.615 + 2 * 0.328, 1e-5);
    // aviso de entidade minúscula: os 2 arcos de r ≈ 0,27 mm sem cota do Esboço2
    const miudas = entidadesMinusculas(esb2);
    verdade("TAMPA_JANELA: Esboço2 com 2 entidades minúsculas (arcos R 0,27 mm)", miudas.length === 2 && miudas.every((m) => /^arco R 0,27 mm$/.test(m.texto)));
    verdade("Esboço1 sem entidades minúsculas (R 1,5 e R 8)", entidadesMinusculas(doc.features[0] as FeatureEsboco).length === 0);
  }
  // plano novo a partir de face: origem fixa (projeção da origem); plano antigo segue o centro da face
  {
    const e1 = retangulo(40, 20, "XY", 10, 0), x1 = ext(e1, 10); // x −10…30, y −10…10, z 0…10
    const ref = face([e1, x1], [0, 0, 1], [10, 0, 10]);
    const novo = { ...(novaFeature("planoRef", 1) as any), ref1: ref, distancia: 5 } as Feature;
    const antigo = { ...novo, id: "planoAntigo", origemFixa: undefined } as Feature;
    const r = regenerar([e1, x1, novo, antigo]);
    const o = (id: string) => (r.referencias.find((x) => x.id === id) as { ref: { origem: number[] } }).ref.origem.map((v) => +v.toFixed(6));
    verdade("plano novo: origem fixa (0; 0; 15)", JSON.stringify(o(novo.id)) === "[0,0,15]");
    verdade("plano antigo: origem no centro da face (10; 0; 15)", JSON.stringify(o("planoAntigo")) === "[10,0,15]");
  }
}

if (falhas) {
  console.error(`\n${falhas} verificação(ões) falharam`);
  process.exit(1);
}
console.log("\nrecursos: tudo certo");
