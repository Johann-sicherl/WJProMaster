// Asa em casca com superfícies móveis articuladas (docs/funcional/estrutura-aeronave.md §10.13, E11a): o recorte fechado
// na asa e a móvel como sólido à parte. A conta do eixo, da folga e do curso é de `prepararSuperficies` (forma.ts); aqui só
// se faz a malha, no sistema local da forma. O corte das duas em partes é de partes.ts.
//
//   asa   = (pele − abertura) − (vazio − abertura engrossada da parede)
//   móvel = pele ∩ ferramenta − (oco ∩ ferramenta encolhida da parede − nervuras)

import type { Vec3 } from "../../model";
import type { Ferramenta, SuperficiePronta } from "../superficies";
import { cilindrosDosTubos, malhaDaAsa, ocoDaAsa, peleDaAsa, placaDaNervura, CELULA_MINIMA } from "./asa";
import { naFerramenta, raioDaFerramenta, secaoDaAsa, type FormaAsa } from "./forma";
import type { M, OficinaMalha, V3 } from "./malha";
import { fimDoCastelo, type PlanoDaParte } from "./plano";
import { ErroEstrutura, mm } from "./regras";
import { OCO_MINIMO, secaoInterna } from "./secao";

/** Flecha máxima do arco do nariz e do berço (mm). */
const FLECHA = 0.003;
/** Menor raio do oco no nariz da móvel (mm); abaixo dele o trecho sai maciço. */
const RAIO_MINIMO = 0.2;
/** Aberturas encostadas acabam no mesmo plano: crescer um pouco evita uma película entre as duas (mm). */
const EMENDA = 0.01;
/** Na rampa da luva a parede cresce ao longo de Z; em volta do recorte ela sobe em degraus desta altura (mm). */
const DEGRAU = 0.2;

/**
 * Ferramenta em malha. `mais` afasta o raio, as pontas e os planos (negativo encolhe). `porFora`: o arco sai circunscrito;
 * sem ele, inscrito. A abertura por fora e a móvel por dentro: a corda entre os nós nunca come a folga.
 * null = encolhida, não sobra nada.
 */
export function malhaDaFerramenta(k: OficinaMalha, s: SuperficiePronta, f: Ferramenta, mais: number, porFora: boolean): M | null {
  const [s0, s1] = f.secoes, [t0, t1] = f.t, cone = (s1.raio - s0.raio) / (t1 - t0);
  const engorda = mais * Math.hypot(1, cone), raioEm = (t: number) => s0.raio + cone * (t - t0) + engorda;
  let [de, ate] = [t0 - mais, t1 + mais];
  // encolhida e afilada: o oco acaba onde o nariz fica fino demais
  if (raioEm(de) < RAIO_MINIMO || raioEm(ate) < RAIO_MINIMO) {
    if (Math.max(raioEm(de), raioEm(ate)) <= RAIO_MINIMO) return null;
    const fim = t0 + (RAIO_MINIMO - engorda - s0.raio) / cone;
    if (cone > 0) de = fim; else ate = fim;
  }
  if (ate - de < 1) return null;
  const n = Math.max(12, Math.ceil(Math.PI / (2 * Math.acos(1 - Math.min(0.5, FLECHA / Math.max(raioEm(de), raioEm(ate)))))));
  const anel = (t: number): V3[] => {
    const r = raioEm(t), u = (t - t0) / (t1 - t0), passo = Math.PI / n, R = porFora ? r / Math.cos(passo / 2) : r;
    // de (0, −raio) a (0, +raio) pela frente; por fora, os nós ficam entre os pontos em que os lados tocam o círculo
    const nos = porFora ? Array.from({ length: n }, (_, i) => i + 0.5) : Array.from({ length: n - 1 }, (_, i) => i + 1);
    const arco = [[0, -r], ...nos.map((i) => [-R * Math.sin(i * passo), -R * Math.cos(i * passo)]), [0, r]];
    const atras = s0.atras.map(([x, y], i) => [x + (s1.atras[i][0] - x) * u, y + (s1.atras[i][1] - y) * u + Math.sign(y) * engorda]);
    return [...arco, ...atras].map(([x, y]) => naFerramenta(s, t, x, y));
  };
  return k.escopo((g) => {
    let m = k.deAneis([anel(de), anel(ate)]);
    const { origem, a } = s.eixo, fim = { n: a.map((v) => -v) as V3, d: -(a[0] * origem[0] + a[1] * origem[1] + a[2] * origem[2]) - ate };
    for (const p of f.planos) m = g(m).trimByPlane(p.n as V3, p.d - mais);
    if (mais < 0 && !s.naPonta) for (const p of [fim, ...f.planos.filter((x) => x.n[2] < -0.5).map((x) => ({ n: x.n as V3, d: x.d - mais }))])
      for (const q of telhado(s, p.n, p.d)) m = g(m).trimByPlane(q.n, q.d);
    return m;
  });
}

