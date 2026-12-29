// Aerofólios — malha de vórtices (vortex lattice) para asa e outras superfícies finas (puro, sem DOM nem kernel):
// sustentação, arrasto induzido, momento, ponto neutro e carga. docs/funcional/aerofolios.md §13.
//
// Eixos: os da peça (asa.ts): x da fuga (o ar vai para +x), y para cima, z na envergadura; mm. Ângulo de ataque
// positivo = nariz para cima, ou seja, V = (cos α, sin α, 0). Cm positivo = nariz para cima (−Mz neste sistema).
// Velocidade 1 e densidade fora da conta: tudo sai em coeficiente, e as forças em F/q (mm²).
//
// Método: anéis de vórtice com o lado da frente a 1/4 do painel e o ponto de controle a 3/4. Anéis em vez de
// ferraduras porque os lados acompanham a superfície (torção, incidência, diedro) e só saem na direção do ar
// depois da fuga; na última fileira o anel vira ferradura (o lado de trás anula o começo da esteira, que tem a
// mesma circulação). Anéis vizinhos dividem os lados, então guardamos lados ("filamentos") com a circulação
// líquida anel a − anel b: metade das contas. A linha média entra na inclinação da normal, não na posição.

import type { ParamAsa, Vec3 } from "../model";
import { montarAsa, naPeca, type AsaGuiada, type EstacaoPronta } from "./asa";
import { cosseno, CurvaSpline, ErroAerofolio, type P2 } from "./curva";

const rad = (g: number) => (g * Math.PI) / 180;
const graus = (r: number) => (r * 180) / Math.PI;

/** Acima disto a matriz passa de ~70 MB e a conta de vários segundos. */
export const LIMITE_PAINEIS = 3000;
/** Prandtl-Glauert deixa de valer perto do escoamento transônico. */
export const MACH_MAXIMO = 0.7;
/** passo da derivada em α (rad) */
const DELTA = 0.01;
/** núcleo dos filamentos sobre OUTRA superfície (fração da largura da faixa): a esteira pode cruzar a cauda */
const NUCLEO = 0.25;

// ---------- entrada ----------

export interface EstacaoVortices {
  /** bordo de ataque antes da torção e da incidência (mm), como `PlantaEstacao` */
  x: number;
  y: number;
  z: number;
  corda: number;
  /** graus; positivo = nariz para cima */
  torcao?: number;
  /** % da corda; padrão 25 */
  eixoTorcao?: number;
  /** linha média: [x/c, dy/dx] com x crescente; sem ela, placa plana */
  inclinacao?: P2[];
}

export interface SuperficieVortices {
  nome?: string;
  /** em sequência na envergadura (z crescente ou decrescente) */
  estacoes: EstacaoVortices[];
  /** graus, em torno do bordo de ataque da primeira estação */
  incidencia?: number;
  /** deriva: a envergadura vai para +y da peça; é um giro de 90°, somado ao `giro` */
  vertical?: boolean;
  /** graus em torno do eixo x da peça, antes de `origem`, como na `Pose` da Aeronave: +z sobe para +y (35 = meia cauda em V) */
  giro?: number;
  /** onde fica a origem da superfície na aeronave (mm) */
  origem?: Vec3;
  /** painéis; na envergadura, pelo menos um por trecho entre estações */
  nCorda?: number;
  nEnvergadura?: number;
}

export type Espacamento = "uniforme" | "cosseno";

export interface ConfigVortices {
  superficies: SuperficieVortices[];
  /** as superfícies são a metade de um lado do plano z = 0; os resultados são os da aeronave inteira */
  simetria?: boolean;
  /** padrão: uniforme na corda e cosseno na envergadura (mais fino nas pontas livres) */
  espacamentoCorda?: Espacamento;
  espacamentoEnvergadura?: Espacamento;
  mach?: number;
  /** padrão: área, corda média e envergadura da primeira superfície (as duas metades, com simetria) */
  referencia?: Partial<ReferenciaVortices>;
}

export interface ReferenciaVortices {
  /** mm² */
  area: number;
  /** corda média (mm) */
  corda: number;
  envergadura: number;
  /** ponto do momento (mm); padrão: 1/4 da corda média da primeira superfície */
  ponto: Vec3;
}

/** Giro total em torno de x, de 0 a 360°; a menos de 1e-9 de um múltiplo de 90°, o múltiplo exato. */
export function giroTotal(s: Pick<SuperficieVortices, "vertical" | "giro">): number {
  const g = ((((s.giro ?? 0) + (s.vertical ? 90 : 0)) % 360) + 360) % 360, reto = 90 * Math.round(g / 90);
  return Math.abs(g - reto) < 1e-9 ? reto % 360 : g;
}

