// Painel da Estrutura (docs/funcional/estrutura-aeronave.md §4.4 e §10.9): impressora, parede, folga, Gerar com progresso
// e Cancelar, e a lista das partes. Mesmo formato dos painéis da Aeronave: um `Esquema` para `renderizarFormulario`. O
// módulo não conhece o app nem o kernel; quem liga redesenha depois de cada reconstrução e, a cada progresso, chama só
// `mostrarProgresso`.

import { erroDaEstrutura, mm, NOMES_TIPO } from "../aeronave/estrutura/regras";
import { acaoDeGerar, AVISO_ESTRUTURA, avisosJuntos, fracaoDoProgresso, nomeDaPeca, partesCobertas, pecasProntas, textoDaParte, textoDaPeca, textoDoProgresso, textoDoTotal } from "../aeronave/estrutura/resumo";
import type { FeatureEstrutura } from "../aeronave/estrutura/tipos";
import type { ProgressoEstrutura, ResultadoEstrutura } from "../kernel/estrutura";
import { MAQUINAS } from "../slicer/perfis";
import type { Campo, Esquema } from "./formulario";
import "./painelEstrutura.css";

export interface OpcoesEstrutura {
  /** nome da Aeronave; ausente = não existe mais */
  aeronave?: string;
  /** o que a última reconstrução devolveu; ausente = ainda não reconstruiu, ou suprimida */
  resultado?: ResultadoEstrutura;
  /** avisos do recurso, usados só sem `resultado` */
  avisos?: string[];
  /** geração em curso; `null` = começou e ainda não disse nada */
  progresso?: ProgressoEstrutura | null;
  formaAVista: boolean;
  gerar(): void;
  cancelar(): void;
  mostrarForma(v: boolean): void;
  /** STL de uma peça (`copia`) ou de todas as prontas */
  salvarStl(copia?: number): void;
  abrirNoSlicer(copia: number): void;
}

type F = FeatureEstrutura;
type C = Campo<F>;

/** Caixas que começam fechadas. */
export const RECOLHIDAS_ESTRUTURA = ["Mais opções"];

const texto = (classe: string, t: string) => Object.assign(document.createElement("p"), { className: classe, textContent: t });
function botao(rot: string, classe: string, acao: () => void): HTMLButtonElement {
  const b = Object.assign(document.createElement("button"), { type: "button", className: classe, textContent: rot });
  b.onclick = acao;
  return b;
}

/** Atualiza a barra sem redesenhar o painel (o Cancelar não pode sumir debaixo do dedo). */
export function mostrarProgresso(painel: HTMLElement, p: ProgressoEstrutura | null) {
  const box = painel.querySelector<HTMLElement>(".est-progresso");
  if (box) preencherProgresso(box, p);
}
function preencherProgresso(box: HTMLElement, p: ProgressoEstrutura | null) {
  box.querySelector("progress")!.value = fracaoDoProgresso(p);
  box.querySelector("p")!.textContent = textoDoProgresso(p);
}

function blocoGerar(f: F, o: OpcoesEstrutura): HTMLElement {
  const box = document.createElement("div");
  if (o.progresso !== undefined) {
    box.className = "est-progresso";
    box.setAttribute("aria-live", "polite");
    box.append(Object.assign(document.createElement("progress"), { max: 1 }), texto("dica", ""), botao("Cancelar a geração", "largo est-largo", o.cancelar));
    preencherProgresso(box, o.progresso);
    return box;
  }
  const erro = erroDaEstrutura(f), acao = acaoDeGerar(o.resultado);
  if (erro) box.append(texto("prop-erro", erro));
  const b = botao(acao ?? "Estrutura em dia", `largo est-largo est-gerar${acao ? " destaque" : ""}`, o.gerar);
  b.disabled = !acao || !!erro || !o.aeronave || f.suprimida;
  box.append(b);
  const total = o.resultado && textoDoTotal(o.resultado);
  if (total) box.append(texto("dica est-total", total));
  if (o.resultado && partesCobertas(o.resultado).length) {
    const v = botao(o.formaAVista ? "Ocultar a forma externa" : "Mostrar a forma externa", "largo est-largo", () => o.mostrarForma(!o.formaAVista));
    v.setAttribute("aria-pressed", String(o.formaAVista));
    box.append(v);
  }
  return box;
}

/** Partes com a lista de peças aberta: redesenhar o painel não as fecha. */
const abertas = new Set<string>();

