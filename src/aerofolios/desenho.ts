// Aerofólios — o que o desenho e a exportação precisam do perfil (puro): linha média, contorno corrido e .dat (Selig).

import type { P2 } from "./curva";
import type { PerfilAero } from "./perfil";

/** Contorno corrido: fuga → extradorso → ataque → intradorso → fuga. */
export const contorno = (p: Pick<PerfilAero, "extradorso" | "intradorso">): P2[] => [...[...p.extradorso].reverse(), ...p.intradorso.slice(1)];

/** y do lado em x, por interpolação linear (só para desenhar; o nariz arqueado passa um pouco de x = 0). */
function alturaEm(lado: P2[], x: number): number {
  for (let i = 1; i < lado.length; i++) {
    const [x0, y0] = lado[i - 1], [x1, y1] = lado[i];
    if ((x0 - x) * (x1 - x) <= 0 && x0 !== x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return lado[lado.length - 1][1];
}

/** Linha média (média das duas superfícies na mesma abscissa), do ataque à fuga. */
export function linhaMedia(p: Pick<PerfilAero, "extradorso" | "intradorso">, n = 40): P2[] {
  return Array.from({ length: n + 1 }, (_, i): P2 => {
    const x = i / n;
    if (i === 0) return [0, 0];
    return [x, (alturaEm(p.extradorso, x) + alturaEm(p.intradorso, x)) / 2];
  });
}

const n6 = (v: number) => (v === 0 ? 0 : v).toFixed(6);

/** .dat no formato Selig, corda 0 → 1: nome na 1ª linha, contorno da fuga à fuga. */
export const paraDat = (p: Pick<PerfilAero, "nome" | "extradorso" | "intradorso">): string =>
  [p.nome, ...contorno(p).map(([x, y]) => `${n6(x)} ${n6(y)}`)].join("\n") + "\n";
