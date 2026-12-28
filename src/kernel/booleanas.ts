// Booleanas de sólido que devolvem a memória e conferem o resultado. Mesma conta do .fuse/.cut/.intersect do replicad
// (mesmo builder, mesma simplificação), mas com Clear() antes do delete(): sem ele, cada operação fica presa no kernel
// para sempre (de 0,2 MB num corte simples a vários MB numa peça de muitas faces) e o coletor de lixo do JS não a recolhe.
// Usar estas em vez das do replicad; quem monta o próprio builder (Splitter, Section, Fuse com folga) solta por `soltar`.
//
// O kernel erra calado em três pontos (docs/global/afericao/frente-5.md §8), todos tratados aqui:
// 1. Simplificar estraga peça com esfera, toro ou cilindro/cone cruzado com outra face curva (volume errado, sólido inválido,
//    face sem borda que não sai na malha), e estraga também as ENTRADAS. `simplificar` ensaia numa cópia e só aceita se o
//    volume, a validade e as bordas baterem com o bruto; senão fica o bruto.
// 2. A interseção entre faces curvas às vezes se perde já no bruto (tangente à emenda; laço inteiro dentro da face):
//    `discordancia` compara o resultado com as entradas por raios e por volume, sem usar booleana. Reprovado: tenta de novo.
// 3. Uma operação perdida estraga as entradas da seguinte: nas de risco, o kernel trabalha sem mexer nelas.
// Sem saída, vira erro no recurso: nunca um volume errado sem aviso.
import { cast, getOC, isShape3D, makeCompound, makeVertex, type Edge, type Face, type Shape3D, type Vertex } from "replicad";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Apagavel = { delete(): void };
type Classe = "BRepAlgoAPI_Fuse" | "BRepAlgoAPI_Cut" | "BRepAlgoAPI_Common";
type OC = Record<string, any>;

/** Apaga o builder de uma booleana e o que veio com ele. Ler Shape(), Modified()… antes. */
export function soltar(builder: { Clear(): void; delete(): void }, ...outros: Apagavel[]) {
  try {
    builder.Clear();
  } finally {
    for (const x of [builder, ...outros]) x.delete();
  }
}

/** Usa e apaga na hora as faces ou arestas lidas: deixadas para o coletor do JS, elas picotam a memória do kernel. */
function lendo<T extends Apagavel, R>(l: T[], usar: (l: T[]) => R): R {
  try {
    return usar(l);
  } finally {
    for (const x of l) x.delete();
  }
}

// ---------- simplificação ----------
const ANGULO = 1e-3;

