// Janela "Importar DXF": unidade (pelo $INSUNITS, com escolha), camadas, posição e tolerância de união.
// Devolve as opções, ou null se o Johann cancelar. Alvos de toque de 44 px (tablet).

import type { DxfLido, OpcoesImportarDxf, OrigemDxf } from "../esboco/importarDxf";
import { textoNaoSuportadas, UNIDADES_DXF, unidadeDoArquivo } from "../esboco/importarDxf";
import { escapar } from "./basico";

export function abrirDialogoImportarDxf(nome: string, l: DxfLido): Promise<OpcoesImportarDxf | null> {
  const un = unidadeDoArquivo(l);
  const camadas = [...l.camadas].filter(([, c]) => c.ok > 0).sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  const nao = new Map<string, number>();
  for (const n of l.nao) nao.set(n.tipo, (nao.get(n.tipo) ?? 0) + 1);
  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo";
  fundo.innerHTML = `
    <div class="dialogo dialogo-stl dialogo-dxf" role="dialog" aria-modal="true" aria-labelledby="dxf-titulo">
      <header><strong id="dxf-titulo">Importar DXF como esboço</strong></header>
      <div class="dialogo-corpo">
        <p><strong>${escapar(nome)}</strong>: ${l.ents.length} entidade${l.ents.length === 1 ? "" : "s"} importável${l.ents.length === 1 ? "" : "is"} em ${camadas.length} camada${camadas.length === 1 ? "" : "s"}.</p>
        <label class="campo dxf-campo">Unidade do desenho
          <select id="dxf-unidade">${UNIDADES_DXF.map((u) => `<option value="${u.mm}"${u.codigo === un.codigo ? " selected" : ""}>${u.nome}</option>`).join("")}</select>
        </label>
        <p class="dica" id="dxf-unidade-nota">${un.declarada ? "Unidade lida do cabeçalho do arquivo ($INSUNITS)." : "O arquivo não declara a unidade (ou não é uma que eu converta): assumi milímetros. Confira o tamanho depois de importar."}</p>
        <div class="dxf-camadas-titulo"><strong>Camadas</strong>
          <span><button type="button" id="dxf-todas">Todas</button><button type="button" id="dxf-nenhuma">Nenhuma</button></span></div>
        <div class="dxf-camadas" id="dxf-camadas">
          ${camadas.map(([n, c], i) => `<label class="dxf-camada"><input type="checkbox" data-i="${i}" checked><span>${escapar(n)}</span><small>${c.ok} entidade${c.ok === 1 ? "" : "s"}${c.nao ? ` · ${c.nao} não suportada${c.nao === 1 ? "" : "s"}` : ""}</small></label>`).join("")}
        </div>
        <label class="campo dxf-campo">Posição no esboço
          <select id="dxf-origem">
            <option value="arquivo">Pelo ponto (0, 0) do arquivo na origem do esboço</option>
            <option value="canto">Canto inferior esquerdo do desenho na origem</option>
            <option value="centro">Centro do desenho na origem</option>
          </select>
        </label>
        <label class="campo dxf-campo">Unir pontas a menos de (mm)
          <input id="dxf-tol" type="number" min="0" step="0.001" value="0.01" inputmode="decimal">
        </label>
        ${nao.size ? `<p class="aviso-stl" id="dxf-nao">⚠ Não suportadas, ficam de fora: ${escapar(textoNaoSuportadas({ naoSuportadas: nao }))}. Blocos (INSERT): explodir no CAD de origem antes de exportar.</p>` : ""}
      </div>
      <footer><button type="button" data-alvo="cancelar">Cancelar</button><button type="button" data-alvo="ok" class="primario" id="dxf-ok">Importar</button></footer>
    </div>`;
  document.body.append(fundo);
  const caixas = [...fundo.querySelectorAll<HTMLInputElement>("#dxf-camadas input")];
  const ok = fundo.querySelector<HTMLButtonElement>("#dxf-ok")!;
  const atualizar = () => (ok.disabled = !caixas.some((c) => c.checked));
  caixas.forEach((c) => (c.onchange = atualizar));
  fundo.querySelector<HTMLButtonElement>("#dxf-todas")!.onclick = () => { caixas.forEach((c) => (c.checked = true)); atualizar(); };
  fundo.querySelector<HTMLButtonElement>("#dxf-nenhuma")!.onclick = () => { caixas.forEach((c) => (c.checked = false)); atualizar(); };
  return new Promise((fim) => {
    const sair = (v: OpcoesImportarDxf | null) => {
      fundo.remove();
      fim(v);
    };
    fundo.querySelector<HTMLButtonElement>("[data-alvo=cancelar]")!.onclick = () => sair(null);
    ok.onclick = () => {
      const tol = Number(fundo.querySelector<HTMLInputElement>("#dxf-tol")!.value);
      sair({
        fator: Number(fundo.querySelector<HTMLSelectElement>("#dxf-unidade")!.value),
        camadas: new Set(caixas.filter((c) => c.checked).map((c) => camadas[Number(c.dataset.i)][0])),
        origem: fundo.querySelector<HTMLSelectElement>("#dxf-origem")!.value as OrigemDxf,
        tol: Number.isFinite(tol) && tol >= 0 ? tol : 0.01,
      });
    };
  });
}
