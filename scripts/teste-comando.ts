// Conjunto de comando (src/componentes/comando/): servo, braço, haste e horn fundido à móvel (B15).
// A cinemática é conferida contra uma solução à parte: gira o furo do braço com o three.js e o do horn com a matriz da
// própria superfície (`giro`), e procura por bisseção a deflexão em que a distância volta a ser a da haste.
import opencascade from "replicad-opencascadejs";
import { assembleWire, basicFaceExtrusion, loft, makeCylinder, makeFace, makeLine, measureDistanceBetween, setOC, Vector, type Shape3D, type Wire } from "replicad";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Matrix4, Vector3 } from "three";
import { idEstacao, montarAsa, paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { envoltoria, giro, prepararSuperficies, type SuperficiePronta } from "../src/aeronave/superficies";
import type { Superficie, TipoSuperficie } from "../src/aeronave/tipos";
import { analisar, circuloDe, mecanismo, movelEm, posicaoEm, servoEm } from "../src/componentes/comando/cinematica";
import { limitesDoArraste, malhaNaAsa, montarConjunto, moverServo, naAsa, type CodigoAviso, type ConjuntoPronto } from "../src/componentes/comando/conjunto";
import { EM_VOLTA } from "../src/componentes/comando/horn";
import { cruz, mais, norma, peleDaAsa, ponto, unitario, type Pele } from "../src/componentes/comando/pele";
import { CAMPOS_COMANDO, comandoPadrao, ErroComando, type ConjuntoComando } from "../src/componentes/comando/tipos";
import { aplicar, girar } from "../src/componentes/lugar";
import { malhaDaPrimitiva, malhaDaReceita } from "../src/componentes/malha";
import type { Registro, V3 } from "../src/componentes/tipos";
import type { Malha } from "../src/aeronave/estrutura/malha";
import { solidoAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { cortarAsa, defletir } from "../src/kernel/superficies";
import { listarSolidos } from "../src/kernel/topologia";
import type { ParamAsa } from "../src/model";

let falhas = 0;
const inicio = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number, alvo: number, tol: number) => verdade(nome, Math.abs(v - alvo) <= tol, `(${v.toFixed(5)}; esperado ${alvo.toFixed(5)} ± ${tol})`);
function recusa(nome: string, f: () => unknown, ...t: string[]) {
  let e: unknown;
  try { f(); } catch (x) { e = x; }
  verdade(`recusa: ${nome}`, e instanceof ErroComando && t.every((x) => (e as Error).message.includes(x)), `→ "${(e as Error | undefined)?.message ?? "não recusou"}"`);
}

// ---------- asa inventada, afilada e de dobradiça enflechada, com NACA 23112 ----------
interface Cena { p: ParamAsa; pele: Pele; sup: SuperficiePronta }
function cena(naca = "23112", mais: Partial<Superficie> = {}, geral: Partial<ParamAsa> = {}, tipo: TipoSuperficie = "aileron"): Cena {
  const s: Superficie = { id: 1, tipo, de: 180, ate: 660, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario", ...mais };
  const p = { ...paramAsaPadrao(), ...geral, superficies: [s] }, base = p.estacoes[0];
  p.estacoes = [];
  for (const l of [{ corda: 230, posicao: 0 }, { corda: 130, posicao: 760, recuo: 330 }]) { p.estacoes.push({ ...base, id: idEstacao(p.estacoes), ...l }); usarPerfil(p, p.estacoes.length - 1, perfilNaca(naca)); }
  const env = envoltoria(p, montarAsa(p)), { prontas, falhas: f } = prepararSuperficies(env, [s], p.inteira);
  if (!prontas.length) throw new Error(f.map((x) => x.motivo).join());
  return { p, pele: peleDaAsa(env), sup: prontas[0] };
}
const ler = (c: string): Registro[] => JSON.parse(readFileSync(new URL(`../src/componentes/dados/${c}.json`, import.meta.url), "utf8")).registros;
const servos = ler("servo"), bracos = ler("braco"), hs65 = servos.find((r) => r.id === "servo:hitec:hs-65mg:1")!, hs55 = servos.find((r) => r.id === "servo:hitec:hs-55:1")!;
const A = cena();
type Muda = (c: ConjuntoComando) => void;
const pedir = (muda: Muda = () => {}, montagem: "emPe" | "deitado" = "emPe", s = 450) => { const c = comandoPadrao(1, hs65.id, s, montagem); muda(c); return c; };
const montar = (muda?: Muda, montagem?: "emPe" | "deitado", s?: number, x = A, servo = hs65, braco?: Registro) => montarConjunto(x.pele, x.sup, pedir(muda, montagem, s), { servo, braco });
const tem = (r: ConjuntoPronto, c: CodigoAviso) => r.avisos.some((a) => a.codigo === c);
const texto = (r: ConjuntoPronto) => r.avisos.map((a) => a.texto).join(" | ");

// ---------- solução à parte ----------
const naMovel = (sup: SuperficiePronta, p: V3, d: number): V3 => giro(sup, d).map((l) => l[0] * p[0] + l[1] * p[1] + l[2] * p[2] + l[3]) as V3;
function furoDoBraco(r: ConjuntoPronto, raio: number, g: number): V3 {
  // o furo sai da posição parada da peça, e não dos círculos do motor
  const l = r.em(0)!, eixo = girar(l.servo, [0, 1, 0]), furo = r.receitas.braco.apoio.furos.filter((f) => f.uso === "acionamento").find((f) => Math.abs(Math.hypot(f.x, f.z) - raio) < 1e-9)!;
  const placa = r.receitas.braco.pecas.find((p) => p.nome === "placa")!.p, y = placa.tipo === "extrusao" ? (placa.de + placa.ate) / 2 : NaN, o = l.braco.t, p = aplicar(l.braco, [furo.x, y, furo.z]);
  const v = new Vector3(...p).sub(new Vector3(...o)).applyMatrix4(new Matrix4().makeRotationAxis(new Vector3(...eixo), (g * Math.PI) / 180)).add(new Vector3(...o));
  return [v.x, v.y, v.z];
}
/** Anda de grau em grau a partir do servo parado; em cada um, a deflexão mais perto da anterior que devolve o comprimento. */
function aParte(r: ConjuntoPronto, sup: SuperficiePronta, raio: number, furoHorn: V3, ate: number): (number | null)[] {
  const L = r.haste.comprimento, erro = (g: number, d: number) => norma(mais(furoDoBraco(r, raio, g), naMovel(sup, furoHorn, d), -1)) - L, saida: (number | null)[] = [], dir = Math.sign(ate);
  let d = 0, v = 0;
  for (let i = 0; i <= Math.abs(ate); i++) {
    const g = dir * i, palpite = d + v, cand: number[] = [];
    for (let x = palpite - 12; x < palpite + 12; x += 0.05) {
      let a = x, b = x + 0.05, fa = erro(g, a);
      if (fa * erro(g, b) > 0) continue;
      for (let k = 0; k < 50; k++) { const m = (a + b) / 2, fm = erro(g, m); if (fa * fm <= 0) b = m; else [a, fa] = [m, fm]; }
      cand.push((a + b) / 2);
    }
    if (!cand.length) { saida.push(null); break; }
    const n = cand.reduce((p, q) => (Math.abs(q - palpite) < Math.abs(p - palpite) ? q : p));
    v = i ? n - d : 0; d = n;
    saida.push(d);
  }
  return saida;
}

{ // paralelogramo no plano: a móvel copia o servo; razão 1 e transmissão 90 − |g|
  const m = mecanismo(circuloDe([0, -12, 0], [0, 0, 0], [0, 0, 1]), circuloDe([60, -12, 0], [60, 0, 0], [0, 0, 1]))!;
  const erro = Math.max(...[-60, -20, 0, 35, 70].map((g) => { const p = posicaoEm(m, g)!; return Math.max(Math.abs(p.movel - g), Math.abs(p.razao - 1), Math.abs(p.transmissao - 90 + Math.abs(g))); }));
  verdade("paralelogramo: a móvel copia o servo, razão 1, transmissão 90° − ângulo", erro < 1e-9, `(erro ${erro.toExponential(1)})`);
  perto("haste de paralelogramo", m.haste, 60, 1e-12);
}
{ // quatro barras no plano contra a equação de Freudenstein: K1 cos δ − K2 cos θ + K3 = cos(θ − δ)
  const a = 15, c = 20, d = 70, m = mecanismo(circuloDe([0, a, 0], [0, 0, 0], [0, 0, 1]), circuloDe([d, c, 0], [d, 0, 0], [0, 0, 1]))!, b = m.haste, R = Math.PI / 180;
  const pior = Math.max(...[-50, -25, 10, 40, 60].map((g) => { const t = (90 + g) * R, f = (90 + movelEm(m, g)!) * R; return Math.abs((d / a) * Math.cos(f) - (d / c) * Math.cos(t) + (a * a - b * b + c * c + d * d) / (2 * a * c) - Math.cos(t - f)); }));
  verdade("quatro barras no plano satisfaz a equação de Freudenstein", pior < 1e-12, `(${pior.toExponential(1)})`);
}

// ---------- os dois jeitos de montar, nas duas faces, contra a solução à parte ----------
for (const montagem of ["emPe", "deitado"] as const) for (const face of ["baixo", "cima"] as const) {
  const nome = `${montagem === "emPe" ? "em pé" : "deitado"}, ${face}`, c = pedir((x) => { x.servo.face = face; }, montagem), r = montarConjunto(A.pele, A.sup, c, { servo: hs65 }), m = r.mecanismo, k = r.cinematica;
  let pior = 0, n = 0;
  for (const ate of [-45, 45]) aParte(r, A.sup, c.braco.raio, r.horn.furos[0], ate).forEach((d, i) => { const x = movelEm(m, Math.sign(ate) * i); n++; pior = Math.max(pior, d === null || x === null ? Infinity : Math.abs(d - x)); });
  verdade(`${nome}: deflexão = solução à parte em ${n} posições`, n === 92 && pior < 1e-6, `(pior ${pior.toExponential(1)}°)`);
  const h = 1e-3, der = Math.max(...[-30, -7, 0, 18, 40].map((g) => Math.abs((movelEm(m, g + h)! - movelEm(m, g - h)!) / (2 * h) - posicaoEm(m, g)!.ganho)));
  verdade(`${nome}: razão de força = inverso da derivada`, der < 1e-6, `(erro ${der.toExponential(1)}; mínima ${k.razaoMinima.toFixed(2)})`);
  // transmissão pela definição: ângulo entre a haste e a direção em que o furo do horn anda
  const ang = (g: number) => { const l = r.em(g)!, d = movelEm(m, g)!, x = girar(l.haste, [1, 0, 0]), v = unitario(mais(naMovel(A.sup, r.horn.furos[0], d + h), naMovel(A.sup, r.horn.furos[0], d - h), -1)); return 90 - (Math.acos(Math.min(1, Math.abs(ponto(x, v)))) * 180) / Math.PI; };
  verdade(`${nome}: ângulo de transmissão pela definição`, [-40, 5, 33].every((g) => Math.abs(ang(g) - posicaoEm(m, g)!.transmissao) < 1e-4), `(mínimo ${k.transmissaoMinima.toFixed(1)}° no horn, ${k.transmissaoMinimaBraco.toFixed(1)}° no braço)`);
  // as peças: pontas da haste nos dois furos, horn com a mesma matriz da móvel
  const erros = [-38, 0, 27].map((g) => {
    const l = r.em(g)!, d = movelEm(m, g)!, b = naMovel(A.sup, r.horn.furos[0], d), q: V3 = [310, 4, 420];
    return Math.max(norma(mais(l.haste.t, furoDoBraco(r, c.braco.raio, g), -1)), norma(mais(aplicar(l.haste, [r.haste.comprimento, 0, 0]), b, -1)), norma(mais(aplicar(l.horn, q), naMovel(A.sup, q, d), -1)));
  });
  verdade(`${nome}: haste ligada aos dois furos e horn preso à móvel`, Math.max(...erros) < 1e-9, `(${Math.max(...erros).toExponential(1)} mm)`);
  verdade(`${nome}: pedido de ±20° alcançado, com volta exata`, [-20, 20].every((d, i) => { const g = [k.servoPara.sobe, k.servoPara.desce][i]; return g !== null && Math.abs(movelEm(m, g)! - d) < 1e-9 && Math.abs(servoEm(m, d)! - g) < 1e-12; }), `(servo ${k.servoPara.sobe?.toFixed(2)}° e ${k.servoPara.desce?.toFixed(2)}°; diferencial ${k.diferencial?.toFixed(3)}; haste ${r.haste.comprimento.toFixed(2)} mm)`);
  verdade(`${nome}: sentido`, Math.sign(movelEm(m, 5)!) === k.sentido);
  verdade(`${nome}: parado, o braço é perpendicular à haste`, Math.abs(k.parado.transmissaoBraco - 90) < (montagem === "deitado" ? 0.6 : 8), `(${k.parado.transmissaoBraco.toFixed(2)}°)`);
  verdade(`${nome}: nenhum aviso`, !r.avisos.length, texto(r));

  // assento na pele
  const S = r.em(0)!.servo, Y = girar(S, [0, 1, 0]), e = A.sup.eixo, f = face === "cima" ? 1 : -1;
  if (montagem === "emPe") {
    verdade(`${nome}: eixo sai pela face, 4 parafusos na pele`, Y[1] * f > 0.98 && r.apoio.fixacao.length === 4 && r.apoio.fixacao.every((x) => x.vao > -1e-6 && x.vao < 0.5 && ponto(x.direcao, Y) < -0.999), `(vãos ${r.apoio.fixacao.map((x) => x.vao.toFixed(2)).join(" ")} mm)`);
  } else {
    verdade(`${nome}: eixo ao longo da dobradiça`, ponto(Y, e.a) > 0.99, `(${((Math.acos(ponto(Y, e.a)) * 180) / Math.PI).toFixed(2)}°)`);
    const l = hs65.p.largura as { v: number }, fora = [-0.5, 0.5].flatMap((z) => [-12, 0, 12].flatMap((x) => [0, 12, 24].map((y) => A.pele.folga(aplicar(S, [x, y, z * l.v]), face))));
    verdade(`${nome}: enterrado 1 mm`, Math.max(...fora) < -0.95 && Math.max(...fora) > -1.6, `(lateral a ${(-Math.max(...fora)).toFixed(2)} mm da pele, ${r.apoio.sobra.toFixed(1)} mm até a outra)`);
  }
  verdade(`${nome}: giro das peças é giro (sem espelho)`, Object.values(r.em(12)!).every((l) => Math.abs(ponto(cruz([l.r[0][0], l.r[1][0], l.r[2][0]], [l.r[0][1], l.r[1][1], l.r[2][1]]), [l.r[0][2], l.r[1][2], l.r[2][2]]) - 1) < 1e-9));
}
{
  const r = montar(undefined, "emPe", 450, A, hs55);
  verdade("servo de 2 furos: diz que não são 4", tem(r, "poucosParafusos") && texto(r).includes("2 furos"), texto(r));
}

// ---------- travamento, ponto morto, curso ----------
{
  const c = pedir((x) => { x.braco.raio = 24; x.horn.raio = 11; x.servo.curso = 60; x.deflexao = { sobe: 30, desce: 30 }; }), r = montarConjunto(A.pele, A.sup, c, { servo: hs65 }), k = r.cinematica;
  verdade("braço longo e horn curto travam nos dois lados", k.trava.menos !== null && k.trava.mais !== null, `(${k.trava.menos?.toFixed(3)}° e ${k.trava.mais?.toFixed(3)}°)`);
  for (const [dir, t] of [[-1, k.trava.menos!], [1, k.trava.mais!]] as const) {
    const l = aParte(r, A.sup, 24, r.horn.furos[0], dir * 60), ultimo = l.filter((x) => x !== null).length - 1;
    verdade(`trava no mesmo grau da solução à parte (${dir > 0 ? "+" : "−"})`, l.at(-1) === null && ultimo === Math.floor(Math.abs(t)), `(${ultimo}° ainda anda, ${ultimo + 1}° não)`);
    verdade("na trava o horn está no ponto morto e depois dela não há posição", posicaoEm(r.mecanismo, t)!.transmissao < 0.01 && r.em(t + dir * 0.01) === null);
  }
  verdade("trava com aviso", tem(r, "travou"), texto(r));
}
{
  const r = montar((c) => { c.braco.raio = 7; c.horn.raio = 26; c.servo.curso = 90; c.deflexao = { sobe: 25, desce: 25 }; }), k = r.cinematica, todas = Array.from({ length: 18001 }, (_, i) => (i - 9000) / 100).map((g) => [g, movelEm(r.mecanismo, g)!]);
  const pico = todas.reduce((a, b) => (b[1] > a[1] ? b : a)), vale = todas.reduce((a, b) => (b[1] < a[1] ? b : a)), mortos = [pico, vale].filter((x) => Math.abs(x[0]) < 90);
  verdade("ponto morto do braço = extremo da móvel achado na varredura", mortos.length > 0 && k.pontoMorto.length === mortos.length && mortos.every(([g]) => k.pontoMorto.some((x) => Math.abs(x - g) < 0.02)), `(${k.pontoMorto.map((x) => x.toFixed(2)).join(", ")}°; alcance ${k.alcance.map((x) => x.toFixed(2)).join(" a ")}°)`);
  perto("alcance para baixo", k.alcance[1], pico[1], 1e-4);
  verdade("ponto morto com aviso", tem(r, "travou") && texto(r).includes("ponto morto"), texto(r));
}
{
  const r = montar((c) => { c.servo.curso = 15; });
  verdade("curso curto: diz até onde vai e o que foi pedido", tem(r, "cursoCurto") && r.cinematica.servoPara.sobe === null && texto(r).includes("20°"), texto(r));
  perto("curso curto: alcance = posição no fim do curso", r.cinematica.alcance[1], Math.max(movelEm(r.mecanismo, 15)!, movelEm(r.mecanismo, -15)!), 1e-9);
  const d = montar((c) => { c.braco.neutro = 25; });
  verdade("braço adiantado dá diferencial", Math.abs(d.cinematica.diferencial! - 1) > 0.15, `(${d.cinematica.diferencial!.toFixed(3)} contra ${montar().cinematica.diferencial!.toFixed(3)} sem ajuste)`);
  const i = montar((c) => { c.servo.lado = "raiz"; });
  verdade("braço para o outro lado inverte o sentido", i.cinematica.sentido === -montar().cinematica.sentido);
  // braço longo e horn curto: a haste sai perto da perpendicular ao horn, então ele perde perto de 1° de transmissão por grau de deflexão
  for (const [pedido, avisa] of [[35, false], [45, true]] as const) {
    const t = montar((c) => { c.braco.raio = 24; c.horn.raio = 14; c.deflexao = { sobe: pedido, desce: pedido }; }), h = 1e-3;
    const pior = Math.min(...[-pedido, pedido].map((d) => { const l = t.naDeflexao(d)!, x = girar(l.haste, [1, 0, 0]), v = unitario(mais(naMovel(A.sup, t.horn.furos[0], d + h), naMovel(A.sup, t.horn.furos[0], d - h), -1)); return 90 - (Math.acos(Math.min(1, Math.abs(ponto(x, v)))) * 180) / Math.PI; }));
    verdade(`transmissão a ±${pedido}°: ${avisa ? "abaixo de 40°, avisa" : "acima de 40°, não avisa"}`, pior < 40 === avisa && tem(t, "transmissao") === avisa && Math.abs(t.cinematica.transmissaoMinima - pior) < 1e-3, `(${pior.toFixed(2)}° pela definição, ${t.cinematica.transmissaoMinima.toFixed(2)}° no motor)`);
  }
}
{
  const L = montar().haste.comprimento, r = montar((c) => { c.haste.comprimento = L + 1; });
  verdade("haste com ajuste próprio: a móvel sai torta e o aviso diz o tamanho certo", tem(r, "movelTorta") && Math.abs(r.haste.alinhada - L) < 1e-9 && Math.abs(r.cinematica.parado.movel) > 2, texto(r));
  recusa("haste que não liga", () => montar((c) => { c.haste.comprimento = L + 40; }), "não liga");
}

// ---------- arraste ao longo do vão ----------
for (const montagem of ["emPe", "deitado"] as const) {
  const c = pedir((x) => { x.horn.desvio = 3; x.braco.neutro = 4; x.haste.diametro = 2; }, montagem), lim = limitesDoArraste(A.pele, A.sup, c, { servo: hs65 })!, t0 = performance.now();
  const passos = Array.from({ length: 61 }, (_, i) => { const s = lim[0] + ((lim[1] - lim[0]) * i) / 60, [a, b] = A.pele.corda(s), q = moverServo(A.pele, A.sup, c, { x: a + 0.35 * (b - a), s }, { servo: hs65 }); return { q, r: montarConjunto(A.pele, A.sup, q, { servo: hs65 }) }; }), ms = (performance.now() - t0) / 61;
  verdade(`arraste ${montagem}: monta nas 61 posições de ${lim.map((x) => x.toFixed(1)).join(" a ")} mm`, passos.length === 61, `(${ms.toFixed(1)} ms cada)`);
  const e = A.sup.eixo, t = (p: V3) => ponto(mais(p, e.origem, -1), e.a);
  const preso = passos.map(({ r }) => { const l = r.em(0)!; return Math.max(Math.abs(t(r.horn.furos[0]) - t(l.haste.t) - 3), norma(mais(aplicar(l.haste, [r.haste.comprimento, 0, 0]), r.horn.furos[0], -1)), norma(mais(l.servo.t, aplicar(l.servo, [0, 0, 0]), -1))); });
  verdade(`arraste ${montagem}: braço, haste e horn vão junto, com o desvio de 3 mm`, Math.max(...preso) < 1e-3, `(pior ${Math.max(...preso).toExponential(1)} mm)`);
  const salto = (f: (r: ConjuntoPronto) => V3) => Math.max(...passos.slice(1).map(({ r }, i) => norma(mais(f(r), f(passos[i].r), -1)))), passo = ((lim[1] - lim[0]) / 60) * 1.25;
  verdade(`arraste ${montagem}: sem salto`, [salto((r) => r.em(0)!.servo.t), salto((r) => r.em(0)!.haste.t), salto((r) => r.horn.furos[0])].every((x) => x < passo), `(passo até ${salto((r) => r.em(0)!.servo.t).toFixed(1)} mm)`);
  verdade(`arraste ${montagem}: os ajustes ficam`, passos.every(({ q }) => q.horn.desvio === 3 && q.braco.neutro === 4 && q.haste.diametro === 2 && Math.abs(q.servo.corda - 35) < 1e-9));
  verdade(`arraste ${montagem}: o horn fica dentro do aileron`, passos.every(({ r }) => r.horn.borda.every((p) => t(p) > 1 && t(p) < e.comprimento - 1)));
  const solto = (x: number, s: number) => { const q = moverServo(A.pele, A.sup, c, { x, s }, { servo: hs65 }); return { q, lim: limitesDoArraste(A.pele, A.sup, q, { servo: hs65 })! }; }, longe = solto(300, 5000), antes = solto(-500, -10);
  verdade(`arraste ${montagem}: solto fora do vão, para no fim dele`, longe.q.servo.s === longe.lim[1] && antes.q.servo.s === antes.lim[0] && antes.q.servo.corda === 5);
  console.log(`     haste de ${Math.max(...passos.map((x) => x.r.haste.comprimento)).toFixed(1)} a ${Math.min(...passos.map((x) => x.r.haste.comprimento)).toFixed(1)} mm; servo para +20° de ${Math.min(...passos.map((x) => x.r.cinematica.servoPara.desce!)).toFixed(2)}° a ${Math.max(...passos.map((x) => x.r.cinematica.servoPara.desce!)).toFixed(2)}°`);
}

{ // o limite é o de verdade: monta nele, e logo depois dele o horn não cabe; em qualquer ajuste e corda
  const casos: [string, "emPe" | "deitado", Muda][] = [
    ["braço a +60°", "emPe", (c) => { c.braco.neutro = 60; }], ["braço a −60°", "emPe", (c) => { c.braco.neutro = -60; }], ["braço para a raiz", "emPe", (c) => { c.servo.lado = "raiz"; c.braco.neutro = 20; }],
    ["por cima, girado 25°", "emPe", (c) => { c.servo.face = "cima"; c.servo.giro = 25; }], ["corda de 10 %", "emPe", (c) => { c.servo.corda = 10; }], ["horn desviado 60 mm", "emPe", (c) => { c.horn.desvio = 60; c.haste.pontas = "rotula"; }],
    ["eixo para a raiz", "deitado", (c) => { c.servo.lado = "raiz"; }], ["deitado, braço a 40°", "deitado", (c) => { c.braco.neutro = 40; }], ["deitado, girado 15°, por cima", "deitado", (c) => { c.servo.giro = 15; c.servo.face = "cima"; }],
    ["base de 21 mm, que só cabe perto da raiz", "emPe", (c) => { c.horn.base.comprimento = 21; }], ["horn alto e base larga", "deitado", (c) => { c.horn.raio = 60; c.horn.base.largura = 40; }],
  ];
  for (const [nome, montagem, muda] of casos) {
    const c = pedir(muda, montagem), l = limitesDoArraste(A.pele, A.sup, c, { servo: hs65 }), monta = (s: number) => { try { montarConjunto(A.pele, A.sup, { ...c, servo: { ...c.servo, s } }, { servo: hs65 }); return true; } catch (e) { if (e instanceof ErroComando) return false; throw e; } };
    verdade(`limite do arraste, ${nome}`, !!l && Array.from({ length: 21 }, (_, i) => l[0] + ((l[1] - l[0]) * i) / 20).every(monta) && !monta(l[0] - 0.3) && !monta(l[1] + 0.3), `(${l?.map((x) => x.toFixed(1)).join(" a ")} mm)`);
  }
  // em diagonal, a corda muda junto com o vão: o limite tem que ser o da corda nova
  let n = 0, pior = 0;
  for (const montagem of ["emPe", "deitado"] as const) for (let i = 0; i < 60; i++) {
    const c = pedir(undefined, montagem), x = -20 + i * 5, s = i % 2 ? 900 - 5 * i : 5 * i, t0 = performance.now(), q = moverServo(A.pele, A.sup, c, { x, s }, { servo: hs65 });
    pior = Math.max(pior, performance.now() - t0);
    if (q.servo.corda > 60) continue; // perto da dobradiça a haste é que não cabe, e a montagem diz isso
    montarConjunto(A.pele, A.sup, q, { servo: hs65 }); n++;
  }
  verdade(`arraste em diagonal, com a corda mudando: ${n} posições montam`, n > 60, `(até ${pior.toFixed(1)} ms cada)`);
  const c = pedir((x) => { x.horn.base.comprimento = 80; });
  verdade("horn que não cabe em lugar nenhum: sem limite, e o arraste não mexe", limitesDoArraste(A.pele, A.sup, c, { servo: hs65 }) === null && moverServo(A.pele, A.sup, c, { x: 80, s: 300 }, { servo: hs65 }) === c);
}

// ---------- limites e recusas ----------
verdade("padrões dentro dos limites", Object.values(CAMPOS_COMANDO).every((f) => f.min < f.max && (f.rotulo === "Comprimento da haste" || (f.padrao >= f.min && f.padrao <= f.max))));
recusa("campo fora do limite", () => montar((c) => { c.braco.raio = 100; }), "Eixo do servo ao furo", "60 mm");
recusa("número torto", () => montar((c) => { c.horn.raio = NaN; }), "falta o número");
recusa("furos quebrados", () => montar((c) => { c.horn.furos = 2.5; }), "inteiro");
recusa("furo que o horn não tem", () => montar((c) => { c.horn.furo = 5; }), "só tem 3");
recusa("horn fora do aileron", () => montar(undefined, "emPe", 150), "cai fora do aileron 1");
recusa("servo fora da asa", () => montar(undefined, "emPe", 900), "fora da asa");
recusa("horn baixo demais", () => montar((c) => { c.horn.raio = 7; }), "Aumente a distância");
recusa("base maior que a móvel", () => montar((c) => { c.horn.base.comprimento = 40; }), "Diminua o comprimento da base");
recusa("servo em cima do horn", () => montar((c) => { c.servo.corda = 73; }), "leve o servo para a frente");
recusa("sem ficha", () => montarConjunto(A.pele, A.sup, pedir(), { servo: undefined }), "Servo", "ficha");
recusa("superfície que não é articulada", () => montar(undefined, "emPe", 450, cena("23112", { ladoOposto: "igual" }, {}, "flapBipartido")), "articulada");
for (const [corda, entra] of [[60, false], [66, true]] as const) {
  // à parte: quina de trás do corpo até o vão, que é um cilindro em volta da dobradiça afilado de ponta a ponta
  const r = montar((c) => { c.servo.corda = corda; }), S = r.em(0)!.servo, e = A.sup.eixo, { t, secoes: [i, f] } = A.sup.abertura;
  const v = Math.max(...r.receitas.servo.apoio.blocos.filter((b) => b.que === "corpo").flatMap((b) => [-1, 1].flatMap((x) => [-1, 1].map((z) => { const p = mais(aplicar(S, [b.centro[0] + x * b.meia[0], b.centro[1] - b.meia[1], b.centro[2] + z * b.meia[2]]), e.origem, -1); return ponto(p, e.e1) + i.raio + ((f.raio - i.raio) * (ponto(p, e.a) - t[0])) / (t[1] - t[0]); }))));
  verdade(`servo a ${corda} % da corda: ${entra ? "entra no vão do aileron, avisa" : "não chega ao vão, não avisa"}`, v > 0 === entra && tem(r, "servoNaMovel") === entra, `(${v.toFixed(1)} mm)`);
}
{
  const x = cena("0009");
  verdade("aviso: servo atravessa a asa fina em pé, e deitado cabe", tem(montar(undefined, "emPe", 600, x), "servoAtravessa") && !tem(montar(undefined, "deitado", 450, x), "servoAtravessa"), texto(montar(undefined, "emPe", 600, x)));
}
{
  const b = bracos.find((r) => r.id === "braco:hitec:ms-i25:1")!, r24 = bracos.find((r) => r.id === "braco:hitec:m-i24:1")!, f: Muda = (c) => { c.braco.ficha = b.id; c.braco.furo = 5; }, r = montar(f, "emPe", 450, A, hs65, b);
  perto("braço da ficha: furo escolhido", r.mecanismo.servo.r, 12.5, 1e-9);
  verdade("braço da ficha: estrias iguais não avisam; diferentes, sim", !tem(r, "estrias") && tem(montar(f, "emPe", 450, A, hs65, r24), "estrias"));
}
{
  const s = montar((c) => { c.servo.altura = 5; }), a = montar();
  const sobe = mais(s.em(0)!.servo.t, a.em(0)!.servo.t, -1);
  perto("calço de 5 mm levanta o servo na perpendicular da pele", ponto(sobe, a.apoio.pele.normal), 5, 1e-9);
  perto("e só nela", norma(sobe), 5, 1e-9);
}

// ---------- horn: malha fechada, no lugar, com o volume certo ----------
function conferirMalha(m: Malha): { fechada: boolean; volume: number } {
  const arestas = new Map<string, number>(), { pos, tri } = m;
  let v = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const t = [tri[i], tri[i + 1], tri[i + 2]], [a, b, c] = t.map((k) => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]] as V3);
    v += ponto(a, cruz(b, c)) / 6;
    for (let k = 0; k < 3; k++) { const e = `${t[k]}>${t[(k + 1) % 3]}`; arestas.set(e, (arestas.get(e) ?? 0) + 1); }
  }
  // cada aresta uma vez em cada sentido: fechada e com as faces todas viradas para o mesmo lado
  return { fechada: [...arestas].every(([e, n]) => n === 1 && arestas.get(e.split(">").reverse().join(">")) === 1), volume: v };
}
const areaDe = (l: [number, number][]) => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0));
{
  let n = 0, abertas = 0, piorVolume = 0, semente = 7, recusados = 0;
  const sorte = (a: number, b: number) => { semente = (semente * 16807) % 2147483647; return a + ((b - a) * semente) / 2147483647; };
  for (let i = 0; i < 400; i++) {
    let r: ConjuntoPronto;
    try {
      r = montar((c) => {
        c.servo.face = i % 2 ? "baixo" : "cima";
        Object.assign(c.horn, { raio: sorte(12, 30), recuo: i % 3 ? sorte(-4, 12) : 0, furos: 1 + Math.floor(sorte(0, 5)), passo: sorte(3.5, 6), furoDiametro: sorte(1, 2.6), espessura: sorte(1, 4) });
        c.horn.base = { comprimento: sorte(5, 22), largura: sorte(5, 20), altura: sorte(0.5, 3), raiz: sorte(0.4, 3) };
      }, i % 5 ? "emPe" : "deitado", sorte(260, 660));
    } catch (e) { if (!(e instanceof ErroComando)) throw e; recusados++; continue; }
    n++;
    const h = r.horn, { fechada, volume } = conferirMalha(h.malha);
    if (!fechada) abertas++;
    // conta à parte: base pela área das seções; placa acima da base pelo contorno, menos os furos
    const quadro = h.placa.quadro, plano = (p: V3): [number, number] => { const d = mais(p, quadro.origem, -1); return [ponto(d, quadro.x), ponto(d, quadro.h)]; };
    const [s0, s1] = h.base.secoes.map((s) => areaDe(s.map(plano))), larg = Math.abs(ponto(mais(h.base.secoes[1][0], h.base.secoes[0][0], -1), quadro.w));
    const pe = h.placa.contorno.length, topo = h.base.secoes.map((s) => s.slice(s.length / 2).reverse().map(plano)), medio = topo[0].map((p, k): [number, number] => [(p[0] + topo[1][k][0]) / 2, (p[1] + topo[1][k][1]) / 2]);
    const dentro = medio.slice(1, -1), acima = [...dentro, ...h.placa.contorno.slice(h.placa.contorno.findIndex((p, k) => k > 0 && Math.abs(p[0] - dentro.at(-1)![0]) < 1e-9 && h.placa.contorno[k - 1][0] === p[0]), pe)] as [number, number][];
    const oct = (d: number) => { const l = Math.max(12, Math.min(64, 4 * Math.ceil(Math.PI / Math.acos(1 - Math.min(1, 0.2 / d)) / 4))); return (l / 2) * (d / 2) ** 2 * Math.sin((2 * Math.PI) / l); };
    const esperado = ((s0 + s1) / 2) * larg + h.placa.espessura * (areaDe(acima) - h.placa.furos.reduce((s, f) => s + oct(f.d), 0));
    piorVolume = Math.max(piorVolume, Math.abs(volume / esperado - 1));
  }
  verdade(`horn: ${n} sorteados, todos fechados e com as faces para fora`, n > 250 && !abertas, `(${recusados} recusados com motivo)`);
  verdade("horn: volume da malha = conta à parte", piorVolume < 0.002, `(pior ${(100 * piorVolume).toFixed(3)} %)`);
}
{
  const c = pedir(), r = montar(), h = r.horn, e = A.sup.eixo, meio = mais(e.origem, e.a, ponto(mais(h.furos[0], e.origem, -1), e.a));
  perto("horn: furo alinhado com a dobradiça", ponto(mais(h.furos[0], meio, -1), e.e1), 0, 1e-9);
  perto("horn: 14 mm da dobradiça ao 1º furo", norma(mais(h.furos[0], meio, -1)), 14, 1e-9);
  verdade("horn: furos a cada 2,5 mm", h.furos.length === 3 && Math.abs(norma(mais(h.furos[2], h.furos[0], -1)) - 5) < 1e-9);
  const k = h.base.secoes.flatMap((s) => s.slice(s.length / 2)), alto = k.map((p) => A.pele.folga(p, "baixo")), n = h.base.secoes.flatMap((s) => s.slice(0, s.length / 2)).map((p) => A.pele.folga(p, "baixo"));
  verdade("horn: a base acompanha a pele (1 mm fora, 1 mm dentro)", [...alto.map((x) => x - 1), ...n.map((x) => x + 1)].every((x) => Math.abs(x) < 0.03), `(fora ${Math.min(...alto).toFixed(3)} a ${Math.max(...alto).toFixed(3)}; dentro ${Math.max(...n).toFixed(3)} a ${Math.min(...n).toFixed(3)})`);
  verdade("horn: material em volta dos furos", EM_VOLTA >= 2 && c.horn.espessura === h.placa.espessura);
  verdade("peças para a tela: servo, braço e haste viram malha", [malhaDaReceita(r.receitas.servo), malhaDaReceita(r.receitas.braco)].every((m) => m.malha.tri.length > 0) && r.receitas.haste.every((p) => conferirMalha(malhaDaPrimitiva(p.p)).fechada)
    && (["dobraZ", "rotula"] as const).every((x) => montar((q) => { q.haste.pontas = x; }).receitas.haste.every((p) => conferirMalha(malhaDaPrimitiva(p.p)).fechada)));
  // outra metade e deriva
  for (const [nome, eixos] of [["metade −Z", { vertical: false, lado: -1 }], ["deriva", { vertical: true, lado: 1 }], ["deriva para baixo", { vertical: true, lado: -1 }]] as const) {
    const l = naAsa(r.em(0)!.servo, eixos), col = (j: number): V3 => [l.r[0][j], l.r[1][j], l.r[2][j]], m = conferirMalha(malhaNaAsa(h.malha, eixos));
    verdade(`${nome}: servo é o mesmo produto, horn fechado para fora`, Math.abs(ponto(cruz(col(0), col(1)), col(2)) - 1) < 1e-9 && m.fechada && m.volume > 0);
  }
}

