// Atalhos de teclado do WJCAD no perfil Computador (decisão do Johann, 03/12/2026): os mesmos do CAD de
// referência (docs/funcional/comparacao-comandos.md), só em `body.disp-computador`; tablet e celular não mudam.
// Módulo puro (sem DOM): a tabela, a leitura da combinação de teclas e as consultas. A ligação com os
// comandos fica em `src/main.ts`. Em conflito com uma tecla nossa vale a da referência (lista em SUBSTITUIDOS).

export type ContextoAtalho = "peca" | "esboco";

/** O que o atalho faz: um comando da faixa (id de `src/comandos.ts` na aba indicada) ou uma ação própria. */
export type AcaoAtalho =
  | { comando: string; aba: "features" | "sketch" | "chapa" | "avaliar" }
  | { acao: "aparencia" | "opcoes" | "vistaAnterior" | "arvore" | "zoomArea" | "seletorVistas" | "barraAtalhos" }
  /** Relação do esboço aplicada à seleção (nome como em `relacoesPossiveis` do editor). */
  | { relacao: "Horizontal" | "Vertical" | "Paralelo" | "Coincidente" };

export interface Atalho {
  /** Combinação normalizada: modificadores em ordem Ctrl, Alt, Shift e a tecla (`Ctrl+Shift+Z`, `F9`, `L`). */
  teclas: string;
  /** Onde vale: só na Peça 3D, só dentro do esboço, ou nos dois. */
  contexto: ContextoAtalho | "ambos";
  /** Texto da lista "Atalhos de teclado" (português, sem nome de terceiros). */
  rotulo: string;
  /** Ausente = atalho nosso que já existia (extra, sem conflito): só aparece na lista, o tratamento é o antigo. */
  faz?: AcaoAtalho;
}

const cmd = (comando: string, aba: "features" | "sketch" | "chapa" | "avaliar"): AcaoAtalho => ({ comando, aba });

