// Corte da malha nas partes que cabem na impressora, com luva interna colada entre elas (docs/funcional/
// estrutura-aeronave.md §3.4 e §10.6, E4). `cortarEmPartes` serve à asa (eixo Z) e à fuselagem (eixo X): quem chama dá
// o corpo, o vão dele e o oco com a parede pedida. A luva sai da parte de trás do corte e entra na da frente:
//
//   pele ▏ parede ▏ folga ▏ luva 0,9 ▏ folga ▏ nervuras        antes do corte: luva colada na parede, com rampa por baixo
//                                                              depois: 12 mm livres, com as nervuras recortadas em volta

import type { P2 } from "../../aerofolios/curva";
import { aplicar, type Lugar } from "../../componentes/lugar";
import type { SuperficiePronta } from "../superficies";
import { cilindrosDosTubos, malhaDaAsa, ocoDaAsa } from "./asa";
import { cortar, naMesa, type Contorno, type Espaco, type ParteImpressa } from "./cortes";
import { malhaDaFuselagem, ocoDaFuselagem, tunelDaLuva } from "./fuselagem";
import { pontasDaFerramenta, secaoDaAsa, type FormaAsa } from "./forma";
import { conferir, ErroMalha, paraMalha, type M, type Malha, type OficinaMalha, type V3 } from "./malha";
import { asaComRecortes, cabeNaFrente, cabeNaMovel, maiuscula, malhaDaMovel, ocoDaMovel, ocoForaDosRecortes, type ParedePedida } from "./moveis";
import { lugaresDoTrecho, type PlanoDaParte } from "./plano";
import { ErroEstrutura, mm, REGRAS } from "./regras";
import { cabeOco, inclinacaoDaPele } from "./secao";

/** Quanto a luva entra na parede, para fundir com ela (mm). */
const FUNDIR = 0.05;
/** Quanto o que corta passa do que é cortado (mm). */
const SOBRA = 1;
/** Trecho de cada lado do corte na peça de teste, sem a luva (mm). */
const TRECHO_DE_TESTE = 18;

export interface EntradaDoCorte {
  corpo: M;
  /** 0 = X (fuselagem), 2 = Z (asa) */
  eixo: 0 | 2;
  /** seguidas, uma começando onde a outra acaba */
  partes: Pick<ParteImpressa, "numero" | "de" | "ate">[];
  parede: number;
  /** mm por lado */
  folga: number;
  /** o mesmo oco com que o corpo foi feito, sem reforços: a folga não pode raspar a parede */
  vao: M;
  /** oco de `a` a `b` com a parede pedida em cada posição */
  oco(a: number, b: number, parede: ParedePedida): M;
  cabe(s: number, parede: number): boolean;
  /** o que atravessa o corte e a luva contorna: os furos e as luvas dos tubos, engrossadas em `mais` */
  tubos?(mais: number): { furos: M[]; luvas: M[] };
  /** o que fazer quando um corte não serve; ausente = mudar o corte de lugar */
  conselho?: string;
  /** Só na fuselagem, que se monta andando reto no eixo; sem ele, a luva segue a pele. */
  reto?: {
    /** por onde a luva entra pela boca `c`, de `a` a `b`, recuado `mais` */
    tunel(c: number, a: number, b: number, mais: number): M;
    /** o que sai da parte da frente: os reforços até `fim`, voltando em rampa a partir da parede */
    limpar(c: number, fim: number): M;
    /** por que a luva não serve no corte `c`; null = serve */
    recusa(c: number): string | null;
  };
}

export type ParteCortada = { numero: number; corpo: M; erro?: undefined } | { numero: number; corpo?: undefined; erro: string };

