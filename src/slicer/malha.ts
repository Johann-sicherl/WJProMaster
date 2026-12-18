// WJSlicer3D: malha na posição de impressão. Lê o STL (reaproveita a leitura e a solda de vértices
// do WJCAD), gira de 90° em 90°, apoia na mesa (Z mínimo = 0, centro em X e Y) e escolhe o melhor
// apoio (a face plana maior virada para baixo). Puro: testado em scripts/teste-slicer.ts.

import { malhaDoStl } from "../kernel/stl";
import type { MalhaImpressao } from "./caminhos";

export function malhaDeStl(bytes: Uint8Array): MalhaImpressao {
  const m = malhaDoStl(bytes);
  return { pos: m.vertices, tri: m.triangulos };
}

/**
 * Malha indexada vinda de outro app (o WJCAD triangula cada face B-Rep à parte: os vértices das
 * bordas se repetem). Passa pelo mesmo caminho do STL para soldar os vértices e orientar.
 */
export function malhaDeTriangulos(vertices: Float32Array, triangulos: Uint32Array): MalhaImpressao {
  const nt = triangulos.length / 3;
  const buf = new ArrayBuffer(84 + nt * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, nt, true);
  for (let t = 0; t < nt; t++)
    for (let k = 0; k < 3; k++) {
      const v = triangulos[t * 3 + k] * 3, o = 84 + t * 50 + 12 + k * 12;
      dv.setFloat32(o, vertices[v], true);
      dv.setFloat32(o + 4, vertices[v + 1], true);
      dv.setFloat32(o + 8, vertices[v + 2], true);
    }
  return malhaDeStl(new Uint8Array(buf));
}

export type Eixo = "x" | "y" | "z";

/** Gira `quartos` × 90° em torno do eixo (regra da mão direita). Rotação própria: a malha continua para fora. */
export function orientarMalha(m: MalhaImpressao, eixo: Eixo, quartos: number): MalhaImpressao {
  const q = ((quartos % 4) + 4) % 4;
  const p = m.pos.slice();
  for (let k = 0; k < q; k++)
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      if (eixo === "x") {
        p[i + 1] = -z;
        p[i + 2] = y;
      } else if (eixo === "y") {
        p[i] = z;
        p[i + 2] = -x;
      } else {
        p[i] = -y;
        p[i + 1] = x;
      }
    }
  return { pos: p, tri: m.tri };
}

/** Apoia na mesa: Z mínimo em 0 e caixa centrada em X e Y. */
export function centralizar(m: MalhaImpressao): MalhaImpressao {
  const p = m.pos.slice();
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3)
    for (let k = 0; k < 3; k++) {
      if (p[i + k] < min[k]) min[k] = p[i + k];
      if (p[i + k] > max[k]) max[k] = p[i + k];
    }
  const d = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] -= d[k];
  return { pos: p, tri: m.tri };
}

/** As seis posições de apoio (qual lado da peça fica para baixo). */
const APOIOS: [Eixo, number][] = [["x", 0], ["x", 1], ["x", 2], ["x", 3], ["y", 1], ["y", 3]];

/**
 * Melhor apoio entre as seis posições: a que deixa mais área de triângulos planos encostada na
 * mesa (normal para baixo e no Z mínimo). Menos suporte e melhor aderência, como faria o operador.
 */
export function melhorApoio(m: MalhaImpressao): MalhaImpressao {
  let melhor = m, maior = -1;
  for (const [e, q] of APOIOS) {
    const g = orientarMalha(m, e, q);
    const a = areaNaMesa(g);
    if (a > maior + 1e-6) {
      maior = a;
      melhor = g;
    }
  }
  return melhor;
}

function areaNaMesa(m: MalhaImpressao): number {
  const { pos: p, tri } = m;
  let zmin = Infinity, zmax = -Infinity;
  for (let i = 2; i < p.length; i += 3) {
    if (p[i] < zmin) zmin = p[i];
    if (p[i] > zmax) zmax = p[i];
  }
  const tol = Math.max(1e-4, (zmax - zmin) * 1e-5);
  let area = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    if (p[a + 2] - zmin > tol || p[b + 2] - zmin > tol || p[c + 2] - zmin > tol) continue;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1];
    const nz = ux * vy - uy * vx; // normal para baixo: nz < 0
    if (nz < 0) area += -nz / 2;
  }
  return area;
}

