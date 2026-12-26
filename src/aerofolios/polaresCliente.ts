// Aerofólios — lado da tela das polares (sem DOM): pedidos ao Worker em Promise, com progresso e cancelamento.
// O Worker e os pesos só são carregados no primeiro pedido.

import type { PerfilAero } from "./perfil";
import { PesosAusentes } from "./pesosPolares";
import type { CondicaoPolar, PolarCalculada, ResultadoVarredura } from "./polar";
import type { PedidoPolares, RespostaPolares } from "./polaresWorker";

export interface OpcoesVarrer {
  aoLote: (resultados: ResultadoVarredura[], feitos: number, total: number) => void;
  sinal?: AbortSignal;
  lote?: number;
}

type Espera = { receber: (r: RespostaPolares) => void; falhar: (e: Error) => void };

export class MotorPolares {
  private worker: Worker | null = null;
  private readonly esperas = new Map<number, Espera>();
  private proximo = 1;

  /** Polar de um perfil. Rejeita com `PesosAusentes` (sem pesos ou sem rede no 1º uso) ou com o motivo do perfil/condição. */
  polar(perfil: Pick<PerfilAero, "nome" | "extradorso" | "intradorso">, condicao: CondicaoPolar): Promise<PolarCalculada> {
    const { nome, extradorso, intradorso } = perfil;
    return new Promise((ok, falhar) => {
      this.pedir({ tipo: "polar", base: this.base(), perfil: { nome, extradorso, intradorso }, condicao }, {
        falhar,
        receber: (r) => r.tipo === "polar" && ok({ polar: r.polar, resumo: r.resumo }),
      });
    });
  }

  /** Muitos perfis pelos ids do catálogo (`ItemIndice.id`). true = completa; false = cancelada pelo `sinal`. */
  varrer(perfis: string[], condicao: CondicaoPolar, { aoLote, sinal, lote }: OpcoesVarrer): Promise<boolean> {
    if (sinal?.aborted) return Promise.resolve(false);
    return new Promise((ok, falhar) => {
      const cancelar = () => this.enviar({ tipo: "cancelar", id });
      const fim = () => sinal?.removeEventListener("abort", cancelar);
      const id = this.pedir({ tipo: "varrer", base: this.base(), perfis, condicao, lote }, {
        falhar: (e) => (fim(), falhar(e)),
        receber: (r) => {
          if (r.tipo === "lote" && !sinal?.aborted) aoLote(r.resultados, r.feitos, r.total);
          if (r.tipo === "fim") (fim(), ok(r.completa));
        },
      });
      sinal?.addEventListener("abort", cancelar);
    });
  }

  /** Solta o Worker; o próximo pedido abre outro. O que estava em andamento é rejeitado. */
  encerrar() {
    this.worker?.terminate();
    this.worker = null;
    const abertas = [...this.esperas.values()];
    this.esperas.clear();
    for (const e of abertas) e.falhar(new Error("Cálculo das polares encerrado."));
  }

  private base(): string {
    return new URL(import.meta.env.BASE_URL, location.origin).href;
  }

  private enviar(p: PedidoPolares) {
    this.worker?.postMessage(p);
  }

  private pedir(p: Omit<Extract<PedidoPolares, { tipo: "polar" }>, "id"> | Omit<Extract<PedidoPolares, { tipo: "varrer" }>, "id">, espera: Espera): number {
    if (!this.worker) {
      this.worker = new Worker(new URL("./polaresWorker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<RespostaPolares>) => {
        const r = e.data;
        const alvo = this.esperas.get(r.id);
        if (r.tipo !== "lote") this.esperas.delete(r.id);
        if (r.tipo === "erro") alvo?.falhar(r.semPesos ? new PesosAusentes(r.mensagem) : new Error(r.mensagem));
        else alvo?.receber(r);
      };
      this.worker.onerror = () => this.encerrar();
    }
    const id = this.proximo++;
    this.esperas.set(id, espera);
    this.enviar({ ...p, id });
    return id;
  }
}
