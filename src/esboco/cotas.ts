// Cotas do esboço: medição do valor atual e desenho (linha de cota, linhas de chamada, setas).
// Tudo em mm no plano do esboço; o tamanho das setas vem da escala da tela (mm por pixel).

import type { CotaEsboco, FeatureEsboco, GeoEsboco } from "../model";
import {
  angulo, dist, distPontoSegmento, EIXO_H, EIXO_V, esc2, mapaPontos, mult, norm, polar, soma, sub,
  type MapaPontos, type P2,
} from "./geometria";

type Reta = { a: P2; b: P2 };

function retaDe(id: string, geos: Map<string, GeoEsboco>, pts: MapaPontos): Reta | null {
  if (id === EIXO_H) return { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } };
  if (id === EIXO_V) return { a: { x: 0, y: 0 }, b: { x: 0, y: 1 } };
  const g = geos.get(id);
  return g && g.tipo === "linha" ? { a: pts.get(g.p1)!, b: pts.get(g.p2)! } : null;
}

/** Ponto representado por um id: o próprio ponto, ou o centro de círculo/arco. */
function pontoDe(id: string, geos: Map<string, GeoEsboco>, pts: MapaPontos): P2 | null {
  const g = geos.get(id);
  if (g && (g.tipo === "circulo" || g.tipo === "arco")) return pts.get(g.c)!;
  return pts.get(id) ?? null;
}

function raioDe(g: GeoEsboco, pts: MapaPontos): number {
  return g.tipo === "circulo" ? g.r : g.tipo === "arco" ? dist(pts.get(g.c)!, pts.get(g.ini)!) : 0;
}

/** Pé da perpendicular de p sobre a reta (infinita). */
function pe(p: P2, r: Reta): P2 {
  const u = sub(r.b, r.a);
  return soma(r.a, mult(u, esc2(sub(p, r.a), u) / (esc2(u, u) || 1)));
}

/** Os dois pontos medidos por uma cota linear (null se não se aplica). */
function extremosLineares(c: CotaEsboco, esb: FeatureEsboco): [P2, P2] | null {
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  if (c.tipo === "distancia" && !c.b) {
    const r = retaDe(c.a, geos, pts);
    return r ? [r.a, r.b] : null;
  }
  if (c.tipo !== "distancia" && c.tipo !== "distanciaH" && c.tipo !== "distanciaV") return null;
  const b = c.b!;
  const pa = pontoDe(c.a, geos, pts), pb = pontoDe(b, geos, pts);
  if (pa && pb) return [pa, pb];
  const ra = retaDe(c.a, geos, pts), rb = retaDe(b, geos, pts);
  if (pa && rb) return [pa, pe(pa, rb)];
  if (ra && pb) return [pe(pb, ra), pb];
  if (ra && rb) return [pe(rb.a, ra), rb.a];
  return null;
}

/** Valor medido agora na geometria (mm ou graus). */
export function medirCota(c: CotaEsboco, esb: FeatureEsboco): number {
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  switch (c.tipo) {
    case "raio":
    case "diametro": {
      const g = geos.get(c.a);
      const r = g ? raioDe(g, pts) : 0;
      return c.tipo === "raio" ? r : 2 * r;
    }
    case "angulo": {
      const ra = retaDe(c.a, geos, pts), rb = retaDe(c.b, geos, pts);
      if (!ra || !rb) return 0;
      const u = sub(ra.b, ra.a), v = sub(rb.b, rb.a);
      return Math.abs((Math.atan2(u.x * v.y - u.y * v.x, esc2(u, v)) * 180) / Math.PI);
    }
    default: {
      const e = extremosLineares(c, esb);
      if (!e) return 0;
      if (c.tipo === "distanciaH") return Math.abs(e[1].x - e[0].x);
      if (c.tipo === "distanciaV") return Math.abs(e[1].y - e[0].y);
      return dist(e[0], e[1]);
    }
  }
}

export function textoCota(c: CotaEsboco): string {
  const v = Number(c.valor.toFixed(c.tipo === "angulo" ? 2 : 3)).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const t = c.tipo === "diametro" ? `Ø${v}` : c.tipo === "raio" ? `R${v}` : c.tipo === "angulo" ? `${v}°` : v;
  return c.referencia ? `(${t})` : t;
}

