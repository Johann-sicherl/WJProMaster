// Corpo aerodinâmico (docs/funcional/aerofolios.md §7.2): dos campos do painel saem recursos comuns, o esboço com a
// metade do perfil simétrico, a Revolução em torno da corda e, com furo traseiro, outro esboço e o corte em revolução.
// A cauda fica na origem e o nariz em −X: mudar a corda no esboço depois não tira o furo da cauda. Sem DOM nem kernel.

import { avaliarBSpline, contornoAerofolio, criarAerofolio, motivoMetade, type GeoAerofolio } from "../esboco/aerofolio";
import { restringir } from "../esboco/operacoes";
import { novaFeature, novoEsboco, novoId, type Feature, type FeatureEsboco, type FeatureRevolucao, type PerfilEsboco } from "../model";
import { ErroAerofolio } from "./curva";

export interface ParamCorpo {
  /** perfil do catálogo, sem escala */
  perfil: PerfilEsboco;
  comprimento: number;
  /** diâmetro na proporção do perfil; senão vale `diametro` e a espessura guardada na peça é escalada */
  travado: boolean;
  diametro: number;
  angulo: number;
  furo: { ativo: boolean; diametro: number; profundidade: number };
  /** expressões ("=…") dos campos que têm onde ficar depois: comprimento (cota da corda) */
  expr: Record<string, string>;
  /** ids fixos dos recursos, para o painel refazer sem trocar referências */
  ids: { esboco: string; revolucao: string; esbocoFuro: string; corte: string };
}

export function corpoPadrao(perfil: PerfilEsboco): ParamCorpo {
  const p: ParamCorpo = {
    perfil: { nome: perfil.nome, extradorso: perfil.extradorso, intradorso: perfil.intradorso },
    comprimento: 200, travado: true, diametro: 0, angulo: 360, furo: { ativo: false, diametro: 6, profundidade: 20 }, expr: {},
    ids: { esboco: novoId(), revolucao: novoId(), esbocoFuro: novoId(), corte: novoId() },
  };
  p.diametro = diametroCorpo(p);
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

/** Perfil que vai para a peça: no diâmetro livre, com y escalado e o nome dizendo isso. */
export function perfilDoCorpo(p: ParamCorpo): PerfilEsboco {
  const k = p.travado ? 1 : p.diametro / (proporcaoCorpo(p.perfil) * p.comprimento);
  if (Math.abs(k - 1) < 1e-9) return p.perfil;
  const lado = (l: [number, number][]) => l.map(([x, y]): [number, number] => [x, y * k]);
  return {
    nome: `${p.perfil.nome} (espessura escalada para ${mm((100 * p.diametro) / p.comprimento)} %)`,
    extradorso: lado(p.perfil.extradorso), intradorso: lado(p.perfil.intradorso),
  };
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
  const arqueado = motivoMetade(p.perfil);
  if (arqueado) return `O corpo aerodinâmico gira meio perfil em torno da corda. ${arqueado}`;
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
  // fuga original: a mínima de 0,8 mm é para a borda fina da asa e mudaria o diâmetro pedido
  const n = criarAerofolio({ x: -L, y: 0 }, { x: 0, y: 0 }, perfilDoCorpo(p), novoId, { metade: true, fugaMinima: 0 });
  e.pontos.push(...n.pontos);
  e.geos.push(...n.geos);
  const [ba, bf] = n.pontos;
  restringir(e, { tipo: "coincidente", a: bf.id, b: "origem" });
  restringir(e, { tipo: "horizontal", a: n.geos[0].id });
  restringir(e, { tipo: "distancia", a: ba.id, b: bf.id, valor: L, ...(p.expr.comprimento && { expr: p.expr.comprimento }) });
  // sem `eixo`: a Revolução usa a linha de construção do esboço, que é a corda
  const fs: Feature[] = [e, rev(p.ids.revolucao, "Corpo aerodinâmico", e, { operacao: "adicionar", angulo: p.angulo })];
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
