// Malhas da peça numa só, para a vista, e a troca só dos corpos da estrutura. Sem kernel: serve ao Worker e à interface.

import { malhaSemEstrutura } from "../aeronave/estrutura/resumo";
import type { Vec3 } from "../model";
import type { CorpoDaEstrutura, ResultadoEstrutura } from "./estrutura";
import type { ErroFeature, InfoCorpo, MalhaPeca, ResultadoRegeneracao } from "./regenerar";
import type { MalhaStl } from "./stl";

export type MalhaCorpo = MalhaStl & { idCorpo?: string; copia?: number };
/** O que muda no resultado quando só os componentes com amparo mudam. `avisos` = os da peça toda, já trocados. */
export interface TrocaDeEstruturas { estruturas?: Record<string, ResultadoEstrutura>; corpos: CorpoDaEstrutura[]; avisos: ErroFeature[] }

/**
 * Malha do sólido + corpos de malha. Os triângulos dos corpos de malha ficam depois dos grupos de
 * faces: são desenhados, mas não são faces selecionáveis.
 */
export function juntarMalhas(solido: MalhaPeca | null, malhas: MalhaStl[]): MalhaPeca {
  const partes = [...(solido ? [solido] : []), ...malhas];
  const nV = partes.reduce((s, x) => s + x.vertices.length, 0), nT = partes.reduce((s, x) => s + x.triangulos.length, 0);
  const vertices = new Float32Array(nV), normais = new Float32Array(nV), triangulos = new Uint32Array(nT);
  let ov = 0, ot = 0;
  for (const x of partes) {
    vertices.set(x.vertices, ov);
    normais.set(x.normais, ov);
    for (let i = 0; i < x.triangulos.length; i++) triangulos[ot + i] = x.triangulos[i] + ov / 3;
    ov += x.vertices.length;
    ot += x.triangulos.length;
  }
  return {
    vertices, normais, triangulos,
    arestas: solido?.arestas ?? new Float32Array(),
    faces: solido?.faces ?? new Uint32Array(),
    gruposArestas: solido?.gruposArestas ?? new Uint32Array(),
  };
}

/** Corpos de malha (STL), com o trecho de triângulos de cada um na malha exibida. */
export function corposDaMalha(malhas: MalhaCorpo[], inicio: number): InfoCorpo[] {
  let ini = inicio;
  return malhas.map((m) => {
    const qtd = m.triangulos.length;
    const c: Vec3 = [(m.min[0] + m.max[0]) / 2, (m.min[1] + m.max[1]) / 2, (m.min[2] + m.max[2]) / 2];
    const info: InfoCorpo = { recurso: m.idCorpo, faces: [], volume: m.volume ?? 0, centro: c, malha: { id: m.idCorpo ?? "", copia: m.copia ?? 0, ini, qtd } };
    ini += qtd;
    return info;
  });
}

/** O resultado de antes com as estruturas de agora: o sólido, as faces e o resto são os mesmos objetos. */
export function trocarEstruturas(r: ResultadoRegeneracao, { estruturas, corpos, avisos }: TrocaDeEstruturas): ResultadoRegeneracao {
  const daEstrutura = (c: InfoCorpo) => !!c.malha && !!r.estruturas?.[c.malha.id], ini = r.corpos?.find(daEstrutura)?.malha!.ini;
  const base = r.malha && ini !== undefined ? malhaSemEstrutura(r.malha, ini) : r.malha;
  return {
    ...r, estruturas, avisos, malha: corpos.length ? juntarMalhas(base, corpos) : base,
    corpos: [...(r.corpos ?? []).filter((c) => !daEstrutura(c)), ...corposDaMalha(corpos, base?.triangulos.length ?? 0)],
  };
}
