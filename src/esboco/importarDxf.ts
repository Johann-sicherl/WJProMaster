// Importar DXF como esboço (lacuna 2 de comparacao-comandos.md §18). Leitor DXF ASCII próprio, sem
// dependência: LINE, ARC, CIRCLE, LWPOLYLINE/POLYLINE (com bojo), SPLINE, ELLIPSE e POINT. O resto vira
// relatório ("não suportadas"), nunca falha em silêncio. Puro: roda no navegador e nos testes em Node.
//
// Pontos de extremidade a menos de `tol` mm ficam o MESMO ponto do esboço (contorno fecha e extruda; não há
// relação redundante possível). As pontas de arco de elipse (criadas pela própria elipse) ganham Coincidente.

import type { FeatureEsboco } from "../model";
import * as op from "./operacoes";
import { dist, type P2 } from "./geometria";

// ---------- leitura ----------

export interface PontoPoli {
  x: number;
  y: number;
  /** Bojo do trecho que sai deste vértice: tan(¼ do ângulo); + anti-horário, − horário. */
  bojo: number;
}

type Corpo =
  | { tipo: "LINE"; a: P2; b: P2 }
  | { tipo: "CIRCLE"; c: P2; r: number }
  /** Ângulos em graus, anti-horário. */
  | { tipo: "ARC"; c: P2; r: number; a0: number; a1: number }
  | { tipo: "POLY"; pts: PontoPoli[]; fechada: boolean }
  | { tipo: "SPLINE"; grau: number; nos: number[]; ctrl: P2[]; pesos: number[]; ajuste: P2[]; fechada: boolean }
  /** `maior` = vetor do centro à ponta do eixo maior; `razao` = menor/maior; parâmetros em radianos. */
  | { tipo: "ELLIPSE"; c: P2; maior: P2; razao: number; t0: number; t1: number }
  | { tipo: "POINT"; p: P2 };

export type EntDxf = Corpo & { camada: string };

export interface DxfLido {
  /** Código de $INSUNITS (0 ou ausente = sem unidade). */
  unidade: number;
  ents: EntDxf[];
  /** Entidades que não sabemos importar (tipo e camada). */
  nao: { tipo: string; camada: string }[];
  /** Camadas com a quantidade de entidades suportadas (`ok`) e não suportadas (`nao`). */
  camadas: Map<string, { ok: number; nao: number }>;
}

/** Fator para mm de cada código de $INSUNITS que sabemos converter. */
export const MM_POR_INSUNITS: Record<number, number> = {
  1: 25.4, 2: 304.8, 3: 1609344, 4: 1, 5: 10, 6: 1000, 7: 1e6, 9: 0.0254, 10: 914.4, 13: 0.001, 14: 100,
};
/** Nomes das unidades (para a lista da janela e o aviso). */
export const UNIDADES_DXF: { codigo: number; nome: string; mm: number }[] = [
  { codigo: 4, nome: "milímetro (mm)", mm: 1 },
  { codigo: 5, nome: "centímetro (cm)", mm: 10 },
  { codigo: 6, nome: "metro (m)", mm: 1000 },
  { codigo: 1, nome: "polegada (in)", mm: 25.4 },
  { codigo: 2, nome: "pé (ft)", mm: 304.8 },
  { codigo: 9, nome: "milésimo de polegada (mil)", mm: 0.0254 },
  { codigo: 13, nome: "micrômetro (µm)", mm: 0.001 },
];
/** Unidade da lista que corresponde ao $INSUNITS (mm quando o arquivo não declara ou não conhecemos). */
export function unidadeDoArquivo(l: Pick<DxfLido, "unidade">): { codigo: number; declarada: boolean } {
  return UNIDADES_DXF.some((u) => u.codigo === l.unidade) ? { codigo: l.unidade, declarada: true } : { codigo: 4, declarada: false };
}

type Par = [number, string];

const num = (v: string | undefined, padrao = 0) => {
  const n = v === undefined ? NaN : parseFloat(v);
  return Number.isFinite(n) ? n : padrao;
};
const valor = (ps: Par[], c: number) => ps.find((p) => p[0] === c)?.[1];

