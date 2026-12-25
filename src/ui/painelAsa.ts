// Painel da Asa (docs/funcional/aerofolios.md §7): campos gerais, curvas que guiam a planta, tabela de estações
// (uma caixa por estação) e valores calculados ao vivo. O esquema é refeito a cada desenho, então o número de caixas
// acompanha a tabela. Os campos usam o caminho com índice ("estacoes.1.corda"): equações e calculadora vêm de graça.

import { converterModo, idEstacao, mm, planta, usarPerfil, valoresAsa, valoresDaPlanta, type AsaCalculada, type PlantaEstacao } from "../aerofolios/asa";
import { CAMPOS_PLANTA, conferirPlanta, distribuirTorcao, PLANTAS, plantaPadrao, tabelaDaPlanta, type ParamPlanta, type TipoPlanta } from "../aerofolios/atalhosAsa";
import { CONDICAO_PADRAO, type CondicaoVoo } from "../aerofolios/voo";
import type { EstacaoAsa, FeatureAsa, Referencia } from "../model";
import type { Caixa, Campo, ContextoFormulario, Esquema } from "./formulario";

type C = Campo<FeatureAsa>;

/** a curva escolhida ainda existe antes da asa (senão vale a tabela, e o campo volta a aparecer) */
type Existe = (r: Referencia | undefined) => boolean;

// ---------- linhas da tabela, com as equações junto ----------

type Expressoes = Partial<Record<keyof EstacaoAsa, string>>;
interface Linha {
  e: EstacaoAsa;
  x: Expressoes;
}
const COM_EQUACAO = ["corda", "posicao", "recuo", "enflechamento", "altura", "diedro", "torcao", "eixoTorcao", "espessura"] as const;
/** o que anda com a estação ao reordenar; a posição, o recuo e a altura são do lugar */
const DA_ESTACAO = ["id", "perfil", "corda", "torcao", "eixoTorcao", "espessura"] as const;

function mexerNaTabela(f: FeatureAsa, ctx: ContextoFormulario, mexer: (l: Linha[]) => void) {
  const l = f.estacoes.map((e, i): Linha => ({ e, x: Object.fromEntries(COM_EQUACAO.flatMap((c) => {
    const eq = ctx.equacao(`estacoes.${i}.${c}`);
    return eq ? [[c, eq]] : [];
  })) }));
  const antes = l.length;
  mexer(l);
  f.estacoes = l.map((x) => x.e);
  f.perfis = f.perfis.filter((p) => f.estacoes.some((e) => e.perfil === p.id));
  for (let i = 0; i < Math.max(antes, l.length); i++) for (const c of COM_EQUACAO) ctx.definirEquacao(`estacoes.${i}.${c}`, l[i]?.x[c] ?? null);
  ctx.aoMudar(true);
}

function trocarLinhas(l: Linha[], i: number, j: number) {
  const trocar = <T extends object>(a: T, b: T, k: keyof T) => {
    [a[k], b[k]] = [b[k], a[k]];
  };
  for (const k of DA_ESTACAO) {
    trocar(l[i].e, l[j].e, k);
    trocar(l[i].x, l[j].x, k);
  }
}

/** Estação nova depois da `i`: no meio do painel seguinte, ou meio painel além da ponta. */
function novaEstacao(f: FeatureAsa, i: number): EstacaoAsa {
  const es = f.estacoes, pl = planta(f), id = idEstacao(es), r2 = (v: number) => Math.round(v * 100) / 100;
  const ultima = i === es.length - 1, a = es[i], b = ultima ? es[i - 1] : es[i + 1], [pa, pb] = ultima ? [pl[i], pl[i - 1]] : [pl[i], pl[i + 1]];
  // além da ponta: continua a reta do último painel, com a mesma corda
  const t = ultima ? -0.5 : 0.5, em = (u: number, v: number) => r2(u + (v - u) * t);
  return {
    ...a, id, posicao: em(pa.z, pb.z), recuo: em(pa.x, pb.x), altura: em(pa.y, pb.y),
    enflechamento: es[ultima ? i : i + 1].enflechamento, diedro: es[ultima ? i : i + 1].diedro,
    ...(ultima ? {} : { corda: em(a.corda, b.corda), torcao: em(a.torcao, b.torcao), eixoTorcao: em(a.eixoTorcao, b.eixoTorcao), espessura: em(a.espessura, b.espessura) }),
  };
}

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

