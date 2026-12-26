// Aerofólios — Worker das polares: lê os pesos no primeiro pedido, calcula a polar de um perfil e a varredura de
// muitos (coordenadas lidas aqui, pelo id do catálogo) e a escolha pela missão, com guarda no aparelho. Uso pela tela: src/aerofolios/polaresCliente.ts.

import { lerFormas, lerPerfilGuardado, lojaDasPolares } from "./armazenamento";
import { GuardaPolares } from "./guardaPolares";
import type { Rede } from "./neuralfoil";
import { perfilNaca } from "./perfil";
import { carregarPesos, PesosAusentes } from "./pesosPolares";
import { calcularPolar, varrerPerfis, type CondicaoPolar, type LadosPerfil, type PolarCalculada, type ResultadoVarredura } from "./polar";
import { varrerMissao, type AndamentoMissao, type EntradaMissao, type ResultadoMissao } from "./varreduraMissao";

export type PedidoPolares =
  | { tipo: "polar"; id: number; base: string; perfil: LadosPerfil & { nome: string }; condicao: CondicaoPolar }
  | { tipo: "varrer"; id: number; base: string; perfis: string[]; condicao: CondicaoPolar; lote?: number }
  | { tipo: "missao"; id: number; base: string; entrada: EntradaMissao }
  | { tipo: "cancelar"; id: number };

export type RespostaPolares =
  | ({ tipo: "polar"; id: number } & PolarCalculada)
  | { tipo: "lote"; id: number; resultados: ResultadoVarredura[]; feitos: number; total: number }
  | ({ tipo: "andamento"; id: number } & AndamentoMissao)
  | ({ tipo: "missao"; id: number } & ResultadoMissao)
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

const lerPerfil = async (id: string): Promise<LadosPerfil | null> => (id.startsWith("naca:") ? perfilNaca(id.slice(5)) : lerPerfilGuardado(id));
const ceder = () => new Promise<void>((f) => setTimeout(f));

let guarda: GuardaPolares | null = null;
/** só uma missão por vez: a nova cancela a anterior */
let missaoAtual: { id: number; aborto: AbortController } | null = null;

async function atenderMissao({ id, base, entrada }: Extract<PedidoPolares, { tipo: "missao" }>) {
  missaoAtual?.aborto.abort();
  const aborto = new AbortController();
  missaoAtual = { id, aborto };
  try {
    const fontes = {
      guarda: (guarda ??= new GuardaPolares(lojaDasPolares)),
      // aparelho sem armazenamento: não há importados, e os NACA seguem
      formas: (ids: string[]) => (ids.length ? lerFormas(ids).catch(() => new Map<string, string>()) : Promise.resolve(new Map<string, string>())),
      perfil: lerPerfil,
      varredor: () => rede(base).then((r) => varrerPerfis.bind(null, r)),
    };
    const r = await varrerMissao(entrada, fontes, { sinal: aborto.signal, ceder, aoAndar: (a) => enviar({ tipo: "andamento", id, ...a }) });
    enviar({ tipo: "missao", id, ...r });
  } finally {
    if (missaoAtual.id === id) missaoAtual = null;
  }
}

async function atender(p: Exclude<PedidoPolares, { tipo: "cancelar" }>) {
  if (p.tipo === "missao") return atenderMissao(p);
  const r = await rede(p.base);
  if (p.tipo === "polar") return enviar({ tipo: "polar", id: p.id, ...calcularPolar(r, p.perfil, p.condicao) });
  const itens = p.perfis.map((id) => ({ id, perfil: () => lerPerfil(id) }));
  const completa = await varrerPerfis(r, itens, {
    ...p.condicao,
    lote: p.lote,
    cancelado: () => cancelados.has(p.id),
    aoLote: (resultados, feitos, total) => enviar({ tipo: "lote", id: p.id, resultados, feitos, total }),
    ceder,
  });
  enviar({ tipo: "fim", id: p.id, completa });
}

onmessage = async (e: MessageEvent<PedidoPolares>) => {
  const p = e.data;
  if (p.tipo === "cancelar") {
    if (varrendo.has(p.id)) cancelados.add(p.id);
    if (missaoAtual?.id === p.id) missaoAtual.aborto.abort();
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
