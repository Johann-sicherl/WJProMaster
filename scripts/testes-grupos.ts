// Reparte a suíte em grupos para o CI rodar em paralelo. A lista tem uma fonte só: o script "teste"
// do package.json (comandos separados por "&&"); os grupos saem dela, então teste novo entra sozinho.
// Uso: tsx scripts/testes-grupos.ts <índice a partir de 0> <total de grupos>
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const comandos = (): string[] =>
  (JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts.teste
    .split("&&")
    .map((c) => c.trim());

/** Segundos medidos por comando (sem "tsx scripts/"); quem não está na tabela vale PADRAO. */
export const duracoes = (): Record<string, number> => JSON.parse(readFileSync("scripts/duracoes-testes.json", "utf8"));
export const PADRAO = 20;
export const nome = (c: string): string => c.replace(/^tsx scripts\//, "");

/** Mais demorado primeiro, sempre no grupo mais vazio; dentro do grupo vale a ordem da lista. */
export function repartir(lista: string[], tempos: Record<string, number>, total: number): { testes: string[]; segundos: number }[] {
  const grupos = Array.from({ length: total }, () => ({ itens: [] as number[], segundos: 0 }));
  const peso = (i: number) => tempos[nome(lista[i])] ?? PADRAO;
  for (const i of lista.map((_, i) => i).sort((a, b) => peso(b) - peso(a) || a - b)) {
    const g = grupos.reduce((menor, x) => (x.segundos < menor.segundos ? x : menor));
    g.itens.push(i);
    g.segundos += peso(i);
  }
  return grupos.map((g) => ({ testes: g.itens.sort((a, b) => a - b).map((i) => lista[i]), segundos: g.segundos }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [indice, total] = process.argv.slice(2).map(Number);
  if (!Number.isInteger(indice) || !Number.isInteger(total) || indice < 0 || indice >= total) {
    console.error("uso: tsx scripts/testes-grupos.ts <índice a partir de 0> <total>");
    process.exit(2);
  }
  const grupo = repartir(comandos(), duracoes(), total)[indice];
  console.log(`Grupo ${indice + 1}/${total}: ${grupo.testes.length} testes, cerca de ${Math.round(grupo.segundos)} s`);
  const falhas: string[] = [];
  for (const c of grupo.testes) {
    console.log(`\n=== ${nome(c)}`);
    const inicio = Date.now();
    const r = spawnSync(`pnpm exec ${c}`, { shell: true, stdio: "inherit" });
    console.log(`--- ${nome(c)}: ${((Date.now() - inicio) / 1000).toFixed(1)} s${r.status === 0 ? "" : " FALHOU"}`);
    if (r.status !== 0) falhas.push(nome(c));
  }
  if (falhas.length) {
    console.error(`\nFalharam: ${falhas.join(", ")}`);
    process.exit(1);
  }
}
