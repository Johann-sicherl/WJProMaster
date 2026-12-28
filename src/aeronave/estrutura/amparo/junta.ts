// A junta desmontável da asa vista pelo amparo (docs/funcional/estrutura-aeronave.md §10.11, E5g): o que ela ocupa na
// fuselagem e quanto uma forma precisa andar para sair de lá. Conta pura; a malha exata é conferida em unir.ts.
//
// Os eixos do tubo e do parafuso são paralelos a Z: cada peça é um trecho de |Z| com um disco no plano XY, que no pé
// que desce a 45° para a mesa vira uma faixa para o lado do nariz.

import type { P2 } from "../../../aerofolios/curva";
import type { Caixa } from "../../../componentes/avisos";
import { escalar } from "../../../componentes/lugar";
import type { V3 } from "../../../componentes/tipos";
import type { EncaixeDaJunta } from "../plano";
import { REGRAS } from "../regras";
import type { Candidato, PlanoDoAmparo } from "./tipos";

/** O que se atrapalha: o caminho por onde a peça entra, que ninguém ocupa, ou o material impresso, que o componente não corta. */
export type OndeBate = "tubo" | "parafuso" | "luva" | "reforco";
export const NOMES_DA_JUNTA: Record<OndeBate, string> = {
  tubo: "no caminho do tubo da junta da asa", parafuso: "no caminho do parafuso da junta da asa e da chave dele",
  luva: "no lugar da luva do tubo da junta da asa", reforco: "no lugar do reforço do parafuso da junta da asa",
};

interface Trecho { onde: OndeBate; eixo: P2; raio: number; /** |Z| */ de: number; ate: number; /** mm para o nariz */ desce: number }
/** Contorno convexo no plano XY dentro de um trecho de Z; `null` = não chega lá. */
type Sombra = (de: number, ate: number) => P2[] | null;

const LONGE = 1e4, FATIA = 2;

/** `certo`: só o que é da junta com certeza. Senão, com a boca em funil e o pé, por cima: serve para dizer até onde afastar. */
function trechosDaJunta({ tubo: t, parafuso: b }: EncaixeDaJunta, certo: boolean, meia: number): Trecho[] {
  const mais = certo ? 0 : t.boca, l: Trecho[] = [
    { onde: "tubo", eixo: t.eixo, raio: t.furo / 2, de: 0, ate: t.dentro, desce: 0 },
    { onde: "tubo", eixo: t.eixo, raio: t.furo / 2 + mais, de: t.dentro, ate: LONGE, desce: 0 },
    // a chave só precisa do vão pedido a partir do apoio da cabeça
    { onde: "parafuso", eixo: b.eixo, raio: b.passagem, de: Math.max(0, b.apoio - b.vao), ate: b.apoio, desce: 0 },
    { onde: "parafuso", eixo: b.eixo, raio: b.furo / 2, de: b.apoio, ate: LONGE, desce: 0 },
  ];
  for (const [onde, eixo, raio, de] of [["luva", t.eixo, t.luva / 2 + mais, t.dentro], ["reforco", b.eixo, b.disco, b.apoio]] as const) {
    if (certo) l.push({ onde, eixo, raio, de, ate: LONGE, desce: 0 });
    else for (let z = de; z < Math.max(meia, de + FATIA); z += FATIA) l.push({ onde, eixo, raio, de: z, ate: z + FATIA, desce: z + FATIA - de + mais });
  }
  return l;
}