/** Giro em torno de x com o sinal de `aplicarPose` (+z sobe para +y); sem arredondamento nos múltiplos de 90°. */
export function girarEmX(g: number): (p: Vec3) => Vec3 {
  if (g === 0) return (p) => p;
  if (g === 90) return ([x, y, z]) => [x, z, -y];
  if (g === 180) return ([x, y, z]) => [x, -y, -z];
  if (g === 270) return ([x, y, z]) => [x, -z, y];
  const c = Math.cos(rad(g)), s = Math.sin(rad(g));
  return ([x, y, z]) => [x, c * y + s * z, c * z - s * y];
}

/** Inclinação da linha média de um perfil em corda 1 (lados do ataque à fuga). */
export function inclinacaoDoPerfil(extradorso: P2[], intradorso: P2[], n = 80): P2[] {
  const lados = [extradorso, intradorso].map((l) => {
    const c = new CurvaSpline(l);
    // x cresce com o parâmetro fora do nariz
    return (x: number) => {
      let a = 0, b = c.fim;
      for (let k = 0; k < 45; k++) {
        const m = (a + b) / 2;
        if (c.ponto(m)[0] < x) a = m;
        else b = m;
      }
      return c.ponto((a + b) / 2)[1];
    };
  });
  const media = (x: number) => (lados[0](x) + lados[1](x)) / 2;
  const xs = Array.from({ length: n + 1 }, (_, i) => cosseno(i, n + 1)), ys = xs.map(media);
  return xs.slice(1).map((x, i): P2 => [(x + xs[i]) / 2, (ys[i + 1] - ys[i]) / (x - xs[i])]);
}

/**
 * Superfície a partir do recurso Asa (tabela ou curvas): a metade desenhada; use `simetria: true` para a asa
 * inteira. A espessura do perfil não entra.
 */
export function superficieDaAsa(p: ParamAsa, guiada?: AsaGuiada): SuperficieVortices {
  const { estacoes, lado } = montarAsa(p, guiada);
  const feitas = new Map<P2[], P2[]>();
  const inclinacao = (e: EstacaoPronta) => {
    let r = feitas.get(e.extradorso);
    if (!r) feitas.set(e.extradorso, (r = inclinacaoDoPerfil(e.extradorso, e.intradorso)));
    return r;
  };
  return {
    estacoes: estacoes.map((e) => ({ x: e.x, y: e.y, z: lado * e.z, corda: e.corda, torcao: e.torcao, eixoTorcao: e.eixoTorcao, inclinacao: inclinacao(e) })),
    incidencia: p.incidencia, vertical: p.vertical,
  };
}

// ---------- malha ----------

/** Faixa na corda: uma coluna de painéis. */
interface Faixa {
  sup: number;
  /** primeiro painel; os outros da faixa vêm em seguida, do ataque à fuga */
  painel: number;
  corda: number;
  /** comprimento na envergadura (mm), no plano y-z */
  largura: number;
  /** ponto da fuga nas duas bordas e no meio da faixa */
  fuga: [Vec3, Vec3, Vec3];
  /** 1/4 da corda no meio da faixa */
  quarto: Vec3;
}

/** Lado de anel: circulação líquida Γ[a] − Γ[b] no sentido p → q; sem `q`, segue com o ar até o infinito. */
interface Filamento {
  p: Vec3;
  q: Vec3 | null;
  a: number;
  b: number;
  sup: number;
  nucleo: number;
  /** lado da frente do anel; os outros correm na corda */
  frente: boolean;
  /** ponto onde se mede a velocidade para a força */
  meio: Vec3;
}

export interface MalhaVortices {
  paineis: number;
  faixas: Faixa[];
  filamentos: Filamento[];
  nomes: string[];
  /** por painel */
  controle: Vec3[];
  normal: Vec3[];
  area: number[];
  sup: number[];
  simetria: boolean;
  beta: number;
  ref: ReferenciaVortices;
  avisos: string[];
}

