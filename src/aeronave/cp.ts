// Aeronave — centro de pressão, ponto neutro e margem estática (puro, sem DOM nem kernel), pela malha de vórtices de
// src/aerofolios/vortices.ts. O CG vem de fora. docs/funcional/aeronave.md §6, "CG e CP: o motor do CP".
//
// Vale para asa sem cauda, com cauda e em V: tudo é superfície da mesma malha. Aqui entram o que a tela da malha deixa de
// fora: a deflexão das móveis articuladas (−tan δ na inclinação da linha média atrás da dobradiça) e as lâminas do winglet.
// Momento positivo = nariz para cima. x cresce para trás: CG à frente do ponto neutro = margem positiva = estável.

import type { ParamAsa, Vec3 } from "../model";
import { montarConfig, paraCL, type AsaParaConta, type MalhaEscolhida } from "../aerofolios/contaVortices";
import { montarAsa, naPeca } from "../aerofolios/asa";
import { ErroAerofolio, type P2 } from "../aerofolios/curva";
import { girarEmX, giroTotal, inclinacaoDoPerfil, malhaVortices, resolverVortices, type EstacaoVortices, type MalhaVortices, type SuperficieVortices } from "../aerofolios/vortices";
import { deflexaoOposta, TIPOS, tituloSuperficie } from "./superficies";
import type { Superficie } from "./tipos";
import { montarWinglet, type LaminaWinglet } from "./winglet";

const rad = (g: number) => (g * Math.PI) / 180;

/** |CN| abaixo disto = sem sustentação: o momento é um binário e não há ponto de aplicação */
const CN_MINIMO = 0.01;
/** cordas médias entre o CP e o CG: além disto o número não diz mais nada */
const CP_LONGE = 5;
/** meia largura da passagem entre o trecho fixo e o móvel, em fração da semienvergadura */
const PASSAGEM = 0.0025;
/** mais painéis na corda que isto só pesa */
const N_CORDA_MAX = 24;
const N_LAMINA: Record<MalhaEscolhida, number> = { normal: 10, fina: 20 };

export const AVISO_FUSELAGEM = "A fuselagem não entrou na conta: a margem real é menor.";

export interface EntradaCp {
  /** partes de asa da aeronave (asa, estabilizador, deriva, V); a primeira é a principal, com a corda média e a área */
  asas: AsaParaConta[];
  /** centro de massa (mm, no sistema da aeronave) */
  cg: Vec3;
  /** corda média (mm) e área (mm²) de referência; ausentes = as da primeira asa */
  corda?: number;
  area?: number;
  /** condição: ângulo de ataque (°) ou CL */
  condicao: { alfa: number } | { cl: number };
  mach?: number;
  malha?: MalhaEscolhida;
  /** meia asa solta: somar o outro lado; padrão true */
  somarOutroLado?: boolean;
  /** a aeronave tem fuselagem: liga o aviso */
  temFuselagem?: boolean;
}

export interface ResultadoCp {
  /** graus */
  alfa: number;
  CL: number;
  /** em torno do CG */
  Cm: number;
  CDi: number;
  /** ponto da resultante na altura do CG (mm); null = sem CP, com o motivo em `semCp` */
  cp: Vec3 | null;
  semCp: string | null;
  /** x (mm), na altura do CG; null se a sustentação não muda com o ângulo */
  pontoNeutro: number | null;
  /** % da corda média; positiva = estável */
  margem: number | null;
  /** inclinação do momento em torno do CG com a sustentação; negativa = estável */
  dCmdCL: number | null;
  cg: Vec3;
  corda: number;
  area: number;
  /** a lâmina costurada na ponta conta na asa dela */
  superficies: { nome: string; CL: number; Cm: number }[];
  paineis: number;
  avisos: string[];
}

// ---------- móveis ----------

/** Inclinação somada atrás da dobradiça: média dos dois lados, porque a parte contrária não dá sustentação nem Cm. */
function degrau(s: Superficie, p: Pick<ParamAsa, "inteira" | "espelhar">): number {
  const outra = p.inteira || p.espelhar ? deflexaoOposta(s) : s.deflexao;
  return -(Math.tan(rad(s.deflexao)) + Math.tan(rad(outra))) / 2;
}