/** Atalhos do CAD de referência (ativos no computador) + extras nossos sem conflito (só listados). */
export const ATALHOS: readonly Atalho[] = [
  // ---- Peça e esboço (valem nos dois) ----
  { teclas: "Ctrl+E", contexto: "ambos", rotulo: "Extrusão", faz: cmd("extrusao", "features") },
  { teclas: "Shift+E", contexto: "ambos", rotulo: "Corte extrudado", faz: cmd("corte", "features") },
  { teclas: "Alt+L", contexto: "peca", rotulo: "Padrão linear", faz: cmd("padrao-linear", "features") },
  { teclas: "Alt+M", contexto: "peca", rotulo: "Espelhar (recurso)", faz: cmd("espelhar", "features") },
  { teclas: "Ctrl+Alt+S", contexto: "ambos", rotulo: "Esboço (abrir/sair)", faz: cmd("esboco", "sketch") },
  { teclas: "B", contexto: "ambos", rotulo: "Flange base (chapa)", faz: cmd("flange-base", "chapa") },
  { teclas: "E", contexto: "ambos", rotulo: "Flange de aresta (chapa)", faz: cmd("flange-aresta", "chapa") },
  { teclas: "Ctrl+D", contexto: "ambos", rotulo: "Medir", faz: cmd("medir", "avaliar") },
  { teclas: "Shift+M", contexto: "ambos", rotulo: "Propriedades de massa", faz: cmd("massa", "avaliar") },
  { teclas: "Alt+A", contexto: "peca", rotulo: "Aparência (cor)", faz: { acao: "aparencia" } },
  { teclas: "U", contexto: "ambos", rotulo: "Opções (⚙ Configurações)", faz: { acao: "opcoes" } },
  { teclas: "Ctrl+Shift+Z", contexto: "ambos", rotulo: "Vista anterior", faz: { acao: "vistaAnterior" } },
  { teclas: "Ctrl+Espaço", contexto: "ambos", rotulo: "Seletor de vista (Orientação)", faz: { acao: "seletorVistas" } },
  { teclas: "Z", contexto: "ambos", rotulo: "Zoom por área", faz: { acao: "zoomArea" } },
  { teclas: "F9", contexto: "ambos", rotulo: "Recolher/mostrar a árvore", faz: { acao: "arvore" } },
  { teclas: "S", contexto: "ambos", rotulo: "Barra de atalhos no cursor", faz: { acao: "barraAtalhos" } },
  // ---- esboço ----
  { teclas: "L", contexto: "esboco", rotulo: "Linha", faz: cmd("linha:normal", "sketch") },
  { teclas: "R", contexto: "esboco", rotulo: "Retângulo de canto", faz: cmd("retangulo:canto", "sketch") },
  { teclas: "C", contexto: "esboco", rotulo: "Círculo", faz: cmd("circulo:centro", "sketch") },
  { teclas: "K", contexto: "esboco", rotulo: "Spline", faz: cmd("spline", "sketch") },
  { teclas: "Shift+O", contexto: "esboco", rotulo: "Offset", faz: cmd("offset", "sketch") },
  { teclas: "J", contexto: "esboco", rotulo: "Converter entidades", faz: cmd("converter", "sketch") },
  { teclas: "T", contexto: "esboco", rotulo: "Aparar", faz: cmd("aparar", "sketch") },
  { teclas: "X", contexto: "esboco", rotulo: "Estender", faz: cmd("estender", "sketch") },
  { teclas: "D", contexto: "esboco", rotulo: "Cota inteligente", faz: cmd("cota", "sketch") },
  { teclas: "Alt+M", contexto: "esboco", rotulo: "Espelhar entidades", faz: cmd("espelhar", "sketch") },
  { teclas: "Alt+H", contexto: "esboco", rotulo: "Relação Horizontal", faz: { relacao: "Horizontal" } },
  { teclas: "Alt+V", contexto: "esboco", rotulo: "Relação Vertical", faz: { relacao: "Vertical" } },
  { teclas: "Alt+P", contexto: "esboco", rotulo: "Relação Paralela", faz: { relacao: "Paralelo" } },
  { teclas: "Ctrl+Alt+C", contexto: "esboco", rotulo: "Relação Coincidente", faz: { relacao: "Coincidente" } },
  // ---- extras nossos que já existiam e não conflitam (tratamento antigo) ----
  { teclas: "Ctrl+1…8", contexto: "ambos", rotulo: "Vistas padrão (Ctrl+8 = Normal a)" },
  { teclas: "Espaço", contexto: "ambos", rotulo: "Orientação da vista" },
  { teclas: "F", contexto: "ambos", rotulo: "Ampliar para caber" },
  { teclas: "1", contexto: "peca", rotulo: "Escala real 1:1 na vista 3D" },
  { teclas: "Ctrl+B", contexto: "ambos", rotulo: "Reconstruir" },
  { teclas: "Ctrl+Q", contexto: "ambos", rotulo: "Forçar reconstrução" },
  { teclas: "Ctrl+Z", contexto: "ambos", rotulo: "Desfazer" },
  { teclas: "Ctrl+Y", contexto: "ambos", rotulo: "Refazer" },
  { teclas: "Ctrl+S", contexto: "ambos", rotulo: "Salvar" },
  { teclas: "Ctrl+A", contexto: "esboco", rotulo: "Selecionar tudo" },
  { teclas: "F5", contexto: "peca", rotulo: "Filtro de seleção liga/desliga" },
  { teclas: "X · V", contexto: "peca", rotulo: "Filtro de seleção: só faces · só vértices" },
  { teclas: "A · P · M · V", contexto: "esboco", rotulo: "Arco · Polígono · Espelhar · Selecionar" },
  { teclas: "Enter · Esc", contexto: "ambos", rotulo: "OK · Cancelar no comando" },
  { teclas: "Delete", contexto: "ambos", rotulo: "Excluir a seleção" },
];

/**
 * Teclas nossas que o CAD de referência usa para outra coisa; no computador ficam sem a função antiga.
 * `avisa` = o que dizer quando a tecla é apertada (a função de referência ainda não existe no WJCAD).
 */
