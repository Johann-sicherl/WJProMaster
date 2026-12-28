// Edição dos componentes no documento (docs/global/componentes-aeromodelo.md §3.3 e §3.4): pôr, copiar, repetir, separar
// o espelho e soltar de quem é excluído. Funções puras (sem DOM e sem kernel), testadas em Node.

import { idDaAeronave, lerPose } from "../aeronave/grupo";
import type { Pose } from "../aeronave/tipos";
import { nomeUnico, novaFeature, type Documento, type Feature, type FeatureComponente, type Ficha } from "../model";
import { encaixeDa, receitaDa } from "./geradores/registro";
import { compor, escalar, espelharPose, girar, lugarDaPose, poseDoLugar, soltarDaParte, unidades, type Colocado, type PoseLivre } from "./lugar";
import { ehReceita } from "./receita";
import type { V3 } from "./tipos";

const eComponente = (f: Feature | undefined): f is FeatureComponente => f?.tipo === "componente";
export const fichaDe = (doc: Documento, c: FeatureComponente): Ficha | undefined => doc.fichas?.find((x) => x.id === c.ficha);
const poseDaParte = (f: Feature | undefined): Pose | undefined => (f?.tipo === "asa" || f?.tipo === "fuselagem" ? lerPose(f.pose ?? {}) : undefined);

/** O que `unidades` pede, para os componentes de uma aeronave (os suprimidos vêm junto: a tela filtra). */
export function colocadosDe(doc: Documento, grupo: string): { componentes: Colocado[]; partes: Map<string, Pose> } {
  const porId = new Map(doc.features.map((f) => [f.id, f])), partes = new Map<string, Pose>(), componentes: Colocado[] = [];
  for (const f of doc.features) {
    if (idDaAeronave(f) !== grupo) continue;
    const p = poseDaParte(f);
    if (p) partes.set(f.id, p);
    if (!eComponente(f)) continue;
    const mae = f.montadoEm === undefined ? undefined : porId.get(f.montadoEm);
    componentes.push({ id: f.id, pose: f.pose, espelhar: f.espelhar, em: f.em, montadoEm: f.montadoEm, ...(eComponente(mae) ? { encaixe: encaixeDa(fichaDe(doc, mae)) } : {}) });
  }
  return { componentes, partes };
}

/** Pose nova posta por conta: a fórmula antiga dos campos deixaria de valer. */
function trocarPose(doc: Documento, f: FeatureComponente, pose: PoseLivre) {
  f.pose = pose;
  for (const k of Object.keys(doc.equacoes ?? {})) if (k.startsWith(`${f.id}.pose.`)) delete doc.equacoes![k];
}

/**
 * Antes de excluir `ids`: quem fica e estava preso a uma parte ou montado num componente que sai continua no mesmo lugar.
 * O filho herda a parte e a mãe de quem o carregava. Chamada por `excluirRecursos`, o caminho de toda exclusão.
 */
export function soltarDosExcluidos(doc: Documento, ids: ReadonlySet<string>) {
  const porId = new Map(doc.features.map((f) => [f.id, f]));
  for (const f of doc.features) {
    if (!eComponente(f) || ids.has(f.id)) continue;
    const vistos = new Set([f.id]);
    while (f.montadoEm !== undefined && ids.has(f.montadoEm)) {
      const mae = porId.get(f.montadoEm);
      delete f.montadoEm;
      if (!eComponente(mae) || vistos.has(mae.id)) break;
      vistos.add(mae.id);
      trocarPose(doc, f, poseDoLugar(compor(compor(lugarDaPose(mae.pose), encaixeDa(fichaDe(doc, mae))), lugarDaPose(f.pose))));
      if (mae.em === undefined) delete f.em; else f.em = mae.em;
      if (mae.montadoEm !== undefined) f.montadoEm = mae.montadoEm;
    }
    if (f.em === undefined || !ids.has(f.em)) continue;
    const parte = poseDaParte(porId.get(f.em));
    // montado em outro, a pose vale no encaixe dele, e não na parte
    if (parte && f.montadoEm === undefined) trocarPose(doc, f, soltarDaParte(f.pose, parte));
    delete f.em;
  }
}

/** Depois do último recurso da aeronave, sem passar da barra de retrocesso. */
function inserir(doc: Documento, f: FeatureComponente) {
  const limite = doc.retrocesso ?? doc.features.length;
  let pos = limite;
  for (let i = 0; i < limite; i++) if (doc.features[i].id === f.aeronave || idDaAeronave(doc.features[i]) === f.aeronave) pos = i + 1;
  f.nome = nomeUnico(doc.features.map((x) => x.nome), f.nome);
  doc.features.splice(pos, 0, f);
  if (doc.retrocesso !== undefined) doc.retrocesso++;
  return f;
}

const novoIgual = (c: FeatureComponente): FeatureComponente => ({ ...structuredClone(c), id: novaFeature("componente", 1).id });
const achar = (doc: Documento, id: string) => doc.features.find((f): f is FeatureComponente => f.id === id && eComponente(f));

