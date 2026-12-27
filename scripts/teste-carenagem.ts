// Aeronave, fatia A6 (docs/funcional/aeronave.md §5, critério 4): carenagem entre asa e fuselagem. O kernel pode errar
// a união e o corte sem acusar: aqui o volume da união é comparado com outra conta, por retas paralelas à envergadura
// que atravessam a malha da carenagem e param na pele calculada da fuselagem, sem booleana.
import opencascade from "replicad-opencascadejs";
import { cast, getOC, makeBox, setOC, type Face, type Shape3D } from "replicad";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { dimensionar, entradasIniciais, type EntradasAssistente } from "../src/aeronave/assistente";
import { poseDaAsa } from "../src/aeronave/carenagem";
import { aplicarPose, desfazerPose, meiaLarguraEm, superficieFuselagem } from "../src/aeronave/fuselagem";
import type { ParteAsa } from "../src/aeronave/modelos";
import type { FeatureFuselagem, Pose } from "../src/aeronave/tipos";
import { solidoAsa } from "../src/kernel/asa";
import { volumeFino } from "../src/kernel/avaliar";
import { solidoCarenagem, tirarTrecho, type SolidoCarenagem } from "../src/kernel/carenagem";
import { solidoFuselagem } from "../src/kernel/fuselagem";
import { listarSolidos } from "../src/kernel/topologia";
import { novaFeature, type EstacaoAsa, type FeatureAsa, type ParamAsa, type Vec3 } from "../src/model";