/** Corta o corpo. A parte que falha sai com `erro` e as outras saem inteiras; cada `corpo` é de quem chamou. */
export function cortarEmPartes(k: OficinaMalha, e: EntradaDoCorte): ParteCortada[] {
  const { comprimento: LUVA, base: BASE, espessura: ESPESSURA } = REGRAS.luva;
  const { parede: P, folga, conselho = "Mude o corte de lugar." } = e, dentro = P + folga + ESPESSURA, rampa = REGRAS.rampa * (folga + ESPESSURA);
  const fatia = (a: number, b: number): M => {
    const centro: V3 = [0, 0, 0], tamanho: V3 = [4000, 4000, 4000];
    centro[e.eixo] = (a + b) / 2;
    tamanho[e.eixo] = b - a;
    return k.placa(centro, tamanho);
  };
  const para = (v: number): V3 => (e.eixo ? [0, 0, v] : [v, 0, 0]);
  /** O que fica antes de `c`, aparado no mesmo plano para o corpo e para a luva. */
  const antes = (m: M, c: number): M => m.trimByPlane(para(-1), -c);
  const constante = (t: number): ParedePedida => ({ em: () => t, quebras: [] });
  const conferirCorte = (c: number) => {
    const nome = `Não cabe luva no corte a ${mm(c - e.partes[0].de)}`, motivo = e.reto?.recusa(c);
    if (motivo) throw new ErroEstrutura(`${nome}: ${motivo}. ${conselho}`);
    for (let s = c - BASE - rampa - SOBRA; s < c + LUVA + folga + SOBRA; s += 1) {
      if (!e.cabe(s, dentro + folga)) throw new ErroEstrutura(`${nome}: a seção é fina demais para ${mm(dentro + folga)} de cada lado. ${conselho}`);
    }
  };

  /** O que a parte de trás ganha: a luva, colada na parede antes do corte e solta depois dele. */
  const macho = (c: number): M => k.escopo((g) => {
    const a = c - BASE - rampa, t = e.tubos?.(folga), furos = (t?.furos ?? []).map(g), luvas = (t?.luvas ?? []).map(g);
    const subindo: ParedePedida = { em: (s) => P + (dentro - P) * Math.min(1, Math.max(0, (s - a) / rampa)), quebras: [a, a + rampa] };
    // a malha guarda os anéis em 32 bits: acabar em `c` por eles passava até 0,00001 mm do corte e entrava na outra parte
    const cola = g(antes(g(g(e.oco(a, c + SOBRA, constante(P - FUNDIR))).subtract(g(e.oco(a - SOBRA, c + 2 * SOBRA, subindo)))), c));
    const cano = (x: number, y: number, mais: number) => g(e.reto ? e.reto.tunel(c, x, y, mais) : e.oco(x, y, constante(P + mais)));
    let lingua = g(cano(c - SOBRA, c + LUVA, folga).subtract(cano(c - 2 * SOBRA, c + LUVA + SOBRA, folga + ESPESSURA)));
    if (luvas.length) lingua = g(lingua.subtract(g(g(k.unir(luvas)).intersect(g(fatia(c, c + 2 * LUVA))))));
    const m = g(k.unir([cola, lingua]));
    return furos.length ? m.subtract(g(k.unir(furos))) : m;
  });

  /** O que a parte da frente perde: o lugar da luva com a folga dos dois lados e no fundo. A luva do tubo fica. */
  const alivio = (c: number): M => k.escopo((g) => {
    const t = e.tubos?.(0), fica = [e.oco(c - 2 * SOBRA, c + LUVA + folga + SOBRA, constante(dentro + folga)), ...(t?.luvas ?? [])].map(g);
    t?.furos.forEach(g);
    return g(e.vao.intersect(g(fatia(c - SOBRA, c + LUVA + folga)))).subtract(g(k.unir(fica)));
  });

  /** Parte da frente com o lugar da luva: `m` já cortado em `c`. */
  const femea = (m: M, c: number): M => k.escopo((g) => {
    if (!e.reto) return m.subtract(g(alivio(c)));
    // onde a pele engorda depois da boca, a parede engrossa até o túnel reto: a luva entra e a folga fica igual
    const fim = c + LUVA + folga, limpa = g(m.subtract(g(e.reto.limpar(c, fim))));
    const calco = g(g(g(e.oco(c - SOBRA, fim, constante(P - FUNDIR))).subtract(g(e.reto.tunel(c, c - 2 * SOBRA, fim + SOBRA, 0)))).trimByPlane(para(1), c));
    return k.unir([limpa, calco]);
  });

  /** Tira a apara de nervura que ficou solta no lugar da luva; pedaço solto em outro lugar é erro. */
  const semAparas = (m: M, zonas: [number, number][]): M => k.escopo((g) => {
    const l = m.decompose().map(g).filter((x) => x.volume() > 0).sort((x, y) => y.volume() - x.volume());
    if (!l.length) throw new ErroEstrutura("O corte não deixou material nesta parte.");
    const soltos = l.slice(1), naZona = (x: M) => { const b = x.boundingBox(); return zonas.some(([a, z]) => b.min[e.eixo] > a - 1e-3 && b.max[e.eixo] < z + 1e-3); };
    const ficam = soltos.filter((x) => !naZona(x));
    if (ficam.length) throw new ErroEstrutura(`O corte deixou ${ficam.length === 1 ? "um pedaço solto" : `${ficam.length} pedaços soltos`} nesta parte. ${conselho}`);
    return m.subtract(g(k.unir(soltos)));
  });

  return e.partes.map((p, i): ParteCortada => {
    try {
      const primeira = i === 0, ultima = i === e.partes.length - 1, zonas: [number, number][] = [];
      const pede = (primeira ? 0 : LUVA + folga) + (ultima ? 0 : BASE + rampa);
      if (p.ate - p.de < pede) throw new ErroEstrutura(`A parte tem ${mm(p.ate - p.de)} e as luvas pedem ${mm(pede)}. Afaste os cortes.`);
      if (!primeira) conferirCorte(p.de);
      if (!ultima) conferirCorte(p.ate);
      const corpo = k.escopo((g) => {
        // um plano só por corte, o mesmo dos dois lados
        let m = primeira ? e.corpo : g(e.corpo.trimByPlane(para(1), p.de));
        if (!ultima) m = g(antes(m, p.ate));
        if (!primeira) { m = g(femea(m, p.de)); zonas.push([p.de, p.de + LUVA + folga]); }
        if (!ultima) { m = g(k.unir([m, g(macho(p.ate))])); zonas.push([p.ate, p.ate + LUVA]); }
        const s = m.status();
        if (s !== "NoError") throw new ErroMalha(`o corte não fechou um sólido, ${s}`);
        return semAparas(m, zonas);
      });
      return { numero: p.numero, corpo };
    } catch (x) {
      const motivo = x instanceof Error ? x.message : String(x);
      return { numero: p.numero, erro: x instanceof ErroEstrutura ? motivo : `Não foi possível gerar a parte ${p.numero} (${motivo}).` };
    }
  });
}

