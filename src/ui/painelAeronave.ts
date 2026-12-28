// Painel da Aeronave (docs/funcional/aeronave.md §4.3 e §4.4, fatia A8a): ponto de partida, lista das partes, + Fuselagem /
// + Asa / + Cauda, vistas de cima, de lado e de frente, posição da parte escolhida, carenagem, união e volumes de cauda.
// Mesmo formato do painel da Fuselagem: um `Esquema` para `renderizarFormulario`. O módulo não conhece o app nem o kernel
// (as contas estão em src/aeronave/painel.ts); quem liga (A8b) faz assim:
//
//   const forma = formAeronave(grupo, o);                        // `o` = OpcoesAeronave
//   renderizarFormulario(painel, forma, esquemaAeronave(forma, o), ctx);
//
// e redesenha com o mesmo par depois de qualquer mudança. Os campos gravam direto nos objetos do documento, pelos
// caminhos "grupo.carenagemAutomatica" e "parte.pose.x|y|z|giro" (a `parte` é `forma.parte`, a escolhida:
// é nela que o app guarda a equação do campo); "modelo.*" e "cauda" são estado só da tela. No `ctx.aoMudar(final)`, o
// app regenera; com `final` falso (digitando), basta chamar `preencherVistasAeronave(painel.querySelector(".aer-vistas"),
// forma, o)`. `ctx.redesenhar` é usado quando muda só a escolha.

import { mudancaDeCauda, novaAsa, novaFuselagem, ehCauda, textoVolumes, vistasDaAeronave, type MudancaDeCauda, type P2, type ParteDoGrupo, type Vista } from "../aeronave/painel";
import { partesDoModelo, PONTOS_DE_PARTIDA, TIPOS_CAUDA, type Parte, type PontoDePartida, type TipoCauda } from "../aeronave/modelos";
import type { FeatureAeronave } from "../aeronave/tipos";
import { semPrefixo } from "../aeronave/painelCarenagem";
import { ICONES } from "../icones";
import type { Campo, ContextoFormulario, Esquema } from "./formulario";
import { entradasIniciais, type MassaPontual } from "../aeronave/assistente";
import { lerDadosAssistente, type DadosAssistente } from "../aeronave/dadosAssistente";
import { asaPrincipal, type ParteAsa } from "../aeronave/modelos";
import { abrirAssistente } from "./assistenteAeronave";
import { atualizarPrevis, blocoDaPrevia, previaDoGrupo, registrarAtualizacao } from "./previsAeronave";
import "./painelAeronave.css";

/** O que o painel pede ao app. Nada aqui é feito pelo painel: ele só propõe. */
export interface OpcoesAeronave {
  /** as partes do grupo como estão agora, na ordem da árvore */
  partes(): ParteDoGrupo[];
  /** motivo do aviso da parte (erro do motor, carenagem que não coube…); `undefined` = sem aviso */
  aviso?(id: string): string | undefined;
  /** abre o painel da parte */
  abrirParte(id: string): void;
  /** o olho da lista */
  suprimir(id: string, suprimida: boolean): void;
  /** tira a parte e o que depende dela; o app TEM de dizer o que sai junto e confirmar */
  excluir(id: string): void;
  /** menu do botão direito ou do toque longo na linha da parte */
  menu?(linha: HTMLElement, itens: () => ItemDaParte[]): void;
  /** a carenagem automática volta a criar as que foram excluídas */
  recriarCarenagens?(): void;
  /** partes novas (sem `id` nem `aeronave`), acrescentadas ao grupo */
  criarPartes(partes: Parte[]): void;
  /** ponto de partida escolhido. Com o grupo já preenchido, o app TEM de confirmar antes de trocar o que existe. */
  aplicarModelo(ponto: PontoDePartida, partes: Parte[]): void;
  /** troca de cauda: `mudanca.partes` é a lista nova do grupo (sem `id` = nova); o app confirma se houver `removidas` */
  trocarPartes(mudanca: MudancaDeCauda): void | Promise<boolean>;
  /** resultado do assistente: cria ou troca as partes (o app confirma se há partes) e guarda os dados no grupo */
  aplicarAssistente?(partes: Parte[], dados: DadosAssistente): Promise<boolean>;
  /** massas pontuais do centro de massa, guardadas no grupo */
  gravarMassas?(massas: MassaPontual[]): void;
  massaDaPeca?(): Promise<MassaPontual | null>;
}

