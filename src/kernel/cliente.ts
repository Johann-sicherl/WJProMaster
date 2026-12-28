// Ponte entre a interface e o Web Worker do kernel.
// Só a regeneração mais recente importa: no máximo uma reconstrução fica no worker; as que chegam
// enquanto ela roda esperam na fila e a mais nova substitui a anterior (prévia cancelada a cada toque
// novo). O mesmo estado nunca é reconstruído duas vezes: o ✓ de um comando reaproveita a prévia.

import type { LeituraMontagem } from "./importar";
import { marcar } from "../comum/medicao";
import { assinaturaDados, LIMITE_DADOS_UMA_VEZ, PREFIXO_ENVIADO, type Feature, type Ficha, type Referencia } from "../model";
import type { PedidoKernel, RespostaKernel } from "./worker";
import type { MassaDoComponente, ParInterferencia } from "./conjunto";
import type { ArquivoExportado, InfoReferencia, MassaDaPeca, ResultadoRegeneracao } from "./regenerar";
import type { Corte, Projecao } from "./projecao";
import type { Camera, Orientacao } from "../desenho/modelo";
import { amparosPedidos, type AmparosPedidos } from "../aeronave/estrutura/amparo/doDocumento";
import type { ProgressoEstrutura } from "./estrutura";
import { trocarEstruturas } from "./juncao";
import type { ResumoPlanificado } from "./dxf";
import type { PropriedadesSecao, ResultadoMedida, ResultadoVerificacao } from "./avaliar";

type SemSeq<T> = T extends unknown ? Omit<T, "seq"> : never;

/** Peça de um componente: malha, topologia (para selecionar e posicionar), volume e erros. */
export type ResultadoComponente = Pick<ResultadoRegeneracao, "malha" | "topologia" | "coresFaces" | "corpos" | "volume" | "erros" | "facesPorRecurso" | "suportes"> & {
  /** planos de referência da peça (esboços neles: cotas mostradas na montagem) */
  planos?: Extract<InfoReferencia, { tipo: "plano" }>[];
  /** só com planificar: linhas de dobra (3D) e o plano da chapa planificada */
  dobras?: [number, number, number][][];
  plano?: { olho: [number, number, number]; direita: [number, number, number] };
};

/** `base` = só as estruturas mudam, e o resto do resultado é o dela. */
interface EmVoo { seq: number; chave: string; peca: string; pedido: PedidoKernel; base?: ResultadoRegeneracao }

export class ClienteKernel {
  private worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private seq = 0;
  private ultimaRegeneracao = 0;
  /** sobe quando a guarda de estruturas do kernel pode ter mudado: o mesmo documento passa a ter outro resultado */
  private geracao = 0;
  private progressos = new Map<number, (p: ProgressoEstrutura) => void>();
  private pendentes = new Map<number, { ok: (v: unknown) => void; falha: (e: Error) => void; pedido: PedidoKernel }>();
  /** conteúdos importados grandes que o kernel já recebeu (vão só pela assinatura) */
  private enviados = new Set<string>();
  private ultimoRegenerar: PedidoKernel | null = null;
  /** reconstrução que está no worker agora (as mensagens seguintes esperam em `fila`) */
  private emVoo: EmVoo | null = null;
  /** mensagens já copiadas (como estavam no momento do pedido) esperando a reconstrução em voo voltar */
  private fila: { pedido: PedidoKernel; msg: unknown; chave?: string; peca?: string }[] = [];
  /** última reconstrução devolvida pelo worker: o mesmo estado pedido de novo é entregue sem recalcular */
  private ultimoResultado: { chave: string; /** a chave sem os amparos */ peca: string; r: ResultadoRegeneracao; ms: number } | null = null;
  /** seq da reconstrução em voo que já vale como pedido final sem prévia (✓ durante a prévia) */
  private semPreviaNoSeq = 0;
  /** reconstruções feitas pelo worker e reaproveitadas (roteiro de desempenho) */
  readonly contagem = { enviadas: 0, reaproveitadas: 0, descartadas: 0, /** só as estruturas, sem reconstruir a peça */ reconferidas: 0 };

  readonly pronto: Promise<void>;

  /** Material removido da prévia, que chega depois da peça (`aoRegenerar`) da mesma reconstrução. */
  aoPrevia: (m: ResultadoRegeneracao["previaRemovido"], ms: number) => void = () => {};