/** Tudo o que o corte precisa saber da asa; o vão é de quem chamou. */
function entradaDaAsa(k: OficinaMalha, p: PlanoDaParte, corpo: M): EntradaDoCorte {
  const f = p.forma;
  if (f.tipo !== "asa") throw new ErroEstrutura("Este corte só vale para asa.");
  const { moveis } = f, oco = (ocos: [number, number][], parede: ParedePedida) => { const m = ocoDaAsa(k, f, ocos, parede); return moveis ? ocoForaDosRecortes(k, moveis, m, parede) : m; };
  return {
    corpo, eixo: 2, partes: p.partes, parede: p.parede, folga: p.folga,
    vao: oco(p.ocos, { em: () => p.parede, quebras: [] }),
    oco: (a, b, parede) => oco([[a, b]], parede),
    cabe: (s, t) => s >= f.de && s <= f.ate && cabeOco(f, s, t) && (!moveis || moveis.every((m) => cabeNaFrente(f, m, s, t))),
    tubos: (mais) => cilindrosDosTubos(k, p, mais),
  };
}

/** Meia asa nas partes do plano, no sistema local da forma. `corpo` = `asaComRecortes` já feita, que continua de quem chamou. */
export function partesDaAsa(k: OficinaMalha, p: PlanoDaParte, corpo?: M): ParteCortada[] {
  return k.escopo((g) => {
    const e = entradaDaAsa(k, p, corpo ?? g(asaComRecortes(k, p)));
    g(e.vao);
    return cortarEmPartes(k, e);
  });
}

/** `deitar`: leva a peça à posição de impressão, antes de `giro`; ausente = já está em pé. Só para imprimir. */
export interface ImpressaoDaMovel extends Pick<ParteImpressa, "altura" | "mesa" | "giro"> { deitar?: Lugar }
export interface MovelCortada { partes: ParteCortada[]; impressao: ImpressaoDaMovel[]; avisos: string[] }

/** A malha levada pelo giro e pela mudança de lugar. */
export const deitada = ({ pos, tri }: Malha, l: Lugar): Malha => {
  const novo = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) novo.set(aplicar(l, [pos[i], pos[i + 1], pos[i + 2]]), i);
  return { pos: novo, tri };
};

