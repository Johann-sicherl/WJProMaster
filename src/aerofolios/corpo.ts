// Corpo aerodinâmico (docs/funcional/aerofolios.md §7.2): dos campos do painel saem recursos comuns, em uma de duas formas.
// Revolução: esboço com a metade do perfil simétrico, Revolução em torno da corda e, com furo traseiro, outro esboço e o
// corte em revolução. Extrusão plano médio: esboço com o perfil inteiro, visto de lado, e Extrusão simétrica na largura.
// A cauda fica na origem e o nariz em −X: mudar a corda no esboço depois não tira o furo da cauda. Sem DOM nem kernel.

import { avaliarBSpline, contornoAerofolio, criarAerofolio, FUGA_PADRAO, motivoMetade, type GeoAerofolio } from "../esboco/aerofolio";
import { restringir } from "../esboco/operacoes";
import { novaFeature, novoEsboco, novoId, type Feature, type FeatureEsboco, type FeatureExtrusao, type FeatureRevolucao, type PerfilEsboco } from "../model";
import { ErroAerofolio } from "./curva";

export type FormaCorpo = "revolucao" | "extrusao";

export interface ParamCorpo {
  forma: FormaCorpo;
  /** perfil do catálogo, sem escala */
  perfil: PerfilEsboco;
  comprimento: number;
  /** diâmetro (ou altura) na proporção do perfil; senão vale o valor digitado e o y do perfil guardado é escalado */
  travado: boolean;
  diametro: number;
  /** extrusão: altura total do contorno (yMáx − yMín), largura total (metade para cada lado) e fuga mínima */
  altura: number;
  largura: number;
  fuga: number;
  angulo: number;
  furo: { ativo: boolean; diametro: number; profundidade: number };
  /** expressões ("=…") dos campos que têm onde ficar depois: comprimento (cota da corda) */
  expr: Record<string, string>;
  /** ids fixos dos recursos, para o painel refazer sem trocar referências */
  ids: { esboco: string; solido: string; esbocoFuro: string; corte: string };
}

export function corpoPadrao(perfil: PerfilEsboco): ParamCorpo {
  const p: ParamCorpo = {
    forma: motivoMetade(perfil) ? "extrusao" : "revolucao",
    perfil: { nome: perfil.nome, extradorso: perfil.extradorso, intradorso: perfil.intradorso },
    comprimento: 200, travado: true, diametro: 0, altura: 0, largura: 0, fuga: FUGA_PADRAO, angulo: 360,
    furo: { ativo: false, diametro: 6, profundidade: 20 }, expr: {},
    ids: { esboco: novoId(), solido: novoId(), esbocoFuro: novoId(), corte: novoId() },
  };
  p.diametro = diametroCorpo(p);
  p.altura = alturaCorpo(p);
  p.largura = Math.max(1, Math.round(p.altura));
  return p;
}

const mm = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Raio do perfil (corda 1) em pontos da curva exata, do nariz à cauda. */
function raios(perfil: PerfilEsboco): { x: number; y: number }[] {
  const g: GeoAerofolio = { id: "", tipo: "aerofolio", ba: "", bf: "", perfil, metade: true, fugaMinima: 0 };
  const cima = contornoAerofolio(g, { x: 0, y: 0 }, { x: 1, y: 0 }, false)[0].trecho;
  return cima.tipo === "bspline" ? avaliarBSpline(cima, 8) : [cima.a, cima.b];
}

/** Espessura máxima relativa do corpo (diâmetro ÷ comprimento) do perfil sem escala. */
export const proporcaoCorpo = (perfil: PerfilEsboco) => 2 * Math.max(...raios(perfil).map((q) => q.y));

export const diametroCorpo = (p: ParamCorpo) => (p.travado ? proporcaoCorpo(p.perfil) * p.comprimento : p.diametro);

function escalarY(perfil: PerfilEsboco, k: number): PerfilEsboco {
  const lado = (l: [number, number][]) => l.map(([x, y]): [number, number] => [x, y * k]);
  return { nome: perfil.nome, extradorso: lado(perfil.extradorso), intradorso: lado(perfil.intradorso) };
}

