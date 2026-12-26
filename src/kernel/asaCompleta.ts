// Asa com superfícies móveis e winglet (docs/funcional/aeronave.md §6, "Como ficou a A10/A11"). Junta os motores na
// ordem que eles pedem: asa sem pose → aberturas das superfícies → winglet → pose e cópia de `espelhar`.
// As móveis são corpos separados. A forma fechada delas sai do corte da asa e vai junto com ela, em texto; a deflexão
// é aplicada depois, por móvel: mudar só a deflexão não refaz a asa.
// Sem `superficies` nem `winglet`, é a mesma asa de `solidoAsa`. Falha de um deles é aviso, e o resto sai.

import { cast, getOC, makeCompound, measureDistanceBetween, type AnyShape, type Shape3D } from "replicad";
import { montarAsa, mm, type AsaGuiada } from "../aerofolios/asa";
import { avisoDeCurso, deflexaoOposta, paraCorte, tituloSuperficie, type SuperficiePronta } from "../aeronave/superficies";
import type { ParamAsa, Vec3 } from "../model";
import { naAeronave, solidoAsa, type FaceDaAsa, type SolidoAsa } from "./asa";
import { espelharEmZ, posicionar } from "./pose";
import { ehFatal } from "./regenerar";
import { cortarAsa, defletir, type MovelFechada } from "./superficies";
import { listarTopo } from "./topologia";
import { comWinglet } from "./winglet";

/** Móvel fechada, sem pose e sem formas do kernel: pode ficar guardada com a asa. */
export interface MovelGuardada {
  /** posição em `superficies` */
  indice: number;
  /** "flap1", "flap1E" no lado espelhado da asa inteira, "flap1M" na cópia de `espelhar` */
  item: string;
  espelhada: boolean;
  copia: boolean;
  /** lado em que a asa foi desenhada (−1 só com curvas no lado negativo) */
  lado: 1 | -1;
  geometria: SuperficiePronta;
  /** BREP; as faces são citadas pela posição na lista do sólido */
  forma: string;
  faces: { entidade: string; rotulo: string; i: number }[];
}

/** Pele do winglet de um lado, já na posição final, para saber se uma móvel girada encosta nela. */
export interface PeleDoWinglet {
  caixa: [Vec3, Vec3];
  forma: string;
}

export interface AsaCompleta extends SolidoAsa {
  moveis: MovelGuardada[];
  winglets: PeleDoWinglet[];
}

type OC = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const escrever = (s: AnyShape) => (getOC() as unknown as OC).BRepToolsWrapper.Write(s.wrapped) as string;
const ler = (t: string) => cast((getOC() as unknown as OC).BRepToolsWrapper.Read(t));

const frase = (e: unknown, padrao: string) => (e instanceof Error ? e.message : padrao);

/** Os parâmetros que mudam o corpo da asa: a deflexão só entra quando faz o nariz da móvel crescer. */
export const semDeflexao = <P extends { superficies?: ParamAsa["superficies"] }>(p: P): P => (p.superficies?.length ? { ...p, superficies: p.superficies.map(paraCorte) } : p);

/** Asa cortada, antes da pose: em texto, fora da memória do kernel. */
interface Cortada {
  forma: string;
  faces: MovelGuardada["faces"];
  avisos: string[];
  moveis: MovelGuardada[];
}
/** As últimas asas cortadas: mover ou espelhar a asa não repete o corte, que leva segundos. */
const cortadas = new Map<string, Cortada>();
const MAX_CORTADAS = 8;
export const esquecerCortadas = () => cortadas.clear();