/** Contorno convexo dos pontos, sem repetir (cadeia monótona). */
function casco(pontos: P2[]): P2[] {
  const l = [...pontos].sort((a, b) => a[0] - b[0] || a[1] - b[1]), meia = (v: P2[]) => {
    const h: P2[] = [];
    for (const p of v) {
      while (h.length > 1) { const [a, b] = h.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 1e-12) h.pop(); else break; }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return l.length < 2 ? l : [...meia(l), ...meia(l.reverse())];
}

/** Sombra exata da caixa cortada no trecho: cantos de dentro e arestas que cruzam os dois planos. */
export const sombraDaCaixa = (c: Caixa): Sombra => {
  const cantos = Array.from({ length: 8 }, (_, i) => c.centro.map((v, q) => v + c.eixos.reduce((s, e, j) => s + (i & (1 << j) ? 1 : -1) * c.meia[j] * e[q], 0)) as V3);
  return (de, ate) => {
    const l: P2[] = cantos.filter((p) => p[2] >= de && p[2] <= ate).map((p) => [p[0], p[1]]);
    cantos.forEach((a, i) => [1, 2, 4].forEach((j) => {
      if (i & j) return;
      const b = cantos[i | j];
      for (const z of [de, ate]) if ((a[2] - z) * (b[2] - z) < 0) { const s = (z - a[2]) / (b[2] - a[2]); l.push([a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])]); }
    }));
    return l.length ? casco(l) : null;
  };
};

const ateSegmento = (p: P2, a: P2, b: P2) => {
  const d = [b[0] - a[0], b[1] - a[1]], q = d[0] * d[0] + d[1] * d[1], s = q > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / q)) : 0;
  return Math.hypot(p[0] - a[0] - s * d[0], p[1] - a[1] - s * d[1]);
};
/** Do contorno convexo até a faixa do trecho, com o contorno andado `anda`; 0 = um dentro do outro. */
function distancia(l: P2[], t: Trecho, [ax, ay]: P2): number {
  const b: P2 = [t.eixo[0] - ax, t.eixo[1] - ay], a: P2 = [b[0] - t.desce, b[1]], n = l.length;
  const dentro = (p: P2) => n > 2 && l.every((q, i) => { const o = l[(i + 1) % n]; return (o[0] - q[0]) * (p[1] - q[1]) - (o[1] - q[1]) * (p[0] - q[0]) >= 0; });
  if (dentro(a) || dentro(b)) return 0;
  let menor = Infinity;
  for (let i = 0; i < n; i++) {
    const p = l[i], q = l[(i + 1) % n];
    // a faixa é deitada em Y constante: cruza a aresta do contorno?
    if (t.desce > 0 && (p[1] - b[1]) * (q[1] - b[1]) < 0) { const x = p[0] + ((b[1] - p[1]) / (q[1] - p[1])) * (q[0] - p[0]); if (x >= a[0] && x <= b[0]) return 0; }
    menor = Math.min(menor, ateSegmento(p, a, b), ateSegmento(a, p, q), ateSegmento(b, p, q));
  }
  return menor;
}

/** O que se confere: `material` = também não pode tomar o lugar da luva e do reforço (o amparo pode: funde com eles). */
export interface FormaNoCaminho { sombra: Sombra; material: boolean }

export type MedidorDaJunta = (formas: readonly FormaNoCaminho[], anda?: P2) => OndeBate | null;
/** Diz em que as formas batem, andadas `anda` em X e Y. Encostar não é bater. `meia`: até onde vai a fuselagem em |Z|. */
export function medidorDaJunta(e: EncaixeDaJunta, certo: boolean, meia: number): MedidorDaJunta {
  const trechos = trechosDaJunta(e, certo, meia), guardadas = new Map<FormaNoCaminho, (P2[] | null)[][]>();
  return (formas, anda = [0, 0]) => {
    for (const [i, t] of trechos.entries()) for (const f of formas) {
      if (!f.material && (t.onde === "luva" || t.onde === "reforco")) continue;
      let l = guardadas.get(f);
      if (!l) guardadas.set(f, (l = []));
      const v = (l[i] ??= [f.sombra(t.de, t.ate), f.sombra(-t.ate, -t.de)]);
      if (v.some((c) => c && distancia(c, t, anda) < t.raio - 1e-6)) return t.onde;
    }
    return null;
  };
}

