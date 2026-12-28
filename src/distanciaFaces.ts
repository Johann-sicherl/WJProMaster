/**
 * Distância entre duas faces planas paralelas, para a barra de status da Peça.
 * Puro (sem kernel): usa só a assinatura da face (normal e centro, que num plano está sobre ele).
 */
import type { Referencia, Vec3 } from "./model";

/** Ângulo máximo entre as normais para duas faces valerem como paralelas (graus). */
export const TOLERANCIA_PARALELA_GRAUS = 0.01;

type RefFace = Extract<Referencia, { tipo: "face" }>;

const UNIT = (n: Vec3): Vec3 | null => {
  const l = Math.hypot(n[0], n[1], n[2]);
  return l < 1e-12 ? null : [n[0] / l, n[1] / l, n[2] / l];
};

/** Normais unitárias e ângulo (graus, 0°–90°, como o Medir: |cos|) de duas faces planas; null se alguma não for plana com normal. */
function geometria(a: RefFace, b: RefFace): { na: Vec3; ang: number } | null {
  if (a.ass.geom !== "plano" || b.ass.geom !== "plano" || !a.ass.normal || !b.ass.normal) return null;
  const na = UNIT(a.ass.normal), nb = UNIT(b.ass.normal);
  if (!na || !nb) return null;
  const c = Math.abs(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]);
  return { na, ang: (Math.acos(Math.min(1, c)) * 180) / Math.PI };
}

/** Ângulo (graus, 0°–90°, critério do Medir) entre duas faces planas; null se não forem planas. */
export function anguloFaces(a: RefFace, b: RefFace): number | null {
  return geometria(a, b)?.ang ?? null;
}

/** Distância (mm) entre duas faces planas paralelas (mesmo sentido ou oposto); null se não forem. */
export function distanciaFacesParalelas(a: RefFace, b: RefFace): number | null {
  const g = geometria(a, b);
  if (!g || g.ang > TOLERANCIA_PARALELA_GRAUS) return null;
  const d: Vec3 = [b.ass.centro[0] - a.ass.centro[0], b.ass.centro[1] - a.ass.centro[1], b.ass.centro[2] - a.ass.centro[2]];
  return Math.abs(d[0] * g.na[0] + d[1] * g.na[1] + d[2] * g.na[2]);
}

const fmt = (v: number, casas: number) => Number(v.toFixed(casas)).toLocaleString("pt-BR", { maximumFractionDigits: casas });

/** Duas faces planas: "Distância 12,5 mm" se paralelas, senão "Ângulo 35°" (0°–90°, como o Medir); outra seleção: null. */
export function textoDistanciaSelecao(sel: readonly Referencia[]): string | null {
  if (sel.length !== 2 || sel[0].tipo !== "face" || sel[1].tipo !== "face") return null;
  const d = distanciaFacesParalelas(sel[0], sel[1]);
  if (d !== null) return `Distância ${fmt(d, 3)} mm`;
  const ang = anguloFaces(sel[0], sel[1]);
  return ang === null ? null : `Ângulo ${fmt(ang, 2)}°`;
}

/**
 * Ângulo do eixo principal 1 na janela "Propriedades de seção": com I1 = I2 (círculo, quadrado, flange de furos
 * iguais) todo eixo do plano é principal, e mostrar 0° diria que há um só. Mesma folga relativa do kernel (1e−6).
 */
export function textoAnguloPrincipal(p: { I1: number; I2: number; angulo: number }): string {
  return p.I1 - p.I2 <= 1e-6 * p.I1 ? "qualquer" : `${fmt(p.angulo, 2)}°`;
}
