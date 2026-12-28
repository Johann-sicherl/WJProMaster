// Viewport 3D com Three.js, em projeção ortográfica (sem ponto de fuga, como nos CADs).
// Gestos de toque:
//   1 dedo = orbitar · 2 dedos = pinça (zoom) + arrastar (pan) · toque duplo = enquadrar
// Inclui planos de referência (Frontal, Superior, Lateral), origem, estilos de exibição
// e a tríade de eixos no canto inferior esquerdo (toque num eixo = olhar ao longo dele).

import type { Lado } from "./componentes/lugar";
import type { MalhaDoComponente } from "./componentes/malha";
import type { NaVista } from "./ui/painelComponente";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import type { InfoReferencia, MalhaPeca, MalhaSimples } from "./kernel/regenerar";
import type { Topologia } from "./kernel/topologia";
import { coresCurvatura, coresEspessura, coresInclinacao, materialZebra, type Analise } from "./analises";
import type { Plano, Vec3 } from "./model";
import type { Referencial } from "./esboco/referencial";
import { lerPrefsCad, velocidadeZoom3D, type PrefsCad } from "./ui/preferenciasCad";

export type Vista = "iso" | "frontal" | "traseira" | "superior" | "inferior" | "esquerda" | "direita";
export type EstiloExibicao = "sombreado-arestas" | "sombreado" | "arestas";
export type IdReferencia = Plano | "origem";

// Y para cima: frontal olha de +Z, superior de +Y, direita de +X; isométrica de (1, 1, 1)
const DIRECOES_VISTA: Record<Vista, [number, number, number]> = {
  iso: [1, 1, 1],
  frontal: [0, 0.0001, 1],
  traseira: [0, 0.0001, -1],
  superior: [0, 1, 0.0001],
  inferior: [0, -1, 0.0001],
  esquerda: [-1, 0.0001, 0],
  direita: [1, 0.0001, 0],
};

const NORMAL_PLANO: Record<Plano, Vista> = { XY: "frontal", XZ: "superior", YZ: "direita" };

const COR_EIXO = { x: 0xd9443f, y: 0x3c9a4f, z: 0x2f7fd0 };
const COR_PLANO = 0x5b8fc7;
const COR_DESTAQUE = 0x2f7fd0;
const COR_CURVA = 0xb0561c; // curvas 3D (hélice, por pontos…)
const TAM_TRIADE = 112; // px CSS

interface Referencia {
  grupo: THREE.Group;
  preenchimento?: THREE.MeshBasicMaterial;
  contorno: THREE.LineBasicMaterial;
  visivel: boolean;
}

export type TipoEntidade = "face" | "aresta" | "vertice";
/** Entidade da peça na tela: índice em `topologia.faces/arestas/vertices`. */
export interface Entidade {
  tipo: TipoEntidade;
  indice: number;
}

/** Onde procurar entidades: a peça, ou o contexto da montagem em volta (mesma estrutura). */
interface FontePicar {
  topo: Topologia;
  solido: THREE.Mesh | null;
  faces: Uint32Array;
  grupos: Uint32Array;
  pos: Float32Array;
}

const COR_SELECAO = 0x1f78d1;
const COR_REALCE = 0x7fb8ef;
/** Faces do recurso selecionado na árvore: outro tom, para ver onde ele está na peça. */
const COR_RECURSO = 0x2bb3a3;
/** Prévia do recurso em edição: faces que ele cria (âmbar) e material que ele tira (vermelho). */
const COR_PREVIA = 0xf0a020;
const COR_REMOVIDO = 0xd9443a;

/** Face plana tocada na peça: ponto e normal para iniciar um esboço nela. */
export interface FacePlana {
  origem: Vec3;
  normal: Vec3;
  /** índice em `topologia.faces` */
  indice?: number;
}

/** Comprimento das setas de arrasto na tela (px). */
const COMPR_ALCA_PX = 46;

