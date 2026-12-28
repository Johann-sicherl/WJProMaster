// Regras de proporção da Estrutura (docs/funcional/estrutura-aeronave.md §5) e conferência dos campos. Puro.
// Disposição por proporção: não é cálculo estrutural. Quase todos os valores são escolha nossa, a ensaiar.

import { MAQUINAS, type Maquina } from "../../slicer/perfis";
import type { EstruturaDaParte, FeatureEstrutura, JuntaEstrutura, Marca, TipoEstrutura, TuboEstrutura } from "./tipos";

/** Motivo para recusar uma parte. `oferecerCasca`: neste tipo não cabe, mas a casca pode caber. */
export class ErroEstrutura extends Error {
  constructor(mensagem: string, readonly oferecerCasca = false) { super(mensagem); }
}

export const REGRAS = {
  filete: 0.45,
  /** mm por lado, entre a luva e a parte seguinte */
  folga: 0.2,
  passo: 80,
  /** altura da caverna, do reforçador e da faixa de nervura na fuselagem (mm) */
  altura: 5,
  /** na asa, a caverna tem no máximo esta fração da corda da ponta */
  alturaNaCorda: 0.03,
  /** comprimento da rampa ÷ altura: imprime em pé sem suporte (com 1 justo, a pele que afina passa de 45°) */
  rampa: 1.4,
  /** alma da caverna na fuselagem (mm); na asa, a da nervura */
  caverna: 1.8,
  reforcador: { quantos: 8, espessura: 1.2 },
  /** almas ao longo da asa semimonocoque: % da corda e altura a partir da parede (mm) */
  almas: { cordas: [15, 60], altura: 2.5 },
  tubo: { corda: 30, folga: 0.1, diametros: [4, 6, 8, 10, 12] },
  /**
   * Luva entre partes, da asa e da fuselagem: quanto entra na parte seguinte, quanto fica colada na de trás e a parede
   * (mm). O único lugar destes valores. `inclinacao`: na fuselagem, quanto a pele pode andar por mm de eixo no corte;
   * somada à rampa, dá o limite de 47° da impressão.
   */
  luva: { comprimento: 12, base: 12, espessura: 0.9, inclinacao: 0.35 },
  /** do corte à raiz, à ponta, à quebra de painel e à caverna: luva + isto (mm) */
  longeDoCorte: 5,
  /** quanto fica livre da altura da impressora e de cada lado da mesa, no total (mm) */
  margem: 10,
  trelica: {
    /** losango: comprimento e altura entre nós, e largura da barra (mm) */
    comprimento: 40, altura: 36, barra: 3,
    /** nervura da asa e parede da fuselagem (mm) */
    nervura: 1.2, parede: 3,
    /** quadros inteiros: na 1ª ponta e nas outras pontas de cada parte da fuselagem; nas duas pontas da asa (mm) */
    quadroPrimeiro: 12, quadro: 4, quadroAsa: 2,
    /** a janela pega esta fração da altura (ou largura) da fuselagem para cada lado do meio */
    janela: 0.36,
    /** % da corda: bordo de ataque com casca e tira na fuga */
    ataque: 12, fuga: 90,
  },
} as const;