  constructor(private aoRegenerar: (r: ResultadoRegeneracao, ms: number) => void = () => {}) {
    this.pronto = new Promise((ok, falha) => {
      this.worker.onmessage = (ev: MessageEvent<RespostaKernel>) => {
        const r = ev.data;
        switch (r.tipo) {
          case "pronto":
            ok();
            break;
          case "falha-inicial":
            falha(new Error(r.mensagem));
            break;
          case "regenerado":
            if (this.emVoo?.seq === r.seq) {
              this.ultimoResultado = { chave: this.emVoo.chave, peca: this.emVoo.peca, r: r.resultado, ms: r.ms };
              this.emVoo = null;
            }
            if (r.seq === this.ultimaRegeneracao) {
              marcar("kernel:volta");
              this.aoRegenerar(r.seq === this.semPreviaNoSeq ? semPrevia(r.resultado) : r.resultado, r.ms);
              marcar("kernel:aplicado");
            } else this.contagem.descartadas++;
            this.esvaziarFila();
            break;
          case "reconferido": {
            const voo = this.emVoo?.seq === r.seq ? this.emVoo : null;
            if (voo?.base) {
              const resultado = trocarEstruturas(semPrevia(voo.base), r.troca);
              this.ultimoResultado = { chave: voo.chave, peca: voo.peca, r: resultado, ms: r.ms };
              this.emVoo = null;
              if (r.seq === this.ultimaRegeneracao) {
                marcar("kernel:volta");
                this.aoRegenerar(resultado, r.ms);
                marcar("kernel:aplicado");
              } else this.contagem.descartadas++;
            }
            this.esvaziarFila();
            break;
          }
          case "previa":
            if (r.seq === this.ultimaRegeneracao && r.seq !== this.semPreviaNoSeq) {
              this.aoPrevia(r.malha, r.ms);
              marcar("previa:aplicada");
            }
            break;
          case "progressoEstrutura":
            this.progressos.get(r.seq)?.(r.progresso);
            break;
          case "resposta":
            this.pendentes.get(r.seq)?.ok(r.dados);
            this.pendentes.delete(r.seq);
            break;
          case "erro":
            // o kernel não tem mais o conteúdo importado: manda de novo, completo
            if (r.mensagem === "__REENVIAR_DADOS__") {
              this.enviados.clear();
              const pd = this.pendentes.get(r.seq)?.pedido ?? (r.seq === this.ultimaRegeneracao ? this.ultimoRegenerar : null);
              // a reconstrução em voo volta para o worker com o mesmo seq (continua em voo)
              if (this.emVoo?.seq === r.seq) this.postar(this.emVoo.pedido);
              else if (pd) this.postar(pd);
              break;
            }
            this.pendentes.get(r.seq)?.falha(new Error(r.mensagem));
            this.pendentes.delete(r.seq);
            if (this.emVoo?.seq === r.seq) {
              this.emVoo = null;
              this.ultimoResultado = null; // o kernel pode ter parado no meio de outra peça
              this.esvaziarFila();
            }
            break;
        }
      };
    });
  }

  /**
   * `previa`: id do recurso em edição (o kernel devolve o material que ele tira). Mesmo documento da
   * última reconstrução (o ✓ logo depois da prévia): entrega o resultado já calculado, sem a prévia;
   * se ele ainda está no worker, a volta dele já vale como final.
   * `fichas` (as do documento): liga o amparo dos componentes na Estrutura; sem elas, nenhum componente conta. Mexer só
   * neles confere a estrutura e não reconstrói a peça.
   */
  regenerar(features: Feature[], planificar = false, previa?: string, fichas?: readonly Ficha[]) {
    if (previa && features.some((f) => f.id === previa && f.tipo === "componente")) previa = undefined;
    const amparos: AmparosPedidos | undefined = amparosPedidos(features, fichas);
    features = semComponentes(features);
    const seq = ++this.seq;
    const peca = `${this.geracao}|${chaveDoEstado(features, planificar)}`, chave = amparos ? `${peca}|${JSON.stringify(amparos)}` : peca;
    this.ultimaRegeneracao = seq;
    const pedido: PedidoKernel = (this.ultimoRegenerar = { tipo: "regenerar", seq, features, planificar, previa, amparos });
    if (!previa) {
      if (!this.fila.length && this.emVoo?.chave === chave) {
        // ✓ com a prévia ainda no worker: a volta dela é a peça final
        this.ultimaRegeneracao = this.semPreviaNoSeq = this.emVoo.seq;
        this.contagem.reaproveitadas++;
        return;
      }
      const u = this.ultimoResultado;
      if (!this.fila.length && !this.emVoo && u?.chave === chave) {
        this.contagem.reaproveitadas++;
        queueMicrotask(() => {
          if (this.ultimaRegeneracao !== seq) return;
          this.aoRegenerar(semPrevia(u.r), u.ms);
          marcar("kernel:aplicado");
        });
        return;
      }
    }
    // toque novo enquanto a anterior ainda espera: a que esperava não vale mais (prévia cancelada)
    const ult = this.fila[this.fila.length - 1];
    if (ult?.pedido.tipo === "regenerar") {
      this.fila.pop();
      this.contagem.descartadas++;
    }
    this.fila.push({ pedido, msg: this.copiar(pedido), chave, peca });
    this.esvaziarFila();
  }

