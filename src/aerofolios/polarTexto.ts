// Aerofólios — leitor (puro) de polar em texto: tabela do XFOIL/XFLR5 ou CSV com cabeçalho (alpha, CL, CD…). Só lê o
// arquivo que a pessoa trouxe; nada do XFOIL é portado.

import { ErroAerofolio } from "./curva";
import type { Polar } from "./polar";

const LIMITE = 2e6;
const NUMERO = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
type Coluna = "alfa" | "cl" | "cd" | "cm" | "xtrSup" | "xtrInf";
const COLUNAS: Record<string, Coluna> = { alpha: "alfa", alfa: "alfa", aoa: "alfa", cl: "cl", cd: "cd", cm: "cm", top_xtr: "xtrSup", bot_xtr: "xtrInf" };

export function lerPolarTexto(texto: string, arquivo = ""): Polar {
  if (texto.length > LIMITE) throw new ErroAerofolio("Arquivo grande demais para uma polar.");
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  const nomes = (l: string) => l.trim().toLowerCase().replace(/(top|bot)[ _]xtr/g, "$1_xtr").split(/[\s,;]+/).filter(Boolean);
  const titulo = linhas.findIndex((l) => {
    const c = nomes(l).map((n) => COLUNAS[n]);
    return c.includes("alfa") && c.includes("cl") && c.includes("cd");
  });
  if (titulo < 0) throw new ErroAerofolio("Não achei a tabela da polar (colunas alpha, CL e CD).");

  // vírgula: separador no CSV; decimal quando o título é separado por espaço, tab ou ponto e vírgula
  const csv = linhas[titulo].includes(",");
  const pontoDecimal = (l: string) => (csv ? l : l.replace(/(\d),(\d)/g, "$1.$2"));
  const cabecalho = pontoDecimal(linhas.slice(0, titulo).join("\n"));
  const valor = (re: RegExp) => {
    const m = re.exec(cabecalho);
    if (!m) return null;
    const v = Number(m[1]) * 10 ** Number(m[2] ?? 0);
    return Number.isFinite(v) ? v : null;
  };
  const re = valor(/\bRe\s*=\s*(\d*\.?\d+)(?:\s*[eE]\s*([-+]?\d+))?/);
  const nome = /polar for:\s*(.*\S)/i.exec(cabecalho)?.[1] || arquivo.replace(/\.[^.]*$/, "") || "Polar importada";

  const colunas = nomes(linhas[titulo]).map((n) => COLUNAS[n]);
  const onde = (c: Coluna) => colunas.indexOf(c);
  const pontos: number[][] = [];
  let ruins = 0;
  for (const linha of linhas.slice(titulo + 1)) {
    if (!/[^\s\-,;]/.test(linha)) continue; // vazia ou o traço embaixo do título
    // o XFOIL cola as colunas quando o número ocupa a largura toda: separa pelo sinal
    const l = pontoDecimal(linha);
    const v = /[^\d\s.,;eE+-]/.test(l) ? [] : (l.match(NUMERO) ?? []).map(Number);
    if (v.length < colunas.length || !v.every(Number.isFinite) || Math.abs(v[onde("alfa")]) > 180) ruins++;
    else pontos.push(v);
  }
  pontos.sort((a, b) => a[onde("alfa")] - b[onde("alfa")]);
  const unicos = pontos.filter((p, i) => i === 0 || p[onde("alfa")] - pontos[i - 1][onde("alfa")] > 1e-9);
  if (unicos.length < 2) throw new ErroAerofolio("A tabela da polar não tem pontos suficientes.");

  const avisos: string[] = [];
  if (re === null) avisos.push("O arquivo não diz o Reynolds.");
  if (/Reynolds number\s*~/i.test(cabecalho)) avisos.push("Reynolds varia com o Cl neste arquivo (o número mostrado vale para Cl = 1).");
  if (ruins) avisos.push(`${ruins} linha${ruins > 1 ? "s" : ""} da tabela não ${ruins > 1 ? "puderam" : "pôde"} ser lida${ruins > 1 ? "s" : ""}.`);
  if (unicos.length < pontos.length) avisos.push("Ângulos repetidos: ficou o primeiro de cada.");
  const coluna = (c: Coluna) => unicos.map((p) => p[onde(c)]);
  const talvez = (c: Coluna) => (onde(c) < 0 ? null : coluna(c));
  return {
    origem: "importada", nome, re,
    mach: valor(/\bMach\s*=\s*(\d*\.?\d+)/),
    ncrit: valor(/\bNcrit\s*=\s*(\d*\.?\d+)/i),
    curvas: { alfa: coluna("alfa"), cl: coluna("cl"), cd: coluna("cd"), cm: talvez("cm"), xtrSup: talvez("xtrSup"), xtrInf: talvez("xtrInf"), confianca: null },
    avisos,
  };
}
