// Plano da Estrutura: junta regras, posições, oco e cortes de cada parte (docs/funcional/estrutura-aeronave.md §4.2,
// passo 1). É a entrada dos motores de malha: E2 (asa) e E3 (fuselagem). Puro, sem kernel nem DOM.
//
//   const { planos, falhas } = planejarEstrutura(e, (id) => ({ nome, forma: formaDaAsa(asa) }));
//   por plano: `cabeOco`/`secaoInterna(secaoDaAsa(forma, z), t)` e `anelInterno(forma, x, t)` dão os anéis do oco,
//   com t = `paredeAoLongo(plano.parede, cavernas).em(posição)`.

import type { P2 } from "../../aerofolios/curva";
import type { Vec3 } from "../../model";
import { desfazerPose, meiaLarguraEm } from "../fuselagem";
import type { Pose } from "../tipos";
import { cortar, type ParteImpressa } from "./cortes";
import { pontasDaFerramenta, type Forma, type FormaFuselagem } from "./forma";
import { REGRAS_JUNTA, type Junta } from "./junta";
import { itensDaParte, trelicaDaFuselagem, tubosDaAsa, type Item, type Medidas, type TuboPosicionado } from "./posicoes";
import { ErroEstrutura, erroDaEstrutura, erroDaParte, espacoUtil, estruturaDaPartePadrao, impressora, mm, posicaoDaMarca, REGRAS } from "./regras";
import { medidaDaSecao, trechosOcos } from "./secao";
import type { EstruturaDaParte, FeatureEstrutura, TipoEstrutura } from "./tipos";

/** Campos gerais que a conta usa. */
export type GeralEstrutura = Pick<FeatureEstrutura, "tipoEstrutura" | "impressora" | "filete" | "paredes" | "folga">;

export interface PlanoDaParte {
  parte: string;
  tipo: TipoEstrutura;
  forma: Forma;
  /** mm, perpendicular à pele */
  parede: number;
  /** do encaixe entre partes, mm por lado */
  folga: number;
  itens: Item[];
  tubos: TuboPosicionado[];
  /** onde há oco, ao longo do eixo; no resto a parte é maciça */
  ocos: [number, number][];
  cortes: number[];
  partes: ParteImpressa[];
  avisos: string[];
  /** a raiz segue a fuselagem (`planoComJunta`); ausente = raiz reta em `de` */
  junta?: Junta;
  /** a fuselagem recebe a junta (`planoDaFuselagemComJunta`) */
  recebe?: EncaixeDaJunta;
  /** lugares, além das cavernas, de que o corte automático foge (a junta da asa): quem refaz os cortes também precisa deles */
  evitar?: number[];
}

/** A junta no sistema local da fuselagem: eixos paralelos a Z, dados por (x, y); os dois lados são espelhos em Z = 0. */
export interface EncaixeDaJunta {
  /** `dentro`: |Z| da boca de cada luva; `boca`: quanto o funil abre no raio */
  tubo: { eixo: P2; furo: number; luva: number; dentro: number; boca: number };
  /** `apoio`: |Z| do apoio da cabeça; `disco` e `passagem`: raios do reforço e do caminho da cabeça e da chave */
  parafuso: { eixo: P2; apoio: number; furo: number; disco: number; passagem: number };
}

/** Medidas de uma parte: as da mão ou, sem elas, as da regra. */
export function medidasDaParte(g: GeralEstrutura, p: EstruturaDaParte, f: Forma): Medidas {
  const tipo = p.tipoEstrutura ?? g.tipoEstrutura, T = REGRAS.trelica, t = g.paredes * g.filete;
  let altura: number = REGRAS.altura;
  if (f.tipo === "asa") { const u = f.ext.length - 1, l = f.ext[u]; altura = Math.min(altura, REGRAS.alturaNaCorda * (l[l.length - 1][0] - l[0][0])); }
  return { tipo, parede: tipo === "trelica" && f.tipo === "fuselagem" ? T.parede : t, nervura: tipo === "trelica" ? T.nervura : t, passo: p.passo ?? REGRAS.passo, altura: p.altura ?? altura };
}

