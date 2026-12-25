// Aerofólios — leitura de coordenadas em texto (puro): Selig (contorno corrido, da fuga à fuga) e Lednicer
// (contagem na 2ª linha e as duas superfícies do ataque à fuga), detectados sozinhos. Devolve o contorno na
// convenção de curva.ts ou recusa com `ErroAerofolio` e o motivo. Regras: docs/funcional/aerofolios.md §4.1.

import { areaComSinal, cruzamento, dist, ErroAerofolio, type P2 } from "./curva";

export type FormatoCoordenadas = "selig" | "lednicer";

export interface Leitura {
  /** título do arquivo; vazio quando não há cabeçalho */
  nome: string;
  formato: FormatoCoordenadas;
  /** pontos como estão no arquivo, na ordem dele */
  originais: P2[];
  /** contorno limpo, na convenção do módulo (ainda na escala do arquivo) */
  contorno: P2[];
  /** x trocado de sinal (o arquivo tinha o bordo de ataque à direita) */
  espelhado: boolean;
  avisos: string[];
}

export const MINIMO_PONTOS = 10;
export const MAXIMO_PONTOS = 2000;

const NUMERO = /^[+-]?(\d+\.?\d*|\.\d+)([eEdD][+-]?\d+)?$/;

/** Números da linha, ou null se houver algo que não é número. Aceita vírgula decimal e "1.000-0.002" colado. */
export function numerosDaLinha(linha: string): number[] | null {
  let t = linha.trim();
  if (t.includes(".")) t = t.replace(/,/g, " ").replace(/([\d.])(?=[+-])/g, "$1 ");
  else if (t.includes(",")) {
    const partes = t.split(/[\s;]+/).filter(Boolean);
    // vírgula decimal: "1,0000 0,0013"; separador: "1,0" sozinho na linha ou "1, 0"
    t = partes.length >= 2 && partes.every((x) => /^[+-]?\d*(,\d+)?([eE][+-]?\d+)?$/.test(x)) ? partes.join(" ").replace(/,/g, ".") : t.replace(/,/g, " ");
  }
  const itens = t.split(/[\s;]+/).filter(Boolean);
  if (!itens.length || !itens.every((x) => NUMERO.test(x))) return null;
  const v = itens.map((x) => Number(x.replace(/[dD]/, "e")));
  return v.every(Number.isFinite) ? v : null;
}

export function limparNome(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f-\u009f\ufeff]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

