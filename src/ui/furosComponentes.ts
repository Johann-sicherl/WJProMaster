// Parte pura do editor de furos de braço e horn da ficha própria (docs/global/componentes-aeromodelo.md §1.10): o que
// pedir de cada furo, o que recusar, com que origem gravar a lista e a prévia pelo gerador. Sem DOM: a tela é
// `painelComponentes.ts`. Coordenada que a peça define sozinha (eixo do servo, face da base) não se pede.

import { semAcento } from "../componentes/base";
import { faltaPara, valoresDe } from "../componentes/campos";
import { gerarBraco } from "../componentes/geradores/braco";
import { gerarHorn } from "../componentes/geradores/horn";
import { ErroReceita, malhaDaReceita, type MalhaDoComponente } from "../componentes/malha";
import { ehReceita } from "../componentes/receita";
import type { Categoria, Furo, Registro, Valor } from "../componentes/tipos";
import { lerMedida, numeroBR } from "../componentes/unidades";

export type Uso = Furo["uso"];
export type Eixo = "x" | "y" | "z";

export interface LinhaFuro {
  uso: Uso;
  x: string;
  y: string;
  z: string;
  d: string;
  rosca: string;
  /** o furo como está na ficha de origem; furo novo não tem */
  antes?: Furo;
  inicial: string;
}

export interface RascunhoFuros {
  linhas: LinhaFuro[];
  /** braço: o `y` de todos os furos de acionamento (face da placa voltada ao servo), pedido uma vez só */
  placa: string;
}

export const temEditorDeFuros = (c: Categoria): boolean => c === "braco" || c === "horn";

export const USOS: Partial<Record<Categoria, { uso: Uso; rotulo: string }[]>> = {
  braco: [{ uso: "acionamento", rotulo: "Furo da haste" }, { uso: "eixo", rotulo: "Furo central (estria)" }],
  horn: [{ uso: "acionamento", rotulo: "Furo da haste" }, { uso: "fixacao", rotulo: "Furo de fixação na base" }],
};

export const ONDE_MEDIR: Partial<Record<Categoria, string>> = {
  braco: "Meça com o braço fora do servo, a partir do centro do furo da estria. X vai ao longo do braço e Z de lado; para o outro lado do centro, use sinal de menos. A altura da placa é contada da face do cubo que encaixa no servo.",
  horn: "Meça a partir do centro da base. X vai no comprimento da base (o sentido da haste) e Z na largura; para o outro lado do centro, use sinal de menos. A altura Y é contada do fundo da base, a face que cola ou parafusa.",
};

/** Horn de duas aletas: só nele o furo da haste tem lado (Z). Mesma leitura do gerador. */
export function hornDuplo(r: { forma: string; p: Registro["p"] }): boolean {
  const forma = semAcento(r.forma);
  return forma === "duplo" || (forma === "padrao" && /duplo/.test(semAcento(String(valoresDe(r as Registro, "tipo")[0]?.v ?? ""))));
}

/** Coordenadas pedidas de um furo, com o nome que se lê na peça. */
export function coordenadas(c: Categoria, uso: Uso, duplo: boolean): { eixo: Eixo; rotulo: string }[] {
  if (c === "braco" && uso === "acionamento") return [{ eixo: "x", rotulo: "Do centro, ao longo (X)" }, { eixo: "z", rotulo: "De lado (Z); reto = 0" }];
  if (c === "braco" && uso === "eixo") return [];
  if (c === "horn" && uso === "acionamento") return [{ eixo: "x", rotulo: "Do centro, no comprimento (X)" }, { eixo: "y", rotulo: "Altura do fundo da base (Y)" }, ...(duplo ? [{ eixo: "z" as const, rotulo: "Lado da aleta (Z); 0 = as duas" }] : [])];
  if (c === "horn" && uso === "fixacao") return [{ eixo: "x", rotulo: "Do centro, no comprimento (X)" }, { eixo: "z", rotulo: "Do centro, na largura (Z)" }];
  // uso que a categoria não oferece e veio numa ficha: mostra tudo
  return [{ eixo: "x", rotulo: "X" }, { eixo: "y", rotulo: "Y" }, { eixo: "z", rotulo: "Z" }];
}

const texto = (n: number) => numeroBR(n, 7);
const assinaturaDoFuro = (l: LinhaFuro) => [l.uso, l.x, l.y, l.z, l.d, l.rosca].map((s) => s.trim()).join("|");

