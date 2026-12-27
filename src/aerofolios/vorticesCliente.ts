// Malha de vórtices — lado da tela (sem DOM): um pedido por vez ao Worker. Pedir de novo ou cancelar encerra o
// Worker ocupado (a conta é síncrona dentro dele), e nada do pedido velho chega depois.

import type { EntradaConta, Parcial } from "./contaVortices";
import type { PedidoVortices, RespostaVortices } from "./vorticesWorker";

export class MotorVortices {
  private worker: Worker | null = null;
  private proximo = 1;
  private atual: { fim: (completa: boolean) => void } | null = null;

  get ocupado(): boolean {
    return !!this.atual;
  }

  /** true = conta completa; false = cancelada. Rejeita com o motivo do motor. */
  calcular(entrada: EntradaConta, aoParcial: (p: Parcial) => void): Promise<boolean> {
    this.cancelar();
    return new Promise((ok, falhar) => {
      const id = this.proximo++;
      const worker = (this.worker ??= new Worker(new URL("./vorticesWorker.ts", import.meta.url), { type: "module" }));
      this.atual = { fim: ok };
      worker.onmessage = (e: MessageEvent<RespostaVortices>) => {
        const r = e.data;
        if (r.id !== id) return;
        if (r.tipo === "fim" || r.tipo === "erro") this.atual = null;
        if (r.tipo === "fim") ok(true);
        else if (r.tipo === "erro") falhar(new Error(r.mensagem));
        else aoParcial(r);
      };
      worker.onerror = () => {
        this.atual = null;
        this.encerrar();
        falhar(new Error("A conta da malha de vórtices parou sem resposta."));
      };
      worker.postMessage({ id, entrada } satisfies PedidoVortices);
    });
  }

  cancelar() {
    if (!this.atual) return;
    const { fim } = this.atual;
    this.atual = null;
    this.encerrar();
    fim(false);
  }

  encerrar() {
    this.worker?.terminate();
    this.worker = null;
    this.atual?.fim(false);
    this.atual = null;
  }
}
