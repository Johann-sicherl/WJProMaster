// Posição dos reforços da Estrutura: nervuras cruzadas, cavernas, almas, reforçadores, losangos e tubos. Puro.
// Só diz o quê e onde; a malha é da E2 (asa) e da E3 (fuselagem).
//
// O `id` do item sai do tipo e da ordem. O das nervuras cruzadas conta a partir da raiz (ou do nariz) nos dois sentidos,
// inclusive com número negativo: mudar o comprimento ou a corda não troca o nome das que já existiam.

import type { P2 } from "../../aerofolios/curva";
import type { Vec3 } from "../../model";
import { planta, secaoDaAsa, type Forma, type FormaAsa, type FormaFuselagem, type SecaoAberta } from "./forma";
import { ErroEstrutura, mm, posicaoDaMarca, REGRAS } from "./regras";
import { cabeOco, medidaDaSecao } from "./secao";
import type { EstruturaDaParte, ItemEstrutura, TipoEstrutura, TuboEstrutura } from "./tipos";

/**
 * Placa a 45° do eixo da parte, em pé: contém a direção Y e passa por `em` onde a outra coordenada vale `x0`.
 * Asa: z = em + sentido·(x − x0), com x0 no meio da corda da raiz. Fuselagem: x = em + sentido·z (x0 = 0).
 */
export interface Nervura { tipo: "nervura"; id: string; em: number; sentido: 1 | -1; x0: number; espessura: number; /** faixa junto da pele (mm); ausente = de um lado ao outro */ altura?: number; /** trecho do eixo em que a placa cruza a parte */ trecho: [number, number] }
/** A parede engrossa `altura` numa rampa de `rampa` mm antes e depois da alma de `espessura`, centrada em `em`. */
export interface Caverna { tipo: "caverna"; id: string; em: number; espessura: number; altura: number; rampa: number }
/**
 * Placa ao longo da asa, na % da corda; `altura` = só a faixa junto da parede, ausente = de cima a baixo. Onde não cabe
 * oco com parede + altura (`cabeOco`), a faixa de cima encontra a de baixo e a alma é inteira: não é motivo de recusa.
 */
export interface Alma { tipo: "alma"; id: string; corda: number; espessura: number; altura?: number }
/** Reforçador ao longo da fuselagem, no raio a `angulo` ° de +Z para +Y. */
export interface Reforcador { tipo: "reforcador"; id: string; angulo: number; espessura: number; altura: number }
/** Fatia inteira da parte, para fechar as pontas da treliça. */
export interface Quadro { tipo: "quadro"; id: string; de: number; ate: number }
/** Casca do ataque ou tira da fuga da asa em treliça: de uma % da corda à outra. */
export interface Faixa { tipo: "faixa"; id: "ataque" | "fuga"; corda: [number, number]; cheia: boolean }
/** Janela da treliça na fuselagem, vista de lado ("lados": furo ao longo de Z) ou de cima ("cimaBaixo": ao longo de Y). */
export interface Janela { tipo: "janela"; id: string; vista: "lados" | "cimaBaixo"; de: number; ate: number; /** centros (x, distância do eixo) */ losangos: P2[]; /** meia medida do furo em X e na outra direção */ meia: P2; /** cada lado do eixo: fração da altura ou largura da seção */ fracao: number }
export type Item = Nervura | Caverna | Alma | Reforcador | Quadro | Faixa | Janela;

export interface Medidas { tipo: TipoEstrutura; parede: number; nervura: number; passo: number; altura: number }

/** Lugar permitido mais perto de `ideal`, a `d` mm ou mais de cada ponto de `longe`; null = nenhum entre `a` e `b`. Empate: para a frente. */
export function afastar(ideal: number, longe: number[], d: number, a: number, b: number): number | null {
  const pode = (x: number) => x >= a - 1e-9 && x <= b + 1e-9 && longe.every((p) => Math.abs(x - p) >= d - 1e-9);
  const c = [ideal, a, b, ...longe.flatMap((p) => [p - d, p + d])].filter(pode);
  return c.length ? c.reduce((m, x) => { const u = Math.abs(x - ideal), v = Math.abs(m - ideal); return u < v - 1e-9 || (Math.abs(u - v) <= 1e-9 && x > m) ? x : m; }) : null;
}

