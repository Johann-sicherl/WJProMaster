// Escolhe e roda só os testes que a mudança pode afetar (regra 6, 31/12/2026). A suíte inteira continua obrigatória no
// "Verificar PR". Segue as importações de cada teste e também os arquivos que ele lê ou abre por caminho escrito no
// código. Na dúvida, roda mais: arquivo que não sabe classificar = suíte inteira; src/kernel = todos os de geometria.
// Uso: pnpm teste:afetados [--listar] [--base=origin/main]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";
import { comandos, duracoes, nome, PADRAO } from "./testes-grupos";

const NUCLEO = "src/kernel/";
/** Baratos e sobre o repositório inteiro: sempre. */
const SEMPRE = ["teste-mapa.ts", "teste-publicacao.ts", "teste-afetados.ts"];
/** Mudança aqui vale para todos os testes, mesmo sem importação que aponte para o arquivo. */
const TUDO = /^(pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|tsconfig[^/]*\.json|vite\.config\.ts|scripts\/testes-(grupos|afetados)\.ts)$/;
/** Sem efeito em teste de Node quando nenhum teste lê o arquivo; o resto que ninguém alcança manda rodar tudo. */
const SEM_TESTE = /^(src\/.*\.(ts|css)|docs\/.*|\.claude\/.*|\.github\/.*|[^/]*\.md|(?!public\/)[^/]+(\/[^/]+)*\/index\.html|index\.html|scripts\/.*\.(cjs|py|ts|md)|scripts\/duracoes-testes\.json)$/;

const EXTENSOES = ["", ".ts", ".mjs", ".js", ".json", ".d.ts", "/index.ts"];
const ehArquivo = (c: string) => existsSync(c) && statSync(c).isFile();
const ehPasta = (c: string) => existsSync(c) && statSync(c).isDirectory();

