// Interferência e massa dos componentes da Montagem. Regra: nada some em silêncio — o par que não pôde ser conferido e o
// componente que não entra na soma voltam sempre com o motivo. Teste: scripts/teste-interferencia-massa.ts.
import { measureShapeVolumeProperties, type Shape3D } from "replicad";
import type { Vec3 } from "../model";
import { aplicarPonto, type Transformacao } from "../montagem/modelo";
import { massa } from "./avaliar";
import { comumSolidos } from "./booleanas";
import { posicionar } from "./projecao";
import { ehFatal } from "./regenerar";
import type { MalhaStl } from "./stl";
import { listarSolidos } from "./topologia";

/** Resultado de um par: `volume` em mm³ ou null = não verificado. Um par pode ter os dois (sólido conferido, STL não). */
export interface ParInterferencia {
  a: string;
  b: string;
  volume: number | null;
  /** por que não foi verificado; `de` = componente que impediu (sem ele, o par) */
  motivo?: string;
  de?: string;
  /** corpos sobrepostos dentro da mesma peça: o volume conta o material comum mais de uma vez */
  emDobro?: boolean;
}

export interface MassaDoComponente {
  volume: number;
  area: number;
  centro: Vec3;
  /** não entra na soma (volume 0): o motivo */
  fora?: string;
  /** corpos de malha abertos que ficaram fora do volume */
  malhasAbertas?: number;
  /** aeronave com as partes separadas: o material comum conta em dobro */
  emDobro?: boolean;
  aeronaveUnida?: boolean;
  avisos: string[];
}

export interface ItemDoConjunto {
  comp: string;
  solido: Shape3D | null;
  malhas: MalhaStl[];
  t: Transformacao;
  /** peça que o kernel não tem */
  falta?: string;
}

type Caixa = [number[], number[]];
const separadas = (a: Caixa, b: Caixa, tol = 0) => [0, 1, 2].some((k) => a[1][k] <= b[0][k] + tol || b[1][k] <= a[0][k] + tol);

/** caixa da malha posicionada (pelos 8 cantos: nunca menor que a malha) */
function caixaDaMalha(m: MalhaStl, t: Transformacao): Caixa {
  const ps = Array.from({ length: 8 }, (_, i) => aplicarPonto(t, [i & 1 ? m.max[0] : m.min[0], i & 2 ? m.max[1] : m.min[1], i & 4 ? m.max[2] : m.min[2]]));
  return [[0, 1, 2].map((k) => Math.min(...ps.map((p) => p[k]))), [0, 1, 2].map((k) => Math.max(...ps.map((p) => p[k])))];
}

/** Volume comum menor que isto (mm³) é só face encostada. */
const ENCOSTADO = 1e-4;
/** Malha (float32) só encostada: as caixas entram uma na outra pelo arredondamento (mm). */
const RUIDO_MALHA = 1e-5;

function volumeComum(a: Shape3D, b: Shape3D): { volume: number; comum: Shape3D } {
  const comum = comumSolidos(a, b);
  let volume = NaN;
  try {
    volume = measureShapeVolumeProperties(comum).volume;
  } finally {
    if (!(volume >= -ENCOSTADO)) comum.delete();
  }
  if (!(volume >= -ENCOSTADO)) throw new Error("volume comum inválido");
  return { volume, comum };
}

/**
 * Confere todos os pares. Só voltam os que têm volume comum e os não verificados: par ausente = conferido, sem interferência
 * (caixas separadas também provam isso, inclusive para malha). Sólido a sólido: com os corpos de uma peça sobrepostos entre si
 * (partes da Aeronave), o comum do conjunto inteiro sai vazio. `quebrou` = o kernel caiu e precisa ser recarregado.
 */
