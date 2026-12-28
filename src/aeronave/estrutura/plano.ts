// Plano da Estrutura: junta regras, posições, oco e cortes de cada parte (docs/funcional/estrutura-aeronave.md §4.2,
// passo 1). É a entrada dos motores de malha: E2 (asa) e E3 (fuselagem). Puro, sem kernel nem DOM.
//
//   const { planos, falhas } = planejarEstrutura(e, (id) => ({ nome, forma: formaDaAsa(asa) }));
//   por plano: `cabeOco`/`secaoInterna(secaoDaAsa(forma, z), t)` e `anelInterno(forma, x, t)` dão os anéis do oco,
//   com t = `paredeAoLongo(plano.parede, cavernas).em(posição)`.

import type { P2 } from "../../aerofolios/curva";
import type { Vec3 } from "../../model";
import { desfazerPose } from "../fuselagem";
import type { Pose } from "../tipos";
import { cortar, type ParteImpressa } from "./cortes";
import type { Forma } from "./forma";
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
}

/** A junta no sistema local da fuselagem: eixos paralelos a Z, dados por (x, y); os dois lados são espelhos em Z = 0. */
export interface EncaixeDaJunta {
  tubo: { eixo: P2; furo: number; luva: number };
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

/** Plano de uma parte. Lança `ErroEstrutura` com o motivo quando não cabe. */
export function planejarParte(g: GeralEstrutura, p: EstruturaDaParte, f: Forma): PlanoDaParte {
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
  const longe = [...itens.flatMap((i) => (i.tipo === "caverna" ? [i.em] : [])), ...(asa ? f.z.slice(1, -1) : [])];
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

/** O plano da fuselagem central com a junta de `juntaDaAsa` (mesma forma, pose, folga e parede). Os cortes ainda não desviam dela. */
export function planoDaFuselagemComJunta(p: PlanoDaParte, j: Junta, pose: Pose): PlanoDaParte {
  if (p.forma.tipo !== "fuselagem" || p.tipo !== "casca") throw new ErroEstrutura("A junta desmontável ainda só vale para fuselagem em casca com reforço.");
  const local = (v: Vec3): P2 => { const [x, y] = desfazerPose(pose, v); return [x, y]; }, b = j.parafuso;
  return { ...p, recebe: {
    tubo: { eixo: local(j.tubo.ponta), furo: j.tubo.furo, luva: j.tubo.luva },
    parafuso: { eixo: local(b.cabeca), apoio: Math.abs(b.cabeca[2]), furo: b.furo, disco: b.diametroDaCabeca / 2 + p.parede, passagem: b.diametroDaCabeca / 2 + p.folga },
  } };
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
