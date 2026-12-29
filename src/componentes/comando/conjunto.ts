// Conjunto de comando: da posição do servo na asa e da superfície móvel saem o lugar de cada peça, a cinemática e os
// avisos. Contrato em docs/global/componentes-aeromodelo.md §9. Conta pura, no sistema das contas de
// `src/aeronave/superficies.ts` (X para trás, Y para cima, S na envergadura); `naAsa` leva ao sistema da asa.

import { daAsa, giro as matrizDaDeflexao, type SuperficiePronta } from "../../aeronave/superficies";
import type { Malha } from "../../aeronave/estrutura/malha";
import { numero } from "../base";
import { receitaDa } from "../geradores/registro";
import { aplicar, compor, girar, inverso, PARADO, type Lugar, type M3 } from "../lugar";
import { ehReceita, type PecaDaReceita, type Receita } from "../receita";
import type { Furo, Registro, V3 } from "../tipos";
import { analisar, circuloDe, girarPonto, mecanismo, movelEm, noCirculo, servoEm, type Cinematica, type Mecanismo } from "./cinematica";
import { gerarHorn, noQuadro, peleNoQuadro, type HornPronto, type QuadroDoHorn } from "./horn";
import { cruz, girarEm, mais, norma, paraFora, ponto, unitario, type Pele } from "./pele";
import { conferirCampos, ErroComando, type ConjuntoComando, type Ponta } from "./tipos";

/** Limites dos avisos, todos [escolha]: regra prática nossa, sem ensaio. */
export const LIMITES = {
  /** ° mínimos de transmissão no trecho usado */
  transmissao: 40,
  /** mm entre a haste e a pele */
  folgaDaHaste: 1,
  /** ° que a haste sai do plano de giro em cada ponta */
  desvio: { dobraZ: 10, garfo: 12, rotula: 25 } as Record<Ponta, number>,
  /** mm de asa (pele) que precisam sobrar atrás do servo */
  sobraDoServo: 1,
  /** mm entre o horn e a lateral da móvel */
  lateral: 1,
};

export type CodigoAviso =
  | "travou" | "cursoCurto" | "transmissao" | "hasteNaPele" | "hornNaAsa" | "cursoDaMovel" | "movelTorta" | "desvioDaPonta"
  | "servoAtravessa" | "servoNaMovel" | "poucosParafusos" | "estrias";
export interface AvisoComando { codigo: CodigoAviso; texto: string }

/** Furo de fixação do servo contra a pele. */
export interface FixacaoNaPele { ponto: V3; direcao: V3; d: number; /** mm de vão entre a aba e a pele ali */ vao: number }

export interface LugaresDoConjunto { servo: Lugar; braco: Lugar; haste: Lugar; horn: Lugar }

export interface ConjuntoPronto {
  /** receitas para a tela (`malhaDaReceita`), cada uma no sistema local dela */
  receitas: { servo: Receita; braco: Receita; haste: PecaDaReceita[] };
  /** já na asa, com a móvel sem deflexão; `lugares.horn` é o movimento rígido que ela sofre */
  horn: HornPronto;
  haste: { comprimento: number; /** com ajuste próprio, o tamanho que alinharia a móvel */ alinhada: number };
  /** com o servo em `g` °; null = travado */
  em(g: number): LugaresDoConjunto | null;
  /** com a móvel em `d` ° (positivo = fuga para baixo); null = não alcança */
  naDeflexao(d: number): LugaresDoConjunto | null;
  mecanismo: Mecanismo;
  cinematica: Cinematica;
  /** menor vão entre a haste e a pele no trecho usado (mm; negativo = entra) */
  folgaDaHaste: number;
  /** o que o berço da asa (B13) recebe, junto com `receitas.servo.apoio` e `em(0).servo` */
  apoio: {
    /** encaixe do braço levado à pele, e a perpendicular para fora */
    pele: { ponto: V3; normal: V3 };
    fixacao: FixacaoNaPele[];
    /** caminho do furo do braço no curso inteiro, a cada 5° */
    varredura: V3[];
    /** força da haste no braço por N·m do servo, com ele parado (N) */
    carga: { ponto: V3; forca: V3 };
    /** mm de asa que sobram atrás do corpo do servo */
    sobra: number;
  };
  avisos: AvisoComando[];
}

/** As fichas do documento que o conjunto usa. */
export interface Fichas { servo: Registro | undefined; braco?: Registro }

