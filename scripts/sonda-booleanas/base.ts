// @ts-nocheck — sonda provisória da correção do booleano; apagar ao terminar
import opencascade from "replicad-opencascadejs";
import { createRequire } from "node:module";
import { setOC, getOC, cast, makeSphere, makeCylinder, makeBox, type Shape3D } from "replicad";
import { volumeFino } from "../../src/kernel/avaliar";
const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
export const oc = getOC() as any;
export { volumeFino, cast, makeSphere, makeCylinder, makeBox };
export type { Shape3D };
export const esf = (r: number, p: any = [0, 0, 0]) => makeSphere(r).translate(p) as any as Shape3D;
export const vE = (r: number) => (4 / 3) * Math.PI * r ** 3;
export const lente = (R: number, r: number, d: number) => d >= R + r ? 0 : d <= Math.abs(R - r) ? vE(Math.min(R, r))
  : (Math.PI * (R + r - d) ** 2 * (d * d + 2 * d * (R + r) - 3 * (R - r) ** 2)) / (12 * d);
export const valido = (s: any) => { const a = new oc.BRepCheck_Analyzer(s.wrapped ?? s, true, false, false); const v = a.IsValid(s.wrapped ?? s); a.delete(); return v; };
export function booleana(c: string, a: any, b: any, o: { simp?: boolean; fuzzy?: number; obb?: boolean; naoDestr?: boolean; ang?: number } = {}) {
  const op = new oc[`BRepAlgoAPI_${c}`](); const A = new oc.NCollection_List_TopoDS_Shape(), B = new oc.NCollection_List_TopoDS_Shape();
  A.Append(a.wrapped); B.Append(b.wrapped); op.SetArguments(A); op.SetTools(B);
  if (o.fuzzy) op.SetFuzzyValue(o.fuzzy); if (o.obb) op.SetUseOBB(true); if (o.naoDestr) op.SetNonDestructive(true);
  op.Build(); if (o.simp) op.SimplifyResult(true, true, o.ang ?? 1e-3);
  const sh = op.Shape(); return { op, s: (sh.IsNull() ? null : cast(sh)) as any as Shape3D };
}

/** V, com null = NaN */
export const V = (s: any) => { try { return s ? volumeFino(s) : NaN; } catch { return NaN; } };
/** volume pela malha */
export function vMalha(s: any, t = 0.01) { const m = s.mesh({ tolerance: t, angularTolerance: 0.05 }); let v = 0; const p = m.vertices, q = m.triangles;
  for (let i = 0; i < q.length; i += 3) { const [a, b, c] = [q[i] * 3, q[i + 1] * 3, q[i + 2] * 3];
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return v / 6; }
export function desc(s: any) { return s.faces.map((f: any) => { let u = ""; try { const b = f.UVBounds; u = `uv[${[b.uMin, b.uMax, b.vMin, b.vMax].map((x: number) => (x * 180 / Math.PI).toFixed(1))}]`; } catch {}
  return `\n      ${f.geomType} ${u} val=${valido(f)} arestas: ` + f.edges.map((e: any) => { let l = "deg"; try { l = `${e.geomType} ${e.length.toFixed(2)}`; } catch {} return l; }).join(", "); }).join(""); }
export const VA = (s: any) => { if (!s) return 0; const p = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(s.wrapped, p, 1e-6, false, false); const v = p.Mass(); p.delete(); return v; };
let sm = 1; export const semente = (n: number) => { sm = n * 7919 + 1; }; export const rnd = () => (sm = (sm * 48271) % 2147483647) / 2147483647;
export const OPS = ["Common", "Cut", "Fuse"] as const;
/** bruto e simplificado de uma operação com entradas dadas */
export function par(c: string, a: any, b: any) { const { op, s } = booleana(c, a, b); const n0 = s ? s.faces.length : 0, v0 = VA(s), k0 = !s || valido(s); op.SimplifyResult(true, true, 1e-3);
  const sh = op.Shape(), s1 = sh.IsNull() ? null : cast(sh); return { v0, k0, n0, v1: VA(s1), k1: !s1 || valido(s1), n1: s1 ? (s1 as any).faces.length : 0 }; }
