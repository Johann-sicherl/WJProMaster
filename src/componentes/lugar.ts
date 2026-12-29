// Lugar e massa dos componentes de aeromodelo (docs/global/componentes-aeromodelo.md §3.3 a §3.5). Conta pura.
//
// Giros em graus pela mão direita nos três eixos fixos, X depois Y depois Z: R = Rz · Ry · Rx. O `giro` das partes da
// Aeronave é o contrário (leva +Z para +Y): `lugarDaParte` é o único ponto em que os dois se encontram.

import type { Pose } from "../aeronave/tipos";
import { numeros } from "./base";
import type { Registro, V3 } from "./tipos";

/** mm e graus */
export interface PoseLivre { x: number; y: number; z: number; rx: number; ry: number; rz: number }
/** linhas da matriz de giro */
export type M3 = [V3, V3, V3];
/** Movimento rígido do sistema local para outro: q = r · p + t. */
export interface Lugar { r: M3; t: V3 }

export const PARADO: Lugar = { r: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] };

export const escalar = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const transposta = (m: M3): M3 => [0, 1, 2].map((i) => m.map((l) => l[i])) as M3;
const vezes = (a: M3, b: M3): M3 => { const c = transposta(b); return a.map((l) => c.map((k) => escalar(l, k))) as M3; };

/** Seno e cosseno de um ângulo em graus, exatos nos múltiplos de 90°: caixa alinhada continua alinhada. */
function senoCosseno(g: number): [number, number] {
  const q = g / 90;
  if (Number.isInteger(q)) return ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[((q % 4) + 4) % 4] as [number, number];
  return [Math.sin((g * Math.PI) / 180), Math.cos((g * Math.PI) / 180)];
}

/** Matriz dos giros (°) em X, Y e Z fixos, nessa ordem. */
export function matrizDosGiros([rx, ry, rz]: V3): M3 {
  const [a, A] = senoCosseno(rx), [b, B] = senoCosseno(ry), [c, C] = senoCosseno(rz);
  return vezes([[C, -c, 0], [c, C, 0], [0, 0, 1]], vezes([[B, 0, b], [0, 1, 0], [-b, 0, B]], [[1, 0, 0], [0, A, -a], [0, a, A]]));
}

/** Gira sem deslocar: direções, normais. */
export const girar = (l: Lugar, v: V3): V3 => l.r.map((k) => escalar(k, v)) as V3;
export const aplicar = (l: Lugar, p: V3): V3 => girar(l, p).map((v, i) => v + l.t[i]) as V3;
/** Primeiro `b`, depois `a`. */
export const compor = (a: Lugar, b: Lugar): Lugar => ({ r: vezes(a.r, b.r), t: aplicar(a, b.t) });
export function inverso(l: Lugar): Lugar {
  const r = transposta(l.r);
  return { r, t: r.map((k) => -escalar(k, l.t)) as V3 };
}

export const lugarDaPose = (p: PoseLivre): Lugar => ({ r: matrizDosGiros([p.rx, p.ry, p.rz]), t: [p.x, p.y, p.z] });
/** Asa ou fuselagem → aeronave, com o sentido de giro das partes. */
export const lugarDaParte = (p: Pose): Lugar => ({ r: matrizDosGiros([-p.giro, 0, 0]), t: [p.x, p.y, p.z] });

/** Os números do painel para um lugar. Com `ry` = ±90° há infinitas respostas iguais: sai a de `rz` = 0. */
export function poseDoLugar({ r, t }: Lugar): PoseLivre {
  // + 0 tira o "−0"; a décima segunda casa é ruído de conta
  const g = (s: number, c: number) => Math.round((Math.atan2(s, c) * 180e12) / Math.PI) / 1e12 + 0;
  const cy = Math.hypot(r[0][0], r[1][0]), preso = cy < 1e-9;
  return {
    x: t[0] + 0, y: t[1] + 0, z: t[2] + 0,
    rx: preso ? g(-r[1][2], r[1][1]) : g(r[2][1], r[2][2]), ry: g(-r[2][0], cy), rz: preso ? 0 : g(r[1][0], r[0][0]),
  };
}

/** Prende na parte sem mover: a pose passa a valer no sistema dela. */
export const prenderNaParte = (pose: PoseLivre, parte: Pose): PoseLivre => poseDoLugar(compor(inverso(lugarDaParte(parte)), lugarDaPose(pose)));
/** Solta da parte sem mover: a pose volta a valer no sistema da aeronave. */
export const soltarDaParte = (pose: PoseLivre, parte: Pose): PoseLivre => poseDoLugar(compor(lugarDaParte(parte), lugarDaPose(pose)));

/**
 * O mesmo produto do outro lado de Z = 0 (S · L · S, com S = reflexão em Z). Continua giro de verdade; vira a imagem
 * no espelho porque o gerador é simétrico em Z = 0 local (§2.1).
 */
export const espelharLugar = ({ r, t }: Lugar): Lugar => ({
  r: r.map((l, i) => l.map((v, j) => ((i === 2) !== (j === 2) ? -v : v))) as M3,
  t: [t[0], t[1], -t[2]],
});
/** `espelharLugar` direto nos números do painel. */
export const espelharPose = (p: PoseLivre): PoseLivre => ({ x: p.x, y: p.y, z: 0 - p.z, rx: 0 - p.rx, ry: 0 - p.ry, rz: p.rz });

// ---------- onde cada um está ----------

