// Posição de uma parte da Aeronave (docs/funcional/aeronave.md §4.2): leva o sólido e as faces dele juntos, antes
// de nomear. É só a localização da forma: a geometria não é recalculada, e volume e áreas são os mesmos.

import { cast, getOC, type Face, type Shape3D } from "replicad";
import type { Pose } from "../aeronave/tipos";
import { listarTopo } from "./topologia";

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

/** Cópia do outro lado do plano Z = 0 da aeronave, com cada face ligada à de origem. Nomes iguais: quem chama os troca. */
export function espelharEmZ<F extends { face: Face }>(solido: Shape3D, faces: F[]): { solido: Shape3D; faces: F[] } {
  const oc = getOC() as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const o = new oc.gp_Pnt(0, 0, 0), d = new oc.gp_Dir(0, 0, 1), eixos = new oc.gp_Ax2(o, d), t = new oc.gp_Trsf();
  t.SetMirror(eixos);
  const mk = new oc.BRepBuilderAPI_Transform(solido.wrapped, t, true, false);
  // costura e fusão refazem faces: a que tem nome mas não está no sólido é espelhada sozinha
  const doSolido = listarTopo(solido, "face");
  const copiar = (f: Face): Face => {
    if (doSolido.some((x) => x.isSame(f))) return cast(mk.ModifiedShape(f.wrapped)) as Face;
    const so = new oc.BRepBuilderAPI_Transform(f.wrapped, t, true, false);
    try {
      return cast(so.Shape()) as Face;
    } finally {
      so.delete();
    }
  };
  try {
    return { solido: cast(mk.Shape()) as Shape3D, faces: faces.map((f) => ({ ...f, face: copiar(f.face) })) };
  } finally {
    for (const x of [...doSolido, mk, t, eixos, d, o]) x.delete();
  }
}