  /** Manda o que espera na fila até sair uma reconstrução (ela segura as seguintes até voltar). */
  private esvaziarFila() {
    while (!this.emVoo && this.fila.length) {
      const { pedido, msg, chave, peca } = this.fila.shift()!;
      if (pedido.tipo === "regenerar") {
        const voo: EmVoo = (this.emVoo = { seq: pedido.seq, chave: chave!, peca: peca!, pedido });
        const u = this.ultimoResultado;
        if (!pedido.previa && !pedido.planificar && u && u.peca === peca) {
          voo.base = u.r;
          this.contagem.reconferidas++;
          this.postar({ tipo: "reconferir", seq: pedido.seq, amparos: (msg as typeof pedido).amparos });
          continue;
        }
        this.contagem.enviadas++;
        marcar("kernel:envio");
      }
      this.postarMsg(pedido, msg);
    }
  }

  /** DXF do planificado (da última regeneração) e o resumo da lista de corte. */
  dxf(nome: string) {
    return this.pedir<{ dxf: string; resumo: ResumoPlanificado }>({ tipo: "dxf", nome });
  }

  private pedir<T>(p: SemSeq<PedidoKernel>): Promise<T> {
    const seq = ++this.seq;
    return new Promise<T>((ok, falha) => {
      const pedido = { ...p, seq } as PedidoKernel;
      this.pendentes.set(seq, { ok: ok as (v: unknown) => void, falha, pedido });
      // outra peça regenerada no worker (montagem/desenho): a última peça dele deixa de ser esta
      if (pedido.tipo === "componente") this.ultimoResultado = null;
      const msg = this.copiar(pedido);
      if (this.emVoo || this.fila.length) this.fila.push({ pedido, msg });
      else this.postarMsg(pedido, msg);
    });
  }

  /** Arquivo e avisos da peça. Com Aeronave leva 4 a 8 s na primeira vez depois de cada mudança; os avisos precisam aparecer. */
  exportarComAvisos(formato: "step" | "stl") {
    return this.pedir<ArquivoExportado>({ tipo: "exportar", formato });
  }
  /** Só o arquivo, para quem ainda não mostra os avisos. */
  async exportar(formato: "step" | "stl") {
    return (await this.exportarComAvisos(formato)).arquivo;
  }
  medir(refs: Referencia[]) {
    return this.pedir<ResultadoMedida>({ tipo: "medir", refs });
  }
  massa() {
    return this.pedir<MassaDaPeca>({ tipo: "massa" });
  }
  propSecao(ref: Referencia) {
    return this.pedir<PropriedadesSecao>({ tipo: "propSecao", ref });
  }
  verificar() {
    return this.pedir<ResultadoVerificacao>({ tipo: "verificar" });
  }
  /** Vista de desenho: projeção dos sólidos (chaves de `componente`) em suas posições. */
  projetar(itens: { chave: string; t: { pos: [number, number, number]; rot: [number, number, number, number] } }[], orientacao: Orientacao | Camera, tol = 0.2, corte?: Corte) {
    return this.pedir<Projecao>({ tipo: "projetar", itens, orientacao, tol, ...(corte ? { corte } : {}) });
  }
  interferencia(itens: { comp: string; chave: string; t: { pos: [number, number, number]; rot: [number, number, number, number] } }[], aceitarFaltas = false) {
    return this.pedir<ParInterferencia[]>({ tipo: "interferencia", itens, aceitarFaltas });
  }
  massaPecas(chaves: string[], o: { semUnir?: boolean; aceitarFaltas?: boolean } = {}) {
    return this.pedir<Record<string, MassaDoComponente>>({ tipo: "massaPecas", chaves, ...o });
  }
  medirMontagem(itens: { chave: string; t: { pos: [number, number, number]; rot: [number, number, number, number] } }[], refs: Referencia[]) {
    return this.pedir<ResultadoMedida>({ tipo: "medirMontagem", itens, refs });
  }
  /** Regenera a peça de um componente (montagem/desenho); o sólido fica guardado no kernel pela chave. */
  componente(chave: string, features: Feature[], planificar = false) {
    features = semComponentes(features);
    return this.pedir<ResultadoComponente>({ tipo: "componente", chave, features, ...(planificar ? { planificar } : {}) });
  }

