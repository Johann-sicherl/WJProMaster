// Parte "Polares" do detalhe do seletor de perfis (F6b): pede as polares ao Worker, desenha os cinco gráficos em
// SVG, a tabela de valores, os avisos e as polares importadas. Contas em src/aerofolios/graficosPolar.ts.
// docs/funcional/aerofolios.md §8.

import {
  dominio, formatar, GRAFICOS, lerEmAlfa, maisProximo, noAlfaDaCorda, tabelaValores, trechos, type Dominio, type Grafico, type Ponto,
} from "../aerofolios/graficosPolar";
import type { PerfilAero } from "../aerofolios/perfil";
import { resumirPolar, type Polar, type PolarCalculada } from "../aerofolios/polar";
import { MotorPolares } from "../aerofolios/polaresCliente";
import { lerPolarTexto } from "../aerofolios/polarTexto";

export interface SeriePerfil {
  id: string;
  perfil: PerfilAero;
  cor: string;
}

export interface CondicaoTela {
  re: number;
  mach: number;
}

export interface PainelPolares {
  el: HTMLElement;
  /** perfis a mostrar (o atual primeiro) e a condição de voo (null = dados de voo inválidos) */
  atualizar(series: SeriePerfil[], condicao: CondicaoTela | null): void;
  encerrar(): void;
}

/** vale enquanto a página está aberta: fechar e reabrir o seletor não perde o que já foi aberto ou importado */
let aberto = false;
const importadas = new Map<string, Polar[]>();
const MAXIMO_IMPORTADAS = 4;

interface Serie {
  rotulo: string;
  cor: string;
  polar: Polar;
  importada: boolean;
}

const LARG = 360, ALT = 230, M = { e: 42, d: 16, t: 8, b: 34 };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const rotuloMarca = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 4 });

const escalas = (d: Dominio) => ({
  x: (v: number) => M.e + ((v - d.x[0]) / (d.x[1] - d.x[0])) * (LARG - M.e - M.d),
  y: (v: number) => ALT - M.b - ((v - d.y[0]) / (d.y[1] - d.y[0])) * (ALT - M.t - M.b),
});

function svgGrafico(g: Grafico, d: Dominio, series: Serie[]): string {
  const { x, y } = escalas(d);
  const pts = (l: Ponto[]) => l.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(" ");
  const grade =
    d.marcasX.map((v) => `<line class="pl-grade${v === 0 ? " pl-zero" : ""}" x1="${x(v)}" x2="${x(v)}" y1="${M.t}" y2="${ALT - M.b}"/><text class="pl-marca" x="${x(v)}" y="${ALT - M.b + 13}" text-anchor="middle">${rotuloMarca(v)}</text>`).join("") +
    d.marcasY.map((v) => `<line class="pl-grade${v === 0 ? " pl-zero" : ""}" x1="${M.e}" x2="${LARG - M.d}" y1="${y(v)}" y2="${y(v)}"/><text class="pl-marca" x="${M.e - 5}" y="${y(v) + 4}" text-anchor="end">${rotuloMarca(v)}</text>`).join("");
  const curvas = series.map((s) => {
    const p = g.pontos(s.polar.curvas);
    if (s.importada)
      return `<g class="pl-importada" style="color:${s.cor}"><polyline points="${pts(p.map((q) => q.p))}"/>${p.map((q) => `<circle cx="${x(q.p[0]).toFixed(1)}" cy="${y(q.p[1]).toFixed(1)}" r="2.6"/>`).join("")}</g>`;
    return trechos(p).map((t) => `<polyline class="pl-curva${t.baixa ? " pl-baixa" : ""}" style="stroke:${s.cor}" points="${pts(t.pontos)}"/>`).join("");
  }).join("");
  const recorte = `pl-r-${g.id}`;
  return `<svg class="pl-svg" viewBox="0 0 ${LARG} ${ALT}" role="img" aria-label="Gráfico ${g.titulo}">
    <clipPath id="${recorte}"><rect x="${M.e}" y="${M.t - 3}" width="${LARG - M.e - M.d + 3}" height="${ALT - M.t - M.b + 6}"/></clipPath>
    ${grade}
    <text class="pl-eixo" x="${LARG - M.d}" y="${ALT - 4}" text-anchor="end">${g.rotuloX}</text>
    <g clip-path="url(#${recorte})">${curvas}<g class="pl-cursor"></g></g>
  </svg><div class="pl-balao" hidden></div>`;
}