export function lerDxf(texto: string): DxfLido {
  if (/^AutoCAD Binary DXF/.test(texto)) throw new Error("DXF binário: salve o desenho como DXF ASCII (texto) no CAD de origem.");
  if (/^AC10\d\d/.test(texto)) throw new Error("Este arquivo é um DWG, não um DXF. DWG ainda não é importado: salve como DXF no CAD de origem.");
  const linhas = texto.split(/\r?\n/);
  const pares: Par[] = [];
  for (let i = 0; i + 1 < linhas.length; i += 2) {
    const c = parseInt(linhas[i].trim(), 10);
    if (!Number.isFinite(c)) {
      if (!linhas[i].trim() && !linhas[i + 1]?.trim()) continue;
      throw new Error(`Não parece um DXF (linha ${i + 1}: esperava um código numérico).`);
    }
    pares.push([c, linhas[i + 1].trim()]);
  }
  if (!pares.length) throw new Error("O arquivo está vazio.");

  let unidade = 0;
  const brutos: { tipo: string; ps: Par[] }[] = [];
  let secao = "";
  for (let i = 0; i < pares.length; i++) {
    const [c, v] = pares[i];
    if (c === 0 && v === "SECTION") {
      secao = pares[i + 1]?.[0] === 2 ? pares[i + 1][1] : "";
      continue;
    }
    if (c === 0 && v === "ENDSEC") {
      secao = "";
      continue;
    }
    if (secao === "HEADER" && c === 9 && v === "$INSUNITS") unidade = Math.round(num(pares[i + 1]?.[1]));
    if (secao === "ENTITIES" && c === 0) {
      const ps: Par[] = [];
      let j = i + 1;
      while (j < pares.length && pares[j][0] !== 0) ps.push(pares[j++]);
      brutos.push({ tipo: v, ps });
      i = j - 1;
    }
  }
  if (!brutos.length && !pares.some((p) => p[0] === 0 && p[1] === "ENTITIES") && !pares.some((p) => p[0] === 2 && p[1] === "ENTITIES"))
    throw new Error("Não achei a seção ENTITIES: o arquivo não parece um DXF de desenho.");

  const ents: EntDxf[] = [];
  const nao: DxfLido["nao"] = [];
  const camadas = new Map<string, { ok: number; nao: number }>();
  const marca = (camada: string, ok: boolean) => {
    const k = camadas.get(camada) ?? { ok: 0, nao: 0 };
    k[ok ? "ok" : "nao"]++;
    camadas.set(camada, k);
  };
  const recusa = (tipo: string, camada: string) => {
    nao.push({ tipo, camada });
    marca(camada, false);
  };
  const aceita = (corpo: Corpo, camada: string) => {
    ents.push({ ...corpo, camada });
    marca(camada, true);
  };
  // normal da extrusão com z < 0: o desenho do ARC/CIRCLE/LWPOLYLINE está espelhado em x
  const espelhado = (ps: Par[]) => num(valor(ps, 230), 1) < 0;
  const esp = (p: P2, e: boolean): P2 => (e ? { x: -p.x, y: p.y } : p);

  for (let i = 0; i < brutos.length; i++) {
    const { tipo, ps } = brutos[i];
    const camada = valor(ps, 8) ?? "0";
    const g = (c: number, padrao = 0) => num(ps.find((p) => p[0] === c)?.[1], padrao);
    if (ps.some((p) => p[0] === 67 && p[1] === "1")) {
      recusa(`${tipo} (espaço do papel)`, camada);
      continue;
    }
    switch (tipo) {
      case "LINE":
        aceita({ tipo: "LINE", a: { x: g(10), y: g(20) }, b: { x: g(11), y: g(21) } }, camada);
        break;
      case "POINT":
        aceita({ tipo: "POINT", p: { x: g(10), y: g(20) } }, camada);
        break;
      case "CIRCLE": {
        const e = espelhado(ps);
        aceita({ tipo: "CIRCLE", c: esp({ x: g(10), y: g(20) }, e), r: g(40) }, camada);
        break;
      }
      case "ARC": {
        const e = espelhado(ps);
        const a0 = g(50), a1 = g(51);
        // espelhar em x troca o sentido: início e fim trocam de lugar
        aceita(
          e
            ? { tipo: "ARC", c: esp({ x: g(10), y: g(20) }, true), r: g(40), a0: 180 - a1, a1: 180 - a0 }
            : { tipo: "ARC", c: { x: g(10), y: g(20) }, r: g(40), a0, a1 },
          camada,
        );
        break;
      }
      case "LWPOLYLINE": {
        const e = espelhado(ps);
        const pts: PontoPoli[] = [];
        for (const [c, v] of ps) {
          if (c === 10) pts.push({ x: num(v), y: 0, bojo: 0 });
          else if (c === 20 && pts.length) pts[pts.length - 1].y = num(v);
          else if (c === 42 && pts.length) pts[pts.length - 1].bojo = num(v);
        }
        aceita({ tipo: "POLY", pts: e ? pts.map((q) => ({ x: -q.x, y: q.y, bojo: -q.bojo })) : pts, fechada: (g(70) & 1) === 1 }, camada);
        break;
      }
      case "POLYLINE": {
        // vértices vêm nas entidades seguintes, até o SEQEND
        const flags = g(70);
        const verts: Par[][] = [];
        let k = i + 1;
        while (k < brutos.length && brutos[k].tipo === "VERTEX") verts.push(brutos[k++].ps);
        if (brutos[k]?.tipo === "SEQEND") k++;
        i = k - 1;
        if (flags & (8 | 16 | 64)) {
          recusa(flags & 64 ? "POLYLINE (malha de faces)" : flags & 16 ? "POLYLINE (malha 3D)" : "POLYLINE 3D", camada);
          break;
        }
        const e = espelhado(ps);
        const pts: PontoPoli[] = [];
        for (const v of verts) {
          const vf = num(v.find((p) => p[0] === 70)?.[1]);
          if (vf & 16) continue; // ponto de controle da spline-fit: não é vértice do desenho
          const x = num(v.find((p) => p[0] === 10)?.[1]), y = num(v.find((p) => p[0] === 20)?.[1]);
          const b = num(v.find((p) => p[0] === 42)?.[1]);
          pts.push(e ? { x: -x, y, bojo: -b } : { x, y, bojo: b });
        }
        if (flags & (2 | 4)) {
          recusa("POLYLINE (curva ajustada)", camada);
          break;
        }
        aceita({ tipo: "POLY", pts, fechada: (flags & 1) === 1 }, camada);
        break;
      }
      case "SPLINE": {
        const nos: number[] = [], pesos: number[] = [], ctrl: P2[] = [], ajuste: P2[] = [];
        for (const [c, v] of ps) {
          if (c === 40) nos.push(num(v));
          else if (c === 41) pesos.push(num(v, 1));
          else if (c === 10) ctrl.push({ x: num(v), y: 0 });
          else if (c === 20 && ctrl.length) ctrl[ctrl.length - 1].y = num(v);
          else if (c === 11) ajuste.push({ x: num(v), y: 0 });
          else if (c === 21 && ajuste.length) ajuste[ajuste.length - 1].y = num(v);
        }
        aceita({ tipo: "SPLINE", grau: g(71, 3), nos, ctrl, pesos, ajuste, fechada: (g(70) & 1) === 1 }, camada);
        break;
      }
      case "ELLIPSE": {
        const normal = num(valor(ps, 230), 1);
        let t0 = g(41, 0), t1 = g(42, Math.PI * 2);
        if (normal < 0) [t0, t1] = [-t1, -t0]; // sentido invertido: o mesmo trecho visto de +Z
        aceita({ tipo: "ELLIPSE", c: { x: g(10), y: g(20) }, maior: { x: g(11), y: g(21) }, razao: g(40, 1), t0, t1 }, camada);
        break;
      }
      case "VERTEX":
      case "SEQEND":
        break;
      default:
        recusa(tipo, camada);
    }
  }
  return { unidade, ents, nao, camadas };
}

