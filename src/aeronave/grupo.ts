// Aeronave — o grupo e as partes dele na lista de recursos (funções puras: valem na interface e no kernel).

import type { Feature } from "../model";
import type { FeatureAeronave, Pose } from "./tipos";

/** `id` do grupo que a parte cita, exista ele ou não. */
export const idDaAeronave = (f: Feature): string | undefined => ("aeronave" in f && typeof f.aeronave === "string" && f.aeronave ? f.aeronave : undefined);

export function aeronaveDe(f: Feature, features: Feature[]): FeatureAeronave | undefined {
  const id = idDaAeronave(f);
  return id ? features.find((x): x is FeatureAeronave => x.id === id && x.tipo === "aeronave") : undefined;
}

export const partesDe = (id: string, features: Feature[]) => features.filter((f) => idDaAeronave(f) === id);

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
