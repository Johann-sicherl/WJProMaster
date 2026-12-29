// Painel da Fuselagem (docs/funcional/aeronave.md §4.2 a §4.4): modo, vistas lateral e de cima, seção escolhida, tabela de
// seções, revolução, extrusão e posição. Mesmo formato do painel da Asa: um `Esquema` para `renderizarFormulario`, que
// edita a própria fuselagem e avisa pelo `ctx.aoMudar`. O app liga pelo `esquemaDe` (src/ui/esquemas.ts) e pelo main.ts.
// A validação oficial é a do motor (src/aeronave/fuselagem.ts); aqui só o básico, e o que o motor disser chega em `avisos`.
// Sem importar o .css (o esquema também é lido em Node pelos testes): quem importa painelFuselagem.css é o main.ts.

import type { FeatureFuselagem, SecaoFuselagem } from "../aeronave/tipos";
import { acompanharProporcao, naProporcao, proporcaoDaRevolucao, type MedidaRevolucao } from "../aeronave/proporcao";
import { motivoMetade, perfilDaRevolucao } from "../esboco/aerofolio";
import type { Campo, ContextoFormulario, Esquema } from "./formulario";

type F = FeatureFuselagem;
type C = Campo<F>;

/** Aviso do motor: `campo` é o caminho do campo ("secoes.2.altura", "comprimento", "esboco"); sem ele, vai pelo texto. */
export interface AvisoFuselagem {
  texto: string;
  campo?: string;
  /** o motor não gerou a fuselagem: se o painel já mostra o motivo no mesmo lugar, o texto dele não se repete */
  recusa?: boolean;
}

export interface OpcoesFuselagem {
  /** um texto "Seção 3: …" vai para a seção 3; o resto, para o alto do painel */
  avisos?: (string | AvisoFuselagem)[];
  /** extrusão: o app deixa tocar um esboço, grava o `id` em `f.esboco` e redesenha */
  escolherEsboco(): void;
  /** nome do esboço escolhido; `undefined` = o `id` não existe mais */
  nomeDoEsboco(id: string): string | undefined;
}

const mm = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const COLUNAS = ["x", "altura", "largura", "centroY", "canto"] as const;
type Coluna = (typeof COLUNAS)[number];
const fechada = (s: SecaoFuselagem) => s.altura === 0 && s.largura === 0;

// ---------- seção escolhida (estado da tela, não vai para o documento) ----------

// pelo id do recurso: o ↶ do painel troca o objeto, e a seção escolhida continua a mesma
const escolhidas = new Map<string, number>();

/** Índice da seção escolhida; a primeira aberta enquanto nada foi tocado. */
export function secaoEscolhida(f: F): number {
  const i = f.secoes.findIndex((s) => s.id === escolhidas.get(f.id));
  return i >= 0 ? i : Math.max(0, f.secoes.findIndex((s) => !fechada(s)));
}

function escolher(f: F, i: number, ctx: ContextoFormulario) {
  const s = f.secoes[i];
  if (!s || i === secaoEscolhida(f)) return;
  escolhidas.set(f.id, s.id);
  if (ctx.redesenhar) ctx.redesenhar();
  else ctx.aoMudar(false);
}

// ---------- tabela ----------

interface Linha {
  s: SecaoFuselagem;
  x: Partial<Record<Coluna, string>>;
}

/** Muda a tabela levando junto as equações, que são presas ao índice da linha ("secoes.2.altura"). */
function mexerNasSecoes(f: F, ctx: ContextoFormulario, mexer: (l: Linha[]) => void) {
  const l = f.secoes.map((s, i): Linha => ({ s, x: Object.fromEntries(COLUNAS.flatMap((c) => {
    const eq = ctx.equacao(`secoes.${i}.${c}`);
    return eq ? [[c, eq]] : [];
  })) }));
  const antes = l.length;
  mexer(l);
  f.secoes = l.map((v) => v.s);
  for (let i = 0; i < Math.max(antes, l.length); i++) for (const c of COLUNAS) ctx.definirEquacao(`secoes.${i}.${c}`, l[i]?.x[c] ?? null);
  ctx.aoMudar(true);
}