export interface ItemDaParte {
  rotulo: string;
  icone?: "moverCorpo" | "olho" | "olhoFechado" | "lixeira";
  acao(): void;
}

interface Estado {
  escolhida?: string;
  modelo: { trocar: boolean; ponto: PontoDePartida; envergadura: number; cordaRaiz: number; cordaPonta: number };
  cauda: TipoCauda;
  avisosCauda: string[];
}

// estado só da tela, por `id` do grupo (o app pode trocar o objeto ao desfazer)
const estados = new Map<string, Estado>();

function estadoDe(id: string): Estado {
  let e = estados.get(id);
  if (!e) estados.set(id, (e = { modelo: { trocar: false, ponto: "convencional", envergadura: 1000, cordaRaiz: 200, cordaPonta: 120 }, cauda: "convencional", avisosCauda: [] }));
  return e;
}

export interface FormAeronave {
  grupo: FeatureAeronave;
  modelo: Estado["modelo"];
  cauda: TipoCauda;
  /** a parte escolhida (lida na hora) */
  readonly parte: ParteDoGrupo | undefined;
}

export function formAeronave(grupo: FeatureAeronave, o: OpcoesAeronave): FormAeronave {
  const e = estadoDe(grupo.id);
  return {
    grupo,
    modelo: e.modelo,
    get cauda() { return e.cauda; },
    set cauda(v) { e.cauda = v; e.avisosCauda = []; },
    get parte() { return o.partes().find((p) => p.id === e.escolhida); },
  };
}

type C = Campo<FormAeronave>;

function escolher(f: FormAeronave, id: string, ctx: ContextoFormulario) {
  // redesenha mesmo se já era a escolhida: "abrir" pode tê-la marcado sem redesenhar
  estadoDe(f.grupo.id).escolhida = id;
  redesenhar(ctx);
}

const redesenhar = (ctx: ContextoFormulario) => (ctx.redesenhar ? ctx.redesenhar() : ctx.aoMudar(false));

// ---------- ícones (os que faltam em src/icones.ts) ----------

const svgProprio = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONE_CAUDA = svgProprio(`<path d="M5 19h14M8 19l5-14h3l-1 14M3 16h7"/>`);
const ICONE_POSICAO = svgProprio(`<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>`);

const iconeDaParte = (p: ParteDoGrupo) =>
  p.tipo === "fuselagem" ? ICONES.corpoAero : p.tipo === "carenagem" ? ICONES.carenagem : ehCauda(p) ? ICONE_CAUDA : ICONES.aerofolio;

// ---------- elementos ----------

function botao(texto: string, titulo: string, fazer: () => void, desligado = false): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texto;
  b.title = titulo;
  b.setAttribute("aria-label", titulo);
  b.disabled = desligado;
  b.onclick = fazer;
  return b;
}

function botaoIcone(icone: string, titulo: string, fazer: () => void, desligado = false): HTMLButtonElement {
  const b = botao("", titulo, fazer, desligado);
  b.innerHTML = icone;
  b.className = "aer-icone";
  return b;
}

function paragrafo(classe: string, texto: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = classe;
  p.textContent = texto;
  return p;
}

/** Suprimida por ela mesma ou pelo grupo. */
const oculta = (f: FormAeronave, p: ParteDoGrupo) => p.suprimida || f.grupo.suprimida;