export function conferirPares(itens: ItemDoConjunto[]): { pares: ParInterferencia[]; quebrou: boolean } {
  const pares: ParInterferencia[] = [], apagar: { delete(): void }[] = [];
  let quebrou = false;
  const cs = itens.map((it) => {
    const c = { comp: it.comp, falha: it.falta, solidos: [] as { s: Shape3D; caixa: Caixa }[], malhas: it.malhas.map((m) => caixaDaMalha(m, it.t)) };
    if (c.falha) return c;
    if (!it.solido && !c.malhas.length) c.falha = "a peça não tem sólido";
    if (!it.solido) return c;
    try {
      if (quebrou) throw new Error();
      const f = posicionar(it.solido, it.t);
      apagar.push(f);
      for (const s of listarSolidos(f)) {
        apagar.push(s);
        const b = s.boundingBox;
        c.solidos.push({ s, caixa: b.bounds as Caixa });
        b.delete();
      }
      if (!c.solidos.length) c.falha = "a peça tem superfícies abertas, sem sólido";
    } catch (e) {
      quebrou ||= ehFatal(e);
      c.falha = "o kernel não conseguiu ler o sólido da peça";
    }
    return c;
  });

  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const A = cs[i], B = cs[j], par = { a: A.comp, b: B.comp };
    const semPar = (motivo: string, de?: string) => pares.push({ ...par, volume: null, motivo, ...(de && { de }) });
    const ruim = A.falha ? A : B.falha ? B : null;
    if (ruim) {
      semPar(ruim.falha!, ruim.comp);
      continue;
    }
    const comuns: Shape3D[] = [];
    let volume = 0, falha = "";
    for (const x of A.solidos) for (const y of B.solidos) {
      if (separadas(x.caixa, y.caixa)) continue;
      if (quebrou) {
        falha ||= "o kernel reiniciou antes de conferir este par";
        continue;
      }
      try {
        const r = volumeComum(x.s, y.s);
        comuns.push(r.comum);
        volume += r.volume;
      } catch (e) {
        quebrou ||= ehFatal(e);
        falha = "o cálculo do volume comum falhou";
      }
    }
    if (volume > ENCOSTADO) {
      let emDobro = false;
      for (let p = 0; p < comuns.length && !quebrou; p++) for (let q = p + 1; q < comuns.length && !emDobro && !quebrou; q++) {
        try {
          const r = volumeComum(comuns[p], comuns[q]);
          emDobro = r.volume > ENCOSTADO;
          r.comum.delete();
        } catch (e) {
          quebrou ||= ehFatal(e);
          emDobro = true; // não deu para saber: não prometer o volume exato
        }
      }
      pares.push({ ...par, volume, ...(emDobro && { emDobro }) });
    }
    if (falha) semPar(falha);
    if (!quebrou) for (const c of comuns) c.delete();
    // malha: só as caixas provam que não há interferência
    const toca = (ms: Caixa[], o: typeof A) => ms.some((m) => [...o.malhas, ...o.solidos.map((s) => s.caixa)].some((c) => !separadas(m, c, RUIDO_MALHA)));
    const ma = toca(A.malhas, B), mb = toca(B.malhas, A);
    if (ma || mb) semPar("tem corpo de malha (STL), que não entra na conferência", ma ? A.comp : B.comp);
  }
  if (!quebrou) for (const x of apagar) x.delete();
  return { pares, quebrou };
}

/** Volume, área e centro da peça guardada: sólidos e malhas fechadas somados. Pane do kernel sobe para quem chama. */
export function massaGuardada(solido: Shape3D | null, malhas: MalhaStl[]): MassaDoComponente {
  const fora = (motivo: string): MassaDoComponente => ({ volume: 0, area: 0, centro: [0, 0, 0], fora: motivo, avisos: [] });
  if (!solido && !malhas.length) return fora("a peça não tem sólido");
  if (!solido && !malhas.some((m) => m.volume)) return fora("a malha (STL) é aberta, sem volume");
  try {
    const m = massa(solido, malhas);
    if (!(m.volume > 0)) return fora("a peça não tem volume");
    return { volume: m.volume, area: m.area, centro: m.centro, ...(m.malhasAbertas && { malhasAbertas: m.malhasAbertas }), avisos: [] };
  } catch (e) {
    if (ehFatal(e)) throw e;
    return fora("o cálculo do volume falhou");
  }
}
