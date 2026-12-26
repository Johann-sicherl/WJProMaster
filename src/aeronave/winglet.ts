// Winglet: forma da lâmina sem kernel (docs/funcional/aeronave.md §3.2 e §6). As seções ficam sempre
// perpendiculares ao caminho da envergadura, então a espessura não afina quando a lâmina levanta (a Asa corta em
// planos paralelos à raiz e a 85° sobraria menos de 1 mm).
// Caminho: sai da ponta da asa, faz um arco de raio `raio` até a inclinação e segue reto. O contorno (corda, 1/4 da
// corda, torção e perfil) muda em linha reta pelo comprimento do caminho: a parte reta é a superfície regrada da
// Asa; na curva, cada polo do perfil vira uma spline cúbica C² em volta do arco, com tangentes exatas nas pontas.
// Contas no plano da asa (x corda, y altura, z envergadura), antes da incidência; os polos saem no sistema da peça.

import { EIXO_TORCAO, mm, montarAsa, motivoPainel, naPeca, type AsaGuiada, type EstacaoPronta, type MontagemAsa, type SecaoAsa } from "../aerofolios/asa";
import { areaComSinal, ErroAerofolio, type P2 } from "../aerofolios/curva";
import type { ParamAsa, Vec3 } from "../model";
import type { FormaWinglet, Winglet } from "./tipos";

const rad = (g: number) => (g * Math.PI) / 180;

export const INCLINACAO_MIN = -90;
export const INCLINACAO_MAX = 120;
/** abaixo disto (°) a lâmina continua a asa em linha reta, sem curva */
const RETO = 1;
/** maior trecho de arco entre dois nós da curva (°) */
const PASSO_CURVA = 7.5;

/** Campos do winglet que cada forma usa (o painel esconde os outros). */
export const CAMPOS_WINGLET: Record<FormaWinglet, (keyof Winglet)[]> = {
  vertical: ["altura", "raio", "enflechamento", "cordaPonta", "torcao", "perfil"],
  inclinado: ["altura", "inclinacao", "raio", "enflechamento", "cordaPonta", "torcao", "perfil"],
  curvo: ["altura", "inclinacao", "enflechamento", "cordaPonta", "torcao", "perfil"],
  paraBaixo: ["altura", "inclinacao", "raio", "enflechamento", "cordaPonta", "torcao", "perfil"],
  duplo: ["altura", "inclinacao", "raio", "enflechamento", "cordaPonta", "torcao", "perfil", "baixo"],
  placa: ["altura", "espessura"],
  pontaEnflechada: ["altura", "inclinacao", "raio", "enflechamento", "cordaPonta", "torcao", "perfil"],
  pontaCurvada: [],
  penas: ["altura", "inclinacao", "enflechamento", "cordaPonta", "torcao", "perfil", "baixo"],
  anel: ["altura", "cordaPonta", "torcao", "perfil"],
};

const NOME_FORMA: Record<FormaWinglet, string> = {
  vertical: "vertical", inclinado: "inclinado", curvo: "curvo", paraBaixo: "para baixo", duplo: "duplo", placa: "placa de ponta",
  pontaEnflechada: "ponta enflechada", pontaCurvada: "ponta curvada", penas: "penas", anel: "anel",
};

/** Um trecho do caminho; cada lado do perfil é uma superfície só. */
export interface TrechoWinglet {
  nome: "curva" | "lamina";
  /** grau na direção do caminho: 1 = regrada, 3 = spline cúbica */
  grau: 1 | 3;
  /** nós no caminho, em mm desde a ponta da asa (simples; pontas com multiplicidade grau + 1) */
  nosV: number[];
  /** polos no sistema da peça: [fileira do caminho][polo do perfil, do ataque à fuga] */
  extradorso: Vec3[][];
  intradorso: Vec3[][];
  /** mm³, pela integral das seções */
  volume: number;
}

/** Uma lâmina: do lado de fora da ponta da asa até a tampa. */
export interface LaminaWinglet {
  /** nos rótulos: "do winglet", "da pena 1 do winglet"… */
  rotulo: string;
  /** bordo de fuga aberto (3 arestas) ou fechado (2) */
  aberta: boolean;
  /** raiz dentro da asa: vira sólido próprio, unido por booleana */
  enterrada: boolean;
  /** prefixo dos nomes das faces */
  nome: string;
  trechos: TrechoWinglet[];
  volume: number;
}

