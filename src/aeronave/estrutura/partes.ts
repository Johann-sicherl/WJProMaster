// Corte da malha nas partes que cabem na impressora, com luva interna colada entre elas (docs/funcional/
// estrutura-aeronave.md §3.4 e §10.6, E4). `cortarEmPartes` serve à asa (eixo Z) e à fuselagem (eixo X): quem chama dá
// o corpo, o vão dele e o oco com a parede pedida. A luva sai da parte de trás do corte e entra na da frente:
//
//   pele ▏ parede ▏ folga ▏ luva 1,2 ▏ folga ▏ nervuras        antes do corte: luva colada na parede, com rampa por baixo
//                                                              depois: 12 mm livres, com as nervuras recortadas em volta

import { cilindrosDosTubos, malhaDaAsa, ocoDaAsa } from "./asa";
import type { ParteImpressa } from "./cortes";
import { secaoDaAsa, type FormaAsa } from "./forma";
import { ErroMalha, paraMalha, type M, type Malha, type OficinaMalha, type V3 } from "./malha";
import type { PlanoDaParte } from "./plano";
import { ErroEstrutura, mm, REGRAS } from "./regras";
import { cabeOco } from "./secao";

const { comprimento: LUVA, espessura: ESPESSURA } = REGRAS.luva;
/** Quanto a luva entra na parede, para fundir com ela (mm). */
const FUNDIR = 0.05;
/** Quanto o que corta passa do que é cortado (mm). */
const SOBRA = 1;
/** Trecho de cada lado do corte na peça de teste, sem a luva (mm). */
const TRECHO_DE_TESTE = 18;

export interface ParedePedida { em(s: number): number; quebras: number[] }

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
}

export type ParteCortada = { numero: number; corpo: M; erro?: undefined } | { numero: number; corpo?: undefined; erro: string };

/** Corta o corpo. A parte que falha sai com `erro` e as outras saem inteiras; cada `corpo` é de quem chamou. */
export function cortarEmPartes(k: OficinaMalha, e: EntradaDoCorte): ParteCortada[] {
  const { parede: P, folga } = e, dentro = P + folga + ESPESSURA, rampa = REGRAS.rampa * (folga + ESPESSURA);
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
    for (let s = c - LUVA - rampa - SOBRA; s < c + LUVA + folga + SOBRA; s += 1) {
      if (!e.cabe(s, dentro + folga)) throw new ErroEstrutura(`Não cabe luva no corte a ${mm(c - e.partes[0].de)}: a seção é fina demais para ${mm(dentro + folga)} de cada lado. Mude o corte de lugar.`);
    }
  };

  /** O que a parte de trás ganha: a luva, colada na parede antes do corte e solta depois dele. */
  const macho = (c: number): M => k.escopo((g) => {
    const a = c - LUVA - rampa, t = e.tubos?.(folga), furos = (t?.furos ?? []).map(g), luvas = (t?.luvas ?? []).map(g);
    const subindo: ParedePedida = { em: (s) => P + (dentro - P) * Math.min(1, Math.max(0, (s - a) / rampa)), quebras: [a, a + rampa] };
    // a malha guarda os anéis em 32 bits: acabar em `c` por eles passava até 0,00001 mm do corte e entrava na outra parte
    const cola = g(antes(g(g(e.oco(a, c + SOBRA, constante(P - FUNDIR))).subtract(g(e.oco(a - SOBRA, c + 2 * SOBRA, subindo)))), c));
    let lingua = g(g(e.oco(c - SOBRA, c + LUVA, constante(P + folga))).subtract(g(e.oco(c - 2 * SOBRA, c + LUVA + SOBRA, constante(dentro)))));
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

  /** Tira a apara de nervura que ficou solta no lugar da luva; pedaço solto em outro lugar é erro. */
  const semAparas = (m: M, zonas: [number, number][]): M => k.escopo((g) => {
    const l = m.decompose().map(g).filter((x) => x.volume() > 0).sort((x, y) => y.volume() - x.volume());
    if (!l.length) throw new ErroEstrutura("O corte não deixou material nesta parte.");
    const soltos = l.slice(1), naZona = (x: M) => { const b = x.boundingBox(); return zonas.some(([a, z]) => b.min[e.eixo] > a - 1e-3 && b.max[e.eixo] < z + 1e-3); };
    const ficam = soltos.filter((x) => !naZona(x));
    if (ficam.length) throw new ErroEstrutura(`O corte deixou ${ficam.length === 1 ? "um pedaço solto" : `${ficam.length} pedaços soltos`} nesta parte. Mude o corte de lugar.`);
    return m.subtract(g(k.unir(soltos)));
  });

  return e.partes.map((p, i): ParteCortada => {
    try {
      const primeira = i === 0, ultima = i === e.partes.length - 1, zonas: [number, number][] = [];
      const pede = (primeira ? 0 : LUVA + folga) + (ultima ? 0 : LUVA + rampa);
      if (p.ate - p.de < pede) throw new ErroEstrutura(`A parte tem ${mm(p.ate - p.de)} e as luvas pedem ${mm(pede)}. Afaste os cortes.`);
      if (!primeira) conferirCorte(p.de);
      if (!ultima) conferirCorte(p.ate);
      const corpo = k.escopo((g) => {
        // um plano só por corte, o mesmo dos dois lados
        let m = primeira ? e.corpo : g(e.corpo.trimByPlane(para(1), p.de));
        if (!ultima) m = g(antes(m, p.ate));
        if (!primeira) { m = g(m.subtract(g(alivio(p.de)))); zonas.push([p.de, p.de + LUVA + folga]); }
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
  return {
    corpo, eixo: 2, partes: p.partes, parede: p.parede, folga: p.folga,
    vao: ocoDaAsa(k, f, p.ocos, { em: () => p.parede, quebras: [] }),
    oco: (a, b, parede) => ocoDaAsa(k, f, [[a, b]], parede),
    cabe: (s, t) => s >= f.de && s <= f.ate && cabeOco(f, s, t),
    tubos: (mais) => cilindrosDosTubos(k, p, mais),
  };
}

/** Meia asa nas partes do plano, no sistema local da forma. `corpo` = `malhaDaAsa` já feita, que continua de quem chamou. */
export function partesDaAsa(k: OficinaMalha, p: PlanoDaParte, corpo?: M): ParteCortada[] {
  return k.escopo((g) => {
    const e = entradaDaAsa(k, p, corpo ?? g(malhaDaAsa(k, p)));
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
    const p = { ...plano, tubos: [] }, inteiro = g(malhaDaAsa(k, p)), centro: V3 = [0, 0, c];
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
