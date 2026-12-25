// Teste da Asa guiada por curvas e da ponta arredondada (src/aerofolios/asaCurvas.ts, src/kernel/asa.ts) em Node:
// critérios da §7.4 de docs/funcional/aerofolios.md, leitura dos dois sentidos, recusas e avisos com o nome da
// curva, associatividade e tempo de reconstrução.
import opencascade from "replicad-opencascadejs";
import { DistanceQuery, makeVertex, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { areaComSinal } from "../src/aerofolios/curva";
import { contornoNaca, interpretarNaca } from "../src/aerofolios/naca";
import { perfilNaca } from "../src/aerofolios/perfil";
import { asaRetangular, converterModo, montarAsa, planta, pontaRedonda, usarPerfil, valoresDaPlanta } from "../src/aerofolios/asa";
import { asaPorCurvas, PASSO_ELIPSE, pontosDosTrechos } from "../src/aerofolios/asaCurvas";
import { esbocosAbsorvidos, novaFeature, novoEsboco, validarDocumento, type AssinaturaAresta, type Feature, type FeatureAsa, type FeatureEsboco, type FeatureFilete, type Vec3 } from "../src/model";
import * as op from "../src/esboco/operacoes";
import { referencial } from "../src/esboco/referencial";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { encadear, trechosDoEsboco } from "../src/kernel/varredura";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
const t0 = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number, esperado: number, tol: number) =>
  verdade(nome, Math.abs(v - esperado) <= tol, `${v.toFixed(4)} (esperado ${esperado.toFixed(4)} ± ${tol})`);
type R = ReturnType<typeof regenerar>;
const semErros = (nome: string, r: R) => verdade(`${nome}: sem erros nem avisos`, !r.erros.length && !r.avisos.length, [...r.erros, ...r.avisos].map((e) => e.mensagem).join(" | "));
const valida = (nome: string, s: Shape3D) => verdade(`${nome}: sólido válido, 1 corpo`, verificar(s).valida && s.solids.length === 1);

// ---------- esboços ----------
type P = [number, number];
type Plano = "XY" | "XZ" | "YZ";
/** pontos dados no mundo: planta = [z, x] no Superior (y do esboço = −Z); frente = [z, y] no Lateral (x do esboço = −Z) */
const noEsboco = (plano: Plano, [e, v]: P) => (plano === "XZ" ? { x: v, y: -e } : plano === "YZ" ? { x: -e, y: v } : { x: v, y: e });
let ne = 0;
function curva(plano: Plano, tipo: "spline" | "linhas", pts: P[]): FeatureEsboco {
  const esb = novoEsboco(++ne, { tipo: "plano", plano, deslocamento: 0 });
  const ids = pts.map((q) => op.ponto(esb, noEsboco(plano, q)));
  if (tipo === "spline") op.spline(esb, ids);
  else ids.slice(1).forEach((b, i) => op.linha(esb, ids[i], b));
  return esb;
}
const ref = (e: FeatureEsboco) => ({ tipo: "esboco" as const, id: e.id });
function asa(c: { ataque?: FeatureEsboco; fuga?: FeatureEsboco; diedro?: FeatureEsboco }, geral: Partial<FeatureAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), guiada: true, ...geral } as FeatureAsa;
  asaRetangular(f, perfilNaca("2412"));
  if (c.ataque) f.curvaAtaque = ref(c.ataque);
  if (c.fuga) f.curvaFuga = ref(c.fuga);
  if (c.diedro) f.curvaDiedro = ref(c.diedro);
  return f;
}
const pontos = (e: FeatureEsboco) => pontosDosTrechos(encadear(trechosDoEsboco(e, referencial(e.suporte), PASSO_ELIPSE), null).trechos);
const areaNaca = (d: string) => Math.abs(areaComSinal(contornoNaca(interpretarNaca(d), "aberto", 4001)));
/** maior distância dos pontos da curva ao sólido, longe da ponta cortada (z ≤ zMax) */
function afastamento(s: Shape3D, pts: Vec3[], zMax: number) {
  const q = new DistanceQuery(s), l = pts.filter((p) => Math.abs(p[2]) <= zMax);
  const passo = Math.max(1, Math.floor(l.length / 25));
  let pior = 0;
  for (let i = 0; i < l.length; i += passo) pior = Math.max(pior, q.distanceTo(makeVertex(l[i])));
  q.delete();
  return pior;
}
const elipse = (n: number, f: (c: number) => number, b = 500, c0 = 200): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (Math.PI / 2) * (i / n);
    return [b * Math.sin(t), f(c0 * Math.cos(t))];
  });

