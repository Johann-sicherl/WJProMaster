// Aeronave — o grupo e as partes dele na lista de recursos (funções puras: valem na interface e no kernel).

import type { Feature, FeatureComponente } from "../model";
import type { FeatureAeronave, Pose, Superficie, Winglet } from "./tipos";

/** `id` do grupo que a parte cita, exista ele ou não. */
export const idDaAeronave = (f: Feature): string | undefined => ("aeronave" in f && typeof f.aeronave === "string" && f.aeronave ? f.aeronave : undefined);

export function aeronaveDe(f: Feature, features: Feature[]): FeatureAeronave | undefined {
  const id = idDaAeronave(f);
  return id ? features.find((x): x is FeatureAeronave => x.id === id && x.tipo === "aeronave") : undefined;
}

/** Asas, fuselagens, carenagens e estrutura; os componentes comprados ficam em `componentesDe`. */
export const partesDe = (id: string, features: Feature[]) => features.filter((f) => f.tipo !== "componente" && idDaAeronave(f) === id);
export const componentesDe = (id: string, features: Feature[]) => features.filter((f): f is FeatureComponente => f.tipo === "componente" && f.aeronave === id);

/** Suprimida por ela mesma ou pelo grupo: reativar o grupo devolve cada parte como estava. */
export const estaSuprimida = (f: Feature, features: Feature[]) => f.suprimida || !!aeronaveDe(f, features)?.suprimida;

/** Aviso da parte cujo grupo sumiu; ela continua no modelo, onde estava. */
export function avisoSemAeronave(f: Feature, features: Feature[]): string | null {
  return idDaAeronave(f) && !aeronaveDe(f, features)
    ? "A aeronave desta parte não foi encontrada (excluída ou depois da barra de retrocesso). A parte continua no lugar, fora do grupo." : null;
}

/** Pose lida do arquivo: número que falta ou não é número vira 0. */
export function lerPose(p: Partial<Pose>): Pose {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return { x: n(p.x), y: n(p.y), z: n(p.z), giro: n(p.giro) };
}

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** `v` com o neutro nos campos que faltam ou não são número. */
const completar = <T extends object>(v: Record<string, unknown>, neutro: Record<string, number>) =>
  ({ ...v, ...Object.fromEntries(Object.entries(neutro).filter(([k]) => typeof v[k] !== "number")) }) as unknown as T;

/** Superfícies lidas do arquivo. Trecho e medida errada ficam como vieram: o motor recusa aquela superfície com o motivo. */
export function lerSuperficies(v: unknown): Superficie[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const usados = new Set<number>(), lista = v.filter(objeto);
  let id = Math.max(0, ...lista.map((s) => (Number.isFinite(s.id) ? (s.id as number) : 0)));
  return lista.map((x) => {
    const s = completar<Superficie>(x, { corda: 25, folga: 0.5, deflexao: 0 });
    if (typeof s.tipo !== "string") s.tipo = "" as Superficie["tipo"];
    if (!Number.isFinite(s.id) || usados.has(s.id)) s.id = ++id;
    usados.add(s.id);
    if (s.ladoOposto !== "igual" && s.ladoOposto !== "contrario") s.ladoOposto = s.tipo === "aileron" ? "contrario" : "igual";
    return s;
  });
}

/** Winglet lido do arquivo; `perfil` = o da ponta da asa, para quando faltar. Altura e corda da ponta não têm neutro. */
export function lerWinglet(v: unknown, perfil: number): Winglet | undefined {
  if (!objeto(v)) return undefined;
  const w = completar<Winglet>(v, { inclinacao: 90, raio: 25, enflechamento: 0, torcao: 0, perfil });
  if (typeof w.forma !== "string") w.forma = "vertical";
  if (w.espessura !== undefined && typeof w.espessura !== "number") delete w.espessura;
  if (w.baixo !== undefined) {
    if (objeto(w.baixo)) w.baixo = completar<NonNullable<Winglet["baixo"]>>(w.baixo, { inclinacao: 0 });
    else delete w.baixo;
  }
  return w;
}
