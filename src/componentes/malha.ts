// Receita → triângulos, para a tela: TypeScript puro, sem OpenCascade nem Manifold (docs/global/componentes-aeromodelo.md §2.1).
// Cada peça sai fechada e com as normais para fora. Os vértices são compartilhados: a vista usa sombreamento plano.

import type { Malha } from "../aeronave/estrutura/malha";
import { cosSen, lados, retangulo, type P2, type Primitiva, type Receita } from "./receita";
import type { V3 } from "./tipos";

/** Medida impossível na receita: erro do gerador ou da ficha, com texto para a tela. */
export class ErroReceita extends Error {}

/** Trecho de `malha.tri` de uma peça: `inicio` e `total` em índices (3 por triângulo), como os grupos da geometria da vista. */
export interface TrechoDaPeca { nome: string; cor: number; ilustrativa: boolean; inicio: number; total: number }
export interface MalhaDoComponente { malha: Malha; pecas: TrechoDaPeca[] }

/** Uma malha só por ficha, com um trecho por peça; as peças não dividem vértices. */
export function malhaDaReceita(r: Receita): MalhaDoComponente {
  const pos: number[] = [], tri: number[] = [], pecas: TrechoDaPeca[] = [];
  for (const { nome, cor, p, ilustrativa } of r.pecas) {
    let m: Solta;
    try { m = solta(p); } catch (e) { throw e instanceof ErroReceita ? new ErroReceita(`${nome}: ${e.message}`) : e; }
    const base = pos.length / 3, inicio = tri.length;
    for (const v of m.pos) pos.push(...v);
    for (const i of m.tri) tri.push(base + i);
    pecas.push({ nome, cor, ilustrativa: !!ilustrativa, inicio, total: m.tri.length });
  }
  return { malha: { pos: new Float32Array(pos), tri: new Uint32Array(tri) }, pecas };
}

export function malhaDaPrimitiva(p: Primitiva): Malha {
  const m = solta(p);
  return { pos: new Float32Array(m.pos.flat()), tri: new Uint32Array(m.tri) };
}

interface Solta { pos: V3[]; tri: number[] }

/** Pontos mais próximos que isto são um só (mm). */
const IGUAL = 1e-5;

function solta(p: Primitiva): Solta {
  if (!finitos(p)) throw new ErroReceita("há uma medida que não é número.");
  switch (p.tipo) {
    case "caixa": {
      const [x, y, z] = p.centro, [mx, my, mz] = p.meia;
      positivo(Math.min(mx, my, mz), "o tamanho da caixa");
      return extrusao("y", [retangulo(x, z, mx, mz, p.raio)], y - my, y + my);
    }
    case "cilindro": return cilindro(p.de, p.ate, p.raio);
    case "revolucao": return revolucao(p.eixo, p.perfil, p.origem ?? [0, 0, 0]);
    case "extrusao": return extrusao(p.eixo, [p.contorno, ...(p.furos ?? [])], p.de, p.ate);
    case "pa": return pa(p);
  }
}

const finitos = (x: unknown): boolean =>
  typeof x === "number" ? Number.isFinite(x) : x && typeof x === "object" ? Object.values(x).every(finitos) : true;
function positivo(v: number, que: string) { if (!(v > IGUAL)) throw new ErroReceita(`${que} precisa ser maior que zero.`); }

// ------------------------------------------------ primitivas