  /**
   * Gera as malhas da estrutura `id` que faltam ou mudaram, conforme a última reconstrução mandada. Depois (também no
   * cancelado e no erro) é preciso `regenerar` para ver. `sinal` cancela, inclusive antes de o pedido chegar ao kernel.
   */
  async gerarEstrutura(id: string, o: { aoProgredir?: (p: ProgressoEstrutura) => void; sinal?: AbortSignal } = {}) {
    if (o.sinal?.aborted) return { cancelado: true, refeitas: [] as string[] };
    const volta = this.pedir<{ cancelado: boolean; refeitas: string[] }>({ tipo: "gerarEstrutura", id }), seq = this.seq;
    if (o.aoProgredir) this.progressos.set(seq, o.aoProgredir);
    // direto ao worker, fora da fila
    const cancelar = () => this.worker.postMessage({ tipo: "cancelarEstrutura", seq } satisfies PedidoKernel);
    o.sinal?.addEventListener("abort", cancelar, { once: true });
    try {
      return await volta;
    } finally {
      this.geracao++;
      this.progressos.delete(seq);
      o.sinal?.removeEventListener("abort", cancelar);
    }
  }
  /** Troca de documento: solta as malhas das estruturas e cancela a geração em curso. Chamar antes do `regenerar` do novo. */
  async esquecerEstruturas() {
    this.geracao++;
    await this.pedir<null>({ tipo: "esquecerEstruturas" });
  }

  /** STL (em pé, em mm) da peça `copia` da estrutura `id`, como mostrada na última reconstrução. */
  stlDaPeca(id: string, copia: number) {
    return this.pedir<ArrayBuffer>({ tipo: "stlDaPeca", id, copia });
  }

  /** Montagem STEP: corpos (STEP de cada peça) e instâncias posicionadas. Os bytes vão transferidos. */
  montagemStep(bytes: Uint8Array) {
    return this.pedir<LeituraMontagem>({ tipo: "montagemStep", bytes });
  }

  /** STL grande → no máximo `alvo` triângulos (no worker: a tela não trava). Os bytes vão transferidos. */
  simplificarStl(bytes: Uint8Array, alvo: number) {
    return this.pedir<{ bytes: Uint8Array; triangulos: number; original: number }>({ tipo: "simplificarStl", bytes, alvo });
  }

  private postar(p: PedidoKernel) {
    this.postarMsg(p, this.copiar(p));
  }

  private postarMsg(p: PedidoKernel, msg: unknown) {
    if (p.tipo === "montagemStep" || p.tipo === "simplificarStl") this.worker.postMessage(p, [p.bytes.buffer]);
    else this.worker.postMessage(msg);
  }

  private copiar(p: PedidoKernel): unknown {
    if (p.tipo === "montagemStep" || p.tipo === "simplificarStl") return p; // bytes vão transferidos
    // cópia limpa: objetos da UI não vão para o worker. Conteúdo importado grande (STEP/STL de
    // dezenas de MB) vai uma vez; depois, só a assinatura
    const enviados = this.enviados;
    return JSON.parse(JSON.stringify(p, function (this: { id?: string }, k, v) {
      if (k !== "dados" || typeof v !== "string" || v.length < LIMITE_DADOS_UMA_VEZ || !this?.id) return v;
      const sig = assinaturaDados(this.id, v);
      if (enviados.has(sig)) return PREFIXO_ENVIADO + sig;
      enviados.add(sig);
      return v;
    }));
  }
}

/** Componente comprado não entra no sólido: mexer só nele não pode reconstruir a peça. O que tem amparo vai à parte. */
const semComponentes = (l: Feature[]) => (l.some((f) => f.tipo === "componente") ? l.filter((f) => f.tipo !== "componente") : l);

/** Estado que a reconstrução depende: a árvore (conteúdo importado grande pela assinatura) e o planificado. */
function chaveDoEstado(features: Feature[], planificar: boolean): string {
  return JSON.stringify({ features, planificar }, function (this: { id?: string }, k, v) {
    return k === "dados" && typeof v === "string" && v.length >= LIMITE_DADOS_UMA_VEZ && this?.id ? assinaturaDados(this.id, v) : v;
  });
}

/** O resultado da prévia como peça final: sem o material removido nem as regiões do Dividir. */
function semPrevia(r: ResultadoRegeneracao): ResultadoRegeneracao {
  return { ...r, previaRemovido: null, regioes: undefined };
}
