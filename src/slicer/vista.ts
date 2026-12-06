// WJSlicer3D: vista 3D da mesa com as peças (Three.js). Projeção ortográfica e tema claro, como no
// resto do WJProMaster; desenha só quando algo muda. Coordenadas de impressão (Z para cima) viram
// as da tela (Y para cima). Mouse: esquerdo ou meio giram, direito desloca, roda aproxima no cursor;
// toque: 1 dedo gira, 2 dedos aproximam e deslocam; tocar numa peça a escolhe.
// Prévia das camadas: os caminhos da camada coloridos por tipo, as peças cortadas na altura dela.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const COR = 0x2f7fd0, COR_ESCOLHIDA = 0x1d5fa6, COR_FORA = 0xc9372c;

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
  aoMoverCopia: (a: { id: number; copia: number; x: number; y: number }) => void = () => {};
  aoGirarZ: (a: { id: number; graus: number }) => void = () => {};
  aoApoiarFace: (a: { id: number; tri: number }) => void = () => {};
  aoMoverTorre: (a: { cx: number; cy: number }) => void = () => {};
  private mesaDim: [number, number] = [256, 256];
  private torre: { malha: THREE.Group; ocupa: number } | null = null;
  private anel: THREE.Mesh | null = null;
  private gizmo = new THREE.Group();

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
    this.mundo.add(this.gizmo);
    this.gizmo.visible = false;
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

  /**
   * Arrastar na mesa (T1): a torre de purga (sempre que ela aparece), a cópia da peça (modo Mover) e o anel de giro
   * (modo Girar). Só caneta e botão esquerdo do mouse; o dedo e os outros botões seguem navegando (OrbitControls).
   * Durante o arraste a vista se move sozinha; o motor só é avisado ao soltar.
   */
  private ligarArraste(alvo: HTMLElement) {
    type Arraste =
      | { k: "peca"; id: number; copia: number; mesh: THREE.Mesh; dx: number; dy: number; x: number; y: number; id_ponteiro: number }
      | { k: "torre"; dx: number; dy: number; x: number; y: number; id_ponteiro: number }
      | { k: "anel"; id: number; centro: THREE.Vector2; a0: number; graus: number; id_ponteiro: number };
    let a: Arraste | null = null;
    const raio = (e: PointerEvent) => {
      const r = this.renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      return ray;
    };
    alvo.addEventListener("pointerdown", (e) => {
      if (this.pintando || e.pointerType === "touch" || (e.pointerType === "mouse" && e.button !== 0)) return;
      const ray = raio(e), pt = this.pontoNaMesa(e);
      if (!pt) return;
      let novo: Arraste | null = null;
      if (this.girarAtivo && this.anel && ray.intersectObject(this.anel, false)[0]) {
        const c = new THREE.Vector2(this.anel.position.x, this.anel.position.y);
        novo = { k: "anel", id: this.anel.userData.id as number, centro: c, a0: Math.atan2(pt.y - c.y, pt.x - c.x), graus: 0, id_ponteiro: e.pointerId };
      } else if (this.torre && ray.intersectObject(this.torre.malha, true)[0]) {
        novo = { k: "torre", dx: pt.x - this.torre.malha.position.x, dy: pt.y - this.torre.malha.position.y, x: this.torre.malha.position.x, y: this.torre.malha.position.y, id_ponteiro: e.pointerId };
      } else if (this.moverAtivo) {
        const hit = ray.intersectObjects(this.pecas.children, false)[0];
        if (hit) {
          const m = hit.object as THREE.Mesh;
          novo = { k: "peca", id: m.userData.id as number, copia: m.userData.copia as number, mesh: m, dx: pt.x - m.position.x, dy: pt.y - m.position.y, x: m.position.x, y: m.position.y, id_ponteiro: e.pointerId };
          if (m.userData.id !== this.escolhida) this.aoEscolher(m.userData.id as number);
        }
      }
      if (!novo) return;
      a = novo;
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
      const pt = this.pontoNaMesa(e);
      if (!pt) return;
      if (a.k === "peca") {
        const bb = (a.mesh.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(a.mesh.geometry.getAttribute("position") as THREE.BufferAttribute));
        const w = bb.max.x - bb.min.x, d = bb.max.y - bb.min.y;
        [a.x, a.y] = this.limitar(pt.x - a.dx, pt.y - a.dy, w, d);
        a.mesh.position.set(a.x, a.y, 0);
        this.gizmo.position.set(a.x, a.y, 0);
      } else if (a.k === "torre" && this.torre) {
        [a.x, a.y] = this.limitar(pt.x - a.dx, pt.y - a.dy, this.torre.ocupa, this.torre.ocupa);
        this.torre.malha.position.set(a.x, a.y, 0.2);
      } else if (a.k === "anel") {
        a.graus = Math.round((((Math.atan2(pt.y - a.centro.y, pt.x - a.centro.x) - a.a0) * 180) / Math.PI) % 360);
        if (a.graus > 180) a.graus -= 360;
        if (a.graus < -180) a.graus += 360;
        for (const m of this.pecas.children) if (m.userData.id === a.id) m.rotation.z = (a.graus * Math.PI) / 180;
      }
      this.desenhar();
    }, true);
    const fim = (e: PointerEvent) => {
      if (!a || a.id_ponteiro !== e.pointerId) return;
      e.stopPropagation();
      const f = a;
      a = null;
      if (f.k === "peca") this.aoMoverCopia({ id: f.id, copia: f.copia, x: f.x, y: f.y });
      else if (f.k === "torre") this.aoMoverTorre({ cx: f.x, cy: f.y });
      else {
        for (const m of this.pecas.children) if (m.userData.id === f.id) m.rotation.z = 0;
        this.desenhar();
        if (f.graus !== 0) this.aoGirarZ({ id: f.id, graus: f.graus });
      }
    };
    alvo.addEventListener("pointerup", fim, true);
    alvo.addEventListener("pointercancel", fim, true);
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

  /** Mostra o anel de giro e a cruz de mover na peça escolhida, conforme os modos ativos. */
  atualizarGizmo() {
    if (this.anel) {
      this.anel.geometry.dispose();
      (this.anel.material as THREE.Material).dispose();
      this.mundo.remove(this.anel);
      this.anel = null;
    }
    this.gizmo.clear();
    this.gizmo.visible = false;
    const m = this.pecas.children.find((c) => c.userData.id === this.escolhida && c.userData.copia === 0) as THREE.Mesh | undefined;
    if (!m) return this.desenhar();
    const bb = (m.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute("position") as THREE.BufferAttribute));
    const R = Math.hypot(bb.max.x - bb.min.x, bb.max.y - bb.min.y) / 2 + 6;
    if (this.girarAtivo) {
      this.anel = new THREE.Mesh(new THREE.TorusGeometry(R, 1.6, 8, 72), new THREE.MeshBasicMaterial({ color: 0xe08a2e, depthTest: false, transparent: true, opacity: 0.9 }));
      this.anel.position.set(m.position.x, m.position.y, 0.3);
      this.anel.userData.id = this.escolhida;
      this.anel.renderOrder = 6;
      this.mundo.add(this.anel);
    }
    if (this.moverAtivo) {
      const L = R + 14;
      for (const [dx, dy, cor] of [[1, 0, 0xd0382c], [0, 1, 0x1f9e5a]] as const) {
        const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.3), new THREE.Vector3(dx * L, dy * L, 0.3), new THREE.Vector3(dx * L - dx * 4 - dy * 2.5, dy * L - dy * 4 - dx * 2.5, 0.3), new THREE.Vector3(dx * L, dy * L, 0.3), new THREE.Vector3(dx * L - dx * 4 + dy * 2.5, dy * L - dy * 4 + dx * 2.5, 0.3)]);
        const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: cor, depthTest: false }));
        l.renderOrder = 6;
        this.gizmo.add(l);
      }
      this.gizmo.position.set(m.position.x, m.position.y, 0);
      this.gizmo.visible = true;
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
      this.renderer.render(this.cena, this.camera);
    });
  }
}