/** Mudanças à mão de um item, já tiradas da lista: o que sobrar nela é órfão. */
function ajustes(itens: ItemEstrutura[]) {
  const usados = new Set<string>(), por = new Map(itens.map((i) => [i.id, i]));
  return {
    de(id: string) { const i = por.get(id); if (i) usados.add(id); return i; },
    orfaos: () => itens.filter((i) => !usados.has(i.id)).map((i) => `A mudança feita em "${i.id}" não tem mais onde valer: com as medidas de agora esse item não existe.`),
  };
}

/** Trecho do eixo em que a reta outra = x0 + sentido·(s − em) corre dentro da parte vista de cima. */
function cruzamento(p: ReturnType<typeof planta>, em: number, sentido: 1 | -1, x0: number): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], h = b.s - a.s;
    let [u, v] = [0, 1];
    // dentro = (reta − min ≥ 0) e (max − reta ≥ 0), as duas lineares no trecho
    const reta = (s: number) => x0 + sentido * (s - em);
    for (const [f, g] of [[reta(a.s) - a.min, reta(b.s) - b.min], [a.max - reta(a.s), b.max - reta(b.s)]]) {
      if (f < 0 && g < 0) { u = 1; v = 0; break; }
      if (f < 0) u = Math.max(u, f / (f - g));
      else if (g < 0) v = Math.min(v, f / (f - g));
    }
    if (u < v) { lo = Math.min(lo, a.s + u * h); hi = Math.max(hi, a.s + v * h); }
  }
  return hi > lo ? [lo, hi] : null;
}
/** Nervura que cruza menos que isto do eixo (mm) é lasca de canto: não entra. */
const NERVURA_MINIMA = 5;

function nervuras(f: Forma, m: Medidas, aj: ReturnType<typeof ajustes>, altura?: number): Nervura[] {
  const p = planta(f), x0 = f.tipo === "asa" ? (p[0].min + p[0].max) / 2 : 0, folga = Math.max(...p.map((q) => Math.max(Math.abs(q.min - x0), Math.abs(q.max - x0)))), out: Nervura[] = [];
  for (const sentido of [1, -1] as const) for (let k = Math.ceil(-folga / m.passo); k * m.passo <= f.ate - f.de + folga; k++) {
    const id = `nervura${sentido > 0 ? "+" : "-"}:${k}`, regra = f.de + k * m.passo;
    // a regra decide quais existem; a posição à mão só move
    const t = cruzamento(p, regra, sentido, x0);
    if (!t || t[1] - t[0] < NERVURA_MINIMA) continue;
    const a = aj.de(id);
    if (a?.suprimido) continue;
    const em = a?.em ? posicaoDaMarca(a.em, f.de, f.ate) : regra, trecho = a?.em ? cruzamento(p, em, sentido, x0) : t;
    if (!trecho) throw new ErroEstrutura(`${id}: a ${mm(em - f.de)} do começo ela não cruza a parte.`);
    out.push({ tipo: "nervura", id, em, sentido, x0, espessura: a?.espessura ?? m.nervura, ...(altura === undefined ? {} : { altura }), trecho });
  }
  return out;
}