/** `aneis[0]` é o contorno; os outros, os furos. */
function extrusao(eixo: "x" | "y" | "z", aneis: P2[][], de: number, ate: number): Solta {
  positivo(Math.abs(ate - de), "a altura da extrusão");
  // [x, z] com Y para fora é a mão esquerda: no eixo Y o percurso inverte
  const mao = eixo === "y" ? -1 : 1;
  const limpos = aneis.map((a, i) => comSentido(limpar(a), i ? -mao : mao));
  conferirAneis(limpos);
  const ponto = ([u, v]: P2, w: number): V3 => (eixo === "x" ? [w, u, v] : eixo === "y" ? [u, w, v] : [u, v, w]);
  const planos = limpos.flat(), n = planos.length, baixo = Math.min(de, ate), alto = Math.max(de, ate), tri: number[] = [];
  let i0 = 0;
  for (const a of limpos) {
    a.forEach((_, i) => { const b = i0 + i, c = i0 + ((i + 1) % a.length); tri.push(b, c, c + n, b, c + n, b + n); });
    i0 += a.length;
  }
  // a triangulação sai anti-horária no plano (u, v) espelhado quando a mão é a esquerda
  for (const [a, b, c] of triangular(limpos.map((x) => x.map(([u, v]): P2 => [u, mao * v])))) tri.push(a, c, b, a + n, b + n, c + n);
  return { pos: [...planos.map((q) => ponto(q, baixo)), ...planos.map((q) => ponto(q, alto))], tri };
}

function cilindro(de: V3, ate: V3, raio: number): Solta {
  positivo(raio, "o raio do cilindro");
  const d = ate.map((x, k) => x - de[k]) as V3, c = Math.hypot(...d);
  positivo(c, "o comprimento do cilindro");
  const w = d.map((x) => x / c) as V3;
  // referência no eixo do componente menos alinhado; Z primeiro, para a forma continuar simétrica em Z = 0
  const abs = w.map(Math.abs), k = abs[2] < 0.6 ? 2 : abs[0] < 0.6 ? 0 : 1;
  const cru = vetorial([0, 1, 2].map((i) => (i === k ? 1 : 0)) as V3, w), l = Math.hypot(...cru);
  const u = cru.map((x) => x / l) as V3, v = vetorial(w, u), n = lados(raio);
  const anel = (o: V3): V3[] => Array.from({ length: n }, (_, i) => { const [cs, sn] = cosSen(i, n); return o.map((x, j) => x + raio * (cs * u[j] + sn * v[j])) as V3; });
  return pele([anel(de), anel(ate)], leque(n));
}

function revolucao(eixo: "x" | "y", bruto: P2[], o: V3): Solta {
  // perto do eixo é no eixo: o anel inteiro vira um ponto só
  const perfil = comSentido(limpar(bruto.map(([s, r]): P2 => [s, Math.abs(r) <= IGUAL ? 0 : r])), 1);
  if (perfil.some(([, r]) => r < 0)) throw new ErroReceita("o perfil da revolução passa para o outro lado do eixo.");
  conferirAneis([perfil]);
  perfil.forEach(([, r], i) => {
    const antes = perfil[(i + perfil.length - 1) % perfil.length][1], depois = perfil[(i + 1) % perfil.length][1];
    if (r === 0 && antes > 0 && depois > 0) throw new ErroReceita("o perfil da revolução toca o eixo num ponto só.");
  });
  const n = lados(Math.max(...perfil.map(([, r]) => r))), pos: V3[] = [], tri: number[] = [];
  // giro no sentido positivo do eixo: X leva Y para Z; Y leva Z para X
  const ponto = (s: number, r: number, i: number): V3 => {
    const [c, sn] = cosSen(i, n), a = r * c, b = r * sn;
    return eixo === "x" ? [o[0] + s, o[1] + a, o[2] + b] : [o[0] + b, o[1] + s, o[2] + a];
  };
  const inicio = perfil.map(([s, r]) => {
    const i0 = pos.length;
    for (let i = 0; i < (r === 0 ? 1 : n); i++) pos.push(ponto(s, r, i));
    return i0;
  });
  perfil.forEach(([, r], j) => {
    const k = (j + 1) % perfil.length, r2 = perfil[k][1], A = inicio[j], B = inicio[k];
    if (r === 0 && r2 === 0) return;
    for (let i = 0; i < n; i++) {
      const p = (i + 1) % n;
      if (r === 0) tri.push(A, B + i, B + p);
      else if (r2 === 0) tri.push(A + i, B, A + p);
      else tri.push(A + i, B + i, B + p, A + i, B + p, A + p);
    }
  });
  return { pos, tri };
}

