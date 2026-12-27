// Superfícies móveis da Asa: contas puras (sem DOM nem kernel). Especificação: docs/funcional/aeronave.md §3.3 e §6.
// Confere o trecho, acha o eixo da articulação, desenha as ferramentas de corte e mede folga e curso livre.
//
// A parte móvel gira como corpo rígido em torno do eixo REAL (a reta entre as articulações das duas pontas do trecho,
// com enflechamento e diedro). Por isso tudo nasce no sistema do eixo:
// - o nariz da móvel e o berço da asa são cones do mesmo eixo: a folga entre eles não muda com a deflexão;
// - as paredes dos lados são perpendiculares ao eixo: a móvel gira no plano delas, sem encostar;
// - o raio do nariz cresce o mínimo para o revestimento da móvel não alcançar a borda do berço na faixa do tipo.
// Onde a parede não pode ser perpendicular (raiz da asa inteira, vizinha com outro eixo), o corte é o plano comum e a
// móvel recua o que a rotação avança.
//
// Sistema das contas: X para trás, Y para cima, S na envergadura (0 na raiz), já com incidência, sem pose.
// `daAsa` leva de volta ao sistema da asa (deriva e metade do lado negativo inclusive).

import type { ParamAsa, Vec3 } from "../model";
import { mm, type MontagemAsa } from "../aerofolios/asa";
import { areaComSinal, type P2 } from "../aerofolios/curva";
import { avaliarBSpline } from "../esboco/aerofolio";
import {
  areaDentroDe, contornoDentro, contornoFora, contornoFresta, entreLinhas, inclinacaoDegrau, limitesDoPolo, mover2D, movimentoAte, noPerfil, paralela, raioQueCabe,
  razaoDoPolo, deslocamento, type ContornoFenda, type Fronteira, type Movimento,
} from "./fenda";
import type { Superficie, TipoSuperficie } from "./tipos";

/** espessura da chapa do flap bipartido e do freio (mm) */
export const CHAPA = 1.2;
/** o que sobra da asa atrás de uma chapa (mm) */
export const SOBRA_MINIMA = 0.8;
export const FOLGA_MIN = 0.1;
export const FOLGA_MAX = 5;
/** articulação do freio, em % da corda, quando não vem `posicao` */
export const POSICAO_FREIO = 60;
/** comprimento mínimo da móvel na envergadura (mm) */
const TRECHO_MINIMO = 5;
/** espessura mínima do perfil na articulação (mm) */
const ESPESSURA_MINIMA = 1;
/** trechos a menos disto (mm) contam como encostados um no outro, na raiz ou na ponta */
const ENCOSTO = 0.01;

export interface TipoMovel {
  nome: string;
  genero: "o" | "a";
  /** articulada = o perfil inteiro atrás do eixo; chapa = só o revestimento de baixo (−1) ou de cima (1); fenda = src/aeronave/fenda.ts */
  forma: "articulada" | "chapa" | "fenda";
  /** fenda: no bordo de ataque (slot e slat) */
  frente?: true;
  lado?: 1 | -1;
  /** ° em que a folga se mantém por construção */
  faixa: [number, number];
  /** ° aceitos em `deflexao` */
  limite: [number, number];
  /** % da corda */
  corda: [number, number];
}

export const TIPOS: Partial<Record<TipoSuperficie, TipoMovel>> = {
  aileron: { nome: "aileron", genero: "o", forma: "articulada", faixa: [-30, 30], limite: [-60, 60], corda: [5, 60] },
  flap: { nome: "flap", genero: "o", forma: "articulada", faixa: [-45, 45], limite: [-60, 60], corda: [5, 60] },
  profundor: { nome: "profundor", genero: "o", forma: "articulada", faixa: [-35, 35], limite: [-60, 60], corda: [5, 60] },
  leme: { nome: "leme", genero: "o", forma: "articulada", faixa: [-35, 35], limite: [-60, 60], corda: [5, 60] },
  movelV: { nome: "móvel da cauda em V", genero: "o", forma: "articulada", faixa: [-35, 35], limite: [-60, 60], corda: [5, 60] },
  flapBipartido: { nome: "flap bipartido", genero: "o", forma: "chapa", lado: -1, faixa: [0, 60], limite: [0, 60], corda: [5, 50] },
  freio: { nome: "freio aerodinâmico", genero: "o", forma: "chapa", lado: 1, faixa: [0, 60], limite: [0, 90], corda: [5, 40] },
  flapFenda: { nome: "flap com fenda", genero: "o", forma: "fenda", faixa: [0, 40], limite: [0, 40], corda: [15, 45] },
  flapFowler: { nome: "flap Fowler", genero: "o", forma: "fenda", faixa: [0, 40], limite: [0, 40], corda: [15, 45] },
  slat: { nome: "slat", genero: "o", forma: "fenda", frente: true, faixa: [0, 25], limite: [0, 25], corda: [10, 30] },
  slot: { nome: "slot", genero: "o", forma: "fenda", frente: true, faixa: [0, 0], limite: [0, 0], corda: [10, 30] },
};
/** ° em que o Fowler termina de sair; daí em diante ele só gira */
export const GIRO_FOWLER = 10;
/** Teto por baixo do lábio: % do comprimento da móvel atrás do nariz (pedido e mínimo). */
const LABIO = { flapFenda: [0.18, 0.1], flapFowler: [0.6, 0.35] } as const;
/** altura do centro do nariz sobre o intradorso, em raios: o arco começa a ~40° do intradorso, e a fresta abre ali também */
const ALTURA_NARIZ = 0.65;

export const nomeSuperficie = (s: Pick<Superficie, "tipo" | "id">) => `${TIPOS[s.tipo]?.nome ?? "superfície"} ${s.id}`;
/** No começo de frase: "Flap 1". */
export const tituloSuperficie = (s: Pick<Superficie, "tipo" | "id">) => nomeSuperficie(s).replace(/^./, (c) => c.toUpperCase());
/** Começo do nome das faces: "flap1", "aileron2E" (E = lado espelhado). */
export const prefixoSuperficie = (s: Pick<Superficie, "tipo" | "id">, espelhada = false) => `${s.tipo}${s.id}${espelhada ? "E" : ""}`;

/** Deflexão do lado espelhado. Chapa e fenda só abrem para um lado: ao contrário = fechada. */
export function deflexaoOposta(s: Superficie): number {
  if (s.ladoOposto === "igual") return s.deflexao;
  return TIPOS[s.tipo]?.forma === "articulada" ? -s.deflexao || 0 : 0;
}

/**
 * A superfície como o corte a vê: deflexão no fim da faixa em que a folga vale. Dentro da faixa, mudar a deflexão ou o
 * lado oposto não muda a abertura nem a móvel fechada. Deflexão recusada fica como está, para a recusa dizer o valor.
 */
export function paraCorte(s: Superficie): Superficie {
  const t = TIPOS[s.tipo];
  if (!t || !(s.deflexao >= t.limite[0] && s.deflexao <= t.limite[1])) return s;
  return { ...s, deflexao: Math.max(t.faixa[1], Math.abs(s.deflexao)), ladoOposto: "igual" };
}

/** Tipos que aceitam `avanco` e `descida`. */
export const usaAvanco = (t: TipoSuperficie) => t === "flapFowler" || t === "slat";