/** Cavernas igualmente espaçadas, longe dos cortes feitos à mão. Na fuselagem, a que não cabe fica de fora com aviso. */
function cavernas(f: Forma, m: Medidas, cortes: number[], aj: ReturnType<typeof ajustes>, avisos: string[]): Caverna[] {
  const L = f.ate - f.de, n = Math.round(L / m.passo), longe = REGRAS.luva.comprimento + REGRAS.longeDoCorte, out: Caverna[] = [];
  const altura = m.altura;
  const espessuraDaRegra = f.tipo === "asa" ? m.nervura : REGRAS.caverna, rampa = REGRAS.rampa * altura;
  for (let i = 1; i < n; i++) {
    const id = `caverna:${i}`, a = aj.de(id);
    if (a?.suprimido) continue;
    const regra = f.de + (L * i) / n, em = a?.em ? posicaoDaMarca(a.em, f.de, f.ate) : afastar(regra, cortes, longe, f.de + longe, f.ate - longe), espessura = a?.espessura ?? espessuraDaRegra;
    if (em === null) { avisos.push(`${id}: os cortes não deixam lugar para ela; ficou de fora.`); continue; }
    if (em - espessura / 2 < f.de || em + espessura / 2 > f.ate) throw new ErroEstrutura(`${id}: a ${mm(em - f.de)} do começo ela sai da parte, que tem ${mm(L)}.`);
    const perto = a?.em ? cortes.find((c) => Math.abs(c - em) < longe - 1e-9) : undefined;
    if (perto !== undefined) avisos.push(`${id}: está a ${mm(Math.abs(perto - em))} de um corte; a luva pede ${mm(longe)}.`);
    if (!cabeOco(f, em, m.parede + altura)) {
      const motivo = `${id}: a seção ${medidaDaSecao(f, em)}, e a caverna de ${mm(altura)} não deixa miolo livre.`;
      if (f.tipo === "asa") throw new ErroEstrutura(motivo, true);
      avisos.push(`${motivo} Ficou de fora.`);
      continue;
    }
    out.push({ tipo: "caverna", id, em, espessura, altura, rampa });
  }
  out.sort((a, b) => a.em - b.em);
  out.forEach((c, i) => { const p = out[i - 1]; if (p && c.em - p.em < (c.espessura + p.espessura) / 2 + p.rampa + c.rampa) throw new ErroEstrutura(`${p.id} e ${c.id} estão a ${mm(c.em - p.em)} uma da outra e as rampas se encontram. Aumente o passo ou diminua a altura.`); });
  return out;
}

/** Parede ao longo do eixo com as cavernas em rampa, e os pontos onde ela muda de inclinação (seções que a malha precisa ter). */
export function paredeAoLongo(parede: number, cs: Caverna[]): { em(s: number): number; quebras: number[] } {
  return {
    em: (s) => parede + Math.max(0, ...cs.map((c) => Math.min(c.altura, c.altura * (1 - (Math.abs(s - c.em) - c.espessura / 2) / c.rampa)))),
    quebras: cs.flatMap((c) => { const a = c.espessura / 2, b = a + c.rampa; return [c.em - b, c.em - a, c.em + a, c.em + b]; }),
  };
}

/** Itens que não dependem de onde a parte é cortada. */
export function itensDaParte(f: Forma, p: EstruturaDaParte, m: Medidas, cortesAMao: number[]): { itens: Item[]; avisos: string[]; orfaos(): string[]; ajuste(id: string): ItemEstrutura | undefined } {
  const aj = ajustes(p.itens), avisos: string[] = [], itens: Item[] = [], T = REGRAS.trelica;
  /** item sem posição própria: só espessura e supressão à mão */
  const fixo = <I extends Alma | Reforcador>(i: I) => {
    const a = aj.de(i.id);
    if (a?.em) throw new ErroEstrutura(`${i.id}: corre ao longo da parte e não tem posição para mudar.`);
    if (!a?.suprimido) itens.push(a?.espessura ? { ...i, espessura: a.espessura } : i);
  };
  if (m.tipo === "semimonocoque") {
    itens.push(...cavernas(f, m, cortesAMao, aj, avisos));
    if (f.tipo === "asa") {
      REGRAS.almas.cordas.forEach((corda, i) => fixo({ tipo: "alma", id: `alma:${i + 1}`, corda, espessura: REGRAS.filete * 2, altura: REGRAS.almas.altura }));
      // sem alma inteira no plano do tubo, a luva dele fica solta entre as cavernas
      for (const t of p.tubos) fixo({ tipo: "alma", id: `almaDoTubo:${t.id}`, corda: t.corda, espessura: REGRAS.filete * 2 });
    } else {
      const { quantos, espessura } = REGRAS.reforcador;
      for (let i = 0; i < quantos; i++) fixo({ tipo: "reforcador", id: `reforcador:${i + 1}`, angulo: (360 * (i + 0.5)) / quantos, espessura, altura: m.altura });
    }
  } else if (f.tipo === "asa") {
    itens.push(...nervuras(f, m, aj));
    if (m.tipo === "trelica") {
      itens.push({ tipo: "faixa", id: "ataque", corda: [0, T.ataque], cheia: false }, { tipo: "faixa", id: "fuga", corda: [T.fuga, 100], cheia: true });
      itens.push({ tipo: "quadro", id: "quadro:raiz", de: f.de, ate: f.de + T.quadroAsa }, { tipo: "quadro", id: "quadro:ponta", de: f.ate - T.quadroAsa, ate: f.ate });
    }
  } else if (m.tipo === "casca") itens.push(...nervuras(f, m, aj, m.altura));
  return { itens, avisos, orfaos: aj.orfaos, ajuste: aj.de };
}