export interface MontagemWinglet {
  /** a costurada na ponta (se houver) vem primeiro */
  laminas: LaminaWinglet[];
  /** mm³ que cada lado ganha: Σ(lâmina − parte enterrada) */
  volume: number;
  /** nós na direção do perfil */
  nos: number[];
  /** chapa da placa de ponta: contorno na ponta e do lado de fora */
  placa?: { dentro: Vec3[]; fora: Vec3[] };
  avisos: string[];
}

const falha = (motivo: string) => new ErroAerofolio(motivo);

/** Inclinação final (° com sinal) da forma escolhida. */
export function inclinacaoFinal(w: Pick<Winglet, "forma" | "inclinacao">): number {
  if (w.forma === "vertical") return 90;
  return w.forma === "paraBaixo" ? -Math.abs(w.inclinacao) : w.inclinacao;
}

/** Confere os números e a forma; devolve o motivo em português ou null. */
export function conferirWinglet(p: Pick<ParamAsa, "perfis" | "ponta">, w: Winglet): string | null {
  if (!["vertical", "inclinado", "curvo", "paraBaixo", "pontaEnflechada", "duplo", "placa", "penas", "anel"].includes(w.forma)) return `a forma "${NOME_FORMA[w.forma] ?? w.forma}" ainda não está disponível`;
  const usa = (c: keyof Winglet) => CAMPOS_WINGLET[w.forma].includes(c);
  if (!(["altura", "cordaPonta", "enflechamento", "torcao", "raio", "inclinacao"] as const).every((c) => !usa(c) || Number.isFinite(w[c]))) return "há um campo sem número";
  if (p.ponta !== "reta") return "ele precisa da ponta reta na asa; troque a ponta arredondada por reta";
  if (!(w.altura > 0)) return "a altura precisa ser maior que 0";
  if (w.forma === "placa") return (w.espessura ?? ESPESSURA_PLACA) > 0 ? null : "a espessura da placa precisa ser maior que 0";
  if (!(w.cordaPonta > 0)) return "a corda da ponta precisa ser maior que 0";
  if (usa("enflechamento") && Math.abs(w.enflechamento) > 75) return "o enflechamento precisa ficar entre −75° e 75°";
  if (Math.abs(w.torcao) > 45) return "a torção precisa ficar entre −45° e 45°";
  if (w.forma === "duplo" && !(w.baixo && w.baixo.altura > 0 && Math.abs(w.baixo.inclinacao) <= 90)) return "a lâmina de baixo precisa de altura maior que 0 e inclinação entre 0° e 90°";
  const leque = w.forma === "penas" ? (w.baixo?.inclinacao ?? 0) : 0;
  if (!(leque >= INCLINACAO_MIN && leque <= INCLINACAO_MAX)) return "a inclinação da última pena precisa ficar entre −90° e 120°";
  const phi = usa("inclinacao") ? inclinacaoFinal(w) : 0;
  if (phi < INCLINACAO_MIN || phi > INCLINACAO_MAX) return `a inclinação precisa ficar entre ${INCLINACAO_MIN}° e ${INCLINACAO_MAX}°`.replace("-", "−");
  if (!p.perfis.some((x) => x.id === w.perfil)) return "o perfil escolhido não está mais na asa";
  return null;
}

/** Polos da spline cúbica C² em nós igualmente espaçados `h`, com as derivadas das pontas dadas. */
export function polosUniformes(v: number[], h: number, d0: number, d1: number): number[] {
  const n = v.length - 1, m = [d0], c = [0];
  for (let i = 1; i < n; i++) {
    const w = 4 - c[i - 1];
    c[i] = 1 / w;
    m[i] = ((3 * (v[i + 1] - v[i - 1])) / h - m[i - 1]) / w;
  }
  m[n] = d1;
  for (let i = n - 1; i > 0; i--) m[i] -= c[i] * m[i + 1];
  // polo do nó interno i = forma polar em (i − 1, i, i + 1) = valor − h²·curvatura/6
  const meio = v.slice(1, n).map((x, k) => x - (3 * (v[k + 2] - x) - h * (2 * m[k + 1] + m[k + 2])) / 3);
  return [v[0], v[0] + (h * d0) / 3, ...meio, v[n] - (h * d1) / 3, v[n]];
}