// sem argumento, roda os quatro grupos ao mesmo tempo, cada um com o próprio kernel; "1" a "4" roda só aquele
const GRUPO = process.argv[2];
if (!GRUPO) {
  const t0 = performance.now(), codigos = await Promise.all(["1", "2", "3", "4"].map((g) => new Promise<number>((fim) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], g]);
    let texto = "";
    for (const q of [p.stdout, p.stderr]) q.on("data", (d) => { texto += d; });
    p.on("close", (c) => { console.log(texto.trim()); fim(c ?? 1); });
  })));
  const ruins = codigos.filter(Boolean).length;
  console.log(ruins ? `\n${ruins} grupo(s) com falha` : `\ntudo certo em ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(ruins ? 1 : 0);
}

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const oc = getOC() as any;

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
function recusa(nome: string, f: () => unknown, trecho: RegExp) {
  let m = "(não recusou)";
  try { f(); } catch (e) { m = (e as Error).message; }
  verdade(`recusa: ${nome}`, trecho.test(m), m);
}
const pose = (x: number, y: number, z = 0, giro = 0): Pose => ({ x, y, z, giro });
function asa(linhas: (Partial<EstacaoAsa> & { naca?: string })[], geral: Partial<ParamAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), ...geral }, base = f.estacoes[0];
  f.estacoes = [];
  linhas.forEach(({ naca = "2412", ...l }) => {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  });
  return f;
}
const fus = (canto = 0, x: Partial<FeatureFuselagem> = {}): FeatureFuselagem => ({
  id: "f1", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a1", pose: pose(0, 0), espelhar: false, modo: "secoes",
  secoes: [[0, 0, 0, 0], [60, 70, 60, 0], [200, 120, 100, 0], [450, 120, 100, 0], [650, 80, 60, 15], [800, 50, 36, 20], [900, 30, 16, 24]]
    .map(([a, altura, largura, centroY], i) => ({ id: i + 1, x: a, altura, largura, centroY, canto })), ...x,
} as FeatureFuselagem);
const med = (raio: number, cauda: number, automatica = false) => ({ raio, cauda, automatica });
const principal = (y: number, x: Partial<ParamAsa> = {}) => asa([{ corda: 150, posicao: 0 }, { corda: 100, posicao: 300, recuo: 30 }], { inteira: true, pose: pose(230, y), ...x });
const empena = (giro: number, x: Partial<ParamAsa> = {}) => asa([{ corda: 90, posicao: 0, naca: "0010" }, { corda: 60, posicao: 120, recuo: 30, naca: "0010" }], { inteira: false, pose: pose(780, 20, 0, giro), ...x });

const valido = (s: Shape3D) => new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid(s.wrapped) as boolean;
function operar(classe: "BRepAlgoAPI_Fuse" | "BRepAlgoAPI_Common", a: Shape3D[], b: Shape3D[]): Shape3D {
  const [A, B] = [a, b].map((l) => { const q = new oc.NCollection_List_TopoDS_Shape(); l.forEach((s) => q.Append(s.wrapped)); return q; });
  const mk = new oc[classe]();
  mk.SetArguments(A);
  mk.SetTools(B);
  mk.Build(new oc.Message_ProgressRange());
  return cast(mk.Shape()) as Shape3D;
}

/** Volume do sólido por retas paralelas à envergadura da asa; `fora` tira o que está dentro da fuselagem. `ateX`: só X local menor. */
function porRetas(s: Shape3D, daAsa: Pose, f: FeatureFuselagem | null, ateX = Infinity): number {
  const m = s.clone().mesh({ tolerance: 0.01, angularTolerance: 0.3 }), v: Vec3[] = [];
  for (let i = 0; i < m.vertices.length; i += 3) v.push(desfazerPose(daAsa, m.vertices.slice(i, i + 3) as Vec3));
  const h = 0.5, linhas = new Map<number, number[]>(), min = [0, 1].map((k) => v.reduce((a, p) => Math.min(a, p[k]), Infinity) - 0.137);
  for (let i = 0; i < m.triangles.length; i += 3) {
    const [a, b, c] = m.triangles.slice(i, i + 3).map((k) => v[k]), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-12) continue;
    const faixa = (k: 0 | 1) => [Math.ceil((Math.min(a[k], b[k], c[k]) - min[k]) / h), Math.floor((Math.max(a[k], b[k], c[k]) - min[k]) / h)];
    const [[i0, i1], [j0, j1]] = [faixa(0), faixa(1)];
    for (let p = i0; p <= i1; p++) for (let q = j0; q <= j1; q++) {
      const x = min[0] + p * h, y = min[1] + q * h;
      const r = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det, t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det;
      if (r < 0 || t < 0 || r + t > 1) continue;
      const k = p * 100000 + q;
      if (!linhas.has(k)) linhas.set(k, []);
      linhas.get(k)!.push(a[2] + r * (b[2] - a[2]) + t * (c[2] - a[2]));
    }
  }
  const pele = f && superficieFuselagem(f)!;
  const dentro = (x: number, y: number, z: number) => {
    const p = desfazerPose(f!.pose, aplicarPose(daAsa, [x, y, z])), w = meiaLarguraEm(pele!, p[0], p[1]);
    return w !== null && Math.abs(p[2]) < w;
  };
  let total = 0;
  for (const [k, zs] of linhas) {
    const x = min[0] + Math.floor(k / 100000) * h, y = min[1] + (k % 100000) * h;
    if (x > ateX) continue;
    zs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < zs.length; i += 2) {
      const [a, b] = [zs[i], zs[i + 1]];
      if (!pele) { total += b - a; continue; }
      // passos de até 4 mm, com a passagem pela pele achada por bisseção
      const n = Math.max(1, Math.ceil((b - a) / 4)), d = (b - a) / n;
      for (let j = 0; j < n; j++) {
        const [z0, z1] = [a + j * d, a + (j + 1) * d], [d0, d1] = [dentro(x, y, z0), dentro(x, y, z1)];
        if (!d0 && !d1) total += d;
        else if (d0 !== d1) {
          let [p, q] = d0 ? [z0, z1] : [z1, z0];
          for (let w = 0; w < 12; w++) { const c = (p + q) / 2; if (dentro(x, y, c)) p = c; else q = c; }
          total += Math.abs((d0 ? z1 : z0) - p);
        }
      }
    }
  }
  return total * h * h;
}

/**
 * Maior ângulo (°) entre as normais da carenagem e da asa na linha do encosto, tiradas das superfícies do kernel. As
 * duas têm o mesmo parâmetro ao longo do perfil; o da envergadura é achado na asa pelo Z local, e o ponto tem de bater.
 */
function tangencia(c: SolidoCarenagem, asas: { entidade: string; face: Face }[], daAsa: Pose): number {
  const p = new oc.gp_Pnt(0, 0, 0), du = new oc.gp_Vec(0, 0, 0), dv = new oc.gp_Vec(0, 0, 0);
  const abrir = (f: Face) => {
    const s = new oc.BRepAdaptor_Surface(f.wrapped, false), [u0, u1, v0, v1] = [s.FirstUParameter(), s.LastUParameter(), s.FirstVParameter(), s.LastVParameter()];
    return (a: number, b: number): { p: Vec3; n: Vec3 } => {
      s.D1(u0 + a * (u1 - u0), v0 + b * (v1 - v0), p, du, dv);
      const n = du.Crossed(dv), m = n.Magnitude();
      return { p: desfazerPose(daAsa, [p.X(), p.Y(), p.Z()]), n: desfazerPose({ ...daAsa, x: 0, y: 0, z: 0 }, [n.X() / m, n.Y() / m, n.Z() / m]) };
    };
  };
  let pior = 0;
  for (const [nome, lado] of [["cima", "extradorso"], ["baixo", "intradorso"]]) for (const f of c.faces.filter((q) => q.entidade.startsWith(nome))) {
    const minha = abrir(f.face), z = minha(0.5, 0).p[2];
    const dela = asas.filter((q) => q.entidade.startsWith(lado)).map((q) => abrir(q.face)).find((g) => (g(0.5, 0).p[2] - z) * (g(0.5, 1).p[2] - z) <= 0);
    if (!dela) return Infinity;
    let [a, b] = [0, 1];
    const sobe = dela(0.5, 1).p[2] > dela(0.5, 0).p[2];
    for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if ((dela(0.5, m).p[2] < z) === sobe) a = m; else b = m; }
    // o intradorso da asa pode andar da fuga para o ataque
    const contra = Math.abs(dela(0.1, a).p[0] - minha(0.1, 0).p[0]) > Math.abs(dela(0.9, a).p[0] - minha(0.1, 0).p[0]);
    for (let i = 1; i < 200; i++) {
      const x = minha(i / 200, 0), y = dela(contra ? 1 - i / 200 : i / 200, a);
      if (Math.hypot(...x.p.map((v, k) => v - y.p[k])) > 1e-4) return Infinity;
      pior = Math.max(pior, (Math.acos(Math.min(1, Math.abs(x.n.reduce((q, v, k) => q + v * y.n[k], 0)))) * 180) / Math.PI);
    }
  }
  return pior;
}

/** Volume pela malha: o do kernel erra até 0,02 % na face recortada da fuselagem, com a forma certa. */
function porMalha(s: Shape3D): number {
  const { vertices: v, triangles: t } = s.clone().mesh({ tolerance: 0.1, angularTolerance: 0.3 });
  let soma = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]];
    soma += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
  }
  return soma / 6;
}
/** A união tem de valer fuselagem + asas + o que a carenagem tem para fora da pele (pelas retas), a 3 % da carenagem. */
function conferirUniao(nome: string, u: Shape3D, F: Shape3D, resto: number, fora: number, ms: number) {
  const acrescimo = porMalha(u) - malhaDe(F) - resto, d = volumeFino(u) / (volumeFino(F) + resto + fora) - 1;
  verdade(`${nome}: união válida, um corpo, volume igual ao das retas`, valido(u) && listarSolidos(u).length === 1 && Math.abs(acrescimo / fora - 1) < 0.03 && Math.abs(d) < 5e-4,
    `${(100 * (acrescimo / fora - 1)).toFixed(2)} % da carenagem · integral do kernel ${(100 * d).toFixed(4)} % do total · ${ms.toFixed(0)} ms`);
}
const malhas = new Map<Shape3D, number>();
const malhaDe = (s: Shape3D) => malhas.get(s) ?? malhas.set(s, porMalha(s)).get(s)!;
const guardadas = new Map<string, Shape3D>();
const daFuselagem = (f: FeatureFuselagem) => {
  const k = JSON.stringify(f);
  if (!guardadas.has(k)) guardadas.set(k, solidoFuselagem(f).solidos[0]);
  return guardadas.get(k)!;
};
/** Prova completa de um caso: peças, tangência, união e corte. */
function provar(nome: string, asas: ParamAsa[], f: FeatureFuselagem, m: ReturnType<typeof med>, lados: number): Shape3D {
  const F = daFuselagem(f), t0 = performance.now();
  const cs = asas.map((a) => solidoCarenagem(m, a, f)), ms = performance.now() - t0;
  const pecas = cs.flatMap((c) => c.solidos), as = asas.map((a) => solidoAsa(a));
  verdade(`${nome}: ${lados} carenagem(ns), válida(s)`, pecas.length === lados && pecas.every((s) => valido(s) && listarSolidos(s).length === 1 && volumeFino(s) > 0), `${ms.toFixed(0)} ms ${cs.flatMap((c) => c.avisos).join(" ")}`);
  const angulo = Math.max(...cs.map((c, i) => tangencia(c, as[i].faces, poseDaAsa(asas[i]))));
  verdade(`${nome}: tangente à asa a menos de 1°`, angulo < 1, `${angulo.toFixed(4)}°`);
  const cortadas = as.map((a, i) => tirarTrecho(a.solido, a.faces, cs[i].trechos)), t1 = performance.now();
  const u = operar("BRepAlgoAPI_Fuse", [F], [...cortadas.map((a) => a.solido), ...pecas]), mu = performance.now() - t1;
  const fora = cs.reduce((s, c, i) => s + c.solidos.reduce((q, p) => q + porRetas(p, poseDaAsa(asas[i]), f), 0), 0);
  const resto = cortadas.reduce((q, a) => q + porMalha(a.solido), 0);
  conferirUniao(nome, u, F, resto, fora, mu);
  return u;
}

if (GRUPO === "1") {
// ---------- alturas: centro, ±25 % e ±40 % da altura da fuselagem ----------
for (const [k, y] of [["no centro", 0], ["a +25 %", 30], ["a −25 %", -30], ["a +40 %", 48], ["a −40 %", -48]] as const) {
  const a = principal(y), u = provar(`asa ${k}`, [a], fus(), med(12, 20), 2);
  if (y !== 0 && y !== 48) continue;
  // corte da união e da carenagem sozinha num X que passa pela asa
  const X = 300, M = 2000, meia = (s: Shape3D, x0: number, x1: number) => operar("BRepAlgoAPI_Common", [s], [makeBox([x0, -M, -M], [x1, M, M]) as Shape3D]);
  const [frente, tras] = [meia(u, -M, X), meia(u, X, M)], v = volumeFino(u);
  verdade(`asa ${k}: cortada em X = ${X}, as duas partes são válidas e somam o todo`, valido(frente) && valido(tras) && Math.abs((volumeFino(frente) + volumeFino(tras)) / v - 1) < 1e-4, `${((100 * volumeFino(frente)) / v).toFixed(1)} % + ${((100 * volumeFino(tras)) / v).toFixed(1)} %`);
  const c = solidoCarenagem(med(12, 20), a, fus()).solidos[0], q = volumeFino(meia(c, -M, X)), r = porRetas(c, a.pose!, null, X - 230);
  verdade(`asa ${k}: carenagem cortada, volume igual ao das retas`, Math.abs(q / r - 1) < 0.01, `${(100 * (q / r - 1)).toFixed(2)} %`);
}

}
if (GRUPO === "2") {
// ---------- caudas ----------
provar("deriva", [empena(90)], fus(), med(5, 10), 1);
provar("cauda em V", [empena(35), empena(145)], fus(), med(5, 10), 2);
provar("V invertido", [empena(-35), empena(-145)], fus(), med(5, 10), 2);
const horizontal = empena(0, { inteira: true });
provar("cruciforme", [horizontal, empena(90), empena(-90)], fus(), med(4, 8), 4);
{
  // T: a carenagem é a da deriva; o estabilizador cruza a deriva perto da ponta dela
  const f = fus(), deriva = empena(90), topo = asa([{ corda: 60, posicao: 0, naca: "0010" }, { corda: 45, posicao: 120, recuo: 10, naca: "0010" }], { inteira: true, pose: pose(812, 132) });
  const c = solidoCarenagem(med(5, 10), deriva, f), d = solidoAsa(deriva), t = solidoAsa(topo).solido, dc = tirarTrecho(d.solido, d.faces, c.trechos).solido;
  const F = daFuselagem(f), t0 = performance.now(), u = operar("BRepAlgoAPI_Fuse", [F], [dc, t, ...c.solidos]), ms = performance.now() - t0;
  verdade("cauda em T: tangente à deriva a menos de 1°", tangencia(c, d.faces, poseDaAsa(deriva)) < 1);
  conferirUniao("cauda em T", u, F, porMalha(dc) + porMalha(t) - porMalha(operar("BRepAlgoAPI_Common", [dc], [t])), porRetas(c.solidos[0], poseDaAsa(deriva), f), ms);
  recusa("estabilizador da cauda em T, que não toca a fuselagem", () => solidoCarenagem(med(5, 10), topo, f), /altura da fuselagem/);
}

}
if (GRUPO === "3") {
// ---------- outras formas ----------
provar("canto 100, asa a +25 %", [principal(30)], fus(100), med(12, 20), 2);
provar("fuselagem por revolução", [asa([{ corda: 90, posicao: 0 }, { corda: 60, posicao: 200 }], { inteira: true, pose: pose(120, 5) })], fus(0, { modo: "revolucao", perfil: perfilNaca("0015"), comprimento: 500, diametro: 80 }), med(6, 12), 2);
provar("quebra de planta dentro da carenagem, torção, incidência e fuga fechada", [asa(
  [{ corda: 160, posicao: 0, naca: "4415" }, { corda: 140, posicao: 58, recuo: 5, naca: "2412" }, { corda: 90, posicao: 300, recuo: 40, altura: 25, torcao: -3, naca: "0012" }],
  { inteira: true, incidencia: 3, fugaMinima: 0, pose: pose(230, -10) })], fus(40), med(12, 20), 2);

// ---------- nomes, medidas e cópias ----------
const nomes = (c: SolidoCarenagem) => c.faces.map((f) => f.entidade).sort().join(" ");
const UM = ["baixo", "cima", "dentro", "dentroBaixo", "dentroCima", "dentroFuga", "encosto", "fuga"];
const com = (...s: string[]) => s.flatMap((q) => UM.map((n) => n + q)).sort().join(" ");
const auto = solidoCarenagem(med(0, 0, true), principal(0), fus());
verdade("nomes estáveis: os mesmos em qualquer altura e tamanho", nomes(auto) === com("", "E") && nomes(solidoCarenagem(med(5, 30), principal(30), fus())) === com("", "E"));
verdade("toda face tem nome e é do sólido", auto.faces.length === auto.solidos.flatMap((s) => s.faces).length && auto.faces.every((f) => auto.solidos.some((s) => s.faces.some((q) => q.isSame(f.face)))));
verdade("+Z sem sufixo, −Z com E", auto.faces.every((f) => (f.face.center.z < 0) === f.entidade.endsWith("E")));
verdade("automática: 8 % da corda de raio e 15 % de cauda", Math.abs(auto.raio - 12) < 1e-9 && Math.abs(auto.cauda - 22.5) < 1e-9 && !auto.avisos.length);
const alta = solidoCarenagem(med(0, 0, true), principal(48), fus());
verdade("automática na asa alta: encolhe até caber, sem aviso", alta.raio < 12 && alta.raio > 2 && !alta.avisos.length, `raio ${alta.raio.toFixed(1)} mm`);
const [vertical, girada] = [empena(0, { vertical: true }), empena(90)].map((a) => solidoCarenagem(med(5, 10), a, fus()).solidos[0]);
verdade("opção vertical = giro de 90°", Math.abs(volumeFino(vertical) / volumeFino(girada) - 1) < 1e-6 && vertical.boundingBox.center.every((v, i) => Math.abs(v - girada.boundingBox.center[i]) < 1e-3));
const v = solidoCarenagem(med(5, 10), empena(35, { espelhar: true }), fus());
verdade("asa espelhada (cauda em V): a cópia sai do outro lado, com M no nome", nomes(v) === com("", "M") && v.solidos[0].boundingBox.center[2] * v.solidos[1].boundingBox.center[2] < 0 && Math.abs(volumeFino(v.solidos[1]) / volumeFino(v.solidos[0]) - 1) < 1e-6);
{
  const f = fus(0, { espelhar: true, pose: pose(0, 0, 90) }), a = asa([{ corda: 150, posicao: 0 }, { corda: 120, posicao: 300 }], { inteira: true, pose: pose(230, 0) });
  const c = solidoCarenagem(med(10, 15), a, f), s = solidoAsa(a), q = tirarTrecho(s.solido, s.faces, c.trechos);
  const u = operar("BRepAlgoAPI_Fuse", solidoFuselagem(f).solidos, [q.solido, ...c.solidos]);
  verdade("duas fuselagens: quatro carenagens e a asa em três pedaços", c.solidos.length === 4 && nomes(c) === com("", "E", "2", "E2") && listarSolidos(q.solido).length === 3 && valido(u) && listarSolidos(u).length === 1);
}
{
  const a = principal(0), c = solidoCarenagem(med(12, 20), a, fus()), s = solidoAsa(a), q = tirarTrecho(s.solido, s.faces, c.trechos);
  verdade("asa sem o trecho: as faces continuam com o nome", s.faces.every((f) => q.faces.some((g) => g.entidade === f.entidade)) && q.faces.every((g) => q.solido.faces.some((f) => f.isSame(g.face))));
}
const r = solidoCarenagem(med(20, 20), principal(48), fus());
verdade("raio que não cabe no topo: encolhe ali e avisa", r.avisos.some((a) => /encolheu até \d+ %/.test(a)), r.avisos.join(" "));

// ---------- recusas ----------
recusa("asa a +46 % da altura", () => solidoCarenagem(med(10, 20), principal(55), fus()), /não cabe na altura/);
recusa("asa acima da fuselagem", () => solidoCarenagem(med(10, 20), principal(90), fus()), /não cabe na altura/);
recusa("asa atrás da fuselagem", () => solidoCarenagem(med(10, 20), principal(20, { pose: pose(1000, 20) }), fus()), /fora do comprimento/);
recusa("fuga além da cauda", () => solidoCarenagem(med(5, 10), empena(0, { pose: pose(850, 22) }), fus()), /ponta da fuselagem/);
recusa("raiz longe da fuselagem", () => solidoCarenagem(med(10, 20), principal(0, { inteira: false, pose: pose(230, 0, 70) }), fus()), /não encosta/);
recusa("asa curta demais", () => solidoCarenagem(med(30, 20), asa([{ corda: 150, posicao: 0 }, { corda: 150, posicao: 70 }], { inteira: true, pose: pose(230, 0) }), fus()), /Diminua o raio/);
recusa("raio zero", () => solidoCarenagem(med(0, 20), principal(0), fus()), /raio precisa ser maior/);
recusa("fuselagem por extrusão", () => solidoCarenagem(med(10, 20), principal(0), fus(0, { modo: "extrusao" })), /extrusão/);
recusa("asa suave com três estações", () => solidoCarenagem(med(10, 20), asa([{ corda: 150, posicao: 0 }, { corda: 120, posicao: 150 }, { corda: 60, posicao: 300 }], { transicao: "suave", pose: pose(230, 0) }), fus()), /suave/);

}
if (GRUPO === "4") {
// ---------- estabilizador dos aeromodelos do assistente, numa fuselagem que acaba na fuga da cauda ----------
// era a de fábrica até 27/12/2026 e ainda pode ser desenhada à mão; `fabrica` é a de hoje, 0,25 corda além
const gerado = (o: Partial<EntradasAssistente>) => {
  const r = dimensionar({ ...entradasIniciais(), massa: 1.5, vEstol: 9, envergaduraMax: 1500, ...o }, { resumo: { clMax: { cl: 1.4, alfa: 14, noLimite: false } } });
  if (!r.ok) throw new Error(JSON.stringify(r.erros));
  const cauda = r.partes.filter((p) => p.tipo === "asa" && p.papel !== "asa") as ParteAsa[], fabrica = r.partes.find((p) => p.tipo === "fuselagem") as FeatureFuselagem;
  const fim = Math.round(100 * Math.max(...cauda.map((p) => p.pose!.x + p.estacoes[0].corda))) / 100 - fabrica.pose.x;
  const f = { ...fabrica, secoes: fabrica.secoes.map((s, i, l) => (i === l.length - 1 ? { ...s, x: fim } : s)) } as FeatureFuselagem;
  return { h: cauda.find((p) => p.papel === "estabilizador")!, f, fabrica };
};
const automatica = med(0, 0, true);
// o primeiro já saía, com raio de 1,9 mm; os outros três eram recusados
// a ponta fina do alongamento 12 (19 × 16 mm) só aceita 55 % do raio
for (const [nome, parte, o] of [
  ["1,5 kg", 1, {}], ["0,3 kg", 1, { massa: 0.3, vEstol: 6, envergaduraMax: 900 }], ["alongamento 12", 0.55, { alongamento: 12, envergaduraMax: 3000, vh: 0.6, incidencia: 3 }],
  ["20 kg", 1, { massa: 20, vEstol: 12, vCruzeiro: 25, envergaduraMax: 3500, perfilAsa: perfilNaca("4415") }],
] as [string, number, Partial<EntradasAssistente>][]) {
  const { h, f, fabrica } = gerado(o), c = solidoCarenagem(automatica, h, f), corda = h.estacoes[0].corda;
  provar(`estabilizador, ${nome}`, [h], f, automatica, 2);
  verdade(`estabilizador, ${nome}: raio de ${Math.round(100 * parte)} %, cauda curta, com aviso`, Math.abs(c.raio / (0.08 * parte * corda) - 1) < 1e-9 && c.cauda >= 0.3 && c.cauda < 0.02 * corda && c.avisos.length === 1 && /cauda de .* Alongue a fuselagem/.test(c.avisos[0]), c.avisos.join(" "));
  const d = solidoCarenagem(automatica, h, fabrica);
  const cheio = parte < 1 ? 0.75 : 1; // a ponta fina do alongamento 12 não aceita o tamanho cheio nem alongada
  verdade(`estabilizador, ${nome}, fuselagem de fábrica: ${100 * cheio} % do tamanho e sem aviso`, !d.avisos.length && Math.abs(d.raio / (0.08 * cheio * corda) - 1) < 1e-9 && Math.abs(d.cauda / (0.15 * cheio * corda) - 1) < 1e-9, `raio ${d.raio.toFixed(1)} mm, cauda ${d.cauda.toFixed(1)} mm; ${d.avisos.join(" ")}`);
}
const { h, f } = gerado({}), corda = h.estacoes[0].corda;
const longa = { ...f, secoes: f.secoes.map((s, i, l) => (i === l.length - 1 ? { ...s, x: s.x + 0.4 * corda } : s)) } as FeatureFuselagem, cheia = solidoCarenagem(automatica, h, longa);
verdade("fuselagem alongada, como o aviso manda: tamanho cheio e sem aviso", !cheia.avisos.length && Math.abs(cheia.cauda / (0.15 * corda) - 1) < 1e-9, `raio ${cheia.raio.toFixed(1)} mm, cauda ${cheia.cauda.toFixed(1)} mm`);
recusa("fuga a menos de 0,3 mm da ponta", () => solidoCarenagem(automatica, { ...h, pose: { ...h.pose!, x: h.pose!.x + 1.2 } }, f), /não há espaço atrás da asa.*Alongue a fuselagem/);

}
console.log(`grupo ${GRUPO}: ${falhas ? `${falhas} falha(s)` : "tudo certo"}`);
process.exit(falhas ? 1 : 0);