const colunas = (x: V3, y: V3, z: V3): M3 => [0, 1, 2].map((i) => [x[i], y[i], z[i]]) as M3;
const br = (v: number, casas = 1) => (Math.round(v * 10 ** casas) / 10 ** casas + 0).toLocaleString("pt-BR", { maximumFractionDigits: casas }).replace("-", "−");

/** Braço sem ficha: placa lisa com um furo na distância pedida; as medidas são desenho nosso. */
export function bracoGenerico(raio: number): Registro {
  const v = (x: number) => ({ v: x, f: 1, t: "estimado" as const, aprox: true as const }), espessura = 1.8;
  return {
    id: "braco:proprio:generico:1", categoria: "braco", forma: "simples", fabricante: "próprio", modelo: "genérico", estado: "rascunho", revisao: 1,
    fontes: [{ id: 1, especie: "medicao", titulo: "Medidas de desenho do WJCAD, sem fabricante", data: "2026-12-28", oficial: false }],
    p: { espessura: v(espessura), comprimentoUtil: v(raio), altura: v(4), cuboDiametro: v(Math.min(7, raio)) },
    furos: { ...v(0), v: [{ x: raio, y: 4 - espessura, z: 0, d: 1.5, uso: "acionamento" }] },
  };
}

function receitaOuErro(r: Registro | undefined, nome: string): Receita {
  const x = receitaDa(r);
  if (!ehReceita(x)) throw new ErroComando(`${nome}: ${x.falta.join("; ")}.`);
  return x;
}

/** Lugar do servo apoiado na pele: as abas (em pé) ou a lateral (deitado) seguem a inclinação média dela sob a peça. */
function assentar(pele: Pele, eixo: SuperficiePronta["eixo"], c: ConjuntoComando["servo"], servo: Receita) {
  const { face } = c, f = paraFora(face), enc = (servo.encaixe ?? PARADO).t, emPe = c.montagem === "emPe";
  const [xa, xf] = pele.corda(c.s), x = xa + ((xf - xa) * c.corda) / 100, alvo: V3 = [x, pele.altura(x, c.s, face), c.s];
  const corpo = servo.apoio.blocos.filter((b) => b.que === "corpo"), lim = (i: 0 | 1 | 2, s: 1 | -1) => s * Math.max(...corpo.map((b) => s * b.centro[i] + b.meia[i]));
  // a peça vista de fora: retângulo em volta do encaixe, no comprimento do servo (u) e na outra direção (v)
  const u0 = lim(0, -1) - enc[0], u1 = lim(0, 1) - enc[0], [v0, v1] = emPe ? [lim(2, -1), lim(2, 1)] : [lim(1, -1) - enc[1], lim(1, 1) - enc[1]];
  const naPele = (p: V3): V3 => [p[0], pele.altura(p[0], p[2], face), p[2]];
  let n = pele.normal(x, c.s, face), X: V3 = eixo.e1, V: V3 = eixo.a, cantos: V3[] = [];
  for (let i = 0; i < 6; i++) {
    X = girarEm(unitario(mais(eixo.e1, n, -ponto(eixo.e1, n))), n, c.giro);
    V = emPe ? cruz(X, n) : (() => { const a = mais(eixo.a, n, -ponto(eixo.a, n)); return girarEm(mais([0, 0, 0], unitario(a), c.lado === "ponta" ? 1 : -1), n, c.giro); })();
    // deitado, o comprimento fica perpendicular ao eixo do servo
    if (!emPe) X = unitario(mais(X, V, -ponto(X, V)));
    cantos = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => naPele(mais(mais(alvo, X, u), V, v)));
    const k = unitario(cruz(mais(cantos[2], cantos[0], -1), mais(cantos[3], cantos[1], -1)));
    n = k[1] * f > 0 ? k : mais([0, 0, 0], k, -1);
  }
  X = unitario(mais(X, n, -ponto(X, n)));
  V = unitario(mais(mais(V, n, -ponto(V, n)), X, -ponto(V, X)));
  // toca no ponto mais alto da pele (abas por fora) ou no mais fundo (lateral por dentro)
  const alturas = [0, 0.25, 0.5, 0.75, 1].flatMap((i) => [0, 0.5, 1].map((j) => ponto(mais(naPele(mais(mais(alvo, X, u0 + (u1 - u0) * i), V, v0 + (v1 - v0) * j)), alvo, -1), n)));
  const nivel = (emPe ? Math.max(...alturas) : Math.min(...alturas)) + c.altura;
  // em pé: Y local = perpendicular, com o assento no nível. Deitado: Y local = eixo do servo, com a lateral no nível
  const Y = emPe ? n : V, Z = cruz(X, Y), r = colunas(X, Y, Z), so: Lugar = { r, t: [0, 0, 0] };
  const local: V3 = emPe ? [enc[0], servo.apoio.assento.ponto[1], 0] : [enc[0], enc[1], 0], meiaLargura = emPe ? 0 : lim(2, 1);
  const t = mais(mais(alvo, n, nivel - meiaLargura), girar(so, local), -1);
  return { lugar: { r, t } as Lugar, normal: n, ponto: alvo, corpo };
}

