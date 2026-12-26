// Aerofólios — Asa por tabela de estações (puro, sem DOM nem kernel): confere a tabela, monta a seção 3D de
// cada estação e calcula área, alongamento, corda média e Reynolds. Especificação: docs/funcional/aerofolios.md §7.1.
//
// Cada lado da seção é uma B-spline cúbica C² pelos pontos do perfil. Os pontos vêm em cosseno do comprimento
// (curva.ts), então o parâmetro é o mesmo em todo perfil: todas as seções têm exatamente os mesmos nós, e o
// painel regrado liga pontos correspondentes por retas. Os dois lados nascem de uma spline só, partida no bordo
// de ataque: a tangente é a mesma dos dois lados.

import type { EstacaoAsa, ParamAsa, PerfilAsa, Vec3 } from "../model";
import { areaComSinal, cosseno, cruzamento, CurvaSpline, ErroAerofolio, type P2 } from "./curva";
import type { PerfilAero } from "./perfil";
import { perfilNaca } from "./perfil";
import { numerosDeVoo, type CondicaoVoo } from "./voo";

const rad = (g: number) => (g * Math.PI) / 180;
const graus = (r: number) => (r * 180) / Math.PI;
/** abertura da fuga abaixo disto (mm) = fechada */
export const FUGA_FECHADA = 1e-3;
/** fuga mínima 0 com estações abertas e fechadas misturadas: as fechadas abrem isto (mm) */
const FUGA_MISTA = 0.1;

// ---------- tabela ----------

const mesmosPontos = (a: P2[], b: P2[]) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

/** Tira de `perfis` os que nenhuma estação nem o winglet usam. */
export function tirarPerfisSemUso(asa: Pick<ParamAsa, "perfis" | "estacoes" | "winglet">) {
  asa.perfis = asa.perfis.filter((x) => asa.winglet?.perfil === x.id || asa.estacoes.some((e) => e.perfil === x.id));
}

/** Põe o perfil na estação `i`: reaproveita o igual já guardado e tira os que ninguém usa. */
export function usarPerfil(asa: Pick<ParamAsa, "perfis" | "estacoes" | "winglet">, i: number, p: Pick<PerfilAero, "nome" | "extradorso" | "intradorso">) {
  let q = asa.perfis.find((x) => x.nome === p.nome && mesmosPontos(x.extradorso, p.extradorso) && mesmosPontos(x.intradorso, p.intradorso));
  if (!q) {
    q = { id: Math.max(0, ...asa.perfis.map((x) => x.id)) + 1, nome: p.nome, extradorso: p.extradorso.map(([x, y]) => [x, y]), intradorso: p.intradorso.map(([x, y]) => [x, y]) };
    asa.perfis.push(q);
  }
  asa.estacoes[i].perfil = q.id;
  tirarPerfisSemUso(asa);
}

/** Id para uma estação nova (as que já existem mantêm o delas: os nomes das faces dependem disso). */
export const idEstacao = (estacoes: EstacaoAsa[]) => Math.max(0, ...estacoes.map((e) => e.id)) + 1;

/** Eixo da torção de fábrica (% da corda), e o das asas salvas antes de ele existir. */
export const EIXO_TORCAO = 25;

/** Eixo da estação. Peça dentro de montagem ou desenho não passa por `validarDocumento`: pode vir sem o campo. */
export const eixoDaTorcao = (e: Pick<EstacaoAsa, "eixoTorcao">) => e.eixoTorcao ?? EIXO_TORCAO;

/** Medidas da escolha pela missão (painelMissao.ts), levadas junto com o perfil: mm, mm e graus. */
export interface MedidasDaAsa {
  envergadura: number;
  corda: number;
  incidencia: number;
}

/**
 * Todas as estações com o mesmo perfil e a corda da raiz, sem enflechamento, diedro nem torção. Com `medidas`, a corda,
 * a envergadura e a incidência são as delas.
 */
