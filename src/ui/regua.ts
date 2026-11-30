// Régua em escala real sobre a vista do WJCAD: 1 mm da régua = 1 mm físico na tela, pela calibração
// da tela (a mesma do Escala real 1:1, esboço/escalaReal.ts). Dois ponteiros (início e fim) arrastáveis
// por toque, caneta ou mouse; toque na faixa leva o ponteiro mais próximo até o ponto. Não mexe no modelo.
import { abrirCalibracao, lerPxPorMm, pxPorMmAutomatico } from "../esboco/escalaReal";
import {
  arredondarMm, comprimentoMm, distanciaMm, limitarMm, numeroBR, pxParaMm, textoMedida, tracosDaRegua,
} from "./reguaCalculo";

const CHAVE = "wjcad:regua";
interface Estado { horizontal: boolean; a: number; b: number; travar: boolean; fora: number }
const PADRAO: Estado = { horizontal: true, a: 20, b: 100, travar: false, fora: 140 };
const FAIXA = 72; // espessura da faixa da régua em px CSS

let aberta: { fechar: () => void } | null = null;
export const reguaAberta = () => aberta !== null;

function lerEstado(): Estado {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
    if (v && typeof v === "object") return { ...PADRAO, ...v };
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return { ...PADRAO };
}
function gravarEstado(e: Estado) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(e));
  } catch {
    /* vale só nesta sessão */
  }
}

/** px CSS por mm: calibração salva, ficha do aparelho ou calibração com o usuário (null = cancelou). */
export async function obterPxPorMm(avisar: (t: string, ms?: number) => void): Promise<number | null> {
  const salvo = lerPxPorMm();
  if (salvo) return salvo;
  const auto = await pxPorMmAutomatico();
  if (auto) return auto.px;
  avisar("Antes, calibre a escala da tela (uma vez por aparelho).", 6000);
  return await abrirCalibracao();
}

/** Liga/desliga a régua. */
export async function alternarRegua(avisar: (t: string, ms?: number) => void) {
  if (aberta) return aberta.fechar();
  const px = await obterPxPorMm(avisar);
  if (px === null) return;
  abrirRegua(px, avisar);
}

