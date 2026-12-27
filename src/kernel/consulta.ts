// Consulta de distância que não prende memória. O BRepExtrema_DistShapeShape do OpenCascade guarda de 3 a 6 KB para
// sempre a cada objeto usado e apagado (não tem Clear(), e trocar a forma antes de apagar não adianta), e o rastreador
// de faces usa centenas por reconstrução. Carregar outra forma no mesmo objeto solta a anterior: por isso delete()
// devolve o objeto para o próximo uso em vez de apagar. Mesmos métodos do DistanceQuery do replicad.
import { getOC, makeVertex, type AnyShape, type Vertex } from "replicad";

interface Nativa {
  LoadS1(f: unknown): void;
  LoadS2(f: unknown): void;
  Perform(): void;
  Value(): number;
}

/** Objetos parados do kernel atual, carregados com um ponto só para não segurar a peça. */
let parados: { oc: unknown; livres: Nativa[]; ponto: Vertex } | null = null;
function reserva() {
  const oc = getOC();
  // kernel recarregado (pane): os do módulo antigo não servem mais
  if (parados?.oc !== oc) parados = { oc, livres: [], ponto: makeVertex([0, 0, 0]) };
  return parados;
}

export class ConsultaDistancia {
  private nativa: Nativa | null;
  private oc = getOC();
  constructor(forma: AnyShape) {
    this.nativa = reserva().livres.pop() ?? new (this.oc as unknown as { BRepExtrema_DistShapeShape: new () => Nativa }).BRepExtrema_DistShapeShape();
    this.nativa.LoadS1(forma.wrapped);
  }
  distanceTo(forma: AnyShape): number {
    const q = this.nativa;
    if (!q) throw new Error("Consulta de distância já liberada.");
    try {
      q.LoadS2(forma.wrapped);
      q.Perform();
      return q.Value();
    } catch (e) {
      this.nativa = null; // estado incerto depois de um erro do kernel: não volta para a reserva
      throw e;
    }
  }
  /** Libera a consulta (chamar sempre: o coletor de lixo não devolve o objeto à reserva). */
  delete() {
    const q = this.nativa, r = reserva();
    this.nativa = null;
    if (!q || r.oc !== this.oc) return;
    try {
      q.LoadS1(r.ponto.wrapped);
      q.LoadS2(r.ponto.wrapped);
      r.livres.push(q);
    } catch {
      /* kernel em pane: descarta (não esconde o erro que trouxe até aqui) */
    }
  }
}
