// Web Worker do kernel: o OpenCascade roda fora da thread da interface,
// assim o tablet continua respondendo ao toque enquanto a peça regenera.

import opencascade from "replicad-opencascadejs";
import wasmUrl from "replicad-opencascadejs/wasm?url";
import { makeCompound, measureArea, setOC, type Shape3D } from "replicad";
import type { Feature, Referencia, Vec3 } from "../model";
import { posicionar, projetar, type Corte } from "./projecao";
import type { Camera, Orientacao } from "../desenho/modelo";
import { calcularPreviaAdiada, definirSolverEsboco, descartarPreviaAdiada, ehFatal, esquecerSolidosImportados, exportarComAvisos, exportarDxf, malhasAtuais, massaDaPeca, pecaAtual, regenerar, reconferirEstruturas, regenerarComRecuperacao, temDadosDe, temPreviaAdiada, type MalhaSimples } from "./regenerar";
import wasmPlaneGcs from "@salusoft89/planegcs/dist/planegcs_dist/planegcs.wasm?url";
import { conferirPares, massaGuardada, type MassaDoComponente } from "./conjunto";
import manifoldUrl from "manifold-3d/manifold.wasm?url";
import type { AmparosPedidos } from "../aeronave/estrutura/amparo/doDocumento";
import type { TrocaDeEstruturas } from "./juncao";
import { EstruturasGuardadas, type ProgressoEstrutura } from "./estrutura";
import { SolverEsboco } from "../esboco/solver";

/** Resposta do kernel: "mande o conteúdo importado de novo" (a interface reenvia sozinha). */
export const REENVIAR = "__REENVIAR_DADOS__";
import { medir, verificar, propriedadesSecao } from "./avaliar";
import { lerMontagemStep } from "./importar";
import { simplificarStl, type MalhaStl } from "./stl";

export type PedidoKernel =
  | { tipo: "regenerar"; seq: number; features: Feature[]; planificar?: boolean; previa?: string; amparos?: AmparosPedidos }
  /** Só os componentes com amparo mudaram desde a última reconstrução: responde com `reconferido`. */
  | { tipo: "reconferir"; seq: number; amparos?: AmparosPedidos }
  | { tipo: "dxf"; seq: number; nome: string }
  | { tipo: "exportar"; seq: number; formato: "step" | "stl" }
  | { tipo: "medir"; seq: number; refs: Referencia[] }
  | { tipo: "massa"; seq: number }
  | { tipo: "propSecao"; seq: number; ref: Referencia }
  | { tipo: "verificar"; seq: number }
  /** Peça de um componente de montagem/desenho: regenera e guarda o sólido pela chave do conteúdo. */
  | { tipo: "componente"; seq: number; chave: string; features: Feature[]; planificar?: boolean }
  /** Vista de desenho: projeção (linhas visíveis e ocultas) dos sólidos já guardados, posicionados. */
  /**
   * Montagem: interferência entre componentes (`ParInterferencia[]`: volumes e pares não verificados). `aceitarFaltas`:
   * a peça que o kernel não tem volta como não verificada; sem ele, é erro (a interface recalcula e pede de novo).
   */
  | { tipo: "interferencia"; seq: number; aceitarFaltas?: boolean; itens: { comp: string; chave: string; t: { pos: Vec3; rot: [number, number, number, number] } }[] }
  /**
   * Volume, área e centro (coordenadas da peça) de cada peça guardada (`MassaDoComponente`; a que não soma vem com `fora`).
   * A Aeronave é unida antes (segundos na primeira vez); com `semUnir`, só se já foi, senão vem com `emDobro`.
   */
  | { tipo: "massaPecas"; seq: number; chaves: string[]; semUnir?: boolean; aceitarFaltas?: boolean }
  /** Medir na montagem: entidades em coordenadas da montagem nos componentes posicionados. */
  | { tipo: "medirMontagem"; seq: number; itens: { chave: string; t: { pos: Vec3; rot: [number, number, number, number] } }[]; refs: Referencia[] }
  /** STL grande: reduz para no máximo `alvo` triângulos (devolve o STL binário novo). */
  | { tipo: "simplificarStl"; seq: number; bytes: Uint8Array; alvo: number }
  /** Montagem STEP: separa os sólidos (peças e instâncias posicionadas). */
  | { tipo: "montagemStep"; seq: number; bytes: Uint8Array }
  /** Calcula as malhas da estrutura que mudaram, com `progressoEstrutura`; a peça só as mostra na reconstrução seguinte. */
  | { tipo: "gerarEstrutura"; seq: number; id: string }
  /** Cancela o `gerarEstrutura` de número `seq`, mesmo que ele ainda não tenha chegado. Sem resposta própria. */
  | { tipo: "cancelarEstrutura"; seq: number }
  /** Troca de documento: solta as malhas guardadas e cancela o cálculo em curso. */
  | { tipo: "esquecerEstruturas"; seq: number }
  /** STL de uma peça da estrutura mostrada na última reconstrução */
  | { tipo: "stlDaPeca"; seq: number; id: string; copia: number }
  | { tipo: "projetar"; seq: number; itens: { chave: string; t: { pos: Vec3; rot: [number, number, number, number] } }[]; orientacao: Orientacao | Camera; tol: number; corte?: Corte };