const mistura = (a: P2[] | undefined, b: P2[] | undefined, k: number) =>
  a === b || !a || !b || a.length !== b.length ? a : a.map(([x, y], i): P2 => [x, y * (1 - k) + b[i][1] * k]);

/** Estação no ponto `z` da superfície; a linha média pesa pela corda, como na malha. */
function estacaoEm(e: EstacaoVortices[], z: number): EstacaoVortices {
  const d = (v: EstacaoVortices) => Math.abs(v.z - e[0].z);
  const i = Math.max(1, e.findIndex((v) => d(v) >= z)), A = e[i - 1], B = e[i], t = (z - d(A)) / (d(B) - d(A));
  const l = (a: number, b: number) => a + (b - a) * t, corda = l(A.corda, B.corda);
  return {
    x: l(A.x, B.x), y: l(A.y, B.y), z: l(A.z, B.z), corda, torcao: l(A.torcao ?? 0, B.torcao ?? 0),
    eixoTorcao: l(A.eixoTorcao ?? 25, B.eixoTorcao ?? 25), inclinacao: mistura(A.inclinacao, B.inclinacao, (t * B.corda) / corda),
  };
}

/**
 * Painéis na corda que põem as dobradiças a 1/4 de painel depois de uma divisão. É onde a malha (vórtice a 1/4, controle a
 * 3/4) enxerga a quebra: com a dobradiça na divisão, a eficácia do perfil fino sai 5 % baixa com 8 painéis.
 */
function painesNaCorda(minimo: number, dobras: number[]): number {
  let melhor = minimo, menor = Infinity;
  for (let n = minimo; n <= Math.max(minimo, N_CORDA_MAX); n++) {
    const erro = Math.max(...dobras.map((x) => Math.abs((Math.round(n * x - 0.25) + 0.25) / n - x)));
    if (erro < menor - 1e-3) [melhor, menor] = [n, erro];
  }
  return melhor;
}

/** Soma as móveis articuladas à superfície da asa. */
export function comMoveis(s: SuperficieVortices, p: Pick<ParamAsa, "inteira" | "espelhar">, moveis: Superficie[]): SuperficieVortices {
  const e = s.estacoes, semi = Math.abs(e[e.length - 1].z - e[0].z), m = PASSAGEM * semi;
  const lista = moveis.map((v) => ({ v, x: 1 - v.corda / 100, passo: degrau(v, p) })).filter((q) => q.passo);
  if (!lista.length) return s;
  // na raiz e na ponta não há passagem: a móvel vai até o fim
  const bordas = lista.flatMap(({ v }) => [v.de, v.ate]).filter((b) => b > 2 * m && b < semi - 2 * m);
  const zs = e.map((v) => Math.abs(v.z - e[0].z));
  for (const z of bordas.flatMap((b) => [b - m, b + m])) if (zs.every((q) => Math.abs(q - z) > m / 10)) zs.push(z);
  const parte = (z: number, { de, ate }: Superficie) => {
    const sobe = (b: number) => Math.min(1, Math.max(0, (z - b + m) / (2 * m)));
    return (de > 2 * m ? sobe(de) : 1) - (ate < semi - 2 * m ? sobe(ate) : 0);
  };
  return {
    ...s, nCorda: painesNaCorda(Math.max(8, s.nCorda ?? 6), lista.map((q) => q.x)),
    estacoes: zs.sort((a, b) => a - b).map((z) => {
      const st = estacaoEm(e, z), base = st.inclinacao ?? [[0, 0], [1, 0]];
      const ativas = lista.map((q) => ({ x: q.x, passo: q.passo * parte(z, q.v) })).filter((q) => q.passo);
      if (!ativas.length) return st;
      const em = (x: number) => {
        const k = base.findIndex((q) => q[0] >= x);
        if (k <= 0) return base[k ? base.length - 1 : 0][1];
        const [a, b] = [base[k - 1], base[k]];
        return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      };
      const xs = [...new Set([...base.map((q) => q[0]), ...ativas.flatMap((q) => [q.x - 1e-7, q.x])])].sort((a, b) => a - b);
      return { ...st, inclinacao: xs.map((x): P2 => [x, em(x) + ativas.reduce((t, q) => t + (x >= q.x ? q.passo : 0), 0)]) };
    }),
  };
}

// ---------- winglet ----------