// ---------- conversão em geometria do esboço ----------

export type OrigemDxf = "arquivo" | "canto" | "centro";

export interface OpcoesImportarDxf {
  /** mm por unidade do desenho. */
  fator: number;
  /** Camadas a importar. */
  camadas: Set<string>;
  /** "arquivo" = (0, 0) do DXF na origem do esboço; "canto" = canto inferior esquerdo do desenho; "centro" = centro da caixa. */
  origem: OrigemDxf;
  /** Pontas de curvas a menos disto (mm) viram o mesmo ponto. */
  tol: number;
}

export interface RelatorioDxf {
  linhas: number;
  arcos: number;
  circulos: number;
  splines: number;
  elipses: number;
  pontos: number;
  /** Splines definidas por pontos de controle (NURBS): viram spline por pontos da curva (aproximação). */
  splinesAproximadas: number;
  /** Pontas unidas (pontos que ficaram o mesmo ponto do esboço). */
  unidas: number;
  /** Entidades repetidas (mesma curva duas vezes) que foram ignoradas. */
  repetidas: number;
  /** Entidades de comprimento/raio quase nulo, ignoradas. */
  degeneradas: number;
  /** Não suportadas nas camadas escolhidas, por tipo. */
  naoSuportadas: Map<string, number>;
  total: number;
  /** Caixa do que entrou (mm, já com o deslocamento de origem). */
  caixa: { x0: number; y0: number; x1: number; y1: number } | null;
}

