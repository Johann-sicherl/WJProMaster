// Ar seco (puro, sem DOM): atmosfera padrão para a pressão, Sutherland para a viscosidade. Usado pelo WJFlow
// (docs/global/wjflow.md §3) e pela condição de voo dos perfis aerodinâmicos (docs/funcional/aerofolios.md §5).

export interface PropriedadesAr {
  /** K */
  T: number;
  /** Pa */
  p: number;
  /** kg/m³ */
  rho: number;
  /** Pa·s */
  mu: number;
  /** m²/s */
  nu: number;
  /** m/s */
  som: number;
}

/** Ar seco pela temperatura (°C) e altitude (m): atmosfera padrão para a pressão, Sutherland para μ. */
export function propriedadesAr(tC = 20, altitude = 0): PropriedadesAr {
  const T = tC + 273.15;
  const p = 101325 * Math.pow(1 - 2.25577e-5 * altitude, 5.25588);
  const rho = p / (287.05 * T);
  const mu = 1.716e-5 * Math.pow(T / 273.15, 1.5) * (273.15 + 110.4) / (T + 110.4);
  return { T, p, rho, mu, nu: mu / rho, som: Math.sqrt(1.4 * 287.05 * T) };
}