/** Área e momento (∫y dA) do contorno, para o volume pelo caminho curvo. */
function areaMomento(c: P2[]): { A: number; M: number } {
  let M = 0;
  c.forEach(([x, y], i) => {
    const [X, Y] = c[(i + 1) % c.length];
    M += ((x * Y - X * y) * (y + Y)) / 6;
  });
  const A = areaComSinal(c);
  return A < 0 ? { A: -A, M: -M } : { A, M };
}

/** Contorno a uma fração do caminho entre a ponta da asa e a ponta da lâmina. */
const entre = (a: P2[], b: P2[], t: number) => a.map(([x, y], i): P2 => [x + (b[i][0] - x) * t, y + (b[i][1] - y) * t]);

/** Lâminas do winglet no lado desenhado da asa. Lança `ErroAerofolio` com o motivo (sem "winglet:" na frente). */
export function montarWinglet(p: ParamAsa, w: Winglet, guiada?: AsaGuiada): MontagemWinglet {
  const erro = conferirWinglet(p, w);
  if (erro) throw falha(erro);
  const asa = montarAsa(p, guiada), ultima = asa.estacoes[asa.estacoes.length - 1];
  if (w.forma === "placa") return montarPlaca(p, w, asa);
  if (w.forma === "penas" || w.forma === "anel") return somarEnterradas(p, w, asa, { laminas: [], volume: 0, nos: asa.nos, avisos: [] });
  const perfil = p.perfis.find((x) => x.id === w.perfil)!;

  const graus = inclinacaoFinal(w), sinal = graus < 0 ? -1 : 1, phi = Math.abs(graus) < RETO ? 0 : rad(Math.abs(graus));
  // canto vivo → começo e fim do arco: raio · tan(φ/2) de cada lado
  const canto = Math.tan(phi / 2);
  const semReta = w.forma === "curvo" && phi > 0;
  const R = semReta ? w.altura / canto : w.raio;
  const arco = R * phi, reta = semReta ? 0 : phi ? w.altura - R * canto : w.altura;
  // `raio` pequeno demais tem recusa própria, com o mínimo; aqui só a altura que não cabe a curva
  if (phi && reta < 0) {
    throw falha(`com raio de ${mm(R)}, a curva até ${Math.abs(graus).toLocaleString("pt-BR")}° já passa da altura de ${mm(w.altura)}; use raio até ${mm(Math.floor((10 * w.altura) / canto) / 10)}, altura maior ou a forma curvo`);
  }
  const L = (phi ? arco : 0) + reta;

  // a ponta da lâmina entra como mais uma estação da asa: mesma fuga mínima, mesmos nós, mesma recusa de perfil
  const ponta: EstacaoPronta = {
    x: ultima.x + ultima.corda / 4 + L * Math.tan(rad(w.enflechamento)) - w.cordaPonta / 4, y: ultima.y, z: ultima.z + 1, corda: w.cordaPonta,
    nome: "winglet", extradorso: perfil.extradorso, intradorso: perfil.intradorso, espessura: 100, torcao: w.torcao, eixoTorcao: EIXO_TORCAO,
  };
  const plano = montarAsa({ ...p, incidencia: 0, vertical: false }, { estacoes: [...asa.estacoes, ponta], lado: 1, desvio: 0, limite: null, avisos: guiada?.avisos ?? [] });
  if (plano.aberta !== asa.aberta) throw falha("o bordo de fuga da asa é fechado e o do perfil do winglet é aberto; ponha a espessura mínima do bordo de fuga da asa maior que 0");
  const n = asa.secoes.length, [a, b] = [plano.secoes[n - 1], plano.secoes[n]];
  const torta = motivoPainel(a, b);
  if (torta) throw falha(torta.replace("entre as duas estações", "entre a ponta da asa e a do winglet").replace(/,? ou ponha uma estação no meio/, ""));

  const y0 = ultima.y;
  if (phi) {
    // alcance do perfil para o lado de dentro da curva, e nunca menos que a meia espessura
    const alcance = (r: number) => {
      const fim = entre(a.contorno, b.contorno, Math.min(1, (r * phi) / L));
      return Math.max(...[a.contorno, fim].flatMap((c) => [meiaEspessura(c), ...c.map(([, y]) => sinal * (y - y0))]));
    };
    if (!(R > alcance(R))) {
      let min = alcance(0);
      for (let i = 0; i < 20; i++) min = Math.max(min, alcance(min));
      throw falha(`o raio de ${mm(R)} é menor que a meia espessura do perfil e a curva se cruza por dentro; o mínimo aqui é ${mm(Math.floor(10 * min + 1) / 10)}${semReta ? " (na forma curvo, aumente a altura)" : ""}`);
    }
  }
  encosta(p, plano.secoes.slice(0, n), a, b, { phi, sinal, R, L, y0 });

  const trechos = gerarTrechos(a, b, { phi, sinal, R, L, y0, z0: a.z }, paraPeca(p, asa)), volume = trechos.reduce((s, t) => s + t.volume, 0);
  const m: MontagemWinglet = {
    laminas: [{ nome: "winglet", rotulo: "do winglet", aberta: plano.aberta, enterrada: false, trechos, volume }], volume,
    nos: plano.nos, avisos: plano.avisos.filter((x) => !asa.avisos.includes(x)),
  };
  return w.forma === "duplo" ? somarEnterradas(p, w, asa, m, { a, b, c: { phi, sinal, R, L, y0, z0: a.z } }) : m;
}

