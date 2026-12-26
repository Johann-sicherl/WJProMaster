// "Definir totalmente" o esboço: cria só as relações e cotas que faltam para zerar os graus de liberdade.
// Módulo puro (testado em Node por `scripts/teste-definir-total.ts`).
//
// Como funciona:
// 1. As relações/cotas que já existem viram linhas de uma matriz (o gradiente de cada equação em relação
//    às coordenadas dos pontos e aos raios). Uma candidata só interessa se a linha dela for independente
//    das que já estão lá: é um teste barato, que descarta as redundantes sem chamar o solver.
// 2. As que passam vão ao solver do esboço em bloco; ele confirma (sem conflito, sem redundância, graus de
//    liberdade caindo o esperado e geometria parada). Bloco recusado é dividido até achar a culpada.
// 3. Primeiro as relações que a geometria já cumpre, depois as cotas, com o valor atual.

import { ehCota, type CotaEsboco, type FeatureEsboco, type GeoEsboco, type RestricaoEsboco } from "../model";
import { desenharCota, medirCota, PASSO_COTA_PX, textoCota } from "./cotas";
import {
  amostrar, dist, distPontoSegmento, EIXO_H, EIXO_V, extremidades, mapaPontos, ORIGEM, pontosDaGeo, sub, type MapaPontos, type P2,
} from "./geometria";
import { referencias, restringir, type NovaRestricao } from "./operacoes";
import { TOL_ANGULO_AUTO } from "./relacoesAuto";
import { TAMANHO_MAX_SOLVER, tamanhoSolver, uniaoDoEsboco, type ResultadoSolver, type SolverEsboco } from "./solver";

/** Relações que o comando sabe criar, na ordem em que são tentadas. */
export const RELACOES_DEFINIR = [
  "coincidente", "horizontal", "vertical", "concentrico", "tangente", "perpendicular", "paralelo", "colinear", "igual", "pontoMedio",
] as const;
export type RelacaoDefinir = (typeof RELACOES_DEFINIR)[number];

export interface OpcoesDefinir {
  /** Entidades (geometrias e pontos) a definir; vazio ou ausente = esboço inteiro. */
  ids?: Iterable<string>;
  relacoes: Iterable<RelacaoDefinir>;
  cotas: boolean;
  /** "base": horizontais e verticais a partir da referência; "medidas": comprimentos e ângulos, depois a posição. */
  esquema: "base" | "medidas";
  /** Ponto de onde saem as cotas (padrão: origem do esboço). */
  referencia?: string;
  /** Também cotar os pontos de passagem das splines (podem ser muitos). */
  cotarSplines?: boolean;
  /**
   * Ajustar o que está quase alinhado (±1° e raio de encaixe `tol`, em mm). Desligado, a geometria não anda:
   * só entram as relações que ela já cumpre.
   */
  ajustar?: boolean;
  tol?: number;
  /** Escala da tela (mm por pixel), para as cotas nascerem espaçadas. */
  mmPx: number;
}

export type MotivoSobra = "spline" | "semCotas" | "recusada";

export interface ResultadoDefinir {
  estado: "definiu" | "jaDefinido" | "conflito" | "grande" | "parcial" | "nada";
  relacoes: string[]; // ids criados
  cotas: string[];
  glAntes: number;
  gl: number;
  /** Graus de liberdade que sobraram dentro do que se pediu para definir. */
  glAlvo: number;
  sobras: { id: string; motivo: MotivoSobra }[];
  /** Relações quase cumpridas (±1° / encaixe) que ficaram de fora por `ajustar` estar desligado. */
  quase: number;
  /** Maior deslocamento de um ponto (mm). */
  deslocamento: number;
}

type Solver = Pick<SolverEsboco, "resolver">;
type Linha = Extract<GeoEsboco, { tipo: "linha" }>;
type Redondo = Extract<GeoEsboco, { tipo: "circulo" | "arco" }>;

/** Desvio (mm) até o qual a geometria "já cumpre" a relação. */
const TOL_EXATA = 1e-4;
/** Deslocamento máximo aceito com a geometria parada (mm). */
const TOL_PARADA = 1e-3;

// ---------- matriz das equações ----------

/** Linha esparsa: parâmetro → coeficiente. Parâmetros: "<ponto>.x", "<ponto>.y", "<geo>.r". */
type Esparsa = Map<number, number>;

/** Conjunto de equações independentes (eliminação esparsa: cada linha guarda o pivô dela). */
class Base {
  private linhas: Esparsa[] = [];
  private pivoDe = new Map<number, number>(); // coluna → índice da linha
  get posto(): number { return this.linhas.length; }

  /** O que sobra da linha depois de tirar o que a base já determina (null = dependente). */
  private reduzir(l: Esparsa): Esparsa | null {
    let n = 0;
    for (const v of l.values()) n += v * v;
    n = Math.sqrt(n);
    if (n < 1e-9) return null;
    const w: Esparsa = new Map();
    for (const [k, v] of l) w.set(k, v / n);
    for (;;) {
      // sempre pela linha mais antiga: ela só traz colunas de pivôs mais novos
      let i = Infinity, col = -1;
      for (const k of w.keys()) {
        const j = this.pivoDe.get(k);
        if (j !== undefined && j < i) { i = j; col = k; }
      }
      if (col < 0) break;
      const f = w.get(col)!;
      for (const [k, v] of this.linhas[i]) {
        const s = (w.get(k) ?? 0) - f * v;
        if (Math.abs(s) < 1e-10) w.delete(k);
        else w.set(k, s);
      }
      w.delete(col);
    }
    for (const v of w.values()) if (Math.abs(v) > 1e-6) return w;
    return null;
  }

  independente(l: Esparsa): boolean { return this.reduzir(l) !== null; }

  somar(l: Esparsa): boolean {
    const w = this.reduzir(l);
    if (!w) return false;
    let col = -1, m = 0;
    for (const [k, v] of w) if (Math.abs(v) > m) { m = Math.abs(v); col = k; }
    const p = w.get(col)!;
    for (const [k, v] of w) w.set(k, v / p);
    this.pivoDe.set(col, this.linhas.length);
    this.linhas.push(w);
    return true;
  }

  copiar(): Base {
    const b = new Base();
    b.linhas = [...this.linhas];
    b.pivoDe = new Map(this.pivoDe);
    return b;
  }
}

/** Uma equação: função das coordenadas e a lista de parâmetros de que ela depende. */
interface Equacao { f: (v: (k: string) => number) => number; ks: string[] }

class Modelo {
  readonly pts: MapaPontos;
  readonly geos: Map<string, GeoEsboco>;
  private cols = new Map<string, number>();
  readonly escala: number;

  constructor(readonly esb: FeatureEsboco) {
    this.pts = mapaPontos(esb);
    this.geos = new Map(esb.geos.map((g) => [g.id, g]));
    for (const p of esb.pontos) { this.col(`${p.id}.x`); this.col(`${p.id}.y`); }
    for (const g of esb.geos) if (g.tipo === "circulo" || g.tipo === "arco") this.col(`${g.id}.r`);
    let m = 1;
    for (const p of this.pts.values()) m = Math.max(m, Math.abs(p.x), Math.abs(p.y));
    this.escala = m;
  }

  private col(k: string) { this.cols.set(k, this.cols.size); }
  get parametros(): number { return this.cols.size; }

  valor = (k: string): number => {
    const i = k.lastIndexOf("."), id = k.slice(0, i), c = k.slice(i + 1);
    if (c === "r") return (this.geos.get(id) as Redondo).r;
    if (id === EIXO_H) return c === "x" ? 1 : 0;
    if (id === EIXO_V) return c === "x" ? 0 : 1;
    return this.pts.get(id)![c as "x" | "y"];
  };