const arred = (v: number) => Math.round(v * 100) / 100;

/** Onde entra a seção nova: no meio do trecho seguinte; depois da última aberta, além dela. */
function inserirSecao(f: F, ctx: ContextoFormulario, i: number) {
  const n = f.secoes.length;
  // depois de uma ponta fechada no fim, a nova entra antes dela (no meio da fuselagem não pode haver ponto)
  const a = i === n - 1 && n > 1 && fechada(f.secoes[i]) ? i - 1 : i;
  const p = f.secoes[a], q = f.secoes[a + 1], ant = f.secoes[a - 1];
  const meio = (k: Coluna) => arred(q ? (p[k] + q[k]) / 2 : p[k]);
  const s: SecaoFuselagem = {
    id: Math.max(0, ...f.secoes.map((v) => v.id)) + 1,
    x: q ? meio("x") : arred(p.x + (ant && p.x > ant.x ? p.x - ant.x : 100)),
    altura: meio("altura"), largura: meio("largura"), centroY: meio("centroY"), canto: meio("canto"),
  };
  escolhidas.set(f.id, s.id);
  mexerNasSecoes(f, ctx, (l) => void l.splice(a + 1, 0, { s, x: {} }));
}

function removerSecao(f: F, ctx: ContextoFormulario, i: number) {
  const vizinha = f.secoes[i + 1] ?? f.secoes[i - 1];
  if (f.secoes.length <= 2 || !vizinha) return;
  escolhidas.set(f.id, vizinha.id);
  mexerNasSecoes(f, ctx, (l) => void l.splice(i, 1));
}

const emOrdem = (f: F) => f.secoes.every((s, i) => !i || f.secoes[i - 1].x <= s.x);

/** Do nariz para a cauda. A escolha segue a mesma seção (é pelo `id`). */
function ordenarPorX(f: F, ctx: ContextoFormulario) {
  const s = f.secoes[secaoEscolhida(f)];
  if (s) escolhidas.set(f.id, s.id);
  mexerNasSecoes(f, ctx, (l) => void l.sort((a, b) => a.s.x - b.s.x));
}

// ---------- erros: o básico do painel mais os avisos do motor ----------

type Erros = Map<string, string[]>;
/** chave dos avisos que não têm campo */
const GERAL = "";

function errosDaFuselagem(f: F, o: OpcoesFuselagem): Erros {
  const e: Erros = new Map();
  const por = (campo: string, texto: string) => {
    const l = e.get(campo);
    if (!l) e.set(campo, [texto]);
    else if (!l.includes(texto)) l.push(texto);
  };
  if (f.modo === "secoes") {
    f.secoes.forEach((s, i) => {
      // o erro aparece nas duas do par: a que o Johann acabou de mexer pode ser qualquer uma
      const ant = f.secoes[i - 1];
      if (ant && s.x <= ant.x) for (const [aqui, outra] of [[i, i - 1], [i - 1, i]])
        por(`secoes.${aqui}.x`, s.x === ant.x
          ? `Mesma posição X da seção ${outra + 1}. Mude o X ou remova uma das duas.`
          : `Fora de ordem com a seção ${outra + 1}. Corrija o X ou toque “Ordenar por X”.`);
      if (fechada(s)) {
        if (i && i < f.secoes.length - 1) por(`secoes.${i}.altura`, "Só a primeira e a última seção podem fechar em ponto (altura e largura 0).");
      } else if (!(s.altura > 0)) por(`secoes.${i}.altura`, "Altura maior que zero (ou zero na altura e na largura, para fechar em ponto).");
      else if (!(s.largura > 0)) por(`secoes.${i}.largura`, "Largura maior que zero (ou zero na altura e na largura, para fechar em ponto).");
    });
  } else {
    if (!(f.comprimento! > 0)) por("comprimento", "O comprimento precisa ser maior que zero.");
    if (f.modo === "revolucao") {
      if (!f.perfil) por("perfil", "Escolha um perfil.");
      if (!(f.diametro! > 0)) por("diametro", "O diâmetro precisa ser maior que zero.");
    } else if (!f.esboco) por("esboco", "Escolha um esboço com o contorno fechado.");
    else if (o.nomeDoEsboco(f.esboco) === undefined) por("esboco", "O esboço escolhido não existe mais. Escolha outro.");
  }
  if (f.espelhar && f.pose.z === 0) por("pose.z", "Para espelhar (dois booms), afaste do plano de simetria: Z diferente de 0.");
  const atual = secaoEscolhida(f);
  for (const a of o.avisos ?? []) {
    const { texto, campo, recusa } = typeof a === "string" ? { texto: a } as AvisoFuselagem : a;
    // "Seção 3: …", "Seção 3 fora de ordem…", "As seções 2 e 3 estão na mesma posição…"
    const n = f.modo === "secoes" ? /^(?:Seção|As seções \d+ e) (\d+)\b/.exec(texto)?.[1] : undefined;
    const i = n && f.secoes[+n - 1] ? +n - 1 : undefined;
    const lugar = campo ?? (i !== undefined ? `secoes.${i}` : recusa ? campoDaRecusa(texto) : GERAL);
    // à vista só estão os campos da seção escolhida
    const escondido = i !== undefined && i !== atual;
    const jaDito = recusa && !escondido && lugar !== GERAL && [...e.keys()].some((k) => k === lugar || k.startsWith(`${lugar}.`));
    if (jaDito) continue;
    por(lugar, texto);
    if (escondido) por(GERAL, texto);
  }
  return e;
}