/** Quadros e janelas da fuselagem em treliça: cada parte fecha com um quadro inteiro nas duas pontas, senão o corte solta barras. */
export function trelicaDaFuselagem(f: FormaFuselagem, partes: { de: number; ate: number }[], suprimido: (id: string) => boolean): (Quadro | Janela)[] {
  const T = REGRAS.trelica, a = T.comprimento / 2, c = T.altura / 2, out: (Quadro | Janela)[] = [];
  // losango menor pela meia barra de cada lado, medida na perpendicular
  const k = 1 - T.barra / 2 / ((a * c) / Math.hypot(a, c));
  const maior = (vista: Janela["vista"], de: number, ate: number) => Math.max(...Array.from({ length: 13 }, (_, i) => { const s = f.pele.secaoEm(de + ((ate - de) * i) / 12); return 2 * (vista === "lados" ? s.meiaAltura : s.meiaLargura); }));
  partes.forEach((p, i) => {
    const de = p.de + (i ? T.quadro : T.quadroPrimeiro), ate = p.ate - T.quadro;
    out.push({ tipo: "quadro", id: `quadro:${i + 1}a`, de: p.de, ate: Math.min(de, p.ate) });
    if (ate <= de) return;
    out.push({ tipo: "quadro", id: `quadro:${i + 1}b`, de: ate, ate: p.ate });
    for (const vista of ["lados", "cimaBaixo"] as const) {
      const id = `janela:${i + 1}:${vista}`, meia = maior(vista, de, ate) * T.janela, losangos: P2[] = [];
      if (suprimido(id)) continue;
      for (let j = 0; j * a < ate - de + a; j++) for (let q = -Math.ceil(meia / c) - 1; q <= Math.ceil(meia / c) + 1; q++) {
        if ((q + j) % 2 === 0 && Math.abs(q * c) - k * c < meia) losangos.push([de + j * a, q * c]);
      }
      out.push({ tipo: "janela", id, vista, de, ate, losangos, meia: [k * a, k * c], fracao: T.janela });
    }
  });
  return out;
}

// ---------- tubos ----------

export interface TuboPosicionado {
  id: number;
  diametro: number;
  /** eixo, no sistema local da asa */
  de: Vec3;
  ate: Vec3;
  /** diâmetro do furo e o de fora da luva dele (mm) */
  furo: number;
  luva: number;
  /** menor distância do furo à pele (mm) */
  pele: number;
}