function linhaDoPerfil(f: FeatureAsa, i: number, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div");
  box.className = "campo asa-perfil";
  const rot = document.createElement("span");
  rot.className = "campo-rotulo";
  rot.textContent = "Perfil";
  const nome = f.perfis.find((p) => p.id === f.estacoes[i].perfil)?.nome ?? "(escolha)";
  const b = botao(nome, `Trocar o perfil da estação ${i + 1}`, () => void (async () => {
    const { abrirSeletorPerfis } = await import("./seletorPerfis");
    const naca = /^NACA (\d{4,5})$/.exec(nome)?.[1];
    const p = await abrirSeletorPerfis(naca ? { selecionado: `naca:${naca}` } : {});
    if (!p || !f.estacoes[i]) return;
    usarPerfil(f, i, p);
    ctx.aoMudar(true);
  })());
  box.append(rot, b);
  return box;
}

function botoesDaEstacao(f: FeatureAsa, i: number, ctx: ContextoFormulario): HTMLElement {
  const n = f.estacoes.length, box = document.createElement("div");
  box.className = "asa-botoes";
  const tabela = (m: (l: Linha[]) => void) => () => mexerNaTabela(f, ctx, m);
  box.append(
    botao("↑", "Trocar com a estação de antes (perfil, corda, torção com o eixo e espessura; a posição fica)", tabela((l) => trocarLinhas(l, i, i - 1)), !i),
    botao("↓", "Trocar com a estação de depois (perfil, corda, torção com o eixo e espessura; a posição fica)", tabela((l) => trocarLinhas(l, i, i + 1)), i === n - 1),
    botao("+ Estação", i === n - 1 ? "Nova estação além da ponta" : "Nova estação no meio do painel seguinte", tabela((l) => l.splice(i + 1, 0, { e: novaEstacao(f, i), x: {} }))),
    botao("Remover", i ? `Remover a estação ${i + 1}` : "A raiz não pode ser removida: troque com a de depois antes", tabela((l) => l.splice(i, 1)), !i || n < 3),
  );
  return box;
}

/** Condição de voo da janela de perfis (mesma chave de `seletorPerfis.ts`). */
function condicaoDeVoo(): CondicaoVoo {
  try {
    return { ...CONDICAO_PADRAO, ...(JSON.parse(localStorage.getItem("wj:aerofolios") ?? "null") as { voo?: Partial<CondicaoVoo> } | null)?.voo };
  } catch {
    return CONDICAO_PADRAO;
  }
}

const SVG = "http://www.w3.org/2000/svg";
function no(tag: string, atributos: Record<string, string | number>, texto?: string): SVGElement {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  if (texto !== undefined) e.textContent = texto;
  return e;
}

/** Planta vista de cima (e, com diedro, de frente), das estações: desenho leve, na hora, sem o kernel. */
function vistaDaPlanta(pl: PlantaEstacao[], inteira: boolean, numerar: boolean): SVGElement {
  const x0 = pl[0].x, z0 = pl[0].z, y0 = pl[0].y, L = Math.max(1e-6, pl[pl.length - 1].z - z0);
  const meia = pl.map((e) => ({ z: e.z - z0, x: e.x - x0, corda: e.corda, y: e.y - y0 }));
  const lados = inteira ? [-1, 1] : [1], minX = Math.min(...meia.map((e) => e.x)), maxX = Math.max(...meia.map((e) => e.x + e.corda));
  const largura = (inteira ? 2 : 1) * L, W = 300, k = (W - 16) / largura, alto = (maxX - minX) * k;
  const px = (z: number, lado: number) => 8 + (inteira ? L + lado * z : z) * k, py = (x: number) => 14 + (x - minX) * k;
  const temDiedro = meia.some((e) => Math.abs(e.y) > L / 500), hY = temDiedro ? Math.max(...meia.map((e) => Math.abs(e.y))) * k : 0;
  const H = alto + 24 + (temDiedro ? hY + 22 : 0);
  const s = no("svg", { viewBox: `0 0 ${W} ${Math.ceil(H)}`, class: "asa-planta", role: "img", "aria-label": "Planta da asa vista de cima" });
  for (const lado of lados) {
    const pts = [...meia.map((e) => `${px(e.z, lado)},${py(e.x)}`), ...[...meia].reverse().map((e) => `${px(e.z, lado)},${py(e.x + e.corda)}`)];
    s.append(no("polygon", { points: pts.join(" "), class: "asa-planta-contorno" }));
  }
  // números sem embolar: só a 14 unidades do anterior, e a ponta sempre (as estações se juntam perto dela)
  const fimX = px(meia[meia.length - 1].z, 1);
  let ultimo = -Infinity;
  meia.forEach((e, i) => {
    for (const lado of lados) s.append(no("line", { x1: px(e.z, lado), x2: px(e.z, lado), y1: py(e.x), y2: py(e.x + e.corda), class: "asa-planta-estacao" }));
    const x = px(e.z, 1);
    if (numerar && (i === meia.length - 1 || (x - ultimo >= 14 && fimX - x >= 14))) {
      ultimo = x;
      s.append(no("text", { x, y: 10, class: "asa-planta-num" }, String(i + 1)));
    }
  });
  if (temDiedro) {
    const base = alto + 24 + hY + 8;
    for (const lado of lados) s.append(no("polyline", { points: meia.map((e) => `${px(e.z, lado)},${base - e.y * k}`).join(" "), class: "asa-planta-frente" }));
    s.append(no("text", { x: 8, y: alto + 28, class: "asa-planta-num", "text-anchor": "start" }, "de frente"));
  }
  return s;
}

