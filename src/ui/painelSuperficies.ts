// Caixas "Superfícies móveis" do painel da Asa (docs/funcional/aeronave.md, A10): lista, uma caixa por superfície e a
// recusa do motor ao lado do campo. As contas (valores que cabem, conferência sem kernel) são de
// src/aeronave/telaSuperficies.ts; o desenho em planta é o de painelAsa.ts.

import type { CursoSuperficie } from "../kernel/regenerar";
import type { AsaCalculada } from "../aerofolios/asa";
import { conferirNaTela, ehChapa, fechaAoContrario, usaAvanco, limitesDoTipo, cordaDoTipo, mudarTipo, nomeDoTipo, novaSuperficie, semiEnvergadura, textoDaFaixa, tiposOferecidos, FOLGA_MIN, type Conferencia } from "../aeronave/telaSuperficies";
import { FOLGA_MAX } from "../aeronave/superficies";
import type { Superficie, TipoSuperficie } from "../aeronave/tipos";
import type { FeatureAsa } from "../model";
import type { Caixa, Campo, ContextoFormulario } from "./formulario";

type C = Campo<FeatureAsa>;

export interface TelaDaAsa {
  calculada?: AsaCalculada;
  guiada: boolean;
  /** curso livre das móveis cortadas na última reconstrução (`resultado.superficies`), para a asa guiada */
  cursos?: CursoSuperficie[];
}

export function botao(texto: string, titulo: string, fazer: () => void, desligado = false): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = texto;
  b.title = titulo;
  b.setAttribute("aria-label", titulo);
  b.disabled = desligado;
  b.onclick = fazer;
  return b;
}

export function paragrafo(texto: string, classe: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = classe;
  p.textContent = texto;
  return p;
}

const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }).replace("-", "−");

/** Rola o painel até a caixa do título (abrindo se estiver recolhida). */
export function irParaCaixa(titulo: string, ctx: ContextoFormulario) {
  if (ctx.recolhidas.delete(titulo)) ctx.redesenhar?.();
  const alvo = [...document.querySelectorAll<HTMLElement>("#painel-comando .pc-caixa-titulo")].find((t) => t.querySelector("span")?.textContent === titulo);
  alvo?.scrollIntoView({ block: "start", behavior: "smooth" });
}

export const tituloDaCaixa = (s: Pick<Superficie, "tipo" | "id">) => `${nomeDoTipo(s.tipo)} ${s.id}`;

// ---------- equações ----------

const CAMPOS_COM_EQUACAO = ["de", "ate", "corda", "posicao", "folga", "deflexao", "avanco", "descida"] as const;

/** Tira a superfície `i`; as equações das que vêm depois sobem uma posição junto. */
export function removerSuperficie(f: FeatureAsa, i: number, ctx: ContextoFormulario) {
  const lista = f.superficies ?? [], n = lista.length;
  const eqs = lista.map((_, k) => CAMPOS_COM_EQUACAO.map((c) => ctx.equacao(`superficies.${k}.${c}`)));
  lista.splice(i, 1);
  eqs.splice(i, 1);
  for (let k = i; k < n; k++) CAMPOS_COM_EQUACAO.forEach((c, j) => ctx.definirEquacao(`superficies.${k}.${c}`, eqs[k]?.[j] ?? null));
  if (lista.length) f.superficies = lista;
  else delete f.superficies;
  ctx.aoMudar(true);
}

// ---------- o que aparece ao lado de cada campo ----------

/** Em qual campo da superfície a mensagem do motor mora. */
export function campoDaMensagem(t: string): "ate" | "corda" | "folga" | "deflexao" | "avanco" | "descida" {
  // a da descida também fala em avanço e em encostar: vem primeiro
  if (/a descida vai/.test(t)) return "descida";
  if (/o avanço vai/.test(t)) return "avanco";
  if (/a folga vai|Aumente a folga/.test(t)) return /encosta/.test(t) ? "deflexao" : "folga";
  if (/deflexão|encosta na asa/.test(t)) return "deflexao";
  if (/a corda|a corda da superfície|articulação do freio|perfil tem só|perfil é fino/.test(t)) return "corda";
  return "ate";
}

const textoDoCurso = (l: [number, number]) => `Gira sem encostar de ${fmt(Math.ceil(l[0]))}° a ${fmt(Math.floor(l[1]))}°.`;

const medida = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 }).replace("-", "−");

