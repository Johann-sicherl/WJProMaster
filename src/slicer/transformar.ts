// WJSlicer3D, ferramentas da mesa (fila 1, 06/12/2026): matemática pura e testada em Node
// (scripts/teste-transformar.ts), sem tela. Caixa do objeto, faces candidatas do "Apoiar na face",
// organizar com opções (espaçamento, auto-girar, alinhar ao Y), alinhar na mesa, giro absoluto
// (ângulos acumulados da peça) e escala por tamanho em mm. Não mexe em tempo nem em massa.

import type { MalhaImpressao } from "./caminhos";
import { matrizEixo, type Mat3 } from "./malha";

// ---------- caixa do objeto ----------

export interface Caixa3 {
  min: [number, number, number];
  max: [number, number, number];
}

export function caixa3D(m: MalhaImpressao): Caixa3 {
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      if (m.pos[i + k] < min[k]) min[k] = m.pos[i + k];
      if (m.pos[i + k] > max[k]) max[k] = m.pos[i + k];
    }
  return { min, max };
}

/**
 * Cantos marcados da caixa: em cada um dos 8 cantos, três traços (um por aresta) de 25 % da medida,
 * entre 1,5 e 15 mm (nunca mais da metade da aresta). Segmentos x1, y1, z1, x2, y2, z2…: 8 × 3 = 24 traços.
 */
export function cantosDaCaixa(min: readonly number[], max: readonly number[]): Float32Array {
  const tam = [0, 1, 2].map((k) => Math.min((max[k] - min[k]) / 2, Math.max(1.5, Math.min(15, (max[k] - min[k]) * 0.25))));
  const seg: number[] = [];
  for (const cx of [0, 1])
    for (const cy of [0, 1])
      for (const cz of [0, 1]) {
        const p = [cx ? max[0] : min[0], cy ? max[1] : min[1], cz ? max[2] : min[2]];
        const sinal = [cx ? -1 : 1, cy ? -1 : 1, cz ? -1 : 1];
        for (let e = 0; e < 3; e++) {
          const q = p.slice();
          q[e] += sinal[e] * tam[e];
          seg.push(...p, ...q);
        }
      }
  return Float32Array.from(seg);
}

// ---------- faces candidatas do "Apoiar na face" ----------

export interface FaceCandidata {
  /** triângulo de maior área do grupo (serve para apoiar) */
  tri: number;
  /** todos os triângulos coplanares do grupo (para destacar) */
  tris: Uint32Array;
  normal: [number, number, number];
  area: number;
}

/**
 * Faces planas em que a peça pode ficar de pé: grupos de triângulos de mesma normal e mesmo plano, com área
 * de pelo menos 1,5 % da superfície (mín. 1 mm²) e **estáveis** (o centro da peça cai dentro da caixa do contato).
 * A face que já está na mesa fica de fora. As `max` maiores, da maior para a menor.
 */
export function facesCandidatas(m: MalhaImpressao, max = 8): FaceCandidata[] {
  const { pos: p, tri } = m, nt = tri.length / 3;
  if (!nt) return [];
  let zmin = Infinity;
  for (let i = 2; i < p.length; i += 3) zmin = Math.min(zmin, p[i]);
  const grupos = new Map<string, { n: [number, number, number]; area: number; tris: number[]; melhor: number; areaMelhor: number }>();
  let total = 0, cx = 0, cy = 0, cz = 0;
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) continue;
    const area = l / 2;
    total += area;
    cx += area * (p[a] + p[b] + p[c]) / 3;
    cy += area * (p[a + 1] + p[b + 1] + p[c + 1]) / 3;
    cz += area * (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
    const n: [number, number, number] = [nx / l, ny / l, nz / l];
    const d = n[0] * p[a] + n[1] * p[a + 1] + n[2] * p[a + 2];
    const k = `${Math.round(n[0] / 0.02)},${Math.round(n[1] / 0.02)},${Math.round(n[2] / 0.02)},${Math.round(d / 0.05)}`;
    const g = grupos.get(k);
    if (g) {
      g.area += area;
      g.tris.push(t);
      if (area > g.areaMelhor) {
        g.areaMelhor = area;
        g.melhor = t;
      }
    } else grupos.set(k, { n, area, tris: [t], melhor: t, areaMelhor: area });
  }
  if (total <= 0) return [];
  const centro = [cx / total, cy / total, cz / total];
  const minimo = Math.max(1, total * 0.015);
  const saida: FaceCandidata[] = [];
  for (const g of [...grupos.values()].sort((a, b) => b.area - a.area)) {
    if (g.area < minimo) break;
    const n = g.n;
    // já está na mesa: normal para baixo e vértices no Z mínimo
    const a0 = tri[g.tris[0] * 3] * 3;
    if (n[2] < -0.9998 && Math.abs(p[a0 + 2] - zmin) < 0.05) continue;
    // base do plano e caixa do contato nessa base
    const ref: [number, number, number] = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    let ux = n[1] * ref[2] - n[2] * ref[1], uy = n[2] * ref[0] - n[0] * ref[2], uz = n[0] * ref[1] - n[1] * ref[0];
    const lu = Math.hypot(ux, uy, uz);
    ux /= lu; uy /= lu; uz /= lu;
    const vx = n[1] * uz - n[2] * uy, vy = n[2] * ux - n[0] * uz, vz = n[0] * uy - n[1] * ux;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const t of g.tris)
      for (let k = 0; k < 3; k++) {
        const q = tri[t * 3 + k] * 3;
        const pu = p[q] * ux + p[q + 1] * uy + p[q + 2] * uz, pv = p[q] * vx + p[q + 1] * vy + p[q + 2] * vz;
        u0 = Math.min(u0, pu); u1 = Math.max(u1, pu); v0 = Math.min(v0, pv); v1 = Math.max(v1, pv);
      }
    const cu = centro[0] * ux + centro[1] * uy + centro[2] * uz, cv = centro[0] * vx + centro[1] * vy + centro[2] * vz;
    if (cu < u0 - 1e-6 || cu > u1 + 1e-6 || cv < v0 - 1e-6 || cv > v1 + 1e-6) continue; // tombaria
    saida.push({ tri: g.melhor, tris: Uint32Array.from(g.tris), normal: n, area: g.area });
    if (saida.length >= max) break;
  }
  return saida;
}

