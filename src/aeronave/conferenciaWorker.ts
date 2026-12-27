// Aeronave — Worker da conferência pela malha de vórtices (centenas de ms): fora da thread da tela.

import { conferirPelaMalha, type ComparacaoMalha, type CondicaoAssistente } from "./assistente";
import type { Parte } from "./modelos";

export interface PedidoConferencia {
  id: number;
  partes: Parte[];
  condicao: CondicaoAssistente;
}
export type RespostaConferencia = { id: number } & ({ comparacao: ComparacaoMalha } | { erro: string });

onmessage = (e: MessageEvent<PedidoConferencia>) => {
  const { id, partes, condicao } = e.data;
  try {
    postMessage({ id, comparacao: conferirPelaMalha(partes, condicao) } satisfies RespostaConferencia);
  } catch (x) {
    postMessage({ id, erro: (x as Error)?.message ?? String(x) } satisfies RespostaConferencia);
  }
};