/** Vértices dos arcos que, juntos, fecham um círculo inteiro sobre uma mesma esfera (o caso 1). Quem recebe apaga. */
function verticesDeCalota(oc: OC, s: Shape3D): Apagavel[] {
  const circulos = new Map<string, { arcos: Edge[]; volta: number }>(), lidas: Edge[] = [];
  return lendo(s.faces, (faces) => {
    for (const f of faces) {
      if (f.geomType !== "SPHERE") continue;
      for (const e of f.edges) {
        lidas.push(e);
        if (e.geomType !== "CIRCLE") continue;
        const c = new oc.BRepAdaptor_Curve(e.wrapped), k = c.Circle(), p = k.Location(), eixo = k.Axis(), d = eixo.Direction();
        const n = [d.X(), d.Y(), d.Z()], s1 = n.find((x) => Math.abs(x) > 1e-6)! < 0 ? -1 : 1;
        const chave = [p.X(), p.Y(), p.Z(), k.Radius(), ...n.map((x) => x * s1)].map((x) => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join();
        const volta = Math.abs(c.LastParameter() - c.FirstParameter());
        for (const x of [d, eixo, p, k, c]) x.delete();
        const g = circulos.get(chave) ?? circulos.set(chave, { arcos: [], volta: 0 }).get(chave)!;
        if (g.arcos.some((x) => x.isSame(e))) continue;
        g.volta += volta;
        g.arcos.push(e);
      }
    }
    const T = oc.TopAbs_ShapeEnum, fora: Apagavel[] = [];
    for (const g of circulos.values()) {
      if (g.arcos.length < 2 || Math.abs(g.volta - 2 * Math.PI) > 1e-3) continue;
      for (const a of g.arcos) {
        const ex = new oc.TopExp_Explorer(a.wrapped, T.TopAbs_VERTEX, T.TopAbs_SHAPE);
        for (; ex.More(); ex.Next()) fora.push(ex.Current());
        ex.delete();
      }
    }
    for (const e of lidas) e.delete();
    return fora;
  });
}

function unificar(oc: OC, forma: any, manter: Apagavel[]): any {
  const u = new oc.ShapeUpgrade_UnifySameDomain(forma, true, true, false);
  try {
    u.SetAngularTolerance(ANGULO);
    u.SetLinearTolerance(1e-7);
    for (const v of manter) u.KeepShape(v);
    u.Build();
    return u.Shape();
  } finally {
    u.delete();
  }
}

/** Um analisador só por kernel: cada um apagado prende ~25 kB para sempre; carregar outra forma nele solta a anterior. */
let analisador: { oc: OC; an: any; ponto: Vertex } | null = null;
function valida(oc: OC, forma: any): boolean {
  let x = analisador?.oc === oc ? analisador : null;
  analisador = null; // só volta depois de dar certo: com erro do kernel no meio, o estado dele é incerto
  if (x) x.an.Init(forma, true);
  else x = { oc, an: new oc.BRepCheck_Analyzer(forma, true, false, false), ponto: makeVertex([0, 0, 0]) };
  const ok = x.an.IsValid(forma) as boolean;
  x.an.Init(x.ponto.wrapped, true); // não segura a peça
  analisador = x;
  return ok;
}

/** Cópia que não divide nada com o original (o que se faz nela não o altera), deslocada se pedido. */
function copiar(oc: OC, forma: any, d: number[] = [0, 0, 0]): any {
  const t = new oc.gp_Trsf(), v = new oc.gp_Vec(d[0], d[1], d[2]);
  t.SetTranslation(v);
  const mk = new oc.BRepBuilderAPI_Transform(forma, t, true, false);
  try {
    return mk.Shape();
  } finally {
    for (const x of [mk, v, t]) x.delete();
  }
}

const quantas = (l: Apagavel[]) => lendo(l, () => l.length);
const COMUNS = ["LINE", "CIRCLE", "ELLIPSE"];

/** Peça em que simplificar pode estragar: esfera, toro, ou cilindro/cone cruzado com outra face curva. */
function simplificacaoArriscada(s: Shape3D): boolean {
  return lendo(s.faces, (faces) => faces.some((f) => {
    const t = f.geomType;
    if (REDONDAS.includes(t)) return true;
    return ROLICAS.includes(t) && lendo(f.edges, (l) => l.some((e) => !COMUNS.includes(e.geomType)));
  }));
}

/** Volume com erro controlado (o comum erra até 0,03 % em esfera recortada, mais do que se quer comparar aqui). */
function volumeDe(oc: OC, forma: any): number {
  const g = new oc.GProp_GProps();
  try {
    oc.BRepGProp.VolumeProperties(forma, g, 1e-5, false, false);
    return g.Mass();
  } finally {
    g.delete();
  }
}

/** Resultado da booleana, simplificado se a simplificação não o estragar (null = vazio). Lê e solta tudo o que cria; o builder continua de quem chamou. */
export function simplificar(mk: any): Shape3D | null {
  const oc = getOC() as unknown as OC;
  const ler = (forma: any): Shape3D | null => {
    try {
      return forma.IsNull() ? null : (cast(forma) as unknown as Shape3D);
    } finally {
      forma.delete();
    }
  };
  const bruto = ler(mk.Shape());
  if (!bruto) return null;
  if (!simplificacaoArriscada(bruto)) {
    bruto.delete();
    mk.SimplifyResult(true, true, ANGULO);
    return ler(mk.Shape());
  }
  const calota = verticesDeCalota(oc, bruto), nf = quantas(bruto.faces), na = quantas(bruto.edges);
  let v0 = NaN;
  try {
    for (const manter of calota.length ? [[], calota] : [[]]) {
      const copia = manter.length ? null : copiar(oc, bruto.wrapped); // os vértices a manter são os do próprio bruto
      const ensaio = ler(unificar(oc, copia ?? bruto.wrapped, manter));
      copia?.delete();
      if (!ensaio) continue;
      if (quantas(ensaio.faces) === nf && quantas(ensaio.edges) === na) { // nada a juntar: nem precisa conferir
        ensaio.delete();
        return bruto;
      }
      if (Number.isNaN(v0)) v0 = volumeDe(oc, bruto.wrapped);
      // face sem borda (toro inteiro que perdeu a emenda): o volume está certo, mas não sai malha — some da tela e do STL
      const semBorda = lendo(ensaio.faces, (l) => l.some((f) => !quantas(f.edges)));
      if (!semBorda && valida(oc, ensaio.wrapped) && Math.abs(volumeDe(oc, ensaio.wrapped) - v0) <= 1e-4 * Math.abs(v0)) {
        bruto.delete();
        return ensaio;
      }
      ensaio.delete();
    }
    return bruto;
  } finally {
    for (const v of calota) v.delete();
  }
}

// ---------- conferência por raios ----------
type Caixa = [number, number, number, number, number, number];
type Curva = { tipo: string; caixa: Caixa; eixo: { d: number[]; p: number[] } | null };

function caixaDe(oc: OC, forma: any): Caixa | null {
  const b = new oc.Bnd_Box();
  try {
    oc.BRepBndLib.Add(forma, b, false);
    if (b.IsVoid()) return null;
    const p = b.CornerMin(), q = b.CornerMax();
    const r: Caixa = [p.X(), p.Y(), p.Z(), q.X(), q.Y(), q.Z()];
    p.delete();
    q.delete();
    return r;
  } finally {
    b.delete();
  }
}
const juntas = (a: Caixa, b: Caixa) => [0, 1, 2].every((i) => a[i] <= b[i + 3] && b[i] <= a[i + 3]);

const ROLICAS = ["CYLINDRE", "CONE"], REDONDAS = ["SPHERE", "TORUS"];

function circuloDaBorda(oc: OC, f: Face): any {
  return lendo(f.edges, (l) => {
    const e = l.find((x) => x.geomType === "CIRCLE");
    return e ? new oc.BRepAdaptor_Curve(e.wrapped) : null;
  });
}

function curvas(oc: OC, s: Shape3D, perto: Caixa): Curva[] {
  return lendo(s.faces, (faces) => curvasDe(oc, faces, perto));
}
function curvasDe(oc: OC, faces: Face[], perto: Caixa): Curva[] {
  const r: Curva[] = [];
  for (const f of faces) {
    const tipo = f.geomType;
    if (tipo === "PLANE") continue;
    const caixa = caixaDe(oc, f.wrapped);
    if (!caixa || !juntas(caixa, perto)) continue;
    let eixo: Curva["eixo"] = null;
    if (ROLICAS.includes(tipo)) {
      // o kernel exposto não tem Cone(): o eixo sai de um círculo da borda (sem círculo, fica null)
      const c = tipo === "CYLINDRE" ? new oc.BRepAdaptor_Surface(f.wrapped, false) : circuloDaBorda(oc, f);
      if (c) {
        const g = tipo === "CYLINDRE" ? c.Cylinder() : c.Circle(), a = g.Axis(), d = a.Direction(), p = a.Location();
        eixo = { d: [d.X(), d.Y(), d.Z()], p: [p.X(), p.Y(), p.Z()] };
        for (const x of [p, d, a, g, c]) x.delete();
      }
    }
    r.push({ tipo, caixa, eixo });
  }
  return r;
}

/** Região comum às duas caixas, quando há um par de faces curvas em que o kernel pode perder a interseção. */
function regiaoDeRisco(oc: OC, a: Shape3D, b: Shape3D): Caixa | null {
  const ca = caixaDe(oc, a.wrapped), cb = caixaDe(oc, b.wrapped);
  if (!ca || !cb || !juntas(ca, cb)) return null;
  const x = curvas(oc, b, ca);
  if (!x.length) return null;
  const y = curvas(oc, a, cb);
  const arriscado = (p: Curva, q: Curva) => {
    if (REDONDAS.includes(p.tipo) || REDONDAS.includes(q.tipo)) return true;
    if (!ROLICAS.includes(p.tipo) || !ROLICAS.includes(q.tipo)) return false; // superfície livre: não é o caso daqui
    if (!p.eixo || !q.eixo) return true;
    const [d, e] = [p.eixo.d, q.eixo.d], v = p.eixo.p.map((c, i) => c - q.eixo!.p[i]);
    if (Math.abs(d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) < 1 - 1e-9) return true;
    if (p.tipo === "CYLINDRE" && q.tipo === "CYLINDRE") return false; // paralelos: cortam-se em retas
    return Math.hypot(v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]) > 1e-6; // com cone, só o mesmo eixo é seguro
  };
  if (!x.some((p) => y.some((q) => juntas(p.caixa, q.caixa) && arriscado(p, q)))) return null;
  return [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.max(ca[i], cb[i]) : Math.min(ca[i], cb[i]))) as Caixa;
}

