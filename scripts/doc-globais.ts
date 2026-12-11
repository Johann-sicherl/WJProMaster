// Documento do roteiro de globos (WJCAD): quadrado com 2 cotas ligadas a "=Vao", Base com campo "=Vao".
// Uso: tsx scripts/doc-globais.ts  → JSON no stdout
import { novoEsboco, type Documento, type FeatureEsboco } from "../src/model";
import { SolverEsboco } from "../src/esboco/solver";
import * as op from "../src/esboco/operacoes";
import { ORIGEM } from "../src/esboco/geometria";

const solver = await SolverEsboco.criar();
const e: FeatureEsboco = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
const a = op.ponto(e, { x: 0, y: 0 }), c = op.ponto(e, { x: 14.5, y: 14.5 });
const [l1, l2] = op.retangulo(e, a, c);
op.restringir(e, { tipo: "coincidente", a, b: ORIGEM });
const POS = [{ x: 7, y: -9 }, { x: 24, y: 7 }]; // textos afastados (o quadrado é pequeno na tela)
[l1, l2].forEach((l, i) => {
  const r = op.restringir(e, { tipo: "distancia", a: l.id, valor: 14.5 }) as unknown;
  const k = (e.restricoes.find((x) => x.id === (typeof r === "string" ? r : (r as { id: string }).id)) ?? e.restricoes[e.restricoes.length - 1]) as { expr?: string; texto?: { x: number; y: number } };
  k.expr = "=Vao";
  k.texto = POS[i];
});
solver.resolver(e);
const doc: Documento = {
  formato: "wjcad", versao: 3, nome: "Globos",
  variaveis: [{ nome: "Vao", expr: "14,5" }],
  features: [
    e,
    { id: "base", nome: "Base", tipo: "extrusao", suprimida: false, operacao: "adicionar", plano: "XZ", deslocamento: 0, centroU: 0, centroV: 0,
      perfil: { tipo: "retangulo", largura: 80, altura: 50, raioCanto: 0 }, profundidade: 14.5 },
  ],
  equacoes: { "base.profundidade": "=Vao" },
};
console.log(JSON.stringify(doc));