// ---------- no kernel: o horn funde no aileron de verdade, e a folga da haste é a medida ----------
const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
{
  const p = { ...A.p, inteira: false }, corte = cortarAsa(p, solidoAsa(p)), movel = corte.moveis[0];
  const arame = (l: V3[]): Wire => assembleWire(l.map((a, i) => makeLine(a, l[(i + 1) % l.length])));
  for (const face of ["baixo", "cima"] as const) {
    const r = montar((c) => { c.servo.face = face; }), h = r.horn, q = h.placa.quadro, em = (x: number, y: number, w: number): V3 => mais(mais(mais(q.origem, q.x, x), q.h, y), q.w, w), e = h.placa.espessura;
    const base = loft(h.base.secoes.map(arame), { ruled: true });
    let placa = basicFaceExtrusion(makeFace(arame(h.placa.contorno.map(([x, y]) => em(x, y, -e / 2)))), new Vector(mais([0, 0, 0], q.w, e))) as Shape3D;
    for (const f of h.placa.furos) placa = placa.cut(makeCylinder(f.d / 2, e + 2, em(f.x, f.h, -e / 2 - 1), q.w));
    const horn = base.fuse(placa), vm = conferirMalha(h.malha).volume;
    verdade(`kernel, ${face}: horn é um sólido, com o volume da malha`, verificar(horn).valida && listarSolidos(horn).length === 1 && Math.abs(volumeFino(horn) / vm - 1) < 0.005, `(${volumeFino(horn).toFixed(2)} e ${vm.toFixed(2)} mm³)`);
    const junto = movel.solido.fuse(horn), comum = volumeFino(movel.solido.intersect(horn)), falta = volumeFino(junto) - volumeFino(movel.solido) - volumeFino(horn) + comum;
    verdade(`kernel, ${face}: funde no aileron num sólido só`, verificar(junto).valida && listarSolidos(junto).length === 1 && comum > 30 && Math.abs(falta) < 0.05, `(${comum.toFixed(1)} mm³ dentro dele)`);
    // no fim do curso pedido, o horn não toca a asa
    const longe = [-20, 20].map((d) => { const s = defletir(p, { ...movel, solido: horn } as typeof movel, 1, d).solido; return measureDistanceBetween(s, corte.solido); });
    verdade(`kernel, ${face}: horn livre da asa a ±20°`, Math.min(...longe) > 0.25, `(${longe.map((x) => x.toFixed(2)).join(" e ")} mm)`);
    const so = montar((c) => { c.servo.face = face; c.deflexao = { sobe: 0, desce: 0 }; c.horn.raio = 12; c.servo.altura = -3; }), l = so.em(0)!.haste, L = so.haste.comprimento, cil = makeCylinder(0.75, L, l.t, girar(l, [1, 0, 0]));
    perto(`kernel, ${face}: folga da haste até a asa e o aileron`, so.folgaDaHaste, Math.min(measureDistanceBetween(cil, corte.solido), measureDistanceBetween(cil, movel.solido)), 0.06);
  }
  // servo cada vez mais fundo: o motor avisa quando, e só quando, a haste corta a asa de verdade
  for (const altura of [-9, -13, -17, -21, -25]) {
    const r = montar((c) => { c.servo.altura = altura; c.horn.raio = 12; c.deflexao = { sobe: 0, desce: 0 }; }), l = r.em(0)!.haste, dentro = volumeFino(makeCylinder(0.75, r.haste.comprimento, l.t, girar(l, [1, 0, 0])).intersect(corte.solido));
    verdade(`kernel: servo a ${altura} mm, ${dentro > 0 ? "a haste entra na pele e avisa" : "a haste passa livre"}`, dentro > 0.01 === r.folgaDaHaste < 0 && tem(r, "hasteNaPele") === r.folgaDaHaste < 1, `(folga ${r.folgaDaHaste.toFixed(2)} mm; ${dentro.toFixed(1)} mm³ dentro)`);
  }
}

console.log(`\n${falhas ? `${falhas} FALHA(S)` : "tudo certo"} em ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
process.exit(falhas ? 1 : 0);