export function asaRetangular(asa: ParamAsa, perfil: Pick<PerfilAero, "nome" | "extradorso" | "intradorso"> & { medidas?: MedidasDaAsa }) {
  const m = perfil.medidas;
  const corda = m ? m.corda : asa.estacoes[0].corda;
  if (m) {
    const escala = m.envergadura / (asa.inteira ? 2 : 1) / asa.estacoes[asa.estacoes.length - 1].posicao;
    for (const e of asa.estacoes) e.posicao *= escala;
    asa.incidencia = m.incidencia;
  }
  asa.estacoes.forEach((e, i) => {
    Object.assign(e, { corda, recuo: 0, enflechamento: 0, altura: 0, diedro: 0, torcao: 0, eixoTorcao: EIXO_TORCAO, espessura: 100 });
    usarPerfil(asa, i, perfil);
  });
}

/** Asa de fábrica: trapezoidal, NACA 2412, 1 m de envergadura. */
export function paramAsaPadrao(): ParamAsa {
  const e = { perfil: 1, recuo: 0, enflechamento: 0, altura: 0, diedro: 0, torcao: 0, eixoTorcao: EIXO_TORCAO, espessura: 100 };
  const { nome, extradorso, intradorso } = perfilNaca("2412");
  return {
    perfis: [{ id: 1, nome, extradorso, intradorso }],
    estacoes: [{ ...e, id: 1, corda: 200, posicao: 0 }, { ...e, id: 2, corda: 120, posicao: 500, recuo: 20 }],
    modoEnflechamento: "recuo", modoDiedro: "altura", inteira: true, vertical: false, incidencia: 0, fugaMinima: 0.8,
    ponta: "reta", transicao: "regrada", mesclar: true, guiada: false, envergaduraMax: 0,
  };
}

/** "painel 2 (estação 2 → 3)": como a interface e os erros chamam o painel que termina na estação `i`. */
export const nomePainel = (i: number) => `painel ${i} (estação ${i} → ${i + 1})`;

/** O mesmo na asa por curvas, onde as estações não aparecem na tabela. */
export const nomeTrecho = (a: number, b: number) => `trecho de ${mm(a)} a ${mm(b)} da raiz`;

/** Primeiro erro da tabela, em texto para o usuário; null = tabela boa. */
export function conferirTabela(p: ParamAsa): string | null {
  const es = p.estacoes;
  if (es.length < 2) return "A asa precisa de pelo menos 2 estações (raiz e ponta).";
  if (Math.abs(es[0].posicao) > 1e-9) return "A primeira estação é a raiz: a posição na envergadura dela é 0.";
  if (!(p.fugaMinima >= 0)) return "A espessura mínima do bordo de fuga não pode ser negativa.";
  if (!(Math.abs(p.incidencia) <= 90)) return "A incidência vai de −90° a 90°.";
  for (let i = 0; i < es.length; i++) {
    const e = es[i], q = `Estação ${i + 1}`;
    const pf = p.perfis.find((x) => x.id === e.perfil);
    if (!pf) return `${q}: escolha um perfil.`;
    if (pf.extradorso.length < 5 || pf.extradorso.length !== pf.intradorso.length || pf.extradorso.length !== p.perfis[0].extradorso.length) {
      return `${q}: o perfil ${pf.nome} está com os pontos incompletos; escolha o perfil de novo.`;
    }
    if (!(e.corda > 0)) return `${q}: a corda precisa ser maior que 0.`;
    if (!(e.espessura > 0)) return `${q}: a espessura precisa ser maior que 0 %.`;
    if (!(Math.abs(e.torcao) <= 90)) return `${q}: a torção vai de −90° a 90°.`;
    if (!(eixoDaTorcao(e) >= 0 && eixoDaTorcao(e) <= 100)) return `${q}: o eixo da torção vai de 0 a 100 % da corda (0 = bordo de ataque, 100 = bordo de fuga).`;
    if (p.fugaMinima >= e.corda / 4) return `${q}: o bordo de fuga mínimo (${mm(p.fugaMinima)}) é grande demais para a corda de ${mm(e.corda)}.`;
    if (!i) continue;
    if (!(e.posicao > es[i - 1].posicao + 1e-3)) return `${q}: a posição na envergadura precisa ser maior que a da estação ${i} (${mm(es[i - 1].posicao)}).`;
    if (p.modoEnflechamento === "angulo" ? !(Math.abs(e.enflechamento) <= 85) : !Number.isFinite(e.recuo)) return `${q}: o enflechamento vai de −85° a 85°.`;
    if (p.modoDiedro !== "altura" ? !(Math.abs(e.diedro) <= 85) : !Number.isFinite(e.altura)) return `${q}: o diedro vai de −85° a 85°.`;
  }
  return null;
}

