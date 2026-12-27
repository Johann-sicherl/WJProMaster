// Arraste de uma parte da Aeronave na vista 3D (docs/funcional/aeronave.md §4.4 e "Como ficou a A8c"). O módulo não
// conhece o documento, o painel nem o kernel: tudo vem e vai por callbacks. As contas estão em src/aeronave/arraste.ts.
//
// Caneta e mouse (botão esquerdo) arrastam a parte escolhida; o dedo só navega. De frente, de lado e de cima o arraste
// pega na própria parte e anda nos dois eixos da tela; na vista inclinada há uma seta por eixo. Durante o arraste só a
// malha muda; ao soltar sai UM `aoSoltar`. Esc ou um segundo toque cancela.
//
// Ligação (no app, `atualizarArraste` em src/main.ts):
//
//   const arraste = ligarArrasteAeronave(viewport, {
//     parte: () => parteEscolhida && {
//       id: parteEscolhida.id,
//       pose: parteEscolhida.pose ?? { x: 0, y: 0, z: 0 },
//       faces: facesDaParte({ parte: parteEscolhida, carenagens, outras, facesPorRecurso, corpos, nomes }),
//       presos: doc.equacoes?.[`${parteEscolhida.id}.pose.x`] ? { x: "X segue uma variável: mude no campo." } : {},
//     },
//     avisar: (t) => avisar(t),
//     aoArrastar: (id, pos) => atualizarCamposDePosicao(pos),
//     aoSoltar: (id, pos) => { Object.assign(parte(id).pose, pos); aoMudarComando(true); },   // um passo do ↶
//   });
//   arraste.atualizar();   // depois de cada reconstrução e ao mudar a parte escolhida (redesenha as setas)
//   arraste.desligar();    // ao fechar o painel da Aeronave
//
// Depois de `aoSoltar` a malha fica onde foi solta até o app mostrar a nova (`viewport.mostrarMalha`).

import {
  deltaNoEixo, deltaNoPlano, EIXOS, eixosDaVista, passoDoZoom, posicaoArrastada, textoPosicao,
  type Eixo, type FacesDoArraste, type Posicao, type Px,
} from "../aeronave/arraste";
import type { Vec3 } from "../model";
import type { Viewport } from "../viewport";
import "./arrasteAeronave.css";

export interface ParteArrastavel {
  id: string;
  pose: Posicao;
  faces: FacesDoArraste;
  /** eixos que não se arrastam (expressão ou variável no campo) e o motivo mostrado */
  presos?: Partial<Record<Eixo, string>>;
}

export interface OpcoesArraste {
  /** a parte escolhida, lida na hora; `null` = nada a arrastar */
  parte(): ParteArrastavel | null | undefined;
  avisar(texto: string): void;
  /** a cada movimento, com a posição que valeria se soltasse agora */
  aoArrastar?(id: string, pos: Posicao): void;
  /** uma vez, só quando a posição mudou */
  aoSoltar(id: string, pos: Posicao, antes: Posicao): void;
  aoCancelar?(id: string): void;
}

export interface ArrasteAeronave {
  atualizar(): void;
  /** cancela o arraste em andamento (a parte volta ao lugar) */
  cancelar(): void;
  desligar(): void;
}

/** px da parte até o centro da seta */
const COMPR_SETA = 74;
/** eixo com menos que isto do tamanho cheio na tela aponta para quem olha: sem seta */
const EIXO_DE_TOPO = 0.35;
/** folga para pegar partes finas (asa vista de frente) */
const FOLGA_PX: Record<string, number> = { pen: 14, mouse: 6 };

interface Gesto {
  ponteiro: number;
  parte: ParteArrastavel;
  inicio: Px;
  /** eixos deste arraste */
  eixos: Eixo[];
  telas: Px[];
  pxPorMm: number;
  /** pegou na cópia espelhada: o Z anda ao contrário do ponteiro */
  naCopia: boolean;
  malha: ReturnType<Viewport["deslocarFaces"]>;
  arrastando: boolean;
  pos: Posicao;
  temporizador?: number;
}

