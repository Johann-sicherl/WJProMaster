// Aerofólios — Worker das polares: lê os pesos no primeiro pedido, calcula a polar de um perfil e a varredura de
// muitos (coordenadas lidas aqui, pelo id do catálogo). Uso pela tela: src/aerofolios/polaresCliente.ts.

import { lerPerfilGuardado } from "./armazenamento";
import type { Rede } from "./neuralfoil";
import { perfilNaca } from "./perfil";
import { carregarPesos, PesosAusentes } from "./pesosPolares";
import { calcularPolar, varrerPerfis, type CondicaoPolar, type LadosPerfil, type PolarCalculada, type ResultadoVarredura } from "./polar";

export type PedidoPolares =
  | { tipo: "polar"; id: number; base: string; perfil: LadosPerfil & { nome: string }; condicao: CondicaoPolar }
  | { tipo: "varrer"; id: number; base: string; perfis: string[]; condicao: CondicaoPolar; lote?: number }
  | { tipo: "cancelar"; id: number };

export type RespostaPolares =
  | ({ tipo: "polar"; id: number } & PolarCalculada)
  | { tipo: "lote"; id: number; resultados: ResultadoVarredura[]; feitos: number; total: number }
  | { tipo: "fim"; id: number; completa: boolean }
  | { tipo: "erro"; id: number; semPesos: boolean; mensagem: string };

const enviar = (r: RespostaPolares) => postMessage(r);
const cancelados = new Set<number>();
const varrendo = new Set<number>();

let pesos: Promise<Rede> | null = null;
function rede(base: string): Promise<Rede> {
  // falhou (sem internet): o próximo pedido tenta de novo
  return (pesos ??= carregarPesos(base).catch((e) => {
    pesos = null;
    throw e;
  }));
}

async function atender(p: Exclude<PedidoPolares, { tipo: "cancelar" }>) {
  const r = await rede(p.base);
  if (p.tipo === "polar") return enviar({ tipo: "polar", id: p.id, ...calcularPolar(r, p.perfil, p.condicao) });
  const itens = p.perfis.map((id) => ({ id, perfil: () => (id.startsWith("naca:") ? perfilNaca(id.slice(5)) : lerPerfilGuardado(id)) }));
  const completa = await varrerPerfis(r, itens, {
    ...p.condicao,
    lote: p.lote,
    cancelado: () => cancelados.has(p.id),
    aoLote: (resultados, feitos, total) => enviar({ tipo: "lote", id: p.id, resultados, feitos, total }),
    ceder: () => new Promise((f) => setTimeout(f)),
  });
  enviar({ tipo: "fim", id: p.id, completa });
}

onmessage = async (e: MessageEvent<PedidoPolares>) => {
  const p = e.data;
  if (p.tipo === "cancelar") {
    if (varrendo.has(p.id)) cancelados.add(p.id);
    return;
  }
  if (p.tipo === "varrer") varrendo.add(p.id);
  try {
    await atender(p);
  } catch (err) {
    enviar({ tipo: "erro", id: p.id, semPesos: err instanceof PesosAusentes, mensagem: (err as Error)?.message ?? String(err) });
  } finally {
    varrendo.delete(p.id);
    cancelados.delete(p.id);
  }
};