/**
 * Texto do comprimento para a barra de status: só com exatamente uma entidade selecionada e ela
 * sendo uma linha (mesma formatação das cotas, em mm); senão null (a barra mantém o texto normal).
 */
export function textoComprimentoSelecao(esb: FeatureEsboco, selecao: ReadonlySet<string>): string | null {
  if (selecao.size !== 1) return null;
  const [id] = selecao;
  const g = esb.geos.find((x) => x.id === id);
  if (!g || g.tipo !== "linha") return null;
  const pts = mapaPontos(esb);
  const a = pts.get(g.p1), b = pts.get(g.p2);
  if (!a || !b) return null;
  const v = Number(dist(a, b).toFixed(3)).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  return `Comprimento ${v} mm`;
}

/**
 * Vértice e setor do ângulo cotado: entre as semirretas que saem do vértice na direção de cada linha
 * (do vértice para o meio da linha), com a abertura igual ao valor medido. Linhas quase paralelas têm
 * o vértice longe: o setor continua estreito e junto das linhas.
 */
export function geometriaAngulo(c: CotaEsboco, esb: FeatureEsboco): { O: P2; a0: number; a1: number; ra: { a: P2; b: P2 }; rb: { a: P2; b: P2 } } | null {
  if (c.tipo !== "angulo") return null;
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  const ra = retaDe(c.a, geos, pts), rb = retaDe(c.b, geos, pts);
  if (!ra || !rb) return null;
  const u = sub(ra.b, ra.a), v = sub(rb.b, rb.a);
  const den = u.x * v.y - u.y * v.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((rb.a.x - ra.a.x) * v.y - (rb.a.y - ra.a.y) * v.x) / den;
  const O = soma(ra.a, mult(u, t));
  // pares de semirretas com a abertura do valor cotado: (u, v) ou (−u, −v); fica o par que aponta
  // para onde as linhas estão (do vértice para o meio de cada uma)
  const ma = sub(mult(soma(ra.a, ra.b), 0.5), O), mb = sub(mult(soma(rb.a, rb.b), 0.5), O);
  const nota = (du: P2, dv: P2) => Math.sign(esc2(ma, du)) + Math.sign(esc2(mb, dv));
  const [du, dv] = nota(u, v) >= nota(mult(u, -1), mult(v, -1)) ? [u, v] : [mult(u, -1), mult(v, -1)];
  let a0 = angulo({ x: 0, y: 0 }, du), a1 = angulo({ x: 0, y: 0 }, dv);
  // de a0 a a1 no sentido anti-horário, pelo lado menor (abertura ≤ 180°)
  if (norm(a1 - a0) > Math.PI) [a0, a1] = [a1, a0];
  return { O, a0, a1: a0 + norm(a1 - a0), ra, rb };
}

export interface DesenhoCota {
  segmentos: P2[]; // pares de pontos
  texto: P2; // onde fica o número
  /** Trecho da linha de cota que o dedo pode pegar para afastá-la (não há para a angular: arco). */
  linha?: [P2, P2];
}

function seta(ponta: P2, dir: P2, tam: number): P2[] {
  const l = Math.hypot(dir.x, dir.y) || 1;
  const u = { x: dir.x / l, y: dir.y / l };
  const a = 0.38;
  const r1 = { x: u.x * Math.cos(a) - u.y * Math.sin(a), y: u.x * Math.sin(a) + u.y * Math.cos(a) };
  const r2 = { x: u.x * Math.cos(-a) - u.y * Math.sin(-a), y: u.x * Math.sin(-a) + u.y * Math.cos(-a) };
  return [ponta, sub(ponta, mult(r1, tam)), ponta, sub(ponta, mult(r2, tam))];
}