/** Peças da haste no sistema dela: X do braço para o horn, origem no furo do braço. */
function desenharHaste(L: number, c: ConjuntoComando["haste"], furoDoHorn: number): PecaDaReceita[] {
  const d = c.diametro, r = d / 2, aco = 0xa8adb3, ponta = 0x50555c, m = Math.min(L / 4, 9);
  const arame = (de: number, ate: number): PecaDaReceita => ({ nome: "haste", cor: aco, p: { tipo: "cilindro", de: [de, 0, 0], ate: [ate, 0, 0], raio: r } });
  if (c.pontas === "dobraZ") {
    // a dobra passa pelo furo e a haste corre ao lado da peça
    const w = Math.max(2, 1.5 * d), pino = (x: number): PecaDaReceita => ({ nome: "dobra", cor: aco, ilustrativa: true, p: { tipo: "cilindro", de: [x, 0, -w], ate: [x, 0, w], raio: r } });
    return [arame(-r, L + r), pino(0), pino(L)];
  }
  const l = Math.max(1.6 * d, furoDoHorn + 1), bloco = (x: number, s: 1 | -1): PecaDaReceita[] => c.pontas === "rotula"
    ? [{ nome: "terminal esférico", cor: ponta, ilustrativa: true, p: { tipo: "cilindro", de: [x, 0, -l / 2], ate: [x, 0, l / 2], raio: l } }]
    : [-1, 1].map((k): PecaDaReceita => ({ nome: "garfo", cor: ponta, ilustrativa: true, p: { tipo: "caixa", centro: [x + (s * m) / 2, 0, k * 1.8], meia: [m / 2 + l / 2, l / 2, 0.6] } }));
  return [arame(c.pontas === "garfo" ? m * 0.6 : 0, L - (c.pontas === "garfo" ? m * 0.6 : 0)), ...bloco(0, 1), ...bloco(L, -1)];
}

interface Pecas { servo: Receita; braco: Receita; furo: Furo; rBraco: number; yFuro: number; fichaBraco: Registro }
/** Receitas e o furo do braço em uso: não mudam no arraste. */
function lerPecas(c: ConjuntoComando, fichas: Fichas): Pecas {
  if (c.braco.ficha && !fichas.braco) throw new ErroComando("A ficha do braço não está no arquivo.");
  const servo = receitaOuErro(fichas.servo, "Servo"), fichaBraco = c.braco.ficha ? fichas.braco! : bracoGenerico(c.braco.raio), braco = receitaOuErro(fichaBraco, "Braço");
  const furos = braco.apoio.furos.filter((x) => x.uso === "acionamento").sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const furo: Furo | undefined = furos[c.braco.ficha ? c.braco.furo ?? furos.length - 1 : 0];
  if (!furo) throw new ErroComando(`Braço: ele só tem ${furos.length} furos.`);
  return { servo, braco, furo, fichaBraco, rBraco: Math.hypot(furo.x, furo.z), yFuro: furo.y + (numero(fichaBraco, "espessura") ?? 0) / 2 };
}

