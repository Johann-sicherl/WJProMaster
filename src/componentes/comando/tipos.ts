// Conjunto de comando de uma superfície móvel: servo, braço, haste e horn fundido à móvel.
// Contrato em docs/global/componentes-aeromodelo.md §9. Só tipos, padrões e limites; as contas estão em `conjunto.ts`.
//
// Medidas em mm e graus. Tudo é relativo à asa e à dobradiça: mudar `servo.s` ou `servo.corda` leva as quatro peças.

/** Um conjunto comanda uma superfície. Todo valor é ajuste próprio daquela peça e sobrevive ao arraste do servo. */
export interface ConjuntoComando {
  /** `id` da superfície móvel na asa */
  superficie: number;
  servo: {
    /** `id` da ficha em `Documento.fichas` */
    ficha: string;
    /** em pé: abas na pele, eixo para fora; deitado: enterrado na asa, eixo ao longo da dobradiça */
    montagem: "emPe" | "deitado";
    /** pele em que ficam a haste e o horn */
    face: "baixo" | "cima";
    /** mm da raiz até o encaixe do braço */
    s: number;
    /** % da corda em que fica o encaixe do braço */
    corda: number;
    /** em pé: calço entre a pele e a aba; deitado: quanto a lateral passa da pele (negativo = enterrado) */
    altura: number;
    /** ° em torno da perpendicular à pele; 0 = eixo do servo do lado da móvel, alinhado com a dobradiça */
    giro: number;
    /** em pé: para onde o braço aponta parado; deitado: para onde aponta o eixo do servo */
    lado: "ponta" | "raiz";
    /** ° que o servo gira para cada lado */
    curso: number;
  };
  braco: {
    /** ficha do braço; ausente = genérico, com `raio` */
    ficha?: string;
    /** com ficha: furo usado, do mais perto do eixo (0) ao mais longe; ausente = o mais longe */
    furo?: number;
    /** genérico: mm do eixo ao furo */
    raio: number;
    /** ° somados à posição parada, que é a perpendicular à haste */
    neutro: number;
  };
  haste: {
    diametro: number;
    /** mm entre os centros dos furos; ausente = o que deixa a móvel alinhada com o servo parado */
    comprimento?: number;
    pontas: Ponta;
  };
  horn: {
    /** mm ao longo da dobradiça, a partir do ponto alinhado com o braço; positivo = para a ponta da asa */
    desvio: number;
    /** mm do eixo da dobradiça ao primeiro furo */
    raio: number;
    /** mm do furo à dobradiça, para a fuga; 0 = alinhado com ela */
    recuo: number;
    furos: number;
    passo: number;
    /** 0 = o mais perto da dobradiça */
    furo: number;
    furoDiametro: number;
    espessura: number;
    base: {
      /** ao longo da corda */
      comprimento: number;
      /** ao longo da dobradiça */
      largura: number;
      altura: number;
      /** mm que ela entra na móvel, para fundir */
      raiz: number;
    };
  };
  /** ° pedidos à móvel para cada lado */
  deflexao: { sobe: number; desce: number };
}
export type Ponta = "dobraZ" | "garfo" | "rotula";

export interface CampoComando { rotulo: string; unidade: "mm" | "°" | "%" | ""; padrao: number; min: number; max: number; inteiro?: true }