  /** Gradiente da equação por diferença central, só nos parâmetros que podem mudar. */
  gradiente(e: Equacao): Esparsa {
    const l: Esparsa = new Map();
    const h = 1e-5 * Math.max(1, this.escala * 1e-2);
    for (const k of new Set(e.ks)) {
      const c = this.cols.get(k);
      if (c === undefined) continue; // origem e eixos: fixos
      const v0 = this.valor(k);
      const com = (v: number) => e.f((q) => (q === k ? v : this.valor(q)));
      const d = (com(v0 + h) - com(v0 - h)) / (2 * h);
      if (Math.abs(d) > 1e-8) l.set(c, d);
    }
    return l;
  }

  unitario(k: string): Esparsa {
    const c = this.cols.get(k);
    return new Map(c === undefined ? [] : [[c, 1]]);
  }

  /** Pontas da reta: linha do esboço ou eixo. */
  reta(id: string): [string, string] | null {
    if (id === EIXO_H || id === EIXO_V) return [ORIGEM, id];
    const g = this.geos.get(id);
    return g?.tipo === "linha" ? [g.p1, g.p2] : null;
  }
  redondo(id: string): Redondo | null {
    const g = this.geos.get(id);
    return g && (g.tipo === "circulo" || g.tipo === "arco") ? g : null;
  }
  ponto(id: string): string {
    const g = this.geos.get(id);
    return g && "c" in g ? g.c : id;
  }
}

const xy = (...ps: string[]) => ps.flatMap((p) => [`${p}.x`, `${p}.y`]);
type V = (k: string) => number;
const d2 = (v: V, a: string, b: string) => Math.hypot(v(`${b}.x`) - v(`${a}.x`), v(`${b}.y`) - v(`${a}.y`));
/** Distância com sinal do ponto p à reta a→b. */
const naReta = (v: V, p: string, a: string, b: string) => {
  const dx = v(`${b}.x`) - v(`${a}.x`), dy = v(`${b}.y`) - v(`${a}.y`);
  return ((v(`${p}.x`) - v(`${a}.x`)) * dy - (v(`${p}.y`) - v(`${a}.y`)) * dx) / (Math.hypot(dx, dy) || 1);
};
/** Ângulo (rad) entre as retas, sem sentido, medido a partir de `alvo` (0 = paralelas, π/2 = perpendiculares). */
const entreRetas = (v: V, r: [string, string], s: [string, string], alvo: number) => {
  const a = Math.atan2(v(`${r[1]}.y`) - v(`${r[0]}.y`), v(`${r[1]}.x`) - v(`${r[0]}.x`));
  const b = Math.atan2(v(`${s[1]}.y`) - v(`${s[0]}.y`), v(`${s[1]}.x`) - v(`${s[0]}.x`));
  let d = (b - a - alvo) % Math.PI;
  if (d > Math.PI / 2) d -= Math.PI;
  if (d < -Math.PI / 2) d += Math.PI;
  return d;
};

/** Equações que vêm da própria geometria (arco com as pontas no raio, elipse, parábola). */
function equacoesDaGeo(g: GeoEsboco): Equacao[] {
  const elipse = (g: { c: string; m1: string; m2: string; n1: string; n2: string }): Equacao[] => {
    const meio = (a: string, b: string, e: "x" | "y"): Equacao => ({ ks: [`${a}.${e}`, `${b}.${e}`, `${g.c}.${e}`], f: (v) => v(`${a}.${e}`) + v(`${b}.${e}`) - 2 * v(`${g.c}.${e}`) });
    return [
      meio(g.m1, g.m2, "x"), meio(g.m1, g.m2, "y"), meio(g.n1, g.n2, "x"), meio(g.n1, g.n2, "y"),
      { ks: xy(g.c, g.m1, g.n1), f: (v) => entreRetas(v, [g.c, g.m1], [g.c, g.n1], Math.PI / 2) },
    ];
  };
  switch (g.tipo) {
    case "arco":
      return [g.ini, g.fim].map((p) => ({ ks: [...xy(g.c, p), `${g.id}.r`], f: (v: V) => d2(v, g.c, p) - v(`${g.id}.r`) }));
    case "elipse": return elipse(g);
    case "arcoElipse": return [...elipse(g), ...[g.ini, g.fim].map((p) => naElipse(g, p))];
    case "parabola":
      return [g.ini, g.fim].map((p) => ({
        ks: xy(g.v, g.f, p),
        // distância ao foco = distância à diretriz
        f: (v: V) => {
          const fx = v(`${g.f}.x`) - v(`${g.v}.x`), fy = v(`${g.f}.y`) - v(`${g.v}.y`), f = Math.hypot(fx, fy) || 1;
          return d2(v, p, g.f) - (((v(`${p}.x`) - v(`${g.v}.x`)) * fx + (v(`${p}.y`) - v(`${g.v}.y`)) * fy) / f + f);
        },
      }));
    default: return [];
  }
}

function naElipse(g: { c: string; m1: string; n1: string }, p: string): Equacao {
  return {
    ks: xy(g.c, g.m1, g.n1, p),
    f: (v) => {
      const a = d2(v, g.c, g.m1) || 1, b = d2(v, g.c, g.n1) || 1;
      const ux = (v(`${g.m1}.x`) - v(`${g.c}.x`)) / a, uy = (v(`${g.m1}.y`) - v(`${g.c}.y`)) / a;
      const px = v(`${p}.x`) - v(`${g.c}.x`), py = v(`${p}.y`) - v(`${g.c}.y`);
      return (Math.hypot((px * ux + py * uy) / a, (py * ux - px * uy) / b) - 1) * Math.min(a, b);
    },
  };
}

/** Ponta comum (mesmo ponto ou pontos unidos por Coincidente) de duas curvas. */
function pontaComum(m: Modelo, a: string, b: string): string | null {
  const ea = m.geos.get(a) && extremidades(m.geos.get(a)!), eb = m.geos.get(b) && extremidades(m.geos.get(b)!);
  if (!ea || !eb) return null;
  for (const p of ea) for (const q of eb) {
    if (p === q || m.esb.restricoes.some((r) => r.tipo === "coincidente" && ((r.a === p && r.b === q) || (r.a === q && r.b === p)))) return p;
  }
  return null;
}

