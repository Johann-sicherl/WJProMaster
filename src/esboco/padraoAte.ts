/**
 * "Aplicar padrão até" do padrão linear de esboço (03/12/2026): a última cópia da direção 1 fica na
 * referência (linha do esboço, eixo ou aresta da peça) + offset, medida ao longo da direção a partir do
 * 1º ponto da semente (o mesmo da cota do passo; no círculo, o centro). Vínculo vivo (decisão do Johann):
 * o solver chama `atualizarPassosAte` a cada resolução, então mover a referência leva as cópias junto.
 * Módulo puro (sem DOM nem solver): usado pelo solver e pelas operações do esboço.
 */
import type { FeatureEsboco, OpcoesPadraoLinear } from "../model";
import { ehCota } from "../model";
import { EIXO_H, EIXO_V, mapaPontos, ORIGEM, pontosDaGeo, type MapaPontos } from "./geometria";

type P = { x: number; y: number };

/** Dois pontos da linha de referência (linha do esboço/aresta projetada ou eixo), ou null. */
function linhaRef(esb: Pick<FeatureEsboco, "geos">, id: string, pts: MapaPontos): [P, P] | null {
  if (id === EIXO_H) return [{ x: 0, y: 0 }, { x: 1, y: 0 }];
  if (id === EIXO_V) return [{ x: 0, y: 0 }, { x: 0, y: 1 }];
  const g = esb.geos.find((x) => x.id === id);
  if (g?.tipo !== "linha") return null;
  const a = pts.get(g.p1), b = pts.get(g.p2);
  return a && b ? [a, b] : null;
}

/** Ponto da semente de onde a distância é medida: o 1º ponto da 1ª curva (ordem do esboço). */
function pontoSemente(esb: Pick<FeatureEsboco, "geos">, semente: string[], pts: MapaPontos): P | null {
  const g = esb.geos.find((x) => semente.includes(x.id));
  const id = g && pontosDaGeo(g)[0];
  if (!id) return null;
  return id === ORIGEM ? { x: 0, y: 0 } : pts.get(id) ?? null;
}

/**
 * Passo (com sinal, ao longo de `ang1`) que leva a instância N1 até a referência + offset, ou null sem
 * referência, com N1 < 2 ou com a referência paralela à direção. Offset positivo passa da referência
 * (mais longe da semente); negativo fica antes dela.
 */
export function passoAte(
  esb: Pick<FeatureEsboco, "geos" | "pontos">, semente: string[], o: OpcoesPadraoLinear, pts: MapaPontos = mapaPontos(esb),
): number | null {
  const n = Math.round(o.n1);
  if (!o.ate1 || n < 2) return null;
  const l = linhaRef(esb, o.ate1, pts), p = pontoSemente(esb, semente, pts);
  if (!l || !p) return null;
  const [a, b] = l;
  const rad = (o.ang1 * Math.PI) / 180;
  const u = { x: Math.cos(rad), y: Math.sin(rad) }, d = { x: b.x - a.x, y: b.y - a.y };
  const comp = Math.hypot(d.x, d.y);
  const den = u.x * d.y - u.y * d.x;
  if (comp < 1e-12 || Math.abs(den) < 1e-9 * comp) return null;
  // p + t·u na reta a + s·d
  const t = ((a.x - p.x) * d.y - (a.y - p.y) * d.x) / den;
  const sinal = t < 0 ? -1 : 1;
  return (sinal * (Math.abs(t) + (o.offset1 ?? 0))) / (n - 1);
}

/**
 * Recalcula o passo dos padrões lineares "até a referência" com as posições de agora: opções do grupo,
 * relações das cópias e a cota (de referência) do passo. Devolve true se algum passo mudou.
 */
export function atualizarPassosAte(esb: FeatureEsboco): boolean {
  const grupos = esb.padroes?.filter((g) => g.tipo === "linear" && g.opc.ate1);
  if (!grupos?.length) return false;
  const pts = mapaPontos(esb);
  let mudou = false;
  for (const g of grupos) {
    if (g.tipo !== "linear") continue;
    const esp = passoAte(esb, g.semente, g.opc, pts);
    if (esp === null) continue;
    g.opc.esp1 = esp;
    const pref = `${g.id}:`;
    const cotas = new Set<string>();
    for (const r of esb.restricoes) {
      if (r.tipo !== "padraoLinear" || !r.inst.startsWith(pref)) continue;
      if (Math.abs(r.esp1 - esp) > 1e-9) mudou = true;
      r.esp1 = esp;
      if (r.cota1) cotas.add(r.cota1);
    }
    for (const c of esb.restricoes) if (cotas.has(c.id) && ehCota(c) && c.referencia) c.valor = Math.abs(esp);
  }
  return mudou;
}