/** Servo assentado e braço parado, com o horn alinhado com ele. A montagem e o limite do arraste usam esta mesma conta. */
function posicionar(pele: Pele, sup: SuperficiePronta, c: ConjuntoComando, { servo, rBraco, yFuro }: Pecas) {
  const { eixo } = sup, { face } = c.servo, f = paraFora(face);
  const assento = assentar(pele, eixo, c.servo, servo), S = assento.lugar, E = compor(S, servo.encaixe ?? PARADO), u = girar(E, [0, 1, 0]);
  const centro = aplicar(E, [0, yFuro, 0]);

  // ---- braço parado: perpendicular à haste, que por sua vez aponta para o horn alinhado com o braço
  const quadroEm = (t: number): QuadroDoHorn => ({ origem: mais(eixo.origem, eixo.a, t), x: eixo.e1, h: mais([0, 0, 0], eixo.e2, f), w: eixo.a, face });
  const alturaFuro = c.horn.raio + c.horn.furo * c.horn.passo, tDe = (A: V3) => ponto(mais(A, eixo.origem, -1), eixo.a) + c.horn.desvio;
  const preferida = c.servo.montagem === "emPe" ? mais([0, 0, 0], eixo.a, c.servo.lado === "ponta" ? 1 : -1) : assento.normal;
  let dir = cruz(u, eixo.e1), A: V3 = centro, B: V3 = centro;
  for (let i = 0; i < 60; i++) {
    const s = ponto(dir, preferida) >= 0 ? 1 : -1;
    dir = girarEm(mais([0, 0, 0], unitario(dir), s), u, i < 59 ? 0 : c.braco.neutro);
    A = mais(centro, dir, rBraco);
    B = noQuadro(quadroEm(tDe(A)), c.horn.recuo, alturaFuro, 0);
    if (i < 59) dir = cruz(u, unitario(mais(B, A, -1)));
  }
  const t = tDe(A), quadro = quadroEm(t);
  return { assento, S, E, u, centro, A, B, t, quadro };
}

/** O horn no lugar dele; lança `ErroComando` quando não cabe na móvel. */
function colocarHorn(pele: Pele, sup: SuperficiePronta, c: ConjuntoComando, t: number, quadro: QuadroDoHorn): HornPronto {
  const { eixo } = sup, { face } = c.servo;
  const meia = c.horn.base.largura / 2, lateral = sup.sup.folga + LIMITES.lateral;
  const cabe = t - meia >= lateral && t + meia <= eixo.comprimento - lateral;
  if (!cabe) throw new ErroComando(`O horn cai fora do ${sup.nome}: ele fica a ${br(t)} mm da ponta de dentro da dobradiça, que tem ${br(eixo.comprimento)} mm. Leve o servo para o meio dele ou ajuste o desvio do horn.`);
  // a móvel levanta para o lado do horn quando ele está em cima
  const horn = gerarHorn(pele, quadro, c.horn, face === "baixo" ? c.deflexao.sobe : c.deflexao.desce, sup.sup.folga);
  if (sup.movel.planos.some((p) => [...horn.borda, ...horn.base.secoes.flat()].some((q) => ponto(p.n, q) < p.d + LIMITES.lateral))) throw new ErroComando(`O horn passa da lateral do ${sup.nome}: leve o servo para o meio dele.`);
  return horn;
}

/**
 * Monta tudo. `sup` = a superfície como sai de `prepararSuperficies`; `fichas` = as do documento.
 * Medida impossível lança `ErroComando` com o motivo; o que dá para montar mas não serve sai em `avisos`.
 */
