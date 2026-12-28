// Onde um componente nasce ao ser posto (docs/global/componentes-aeromodelo.md §3.3): motor no nariz, bateria no centro de
// massa esperado, servo na asa, o resto na fuselagem. É só partida; quem põe move depois. Conta pura.

import { formaDaAsa, formaDaFuselagem, planta, secaoDaAsa, type FormaAsa, type FormaFuselagem } from "../aeronave/estrutura/forma";
import { estaSuprimida, lerPose } from "../aeronave/grupo";
import { asaPrincipal } from "../aeronave/modelos";
import type { FeatureFuselagem, Pose } from "../aeronave/tipos";
import type { Documento, Feature, FeatureAsa, FeatureComponente, Ficha } from "../model";
import { caixaDoBloco, invasao, TOLERANCIA } from "./avisos";
import { colocadosDe, fichaDe } from "./edicao";
import { encaixeDa, receitaDa } from "./geradores/registro";
import { aplicar, compor, lugarDaParte, lugarDaPose, poseDoLugar, unidades, type Lugar, type PoseLivre } from "./lugar";
import { ehReceita } from "./receita";
import type { Bloco, Categoria, V3 } from "./tipos";

/** fração da corda média, a partir do ataque: centro de massa de um convencional com ≈ 10 % de margem */
const CENTRO_NA_CORDA = 0.3;
/** meio da faixa de 25 a 40 % da corda, no meio da semienvergadura */
const SERVO_NA_CORDA = 0.325, NO_VAO = 0.5;
/** mm entre um componente e outro na fila */
const VAO = 5;

const corpoDe = (ficha: Ficha | undefined): Bloco[] => { const r = receitaDa(ficha); return ehReceita(r) ? r.apoio.blocos.filter((b) => b.que === "corpo") : []; };
/** Caixa do corpo com a origem no lugar dele e sem giro. */
function medidasDo(blocos: Bloco[]): { meio: V3; meia: V3 } {
  if (!blocos.length) return { meio: [0, 0, 0], meia: [10, 10, 10] };
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const b of blocos) {
    const c = caixaDoBloco(b, lugarDaPose({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }));
    for (let i = 0; i < 3; i++) { const m = c.meia.reduce((s, v, k) => s + v * Math.abs(c.eixos[k][i]), 0); min[i] = Math.min(min[i], c.centro[i] - m); max[i] = Math.max(max[i], c.centro[i] + m); }
  }
  return { meio: min.map((v, i) => (v + max[i]) / 2) as V3, meia: min.map((v, i) => (max[i] - v) / 2) as V3 };
}

interface Onde<F> { forma: F; lugar: Lugar }
const lerForma = <F>(pose: Partial<Pose> | undefined, criar: () => F): Onde<F> | null => {
  try { return { forma: criar(), lugar: lugarDaParte(lerPose(pose ?? {})) }; } catch { return null; }
};

/** X da aeronave onde deve ficar o centro de massa: 30 % da corda média da asa. */
function centroEsperado({ forma, lugar }: Onde<FormaAsa>): number {
  let area = 0, soma = 0;
  const l = planta(forma);
  for (let i = 1; i < l.length; i++) for (let k = 0; k < 20; k++) {
    const u = (k + 0.5) / 20, a = l[i - 1], b = l[i], min = a.min + (b.min - a.min) * u, c = a.max - a.min + (b.max - b.min - a.max + a.min) * u, faixa = c * (b.s - a.s);
    // cada faixa pesa pela corda ao quadrado: é a definição da corda média aerodinâmica
    area += faixa * c; soma += faixa * c * (min + CENTRO_NA_CORDA * c);
  }
  return aplicar(lugar, forma.naPeca([area ? soma / area : 0, 0, 0]))[0];
}