/**
 * Organiza as cópias de todas as peças na mesa (prateleiras: da maior para a menor, em fileiras),
 * com `folga` mm entre as caixas, e centra o conjunto. Devolve as posições (centro da caixa) de cada peça.
 */
export function organizar(pecas: { malha: MalhaImpressao; copias: number }[], mesa: [number, number], folga: number): [number, number][][] {
  const itens: { k: number; w: number; d: number }[] = [];
  pecas.forEach((p, k) => {
    const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
    for (let i = 0; i < p.malha.pos.length; i += 3)
      for (let e = 0; e < 2; e++) {
        min[e] = Math.min(min[e], p.malha.pos[i + e]);
        max[e] = Math.max(max[e], p.malha.pos[i + e]);
      }
    for (let c = 0; c < p.copias; c++) itens.push({ k, w: max[0] - min[0], d: max[1] - min[1] });
  });
  const ordem = itens.map((_, i) => i).sort((a, b) => itens[b].d - itens[a].d || itens[b].w - itens[a].w);
  const pos: [number, number][] = new Array(itens.length);
  let x = 0, y = 0, alturaFila = 0, largura = 0;
  for (const i of ordem) {
    const it = itens[i];
    if (x > 0 && x + it.w > mesa[0]) {
      y += alturaFila + folga;
      x = 0;
      alturaFila = 0;
    }
    pos[i] = [x + it.w / 2, y + it.d / 2];
    x += it.w + folga;
    largura = Math.max(largura, x - folga);
    alturaFila = Math.max(alturaFila, it.d);
  }
  const total = y + alturaFila;
  const saida: [number, number][][] = pecas.map(() => []);
  itens.forEach((it, i) => saida[it.k].push([pos[i][0] - largura / 2, pos[i][1] - total / 2]));
  return saida;
}

// ---------- ferramentas da mesa (T1, 02/12/2026) ----------
// Tudo puro e sem mexer na malha de entrada. Depois de cada transformação a peça volta para a mesa
// (Z mínimo = 0, caixa centrada em X e Y): a peça nunca fica abaixo da mesa nem no ar.

export type Mat3 = [number, number, number, number, number, number, number, number, number];

export function aplicar(m: MalhaImpressao, r: Mat3): MalhaImpressao {
  const p = m.pos.slice();
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    p[i] = r[0] * x + r[1] * y + r[2] * z;
    p[i + 1] = r[3] * x + r[4] * y + r[5] * z;
    p[i + 2] = r[6] * x + r[7] * y + r[8] * z;
  }
  return { pos: p, tri: m.tri };
}

