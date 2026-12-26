// Aerofólios — de onde vêm os pesos da rede das polares (versão fixa) e a leitura deles no navegador, só no primeiro
// uso. Ficam num cache próprio, que sobrevive às versões novas do app (o do service worker é trocado a cada uma).

import { lerPesos, type Rede } from "./neuralfoil";

/** Trocar a versão = trocar tudo aqui, rodar `pnpm pesos` e regerar a referência (scripts/gerar-referencia-polares.py). */
export const ORIGEM_PESOS = {
  versao: "0.3.3",
  modelo: "xlarge",
  url: "https://files.pythonhosted.org/packages/e6/00/78ef31ec6078adacd18dfc92448d07aec2ee35380ab15904d1c8e0953c44/neuralfoil-0.3.3-py3-none-any.whl",
  sha256: "06fe7667ddc10cd29a9114d5513c913f4970c22a77b31298dee6180a9c983d3e",
  arquivo: "neuralfoil-0.3.3-xlarge.bin",
  /** do arquivo já montado, conferido também quando vem do cache do CI */
  sha256Arquivo: "56158656beb2fc4a20c95c3fd6d7eec9312419e921a4cce49f44358533008cf2",
} as const;

export class PesosAusentes extends Error {}

const CACHE = "wjpolares";

/** `base` = endereço do app terminado em "/". Lança `PesosAusentes` com a mensagem pronta para a tela. */
export async function carregarPesos(base: string): Promise<Rede> {
  const url = new URL(`polares/${ORIGEM_PESOS.arquivo}`, base).href;
  const cache = await globalThis.caches?.open(CACHE).catch(() => undefined);
  const guardado = await cache?.match(url).catch(() => undefined);
  const doCache = guardado && lerPesos(await guardado.arrayBuffer());
  if (doCache) return doCache;
  let r: Response;
  try {
    r = await fetch(url);
  } catch {
    throw new PesosAusentes("As polares precisam de internet só no primeiro uso. Conecte e tente de novo.");
  }
  const dados = r.ok ? await r.arrayBuffer().catch(() => null) : null;
  const rede = dados && lerPesos(dados);
  if (!rede) throw new PesosAusentes("As polares não estão disponíveis nesta versão do app. O resto funciona normalmente.");
  try {
    for (const antigo of (await cache?.keys()) ?? []) await cache!.delete(antigo);
    await cache?.put(url, new Response(dados));
  } catch {
    /* sem espaço: usa agora e baixa de novo na próxima vez */
  }
  return rede;
}