/** Pose, na aeronave, do componente novo com a `ficha` no `grupo`; sem fuselagem nem asa legíveis, a origem. */
export function posicaoSugerida(doc: Documento, grupo: string, ficha: Ficha): PoseLivre {
  const limite = doc.retrocesso ?? doc.features.length, vivas = doc.features.slice(0, limite).filter((f) => !estaSuprimida(f, doc.features));
  const doGrupo = <T extends Feature>(tipo: T["tipo"]) => vivas.filter((f): f is T => f.tipo === tipo && "aeronave" in f && f.aeronave === grupo);
  const fus = doGrupo<FeatureFuselagem>("fuselagem").flatMap((f) => lerForma<FormaFuselagem>(f.pose, () => formaDaFuselagem(f)) ?? []).sort((a, b) => b.forma.ate - b.forma.de - a.forma.ate + a.forma.de)[0];
  const principal = asaPrincipal(doGrupo<FeatureAsa>("asa") as Parameters<typeof asaPrincipal>[0]) as FeatureAsa | undefined;
  // só para situar: a forma sem móveis nem ponta basta
  const asa = principal && lerForma<FormaAsa>(principal.pose, () => formaDaAsa({ ...principal, superficies: undefined, winglet: undefined, transicao: "regrada" }));

  const meus = corpoDe(ficha), { meio, meia } = medidasDo(meus), categoria = ficha.categoria as Categoria;
  const pose = (t: V3, ry = 0): PoseLivre => ({ x: Math.round(t[0]), y: Math.round(t[1]), z: Math.round(t[2]), rx: 0, ry, rz: 0 });
  // os que já estão lá, cada unidade com as suas caixas
  const { componentes, partes } = colocadosDe(doc, grupo), vivos = new Map(vivas.filter((f): f is FeatureComponente => f.tipo === "componente").map((f) => [f.id, fichaDe(doc, f)]));
  const postos = unidades(componentes, partes).unidades.flatMap((u) => { const f = vivos.get(u.id); return f ? [{ lugar: u.lugar, ficha: f, caixas: corpoDe(f).map((b) => caixaDoBloco(b, u.lugar)) }] : []; });
  const livre = (p: PoseLivre) => { const l = lugarDaPose(p); return !meus.some((b) => { const c = caixaDoBloco(b, l); return postos.some((o) => o.caixas.some((x) => invasao(c, x) > TOLERANCIA)); }); };
  /** O primeiro lugar vago da fila; cheia, o primeiro. */
  const vago = (em: (k: number) => PoseLivre) => { for (let k = 0; k < 40; k++) { const p = em(k); if (livre(p)) return p; } return em(0); };

  // hélice no eixo do motor e braço na estria do servo que ainda não têm
  const mae = categoria === "helice" ? "motorEletrico" : categoria === "braco" ? "servo" : undefined;
  for (const o of mae ? postos : []) {
    if (o.ficha.categoria !== mae) continue;
    const l = compor(o.lugar, encaixeDa(o.ficha));
    if (!postos.some((q) => q.ficha.categoria === categoria && Math.hypot(...q.lugar.t.map((v, i) => v - l.t[i])) < 1)) return poseDoLugar(l);
  }

  if (fus && (categoria === "motorEletrico" || categoria === "helice")) {
    // o eixo do gerador sai em +X; o nariz da aeronave é −X
    return pose(aplicar(fus.lugar, [fus.forma.de, fus.forma.pele.secaoEm(fus.forma.de).centroY, 0]), 180);
  }
  if (asa && (categoria === "servo" || categoria === "horn" || categoria === "braco")) {
    const { forma, lugar } = asa, fracao = categoria === "horn" ? 0.75 : SERVO_NA_CORDA;
    return vago((k) => {
      // o próximo vai para mais perto da raiz
      const s = Math.max(forma.de, forma.de + (forma.ate - forma.de) * NO_VAO - k * (2 * meia[2] + VAO)), { ext, int } = secaoDaAsa(forma, s), xs = [...ext, ...int].map((q) => q[0]);
      const x = Math.min(...xs) + fracao * (Math.max(...xs) - Math.min(...xs)), y = (l: [number, number][]) => l.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))[1];
      const alto = Math.max(y(ext), y(int)), t = aplicar(lugar, forma.naPeca([x, categoria === "horn" ? alto : (y(ext) + y(int)) / 2, s]));
      return pose(categoria === "horn" ? t : [t[0] - meio[0], t[1] - meio[1], t[2] - meio[2]]);
    });
  }
  if (!fus) return pose(asa ? [centroEsperado(asa) - meio[0], aplicar(asa.lugar, [0, 0, 0])[1] - meio[1], 0] : [0, 0, 0]);

  const { forma, lugar } = fus, nariz = aplicar(lugar, [forma.de, 0, 0])[0], cauda = aplicar(lugar, [forma.ate, 0, 0])[0], centro = asa ? Math.min(cauda, Math.max(nariz, centroEsperado(asa))) : (nariz + cauda) / 2;
  const naFuselagem = (x: number) => {
    const X = Math.min(cauda - meia[0], Math.max(nariz + meia[0], x)), t = aplicar(lugar, [X - lugar.t[0], forma.pele.secaoEm(X - lugar.t[0]).centroY, 0]);
    return pose([t[0] - meio[0], t[1] - meio[1], t[2] - meio[2]]);
  };
  const bateria = postos.filter((o) => o.ficha.categoria === "bateria").flatMap((o) => o.caixas).map((c) => c.centro[0] + c.meia.reduce((s, v, k) => s + v * Math.abs(c.eixos[k][0]), 0));
  const inicio = categoria === "esc" ? (nariz + centro) / 2 : categoria === "receptor" ? Math.max(centro + 40, ...bateria) + VAO + meia[0] : centro;
  // a fila segue para a cauda; o regulador, para o nariz
  return vago((k) => naFuselagem(inicio + (categoria === "esc" ? -1 : 1) * k * VAO * 2));
}