/** O que um arquivo usa: `arquivos` (importados ou citados por caminho), `pastas` lidas e importações sem destino. */
export function usosDe(arq: string, codigo: string): { arquivos: string[]; pastas: string[]; perdidas: string[] } {
  const arquivos = new Set<string>(), pastas = new Set<string>(), perdidas: string[] = [];
  const semComentario = codigo.split("\n").filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).join("\n");
  const resolver = (c: string) => EXTENSOES.map((e) => normalize(c + e)).find(ehArquivo);
  for (const m of semComentario.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"'?]*)(?:\?[^"']*)?["']/g)) {
    const alvo = resolver(join(dirname(arq), m[1]));
    if (alvo) arquivos.add(alvo);
    else perdidas.push(m[1]);
  }
  const emScripts = arq.startsWith("scripts/");
  for (const m of semComentario.matchAll(/["'`]([\w.@/-]{2,200})(["'`]|\$\{)/g)) {
    const [, texto, fim] = m;
    if (!texto.includes("/") && !(emScripts && (texto.includes(".") || ehPasta(texto)))) continue;
    for (const c of [normalize(texto), normalize(join(dirname(arq), texto))]) {
      if (/^(\.\.|\/)/.test(c) || c === "." || c === "./" || c.startsWith("node_modules")) continue;
      // `pasta/${x}`: qualquer arquivo da pasta pode ser o lido.
      if (fim === "${") {
        const p = texto.endsWith("/") ? c : dirname(c);
        if (p !== "." && ehPasta(p)) pastas.add(p.replace(/\/$/, "") + "/");
      } else if (ehArquivo(c)) arquivos.add(c);
      else if (ehPasta(c)) pastas.add(c.replace(/\/$/, "") + "/");
    }
  }
  return { arquivos: [...arquivos], pastas: [...pastas], perdidas };
}

const guardados = new Map<string, ReturnType<typeof usosDe>>();
const usos = (arq: string) => {
  let u = guardados.get(arq);
  if (!u) guardados.set(arq, (u = /\.(ts|mjs|js)$/.test(arq) ? usosDe(arq, readFileSync(arq, "utf8")) : { arquivos: [], pastas: [], perdidas: [] }));
  return u;
};

/** Tudo o que um teste alcança, direta ou indiretamente. */
export function alcance(teste: string): { arquivos: Set<string>; pastas: Set<string>; perdidas: string[] } {
  const arquivos = new Set([teste]), pastas = new Set<string>(), perdidas: string[] = [];
  for (const a of arquivos) {
    const u = usos(a);
    u.arquivos.forEach((x) => arquivos.add(x));
    u.pastas.forEach((x) => pastas.add(x));
    u.perdidas.forEach((x) => perdidas.push(`${a}: ${x}`));
  }
  return { arquivos, pastas, perdidas };
}

export interface Escolha { testes: string[]; tudo: boolean; motivos: string[]; semTeste: string[] }

/** `pacoteSoTestes`: no package.json só mudou a lista de testes (teste novo entra pelo próprio arquivo dele). */
export function escolher(mudados: string[], lista = comandos(), pacoteSoTestes = false): Escolha {
  const motivos: string[] = [], semTeste: string[] = [];
  const mapa = lista.map((c) => ({ c, arq: `scripts/${nome(c).split(" ")[0]}` })).map((t) => ({ ...t, ...alcance(t.arq) }));
  const perdidas = new Set(mapa.flatMap((t) => t.perdidas));
  if (perdidas.size) return { testes: lista, tudo: true, motivos: [`importação sem destino: ${[...perdidas].join(", ")}`], semTeste };
  const escolhidos = new Set(mapa.filter((t) => SEMPRE.includes(nome(t.c).split(" ")[0])).map((t) => t.c));
  for (const m of mudados) {
    if (m === "package.json" && pacoteSoTestes) continue;
    if (TUDO.test(m) || m === "package.json") return { testes: lista, tudo: true, motivos: [`${m} vale para todos os testes`], semTeste };
    // Apagado ou renomeado: quem o usava já não aponta para ele; não dá para saber quem era.
    if (/^(src|scripts)\//.test(m) && !existsSync(m)) return { testes: lista, tudo: true, motivos: [`${m} foi apagado ou renomeado`], semTeste };
    const nucleo = m.startsWith(NUCLEO);
    const atingidos = mapa.filter((t) =>
      t.arquivos.has(m) || [...t.pastas].some((p) => m.startsWith(p)) || (nucleo && [...t.arquivos].some((a) => a.startsWith(NUCLEO))));
    const novos = atingidos.filter((t) => !SEMPRE.includes(nome(t.c).split(" ")[0]));
    atingidos.forEach((t) => escolhidos.add(t.c));
    if (nucleo) motivos.push(`${m} é núcleo de geometria: ${novos.length} testes`);
    else if (novos.length) motivos.push(`${m}: ${novos.length} testes`);
    else if (SEM_TESTE.test(m)) semTeste.push(m);
    else if (!atingidos.length) return { testes: lista, tudo: true, motivos: [`${m}: não sei o que ele afeta`], semTeste };
  }
  return { testes: lista.filter((c) => escolhidos.has(c)), tudo: false, motivos, semTeste };
}

const segundos = (c: string) => duracoes()[nome(c)] ?? PADRAO;

/** Um teste, com a saída guardada (só aparece se falhar). */
const rodarUm = (c: string) => new Promise<{ ok: boolean; saida: string; s: number }>((fim) => {
  const inicio = Date.now();
  let saida = "";
  const p = spawn(`pnpm exec ${c}`, { shell: true });
  p.stdout.on("data", (d) => (saida += d));
  p.stderr.on("data", (d) => (saida += d));
  p.on("close", (codigo) => fim({ ok: codigo === 0, saida, s: (Date.now() - inicio) / 1000 }));
});

/** Em paralelo, os demorados primeiro. O que falha roda de novo sozinho (há limites de tempo) e aí vale o resultado. */
async function rodarJuntos(testes: string[]): Promise<boolean> {
  const fila = [...testes].sort((a, b) => segundos(b) - segundos(a)), repetir: string[] = [], falhas: string[] = [];
  let feitos = 0;
  const vez = async () => {
    for (let c = fila.shift(); c; c = fila.shift()) {
      const r = await rodarUm(c);
      if (!r.ok) repetir.push(c);
      console.log(`${++feitos}/${testes.length} ${nome(c)}: ${r.s.toFixed(1)} s${r.ok ? "" : " FALHOU (repete sozinho no fim)"}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, vez));
  for (const c of repetir) {
    const r = await rodarUm(c);
    console.log(`sozinho, ${nome(c)}: ${r.s.toFixed(1)} s ${r.ok ? "passou" : "FALHOU"}`);
    if (!r.ok) falhas.push(nome(c)), console.log(r.saida.slice(-4000));
  }
  console.log(falhas.length ? `\nFalharam: ${falhas.join(", ")}` : `\n${testes.length} testes passaram${repetir.length ? ` (${repetir.length} só na repetição)` : ""}`);
  return falhas.length === 0;
}

const git = (...a: string[]) => execFileSync("git", ["-c", "core.quotepath=off", ...a], { encoding: "utf8" });

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const base = process.argv.find((a) => a.startsWith("--base="))?.slice(7) ?? "origin/main";
  let e: Escolha;
  try {
    const raiz = git("merge-base", base, "HEAD").trim();
    // Commits do ramo + o que ainda não teve commit + arquivos novos; renomeado conta como apagado e criado.
    const mudados = [...new Set([...git("diff", "--name-only", "--no-renames", raiz).split("\n"), ...git("ls-files", "--others", "--exclude-standard").split("\n")])].filter(Boolean);
    const semLista = (t: string) => {
      const p = JSON.parse(t);
      delete p.scripts.teste;
      return JSON.stringify(p);
    };
    const soTestes = semLista(git("show", `${raiz}:package.json`)) === semLista(readFileSync("package.json", "utf8"));
    console.log(`${mudados.length} arquivos mudados desde ${base}`);
    e = escolher(mudados, comandos(), soTestes);
  } catch (erro) {
    e = { testes: comandos(), tudo: true, motivos: [`não consegui comparar com ${base}: ${(erro as Error).message.split("\n")[0]}`], semTeste: [] };
  }
  const minutos = e.testes.reduce((s, c) => s + segundos(c), 0) / 60;
  e.motivos.forEach((m) => console.log(`  ${m}`));
  if (e.semTeste.some((a) => a.startsWith("src/"))) {
    console.log(`  Nenhum teste de Node alcança (validar no navegador): ${e.semTeste.filter((a) => a.startsWith("src/")).join(", ")}`);
  }
  console.log(`${e.tudo ? "Suíte inteira" : "Afetados"}: ${e.testes.length} de ${comandos().length} testes, ${minutos.toFixed(1)} min somados`);
  if (process.argv.includes("--listar")) console.log(e.testes.map((c) => `  ${nome(c)}`).join("\n"));
  else void rodarJuntos(e.testes).then((ok) => process.exit(ok ? 0 : 1));
}
