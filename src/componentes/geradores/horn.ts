// Gerador do horn de comando (docs/global/componentes-aeromodelo.md §2.2). Base no plano XZ, em Y = 0; aleta no plano XY, com os furos de acionamento em Z.
// Cada furo vem um a um da ficha; sem eles, o horn sai sem furo. O contorno da aleta é sempre proporção de desenho.
import { semAcento } from "../base";
import { valoresDe } from "../campos";
import { retangulo, type Gerador, type P2, type PecaDaReceita } from "../receita";
import type { Bloco, V3 } from "../tipos";
import { emVolta, furoCom, ladosQueCabem } from "./braco";
import { exigir, medidasDe } from "./medidas";

/** Envoltória convexa, anti-horária. */
function envoltoria(p: P2[]): P2[] {
  const o = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const meia = (l: P2[]) => { const s: P2[] = []; for (const q of l) { while (s.length > 1 && (s[s.length - 1][0] - s[s.length - 2][0]) * (q[1] - s[s.length - 2][1]) - (s[s.length - 1][1] - s[s.length - 2][1]) * (q[0] - s[s.length - 2][0]) <= 1e-9) s.pop(); s.push(q); } return s.slice(0, -1); };
  return [...meia(o), ...meia(o.reverse())];
}

export const gerarHorn: Gerador = (r) => {
  const m = medidasDe(r);
  if ("falta" in m) return m;
  const e = m.de("espessura"), bc = m.de("baseComprimento"), bl = m.de("baseLargura"), util = m.de("alturaUtil"), { ilustrativas } = m;
  const tipo = semAcento(String(valoresDe(r, "tipo")[0]?.v ?? "")), f0 = semAcento(r.forma);
  const forma = f0 !== "padrao" ? f0 : /haste/.test(tipo) ? "hasteroscada" : /embutido/.test(tipo) ? "embutido" : /duplo/.test(tipo) ? "duplo" : /base em t/.test(tipo) ? "baset" : "baseplana";
  const haste = /^haste/.test(forma), embutido = forma === "embutido", duplo = forma === "duplo";

  const todos = r.furos?.v ?? [], acion = todos.filter((f) => f.uso === "acionamento"), fixos = todos.filter((f) => f.uso === "fixacao");
  // quantidade, distância e diâmetro não dizem onde: sem a lista não há furo, e a contagem da ficha que ficou sem desenho é dita
  if (!acion.length && m.tem("furosQuantidade")) ilustrativas.push("furosQuantidade");
  if (!fixos.length && m.tem("furosFixacaoQuantidade")) ilustrativas.push("furosFixacaoQuantidade");
  // por onde passa a aleta: os furos ou, sem eles, o ponto da altura útil, com o material que um furo comum (1,6) pediria
  const pontos = acion.length ? acion : [{ x: util * Math.tan(((m.tem("inclinacao") ?? 0) * Math.PI) / 180), y: util, z: 0, d: 1.6 }];

  // na haste roscada a "espessura" é o diâmetro da haste; a base sai por proporção
  const eb = haste ? Math.max(1, 0.5 * e) : e;
  const yAlto = Math.max(util, ...pontos.map((f) => f.y)), topo = m.ou("altura", Math.max(util, ...pontos.map((f) => f.y + f.d / 2 + emVolta(f.d))));
  exigir(topo >= util, "a altura total é menor que a altura útil.");
  exigir(acion.every((f) => f.y + f.d / 2 < topo), "um furo de acionamento passa do topo do horn.");
  const separa = duplo ? acion.reduce((m, f) => Math.max(m, Math.abs(f.z)), 0) || Math.max(e, 0.25 * bl) : 0;
  const separaIlustrativa = duplo && acion.every((f) => !f.z);
  if (separaIlustrativa && m.tem("largura") === undefined) ilustrativas.push("largura");
  const aletas = duplo ? [separa, -separa] : [0];

  // pé da aleta: o comprimento todo na base em T; menor nas outras; sempre fora dos furos de fixação
  const naAleta = fixos.filter((f) => aletas.some((z) => Math.abs(f.z - z) < e / 2 + f.d / 2 + 0.2));
  const pe = Math.max(0.5, Math.min((forma === "baset" ? 1 : 0.75) * (bc / 2), ...naAleta.map((f) => Math.abs(f.x) - f.d / 2 - 0.5)));
  const volta = (f: { x: number; y: number; d: number }): P2[] => { const raio = Math.min(f.d / 2 + emVolta(f.d), f.y === yAlto ? topo - f.y : Infinity); return furoCom(f.x, f.y, 2 * raio, 8); };
  const alvo = pontos.reduce((a, b) => (b.y > a.y ? b : a)), xTopo = alvo.x, yPe = haste ? Math.min(...pontos.map((f) => f.y)) : 0.5 * eb;
  const contorno = envoltoria([...pontos.flatMap(volta), [xTopo - 0.4, topo], [xTopo + 0.4, topo], ...(haste ? [] : [[-pe, yPe], [pe, yPe]] as P2[])]);

  const base = retangulo(0, 0, bc / 2, bl / 2, forma === "baset" ? 0 : Math.min(1.5, 0.15 * Math.min(bc, bl)));
  const gasto = 4 * base.length + aletas.length * 4 * contorno.length + (embutido ? 12 : 0) + (haste ? 100 : 0);
  // no duplo, o furo com z é da aleta daquele lado; sem z, atravessa as duas
  const passantes = acion.reduce((k, f) => k + (duplo && !f.z ? 2 : 1), 0);
  const s = ladosQueCabem(fixos.length + passantes, 600 - gasto), cor = 0xe8e8e4;
  const pecas: PecaDaReceita[] = [
    { nome: "base", cor, ...(haste ? { ilustrativa: true as const } : {}), p: { tipo: "extrusao", eixo: "y", contorno: base, furos: fixos.map((f) => furoCom(f.x, f.z, f.d, s)), de: 0, ate: eb } },
    ...aletas.map((z, i): PecaDaReceita => ({ nome: haste ? "terminal" : duplo ? `aleta ${i + 1}` : "aleta", cor, ...(separaIlustrativa ? { ilustrativa: true as const } : {}), p: { tipo: "extrusao", eixo: "z", contorno, furos: acion.filter((f) => !duplo || !f.z || f.z * z > 0).map((f) => furoCom(f.x, f.y, f.d, s)), de: z - (haste ? 0.7 : 0.5) * e, ate: z + (haste ? 0.7 : 0.5) * e } })),
  ];
  const ins = m.tem("insercao"), fundo = embutido ? ins || Math.max(2, 0.3 * util) : haste ? (ins ?? 0) : 0;
  if (embutido && !ins) ilustrativas.push("insercao");
  if (embutido) pecas.push({ nome: "lingueta", cor, p: { tipo: "caixa", centro: [0, (0.5 * eb - fundo) / 2, 0], meia: [0.4 * bc, (0.5 * eb + fundo) / 2, Math.min(e, bl) / 2] } });
  if (haste) {
    const baixo = pontos.reduce((a, b) => (b.y < a.y ? b : a));
    pecas.push({ nome: "haste", cor: 0xb8bcc2, p: { tipo: "cilindro", de: [baixo.x, -fundo, 0], ate: [baixo.x, baixo.y - baixo.d / 2 - 0.3, 0], raio: e / 2 } });
  }

  const xs = [...contorno.map((p) => p[0]), ...(haste ? [-e / 2, e / 2] : [])], xa = Math.min(...xs), xb = Math.max(...xs);
  const blocos: Bloco[] = [
    { centro: [0, eb / 2, 0], meia: [bc / 2, eb / 2, bl / 2], que: "corpo" },
    ...aletas.map((z): Bloco => ({ centro: [(xa + xb) / 2, topo / 2, z], meia: [(xb - xa) / 2, topo / 2, (haste ? 0.7 : 0.5) * e], que: "corpo" })),
    ...(fundo > 0 ? [{ centro: [0, -fundo / 2, 0] as V3, meia: [haste ? e / 2 : 0.4 * bc, fundo / 2, haste ? e / 2 : Math.min(e, bl) / 2] as V3, que: "corpo" as const }] : []),
  ];
  const lados = duplo ? fixos : acion.concat(fixos), simetrico = lados.every((f) => lados.some((g) => g.uso === f.uso && Math.abs(g.x - f.x) + Math.abs(g.z + f.z) + Math.abs(g.d - f.d) < 1e-3 && (f.uso === "fixacao" || Math.abs(g.y - f.y) < 1e-3)));
  const vb = bc * bl * eb, va = aletas.length * e * 0.5 * (xb - xa) * topo;
  return {
    pecas,
    centroDeMassa: [0, (vb * eb / 2 + va * 0.4 * topo) / (vb + va), 0],
    apoio: {
      blocos, furos: todos,
      assento: { ponto: [0, 0, 0], normal: [0, 1, 0] },
      acesso: { direcao: [0, 1, 0], curso: fundo + eb },
      saidas: [],
      cargas: [{ que: "haste", direcao: [1, 0, 0], ponto: [alvo.x, alvo.y, 0] }],
      ilustrativas, podeFicarFora: true,
    },
    ...(simetrico ? {} : { mao: lados.reduce((k, f) => k + f.z, 0) >= 0 ? ("direita" as const) : ("esquerda" as const) }),
  };
};