// ---------- elíptica por spline ----------
const ataque = curva("XZ", "spline", elipse(24, (c) => 100 - c / 2)), fuga = curva("XZ", "spline", elipse(24, (c) => 100 + c / 2));
{
  const w = asa({ ataque, fuga }, { fugaMinima: 0 });
  const r = regenerar([ataque, fuga, w]);
  semErros("elíptica por spline", r);
  const s = pecaAtual()!, teorico = 2 * areaNaca("2412") * 200 ** 2 * (2 / 3) * 500;
  valida("elíptica", s);
  perto("elíptica: volume (% do teórico)", 100 * (volumeFino(s) / teorico - 1), 0, 0.2);
  const g = r.asas![w.id];
  verdade("estações entre 8 e 60, desvio ≤ 0,05 mm", g.estacoes.length >= 8 && g.estacoes.length <= 60 && g.desvio <= 0.05, `(${g.estacoes.length} estações, ${g.desvio.toFixed(4)} mm)`);
  const zf = g.estacoes.at(-1)!.z;
  perto("  a ponta chega ao fim das curvas", zf, 500, 1);
  verdade("bordo de ataque sobre a curva (< 0,05 mm)", afastamento(s, pontos(ataque), zf) < 0.05, afastamento(s, pontos(ataque), zf).toFixed(4));
  verdade("bordo de fuga sobre a curva (< 0,05 mm)", afastamento(s, pontos(fuga), zf) < 0.05, afastamento(s, pontos(fuga), zf).toFixed(4));
  const v = valoresDaPlanta(g.estacoes);
  perto("S = π·a·b (÷ teórico)", v.area / ((Math.PI * 500 * 200) / 2), 1, 0.002);
  perto("c̄ = 8·c₀/3π", v.cordaMedia, (8 * 200) / (3 * Math.PI), 0.3);
  const nomes = r.topologia!.faces.map((f) => f.nome);
  verdade("todas as faces com nome, sem repetir", nomes.every(Boolean) && new Set(nomes).size === nomes.length, `(${nomes.length} faces)`);
  // tempo: meia volta de medidas, a do meio
  const ts = [1, 2, 3].map(() => {
    const t = performance.now(), q = regenerar([ataque, fuga, w]);
    return { t: performance.now() - t, rec: q.tempos.at(-1)!.ms, ...q.etapas! };
  }).sort((a, b) => a.t - b.t)[1];
  verdade("tempo da asa por curvas, inteira", ts.t < 20000, `${ts.t.toFixed(0)} ms (recurso ${ts.rec.toFixed(0)}, malha ${ts.malha.toFixed(0)}, topologia ${ts.topologia.toFixed(0)})`);
}

// ---------- elipse do próprio esboço, desenhada para +Z ou −Z ----------
{
  const arco = (sinal: 1 | -1) => {
    const e = novoEsboco(++ne, { tipo: "plano", plano: "XZ", deslocamento: 0 });
    const c = op.ponto(e, { x: 100, y: 0 });
    const [ini, fim] = [{ x: 0, y: 0 }, { x: 100, y: -500 * sinal }];
    op.arcoElipse(e, c, { x: 100, y: -500 * sinal }, 100, ...((sinal > 0 ? [ini, fim] : [fim, ini]) as [typeof ini, typeof ini]));
    return e;
  };
  const reta = curva("XZ", "linhas", [[-500, 200], [500, 200]]);
  for (const sinal of [1, -1] as const) {
    const e = arco(sinal), w = asa({ ataque: e, fuga: reta }, { inteira: false });
    const r = regenerar([e, reta, w]);
    semErros(`arco de elipse no lado ${sinal > 0 ? "+Z" : "−Z"}, meia asa`, r);
    const s = pecaAtual()!, [a, b] = s.boundingBox.bounds;
    verdade("  a meia asa sai no lado da curva", sinal > 0 ? a[2] > -0.01 && b[2] > 499 : b[2] < 0.01 && a[2] < -499, `z ${a[2].toFixed(1)} a ${b[2].toFixed(1)}`);
    verdade("  sobre a curva (< 0,05 mm)", afastamento(s, pontos(e), 500) < 0.05, afastamento(s, pontos(e), 500).toFixed(4));
    valida("  meia asa", s);
  }
}