/** Posição padrão do texto (quando a cota ainda não foi arrastada). */
export function textoPadrao(c: CotaEsboco, esb: FeatureEsboco, mmPx: number): P2 {
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  const afast = 26 * mmPx; // = PASSO_COTA_PX
  if (c.tipo === "raio" || c.tipo === "diametro") {
    const g = geos.get(c.a);
    if (!g || (g.tipo !== "circulo" && g.tipo !== "arco")) return { x: 0, y: 0 };
    const ctr = pts.get(g.c)!;
    return polar(ctr, raioDe(g, pts) + afast, Math.PI / 4);
  }
  if (c.tipo === "angulo") {
    const g = geometriaAngulo(c, esb);
    if (!g) return { x: 0, y: 0 };
    // no meio do setor, à distância média do vértice até o meio das duas linhas
    const ma = mult(soma(g.ra.a, g.ra.b), 0.5), mb = mult(soma(g.rb.a, g.rb.b), 0.5);
    const rho = Math.max((dist(g.O, ma) + dist(g.O, mb)) / 2, afast);
    return polar(g.O, rho, (g.a0 + g.a1) / 2);
  }
  const e = extremosLineares(c, esb);
  if (!e) return { x: 0, y: 0 };
  const m = mult(soma(e[0], e[1]), 0.5);
  if (c.tipo === "distanciaH") return { x: m.x, y: Math.max(e[0].y, e[1].y) + afast };
  if (c.tipo === "distanciaV") return { x: Math.max(e[0].x, e[1].x) + afast, y: m.y };
  const u = sub(e[1], e[0]);
  const l = Math.hypot(u.x, u.y) || 1;
  return soma(m, { x: (-u.y / l) * afast, y: (u.x / l) * afast });
}

export function desenharCota(c: CotaEsboco, esb: FeatureEsboco, mmPx: number): DesenhoCota | null {
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  const T = c.texto ?? textoPadrao(c, esb, mmPx);
  const s = 9 * mmPx; // seta
  const folga = 4 * mmPx; // linha de chamada passa um pouco da linha de cota

  if (c.tipo === "raio" || c.tipo === "diametro") {
    const g = geos.get(c.a);
    if (!g || (g.tipo !== "circulo" && g.tipo !== "arco")) return null;
    const ctr = pts.get(g.c)!;
    const r = raioDe(g, pts);
    const th = angulo(ctr, T);
    const A = polar(ctr, r, th);
    const fora = dist(ctr, T) > r;
    const seg: P2[] = [];
    if (c.tipo === "raio") {
      seg.push(ctr, fora ? T : A, ...seta(A, sub(A, ctr), s));
    } else {
      const B = polar(ctr, r, th + Math.PI);
      seg.push(B, fora ? T : A, ...seta(A, sub(A, ctr), s), ...seta(B, sub(B, ctr), s));
    }
    return { segmentos: seg, texto: T, linha: [c.tipo === "raio" ? ctr : polar(ctr, r, th + Math.PI), fora ? T : A] };
  }

  if (c.tipo === "angulo") {
    const g = geometriaAngulo(c, esb);
    if (!g) return null;
    const { O, a0, a1 } = g;
    const rho = Math.max(dist(O, T), 6 * mmPx);
    const seg: P2[] = [];
    const arco = (de: number, ate: number) => {
      const n = Math.max(2, Math.min(48, Math.ceil((Math.abs(ate - de) * rho) / (3 * mmPx))));
      for (let i = 0; i < n; i++) seg.push(polar(O, rho, de + ((ate - de) * i) / n), polar(O, rho, de + ((ate - de) * (i + 1)) / n));
    };
    // arco só no setor do ângulo cotado (o que mede o valor), com setas nas pontas
    arco(a0, a1);
    const A = polar(O, rho, a0), B = polar(O, rho, a1);
    const tg = (a: number, s1: number): P2 => ({ x: -Math.sin(a) * s1, y: Math.cos(a) * s1 });
    seg.push(...seta(A, tg(a0, -1), s), ...seta(B, tg(a1, 1), s));
    // texto fora do setor: o arco continua até ele (extensão), pelo lado mais perto
    const at = angulo(O, T);
    const dentro = (x: number) => {
      const d = norm(x - a0);
      return d <= norm(a1 - a0) + 1e-9;
    };
    if (!dentro(at)) {
      const d0 = Math.atan2(Math.sin(at - a0), Math.cos(at - a0)); // < 0: antes do início
      const d1 = Math.atan2(Math.sin(at - a1), Math.cos(at - a1)); // > 0: depois do fim
      if (Math.abs(d0) < Math.abs(d1)) arco(a0 + d0, a0);
      else arco(a1, a1 + d1);
    }
    // linhas de chamada: da ponta mais próxima de cada linha até o arco, quando o arco passa fora dela
    for (const [r, a] of [[g.ra, a0], [g.rb, a1]] as const) {
      const P = polar(O, rho, a);
      const t = distPontoSegmento(P, r.a, r.b);
      if (t.d > 1.5 * mmPx) {
        const ponta = t.t <= 0.5 ? r.a : r.b;
        const dd = sub(P, ponta), l = Math.hypot(dd.x, dd.y);
        if (l > 1e-9) seg.push(soma(ponta, mult(dd, Math.min(1, (2 * mmPx) / l))), soma(P, mult(dd, folga / l)));
      }
    }
    return { segmentos: seg, texto: T };
  }

  const e = extremosLineares(c, esb);
  if (!e) return null;
  const [P, Q] = e;
  let A: P2, B: P2;
  if (c.tipo === "distanciaH") {
    A = { x: P.x, y: T.y };
    B = { x: Q.x, y: T.y };
  } else if (c.tipo === "distanciaV") {
    A = { x: T.x, y: P.y };
    B = { x: T.x, y: Q.y };
  } else {
    const u = sub(Q, P);
    const l = Math.hypot(u.x, u.y) || 1;
    const n = { x: -u.y / l, y: u.x / l };
    const off = esc2(sub(T, P), n);
    A = soma(P, mult(n, off));
    B = soma(Q, mult(n, off));
  }
  const seg: P2[] = [];
  const chamada = (de: P2, ate: P2) => {
    const d = sub(ate, de);
    const l = Math.hypot(d.x, d.y);
    if (l > 1e-9) seg.push(soma(de, mult(d, Math.min(1, 2 * mmPx / l))), soma(ate, mult(d, folga / l)));
  };
  chamada(P, A);
  chamada(Q, B);
  // linha de cota até o texto, se ele estiver fora do intervalo
  const AB = sub(B, A);
  const lab = Math.hypot(AB.x, AB.y);
  if (lab > 1e-9) {
    const t = distPontoSegmento(T, A, B).t;
    const tt = esc2(sub(T, A), AB) / (lab * lab);
    seg.push(A, B);
    if (tt < 0 || tt > 1) seg.push(t <= 0 ? A : B, soma(A, mult(AB, tt)));
    seg.push(...seta(A, sub(A, B), s), ...seta(B, sub(B, A), s));
  }
  return { segmentos: seg, texto: T, linha: lab > 1e-9 ? [A, B] : undefined };
}

