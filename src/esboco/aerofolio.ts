// Entidade `aerofolio` do esboço (docs/funcional/aerofolios.md §6): dos dois pontos da corda e do perfil guardado
// sai o contorno exato, em B-splines cúbicas (as mesmas da Asa), com a reta da fuga e, na metade, a da corda.
// O solver só conhece os dois pontos. Sem DOM nem kernel.

import type { FeatureEsboco, GeoEsboco, PerfilEsboco } from "../model";
import { abrirFuga, aberturaFuga, FUGA_FECHADA, nosDaSecao, polosDaSecao } from "../aerofolios/asa";
import { ErroAerofolio, type P2 as Par } from "../aerofolios/curva";
import { TOL_SIMETRICO } from "../aerofolios/grandezas";

interface P2 { x: number; y: number }
export type GeoAerofolio = Extract<GeoEsboco, { tipo: "aerofolio" }>;

/** B-spline cúbica C² em [0, 1]: nós simples, pontas com multiplicidade 4. */
export interface BSpline2 { polos: P2[]; nos: number[] }

/** Parte do contorno: dá o nome persistente da face que ela gera. */
export type ParteAerofolio = "extradorso" | "fuga" | "intradorso" | "corda";
export interface TrechoAerofolio {
  parte: ParteAerofolio;
  trecho: { tipo: "linha"; a: P2; b: P2 } | ({ tipo: "bspline"; a: P2; b: P2 } & BSpline2);
}

/** Corda menor que isto (mm) não tem direção nem perfil. */
export const CORDA_MINIMA = 1e-3;
export const FUGA_PADRAO = 0.8;

/** Motivo para recusar a metade (perfil arqueado); null = simétrico. */
/**
 * Perfil que gira na revolução. O simétrico volta igual; do arqueado fica a espessura (medida na vertical, em cada ponto da
 * corda) sem a curvatura, porque o corpo girado tem um raio só em cada X. Interpola em √x: junto ao nariz, y anda com √x.
 */
export function perfilDaRevolucao(p: PerfilEsboco): PerfilEsboco {
  if (!motivoMetade(p)) return p;
  const lado = (l: PerfilEsboco["extradorso"]) => {
    const s: number[] = [], y: number[] = [];
    for (const [px, py] of l) {
      const v = Math.sqrt(Math.max(0, px));
      if (s.length && v <= s[s.length - 1]) continue;
      s.push(v);
      y.push(py);
    }
    return (x: number) => {
      const v = Math.sqrt(x);
      let i = 1;
      while (i < s.length - 1 && s[i] < v) i++;
      const t = Math.max(0, Math.min(1, (v - s[i - 1]) / (s[i] - s[i - 1])));
      return y[i - 1] + t * (y[i] - y[i - 1]);
    };
  };
  const cima = lado(p.extradorso), baixo = lado(p.intradorso);
  const xs = [0];
  for (const [x] of p.extradorso) if (x > xs[xs.length - 1] && x < 1 - 1e-6) xs.push(x);
  xs.push(1); // no arqueado a fuga cai um triz fora do fim da corda (1,00008), e o corpo não fecharia
  const meia = xs.map((x): [number, number] => [x, x === 0 ? 0 : Math.max(x === 1 ? 0 : 1e-6, (cima(x) - baixo(x)) / 2)]);
  return { ...p, extradorso: meia, intradorso: meia.map(([x, y]): [number, number] => [x, y ? -y : 0]) };
}

export function motivoMetade(p: PerfilEsboco): string | null {
  // altura do intradorso no mesmo x (os lados de um arquivo podem não ter os mesmos x)
  const yInt = (x: number) => {
    const l = p.intradorso, i = Math.max(1, l.findIndex((q) => q[0] >= x));
    const [a, b] = x > l[l.length - 1][0] ? [l[l.length - 2], l[l.length - 1]] : [l[i - 1], l[i]];
    return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  };
  // arqueamento = meia soma das alturas, como nas grandezas do catálogo
  const pior = Math.max(...p.extradorso.map(([x, y]) => Math.abs(y + yInt(x)) / 2));
  return pior <= TOL_SIMETRICO ? null
    : `A metade do perfil só existe em perfil simétrico, e "${p.nome}" é arqueado (${(100 * pior).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} % da corda). Use o contorno completo ou um perfil simétrico.`;
}