const LADO = 64;
/** Direção oblíqua dos raios e o plano deles: nenhuma parede comum de peça fica paralela ao raio. */
const W = [0.4243, 0.3017, 0.8538], U = [0.8956, -0.0207, -0.4377];
const BASE = (() => {
  const w = W.map((v) => v / Math.hypot(...W)), k = U[0] * w[0] + U[1] * w[1] + U[2] * w[2];
  const u0 = U.map((v, i) => v - k * w[i]), u = u0.map((v) => v / Math.hypot(...u0));
  return { u, w, v: [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]] };
})();

interface Grade { x0: number; y0: number; passo: number; nx: number; ny: number }

/** Cruzamentos de cada raio da grade com a malha: pares (altura, +1 entra / −1 sai). */
function atravessar(s: Shape3D | null, g: Grade, desvio: number): number[][] {
  const r: number[][] = Array.from({ length: g.nx * g.ny }, () => []);
  if (!s) return r;
  const oc = getOC() as unknown as OC, { u, v, w } = BASE;
  // só as faces que algum raio pode cruzar
  const todas = s.faces, faces = todas.filter((f) => {
    const c = caixaDe(oc, f.wrapped);
    if (!c) return false;
    const vai = (e: number[], x0: number, n: number) => {
      let meio = -x0, raio = desvio;
      for (let i = 0; i < 3; i++) {
        meio += (e[i] * (c[i] + c[i + 3])) / 2;
        raio += (Math.abs(e[i]) * (c[i + 3] - c[i])) / 2;
      }
      return meio + raio >= 0 && meio - raio <= n * g.passo;
    };
    return vai(u, g.x0, g.nx) && vai(v, g.y0, g.ny);
  });
  if (!faces.length) {
    for (const f of todas) f.delete();
    return r;
  }
  const junto = makeCompound(faces), forma = copiar(oc, junto.wrapped); // a malha não fica guardada na peça
  const c = cast(forma) as unknown as Shape3D;
  for (const x of [junto, forma, ...todas]) x.delete();
  const m = c.mesh({ tolerance: desvio, angularTolerance: 0.5 });
  oc.BRepTools.Clean(c.wrapped, true); // sem isto a malha fica presa no kernel (~70 kB por esfera), mesmo apagando a cópia
  c.delete();
  const P = m.vertices, T = m.triangles, n = P.length / 3;
  const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = P[3 * i], b = P[3 * i + 1], d = P[3 * i + 2];
    X[i] = (a * u[0] + b * u[1] + d * u[2] - g.x0) / g.passo;
    Y[i] = (a * v[0] + b * v[1] + d * v[2] - g.y0) / g.passo;
    Z[i] = a * w[0] + b * w[1] + d * w[2];
  }
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], d = T[t + 2];
    const y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[d]))), y1 = Math.min(g.ny - 1, Math.floor(Math.max(Y[a], Y[b], Y[d])));
    if (y0 > y1) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[d]))), x1 = Math.min(g.nx - 1, Math.floor(Math.max(X[a], X[b], X[d])));
    if (x0 > x1) continue;
    const area = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]);
    if (Math.abs(area) < 1e-14) continue;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const p = ((X[d] - X[b]) * (j - Y[b]) - (i - X[b]) * (Y[d] - Y[b])) / area, q = ((X[a] - X[d]) * (j - Y[d]) - (i - X[d]) * (Y[a] - Y[d])) / area, o = 1 - p - q;
      if (p < 0 || q < 0 || o < 0) continue;
      r[j * g.nx + i].push(p * Z[a] + q * Z[b] + o * Z[d], area > 0 ? -1 : 1);
    }
  }
  return r;
}