/**
 * O oco da móvel acaba em cima num telhado de duas águas a 45°, com a cumeeira no eixo: a tampa plana sairia impressa no ar.
 * `n` e `d` são o plano da tampa por dentro; a parede dela só engrossa.
 */
function telhado({ eixo: { origem, a, e2 } }: SuperficiePronta, n: V3, d: number): { n: V3; d: number }[] {
  const esc = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], t = (d - esc(n, origem)) / esc(n, a), no = esc(n, e2);
  const lado = e2.map((v, i) => v - no * n[i]), c = Math.hypot(...lado), p = origem.map((v, i) => v + a[i] * t);
  return [1, -1].map((x) => { const q = n.map((v, i) => (v + (x * lado[i]) / c) / Math.SQRT2) as V3; return { n: q, d: esc(q, p) }; });
}

/** Quanto um cilindro de `de` a `ate` entra na abertura (mm, na direção da articulação) e em que Z começa; null = passa livre. */
function invade(s: SuperficiePronta, de: Vec3, ate: Vec3, raio: number): { quanto: number; z: number } | null {
  const { origem, a, e1, e2 } = s.eixo, esc = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], d = de.map((v, i) => ate[i] - v), n = Math.max(1, Math.ceil(Math.hypot(...d)));
  let quanto = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    const p = de.map((v, j) => v + (d[j] * i) / n) as Vec3, o = p.map((v, j) => v - origem[j]), t = esc(o, a), [x, y] = [esc(o, e1), esc(o, e2)];
    if (t < s.abertura.t[0] - raio || t > s.abertura.t[1] + raio || s.abertura.planos.some((q) => esc(q.n, p) < q.d - raio)) continue;
    const entra = raio + raioDaFerramenta(s.abertura, t) + (x > 0 ? x : -Math.hypot(x, y));
    if (entra <= 0) continue;
    if (!quanto) z = p[2];
    quanto = Math.max(quanto, entra);
  }
  return quanto ? { quanto, z } : null;
}