export function montarConjunto(pele: Pele, sup: SuperficiePronta, c: ConjuntoComando, fichas: Fichas): ConjuntoPronto {
  const erro = conferirCampos(c);
  if (erro) throw new ErroComando(erro);
  if (sup.tipo.forma !== "articulada") throw new ErroComando(`O conjunto de comando ainda não vale para ${sup.nome}: só para superfície articulada (aileron, flap simples, profundor, leme).`);
  if (c.servo.s > pele.semi) throw new ErroComando(`O servo fica fora da asa: a ponta está a ${br(pele.semi)} mm da raiz.`);
  const pecas = lerPecas(c, fichas), { servo, braco, furo, fichaBraco } = pecas, { eixo } = sup, { face } = c.servo, avisos: AvisoComando[] = [], avisar = (codigo: CodigoAviso, texto: string) => void avisos.push({ codigo, texto });
  const { assento, S, E, u, centro, A, B, t, quadro } = posicionar(pele, sup, c, pecas), horn = colocarHorn(pele, sup, c, t, quadro);

  // ---- mecanismo: círculos no sentido da deflexão (positivo = fuga para baixo)
  const m90 = matrizDaDeflexao(sup, 90), desce = mais(m90.map((l) => l[0] * (eixo.origem[0] + eixo.e1[0]) + l[1] * (eixo.origem[1] + eixo.e1[1]) + l[2] * (eixo.origem[2] + eixo.e1[2]) + l[3]) as V3, eixo.origem, -1);
  const aMovel = mais([0, 0, 0], eixo.a, ponto(cruz(eixo.e1, desce), eixo.a) > 0 ? 1 : -1);
  const kServo = circuloDe(A, centro, u), kMovel = circuloDe(B, eixo.origem, aMovel), alinhada = norma(mais(B, A, -1));
  if (alinhada < 4 * c.haste.diametro + 6) throw new ErroComando(`Sobram só ${br(alinhada)} mm entre o braço e o horn: leve o servo para a frente.`);
  const mec = mecanismo(kServo, kMovel, c.haste.comprimento), cin = mec && analisar(mec, c.servo.curso, c.deflexao);
  if (!mec || !cin) throw new ErroComando(`A haste de ${br(c.haste.comprimento ?? 0)} mm não liga o braço ao horn: a que deixa a superfície alinhada tem ${br(alinhada)} mm.`);

  // ---- lugares
  const ang = (v: V3) => Math.atan2(-v[2], v[0]), voltaE = inverso(E), parado = ang(girar(voltaE, mais(A, centro, -1))) - ang([furo.x, 0, furo.z]);
  const lugares = (g: number, d: number): LugaresDoConjunto => {
    const a = noCirculo(kServo, g), b = noCirculo(kMovel, d), x = unitario(mais(b, a, -1)), k = unitario(mais(eixo.a, x, -ponto(eixo.a, x))), w = parado + (g * Math.PI) / 180, cs = Math.cos(w), sn = Math.sin(w);
    const o = girarPonto([0, 0, 0], eixo.origem, aMovel, d), col = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((v) => girarEm(v, aMovel, d)) as [V3, V3, V3];
    return { servo: S, braco: compor(E, { r: [[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]], t: [0, 0, 0] }), haste: { r: colunas(x, cruz(k, x), k), t: a }, horn: { r: colunas(...col), t: o } };
  };
  const em = (g: number) => { const d = movelEm(mec, g); return d === null ? null : lugares(g, d); };
  const naDeflexao = (d: number) => { const g = servoEm(mec, d); return g === null ? null : em(g); };

  // ---- trecho usado, para conferir folgas
  const { sobe, desce: baixa } = cin.servoPara, sinal = cin.sentido, fimSobe = sobe ?? extremo(-sinal as 1 | -1), fimDesce = baixa ?? extremo(sinal);
  function extremo(l: 1 | -1): number {
    const morto = cin!.pontoMorto.filter((g) => g * l > 0).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    return morto ?? cin!.livre[l > 0 ? 1 : 0];
  }
  const passos = Array.from({ length: 21 }, (_, i) => fimSobe + ((fimDesce - fimSobe) * i) / 20);

  const folgaEm = (p: V3, d: number): number => {
    // atrás da dobradiça a pele é a da móvel: leva o ponto de volta à posição sem deflexão
    const atras = ponto(mais(p, eixo.origem, -1), eixo.e1) > 0, q = atras ? girarPonto(p, eixo.origem, aMovel, -d) : p, [x0, x1] = pele.corda(Math.max(0, Math.min(pele.semi, q[2])));
    return q[0] < x0 || q[0] > x1 || q[2] < 0 || q[2] > pele.semi ? Infinity : pele.folga(q, face);
  };
  // quina da asa na frente da móvel: onde a abertura corta a pele
  const [ab0, ab1] = sup.abertura.secoes, raioDaAbertura = (x: number) => ab0.raio + ((ab1.raio - ab0.raio) * (x - sup.abertura.t[0])) / (sup.abertura.t[1] - sup.abertura.t[0]), rAb = raioDaAbertura(t), h0 = peleNoQuadro(pele, quadro, 0, 0);
  const labio = Math.sqrt(Math.max(0, rAb * rAb - h0 * h0)), hLabio = peleNoQuadro(pele, quadro, -labio, 0);
  let folgaDaHaste = Infinity, desvio = 0, hornNaAsa = Infinity;
  for (const g of passos) {
    const d = movelEm(mec, g);
    if (d === null) continue;
    const a = noCirculo(kServo, g), b = noCirculo(kMovel, d), v = mais(b, a, -1), x = unitario(v);
    for (let i = 0; i <= 24; i++) folgaDaHaste = Math.min(folgaDaHaste, folgaEm(mais(a, v, i / 24), d) - c.haste.diametro / 2);
    desvio = Math.max(desvio, ...[u, eixo.a].map((n) => (Math.asin(Math.min(1, Math.abs(ponto(x, n)))) * 180) / Math.PI));
    for (const p of horn.borda) {
      const q = girarPonto(p, eixo.origem, aMovel, d), r = mais(q, eixo.origem, -1), px = ponto(r, eixo.e1);
      // entre a borda da asa e a dobradiça há o vão da abertura: ali o que conta é a distância à quina
      hornNaAsa = Math.min(hornNaAsa, px < -labio ? pele.folga(q, face) : Math.hypot(px + labio, ponto(r, quadro.h) - hLabio));
    }
  }

  // ---- avisos
  const alcance = (v: number, para: string) => `${br(Math.abs(v))}° para ${para}`, usados: [number | null, number, number, string][] = [[sobe, c.deflexao.sobe, cin.alcance[0], "cima"], [baixa, c.deflexao.desce, cin.alcance[1], "baixo"]];
  for (const [tem, pedido, chega, para] of usados) if (tem === null) {
    const l = (para === "baixo" ? sinal : -sinal) as 1 | -1, trava = l > 0 ? cin.trava.mais : cin.trava.menos, morto = cin.pontoMorto.some((g) => g * l > 0);
    if (morto) avisar("travou", `O braço chega ao ponto morto com o servo a ${br(Math.abs(extremo(l)))}° e a superfície volta: ela para em ${alcance(chega, para)}, e o pedido é ${br(pedido)}°. Use um braço mais curto ou um furo mais perto da dobradiça.`);
    else if (trava !== null) avisar("travou", `O comando trava com o servo a ${br(Math.abs(trava))}°: a superfície para em ${alcance(chega, para)}, e o pedido é ${br(pedido)}°. Use um braço mais curto ou um furo mais longe da dobradiça.`);
    else avisar("cursoCurto", `O curso do servo não alcança o pedido: a superfície vai até ${alcance(chega, para)}, e o pedido é ${br(pedido)}°. Use um braço mais longo ou um furo mais perto da dobradiça.`);
  } else {
    // alcança, mas o fim do curso do servo passa do ponto em que trava
    const l = tem > 0 ? 1 : -1, trava = l > 0 ? cin.trava.mais : cin.trava.menos;
    if (trava !== null) avisar("travou", `Se o servo passar de ${br(Math.abs(trava))}° para esse lado, o comando trava. O pedido usa ${br(Math.abs(tem))}°: limite o curso no rádio.`);
  }
  const pior = Math.min(cin.transmissaoMinima, cin.transmissaoMinimaBraco);
  if (pior < LIMITES.transmissao) avisar("transmissao", `O ângulo de transmissão cai a ${br(pior)}° ${cin.transmissaoMinima <= cin.transmissaoMinimaBraco ? "no horn" : "no braço"} (mínimo ${LIMITES.transmissao}°): a haste empurra quase alinhada com ele.`);
  if (folgaDaHaste < LIMITES.folgaDaHaste) avisar("hasteNaPele", folgaDaHaste < 0 ? `A haste entra ${br(-folgaDaHaste)} mm na pele. Aumente a distância do furo do horn ou o braço, ou suba o servo.` : `A haste passa a só ${br(folgaDaHaste)} mm da pele (mínimo ${LIMITES.folgaDaHaste} mm).`);
  if (hornNaAsa < 0.5 * sup.sup.folga) avisar("hornNaAsa", `O horn encosta na borda da asa dentro do curso pedido (${br(hornNaAsa, 2)} mm).`);
  const passa = -c.deflexao.sobe < sup.livre[0] ? sup.livre[0] : c.deflexao.desce > sup.livre[1] ? sup.livre[1] : null;
  if (passa !== null) avisar("cursoDaMovel", `O ${sup.nome} encosta na asa a ${br(Math.abs(passa))}° para ${passa < 0 ? "cima" : "baixo"}, antes do pedido.`);
  if (Math.abs(cin.parado.movel) > 0.5) avisar("movelTorta", `Com o servo parado a superfície fica a ${br(Math.abs(cin.parado.movel))}° para ${cin.parado.movel > 0 ? "baixo" : "cima"}: a haste alinhada tem ${br(alinhada)} mm.`);
  if (desvio > LIMITES.desvio[c.haste.pontas]) avisar("desvioDaPonta", `A haste sai ${br(desvio)}° do plano de giro, e esta ponta aceita ${LIMITES.desvio[c.haste.pontas]}°. Alinhe o horn com o braço ou use terminal esférico.`);

  const cantos = assento.corpo.flatMap((b) => [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => aplicar(S, [b.centro[0] + i * b.meia[0], b.centro[1] + j * b.meia[1], b.centro[2] + k * b.meia[2]])))));
  const outra = face === "cima" ? "baixo" : "cima", sobra = Math.min(...cantos.map((p) => -pele.folga(p, outra)));
  if (sobra < LIMITES.sobraDoServo) avisar("servoAtravessa", sobra < 0 ? `O servo passa ${br(-sobra)} mm da outra pele da asa. Leve-o para onde ela é mais grossa, deite-o ou use um menor.` : `Sobra só ${br(sobra)} mm de asa atrás do servo.`);
  const avanca = Math.max(...cantos.filter((p) => pele.folga(p, face) < 0.5).map((p) => { const v = mais(p, eixo.origem, -1); return ponto(v, eixo.e1) + raioDaAbertura(ponto(v, eixo.a)); }));
  if (avanca > 0) avisar("servoNaMovel", `O servo entra ${br(avanca)} mm no vão do ${sup.nome}: leve-o para a frente.`);

  const fixacao = c.servo.montagem === "emPe" ? servo.apoio.furos.filter((x) => x.uso === "fixacao").map((x): FixacaoNaPele => { const p = aplicar(S, [x.x, servo.apoio.assento.ponto[1], x.z]); return { ponto: p, direcao: mais([0, 0, 0], assento.normal, -1), d: x.d, vao: pele.folga(p, face) }; }) : [];
  if (c.servo.montagem === "emPe" && fixacao.length < 4) avisar("poucosParafusos", fixacao.length ? `Este servo tem ${fixacao.length} furos de fixação, e não 4.` : "A ficha do servo não diz a furação: sem ela não há como parafusar direto na asa.");
  const e1 = numero(fichas.servo!, "estrias"), e2 = numero(fichaBraco, "estrias");
  if (e1 !== undefined && e2 !== undefined && e1 !== e2) avisar("estrias", `O braço tem ${br(e2)} estrias e o servo, ${br(e1)}: não encaixam.`);

  const varredura = Array.from({ length: 2 * Math.ceil(c.servo.curso / 5) + 1 }, (_, i, l = 2 * Math.ceil(c.servo.curso / 5)) => noCirculo(kServo, -c.servo.curso + (2 * c.servo.curso * i) / l));
  return {
    receitas: { servo, braco, haste: desenharHaste(mec.haste, c.haste, c.horn.furoDiametro) }, horn, haste: { comprimento: mec.haste, alinhada }, em, naDeflexao, mecanismo: mec, cinematica: cin, folgaDaHaste,
    apoio: { pele: { ponto: assento.ponto, normal: assento.normal }, fixacao, varredura, carga: { ponto: A, forca: mais([0, 0, 0], unitario(mais(B, A, -1)), cin.parado.forca) }, sobra }, avisos,
  };
}