const grau = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }).replace("-", "−")}°`;
/** Aviso da móvel que, na deflexão dada, passa do curso livre; null = livre. */
export function avisoDeCurso(s: Pick<Superficie, "tipo" | "id">, livre: [number, number], d: number): string | null {
  if (d >= livre[0] && d <= livre[1]) return null;
  return `${tituloSuperficie(s)}: a ${grau(d)} encosta na asa; o curso livre vai de ${grau(Math.ceil(livre[0]))} a ${grau(Math.floor(livre[1]))}. Aumente a folga.`;
}

export interface Falha {
  id: number;
  nome: string;
  motivo: string;
}

// ---------- vetores ----------

const soma = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const esc = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(...a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const rad = (g: number) => (g * Math.PI) / 180;
const graus = (r: number) => (r * 180) / Math.PI;
const entre = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------- envoltória ----------

/** Seções da asa no sistema das contas; entre duas vizinhas a superfície é regrada. */
export interface Envoltoria {
  s: number[];
  ext: Vec3[][];
  int: Vec3[][];
}

type Eixos = Pick<ParamAsa, "vertical"> & { lado: 1 | -1 };
export const paraContas = ({ vertical, lado }: Eixos) => (p: Vec3): Vec3 => (vertical ? [p[0], -p[2], lado * p[1]] : [p[0], p[1], lado * p[2]]);
export const daAsa = ({ vertical, lado }: Eixos) => (p: Vec3): Vec3 => (vertical ? [p[0], lado * p[2], -p[1]] : [p[0], p[1], lado * p[2]]);

/** Pontos entre dois nós da curva: a reta entre nós vizinhos erra 0,02 mm numa corda de 200 mm; com 3, 0,002 mm. */
export const FINURA = 3;

/** Asa regrada: as curvas das próprias seções. */
export function envoltoria(p: Pick<ParamAsa, "vertical">, m: MontagemAsa): Envoltoria {
  const c = paraContas({ vertical: p.vertical, lado: m.lado });
  const curva = (polos: Vec3[]): Vec3[] => {
    const q = polos.map(c), s = q[0][2];
    return avaliarBSpline({ polos: q.map(([x, y]) => ({ x, y })), nos: m.nos }, FINURA).map(({ x, y }): Vec3 => [x, y, s]);
  };
  const ext = m.secoes.map((x) => curva(x.polosExtradorso)), int = m.secoes.map((x) => curva(x.polosIntradorso));
  return { s: ext.map((l) => l[0][2]), ext, int };
}

/** Seção no plano S = s, prolongando o painel da ponta para fora da asa. */
function secaoEm(e: Envoltoria, s: number): { ext: Vec3[]; int: Vec3[] } {
  let i = 1;
  while (i < e.s.length - 1 && s > e.s[i]) i++;
  const t = (s - e.s[i - 1]) / (e.s[i] - e.s[i - 1]);
  const l = (k: "ext" | "int") => e[k][i - 1].map((a, j) => soma(a, soma(e[k][i][j], a, -1), t));
  return { ext: l("ext"), int: l("int") };
}

/** Ordenada da polilinha (ataque → fuga) na abscissa `x`, procurada da fuga para a frente. */
function ordenada(l: P2[], x: number): number {
  for (let i = l.length - 1; i; i--) {
    const [a, b] = [l[i - 1], l[i]];
    if (x >= a[0] || i === 1) return entre(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1));
  }
  return 0;
}

// ---------- eixo ----------

/** Sistema da articulação: origem na ponta de dentro; `a` ao longo do eixo (para a ponta), `e1` para a fuga, `e2` para cima. */
export interface Eixo {
  origem: Vec3;
  a: Vec3;
  e1: Vec3;
  e2: Vec3;
  comprimento: number;
}

/** Corte da asa pelo plano perpendicular ao eixo em `t`, em coordenadas (e1, e2). */
interface Corte {
  ext: P2[];
  int: P2[];
}

function cortar(env: Envoltoria, x: Eixo, t: number): Corte {
  const lado = (sec: Vec3[][]) => sec[0].map((_, k): P2 => {
    const em = (i: number) => soma(sec[i][k], x.origem, -1);
    let i = 1, p = em(0), q = em(1), vp = esc(p, x.a), vq = esc(q, x.a);
    while (i < sec.length - 1 && t > vq) [i, p, vp] = [i + 1, q, vq], q = em(i), vq = esc(q, x.a);
    const r = soma(p, soma(q, p, -1), (t - vp) / (vq - vp));
    return [esc(r, x.e1), esc(r, x.e2)];
  });
  return { ext: lado(env.ext), int: lado(env.int) };
}

/** Ponto do eixo na estação `s`: no meio da espessura (articulada) ou meia chapa para dentro do revestimento. */
function articulacao(env: Envoltoria, s: number, x: number, tipo: TipoMovel): Vec3 {
  const { ext, int } = secaoEm(env, s), n = ext.length - 1;
  const fuga = soma(ext[n], soma(int[n], ext[n], -1), 0.5), c = unit(soma(fuga, ext[0], -1)), up: Vec3 = [-c[1], c[0], 0];
  const plano = (l: Vec3[]) => l.map((p): P2 => { const d = soma(p, ext[0], -1); return [esc(d, c), esc(d, up)]; });
  const u = x * Math.hypot(...soma(fuga, ext[0], -1));
  const [e, i] = [ordenada(plano(ext), u), ordenada(plano(int), u)];
  const v = tipo.forma === "articulada" ? (e + i) / 2 : tipo.lado === 1 ? e - CHAPA / 2 : i + CHAPA / 2;
  return soma(soma(ext[0], c, u), up, v);
}

// ---------- ferramentas ----------

/** Seção da ferramenta: meio círculo na frente do eixo e o contorno `atras`, de (0, +raio) a (0, −raio). */
export interface SecaoFerramenta {
  raio: number;
  /** fim de cima e fim de baixo */
  atras: P2[];
  /** com fenda: o contorno inteiro, no lugar do meio círculo e de `atras` */
  contorno?: ContornoFenda;
  /** com fenda: área do perfil dentro da ferramenta */
  area?: (perfil: P2[]) => number;
}

/** Meio espaço n·p ≥ d, no sistema das contas. */
export interface Plano {
  n: Vec3;
  d: number;
  /** altura Y do ponto de encontro, para a vista de cima */
  y: number;
}

export interface Ferramenta {
  /** posições das duas pontas ao longo do eixo (mm) */
  t: [number, number];
  secoes: [SecaoFerramenta, SecaoFerramenta];
  planos: Plano[];
}

/** O que muda ao longo do eixo; todas as medidas variam em linha reta com `t`. */
interface Medida {
  t: number;
  /** raio do nariz da móvel */
  r: number;
  /** com fenda: canto do teto. Chapa: fim dela e altura da face de dentro nesse ponto (do lado do revestimento = positivo) */
  fim: number;
  dentro: number;
}

export interface SuperficiePronta {
  sup: Superficie;
  nome: string;
  tipo: TipoMovel;
  eixo: Eixo;
  /** o que sai da asa */
  abertura: Ferramenta;
  /** o que fica da asa como parte móvel (sem deflexão) */
  movel: Ferramenta;
  /** volumes teóricos das duas (mm³), pela área dos cortes */
  volumeAbertura: number;
  volumeMovel: number;
  /** ° que a móvel gira sem encostar na asa, medido nos cortes; a folga pedida vale em `faixa` */
  livre: [number, number];
  faixa: [number, number];
  /** mm desde a raiz que a abertura ocupa, com os cantos da articulação inclinada */
  vao: [number, number];
  /** abre a face da ponta da asa */
  naPonta: boolean;
  /** slot: só a abertura, sem parte móvel */
  fixa?: true;
  /** com fenda: do recuado ao estendido */
  movimento?: Movimento;
  posicao?: PosicaoCalculada;
  avisos: string[];
}

/** Fowler e slat: quanto o centro do nariz sai até a posição estendida. */
export interface PosicaoCalculada {
  /** mm no plano perpendicular à articulação: para trás no flap, para a frente no slat */
  avanco: number;
  descida: number;
  /** ° da posição estendida (fim da faixa) */
  estendida: number;
  /** menor fresta (mm) recuada, no meio do curso e estendida */
  frestas: [number, number, number];
}

interface Fenda {
  desce: number;
  /** ° do arco em que ele encontra o intradorso (o maior do trecho) */
  inicio: number;
  mov: Movimento;
  /** alcance para a frente do eixo */
  frente: number;
}

interface Rascunho {
  fenda?: Fenda;
  sup: Superficie;
  tipo: TipoMovel;
  eixo: Eixo;
  faixa: [number, number];
  ini: Medida;
  fim: Medida;
  /** alcance do eixo até a fuga (ou até o fim da chapa), o maior do trecho */
  alcance: number;
  /** folga lateral da ferramenta para fora do revestimento */
  fora: number;
  avisos: string[];
}

const emT = (r: Rascunho, t: number): Medida => {
  const k = (t - r.ini.t) / (r.fim.t - r.ini.t), l = (c: keyof Medida) => entre(r.ini[c], r.fim[c], k);
  return { t, r: l("r"), fim: l("fim"), dentro: l("dentro") };
};
/** Folga medida no corte que dá a folga pedida na perpendicular ao cone. */
const folgaNoCorte = (r: Rascunho) => r.sup.folga * Math.hypot(1, (r.fim.r - r.ini.r) / (r.fim.t - r.ini.t));

const fronteiraEm = (r: Rascunho, t: number): Fronteira => ({ r: emT(r, t).r, c: emT(r, t).fim, desce: (r.fenda as Fenda).desce });
/** As duas paredes da fresta: a do lado de dentro (flap ou asa atrás do slat) e a de fora. */
function paredes(r: Rascunho, t: number): [Fronteira, Fronteira] {
  const d = fronteiraEm(r, t), k = inclinacaoDegrau(fronteiraEm(r, r.ini.t), fronteiraEm(r, r.fim.t), r.fim.t - r.ini.t);
  return [d, paralela(d, folgaNoCorte(r), r.sup.folga * Math.hypot(1, k))];
}
/** Lado positivo do perfil, em volta do eixo. */
const modulo = (p: P2[]) => Math.abs(areaComSinal(p));

function secaoFenda(r: Rascunho, t: number, abertura: boolean): SecaoFerramenta {
  const [d, f] = paredes(r, t), alto = r.fora, { frente } = r.fenda as Fenda, area = (x: Fronteira, p: P2[]) => areaDentroDe(p, x, aparar, areaComSinal);
  const sec = (contorno: ContornoFenda, a: (p: P2[]) => number): SecaoFerramenta => ({ raio: f.r, atras: contorno.pontos, contorno, area: a });
  if (r.sup.tipo === "slot") return sec(contornoFresta(d, f, alto), (p) => area(f, p) - area(d, p));
  const x = r.tipo.frente === abertura || (!r.tipo.frente && !abertura) ? d : f;
  return r.tipo.frente ? sec(contornoFora(x, alto, frente), (p) => modulo(p) - area(x, p)) : sec(contornoDentro(x, alto, r.alcance + 5), (p) => area(x, p));
}

/** Seção da móvel (`g` = 0) ou da abertura (`g` = folga), com o revestimento da chapa sempre no lado positivo. */
function secaoFerramenta(r: Rascunho, t: number, g: number): SecaoFerramenta {
  const m = emT(r, t), raio = m.r + g;
  if (r.tipo.forma === "articulada") {
    const f = r.alcance + 5, h = raio + r.fora;
    return { raio, atras: [[f, h], [f, -h]] };
  }
  const k = (m.dentro + m.r) / m.fim, y = m.dentro + k * g - g * Math.hypot(1, k), l = r.tipo.lado as number;
  // de (0, +raio) a (0, −raio) no sentido do eixo, seja a chapa de cima ou a de baixo
  const pts: P2[] = [[m.fim + g, raio + r.fora], [m.fim + g, y]];
  return { raio, atras: l === 1 ? pts : pts.reverse().map(([a, b]): P2 => [a, -b]) };
}

/** Parte do polígono em nx·x + ny·y ≤ d (Sutherland–Hodgman: a área sai certa também em polígono côncavo). */
function aparar(p: P2[], nx: number, ny: number, d: number): P2[] {
  const out: P2[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], va = nx * a[0] + ny * a[1] - d, vb = nx * b[0] + ny * b[1] - d;
    if (va <= 0) out.push(a);
    if (va * vb < 0) out.push([entre(a[0], b[0], va / (va - vb)), entre(a[1], b[1], va / (va - vb))]);
  });
  return out;
}

const LADOS_ARCO = 90;
/** Área da asa dentro da seção da ferramenta (frente: o meio círculo; trás: os lados que cortam a asa). */
function areaDentro(perfil: P2[], s: SecaoFerramenta): number {
  let frente = aparar(perfil, 1, 0, 0);
  // polígono de mesma área que o meio círculo
  const passo = Math.PI / LADOS_ARCO, apotema = s.raio * Math.cos(passo / 2) * Math.sqrt(passo / Math.sin(passo));
  for (let k = 0; k < LADOS_ARCO && frente.length; k++) {
    const f = Math.PI / 2 + (k + 0.5) * passo;
    frente = aparar(frente, Math.cos(f), Math.sin(f), apotema);
  }
  let tras = aparar(perfil, -1, 0, 0);
  const cont: P2[] = [[0, s.raio], ...s.atras, [0, -s.raio]];
  for (let i = 1; i < cont.length && tras.length; i++) {
    const [a, b] = [cont[i - 1], cont[i]], n: P2 = [-(b[1] - a[1]), b[0] - a[0]];
    // o lado de fora da chapa e o prolongamento da articulada só passam por fora da asa
    tras = aparar(tras, n[0], n[1], n[0] * a[0] + n[1] * a[1]);
  }
  return Math.abs(areaComSinal(frente)) + Math.abs(areaComSinal(tras));
}

/** Volume da asa dentro da ferramenta: integral das áreas dos cortes perpendiculares ao eixo. */
function volumeDentro(fina: Envoltoria, x: Eixo, f: Ferramenta, secao: (t: number) => SecaoFerramenta): number {
  // para a área basta um ponto por nó (erro < 0,1 %)
  const nos = (l: Vec3[][]) => l.map((q) => q.filter((_, i) => i % FINURA === 0)), env: Envoltoria = { s: fina.s, ext: nos(fina.ext), int: nos(fina.int) };
  const planos: Plano[] = [...f.planos, { n: [0, 0, 1], d: env.s[0], y: 0 }, { n: [0, 0, -1], d: -env.s[env.s.length - 1], y: 0 }];
  // a área muda de repente onde um plano ou uma estação entra e sai do corte: um trecho da integral para cada um
  const { raio, atras } = f.secoes[0], cantos = [[-raio, raio], [-raio, -raio], ...atras], quebras = [...f.t];
  for (const { n, d } of [...planos, ...env.s.slice(1, -1).map((s) => ({ n: [0, 0, 1] as Vec3, d: s }))]) {
    const ts = cantos.map(([u, v]) => (d - esc(n, x.origem) - u * esc(n, x.e1) - v * esc(n, x.e2)) / esc(n, x.a));
    quebras.push(Math.min(...ts), Math.max(...ts));
  }
  const ts = quebras.filter((t) => t >= f.t[0] && t <= f.t[1]).sort((a, b) => a - b);
  const area = (t: number) => {
    const c = cortar(env, x, t), o = soma(x.origem, x.a, t);
    let p = [...[...c.ext].reverse(), ...c.int.slice(1)];
    for (const { n, d } of planos) if (p.length) p = aparar(p, -esc(n, x.e1), -esc(n, x.e2), esc(n, o) - d);
    if (p.length < 3) return 0;
    const q = secao(t);
    return q.area ? q.area(p) : areaDentro(p, q);
  };
  let v = 0;
  for (let i = 1; i < ts.length; i++) {
    const L = ts[i] - ts[i - 1];
    if (L < 1e-6) continue;
    const n = Math.min(24, Math.max(4, Math.ceil(L)));
    // Gauss de 2 pontos em cada pedaço
    for (let k = 0; k < n; k++) for (const g of [-1, 1]) v += (area(ts[i - 1] + ((k + 0.5 + g / Math.sqrt(12)) * L) / n) * L) / n / 2;
  }
  return v;
}

// ---------- folga e curso ----------

const polar = (p: P2) => Math.atan2(p[1], p[0]);
/** Ponto em que a polilinha cruza o círculo de raio `r` centrado no eixo; `frente` = o cruzamento à frente dele. */
function cruza(l: P2[], r: number, frente: boolean): P2 | null {
  const ordem = l.map((_, i) => i).slice(1);
  // a partir do pé do eixo para fora
  if (frente) ordem.reverse();
  for (const i of ordem) {
    const [de, ate] = frente ? [l[i], l[i - 1]] : [l[i - 1], l[i]];
    const [a, b] = [Math.hypot(...de), Math.hypot(...ate)];
    if ((frente ? Math.min(de[0], ate[0]) < 0 : Math.max(de[0], ate[0]) > 0) && a <= r && b >= r) {
      // |de + t·v| = r (interpolar o raio em linha reta erra vários graus nos trechos longos do perfil)
      const vx = ate[0] - de[0], vy = ate[1] - de[1], A = vx * vx + vy * vy || 1, B = de[0] * vx + de[1] * vy;
      const t = (-B + Math.sqrt(Math.max(0, B * B - A * (a * a - r * r)))) / A;
      return [entre(de[0], ate[0], t), entre(de[1], ate[1], t)];
    }
  }
  return null;
}

/** ° que o revestimento `l` (com a asa à frente e a móvel atrás do eixo) deixa girar para o lado dele. */
function cursoLivre(l: P2[], R: number): number {
  let livre = Math.PI;
  for (let k = 0; k <= 12; k++) {
    const r = R * (1 + 0.1 * k), [f, m] = [cruza(l, r, true), cruza(l, r, false)];
    if (f && m) livre = Math.min(livre, Math.abs(Math.abs(polar(f)) - Math.abs(polar(m))));
  }
  return graus(livre);
}

/** Distância da borda do berço ao revestimento da móvel girada `g` ° para o lado dele. */
function folgaNaBorda(l: P2[], R: number, g: number, cima: boolean): number {
  const f = cruza(l, R, true);
  if (!f) return Infinity;
  const c = Math.cos(rad(g)), s = Math.sin(rad(g)) * (cima ? 1 : -1);
  // gira a borda ao contrário, em vez da móvel inteira
  const q: P2 = [f[0] * c + f[1] * s, f[1] * c - f[0] * s];
  let d = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]];
    if (b[0] < 0) continue;
    const ab: P2 = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2 || 1)));
    d = Math.min(d, Math.hypot(q[0] - a[0] - t * ab[0], q[1] - a[1] - t * ab[1]));
  }
  // além do revestimento = já encostou
  return g < cursoLivre(l, R) ? d : -d;
}

// ---------- montagem de cada superfície ----------

const cima = (t: TipoMovel) => t.forma === "articulada" || t.lado === 1;
const baixo = (t: TipoMovel) => t.forma === "articulada" || t.lado === -1;
/** Rotação positiva (fuga para baixo; no freio, para cima) em torno de +a. */
const sentido = (t: TipoMovel) => (t.lado === 1 || t.frente ? 1 : -1);

/** Primeiro erro da superfície sozinha; null = boa. */
export function conferirSuperficie(s: Superficie, semi: number): string | null {
  const t = TIPOS[s.tipo];
  if (!t) return "este tipo de superfície não está disponível.";
  const g = (v: number) => `${String(v).replace("-", "−")}°`;
  if (![s.de, s.ate, s.corda, s.folga, s.deflexao].every(Number.isFinite)) return "há uma medida que não é número.";
  if (s.de < -ENCOSTO) return "o trecho começa antes da raiz: o início mínimo é 0.";
  if (s.ate > semi + ENCOSTO) return `o trecho vai até ${mm(s.ate)}, fora da envergadura: a ponta da asa fica a ${mm(semi)} da raiz.`;
  if (!(s.folga >= FOLGA_MIN && s.folga <= FOLGA_MAX)) return `a folga vai de ${mm(FOLGA_MIN)} a ${mm(FOLGA_MAX)}.`;
  if (!(s.ate - s.de >= TRECHO_MINIMO + 2 * s.folga)) return `o trecho de ${mm(s.de)} a ${mm(s.ate)} é curto demais: precisa de pelo menos ${mm(TRECHO_MINIMO + 2 * s.folga)}.`;
  if (!(s.corda >= t.corda[0] && s.corda <= t.corda[1])) return `a corda vai de ${t.corda[0]} a ${t.corda[1]} % da corda da asa.`;
  if (s.tipo === "slot" && s.de <= ENCOSTO && s.ate >= semi - ENCOSTO) return "o slot de ponta a ponta solta o bordo de ataque: comece depois da raiz ou termine antes da ponta.";
  if (s.tipo === "slot" && s.deflexao) return "o slot é fixo: não tem deflexão.";
  if (usaAvanco(s.tipo) && ![s.avanco ?? 1, s.descida ?? 0].every(Number.isFinite)) return "há uma medida que não é número.";
  const x = s.posicao ?? POSICAO_FREIO;
  if (s.tipo === "freio" && !(x >= 15 && x + s.corda <= 95)) return "a articulação do freio fica a partir de 15 % da corda, e o freio termina em até 95 %.";
  if (!(s.deflexao >= t.limite[0] && s.deflexao <= t.limite[1])) return `a deflexão vai de ${g(t.limite[0])} a ${g(t.limite[1])}.`;
  return null;
}

/** Menor reta que passa por cima de todos os valores, partindo da que liga as pontas. */
function porCima(ts: number[], v: number[]): (t: number) => number {
  const n = ts.length - 1, reta = (t: number) => entre(v[0], v[n], (t - ts[0]) / (ts[n] - ts[0]));
  const sobe = Math.max(0, ...ts.map((t, i) => v[i] - reta(t)));
  return (t) => reta(t) + sobe;
}

/** Eixo, nariz e chapa da superfície; não olha as vizinhas. Erro = motivo para o usuário. */
function rascunhar(env: Envoltoria, s: Superficie): Rascunho {
  const semi = env.s[env.s.length - 1], erro = conferirSuperficie(s, semi);
  if (erro) throw new Error(erro);
  if (TIPOS[s.tipo]?.forma === "fenda") return rascunharFenda(env, s);
  const tipo = TIPOS[s.tipo] as TipoMovel, chapa = tipo.forma === "chapa";
  const x = s.tipo === "freio" ? (s.posicao ?? POSICAO_FREIO) / 100 : 1 - s.corda / 100;
  const [A, B] = [s.de, s.ate].map((q) => articulacao(env, q, x, tipo));
  const a = unit(soma(B, A, -1)), comprimento = Math.hypot(...soma(B, A, -1));
  // para trás: do eixo ao fim da móvel, no meio do trecho
  const meio = secaoEm(env, (s.de + s.ate) / 2), n = meio.ext.length - 1, M = soma(A, B, 1).map((v) => v / 2) as Vec3;
  let alvo = soma(meio.ext[n], soma(meio.int[n], meio.ext[n], -1), 0.5);
  if (chapa) alvo = articulacao(env, (s.de + s.ate) / 2, Math.min(0.97, x + s.corda / 100), tipo);
  const v = soma(alvo, M, -1), e1 = unit(soma(v, a, -esc(v, a)));
  const eixo: Eixo = { origem: A, a, e1, e2: cruz(a, e1), comprimento };

  const N = 12, ts = [...Array.from({ length: N + 1 }, (_, i) => (i * comprimento) / N)];
  for (const q of env.s) if (q > s.de + ENCOSTO && q < s.ate - ENCOSTO) ts.push(((q - s.de) / (s.ate - s.de)) * comprimento);
  ts.sort((p, q) => p - q);
  const cortes = ts.map((t) => cortar(env, eixo, t));
  const faixa: [number, number] = tipo.forma === "articulada"
    ? [Math.min(tipo.faixa[0], -Math.abs(s.deflexao)), Math.max(tipo.faixa[1], Math.abs(s.deflexao))]
    : [0, Math.max(tipo.faixa[1], s.deflexao)];

  // o eixo precisa ficar dentro do perfil, e no meio dele, em todo o trecho
  const alturas = cortes.map((c) => ({ e: ordenada(c.ext, 0), i: -ordenada(c.int, 0) }));
  for (const { e, i } of alturas) {
    if (e + i < ESPESSURA_MINIMA) throw new Error(`o perfil tem só ${mm(Math.max(0, e + i))} na articulação; o mínimo é ${mm(ESPESSURA_MINIMA)}. Aumente a corda da superfície.`);
    const [p, q] = chapa ? [CHAPA / 2, tipo.lado === 1 ? e : i] : [(e + i) / 2, Math.min(e, i)];
    if (q < 0.6 * p || (chapa && q > 1.6 * p)) throw new Error("a asa muda de forma no meio do trecho e a articulação reta sai do lugar no perfil. Divida em duas superfícies, uma de cada lado da estação.");
  }
  const lados = [...(cima(tipo) ? [true] : []), ...(baixo(tipo) ? [false] : [])];
  const base = alturas.map(({ e, i }) => 1.002 * Math.max(chapa ? CHAPA / 2 : 0, cima(tipo) ? e : 0, baixo(tipo) ? i : 0));
  const maisAberto = (up: boolean) => (chapa ? faixa[1] : up ? -faixa[0] : faixa[1]);
  // cresce o nariz até a folga pedida valer no fim da faixa
  const raios = cortes.map((c, i) => {
    let r = base[i];
    for (; r < 1.8 * base[i]; r *= 1.005) if (lados.every((up) => folgaNaBorda(up ? c.ext : c.int, r + s.folga, maisAberto(up), up) >= 0.99 * s.folga)) break;
    return r;
  });
  const raio = porCima(ts, raios);

  // chapa: até onde sobra asa atrás dela
  let fim = (_: number) => 0, dentro = (_: number) => 0;
  if (chapa) {
    const l = tipo.lado as number, pele = (c: Corte, q: number) => l * ordenada(l === 1 ? c.ext : c.int, q), outra = (c: Corte, q: number) => l * ordenada(l === 1 ? c.int : c.ext, q);
    const reta = (c: Corte, r: number, f: number) => {
      // face de dentro reta, com a espessura da chapa no ponto mais fino
      let y = pele(c, f) - CHAPA;
      for (let k = 1; k < 8; k++) y = Math.min(y, (pele(c, (f * k) / 8) - CHAPA + r) * (8 / k) - r);
      return y;
    };
    const cabe = (c: Corte, r: number, f: number) => {
      const y = reta(c, r, f);
      for (let k = 0; k <= 8; k++) if (entre(-r, y, k / 8) - s.folga - outra(c, (f * k) / 8) < SOBRA_MINIMA) return false;
      return y - s.folga - outra(c, f + s.folga) >= SOBRA_MINIMA;
    };
    const fins = cortes.map((c, i) => {
      const corda = c.ext[c.ext.length - 1][0] - c.ext[0][0], pedido = (s.corda / 100) * corda, passo = corda / 400;
      let f = Math.min(pedido, c.ext[c.ext.length - 1][0] - s.folga - SOBRA_MINIMA);
      while (f > 0 && !cabe(c, raio(ts[i]), f)) f -= passo;
      if (f < Math.max(0.4 * pedido, 3 * CHAPA)) throw new Error(`o perfil é fino demais ${ts[i] > comprimento / 2 ? "perto da ponta" : "perto da raiz"} do trecho: a chapa de ${mm(CHAPA)}, a folga e ${mm(SOBRA_MINIMA)} de asa não cabem. Aumente a espessura do perfil ou a corda da superfície.`);
      return f;
    });
    const menos = porCima(ts, fins.map((f) => -f));
    fim = (t) => -menos(t);
    const ys = porCima(ts, cortes.map((c, i) => -reta(c, raio(ts[i]), fim(ts[i]))));
    dentro = (t) => -ys(t);
  }
  const med = (t: number): Medida => ({ t, r: raio(t), fim: fim(t), dentro: dentro(t) });
  const alcance = Math.max(...cortes.map((c, i) => (chapa ? fim(ts[i]) + s.folga : Math.max(c.ext[n][0], c.int[n][0]))));
  // a ferramenta passa por fora do revestimento inteiro, com 1 mm de sobra
  const fora = 1 + Math.max(0, ...cortes.flatMap((c, i) => lados.flatMap((up) => (up ? c.ext : c.int).filter((p) => p[0] >= 0 && p[0] <= alcance).map((p) => {
    const alt = (up ? p[1] : -p[1]) - raio(ts[i]);
    return (alt * (alcance + 5)) / Math.max(p[0], 1);
  }))));
  return { sup: s, tipo, eixo, faixa, ini: med(0), fim: med(comprimento), alcance, fora, avisos: [] };
}

/** Distância de `o` ao extradorso que fica à frente dele. */
const pertoDaFrente = (ext: P2[], o: P2) => Math.min(...ext.filter((p) => p[0] <= o[0]).map((p) => Math.hypot(p[0] - o[0], p[1] - o[1])));

/** Centro do nariz na estação `s`: o arco cabe entre o intradorso e o teto, que deixa a folga e o lábio por cima. */
function centroDoNariz(env: Envoltoria, s: number, sup: Superficie): Vec3 {
  const { ext, int } = secaoEm(env, s), n = ext.length - 1, fuga = soma(ext[n], soma(int[n], ext[n], -1), 0.5);
  const v = soma(fuga, ext[0], -1), corda = Math.hypot(...v), c = unit(v), up: Vec3 = [-c[1], c[0], 0];
  const plano = (l: Vec3[]) => l.map((p): P2 => { const d = soma(p, ext[0], -1); return [esc(d, c), esc(d, up)]; }), [e, i] = [plano(ext), plano(int)];
  const raio = (x: number) => (ordenada(e, x) - ordenada(i, x) - sup.folga - SOBRA_MINIMA) / (1 + ALTURA_NARIZ);
  let x = (1 - sup.corda / 100) * corda, q = raio(x);
  if (TIPOS[sup.tipo]?.frente) {
    // o slat (ou a frente do slot) fica com 30 % da corda dele à frente do nariz da asa
    x = (sup.corda / 200) * corda;
    for (let k = 0; k < 40; k++) {
      // perto do bordo de ataque quem limita é a distância à pele, não a altura
      q = (q + pertoDaFrente(e, [x, ordenada(i, x) + ALTURA_NARIZ * q]) - sup.folga - SOBRA_MINIMA) / 2;
      x = (x + 0.3 * (sup.corda / 100) * corda + q) / 2;
    }
  }
  return soma(soma(ext[0], c, x), up, ordenada(i, x) + ALTURA_NARIZ * q);
}

/** Nariz, teto e movimento das superfícies com fenda. Erro = motivo para o usuário. */
function rascunharFenda(env: Envoltoria, s: Superficie): Rascunho {
  const tipo = TIPOS[s.tipo] as TipoMovel, frente = !!tipo.frente;
  const [A, B] = [s.de, s.ate].map((q) => centroDoNariz(env, q, s)), a = unit(soma(B, A, -1)), comprimento = Math.hypot(...soma(B, A, -1));
  const meio = secaoEm(env, (s.de + s.ate) / 2), n = meio.ext.length - 1;
  const v = soma(soma(meio.ext[n], soma(meio.int[n], meio.ext[n], -1), 0.5), soma(A, B, 1).map((q) => q / 2) as Vec3, -1), e1 = unit(soma(v, a, -esc(v, a)));
  const eixo: Eixo = { origem: A, a, e1, e2: cruz(a, e1), comprimento };
  const N = 12, ts = Array.from({ length: N + 1 }, (_, i) => (i * comprimento) / N);
  for (const q of env.s) if (q > s.de + ENCOSTO && q < s.ate - ENCOSTO) ts.push(((q - s.de) / (s.ate - s.de)) * comprimento);
  ts.sort((p, q) => p - q);
  const cortes = ts.map((t) => cortar(env, eixo, t)), fuga = (c: Corte) => c.ext[n][0];
  const onde = (t: number) => (t > comprimento / 2 ? "perto da ponta" : "perto da raiz");
  const fino = (t: number) => new Error(`o perfil é fino demais ${onde(t)} do trecho: o nariz, a folga e ${mm(SOBRA_MINIMA)} de lábio não cabem. Aumente a espessura do perfil ou a corda da superfície, ou diminua a folga.`);
  const DIVIDA = "a asa muda de forma no meio do trecho e a fenda reta sai do lugar no perfil. Divida em duas superfícies" + (ts.length === N + 2 ? ", uma de cada lado da estação." : " ou diminua o trecho.");

  const labio = s.tipo === "flapFowler" || s.tipo === "flapFenda" ? LABIO[s.tipo] : null;
  // onde o teto termina, medido para trás do centro do nariz
  const pedido = (c: Corte) => (labio ? labio[0] * fuga(c) : c.ext[0][0] + (s.corda / 100) * (fuga(c) - c.ext[0][0]));
  if (cortes.some((c) => pedido(c) <= 1)) throw new Error("a corda não deixa lugar para a fenda atrás do nariz. Aumente a corda da superfície.");
  const desce = graus(Math.atan(cortes.reduce((q, c) => q + (ordenada(c.ext, 0) - ordenada(c.ext, pedido(c))) / pedido(c), 0) / cortes.length)), cosd = Math.cos(rad(desce)), tand = Math.tan(rad(desce));
  const sobra = s.folga * 1.02 + SOBRA_MINIMA;
  const fins = cortes.map((c, i) => {
    let f = pedido(c) / cosd;
    if (!labio) return f;
    // debaixo do lábio a móvel precisa de espessura
    const minimo = labio[1] * fuga(c);
    for (; f > minimo; f *= 0.98) if (raioQueCabe(c.ext, desce, f, sobra, ordenada) / cosd - f * cosd * tand - ordenada(c.int, f * cosd) >= ESPESSURA_MINIMA) return f;
    throw fino(ts[i]);
  });
  const menosFim = porCima(ts, fins.map((f) => -f)), fimEm = (t: number) => -menosFim(t);
  const raios = cortes.map((c, i) => Math.min(raioQueCabe(c.ext, desce, fimEm(ts[i]), sobra, ordenada), frente ? pertoDaFrente(c.ext, [0, 0]) - sobra : Infinity));
  const menosRaio = porCima(ts, raios.map((q) => -q)), raio = (t: number) => -menosRaio(t);
  let inicio = 0;
  cortes.forEach((c, i) => {
    const q = raio(ts[i]);
    if (q < ESPESSURA_MINIMA) throw fino(ts[i]);
    const p = cruza(c.int, q, true), f = p ? graus(polar(p)) + 360 : 0;
    if (f < 190 || f > 236) throw new Error(DIVIDA);
    inicio = Math.max(inicio, f);
    if (frente && -c.ext[0][0] - q < s.folga + Math.max(2 * SOBRA_MINIMA, (0.1 * s.corda * fuga(c)) / 100)) throw new Error(`a frente do ${tipo.nome} fica fina demais ${onde(ts[i])} do trecho. Aumente a corda dele ou diminua a folga.`);
  });
  const labioMenor = Math.min(...ts.map(fimEm));
  if (labioMenor < 1 || (frente && labioMenor < 0.25 * Math.max(raio(0), raio(comprimento)))) throw new Error("a corda não deixa lugar para a fenda atrás do nariz. Aumente a corda da superfície.");
  const med = (t: number): Medida => ({ t, r: raio(t), fim: fimEm(t), dentro: 0 });
  const saida = (t: number) => fimEm(t) * cosd + raio(t) + 3 * (s.folga + SOBRA_MINIMA);
  const r: Rascunho = {
    sup: s, tipo, eixo, faixa: tipo.faixa, ini: med(0), fim: med(comprimento), avisos: [],
    alcance: frente ? Math.max(...ts.map(saida)) : Math.max(...cortes.map((c) => Math.max(c.ext[n][0], c.int[n][0]))),
    fora: 2 + Math.max(...cortes.flatMap((c) => [...c.ext, ...c.int].filter((p) => p[0] > c.ext[0][0] - 1 && (frente ? p[0] < 2 * saida(0) + saida(comprimento) : p[0] > -3 * raio(0))).map((p) => Math.abs(p[1])))) * 1.3 + Math.max(raio(0), raio(comprimento)),
    fenda: { desce, inicio, mov: { polo: [0, -1], ate: 1 }, frente: 5 - Math.min(...cortes.map((c) => Math.min(...c.ext.map((p) => p[0]), ...c.int.map((p) => p[0])))) },
  };
  if (s.tipo !== "slot") (r.fenda as Fenda).mov = movimento(s, tipo, r.fenda as Fenda, labioMenor);
  return r;
}

/** Recuada → estendida: o nariz sai até a borda do lábio, e a direção abre a fresta desde o começo. */
function movimento(s: Superficie, tipo: TipoMovel, f: Fenda, labio: number): Movimento {
  const frente = !!tipo.frente, ate = s.tipo === "flapFowler" ? GIRO_FOWLER : tipo.faixa[1], [min, max] = limitesDoPolo(f.inicio, f.desce);
  const abre = { flapFenda: 4, flapFowler: 2, slat: 3 }[s.tipo as "slat"], sai = s.tipo === "flapFowler" ? 0.95 * labio : labio;
  const padrao = rad((frente ? 1 : -1) * (Math.max(min, max - abre) - 270) + ate / 2);
  if (!usaAvanco(s.tipo)) return movimentoAte(sai * Math.cos(padrao), sai * Math.sin(padrao), ate, frente);
  const avanco = s.avanco ?? sai * Math.cos(padrao), teto = 1.2 * labio;
  if (!(avanco >= 1 && avanco <= teto)) throw new Error(`o avanço vai de ${mm(1)} a ${mm(Math.floor(10 * teto) / 10)}: além disso a móvel sai de baixo do lábio.`);
  const lim = [min, max].map((p) => avanco * razaoDoPolo(p, ate, frente)).sort((p, q) => p - q), descida = s.descida ?? avanco * Math.tan(padrao);
  if (descida < lim[0] - 1e-6 || descida > lim[1] + 1e-6) throw new Error(`com ${mm(Math.round(10 * avanco) / 10)} de avanço, a descida vai de ${mm(Math.ceil(10 * lim[0]) / 10)} a ${mm(Math.floor(10 * lim[1]) / 10)}: fora disso a móvel encosta na asa no caminho.`);
  return movimentoAte(avanco, descida, ate, frente);
}

/** Frestas e curso livre, medidos nos cortes em todo o caminho. */
function calcularPosicao(env: Envoltoria, r: Rascunho): { livre: number; posicao: PosicaoCalculada } | undefined {
  if (r.sup.tipo === "slot") return undefined;
  const { mov, inicio } = r.fenda as Fenda, k = sentido(r.tipo), max = r.tipo.limite[1];
  const cortes = [0, 0.25, 0.5, 0.75, 1].map((q) => {
    const t = q * r.eixo.comprimento, { ext } = cortar(env, r.eixo, t), [d, f] = paredes(r, t).map((x) => noPerfil(ext, x, inicio, ordenada));
    const dentro = [...d.corte, ...d.pele];
    return r.tipo.frente ? { movel: f.corte, parada: dentro } : { movel: dentro, parada: f.corte };
  });
  const fresta = (g: number) => Math.min(...cortes.map((c) => entreLinhas(c.movel.map((p) => mover2D(p, mov, g, k)), c.parada)));
  let livre = 0;
  for (let g = 0; g <= max; g += max / 40) {
    if (fresta(g) < 0.95 * r.sup.folga) break;
    livre = g;
  }
  const d = deslocamento(mov, max, k);
  return { livre: livre > max - 0.01 ? max : livre, posicao: { avanco: Math.abs(d[0]), descida: -d[1], estendida: max, frestas: [fresta(0), fresta(max / 2), fresta(max)] } };
}

/** Uma ponta do trecho: parede perpendicular ao eixo, aberta (ponta ou raiz de meia asa) ou no plano `n` comum. */
interface Extremo {
  tipo: "parede" | "aberta" | "plano";
  n?: Vec3;
  p?: Vec3;
}

/** mm que a móvel avança para fora do plano `n` (apontando para dentro dela) ao girar na faixa. */
function avancoAoGirar(r: Rascunho, n: Vec3): number {
  const { e1, e2 } = r.eixo, [x, y] = [esc(n, e1), esc(n, e2)], raio = Math.max(r.ini.r, r.fim.r);
  // o avanço é linear no ponto: basta o contorno convexo da seção (o arco do nariz e a fuga)
  const pontos: P2[] = r.tipo.frente
    ? [[-(r.fenda as Fenda).frente, raio], [-(r.fenda as Fenda).frente, -raio], [Math.max(r.ini.fim, r.fim.fim) + 2 * raio, 2 * raio]]
    : [[r.alcance, raio / 4], [r.alcance, -raio / 4]];
  for (let f = 90; f <= 270; f += 10) pontos.push([raio * Math.cos(rad(f)), raio * Math.sin(rad(f))]);
  let pior = 0;
  if (r.faixa[1] > r.faixa[0]) for (let g = r.faixa[0]; g <= r.faixa[1] + 1e-9; g += (r.faixa[1] - r.faixa[0]) / 40) {
    for (const p of pontos) {
      const q = mover2D(p, r.fenda?.mov, g, sentido(r.tipo));
      pior = Math.max(pior, (p[0] - q[0]) * x + (p[1] - q[1]) * y);
    }
  }
  return pior;
}

/** mm a partir dos quais vale avisar que a móvel sai da asa. */
const PASSA_AVISO = 1;
/**
 * Avisos da móvel que, ao sair, passa da raiz ou da ponta: ela anda na perpendicular da articulação, que na asa
 * enflechada ou afilada não é a direção da corrente. No plano comum não acontece: ali ela já é recuada.
 */
function avisosDeSaida(env: Envoltoria, r: Rascunho, ext: [Extremo, Extremo]): string[] {
  const { eixo, sup } = r, { mov, inicio } = r.fenda as Fenda, semi = env.s[env.s.length - 1];
  /** quanto a seção `c` da móvel, a `s` da raiz em cada ponto, passa do lado `i` em todo o caminho */
  const passa = (c: Corte, t: number, i: 0 | 1, s: (p: P2) => number) => {
    const [d, f] = paredes(r, t).map((x) => noPerfil(c.ext, x, inicio, ordenada)), lado = i ? 1 : -1;
    const movel = r.tipo.frente ? [...f.corte, ...[...c.ext, ...c.int].filter((p) => p[0] < f.corte[0][0])] : [...d.corte, ...d.pele, ...c.int.filter((p) => p[0] > d.corte[0][0])];
    let pior = 0;
    for (let k = 0; k <= 20; k++) for (const p of movel) {
      const q = mover2D(p, mov, (r.faixa[1] * k) / 20, sentido(r.tipo));
      pior = Math.max(pior, lado * (s(p) + (q[0] - p[0]) * eixo.e1[2] + (q[1] - p[1]) * eixo.e2[2] - i * semi));
    }
    return pior;
  };
  return ([0, 1] as const).flatMap((i) => {
    if (ext[i].tipo === "plano") return [];
    const t = i * eixo.comprimento, z = eixo.origem[2] + t * eixo.a[2], reto = cortar(env, eixo, t);
    // com parede a ponta da móvel é perpendicular à articulação; é também a que ela teria mudando o trecho
    const naPonta = (p: P2) => z + p[0] * eixo.e1[2] + p[1] * eixo.e2[2], comParede = passa(reto, t, i, naPonta);
    // o canto da abertura também precisa caber (`foraDaAsa`)
    const canto = Math.max(...[-(r.tipo.frente ? (r.fenda as Fenda).frente : Math.max(r.ini.r, r.fim.r) + sup.folga), r.alcance].map((x) => (i ? 1 : -1) * (naPonta([x, 0]) - i * semi)));
    const muda = Math.max(comParede, canto);
    const naBorda = secaoEm(env, i * semi), plana = (l: Vec3[]) => l.map((p): P2 => { const d = soma(p, eixo.origem, -1); return [esc(d, eixo.e1), esc(d, eixo.e2)]; });
    const d = ext[i].tipo === "parede" ? comParede : passa({ ext: plana(naBorda.ext), int: plana(naBorda.int) }, t, i, () => i * semi);
    if (d < PASSA_AVISO) return [];
    const quanto = `${tituloSuperficie(sup)}: ao sair, passa ${mm(Math.round(10 * d) / 10)} d`;
    return [i ? `${quanto}a ponta. Para ficar dentro da asa, termine o trecho em até ${mm(Math.floor(sup.ate - muda))}.` : `${quanto}a raiz, onde costuma ficar a fuselagem. Para ficar dentro da asa, comece o trecho a partir de ${mm(Math.ceil(sup.de + muda))}.`];
  });
}

const paralelos = (a: Vec3, b: Vec3) => Math.hypot(...cruz(a, b)) < 1e-6;

function ferramentas(env: Envoltoria, r: Rascunho, ext: [Extremo, Extremo]): Pick<SuperficiePronta, "abertura" | "movel"> {
  const { eixo, sup } = r, g = sup.folga;
  const montar = (abertura: boolean): Ferramenta => {
    const planos: Plano[] = [];
    const t = ext.map((x, i): number => {
      // vizinhas com cordas diferentes: o plano comum cruza o eixo de cada uma longe do fim dele
      const s = i ? -1 : 1, base = x.tipo === "plano" ? esc(x.n as Vec3, soma(x.p as Vec3, eixo.origem, -1)) / esc(x.n as Vec3, eixo.a) : i * eixo.comprimento;
      if (x.tipo === "parede" || (x.tipo === "plano" && paralelos(x.n as Vec3, eixo.a))) return base + (abertura ? 0 : s * g);
      const n = (x.tipo === "plano" ? (x.n as Vec3).map((v) => v * s) : [0, 0, s]) as Vec3, cos = Math.abs(esc(n, eixo.a));
      if (x.tipo === "plano") planos.push({ n, y: (x.p as Vec3)[1], d: esc(n, x.p as Vec3) + (abertura ? 0 : g + avancoAoGirar(r, n)) });
      // a ponta da ferramenta passa do plano (e da ponta arredondada) em todo o alcance
      const sobra = x.tipo === "aberta" ? Math.max(r.ini.r, r.fim.r) * 4 : 0;
      return base - s * (((Math.max(r.alcance, r.fenda?.frente ?? 0) + 5) * Math.sqrt(1 - cos * cos)) / cos + 2 + sobra);
    }) as [number, number];
    if (r.fenda) return { t, secoes: [secaoFenda(r, t[0], abertura), secaoFenda(r, t[1], abertura)], planos };
    const f = abertura ? folgaNoCorte(r) : 0;
    return { t, secoes: [secaoFerramenta(r, t[0], f), secaoFerramenta(r, t[1], f)], planos };
  };
  return { abertura: montar(true), movel: montar(false) };
}

/** Contorno da abertura visto de cima (X, S). */
function pegada(r: Rascunho, f: Ferramenta): P2[] {
  const { eixo } = r;
  const canto = (i: 0 | 1, x: number): P2 => { const p = soma(soma(eixo.origem, eixo.a, f.t[i]), eixo.e1, x); return [p[0], p[2]]; };
  const [a, b] = r.tipo.frente && r.sup.tipo !== "slot" ? [0, 1].map(() => -(r.fenda as Fenda).frente) : f.secoes.map((s) => -s.raio);
  let q = [canto(0, a), canto(0, r.alcance), canto(1, r.alcance), canto(1, b)];
  for (const { n, d, y } of f.planos) q = aparar(q, -n[0], -n[2], n[1] * y - d);
  return q;
}

/** Quanto dois polígonos convexos se sobrepõem na direção em que menos se sobrepõem (≤ 0 = separados). */
function sobreposicao(a: P2[], b: P2[]): number {
  let menor = Infinity;
  for (const p of [a, b]) p.forEach((u, i) => {
    const v = p[(i + 1) % p.length], L = Math.hypot(v[0] - u[0], v[1] - u[1]);
    if (L < 1e-9) return;
    const n: P2 = [(v[1] - u[1]) / L, (u[0] - v[0]) / L], pr = (q: P2[]) => q.map((w) => w[0] * n[0] + w[1] * n[1]);
    const [x, y] = [pr(a), pr(b)];
    menor = Math.min(menor, Math.min(Math.max(...x), Math.max(...y)) - Math.max(Math.min(...x), Math.min(...y)));
  });
  return menor;
}

/** Extremos e ferramentas de cada rascunho, já contando as vizinhas encostadas. */
function arranjar(env: Envoltoria, rs: Rascunho[], inteira: boolean) {
  const semi = env.s[env.s.length - 1];
  return rs.map((r) => {
    const extremo = (i: 0 | 1): Extremo => {
      const s = i ? r.sup.ate : r.sup.de;
      if (!i && Math.abs(s) <= ENCOSTO) return inteira ? { tipo: "plano", n: [0, 0, 1], p: [0, 0, 0] } : { tipo: "aberta" };
      if (i && Math.abs(s - semi) <= ENCOSTO) return { tipo: "aberta" };
      const v = rs.find((o) => o !== r && (o.tipo.lado === 1) === (r.tipo.lado === 1) && o.tipo.frente === r.tipo.frente && Math.abs((i ? o.sup.de : o.sup.ate) - s) <= ENCOSTO);
      if (!v) return { tipo: "parede" };
      const fimDe = (o: Rascunho, k: number) => soma(o.eixo.origem, o.eixo.a, k * o.eixo.comprimento);
      // plano comum às duas, igual visto de qualquer uma
      const n = paralelos(r.eixo.a, v.eixo.a) ? r.eixo.a : unit(soma(r.eixo.a, v.eixo.a));
      return { tipo: "plano", n, p: soma(fimDe(r, i), fimDe(v, 1 - i)).map((q) => q / 2) as Vec3 };
    };
    const ext: [Extremo, Extremo] = [extremo(0), extremo(1)];
    return { r, ext, ...ferramentas(env, r, ext) };
  });
}

/** Trecho com parede cujo canto de trás passa da raiz ou da ponta: diz onde pode começar ou terminar. */
function foraDaAsa(r: Rascunho, ext: [Extremo, Extremo], q: P2[], semi: number): string | null {
  const s = q.map((p) => p[1]), [min, max] = [Math.min(...s), Math.max(...s)];
  if (ext[0].tipo === "parede" && min < -1e-6) return `a articulação inclinada leva o canto do trecho além da raiz. Comece em 0 (sem parede) ou a partir de ${mm(Math.ceil(10 * (r.sup.de - min)) / 10)}.`;
  if (ext[1].tipo === "parede" && max > semi + 1e-6) return `a articulação inclinada leva o canto do trecho além da ponta. Termine em ${mm(semi)} (sem parede) ou em até ${mm(Math.floor(10 * (r.sup.ate - max + semi)) / 10)}.`;
  return null;
}

/** Superfícies prontas para o kernel e as recusadas com o motivo. Em conflito, fica a que vem antes na lista. */
export function prepararSuperficies(env: Envoltoria, lista: Superficie[], inteira: boolean): { prontas: SuperficiePronta[]; falhas: Falha[] } {
  const falhas: Falha[] = [], semi = env.s[env.s.length - 1];
  const recusar = (s: Superficie, motivo: string) => void falhas.push({ id: s.id, nome: nomeSuperficie(s), motivo: `${tituloSuperficie(s)}: ${motivo}` });
  let rs: Rascunho[] = [];
  for (const s of lista) {
    if (rs.some((r) => r.sup.id === s.id)) {
      recusar(s, "já existe outra superfície com este número.");
      continue;
    }
    try {
      rs.push(rascunhar(env, s));
    } catch (e) {
      recusar(s, (e as Error).message);
    }
  }
  let arranjo: ReturnType<typeof arranjar>;
  for (;;) {
    arranjo = arranjar(env, rs, inteira);
    let sai: Rascunho | null = null;
    const pegadas = arranjo.map((x) => pegada(x.r, x.abertura));
    for (let j = 0; j < rs.length && !sai; j++) {
      const { r, ext } = arranjo[j], motivo = foraDaAsa(r, ext, pegadas[j], semi);
      if (motivo) recusar(r.sup, motivo), (sai = r);
      for (let i = 0; i < j && !sai; i++) {
        const d = sobreposicao(pegadas[i], pegadas[j]);
        if (d <= 1e-3) continue;
        const o = rs[i].sup, [a, b] = [Math.max(o.de, r.sup.de), Math.min(o.ate, r.sup.ate)];
        sai = r;
        recusar(r.sup, b - a > ENCOSTO
          ? `ocupa o mesmo lugar que o ${nomeSuperficie(o)} no trecho de ${mm(a)} a ${mm(b)}.`
          : `os cantos cruzam os do ${nomeSuperficie(o)}. Encoste os dois trechos ou afaste mais ${mm(Math.ceil(10 * d) / 10)}.`);
      }
    }
    if (!sai) break;
    rs = rs.filter((r) => r !== sai);
  }
  const prontas = arranjo.map(({ r, ext, abertura, movel }): SuperficiePronta => {
    const { eixo, sup, tipo } = r, g = folgaNoCorte(r);
    let livre: [number, number] = [-180, 180];
    const calculada = r.fenda && calcularPosicao(env, r);
    if (r.sup.tipo === "slot") livre = [0, 0];
    else if (calculada) livre = [0, calculada.livre];
    else for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * eixo.comprimento, c = cortar(env, eixo, t), R = emT(r, t).r + g;
      if (baixo(tipo)) livre[1] = Math.min(livre[1], cursoLivre(c.int, R));
      if (tipo.forma === "articulada") livre[0] = Math.max(livre[0], -cursoLivre(c.ext, R));
      if (tipo.lado === 1) livre[1] = Math.min(livre[1], cursoLivre(c.ext, R));
    }
    if (tipo.forma === "chapa") livre = [0, livre[1]];
    const aviso = avisoDeCurso(sup, livre, sup.deflexao), avisos = [...r.avisos, ...(aviso ? [aviso] : []), ...(calculada ? avisosDeSaida(env, r, ext) : [])];
    const s = pegada(r, abertura).map((p) => Math.max(0, Math.min(semi, p[1])));
    return {
      sup, nome: nomeSuperficie(sup), tipo, eixo, abertura, movel, livre, faixa: r.faixa, avisos,
      vao: [Math.min(...s), Math.max(...s)], naPonta: ext[1].tipo === "aberta",
      ...(sup.tipo === "slot" ? { fixa: true as const } : {}), ...(calculada ? { movimento: (r.fenda as Fenda).mov, posicao: calculada.posicao } : {}),
      volumeAbertura: volumeDentro(env, eixo, abertura, (t) => (r.fenda ? secaoFenda(r, t, true) : secaoFerramenta(r, t, g))),
      volumeMovel: sup.tipo === "slot" ? 0 : volumeDentro(env, eixo, movel, (t) => (r.fenda ? secaoFenda(r, t, false) : secaoFerramenta(r, t, 0))),
    };
  });
  return { prontas, falhas };
}

/** Deflexão de `g` ° como corpo rígido no sistema das contas: matriz 3 × 4 por linhas. */
export function giro(p: Pick<SuperficiePronta, "eixo" | "tipo" | "movimento">, g: number): number[][] {
  const { a, origem, e1, e2 } = p.eixo, d = p.movimento ? deslocamento(p.movimento, g, sentido(p.tipo)) : [0, 0], f = rad(g) * sentido(p.tipo), c = Math.cos(f), s = Math.sin(f), [x, y, z] = a;
  const R = [
    [c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
    [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
    [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)],
  ];
  return R.map((l, i) => [...l, d[0] * e1[i] + d[1] * e2[i] + origem[i] - l[0] * origem[0] - l[1] * origem[1] - l[2] * origem[2]]);
}