/** Em que campo mostrar o motivo de uma recusa do motor que não fala de uma seção. */
function campoDaRecusa(t: string): string {
  if (/comprimento precisa/.test(t)) return "comprimento";
  if (/diâmetro precisa/.test(t)) return "diametro";
  if (/perfil/.test(t)) return "perfil";
  if (/esboço|contorno/.test(t)) return "esboco";
  return /^Espelhar/.test(t) ? "pose.z" : GERAL;
}

/** Parágrafo de erro logo abaixo do campo; a caixa vazia também marca o painel para o painelFuselagem.css. */
function erro(chave: string, erros: Erros): C {
  return { t: "elemento", criar: () => {
    const box = document.createElement("div");
    box.className = "fus-erro";
    for (const t of erros.get(chave) ?? []) {
      const p = document.createElement("p");
      p.className = "prop-erro";
      p.textContent = t;
      box.append(p);
    }
    return box;
  } };
}

// ---------- vistas ----------

interface Fatia {
  x: number;
  cima: number;
  baixo: number;
  meia: number;
}

/** O contorno desenhado: retas entre as seções; na revolução, o meridiano do perfil. null = não dá para desenhar. */
function contorno(f: F): Fatia[] | null {
  if (f.modo === "secoes") {
    const l = [...f.secoes].sort((a, b) => a.x - b.x).map((s) => ({ x: s.x, cima: s.centroY + s.altura / 2, baixo: s.centroY - s.altura / 2, meia: s.largura / 2 }));
    return l.length > 1 ? l : null;
  }
  const p = f.perfil && perfilDaRevolucao(f.perfil), L = f.comprimento ?? 0, d = f.diametro ?? 0;
  if (f.modo !== "revolucao" || !p || !(L > 0 && d > 0)) return null;
  const topo = Math.max(...p.extradorso.map((q) => q[1]));
  if (!(topo > 0)) return null;
  return [...p.extradorso].sort((a, b) => a[0] - b[0]).map(([x, y]) => {
    const r = Math.max(0, (y / topo) * (d / 2));
    return { x: x * L, cima: r, baixo: -r, meia: r };
  });
}

const SVG = "http://www.w3.org/2000/svg";
function no(tag: string, atributos: Record<string, string | number>, texto?: string): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  if (texto !== undefined) e.textContent = texto;
  return e;
}

const LARGURA = 300, MARGEM = 8, ALTO_MAXIMO = 110;