/**
 * Giros que assentam a ponta de baixo da móvel na mesa: ela é perpendicular à articulação ou, encostada noutra móvel ou
 * na raiz, o plano que a apara. A peça só com a ponta reta em Z não ganha nenhum.
 */
function girosDaPonta(s: SuperficiePronta): Lugar[] {
  const esc = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], a = s.eixo.a as V3;
  return [a, ...s.movel.planos.map((p) => p.n as V3).filter((n) => esc(n, a) > 0)].filter((n) => n[2] > 0.5 && n[2] < 1 - 1e-9).map((n) => {
    const x: V3 = [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]], c = Math.hypot(...x), u = x.map((v) => v / c) as V3;
    return { r: [u, [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], n], t: [0, 0, 0] };
  });
}

/** O que a malha pede da impressora na posição `l`, e quanto dela fica em balanço (fração da área). */
function naPosicao(m: Malha, l: Lugar | undefined): { pontos: P2[]; altura: number; balanco: number } {
  const d = l ? deitada(m, l) : m, c = conferir(d, { eixo: 2 });
  return { pontos: Array.from({ length: d.pos.length / 3 }, (_, i) => [d.pos[3 * i], d.pos[3 * i + 1]]), altura: c.max[2] - c.min[2], balanco: c.balanco / c.area };
}

/** O de menor balanço; no empate, o primeiro. */
const menorBalanco = (m: Malha, l: (Lugar | undefined)[]) => l.map((deitar) => ({ deitar, ...naPosicao(m, deitar) })).reduce((a, b) => (b.balanco < a.balanco - 1e-5 ? b : a));

/**
 * A móvel nas partes que cabem na impressora, com cortes próprios e a mesma luva da asa. Os cortes fogem das pontas dela,
 * das quebras de painel e de onde a luva não cabe. A primeira parte é impressa girada, com a ponta de baixo na mesa, e os
 * cortes já contam com isso; as outras nascem retas do corte. Cada `corpo` é de quem chamou, sem o giro.
 */
export function partesDaMovel(k: OficinaMalha, p: PlanoDaParte, s: SuperficiePronta, espaco: Espaco): MovelCortada {
  const f = p.forma as FormaAsa, conselho = "Divida a superfície em duas, uma encostada na outra.", { comprimento, espessura } = REGRAS.luva;
  const { corpo, macica, avisos } = malhaDaMovel(k, p, s), caixa = corpo.boundingBox(), trecho = { ...f, de: caixa.min[2], ate: caixa.max[2], sobra: 0 };
  let entregue = false;
  try {
    return k.escopo((g) => {
      const giros: (Lugar | undefined)[] = [undefined, ...girosDaPonta(s)], melhor = giros.length > 1 ? menorBalanco(paraMalha(corpo), giros).deitar : undefined;
      const contorno = (deitar: Lugar | undefined): Contorno => (a, b, primeira) => {
        const m = paraMalha(g(g(corpo.trimByPlane([0, 0, 1], a)).trimByPlane([0, 0, -1], -b)));
        const { pontos, altura } = naPosicao(m, primeira ? deitar : undefined);
        return primeira && deitar ? { pontos, altura } : { pontos };
      };
      /** Girada, se couber; senão em pé, que é melhor do que ficar sem a móvel. */
      const dividir = (longe: number[]) => { if (melhor) try { return cortar(trecho, espaco, longe, [], contorno(melhor)); } catch { /* tenta em pé */ } return cortar(trecho, espaco, longe, [], contorno(undefined)); };
      /** A altura e a mesa de verdade da primeira parte, na posição de menor balanço entre as que cabem. */
      const imprimir = (partes: ParteCortada[], l: ParteImpressa[]): ImpressaoDaMovel[] => l.map(({ altura, mesa, giro }, i) => {
        const m = !i && giros.length > 1 && partes[0].corpo && paraMalha(partes[0].corpo);
        if (!m) return { altura, mesa, giro };
        const cabem = giros.flatMap((deitar) => { const q = naPosicao(m, deitar), na = q.altura <= espaco.altura + 1e-3 && naMesa(q.pontos, espaco.mesa); return na ? [{ deitar, na, ...q }] : []; });
        if (!cabem.length) return { altura, mesa, giro };
        const q = cabem.reduce((a, b) => (b.balanco < a.balanco - 1e-5 ? b : a));
        return { altura: q.altura, ...q.na, ...(q.deitar && { deitar: q.deitar }) };
      });
      let r = dividir([]);
      if (!r.cortes.length) { entregue = true; const partes = [{ numero: 1, corpo }]; return { partes, impressao: imprimir(partes, r.partes), avisos }; }
      if (macica) throw new ErroEstrutura(`${maiuscula(s.nome)}: tem ${mm(trecho.ate - trecho.de)}, não cabe inteira na impressora e é fina demais para a luva. ${conselho}`);
      const minima = p.parede + 2 * p.folga + espessura, longe = [...f.z.slice(1, -1), ...pontasDaFerramenta(s, s.movel).flatMap(([a, b]) => lugaresDoTrecho(a, b))];
      for (let z = trecho.de + comprimento; z < trecho.ate - comprimento; z += 2) if (!cabeNaMovel(f, s, z, minima)) longe.push(z);
      try { r = dividir(longe); }
      catch { throw new ErroEstrutura(`${maiuscula(s.nome)}: tem ${mm(trecho.ate - trecho.de)}, não cabe inteira na impressora e não há lugar para a luva do corte. ${conselho}`); }
      const oco = (ocos: [number, number][], parede: ParedePedida) => ocoDaMovel(k, s, ocoDaAsa(k, f, ocos, parede), parede), vao = g(oco(p.ocos, { em: () => p.parede, quebras: [] }));
      const partes = cortarEmPartes(k, { corpo, eixo: 2, partes: r.partes, parede: p.parede, folga: p.folga, vao, oco: (a, b, parede) => oco([[a, b]], parede), cabe: (z, t) => cabeNaMovel(f, s, z, t), conselho });
      return { partes, impressao: imprimir(partes, r.partes), avisos };
    });
  } finally { if (!entregue) corpo.delete(); }
}