/** Asa pronta e posicionada, com as aberturas e o winglet; as móveis vêm fechadas (`movelNaAsa` as põe no lugar). */
export function asaCompleta(p: ParamAsa, guiada?: AsaGuiada): AsaCompleta {
  if (!p.superficies?.length && !p.winglet) return { ...solidoAsa(p, guiada), moveis: [], winglets: [] };
  if (p.espelhar && p.inteira) solidoAsa(p, guiada); // recusa antes do trabalho todo, com o motivo de lá
  const local = { ...semDeflexao(p), pose: undefined, espelhar: false };
  const chave = JSON.stringify([{ ...local, id: 0, nome: 0, suprimida: 0, mesclar: 0, aeronave: 0, papel: 0 }, guiada]);
  let asa: SolidoAsa, moveis: MovelGuardada[];
  const g = cortadas.get(chave);
  if (g) {
    const solido = ler(g.forma) as Shape3D, doSolido = listarTopo(solido, "face");
    moveis = g.moveis;
    asa = { solido, avisos: g.avisos, faces: g.faces.map(({ entidade, rotulo, i }) => ({ entidade, rotulo, face: doSolido[i] })) };
  } else {
    ({ moveis, ...asa } = cortada(local, guiada));
    const faces = indices(asa);
    // a asa suave só com winglet traz faces soltas do sólido: não dá para guardar pela posição
    if (faces.every((f) => f.i >= 0)) {
      if (cortadas.size >= MAX_CORTADAS) cortadas.delete(cortadas.keys().next().value!);
      cortadas.set(chave, { forma: escrever(asa.solido), faces, avisos: asa.avisos, moveis });
    }
  }
  if (p.espelhar) moveis = moveis.flatMap((m) => [m, { ...m, copia: true, item: `${m.item}M` }]);
  const posta = naAeronave(p, asa);
  return { ...posta, moveis, winglets: moveis.length ? peles(posta.faces) : [] };
}

const indices = ({ solido, faces }: Pick<SolidoAsa, "solido" | "faces">): MovelGuardada["faces"] => {
  const doSolido = listarTopo(solido, "face");
  return faces.map(({ entidade, rotulo, face }) => ({ entidade, rotulo, i: doSolido.findIndex((x) => x.isSame(face)) }));
};

/** Aberturas e winglet na asa sem pose. */
function cortada(corte: ParamAsa, guiada?: AsaGuiada): SolidoAsa & { moveis: MovelGuardada[] } {
  let asa = solidoAsa(corte, guiada), moveis: MovelGuardada[] = [];
  let naPonta: SuperficiePronta | undefined;

  if (corte.superficies?.length) {
    const avisos = [...asa.avisos];
    try {
      const c = cortarAsa(corte, asa, guiada), lado = montarAsa(corte, guiada).lado;
      avisos.push(...c.falhas.map((f) => `${f.motivo} A asa ficou sem ele.`));
      naPonta = c.moveis.find((m) => m.geometria.naPonta)?.geometria;
      moveis = c.moveis.map((m) => guardar(m, corte, lado));
      asa = { solido: c.solido, faces: c.faces, avisos };
    } catch (e) {
      if (ehFatal(e)) throw e;
      asa = { ...asa, avisos: [...avisos, `A asa ficou sem as superfícies móveis: ${frase(e, "o kernel não conseguiu cortá-la. Mude o trecho, a corda ou a folga.")}`] };
    }
  }

  if (corte.winglet && naPonta) {
    // a lâmina é costurada no contorno da ponta, e a abertura o interrompe
    asa = { ...asa, avisos: [...asa.avisos, `A asa ficou sem o winglet: o ${naPonta.nome} vai até a ponta, onde ele se apoia. Termine a superfície antes de ${mm(naPonta.sup.ate)}.`] };
  } else if (corte.winglet) asa = comWinglet(asa, corte, corte.winglet, guiada);
  return { ...asa, moveis };
}

function guardar(m: MovelFechada, p: ParamAsa, lado: 1 | -1): MovelGuardada {
  return {
    indice: p.superficies!.indexOf(m.geometria.sup), item: m.prefixo, espelhada: m.espelhada, copia: false, lado, geometria: m.geometria, forma: escrever(m.solido), faces: indices(m),
  };
}

/** Faces do winglet juntas por lado (E, M ou nenhum). */
function peles(faces: FaceDaAsa[]): PeleDoWinglet[] {
  const lados = new Map<string, FaceDaAsa[]>();
  for (const f of faces) {
    if (!f.entidade.startsWith("winglet")) continue;
    const lado = /[EM]$/.exec(f.entidade)?.[0] ?? "";
    lados.set(lado, [...(lados.get(lado) ?? []), f]);
  }
  return [...lados.values()].map((l) => {
    const junta = makeCompound(l.map((f) => f.face.clone()));
    const r = { caixa: junta.boundingBox.bounds as [Vec3, Vec3], forma: escrever(junta) };
    junta.delete();
    return r;
  });
}

