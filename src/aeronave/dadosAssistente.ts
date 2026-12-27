// Aeronave — o que o Assistente de aeronave deixa guardado no grupo (docs/funcional/aerofolios.md §9.2), para os números
// acompanharem as edições e o assistente reabrir preenchido. Puro (sem DOM nem kernel). Arquivo mexido à mão ou de outra
// versão: o que não serve é ignorado, sem derrubar o painel.

import {
  CAMPOS_ASSISTENTE, centroDeMassa, type CampoAssistente, type CondicaoAssistente, type EntradasAssistente, type MassaPontual,
} from "./assistente";

export interface DadosAssistente {
  /** os campos da janela como foram calculados */
  campos: Partial<Record<CampoAssistente, number>>;
  condicao: CondicaoAssistente;
  /** de onde veio o Cl máximo: perfil da raiz da asa e Reynolds da polar */
  polar: { perfil: string; re: number };
  /** massas pontuais informadas (kg, x em mm), editadas no painel */
  massas: MassaPontual[];
}

const CONDICAO = ["massa", "vCruzeiro", "vEstol", "altitude", "temperatura", "oswald", "eta", "margemAlvo", "clMaxPerfil"] as const;
const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** null = o grupo não tem assistente (ou o que está gravado não serve). */
export function lerDadosAssistente(v: unknown): DadosAssistente | null {
  const d = v as Partial<DadosAssistente> | undefined;
  if (!d || typeof d !== "object" || !d.condicao || CONDICAO.some((k) => !numero(d.condicao![k]))) return null;
  const campos: Partial<Record<CampoAssistente, number>> = {};
  for (const k of Object.keys(CAMPOS_ASSISTENTE) as CampoAssistente[]) if (numero(d.campos?.[k])) campos[k] = d.campos![k]!;
  const massas = (Array.isArray(d.massas) ? d.massas : [])
    .filter((m) => m && numero(m.massa) && numero(m.x))
    .map((m) => ({
      nome: typeof m.nome === "string" ? m.nome : "", massa: m.massa, x: m.x,
      ...(typeof m.estimativa === "string" && m.estimativa ? { estimativa: m.estimativa } : {}),
    }));
  const polar = { perfil: typeof d.polar?.perfil === "string" ? d.polar.perfil : "", re: numero(d.polar?.re) ? d.polar!.re : 0 };
  return { campos, condicao: d.condicao, polar, massas };
}

export function camposDe(e: EntradasAssistente): DadosAssistente["campos"] {
  const r: DadosAssistente["campos"] = {};
  for (const k of Object.keys(CAMPOS_ASSISTENTE) as CampoAssistente[]) if (numero(e[k])) r[k] = e[k]!;
  return r;
}

/** Centro de massa das massas informadas, no formato de `analisar`; `undefined` = ainda não há. */
export function cgDasMassas(massas: readonly MassaPontual[]): { x: number; massa: number } | undefined {
  const c = centroDeMassa(massas.filter((m) => m.massa > 0));
  return c ? { x: c.x, massa: c.massa } : undefined;
}
