// Gerador do receptor (docs/global/componentes-aeromodelo.md §2.2): caixa com bloco de pinos e saída de antena. As medidas da ficha incluem os pinos.
import { semAcento } from "../base";
import { valoresDe } from "../campos";
import type { Gerador, PecaDaReceita } from "../receita";
import type { V3 } from "../tipos";
import { medidasDe } from "./medidas";

/** Espaço para o conector encaixado e a curva do cabo (mm). [escolha] */
const CONECTOR_LIVRE = 20;
const COTO = 10, COLUNAS = 12, PASSO = 2.54;

export const gerarReceptor: Gerador = (r) => {
  const m = medidasDe(r);
  if ("falta" in m) return m;
  const C = m.de("comprimento"), L = m.de("largura"), A = m.de("altura"), { ilustrativas } = m;
  const texto = semAcento(String(valoresDe(r, "ladoConectores")[0]?.v ?? ""));
  const lado = /later/.test(texto) ? "lateral" : /cima|topo|superior/.test(texto) ? "cima" : "ponta";
  if (lado === "ponta" && !/ponta/.test(texto)) ilustrativas.push("ladoConectores");

  // w = para fora da face dos pinos; u = ao longo da fila; v = o outro sentido
  const [W, U, V] = lado === "ponta" ? [C, L, A] : lado === "cima" ? [A, C, L] : [L, C, A];
  const eixos = (w: number, u: number, v: number): V3 => (lado === "ponta" ? [w, v, u] : lado === "cima" ? [u, w, v] : [u, v, w]);
  const noLugar = (w: number, u: number, v: number): V3 => (lado === "ponta" ? [w - C / 2, v + A / 2, u] : lado === "cima" ? [u, w, v] : [u, v + A / 2, w - L / 2]);
  const e = Math.min(2.5, 0.2 * W);
  const pecas: PecaDaReceita[] = [
    { nome: "corpo", cor: 0x24282e, p: { tipo: "caixa", centro: noLugar((W - e) / 2, 0, 0), meia: eixos((W - e) / 2, U / 2, V / 2), raio: Math.min(1.5, 0.1 * Math.min(C, L)) } },
    { nome: "bloco de pinos", cor: 0x0f1114, ilustrativa: true, p: { tipo: "caixa", centro: noLugar(W - 0.75 * e, 0, 0), meia: eixos(0.35 * e, 0.46 * U, Math.min(0.46 * V, 1.7 * PASSO)) } },
  ];
  const canais = m.tem("saidasPwm") ?? m.tem("canais");
  if (canais === undefined) ilustrativas.push("saidasPwm");
  const colunas = Math.max(1, Math.min(COLUNAS, Math.round(canais ?? 6))), passo = Math.min(PASSO, (0.88 * U) / colunas);
  for (let i = 0; i < colunas; i++)
    pecas.push({ nome: `pinos ${i + 1}`, cor: 0xc9a23a, ilustrativa: true, p: { tipo: "caixa", centro: noLugar(W - e / 2, (i - (colunas - 1) / 2) * passo, 0), meia: eixos(e / 2, Math.min(0.32, passo / 4), Math.min(0.4 * V, 1.13 * PASSO)) } });

  // antenas em −X: até 3 cotos; comprimento 0 = antena interna
  const antenas = m.tem("antenas"), mostra = m.tem("antenaComprimento") === 0 ? 0 : Math.min(3, Math.round(antenas ?? 1)), ra = Math.min(0.6, 0.2 * A, 0.1 * L);
  if (antenas === undefined && mostra) ilustrativas.push("antenas");
  ilustrativas.push("saidaDoFio"); // nenhum campo diz onde ficam os pinos na face nem por onde a antena sai
  const coto = Math.min(COTO, m.tem("antenaComprimento") ?? COTO);
  for (let i = 0; i < mostra; i++) {
    const z = (i - (mostra - 1) / 2) * (mostra > 1 ? (0.6 * L) / (mostra - 1) : 0);
    pecas.push({ nome: `antena ${i + 1}`, cor: 0x8d9299, ilustrativa: true, p: { tipo: "cilindro", de: [-C / 2 + Math.min(1, C / 4), A / 2, z], ate: [-C / 2 - coto, A / 2, z], raio: ra } });
  }
  const fora = eixos(1, 0, 0), centroDeMassa: V3 = [0, A / 2, 0];
  return {
    pecas, centroDeMassa,
    apoio: {
      blocos: [
        { centro: [0, A / 2, 0], meia: [C / 2, A / 2, L / 2], que: "corpo" },
        { centro: noLugar(W + CONECTOR_LIVRE / 2, 0, 0), meia: eixos(CONECTOR_LIVRE / 2, U / 2, V / 2), que: "folga" },
      ],
      furos: r.furos?.v ?? [],
      assento: { ponto: [0, 0, 0], normal: [0, 1, 0] },
      acesso: { direcao: [0, 1, 0], curso: A },
      saidas: [
        { que: "fio", ponto: noLugar(W, 0, 0), direcao: fora, largura: 0.92 * U, altura: Math.min(0.92 * V, 3.4 * PASSO) },
        ...(mostra ? [{ que: "fio" as const, ponto: [-C / 2, A / 2, 0] as V3, direcao: [-1, 0, 0] as V3, largura: (mostra > 1 ? 0.6 * L : 0) + 2 * ra, altura: 2 * ra }] : []),
      ],
      cargas: [], // o peso não entra: a direção dele depende da posição na aeronave
      ilustrativas, podeFicarFora: false,
    },
    // conectores em +Z: "direita"
    ...(lado === "lateral" ? { mao: "direita" as const } : {}),
  };
};