/** Altura total do contorno (yMáx − yMín) do perfil inteiro na corda `corda`, já com a fuga mínima aberta. */
export function alturaContorno(perfil: PerfilEsboco, corda: number, fuga: number): number {
  const g: GeoAerofolio = { id: "", tipo: "aerofolio", ba: "", bf: "", perfil, fugaMinima: fuga };
  const ys = contornoAerofolio(g, { x: 0, y: 0 }, { x: corda, y: 0 }, false)
    .flatMap(({ trecho: t }) => (t.tipo === "linha" ? [t.a, t.b] : avaliarBSpline(t, 16))).map((q) => q.y);
  return Math.max(...ys) - Math.min(...ys);
}

export const alturaCorpo = (p: ParamCorpo) => (p.travado && p.comprimento > 0 ? alturaContorno(p.perfil, p.comprimento, p.fuga) : p.altura);

/** Fator de y para o contorno ter a altura pedida (secante: a fuga aberta não escala junto com o perfil). */
function fatorAltura(p: ParamCorpo): number {
  const h = (k: number) => alturaContorno(escalarY(p.perfil, k), p.comprimento, p.fuga) - p.altura;
  let k0 = 1, h0 = h(1), k1 = p.altura / (h0 + p.altura);
  for (let i = 0; i < 20 && Math.abs(k1 - k0) > 1e-12; i++) {
    const h1 = h(k1);
    if (Math.abs(h1) < 1e-7 || h1 === h0) break;
    [k0, h0, k1] = [k1, h1, Math.max(1e-6, k1 - (h1 * (k1 - k0)) / (h1 - h0))];
  }
  return k1;
}

/** Perfil que vai para a peça: no diâmetro ou altura livre, com y escalado e o nome dizendo isso. */
export function perfilDoCorpo(p: ParamCorpo): PerfilEsboco {
  const extr = p.forma === "extrusao";
  const k = p.travado ? 1 : extr ? fatorAltura(p) : p.diametro / (proporcaoCorpo(p.perfil) * p.comprimento);
  if (Math.abs(k - 1) < 1e-6) return p.perfil;
  const q = escalarY(p.perfil, k), pct = mm((100 * (extr ? p.altura : p.diametro)) / p.comprimento);
  return { ...q, nome: `${p.perfil.nome} (${extr ? "altura" : "espessura"} escalada para ${pct} %)` };
}

/** Distância da cauda até a boca do furo: onde o corpo fica mais fino que o furo, o corte leva a ponta. */
export function recuoDoFuro(p: ParamCorpo): number {
  const l = raios(perfilDoCorpo(p)), r = p.furo.diametro / 2 / p.comprimento;
  for (let i = l.length - 1; i > 0; i--) {
    if (l[i].y >= r) return (1 - l[i].x) * p.comprimento;
    if (l[i - 1].y >= r) return (1 - (l[i].x + ((l[i - 1].x - l[i].x) * (r - l[i].y)) / (l[i - 1].y - l[i].y))) * p.comprimento;
  }
  return p.comprimento;
}

/** Motivo para não montar o corpo; null = pode. */
export function erroCorpo(p: ParamCorpo): string | null {
  if (p.forma === "extrusao") {
    if (!(p.comprimento > 0)) return "O comprimento precisa ser maior que zero.";
    if (!(p.largura > 0)) return "A largura precisa ser maior que zero.";
    if (!(p.fuga >= 0)) return "O bordo de fuga não pode ser negativo (0 = original).";
    if (!p.travado && !(p.altura > 0 && p.altura > p.fuga)) return `A altura precisa ser maior que zero e que o bordo de fuga (${mm(p.fuga)} mm).`;
    return null;
  }
  const arqueado = motivoMetade(p.perfil);
  if (arqueado) return `A Revolução gira meio perfil em torno da corda e só vale para perfil simétrico, e "${p.perfil.nome}" é arqueado. Troque o perfil ou use a Forma Extrusão plano médio.`;
  if (!(p.comprimento > 0)) return "O comprimento precisa ser maior que zero.";
  if (!p.travado && !(p.diametro > 0)) return "O diâmetro máximo precisa ser maior que zero.";
  if (!(p.angulo > 0 && p.angulo <= 360)) return "O ângulo vai de mais de 0° até 360°.";
  if (!p.furo.ativo) return null;
  const d = diametroCorpo(p);
  if (!(p.furo.diametro > 0 && p.furo.profundidade > 0)) return "Furo traseiro: diâmetro e profundidade precisam ser maiores que zero.";
  if (p.furo.diametro >= d) return `Furo traseiro: o diâmetro (${mm(p.furo.diametro)} mm) precisa ser menor que o do corpo (${mm(d)} mm).`;
  const x = 1 - (recuoDoFuro(p) + p.furo.profundidade) / p.comprimento, l = raios(perfilDoCorpo(p));
  const i = l.findIndex((q) => q.x >= x);
  if (x <= 0 || i < 1 || l[i - 1].y * p.comprimento <= p.furo.diametro / 2) return "Furo traseiro: a profundidade atravessa o nariz do corpo. Diminua a profundidade ou o diâmetro.";
  return null;
}