export const furoVazio = (uso: Uso = "acionamento"): LinhaFuro => ({ uso, x: "", y: "", z: "", d: "", rosca: "", inicial: "" });

/** Cópia para mudar em cima: não herda a origem, é um furo novo. */
export const duplicar = (l: LinhaFuro): LinhaFuro => ({ uso: l.uso, x: l.x, y: l.y, z: l.z, d: l.d, rosca: l.rosca, inicial: "" });

export function rascunhoDeFuros(base?: Registro): RascunhoFuros {
  const furos = base?.furos?.v ?? [];
  const linhas = furos.map((f): LinhaFuro => {
    const l: LinhaFuro = { uso: f.uso, x: texto(f.x), y: texto(f.y), z: texto(f.z), d: texto(f.d), rosca: f.rosca ?? "", antes: f, inicial: "" };
    l.inicial = assinaturaDoFuro(l);
    return l;
  });
  const ys = base?.categoria === "braco" ? [...new Set(furos.filter((f) => f.uso === "acionamento").map((f) => f.y))] : [];
  return { linhas, placa: ys.length === 1 ? texto(ys[0]) : "" };
}

export interface FuroLido {
  furo?: Furo;
  /** por que o furo não entra; vazio = entra */
  motivo: string;
  /** igual à ficha de origem */
  intacto: boolean;
}

const lerCampo = (t: string): number | undefined => lerMedida(t.trim(), "mm");

export function lerFuros(c: Categoria, duplo: boolean, r: RascunhoFuros): FuroLido[] {
  const placaDaFicha = rascunhoPlaca(r);
  const lidos = r.linhas.map((l): FuroLido => {
    const usaPlaca = c === "braco" && l.uso === "acionamento";
    if (l.antes && assinaturaDoFuro(l) === l.inicial && (!usaPlaca || r.placa.trim() === placaDaFicha)) return { furo: l.antes, motivo: "", intacto: true };
    const faltam: string[] = [], ruins: string[] = [];
    const ler = (t: string, nome: string): number => {
      if (!t.trim()) { faltam.push(nome); return NaN; }
      const v = lerCampo(t);
      if (v === undefined) { ruins.push(`não dá para ler ${nome} "${t.trim()}"`); return NaN; }
      return v;
    };
    // o que não se pede vem da própria peça: eixo do servo, face do cubo ou fundo da base
    const fixo = (e: Eixo) => (l.antes?.uso === l.uso ? l.antes[e] : 0);
    const pedidas = coordenadas(c, l.uso, duplo).map((x) => x.eixo);
    const pos = { x: fixo("x"), y: fixo("y"), z: fixo("z") };
    for (const e of pedidas) pos[e] = ler(l[e], e.toUpperCase());
    if (usaPlaca) pos.y = ler(r.placa, "a altura da placa");
    const d = ler(l.d, "o diâmetro");
    if (d <= 0) ruins.push("o diâmetro precisa ser maior que zero");
    const motivo = [...ruins, ...(faltam.length ? [`falta ${faltam.join(", ")}`] : [])].join("; ");
    if (motivo) return { motivo, intacto: false };
    const rosca = l.rosca.trim();
    return { furo: { ...pos, d, ...(rosca ? { rosca } : {}), uso: l.uso }, motivo: "", intacto: false };
  });
  lidos.forEach((x, i) => {
    if (!x.furo || x.intacto) return;
    const a = x.furo;
    const j = lidos.findIndex((o, k) => k !== i && o.furo && (o.intacto || k < i) && o.furo.uso === a.uso && Math.abs(o.furo.x - a.x) + Math.abs(o.furo.y - a.y) + Math.abs(o.furo.z - a.z) < 1e-3);
    if (j >= 0) lidos[i] = { motivo: `está no mesmo lugar do furo ${j + 1}: mude a posição ou remova`, intacto: false };
  });
  return lidos;
}

/** O texto que o campo "altura da placa" tinha ao abrir a ficha. */
function rascunhoPlaca(r: RascunhoFuros): string {
  const ys = [...new Set(r.linhas.filter((l) => l.antes?.uso === "acionamento").map((l) => l.antes!.y))];
  return ys.length === 1 ? texto(ys[0]) : "";
}

const igual = (a: Furo, b: Furo) => a.x === b.x && a.y === b.y && a.z === b.z && a.d === b.d && a.uso === b.uso && (a.rosca ?? "") === (b.rosca ?? "");