/** Avanço e descida vazios valem o calculado: ele aparece dentro do campo e serve de partida ao − e +. */
function preencherCalculados(painel: HTMLElement, f: FeatureAsa, c: Conferencia | null) {
  for (const [i, s] of (f.superficies ?? []).entries()) {
    if (!usaAvanco(s.tipo)) continue;
    for (const k of ["avanco", "descida"] as const) {
      const inp = painel.querySelector<HTMLInputElement>(`input[data-cam="superficies.${i}.${k}"]`);
      if (!inp) continue;
      const v = c?.posicoes.get(s.id)?.[k];
      // só o número: entre o −, o + e a calculadora não cabe mais que isso no tablet
      inp.placeholder = v !== undefined ? v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }).replace("-", "−") : "";
      if (v !== undefined) inp.dataset.calculado = String(Math.round(v * 100) / 100);
      else delete inp.dataset.calculado;
    }
  }
}

/** Recusas, avisos, curso, frestas e valores calculados nos lugares deles; chamada a cada tecla. */
export function preencherMensagens(painel: HTMLElement, f: FeatureAsa, t: TelaDaAsa) {
  const lugares = [...painel.querySelectorAll<HTMLElement>("[data-sup]")];
  if (!lugares.length) return;
  const c = conferirNaTela(f, t.guiada);
  preencherCalculados(painel, f, c);
  for (const e of lugares) {
    const id = Number(e.dataset.sup), campo = e.dataset.campo!;
    e.replaceChildren();
    if (!c) {
      if (campo === "frestas") e.append(paragrafo("Asa guiada por curvas: avanço, descida e frestas são calculados na reconstrução e não aparecem aqui.", "dica"));
      if (campo !== "curso") continue;
      const curso = t.cursos?.find((x) => x.id === id)?.livre;
      e.append(paragrafo(curso ? textoDoCurso(curso) : "Asa guiada por curvas: o curso livre aparece depois da reconstrução, se a superfície couber (senão, o motivo sai no alto do painel).", "dica"));
      continue;
    }
    const falha = c.falhas.get(id);
    if (falha && campoDaMensagem(falha) === campo) e.append(paragrafo(falha, "prop-erro"));
    for (const a of c.avisos.get(id) ?? []) if (campoDaMensagem(a) === campo) e.append(paragrafo(a, "prop-aviso"));
    const livre = c.livres.get(id);
    if (campo === "curso" && livre) e.append(paragrafo(textoDoCurso(livre), "dica"));
    const p = c.posicoes.get(id);
    if (campo === "frestas" && p) e.append(paragrafo(`Fresta: ${medida(p.frestas[0])} mm fechada · ${medida(p.frestas[1])} mm no meio do curso · ${medida(p.frestas[2])} mm estendida.`, "dica asa-sup-frestas"));
  }
  marcarLista(painel, c);
}

function marcarLista(painel: HTMLElement, c: Conferencia | null) {
  for (const b of painel.querySelectorAll<HTMLElement>("[data-item]")) {
    const id = Number(b.dataset.item), ruim = c?.falhas.has(id), avisa = !ruim && !!c?.avisos.get(id)?.length;
    b.classList.toggle("recusada", !!ruim);
    b.querySelector(".asa-sup-aviso")!.textContent = ruim ? "⚠ recusada" : avisa ? "⚠ aviso" : "";
  }
}

// ---------- caixas ----------

function lista(f: FeatureAsa, ctx: ContextoFormulario, t: TelaDaAsa): HTMLElement {
  const box = document.createElement("div");
  box.className = "asa-sup-lista";
  const desenho = document.createElement("div");
  desenho.className = "asa-desenho";
  box.append(desenho);
  const espelha = f.inteira || f.espelhar;
  for (const s of f.superficies ?? []) {
    const lado = espelha ? `dois lados, ${s.tipo === "slot" || s.ladoOposto === "igual" ? "iguais" : fechaAoContrario(s.tipo) ? "um fechado" : "contrários"}` : "um lado";
    const b = botao("", `Ir para ${tituloDaCaixa(s)}`, () => irParaCaixa(tituloDaCaixa(s), ctx));
    b.className = "asa-sup-item";
    b.dataset.item = String(s.id);
    const nome = document.createElement("strong");
    nome.textContent = tituloDaCaixa(s);
    const det = document.createElement("span");
    det.textContent = `${fmt(s.de)} a ${fmt(s.ate)} mm · ${lado}${s.deflexao ? ` · ${fmt(s.deflexao)}°` : ""}`;
    const aviso = document.createElement("em");
    aviso.className = "asa-sup-aviso";
    b.append(nome, det, aviso);
    box.append(b);
  }
  if (!f.superficies?.length) box.append(paragrafo("Nenhuma superfície. Escolha o que acrescentar: ela nasce com medidas que cabem nesta asa.", "dica"));
  const mais = document.createElement("div");
  mais.className = "asa-sup-mais";
  for (const tipo of tiposOferecidos(f)) {
    mais.append(botao(`+ ${nomeDoTipo(tipo)}`, `Acrescentar ${nomeDoTipo(tipo).toLowerCase()}`, () => {
      const s = novaSuperficie(f, tipo, t.calculada, t.guiada);
      (f.superficies ??= []).push(s);
      ctx.aoMudar(true);
      irParaCaixa(tituloDaCaixa(s), ctx);
    }));
  }
  box.append(mais);
  return box;
}

