// Contas do arraste de uma parte da Aeronave na vista 3D (docs/funcional/aeronave.md §4.4, fatia A8c). Puras: sem DOM,
// sem kernel e sem three.js. Quem desenha e escuta os ponteiros é src/ui/arrasteAeronave.ts.
//
// Escolhas nossas (não vêm do CAD de referência): encaixe no zero do eixo a até `ENCAIXE_ZERO_PX` da linha de centro,
// passo arredondado pelo zoom (1-2-5, nunca menor que 0,1 mm) e Shift solta os dois.

import type { Vec3 } from "../model";

export type Eixo = "x" | "y" | "z";
export const EIXOS: Eixo[] = ["x", "y", "z"];
export type Posicao = Record<Eixo, number>;
export interface Px { x: number; y: number }

/** ° entre a direção da vista e um eixo para ela valer como de frente, de lado ou de cima. */
const TOLERANCIA_VISTA = 2;
export const ENCAIXE_ZERO_PX = 10;
/** passo ≥ este tanto de pixels na tela */
const PASSO_PX = 3;

/** Os dois eixos da tela quando a vista é de frente, de lado ou de cima; `null` = vista inclinada (setas). */
export function eixosDaVista(dir: Vec3): [Eixo, Eixo] | null {
  const n = Math.hypot(...dir) || 1;
  const i = dir.findIndex((c) => Math.abs(c) / n >= Math.cos((TOLERANCIA_VISTA * Math.PI) / 180));
  return i < 0 ? null : (EIXOS.filter((_, k) => k !== i) as [Eixo, Eixo]);
}

/** Passo do arraste em mm, pelo zoom (`pxPorMm`). */
export function passoDoZoom(pxPorMm: number): number {
  const minimo = PASSO_PX / pxPorMm;
  let decada = 0.1;
  for (;;) {
    for (const m of [1, 2, 5]) {
      const p = Number((decada * m).toPrecision(3));
      if (p >= minimo) return p;
    }
    decada *= 10;
  }
}

const limpo = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

/**
 * Valor de um eixo durante o arraste. Deslocamento menor que meio passo não mexe no valor (arrastar em Y não
 * arredonda um X digitado). `solto` (Shift): sem passo e sem encaixe, a 0,01 mm.
 */
export function valorArrastado(inicial: number, delta: number, pxPorMm: number, solto = false): number {
  if (solto) return Math.abs(delta) < 0.005 ? inicial : limpo(Math.round((inicial + delta) * 100) / 100);
  const passo = passoDoZoom(pxPorMm);
  if (Math.abs(delta) < passo / 2) return inicial;
  const v = inicial + delta;
  return Math.abs(v) <= ENCAIXE_ZERO_PX / pxPorMm ? 0 : limpo(Math.round(v / passo) * passo);
}

/** Posição nova: só os eixos de `deltas` que não estão presos mudam. */
export function posicaoArrastada(
  inicial: Posicao, deltas: Partial<Posicao>, pxPorMm: number, presos: Partial<Record<Eixo, string>> = {}, solto = false,
): Posicao {
  const r = { ...inicial };
  for (const e of EIXOS) if (deltas[e] !== undefined && !presos[e]) r[e] = valorArrastado(inicial[e], deltas[e]!, pxPorMm, solto);
  return r;
}

/** Quanto andar em cada um dos dois eixos (mm) para o ponteiro andar `d` px; `u` e `v` = px na tela por mm de cada eixo. */
export function deltaNoPlano(d: Px, u: Px, v: Px): [number, number] | null {
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-9) return null;
  return [(d.x * v.y - d.y * v.x) / det, (u.x * d.y - u.y * d.x) / det];
}

/** Quanto andar num eixo só (mm); `s` = px na tela por mm dele. `null`: o eixo aponta para a tela. */
export function deltaNoEixo(d: Px, s: Px): number | null {
  const s2 = s.x * s.x + s.y * s.y;
  return s2 < 1e-9 ? null : (d.x * s.x + d.y * s.y) / s2;
}

// ---------- o que se move junto ----------

export interface FacesDoArraste {
  /** acompanham o ponteiro */
  mover: number[];
  /** cópia espelhada: acompanham com o Z ao contrário */
  espelho: number[];
  /** somem durante o arraste (carenagens ligadas à parte) */
  ocultar: number[];
}

export interface DadosDasFaces {
  parte: { id: string; tipo: "asa" | "fuselagem" };
  /** carenagens ligadas à parte */
  carenagens: string[];
  /** as outras asas e fuselagens do documento: um corpo que as contém não é levado inteiro */
  outras: string[];
  /** `ResultadoRegeneracao.facesPorRecurso` */
  facesPorRecurso: Record<string, number[]>;
  /** `ResultadoRegeneracao.corpos` */
  corpos: { faces: number[] }[];
  /** nome persistente de cada face (`topologia.faces[i].nome`) */
  nomes: (string | undefined)[];
}

/**
 * Faces que andam e que somem. O corpo da parte vai inteiro (com filetes e o que mais for dela); se ela foi unida a
 * outra, vão só as faces dela. A cópia de `espelhar` é reconhecida pelo nome: M no fim na Asa, E na fuselagem.
 */
export function facesDaParte(d: DadosDasFaces): FacesDoArraste {
  const daParte = (id: string) => {
    const s = new Set(d.facesPorRecurso[id] ?? []);
    d.nomes.forEach((n, i) => { if (n?.startsWith(`${id}:`)) s.add(i); });
    return s;
  };
  const proprias = daParte(d.parte.id);
  const outras = new Set(d.outras.flatMap((id) => [...daParte(id)]));
  const sufixo = d.parte.tipo === "asa" ? "M" : "E";
  const eCopia = (i: number) => !!d.nomes[i]?.startsWith(`${d.parte.id}:`) && d.nomes[i]!.endsWith(sufixo);
  const mover = new Set<number>(), espelho = new Set<number>(), ocultar = new Set<number>();
  const semCorpo = new Set(proprias);
  for (const c of d.corpos) {
    const minhas = c.faces.filter((i) => proprias.has(i));
    if (!minhas.length) continue;
    minhas.forEach((i) => semCorpo.delete(i));
    if (c.faces.some((i) => outras.has(i))) {
      for (const i of minhas) (eCopia(i) ? espelho : mover).add(i);
    } else {
      // corpo só desta parte: a cópia é um corpo à parte, decidido pela maioria dos nomes
      const nomeadas = minhas.filter((i) => d.nomes[i]?.startsWith(`${d.parte.id}:`));
      const copia = nomeadas.length > 0 && nomeadas.filter(eCopia).length * 2 > nomeadas.length;
      for (const i of c.faces) (copia ? espelho : mover).add(i);
    }
  }
  for (const i of semCorpo) (eCopia(i) ? espelho : mover).add(i);
  for (const id of d.carenagens) {
    const dela = daParte(id);
    for (const c of d.corpos) if (c.faces.some((i) => dela.has(i)) && !c.faces.some((i) => outras.has(i) || proprias.has(i))) c.faces.forEach((i) => ocultar.add(i));
    dela.forEach((i) => ocultar.add(i));
  }
  for (const i of ocultar) { mover.delete(i); espelho.delete(i); }
  return { mover: [...mover], espelho: [...espelho], ocultar: [...ocultar] };
}

export const textoPosicao = (p: Posicao) =>
  EIXOS.map((e) => `${e.toUpperCase()} ${p[e].toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`).join(" · ");