/** Recusa, com a medida, o recorte que pega a fuselagem, o tubo ou o parafuso da junta. */
function conferirRecortes(p: PlanoDaParte, moveis: SuperficiePronta[]) {
  const f = p.forma, dm = (v: number) => mm(Math.ceil(10 * v) / 10);
  for (const s of moveis) {
    const nome = maiuscula(s.nome);
    if (p.junta) {
      // a parede da ponta do recorte também precisa ficar fora
      const inicio = p.junta.lado.max + p.folga + p.parede, { eixo: [x, y], raioDaCavidade } = p.junta.parafuso;
      if (s.vao[0] < inicio) throw new ErroEstrutura(`${nome}: o recorte começa ${dm(inicio - s.vao[0])} para dentro da fuselagem ou da parede dela. Comece o trecho a partir de ${mm(Math.ceil(inicio - s.vao[0] + s.sup.de))}.`);
      const b = invade(s, [x, y, p.junta.lado.min], [x, y, fimDoCastelo(p, p.junta)], raioDaCavidade + p.parede);
      if (b) throw new ErroEstrutura(`${nome}: o recorte entra ${dm(b.quanto)} no reforço do parafuso da junta, que vai até ${mm(Math.ceil(fimDoCastelo(p, p.junta) - f.de))} da raiz. Comece o trecho mais longe da raiz ou diminua a corda da superfície.`);
    }
    for (const t of p.tubos) {
      const d = t.ate.map((v, i) => v - t.de[i]), c = Math.hypot(...d), b = invade(s, t.de, t.ate.map((v, i) => v + (d[i] * p.parede) / c) as Vec3, t.luva / 2);
      if (!b) continue;
      const livre = Math.floor(b.z - p.parede - 1 - f.de);
      throw new ErroEstrutura(`${nome}: o tubo de ${mm(t.diametro)} atravessa o recorte; entra ${dm(b.quanto)}, a partir de ${mm(Math.floor(b.z - f.de))} da raiz. Leve o tubo mais para a frente, ${livre > 0 ? `acabe com ele até ${mm(livre)} da raiz ` : ""}ou diminua a corda da superfície.`);
    }
  }
}

/** Meia asa em casca com os recortes fechados, num sólido só; sem móveis, é `malhaDaAsa`. O devolvido é de quem chamou. */
export function asaComRecortes(k: OficinaMalha, p: PlanoDaParte): M {
  const moveis = (p.forma as FormaAsa).moveis;
  if (!moveis?.length) return malhaDaAsa(k, p);
  conferirRecortes(p, moveis);
  return k.escopo((g) => {
    const { furos, luvas } = cilindrosDosTubos(k, p);
    furos.forEach(g);
    luvas.forEach(g);
    const fora: M[] = [], cheios: M[] = [];
    for (const s of moveis) {
      const a = g(malhaDaFerramenta(k, s, s.abertura, moveis.some((o) => encostadas(o, s) || encostadas(s, o)) ? EMENDA : 0, true)!);
      if (luvas.some((l) => k.interferencia(l, a) > 1e-3)) throw new ErroEstrutura(`${maiuscula(s.nome)}: o tubo atravessa o recorte. Mude o tubo de lugar, encurte-o ou diminua a corda da superfície.`);
      fora.push(a);
      cheios.push(g(malhaDaFerramenta(k, s, s.abertura, p.parede, true)!));
    }
    return malhaDaAsa(k, p, { cheios, fora });
  });
}

/** `b` começa onde `a` acaba. */
export const encostadas = (a: SuperficiePronta, b: SuperficiePronta) => a !== b && Math.abs(b.sup.de - a.sup.ate) < 0.1;

export interface ParedePedida { em(s: number): number; quebras: number[] }

/** A parede de baixo para cima: onde cada degrau começa e a maior parede dele. Entre as duas quebras ela só cresce. */
function degraus({ em, quebras: [a, b] }: ParedePedida): { z: number; t: number }[] {
  if (a === undefined) return [{ z: -1e4, t: em(0) }];
  const n = Math.ceil((b - a) / DEGRAU);
  return [{ z: -1e4, t: em(a) }, ...Array.from({ length: n }, (_, i) => ({ z: a + ((b - a) * i) / n, t: em(a + ((b - a) * (i + 1)) / n) }))];
}

/** Oco da asa sem o que fica em volta dos recortes, com a mesma parede pedida. Fica com `oco` e devolve outro. */
export function ocoForaDosRecortes(k: OficinaMalha, moveis: SuperficiePronta[], oco: M, parede: ParedePedida): M {
  return k.escopo((g) => {
    // a parede só cresce com Z: cada degrau cobre os de cima
    const fica = moveis.flatMap((s) => degraus(parede).map(({ z, t }) => { const m = g(malhaDaFerramenta(k, s, s.abertura, t, true)!); return z > -1e4 ? g(m.trimByPlane([0, 0, 1], z)) : m; }));
    return g(oco).subtract(g(k.unir(fica)));
  });
}

