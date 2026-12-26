// Aerofólios — inferência da rede NeuralFoil (MIT, © Peter Sharpe; só a conta, os pesos vêm do build): parâmetros de
// Kulfan + α, Re e Ncrit → Cl, Cd, Cm, transição e confiança. A referência da rede é o XFOIL, não ensaio em túnel.
// O arquivo de pesos é escrito por scripts/pesos-polares.ts (`montarPesos`) e lido aqui (`lerPesos`).

import type { AjusteKulfan } from "./kulfan";

const ENTRADAS = 25;
/** confiança, Cl, Cd, Cm, transição de cima e de baixo (as saídas da camada-limite não vão no arquivo) */
export const SAIDAS = 6;
const MARCA = "WJPOLAR1";

export interface CamadaRede {
  linhas: number;
  colunas: number;
  pesos: Float32Array;
  vies: Float32Array;
}

export interface Rede {
  versao: string;
  modelo: string;
  licenca: string;
  camadas: CamadaRede[];
  /** distribuição do treino: média e inversa da covariância das entradas */
  media: Float32Array;
  inversa: Float64Array;
}

/** Arquivo: marca, tamanho do cabeçalho JSON (completado até múltiplo de 8), inversa (f64), média e camadas (f32). */
export function montarPesos(r: Rede): Uint8Array {
  const { versao, modelo, licenca } = r;
  let json = new TextEncoder().encode(JSON.stringify({ versao, modelo, licenca, camadas: r.camadas.map((c) => [c.linhas, c.colunas]) }));
  const inicio = Math.ceil((12 + json.length) / 8) * 8;
  json = new Uint8Array([...json, ...new Array<number>(inicio - 12 - json.length).fill(32)]);
  const blocos = [r.inversa, r.media, ...r.camadas.flatMap((c) => [c.pesos, c.vies])];
  const saida = new Uint8Array(inicio + blocos.reduce((t, b) => t + b.byteLength, 0));
  saida.set(new TextEncoder().encode(MARCA));
  new DataView(saida.buffer).setUint32(8, json.length, true);
  saida.set(json, 12);
  let o = inicio;
  for (const b of blocos) {
    saida.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), o);
    o += b.byteLength;
  }
  return saida;
}

/** null se não for um arquivo de pesos inteiro (ex.: página de erro no lugar do arquivo, download cortado). */
export function lerPesos(dados: ArrayBuffer): Rede | null {
  try {
    const texto = (a: number, n: number) => new TextDecoder().decode(new Uint8Array(dados, a, n));
    if (texto(0, 8) !== MARCA) return null;
    const n = new DataView(dados).getUint32(8, true);
    const cab = JSON.parse(texto(12, n)) as Pick<Rede, "versao" | "modelo" | "licenca"> & { camadas: [number, number][] };
    let o = 12 + n;
    const f32 = (k: number) => new Float32Array(dados, (o += 4 * k) - 4 * k, k);
    const inversa = new Float64Array(dados, o, ENTRADAS * ENTRADAS);
    o += inversa.byteLength;
    const media = f32(ENTRADAS);
    const camadas = cab.camadas.map(([linhas, colunas]) => ({ linhas, colunas, pesos: f32(linhas * colunas), vies: f32(linhas) }));
    if (o !== dados.byteLength || camadas.at(-1)?.linhas !== SAIDAS) return null;
    return { versao: cab.versao, modelo: cab.modelo, licenca: cab.licenca, camadas, media, inversa };
  } catch {
    return null;
  }
}

/**
 * Quatro casos por vez, intercalados (x[4·j + caso]): cada peso é lido uma vez para os quatro. Dois pesos por volta:
 * ~27 % mais rápido (medido), e é aqui que a varredura gasta o tempo.
 */
