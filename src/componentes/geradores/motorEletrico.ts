// Motor elétrico (docs/global/componentes-aeromodelo.md §2.2). Eixo em X, assento em X = 0, ponta do eixo para +X.
// "inrunner": preso pela face do eixo, corpo para −X e eixo atravessando o apoio. Qualquer outra forma é a outrunner:
// preso por trás, corpo para +X. `comprimento` é o total, com o eixo; a carcaça é `comprimentoCarcaca`.

import { PARADO } from "../lugar";
import { valoresDe } from "../campos";
import { circulo, type Gerador, type P2, type PecaDaReceita } from "../receita";
import type { Furo, V3 } from "../tipos";
import { exigir, medidasDe } from "./medidas";

const METAL = 0xb0b4b8, SINO = 0x3a4048, JANELAS = 0x9a5a30, EIXO = 0xd8dadc;

export const gerarMotorEletrico: Gerador = (r) => {
  const m = medidasDe(r);
  if ("falta" in m) return m;
  const D = m.de("diametro"), total = m.de("comprimento"), de = m.de("eixoDiametro"), inrunner = r.forma === "inrunner";
  exigir(de < D, "o eixo é mais grosso que o motor.");
  const eixoDaFicha = m.tem("eixoComprimento");
  const carcaca = m.ou("comprimentoCarcaca", eixoDaFicha !== undefined && eixoDaFicha < total ? total - eixoDaFicha : 0.8 * total);
  exigir(carcaca <= total, "a carcaça é mais comprida que o motor inteiro.");
  const semCarcaca = m.ilustrativas.length > 0, claro = semCarcaca ? { ilustrativa: true as const } : {};

  const furos = furosDaFicha(), base = 0.1 * carcaca, s = inrunner ? -1 : 1;
  // a base acompanha os furos; só passa do diâmetro do motor se algum furo pedir
  const alcance = Math.max(0, ...furos.map((f) => Math.hypot(f.y, f.z) + f.d / 2 + Math.max(0.5, f.d / 4)));
  const raioBase = inrunner ? Math.max(D / 2, alcance) : Math.max(0.4 * D, alcance), corpo = (a: number, b: number): { de: V3; ate: V3 } => ({ de: [s * a, 0, 0], ate: [s * b, 0, 0] });
  const pecas: PecaDaReceita[] = [
    { nome: "base", cor: METAL, ilustrativa: true, p: { tipo: "extrusao", contorno: circulo(0, 0, 2 * raioBase), furos: furos.map((f): P2[] => circulo(f.y, f.z, f.d)), eixo: "x", de: 0, ate: s * base } },
  ];
  if (inrunner) pecas.push({ nome: "carcaça", cor: SINO, ...claro, p: { tipo: "cilindro", ...corpo(base, carcaca), raio: D / 2 } });
  else pecas.push(
    { nome: "janelas", cor: JANELAS, ilustrativa: true, p: { tipo: "cilindro", ...corpo(base, 0.3 * carcaca), raio: D / 2 } },
    { nome: "sino", cor: SINO, ...claro, p: { tipo: "cilindro", ...corpo(0.3 * carcaca, carcaca), raio: D / 2 } },
  );
  const x0 = inrunner ? 0 : carcaca, x1 = inrunner ? total - carcaca : total;
  if (x1 - x0 > 1e-3) pecas.push({ nome: "eixo", cor: EIXO, ...claro, p: { tipo: "cilindro", de: [x0, 0, 0], ate: [x1, 0, 0], raio: de / 2 } });

  const livre = m.tem("livreAtras"), meio = (s * carcaca) / 2, frente: V3 = [x1, 0, 0];
  return {
    pecas, centroDeMassa: [meio, 0, 0],
    // a hélice encosta na face de onde o eixo sai
    encaixe: { r: PARADO.r, t: [x0, 0, 0] },
    apoio: {
      blocos: [
        { centro: [meio, 0, 0], meia: [carcaca / 2, D / 2, D / 2], que: "corpo" },
        ...(x1 > x0 ? [{ centro: [(x0 + x1) / 2, 0, 0] as V3, meia: [(x1 - x0) / 2, de / 2, de / 2] as V3, que: "corpo" as const }] : []),
      ],
      furos: [...furos, ...(livre ? [{ x: 0, y: 0, z: 0, d: livre, uso: "eixo" as const }] : [])],
      assento: { ponto: [0, 0, 0], normal: [s, 0, 0] },
      acesso: { direcao: [s, 0, 0], curso: carcaca },
      saidas: [{ que: "eixo", ponto: frente, direcao: [1, 0, 0], largura: de, altura: de }],
      cargas: [{ que: "empuxo", direcao: [1, 0, 0], ponto: frente }, { que: "torque", direcao: [1, 0, 0], ponto: [0, 0, 0] }],
      ilustrativas: m.ilustrativas, podeFicarFora: true,
    },
  };

  /**
   * Lista da ficha; senão, cruz X × Y (dois furos em cada direção, como nos outrunners) ou círculo, com o primeiro em +Y.
   * Sem quantidade no círculo ou com rosca que não se lê, não há furo, e o motivo entra em `ilustrativas` (recusa o amparo).
   */
  function furosDaFicha(): Furo[] {
    const lista = r.furos?.v.filter((f) => f.uso === "fixacao");
    if (lista?.length) return lista;
    if ("falta" in m) return [];
    const pcd = m.tem("furosPcd"), fx = m.tem("furosX"), fy = m.tem("furosY"), cruz = fx !== undefined && fy !== undefined;
    if (!cruz && pcd === undefined) return [];
    const texto = valoresDe(r, "rosca").map((v) => String(v.v)), d = Number(/^\s*M\s*(\d+(?:[.,]\d+)?)/i.exec(texto[0] ?? "")?.[1].replace(",", "."));
    if (texto.length !== 1 || !(d > 0)) { m.ilustrativas.push("rosca"); return []; }
    const furo = (y: number, z: number): Furo => ({ x: 0, y, z, d, rosca: texto[0], uso: "fixacao" });
    if (cruz) return [furo(fx / 2, 0), furo(0, fy / 2), furo(-fx / 2, 0), furo(0, -fy / 2)];
    const n = m.tem("furosQuantidade");
    if (n === undefined || !Number.isInteger(n) || n < 1) { m.ilustrativas.push("furosQuantidade"); return []; }
    return Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n; return furo((pcd! / 2) * Math.cos(a), (pcd! / 2) * Math.sin(a)); });
  }
};