function blocoPartes(o: OpcoesEstrutura): HTMLElement {
  const r = o.resultado, avisos = o.avisos ?? [], box = document.createElement("div");
  const n = pecasProntas(r).length;
  if (n) box.append(botao(n > 1 ? `Salvar as ${n} peças em STL` : "Salvar a peça em STL", "largo est-largo est-stl-todas", () => o.salvarStl(n > 1 ? undefined : pecasProntas(r)[0].x.copia)));
  for (const a of r?.avisos ?? avisos) box.append(texto("prop-aviso est-aviso", `⚠ ${a}`));
  if (!r?.partes.length && !box.childElementCount) box.append(texto("dica", "As partes aparecem aqui depois da reconstrução."));
  for (const p of r?.partes ?? []) {
    const item = document.createElement(p.pecas.length ? "details" : "div");
    item.className = "est-parte";
    item.dataset.estado = p.estado;
    if (item instanceof HTMLDetailsElement) {
      item.open = abertas.has(p.parte);
      item.ontoggle = () => void (item.open ? abertas.add(p.parte) : abertas.delete(p.parte));
    }
    const cab = document.createElement(p.pecas.length ? "summary" : "div");
    cab.className = "est-nome";
    cab.append(Object.assign(document.createElement("strong"), { textContent: p.nome }), Object.assign(document.createElement("small"), { textContent: textoDaParte(p) }));
    item.append(cab);
    for (const x of p.pecas) {
      const l = document.createElement("div");
      l.className = x.erro ? "est-peca com-erro" : "est-peca";
      l.append(Object.assign(document.createElement("span"), { textContent: nomeDaPeca(p, x) }), Object.assign(document.createElement("small"), { textContent: textoDaPeca(x) }));
      const copia = x.copia;
      if (copia !== undefined) {
        const acoes = Object.assign(document.createElement("div"), { className: "est-acoes" });
        acoes.append(botao("Salvar STL", "est-stl", () => o.salvarStl(copia)), botao("Abrir no WJSlicer3D", "est-slicer", () => o.abrirNoSlicer(copia)));
        l.append(acoes);
      }
      item.append(l);
    }
    box.append(item);
    if (p.motivo) box.append(texto("prop-aviso est-aviso", `⚠ ${p.motivo}`));
  }
  for (const [a, nomes] of avisosJuntos(r?.partes ?? [])) box.append(texto("prop-aviso est-aviso", `⚠ ${nomes.join(", ")}: ${a}`));
  return box;
}

export function esquemaEstrutura(f: F, o: OpcoesEstrutura): Esquema<F> {
  const info = (t: string, vis?: (x: F) => boolean): C => ({ t: "info", texto: () => t, vis });
  const outroTipo = f.tipoEstrutura !== "casca" || f.partes.some((p) => p.tipoEstrutura && p.tipoEstrutura !== "casca");
  // impressora de arquivo antigo que não existe mais: aparece na lista, senão o campo ficaria em branco
  const maquinas = MAQUINAS.map((m): [string, string] => [m.id, `${m.modelo} (${m.mesa.join(" × ")} × ${m.alturaMax} mm)`]);
  if (!MAQUINAS.some((m) => m.id === f.impressora)) maquinas.unshift([f.impressora, `${f.impressora || "Nenhuma"} (desconhecida)`]);
  return { titulo: "Estrutura", caixas: [
    { titulo: "Disposição", campos: [
      info(o.aeronave ? `${NOMES_TIPO.casca} de ${o.aeronave}, para imprimir em 3D: parede fina, nervuras cruzadas e peças que cabem na impressora.`
        : "A Aeronave desta estrutura não existe mais."),
      ...(outroTipo ? [
        info(`O arquivo pede ${NOMES_TIPO[f.tipoEstrutura]}. Por enquanto só a casca com reforço é gerada.`),
        { t: "elemento", criar: (x, ctx) => botao("Usar a casca com reforço", "largo est-largo destaque", () => {
          x.tipoEstrutura = "casca";
          for (const p of x.partes) delete p.tipoEstrutura;
          ctx.aoMudar(true);
        }) } as C,
      ] : []),
      { t: "sel", rot: "Impressora", cam: "impressora", opcoes: maquinas },
      { t: "sel", rot: "Parede", cam: "paredes", valor: (x) => String(x.paredes), aoMudar: (x, v) => { x.paredes = Number(v) as F["paredes"]; },
        opcoes: (x) => [1, 2, 3].map((n): [string, string] => [String(n), `${n} ${n === 1 ? "filete" : "filetes"} (${mm(n * x.filete)})`]) },
    ] },
    { titulo: "Mais opções", campos: [
      { t: "num", rot: "Largura do filete", cam: "filete", un: "mm", min: 0.2, max: 1.2, passo: 0.01 },
      { t: "num", rot: "Folga do encaixe (por lado)", cam: "folga", un: "mm", min: 0, max: 1, passo: 0.05 },
      info("A folga é da luva que une as peças. Imprima a peça de teste antes de fixar o valor."),
    ] },
    { titulo: "Gerar", campos: [
      { t: "elemento", criar: (x) => blocoGerar(x, o) },
      info(AVISO_ESTRUTURA),
    ] },
    { titulo: "Partes", campos: [
      { t: "elemento", criar: () => blocoPartes(o) },
      info("O STL sai em pé, com a base na mesa, como deve ser impresso. Exportar, massa e Estimar impressão 3D do menu levam só a forma externa. A malha não vai no arquivo: ao reabrir, gere de novo."),
    ] },
  ] };
}