/** Ponto da coluna de polos (spline com nós simples `nos` e pontas presas) em `t`. */
function naSpline(polos: Vec3[], nos: number[], grau: number, t: number): Vec3 {
  const U = [...Array(grau).fill(nos[0]), ...nos, ...Array(grau).fill(nos[nos.length - 1])];
  let k = grau;
  while (k < polos.length - 1 && t >= U[k + 1]) k++;
  const d = Array.from({ length: grau + 1 }, (_, j) => polos[j + k - grau]);
  for (let r = 1; r <= grau; r++) {
    for (let j = grau; j >= r; j--) {
      const a = (t - U[j + k - grau]) / (U[j + 1 + k - r] - U[j + k - grau]);
      d[j] = d[j].map((v, i) => d[j - 1][i] * (1 - a) + v * a) as Vec3;
    }
  }
  return d[grau];
}

/**
 * Lâmina → superfície com `giro` próprio, no meio dos ângulos do caminho, para as estações seguirem num sentido só. A
 * seção da lâmina é perpendicular ao caminho: torção e linha média entram juntas na inclinação, medidas nessa
 * direção (÷ cos do ângulo entre ela e a altura da superfície). null = o caminho dá volta demais (anel).
 */
function superficieDaLamina(l: LaminaWinglet, lado: number, raiz: P2[], ponta: P2[]): { s: SuperficieVortices; desvios: number[] } | null {
  const pts: { a: Vec3; f: Vec3; s: number }[] = [];
  for (const t of l.trechos) {
    const n = t.extradorso[0].length - 1, col = (q: Vec3[][], i: number) => q.map((linha) => linha[i]);
    for (const s of t.nosV) {
      if (pts.length && s - pts[pts.length - 1].s < 1e-6) continue;
      const em = (c: Vec3[]) => naSpline(c, t.nosV, t.grau, s);
      const f1 = em(col(t.extradorso, n)), f2 = em(col(t.intradorso, n));
      pts.push({ a: em(col(t.extradorso, 0)), f: [(f1[0] + f2[0]) / 2, (f1[1] + f2[1]) / 2, (f1[2] + f2[2]) / 2], s });
    }
  }
  // ângulo do caminho medido no 1/4 da corda; `lado` = −1: a asa cresce para −z
  const q = pts.map(({ a, f }) => [a[1] + (f[1] - a[1]) / 4, a[2] + (f[2] - a[2]) / 4]);
  const ang = q.slice(1).map((v, i) => Math.atan2(lado * (v[0] - q[i][0]), lado * (v[1] - q[i][1])));
  const giro = (Math.min(...ang) + Math.max(...ang)) / 2;
  if (Math.max(...ang) - Math.min(...ang) > rad(150)) return null;
  const c = Math.cos(giro), s = Math.sin(giro), L = pts[pts.length - 1].s;
  // quanto a fuga anda na envergadura da superfície: não cabe nas estações, vai para `posicionar`
  const desvios = pts.map(({ a, f }) => c * (f[2] - a[2]) + s * (f[1] - a[1]));
  const estacoes = pts.map(({ a, f, s: onde }, i): EstacaoVortices => {
    const th = i === 0 ? ang[0] : i === ang.length ? ang[i - 1] : (ang[i - 1] + ang[i]) / 2;
    const dx = f[0] - a[0], queda = ((f[1] - a[1]) * Math.cos(th) - (f[2] - a[2]) * Math.sin(th)) / dx;
    // o que a posição já dá, na altura da superfície; a inclinação leva só o resto
    const dy = (c * (f[1] - a[1]) - s * (f[2] - a[2])) / dx;
    const k = 1 / Math.cos(th - giro), t = onde / L;
    return {
      x: a[0], y: c * a[1] - s * a[2], z: c * a[2] + s * a[1], corda: dx * Math.hypot(1, dy), torcao: (-Math.atan(dy) * 180) / Math.PI, eixoTorcao: 0,
      inclinacao: raiz.map(([x, y], j): P2 => [x, k * (queda + y + ((ponta[j]?.[1] ?? y) - y) * t) - dy]),
    };
  });
  return { s: { estacoes, giro: (giro * 180) / Math.PI }, desvios };
}

/**
 * Põe a malha pronta da lâmina no lugar: desliza cada ponto na envergadura (torção: `desvios` da fuga, por estação) e gira
 * com a incidência em torno do mesmo eixo da asa. Sem isto os vórtices ficam fora do lugar e só as normais estão certas:
 * a borda soldada na ponta da asa se dobra (+1,7 % de CL a 4° de incidência; o ponto neutro sai do lugar com torção na ponta).
 */
