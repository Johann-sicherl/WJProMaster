// Asas da peça como a janela "Sustentação e arrasto" pede (puro, sem DOM): junta as ativas e, nas guiadas por
// curvas, lê os esboços e monta as estações (mesmas regras de `curvasDaAsa` em src/kernel/regenerar.ts).

import { estaSuprimida } from "../aeronave/grupo";
import type { AsaGuiada } from "./asa";
import { asaPorCurvas, PASSO_ELIPSE, pontosDosTrechos, ROTULO_CURVA, type CurvasDaAsa, type NomeCurva } from "./asaCurvas";
import { referencial } from "../esboco/referencial";
import { encadear, trechosDoEsboco } from "../esboco/trechos";
import type { Feature, FeatureAsa } from "../model";
import type { AsaDaPeca } from "../ui/malhaVortices";

/** Curvas escolhidas que ainda existem antes da asa; sem nenhuma, vale a tabela. */
function curvasDaAsa(f: FeatureAsa, antes: Feature[]): CurvasDaAsa | null {
  const out: CurvasDaAsa = {};
  const refs: [NomeCurva, FeatureAsa["curvaAtaque"]][] = [["ataque", f.curvaAtaque], ["fuga", f.curvaFuga], ["diedro", f.curvaDiedro]];
  for (const [nome, ref] of refs) {
    const esb = antes.find((x) => ref?.tipo === "esboco" && x.id === ref.id && !x.suprimida);
    if (esb?.tipo !== "esboco") continue;
    const trechos = trechosDoEsboco(esb, referencial(esb.suporte), PASSO_ELIPSE);
    if (!trechos.length) continue;
    try {
      const cadeia = encadear(trechos, null);
      if (cadeia.fechada) throw new Error("a curva é fechada; use uma curva aberta, da raiz à ponta.");
      out[nome] = pontosDosTrechos(cadeia.trechos);
    } catch (e) {
      throw new Error(`${ROTULO_CURVA[nome]} (${esb.nome}): ${(e as Error).message.replace("A trajetória", "a curva")}`);
    }
  }
  return Object.keys(out).length ? out : null;
}

/** As asas da peça como a janela as pede. `ativas`: recursos até a barra de retrocesso; `todas`: a árvore inteira. */
export function asasDaPeca(ativas: Feature[], todas: Feature[]) {
  const asas: AsaDaPeca[] = [];
  const guiadas: Record<string, AsaGuiada> = {};
  ativas.forEach((f, i) => {
    if (f.tipo !== "asa" || estaSuprimida(f, todas)) return;
    let asa: AsaDaPeca = f;
    if (f.guiada) {
      try {
        const curvas = curvasDaAsa(f, ativas.slice(0, i));
        if (curvas) guiadas[f.id] = asaPorCurvas(f, curvas);
        else asa = { ...f, guiada: false };
      } catch (e) {
        asa = { ...f, recusa: (e as Error).message };
      }
    }
    asas.push(asa);
  });
  return { asas, guiadas };
}