const soma = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const menos = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const entre = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const vetorial = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const escalar = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tamanho = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** dy/dx da linha média na fração `x` da corda. */
function inclinacaoEm(t: P2[] | undefined, x: number): number {
  if (!t?.length) return 0;
  const k = t.findIndex((p) => p[0] >= x);
  if (k === 0) return t[0][1];
  if (k < 0) return t[t.length - 1][1];
  const [a, b] = [t[k - 1], t[k]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/** Bordas das faixas: trecho entre estações, fração dentro dele, e a fração do ponto de controle na faixa. */
function dividirEnvergadura(s: number[], n: number, tipo: Espacamento, livres: [boolean, boolean]) {
  // s = f(θ), θ de 0 a 1: aperta só onde a ponta é livre (na raiz sobre o plano de simetria não)
  const [ini, fim] = livres, h = Math.PI / 2;
  const f = tipo === "uniforme" || (!ini && !fim) ? (t: number) => t
    : ini && fim ? (t: number) => (1 - Math.cos(Math.PI * t)) / 2
    : fim ? (t: number) => Math.sin(h * t) : (t: number) => 1 - Math.cos(h * t);
  const inversa = tipo === "uniforme" || (!ini && !fim) ? (v: number) => v
    : ini && fim ? (v: number) => Math.acos(1 - 2 * v) / Math.PI
    : fim ? (v: number) => Math.asin(v) / h : (v: number) => Math.acos(1 - v) / h;
  const total = s[s.length - 1], th = s.map((v) => inversa(Math.min(1, v / total)));
  const trechos = s.length - 1;
  const conta = Array.from({ length: trechos }, () => 1);
  // cada painel a mais vai para o trecho com as faixas mais largas em θ
  for (let k = trechos; k < n; k++) {
    let m = 0;
    for (let i = 1; i < trechos; i++) if ((th[i + 1] - th[i]) / conta[i] > (th[m + 1] - th[m]) / conta[m] + 1e-12) m = i;
    conta[m]++;
  }
  const out: { trecho: number; t0: number; t1: number; tm: number }[] = [];
  conta.forEach((q, i) => {
    const fr = (t: number) => (f(t) * total - s[i]) / (s[i + 1] - s[i]);
    const dt = (th[i + 1] - th[i]) / q;
    for (let k = 0; k < q; k++) {
      const t0 = k ? fr(th[i] + k * dt) : 0, t1 = k < q - 1 ? fr(th[i] + (k + 1) * dt) : 1;
      out.push({ trecho: i, t0, t1, tm: fr(th[i] + (k + 0.5) * dt) });
    }
  });
  return out;
}

/**
 * Área, corda média e 1/4 dela, em projeção na planta da própria superfície (as mesmas contas de `valoresDaPlanta`):
 * o giro não muda a área. A envergadura com simetria é a da aeronave, de ponta a ponta em z.
 */
function referenciaDe(s: SuperficieVortices, simetria: boolean): ReferenciaVortices {
  const e = s.estacoes, o = s.origem ?? [0, 0, 0], giro = giroTotal(s), gira = girarEmX(giro);
  let S = 0, c2 = 0, b = 0;
  const q = [0, 0, 0];
  for (let i = 1; i < e.length; i++) {
    const A = e[i - 1], B = e[i], d = Math.abs(B.z - A.z);
    b += d;
    S += (d * (A.corda + B.corda)) / 2;
    c2 += (d * (A.corda ** 2 + A.corda * B.corda + B.corda ** 2)) / 3;
    const pesada = (fa: number, fb: number) => (d * (2 * A.corda * fa + 2 * B.corda * fb + A.corda * fb + B.corda * fa)) / 6;
    q[0] += pesada(A.x + A.corda / 4, B.x + B.corda / 4);
    q[1] += pesada(A.y, B.y);
    q[2] += pesada(A.z, B.z);
  }
  const k = simetria ? 2 : 1, [x, y, z] = q.map((v) => v / S);
  const ponto = soma(gira([x, y, z]), o);
  if (simetria) ponto[2] = 0;
  return { area: k * S, corda: c2 / S, envergadura: simetria && giro % 180 !== 90 ? 2 * Math.max(...e.map((v) => Math.abs(gira([0, v.y, v.z])[2] + o[2]))) : b, ponto };
}

/**
 * Superfície girada (cauda em V): incidência e torção tiram a raiz do plano de simetria, e sobraria uma fresta (ou um
 * cruzamento) entre as duas metades. A raiz é levada até o plano pela própria superfície quando o eixo dela nasce ali
 * (`encosta`) ou quando ela cruza; o que passar de meio trecho fica como está.
 */
function aparar(est: { ataque: Vec3; fuga: Vec3 }[], raiz: number, encosta: boolean) {
  const A = est[raiz], B = est[raiz ? raiz - 1 : 1];
  for (const l of ["ataque", "fuga"] as const) {
    const p = A[l], q = B[l], t = p[2] / (p[2] - q[2]);
    if (!(encosta || p[2] * q[2] < 0) || !(Math.abs(t) <= 0.5)) continue;
    A[l] = entre(p, q, t);
    A[l][2] = 0;
  }
}

function conferir(c: ConfigVortices) {
  if (!c.superficies.length) throw new ErroAerofolio("A malha de vórtices precisa de pelo menos uma superfície.");
  const M = c.mach ?? 0;
  if (!(M >= 0 && M <= MACH_MAXIMO)) throw new ErroAerofolio(`A malha de vórtices vale até Mach ${String(MACH_MAXIMO).replace(".", ",")}.`);
  c.superficies.forEach((s, i) => {
    const q = s.nome ?? `Superfície ${i + 1}`, e = s.estacoes;
    if (e.length < 2) throw new ErroAerofolio(`${q}: são precisas pelo menos 2 estações.`);
    if (!Number.isFinite(s.giro ?? 0)) throw new ErroAerofolio(`${q}: o giro não é um número.`);
    const sentido = Math.sign(e[1].z - e[0].z);
    e.forEach((v, k) => {
      if (![v.x, v.y, v.z, v.torcao ?? 0, v.eixoTorcao ?? 0].every(Number.isFinite)) throw new ErroAerofolio(`${q}, estação ${k + 1}: há um valor que não é número.`);
      if (!(v.corda > 0 && v.corda < Infinity)) throw new ErroAerofolio(`${q}, estação ${k + 1}: a corda precisa ser maior que 0.`);
      if (k && !((v.z - e[k - 1].z) * sentido > 0)) throw new ErroAerofolio(`${q}: as estações precisam seguir em um só sentido na envergadura (estação ${k + 1}).`);
    });
    for (const n of [s.nCorda ?? 1, s.nEnvergadura ?? 1]) if (!(Number.isInteger(n) && n >= 1)) throw new ErroAerofolio(`${q}: o número de painéis é um inteiro a partir de 1.`);
  });
}

/** Monta os painéis. A malha serve para qualquer ângulo de ataque (`resolverVortices`). */
export function malhaVortices(c: ConfigVortices): MalhaVortices {
  conferir(c);
  const simetria = c.simetria ?? false, padrao = referenciaDe(c.superficies[0], simetria);
  const m: MalhaVortices = {
    paineis: 0, faixas: [], filamentos: [], nomes: [], controle: [], normal: [], area: [], sup: [], simetria,
    beta: Math.sqrt(1 - (c.mach ?? 0) ** 2), ref: { ...padrao, ...c.referencia }, avisos: [],
  };
  if (![m.ref.area, m.ref.corda, m.ref.envergadura].every((v) => v > 0 && v < Infinity) || !m.ref.ponto.every(Number.isFinite)) {
    throw new ErroAerofolio("A área, a corda e a envergadura de referência precisam ser maiores que 0.");
  }

  c.superficies.forEach((s, k) => {
    const nome = s.nome ?? `Superfície ${k + 1}`, nc = s.nCorda ?? 6, o = s.origem ?? [0, 0, 0];
    m.nomes.push(nome);
    // sempre no sentido de +z do plano da asa: a normal (envergadura × corda) sai para o extradorso
    const es = s.estacoes[0].z < s.estacoes[1].z ? s.estacoes : [...s.estacoes].reverse();
    const raiz = s.estacoes[0], giro = giroTotal(s), gira = girarEmX(giro), incidir = naPeca({ incidencia: s.incidencia ?? 0, vertical: false });
    const girar = (x: number, y: number, z: number) => gira(incidir(x, y, z));
    const base = soma(gira([raiz.x, raiz.y, 0]), o);
    const est = es.map((e) => {
      const t = rad(e.torcao ?? 0), C = Math.cos(t), S = Math.sin(t), piv = (e.corda * (e.eixoTorcao ?? 25)) / 100;
      const ponto = (x: number) => soma(girar(e.x + piv + (x - piv) * C - raiz.x, e.y - (x - piv) * S - raiz.y, e.z), base);
      return { ataque: ponto(0), fuga: ponto(e.corda), cima: girar(S, C, 0), corda: e.corda, inc: e.inclinacao };
    });
    // tolerância relativa ao tamanho da superfície
    const tol = 1e-6 * tamanho(menos(est[est.length - 1].ataque, est[0].ataque));
    const noPlano = (p: Vec3) => simetria && Math.abs(p[2]) <= tol;
    if (simetria && giro % 90) aparar(est, es[0] === raiz ? 0 : est.length - 1, Math.abs(base[2] + gira([0, 0, raiz.z])[2]) <= tol);
    if (simetria) {
      const zs = est.flatMap((e) => [e.ataque[2], e.fuga[2]]);
      if (est.every((e) => noPlano(e.ataque) && noPlano(e.fuga))) throw new ErroAerofolio(`${nome}: está no plano de simetria e não recebe carga; tire-a da conta ou desligue a simetria.`);
      if (Math.min(...zs) < -tol && Math.max(...zs) > tol) throw new ErroAerofolio(`${nome}: com simetria, a superfície fica de um lado só do plano z = 0.`);
    }

    const sPos = [0];
    for (let i = 1; i < es.length; i++) sPos.push(sPos[i - 1] + Math.hypot(es[i].y - es[i - 1].y, es[i].z - es[i - 1].z));
    const livres: [boolean, boolean] = [!noPlano(est[0].ataque), !noPlano(est[est.length - 1].ataque)];
    const div = dividirEnvergadura(sPos, s.nEnvergadura ?? 20, c.espacamentoEnvergadura ?? "cosseno", livres);
    if (div.length > (s.nEnvergadura ?? 20)) m.avisos.push(`${nome}: ${div.length} painéis na envergadura, um por trecho entre estações.`);
    const ns = div.length, corte = Array.from({ length: nc + 1 }, (_, i) => ((c.espacamentoCorda ?? "uniforme") === "cosseno" ? (1 - Math.cos((Math.PI * i) / nc)) / 2 : i / nc));
    const n0 = m.paineis;
    m.paineis += ns * nc;
    if (m.paineis > LIMITE_PAINEIS) throw new ErroAerofolio(`A malha passou de ${LIMITE_PAINEIS} painéis: diminua os painéis na corda ou na envergadura.`);

    const id = (i: number, j: number) => (j < 0 || j >= ns ? -1 : n0 + j * nc + i);
    // bordo de ataque e de fuga na fração t do trecho (painel regrado, como o sólido da Asa)
    const linha = (trecho: number, t: number) => {
      const A = est[trecho], B = est[trecho + 1];
      return { ataque: entre(A.ataque, B.ataque, t), fuga: entre(A.fuga, B.fuga, t) };
    };
    const bordas = [...div.map((d) => linha(d.trecho, d.t0)), linha(es.length - 2, 1)];
    const na = (l: { ataque: Vec3; fuga: Vec3 }, x: number) => entre(l.ataque, l.fuga, x);
    const larg = div.map((_, j) => {
      const v = menos(bordas[j + 1].ataque, bordas[j].ataque);
      return Math.hypot(v[1], v[2]);
    });

    div.forEach((d, j) => {
      const A = est[d.trecho], B = est[d.trecho + 1], e0 = bordas[j], e1 = bordas[j + 1], meio = linha(d.trecho, d.tm);
      const ca = A.corda * (1 - d.tm), cb = B.corda * d.tm, corda = ca + cb;
      const cima = entre(A.cima, B.cima, d.tm);
      const quartoFrente = (i: number) => corte[i] + (corte[i + 1] - corte[i]) / 4;
      m.faixas.push({ sup: k, painel: id(0, j), corda, largura: larg[j], fuga: [e0.fuga, e1.fuga, meio.fuga], quarto: na(meio, 0.25) });
      for (let i = 0; i < nc; i++) {
        const xc = corte[i] + (3 * (corte[i + 1] - corte[i])) / 4, xf = quartoFrente(i);
        const inc = (ca * inclinacaoEm(A.inc, xc) + cb * inclinacaoEm(B.inc, xc)) / corda;
        const t = menos(meio.fuga, meio.ataque), l = tamanho(t);
        const tang: Vec3 = [t[0] / l + inc * cima[0], t[1] / l + inc * cima[1], t[2] / l + inc * cima[2]];
        const nn = vetorial(menos(na(e1, xc), na(e0, xc)), tang), ln = tamanho(nn);
        m.controle.push(na(meio, xc));
        m.normal.push([nn[0] / ln, nn[1] / ln, nn[2] / ln]);
        m.sup.push(k);
        const diag = vetorial(menos(na(e1, corte[i + 1]), na(e0, corte[i])), menos(na(e0, corte[i + 1]), na(e1, corte[i])));
        m.area.push(tamanho(diag) / 2);
        // frente do anel: de e1 para e0, para Γ > 0 dar sustentação para cima
        m.filamentos.push({ p: na(e1, xf), q: na(e0, xf), a: id(i, j), b: i ? id(i - 1, j) : -1, sup: k, nucleo: NUCLEO * larg[j], frente: true, meio: na(meio, xf) });
      }
    });
    // lados, no sentido do ar, e a esteira
    bordas.forEach((b, j) => {
      const plano = noPlano(b.ataque) && noPlano(b.fuga);
      if (plano) return; // o lado e o espelho dele se anulam
      const viz = [larg[j - 1], larg[j]].filter((v) => v !== undefined), nucleo = NUCLEO * Math.min(...viz);
      for (let i = 0; i < nc; i++) {
        const x = (q: number) => (q < nc ? corte[q] + (corte[q + 1] - corte[q]) / 4 : 1);
        const p = na(b, x(i)), q = na(b, x(i + 1));
        m.filamentos.push({ p, q, a: id(i, j), b: id(i, j - 1), sup: k, nucleo, frente: false, meio: entre(p, q, 0.5) });
      }
      m.filamentos.push({ p: b.fuga, q: null, a: id(nc - 1, j), b: id(nc - 1, j - 1), sup: k, nucleo, frente: false, meio: b.fuga });
    });
  });
  // o núcleo esconderia duas superfícies iguais no mesmo lugar: a carga sairia dividida sem aviso
  const vistos = new Map<string, number>(), passo = 1e-6 * m.ref.corda;
  m.controle.forEach((p, i) => {
    // com simetria, a metade do outro lado também cai em cima: seria somada duas vezes
    const chave = [p[0], p[1], simetria ? Math.abs(p[2]) : p[2]].map((x) => Math.round(x / passo)).join(), outra = vistos.get(chave) ?? m.sup[i];
    if (outra !== m.sup[i] && p[2] * m.controle[m.sup.indexOf(outra)][2] < 0) throw new ErroAerofolio(`${m.nomes[outra]} e ${m.nomes[m.sup[i]]} são os dois lados da mesma superfície, e a conta já soma o outro lado: deixe só um deles.`);
    if (outra !== m.sup[i]) throw new ErroAerofolio(`${m.nomes[outra]} e ${m.nomes[m.sup[i]]} estão no mesmo lugar: há painéis sobrepostos.`);
    vistos.set(chave, m.sup[i]);
  });
  return m;
}

// ---------- velocidade induzida ----------

/** Filamentos em vetor corrido, já com x/β (Prandtl-Glauert: φ(x, y, z) = φ'(x/β, y, z)). */
interface Campo {
  g: Float64Array;
  a: Int32Array;
  b: Int32Array;
  sup: Int32Array;
  n: number;
  beta: number;
  simetria: boolean;
}

function campo(m: MalhaVortices, V: Vec3): Campo {
  const n = m.filamentos.length, g = new Float64Array(8 * n);
  const d: Vec3 = [V[0] / m.beta, V[1], V[2]], l = tamanho(d);
  m.filamentos.forEach((f, i) => {
    const q = f.q ? [f.q[0] / m.beta, f.q[1], f.q[2]] : [d[0] / l, d[1] / l, d[2] / l];
    g.set([f.p[0] / m.beta, f.p[1], f.p[2], ...q, f.q ? 0 : 1, f.nucleo ** 2], 8 * i);
  });
  return { g, a: Int32Array.from(m.filamentos, (f) => f.a), b: Int32Array.from(m.filamentos, (f) => f.b), sup: Int32Array.from(m.filamentos, (f) => f.sup), n, beta: m.beta, simetria: m.simetria };
}

const v = new Float64Array(3);

/** Velocidade em (x, y, z), com x já dividido por β, de um filamento de circulação 1 (Biot-Savart); soma em `v`. */
function induzir(c: Campo, i: number, x: number, y: number, z: number, outra: boolean, espelho: number) {
  const g = c.g, k = 8 * i;
  const ax = x - g[k], ay = y - g[k + 1], az = z - g[k + 2], a = Math.sqrt(ax * ax + ay * ay + az * az);
  let cx: number, cy: number, cz: number, f: number, h2: number;
  if (g[k + 6]) {
    // meia reta na direção d: (d × a) / (|a| (|a| − a·d))
    const dx = g[k + 3], dy = g[k + 4], dz = g[k + 5];
    cx = dy * az - dz * ay;
    cy = dz * ax - dx * az;
    cz = dx * ay - dy * ax;
    h2 = cx * cx + cy * cy + cz * cz;
    if (h2 <= 1e-20 * a * a) return;
    // |a| − a·d perde precisão longe a jusante: h² / (|a| + a·d) é a mesma conta
    const ad = ax * dx + ay * dy + az * dz;
    f = 1 / (a * (ad > 0 ? h2 / (a + ad) : a - ad));
  } else {
    const bx = x - g[k + 3], by = y - g[k + 4], bz = z - g[k + 5], b = Math.sqrt(bx * bx + by * by + bz * bz);
    cx = ay * bz - az * by;
    cy = az * bx - ax * bz;
    cz = ax * by - ay * bx;
    const c2 = cx * cx + cy * cy + cz * cz;
    if (c2 <= 1e-20 * a * a * b * b) return;
    f = (1 / a + 1 / b) / (a * b + ax * bx + ay * by + az * bz);
    h2 = c2 / ((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2);
  }
  if (outra) f *= h2 / (h2 + g[k + 7]);
  f /= 4 * Math.PI;
  v[0] += (cx * f) / c.beta;
  v[1] += cy * f;
  v[2] += espelho * cz * f;
}

/** Velocidade do filamento e do espelho dele no plano z = 0, em `v`. */
function induzirTudo(c: Campo, i: number, p: Vec3, sup: number) {
  v[0] = v[1] = v[2] = 0;
  const x = p[0] / c.beta, outra = c.sup[i] !== sup;
  induzir(c, i, x, p[1], p[2], outra, 1);
  if (c.simetria) induzir(c, i, x, p[1], -p[2], outra, -1);
}

// ---------- sistema linear ----------

/** Fatora A (n × n, por linhas) em LU com troca de linhas e devolve quem resolve A·x = b. */
export function fatorar(A: Float64Array, n: number): (b: Float64Array) => Float64Array {
  const p = Int32Array.from({ length: n }, (_, i) => i);
  let maior = 0;
  for (const x of A) maior = Math.max(maior, Math.abs(x));
  for (let k = 0; k < n; k++) {
    let m = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > Math.abs(A[m * n + k])) m = i;
    if (!(Math.abs(A[m * n + k]) > 1e-13 * maior)) throw new ErroAerofolio("A malha de vórtices não tem solução: há painéis sobrepostos ou degenerados.");
    if (m !== k) {
      const t = A.slice(k * n, k * n + n);
      A.copyWithin(k * n, m * n, m * n + n);
      A.set(t, m * n);
      [p[k], p[m]] = [p[m], p[k]];
    }
    const pivo = A[k * n + k], linhaK = A.subarray(k * n, k * n + n);
    for (let i = k + 1; i < n; i++) {
      const linhaI = A.subarray(i * n, i * n + n), f = linhaI[k] / pivo;
      linhaI[k] = f;
      if (f) for (let j = k + 1; j < n; j++) linhaI[j] -= f * linhaK[j];
    }
  }
  return (b) => {
    const x = Float64Array.from(p, (i) => b[i]);
    for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) x[i] -= A[i * n + j] * x[j];
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) x[i] -= A[i * n + j] * x[j];
      x[i] /= A[i * n + i];
    }
    return x;
  };
}