// ---------- diedro curvo e anedro, com perfis 4415 → 0009 ----------
{
  const a = curva("XZ", "spline", [[0, 0], [200, 12], [400, 45], [600, 110]]), f = curva("XZ", "linhas", [[0, 220], [300, 215], [600, 200]]);
  for (const [nome, h] of [["diedro curvo", 90], ["anedro", -90]] as const) {
    const d = curva("YZ", "spline", [[0, 0], [200, 0.08 * h], [400, 0.4 * h], [600, h]]);
    const w = asa({ ataque: a, fuga: f, diedro: d });
    usarPerfil(w, 0, perfilNaca("4415"));
    usarPerfil(w, 1, perfilNaca("0009"));
    w.estacoes[1].torcao = -3;
    w.estacoes[0].eixoTorcao = 0;
    w.estacoes[1].eixoTorcao = 100;
    const r = regenerar([a, f, d, w]);
    semErros(`${nome}, 4415 → 0009, torção −3°`, r);
    const s = pecaAtual()!;
    valida(nome, s);
    const g = r.asas![w.id];
    perto("  altura da ponta", g.estacoes.at(-1)!.y, h, 1e-3);
    // o eixo da torção anda junto com a torção: metade da envergadura = 50 % da corda
    const lida = asaPorCurvas(w, { ataque: pontos(a), fuga: pontos(f), diedro: pontos(d) });
    verdade("  eixo da torção interpolado na envergadura", lida.estacoes.every((e) => Math.abs(e.eixoTorcao - e.z / 6) < 1e-6 && Math.abs(e.torcao + e.z / 200) < 1e-6));
    verdade("  canto da linha de fuga tem estação", g.estacoes.some((e) => Math.abs(e.z - 300) < 1e-6));
  }
  // sem torção: ataque no espaço = planta + diedro
  const d = curva("YZ", "spline", [[0, 0], [200, 7], [400, 36], [600, 90]]);
  const w = asa({ ataque: a, fuga: f, diedro: d });
  regenerar([a, f, d, w]);
  const s = pecaAtual()!, pa = pontos(a), pd = pontos(d);
  const altura = (z: number) => {
    const i = Math.max(1, pd.findIndex((q) => q[2] >= z));
    return pd[i - 1][1] + ((pd[i][1] - pd[i - 1][1]) * (z - pd[i - 1][2])) / (pd[i][2] - pd[i - 1][2]);
  };
  const af = afastamento(s, pa.map((q): Vec3 => [q[0], altura(q[2]), q[2]]), 600);
  verdade("ataque com diedro curvo a menos de 0,05 mm das duas curvas", af < 0.05, af.toFixed(4));
  // perfil do meio: média das coordenadas
  const g = asaPorCurvas({ ...w, estacoes: w.estacoes }, { ataque: pa, fuga: pontos(f) });
  verdade("a interpolação dá 61 pontos por lado em toda estação", g.estacoes.every((e) => e.extradorso.length === w.perfis[0].extradorso.length));
  const x = asa({ ataque: a, fuga: f });
  usarPerfil(x, 0, perfilNaca("4415"));
  usarPerfil(x, 1, perfilNaca("0009"));
  const gx = asaPorCurvas(x, { ataque: pa, fuga: pontos(f) }).estacoes, m = gx[Math.floor(gx.length / 2)], t = m.z / 600;
  const [p4, p0] = [perfilNaca("4415"), perfilNaca("0009")];
  perto("  perfil do meio é a mistura linear", m.extradorso[30][1], p4.extradorso[30][1] * (1 - t) + p0.extradorso[30][1] * t, 1e-9);
}

