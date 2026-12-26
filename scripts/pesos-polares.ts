// Gera os pesos da rede das polares em public/polares/ (fora do git): `pnpm pesos`; também roda no início do `pnpm build`.
// Baixa a versão fixa do pacote NeuralFoil (MIT), confere o SHA-256 e grava só o que a inferência usa, com a licença.
// Hash diferente = falha. Sem rede e sem cache = aviso, e o app segue sem as polares (docs/funcional/aerofolios.md §3).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { lerPesos, montarPesos, SAIDAS, type CamadaRede } from "../src/aerofolios/neuralfoil";
import { ORIGEM_PESOS as O } from "../src/aerofolios/pesosPolares";
import { abrirZip } from "../src/aerofolios/zip";

const PASTA = fileURLToPath(new URL("../public/polares/", import.meta.url));
const LICENCA = "neuralfoil-LICENCA.txt";
const destino = join(PASTA, O.arquivo);
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

function falhar(msg: string): never {
  console.error(`ERRO (pesos das polares): ${msg}`);
  process.exit(1);
}

async function baixar(): Promise<Uint8Array | null> {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(O.url, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      const { message, cause } = e as Error;
      console.warn(`Pesos das polares: tentativa ${i} de 3 falhou (${(cause as Error | undefined)?.message ?? message}).`);
      if (i < 3) await new Promise((f) => setTimeout(f, 2000 * i));
    }
  }
  return null;
}

type Matriz = { forma: number[]; dados: Float32Array | Float64Array };

/** Matriz .npy (formato aberto do NumPy): só f4 e f8, ordem C. */
function lerNpy(b: Uint8Array): Matriz {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const curto = b[6] === 1;
  const ini = curto ? 10 : 12;
  const n = curto ? v.getUint16(8, true) : v.getUint32(8, true);
  const cab = new TextDecoder().decode(b.subarray(ini, ini + n));
  const tipo = /'descr': '<(f[48])'/.exec(cab)?.[1];
  const forma = /'shape': \(([\d, ]*)\)/.exec(cab)?.[1];
  if (!tipo || forma === undefined || !cab.includes("'fortran_order': False")) falhar(`matriz em formato inesperado: ${cab.trim()}`);
  const dados = b.slice(ini + n).buffer;
  return { forma: forma.split(",").filter((s) => s.trim()).map(Number), dados: tipo === "f4" ? new Float32Array(dados) : new Float64Array(dados) };
}

async function lerNpz(b: Uint8Array): Promise<Map<string, Matriz>> {
  const m = new Map<string, Matriz>();
  for (const i of abrirZip(b)) m.set(i.nome.replace(/\.npy$/, ""), lerNpy(await i.ler()));
  return m;
}

async function gerar(pacote: Uint8Array): Promise<{ bin: Uint8Array; licenca: string }> {
  const itens = abrirZip(pacote);
  const ler = async (nome: string) => (await itens.find((i) => i.nome === nome)?.ler()) ?? falhar(`o pacote não tem ${nome}`);
  const licenca = new TextDecoder().decode(await ler("LICENSE.txt"));
  const rede = await lerNpz(await ler(`nn-${O.modelo}.npz`));
  const treino = await lerNpz(await ler("scaled_input_distribution.npz"));
  const indices = [...rede.keys()].flatMap((k) => /^net\.(\d+)\.weight$/.exec(k)?.[1] ?? []).map(Number).sort((a, b) => a - b);
  const camadas = indices.map((n, i): CamadaRede => {
    const w = rede.get(`net.${n}.weight`)!;
    const colunas = w.forma[1];
    // da última camada só entram as saídas usadas (as demais são da camada-limite)
    const linhas = i === indices.length - 1 ? SAIDAS : w.forma[0];
    return { linhas, colunas, pesos: new Float32Array(w.dados.slice(0, linhas * colunas)), vies: new Float32Array(rede.get(`net.${n}.bias`)!.dados.slice(0, linhas)) };
  });
  const bin = montarPesos({
    versao: O.versao, modelo: O.modelo, licenca, camadas,
    media: new Float32Array(treino.get("mean_inputs_scaled")!.dados),
    inversa: new Float64Array(treino.get("inv_cov_inputs_scaled")!.dados),
  });
  return { bin, licenca };
}

if (existsSync(destino) && sha(readFileSync(destino)) === O.sha256Arquivo) {
  console.log(`Pesos das polares: prontos (${O.arquivo}).`);
} else {
  const pacote = await baixar();
  if (!pacote) {
    // um arquivo que não confere não pode ser publicado
    rmSync(destino, { force: true });
    const msg = "Pesos das polares não baixados: o app fica SEM as polares; o resto funciona.";
    console.warn(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `AVISO: ${msg}`);
  } else {
    if (sha(pacote) !== O.sha256) falhar(`SHA-256 do pacote não confere.\n  esperado ${O.sha256}\n  recebido ${sha(pacote)}`);
    const { bin, licenca } = await gerar(pacote);
    if (!lerPesos(bin.buffer as ArrayBuffer)) falhar("o arquivo montado não abre");
    if (sha(bin) !== O.sha256Arquivo) falhar(`SHA-256 do arquivo montado não confere (src/aerofolios/pesosPolares.ts).\n  esperado ${O.sha256Arquivo}\n  montado  ${sha(bin)}`);
    mkdirSync(PASTA, { recursive: true });
    for (const f of readdirSync(PASTA)) if (f.endsWith(".bin")) rmSync(join(PASTA, f));
    writeFileSync(join(PASTA, LICENCA), licenca);
    writeFileSync(`${destino}.tmp`, bin);
    renameSync(`${destino}.tmp`, destino);
    console.log(`Pesos das polares: gerados (${O.arquivo}, ${Math.round(bin.length / 1024)} KB).`);
  }
}
