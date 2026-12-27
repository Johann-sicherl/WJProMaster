// Janela "Sustentação e arrasto" (malha de vórtices): o usuário escolhe uma asa da peça e vê CL, arrasto induzido,
// momento, ponto neutro e a distribuição na envergadura. A conta roda em Worker (src/aerofolios/vorticesCliente.ts);
// o que se pede a ela está em src/aerofolios/contaVortices.ts. docs/funcional/aerofolios.md §13.
//
// Entrada única (o app monta as asas com src/aerofolios/asasDaPeca.ts):
//
//   import { abrirMalhaVortices } from "./ui/malhaVortices";
//   const asas = doc.features.filter((f): f is FeatureAsa => f.tipo === "asa");
//   void abrirMalhaVortices(asas, { selecionada: idDaAsaTocada });
//
// Asa guiada por curvas precisa de `guiadas[id]` (`asaPorCurvas`, que lê os esboços); sem isso a janela diz por quê.

import "./seletorPerfis.css";
import "./malhaVortices.css";
import type { ParamAsa } from "../model";
import type { AsaGuiada } from "../aerofolios/asa";
import { ehMeiaAsa, type EntradaConta, type MalhaEscolhida, type PontoCurva, type PontoEscolhido } from "../aerofolios/contaVortices";
import { dominioDe, graficosDaCurva, graficosDaEnvergadura, type GraficoVortices } from "../aerofolios/graficosVortices";
import { formatar, maisProximo, type Dominio, type Ponto } from "../aerofolios/graficosPolar";
import { MotorVortices } from "../aerofolios/vorticesCliente";

export type AsaDaPeca = ParamAsa & { id: string; nome: string; suprimida?: boolean; recusa?: string };

export interface OpcoesVortices {
  /** `id` da asa que abre como principal */
  selecionada?: string;
  /** estações das asas guiadas por curvas, por `id` */
  guiadas?: Record<string, AsaGuiada>;
}

const LIMITES = "Estimativa de asa fina em ar sem atrito: não vê estol, viscosidade, espessura do perfil nem fuselagem. O arrasto é só o induzido (falta o dos perfis), e não há CL máximo.";
const HIPOTESES = "Ar seco. Momento em 1/4 da corda média. Meia asa soma o outro lado. Curva de −4° a 12°. Winglet e superfícies móveis ficam fora da conta.";
const LARG = 360, ALT = 230, M = { e: 46, d: 16, t: 8, b: 34 };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const rotuloMarca = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 5 });
const lerNumero = (t: string) => (t.trim() === "" ? NaN : Number(t.trim().replace(/\s/g, "").replace(",", ".").replace("−", "-")));

/** vale enquanto a página está aberta: fechar e reabrir não perde o que foi digitado */
const ultimos = { modo: "alfa" as "alfa" | "cl", alfa: "3", cl: "0,5", velocidade: "15", altitude: "0", temperatura: "20", malha: "normal" as MalhaEscolhida };

let aberta: Promise<void> | null = null;

export function abrirMalhaVortices(asas: AsaDaPeca[], op: OpcoesVortices = {}): Promise<void> {
  return (aberta ??= janela(asas.filter((a) => !a.suprimida), op).finally(() => (aberta = null)));
}

const escalas = (d: Dominio) => ({
  x: (v: number) => M.e + ((v - d.x[0]) / (d.x[1] - d.x[0])) * (LARG - M.e - M.d),
  y: (v: number) => ALT - M.b - ((v - d.y[0]) / (d.y[1] - d.y[0])) * (ALT - M.t - M.b),
});