/** Espaçamento automático entre a geometria e a cota (e entre cotas empilhadas), em pixels. */
export const PASSO_COTA_PX = 26;
/** Ímã (px) do arrasto livre: perto de um múltiplo do passo a cota gruda nele. */
export const LIMITE_IMA_PX = 5;

/**
 * "Distanciador" automático: ajusta onde o número da cota fica a partir de onde o usuário
 * apontou. A linha de cota vai para a distância padrão da geometria (1 passo) e, mais longe,
 * encaixa em múltiplos do passo, deixando cotas paralelas igualmente espaçadas; dentro das
 * linhas de chamada o número fica centrado. Longe dos encaixes a posição é livre.
 */
export function ajustarTextoCota(c: CotaEsboco, esb: FeatureEsboco, local: P2, mmPx: number, livre = false): P2 {
  const passo = PASSO_COTA_PX * mmPx;
  /**
   * Afastamento com sinal → encaixado. Ao criar: mínimo 1 passo e grude num raio de 30 % do passo.
   * `livre` (reorganizar uma cota que já existe): sem mínimo e sem centralizar à força; só um ímã
   * curto (5 px) nos múltiplos do passo, para alinhar cotas paralelas sem travar o dedo.
   */
  const ima = LIMITE_IMA_PX * mmPx;
  const encaixar = (off: number): number => {
    const s = off < 0 ? -1 : 1;
    const a = Math.abs(off);
    if (livre) {
      const k = Math.round(a / passo);
      return k >= 1 && Math.abs(a - k * passo) < ima ? s * k * passo : off;
    }
    if (a <= passo) return s * passo;
    const k = Math.round(a / passo);
    return Math.abs(a - k * passo) < passo * 0.3 ? s * k * passo : off;
  };
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));

  if (c.tipo === "raio" || c.tipo === "diametro") {
    const g = geos.get(c.a);
    if (!g || (g.tipo !== "circulo" && g.tipo !== "arco")) return local;
    const ctr = pts.get(g.c)!;
    const r = raioDe(g, pts);
    const d = dist(ctr, local);
    if (d <= r) return local; // texto por dentro: livre
    return polar(ctr, r + encaixar(d - r), angulo(ctr, local));
  }
  if (c.tipo === "angulo") return local;

  const e = extremosLineares(c, esb);
  if (!e) return local;
  const [P, Q] = e;
  if (c.tipo === "distanciaH" || c.tipo === "distanciaV") {
    const eixo = c.tipo === "distanciaH" ? "y" : "x"; // direção do afastamento
    const ao = eixo === "x" ? "y" : "x"; // direção da cota
    const max = Math.max(P[eixo], Q[eixo]), min = Math.min(P[eixo], Q[eixo]);
    const out = { ...local };
    if (local[eixo] >= max) out[eixo] = max + encaixar(local[eixo] - max);
    else if (local[eixo] <= min) out[eixo] = min + encaixar(local[eixo] - min);
    const lo = Math.min(P[ao], Q[ao]), hi = Math.max(P[ao], Q[ao]);
    if (local[ao] > lo && local[ao] < hi && (!livre || Math.abs(local[ao] - (lo + hi) / 2) < ima * 1.6)) out[ao] = (lo + hi) / 2;
    return out;
  }
  // alinhada (comprimento de linha, ponto-ponto, ponto-linha, linha-linha)
  const u = sub(Q, P);
  const l = Math.hypot(u.x, u.y);
  if (l < 1e-9) return local;
  const t = { x: u.x / l, y: u.y / l };
  const n = { x: -t.y, y: t.x };
  const off = esc2(sub(local, P), n);
  const ao = esc2(sub(local, P), t);
  const aoAjustado = ao > 0 && ao < l && (!livre || Math.abs(ao - l / 2) < ima * 1.6) ? l / 2 : ao;
  return soma(P, soma(mult(t, aoAjustado), mult(n, encaixar(off))));
}

