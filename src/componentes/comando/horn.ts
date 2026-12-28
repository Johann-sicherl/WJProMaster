// Horn nosso, paramétrico, fundido à superfície móvel: base que acompanha a pele e placa com furos. Conta pura.
//
// Sistema do horn: x para a fuga, h para fora da pele, w ao longo da dobradiça; origem no eixo dela. A placa fica no
// plano perpendicular ao eixo, então o furo gira sem sair do plano da haste. Sai uma malha só, fechada, e as medidas
// para o kernel refazer o sólido exato (`base` por duas seções, `placa` por contorno e furos).

import type { Malha } from "../../aeronave/estrutura/malha";
import { circulo, type P2 } from "../receita";
import type { V3 } from "../tipos";
import { mais, paraFora, ponto, type Face, type Pele } from "./pele";
import { ErroComando, type ConjuntoComando } from "./tipos";

/** Material em volta de cada furo (mm) [escolha] */
export const EM_VOLTA = 2;
/** Do ponto mais perto da pele até o furo, para a ponta da haste caber (mm) [escolha] */
export const SOBRE_A_PELE = 1.5;
/** Folga (mm) entre o pé do horn e a borda da asa com a móvel no fim do curso, além da folga da superfície [escolha] */
const PE = 0.3;
const CELULAS = 10;

export interface QuadroDoHorn { origem: V3; x: V3; h: V3; w: V3; face: Face }
export const noQuadro = (q: QuadroDoHorn, x: number, h: number, w: number): V3 => mais(mais(mais(q.origem, q.x, x), q.h, h), q.w, w);

/** Altura da pele no sistema do horn. `outra` = a pele do lado oposto (sai negativa). */
export function peleNoQuadro(pele: Pele, q: QuadroDoHorn, x: number, w: number, outra = false): number {
  const face: Face = outra ? (q.face === "cima" ? "baixo" : "cima") : q.face, f = paraFora(q.face);
  let h = 0;
  for (let i = 0; i < 40; i++) {
    const p = noQuadro(q, x, h, w), erro = (p[1] - pele.altura(p[0], p[2], face)) * f;
    h -= erro;
    if (Math.abs(erro) < 1e-10) break;
  }
  return h;
}

export interface HornPronto {
  malha: Malha;
  /** para o kernel: seções da base em w = −largura/2 e +largura/2, ponto a ponto (superfície regrada entre elas) */
  base: { secoes: [V3[], V3[]] };
  /** para o kernel: placa entre w = −espessura/2 e +espessura/2; pontos [x, h]. O pé fica dentro da base. */
  placa: { quadro: QuadroDoHorn; contorno: P2[]; furos: { x: number; h: number; d: number }[]; espessura: number };
  /** centro de cada furo, com a móvel sem deflexão */
  furos: V3[];
  /** mm da pele ao centro de cada furo */
  sobreAPele: number[];
  /** trecho da corda que a base ocupa, a partir da dobradiça */
  pe: [number, number];
  /** pontos do contorno de fora, para conferir contra a asa */
  borda: V3[];
}

/** Onde a base começa: a móvel gira `g` ° para o lado do horn sem o pé alcançar a borda da asa. */
export const comecoDaBase = (h: number, g: number, folga: number): number => Math.max(1, h * Math.tan((g * Math.PI) / 360) + folga + PE);

