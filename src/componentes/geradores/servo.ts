// Servo (docs/global/componentes-aeromodelo.md §2.2). Origem no centro do fundo do corpo, eixo de saída para +Y, do lado +X.
// Formas: "semAbas"; "asa" (deitado: a mesma peça, apoiada na lateral); qualquer outra é a padrão, apoiada nas abas.

import { PARADO } from "../lugar";
import { circulo, cosSen, lados, retangulo, type Gerador, type P2, type PecaDaReceita } from "../receita";
import type { Apoio, Furo, V3 } from "../tipos";
import { exigir, medidasDe } from "./medidas";

const CORPO = 0x30343a, TORRE = 0x50555c, EIXO = 0xd0b060, FIO = 0x8a4a2a;
/** Folga (mm) para o furo que só encosta na ponta da aba. */
const ENCOSTA = 0.01;

/**
 * A aba vista de cima. Furo que alcança a ponta é rasgo aberto, como nas folhas (lá a boca é mais estreita, sem cota):
 * entra no contorno como meio círculo no centro e lados paralelos até a ponta. O furo fechado continua sendo um círculo.
 */
function aba(t: number, w: number, furos: Furo[]): { contorno: P2[]; furos: P2[][] } {
  const aberto = (f: Furo) => Math.abs(f.x) < t && t - Math.abs(f.x) <= f.d / 2 + ENCOSTA;
  const rasgos = (lado: 1 | -1): P2[] =>
    furos.filter((f) => aberto(f) && Math.sign(f.x) === lado).sort((a, b) => lado * (a.z - b.z)).flatMap((f) => {
      const r = f.d / 2, n = lados(r);
      // do lado +X o percurso sobe: de 270° a 90° por 180°; do lado −X desce: de 90° a −90° por 0°
      const arco = Array.from({ length: n / 2 + 1 }, (_, i): P2 => { const [c, s] = cosSen((lado > 0 ? (3 * n) / 4 : n / 4) - i, n); return [f.x + r * c, f.z + r * s]; });
      return [[lado * t, arco[0][1]], ...arco, [lado * t, arco[n / 2][1]]];
    });
  const [a, b, c, d] = retangulo(0, 0, t, w);
  return { contorno: [a, b, ...rasgos(1), c, d, ...rasgos(-1)], furos: furos.filter((f) => !aberto(f)).map((f) => circulo(f.x, f.z, f.d)) };
}