/** Preenche a planta e os valores; chamada de novo a cada tecla e a cada reconstrução. */
export function preencherValoresAsa(box: HTMLElement, f: FeatureAsa, calculada: AsaCalculada | undefined, existe: Existe) {
  const guiada = f.guiada && [f.curvaAtaque, f.curvaFuga, f.curvaDiedro].some(existe);
  const voo = condicaoDeVoo(), num = (v: number, c = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: c, minimumFractionDigits: c });
  box.replaceChildren();
  if (guiada && !calculada) return void box.append("Calculando pelas curvas…");
  const v = guiada ? valoresDaPlanta(calculada!.estacoes, voo) : valoresAsa(f, voo);
  const linhas: [string, string, string?][] = [
    ["Envergadura", mm(v.envergadura)],
    ["Área", `${num(v.area / 1e4, 2)} dm²`],
    ["Alongamento", num(v.alongamento, 2)],
    ["Corda média", mm(v.cordaMedia), "Corda média aerodinâmica"],
    ["¼ da corda média", `x ${mm(v.quartoMedia[0])}`, "A partir do bordo de ataque da raiz, sem torção nem incidência"],
    ["Afilamento", num(v.afilamento, 2), "Corda da ponta ÷ corda da raiz"],
    ["Enflechamento", `${num(v.enflechamento, 1)}°`, "No 1/4 da corda, da raiz à ponta"],
    ...(v.reynolds ? [["Reynolds", `${num(v.reynolds.raiz / 1000)} · ${num(v.reynolds.media / 1000)} · ${num(v.reynolds.ponta / 1000)} mil`, "Na raiz, na corda média e na ponta"] as [string, string, string]] : []),
  ];
  if (!v.area || !Number.isFinite(v.alongamento)) return void box.append("Confira a tabela de estações.");
  const pl = guiada ? calculada!.estacoes : planta(f);
  if (pl.length > 1 && pl[pl.length - 1].z > pl[0].z) box.append(vistaDaPlanta(pl, f.inteira && !f.vertical, !guiada));
  const dl = document.createElement("dl");
  for (const [r, t, dica] of linhas) {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = r;
    dd.textContent = t;
    if (dica) dt.title = dd.title = dica;
    dl.append(dt, dd);
  }
  const nota = document.createElement("p");
  nota.className = "dica";
  nota.textContent = `Da asa inteira. Reynolds (raiz · média · ponta) a ${num(voo.velocidade, 1)} m/s, ${num(voo.altitude)} m e ${num(voo.temperatura)} °C, a condição da janela de perfis.` +
    (guiada ? ` ${calculada!.estacoes.length} estações geradas, a até ${num(calculada!.desvio, 3)} mm das curvas; a ponta é ${calculada!.limite ? `o fim da curva ${calculada!.limite}` : "a envergadura digitada"}.` : "");
  box.append(dl, nota);
}

// ---------- atalhos (só preenchem a tabela) ----------

