// Leitura da ficha pelos geradores (docs/global/componentes-aeromodelo.md §2.3): o que falta é dito, nunca inventado.

import { numero } from "../base";
import { CAMPOS, faltaPara } from "../campos";
import { ErroReceita } from "../malha";
import type { Registro } from "../tipos";

export interface Medidas {
  /** o número da ficha; ausente, "na" ou com valores que discordam = indefinido */
  tem(chave: string): number | undefined;
  /** medida exigida para a forma: já conferida em `medidasDe` */
  de(chave: string): number;
  /** detalhe de desenho: sem o número da ficha sai a proporção, e a chave entra em `ilustrativas` */
  ou(chave: string, proporcao: number): number;
  ilustrativas: string[];
}

/** Com medida da forma faltando, devolve os rótulos. Dois valores para a mesma medida também não dão uma medida. */
export function medidasDe(r: Registro): Medidas | { falta: string[] } {
  const falta = faltaPara(r, "forma"), tem = (k: string) => numero(r, k);
  for (const [k, c] of Object.entries(CAMPOS[r.categoria])) if (c.exige === "forma" && tem(k) === undefined && !falta.includes(c.rotulo)) falta.push(c.rotulo);
  if (falta.length) return { falta };
  const ilustrativas: string[] = [];
  return {
    tem, ilustrativas,
    de: (k) => tem(k)!,
    ou(k, proporcao) {
      const v = tem(k);
      if (v === undefined && !ilustrativas.includes(k)) ilustrativas.push(k);
      return v ?? proporcao;
    },
  };
}

/** Medidas que se contradizem: erro com texto para a tela. */
export function exigir(certo: boolean, texto: string): asserts certo { if (!certo) throw new ErroReceita(texto); }
