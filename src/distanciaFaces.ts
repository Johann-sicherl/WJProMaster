/**
 * Distância entre duas faces planas paralelas, para a barra de status da Peça.
 * Puro (sem kernel): usa só a assinatura da face (normal e centro, que num plano está sobre ele).
 */
import type { Referencia, Vec3 } from "./model";

/** Ângulo máximo entre as normais para duas faces valerem como paralelas (graus). */
export const TOLERANCIA_PARALELA_GRAUS = 0.01;

type RefFace = Extract<Referencia, { tipo: "face" }>;

/** Distância (mm) entre duas faces planas paralelas (mesmo sentido ou oposto); null se não forem. */
export function distanciaFacesParalelas(a: RefFace, b: RefFace): number | null {
  if (a.ass.geom !== "plano" || b.ass.geom !== "plano" || !a.ass.normal || !b.ass.normal) return null;
  const na = a.ass.normal, nb = b.ass.normal;
  const la = Math.hypot(na[0], na[1], na[2]), lb = Math.hypot(nb[0], nb[1], nb[2]);
  if (la < 1e-12 || lb < 1e-12) return null;
  const c = Math.abs(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]) / (la * lb);
  const ang = (Math.acos(Math.min(1, c)) * 180) / Math.PI;
  if (ang > TOLERANCIA_PARALELA_GRAUS) return null;
  const d: Vec3 = [b.ass.centro[0] - a.ass.centro[0], b.ass.centro[1] - a.ass.centro[1], b.ass.centro[2] - a.ass.centro[2]];
  return Math.abs(d[0] * na[0] + d[1] * na[1] + d[2] * na[2]) / la;
}

/** "Distância 12,5 mm" (formatação das cotas, até 3 casas) quando a seleção é exatamente duas faces planas paralelas; senão null. */
export function textoDistanciaSelecao(sel: readonly Referencia[]): string | null {
  if (sel.length !== 2 || sel[0].tipo !== "face" || sel[1].tipo !== "face") return null;
  const d = distanciaFacesParalelas(sel[0], sel[1]);
  if (d === null) return null;
  return `Distância ${Number(d.toFixed(3)).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} mm`;
}
