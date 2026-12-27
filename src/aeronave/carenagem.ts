// Carenagem entre asa e fuselagem (docs/funcional/aeronave.md §3.1 e §4.2), sem kernel. Ela entra no lugar do trecho
// da asa junto à fuselagem: nasce tangente à asa num plano de envergadura constante (`corte`), faz a curva de raio R,
// entra na pele da fuselagem com um ângulo pequeno e fecha lá dentro. Atrás do bordo de fuga, afina numa cauda.
// Tudo no sistema local da asa (X corda, Y altura, Z envergadura), sem a posição dela; a fuselagem é que vem para cá.
// Serve igual para asa, estabilizador, deriva e cauda em V: só muda a pose.

import { derivadas, montarAsa, polosCubica, type AsaGuiada } from "../aerofolios/asa";
import type { ParamAsa, Vec3 } from "../model";
import { aplicarPose, desfazerPose, superficieFuselagem, type SecaoEmX, type SuperficieFuselagem } from "./fuselagem";
import type { FeatureCarenagem, FeatureFuselagem, Pose } from "./tipos";

/** Seção da asa num Z, com a derivada na envergadura. As listas vão do ataque à fuga, um valor por nó. */
export interface SecaoDaAsa {
  z: number;
  ext: Vec3[];
  int: Vec3[];
  /** ∂P/∂z de cada ponto */
  dExt: Vec3[];
  dInt: Vec3[];
  polosExt: Vec3[];
  polosInt: Vec3[];
}
/** O que a carenagem precisa saber da asa (sem pose). */
export interface LeitorAsa {
  nos: number[];
  aberta: boolean;
  zMin: number;
  zMax: number;
  em(z: number): SecaoDaAsa;
}

/** Superfície B-spline cúbica em U (nós simples) e de grau `grauV` em V. polos[i][j], i ao longo do perfil. */
export interface Retalho {
  nome: "cima" | "baixo" | "fuga" | "dentroCima" | "dentroBaixo" | "dentroFuga";
  polos: Vec3[][];
  grauU: 1 | 3;
  nosU: number[];
  grauV: 1 | 3;
  /** multiplicidade dos nós internos em V: grauV − 1 */
  nosV: number[];
}
export interface Juncao {
  /** +1: a asa sai da fuselagem para +Z local; −1: para −Z */
  lado: 1 | -1;
  retalhos: Retalho[];
  /** Z local do plano em que a carenagem encontra a asa, e do que fecha por dentro da fuselagem */
  corte: number;
  dentro: number;
  volume: number;
  /** quanto do tamanho pedido coube no ponto mais apertado (1 = tudo) */
  coube: number;
  /** mm de carenagem que cabem atrás da fuga até a ponta da fuselagem (Infinity = a ponta não atrapalha) */
  ponta: number;
}

/** Recusa que não vale para as outras cópias: a asa nem chega nesta fuselagem. */
export class ForaDaFuselagem extends Error {}
/** Não cabe a menor aba; `ponta` como em `Juncao`. */
class SemEspaco extends Error {
  constructor(texto: string, readonly ponta: number) { super(texto); }
}