// ---------- combinações, envergadura e associatividade ----------
{
  const a = curva("XZ", "linhas", [[0, 0], [600, 60]]), f = curva("XZ", "linhas", [[0, 200], [600, 200]]);
  const soAtaque = asa({ ataque: a });
  soAtaque.estacoes[1].corda = 100;
  let r = regenerar([a, soAtaque]);
  semErros("só o bordo de ataque (corda da tabela)", r);
  perto("  corda da ponta", r.asas![soAtaque.id].estacoes.at(-1)!.corda, 100, 1e-9);
  verdade("  linhas retas ficam com 8 estações", r.asas![soAtaque.id].estacoes.length === 8);
  const soFuga = asa({ fuga: f });
  r = regenerar([f, soFuga]);
  semErros("só o bordo de fuga", r);
  const d = curva("YZ", "spline", [[0, 0], [300, 20], [600, 80]]);
  const soDiedro = asa({ diedro: d });
  soDiedro.estacoes[1].recuo = 30;
  r = regenerar([d, soDiedro]);
  semErros("só a linha de diedro", r);
  perto("  recuo da tabela na ponta", r.asas![soDiedro.id].estacoes.at(-1)!.x, 30, 1e-9);

  const w = asa({ ataque: a, fuga: f }, { envergaduraMax: 400 });
  r = regenerar([a, f, w]);
  semErros("envergadura máxima digitada (400)", r);
  perto("  ponta em 400", r.asas![w.id].estacoes.at(-1)!.z, 400, 1e-9);
  w.envergaduraMax = 900;
  r = regenerar([a, f, w]);
  perto("  valor maior que as curvas: vale o fim delas", r.asas![w.id].estacoes.at(-1)!.z, 600, 1e-6);
  // estação do meio da tabela no lugar digitado
  w.estacoes.splice(1, 0, { ...w.estacoes[0], id: 9, posicao: 250, torcao: -2 });
  r = regenerar([a, f, w]);
  const comNome = r.topologia!.faces.map((x) => x.nome?.split(":")[1]);
  verdade("estação do meio da tabela vira estação da asa", r.asas![w.id].estacoes.some((e) => Math.abs(e.z - 250) < 1e-9) && comNome.includes("extradorso9"));

  // associativo: mover o fim do bordo de ataque muda a asa
  w.estacoes.splice(1, 1);
  const p = a.pontos.at(-1)!;
  p.x = 120;
  p.y = -700;
  r = regenerar([a, f, w]);
  verdade("curvas de tamanhos diferentes: aviso com o nome", r.avisos.some((x) => x.mensagem.includes("Bordo de fuga")), r.avisos.map((x) => x.mensagem).join(" | "));
  perto("curva mudada no esboço: o ataque da ponta acompanha", r.asas![w.id].estacoes.at(-1)!.x, (120 * 600) / 700, 1e-6);

  // curva apagada: aviso com o nome e a asa continua
  p.x = 60;
  p.y = -600;
  r = regenerar([a, w]);
  verdade("bordo de fuga apagado: aviso diz qual, sem erro", !r.erros.length && r.avisos.some((x) => x.id === w.id && x.mensagem.startsWith("Bordo de fuga: a curva não foi encontrada")), r.avisos.map((x) => x.mensagem).join(" | "));
  valida("  a asa segue com a corda da tabela", pecaAtual()!);
  r = regenerar([w]);
  verdade("as duas apagadas: um aviso para cada, asa da tabela", !r.erros.length && r.avisos.length === 2 && !!pecaAtual(), r.avisos.map((x) => x.mensagem.split(":")[0]).join(", "));
  verdade("os esboços ficam aninhados no recurso", esbocosAbsorvidos(w).join() === [a.id, f.id].join());
  const lido = validarDocumento(JSON.parse(JSON.stringify({ formato: "wjcad", versao: 3, nome: "x", material: "abs", features: [a, f, w] })));
  verdade("salvar e abrir mantém as curvas", JSON.stringify(lido.features[2]) === JSON.stringify(w));
  const antigo = novaFeature("asa", 1) as Partial<FeatureAsa>;
  delete antigo.guiada;
  delete antigo.envergaduraMax;
  const novo = validarDocumento({ formato: "wjcad", versao: 3, nome: "x", material: "abs", features: [antigo as Feature] } as never).features[0] as FeatureAsa;
  verdade("asa salva antes das curvas abre pela tabela", novo.guiada === false && novo.envergaduraMax === 0);
}