/** Quantidade máxima de entidades de uma importação (o solver trava acima disso). */
export const LIMITE_ENTIDADES_DXF = 5000;

type Prim =
  | { t: "linha"; a: P2; b: P2 }
  /** Arco anti-horário de `ini` a `fim` em torno de `c`. */
  | { t: "arco"; c: P2; ini: P2; fim: P2 }
  | { t: "circulo"; c: P2; r: number }
  | { t: "spline"; pts: P2[]; fechada: boolean; aproximada: boolean }
  | { t: "elipse"; c: P2; maior: P2; b: number; t0: number; t1: number; inteira: boolean }
  | { t: "ponto"; p: P2 };

const DOIS_PI = Math.PI * 2;
const ang = (c: P2, p: P2) => Math.atan2(p.y - c.y, p.x - c.x);
const polar = (c: P2, r: number, a: number): P2 => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });

/** Trecho de polilinha p0→p1 com bojo: linha ou arco (anti-horário, ini→fim). */
function trecho(p0: P2, p1: P2, bojo: number, saida: Prim[]) {
  const corda = dist(p0, p1);
  if (corda < 1e-12) return;
  if (Math.abs(bojo) < 1e-9) return void saida.push({ t: "linha", a: p0, b: p1 });
  const d = (corda / 2) * ((1 - bojo * bojo) / (2 * bojo)); // distância do meio da corda ao centro (+ = esquerda)
  const m = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
  const c = { x: m.x - ((p1.y - p0.y) / corda) * d, y: m.y + ((p1.x - p0.x) / corda) * d };
  saida.push(bojo > 0 ? { t: "arco", c, ini: p0, fim: p1 } : { t: "arco", c, ini: p1, fim: p0 });
}

/** Spline NURBS (de Boor, com pesos) amostrada em n pontos; null se os nós não batem com os pontos de controle. */
function amostrarNurbs(grau: number, U: number[], P: P2[], W: number[], n: number): P2[] | null {
  const m = P.length;
  if (grau < 1 || m < grau + 1 || U.length !== m + grau + 1) return null;
  const w = W.length === m ? W : P.map(() => 1);
  const u0 = U[grau], u1 = U[m];
  if (!(u1 > u0)) return null;
  const saida: P2[] = [];
  for (let s = 0; s <= n; s++) {
    const u = u0 + ((u1 - u0) * s) / n;
    let k = grau;
    while (k < m - 1 && u >= U[k + 1]) k++;
    const d = Array.from({ length: grau + 1 }, (_, j) => {
      const i = j + k - grau;
      return { x: P[i].x * w[i], y: P[i].y * w[i], w: w[i] };
    });
    for (let r = 1; r <= grau; r++) {
      for (let j = grau; j >= r; j--) {
        const den = U[j + 1 + k - r] - U[j + k - grau];
        const a = den === 0 ? 0 : (u - U[j + k - grau]) / den;
        d[j] = { x: (1 - a) * d[j - 1].x + a * d[j].x, y: (1 - a) * d[j - 1].y + a * d[j].y, w: (1 - a) * d[j - 1].w + a * d[j].w };
      }
    }
    const f = d[grau];
    if (!(Math.abs(f.w) > 1e-12)) return null;
    saida.push({ x: f.x / f.w, y: f.y / f.w });
  }
  return saida;
}

