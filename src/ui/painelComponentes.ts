// Tela da base de componentes de aeromodelo (docs/global/componentes-aeromodelo.md §4, fatia B6): escolher a categoria,
// buscar, filtrar, comparar, ver a ficha e editar ficha própria. Módulo isolado: não conhece o app, o documento nem o
// kernel. Quem liga (B7a) faz:
//
//   const p = abrirComponentes(hospedeiro, { fichas, gravarFichas, usados, aoPor, aoFechar });
//   p.redesenhar();  // depois de desfazer ou de trocar o documento
//
// O painel nunca grava nada sozinho: as fichas próprias entram e saem por `fichas`/`gravarFichas`. Valor ausente aparece
// como "sem dado" e "não se aplica" como tal: nenhum dos dois vira número. Todo texto de ficha entra por `textContent`.

import { conferirRegistro, fazerId, buscar, carregarCategoria, extremosDe, montarIndice, numeros, opcoesDe, type Consulta, type ItemDoIndice } from "../componentes/base";
import { CAMPOS, CATEGORIAS, faltaPara, valoresDe } from "../componentes/campos";
import type { Campo, Categoria, Condicao, Fonte, Furo, Registro, TipoDado, Valor } from "../componentes/tipos";
import { converter, lerMedida, numeroBR, textoMedida } from "../componentes/unidades";
import { ligarCalculadora } from "../comum/calculadora";
import { coordenadas, duplicar, furoVazio, furosDaFicha, hornDuplo, lerFuros, ONDE_MEDIR, previaDaFicha, projetar, rascunhoDeFuros, temEditorDeFuros, USOS, VISTAS, type LinhaFuro, type RascunhoFuros, type Uso, type Vista as VistaDaPrevia } from "./furosComponentes";
import "./painelComponentes.css";

/** Ficha do dono ("Medir o meu" ou "Copiar e editar"): vive no arquivo da aeronave. */
export interface FichaPropria extends Registro {
  origem: "propria";
  copiadaDe?: string;
}

export interface OpcoesComponentes {
  /** padrão: os JSON de `src/componentes/dados/` */
  carregar?(categoria: Categoria): Promise<Registro[]>;
  fichas?(): FichaPropria[];
  /** recebe a lista inteira, já com a mudança */
  gravarFichas?(fichas: FichaPropria[]): void;
  /** ids postos no arquivo: aparecem primeiro na lista */
  usados?(): readonly string[];
  /** sem isto não há botão "Pôr" (a ligação é a B7a) */
  aoPor?(registro: Registro): void;
  aoFechar?(): void;
}

export interface PainelComponentes {
  redesenhar(): void;
  fechar(): void;
}

// ---------------------------------------------------------------- tabelas da tela

/** No máximo quatro filtros à vista; o resto em "Mais filtros". "@x" = "funciona em x" (entre o mínimo e o máximo). */
const A_VISTA: Partial<Record<Categoria, string[]>> = {
  servo: ["massa", "torque", "largura", "@tensao"],
  motorEletrico: ["massa", "kv", "diametro", "potenciaMax"],
  esc: ["correnteContinua", "@celulas", "massa", "temBec"],
  bateria: ["celulas", "capacidade", "massa", "descargaC"],
  receptor: ["canais", "massa", "protocolo", "telemetria"],
  helice: ["diametro", "passo", "pas", "massa"],
  braco: ["comprimentoUtil", "estrias", "material", "tipo"],
  horn: ["alturaUtil", "massa", "material", "tipo"],
};

/** Três números que resumem a ficha na linha da lista. */
const RESUMO: Partial<Record<Categoria, string[]>> = {
  servo: ["massa", "torque", "largura"],
  motorEletrico: ["massa", "kv", "diametro"],
  esc: ["massa", "correnteContinua", "celulasMax"],
  bateria: ["massa", "celulas", "capacidade"],
  receptor: ["massa", "canais"],
  helice: ["diametro", "passo", "pas"],
  braco: ["massa", "comprimentoUtil", "estrias"],
  horn: ["massa", "alturaUtil"],
};

/** Unidade do aeromodelista para mostrar e filtrar; a da base aparece junto na ficha. */
const PREFERIDA: Record<string, string> = { "N·m": "kgf·cm", N: "gf" };

const ROTULO_VIRTUAL: Record<string, { rotulo: string; unidade: string; min: string; max: string }> = {
  "@tensao": { rotulo: "Funciona em", unidade: "V", min: "tensaoMin", max: "tensaoMax" },
  "@celulas": { rotulo: "Aceita bateria de", unidade: "células", min: "celulasMin", max: "celulasMax" },
};

const SELO: Record<TipoDado, string> = { catalogo: "Catálogo", medido: "Medido", ensaio: "Ensaio", simulacao: "Simulação", calculado: "Calculado", estimado: "Estimado" };
const ESPECIE: Record<Fonte["especie"], string> = { pagina: "Página", catalogo: "Catálogo", manual: "Manual", desenho: "Desenho", baseAberta: "Base aberta", medicao: "Medição" };
const ESTADO: Record<Registro["estado"], string> = { rascunho: "Rascunho", conferido: "Conferido", divergente: "Divergente" };
const GRUPOS: [Campo["grupo"], string][] = [["medidas", "Medidas"], ["fixacao", "Fixação"], ["eletrica", "Elétrica"], ["desempenho", "Desempenho"], ["material", "Material"], ["outros", "Outros"]];
const LIMITE_LISTA = 100;