function propagar(rede: Rede, x: Float64Array): Float64Array {
  const ultima = rede.camadas.length - 1;
  rede.camadas.forEach(({ linhas, colunas, pesos, vies }, n) => {
    const y = new Float64Array(4 * linhas);
    for (let i = 0, p = 0; i < linhas; i++) {
      let a = vies[i], b = a, c = a, d = a;
      let j = 0;
      for (; j < 4 * (colunas - 1); j += 8, p += 2) {
        const v = pesos[p], w = pesos[p + 1];
        a += v * x[j] + w * x[j + 4];
        b += v * x[j + 1] + w * x[j + 5];
        c += v * x[j + 2] + w * x[j + 6];
        d += v * x[j + 3] + w * x[j + 7];
      }
      if (j < 4 * colunas) {
        const w = pesos[p++];
        a += w * x[j];
        b += w * x[j + 1];
        c += w * x[j + 2];
        d += w * x[j + 3];
      }
      const o = 4 * i;
      y[o] = a;
      y[o + 1] = b;
      y[o + 2] = c;
      y[o + 3] = d;
    }
    if (n < ultima) for (let i = 0; i < y.length; i++) y[i] /= 1 + Math.exp(-y[i]);
    x = y;
  });
  return x;
}

/** Quadrado da distância de Mahalanobis do caso `caso` ao treino. */
function distancia2({ media, inversa }: Rede, x: Float64Array, caso: number): number {
  let t = 0;
  for (let i = 0; i < ENTRADAS; i++) {
    let s = 0;
    for (let j = 0; j < ENTRADAS; j++) s += inversa[j * ENTRADAS + i] * (x[4 * j + caso] - media[j]);
    t += s * (x[4 * i + caso] - media[i]);
  }
  return t;
}

export interface CondicaoRede {
  re: number;
  /** 9 = túnel comum; 12–14 = planador; 4–8 = ar turbulento */
  ncrit: number;
}

export interface SaidaRede {
  cl: number[];
  cd: number[];
  cm: number[];
  /** transição para turbulento, fração da corda */
  xtrSup: number[];
  xtrInf: number[];
  /** 0–1 */
  confianca: number[];
}

const RAD = Math.PI / 180;
const limitar = (v: number) => Math.min(1, Math.max(0, v));

/** Coeficientes do contorno ajustado em cada α (graus), com o Cm no ¼ da corda do contorno original. */
export function avaliarRede(rede: Rede, ajuste: AjusteKulfan, alfas: readonly number[], { re, ncrit }: CondicaoRede): SaidaRede {
  const { superior, inferior, ataque, fuga } = ajuste.kulfan;
  const saida: SaidaRede = { cl: [], cd: [], cm: [], xtrSup: [], xtrInf: [], confianca: [] };
  // cada α ocupa dois casos: o perfil e ele espelhado (a rede foi treinada para a média dos dois)
  const x = new Float64Array(4 * ENTRADAS);
  const fixas = [50 * fuga, (Math.log(re / ajuste.escala) - 12.5) / 3.5, (ncrit - 9) / 4.5];
  for (let n = 0; n < alfas.length; n += 2) {
    for (let c = 0; c < 4; c++) {
      const sinal = c & 1 ? -1 : 1;
      const [cima, baixo] = c & 1 ? [inferior, superior] : [superior, inferior];
      const alfa = (alfas[Math.min(n + (c >> 1), alfas.length - 1)] + ajuste.giro) * RAD;
      for (let j = 0; j < 8; j++) {
        x[4 * j + c] = sinal * cima[j];
        x[4 * (8 + j) + c] = sinal * baixo[j];
      }
      const cos = Math.cos(alfa);
      const resto = [sinal * ataque, fixas[0], sinal * Math.sin(2 * alfa), cos, 1 - cos * cos, fixas[1], fixas[2], 1, 1];
      resto.forEach((v, j) => (x[4 * (16 + j) + c] = v));
    }
    const y = propagar(rede, x);
    for (let k = 0; k < 2 && n + k < alfas.length; k++) {
      const a = 2 * k, b = a + 1;
      const media = (i: number, j = i, sinal = 1) => (y[4 * i + a] + sinal * y[4 * j + b]) / 2;
      const cl = media(1, 1, -1) / 2, cd = Math.exp((media(2) - 2) * 2);
      const logito = media(0) - (distancia2(rede, x, a) + distancia2(rede, x, b)) / (4 * ENTRADAS);
      saida.cl.push(cl);
      saida.cd.push(cd);
      saida.cm.push(media(3, 3, -1) / 20 - cl * ajuste.dx + cd * ajuste.dy);
      saida.xtrSup.push(limitar(media(4, 5)));
      saida.xtrInf.push(limitar(media(5, 4)));
      saida.confianca.push(1 / (1 + Math.exp(-logito)));
    }
  }
  return saida;
}
