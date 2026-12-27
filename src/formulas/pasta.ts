// Pasta de trabalho do WJPlan (.wjpl) e o cálculo das células.
// Cálculo sob demanda com memória: cada célula é calculada quando alguém pede o valor dela
// (a grade pede só as visíveis); uma alteração limpa a memória. Referência circular → #CICLO!.

import { Avaliador, type ContextoComDimensao } from "./avaliar";
import { lerData, lerNumeroBR } from "./conversao";
import { analisar } from "./sintaxe";
import { erro, type Escalar, type No } from "./tipos";

export type TipoFormato = "geral" | "numero" | "moeda" | "porcentagem" | "data" | "hora" | "dataHora" | "cientifico" | "texto";

export interface Formato {
  tipo?: TipoFormato;
  casas?: number;
  milhar?: boolean;
  negrito?: boolean;
  italico?: boolean;
  sublinhado?: boolean;
  riscado?: boolean;
  cor?: string;
  fundo?: string;
  alinhar?: "esquerda" | "centro" | "direita";
  quebrar?: boolean;
  borda?: boolean;
  tamanho?: number;
}

export interface Celula {
  /** O que o usuário digitou ("=SOMA(A1:A3)", "12,5", "texto"). */
  e: string;
  f?: Formato;
}

export interface Folha {
  nome: string;
  /** Chave "lin,col" (a partir de 0). */
  celulas: Record<string, Celula>;
  larguras?: Record<number, number>;
  alturas?: Record<number, number>;
  /** Painéis congelados: linhas/colunas fixas no topo/à esquerda. */
  congelar?: { lin: number; col: number };
}

export interface Pasta {
  formato: "wjpl";
  versao: 1;
  nome: string;
  folhas: Folha[];
  ativa: number;
  /** Nomes definidos: nome → fórmula ("=Dados!$A$1:$A$10" ou "=0,18"). */
  nomes?: Record<string, string>;
}

export const chave = (lin: number, col: number) => `${lin},${col}`;

export function pastaVazia(nome = "Pasta1"): Pasta {
  return { formato: "wjpl", versao: 1, nome, folhas: [{ nome: "Planilha1", celulas: {} }], ativa: 0 };
}

export function validarPasta(d: unknown): Pasta {
  const p = d as Pasta;
  if (!p || p.formato !== "wjpl" || !Array.isArray(p.folhas) || !p.folhas.length) throw new Error("Arquivo não é uma pasta do WJPlan (.wjpl).");
  for (const f of p.folhas) f.celulas ??= {};
  p.ativa = Math.min(Math.max(0, p.ativa ?? 0), p.folhas.length - 1);
  return p;
}

/** O que a entrada digitada vale (sem calcular fórmulas) e o formato que ela sugere. */
export function interpretarEntrada(e: string): { valor: Escalar; formato?: TipoFormato } {
  if (e === "") return { valor: null };
  if (e.startsWith("'")) return { valor: e.slice(1), formato: "texto" };
  const u = e.trim().toUpperCase();
  if (u === "VERDADEIRO" || u === "TRUE") return { valor: true };
  if (u === "FALSO" || u === "FALSE") return { valor: false };
  const t = e.trim();
  const n = lerNumeroBR(t);
  if (n !== null) return { valor: n, formato: t.endsWith("%") ? "porcentagem" : /^R\$/.test(t) ? "moeda" : undefined };
  const d = lerData(t);
  if (d !== null) return { valor: d, formato: t.includes("/") ? (t.includes(":") ? "dataHora" : "data") : "hora" };
  return { valor: e };
}

/** Célula com fórmula à espera do valor. */
interface Alvo {
  k: string;
  folha: string;
  e: string;
}

/** Quantas células uma pode puxar por dentro da outra antes de o cálculo recomeçar pela mais funda. */
const LIMITE_FUNDO = 256;
/** Sinal interno: a célula do topo de `caminho` tem de ser calculada antes. */
const ADIAR = { adiar: true };
/** A pilha do navegador acabou (o nome do erro muda de um para outro). */
const estouro = (e: unknown) => e instanceof Error && (e.name === "InternalError" || (e instanceof RangeError && /call stack/i.test(e.message)));

export class Calculadora {
  private memo = new Map<string, Escalar>();
  private calculando = new Set<string>();
  /** Células em cálculo, da pedida até a mais funda. */
  private caminho: Alvo[] = [];
  /** Tamanho do caminho quando a rodada atual começou. */
  private inicio = 0;
  private arvores = new Map<string, No | null>();
  private dims = new Map<string, { lins: number; cols: number }>();
  agora?: () => Date;

  constructor(public pasta: Pasta) {}

  /** Depois de qualquer alteração: limpa os valores guardados. */
  invalidar() {
    this.memo.clear();
    this.dims.clear();
  }

  folha(nome: string): Folha | undefined {
    const n = nome.toLowerCase();
    return this.pasta.folhas.find((f) => f.nome.toLowerCase() === n);
  }