/** Tudo o que o corte precisa saber da fuselagem; o vão é de quem chamou. */
function entradaDaFuselagem(k: OficinaMalha, p: PlanoDaParte, corpo: M): EntradaDoCorte {
  const f = p.forma;
  if (f.tipo !== "fuselagem") throw new ErroEstrutura("Este corte só vale para fuselagem.");
  const P = p.parede, oco = (a: number, b: number, t: ParedePedida) => ocoDaFuselagem(k, f, [[a, b]], t.em, t.quebras)!;
  const cabe = (s: number, t: number) => s >= f.de && s <= f.ate && cabeOco(f, s, t);
  return {
    corpo, eixo: 0, partes: p.partes, parede: P, folga: p.folga, oco, cabe,
    vao: ocoDaFuselagem(k, f, p.ocos, () => P)!,
    reto: {
      tunel: (c, a, b, mais) => tunelDaLuva(k, f, c, a, b, P, mais),
      limpar: (c, fim) => {
        // a faixa das nervuras, ou o que couber dela onde a seção é pequena
        let h = Math.max(1, ...p.itens.map((i) => (i.tipo === "nervura" ? i.altura ?? 0 : 0)));
        const serve = () => { for (let u = 0; u <= 1; u += 0.1) if (!cabe(fim + SOBRA + u * REGRAS.rampa * h, P + u * h)) return false; return true; };
        while (h > 0.5 && !serve()) h -= 0.5;
        const topo = fim + REGRAS.rampa * h;
        // raspa meia `FUNDIR` da parede, que o calço repõe: assim não sobra película de nervura colada nela
        return oco(c - SOBRA, topo, { em: (x) => (x > fim ? P + (h * (x - fim)) / (topo - fim) : P - (FUNDIR / 2) * Math.min(1, (fim - x) / 0.2)), quebras: [fim - 0.2, fim] });
      },
      recusa: (c) => {
        const { comprimento, base, inclinacao } = REGRAS.luva;
        let maior = 0;
        for (let s = Math.max(f.de, c - base); s <= Math.min(f.ate, c + comprimento); s += 1) maior = Math.max(maior, ...inclinacaoDaPele(f, s).map(Math.abs));
        const graus = (v: number) => `${((Math.atan(v) * 180) / Math.PI).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}°`;
        return maior > inclinacao ? `ali a pele inclina ${graus(maior)}, e a luva aceita até ${graus(inclinacao)}` : null;
      },
    },
  };
}