export function gerarHorn(pele: Pele, q: QuadroDoHorn, c: ConjuntoComando["horn"], giro: number, folga: number): HornPronto {
  const { espessura: e, base: b, recuo: xc } = c, br = (v: number) => v.toFixed(1).replace(".", ",");
  const altura = (x: number, w: number) => peleNoQuadro(pele, q, x, w), h0 = altura(0, 0);
  const x0 = comecoDaBase(h0, giro, folga), x1 = x0 + b.comprimento, ws = [-b.largura / 2, -e / 2, e / 2, b.largura / 2];
  // a fuga também é enflechada: anda pela linha da corda até encontrá-la
  const ate = Math.min(...ws.map((w) => { const p = noQuadro(q, 0, 0, w); let x = 0; for (let i = 0; i < 20; i++) x = (pele.corda(p[2] + x * q.x[2])[1] - p[0]) / q.x[0]; return x; }));
  if (x1 > 0.9 * ate) throw new ErroComando(`A base do horn vai até ${br(x1)} mm da dobradiça, e ali ela só cabe até ${br(0.9 * ate)} mm. Diminua o comprimento da base.`);

  // grade ao longo da corda; o meio da placa (linha dos furos) entra nela quando cai sobre o pé
  const pes = Array.from({ length: CELULAS + 1 }, (_, i) => x0 + (b.comprimento * i) / CELULAS), i0 = 1;
  if (xc > pes[1] && xc < pes[CELULAS - 1]) {
    const k = pes.reduce((m, x, i) => (Math.abs(x - xc) < Math.abs(pes[m] - xc) ? i : m), 0);
    if (k > 1 && k < CELULAS - 1) pes[k] = xc; else pes.splice(k <= 1 ? 2 : CELULAS - 1, 0, xc);
  }
  const i1 = pes.length - 2;
  const fundo = ws.map((w) => pes.map((x) => { const h = altura(x, w), grosso = h - peleNoQuadro(pele, q, x, w, true); return h - Math.min(b.raiz, 0.5 * grosso); }));
  const topo = ws.map((w) => pes.map((x) => altura(x, w) + b.altura));

  // placa: envoltória do material em volta dos furos e do pé
  const alturas = Array.from({ length: c.furos }, (_, i) => c.raio + i * c.passo), rm = c.furoDiametro / 2 + EM_VOLTA;
  const sobreAPele = alturas.map((h) => h - altura(xc, 0)), falta = c.furoDiametro / 2 + SOBRE_A_PELE + (xc + rm > x0 ? b.altura : 0) - sobreAPele[0];
  if (falta > 0) throw new ErroComando(`O primeiro furo do horn fica a ${br(Math.max(0, sobreAPele[0]))} mm da pele. Aumente a distância da dobradiça ao furo para ${br(Math.ceil((c.raio + falta) * 10) / 10)} mm.`);
  const frente: P2 = [pes[i0], topo[1][i0]], tras: P2 = [pes[i1], topo[1][i1]];
  const casca = envoltoria([frente, tras, ...[alturas[0], alturas[alturas.length - 1]].flatMap((h) => circulo(xc, h, 2 * rm))]);
  const iF = casca.indexOf(frente), iT = casca.indexOf(tras);
  if (iF < 0 || iT < 0) throw new ErroComando("A placa do horn não chega ao pé: aumente a distância da dobradiça ao furo ou a base.");
  // de trás para a frente por cima dos furos (anti-horário), sem os dois pés
  const cima: P2[] = [];
  for (let i = (iT + 1) % casca.length; i !== iF; i = (i + 1) % casca.length) cima.push(casca[i]);
  const cadeia = comCorte(comCorte([tras, ...cima, frente], xc, 1), xc, -1).slice(1, -1);

  // ---- malha: vértices por estação
  const pos: V3[] = [], tri: number[] = [];
  const por = (x: number, h: number, w: number) => pos.push(noQuadro(q, x, h, w)) - 1;
  const F = ws.map((w, j) => pes.map((x, i) => por(x, fundo[j][i], w))), T = ws.map((w, j) => pes.map((x, i) => por(x, topo[j][i], w)));
  const C = [ws[1], ws[2]].map((w) => cadeia.map(([x, h]) => por(x, h, w)));
  const rodas = alturas.map((h) => circulo(xc, h, c.furoDiametro)), R = [ws[1], ws[2]].map((w) => rodas.map((r) => r.map(([x, h]) => por(x, h, w))));
  /** parede entre dois anéis; o percurso é anti-horário em volta do material */
  const parede = (a: number[], d: number[], fechada: boolean) => { for (let i = 0; i < a.length - (fechada ? 0 : 1); i++) { const k = (i + 1) % a.length; tri.push(a[i], a[k], d[k], a[i], d[k], d[i]); } };
  const volta = (l: number[]) => [...l].reverse();
  for (const j of [0, 2]) parede([...F[j], ...volta(T[j])], [...F[j + 1], ...volta(T[j + 1])], true);
  const anel = (j: 1 | 2) => [...F[j], ...volta(T[j].slice(i1)), ...C[j - 1], ...volta(T[j].slice(0, i0 + 1))];
  parede(anel(1), anel(2), true);
  R[0].forEach((r, k) => parede(volta(r), volta(R[1][k]), true));
  // tampas da base nas duas pontas
  for (const [j, s] of [[0, -1], [3, 1]] as const) for (let i = 0; i + 1 < pes.length; i++) {
    const [m, n, o, p] = [F[j][i], F[j][i + 1], T[j][i + 1], T[j][i]];
    tri.push(...(s > 0 ? [m, n, o, m, o, p] : [m, o, n, m, p, o]));
  }
  // faces da placa: duas metades sem furo, separadas pela linha dos furos
  for (const [k, s] of [[0, -1], [1, 1]] as const) {
    const j = k + 1, borda = [...T[j].slice(i0, i1 + 1), ...C[k]], em = (v: number): P2 => { const p = mais(pos[v], q.origem, -1); return [ponto(p, q.x), ponto(p, q.h)]; };
    const naLinha = borda.filter((v) => Math.abs(em(v)[0] - xc) < 1e-7).sort((u, v) => em(u)[1] - em(v)[1]);
    if (naLinha.length !== 2) throw new ErroComando("A linha dos furos sai da placa do horn: diminua o recuo do furo.");
    const [pb, pt] = naLinha.map((v) => borda.indexOf(v)), roda = (de: number, ate: number) => { const l: number[] = []; for (let i = de; ; i = (i + 1) % borda.length) { l.push(borda[i]); if (i === ate) return l; } };
    const n4 = (r: number[]) => r.length / 4;
    // direita: sobe pela borda, desce pela linha passando pelo lado direito de cada furo; esquerda: o contrário
    const direita = [...roda(pb, pt), ...volta(R[k].flatMap((r) => [...r.slice(3 * n4(r)), ...r.slice(0, n4(r) + 1)]))];
    const esquerda = [...roda(pt, pb), ...R[k].flatMap((r) => volta(r.slice(n4(r), 3 * n4(r) + 1)))];
    for (const poli of [direita, esquerda]) for (const [a, d, f] of orelhas(poli, em)) tri.push(...(s > 0 ? [a, d, f] : [a, f, d]));
  }
  // com a haste embaixo, (x, h, w) é mão esquerda
  if (q.face === "baixo") for (let i = 0; i < tri.length; i += 3) [tri[i + 1], tri[i + 2]] = [tri[i + 2], tri[i + 1]];

  const secao = (j: 0 | 3) => [...F[j], ...volta(T[j])].map((v) => pos[v]);
  // o pé da placa desce até o meio da base, para o kernel unir sem face com face
  const meio = (i: number): P2 => [pes[i], (Math.max(fundo[1][i], fundo[2][i]) + Math.min(topo[1][i], topo[2][i])) / 2];
  return {
    malha: { pos: new Float32Array(pos.flat()), tri: new Uint32Array(tri) },
    base: { secoes: [secao(0), secao(3)] },
    placa: { quadro: q, contorno: [...pes.slice(i0, i1 + 1).map((_, i) => meio(i0 + i)), tras, ...cadeia, frente], furos: alturas.map((h) => ({ x: xc, h, d: c.furoDiametro })), espessura: e },
    furos: alturas.map((h) => noQuadro(q, xc, h, 0)), sobreAPele, pe: [x0, x1],
    borda: [
      ...ws.flatMap((w, j) => [0, 0.5, 1].map((u) => noQuadro(q, x0, topo[j][0] - u * b.altura, w))),
      // a frente da placa é uma reta comprida: confere também no meio dela
      ...[ws[1], ws[2]].flatMap((w) => [tras, ...cadeia, frente].flatMap((p, i, l) => (i ? [0, 0.25, 0.5, 0.75, 1].map((u) => noQuadro(q, l[i - 1][0] + (p[0] - l[i - 1][0]) * u, l[i - 1][1] + (p[1] - l[i - 1][1]) * u, w)) : []))),
    ],
  };
}