function lista(f: FormAeronave, o: OpcoesAeronave, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div"), partes = o.partes();
  const { falhas } = vistasDaAeronave(partes, (p) => oculta(f, p));
  if (!partes.length) box.append(paragrafo("dica", "Nenhuma parte ainda: use o ponto de partida ou os botões abaixo."));
  const escolhida = f.parte?.id;
  for (const p of partes) {
    const linha = document.createElement("div");
    linha.className = ["aer-parte", p.id === escolhida ? "escolhida" : "", oculta(f, p) ? "oculta" : ""].join(" ").trim();
    linha.dataset.parte = p.id;
    const abrirPainel = () => {
      estadoDe(f.grupo.id).escolhida = p.id;
      o.abrirParte(p.id);
    };
    const abrir = botao("", `Abrir o painel de ${p.nome}`, abrirPainel);
    abrir.className = "aer-nome";
    abrir.innerHTML = iconeDaParte(p);
    abrir.append(Object.assign(document.createElement("span"), { textContent: p.nome }));
    linha.append(
      abrir,
      botaoIcone(ICONE_POSICAO, `Escolher ${p.nome} (posição)`, () => escolher(f, p.id, ctx)),
      botaoIcone(p.suprimida ? ICONES.olhoFechado : ICONES.olho, p.suprimida ? `Mostrar ${p.nome}` : `Ocultar (suprimir) ${p.nome}`,
        () => o.suprimir(p.id, !p.suprimida), f.grupo.suprimida),
      botaoIcone(ICONES.lixeira, `Excluir ${p.nome}`, () => o.excluir(p.id)),
    );
    // com o foco na linha, Delete vale para ela; sem foco, o app exclui a parte escolhida
    linha.onkeydown = (e) => {
      if (e.key !== "Delete") return;
      e.preventDefault();
      e.stopPropagation();
      o.excluir(p.id);
    };
    o.menu?.(linha, () => [
      { rotulo: "Abrir o painel", acao: abrirPainel },
      { rotulo: "Posição", icone: "moverCorpo", acao: () => escolher(f, p.id, ctx) },
      ...(f.grupo.suprimida ? [] : [{ rotulo: p.suprimida ? "Mostrar" : "Ocultar", icone: p.suprimida ? "olho" : "olhoFechado", acao: () => o.suprimir(p.id, !p.suprimida) } as ItemDaParte]),
      { rotulo: "Excluir…", icone: "lixeira", acao: () => o.excluir(p.id) },
    ]);
    box.append(linha);
    const motivo = o.aviso?.(p.id) ?? (falhas[p.id] && `Sem desenho: ${falhas[p.id]}`);
    if (motivo) box.append(paragrafo("aer-aviso", `⚠ ${p.nome}: ${semPrefixo(motivo)}`));
  }
  const novos = document.createElement("div");
  novos.className = "asa-botoes aer-novos";
  novos.append(
    botao("+ Fuselagem", "Acrescentar uma fuselagem", () => o.criarPartes([novaFuselagem(o.partes())])),
    botao("+ Asa", "Acrescentar uma asa", () => o.criarPartes([novaAsa(o.partes())])),
  );
  box.append(novos);
  return box;
}

function blocoDaCauda(f: FormAeronave, o: OpcoesAeronave, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div"), partes = o.partes(), tem = partes.some(ehCauda);
  const temAsa = partes.some((p) => p.tipo === "asa" && !ehCauda(p));
  const b = botao(tem ? "Trocar a cauda" : "+ Cauda", tem ? "Trocar o tipo de cauda" : "Acrescentar a cauda", () => {
    const m = mudancaDeCauda(o.partes(), f.cauda);
    const sai = m.removidas.map((p) => p.nome).join(", ");
    estadoDe(f.grupo.id).avisosCauda = [...(sai ? [`Saem da aeronave: ${sai}.`] : []), ...m.avisos];
    if (m.partes.length !== partes.length || m.partes.some((p, i) => p !== partes[i])) {
      // troca recusada na confirmação: os avisos dela deixam de valer
      void Promise.resolve(o.trocarPartes(m)).then((feita) => {
        if (feita !== false) return;
        estadoDe(f.grupo.id).avisosCauda = [];
        redesenhar(ctx);
      });
    }
    redesenhar(ctx);
  }, !temAsa);
  b.className = "largo aer-largo";
  box.append(b);
  if (!temAsa) box.append(paragrafo("dica", "Falta a asa: a cauda é dimensionada por ela."));
  for (const a of estadoDe(f.grupo.id).avisosCauda) box.append(paragrafo("aer-aviso", `⚠ ${a}`));
  return box;
}

