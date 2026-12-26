// Janela "Perfis aerodinâmicos" (F2): catálogo, filtros, condição de voo, atalhos, detalhe, comparar, favoritar,
// exportar .dat e Usar. Reaproveitável: `abrirSeletorPerfis()` devolve o perfil escolhido (ou null). A Asa, o
// Corpo aerodinâmico e o esboço chamam a mesma função. docs/funcional/aerofolios.md §5.

import "./seletorPerfis.css";
import { lerIndice, lerPerfilGuardado } from "../aerofolios/armazenamento";
import { resumoImportacao, type ItemIndice } from "../aerofolios/catalogo";
import { contorno, linhaMedia, paraDat } from "../aerofolios/desenho";
import {
  aplicarAtalho, ATALHOS_NECESSIDADE, comRecente, DICA_ATALHOS, filtrar, filtrosVazios, type Filtros, type Ordem,
} from "../aerofolios/filtros";
import { FAMILIAS } from "../aerofolios/grandezas";
import { interpretarNaca } from "../aerofolios/naca";
import { NCRIT_PADRAO } from "../aerofolios/polar";
import { perfilNaca, type PerfilAero } from "../aerofolios/perfil";
import { CONDICAO_PADRAO, numerosDeVoo, type CondicaoVoo } from "../aerofolios/voo";
import type { PedidoPerfis, RespostaPerfis } from "../aerofolios/worker";
import type { MedidasDaAsa } from "../aerofolios/asa";
import { criarPainelMissao, type DadosMissao, type PainelMissao } from "./painelMissao";
import { criarPainelPolares, type SeriePerfil } from "./polaresPerfis";

export interface OpcoesSeletor {
  /** corda (mm) da estação da Asa que abriu a janela: "Usar este perfil" avisa se a missão pede corda bem diferente */
  cordaEstacaoMm?: number;
  /**
   * o Corpo aerodinâmico abre travado em simétricos. Quem passa a opção, mesmo falsa (Corpo, fuselagem, perfil no
   * esboço), não está escolhendo o perfil de uma asa: o botão "Pela missão" não aparece.
   */
  somenteSimetricos?: boolean;
  /** id a deixar marcado ao abrir */
  selecionado?: string;
}

const CHAVE = "wj:aerofolios";
const ALTURA_LINHA = 52;
/** conferidas para daltonismo (dataviz); a cor é do perfil, não da posição na lista */
const CORES = ["#2a78d6", "#eb6834", "#1baf7a", "#4a3aa7"];

interface Guardado {
  favoritos: string[];
  recentes: string[];
  voo: CondicaoVoo;
  unidadeVel: "ms" | "kmh";
  ncrit: number;
  missao?: DadosMissao;
}

function lerGuardado(): Guardado {
  const padrao: Guardado = { favoritos: [], recentes: [], voo: { ...CONDICAO_PADRAO }, unidadeVel: "ms", ncrit: NCRIT_PADRAO };
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Partial<Guardado> | null;
    return v ? { ...padrao, ...v, voo: { ...padrao.voo, ...v.voo } } : padrao;
  } catch {
    return padrao;
  }
}

