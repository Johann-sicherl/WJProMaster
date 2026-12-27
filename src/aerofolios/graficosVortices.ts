// Malha de vórtices — contas dos gráficos da tela (puro, sem DOM): curvas em ângulo, distribuição na envergadura,
// elíptica de comparação e domínio dos eixos. Marcas e escalas como nas polares (src/aerofolios/graficosPolar.ts).

import type { PontoCurva, PontoEscolhido } from "./contaVortices";
import { marcas, type Dominio, type Ponto } from "./graficosPolar";

export interface SerieVortices {
  rotulo: string;
  cor: string;
  pontos: Ponto[];
  tracejada?: boolean;
  /** marca o ponto pedido */
  destaque?: Ponto;
}

export interface GraficoVortices {
  id: string;
  titulo: string;
  rotuloX: string;
  casasX: number;
  casasY: number;
  series: SerieVortices[];
}

export const CORES_SUPERFICIE = ["#1565c0", "#c4321f", "#2e7d32", "#7b1fa2"];
export const cor = (i: number) => CORES_SUPERFICIE[i % CORES_SUPERFICIE.length];

/** CL × α, CL × CDi e Cm × α. O ponto pedido entra na linha e fica marcado. */
export function graficosDaCurva(curva: readonly PontoCurva[], escolhido: PontoCurva | null): GraficoVortices[] {
  if (!curva.length && !escolhido) return [];
  const todos = [...curva, ...(escolhido && !curva.some((p) => Math.abs(p.alfa - escolhido.alfa) < 1e-6) ? [escolhido] : [])].sort((a, b) => a.alfa - b.alfa);
  const g = (id: string, titulo: string, rotuloX: string, casasX: number, casasY: number, ponto: (p: PontoCurva) => Ponto): GraficoVortices => ({
    id, titulo, rotuloX, casasX, casasY,
    series: [{ rotulo: titulo, cor: cor(0), pontos: todos.map(ponto), destaque: escolhido ? ponto(escolhido) : undefined }],
  });
  return [
    g("mv-cl-alfa", "CL × α", "α (°)", 1, 3, (p) => [p.alfa, p.CL]),
    g("mv-cl-cdi", "CL × CDi", "CDi", 5, 3, (p) => [p.CDi, p.CL]),
    g("mv-cm-alfa", "Cm × α", "α (°)", 1, 4, (p) => [p.alfa, p.Cm]),
  ];
}

/**
 * Carga elíptica com a mesma sustentação da superfície principal: cl·c/c̄ = k·√(1 − (2z/b)²). Só vale com a
 * principal deitada e inteira (simetria).
 */
export function eliptica(p: PontoEscolhido, n = 40): Ponto[] {
  if (!p.simetria || p.superficies[0]?.vertical) return [];
  const b = p.envergadura, k = (4 * p.superficies[0].CL * p.area) / (Math.PI * b * p.corda);
  return Array.from({ length: n + 1 }, (_, i) => {
    // mais pontos perto da ponta, onde a curva cai depressa
    const z = (b / 2) * Math.sin((Math.PI / 2) * (i / n));
    return [z, k * Math.sqrt(Math.max(0, 1 - ((2 * z) / b) ** 2))] as Ponto;
  });
}

/** Carga (cl·c/c̄) e cl de cada faixa ao longo da envergadura, uma curva por superfície. */
export function graficosDaEnvergadura(p: PontoEscolhido): GraficoVortices[] {
  const series = (valor: (f: PontoEscolhido["faixas"][number]) => number): SerieVortices[] =>
    p.superficies.map((s, i) => ({
      rotulo: s.nome, cor: cor(i),
      pontos: p.faixas.filter((f) => f.superficie === i).map((f) => [f.pos, valor(f)] as Ponto).sort((a, b) => a[0] - b[0]),
    }));
  const carga = series((f) => f.carga), ref = eliptica(p);
  if (ref.length) carga.push({ rotulo: "elíptica (mesma sustentação da principal)", cor: "#5e6b78", pontos: ref, tracejada: true });
  return [
    { id: "mv-carga", titulo: "Carga na envergadura (cl·c/c̄)", rotuloX: "envergadura (mm)", casasX: 0, casasY: 3, series: carga },
    { id: "mv-cl-faixa", titulo: "cl local na envergadura", rotuloX: "envergadura (mm)", casasX: 0, casasY: 3, series: series((f) => f.cl) },
  ];
}

export function dominioDe(g: GraficoVortices): Dominio | null {
  const todos = g.series.flatMap((s) => s.pontos);
  if (!todos.length) return null;
  const envergadura = g.id === "mv-carga" || g.id === "mv-cl-faixa";
  const eixo = (k: 0 | 1) => {
    let min = Math.min(...todos.map((q) => q[k])), max = Math.max(...todos.map((q) => q[k]));
    // envergadura da raiz; na distribuição o zero entra, para a carga não parecer maior do que é
    if (envergadura || (g.id === "mv-cl-cdi" && k === 0)) [min, max] = [Math.min(0, min), Math.max(0, max)];
    const m = marcas(min, max, k === 0 && g.id !== "mv-cl-cdi" ? 6 : 5);
    return { m, d: [m[0], m.at(-1)!] as [number, number] };
  };
  const x = eixo(0), y = eixo(1);
  return { x: x.d, y: y.d, marcasX: x.m, marcasY: y.m };
}
