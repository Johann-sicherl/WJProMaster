// Aerofólios — worker: índice dos NACA de fábrica e importação de .zip/.dat/.txt (~2 ms por perfil), fora da tela.

import { gravarPerfis, lerCatalogoGuardado } from "./armazenamento";
import { Catalogo, importarArquivos, type ItemIndice, type RelatorioImportacao } from "./catalogo";

export type PedidoPerfis =
  | { tipo: "naca" }
  | { tipo: "importar"; arquivos: { nome: string; dados: ArrayBuffer }[] };

export type RespostaPerfis =
  | { tipo: "naca"; itens: ItemIndice[] }
  | { tipo: "progresso"; feitos: number; total: number }
  | { tipo: "importado"; relatorio: RelatorioImportacao; novos: ItemIndice[] }
  | { tipo: "erro"; mensagem: string };

const enviar = (r: RespostaPerfis) => postMessage(r);

async function importar(arquivos: { nome: string; dados: ArrayBuffer }[]) {
  const catalogo = new Catalogo([]);
  catalogo.abrir(await lerCatalogoGuardado());
  const antes = new Set(catalogo.itens().map((i) => i.id));
  let ultimo = 0;
  const relatorio = await importarArquivos(catalogo, arquivos.map((a) => ({ nome: a.nome, dados: new Uint8Array(a.dados) })), {
    aoProgredir: (feitos, total) => {
      if (feitos === total || feitos - ultimo >= 25) enviar({ tipo: "progresso", feitos: (ultimo = feitos), total });
    },
  });
  const novos = catalogo.itens().filter((i) => !antes.has(i.id));
  await gravarPerfis(novos.map((item) => ({ item, perfil: catalogo.perfil(item.id)! })));
  enviar({ tipo: "importado", relatorio, novos });
}

onmessage = async (e: MessageEvent<PedidoPerfis>) => {
  try {
    if (e.data.tipo === "naca") enviar({ tipo: "naca", itens: new Catalogo().itens() });
    else await importar(e.data.arquivos);
  } catch (err) {
    enviar({ tipo: "erro", mensagem: (err as Error)?.message ?? String(err) });
  }
};