/** Equações de uma relação ou cota (as mesmas que o solver usa, escritas em mm ou radianos). */
function equacoes(m: Modelo, r: NovaRestricao): Equacao[] {
  const dif = (a: string, b: string, e: "x" | "y"): Equacao => ({ ks: [`${a}.${e}`, `${b}.${e}`], f: (v) => v(`${b}.${e}`) - v(`${a}.${e}`) });
  const pontoNaReta = (p: string, l: [string, string]): Equacao => ({ ks: xy(p, ...l), f: (v) => naReta(v, p, l[0], l[1]) });
  const angulo = (l: [string, string], s: [string, string], alvo: number): Equacao => ({ ks: xy(...l, ...s), f: (v) => entreRetas(v, l, s, alvo) });
  const fixar = (k: string): Equacao => ({ ks: [k], f: (v) => v(k) });
  switch (r.tipo) {
    case "coincidente": {
      const [p, g] = m.pts.has(r.a) ? [r.a, r.b] : [r.b, r.a];
      if (m.pts.has(g)) return [dif(p, g, "x"), dif(p, g, "y")];
      const l = m.reta(g), c = m.redondo(g), geo = m.geos.get(g);
      if (l) return [pontoNaReta(p, l)];
      if (c) return [{ ks: [...xy(c.c, p), `${c.id}.r`], f: (v) => d2(v, c.c, p) - v(`${c.id}.r`) }];
      if (geo?.tipo === "elipse" || geo?.tipo === "arcoElipse") return [naElipse(geo, p)];
      if (geo?.tipo === "parabola") return equacoesDaGeo({ ...geo, ini: p, fim: p }).slice(0, 1);
      return [];
    }
    case "horizontal":
    case "vertical": {
      const e = r.tipo === "horizontal" ? "y" : "x";
      const l = r.b ? [r.a, r.b] : m.reta(r.a);
      return l ? [dif(l[0], l[1], e)] : [];
    }
    case "paralelo":
    case "perpendicular": {
      const a = m.reta(r.a), b = m.reta(r.b);
      return a && b ? [angulo(a, b, r.tipo === "paralelo" ? 0 : Math.PI / 2)] : [];
    }
    case "colinear": {
      const a = m.reta(r.a), b = m.reta(r.b);
      return a && b ? [pontoNaReta(b[0], a), pontoNaReta(b[1], a)] : [];
    }
    case "tangente": {
      const l = m.reta(r.a) ?? m.reta(r.b);
      const a = m.redondo(r.a), b = m.redondo(r.b);
      const comum = pontaComum(m, r.a, r.b);
      if (l) {
        const c = a ?? b;
        if (!c) return [];
        // ponta comum: raio perpendicular à linha nesse ponto (a distância ao centro já é o raio)
        if (comum) {
          const p = extremidades(c)!.reduce((x, y) => (dist(m.pts.get(x)!, m.pts.get(comum)!) <= dist(m.pts.get(y)!, m.pts.get(comum)!) ? x : y));
          return [angulo(l, [c.c, p], Math.PI / 2)];
        }
        return [{ ks: [...xy(c.c, ...l), `${c.id}.r`], f: (v) => Math.abs(naReta(v, c.c, l[0], l[1])) - v(`${c.id}.r`) }];
      }
      if (!a || !b) return [];
      if (comum) return [angulo([a.c, comum], [b.c, comum], 0)];
      const d = dist(m.pts.get(a.c)!, m.pts.get(b.c)!);
      const s = Math.abs(d - a.r - b.r) <= Math.abs(d - Math.abs(a.r - b.r)) ? null : Math.sign(a.r - b.r) || 1;
      return [{
        ks: [...xy(a.c, b.c), `${a.id}.r`, `${b.id}.r`],
        f: (v) => d2(v, a.c, b.c) - (s === null ? v(`${a.id}.r`) + v(`${b.id}.r`) : s * (v(`${a.id}.r`) - v(`${b.id}.r`))),
      }];
    }
    case "igual": {
      const a = m.reta(r.a), b = m.reta(r.b), ca = m.redondo(r.a), cb = m.redondo(r.b);
      if (a && b) return [{ ks: xy(...a, ...b), f: (v) => d2(v, ...a) - d2(v, ...b) }];
      if (ca && cb) return [{ ks: [`${ca.id}.r`, `${cb.id}.r`], f: (v) => v(`${ca.id}.r`) - v(`${cb.id}.r`) }];
      return [];
    }
    case "concentrico": {
      const a = m.ponto(r.a), b = m.ponto(r.b);
      return [dif(a, b, "x"), dif(a, b, "y")];
    }
    case "pontoMedio": {
      const l = m.reta(r.g);
      if (!l) return [];
      return (["x", "y"] as const).map((e) => ({ ks: [`${r.p}.${e}`, `${l[0]}.${e}`, `${l[1]}.${e}`], f: (v: V) => (v(`${l[0]}.${e}`) + v(`${l[1]}.${e}`)) / 2 - v(`${r.p}.${e}`) }));
    }
    case "simetrico": {
      const l = m.reta(r.g);
      if (!l) return [];
      return [
        { ks: xy(r.a, r.b, ...l), f: (v) => naReta(v, r.a, l[0], l[1]) + naReta(v, r.b, l[0], l[1]) },
        {
          ks: xy(r.a, r.b, ...l), f: (v) => {
            const dx = v(`${l[1]}.x`) - v(`${l[0]}.x`), dy = v(`${l[1]}.y`) - v(`${l[0]}.y`);
            return ((v(`${r.b}.x`) - v(`${r.a}.x`)) * dx + (v(`${r.b}.y`) - v(`${r.a}.y`)) * dy) / (Math.hypot(dx, dy) || 1);
          },
        },
      ];
    }
    case "fixo": {
      const p = m.ponto(r.a);
      return [fixar(`${p}.x`), fixar(`${p}.y`), ...(r.r !== undefined && m.redondo(r.a) ? [fixar(`${r.a}.r`)] : [])];
    }
    case "padraoLinear": return [dif(r.a, r.b, "x"), dif(r.a, r.b, "y")];
    case "padraoCircular": {
      const c = r.p ? m.pts.get(r.p) : { x: r.cx, y: r.cy };
      if (!c) return [];
      const a = (r.ang * Math.PI) / 180, co = Math.cos(a), se = Math.sin(a);
      const cx = (v: V) => (r.p ? v(`${r.p}.x`) : r.cx), cy = (v: V) => (r.p ? v(`${r.p}.y`) : r.cy);
      const ks = [...xy(r.a, r.b), ...(r.p ? xy(r.p) : [])];
      return [
        { ks, f: (v) => v(`${r.b}.x`) - cx(v) - (v(`${r.a}.x`) - cx(v)) * co + (v(`${r.a}.y`) - cy(v)) * se },
        { ks, f: (v) => v(`${r.b}.y`) - cy(v) - (v(`${r.a}.x`) - cx(v)) * se - (v(`${r.a}.y`) - cy(v)) * co },
      ];
    }
    case "distancia": {
      const la = m.reta(r.a), lb = r.b ? m.reta(r.b) : null;
      if (!r.b) return la ? [{ ks: xy(...la), f: (v) => d2(v, ...la) }] : [];
      const a = m.ponto(r.a), b = m.ponto(r.b);
      if (la && lb) return [pontoNaReta(m.geos.get(r.b) ? lb[0] : ORIGEM, la)];
      if (la) return [pontoNaReta(b, la)];
      if (lb) return [pontoNaReta(a, lb)];
      return [{ ks: xy(a, b), f: (v) => d2(v, a, b) }];
    }
    case "distanciaH": return [dif(m.ponto(r.a), m.ponto(r.b), "x")];
    case "distanciaV": return [dif(m.ponto(r.a), m.ponto(r.b), "y")];
    case "raio":
    case "diametro": return m.redondo(r.a) ? [fixar(`${r.a}.r`)] : [];
    case "angulo": {
      const a = m.reta(r.a), b = m.reta(r.b);
      return a && b ? [angulo(a, b, entreRetas(m.valor, a, b, 0))] : [];
    }
  }
}

/** Matriz do esboço como ele está (geometria + relações e cotas que comandam). */
function montarBase(m: Modelo): Base {
  const b = new Base();
  // cota do passo do padrão linear: comanda o passo, não entra como equação (como no solver)
  const doPadrao = new Set(m.esb.restricoes.flatMap((r) => (r.tipo === "padraoLinear" ? [r.cota1, r.cota2] : [])));
  for (const r of m.esb.restricoes) {
    if (r.tipo === "fixo") for (const e of equacoesSeguras(m, r)) b.somar(m.gradiente(e));
  }
  for (const g of m.esb.geos) for (const e of equacoesDaGeo(g)) b.somar(m.gradiente(e));
  for (const r of m.esb.restricoes) {
    if (r.tipo === "fixo" || doPadrao.has(r.id) || (ehCota(r) && r.referencia)) continue;
    for (const e of equacoesSeguras(m, r)) b.somar(m.gradiente(e));
  }
  return b;
}

/** Relação com referência apagada (sobra de arquivo antigo): o solver também a ignora. */
function equacoesSeguras(m: Modelo, r: NovaRestricao): Equacao[] {
  try {
    const es = equacoes(m, r);
    for (const e of es) for (const k of e.ks) if (!Number.isFinite(m.valor(k))) return [];
    return es;
  } catch {
    return [];
  }
}

// ---------- candidatas a relação ----------

interface Candidata {
  r: NovaRestricao;
  /** Quanto a geometria está fora da relação (mm). */
  erro: number;
}

interface Alcance {
  dentro: (id: string) => boolean;
  tol: number;
  tolAng: number;
}

