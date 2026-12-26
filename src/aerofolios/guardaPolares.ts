// Aerofólios — guarda das polares da missão (sem DOM; a loja do aparelho entra por parâmetro): um registro por condição
// (versão da rede + Ncrit + Reynolds em degraus), com as curvas de cada FORMA de perfil. É só uma cópia de trabalho:
// aparelho cheio, bloqueado ou com registro estragado nunca é erro, só faz calcular de novo.

import { ORIGEM_PESOS } from "./pesosPolares";
import { ALFAS_VARREDURA, NCRIT_PADRAO, resumirPolar, type CurvasPolar, type LadosPerfil, type ResultadoVarredura, type ResumoPolar } from "./polar";

/** Subir quando mudar o ajuste de Kulfan, a fórmula dos NACA, os ângulos da varredura ou o formato do registro. */
const VERSAO_GUARDA = 1;
/** condições no aparelho (cada missão usa duas: estol e cruzeiro) */
export const CONDICOES_GUARDADAS = 4;
/** formas por condição (≈ 0,6 KB cada); passou disto, saem as que entraram primeiro */
export const FORMAS_GUARDADAS = 5000;
/** a loja do aparelho que não responde nisto é deixada de lado até o Worker reiniciar, ms */
const PRAZO = 4000;

const N = ALFAS_VARREDURA.length;
/** Cl, Cd, Cm e confiança em cada ângulo + o desvio da forma */
const LARGURA = 4 * N + 1;

const PASSO_RE = Math.log(1.05);
/** Reynolds de cálculo: degraus de 5 %, para mudanças pequenas de massa ou velocidade aproveitarem a conta. */
export const degrauRe = (re: number): number => Math.max(1000, Math.round(Math.exp(Math.round(Math.log(re) / PASSO_RE) * PASSO_RE)));

const PREFIXO = `${ORIGEM_PESOS.arquivo}:${ORIGEM_PESOS.sha256Arquivo.slice(0, 12)}|g${VERSAO_GUARDA}|`;
export const chaveCondicao = (re: number, ncrit = NCRIT_PADRAO): string => `${PREFIXO}n${ncrit}|re${re}`;

/** Resumo curto (53 bits, cyrb53) das coordenadas: a forma mudou, a chave muda. */
export function formaDoPerfil({ extradorso, intradorso }: LadosPerfil): string {
  const v = new Uint32Array(new Float64Array([extradorso.length, ...extradorso.flat(), ...intradorso.flat()]).buffer);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const x of v) {
    a = Math.imul(a ^ x, 2654435761);
    b = Math.imul(b ^ x, 1597334677);
    a ^= b >>> 15;
    b ^= a >>> 13;
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `f${((b & 0x1fffff) * 2 ** 32 + (a >>> 0)).toString(36)}`;
}

export type PolarGuardada = { resumo: ResumoPolar; curvas: CurvasPolar; desvioForma: number } | { erro: string };

function compactar(p: Exclude<PolarGuardada, { erro: string }>): Float32Array {
  const f = new Float32Array(LARGURA);
  [p.curvas.cl, p.curvas.cd, p.curvas.cm!, p.curvas.confianca!].forEach((ys, i) => f.set(ys, i * N));
  f[4 * N] = p.desvioForma;
  return f;
}

function abrirCompacta(f: Float32Array): PolarGuardada {
  const lista = (i: number) => Array.from(f.subarray(i * N, (i + 1) * N));
  const curvas: CurvasPolar = { alfa: [...ALFAS_VARREDURA], cl: lista(0), cd: lista(1), cm: lista(2), confianca: lista(3), xtrSup: null, xtrInf: null };
  return { resumo: resumirPolar(curvas), curvas, desvioForma: f[4 * N] };
}

/** A polar recém-calculada com a mesma precisão da guardada: a segunda vez dá exatamente a mesma lista. */
export const comoGuardada = (r: ResultadoVarredura): PolarGuardada => ("erro" in r ? { erro: r.erro } : abrirCompacta(compactar(r)));

/** O que se usa do `Armazem` (loja única). */
export interface LojaGuarda {
  ler(id: string): Promise<unknown>;
  por(registro: { id: string }): Promise<void>;
  apagar(id: string): Promise<void>;
  chaves(): Promise<string[]>;
}

interface Registro {
  id: string;
  formas: string[];
  dados: Float32Array;
  erros: [string, string][];
}
const RECENTES = "recentes";