// ---------- arraste ----------

/** mm de sobra no limite, para o número arredondado na tela ainda caber [escolha] */
const SOBRA_DO_LIMITE = 0.1;

/**
 * mm da raiz entre os quais o servo pode andar, na posição da corda em que está, com o horn dentro da móvel;
 * null = não cabe em lugar nenhum. Muda com a corda: na dobradiça enflechada o horn anda ao recuar o servo.
 */
export function limitesDoArraste(pele: Pele, sup: SuperficiePronta, c: ConjuntoComando, fichas: Fichas): [number, number] | null {
  const pecas = lerPecas(c, fichas), com = (s: number): ConjuntoComando => ({ ...c, servo: { ...c.servo, s } }), em = (s: number) => posicionar(pele, sup, com(s), pecas).t;
  const margem = c.horn.base.largura / 2 + sup.sup.folga + LIMITES.lateral + SOBRA_DO_LIMITE, [m0, m1] = [margem, sup.eixo.comprimento - margem];
  if (m0 > m1) return null;
  /** o último ponto bom entre um bom e um ruim */
  const borda = (bom: number, ruim: number, serve: (s: number) => boolean): number => { if (serve(ruim)) return ruim; for (let i = 0; i < 30; i++) { const x = (bom + ruim) / 2; if (serve(x)) bom = x; else ruim = x; } return bom; };
  const a = borda(pele.semi, 0, (s) => em(s) >= m0), b = borda(0, pele.semi, (s) => em(s) <= m1);
  if (!(a < b) || em(a) < m0 || em(b) > m1) return null;
  // o horn ainda pode não caber por outro motivo perto de uma ponta (lateral inclinada, móvel curta demais para a base)
  const cabe = (s: number): boolean => { try { const p = posicionar(pele, sup, com(s), pecas); colocarHorn(pele, sup, com(s), p.t, p.quadro); return true; } catch (e) { if (e instanceof ErroComando) return false; throw e; } };
  if (cabe(a) && cabe(b)) return [a, b];
  const pontos = Array.from({ length: 41 }, (_, i) => a + ((b - a) * i) / 40), bons = pontos.map(cabe), perto = pontos.reduce((m, s, i) => (bons[i] && (m < 0 || Math.abs(s - c.servo.s) < Math.abs(pontos[m] - c.servo.s)) ? i : m), -1);
  if (perto < 0) return null;
  let i = perto, j = perto;
  while (i > 0 && bons[i - 1]) i--;
  while (j < 40 && bons[j + 1]) j++;
  return [i ? borda(pontos[i], pontos[i - 1], cabe) : a, j < 40 ? borda(pontos[j], pontos[j + 1], cabe) : b];
}

