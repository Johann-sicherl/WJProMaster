// Regras do amparo (docs/global/componentes-aeromodelo.md §5.2, §5.5 e §5.8) e as recusas que não dependem da posição. Puro.
// Todos os valores são escolha nossa, a ensaiar em peça de teste: não é cálculo estrutural.

import { CAMPOS, faltaPara } from "../../../componentes/campos";
import type { Categoria } from "../../../componentes/tipos";
import type { Forma } from "../forma";
import { ErroEstrutura, mm, REGRAS } from "../regras";
import type { AjusteAmparo, ComponenteAmparado, Fixacao, TipoAmparo } from "./tipos";

export const REGRAS_AMPARO = {
  /** filetes: parede mínima do amparo, placa da parede de fogo, fundo da bandeja */
  filetes: { parede: 2, paredeDeFogo: 8, fundo: 4 },
  /** filetes em volta de um furo: abaixo de `minimo` recusa, abaixo de `bom` avisa */
  emVoltaDoFuro: { minimo: 2, bom: 4 },
  /** somado ao nominal da rosca; furo sem rosca na ficha já é a medida de passagem (mm) */
  furoDaRosca: 0.3,
  /** altura do berço sob as abas do servo (mm) */
  montante: 6,
  /** vão de ar sob o ESC (mm) */
  vaoDoEsc: 3,
  /** onde a placa encosta: ao longo do eixo e da pele para dentro (mm) */
  batente: { comprimento: 2, altura: 2 },
  /** saia atrás da placa, junto da pele (mm) */
  saia: 8,
  /** ° entre o eixo do motor e o da fuselagem */
  inclinacaoDoMotor: 15,
  folga: { bercoServo: 0.3, paredeDeFogo: 0.3, nacele: 0.3, bandejaBateria: 1, bandejaEsc: 3, apoioReceptor: 1 } satisfies Record<TipoAmparo, number>,
} as const;

/** Do corte à faixa do amparo: o mesmo da caverna, a luva + 5 mm. */
export const LONGE_DO_AMPARO = REGRAS.luva.comprimento + REGRAS.longeDoCorte;

export const NOMES_AMPARO: Record<TipoAmparo, string> = {
  bercoServo: "Berço de servo", paredeDeFogo: "Parede de fogo", nacele: "Nacele", bandejaBateria: "Bandeja de bateria", bandejaEsc: "Bandeja de ESC", apoioReceptor: "Apoio de receptor",
};
const FIXACOES: Record<TipoAmparo, Fixacao[]> = {
  bercoServo: ["parafuso", "inserto"], paredeDeFogo: ["parafuso", "inserto"], nacele: ["parafuso", "inserto"],
  bandejaBateria: ["cinta"], bandejaEsc: ["cinta", "parafuso", "inserto"], apoioReceptor: ["cinta", "parafuso", "inserto"],
};

/** O amparo de cada categoria; null = não tem (é montado noutro componente ou na superfície móvel). */
export function tipoDoAmparo(c: Categoria, onde: Forma["tipo"]): TipoAmparo | null {
  switch (c) {
    case "servo": return "bercoServo";
    case "motorEletrico": return onde === "asa" ? "nacele" : "paredeDeFogo";
    case "bateria": return "bandejaBateria";
    case "esc": return "bandejaEsc";
    case "receptor": return "apoioReceptor";
    case "motorCombustao": case "turbina": throw new ErroEstrutura("Motor a combustão e turbina ainda não têm amparo.");
    default: return null;
  }
}

/** Medida que manda na fixação e não tem fonte, ou saiu de proporção de desenho, recusa: nunca vira furo (§2.3). */
export function conferirFicha({ ficha, apoio }: Pick<ComponenteAmparado, "ficha" | "apoio">) {
  const campos = CAMPOS[ficha.categoria], falta = faltaPara(ficha, "apoio");
  for (const k of apoio.ilustrativas) {
    const c = campos[k];
    if (c && (c.exige === "apoio" || c.grupo === "fixacao") && !falta.includes(c.rotulo)) falta.push(c.rotulo);
  }
  if (falta.length) throw new ErroEstrutura(`Falta medida com fonte: ${falta.join("; ")}. Complete com a sua medida para ter o amparo.`);
  if ((ficha.categoria === "servo" || ficha.categoria === "motorEletrico") && !apoio.furos.some((f) => f.uso === "fixacao")) throw new ErroEstrutura("A ficha não diz onde ficam os furos de fixação.");
}

export interface MedidasDoAmparo { folga: number; parede: number; /** material atrás do assento */ espessura: number; fixacao: Fixacao; avisos: string[] }

const entre = (v: number, a: number, b: number) => Number.isFinite(v) && v >= a && v <= b;

/** Medidas da mão ou, sem elas, as da regra. */
export function medidasDoAmparo(tipo: TipoAmparo, a: AjusteAmparo | undefined, filete: number, temFuros: boolean): MedidasDoAmparo {
  const R = REGRAS_AMPARO, placa = tipo === "paredeDeFogo" || tipo === "nacele", minimo = R.filetes.parede * filete, avisos: string[] = [];
  const folga = a?.folga ?? R.folga[tipo];
  if (!entre(folga, 0, 10)) throw new ErroEstrutura("A folga em volta do componente vai de 0 a 10 mm por lado.");
  let parede = a?.parede ?? (placa ? R.filetes.paredeDeFogo : R.filetes.parede) * filete;
  if (!entre(parede, minimo - 1e-9, 20)) throw new ErroEstrutura(`A parede do amparo vai de ${mm(minimo)} (${R.filetes.parede} filetes) a 20 mm.`);
  const inteira = Math.ceil(parede / filete - 1e-6) * filete;
  if (inteira - parede > 1e-6) avisos.push(`A parede do amparo passou de ${mm(parede)} para ${mm(inteira)}: ela é múltipla do filete.`);
  parede = inteira;

  const fixacao = a?.fixacao ?? (tipo === "bercoServo" || placa ? "parafuso" : "cinta");
  if (!FIXACOES[tipo].includes(fixacao)) throw new ErroEstrutura(`${NOMES_AMPARO[tipo]} não aceita a fixação "${fixacao}". Use ${FIXACOES[tipo].join(" ou ")}.`);
  if (fixacao !== "cinta" && !temFuros) throw new ErroEstrutura("A ficha não diz onde ficam os furos de fixação: use a cinta.");
  if (a?.furo !== undefined && !entre(a.furo, 0.5, 20)) throw new ErroEstrutura("O diâmetro do furo vai de 0,5 a 20 mm.");
  const espessura = placa ? parede : tipo === "bercoServo" ? Math.max(R.montante, parede) : Math.max(R.filetes.fundo * filete, parede) + (tipo === "bandejaEsc" ? R.vaoDoEsc : 0);
  if (fixacao === "inserto") {
    const i = a?.inserto;
    if (!i || !entre(i.diametro, 1, 20) || !entre(i.profundidade, 1, 50)) throw new ErroEstrutura("O inserto precisa do diâmetro e da profundidade do fabricante dele. Sem esses dados, use parafuso com porca.");
    if (i.profundidade > espessura + 1e-9) throw new ErroEstrutura(`O inserto de ${mm(i.profundidade)} é mais fundo que o amparo, de ${mm(espessura)}. ${placa ? "Aumente a parede" : "Use um inserto mais curto"} ou use parafuso com porca.`);
  }
  return { folga, parede, espessura, fixacao, avisos };
}
