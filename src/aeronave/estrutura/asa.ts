// Malha da meia asa em casca com nervuras cruzadas, tubo e luva do tubo (docs/funcional/estrutura-aeronave.md §4.2, E2a).
// No sistema local da forma: em pé, raiz em Z = 0. Corpo = pele − vazio − furo, com vazio = oco − (nervuras ∪ luva).
// Com a junta (E5, §10.11), a raiz segue a pele da fuselagem: tampa e castelo da porca saem do vazio; o que fica dentro da
// fuselagem, o furo do parafuso e a cavidade da porca saem do corpo.

import type { P2 } from "../../aerofolios/curva";
import { secaoDaAsa, type FormaAsa } from "./forma";
import type { M, OficinaMalha, V3 } from "./malha";
import { REGRAS_JUNTA, type Junta } from "./junta";
import { fimDoCastelo, type PlanoDaParte } from "./plano";
import type { Nervura } from "./posicoes";
import { ErroEstrutura } from "./regras";
import { secaoInterna } from "./secao";

/** Distância entre anéis ao longo da asa (mm). */
const PASSO = 10;
/** Quanto o que corta passa da boca que tem de ficar aberta (mm). */
const SOBRA = 1;
/** Célula menor que isto (mm³) não é oco, é lasca entre nervura, luva e pele: sai cheia. */
export const CELULA_MINIMA = 1;

const anel = (s: { ext: P2[]; int: P2[] }, z: number): V3[] => [...s.ext, ...s.int.slice(1).reverse()].map(([x, y]): V3 => [x, y, z]);

/** Posições dos anéis de `a` a `b`: as estações, as `quebras` e o que faltar para nenhum vão passar de `PASSO`. */
function posicoes(f: FormaAsa, a: number, b: number, quebras: number[] = []): number[] {
  const fixas = [a, ...[...f.z, ...quebras].filter((z) => z > a + 1e-6 && z < b - 1e-6), b].sort((x, y) => x - y).filter((z, i, l) => !i || z > l[i - 1] + 1e-6);
  return fixas.flatMap((z, i) => {
    if (!i) return [z];
    const h = z - fixas[i - 1], n = Math.ceil(h / PASSO - 1e-9);
    return Array.from({ length: n }, (_, k) => (k === n - 1 ? z : fixas[i - 1] + (h * (k + 1)) / n));
  });
}

/** Ponta arredondada: meia-volta em cada ponto da corda, do extradorso ao intradorso, como em `pontaRedonda`. */
function pontaRedonda(k: OficinaMalha, f: FormaAsa): M {
  const e = f.ext[f.ext.length - 1], i = f.int[f.int.length - 1], n = 16;
  return k.deAneis(e.map((a, j) => {
    const b = i[j], h = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
    return Array.from({ length: n + 1 }, (_, q): V3 => {
      // as duas bordas são os próprios pontos da pele: sem isso a emenda abriria fresta
      if (q === 0 || q === n) return [...(q ? b : a), f.ate] as V3;
      const u = (1 - Math.cos((Math.PI * q) / n)) / 2;
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, f.ate + h * Math.sin((Math.PI * q) / n)];
    });
  }));
}

/** Pele cheia, com a ponta arredondada se houver. */
export function peleDaAsa(k: OficinaMalha, f: FormaAsa): M {
  const pele = () => k.deAneis(posicoes(f, f.de, f.ate).map((z) => anel(secaoDaAsa(f, z), z)));
  return f.sobra ? k.escopo((g) => k.unir([g(pele()), g(pontaRedonda(k, f))])) : pele();
}

/**
 * Oco com a parede pedida em cada posição, só nos trechos `ocos`. Passa da raiz e da ponta, para as bocas saírem abertas;
 * onde a asa fica maciça antes da ponta, ou a ponta é arredondada, ele termina ali.
 */
export function ocoDaAsa(k: OficinaMalha, f: FormaAsa, ocos: [number, number][], parede: { em(z: number): number; quebras: number[] }): M {
  return k.escopo((g) => k.unir(ocos.map(([a, b]) => {
    const aneis = posicoes(f, a, b, parede.quebras).map((z) => {
      const s = secaoInterna(secaoDaAsa(f, z), parede.em(z));
      if (!s) throw new ErroEstrutura(`A ${z.toFixed(1)} mm da raiz não cabe oco.`);
      return anel(s, z);
    });
    const levar = (l: V3[], z: number) => l.map(([x, y]): V3 => [x, y, z]);
    if (a < f.de + 1e-6) aneis.unshift(levar(aneis[0], f.de - SOBRA));
    if (b > f.ate - 1e-6 && !f.sobra) aneis.push(levar(aneis[aneis.length - 1], f.ate + SOBRA));
    return g(k.deAneis(aneis));
  })));
}

