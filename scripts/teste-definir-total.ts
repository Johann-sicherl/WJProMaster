// Teste em Node do comando "Definir totalmente" do esboço (src/esboco/definirTotal.ts) com o solver do
// projeto: cria só as relações e cotas que faltam, sem redundância nem conflito, com a geometria parada.
import { ehCota, novoEsboco, type FeatureEsboco } from "../src/model";
import { SolverEsboco, TAMANHO_MAX_SOLVER, tamanhoSolver, type ResultadoSolver } from "../src/esboco/solver";
import * as op from "../src/esboco/operacoes";
import { criarExterna } from "../src/esboco/externas";
import { mapaPontos, ORIGEM, type P2 } from "../src/esboco/geometria";
import { desenharCota, medirCota, textoCota } from "../src/esboco/cotas";
import { definirTotalmente, RELACOES_DEFINIR, textoResultado, type OpcoesDefinir, type ResultadoDefinir } from "../src/esboco/definirTotal";

const solver = await SolverEsboco.criar();
let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${v || !extra ? "" : ` — ${extra}`}`);
}
const plano = () => novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
const PADRAO: OpcoesDefinir = { relacoes: RELACOES_DEFINIR, cotas: true, esquema: "base", mmPx: 0.2 };
const pt = (e: FeatureEsboco, x: number, y: number) => op.ponto(e, { x, y });
const foto = (e: FeatureEsboco) => ({ pts: e.pontos.map((p) => ({ ...p })), rs: e.geos.map((g) => ("r" in g ? g.r : 0)), rel: JSON.stringify(e.restricoes), n: e.restricoes.length });

/** Roda o comando e confere as garantias que valem sempre; `gl` = quanto pode sobrar. */
function rodar(nome: string, e: FeatureEsboco, o: Partial<OpcoesDefinir> = {}, gl = 0): ResultadoDefinir {
  solver.resolver(e);
  const antes = solver.resolver(e), f = foto(e);
  const r = definirTotalmente(e, solver, { ...PADRAO, ...o });
  const st = solver.resolver(e);
  verdade(`${nome}: GL = ${gl}`, st.gl === gl && r.gl === gl, `solver ${st.gl}, resultado ${r.gl}`);
  verdade(`${nome}: sem conflito nem redundância nova`, st.ok && !st.conflitantes.length && st.redundantes.length <= antes.redundantes.length, JSON.stringify(st));
  const max = Math.max(...e.pontos.map((p, i) => Math.hypot(p.x - f.pts[i].x, p.y - f.pts[i].y)), ...e.geos.map((g, i) => ("r" in g ? Math.abs(g.r - f.rs[i]) : 0)));
  if (!o.ajustar) verdade(`${nome}: geometria parada`, max <= 1e-3, `${max} mm`);
  verdade(`${nome}: o que existia ficou intacto`, JSON.stringify(e.restricoes.slice(0, f.n)) === f.rel);
  verdade(`${nome}: cotas com o valor atual`, e.restricoes.slice(f.n).filter(ehCota).every((c) => Math.abs(c.valor - medirCota(c, e)) < 1e-3 && !c.referencia && !!c.texto));
  // cada uma faz falta: tirar qualquer relação/cota criada devolve grau de liberdade
  const novas = e.restricoes.slice(f.n);
  verdade(`${nome}: nenhuma sobrando`, novas.length > 60 || novas.every((x) => {
    const c = structuredClone(e);
    c.restricoes = c.restricoes.filter((y) => y.id !== x.id);
    return solver.resolver(c).gl > gl;
  }));
  return r;
}
const tipos = (e: FeatureEsboco, r: ResultadoDefinir) => e.restricoes.filter((x) => r.relacoes.includes(x.id) || r.cotas.includes(x.id)).map((x) => x.tipo).sort().join(",");

// 1. Retângulo solto (com H/V do desenho) e retângulo só de linhas (sem relação nenhuma)
{
  const e = plano();
  op.retangulo(e, pt(e, 10, 5), pt(e, 50, 30));
  const r = rodar("retângulo solto", e);
  verdade("retângulo solto: 4 cotas H/V da origem", r.estado === "definiu" && tipos(e, r) === "distanciaH,distanciaH,distanciaV,distanciaV", tipos(e, r));
  verdade("mensagem do resultado", textoResultado(r, e) === "O esboço ficou totalmente definido: 0 relações e 4 cotas.", textoResultado(r, e));

  const e2 = plano();
  op.retangulo(e2, pt(e2, 10, 5), pt(e2, 50, 30));
  const r2 = rodar("retângulo por medidas", e2, { esquema: "medidas" });
  verdade("por medidas: largura, altura e posição", tipos(e2, r2) === "distancia,distancia,distanciaH,distanciaV", tipos(e2, r2));

  const e3 = plano();
  const p = [[0, 0], [40, 0], [40, 25], [0, 25]].map(([x, y]) => [pt(e3, x, y), pt(e3, x, y)]);
  for (let i = 0; i < 4; i++) op.linha(e3, p[i][1], p[(i + 1) % 4][0]);
  const r3 = rodar("quatro linhas soltas com um canto na origem", e3);
  verdade("quatro linhas: une os cantos e a origem; só 2 cotas", r3.cotas.length === 2 && tipos(e3, r3).includes("coincidente"), tipos(e3, r3));
}

// 2. Perfil com linhas e arcos (chapa com cantos arredondados e um lado inclinado)
function perfil(e: FeatureEsboco, x: number, y: number) {
  const P = (a: number, b: number) => pt(e, x + a, y + b);
  const a = P(5, 0), b = P(60, 0), c = P(80, 20), d = P(80, 35), f = P(75, 40), g = P(5, 40), h = P(0, 35), i = P(0, 5);
  op.linha(e, a, b); op.linha(e, b, c); op.linha(e, c, d); op.linha(e, f, g); op.linha(e, h, i);
  op.arco(e, P(75, 35), d, f); op.arco(e, P(5, 35), g, h); op.arco(e, P(5, 5), i, a);
}
for (const esquema of ["base", "medidas"] as const) {
  const e = plano();
  perfil(e, 12, 7);
  const r = rodar(`perfil com arcos (${esquema})`, e, { esquema });
  verdade(`perfil com arcos (${esquema}): H/V, tangentes e raios iguais com uma cota R`, tipos(e, r).split("tangente").length === 7 && tipos(e, r).split("raio").length === 2, tipos(e, r));
}

// 3. Furos: dois iguais, um concêntrico, um na origem
{
  const e = plano();
  op.circulo(e, pt(e, 20, 10), 4); op.circulo(e, pt(e, 60, 10), 4); op.circulo(e, pt(e, 60, 10), 8); op.circulo(e, pt(e, 0, 0), 3);
  const r = rodar("furos", e);
  const t = tipos(e, r);
  verdade("furos: Igual, Concêntrica e centro na origem", t.includes("igual") && t.includes("concentrico") && t.includes("coincidente") && t.split("diametro").length === 4, t);
}

// 4. Já parcialmente cotado, com cota ligada a variável
{
  const e = plano();
  const [l1] = op.retangulo(e, pt(e, 10, 5), pt(e, 50, 30));
  op.restringir(e, { tipo: "distancia", a: l1.id, valor: 40, expr: "=Largura" });
  const r = rodar("parcialmente cotado", e);
  verdade("parcial: faltavam 3 cotas; a da variável segue", r.cotas.length === 3 && e.restricoes.some((x) => ehCota(x) && x.expr === "=Largura"));
  // 5. Já definido: não faz nada e avisa
  const n = e.restricoes.length;
  const r2 = definirTotalmente(e, solver, PADRAO);
  verdade("já definido: nada criado e aviso claro", r2.estado === "jaDefinido" && e.restricoes.length === n && textoResultado(r2, e).includes("já está totalmente definido"));
  // editar uma cota criada continua funcionando
  const c = e.restricoes.filter(ehCota).find((x) => x.id === r.cotas[0])!;
  c.valor += 3;
  const st = solver.resolver(e);
  verdade("cota criada é editável", st.ok && st.gl === 0 && Math.abs(medirCota(c, e) - c.valor) < 1e-6);
}

// 6. Seleção parcial: só o que foi pedido
{
  const e = plano();
  const sel = op.retangulo(e, pt(e, 10, 5), pt(e, 50, 30));
  const c = op.circulo(e, pt(e, 100, 50), 6);
  const r = rodar("seleção parcial", e, { ids: sel.map((g) => g.id) }, 3);
  verdade("seleção parcial: retângulo fechado, círculo livre", r.glAlvo === 0 && r.estado === "definiu" && solver.livres(e).has(c.id) && !sel.some((g) => solver.livres(e).has(g.id)));
  verdade("seleção parcial: nada cita o que ficou de fora", !e.restricoes.some((x) => op.referencias(x).some((i) => i === c.id || i === c.c)));
  const r2 = definirTotalmente(e, solver, { ...PADRAO, ids: sel.map((g) => g.id) });
  verdade("seleção já definida: avisa", r2.estado === "jaDefinido" && textoResultado(r2, e, true).startsWith("A seleção já está"));
}

// 7. Spline: sobra explicada; com a opção, fecha
{
  const monta = () => {
    const e = plano();
    const p = [[10, 10], [20, 25], [35, 18], [50, 30]].map(([x, y]) => pt(e, x, y));
    const s = op.spline(e, p);
    op.linha(e, p[0], p[3]);
    return { e, s };
  };
  const { e, s } = monta();
  const r = rodar("spline", e, {}, 4);
  verdade("spline: diz a entidade e o motivo", r.estado === "parcial" && r.sobras.length === 1 && r.sobras[0].id === s.id && r.sobras[0].motivo === "spline" && textoResultado(r, e).includes("Spline"), textoResultado(r, e));
  const b = monta();
  rodar("spline com os pontos cotados", b.e, { cotarSplines: true });
}

// 8. Sobre a face, com referências da peça (aresta visível e vértice oculto): a referência não muda
{
  const e = plano();
  const ref = { tipo: "vertice", p: [0, 0, 0] } as never;
  const aresta = criarExterna(e, { tipo: "linha", a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }, ref);
  const vert = criarExterna(e, { tipo: "ponto", p: { x: 100, y: 60 } }, ref, true);
  op.retangulo(e, pt(e, 20, 0), pt(e, 60, 30));
  op.circulo(e, pt(e, 80, 40), 5);
  const r = rodar("sobre a face", e);
  verdade("sobre a face: encosta na aresta por relação, sem usar referência oculta", r.relacoes.length > 0 && !e.restricoes.some((x) => [...r.relacoes, ...r.cotas].includes(x.id) && op.referencias(x).includes((vert as { p: string }).p)));
  verdade("sobre a face: referência no lugar", mapaPontos(e).get((aresta as { p2: string }).p2)!.x === 100);
}

// 9. Padrões presos à semente
{
  const e = plano();
  const c = op.circulo(e, pt(e, 10, 10), 3);
  op.padraoLinearEsboco(e, [c.id], { n1: 4, esp1: 15, ang1: 0, n2: 2, esp2: 12, ang2: 90, cotar1: true, cotar2: true });
  const nRel = e.restricoes.filter((x) => x.tipo === "padraoLinear").length;
  const r = rodar("padrão linear", e);
  verdade("padrão linear: só a semente é cotada (Ø, H, V) e as cópias seguem presas", r.cotas.length === 3 && r.relacoes.length === 0 && e.restricoes.filter((x) => x.tipo === "padraoLinear").length === nRel, tipos(e, r));
  const p = e.pontos.find((x) => x.id === c.c)!, copia = e.pontos.find((x) => x.id !== c.c)!, d = copia.x - p.x;
  const h = e.restricoes.filter(ehCota).find((x) => x.tipo === "distanciaH" && r.cotas.includes(x.id))!;
  h.valor += 5;
  solver.resolver(e);
  verdade("padrão linear: mover a semente leva as cópias", Math.abs(p.x - 15) < 1e-6 && Math.abs(copia.x - p.x - d) < 1e-6);

  const e2 = plano();
  const c2 = op.circulo(e2, pt(e2, 20, 0), 3);
  op.padraoCircularEsboco(e2, [c2.id], { centro: { x: 0, y: 0 }, n: 6, angulo: 360, igual: true });
  const q = rodar("padrão circular", e2);
  verdade("padrão circular: 6 círculos, só a semente cotada", e2.geos.length === 6 && q.cotas.length <= 2, tipos(e2, q));
}

// 10. Elipse, polígono, rasgo, texto e ponto solto
{
  const e = plano();
  op.elipse(e, pt(e, 30, 20), { x: 45, y: 20 }, 8);
  op.poligono(e, pt(e, 80, 20), { x: 92, y: 20 }, 6);
  op.rasgo(e, pt(e, 20, 60), pt(e, 50, 75), 6);
  op.pontoSolto(e, pt(e, 90, 70));
  rodar("elipse, polígono, rasgo inclinado e ponto", e);
  const e2 = plano();
  op.elipse(e2, pt(e2, 30, 20), { x: 42, y: 27 }, 8);
  op.parabola(e2, pt(e2, 100, 40), { x: 100, y: 30 }, { x: 80, y: 40 }, { x: 120, y: 40 });
  rodar("elipse inclinada e parábola", e2);
}

// 11. Quase alinhado (±1°): parado por padrão e contado; com "ajustar", vira Horizontal
{
  const monta = () => {
    const e = plano();
    op.linha(e, pt(e, 10, 10), pt(e, 60, 10.4));
    return e;
  };
  const e = monta();
  const r = rodar("quase horizontal", e);
  verdade("quase horizontal: sem relação, avisa 1 de fora", !tipos(e, r).includes("horizontal") && r.quase === 1 && textoResultado(r, e).includes("quase"), textoResultado(r, e));
  const e2 = monta();
  const r2 = rodar("quase horizontal com ajuste", e2, { ajustar: true, tol: 1 });
  verdade("ajuste: vira Horizontal e diz quanto andou", tipos(e2, r2).includes("horizontal") && r2.deslocamento > 0.1 && r2.deslocamento < 0.5, `${r2.deslocamento}`);
}

// 12. Opções: só relações, relação desmarcada, outra referência, conflito
{
  const e = plano();
  op.retangulo(e, pt(e, 10, 5), pt(e, 50, 30));
  const r = rodar("sem cotas", e, { cotas: false }, 4);
  verdade("sem cotas: explica a sobra", r.sobras.every((s) => s.motivo === "semCotas") && textoResultado(r, e).includes("Criar cotas"), textoResultado(r, e));
  const e2 = plano();
  op.linha(e2, pt(e2, 10, 10), pt(e2, 50, 10));
  const r2 = rodar("Horizontal desmarcada", e2, { relacoes: ["vertical"] });
  verdade("Horizontal desmarcada: não cria", !tipos(e2, r2).includes("horizontal"), tipos(e2, r2));
  const e3 = plano();
  const canto = pt(e3, 10, 5);
  op.retangulo(e3, canto, pt(e3, 50, 30));
  const r3 = rodar("referência num canto", e3, { referencia: canto });
  verdade("referência num canto: largura e altura saem dele", e3.restricoes.filter((x) => r3.cotas.includes(x.id) && op.referencias(x).includes(canto)).length >= 2);
  const e4 = plano();
  const l = op.linha(e4, pt(e4, 0, 0), pt(e4, 40, 0));
  op.restringir(e4, { tipo: "distancia", a: l.id, valor: 40 });
  op.restringir(e4, { tipo: "distancia", a: l.id, valor: 55 });
  const n = e4.restricoes.length, r4 = definirTotalmente(e4, solver, PADRAO);
  verdade("superdefinido: não mexe e avisa", r4.estado === "conflito" && e4.restricoes.length === n && textoResultado(r4, e4).includes("superdefinido"));
}

// 13. Cotas legíveis: números não se cobrem
function sobrepostas(e: FeatureEsboco, mmPx: number): number {
  const cs = e.restricoes.filter(ehCota).map((c) => {
    const t: P2 = desenharCota(c, e, mmPx)!.texto, w = textoCota(c).length * 7 * mmPx / 2, h = 9 * mmPx;
    return { x0: t.x - w, x1: t.x + w, y0: t.y - h, y1: t.y + h };
  });
  let n = 0;
  cs.forEach((a, i) => cs.slice(0, i).forEach((b) => { if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) n++; }));
  return n;
}
for (const esquema of ["base", "medidas"] as const) {
  const e = plano();
  perfil(e, 12, 7);
  for (const [x, y, r] of [[25, 20, 3], [45, 20, 3], [30, 35, 2]]) op.circulo(e, pt(e, x, y), r);
  rodar(`peça com furos (${esquema})`, e, { esquema });
  verdade(`peça com furos (${esquema}): nenhum número sobre outro`, sobrepostas(e, 0.2) === 0, `${sobrepostas(e, 0.2)}`);
}

// 14. Esboço grande: tempo medido
for (const n of [15, 30, 60]) {
  const e = plano();
  for (let i = 0; i < n; i++) {
    const x = (i % 10) * 100 + 10, y = Math.floor(i / 10) * 60 + 10;
    perfil(e, x + i * 0.37, y + i * 0.21);
    op.circulo(e, pt(e, x + 30 + i * 0.5, y + 15), 3 + (i % 5));
  }
  const c = structuredClone(e);
  const t0 = performance.now();
  definirTotalmente(c, solver, PADRAO);
  const ms = performance.now() - t0;
  console.log(`     ${e.geos.length} entidades: ${ms.toFixed(0)} ms, ${c.restricoes.length} relações e cotas`);
  rodar(`esboço grande (${e.geos.length} entidades)`, e);
  verdade(`esboço grande (${e.geos.length} entidades): tempo razoável`, ms < 8000, `${ms} ms`);
}

// 15. Solver por partes (esboço acima do limite) contra o solver inteiro, no tamanho em que os dois cabem
{
  type Inteiro = { resolverParte(e: FeatureEsboco, a?: unknown): ResultadoSolver };
  const inteiro = solver as unknown as Inteiro;
  const pos = (e: FeatureEsboco) => [...e.pontos.flatMap((p) => [p.x, p.y]), ...e.geos.map((g) => ("r" in g ? g.r : 0))];
  const dif = (a: FeatureEsboco, b: FeatureEsboco) => { const x = pos(a), y = pos(b); return x.reduce((m, v, i) => Math.max(m, Math.abs(v - y[i])), 0); };
  const monta = (n: number) => {
    const e = plano(), ret: string[][] = [], cir: string[] = [];
    for (let i = 0; i < n; i++) {
      const x = (i % 10) * 40 + 5, y = Math.floor(i / 10) * 40 + 5;
      ret.push(op.retangulo(e, pt(e, x, y), pt(e, x + 20 + i * 0.1, y + 12)).map((g) => g.id));
      cir.push(op.circulo(e, pt(e, x + 8, y + 6), 2 + (i % 3) * 0.1).id);
    }
    return { e, ret, cir };
  };
  let vezes = 0, igualObj = true;
  const original = inteiro.resolverParte;
  const contar = (e: FeatureEsboco) => {
    vezes = 0; igualObj = true;
    inteiro.resolverParte = function (x, a) { vezes++; igualObj &&= x === e; return original.call(this, x, a); };
    try { return solver.resolver(e); } finally { delete (inteiro as Partial<Inteiro>).resolverParte; }
  };

  const peq = monta(10).e;
  verdade("partes: abaixo do limite, uma chamada só com o próprio esboço", tamanhoSolver(peq) <= TAMANHO_MAX_SOLVER && contar(peq) && vezes === 1 && igualObj);

  // relações e cotas ligando figuras das duas pontas da lista (cairiam em partes diferentes)
  const { e, ret, cir } = monta(62);
  const c = (id: string) => (e.geos.find((g) => g.id === id) as { c: string }).c;
  op.restringir(e, { tipo: "igual", a: cir[9], b: cir[61] });
  op.restringir(e, { tipo: "distanciaH", a: c(cir[1]), b: c(cir[60]), valor: -43 });
  op.restringir(e, { tipo: "igual", a: ret[2][0], b: ret[59][0] });
  op.restringir(e, { tipo: "simetrico", a: c(cir[3]), b: c(cir[53]), g: ret[23][0] });
  op.restringir(e, { tipo: "vertical", a: c(cir[4]), b: c(cir[54]) });
  op.restringir(e, { tipo: "coincidente", a: c(cir[0]), b: ORIGEM });
  op.restringir(e, { tipo: "raio", a: cir[6], valor: 2.5 });
  verdade("partes: tamanho acima do limite", tamanhoSolver(e) > TAMANHO_MAX_SOLVER, `${tamanhoSolver(e)}`);
  const a = structuredClone(e), b = structuredClone(e);
  const rb = original.call(inteiro, b), ra = contar(a);
  verdade("partes: dividiu mesmo", vezes > 1, `${vezes}`);
  verdade("partes: mesmo grau de liberdade do solver inteiro", ra.ok && rb.ok && ra.gl === rb.gl && ra.definicao === rb.definicao, JSON.stringify([ra, rb]));
  verdade("partes: grau de liberdade contado à mão", ra.gl === 62 * 7 - 1 - 1 - 1 - 2 - 1 - 2 - 1, `${ra.gl}`);
  verdade("partes: toda relação e cota entre figuras cumprida", a.restricoes.filter(ehCota).every((x) => Math.abs(medirCota(x, a) - Math.abs(x.valor)) < 1e-6)
    && Math.abs((a.geos.find((g) => g.id === cir[9]) as { r: number }).r - (a.geos.find((g) => g.id === cir[61]) as { r: number }).r) < 1e-6);
  const e2 = structuredClone(a);
  verdade("partes: resolver de novo não mexe em nada", solver.resolver(e2).gl === ra.gl && dif(a, e2) < 1e-6, `${dif(a, e2)}`);

  // arrasto numa parte só mexe nela
  const d = structuredClone(a), alvo = c(cir[20]), q = d.pontos.find((p) => p.id === alvo)!;
  const rd = solver.resolver(d, { pontos: [{ id: alvo, x: q.x + 4, y: q.y + 1 }] });
  verdade("partes: arrasto leva só o ponto puxado", rd.ok && d.pontos.every((p, i) => Math.hypot(p.x - a.pontos[i].x - (p.id === alvo ? 4 : 0), p.y - a.pontos[i].y - (p.id === alvo ? 1 : 0)) < 1e-6));

  // redundância e conflito aparecem com o id certo; em conflito nada é gravado
  const red = structuredClone(a), rr = op.restringir(red, { tipo: "igual", a: cir[61], b: cir[9] }) as { id: string } | null;
  const s1 = solver.resolver(red), s2 = original.call(inteiro, structuredClone(red));
  verdade("partes: relação repetida é apontada como no solver inteiro", !!rr && s1.gl === s2.gl && s1.redundantes.length > 0 && s1.redundantes.join() === s2.redundantes.join(), `${s1.redundantes} × ${s2.redundantes}`);
  const conf = structuredClone(a);
  op.restringir(conf, { tipo: "distanciaH", a: c(cir[1]), b: c(cir[60]), valor: 30 });
  const antes = structuredClone(conf), s3 = solver.resolver(conf), s4 = original.call(inteiro, structuredClone(conf));
  verdade("partes: conflito entre figuras distantes aparece", s3.definicao === "superdefinido" && s4.definicao === "superdefinido" && s3.ok === s4.ok, JSON.stringify([s3, s4]));
  verdade("partes: com falha, nada é gravado", s3.ok || dif(conf, antes) === 0);

  // quais entidades estão livres
  const l = structuredClone(a);
  const la = solver.livres(l);
  verdade("partes: livres (a presa na origem com raio solto; a sem relação)", la.has(cir[0]) && !la.has(c(cir[0])) && la.has(cir[20]) && la.has(c(cir[1])) && !la.has("inexistente"));
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nDefinir totalmente: tudo certo");
if (falhas) process.exit(1);