// ---------- mm ↔ graus sem mudar a forma ----------
{
  const f = novaFeature("asa", 1) as FeatureAsa;
  f.estacoes[1].altura = 45;
  const antes = planta(f);
  const igual = () => planta(f).every((q, i) => Math.abs(q.x - antes[i].x) < 1e-2 && Math.abs(q.y - antes[i].y) < 1e-2);
  converterModo(f, "modoEnflechamento", "angulo");
  converterModo(f, "modoDiedro", "angulo");
  verdade("trocar mm por graus mantém a planta", f.modoDiedro === "angulo" && f.estacoes[1].diedro > 5 && igual());
  converterModo(f, "modoEnflechamento", "recuo");
  converterModo(f, "modoDiedro", "altura");
  verdade("e de volta", f.modoEnflechamento === "recuo" && igual());
}

// ---------- recusas ----------
{
  const bom = curva("XZ", "linhas", [[0, 200], [600, 200]]);
  const recusa = (nome: string, c: Parameters<typeof asa>[0], geral: Partial<FeatureAsa>, ...trechos: string[]) => {
    const r = regenerar([...Object.values(c), asa(c, geral)]);
    const msg = r.erros.map((e) => e.mensagem).join(" | ");
    verdade(`recusa: ${nome}`, trechos.every((t) => msg.includes(t)), `→ "${msg}"`);
  };
  recusa("bordos trocados", { ataque: bom, fuga: curva("XZ", "linhas", [[0, 0], [600, 0]]) }, {}, "na frente do bordo de ataque");
  recusa("curva que volta", { ataque: curva("XZ", "spline", [[0, 0], [600, 20], [300, 60]]), fuga: bom }, {}, "Bordo de ataque", "volta para trás");
  recusa("asa inteira que não começa no centro", { ataque: curva("XZ", "linhas", [[40, 0], [600, 20]]), fuga: bom }, {}, "Bordo de ataque", "40 mm do centro");
  recusa("plano errado", { diedro: curva("XY", "linhas", [[0, 0], [600, 20]]) }, {}, "Linha de diedro", "não avança na envergadura", "Lateral");
  recusa("bordos que se cruzam no meio", { ataque: curva("XZ", "linhas", [[0, 0], [300, 201], [600, 0]]), fuga: bom }, {}, "se cruzam");
  const y = curva("XZ", "linhas", [[0, 0], [600, 20]]);
  op.linha(y, y.pontos[1].id, op.ponto(y, { x: 40, y: -700 }));
  op.linha(y, y.pontos[1].id, op.ponto(y, { x: 80, y: -650 }));
  recusa("curva que ramifica", { ataque: y, fuga: bom }, {}, "Bordo de ataque", "ramifica");
  const meia = asa({ ataque: curva("XZ", "linhas", [[40, 0], [600, 20]]), fuga: bom }, { inteira: false });
  const r = regenerar([...[meia.curvaAtaque!, meia.curvaFuga!].map(() => bom).slice(0, 1), meia]);
  verdade("esboço que falta na lista não derruba a meia asa", !r.erros.length);
}

// ---------- deriva por curvas ----------
{
  const a = curva("XY", "spline", [[0, 0], [100, 30], [200, 90]]), f = curva("XY", "linhas", [[0, 150], [200, 150]]);
  const w = asa({ ataque: a, fuga: f }, { vertical: true, inteira: false });
  usarPerfil(w, 0, perfilNaca("0009"));
  usarPerfil(w, 1, perfilNaca("0009"));
  const r = regenerar([a, f, w]);
  semErros("deriva por curvas no Frontal", r);
  const [lo, hi] = pecaAtual()!.boundingBox.bounds;
  verdade("  sobe em Y até 200", Math.abs(lo[1]) < 0.01 && Math.abs(hi[1] - 200) < 0.01);
}

