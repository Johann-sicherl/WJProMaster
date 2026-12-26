// "Pela missão" do seletor de perfis (F6c-3): campos da missão, conta de voo ao vivo, progresso, lista dos melhores e
// "Usar este perfil". A conta roda no Worker (`MotorPolares.missao`); aqui só a tela. docs/funcional/perfil-por-missao.md.

import "./painelMissao.css";
import type { ItemIndice } from "../aerofolios/catalogo";
import type { MedidasDaAsa } from "../aerofolios/asa";
import {
  areaPelaEnvergadura, areaPeloEstol, avisosDaMissao, calcularMissao, CAMPOS_MISSAO, CL_ASA_FAIXA, CL_ASA_PADRAO,
  CONJUNTOS_PESOS, CRITERIOS, entradasIniciais, erroDoCampo, validarMissao, type CampoMissao, type EntradasMissao,
  type LimitesMissao, type Missao, type PerfilAprovado, type Pesos, type SelecaoMissao, type Corte,
} from "../aerofolios/missao";
import { MotorPolares } from "../aerofolios/polaresCliente";
import type { CondicaoVoo } from "../aerofolios/voo";

/** O que fica no aparelho, dentro de `wj:aerofolios`. Velocidade, altitude e temperatura vêm da condição de voo. */
export interface DadosMissao {
  entradas?: Partial<EntradasMissao>;
  pesos?: Pesos;
  clMaxAsa?: number;
  /** null = área digitada */
  areaDe?: "estol" | "envergadura" | null;
  /** m */
  envergadura?: number | null;
}

export interface ContextoMissao {
  dados: DadosMissao;
  voo: CondicaoVoo;
  unidadeVel: () => "ms" | "kmh";
  mudarUnidade: (u: "ms" | "kmh") => void;
  gravar: () => void;
  itens: () => Promise<ItemIndice[]>;
  favoritos: ReadonlySet<string>;
  /** abre o detalhe do perfil (desenho, grandezas, polares, Comparar, Favoritar) */
  ver: (id: string) => void;
  usar: (id: string, medidas: MedidasDaAsa) => void;
}

export interface PainelMissao {
  el: HTMLElement;
  /** Enter num campo */
  calcular: () => void;
  /** medidas da missão calculada, para o "Usar este perfil" do detalhe */
  medidas: () => MedidasDaAsa | null;
  /** reflete mudança de favoritos ou de unidade feita fora */
  redesenhar: () => void;
  encerrar: () => void;
}

/** Um só Worker por página: fechar a janela cancela a conta, mas não mata a gravação da guarda. */
let motor: MotorPolares | null = null;

const POR_VEZ = 10;
const NOME_CORTE: Record<Corte, string> = {
  espessura: "espessura", bordoFuga: "bordo de fuga", semPolar: "sem polar", estol: "estol", nariz: "ângulo", cruzeiro: "cruzeiro",
};
const CAMPOS_VOO = ["vCruzeiro", "temperatura", "altitude"] as const;
const DA_MISSAO = ["massa", "vCruzeiro", "vEstol", "area", "alongamento", "temperatura", "altitude", "incidencia", "oswald"] as const;
const ROTULO: Partial<Record<CampoMissao, string>> = { narizMax: "Nariz máx. no estol" };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const fixo = (v: number, casas: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).replace("-", "−");
const inteiro = (v: number) => Math.round(v).toLocaleString("pt-BR");
const texto = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? "" : String(Math.round(v * 1000) / 1000).replace(".", ","));
/** vazio = null; texto que não é número = NaN (os dois caem em "Preencha este campo") */
const lerNumero = (t: string): number | null => {
  const s = t.trim().replace(",", ".").replace("−", "-");
  return s ? Number(s) : null;
};
const tempo = (s: number) => (s < 60 ? `${Math.max(5, Math.round(s / 5) * 5)} s` : `${fixo(Math.round(s / 30) / 2, s < 600 && Math.round(s / 30) % 2 ? 1 : 0)} min`);