/**
 * O sólido `r` é mesmo a operação entre `a` e `b`? Sem booleana: em cada raio, o trecho dentro de `r` tem de ser o que se
 * tira dos trechos de `a` e de `b`. O que as malhas têm de imprecisão entra na tolerância; diferença do tamanho dela não
 * é acusada (é conferência contra interseção perdida, não medida fina).
 */
function discordancia(classe: Classe, a: Shape3D, b: Shape3D, r: Shape3D | null, regiao: Caixa): number {
  const cantos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [regiao[i & 1 ? 3 : 0], regiao[i & 2 ? 4 : 1], regiao[i & 4 ? 5 : 2]]);
  const proj = (e: number[]) => cantos.map((c) => c[0] * e[0] + c[1] * e[1] + c[2] * e[2]);
  const px = proj(BASE.u), py = proj(BASE.v);
  const x0 = Math.min(...px), y0 = Math.min(...py), lx = Math.max(...px) - x0, ly = Math.max(...py) - y0;
  const diag = Math.hypot(lx, ly), passo = Math.max(lx, ly) / LADO;
  if (!(passo > 1e-6)) return 0;
  // meio passo para dentro e fora de centro: raio não passa por vértice de malha simétrica
  const g: Grade = { x0: x0 + passo * 0.4871, y0: y0 + passo * 0.5113, passo, nx: Math.max(1, Math.floor(lx / passo)), ny: Math.max(1, Math.floor(ly / passo)) };
  const desvio = diag / 400;
  const [ra, rb, rr] = [a, b, r].map((s) => atravessar(s, g, desvio));
  let errado = 0, folga = 0, comum = 0, trocas = 0, sobreposto = false;
  for (let i = 0; i < ra.length; i++) {
    const ev: [number, number, number][] = [];
    [ra[i], rb[i], rr[i]].forEach((l, q) => { for (let k = 0; k < l.length; k += 2) ev.push([l[k], q, l[k + 1]]); });
    if (!ev.length) continue;
    const n = [0, 0, 0];
    for (const [, q, s] of ev) n[q] += s;
    if (n[0] || n[1] || n[2]) continue; // raio que passou na fresta entre dois triângulos
    ev.sort((p, q) => p[0] - q[0]);
    let antes = ev[0][0];
    for (const [z, q, s] of ev) {
      const A = n[0] > 0, B = n[1] > 0, certo = classe === "BRepAlgoAPI_Fuse" ? A || B : classe === "BRepAlgoAPI_Cut" ? A && !B : A && B;
      // dois corpos do resultado no mesmo lugar: a união não aconteceu
      if (certo !== n[2] > 0 || (n[2] > 1 && n[0] < 2 && n[1] < 2)) errado += z - antes;
      sobreposto ||= n[0] > 1 || n[1] > 1;
      if (A && B) comum += z - antes;
      n[q] += s;
      if ((n[0] > 0 && n[1] > 0) !== (A && B)) trocas++;
      antes = z;
    }
    folga += ev.length;
  }
  if (!folga) return 0;
  // a malha pode sair certa de uma forma errada (face sem o recorte): o volume do kernel tem de bater com o dos raios
  if (!sobreposto) {
    const oc = getOC() as unknown as OC, V = (s: Shape3D | null) => (s ? volumeDe(oc, s.wrapped) : 0);
    comum *= passo * passo;
    const va = classe === "BRepAlgoAPI_Common" ? 0 : V(a), vb = classe === "BRepAlgoAPI_Fuse" ? V(b) : 0;
    const certo = classe === "BRepAlgoAPI_Common" ? comum : va + vb - comum;
    // comum pequeno pega poucos raios: folga por troca de lado e por célula da grade
    const erro = Math.abs(V(r) - certo), aceito = 0.25 * comum + 1e-4 * (va + vb) + 4 * desvio * trocas * passo ** 2 + 8 * passo ** 3;
    if (erro > aceito) return Infinity;
  }
  return errado / (desvio * folga);
}
/** Medido em milhares de posições de esfera, toro, cilindro e cone: resultado certo até 0,15; errado, em geral, de 1,5 em diante. */
const LIMITE = 0.6;

