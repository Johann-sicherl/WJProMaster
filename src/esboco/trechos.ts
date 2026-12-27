// Trechos de curva 3D lidos de um esboço (puro, sem DOM nem kernel): trajetória e guias da varredura e curvas que
// guiam a asa. Usado pelo kernel (`src/kernel/varredura.ts` reexporta) e pela janela de sustentação.

import { avaliarBSpline, contornoAerofolio } from "./aerofolio";
import type { FeatureEsboco, Vec3 } from "../model";
import { amostrar, controleParabola, mapaPontos, parabolaDe, paramParabola, polar, splineBeziers, angulosArco } from "./geometria";
import { paraMundo, type Referencial } from "./referencial";

const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---------- trechos de curva (trajetória e guias) ----------

/** Trecho orientado de curva 3D; pode ser invertido antes de virar aresta. */
export type Trecho =
  | { tipo: "linha"; a: Vec3; b: Vec3 }
  | { tipo: "arco"; a: Vec3; m: Vec3; b: Vec3 }
  | { tipo: "circulo"; c: Vec3; r: number; n: Vec3; inicio: Vec3 }
  | { tipo: "bezier"; pts: Vec3[] }
  | { tipo: "pontos"; pts: Vec3[] };

const inicioDe = (t: Trecho): Vec3 =>
  t.tipo === "linha" || t.tipo === "arco" ? t.a : t.tipo === "circulo" ? t.inicio : t.pts[0];
const fimDe = (t: Trecho): Vec3 =>
  t.tipo === "linha" || t.tipo === "arco" ? t.b : t.tipo === "circulo" ? t.inicio : t.pts[t.pts.length - 1];

function inverter(t: Trecho): Trecho {
  if (t.tipo === "linha") return { tipo: "linha", a: t.b, b: t.a };
  if (t.tipo === "arco") return { tipo: "arco", a: t.b, m: t.m, b: t.a };
  if (t.tipo === "circulo") return { ...t, n: mul(t.n, -1) };
  return { ...t, pts: [...t.pts].reverse() };
}

/** Trechos da geometria (não de construção) de um esboço, no espaço. Elipse sai em pontos a cada `passoElipse` (rad). */
export function trechosDoEsboco(esb: FeatureEsboco, r: Referencial, passoElipse = Math.PI / 48): Trecho[] {
  const pts = mapaPontos(esb);
  const P = (id: string) => pts.get(id)!;
  const M = (p: { x: number; y: number }) => paraMundo(r, p.x, p.y);
  const out: Trecho[] = [];
  for (const g of esb.geos) {
    if (g.construcao) continue; // construção (inclusive referências do modelo) não é trajetória
    if (g.tipo === "linha") out.push({ tipo: "linha", a: M(P(g.p1)), b: M(P(g.p2)) });
    else if (g.tipo === "arco") {
      const c = P(g.c);
      const [a0, a1] = angulosArco(c, P(g.ini), P(g.fim));
      out.push({ tipo: "arco", a: M(P(g.ini)), m: M(polar(c, g.r, (a0 + a1) / 2)), b: M(P(g.fim)) });
    } else if (g.tipo === "circulo") {
      out.push({ tipo: "circulo", c: M(P(g.c)), r: g.r, n: r.normal, inicio: M(polar(P(g.c), g.r, 0)) });
    } else if (g.tipo === "spline") {
      for (const [a, c1, c2, b] of splineBeziers(g.pontos.map(P))) out.push({ tipo: "bezier", pts: [M(a), M(c1), M(c2), M(b)] });
    } else if (g.tipo === "parabola") {
      // arco de parábola = Bézier quadrática exata
      const pb = parabolaDe(g, pts);
      const a = P(g.ini), b = P(g.fim);
      out.push({ tipo: "bezier", pts: [M(a), M(controleParabola(pb, paramParabola(pb, a), paramParabola(pb, b))), M(b)] });
    } else if (g.tipo === "elipse" || g.tipo === "arcoElipse") {
      const am = amostrar(g, pts, passoElipse).map(M);
      if (g.tipo === "elipse") am[am.length - 1] = am[0];
      out.push({ tipo: "pontos", pts: am });
    } else if (g.tipo === "aerofolio") {
      for (const { trecho: t } of contornoAerofolio(g, P(g.ba), P(g.bf))) {
        out.push(t.tipo === "linha" ? { tipo: "linha", a: M(t.a), b: M(t.b) } : { tipo: "pontos", pts: avaliarBSpline(t, 1).map(M) });
      }
    }
  }
  return out;
}

/**
 * Encadeia os trechos numa sequência orientada. Começa na ponta livre mais próxima de
 * `perto` (o perfil). Erro se os trechos não formam uma cadeia única sem ramificações.
 */
export function encadear(trechos: Trecho[], perto: Vec3 | null): { trechos: Trecho[]; fechada: boolean } {
  if (!trechos.length) throw new Error("Escolha a trajetória (esboço ou arestas).");
  if (trechos.length === 1 && trechos[0].tipo === "circulo") return { trechos, fechada: true };
  const tol = 1e-4;
  const nos: Vec3[] = [];
  const no = (p: Vec3) => {
    let i = nos.findIndex((q) => dist(q, p) < tol);
    if (i < 0) i = nos.push(p) - 1;
    return i;
  };
  const arestas = trechos.map((t) => ({ t, a: no(inicioDe(t)), b: no(fimDe(t)), usado: false }));
  const grau = nos.map((_, i) => arestas.filter((e) => e.a === i).length + arestas.filter((e) => e.b === i).length);
  if (grau.some((g) => g > 2)) throw new Error("A trajetória ramifica: use uma cadeia única de linhas/arcos.");
  const pontas = grau.flatMap((g, i) => (g === 1 ? [i] : []));
  const fechada = pontas.length === 0;
  const candidatos = fechada ? nos.map((_, i) => i) : pontas;
  let atual = candidatos[0];
  if (perto) for (const i of candidatos) if (dist(nos[i], perto) < dist(nos[atual], perto)) atual = i;
  const out: Trecho[] = [];
  for (;;) {
    const e = arestas.find((x) => !x.usado && (x.a === atual || x.b === atual));
    if (!e) break;
    e.usado = true;
    out.push(e.a === atual ? e.t : inverter(e.t));
    atual = e.a === atual ? e.b : e.a;
  }
  if (arestas.some((e) => !e.usado)) throw new Error("A trajetória tem partes soltas: os trechos devem se ligar pelas pontas.");
  return { trechos: out, fechada };
}