export type RespostaKernel =
  | { tipo: "pronto" }
  | { tipo: "falha-inicial"; mensagem: string }
  | { tipo: "regenerado"; seq: number; resultado: ReturnType<typeof regenerar>; ms: number }
  /** Material removido da prévia, mandado depois da peça (null: nada removido ou prévia descartada). */
  | { tipo: "previa"; seq: number; malha: MalhaSimples | null; ms: number }
  | { tipo: "reconferido"; seq: number; troca: TrocaDeEstruturas; ms: number }
  | { tipo: "progressoEstrutura"; seq: number; progresso: ProgressoEstrutura }
  | { tipo: "resposta"; seq: number; dados: unknown }
  | { tipo: "erro"; seq: number; mensagem: string };

const enviar = (r: RespostaKernel, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(r, transfer);

/** Carrega (ou recarrega, depois de uma falha fatal) o OpenCascade. */
async function carregarKernel() {
  const OC = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => wasmUrl,
  });
  setOC(OC as never);
  // kernel recarregado: os sólidos guardados eram do OpenCascade antigo
  solidosComponentes.clear();
  malhasComponentes.clear();
  ultimoComponente = null;
  esquecerSolidosImportados();
}

// solver do esboço no kernel: as referências do modelo andam com a peça já na reconstrução (sem ele, a
// interface ainda acompanha depois, como antes)
const inicializado = Promise.all([
  carregarKernel(),
  SolverEsboco.criar(() => wasmPlaneGcs).then(definirSolverEsboco, () => definirSolverEsboco(null)),
]);

// Depois de um reinício (pane do OpenCascade), o coletor de lixo do módulo antigo ainda libera
// objetos dele e o módulo quebrado reclama ("table index is out of bounds"): é lixo do kernel
// descartado, não afeta o novo; não vira erro na tela.
self.addEventListener("error", (e) => {
  if (/RuntimeError|out of bounds|unreachable|signature mismatch/.test(e.message ?? "")) e.preventDefault();
});

/** Plano da chapa planificada: normal da maior face plana e a direção da aresta reta mais longa dela. */
function planoDaChapa(s: Shape3D): { olho: Vec3; direita: Vec3 } {
  let melhor: { area: number; olho: Vec3; direita: Vec3 } | null = null;
  for (const f of s.faces) {
    if (f.geomType === "PLANE") {
      const area = measureArea(f);
      if (!melhor || area > melhor.area + 1e-6) {
        const c = f.center, n = f.normalAt(c);
        let dir: Vec3 = [1, 0, 0], comp = -1;
        for (const e of f.edges) {
          if (e.geomType === "LINE" && e.length > comp) {
            const a = e.startPoint, b = e.endPoint;
            comp = e.length;
            dir = [b.x - a.x, b.y - a.y, b.z - a.z];
          }
          e.delete();
        }
        melhor = { area, olho: [n.x, n.y, n.z], direita: dir };
        c.delete();
        n.delete();
      }
    }
    f.delete();
  }
  return melhor ?? { olho: [0, 1, 0], direita: [1, 0, 0] };
}

