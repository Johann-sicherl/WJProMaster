// Protótipo do gerador por malha: pele por anéis (conta pura), booleanas no Manifold. Só para medir.
import { montarAsa } from "../../src/aerofolios/asa";
import { aplicarPose, superficieFuselagem } from "../../src/aeronave/fuselagem";
import type { ParteAsa, ParteFuselagem } from "../../src/aeronave/modelos";
import type { FeatureFuselagem, SecaoFuselagem } from "../../src/aeronave/tipos";
import type { ParamAsa } from "../../src/model";
import { comCavernas, secoesInternas } from "./comum";
import { leitor } from "./leitor";
import { deAneis, Manifold, type M, type V3 } from "./malha";
import { secaoLivre, type P2 } from "./secao";

export type Tipo = "casca" | "semimonocoque" | "trelica";
export interface Opcoes { parede: number; nervura: number; passo: number; altura: number; tubo: { d: number; folga: number; parede: number } | null; folga: number; luva: number; mesa: number }
export const PADRAO: Opcoes = { parede: 0.9, nervura: 0.9, passo: 80, altura: 5, tubo: { d: 8, folga: 0.1, parede: 0.9 }, folga: 0.2, luva: 12, mesa: 240 };
export interface Peca { nome: string; corpo: M; eixo: 0 | 2; sentido: 1 | -1 }

const u = (l: M[]) => Manifold.union(l);
/** Asa (meia) deslocada t para dentro, por anéis; t = 0 = a de fora. Prolonga `sobra` nas duas pontas. */
export function peleAsa(p: ParamAsa, t: number, sobra = 0, vaoFuga = 0.5, zde = -Infinity, zate = Infinity): M {
  const m = montarAsa({ ...p, pose: undefined } as ParamAsa);
  let an = m.secoes.map((s) => {
    const e = s.extradorso.map((q): P2 => [q[0], q[1]]), i = s.intradorso.map((q): P2 => [q[0], q[1]]);
    const r = t > 0 ? secaoLivre(e, i, t, vaoFuga, 61) : { ext: e, int: i };
    return [...r.ext, ...[...r.int].reverse().slice(0, -1)].map(([x, y]): V3 => [x, y, s.z]);
  });
  const n = an.length - 1;
  const est = (a: V3[], b: V3[], d: number) => a.map((q, k): V3 => { const f = d / Math.abs(b[k][2] - q[2]); return [q[0] + (q[0] - b[k][0]) * f, q[1] + (q[1] - b[k][1]) * f, q[2] + (q[2] - b[k][2]) * f]; });
  if (sobra) { const [a, b] = [est(an[0], an[1], sobra), est(an[n], an[n - 1], sobra)]; an[0] = a; an[n] = b; }
  // fatias a cada 10 mm: triângulos menos esticados
  an = an.flatMap((a, k) => {
    if (!k) return [a];
    const b = an[k - 1], c = Math.ceil((a[0][2] - b[0][2]) / 10);
    return Array.from({ length: c }, (_, j) => a.map((q, i) => q.map((v, e) => b[i][e] + ((v - b[i][e]) * (j + 1)) / c) as V3));
  });
  void zde; void zate;
  return deAneis(an);
}
export function peleFuselagem(s: SecaoFuselagem[], passo = 6, n = 48): M {
  const f = superficieFuselagem({ modo: "secoes", secoes: s } as unknown as FeatureFuselagem)!;
  const xs = [...new Set([...s.map((v) => v.x), ...Array.from({ length: Math.ceil((f.x1 - f.x0) / passo) + 1 }, (_, i) => Math.min(f.x1, f.x0 + i * passo))])].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 1e-3);
  return deAneis(xs.map((x) => [...Array.from({ length: n }, (_, i) => f.ponto(x, i / n, "esquerda")), ...Array.from({ length: n }, (_, i) => f.ponto(x, 1 - i / n, "direita"))] as V3[]));
}
const placaZ = (z: number, esp: number, g = 0, x = 100) => Manifold.cube([1200, 400, esp], true).rotate([0, g, 0]).translate([x, 0, z]);
/** Fatia lo ≤ eixo ≤ hi */
export const fatia = (eixo: 0 | 2, lo: number, hi: number) => (eixo === 2 ? Manifold.cube([4000, 4000, hi - lo], true).translate([0, 0, (lo + hi) / 2]) : Manifold.cube([hi - lo, 4000, 4000], true).translate([(lo + hi) / 2, 0, 0]));

