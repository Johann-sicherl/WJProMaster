import { superficieFuselagem } from "../../src/aeronave/fuselagem";
import type { FeatureFuselagem, SecaoFuselagem } from "../../src/aeronave/tipos";

/** Medidas da pele em x, lidas da superfície do motor (e, m são o canto; aqui só altura, largura e centro). */
export function leitor(secoes: SecaoFuselagem[]) {
  const s = superficieFuselagem({ modo: "secoes", secoes, pose: { x: 0, y: 0, z: 0, giro: 0 } } as unknown as FeatureFuselagem)!;
  return (x: number) => {
    const q = s.secaoEm(x), i = Math.max(1, secoes.findIndex((v) => v.x >= x)), a = secoes[i - 1], b = secoes[i];
    return { altura: 2 * q.meiaAltura, largura: 2 * q.meiaLargura, centroY: q.centroY, canto: a.canto + ((b.canto - a.canto) * (x - a.x)) / (b.x - a.x) };
  };
}