/** Sólidos das peças de montagens e desenhos, pela chave do conteúdo (interferência, vistas). */
export const solidosComponentes = new Map<string, Shape3D>();
/** Corpos de malha (STL) das mesmas peças; toda peça calculada tem entrada, mesmo vazia. */
const malhasComponentes = new Map<string, MalhaStl[]>();
/** Recursos das peças com Aeronave: a união da massa é feita só quando pedida, a partir deles. */
const aeronaves = new Map<string, Feature[]>();
const massasUnidas = new Map<string, MassaDoComponente>();
/** Aeronaves cuja união derrubou o kernel: não tentar de novo. */
const uniaoQuebra = new Set<string>();
/** Peça que está na última reconstrução do kernel. */
let ultimoComponente: string | null = null;

const NAO_CALCULADA = "Peça ainda não calculada no kernel.";
const faltaNoKernel = (k: string) => !solidosComponentes.has(k) && !malhasComponentes.has(k);

async function massaDoComponente(k: string, semUnir?: boolean): Promise<MassaDoComponente> {
  const feats = aeronaves.get(k), pronta = massasUnidas.get(k);
  if (pronta) return pronta;
  const separada = () => massaGuardada(solidosComponentes.get(k) ?? null, malhasComponentes.get(k) ?? []);
  if (!feats) return separada();
  const emDobro = (avisos: string[]) => ({ ...separada(), emDobro: true, avisos });
  if (semUnir) return emDobro([]);
  if (uniaoQuebra.has(k)) return emDobro(["O kernel não aguentou unir esta aeronave."]);
  uniaoQuebra.add(k); // sai da lista se a união terminar
  if (ultimoComponente !== k) {
    if (!temDadosDe(feats)) {
      uniaoQuebra.delete(k);
      throw new Error(NAO_CALCULADA);
    }
    await regenerarComRecuperacao(feats, 0.05, {}, carregarKernel);
    ultimoComponente = k;
  }
  let r: MassaDoComponente;
  try {
    const m = massaDaPeca();
    r = {
      volume: m.volume, area: m.area, centro: m.centro, ...(m.malhasAbertas && { malhasAbertas: m.malhasAbertas }),
      ...(m.aeronaveUnida ? { aeronaveUnida: true } : m.avisos.length && { emDobro: true }), avisos: m.avisos.map((a) => a.mensagem),
    };
  } catch (e) {
    if (ehFatal(e)) throw e;
    r = emDobro([`A aeronave não foi unida: ${e instanceof Error ? e.message : String(e)}`]);
  }
  uniaoQuebra.delete(k);
  massasUnidas.set(k, r);
  return r;
}

inicializado
  .then(() => enviar({ tipo: "pronto" }))
  .catch((e) => enviar({ tipo: "falha-inicial", mensagem: String(e) }));

/** seq da reconstrução mais nova que chegou (a prévia de uma antiga não é calculada). */
let ultimaRegeneracao = 0;
/** `gerarEstrutura` até este seq estão cancelados (cada um já cancela o anterior, então basta o maior). */
let estruturaCanceladaAte = 0;
const estruturas = new EstruturasGuardadas(manifoldUrl);