/** Oco da asa só dentro da móvel, com a mesma parede pedida. Fica com `oco` e devolve outro. */
export function ocoDaMovel(k: OficinaMalha, s: SuperficiePronta, oco: M, parede: ParedePedida): M {
  return k.escopo((g) => {
    const d = degraus(parede), dentro = d.flatMap(({ t }, i) => {
      const m = malhaDaFerramenta(k, s, s.movel, -t, false);
      return m ? [i < d.length - 1 ? g(g(m).trimByPlane([0, 0, -1], -d[i + 1].z)) : g(m)] : [];
    });
    return g(oco).intersect(g(k.unir(dentro)));
  });
}

/** Articulação no plano Z = `z`: o X dela, a posição ao longo do eixo e quanto 1 mm de raio dá em X. */
function articulacaoEm({ eixo: { origem, a, e1 } }: SuperficiePronta, z: number) {
  const t = (z - origem[2]) / a[2];
  return { t, x: origem[0] + a[0] * t, porRaio: 1 / Math.max(0.1, e1[0]) };
}

/** Há oco à frente do recorte no plano `z`, com parede `t` também no berço. */
export function cabeNaFrente(f: FormaAsa, s: SuperficiePronta, z: number, t: number): boolean {
  if (z < s.vao[0] - t || z > s.vao[1] + t) return true;
  const o = secaoInterna(secaoDaAsa(f, z), t, 3), q = articulacaoEm(s, z);
  return !!o && q.x - (raioDaFerramenta(s.abertura, q.t) + t) * q.porRaio - o.ext[0][0] >= OCO_MINIMO;
}

/** Há oco na móvel no plano `z`, com parede `t` também no nariz. */
export function cabeNaMovel(f: FormaAsa, s: SuperficiePronta, z: number, t: number): boolean {
  if (z < f.de || z > f.ate) return false;
  const o = secaoInterna(secaoDaAsa(f, z), t, 3), q = articulacaoEm(s, z);
  return !!o && raioDaFerramenta(s.movel, q.t) - t >= RAIO_MINIMO && o.ext[2][0] - q.x >= OCO_MINIMO;
}

export interface MovelPronta { corpo: M; macica: boolean; avisos: string[] }

/** A parte móvel, sem deflexão, no lugar dela na asa. `corpo` é de quem chamou. */
export function malhaDaMovel(k: OficinaMalha, p: PlanoDaParte, s: SuperficiePronta): MovelPronta {
  const f = p.forma;
  if (f.tipo !== "asa" || p.tipo !== "casca") throw new ErroEstrutura("Esta malha só vale para asa em casca com reforço.");
  return k.escopo((g) => {
    const cheia = g(g(peleDaAsa(k, f)).intersect(g(malhaDaFerramenta(k, s, s.movel, 0, false)!)));
    const dentro = malhaDaFerramenta(k, s, s.movel, -p.parede, false);
    if (dentro) {
      let vazio = g(g(ocoDaAsa(k, f, p.ocos, { em: () => p.parede, quebras: [] })).intersect(g(dentro)));
      const placas = p.itens.flatMap((i) => (i.tipo === "nervura" ? [g(placaDaNervura(k, f, i))] : []));
      if (placas.length) vazio = g(vazio.subtract(g(k.unir(placas))));
      vazio = g(k.semRestos(vazio, CELULA_MINIMA));
      if (vazio.volume() > CELULA_MINIMA) return { corpo: cheia.subtract(vazio), macica: false, avisos: [] };
    }
    return { corpo: cheia, macica: true, avisos: [`${maiuscula(s.nome)}: sai em peça maciça, porque não cabe oco com parede de ${mm(p.parede)}.`] };
  });
}

export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