/** Entidades do DXF nas camadas escolhidas, em mm (ainda sem o deslocamento de origem). */
function primitivas(l: DxfLido, o: OpcoesImportarDxf, rel: RelatorioDxf): Prim[] {
  const f = o.fator;
  const S = (p: P2): P2 => ({ x: p.x * f, y: p.y * f });
  const saida: Prim[] = [];
  for (const e of l.ents) {
    if (!o.camadas.has(e.camada)) continue;
    switch (e.tipo) {
      case "LINE": {
        const a = S(e.a), b = S(e.b);
        if (dist(a, b) < 1e-9) rel.degeneradas++;
        else saida.push({ t: "linha", a, b });
        break;
      }
      case "POINT":
        saida.push({ t: "ponto", p: S(e.p) });
        break;
      case "CIRCLE":
        if (e.r * f < 1e-9) rel.degeneradas++;
        else saida.push({ t: "circulo", c: S(e.c), r: e.r * f });
        break;
      case "ARC": {
        const c = S(e.c), r = e.r * f;
        let a0 = (e.a0 * Math.PI) / 180, a1 = (e.a1 * Math.PI) / 180;
        while (a1 <= a0) a1 += DOIS_PI;
        if (r < 1e-9) rel.degeneradas++;
        else if (a1 - a0 > DOIS_PI - 1e-9) saida.push({ t: "circulo", c, r });
        else saida.push({ t: "arco", c, ini: polar(c, r, a0), fim: polar(c, r, a1) });
        break;
      }
      case "POLY": {
        const pts = e.pts.map((q) => ({ p: S(q), bojo: q.bojo }));
        const n = pts.length;
        for (let i = 0; i + 1 < n; i++) trecho(pts[i].p, pts[i + 1].p, pts[i].bojo, saida);
        if (e.fechada && n > 2) trecho(pts[n - 1].p, pts[0].p, pts[n - 1].bojo, saida);
        if (n < 2) rel.degeneradas++;
        break;
      }
      case "SPLINE": {
        let pts: P2[] | null = null, aprox = false;
        if (e.ajuste.length >= 2) pts = e.ajuste.map(S);
        else {
          pts = amostrarNurbs(e.grau, e.nos, e.ctrl, e.pesos, Math.min(120, Math.max(12, e.ctrl.length * 3)));
          aprox = true;
          if (!pts && e.ctrl.length >= 2) pts = e.ctrl.map(S); // nós inválidos: passa pelos pontos de controle
          else if (pts) pts = pts.map(S);
        }
        if (!pts || pts.length < 2) rel.degeneradas++;
        else if (pts.length === 2) saida.push({ t: "linha", a: pts[0], b: pts[1] });
        else saida.push({ t: "spline", pts, fechada: e.fechada && dist(pts[0], pts[pts.length - 1]) < Math.max(o.tol, 1e-6), aproximada: aprox });
        break;
      }
      case "ELLIPSE": {
        const maior = S(e.maior);
        const a = Math.hypot(maior.x, maior.y);
        if (a < 1e-9 || e.razao <= 1e-6) {
          rel.degeneradas++;
          break;
        }
        const razao = Math.min(1, e.razao);
        let t0 = e.t0, t1 = e.t1;
        while (t1 <= t0) t1 += DOIS_PI;
        const inteira = t1 - t0 > DOIS_PI - 1e-6;
        saida.push({ t: "elipse", c: S(e.c), maior: { x: S(e.c).x + maior.x, y: S(e.c).y + maior.y }, b: a * razao, t0, t1, inteira });
        break;
      }
    }
  }
  return saida;
}