/** Rotação de `graus` em torno do eixo (regra da mão direita). */
export function matrizEixo(eixo: Eixo, graus: number): Mat3 {
  const a = (graus * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  if (eixo === "x") return [1, 0, 0, 0, c, -s, 0, s, c];
  if (eixo === "y") return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/** Rotação mínima que leva o vetor unitário `de` até `para` (Rodrigues). */
export function matrizEntre(de: [number, number, number], para: [number, number, number]): Mat3 {
  const [ax, ay, az] = de, [bx, by, bz] = para;
  const vx = ay * bz - az * by, vy = az * bx - ax * bz, vz = ax * by - ay * bx;
  const c = ax * bx + ay * by + az * bz;
  if (c > 1 - 1e-9) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (c < -1 + 1e-9) {
    // oposto: meia-volta em torno de um eixo perpendicular qualquer
    const perp: [number, number, number] = Math.abs(ax) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    let px = ay * perp[2] - az * perp[1], py = az * perp[0] - ax * perp[2], pz = ax * perp[1] - ay * perp[0];
    const n = Math.hypot(px, py, pz);
    px /= n; py /= n; pz /= n;
    return [2 * px * px - 1, 2 * px * py, 2 * px * pz, 2 * px * py, 2 * py * py - 1, 2 * py * pz, 2 * px * pz, 2 * py * pz, 2 * pz * pz - 1];
  }
  const k = 1 / (1 + c);
  return [
    1 - (vy * vy + vz * vz) * k, -vz + vx * vy * k, vy + vx * vz * k,
    vz + vx * vy * k, 1 - (vx * vx + vz * vz) * k, -vx + vy * vz * k,
    -vy + vx * vz * k, vx + vy * vz * k, 1 - (vx * vx + vy * vy) * k,
  ];
}

/** Gira `graus` em torno de um eixo (qualquer ângulo) e volta a peça para a mesa. */
export function girarGraus(m: MalhaImpressao, eixo: Eixo, graus: number): MalhaImpressao {
  return centralizar(aplicar(m, matrizEixo(eixo, graus)));
}

/**
 * Escala por eixo (1 = 100 %). A base fica na mesa e a caixa centrada em X e Y; o fator é limitado a
 * 1 %–10 000 % para a malha nunca degenerar.
 */
export function escalarMalha(m: MalhaImpressao, fx: number, fy: number, fz: number): MalhaImpressao {
  const f = [fx, fy, fz].map((v) => (Number.isFinite(v) ? Math.max(0.01, Math.min(100, v)) : 1));
  const p = m.pos.slice();
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] *= f[k];
  return centralizar({ pos: p, tri: m.tri });
}

/** Normal unitária (para fora) do triângulo `t`. */
export function normalDoTriangulo(m: MalhaImpressao, t: number): [number, number, number] {
  const { pos: p, tri } = m;
  const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
  const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

/** Gira a malha por uma matriz de rotação qualquer e a volta para a mesa (usado no giro absoluto). */
export function girarMatriz(m: MalhaImpressao, r: Mat3): MalhaImpressao {
  return centralizar(aplicar(m, r));
}

/** Matriz que apoia na mesa a face do triângulo `t` (null se o triângulo não existe). */
export function matrizDaFace(m: MalhaImpressao, t: number): Mat3 | null {
  if (!(t >= 0 && t < m.tri.length / 3)) return null;
  return matrizEntre(normalDoTriangulo(m, t), [0, 0, -1]);
}

/** Apoia na mesa a face do triângulo `t`: a normal dela passa a apontar para baixo. */
export function apoiarNaFace(m: MalhaImpressao, t: number): MalhaImpressao {
  if (!(t >= 0 && t < m.tri.length / 3)) return m;
  return centralizar(aplicar(m, matrizEntre(normalDoTriangulo(m, t), [0, 0, -1])));
}

/** Volume da malha fechada (mm³, sempre positivo). */
export function volumeDaMalha(m: MalhaImpressao): number {
  const { pos: p, tri } = m;
  let v = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return Math.abs(v) / 6;
}

/** Avaliação de uma orientação: altura, área na mesa e volume de suporte estimado. */
export interface AvaliacaoApoio {
  altura: number;
  areaMesa: number;
  suporte: number;
}

/**
 * Orienta a peça pela menor altura e pelo menor suporte. Candidatas: as seis posições de apoio e a
 * face plana de cada um dos 24 maiores grupos de triângulos de mesma normal. Para cada uma, o suporte
 * estimado é a soma, nos triângulos de balanço (normal voltada para baixo além de `anguloMax` da
 * vertical, fora da mesa), de área projetada × altura acima da mesa. Escolhe a de menor altura entre as
 * que ficam a até 2 % do volume da peça do menor suporte; empate: maior área na mesa.
 * Devolve a malha já na mesa e as avaliações (para teste e aviso).
 */
export function autoOrientar(m: MalhaImpressao, anguloMax = 45): { malha: MalhaImpressao; escolhida: AvaliacaoApoio; candidatas: number; r: Mat3 } {
  const { pos: p, tri } = m;
  const nt = tri.length / 3;
  const nor = new Float32Array(nt * 3), area = new Float32Array(nt);
  const grupos = new Map<string, { n: [number, number, number]; area: number }>();
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    area[t] = l / 2;
    if (l < 1e-12) continue;
    nor[t * 3] = nx / l; nor[t * 3 + 1] = ny / l; nor[t * 3 + 2] = nz / l;
    const k = `${Math.round(nx / l / 0.02)},${Math.round(ny / l / 0.02)},${Math.round(nz / l / 0.02)}`;
    const g = grupos.get(k);
    if (g) g.area += area[t];
    else grupos.set(k, { n: [nx / l, ny / l, nz / l], area: area[t] });
  }
  const dirs: [number, number, number][] = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  for (const g of [...grupos.values()].sort((a, b) => b.area - a.area).slice(0, 24)) dirs.push(g.n);
  const volume = Math.max(volumeDaMalha(m), 1e-9);
  const corte = -Math.sin((anguloMax * Math.PI) / 180);
  const nv = p.length / 3;
  const lista: { r: Mat3; av: AvaliacaoApoio }[] = [];
  for (const d of dirs) {
    const r = matrizEntre(d, [0, 0, -1]);
    // z de cada vértice depois de girar (só a linha de Z da matriz) e altura
    let zmin = Infinity, zmax = -Infinity;
    const zv = new Float32Array(nv);
    for (let v = 0; v < nv; v++) {
      const z = r[6] * p[v * 3] + r[7] * p[v * 3 + 1] + r[8] * p[v * 3 + 2];
      zv[v] = z;
      if (z < zmin) zmin = z;
      if (z > zmax) zmax = z;
    }
    const tol = Math.max(1e-4, (zmax - zmin) * 1e-5);
    let suporte = 0, areaMesa = 0;
    for (let t = 0; t < nt; t++) {
      if (area[t] === 0) continue;
      const nz = r[6] * nor[t * 3] + r[7] * nor[t * 3 + 1] + r[8] * nor[t * 3 + 2];
      if (nz >= 0) continue;
      const z0 = zv[tri[t * 3]], z1 = zv[tri[t * 3 + 1]], z2 = zv[tri[t * 3 + 2]];
      if (z0 - zmin <= tol && z1 - zmin <= tol && z2 - zmin <= tol) areaMesa += area[t] * -nz;
      else if (nz < corte) suporte += area[t] * -nz * ((z0 + z1 + z2) / 3 - zmin);
    }
    lista.push({ r, av: { altura: zmax - zmin, areaMesa, suporte } });
  }
  const menor = Math.min(...lista.map((c) => c.av.suporte));
  const aceitas = lista.filter((c) => c.av.suporte <= menor + 0.02 * volume);
  aceitas.sort((a, b) => a.av.altura - b.av.altura || b.av.areaMesa - a.av.areaMesa);
  const melhor = aceitas[0];
  return { malha: centralizar(aplicar(m, melhor.r)), escolhida: melhor.av, candidatas: lista.length, r: melhor.r };
}

/** Caixa (X, Y) de uma malha. */
export function caixaXY(m: MalhaImpressao): { min: [number, number]; max: [number, number] } {
  const min: [number, number] = [Infinity, Infinity], max: [number, number] = [-Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3)
    for (let e = 0; e < 2; e++) {
      if (m.pos[i + e] < min[e]) min[e] = m.pos[i + e];
      if (m.pos[i + e] > max[e]) max[e] = m.pos[i + e];
    }
  return { min, max };
}

/**
 * Mantém o centro (x, y) da caixa `w × d` dentro da mesa (centrada na origem). Peça maior que a mesa
 * fica centrada nesse eixo (e aparece em vermelho na tela).
 */
export function limitarNaMesa(x: number, y: number, w: number, d: number, mesa: [number, number]): [number, number] {
  const lx = (mesa[0] - w) / 2, ly = (mesa[1] - d) / 2;
  return [lx < 0 ? 0 : Math.max(-lx, Math.min(lx, x)), ly < 0 ? 0 : Math.max(-ly, Math.min(ly, y))];
}

/** Procura, numa grade de 2 mm, o lugar mais perto da frente e da esquerda onde a caixa `w × d` cabe sem tocar nas outras (folga `folga`). */
export function acharLugar(w: number, d: number, ocupadas: { x: number; y: number; w: number; d: number }[], mesa: [number, number], folga: number): [number, number] | null {
  const passo = 2;
  for (let y = -mesa[1] / 2 + d / 2; y <= mesa[1] / 2 - d / 2 + 1e-6; y += passo)
    for (let x = -mesa[0] / 2 + w / 2; x <= mesa[0] / 2 - w / 2 + 1e-6; x += passo)
      if (ocupadas.every((o) => Math.abs(x - o.x) >= (w + o.w) / 2 + folga || Math.abs(y - o.y) >= (d + o.d) / 2 + folga)) return [x, y];
  return null;
}
