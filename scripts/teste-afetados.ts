// Escolha dos testes afetados (testes-afetados.ts): núcleo de geometria roda todos os de geometria, dúvida roda tudo,
// e todo arquivo de src/ alcançado por um teste leva a esse teste.
import { escolher, alcance, usosDe } from "./testes-afetados";
import { comandos, nome } from "./testes-grupos";

let falhas = 0;
const conferir = (ok: boolean, oque: string) => {
  if (!ok) {
    falhas++;
    console.error(`FALHOU: ${oque}`);
  }
};
const lista = comandos();
const nomes = (m: string[]) => escolher(m, lista).testes.map((c) => nome(c).split(" ")[0]);

// O que se lê de um arquivo: importação de valor, de tipo, dinâmica, reexportação, com "?", worker, pasta e arquivo lido.
// "§" e "¶" no lugar de import e from: senão este arquivo pareceria importar os exemplos.
const u = usosDe("src/kernel/exemplo.ts", [
  '§ { a } ¶ "../model";', '§ type { B } ¶ "./cliente";', 'const c = await §("./chapa");',
  'export * ¶ "./dxf";', '§ url ¶ "./furos.ts?url";', 'new Worker(new URL("./worker.ts", import.meta.url));',
  'readFileSync(new URL(`../componentes/dados/${k}.json`, import.meta.url));', '// § "./casca";', '§ "./nao-existe";',
].join("\n").replaceAll("§", "import").replaceAll("¶", "from"));
for (const a of ["src/model.ts", "src/kernel/cliente.ts", "src/kernel/chapa.ts", "src/kernel/dxf.ts", "src/kernel/furos.ts", "src/kernel/worker.ts"]) {
  conferir(u.arquivos.includes(a), `uso não visto: ${a}`);
}
conferir(u.pastas.includes("src/componentes/dados/"), "pasta de caminho montado");
conferir(!u.arquivos.includes("src/kernel/casca.ts"), "importação comentada não conta");
conferir(u.perdidas.join() === "./nao-existe", "importação sem destino é avisada");

// Núcleo: qualquer arquivo de src/kernel leva a todos os testes que usam o kernel.
const geometria = lista.map((c) => nome(c).split(" ")[0]).filter((n) => [...alcance(`scripts/${n}`).arquivos].some((a) => a.startsWith("src/kernel/")));
conferir(geometria.length > 60, `só ${geometria.length} testes de geometria`);
for (const m of ["src/kernel/regenerar.ts", "src/kernel/dxf.ts"]) {
  const e = nomes([m]);
  conferir(geometria.every((g) => e.includes(g)), `${m} não roda todos os testes de geometria`);
}

// Dúvida roda tudo.
for (const m of ["pnpm-lock.yaml", "package.json", "tsconfig.json", "src/apagado.ts", "arquivo.desconhecido", "scripts/testes-grupos.ts"]) {
  conferir(escolher([m], lista).tudo && escolher([m], lista).testes.length === lista.length, `${m} deveria rodar tudo`);
}

// Casos conhecidos: o teste da área entra; os sempre entram; outra face não puxa a geometria.
const casos: [string, string[]][] = [
  ["src/calceng/cg2d.ts", ["teste-calceng.ts"]], ["src/aeronave/cg.ts", ["teste-cg.ts"]], ["src/pdm/regras.ts", ["teste-pdm.ts"]],
  ["src/componentes/dados/servo.json", ["teste-componentes-vista.ts"]], ["src/ui/atalhosCad.ts", ["teste-atalhos.ts"]],
  ["src/aeronave/superficies.ts", ["teste-superficies.ts", "teste-asa-completa.ts"]], ["src/main.ts", []], ["docs/global/regras.md", []],
];
for (const [m, espera] of casos) {
  const e = nomes([m]);
  for (const t of [...espera, "teste-mapa.ts", "teste-publicacao.ts"]) conferir(e.includes(t), `${m} deveria rodar ${t}`);
}
conferir(nomes(["src/calceng/cg2d.ts"]).length < 15, "WJCalcEng não deveria puxar a suíte");
conferir(escolher(["src/main.ts"], lista).semTeste.join() === "src/main.ts", "arquivo sem teste de Node é avisado");
conferir(!escolher(["package.json"], lista, true).tudo, "só a lista de testes mudou no package.json");

if (falhas) process.exit(1);
console.log(`testes afetados: ok (${geometria.length} testes de geometria)`);
