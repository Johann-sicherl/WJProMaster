// Gerador do ESC (docs/global/componentes-aeromodelo.md §2.2): caixa ou com dissipador. As medidas da ficha são as do conjunto, sem os cabos.
import { numero, semAcento } from "../base";
import { CAMPOS, faltaPara, valoresDe } from "../campos";
import type { Gerador, PecaDaReceita } from "../receita";
import type { Apoio, Bloco, V3 } from "../tipos";

/** Espaço para o cabo sair e curvar e para o ar passar nas aletas (mm). [escolha] */
const CABO_LIVRE = 15, AR_LIVRE = 5;
const COTO = 8, ALETAS = 7;

export const gerarEsc: Gerador = (r) => {
  const falta = faltaPara(r, "forma");
  if (falta.length) return { falta };
  const n = (k: string) => numero(r, k), C = n("comprimento")!, L = n("largura")!, A = n("altura")!;
  const ilustrativas = ["Raio dos cantos"], rotulo = (k: string) => CAMPOS.esc[k].rotulo;

  // lado das aletas: +Y (em cima), −Y (embaixo, no assento) ou +Z (lateral, com mão)
  const texto = semAcento(String(valoresDe(r, "ladoDissipador")[0]?.v ?? "")), nenhum = /^(nenhum|sem|nao)/.test(texto);
  const tem = r.forma === "comDissipador" || (r.forma !== "caixa" && !!texto && !nenhum);
  const lado = !tem ? "" : /baix|inferior/.test(texto) ? "baixo" : /later/.test(texto) ? "lateral" : "cima";
  if (tem && !/cima|superior|topo|baix|inferior|later/.test(texto)) ilustrativas.push(rotulo("ladoDissipador"));
  if (tem) ilustrativas.push("Altura e número das aletas");
  const h = !tem ? 0 : 0.35 * (lado === "lateral" ? L : A);
  const y0 = lado === "baixo" ? h : 0, y1 = lado === "cima" ? A - h : A, z1 = L / 2 - (lado === "lateral" ? h : 0);
  const yc = (y0 + y1) / 2, zc = (z1 - L / 2) / 2, mz = (z1 + L / 2) / 2;
  const pecas: PecaDaReceita[] = [{ nome: "corpo", cor: 0x2b2f36, p: { tipo: "caixa", centro: [0, yc, zc], meia: [C / 2, (y1 - y0) / 2, mz], raio: Math.min(2, 0.1 * Math.min(C, 2 * mz)) } }];

  // aletas ao longo de X, entrando um pouco no corpo e terminando na medida da ficha
  if (tem) {
    const vao = lado === "lateral" ? A : L, qtd = Math.max(3, Math.min(ALETAS, Math.floor(vao / 3))), passo = (0.9 * vao) / qtd, dentro = 0.1 * h;
    for (let i = 0; i < qtd; i++) {
      const s = (i - (qtd - 1) / 2) * passo, m = (h + dentro) / 2;
      const centro: V3 = lado === "lateral" ? [0, A / 2 + s, L / 2 - m] : [0, lado === "cima" ? A - m : m, s];
      const meia: V3 = lado === "lateral" ? [0.42 * C, passo / 4, m] : [0.42 * C, m, passo / 4];
      pecas.push({ nome: `aleta ${i + 1}`, cor: 0x9aa0a8, ilustrativa: true, p: { tipo: "caixa", centro, meia } });
    }
  }

  // cotos: bateria e sinal em −X, motor em +X
  const awg = n("caboBitola"), cabe = Math.min(0.13 * 2 * mz, 0.45 * (y1 - y0));
  // AWG dá o cobre (0,127 × 92^((36 − AWG)/39)); a capa é proporção de desenho
  const raio = Math.min(cabe, awg === undefined ? 0.6 * cabe : 0.8 * 0.127 * 92 ** ((36 - awg) / 39));
  ilustrativas.push(awg === undefined ? rotulo("caboBitola") : "Diâmetro externo dos cabos", "Posição dos cabos");
  const coto = Math.min(COTO, n("caboComprimento") ?? COTO), escovas = /com escovas/.test(semAcento(String(valoresDe(r, "tipo")[0]?.v ?? "")));
  const cabo = (nome: string, cor: number, sinal: 1 | -1, z: number, rr: number) =>
    pecas.push({ nome, cor, ilustrativa: true, p: { tipo: "cilindro", de: [sinal * (C / 2 - Math.min(1, C / 4)), yc, zc + z], ate: [sinal * (C / 2 + coto), yc, zc + z], raio: rr } });
  if (coto > 0) {
    cabo("cabo da bateria +", 0xb3261e, -1, 0.56 * mz, raio); cabo("cabo da bateria −", 0x15171a, -1, -0.56 * mz, raio);
    cabo("cabo de sinal", 0x5b4636, -1, 0, Math.min(1, raio));
    for (const [i, z] of (escovas ? [-0.56, 0.56] : [-0.6, 0, 0.6]).entries()) cabo(`cabo do motor ${i + 1}`, 0x3a4048, 1, z * mz, raio);
  }

  const folga = (centro: V3, meia: V3): Bloco => ({ centro, meia, que: "folga" });
  const pontas = [-1, 1] as const, ar: V3 = lado === "baixo" ? [0, -1, 0] : lado === "lateral" ? [0, 0, 1] : [0, 1, 0];
  const centroDeMassa: V3 = [0, A / 2, 0];
  const apoio: Apoio = {
    blocos: [
      { centro: [0, A / 2, 0], meia: [C / 2, A / 2, L / 2], que: "corpo" },
      ...pontas.map((s) => folga([s * (C / 2 + CABO_LIVRE / 2), yc, zc], [CABO_LIVRE / 2, (y1 - y0) / 2, mz])),
      ...(lado === "cima" ? [folga([0, A + AR_LIVRE / 2, 0], [C / 2, AR_LIVRE / 2, L / 2])] : lado === "lateral" ? [folga([0, A / 2, L / 2 + AR_LIVRE / 2], [C / 2, A / 2, AR_LIVRE / 2])] : []),
    ],
    furos: r.furos?.v ?? [],
    assento: { ponto: [0, 0, 0], normal: [0, 1, 0] },
    acesso: { direcao: [0, 1, 0], curso: A },
    saidas: [
      ...pontas.map((s) => ({ que: "fio" as const, ponto: [(s * C) / 2, yc, zc] as V3, direcao: [s, 0, 0] as V3, largura: 1.2 * mz + 2 * raio, altura: 2 * raio })),
      // o ESC esquenta com ou sem aletas: a face do ar fica aberta (largura em Z ou Y, altura em X)
      { que: "ar", ponto: [0, lado === "baixo" ? 0 : lado === "lateral" ? A / 2 : A, lado === "lateral" ? L / 2 : 0], direcao: ar, largura: lado === "lateral" ? A : L, altura: C },
    ],
    cargas: [{ que: "peso", direcao: [0, -1, 0], ponto: centroDeMassa }],
    ilustrativas,
    podeFicarFora: false,
  };
  // aletas em +Z: "direita"
  return { pecas, apoio, centroDeMassa, ...(lado === "lateral" ? { mao: "direita" as const } : {}) };
};
