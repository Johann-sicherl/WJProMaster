// Aeronave — as contas do painel do grupo (src/ui/painelAeronave.ts), puras: partes novas, troca de cauda, volumes de
// cauda em texto e os contornos das vistas de cima, de lado e de frente. Sem DOM e sem kernel: o contorno é o desenho
// leve (cada painel da asa é o casco convexo de duas seções; a fuselagem, a faixa das seções dela).

import { montarAsa } from "../aerofolios/asa";
import type { FeatureAsa } from "../model";
import { aplicarPose, superficieFuselagem } from "./fuselagem";
import { partesDoModelo, trocarCauda, volumesDeCauda, VOLUME_CAUDA, type MedidasModelo, type Parte, type ParteAsa, type ParteFuselagem, type TipoCauda } from "./modelos";
import type { FeatureCarenagem, FeatureFuselagem, Pose } from "./tipos";

/** O que um grupo "aeronave" tem dentro, como está na árvore. */
export type ParteDoGrupo = FeatureAsa | FeatureFuselagem | FeatureCarenagem;
/** Parte do grupo ou parte nova (sem `id`: quem recebe dá o `id` e o `aeronave`). */
export type ParteOuNova = ParteDoGrupo | Parte;

const POSE_ZERO: Pose = { x: 0, y: 0, z: 0, giro: 0 };
const deAsaOuFuselagem = (p: ParteOuNova): p is FeatureAsa | FeatureFuselagem | Parte => p.tipo === "asa" || p.tipo === "fuselagem";
const eAsa = (p: ParteOuNova): p is FeatureAsa | ParteAsa => p.tipo === "asa";
const asaPrincipal = (partes: ParteOuNova[]) => partes.filter(eAsa).find((p) => (p.papel ?? "asa") === "asa");

export const ehCauda = (p: ParteOuNova): boolean => p.tipo === "asa" && (p.papel === "estabilizador" || p.papel === "deriva" || p.papel === "v");

/** Envergadura e cordas da asa que já existe (para as partes novas saírem na mesma proporção). */
export function medidasDoGrupo(partes: ParteOuNova[]): MedidasModelo {
  const a = asaPrincipal(partes);
  if (!a || a.estacoes.length < 2) return {};
  const ult = a.estacoes[a.estacoes.length - 1];
  return { envergadura: 2 * ult.posicao, cordaRaiz: a.estacoes[0].corda, cordaPonta: ult.corda };
}

