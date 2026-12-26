// Winglet: forma da lâmina sem kernel (docs/funcional/aeronave.md §3.2 e §6). As seções ficam sempre
// perpendiculares ao caminho da envergadura, então a espessura não afina quando a lâmina levanta (a Asa corta em
// planos paralelos à raiz e a 85° sobraria menos de 1 mm).
// Caminho: sai da ponta da asa, faz um arco de raio `raio` até a inclinação e segue reto. O contorno (corda, 1/4 da
// corda, torção e perfil) muda em linha reta pelo comprimento do caminho: a parte reta é a superfície regrada da
// Asa; na curva, cada polo do perfil vira uma spline cúbica C² em volta do arco, com tangentes exatas nas pontas.
// Contas no plano da asa (x corda, y altura, z envergadura), antes da incidência; os polos saem no sistema da peça.

import { EIXO_TORCAO, mm, montarAsa, motivoPainel, naPeca, type AsaGuiada, type EstacaoPronta, type SecaoAsa } from "../aerofolios/asa";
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
  /** prefixo dos nomes das faces */
  nome: string;
  trechos: TrechoWinglet[];
  volume: number;
}

export interface MontagemWinglet {
  /** hoje uma só; duplo, penas e anel somam outras */
  laminas: LaminaWinglet[];
  /** mm³ que cada lado ganha: Σ(lâmina − parte enterrada) */
  volume: number;
  /** nós na direção do perfil */
  nos: number[];
  aberta: boolean;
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
  if (!["vertical", "inclinado", "curvo", "paraBaixo", "pontaEnflechada"].includes(w.forma)) return `a forma "${NOME_FORMA[w.forma] ?? w.forma}" ainda não está disponível`;
  const usa = (c: keyof Winglet) => CAMPOS_WINGLET[w.forma].includes(c);
  if (![w.altura, w.cordaPonta, w.enflechamento, w.torcao, ...(usa("raio") ? [w.raio] : []), ...(usa("inclinacao") ? [w.inclinacao] : [])].every(Number.isFinite)) return "há um campo sem número";
  if (p.ponta !== "reta") return "ele precisa da ponta reta na asa; troque a ponta arredondada por reta";
  if (!(w.altura > 0)) return "a altura precisa ser maior que 0";
  if (!(w.cordaPonta > 0)) return "a corda da ponta precisa ser maior que 0";
  if (Math.abs(w.enflechamento) > 75) return "o enflechamento precisa ficar entre −75° e 75°";
  if (Math.abs(w.torcao) > 45) return "a torção precisa ficar entre −45° e 45°";
  const phi = inclinacaoFinal(w);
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

  // do plano da asa para a peça, como em `montarAsa`
  const raiz = asa.estacoes[0], girar = naPeca(p), base = naPeca({ incidencia: 0, vertical: p.vertical })(raiz.x, raiz.y, 0);
  const peca = (x: number, y: number, z: number): Vec3 => {
    const q = girar(x - raiz.x, y - raiz.y, asa.lado * z);
    return [q[0] + base[0], q[1] + base[1], q[2] + base[2]];
  };
  const linear = (l: "polosExtradorso" | "polosIntradorso", i: number, t: number): P2 => {
    const [q, r] = [a[l][i], b[l][i]];
    return [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
  };
  const lugar = (q: P2, s: number): [number, number, number] => noCaminho(q, s, { phi, sinal, R, y0, z0: a.z });
  const nu = a.polosExtradorso.length;
  const trechos: TrechoWinglet[] = [];

  if (phi) {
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
      const c = entre(a.contorno, b.contorno, s / L).map(([x, y]): P2 => [x, y - y0]), { A, M } = areaMomento(c);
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
  const volume = trechos.reduce((s, t) => s + t.volume, 0);
  return {
    laminas: [{ nome: "winglet", trechos, volume }], volume,
    nos: plano.nos, aberta: plano.aberta, avisos: plano.avisos.filter((x) => !asa.avisos.includes(x)),
  };
}

interface Caminho { phi: number; sinal: number; R: number; y0: number; z0: number }

/** Ponto do perfil (x, y do plano da ponta) levado à distância `s` no caminho. */
function noCaminho([x, y]: P2, s: number, { phi, sinal, R, y0, z0 }: Caminho): [number, number, number] {
  const eta = y - y0;
  if (!phi) return [x, y, z0 + s];
  const t = Math.min(phi, s / R), resto = s - t * R, c = Math.cos(t), n = Math.sin(t);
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