type CaminhoL = Caminho & { L: number };

/** Do plano da asa para a peça, como em `montarAsa`. */
function paraPeca(p: ParamAsa, asa: MontagemAsa) {
  const raiz = asa.estacoes[0], girar = naPeca(p), base = naPeca({ incidencia: 0, vertical: p.vertical })(raiz.x, raiz.y, 0);
  return (x: number, y: number, z: number): Vec3 => {
    const q = girar(x - raiz.x, y - raiz.y, asa.lado * z);
    return [q[0] + base[0], q[1] + base[1], q[2] + base[2]];
  };
}

/** Superfícies e volume de uma lâmina entre as seções `a` e `b` (R = 0: reta desde a raiz). */
function gerarTrechos(a: SecaoAsa, b: SecaoAsa, c: CaminhoL, peca: ReturnType<typeof paraPeca>): TrechoWinglet[] {
  const { phi, sinal, R, y0, L } = c, arco = R * phi, reta = L - arco;
  const linear = (l: "polosExtradorso" | "polosIntradorso", i: number, t: number): P2 => {
    const [q, r] = [a[l][i], b[l][i]];
    return [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
  };
  const lugar = (q: P2, s: number): [number, number, number] => noCaminho(q, s, c);
  const nu = a.polosExtradorso.length;
  const trechos: TrechoWinglet[] = [];

  if (arco) {
    const k = Math.max(2, Math.ceil((phi * 180) / Math.PI / PASSO_CURVA)), h = arco / k;
    const nosV = Array.from({ length: k + 1 }, (_, i) => h * i);
    const lado = (l: "polosExtradorso" | "polosIntradorso") => {
      const colunas = Array.from({ length: nu }, (_, i) => {
        const pos = nosV.map((s) => lugar(linear(l, i, s / L), s));
        const [q, r] = [linear(l, i, 0), linear(l, i, 1)], dx = (r[0] - q[0]) / L, dn = (r[1] - q[1]) / L;
        // d/ds de (η − R)·n + centro: variação do perfil na normal mais o avanço no caminho
        const der = (s: number) => {
          const t = s / R, av = 1 - (sinal * (linear(l, i, s / L)[1] - y0)) / R;
          return [dx, dn * Math.cos(t) + sinal * av * Math.sin(t), -sinal * dn * Math.sin(t) + av * Math.cos(t)];
        };
        const [d0, d1] = [der(0), der(arco)];
        return [0, 1, 2].map((e) => polosUniformes(pos.map((v) => v[e]), h, d0[e], d1[e]));
      });
      return Array.from({ length: k + 3 }, (_, v) => colunas.map((c) => peca(c[0][v], c[1][v], c[2][v])));
    };
    const fatia = (s: number) => {
      const k = entre(a.contorno, b.contorno, s / L).map(([x, y]): P2 => [x, y - y0]), { A, M } = areaMomento(k);
      return A - (sinal * M) / R;
    };
    // área é grau 2 e momento grau 3 no caminho: Simpson é exato
    trechos.push({ nome: "curva", grau: 3, nosV, extradorso: lado("polosExtradorso"), intradorso: lado("polosIntradorso"), volume: (arco * (fatia(0) + 4 * fatia(arco / 2) + fatia(arco))) / 6 });
  }
  if (reta > 1e-6) {
    const nosV = [L - reta, L];
    const lado = (l: "polosExtradorso" | "polosIntradorso") => nosV.map((s) => Array.from({ length: nu }, (_, i) => peca(...lugar(linear(l, i, s / L), s))));
    const area = (s: number) => Math.abs(areaComSinal(entre(a.contorno, b.contorno, s / L)));
    trechos.push({ nome: "lamina", grau: 1, nosV, extradorso: lado("polosExtradorso"), intradorso: lado("polosIntradorso"), volume: (reta * (area(L - reta) + 4 * area(L - reta / 2) + area(L))) / 6 });
  }
  return trechos;
}

// ---------- lâminas com a raiz dentro da asa (duplo, penas e anel) ----------

/** espessura da chapa quando o campo vem vazio (mm) */
export const ESPESSURA_PLACA = 2;
const ANEL = 330;
type Faixa = [number, number] | null;
type Fatia = { a: SecaoAsa; b: SecaoAsa; c: CaminhoL };

/** Menor e maior altura do contorno em cada abscissa de `xs` (crescente). */
function colunas(c: P2[], xs: number[]): Faixa[] {
  const r: Faixa[] = xs.map(() => null);
  c.forEach(([x, y], i) => {
    const [X, Y] = c[(i + 1) % c.length], [e, d] = x < X ? [x, X] : [X, x];
    let k = 0;
    for (let f = xs.length; k < f;) { const q = (k + f) >> 1; if (xs[q] < e) k = q + 1; else f = q; }
    for (; k < xs.length && xs[k] <= d; k++) {
      const v = X === x ? y : y + ((Y - y) * (xs[k] - x)) / (X - x), q = r[k];
      r[k] = q ? [Math.min(q[0], v), Math.max(q[1], v)] : [v, v];
    }
  });
  return r;
}

/** Contorno da asa a `z` da raiz (reto entre as estações); null = fora dela. */
function contornoDaAsa({ secoes }: MontagemAsa, z: number): P2[] | null {
  const k = secoes.findIndex((x) => x.z >= z);
  if (k < 1) return null;
  const [e, d] = [secoes[k - 1], secoes[k]];
  return entre(e.contorno, d.contorno, (z - e.z) / (d.z - e.z));
}

/** Alturas que o caminho pode ter para a tampa enterrada ficar toda dentro da asa. `z` = posição do caminho. */
function encaixe(asa: MontagemAsa, c: P2[], y0: number, cos: number, sen: number, z: number): [number, number] {
  let A = -Infinity, B = Infinity;
  for (const [x, y] of c) {
    const k = contornoDaAsa(asa, z - (y - y0) * sen), f = k && colunas(k, [x])[0];
    if (!f) return [1, -1];
    A = Math.max(A, f[0] - (y - y0) * cos);
    B = Math.min(B, f[1] - (y - y0) * cos);
  }
  return [A, B];
}
/** folga mínima entre a tampa enterrada e a pele da asa (mm) */
const FOLGA = 0.05;

/** Volume da lâmina dentro da asa e das lâminas anteriores, por fatias de corda constante. */
function volumeEnterrado(asa: MontagemAsa, l: Fatia, outras: Fatia[]): number {
  const lx = [...l.a.contorno, ...l.b.contorno].map((q) => q[0]), x0 = Math.min(...lx), dx = (Math.max(...lx) - x0) / 160;
  const xs = Array.from({ length: 160 }, (_, i) => x0 + dx * (i + 0.5)), n = Math.min(800, Math.ceil(l.c.L / 0.25)), ds = l.c.L / n;
  type Q = [number, number];
  const lados = (f: Fatia, s: number) => colunas(entre(f.a.contorno, f.b.contorno, s / f.c.L), xs).map((v) => v && v.map((y): Q => noCaminho([0, y], s, f.c).slice(1) as Q));
  const zp = asa.secoes[asa.secoes.length - 1].z, zr = Math.max(asa.secoes[0].z + 1e-6, zp - l.c.L);
  const daAsa = Array.from({ length: 61 }, (_, i) => zp - (zp - zr) * (i / 60) ** 2).map((z) => colunas(contornoDaAsa(asa, z)!, xs).map((v) => v && v.map((y): Q => [y, z])));
  const pilhas = [daAsa, ...outras.map((f) => Array.from({ length: 81 }, (_, i) => lados(f, (f.c.L * i) / 80)))];
  const quads = xs.map((_, k) => pilhas.flatMap((p) => p.slice(1).flatMap((v, i) => (v[k] && p[i][k] ? [[p[i][k]![0], p[i][k]![1], v[k]![1], v[k]![0]]] : []))));
  let V = 0;
  for (let i = 0; i < n; i++) {
    const s = ds * (i + 0.5);
    lados(l, s).forEach((v, k) => {
      if (!v) return;
      const [P, D] = [v[0], v[1]], d: Q = [D[0] - P[0], D[1] - P[1]], esp = Math.hypot(...d), cob: Q[] = [];
      for (const q of quads[k]) {
        const g = Math.sign(areaComSinal(q)) || 1;
        let e = 0, f = 1;
        for (let j = 0; j < 4 && e < f; j++) {
          const [a, b] = [q[j], q[(j + 1) % 4]], nx = -g * (b[1] - a[1]), ny = g * (b[0] - a[0]);
          const h = nx * (P[0] - a[0]) + ny * (P[1] - a[1]), w = nx * d[0] + ny * d[1];
          if (Math.abs(w) < 1e-12) { if (h < 0) f = -1; } else if (w > 0) e = Math.max(e, -h / w); else f = Math.min(f, -h / w);
        }
        if (e < f) cob.push([e, f]);
      }
      let fim = 0;
      for (const [e, f] of cob.sort((a, b) => a[0] - b[0])) if (f > fim) { V += (f - Math.max(e, fim)) * esp * dx * ds; fim = f; }
    });
  }
  return V;
}

function somarEnterradas(p: ParamAsa, w: Winglet, asa: MontagemAsa, m: MontagemWinglet, cima?: Fatia): MontagemWinglet {
  const u = asa.estacoes[asa.estacoes.length - 1], tip = asa.secoes[asa.secoes.length - 1], perfil = p.perfis.find((x) => x.id === w.perfil)!;
  const { extradorso, intradorso } = perfil, folga = Math.max(0.5, 0.02 * u.corda), peca = paraPeca(p, asa), feitas = cima ? [cima] : [];
  const est = (x: number, y: number, z: number, corda: number, torcao: number): EstacaoPronta => ({ x, y, z, corda, nome: "winglet", extradorso, intradorso, espessura: 100, torcao, eixoTorcao: EIXO_TORCAO });
  const plano = (estacoes: EstacaoPronta[]) => montarAsa({ ...p, incidencia: 0, vertical: false }, { estacoes, lado: 1, desvio: 0, limite: null, avisos: [] });
  const somar = (nome: string, rotulo: string, a: SecaoAsa, b: SecaoAsa, c: CaminhoL, aberta: boolean) => {
    const torta = motivoPainel(a, b);
    if (torta) throw falha("a torção ou o perfil muda demais entre a raiz e a ponta da lâmina; reduza a torção");
    const trechos = gerarTrechos(a, b, c, peca), volume = trechos.reduce((s, t) => s + t.volume, 0), f = { a, b, c };
    m.volume += volume - volumeEnterrado(asa, f, feitas);
    feitas.push(f);
    m.laminas.push({ nome, rotulo, aberta, enterrada: true, trechos, volume });
  };
  const reta = (nome: string, rotulo: string, f0: number, fr: number, graus: number, altura: number, quem: string) => {
    const phi = rad(Math.abs(graus)), cos = Math.cos(phi), sen = Math.sin(rad(graus)), corda = fr * u.corda, x = u.x + f0 * u.corda;
    // raiz alinhada com a linha média da ponta, na parte que a inclinação deixa ver
    const [e, d] = colunas(tip.contorno, [x, x + corda]);
    const incl = e && d ? (d[0] + d[1] - e[0] - e[1]) / 2 / corda : 0;
    const raiz = est(x, 0, 0, corda, (-Math.atan(incl * cos) * 180) / Math.PI);
    const c0 = plano([raiz, { ...raiz, z: 1 }]).secoes[0].contorno, fundo = Math.max(...c0.map(([, y]) => -y * sen)) + folga, z0 = u.z - fundo;
    const [A, B] = encaixe(asa, c0, 0, cos, sen, z0);
    if (B - A < 2 * FOLGA) throw falha(`a raiz ${quem} não cabe dentro da ponta da asa${B - A > -2 || A !== 1 ? ` (faltam ${mm(Math.ceil(10 * (2 * FOLGA + A - B)) / 10)} de espessura)` : ""}; use na asa um perfil mais grosso ou menos torção na ponta, ou um perfil mais fino no winglet`);
    const y0 = (A + B) / 2, L = altura + (u.y - y0) * sen + fundo * cos;
    const s = plano([{ ...raiz, y: y0 }, est(x + corda / 4 + L * Math.tan(rad(w.enflechamento)) - (fr * w.cordaPonta) / 4, y0, 1, fr * w.cordaPonta, w.torcao)]);
    somar(nome, rotulo, s.secoes[0], s.secoes[1], { phi, sinal: graus < 0 ? -1 : 1, R: 0, y0, z0, L }, s.aberta);
  };
  if (w.forma === "duplo") reta("wingletBaixo", "da lâmina de baixo do winglet", 0.08, 0.8, -Math.abs(w.baixo!.inclinacao), w.baixo!.altura, "da lâmina de baixo");
  if (w.forma === "penas") {
    const fim = w.baixo?.inclinacao ?? 0;
    [0.04, 0.36, 0.68].forEach((f, i) => reta(`wingletPena${i + 1}`, `da pena ${i + 1} do winglet`, f, 0.28, w.inclinacao + ((fim - w.inclinacao) * i) / 2, w.altura, `da pena ${i + 1}`));
  }
  if (w.forma === "anel") {
    const R = w.altura / 2, phi = rad(ANEL), cos = Math.cos(phi), sen = Math.sin(phi), y0 = u.y, yE = y0 + R * (1 - cos), zE = u.z + R * sen;
    const tentar = (corda: number) => {
      const s = plano([u, est(u.x + u.corda / 4 - corda / 4, y0, u.z + 1, corda, w.torcao)]), b = s.secoes[1].contorno;
      let r = (yE - y0) / -sen, faixa: [number, number] = [1, -1];
      for (let i = 0; i < 4; i++) {
        faixa = encaixe(asa, b, y0, cos, sen, zE + r * cos);
        if (faixa[1] - faixa[0] < 2 * FOLGA) return { s, r: -1 };
        r = (yE - (faixa[0] + faixa[1]) / 2) / -sen;
      }
      return { s, r };
    };
    const minimo = 2 * Math.max(...[tip.contorno, plano([u, est(u.x, y0, u.z + 1, w.cordaPonta, w.torcao)]).secoes[1].contorno].flatMap((c) => [meiaEspessura(c), ...c.map(([, y]) => y - y0)]));
    // a volta fecha a 0,27·R da ponta: o fim precisa de lugar para a meia espessura inclinada
    if (!(w.altura > 1.3 * minimo)) throw falha(`o anel de ${mm(w.altura)} é pequeno demais para a espessura do perfil; o mínimo aqui é ${mm(Math.floor(13 * minimo + 1) / 10)}`);
    const vao = u.z - asa.secoes[0].z - minimo;
    if (!(R < vao)) throw falha(`o anel passa da raiz da asa; a altura máxima aqui é ${mm(Math.floor(2 * vao))}`);
    const t = tentar(w.cordaPonta);
    if (t.r <= 0) {
      let k = 0.95;
      while (k > 0.05 && tentar(k * w.cordaPonta).r <= 0) k -= 0.05;
      throw falha(`o fim do anel não cabe dentro da ponta da asa; ${k > 0.05 ? `use corda da ponta até ${mm(Math.floor(k * w.cordaPonta))}` : "reduza a torção da ponta da asa ou use um perfil mais fino no winglet"}`);
    }
    if (t.s.aberta !== asa.aberta) throw falha("o bordo de fuga da asa é fechado e o do perfil do winglet é aberto; ponha a espessura mínima do bordo de fuga da asa maior que 0");
    somar("wingletAnel", "do anel do winglet", t.s.secoes[0], t.s.secoes[1], { phi, sinal: 1, R, y0, z0: u.z, L: R * phi + t.r }, t.s.aberta);
  }
  return m;
}

/** Chapa encostada na ponta: 10 lados, com margem em volta do perfil. */
function montarPlaca(p: ParamAsa, w: Winglet, asa: MontagemAsa): MontagemWinglet {
  const s = asa.secoes[asa.secoes.length - 1], xs = s.contorno.map((q) => q[0]), ys = s.contorno.map((q) => q[1]), corda = asa.estacoes[asa.estacoes.length - 1].corda;
  const margem = Math.max(3, 0.05 * corda), x0 = Math.min(...xs) - margem, C = Math.max(...xs) + margem - x0, yc = (Math.min(...ys) + Math.max(...ys)) / 2;
  const meio: P2[] = [[0, 0.3], [0.06, 0.7], [0.18, 1], [0.85, 1], [1, 0.6]];
  const alto = (x: number) => { const i = Math.max(1, meio.findIndex((q) => q[0] >= x)), [a, b] = [meio[i - 1], meio[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
  const minimo = 2 * Math.max(...s.contorno.map(([x, y]) => (Math.abs(y - yc) + 1) / alto((x - x0) / C)));
  if (w.altura < minimo) throw falha(`a placa de ${mm(w.altura)} não cobre a ponta da asa; a altura mínima aqui é ${mm(Math.ceil(10 * minimo) / 10)}`);
  const pts = [...meio, ...[...meio].reverse().map(([x, y]): P2 => [x, -y])].map(([x, y]): P2 => [x0 + x * C, yc + (y * w.altura) / 2]);
  const peca = paraPeca(p, asa), e = w.espessura ?? ESPESSURA_PLACA, em = (z: number) => pts.map(([x, y]) => peca(x, y, z));
  return { laminas: [], volume: Math.abs(areaComSinal(pts)) * e, nos: asa.nos, placa: { dentro: em(s.z), fora: em(s.z + e) }, avisos: [] };
}

interface Caminho { phi: number; sinal: number; R: number; y0: number; z0: number }

/** Ponto do perfil (x, y do plano da ponta) levado à distância `s` no caminho. */
function noCaminho([x, y]: P2, s: number, { phi, sinal, R, y0, z0 }: Caminho): [number, number, number] {
  const eta = y - y0;
  if (!phi) return [x, y, z0 + s];
  const t = R ? Math.min(phi, s / R) : phi, resto = s - t * R, c = Math.cos(t), n = Math.sin(t);
  return [x, y0 + sinal * R * (1 - c) + eta * c + sinal * resto * n, z0 + R * n - sinal * eta * n + resto * c];
}

/** Meia espessura do contorno, medida perpendicular à corda. */
function meiaEspessura(c: P2[]): number {
  // contorno: fuga → ataque pelo extradorso, depois ataque → fuga pelo intradorso
  const i = c.reduce((m, _, k) => (Math.hypot(c[k][0] - c[0][0], c[k][1] - c[0][1]) > Math.hypot(c[m][0] - c[0][0], c[m][1] - c[0][1]) ? k : m), 0);
  const dx = c[i][0] - c[0][0], dy = c[i][1] - c[0][1], l = Math.hypot(dx, dy);
  let e = 0;
  for (let k = 0; k <= i && i + k < c.length; k++) e = Math.max(e, Math.abs((c[i - k][0] - c[i + k][0]) * dy - (c[i - k][1] - c[i + k][1]) * dx) / l);
  return e / 2;
}

/** Recusa a lâmina que volta e encosta na asa ou na lâmina do outro lado (vista de frente). */
function encosta(p: Pick<ParamAsa, "inteira">, secoes: SecaoAsa[], a: SecaoAsa, b: SecaoAsa, c: Omit<Caminho, "z0"> & { L: number }) {
  if (!c.phi) return;
  const caminho = { ...c, z0: a.z };
  const faixa = (s: SecaoAsa) => Math.max(...s.contorno.map(([, y]) => c.sinal * y));
  for (let i = 0; i <= 40; i++) {
    const s = (c.L * i) / 40;
    for (const q of entre(a.contorno, b.contorno, i / 40)) {
      const [, y, z] = noCaminho(q, s, caminho);
      if (p.inteira && z <= secoes[0].z) throw falha("a lâmina passa do meio da asa e encontra a do outro lado; reduza a altura ou a inclinação");
      const k = secoes.findIndex((x) => x.z > z + 1e-9);
      if (k < 1) continue;
      const [e, d] = [secoes[k - 1], secoes[k]], t = (z - e.z) / (d.z - e.z);
      if (c.sinal * y <= faixa(e) * (1 - t) + faixa(d) * t) throw falha("a lâmina volta e encosta na própria asa por causa do diedro da ponta; reduza a inclinação ou aumente o raio");
    }
  }
}