function svgGrafico(g: GraficoVortices, d: Dominio): string {
  const { x, y } = escalas(d);
  const pts = (l: Ponto[]) => l.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(" ");
  // eixo do CDi tem números longos: uma marca sim, outra não
  const passo = g.casasX >= 4 && d.marcasX.length > 4 ? 2 : 1;
  const grade =
    d.marcasX.map((v, i) => `<line class="pl-grade${v === 0 ? " pl-zero" : ""}" x1="${x(v)}" x2="${x(v)}" y1="${M.t}" y2="${ALT - M.b}"/>${i % passo ? "" : `<text class="pl-marca" x="${x(v)}" y="${ALT - M.b + 13}" text-anchor="middle">${rotuloMarca(v)}</text>`}`).join("") +
    d.marcasY.map((v) => `<line class="pl-grade${v === 0 ? " pl-zero" : ""}" x1="${M.e}" x2="${LARG - M.d}" y1="${y(v)}" y2="${y(v)}"/><text class="pl-marca" x="${M.e - 5}" y="${y(v) + 4}" text-anchor="end">${rotuloMarca(v)}</text>`).join("");
  const curvas = g.series.map((s) => `<polyline class="pl-curva${s.tracejada ? " pl-baixa" : ""}" style="stroke:${s.cor}" points="${pts(s.pontos)}"/>${s.destaque ? `<circle class="pl-ponto" cx="${x(s.destaque[0]).toFixed(1)}" cy="${y(s.destaque[1]).toFixed(1)}" r="5" style="fill:${s.cor}"/>` : ""}`).join("");
  return `<svg class="pl-svg" viewBox="0 0 ${LARG} ${ALT}" role="img" aria-label="Gráfico ${esc(g.titulo)}">${grade}
    <text class="pl-eixo" x="${LARG - M.d}" y="${ALT - 4}" text-anchor="end">${g.rotuloX}</text>
    ${curvas}<g class="pl-cursor"></g></svg><div class="pl-balao" hidden></div>`;
}

const figura = (g: GraficoVortices) => {
  const d = dominioDe(g);
  return d ? `<figure class="pl-grafico" data-g="${g.id}"><figcaption>${g.titulo}</figcaption><div class="pl-area">${svgGrafico(g, d)}</div></figure>` : "";
};
const legenda = (series: GraficoVortices["series"]) =>
  series.length > 1 ? `<ul class="pl-legenda">${series.map((s) => `<li>${s.tracejada ? `<span class="pl-amostra"></span>` : `<i style="background:${s.cor}"></i>`}${esc(s.rotulo)}</li>`).join("")}</ul>` : "";

function cartoes(p: PontoEscolhido): string {
  const c = (id: string, rotulo: string, valor: string, extra = "") => `<div class="mv-cartao" data-v="${id}"><span>${rotulo}</span><b>${valor}</b>${extra ? `<small>${extra}</small>` : ""}</div>`;
  const pn = p.pontoNeutro;
  return `<div class="mv-cartoes">
    ${c("alfa", "Ângulo de ataque", `${formatar(p.alfa, 2)}°`)}
    ${c("cl", "Sustentação CL", formatar(p.CL, 3), `${formatar(p.sustentacaoN, 2)} N (${formatar(p.sustentacaoN / 9.80665, 2)} kgf)`)}
    ${c("cdi", "Arrasto induzido CDi", formatar(p.CDi, 5), `${formatar(p.arrastoN, 3)} N`)}
    ${c("cm", "Momento Cm", formatar(p.Cm, 4), `${formatar(p.momentoNm, 3)} N·m, em x = ${formatar(p.momentoEm, 1)} mm`)}
    ${c("oswald", "Fator de Oswald", p.oswald === null ? "—" : formatar(p.oswald, 3), p.CDi > 0 ? `CL/CDi ${formatar(p.CL / p.CDi, 1)}` : "")}
    ${c("pn", "Ponto neutro", pn === null ? "—" : `x = ${formatar(pn, 1)} mm`, pn === null ? "" : `${formatar(25 + (100 * (pn - p.momentoEm)) / p.corda, 1)} % da corda média`)}
    ${c("ref", "Referência (asa principal)", `${formatar(p.area / 1e4, 2)} dm²`, `corda média ${formatar(p.corda, 1)} mm · envergadura ${formatar(p.envergadura, 0)} mm`)}
    ${c("ar", "Densidade do ar", `${formatar(p.rho, 3)} kg/m³`, "usada nas forças")}
    ${c("clalfa", "CL por grau", formatar((p.CLalfa * Math.PI) / 180, 4), `Cm por grau ${formatar((p.Cmalfa * Math.PI) / 180, 4)}`)}
  </div>`;
}

function tabelaSuperficies(p: PontoEscolhido): string {
  if (p.superficies.length < 2) return "";
  return `<h3>Por superfície</h3><div class="pl-tabela"><table class="pf-tabela" data-v="superficies"><tr><th>Superfície</th><th>CL</th><th>Cm</th></tr>
    ${p.superficies.map((s) => `<tr><th>${esc(s.nome)}</th><td>${formatar(s.CL, 4)}</td><td>${formatar(s.Cm, 4)}</td></tr>`).join("")}</table></div>`;
}