/** "Asa", "Asa 2", "Asa 3"… o primeiro nome livre. */
function nomeLivre(partes: ParteOuNova[], base: string): string {
  const usados = new Set(partes.map((p) => p.nome));
  if (!usados.has(base)) return base;
  let n = 2;
  while (usados.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Fuselagem nova; a segunda em diante nasce afastada em Z, para não ficar escondida dentro da primeira. */
export function novaFuselagem(partes: ParteOuNova[]): ParteFuselagem {
  const m = medidasDoGrupo(partes);
  const f = partesDoModelo("convencional", m).find((p): p is ParteFuselagem => p.tipo === "fuselagem")!;
  const quantas = partes.filter((p) => p.tipo === "fuselagem").length;
  return { ...f, nome: nomeLivre(partes, "Fuselagem"), pose: { ...f.pose, z: quantas ? Math.round(quantas * 0.2 * (m.envergadura ?? 1000)) : 0 } };
}

/** Asa nova; a segunda em diante nasce uma corda acima (biplano), à vista. */
export function novaAsa(partes: ParteOuNova[]): ParteAsa {
  const m = medidasDoGrupo(partes);
  const a = partesDoModelo("convencional", m).find((p): p is ParteAsa => p.tipo === "asa" && p.papel === "asa")!;
  const quantas = partes.filter((p) => p.tipo === "asa" && (p.papel ?? "asa") === "asa").length;
  return { ...a, nome: nomeLivre(partes, "Asa"), pose: { ...POSE_ZERO, y: quantas * a.estacoes[0].corda } };
}

export interface MudancaDeCauda {
  /** a lista nova do grupo inteiro (carenagens das partes que ficam, inclusive) */
  partes: ParteOuNova[];
  /** partes que deixam de existir (com as carenagens delas) */
  removidas: ParteDoGrupo[];
  avisos: string[];
}

export function mudancaDeCauda(partes: ParteDoGrupo[], tipo: TipoCauda): MudancaDeCauda {
  const forma = partes.filter((p): p is FeatureAsa | FeatureFuselagem => deAsaOuFuselagem(p));
  const r = trocarCauda<Parte>(forma as Parte[], tipo);
  if (r.partes === (forma as Parte[])) return { partes, removidas: [], avisos: r.avisos };
  const ficam = new Set(r.partes.map((p) => (p as Partial<FeatureAsa>).id).filter(Boolean));
  const carenagens = partes.filter((p): p is FeatureCarenagem => p.tipo === "carenagem");
  const vivas = carenagens.filter((c) => ficam.has(c.asa) && ficam.has(c.fuselagem));
  const removidas = partes.filter((p) => (p.tipo === "carenagem" ? !vivas.includes(p) : deAsaOuFuselagem(p) && !ficam.has(p.id)));
  return { partes: [...(r.partes as ParteOuNova[]), ...vivas], removidas, avisos: r.avisos };
}

// ---------- volumes de cauda ----------

const num = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Uma linha com os volumes e a faixa usual; null = sem asa ou sem cauda. Só geometria, não é conta de estabilidade. */
export function textoVolumes(partes: ParteOuNova[]): string | null {
  const forma = partes.filter((p) => deAsaOuFuselagem(p)) as Parte[];
  if (!forma.some(ehCauda)) return null;
  let v: ReturnType<typeof volumesDeCauda>;
  try {
    v = volumesDeCauda(forma);
  } catch {
    return null;
  }
  if (!v || !Number.isFinite(v.vh) || !Number.isFinite(v.vv)) return null;
  const [h0, h1] = VOLUME_CAUDA.faixaVh, [v0, v1] = VOLUME_CAUDA.faixaVv;
  return `Volume de cauda: horizontal ${num(v.vh, 2)} (usual ${num(h0, 2)}–${num(h1, 2)}) · vertical ${num(v.vv, 3)} (usual ${num(v0, 2)}–${num(v1, 2)}).`;
}

// ---------- vistas ----------

export type Vista = "cima" | "lado" | "frente";
export type P2 = [number, number];
type P3 = [number, number, number];

/** Ponto da aeronave (mm) → plano da vista: horizontal e vertical já no sentido da tela (vertical para baixo). */
export const PROJECAO: Record<Vista, (p: P3) => P2> = {
  cima: ([x, , z]) => [x, z],
  lado: ([x, y]) => [x, -y],
  frente: ([, y, z]) => [z, -y],
};

export function cascoConvexo(pontos: P2[]): P2[] {
  const p = [...pontos].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const giro = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const metade = (l: P2[]) => {
    const h: P2[] = [];
    for (const q of l) {
      while (h.length > 1 && giro(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...metade(p), ...metade([...p].reverse())];
}

export interface Desenho {
  id: string;
  poligonos: Record<Vista, P2[][]>;
}

const projetar = (f: (v: Vista) => P2[][]) => ({ cima: f("cima"), lado: f("lado"), frente: f("frente") });

function desenhoDaAsa(a: FeatureAsa): Desenho {
  const m = montarAsa(a), pose = a.pose ?? POSE_ZERO;
  const secoes = m.secoes.map((s): P3[] => [...s.extradorso, ...s.intradorso]);
  // meia asa, a outra metade da asa inteira (espelhada na raiz, antes da pose) e a repetição em Z = 0 (depois dela)
  const metades = a.inteira && !a.vertical ? [secoes, secoes.map((s) => s.map(([x, y, z]): P3 => [x, y, -z]))] : [secoes];
  const postas = metades.map((l) => l.map((s) => s.map((p) => aplicarPose(pose, p) as P3)));
  if (a.espelhar && !a.inteira) postas.push(...postas.map((l) => l.map((s) => s.map(([x, y, z]): P3 => [x, y, -z]))));
  return {
    id: a.id,
    poligonos: projetar((v) => postas.flatMap((l) => l.slice(1).map((s, i) => cascoConvexo([...l[i], ...s].map(PROJECAO[v]))))),
  };
}

const FATIAS = 24, PONTOS_DO_ANEL = 8;

function desenhoDaFuselagem(f: FeatureFuselagem): Desenho {
  const pose = f.pose ?? POSE_ZERO, s = superficieFuselagem(f);
  let aneis: P3[][];
  if (s) {
    aneis = Array.from({ length: FATIAS + 1 }, (_, i) => {
      const x = s.x0 + ((s.x1 - s.x0) * i) / FATIAS;
      return (["esquerda", "direita"] as const).flatMap((lado) =>
        Array.from({ length: PONTOS_DO_ANEL + 1 }, (_, t) => aplicarPose(pose, s.ponto(x, t / PONTOS_DO_ANEL, lado)) as P3));
    });
  } else {
    // extrusão: a forma vem do esboço; aqui só a linha do comprimento
    aneis = [0, f.comprimento ?? 0].map((x) => [aplicarPose(pose, [x, 0, 0]) as P3]);
  }
  const todas = f.espelhar ? [aneis, aneis.map((a) => a.map(([x, y, z]): P3 => [x, y, -z]))] : [aneis];
  return {
    id: f.id,
    poligonos: projetar((v) => todas.map((l) => {
      if (v === "frente") return cascoConvexo(l.flat().map(PROJECAO[v]));
      // a pose não muda o X: por fatia, o menor e o maior valor na outra direção
      const faixa = l.map((a) => {
        const q = a.map(PROJECAO[v]);
        return { u: q[0][0], min: Math.min(...q.map((p) => p[1])), max: Math.max(...q.map((p) => p[1])) };
      });
      return [...faixa.map((c): P2 => [c.u, c.min]), ...[...faixa].reverse().map((c): P2 => [c.u, c.max])];
    })),
  };
}

export interface VistasDaAeronave {
  /** na ordem de desenho: fuselagens, asas, caudas (a última fica por cima ao tocar) */
  desenhos: Desenho[];
  /** `id` → por que a parte não aparece no desenho */
  falhas: Record<string, string>;
}

/** Contornos das partes na posição delas; `ocultas` (suprimidas) não entram. A carenagem não tem desenho. */
export function vistasDaAeronave(partes: ParteDoGrupo[], ocultas: (p: ParteDoGrupo) => boolean = (p) => p.suprimida): VistasDaAeronave {
  const ordem = (p: ParteDoGrupo) => (p.tipo === "fuselagem" ? 0 : ehCauda(p) ? 2 : 1);
  const r: VistasDaAeronave = { desenhos: [], falhas: {} };
  for (const p of [...partes].sort((a, b) => ordem(a) - ordem(b))) {
    if (p.tipo === "carenagem" || ocultas(p)) continue;
    try {
      r.desenhos.push(p.tipo === "asa" ? desenhoDaAsa(p) : desenhoDaFuselagem(p));
    } catch (e) {
      r.falhas[p.id] = (e as Error).message;
    }
  }
  return r;
}