/** O motor é redondo no eixo dele, e a caixa pode vir girada: a mesma, com um lado no plano XY. */
function semRolar(c: Caixa, n: V3): Caixa {
  const i = [0, 1, 2].reduce((a, b) => (Math.abs(escalar(c.eixos[b], n)) > Math.abs(escalar(c.eixos[a], n)) ? b : a)), x = c.eixos[i], h = Math.hypot(x[0], x[1]), raio = Math.max(...c.meia.filter((_, j) => j !== i));
  if (h < 1e-9) return c;
  return { centro: c.centro, meia: [c.meia[i], raio, raio], eixos: [x, [-x[1] / h, x[0] / h, 0], [(-x[2] * x[0]) / h, (-x[2] * x[1]) / h, h]] };
}

/** O que do amparo e do componente já se sabe no plano: lugar do componente, com a folga, e base. */
export const formasCertas = (a: PlanoDoAmparo): { componente: FormaNoCaminho[]; amparo: FormaNoCaminho[] } => ({
  componente: a.vaos.map((c) => ({ sombra: sombraDaCaixa(a.tipo === "paredeDeFogo" ? semRolar(c, a.assento.normal) : c), material: true })),
  amparo: [{ sombra: sombraDaCaixa(a.base), material: false }],
});

/** Até onde a borda sobe do assento (mm); com batente, vale a altura dele. */
const BORDA = 3;
/** mm além da linha de contato: ao longo da rampa a pele pode ficar mais longe */
const ALEM = 5;
/** As mesmas e, por cima, o que a malha soma: parede em volta, bordas e as pernas, com a rampa para o lado da mesa. */
export function formasPorCima(a: PlanoDoAmparo): FormaNoCaminho[] {
  const { componente, amparo } = formasCertas(a), n = a.assento.normal, eixos = a.base.eixos, m = a.base.meia;
  const fundo = 2 * m[0], sobe = a.batente?.altura ?? BORDA, naCasca = (l: Candidato[]) => l.filter((c) => a.tipo !== "paredeDeFogo" && c.ligar === "casca" && c.linha), diretas = naCasca(a.ligacoes);
  // sem ligação à casca, a malha escolhe um lado ou um par: valem todos
  const cascas = diretas.length ? diretas : naCasca(a.candidatos);
  // o contorno da perna em pernas.ts: a rampa nasce no meio da base (ou, saindo do verso, do alto da borda) e abre até a pele
  const pernas = cascas.map((c): FormaNoCaminho => {
    const linha = c.linha!, corre = [0, 1, 2].map((i) => linha[linha.length - 1].de[i] - linha[0].de[i]) as V3, comprida = Math.hypot(...corre);
    // a rampa desce ao longo da linha, que na base torta não é o eixo da fuselagem
    const p: P2 = comprida > 1e-6 ? [Math.abs(corre[0]) / comprida, (Math.sign(corre[0] || 1) * corre[1]) / comprida] : [1, 0];
    const l = casco(linha.flatMap(({ de, ate }) => {
      const v = ate.map((x, i) => x - de[i]) as V3, longe = Math.hypot(...v) || 1, d = v.map((x) => x / longe) as V3;
      const atras = escalar(d, n) < -0.5 ? fundo + sobe : eixos.reduce((q, e, i) => q + m[i] * Math.abs(escalar(e, d)), 0);
      // na largura, a perna tem a da base; do lado, sobe até a borda
      const i = [0, 1, 2].find((q) => Math.abs(escalar(eixos[q], d)) < 0.5 && Math.abs(escalar(eixos[q], corre)) <= comprida / 2) ?? 0, meia = m[i] + (i ? 0 : sobe), w = eixos[i];
      return [-atras, longe + ALEM].flatMap((t) => [0, -REGRAS.rampa * (t + atras + sobe)].flatMap((x) => [-meia, meia].map((s): P2 => [de[0] + t * d[0] + x * p[0] + s * w[0], de[1] + t * d[1] + x * p[1] + s * w[1]])));
    }));
    // corre da base à pele: em todo Z, a mesma sombra
    return { sombra: () => l, material: false };
  });
  return [...componente, ...amparo, { sombra: sombraDaCaixa(a.envelope), material: false }, ...pernas];
}