// ---------- resultado ----------

export interface FaixaVortices {
  superficie: number;
  /** 1/4 da corda no meio da faixa (mm) */
  ponto: Vec3;
  corda: number;
  largura: number;
  /** circulação total da faixa ÷ V (mm) */
  circulacao: number;
  /** cl local = 2Γ/(V·c), na direção normal à faixa */
  cl: number;
  /** carga cl·c/c̄ (a que se compara com a elíptica) */
  carga: number;
  /** ângulo induzido na faixa (°), metade do da esteira distante; positivo = diminui o ataque */
  induzido: number;
}

export interface CoeficientesVortices {
  CL: number;
  CDi: number;
  Cm: number;
}

export interface ResultadoVortices {
  /** graus */
  alfa: number;
  /** força nos painéis (Kutta-Joukowski em cada lado de anel) */
  CL: number;
  Cm: number;
  /** arrasto induzido pelo plano de Trefftz: o valor a usar */
  CDi: number;
  /** o mesmo pela força nos painéis, e a sustentação pela esteira: servem de conferência */
  CDiPaineis: number;
  CLTrefftz: number;
  /** fator de Oswald (Trefftz); null sem sustentação */
  oswald: number | null;
  /** por radiano, com a esteira parada na direção de `alfa` */
  CLalfa: number;
  Cmalfa: number;
  /** x do ponto neutro (mm), na altura do ponto do momento; null se quase não há sustentação com o ângulo */
  pontoNeutro: number | null;
  /** por superfície (as duas metades, com simetria), sobre a mesma referência; CDi pela força nos painéis */
  superficies: (CoeficientesVortices & { nome: string })[];
  /** com simetria, só a metade desenhada */
  faixas: FaixaVortices[];
  paineis: {
    superficie: number;
    /** ponto de controle (mm) */
    ponto: Vec3;
    normal: Vec3;
    /** mm² */
    area: number;
    /** força ÷ pressão dinâmica (mm²) */
    forca: Vec3;
    /** diferença de pressão ÷ pressão dinâmica, positiva para o lado da normal (extradorso) */
    dCp: number;
  }[];
  ref: ReferenciaVortices;
  avisos: string[];
}

