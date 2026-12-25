// Painel da Asa (docs/funcional/aerofolios.md §7): campos gerais, curvas que guiam a planta, tabela de estações
// (uma caixa por estação) e valores calculados ao vivo. O esquema é refeito a cada desenho, então o número de caixas
// acompanha a tabela. Os campos usam o caminho com índice ("estacoes.1.corda"): equações e calculadora vêm de graça.

import { converterModo, idEstacao, mm, planta, usarPerfil, valoresAsa, valoresDaPlanta, type AsaCalculada } from "../aerofolios/asa";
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

/** Preenche a tabela de valores; chamada de novo a cada tecla e a cada reconstrução. */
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
    { titulo: "Valores calculados", campos: [{ t: "elemento", criar: (x) => {
      const box = document.createElement("div");
      box.className = "asa-valores";
      preencherValoresAsa(box, x, calculada, existe);
      return box;
    } }] },
    { titulo: "Guiar por curvas", opcional: "guiada", campos: [
      { t: "refs", rot: "Bordo de ataque (vista de cima)", cam: "curvaAtaque", aceita: ["esboco"], multiplo: false, dica },
      { t: "refs", rot: "Bordo de fuga (vista de cima)", cam: "curvaFuga", aceita: ["esboco"], multiplo: false, dica },
      { t: "refs", rot: "Linha de diedro (vista de frente)", cam: "curvaDiedro", aceita: ["esboco"], multiplo: false, dica, cor: "azul" },
      { t: "num", rot: "Envergadura máxima, da raiz à ponta (0 = até o fim das curvas)", cam: "envergaduraMax", un: "mm", min: 0, passo: 10 },
      { t: "info", texto: (x) => `Um esboço para cada curva (spline, linhas ou arcos), da raiz à ponta. Bordos no plano ${x.vertical ? "Frontal" : "Superior"}, diedro no Lateral. Sem a curva, vale a tabela.` },
    ] },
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
