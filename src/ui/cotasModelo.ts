// Cotas de um recurso mostradas sobre o modelo (duplo clique numa face): rótulos HTML presos a
// pontos 3D, que acompanham a câmera. Tocar um rótulo abre a edição no próprio lugar; Enter
// aplica (aceita expressões como "=largura/2"), Esc desiste.

import type { Vec3 } from "../model";
import type { Viewport } from "../viewport";
import { ligarCalculadora } from "../comum/calculadora";
import { GLOBO_SVG } from "../globais";

export interface RotuloModelo {
  /** Texto mostrado (ex.: "Ø20", "D1 10 mm"). */
  texto: string;
  /** Valor que aparece na caixa ao editar (ou a expressão, se houver). */
  edicao: string;
  pos: Vec3;
  /** Deslocamento na tela (px) para rótulos que caem no mesmo ponto. */
  desloc?: number;
  /** Ligada a variável global: globo no rótulo e, ao editar, o número muda a global (aviso + Desvincular). */
  global?: { dica: string; nome: string | null; aviso: string; desvincular(): void };
  /** Só leitura (cota de referência). */
  fixo?: boolean;
  /** Aplica o texto digitado; false = valor inválido (a caixa continua aberta). */
  aplicar(t: string): boolean;
}

export class CotasNoModelo {
  private itens: { el: HTMLElement; r: RotuloModelo }[] = [];
  private readonly ouvinte = () => this.posicionar();

  constructor(private vp: Viewport, private camada: HTMLElement) {}

  get ativo(): boolean {
    return this.itens.length > 0;
  }

  /** Uma das cotas está aberta para digitar (não refazer os rótulos por baixo dela). */
  get editando(): boolean {
    return this.itens.some(({ el }) => !el.isConnected);
  }

  mostrar(rotulos: RotuloModelo[]) {
    this.limpar();
    for (const r of rotulos) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `cota-modelo${r.fixo ? " fixa" : ""}`;
      if (r.global) el.innerHTML = `${GLOBO_SVG}<span></span>`;
      (r.global ? el.lastElementChild! : el).textContent = r.texto;
      el.title = r.fixo ? "Cota de referência (só mede)" : r.global ? `${r.global.dica}. Toque para editar` : "Toque para editar";
      // edição já no pointerdown: outros ouvintes do documento mexem na tela antes do "click"
      el.onpointerdown = (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!r.fixo) this.editar(el, r);
      };
      this.camada.appendChild(el);
      this.itens.push({ el, r });
    }
    this.vp.ouvintesCamera.add(this.ouvinte);
    this.posicionar();
  }

  private editar(el: HTMLElement, r: RotuloModelo) {
    const inp = document.createElement("input");
    inp.className = "cota-modelo-edicao";
    inp.inputMode = "decimal";
    inp.value = r.edicao;
    el.replaceWith(inp);
    // ligada a global: faixa sob a caixa com o globo e o nome, o aviso "Muda também N" e Desvincular
    let extra: HTMLElement | null = null;
    if (r.global) {
      extra = document.createElement("div");
      extra.className = "cota-modelo-extra";
      extra.innerHTML = `<span class="cme-nome" title="${r.global.dica}">${GLOBO_SVG}${r.global.nome ? ` ${r.global.nome}` : ""}</span>`
        + (r.global.aviso ? `<span class="cme-aviso">${r.global.aviso}</span>` : "")
        + `<button type="button" class="cme-desv" title="Tira o vínculo só desta cota (ela fica com o valor próprio)">Desvincular</button>`;
      extra.onpointerdown = (e) => {
        e.stopPropagation();
        e.preventDefault(); // não tira o foco da caixa antes do clique
      };
      extra.onmousedown = (e) => e.preventDefault();
      extra.querySelector<HTMLButtonElement>(".cme-desv")!.onclick = () => {
        feito = true;
        extra?.remove();
        botao?.remove();
        inp.remove();
        r.global!.desvincular();
      };
      this.camada.appendChild(extra);
    }
    // calculadora (a mesma das cotas do esboço) ao lado da caixa; aberta, a caixa não fecha ao perder o foco
    let calcAberta = false;
    const botao = ligarCalculadora(inp, {
      depoisDe: inp, // botão solto ao lado (a caixa é posicionada sozinha sobre a vista)
      titulo: r.texto.replace(/\s[-−\d.,]+.*$/, "") || "Valor",
      unidade: /°$/.test(r.texto) ? "°" : / mm$/.test(r.texto) ? "mm" : "",
      aoAbrir: () => (calcAberta = true),
      aoFechar: () => {
        calcAberta = false;
        if (!feito && document.activeElement !== inp) voltar();
      },
      aoAplicar: (v) => {
        calcAberta = false;
        inp.value = String(Math.round(v * 1e6) / 1e6);
        if (r.aplicar(inp.value)) voltar();
        else {
          inp.classList.add("invalido");
          inp.focus();
        }
      },
    });
    botao?.classList.add("cota-modelo-calc");
    inp.focus();
    inp.select();
    let feito = false; // replaceWith dispara blur: sem isso voltaria duas vezes
    const voltar = () => {
      if (feito || !inp.isConnected) return;
      feito = true;
      botao?.remove();
      extra?.remove();
      inp.replaceWith(el);
    };
    inp.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && r.aplicar(inp.value)) voltar();
      else if (e.key === "Enter") inp.classList.add("invalido");
      else if (e.key === "Escape") voltar();
    };
    inp.onblur = () => {
      if (!calcAberta) voltar();
    };
    const i = this.itens.findIndex((x) => x.el === el);
    if (i >= 0) this.itens[i].el = el; // o rótulo volta no lugar da caixa
    Object.assign(inp.style, { left: el.style.left, top: el.style.top });
    if (botao) Object.assign(botao.style, { left: el.style.left, top: el.style.top });
    if (extra) Object.assign(extra.style, { left: el.style.left, top: el.style.top });
  }

  posicionar() {
    for (const { el, r } of this.itens) {
      const t = this.vp.mundoParaTela(r.pos);
      el.style.left = `${t.x}px`;
      el.style.top = `${t.y + (r.desloc ?? 0)}px`;
    }
    for (const inp of this.camada.querySelectorAll<HTMLElement>(".cota-modelo-edicao, .cota-modelo-calc, .cota-modelo-extra")) inp.style.zIndex = "2";
  }

  limpar() {
    for (const { el } of this.itens) el.remove();
    this.camada.querySelectorAll(".cota-modelo-edicao, .cota-modelo-calc, .cota-modelo-extra").forEach((x) => x.remove());
    this.itens = [];
    this.vp.ouvintesCamera.delete(this.ouvinte);
  }
}