function blocoDoModelo(f: FormAeronave, o: OpcoesAeronave): HTMLElement {
  const box = document.createElement("div"), vazio = !o.partes().length, m = f.modelo;
  let partes: Parte[] = [], erro = "";
  try {
    partes = partesDoModelo(m.ponto, { envergadura: m.envergadura, cordaRaiz: m.cordaRaiz, cordaPonta: m.cordaPonta });
  } catch (e) {
    erro = (e as Error).message;
  }
  if (erro) box.append(paragrafo("prop-erro", erro));
  const b = botao(vazio ? "Criar aeronave" : "Propor a troca", vazio ? "Criar as partes do ponto de partida" : "Propor a troca das partes pelo ponto de partida",
    () => o.aplicarModelo(m.ponto, partes), !partes.length);
  b.className = "largo destaque aer-largo";
  box.append(b);
  if (!vazio) box.append(paragrafo("dica", "Nada é apagado sem confirmação."));
  else if (m.ponto === "vazio") box.append(paragrafo("dica", "Comece somando as partes em “Partes”."));
  return box;
}

// ---------- assistente ----------

/** O que o assistente calculou antes e os perfis que estão nas partes; sem nada, os valores de fábrica. */
function iniciaisDoAssistente(grupo: FeatureAeronave, partes: ParteDoGrupo[]) {
  const dados = lerDadosAssistente(grupo.assistente), e = { ...entradasIniciais(), ...dados?.campos };
  const perfilDa = (a: ParteAsa | undefined) => {
    const p = a?.perfis.find((x) => x.id === a.estacoes[0]?.perfil);
    return p && { nome: p.nome, extradorso: p.extradorso, intradorso: p.intradorso };
  };
  if (dados) {
    const asas = partes.filter((p) => p.tipo === "asa") as unknown as ParteAsa[];
    e.perfilAsa = perfilDa(asaPrincipal(asas) as ParteAsa | undefined);
    e.perfilCauda = perfilDa(asas.find((a) => a.papel === "estabilizador"));
  }
  return e;
}

function blocoDoAssistente(f: FormAeronave, o: OpcoesAeronave): HTMLElement {
  const box = document.createElement("div");
  const b = botao("Assistente de aeronave…", "Dimensionar um aeromodelo pela massa e pelas velocidades", () => void abrirAssistente({
    iniciais: iniciaisDoAssistente(f.grupo, o.partes()),
    temPartes: o.partes().length > 0,
    aplicar: (partes, dados) => o.aplicarAssistente!(partes, dados),
  }), !o.aplicarAssistente);
  b.className = "largo destaque aer-largo";
  box.append(b, paragrafo("dica", "Pré-dimensiona um aeromodelo convencional pela massa e pelas velocidades."));
  return box;
}

// ---------- vistas ----------

const SVG = "http://www.w3.org/2000/svg";
function no(tag: string, atributos: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  return e;
}

const LARGURA = 300, MARGEM = 8, ALTO_MAXIMO = 170;
const VISTAS: [Vista, string][] = [["cima", "De cima (nariz à esquerda)"], ["lado", "De lado"], ["frente", "De frente"]];
const toques = new WeakMap<HTMLElement, (id: string) => void>();

/** As três vistas na mesma escala e os volumes de cauda; o app chama de novo a cada tecla (`aoMudar(false)`). */
export function preencherVistasAeronave(box: HTMLElement, f: FormAeronave, o: OpcoesAeronave, tocar?: (id: string) => void) {
  if (tocar) {
    toques.set(box, tocar);
    // as marcas do ponto neutro chegam depois da resposta do Worker
    registrarAtualizacao(box, () => desenharVistas(box, f, o));
  }
  desenharVistas(box, f, o);
  // digitar num campo não redesenha o painel: os números do pré-dimensionamento acompanham por aqui
  if (!tocar) atualizarPrevis();
}