function vista(f: F, l: Fatia[], deCima: boolean, k: number, tocar?: (i: number) => void): SVGElement {
  const x0 = l[0].x, L = l[l.length - 1].x - x0;
  const hi = (s: Fatia) => (deCima ? s.meia : s.cima), lo = (s: Fatia) => (deCima ? -s.meia : s.baixo);
  const max = Math.max(...l.map(hi)), min = Math.min(...l.map(lo));
  const alto = Math.max(24, (max - min) * k), H = alto + 8;
  const px = (x: number) => (LARGURA - L * k) / 2 + (x - x0) * k, py = (v: number) => 4 + (alto - (max - min) * k) / 2 + (max - v) * k;
  const s = no("svg", { viewBox: `0 0 ${LARGURA} ${Math.ceil(H)}`, class: "fus-vista", role: "img", "aria-label": deCima ? "Fuselagem vista de cima" : "Fuselagem vista de lado" });
  const pts = [...l.map((v) => `${px(v.x)},${py(hi(v))}`), ...[...l].reverse().map((v) => `${px(v.x)},${py(lo(v))}`)];
  s.append(no("polygon", { points: pts.join(" "), class: "fus-contorno" }));
  if (f.modo !== "secoes") return s;
  const escolhida = f.secoes[secaoEscolhida(f)]?.id;
  const ordem = f.secoes.map((_, i) => i).sort((a, b) => f.secoes[a].x - f.secoes[b].x);
  ordem.forEach((i, j) => {
    const v = l[j], marcada = f.secoes[i].id === escolhida;
    // ponta fechada não tem altura: a marca de 8 un. mostra onde ela está
    const y1 = py(hi(v)), y2 = py(lo(v)), folga = Math.max(0, 8 - (y2 - y1)) / 2;
    s.append(no("line", { x1: px(v.x), x2: px(v.x), y1: y1 - folga, y2: y2 + folga, class: marcada ? "fus-secao escolhida" : "fus-secao" }));
    if (!tocar) return;
    // área de toque: até o meio do caminho das vizinhas, na altura toda
    const a = j ? (px(l[j - 1].x) + px(v.x)) / 2 : 0, b = j < l.length - 1 ? (px(l[j + 1].x) + px(v.x)) / 2 : LARGURA;
    const alvo = no("rect", { x: a, y: 0, width: Math.max(1, b - a), height: Math.ceil(H), class: "fus-alvo", "data-secao": i });
    alvo.addEventListener("click", () => tocar(i));
    s.append(alvo);
  });
  return s;
}

/** Vistas lateral e de cima na mesma escala; o app chama de novo a cada tecla (`aoMudar(false)`). */
export function preencherVistasFuselagem(box: HTMLElement, f: F, tocar?: (i: number) => void) {
  if (tocar) toques.set(box, tocar);
  const aoTocar = toques.get(box);
  box.replaceChildren();
  const dica = (t: string) => {
    const p = document.createElement("p");
    p.className = "dica";
    p.textContent = t;
    box.append(p);
  };
  if (f.modo === "extrusao") return dica("Na extrusão, a forma vem do esboço: veja no modelo.");
  const l = contorno(f);
  if (!l) return dica(f.modo === "revolucao" ? "Escolha um perfil, o comprimento e o diâmetro para ver o desenho." : "A tabela precisa de pelo menos duas seções.");
  const L = l[l.length - 1].x - l[0].x;
  const vao = Math.max(Math.max(...l.map((v) => v.cima)) - Math.min(...l.map((v) => v.baixo)), 2 * Math.max(...l.map((v) => v.meia)));
  if (!(L > 0) || !Number.isFinite(vao)) return dica("Confira a tabela de seções.");
  const k = Math.min((LARGURA - 2 * MARGEM) / L, ALTO_MAXIMO / Math.max(vao, 1e-6));
  for (const [rot, deCima] of [["De lado (nariz à esquerda)", false], ["De cima", true]] as const) {
    const r = document.createElement("span");
    r.className = "campo-rotulo";
    r.textContent = rot;
    box.append(r, vista(f, l, deCima, k, aoTocar));
  }
  const maior = (g: (v: Fatia) => number) => Math.max(...l.map(g));
  dica(`Comprimento ${mm(L)} mm · altura máx. ${mm(maior((v) => v.cima - v.baixo))} mm · largura máx. ${mm(2 * maior((v) => v.meia))} mm.` +
    (f.modo === "secoes" ? " No desenho, retas entre as seções; no sólido a superfície é lisa." : ""));
}
const toques = new WeakMap<HTMLElement, (i: number) => void>();