/**
 * Arraste do servo: `destino` = onde o encaixe do braço foi solto, visto de fora da asa (X e S das contas).
 * Muda só o lugar dele, preso ao vão da móvel; braço, haste e horn vão junto e guardam os ajustes. Se o horn não cabe
 * em lugar nenhum naquela posição da corda, devolve `c` como estava.
 */
export function moverServo(pele: Pele, sup: SuperficiePronta, c: ConjuntoComando, destino: { x: number; s: number }, fichas: Fichas): ConjuntoComando {
  const naCorda = (s: number): ConjuntoComando => { const [a, b] = pele.corda(s); return { ...c, servo: { ...c.servo, s, corda: Math.min(90, Math.max(5, (100 * (destino.x - a)) / (b - a))) } }; };
  const livre = naCorda(Math.min(pele.semi, Math.max(0, destino.s))), l = limitesDoArraste(pele, sup, livre, fichas);
  return l ? { ...livre, servo: { ...livre.servo, s: Math.min(l[1], Math.max(l[0], livre.servo.s)) } } : c;
}

// ---------- sistema da asa ----------

type Eixos = Parameters<typeof daAsa>[0];
/** Lugar no sistema da asa (`FeatureComponente.pose` com `em`). Na metade −Z sai o mesmo produto, não a peça invertida: vale para o que é simétrico em Z = 0 local. */
export function naAsa(l: Lugar, eixos: Eixos): Lugar {
  const M = daAsa(eixos), t = M(l.t), cols = [0, 1, 2].map((j) => M([l.r[0][j], l.r[1][j], l.r[2][j]])) as [V3, V3, V3];
  if (ponto(cruz(cols[0], cols[1]), cols[2]) < 0) cols[2] = mais([0, 0, 0], cols[2], -1);
  return { r: colunas(...cols), t };
}
/** Malha já nas contas (o horn) no sistema da asa; na metade espelhada o sentido dos triângulos volta para fora. */
export function malhaNaAsa(m: Malha, eixos: Eixos): Malha {
  const M = daAsa(eixos), pos = new Float32Array(m.pos.length), tri = new Uint32Array(m.tri);
  for (let i = 0; i < pos.length; i += 3) pos.set(M([m.pos[i], m.pos[i + 1], m.pos[i + 2]]), i);
  const [x, y, z] = [M([1, 0, 0]), M([0, 1, 0]), M([0, 0, 1])];
  if (ponto(cruz(x, y), z) < 0) for (let i = 0; i < tri.length; i += 3) [tri[i + 1], tri[i + 2]] = [tri[i + 2], tri[i + 1]];
  return { pos, tri };
}