const icone = (d: string) => `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const ICONE_CATEGORIA: Partial<Record<Categoria, string>> = {
  servo: icone(`<rect x="4" y="9" width="13" height="11" rx="1"/><path d="M2 12h2M17 12h2"/><circle cx="8" cy="6" r="1.5"/><path d="M8 7.5V9M9 5l9-2"/>`),
  motorEletrico: icone(`<rect x="7" y="6" width="12" height="12" rx="3"/><path d="M7 12H3M19 9h2M19 15h2M11 6v12M15 6v12"/>`),
  esc: icone(`<rect x="6" y="7" width="12" height="10" rx="1.5"/><path d="M2 9h4M2 12h4M2 15h4M18 10h4M18 14h4M9 10h6v4H9z"/>`),
  bateria: icone(`<rect x="3" y="8" width="16" height="9" rx="1.5"/><path d="M19 11h2v3h-2M7 12.5h3M14 12.5h3M15.5 11v3"/>`),
  receptor: icone(`<rect x="3" y="11" width="12" height="8" rx="1"/><path d="M6 11V7M15 15h3c3 0 3-4 3-8M6 7c-1-1-1-2 0-3"/>`),
  helice: icone(`<circle cx="12" cy="12" r="2"/><path d="M12 10C9 8 9 3 12 2c3 1 3 6 0 8zM12 14c3 2 3 7 0 8-3-1-3-6 0-8z"/>`),
  braco: icone(`<circle cx="7" cy="17" r="3.5"/><path d="M9.5 14.5L18 4.5a2 2 0 013 2.5L10.500 18"/><path d="M14 11.5h.01M17 8h.01"/>`),
  horn: icone(`<path d="M3 19h18v2H3zM8 19l3-15h3l2 15"/><circle cx="12.5" cy="7" r="1"/>`),
};

// ---------------------------------------------------------------- DOM

type Filho = Node | string | false | undefined | null;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === "class") el.className = v as string;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else if (k in el && k !== "list") (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  el.append(...filhos.filter((f): f is Node | string => typeof f === "string" || f instanceof Node));
  return el;
}

const botao = (rotulo: string, aoTocar: () => void, props: Record<string, unknown> = {}) => h("button", { type: "button", onclick: aoTocar, ...props }, rotulo);

const rotuloCategoria = (c: Categoria) => CATEGORIAS.find((x) => x.id === c)!;
const unidadeDaTela = (unidade: string) => PREFERIDA[unidade] ?? unidade;
const campoDe = (c: Categoria, k: string): Campo | undefined => CAMPOS[c][k];

/** "em 6 V · hélice 10×5". */
function textoCondicao(cond: Condicao | undefined): string {
  if (!cond) return "";
  const u: Record<string, string> = { tensao: "V", corrente: "A", rotacao: "RPM", velocidade: "m/s", temperatura: "°C", celulas: "células", tempo: "s" };
  return Object.keys(cond).sort().map((k) => {
    const v = cond[k as keyof Condicao]!;
    if (k === "helice") return `hélice ${v}`;
    if (k === "avanco") return `J ${numeroBR(v as number)}`;
    return `${k === "tempo" ? "por" : "em"} ${numeroBR(v as number)} ${u[k]}`;
  }).join(" · ");
}

const chaveCondicao = (cond: Condicao | undefined) => JSON.stringify(Object.keys(cond ?? {}).sort().map((k) => [k, cond![k as keyof Condicao]]));

function textoDoValor(v: unknown, c: Campo, aprox?: boolean): string {
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v !== "number") return String(v);
  return textoMedida(v, c.unidade, { em: unidadeDaTela(c.unidade), aprox });
}

/** O mesmo número na unidade da base, quando a tela mostra outra. */
const naBase = (v: unknown, c: Campo): string => (typeof v === "number" && unidadeDaTela(c.unidade) !== c.unidade ? textoMedida(v, c.unidade) : "");

// ---------------------------------------------------------------- edição de ficha própria

interface Linha { texto: string; tensao: string; helice: string; antes?: Valor<unknown>; inicial: string }
interface Rascunho {
  categoria: Categoria;
  /** ficha própria que está sendo editada; ausente = ficha nova */
  id?: string;
  base?: Registro;
  fabricante: string;
  modelo: string;
  codigo: string;
  como: string;
  linhas: Map<string, Linha[]>;
  /** só braço e horn */
  furos: RascunhoFuros;
  erros: string[];
}

const assinatura = (l: Linha) => `${l.texto.trim()}|${l.tensao.trim()}|${l.helice.trim()}`;

/** A edição pede o número na mesma unidade que a tela mostra (torque em kgf·cm, empuxo em gf). */
function linhaDe(c: Campo, v?: Valor<unknown>): Linha {
  const l: Linha = {
    texto: typeof v?.v === "number" ? numeroBR(converter(v.v, c.unidade, unidadeDaTela(c.unidade)), 7) : "",
    tensao: v?.cond?.tensao !== undefined ? numeroBR(v.cond.tensao, 7) : "",
    helice: v?.cond?.helice ?? "",
    antes: v,
    inicial: "",
  };
  l.inicial = assinatura(l);
  return l;
}

function novoRascunho(categoria: Categoria, base?: Registro, propria = false): Rascunho {
  const linhas = new Map<string, Linha[]>();
  for (const [k, c] of Object.entries(CAMPOS[categoria])) {
    if (c.valor) continue;
    const vs = base ? valoresDe(base, k) : [];
    linhas.set(k, vs.length ? vs.map((v) => linhaDe(c, v)) : [linhaDe(c)]);
  }
  return {
    categoria, base, id: propria ? base?.id : undefined,
    fabricante: base?.fabricante ?? "", modelo: base?.modelo ?? "", codigo: base?.codigo ?? "",
    como: "", linhas, furos: rascunhoDeFuros(base), erros: [],
  };
}

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const proximaFonte = (base?: Registro) => (base?.fontes.reduce((m, f) => Math.max(m, f.id), 0) ?? 0) + 1;

/** Medidas digitadas sobre as da ficha de origem. Valor não mexido mantém fonte e tipo; digitado vira "medido". */
function medidasDoRascunho(r: Rascunho): { p: Registro["p"]; digitado: boolean; erros: string[] } {
  const erros: string[] = [];
  const base = r.base;
  const idMedida = proximaFonte(base);
  const p: Registro["p"] = base ? { ...base.p } : {};
  let digitado = false;

  for (const [k, linhas] of r.linhas) {
    const c = CAMPOS[r.categoria][k];
    if (linhas.every((l) => assinatura(l) === l.inicial)) continue;
    const valores: Valor<number>[] = [];
    for (const l of linhas) {
      const texto = l.texto.trim();
      if (!texto) continue;
      if (assinatura(l) === l.inicial && l.antes) { valores.push(l.antes as Valor<number>); continue; }
      const tela = unidadeDaTela(c.unidade);
      const lido = lerMedida(texto, tela);
      if (lido === undefined) { erros.push(`${c.rotulo}: não dá para ler "${texto}"`); continue; }
      const v = converter(lido, tela, c.unidade);
      const comUnidade = /[^\d.,\s+\-−]/.test(texto);
      // o que foi digitado fica guardado quando a unidade não é a da base
      const orig = comUnidade ? texto : tela !== c.unidade ? `${texto} ${tela}` : undefined;
      const cond: Condicao = { ...l.antes?.cond };
      delete cond.tensao;
      delete cond.helice;
      if (l.tensao.trim()) {
        const t = lerMedida(l.tensao, "V");
        if (t === undefined) erros.push(`${c.rotulo}: não dá para ler a tensão "${l.tensao}"`);
        else cond.tensao = t;
      }
      if (l.helice.trim()) cond.helice = l.helice.trim();
      digitado = true;
      valores.push({ v, f: idMedida, t: "medido", ...(orig ? { orig } : {}), ...(Object.keys(cond).length ? { cond } : {}) });
    }
    if (valores.length === 0) delete p[k];
    else p[k] = valores.length === 1 ? valores[0] : valores;
  }
  return { p, digitado, erros };
}

const formaDe = (r: Rascunho) => r.base?.forma ?? "padrao";

function fichaDoRascunho(r: Rascunho): { ficha?: FichaPropria; erros: string[] } {
  const base = r.base;
  const fontes: Fonte[] = base ? base.fontes.map((f) => ({ ...f })) : [];
  const idMedida = proximaFonte(base);
  const medidas = medidasDoRascunho(r);
  const { p, erros } = medidas;
  let { digitado } = medidas;
  let furos: Valor<Furo[]> | undefined = base?.furos;
  if (temEditorDeFuros(r.categoria)) {
    const lidos = lerFuros(r.categoria, hornDuplo({ forma: formaDe(r), p }), r.furos);
    lidos.forEach((x, i) => { if (x.motivo) erros.push(`Furo ${i + 1}: ${x.motivo}`); });
    const lista = furosDaFicha(base, lidos, idMedida);
    furos = lista.furos;
    digitado ||= lista.digitado;
  }

  if (!r.modelo.trim()) erros.push("Falta o nome do modelo");
  if (digitado && !r.como.trim()) erros.push('Diga "como mediu" (paquímetro, balança, desenho…)');
  if (digitado) fontes.push({ id: idMedida, especie: "medicao", titulo: r.como.trim() || "-", data: hoje(), oficial: false });
  if (!base && !digitado) erros.push("Preencha pelo menos uma medida");

  const fabricante = r.fabricante.trim() || "Sem fabricante";
  const usadas = new Set<number>();
  const marcar = (x: { f: number; diverge?: { f: number }[] }) => { usadas.add(x.f); x.diverge?.forEach((d) => usadas.add(d.f)); };
  for (const x of Object.values(p)) if (x !== "na") (Array.isArray(x) ? x : [x]).forEach(marcar);
  if (furos) marcar(furos);

  const editando = r.id !== undefined;
  const revisao = editando ? base!.revisao + 1 : 1;
  const diverge = !!furos?.diverge || Object.values(p).some((x) => x !== "na" && (Array.isArray(x) ? x : [x]).some((v) => v.diverge));
  const ficha: FichaPropria = {
    id: r.id ?? fazerId(r.categoria, fabricante, r.modelo.trim() || "-", `p${Date.now().toString(36)}`),
    categoria: r.categoria,
    forma: formaDe(r),
    fabricante,
    modelo: r.modelo.trim(),
    ...(r.codigo.trim() ? { codigo: r.codigo.trim() } : {}),
    ...(base?.situacao ? { situacao: base.situacao } : {}),
    estado: diverge ? "divergente" : "rascunho",
    revisao,
    ...(editando ? { historico: [...(base!.historico ?? []), { revisao, data: hoje(), motivo: r.como.trim() || "Editada pelo dono" }] } : {}),
    fontes: fontes.filter((f) => usadas.has(f.id)),
    p,
    ...(furos ? { furos } : {}),
    origem: "propria",
    ...(editando ? ((base as FichaPropria).copiadaDe ? { copiadaDe: (base as FichaPropria).copiadaDe } : {}) : base ? { copiadaDe: base.id } : {}),
  };
  if (!erros.length) for (const problema of conferirRegistro(ficha)) if (problema.nivel === "erro") erros.push(problema.texto);
  return erros.length ? { erros } : { ficha, erros };
}

// ---------------------------------------------------------------- painel

type Vista = "categorias" | "lista" | "ficha" | "comparar" | "editar";
interface Faixa { min: string; max: string; tensao: string }

export function abrirComponentes(hospedeiro: HTMLElement, op: OpcoesComponentes = {}): PainelComponentes {
  const carregar = op.carregar ?? carregarCategoria;
  let locais: FichaPropria[] = [];
  const fichas = (): FichaPropria[] => op.fichas?.() ?? locais;
  const gravar = (lista: FichaPropria[]) => { locais = lista; op.gravarFichas?.(lista); };
  const desfazer: FichaPropria[][] = [];

  let vista: Vista = "categorias";
  let categoria: Categoria | undefined;
  let base: Registro[] = [];
  let carga: "ok" | "carregando" | "falhou" = "ok";
  let pedido = 0;
  let escolhido: string | undefined;
  let comparar: string[] = [];
  let rascunho: Rascunho | undefined;
  let aberto: string | undefined;

  let texto = "";
  let faixas = new Map<string, Faixa>();
  let marcados = new Map<string, Set<string | boolean>>();
  let soProntos = false;
  let ordem = "";
  let maisAberto = false;
  let quantos = LIMITE_LISTA;
  let fazerResultados: (() => void) | undefined;
  /** redesenha os motivos dos furos e a prévia, sem perder o foco de quem digita */
  let aoDigitar: (() => void) | undefined;

  const raiz = h("section", { class: "comp", "aria-label": "Componentes" });
  hospedeiro.append(raiz);

  const perfil = () => (document.body.classList.contains("disp-celular") ? "celular" : document.body.classList.contains("disp-tablet") ? "tablet" : "computador");
  const maxColunas = () => ({ celular: 2, tablet: 3, computador: 4 })[perfil()];
  const registros = (): Registro[] => [...fichas().filter((f) => f.categoria === categoria), ...base];
  const achar = (id: string | undefined) => registros().find((r) => r.id === id);
  const propria = (r: Registro): r is FichaPropria => (r as FichaPropria).origem === "propria";

  function ir(v: Vista) {
    vista = v;
    aberto = undefined;
    desenhar();
  }

  function abrirCategoria(c: Categoria) {
    categoria = c;
    base = [];
    carga = "carregando";
    texto = ""; faixas = new Map(); marcados = new Map(); soProntos = false; ordem = ""; maisAberto = false; quantos = LIMITE_LISTA;
    comparar = [];
    escolhido = undefined;
    const meu = ++pedido;
    carregar(c).then(
      (r) => { if (meu === pedido) { base = r; carga = "ok"; desenhar(); } },
      () => { if (meu === pedido) { carga = "falhou"; desenhar(); } },
    );
    ir("lista");
  }

  // ------------------------------------------------ cabeçalho

  function cabecalho(): HTMLElement {
    const titulo = vista === "categorias" ? "Componentes" : vista === "comparar" ? "Comparar" : vista === "editar" ? (rascunho?.id ? "Editar ficha" : "Ficha própria") : rotuloCategoria(categoria!).plural;
    // no computador a lista fica ao lado: só se volta da categoria para as categorias
    const voltar =
      vista === "categorias" ? undefined
        : vista === "lista" || (perfil() === "computador" && vista === "ficha") ? () => { pedido++; ir("categorias"); }
          : vista === "editar" ? () => ir(escolhido ? "ficha" : "lista")
            : () => ir("lista");
    return h("header", { class: "comp-topo" },
      voltar && botao("‹", voltar, { class: "comp-voltar", title: "Voltar", "aria-label": "Voltar" }),
      h("h2", {}, titulo),
      botao("↶", () => {
        const antes = desfazer.pop();
        if (!antes) return;
        gravar(antes);
        rascunho = undefined;
        if (escolhido && !achar(escolhido)) escolhido = undefined;
        ir(categoria ? (escolhido ? "ficha" : "lista") : "categorias");
      }, { class: "comp-desfazer", title: "Desfazer", "aria-label": "Desfazer", disabled: desfazer.length === 0 }),
      vista === "editar" && botao("✓", salvar, { class: "pc-ok comp-ok", title: "Salvar", "aria-label": "Salvar" }),
      botao("✕", () => {
        if (vista === "editar") { rascunho = undefined; ir(escolhido ? "ficha" : "lista"); return; }
        fechar();
        op.aoFechar?.();
      }, { class: "pc-cancelar comp-fechar", title: vista === "editar" ? "Cancelar" : "Fechar", "aria-label": vista === "editar" ? "Cancelar" : "Fechar" }),
    );
  }

  // ------------------------------------------------ categorias

  function categorias(): HTMLElement {
    return h("div", { class: "comp-rolagem" },
      h("div", { class: "comp-categorias" }, ...CATEGORIAS.filter((c) => c.leva === 1).map((c) => {
        const b = botao("", () => abrirCategoria(c.id), { class: "comp-categoria" });
        b.innerHTML = ICONE_CATEGORIA[c.id] ?? "";
        b.append(h("span", {}, c.plural));
        return b;
      })),
    );
  }

  // ------------------------------------------------ filtros e lista

  function consulta(semFiltros = false): Consulta {
    const c = categoria!;
    const q: Consulta = { texto, faixas: [], listas: [], ...(soProntos ? { pronto: "forma" as const } : {}) };
    if (ordem) {
      const [campo, sentido] = ordem.split(":");
      q.ordem = { campo, decrescente: sentido === "-" };
    }
    if (semFiltros) return q;
    for (const [k, f] of faixas) {
      const virtual = ROTULO_VIRTUAL[k];
      if (virtual) {
        const x = lerMedida(f.min, virtual.unidade === "V" ? "V" : "");
        if (x !== undefined) q.faixas!.push({ campo: virtual.min, max: x }, { campo: virtual.max, min: x });
        continue;
      }
      const campo = campoDe(c, k)!;
      const ler = (t: string) => {
        const tela = unidadeDaTela(campo.unidade);
        const v = lerMedida(t, tela);
        return v === undefined ? undefined : converter(v, tela, campo.unidade);
      };
      // folga de arredondamento: 30 kgf·cm digitado tem de pegar quem foi guardado em N·m
      const min = ler(f.min);
      const max = ler(f.max);
      if (min === undefined && max === undefined) continue;
      const t = lerMedida(f.tensao, "V");
      q.faixas!.push({ campo: k, min: min === undefined ? undefined : min - Math.abs(min) * 1e-3, max: max === undefined ? undefined : max + Math.abs(max) * 1e-3, ...(t === undefined ? {} : { cond: { tensao: t } }) });
    }
    for (const [campo, valores] of marcados) if (valores.size) q.listas!.push({ campo, valores: [...valores] });
    return q;
  }

  /** Os que passam em tudo o que dá para conferir, mas não têm o dado de algum filtro. */
  function semOsDados(itens: ItemDoIndice[], q: Consulta, achados: Set<string>): Registro[] {
    return itens.filter((i) => {
      if (achados.has(i.registro.id)) return false;
      const r = i.registro;
      const faltaF = (q.faixas ?? []).filter((f) => !numeros(r, f.campo, f.cond).length);
      const faltaL = (q.listas ?? []).filter((l) => !valoresDe(r, l.campo).length);
      if (!faltaF.length && !faltaL.length) return false;
      return buscar([i], { ...q, faixas: q.faixas!.filter((f) => !faltaF.includes(f)), listas: q.listas!.filter((l) => !faltaL.includes(l)) }).registros.length === 1;
    }).map((i) => i.registro);
  }

  function entradaNumero(valor: string, rotulo: string, unidade: string, aoMudar: (t: string) => void): HTMLElement {
    const inp = h("input", { type: "text", inputMode: "decimal", value: valor, placeholder: rotulo, "aria-label": rotulo, autocomplete: "off", oninput: () => aoMudar(inp.value), onchange: () => aoMudar(inp.value) });
    const caixa = h("span", { class: "comp-entrada" }, inp);
    ligarCalculadora(inp, { titulo: rotulo, unidade, depoisDe: inp });
    return caixa;
  }

  function filtro(k: string, todos: Registro[]): HTMLElement | undefined {
    const c = categoria!;
    const atualizar = () => { quantos = LIMITE_LISTA; fazerResultados?.(); };
    const faixa = (): Faixa => {
      let f = faixas.get(k);
      if (!f) faixas.set(k, (f = { min: "", max: "", tensao: "" }));
      return f;
    };
    const virtual = ROTULO_VIRTUAL[k];
    if (virtual) {
      return h("fieldset", { class: "comp-filtro", "data-filtro": k },
        h("legend", {}, `${virtual.rotulo} (${virtual.unidade})`),
        entradaNumero(faixas.get(k)?.min ?? "", virtual.rotulo, virtual.unidade, (t) => { faixa().min = t; atualizar(); }),
      );
    }
    const campo = campoDe(c, k);
    if (!campo) return;
    if (campo.filtro === "lista" || campo.valor) {
      const opcoes = opcoesDe(todos, k);
      const lista = opcoes.length ? opcoes.map((o) => {
        const sel = marcados.get(k)?.has(o.valor) ?? false;
        const b = botao(`${typeof o.valor === "boolean" ? (o.valor ? "sim" : "não") : o.valor} (${o.quantos})`, () => {
          const s = marcados.get(k) ?? new Set<string | boolean>();
          if (s.has(o.valor)) s.delete(o.valor); else s.add(o.valor);
          marcados.set(k, s);
          b.setAttribute("aria-pressed", String(s.has(o.valor)));
          atualizar();
        }, { class: "comp-ficha-filtro", "aria-pressed": String(sel) });
        return b;
      }) : [h("span", { class: "comp-nada" }, "nenhuma ficha informa")];
      return h("fieldset", { class: "comp-filtro", "data-filtro": k }, h("legend", {}, campo.rotulo), ...lista);
    }
    const tela = unidadeDaTela(campo.unidade);
    const ext = extremosDe(todos, k);
    const dica = (i: 0 | 1) => (ext ? numeroBR(converter(ext[i], campo.unidade, tela), 3) : "");
    const tensoes = campo.condicao?.includes("tensao") ? [...new Set(todos.flatMap((r) => numeros(r, k).map((v) => v.cond?.tensao)).filter((t): t is number => t !== undefined))].sort((a, b) => a - b) : [];
    const sel = tensoes.length
      ? h("select", { "aria-label": `${campo.rotulo}: tensão`, onchange: (e: Event) => { faixa().tensao = (e.target as HTMLSelectElement).value; atualizar(); } },
          h("option", { value: "" }, "qualquer V"), ...tensoes.map((t) => h("option", { value: numeroBR(t, 6) }, `em ${numeroBR(t)} V`)))
      : undefined;
    if (sel) sel.value = faixas.get(k)?.tensao ?? "";
    return h("fieldset", { class: "comp-filtro", "data-filtro": k },
      h("legend", {}, campo.unidade ? `${campo.rotulo} (${tela})` : campo.rotulo),
      entradaNumero(faixas.get(k)?.min ?? "", ext ? `mín. ${dica(0)}` : "mín.", tela, (t) => { faixa().min = t; atualizar(); }),
      entradaNumero(faixas.get(k)?.max ?? "", ext ? `máx. ${dica(1)}` : "máx.", tela, (t) => { faixa().max = t; atualizar(); }),
      sel,
    );
  }

  function itemDaLista(r: Registro, usado: boolean): HTMLElement {
    const c = categoria!;
    const resumo = (RESUMO[c] ?? []).map((k) => {
      const campo = CAMPOS[c][k];
      const vs = valoresDe(r, k);
      const rot = campo.rotulo.replace(/^Número de /, "");
      if (r.p[k] === "na") return `${rot}: não se aplica`;
      if (!vs.length) return `${rot}: sem dado`;
      return `${rot}: ${textoDoValor(vs[0].v, campo, vs[0].aprox)}${vs[0].cond ? ` ${textoCondicao(vs[0].cond)}` : ""}${vs.length > 1 ? ` (+${vs.length - 1})` : ""}`;
    });
    const noComparar = comparar.includes(r.id);
    return h("li", { class: `comp-item${r.id === escolhido ? " atual" : ""}`, "data-id": r.id },
      h("button", { type: "button", class: "comp-abrir", onclick: () => { escolhido = r.id; ir("ficha"); } },
        h("span", { class: "comp-nome" }, `${r.fabricante} ${r.modelo}`),
        h("span", { class: "comp-marcas" },
          usado && h("em", {}, "No arquivo"),
          propria(r) && h("em", {}, "Própria"),
          r.estado !== "conferido" && h("em", { class: r.estado }, ESTADO[r.estado])),
        h("span", { class: "comp-resumo" }, resumo.join(" · ")),
      ),
      botao(noComparar ? "✓ Comparando" : "Comparar", () => {
        if (noComparar) comparar = comparar.filter((i) => i !== r.id);
        else if (comparar.length < maxColunas()) comparar.push(r.id);
        fazerResultados?.();
      }, { class: "comp-marcar", "aria-pressed": String(noComparar), disabled: !noComparar && comparar.length >= maxColunas() }),
    );
  }

  function lista(): HTMLElement {
    const c = categoria!;
    const todos = registros();
    const visiveis = A_VISTA[c] ?? [];
    const demais = Object.entries(CAMPOS[c]).filter(([k, campo]) => campo.filtro && !visiveis.includes(k)).map(([k]) => k);
    const ordens = Object.entries(CAMPOS[c]).filter(([, campo]) => campo.filtro === "faixa" && !campo.valor);

    const busca = h("input", { type: "search", class: "comp-busca", value: texto, placeholder: "Fabricante, modelo ou código", "aria-label": "Buscar", autocomplete: "off", oninput: () => { texto = busca.value; quantos = LIMITE_LISTA; fazerResultados?.(); } });
    const selOrdem = h("select", { "aria-label": "Ordem", onchange: () => { ordem = selOrdem.value; fazerResultados?.(); } },
      h("option", { value: "" }, "Ordem: nome"),
      ...ordens.flatMap(([k, campo]) => [h("option", { value: `${k}:+` }, `${campo.rotulo}: menor primeiro`), h("option", { value: `${k}:-` }, `${campo.rotulo}: maior primeiro`)]));
    selOrdem.value = ordem;

    const resultados = h("div", { class: "comp-resultados" });
    const rodape = h("div", { class: "comp-rodape" });
    fazerResultados = () => {
      const usados = new Set(op.usados?.() ?? []);
      const indice = montarIndice(todos);
      const q = consulta();
      const achados = buscar(indice, q).registros;
      // os usados no arquivo vêm primeiro, sem mexer na ordem dentro de cada grupo
      const emOrdem = [...achados.filter((r) => usados.has(r.id)), ...achados.filter((r) => !usados.has(r.id))];
      const falta = semOsDados(indice, q, new Set(achados.map((r) => r.id)));
      const filhos: Filho[] = [];
      if (carga === "carregando") filhos.push(h("p", { class: "comp-nada" }, "Carregando…"));
      else if (carga === "falhou") filhos.push(h("p", { class: "comp-nada" }, "Não consegui ler a base. "), botao("Tentar de novo", () => abrirCategoria(c)));
      else if (!todos.length) filhos.push(h("p", { class: "comp-nada" }, "Ainda não há fichas nesta categoria. Meça o seu e monte a ficha."));
      else if (!emOrdem.length && !falta.length) filhos.push(h("p", { class: "comp-nada" }, "Nenhuma ficha passa na busca e nos filtros."));
      else filhos.push(h("p", { class: "comp-conta" }, `${emOrdem.length} de ${todos.length}`));
      filhos.push(h("ul", { class: "comp-lista" }, ...emOrdem.slice(0, quantos).map((r) => itemDaLista(r, usados.has(r.id)))));
      if (emOrdem.length > quantos) filhos.push(botao(`Mostrar mais (${emOrdem.length - quantos})`, () => { quantos += LIMITE_LISTA; fazerResultados?.(); }));
      if (falta.length) filhos.push(h("details", { class: "comp-sem" }, h("summary", {}, `Sem este dado (${falta.length})`), h("ul", { class: "comp-lista" }, ...falta.slice(0, quantos).map((r) => itemDaLista(r, usados.has(r.id))))));
      resultados.replaceChildren(...filhos.filter((f): f is Node => f instanceof Node));
      comparar = comparar.filter((id) => todos.some((r) => r.id === id));
      rodape.replaceChildren(...(comparar.length ? [
        h("span", {}, `${comparar.length} de ${maxColunas()} marcadas`),
        botao("Limpar", () => { comparar = []; fazerResultados?.(); }),
        botao("Ver comparação", () => ir("comparar"), { class: "destaque comp-ver", disabled: comparar.length < 2 }),
      ] : []));
    };
    fazerResultados();

    const mais = h("details", { class: "comp-mais", open: maisAberto, ontoggle: () => { maisAberto = mais.open; } },
      h("summary", {}, "Mais filtros"),
      h("div", { class: "comp-filtros" },
        ...demais.map((k) => filtro(k, todos)).filter((x): x is HTMLElement => !!x),
        h("label", { class: "comp-check" }, h("input", { type: "checkbox", checked: soProntos, onchange: (e: Event) => { soProntos = (e.target as HTMLInputElement).checked; fazerResultados?.(); } }), "Só com medidas para desenhar")),
    );

    return h("div", { class: "comp-coluna comp-col-lista" },
      h("div", { class: "comp-rolagem" },
        busca,
        h("div", { class: "comp-acoes" }, botao("+ Medir o meu", () => { rascunho = novoRascunho(c); escolhido = undefined; ir("editar"); }, { class: "comp-nova" }), selOrdem),
        h("div", { class: "comp-filtros" }, ...visiveis.map((k) => filtro(k, todos)).filter((x): x is HTMLElement => !!x)),
        mais,
        resultados,
      ),
      rodape,
    );
  }

  // ------------------------------------------------ ficha

  function detalheDoValor(r: Registro, v: Valor<unknown>, c: Campo): HTMLElement {
    const fonte = r.fontes.find((f) => f.id === v.f);
    const linhaFonte = (f: Fonte | undefined) => (f ? `${ESPECIE[f.especie]}${f.oficial ? " oficial" : ""}: ${f.titulo} · lido em ${f.data.split("-").reverse().join("/")}` : "fonte não encontrada");
    const link = (f: Fonte | undefined) => (f?.url && /^https?:\/\//.test(f.url) ? h("a", { href: f.url, target: "_blank", rel: "noopener noreferrer" }, f.url) : undefined);
    return h("div", { class: "comp-detalhe" },
      h("p", {}, linhaFonte(fonte)),
      fonte?.licenca && h("p", {}, `Licença: ${fonte.licenca}`),
      v.orig && h("p", {}, `Texto original: “${v.orig}”`),
      naBase(v.v, c) && h("p", {}, `Na base: ${naBase(v.v, c)}`),
      v.nota && h("p", {}, v.nota),
      link(fonte),
      ...(v.diverge ?? []).map((d) => {
        const f = r.fontes.find((x) => x.id === d.f);
        return h("div", { class: "comp-diverge" }, h("p", {}, `Outra fonte diz ${textoDoValor(d.v, c)}`), h("p", {}, linhaFonte(f)), link(f));
      }),
    );
  }

  function linhaDoValor(r: Registro, chave: string, rotulo: string, v: Valor<unknown>, c: Campo, i: number): HTMLElement {
    const id = `${chave}:${i}`;
    const b = h("button", { type: "button", class: "comp-valor", "aria-expanded": String(aberto === id), "data-campo": chave },
      h("span", { class: "comp-rotulo" }, rotulo, v.cond ? h("small", {}, textoCondicao(v.cond)) : undefined),
      h("span", { class: "comp-numero" }, textoDoValor(v.v, c, v.aprox), v.diverge ? h("small", { class: "comp-alerta" }, "fontes discordam") : undefined),
      h("span", { class: `comp-selo ${v.t}` }, SELO[v.t]),
    );
    const caixa = h("div", { class: "comp-linha" }, b);
    b.addEventListener("click", () => {
      const fechando = caixa.querySelector(".comp-detalhe");
      if (fechando) fechando.remove(); else caixa.append(detalheDoValor(r, v, c));
      aberto = fechando ? undefined : id;
      b.setAttribute("aria-expanded", String(!fechando));
    });
    return caixa;
  }

  const linhaVazia = (chave: string, rotulo: string, situacao: string) =>
    h("div", { class: "comp-linha comp-ausente", "data-campo": chave }, h("span", { class: "comp-rotulo" }, rotulo), h("span", { class: "comp-numero" }, situacao));

  function ficha(): HTMLElement {
    const r = achar(escolhido);
    if (!r) return h("div", { class: "comp-coluna comp-col-ficha" }, h("p", { class: "comp-nada" }, "Toque numa ficha para ver os dados."));
    const c = r.categoria;
    const semDado: HTMLElement[] = [];
    const grupos = GRUPOS.map(([grupo, titulo]) => {
      const linhas: HTMLElement[] = [];
      for (const [k, campo] of Object.entries(CAMPOS[c])) {
        if (campo.grupo !== grupo) continue;
        const vs = valoresDe(r, k);
        if (vs.length) vs.forEach((v, i) => linhas.push(linhaDoValor(r, k, campo.rotulo, v, campo, i)));
        else if (r.p[k] === "na") linhas.push(linhaVazia(k, campo.rotulo, "não se aplica"));
        // o que manda na forma e no apoio aparece faltando no lugar; o resto vai para o fim, recolhido
        else if (campo.exige) linhas.push(linhaVazia(k, campo.rotulo, "sem dado"));
        else semDado.push(linhaVazia(k, campo.rotulo, "sem dado"));
      }
      return linhas.length ? h("section", {}, h("h4", {}, titulo), ...linhas) : undefined;
    });
    const furos = r.furos;
    const falta = faltaPara(r, "forma");
    const origem = propria(r) && r.copiadaDe ? base.find((x) => x.id === r.copiadaDe) : undefined;
    return h("div", { class: "comp-coluna comp-col-ficha" },
      h("div", { class: "comp-rolagem" },
        h("h3", {}, `${r.fabricante} ${r.modelo}`),
        h("p", { class: "comp-sub" }, [
          rotuloCategoria(c).rotulo, r.codigo && `código ${r.codigo}`, ESTADO[r.estado], `revisão ${r.revisao}`,
          r.situacao === "foraDeLinha" && "fora de linha", propria(r) && "ficha própria",
          propria(r) && r.copiadaDe && `copiada de ${origem ? `${origem.fabricante} ${origem.modelo}` : r.copiadaDe}`,
        ].filter(Boolean).join(" · ")),
        falta.length > 0 && h("p", { class: "comp-aviso" }, `Falta para desenhar: ${falta.join(", ")}.`),
        h("div", { class: "comp-acoes" },
          op.aoPor && botao("Pôr na aeronave", () => op.aoPor!(r), { class: "destaque" }),
          propria(r)
            ? botao("Editar", () => { rascunho = novoRascunho(c, r, true); ir("editar"); }, { class: "comp-editar" })
            : botao("Copiar e editar", () => { rascunho = novoRascunho(c, r); ir("editar"); }, { class: "comp-editar" }),
          botao(comparar.includes(r.id) ? "✓ Comparando" : "Comparar", () => {
            comparar = comparar.includes(r.id) ? comparar.filter((i) => i !== r.id) : comparar.length < maxColunas() ? [...comparar, r.id] : comparar;
            desenhar();
          }, { "aria-pressed": String(comparar.includes(r.id)), disabled: !comparar.includes(r.id) && comparar.length >= maxColunas() }),
          propria(r) && botao("Excluir", () => {
            desfazer.push(fichas());
            gravar(fichas().filter((f) => f.id !== r.id));
            comparar = comparar.filter((i) => i !== r.id);
            escolhido = undefined;
            ir("lista");
          }, { class: "perigo comp-excluir" }),
        ),
        h("p", { class: "comp-dica" }, "Toque num valor para ver a fonte."),
        ...grupos.filter((x): x is HTMLElement => !!x),
        furos && h("section", {}, h("h4", {}, "Furos"),
          linhaDoValor(r, "furos", "Lista de furos", { ...furos, v: furos.v.map((f) => `${f.uso === "fixacao" ? "fixação" : f.uso === "eixo" ? "eixo" : "acionamento"} Ø ${numeroBR(f.d)}${f.rosca ? ` ${f.rosca}` : ""} em (${numeroBR(f.x)}; ${numeroBR(f.y)}; ${numeroBR(f.z)})`).join(" · ") }, { rotulo: "Furos", unidade: "", grupo: "fixacao", valor: "texto" }, 0)),
        semDado.length > 0 && h("details", { class: "comp-sem" }, h("summary", {}, `Sem dado (${semDado.length})`), ...semDado),
        r.historico?.length ? h("details", { class: "comp-sem" }, h("summary", {}, "Histórico"), ...r.historico.map((x) => h("p", {}, `Revisão ${x.revisao} · ${x.data.split("-").reverse().join("/")} · ${x.motivo}`))) : undefined,
      ),
    );
  }

  // ------------------------------------------------ comparar

  function comparacao(): HTMLElement {
    const todos = registros();
    const rs = comparar.map((id) => todos.find((r) => r.id === id)).filter((r): r is Registro => !!r);
    const c = categoria!;
    const corpo: HTMLElement[] = [];
    for (const [grupo, titulo] of GRUPOS) {
      const linhas: HTMLElement[] = [];
      for (const [k, campo] of Object.entries(CAMPOS[c])) {
        if (campo.grupo !== grupo || !rs.some((r) => valoresDe(r, k).length)) continue;
        // uma linha por condição: só se compara o que foi medido do mesmo jeito
        const conds = new Map<string, Condicao | undefined>();
        for (const r of rs) for (const v of valoresDe(r, k)) conds.set(chaveCondicao(v.cond), v.cond);
        for (const [chave, cond] of [...conds].sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true }))) {
          const vs = rs.map((r) => valoresDe(r, k).find((v) => chaveCondicao(v.cond) === chave));
          const textos = vs.filter((v) => !!v).map((v) => textoDoValor(v!.v, campo));
          const difere = textos.length > 1 && new Set(textos).size > 1;
          linhas.push(h("tr", { class: difere ? "difere" : undefined, "data-campo": k },
            h("th", { scope: "row" }, campo.rotulo, cond ? h("small", {}, textoCondicao(cond)) : undefined),
            ...vs.map((v, i) => v
              ? h("td", {}, textoDoValor(v.v, campo, v.aprox), h("small", { class: `comp-selo ${v.t}` }, SELO[v.t]))
              : h("td", { class: "comp-ausente" }, rs[i].p[k] === "na" ? "não se aplica" : valoresDe(rs[i], k).length ? "sem dado nesta condição" : "sem dado")),
          ));
        }
      }
      if (linhas.length) corpo.push(h("tr", { class: "comp-grupo" }, h("th", { colSpan: rs.length + 1 }, titulo)), ...linhas);
    }
    return h("div", { class: "comp-coluna comp-col-ficha" },
      h("div", { class: "comp-rolagem comp-tabela" },
        h("table", {},
          h("thead", {}, h("tr", {}, h("th", {}), ...rs.map((r) => h("th", { scope: "col" }, botao(`${r.fabricante} ${r.modelo}`, () => { escolhido = r.id; ir("ficha"); }, { class: "comp-coluna-nome" }),
            botao("Tirar", () => { comparar = comparar.filter((i) => i !== r.id); ir(comparar.length < 2 ? "lista" : "comparar"); }))))),
          h("tbody", {}, ...corpo),
        ),
        h("p", { class: "comp-dica" }, "Linhas marcadas diferem. Valores em condições diferentes ficam em linhas separadas."),
      ),
    );
  }

  // ------------------------------------------------ editar

  function salvar() {
    if (!rascunho) return;
    const { ficha: nova, erros } = fichaDoRascunho(rascunho);
    if (!nova) {
      rascunho.erros = erros;
      desenhar();
      raiz.querySelector(".comp-erros")?.scrollIntoView({ block: "nearest" });
      return;
    }
    const atuais = fichas();
    desfazer.push(atuais);
    gravar(atuais.some((f) => f.id === nova.id) ? atuais.map((f) => (f.id === nova.id ? nova : f)) : [...atuais, nova]);
    rascunho = undefined;
    escolhido = nova.id;
    ir("ficha");
  }

  function campoDeTexto(rotulo: string, valor: string, aoMudar: (t: string) => void, dica = ""): HTMLElement {
    const inp = h("input", { type: "text", value: valor, placeholder: dica, autocomplete: "off", oninput: () => aoMudar(inp.value) });
    return h("label", { class: "comp-campo" }, h("span", {}, rotulo), inp);
  }

  function campoDeMedida(r: Rascunho, k: string, c: Campo): HTMLElement {
    const linhas = r.linhas.get(k)!;
    const temTensao = !!(c.condicao?.includes("tensao") || c.condicaoSugerida?.includes("tensao") || linhas.some((l) => l.tensao));
    const temHelice = !!(c.condicao?.includes("helice") || linhas.some((l) => l.helice));
    const caixa = h("fieldset", { class: "comp-medida", "data-campo": k }, h("legend", {}, c.unidade ? `${c.rotulo} (${unidadeDaTela(c.unidade)})` : c.rotulo));
    const linha = (l: Linha) => {
      const div = h("div", {},
        entradaNumero(l.texto, "medida", unidadeDaTela(c.unidade), (t) => { l.texto = t; aoDigitar?.(); }),
        temTensao && entradaNumero(l.tensao, "tensão (V)", "V", (t) => { l.tensao = t; }),
        temHelice && h("input", { type: "text", value: l.helice, placeholder: "hélice", "aria-label": "hélice", oninput: (e: Event) => { l.helice = (e.target as HTMLInputElement).value; } }),
      );
      return div;
    };
    caixa.append(...linhas.map(linha));
    if (temTensao || temHelice) {
      const mais = botao("+ outra condição", () => {
        const l = linhaDe(c);
        linhas.push(l);
        caixa.insertBefore(linha(l), mais);
      });
      caixa.append(mais);
    }
    return caixa;
  }

  // ------------------------------------------------ furos e prévia (braço e horn)

  function desenharVista(vista: VistaDaPrevia, m: Parameters<typeof projetar>[0], furos: { n: number; furo: Furo }[]): HTMLElement {
    const NS = "http://www.w3.org/2000/svg";
    const tris = projetar(m, vista);
    const us = tris.flatMap((t) => t.pontos.map((p) => p[0])), vs = tris.flatMap((t) => t.pontos.map((p) => p[1]));
    const u0 = Math.min(...us), v0 = Math.min(...vs), larg = Math.max(...us) - u0, alt = Math.max(...vs) - v0;
    const lado = Math.max(larg, alt, 1), folga = lado * 0.06;
    const no = (tag: string, a: Record<string, string | number>) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
      return e;
    };
    const svg = no("svg", { viewBox: `${u0 - folga} ${v0 - folga} ${larg + 2 * folga} ${alt + 2 * folga}`, role: "img", "aria-label": `Prévia: ${vista.titulo}` });
    for (const t of tris) {
      const k = 0.55 + 0.35 * t.luz;
      const cor = `rgb(${[16, 8, 0].map((b) => Math.round(((t.cor >> b) & 255) * k)).join(",")})`;
      svg.append(no("polygon", { points: t.pontos.map((p) => p.join(",")).join(" "), fill: cor, stroke: cor, "stroke-width": lado * 0.002 }));
    }
    // o número do furo na lista, em cima do furo
    for (const { n, furo } of furos) {
      if (!vista.usos.includes(furo.uso)) continue;
      const u = furo[vista.u], v = vista.sinalV * furo[vista.v];
      svg.append(no("circle", { cx: u, cy: v, r: furo.d / 2, class: "comp-furo-marca" }));
      const t = no("text", { x: u, y: v - furo.d / 2 - lado * 0.01, "font-size": lado * 0.055, class: "comp-furo-numero" });
      t.textContent = String(n);
      svg.append(t);
    }
    return h("figure", { class: "comp-vista" }, h("figcaption", {}, vista.titulo), svg as unknown as Node);
  }

  function secaoDeFuros(r: Rascunho): HTMLElement {
    const c = r.categoria, usos = USOS[c]!;
    const lista = h("div", { class: "comp-furos" });
    const previa = h("div", { class: "comp-previa" });
    let motivos: HTMLElement[] = [];
    let duploAgora: boolean | undefined;
    const duplo = () => c === "horn" && hornDuplo({ forma: formaDe(r), p: medidasDoRascunho(r).p });

    const atualizar = () => {
      const { p } = medidasDoRascunho(r);
      const lidos = lerFuros(c, hornDuplo({ forma: formaDe(r), p }), r.furos);
      lidos.forEach((x, i) => {
        const e = motivos[i];
        if (!e) return;
        e.textContent = x.motivo ? `Não será gravado: ${x.motivo}.` : "";
        e.hidden = !x.motivo;
      });
      const furos = lidos.flatMap((x) => (x.furo ? [x.furo] : []));
      const d = previaDaFicha({
        id: "previa", categoria: c, forma: formaDe(r), fabricante: "-", modelo: "-", estado: "rascunho", revisao: 1, fontes: [], p,
        ...(furos.length ? { furos: { v: furos, f: 0, t: "medido" as const } } : {}),
      });
      const numerados = lidos.flatMap((x, i) => (x.furo ? [{ n: i + 1, furo: x.furo }] : []));
      previa.replaceChildren(..."motivo" in d
        ? [h("p", { class: "comp-aviso comp-previa-motivo" }, d.motivo)]
        : [...VISTAS[c]!.map((v) => desenharVista(v, d.desenho, numerados)), h("p", { class: "comp-dica" }, "O contorno é só proporção de desenho; os furos são os da lista.")]);
    };

    const entradaFuro = (rotulo: string, valor: string, chave: string, aoMudar: (t: string) => void) => {
      const caixa = entradaNumero(valor, "mm", "mm", (t) => { aoMudar(t); atualizar(); });
      caixa.querySelector("input")!.setAttribute("aria-label", rotulo);
      return h("div", { class: "comp-campo", "data-furo": chave }, h("span", {}, rotulo), caixa);
    };

    const cartao = (l: LinhaFuro, i: number) => {
      const sel = h("select", { "aria-label": `Furo ${i + 1}: tipo`, onchange: () => { l.uso = sel.value as Uso; montar(); } },
        ...usos.map((u) => h("option", { value: u.uso }, u.rotulo)),
        usos.some((u) => u.uso === l.uso) ? undefined : h("option", { value: l.uso }, l.uso === "fixacao" ? "Furo de fixação" : "Furo central"));
      sel.value = l.uso;
      const motivo = h("p", { class: "comp-furo-motivo", hidden: true });
      motivos.push(motivo);
      const rosca = h("input", { type: "text", value: l.rosca, placeholder: "se tiver: M2", "aria-label": "Rosca", autocomplete: "off", oninput: () => { l.rosca = rosca.value; atualizar(); } });
      return h("fieldset", { class: "comp-furo" },
        h("legend", {}, `Furo ${i + 1}`),
        h("div", { class: "comp-furo-topo" }, sel,
          botao("Duplicar", () => { r.furos.linhas.splice(i + 1, 0, duplicar(l)); montar(); }, { class: "comp-furo-duplicar" }),
          botao("Remover", () => { r.furos.linhas.splice(i, 1); montar(); }, { class: "perigo comp-furo-remover" })),
        h("div", { class: "comp-furo-campos" },
          ...coordenadas(c, l.uso, !!duploAgora).map((k) => entradaFuro(k.rotulo, l[k.eixo], k.eixo, (t) => { l[k.eixo] = t; })),
          entradaFuro("Diâmetro do furo", l.d, "d", (t) => { l.d = t; }),
          h("label", { class: "comp-campo", "data-furo": "rosca" }, h("span", {}, "Rosca (opcional)"), rosca)),
        motivo,
      );
    };

    const montar = () => {
      duploAgora = duplo();
      motivos = [];
      const temHaste = r.furos.linhas.some((l) => l.uso === "acionamento");
      lista.replaceChildren(
        ...(c === "braco" && temHaste
          ? [h("div", { class: "comp-placa" }, entradaFuro("Altura da placa: da face do cubo que encaixa no servo até a face da placa voltada ao servo (vale para todos os furos da haste)", r.furos.placa, "placa", (t) => { r.furos.placa = t; }))]
          : []),
        ...r.furos.linhas.map(cartao),
        h("div", { class: "comp-acoes" }, ...usos.map((u) => botao(`+ ${u.rotulo}`, () => { r.furos.linhas.push(furoVazio(u.uso)); montar(); }, { class: "comp-furo-novo", "data-uso": u.uso }))),
      );
      atualizar();
    };

    // o tipo de horn (duplo ou não) pode mudar com o que se digita acima
    aoDigitar = () => { if (duplo() !== duploAgora) montar(); else atualizar(); };
    montar();
    return h("section", { class: "comp-secao-furos" }, h("h4", {}, "Furos"), h("p", { class: "comp-dica" }, ONDE_MEDIR[c]!), lista, h("h4", {}, "Prévia"), previa);
  }

  function edicao(): HTMLElement {
    const r = rascunho!;
    const campos = Object.entries(CAMPOS[r.categoria]).filter(([, c]) => !c.valor);
    const bloco = (filtrar: (c: Campo) => boolean) => campos.filter(([, c]) => filtrar(c)).map(([k, c]) => campoDeMedida(r, k, c));
    const principais = (c: Campo) => !!c.exige || c === CAMPOS[r.categoria].massa;
    const resto = (grupos: Campo["grupo"][]) => (c: Campo) => !principais(c) && grupos.includes(c.grupo);
    const comDado = (grupos: Campo["grupo"][]) => campos.some(([k, c]) => resto(grupos)(c) && r.linhas.get(k)!.some((l) => l.texto));
    const recolhido = (titulo: string, grupos: Campo["grupo"][]) => {
      const dentro = bloco(resto(grupos));
      return dentro.length ? h("details", { class: "comp-sem", open: comDado(grupos) }, h("summary", {}, titulo), ...dentro) : undefined;
    };
    return h("div", { class: "comp-coluna comp-col-ficha" },
      h("div", { class: "comp-rolagem" },
        r.erros.length > 0 && h("ul", { class: "comp-erros", role: "alert" }, ...r.erros.map((e) => h("li", {}, e))),
        r.base && !r.id ? h("p", { class: "comp-aviso" }, "Cópia: a ficha da base não muda. O que você digitar entra como medido; o resto mantém a fonte.") : undefined,
        campoDeTexto("Fabricante", r.fabricante, (t) => { r.fabricante = t; }, "se souber"),
        campoDeTexto("Modelo", r.modelo, (t) => { r.modelo = t; }, "obrigatório"),
        campoDeTexto("Código", r.codigo, (t) => { r.codigo = t; }, "se houver"),
        campoDeTexto("Como mediu", r.como, (t) => { r.como = t; }, "paquímetro, balança, desenho…"),
        h("p", { class: "comp-dica" }, "Só o que você mediu. Vazio fica como sem dado. Vale escrever a unidade: 1,2 in, 9 kgf·cm."),
        ...bloco(principais),
        temEditorDeFuros(r.categoria) ? secaoDeFuros(r) : undefined,
        recolhido("Outras medidas", ["medidas", "fixacao", "material", "outros"]),
        recolhido("Elétrica e desempenho", ["eletrica", "desempenho"]),
        h("div", { class: "comp-acoes" }, botao("✓ Salvar ficha", salvar, { class: "destaque comp-salvar" })),
      ),
    );
  }

  // ------------------------------------------------

  function desenhar() {
    const rolagem = [...raiz.querySelectorAll<HTMLElement>(".comp-rolagem")].map((e) => [e.parentElement?.className ?? "", e.scrollTop] as const);
    fazerResultados = undefined;
    aoDigitar = undefined;
    const lado = perfil() === "computador" && categoria !== undefined && vista !== "categorias";
    raiz.className = `comp comp-v-${vista}${lado ? " comp-lado" : ""}`;
    const corpo = vista === "categorias" ? [categorias()]
      : [
          lado || vista === "lista" ? lista() : undefined,
          vista === "ficha" || (lado && vista === "lista") ? ficha() : undefined,
          vista === "comparar" ? comparacao() : undefined,
          vista === "editar" ? edicao() : undefined,
        ];
    raiz.replaceChildren(cabecalho(), h("div", { class: "comp-corpo" }, ...corpo));
    for (const e of raiz.querySelectorAll<HTMLElement>(".comp-rolagem")) {
      const antes = rolagem.find(([classe]) => classe === e.parentElement?.className);
      if (antes) e.scrollTop = antes[1];
    }
  }

  function fechar() {
    pedido++;
    raiz.remove();
  }

  desenhar();
  return { redesenhar: () => { if (escolhido && !achar(escolhido) && vista === "ficha") vista = "lista"; desenhar(); }, fechar };
}