/** Caixa que contém a primitiva (arcos e elipses amostrados). */
function caixaDe(prims: Prim[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ac = (p: P2) => {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  };
  for (const p of prims) {
    switch (p.t) {
      case "linha": ac(p.a); ac(p.b); break;
      case "ponto": ac(p.p); break;
      case "circulo": ac({ x: p.c.x - p.r, y: p.c.y - p.r }); ac({ x: p.c.x + p.r, y: p.c.y + p.r }); break;
      case "arco": {
        const r = dist(p.c, p.ini), a0 = ang(p.c, p.ini);
        let a1 = ang(p.c, p.fim);
        while (a1 <= a0) a1 += DOIS_PI;
        ac(p.ini); ac(p.fim);
        for (let q = Math.ceil(a0 / (Math.PI / 2)); q * (Math.PI / 2) < a1; q++) ac(polar(p.c, r, q * (Math.PI / 2)));
        break;
      }
      case "spline": p.pts.forEach(ac); break;
      case "elipse": {
        const u = { x: p.maior.x - p.c.x, y: p.maior.y - p.c.y }, a = Math.hypot(u.x, u.y);
        const ux = u.x / a, uy = u.y / a;
        for (let i = 0; i <= 96; i++) {
          const t = p.t0 + ((p.t1 - p.t0) * i) / 96;
          ac({ x: p.c.x + ux * a * Math.cos(t) - uy * p.b * Math.sin(t), y: p.c.y + uy * a * Math.cos(t) + ux * p.b * Math.sin(t) });
        }
        break;
      }
    }
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

/**
 * Traz o DXF para o esboço (acrescenta às entidades que já existem). Lança Error com mensagem clara se
 * não houver nada a importar ou houver entidades demais. Não resolve o esboço: o editor chama o solver.
 */
export function importarDxfNoEsboco(esb: FeatureEsboco, l: DxfLido, o: OpcoesImportarDxf): RelatorioDxf {
  const rel: RelatorioDxf = {
    linhas: 0, arcos: 0, circulos: 0, splines: 0, elipses: 0, pontos: 0, splinesAproximadas: 0, unidas: 0, repetidas: 0,
    degeneradas: 0, naoSuportadas: new Map(), total: 0, caixa: null,
  };
  for (const n of l.nao) if (o.camadas.has(n.camada)) rel.naoSuportadas.set(n.tipo, (rel.naoSuportadas.get(n.tipo) ?? 0) + 1);
  const prims = primitivas(l, o, rel);
  if (!prims.length) throw new Error("Nada para importar nas camadas escolhidas" + (rel.naoSuportadas.size ? ` (só entidades não suportadas: ${textoNaoSuportadas(rel)}).` : "."));
  if (prims.length > LIMITE_ENTIDADES_DXF)
    throw new Error(`O desenho tem ${prims.length} entidades (limite ${LIMITE_ENTIDADES_DXF}): escolha menos camadas ou simplifique o DXF no CAD de origem.`);

  const antes = { p: esb.pontos.length, g: esb.geos.length, r: esb.restricoes.length };
  const caixa = caixaDe(prims)!;
  const dx = o.origem === "arquivo" ? 0 : o.origem === "canto" ? -caixa.x0 : -(caixa.x0 + caixa.x1) / 2;
  const dy = o.origem === "arquivo" ? 0 : o.origem === "canto" ? -caixa.y0 : -(caixa.y0 + caixa.y1) / 2;
  const T = (p: P2): P2 => ({ x: p.x + dx, y: p.y + dy });
  rel.caixa = { x0: caixa.x0 + dx, y0: caixa.y0 + dy, x1: caixa.x1 + dx, y1: caixa.y1 + dy };

  // pontas por posição: grade com células do tamanho da tolerância, vizinhas incluídas
  const tol = Math.max(o.tol, 1e-6);
  const grade = new Map<string, { id: string; p: P2 }[]>();
  const cel = (v: number) => Math.floor(v / tol);
  const ponta = (p: P2): string => {
    const cx = cel(p.x), cy = cel(p.y);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const q of grade.get(`${cx + i},${cy + j}`) ?? []) if (dist(q.p, p) <= tol) {
          rel.unidas++;
          return q.id;
        }
    const id = op.ponto(esb, p);
    const k = `${cx},${cy}`;
    grade.set(k, [...(grade.get(k) ?? []), { id, p }]);
    return id;
  };
  const vistos = new Set<string>();
  const novo = (chave: string) => {
    if (vistos.has(chave)) {
      rel.repetidas++;
      return false;
    }
    vistos.add(chave);
    return true;
  };
  const elipsesPontas: string[] = [];

  for (const q of prims) {
    switch (q.t) {
      case "linha": {
        const a = ponta(T(q.a)), b = ponta(T(q.b));
        if (a === b) rel.degeneradas++;
        else if (novo(`L${[a, b].sort()}`)) { op.linha(esb, a, b); rel.linhas++; }
        break;
      }
      case "arco": {
        const ini = ponta(T(q.ini)), fim = ponta(T(q.fim));
        if (ini === fim) rel.degeneradas++;
        else {
          const c = T(q.c);
          if (novo(`A${ini},${fim},${c.x.toFixed(4)},${c.y.toFixed(4)}`)) { op.arco(esb, op.ponto(esb, c), ini, fim); rel.arcos++; }
        }
        break;
      }
      case "circulo": {
        const c = T(q.c);
        if (novo(`C${c.x.toFixed(4)},${c.y.toFixed(4)},${q.r.toFixed(4)}`)) { op.circulo(esb, op.ponto(esb, c), q.r); rel.circulos++; }
        break;
      }
      case "ponto": {
        const p = T(q.p);
        if (novo(`P${p.x.toFixed(4)},${p.y.toFixed(4)}`)) { op.pontoSolto(esb, op.ponto(esb, p)); rel.pontos++; }
        break;
      }
      case "spline": {
        const pts = q.pts.map(T);
        const ids = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? ponta(p) : op.ponto(esb, p)));
        if (q.fechada) ids[ids.length - 1] = ids[0];
        op.spline(esb, ids);
        rel.splines++;
        if (q.aproximada) rel.splinesAproximadas++;
        break;
      }
      case "elipse": {
        const c = op.ponto(esb, T(q.c));
        const maior = T(q.maior);
        const u = { x: maior.x - T(q.c).x, y: maior.y - T(q.c).y }, a = Math.hypot(u.x, u.y);
        if (q.inteira) op.elipse(esb, c, maior, q.b);
        else {
          const ux = u.x / a, uy = u.y / a, C = T(q.c);
          const P = (t: number): P2 => ({ x: C.x + ux * a * Math.cos(t) - uy * q.b * Math.sin(t), y: C.y + uy * a * Math.cos(t) + ux * q.b * Math.sin(t) });
          op.arcoElipse(esb, c, maior, q.b, P(q.t0), P(q.t1));
          const ae = [...esb.geos].reverse().find((x) => x.tipo === "arcoElipse");
          if (ae && ae.tipo === "arcoElipse") elipsesPontas.push(ae.ini, ae.fim);
        }
        rel.elipses++;
        break;
      }
    }
  }

  // pontas dos arcos de elipse: Coincidente com a ponta de outra curva, se houver uma ali
  if (elipsesPontas.length) {
    const pos = new Map(esb.pontos.map((p) => [p.id, p]));
    const proprias = new Set(elipsesPontas);
    for (const id of elipsesPontas) {
      const p = pos.get(id)!;
      const alvo = [...grade.values()].flat().find((q) => !proprias.has(q.id) && dist(q.p, p) <= tol);
      if (alvo) {
        op.restringir(esb, { tipo: "coincidente", a: id, b: alvo.id });
        rel.unidas++;
      }
    }
  }

  rel.total = rel.linhas + rel.arcos + rel.circulos + rel.splines + rel.elipses + rel.pontos;
  if (!rel.total) {
    esb.pontos.length = antes.p;
    esb.geos.length = antes.g;
    esb.restricoes.length = antes.r;
    throw new Error("Nada para importar: as entidades das camadas escolhidas são repetidas ou de tamanho nulo.");
  }
  return rel;
}