// ---------- operação ----------
/**
 * Tentativas: girar a esfera inteira em volta do centro (a forma é a mesma, muda só onde fica a emenda); depois deslocar a
 * ferramenta `d` mm, com `folga` de tolerância de contato. O 1º deslocamento fica abaixo da tolerância do kernel (1e-7): o
 * que encosta continua encostando; nos outros, a tolerância cobre o vão.
 */
const TENTATIVAS: { giro?: boolean; d?: number[]; folga?: number }[] = [
  {}, { giro: true }, { d: [3e-8, 2e-8, -2.5e-8] }, { d: [3e-6, 2e-6, -2.5e-6], folga: 1e-5 }, { d: [3e-6, 2e-6, -2.5e-6] }, { d: [3e-5, 2e-5, -2.5e-5], folga: 1e-4 },
];

function resultado(mk: any, verbo: string): Shape3D {
  const r = simplificar(mk);
  if (!r || !isShape3D(r)) throw new Error(`Could not ${verbo} as a 3d shape`);
  return r;
}

/** Sem mexer nas entradas: o que uma tentativa perdida deixa nelas estraga a seguinte. */
function preservando(oc: OC, classe: Classe, a: Shape3D, b: Shape3D, verbo: string, folga = 0): Shape3D {
  const mk = new oc[classe](), listas = [a, b].map((x) => {
    const l = new oc.NCollection_List_TopoDS_Shape();
    l.Append(x.wrapped);
    return l;
  });
  try {
    mk.SetArguments(listas[0]);
    mk.SetTools(listas[1]);
    mk.SetNonDestructive(true);
    if (folga) mk.SetFuzzyValue(folga);
    mk.Build();
    return resultado(mk, verbo);
  } finally {
    soltar(mk, ...listas);
  }
}

