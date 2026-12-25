// Aerofólios — Asa guiada por curvas (puro, sem DOM nem kernel): bordo de ataque, bordo de fuga e linha de diedro
// desenhados em esboços viram as estações da asa. Cada curva chega em pontos densos, no sistema da peça, e é lida
// em função da envergadura. As estações saem com passo pela curvatura: o maior passo cuja reta fica a menos da
// tolerância das curvas. Especificação: docs/funcional/aerofolios.md §7.4.

import type { Trecho } from "../kernel/varredura";
import type { EstacaoAsa, ParamAsa, PerfilAsa, Vec3 } from "../model";
import { conferirTabela, eixoDaTorcao, mm, planta, type AsaGuiada, type EstacaoPronta } from "./asa";
import { ErroAerofolio, type P2 } from "./curva";

export type NomeCurva = "ataque" | "fuga" | "diedro";
export type CurvasDaAsa = Partial<Record<NomeCurva, Vec3[]>>;

export const ROTULO_CURVA: Record<NomeCurva, string> = { ataque: "Bordo de ataque", fuga: "Bordo de fuga", diedro: "Linha de diedro" };

/** desvio pedido entre os painéis retos e as curvas (o critério é 0,05 mm; sobra para a leitura dos pontos) */
const TOL_DESVIO = 0.045;
const MIN_ESTACOES = 8;
const MAX_ESTACOES = 60;
/** a curva pode começar a até isto do centro da asa inteira (mm) */
const TOL_RAIZ = 0.05;
/** canto da curva: mudança de direção maior que isto (rad), e bem maior que a dos pontos vizinhos, ganha uma estação */
const CANTO = (0.5 * Math.PI) / 180;

const erro = (nome: NomeCurva, texto: string) => new ErroAerofolio(`${ROTULO_CURVA[nome]}: ${texto}`);

// ---------- pontos dos esboços ----------

/** Distância máxima dos pontos lidos à curva do esboço (mm). */
const TOL_PONTOS = 1e-4;
/** Passo (rad) para ler elipses do esboço: `trechosDoEsboco` as devolve em pontos. */
export const PASSO_ELIPSE = Math.PI / 4000;

const mais = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const menos = (a: Vec3, b: Vec3) => mais(a, b, -1);
const esc = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vet = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function pontosDoTrecho(t: Trecho): Vec3[] {
  if (t.tipo === "linha") return [t.a, t.b];
  if (t.tipo === "pontos") return t.pts;
  if (t.tipo === "arco") {
    // centro pelos 3 pontos, no plano do arco
    const u = menos(t.m, t.a), v = menos(t.b, t.a), n = vet(u, v), n2 = esc(n, n);
    if (n2 < 1e-18) return [t.a, t.b];
    const c = mais(mais(t.a, vet(v, n), esc(u, u) / (2 * n2)), vet(n, u), esc(v, v) / (2 * n2));
    const ra = menos(t.a, c), r = Math.sqrt(esc(ra, ra)), w = vet(mais([0, 0, 0], n, 1 / Math.sqrt(n2)), ra);
    let ang = Math.atan2(esc(menos(t.b, c), w), esc(menos(t.b, c), ra));
    if (ang <= 0) ang += 2 * Math.PI;
    const k = Math.min(4000, Math.max(8, Math.ceil(ang / Math.sqrt((8 * TOL_PONTOS) / r))));
    return Array.from({ length: k + 1 }, (_, i) => (i === k ? t.b : mais(mais(c, ra, Math.cos((ang * i) / k)), w, Math.sin((ang * i) / k))));
  }
  if (t.tipo === "bezier") {
    // flecha ≤ (graus·(graus − 1)/8)·máx|2ª diferença|/k²
    const g = t.pts.length - 1;
    let d2 = 0;
    for (let i = 0; i + 2 <= g; i++) d2 = Math.max(d2, Math.hypot(...menos(mais(t.pts[i], t.pts[i + 2], 1), mais([0, 0, 0], t.pts[i + 1], 2))));
    const k = Math.min(4000, Math.max(1, Math.ceil(Math.sqrt((g * (g - 1) * d2) / (8 * TOL_PONTOS)))));
    return Array.from({ length: k + 1 }, (_, i) => {
      let q = t.pts;
      while (q.length > 1) q = q.slice(1).map((x, j) => mais(q[j], menos(x, q[j]), i / k));
      return q[0];
    });
  }
  throw new Error("a curva é fechada; use uma curva aberta, da raiz à ponta.");
}

