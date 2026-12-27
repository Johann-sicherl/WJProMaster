// Malha de vórtices — a conta fora da thread da tela. Um pedido por vez; cancelar é encerrar o Worker
// (src/aerofolios/vorticesCliente.ts).

import { contaVortices, type EntradaConta, type Parcial } from "./contaVortices";

export interface PedidoVortices {
  id: number;
  entrada: EntradaConta;
}

export type RespostaVortices = { id: number } & (Parcial | { tipo: "fim" } | { tipo: "erro"; mensagem: string });

const enviar = (r: RespostaVortices) => postMessage(r);

onmessage = (e: MessageEvent<PedidoVortices>) => {
  const { id, entrada } = e.data;
  try {
    for (const parcial of contaVortices(entrada)) enviar({ id, ...parcial });
    enviar({ id, tipo: "fim" });
  } catch (err) {
    enviar({ id, tipo: "erro", mensagem: (err as Error)?.message ?? String(err) });
  }
};