function posicionar(m: MalhaVortices, k: number, lamina: SuperficieVortices, desvios: number[], asa: SuperficieVortices) {
  const giros = (s: SuperficieVortices) => { const g = giroTotal(s); return [girarEmX(g), girarEmX((360 - g) % 360)]; };
  const o = lamina.origem ?? [0, 0, 0], e = lamina.estacoes, [ida, volta] = giros(lamina), sentido = Math.sign(e[1].z - e[0].z);
  const deslizar = (p: Vec3): Vec3 => {
    const [x, , z] = volta(p.map((v, i) => v - o[i]) as Vec3);
    let i = 1;
    while (i < e.length - 1 && (z - e[i].z) * sentido > 0) i++;
    const [A, B] = [e[i - 1], e[i]], t = (z - A.z) / (B.z - A.z), l = (a: number, b: number) => a + (b - a) * t;
    const cordaX = (q: EstacaoVortices) => q.corda * Math.cos(rad(q.torcao ?? 0));
    const d = ida([0, 0, (l(desvios[i - 1], desvios[i]) * (x - l(A.x, B.x))) / l(cordaX(A), cordaX(B))]);
    return p.map((v, i) => v + d[i]) as Vec3;
  };
  const [idaAsa, voltaAsa] = giros(asa), inclina = naPeca({ incidencia: asa.incidencia ?? 0, vertical: false });
  const base = idaAsa([asa.estacoes[0].x, asa.estacoes[0].y, 0]).map((v, i) => v + (asa.origem ?? [0, 0, 0])[i]);
  const vetor = (v: Vec3) => idaAsa(inclina(...voltaAsa(v)));
  const ponto = (p: Vec3) => vetor(deslizar(p).map((v, i) => v - base[i]) as Vec3).map((v, i) => v + base[i]) as Vec3;
  for (const f of m.filamentos) if (f.sup === k) [f.p, f.q, f.meio] = [ponto(f.p), f.q && ponto(f.q), ponto(f.meio)];
  for (const f of m.faixas) if (f.sup === k) [f.fuga, f.quarto] = [f.fuga.map(ponto) as [Vec3, Vec3, Vec3], ponto(f.quarto)];
  m.sup.forEach((s, i) => s === k && ([m.controle[i], m.normal[i]] = [ponto(m.controle[i]), vetor(m.normal[i])]));
}

/** Leva a borda da raiz da lâmina para a borda da ponta da asa: só coincidindo as duas se anulam, e a circulação passa. */
function soldar(m: MalhaVortices, asa: number, lamina: number) {
  const bordas = (sup: number) => {
    const l = m.filamentos.filter((f) => f.sup === sup && !f.frente), n = l.findIndex((f) => !f.q) + 1;
    return Array.from({ length: l.length / n }, (_, i) => l.slice(i * n, (i + 1) * n));
  };
  const longe = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const pares = bordas(asa).flatMap((a) => bordas(lamina).map((l) => ({ a, l, d: longe(a[0].p, l[0].p) })));
  const { a, l } = pares.reduce((x, y) => (y.d < x.d ? y : x));
  const cantos = l.map((f, i) => [f.p, a[i].p]);
  const novo = (p: Vec3) => cantos.find(([c]) => longe(c, p) < 1e-6)?.[1] ?? p;
  for (const f of m.filamentos) if (f.sup === lamina) [f.p, f.q] = [novo(f.p), f.q && novo(f.q)];
  l.forEach((f, i) => (f.meio = a[i].meio));
}

// ---------- conta ----------