// ---------- partes ----------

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

/** ‹ Seção 3 de 7 › e somar/remover. */
function cabecalhoDaSecao(f: F, ctx: ContextoFormulario): HTMLElement {
  const i = secaoEscolhida(f), n = f.secoes.length, box = document.createElement("div");
  const nav = document.createElement("div");
  nav.className = "fus-nav";
  const nome = document.createElement("b");
  nome.textContent = `Seção ${i + 1} de ${n}${!i ? " (nariz)" : i === n - 1 ? " (cauda)" : ""}`;
  nav.append(botao("‹", "Seção anterior", () => escolher(f, i - 1, ctx), !i), nome, botao("›", "Próxima seção", () => escolher(f, i + 1, ctx), i >= n - 1));
  const acoes = document.createElement("div");
  acoes.className = "asa-botoes";
  acoes.append(
    botao("+ Seção", "Nova seção depois da escolhida", () => inserirSecao(f, ctx, i)),
    botao("Remover", n > 2 ? `Remover a seção ${i + 1}` : "A fuselagem precisa de pelo menos duas seções", () => removerSecao(f, ctx, i), n <= 2),
  );
  box.append(nav, acoes);
  return box;
}

function tabela(f: F, ctx: ContextoFormulario, erros: Erros): HTMLElement {
  const box = document.createElement("div"), t = document.createElement("table"), atual = secaoEscolhida(f);
  t.className = "fus-tabela";
  const cab = t.createTHead().insertRow();
  for (const r of ["#", "X", "Alt.", "Larg.", "Centro Y", "Canto"]) cab.append(Object.assign(document.createElement("th"), { textContent: r }));
  const corpo = t.createTBody();
  f.secoes.forEach((s, i) => {
    const tr = corpo.insertRow();
    tr.tabIndex = 0;
    const comErro = [...erros.keys()].some((k) => k === `secoes.${i}` || k.startsWith(`secoes.${i}.`));
    tr.className = [i === atual ? "escolhida" : "", comErro ? "com-erro" : ""].join(" ").trim();
    tr.setAttribute("aria-selected", String(i === atual));
    for (const v of [`${i + 1}${comErro ? " ⚠" : ""}`, ...COLUNAS.map((c) => mm(s[c]))]) tr.insertCell().textContent = v;
    tr.onclick = () => escolher(f, i, ctx);
    tr.onkeydown = (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      escolher(f, i, ctx);
    };
  });
  const ordenar = botao("Ordenar por X", "Põe as seções do nariz para a cauda", () => ordenarPorX(f, ctx), emOrdem(f));
  ordenar.className = "largo asa-largo";
  box.append(t, ordenar);
  return box;
}

function linhaDoPerfil(f: F, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div");
  box.className = "campo asa-perfil";
  const rot = document.createElement("span");
  rot.className = "campo-rotulo";
  rot.textContent = "Perfil";
  const b = botao(f.perfil?.nome ?? "Escolher perfil…", "Escolher o perfil da revolução", () => void (async () => {
    const { abrirSeletorPerfis } = await import("./seletorPerfis");
    const naca = /^NACA (\d{4,5})$/.exec(f.perfil?.nome ?? "")?.[1];
    const p = await abrirSeletorPerfis({ somenteSimetricos: false, ...(naca ? { selecionado: `naca:${naca}` } : {}) });
    if (!p) return;
    f.perfil = { nome: p.nome, extradorso: p.extradorso, intradorso: p.intradorso };
    medidaMudou("comprimento", f, ctx); // o comprimento fica; o diâmetro vai para a proporção do perfil novo
    ctx.aoMudar(true);
  })());
  box.append(rot, b);
  if (f.perfil && motivoMetade(f.perfil)) {
    const nota = document.createElement("small");
    nota.className = "fus-arqueado";
    nota.style.cssText = "flex-basis:100%;grid-column:1/-1";
    nota.textContent = "Perfil arqueado: a revolução usa a espessura dele, sem a curvatura.";
    box.append(nota);
  }
  return box;
}

