// Aerofólios — condição de voo (puro): Reynolds e Mach com o ar do WJFlow (src/comum/ar.ts).

import { propriedadesAr } from "../comum/ar";

export interface CondicaoVoo {
  cordaMm: number;
  /** m/s */
  velocidade: number;
  altitude: number;
  temperatura: number;
}

export const CONDICAO_PADRAO: CondicaoVoo = { cordaMm: 200, velocidade: 15, altitude: 0, temperatura: 20 };

export interface NumerosDeVoo {
  re: number;
  mach: number;
}

/** null se algum dado não serve (corda ≤ 0, temperatura abaixo do zero absoluto, altitude fora da fórmula). */
export function numerosDeVoo(c: CondicaoVoo): NumerosDeVoo | null {
  if (!(c.cordaMm > 0) || !(c.velocidade >= 0) || !(c.temperatura > -273.15) || !(c.altitude >= -500 && c.altitude <= 11000)) return null;
  const ar = propriedadesAr(c.temperatura, c.altitude);
  return { re: (c.velocidade * (c.cordaMm / 1000)) / ar.nu, mach: c.velocidade / ar.som };
}