export const mm = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mm`;

/** Planta de uma estação, em mm: bordo de ataque (x, y, z) antes da torção e da incidência. */
export interface PlantaEstacao {
  x: number;
  y: number;
  z: number;
  corda: number;
}

/** Bordo de ataque de cada estação, seja a tabela em mm ou em graus. */
export function planta(p: Pick<ParamAsa, "estacoes" | "modoEnflechamento" | "modoDiedro">): PlantaEstacao[] {
  const out: PlantaEstacao[] = [];
  p.estacoes.forEach((e, i) => {
    if (!i) return void out.push({ x: 0, y: 0, z: 0, corda: e.corda });
    const a = out[i - 1], dz = e.posicao - a.z;
    out.push({
      x: p.modoEnflechamento === "recuo" ? e.recuo : a.x + a.corda / 4 + dz * Math.tan(rad(e.enflechamento)) - e.corda / 4,
      // altura desde a raiz (na origem): digitada, pelo ângulo desde a raiz, ou somando o ângulo de cada painel
      y: p.modoDiedro === "altura" ? e.altura : p.modoDiedro === "anguloRaiz" ? e.posicao * Math.tan(rad(e.diedro)) : a.y + dz * Math.tan(rad(e.diedro)),
      z: e.posicao,
      corda: e.corda,
    });
  });
  return out;
}

/** Troca mm ↔ graus sem mexer na forma da asa. */
export function converterModo(p: ParamAsa, campo: "modoEnflechamento" | "modoDiedro", modo: string) {
  const pl = planta(p), r = (v: number) => Math.round(v * 1e4) / 1e4;
  p.estacoes.forEach((e, i) => {
    if (!i) return;
    const a = pl[i - 1], b = pl[i], dz = b.z - a.z;
    if (campo === "modoDiedro") {
      if (modo === "altura") e.altura = r(b.y);
      else if (modo === "anguloRaiz") {
        if (b.z > 0) e.diedro = r(graus(Math.atan2(b.y, b.z)));
      } else if (dz > 0) e.diedro = r(graus(Math.atan2(b.y - a.y, dz)));
    } else if (modo === "recuo") e.recuo = r(b.x);
    else if (dz > 0) e.enflechamento = r(graus(Math.atan2(b.x + b.corda / 4 - a.x - a.corda / 4, dz)));
  });
  if (campo === "modoDiedro") p.modoDiedro = modo as ParamAsa["modoDiedro"];
  else p.modoEnflechamento = modo as ParamAsa["modoEnflechamento"];
}

/** Estação nova depois da `i`: no meio do painel seguinte, ou meio painel além da ponta. */
export function estacaoNova(f: Pick<ParamAsa, "estacoes" | "modoEnflechamento" | "modoDiedro">, i: number): EstacaoAsa {
  const es = f.estacoes, pl = planta(f), id = idEstacao(es), r2 = (v: number) => Math.round(v * 100) / 100;
  const ultima = i === es.length - 1, a = es[i], b = ultima ? es[i - 1] : es[i + 1], [pa, pb] = ultima ? [pl[i], pl[i - 1]] : [pl[i], pl[i + 1]];
  // além da ponta: continua a reta do último painel, com a mesma corda
  const t = ultima ? -0.5 : 0.5, em = (u: number, v: number) => r2(u + (v - u) * t);
  const posicao = em(pa.z, pb.z), altura = em(pa.y, pb.y);
  // ângulo desde a raiz: copiar o da vizinha dobraria a asa; sai da altura interpolada
  const diedro = f.modoDiedro === "anguloRaiz" ? Math.round((Math.atan2(altura, posicao) * 1e4 * 180) / Math.PI) / 1e4 : es[ultima ? i : i + 1].diedro;
  return {
    ...a, id, posicao, recuo: em(pa.x, pb.x), altura, diedro,
    enflechamento: es[ultima ? i : i + 1].enflechamento,
    ...(ultima ? {} : { corda: em(a.corda, b.corda), torcao: em(a.torcao, b.torcao), eixoTorcao: em(a.eixoTorcao, b.eixoTorcao), espessura: em(a.espessura, b.espessura) }),
  };
}

// ---------- seção ----------

/** Ordenada do lado na abscissa `x` (spline pelos pontos, x crescente fora do nariz). */
function ordenadaEm(c: CurvaSpline, x: number): number {
  let a = 0, b = c.fim;
  if (x <= c.ponto(a)[0]) return c.ponto(a)[1];
  if (x >= c.ponto(b)[0]) return c.ponto(b)[1];
  for (let k = 0; k < 40; k++) {
    const m = (a + b) / 2;
    if (c.ponto(m)[0] < x) a = m;
    else b = m;
  }
  return c.ponto((a + b) / 2)[1];
}

/** Perfil com a espessura multiplicada por `k`, sem mexer no arqueamento. */
function engrossar(ext: P2[], int: P2[], k: number): { ext: P2[]; int: P2[] } {
  if (Math.abs(k - 1) < 1e-9) return { ext, int };
  const ce = new CurvaSpline(ext), ci = new CurvaSpline(int);
  const mudar = (lado: P2[], outro: CurvaSpline) =>
    lado.map(([x, y], i): P2 => {
      if (!i) return [x, y];
      const media = (y + ordenadaEm(outro, x)) / 2;
      return [x, media + (y - media) * k];
    });
  return { ext: mudar(ext, ci), int: mudar(int, ce) };
}

/** Lados da estação em mm, no plano da seção (ataque na origem, corda em +x, sem torção). */
export interface LadosEstacao {
  ext: P2[];
  int: P2[];
  /** espessura do bordo de fuga (mm) */
  fuga: number;
}

export const aberturaFuga = (ext: P2[], int: P2[]) => {
  const a = ext[ext.length - 1], b = int[int.length - 1];
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
};

/** Abre a fuga até `alvo` mm somando ±(x/c)·Δ/2 a cada lado: sem degrau e sem mudar a corda. */
export function abrirFuga(l: LadosEstacao, alvo: number): LadosEstacao {
  if (l.fuga >= alvo) return l;
  const e = l.ext[l.ext.length - 1], i = l.int[l.int.length - 1];
  const dx = Math.min(Math.abs(e[0] - i[0]), alvo);
  const delta = Math.sqrt(alvo * alvo - dx * dx) - (e[1] - i[1]);
  const abrir = (lado: P2[], s: 1 | -1) => {
    const fim = lado[lado.length - 1][0];
    return lado.map(([x, y]): P2 => [x, y + (s * Math.max(0, x / fim) * delta) / 2]);
  };
  return { ext: abrir(l.ext, 1), int: abrir(l.int, -1), fuga: alvo };
}

/** Uma seção pronta para o kernel, já no sistema da peça. */
export interface SecaoAsa {
  /** pontos do perfil, do ataque à fuga */
  extradorso: Vec3[];
  intradorso: Vec3[];
  /** polos das B-splines cúbicas de cada lado (nós: `nosDaSecao`) */
  polosExtradorso: Vec3[];
  polosIntradorso: Vec3[];
  /** espessura do bordo de fuga (mm); 0 = fechado (as duas curvas se encontram) */
  fuga: number;
  /** contorno fechado no plano da seção, já com torção e recuo (mm) */
  contorno: P2[];
  z: number;
}

/** Nós (simples; as pontas têm multiplicidade 4) das B-splines de um lado com `n` pontos. */
export const nosDaSecao = (n: number) => Array.from({ length: n }, (_, i) => cosseno(i, n));

/** Derivadas da spline C² natural pelos valores `v` nos parâmetros `s`. */
export function derivadas(s: number[], v: number[]): number[] {
  const n = s.length - 1;
  const h = (i: number) => s[i + 1] - s[i];
  const inc = (i: number) => (v[i + 1] - v[i]) / h(i);
  // sistema tridiagonal nas derivadas; natural nas pontas (Thomas)
  const c = new Float64Array(n + 1), d = new Float64Array(n + 1);
  c[0] = 0.5;
  d[0] = 1.5 * inc(0);
  for (let i = 1; i <= n; i++) {
    const [a, b, cc, r] = i < n
      ? [h(i), 2 * (h(i - 1) + h(i)), h(i - 1), 3 * (h(i) * inc(i - 1) + h(i - 1) * inc(i))]
      : [1, 2, 0, 3 * inc(n - 1)];
    const w = b - a * c[i - 1];
    c[i] = cc / w;
    d[i] = (r - a * d[i - 1]) / w;
  }
  const m = Array.from(d);
  for (let i = n - 1; i >= 0; i--) m[i] -= c[i] * m[i + 1];
  return m;
}

/** Polos da B-spline cúbica C² com nós `u` (pontas com multiplicidade 4), dados valores e derivadas nos nós. */
export function polosCubica(u: number[], v: number[], m: number[]): number[] {
  const n = u.length;
  const lim = (k: number) => u[Math.min(n - 1, Math.max(0, k))];
  return Array.from({ length: n + 2 }, (_, j) => {
    // forma polar do trecho i nos três nós seguintes ao polo j
    const i = Math.min(n - 2, Math.max(0, j - 2));
    const h = u[i + 1] - u[i];
    let b = [v[i], v[i] + (m[i] * h) / 3, v[i + 1] - (m[i + 1] * h) / 3, v[i + 1]];
    for (const t of [lim(j - 2), lim(j - 1), lim(j)]) {
      const w = (t - u[i]) / h;
      b = b.slice(1).map((x, k) => b[k] * (1 - w) + x * w);
    }
    return b[0];
  });
}

/** Polos dos dois lados, nascidos de uma spline só por todo o contorno. */
export function polosDaSecao(ext: P2[], int: P2[]): { ext: P2[]; int: P2[] } {
  const n = ext.length, u = nosDaSecao(n);
  const comp = (l: P2[]) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
  const le = comp(ext), li = comp(int);
  const s = [...u.slice(1).reverse().map((t) => -t * le), ...u.map((t) => t * li)];
  const lados = [0, 1].map((k) => {
    const m = derivadas(s, [...ext.slice(1).reverse(), ...int].map((p) => p[k]));
    return {
      ext: polosCubica(u, ext.map((p) => p[k]), m.slice(0, n).reverse().map((d) => -d * le)),
      int: polosCubica(u, int.map((p) => p[k]), m.slice(n - 1).map((d) => d * li)),
    };
  });
  const juntar = (q: "ext" | "int") => lados[0][q].map((x, i): P2 => [x, lados[1][q][i]]);
  return { ext: juntar("ext"), int: juntar("int") };
}

/** Uma estação pronta para virar seção: perfil em corda 1, planta e torção. */
export interface EstacaoPronta extends PlantaEstacao {
  /** dá nome às faces do painel que termina aqui */
  nome: string;
  extradorso: P2[];
  intradorso: P2[];
  espessura: number;
  torcao: number;
  /** % da corda */
  eixoTorcao: number;
}

/** Asa tirada das curvas (src/aerofolios/asaCurvas.ts). */
export interface AsaGuiada {
  estacoes: EstacaoPronta[];
  /** −1: as curvas estão no lado negativo da envergadura */
  lado: 1 | -1;
  /** maior distância entre os painéis e as curvas (mm) */
  desvio: number;
  /** curva em que a envergadura acabou; null = no valor digitado */
  limite: string | null;
  avisos: string[];
}

/** O que o painel mostra da asa por curvas (vem do kernel, que é quem lê os esboços). */
export interface AsaCalculada {
  estacoes: PlantaEstacao[];
  desvio: number;
  limite: string | null;
}

export interface MontagemAsa {
  /** da raiz para a ponta */
  secoes: SecaoAsa[];
  estacoes: EstacaoPronta[];
  /** −1: metade no lado negativo da envergadura (curvas desenhadas lá) */
  lado: 1 | -1;
  nos: number[];
  /** fuga aberta em todas as seções (3 arestas) ou fechada em todas (2) */
  aberta: boolean;
  avisos: string[];
}

/** Posição de um ponto do plano da asa (x corda, y altura, z envergadura) no sistema da peça. */
export function naPeca(p: Pick<ParamAsa, "incidencia" | "vertical">): (x: number, y: number, z: number) => Vec3 {
  const c = Math.cos(rad(p.incidencia)), s = Math.sin(rad(p.incidencia));
  return (x, y, z) => {
    const X = x * c + y * s, Y = y * c - x * s;
    return p.vertical ? [X, z, -Y] : [X, Y, z];
  };
}

/** Estações da tabela, já conferida. */
function estacoesDaTabela(p: ParamAsa): EstacaoPronta[] {
  const erro = conferirTabela(p);
  if (erro) throw new ErroAerofolio(erro);
  const pl = planta(p);
  return p.estacoes.map((e, i) => {
    const { extradorso, intradorso } = p.perfis.find((x) => x.id === e.perfil) as PerfilAsa;
    return { ...pl[i], nome: String(e.id), extradorso, intradorso, espessura: e.espessura, torcao: e.torcao, eixoTorcao: eixoDaTorcao(e) };
  });
}

/** Seções 3D de uma metade (ou da deriva), pela tabela ou pelas estações tiradas das curvas. */
export function montarAsa(p: ParamAsa, guiada?: AsaGuiada): MontagemAsa {
  const estacoes = guiada?.estacoes ?? estacoesDaTabela(p);
  const avisos: string[] = [...(guiada?.avisos ?? [])];
  let lados = estacoes.map((e): LadosEstacao => {
    const g = engrossar(e.extradorso, e.intradorso, e.espessura / 100);
    const mult = (l: P2[]) => l.map(([x, y]): P2 => [x * e.corda, y * e.corda]);
    const ext = mult(g.ext), int = mult(g.int);
    return abrirFuga({ ext, int, fuga: aberturaFuga(ext, int) }, p.fugaMinima);
  });
  const fechadas = lados.filter((l) => l.fuga < FUGA_FECHADA).length;
  const aberta = fechadas < lados.length;
  if (aberta && fechadas) {
    lados = lados.map((l) => abrirFuga(l, FUGA_MISTA));
    avisos.push(`Há estações com o bordo de fuga aberto e outras com ele fechado: as fechadas foram abertas em ${mm(FUGA_MISTA)}.`);
  }
  // a incidência gira em torno do bordo de ataque da raiz, onde quer que as curvas o ponham
  const raiz = estacoes[0], girar = naPeca(p), lado = guiada?.lado ?? 1, base = naPeca({ incidencia: 0, vertical: p.vertical })(raiz.x, raiz.y, 0);
  const peca = (x: number, y: number, z: number): Vec3 => {
    const q = girar(x - raiz.x, y - raiz.y, lado * z);
    return [q[0] + base[0], q[1] + base[1], q[2] + base[2]];
  };
  const secoes = lados.map((l, i): SecaoAsa => {
    const { x: x0, y: y0, z, corda } = estacoes[i];
    const t = rad(estacoes[i].torcao), c = Math.cos(t), s = Math.sin(t), pivo = corda * (estacoes[i].eixoTorcao / 100);
    // nariz para cima com torção positiva, em torno do eixo da torção desta estação
    const noPlano = ([x, y]: P2): P2 => [x0 + pivo + (x - pivo) * c + y * s, y0 + y * c - (x - pivo) * s];
    if (!aberta) {
      // fuga fechada: os dois lados terminam no mesmo ponto
      const a = l.ext[l.ext.length - 1], b = l.int[l.int.length - 1];
      l.ext[l.ext.length - 1] = l.int[l.int.length - 1] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    const contorno = [...[...l.ext].reverse(), ...l.int.slice(1, aberta ? undefined : -1)];
    const x = cruzamento(contorno);
    if (x) throw new ErroAerofolio(`${guiada ? `A ${mm(z)} da raiz` : `Estação ${i + 1}`}: o perfil se cruza a ${Math.round((100 * x[0]) / corda)} % da corda. Aumente a espessura mínima do bordo de fuga ou troque o perfil.`);
    const po = polosDaSecao(l.ext, l.int);
    const p3 = (q: P2): Vec3 => peca(...noPlano(q), z);
    return {
      extradorso: l.ext.map(p3), intradorso: l.int.map(p3), polosExtradorso: po.ext.map(p3), polosIntradorso: po.int.map(p3),
      fuga: aberta ? l.fuga : 0, contorno: contorno.map(noPlano), z,
    };
  });
  return { secoes, estacoes, lado, nos: nosDaSecao(lados[0].ext.length), aberta, avisos };
}

/** Ponta arredondada: cada ponto do perfil da ponta faz meia volta do extradorso ao intradorso. */
export interface PontaRedonda {
  /** polos da superfície: 4 fileiras (extradorso → intradorso) nos nós da seção; pesos 1, 1/3, 1/3, 1 (meia elipse exata) */
  fileiras: Vec3[][];
  pesos: number[];
  /** ponto mais afastado do arco que fecha a fuga (mm, na peça) */
  meioDaFuga: Vec3;
  /** quanto a ponta avança na envergadura (mm) */
  avanco: number;
  volume: number;
}

export function pontaRedonda(m: MontagemAsa, p: Pick<ParamAsa, "vertical">): PontaRedonda {
  const s = m.secoes[m.secoes.length - 1], u = m.nos;
  // meia espessura em cada nó, na mesma base das duas curvas
  const h = s.extradorso.map((a, i) => Math.hypot(...a.map((v, k) => v - s.intradorso[i][k])) / 2);
  if (!m.aberta) h[h.length - 1] = 0;
  const polos = polosCubica(u, h, derivadas(u, h)).map((v) => Math.max(0, v));
  const k = p.vertical ? 1 : 2;
  const avancar = (q: Vec3, d: number) => q.map((v, i) => (i === k ? v + m.lado * d : v)) as Vec3;
  const fora = (l: Vec3[]) => l.map((q, i) => avancar(q, 2 * polos[i]));
  const f = h.length - 1, [a, b] = [s.extradorso[f], s.intradorso[f]];
  let volume = 0;
  for (let i = 1; i < h.length; i++) {
    const meio = (j: number) => s.extradorso[j].map((v, q) => (v + s.intradorso[j][q]) / 2);
    const [q, r] = [meio(i - 1), meio(i)];
    volume += (Math.PI / 6) * Math.hypot(...q.map((v, j) => r[j] - v)) * (h[i] ** 2 + h[i] * h[i - 1] + h[i - 1] ** 2);
  }
  return {
    fileiras: [s.polosExtradorso, fora(s.polosExtradorso), fora(s.polosIntradorso), s.polosIntradorso], pesos: [1, 1 / 3, 1 / 3, 1],
    meioDaFuga: avancar(a.map((v, i) => (v + b[i]) / 2) as Vec3, h[f]), avanco: Math.max(...h), volume,
  };
}

/** Motivo provável de o painel entre as seções `a` e `b` não dar um sólido; null = nada de errado na forma. */
export function motivoPainel(a: SecaoAsa, b: SecaoAsa): string | null {
  // corda como vetor da fuga ao ataque: a do meio do painel é a média das duas
  const corda = (s: SecaoAsa): P2 => {
    const f = s.contorno[0], n = s.contorno[s.extradorso.length - 1];
    return [n[0] - f[0], n[1] - f[1]];
  };
  const [ca, cb] = [corda(a), corda(b)];
  if (Math.hypot(ca[0] + cb[0], ca[1] + cb[1]) / 2 < 0.5 * Math.min(Math.hypot(...ca), Math.hypot(...cb))) {
    return "a torção muda demais entre as duas estações e achata o meio do painel; reduza a diferença ou ponha uma estação no meio";
  }
  for (const t of [0.25, 0.5, 0.75]) {
    const meio = a.contorno.map(([x, y], k): P2 => [x + (b.contorno[k][0] - x) * t, y + (b.contorno[k][1] - y) * t]);
    if (cruzamento(meio)) return "a seção do meio do painel se cruza; reduza a diferença de torção ou de perfil entre as duas estações, ou ponha uma estação no meio";
  }
  return null;
}

/** Volume (mm³) do painel regrado entre duas seções, pela fórmula do prismatoide (exata para retas entre os pontos). */
export function volumePainel(a: SecaoAsa, b: SecaoAsa): number {
  const meio = a.contorno.map(([x, y], k): P2 => [(x + b.contorno[k][0]) / 2, (y + b.contorno[k][1]) / 2]);
  const [A, M, B] = [a.contorno, meio, b.contorno].map((c) => Math.abs(areaComSinal(c)));
  return ((b.z - a.z) * (A + 4 * M + B)) / 6;
}

// ---------- valores calculados ----------

export interface ValoresAsa {
  /** mm², da meia asa e da asa inteira */
  areaMeia: number;
  area: number;
  /** mm, de ponta a ponta */
  envergadura: number;
  alongamento: number;
  /** corda média aerodinâmica (mm) */
  cordaMedia: number;
  /** 1/4 da corda média: x a partir do bordo de ataque da raiz, y e z na meia asa (mm, sem torção nem incidência) */
  quartoMedia: Vec3;
  /** corda da ponta ÷ corda da raiz */
  afilamento: number;
  /** enflechamento no 1/4 da corda, da raiz à ponta (°) */
  enflechamento: number;
  /** Reynolds na raiz, na corda média e na ponta (null sem condição de voo válida) */
  reynolds: { raiz: number; media: number; ponta: number } | null;
}

/** Valores ao vivo da asa inteira (a meia asa conta como metade dela), em projeção na planta. */
export const valoresAsa = (p: Pick<ParamAsa, "estacoes" | "modoEnflechamento" | "modoDiedro">, voo?: Omit<CondicaoVoo, "cordaMm">): ValoresAsa =>
  valoresDaPlanta(planta(p), voo);

/** O mesmo pela planta pronta (asa por curvas), onde quer que a raiz esteja. */
export function valoresDaPlanta(pl: PlantaEstacao[], voo?: Omit<CondicaoVoo, "cordaMm">): ValoresAsa {
  const n = pl.length - 1, o = pl[0];
  pl = pl.map((e) => ({ ...e, x: e.x - o.x, y: e.y - o.y, z: e.z - o.z }));
  let S = 0, c2 = 0;
  const q: Vec3 = [0, 0, 0];
  for (let i = 1; i <= n; i++) {
    const a = pl[i - 1], b = pl[i], d = b.z - a.z;
    S += (d * (a.corda + b.corda)) / 2;
    c2 += (d * (a.corda ** 2 + a.corda * b.corda + b.corda ** 2)) / 3;
    // ∫ c(z)·f(z) dz com c e f lineares no painel
    const pesada = (fa: number, fb: number) => (d * (2 * a.corda * fa + 2 * b.corda * fb + a.corda * fb + b.corda * fa)) / 6;
    q[0] += pesada(a.x + a.corda / 4, b.x + b.corda / 4);
    q[1] += pesada(a.y, b.y);
    q[2] += pesada(a.z, b.z);
  }
  const b = 2 * pl[n].z, media = c2 / S;
  const re = (cordaMm: number) => (voo ? numerosDeVoo({ ...voo, cordaMm })?.re : undefined);
  const res = [pl[0].corda, media, pl[n].corda].map(re);
  return {
    areaMeia: S, area: 2 * S, envergadura: b, alongamento: b ** 2 / (2 * S), cordaMedia: media,
    quartoMedia: [q[0] / S, q[1] / S, q[2] / S],
    afilamento: pl[n].corda / pl[0].corda,
    enflechamento: graus(Math.atan2(pl[n].x + pl[n].corda / 4 - pl[0].corda / 4, pl[n].z)),
    reynolds: res.every((r) => r !== undefined) ? { raiz: res[0]!, media: res[1]!, ponta: res[2]! } : null,
  };
}