interface Atalhos {
  tipo: TipoPlanta;
  /** o que o Johann digitou; o resto vem da asa atual */
  planta: Partial<ParamPlanta>;
  torcaoRaiz?: number;
  torcaoPonta?: number;
  feito?: string;
}
const atalhos = new WeakMap<FeatureAsa, Atalhos>();
function estadoDosAtalhos(f: FeatureAsa): Atalhos {
  let a = atalhos.get(f);
  if (!a) atalhos.set(f, (a = { tipo: "trapezoidal", planta: {} }));
  return a;
}

const ROTULO_PLANTA: Record<Exclude<keyof ParamPlanta, "tipo">, [string, string]> = {
  comprimento: ["Comprimento (raiz → ponta)", "mm"],
  cordaRaiz: ["Corda na raiz", "mm"],
  cordaPonta: ["Corda na ponta", "mm"],
  enflechamento: ["Enflechamento no ¼ da corda", "°"],
  quebra: ["Parte reta até (% do comprimento)", "%"],
  estacoes: ["Estações (8 a 40)", ""],
};
const ROTULO_CAMPO: Record<(typeof COM_EQUACAO)[number], string> = {
  corda: "corda", posicao: "posição", recuo: "recuo", enflechamento: "enflechamento", altura: "altura", diedro: "diedro",
  torcao: "torção", eixoTorcao: "eixo da torção", espessura: "espessura",
};

/** As linhas da tabela nova, e os campos ligados a variável ou expressão que viram número (valor diferente). */
function linhasNovas(f: FeatureAsa, ctx: ContextoFormulario, estacoes: EstacaoAsa[], origem: (number | undefined)[]): { linhas: Linha[]; perdidos: string[] } {
  const perdidos: string[] = [], guardados = new Set<string>();
  const linhas = estacoes.map((e, i): Linha => {
    const j = origem[i], x: Expressoes = {};
    if (j !== undefined)
      for (const c of COM_EQUACAO) {
        const eq = ctx.equacao(`estacoes.${j}.${c}`);
        if (eq && Math.abs(Number(e[c]) - Number(f.estacoes[j][c])) < 1e-6) {
          x[c] = eq;
          guardados.add(`${j}.${c}`);
        }
      }
    return { e, x };
  });
  f.estacoes.forEach((_, i) => {
    for (const c of COM_EQUACAO) if (ctx.equacao(`estacoes.${i}.${c}`) && !guardados.has(`${i}.${c}`)) perdidos.push(`${ROTULO_CAMPO[c]} da estação ${i + 1}`);
  });
  return { linhas, perdidos };
}

function aplicarLinhas(f: FeatureAsa, ctx: ContextoFormulario, novas: Linha[], geral: () => void) {
  geral();
  mexerNaTabela(f, ctx, (l) => void l.splice(0, l.length, ...novas));
}

const textoPerdidos = (p: string[]) => `⚠ Vira número (hoje ligado a variável ou expressão): ${p.join(", ")}. ↶ (Ctrl+Z) desfaz tudo.`;

/** Campo numérico de atalho (a calculadora entra sozinha); guarda no estado, não na peça. */
function campoAtalho(rot: string, un: string, valor: number, ctx: ContextoFormulario, gravar: (v: number) => void): HTMLElement {
  const l = document.createElement("label");
  l.className = "campo";
  const r = document.createElement("span");
  r.className = "campo-rotulo";
  r.textContent = rot;
  const g = document.createElement("div");
  g.className = "num asa-num";
  const inp = document.createElement("input");
  inp.inputMode = "decimal";
  inp.value = Number.isFinite(valor) ? String(Math.round(valor * 100) / 100).replace(".", ",") : "";
  inp.onkeydown = (e) => e.stopPropagation();
  inp.oninput = inp.onchange = () => gravar(inp.value.trim() ? ctx.avaliar(inp.value) : NaN);
  const u = document.createElement("span");
  u.className = "unidade";
  u.textContent = un;
  g.append(inp, u);
  l.append(r, g);
  return l;
}

function avisoELinha(texto: string, classe: string): HTMLElement {
  const p = document.createElement("p");
  p.className = classe;
  p.textContent = texto;
  return p;
}

