// Aerofólios — varredura da escolha pela missão (sem DOM): junta o motor puro (missao.ts), a rede das polares e a guarda.
// Em cada lote: polar no Reynolds do estol e, só para quem passou, no do cruzeiro. Assim a lista parcial já traz perfis
// com nota desde o primeiro lote e cancelar nunca deixa meia conta. Roda no Worker (polaresWorker.ts).

import { comoGuardada, degrauRe, formaDoPerfil, type CondicaoGuardada, type GuardaPolares } from "./guardaPolares";
import { calcularMissao, selecionarPerfis, type CandidatoMissao, type LimitesMissao, type Missao, type Pesos, type SelecaoMissao } from "./missao";
import { PesosAusentes } from "./pesosPolares";
import type { ItemVarredura, LadosPerfil, OpcoesVarredura } from "./polar";

/** O que a tela manda de cada perfil do catálogo (`ItemIndice`). */
export type PerfilDaMissao = Pick<CandidatoMissao, "id" | "nome" | "espessura" | "bordoFuga">;

/** Já validado por `validarMissao`. */
export interface EntradaMissao {
  missao: Missao;
  limites: LimitesMissao;
  pesos: Pesos;
  perfis: PerfilDaMissao[];
}

export interface AndamentoMissao {
  selecao: SelecaoMissao;
  /** dos perfis que precisaram de conta nesta vez (os da guarda não contam) */
  feitos: number;
  total: number;
}

export interface ResultadoMissao extends AndamentoMissao {
  /**
   * `completa`: todos os perfis avaliados. `cancelada`: a seleção vale para os que deram tempo (mostrar como parcial).
   * `semPesos`: só os cortes geométricos, sem aprovados nem sugestões; `aviso` traz a mensagem pronta.
   */
  estado: "completa" | "cancelada" | "semPesos";
  aviso: string | null;
}

export interface FontesMissao {
  guarda: GuardaPolares;
  /** forma de cada importado, sem ler as coordenadas; quem faltar é lido na conta */
  formas: (ids: string[]) => Promise<Map<string, string>>;
  /** coordenadas; null = perfil não encontrado */
  perfil: (id: string) => Promise<LadosPerfil | null>;
  /** `varrerPerfis` com a rede; só é pedido se faltar alguma polar. Rejeita com `PesosAusentes`. */
  varredor: () => Promise<(itens: ItemVarredura[], opcoes: OpcoesVarredura) => Promise<boolean>>;
}

export interface OpcoesMissao {
  sinal: AbortSignal;
  aoAndar?: (a: AndamentoMissao) => void;
  ceder?: () => Promise<void>;
  lote?: number;
  /** tempo mínimo entre duas listas parciais, ms; 0 = em todo lote */
  intervalo?: number;
}

/** Os NACA saem da fórmula: a designação já diz a forma. */
const ehNaca = (id: string) => id.startsWith("naca:");