/** Relações que a geometria cumpre (ou quase cumpre, conforme as tolerâncias), na ordem de preferência. */
function candidatasRelacao(m: Modelo, permitidas: Set<RelacaoDefinir>, o: Alcance): Candidata[] {
  const { esb, pts } = m;
  const out: Candidata[] = [];
  const por = (t: RelacaoDefinir, r: NovaRestricao, erro: number) => { if (permitidas.has(t)) out.push({ r, erro }); };
  const doTexto = new Set(esb.geos.filter((g) => g.tipo === "texto" || g.oculta).flatMap(pontosDaGeo));
  const visiveis = esb.geos.filter((g) => !g.oculta && g.tipo !== "texto");
  const daSpline = new Set(visiveis.flatMap((g) => (g.tipo === "spline" ? g.pontos.slice(1, -1) : [])));
  const par = (a: string, b: string) => o.dentro(a) && o.dentro(b);
  const copia = new Set(esb.restricoes.flatMap((r) => (r.tipo === "padraoLinear" || r.tipo === "padraoCircular" ? [r.b] : [])));
  const linhas = visiveis.filter((g): g is Linha => g.tipo === "linha" && dist(pts.get(g.p1)!, pts.get(g.p2)!) > 1e-6);
  const redondos = visiveis.filter((g): g is Redondo => g.tipo === "circulo" || g.tipo === "arco");
  const centros = new Set(redondos.map((g) => g.c));

  // ponto sobre ponto (centro com centro fica para a Concêntrica)
  const ids = [ORIGEM, ...esb.pontos.map((p) => p.id)].filter((id) => !doTexto.has(id) && !daSpline.has(id) && o.dentro(id));
  const ord = ids.map((id) => ({ id, p: pts.get(id)! })).sort((a, b) => a.p.x - b.p.x);
  const daMesma = new Map<string, Set<string>>();
  for (const g of esb.geos) for (const p of pontosDaGeo(g)) (daMesma.get(p) ?? daMesma.set(p, new Set()).get(p)!).add(g.id);
  const mesmaGeo = (a: string, b: string) => { const s = daMesma.get(a), t = daMesma.get(b); return !!s && !!t && [...s].some((x) => t.has(x)); };
  for (let i = 0; i < ord.length; i++) for (let j = i + 1; j < ord.length && ord[j].p.x - ord[i].p.x <= o.tol; j++) {
    const a = ord[i], b = ord[j], d = dist(a.p, b.p);
    if (d > o.tol || mesmaGeo(a.id, b.id)) continue;
    if (centros.has(a.id) && centros.has(b.id)) continue;
    por("coincidente", { tipo: "coincidente", a: a.id, b: b.id }, d);
    // um dos eixos já preso (ex.: duas horizontais na mesma altura): a Coincidente seria meio redundante
    por("vertical", { tipo: "vertical", a: a.id, b: b.id }, Math.abs(b.p.x - a.p.x));
    por("horizontal", { tipo: "horizontal", a: a.id, b: b.id }, Math.abs(b.p.y - a.p.y));
  }

  const dir = (l: Linha) => { const d = sub(pts.get(l.p2)!, pts.get(l.p1)!); const n = Math.hypot(d.x, d.y); return { x: d.x / n, y: d.y / n, n }; };
  /** Desvio (mm) de `ang` rad no comprimento da linha; Infinity se passar da tolerância de ângulo. */
  const desvio = (sen: number, n: number) => (Math.abs(sen) <= o.tolAng ? Math.abs(sen) * n : Infinity);
  const inclinadas: Linha[] = [];
  for (const l of linhas) {
    const d = dir(l);
    const h = desvio(d.y, d.n), v = desvio(d.x, d.n);
    if (h === Infinity && v === Infinity) inclinadas.push(l);
    if (!o.dentro(l.id)) continue;
    if (h < Infinity) por("horizontal", { tipo: "horizontal", a: l.id }, h);
    if (v < Infinity) por("vertical", { tipo: "vertical", a: l.id }, v);
  }
  // eixos da elipse alinhados com o esboço
  for (const g of visiveis) if ((g.tipo === "elipse" || g.tipo === "arcoElipse") && o.dentro(g.id)) {
    const d = sub(pts.get(g.m1)!, pts.get(g.c)!), n = Math.hypot(d.x, d.y) || 1;
    const h = desvio(d.y / n, n), v = desvio(d.x / n, n);
    if (h < Infinity) por("horizontal", { tipo: "horizontal", a: g.c, b: g.m1 }, h);
    if (v < Infinity) por("vertical", { tipo: "vertical", a: g.c, b: g.m1 }, v);
  }

  for (let i = 0; i < redondos.length; i++) for (let j = i + 1; j < redondos.length; j++) {
    const a = redondos[i], b = redondos[j];
    if (a.c === b.c || !par(a.id, b.id)) continue;
    const d = dist(pts.get(a.c)!, pts.get(b.c)!);
    if (d <= o.tol) por("concentrico", { tipo: "concentrico", a: a.id, b: b.id }, d);
  }

  // tangência: na ponta comum (mais segura) antes das que só encostam
  const tang: (Candidata & { comum: boolean })[] = [];
  const encosta = (g: Redondo, q: P2) => {
    if (g.tipo === "circulo") return true;
    const c = pts.get(g.c)!, a0 = Math.atan2(pts.get(g.ini)!.y - c.y, pts.get(g.ini)!.x - c.x), a1 = Math.atan2(pts.get(g.fim)!.y - c.y, pts.get(g.fim)!.x - c.x);
    const n = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return n(Math.atan2(q.y - c.y, q.x - c.x) - a0) <= n(a1 - a0) + 1e-6;
  };
  if (permitidas.has("tangente")) for (let i = 0; i < redondos.length; i++) {
    const g = redondos[i], c = pts.get(g.c)!;
    for (const l of linhas) {
      if (!par(l.id, g.id)) continue;
      const a = pts.get(l.p1)!, b = pts.get(l.p2)!;
      const comum = pontaComumRapida(l, g, pts);
      if (comum) {
        const q = pts.get(comum)!, d = dir(l), r = dist(c, q) || 1;
        const e = desvio(((q.x - c.x) * d.x + (q.y - c.y) * d.y) / r, Math.max(r, d.n));
        if (e < Infinity) tang.push({ r: { tipo: "tangente", a: l.id, b: g.id }, erro: e, comum: true });
        continue;
      }
      const t = distPontoSegmento(c, a, b), e = Math.abs(t.d - g.r);
      if (e > o.tol || t.t <= 0 || t.t >= 1) continue;
      if (encosta(g, { x: a.x + (b.x - a.x) * t.t, y: a.y + (b.y - a.y) * t.t })) tang.push({ r: { tipo: "tangente", a: l.id, b: g.id }, erro: e, comum: false });
    }
    for (let j = i + 1; j < redondos.length; j++) {
      const h = redondos[j], ch = pts.get(h.c)!, d = dist(c, ch);
      if (!par(g.id, h.id) || d < 1e-6) continue;
      const e = Math.min(Math.abs(d - g.r - h.r), Math.abs(d - Math.abs(g.r - h.r)));
      if (e > o.tol) continue;
      const comum = pontaComumRapida(g, h, pts);
      const s = Math.abs(d - g.r - h.r) <= Math.abs(d - Math.abs(g.r - h.r)) || g.r > h.r ? 1 : -1;
      const q = { x: c.x + (s * g.r * (ch.x - c.x)) / d, y: c.y + (s * g.r * (ch.y - c.y)) / d };
      if (comum || (encosta(g, q) && encosta(h, q))) tang.push({ r: { tipo: "tangente", a: g.id, b: h.id }, erro: e, comum: !!comum });
    }
  }
  for (const t of tang.sort((a, b) => +b.comum - +a.comum)) out.push(t);

  // direção das inclinadas: perpendicular à linha ligada, senão paralela à primeira de mesma direção
  const direcao = (alvo: "paralelo" | "perpendicular") => {
    for (let i = 0; i < inclinadas.length; i++) for (let j = 0; j < i; j++) {
      const a = inclinadas[j], b = inclinadas[i];
      if (!par(a.id, b.id)) continue;
      const u = dir(a), v = dir(b);
      const e = desvio(alvo === "paralelo" ? u.x * v.y - u.y * v.x : u.x * v.x + u.y * v.y, Math.max(u.n, v.n));
      if (e === Infinity) continue;
      if (alvo === "perpendicular" && ![a.p1, a.p2].some((p) => p === b.p1 || p === b.p2) && !pontaComumRapida(a, b, pts)) continue;
      por(alvo, { tipo: alvo, a: a.id, b: b.id }, e);
      if (alvo === "paralelo") break;
    }
  };
  direcao("perpendicular");
  direcao("paralelo");

  if (permitidas.has("colinear")) for (let i = 0; i < linhas.length; i++) for (let j = 0; j < i; j++) {
    const a = linhas[j], b = linhas[i];
    if (!par(a.id, b.id)) continue;
    const u = dir(a), v = dir(b);
    if (desvio(u.x * v.y - u.y * v.x, v.n) === Infinity) continue;
    const p = pts.get(a.p1)!;
    const f = (q: P2) => Math.abs((q.x - p.x) * u.y - (q.y - p.y) * u.x);
    const e = Math.max(f(pts.get(b.p1)!), f(pts.get(b.p2)!));
    if (e > o.tol) continue;
    por("colinear", { tipo: "colinear", a: a.id, b: b.id }, e);
    break;
  }

  // ponta sobre linha ou círculo (só no trecho desenhado)
  if (permitidas.has("coincidente")) for (const id of ids) {
    if (id === ORIGEM || copia.has(id) || centros.has(id)) continue;
    const p = pts.get(id)!;
    for (const l of linhas) {
      if (daMesma.get(id)?.has(l.id) || !o.dentro(l.id)) continue;
      const a = pts.get(l.p1)!, b = pts.get(l.p2)!;
      if (Math.min(dist(p, a), dist(p, b)) <= o.tol) continue; // na ponta: ponto com ponto
      const t = distPontoSegmento(p, a, b);
      if (t.d <= o.tol) por("coincidente", { tipo: "coincidente", a: id, b: l.id }, t.d);
    }
    for (const g of redondos) {
      if (daMesma.get(id)?.has(g.id) || !o.dentro(g.id)) continue;
      const e = Math.abs(dist(p, pts.get(g.c)!) - g.r);
      if (e <= o.tol && encosta(g, p)) por("coincidente", { tipo: "coincidente", a: id, b: g.id }, e);
    }
  }

  // iguais: cada uma com a primeira do mesmo tamanho (círculo com círculo, arco com arco; linha com linha)
  const iguais = (gs: { id: string; t: number }[]) => {
    gs.sort((a, b) => a.t - b.t);
    for (let i = 1, k = 0; i < gs.length; i++) {
      if (gs[i].t - gs[k].t > Math.min(o.tol, gs[k].t * 0.02)) { k = i; continue; }
      por("igual", { tipo: "igual", a: gs[k].id, b: gs[i].id }, gs[i].t - gs[k].t);
    }
  };
  const da = (g: GeoEsboco) => o.dentro(g.id);
  iguais(redondos.filter((g) => g.tipo === "circulo" && da(g)).map((g) => ({ id: g.id, t: g.r })));
  iguais(redondos.filter((g) => g.tipo === "arco" && da(g)).map((g) => ({ id: g.id, t: g.r })));
  iguais(linhas.filter(da).map((g) => ({ id: g.id, t: dir(g).n })));

  if (permitidas.has("pontoMedio")) for (const l of linhas) {
    if (!o.dentro(l.id)) continue;
    const a = pts.get(l.p1)!, b = pts.get(l.p2)!, q = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    for (const id of ids) {
      if (daMesma.get(id)?.has(l.id) || copia.has(id)) continue;
      const d = dist(q, pts.get(id)!);
      if (d <= o.tol) por("pontoMedio", { tipo: "pontoMedio", p: id, g: l.id }, d);
    }
  }
  return out;
}