export function textoNaoSuportadas(r: Pick<RelatorioDxf, "naoSuportadas">): string {
  return [...r.naoSuportadas].map(([t, n]) => `${n} ${t}`).join(", ");
}

/** Resumo em português do que entrou (e do que ficou de fora), para o aviso e a janela. */
export function resumoImportacao(r: RelatorioDxf): string {
  const partes = [
    r.linhas && `${r.linhas} linha${r.linhas > 1 ? "s" : ""}`,
    r.arcos && `${r.arcos} arco${r.arcos > 1 ? "s" : ""}`,
    r.circulos && `${r.circulos} círculo${r.circulos > 1 ? "s" : ""}`,
    r.splines && `${r.splines} spline${r.splines > 1 ? "s" : ""}`,
    r.elipses && `${r.elipses} elipse${r.elipses > 1 ? "s" : ""}`,
    r.pontos && `${r.pontos} ponto${r.pontos > 1 ? "s" : ""}`,
  ].filter(Boolean);
  let t = `DXF importado: ${partes.join(", ")} (${r.unidas} ponta${r.unidas === 1 ? "" : "s"} unida${r.unidas === 1 ? "" : "s"}).`;
  if (r.splinesAproximadas) t += ` ${r.splinesAproximadas} spline${r.splinesAproximadas > 1 ? "s" : ""} de pontos de controle virou spline por pontos da curva.`;
  if (r.repetidas) t += ` ${r.repetidas} repetida${r.repetidas > 1 ? "s" : ""} ignorada${r.repetidas > 1 ? "s" : ""}.`;
  if (r.degeneradas) t += ` ${r.degeneradas} de tamanho nulo ignorada${r.degeneradas > 1 ? "s" : ""}.`;
  if (r.naoSuportadas.size) t += ` ⚠ Não suportadas (ficaram de fora): ${textoNaoSuportadas(r)}.`;
  return t;
}