function janela(asas: AsaDaPeca[], op: OpcoesVortices): Promise<void> {
  const motor = new MotorVortices();
  const principalInicial = asas.find((a) => a.id === op.selecionada) ?? asas.find((a) => !a.papel || a.papel === "asa") ?? asas[0];
  let principal = principalInicial?.id ?? "";
  let modo = ultimos.modo;
  let somar = true;
  const extras = new Set<string>();
  // as outras partes da mesma aeronave entram marcadas
  const marcarDaAeronave = () => {
    extras.clear();
    const a = asas.find((x) => x.id === principal);
    if (a?.aeronave) for (const o of asas) if (o.id !== principal && o.aeronave === a.aeronave) extras.add(o.id);
  };
  marcarDaAeronave();

  const fundo = document.createElement("div");
  fundo.className = "fundo-dialogo vortices-fundo";
  const num = (id: string, rotulo: string, un: string, valor: string) =>
    `<label class="pf-campo" data-c="${id}"><span class="campo-rotulo">${rotulo}</span><span class="pf-num"><input id="mv-${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(valor)}"/>${un ? `<small class="unidade">${un}</small>` : ""}</span></label>`;
  fundo.innerHTML = `
    <div class="dialogo dialogo-vortices" role="dialog" aria-modal="true" aria-labelledby="mv-titulo" tabindex="-1">
      <header><h2 id="mv-titulo">Sustentação e arrasto</h2><button type="button" data-b="fechar" aria-label="Fechar" title="Fechar">✕</button></header>
      <div class="mv-corpo">
        <section class="mv-entradas" aria-label="Entradas">
          <label class="pf-campo"><span class="campo-rotulo">Asa principal (referência)</span><span class="pf-num"><select id="mv-asa">${asas.map((a) => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join("")}</select></span></label>
          <fieldset class="mv-extras" hidden></fieldset>
          <label class="pf-chave" data-c="somar" hidden><input type="checkbox" id="mv-somar" checked/><span>Somar o outro lado (asa inteira)</span></label>
          <div class="mv-modo" role="group" aria-label="O que você quer fixar">
            <button type="button" data-modo="alfa">Ângulo</button><button type="button" data-modo="cl">CL desejado</button>
          </div>
          ${num("alfa", "Ângulo de ataque", "°", ultimos.alfa)}
          ${num("cl", "CL desejado", "", ultimos.cl)}
          ${num("velocidade", "Velocidade", "m/s", ultimos.velocidade)}
          <p class="pf-nota" data-kmh></p>
          ${num("altitude", "Altitude", "m", ultimos.altitude)}
          ${num("temperatura", "Temperatura", "°C", ultimos.temperatura)}
          <label class="pf-campo"><span class="campo-rotulo">Malha</span><span class="pf-num"><select id="mv-malha"><option value="normal">Normal (rápida)</option><option value="fina">Fina (mais lenta)</option></select></span></label>
          <p class="pf-nota">Velocidade, altitude e temperatura mudam as forças; CL e CDi quase não mudam abaixo de Mach 0,3. Dia quente: menos força.</p>
        </section>
        <section class="mv-resultados" aria-label="Resultados">
          <p class="mv-limites">${LIMITES}</p>
          <p class="pf-nota" data-hipoteses>${HIPOTESES}</p>
          <div class="mv-andamento" hidden><span data-andamento>Calculando…</span><progress></progress><button type="button" data-b="cancelar">Cancelar</button></div>
          <p class="mv-erro" role="alert"></p>
          <button type="button" data-b="calcular" hidden>Calcular de novo</button>
          <div data-saida></div>
        </section>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(s: string) => fundo.querySelector<T>(s)!;
  const dlg = q(".dialogo-vortices"), saida = q("[data-saida]"), andamento = q(".mv-andamento"), erro = q(".mv-erro"), denovo = q<HTMLButtonElement>('[data-b="calcular"]');
  const campo = (id: string) => q<HTMLInputElement>(`#mv-${id}`);
  q<HTMLSelectElement>("#mv-asa").value = principal;
  q<HTMLSelectElement>("#mv-malha").value = ultimos.malha;

  const asaDe = (id: string) => asas.find((a) => a.id === id)!;
  const escolhidas = () => [principal, ...asas.map((a) => a.id).filter((id) => id !== principal && extras.has(id))].filter(Boolean).map(asaDe);

  const desenharEntradas = () => {
    const outras = asas.filter((a) => a.id !== principal);
    const cx = q(".mv-extras");
    cx.hidden = !outras.length;
    cx.innerHTML = `<span class="campo-rotulo">Também na conta</span>${outras.map((a) => `<label class="pf-chave"><input type="checkbox" data-extra="${esc(a.id)}"${extras.has(a.id) ? " checked" : ""}/><span>${esc(a.nome)}</span></label>`).join("")}`;
    q('[data-c="somar"]').hidden = !escolhidas().some(ehMeiaAsa);
    for (const b of fundo.querySelectorAll<HTMLElement>("[data-modo]")) b.setAttribute("aria-pressed", String(b.dataset.modo === modo));
    q('[data-c="alfa"]').hidden = modo !== "alfa";
    q('[data-c="cl"]').hidden = modo !== "cl";
  };

  // ---------- conta ----------
  let escolhido: PontoEscolhido | null = null;
  let curva: PontoCurva[] = [];
  let graficos: GraficoVortices[] = [];
  let espera = 0;
  let inicio = 0;

  const desenhar = () => {
    const p = escolhido;
    if (!p) return void (saida.innerHTML = "");
    const daCurva = graficosDaCurva(curva, p), dist = graficosDaEnvergadura(p);
    graficos = [...daCurva, ...dist];
    saida.innerHTML = `
      ${cartoes(p)}
      ${p.avisos.length ? `<ul class="pl-avisos">${p.avisos.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
      ${tabelaSuperficies(p)}
      <h3>Na envergadura</h3>${legenda(dist[0].series)}<div class="pl-graficos">${dist.map(figura).join("")}</div>
      <h3>Variando o ângulo</h3><div class="pl-graficos">${daCurva.map(figura).join("")}</div>
      <p class="pf-nota" data-tempo></p>
      <p class="pf-nota">Toque num gráfico para ler os valores. Eixos da peça: x do ataque para a fuga; Cm positivo = nariz para cima. ${p.paineis} painéis${p.simetria ? " (um lado; o resultado é o da asa inteira)" : ""}.</p>`;
  };

  const rodando = (sim: boolean) => {
    andamento.hidden = !sim;
    if (sim) denovo.hidden = true;
  };

  const calcular = async () => {
    clearTimeout(espera);
    motor.cancelar();
    erro.textContent = "";
    denovo.hidden = true;
    if (!principal) return void (erro.textContent = "A peça não tem asa. Crie uma pela aba Toolbox e volte aqui.");
    const n = (id: string) => lerNumero(campo(id).value);
    const entrada: EntradaConta = {
      asas: escolhidas().map((a) => ({ nome: a.nome, param: a, guiada: op.guiadas?.[a.id], recusa: a.recusa })),
      somarOutroLado: somar, modo, alfa: n("alfa"), cl: n("cl"), velocidade: n("velocidade"), altitude: n("altitude"), temperatura: n("temperatura"), malha: ultimos.malha,
    };
    const falta = [modo === "alfa" ? ["alfa", "o ângulo de ataque"] : ["cl", "o CL desejado"], ["velocidade", "a velocidade"], ["altitude", "a altitude"], ["temperatura", "a temperatura"]].find(([id]) => !Number.isFinite(n(id)));
    if (falta) {
      saida.innerHTML = "";
      return void (erro.textContent = `Confira ${falta[1]}: precisa ser um número.`);
    }
    rodando(true);
    saida.classList.add("mv-velho");
    const barra = andamento.querySelector("progress")!, texto = q("[data-andamento]");
    barra.removeAttribute("value");
    texto.textContent = "Calculando…";
    let pontos: PontoCurva[] = [];
    inicio = performance.now();
    try {
      const completa = await motor.calcular(entrada, (parcial) => {
        if (parcial.tipo === "escolhido") {
          escolhido = parcial.ponto;
          curva = [];
          saida.classList.remove("mv-velho");
          desenhar();
        } else {
          pontos = [...pontos, parcial.ponto];
          barra.max = parcial.total;
          barra.value = parcial.feitos;
          texto.textContent = `Curva: ângulo ${parcial.feitos} de ${parcial.total}`;
          // a curva entra de uma vez no fim: redesenhar a cada ponto apagaria a leitura tocada
          if (parcial.feitos === parcial.total) {
            curva = pontos;
            desenhar();
          }
        }
      });
      // cancelada por outro pedido: quem pediu cuida da tela
      if (!completa) return;
      rodando(false);
      const t = saida.querySelector("[data-tempo]");
      if (t) t.textContent = `Conta feita em ${formatar((performance.now() - inicio) / 1000, 2)} s.`;
    } catch (e) {
      rodando(false);
      escolhido = null;
      saida.innerHTML = "";
      erro.textContent = (e as Error).message;
    }
  };

  /** um respiro: digitar não dispara uma conta por tecla; a conta velha para na hora */
  const mudou = () => {
    clearTimeout(espera);
    motor.cancelar();
    rodando(false);
    if (escolhido) saida.classList.add("mv-velho");
    espera = window.setTimeout(() => void calcular(), 250);
  };

  const kmh = () => {
    const v = lerNumero(campo("velocidade").value);
    q("[data-kmh]").textContent = Number.isFinite(v) ? `= ${formatar(v * 3.6, 1)} km/h` : "";
  };

  // ---------- leitura no gráfico ----------
  const apontar = (e: PointerEvent) => {
    const svg = (e.target as Element).closest<SVGSVGElement>(".pl-svg");
    if (!svg) return;
    const area = svg.parentElement!;
    const g = graficos.find((x) => x.id === area.parentElement!.dataset.g);
    const d = g && dominioDe(g);
    if (!g || !d) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * LARG, py = ((e.clientY - r.top) / r.height) * ALT;
    const { x, y } = escalas(d);
    const todos = g.series.flatMap((s) => s.pontos.map((p) => ({ s, p })));
    const k = maisProximo(todos.map(({ p }) => [x(p[0]), y(p[1])] as Ponto), px, py);
    if (k < 0) return;
    const { s, p } = todos[k];
    area.querySelector(".pl-cursor")!.innerHTML = `<circle class="pl-ponto" cx="${x(p[0])}" cy="${y(p[1])}" r="4" style="fill:${s.cor}"/>`;
    const balao = area.querySelector<HTMLElement>(".pl-balao")!;
    const unidadeX = g.rotuloX === "α (°)" ? `α ${formatar(p[0], 1)}°` : g.rotuloX === "CDi" ? `CDi ${formatar(p[0], 5)}` : `${formatar(p[0], 0)} mm`;
    balao.innerHTML = `<div><b>${unidadeX}</b></div><div><i style="background:${s.cor}"></i>${formatar(p[1], g.casasY)}</div>${g.series.length > 1 ? `<div><small>${esc(s.rotulo)}</small></div>` : ""}`;
    balao.hidden = false;
    balao.classList.toggle("pl-esquerda", e.clientX - r.left > r.width / 2);
  };
  saida.addEventListener("pointerdown", apontar);
  saida.addEventListener("pointermove", apontar);

  return new Promise<void>((ok) => {
    const antes = document.activeElement as HTMLElement | null;
    const fechar = () => {
      clearTimeout(espera);
      motor.encerrar();
      fundo.remove();
      antes?.focus?.();
      ok();
    };
    fundo.addEventListener("click", (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button");
      if (!b) return;
      if (b.dataset.b === "fechar") return fechar();
      if (b.dataset.b === "cancelar") {
        clearTimeout(espera);
        motor.cancelar();
        rodando(false);
        denovo.hidden = false;
        erro.textContent = "Conta cancelada.";
        return;
      }
      if (b.dataset.b === "calcular") return void calcular();
      if (b.dataset.modo) {
        modo = ultimos.modo = b.dataset.modo as "alfa" | "cl";
        desenharEntradas();
        mudou();
      }
    });
    fundo.addEventListener("input", (e) => {
      const el = e.target as HTMLInputElement;
      const id = el.id.replace("mv-", "");
      if (el.tagName !== "INPUT" || !(id in ultimos)) return;
      (ultimos as Record<string, string>)[id] = el.value;
      if (id === "velocidade") kmh();
      mudou();
    });
    fundo.addEventListener("change", (e) => {
      const el = e.target as HTMLInputElement & HTMLSelectElement;
      if (el.id === "mv-asa") {
        principal = el.value;
        marcarDaAeronave();
      } else if (el.id === "mv-malha") ultimos.malha = el.value as MalhaEscolhida;
      else if (el.id === "mv-somar") somar = el.checked;
      else if (el.dataset.extra) el.checked ? extras.add(el.dataset.extra) : extras.delete(el.dataset.extra);
      else return;
      desenharEntradas();
      mudou();
    });
    // as teclas não passam para os atalhos do CAD atrás da janela
    fundo.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") fechar();
    });
    document.body.append(fundo);
    desenharEntradas();
    kmh();
    dlg.focus();
    void calcular();
  });
}