function abrirRegua(pxInicial: number, avisar: (t: string, ms?: number) => void) {
  let px = pxInicial;
  const est = lerEstado();
  let escolhido: "a" | "b" = "b";

  const raiz = document.createElement("div");
  raiz.className = "regua";
  raiz.setAttribute("role", "group");
  raiz.setAttribute("aria-label", "Régua em escala real");
  raiz.innerHTML = `
    <div class="regua-faixa" data-faixa><svg class="regua-traco" aria-hidden="true"></svg>
      <div class="regua-entre" data-entre></div>
      <div class="regua-pino" data-pino="a" role="slider" aria-label="Ponteiro de início"><span>I</span></div>
      <div class="regua-pino" data-pino="b" role="slider" aria-label="Ponteiro de fim"><span>F</span></div>
    </div>
    <div class="regua-painel" data-painel>
      <div class="regua-leitura" aria-live="polite"><b data-mm></b><span data-cm></span></div>
      <div class="regua-linha">
        <button data-a="menos" aria-label="Recuar o ponteiro escolhido 0,1 mm">−0,1</button>
        <button data-a="escolher" aria-label="Trocar o ponteiro escolhido"></button>
        <button data-a="mais" aria-label="Avançar o ponteiro escolhido 0,1 mm">+0,1</button>
      </div>
      <div class="regua-linha">
        <label><input type="checkbox" data-travar /> mm inteiro</label>
        <button data-a="girar">Girar</button>
        <button data-a="zerar">Zerar</button>
        <button data-a="calibrar">Calibrar</button>
        <button data-a="x" class="destaque">Fechar</button>
      </div>
      <div class="regua-nota" data-nota></div>
    </div>`;
  document.body.appendChild(raiz);
  const $ = <T extends HTMLElement>(s: string) => raiz.querySelector(s) as T;
  const faixa = $<HTMLElement>("[data-faixa]");
  const painel = $<HTMLElement>("[data-painel]");
  const svg = raiz.querySelector("svg") as unknown as SVGSVGElement;
  const entre = $<HTMLElement>("[data-entre]");
  const pinos = { a: $<HTMLElement>('[data-pino="a"]'), b: $<HTMLElement>('[data-pino="b"]') };
  const caixaTravar = $<HTMLInputElement>("[data-travar]");
  caixaTravar.checked = est.travar;

  /** Comprimento da faixa (px CSS) no eixo principal. */
  const compPx = () => (est.horizontal ? window.innerWidth : window.innerHeight);
  const compMm = () => comprimentoMm(compPx(), px);

  function posicionarFaixa() {
    raiz.classList.toggle("regua-h", est.horizontal);
    raiz.classList.toggle("regua-v", !est.horizontal);
    const max = (est.horizontal ? window.innerHeight : window.innerWidth) - FAIXA - 8;
    est.fora = Math.min(Math.max(est.fora, 0), Math.max(max, 0));
    if (est.horizontal) {
      faixa.style.cssText = `left:0;width:${compMm() * px}px;top:${est.fora}px;height:${FAIXA}px`;
    } else {
      faixa.style.cssText = `top:0;height:${compMm() * px}px;left:${est.fora}px;width:${FAIXA}px`;
    }
    // painel: do lado em que sobra mais espaço
    painel.style.cssText = "";
    if (est.horizontal) {
      const abaixo = window.innerHeight - (est.fora + FAIXA) > 190;
      painel.style.cssText = abaixo ? `left:8px;top:${est.fora + FAIXA + 8}px` : `left:8px;top:${Math.max(est.fora - 188, 4)}px`;
    } else {
      const direita = window.innerWidth - (est.fora + FAIXA) > 330;
      painel.style.cssText = direita ? `top:8px;left:${est.fora + FAIXA + 8}px` : `top:8px;left:${Math.max(est.fora - 322, 4)}px`;
    }
  }

  function desenharTracos() {
    const mm = compMm();
    const cp = mm * px;
    const h = est.horizontal;
    svg.setAttribute("width", String(h ? cp : FAIXA));
    svg.setAttribute("height", String(h ? FAIXA : cp));
    const partes: string[] = [], textos: string[] = [];
    for (const t of tracosDaRegua(mm, px)) {
      const p = (t.mm * px).toFixed(2);
      const len = t.nivel === 2 ? 30 : t.nivel === 1 ? 21 : 13;
      partes.push(h ? `<line x1="${p}" y1="0" x2="${p}" y2="${len}"/>` : `<line x1="0" y1="${p}" x2="${len}" y2="${p}"/>`);
      if (t.rotulo !== undefined && t.mm > 0) {
        textos.push(h ? `<text x="${p}" y="46" text-anchor="middle">${t.rotulo}</text>` : `<text x="36" y="${(t.mm * px + 4).toFixed(2)}">${t.rotulo}</text>`);
      }
    }
    svg.innerHTML = `<g stroke="#1e2730" stroke-width="1">${partes.join("")}</g>${textos.join("")}`;
  }

  function leitura() {
    const d = distanciaMm(est.a, est.b);
    const t = textoMedida(d);
    $<HTMLElement>("[data-mm]").textContent = t.mm;
    $<HTMLElement>("[data-cm]").textContent = ` = ${t.cm}`;
    const nome = escolhido === "a" ? "Início" : "Fim";
    $<HTMLElement>('[data-a="escolher"]').textContent = `Ajustando: ${nome} (${numeroBR(escolhido === "a" ? est.a : est.b, 1)} mm)`;
    $<HTMLElement>("[data-nota]").textContent = `Escala da calibração desta tela: ${numeroBR(px, 3)} px por mm. Em 100 mm na régua, 100 mm no objeto.`;
  }

  function posicionarPinos() {
    est.a = limitarMm(est.a, compMm());
    est.b = limitarMm(est.b, compMm());
    const h = est.horizontal;
    for (const k of ["a", "b"] as const) {
      const v = (k === "a" ? est.a : est.b) * px;
      pinos[k].style.cssText = h ? `left:${v}px;top:0;height:${FAIXA}px` : `top:${v}px;left:0;width:${FAIXA}px`;
      pinos[k].classList.toggle("escolhido", escolhido === k);
      pinos[k].setAttribute("aria-valuenow", String(Math.round((k === "a" ? est.a : est.b) * 10) / 10));
    }
    const i = Math.min(est.a, est.b) * px, f = Math.max(est.a, est.b) * px;
    entre.style.cssText = h ? `left:${i}px;width:${f - i}px;top:0;height:${FAIXA}px` : `top:${i}px;height:${f - i}px;left:0;width:${FAIXA}px`;
    leitura();
  }

  const passo = () => (est.travar ? 1 : 0.1);
  /** Posição do ponteiro (mm na régua) para a coordenada do evento. */
  function mmDoEvento(ev: PointerEvent): number {
    const r = faixa.getBoundingClientRect();
    const px0 = est.horizontal ? ev.clientX - r.left - faixa.clientLeft : ev.clientY - r.top - faixa.clientTop;
    return limitarMm(arredondarMm(pxParaMm(px0, px), passo()), compMm());
  }
  const gravar = () => gravarEstado(est);

  // arrastar um ponteiro
  for (const k of ["a", "b"] as const) {
    const el = pinos[k];
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      escolhido = k;
      el.setPointerCapture(ev.pointerId);
      posicionarPinos();
    });
    el.addEventListener("pointermove", (ev) => {
      if (!el.hasPointerCapture(ev.pointerId)) return;
      est[k] = mmDoEvento(ev);
      posicionarPinos();
    });
    const soltar = (ev: PointerEvent) => {
      if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
      gravar();
    };
    el.addEventListener("pointerup", soltar);
    el.addEventListener("pointercancel", soltar);
    el.addEventListener("keydown", (ev) => {
      const dir = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
      if (!dir) return;
      ev.preventDefault();
      escolhido = k;
      est[k] = limitarMm(arredondarMm(est[k] + dir * (ev.shiftKey ? 10 : passo()), 0.1), compMm());
      posicionarPinos();
      gravar();
    });
    el.tabIndex = 0;
  }

  // tocar/clicar na faixa leva o ponteiro mais próximo até o ponto; arrastar sem soltar segue o dedo
  faixa.style.touchAction = "none";
  let arrastando: "a" | "b" | null = null;
  faixa.addEventListener("pointerdown", (ev) => {
    if ((ev.target as HTMLElement).closest("[data-pino], .regua-grip")) return;
    const v = mmDoEvento(ev);
    const k = Math.abs(v - est.a) <= Math.abs(v - est.b) ? "a" : "b";
    escolhido = k;
    est[k] = v;
    arrastando = k;
    faixa.setPointerCapture(ev.pointerId);
    posicionarPinos();
  });
  faixa.addEventListener("pointermove", (ev) => {
    if (!arrastando || !faixa.hasPointerCapture(ev.pointerId)) return;
    est[arrastando] = mmDoEvento(ev);
    posicionarPinos();
  });
  const faixaSolta = (ev: PointerEvent) => {
    if (faixa.hasPointerCapture(ev.pointerId)) faixa.releasePointerCapture(ev.pointerId);
    if (arrastando) gravar();
    arrastando = null;
  };
  faixa.addEventListener("pointerup", faixaSolta);
  faixa.addEventListener("pointercancel", faixaSolta);

  // mover a régua para o lado (arrastando a borda livre da faixa, no eixo transversal)
  const grip = document.createElement("div");
  grip.className = "regua-grip";
  grip.title = "Arraste para mover a régua";
  grip.setAttribute("aria-label", "Mover a régua");
  grip.textContent = "⠿";
  faixa.appendChild(grip);
  grip.style.touchAction = "none";
  grip.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    grip.setPointerCapture(ev.pointerId);
  });
  grip.addEventListener("pointermove", (ev) => {
    if (!grip.hasPointerCapture(ev.pointerId)) return;
    est.fora = (est.horizontal ? ev.clientY : ev.clientX) - FAIXA / 2;
    posicionarFaixa();
  });
  const gripSolta = (ev: PointerEvent) => {
    if (grip.hasPointerCapture(ev.pointerId)) grip.releasePointerCapture(ev.pointerId);
    gravar();
  };
  grip.addEventListener("pointerup", gripSolta);
  grip.addEventListener("pointercancel", gripSolta);

  function tudo() {
    posicionarFaixa();
    desenharTracos();
    posicionarPinos();
  }

  const ajustar = (d: number) => {
    est[escolhido] = limitarMm(arredondarMm(est[escolhido] + d * passo(), 0.1), compMm());
    posicionarPinos();
    gravar();
  };

  raiz.addEventListener("click", async (ev) => {
    const a = (ev.target as HTMLElement).closest("button")?.getAttribute("data-a");
    if (!a) return;
    if (a === "menos") ajustar(-1);
    else if (a === "mais") ajustar(1);
    else if (a === "escolher") {
      escolhido = escolhido === "a" ? "b" : "a";
      posicionarPinos();
    } else if (a === "girar") {
      est.horizontal = !est.horizontal;
      est.a = Math.min(est.a, compMm());
      est.b = Math.min(est.b, compMm());
      tudo();
      gravar();
    } else if (a === "zerar") {
      est.a = Math.min(PADRAO.a, Math.round(compMm() * 0.25));
      est.b = Math.min(PADRAO.b, Math.round(compMm() * 0.8));
      posicionarPinos();
      gravar();
    } else if (a === "calibrar") {
      const v = await abrirCalibracao();
      if (v !== null) {
        px = v;
        tudo();
        avisar("Calibração salva: a régua já usa o valor novo.");
      }
    } else if (a === "x") fechar();
  });
  caixaTravar.addEventListener("change", () => {
    est.travar = caixaTravar.checked;
    if (est.travar) {
      est.a = Math.round(est.a);
      est.b = Math.round(est.b);
      posicionarPinos();
    }
    gravar();
  });

  const aoRedimensionar = () => tudo();
  const aoTeclar = (ev: KeyboardEvent) => {
    if (ev.key === "Escape" && !document.querySelector(".er-fundo, .er-tela")) fechar();
  };
  window.addEventListener("resize", aoRedimensionar);
  document.addEventListener("keydown", aoTeclar);

  function fechar() {
    window.removeEventListener("resize", aoRedimensionar);
    document.removeEventListener("keydown", aoTeclar);
    raiz.remove();
    aberta = null;
    window.dispatchEvent(new CustomEvent("wjcad:regua", { detail: false }));
  }
  aberta = { fechar };
  // telas estreitas (celular em pé): ponteiros que ficariam na borda voltam para dentro da faixa
  if (est.b > compMm() - 3) est.b = Math.round(compMm() * 0.8);
  if (est.a > compMm() - 3 || est.a >= est.b) est.a = Math.min(Math.round(compMm() * 0.25), est.b - 1);
  tudo();
  window.dispatchEvent(new CustomEvent("wjcad:regua", { detail: true }));
}