const mm = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm`;
const soma = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const vezes = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const esc = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vet = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unir = (a: Vec3): Vec3 => vezes(a, 1 / (Math.hypot(...a) || 1));
const entre = (a: Vec3, b: Vec3, t: number): Vec3 => soma(vezes(a, 1 - t), b, t);

// ---------- asa ----------

/** Asa regrada (ou de duas estações): retas entre as estações. */
export function leitorRegrado(p: ParamAsa, guiada?: AsaGuiada): LeitorAsa {
  const m = montarAsa({ ...p, vertical: false }, guiada), s = m.secoes, n = s.length - 1, L = s[n].z, esp = m.lado;
  const z0 = s[0].z;
  return {
    nos: m.nos, aberta: m.aberta,
    zMin: p.inteira || esp < 0 ? -L : z0, zMax: p.inteira || esp > 0 ? L : -z0,
    em(z) {
      const a = Math.abs(z), i = Math.max(1, Math.min(n, s.findIndex((q, k) => k > 0 && q.z >= a - 1e-9) + (a > L ? n + 1 : 0)));
      const h = s[i].z - s[i - 1].z, t = (a - s[i - 1].z) / h, espelho = Math.sign(z || esp) !== esp;
      const lado = (v: Vec3): Vec3 => (espelho ? [v[0], v[1], -v[2]] : v);
      const em = (x: Vec3[], y: Vec3[]) => x.map((q, k) => lado(entre(q, y[k], t)));
      const der = (x: Vec3[], y: Vec3[]) => x.map((q, k): Vec3 => vezes(soma(y[k], q, -1), Math.sign(z || esp) / h)).map((d): Vec3 => [d[0], d[1], 1]);
      const [A, B] = [s[i - 1], s[i]];
      return {
        z, ext: em(A.extradorso, B.extradorso), int: em(A.intradorso, B.intradorso),
        dExt: der(A.extradorso, B.extradorso), dInt: der(A.intradorso, B.intradorso),
        polosExt: em(A.polosExtradorso, B.polosExtradorso), polosInt: em(A.polosIntradorso, B.polosIntradorso),
      };
    },
  };
}

/** Pose da asa com a opção "vertical" somada: é um giro de 90° no mesmo eixo. */
export const poseDaAsa = (p: Pick<ParamAsa, "pose" | "vertical">): Pose => {
  const q = p.pose ?? { x: 0, y: 0, z: 0, giro: 0 };
  return { ...q, giro: q.giro + (p.vertical ? 90 : 0) };
};
/** Pose da cópia do outro lado de Z = 0: cada parte é simétrica no próprio plano XY (fuselagem). */
export const poseEspelhada = (p: Pose): Pose => ({ ...p, z: -p.z, giro: -p.giro });

// ---------- fuselagem vista da asa ----------

interface Alvo {
  /** 1 na pele, menor dentro, maior fora; cresce em linha reta a partir do eixo da seção */
  valor(p: Vec3): number;
  normal(p: Vec3): Vec3;
  /** X no comprimento da fuselagem, no sistema dela */
  x(p: Vec3): number;
  x0: number;
  x1: number;
}

/** Quantas vezes a seção precisa crescer para passar pelo ponto (1 = na pele). */
function escalaNaSecao(s: SecaoEmX, y: number, z: number): number {
  const a = Math.abs(y - s.centroY) / Math.max(s.meiaAltura, 1e-9), b = Math.abs(z) / Math.max(s.meiaLargura, 1e-9);
  if (a + b === 0) return 0;
  const w = s.m / s.e;
  let t0 = 0, t1 = 0.5, n = 0, c = 0;
  for (let i = 0; i < 50; i++) {
    const t = (t0 + t1) / 2, q = t * (1 - t), D = 1 + 3 * (w - 1) * q;
    n = ((1 - 2 * t) * (1 + (3 * w - 1) * q)) / D;
    c = ((1 + 3 * w) * q) / D;
    if (n * b > c * a) t0 = t;
    else t1 = t;
  }
  return Math.hypot(a, b) / Math.hypot(n, c);
}

function alvoDe(s: SuperficieFuselagem, daAsa: Pose, daFus: Pose): Alvo {
  const local = (p: Vec3) => desfazerPose(daFus, aplicarPose(daAsa, p));
  const valor = (p: Vec3) => {
    const [x, y, z] = local(p);
    return escalaNaSecao(s.secaoEm(Math.max(s.x0, Math.min(s.x1, x))), y, z);
  };
  const h = 1e-3;
  return {
    valor, x: (p) => local(p)[0], x0: s.x0, x1: s.x1,
    normal: (p) => unir([0, 1, 2].map((k) => {
      const d: Vec3 = [0, 0, 0];
      d[k] = h;
      return valor(soma(p, d)) - valor(soma(p, d, -1));
    }) as Vec3),
  };
}

/** Leva o ponto para a pele, pela normal. */
function naPele(a: Alvo, p: Vec3): Vec3 {
  let q = p;
  for (let i = 0; i < 6; i++) {
    const v = a.valor(q) - 1;
    if (Math.abs(v) < 1e-10) break;
    const n = a.normal(q), h = 1e-3, der = (a.valor(soma(q, n, h)) - a.valor(soma(q, n, -h))) / (2 * h);
    q = soma(q, n, -v / der);
  }
  return q;
}

/** Curva máxima (graus) que a carenagem acompanha na pele: um canto vivo da fuselagem encurta ela ali. */
const CURVA_MAXIMA = 40;

/**
 * Anda `comprimento` mm na pele a partir de `b`, na direção de `d`. Para antes num canto, na ponta da fuselagem ou ao
 * chegar no meio dela (`sobra` mm até lá): com a asa alta, as duas carenagens se cruzariam no topo e o kernel erra a
 * união sem acusar. Até a ponta ficam `folga` vezes o que andou: a entrada na fuselagem cresce com a aba (0,33 dela).
 */
function andarNaPele(a: Alvo, b: Vec3, d: Vec3, comprimento: number, folga: number, sobra: (p: Vec3) => number): { q: Vec3; dir: Vec3; andou: number; naPonta: boolean } {
  const n0 = a.normal(b), N = 30, h = comprimento / N, minimo = Math.cos((CURVA_MAXIMA * Math.PI) / 180);
  const tangente = (v: Vec3, n: Vec3) => unir(soma(v, n, -esc(v, n)));
  let q = b, dir = tangente(d, n0), andou = 0, naPonta = false;
  const passo = (p: number): boolean => {
    const r = naPele(a, soma(q, dir, p)), n = a.normal(r), x = a.x(r), f = folga * (andou + p) + 0.02;
    if (x < a.x0 + f || x > a.x1 - f) { naPonta = true; return false; }
    if (esc(n, n0) < minimo || sobra(r) < 0.4 * (andou + p)) return false;
    dir = tangente(dir, n);
    q = r;
    andou += p;
    return true;
  };
  for (let i = 0; i < N; i++) if (!passo(h)) {
    // junto da ponta cada décimo conta: usa o resto do passo
    if (naPonta) for (let p = h / 2, k = 0; k < 5; k++, p /= 2) passo(p);
    break;
  }
  return { q, dir, andou, naPonta };
}

// ---------- tamanhos ----------

/** Tamanho automático, em função da corda junto à fuselagem. */
export const medidasAutomaticas = (corda: number) => ({ raio: Math.max(1, 0.08 * corda), cauda: Math.max(1, 0.15 * corda) });

/** Trecho final do perfil em que o raio dá lugar à cauda (fração da corda). */
const TRECHO_CAUDA = 0.35;
/** Bézier que imita o arco de 90°. */
const K = 0.5523;
/** Menor aba (mm) da carenagem na pele da fuselagem. */
const MINIMO = 0.3;
/** Nós em V: reta da asa, arco, entrada na fuselagem. */
const V = [0, 0.4, 1.4, 1.6];
/** Afastamento do corte, em raios, além do ponto da asa mais longe da fuselagem. */
const AFASTAMENTO = 1.25;

// ---------- a junção ----------

/** Peça de um lado. `null` = a asa não sai da fuselagem por este lado (raiz dentro dela). */
function juncao(asa: LeitorAsa, alvo: Alvo, lado: 1 | -1, raio: number, cauda: number): Juncao | null {
  const fim = lado > 0 ? asa.zMax : asa.zMin, outro = lado > 0 ? asa.zMin : asa.zMax;
  const pontos = (s: SecaoDaAsa) => [...[...s.ext].reverse(), ...s.int.slice(1)];
  const derivs = (s: SecaoDaAsa) => [...[...s.dExt].reverse(), ...s.dInt.slice(1)];
  const n = asa.nos.length;
  const nomeRaio = `raio ${mm(raio)}`;

  // onde a asa passa mais perto do eixo da fuselagem, e se todo o perfil entra nela
  const M = 200, vs = Array.from({ length: M + 1 }, (_, i) => outro + ((fim - outro) * i) / M);
  const centro = (z: number) => { const s = asa.em(z); return entre(s.ext[n >> 1], s.int[n >> 1], 0.5); };
  let zc = vs.reduce((a, z) => { const v = alvo.valor(centro(z)); return v < a[1] - 1e-12 ? [z, v] : a; }, [outro, Infinity])[0];
  {
    const passo = Math.abs(fim - outro) / M;
    let a = Math.max(zc - passo, asa.zMin), b = Math.min(zc + passo, asa.zMax);
    for (let i = 0; i < 40; i++) {
      const [p, q] = [a + (b - a) / 3, b - (b - a) / 3];
      if (alvo.valor(centro(p)) < alvo.valor(centro(q))) b = q;
      else a = p;
    }
    zc = (a + b) / 2;
  }
  const xs = pontos(asa.em(zc)).map(alvo.x);
  if (Math.max(...xs) <= alvo.x0 || Math.min(...xs) >= alvo.x1) throw new ForaDaFuselagem("Carenagem: a asa está fora do comprimento da fuselagem. Mude a posição dela em X.");

  /** painel em que a carenagem encosta; para dentro ele segue reto até a fuselagem */
  const saidas = (base: SecaoDaAsa): { z: number[]; meio: number[] } => {
    const P = pontos(base), D = derivs(base), z: number[] = [], meio: number[] = [];
    const janela = Math.min(200, Math.abs(fim - zc) / 2);
    P.forEach((p, i) => {
      const em = (w: number) => alvo.valor(soma(p, D[i], w - base.z));
      // ponto da reta mais perto do eixo
      let a = zc - janela, b = zc + janela;
      for (let k = 0; k < 60; k++) {
        const [q, r] = [a + (b - a) / 3, b - (b - a) / 3];
        if (em(q) < em(r)) b = r;
        else a = q;
      }
      const m = (a + b) / 2;
      if (em(m) >= 1) {
        z.push(NaN);
        meio.push(NaN);
        return;
      }
      let dentro = m, fora = m + lado * 0.5;
      while (em(fora) < 1 && Math.abs(fora - m) < 1e5) fora = m + 1.5 * (fora - m);
      for (let k = 0; k < 60; k++) {
        const w = (dentro + fora) / 2;
        if (em(w) < 1) dentro = w;
        else fora = w;
      }
      z.push((dentro + fora) / 2);
      meio.push(m);
    });
    return { z, meio };
  };

  let base = asa.em(fim), sai = saidas(asa.em(zc)), corte = NaN;
  for (let k = 0; k < 6; k++) {
    if (sai.z.some(Number.isNaN)) {
      const todos = sai.z.every(Number.isNaN);
      const xFora = pontos(base).some((p, i) => Number.isNaN(sai.z[i]) && (alvo.x(p) < alvo.x0 || alvo.x(p) > alvo.x1));
      const texto = xFora ? "o perfil passa da ponta da fuselagem. Mude a posição da asa em X." : "o perfil não cabe na altura da fuselagem nesta posição. Aproxime a asa do centro dela ou aumente a seção.";
      throw new (todos ? ForaDaFuselagem : Error)(`Carenagem: ${texto}`);
    }
    const novo = lado * Math.max(...sai.z.map((z) => lado * z)) + lado * AFASTAMENTO * raio;
    if (Math.abs(novo - corte) < 1e-7) break;
    corte = novo;
    base = asa.em(lado * corte > lado * fim ? fim : corte);
    sai = saidas(base);
  }
  const longe = lado * Math.max(...sai.z.map((z) => lado * z)), perto = lado * Math.min(...sai.z.map((z) => lado * z));
  if (lado * longe >= lado * fim) {
    // a ponta (ou a raiz) está dentro da fuselagem: deste lado não há junção
    return null;
  }
  if (lado * perto <= lado * outro) {
    throw new ForaDaFuselagem(`Carenagem: a asa não encosta na fuselagem; faltam ${mm(Math.abs(perto - outro))}. Aproxime a raiz ou aumente a fuselagem.`);
  }
  if (lado * corte > lado * fim - 1e-3) {
    throw new Error(`Carenagem: a asa termina a ${mm(Math.abs(fim - longe))} da fuselagem e a carenagem de ${nomeRaio} precisa de ${mm(AFASTAMENTO * raio)}. Diminua o raio.`);
  }
  base = asa.em(corte);
  const P = pontos(base), G = derivs(base), N = P.length;
  for (const p of P) if (alvo.x(p) < alvo.x0 || alvo.x(p) > alvo.x1) throw new Error("Carenagem: o perfil passa da ponta da fuselagem. Mude a posição da asa em X.");

  // parâmetro do contorno inteiro, da fuga do extradorso à fuga do intradorso
  const compr = (l: Vec3[]) => l.reduce((s, p, i) => (i ? s + Math.hypot(...soma(p, l[i - 1], -1)) : 0), 0);
  const le = compr(base.ext), li = compr(base.int);
  const u = [...asa.nos.slice(1).reverse().map((t) => -t * le), ...asa.nos.map((t) => t * li)];
  /** polos do extradorso e do intradorso de uma linha dada ponto a ponto, na mesma regra da seção da asa */
  const polosDe = (l: Vec3[]): { ext: Vec3[]; int: Vec3[] } => {
    const c = [0, 1, 2].map((k) => {
      const v = l.map((p) => p[k]), m = derivadas(u, v);
      return {
        ext: polosCubica(asa.nos, v.slice(0, n).reverse(), m.slice(0, n).reverse().map((d) => -d * le)),
        int: polosCubica(asa.nos, v.slice(n - 1), m.slice(n - 1).map((d) => d * li)),
      };
    });
    const j = (q: "ext" | "int") => c[0][q].map((x, i): Vec3 => [x, c[1][q][i], c[2][q][i]]);
    return { ext: j("ext"), int: j("int") };
  };

  // para onde cada ponto se afasta: normal ao perfil e, perto da fuga, para trás
  const tx = derivadas(u, P.map((p) => p[0])), ty = derivadas(u, P.map((p) => p[1]));
  const ataque = P[n - 1], fugaMeio = entre(P[0], P[N - 1], 0.5), corda = Math.hypot(fugaMeio[0] - ataque[0], fugaMeio[1] - ataque[1]);
  const atras = unir(soma(unir([tx[N - 1], ty[N - 1], 0]), unir([tx[0], ty[0], 0]), -1));
  const afasta = P.map((p, i): Vec3 => {
    const fuga = i < n ? P[0] : P[N - 1], t = Math.min(1, Math.hypot(p[0] - fuga[0], p[1] - fuga[1]) / (TRECHO_CAUDA * corda));
    const normal = unir([ty[i], -tx[i], 0]), b = (1 - t) ** 2;
    return soma(vezes(normal, raio * (1 - b)), atras, cauda * b);
  });

  const B = P.map((p, i) => soma(p, G[i], sai.z[i] - corte));
  const sobra = (i: number) => (p: Vec3) => lado * (p[2] - sai.meio[i]);
  const pele = afasta.map((d, i) => andarNaPele(alvo, B[i], d, Math.hypot(...d), 0.45, sobra(i)));
  // onde não coube tudo, encolhe também a vizinhança, para a borda continuar lisa
  const razao = pele.map((q, i) => q.andou / Math.hypot(...afasta[i])), coube = Math.min(...razao);
  let fator = razao.map(() => 1);
  if (coube < 1 - 1e-9) {
    const alcance = 2 * raio;
    fator = razao.map((_, i) => Math.min(...razao.map((r, j) => {
      const t = Math.min(1, Math.abs(u[i] - u[j]) / (3 * alcance));
      return r + (1 - r) * t * t * (3 - 2 * t);
    })));
  }
  const ponta = Math.min(...[0, N - 1].map((i) => (pele[i].naPonta ? pele[i].andou : Infinity)));
  if (ponta < MINIMO) throw new SemEspaco(`Carenagem: não há espaço atrás da asa, porque a fuselagem acaba junto da fuga dela (cabem ${mm(ponta)}). Alongue a fuselagem ou leve a asa para a frente.`, ponta);
  if (coube * raio < MINIMO) throw new SemEspaco(`Carenagem: não há espaço na pele da fuselagem para o ${nomeRaio} nesta posição (cabem ${mm(coube * raio)}). Diminua o raio ou aproxime a asa do centro.`, ponta);
  const pe = fator.map((f, i) => (f < 1 ? andarNaPele(alvo, B[i], afasta[i], f * Math.hypot(...afasta[i]), 0.4, sobra(i)) : pele[i]));

  // o plano de dentro fica entre o eixo e o ponto em que a asa sai primeiro
  const meio = lado * Math.max(...sai.meio.map((z) => lado * z));
  const dentro = meio + 0.4 * (perto - meio);
  if (lado * (perto - dentro) < 0.05) throw new Error("Carenagem: o perfil não cabe na altura da fuselagem nesta posição. Aproxime a asa do centro dela ou aumente a seção.");
  const miolo = P.map((p, i) => soma(p, G[i], dentro - corte));

  const montar = (graus: number) => {
    const c = Math.cos((graus * Math.PI) / 180), s = Math.sin((graus * Math.PI) / 180);
    const linhas: Vec3[][] = Array.from({ length: 8 }, () => []);
    let entrou = true;
    P.forEach((p, i) => {
      const g = vezes(unir(G[i]), -lado), A = soma(B[i], g, -raio), { q, dir } = pe[i], d = fator[i] * Math.hypot(...afasta[i]);
      const T = soma(vezes(dir, c), alvo.normal(q), -s), [h1, h2, h3] = [V[1], V[2] - V[1], V[3] - V[2]];
      const X = soma(A, g, (-K * raio * h1) / h2), e = (K * d * h3) / h2;
      [p, entre(p, X, 0.5), X, soma(A, g, K * raio), soma(q, T, -K * d), soma(q, T, e), soma(q, T, 2 * e), soma(q, T, 3 * e)].forEach((v, j) => linhas[j].push(v));
      const ponta = linhas[7][i];
      if (alvo.valor(ponta) >= 1 - 1e-6 || alvo.x(ponta) >= alvo.x1 - 1e-3 || alvo.x(ponta) <= alvo.x0 + 1e-3) entrou = false;
      for (const t of [0.25, 0.5, 0.75]) if (alvo.valor(entre(ponta, miolo[i], t)) >= 1) entrou = false;
    });
    return entrou ? linhas : null;
  };
  let linhas: Vec3[][] | null = null;
  for (let g = 15; g <= 45 && !linhas; g += 5) linhas = montar(g);
  if (!linhas) throw new Error(`Carenagem: com ${nomeRaio} ela não entra na fuselagem em toda a volta do perfil. Diminua o raio ou a cauda.`);

  // a linha do corte é a própria seção da asa, polo a polo
  const cols = linhas.map((l, j) => (j ? polosDe(l) : { ext: base.polosExt, int: base.polosInt }));
  const fundo = polosDe(miolo);
  // a borda que se cruza daria uma face enrolada
  const borda = linhas[7];
  for (let i = 1; i < N; i++) {
    const d = soma(borda[i], borda[i - 1], -1), e = soma(P[i], P[i - 1], -1);
    if (d[0] * e[0] + d[1] * e[1] < 0 && Math.hypot(...d) > 1e-6 && Math.abs(i - n + 1) > 2) {
      throw new Error(`Carenagem: o ${nomeRaio} é maior que a curva do perfil e a superfície se dobra. Diminua o raio.`);
    }
  }
  const lados = (q: "ext" | "int", nome: "cima" | "baixo", dNome: "dentroCima" | "dentroBaixo"): Retalho[] => [
    { nome, polos: cols[0][q].map((_, i) => cols.map((c) => c[q][i])), grauU: 3, nosU: asa.nos, grauV: 3, nosV: V },
    { nome: dNome, polos: cols[7][q].map((p, i) => [p, fundo[q][i]]), grauU: 3, nosU: asa.nos, grauV: 1, nosV: [0, 1] },
  ];
  const retalhos = [...lados("ext", "cima", "dentroCima"), ...lados("int", "baixo", "dentroBaixo")];
  if (asa.aberta) {
    for (const [nome, a, b] of [["fuga", 0, 2], ["dentroFuga", 1, 3]] as const) {
      const [x, y] = [retalhos[a], retalhos[b]];
      retalhos.push({ nome, polos: [x.polos[x.polos.length - 1], y.polos[y.polos.length - 1]], grauU: 1, nosU: [0, 1], grauV: x.grauV, nosV: x.nosV });
    }
  }
  return { lado, retalhos, corte, dentro, volume: volumeDosRetalhos(retalhos, corte, dentro, lado), coube, ponta };
}

// ---------- volume ----------

/** Pedaços de Bézier de uma B-spline com nós internos de multiplicidade 1 (cúbica) ou 2 (V) e pontas presas. */
function emBezier(polos: Vec3[], nos: number[], grau: number, mult: number): Vec3[][] {
  if (grau === 1) return [polos];
  const t = nos.flatMap((v, i) => Array<number>(i && i < nos.length - 1 ? mult : 4).fill(v));
  return nos.slice(1).map((b, i) => {
    const a = nos[i], k = t.lastIndexOf(a);
    // forma polar do vão nos valores a e b
    const f = (w: number[]) => {
      let d = polos.slice(k - 3, k + 1);
      for (let r = 1; r <= 3; r++) {
        d = d.slice(1).map((q, j) => {
          const i0 = k - 3 + r + j, x = (w[r - 1] - t[i0]) / (t[i0 + 4 - r] - t[i0]);
          return entre(d[j], q, x);
        });
      }
      return d[0];
    };
    return [f([a, a, a]), f([a, a, b]), f([a, b, b]), f([b, b, b])];
  });
}
const GAUSS = [[0, 128 / 225], ...[-1, 1].flatMap((k) => [[k * 0.5384693101056831, 0.47862867049936647], [k * 0.906179845938664, 0.23692688505618908]])].map(([x, p]) => [(1 + x) / 2, p / 2]);
/** Ponto e derivada de um Bézier de qualquer grau. */
function noBezier(c: Vec3[], t: number): [Vec3, Vec3] {
  let q = c;
  while (q.length > 2) q = q.slice(1).map((b, i) => entre(q[i], b, t));
  return [entre(q[0], q[1], t), vezes(soma(q[1], q[0], -1), c.length - 1)];
}

/** Volume fechado pelos retalhos e pelos dois planos de Z constante: fluxo de r/3, exato (polinômios, Gauss 5 × 5). */
function volumeDosRetalhos(retalhos: Retalho[], corte: number, dentro: number, lado: 1 | -1): number {
  let v = 0, area = 0;
  for (const r of retalhos) {
    const sinal = r.nome === "baixo" || r.nome === "dentroBaixo" ? -1 : 1;
    const porV = r.polos.map((l) => emBezier(l, r.nosV, r.grauV, r.grauV - 1));
    for (let j = 0; j < porV[0].length; j++) {
      const colunas = porV[0][0].map((_, k) => emBezier(porV.map((l) => l[j][k]), r.nosU, r.grauU, 1));
      for (let i = 0; i < colunas[0].length; i++) {
        for (const [a, pa] of GAUSS) for (const [b, pb] of GAUSS) {
          const l = colunas.map((c) => noBezier(c[i], a));
          const [p, dv] = noBezier(l.map((q) => q[0]), b), du = noBezier(l.map((q) => q[1]), b)[0];
          v += (sinal * pa * pb * esc([p[0], p[1], p[2] - dentro], vet(du, dv))) / 3;
        }
        // contorno do corte: metade de ∮ x dy − y dx
        if (j === 0 && !r.nome.startsWith("dentro")) for (const [a, pa] of GAUSS) {
          const [p, d] = noBezier(colunas[0][i], a);
          area += (sinal * pa * (p[0] * d[1] - p[1] * d[0])) / 2;
        }
      }
    }
  }
  // a volta do perfil e o V, do corte para dentro, dão a normal para fora só no lado +Z
  return lado * v + (Math.abs(area) * Math.abs(corte - dentro)) / 3;
}

// ---------- encosta ou não ----------

/** Todo o perfil entra na fuselagem em algum Z, e a asa sai dela por um dos lados pelo menos. */
function atravessa(asa: LeitorAsa, alvo: Alvo): boolean {
  const pontos = (z: number, passo = 1) => { const s = asa.em(z); return [...s.ext, ...s.int].filter((_, i) => i % passo === 0); };
  // fora do comprimento `valor` repete a ponta: ali conta como fora
  const v = (p: Vec3) => { const x = alvo.x(p); return x <= alvo.x0 || x >= alvo.x1 ? Infinity : alvo.valor(p); };
  if (![asa.zMin, asa.zMax].some((z) => pontos(z).every((p) => v(p) > 1))) return false;
  const pior = (z: number, passo: number) => Math.max(...pontos(z, passo).map(alvo.valor));
  const M = 100, h = (asa.zMax - asa.zMin) / M, salto = Math.max(1, asa.nos.length >> 2);
  let z = asa.zMin, menor = Infinity;
  for (let i = 0; i <= M; i++) { const q = asa.zMin + i * h, w = pior(q, salto); if (w < menor) [z, menor] = [q, w]; }
  let a = Math.max(asa.zMin, z - h), b = Math.min(asa.zMax, z + h);
  for (let i = 0; i < 16; i++) {
    const [p, q] = [a + (b - a) / 3, b - (b - a) / 3];
    if (pior(p, salto) < pior(q, salto)) b = q;
    else a = p;
  }
  return [z, (a + b) / 2].some((q) => pontos(q).every((p) => v(p) < 1));
}

/**
 * Teste leve, sem calcular a carenagem: a asa por tabela encosta na fuselagem de um jeito que o motor aceita? Conta as
 * cópias de `espelhar`. Medida inválida, extrusão e asa suave de três ou mais estações = não.
 */
export function encosta(p: ParamAsa, f: FeatureFuselagem): boolean {
  if (f.modo === "extrusao" || (p.transicao === "suave" && p.estacoes.length > 2)) return false;
  try {
    const s = superficieFuselagem(f), asa = leitorRegrado(p), pose = poseDaAsa(p);
    return !!s && (p.espelhar || f.espelhar ? [f.pose, poseEspelhada(f.pose)] : [f.pose]).some((q) => atravessa(asa, alvoDe(s, pose, q)));
  } catch {
    return false; // a parte já mostra o próprio erro na árvore
  }
}

// ---------- tudo ----------

export interface CarenagemCalculada {
  juncoes: Juncao[];
  raio: number;
  cauda: number;
  avisos: string[];
}

/**
 * Junções de uma asa (sem pose, lida por `asa`) com uma fuselagem. `daAsa` e `daFus` são as poses na aeronave.
 * Recusa é Error com o motivo; `ForaDaFuselagem` quando a asa nem encosta (com cópias espelhadas, outra pode encostar).
 */
export function calcularCarenagem(
  c: Pick<FeatureCarenagem, "raio" | "cauda" | "automatica">, asa: LeitorAsa, daAsa: Pose, f: FeatureFuselagem, daFus: Pose = f.pose,
): CarenagemCalculada {
  const s = superficieFuselagem(f);
  if (!s) throw new Error("Carenagem: ainda não funciona com fuselagem por extrusão. Use a fuselagem por seções ou por revolução, ou desligue esta carenagem.");
  const alvo = alvoDe(s, daAsa, daFus);
  const dois = (raio: number, cauda: number) => {
    const j = ([1, -1] as const).map((l) => juncao(asa, alvo, l, raio, cauda)).filter((q): q is Juncao => !!q);
    if (!j.length) throw new ForaDaFuselagem("Carenagem: a asa fica inteira dentro da fuselagem. Aumente a envergadura.");
    return j;
  };
  const encolheu = (coube: number) => `A carenagem encolheu até ${Math.round(100 * coube)} % do tamanho pedido onde a fuselagem faz canto, termina ou chega ao meio dela.`;
  if (c.automatica) {
    const q = asa.em(0), corda = Math.hypot(...soma(entre(q.ext[q.ext.length - 1], q.int[q.int.length - 1], 0.5), q.ext[0], -1));
    const m = medidasAutomaticas(corda);
    const tamanhos = [1, 0.75, 0.55, 0.4, 0.3, 0.2];
    let erro: unknown, ponta = Infinity, ultima: CarenagemCalculada | null = null;
    /** `null` = não coube inteira; guarda o motivo e quanto cabe até a ponta da fuselagem */
    const tentar = (raio: number, cauda: number, avisos: string[] = []): CarenagemCalculada | null => {
      try {
        const juncoes = dois(raio, cauda), coube = Math.min(...juncoes.map((j) => j.coube));
        ponta = Math.min(ponta, ...juncoes.map((j) => j.ponta));
        ultima = { juncoes, raio, cauda, avisos: coube >= 0.99 ? avisos : ponta < Infinity ? [encolheu(coube)] : [] };
        return coube < 0.99 ? null : ultima;
      } catch (e) {
        if (e instanceof ForaDaFuselagem) throw e;
        if (e instanceof SemEspaco) ponta = Math.min(ponta, e.ponta);
        erro = e;
        return null;
      }
    };
    // encolhe até caber sem aperto; pula o que passaria da ponta da fuselagem
    for (const k of tamanhos) {
      const r = k * m.cauda < 1.2 * ponta && tentar(k * m.raio, k * m.cauda);
      if (r) return r;
    }
    // a fuselagem acaba logo atrás da fuga: encurta só a cauda, para o raio não sumir junto
    if (ponta >= MINIMO && ponta < Infinity) for (const k of tamanhos) {
      const raio = k * m.raio, cauda = Math.min(k * m.cauda, Math.max(0.1 * raio, 0.95 * ponta));
      const r = tentar(raio, cauda, [`A carenagem ficou com raio de ${mm(raio)} e cauda de ${mm(cauda)}, porque a fuselagem acaba logo atrás da asa. Alongue a fuselagem para ela crescer.`]);
      if (r) return r;
    }
    if (ultima) return ultima;
    throw erro;
  }
  if (!(c.raio > 0 && Number.isFinite(c.raio))) throw new Error("Carenagem: o raio precisa ser maior que zero.");
  if (!(c.cauda >= 0 && Number.isFinite(c.cauda))) throw new Error("Carenagem: a cauda não pode ser negativa.");
  const avisos: string[] = [], minima = 0.1 * c.raio, cauda = Math.max(minima, c.cauda);
  if (c.cauda < minima) avisos.push(`A cauda da carenagem ficou com ${mm(minima)}, o mínimo para este raio.`);
  const juncoes = dois(c.raio, cauda), coube = Math.min(...juncoes.map((j) => j.coube));
  if (coube < 0.99) avisos.push(encolheu(coube));
  return { juncoes, raio: c.raio, cauda, avisos };
}