/** Pontos de `a` a `b` tão juntos que nenhum corte cabe entre eles. */
export function lugaresDoTrecho(a: number, b: number): number[] {
  const n = Math.max(1, Math.ceil((b - a) / (REGRAS.luva.comprimento + REGRAS.longeDoCorte)));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** Plano de uma parte; os cortes automáticos também fogem de `evitar`. Lança `ErroEstrutura` com o motivo quando não cabe. */
export function planejarParte(g: GeralEstrutura, p: EstruturaDaParte, f: Forma, evitar: number[] = []): PlanoDaParte {
  const erro = erroDaEstrutura({ ...g, partes: [] }) ?? erroDaParte(p);
  if (erro) throw new ErroEstrutura(erro);
  const m = medidasDaParte(g, p, f), avisos: string[] = [], asa = f.tipo === "asa";
  const ocos = trechosOcos(f, m.parede);
  if (!ocos.length) throw new ErroEstrutura(`Não cabe oco com parede de ${mm(m.parede)}: a maior seção é fina demais. No começo ela ${medidaDaSecao(f, f.de)}.`, m.tipo === "trelica");
  if (asa && ocos[0][0] > f.de + 1e-6) throw new ErroEstrutura(`Não cabe oco com parede de ${mm(m.parede)} na raiz: a seção ${medidaDaSecao(f, f.de)}.`);
  // a asa semimonocoque precisa de caverna até a ponta; a fuselagem deixa de fora as que não cabem
  if (asa && m.tipo === "semimonocoque") {
    const cabe = trechosOcos(f, m.parede + m.altura);
    if (cabe.length !== 1 || cabe[0][1] < f.ate - 1e-6) throw new ErroEstrutura(`Semimonocoque não cabe: a ponta ${medidaDaSecao(f, f.ate)}, e a caverna de ${mm(m.altura)} não deixa miolo livre. Use a casca com reforço.`, true);
    const livre = trechosOcos(f, m.parede + REGRAS.almas.altura), fim = livre.length ? livre[livre.length - 1][1] : f.de;
    if (fim < f.ate - 1e-6) avisos.push(`Nos últimos ${mm(f.ate - fim)} da ponta os reforçadores de cima e de baixo se encontram: ali eles vão de um lado ao outro.`);
  }
  const cheio = f.ate - ocos[ocos.length - 1][1];
  if (asa && cheio > 1e-6) avisos.push(`Os últimos ${mm(cheio)} da ponta saem maciços: a seção é fina demais para o oco.`);
  if (ocos.length > 1) avisos.push(`O oco se interrompe a ${mm(ocos[0][1] - f.de)} do começo: ali a seção é fina demais.`);
  if (asa && f.sobra) avisos.push(`A ponta arredondada (${mm(f.sobra)}) sai maciça.`);
  if (g.paredes === 1 && m.tipo !== "trelica") avisos.push("Parede de um filete: no WJSlicer3D, use o gerador de paredes \"largura variável\"; no clássico falta material.");
  if (p.aberturas.length) avisos.push(p.aberturas.length > 1 ? `${p.aberturas.length} aberturas ainda não são geradas.` : "A abertura ainda não é gerada.");
  if (p.tubos.length && !asa) throw new ErroEstrutura("O tubo só vale para asa.");

  const aMao = p.cortes.map((c) => posicaoDaMarca(c, f.de, f.ate));
  const r = itensDaParte(f, p, m, aMao), itens = r.itens;
  if (m.tipo === "semimonocoque" && !itens.some((i) => i.tipo === "caverna") && !p.itens.some((i) => i.suprimido)) throw new ErroEstrutura(`Semimonocoque não cabe: nenhuma caverna entra nesta parte, de ${mm(f.ate - f.de)}. Use a casca com reforço ou diminua o passo.`, true);
  const longe = [...itens.flatMap((i) => (i.tipo === "caverna" ? [i.em] : [])), ...(asa ? f.z.slice(1, -1) : []), ...evitar];
  const LONGE = REGRAS.luva.comprimento + REGRAS.longeDoCorte, moveis = asa ? f.moveis ?? [] : [];
  // onde o recorte começa e acaba a seção muda: a luva não entra
  for (const s of moveis) for (const [a, b] of pontasDaFerramenta(s, s.abertura)) {
    longe.push(...lugaresDoTrecho(a, b));
    const c = aMao.find((x) => x > a - LONGE + 1e-9 && x < b + LONGE - 1e-9);
    if (c !== undefined) throw new ErroEstrutura(`O corte a ${mm(c - f.de)} da raiz cai na ponta do recorte do ${s.nome}. Ponha o corte até ${mm(Math.floor(a - LONGE - f.de))} ou a partir de ${mm(Math.ceil(b + LONGE - f.de))} da raiz.`);
  }
  const c = cortar(f, espacoUtil(impressora(g.impressora)), longe, aMao);
  if (m.tipo === "trelica" && !asa) {
    itens.push(...trelicaDaFuselagem(f, c.partes, (id) => !!r.ajuste(id)?.suprimido));
    avisos.push("Treliça na fuselagem: confira se não sobram barras soltas onde a seção é pequena.");
  }
  return { parte: p.parte, tipo: m.tipo, forma: f, parede: m.parede, folga: g.folga, itens, tubos: asa ? tubosDaAsa(f, p.tubos, m.parede, g.filete) : [], ocos, cortes: c.cortes, partes: c.partes, avisos: [...avisos, ...r.avisos, ...c.avisos, ...r.orfaos()] };
}

/** Até onde a junta mexe na meia asa: fim do castelo da porca (Z local, mm), com a folga da ponta do parafuso e o fundo. */
export const fimDoCastelo = (p: PlanoDaParte, j: Junta) => j.parafuso.ponta[2] + p.folga + p.parede;

/**
 * O plano da asa principal com a junta de `juntaDaAsa` (mesma forma, folga e parede): o tubo dela passa a ser o da asa.
 * Lança `ErroEstrutura` quando a asa já tem tubo próprio ou há corte em cima da junta.
 */
export function planoComJunta(p: PlanoDaParte, j: Junta): PlanoDaParte {
  if (p.forma.tipo !== "asa" || p.tipo !== "casca") throw new ErroEstrutura("A junta desmontável ainda só vale para asa em casca com reforço.");
  if (p.tubos.length) throw new ErroEstrutura("Com a junta desmontável, o tubo da asa é o da junta. Tire os tubos da asa.");
  const t = j.tubo, { de, ate } = p.forma, fim = Math.max(fimDoCastelo(p, j), j.lado.max + p.folga + REGRAS_JUNTA.parafuso.reforco), livre = fim + REGRAS.luva.base + REGRAS.longeDoCorte;
  if (fim >= ate) throw new ErroEstrutura(`A junta ocupa a asa até ${mm(fim - de)} da raiz, e ela tem ${mm(ate - de)}.`);
  const corte = p.cortes.find((c) => c < livre);
  if (corte !== undefined) throw new ErroEstrutura(`O corte a ${mm(corte - de)} da raiz cai em cima da junta. Ponha o primeiro corte a ${mm(livre - de)} ou mais.`);
  // a cavidade fecha `folga` acima da porca, e a parte começa `folga` além da fuselagem
  const pausa = j.parafuso.porca[2] + j.parafuso.alturaDaPorca - j.lado.min;
  return {
    ...p, junta: j, tubos: [{ id: 1, diametro: t.diametro, furo: t.furo, luva: t.luva, de: [...t.eixo, de], ate: [...t.eixo, t.ponta[2]], pele: t.pele }],
    avisos: [...p.avisos, `Pause a impressão da raiz da asa a ${mm(pausa)} da mesa e ponha a porca ${j.parafuso.medida} na cavidade: depois ela fica presa.`, ...j.avisos],
  };
}

/** A junta no sistema da fuselagem, e o trecho de X que os cortes deixam livre. */
function encaixeDaJunta(f: FormaFuselagem, p: PlanoDaParte, j: Junta, pose: Pose): { recebe: EncaixeDaJunta; livre: [number, number] } {
  const local = (v: Vec3): P2 => { const [x, y] = desfazerPose(pose, v); return [x, y]; }, b = j.parafuso, t = j.tubo, L = REGRAS.luva;
  const eixo = local(t.ponta), eixoB = local(b.cabeca), apoio = Math.abs(b.cabeca[2]), disco = b.diametroDaCabeca / 2 + p.parede;
  const pele = (x: number, y: number) => meiaLarguraEm(f.pele, x, y) ?? 0, meia = pele(...eixo);
  // medida no eixo: na parede inclinada, um lado da luva fica mais curto e o outro mais comprido
  const comprimento = Math.min(REGRAS_JUNTA.luva * t.diametro, REGRAS_JUNTA.luvaNaLargura * meia), dentro = meia - comprimento;
  // com a folga do furo, o tubo entra torto e chega ao outro lado fora do eixo: a boca pega esse desvio
  const boca = Math.min(comprimento / 2, ((t.furo - t.diametro) * (2 * dentro + comprimento)) / comprimento);
  const tubo = { eixo, furo: t.furo, luva: t.luva, dentro, boca }, rTubo = t.luva / 2 + boca;
  /** onde o pé de uma peça de raio `r` acaba: desce 1 mm para cada mm até a parede dali */
  const pe = ([x, y]: P2, r: number, z: number) => {
    let desce = 0;
    while (x - r - desce > f.de && [-1, -0.5, 0, 0.5, 1].some((c) => pele(x - r - desce, y + c * r) > z + desce)) desce += 0.25;
    return x - r - desce;
  };
  const pes = [pe(eixo, rTubo, dentro), pe(eixoB, disco, apoio)];
  // a frente do corte raspa as nervuras além da luva: isso também fica antes da junta
  const nervura = Math.max(0, ...p.itens.map((i) => (i.tipo === "nervura" ? i.altura ?? 0 : 0))), raspa = Math.max(0, p.folga + REGRAS.rampa * nervura + 1 - REGRAS.longeDoCorte);
  return {
    recebe: { tubo, parafuso: { eixo: eixoB, apoio, furo: b.furo, disco, passagem: b.diametroDaCabeca / 2 + p.folga } },
    livre: [Math.max(f.de, Math.min(...pes) - raspa) - L.comprimento - REGRAS.longeDoCorte, Math.max(eixo[0] + rTubo, eixoB[0] + disco) + L.comprimento + REGRAS.longeDoCorte],
  };
}

/** O plano da fuselagem central com a junta de `juntaDaAsa` (mesma forma, pose, folga e parede); os cortes desviam dela. */
export function planoDaFuselagemComJunta(g: GeralEstrutura, linha: EstruturaDaParte, f: Forma, j: Junta, pose: Pose): PlanoDaParte {
  const p = planejarParte(g, linha, f);
  if (f.tipo !== "fuselagem" || p.tipo !== "casca") throw new ErroEstrutura("A junta desmontável ainda só vale para fuselagem em casca com reforço.");
  const { recebe, livre: [a, b] } = encaixeDaJunta(f, p, j, pose), emCima = p.cortes.find((c) => c > a + 1e-9 && c < b - 1e-9);
  const d = REGRAS.luva.comprimento + REGRAS.longeDoCorte, n = Math.max(1, Math.ceil((b - a - 2 * d) / d)), evitar = Array.from({ length: n + 1 }, (_, i) => a + d + ((b - a - 2 * d) * i) / n);
  if (emCima === undefined) return { ...p, recebe, evitar };
  if (linha.cortes.length) throw new ErroEstrutura(`O corte a ${mm(emCima - f.de)} do nariz cai em cima da junta da asa. Ponha o corte até ${mm(a - f.de)} ou a partir de ${mm(b - f.de)}.`);
  try { return { ...planejarParte(g, linha, f, evitar), recebe, evitar }; }
  catch (x) { throw x instanceof ErroEstrutura ? new ErroEstrutura(`Com a junta da asa, que ocupa de ${mm(a + d - f.de)} a ${mm(b - d - f.de)} do nariz: ${x.message}`) : x; }
}

export interface FalhaDaParte { parte: string; motivo: string; oferecerCasca: boolean }

/**
 * Todas as partes da aeronave: a que falha não derruba as outras. `partes` = o que existe na árvore; a parte sem linha
 * em `e.partes` sai pela regra, e a linha de uma parte que não existe mais vira falha.
 */
export function planejarEstrutura(e: GeralEstrutura & Pick<FeatureEstrutura, "partes">, partes: { id: string; forma: () => Forma }[]): { planos: PlanoDaParte[]; falhas: FalhaDaParte[] } {
  const planos: PlanoDaParte[] = [], falhas: FalhaDaParte[] = [];
  for (const { id, forma } of partes) {
    try { planos.push(planejarParte(e, e.partes.find((p) => p.parte === id) ?? estruturaDaPartePadrao(id), forma())); }
    catch (x) { falhas.push({ parte: id, motivo: x instanceof Error ? x.message : String(x), oferecerCasca: x instanceof ErroEstrutura && x.oferecerCasca }); }
  }
  for (const p of e.partes) if (!partes.some((x) => x.id === p.parte)) falhas.push({ parte: p.parte, motivo: "Esta parte não existe mais na aeronave; as mudanças feitas nela não valem.", oferecerCasca: false });
  return { planos, falhas };
}