export interface Colocado {
  id: string;
  pose: PoseLivre;
  espelhar: boolean;
  /** parte a que está preso; com `montadoEm`, vale a do outro componente */
  em?: string;
  montadoEm?: string;
  /** encaixe do componente que o carrega (eixo do motor, estria do servo), no sistema dele; ausente = origem dele */
  encaixe?: Lugar;
}
export type Lado = "original" | "espelho";
/** Uma unidade física na aeronave: componente espelhado dá duas. */
export interface Unidade { id: string; lado: Lado; lugar: Lugar; montadoEm?: { id: string; lado: Lado } }

/**
 * Todas as unidades, no sistema da aeronave. O espelho é sempre do plano Z = 0 dela, depois de aplicada a parte.
 * `soltos`: apontam para parte ou componente que não existe, ou para si mesmos em círculo; a pose valeu na aeronave.
 */
export function unidades(componentes: readonly Colocado[], partes: ReadonlyMap<string, Pose>): { unidades: Unidade[]; soltos: string[] } {
  const porId = new Map(componentes.map((c) => [c.id, c])), prontos = new Map<string, Lugar>(), soltos = new Set<string>(), abertos = new Set<string>();
  const achar = (c: Colocado): Lugar => {
    const feito = prontos.get(c.id);
    if (feito) return feito;
    abertos.add(c.id);
    const mae = c.montadoEm === undefined ? undefined : porId.get(c.montadoEm), parte = c.em === undefined ? undefined : partes.get(c.em);
    let base = PARADO;
    if (c.montadoEm !== undefined) {
      if (mae && !abertos.has(mae.id)) base = compor(achar(mae), c.encaixe ?? PARADO);
      else soltos.add(c.id);
    } else if (parte) base = lugarDaParte(parte);
    else if (c.em !== undefined) soltos.add(c.id);
    abertos.delete(c.id);
    const l = compor(base, lugarDaPose(c.pose));
    prontos.set(c.id, l);
    return l;
  };
  const lista = componentes.flatMap((c): Unidade[] => {
    const lugar = achar(c), mae = c.montadoEm !== undefined && !soltos.has(c.id) ? porId.get(c.montadoEm) : undefined;
    const em = (lado: Lado) => (mae ? { montadoEm: { id: mae.id, lado: mae.espelhar ? lado : ("original" as const) } } : {});
    const u: Unidade = { id: c.id, lado: "original", lugar, ...em("original") };
    return c.espelhar ? [u, { id: c.id, lado: "espelho", lugar: espelharLugar(lugar), ...em("espelho") }] : [u];
  });
  return { unidades: lista, soltos: [...soltos] };
}

// ---------- massa ----------

/** g; `aprox` = a fonte ou a conta diz "≈" */
export interface MassaUsada { massa: number; de: "balanca" | "ficha"; aprox: boolean }

/** Balança → ficha → null (sem dado). Zero, negativo ou texto não é peso. */
export function massaDoComponente(digitada: number | undefined, ficha: Registro | undefined): MassaUsada | null {
  const serve = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
  if (serve(digitada)) return { massa: digitada, de: "balanca", aprox: false };
  const l = ficha ? numeros(ficha, "massa").filter((x) => serve(x.v)) : [];
  // dois pesos diferentes na ficha: não há como saber qual é o deste
  if (!l.length || l.some((x) => x.v !== l[0].v)) return null;
  return { massa: l[0].v, de: "ficha", aprox: l.some((x) => !!x.aprox || x.t === "estimado" || x.t === "calculado") };
}

export interface ComPeso {
  unidade: Unidade;
  /** null = sem dado */
  massa: Pick<MassaUsada, "massa" | "aprox"> | null;
  /** centro de massa no sistema do componente (o do gerador) */
  centro: V3;
}
/** Estrutura gerada OU sólido da peça: o tipo só aceita um, porque os dois nunca se somam. */
export interface BaseDaMassa { de: "estrutura" | "solido"; /** g */ massa: number; /** mm, na aeronave */ centro: V3 }

export interface ResumoDaMassa {
  /** g, só do que tem peso; null = nada tem peso (nunca zero) */
  massa: number | null;
  /** centro do que tem peso, na aeronave */
  centro: V3 | null;
  /** unidades fora da conta */
  semPeso: { id: string; lado: Lado }[];
  /** false: nem estrutura nem sólido entraram */
  comBase: boolean;
  aprox: boolean;
}

export function somarMassas(componentes: readonly ComPeso[], base?: BaseDaMassa): ResumoDaMassa {
  const comBase = !!base && base.massa > 0 && Number.isFinite(base.massa) && base.centro.every(Number.isFinite);
  const parcelas: { massa: number; centro: V3 }[] = comBase ? [base] : [], semPeso: ResumoDaMassa["semPeso"] = [];
  let aprox = false;
  for (const { unidade, massa, centro } of componentes) {
    if (!massa) { semPeso.push({ id: unidade.id, lado: unidade.lado }); continue; }
    parcelas.push({ massa: massa.massa, centro: aplicar(unidade.lugar, centro) });
    aprox ||= massa.aprox;
  }
  const total = parcelas.reduce((s, p) => s + p.massa, 0);
  return {
    massa: parcelas.length ? total : null,
    centro: parcelas.length ? ([0, 1, 2].map((i) => parcelas.reduce((s, p) => s + p.massa * p.centro[i], 0) / total) as V3) : null,
    semPeso, comBase, aprox,
  };
}

/** "≈ 1.240 g + 2 sem peso" */
export function textoDaMassa(r: ResumoDaMassa): string {
  const sem = r.semPeso.length ? `${r.semPeso.length} sem peso` : "";
  if (r.massa === null) return sem || "sem dado";
  const casas = r.massa < 100 ? 1 : 0;
  return `${r.aprox ? "≈ " : ""}${r.massa.toLocaleString("pt-BR", { maximumFractionDigits: casas })} g${sem && ` + ${sem}`}`;
}