/** Cortes em partes de até `mesa`, sem cair a menos de `luva` + 5 de um ponto proibido (raiz, articulação, caverna). */
export function cortes(a: number, b: number, mesa: number, proibidos: number[], luva: number): number[] {
  const n = Math.ceil((b - a) / (mesa - luva)), out: number[] = [];
  for (let i = 1; i < n; i++) {
    let x = a + ((b - a) * i) / n;
    for (const p of proibidos) if (Math.abs(x - p) < luva + 5) x = p + Math.sign(x - p || 1) * (luva + 5);
    out.push(x);
  }
  return out;
}
/** Corta no eixo e põe a luva: macho preso na parte de trás do corte, folga tirada da parte da frente. */
export function dividir(nome: string, corpo: M, eixo: 0 | 2, a: number, b: number, cs: number[], pele: (t: number) => M, o: Opcoes, sentido: 1 | -1 = 1): Peca[] {
  const g = [a - 50, ...cs, b + 50], P = o.parede, e = 1.2;
  const meio = pele(P - 0.05), gfora = pele(P + o.folga), gdentro = pele(P + o.folga + e), livre = pele(P + 2 * o.folga + e), base = pele(P);
  return g.slice(0, -1).map((lo, i): Peca => {
    let c = corpo.intersect(fatia(eixo, lo, g[i + 1]));
    // macho: sai da parte i para dentro da i + 1; colado na casca nos `luva` mm antes do corte
    if (i < cs.length) {
      const z = cs[i];
      const lingua = gfora.subtract(gdentro).intersect(fatia(eixo, z - o.luva, z + o.luva));
      const cola = meio.subtract(gdentro).intersect(fatia(eixo, z - o.luva, z));
      c = u([c, lingua, cola]);
    }
    if (i > 0) c = c.subtract(base.subtract(livre).intersect(fatia(eixo, cs[i - 1] - 1, cs[i - 1] + o.luva + o.folga)));
    return { nome: `${nome} ${i + 1}`, corpo: c, eixo, sentido };
  });
}

/** Meia asa (lado +Z), na origem dela. */
export function estruturaAsa(p: ParteAsa, tipo: Tipo, o: Opcoes): { corpo: M; pele: (t: number) => M; de: number; ate: number } {
  const q = { ...p, inteira: false, espelhar: false } as unknown as ParamAsa, L = p.estacoes[p.estacoes.length - 1].posicao, cr = p.estacoes[0].corda, ult = p.estacoes[p.estacoes.length - 1];
  const memo = new Map<number, M>();
  const pele = (t: number) => { let m = memo.get(t); if (!m) memo.set(t, (m = peleAsa(q, t, 1, 0.3))); return m; };
  const ext = peleAsa(q, 0), oco = pele(o.parede), rib: M[] = [];
  if (tipo === "casca") for (const g of [45, -45]) for (let z = -cr + o.passo / 2; z < L + cr; z += o.passo) rib.push(placaZ(z, o.nervura, g, cr / 2));
  else for (let i = 1, n = Math.round(L / o.passo); i < n; i++) rib.push(placaZ((L * i) / n, tipo === "trelica" ? 2 : o.nervura));
  // o tubo segue a linha de 30 % da corda até onde a espessura deixa
  let luva: M | null = null, furo: M | null = null;
  if (o.tubo) {
    const m = montarAsa({ ...q, pose: undefined } as ParamAsa), meio = (k: number, f: number): V3 => { const s = m.secoes[k], x = s.extradorso[0][0] + f * p.estacoes[k].corda; const y = (l: number[][]) => { const i = l.findIndex((v) => v[0] >= x); return l[i][1]; }; return [x, (y(s.extradorso) + y(s.intradorso)) / 2, s.z]; };
    const a = meio(0, 0.3), b = meio(m.secoes.length - 1, 0.3), r = o.tubo.d / 2 + o.tubo.folga;
    const cil = (R: number, e: number) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], c = Math.hypot(...d); return Manifold.cylinder(c + 2 * e, R, R, 48).translate([0, 0, -e]).rotate([(-Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180) / Math.PI, (Math.atan2(d[0], d[2]) * 180) / Math.PI, 0]).translate(a); };
    luva = cil(r + o.tubo.parede, 3); furo = cil(r, 5);
  }
  if (tipo === "trelica") {
    // nervuras com janela, bordo de ataque com casca, tira na fuga e longarina: o resto fica aberto para o filme
    const faixa = (f0: number, f1: number) => { const c0 = cr, c1 = ult.corda, r1 = ult.recuo; return Manifold.hull([[f0 * c0, 0], [f1 * c0, 0], [r1 + f0 * c1, L], [r1 + f1 * c1, L]].flatMap(([x, z]) => [-60, 60].map((y) => Manifold.cube([0.01, 0.01, 0.01], true).translate([x, y, z])))); };
    const alma = u(rib), janela = pele(o.parede + 2.5).intersect(u([faixa(0.4, 0.55), faixa(0.6, 0.8), faixa(0.08, 0.22)]));
    const partes = [ext.intersect(alma).subtract(janela), ext.subtract(oco).intersect(faixa(-0.05, 0.12)), ext.intersect(faixa(0.9, 1.05)), ext.intersect(u([placaZ(1, 2), placaZ(L - 1, 2)]))];
    if (luva) partes.push(ext.intersect(luva));
    let c = u(partes);
    if (furo) c = c.subtract(furo);
    return { corpo: c, pele, de: 0, ate: L };
  }
  let vazio = oco.subtract(u(luva ? [...rib, luva] : rib));
  if (tipo === "semimonocoque") vazio = vazio.add(pele(o.parede + o.altura).subtract(luva ?? new Manifold()));
  let c = ext.subtract(vazio);
  if (furo) c = c.subtract(furo);
  return { corpo: c, pele, de: 0, ate: L };
}

