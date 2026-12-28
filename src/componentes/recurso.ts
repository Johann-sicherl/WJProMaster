// Recurso Componente no documento (docs/global/componentes-aeromodelo.md §3.1): neutro e leitura do arquivo.
// `model.ts` importa daqui e é carregado por todas as páginas: só `import type` neste arquivo.

import type { FeatureComponente, Ficha } from "../model";
import type { PoseLivre } from "./lugar";

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const numero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function lerPoseLivre(v: unknown): PoseLivre {
  const p = objeto(v) ? v : {};
  return { x: numero(p.x), y: numero(p.y), z: numero(p.z), rx: numero(p.rx), ry: numero(p.ry), rz: numero(p.rz) };
}

/** Os campos próprios, sem o grupo e sem a ficha: quem cria põe os dois. */
export const componenteNeutro = (): Pick<FeatureComponente, "aeronave" | "ficha" | "pose" | "espelhar" | "amparo"> =>
  ({ aeronave: "", ficha: "", pose: lerPoseLivre(undefined), espelhar: false, amparo: "automatico" });

/** Campo que falta ou veio torto ganha o neutro. Ficha, parte ou mãe que não existe fica: a tela avisa. */
export function lerComponente(f: FeatureComponente) {
  f.aeronave = texto(f.aeronave);
  f.ficha = texto(f.ficha);
  f.pose = lerPoseLivre(f.pose);
  f.espelhar = f.espelhar === true;
  if (f.amparo !== "nenhum") f.amparo = "automatico";
  for (const k of ["em", "montadoEm"] as const) if (k in f && !texto(f[k])) delete f[k];
  if ("massa" in f && !(numero(f.massa) > 0)) delete f.massa;
}

const ESTADOS: readonly string[] = ["rascunho", "conferido", "divergente"];

/**
 * Fichas do arquivo. Sai só o que não é objeto, não tem `id` ou repete um `id` já lido; no resto, o campo torto ganha o
 * neutro. Categoria desconhecida fica guardada (arquivo de uma versão mais nova): só não tem desenho.
 */
export function lerFichas(v: unknown): Ficha[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const lidas = new Map<string, Ficha>();
  for (const x of v) {
    if (!objeto(x) || !texto(x.id) || lidas.has(x.id as string)) continue;
    for (const k of ["categoria", "forma", "fabricante", "modelo"]) x[k] = texto(x[k]);
    if (!ESTADOS.includes(x.estado as string)) x.estado = "rascunho";
    if (!(numero(x.revisao) > 0)) x.revisao = 1;
    x.fontes = (Array.isArray(x.fontes) ? x.fontes : []).filter(objeto);
    // cada medida é { v, … }, uma lista delas ou "na"
    const medida = (m: unknown): unknown => (m === "na" || (objeto(m) && "v" in m) ? m : Array.isArray(m) ? m.filter((i) => objeto(i) && "v" in i) : undefined);
    x.p = Object.fromEntries(Object.entries(objeto(x.p) ? x.p : {}).map(([k, m]) => [k, medida(m)]).filter(([, m]) => m !== undefined));
    if ("furos" in x && !(objeto(x.furos) && Array.isArray(x.furos.v) && x.furos.v.every(objeto))) delete x.furos;
    // sem dizer de onde veio, é do usuário: a tela não oferece trocá-la pela da base
    if (x.origem !== "base") x.origem = "propria";
    lidas.set(x.id as string, x as unknown as Ficha);
  }
  return lidas.size ? [...lidas.values()] : undefined;
}
