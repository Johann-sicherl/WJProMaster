// Decide se a publicação pode pular o "pnpm teste": só quando o "Verificar PR" DESTE repositório já
// aprovou exatamente a mesma árvore de arquivos. Qualquer dúvida → roda tudo.
import { execSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const PREFIXO = "testes-aprovados-";
export const FLUXO = ".github/workflows/verificar.yml";

export async function decidir({ evento, arvore, repo, buscar }) {
  const rodar = (motivo) => ({ pular: false, motivo });
  if (evento !== "push") return rodar(`execução "${evento}" (não é push no main)`);
  if (!/^[0-9a-f]{40}$/.test(arvore ?? "") || !repo) return rodar("árvore ou repositório desconhecido");
  try {
    const nome = PREFIXO + arvore;
    const { artifacts } = await buscar(`/repos/${repo}/actions/artifacts?name=${nome}&per_page=30`);
    const recusas = [];
    for (const a of artifacts) {
      const origem = a.workflow_run;
      if (a.name !== nome || a.expired || !origem?.id || origem.head_repository_id !== origem.repository_id) {
        recusas.push("artefato vencido, de outro nome ou de fork");
        continue;
      }
      const run = await buscar(`/repos/${repo}/actions/runs/${origem.id}`);
      // O nome do artefato não basta: um PR de fork pode enviar qualquer nome.
      if (run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) recusas.push(`execução ${run.id} de outro repositório (fork)`);
      else if (run.path !== FLUXO || run.event !== "pull_request") recusas.push(`execução ${run.id} não é do Verificar PR`);
      else if (run.status !== "completed" || run.conclusion !== "success") recusas.push(`execução ${run.id} sem sucesso (${run.status}/${run.conclusion})`);
      else return { pular: true, motivo: `aprovada no Verificar PR, execução ${run.id}` };
    }
    return rodar(recusas.length ? recusas.join("; ") : "sem prova para esta árvore");
  } catch (erro) {
    return rodar(`erro na consulta: ${erro.message}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let arvore = "";
  try {
    arvore = execSync("git rev-parse HEAD^{tree}", { encoding: "utf8" }).trim();
  } catch {
    // fica vazio: decidir() manda rodar tudo
  }
  const { GITHUB_EVENT_NAME: evento, GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_API_URL: api = "https://api.github.com" } = process.env;
  const buscar = async (caminho) => {
    const r = await fetch(api + caminho, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} em ${caminho}`);
    return r.json();
  };
  const d = await decidir({ evento, arvore, repo, buscar });
  console.log(`Árvore ${arvore || "?"}: ${d.pular ? "PULAR o pnpm teste" : "RODAR o pnpm teste"} — ${d.motivo}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `pular=${d.pular}\n`);
}
