// Posição de uma parte da Aeronave (docs/funcional/aeronave.md §4.2): leva o sólido e as faces dele juntos, antes
// de nomear. É só a localização da forma: a geometria não é recalculada, e volume e áreas são os mesmos.

import { cast, getOC, type Face, type Shape3D } from "replicad";
import type { Pose } from "../aeronave/tipos";

/** Sem pose, devolve as mesmas formas. As faces precisam ser do sólido (ou o nome não acha a face na peça). */
export function posicionar<F extends { face: Face }>(
  solido: Shape3D, faces: F[], pose?: Pose,
): { solido: Shape3D; faces: F[] } {
  if (!pose || !(pose.x || pose.y || pose.z || pose.giro)) return { solido, faces };
  const oc = getOC() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const c = Math.cos((pose.giro * Math.PI) / 180), s = Math.sin((pose.giro * Math.PI) / 180);
  const t = new oc.gp_Trsf();
  // +Z sobe para +Y
  t.SetValues(1, 0, 0, pose.x, 0, c, s, pose.y, 0, -s, c, pose.z);
  const loc = new oc.TopLoc_Location(t);
  // `cast` faz a própria referência: a do `Moved` fica solta e prenderia a forma no kernel
  const mover = (x: { wrapped: any }) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const m = x.wrapped.Moved(loc, false);
    try {
      return cast(m);
    } finally {
      m.delete();
    }
  };
  try {
    return { solido: mover(solido) as Shape3D, faces: faces.map((f) => ({ ...f, face: mover(f.face) })) as F[] };
  } finally {
    loc.delete();
    t.delete();
  }
}