  dimensao(nome: string): { lins: number; cols: number } {
    let d = this.dims.get(nome);
    if (!d) {
      const f = this.folha(nome);
      d = { lins: 0, cols: 0 };
      for (const k of Object.keys(f?.celulas ?? {})) {
        const [l, c] = k.split(",").map(Number);
        d.lins = Math.max(d.lins, l + 1);
        d.cols = Math.max(d.cols, c + 1);
      }
      this.dims.set(nome, d);
    }
    return d;
  }

  /** Valor calculado da célula. */
  valor(nomeFolha: string, lin: number, col: number): Escalar {
    const f = this.folha(nomeFolha);
    if (!f) return erro("#REF!");
    const k = `${f.nome}!${lin},${col}`;
    if (this.memo.has(k)) return this.memo.get(k)!;
    const c = f.celulas[chave(lin, col)];
    if (!c || c.e === "") return null;
    if (!c.e.startsWith("=") || c.e.length === 1) {
      const v = c.f?.tipo === "texto" ? c.e : interpretarEntrada(c.e).valor;
      this.memo.set(k, v);
      return v;
    }
    if (this.calculando.has(k)) return erro("#CICLO!");
    const alvo: Alvo = { k, folha: f.nome, e: c.e };
    if (!this.caminho.length) return this.calcular(alvo);
    if (this.caminho.length - this.inicio >= LIMITE_FUNDO) {
      this.caminho.push(alvo);
      throw ADIAR;
    }
    return this.calcularCelula(alvo);
  }

  /**
   * Calcula a célula pedida pela tela e tudo de que ela depende. Coluna encadeada de milhares de linhas não cabe na
   * pilha do navegador: ao chegar fundo demais, o cálculo para, e as células do caminho são refeitas da mais funda
   * para a pedida, cada uma com a pilha livre (as de baixo já estão na memória). O caminho segue marcado em
   * `calculando`, então a referência circular é achada como na chamada direta.
   */
  private calcular(alvo: Alvo): Escalar {
    try {
      this.caminho.push(alvo);
      while (this.caminho.length) {
        const topo = this.caminho.pop()!;
        this.calculando.delete(topo.k);
        if (this.memo.has(topo.k)) continue;
        const altura = (this.inicio = this.caminho.length);
        try {
          this.calcularCelula(topo);
        } catch {
          if (this.caminho.length > altura + 1) continue; // parou numa mais funda: ela vem primeiro
          // nem sozinha coube na pilha (fórmula aninhada demais, nome que aponta para si mesmo)
          this.caminho.length = altura;
          this.calculando.delete(topo.k);
          this.memo.set(topo.k, erro("#NÚM!"));
        }
      }
      return this.memo.get(alvo.k)!;
    } finally {
      this.caminho.length = 0;
      this.calculando.clear();
    }
  }

  /** Só deixa passar o ADIAR e o estouro da pilha (com o caminho intacto); outra exceção vira erro desta célula. */
  private calcularCelula(a: Alvo): Escalar {
    this.caminho.push(a);
    this.calculando.add(a.k);
    let v: Escalar;
    try {
      v = this.avaliarFormula(a.folha, a.e);
    } catch (e) {
      if (e === ADIAR || estouro(e)) throw e;
      v = erro("#VALOR!");
    }
    if (typeof v === "number" && !Number.isFinite(v)) v = erro("#NÚM!");
    if (v === null) v = 0; // fórmula que aponta para célula vazia mostra 0
    this.memo.set(a.k, v);
    this.calculando.delete(a.k);
    this.caminho.pop();
    return v;
  }

  /** Avalia uma fórmula qualquer como se estivesse na folha dada (barra de status, testes). */
  avaliarNaFolha(nomeFolha: string, formula: string): Escalar {
    try {
      return this.avaliarFormula(nomeFolha, formula);
    } catch (e) {
      return erro(estouro(e) ? "#NÚM!" : "#VALOR!");
    }
  }

  private avaliarFormula(nomeFolha: string, formula: string): Escalar {
    let arv = this.arvores.get(formula);
    if (arv === undefined) {
      try {
        arv = analisar(formula);
      } catch (e) {
        if (estouro(e)) throw e; // não é erro de escrita: não guardar #NOME?
        arv = null;
      }
      this.arvores.set(formula, arv);
    }
    if (!arv) return erro("#NOME?");
    const ctx: ContextoComDimensao = {
      folha: nomeFolha,
      celula: (fl, l, c) => this.valor(fl, l, c),
      dimensao: (fl) => this.dimensao(fl),
      nome: (n) => {
        const def = Object.entries(this.pasta.nomes ?? {}).find(([k]) => k.toLowerCase() === n.toLowerCase())?.[1];
        if (!def) return undefined;
        try {
          return analisar(def);
        } catch (e) {
          if (estouro(e)) throw e;
          return { t: "erro", v: "#NOME?" };
        }
      },
      agora: this.agora,
    };
    const av = new Avaliador(ctx);
    return av.escalar(av.avaliar(arv));
  }
}