/** Ponto de `a` que cai na ponta de `b` (mesmo ponto ou sobreposto). */
function pontaComumRapida(a: GeoEsboco, b: GeoEsboco, pts: MapaPontos): string | null {
  const ea = extremidades(a), eb = extremidades(b);
  if (!ea || !eb) return null;
  for (const p of ea) for (const q of eb) if (p === q || dist(pts.get(p)!, pts.get(q)!) <= TOL_EXATA) return p;
  return null;
}

// ---------- candidatas a cota ----------

/** Cotas possíveis na ordem de preferência; `zero` = no lugar da cota de valor zero entra a relação. */
function candidatasCota(m: Modelo, o: OpcoesDefinir, dentro: (id: string) => boolean): NovaRestricao[] {
  const { esb, pts } = m;
  const ref = o.referencia && pts.has(o.referencia) ? o.referencia : ORIGEM;
  const R = pts.get(ref)!;
  const out: NovaRestricao[] = [];
  const cota = (c: Record<string, unknown>) => out.push({ ...c, valor: 0 } as unknown as NovaRestricao);
  // cópias de padrão por último: quem comanda é a semente
  const copia = new Set(esb.restricoes.flatMap((r) => (r.tipo === "padraoLinear" || r.tipo === "padraoCircular" ? [r.b] : [])));
  const deCopia = (g: GeoEsboco) => pontosDaGeo(g).some((p) => copia.has(p));
  const geos = esb.geos.filter((g) => dentro(g.id) && !g.externa).sort((a, b) => +deCopia(a) - +deCopia(b));

  for (const g of geos) {
    if (g.tipo === "circulo") cota({ tipo: "diametro", a: g.id });
    else if (g.tipo === "arco") cota({ tipo: "raio", a: g.id });
    else if (g.tipo === "elipse" || g.tipo === "arcoElipse") {
      cota({ tipo: "distancia", a: g.c, b: g.m1 });
      cota({ tipo: "distancia", a: g.c, b: g.n1 });
    }
  }
  const linhas = geos.filter((g): g is Linha => g.tipo === "linha");
  if (o.esquema === "medidas") {
    for (const l of linhas) if (dist(pts.get(l.p1)!, pts.get(l.p2)!) > TOL_EXATA) cota({ tipo: "distancia", a: l.id });
    // ângulo só entre linhas que se encontram (senão o arco da cota ficaria longe do desenho)
    for (let i = 0; i < linhas.length; i++) for (let j = 0; j < i; j++) {
      const a = linhas[j], b = linhas[i];
      if (!pontaComumRapida(a, b, pts)) continue;
      if (Math.abs(entreRetas(m.valor, [a.p1, a.p2], [b.p1, b.p2], 0)) > (5 * Math.PI) / 180) cota({ tipo: "angulo", a: a.id, b: b.id });
    }
  }

  // posição: horizontais e verticais desde a referência. Primeiro centros de círculo e pontas de linha
  const vistos = new Set<string>([ref]);
  const ordem: string[] = [];
  const por = (p: string) => { if (!vistos.has(p)) { vistos.add(p); ordem.push(p); } };
  const spl = new Set(geos.flatMap((g) => (g.tipo === "spline" ? g.pontos : [])));
  const perto = [...linhas].sort((a, b) => Math.min(dist(R, pts.get(a.p1)!), dist(R, pts.get(a.p2)!)) - Math.min(dist(R, pts.get(b.p1)!), dist(R, pts.get(b.p2)!)));
  const semente = (p: string) => !copia.has(p);
  for (const g of geos) if (g.tipo === "circulo" && semente(g.c)) por(g.c);
  for (const l of deCopiaPorUltimo(perto, deCopia)) for (const p of [l.p1, l.p2].sort((a, b) => dist(R, pts.get(a)!) - dist(R, pts.get(b)!))) if (semente(p)) por(p);
  for (const g of geos) if (g.tipo !== "spline") for (const p of pontosDaGeo(g)) if (semente(p)) por(p);
  for (const p of esb.pontos) if (dentro(p.id) && !spl.has(p.id)) por(p.id);
  if (o.cotarSplines) for (const g of geos) if (g.tipo === "spline") g.pontos.forEach(por);
  const eixo = (e: "x" | "y", ps: string[], de = ref) => {
    const D = pts.get(de)!;
    for (const p of ps) {
      if (Math.abs(pts.get(p)![e] - D[e]) <= TOL_EXATA) out.push({ tipo: e === "x" ? "vertical" : "horizontal", a: de, b: p } as NovaRestricao);
      else cota({ tipo: e === "x" ? "distanciaH" : "distanciaV", a: de, b: p });
    }
  };
  const sementes = ordem.filter(semente), copias = ordem.filter((p) => copia.has(p));
  for (const ps of [sementes, copias]) { eixo("x", ps); eixo("y", ps); }
  // referência que não é a origem: ela mesma ainda precisa de lugar
  if (ref !== ORIGEM) { eixo("x", [ref], ORIGEM); eixo("y", [ref], ORIGEM); }
  return out;
}