/** Põe um componente. A ficha entra copiada só se o arquivo ainda não a tem: a que já está nele não é trocada. */
export function porComponente(doc: Documento, grupo: string, ficha: Ficha, o: Partial<Pick<FeatureComponente, "em" | "pose" | "espelhar" | "montadoEm" | "massa" | "amparo">> = {}): FeatureComponente {
  if (!doc.fichas?.some((x) => x.id === ficha.id)) (doc.fichas ??= []).push(structuredClone(ficha));
  const base = novaFeature("componente", 1) as FeatureComponente;
  return inserir(doc, { ...base, ...structuredClone(o), nome: ficha.modelo || "Componente", aeronave: grupo, ficha: ficha.id });
}

/** Largura (Z local) do corpo com a folga, em mm; sem desenho, 20. */
function largura(ficha: Ficha | undefined): number {
  const r = receitaDa(ficha);
  if (!ehReceita(r)) return 20;
  const z = r.apoio.blocos.filter((b) => b.que !== "varredura").flatMap((b) => {
    const eixo = girar(lugarDaPose({ x: 0, y: 0, z: 0, rx: -(b.giro?.[0] ?? 0), ry: 0, rz: 0 }), [0, 0, 1]);
    const m = b.giro ? (b.giro[1] || b.giro[2] ? Math.hypot(...b.meia) : escalar(eixo.map(Math.abs) as V3, b.meia)) : b.meia[2];
    return [b.centro[2] - m, b.centro[2] + m];
  });
  return z.length ? Math.max(...z) - Math.min(...z) : 20;
}

/** Copia ao lado: largura + 5 mm no Z do componente, para longe do plano de simetria. O que está montado nele não vai junto. */
export function copiarComponente(doc: Documento, id: string): FeatureComponente | undefined {
  const c = achar(doc, id);
  if (!c) return undefined;
  const d = girar(lugarDaPose(c.pose), [0, 0, largura(fichaDe(doc, c)) + 5]), s = d[2] * c.pose.z < 0 ? -1 : 1;
  return repetirComponente(doc, id, 2, d.map((v) => s * v) as V3)[0];
}

/** `quantidade` conta com o original; `passo` (mm) no mesmo sistema da pose dele. Devolve só os novos. */
export function repetirComponente(doc: Documento, id: string, quantidade: number, passo: V3): FeatureComponente[] {
  const c = achar(doc, id), n = Math.floor(quantidade) - 1;
  if (!c || !(n > 0) || !Number.isFinite(n)) return [];
  return Array.from({ length: n }, (_, i) => inserir(doc, { ...novoIgual(c), pose: { ...c.pose, x: c.pose.x + (i + 1) * passo[0], y: c.pose.y + (i + 1) * passo[1], z: c.pose.z + (i + 1) * passo[2] } }));
}

/**
 * O par espelhado vira dois independentes, sem ninguém se mover; o que está montado nele e também é espelhado separa junto.
 * O novo só continua preso à parte se ela está no plano de simetria e sem giro; senão passa ao sistema da aeronave.
 */
export function separarEspelho(doc: Documento, id: string): FeatureComponente[] {
  const c = achar(doc, id);
  if (!c?.espelhar) return [];
  const { componentes, partes } = colocadosDe(doc, c.aeronave), parte = c.em === undefined ? undefined : partes.get(c.em);
  const lugar = unidades(componentes, partes).unidades.find((u) => u.id === id && u.lado === "espelho")!.lugar;
  const novo = novoIgual(c), novos: FeatureComponente[] = [];
  if (c.montadoEm === undefined && parte && parte.z === 0 && parte.giro === 0) novo.pose = espelharPose(c.pose);
  else { novo.pose = poseDoLugar(lugar); delete novo.em; delete novo.montadoEm; }
  const filhos = (mae: string) => doc.features.filter((f): f is FeatureComponente => eComponente(f) && f.montadoEm === mae && f.espelhar);
  const separar = (velho: FeatureComponente, n: FeatureComponente) => {
    velho.espelhar = n.espelhar = false;
    novos.push(inserir(doc, n));
    for (const f of filhos(velho.id)) separar(f, { ...novoIgual(f), pose: espelharPose(f.pose), montadoEm: n.id });
  };
  separar(c, novo);
  return novos;
}

/**
 * O que vai no arquivo: as fichas em uso e as próprias, mesmo sem uso (digitadas à mão, não se perdem sem aviso). A da
 * base sem uso sai: está na base. `undefined` = nenhuma (o campo sai do arquivo).
 */
export function fichasParaGravar(doc: Documento): Ficha[] | undefined {
  const usadas = new Set(doc.features.flatMap((f) => (eComponente(f) ? [f.ficha] : []))), l = (doc.fichas ?? []).filter((x) => x.origem === "propria" || usadas.has(x.id));
  return l.length ? l : undefined;
}
