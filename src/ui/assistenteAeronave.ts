// Janela "Assistente de aeronave" (docs/funcional/aerofolios.md §9.2): os campos do pré-dimensionamento de um
// aeromodelo convencional, o resultado com números, avisos e hipóteses, e o "Criar" / "Trocar as partes". As contas
// ficam no motor (src/aeronave/assistente.ts); a polar e a malha de vórtices rodam em Worker.
// Entrada única: `abrirAssistente(op)`, chamada pelo painel da Aeronave.

import "./seletorPerfis.css";
import "./malhaVortices.css";
import "./assistenteAeronave.css";
import {
  analisar, ASA_ASSISTENTE, CAMPOS_ASSISTENTE, dimensionarComPolares, GRANDEZAS, perfilAsaPadrao, ROTULO_ASSISTENTE, USO_ASSISTENTE,
  validarEntradas, type CampoAssistente, type Dimensionamento, type EntradasAssistente, type NumerosAssistente, type PerfilLados,
} from "../aeronave/assistente";
import { conferirEmWorker } from "../aeronave/conferenciaCliente";
import { camposDe, type DadosAssistente } from "../aeronave/dadosAssistente";
import type { Parte } from "../aeronave/modelos";
import { MotorPolares } from "../aerofolios/polaresCliente";

export interface OpcoesAssistente {
  /** o que já foi calculado antes, ou os valores de fábrica */
  iniciais: EntradasAssistente;
  /** a aeronave já tem partes: o botão diz "Trocar", e o app confirma antes */
  temPartes: boolean;
  /** false = o usuário manteve o que tinha: a janela continua aberta */
  aplicar(partes: Parte[], dados: DadosAssistente): Promise<boolean>;
}

const PRINCIPAIS: CampoAssistente[] = ["massa", "vCruzeiro", "vEstol", "envergaduraMax", "altitude", "temperatura"];
const AVANCADOS: CampoAssistente[] = ["alongamento", "incidencia", "oswald", "vh", "vv", "eta", "margemAlvo"];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const br = (v: number, casas = 2) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas }).replace("-", "−");
const lerNumero = (t: string) => (t.trim() === "" ? null : Number(t.trim().replace(/\s/g, "").replace(",", ".").replace("−", "-")));
const limites = (c: CampoAssistente) => {
  const d = CAMPOS_ASSISTENTE[c];
  return `de ${br(d.min)} a ${br(d.max)}${d.unidade && ` ${d.unidade}`}`;
};

/** "Rótulo  valor unidade" de cada número presente, na ordem pedida. */
export function tabelaDeNumeros(n: NumerosAssistente, chaves: (keyof NumerosAssistente)[] = Object.keys(GRANDEZAS) as (keyof NumerosAssistente)[]): string {
  return `<table class="as-tabela">${chaves.filter((k) => n[k] !== undefined).map((k) => {
    const g = GRANDEZAS[k];
    return `<tr data-n="${k}"><th>${g.rotulo}</th><td>${br(n[k]!, g.casas)}${g.unidade ? `\u00a0${g.unidade}` : ""}</td></tr>`;
  }).join("")}</table>`;
}