const esferaInteira = (s: Shape3D) => lendo(s.faces, (l) => l.length === 1 && l[0].geomType === "SPHERE");

/** A esfera inteira com a emenda noutro lugar. */
function girada(oc: OC, s: Shape3D): Shape3D {
  const g = new oc.GProp_GProps();
  oc.BRepGProp.VolumeProperties(s.wrapped, g, false, false, false);
  const c = g.CentreOfMass(), copia = s.clone().rotate(37, [c.X(), c.Y(), c.Z()], [0.3, 0.5, 0.8]) as Shape3D;
  for (const x of [c, g]) x.delete();
  return copia;
}

function deslocada(oc: OC, s: Shape3D, d: number[]): Shape3D {
  const f = copiar(oc, s.wrapped, d), r = cast(f) as unknown as Shape3D;
  f.delete();
  return r;
}

function operar(classe: Classe, a: Shape3D, b: Shape3D, verbo: string): Shape3D {
  const oc = getOC() as unknown as OC, regiao = regiaoDeRisco(oc, a, b);
  if (!regiao) {
    const mk = new oc[classe](a.wrapped, b.wrapped); // o construtor já calcula; Build() de novo dobrava o tempo de toda booleana
    try {
      return resultado(mk, verbo);
    } finally {
      soltar(mk);
    }
  }
  let reserva: Shape3D | null = null; // certo nas contas, mas com topologia inválida: só se nada melhor sair
  for (const { giro, d, folga } of TENTATIVAS) {
    if (giro && !esferaInteira(a) && !esferaInteira(b)) continue;
    const x = giro && esferaInteira(a) ? girada(oc, a) : a, y = giro && esferaInteira(b) ? girada(oc, b) : d ? deslocada(oc, b, d) : b;
    try {
      const r = preservando(oc, classe, x, y, verbo, folga);
      const serve = discordancia(classe, a, b, r, regiao) <= LIMITE;
      if (serve && valida(oc, r.wrapped)) {
        reserva?.delete();
        return r;
      }
      if (serve && !reserva) reserva = r;
      else r.delete();
    } finally {
      if (x !== a) x.delete();
      if (y !== b) y.delete();
    }
  }
  if (reserva) return reserva;
  throw new Error("O kernel não conseguiu calcular a interseção destas faces curvas. A operação foi recusada porque o resultado sairia errado. Mude a posição ou a medida de um dos corpos.");
}

/** a ∪ b */
export const unirSolidos = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Fuse", a, b, "fuse");
/** a − b */
export const cortarSolido = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Cut", a, b, "cut");
/** a ∩ b */
export const comumSolidos = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Common", a, b, "intersect");