/** Os recursos do corpo, na ordem da árvore. Erro com o motivo quando os campos não servem. */
export function montarCorpo(p: ParamCorpo): Feature[] {
  const erro = erroCorpo(p);
  if (erro) throw new ErroAerofolio(erro);
  const esb = (id: string, nome: string): FeatureEsboco => ({ ...novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 }), id, nome });
  const rev = (id: string, nome: string, e: FeatureEsboco, x: Partial<FeatureRevolucao>) =>
    ({ ...(novaFeature("revolucao", 1) as FeatureRevolucao), id, nome, esboco: e.id, ...x });
  const L = p.comprimento;
  const e = esb(p.ids.esboco, "Perfil do corpo");
  // Revolução: fuga original, porque os 0,8 mm da borda fina da asa mudariam o diâmetro pedido
  const extr = p.forma === "extrusao";
  const n = criarAerofolio({ x: -L, y: 0 }, { x: 0, y: 0 }, perfilDoCorpo(p), novoId, { metade: !extr, fugaMinima: extr ? p.fuga : 0 });
  e.pontos.push(...n.pontos);
  e.geos.push(...n.geos);
  const [ba, bf] = n.pontos;
  restringir(e, { tipo: "coincidente", a: bf.id, b: "origem" });
  restringir(e, { tipo: "horizontal", a: n.geos[0].id });
  restringir(e, { tipo: "distancia", a: ba.id, b: bf.id, valor: L, ...(p.expr.comprimento && { expr: p.expr.comprimento }) });
  if (extr) {
    return [e, {
      ...(novaFeature("extrusao", 1) as FeatureExtrusao), id: p.ids.solido, nome: "Corpo aerodinâmico", esboco: e.id,
      operacao: "adicionar", profundidade: p.largura, condicao: { tipo: "planoMedio", dist: 0 },
    }];
  }
  // sem `eixo`: a Revolução usa a linha de construção do esboço, que é a corda
  const fs: Feature[] = [e, rev(p.ids.solido, "Corpo aerodinâmico", e, { operacao: "adicionar", angulo: p.angulo })];
  if (!p.furo.ativo) return fs;

  const f = esb(p.ids.esbocoFuro, "Perfil do furo traseiro");
  const x0 = -(recuoDoFuro(p) + p.furo.profundidade), folga = Math.max(1, L / 50), r = p.furo.diametro / 2;
  const [a, b, c, d] = [[x0, 0], [x0, r], [folga, r], [folga, 0]].map(([x, y]) => ({ id: novoId(), x, y }));
  f.pontos.push(a, b, c, d);
  const linha = (p1: string, p2: string, construcao?: boolean) => {
    const id = novoId();
    f.geos.push({ id, tipo: "linha", p1, p2, ...(construcao && { construcao }) });
    return id;
  };
  linha(a.id, d.id, true);
  const fundo = linha(a.id, b.id), lado = linha(b.id, c.id), boca = linha(c.id, d.id), eixo = linha(d.id, a.id);
  restringir(f, { tipo: "horizontal", a: eixo });
  restringir(f, { tipo: "horizontal", a: lado });
  restringir(f, { tipo: "vertical", a: fundo });
  restringir(f, { tipo: "vertical", a: boca });
  restringir(f, { tipo: "coincidente", a: "origem", b: eixo });
  restringir(f, { tipo: "distancia", a: fundo, valor: r });
  restringir(f, { tipo: "distanciaH", a: a.id, b: "origem", valor: -x0 });
  restringir(f, { tipo: "distanciaH", a: "origem", b: d.id, valor: folga });
  return [...fs, f, rev(p.ids.corte, "Furo traseiro", f, { operacao: "cortar", angulo: 360 })];
}