export function criarPainelPolares(ncritInicial: number, aoMudarNcrit: (n: number) => void): PainelPolares {
  const motor = new MotorPolares();
  const el = document.createElement("div");
  el.className = "pf-polares";
  el.innerHTML = `
    <h3>Polares <span class="pl-selo" title="Calculadas pela rede NeuralFoil; a referência dela é o XFOIL, não ensaio em túnel">estimado</span></h3>
    <button type="button" data-p="abrir">Ver polares (Cl, Cd, Cm)</button>
    <div data-p="conteudo" hidden>
      <div class="pl-comandos">
        <label class="pl-ncrit" title="Turbulência do ar para a transição: 9 = túnel/ar calmo; menor = ar mais agitado"><span>Ncrit</span><input data-p="ncrit" type="text" inputmode="decimal" autocomplete="off" value="${String(ncritInicial).replace(".", ",")}"/></label>
        <button type="button" data-p="importar">Importar polar…</button>
        <input type="file" data-p="arquivo" hidden accept=".txt,.pol,.csv,.dat"/>
      </div>
      <p class="pf-nota" data-p="estado" role="status"></p>
      <button type="button" data-p="denovo" hidden>Tentar de novo</button>
      <div data-p="resultado"></div>
    </div>`;
  const q = <T extends HTMLElement>(n: string) => el.querySelector<T>(`[data-p="${n}"]`)!;

  let series: SeriePerfil[] = [];
  let condicao: CondicaoTela | null = null;
  let ncrit = ncritInicial;
  let desenhadas: Serie[] = [];
  let pedido = 0;
  let espera = 0;
  let erroImportar = "";
  let encerrado = false;
  const calculadas = new Map<string, Promise<PolarCalculada>>();
  const chave = (s: SeriePerfil) => `${s.id}|${Math.round(condicao!.re)}|${ncrit}|${condicao!.mach.toFixed(2)}`;

  const calcular = (s: SeriePerfil) => {
    const k = chave(s);
    let p = calculadas.get(k);
    if (!p) {
      p = motor.polar(s.perfil, { re: condicao!.re, mach: condicao!.mach, ncrit });
      p.catch(() => calculadas.delete(k));
      calculadas.set(k, p);
      if (calculadas.size > 60) calculadas.delete(calculadas.keys().next().value!);
    }
    return p;
  };

  const estado = (t: string) => (q("estado").textContent = t);

  const desenhar = (feitas: PolarCalculada[]) => {
    desenhadas = [];
    const notas: string[] = [];
    series.forEach((s, i) => {
      const calc = feitas[i];
      desenhadas.push({ rotulo: s.perfil.nome, cor: s.cor, polar: calc.polar, importada: false });
      for (const a of calc.polar.avisos) notas.push(series.length > 1 ? `${s.perfil.nome}: ${a}` : a);
    });
    series.forEach((s) => {
      const angulo = s.perfil.transformacao.angulo;
      (importadas.get(s.id) ?? []).forEach((p) => {
        desenhadas.push({ rotulo: `${p.nome} (importada)`, cor: s.cor, polar: noAlfaDaCorda(p, angulo), importada: true });
        for (const a of p.avisos) notas.push(`${p.nome}: ${a}`);
        if (Math.abs(angulo) > 0.05) notas.push(`${p.nome}: α ajustado em ${angulo > 0 ? "−" : "+"}${formatar(Math.abs(angulo), 1)}° (o app mede o ângulo pela corda do perfil, o arquivo pelo eixo x).`);
        if (p.re !== null && condicao && Math.abs(p.re / condicao.re - 1) > 0.1) notas.push(`${p.nome}: o arquivo é de Re ${Math.round(p.re).toLocaleString("pt-BR")}, diferente da condição de voo.`);
      });
    });

    const resumos = desenhadas.map((s, i) => (s.importada ? resumirPolar(s.polar.curvas) : feitas[i].resumo));
    const linha = (s: Serie) => `<i class="${s.importada ? "pl-marca-imp" : ""}" style="background:${s.cor};color:${s.cor}"></i>`;
    const tiraveis = series.flatMap((s) => (importadas.get(s.id) ?? []).map((p, i) => `<button type="button" data-tirar-polar="${esc(s.id)}" data-i="${i}">✕ ${esc(p.nome)}</button>`));
    q("resultado").innerHTML = `
      <p class="pl-cond">Re <b>${Math.round(condicao!.re).toLocaleString("pt-BR")}</b> · Mach <b>${formatar(condicao!.mach, 3)}</b> · Ncrit <b>${String(ncrit).replace(".", ",")}</b></p>
      <ul class="pl-legenda">${desenhadas.map((s) => `<li>${linha(s)}${esc(s.rotulo)}</li>`).join("")}<li><span class="pl-amostra"></span>tracejado = confiança baixa</li></ul>
      <div class="pl-graficos">${GRAFICOS.map((g) => {
        const d = dominio(g, desenhadas.map((s) => s.polar.curvas));
        return d ? `<figure class="pl-grafico" data-g="${g.id}"><figcaption>${g.titulo}</figcaption><div class="pl-area">${svgGrafico(g, d, desenhadas)}</div></figure>` : "";
      }).join("")}</div>
      <div class="pl-tabela"><table class="pf-tabela"><tr><th>Valor</th>${desenhadas.map((s) => `<th>${linha(s)}${esc(s.rotulo)}</th>`).join("")}</tr>
        ${tabelaValores(resumos).map((l) => `<tr><th>${l.rotulo}</th>${l.valores.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</table></div>
      ${tiraveis.length ? `<div class="pl-tirar">${tiraveis.join("")}</div>` : ""}
      ${erroImportar ? `<p class="pl-avisos">${esc(erroImportar)}</p>` : ""}
      ${notas.length ? `<ul class="pl-avisos">${notas.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      <p class="pf-nota">Toque num gráfico para ler os valores. Polares estimadas (NeuralFoil); não substituem ensaio.</p>`;
  };

  const rodar = () => {
    clearTimeout(espera);
    q("denovo").hidden = true;
    if (!aberto || encerrado) return;
    const meu = ++pedido;
    if (!series.length) return;
    if (!condicao) {
      q("resultado").innerHTML = "";
      return void estado("Confira a condição de voo para calcular.");
    }
    if (!(ncrit >= 1 && ncrit <= 20)) return void estado("Ncrit vai de 1 a 20.");
    // um respiro: quem digita a velocidade não dispara um cálculo por tecla
    espera = window.setTimeout(async () => {
      const lento = window.setTimeout(() => meu === pedido && estado("Calculando…"), 150);
      try {
        const feitas = await Promise.all(series.map(calcular));
        if (meu !== pedido || encerrado) return;
        estado("");
        desenhar(feitas);
      } catch (e) {
        if (meu !== pedido || encerrado) return;
        q("resultado").innerHTML = "";
        estado((e as Error).message);
        q("denovo").hidden = false;
      } finally {
        clearTimeout(lento);
      }
    }, 200);
  };

  const mostrar = () => {
    q("abrir").hidden = aberto;
    q("conteudo").hidden = !aberto;
  };

  const importar = async (arquivo: File) => {
    const alvo = series[0];
    if (!alvo) return;
    erroImportar = "";
    try {
      const polar = lerPolarTexto(await arquivo.text(), arquivo.name);
      const lista = (importadas.get(alvo.id) ?? []).filter((p) => p.nome !== polar.nome || p.re !== polar.re);
      importadas.set(alvo.id, [...lista, polar].slice(-MAXIMO_IMPORTADAS));
    } catch (e) {
      erroImportar = `Não foi possível importar ${arquivo.name}: ${(e as Error).message}`;
    }
    rodar();
  };

  // ---------- leitura no gráfico ----------
  const esconder = (area: HTMLElement) => {
    area.querySelector(".pl-cursor")!.innerHTML = "";
    area.querySelector<HTMLElement>(".pl-balao")!.hidden = true;
  };

  const apontar = (e: PointerEvent) => {
    const svg = (e.target as Element).closest<SVGSVGElement>(".pl-svg");
    if (!svg) return;
    const area = svg.parentElement!;
    const g = GRAFICOS.find((x) => x.id === area.parentElement!.dataset.g)!;
    const d = dominio(g, desenhadas.map((s) => s.polar.curvas));
    if (!d) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * LARG, py = ((e.clientY - r.top) / r.height) * ALT;
    const { x, y } = escalas(d);
    const ponto = (a: number, b: number, cor: string) => `<circle class="pl-ponto" cx="${x(a)}" cy="${y(b)}" r="4" style="fill:${cor}"/>`;
    let marcacao = "", linhas: string[] = [];
    if (g.id === "cl-cd") {
      // Cd não é único em α: vale o ponto mais perto do dedo, entre todas as curvas
      const todos = desenhadas.flatMap((s) => g.pontos(s.polar.curvas).map((q) => ({ s, q })));
      const k = maisProximo(todos.map(({ q }) => [x(q.p[0]), y(q.p[1])] as Ponto), px, py);
      if (k < 0) return;
      const { s, q } = todos[k];
      marcacao = ponto(q.p[0], q.p[1], s.cor);
      linhas = [`<b>α ${formatar(q.alfa, 1)}°</b>`, `<i style="background:${s.cor}"></i>Cl ${formatar(q.p[1], 2)} · Cd ${formatar(q.p[0], 4)}`, `<small>${esc(s.rotulo)}</small>`];
    } else {
      const alfa = Math.round(Math.min(d.x[1], Math.max(d.x[0], d.x[0] + ((px - M.e) / (LARG - M.e - M.d)) * (d.x[1] - d.x[0]))) * 2) / 2;
      linhas = [`<b>α ${formatar(alfa, 1)}°</b>`];
      for (const s of desenhadas) {
        const v = lerEmAlfa(s.polar.curvas, alfa);
        const valor = g.id === "cl-alfa" ? v.cl : g.id === "cd-alfa" ? v.cd : g.id === "cm-alfa" ? v.cm : v.cl !== null && v.cd ? v.cl / v.cd : null;
        if (valor === null) continue;
        marcacao += ponto(alfa, valor, s.cor);
        linhas.push(`<i style="background:${s.cor}"></i>${formatar(valor, g.casasY)}${desenhadas.length > 1 ? ` <small>${esc(s.rotulo)}</small>` : ""}`);
      }
      marcacao = `<line class="pl-fio" x1="${x(alfa)}" x2="${x(alfa)}" y1="${M.t}" y2="${ALT - M.b}"/>` + marcacao;
    }
    area.querySelector(".pl-cursor")!.innerHTML = marcacao;
    const balao = area.querySelector<HTMLElement>(".pl-balao")!;
    balao.innerHTML = linhas.map((l) => `<div>${l}</div>`).join("");
    balao.hidden = false;
    // do lado oposto ao dedo, para não ficar embaixo dele
    balao.classList.toggle("pl-esquerda", e.clientX - r.left > r.width / 2);
  };
  el.addEventListener("pointerdown", apontar);
  el.addEventListener("pointermove", apontar);
  // mouse saiu: some; no toque o balão fica até tocar em outro gráfico
  el.addEventListener("pointerout", (e) => {
    const area = (e.target as Element).closest<HTMLElement>(".pl-area");
    if (area && e.pointerType === "mouse" && !area.contains(e.relatedTarget as Node | null)) esconder(area);
  });

  el.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.dataset.p === "abrir") {
      aberto = true;
      mostrar();
      return rodar();
    }
    if (b.dataset.p === "importar") return q<HTMLInputElement>("arquivo").click();
    if (b.dataset.p === "denovo") return rodar();
    if (b.dataset.tirarPolar) {
      const lista = importadas.get(b.dataset.tirarPolar) ?? [];
      importadas.set(b.dataset.tirarPolar, lista.filter((_, i) => i !== Number(b.dataset.i)));
      erroImportar = "";
      rodar();
    }
  });
  q("arquivo").addEventListener("change", (e) => {
    const campo = e.target as HTMLInputElement;
    const f = campo.files?.[0];
    campo.value = "";
    if (f) void importar(f);
  });
  q<HTMLInputElement>("ncrit").addEventListener("input", (e) => {
    ncrit = Number((e.target as HTMLInputElement).value.trim().replace(",", ".") || NaN);
    if (ncrit >= 1 && ncrit <= 20) aoMudarNcrit(ncrit);
    rodar();
  });

  mostrar();
  return {
    el,
    atualizar(s, c) {
      if (s[0]?.id !== series[0]?.id) erroImportar = "";
      series = s;
      condicao = c;
      mostrar();
      rodar();
    },
    encerrar() {
      encerrado = true;
      clearTimeout(espera);
      motor.encerrar();
    },
  };
}