/** Placa da nervura: contém Y e a reta z = em + sentido·(x − x0), no trecho em que ela cruza a asa. */
export function placaDaNervura(k: OficinaMalha, f: FormaAsa, n: Nervura): M {
  const ys = [...f.ext, ...f.int].flat().map((p) => p[1]), y0 = Math.min(...ys) - SOBRA, y1 = Math.max(...ys) + SOBRA;
  const z = (n.trecho[0] + n.trecho[1]) / 2;
  // a sobra cobre a quina da placa que passa da linha do meio
  const comprimento = (n.trecho[1] - n.trecho[0]) * Math.SQRT2 + 4 * n.espessura + 2 * SOBRA;
  return k.placa([n.x0 + n.sentido * (z - n.em), (y0 + y1) / 2, z], [comprimento, y1 - y0, n.espessura], [0, -45 * n.sentido, 0]);
}

/** Furos e luvas dos tubos do plano, já passando das bocas; `mais` engrossa a luva (mm no raio e no fundo). */
export function cilindrosDosTubos(k: OficinaMalha, p: PlanoDaParte, mais = 0): { furos: M[]; luvas: M[] } {
  const f = p.forma as FormaAsa, furos: M[] = [], luvas: M[] = [];
  for (const t of p.tubos) {
    const d = t.ate.map((v, i) => v - t.de[i]) as V3, c = Math.hypot(...d);
    // na boca o cilindro inclinado precisa passar do plano da seção; no meio da asa ele acaba no lugar pedido
    const passar = SOBRA + (t.luva / 2) * (Math.hypot(d[0], d[1]) / c), aberta = t.ate[2] > f.ate - 1e-6 && !f.sobra;
    const ao = (l: number): V3 => t.de.map((v, i) => v + (d[i] * l) / c) as V3;
    furos.push(k.cilindro(ao(-passar), ao(c + (aberta ? passar : 0)), t.furo / 2));
    luvas.push(k.cilindro(ao(-passar), ao(c + (aberta ? passar : p.parede + mais)), t.luva / 2 + mais));
  }
  return { furos, luvas };
}

/** Lado das células da superfície da raiz, em X e em Y (mm): de 45 mm de raio, a corda entre nós fica a 0,003 mm da pele. */
const CELULA = [2.5, 1] as const;

/** Tudo o que fica dentro da fuselagem mais a folga, na região da raiz da asa: em cima, a pele dela; o resto é reto. */
function foraDaRaiz(k: OficinaMalha, f: FormaAsa, j: Junta, folga: number, z0: number): M {
  const alto = Math.min(f.ate, j.lado.max + folga + REGRAS_JUNTA.parafuso.reforco), zs = [z0, ...f.z.filter((z) => z > z0 && z < alto), alto];
  // entre estações a seção anda em linha reta: as das pontas de cada trecho cercam as do meio
  const pts = zs.flatMap((z) => { const s = secaoDaAsa(f, z); return [...s.ext, ...s.int]; });
  const eixos = CELULA.map((passo, c) => { const v = pts.map((p) => p[c]), a = Math.min(...v) - SOBRA, b = Math.max(...v) + SOBRA, n = Math.ceil((b - a) / passo); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); });
  const [xs, ys] = eixos, o = j.tubo.eixo;
  const altura = (p: P2): number => {
    const w = j.lado.em(p);
    if (w !== null) return w;
    // fora da fuselagem não há asa: vale a borda dela, na direção do tubo
    let [a, b] = [0, 1];
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (j.lado.em([o[0] + (p[0] - o[0]) * m, o[1] + (p[1] - o[1]) * m]) === null) b = m; else a = m; }
    return j.lado.em([o[0] + (p[0] - o[0]) * a, o[1] + (p[1] - o[1]) * a])!;
  };
  const nx = xs.length, ny = ys.length, n = nx * ny, cima: number[] = [], baixo: number[] = [], tri: number[] = [], id = (i: number, l: number) => i * ny + l;
  const w = xs.map((x) => ys.map((y) => altura([x, y])));
  /** quanto o nó sobe para a corda entre ele e os vizinhos não passar por dentro da fuselagem, que é curva para fora */
  const flecha = (a: number | undefined, m: number, b: number | undefined) => (a === undefined || b === undefined ? 0 : Math.max(0, m - (a + b) / 2) / 3);
  xs.forEach((x, i) => ys.forEach((y, l) => {
    const m = w[i][l], sobe = flecha(w[i - 1]?.[l], m, w[i + 1]?.[l]) + flecha(w[i][l - 1], m, w[i][l + 1]);
    cima.push(x, y, Math.max(z0 - SOBRA / 2, m + sobe + folga));
    baixo.push(x, y, z0 - SOBRA);
  }));
  const quadro = (a: number, b: number, c: number, d: number) => tri.push(a, b, c, a, c, d);
  for (let i = 1; i < nx; i++) for (let l = 1; l < ny; l++) {
    const [a, b, c, d] = [id(i - 1, l - 1), id(i, l - 1), id(i, l), id(i - 1, l)];
    quadro(a, b, c, d);
    quadro(n + a, n + d, n + c, n + b);
  }
  for (let i = 1; i < nx; i++) { const [a, b, c, d] = [id(i - 1, 0), id(i, 0), id(i - 1, ny - 1), id(i, ny - 1)]; quadro(n + a, n + b, b, a); quadro(n + d, n + c, c, d); }
  for (let l = 1; l < ny; l++) { const [a, b, c, d] = [id(0, l - 1), id(0, l), id(nx - 1, l - 1), id(nx - 1, l)]; quadro(n + b, n + a, a, b); quadro(n + c, n + d, d, c); }
  return k.deMalha({ pos: new Float32Array([...cima, ...baixo]), tri: new Uint32Array(tri) });
}