function caixaDaPlanta(f: FeatureAsa, ctx: ContextoFormulario, guiada: boolean): HTMLElement {
  const est = estadoDosAtalhos(f), box = document.createElement("div");
  box.className = "asa-atalho";
  const desenhar = () => {
    const p: ParamPlanta = { ...plantaPadrao(f, est.tipo), ...est.planta, tipo: est.tipo };
    const l = document.createElement("label");
    l.className = "campo";
    const rot = document.createElement("span");
    rot.className = "campo-rotulo";
    rot.textContent = "Planta";
    const sel = document.createElement("select");
    for (const [v, t] of PLANTAS) sel.add(new Option(t, v, false, v === est.tipo));
    sel.onchange = () => {
      est.tipo = sel.value as TipoPlanta;
      delete est.planta.cordaPonta; // a proporção da ponta muda com a planta
      delete est.planta.enflechamento;
      est.feito = undefined;
      desenhar();
    };
    l.append(rot, sel);
    const situacao = document.createElement("div");
    const preencher = botao("Preencher a tabela", "Substitui as estações pela planta escolhida", () => {
      const q: ParamPlanta = { ...plantaPadrao(f, est.tipo), ...est.planta, tipo: est.tipo };
      if (conferirPlanta(q)) return;
      const t = tabelaDaPlanta(f, q), { linhas } = linhasNovas(f, ctx, t.estacoes, t.origem);
      est.feito = `Tabela preenchida (${linhas.length} estações). ↶ (Ctrl+Z) desfaz.`;
      aplicarLinhas(f, ctx, linhas, () => {
        f.modoEnflechamento = "recuo";
        f.modoDiedro = "altura";
        f.guiada = false;
      });
    });
    preencher.className = "largo asa-largo";
    const conferir = () => {
      const q: ParamPlanta = { ...plantaPadrao(f, est.tipo), ...est.planta, tipo: est.tipo };
      const erro = conferirPlanta(q);
      preencher.disabled = !!erro;
      situacao.replaceChildren();
      if (erro) return void situacao.append(avisoELinha(erro, "prop-erro"));
      const t = tabelaDaPlanta(f, q), { perdidos } = linhasNovas(f, ctx, t.estacoes, t.origem);
      if (guiada) situacao.append(avisoELinha("⚠ Desliga “Guiar por curvas”: a planta passa a vir da tabela.", "prop-aviso"));
      if (perdidos.length) situacao.append(avisoELinha(textoPerdidos(perdidos), "prop-aviso"));
      if (est.feito) situacao.append(avisoELinha(est.feito, "dica"));
    };
    box.replaceChildren(l, ...CAMPOS_PLANTA[est.tipo].map((c) => campoAtalho(ROTULO_PLANTA[c][0], ROTULO_PLANTA[c][1], p[c], ctx, (v) => {
      est.planta[c] = v;
      est.feito = undefined;
      conferir();
    })), situacao, preencher);
    conferir();
  };
  desenhar();
  return box;
}

function caixaDaTorcao(f: FeatureAsa, ctx: ContextoFormulario, calculada: AsaCalculada | undefined, guiada: boolean): HTMLElement {
  const est = estadoDosAtalhos(f), box = document.createElement("div"), situacao = document.createElement("div");
  box.className = "asa-atalho";
  const n = f.estacoes.length - 1;
  const raiz = () => est.torcaoRaiz ?? f.estacoes[0].torcao, ponta = () => est.torcaoPonta ?? f.estacoes[n].torcao;
  const nova = () => {
    // na asa guiada a ponta é onde as curvas acabam
    const fim = guiada && calculada ? calculada.estacoes[calculada.estacoes.length - 1].z - calculada.estacoes[0].z : f.estacoes[n].posicao;
    const t = distribuirTorcao(f.estacoes.map((e, i) => (i === n ? fim : e.posicao)), raiz(), ponta());
    return linhasNovas(f, ctx, f.estacoes.map((e, i) => ({ ...e, torcao: t[i] })), f.estacoes.map((_, i) => i));
  };
  const distribuir = botao("Distribuir torção", "Preenche a torção de todas as estações em linha reta pela posição", () => {
    if (!Number.isFinite(raiz()) || !Number.isFinite(ponta())) return;
    const { linhas } = nova();
    est.feito = "Torção distribuída. Cada estação continua editável. ↶ (Ctrl+Z) desfaz.";
    aplicarLinhas(f, ctx, linhas, () => {});
  });
  distribuir.className = "largo asa-largo";
  const conferir = () => {
    const ok = Number.isFinite(raiz()) && Number.isFinite(ponta()) && Math.abs(raiz()) <= 90 && Math.abs(ponta()) <= 90;
    distribuir.disabled = !ok;
    situacao.replaceChildren();
    if (!ok) return void situacao.append(avisoELinha("Os ângulos vão de −90° a 90°.", "prop-erro"));
    const { perdidos } = nova();
    if (perdidos.length) situacao.append(avisoELinha(textoPerdidos(perdidos), "prop-aviso"));
    if (est.feito?.startsWith("Torção")) situacao.append(avisoELinha(est.feito, "dica"));
  };
  box.append(
    campoAtalho("Torção na raiz (positivo = nariz para cima)", "°", raiz(), ctx, (v) => { est.torcaoRaiz = v; est.feito = undefined; conferir(); }),
    campoAtalho("Torção na ponta", "°", ponta(), ctx, (v) => { est.torcaoPonta = v; est.feito = undefined; conferir(); }),
    avisoELinha("As estações do meio saem em linha reta pela posição na envergadura. O eixo da torção não muda.", "dica"),
    situacao,
    distribuir,
  );
  conferir();
  return box;
}