export const listaHtml = (itens: readonly string[], classe: string) =>
  itens.length ? `<ul class="${classe}">${itens.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : "";

let aberta: Promise<void> | null = null;

export function abrirAssistente(op: OpcoesAssistente): Promise<void> {
  return (aberta ??= janela(op).finally(() => (aberta = null)));
}

function janela(op: OpcoesAssistente): Promise<void> {
  const motor = new MotorPolares();
  const perfis: { asa?: PerfilLados; cauda?: PerfilLados } = { asa: op.iniciais.perfilAsa, cauda: op.iniciais.perfilCauda };
  /** o último resultado que ainda vale para o que está nos campos */
  let pronto: { r: Extract<Dimensionamento, { ok: true }>; dados: DadosAssistente } | null = null;
  /** muda a cada edição: resposta de pedido velho é jogada fora */
  let pedido = 0;

  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo vortices-fundo assistente-fundo";
  const campo = (c: CampoAssistente) => {
    const d = CAMPOS_ASSISTENTE[c], v = op.iniciais[c];
    return `<label class="pf-campo" data-c="${c}"><span class="campo-rotulo">${d.rotulo}</span><span class="pf-num"><input id="as-${c}" type="text" inputmode="decimal" autocomplete="off" value="${v == null ? "" : br(v, 4).replace(/\./g, "")}"/>${d.unidade ? `<small class="unidade">${d.unidade}</small>` : ""}</span><small class="pf-nota">${limites(c)}</small><p class="as-erro-campo" data-erro="${c}" hidden></p></label>`;
  };
  const perfil = (qual: "asa" | "cauda", rotulo: string) =>
    `<div class="pf-campo" data-perfil="${qual}"><span class="campo-rotulo">${rotulo}</span><span class="as-perfil"><b></b><button type="button" data-b="perfil" data-qual="${qual}">Trocar</button></span></div>`;
  fundo.innerHTML = `
    <div class="dialogo dialogo-vortices dialogo-assistente" role="dialog" aria-modal="true" aria-labelledby="as-titulo" tabindex="-1">
      <header><h2 id="as-titulo">Assistente de aeronave</h2><button type="button" data-b="fechar" aria-label="Fechar" title="Fechar">✕</button></header>
      <div class="mv-corpo">
        <section class="mv-entradas" aria-label="Entradas">
          <p class="pf-nota">Aeromodelo convencional: asa, fuselagem, estabilizador e deriva.</p>
          ${PRINCIPAIS.map(campo).join("")}
          ${perfil("asa", "Perfil da asa")}
          <p class="as-erro-campo" data-erro="perfilAsa" hidden></p>
          ${perfil("cauda", "Perfil da cauda (simétrico)")}
          <details data-avancado><summary>Mais opções</summary>${AVANCADOS.map(campo).join("")}<p class="pf-nota">Afilamento ${br(ASA_ASSISTENTE.afilamento)}; alongamento abaixo de ${br(ASA_ASSISTENTE.alongamentoMinimo)} é recusado.</p></details>
          <button type="button" class="destaque as-principal" data-b="calcular">Calcular</button>
        </section>
        <section class="mv-resultados" aria-label="Resultado">
          <p class="as-rotulo"><b>${ROTULO_ASSISTENTE}</b><br/>${USO_ASSISTENTE}</p>
          <div class="mv-andamento" hidden><span data-andamento></span><progress></progress></div>
          <p class="mv-erro" role="alert"></p>
          <div data-saida><p class="pf-nota">Preencha os campos e toque Calcular. O resultado aparece aqui.</p></div>
        </section>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(s: string) => fundo.querySelector<T>(s)!;
  const saida = q("[data-saida]"), andamento = q(".mv-andamento"), erroGeral = q(".mv-erro");
  const nomeDoPerfil = (qual: "asa" | "cauda") => perfis[qual]?.nome ?? (qual === "asa" ? "NACA 2412" : "NACA 0009");
  const mostrarPerfis = () => (["asa", "cauda"] as const).forEach((w) => (q(`[data-perfil="${w}"] b`).textContent = nomeDoPerfil(w)));

  const lerEntradas = (): EntradasAssistente => ({
    ...(Object.fromEntries((Object.keys(CAMPOS_ASSISTENTE) as CampoAssistente[]).map((c) => [c, lerNumero(q<HTMLInputElement>(`#as-${c}`).value)])) as Record<CampoAssistente, number | null>),
    ...(perfis.asa ? { perfilAsa: perfis.asa } : {}),
    ...(perfis.cauda ? { perfilCauda: perfis.cauda } : {}),
  });

  /** Erro no campo dele; o resto (partes, centro de massa) vai para o resultado. Abre "Mais opções" se preciso. */
  const mostrarErros = (erros: Record<string, string>) => {
    for (const p of fundo.querySelectorAll<HTMLElement>("[data-erro]")) {
      const msg = erros[p.dataset.erro!];
      p.hidden = !msg;
      p.textContent = msg ?? "";
      q(`[data-c="${p.dataset.erro}"] input`)?.setAttribute("aria-invalid", String(!!msg));
    }
    const fora = Object.entries(erros).filter(([k]) => !fundo.querySelector(`[data-erro="${k}"]`)).map(([, v]) => v);
    erroGeral.textContent = fora.join(" ");
    const primeiro = fundo.querySelector<HTMLElement>("[data-erro]:not([hidden])");
    if (primeiro) {
      if (primeiro.closest("details")) q<HTMLDetailsElement>("[data-avancado]").open = true;
      erroGeral.textContent ||= "Confira o campo marcado.";
      primeiro.closest("label, .pf-campo, p")!.scrollIntoView({ block: "nearest" });
    }
  };

  const rodando = (texto: string | null) => {
    andamento.hidden = !texto;
    q("[data-andamento]").textContent = texto ?? "";
  };

  const desenharResultado = (malhaFalhou: string | null) => {
    const { r } = pronto!, n = r.numeros;
    const cartao = (id: string, rotulo: string, valor: string, extra = "") => `<div class="mv-cartao" data-v="${id}"><span>${rotulo}</span><b>${valor}</b>${extra ? `<small>${extra}</small>` : ""}</div>`;
    saida.innerHTML = `
      <div class="as-acoes"><button type="button" class="destaque as-principal" data-b="aplicar">${op.temPartes ? "Trocar as partes" : "Criar as partes"}</button>
        <span class="pf-nota">${op.temPartes ? "Pede confirmação; dá para desfazer com ↶." : "Dá para desfazer com ↶."}</span></div>
      <div class="mv-cartoes">
        ${cartao("area", "Área da asa", `${br(n.area, 1)} dm²`, `alongamento ${br(n.alongamento, 1)} · carga ${br(n.cargaAlar, 0)} g/dm²`)}
        ${cartao("envergadura", "Envergadura", `${br(n.envergadura, 0)} mm`, `raiz ${br(n.cordaRaiz, 0)} · ponta ${br(n.cordaPonta, 0)} mm`)}
        ${cartao("estol", "Velocidade de estol", `${br(n.vEstol, 1)} m/s`, `CL máximo ${br(n.clMaxAsa)} · cruzeiro CL ${br(n.clCruzeiro)}`)}
        ${cartao("cg", r.cg === "informado" ? "Centro de massa" : "Onde o centro de massa deve ficar", `x = ${br(n.xCg, 0)} mm`, `de ${br(n.xCgMin, 0)} a ${br(n.xCgMax, 0)} mm`)}
        ${cartao("margem", r.cg === "informado" ? "Margem estática" : "Margem estática pedida", `${br(n.margem, 1)} %`, "da corda média")}
        ${cartao("pn", "Ponto neutro (o mais à frente)", `${br(n.hNeutro, 1)} %`, `x = ${br(n.xNeutro, 0)} mm`)}
        ${cartao("pnFormula", "pela fórmula", `${br(n.hNeutroFormula, 1)} %`)}
        ${cartao("pnMalha", "pela malha de vórtices", n.hNeutroMalha === undefined ? "—" : `${br(n.hNeutroMalha, 1)} %`)}
        ${cartao("cauda", "Cauda", `${br(n.areaH, 1)} + ${br(n.areaV, 1)} dm²`, `volumes ${br(n.vh)} e ${br(n.vv, 3)} · braço ${br(n.bracoH, 0)} mm`)}
      </div>
      ${malhaFalhou ? `<p class="pl-avisos">A malha de vórtices não respondeu (${esc(malhaFalhou)}): a margem usa só a fórmula.</p>` : ""}
      <h3>Avisos</h3>${listaHtml(r.avisos, "pl-avisos") || `<p class="pf-nota">Nenhum.</p>`}
      <h3>Todos os números</h3>${tabelaDeNumeros(n)}
      <h3>Hipóteses</h3>${listaHtml(r.hipoteses, "as-lista")}`;
  };

  const velho = () => {
    pedido++;
    motor.encerrar();
    rodando(null);
    if (pronto) {
      pronto = null;
      saida.classList.add("mv-velho");
      const b = saida.querySelector<HTMLButtonElement>('[data-b="aplicar"]');
      if (b) b.disabled = true;
      erroGeral.textContent = "Os campos mudaram: toque Calcular.";
    } else erroGeral.textContent = "";
  };

  const calcular = async () => {
    const eu = ++pedido;
    pronto = null;
    const e = lerEntradas();
    const erros = validarEntradas(e);
    mostrarErros(erros ?? {});
    saida.classList.remove("mv-velho");
    if (erros) return void (saida.innerHTML = "");
    saida.innerHTML = "";
    rodando("Calculando a polar do perfil…");
    const r = await dimensionarComPolares(e, (p, c) => motor.polar(p, c));
    if (eu !== pedido) return;
    if (!r.ok) {
      rodando(null);
      return mostrarErros(r.erros as Record<string, string>);
    }
    rodando("Conferindo o ponto neutro pela malha de vórtices…");
    const m = await conferirEmWorker(r.partes, r.condicao);
    if (eu !== pedido) return;
    rodando(null);
    const malha = "erro" in m ? undefined : m.hNeutro[1];
    let final = r;
    if (malha !== undefined) {
      // os avisos só do dimensionamento (polar, envergadura limitada) continuam; os da margem são refeitos
      const semMalha = analisar(r.partes, r.condicao), comMalha = analisar(r.partes, r.condicao, undefined, malha);
      if (semMalha.ok && comMalha.ok) final = { ...r, ...comMalha, avisos: [...comMalha.avisos, ...r.avisos.filter((a) => !semMalha.avisos.includes(a))] };
    }
    const nome = (e.perfilAsa ?? perfilAsaPadrao()).nome;
    pronto = { r: final, dados: { campos: camposDe(e), condicao: final.condicao, polar: { perfil: nome, re: final.numeros.reEstol }, massas: [] } };
    desenharResultado("erro" in m ? m.erro : null);
  };

  const trocarPerfil = async (qual: "asa" | "cauda") => {
    const { abrirSeletorPerfis } = await import("./seletorPerfis");
    const p = await abrirSeletorPerfis(qual === "cauda" ? { somenteSimetricos: true } : {});
    if (!p) return;
    perfis[qual] = { nome: p.nome, extradorso: p.extradorso, intradorso: p.intradorso };
    mostrarPerfis();
    velho();
  };

  return new Promise<void>((ok) => {
    const antes = document.activeElement as HTMLElement | null;
    const fechar = () => {
      pedido++;
      motor.encerrar();
      fundo.remove();
      antes?.focus?.();
      ok();
    };
    fundo.addEventListener("click", (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button");
      if (!b) return;
      if (b.dataset.b === "fechar") fechar();
      else if (b.dataset.b === "calcular") void calcular();
      else if (b.dataset.b === "perfil") void trocarPerfil(b.dataset.qual as "asa" | "cauda");
      else if (b.dataset.b === "aplicar" && pronto) void op.aplicar(pronto.r.partes, pronto.dados).then((feito) => feito && fechar());
    });
    fundo.addEventListener("input", (e) => {
      if ((e.target as Element).matches("input")) velho();
    });
    // as teclas não passam para os atalhos do CAD atrás da janela
    fundo.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") fechar();
      else if (e.key === "Enter" && (e.target as Element).matches("input")) void calcular();
    });
    document.body.append(fundo);
    mostrarPerfis();
    q(".dialogo-assistente").focus();
  });
}