const deCopiaPorUltimo = <T extends GeoEsboco>(gs: T[], f: (g: GeoEsboco) => boolean) => [...gs.filter((g) => !f(g)), ...gs.filter(f)];

// ---------- aplicar com a conferência do solver ----------

type Foto = { pontos: { x: number; y: number }[]; raios: number[]; passos: [number, number | undefined][] };
const fotografar = (esb: FeatureEsboco): Foto => ({
  pontos: esb.pontos.map((p) => ({ x: p.x, y: p.y })),
  raios: esb.geos.map((g) => ("r" in g ? g.r : 0)),
  passos: esb.restricoes.map((r) => (r.tipo === "padraoLinear" ? [r.esp1, r.esp2] : [0, undefined])),
});
function restaurar(esb: FeatureEsboco, f: Foto) {
  esb.pontos.forEach((p, i) => { if (f.pontos[i]) { p.x = f.pontos[i].x; p.y = f.pontos[i].y; } });
  esb.geos.forEach((g, i) => { if ("r" in g) (g as { r: number }).r = f.raios[i]; });
  esb.restricoes.forEach((r, i) => {
    if (r.tipo === "padraoLinear" && f.passos[i]) { r.esp1 = f.passos[i][0]; if (f.passos[i][1] !== undefined) r.esp2 = f.passos[i][1]; }
  });
}
function andou(esb: FeatureEsboco, f: Foto): number {
  let m = 0;
  esb.pontos.forEach((p, i) => { m = Math.max(m, dist(p, f.pontos[i])); });
  esb.geos.forEach((g, i) => { if ("r" in g) m = Math.max(m, Math.abs(g.r - f.raios[i])); });
  return m;
}

const limpo = (r: ResultadoSolver, base: ResultadoSolver) => r.ok && !r.conflitantes.length && r.redundantes.length <= base.redundantes.length;

/**
 * Grava o bloco se o solver aceitar todas; recusou, divide ao meio até sobrar a culpada. Devolve os ids
 * criados e o estado novo do solver. A geometria volta ao lugar quando a recusa a moveu.
 */
function aplicarBloco(esb: FeatureEsboco, solver: Solver, rs: { r: NovaRestricao; eqs: number }[], base: ResultadoSolver, limite: number): { ids: string[]; res: ResultadoSolver } {
  if (!rs.length) return { ids: [], res: base };
  const foto = fotografar(esb), n = esb.restricoes.length;
  const ids = rs.map(({ r }) => restringir(esb, r));
  const res = solver.resolver(esb);
  const esperado = rs.reduce((s, x) => s + x.eqs, 0);
  if (limpo(res, base) && base.gl - res.gl === esperado && andou(esb, foto) <= limite) return { ids, res };
  esb.restricoes.length = n;
  restaurar(esb, foto);
  if (rs.length === 1) return { ids: [], res: base };
  const meio = rs.length >> 1;
  const a = aplicarBloco(esb, solver, rs.slice(0, meio), base, limite);
  const b = aplicarBloco(esb, solver, rs.slice(meio), a.res, limite);
  return { ids: [...a.ids, ...b.ids], res: b.res };
}

/**
 * Partes independentes do esboço e o tamanho de cada uma: num esboço muito grande, uma relação que ligasse
 * tudo (ex.: Igual entre todos os furos) passaria da memória do solver; ali entra a cota no lugar dela.
 */
function partesDe(esb: FeatureEsboco) {
  const u = uniaoDoEsboco(esb), tam = new Map<string, number>();
  const fixos = new Set([ORIGEM, EIXO_H, EIXO_V]);
  const somar = (id: string, n: number) => { const k = u.raiz(id); tam.set(k, (tam.get(k) ?? 0) + n); };
  for (const p of esb.pontos) somar(p.id, 2);
  for (const g of esb.geos) somar(g.id, tamanhoSolver({ pontos: [], geos: [g] }));
  const raizes = (ids: string[]) => [...new Set(ids.filter((i) => !fixos.has(i)).map((i) => u.raiz(i)))];
  const total = (ks: string[]) => ks.reduce((s, k) => s + (tam.get(k) ?? 0), 0);
  return {
    maior: Math.max(0, ...tam.values()),
    cabe: (ids: string[]) => { const ks = raizes(ids); return ks.length < 2 || total(ks) <= TAMANHO_MAX_SOLVER; },
    unir: (ids: string[]) => {
      const ks = raizes(ids), n = total(ks);
      if (ks.length < 2) return;
      u.unir(ks);
      tam.set(u.raiz(ks[0]), n);
    },
  };
}

/** Das candidatas, as independentes entre si e do que já existe (todas as equações da relação têm de servir). */
function escolher(m: Modelo, base: Base, cands: NovaRestricao[]): { r: NovaRestricao; eqs: number }[] {
  const out: { r: NovaRestricao; eqs: number }[] = [];
  const partes = partesDe(m.esb);
  for (const r of cands) {
    if (base.posto >= m.parametros) break;
    const quem = referencias(r as RestricaoEsboco);
    if (!partes.cabe(quem)) continue;
    const gs = equacoesSeguras(m, r).map((e) => m.gradiente(e));
    if (!gs.length || !gs.every((g) => base.independente(g))) continue;
    if (gs.length > 1) {
      const c = base.copiar();
      if (!gs.every((g) => c.somar(g))) continue;
    }
    for (const g of gs) base.somar(g);
    partes.unir(quem);
    out.push({ r, eqs: gs.length });
  }
  return out;
}

/** Ids alcançados pela seleção: as geometrias, os pontos delas e os pontos/referências implícitos. */
function alcance(esb: FeatureEsboco, ids?: Iterable<string>): { dentro: (id: string) => boolean; tudo: boolean } {
  const s = new Set(ids ?? []);
  if (!s.size) return { dentro: () => true, tudo: true };
  for (const g of esb.geos) if (s.has(g.id)) for (const p of pontosDaGeo(g)) s.add(p);
  for (const k of [ORIGEM, EIXO_H, EIXO_V]) s.add(k);
  return { dentro: (id) => s.has(id), tudo: false };
}

/**
 * Define o esboço (ou as entidades pedidas). Só acrescenta em `esb.restricoes`; o que já existia fica
 * intacto. Quem chama guarda um único passo de desfazer.
 */
export function definirTotalmente(esb: FeatureEsboco, solver: Solver, o: OpcoesDefinir): ResultadoDefinir {
  const g = definirEmPassos(esb, solver, o);
  for (;;) { const p = g.next(); if (p.done) return p.value; }
}