/** Envoltória convexa anti-horária, com os próprios pontos recebidos. */
function envoltoria(p: P2[]): P2[] {
  const o = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), giro = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const meia = (l: P2[]) => { const s: P2[] = []; for (const q of l) { while (s.length > 1 && giro(s[s.length - 2], s[s.length - 1], q) <= 1e-9) s.pop(); s.push(q); } return s.slice(0, -1); };
  return [...meia(o), ...meia(o.reverse())];
}

/** Põe o vértice em que a cadeia cruza x = `xc` (`sinal` = indo para +x ou −x), se ainda não houver um. */
function comCorte(l: P2[], xc: number, sinal: 1 | -1): P2[] {
  for (let i = 0; i + 1 < l.length; i++) {
    const [a, b] = [l[i], l[i + 1]], da = (a[0] - xc) * sinal, db = (b[0] - xc) * sinal;
    if (da < -1e-7 && db > 1e-7) return [...l.slice(0, i + 1), [xc, a[1] + ((b[1] - a[1]) * da) / (da - db)], ...l.slice(i + 1)];
  }
  return l;
}

/** Triângulos de um polígono simples anti-horário, usando todos os pontos (também os alinhados): a malha fecha por construção. */
function orelhas(poli: number[], em: (v: number) => P2): number[][] {
  let l = [...poli];
  const saida: number[][] = [], giro = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (l.length > 3) {
    let melhor = -1, nota = 1e-9;
    for (let i = 0; i < l.length; i++) {
      const v = [l[(i + l.length - 1) % l.length], l[i], l[(i + 1) % l.length]], [a, b, c] = v.map(em), g = giro(a, b, c), d = (u: P2, w: P2) => Math.hypot(u[0] - w[0], u[1] - w[1]);
      const cheia = g / Math.max(d(a, b), d(b, c), d(c, a)) ** 2;
      if (cheia <= nota) continue;
      if (l.some((k) => { if (v.includes(k)) return false; const p = em(k); return giro(a, b, p) >= -1e-9 && giro(b, c, p) >= -1e-9 && giro(c, a, p) >= -1e-9; })) continue;
      melhor = i; nota = cheia;
    }
    if (melhor < 0) throw new ErroComando("A face do horn não pôde ser dividida em triângulos.");
    saida.push([l[(melhor + l.length - 1) % l.length], l[melhor], l[(melhor + 1) % l.length]]);
    l = l.filter((_, i) => i !== melhor);
  }
  return [...saida, l];
}
