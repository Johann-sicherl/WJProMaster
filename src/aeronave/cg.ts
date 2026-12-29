// Centro de gravidade da aeronave e a conta inversa (docs/funcional/aeronave.md, "CG1"). Puro, sem DOM nem kernel.
// A soma é a `somarMassas` dos componentes. Frente = X menor. Centro de pressão e ponto neutro: `cp.ts`.

import { PARADO, somarMassas } from "../componentes/lugar";
import type { V3 } from "../componentes/tipos";
import type { ItemDeMassa, OrigemDaMassa } from "./massas";

const NOMES_ORIGEM: Record<OrigemDaMassa, string> = { estrutura: "Estrutura", casca: "Casca", componente: "Componentes", tubo: "Tubos", lastro: "Lastro", digitada: "Massas digitadas" };
const br = (v: number, casas = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });

export interface ResultadoCg {
  /** g, só do que tem massa e lugar; null = nada entrou (nunca zero) */
  massa: number | null;
  /** mm, na aeronave */
  centro: V3 | null;
  /** false = há `faltantes`: massa e centro são só do que entrou */
  completo: boolean;
  /** alguma massa é calculada ou estimada: mostrar "≈" */
  aprox: boolean;
  /** fora da conta, cada um com `motivo` */
  faltantes: ItemDeMassa[];
  /** g por origem, só do que entrou, na ordem da tabela */
  porOrigem: { origem: OrigemDaMassa; nome: string; massa: number }[];
  /** "Incompleto: …"; ausente quando completo */
  aviso?: string;
}

const entra = (i: ItemDeMassa): i is ItemDeMassa & { massa: number; centro: V3 } => i.massa !== null && i.centro !== null;

export function calcularCg(itens: readonly ItemDeMassa[]): ResultadoCg {
  const dentro = itens.filter(entra), faltantes = itens.filter((i) => !entra(i));
  const r = somarMassas(dentro.map((i) => ({ unidade: { id: i.chave, lado: i.lado, lugar: PARADO }, massa: { massa: i.massa, aprox: i.aprox }, centro: i.centro })));
  const porOrigem = (Object.keys(NOMES_ORIGEM) as OrigemDaMassa[]).flatMap((origem) => {
    const l = dentro.filter((i) => i.origem === origem);
    return l.length ? [{ origem, nome: NOMES_ORIGEM[origem], massa: l.reduce((s, i) => s + i.massa, 0) }] : [];
  });
  const n = faltantes.length;
  return {
    massa: r.massa, centro: r.centro, completo: !n && r.massa !== null, aprox: r.aprox, faltantes, porOrigem,
    ...(n ? { aviso: `Incompleto: ${n === 1 ? "1 item sem massa ou sem lugar ficou" : `${n} itens sem massa ou sem lugar ficaram`} fora da conta.` }
      : r.massa === null ? { aviso: "Nenhuma massa informada." } : {}),
  };
}

// ---------- inverso ----------

/** `cg` = o conjunto depois do ajuste, com os mesmos faltantes: incompleto, o ajuste também só vale para o que entrou. */
export type ResultadoMover = { ok: false; motivo: string } | { ok: true; /** mm em X da aeronave; negativo = para a frente */ deslocamento: number; /** g movidos */ massa: number; cg: ResultadoCg };
export type ResultadoLastro = { ok: false; motivo: string } | { ok: true; /** g; 0 = já está no lugar */ massa: number; cg: ResultadoCg };

/** O que impede qualquer ajuste, ou o conjunto de agora. */
function partida(itens: readonly ItemDeMassa[], xDesejado: number): string | { massa: number; centro: V3 } {
  if (!Number.isFinite(xDesejado)) return "Informe o CG desejado, em mm.";
  const { massa, centro } = calcularCg(itens);
  return massa === null || !centro ? "Nenhuma massa informada: não há CG para ajustar." : { massa, centro };
}

/** A partir de 1 µm vale como estar no lugar: abaixo disso é ruído de conta. */
const JUNTO = 1e-3;