/** Pontos densos da cadeia de trechos já ordenada (`encadear`). */
export const pontosDosTrechos = (ts: Trecho[]): Vec3[] => ts.flatMap((t, i) => pontosDoTrecho(t).slice(i ? 1 : 0));

// ---------- curva em função da envergadura ----------

/** Pontos [envergadura, valor], envergadura crescente. */
class CurvaZ {
  constructor(readonly p: P2[]) {}
  get inicio() {
    return this.p[0][0];
  }
  get fim() {
    return this.p[this.p.length - 1][0];
  }
  /** índice do primeiro ponto com envergadura > z */
  depois(z: number): number {
    let a = 0, b = this.p.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.p[m][0] > z) b = m;
      else a = m + 1;
    }
    return a;
  }
  em(z: number): number {
    const i = this.depois(z);
    if (!i) return this.p[0][1];
    if (i === this.p.length) return this.p[i - 1][1];
    const [a, b] = [this.p[i - 1], this.p[i]];
    return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
  }
  /** Maior distância da curva à reta que liga os pontos dela em `a` e `b`. */
  desvio(a: number, b: number): number {
    const va = this.em(a), dz = b - a, dv = this.em(b) - va, L = Math.hypot(dz, dv);
    if (L < 1e-12) return 0;
    const i0 = this.depois(a), i1 = this.depois(b);
    let pior = 0;
    const passo = Math.max(1, Math.floor((i1 - i0) / 400));
    for (let i = i0; i < i1; i += passo) pior = Math.max(pior, Math.abs((this.p[i][0] - a) * dv - (this.p[i][1] - va) * dz) / L);
    return pior;
  }
  cantos(): number[] {
    const giro = (i: number) => {
      if (i < 1 || i >= this.p.length - 1) return 0;
      const [a, b, c] = [this.p[i - 1], this.p[i], this.p[i + 1]];
      return Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
    };
    return this.p.flatMap(([z], i) => (giro(i) > Math.max(CANTO, 5 * Math.min(giro(i - 1), giro(i + 1))) ? [z] : []));
  }
}

/** Lê a curva como função da envergadura, no lado em que ela avança mais. */
function lerCurva(nome: NomeCurva, pts: Vec3[], vertical: boolean): { c: CurvaZ; lado: 1 | -1 } {
  const k = vertical ? 1 : 2;
  // altura da deriva (envergadura +Y) cresce para −Z, como em `naPeca`
  const valor = (q: Vec3) => (nome === "diedro" ? (vertical ? -q[2] : q[1]) : q[0]);
  let l = pts.map((q): P2 => [q[k], valor(q)]);
  const zs = l.map((q) => q[0]), [min, max] = [Math.min(...zs), Math.max(...zs)];
  if (!(max - min > 1)) throw erro(nome, `a curva não avança na envergadura (direção ${vertical ? "Y" : "Z"} da peça). Desenhe-a no plano ${nome === "diedro" ? "Lateral" : vertical ? "Frontal" : "Superior"}.`);
  const lado = max >= -min ? 1 : -1;
  l = l.map(([z, v]) => [lado * z, v]);
  if (l[0][0] > l[l.length - 1][0]) l.reverse();
  const topo = Math.max(...l.map((q) => q[0])), extensao = topo - Math.max(0, l[0][0]);
  const out: P2[] = [];
  let salto = 0;
  for (const q of l) {
    const u = out[out.length - 1];
    if (!u) out.push(q);
    else if (q[0] > u[0] + 1e-9) {
      if (salto > TOL_RAIZ) throw erro(nome, `a curva tem um degrau a ${mm(u[0])} da raiz (trecho sem avanço na envergadura). Tire esse trecho.`);
      out.push(q);
    } else if (q[0] < u[0] - 1e-3) {
      // a spline pode passar um pouco da ponta e voltar: a asa acaba no ponto mais afastado
      if (topo - l[l.length - 1][0] <= 0.02 * extensao && u[0] >= topo - 1e-3) break;
      throw erro(nome, "a curva volta para trás na envergadura. Ela precisa ir da raiz à ponta uma vez só (um esboço para cada bordo).");
    } else if (out.length === 1) out[0] = [u[0], q[1]]; // trecho parado no começo: vale o fim dele
    else salto = Math.max(salto, Math.abs(q[1] - u[1])); // só no fim da curva é aceito
  }
  // desenhada dos dois lados da raiz: vale o lado maior
  const c = new CurvaZ(out);
  if (c.inicio < 0) {
    const i = c.depois(0);
    return { c: new CurvaZ([[0, c.em(0)], ...out.slice(i)]), lado };
  }
  return { c, lado };
}