/** Ponto a meia espessura, na % da corda da seção. */
export const meioDaCorda = (s: SecaoAberta, corda: number): P2 => {
  const u = s.ext.length - 1, fuga = (s.ext[u][0] + s.int[u][0]) / 2, x = s.ext[0][0] + ((fuga - s.ext[0][0]) * corda) / 100;
  const y = (l: P2[]) => { let i = l.length - 1; while (i > 1 && l[i - 1][0] > x) i--; const [a, b] = [l[i - 1], l[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); };
  return [x, (y(s.ext) + y(s.int)) / 2];
};
/** Distância de um ponto à pele, no plano da seção (mm). */
export const aPele = (p: P2, s: SecaoAberta) => Math.min(...[s.ext, s.int].flatMap((l) => l.slice(1).map((b, i) => {
  const a = l[i], u: P2 = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1)));
  return Math.hypot(a[0] + k * u[0] - p[0], a[1] + k * u[1] - p[1]);
})));
export const dentroDaSecao = ([x, y]: P2, s: SecaoAberta) => {
  let d = false;
  const l = [...s.ext, ...[...s.int].reverse()];
  l.forEach((a, i) => { const b = l[(i + 1) % l.length]; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) d = !d; });
  return d;
};

/** Eixo reto do tubo, do meio da espessura na raiz ao meio da espessura no fim, e a menor sobra até a pele (negativa = sai da asa). */
function eixoDoTubo(f: FormaAsa, t: TuboEstrutura, ate: number): Pick<TuboPosicionado, "de" | "ate" | "pele"> {
  const z1 = f.de + ((f.ate - f.de) * ate) / 100, a = meioDaCorda(secaoDaAsa(f, f.de), t.corda), b = meioDaCorda(secaoDaAsa(f, z1), t.corda), n = Math.max(2, Math.ceil((z1 - f.de) / 10));
  const zs = [...Array.from({ length: n + 1 }, (_, i) => f.de + ((z1 - f.de) * i) / n), ...f.z.filter((z) => z < z1)];
  // o tubo inclinado corta a seção numa elipse, mais comprida que o diâmetro
  const inclina = Math.hypot(1, (b[0] - a[0]) / (z1 - f.de), (b[1] - a[1]) / (z1 - f.de)), r = (t.diametro / 2 + t.folga) * inclina;
  const pele = Math.min(...zs.map((z) => { const u = (z - f.de) / (z1 - f.de), p: P2 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], s = secaoDaAsa(f, z); return (dentroDaSecao(p, s) ? 1 : -1) * aPele(p, s) - r; }));
  return { de: [...a, f.de], ate: [...b, z1], pele };
}

/** Tubos da asa. O que não cabe é recusado, dizendo até onde caberia. */
export function tubosDaAsa(f: FormaAsa, tubos: TuboEstrutura[], parede: number, filete: number): TuboPosicionado[] {
  const out: TuboPosicionado[] = [];
  for (const t of tubos) {
    const e = eixoDoTubo(f, t, t.ate), furo = t.diametro + 2 * t.folga, luva = furo + 2 * filete;
    if (e.pele < parede - 1e-9) {
      let ate = Math.ceil(t.ate) - 1;
      while (ate > 0 && eixoDoTubo(f, t, ate).pele < parede) ate--;
      throw new ErroEstrutura(`Tubo ${t.id}: Ø${mm(t.diametro)} a ${t.corda} % da corda não cabe com parede de ${mm(parede)}${ate > 0 ? ` até ${t.ate} % da envergadura; cabe até ${ate} %. Diminua o alcance ou o diâmetro.` : " nem na raiz. Use um tubo mais fino ou mude a posição na corda."}`);
    }
    for (const o of out) {
      const n = 100, d = Math.min(...Array.from({ length: n + 1 }, (_, i) => {
        const z = f.de + ((Math.min(e.ate[2], o.ate[2]) - f.de) * i) / n, em = (q: Pick<TuboPosicionado, "de" | "ate">) => [0, 1].map((k) => q.de[k] + ((q.ate[k] - q.de[k]) * (z - q.de[2])) / (q.ate[2] - q.de[2]));
        const [u, v] = [em(e), em(o)];
        return Math.hypot(u[0] - v[0], u[1] - v[1]);
      }));
      if (d < (luva + o.luva) / 2) throw new ErroEstrutura(`Tubos ${o.id} e ${t.id} se encontram: os eixos chegam a ${mm(d)} e precisam de ${mm((luva + o.luva) / 2)}.`);
    }
    out.push({ id: t.id, diametro: t.diametro, furo, luva, ...e });
  }
  return out;
}