const semRepetidos = (p: P2[], tol: number) => p.filter((q, i) => i === 0 || dist(q, p[i - 1]) > tol);
const pct = (v: number) => (100 * v).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function separarLinhas(texto: string) {
  let nome = "", lixo = 0, extras = false;
  const pontos: P2[] = [];
  let primeira = 0; // quantos números tinha a 1ª linha numérica
  for (const linha of texto.split(/\r\n|\r|\n/)) {
    if (!linha.trim()) continue;
    const v = numerosDaLinha(linha);
    if (!v || v.length < 2) {
      if (pontos.length) lixo++;
      else if (!nome) nome = limparNome(linha.replace(/^\s*[#!%;]+/, ""));
      continue;
    }
    if (v.some((x) => Math.abs(x) === 999) && v[0] === v[1]) throw new ErroAerofolio("O arquivo tem mais de um elemento (perfil com flape ou eslate); só perfis de um elemento.");
    if (!pontos.length) primeira = v.length;
    // 1ª linha com 4 números e as outras com 2: limites da malha, não é ponto
    else if (pontos.length === 1 && primeira === 4 && v.length === 2) primeira = pontos.length = 0;
    else if (v.length > 2) extras = true;
    pontos.push([v[0], v[1]]);
    if (pontos.length > MAXIMO_PONTOS + 1) throw new ErroAerofolio(`Pontos demais (mais de ${MAXIMO_PONTOS}).`);
  }
  return { nome, pontos, lixo, extras };
}

/** Onde a 2ª superfície recomeça (salto de x de uma ponta à outra), ou −1 se o contorno é corrido. */
function inicioDaSegunda(p: P2[]): number {
  const amplitude = (q: P2[]) => Math.max(...q.map((a) => a[0])) - Math.min(...q.map((a) => a[0]));
  const total = amplitude(p);
  for (let i = 3; i <= p.length - 3; i++) {
    if (Math.abs(p[i][0] - p[i - 1][0]) < 0.5 * total) continue;
    if (amplitude(p.slice(0, i)) > 0.8 * total && amplitude(p.slice(i)) > 0.8 * total) return i;
  }
  return -1;
}

/** Largura do contorno medida de través, na fração t do eixo que vai de `a` a `b`. */
function largura(p: P2[], a: P2, b: P2, t: number): number {
  const c = dist(a, b), ux = (b[0] - a[0]) / c, uy = (b[1] - a[1]) / c;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < p.length; i++) {
    const q = p[i], r = p[(i + 1) % p.length];
    const l0 = (q[0] - a[0]) * ux + (q[1] - a[1]) * uy - t * c, l1 = (r[0] - a[0]) * ux + (r[1] - a[1]) * uy - t * c;
    if (l0 * l1 > 0 || l0 === l1) continue;
    const f = l0 / (l0 - l1);
    const v = -(q[0] + (r[0] - q[0]) * f - a[0]) * uy + (q[1] + (r[1] - q[1]) * f - a[1]) * ux;
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return max > min ? max - min : 0;
}

const maisLonge = (p: P2[], a: P2) => p.reduce((k, q, i) => (dist(q, a) > dist(p[k], a) ? i : k), 0);

/** Limpa, orienta e confere o contorno corrido. */
function prepararContorno(bruto: P2[], avisos: string[]): { contorno: P2[]; espelhado: boolean } {
  let p = bruto;
  const corda = Math.max(...p.map((q) => dist(q, p[0])));
  if (!(corda > 0)) throw new ErroAerofolio("Todos os pontos são iguais.");
  const tol = 1e-6 * corda;
  p = semRepetidos(p, tol);
  if (p.length < bruto.length) avisos.push(`${bruto.length - p.length} ponto(s) repetido(s) retirado(s)`);
  if (p.length < MINIMO_PONTOS) throw new ErroAerofolio(`Só ${p.length} pontos diferentes; o mínimo é ${MINIMO_PONTOS}.`);
  if (dist(p[0], p[p.length - 1]) > 0.2 * corda) throw new ErroAerofolio("Falta uma das superfícies (extradorso ou intradorso): o contorno não volta ao ponto de partida.");
  if (Math.abs(areaComSinal(p)) < 5e-4 * corda * corda) throw new ErroAerofolio("O contorno não tem espessura (área nula).");

  // começou no bordo de ataque (a ponta mais cheia): recomeça no de fuga
  const k = maisLonge(p, p[0]);
  if (largura(p, p[0], p[k], 0.05) > 1.2 * largura(p, p[0], p[k], 0.95)) {
    const volta = dist(p[0], p[p.length - 1]) <= tol ? p.slice(1) : p;
    const j = volta.indexOf(p[k]);
    p = [...volta.slice(j), ...volta.slice(0, j), p[k]];
    avisos.push("contorno começava no bordo de ataque");
  }

  const fugaX = p[0][0];
  const espelhado = p[maisLonge(p, p[0])][0] - fugaX > 0.5 * corda;
  if (espelhado) {
    p = p.map(([x, y]) => [-x, y]);
    avisos.push("bordo de ataque estava à direita");
  }

  // base do bordo de fuga desenhada como parte do contorno: fica só a abertura entre as duas superfícies
  const base = (a: P2, b: P2) => Math.abs(a[0] - b[0]) <= 0.3 * Math.abs(a[1] - b[1]);
  if (dist(p[0], p[p.length - 1]) <= tol) {
    const ini = base(p[0], p[1]) ? 1 : 0, fim = base(p[p.length - 2], p[p.length - 1]) ? 1 : 0;
    p = p.slice(ini, p.length - fim);
  } else {
    // contorno fechado que não repete o 1º ponto no fim
    const a = p[0], b = p[p.length - 1], dx = Math.abs(a[0] - b[0]);
    if (dx > 0.002 * corda && dx > 3 * Math.abs(a[1] - b[1])) {
      p = a[0] > b[0] ? [...p, a] : [b, ...p];
      avisos.push("contorno não repetia o ponto do bordo de fuga");
    }
  }

  if (areaComSinal(p) < 0) {
    p = [...p].reverse();
    avisos.push("sentido invertido");
  }
  const x = cruzamento(p);
  if (x) {
    const xs = p.map((q) => q[0]), x0 = Math.min(...xs);
    throw new ErroAerofolio(`O contorno se cruza a ${pct((x[0] - x0) / (Math.max(...xs) - x0))} % da corda.`);
  }
  return { contorno: p, espelhado };
}

/** Lê o texto de um arquivo de coordenadas (.dat/.txt). Lança `ErroAerofolio` com o motivo da recusa. */
export function lerCoordenadas(texto: string): Leitura {
  if (!texto.trim()) throw new ErroAerofolio("Arquivo vazio.");
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008]/.test(texto)) throw new ErroAerofolio("Não é um arquivo de texto.");
  const { nome, pontos, lixo, extras } = separarLinhas(texto);
  if (!pontos.length) throw new ErroAerofolio("Nenhuma coordenada encontrada (o arquivo só tem texto).");
  const avisos: string[] = [];
  if (lixo > Math.max(3, 0.1 * pontos.length)) throw new ErroAerofolio(`${lixo} linhas no meio das coordenadas não são pares de números.`);
  if (lixo) avisos.push(`${lixo} linha(s) que não são coordenadas ignorada(s)`);
  if (extras) avisos.push("linhas com mais de 2 números: usados os 2 primeiros");

  // contagem do Lednicer: dois inteiros ≥ 2 que somam os pontos seguintes (ou, se errada, muito acima dos pontos)
  let p = pontos;
  let corte = -1;
  const [a, b] = pontos[0];
  if (Number.isInteger(a) && Number.isInteger(b) && a >= 2 && b >= 2 && pontos.length > 3) {
    const resto = pontos.slice(1);
    if (a + b === resto.length) [p, corte] = [resto, a];
    else if (resto.every((q) => Math.abs(q[0]) <= 1.5 && Math.abs(q[1]) <= 1.5)) {
      p = resto;
      avisos.push(`contagem do arquivo (${a} + ${b}) não confere com os ${resto.length} pontos`);
    }
  }
  if (p.length < MINIMO_PONTOS) throw new ErroAerofolio(`Só ${p.length} ponto(s); o mínimo é ${MINIMO_PONTOS}.`);
  if (corte < 0) corte = inicioDaSegunda(p);

  let corrido = p;
  if (corte > 0) {
    // as duas superfícies do ataque à fuga (o lado da fuga é o que as duas têm em comum no fim)
    const s1 = p.slice(0, corte), s2 = p.slice(corte);
    const juntas = dist(s1[0], s2[0]) < 1e-6 * dist(s1[0], s1[s1.length - 1]);
    corrido = [...s1.reverse(), ...(juntas ? s2.slice(1) : s2)];
  }
  const { contorno, espelhado } = prepararContorno(corrido, avisos);
  const xs = contorno.map((q) => q[0]);
  const corda = Math.max(...xs) - Math.min(...xs);
  if (corda > 50 && corda < 150) avisos.push("escala 0–100");
  else if (Math.abs(corda - 1) > 0.02 || Math.abs(Math.min(...xs)) > 0.02) avisos.push("corda fora de 0–1");
  return { nome, formato: corte > 0 ? "lednicer" : "selig", originais: p, contorno, espelhado, avisos };
}