// ---------- estações ----------

/** Estações entre `ini` e `fim`, cada uma o mais longe possível com o painel reto a `tol` das curvas. */
function marchar(curvas: CurvaZ[], paradas: number[], tol: number, limite: number): number[] {
  const out = [paradas[0]];
  for (let k = 1; k < paradas.length; k++) {
    const fim = paradas[k];
    let z = paradas[k - 1];
    const cabe = (b: number) => curvas.every((c) => c.desvio(z, b) <= tol);
    while (z < fim) {
      if (out.length > limite) return out;
      if (cabe(fim)) z = fim;
      else {
        let a = z, b = fim;
        for (let i = 0; i < 40 && b - a > 1e-6; i++) {
          const m = (a + b) / 2;
          if (cabe(m)) a = m;
          else b = m;
        }
        z = a > z ? a : Math.min(fim, z + 1e-3);
      }
      out.push(z);
    }
  }
  return out;
}

function distribuir(curvas: CurvaZ[], paradas: number[]): number[] {
  const n = (tol: number) => marchar(curvas, paradas, tol, MAX_ESTACOES).length;
  // [a, b]: `b` cabe no número de estações pedido, `a` não
  const menorTol = (a: number, b: number, max: number) => {
    for (let i = 0; i < 14; i++) {
      const m = Math.sqrt(a * b);
      if (n(m) <= max) b = m;
      else a = m;
    }
    return b;
  };
  let tol = TOL_DESVIO;
  if (n(tol) > MAX_ESTACOES) {
    while (n(tol) > MAX_ESTACOES && tol < 1e4) tol *= 2;
    tol = menorTol(tol / 2, tol, MAX_ESTACOES);
  } else tol = menorTol(1e-4, tol, Math.max(MIN_ESTACOES, n(tol))); // mesmas estações, painéis com o desvio igual
  const z = marchar(curvas, paradas, tol, MAX_ESTACOES);
  while (z.length < MIN_ESTACOES) {
    let k = 1;
    for (let i = 2; i < z.length; i++) if (z[i] - z[i - 1] > z[k] - z[k - 1]) k = i;
    z.splice(k, 0, (z[k - 1] + z[k]) / 2);
  }
  return z;
}

const linear = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Estações da asa pelas curvas. O que não vem de curva sai da tabela, interpolado: perfil, torção e espessura
 * sempre; corda sem o bordo de fuga; enflechamento sem o de ataque; diedro sem a linha de diedro. Na tabela, a
 * primeira estação é a raiz, a última é a ponta (onde ela cair) e as do meio valem na posição digitada.
 */