export function ligarArrasteAeronave(viewport: Viewport, o: OpcoesArraste): ArrasteAeronave {
  const canvas = viewport.canvas();
  const area = canvas.parentElement!;
  const camada = document.createElement("div");
  camada.className = "arraste-aer";
  const tracos = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const leitura = document.createElement("div");
  leitura.className = "arraste-aer-leitura";
  leitura.hidden = true;
  const botoes = EIXOS.map((e) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `arraste-aer-seta eixo-${e}`;
    b.dataset.eixo = e;
    b.textContent = e.toUpperCase();
    b.title = `Arrastar em ${e.toUpperCase()}`;
    b.hidden = true;
    b.addEventListener("pointerdown", (ev) => pegarSeta(ev, e));
    b.addEventListener("contextmenu", (ev) => ev.preventDefault());
    return b;
  });
  camada.append(tracos, ...botoes, leitura);
  if (getComputedStyle(area).position === "static") area.style.position = "relative";
  area.append(camada);

  let gesto: Gesto | null = null;
  const dedos = new Set<number>();

  const somar = (p: Vec3, e: Eixo, k: number): Vec3 => p.map((c, i) => (i === EIXOS.indexOf(e) ? c + k : c)) as Vec3;
  /** px na tela por mm do eixo, em volta de `p` */
  const naTela = (p: Vec3, e: Eixo): Px => {
    const a = viewport.mundoParaTela(p), b = viewport.mundoParaTela(somar(p, e, 100));
    return { x: (b.x - a.x) / 100, y: (b.y - a.y) / 100 };
  };
  const zoom = () => {
    const { direita } = viewport.eixosCamera();
    const a = viewport.mundoParaTela([0, 0, 0]), b = viewport.mundoParaTela(direita.map((c) => c * 100) as Vec3);
    return Math.hypot(b.x - a.x, b.y - a.y) / 100;
  };

  function desenhar() {
    const parte = o.parte();
    // no meio de um arraste por seta, as setas ficam onde começaram: o botão segura o ponteiro
    if (gesto?.arrastando) return;
    viewport.atualizarCamera();
    const centro = parte && !eixosDaVista(viewport.eixosCamera().dir) ? viewport.centroFaces(parte.faces.mover) : null;
    tracos.replaceChildren();
    const postas: Px[] = [];
    const cheio = centro ? zoom() : 0;
    botoes.forEach((b, i) => {
      const e = EIXOS[i];
      const s = centro && naTela(centro, e);
      const n = s ? Math.hypot(s.x, s.y) : 0;
      b.hidden = !s || n < cheio * EIXO_DE_TOPO;
      if (b.hidden || !centro || !s) return;
      const c = viewport.mundoParaTela(centro);
      let r = COMPR_SETA, p: Px;
      do {
        p = { x: c.x + (s.x / n) * r, y: c.y + (s.y / n) * r };
        r += 48;
      } while (postas.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 46));
      postas.push(p);
      b.style.left = `${p.x}px`;
      b.style.top = `${p.y}px`;
      const preso = !!parte!.presos?.[e];
      b.classList.toggle("preso", preso);
      b.setAttribute("aria-disabled", String(preso));
      const l = document.createElementNS(tracos.namespaceURI, "line");
      for (const [k, v] of Object.entries({ x1: c.x, y1: c.y, x2: p.x, y2: p.y })) l.setAttribute(k, String(v));
      l.setAttribute("class", `eixo-${e}${preso ? " preso" : ""}`);
      tracos.append(l);
    });
  }

  /** Face da parte sob o ponteiro ou a poucos px dele. */
  function pegouNaParte(e: PointerEvent, f: FacesDoArraste): "parte" | "copia" | null {
    const r = FOLGA_PX[e.pointerType] ?? 6;
    const anel = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
    for (const k of [0, 0.5, 1]) {
      for (const [dx, dy] of k ? anel.slice(1) : anel.slice(0, 1)) {
        const face = viewport.faceSob(e.clientX + dx * r * k, e.clientY + dy * r * k);
        if (face === null) continue;
        if (f.mover.includes(face)) return "parte";
        if (f.espelho.includes(face)) return "copia";
      }
    }
    return null;
  }

  const serve = (e: PointerEvent) => (e.pointerType === "pen" || e.pointerType === "mouse") && e.button === 0 && !e.ctrlKey;

  function comecar(e: PointerEvent, parte: ParteArrastavel, eixos: Eixo[], naCopia: boolean) {
    const centro = viewport.centroFaces(parte.faces.mover) ?? [0, 0, 0];
    gesto = {
      ponteiro: e.pointerId, parte, naCopia, eixos, inicio: { x: e.clientX, y: e.clientY },
      telas: eixos.map((x) => naTela(centro, x)), pxPorMm: zoom(), malha: null, arrastando: false,
      pos: { ...parte.pose },
    };
    viewport.travarNavegacao(true);
    // caneta parada: o toque longo abre o menu e o arraste desiste (a navegação segue travada até soltar)
    if (e.pointerType === "pen" && viewport.tempoToqueLongo > 0)
      gesto.temporizador = window.setTimeout(() => { if (gesto && !gesto.arrastando) gesto.eixos = []; }, viewport.tempoToqueLongo);
  }

  function pegarSeta(e: PointerEvent, eixo: Eixo) {
    if (!serve(e) || gesto || dedos.size) return;
    e.preventDefault();
    const parte = o.parte();
    if (!parte) return;
    const motivo = parte.presos?.[eixo];
    if (motivo) return o.avisar(motivo);
    comecar(e, parte, [eixo], false);
  }

  function baixar(e: PointerEvent) {
    if (gesto) {
      if (e.pointerId === gesto.ponteiro) return;
      // segundo dedo (ou outro ponteiro): cancela; este toque não seleciona nada
      if (gesto.arrastando) viewport.consumirToque(e.pointerId);
      cancelar();
    }
    if (e.pointerType === "touch") {
      dedos.add(e.pointerId);
      return;
    }
    if (e.target !== canvas || !serve(e) || dedos.size) return;
    const eixos = eixosDaVista(viewport.eixosCamera().dir);
    const parte = eixos && o.parte();
    if (!eixos || !parte) return;
    const onde = pegouNaParte(e, parte.faces);
    if (onde) comecar(e, parte, eixos, onde === "copia");
  }

  function mover(e: PointerEvent) {
    const g = gesto;
    if (!g || e.pointerId !== g.ponteiro || !g.eixos.length) return;
    const d = { x: e.clientX - g.inicio.x, y: e.clientY - g.inicio.y };
    if (!g.arrastando) {
      if (Math.hypot(d.x, d.y) <= (e.pointerType === "mouse" ? 4 : 8)) return;
      clearTimeout(g.temporizador);
      const presos = g.eixos.filter((x) => g.parte.presos?.[x]);
      if (presos.length) o.avisar(presos.map((x) => g.parte.presos![x]).join("\n"));
      if (presos.length === g.eixos.length) {
        g.eixos = [];
        return;
      }
      g.arrastando = true;
      g.malha = viewport.deslocarFaces(g.parte.faces.mover, g.parte.faces.espelho, g.parte.faces.ocultar);
      viewport.consumirToque(g.ponteiro);
      canvas.setPointerCapture?.(g.ponteiro);
      camada.classList.add("arrastando");
    }
    const z = g.naCopia ? -1 : 1;
    const telas = g.telas.map((t, i) => (g.eixos[i] === "z" ? { x: t.x * z, y: t.y * z } : t));
    let passos: number[] | null;
    if (g.eixos.length === 2) passos = deltaNoPlano(d, telas[0], telas[1]);
    else {
      const k = deltaNoEixo(d, telas[0]);
      passos = k === null ? null : [k];
    }
    if (!passos) return;
    const deltas: Partial<Posicao> = {};
    g.eixos.forEach((x, i) => (deltas[x] = passos![i]));
    g.pos = posicaoArrastada(g.parte.pose, deltas, g.pxPorMm, g.parte.presos, e.shiftKey);
    const desl: Vec3 = [g.pos.x - g.parte.pose.x, g.pos.y - g.parte.pose.y, g.pos.z - g.parte.pose.z];
    g.malha?.mover(desl);
    leitura.hidden = false;
    leitura.textContent = textoPosicao(g.pos);
    const r = canvas.getBoundingClientRect();
    leitura.style.left = `${Math.max(90, Math.min(r.width - 90, e.clientX - r.left))}px`;
    leitura.style.top = `${Math.max(30, e.clientY - r.top - 56)}px`;
    leitura.title = `passo ${passoDoZoom(g.pxPorMm)} mm`;
    o.aoArrastar?.(g.parte.id, g.pos);
  }

  function encerrar(manter: boolean) {
    const g = gesto;
    if (!g) return;
    gesto = null;
    clearTimeout(g.temporizador);
    viewport.travarNavegacao(false);
    leitura.hidden = true;
    camada.classList.remove("arrastando");
    if (g.arrastando) {
      const mudou = EIXOS.some((x) => g.pos[x] !== g.parte.pose[x]);
      g.malha?.fim(manter && mudou);
      if (manter && mudou) o.aoSoltar(g.parte.id, g.pos, { ...g.parte.pose });
      else {
        o.aoArrastar?.(g.parte.id, { ...g.parte.pose });
        o.aoCancelar?.(g.parte.id);
      }
    }
    desenhar();
  }
  const cancelar = () => encerrar(false);

  function soltar(e: PointerEvent) {
    dedos.delete(e.pointerId);
    if (gesto && e.pointerId === gesto.ponteiro) encerrar(e.type === "pointerup");
  }

  function tecla(e: KeyboardEvent) {
    if (e.key !== "Escape" || !gesto?.arrastando) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // o Esc é do arraste: o comando aberto continua
    cancelar();
  }

  // na janela e na captura: antes da navegação e da seleção, que escutam no canvas
  window.addEventListener("pointerdown", baixar, true);
  window.addEventListener("pointermove", mover, true);
  window.addEventListener("pointerup", soltar, true);
  window.addEventListener("pointercancel", soltar, true);
  window.addEventListener("keydown", tecla, true);
  viewport.ouvintesCamera.add(desenhar);
  const tamanho = new ResizeObserver(desenhar);
  tamanho.observe(area);
  desenhar();

  return {
    atualizar: desenhar,
    cancelar,
    desligar() {
      cancelar();
      window.removeEventListener("pointerdown", baixar, true);
      window.removeEventListener("pointermove", mover, true);
      window.removeEventListener("pointerup", soltar, true);
      window.removeEventListener("pointercancel", soltar, true);
      window.removeEventListener("keydown", tecla, true);
      viewport.ouvintesCamera.delete(desenhar);
      tamanho.disconnect();
      camada.remove();
    },
  };
}