/** Botões com o número de cada estação: rolam o painel até a caixa dela. */
function irParaEstacao(f: FeatureAsa): HTMLElement {
  const box = document.createElement("div");
  box.className = "asa-indice";
  f.estacoes.forEach((_, i) => {
    const b = botao(String(i + 1), `Ir para a estação ${i + 1}`, () => {
      const alvo = [...document.querySelectorAll<HTMLElement>("#painel-comando .pc-caixa-titulo")].find((t) => t.textContent?.includes(`Estação ${i + 1}${i ? (i === f.estacoes.length - 1 ? " (ponta)" : "") : " (raiz)"}`));
      alvo?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    box.append(b);
  });
  return box;
}

// ---------- esquema ----------

export function esquemaAsa(f: FeatureAsa, esbocosAntes: [string, string][], calculada?: AsaCalculada): Esquema<FeatureAsa> {
  const existe: Existe = (r) => r?.tipo === "esboco" && esbocosAntes.some(([id]) => id === r.id);
  const pela = (r: Referencia | undefined) => f.guiada && existe(r);
  const guiada = [f.curvaAtaque, f.curvaFuga, f.curvaDiedro].some(pela);
  const n = f.estacoes.length, dica = "Toque o esboço na árvore (botão no canto da vista)";
  const modo = (cam: "modoEnflechamento" | "modoDiedro") => (_: FeatureAsa, v: string) => converterModo(f, cam, v);
  const estacao = (i: number): Caixa<FeatureAsa> => {
    const c = (k: keyof EstacaoAsa) => `estacoes.${i}.${k}`, ponta = i === n - 1;
    const campos: (C | false)[] = [
      { t: "elemento", criar: (x, ctx) => linhaDoPerfil(x, i, ctx) },
      !pela(f.curvaFuga) && { t: "num", rot: "Corda", cam: c("corda"), un: "mm", min: 0.1, passo: 5 },
      i > 0 && !(guiada && ponta) && { t: "num", rot: "Posição na envergadura", cam: c("posicao"), un: "mm", min: 0, passo: 10 },
      guiada && ponta && { t: "info", texto: () => "A ponta fica onde as curvas acabam (ou na envergadura máxima)." },
      i > 0 && !pela(f.curvaAtaque) && (f.modoEnflechamento === "recuo"
        ? { t: "num", rot: "Recuo do bordo de ataque", cam: c("recuo"), un: "mm", passo: 5 }
        : { t: "num", rot: "Enflechamento no ¼ da corda", cam: c("enflechamento"), un: "°", min: -85, max: 85 }),
      i > 0 && !pela(f.curvaDiedro) && (f.modoDiedro === "altura"
        ? { t: "num", rot: "Altura (diedro)", cam: c("altura"), un: "mm", passo: 5 }
        : { t: "num", rot: "Diedro do painel", cam: c("diedro"), un: "°", min: -85, max: 85 }),
      { t: "num", rot: "Torção (positivo = nariz para cima)", cam: c("torcao"), un: "°", min: -90, max: 90, passo: 0.5 },
      { t: "num", rot: "Eixo da torção (% da corda)", cam: c("eixoTorcao"), un: "%", min: 0, max: 100, passo: 5 },
      { t: "num", rot: "Espessura do perfil", cam: c("espessura"), un: "%", min: 1, passo: 5 },
      { t: "elemento", criar: (x, ctx) => botoesDaEstacao(x, i, ctx) },
    ];
    return { titulo: `Estação ${i + 1}${i ? (ponta ? " (ponta)" : "") : " (raiz)"}`, campos: campos.filter((x): x is C => !!x) };
  };
  return { titulo: "Asa", caixas: [
    { titulo: "Geral", campos: [
      { t: "check", rot: "Asa inteira (espelhada na raiz)", cam: "inteira" },
      { t: "check", rot: "Vertical (deriva, para cima)", cam: "vertical" },
      { t: "num", rot: "Incidência", cam: "incidencia", un: "°", min: -90, max: 90, passo: 0.5 },
      { t: "num", rot: "Espessura mínima do bordo de fuga (0 = original)", cam: "fugaMinima", un: "mm", min: 0, passo: 0.1 },
      { t: "sel", rot: "Ponta", cam: "ponta", opcoes: [["reta", "Reta"], ["arredondada", "Arredondada (soma meia espessura)"]] },
      { t: "sel", rot: "Transição entre estações", cam: "transicao", opcoes: [["regrada", "Regrada (reta entre estações)"], ["suave", "Suave (pode sair da planta)"]] },
      { t: "check", rot: "Mesclar resultado", cam: "mesclar" },
    ] },
    { titulo: "Planta e valores calculados", campos: [{ t: "elemento", criar: (x) => {
      const box = document.createElement("div");
      box.className = "asa-valores";
      preencherValoresAsa(box, x, calculada, existe);
      return box;
    } }] },
    { titulo: "Atalhos de planta", campos: [{ t: "elemento", criar: (x, ctx) => caixaDaPlanta(x, ctx, guiada) }] },
    { titulo: "Distribuir torção", campos: [{ t: "elemento", criar: (x, ctx) => caixaDaTorcao(x, ctx, calculada, guiada) }] },
    { titulo: "Guiar por curvas", opcional: "guiada", campos: [
      { t: "refs", rot: "Bordo de ataque (vista de cima)", cam: "curvaAtaque", aceita: ["esboco"], multiplo: false, dica },
      { t: "refs", rot: "Bordo de fuga (vista de cima)", cam: "curvaFuga", aceita: ["esboco"], multiplo: false, dica },
      { t: "refs", rot: "Linha de diedro (vista de frente)", cam: "curvaDiedro", aceita: ["esboco"], multiplo: false, dica, cor: "azul" },
      { t: "num", rot: "Envergadura máxima, da raiz à ponta (0 = até o fim das curvas)", cam: "envergaduraMax", un: "mm", min: 0, passo: 10 },
      { t: "info", texto: (x) => `Um esboço para cada curva (spline, linhas ou arcos), da raiz à ponta. Bordos no plano ${x.vertical ? "Frontal" : "Superior"}, diedro no Lateral. Sem a curva, vale a tabela.` },
    ] },
    { titulo: "Estações", campos: [{ t: "elemento", criar: (x) => irParaEstacao(x) }] },
    ...f.estacoes.map((_, i) => estacao(i)),
    { titulo: "Tabela", campos: [
      { t: "elemento", criar: (x, ctx) => {
        const b = botao("Usar o perfil da raiz em todas", "Põe o perfil da estação 1 nas outras", () => {
          x.estacoes.forEach((e) => (e.perfil = x.estacoes[0].perfil));
          mexerNaTabela(x, ctx, () => {});
        }, x.estacoes.every((e) => e.perfil === x.estacoes[0].perfil));
        b.className = "largo asa-largo";
        return b;
      } },
      ...(pela(f.curvaAtaque) ? [] : [{ t: "sel", rot: "Enflechamento em", cam: "modoEnflechamento", opcoes: [["recuo", "Recuo do bordo de ataque (mm)"], ["angulo", "Ângulo no ¼ da corda (°)"]], aoMudar: modo("modoEnflechamento") } as C]),
      ...(pela(f.curvaDiedro) ? [] : [{ t: "sel", rot: "Diedro em", cam: "modoDiedro", opcoes: [["altura", "Altura (mm)"], ["angulo", "Ângulo do painel (°)"]], aoMudar: modo("modoDiedro") } as C]),
    ] },
  ] };
}