function lerRegistro(r: Partial<Registro> | undefined): Map<string, PolarGuardada> {
  const m = new Map<string, PolarGuardada>();
  if (!Array.isArray(r?.formas) || !(r.dados instanceof Float32Array) || r.dados.length !== r.formas.length * LARGURA) return m;
  r.formas.forEach((f, i) => m.set(f, abrirCompacta(r.dados!.subarray(i * LARGURA, (i + 1) * LARGURA))));
  for (const [f, erro] of r.erros ?? []) m.set(f, { erro });
  return m;
}

function montarRegistro(id: string, polares: Map<string, PolarGuardada>): Registro {
  const todas = [...polares].slice(-FORMAS_GUARDADAS);
  const boas = todas.filter((x): x is [string, Exclude<PolarGuardada, { erro: string }>] => !("erro" in x[1]));
  const dados = new Float32Array(boas.length * LARGURA);
  boas.forEach(([, p], i) => dados.set(compactar(p), i * LARGURA));
  return { id, formas: boas.map(([f]) => f), dados, erros: todas.flatMap(([f, p]): [string, string][] => ("erro" in p ? [[f, p.erro]] : [])) };
}

export class CondicaoGuardada {
  /** tamanho gravado no aparelho (as polares só entram, nunca mudam) */
  gravadas: number;
  constructor(readonly chave: string, readonly re: number, readonly polares: Map<string, PolarGuardada>) {
    this.gravadas = polares.size;
  }
}

/** Na memória do Worker e, quando dá, no aparelho. Nenhum método falha por causa da loja. */
export class GuardaPolares {
  private readonly memoria = new Map<string, Promise<CondicaoGuardada>>();
  private loja: Promise<LojaGuarda | null>;
  private fila: Promise<void> = Promise.resolve();

  constructor(loja: (() => Promise<LojaGuarda>) | null) {
    this.loja = loja ? this.tentar(loja) : Promise.resolve(null);
  }

  /** null se falhou ou não respondeu no prazo; sem resposta, a loja não é mais usada. */
  private async tentar<T>(f: () => Promise<T>): Promise<T | null> {
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const prazo = new Promise<null>((ok) => {
      relogio = setTimeout(() => {
        this.loja = Promise.resolve(null);
        ok(null);
      }, PRAZO);
    });
    return Promise.race([Promise.resolve().then(f).catch(() => null), prazo]).finally(() => clearTimeout(relogio));
  }

  /** Polares já feitas nesta condição (`re` já em degraus). Quem calcula acrescenta em `polares` e depois chama `gravar`. */
  condicao(re: number): Promise<CondicaoGuardada> {
    const chave = chaveCondicao(re);
    const c = this.memoria.get(chave) ?? this.abrir(chave, re);
    this.memoria.delete(chave);
    this.memoria.set(chave, c);
    for (const k of this.memoria.keys()) if (this.memoria.size > CONDICOES_GUARDADAS) this.memoria.delete(k);
    return c;
  }

  private async abrir(chave: string, re: number): Promise<CondicaoGuardada> {
    const loja = await this.loja;
    const r = loja && (await this.tentar(() => loja.ler(chave)));
    return new CondicaoGuardada(chave, re, lerRegistro((r as Partial<Registro>) ?? undefined));
  }

  /** Grava as condições usadas agora (da mais para a menos recente) e apaga as antigas e as de outra versão da rede. */
  gravar(usadas: readonly CondicaoGuardada[]): Promise<void> {
    return (this.fila = this.fila.then(async () => {
      const loja = await this.loja;
      if (!loja) return;
      await this.tentar(async () => {
        const antes = ((await loja.ler(RECENTES)) as { lista?: string[] } | undefined)?.lista ?? [];
        const lista = [...new Set([...usadas.map((c) => c.chave), ...antes])].filter((k) => k.startsWith(PREFIXO)).slice(0, CONDICOES_GUARDADAS);
        // apagar primeiro: com o aparelho cheio, é o que abre espaço
        for (const k of await loja.chaves()) if (k !== RECENTES && !lista.includes(k)) await loja.apagar(k);
        for (const c of new Set(usadas)) {
          const n = c.polares.size;
          if (n === c.gravadas) continue;
          await loja.por(montarRegistro(c.chave, c.polares));
          c.gravadas = n;
        }
        if (lista.join() !== antes.join()) await loja.por({ id: RECENTES, lista } as { id: string });
      });
    }));
  }
}
