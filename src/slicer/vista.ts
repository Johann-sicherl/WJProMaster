// WJSlicer3D: vista 3D da mesa com as peças (Three.js). Projeção ortográfica e tema claro, como no
// resto do WJProMaster; desenha só quando algo muda. Coordenadas de impressão (Z para cima) viram
// as da tela (Y para cima). Mouse: esquerdo ou meio giram, direito desloca, roda aproxima no cursor;
// toque: 1 dedo gira, 2 dedos aproximam e deslocam; tocar numa peça a escolhe.
// Prévia das camadas: os caminhos da camada coloridos por tipo, as peças cortadas na altura dela.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { cantosDaCaixa } from "./transformar";

const COR = 0x2f7fd0, COR_ESCOLHIDA = 0x1d5fa6, COR_FORA = 0xc9372c;
const COR_EIXO = { x: 0xd0382c, y: 0x1f9e5a, z: 0x2f6fe0 } as const;
/** raio (px) em que caneta ou mouse "pegam" uma alça: alvo de 48 px, acima dos 44 px do tablet */
const PEGA_PX = 24;

/** alça interativa da peça escolhida; `ponto` e `linha` em mm do mundo de impressão (Z para cima) */
interface Alca {
  tipo: "seta" | "anel" | "escala";
  eixo: "x" | "y" | "z" | "uni";
  id: number;
  c: [number, number, number];
  caixa: { w: number; d: number; h: number };
  ponto?: THREE.Vector3;
  linha?: THREE.Vector3[];
}

export class VistaMesa {
  private renderer: THREE.WebGLRenderer;
  private cena = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
  private controles: OrbitControls;
  /** grupo em coordenadas de impressão (Z para cima), girado para a tela */
  private mundo = new THREE.Group();
  private pecas = new THREE.Group();
  private mesa = new THREE.Group();
  private caminhos: THREE.LineSegments | null = null;
  /** pilha do suporte (todas as camadas) e o primeiro segmento de cada camada */
  private suporte: THREE.LineSegments | null = null;
  private supInicio: Uint32Array | null = null;
  private geos = new Map<number, THREE.BufferGeometry>();
  /** corte na altura da camada: os planos de corte ficam nas coordenadas do mundo (Y para cima) */
  private corte = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
  private raio = 120;
  private quadro = 0;
  /** toque numa peça (id) ou no vazio (null) */
  aoEscolher: (id: number | null) => void = () => {};
  /** modo pintura: caneta (ou botão esquerdo do mouse) pinta; o dedo continua girando e aproximando */
  pintando = false;
  /** raio do pincel (mm), mostrado como esfera sob a caneta quando `mostrarPincel` */
  raioPincel = 3;
  mostrarPincel = true;
  aoPintar: (a: { fase: "inicio" | "mover" | "fim"; id: number; tri: number; ponto: [number, number, number]; normal: [number, number, number] }) => void = () => {};
  /** cor (0–3) de cada triângulo por peça e as cores dos filamentos (r, g, b de 0 a 1) */
  private cores = new Map<number, Uint8Array>();
  private sujas = new Set<number>();
  private paleta: [number, number, number][] = [[0.55, 0.6, 0.65], [0.85, 0.23, 0.17], [0.18, 0.44, 0.82], [0.91, 0.73, 0.14]];
  private cursor: THREE.Mesh;
  // ---- ferramentas da mesa (T1) ----
  /** mover: caneta ou mouse arrastam a cópia na mesa; o dedo continua navegando */
  moverAtivo = false;
  /** girar: anel no pé da peça escolhida; arrastar o anel gira em torno de Z */
  girarAtivo = false;
  /** apoiar na face: o toque numa peça entrega o triângulo tocado em vez de só escolher a peça */
  faceAtiva = false;
  escolhida: number | null = null;
  /** escala: alças na caixa da peça escolhida (arrastar com caneta ou mouse) */
  escalaAtiva = false;
  /** escala por alça: os três eixos juntos (a alça do canto é sempre uniforme) */
  escalaUniforme = true;
  /** caixa do objeto escolhido (cantos marcados na mesa) */
  caixaAtiva = true;
  aoMoverCopia: (a: { id: number; copia: number; x: number; y: number }) => void = () => {};
  /** anel de um eixo arrastado: gira `graus` em torno do eixo (da mesa) */
  aoGirar: (a: { id: number; eixo: "x" | "y" | "z"; graus: number }) => void = () => {};
  aoEscalar: (a: { id: number; fx: number; fy: number; fz: number }) => void = () => {};
  /** texto curto durante o arraste (ângulo, escala) */
  aoDica: (texto: string | null) => void = () => {};
  aoApoiarFace: (a: { id: number; tri: number }) => void = () => {};
  aoMoverTorre: (a: { cx: number; cy: number }) => void = () => {};
  private mesaDim: [number, number] = [256, 256];
  private torre: { malha: THREE.Group; ocupa: number } | null = null;
  /** caixa, setas, anéis e alças da peça escolhida (coordenadas do mundo de impressão) */
  private gizmo = new THREE.Group();
  private alcas: Alca[] = [];
  /** objetos cujo tamanho é em pixels de tela (alças): reescalados a cada quadro */
  private marcasPx: THREE.Object3D[] = [];
  /** faces candidatas destacadas do "Apoiar na face" */
  private faces: { id: number; tris: Uint32Array }[] | null = null;
  private facesGrupo = new THREE.Group();

