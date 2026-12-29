// Aerofólios — catálogo (puro): índice leve em memória (nome + grandezas) e coordenadas só sob demanda; NACA pela
// fórmula e importação de .dat/.txt/.zip com relatório do que entrou e do que ficou de fora e por quê.
// Onde o catálogo importado fica guardado (aparelho/cofre) é da interface (F2): aqui entra e sai por `ArquivoCatalogo`.

import { ErroAerofolio } from "./curva";
import type { Familia, Grandezas } from "./grandezas";
import { perfilDeTexto, perfilNaca, revisarSimetria, type PerfilAero } from "./perfil";
import { abrirZip, ehZip, LIMITES_ZIP, rotuloDoArquivo, type LimitesZip } from "./zip";

/** O que a lista e os filtros usam (sem coordenadas). */
export interface ItemIndice {
  id: string;
  nome: string;
  familia: Familia;
  origem: "naca" | "importado";
  grandezas: Grandezas;
}

/** Perfil completo e autossuficiente, para guardar na peça ou no catálogo (JSON; reabre idêntico). */
export type PerfilGuardado = PerfilAero;

export interface ArquivoCatalogo {
  formato: "wjaerofolios";
  versao: 1;
  itens: ItemIndice[];
  perfis: Record<string, PerfilGuardado>;
}

/** Designações que já vêm no app (as outras saem na hora por `perfilNaca`). */
export const NACA_DE_FABRICA: string[] = [
  ...["0006", "0008", "0009", "0010", "0012", "0015", "0018", "0021", "0024"],
  ...["1408", "1410", "1412", "2408", "2410", "2411", "2412", "2414", "2415", "2418", "2421", "2424"],
  ...["4409", "4412", "4415", "4418", "4421", "4424", "6409", "6412"],
  ...["23009", "23012", "23015", "23018", "23021", "23024", "23112", "24112", "25112"],
];

const semelhante = (a: PerfilAero, b: PerfilAero) =>
  (["extradorso", "intradorso"] as const).every((l) => a[l].every((p, i) => Math.abs(p[0] - b[l][i][0]) < 1e-6 && Math.abs(p[1] - b[l][i][1]) < 1e-6));

export class Catalogo {
  private readonly indice = new Map<string, ItemIndice>();
  private readonly perfis = new Map<string, PerfilGuardado>();

  constructor(naca: string[] = NACA_DE_FABRICA) {
    for (const d of naca) {
      const { nome, familia, grandezas } = perfilNaca(d);
      this.indice.set(`naca:${d}`, { id: `naca:${d}`, nome, familia, origem: "naca", grandezas });
    }
  }

  itens(): ItemIndice[] {
    return [...this.indice.values()];
  }

  /** Coordenadas sob demanda. */
  perfil(id: string): PerfilAero | null {
    if (!this.indice.has(id)) return null;
    return id.startsWith("naca:") ? perfilNaca(id.slice(5)) : (this.perfis.get(id) ?? null);
  }

  /** Inclui um importado. Mesmo nome e mesma forma → recusa; mesmo nome e outra forma → "nome (2)". */
  incluir(p: PerfilAero): ItemIndice {
    let nome = p.nome;
    for (let k = 2; ; k++) {
      const id = `imp:${nome.toLowerCase()}`;
      const igual = this.perfis.get(id);
      if (!igual) {
        const item: ItemIndice = { id, nome, familia: p.familia, origem: "importado", grandezas: p.grandezas };
        this.indice.set(id, item);
        this.perfis.set(id, { ...p, nome });
        return item;
      }
      if (semelhante(igual, p)) throw new ErroAerofolio(`Repetido: "${nome}" já está no catálogo.`);
      nome = `${p.nome} (${k})`;
    }
  }

  /** Só os importados (os NACA a fórmula refaz). */
  exportar(): ArquivoCatalogo {
    return { formato: "wjaerofolios", versao: 1, itens: this.itens().filter((i) => i.origem === "importado"), perfis: Object.fromEntries(this.perfis) };
  }