const gravarGuardado = (g: Guardado) => {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(g));
  } catch {
    // sem espaço no aparelho: favoritos valem só nesta sessão
  }
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (v: number, casas = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas });
const lerNumero = (t: string): number | null => {
  const s = t.trim().replace(",", ".");
  if (!s) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

/** Índice dos NACA de fábrica, gerado no worker uma vez por página. */
let nacaDeFabrica: Promise<ItemIndice[]> | null = null;
let trabalhador: Worker | null = null;
const worker = () => (trabalhador ??= new Worker(new URL("../aerofolios/worker.ts", import.meta.url), { type: "module" }));

function pedir(p: PedidoPerfis, aoProgredir?: (feitos: number, total: number) => void, transferir: Transferable[] = []): Promise<RespostaPerfis> {
  return new Promise((ok, erro) => {
    const w = worker();
    w.onmessage = (e: MessageEvent<RespostaPerfis>) => {
      if (e.data.tipo === "progresso") return aoProgredir?.(e.data.feitos, e.data.total);
      if (e.data.tipo === "erro") return erro(new Error(e.data.mensagem));
      ok(e.data);
    };
    w.onerror = (e) => {
      trabalhador = null;
      erro(new Error(e.message || "O processamento em segundo plano falhou."));
    };
    w.postMessage(p, transferir);
  });
}

async function itensDeFabrica(): Promise<ItemIndice[]> {
  nacaDeFabrica ??= pedir({ tipo: "naca" }).then((r) => (r.tipo === "naca" ? r.itens : []));
  return nacaDeFabrica;
}

/** O perfil completo de um item: NACA pela fórmula; importado, do aparelho. */
async function perfilDoItem(id: string): Promise<PerfilAero | null> {
  return id.startsWith("naca:") ? perfilNaca(id.slice(5)) : lerPerfilGuardado(id);
}

/** Nome digitado que é um NACA fora do catálogo de fábrica ("NACA 6412", "23112"). */
function nacaDigitado(nome: string): ItemIndice | null {
  if (!/^\s*(naca[\s_-]*)?\d{4,5}\s*$/i.test(nome)) return null;
  try {
    const { digitos } = interpretarNaca(nome);
    const p = perfilNaca(digitos);
    return { id: `naca:${digitos}`, nome: p.nome, familia: p.familia, origem: "naca", grandezas: p.grandezas };
  } catch {
    return null;
  }
}

/** Desenho em escala: corda tracejada, linha média e contorno (y para cima). */
function svgPerfis(perfis: { p: PerfilAero; cor: string }[], comLinhaMedia: boolean): string {
  const todos = perfis.flatMap(({ p }) => contorno(p));
  const yMin = Math.min(0, ...todos.map((q) => q[1])) - 0.02, yMax = Math.max(0, ...todos.map((q) => q[1])) + 0.02;
  const pts = (l: [number, number][]) => l.map(([x, y]) => `${x.toFixed(5)},${(-y).toFixed(5)}`).join(" ");
  const corpo = perfis.map(({ p, cor }) =>
    `<polygon points="${pts(contorno(p))}" fill="${perfis.length === 1 ? cor + "22" : "none"}" stroke="${cor}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>` +
    (comLinhaMedia ? `<polyline points="${pts(linhaMedia(p))}" fill="none" stroke="#d9641e" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` : "")).join("");
  return `<svg class="perfil-svg" viewBox="-0.02 ${-yMax} 1.04 ${yMax - yMin}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Desenho do perfil">` +
    `<line x1="0" y1="0" x2="1" y2="0" stroke="#5e6b78" stroke-width="1" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/>${corpo}</svg>`;
}

function baixarDat(p: PerfilAero) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([paraDat(p)], { type: "application/octet-stream" }));
  a.download = `${p.nome.replace(/[\\/:*?"<>|]/g, "_")}.dat`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

let aberto: ReturnType<typeof janela> | null = null;

/** `medidas` vem junto quando o perfil é escolhido pela missão: `asaRetangular` cria a asa com elas. */
export function abrirSeletorPerfis(op: OpcoesSeletor = {}): Promise<(PerfilAero & { medidas?: MedidasDaAsa }) | null> {
  return (aberto ??= janela(op).finally(() => (aberto = null)));
}