self.onmessage = async (ev: MessageEvent<PedidoKernel>) => {
  if (ev.data.tipo === "regenerar") ultimaRegeneracao = ev.data.seq;
  // antes do `await`: vale mesmo com o kernel carregando ou com o pedido ainda na fila da interface
  if (ev.data.tipo === "cancelarEstrutura") {
    estruturaCanceladaAte = Math.max(estruturaCanceladaAte, ev.data.seq);
    return;
  }
  await inicializado;
  const p = ev.data;
  // conteúdo importado mandado só pela assinatura e que o kernel não tem mais: pede de novo
  if ((p.tipo === "regenerar" || p.tipo === "componente") && !temDadosDe(p.features)) {
    enviar({ tipo: "erro", seq: p.seq, mensagem: REENVIAR });
    return;
  }
  try {
    switch (p.tipo) {
      case "regenerar": {
        ultimoComponente = null;
        const t0 = performance.now();
        // a peça vai primeiro; o material removido da prévia (uma booleana a mais, metade do tempo de um
        // filete) sai numa segunda mensagem — e nem é calculado se outro toque já chegou
        const resultado = await regenerarComRecuperacao(p.features, 0.05, { planificar: p.planificar, previa: p.previa, previaDepois: !!p.previa, estruturas, amparos: p.amparos }, carregarKernel);
        const ms = performance.now() - t0;
        const m = resultado.malha;
        enviar(
          { tipo: "regenerado", seq: p.seq, resultado, ms },
          m ? [m.vertices.buffer, m.normais.buffer, m.triangulos.buffer, m.arestas.buffer, m.faces.buffer, m.gruposArestas.buffer] : [],
        );
        if (!temPreviaAdiada()) break;
        await new Promise((ok) => setTimeout(ok, 0)); // deixa entrar um pedido novo que já esteja na fila
        if (p.seq !== ultimaRegeneracao) {
          descartarPreviaAdiada();
          break;
        }
        const t1 = performance.now();
        const pr = calcularPreviaAdiada();
        enviar({ tipo: "previa", seq: p.seq, malha: pr, ms: performance.now() - t1 }, pr ? [pr.vertices.buffer, pr.normais.buffer, pr.triangulos.buffer, pr.arestas.buffer] : []);
        break;
      }
      case "reconferir": {
        const t0 = performance.now(), troca = reconferirEstruturas(estruturas, p.amparos);
        enviar({ tipo: "reconferido", seq: p.seq, troca, ms: performance.now() - t0 });
        break;
      }
      case "gerarEstrutura":
        // `try` próprio: a falha é do motor de malhas, e o OpenCascade não precisa ser recarregado
        try {
          const dados = await estruturas.gerar(p.id, {
            aoProgredir: (progresso) => enviar({ tipo: "progressoEstrutura", seq: p.seq, progresso }),
            cancelado: () => p.seq <= estruturaCanceladaAte,
          });
          enviar({ tipo: "resposta", seq: p.seq, dados });
        } catch (e) {
          enviar({ tipo: "erro", seq: p.seq, mensagem: e instanceof Error ? e.message : String(e) });
        }
        break;
      case "esquecerEstruturas":
        estruturas.esvaziar();
        enviar({ tipo: "resposta", seq: p.seq, dados: null });
        break;
      case "stlDaPeca":
        // `try` próprio: a recusa é da estrutura, e o OpenCascade não precisa ser recarregado
        try {
          const dados = estruturas.stl(p.id, p.copia);
          enviar({ tipo: "resposta", seq: p.seq, dados }, [dados]);
        } catch (e) {
          enviar({ tipo: "erro", seq: p.seq, mensagem: e instanceof Error ? e.message : String(e) });
        }
        break;
      case "exportar":
        enviar({ tipo: "resposta", seq: p.seq, dados: exportarComAvisos(p.formato) });
        break;
      case "dxf":
        enviar({ tipo: "resposta", seq: p.seq, dados: exportarDxf(p.nome) });
        break;
      case "medir":
        enviar({ tipo: "resposta", seq: p.seq, dados: medir(pecaAtual(), p.refs) });
        break;
      case "propSecao":
        enviar({ tipo: "resposta", seq: p.seq, dados: propriedadesSecao(pecaAtual(), p.ref) });
        break;
      case "massa":
        enviar({ tipo: "resposta", seq: p.seq, dados: massaDaPeca() });
        break;
      case "verificar":
        enviar({ tipo: "resposta", seq: p.seq, dados: verificar(pecaAtual()) });
        break;
      case "projetar": {
        const solidos = p.itens.map((it) => {
          const s = solidosComponentes.get(it.chave);
          if (!s) throw new Error("Peça ainda não calculada no kernel.");
          return posicionar(s, it.t);
        });
        let r;
        try {
          r = projetar(solidos, p.orientacao, p.tol, p.corte);
        } finally {
          for (const s of solidos) s.delete();
        }
        enviar({ tipo: "resposta", seq: p.seq, dados: r });
        break;
      }
      case "interferencia": {
        const itens = p.itens.map((it) => {
          const falta = faltaNoKernel(it.chave);
          if (falta && !p.aceitarFaltas) throw new Error(NAO_CALCULADA);
          return { comp: it.comp, t: it.t, solido: solidosComponentes.get(it.chave) ?? null, malhas: malhasComponentes.get(it.chave) ?? [], ...(falta && { falta: "o kernel não calculou a peça" }) };
        });
        const { pares, quebrou } = conferirPares(itens);
        if (quebrou) await carregarKernel().catch(() => {});
        enviar({ tipo: "resposta", seq: p.seq, dados: pares });
        break;
      }
      case "simplificarStl": {
        const r = simplificarStl(p.bytes, p.alvo);
        enviar({ tipo: "resposta", seq: p.seq, dados: r }, [r.bytes.buffer as ArrayBuffer]);
        break;
      }
      case "montagemStep": {
        const l = await lerMontagemStep(p.bytes);
        enviar({ tipo: "resposta", seq: p.seq, dados: l }, l.corpos.map((c) => c.step.buffer as ArrayBuffer));
        break;
      }
      case "massaPecas": {
        const out: Record<string, MassaDoComponente> = {};
        if (!p.aceitarFaltas && p.chaves.some(faltaNoKernel)) throw new Error(NAO_CALCULADA);
        for (const k of p.chaves) {
          // a união de uma aeronave pode reiniciar o kernel no meio do caminho: conferir de novo
          const falta = faltaNoKernel(k);
          if (falta && !p.aceitarFaltas) throw new Error(NAO_CALCULADA);
          out[k] = falta ? { volume: 0, area: 0, centro: [0, 0, 0], fora: "o kernel não calculou a peça", avisos: [] } : await massaDoComponente(k, p.semUnir);
        }
        enviar({ tipo: "resposta", seq: p.seq, dados: out });
        break;
      }
      case "medirMontagem": {
        const formas = p.itens.map((it) => {
          const s = solidosComponentes.get(it.chave);
          if (!s) throw new Error("Peça ainda não calculada no kernel.");
          return posicionar(s, it.t);
        });
        const junta = formas.length > 1 ? (makeCompound(formas) as unknown as Shape3D) : formas[0];
        try {
          enviar({ tipo: "resposta", seq: p.seq, dados: medir(junta, p.refs) });
        } finally {
          junta.delete(); // makeCompound já apagou as formas de entrada
        }
        break;
      }
      case "componente": {
        const r = await regenerarComRecuperacao(p.features, 0.05, { planificar: p.planificar }, carregarKernel);
        const peca = pecaAtual();
        if (peca) solidosComponentes.set(p.chave, peca);
        malhasComponentes.set(p.chave, malhasAtuais());
        ultimoComponente = p.planificar ? null : p.chave;
        if (!p.planificar && p.features.some((f) => f.tipo === "aeronave" && !f.suprimida && f.unir !== "sempre")) aeronaves.set(p.chave, p.features);
        const m = r.malha;
        // planificado: linhas de dobra e o plano da chapa (a vista olha de cima da maior face plana)
        const extra = p.planificar && peca ? { dobras: (r.referencias.find((x) => x.id === "__dobras") as { linhas?: Vec3[][] } | undefined)?.linhas ?? [], plano: planoDaChapa(peca) } : {};
        enviar(
          { tipo: "resposta", seq: p.seq, dados: { malha: m, topologia: r.topologia, coresFaces: r.coresFaces, corpos: r.corpos, volume: r.volume, erros: r.erros, facesPorRecurso: r.facesPorRecurso, suportes: r.suportes, planos: r.referencias.filter((x) => x.tipo === "plano"), ...extra } },
          m ? [m.vertices.buffer, m.normais.buffer, m.triangulos.buffer, m.arestas.buffer, m.faces.buffer, m.gruposArestas.buffer] : [],
        );
        break;
      }
    }
  } catch (e) {
    // exportar/medir/massa também podem derrubar o kernel: recarrega para a próxima vez
    if (ehFatal(e)) await carregarKernel().catch(() => {});
    enviar({ tipo: "erro", seq: p.seq, mensagem: ehFatal(e) ? "O kernel falhou nesta operação e foi reiniciado: tente de novo." : e instanceof Error ? e.message : String(e) });
  }
};
