// Hélice (docs/global/componentes-aeromodelo.md §2.2). Eixo em X, puxa para +X, costas do cubo em X = 0, primeira pá em +Y.
// A pá é sempre ilustrativa: serve para folga e aparência, nunca para desempenho. Dobrável sai como fixa aberta.

import { valoresDe } from "../campos";
import { malhaDaPrimitiva } from "../malha";
import { circulo, type Gerador, type P2, type PecaDaReceita, type Primitiva } from "../receita";
import type { Furo } from "../tipos";
import { exigir, medidasDe } from "./medidas";

const COR = 0x202224;
/** [r ÷ raio, corda ÷ largura máxima], fora do cubo */
const CONTORNO: P2[] = [[0.2, 0.72], [0.32, 0.93], [0.42, 1], [0.55, 0.96], [0.7, 0.82], [0.83, 0.64], [0.93, 0.43], [1, 0.2]];

export const gerarHelice: Gerador = (r) => {
  const m = medidasDe(r);
  if ("falta" in m) return m;
  const R = m.de("diametro") / 2, pas = m.de("pas");
  exigir(Number.isInteger(pas) && pas >= 2 && pas <= 6, "o número de pás precisa ser inteiro, de 2 a 6.");

  const furo = m.tem("furoCentral"), fixacao = furosDaFicha(), alcance = Math.max((furo ?? 0) * 0.9, ...fixacao.map((f) => Math.hypot(f.y, f.z) + f.d));
  const rc = m.ou("cuboDiametro", 2 * Math.max(0.07 * R, alcance)) / 2, e = m.ou("cuboEspessura", 0.07 * R);
  exigir(rc < 0.5 * R, "o cubo é grande demais para o diâmetro da hélice.");
  const cuboIlustrativo = m.ilustrativas.length > 0;
  const largura = m.ou("paLargura", 0.2 * R), espessura = m.ou("paEspessura", 0.1 * largura) / largura;
  exigir(largura < R, "a pá é mais larga que o raio da hélice.");

  // anti-horário visto de frente = passo positivo; sem o dado sai a comum, e a ficha mostra que não se sabe
  const sentido = valoresDe(r, "sentido").map((v) => v.v), esquerda = sentido.length === 1 && sentido[0] === "CW";
  if (!esquerda && !(sentido.length === 1 && sentido[0] === "CCW")) m.ilustrativas.push("sentido");
  const passo = m.de("passo") * (esquerda ? -1 : 1);

  // a raiz começa dentro do cubo e não passa da espessura dele
  const raiz = (0.7 * rc) / R;
  const cordas: P2[] = [[raiz, Math.min(0.9 * e, 0.6 * largura)], ...CONTORNO.filter(([f]) => f > 1.2 * (rc / R)).map(([f, k]): P2 => [f, k * largura])];
  const pa = (raio: number, angulo: number): Primitiva => ({ tipo: "pa", raio, passo, cordas, angulo, x: e / 2, espessura });
  // a quina da ponta passa do raio da estação: encolhe até ela cair no raio da ficha
  let raio = R, frente = 0, atras = 0;
  for (let i = 0; i < 8; i++) {
    const { pos } = malhaDaPrimitiva(pa(raio, 0));
    let maior = 0;
    frente = -Infinity; atras = Infinity;
    for (let k = 0; k < pos.length; k += 3) { maior = Math.max(maior, Math.hypot(pos[k + 1], pos[k + 2])); frente = Math.max(frente, pos[k]); atras = Math.min(atras, pos[k]); }
    if (Math.abs(maior - R) < 1e-4) break;
    raio -= maior - R;
  }
  const x0 = Math.min(0, atras), x1 = Math.max(e, frente);

  const pecas: PecaDaReceita[] = [{
    nome: "cubo", cor: COR, ...(cuboIlustrativo ? { ilustrativa: true as const } : {}),
    p: { tipo: "extrusao", contorno: circulo(0, 0, 2 * rc), furos: [...(furo ? [circulo(0, 0, furo)] : []), ...fixacao.map((f) => circulo(f.y, f.z, f.d))], eixo: "x", de: 0, ate: e },
  }];
  for (let i = 0; i < pas; i++) pecas.push({ nome: `pá ${i + 1}`, cor: COR, ilustrativa: true, p: pa(raio, (360 * i) / pas) });

  return {
    pecas, centroDeMassa: [e / 2, 0, 0], mao: esquerda ? "esquerda" : "direita",
    apoio: {
      blocos: [{ centro: [e / 2, 0, 0], meia: [e / 2, rc, rc], que: "corpo" }, { centro: [(x0 + x1) / 2, 0, 0], meia: [(x1 - x0) / 2, R, R], que: "varredura" }],
      furos: [...fixacao, ...(furo ? [{ x: 0, y: 0, z: 0, d: furo, uso: "eixo" as const }] : [])],
      assento: { ponto: [0, 0, 0], normal: [1, 0, 0] },
      acesso: { direcao: [1, 0, 0], curso: e },
      saidas: [],
      cargas: [{ que: "empuxo", direcao: [1, 0, 0], ponto: [e / 2, 0, 0] }, { que: "torque", direcao: [1, 0, 0], ponto: [e / 2, 0, 0] }],
      ilustrativas: m.ilustrativas, podeFicarFora: true,
    },
  };

  /** Furos do cubo: a lista da ficha ou o círculo completo (Ø, quantidade e PCD); incompleto, sem furo. */
  function furosDaFicha(): Furo[] {
    const lista = r.furos?.v.filter((f) => f.uso === "fixacao");
    if (lista?.length) return lista;
    if ("falta" in m) return [];
    const d = m.tem("furoDiametro"), n = m.tem("furosQuantidade"), pcd = m.tem("furosPcd");
    if (!d || !n || !pcd || !Number.isInteger(n)) return [];
    return Array.from({ length: n }, (_, i): Furo => { const a = (2 * Math.PI * i) / n; return { x: 0, y: (pcd / 2) * Math.cos(a), z: (pcd / 2) * Math.sin(a), d, uso: "fixacao" }; });
  }
};