function desenharVistas(box: HTMLElement, f: FormAeronave, o: OpcoesAeronave) {
  const aoTocar = toques.get(box);
  box.replaceChildren();
  const partes = o.partes();
  const { desenhos } = vistasDaAeronave(partes, (p) => oculta(f, p));
  const pontos = (v: Vista) => desenhos.flatMap((d) => d.poligonos[v].flat());
  const faixa = (l: P2[], i: 0 | 1) => [Math.min(...l.map((p) => p[i])), Math.max(...l.map((p) => p[i]))];
  if (!desenhos.length) {
    box.append(paragrafo("dica", "Nada para desenhar ainda."));
    return;
  }
  // cima e lado dividem o mesmo eixo X: ficam alinhadas
  const eixo: Record<Vista, number[]> = { cima: faixa([...pontos("cima"), ...pontos("lado")], 0), lado: [], frente: faixa(pontos("frente"), 0) };
  eixo.lado = eixo.cima;
  const vao = (v: Vista) => Math.max(1, faixa(pontos(v), 1)[1] - faixa(pontos(v), 1)[0]);
  const k = Math.min(
    (LARGURA - 2 * MARGEM) / Math.max(1, ...VISTAS.map(([v]) => eixo[v][1] - eixo[v][0])),
    ALTO_MAXIMO / Math.max(...VISTAS.map(([v]) => vao(v))),
  );
  const escolhida = f.parte?.id;
  const r = previaDoGrupo(f.grupo, partes)?.r, previa = r?.ok ? r.numeros : null;
  for (const [v, rotulo] of VISTAS) {
    const [v0, v1] = faixa(pontos(v), 1), alto = Math.max(20, Math.ceil((v1 - v0) * k) + 8);
    const px = (u: number) => (LARGURA - (eixo[v][1] - eixo[v][0]) * k) / 2 + (u - eixo[v][0]) * k;
    const py = (w: number) => alto / 2 + (w - (v0 + v1) / 2) * k;
    const s = no("svg", { viewBox: `0 0 ${LARGURA} ${alto}`, class: "aer-vista", "data-vista": v, role: "img", "aria-label": `Aeronave: ${rotulo}` });
    const marcas: SVGElement[] = [];
    if (previa && v !== "frente") {
      const n = previa, linha = (classe: string, x: number, texto: string, y: number) => {
        marcas.push(no("line", { class: classe, x1: px(x).toFixed(2), y1: 0, x2: px(x).toFixed(2), y2: alto }));
        const t = no("text", { class: "aer-marca", x: (px(x) + 3).toFixed(2), y });
        t.textContent = texto;
        marcas.push(t);
      };
      if (v === "cima") marcas.push(no("line", { class: "aer-corda", x1: px(n.xCordaMedia).toFixed(2), x2: px(n.xCordaMedia + n.cordaMedia).toFixed(2), y1: py(n.zCordaMedia).toFixed(2), y2: py(n.zCordaMedia).toFixed(2) }));
      linha("aer-pn", n.xNeutro, "PN", 11);
      linha("aer-cg", n.xCg, "CM", alto - 3);
    }
    for (const d of desenhos) {
      const grupo = no("g", { class: d.id === escolhida ? "aer-desenho escolhida" : "aer-desenho", "data-parte": d.id });
      for (const pol of d.poligonos[v]) grupo.append(no("polygon", { points: pol.map(([u, w]) => `${px(u).toFixed(2)},${py(w).toFixed(2)}`).join(" ") }));
      if (aoTocar) grupo.addEventListener("click", () => aoTocar(d.id));
      s.append(grupo);
    }
    s.append(...marcas);
    const r = document.createElement("span");
    r.className = "campo-rotulo";
    r.textContent = rotulo;
    box.append(r, s);
  }
  const volumes = textoVolumes(partes.filter((p) => !oculta(f, p)));
  if (volumes) box.append(paragrafo("dica aer-volumes", `${volumes} Só geometria: não é cálculo de estabilidade.`));
}

// ---------- esquema ----------