/**
 * Seção da pá em frações [da corda, da espessura], da fuga ao ataque pela face e de volta pelo dorso (anti-horário):
 * face plana, dorso curvo. Face e dorso têm pontos nas mesmas posições da corda, para a torção não mudar a espessura. Forma de desenho, sem valor de desempenho.
 */
const SECAO: P2[] = [[-0.5, 0], [0.1, 0], [0.43, 0], [0.5, 0.25], [0.43, 0.6], [0.1, 1], [-0.5, 0.12]];
/** Área da seção ÷ (corda × espessura). */
export const AREA_DA_SECAO = area(SECAO);

/** Contorno da seção `i` da pá, em [x, z], com a pá apontada para +Y (sem o `angulo`): os mesmos pontos da malha. */
export function secaoDaPa(p: Extract<Primitiva, { tipo: "pa" }>, i: number): P2[] {
  const n = SECAO.length, { pos } = malhaDaPrimitiva({ ...p, angulo: 0 });
  return Array.from({ length: n }, (_, j): P2 => [pos[(i * n + j) * 3], pos[(i * n + j) * 3 + 2]]);
}

function pa(p: Extract<Primitiva, { tipo: "pa" }>): Solta {
  positivo(p.raio, "o raio da hélice");
  const esp = p.espessura ?? 0.1, c = p.cordas;
  positivo(esp, "a espessura da pá");
  if (c.length < 2 || c.some(([f, corda], i) => !(f > 0 && corda > IGUAL) || (i > 0 && f <= c[i - 1][0])) || c[c.length - 1][0] !== 1)
    throw new ErroReceita("as cordas da pá precisam ir do cubo à ponta (r ÷ raio crescente até 1), todas maiores que zero.");
  const mao = p.passo < 0 ? -1 : 1, g = (p.angulo * Math.PI) / 180, cg = Math.cos(g), sg = Math.sin(g);
  // na mão contrária a seção é a espelhada, e o percurso inverte para continuar anti-horário
  const secao = mao > 0 ? SECAO : [...SECAO].reverse();
  const aneis = c.map(([f, corda]) => {
    const r = f * p.raio, b = Math.atan(Math.abs(p.passo) / (2 * Math.PI * r)), cb = Math.cos(b), sb = Math.sin(b);
    return secao.map(([ao, e]): V3 => {
      // ataque para +Z e para +X (avança); dorso para +X
      const s = ao * corda, h = (e - 0.5) * esp * corda, x = (p.x ?? 0) + s * sb + h * cb, z = mao * (s * cb - h * sb);
      return [x, r * cg - z * sg, r * sg + z * cg];
    });
  });
  // diagonais paralelas na face e no dorso: cruzadas, a torção engrossaria a pá (7 % a mais de volume num teste)
  const volta = secao.map(([ao], j) => { const d = secao[(j + 1) % secao.length][0] - ao; return d === 0 ? mao < 0 : d < 0; });
  return pele(aneis, triangular([secao.map(([ao, e]): P2 => [mao * ao, e])]), volta);
}

/** Pele entre anéis de mesmo número de pontos, com as pontas tampadas. O percurso é anti-horário visto do fim para o começo.
 *  `outra[j]` = usa a outra diagonal na faixa que começa no ponto j. */
function pele(aneis: V3[][], tampa: number[][], outra: boolean[] = []): Solta {
  const n = aneis[0].length, fim = (aneis.length - 1) * n, tri: number[] = [];
  for (let i = 0; i < fim; i += n) for (let j = 0; j < n; j++) {
    const a = i + j, b = i + ((j + 1) % n);
    if (outra[j]) tri.push(a, b, a + n, b, b + n, a + n); else tri.push(a, b, b + n, a, b + n, a + n);
  }
  for (const [a, b, c] of tampa) tri.push(a, c, b, fim + a, fim + b, fim + c);
  return { pos: aneis.flat(), tri };
}

