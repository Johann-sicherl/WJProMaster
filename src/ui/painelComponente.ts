// Componente de aeromodelo posto na Aeronave (docs/global/componentes-aeromodelo.md §4, item 6): campos do painel, avisos do
// recurso e o que vai para a vista. Não conhece o app nem o kernel; quem liga é `src/main.ts`.

import { componentesDe } from "../aeronave/grupo";
import { CATEGORIAS, faltaPara } from "../componentes/campos";
import { colocadosDe, fichaDe } from "../componentes/edicao";
import { receitaDa } from "../componentes/geradores/registro";
import { compor, girar, inverso, lugarDaPose, PARADO, unidades, type Lado, type Lugar } from "../componentes/lugar";
import { malhaDaReceita, type MalhaDoComponente } from "../componentes/malha";
import { ehReceita } from "../componentes/receita";
import type { V3 } from "../componentes/tipos";
import type { Documento, Feature, FeatureComponente } from "../model";
import type { Campo, Esquema } from "./formulario";

type C = Campo<FeatureComponente>;
const eComponente = (f: Feature): f is FeatureComponente => f.tipo === "componente";

export function esquemaComponente(f: FeatureComponente, doc: Documento, avisos: string | undefined, naoConferido?: string): Esquema<FeatureComponente> {
  const ficha = fichaDe(doc, f), num = (rot: string, k: string, un: string): C => ({ t: "num", rot, cam: `pose.${k}`, un, passo: un === "mm" ? 1 : 5 });
  return { titulo: "Componente", caixas: [
    { titulo: "Ficha", campos: [
      { t: "info", texto: () => (ficha ? [ficha.fabricante, ficha.modelo].filter(Boolean).join(" ") || "Ficha sem nome" : "A ficha deste componente não está no arquivo.") },
      ...(avisos?.split("\n") ?? []).map((a): C => ({ t: "info", texto: () => `⚠ ${a}` })),
      ...(naoConferido ? [{ t: "info", texto: () => naoConferido } as C] : []),
    ] },
    { titulo: "Posição", campos: [num("X", "x", "mm"), num("Y", "y", "mm"), num("Z", "z", "mm"),
      { t: "check", rot: "Espelhar do outro lado (Z = 0)", cam: "espelhar" }] },
    { titulo: "Giros", campos: [num("Giro em X", "rx", "°"), num("Giro em Y", "ry", "°"), num("Giro em Z", "rz", "°")] },
    { titulo: "Massa", campos: [{ t: "num", rot: "Peso na balança", cam: "massa", un: "g", min: 0.01, vazio: true },
      { t: "info", texto: () => "Em branco, vale a massa da ficha." }] },
  ] };
}

const daCategoria = (doc: Documento, f: FeatureComponente) => CATEGORIAS.findIndex((c) => c.id === fichaDe(doc, f)?.categoria);
/** "Servo", "Motor elétrico"…; sem ficha ou categoria de versão mais nova, "Componente". */
export const rotuloDaCategoria = (doc: Documento, f: FeatureComponente) => CATEGORIAS[daCategoria(doc, f)]?.rotulo ?? "Componente";
/** Os componentes da aeronave na ordem das categorias da base (sem categoria, no fim); dentro dela, na ordem em que foram postos. */
export function componentesPorCategoria(doc: Documento, aeronave: string): FeatureComponente[] {
  const ordem = (f: FeatureComponente) => { const i = daCategoria(doc, f); return i < 0 ? CATEGORIAS.length : i; };
  return componentesDe(aeronave, doc.features).sort((a, b) => ordem(a) - ordem(b));
}

export interface NaVista { id: string; lado: Lado; malha: MalhaDoComponente; lugar: Lugar }

/** A malha depende só da ficha: mover um componente troca a matriz, sem refazer triângulo. */
const malhas = new Map<string, MalhaDoComponente | string>();
function malhaDe(ficha: ReturnType<typeof fichaDe>): MalhaDoComponente | string {
  const chave = JSON.stringify(ficha);
  let m = malhas.get(chave);
  if (m === undefined) {
    const r = receitaDa(ficha);
    const falta = ficha ? faltaPara(ficha, "forma") : [];
    try { m = ehReceita(r) ? malhaDaReceita(r) : `Sem desenho: ${falta.length ? `falta na ficha ${falta.join(", ")}` : r.falta.join("; ")}.`; }
    catch (e) { m = `Sem desenho: ${(e as Error).message}`; }
    if (malhas.size > 200) malhas.clear();
    malhas.set(chave, m);
  }
  return m;
}

/** O que desenhar e os avisos por recurso; `ativas` = o que está acima da barra de retrocesso. */
export function componentesDaPeca(doc: Documento, ativas: readonly Feature[]): { itens: NaVista[]; avisos: Map<string, string> } {
  const itens: NaVista[] = [], avisos = new Map<string, string>();
  const vivos = ativas.filter((f): f is FeatureComponente => eComponente(f) && !f.suprimida);
  for (const grupo of new Set(vivos.map((f) => f.aeronave))) {
    const seus = vivos.filter((f) => f.aeronave === grupo), dona = ativas.find((f) => f.id === grupo && f.tipo === "aeronave");
    if (!dona) { for (const f of seus) avisos.set(f.id, "Sem aeronave: a Aeronave deste componente não existe ou está abaixo da barra de retrocesso."); continue; }
    if (dona.suprimida) continue;
    const { componentes, partes } = colocadosDe(doc, grupo), r = unidades(componentes, partes), soltos = new Set(r.soltos);
    for (const f of seus) {
      const l = soltos.has(f.id) ? ["A parte ou o componente em que ele se prende não existe mais: não dá para saber onde ele fica."] : [];
      const m = malhaDe(fichaDe(doc, f));
      if (typeof m === "string") l.push(m);
      else for (const u of r.unidades) if (u.id === f.id) itens.push({ id: f.id, lado: u.lado, malha: m, lugar: u.lugar });
      if (l.length) avisos.set(f.id, l.join("\n"));
    }
  }
  return { itens, avisos };
}

/** Quem anda com o componente (ele e o que está montado nele) e para onde vai, na aeronave, cada eixo da pose dele. */
export function arrasteDoComponente(doc: Documento, f: FeatureComponente): { ids: Set<string>; eixos: Record<"x" | "y" | "z", V3> } {
  const { componentes, partes } = colocadosDe(doc, f.aeronave), ids = new Set([f.id]);
  for (let n = 0; n !== ids.size;) { n = ids.size; for (const c of componentes) if (c.montadoEm !== undefined && ids.has(c.montadoEm)) ids.add(c.id); }
  const u = unidades(componentes, partes).unidades.find((x) => x.id === f.id), base = u ? compor(u.lugar, inverso(lugarDaPose(f.pose))) : PARADO;
  return { ids, eixos: { x: girar(base, [1, 0, 0]), y: girar(base, [0, 1, 0]), z: girar(base, [0, 0, 1]) } };
}