/** O que a junta soma ao cheio (tampa da raiz e castelo da porca) e o que tira do corpo. `z0`: abaixo dele não sobra nada. */
function pecasDaJunta(k: OficinaMalha, p: PlanoDaParte, j: Junta): { z0: number; cheios: M[]; fora: M[] } {
  const f = p.forma as FormaAsa, b = j.parafuso, [x, y] = b.eixo, z0 = Math.max(f.de, j.lado.min - SOBRA), em = (z: number): V3 => [x, y, z];
  const raiz = foraDaRaiz(k, f, j, p.folga, z0);
  return {
    z0,
    cheios: [raiz.translate([0, 0, REGRAS_JUNTA.parafuso.reforco]), k.cilindro(em(z0 - SOBRA), em(fimDoCastelo(p, j)), b.raioDaCavidade + p.parede)],
    fora: [raiz, k.cilindro(em(z0 - SOBRA), em(b.ponta[2] + p.folga), b.furo / 2), k.escopo((g) => g(k.wasm.Manifold.cylinder(b.alturaDaPorca + p.folga, b.raioDaCavidade, b.raioDaCavidade, 6)).translate(em(b.porca[2])))],
  };
}

/**
 * Meia asa pronta, num sólido só. O devolvido é de quem chamou. Só o tipo casca; os outros são da E2b.
 * `recortes` (moveis.ts): o que sai da asa e o que fica cheio em volta; continuam de quem chamou.
 */
export function malhaDaAsa(k: OficinaMalha, p: PlanoDaParte, recortes?: { cheios: M[]; fora: M[] }): M {
  const f = p.forma;
  if (f.tipo !== "asa" || p.tipo !== "casca") throw new ErroEstrutura("Esta malha só vale para asa em casca com reforço.");
  return k.escopo((g) => {
    const cheios = p.itens.map((i) => {
      if (i.tipo !== "nervura" || i.altura !== undefined) throw new ErroEstrutura(`${i.id}: este reforço não existe na asa em casca.`);
      return g(placaDaNervura(k, f, i));
    });
    const { furos, luvas } = cilindrosDosTubos(k, p);
    furos.forEach(g);
    cheios.push(...luvas.map(g));
    const junta = p.junta && pecasDaJunta(k, p, p.junta);
    if (junta) { junta.fora.forEach(g); cheios.push(...junta.cheios.map(g)); }
    if (recortes) cheios.push(...recortes.cheios);
    let corpo = g(peleDaAsa(k, f)), vazio = g(ocoDaAsa(k, f, p.ocos, { em: () => p.parede, quebras: [] }));
    if (cheios.length) vazio = g(k.semRestos(g(vazio.subtract(g(k.unir(cheios)))), CELULA_MINIMA));
    corpo = corpo.subtract(vazio);
    const fora = [...furos, ...(junta?.fora ?? []), ...(recortes?.fora ?? [])];
    if (fora.length) corpo = g(corpo).subtract(g(k.unir(fora)));
    return junta && junta.z0 > f.de ? g(corpo).trimByPlane([0, 0, 1], junta.z0) : corpo;
  });
}