// ---------- organizar com opções ----------

export interface OpcoesOrganizar {
  /** folga mínima entre as caixas (mm), já resolvida (0 = automático é decidido por quem chama) */
  espaco: number;
  /** testa girar cada peça 90° em Z para a mesa ficar mais compacta */
  autoGirar: boolean;
  /** em vez de fileiras ao longo de X, enche colunas ao longo de Y */
  alinharY: boolean;
}

export interface PlanoOrganizar {
  /** centro de cada cópia (mm, a partir do centro da mesa), por peça */
  pos: [number, number][][];
  /** peça a girar 90° em Z antes de pôr na posição */
  girar: boolean[];
  /** o conjunto cabe na mesa */
  cabe: boolean;
  largura: number;
  profundidade: number;
}

/** Prateleiras: da mais funda para a mais rasa, em fileiras de largura `larguraMesa`, centrando o conjunto. */
function prateleiras(its: { w: number; d: number }[], larguraMesa: number, folga: number) {
  const ordem = its.map((_, i) => i).sort((a, b) => its[b].d - its[a].d || its[b].w - its[a].w);
  const pos: [number, number][] = new Array(its.length);
  let x = 0, y = 0, altura = 0, largura = 0;
  for (const i of ordem) {
    const it = its[i];
    if (x > 0 && x + it.w > larguraMesa) {
      y += altura + folga;
      x = 0;
      altura = 0;
    }
    pos[i] = [x + it.w / 2, y + it.d / 2];
    x += it.w + folga;
    largura = Math.max(largura, x - folga);
    altura = Math.max(altura, it.d);
  }
  const total = y + altura;
  return { pos: pos.map(([px, py]) => [px - largura / 2, py - total / 2] as [number, number]), largura, total };
}

/**
 * Arruma as caixas das peças na mesa. Sem opções (espaço = folga, nada ligado) dá o mesmo arranjo do `organizar`
 * de sempre. Auto-girar: para cada peça testa o giro de 90° em Z (largura e profundidade trocam) e fica com o que
 * faz o conjunto caber / ocupar menos (duas passadas). Alinhar ao Y: troca os papéis de X e Y.
 */