function janela(op: OpcoesSeletor): Promise<(PerfilAero & { medidas?: MedidasDaAsa }) | null> {
  const guardado = lerGuardado();
  const favoritos = new Set(guardado.favoritos);
  let filtros: Filtros = { ...filtrosVazios(), soSimetricos: !!op.somenteSimetricos };
  let ordem: Ordem = "nome";
  let decrescente = false;
  let itens: ItemIndice[] = [];
  let visiveis: ItemIndice[] = [];
  let atual: string | null = op.selecionado ?? null;
  let perfilAtual: PerfilAero | null = null;
  const comparados = new Map<string, { p: PerfilAero; cor: string }>();
  const polares = criarPainelPolares(guardado.ncrit, (n) => {
    guardado.ncrit = n;
    gravarGuardado(guardado);
  });
  const corLivre = () => CORES.find((c) => ![...comparados.values()].some((x) => x.cor === c)) ?? CORES[0];
  const corDe = (id: string) => comparados.get(id)?.cor ?? corLivre();
  /** o perfil atual primeiro, depois os comparados, até 4 */
  const atualizarPolares = () => {
    const series: SeriePerfil[] = [];
    if (perfilAtual && atual) series.push({ id: atual, perfil: perfilAtual, cor: corDe(atual) });
    for (const [id, x] of comparados) if (id !== atual && series.length < 4) series.push({ id, perfil: x.p, cor: x.cor });
    polares.atualizar(series, numerosDeVoo(guardado.voo));
  };
  let ultimoToque = { id: "", t: 0 };

  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo perfis-fundo";
  const num_ = (id: string, rotulo: string, unidade: string, valor = "") =>
    `<label class="pf-campo"><span class="campo-rotulo">${rotulo}</span><span class="pf-num"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${valor}"/>${unidade ? `<small class="unidade">${unidade}</small>` : ""}</span></label>`;
  const veloc = () => (guardado.unidadeVel === "kmh" ? guardado.voo.velocidade * 3.6 : guardado.voo.velocidade);
  const txt = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");

  fundo.innerHTML = `
    <div class="dialogo dialogo-perfis" role="dialog" aria-modal="true" aria-labelledby="pf-titulo" tabindex="-1" data-tela="lista">
      <header class="pf-topo">
        <strong id="pf-titulo">Perfis aerodinâmicos</strong>
        <span class="pf-contagem" aria-live="polite">Carregando…</span>
        <span class="pf-espaco"></span>
        <button type="button" data-b="voltar-missao">‹ Voltar</button>
        ${op.somenteSimetricos === undefined ? `<button type="button" data-b="missao">Pela missão</button>` : ""}
        <button type="button" data-b="lista-completa">Lista completa</button>
        <button type="button" data-b="importar">Importar catálogo</button>
        <button type="button" data-b="fechar" aria-label="Fechar" title="Fechar">✕</button>
        <input type="file" data-arquivo multiple hidden accept=".zip,.dat,.txt"/>
      </header>
      <nav class="pf-telas">
        <button type="button" data-tela="filtros">Filtros</button>
        <button type="button" data-tela="lista">Lista</button>
        <button type="button" data-tela="detalhe">Detalhe</button>
      </nav>
      <div class="pf-corpo">
        <section class="pf-filtros" aria-label="Filtros">
          <h3>Escolher pela necessidade <small title="${DICA_ATALHOS}">${DICA_ATALHOS}</small></h3>
          <div class="pf-atalhos">${ATALHOS_NECESSIDADE.map((a) => `<button type="button" data-atalho="${a.id}" title="${esc(DICA_ATALHOS + (a.aviso ? `. ${a.aviso}` : ""))}">${a.rotulo}</button>`).join("")}</div>
          <p class="pf-nota" data-aviso hidden></p>
          <h3>Condição de voo</h3>
          ${num_("pf-corda", "Corda", "mm", txt(guardado.voo.cordaMm))}
          <label class="pf-campo"><span class="campo-rotulo">Velocidade</span><span class="pf-num">
            <input id="pf-vel" type="text" inputmode="decimal" autocomplete="off" value="${txt(veloc())}"/>
            <select id="pf-unvel" aria-label="Unidade da velocidade"><option value="ms">m/s</option><option value="kmh">km/h</option></select></span></label>
          ${num_("pf-alt", "Altitude", "m", txt(guardado.voo.altitude))}
          ${num_("pf-temp", "Temperatura", "°C", txt(guardado.voo.temperatura))}
          <p class="pf-re" data-re></p>
          <h3>Filtros</h3>
          <label class="pf-campo"><span class="campo-rotulo">Nome</span><span class="pf-num"><input id="pf-nome" type="search" autocomplete="off" placeholder="ex.: 2412"/></span></label>
          <label class="pf-campo"><span class="campo-rotulo">Família</span><span class="pf-num"><select id="pf-familia"><option value="">Todas</option>${FAMILIAS.map((f) => `<option>${f}</option>`).join("")}</select></span></label>
          <div class="pf-par">${num_("pf-espmin", "Espessura mín.", "%")}${num_("pf-espmax", "máx.", "%")}</div>
          <div class="pf-par">${num_("pf-arqmin", "Arqueamento mín.", "%")}${num_("pf-arqmax", "máx.", "%")}</div>
          ${num_("pf-bf", "Bordo de fuga mín. (na corda)", "mm")}
          <label class="pf-chave"><input type="checkbox" id="pf-sim" ${op.somenteSimetricos ? "checked disabled" : ""}/>Só simétricos</label>
          <label class="pf-chave"><input type="checkbox" id="pf-fav"/>Só favoritos</label>
          <label class="pf-chave"><input type="checkbox" id="pf-rec"/>Usados recentemente</label>
          <button type="button" data-b="limpar">Limpar filtros</button>
          <h3>Ordenar por</h3>
          <div class="pf-ordem">
            <select id="pf-ordem" aria-label="Ordenar por">
              <option value="nome">Nome</option><option value="espessura">Espessura</option><option value="arqueamento">Arqueamento</option>
              <option disabled>Cl máximo — em breve</option><option disabled>Menor Cd — em breve</option>
              <option disabled>Melhor Cl/Cd — em breve</option><option disabled>Menor |Cm| — em breve</option>
            </select>
            <button type="button" data-b="sentido" aria-label="Inverter a ordem" title="Crescente">↑</button>
          </div>
        </section>
        <section class="pf-lista" aria-label="Perfis">
          <div class="pf-progresso" data-progresso hidden></div>
          <div class="pf-relatorio" data-relatorio hidden></div>
          <div class="pf-rolagem" tabindex="0" role="listbox" aria-label="Lista de perfis"><div class="pf-altura"><div class="pf-linhas"></div></div></div>
          <p class="pf-vazio" hidden>Nenhum perfil com esses filtros.</p>
        </section>
        <section class="pf-detalhe" aria-label="Detalhe"></section>
      </div>
      <div class="pf-alerta" role="alertdialog" hidden><p></p><button type="button" data-b="usar-assim" class="destaque">Usar mesmo assim</button><button type="button" data-b="nao-usar">Voltar</button></div>
    </div>`;
  document.body.append(fundo);

  const dlg = fundo.querySelector<HTMLElement>(".dialogo-perfis")!;
  const q = <T extends HTMLElement>(s: string) => fundo.querySelector<T>(s)!;
  const rolagem = q(".pf-rolagem"), altura = q(".pf-altura"), linhas = q(".pf-linhas"), detalhe = q(".pf-detalhe");
  q<HTMLSelectElement>("#pf-unvel").value = guardado.unidadeVel;

  const tela = (t: string) => {
    dlg.dataset.tela = t;
    for (const b of fundo.querySelectorAll<HTMLElement>(".pf-telas button")) b.setAttribute("aria-pressed", String(b.dataset.tela === t));
  };
  tela("lista");

  // ---------- lista virtualizada ----------
  const desenharLinhas = () => {
    const n = visiveis.length;
    altura.style.height = `${n * ALTURA_LINHA}px`;
    const ini = Math.max(0, Math.floor(rolagem.scrollTop / ALTURA_LINHA) - 4);
    const fim = Math.min(n, ini + Math.ceil((rolagem.clientHeight || 600) / ALTURA_LINHA) + 8);
    linhas.style.transform = `translateY(${ini * ALTURA_LINHA}px)`;
    linhas.innerHTML = visiveis.slice(ini, fim).map((i) => {
      const g = i.grandezas;
      return `<button type="button" class="pf-linha" role="option" data-id="${esc(i.id)}" aria-selected="${i.id === atual}">
        <span class="pf-nome">${favoritos.has(i.id) ? "★ " : ""}${esc(i.nome)}</span>
        <small>${num(g.espessura)} % · ${g.simetrico ? "simétrico" : `arq. ${num(g.arqueamento)} %`}</small></button>`;
    }).join("");
  };
  let quadro = 0;
  rolagem.addEventListener("scroll", () => {
    quadro ||= requestAnimationFrame(() => {
      quadro = 0;
      desenharLinhas();
    });
  });

  const atualizarLista = (voltarAoTopo = true) => {
    const t0 = performance.now();
    const extra = nacaDigitado(filtros.nome);
    const base = extra && !itens.some((i) => i.id === extra.id) ? [extra, ...itens] : itens;
    visiveis = filtrar(base, filtros, { favoritos, recentes: guardado.recentes, cordaMm: guardado.voo.cordaMm }, ordem, decrescente);
    fundo.dataset.msFiltro = (performance.now() - t0).toFixed(2);
    q(".pf-contagem").textContent = `${visiveis.length.toLocaleString("pt-BR")} de ${base.length.toLocaleString("pt-BR")} perfis`;
    q<HTMLElement>(".pf-vazio").hidden = visiveis.length > 0 || !itens.length;
    if (voltarAoTopo) rolagem.scrollTop = 0;
    desenharLinhas();
  };

  // ---------- detalhe ----------
  const tabela = (p: PerfilAero) => {
    const g = p.grandezas, c = guardado.voo.cordaMm;
    const linha = (a: string, b: string) => `<tr><th>${a}</th><td>${b}</td></tr>`;
    return `<table class="pf-tabela">
      ${linha("Espessura máxima", `${num(g.espessura, 2)} % (${num(g.espessura * c / 100, 2)} mm) a ${num(g.posEspessura)} % da corda`)}
      ${linha("Arqueamento máximo", g.simetrico ? "0 (simétrico)" : `${num(g.arqueamento, 2)} % a ${num(g.posArqueamento!)} % da corda`)}
      ${linha("Raio do bordo de ataque", `${num(g.raioAtaque, 2)} % (${num(g.raioAtaque * c / 100, 2)} mm)`)}
      ${linha("Bordo de fuga", `${num(g.bordoFuga, 3)} % (${num(g.bordoFuga * c / 100, 2)} mm)`)}
      ${linha("Área da seção", `${num(g.area, 4)} × c² (${num(g.area * c * c, 0)} mm²)`)}
      ${linha("Centroide", `${num(100 * g.centroide[0])} % da corda; ${num(100 * g.centroide[1], 2)} % em altura`)}
      ${linha("Simétrico", g.simetrico ? "Sim" : "Não")}
      ${linha("Família", p.familia)}
      ${linha("Origem", p.origem === "naca" ? "Fórmula NACA" : "Catálogo importado")}
    </table>
    <p class="pf-nota">Medidas em mm na corda de ${txt(c)} mm.</p>
    ${p.avisos.length ? `<p class="pf-nota">Avisos: ${esc(p.avisos.join("; "))}</p>` : ""}`;
  };

  const blocoComparar = () => {
    if (!comparados.size) return "";
    const lista = [...comparados.entries()].map(([id, x]) => ({ id, ...x }));
    return `<div class="pf-comparar"><h3>Comparação (${lista.length} de 4)</h3>
      ${svgPerfis(lista.map(({ p, cor }) => ({ p, cor })), false)}
      <table class="pf-tabela pf-comp"><tr><th>Perfil</th><th>Esp.</th><th>Arq.</th><th>BF</th><th></th></tr>
      ${lista.map(({ id, p, cor }) => `<tr><th><i style="background:${cor}"></i>${esc(p.nome)}</th><td>${num(p.grandezas.espessura)} %</td><td>${num(p.grandezas.arqueamento)} %</td><td>${num(p.grandezas.bordoFuga, 2)} %</td>
        <td><button type="button" data-tirar="${esc(id)}" aria-label="Tirar ${esc(p.nome)} da comparação">✕</button></td></tr>`).join("")}
      </table></div>`;
  };

  const desenharDetalhe = () => {
    const p = perfilAtual, id = atual;
    if (!p || !id) {
      detalhe.innerHTML = `<p class="pf-nota">Toque num perfil para ver o desenho e as grandezas. Toque duas vezes para usar.</p>${blocoComparar()}`;
      return;
    }
    detalhe.innerHTML = `
      <h2>${esc(p.nome)}</h2>
      <div class="pf-desenho">${svgPerfis([{ p, cor: corDe(id) }], true)}</div>
      <p class="pf-legenda"><span class="corda">- - corda</span> <span class="media">— linha média</span></p>
      <div class="pf-acoes">
        <button type="button" class="destaque" data-b="usar">${dlg.dataset.modo === "missao" ? "Usar este perfil" : "Usar"}</button>
        <button type="button" data-b="comparar" aria-pressed="${comparados.has(id)}" ${!comparados.has(id) && comparados.size >= 4 ? "disabled" : ""}>Comparar</button>
        <button type="button" data-b="favorito" aria-pressed="${favoritos.has(id)}">${favoritos.has(id) ? "★ Favorito" : "☆ Favoritar"}</button>
        <button type="button" data-b="dat">Exportar .dat</button>
      </div>
      ${tabela(p)}
      ${blocoComparar()}
      <div data-polares></div>`;
    detalhe.querySelector("[data-polares]")!.replaceWith(polares.el);
    atualizarPolares();
  };

  const selecionar = async (id: string) => {
    atual = id;
    for (const b of linhas.querySelectorAll<HTMLElement>(".pf-linha")) b.setAttribute("aria-selected", String(b.dataset.id === id));
    const p = await perfilDoItem(id);
    if (atual !== id) return;
    perfilAtual = p;
    desenharDetalhe();
  };

  // ---------- ações ----------
  return new Promise((resolver) => {
    let missao: PainelMissao | null = null;
    let carga: Promise<unknown> = Promise.resolve();
    const fechar = (p: (PerfilAero & { medidas?: MedidasDaAsa }) | null) => {
      missao?.encerrar();
      polares.encerrar();
      fundo.remove();
      resolver(p);
    };

    let aConfirmar: (() => void) | null = null;
    const entregar = (id: string, p: PerfilAero, medidas?: MedidasDaAsa | null) => {
      guardado.recentes = comRecente(guardado.recentes, id);
      gravarGuardado(guardado);
      fechar(medidas ? { ...p, medidas } : p);
    };
    /** Pela missão numa estação da Asa só o perfil muda: corda muito diferente da calculada pede confirmação. */
    const conferirCorda = (medidas: MedidasDaAsa | null | undefined, seguir: () => void) => {
      const c = op.cordaEstacaoMm;
      if (!medidas || !c || Math.abs(c - medidas.corda) <= 0.25 * medidas.corda) return seguir();
      aConfirmar = seguir;
      q(".pf-alerta p").textContent = `A corda desta estação (${txt(c)} mm) difere mais de 25 % da corda média da missão (${txt(medidas.corda)} mm): o Reynolds e a ordem dos perfis podem não valer. Só o perfil será trocado.`;
      q<HTMLElement>(".pf-alerta").hidden = false;
    };
    const usar = () => {
      if (!perfilAtual || !atual) return;
      const id = atual, p = perfilAtual, medidas = dlg.dataset.modo === "missao" ? missao?.medidas() : null;
      conferirCorda(medidas, () => entregar(id, p, medidas));
    };

    /** troca o conteúdo da mesma janela entre a lista e a escolha pela missão */
    const modo = (m: "lista" | "missao") => {
      dlg.dataset.modo = m;
      delete dlg.dataset.sobre;
      q("#pf-titulo").textContent = m === "missao" ? "Perfil pela missão · Pré-dimensionamento" : "Perfis aerodinâmicos";
      if (m === "lista") {
        sincronizarVoo();
        atualizarLista(false);
      } else if (missao) missao.redesenhar();
      else {
        missao = criarPainelMissao({
          dados: (guardado.missao ??= {}),
          voo: guardado.voo,
          unidadeVel: () => guardado.unidadeVel,
          mudarUnidade: (u) => {
            guardado.unidadeVel = u;
            gravarGuardado(guardado);
          },
          gravar: () => gravarGuardado(guardado),
          itens: async () => (await carga, itens),
          favoritos,
          ver: (id) => {
            // o desenho, as polares e o mm do detalhe passam a valer na condição e na corda da missão
            const c = missao?.medidas()?.corda;
            if (c) guardado.voo.cordaMm = c;
            dlg.dataset.sobre = "detalhe";
            perfilAtual = null;
            detalhe.innerHTML = "";
            void selecionar(id);
          },
          usar: (id, medidas) => conferirCorda(medidas, async () => {
            const p = await perfilDoItem(id);
            if (p) entregar(id, p, medidas);
          }),
        });
        dlg.append(missao.el);
      }
    };
    const sincronizarVoo = () => {
      q<HTMLSelectElement>("#pf-unvel").value = guardado.unidadeVel;
      q<HTMLInputElement>("#pf-corda").value = txt(guardado.voo.cordaMm);
      q<HTMLInputElement>("#pf-vel").value = txt(veloc());
      q<HTMLInputElement>("#pf-alt").value = txt(guardado.voo.altitude);
      q<HTMLInputElement>("#pf-temp").value = txt(guardado.voo.temperatura);
      atualizarRe();
    };

    const sincronizarCampos = () => {
      const v = (s: string, x: number | null) => (q<HTMLInputElement>(s).value = x === null ? "" : txt(x));
      q<HTMLInputElement>("#pf-nome").value = filtros.nome;
      q<HTMLSelectElement>("#pf-familia").value = filtros.familia;
      v("#pf-espmin", filtros.espMin);
      v("#pf-espmax", filtros.espMax);
      v("#pf-arqmin", filtros.arqMin);
      v("#pf-arqmax", filtros.arqMax);
      v("#pf-bf", filtros.bfMinMm || null);
      q<HTMLInputElement>("#pf-sim").checked = filtros.soSimetricos;
      q<HTMLInputElement>("#pf-fav").checked = filtros.favoritos;
      q<HTMLInputElement>("#pf-rec").checked = filtros.recentes;
      q<HTMLSelectElement>("#pf-ordem").value = ordem;
    };

    const lerCampos = () => {
      const v = (s: string) => lerNumero(q<HTMLInputElement>(s).value);
      filtros = {
        nome: q<HTMLInputElement>("#pf-nome").value,
        familia: q<HTMLSelectElement>("#pf-familia").value as Filtros["familia"],
        espMin: v("#pf-espmin"), espMax: v("#pf-espmax"), arqMin: v("#pf-arqmin"), arqMax: v("#pf-arqmax"),
        bfMinMm: v("#pf-bf") ?? 0,
        soSimetricos: !!op.somenteSimetricos || q<HTMLInputElement>("#pf-sim").checked,
        favoritos: q<HTMLInputElement>("#pf-fav").checked,
        recentes: q<HTMLInputElement>("#pf-rec").checked,
      };
    };

    const atualizarRe = () => {
      const n = numerosDeVoo(guardado.voo);
      q("[data-re]").innerHTML = n
        ? `Re <b>${Math.round(n.re).toLocaleString("pt-BR")}</b> · Mach <b>${num(n.mach, 3)}</b>`
        : "Confira corda, velocidade, altitude (−500 a 11.000 m) e temperatura.";
    };

    const lerVoo = () => {
      const v = (s: string) => lerNumero(q<HTMLInputElement>(s).value);
      const vel = v("#pf-vel") ?? NaN;
      guardado.voo = {
        cordaMm: v("#pf-corda") ?? NaN,
        velocidade: guardado.unidadeVel === "kmh" ? vel / 3.6 : vel,
        altitude: v("#pf-alt") ?? NaN,
        temperatura: v("#pf-temp") ?? NaN,
      };
      if (Object.values(guardado.voo).every(Number.isFinite)) gravarGuardado(guardado);
      atualizarRe();
    };

    const importar = async (lista: File[]) => {
      const progresso = q<HTMLElement>("[data-progresso]"), relatorio = q<HTMLElement>("[data-relatorio]");
      progresso.hidden = false;
      progresso.textContent = "Lendo os arquivos…";
      relatorio.hidden = true;
      q<HTMLButtonElement>('[data-b="importar"]').disabled = true;
      tela("lista");
      try {
        const arquivos = await Promise.all(lista.map(async (f) => ({ nome: f.name, dados: await f.arrayBuffer() })));
        const r = await pedir({ tipo: "importar", arquivos }, (f, t) => (progresso.textContent = `Importando… ${f} de ${t}`), arquivos.map((a) => a.dados));
        if (r.tipo !== "importado") return;
        itens = [...itens.filter((i) => !r.novos.some((n) => n.id === i.id)), ...r.novos];
        const com = r.relatorio.entraram.filter((e) => e.avisos.length);
        const lis = (l: string[]) => l.slice(0, 200).map((t) => `<li>${t}</li>`).join("") + (l.length > 200 ? `<li>… e mais ${l.length - 200}.</li>` : "");
        relatorio.hidden = false;
        relatorio.innerHTML = `<p>${esc(resumoImportacao(r.relatorio))}</p>
          ${r.relatorio.fora.length ? `<details><summary>Ficaram de fora (${r.relatorio.fora.length})</summary><ul>${lis(r.relatorio.fora.map((x) => `${esc(x.arquivo)}: ${esc(x.motivo)}`))}</ul></details>` : ""}
          ${com.length ? `<details><summary>Entraram com aviso (${com.length})</summary><ul>${lis(com.map((x) => `${esc(x.nome)}: ${esc(x.avisos.join("; "))}`))}</ul></details>` : ""}
          <button type="button" data-b="fechar-relatorio">Fechar relatório</button>`;
        atualizarLista();
      } catch (e) {
        relatorio.hidden = false;
        relatorio.innerHTML = `<p>Não foi possível importar: ${esc((e as Error).message)}</p><button type="button" data-b="fechar-relatorio">Fechar relatório</button>`;
      } finally {
        progresso.hidden = true;
        q<HTMLButtonElement>('[data-b="importar"]').disabled = false;
      }
    };

    fundo.addEventListener("click", async (e) => {
      const alvo = e.target as HTMLElement;
      if (alvo === fundo) return fechar(null);
      const linha = alvo.closest<HTMLElement>(".pf-linha");
      if (linha) {
        const id = linha.dataset.id!;
        const duplo = ultimoToque.id === id && performance.now() - ultimoToque.t < 450;
        ultimoToque = { id, t: performance.now() };
        await selecionar(id);
        if (duplo) return usar();
        return tela("detalhe");
      }
      const b = alvo.closest<HTMLButtonElement>("button");
      if (!b) return;
      if (b.dataset.tela) return tela(b.dataset.tela);
      if (b.dataset.tirar) {
        comparados.delete(b.dataset.tirar);
        return desenharDetalhe();
      }
      if (b.dataset.atalho) {
        const a = ATALHOS_NECESSIDADE.find((x) => x.id === b.dataset.atalho)!;
        filtros = aplicarAtalho(a);
        if (op.somenteSimetricos) filtros.soSimetricos = true;
        ordem = a.ordem ?? "nome";
        const nota = q<HTMLElement>("[data-aviso]");
        nota.hidden = !a.aviso;
        nota.textContent = a.aviso ?? "";
        sincronizarCampos();
        return atualizarLista();
      }
      switch (b.dataset.b) {
        case "fechar": return fechar(null);
        case "missao": return modo("missao");
        case "lista-completa": return modo("lista");
        case "voltar-missao":
          delete dlg.dataset.sobre;
          return missao?.redesenhar();
        case "usar-assim":
          q<HTMLElement>(".pf-alerta").hidden = true;
          return aConfirmar?.();
        case "nao-usar": return void (q<HTMLElement>(".pf-alerta").hidden = true);
        case "importar": return q<HTMLInputElement>("[data-arquivo]").click();
        case "fechar-relatorio": return void (q<HTMLElement>("[data-relatorio]").hidden = true);
        case "usar": return usar();
        case "dat": return void (perfilAtual && baixarDat(perfilAtual));
        case "comparar":
          if (!atual || !perfilAtual) return;
          if (!comparados.delete(atual) && comparados.size < 4) comparados.set(atual, { p: perfilAtual, cor: corLivre() });
          return desenharDetalhe();
        case "favorito":
          if (!atual) return;
          if (!favoritos.delete(atual)) favoritos.add(atual);
          guardado.favoritos = [...favoritos];
          gravarGuardado(guardado);
          atualizarLista(false);
          return desenharDetalhe();
        case "limpar":
          filtros = { ...filtrosVazios(), soSimetricos: !!op.somenteSimetricos };
          ordem = "nome";
          q<HTMLElement>("[data-aviso]").hidden = true;
          sincronizarCampos();
          return atualizarLista();
        case "sentido":
          decrescente = !decrescente;
          b.textContent = decrescente ? "↓" : "↑";
          b.title = decrescente ? "Decrescente" : "Crescente";
          return atualizarLista();
      }
    });

    const mudou = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.matches("[data-arquivo]")) {
        if (e.type !== "change" || !t.files?.length) return;
        const lista = [...t.files];
        t.value = "";
        return void importar(lista);
      }
      if (t.id === "pf-unvel") {
        if (e.type !== "change") return;
        guardado.unidadeVel = t.value as Guardado["unidadeVel"];
        q<HTMLInputElement>("#pf-vel").value = txt(veloc());
        return gravarGuardado(guardado);
      }
      if (["pf-corda", "pf-vel", "pf-alt", "pf-temp"].includes(t.id)) {
        lerVoo();
        desenharDetalhe();
        if (t.id === "pf-corda" && filtros.bfMinMm > 0) atualizarLista();
        return;
      }
      if (t.id === "pf-ordem") {
        ordem = t.value as Ordem;
        return atualizarLista();
      }
      // o "change" da saída do campo vem no meio do toque numa linha: redesenhar a lista sem mudança perdia o toque
      const antes = JSON.stringify(filtros);
      lerCampos();
      if (JSON.stringify(filtros) !== antes) atualizarLista();
    };
    fundo.addEventListener("input", mudou);
    fundo.addEventListener("change", mudou);

    // as teclas não chegam aos atalhos do CAD por baixo
    fundo.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") return fechar(null);
      if (e.key === "Enter" && dlg.dataset.modo === "missao" && (e.target as HTMLElement).matches(".pm input")) {
        e.preventDefault();
        return missao?.calcular();
      }
      if (e.target !== rolagem && !(e.target as HTMLElement).matches(".pf-linha")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        return usar();
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const i = visiveis.findIndex((x) => x.id === atual);
      const j = Math.max(0, Math.min(visiveis.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      if (!visiveis[j]) return;
      if (j * ALTURA_LINHA < rolagem.scrollTop) rolagem.scrollTop = j * ALTURA_LINHA;
      else if ((j + 1) * ALTURA_LINHA > rolagem.scrollTop + rolagem.clientHeight) rolagem.scrollTop = (j + 1) * ALTURA_LINHA - rolagem.clientHeight;
      void selecionar(visiveis[j].id);
      desenharLinhas();
      rolagem.focus();
    });

    atualizarRe();
    desenharDetalhe();
    dlg.focus();
    carga = Promise.all([itensDeFabrica(), lerIndice().catch(() => {
      const r = q<HTMLElement>("[data-relatorio]");
      r.hidden = false;
      r.textContent = "Não foi possível ler o catálogo importado neste aparelho.";
      return [] as ItemIndice[];
    })]).then(async ([naca, importados]) => {
      itens = [...naca, ...importados];
      atualizarLista();
      if (atual) await selecionar(atual);
    }, (e) => (q(".pf-contagem").textContent = `Não foi possível carregar os perfis: ${(e as Error).message}`));
  });
}