export function asaPorCurvas(p: ParamAsa, pontos: CurvasDaAsa): AsaGuiada {
  const avisos: string[] = [];
  const nomes = (Object.keys(ROTULO_CURVA) as NomeCurva[]).filter((n) => pontos[n]);
  if (!nomes.length) throw new ErroAerofolio("Escolha ao menos uma curva para guiar a asa.");
  if (p.estacoes.length < 2) throw new ErroAerofolio(conferirTabela(p)!);
  const lidas = nomes.map((n) => ({ nome: n, ...lerCurva(n, pontos[n]!, p.vertical) }));
  const curva = (n: NomeCurva) => lidas.find((x) => x.nome === n)?.c;
  const [ataque, fuga, diedro] = [curva("ataque"), curva("fuga"), curva("diedro")];

  // raiz e ponta: o trecho que todas as curvas cobrem, cortado na envergadura máxima
  let z0 = Math.max(...lidas.map((x) => x.c.inicio));
  if (z0 <= TOL_RAIZ) z0 = 0;
  if (p.inteira && z0) {
    const n = lidas.find((x) => x.c.inicio === z0)!.nome;
    throw erro(n, `a curva começa a ${mm(z0)} do centro da asa. Na asa inteira ela precisa começar em ${p.vertical ? "Y" : "Z"} = 0; leve o começo até lá ou desmarque a asa inteira.`);
  }
  const menor = lidas.reduce((a, b) => (b.c.fim < a.c.fim ? b : a)), maior = Math.max(...lidas.map((x) => x.c.fim));
  let b = menor.c.fim, limite: string | null = ROTULO_CURVA[menor.nome];
  if (p.envergaduraMax > 0 && z0 + p.envergaduraMax < b) {
    b = z0 + p.envergaduraMax;
    limite = null;
  } else if (maior - b > Math.max(1, 0.01 * b)) avisos.push(`As curvas acabam em lugares diferentes: a asa vai até ${mm(b - z0)} da raiz, onde acaba a curva ${limite}.`);
  if (!(b - z0 > 1)) throw new ErroAerofolio("As curvas não cobrem o mesmo trecho da envergadura: confira onde elas começam e acabam.");

  // tabela na envergadura das curvas (posições a partir da raiz)
  const tabelar = (fim: number): EstacaoAsa[] => {
    const es = p.estacoes, ult = es.length - 1;
    const meio = es.slice(1, ult).filter((e) => e.posicao < fim - z0 - 1e-3);
    return [{ ...es[0], posicao: 0 }, ...meio.map((e) => ({ ...e })), { ...es[ult], posicao: fim - z0 }];
  };
  const fora = p.estacoes.slice(1, -1).filter((e) => e.posicao >= b - z0 - 1e-3).length;
  if (fora) avisos.push(`${fora === 1 ? "Uma estação da tabela fica" : `${fora} estações da tabela ficam`} além da ponta (${mm(b - z0)}) e não ${fora === 1 ? "foi usada" : "foram usadas"}.`);

  /** corda e bordo de ataque em cada estação da tabela, já com as curvas */
  const plantaDaTabela = (es: EstacaoAsa[]) => {
    if (fuga && !ataque && p.modoEnflechamento === "angulo") {
      // 1/4 da corda pelo ângulo, fuga pela curva: x = (4q − fuga)/3
      let x = 0, q = fuga.em(z0) / 4;
      return es.map((e, i) => {
        const te = fuga.em(z0 + e.posicao);
        if (i) {
          q += (e.posicao - es[i - 1].posicao) * Math.tan((e.enflechamento * Math.PI) / 180);
          x = (4 * q - te) / 3;
        }
        return { x, y: 0, z: e.posicao, corda: te - x };
      });
    }
    return planta({ ...p, estacoes: es });
  };
  const ler = (es: EstacaoAsa[]) => {
    const pl = plantaDaTabela(es);
    // o diedro não depende da corda: vem sempre da tabela inteira
    const alturas = planta({ ...p, estacoes: es }).map((q) => q.y);
    const achar = (z: number) => {
      let i = 1;
      while (i < es.length - 1 && z - z0 > es[i].posicao) i++;
      return { i, t: Math.min(1, Math.max(0, (z - z0 - es[i - 1].posicao) / (es[i].posicao - es[i - 1].posicao))) };
    };
    return (z: number) => {
      const { i, t } = achar(z);
      const x = ataque ? ataque.em(z) : linear(pl[i - 1].x, pl[i].x, t);
      return {
        i, t, x, y: diedro ? diedro.em(z) : linear(alturas[i - 1], alturas[i], t),
        corda: fuga ? fuga.em(z) - x : linear(pl[i - 1].corda, pl[i].corda, t),
      };
    };
  };

  let em = ler(tabelar(b));
  if (fuga) b = cortarNaCorda((z) => em(z).corda, z0, b, p, avisos);
  const es = tabelar(b);
  // confere a tabela com a corda e a posição de verdade
  const naTabela = es.map((e) => ({ ...e, corda: fuga ? em(z0 + e.posicao).corda : e.corda }));
  const ruim = conferirTabela({ ...p, estacoes: naTabela });
  if (ruim) throw new ErroAerofolio(ruim);
  em = ler(es);

  const usadas = lidas.map((x) => x.c);
  const meio = es.slice(1, -1).map((e) => z0 + e.posicao);
  const paradas = [z0, ...[...meio, ...usadas.flatMap((c) => c.cantos())].filter((z) => z > z0 + 1e-3 && z < b - 1e-3).sort((x, y) => x - y), b]
    .filter((z, i, l) => !i || z - l[i - 1] > 1e-3);
  if (paradas.length > MAX_ESTACOES) throw new ErroAerofolio(`As curvas têm cantos demais (${paradas.length - 2}): a asa usa até ${MAX_ESTACOES} estações. Troque a sequência de linhas por uma spline.`);
  const zs = distribuir(usadas, paradas);
  const desvio = zs.reduce((s, z, i) => (i ? Math.max(s, ...usadas.map((c) => c.desvio(zs[i - 1], z))) : 0), 0);
  if (desvio > 0.05) avisos.push(`Com ${MAX_ESTACOES} estações, os painéis passam a até ${mm(desvio)} das curvas. Suavize a curva onde ela dobra mais.`);

  const perfil = (id: number) => p.perfis.find((x) => x.id === id) as PerfilAsa;
  const estacoes = zs.map((z, k): EstacaoPronta => {
    const { i, t, x, y, corda } = em(z), a = es[i - 1], c = es[i], [pa, pc] = [perfil(a.perfil), perfil(c.perfil)];
    const misturar = (l: P2[], m: P2[]) => (l === m || !t ? l : t === 1 ? m : l.map((q, j): P2 => [linear(q[0], m[j][0], t), linear(q[1], m[j][1], t)]));
    // nome: o da estação da tabela quando é ela; as outras contam a partir da raiz
    const daTabela = k === zs.length - 1 ? es[es.length - 1] : es.find((e) => Math.abs(z0 + e.posicao - z) < 1e-6);
    return {
      nome: daTabela ? String(daTabela.id) : `c${k}`, x, y, z, corda,
      extradorso: misturar(pa.extradorso, pc.extradorso), intradorso: misturar(pa.intradorso, pc.intradorso),
      espessura: linear(a.espessura, c.espessura, t), torcao: linear(a.torcao, c.torcao, t), eixoTorcao: linear(eixoDaTorcao(a), eixoDaTorcao(c), t),
    };
  });
  return { estacoes, lado: lidas[0].lado, desvio, limite, avisos };
}