export const gerarServo: Gerador = (r) => {
  const m = medidasDe(r);
  if ("falta" in m) return m;
  const c = m.de("comprimento"), l = m.de("largura"), a = m.de("altura"), deitado = r.forma === "asa";
  const temAbas = r.forma !== "semAbas" && r.p.comprimentoComAbas !== "na";
  const pecas: PecaDaReceita[] = [{ nome: "corpo", cor: CORPO, p: { tipo: "caixa", centro: [0, a / 2, 0], meia: [c / 2, a / 2, l / 2], raio: Math.min(1, l / 10) } }];
  const blocos: Apoio["blocos"] = [{ centro: [0, a / 2, 0], meia: [c / 2, a / 2, l / 2], que: "corpo" }];

  let furos: Furo[] = [], yAba = 0;
  if (temAbas) {
    const antes = m.ilustrativas.length;
    const total = m.ou("comprimentoComAbas", c * 1.35), esp = m.ou("abaEspessura", a * 0.07);
    yAba = m.ou("abaAltura", a * 0.7);
    exigir(total > c, "o comprimento com as abas precisa ser maior que o do corpo.");
    exigir(yAba + esp <= a, "a aba passa do topo do corpo.");
    furos = furosDaFicha();
    pecas.push({
      nome: "abas", cor: CORPO, ...(m.ilustrativas.length > antes ? { ilustrativa: true as const } : {}),
      p: { tipo: "extrusao", ...aba(total / 2, l / 2, furos), eixo: "y", de: yAba, ate: yAba + esp },
    });
    blocos.push({ centro: [0, yAba + esp / 2, 0], meia: [total / 2, esp / 2, l / 2], que: "corpo" });
  }

  const borda = m.ou("eixoBorda", Math.min(l, c) / 2), topo = m.ou("alturaComEixo", a * 1.12);
  exigir(borda < c, "o eixo cai fora do corpo.");
  exigir(topo > a, "a altura com o eixo precisa ser maior que a do corpo.");
  const x = c / 2 - borda, rt = 0.9 * Math.min(l / 2, borda, c - borda), yt = a + 0.5 * (topo - a), re = Math.min(m.ou("estriasDiametro", 0.3 * l) / 2, 0.8 * rt);
  pecas.push({ nome: "torre", cor: TORRE, ilustrativa: true, p: { tipo: "revolucao", eixo: "y", perfil: [[0, 0], [0, rt], [yt - a, 0.9 * rt], [yt - a, 0]], origem: [x, a, 0] } });
  const eixoIlustrativo = ["eixoBorda", "alturaComEixo", "estriasDiametro"].some((k) => m.ilustrativas.includes(k));
  pecas.push({ nome: "eixo", cor: EIXO, ...(eixoIlustrativo ? { ilustrativa: true as const } : {}), p: { tipo: "cilindro", de: [x, yt, 0], ate: [x, topo, 0], raio: re } });
  blocos.push({ centro: [x, (a + topo) / 2, 0], meia: [rt, (topo - a) / 2, rt], que: "corpo" });

  // nenhum campo diz por onde sai o fio: do lado do eixo e perto do fundo, só como desenho; não passa da face do corpo
  const fio: V3 = [c / 2, a * 0.12, 0], lf = l * 0.35, hf = a * 0.05;
  m.ilustrativas.push("saidaDoFio");
  pecas.push({ nome: "saída do fio", cor: FIO, ilustrativa: true, p: { tipo: "caixa", centro: [fio[0] - 0.45, fio[1], 0], meia: [0.5, hf / 2, lf / 2] } });

  const ponta: V3 = [x, topo, 0];
  return {
    // o cubo do braço encosta na base do eixo estriado, e não na ponta dele
    encaixe: { r: PARADO.r, t: [x, yt, 0] },
    pecas, centroDeMassa: [0, a / 2, 0],
    apoio: {
      blocos, furos,
      assento: deitado ? { ponto: [0, a / 2, -l / 2], normal: [0, 0, 1] } : { ponto: [0, yAba, 0], normal: [0, 1, 0] },
      acesso: deitado ? { direcao: [0, 0, 1], curso: l } : { direcao: [0, 1, 0], curso: temAbas ? yAba : a },
      saidas: [{ que: "fio", ponto: fio, direcao: [1, 0, 0], largura: lf, altura: hf }, { que: "braco", ponto: ponta, direcao: [0, 1, 0], largura: 2 * rt, altura: 2 * rt }],
      cargas: [{ que: "torque", direcao: [0, 1, 0], ponto: ponta }, { que: "haste", direcao: [1, 0, 0], ponto: ponta }],
      ilustrativas: m.ilustrativas, podeFicarFora: false,
    },
  };

  /** Os furos da lista da ficha ou das medidas entre eixos; incompletos, a aba sai sem furo. */
  function furosDaFicha(): Furo[] {
    const lista = r.furos?.v.filter((f) => f.uso === "fixacao");
    if (lista?.length) return lista;
    if ("falta" in m) return [];
    const ex = m.tem("furosEntreX"), ez = m.tem("furosEntreZ"), d = m.tem("furoDiametro");
    if (ex === undefined || ez === undefined || d === undefined) return [];
    return [-ex / 2, ex / 2].flatMap((u) => (ez === 0 ? [0] : [-ez / 2, ez / 2]).map((z): Furo => ({ x: u, y: yAba, z, d, uso: "fixacao" })));
  }
};