export function estruturaFuselagem(p: ParteFuselagem, tipo: Tipo, o: Opcoes): { corpo: M; pele: (t: number) => M; de: number; ate: number; cavernas: number[] } {
  const s = p.secoes, x0 = s[0].x, x1 = s[s.length - 1].x, ler = leitor(s), memo = new Map<number, M>();
  const pele = (t: number) => { let m = memo.get(t); if (!m) memo.set(t, (m = peleFuselagem(secoesInternas(s, t, true, ler)))); return m; };
  const n = Math.round((x1 - x0) / o.passo), cav = Array.from({ length: n - 1 }, (_, i) => x0 + ((x1 - x0) * (i + 1)) / n);
  const ext = peleFuselagem(s), meio = (x0 + x1) / 2, C = x1 - x0 + 50;
  const radial = (g: number, e: number) => Manifold.cube([C, 400, e], true).rotate([g, 0, 0]).translate([meio, 0, 0]);
  if (tipo === "casca") {
    // hélices não: placas a ±45° que contêm Y, só na faixa junto da casca
    const pl = [45, -45].flatMap((g) => { const l: M[] = []; for (let x = x0 - 60; x < x1 + 60; x += o.passo) l.push(Manifold.cube([400, 400, o.nervura], true).rotate([0, g, 0]).translate([x, 0, 0])); return l; });
    return { corpo: ext.subtract(pele(o.parede).subtract(u(pl).subtract(pele(o.parede + o.altura)))), pele, de: x0, ate: x1, cavernas: [] };
  }
  const parede = comCavernas(x0 + o.parede, x1 - o.parede, o.parede, cav, o.altura, 1.8);
  const interna = peleFuselagem(secoesInternas(s, parede, true, ler)), miolo = pele(o.parede + o.altura);
  if (tipo === "semimonocoque") return { corpo: ext.subtract(interna.subtract(u([22.5, 67.5, 112.5, 157.5].map((g) => radial(g, 1.2))).subtract(miolo))), pele, de: x0, ate: x1, cavernas: cav };
  // treliça: casca grossa com janelas triangulares nos quatro lados
  const furo: M[] = [];
  for (const [g, campo] of [[0, "altura"], [90, "largura"]] as const) for (let x = x0 + 25, i = 0; x + 70 < x1 - 8; x += 35, i++) {
    const k = i % 2 ? 1 : -1, y = (q: number) => ler(q)[campo] * 0.41 - 5;
    if (y(x + 70) < 4) break;
    const t: [number, number][] = [[x + 5.5, -k * y(x + 5.5)], [x + 64.5, -k * y(x + 64.5)], [x + 35, k * (y(x + 35) - 2)]];
    furo.push(Manifold.extrude([k > 0 ? t : [...t].reverse()] as any, 300, 0, 0, [1, 1], true).rotate([g, 0, 0]));
  }
  return { corpo: ext.subtract(miolo).subtract(u(furo)), pele, de: x0, ate: x1, cavernas: [] };
}

/** Tubo da asa atravessando a fuselagem e pose: só para o conjunto montado. */
export const naPose = (m: M, p: ParteAsa): M => { const [a, b, c] = aplicarPose(p.pose!, [0, 0, 0]); return m.rotate([-p.pose!.giro, 0, 0]).translate([a, b, c]); };

/** Área (cm²) em balanço acima de `lim`° da vertical, na direção de impressão, fora a 1ª camada. */
export function balanco(p: Peca, lim = 47): { area: number; total: number } {
  const g = p.corpo.getMesh(), v = g.vertProperties, t = g.triVerts, np = g.numProp, e = p.eixo;
  let lo = Infinity, hi = -Infinity, area = 0, total = 0;
  for (let i = e; i < v.length; i += np) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
  const s = Math.sin((lim * Math.PI) / 180);
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const j = t[i + k] * np; return [v[j], v[j + 1], v[j + 2]]; });
    const U = [0, 1, 2].map((k) => b[k] - a[k]), W = [0, 1, 2].map((k) => c[k] - a[k]);
    const N = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]], A = Math.hypot(...N) / 2;
    total += A;
    const chao = p.sentido > 0 ? Math.max(a[e], b[e], c[e]) < lo + 0.05 : Math.min(a[e], b[e], c[e]) > hi - 0.05;
    if (A > 1e-9 && (-p.sentido * N[e]) / (2 * A) > s && !chao) area += A;
  }
  return { area: area / 100, total: total / 100 };
}
/** Volume (cm³) e centro (mm) pela malha */
export function centro(m: M): { v: number; c: V3 } {
  const g = m.getMesh(), p = g.vertProperties, t = g.triVerts, np = g.numProp, c: V3 = [0, 0, 0];
  let V = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, d] = [0, 1, 2].map((k) => { const j = t[i + k] * np; return [p[j], p[j + 1], p[j + 2]]; });
    const w = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    V += w;
    for (const k of [0, 1, 2]) c[k] += (w * (a[k] + b[k] + d[k])) / 4;
  }
  return { v: V / 1000, c: c.map((x) => x / V) as V3 };
}