/** Limites e padrões do painel. Todos são [escolha]: medidas de partida nossas, sem fonte de fabricante. */
export const CAMPOS_COMANDO = {
  "servo.s": { rotulo: "Distância da raiz", unidade: "mm", padrao: 0, min: 0, max: 5000 },
  "servo.corda": { rotulo: "Posição na corda", unidade: "%", padrao: 35, min: 5, max: 90 },
  "servo.altura": { rotulo: "Altura sobre a pele", unidade: "mm", padrao: 0, min: -40, max: 40 },
  "servo.giro": { rotulo: "Giro sobre a pele", unidade: "°", padrao: 0, min: -180, max: 180 },
  "servo.curso": { rotulo: "Curso do servo para cada lado", unidade: "°", padrao: 45, min: 5, max: 90 },
  "braco.raio": { rotulo: "Eixo do servo ao furo", unidade: "mm", padrao: 12, min: 4, max: 60 },
  "braco.neutro": { rotulo: "Ajuste do braço parado", unidade: "°", padrao: 0, min: -60, max: 60 },
  "haste.diametro": { rotulo: "Diâmetro da haste", unidade: "mm", padrao: 1.5, min: 0.5, max: 6 },
  "haste.comprimento": { rotulo: "Comprimento da haste", unidade: "mm", padrao: 0, min: 5, max: 1000 },
  "horn.desvio": { rotulo: "Desvio ao longo da dobradiça", unidade: "mm", padrao: 0, min: -200, max: 200 },
  "horn.raio": { rotulo: "Dobradiça ao primeiro furo", unidade: "mm", padrao: 14, min: 4, max: 80 },
  "horn.recuo": { rotulo: "Recuo do furo", unidade: "mm", padrao: 0, min: -10, max: 20 },
  "horn.furos": { rotulo: "Furos", unidade: "", padrao: 3, min: 1, max: 8, inteiro: true },
  "horn.passo": { rotulo: "Distância entre furos", unidade: "mm", padrao: 2.5, min: 1, max: 10 },
  "horn.furo": { rotulo: "Furo usado", unidade: "", padrao: 0, min: 0, max: 7, inteiro: true },
  "horn.furoDiametro": { rotulo: "Diâmetro do furo", unidade: "mm", padrao: 1.6, min: 0.8, max: 5 },
  "horn.espessura": { rotulo: "Espessura do horn", unidade: "mm", padrao: 2, min: 0.8, max: 8 },
  "horn.base.comprimento": { rotulo: "Comprimento da base", unidade: "mm", padrao: 12, min: 4, max: 80 },
  "horn.base.largura": { rotulo: "Largura da base", unidade: "mm", padrao: 8, min: 2, max: 60 },
  "horn.base.altura": { rotulo: "Altura da base", unidade: "mm", padrao: 1, min: 0.4, max: 6 },
  "horn.base.raiz": { rotulo: "Quanto entra na móvel", unidade: "mm", padrao: 1, min: 0.3, max: 6 },
  "deflexao.sobe": { rotulo: "Móvel para cima", unidade: "°", padrao: 20, min: 0, max: 45 },
  "deflexao.desce": { rotulo: "Móvel para baixo", unidade: "°", padrao: 20, min: 0, max: 45 },
} satisfies Record<string, CampoComando>;
export type ChaveComando = keyof typeof CAMPOS_COMANDO;

/** Medida impossível: texto para a tela. */
export class ErroComando extends Error {}

const padrao = (k: ChaveComando): number => CAMPOS_COMANDO[k].padrao;

export function comandoPadrao(superficie: number, fichaDoServo: string, s: number, montagem: "emPe" | "deitado" = "emPe"): ConjuntoComando {
  return {
    superficie,
    // deitado: 1 mm para dentro da pele, para a tampa ou a pele passar por cima
    servo: { ficha: fichaDoServo, montagem, face: "baixo", s, corda: padrao("servo.corda"), altura: montagem === "emPe" ? 0 : -1, giro: 0, lado: "ponta", curso: padrao("servo.curso") },
    // deitado, o braço perde meia largura do servo dentro da asa
    braco: { raio: montagem === "emPe" ? padrao("braco.raio") : 16, neutro: 0 },
    haste: { diametro: padrao("haste.diametro"), pontas: "garfo" },
    horn: {
      desvio: 0, raio: padrao("horn.raio"), recuo: 0, furos: padrao("horn.furos"), passo: padrao("horn.passo"), furo: 0, furoDiametro: padrao("horn.furoDiametro"), espessura: padrao("horn.espessura"),
      base: { comprimento: padrao("horn.base.comprimento"), largura: padrao("horn.base.largura"), altura: padrao("horn.base.altura"), raiz: padrao("horn.base.raiz") },
    },
    deflexao: { sobe: padrao("deflexao.sobe"), desce: padrao("deflexao.desce") },
  };
}

/** Primeiro campo fora do limite, em texto; null = todos bons. */
export function conferirCampos(c: ConjuntoComando): string | null {
  for (const [k, f] of Object.entries(CAMPOS_COMANDO) as [ChaveComando, CampoComando][]) {
    const v = k.split(".").reduce<unknown>((o, x) => (o as Record<string, unknown> | undefined)?.[x], c);
    if (k === "haste.comprimento" && v === undefined) continue;
    if (typeof v !== "number" || !Number.isFinite(v)) return `${f.rotulo}: falta o número.`;
    const br = (n: number) => `${String(n).replace(".", ",").replace("-", "−")}${f.unidade === "mm" ? " mm" : f.unidade === "%" ? " %" : f.unidade}`;
    if (v < f.min || v > f.max) return `${f.rotulo}: vai de ${br(f.min)} a ${br(f.max)}.`;
    if (f.inteiro && !Number.isInteger(v)) return `${f.rotulo}: precisa ser um número inteiro.`;
  }
  if (c.horn.furo >= c.horn.furos) return `Furo usado: o horn só tem ${c.horn.furos}.`;
  if (c.horn.passo < c.horn.furoDiametro + 0.8) return "Distância entre furos: sobra menos de 0,8 mm de material entre eles.";
  if (c.horn.base.largura < c.horn.espessura + 0.4) return "Largura da base: precisa passar da espessura do horn.";
  return null;
}
