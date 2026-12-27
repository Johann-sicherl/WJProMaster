// Aeronave — lado da tela da conferência pela malha (sem DOM): guarda o que já calculou e não repete pedido igual.

import type { ComparacaoMalha, CondicaoAssistente } from "./assistente";
import type { PedidoConferencia, RespostaConferencia } from "./conferenciaWorker";
import type { Parte } from "./modelos";

type Resultado = ComparacaoMalha | { erro: string };

const feitos = new Map<string, Resultado>();
const andando = new Map<string, Promise<Resultado>>();
let worker: Worker | null = null;
let proximo = 1;
const esperas = new Map<number, (r: Resultado) => void>();

/** Só as superfícies que a malha usa e a condição: outra mudança não pede conta nova. */
export const chaveDaConferencia = (partes: readonly Parte[], c: CondicaoAssistente) =>
  JSON.stringify([partes.filter((p) => p.tipo === "asa").map((p) => ({ ...p, id: undefined, nome: undefined })), c]);

/** O que já se sabe desta conta, sem pedir nada. */
export const conferenciaPronta = (chave: string): Resultado | undefined => feitos.get(chave);

export function conferirEmWorker(partes: readonly Parte[], condicao: CondicaoAssistente): Promise<Resultado> {
  const chave = chaveDaConferencia(partes, condicao);
  const pronto = feitos.get(chave);
  if (pronto) return Promise.resolve(pronto);
  let p = andando.get(chave);
  if (p) return p;
  p = new Promise<Resultado>((ok) => {
    if (!worker) {
      worker = new Worker(new URL("./conferenciaWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<RespostaConferencia>) => {
        const r = e.data;
        esperas.get(r.id)?.("comparacao" in r ? r.comparacao : { erro: r.erro });
        esperas.delete(r.id);
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = null;
        for (const f of esperas.values()) f({ erro: "A conta da malha de vórtices parou sem resposta." });
        esperas.clear();
      };
    }
    const id = proximo++;
    esperas.set(id, ok);
    worker.postMessage({ id, partes: [...partes], condicao } satisfies PedidoConferencia);
  }).then((r) => {
    andando.delete(chave);
    // poucas versões bastam: desfazer e refazer voltam na hora. A recusa também fica, para a tela não pedir em laço
    if (feitos.size > 20) feitos.delete(feitos.keys().next().value!);
    feitos.set(chave, r);
    return r;
  });
  andando.set(chave, p);
  return p;
}