  /** Recoloca os importados guardados. */
  abrir(a: ArquivoCatalogo): void {
    if (a?.formato !== "wjaerofolios" || a.versao !== 1) throw new ErroAerofolio("Não é um catálogo de perfis deste app (ou é de uma versão mais nova).");
    for (const i of a.itens) {
      if (!Object.hasOwn(a.perfis, i.id)) continue;
      const p = revisarSimetria(a.perfis[i.id]);
      this.indice.set(i.id, p === a.perfis[i.id] ? i : { ...i, grandezas: p.grandezas });
      this.perfis.set(i.id, p);
    }
  }
}

export interface RelatorioImportacao {
  entraram: { arquivo: string; nome: string; avisos: string[] }[];
  fora: { arquivo: string; motivo: string }[];
}

export interface OpcoesImportacao {
  limites?: LimitesZip;
  aoProgredir?(feitos: number, total: number): void;
}

/** Texto em UTF-8, UTF-16 (com marca) ou, se não for válido, windows-1252. */
function decodificar(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}

/** Importa .dat, .txt e .zip para o catálogo. Nunca lança por causa de um arquivo ruim: ele vai para `fora`. */
export async function importarArquivos(catalogo: Catalogo, arquivos: { nome: string; dados: Uint8Array }[], op: OpcoesImportacao = {}): Promise<RelatorioImportacao> {
  const limites = op.limites ?? LIMITES_ZIP;
  const rel: RelatorioImportacao = { entraram: [], fora: [] };
  const motivo = (e: unknown) => (e instanceof ErroAerofolio ? e.message : `Erro inesperado: ${(e as Error)?.message ?? e}`);

  const fila: { nome: string; sistema: boolean; ler(): Promise<Uint8Array> }[] = [];
  for (const a of arquivos) {
    const nome = rotuloDoArquivo(a.nome);
    if (!ehZip(a.dados) && !/\.zip$/i.test(nome)) {
      fila.push({ nome, sistema: false, ler: async () => a.dados });
      continue;
    }
    try {
      const itens = abrirZip(a.dados, limites);
      if (!itens.length) rel.fora.push({ arquivo: nome, motivo: "O .zip está vazio." });
      fila.push(...itens);
    } catch (e) {
      rel.fora.push({ arquivo: nome, motivo: motivo(e) });
    }
  }

  for (const [i, f] of fila.entries()) {
    try {
      if (f.sistema) throw new ErroAerofolio("Arquivo de sistema.");
      if (/\.zip$/i.test(f.nome)) throw new ErroAerofolio("É um .zip dentro de outro; extraia antes.");
      if (!/\.(dat|txt)$/i.test(f.nome)) throw new ErroAerofolio("Não é .dat nem .txt.");
      const dados = await f.ler();
      if (dados.length > limites.porArquivo) throw new ErroAerofolio("Arquivo grande demais.");
      const p = perfilDeTexto(decodificar(dados), f.nome);
      rel.entraram.push({ arquivo: f.nome, nome: catalogo.incluir(p).nome, avisos: p.avisos });
    } catch (e) {
      rel.fora.push({ arquivo: f.nome, motivo: motivo(e) });
    }
    op.aoProgredir?.(i + 1, fila.length);
  }
  return rel;
}

/** "1.612 perfis importados; 3 ficaram de fora: 2 × Arquivo vazio. · 1 × …" */
export function resumoImportacao(r: RelatorioImportacao): string {
  const n = (v: number) => v.toLocaleString("pt-BR");
  const e = r.entraram.length, f = r.fora.length;
  const inicio = `${n(e)} ${e === 1 ? "perfil importado" : "perfis importados"}`;
  if (!f) return `${inicio}; nenhum arquivo ficou de fora.`;
  const porMotivo = new Map<string, number>();
  for (const x of r.fora) porMotivo.set(x.motivo, (porMotivo.get(x.motivo) ?? 0) + 1);
  const lista = [...porMotivo].sort((a, b) => b[1] - a[1]).map(([m, k]) => `${n(k)} × ${m}`);
  return `${inicio}; ${n(f)} ${f === 1 ? "ficou" : "ficaram"} de fora: ${lista.join(" · ")}`;
}

