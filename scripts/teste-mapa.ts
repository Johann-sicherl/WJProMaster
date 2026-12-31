// Confere se a skill de mapa do código (.claude/skills/wjpromaster-mapa/) está em dia. O mapa é o índice curto
// (SKILL.md) mais os arquivos por assunto (mapa/*.md): todo arquivo de src/ e todo scripts/teste-*.ts aparece no
// conjunto, e todo caminho citado existe. O índice tem de caber inteiro na injeção do início da sessão.
// Também confere as listas que várias sessões editam juntas (páginas no Vite e no sw.js, testes no pnpm teste).
// Um arquivo conta como citado quando alguma linha tem o caminho completo, ou o nome do arquivo junto
// com a pasta dele (ex.: "`src/montagem/main.ts`, `solver.ts`").
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const PASTA = ".claude/skills/wjpromaster-mapa";
const MAPA = `${PASTA}/SKILL.md`;
const indice = readFileSync(MAPA, "utf8");
const assuntos = readdirSync(`${PASTA}/mapa`).filter((n) => n.endsWith(".md"));
const texto = [indice, ...assuntos.map((n) => readFileSync(`${PASTA}/mapa/${n}`, "utf8"))].join("\n");
const linhas = texto.split("\n");
const falhas: string[] = [];

// Índice e arquivos por assunto apontam um para o outro.
for (const n of assuntos) if (!indice.includes(`\`mapa/${n}\``)) falhas.push(`arquivo de assunto fora do índice: mapa/${n}`);
for (const m of indice.matchAll(/`mapa\/([^`]+\.md)`/g)) {
  if (!assuntos.includes(m[1])) falhas.push(`índice cita arquivo de assunto inexistente: mapa/${m[1]}`);
}

// O Claude Code só põe no contexto a saída de um gancho com até 10.000 caracteres; acima disso entra uma prévia de 2.000
// (https://code.claude.com/docs/en/hooks). Mede a saída real do gancho, em bytes (conta mais que caracteres), com folga.
const LIMITE = 9500;
const ganchos = (JSON.parse(readFileSync(".claude/settings.json", "utf8")) as {
  hooks: { SessionStart: { hooks: { command: string }[] }[] };
}).hooks.SessionStart.flatMap((g) => g.hooks.map((h) => h.command));
const injetado = ganchos
  .map((c) => execFileSync("sh", ["-c", c], { env: { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() } }))
  .find((s) => s.includes("# Mapa do WJProMaster"));
if (!injetado) falhas.push("o gancho SessionStart de .claude/settings.json não imprime o mapa");
else {
  if (injetado.length > LIMITE) falhas.push(`mapa curto com ${injetado.length} bytes na injeção (limite ${LIMITE}): passar detalhe para ${PASTA}/mapa/`);
  if (!injetado.toString("utf8").trimEnd().endsWith(indice.trimEnd().slice(-200))) falhas.push("o gancho SessionStart não imprime o mapa curto até o fim");
}

const listar = (pasta: string): string[] =>
  readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? listar(c) : [c];
  });

const citado = (arq: string): boolean => {
  const nome = basename(arq);
  const pasta = dirname(arq) + "/";
  return linhas.some((l) => l.includes(arq) || (l.includes(nome) && l.includes(pasta) && pasta !== "src/"));
};

for (const arq of listar("src").filter((a) => /\.(ts|css)$/.test(a) && !a.endsWith(".css"))) {
  if (!citado(arq)) falhas.push(`fora do mapa: ${arq}`);
}
for (const n of readdirSync("scripts").filter((n) => /^teste-.*\.ts$/.test(n))) {
  if (!texto.includes(n)) falhas.push(`teste fora do mapa: scripts/${n}`);
}

// Caminhos citados no mapa precisam existir (arquivos sem curinga).
for (const m of texto.matchAll(/`((?:src|docs|scripts|public)\/[^`*<\s]+?\.(?:ts|cjs|md|js))`/g)) {
  if (!existsSync(m[1])) falhas.push(`mapa cita arquivo inexistente: ${m[1]}`);
}

// Listas que várias sessões editam ao mesmo tempo (uma linha cada): ao juntar trabalhos, nenhuma
// entrada pode sumir. Toda página (pasta com index.html) precisa estar no Vite e no service worker,
// e todo scripts/teste-*.ts precisa rodar no "pnpm teste".
const FORA = new Set(["node_modules", "dist", "public", ".git", ".github", ".claude", "docs", "scripts", "src"]);
const paginas: string[] = [];
const procurarPaginas = (pasta: string, nivel: number) => {
  for (const n of readdirSync(pasta || ".")) {
    const c = pasta ? `${pasta}/${n}` : n;
    if (n === "index.html") paginas.push(pasta ? `${pasta}/` : "./");
    else if (nivel < 3 && !FORA.has(n) && !n.startsWith(".") && statSync(c).isDirectory()) procurarPaginas(c, nivel + 1);
  }
};
procurarPaginas("", 0);
const vite = readFileSync("vite.config.ts", "utf8");
const sw = readFileSync("public/sw.js", "utf8").match(/const PAGINAS = \[([^\]]*)\]/)?.[1] ?? "";
for (const p of paginas) {
  const html = p === "./" ? "index.html" : `${p}index.html`;
  if (!vite.includes(`"${html}"`)) falhas.push(`página fora do vite.config.ts (rollupOptions.input): ${html}`);
  if (!sw.includes(`"${p}"`)) falhas.push(`página fora de PAGINAS em public/sw.js: ${p}`);
}
const scriptTeste = (JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts.teste;
for (const n of readdirSync("scripts").filter((n) => /^teste-.*\.ts$/.test(n))) {
  if (!scriptTeste.includes(`scripts/${n}`)) falhas.push(`teste fora do "pnpm teste" (package.json): scripts/${n}`);
}

if (falhas.length) {
  console.error(`Mapa do código ou listas do projeto desatualizados (${PASTA}/, vite.config.ts, public/sw.js, package.json):\n  ` + falhas.join("\n  "));
  process.exit(1);
}
console.log("mapa do código: ok");
