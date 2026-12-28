// Avisos dos componentes de aeromodelo (docs/global/componentes-aeromodelo.md §3.6). Conta pura; nunca bloqueia nada.
// Colisão por caixas orientadas e eixos separadores: diz "podem se tocar", não "se tocam".

import type { P2 } from "../aerofolios/curva";
import type { Forma, FormaAsa, FormaFuselagem } from "../aeronave/estrutura/forma";
import { secaoDaAsa } from "../aeronave/estrutura/forma";
import { anelInterno } from "../aeronave/estrutura/secao";
import type { Pose } from "../aeronave/tipos";
import { aplicar, compor, escalar, inverso, lugarDaParte, matrizDosGiros, type Lado, type Lugar, type M3, type Unidade } from "./lugar";
import type { Apoio, Bloco, V3 } from "./tipos";

/** mm; encostar não é invadir */
export const TOLERANCIA = 0.05;
/** mm entre os pontos conferidos nas arestas da caixa */
const PASSO = 4;

export interface Avaliado { unidade: Unidade; nome: string; apoio: Pick<Apoio, "blocos" | "podeFicarFora"> }
export interface Quem { id: string; lado: Lado }
export interface Aviso {
  tipo: "corpo" | "varredura" | "folga" | "fora";
  quem: Quem[];
  /** mm: quanto um precisa andar para sair do outro, ou quanto passa da casca */
  medida: number;
  texto: string;
}

/** Caixa no sistema da aeronave: centro, meias medidas e os três eixos dela (linhas). */
export interface Caixa { centro: V3; meia: V3; eixos: M3 }

/** O `giro` do bloco segue a convenção dos componentes: graus, X, Y e Z fixos, em torno do centro dele. */
export function caixaDoBloco(b: Bloco, l: Lugar): Caixa {
  const { r, t } = compor(l, { r: matrizDosGiros(b.giro ?? [0, 0, 0]), t: b.centro });
  return { centro: t, meia: b.meia, eixos: [0, 1, 2].map((i) => r.map((k) => k[i])) as M3 };
}

const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Menor deslocamento (mm) que separa as duas caixas; 0 = não se invadem. */
export function invasao(a: Caixa, b: Caixa): number {
  const d = a.centro.map((v, i) => b.centro[i] - v) as V3;
  // esferas em volta das caixas: longe, nem começa
  if (Math.hypot(...d) >= Math.hypot(...a.meia) + Math.hypot(...b.meia)) return 0;
  const alcance = (c: Caixa, n: V3) => c.meia.reduce((s, m, i) => s + m * Math.abs(escalar(c.eixos[i], n)), 0);
  let menor = Infinity;
  for (const n of [...a.eixos, ...b.eixos, ...a.eixos.flatMap((u) => b.eixos.map((v) => vetorial(u, v)))]) {
    const c = Math.hypot(...n);
    // arestas paralelas: os eixos das faces já respondem
    if (c < 1e-6) continue;
    const v = (alcance(a, n) + alcance(b, n) - Math.abs(escalar(d, n))) / c;
    if (v <= 0) return 0;
    menor = Math.min(menor, v);
  }
  return menor;
}