/** O mesmo, com uma pausa entre as etapas (a interface respira num esboço grande). */
export function* definirEmPassos(esb: FeatureEsboco, solver: Solver, o: OpcoesDefinir): Generator<void, ResultadoDefinir, void> {
  const partida = fotografar(esb);
  const vazio: ResultadoDefinir = { estado: "nada", relacoes: [], cotas: [], glAntes: 0, gl: 0, glAlvo: 0, sobras: [], quase: 0, deslocamento: 0 };
  // cadeia ligada grande demais para a memória do solver: fechar tudo o abortaria
  if (partesDe(esb).maior > TAMANHO_MAX_SOLVER) return { ...vazio, estado: "grande" };
  const inicio = solver.resolver(esb);
  const saida: ResultadoDefinir = { ...vazio, glAntes: inicio.gl, gl: inicio.gl };
  if (!inicio.ok || inicio.conflitantes.length) return { ...saida, estado: "conflito" };
  const { dentro, tudo } = alcance(esb, o.ids);
  const permitidas = new Set(o.relacoes);
  const livresDoAlvo = () => {
    const m = new Modelo(esb), b = montarBase(m);
    const antes = b.posto, porGeo = new Map<string, boolean>();
    const livre = (k: string) => b.independente(m.unitario(k));
    for (const g of esb.geos) {
      if (!dentro(g.id) || g.externa) continue;
      const ks = [...pontosDaGeo(g).flatMap((p) => [`${p}.x`, `${p}.y`]), ...("r" in g ? [`${g.id}.r`] : [])];
      if (ks.some(livre)) porGeo.set(g.id, true);
    }
    const soltos = esb.pontos.filter((p) => dentro(p.id) && !esb.geos.some((g) => pontosDaGeo(g).includes(p.id)));
    for (const p of soltos) if (livre(`${p.id}.x`) || livre(`${p.id}.y`)) porGeo.set(p.id, true);
    for (const p of esb.pontos) if (dentro(p.id)) { b.somar(m.unitario(`${p.id}.x`)); b.somar(m.unitario(`${p.id}.y`)); }
    for (const g of esb.geos) if (dentro(g.id) && "r" in g) b.somar(m.unitario(`${g.id}.r`));
    return { gl: b.posto - antes, geos: [...porGeo.keys()] };
  };
  const antes = livresDoAlvo();
  yield;
  if (inicio.gl === 0 || !antes.gl) return { ...saida, estado: "jaDefinido" };

  let res = inicio;
  const EXATO: Alcance = { dentro, tol: TOL_EXATA, tolAng: TOL_EXATA };
  const FOLGA: Alcance = { dentro, tol: Math.max(o.tol ?? 0, TOL_EXATA), tolAng: Math.sin((TOL_ANGULO_AUTO * Math.PI) / 180) };
  const exatas = (cs: Candidata[]) => cs.filter((c) => c.erro <= TOL_EXATA);

  // quase alinhado (±1° / encaixe): só com `ajustar`, uma a uma, a de menor desvio primeiro
  yield;
  if (permitidas.size) {
    const m = new Modelo(esb), b = montarBase(m);
    escolher(m, b, exatas(candidatasRelacao(m, permitidas, EXATO)).map((c) => c.r)); // ocupam a base: as que já valem vêm antes
    const quase = candidatasRelacao(m, permitidas, FOLGA).filter((c) => c.erro > TOL_EXATA).sort((a, c) => a.erro - c.erro);
    const uteis = escolher(m, b, quase.map((c) => c.r));
    if (!o.ajustar) saida.quase = uteis.length;
    else for (const x of uteis) {
      yield;
      const erro = quase.find((c) => c.r === x.r)!.erro;
      const a = aplicarBloco(esb, solver, [x], res, 3 * erro + TOL_PARADA);
      res = a.res;
      saida.relacoes.push(...a.ids);
    }
  }

  // relações que a geometria já cumpre; repete porque uma Coincidente nova pode abrir outra candidata
  for (let volta = 0; volta < 3 && permitidas.size && res.gl; volta++) {
    yield;
    const m = new Modelo(esb), b = montarBase(m);
    const a = aplicarBloco(esb, solver, escolher(m, b, exatas(candidatasRelacao(m, permitidas, EXATO)).map((c) => c.r)), res, TOL_PARADA);
    res = a.res;
    saida.relacoes.push(...a.ids);
    if (!a.ids.length) break;
  }

  // cotas com o valor atual
  const novasCotas: string[] = [];
  for (let volta = 0; volta < 3 && o.cotas && res.gl; volta++) {
    yield;
    const m = new Modelo(esb), b = montarBase(m);
    const cs = escolher(m, b, candidatasCota(m, o, dentro));
    for (const c of cs) if (ehCota(c.r as RestricaoEsboco)) (c.r as CotaEsboco).valor = medirCota(c.r as CotaEsboco, esb);
    const a = aplicarBloco(esb, solver, cs, res, TOL_PARADA);
    res = a.res;
    novasCotas.push(...a.ids);
    if (!a.ids.length) break;
  }
  const porId = new Map(esb.restricoes.map((r) => [r.id, r]));
  for (const id of novasCotas) (ehCota(porId.get(id)!) ? saida.cotas : saida.relacoes).push(id);
  yield;
  posicionarCotas(esb, saida.cotas, o.mmPx);

  const fim = livresDoAlvo();
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  saida.gl = res.gl;
  saida.glAlvo = tudo ? res.gl : fim.gl;
  if (saida.glAlvo) for (const id of fim.geos) {
    saida.sobras.push({ id, motivo: geos.get(id)?.tipo === "spline" && !o.cotarSplines ? "spline" : !o.cotas ? "semCotas" : "recusada" });
  }
  // a linha que só está solta por causa da ponta da spline não é a causa: a causa é a spline
  if (saida.sobras.some((s) => s.motivo === "spline") && o.cotas) saida.sobras = saida.sobras.filter((s) => s.motivo === "spline");
  saida.deslocamento = andou(esb, partida);
  const criou = saida.relacoes.length + saida.cotas.length;
  saida.estado = !saida.glAlvo ? "definiu" : criou ? "parcial" : "nada";
  return saida;
}

// ---------- posição das cotas ----------

interface Caixa { x0: number; y0: number; x1: number; y1: number }
const cruzam = (a: Caixa, b: Caixa) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Espalha as cotas novas em volta do desenho: horizontais acima e abaixo, verticais dos lados, da menor para
 * a maior, uma por nível; número nunca sobre número (nem de cota que já existia) e, se der, fora das linhas.
 */