export async function varrerMissao(e: EntradaMissao, fontes: FontesMissao, op: OpcoesMissao): Promise<ResultadoMissao> {
  const { sinal, lote = 25, intervalo = 300 } = op;
  const numeros = calcularMissao(e.missao);
  const estol = await fontes.guarda.condicao(degrauRe(numeros.reEstol));
  const cruzeiro = await fontes.guarda.condicao(degrauRe(numeros.reCruzeiro));

  const formas = await fontes.formas(e.perfis.map((p) => p.id).filter((id) => !ehNaca(id)));
  for (const { id } of e.perfis) if (ehNaca(id)) formas.set(id, id);
  /** coordenadas que não deu para ler: valem como erro só nesta vez, nunca vão para a guarda */
  const naoLidos = new Map<string, { erro: string }>();
  const comPolares = (p: PerfilDaMissao): CandidatoMissao => {
    const falha = naoLidos.get(p.id), forma = formas.get(p.id);
    if (falha) return { ...p, estol: falha, cruzeiro: falha };
    if (!forma) return p;
    const s = estol.polares.get(forma);
    return { ...p, estol: s, cruzeiro: cruzeiro.polares.get(forma), desvioForma: s && !("erro" in s) ? s.desvioForma : undefined };
  };
  const escolher = (perfis: readonly PerfilDaMissao[]) => selecionarPerfis(e.missao, e.limites, e.pesos, perfis.map(comPolares));

  let selecao = escolher(e.perfis);
  const espera = new Set([...selecao.faltam.estol, ...selecao.faltam.cruzeiro]);
  const pendentes = e.perfis.filter((p) => espera.has(p.id));
  const total = pendentes.length;
  const fim = (estado: ResultadoMissao["estado"], feitos: number, aviso: string | null = null): ResultadoMissao => {
    if (estado !== "semPesos") void fontes.guarda.gravar([estol, cruzeiro]); // depois da resposta; nunca rejeita
    return { estado, aviso, selecao, feitos, total };
  };
  if (sinal.aborted) return fim("cancelada", 0);
  if (!total) return fim("completa", 0);
  op.aoAndar?.({ selecao, feitos: 0, total });

  let varrer;
  try {
    // cancelar não espera o download dos pesos
    varrer = await Promise.race([fontes.varredor(), new Promise<null>((ok) => sinal.addEventListener("abort", () => ok(null), { once: true }))]);
  } catch (err) {
    if (!(err instanceof PesosAusentes)) throw err;
    selecao = selecionarPerfis(e.missao, e.limites, e.pesos, e.perfis);
    return fim("semPesos", 0, err.message);
  }
  if (!varrer) return fim("cancelada", 0);

  const calcular = async (onde: CondicaoGuardada, ids: string[], coordenadas: (id: string) => Promise<LadosPerfil>) => {
    const itens = ids.map((id) => ({ id, perfil: () => coordenadas(id) }));
    await varrer(itens, {
      re: onde.re, lote, cancelado: () => sinal.aborted, ceder: op.ceder,
      aoLote: (resultados) => {
        for (const r of resultados) if (!naoLidos.has(r.id)) onde.polares.set(formas.get(r.id)!, comoGuardada(r));
      },
    });
  };

  let feitos = 0, proxima = performance.now() + intervalo;
  for (let i = 0; i < total && !sinal.aborted; i += lote) {
    const grupo = pendentes.slice(i, i + lote);
    const lidas = new Map<string, LadosPerfil>();
    const coordenadas = async (id: string) => {
      const ja = lidas.get(id);
      if (ja) return ja;
      try {
        const lados = await fontes.perfil(id);
        if (!lados) throw new Error("Perfil não encontrado.");
        // a chave sai das coordenadas usadas na conta, mesmo que o perfil tenha mudado agora
        if (!ehNaca(id)) formas.set(id, formaDoPerfil(lados));
        lidas.set(id, lados);
        return lados;
      } catch (err) {
        naoLidos.set(id, { erro: (err as Error)?.message ?? String(err) });
        throw err;
      }
    };
    // o cruzeiro só de quem passou no estol, no ângulo e nos cortes geométricos
    await calcular(estol, escolher(grupo).faltam.estol, coordenadas);
    if (sinal.aborted) break;
    await calcular(cruzeiro, escolher(grupo).faltam.cruzeiro, coordenadas);
    if (sinal.aborted) break;
    feitos += grupo.length;
    if (feitos < total && performance.now() >= proxima) {
      const t = performance.now();
      op.aoAndar?.({ selecao: escolher(e.perfis), feitos, total });
      // catálogo grande em aparelho lento: a lista parcial fica com no máximo ~10 % do tempo
      proxima = performance.now() + (intervalo && Math.max(intervalo, 9 * (performance.now() - t)));
    }
  }
  selecao = escolher(e.perfis);
  return fim(feitos === total ? "completa" : "cancelada", feitos);
}