// ---------- ponta arredondada ----------
{
  const volumeDaPonta = (f: FeatureAsa) => pontaRedonda(montarAsa(f), f);
  for (const [nome, geral, naca] of [
    ["regrada, inteira", {}, "2412"], ["fuga original fechada", { fugaMinima: 0 }, "4415"], ["suave, inteira", { transicao: "suave" }, "2412"],
    ["deriva", { vertical: true, inteira: false }, "0009"], ["regrada com torção e incidência", { incidencia: 3 }, "4415"],
  ] as [string, Partial<FeatureAsa>, string][]) {
    const f = { ...(novaFeature("asa", 1) as FeatureAsa), ...geral };
    f.estacoes[1].altura = 40;
    if (nome.includes("torção")) f.estacoes[1].torcao = -5;
    [0, 1].forEach((i) => usarPerfil(f, i, perfilNaca(naca)));
    regenerar([f]);
    const reta = volumeFino(pecaAtual()!, 1e-5), [l0, h0] = pecaAtual()!.boundingBox.bounds;
    const g = { ...f, ponta: "arredondada" as const }, r = regenerar([g]), s = pecaAtual()!;
    semErros(`ponta arredondada (${nome})`, r);
    valida("  arredondada", s);
    const pr = volumeDaPonta(f), n = f.inteira ? 2 : 1, k = f.vertical ? 1 : 2, [l1, h1] = s.boundingBox.bounds;
    perto("  volume das pontas (÷ meia elipse)", (volumeFino(s, 1e-5) - reta) / (n * pr.volume), 1, 0.005);
    perto("  avanço = meia espessura da ponta", h1[k] - h0[k], pr.avanco, 0.05);
    if (n === 2) perto("  igual no outro lado", l0[k] - l1[k], pr.avanco, 0.05);
    const nomes = r.topologia!.faces.map((x) => x.nome);
    verdade("  faces com nome", nomes.every(Boolean) && new Set(nomes).size === nomes.length, nomes.map((x) => x?.split(":")[1]).join(" "));
  }
  // com curvas, e filete na emenda da raiz de uma meia asa continua ao editar
  const w = asa({ ataque, fuga }, { ponta: "arredondada" });
  const r = regenerar([ataque, fuga, w]);
  semErros("elíptica por curvas com ponta arredondada", r);
  valida("  elíptica arredondada", pecaAtual()!);
}

// ---------- filete na asa por curvas resiste à edição ----------
{
  const a = curva("XZ", "spline", [[0, 0], [300, 15], [600, 60]]), f = curva("XZ", "linhas", [[0, 200], [600, 180]]);
  const w = asa({ ataque: a, fuga: f }, { fugaMinima: 1.5 });
  const r0 = regenerar([a, f, w]);
  const achar = (r: R) => r.topologia!.arestas.find((x) => x.nome?.includes(`${w.id}:extradorso2`) && x.nome.includes(`${w.id}:ponta`))!;
  const fil = { ...(novaFeature("filete", 1) as FeatureFilete), raio: 0.5, itens: [{ tipo: "aresta", ass: structuredClone(achar(r0)) as AssinaturaAresta }] } as FeatureFilete;
  const feats: Feature[] = [a, f, w, fil];
  semErros("filete na ponta da asa por curvas", regenerar(feats));
  const q = a.pontos.at(-1)!;
  q.x = 90;
  const so = regenerar([a, f, w]), r = regenerar(feats);
  semErros("filete depois de mudar a curva", r);
  const g = (fil.itens[0] as { ass: AssinaturaAresta }).ass;
  verdade("  na mesma aresta", r.topologia!.faces.length > so.topologia!.faces.length && Math.hypot(...g.meio.map((v, k) => v - achar(so).meio[k])) < 1e-6);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : `\nTudo certo (${((performance.now() - t0) / 1000).toFixed(0)} s).`);
if (falhas) process.exit(1);