export function posicionarCotas(esb: FeatureEsboco, ids: string[], mmPx: number) {
  if (!ids.length) return;
  const novas = new Set(ids);
  const pts = mapaPontos(esb);
  const passo = PASSO_COTA_PX * mmPx;
  const cotas = esb.restricoes.filter(ehCota);
  const caixa = (c: CotaEsboco, t: P2): Caixa => {
    const w = (textoCota(c).length * 7.5 + 14) * mmPx / 2, h = 11 * mmPx;
    return { x0: t.x - w, x1: t.x + w, y0: t.y - h, y1: t.y + h };
  };
  const ocupadas: Caixa[] = [];
  for (const c of cotas) if (!novas.has(c.id)) {
    const d = desenharCota(c, esb, mmPx);
    if (d) ocupadas.push(caixa(c, d.texto));
  }
  const tracos: P2[] = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const g of esb.geos) {
    if (g.oculta || g.tipo === "texto") continue;
    const a = amostrar(g, pts);
    for (let i = 0; i < a.length; i++) {
      x0 = Math.min(x0, a[i].x); x1 = Math.max(x1, a[i].x); y0 = Math.min(y0, a[i].y); y1 = Math.max(y1, a[i].y);
      // reta longa: pontos intermediários, para a caixa do número enxergar o traço
      const b = a[i + 1];
      const n = b ? Math.min(60, Math.max(1, Math.ceil(dist(a[i], b) / (10 * mmPx)))) : 1;
      for (let k = 0; k < n; k++) tracos.push(b ? { x: a[i].x + ((b.x - a[i].x) * k) / n, y: a[i].y + ((b.y - a[i].y) * k) / n } : a[i]);
    }
  }
  if (x0 > x1) return;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const custo = (k: Caixa): number => {
    let n = 0;
    for (const o of ocupadas) if (cruzam(k, o)) n += 100;
    for (const p of tracos) if (p.x > k.x0 && p.x < k.x1 && p.y > k.y0 && p.y < k.y1) { n += 10; break; }
    return n;
  };
  const melhor = (c: CotaEsboco, opcoes: Iterable<P2>) => {
    let t: P2 | null = null, m = Infinity;
    for (const o of opcoes) {
      const k = custo(caixa(c, o));
      if (k < m) { m = k; t = o; }
      if (!k) break;
    }
    if (t) { c.texto = t; ocupadas.push(caixa(c, t)); }
  };

  const extremos = (c: CotaEsboco): [P2, P2] | null => {
    if (c.tipo === "distancia" && !c.b) {
      const l = esb.geos.find((g) => g.id === c.a);
      return l?.tipo === "linha" ? [pts.get(l.p1)!, pts.get(l.p2)!] : null;
    }
    const a = pts.get(c.a), b = "b" in c && c.b ? pts.get(c.b) : undefined;
    return a && b ? [a, b] : null;
  };
  const minhas = cotas.filter((c) => novas.has(c.id));

  // 1) junto da geometria: diâmetros, raios, ângulos e comprimentos
  for (const c of minhas) {
    if (c.tipo === "raio" || c.tipo === "diametro") {
      const g = esb.geos.find((x) => x.id === c.a) as Redondo;
      const o = pts.get(g.c)!;
      let ang = [45, 135, 315, 225, 20, 70, 110, 160, 200, 250, 290, 340];
      if (g.tipo === "arco") {
        const a = Math.atan2(pts.get(g.ini)!.y - o.y, pts.get(g.ini)!.x - o.x), f = Math.atan2(pts.get(g.fim)!.y - o.y, pts.get(g.fim)!.x - o.x);
        const v = (f - a + 4 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
        ang = [0.5, 0.3, 0.7, 0.15, 0.85].map((k) => ((a + k * v) * 180) / Math.PI);
      }
      melhor(c, (function* () {
        for (let n = 1; n <= 4; n++) for (const a of ang) {
          const rr = g.r + n * passo, t = (a * Math.PI) / 180;
          yield { x: o.x + rr * Math.cos(t), y: o.y + rr * Math.sin(t) };
        }
      })());
    } else if (c.tipo === "angulo") {
      delete c.texto;
      const d = desenharCota(c, esb, mmPx);
      const m = new Modelo(esb), ra = m.reta(c.a)!, rb = m.reta(c.b)!;
      const O = ra.map((p) => pts.get(p)!).find((p) => rb.some((q) => dist(p, pts.get(q)!) <= TOL_EXATA));
      if (!d || !O) continue;
      const u = sub(d.texto, O), n = Math.hypot(u.x, u.y) || 1;
      melhor(c, [2, 3, 4, 1.5, 5, 6].map((k) => ({ x: O.x + (u.x / n) * k * passo, y: O.y + (u.y / n) * k * passo })));
    } else if (c.tipo === "distancia") {
      const e = extremos(c);
      if (!e) continue;
      const u = sub(e[1], e[0]), n = Math.hypot(u.x, u.y) || 1;
      const nx = -u.y / n, ny = u.x / n, mx = (e[0].x + e[1].x) / 2, my = (e[0].y + e[1].y) / 2;
      const fora = nx * (mx - cx) + ny * (my - cy) >= 0 ? 1 : -1;
      melhor(c, (function* () {
        for (let k = 1; k <= 5; k++) for (const s of [fora, -fora]) for (const t of [0.5, 0.3, 0.7]) {
          yield { x: e[0].x + u.x * t + nx * s * k * passo, y: e[0].y + u.y * t + ny * s * k * passo };
        }
      })());
    }
  }

  // 2) horizontais e verticais: empilhadas para fora, do lado mais perto do ponto, da menor para a maior
  for (const tipo of ["distanciaH", "distanciaV"] as const) {
    const h = tipo === "distanciaH";
    const [min, max, meio] = h ? [y0, y1, cy] : [x0, x1, cx];
    const niveis = { mais: [] as [number, number][][], menos: [] as [number, number][][] };
    for (const c of minhas.filter((x) => x.tipo === tipo).sort((a, b) => a.valor - b.valor)) {
      const e = extremos(c);
      if (!e) continue;
      const [a, b] = h ? [e[0].x, e[1].x] : [e[0].y, e[1].y];
      const lo = Math.min(a, b), hi = Math.max(a, b);
      const acima = (h ? e[1].y : e[1].x) > meio + 1e-9;
      const lista = acima ? niveis.mais : niveis.menos;
      // o nível é dividido entre cotas que não se sobrepõem (uma de cada lado da referência)
      let n = lista.findIndex((f) => f.every(([p, q]) => hi <= p + 1e-9 || lo >= q - 1e-9));
      if (n < 0) { n = lista.length; lista.push([]); }
      lista[n].push([lo, hi]);
      // vertical: o número é mais largo que o passo, por isso o afastamento entre níveis é maior
      const vao = h ? passo : passo * 1.6;
      const fora = acima ? max + (n + 1) * vao : min - (n + 1) * vao;
      melhor(c, [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9].map((t) => {
        const ao = lo + (hi - lo) * t;
        return h ? { x: ao, y: fora } : { x: fora, y: ao };
      }));
    }
  }
}

// ---------- mensagem ----------

const NOME_GEO: Record<GeoEsboco["tipo"], string> = {
  linha: "Linha", circulo: "Círculo", arco: "Arco", spline: "Spline", elipse: "Elipse", arcoElipse: "Elipse parcial",
  parabola: "Parábola", texto: "Texto", ponto: "Ponto", aerofolio: "Aerofólio",
};
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O resultado em uma ou duas frases (barra de status e painel). */
export function textoResultado(r: ResultadoDefinir, esb: FeatureEsboco, selecao = false): string {
  const alvo = selecao ? "A seleção" : "O esboço";
  if (r.estado === "conflito") return "O esboço está superdefinido: exclua as relações em conflito antes de definir totalmente.";
  if (r.estado === "grande") return "Há uma cadeia de entidades ligadas grande demais para definir totalmente (o limite é de cerca de 300 linhas unidas): divida o desenho em mais de um esboço.";
  if (r.estado === "jaDefinido") return `${alvo} já está totalmente ${selecao ? "definida" : "definido"}: nada foi criado.`;
  const criado = `${plural(r.relacoes.length, "relação", "relações")} e ${plural(r.cotas.length, "cota", "cotas")}`;
  const frases: string[] = [];
  if (r.estado === "definiu") frases.push(`${alvo} ficou totalmente ${selecao ? "definida" : "definido"}: ${criado}.`);
  else {
    frases.push(r.estado === "nada" ? "Nada foi criado." : `Criadas ${criado}.`);
    const tipos = new Map(esb.geos.map((g) => [g.id, NOME_GEO[g.tipo]]));
    const nomes = new Map<string, number>();
    for (const s of r.sobras) { const n = tipos.get(s.id) ?? "Ponto"; nomes.set(n, (nomes.get(n) ?? 0) + 1); }
    const onde = [...nomes].map(([n, q]) => (q > 1 ? `${n} (${q})` : n)).join(", ");
    const motivos = new Set(r.sobras.map((s) => s.motivo));
    const porque = motivos.has("spline") ? "os pontos de passagem da spline ficaram livres (marque “Cotar pontos das splines” para fechá-los)"
      : motivos.has("semCotas") ? "as relações não bastam e “Criar cotas” está desmarcado"
        : "o solver recusou as cotas possíveis ali";
    frases.push(`${r.glAlvo === 1 ? "Sobrou" : "Sobraram"} ${plural(r.glAlvo, "grau", "graus")} de liberdade${onde ? ` em ${onde}` : ""}: ${porque}.`);
  }
  if (r.quase) frases.push(`${plural(r.quase, "relação quase cumprida", "relações quase cumpridas")} (±1°) ${r.quase === 1 ? "ficou" : "ficaram"} de fora para a geometria não andar.`);
  return frases.join(" ");
}

/** Entidades que uma relação/cota nova envolve (para destacar no desenho). */
export const entidadesDe = (esb: FeatureEsboco, ids: Iterable<string>): string[] => {
  const s = new Set(ids);
  return [...new Set(esb.restricoes.filter((r) => s.has(r.id)).flatMap(referencias))];
};
