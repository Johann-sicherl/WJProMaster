// Publicação: os grupos paralelos cobrem a lista inteira sem repetir, e a decisão de pular os testes
// na publicação recusa tudo o que não for prova deste repositório para a mesma árvore.
import { readdirSync, readFileSync } from "node:fs";
import { comandos, duracoes, nome, repartir } from "./testes-grupos";
// @ts-expect-error módulo .mjs sem tipos (roda no CI sem instalar nada)
import { decidir } from "./ci/prova-testes.mjs";

let falhas = 0;
const conferir = (ok: boolean, oque: string) => {
  if (!ok) {
    falhas++;
    console.error(`FALHOU: ${oque}`);
  }
};

const lista = comandos();
conferir(new Set(lista).size === lista.length, "teste repetido no script \"teste\"");
conferir(lista.every((c) => /^tsx scripts\/[\w.-]+\.ts( --[\w-]+)*$/.test(c)), "o script \"teste\" só pode encadear \"tsx scripts/x.ts\" com &&");
const matriz = readFileSync(".github/workflows/testes.yml", "utf8").match(/grupo: \[([\d, ]+)\]/)?.[1].split(",").length ?? 0;
conferir(matriz > 1, "matriz de grupos não encontrada em testes.yml");
for (let n = 1; n <= 12; n++) {
  const juntos = repartir(lista, duracoes(), n).flatMap((g) => g.testes);
  conferir(juntos.length === lista.length && [...juntos].sort().join() === [...lista].sort().join(), `${n} grupos: algum teste sumiu ou repetiu`);
}
for (const t of Object.keys(duracoes())) conferir(lista.some((c) => nome(c) === t), `duração de teste que não existe: ${t}`);
conferir(readdirSync("scripts").filter((a) => /^teste-.*\.ts$/.test(a)).every((a) => lista.some((c) => nome(c).split(" ")[0] === a)), "teste fora da lista");

// Os fluxos: nome "verificar" no fim, e nenhum grupo reprovado passa.
const verificar = readFileSync(".github/workflows/verificar.yml", "utf8");
conferir(/\n  verificar:\n    needs: \[checagem, testes\]\n    if: \$\{\{ always\(\) \}\}/.test(verificar), "trabalho final \"verificar\"");
conferir(verificar.includes('test "$CHECAGEM" = success && test "$TESTES" = success'), "\"verificar\" exige os dois com sucesso");

const repo = "dono/repo";
const arvore = "a".repeat(40);
const artefato = { name: `testes-aprovados-${arvore}`, expired: false, workflow_run: { id: 7, repository_id: 1, head_repository_id: 1 } };
const execucao = { id: 7, repository: { full_name: repo }, head_repository: { full_name: repo }, path: ".github/workflows/verificar.yml", event: "pull_request", status: "completed", conclusion: "success" };
const pular = async (mudar: { art?: object; run?: object; evento?: string; arv?: string; erro?: boolean; vazio?: boolean } = {}) => {
  const buscar = async (c: string) => {
    if (mudar.erro) throw new Error("HTTP 500");
    if (!c.includes("/artifacts?")) return { ...execucao, ...mudar.run };
    // Como a API real: o filtro por nome só devolve o artefato daquela árvore.
    return { artifacts: !mudar.vazio && c.includes(artefato.name) ? [{ ...artefato, ...mudar.art }] : [] };
  };
  return (await decidir({ evento: mudar.evento ?? "push", arvore: mudar.arv ?? arvore, repo, buscar })).pular as boolean;
};
const casos: [string, Parameters<typeof pular>[0]][] = [
  ["árvore diferente", { arv: "b".repeat(40) }],
  ["árvore desconhecida", { arv: "" }],
  ["sem prova", { vazio: true }],
  ["erro na consulta", { erro: true }],
  ["execução manual", { evento: "workflow_dispatch" }],
  ["artefato vencido", { art: { expired: true } }],
  ["artefato de fork", { art: { workflow_run: { id: 7, repository_id: 1, head_repository_id: 2 } } }],
  ["execução de fork", { run: { head_repository: { full_name: "outro/repo" } } }],
  ["fork apagado", { run: { head_repository: null } }],
  ["outro fluxo", { run: { path: ".github/workflows/outro.yml" } }],
  ["outro evento", { run: { event: "push" } }],
  ["execução com falha", { run: { conclusion: "failure" } }],
  ["execução cancelada", { run: { conclusion: "cancelled" } }],
  ["execução em andamento", { run: { status: "in_progress", conclusion: null } }],
];
conferir((await pular()) === true, "prova válida deveria pular");
for (const [oque, caso] of casos) conferir((await pular(caso)) === false, `deveria rodar tudo: ${oque}`);

if (falhas) process.exit(1);
console.log(`publicação: ${lista.length} testes em ${matriz} grupos sem perda; ${casos.length} recusas conferidas: ok`);