/**
 * Arrastar a **linha** de cota (não o número): só o afastamento muda, o número continua na mesma posição
 * ao longo dela. `local` é onde a linha deve passar (ponto do dedo já corrigido pelo ponto pego) e `T0`, o
 * texto no começo do arrasto. Só mexe no deslocamento visual: valor e geometria ficam como estão.
 */
export function moverLinhaCota(c: CotaEsboco, esb: FeatureEsboco, local: P2, T0: P2, mmPx: number): P2 {
  const pts = mapaPontos(esb);
  const geos = new Map(esb.geos.map((g) => [g.id, g]));
  let alvo: P2 = local;
  if (c.tipo === "raio" || c.tipo === "diametro") {
    const g = geos.get(c.a);
    if (g && (g.tipo === "circulo" || g.tipo === "arco")) {
      const ctr = pts.get(g.c)!;
      alvo = polar(ctr, dist(ctr, local), angulo(ctr, T0));
    }
  } else if (c.tipo === "angulo") {
    const g = geometriaAngulo(c, esb);
    if (g) alvo = polar(g.O, dist(g.O, local), angulo(g.O, T0));
  } else if (c.tipo === "distanciaH") alvo = { x: T0.x, y: local.y };
  else if (c.tipo === "distanciaV") alvo = { x: local.x, y: T0.y };
  else {
    const e = extremosLineares(c, esb);
    if (e) {
      const u = sub(e[1], e[0]);
      const l = Math.hypot(u.x, u.y);
      if (l > 1e-9) {
        const t = { x: u.x / l, y: u.y / l }, n = { x: -t.y, y: t.x };
        alvo = soma(e[0], soma(mult(t, esc2(sub(T0, e[0]), t)), mult(n, esc2(sub(local, e[0]), n))));
      }
    }
  }
  return ajustarTextoCota(c, esb, alvo, mmPx, true);
}