export function criarPainelMissao(ctx: ContextoMissao): PainelMissao {
  const d = ctx.dados;
  const entradas: EntradasMissao = { ...entradasIniciais(), ...d.entradas };
  const daCondicao = () => {
    entradas.vCruzeiro = ctx.voo.velocidade;
    entradas.temperatura = ctx.voo.temperatura;
    entradas.altitude = ctx.voo.altitude;
  };
  daCondicao();
  let pesos: Pesos = { ...CONJUNTOS_PESOS[0].pesos, ...d.pesos };
  let areaDe = d.areaDe ?? null;
  let envergadura = d.envergadura ?? null;
  let clMaxAsa = d.clMaxAsa ?? CL_ASA_PADRAO;

  /** a última conta pedida: é dela que vêm a lista e as medidas do "Usar" */
  let ultima: { missao: Missao; limites: LimitesMissao; pesos: Pesos } | null = null;
  let selecao: SelecaoMissao | null = null;
  let estado: "parado" | "rodando" | "completa" | "cancelada" | "semPesos" | "erro" = "parado";
  let aviso = "";
  let andou = { feitos: 0, total: 0 };
  let marco: { t: number; feitos: number } | null = null;
  let parar: AbortController | null = null;
  let pedido = 0;
  let mostrar = POR_VEZ;
  let espera = 0;
  const tocados = new Set<CampoMissao>();

  const rot = (c: CampoMissao) => ROTULO[c] ?? CAMPOS_MISSAO[c].rotulo;
  const ehVel = (c: CampoMissao) => c === "vCruzeiro" || c === "vEstol";
  const fator = (c: CampoMissao) => (ehVel(c) && ctx.unidadeVel() === "kmh" ? 3.6 : 1);
  const unidade = (c: CampoMissao) => (ehVel(c) ? (ctx.unidadeVel() === "kmh" ? "km/h" : "m/s") : c === "espessuraMin" ? "%" : CAMPOS_MISSAO[c].unidade);
  const campo = (c: CampoMissao) => `<label class="pm-campo" data-campo="${c}"><span class="campo-rotulo">${rot(c)}${c === "area" ? ` <em class="pm-calculada" hidden>calculada</em>` : ""}</span>
    <span class="pf-num"><input id="pm-${c}" type="text" inputmode="decimal" autocomplete="off"/>${unidade(c) ? `<small class="unidade">${unidade(c)}</small>` : ""}</span>
    <small class="pm-erro" hidden></small></label>`;
  const simples = (id: string, rotulo: string, un: string) => `<label class="pm-campo"><span class="campo-rotulo">${rotulo}</span><span class="pf-num"><input id="${id}" type="text" inputmode="decimal" autocomplete="off"/>${un ? `<small class="unidade">${un}</small>` : ""}</span></label>`;

  const el = document.createElement("div");
  el.className = "pm";
  el.dataset.aba = "missao";
  el.innerHTML = `
    <nav class="pm-abas">
      <button type="button" data-aba="missao">Missão</button>
      <button type="button" data-aba="resultados">Resultados</button>
    </nav>
    <section class="pm-entradas" aria-label="Missão">
      <h3>Missão</h3>
      ${campo("massa")}
      <label class="pm-campo"><span class="campo-rotulo">Unidade das velocidades</span><span class="pf-num"><select id="pm-unvel"><option value="ms">m/s</option><option value="kmh">km/h</option></select></span></label>
      <div class="pm-par">${campo("vCruzeiro")}${campo("vEstol")}</div>
      ${campo("area")}
      <details class="pm-mais" data-d="area">
        <summary>Não sei a área</summary>
        <div class="pm-linha-campo">${simples("pm-clmax", "CL máximo da asa", "")}<button type="button" data-m="area-estol">Calcular pelo estol</button></div>
        <div class="pm-linha-campo">${simples("pm-env", "Envergadura", "m")}<button type="button" data-m="area-env">Calcular pela envergadura</button></div>
        <small class="pm-erro" data-erro-area hidden></small>
      </details>
      ${campo("alongamento")}
      ${campo("narizMax")}
      <div class="pm-par">${campo("temperatura")}${campo("altitude")}</div>
      <dl class="pm-derivados" data-derivados></dl>
      <label class="pm-campo"><span class="campo-rotulo">Prioridade</span><span class="pf-num"><select id="pm-conjunto">
        ${CONJUNTOS_PESOS.map((c) => `<option value="${c.id}">${c.rotulo}</option>`).join("")}<option value="outro">Personalizado</option></select></span></label>
      <details class="pm-mais">
        <summary>Ajustar pesos</summary>
        <div class="pm-par">${CRITERIOS.map((c) => simples(`pm-peso-${c}`, { arrasto: "Arrasto", estol: "Estol", momento: "Momento", estrutura: "Estrutura" }[c], "")).join("")}</div>
        <small class="pm-erro" data-erro-pesos hidden></small>
      </details>
      <details class="pm-mais" data-d="avancado">
        <summary>Avançado</summary>
        ${campo("incidencia")}${campo("oswald")}${campo("espessuraMin")}${campo("bordoFugaMin")}
      </details>
      <details class="pm-mais">
        <summary>Como isto é calculado</summary>
        <ul>
          <li>Corda constante (a média); com afilamento a ponta pode estolar antes.</li>
          <li>Cl máximo da asa = 0,9 do perfil; asa sem flape nem aileron caído.</li>
          <li>Só a asa: sem fuselagem, cauda, trem ou hélice (o L/D real é menor).</li>
          <li>Polares estimadas pela rede NeuralFoil, não medidas em túnel. Diferenças pequenas de nota não decidem.</li>
        </ul>
      </details>
      <button type="button" class="destaque pm-calcular" data-m="calcular">Calcular</button>
    </section>
    <section class="pm-resultados" aria-label="Resultados">
      <div class="pm-progresso" data-pm-progresso hidden>
        <div class="pm-andamento"><span data-andamento aria-live="polite"></span><progress></progress></div>
        <button type="button" data-m="cancelar">Cancelar</button>
      </div>
      <div class="pm-rolagem" data-saida></div>
    </section>`;

  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const input = (c: CampoMissao) => q<HTMLInputElement>(`#pm-${c}`);
  const saida = q("[data-saida]");

  const guardar = () => {
    const { vCruzeiro, temperatura, altitude, ...resto } = entradas;
    d.entradas = Object.fromEntries(Object.entries(resto).filter(([, v]) => v == null || Number.isFinite(v)));
    d.pesos = pesos;
    d.areaDe = areaDe;
    d.envergadura = envergadura;
    d.clMaxAsa = clMaxAsa;
    for (const [c, v] of [["velocidade", vCruzeiro], ["temperatura", temperatura], ["altitude", altitude]] as const) {
      const k = c === "velocidade" ? "vCruzeiro" : c;
      if (erroDoCampo(k, v) === null) ctx.voo[c] = v!;
    }
    ctx.gravar();
  };

  const escreverCampo = (c: CampoMissao) => (input(c).value = texto(entradas[c] == null ? null : entradas[c]! * fator(c)));
  const escreverPesos = () => {
    for (const c of CRITERIOS) q<HTMLInputElement>(`#pm-peso-${c}`).value = texto(pesos[c]);
  };
  const conjuntoDosPesos = () => CONJUNTOS_PESOS.find((x) => CRITERIOS.every((c) => x.pesos[c] === pesos[c]))?.id ?? "outro";

  /** área derivada de Vs ou da envergadura: acompanha o que a gerou até ser digitada por cima */
  const recalcularArea = () => {
    let v: number | null = null;
    const ok = (...cs: CampoMissao[]) => cs.every((c) => erroDoCampo(c, entradas[c]) === null);
    if (areaDe === "estol" && ok("massa", "vEstol", "temperatura", "altitude") && clMaxAsa >= CL_ASA_FAIXA[0] && clMaxAsa <= CL_ASA_FAIXA[1]) {
      v = areaPeloEstol(entradas as Missao, clMaxAsa);
    } else if (areaDe === "envergadura" && ok("alongamento") && envergadura! > 0) v = areaPelaEnvergadura(envergadura!, entradas.alongamento!);
    else return;
    entradas.area = Math.round(v * 100) / 100;
    escreverCampo("area");
  };

  const validacao = () => validarMissao(entradas, pesos);
  const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const soMissao = (e: Partial<Record<(typeof DA_MISSAO)[number], number | null>>) => DA_MISSAO.map((c) => e[c]);
  /** algum dado de voo mudou desde a conta que está na tela */
  const desatualizado = () => !!ultima && !igual(soMissao(entradas), soMissao(ultima.missao));

  const conferir = () => {
    const v = validacao();
    for (const c of Object.keys(CAMPOS_MISSAO) as CampoMissao[]) {
      const rotulo = q(`[data-campo="${c}"]`), p = rotulo.querySelector<HTMLElement>(".pm-erro")!;
      // campo vazio e nunca tocado não grita; o Calcular desligado já diz que falta
      const erro = !v.ok && v.erros[c] && (tocados.has(c) || (entradas[c] != null && !Number.isNaN(entradas[c]))) ? v.erros[c]! : "";
      p.textContent = erro;
      p.hidden = !erro;
      input(c).toggleAttribute("aria-invalid", !!erro);
    }
    const ep = q("[data-erro-pesos]");
    ep.textContent = (!v.ok && v.erros.pesos) || "";
    ep.hidden = !ep.textContent;
    q<HTMLButtonElement>('[data-m="calcular"]').disabled = !v.ok;
    q<HTMLElement>(".pm-calculada").hidden = !areaDe;

    const okDeriv = DA_MISSAO.filter((c) => c !== "incidencia" && c !== "oswald").every((c) => erroDoCampo(c, entradas[c]) === null);
    const lista = q("[data-derivados]");
    if (!okDeriv) {
      lista.innerHTML = "";
      return;
    }
    const m = { ...(entradas as Missao), oswald: erroDoCampo("oswald", entradas.oswald) ? 0.8 : entradas.oswald!, incidencia: entradas.incidencia || 0 };
    const n = calcularMissao(m);
    const item = (t: string, v2: string) => `<div><dt>${t}</dt><dd>${v2}</dd></div>`;
    lista.innerHTML = item("Envergadura", `${fixo(n.envergadura, 2)} m`) + item("Corda média", `${inteiro(1000 * n.corda)} mm`) +
      item("Carga alar", `${fixo(n.cargaAlar, 1)} g/dm²`) + item("Re estol / cruzeiro", `${inteiro(n.reEstol)} / ${inteiro(n.reCruzeiro)}`) +
      item("CL estol / cruzeiro", `${fixo(n.clEstol, 2)} / ${fixo(n.clCruzeiro, 2)}`) +
      avisosDaMissao(m, n).map((a) => `<p class="pm-aviso">${esc(a)}</p>`).join("");
  };

  const medidas = (): MedidasDaAsa | null => {
    if (!ultima) return null;
    const n = calcularMissao(ultima.missao);
    return { envergadura: Math.round(10000 * n.envergadura) / 10, corda: Math.round(10000 * n.corda) / 10, incidencia: ultima.missao.incidencia };
  };

  // ---------- resultados ----------

  const linhaHtml = (p: PerfilAprovado) => `<li class="pm-item">
    <button type="button" class="pm-perfil" data-ver="${esc(p.id)}">
      <span class="pm-pos">${p.posicao}</span>
      <span class="pm-nome">${ctx.favoritos.has(p.id) ? "★ " : ""}${esc(p.nome)}</span>
      <span class="pm-nota" title="Nota de 0 a 100">${inteiro(p.nota)}</span>
      <span class="pm-numeros">Cd ${fixo(p.cd, 4)} · folga ${p.clMaxPiso ? "≥ " : ""}${inteiro(100 * p.folgaEstol)} % · nariz ${fixo(p.anguloNariz, 1)}° (perfil ${fixo(p.alfaPerfil, 1)}°) · t ${fixo(p.espessura, 1)} %</span>
      <span class="pm-motivo">${p.confiancaBaixa ? `<i class="pm-selo">confiança baixa</i> ` : ""}${p.formaAproximada ? `<i class="pm-selo">forma aproximada</i> ` : ""}${esc(p.motivo)}</span>
    </button>
    <button type="button" class="destaque" data-usar="${esc(p.id)}">Usar este perfil</button>
  </li>`;

  const contadores = (s: SelecaoMissao) => {
    const partes = (Object.keys(NOME_CORTE) as Corte[]).filter((c) => s.cortes[c]).map((c) => `${NOME_CORTE[c]} ${inteiro(s.cortes[c])}`);
    const faltam = s.faltam.estol.length + s.faltam.cruzeiro.length;
    if (estado === "semPesos") return `${inteiro(s.total)} perfis${partes.length ? ` → cortados: ${partes.join(" · ")}` : ""} · <b>${inteiro(faltam)} passam na geometria</b>`;
    return `${inteiro(s.total)} perfis${partes.length ? ` → ${partes.join(" · ")}` : ""} · <b>${inteiro(s.aprovados.length)} aprovados</b>${faltam ? ` · ${inteiro(faltam)} por calcular` : ""}`;
  };

  /** o botão tocado sumiu: sem isto o foco cai na página e o Esc deixa de fechar a janela */
  const focarJanela = () => el.closest<HTMLElement>("[tabindex]")?.focus({ preventScroll: true });
  let apertado = false, pendente = false;
  const desenharSaida = () => {
    // redesenhar entre o encostar e o levantar do dedo perderia o toque
    if (apertado) return void (pendente = true);
    const velha = desatualizado() && estado !== "rodando";
    const parcial = estado === "rodando" || estado === "cancelada";
    const topo = saida.scrollTop;
    const tinhaFoco = saida.contains(document.activeElement);
    let h = "";
    if (velha) h += `<p class="pm-marca" data-marca="desatualizado"><b>Desatualizado.</b> Os dados mudaram: toque em Calcular.</p>`;
    if (estado === "erro") h += `<p class="pm-marca">${esc(aviso)}</p>`;
    if (estado === "semPesos") h += `<div class="pm-marca"><p>${esc(aviso)}</p><button type="button" data-m="calcular">Tentar de novo</button></div>`;
    if (selecao) {
      if (parcial) h += `<p class="pm-marca" data-marca="parcial"><b>Lista parcial.</b> ${estado === "rodando" ? "As notas ainda podem mudar." : "Cálculo cancelado: vale só para os perfis já vistos."}</p>`;
      h += selecao.avisos.map((a) => `<p class="pm-aviso">${esc(a)}</p>`).join("");
      h += `<p class="pm-contadores" data-contadores>${contadores(selecao)}</p>`;
      h += `<ol class="pm-lista${velha ? " pm-velha" : ""}">${selecao.aprovados.slice(0, mostrar).map(linhaHtml).join("")}</ol>`;
      if (selecao.aprovados.length > mostrar) h += `<button type="button" data-m="mais">Ver mais ${Math.min(POR_VEZ, selecao.aprovados.length - mostrar)}</button>`;
      if (estado === "completa" && !selecao.aprovados.length) {
        h += `<div class="pm-nenhum"><h3>Nenhum perfil passa</h3>${selecao.sugestoes.map((s, i) => `<div class="pm-sugestao"><p><b>${NOME_CORTE[s.corte]}</b> (${inteiro(s.quantos)}): ${esc(s.texto)}</p>
          ${s.valores.map((x, j) => `<button type="button" data-sugestao="${i}.${j}">Aplicar ${rot(x.campo).toLowerCase()} ${texto(x.valor * fator(x.campo))} ${unidade(x.campo)}</button>`).join("")}</div>`).join("")}</div>`;
      }
      if (estado === "cancelada") h += `<button type="button" data-m="calcular">Continuar o cálculo</button>`;
    } else if (estado !== "erro") {
      h += `<p class="pf-nota">${estado === "rodando" ? "Calculando… a lista aparece aqui assim que saírem os primeiros." : "Preencha a missão e toque em Calcular. A primeira vez com um catálogo grande pode levar alguns minutos; depois sai na hora."}</p>`;
    }
    saida.innerHTML = h;
    saida.scrollTop = topo;
    if (tinhaFoco) focarJanela();
  };
  const soltar = () => {
    if (!apertado) return;
    // depois do "click"
    setTimeout(() => {
      apertado = false;
      if (pendente) (pendente = false), desenharSaida();
    });
  };
  saida.addEventListener("pointerdown", () => (apertado = true));
  saida.addEventListener("pointerup", soltar);
  saida.addEventListener("pointercancel", soltar);
  saida.addEventListener("pointerleave", soltar);

  const desenharProgresso = () => {
    const p = q("[data-pm-progresso]");
    p.hidden = estado !== "rodando";
    if (p.hidden) return;
    const barra = p.querySelector("progress")!;
    if (!andou.total) {
      barra.removeAttribute("value");
      q("[data-andamento]").textContent = "Preparando o cálculo…";
      return;
    }
    barra.max = andou.total;
    barra.value = andou.feitos;
    let falta = "";
    if (marco && andou.feitos > marco.feitos) {
      const s = ((performance.now() - marco.t) / 1000 / (andou.feitos - marco.feitos)) * (andou.total - andou.feitos);
      falta = ` · faltam cerca de ${tempo(s)}`;
    }
    q("[data-andamento]").textContent = `Perfil ${inteiro(andou.feitos)} de ${inteiro(andou.total)}${falta}`;
  };

  const aba = (a: string) => {
    if (el.dataset.aba !== a && el.querySelector(".pm-entradas")!.contains(document.activeElement)) focarJanela();
    el.dataset.aba = a;
    for (const b of el.querySelectorAll<HTMLElement>(".pm-abas button")) b.setAttribute("aria-pressed", String(b.dataset.aba === a));
  };
  aba("missao");

  const calcular = async (irAosResultados = true) => {
    clearTimeout(espera);
    const v = validacao();
    if (!v.ok) {
      for (const c of Object.keys(v.erros)) if (c !== "pesos") tocados.add(c as CampoMissao);
      return conferir();
    }
    const meu = ++pedido;
    parar?.abort();
    parar = new AbortController();
    const sinal = parar.signal;
    if (!ultima || !igual(soMissao(ultima.missao), soMissao(v.missao))) {
      selecao = null;
      mostrar = POR_VEZ;
      saida.scrollTop = 0;
    }
    ultima = { missao: v.missao, limites: v.limites, pesos: v.pesos };
    estado = "rodando";
    aviso = "";
    andou = { feitos: 0, total: 0 };
    marco = null;
    guardar();
    if (irAosResultados) aba("resultados");
    desenharProgresso();
    desenharSaida();
    try {
      const itens = await ctx.itens();
      if (meu !== pedido) return;
      const perfis = itens.map((i) => ({ id: i.id, nome: i.nome, espessura: i.grandezas.espessura, bordoFuga: i.grandezas.bordoFuga }));
      motor ??= new MotorPolares();
      const r = await motor.missao({ ...ultima, perfis }, {
        sinal,
        aoAndar: (a) => {
          if (meu !== pedido) return;
          andou = { feitos: a.feitos, total: a.total };
          // o primeiro lote inclui a carga da rede: a previsão conta a partir dele
          if (a.feitos && !marco) marco = { t: performance.now(), feitos: a.feitos };
          desenharProgresso();
          // a primeira chamada vem sem nenhuma conta: não troca a lista que já está na tela
          if (a.feitos || !selecao) {
            selecao = a.selecao;
            desenharSaida();
          }
        },
      });
      if (meu !== pedido) return;
      estado = r.estado;
      aviso = r.aviso ?? "";
      selecao = r.selecao;
    } catch (e) {
      if (meu !== pedido) return;
      estado = "erro";
      aviso = `Não foi possível calcular: ${(e as Error).message}`;
    }
    desenharProgresso();
    desenharSaida();
  };

  /** depois de uma mudança: só pesos ou limites se aplicam sozinhos; dado de voo espera o Calcular */
  const aplicarSozinho = () => {
    clearTimeout(espera);
    const v = validacao();
    if (!ultima || !v.ok || desatualizado() || (igual(v.limites, ultima.limites) && igual(v.pesos, ultima.pesos))) return;
    espera = window.setTimeout(() => void calcular(false), 500);
  };

  const depoisDeMudar = () => {
    recalcularArea();
    conferir();
    guardar();
    desenharSaida();
    aplicarSozinho();
  };

  const mudou = (e: Event) => {
    e.stopPropagation();
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.id === "pm-unvel") {
      if (e.type !== "change") return;
      ctx.mudarUnidade(t.value as "ms" | "kmh");
      redesenhar();
      return;
    }
    if (t.id === "pm-conjunto") {
      if (e.type !== "change") return;
      const c = CONJUNTOS_PESOS.find((x) => x.id === t.value);
      if (!c) return;
      pesos = { ...c.pesos };
      escreverPesos();
    } else if (t.id.startsWith("pm-peso-")) {
      const n = lerNumero(t.value);
      pesos = { ...pesos, [t.id.slice(8)]: n ?? NaN };
      q<HTMLSelectElement>("#pm-conjunto").value = conjuntoDosPesos();
    } else if (t.id === "pm-clmax") {
      clMaxAsa = lerNumero(t.value) ?? CL_ASA_PADRAO;
    } else if (t.id === "pm-env") {
      envergadura = lerNumero(t.value);
    } else {
      const c = t.id.slice(3) as CampoMissao;
      if (!(c in CAMPOS_MISSAO)) return;
      const n = lerNumero(t.value);
      const novo = n === null ? null : n / fator(c);
      // o "change" repete o "input": sem mudança, não mexe (e não desfaz a área calculada)
      const mesmo = Object.is(novo, entradas[c]);
      if (e.type === "change") tocados.add(c);
      if (mesmo) return void conferir();
      tocados.add(c);
      entradas[c] = novo;
      if (c === "area") areaDe = null;
    }
    depoisDeMudar();
  };
  el.addEventListener("input", mudou);
  el.addEventListener("change", mudou);

  const calcularArea = (de: "estol" | "envergadura") => {
    const falta = (de === "estol" ? (["massa", "vEstol", "temperatura", "altitude"] as const) : (["alongamento"] as const))
      .filter((c) => erroDoCampo(c, entradas[c]) !== null);
    const erro = q("[data-erro-area]");
    erro.textContent = falta.length ? `Preencha antes: ${falta.map((c) => rot(c).toLowerCase()).join(", ")}.`
      : de === "estol" && !(clMaxAsa >= CL_ASA_FAIXA[0] && clMaxAsa <= CL_ASA_FAIXA[1]) ? "CL máximo da asa: use de 0,6 a 1,4."
      : de === "envergadura" && !(envergadura! > 0) ? "Informe a envergadura em metros." : "";
    erro.hidden = !erro.textContent;
    if (erro.textContent) return;
    areaDe = de;
    tocados.add("area");
    depoisDeMudar();
  };

  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!b) return;
    // o toque terminou: o que ele pedir já pode redesenhar a lista
    apertado = false;
    if (b.dataset.aba) return aba(b.dataset.aba);
    if (b.dataset.ver) return ctx.ver(b.dataset.ver);
    if (b.dataset.usar) return void (medidas() && ctx.usar(b.dataset.usar, medidas()!));
    if (b.dataset.sugestao) {
      const [i, j] = b.dataset.sugestao.split(".").map(Number);
      const x = selecao?.sugestoes[i]?.valores[j];
      if (!x) return;
      entradas[x.campo] = x.valor;
      if (x.campo === "area") areaDe = null;
      escreverCampo(x.campo);
      recalcularArea();
      conferir();
      return void calcular();
    }
    switch (b.dataset.m) {
      case "calcular": return void calcular();
      case "cancelar": return parar?.abort();
      case "mais":
        mostrar += POR_VEZ;
        return desenharSaida();
      case "area-estol": return calcularArea("estol");
      case "area-env": return calcularArea("envergadura");
    }
  });

  const redesenhar = () => {
    q<HTMLSelectElement>("#pm-unvel").value = ctx.unidadeVel();
    for (const c of Object.keys(CAMPOS_MISSAO) as CampoMissao[]) {
      escreverCampo(c);
      const un = q(`[data-campo="${c}"]`).querySelector(".unidade");
      if (un) un.textContent = unidade(c);
    }
    conferir();
    desenharSaida();
  };

  q<HTMLInputElement>("#pm-clmax").value = texto(clMaxAsa);
  q<HTMLInputElement>("#pm-env").value = texto(envergadura);
  escreverPesos();
  q<HTMLSelectElement>("#pm-conjunto").value = conjuntoDosPesos();
  recalcularArea();
  redesenhar();

  return {
    el,
    calcular: () => void calcular(),
    medidas,
    redesenhar: () => {
      // a condição de voo pode ter sido mudada na lista completa
      for (const c of CAMPOS_VOO) if (erroDoCampo(c, ctx.voo[c === "vCruzeiro" ? "velocidade" : c]) === null) entradas[c] = ctx.voo[c === "vCruzeiro" ? "velocidade" : c];
      recalcularArea();
      redesenhar();
    },
    encerrar: () => {
      clearTimeout(espera);
      pedido++;
      parar?.abort();
    },
  };
}