/** Deflexão da móvel: o lado espelhado e a cópia de `espelhar` seguem `ladoOposto`. */
export function deflexaoDaMovel(p: ParamAsa, m: MovelGuardada): number {
  const s = p.superficies![m.indice];
  return m.espelhada || m.copia ? deflexaoOposta(s) : s.deflexao;
}

/** Móvel girada e no lugar dela na aeronave. Encostar na asa ou no winglet é aviso: a móvel sai como foi pedida. */
export function movelNaAsa(p: ParamAsa, m: MovelGuardada, winglets: PeleDoWinglet[], deflexao = deflexaoDaMovel(p, m)): SolidoAsa {
  const solido = ler(m.forma) as Shape3D, doSolido = listarTopo(solido, "face"), s = p.superficies![m.indice], avisos: string[] = [];
  const faces = m.faces.map(({ entidade, rotulo, i }): FaceDaAsa => ({ entidade, rotulo, face: doSolido[i] }));
  const aberta = defletir(p, { id: s.id, prefixo: m.item, nome: m.geometria.nome, espelhada: m.espelhada, deflexao, solido, faces, geometria: m.geometria }, m.lado, deflexao);
  let r = posicionar(aberta.solido, aberta.faces, p.pose);
  if (m.copia) {
    const c = espelharEmZ(r.solido, r.faces);
    r = { solido: c.solido, faces: c.faces.map((f) => ({ ...f, entidade: `${f.entidade}M`, rotulo: `${f.rotulo} (cópia espelhada)` })) };
  }
  const curso = avisoDeCurso(s, m.geometria.livre, deflexao);
  if (curso) avisos.push(curso);
  if (encosta(r.solido, winglets)) avisos.push(`${tituloSuperficie(s)}: a ${deflexao.toLocaleString("pt-BR").replace("-", "−")}° encosta no winglet. Termine a superfície mais longe da ponta ou reduza a inclinação do winglet.`);
  return { ...r, avisos };
}

/** Só mede contra o winglet que está na caixa da móvel: o comum é nenhum. */
function encosta(s: Shape3D, winglets: PeleDoWinglet[]): boolean {
  if (!winglets.length) return false;
  const [a, b] = s.boundingBox.bounds as [Vec3, Vec3];
  return winglets.some(({ caixa: [c, d], forma }) => {
    if ([0, 1, 2].some((k) => a[k] > d[k] || b[k] < c[k])) return false;
    const pele = ler(forma);
    try {
      return measureDistanceBetween(s, pele) < 1e-3;
    } finally {
      pele.delete();
    }
  });
}

/**
 * Superfícies que entram no trecho da asa coberto por uma carenagem (`de` e `ate` no Z da asa sem pose; `espelhado` = a
 * cópia de `espelhar`). Um aviso por superfície, com o que dá para fazer.
 */
export function superficiesNaCarenagem(p: ParamAsa, moveis: MovelGuardada[], semi: number, trechos: { de: number; ate: number; espelhado: boolean }[]): string[] {
  const avisos = new Map<number, string>();
  for (const m of moveis) for (const t of trechos) {
    if (t.espelhado !== m.copia || avisos.has(m.indice)) continue;
    const s = p.superficies![m.indice], sinal = m.lado * (m.espelhada ? -1 : 1), [a, b] = sinal > 0 ? [t.de, t.ate] : [-t.ate, -t.de], [min, max] = m.geometria.vao;
    if (max <= a || min >= b) continue;
    const saidas = [
      ...(a > 0 ? [`termine em até ${mm(Math.floor(10 * (a - max + s.ate)) / 10)}`] : []),
      ...(b < semi ? [`comece a partir de ${mm(Math.ceil(10 * (b - min + s.de)) / 10)}`] : []),
    ];
    avisos.set(m.indice, `Carenagem: o ${m.geometria.nome} entra no trecho da asa que ela cobre${saidas.length ? `; na superfície, ${saidas.join(" ou ")}, ou diminua a carenagem` : ""}.`);
  }
  return [...avisos.values()];
}
