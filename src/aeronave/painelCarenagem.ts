// Contas puras do painel da Carenagem (src/ui/painelCarenagem.ts): o que dá para saber sem o kernel e os textos.
// A validação oficial é a do motor (src/kernel/carenagem.ts e src/aeronave/carenagem.ts): aqui só entram as recusas
// que ele tem e que se leem direto dos dados das partes.

import type { Feature, FeatureAsa } from "../model";
import type { FeatureCarenagem, FeatureFuselagem } from "./tipos";

export interface Impedimento {
  /** "asa", "fuselagem" ou "raio" */
  campo: "asa" | "fuselagem" | "raio";
  texto: string;
}

export const asasDe = (partes: Feature[]) => partes.filter((f): f is FeatureAsa => f.tipo === "asa");
export const fuselagensDe = (partes: Feature[]) => partes.filter((f): f is FeatureFuselagem => f.tipo === "fuselagem");

/** `[id, nome]` para a caixa de seleção; escolha vazia ou que sumiu ganha a linha "Escolha…" no alto. */
export function opcoesDeParte(partes: Feature[], escolhida: string, qual: "asa" | "fuselagem"): [string, string][] {
  const l = partes.map((f): [string, string] => [f.id, f.suprimida ? `${f.nome} (suprimida)` : f.nome]);
  return partes.some((f) => f.id === escolhida) ? l : [["", partes.length ? `Escolha a ${qual}…` : `Nenhuma ${qual} na aeronave`], ...l];
}

/** O que impede a carenagem de sair, na ordem dos campos. Lista vazia não garante: o motor ainda confere o encaixe. */
export function impedimentos(c: Pick<FeatureCarenagem, "asa" | "fuselagem" | "automatica" | "raio">, partes: Feature[]): Impedimento[] {
  const out: Impedimento[] = [];
  const falta = (campo: "asa" | "fuselagem", lista: Feature[]) => {
    const p = lista.find((f) => f.id === c[campo]);
    if (!lista.length) out.push({ campo, texto: `A aeronave ainda não tem ${campo}. Crie uma antes.` });
    else if (!p) out.push({ campo, texto: `Falta escolher a ${campo}.` });
    else if (p.suprimida) out.push({ campo, texto: `${p.nome} está suprimida. A carenagem volta junto com ela.` });
    return p;
  };
  const asa = falta("asa", asasDe(partes)) as FeatureAsa | undefined;
  // asa guiada por curvas: as estações saem das curvas, só o kernel sabe quantas são
  const porCurvas = !!asa?.guiada && !!(asa.curvaAtaque || asa.curvaFuga || asa.curvaDiedro);
  if (asa && !porCurvas && asa.transicao === "suave" && asa.estacoes.length > 2) {
    out.push({ campo: "asa", texto: "A carenagem ainda não funciona com asa de transição suave e três ou mais estações. Use a transição regrada na asa." });
  }
  const fus = falta("fuselagem", fuselagensDe(partes)) as FeatureFuselagem | undefined;
  if (fus?.modo === "extrusao") {
    out.push({ campo: "fuselagem", texto: "A carenagem ainda não funciona com fuselagem por extrusão. Use a fuselagem por seções ou por revolução." });
  }
  if (!c.automatica && !(c.raio > 0)) out.push({ campo: "raio", texto: "O raio precisa ser maior que zero." });
  return out;
}

/** Aviso do motor sem o "Carenagem: " da frente, que o painel já diz no título. */
export function semPrefixo(aviso: string): string {
  const t = aviso.replace(/^Carenagem:\s*/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const mm = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export const textoUsado = (usado?: { raio: number; cauda: number }) =>
  usado ? `Em uso: raio ${mm(usado.raio)} mm e cauda ${mm(usado.cauda)} mm.` : "O raio e a cauda usados aparecem quando a carenagem for gerada.";