function linhaDoEsboco(f: F, o: OpcoesFuselagem): HTMLElement {
  const box = document.createElement("div");
  box.className = "campo asa-perfil";
  const rot = document.createElement("span");
  rot.className = "campo-rotulo";
  rot.textContent = "Esboço";
  const nome = f.esboco ? o.nomeDoEsboco(f.esboco) : undefined;
  box.append(rot, botao(nome ?? "Escolher esboço…", "Escolher o esboço da extrusão", () => o.escolherEsboco()));
  return box;
}

// ---------- proporção do perfil na revolução ----------

/** Comprimento ou diâmetro mudou: o outro acompanha, também no campo que está na tela. */
function medidaMudou(qual: MedidaRevolucao, f: F, ctx: ContextoFormulario, campo?: HTMLInputElement) {
  const outra = acompanharProporcao(f, qual, (m) => !!ctx.equacao(m)), painel = campo?.closest(".painel-comando");
  const aviso = painel?.querySelector(".fus-proporcao");
  if (aviso) aviso.textContent = textoProporcao(f, ctx);
  const alvo = outra && painel?.querySelector<HTMLInputElement>(`input[data-cam="${outra}"]`);
  if (alvo) alvo.value = String(f[outra]);
}

/** A proporção do perfil e, se as medidas estão fora dela, por quê. */
export function textoProporcao(f: F, ctx: Pick<ContextoFormulario, "equacao">): string {
  const p = proporcaoDaRevolucao(f.perfil);
  if (p === null) return "Com um perfil escolhido, o comprimento e o diâmetro ficam na proporção dele.";
  const base = `Proporção do perfil: diâmetro = ${mm(100 * p)} % do comprimento.`;
  if (naProporcao(f) || !(f.comprimento! > 0 && f.diametro! > 0)) return base;
  const agora = `${base} Agora está em ${mm((100 * f.diametro!) / f.comprimento!)} %`;
  if (f.diametroLivre) return `${agora}.`;
  const presas = (["comprimento", "diametro"] as const).filter((m) => ctx.equacao(m));
  if (!presas.length) return `${agora}: ao mudar um dos dois campos, o outro vai para a proporção do perfil.`;
  const nome = { comprimento: "o comprimento", diametro: "o diâmetro" };
  return `${agora}, porque ${presas.map((m) => `${nome[m]} segue “${ctx.equacao(m)!.replace(/^=/, "")}”`).join(" e ")}. Para acompanhar, desvincule o campo.`;
}

function linhaDaProporcao(f: F, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div"), l = document.createElement("label"), cb = document.createElement("input");
  l.className = "interruptor";
  cb.type = "checkbox";
  cb.checked = !f.diametroLivre;
  cb.onchange = () => {
    if (cb.checked) delete f.diametroLivre;
    else f.diametroLivre = true;
    // ligar de novo: o comprimento manda, a menos que ele seja o único que pode mudar
    medidaMudou(ctx.equacao("diametro") ? "diametro" : "comprimento", f, ctx);
    ctx.aoMudar(true);
  };
  l.append(cb, Object.assign(document.createElement("span"), { textContent: "Manter a proporção do perfil" }));
  const p = document.createElement("p");
  p.className = "dica fus-proporcao";
  p.textContent = textoProporcao(f, ctx);
  box.append(l, p);
  return box;
}

/** O modo novo recebe as medidas que faltam, tiradas da tabela: a troca já aparece com o mesmo tamanho. */
function trocarModo(f: F, modo: string) {
  f.modo = modo as F["modo"];
  if (modo === "secoes") return;
  const xs = f.secoes.map((s) => s.x), L = xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 0;
  f.comprimento ??= L > 0 ? L : 900;
  if (modo === "revolucao") f.diametro ??= Math.max(0, ...f.secoes.map((s) => s.altura)) || 100;
}

// ---------- esquema ----------