export function calcularCp(e: EntradaCp): ResultadoCp {
  if (!e.cg.every(Number.isFinite)) throw new ErroAerofolio("O centro de massa precisa de um valor em cada eixo.");
  const malha = e.malha ?? "normal", { config, indices, avisos } = montarConfig(
    // o que a tela da malha recusa (winglet e deflexão) entra logo abaixo
    e.asas.map((a) => ({ ...a, param: { ...a.param, winglet: undefined, superficies: undefined } })), e.somarOutroLado ?? true, e.mach ?? 0, malha);
  const laminas: SuperficieVortices[] = [];
  /** de cada lâmina, a asa dela e se está costurada na ponta (ou com a raiz enterrada) */
  const donas: { asa: number; costurada: boolean; desvios: number[] }[] = [];
  config.superficies = config.superficies.map((s, i) => {
    const { nome, param: p, guiada } = e.asas[indices[i]], w = p.winglet;
    const [entram, fora] = [true, false].map((sim) => (p.superficies ?? []).filter((v) => v.deflexao && (TIPOS[v.tipo]?.forma === "articulada") === sim));
    for (const v of fora) avisos.push(`${nome}: a deflexão de ${tituloSuperficie(v)} não entrou na conta.`);
    const pronta = comMoveis(s, p, entram);
    if (w) {
      const m = montarWinglet({ ...p, incidencia: 0 }, w, guiada), { estacoes, lado } = montarAsa(p, guiada), u = estacoes[estacoes.length - 1];
      if (m.placa) avisos.push(`${nome}: a placa de ponta não entrou na conta.`);
      const perfil = p.perfis.find((x) => x.id === w.perfil), raiz = inclinacaoDoPerfil(u.extradorso, u.intradorso);
      const ponta = perfil ? inclinacaoDoPerfil(perfil.extradorso, perfil.intradorso) : raiz;
      for (const l of m.laminas) {
        const q = superficieDaLamina(l, lado, raiz, ponta);
        if (!q) avisos.push(`${nome}: a lâmina ${l.rotulo} dá a volta e não entrou na conta.`);
        else donas.push({ asa: i, costurada: !l.enterrada, desvios: q.desvios }), laminas.push({ ...q.s, nome: `${nome}, lâmina ${l.rotulo}`, giro: q.s.giro! + (p.pose?.giro ?? 0), origem: s.origem, nCorda: pronta.nCorda, nEnvergadura: N_LAMINA[malha] });
      }
    }
    return pronta;
  });
  const asas = config.superficies.length;
  config.superficies.push(...laminas);
  config.referencia = { ponto: e.cg, ...(e.corda !== undefined && { corda: e.corda }), ...(e.area !== undefined && { area: e.area }) };
  const m = malhaVortices(config);
  donas.forEach((d, i) => posicionar(m, asas + i, laminas[i], d.desvios, config.superficies[d.asa]));
  // a lâmina costurada continua a asa: com o núcleo que separa superfícies, a emenda viraria uma fenda (7 % menos CL)
  const dona = m.nomes.map((_, i) => (donas[i - asas]?.costurada ? donas[i - asas].asa : i));
  dona.forEach((d, i) => d !== i && soldar(m, d, i));
  for (const q of [...m.filamentos, ...m.faixas]) q.sup = dona[q.sup];
  m.sup = m.sup.map((i) => dona[i]);
  const r = "cl" in e.condicao ? paraCL(m, e.condicao.cl) : resolverVortices(m, e.condicao.alfa);

  const { corda, area } = r.ref, [x, y, z] = e.cg, al = rad(r.alfa);
  // força na direção de y da peça: é a que tem braço em x
  const CN = r.CL * Math.cos(al) + r.CDiPaineis * Math.sin(al), braco = (-corda * r.Cm) / CN;
  const semCp = Math.abs(CN) < CN_MINIMO ? "Sem centro de pressão: nesta condição a sustentação é quase nula e sobra só um momento."
    : Math.abs(braco) > CP_LONGE * corda ? `Sem centro de pressão útil: a sustentação é pequena demais e ele cairia a mais de ${CP_LONGE} cordas médias do CG.` : null;
  if (e.temFuselagem) avisos.push(AVISO_FUSELAGEM);
  return {
    alfa: r.alfa, CL: r.CL, Cm: r.Cm, CDi: r.CDi, cp: semCp ? null : [x + braco, y, z], semCp,
    pontoNeutro: r.pontoNeutro, margem: r.pontoNeutro === null ? null : (100 * (r.pontoNeutro - x)) / corda,
    dCmdCL: r.pontoNeutro === null ? null : r.Cmalfa / r.CLalfa,
    cg: e.cg, corda, area, superficies: r.superficies.filter((_, i) => dona[i] === i).map(({ nome, CL, Cm }) => ({ nome, CL, Cm })), paineis: m.paineis, avisos: [...avisos, ...r.avisos],
  };
}