const leque = (n: number): number[][] => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);
const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ------------------------------------------------ contornos no plano

function giro(a: P2, b: P2, c: P2): number { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
const dist = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
function area(a: P2[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += giro(a[0], a[i], a[(i + 1) % a.length]) / 2;
  return s;
}
const comSentido = (a: P2[], sinal: number): P2[] => (area(a) * sinal < 0 ? [...a].reverse() : a);

/** Tira ponto repetido e ponto no meio de uma reta. */
function limpar(bruto: P2[]): P2[] {
  const a = bruto.filter((p, i) => dist(p, bruto[(i + 1) % bruto.length]) > IGUAL);
  for (let i = 0; i < a.length && a.length > 2;) {
    const antes = a[(i + a.length - 1) % a.length], depois = a[(i + 1) % a.length], d = dist(antes, depois);
    const naReta = Math.abs(giro(antes, a[i], depois)) <= 1e-7 * d && dist(antes, a[i]) < d && dist(a[i], depois) < d;
    if (naReta) a.splice(i, 1); else i++;
  }
  if (a.length < 3 || Math.abs(area(a)) < IGUAL * IGUAL) throw new ErroReceita("há um contorno sem área.");
  return a;
}

const naCaixa = (a: P2, b: P2, p: P2): boolean =>
  Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
/** Os segmentos se cruzam ou se tocam. */
function tocam(a: P2, b: P2, c: P2, d: P2): boolean {
  const s1 = Math.sign(giro(a, b, c)), s2 = Math.sign(giro(a, b, d)), s3 = Math.sign(giro(c, d, a)), s4 = Math.sign(giro(c, d, b));
  if (s1 * s2 < 0 && s3 * s4 < 0) return true;
  return (!s1 && naCaixa(a, b, c)) || (!s2 && naCaixa(a, b, d)) || (!s3 && naCaixa(c, d, a)) || (!s4 && naCaixa(c, d, b));
}
function dentro(p: P2, a: P2[]): boolean {
  let d = false;
  a.forEach((q, i) => { const r = a[(i + 1) % a.length]; if (q[1] > p[1] !== r[1] > p[1] && p[0] < q[0] + ((p[1] - q[1]) * (r[0] - q[0])) / (r[1] - q[1])) d = !d; });
  return d;
}

/** Contorno que se cruza, furo que sai do contorno ou furo sobre furo dariam sólido errado sem aviso. */
function conferirAneis(aneis: P2[][]) {
  const lista = aneis.flatMap((a, k) => a.map((p, i) => ({ k, i, n: a.length, a: p, b: a[(i + 1) % a.length] })));
  for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
    const s = lista[i], t = lista[j];
    if (s.k === t.k && (t.i === s.i + 1 || (s.i === 0 && t.i === s.n - 1))) {
      // vizinhos só podem ter o ponto em comum: um não volta sobre o outro
      const [p, meio, q] = t.i === s.i + 1 ? [s.a, s.b, t.b] : [t.a, t.b, s.b];
      if (giro(p, meio, q) === 0 && (p[0] - meio[0]) * (q[0] - meio[0]) + (p[1] - meio[1]) * (q[1] - meio[1]) > 0) throw new ErroReceita("o contorno volta sobre si mesmo.");
    } else if (tocam(s.a, s.b, t.a, t.b)) throw new ErroReceita(s.k === t.k ? "o contorno cruza a si mesmo." : s.k === 0 ? "um furo sai do contorno." : "dois furos se tocam.");
  }
  for (let k = 1; k < aneis.length; k++) {
    if (!dentro(aneis[k][0], aneis[0])) throw new ErroReceita("um furo está fora do contorno.");
    if (aneis.some((a, j) => j > 0 && j !== k && dentro(aneis[k][0], a))) throw new ErroReceita("há um furo dentro de outro.");
  }
}

/**
 * Triângulos de um contorno anti-horário com furos horários, em índices da lista corrida de pontos. Corte de orelhas próprio
 * e não o do three: aquele descarta ponto alinhado, e com furos em fila a tampa não casa com a parede (9 % dos casos num sorteio).
 * Aqui saem sempre n + 2 × furos − 2 triângulos, com todos os pontos usados: a malha fecha por construção.
 */
function triangular(aneis: P2[][]): number[][] {
  const pts = aneis.flat(), inicio: number[] = [];
  aneis.reduce((s, a) => (inicio.push(s), s + a.length), 0);
  const indices = aneis.map((a, k) => a.map((_, i) => inicio[k] + i));
  let anel = indices[0];
  // cada furo entra no contorno por uma ponte de ida e volta; do mais à direita para o mais à esquerda
  const faltam = indices.slice(1).sort((a, b) => Math.max(...b.map((i) => pts[i][0])) - Math.max(...a.map((i) => pts[i][0])));
  while (faltam.length) {
    const furo = faltam.shift()!, h = furo.reduce((m, i, j) => (pts[i][0] > pts[furo[m]][0] ? j : m), 0), ph = pts[furo[h]];
    const paredes = [anel, furo, ...faltam].flatMap((a) => a.map((i, j): [number, number] => [i, a[(j + 1) % a.length]]));
    const candidatos = anel.map((_, j) => j).sort((a, b) => dist(pts[anel[a]], ph) - dist(pts[anel[b]], ph));
    const j = candidatos.find((c) => {
      const q = anel[c], pq = pts[q], n = anel.length;
      if (!noCanto(pts[anel[(c + n - 1) % n]], pq, pts[anel[(c + 1) % n]], ph)) return false;
      return paredes.every(([a, b]) => {
        // encostar na própria ponta é permitido; ponto repetido por outra ponte tem o mesmo índice
        const deA = a === q || a === furo[h], deB = b === q || b === furo[h];
        if (deA && deB) return false;
        if (!deA && !deB) return !tocam(pq, ph, pts[a], pts[b]);
        const outro = pts[deA ? b : a];
        return !(giro(pq, ph, outro) === 0 && naCaixa(pq, ph, outro));
      });
    });
    if (j === undefined) throw new ErroReceita("a face com furos não pôde ser dividida em triângulos.");
    anel = [...anel.slice(0, j + 1), ...furo.slice(h), ...furo.slice(0, h + 1), ...anel.slice(j)];
  }
  const saida: number[][] = [];
  while (anel.length > 3) {
    const n = anel.length;
    let melhor = -1, nota = 0;
    for (let i = 0; i < n; i++) {
      const [ia, ib, ic] = [anel[(i + n - 1) % n], anel[i], anel[(i + 1) % n]], a = pts[ia], b = pts[ib], c = pts[ic], g = giro(a, b, c);
      if (g <= 0) continue;
      // a orelha mais cheia primeiro: evita lascas e não deixa sobra alinhada no fim
      const q = g / Math.max(dist(a, b), dist(b, c), dist(c, a)) ** 2;
      if (q <= nota) continue;
      if (anel.some((k) => k !== ia && k !== ib && k !== ic && giro(a, b, pts[k]) >= 0 && giro(b, c, pts[k]) >= 0 && giro(c, a, pts[k]) >= 0)) continue;
      melhor = i; nota = q;
    }
    if (melhor < 0) throw new ErroReceita("a face não pôde ser dividida em triângulos.");
    saida.push([anel[(melhor + n - 1) % n], anel[melhor], anel[(melhor + 1) % n]]);
    anel = anel.filter((_, i) => i !== melhor);
  }
  saida.push(anel);
  return saida;
}

/** `p` fica na abertura do canto a → b → c de um percurso anti-horário. */
const noCanto = (a: P2, b: P2, c: P2, p: P2): boolean =>
  giro(a, b, c) > 0 ? giro(a, b, p) > 0 && giro(b, c, p) > 0 : giro(a, b, p) > 0 || giro(b, c, p) > 0;