const vaga = (s: Superficie, campo: string): C => ({ t: "elemento", criar: () => {
  const e = document.createElement("div");
  e.dataset.sup = String(s.id);
  e.dataset.campo = campo;
  return e;
} });

function caixaDaSuperficie(f: FeatureAsa, s: Superficie, i: number, t: TelaDaAsa): Caixa<FeatureAsa> {
  const c = (k: string) => `superficies.${i}.${k}`, chapa = ehChapa(s.tipo), lim = limitesDoTipo(s.tipo), corda = cordaDoTipo(s.tipo);
  const tipos = tiposOferecidos(f), slot = s.tipo === "slot", comFrestas = !slot && (usaAvanco(s.tipo) || s.tipo === "flapFenda");
  if (!tipos.includes(s.tipo)) tipos.push(s.tipo);
  const semi = Math.round(semiEnvergadura(f, t.calculada) * 10) / 10;
  const campos: (C | false)[] = [
    { t: "sel", rot: "Tipo", cam: c("tipo"), opcoes: tipos.map((x) => [x, nomeDoTipo(x)] as [string, string]), aoMudar: (_, v) => mudarTipo(s, v as TipoSuperficie) },
    { t: "num", rot: `Início na envergadura (0 = raiz; ponta = ${fmt(semi)})`, cam: c("de"), un: "mm", min: 0, passo: 5 },
    { t: "num", rot: "Fim na envergadura", cam: c("ate"), un: "mm", min: 0, passo: 5 },
    vaga(s, "ate"),
    { t: "num", rot: "Corda da superfície (% da corda da asa)", cam: c("corda"), un: "%", min: corda[0], max: corda[1], passo: 5 },
    s.tipo === "freio" && { t: "num", rot: "Articulação do freio (% da corda, desde o ataque)", cam: c("posicao"), un: "%", min: 15, max: 90, passo: 5 },
    vaga(s, "corda"),
    { t: "num", rot: "Folga", cam: c("folga"), un: "mm", min: FOLGA_MIN, max: FOLGA_MAX, passo: 0.1 },
    vaga(s, "folga"),
    !slot && { t: "num", rot: chapa ? "Abertura" : `Deflexão (positivo = ${s.tipo === "slat" ? "nariz" : "bordo de fuga"} para baixo)`, cam: c("deflexao"), un: "°", min: lim[0], max: lim[1], passo: 5 },
    { t: "info", texto: () => textoDaFaixa(s.tipo) },
    vaga(s, "deflexao"),
    !slot && vaga(s, "curso"),
    usaAvanco(s.tipo) && { t: "num", rot: `Avanço na posição estendida (${s.tipo === "slat" ? "para a frente" : "para trás"}; vazio = calculado)`, cam: c("avanco"), un: "mm", passo: 1, vazio: true },
    usaAvanco(s.tipo) && vaga(s, "avanco"),
    usaAvanco(s.tipo) && { t: "num", rot: "Descida na posição estendida (vazio = calculada)", cam: c("descida"), un: "mm", passo: 1, vazio: true },
    usaAvanco(s.tipo) && vaga(s, "descida"),
    usaAvanco(s.tipo) && { t: "info", texto: () => "Em cinza, no campo vazio: o valor calculado. Digite para mudar; apague para voltar a ele." },
    comFrestas && vaga(s, "frestas"),
    !slot && !!(f.inteira || f.espelhar) && { t: "sel", rot: "Do outro lado da asa", cam: c("ladoOposto"), opcoes: [["igual", "Deflete igual"], ["contrario", fechaAoContrario(s.tipo) ? "Fica fechado" : "Deflete ao contrário"]] },
    { t: "elemento", criar: (x, ctx) => {
      const b = botao("Remover", `Remover ${tituloDaCaixa(s)}`, () => removerSuperficie(x, i, ctx));
      b.className = "largo asa-largo";
      return b;
    } },
  ];
  return { titulo: tituloDaCaixa(s), campos: campos.filter((x): x is C => !!x) };
}

/** A caixa da lista (recolhida enquanto não houver nenhuma) e uma por superfície. */
export function caixasDasSuperficies(f: FeatureAsa, t: TelaDaAsa): Caixa<FeatureAsa>[] {
  return [
    { titulo: "Superfícies móveis", campos: [{ t: "elemento", criar: (x, ctx) => lista(x, ctx, t) }] },
    ...(f.superficies ?? []).map((s, i) => caixaDaSuperficie(f, s, i, t)),
  ];
}