export function planejarOrganizacao(pecas: { w: number; d: number; copias: number }[], mesa: [number, number], opc: OpcoesOrganizar): PlanoOrganizar {
  const girar = pecas.map(() => false);
  const calcular = () => {
    const its: { w: number; d: number; k: number }[] = [];
    pecas.forEach((p, k) => {
      const w = girar[k] ? p.d : p.w, d = girar[k] ? p.w : p.d;
      for (let c = 0; c < p.copias; c++) its.push({ w, d, k });
    });
    // alinhar ao Y: calcula com X e Y trocados e desfaz a troca no fim
    const r = opc.alinharY ? prateleiras(its.map((i) => ({ w: i.d, d: i.w })), mesa[1], opc.espaco) : prateleiras(its, mesa[0], opc.espaco);
    const ext: [number, number] = opc.alinharY ? [r.total, r.largura] : [r.largura, r.total];
    const pos = opc.alinharY ? r.pos.map(([a, b]) => [b, a] as [number, number]) : r.pos;
    return { its, pos, ext };
  };
  const pontos = (ext: [number, number]) => (ext[0] > mesa[0] + 1e-6 || ext[1] > mesa[1] + 1e-6 ? 1e9 : 0) + ext[0] * ext[1];
  let atual = calcular();
  if (opc.autoGirar) {
    for (let passada = 0; passada < 2; passada++) {
      let mudou = false;
      for (let k = 0; k < pecas.length; k++) {
        if (Math.abs(pecas[k].w - pecas[k].d) < 1e-6) continue; // base quadrada: girar não muda a caixa
        const antes = pontos(atual.ext);
        girar[k] = !girar[k];
        const novo = calcular();
        if (pontos(novo.ext) < antes - 1e-6) {
          atual = novo;
          mudou = true;
        } else girar[k] = !girar[k];
      }
      if (!mudou) break;
    }
  }
  const saida: [number, number][][] = pecas.map(() => []);
  atual.its.forEach((it, i) => saida[it.k].push(atual.pos[i]));
  return { pos: saida, girar, cabe: atual.ext[0] <= mesa[0] + 1e-6 && atual.ext[1] <= mesa[1] + 1e-6, largura: atual.ext[0], profundidade: atual.ext[1] };
}

// ---------- alinhar na mesa ----------

export type AlinharMesa = "centro" | "esquerda" | "direita" | "frente" | "fundo";

/** Novo centro (x, y) da caixa `w × d` encostada num lado da mesa com `margem` mm (ou no centro). Só muda o eixo do modo. */
export function alinharNaMesa(x: number, y: number, w: number, d: number, mesa: [number, number], modo: AlinharMesa, margem = 0): [number, number] {
  if (modo === "centro") return [0, 0];
  if (modo === "esquerda") return [Math.min(0, -mesa[0] / 2 + w / 2 + margem), y];
  if (modo === "direita") return [Math.max(0, mesa[0] / 2 - w / 2 - margem), y];
  if (modo === "frente") return [x, Math.min(0, -mesa[1] / 2 + d / 2 + margem)];
  return [x, Math.max(0, mesa[1] / 2 - d / 2 - margem)];
}

// ---------- giro absoluto ----------

export const IDENTIDADE: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function multiplicar(a: Mat3, b: Mat3): Mat3 {
  const r = new Array(9).fill(0) as Mat3;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return r;
}

export const transposta = (a: Mat3): Mat3 => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];

/** Rotação de ângulos de Euler (graus): primeiro X, depois Y, depois Z, todos em torno dos eixos da mesa (R = Rz·Ry·Rx). */
export function matrizDeEuler(gx: number, gy: number, gz: number): Mat3 {
  return multiplicar(matrizEixo("z", gz), multiplicar(matrizEixo("y", gy), matrizEixo("x", gx)));
}

/** Ângulos (graus) X, Y, Z da rotação `r` (inverso de `matrizDeEuler`; Y entre −90° e 90°). */
export function eulerDe(r: Mat3): [number, number, number] {
  const arred = (v: number) => {
    const g = (v * 180) / Math.PI;
    const q = Math.round(g * 1000) / 1000;
    return q === 0 ? 0 : q;
  };
  const sy = Math.max(-1, Math.min(1, -r[6]));
  if (Math.abs(sy) > 0.999999) return [arred(Math.atan2(-r[5], r[4])), arred(Math.asin(sy)), 0];
  return [arred(Math.atan2(r[7], r[8])), arred(Math.asin(sy)), arred(Math.atan2(r[3], r[0]))];
}

/** Giro a aplicar para a peça, que está com a orientação `atual`, ficar na orientação `alvo` (as duas em relação ao arquivo). */
export const giroParaAlvo = (atual: Mat3, alvo: Mat3): Mat3 => multiplicar(alvo, transposta(atual));

// ---------- escala por tamanho ----------

/**
 * Fatores de escala (1 = 100 %) a partir dos tamanhos desejados em mm (`null` = não mexer naquele eixo).
 * Uniforme: o primeiro tamanho dado manda e os três eixos usam o mesmo fator.
 */
export function fatoresPorTamanho(dims: readonly number[], alvo: readonly (number | null)[], uniforme: boolean): [number, number, number] {
  const f = [0, 1, 2].map((k) => (alvo[k] != null && Number.isFinite(alvo[k]) && dims[k] > 0 ? (alvo[k] as number) / dims[k] : null));
  if (uniforme) {
    const u = f.find((v) => v !== null) ?? 1;
    return [u, u, u];
  }
  return [f[0] ?? 1, f[1] ?? 1, f[2] ?? 1];
}