  constructor(private alvo: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setClearColor(0xf4f6f8);
    this.renderer.localClippingEnabled = true;
    alvo.append(this.renderer.domElement);
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.position.set(0.5, 1, 0.7);
    const contra = new THREE.DirectionalLight(0xffffff, 0.5);
    contra.position.set(-0.6, 0.3, -0.8);
    this.cena.add(sol, contra, new THREE.AmbientLight(0xffffff, 0.55));
    this.cursor = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthTest: false }));
    this.cursor.visible = false;
    this.cursor.renderOrder = 10;
    this.cena.add(this.cursor);
    this.mundo.rotation.x = -Math.PI / 2;
    this.mundo.add(this.mesa, this.pecas);
    this.cena.add(this.mundo);
    this.camera.position.set(220, 180, 260);
    this.controles = new OrbitControls(this.camera, this.renderer.domElement);
    this.controles.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
    this.controles.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controles.zoomToCursor = true;
    this.controles.addEventListener("change", () => this.desenhar());
    // toque/clique sem arrastar escolhe a peça
    const tela = this.renderer.domElement;
    let ini: [number, number] | null = null;
    tela.addEventListener("pointerdown", (e) => (ini = e.isPrimary ? [e.clientX, e.clientY] : null));
    tela.addEventListener("pointerup", (e) => {
      if (!ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 6) return;
      ini = null;
      const r = tela.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const hit = ray.intersectObjects(this.pecas.children, false)[0];
      if (this.faceAtiva && hit && hit.faceIndex != null) this.aoApoiarFace({ id: hit.object.userData.id as number, tri: hit.faceIndex });
      else this.aoEscolher(hit ? (hit.object.userData.id as number) : null);
    });
    this.mundo.add(this.gizmo, this.facesGrupo);
    this.ligarArraste(alvo);
    this.ligarPintura(alvo);
    new ResizeObserver(() => this.redimensionar()).observe(alvo);
    this.redimensionar();
  }

  /** Caneta e mouse pintam (antes de o OrbitControls ver o toque); dedo e botões do meio e direito seguem navegando. */
  private ligarPintura(alvo: HTMLElement) {
    let traco: number | null = null;
    let ultimoHover = 0;
    const tocar = (e: PointerEvent) => {
      const r = this.renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const hit = ray.intersectObjects(this.pecas.children, false)[0];
      if (!hit || hit.faceIndex == null || !hit.face) return null;
      const ponto = hit.object.worldToLocal(hit.point.clone());
      return { id: hit.object.userData.id as number, tri: hit.faceIndex, ponto: [ponto.x, ponto.y, ponto.z] as [number, number, number], normal: [hit.face.normal.x, hit.face.normal.y, hit.face.normal.z] as [number, number, number], mundo: hit.point };
    };
    const pinta = (e: PointerEvent, fase: "inicio" | "mover") => {
      const h = tocar(e);
      this.moverCursor(h?.mundo ?? null);
      if (h) this.aoPintar({ fase, id: h.id, tri: h.tri, ponto: h.ponto, normal: h.normal });
    };
    alvo.addEventListener("pointerdown", (e) => {
      if (!this.pintando || e.pointerType === "touch" || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.stopPropagation();
      e.preventDefault();
      traco = e.pointerId;
      try {
        alvo.setPointerCapture(e.pointerId);
      } catch {
        /* ponteiro sintético: segue sem captura */
      }
      pinta(e, "inicio");
    }, true);
    alvo.addEventListener("pointermove", (e) => {
      if (!this.pintando || e.pointerType === "touch") return;
      if (traco === e.pointerId) {
        e.stopPropagation();
        const lista = e.getCoalescedEvents?.() ?? [];
        const usar = lista.length > 1 ? lista.filter((_, k) => k % Math.ceil(lista.length / 6) === 0 || k === lista.length - 1) : [e];
        for (const q of usar) pinta(q, "mover");
      } else if (this.mostrarPincel && e.buttons === 0 && performance.now() - ultimoHover > 33) {
        ultimoHover = performance.now();
        this.moverCursor(tocar(e)?.mundo ?? null);
      }
    }, true);
    const fim = (e: PointerEvent) => {
      if (traco !== e.pointerId) return;
      e.stopPropagation();
      traco = null;
      this.aoPintar({ fase: "fim", id: 0, tri: 0, ponto: [0, 0, 0], normal: [0, 0, 1] });
    };
    alvo.addEventListener("pointerup", fim, true);
    alvo.addEventListener("pointercancel", fim, true);
    alvo.addEventListener("pointerleave", () => this.moverCursor(null), true);
  }

  /** Posição na tela (px da página) de um ponto em coordenadas de impressão (mm); serve ao roteiro de teste. */
  paraTela(x: number, y: number, z = 0): [number, number] {
    this.camera.updateMatrixWorld();
    const v = this.mundo.localToWorld(new THREE.Vector3(x, y, z)).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }

  /** Ponto da mesa (Z = 0, coordenadas de impressão) sob o ponteiro, ou null se o raio não toca o plano. */
  private pontoNaMesa(e: PointerEvent): THREE.Vector2 | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const alvo = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), alvo)) return null;
    const l = this.mundo.worldToLocal(alvo);
    return new THREE.Vector2(l.x, l.y);
  }

  /** Raio do ponteiro no mundo de impressão (coordenadas locais do grupo `mundo`). */
  private raioLocal(e: PointerEvent): THREE.Ray {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    this.mundo.updateMatrixWorld();
    return ray.ray.clone().applyMatrix4(this.mundo.matrixWorld.clone().invert());
  }

  /** Ângulo (graus) do ponteiro em torno do eixo que passa por `c`, medido no plano perpendicular a ele; null se a vista é de lado. */
  private anguloNoPlano(e: PointerEvent, c: THREE.Vector3, eixo: "x" | "y" | "z"): number | null {
    const ray = this.raioLocal(e);
    const n = new THREE.Vector3(eixo === "x" ? 1 : 0, eixo === "y" ? 1 : 0, eixo === "z" ? 1 : 0);
    if (Math.abs(ray.direction.dot(n)) < 0.05) return null;
    const pt = new THREE.Vector3();
    if (!ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, c), pt)) return null;
    const v = pt.sub(c);
    // base direita: z → (x, y), x → (y, z), y → (z, x)
    const [u, w] = eixo === "z" ? [v.x, v.y] : eixo === "x" ? [v.y, v.z] : [v.z, v.x];
    return (Math.atan2(w, u) * 180) / Math.PI;
  }

  /** Altura Z do ponteiro num plano vertical que passa por `p` e encara a câmera; null se a vista é de cima. */
  private alturaNoPonto(e: PointerEvent, p: THREE.Vector3): number | null {
    const ray = this.raioLocal(e);
    const n = new THREE.Vector3(ray.direction.x, ray.direction.y, 0);
    if (n.length() < 0.05) return null;
    const pt = new THREE.Vector3();
    if (!ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), p), pt)) return null;
    return pt.z;
  }

  /** Alça (seta, anel ou escala) do modo ativo mais perto do ponteiro, em até `PEGA_PX` pixels de tela. */
  private alcaNoPonto(e: PointerEvent): { alca: Alca; d: number } | null {
    const dist = (a: [number, number], b: [number, number], q: [number, number]) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
      return Math.hypot(q[0] - (a[0] + t * dx), q[1] - (a[1] + t * dy));
    };
    const q: [number, number] = [e.clientX, e.clientY];
    let melhor: { alca: Alca; d: number } | null = null, md = PEGA_PX;
    for (const a of this.alcas) {
      if ((a.tipo === "seta" && !this.moverAtivo) || (a.tipo === "anel" && !this.girarAtivo) || (a.tipo === "escala" && !this.escalaAtiva)) continue;
      let d = Infinity;
      if (a.ponto) {
        const t = this.paraTela(a.ponto.x, a.ponto.y, a.ponto.z);
        d = Math.hypot(t[0] - q[0], t[1] - q[1]);
      } else if (a.linha) {
        const t = a.linha.map((v) => this.paraTela(v.x, v.y, v.z));
        for (let i = 0; i + 1 < t.length; i++) d = Math.min(d, dist(t[i], t[i + 1], q));
      }
      if (d < md) {
        md = d;
        melhor = { alca: a, d };
      }
    }
    return melhor;
  }

  /** Copias (meshes) de uma peça na mesa. */
  private copiasDe(id: number): THREE.Mesh[] {
    return this.pecas.children.filter((c) => c.userData.id === id) as THREE.Mesh[];
  }

  /** Prévia do giro de `graus` em torno do eixo que passa pelo meio de cada cópia (só na tela; a peça muda ao soltar). */
  private previaGiro(id: number, eixo: "x" | "y" | "z", graus: number) {
    const ax = new THREE.Vector3(eixo === "x" ? 1 : 0, eixo === "y" ? 1 : 0, eixo === "z" ? 1 : 0);
    const rot = new THREE.Matrix4().makeRotationAxis(ax, (graus * Math.PI) / 180);
    for (const m of this.copiasDe(id)) {
      const bb = (m.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute("position") as THREE.BufferAttribute));
      const c = new THREE.Vector3(m.position.x, m.position.y, (bb.min.z + bb.max.z) / 2);
      const t = new THREE.Vector3(m.position.x, m.position.y, 0).sub(c).applyMatrix4(rot).add(c);
      m.matrixAutoUpdate = false;
      m.matrix.copy(rot).setPosition(t);
      m.matrixWorldNeedsUpdate = true;
    }
  }

  private limparPrevia(id: number) {
    for (const m of this.copiasDe(id)) {
      m.matrixAutoUpdate = true;
      m.scale.set(1, 1, 1);
      m.rotation.set(0, 0, 0);
      m.updateMatrix();
    }
  }

  /**
   * Arrastar na mesa (T1 + fila 1): a torre de purga, as setas de mover (um eixo), o corpo da peça (modo Mover), os
   * anéis de giro (X, Y e Z) e as alças de escala. Só caneta e botão esquerdo do mouse; o dedo e os outros botões
   * seguem navegando (OrbitControls). Durante o arraste a vista se move sozinha; o motor só é avisado ao soltar.
   */
  private ligarArraste(alvo: HTMLElement) {
    type Arraste =
      | { k: "peca"; id: number; copia: number; mesh: THREE.Mesh; dx: number; dy: number; x: number; y: number; eixo: "x" | "y" | null; id_ponteiro: number }
      | { k: "torre"; dx: number; dy: number; x: number; y: number; id_ponteiro: number }
      | { k: "anel"; id: number; eixo: "x" | "y" | "z"; centro: THREE.Vector3; a0: number; graus: number; id_ponteiro: number }
      | { k: "escala"; alca: Alca; fx: number; fy: number; fz: number; id_ponteiro: number };
    let a: Arraste | null = null;
    const copiaMesh = (id: number, copia: number) => this.copiasDe(id).find((m) => m.userData.copia === copia) ?? this.copiasDe(id)[0];
    alvo.addEventListener("pointerdown", (e) => {
      if (this.pintando || e.pointerType === "touch" || (e.pointerType === "mouse" && e.button !== 0)) return;
      const ray = this.raioCena(e), pt = this.pontoNaMesa(e);
      let novo: Arraste | null = null;
      const achada = this.alcaNoPonto(e);
      // seta: o corpo da peça vale mais, a não ser que o ponteiro esteja bem em cima da seta (assim o centro da peça segue arrastando o corpo)
      const noCorpo = !!ray.intersectObjects(this.pecas.children, false)[0];
      const alca = achada && !(achada.alca.tipo === "seta" && noCorpo && achada.d > 10) ? achada.alca : null;
      if (alca && alca.tipo === "anel") {
        const c = new THREE.Vector3(...alca.c);
        const a0 = this.anguloNoPlano(e, c, alca.eixo as "x" | "y" | "z");
        if (a0 !== null) novo = { k: "anel", id: alca.id, eixo: alca.eixo as "x" | "y" | "z", centro: c, a0, graus: 0, id_ponteiro: e.pointerId };
      } else if (alca && alca.tipo === "escala") novo = { k: "escala", alca, fx: 1, fy: 1, fz: 1, id_ponteiro: e.pointerId };
      else if (alca && alca.tipo === "seta" && pt) {
        const m = copiaMesh(alca.id, 0);
        if (m) novo = { k: "peca", id: alca.id, copia: 0, mesh: m, dx: pt.x - m.position.x, dy: pt.y - m.position.y, x: m.position.x, y: m.position.y, eixo: alca.eixo as "x" | "y", id_ponteiro: e.pointerId };
      } else if (pt && this.torre && ray.intersectObject(this.torre.malha, true)[0]) {
        novo = { k: "torre", dx: pt.x - this.torre.malha.position.x, dy: pt.y - this.torre.malha.position.y, x: this.torre.malha.position.x, y: this.torre.malha.position.y, id_ponteiro: e.pointerId };
      } else if (pt && this.moverAtivo) {
        const hit = ray.intersectObjects(this.pecas.children, false)[0];
        if (hit) {
          const m = hit.object as THREE.Mesh;
          novo = { k: "peca", id: m.userData.id as number, copia: m.userData.copia as number, mesh: m, dx: pt.x - m.position.x, dy: pt.y - m.position.y, x: m.position.x, y: m.position.y, eixo: null, id_ponteiro: e.pointerId };
          if (m.userData.id !== this.escolhida) this.aoEscolher(m.userData.id as number);
        }
      }
      if (!novo) return;
      a = novo;
      this.gizmo.visible = novo.k === "escala" || novo.k === "anel" ? false : this.gizmo.visible;
      e.stopPropagation();
      e.preventDefault();
      try {
        alvo.setPointerCapture(e.pointerId);
      } catch {
        /* ponteiro sintético: segue sem captura */
      }
    }, true);
    alvo.addEventListener("pointermove", (e) => {
      if (!a || a.id_ponteiro !== e.pointerId) return;
      e.stopPropagation();
      if (a.k === "anel") {
        const ang = this.anguloNoPlano(e, a.centro, a.eixo);
        if (ang === null) return;
        let g = Math.round(ang - a.a0);
        g = ((((g + 180) % 360) + 360) % 360) - 180;
        a.graus = g;
        this.previaGiro(a.id, a.eixo, g);
        this.aoDica(`Girar em ${a.eixo.toUpperCase()}: ${g}°`);
      } else if (a.k === "escala") {
        const al = a.alca, [cx, cy] = al.c, { w, d, h } = al.caixa;
        let r: number | null = null;
        if (al.eixo === "z") {
          const z = this.alturaNoPonto(e, al.ponto!);
          r = z === null ? null : z / h;
        } else {
          const pt = this.pontoNaMesa(e);
          if (pt) r = al.eixo === "x" ? (pt.x - cx) / (w / 2) : al.eixo === "y" ? (pt.y - cy) / (d / 2) : Math.hypot(pt.x - cx, pt.y - cy) / Math.hypot(w / 2, d / 2);
        }
        if (r === null || !Number.isFinite(r)) return;
        r = Math.max(0.01, Math.min(100, Math.round(r * 1000) / 1000));
        const uni = this.escalaUniforme || al.eixo === "uni";
        a.fx = uni || al.eixo === "x" ? r : 1;
        a.fy = uni || al.eixo === "y" ? r : 1;
        a.fz = uni || al.eixo === "z" ? r : 1;
        for (const m of this.copiasDe(al.id)) m.scale.set(a.fx, a.fy, a.fz);
        this.aoDica(`Escala ${Math.round(a.fx * 100)} × ${Math.round(a.fy * 100)} × ${Math.round(a.fz * 100)} % → ${(w * a.fx).toFixed(1)} × ${(d * a.fy).toFixed(1)} × ${(h * a.fz).toFixed(1)} mm`);
      } else {
        const pt = this.pontoNaMesa(e);
        if (!pt) return;
        if (a.k === "peca") {
          const bb = (a.mesh.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(a.mesh.geometry.getAttribute("position") as THREE.BufferAttribute));
          const w = bb.max.x - bb.min.x, d = bb.max.y - bb.min.y;
          const nx = a.eixo === "y" ? a.x : pt.x - a.dx, ny = a.eixo === "x" ? a.y : pt.y - a.dy;
          [a.x, a.y] = this.limitar(nx, ny, w, d);
          a.mesh.position.set(a.x, a.y, 0);
          this.gizmo.visible = false;
        } else if (a.k === "torre" && this.torre) {
          [a.x, a.y] = this.limitar(pt.x - a.dx, pt.y - a.dy, this.torre.ocupa, this.torre.ocupa);
          this.torre.malha.position.set(a.x, a.y, 0.2);
        }
      }
      this.desenhar();
    }, true);
    const fim = (e: PointerEvent) => {
      if (!a || a.id_ponteiro !== e.pointerId) return;
      e.stopPropagation();
      const f = a;
      a = null;
      this.aoDica(null);
      if (f.k === "peca") this.aoMoverCopia({ id: f.id, copia: f.copia, x: f.x, y: f.y });
      else if (f.k === "torre") this.aoMoverTorre({ cx: f.x, cy: f.y });
      else if (f.k === "anel") {
        this.limparPrevia(f.id);
        this.atualizarGizmo();
        if (f.graus !== 0) this.aoGirar({ id: f.id, eixo: f.eixo, graus: f.graus });
      } else {
        this.limparPrevia(f.alca.id);
        this.atualizarGizmo();
        if (Math.abs(f.fx - 1) > 1e-6 || Math.abs(f.fy - 1) > 1e-6 || Math.abs(f.fz - 1) > 1e-6) this.aoEscalar({ id: f.alca.id, fx: f.fx, fy: f.fy, fz: f.fz });
      }
    };
    alvo.addEventListener("pointerup", fim, true);
    alvo.addEventListener("pointercancel", fim, true);
  }

  /** Raio do ponteiro na cena (mundo da tela), para acertar peças e torre. */
  private raioCena(e: PointerEvent): THREE.Raycaster {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return ray;
  }

  /** Mantém a caixa `w × d` (centro x, y) dentro da mesa; maior que a mesa fica centrada naquele eixo. */
  private limitar(x: number, y: number, w: number, d: number): [number, number] {
    const lx = (this.mesaDim[0] - w) / 2, ly = (this.mesaDim[1] - d) / 2;
    return [lx < 0 ? 0 : Math.max(-lx, Math.min(lx, x)), ly < 0 ? 0 : Math.max(-ly, Math.min(ly, y))];
  }

  /**
   * Torre de purga na mesa: quadrado de `lado` mm girado `ang`°, centro (cx, cy); `ocupa` = lado da caixa que a
   * contém (limite do arraste). `auto` = ainda sem posição escolhida (fica mais clara). `null` esconde.
   */
  definirTorre(t: { cx: number; cy: number; lado: number; ocupa: number; ang: number; auto: boolean } | null) {
    if (this.torre) {
      this.torre.malha.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      this.mundo.remove(this.torre.malha);
      this.torre = null;
    }
    if (t) {
      const g = new THREE.Group();
      const cor = 0x8f6fd0;
      const placa = new THREE.Mesh(new THREE.PlaneGeometry(t.lado, t.lado), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: t.auto ? 0.18 : 0.4, depthTest: false, side: THREE.DoubleSide }));
      const h = t.lado / 2;
      const borda = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-h, -h, 0), new THREE.Vector3(h, -h, 0), new THREE.Vector3(h, h, 0), new THREE.Vector3(-h, h, 0)]), new THREE.LineBasicMaterial({ color: 0x5b3fb0, depthTest: false }));
      placa.renderOrder = borda.renderOrder = 5;
      placa.rotation.z = borda.rotation.z = (t.ang * Math.PI) / 180;
      g.add(placa, borda);
      g.position.set(t.cx, t.cy, 0.2);
      this.mundo.add(g);
      this.torre = { malha: g, ocupa: t.ocupa };
    }
    this.desenhar();
  }

  /** Faces candidatas do "Apoiar na face" (destacadas na peça `id`); `null` apaga. */
  definirFacesCandidatas(f: { id: number; tris: Uint32Array }[] | null) {
    this.faces = f && f.length ? f : null;
    this.atualizarGizmo();
  }

  private limparGrupo(g: THREE.Group) {
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (o !== g) {
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      }
    });
    g.clear();
  }

  /**
   * Caixa do objeto escolhido (cantos marcados), setas de mover, anéis de giro (X, Y, Z), alças de escala e faces
   * candidatas. Tudo na cópia 1 da peça (a caixa aparece em todas as cópias). Reconstruído a cada mudança de peça ou de modo.
   */
  atualizarGizmo() {
    this.limparGrupo(this.gizmo);
    this.limparGrupo(this.facesGrupo);
    this.alcas = [];
    this.marcasPx = [];
    this.gizmo.visible = true;
    const copias = this.copiasDe(this.escolhida ?? -1);
    const m = copias.find((c) => c.userData.copia === 0);
    if (!m) return this.desenhar();
    const mat = (cor: number, op = 1) => new THREE.MeshBasicMaterial({ color: cor, depthTest: false, transparent: true, opacity: op });
    const caixaDe = (c: THREE.Mesh) => {
      const bb = (c.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(c.geometry.getAttribute("position") as THREE.BufferAttribute));
      return { min: [bb.min.x + c.position.x, bb.min.y + c.position.y, bb.min.z], max: [bb.max.x + c.position.x, bb.max.y + c.position.y, bb.max.z] };
    };
    // caixa do objeto: cantos marcados em todas as cópias
    if (this.caixaAtiva) {
      for (const c of copias) {
        const cx = caixaDe(c);
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(cantosDaCaixa(cx.min, cx.max), 3));
        const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x14406e, depthTest: false }));
        l.renderOrder = 4;
        this.gizmo.add(l);
        // pé da caixa na mesa: o retângulo fino mostra onde a peça toca a mesa
        const pe = new THREE.BufferGeometry().setFromPoints([[cx.min[0], cx.min[1]], [cx.max[0], cx.min[1]], [cx.max[0], cx.max[1]], [cx.min[0], cx.max[1]]].map(([x, y]) => new THREE.Vector3(x, y, 0.15)));
        const lp = new THREE.LineLoop(pe, new THREE.LineBasicMaterial({ color: 0x5b8fd0, depthTest: false, transparent: true, opacity: 0.7 }));
        lp.renderOrder = 4;
        this.gizmo.add(lp);
      }
    }
    const b = caixaDe(m), w = b.max[0] - b.min[0], d = b.max[1] - b.min[1], h = b.max[2] - b.min[2];
    const c3: [number, number, number] = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, h / 2];
    const id = this.escolhida as number, caixa = { w, d, h };
    // girar: um anel por eixo, no meio da peça
    if (this.girarAtivo) {
      const R = Math.hypot(w, d, h) / 2 + 5;
      for (const eixo of ["x", "y", "z"] as const) {
        const torus = new THREE.Mesh(new THREE.TorusGeometry(R, Math.max(0.5, R * 0.012), 6, 96), mat(COR_EIXO[eixo], 0.85));
        if (eixo === "x") torus.rotation.y = Math.PI / 2;
        else if (eixo === "y") torus.rotation.x = Math.PI / 2;
        torus.position.set(...c3);
        torus.renderOrder = 6;
        this.gizmo.add(torus);
        const linha: THREE.Vector3[] = [];
        for (let k = 0; k <= 96; k++) {
          const t = (k / 96) * 2 * Math.PI, u = R * Math.cos(t), v = R * Math.sin(t);
          linha.push(new THREE.Vector3(c3[0] + (eixo === "z" ? u : eixo === "y" ? v : 0), c3[1] + (eixo === "z" ? v : eixo === "x" ? u : 0), c3[2] + (eixo === "x" ? v : eixo === "y" ? u : 0)));
        }
        this.alcas.push({ tipo: "anel", eixo, id, c: c3, caixa, linha });
      }
    }
    // mover: setas X e Y saindo das faces da caixa (Z fica na mesa)
    if (this.moverAtivo) {
      const L = Math.max(24, Math.max(w, d) * 0.4);
      for (const eixo of ["x", "y"] as const) {
        const dir = new THREE.Vector3(eixo === "x" ? 1 : 0, eixo === "y" ? 1 : 0, 0);
        const ini = new THREE.Vector3(eixo === "x" ? b.max[0] + 8 : c3[0], eixo === "y" ? b.max[1] + 8 : c3[1], 0.3);
        const fim = ini.clone().addScaledVector(dir, L);
        const seta = new THREE.Group();
        const eixoQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const haste = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, L - 7, 10), mat(COR_EIXO[eixo]));
        haste.position.copy(ini).addScaledVector(dir, (L - 7) / 2);
        haste.quaternion.copy(eixoQ);
        const ponta = new THREE.Mesh(new THREE.ConeGeometry(3.4, 8, 14), mat(COR_EIXO[eixo]));
        ponta.position.copy(fim).addScaledVector(dir, -4);
        ponta.quaternion.copy(eixoQ);
        haste.renderOrder = ponta.renderOrder = 6;
        seta.add(haste, ponta);
        this.gizmo.add(seta);
        this.alcas.push({ tipo: "seta", eixo, id, c: c3, caixa, linha: [ini, fim] });
      }
    }
    // escala: alças no meio das faces +X, +Y, +Z e no canto (uniforme)
    if (this.escalaAtiva) {
      const pontos: [Alca["eixo"], THREE.Vector3, number][] = [
        ["x", new THREE.Vector3(b.max[0], c3[1], 0.3), COR_EIXO.x],
        ["y", new THREE.Vector3(c3[0], b.max[1], 0.3), COR_EIXO.y],
        ["z", new THREE.Vector3(c3[0], c3[1], h), COR_EIXO.z],
        ["uni", new THREE.Vector3(b.max[0], b.max[1], 0.3), 0xe08a2e],
      ];
      for (const [eixo, ponto, cor] of pontos) {
        const alca = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 14), mat(cor));
        alca.position.copy(ponto);
        alca.renderOrder = 7;
        this.gizmo.add(alca);
        this.marcasPx.push(alca);
        this.alcas.push({ tipo: "escala", eixo, id, c: c3, caixa, ponto });
      }
    }
    // faces candidatas: triângulos coplanares em laranja sobre a peça
    if (this.faces) {
      const g0 = this.geos.get(this.faces[0].id);
      const p0 = g0?.getAttribute("position") as THREE.BufferAttribute | undefined;
      if (g0 && p0) {
        const tons = [0xf5a623, 0xf2c14e];
        this.faces.forEach((f, n) => {
          const arr = new Float32Array(f.tris.length * 9);
          f.tris.forEach((t, i) => arr.set((p0.array as Float32Array).subarray(t * 9, t * 9 + 9), i * 9));
          for (const c of this.copiasDe(f.id)) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
            const face = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: tons[n % 2], transparent: true, opacity: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
            face.position.copy(c.position);
            face.renderOrder = 3;
            this.facesGrupo.add(face);
          }
        });
      }
    }
    this.desenhar();
  }

  moverCursor(p: THREE.Vector3 | null) {
    const ver = !!p && this.pintando && this.mostrarPincel;
    this.cursor.visible = ver;
    if (p && ver) {
      this.cursor.position.copy(p);
      this.cursor.scale.setScalar(Math.max(0.2, this.raioPincel));
    }
    this.desenhar();
  }

  /** Cores dos filamentos ("#rrggbb"), na ordem das cores pintadas. */
  definirFilamentos(hex: string[]) {
    this.paleta = hex.map((h) => {
      const c = new THREE.Color(h);
      return [c.r, c.g, c.b] as [number, number, number];
    });
    for (const id of this.cores.keys()) this.sujas.add(id);
    this.desenhar();
  }

  /** Muda a pintura de uma peça (a malha já está na vista). */
  definirCores(id: number, cores: Uint8Array) {
    this.cores.set(id, cores);
    this.sujas.add(id);
    this.desenhar();
  }

  private recolorir(id: number) {
    const g = this.geos.get(id), c = this.cores.get(id);
    if (!g || !c) return;
    const a = g.getAttribute("color") as THREE.BufferAttribute;
    const d = a.array as Float32Array;
    for (let t = 0; t < c.length; t++) {
      const [r, gg, b] = this.paleta[c[t]] ?? this.paleta[0];
      for (let k = 0; k < 3; k++) {
        d[t * 9 + k * 3] = r;
        d[t * 9 + k * 3 + 1] = gg;
        d[t * 9 + k * 3 + 2] = b;
      }
    }
    a.needsUpdate = true;
  }

  /** Mesa da máquina (mm), centrada na origem, com grade de 10 mm e borda. */
  definirMesa(largura: number, profundidade: number) {
    this.mesaDim = [largura, profundidade];
    this.mesa.clear();
    const placa = new THREE.Mesh(new THREE.PlaneGeometry(largura, profundidade), new THREE.MeshStandardMaterial({ color: 0xdfe5eb, roughness: 0.9 }));
    placa.position.z = -0.05;
    const pontos: number[] = [];
    for (let x = -largura / 2; x <= largura / 2 + 1e-6; x += 10) pontos.push(x, -profundidade / 2, 0, x, profundidade / 2, 0);
    for (let y = -profundidade / 2; y <= profundidade / 2 + 1e-6; y += 10) pontos.push(-largura / 2, y, 0, largura / 2, y, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pontos, 3));
    const grade = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xb9c2cc }));
    const b = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-largura / 2, -profundidade / 2, 0), new THREE.Vector3(largura / 2, -profundidade / 2, 0),
      new THREE.Vector3(largura / 2, profundidade / 2, 0), new THREE.Vector3(-largura / 2, profundidade / 2, 0),
    ]);
    const borda = new THREE.LineLoop(b, new THREE.LineBasicMaterial({ color: 0x5e6b78 }));
    this.mesa.add(placa, grade, borda);
    this.raio = Math.hypot(largura, profundidade) / 2;
    this.redimensionar();
  }

  /** Malha de uma peça (coordenadas de impressão, centrada). */
  definirMalha(id: number, pos: Float32Array, tri: Uint32Array, cores: Uint8Array) {
    // sem índice: cada triângulo tem as suas cores (pintura) e o índice do triângulo tocado é o da lista
    const n = tri.length / 3, p = new Float32Array(n * 9);
    for (let t = 0; t < n; t++)
      for (let k = 0; k < 3; k++) {
        const v = tri[t * 3 + k] * 3;
        p[t * 9 + k * 3] = pos[v];
        p[t * 9 + k * 3 + 1] = pos[v + 1];
        p[t * 9 + k * 3 + 2] = pos[v + 2];
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 9), 3));
    g.computeVertexNormals();
    this.geos.get(id)?.dispose();
    this.geos.set(id, g);
    this.cores.set(id, cores);
    this.recolorir(id);
  }

  /**
   * Cópias na mesa: cada uma com a malha da peça, na posição dada. `escolhida` fica mais escura;
   * `fora` (ids) em vermelho (não cabe ou passa da borda).
   */
  definirPecas(lista: { id: number; posicoes: [number, number][] }[], escolhida: number | null, fora: Set<number>, coloridas: Set<number> = new Set()) {
    for (const m of this.pecas.children) ((m as THREE.Mesh).material as THREE.Material).dispose();
    this.pecas.clear();
    for (const id of [...this.geos.keys()]) if (!lista.some((p) => p.id === id)) {
      this.geos.get(id)!.dispose();
      this.geos.delete(id);
      this.cores.delete(id);
    }
    for (const p of lista) {
      const g = this.geos.get(p.id);
      if (!g) continue;
      const colorida = coloridas.has(p.id);
      // peça pintada mostra as cores dos filamentos; a vermelha (fora da mesa) e a escolhida só ganham um tom
      const cor = colorida ? (fora.has(p.id) ? 0xff9a90 : 0xffffff) : fora.has(p.id) ? COR_FORA : p.id === escolhida ? COR_ESCOLHIDA : COR;
      for (const [copia, [x, y]] of p.posicoes.entries()) {
        const mat = new THREE.MeshStandardMaterial({ color: cor, vertexColors: colorida, roughness: 0.55, metalness: 0.05, clippingPlanes: [this.corte] });
        if (colorida && p.id === escolhida) {
          mat.emissive.setHex(0x1d5fa6);
          mat.emissiveIntensity = 0.12;
        }
        const m = new THREE.Mesh(g, mat);
        m.position.set(x, y, 0);
        m.userData.id = p.id;
        m.userData.copia = copia;
        this.pecas.add(m);
      }
    }
    this.escolhida = escolhida;
    this.atualizarGizmo();
    this.desenhar();
  }

  /**
   * Prévia de uma camada: segmentos (x1, y1, x2, y2 …) na altura `z`, cor de cada parte; as peças
   * aparecem cortadas na camada e claras. `null` volta à vista normal.
   */
  mostrarCamada(c: { z: number; seg: Float32Array; parte: Uint8Array; cores: number[] } | null) {
    if (this.caminhos) {
      this.caminhos.geometry.dispose();
      (this.caminhos.material as THREE.Material).dispose();
      this.mundo.remove(this.caminhos);
      this.caminhos = null;
    }
    this.corte.constant = c ? c.z - 0.1 : 1e6;
    for (const m of this.pecas.children) {
      const mat = (m as THREE.Mesh).material as THREE.MeshStandardMaterial;
      mat.transparent = !!c;
      mat.opacity = c ? 0.35 : 1;
    }
    if (c) {
      const n = c.parte.length;
      const pos = new Float32Array(n * 6), cor = new Float32Array(n * 6);
      const tmp = new THREE.Color();
      for (let k = 0; k < n; k++) {
        pos.set([c.seg[k * 4], c.seg[k * 4 + 1], c.z, c.seg[k * 4 + 2], c.seg[k * 4 + 3], c.z], k * 6);
        tmp.setHex(c.cores[c.parte[k]] ?? 0x888888);
        cor.set([tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b], k * 6);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(cor, 3));
      this.caminhos = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
      this.mundo.add(this.caminhos);
    }
    this.desenhar();
  }

  /**
   * Pilha do suporte de todas as camadas (do último fatiamento). `null` tira. A pilha fica escondida
   * até `mostrarSuporte` dizer até qual camada desenhar.
   */
  definirSuporte(s: { pos: Float32Array; parte: Uint8Array; inicio: Uint32Array; cores: number[] } | null) {
    if (this.suporte) {
      this.suporte.geometry.dispose();
      (this.suporte.material as THREE.Material).dispose();
      this.mundo.remove(this.suporte);
      this.suporte = null;
      this.supInicio = null;
    }
    if (s && s.parte.length) {
      const n = s.parte.length, cor = new Float32Array(n * 6), tmp = new THREE.Color();
      for (let k = 0; k < n; k++) {
        tmp.setHex(s.cores[s.parte[k]] ?? 0x888888);
        cor.set([tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b], k * 6);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(s.pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(cor, 3));
      this.suporte = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }));
      this.suporte.visible = false;
      this.supInicio = s.inicio;
      this.mundo.add(this.suporte);
    }
    this.desenhar();
  }

  /** Mostra a pilha do suporte: `false` esconde; `null` todas as camadas; `i` as camadas abaixo de i (a camada i vem de `mostrarCamada`). */
  mostrarSuporte(ate: number | null | false) {
    if (!this.suporte || !this.supInicio) return;
    this.suporte.visible = ate !== false;
    const ini = this.supInicio, ult = ini.length - 1;
    const fim = ate === false || ate === null ? ini[ult] : ini[Math.max(0, Math.min(ult, ate))];
    this.suporte.geometry.setDrawRange(0, fim * 2);
    this.desenhar();
  }

  /** Vista isométrica de toda a mesa. */
  enquadrar() {
    this.controles.target.set(0, 0, 0);
    const d = this.raio * 2;
    this.camera.position.set(d * 0.7, d * 0.6, d * 0.9);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.controles.update();
    this.desenhar();
  }

  private redimensionar() {
    const w = Math.max(1, this.alvo.clientWidth), h = Math.max(1, this.alvo.clientHeight);
    this.renderer.setSize(w, h);
    const a = w / h, r = this.raio * 1.15;
    Object.assign(this.camera, a >= 1 ? { left: -r * a, right: r * a, top: r, bottom: -r } : { left: -r, right: r, top: r / a, bottom: -r / a });
    this.camera.updateProjectionMatrix();
    this.desenhar();
  }

  desenhar() {
    if (this.quadro) return;
    this.quadro = requestAnimationFrame(() => {
      this.quadro = 0;
      for (const id of this.sujas) this.recolorir(id);
      this.sujas.clear();
      if (this.marcasPx.length) {
        const mmPorPx = (this.camera.top - this.camera.bottom) / this.camera.zoom / Math.max(1, this.alvo.clientHeight);
        for (const o of this.marcasPx) o.scale.setScalar(mmPorPx);
      }
      this.renderer.render(this.cena, this.camera);
    });
  }
}