/** Bordos que se encontram na ponta: a asa acaba onde a corda ainda aceita o bordo de fuga mínimo. */
function cortarNaCorda(corda: (z: number) => number, z0: number, b: number, p: ParamAsa, avisos: string[]): number {
  const raiz = corda(z0), N = 1000;
  const minima = Math.max(5 * p.fugaMinima, 0.01 * raiz, 0.5);
  if (raiz < 0) throw new ErroAerofolio("O bordo de fuga está na frente do bordo de ataque: a corda vai do ataque para a fuga no sentido +X. Troque as duas curvas ou redesenhe.");
  if (raiz <= minima) throw new ErroAerofolio(`A corda na raiz (${mm(raiz)}) é pequena demais para o bordo de fuga mínimo de ${mm(p.fugaMinima)}.`);
  const z = (i: number) => z0 + ((b - z0) * i) / N;
  let i = 1;
  while (i <= N && corda(z(i)) >= minima) i++;
  if (i > N) return b;
  for (let j = i + 1; j <= N; j++) if (corda(z(j)) >= minima) throw new ErroAerofolio(`Os bordos de ataque e de fuga se tocam ou se cruzam a ${mm(z(i) - z0)} da raiz, antes da ponta.`);
  let [a, c] = [z(i - 1), z(i)];
  for (let k = 0; k < 50; k++) {
    const m = (a + c) / 2;
    if (corda(m) >= minima) a = m;
    else c = m;
  }
  if (b - a > 0.02 * (b - z0)) avisos.push(`A asa acaba a ${mm(a - z0)} da raiz: dali para a ponta a corda fica menor que ${mm(minima)}.`);
  return a;
}