export function esquemaFuselagem(f: F, o: OpcoesFuselagem): Esquema<F> {
  const erros = errosDaFuselagem(f, o), i = secaoEscolhida(f);
  const porSecoes = f.modo === "secoes", rev = f.modo === "revolucao";
  const num = (rot: string, cam: string, extra: Partial<Extract<C, { t: "num" }>> = {}): C[] => [{ t: "num", rot, cam, un: "mm", ...extra }, erro(cam, erros)];
  const s = (c: Coluna) => `secoes.${i}.${c}`;
  return { titulo: "Fuselagem", caixas: [
    { titulo: "Forma", campos: [
      erro(GERAL, erros),
      { t: "sel", rot: "Modo", cam: "modo", opcoes: [["secoes", "Por seções"], ["extrusao", "Extrusão de esboço"], ["revolucao", "Revolução (perfil)"]], aoMudar: trocarModo },
    ] },
    ...(porSecoes || rev ? [{ titulo: "Vistas", campos: [{ t: "elemento", criar: (x, ctx) => {
      const box = document.createElement("div");
      box.className = "fus-vistas";
      preencherVistasFuselagem(box, x, (j) => escolher(x, j, ctx));
      return box;
    } } as C] }] : []),
    ...(porSecoes && f.secoes[i] ? [
      { titulo: "Seção escolhida", campos: [
        { t: "elemento", criar: (x, ctx) => cabecalhoDaSecao(x, ctx) } as C,
        erro(`secoes.${i}`, erros),
        ...num("Posição X (do nariz para a cauda)", s("x"), { passo: 10 }),
        ...num("Altura", s("altura"), { min: 0, passo: 5 }),
        ...num("Largura", s("largura"), { min: 0, passo: 5 }),
        ...num("Centro em Y (+ para cima)", s("centroY"), { passo: 2 }),
        ...num("Canto (0 = elipse, 100 = quase retangular)", s("canto"), { un: "%", min: 0, max: 100, passo: 10 }),
      ] },
      { titulo: "Tabela de seções", campos: [{ t: "elemento", criar: (x, ctx) => tabela(x, ctx, erros) } as C] },
    ] : []),
    ...(rev ? [{ titulo: "Revolução", campos: [
      { t: "info", texto: () => "⚠ Só perfis simétricos: a revolução gira meio perfil em torno do eixo." } as C,
      { t: "elemento", criar: (x, ctx) => linhaDoPerfil(x, ctx) } as C,
      erro("perfil", erros),
      { t: "elemento", criar: (x, ctx) => linhaDaProporcao(x, ctx) } as C,
      ...num("Comprimento", "comprimento", { min: 0, passo: 10, aoMudar: (x, ctx, campo) => medidaMudou("comprimento", x, ctx, campo) }),
      ...num("Diâmetro máximo", "diametro", { min: 0, passo: 5, aoMudar: (x, ctx, campo) => medidaMudou("diametro", x, ctx, campo) }),
    ] }] : []),
    ...(f.modo === "extrusao" ? [{ titulo: "Extrusão", campos: [
      { t: "elemento", criar: (x) => linhaDoEsboco(x, o) } as C,
      erro("esboco", erros),
      // o comprimento é o mesmo da revolução: ao voltar para ela, o diâmetro já está na proporção
      ...num("Comprimento", "comprimento", { min: 0, passo: 10, aoMudar: (x, ctx, campo) => medidaMudou("comprimento", x, ctx, campo) }),
      { t: "info", texto: () => "Esboço da seção (plano YZ): sai para trás. Esboço de lado ou de cima: metade para cada lado do plano." } as C,
    ] }] : []),
    { titulo: "Posição", campos: [
      ...num("X (para trás)", "pose.x", { passo: 10 }),
      ...num("Y (para cima)", "pose.y", { passo: 10 }),
      ...num("Z (envergadura)", "pose.z", { passo: 10 }),
      ...num("Giro em torno de X", "pose.giro", { un: "°", min: -180, max: 180, passo: 5 }),
      { t: "check", rot: "Espelhar em Z = 0 (dois booms)", cam: "espelhar" },
    ] },
  ] };
}