/** Resolve a malha em um ângulo de ataque (graus). */
export function resolverVortices(m: MalhaVortices, alfa: number): ResultadoVortices {
  if (!(Math.abs(alfa) <= 45)) throw new ErroAerofolio("O ângulo de ataque da malha de vórtices vai de −45° a 45°.");
  const n = m.paineis, al = rad(alfa), V: Vec3 = [Math.cos(al), Math.sin(al), 0], c = campo(m, V);

  // condição de contorno: sem escoamento através da linha média no ponto de controle
  const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    const N = m.normal[i];
    for (let k = 0; k < c.n; k++) {
      induzirTudo(c, k, m.controle[i], m.sup[i]);
      const w = v[0] * N[0] + v[1] * N[1] + v[2] * N[2];
      if (c.a[k] >= 0) A[i * n + c.a[k]] += w;
      if (c.b[k] >= 0) A[i * n + c.b[k]] -= w;
    }
  }
  // com a esteira parada a solução é linear em V: duas soluções dão qualquer ângulo vizinho
  const resolver = fatorar(A, n);
  const gx = resolver(Float64Array.from(m.normal, (N) => -N[0])), gy = resolver(Float64Array.from(m.normal, (N) => -N[1]));
  const dirs = [al, al - DELTA, al + DELTA].map((t): Vec3 => [Math.cos(t), Math.sin(t), 0]);
  const G = dirs.map((d) => gx.map((g, i) => d[0] * g + d[1] * gy[i]));

  // força em cada lado de anel preso à superfície: F/q = 2Γ (V × l)
  const forcas = m.nomes.map(() => dirs.map(() => ({ F: [0, 0, 0] as Vec3, Mz: 0 })));
  const porPainel = m.controle.map((): Vec3 => [0, 0, 0]);
  const liquida = (g: Float64Array, k: number) => (c.a[k] >= 0 ? g[c.a[k]] : 0) - (c.b[k] >= 0 ? g[c.b[k]] : 0);
  const gl = G.map((g) => Float64Array.from({ length: c.n }, (_, k) => liquida(g, k)));
  const k2 = m.simetria ? 2 : 1;
  m.filamentos.forEach((f, e) => {
    if (!f.q) return;
    const u = dirs.map((d): Vec3 => [d[0], d[1], d[2]]);
    for (let k = 0; k < c.n; k++) {
      induzirTudo(c, k, f.meio, f.sup);
      for (let q = 0; q < 3; q++) {
        const g = gl[q][k], U = u[q];
        U[0] += g * v[0];
        U[1] += g * v[1];
        U[2] += g * v[2];
      }
    }
    const l = menos(f.q, f.p), r = menos(f.meio, m.ref.ponto);
    dirs.forEach((_, q) => {
      const F = vetorial(u[q], l).map((x) => 2 * gl[q][e] * x) as Vec3, s = forcas[f.sup][q];
      s.F = soma(s.F, F);
      s.Mz += r[0] * F[1] - r[1] * F[0];
      if (q) return;
      // o lado divide a força entre os dois painéis vizinhos; a frente é toda do painel dela
      const lados = f.frente ? [f.a] : [f.a, f.b].filter((i) => i >= 0);
      for (const i of lados) porPainel[i] = soma(porPainel[i], F.map((x) => x / lados.length) as Vec3);
    });
  });
  const { area: S, corda, envergadura, ponto } = m.ref;
  const coef = (q: number, fs: { F: Vec3; Mz: number }[]): CoeficientesVortices => {
    const [X, Y, M] = [fs.reduce((t, f) => t + f.F[0], 0), fs.reduce((t, f) => t + f.F[1], 0), fs.reduce((t, f) => t + f.Mz, 0)].map((x) => (k2 * x) / S);
    const d = dirs[q];
    return { CL: Y * d[0] - X * d[1], CDi: X * d[0] + Y * d[1], Cm: -M / corda };
  };
  const [r0, rm, rp] = dirs.map((_, q) => coef(q, forcas.map((s) => s[q])));
  const CLalfa = (rp.CL - rm.CL) / (2 * DELTA), Cmalfa = (rp.Cm - rm.Cm) / (2 * DELTA);
  // força normal à linha do corpo (eixo y): com ela o ponto neutro não muda com o x do ponto do momento
  const normal = (r: CoeficientesVortices, d: Vec3) => r.CL * d[0] + r.CDi * d[1];
  const CNalfa = (normal(rp, dirs[2]) - normal(rm, dirs[1])) / (2 * DELTA);

  // plano de Trefftz: a esteira cortada muito atrás, perpendicular ao ar; coordenadas (z, altura)
  const plano = (p: Vec3): P2 => [p[2], p[1] * V[0] - p[0] * V[1]];
  const est = m.faixas.map((f, j) => {
    const [a, b, meio] = f.fuga.map(plano), nc = (m.faixas[j + 1]?.painel ?? n) - f.painel;
    return { a, b, meio, g: G[0][f.painel + nc - 1], sup: f.sup, rc2: (NUCLEO * f.largura) ** 2 };
  });
  let CLT = 0, CDi = 0;
  const faixas = m.faixas.map((f, j): FaixaVortices => {
    const E = est[j];
    // esteira: +Γ na borda a e −Γ na borda b, no sentido do ar; velocidade 2D (Γ/2π)·(d × r)/r²
    let vz = 0, vy = 0;
    for (const o of est) {
      const rc2 = o.sup === E.sup ? 0 : o.rc2;
      const filete = (p: P2, g: number) => {
        const z = E.meio[0] - p[0], y = E.meio[1] - p[1], k = g / (2 * Math.PI * (z * z + y * y + rc2));
        // d × r com d = x do vento: (0, −z, y) em (x, altura, z)
        vy -= k * z;
        vz += k * y;
      };
      filete(o.a, o.g);
      filete(o.b, -o.g);
      if (m.simetria) {
        filete([-o.a[0], o.a[1]], -o.g);
        filete([-o.b[0], o.b[1]], o.g);
      }
    }
    const dz = E.b[0] - E.a[0], dy = E.b[1] - E.a[1], L = Math.hypot(dz, dy);
    // normal da faixa para o extradorso: (altura, z) = (dz, −dy)/L
    const desce = -(vy * dz - vz * dy) / L;
    CLT += (2 * k2 * E.g * dz) / S;
    CDi += (k2 * E.g * desce * L) / S;
    return {
      superficie: f.sup, ponto: f.quarto, corda: f.corda, largura: f.largura, circulacao: E.g,
      cl: (2 * E.g) / f.corda, carga: (2 * E.g) / corda, induzido: graus(Math.atan(desce / 2)),
    };
  });

  return {
    alfa, CL: r0.CL, Cm: r0.Cm, CDi, CDiPaineis: r0.CDi, CLTrefftz: CLT,
    oswald: Math.abs(CLT) > 1e-6 && CDi > 0 ? (CLT * CLT * S) / (Math.PI * envergadura ** 2 * CDi) : null,
    CLalfa, Cmalfa, pontoNeutro: Math.abs(CNalfa) > 0.01 ? ponto[0] - (corda * Cmalfa) / CNalfa : null,
    superficies: m.nomes.map((nome, i) => ({ nome, ...coef(0, [forcas[i][0]]) })),
    faixas,
    paineis: m.controle.map((p, i) => ({
      superficie: m.sup[i], ponto: p, normal: m.normal[i], area: m.area[i], forca: porPainel[i], dCp: escalar(porPainel[i], m.normal[i]) / m.area[i],
    })),
    ref: m.ref, avisos: m.avisos,
  };
}