/**
 * A lista é um valor só, com uma origem: sem mudança, fica como veio; só com furos tirados, mantém a origem; com furo
 * digitado, vira "medido" pela fonte `idMedida`, e a nota diz quantos vieram da ficha copiada.
 */
export function furosDaFicha(base: Registro | undefined, lidos: FuroLido[], idMedida: number): { furos?: Valor<Furo[]>; digitado: boolean } {
  const antes = base?.furos, v = lidos.flatMap((x) => (x.furo ? [x.furo] : []));
  if (antes && v.length === antes.v.length && v.every((f, i) => igual(f, antes.v[i]))) return { furos: antes, digitado: false };
  if (!v.length) return { digitado: false };
  const mantidos = lidos.filter((x) => x.intacto).length;
  if (antes && mantidos === v.length) return { furos: { v, f: antes.f, t: antes.t, ...(antes.nota ? { nota: antes.nota } : {}) }, digitado: false };
  const fonte = base?.fontes.find((f) => f.id === antes?.f)?.titulo;
  const nota = mantidos && fonte ? `${mantidos} de ${v.length} furos vêm sem mudança de: ${fonte}` : undefined;
  return { furos: { v, f: idMedida, t: "medido", ...(nota ? { nota } : {}) }, digitado: true };
}

// ------------------------------------------------ prévia

export type Previa = { desenho: MalhaDoComponente } | { motivo: string };

/** A ficha como o gerador a desenharia agora; o que falta ou se contradiz volta como texto. */
export function previaDaFicha(r: Registro): Previa {
  const gerar = r.categoria === "braco" ? gerarBraco : r.categoria === "horn" ? gerarHorn : undefined;
  if (!gerar) return { motivo: "Esta categoria não tem prévia aqui." };
  const falta = faltaPara(r, "forma");
  if (falta.length) return { motivo: `Para desenhar falta: ${falta.join(", ")}.` };
  try {
    const receita = gerar(r);
    if (!ehReceita(receita)) return { motivo: `Para desenhar falta: ${receita.falta.join(", ")}.` };
    return { desenho: malhaDaReceita(receita) };
  } catch (e) {
    if (e instanceof ErroReceita) return { motivo: `Não dá para desenhar: ${e.message}` };
    console.error(e);
    return { motivo: "Não consegui desenhar com essas medidas." };
  }
}

export interface Vista { titulo: string; u: Eixo; v: Eixo; /** +1: o eixo cresce para baixo na tela */ sinalV: 1 | -1; fundo: Eixo; usos: Uso[] }

export const VISTAS: Partial<Record<Categoria, Vista[]>> = {
  braco: [{ titulo: "De cima (lado oposto ao servo)", u: "x", v: "z", sinalV: 1, fundo: "y", usos: ["acionamento", "eixo"] }],
  horn: [
    { titulo: "De lado", u: "x", v: "y", sinalV: -1, fundo: "z", usos: ["acionamento"] },
    { titulo: "Base, de cima", u: "x", v: "z", sinalV: 1, fundo: "y", usos: ["fixacao"] },
  ],
};

export interface Triangulo { pontos: [number, number][]; /** 0 = de perfil, 1 = de frente */ luz: number; cor: number }

/** Triângulos vistos de frente numa vista reta, do fundo para a frente. */
export function projetar(m: MalhaDoComponente, vista: Vista): Triangulo[] {
  const k = { x: 0, y: 1, z: 2 }, { pos, tri } = m.malha, saida: (Triangulo & { z: number })[] = [];
  for (const peca of m.pecas) {
    for (let i = peca.inicio; i < peca.inicio + peca.total; i += 3) {
      const p = [0, 1, 2].map((j) => { const n = tri[i + j] * 3; return [pos[n], pos[n + 1], pos[n + 2]]; });
      const a = p[1].map((x, j) => x - p[0][j]), b = p[2].map((x, j) => x - p[0][j]);
      const nx = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const comp = Math.hypot(...nx), frente = nx[k[vista.fundo]];
      if (!(comp > 0) || frente <= 1e-9 * comp) continue;
      saida.push({
        pontos: p.map((q): [number, number] => [q[k[vista.u]], vista.sinalV * q[k[vista.v]]]),
        luz: frente / comp, cor: peca.cor,
        z: (p[0][k[vista.fundo]] + p[1][k[vista.fundo]] + p[2][k[vista.fundo]]) / 3,
      });
    }
  }
  return saida.sort((a, b) => a.z - b.z);
}