export class Viewport {
  /**
   * Chamado antes da navegação em cada pointerdown. Devolvendo true, o evento é do esboço
   * (caneta desenhando, mouse esquerdo…) e a câmera não se mexe.
   */
  interceptador: ((e: PointerEvent) => boolean) | null = null;
  /** Toque/clique curto que a navegação não usou (ex.: escolher face, limpar seleção). */
  aoToqueCurto: ((e: PointerEvent) => void) | null = null;
  /** Ponteiro cujo soltar não vale como toque (virou arraste). */
  private toqueGasto = -1;
  /** Depois de cada quadro desenhado (posicionar rótulos HTML, lupa). */
  aposDesenhar: (() => void) | null = null;
  /** Câmera mudou (zoom/órbita): a camada do esboço refaz setas na escala certa. */
  aoMudarCamera: (() => void) | null = null;
  readonly grupoEsboco = new THREE.Group();
  /** Botão direito (ou toque longo): menu de contexto. */
  aoMenuContexto: ((e: MouseEvent) => void) | null = null;
  /** Toque longo (caneta ou dedo parado), em ms; 0 desliga. Fora do esboço abre o menu de contexto. */
  tempoToqueLongo = 600;
  /** Clique/toque duplo (fora da tríade). */
  aoToqueDuplo: ((e: PointerEvent) => void) | null = null;
  /** Outros interessados em mudanças de câmera (rótulos de cotas no modelo). */
  readonly ouvintesCamera = new Set<() => void>();
  /** Alça arrastada: `delta` em mm ao longo da direção da alça desde o início do arraste. */
  aoArrastarAlca: ((id: string, delta: number, fim: boolean) => void) | null = null;
  private alcas: { id: string; pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  private grupoAlcas = new THREE.Group();

  private renderer: THREE.WebGLRenderer;
  private cena = new THREE.Scene();
  /** Ortográfica: `zoom` = pixels por mm (frustum em pixels da tela). */
  private camera: THREE.OrthographicCamera;
  /** Distância da câmera ao alvo: só precisa ficar fora da peça (não muda o tamanho na tela). */
  private distCam = 2000;
  private controles: OrbitControls;
  private grupoPeca = new THREE.Group();
  /** Editar peça em contexto: o resto da montagem, transparente, no sistema da peça (não se seleciona). */
  private grupoContexto = new THREE.Group();
  private materialContexto = new THREE.MeshStandardMaterial({ color: 0x9fb3c8, metalness: 0.05, roughness: 0.8, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  private materialContextoArestas = new THREE.LineBasicMaterial({ color: 0x6b7f94, transparent: true, opacity: 0.35, depthWrite: false });
  private faces: Uint32Array = new Uint32Array();
  private gruposArestas: Uint32Array = new Uint32Array();
  private posArestas: Float32Array = new Float32Array();
  topologia: Topologia | null = null;
  private grupoDestaque = new THREE.Group();
  private grupoPrevia = new THREE.Group();
  private grupoComponentes = new THREE.Group();
  private grupoSecaoComponentes = new THREE.Group();
  private grupoRegiao = new THREE.Group();
  private grupoRefsExtras = new THREE.Group();
  private grupoSecao = new THREE.Group();
  private secao: THREE.Plane | null = null;
  private analise: Analise | null = null;
  /** Último resultado de análise (texto para o painel). */
  infoAnalise = "";
  private grupoRefs = new THREE.Group();
  private refs = new Map<IdReferencia, Referencia>();
  private destaque: IdReferencia | null = null;
  private estilo: EstiloExibicao = "sombreado-arestas";
  private raioCena = 60;
  private precisaRender = true;
  /** pedidos de captura da vista (atendidos no próximo quadro, antes da tríade) */
  private capturas: ((url: string) => void)[] = [];

  // tríade
  private cenaTriade = new THREE.Scene();
  private cameraTriade = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 20);
  private rotulosTriade: THREE.Sprite[] = [];

  private materialSolido = new THREE.MeshStandardMaterial({
    color: 0xd0d7df,
    metalness: 0.1,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  private materialArestas = new THREE.LineBasicMaterial({ color: 0x1f2a35 });
  /** corpo oculto (pasta Corpos sólidos): grupo de triângulos/arestas que não é desenhado */
  private materialOculto = new THREE.MeshBasicMaterial({ visible: false });
  private materialArestaOculta = new THREE.LineBasicMaterial({ visible: false });
  /** corpo transparente */
  private materialTransparente = new THREE.MeshStandardMaterial({ color: 0xd0d7df, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
  /** triângulos (0 normal, 1 oculto, 2 transparente) e arestas (1 = oculta) de cada corpo */
  private modoTri: Uint8Array | null = null;
  private arestaOculta: Uint8Array | null = null;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
    this.renderer.localClippingEnabled = true;
    // vértices de corpos de malha (atributo `plano` = 1) são sombreados pela face, não pela normal
    this.materialSolido.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float plano;\nvarying float vPlano;\nattribute vec3 corFace;\nvarying vec3 vCorFace;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlano = plano;\nvCorFace = corFace;");
      // aparência (cor de face/corpo/componente): r < 0 = cor do material
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vPlano;\nvarying vec3 vCorFace;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nif (vCorFace.r >= 0.0) diffuseColor.rgb = vCorFace;")
        .replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\nif (vPlano > 0.5) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));",
        );
    };
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // poupa GPU do tablet
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    // Y para cima, como nos CADs profissionais
    THREE.Object3D.DEFAULT_UP.set(0, 1, 0);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 4000);
    this.camera.up.set(0, 1, 0);

    // registrado antes do OrbitControls: pode impedir que a navegação veja o evento
    this.renderer.domElement.addEventListener("pointerdown", (e) => {
      if (this.pegarAlca(e)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        return;
      }
      if (this.interceptador?.(e)) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    });

    this.controles = new OrbitControls(this.camera, this.renderer.domElement);
    this.controles.zoomToCursor = true; // pinça e roda do mouse aproximam onde se aponta
    this.controles.minZoom = 1e-4;
    this.controles.maxZoom = 1e5;
    // sentido da roda (Configurações → Mouse e zoom): inverte o deltaY que os controles recebem; a
    // pinça do touchpad (Ctrl + roda) mantém o sentido natural do gesto
    const ctl = this.controles as unknown as { _customWheelEvent?: (e: WheelEvent) => { deltaY: number } };
    const original = ctl._customWheelEvent?.bind(this.controles);
    if (original)
      ctl._customWheelEvent = (e) => {
        const n = original(e);
        if (this.rodaFrenteAfasta && !e.ctrlKey) n.deltaY = -n.deltaY;
        return n;
      };
    this.definirRoda(lerPrefsCad());
    this.modoEsboco(false);
    this.controles.enableDamping = true;
    this.controles.dampingFactor = 0.12;
    // vista anterior: guarda a câmera antes de cada giro/zoom/arrasto
    this.controles.addEventListener("start", () => this.guardarVista());
    this.controles.addEventListener("change", () => {
      this.precisaRender = true;
      this.aoMudarCamera?.();
      this.ouvintesCamera.forEach((f) => f());
    });

    this.cena.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7));
    const sol = new THREE.DirectionalLight(0xffffff, 1.3);
    sol.position.set(1, -1.5, 2);
    this.camera.add(sol); // luz acompanha a câmera, a peça nunca fica no escuro
    this.cena.add(this.camera);

    this.criarReferencias();
    this.grupoEsboco.renderOrder = 10;
    this.grupoDestaque.renderOrder = 5;
    this.grupoAlcas.renderOrder = 30;
    this.ouvintesCamera.add(() => { if (this.alcas.length) this.desenharAlcas(); });
    this.grupoPrevia.renderOrder = 4;
    this.cena.add(this.grupoPeca, this.grupoContexto, this.grupoRefs, this.grupoRefsExtras, this.grupoSecao, this.grupoDestaque, this.grupoPrevia, this.grupoComponentes, this.grupoSecaoComponentes, this.grupoRegiao, this.grupoEsboco, this.grupoAlcas);
    this.renderer.domElement.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      // toque longo nativo do Android: quem decide é o nosso temporizador (tempo configurável)
      if (this.dedoOuCanetaNaTela) return;
      this.aoMenuContexto?.(e);
    });
    this.criarTriade();

    this.escutarToques();
    new ResizeObserver(() => this.redimensionar()).observe(container);
    this.redimensionar();
    this.definirVista("iso", false);
    this.enquadrar(false);
    this.loop();
  }

  // ---------- geometria de referência ----------

  private criarReferencias() {
    const planos: [Plano, THREE.Euler][] = [
      ["XY", new THREE.Euler(0, 0, 0)],
      ["XZ", new THREE.Euler(Math.PI / 2, 0, 0)],
      ["YZ", new THREE.Euler(0, Math.PI / 2, 0)],
    ];
    for (const [id, rot] of planos) {
      const grupo = new THREE.Group();
      grupo.rotation.copy(rot);
      const preenchimento = new THREE.MeshBasicMaterial({
        color: COR_PLANO, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false,
      });
      const contorno = new THREE.LineBasicMaterial({ color: COR_PLANO, transparent: true, opacity: 0.7 });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), preenchimento);
      quad.renderOrder = 2;
      quad.userData.idRef = { tipo: "plano", id };
      const borda = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-0.5, -0.5, 0), new THREE.Vector3(0.5, -0.5, 0),
          new THREE.Vector3(0.5, 0.5, 0), new THREE.Vector3(-0.5, 0.5, 0),
        ]),
        contorno,
      );
      grupo.add(quad, borda);
      this.grupoRefs.add(grupo);
      this.refs.set(id, { grupo, preenchimento, contorno, visivel: true });
    }

    // Origem: três segmentos curtos coloridos e um ponto
    const grupo = new THREE.Group();
    const contorno = new THREE.LineBasicMaterial({ color: 0x33414f });
    (["x", "y", "z"] as const).forEach((eixo, i) => {
      const fim = new THREE.Vector3().setComponent(i, 1);
      const linha = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), fim]),
        new THREE.LineBasicMaterial({ color: COR_EIXO[eixo] }),
      );
      grupo.add(linha);
    });
    const ponto = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
      new THREE.PointsMaterial({ color: 0x33414f, size: 7, sizeAttenuation: false }),
    );
    grupo.add(ponto);
    this.grupoRefs.add(grupo);
    this.refs.set("origem", { grupo, contorno, visivel: true });

    this.ajustarTamanhoReferencias(50);
  }

  /** Os planos acompanham o tamanho da peça (como em qualquer CAD). */
  private ajustarTamanhoReferencias(meioLado: number) {
    for (const [id, r] of this.refs) {
      const s = id === "origem" ? meioLado * 0.3 : meioLado * 2;
      r.grupo.scale.setScalar(s);
    }
  }

  definirVisibilidadeReferencia(id: IdReferencia, visivel: boolean) {
    const r = this.refs.get(id)!;
    r.visivel = visivel;
    this.atualizarReferencias();
  }

  /** Destaca um plano/origem (selecionado na árvore). Destacado aparece mesmo se oculto. */
  destacarReferencia(id: IdReferencia | null) {
    this.destaque = id;
    this.atualizarReferencias();
  }

  private atualizarReferencias() {
    for (const [id, r] of this.refs) {
      const ativo = id === this.destaque;
      r.grupo.visible = r.visivel || ativo;
      if (r.preenchimento) {
        r.preenchimento.color.setHex(ativo ? COR_DESTAQUE : COR_PLANO);
        r.preenchimento.opacity = ativo ? 0.22 : 0.08;
        r.contorno.color.setHex(ativo ? COR_DESTAQUE : COR_PLANO);
        r.contorno.opacity = ativo ? 1 : 0.7;
      }
    }
    this.precisaRender = true;
  }

  // ---------- tríade ----------

  private criarTriade() {
    const eixos: ["x" | "y" | "z", THREE.Vector3][] = [
      ["x", new THREE.Vector3(1, 0, 0)],
      ["y", new THREE.Vector3(0, 1, 0)],
      ["z", new THREE.Vector3(0, 0, 1)],
    ];
    const cabeca = new THREE.ConeGeometry(0.12, 0.32, 16);
    const haste = new THREE.CylinderGeometry(0.035, 0.035, 1, 8);
    for (const [nome, dir] of eixos) {
      const mat = new THREE.MeshBasicMaterial({ color: COR_EIXO[nome] });
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const h = new THREE.Mesh(haste, mat);
      h.quaternion.copy(q);
      h.position.copy(dir).multiplyScalar(0.5);
      const c = new THREE.Mesh(cabeca, mat);
      c.quaternion.copy(q);
      c.position.copy(dir).multiplyScalar(1.1);
      const rotulo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaRotulo(nome.toUpperCase(), COR_EIXO[nome]), depthTest: false }));
      rotulo.position.copy(dir).multiplyScalar(1.5);
      rotulo.scale.setScalar(0.5);
      rotulo.userData.eixo = nome;
      this.rotulosTriade.push(rotulo);
      this.cenaTriade.add(h, c, rotulo);
    }
    const centro = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0x55606b }));
    this.cenaTriade.add(centro);
  }

  /** Toques curtos: na tríade orientam a vista; fora dela vão para `aoToqueCurto`. */
  private escutarToques() {
    const el = this.renderer.domElement;
    const inicios = new Map<number, { x: number; y: number; t: number }>();
    let ultimo: { x: number; y: number; t: number } | null = null;
    // toque longo: só caneta/dedo, um ponteiro só, parado (até 8 px) pelo tempo configurado
    let longo: { id: number; timer: number } | null = null;
    let consumido = -1; // ponteiro cujo toque longo já abriu o menu: o soltar não vale como toque
    const pararLongo = () => {
      if (longo) clearTimeout(longo.timer);
      longo = null;
    };
    el.addEventListener("pointerdown", (e) => {
      inicios.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
      if (e.pointerType !== "mouse") this.ponteirosToque++;
      pararLongo();
      if (e.pointerType === "mouse" || this.emEsboco || this.tempoToqueLongo <= 0 || inicios.size > 1) return;
      const { clientX, clientY } = e;
      longo = {
        id: e.pointerId,
        timer: window.setTimeout(() => {
          longo = null;
          consumido = e.pointerId;
          this.controles.enabled = false; // o dedo continua na tela: não girar ao soltar
          this.aoMenuContexto?.(new MouseEvent("contextmenu", { clientX, clientY }));
          navigator.vibrate?.(15);
        }, this.tempoToqueLongo),
      };
    });
    // escala real ligada: roda e pinça não aproximam; avisam (no máximo a cada 2,5 s)
    const dedos = new Map<number, { x: number; y: number }>();
    let distAnt = 0, ultimoAviso = 0;
    const avisarZoomTravado = () => {
      const agora = performance.now();
      if (!this.escalaTravada || agora - ultimoAviso < 2500) return;
      ultimoAviso = agora;
      this.aoTentarZoom?.();
    };
    el.addEventListener("wheel", avisarZoomTravado, { passive: true });
    el.addEventListener("pointerdown", (e) => { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); distAnt = 0; });
    el.addEventListener("pointerup", (e) => dedos.delete(e.pointerId));
    el.addEventListener("pointercancel", (e) => dedos.delete(e.pointerId));
    el.addEventListener("pointermove", (e) => {
      if (!dedos.has(e.pointerId)) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size !== 2 || !this.escalaTravada) return;
      const [a, b] = [...dedos.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (distAnt && Math.abs(d - distAnt) > 24) {
        avisarZoomTravado();
        distAnt = d;
      } else if (!distAnt) distAnt = d;
    });
    el.addEventListener("pointermove", (e) => {
      const ini = inicios.get(e.pointerId);
      if (longo?.id === e.pointerId && ini && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 8) pararLongo();
    });
    const fimLongo = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") this.ponteirosToque = Math.max(0, this.ponteirosToque - 1);
      if (longo?.id === e.pointerId) pararLongo();
      if (consumido === e.pointerId) {
        this.controles.enabled = true;
        return true;
      }
      return false;
    };
    el.addEventListener("pointercancel", (e) => {
      inicios.delete(e.pointerId);
      if (fimLongo(e)) consumido = -1;
    });
    el.addEventListener("pointerup", (e) => {
      const ini = inicios.get(e.pointerId);
      inicios.delete(e.pointerId);
      if (fimLongo(e)) {
        consumido = -1;
        return;
      }
      if (this.toqueGasto === e.pointerId) {
        this.toqueGasto = -1;
        return;
      }
      // só o botão esquerdo é "toque" (o direito abre o menu de contexto; o do meio gira)
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!ini || Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 8 || performance.now() - ini.t > 600) return;
      if (inicios.size) return; // ainda há outro dedo na tela: era gesto
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = r.bottom - e.clientY;
      if (px <= TAM_TRIADE && py <= TAM_TRIADE) {
        const ndc = new THREE.Vector2((px / TAM_TRIADE) * 2 - 1, (py / TAM_TRIADE) * 2 - 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, this.cameraTriade);
        const alvo = ray.intersectObjects(this.rotulosTriade)[0];
        if (alvo) {
          const eixo = alvo.object.userData.eixo as "x" | "y" | "z";
          this.definirVista(eixo === "x" ? "direita" : eixo === "y" ? "superior" : "frontal");
          return;
        }
      }
      this.pontoTocado = this.pontoNaPeca(e.clientX, e.clientY);
      // segundo toque curto logo depois e perto do primeiro: toque duplo
      const agora = performance.now();
      if (ultimo && agora - ultimo.t < 380 && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < (e.pointerType === "touch" ? 28 : 8)) {
        ultimo = null;
        if (this.aoToqueDuplo) this.aoToqueDuplo(e);
        else if (!this.emEsboco) this.enquadrar();
        return;
      }
      ultimo = { x: e.clientX, y: e.clientY, t: agora };
      this.aoToqueCurto?.(e);
    });
  }

  // ---------- esboço: navegação, conversões tela ↔ plano ----------

  private emEsboco = false;

  /** Algum dedo/caneta encostado no viewport (o toque longo é tratado pelo nosso temporizador). */
  private get dedoOuCanetaNaTela() {
    return this.ponteirosToque > 0;
  }
  private ponteirosToque = 0;

  /**
   * Mouse como nos CADs profissionais: botão do meio gira (Ctrl + meio arrasta), roda aproxima,
   * direito abre o menu de contexto. Fora do esboço o esquerdo arrastado no vazio também gira
   * (útil em touchpad); no esboço o esquerdo é só do desenho.
   */
  modoEsboco(ativo: boolean) {
    this.emEsboco = ativo;
    this.aplicarControles();
  }

  /** Pixels CSS por mm do modelo com a escala travada (escala real 1:1), ou null. */
  private escalaTravada: number | null = null;
  private planoTravado: Referencial | null = null;
  /** Escala real na vista 3D: o giro continua livre (só o zoom fica travado). */
  private giroLivreNaEscala = false;
  /** Zoom de antes de ligar a escala real na vista 3D (volta a ele ao desligar). */
  private zoomAntesEscala: number | null = null;
  /** Último ponto da peça tocado (F centraliza nele com a escala real ligada). */
  private pontoTocado: THREE.Vector3 | null = null;
  /** Roda ou pinça com a escala real ligada: quem usa o viewport avisa o usuário. */
  aoTentarZoom: (() => void) | null = null;

  /** Ponto da peça sob o dedo/cursor (null se o toque caiu fora da peça). */
  private pontoNaPeca(clientX: number, clientY: number): THREE.Vector3 | null {
    if (!this.grupoPeca.children.length) return null;
    const hit = this.raio(clientX, clientY).intersectObjects(this.grupoPeca.children, true).find((h) => (h.object as THREE.Mesh).isMesh);
    return hit ? hit.point.clone() : null;
  }

  /**
   * Escala real 1:1 (esboço): zoom fixo em `pxPorMm` (pixels CSS por milímetro físico da tela,
   * da calibração), sem girar nem aproximar; o dedo/roda do meio só arrastam a vista. null solta.
   */
  travarEscala(pxPorMm: number | null, plano: Referencial | null = null, giroLivre = false) {
    const antes = this.escalaTravada;
    this.escalaTravada = pxPorMm && pxPorMm > 0 ? pxPorMm : null;
    this.planoTravado = this.escalaTravada ? plano : null;
    this.giroLivreNaEscala = !!this.escalaTravada && giroLivre;
    this.aplicarControles();
    if (!this.escalaTravada) {
      // desligou a escala real da vista 3D: volta ao zoom de antes
      if (antes && this.zoomAntesEscala) {
        const z = this.zoomAntesEscala;
        if (this.animacao) this.animacao.para[2] = z;
        else {
          this.camera.zoom = z;
          this.camera.updateProjectionMatrix();
          this.precisaRender = true;
          this.aoMudarCamera?.();
          this.ouvintesCamera.forEach((f) => f());
        }
      }
      this.zoomAntesEscala = null;
    }
    if (this.escalaTravada) {
      if (!antes && giroLivre) this.zoomAntesEscala = this.animacao ? this.animacao.para[2] : this.camera.zoom;
      if (this.animacao) this.animacao.para[2] = this.escalaTravada;
      else {
        this.camera.zoom = this.escalaTravada;
        this.camera.updateProjectionMatrix();
        this.precisaRender = true;
        this.aoMudarCamera?.();
        this.ouvintesCamera.forEach((f) => f());
      }
    }
  }

  /** Sentido da roda: true = rolar para a frente afasta. */
  private rodaFrenteAfasta = false;
  /** Configurações → Mouse e zoom: sentido da roda e passo do zoom por clique (a escala 1:1 trava o zoom). */
  definirRoda(p: PrefsCad) {
    this.rodaFrenteAfasta = !!p.rodaFrenteAfasta;
    this.controles.zoomSpeed = velocidadeZoom3D(p);
  }

  get estiloExibicao(): EstiloExibicao {
    return this.estilo;
  }

  get escalaReal(): number | null {
    return this.escalaTravada;
  }

  /** Pixels CSS por mm do modelo na tela agora (a câmera ortográfica guarda o zoom em px/mm). */
  get pxPorMmNaTela(): number {
    return this.camera.zoom;
  }

  /** Vista só 2D (WJCalcEng): sem girar; dedo e botão do meio arrastam, roda e pinça aproximam. */
  private so2D = false;
  definir2D(ativo: boolean) {
    this.so2D = ativo;
    this.aplicarControles();
  }

  private aplicarControles() {
    const travada = !!this.escalaTravada;
    const semGiro = (travada && !this.giroLivreNaEscala) || this.so2D;
    this.controles.enableZoom = !travada;
    this.controles.enableRotate = !semGiro;
    this.controles.mouseButtons = this.emEsboco
      ? { LEFT: null, MIDDLE: semGiro ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, RIGHT: null }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: null };
    // sem giro: um dedo arrasta a vista; dois dedos também (com zoom, se não estiver travada)
    this.controles.touches = semGiro ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  }

  private raio(clientX: number, clientY: number): THREE.Raycaster {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    return ray;
  }

  /** Ponto da tela → coordenadas (x, y) no plano do esboço. */
  telaParaPlano(clientX: number, clientY: number, ref: Referencial): { x: number; y: number } | null {
    const n = new THREE.Vector3(...ref.normal);
    const plano = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...ref.origem));
    const p = this.raio(clientX, clientY).ray.intersectPlane(plano, new THREE.Vector3());
    if (!p) return null;
    const d = p.sub(new THREE.Vector3(...ref.origem));
    return { x: d.dot(new THREE.Vector3(...ref.x)), y: d.dot(new THREE.Vector3(...ref.y)) };
  }

  /** Ponto do mundo → pixel (relativo ao canto do viewport). */
  mundoParaTela(p: Vec3): { x: number; y: number } {
    const t = this.paraTela(new THREE.Vector3(...p));
    return { x: t.x, y: t.y };
  }

  /** Retângulo da peça na tela (pixels relativos ao viewport); null sem peça. */
  retanguloDaPeca(): { x0: number; y0: number; x1: number; y1: number } | null {
    const caixa = this.caixaDaPeca();
    if (caixa.isEmpty()) return null;
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let i = 0; i < 8; i++) {
      const t = this.mundoParaTela([i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z]);
      r.x0 = Math.min(r.x0, t.x); r.y0 = Math.min(r.y0, t.y);
      r.x1 = Math.max(r.x1, t.x); r.y1 = Math.max(r.y1, t.y);
    }
    return r;
  }

  /** Coordenadas do plano → pixel (relativo ao canto do viewport). */
  planoParaTela(ref: Referencial, x: number, y: number): { x: number; y: number } {
    const p = new THREE.Vector3(...ref.origem)
      .addScaledVector(new THREE.Vector3(...ref.x), x)
      .addScaledVector(new THREE.Vector3(...ref.y), y)
      .project(this.camera);
    const { clientWidth: w, clientHeight: h } = this.container;
    return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
  }

  /** Quantos mm do plano cabem num pixel perto do ponto (para tolerâncias de toque). */
  mmPorPixel(ref: Referencial, x = 0, y = 0): number {
    const t = this.planoParaTela(ref, x, y);
    const r = this.renderer.domElement.getBoundingClientRect();
    const a = this.telaParaPlano(r.left + t.x, r.top + t.y, ref);
    const b = this.telaParaPlano(r.left + t.x + 10, r.top + t.y, ref);
    return a && b ? Math.hypot(b.x - a.x, b.y - a.y) / 10 : 0.1;
  }

  /** Olha o plano de frente, com o Y do esboço para cima quando possível. */
  olharPlano(ref: Referencial) {
    const n = new THREE.Vector3(...ref.normal);
    const o = new THREE.Vector3(...ref.origem);
    const alvo = this.controles.target.clone();
    alvo.sub(n.clone().multiplyScalar(alvo.clone().sub(o).dot(n))); // projeta o alvo no plano
    const dir = n.clone();
    // plano horizontal (normal ≈ Y, o "para cima" da câmera): inclina um fio para o y do esboço
    // ficar para cima na tela (no Superior, o −Z do mundo)
    if (Math.abs(dir.y) > 0.999) dir.addScaledVector(new THREE.Vector3(...ref.y), -0.0001);
    this.moverCamera(alvo, alvo.clone().add(dir.normalize().multiplyScalar(this.distCam)), true);
  }

  /** Face plana da peça sob o ponto da tela (null se não houver peça ou a face for curva). */
  picarFace(clientX: number, clientY: number): FacePlana | null {
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    if (!solido || !solido.visible) return null;
    return this.picarFaceEm(solido, this.faces, clientX, clientY, null);
  }

  /** Face plana de um componente em volta (edição em contexto); a peça na frente esconde. */
  picarFaceContexto(clientX: number, clientY: number): FacePlana | null {
    if (!this.fonteContexto?.solido) return null;
    return this.picarFaceEm(this.fonteContexto.solido, this.fonteContexto.faces, clientX, clientY, this.solido());
  }

  private picarFaceEm(solido: THREE.Mesh, faces: Uint32Array, clientX: number, clientY: number, oclusor: THREE.Mesh | null): FacePlana | null {
    const ray = this.raio(clientX, clientY);
    const hit = this.primeiroVisivel(ray.intersectObject(solido));
    if (!hit || hit.faceIndex == null) return null;
    const frente = oclusor ? ray.intersectObject(oclusor)[0] : undefined;
    if (frente && frente.distance < hit.distance - 1e-6) return null;
    const idx = hit.faceIndex * 3;
    const geo = solido.geometry;
    const normais = geo.getAttribute("normal") as THREE.BufferAttribute;
    const indices = geo.getIndex()!;
    for (let i = 0; i < faces.length; i += 3) {
      const ini = faces[i], qtd = faces[i + 1];
      if (idx < ini || idx >= ini + qtd) continue;
      // face plana: todas as normais iguais
      const n0 = new THREE.Vector3().fromBufferAttribute(normais, indices.getX(ini));
      for (let k = ini; k < ini + qtd; k++) {
        const nk = new THREE.Vector3().fromBufferAttribute(normais, indices.getX(k));
        if (nk.dot(n0) < 0.9999) return null;
      }
      const n = n0.normalize();
      // índice da face na topologia = posição do grupo (o 3º número do grupo é um código do kernel)
      return { origem: hit.point.toArray() as Vec3, normal: n.toArray() as Vec3, indice: i / 3 };
    }
    return null;
  }

  /** Ponto do sólido sob o ponteiro (null fora da peça). */
  pontoSob(clientX: number, clientY: number): Vec3 | null {
    const solido = this.solido();
    const hit = solido ? this.raio(clientX, clientY).intersectObject(solido)[0] : undefined;
    return hit ? (hit.point.toArray() as Vec3) : null;
  }

  /** Direção da vista (da câmera para a cena), direita e para cima da tela, em coordenadas do mundo. */
  eixosCamera(): { dir: Vec3; direita: Vec3; cima: Vec3 } {
    // eixos locais da câmera (−Z olha para a cena, X direita, Y para cima da tela) no mundo
    const q = this.camera.quaternion;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const direita = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const cima = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    return { dir: dir.toArray() as Vec3, direita: direita.toArray() as Vec3, cima: cima.toArray() as Vec3 };
  }

  /** Alvo da câmera (centro da órbita). */
  alvoCamera(): Vec3 {
    return this.controles.target.toArray() as Vec3;
  }

  /**
   * Foto da vista atual (JPEG sobre fundo branco, até 1280 px de largura, sem a tríade): serve de imagem da peça
   * na proposta comercial do WJSlicer3D. Sai no próximo quadro desenhado.
   */
  capturarVista(): Promise<string> {
    return new Promise((ok) => {
      this.capturas.push(ok);
      this.precisaRender = true;
    });
  }

  /** Canvas WebGL (a lupa copia dele logo depois de cada quadro). */
  canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /**
   * Tamanho da vista em px. Vem do renderizador (o ResizeObserver o mantém igual ao da câmera): ler
   * `clientWidth` no meio de um toque forçava o navegador a refazer o layout do painel recém-desenhado.
   */
  tamanho(): { w: number; h: number } {
    const v = this.renderer.getSize(this.vetorTamanho);
    return v.x && v.y ? { w: v.x, h: v.y } : { w: this.container.clientWidth, h: this.container.clientHeight };
  }
  private vetorTamanho = new THREE.Vector2();

  pedirRender() {
    this.precisaRender = true;
  }

  // ---------- peça ----------

  mostrarMalha(m: MalhaPeca | null, topo: Topologia | null = null) {
    this.topologia = topo;
    this.gruposArestas = m?.gruposArestas ?? new Uint32Array();
    this.posArestas = m?.arestas ?? new Float32Array();
    this.destacarEntidades([]);
    this.grupoPeca.children.forEach((o) => {
      (o as THREE.Mesh).geometry?.dispose();
    });
    this.grupoPeca.clear();
    if (m) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.vertices, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normais, 3));
      geo.setIndex(new THREE.BufferAttribute(m.triangulos, 1));
      // corpos de malha (STL): triângulos fora das faces do sólido. São desenhados dos dois lados e
      // sombreados pela face (normal tirada da geometria na GPU, atributo `plano`): normais de
      // vértice de STL de CAD se anulam onde corpos se encostam ou há triângulos degenerados e
      // viravam manchas brancas; triângulos ao contrário ou malha aberta não viram furos
      const plano = new Uint8Array(m.vertices.length / 3);
      const coberto = new Uint8Array(m.triangulos.length / 3);
      for (let i = 0; i < m.faces.length; i += 3) coberto.fill(1, m.faces[i] / 3, (m.faces[i] + m.faces[i + 1]) / 3);
      let temMalha = false;
      for (let t = 0; t < coberto.length; t++)
        if (!coberto[t]) {
          temMalha = true;
          plano[m.triangulos[t * 3]] = plano[m.triangulos[t * 3 + 1]] = plano[m.triangulos[t * 3 + 2]] = 1;
        }
      geo.setAttribute("plano", new THREE.BufferAttribute(plano, 1));
      geo.setAttribute("corFace", new THREE.BufferAttribute(new Float32Array(m.vertices.length).fill(-1), 3));
      const lado = temMalha ? THREE.DoubleSide : THREE.FrontSide;
      if (this.materialSolido.side !== lado) {
        this.materialSolido.side = lado;
        this.materialSolido.needsUpdate = true;
      }
      const solido = new THREE.Mesh(geo, this.materialSolido);
      solido.name = "solido";
      this.grupoPeca.add(solido);

      const geoA = new THREE.BufferGeometry();
      geoA.setAttribute("position", new THREE.BufferAttribute(m.arestas, 3));
      const arestas = new THREE.LineSegments(geoA, this.materialArestas);
      arestas.name = "arestas";
      this.grupoPeca.add(arestas);
    }
    this.faces = m?.faces ?? new Uint32Array();
    this.modoTri = null;
    this.arestaOculta = null;
    this.aplicarEstilo();
    this.aplicarAnalise();
    this.aplicarSecao();

    const caixa = new THREE.Box3().setFromObject(this.grupoPeca);
    let meio = 50;
    if (!caixa.isEmpty()) {
      const ext = Math.max(...caixa.min.toArray().map(Math.abs), ...caixa.max.toArray().map(Math.abs));
      meio = Math.max(20, ext * 1.15);
    }
    this.ajustarTamanhoReferencias(meio);
    // câmera sempre fora da peça e dos planos; o far cobre a peça inteira atrás do alvo
    const d = Math.max(2000, meio * 20);
    if (d > this.distCam) {
      this.distCam = d;
      const dir = this.camera.position.clone().sub(this.controles.target).normalize();
      this.camera.position.copy(this.controles.target).addScaledVector(dir, d);
      this.camera.far = 2 * d;
      this.camera.updateProjectionMatrix();
    }
    this.precisaRender = true;
  }

  /**
   * Componentes da montagem em volta da peça editada em contexto: uma malha só (já no sistema da
   * peça, com faces e arestas agrupadas como a da peça) e a topologia dela, para tocar e
   * referenciar. null tira tudo.
   */
  mostrarContexto(c: { malha: MalhaPeca; topo: Topologia } | null) {
    this.grupoContexto.children.forEach((o) => (o as THREE.Mesh).geometry?.dispose());
    this.grupoContexto.clear();
    this.fonteContexto = null;
    if (c) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(c.malha.vertices, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(c.malha.normais, 3));
      g.setIndex(new THREE.BufferAttribute(c.malha.triangulos, 1));
      const solido = new THREE.Mesh(g, this.materialContexto);
      solido.renderOrder = 2; // transparente depois do sólido
      const a = new THREE.BufferGeometry();
      a.setAttribute("position", new THREE.BufferAttribute(c.malha.arestas, 3));
      const arestas = new THREE.LineSegments(a, this.materialContextoArestas);
      arestas.renderOrder = 2;
      this.grupoContexto.add(solido, arestas);
      this.fonteContexto = { topo: c.topo, solido, faces: c.malha.faces, grupos: c.malha.gruposArestas, pos: c.malha.arestas };
    }
    this.precisaRender = true;
  }

  private fonteContexto: FontePicar | null = null;

  get temContexto() {
    return this.grupoContexto.children.length > 0;
  }

  definirEstilo(e: EstiloExibicao) {
    this.estilo = e;
    this.aplicarEstilo();
  }

  private aplicarEstilo() {
    const solido = this.grupoPeca.getObjectByName("solido");
    const arestas = this.grupoPeca.getObjectByName("arestas");
    if (solido) solido.visible = this.estilo !== "arestas";
    if (arestas) arestas.visible = this.estilo !== "sombreado";
    this.pintarArestasDosComponentes();
    this.precisaRender = true;
  }

  // ---------- seleção de faces, arestas e vértices ----------

  /**
   * Exibição de cada corpo (pasta Corpos sólidos): trechos de triângulos ocultos (1) ou
   * transparentes (2) e as arestas ocultas (índices de grupo). Corpo oculto também não é tocado.
   */
  exibirCorpos(trechos: { ini: number; qtd: number; modo: 1 | 2 }[], arestas: number[], suaves: number[] = []) {
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    const linhas = this.grupoPeca.getObjectByName("arestas") as THREE.LineSegments | undefined;
    if (!solido) return;
    const geo = solido.geometry;
    const total = geo.index ? geo.index.count : 0;
    geo.clearGroups();
    if (!trechos.length) {
      this.modoTri = null;
      solido.material = this.materialSolido;
    } else {
      const modo = new Uint8Array(total / 3);
      for (const t of trechos) modo.fill(t.modo, t.ini / 3, (t.ini + t.qtd) / 3);
      this.modoTri = modo;
      // grupos contíguos de mesmo modo
      let ini = 0;
      for (let k = 1; k <= modo.length; k++) {
        if (k === modo.length || modo[k] !== modo[ini]) {
          geo.addGroup(ini * 3, (k - ini) * 3, modo[ini]);
          ini = k;
        }
      }
      this.materialTransparente.clippingPlanes = this.materialSolido.clippingPlanes;
      solido.material = [this.materialSolido, this.materialOculto, this.materialTransparente];
    }
    if (linhas) {
      const g = linhas.geometry;
      g.clearGroups();
      this.arestaOculta = arestas.length ? new Uint8Array(this.gruposArestas.length / 2) : null;
      if (this.arestaOculta) for (const i of arestas) this.arestaOculta[i] = 1;
      // arestas suaves (entre faces quase tangentes, ex.: facetas de STL) não são desenhadas,
      // mas continuam tocáveis; as de corpos ocultos nem desenhadas nem tocáveis
      const naoDesenhar = [...arestas, ...suaves];
      if (naoDesenhar.length) {
        // grupos de vértices de linha: oculto (1) / visível (0), na ordem dos grupos das arestas
        const n = (g.getAttribute("position") as THREE.BufferAttribute).count;
        const marca = new Uint8Array(n);
        for (const i of naoDesenhar) marca.fill(1, this.gruposArestas[i * 2], this.gruposArestas[i * 2] + this.gruposArestas[i * 2 + 1]);
        let ini = 0;
        for (let k = 1; k <= n; k++) if (k === n || marca[k] !== marca[ini]) { g.addGroup(ini, k - ini, marca[ini]); ini = k; }
        linhas.material = [this.materialArestas, this.materialArestaOculta];
      } else linhas.material = this.materialArestas;
    }
    this.precisaRender = true;
  }

  /** Primeiro toque do raio num triângulo que não está oculto. */
  private primeiroVisivel(hits: THREE.Intersection[]): THREE.Intersection | undefined {
    if (!this.modoTri) return hits[0];
    return hits.find((h) => h.faceIndex == null || this.modoTri![h.faceIndex] !== 1);
  }

  /**
   * Ponto da superfície sob o toque (sólidos e corpos de malha STL), sem os corpos ocultos; perto
   * de um vértice do triângulo tocado (até `encaixePx`), vai para o vértice.
   */
  picarPontoSuperficie(clientX: number, clientY: number, encaixePx = 10): { p: Vec3; tri: number } | null {
    const s = this.solido();
    if (!s) return null;
    const h = this.primeiroVisivel(this.raio(clientX, clientY).intersectObject(s));
    if (!h || h.faceIndex == null) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    const pos = s.geometry.getAttribute("position") as THREE.BufferAttribute;
    const idx = s.geometry.getIndex()!;
    let melhor: Vec3 = h.point.toArray() as Vec3, dm = encaixePx;
    for (let k = 0; k < 3; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, idx.getX(h.faceIndex * 3 + k));
      const t = this.paraTela(v);
      const d = Math.hypot(t.x - mx, t.y - my);
      if (d < dm) { dm = d; melhor = v.toArray() as Vec3; }
    }
    return { p: melhor, tri: h.faceIndex };
  }

  /** Triângulo da peça sob o toque (índice na malha exibida), sem os corpos ocultos. */
  picarTriangulo(clientX: number, clientY: number): number | null {
    const s = this.solido();
    if (!s) return null;
    const h = this.primeiroVisivel(this.raio(clientX, clientY).intersectObject(s));
    return h?.faceIndex ?? null;
  }

  /** Triângulos exibidos da peça (sólidos e corpos de malha), para cortar/projetar no esboço. */
  malhaDaPeca(): { pos: ArrayLike<number>; idx: ArrayLike<number> | null } | null {
    const s = this.solido();
    if (!s) return null;
    const g = s.geometry;
    return { pos: (g.getAttribute("position") as THREE.BufferAttribute).array, idx: g.index ? g.index.array : null };
  }

  private solido(): THREE.Mesh | null {
    const s = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    return s && s.visible ? s : null;
  }

  /** Distância do ponto ao plano da câmera, ao longo da direção de visão. */
  private profundidade(p: THREE.Vector3): number {
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    return p.clone().sub(this.camera.position).dot(dir);
  }

  private paraTela(p: THREE.Vector3): { x: number; y: number; z: number } {
    const q = p.clone().project(this.camera);
    const { clientWidth: w, clientHeight: h } = this.container;
    return { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h, z: q.z };
  }

  /**
   * Entidade sob o ponteiro, respeitando o filtro. Prioridade: vértice, aresta, face
   * (como nos CADs). `tolPx` maior para o dedo.
   */
  picarEntidade(clientX: number, clientY: number, filtro: Set<TipoEntidade>, tolPx = 10): Entidade | null {
    if (!this.topologia) return null;
    return this.picarEm({ topo: this.topologia, solido: this.solido(), faces: this.faces, grupos: this.gruposArestas, pos: this.posArestas }, clientX, clientY, filtro, tolPx, null);
  }

  /**
   * Entidade de um componente em volta (edição em contexto), com índices da topologia do contexto.
   * A peça editada na frente esconde o que está atrás dela.
   */
  picarNoContexto(clientX: number, clientY: number, filtro: Set<TipoEntidade>, tolPx = 10): Entidade | null {
    if (!this.fonteContexto) return null;
    return this.picarEm(this.fonteContexto, clientX, clientY, filtro, tolPx, this.solido());
  }

  get topologiaContexto(): Topologia | null {
    return this.fonteContexto?.topo ?? null;
  }

  private picarEm(fonte: FontePicar, clientX: number, clientY: number, filtro: Set<TipoEntidade>, tolPx: number, oclusor: THREE.Mesh | null): Entidade | null {
    const topo = fonte.topo;
    const r = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    const ray = this.raio(clientX, clientY);
    const solido = fonte.solido;
    const hit = solido ? (oclusor ? ray.intersectObject(solido)[0] : this.primeiroVisivel(ray.intersectObject(solido))) : undefined;
    // o que fica na frente (a peça editada, ao procurar no contexto) também esconde
    const frente = oclusor ? ray.intersectObject(oclusor)[0] : undefined;
    const prox = Math.min(hit?.distance ?? Infinity, frente?.distance ?? Infinity);
    // ortográfica: a origem do raio fica no plano da câmera, então hit.distance é a profundidade
    const limite = Number.isFinite(prox) ? prox + this.raioCena * 0.004 + 1e-3 : Infinity;
    const visivel = (p: THREE.Vector3) => this.estilo === "arestas" || this.profundidade(p) <= limite;
    const v = new THREE.Vector3();

    if (filtro.has("vertice")) {
      let melhor = -1, dm = tolPx;
      topo.vertices.forEach((q, i) => {
        v.set(...q);
        const t = this.paraTela(v);
        const d = Math.hypot(t.x - mx, t.y - my);
        if (d < dm && t.z < 1 && visivel(v)) { dm = d; melhor = i; }
      });
      if (melhor >= 0) return { tipo: "vertice", indice: melhor };
    }
    if (filtro.has("aresta")) {
      let melhor = -1, dm = tolPx;
      const a = new THREE.Vector3(), b = new THREE.Vector3();
      for (let g = 0; g < fonte.grupos.length / 2; g++) {
        if (!oclusor && this.arestaOculta?.[g]) continue;
        const ini = fonte.grupos[g * 2], qtd = fonte.grupos[g * 2 + 1];
        for (let k = ini; k + 1 < ini + qtd; k += 2) {
          a.fromArray(fonte.pos, k * 3);
          b.fromArray(fonte.pos, (k + 1) * 3);
          const ta = this.paraTela(a), tb = this.paraTela(b);
          const dx = tb.x - ta.x, dy = tb.y - ta.y;
          const l2 = dx * dx + dy * dy;
          const t = l2 ? Math.max(0, Math.min(1, ((mx - ta.x) * dx + (my - ta.y) * dy) / l2)) : 0;
          const d = Math.hypot(ta.x + dx * t - mx, ta.y + dy * t - my);
          if (d < dm) {
            // ponto da aresta mais próximo do raio, para testar se está oculto
            ray.ray.distanceSqToSegment(a, b, undefined, v);
            if (visivel(v)) { dm = d; melhor = g; }
          }
        }
      }
      if (melhor >= 0) return { tipo: "aresta", indice: melhor };
    }
    if (filtro.has("face") && hit && hit.faceIndex != null && !(frente && frente.distance < hit.distance - 1e-6)) {
      const idx = hit.faceIndex * 3;
      for (let i = 0; i < fonte.faces.length; i += 3) {
        if (idx >= fonte.faces[i] && idx < fonte.faces[i] + fonte.faces[i + 1]) return { tipo: "face", indice: i / 3 };
      }
    }
    return null;
  }

  /**
   * Plano (principal ou criado) ou eixo de referência sob o ponteiro. Planos: toque dentro do
   * retângulo visível; eixos: perto da linha. A peça na frente tem prioridade (teste de profundidade).
   */
  picarReferencia(clientX: number, clientY: number, tolPx = 10): { tipo: "plano" | "eixo" | "curva" | "ponto"; id: string; borda: boolean } | null {
    const ray = this.raio(clientX, clientY);
    const r = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    const visivel = (o: THREE.Object3D) => {
      for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false;
      return true;
    };
    const solido = this.solido();
    const hitPeca = solido ? ray.intersectObject(solido)[0]?.distance ?? Infinity : Infinity;
    // pontos de referência primeiro (menores que tudo)
    let melhorPonto: string | null = null, dp = tolPx;
    this.grupoRefsExtras.traverse((o) => {
      const id = o.userData.idRef;
      if (!id || id.tipo !== "ponto" || !visivel(o)) return;
      const t = this.paraTela(new THREE.Vector3().fromBufferAttribute((o as THREE.Points).geometry.getAttribute("position") as THREE.BufferAttribute, 0));
      const d = Math.hypot(t.x - mx, t.y - my);
      if (d < dp) { dp = d; melhorPonto = id.id; }
    });
    if (melhorPonto) return { tipo: "ponto", id: melhorPonto, borda: true };
    // eixos primeiro (são finos): distância na tela até o segmento
    let melhorEixo: string | null = null, dm = tolPx;
    this.grupoRefsExtras.traverse((o) => {
      const id = o.userData.idRef;
      if (!id || id.tipo !== "eixo" || !visivel(o)) return;
      const pos = ((o as THREE.Line).geometry.getAttribute("position") as THREE.BufferAttribute);
      const a = this.paraTela(new THREE.Vector3().fromBufferAttribute(pos, 0));
      const b = this.paraTela(new THREE.Vector3().fromBufferAttribute(pos, 1));
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const k = l2 ? Math.max(0, Math.min(1, ((mx - a.x) * dx + (my - a.y) * dy) / l2)) : 0;
      const d = Math.hypot(a.x + dx * k - mx, a.y + dy * k - my);
      if (d < dm) { dm = d; melhorEixo = id.id; }
    });
    if (melhorEixo) return { tipo: "eixo", id: melhorEixo, borda: true };
    // curvas 3D: distância na tela até a polilinha
    let melhorCurva: string | null = null, dc = tolPx;
    this.grupoRefsExtras.traverse((o) => {
      const id = o.userData.idRef;
      if (!id || id.tipo !== "curva" || !visivel(o)) return;
      const pos = ((o as THREE.Line).geometry.getAttribute("position") as THREE.BufferAttribute);
      let ant = this.paraTela(new THREE.Vector3().fromBufferAttribute(pos, 0));
      for (let i = 1; i < pos.count; i++) {
        const b = this.paraTela(new THREE.Vector3().fromBufferAttribute(pos, i));
        const dx = b.x - ant.x, dy = b.y - ant.y, l2 = dx * dx + dy * dy;
        const k = l2 ? Math.max(0, Math.min(1, ((mx - ant.x) * dx + (my - ant.y) * dy) / l2)) : 0;
        const d = Math.hypot(ant.x + dx * k - mx, ant.y + dy * k - my);
        if (d < dc) { dc = d; melhorCurva = id.id; }
        ant = b;
      }
    });
    if (melhorCurva) return { tipo: "curva", id: melhorCurva, borda: true };
    // peça sob o toque ou a até tolPx dele (arestas da silhueta ficam bem na borda da malha)
    let perto: boolean | null = null;
    const pecaPerto = () => {
      if (perto !== null) return perto;
      perto = hitPeca < Infinity;
      for (const [dx, dy] of [[tolPx, 0], [-tolPx, 0], [0, tolPx], [0, -tolPx]]) {
        if (perto || !solido) break;
        perto = this.raio(clientX + dx, clientY + dy).intersectObject(solido).length > 0;
      }
      return perto;
    };
    const quads: THREE.Mesh[] = [];
    for (const g of [this.grupoRefs, this.grupoRefsExtras]) {
      g.traverse((o) => { if (o.userData.idRef?.tipo === "plano" && visivel(o)) quads.push(o as THREE.Mesh); });
    }
    // borda do plano (como nos CADs): perto do contorno na tela, mesmo com a peça atrás
    let melhorBorda: string | null = null, db = tolPx;
    for (const q of quads) {
      const pos = q.geometry.getAttribute("position") as THREE.BufferAttribute; // PlaneGeometry: 0 1 / 2 3
      const w = [0, 1, 3, 2].map((i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(q.matrixWorld));
      const c = w.map((p) => this.paraTela(p));
      // plano visto de perfil vira uma linha que atravessa a peça: aí a peça tem prioridade
      const area = Math.abs(c.reduce((s, p, i) => s + p.x * c[(i + 1) % 4].y - c[(i + 1) % 4].x * p.y, 0)) / 2;
      const lado = Math.max(...c.map((p, i) => Math.hypot(c[(i + 1) % 4].x - p.x, c[(i + 1) % 4].y - p.y)));
      if (area < lado * 2 && pecaPerto()) continue;
      for (let i = 0; i < 4; i++) {
        const a = c[i], b = c[(i + 1) % 4];
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const k = l2 ? Math.max(0, Math.min(1, ((mx - a.x) * dx + (my - a.y) * dy) / l2)) : 0;
        const d = Math.hypot(a.x + dx * k - mx, a.y + dy * k - my);
        if (d >= db) continue;
        // borda escondida atrás da peça não conta
        const pw = w[i].clone().lerp(w[(i + 1) % 4], k);
        if (this.profundidade(pw) > hitPeca + this.raioCena * 0.004 + 1e-3) continue;
        db = d;
        melhorBorda = q.userData.idRef.id;
      }
    }
    if (melhorBorda) return { tipo: "plano", id: melhorBorda, borda: true };
    const hit = ray.intersectObjects(quads, false).find((h) => h.distance <= hitPeca + 1e-3);
    return hit ? { tipo: "plano", id: hit.object.userData.idRef.id, borda: false } : null;
  }

  /**
   * Todas as entidades sob o cursor, da frente para trás (para "Selecionar outro"): faces que o
   * raio atravessa, arestas e vértices perto do cursor, inclusive os escondidos.
   */
  entidadesSobCursor(clientX: number, clientY: number, tolPx = 10): (Entidade & { prof: number })[] {
    const topo = this.topologia;
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    if (!topo || !solido) return [];
    const r = this.renderer.domElement.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    const ray = this.raio(clientX, clientY);
    const out: (Entidade & { prof: number })[] = [];
    const v = new THREE.Vector3();
    topo.vertices.forEach((q, i) => {
      v.set(...q);
      const t = this.paraTela(v);
      if (Math.hypot(t.x - mx, t.y - my) < tolPx && t.z < 1) out.push({ tipo: "vertice", indice: i, prof: this.profundidade(v) });
    });
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let g = 0; g < this.gruposArestas.length / 2; g++) {
      const ini = this.gruposArestas[g * 2], qtd = this.gruposArestas[g * 2 + 1];
      let melhor = Infinity, prof = 0;
      for (let k = ini; k + 1 < ini + qtd; k += 2) {
        a.fromArray(this.posArestas, k * 3);
        b.fromArray(this.posArestas, (k + 1) * 3);
        const ta = this.paraTela(a), tb = this.paraTela(b);
        const dx = tb.x - ta.x, dy = tb.y - ta.y, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((mx - ta.x) * dx + (my - ta.y) * dy) / l2)) : 0;
        const d = Math.hypot(ta.x + dx * t - mx, ta.y + dy * t - my);
        if (d < melhor) {
          melhor = d;
          ray.ray.distanceSqToSegment(a, b, undefined, v);
          prof = this.profundidade(v);
        }
      }
      if (melhor < tolPx) out.push({ tipo: "aresta", indice: g, prof });
    }
    const vistas = new Set<number>();
    // faces de trás também (o material só desenha a frente; para o raio, os dois lados)
    const lado = this.materialSolido.side;
    this.materialSolido.side = THREE.DoubleSide;
    const hits = ray.intersectObject(solido);
    this.materialSolido.side = lado;
    for (const hit of hits) {
      if (hit.faceIndex == null) continue;
      const idx = hit.faceIndex * 3;
      for (let i = 0; i < this.faces.length; i += 3) {
        if (idx >= this.faces[i] && idx < this.faces[i] + this.faces[i + 1] && !vistas.has(i / 3)) {
          vistas.add(i / 3);
          out.push({ tipo: "face", indice: i / 3, prof: hit.distance });
        }
      }
    }
    return out.sort((x, y) => x.prof - y.prof);
  }

  /** Centro da caixa envolvente de um conjunto de faces (para pôr rótulos sobre um recurso). */
  centroFaces(indices: number[]): Vec3 | null {
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    const idx = solido?.geometry.getIndex();
    const pos = solido?.geometry.getAttribute("position");
    if (!idx || !pos) return null;
    const caixa = new THREE.Box3(), v = new THREE.Vector3();
    for (const f of indices) {
      const ini = this.faces[f * 3], qtd = this.faces[f * 3 + 1];
      for (let k = ini; k < ini + qtd; k++) caixa.expandByPoint(v.fromBufferAttribute(pos, idx.getX(k)));
    }
    if (caixa.isEmpty()) return null;
    const c = caixa.getCenter(new THREE.Vector3());
    return [c.x, c.y, c.z];
  }

  // ---------- arraste de partes (src/ui/arrasteAeronave.ts) ----------

  /** Para projetar logo depois de a câmera mudar, antes do próximo quadro. */
  atualizarCamera() {
    this.camera.updateMatrixWorld();
  }

  consumirToque(ponteiro: number) {
    this.toqueGasto = ponteiro;
  }

  /** Câmera parada enquanto um arraste próprio usa o ponteiro. */
  travarNavegacao(travada: boolean) {
    this.controles.enabled = !travada;
  }

  /** Face (índice na topologia) sob o ponto da tela. */
  faceSob(clientX: number, clientY: number): number | null {
    const tri = this.picarTriangulo(clientX, clientY);
    if (tri === null) return null;
    for (let i = 0; i < this.faces.length; i += 3) if (tri * 3 >= this.faces[i] && tri * 3 < this.faces[i] + this.faces[i + 1]) return i / 3;
    return null;
  }

  /**
   * Desloca na tela só as faces pedidas, sem kernel: `mover` por `d`, `espelho` por `d` com o Z ao contrário e
   * `ocultar` some. Trabalha em cópia dos vértices (a malha recebida não muda); `fim(false)` volta como estava e
   * `fim(true)` deixa no lugar novo até a próxima `mostrarMalha`.
   */
  deslocarFaces(mover: number[], espelho: number[], ocultar: number[]) {
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    const linhas = this.grupoPeca.getObjectByName("arestas") as THREE.LineSegments | undefined;
    const idx = solido?.geometry.index;
    if (!solido || !linhas || !idx) return null;
    this.destacarEntidades([]);
    const conjuntos = [mover, espelho, ocultar]; // nesta ordem: aresta comum com face oculta some
    const copiar = (o: THREE.Mesh | THREE.LineSegments, marcar: (modo: Uint8Array, face: number, m: number) => void) => {
      const original = o.geometry.getAttribute("position") as THREE.BufferAttribute;
      const base = original.array as Float32Array;
      const novo = new THREE.BufferAttribute(base.slice(), 3);
      const modo = new Uint8Array(novo.count);
      conjuntos.forEach((l, k) => l.forEach((f) => marcar(modo, f, k + 1)));
      const sumidouro = modo.indexOf(3);
      o.geometry.setAttribute("position", novo);
      o.frustumCulled = false;
      return {
        mover: (d: Vec3) => {
          const a = novo.array as Float32Array;
          for (let v = 0; v < modo.length; v++) {
            const m = modo[v];
            if (!m) continue;
            const de = m === 3 ? sumidouro * 3 : v * 3;
            const k = m === 3 ? 0 : 1;
            a[v * 3] = base[de] + k * d[0];
            a[v * 3 + 1] = base[de + 1] + k * d[1];
            a[v * 3 + 2] = base[de + 2] + k * (m === 2 ? -d[2] : d[2]);
          }
          novo.needsUpdate = true;
        },
        fim: (manter: boolean) => {
          if (!manter) o.geometry.setAttribute("position", original);
          o.geometry.boundingBox = null;
          o.geometry.computeBoundingSphere();
          o.frustumCulled = true;
        },
      };
    };
    const partes = [
      copiar(solido, (modo, f, m) => {
        for (let k = this.faces[f * 3], fim = k + this.faces[f * 3 + 1]; k < fim; k++) modo[idx.getX(k)] = m;
      }),
      copiar(linhas, (modo, f, m) => {
        for (const e of this.topologia?.arestasDaFace?.[f] ?? []) modo.fill(m, this.gruposArestas[e * 2], this.gruposArestas[e * 2] + this.gruposArestas[e * 2 + 1]);
      }),
    ];
    const zero: Vec3 = [0, 0, 0];
    partes.forEach((p) => p.mover(zero)); // as ocultas somem já
    this.precisaRender = true;
    return {
      mover: (d: Vec3) => {
        partes.forEach((p) => p.mover(d));
        this.precisaRender = true;
      },
      fim: (manter: boolean) => {
        partes.forEach((p) => p.fim(manter));
        this.precisaRender = true;
      },
    };
  }

  // ---------- alças de arrasto (profundidade, ângulo) ----------

  /** Setas no viewport que o usuário arrasta para mudar um valor do comando. */
  mostrarAlcas(alcas: { id: string; pos: Vec3; dir: Vec3 }[]) {
    this.alcas = alcas.map((a) => ({ id: a.id, pos: new THREE.Vector3(...a.pos), dir: new THREE.Vector3(...a.dir).normalize() }));
    this.desenharAlcas();
  }

  /** Setas com tamanho constante na tela (refeitas quando o zoom muda): haste grossa e ponta. */
  private desenharAlcas() {
    for (const o of [...this.grupoAlcas.children]) {
      this.grupoAlcas.remove(o);
      o.traverse((x) => {
        (x as THREE.Mesh).geometry?.dispose();
        ((x as THREE.Mesh).material as THREE.Material)?.dispose?.();
      });
    }
    const mm = 1 / this.camera.zoom; // mm por pixel
    for (const a of this.alcas) {
      const mat = () => new THREE.MeshBasicMaterial({ color: 0xe08a00, depthTest: false, transparent: true, opacity: 0.95 });
      const g = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.CylinderGeometry(2.2 * mm, 2.2 * mm, COMPR_ALCA_PX * 0.62 * mm, 12), mat());
      haste.position.y = COMPR_ALCA_PX * 0.31 * mm;
      const ponta = new THREE.Mesh(new THREE.ConeGeometry(8 * mm, COMPR_ALCA_PX * 0.38 * mm, 16), mat());
      ponta.position.y = COMPR_ALCA_PX * 0.81 * mm;
      const base = new THREE.Mesh(new THREE.SphereGeometry(4.5 * mm, 16, 12), mat());
      g.add(haste, ponta, base);
      g.position.copy(a.pos);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.dir);
      g.renderOrder = 30;
      g.traverse((x) => (x.renderOrder = 30));
      this.grupoAlcas.add(g);
    }
    this.precisaRender = true;
  }

  private pegarAlca(e: PointerEvent): boolean {
    if (!this.alcas.length || (e.pointerType === "mouse" && e.button !== 0)) return false;
    const r = this.renderer.domElement.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const mm = 1 / this.camera.zoom;
    const tol = e.pointerType === "touch" ? 26 : 14;
    const alca = this.alcas.find((a) => {
      // da base à ponta da seta
      const t0 = this.paraTela(a.pos), t1 = this.paraTela(a.pos.clone().addScaledVector(a.dir, COMPR_ALCA_PX * mm));
      const dx = t1.x - t0.x, dy = t1.y - t0.y, l2 = dx * dx + dy * dy;
      const k = l2 ? Math.max(0, Math.min(1, ((mx - t0.x) * dx + (my - t0.y) * dy) / l2)) : 0;
      return Math.hypot(t0.x + dx * k - mx, t0.y + dy * k - my) < tol;
    });
    if (!alca) return false;
    // direção da seta na tela: pixels por mm ao longo dela
    const t0 = this.paraTela(alca.pos), t1 = this.paraTela(alca.pos.clone().add(alca.dir));
    const sx = t1.x - t0.x, sy = t1.y - t0.y, s2 = sx * sx + sy * sy;
    if (s2 < 1e-6) return false; // seta apontando para a tela: não dá para arrastar
    const x0 = e.clientX, y0 = e.clientY;
    const el = this.renderer.domElement;
    el.setPointerCapture(e.pointerId);
    const delta = (ev: PointerEvent) => ((ev.clientX - x0) * sx + (ev.clientY - y0) * sy) / s2;
    const mover = (ev: PointerEvent) => this.aoArrastarAlca?.(alca.id, delta(ev), false);
    const soltar = (ev: PointerEvent) => {
      el.removeEventListener("pointermove", mover);
      el.removeEventListener("pointerup", soltar);
      el.removeEventListener("pointercancel", soltar);
      this.aoArrastarAlca?.(alca.id, delta(ev), true);
    };
    el.addEventListener("pointermove", mover);
    el.addEventListener("pointerup", soltar);
    el.addEventListener("pointercancel", soltar);
    return true;
  }

  /**
   * Componentes de aeromodelo: malha própria, fora da peça (não entra em massa nem exportação). Os mesmos de antes, só
   * noutro lugar, trocam a matriz; nada é refeito nem reenviado à GPU.
   */
  mostrarComponentes(itens: readonly NaVista[]) {
    const antes = this.corposDosComponentes();
    if (antes.length !== itens.length || itens.some((x, i) => { const u = antes[i].userData; return u.componente !== x.id || u.lado !== x.lado || u.malha !== x.malha; })) {
      this.limparGrupo(this.grupoComponentes);
      for (const { id, lado, malha } of itens) {
        const { geo, arestas } = this.geometriaDoComponente(malha);
        for (const m of [new THREE.Mesh(geo, malha.pecas.map((p) => this.matComponente(p.cor))), new THREE.LineSegments(arestas, this.matArestaComponente())]) {
          Object.assign(m.userData, { componente: id, lado, malha });
          m.matrixAutoUpdate = false;
          this.grupoComponentes.add(m);
        }
      }
    }
    // corpo e arestas de cada um, nesta ordem
    this.grupoComponentes.children.forEach((m, i) => {
      const { r, t } = itens[i >> 1].lugar;
      m.matrix.set(...r[0], t[0], ...r[1], t[1], ...r[2], t[2], 0, 0, 0, 1);
      m.updateMatrixWorld(true);
    });
    this.pintarArestasDosComponentes();
    this.cortarComponentes();
    this.precisaRender = true;
  }
  private corposDosComponentes = () => this.grupoComponentes.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh);

  private compEscolhidos: ReadonlySet<string> = new Set();
  private compComAviso: ReadonlySet<string> = new Set();
  /** Contorno do escolhido (azul, visto também através da peça) e dos que têm aviso (âmbar). */
  destacarComponentes(escolhidos: ReadonlySet<string>, comAviso: ReadonlySet<string>) {
    this.compEscolhidos = escolhidos;
    this.compComAviso = comAviso;
    this.pintarArestasDosComponentes();
    this.precisaRender = true;
  }
  private pintarArestasDosComponentes() {
    for (const o of this.grupoComponentes.children) {
      if (!(o instanceof THREE.LineSegments)) continue;
      const id = o.userData.componente as string, escolhido = this.compEscolhidos.has(id), aviso = this.compComAviso.has(id);
      o.material = escolhido ? this.matArestaEscolhida() : aviso ? this.matArestaAviso() : this.matArestaComponente();
      o.renderOrder = escolhido ? 3 : 0;
      o.visible = escolhido || aviso || this.estilo !== "sombreado";
    }
  }

  /**
   * Componente sob o ponteiro, se é ele que se vê ali. A peça opaca na frente o esconde; a translúcida, a oculta, a
   * cortada pela seção e a do estilo só arestas, não. Aresta ou vértice da peça bem embaixo do ponteiro (um terço da
   * tolerância) e na frente dele continuam ganhando: `null`. Com `so`, os outros componentes não contam.
   */
  picarComponente(clientX: number, clientY: number, tolPx = 0, so?: string): { id: string; lado: Lado } | null {
    const corpos = this.corposDosComponentes().filter((c) => so === undefined || c.userData.componente === so);
    if (!corpos.length) return null;
    const ray = this.raio(clientX, clientY), corte = this.secao, solido = this.solido();
    // onde o raio entra no lado que ficou à vista: dali para trás, a tampa do corte mostra quem está sendo atravessado
    const doCorte = corte && corte.distanceToPoint(ray.ray.origin) < 0 ? ray.ray.distanceToPlane(corte) : null;
    const cortado = (q: THREE.Vector3) => !!corte && corte.distanceToPoint(q) < 0;
    if (doCorte === null && cortado(ray.ray.origin)) return null;
    /** distância do que se vê do objeto, ou infinito; os dois lados contam, para saber se o raio começa dentro dele */
    const ver = (o: THREE.Mesh, conta: (h: THREE.Intersection) => boolean): number => {
      const mats = [o.material].flat() as THREE.Material[], lados = mats.map((m) => m.side);
      mats.forEach((m) => (m.side = THREE.DoubleSide));
      const h = ray.intersectObject(o, false).find((x) => conta(x) && !cortado(x.point));
      mats.forEach((m, i) => (m.side = lados[i]));
      if (!h) return Infinity;
      return doCorte !== null && h.face!.normal.clone().transformDirection(o.matrixWorld).dot(ray.ray.direction) > 0 ? doCorte : h.distance;
    };
    let melhor: THREE.Mesh | null = null, prof = Infinity;
    for (const c of corpos) {
      const d = ver(c, () => true);
      if (d < prof) { prof = d; melhor = c; }
    }
    if (!melhor) return null;
    // no corte, a tampa do componente vai por cima da tampa da peça: empate é dele
    if (solido && ver(solido, (h) => h.faceIndex == null || !this.modoTri?.[h.faceIndex]) < prof - 1e-6) return null;
    if (tolPx && this.entidadesSobCursor(clientX, clientY, tolPx / 3).some((e) => e.tipo !== "face" && e.prof < prof && !cortado(ray.ray.at(e.prof, new THREE.Vector3())) && !(e.tipo === "aresta" && this.arestaOculta?.[e.indice]))) return null;
    return { id: melhor.userData.componente as string, lado: melhor.userData.lado as Lado };
  }

  /** Centro da caixa do componente (o original, não o espelho); `null` = sem desenho. */
  centroDoComponente(id: string): Vec3 | null {
    const c = this.corposDosComponentes().find((m) => m.userData.componente === id && m.userData.lado === "original");
    return c ? (new THREE.Box3().setFromObject(c).getCenter(new THREE.Vector3()).toArray() as Vec3) : null;
  }

  /** Arraste: move os desenhos de `ids` (o espelho, com o Z ao contrário) sem refazer nada; `fim(false)` devolve ao lugar. */
  deslocarComponentes(ids: ReadonlySet<string>) {
    const itens = this.grupoComponentes.children.filter((m) => ids.has(m.userData.componente)).map((m) => ({ m, z: m.userData.lado === "espelho" ? -1 : 1, t: m.matrix.elements.slice(12, 15) }));
    const mover = (d: Vec3) => {
      for (const { m, z, t } of itens) {
        m.matrix.setPosition(t[0] + d[0], t[1] + d[1], t[2] + z * d[2]);
        m.updateMatrixWorld(true);
      }
      this.precisaRender = true;
    };
    return { mover, fim: (manter: boolean) => { if (!manter) mover([0, 0, 0]); } };
  }

  /** Montada uma vez por ficha: mover troca só a matriz. `limparGrupo` libera a GPU; a volta à cena reenvia. */
  private geometrias = new WeakMap<MalhaDoComponente, { geo: THREE.BufferGeometry; arestas: THREE.BufferGeometry }>();
  private geometriaDoComponente(malha: MalhaDoComponente) {
    let g = this.geometrias.get(malha);
    if (!g) {
      const base = new THREE.BufferGeometry();
      base.setAttribute("position", new THREE.BufferAttribute(malha.malha.pos, 3));
      base.setIndex(new THREE.BufferAttribute(malha.malha.tri, 1));
      const geo = base.toNonIndexed(); // canto vivo: cada triângulo com a sua normal
      geo.computeVertexNormals();
      malha.pecas.forEach((p, i) => geo.addGroup(p.inicio, p.total, i));
      // as peças são quase todas pretas: sem as arestas viram uma mancha
      this.geometrias.set(malha, (g = { geo, arestas: new THREE.EdgesGeometry(base, 45) }));
    }
    return g;
  }
  private matArestaComponente = () => this.materialFixo("compAresta", () => new THREE.LineBasicMaterial({ color: 0x8b97a5 }));
  private matArestaAviso = () => this.materialFixo("compAviso", () => new THREE.LineBasicMaterial({ color: COR_PREVIA }));
  private matArestaEscolhida = () => this.materialFixo("compEscolhido", () => new THREE.LineBasicMaterial({ color: COR_SELECAO, depthTest: false, transparent: true }));
  private matComponente = (cor: number) => this.materialFixo(`comp${cor}`, () => new THREE.MeshLambertMaterial({ color: cor }));

  /** Vista de seção: corta os componentes e tampa o corte deles, de uma cor só, por cima da tampa da peça. */
  private cortarComponentes() {
    const planos = this.secao ? [this.secao] : [], corpos = this.corposDosComponentes();
    for (const m of corpos) for (const mat of m.material as THREE.Material[]) mat.clippingPlanes = planos;
    for (const mat of [this.matArestaComponente(), this.matArestaAviso(), this.matArestaEscolhida()]) mat.clippingPlanes = planos;
    for (const o of [...this.grupoSecaoComponentes.children]) this.grupoSecaoComponentes.remove(o); // a geometria é do componente
    this.tampaComponentes?.geometry.dispose();
    this.tampaComponentes = null;
    if (!this.secao || !corpos.length) return;
    const contar = (chave: string, side: THREE.Side, op: THREE.StencilOp) => this.materialFixo(chave, () => new THREE.MeshBasicMaterial({
      depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, side, stencilFail: op, stencilZFail: op, stencilZPass: op,
    }));
    const lados = [contar("compTras", THREE.BackSide, THREE.IncrementWrapStencilOp), contar("compFrente", THREE.FrontSide, THREE.DecrementWrapStencilOp)];
    for (const c of corpos) for (const mat of lados) {
      const m = new THREE.Mesh(c.geometry, mat);
      m.matrixAutoUpdate = false;
      m.matrix = c.matrix; // a mesma: o corte acompanha o arraste
      m.renderOrder = 1.2;
      this.grupoSecaoComponentes.add(m);
    }
    const tam = this.raioCena * 8, tampa = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), this.matTampaComponentes);
    tampa.renderOrder = 1.3;
    this.secao.coplanarPoint(tampa.position);
    tampa.lookAt(tampa.position.clone().sub(this.secao.normal));
    tampa.onAfterRender = (r) => r.clearStencil();
    this.grupoSecaoComponentes.add((this.tampaComponentes = tampa));
  }
  private tampaComponentes: THREE.Mesh | null = null;
  private matTampaComponentes = new THREE.MeshBasicMaterial({
    color: 0x3f7fb5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, stencilWrite: true, stencilRef: 0,
    stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  });

  /** Caixa do que se enquadra: a peça e os componentes. */
  private caixaDaPeca() {
    const caixa = new THREE.Box3().setFromObject(this.grupoPeca);
    if (this.grupoComponentes.children.length) caixa.union(new THREE.Box3().setFromObject(this.grupoComponentes));
    return caixa;
  }

  /** Realça entidades selecionadas (azul forte) e a que está sob o cursor (azul claro). */
  /** Prévia do material que o recurso em edição tira (sólido translúcido vermelho). */
  mostrarPrevia(m: MalhaSimples | null | undefined) {
    this.limparGrupo(this.grupoPrevia);
    if (m) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.vertices, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normais, 3));
      geo.setIndex(new THREE.BufferAttribute(m.triangulos, 1));
      const corpo = new THREE.Mesh(geo, this.matPrevia());
      const geoA = new THREE.BufferGeometry();
      geoA.setAttribute("position", new THREE.BufferAttribute(m.arestas, 3));
      const arestas = new THREE.LineSegments(geoA, this.matPreviaArestas());
      this.grupoPrevia.add(corpo, arestas);
    }
    this.precisaRender = true;
  }

  /**
   * Materiais dos destaques, da prévia e das regiões: criados uma vez e reaproveitados. Descartar e
   * recriar a cada toque apagava o programa de shader e a GPU compilava de novo no quadro seguinte
   * (no tablet, 50–300 ms por programa a cada toque da seleção). O plano da seção vai junto em cada uso.
   */
  private materiaisFixos = new Map<string, THREE.Material>();
  private materialFixo<M extends THREE.Material>(chave: string, criar: () => M): M {
    let m = this.materiaisFixos.get(chave) as M | undefined;
    if (!m) {
      m = criar();
      m.userData.fixo = true;
      this.materiaisFixos.set(chave, m);
    }
    const planos = this.secao ? [this.secao] : [];
    if ((m.clippingPlanes?.length ?? 0) !== planos.length || m.clippingPlanes?.[0] !== planos[0]) m.clippingPlanes = planos;
    return m;
  }

  private matPrevia = () => this.materialFixo("previa", () => new THREE.MeshBasicMaterial({
    color: COR_REMOVIDO, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
  }));
  private matPreviaArestas = () => this.materialFixo("previaArestas", () => new THREE.LineBasicMaterial({ color: COR_REMOVIDO, transparent: true, opacity: 0.9, depthTest: false }));
  private matRegiao = () => this.materialFixo("regiao", () => new THREE.MeshBasicMaterial({
    color: COR_SELECAO, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  }));
  private matRegiaoArestas = () => this.materialFixo("regiaoArestas", () => new THREE.LineBasicMaterial({ color: COR_SELECAO, depthTest: false }));
  private matFace = (cor: number) => this.materialFixo(`face${cor}`, () => new THREE.MeshBasicMaterial({
    color: cor, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  private matAresta = (cor: number) => this.materialFixo(`aresta${cor}`, () => new LineMaterial({ color: cor, linewidth: 4, depthTest: false, transparent: true }));
  private matVertice = (cor: number) => this.materialFixo(`vertice${cor}`, () => new THREE.PointsMaterial({ color: cor, size: 12, sizeAttenuation: false, depthTest: false }));

  private aquecido = false;
  /**
   * Compila de antemão (em segundo plano, quando o navegador permite) os shaders dos destaques, da
   * prévia e das regiões: sem isso o 1º toque de seleção da sessão compilava 8 programas de uma vez
   * (≈ 1 s numa GPU de tablet). Chamado quando a primeira peça aparece.
   */
  aquecerShaders() {
    if (this.aquecido) return;
    this.aquecido = true;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    tri.setIndex([0, 1, 2]);
    const lin = new THREE.BufferGeometry();
    lin.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
    const lin2 = new LineSegmentsGeometry();
    lin2.setPositions([0, 0, 0, 1, 0, 0]);
    const pt = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]);
    const g = new THREE.Group();
    const { w, h } = this.tamanho();
    for (const cor of [COR_PREVIA, COR_RECURSO, COR_SELECAO, COR_REALCE]) {
      const ma = this.matAresta(cor);
      ma.resolution.set(w, h);
      g.add(new THREE.Mesh(tri, this.matFace(cor)), new LineSegments2(lin2, ma), new THREE.Points(pt, this.matVertice(cor)));
    }
    g.add(new THREE.Mesh(tri, this.matPrevia()), new THREE.LineSegments(lin, this.matPreviaArestas()), new THREE.Mesh(tri, this.matRegiao()), new THREE.LineSegments(lin, this.matRegiaoArestas()));
    const fim = () => {
      for (const x of [tri, lin, lin2, pt]) x.dispose();
    };
    try {
      this.renderer.compileAsync(g, this.camera, this.cena).then(fim, fim);
    } catch {
      fim();
    }
  }

  /** Tira os objetos do grupo e libera as geometrias; os materiais fixos ficam para o próximo uso. */
  private limparGrupo(g: THREE.Group) {
    for (const o of [...g.children]) {
      g.remove(o);
      (o as THREE.Mesh).geometry?.dispose();
      for (const mat of [(o as THREE.Mesh).material].flat() as (THREE.Material | undefined)[]) if (mat && !mat.userData.fixo) mat.dispose();
    }
  }

  /** Destaque de uma região (sólido azul translúcido por cima da peça), ex.: lista do Dividir. */
  mostrarRegiao(m: MalhaSimples | null) {
    this.limparGrupo(this.grupoRegiao);
    if (m) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(m.vertices, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(m.normais, 3));
      geo.setIndex(new THREE.BufferAttribute(m.triangulos, 1));
      const corpo = new THREE.Mesh(geo, this.matRegiao());
      const geoA = new THREE.BufferGeometry();
      geoA.setAttribute("position", new THREE.BufferAttribute(m.arestas, 3));
      const arestas = new THREE.LineSegments(geoA, this.matRegiaoArestas());
      arestas.renderOrder = 6;
      this.grupoRegiao.add(corpo, arestas);
    }
    this.precisaRender = true;
  }

  destacarEntidades(sel: Entidade[], realce: Entidade | Entidade[] | null = null, doRecurso: Entidade[] = [], previa: Entidade[] = []) {
    this.limparGrupo(this.grupoDestaque);
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    const itens = [
      ...previa.map((e) => ({ e, cor: COR_PREVIA })),
      ...doRecurso.map((e) => ({ e, cor: COR_RECURSO })),
      ...sel.map((e) => ({ e, cor: COR_SELECAO })),
      ...(Array.isArray(realce) ? realce : realce ? [realce] : []).map((e) => ({ e, cor: COR_REALCE })),
    ];
    const { w, h } = this.tamanho();
    for (const { e, cor } of itens) {
      if (e.tipo === "face" && solido) {
        const ini = this.faces[e.indice * 3], qtd = this.faces[e.indice * 3 + 1];
        const src = solido.geometry;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", src.getAttribute("position"));
        geo.setAttribute("normal", src.getAttribute("normal"));
        geo.setIndex(Array.from((src.getIndex()!.array as Uint32Array).subarray(ini, ini + qtd)));
        const m = new THREE.Mesh(geo, this.matFace(cor));
        this.grupoDestaque.add(m);
      } else if (e.tipo === "aresta") {
        const ini = this.gruposArestas[e.indice * 2], qtd = this.gruposArestas[e.indice * 2 + 1];
        const geo = new LineSegmentsGeometry();
        geo.setPositions(Array.from(this.posArestas.subarray(ini * 3, (ini + qtd) * 3)));
        const mat = this.matAresta(cor);
        mat.resolution.set(w, h);
        const l = new LineSegments2(geo, mat);
        l.renderOrder = 6;
        this.grupoDestaque.add(l);
      } else if (e.tipo === "vertice" && this.topologia) {
        const p = this.topologia.vertices[e.indice];
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p)]);
        const pt = new THREE.Points(geo, this.matVertice(cor));
        pt.renderOrder = 7;
        this.grupoDestaque.add(pt);
      }
    }
    this.precisaRender = true;
  }

  // ---------- planos e eixos criados pelo usuário ----------

  mostrarReferenciasExtras(refs: InfoReferencia[], visivel: (id: string) => boolean, destaque: string | null) {
    for (const o of [...this.grupoRefsExtras.children]) {
      this.grupoRefsExtras.remove(o);
      o.traverse((x) => {
        (x as THREE.Mesh).geometry?.dispose();
        ((x as THREE.Mesh).material as THREE.Material)?.dispose?.();
      });
    }
    for (const r of refs) {
      if (!visivel(r.id) && r.id !== destaque) continue;
      const ativo = r.id === destaque;
      const cor = ativo ? COR_DESTAQUE : COR_PLANO;
      if (r.tipo === "plano") {
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        const { origem, x, y, normal } = r.ref;
        g.matrix.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...normal)).setPosition(...origem);
        const L = r.tamanho;
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(L, L), new THREE.MeshBasicMaterial({
          color: cor, transparent: true, opacity: ativo ? 0.22 : 0.08, side: THREE.DoubleSide, depthWrite: false,
        }));
        const borda = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3((a * L) / 2, (b * L) / 2, 0))),
          new THREE.LineBasicMaterial({ color: cor }),
        );
        quad.userData.idRef = { tipo: "plano", id: r.id };
        g.add(quad, borda);
        this.grupoRefsExtras.add(g);
      } else if (r.tipo === "curva") {
        // curva 3D: traço contínuo e mais grosso que um eixo (tocável como referência)
        const g = new THREE.Group();
        for (const pl of r.linhas) {
          const l = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pl.map((p) => new THREE.Vector3(...p))),
            new THREE.LineBasicMaterial({ color: ativo ? COR_DESTAQUE : COR_CURVA }),
          );
          l.userData.idRef = { tipo: "curva", id: r.id };
          g.add(l);
        }
        this.grupoRefsExtras.add(g);
      } else if (r.tipo === "ponto") {
        // ponto de referência: marca em cruz (tocável onde um vértice é aceito)
        const pt = new THREE.Points(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...r.p)]),
          new THREE.PointsMaterial({ color: ativo ? COR_DESTAQUE : COR_CURVA, size: 9, sizeAttenuation: false, depthTest: false }),
        );
        pt.renderOrder = 7;
        pt.userData.idRef = { tipo: "ponto", id: r.id };
        this.grupoRefsExtras.add(pt);
      } else if (r.tipo === "sistema") {
        // sistema de coordenadas: tríade X (vermelho), Y (verde), Z (azul)
        const g = new THREE.Group();
        const o = new THREE.Vector3(...r.ref.origem);
        for (const [d, c] of [[r.ref.x, 0xd03a3a], [r.ref.y, 0x2f9e44], [r.ref.normal, 0x2f6fd1]] as [Vec3, number][]) {
          const l = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([o, o.clone().addScaledVector(new THREE.Vector3(...d), r.tamanho)]),
            new THREE.LineBasicMaterial({ color: ativo ? COR_DESTAQUE : c, depthTest: false }),
          );
          l.renderOrder = 7;
          g.add(l);
        }
        this.grupoRefsExtras.add(g);
      } else {
        const a = new THREE.Vector3(...r.origem).addScaledVector(new THREE.Vector3(...r.dir), -r.comprimento / 2);
        const b = new THREE.Vector3(...r.origem).addScaledVector(new THREE.Vector3(...r.dir), r.comprimento / 2);
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineDashedMaterial({ color: cor, dashSize: 4, gapSize: 2 }));
        l.computeLineDistances();
        l.userData.idRef = { tipo: "eixo", id: r.id };
        this.grupoRefsExtras.add(l);
      }
    }
    this.precisaRender = true;
  }

  // ---------- aparência, seção e análises ----------

  /**
   * Aparências: trechos de triângulos (índices em `triangulos`) pintados com a cor dada; o resto
   * fica com a cor da peça. Lista vazia = tudo na cor da peça.
   */
  definirCores(trechos: { ini: number; qtd: number; cor: number }[]) {
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    const attr = solido?.geometry.getAttribute("corFace") as THREE.BufferAttribute | undefined;
    const idx = solido?.geometry.index;
    if (!attr || !idx) return;
    const arr = attr.array as Float32Array;
    arr.fill(-1);
    const c = new THREE.Color();
    for (const t of trechos) {
      c.setHex(t.cor); // sRGB → linear, como a cor do material
      const fim = Math.min(idx.count, t.ini + t.qtd);
      for (let i = t.ini; i < fim; i++) {
        const v = idx.getX(i) * 3;
        arr[v] = c.r;
        arr[v + 1] = c.g;
        arr[v + 2] = c.b;
      }
    }
    attr.needsUpdate = true;
    this.precisaRender = true;
  }

  definirCorPeca(cor: number) {
    this.materialSolido.color.setHex(cor);
    this.precisaRender = true;
  }

  /** Vista de seção: corta a exibição pelo plano (normal aponta para o lado que some). */
  definirSecao(plano: { normal: Vec3; ponto: Vec3 } | null) {
    this.secao = plano
      ? new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...plano.normal).negate(), new THREE.Vector3(...plano.ponto))
      : null;
    this.aplicarSecao();
  }

  private aplicarSecao() {
    const planos = this.secao ? [this.secao] : [];
    this.materialSolido.clippingPlanes = planos;
    this.materialArestas.clippingPlanes = planos;
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    if (solido && solido.material !== this.materialSolido) (solido.material as THREE.Material).clippingPlanes = planos;
    this.cortarComponentes();
    for (const o of [...this.grupoSecao.children]) {
      this.grupoSecao.remove(o);
      (o as THREE.Mesh).geometry?.dispose();
      ((o as THREE.Mesh).material as THREE.Material)?.dispose();
    }
    if (this.secao && solido) {
      // tampa da seção pela técnica do stencil: conta faces de trás/frente cortadas
      const base = { depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, clippingPlanes: planos };
      const tras = new THREE.Mesh(solido.geometry, new THREE.MeshBasicMaterial({
        ...base, side: THREE.BackSide, stencilFail: THREE.IncrementWrapStencilOp, stencilZFail: THREE.IncrementWrapStencilOp, stencilZPass: THREE.IncrementWrapStencilOp,
      }));
      const frente = new THREE.Mesh(solido.geometry, new THREE.MeshBasicMaterial({
        ...base, side: THREE.FrontSide, stencilFail: THREE.DecrementWrapStencilOp, stencilZFail: THREE.DecrementWrapStencilOp, stencilZPass: THREE.DecrementWrapStencilOp,
      }));
      tras.renderOrder = frente.renderOrder = 1;
      const tam = this.raioCena * 8;
      const tampa = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), new THREE.MeshStandardMaterial({
        color: 0xe0a23a, metalness: 0.1, roughness: 0.7, stencilWrite: true, stencilRef: 0,
        stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
      }));
      tampa.renderOrder = 1.1;
      this.secao.coplanarPoint(tampa.position);
      tampa.lookAt(tampa.position.clone().sub(this.secao.normal));
      tampa.onAfterRender = (r) => r.clearStencil();
      this.grupoSecao.add(tras, frente, tampa);
    }
    this.precisaRender = true;
  }

  definirAnalise(a: Analise | null) {
    this.analise = a;
    this.aplicarAnalise();
  }

  private aplicarAnalise() {
    const solido = this.grupoPeca.getObjectByName("solido") as THREE.Mesh | undefined;
    this.infoAnalise = "";
    if (!solido) return;
    const mat = solido.material;
    if (!Array.isArray(mat) && mat !== this.materialSolido) mat.dispose();
    const a = this.analise;
    // corpos ocultos/transparentes ficam como estão quando não há análise
    if (!a && Array.isArray(mat)) {
      this.precisaRender = true;
      return;
    }
    solido.geometry.clearGroups();
    this.modoTri = null;
    solido.material = this.materialSolido;
    if (!a) {
      this.precisaRender = true;
      return;
    }
    const geo = solido.geometry;
    const comCores = (cores: Float32Array) => {
      geo.setAttribute("color", new THREE.BufferAttribute(cores, 3));
      solido.material = new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: this.secao ? [this.secao] : [] });
    };
    if (a.tipo === "inclinacao") {
      comCores(coresInclinacao(geo, new THREE.Vector3(...a.direcao), a.angulo));
      this.infoAnalise = `Verde: inclinação ≥ ${a.angulo}° · Vermelho: negativa · Amarelo: precisa de inclinação`;
    } else if (a.tipo === "curvatura") {
      const r = coresCurvatura(geo);
      comCores(r.cores);
      this.infoAnalise = r.maxima > 0 ? `Raio mínimo aprox.: ${(1 / r.maxima).toFixed(2)} mm (vermelho)` : "Sem faces curvas";
    } else if (a.tipo === "espessura") {
      const r = coresEspessura(solido, a.alvo);
      comCores(r.cores);
      this.infoAnalise = `Espessura mínima encontrada: ${Number.isFinite(r.minima) ? r.minima.toFixed(2) : "—"} mm (alvo ${a.alvo} mm)`;
    } else {
      solido.material = materialZebra(a.listras);
      this.infoAnalise = "Listras contínuas = faces tangentes/curvatura contínua";
    }
    this.precisaRender = true;
  }

  // ---------- câmera ----------

  /** Ajusta a câmera para a peça caber na tela. */
  enquadrar(animado = true) {
    const caixa = this.caixaDaPeca();
    if (this.grupoContexto.children.length) caixa.union(new THREE.Box3().setFromObject(this.grupoContexto));
    const centro = new THREE.Vector3();
    if (caixa.isEmpty()) {
      this.raioCena = 60;
    } else {
      caixa.getCenter(centro);
      this.raioCena = Math.max(caixa.getSize(new THREE.Vector3()).length() / 2, 5);
    }
    const dir = this.camera.position.clone().sub(this.controles.target).normalize();
    // escala real na vista 3D: não muda o zoom; centraliza o ponto tocado (ou o centro da peça)
    if (this.escalaTravada && this.giroLivreNaEscala) {
      const alvo = this.pontoTocado ?? centro;
      this.pontoTocado = null;
      this.moverCamera(alvo.clone(), alvo.clone().add(dir.multiplyScalar(this.distCam)), animado);
      return;
    }
    // a esfera da peça cabe no menor lado da tela (em retrato manda a largura)
    const { clientWidth: w, clientHeight: h } = this.container;
    const zoom = Math.min(w || 800, h || 600) / (2 * this.raioCena * 1.15);
    this.moverCamera(centro, centro.clone().add(dir.multiplyScalar(this.distCam)), animado, zoom);
  }

  /** Enquadra a caixa (mm, no plano do esboço) na vista; com escala real travada não mexe no zoom. */
  enquadrarCaixaDoPlano(ref: Referencial, x0: number, y0: number, x1: number, y1: number) {
    if (this.escalaTravada) return;
    const r = this.container.getBoundingClientRect();
    const cantos = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => this.planoParaTela(ref, x, y));
    const xs = cantos.map((c) => c.x), ys = cantos.map((c) => c.y);
    const mx = Math.max(24, (Math.max(...xs) - Math.min(...xs)) * 0.1), my = Math.max(24, (Math.max(...ys) - Math.min(...ys)) * 0.1);
    this.ampliarArea(r.left + Math.min(...xs) - mx, r.top + Math.min(...ys) - my, r.left + Math.max(...xs) + mx, r.top + Math.max(...ys) + my);
  }

  /** Zoom por área: o retângulo da tela (coordenadas do cliente) passa a ocupar a vista. */
  ampliarArea(x0: number, y0: number, x1: number, y1: number) {
    const r = this.container.getBoundingClientRect();
    const w = r.width, h = r.height;
    const rw = Math.abs(x1 - x0), rh = Math.abs(y1 - y0);
    if (rw < 4 || rh < 4 || !w || !h) return;
    // deslocamento do centro do retângulo ao centro da tela, em mm, nos eixos da câmera
    const dx = ((x0 + x1) / 2 - r.left - w / 2) / this.camera.zoom;
    const dy = -((y0 + y1) / 2 - r.top - h / 2) / this.camera.zoom;
    const direita = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const cima = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const d = direita.multiplyScalar(dx).add(cima.multiplyScalar(dy));
    const zoom = this.camera.zoom * Math.min(w / rw, h / rh);
    this.moverCamera(this.controles.target.clone().add(d), this.camera.position.clone().add(d), true, zoom);
  }

  definirVista(v: Vista, animado = true) {
    // escala real: a vista fica de frente para o plano do esboço (outra direção encurtaria o traço)
    if (this.escalaTravada && this.planoTravado) return this.olharPlano(this.planoTravado);
    const alvo = this.controles.target.clone();
    const dir = new THREE.Vector3(...DIRECOES_VISTA[v]).normalize();
    this.moverCamera(alvo, alvo.clone().add(dir.multiplyScalar(this.distCam)), animado);
  }

  /** Olha perpendicularmente a um plano de referência. */
  vistaNormalA(p: Plano) {
    this.definirVista(NORMAL_PLANO[p]);
  }

  private animacao: { de: [THREE.Vector3, THREE.Vector3, number]; para: [THREE.Vector3, THREE.Vector3, number]; t0: number } | null = null;

  /** Vistas anteriores (alvo, posição, zoom), a mais recente no fim; até 20. */
  private historicoVistas: [THREE.Vector3, THREE.Vector3, number][] = [];
  private guardarVista() {
    const atual: [THREE.Vector3, THREE.Vector3, number] = [this.controles.target.clone(), this.camera.position.clone(), this.camera.zoom];
    const ult = this.historicoVistas[this.historicoVistas.length - 1];
    if (ult && ult[0].distanceTo(atual[0]) < 1e-6 && ult[1].distanceTo(atual[1]) < 1e-6 && Math.abs(ult[2] - atual[2]) < 1e-9) return;
    this.historicoVistas.push(atual);
    if (this.historicoVistas.length > 20) this.historicoVistas.shift();
  }
  get temVistaAnterior() {
    return this.historicoVistas.length > 0;
  }
  /** Volta para a vista de antes do último giro, zoom ou troca de vista. */
  vistaAnterior() {
    const v = this.historicoVistas.pop();
    if (v) this.moverCamera(v[0], v[1], true, v[2], false);
  }

  private moverCamera(alvo: THREE.Vector3, posicao: THREE.Vector3, animado: boolean, zoom = this.camera.zoom, guardar = true) {
    if (guardar) this.guardarVista();
    if (this.escalaTravada) zoom = this.escalaTravada; // escala real 1:1: enquadrar só centraliza
    if (!animado) {
      this.controles.target.copy(alvo);
      this.camera.position.copy(posicao);
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
      this.controles.update();
      this.precisaRender = true;
      this.aoMudarCamera?.();
      this.ouvintesCamera.forEach((f) => f());
      return;
    }
    this.animacao = {
      de: [this.controles.target.clone(), this.camera.position.clone(), this.camera.zoom],
      para: [alvo, posicao, zoom],
      t0: performance.now(),
    };
  }

  private redimensionar() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    // frustum em pixels: o zoom (px/mm) não muda ao girar o tablet
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.updateProjectionMatrix();
    this.precisaRender = true;
  }

  private desenhar() {
    const { clientWidth: w, clientHeight: h } = this.container;
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.clear();
    this.renderer.render(this.cena, this.camera);
    if (this.capturas.length) {
      const fonte = this.renderer.domElement;
      const k = Math.min(1, 1280 / Math.max(1, fonte.width));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(fonte.width * k));
      c.height = Math.max(1, Math.round(fonte.height * k));
      const g = c.getContext("2d")!;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(fonte, 0, 0, c.width, c.height);
      const url = c.toDataURL("image/jpeg", 0.88);
      for (const f of this.capturas.splice(0)) f(url);
    }

    // tríade: mesma orientação da câmera principal, num quadrado no canto inferior esquerdo
    this.cameraTriade.position.set(0, 0, 6).applyQuaternion(this.camera.quaternion);
    this.cameraTriade.quaternion.copy(this.camera.quaternion);
    this.renderer.clearDepth();
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(0, 0, TAM_TRIADE, TAM_TRIADE);
    this.renderer.setViewport(0, 0, TAM_TRIADE, TAM_TRIADE);
    this.renderer.render(this.cenaTriade, this.cameraTriade);
    this.renderer.setScissorTest(false);
    this.aposDesenhar?.();
  }

  private loop = () => {
    requestAnimationFrame(this.loop);
    if (this.animacao) {
      const t = Math.min((performance.now() - this.animacao.t0) / 350, 1);
      const k = 1 - Math.pow(1 - t, 3);
      this.controles.target.lerpVectors(this.animacao.de[0], this.animacao.para[0], k);
      this.camera.position.lerpVectors(this.animacao.de[1], this.animacao.para[1], k);
      // zoom interpolado em escala logarítmica (aproximação uniforme)
      this.camera.zoom = this.animacao.de[2] * Math.pow(this.animacao.para[2] / this.animacao.de[2], k);
      this.camera.updateProjectionMatrix();
      this.aoMudarCamera?.();
      this.ouvintesCamera.forEach((f) => f());
      if (t >= 1) this.animacao = null;
      this.precisaRender = true;
    }
    if (this.controles.update()) this.precisaRender = true;
    // Só desenha quando algo mudou: economiza bateria no tablet
    if (this.precisaRender) {
      this.desenhar();
      this.precisaRender = false;
    }
  };
}

function texturaRotulo(texto: string, cor: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.font = "bold 44px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#" + cor.toString(16).padStart(6, "0");
  g.fillText(texto, 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