export function esquemaAeronave(f: FormAeronave, o: OpcoesAeronave): Esquema<FormAeronave> {
  const partes = o.partes(), p = f.parte;
  // parte sem posição: zero é a mesma geometria, e os campos precisam do objeto para gravar
  if (p && p.tipo !== "carenagem") p.pose ??= { x: 0, y: 0, z: 0, giro: 0 };
  const elemento = (criar: (x: FormAeronave, ctx: ContextoFormulario) => HTMLElement): C => ({ t: "elemento", criar });
  const mm = (rot: string, cam: string, passo = 10, min?: number): C => ({ t: "num", rot, cam, un: "mm", passo, min });
  const medidas: C[] = [
    { t: "sel", rot: "Ponto de partida", cam: "modelo.ponto", opcoes: PONTOS_DE_PARTIDA.map(([v, r]): [string, string] => [v, r]) },
    mm("Envergadura", "modelo.envergadura", 50, 1),
    mm("Corda na raiz", "modelo.cordaRaiz", 5, 1),
    mm("Corda na ponta", "modelo.cordaPonta", 5, 1),
    elemento((x) => blocoDoModelo(x, o)),
  ];
  return { titulo: "Aeronave", caixas: [
    { titulo: "Assistente", campos: [elemento((x) => blocoDoAssistente(x, o))] },
    ...(lerDadosAssistente(f.grupo.assistente) ? [{ titulo: "Pré-dimensionamento", campos: [elemento((x) =>
      blocoDaPrevia({ grupo: x.grupo, partes: o.partes, gravarMassas: (m) => o.gravarMassas?.(m), massaDaPeca: o.massaDaPeca }))] }] : []),
    ...(partes.length ? [] : [{ titulo: "Ponto de partida", campos: medidas }]),
    { titulo: "Partes", campos: [elemento((x, ctx) => lista(x, o, ctx))] },
    { titulo: "Vistas", campos: [elemento((x, ctx) => {
      const box = document.createElement("div");
      box.className = "aer-vistas";
      preencherVistasAeronave(box, x, o, (id) => escolher(x, id, ctx));
      return box;
    })] },
    ...(p ? [{ titulo: "Parte escolhida", campos: [
      { t: "info", texto: () => p.nome } as C,
      ...(p.tipo === "carenagem" ? [{ t: "info", texto: () => "A carenagem acompanha a asa e a fuselagem dela." } as C] : [
        mm("X (para trás)", "parte.pose.x"),
        mm("Y (para cima)", "parte.pose.y"),
        mm("Z (envergadura)", "parte.pose.z"),
        { t: "num", rot: "Giro em torno de X", cam: "parte.pose.giro", un: "°", min: -180, max: 180, passo: 5 } as C,
      ]),
    ] }] : []),
    { titulo: "Cauda", campos: [
      { t: "sel", rot: "Tipo de cauda", cam: "cauda", opcoes: TIPOS_CAUDA.map(([v, r]): [string, string] => [v, r]) },
      elemento((x, ctx) => blocoDaCauda(x, o, ctx)),
    ] },
    { titulo: "Carenagem", campos: [
      { t: "check", rot: "Carenagem automática", cam: "grupo.carenagemAutomatica" },
      { t: "info", texto: () => "Ligada: a junção da asa e da cauda com a fuselagem sai arredondada sozinha." },
      ...(f.grupo.semCarenagem?.length && o.recriarCarenagens
        ? [{ t: "botao", rot: `Recriar as excluídas (${f.grupo.semCarenagem.length})`, acao: () => o.recriarCarenagens!() } as C] : []),
    ] },
    { titulo: "União", campos: [
      { t: "sel", rot: "Unir as partes", cam: "grupo.unir", opcoes: [["aoExportar", "Ao exportar e medir"], ["sempre", "Sempre"]] },
      { t: "info", texto: (x) => (x.grupo.unir === "sempre"
        ? "Une a cada reconstrução: o corpo aparece inteiro na tela, mas cada mudança fica mais lenta (segundos)."
        : "Na tela as partes ficam separadas; a união é feita só ao exportar e ao medir a massa.") },
      { t: "elemento", criar: (x) => {
        const texto = o.aviso?.(x.grupo.id) ?? "", p = paragrafo("prop-aviso aer-aviso-uniao", texto);
        p.hidden = !texto;
        return p;
      } },
    ] },
    ...(partes.length ? [{ titulo: "Trocar o ponto de partida", opcional: "modelo.trocar", campos: medidas }] : []),
  ] };
}