/** Trechos em sequência, do ataque à fuga pelo extradorso e de volta, com a corda no eixo x (mm). */
function contornoLocal(g: GeoAerofolio, corda: number): TrechoAerofolio[] {
  const s = g.inverter ? -1 : 1;
  const mm = (l: [number, number][]) => l.map(([x, y]): Par => [x * corda, y * corda]);
  const ext0 = mm(g.perfil.extradorso), int0 = mm(g.perfil.intradorso);
  const { ext, int, fuga } = abrirFuga({ ext: ext0, int: int0, fuga: aberturaFuga(ext0, int0) }, Math.max(0, g.fugaMinima));
  const aberta = fuga >= FUGA_FECHADA;
  if (!aberta) {
    const a = ext[ext.length - 1], b = int[int.length - 1];
    ext[ext.length - 1] = int[int.length - 1] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  const po = polosDaSecao(ext, int), nos = nosDaSecao(ext.length);
  const pt = ([x, y]: Par): P2 => ({ x, y: s * y });
  const curva = (parte: ParteAerofolio, l: Par[], n: number[]): TrechoAerofolio => {
    const polos = l.map(pt);
    return { parte, trecho: { tipo: "bspline", a: polos[0], b: polos[polos.length - 1], polos, nos: n } };
  };
  const reta = (parte: ParteAerofolio, a: P2, b: P2): TrechoAerofolio => ({ parte, trecho: { tipo: "linha", a, b } });
  const cima = curva("extradorso", po.ext, nos), topo = cima.trecho.b, ini = cima.trecho.a;
  if (g.metade) {
    if (!aberta) {
      // o fim do extradorso fica em cima da corda (o arredondamento do arquivo não sobra como degrau)
      const c = cima.trecho as BSpline2 & { b: P2 };
      c.b = c.polos[c.polos.length - 1] = { x: topo.x, y: 0 };
      return [cima, reta("corda", c.b, ini)];
    }
    const pe = { x: topo.x, y: 0 };
    return [cima, reta("fuga", topo, pe), reta("corda", pe, ini)];
  }
  const baixo = curva("intradorso", [...po.int].reverse(), nos.map((u) => 1 - u).reverse());
  return aberta ? [cima, reta("fuga", topo, baixo.trecho.a), baixo] : [cima, baixo];
}

/** Contorno exato da entidade, no esboço. Corda nula ou metade de perfil arqueado: erro com o motivo. */
export function contornoAerofolio(g: GeoAerofolio, ba: P2, bf: P2, conferir = true): TrechoAerofolio[] {
  const corda = Math.hypot(bf.x - ba.x, bf.y - ba.y);
  if (!(corda >= CORDA_MINIMA)) throw new ErroAerofolio(`Aerofólio "${g.perfil.nome}": o bordo de ataque e o de fuga estão no mesmo ponto. Afaste os dois para dar a corda.`);
  const motivo = conferir && g.metade ? motivoMetade(g.perfil) : null;
  if (motivo) throw new ErroAerofolio(motivo);
  const c = (bf.x - ba.x) / corda, s = (bf.y - ba.y) / corda;
  const T = (p: P2): P2 => ({ x: ba.x + p.x * c - p.y * s, y: ba.y + p.x * s + p.y * c });
  return contornoLocal(g, corda).map(({ parte, trecho: t }) => ({
    parte, trecho: t.tipo === "linha" ? { ...t, a: T(t.a), b: T(t.b) } : { ...t, a: T(t.a), b: T(t.b), polos: t.polos.map(T) },
  }));
}

/** Ponto e derivada (em `w`) da B-spline na fração `w` (0 a 1) do vão `i` entre dois nós (de Boor). */
export function noVao({ polos, nos }: BSpline2, i: number, w: number): { p: P2; d: P2 } {
  const no = (k: number) => nos[Math.min(nos.length - 1, Math.max(0, k))];
  const u = nos[i] + (nos[i + 1] - nos[i]) * w;
  const q = [0, 1, 2, 3].map((j) => polos[i + j]);
  let d: P2 = { x: 0, y: 0 };
  for (let r = 1; r <= 3; r++) {
    if (r === 3) d = { x: 3 * (q[3].x - q[2].x), y: 3 * (q[3].y - q[2].y) };
    for (let j = 3; j >= r; j--) {
      const a = no(i + j - 3), b = no(i + j + 1 - r), k = (u - a) / (b - a);
      q[j] = { x: q[j - 1].x * (1 - k) + q[j].x * k, y: q[j - 1].y * (1 - k) + q[j].y * k };
    }
  }
  return { p: q[3], d };
}

/** Pontos da B-spline em cada nó e em `div` − 1 pontos entre nós. */
export function avaliarBSpline(b: BSpline2, div = 2): P2[] {
  const out = [b.polos[0]];
  for (let i = 0; i < b.nos.length - 1; i++) for (let k = 1; k <= div; k++) out.push(noVao(b, i, k / div).p);
  return out;
}

/** Perfis com a fuga aberta e fechada no mesmo loft: as fechadas abrem isto (mm), como na Asa. */
export const FUGA_MISTA = 0.1;

/**
 * Esboços de um loft com o mesmo número de trechos no contorno. Com fuga aberta num perfil e fechada noutro, o kernel
 * liga trechos que não se correspondem (sólido válido com o volume errado): as fechadas abrem `FUGA_MISTA`.
 * `abertas` = nomes dos esboços que mudaram. Esboço sem perfil aerodinâmico passa igual.
 */
export function igualarFugas(esbocos: FeatureEsboco[], pontosDe: (e: FeatureEsboco) => Map<string, P2>): { esbocos: FeatureEsboco[]; abertas: string[] } {
  const estados = esbocos.map((e) => {
    const pts = pontosDe(e);
    return perfisDoEsboco(e).map((g) => {
      const a = pts.get(g.ba), b = pts.get(g.bf);
      return { id: g.id, fechada: !!a && !!b && !contornoAerofolio(g, a, b).some((t) => t.parte === "fuga") };
    });
  });
  const todos = estados.flat();
  if (!todos.some((x) => x.fechada) || todos.every((x) => x.fechada)) return { esbocos, abertas: [] };
  const abertas: string[] = [];
  return {
    abertas,
    esbocos: esbocos.map((e, i) => {
      const abrir = new Set(estados[i].filter((x) => x.fechada).map((x) => x.id));
      if (!abrir.size) return e;
      abertas.push(e.nome);
      return { ...e, geos: e.geos.map((g) => (g.tipo === "aerofolio" && abrir.has(g.id) ? { ...g, fugaMinima: FUGA_MISTA } : g)) };
    }),
  };
}

/** Perfis aerodinâmicos do esboço que entram no contorno (os de construção ficam de fora). */
export const perfisDoEsboco = (e: Pick<FeatureEsboco, "geos">) => e.geos.filter((g): g is GeoAerofolio => g.tipo === "aerofolio" && !g.construcao);

/** Contorno para desenhar e tocar. Nunca falha: corda nula vira só os dois pontos. */
export function polilinhaAerofolio(g: GeoAerofolio, ba: P2, bf: P2): P2[] {
  if (!(Math.hypot(bf.x - ba.x, bf.y - ba.y) >= CORDA_MINIMA)) return [ba, bf];
  return contornoAerofolio(g, ba, bf, false).flatMap(({ trecho: t }, i) => (t.tipo === "linha" ? [t.a, t.b] : avaliarBSpline(t)).slice(i ? 1 : 0));
}

/** Tudo o que a ferramenta cria de uma vez: os dois pontos, a linha de construção da corda e o perfil. */
export function criarAerofolio(
  ba: P2, bf: P2, perfil: PerfilEsboco, novoId: () => string, opc: { inverter?: boolean; metade?: boolean; fugaMinima?: number } = {},
): Pick<FeatureEsboco, "pontos" | "geos"> {
  const motivo = opc.metade ? motivoMetade(perfil) : null;
  if (motivo) throw new ErroAerofolio(motivo);
  const a = { id: novoId(), ...ba }, f = { id: novoId(), ...bf };
  return {
    pontos: [a, f],
    geos: [
      { id: novoId(), tipo: "linha", p1: a.id, p2: f.id, construcao: true },
      {
        id: novoId(), tipo: "aerofolio", ba: a.id, bf: f.id, fugaMinima: opc.fugaMinima ?? FUGA_PADRAO,
        perfil: { nome: perfil.nome, extradorso: perfil.extradorso, intradorso: perfil.intradorso },
        ...(opc.inverter && { inverter: true }), ...(opc.metade && { metade: true }),
      },
    ],
  };
}

/** Aparar e deslocar ficam de fora: o resultado deixaria de ser o perfil. */
export const AVISO_APARAR = "O perfil aerodinâmico não pode ser aparado: mude a corda pelos pontos ou pela cota, ou exclua o perfil com Delete.";
export const AVISO_DESLOCAR = "O perfil aerodinâmico não pode ser deslocado: use Casca ou a opção de recurso fino no sólido, ou mude a corda.";