/** Fuselagem em casca nas partes do plano, ao longo de X. `corpo` = `malhaDaFuselagem` já feita, que continua de quem chamou. */
export function partesDaFuselagem(k: OficinaMalha, p: PlanoDaParte, corpo?: M): ParteCortada[] {
  return k.escopo((g) => {
    const e = entradaDaFuselagem(k, p, corpo ?? g(malhaDaFuselagem(k, p)));
    g(e.vao);
    return cortarEmPartes(k, e);
  });
}

export interface PecaDeTeste { folga: number; /** 1 = a primeira folga */ entalhes: number; lado: "macho" | "femea"; corpo: M }

/**
 * Peça de teste da luva: o par macho e fêmea da seção da asa em `em` (sem ele, o primeiro corte ou o meio), um par por
 * folga. Cada um traz na borda longe da luva, no extradorso, tantos entalhes quanto a ordem da folga. Sem o tubo.
 */
export function pecasDeTeste(k: OficinaMalha, plano: PlanoDaParte, folgas: number[] = [0.1, 0.2, 0.3], em?: number): PecaDeTeste[] {
  const f = plano.forma, c = em ?? plano.cortes[0] ?? (f.de + f.ate) / 2, a = c - TRECHO_DE_TESTE, b = c + TRECHO_DE_TESTE;
  if (f.tipo !== "asa") throw new ErroEstrutura("A peça de teste da luva só vale para asa.");
  if (a < f.de || b > f.ate) throw new ErroEstrutura(`A peça de teste precisa de ${mm(TRECHO_DE_TESTE)} de asa de cada lado do corte.`);
  return k.escopo((g) => {
    const p = { ...plano, tubos: [], forma: { ...f, moveis: undefined } }, inteiro = g(malhaDaAsa(k, p)), centro: V3 = [0, 0, c];
    const e = entradaDaAsa(k, p, g(inteiro.intersect(g(k.placa(centro, [4000, 4000, b - a]))))), feitas: M[] = [];
    g(e.vao);
    const partes = [{ numero: 1, de: a, ate: c }, { numero: 2, de: c, ate: b }], out: PecaDeTeste[] = [];
    try {
      folgas.forEach((folga, i) => {
        const par = cortarEmPartes(k, { ...e, folga, partes });
        for (const q of par) if (q.corpo) feitas.push(g(q.corpo));
        par.forEach((q, j) => {
          if (!q.corpo) throw new ErroEstrutura(q.erro);
          const corpo = q.corpo.subtract(g(entalhes(k, f, j ? b : a, i + 1, plano.parede)));
          out.push({ folga, entalhes: i + 1, lado: j ? "femea" : "macho", corpo });
        });
      });
    } catch (x) {
      for (const q of out) q.corpo.delete();
      throw x;
    }
    return out;
  });
}

/** `n` rasgos na borda `z` do extradorso, a partir de 35 % da corda. */
function entalhes(k: OficinaMalha, f: FormaAsa, z: number, n: number, parede: number): M {
  const l = secaoDaAsa(f, z).ext, u = l[l.length - 1], corda = u[0] - l[0][0], passo = Math.min(6, 0.08 * corda);
  return k.escopo((g) => k.unir(Array.from({ length: n }, (_, i) => {
    const x = l[0][0] + 0.35 * corda + i * passo, q = l.find((v) => v[0] >= x) ?? u;
    return g(k.placa([x, q[1], z], [passo / 2, 2 * (parede + 1), 4]));
  })));
}

/** Massa (g) e centro de massa (mm) da malha, com a densidade em g/cm³. */
export function massaDaParte(m: M | Malha, densidade: number): { volume: number; massa: number; centro: V3 } {
  if (!(densidade > 0)) throw new ErroEstrutura("A densidade do material precisa ser maior que zero.");
  const { pos, tri } = "tri" in m ? m : paraMalha(m), o = [pos[0], pos[1], pos[2]], s = [0, 0, 0];
  let v6 = 0;
  // tetraedros a partir de um ponto da peça: longe da origem a soma perderia casas
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => o.map((w, j) => pos[3 * tri[i + q] + j] - w));
    const d = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    v6 += d;
    for (let j = 0; j < 3; j++) s[j] += (d * (a[j] + b[j] + c[j])) / 4;
  }
  if (!(v6 > 0)) throw new ErroEstrutura("A malha desta parte não tem volume.");
  return { volume: v6 / 6, massa: (v6 / 6000) * densidade, centro: o.map((w, j) => w + s[j] / v6) as V3 };
}