const texto = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mm`;
const quem = (a: Avaliado): Quem => ({ id: a.unidade.id, lado: a.unidade.lado });
const chamar = (a: Avaliado) => (a.unidade.lado === "espelho" ? `${a.nome} (espelho)` : a.nome);
const carrega = (a: Unidade, b: Unidade) => b.montadoEm?.id === a.id && b.montadoEm.lado === a.lado;

/**
 * Pares que podem se tocar, um aviso por par: o do pior tipo (corpo, depois varredura, depois folga) com a maior
 * invasão. Folga com folga não conta: dois vãos livres podem ser o mesmo vão. Quem está montado no outro não conta.
 */
export function colisoes(itens: readonly Avaliado[]): Aviso[] {
  const caixas = itens.map((a) => a.apoio.blocos.map((b) => ({ que: b.que, caixa: caixaDoBloco(b, a.unidade.lugar) }))), out: Aviso[] = [];
  for (let i = 0; i < itens.length; i++) for (let j = i + 1; j < itens.length; j++) {
    const a = itens[i], b = itens[j], pior = { corpo: 0, varredura: 0, folga: 0 };
    if (carrega(a.unidade, b.unidade) || carrega(b.unidade, a.unidade)) continue;
    for (const p of caixas[i]) for (const q of caixas[j]) {
      if (p.que === "folga" && q.que === "folga") continue;
      const que = p.que === "folga" || q.que === "folga" ? "folga" : p.que === "varredura" || q.que === "varredura" ? "varredura" : "corpo";
      pior[que] = Math.max(pior[que], invasao(p.caixa, q.caixa));
    }
    const tipo = (["corpo", "varredura", "folga"] as const).find((t) => pior[t] > TOLERANCIA);
    if (!tipo) continue;
    const nomes = `${chamar(a)} e ${chamar(b)}`, m = texto(pior[tipo]);
    out.push({
      tipo, quem: [quem(a), quem(b)], medida: pior[tipo],
      texto: { corpo: `${nomes} podem se tocar: ${m} de invasão.`, varredura: `${nomes} podem se tocar em movimento: ${m} de invasão.`, folga: `${nomes}: falta espaço livre em volta (${m}).` }[tipo],
    });
  }
  return out;
}

// ---------- fora da casca ----------

export interface Casca {
  forma: Forma;
  /** mm, perpendicular à pele; função = parede por posição ao longo da parte */
  parede: number | ((s: number) => number);
  pose?: Pose;
  /** asa inteira (`ParamAsa.inteira`): a outra metade é o espelho em Z da peça */
  inteira?: boolean;
}

/** Ponto a menos de `r` do segmento a–b conta como fora. */
interface Trecho { a: P2; b: P2; r: number }

function aoSegmento(p: P2, a: P2, b: P2): number {
  const u: P2 = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1)));
  return Math.hypot(a[0] + k * u[0] - p[0], a[1] + k * u[1] - p[1]);
}

/** Quanto o ponto precisa entrar para ficar a `r` de todos os trechos da volta fechada; ≤ 0 = já está. */
function falta(p: P2, l: Trecho[]): number {
  let dentro = false, m = -Infinity, perto = Infinity, r = 0;
  for (const t of l) {
    const { a, b } = t, d = aoSegmento(p, a, b);
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1])) dentro = !dentro;
    m = Math.max(m, t.r - d);
    if (d < perto) { perto = d; r = t.r; }
  }
  return dentro ? m : perto + r;
}

/** Volta da pele da asa em `z`, com a parede de cada trecho no plano da seção (mesma conta de `secaoInterna`). */
function voltaDaAsa(f: FormaAsa, z: number, parede: number): Trecho[] {
  const s = secaoDaAsa(f, z), out: Trecho[] = [], u = s.ext.length - 1;
  const por = (a: P2, b: P2, andam: P2[]) => {
    const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (c < 1e-9) return;
    const n: P2 = [(b[1] - a[1]) / c, (a[0] - b[0]) / c];
    out.push({ a, b, r: parede * Math.hypot(1, Math.max(...andam.map((d) => Math.abs(d[0] * n[0] + d[1] * n[1])))) });
  };
  for (const [l, ds] of [[s.ext, s.dExt], [s.int, s.dInt]] as const) for (let i = 1; i <= u; i++) por(l[i - 1], l[i], ds.flatMap((d) => [d[i - 1], d[i]]));
  por(s.ext[u], s.int[u], [...s.dExt, ...s.dInt].map((d) => d[u]));
  return out;
}

/**
 * Volta (z, y) do oco da fuselagem, já com a parede descontada; onde não cabe oco, só o ponto do meio. Os anéis são
 * caros: saem de 1 em 1 mm, ficam guardados, e entre dois deles vale a reta.
 */
function ocoDaFuselagem(f: FormaFuselagem, em: (s: number) => number): (x: number) => Trecho[] {
  const aneis = new Map<number, P2[] | null>();
  const anel = (x: number) => {
    let l = aneis.get(x);
    if (l === undefined) aneis.set(x, (l = anelInterno(f, x, em(x), 192)));
    return l;
  };
  return (x) => {
    const k = Math.floor(x), u = x - k, a = k >= f.de + em(k) ? anel(k) : null, b = a && u && k + 1 <= f.ate - em(k + 1) ? anel(k + 1) : null;
    const l: P2[] = (a && (u ? b && a.map((p, i): P2 => [p[0] + (b[i][0] - p[0]) * u, p[1] + (b[i][1] - p[1]) * u]) : a)) ?? anel(x) ?? [[0, f.pele.secaoEm(x).centroY]];
    return l.map((p, i) => ({ a: p, b: l[(i + 1) % l.length], r: 0 }));
  };
}

/** Da peça para o sistema da forma. `naPeca` da asa é giro e deslocamento (e espelho, na metade −Z). */
function paraForma(f: Forma): (p: V3) => V3 {
  if (f.tipo === "fuselagem") return (p) => p;
  const o = f.naPeca([0, 0, 0]), e = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((u) => f.naPeca(u).map((v, i) => v - o[i]) as V3);
  return (p) => { const d = p.map((v, i) => v - o[i]) as V3; return e.map((u) => escalar(u, d)) as V3; };
}

const limitar = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Quanto cada ponto da peça passa do oco da casca (mm); ≤ 0 = dentro. As voltas já feitas ficam guardadas. */
export function medidorDaCasca({ forma, parede, inteira }: Casca): (p: V3) => number {
  const levar = paraForma(forma), voltas = new Map<number, Trecho[]>(), em = typeof parede === "function" ? parede : () => parede;
  const volta = forma.tipo === "asa" ? (s: number) => voltaDaAsa(forma, s, em(s)) : ocoDaFuselagem(forma, em);
  const voltaEm = (s: number) => {
    let v = voltas.get(s);
    if (!v) voltas.set(s, (v = volta(s)));
    return v;
  };
  const medir = (p: V3) => {
    const q = levar(p), [s, c]: [number, P2] = forma.tipo === "asa" ? [q[2], [q[0], q[1]]] : [q[0], [q[2], q[1]]];
    // a fuselagem é tampada nas pontas; a asa é aberta na raiz e na ponta
    const t = forma.tipo === "asa" ? 0 : em(limitar(s, forma.de, forma.ate)), dentro = limitar(s, forma.de + t, forma.ate - t), passa = Math.abs(s - dentro), f = falta(c, voltaEm(dentro));
    return passa > 0 ? Math.hypot(passa, Math.max(0, f)) : f;
  };
  return inteira ? (p) => Math.min(medir(p), medir([p[0], p[1], -p[2]])) : medir;
}

/** Cantos e pontos das 12 arestas da caixa. */
function* pontosDasArestas({ centro, meia, eixos }: Caixa): Generator<V3> {
  const em = (k: V3): V3 => centro.map((v, j) => v + k.reduce((s, x, i) => s + x * meia[i] * eixos[i][j], 0)) as V3;
  for (let i = 0; i < 3; i++) {
    const n = Math.max(1, Math.ceil((2 * meia[i]) / PASSO));
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (let q = 0; q <= n; q++) {
      const k: V3 = [0, 0, 0];
      k[i] = (2 * q) / n - 1; k[(i + 1) % 3] = a; k[(i + 2) % 3] = b;
      yield em(k);
    }
  }
}

const avisoFora = (a: Avaliado, medida: number): Aviso => ({ tipo: "fora", quem: [quem(a)], medida, texto: `${a.nome} passa ${texto(medida)} da casca.` });

/**
 * Componentes presos a uma parte e que passam do oco dela. O espelho não é
 * conferido: a parte do outro lado é o espelho também, e o resultado é o do original.
 */
export function foraDaCasca(itens: readonly Avaliado[], casca: Casca): Aviso[] {
  const medir = medidorDaCasca(casca), volta = casca.pose && inverso(lugarDaParte(casca.pose));
  return itens.flatMap((a): Aviso[] => {
    if (a.apoio.podeFicarFora || a.unidade.lado === "espelho") return [];
    const { lugar } = a.unidade, local = volta ? compor(volta, lugar) : lugar;
    let pior = 0;
    for (const b of a.apoio.blocos) if (b.que === "corpo") for (const p of pontosDasArestas(caixaDoBloco(b, local))) pior = Math.max(pior, medir(p));
    return pior > TOLERANCIA ? [avisoFora(a, pior)] : [];
  });
}

/** Casca de uma parte da aeronave; `espelhar` = há outra igual do outro lado de Z = 0. */
export interface CascaDaPeca extends Casca { id: string; espelhar?: boolean }

/**
 * Para o componente que não está preso a parte nenhuma: cada ponto precisa estar dentro de alguma casca (a bateria pode
 * passar da fuselagem para a raiz da asa). Preso a uma (`em`), só a dela vale. Quem pode ficar fora não é conferido.
 */
export function foraDasCascas(cascas: readonly CascaDaPeca[]): (a: Avaliado, em?: string) => Aviso | null {
  const medidores = cascas.map((c) => {
    const medir = medidorDaCasca(c), volta = c.pose && inverso(lugarDaParte(c.pose)), daqui = (p: V3) => medir(volta ? aplicar(volta, p) : p);
    return { id: c.id, medir: c.espelhar ? (p: V3) => Math.min(daqui(p), daqui([p[0], p[1], -p[2]])) : daqui };
  });
  return (a, em) => {
    if (a.apoio.podeFicarFora) return null;
    const l = medidores.filter((m) => em === undefined || m.id === em);
    if (!l.length) return null;
    let pior = 0;
    for (const b of a.apoio.blocos) if (b.que === "corpo") for (const p of pontosDasArestas(caixaDoBloco(b, a.unidade.lugar))) {
      let menor = Infinity;
      for (let i = 0; i < l.length; i++) {
        menor = Math.min(menor, l[i].medir(p));
        if (menor > TOLERANCIA) continue;
        // o próximo ponto começa pela casca que serviu a este
        if (i) l.unshift(...l.splice(i, 1));
        break;
      }
      pior = Math.max(pior, menor);
    }
    return pior > TOLERANCIA ? avisoFora(a, pior) : null;
  };
}