/**
 * Quanto mover em X o item `chave`, ou vários juntos (a bateria e o que está montado nela), para o CG ir a `xDesejado`.
 * `limites`: até onde os itens podem andar, em mm de deslocamento (−40 = 40 mm para a frente); fora deles é recusado.
 */
export function moverParaCg(itens: readonly ItemDeMassa[], chave: string | readonly string[], xDesejado: number, limites: { min?: number; max?: number } = {}): ResultadoMover {
  const p = partida(itens, xDesejado);
  if (typeof p === "string") return { ok: false, motivo: p };
  const chaves = new Set(typeof chave === "string" ? [chave] : chave), escolhidos = itens.filter((i) => chaves.has(i.chave));
  if (!escolhidos.length || [...chaves].some((c) => !escolhidos.some((i) => i.chave === c))) return { ok: false, motivo: "O item a mover não está na lista de massas." };
  const falta = escolhidos.find((i) => !entra(i));
  if (falta) return { ok: false, motivo: `${falta.nome} não pode ser movido na conta. ${falta.motivo ?? ""}`.trim() };
  const massa = escolhidos.reduce((s, i) => s + i.massa!, 0), distancia = xDesejado - p.centro[0];
  const deslocamento = Math.abs(distancia) < JUNTO ? 0 : (p.massa * distancia) / massa;
  const { min = -Infinity, max = Infinity } = limites;
  if (!(min <= 0 && max >= 0)) return { ok: false, motivo: "Os limites do movimento precisam conter a posição de agora." };
  if (deslocamento < min - JUNTO || deslocamento > max + JUNTO) {
    const ate = deslocamento < 0 ? min : max;
    return { ok: false, motivo: `Precisaria andar ${br(Math.abs(deslocamento))} mm para ${deslocamento < 0 ? "a frente" : "trás"}, e só há ${br(Math.abs(ate))} mm. Até lá o CG chega a x = ${br(p.centro[0] + (massa * ate) / p.massa)} mm.` };
  }
  const cg = calcularCg(itens.map((i) => (chaves.has(i.chave) && i.centro ? { ...i, centro: [i.centro[0] + deslocamento, i.centro[1], i.centro[2]] } : i)));
  return { ok: true, deslocamento, massa, cg };
}

/** Quantos gramas pôr em `ponto` para o CG ir a `xDesejado`. `maximo` (g) = o que cabe ali. O lastro novo se soma ao que já houver na lista. */
export function lastroParaCg(itens: readonly ItemDeMassa[], ponto: V3, xDesejado: number, maximo = Infinity): ResultadoLastro {
  const p = partida(itens, xDesejado);
  if (typeof p === "string") return { ok: false, motivo: p };
  if (!ponto.every(Number.isFinite)) return { ok: false, motivo: "Informe o ponto do lastro, em mm." };
  const falta = xDesejado - p.centro[0], braco = ponto[0] - xDesejado;
  if (Math.abs(falta) < JUNTO) return { ok: true, massa: 0, cg: calcularCg(itens) };
  const lado = falta < 0 ? "à frente" : "atrás";
  // no próprio CG desejado, ou do lado errado, nenhuma massa positiva chega lá
  if (Math.abs(braco) < JUNTO || falta * braco < 0) return { ok: false, motivo: `Lastro em x = ${br(ponto[0])} mm não leva o CG de ${br(p.centro[0])} a ${br(xDesejado)} mm: o ponto precisa ficar ${lado} do CG desejado.` };
  const massa = (p.massa * falta) / braco;
  if (massa > maximo) return { ok: false, motivo: `Seriam ${br(massa)} g de lastro, e o limite é ${br(maximo)} g. Com ele o CG chega a x = ${br((p.massa * p.centro[0] + maximo * ponto[0]) / (p.massa + maximo))} mm.` };
  const novo: ItemDeMassa = { chave: "lastro:novo", origem: "lastro", nome: "Lastro", lado: "original", massa, centro: ponto, aprox: false };
  return { ok: true, massa, cg: calcularCg([...itens, novo]) };
}