export const SUBSTITUIDOS: readonly { teclas: string; contexto: ContextoAtalho | "ambos"; avisa: string }[] = [
  { teclas: "O", contexto: "esboco", avisa: "O (cota ordenada) ainda não existe no WJCAD; o Offset agora é Shift+O." },
];

/** Combinação de teclas de um evento, no formato da tabela (`Ctrl+Alt+S`, `Shift+E`, `F9`, `Ctrl+Espaço`). */
export function combinacao(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): string {
  let tecla = e.key === " " ? "Espaço" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (["Control", "Shift", "Alt", "Meta"].includes(tecla)) return "";
  // com Alt o navegador pode devolver o caractere composto (Alt+L → "¬"): a tabela usa a letra da tecla física
  const fis = (e as { code?: string }).code;
  if (e.altKey && fis && /^Key[A-Z]$/.test(fis)) tecla = fis.slice(3);
  const mod = [e.ctrlKey || e.metaKey ? "Ctrl" : "", e.altKey ? "Alt" : "", e.shiftKey && (tecla.length > 1 || e.ctrlKey || e.metaKey || e.altKey || /^[A-Z]$/.test(tecla)) ? "Shift" : ""];
  return [...mod.filter(Boolean), tecla].join("+");
}

const vale = (a: { contexto: ContextoAtalho | "ambos" }, ctx: ContextoAtalho) => a.contexto === "ambos" || a.contexto === ctx;

/** Atalho ativo (com ação) da combinação no contexto, ou `undefined`. */
export function acharAtalho(ctx: ContextoAtalho, teclas: string): (Atalho & { faz: AcaoAtalho }) | undefined {
  return ATALHOS.find((a): a is Atalho & { faz: AcaoAtalho } => !!a.faz && a.teclas === teclas && vale(a, ctx));
}

/** Tecla nossa que perdeu a função antiga para a de referência (ou `undefined`). */
export function acharSubstituido(ctx: ContextoAtalho, teclas: string) {
  return SUBSTITUIDOS.find((s) => s.teclas === teclas && vale(s, ctx));
}

/** Teclas de um comando da faixa (para a dica do botão), no contexto da Peça ou do esboço. */
export function teclasDoComando(aba: string, comando: string): string | undefined {
  return ATALHOS.find((a) => a.faz && "comando" in a.faz && a.faz.aba === aba && a.faz.comando === comando)?.teclas;
}

/** Teclas de uma ação própria (aparência, árvore…). */
export function teclasDaAcao(acao: string): string | undefined {
  return ATALHOS.find((a) => a.faz && "acao" in a.faz && a.faz.acao === acao)?.teclas;
}

/** Combinações repetidas em contextos que se sobrepõem (a conferência do teste deve achar zero). */
export function conflitos(): string[] {
  const out: string[] = [];
  const ativos = ATALHOS.filter((a) => a.faz);
  for (let i = 0; i < ativos.length; i++) {
    for (let j = i + 1; j < ativos.length; j++) {
      const a = ativos[i], b = ativos[j];
      if (a.teclas !== b.teclas) continue;
      const cruzam = a.contexto === "ambos" || b.contexto === "ambos" || a.contexto === b.contexto;
      if (cruzam) out.push(`${a.teclas}: ${a.rotulo} × ${b.rotulo}`);
    }
  }
  return out;
}

/** Linhas da janela "Atalhos de teclado" do perfil Computador, em dois grupos (Peça e Esboço). */
export function listaParaJanela(): { grupo: string; linhas: [string, string][] }[] {
  const grupo = (titulo: string, ctx: ContextoAtalho) => ({
    grupo: titulo,
    linhas: ATALHOS.filter((a) => vale(a, ctx)).map((a): [string, string] => [a.teclas, a.rotulo]),
  });
  return [grupo("Peça e montagem do WJCAD", "peca"), grupo("Dentro do esboço", "esboco")];
}