export const NOMES_TIPO: Record<TipoEstrutura, string> = { casca: "Casca com reforço", semimonocoque: "Semimonocoque", trelica: "Treliça para filme" };
export const mm = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mm`;

export const tuboPadrao = (id: number, diametro: number): TuboEstrutura => ({ id, diametro, folga: REGRAS.tubo.folga, corda: REGRAS.tubo.corda, ate: 100 });
/** Junta de fábrica: o tubo da §10.11. */
export const juntaPadrao = (): JuntaEstrutura => ({ tubo: { ...tuboPadrao(1, 8), ate: 60 } });
export const estruturaDaPartePadrao = (parte: string): EstruturaDaParte => ({ parte, itens: [], cortes: [], tubos: [], aberturas: [] });

/** Campos de fábrica do recurso, sem o grupo. */
export const estruturaNeutra = (): Omit<FeatureEstrutura, "id" | "nome" | "suprimida" | "tipo" | "aeronave"> =>
  ({ tipoEstrutura: "casca", impressora: MAQUINAS[0].id, filete: REGRAS.filete, paredes: 1, folga: REGRAS.folga, partes: [] });

/** Acerta o recurso lido do arquivo: o que falta ou veio torto ganha o neutro; medida errada fica, e o motor a recusa. */
export function lerEstrutura(f: FeatureEstrutura) {
  const objetos = <T extends object>(v: T[]): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  const numerar = <T extends { id: number }>(l: T[]) => {
    const usados = new Set<number>();
    let id = Math.max(0, ...l.map((x) => (Number.isFinite(x.id) ? x.id : 0)));
    for (const x of l) { if (!Number.isFinite(x.id) || usados.has(x.id)) x.id = ++id; usados.add(x.id); }
    return l;
  };
  const n = estruturaNeutra();
  if (typeof f.aeronave !== "string") f.aeronave = "";
  if (!(f.tipoEstrutura in NOMES_TIPO)) f.tipoEstrutura = n.tipoEstrutura;
  if (typeof f.impressora !== "string") f.impressora = n.impressora;
  for (const k of ["filete", "folga"] as const) if (typeof f[k] !== "number") f[k] = n[k];
  if (typeof f.paredes !== "number") f.paredes = n.paredes;
  for (const k of ["massaTotal", "fatorCarga"] as const) if (k in f && typeof f[k] !== "number") delete f[k];
  if ("junta" in f) {
    if (!f.junta || typeof f.junta !== "object" || Array.isArray(f.junta)) delete f.junta;
    else {
      const j = f.junta, t = juntaPadrao().tubo, lido = j.tubo && typeof j.tubo === "object" ? j.tubo : t;
      j.tubo = t;
      for (const k of ["diametro", "folga", "corda", "ate"] as const) if (typeof lido[k] === "number") t[k] = lido[k];
      if ("cordaDoParafuso" in j && typeof j.cordaDoParafuso !== "number") delete j.cordaDoParafuso;
    }
  }
  f.partes = objetos(f.partes).filter((p) => typeof p.parte === "string");
  for (const p of f.partes) {
    if ("tipoEstrutura" in p && !(p.tipoEstrutura! in NOMES_TIPO)) delete p.tipoEstrutura;
    for (const k of ["passo", "altura"] as const) if (k in p && typeof p[k] !== "number") delete p[k];
    p.itens = objetos(p.itens).filter((i) => typeof i.id === "string");
    for (const k of ["cortes", "tubos", "aberturas"] as const) numerar((p[k] = objetos(p[k] as never[])) as { id: number }[]);
    if (!("amparos" in p)) continue;
    const l = objetos(p.amparos!).filter((a) => typeof a.componente === "string" && a.componente);
    for (const a of l) {
      if (a.lado !== 1 && a.lado !== -1) delete a.lado;
      for (const k of ["folga", "parede", "furo"] as const) if (k in a && typeof a[k] !== "number") delete a[k];
      if (!["casca", "caverna", "nervura", "longarina"].includes(a.ligar!)) delete a.ligar;
      if (!["parafuso", "inserto", "cinta"].includes(a.fixacao!)) delete a.fixacao;
      if ("inserto" in a && !(typeof a.inserto?.diametro === "number" && typeof a.inserto.profundidade === "number")) delete a.inserto;
      if ("suprimido" in a) a.suprimido = a.suprimido === true;
    }
    if (l.length) p.amparos = l; else delete p.amparos;
  }
}

/** Impressora do WJSlicer3D. Desconhecida é recusada: trocar calado pela primeira daria partes grandes demais. */
export function impressora(id: string): Maquina {
  const m = MAQUINAS.find((x) => x.id === id);
  if (!m) throw new ErroEstrutura(`Impressora "${id}" desconhecida. Escolha ${MAQUINAS.map((x) => x.modelo).join(" ou ")}.`);
  return m;
}

/** Mesa e altura que uma parte pode ocupar (mm). */
export function espacoUtil(m: Pick<Maquina, "mesa" | "alturaMax">): { mesa: [number, number]; altura: number } {
  return { mesa: [m.mesa[0] - REGRAS.margem, m.mesa[1] - REGRAS.margem], altura: m.alturaMax - REGRAS.margem };
}

/** Marca → mm no eixo da parte, que vai de `de` a `ate`. */
export const posicaoDaMarca = (m: Marca, de: number, ate: number) => de + (m.modo === "fracao" ? m.valor * (ate - de) : m.valor);

const entre = (v: number, a: number, b: number) => Number.isFinite(v) && v >= a && v <= b;

/** Primeiro campo errado da estrutura toda, em texto para o usuário; null = pode. */
export function erroDaEstrutura(e: Omit<FeatureEstrutura, "id" | "nome" | "suprimida" | "tipo" | "aeronave">): string | null {
  if (!MAQUINAS.some((x) => x.id === e.impressora)) return `Impressora "${e.impressora}" desconhecida. Escolha ${MAQUINAS.map((x) => x.modelo).join(" ou ")}.`;
  if (!entre(e.filete, 0.2, 1.2)) return "A largura do filete vai de 0,2 a 1,2 mm.";
  if (![1, 2, 3].includes(e.paredes)) return "A parede tem 1, 2 ou 3 filetes.";
  if (!entre(e.folga, 0, 1)) return "A folga do encaixe vai de 0 a 1 mm por lado.";
  return e.junta ? erroDaJunta(e.junta) : null;
}

function erroDoTubo(t: TuboEstrutura, n: string): string | null {
  if (!entre(t.diametro, 1, 100)) return `${n}: o diâmetro vai de 1 a 100 mm.`;
  if (!entre(t.folga, 0, 1)) return `${n}: a folga vai de 0 a 1 mm por lado.`;
  if (!entre(t.corda, 5, 90)) return `${n}: a posição vai de 5 a 90 % da corda.`;
  return entre(t.ate, 1, 100) ? null : `${n}: o alcance vai de 1 a 100 % da meia envergadura.`;
}

/** O mesmo para os campos da junta. */
export function erroDaJunta(j: JuntaEstrutura): string | null {
  return erroDoTubo(j.tubo, "Tubo da junta") ?? (j.cordaDoParafuso === undefined || entre(j.cordaDoParafuso, 5, 90) ? null : "O parafuso da junta vai de 5 a 90 % da corda.");
}

/** O mesmo para os campos de uma parte. */
export function erroDaParte(p: EstruturaDaParte): string | null {
  if (p.passo !== undefined && !entre(p.passo, 15, 1000)) return "O passo vai de 15 a 1.000 mm.";
  if (p.altura !== undefined && !entre(p.altura, 0.5, 100)) return "A altura dos reforços vai de 0,5 a 100 mm.";
  for (const t of p.tubos) {
    const erro = erroDoTubo(t, `Tubo ${t.id}`);
    if (erro) return erro;
  }
  for (const i of p.itens) {
    if (i.espessura !== undefined && !entre(i.espessura, 0.2, 20)) return `${i.id}: a espessura vai de 0,2 a 20 mm.`;
    if (i.em && !Number.isFinite(i.em.valor)) return `${i.id}: a posição está sem número.`;
  }
  return p.cortes.some((c) => !Number.isFinite(c.valor)) ? "Há um corte com a posição sem número." : null;
}
