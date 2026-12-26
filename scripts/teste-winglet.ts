// Teste do winglet (src/aeronave/winglet.ts, src/kernel/winglet.ts) em Node: critério 3 de docs/funcional/aeronave.md
// §5 (espessura perpendicular < 1 %, volume < 0,2 %, raio mínimo), os dois lados, nomes de faces que não mudam,
// recusas com motivo e a asa inteira quando a lâmina falha. Volume conferido pelo kernel e pela malha.
import opencascade from "replicad-opencascadejs";
import { importSTEP, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { montarAsa, paramAsaPadrao, usarPerfil, type AsaGuiada } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import type { FormaWinglet, Winglet } from "../src/aeronave/tipos";
import { CAMPOS_WINGLET, montarWinglet, polosUniformes } from "../src/aeronave/winglet";
import { solidoAsa, type SolidoAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { posicionar } from "../src/kernel/pose";
import { comWinglet } from "../src/kernel/winglet";
import type { ParamAsa } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
const t0 = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const rad = (g: number) => (g * Math.PI) / 180;

/** asa de 2 × 500 mm, 200 → 120, com o perfil dado; `perfis` guarda também o do winglet */
function asaDe(geral: Partial<ParamAsa> = {}, naca = "0012", nacaWinglet?: string): { p: ParamAsa; perfil: number } {
  const p = paramAsaPadrao();
  p.estacoes.forEach((_, i) => usarPerfil(p, i, perfilNaca(naca)));
  Object.assign(p, geral);
  let perfil = p.estacoes[1].perfil;
  if (nacaWinglet) {
    const { nome, extradorso, intradorso } = perfilNaca(nacaWinglet);
    perfil = 99;
    p.perfis = [...p.perfis, { id: perfil, nome, extradorso, intradorso }];
  }
  return { p, perfil };
}
const lamina = (perfil: number, w: Partial<Winglet> = {}): Winglet =>
  ({ forma: "inclinado", altura: 80, inclinacao: 90, raio: 25, enflechamento: 0, cordaPonta: 60, torcao: 0, perfil, ...w });

const malhas = new WeakMap<Shape3D, { volume: number; soltas: number }>();
/** volume e arestas soltas da malha de triângulos */
function daMalha(s: Shape3D) {
  const pronta = malhas.get(s);
  if (pronta) return pronta;
  const m = s.mesh({ tolerance: 0.03, angularTolerance: 0.5 }), P = m.vertices, T = m.triangles;
  const ids = new Map<string, number>(), id = (i: number) => {
    const k = [0, 1, 2].map((e) => Math.round(P[3 * i + e] * 1e4)).join();
    return ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1);
  };
  const arestas = new Map<string, number>();
  let v = 0;
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map((k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]]);
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    const t = [id(T[i]), id(T[i + 1]), id(T[i + 2])];
    if (new Set(t).size < 3) continue;
    t.forEach((x, k) => {
      const y = t[(k + 1) % 3], k2 = x < y ? `${x},${y}` : `${y},${x}`;
      arestas.set(k2, (arestas.get(k2) ?? 0) + (x < y ? 1 : -1));
    });
  }
  const r = { volume: v, soltas: [...arestas.values()].filter((n) => n !== 0).length };
  malhas.set(s, r);
  return r;
}

/** Sólido certo: sem aviso, válido, um corpo, volume e nomes cobrindo todas as faces. */
function conferir(nome: string, asa: SolidoAsa, p: ParamAsa, w: Winglet, guiada?: AsaGuiada, malha = false): SolidoAsa {
  const t = performance.now(), r = comWinglet(asa, p, w, guiada), dt = performance.now() - t;
  const novos = r.avisos.filter((a) => !asa.avisos.includes(a));
  if (novos.length) return verdade(nome, false, novos.join(" | ")), r;
  const v0 = volumeFino(asa.solido), teorico = montarWinglet(p, w, guiada).laminas[0].volume * (p.inteira ? 2 : 1);
  const dv = 100 * ((volumeFino(r.solido) - v0) / teorico - 1), fs = r.solido.faces;
  const nomes = new Set(r.faces.map((f) => f.entidade));
  // na asa suave as faces da própria Asa já vêm soltas do sólido (união das metades)
  const soltas = asa.faces.filter((f) => !asa.solido.faces.some((x) => x.isSame(f.face)));
  const cobertas = r.faces.every((f) => soltas.includes(f) || fs.some((x) => x.isSame(f.face))) && r.faces.length === fs.length && nomes.size === fs.length;
  let ok = Math.abs(dv) < 0.2 && verificar(r.solido).valida && r.solido.solids.length === 1 && cobertas, extra = "";
  if (malha) {
    const tm = performance.now(), a = daMalha(asa.solido), b = daMalha(r.solido), dm = 100 * ((b.volume - a.volume) / teorico - 1);
    ok &&= Math.abs(dm) < 0.2 && b.soltas === 0;
    extra = `, malha ${dm.toFixed(3)} %, ${b.soltas} arestas soltas em ${(performance.now() - tm).toFixed(0)} ms`;
  }
  verdade(nome, ok, `(volume ${dv.toFixed(3)} %${extra}, ${fs.length} faces, ${dt.toFixed(0)} ms)`);
  return r;
}
const face = (r: SolidoAsa, e: string) => r.faces.find((f) => f.entidade === e)!.face;

// ---------- conta dos polos: seno e cosseno pela spline C² ----------
{
  const k = 12, h = rad(90) / k, s = polosUniformes(Array.from({ length: k + 1 }, (_, i) => Math.sin(i * h)), h, 1, 0);
  // polo da spline cúbica uniforme ≈ f − h²f''/6: valor no nó pela média 1-4-1 dos polos internos
  const erro = Math.max(...Array.from({ length: k - 3 }, (_, i) => Math.abs((s[i + 2] + 4 * s[i + 3] + s[i + 4]) / 6 - Math.sin((i + 2) * h))));
  verdade("polos da curva passam pelos nós", s.length === k + 3 && erro < 1e-12, erro.toExponential(1));
}

// ---------- critério 3: ângulos de −90° a 120° ----------
{
  const { p, perfil } = asaDe({ fugaMinima: 0 }), asa = solidoAsa(p), esp0 = 0.12;
  for (const phi of [-90, -60, -30, -5, 0, 0.5, 5, 15, 30, 45, 60, 75, 85, 90, 105, 120]) {
    const w = lamina(perfil, { inclinacao: phi }), r = conferir(`inclinação ${phi}°`, asa, p, w, undefined, [-90, 120].includes(phi));
    if (!r.faces.some((f) => f.entidade === "wingletPonta")) continue;
    // espessura máxima (30 % da corda) medida nas faces, na curva e na lâmina, nos dois lados da asa
    const f = Math.abs(phi) < 1 ? 0 : rad(Math.abs(phi)), sinal = phi < 0 ? -1 : 1, R = 25;
    const arco = R * f, L = arco + 80 - R * Math.tan(f / 2);
    let pior = 0, torto = 0;
    // nas faces do sólido, a mesma fração do perfil nos dois lados: a maior distância é a espessura, e o segmento
    // precisa ser perpendicular ao caminho e passar pelo ponto do caminho calculado aqui
    for (const [trecho, de, ate] of [["Curva", 0, arco], ["", arco, L]] as [string, number, number][]) {
      if (!f && trecho) continue;
      for (const fr of [0.1, 0.5, 0.9]) for (const lado of ["", "E"]) {
        const s = de + (ate - de) * fr, corda = 120 - (60 * s) / L, t = f ? Math.min(f, s / R) : 0, d = s - R * t, m = lado ? -1 : 1;
        const [E, I] = ["Extradorso", "Intradorso"].map((q) => face(r, `winglet${trecho}${q}${lado}`));
        let esp = 0;
        for (let i = 0; i <= 60; i++) {
          const [q, w2] = [E, I].map((x) => x.pointOnSurface(0.2 + i / 200, fr).toTuple());
          const e = Math.hypot(q[0] - w2[0], q[1] - w2[1], q[2] - w2[2]);
          esp = Math.max(esp, e);
          const [y, z] = [(q[1] + w2[1]) / 2, (m * (q[2] + w2[2])) / 2];
          torto = Math.max(torto, Math.abs(((q[1] - w2[1]) * sinal * Math.sin(t) + m * (q[2] - w2[2]) * Math.cos(t)) / e),
            Math.hypot(y - sinal * (R * (1 - Math.cos(t)) + d * Math.sin(t)), z - 500 - R * Math.sin(t) - d * Math.cos(t)) / 100);
        }
        pior = Math.max(pior, Math.abs(100 * (esp / (esp0 * corda) - 1)));
      }
    }
    verdade(`inclinação ${phi}°: espessura perpendicular`, pior < 1 && torto < 1e-5, `(desvio ${pior.toFixed(3)} %, fora do caminho ${torto.toExponential(0)})`);
  }
}

// ---------- formas, raios e medidas ----------
{
  const { p, perfil } = asaDe(), asa = solidoAsa(p);
  const v = conferir("vertical ignora a inclinação digitada", asa, p, lamina(perfil, { forma: "vertical", inclinacao: 10 }));
  const topo = face(v, "wingletPonta"), n = topo.normalAt();
  verdade("vertical: altura medida do plano da asa", Math.abs(topo.center.y - 80) < 1e-6 && Math.abs(n.y - 1) < 1e-9, topo.center.y.toFixed(6));
  const b = conferir("para baixo desce mesmo com inclinação positiva", asa, p, lamina(perfil, { forma: "paraBaixo", inclinacao: 70 }));
  verdade("para baixo: ponta abaixo da asa", face(b, "wingletPonta").center.y < -70);
  const c = conferir("curvo: uma curva só, sem trecho reto", asa, p, lamina(perfil, { forma: "curvo", raio: 0 }));
  verdade("curvo: faces da curva e altura certa", !c.faces.some((f) => f.entidade === "wingletExtradorso") && Math.abs(face(c, "wingletPonta").center.y - 80) < 1e-6);
  for (const inclinacao of [-90, -45, 30, 120]) conferir(`curvo a ${inclinacao}°`, asa, p, lamina(perfil, { forma: "curvo", inclinacao }));
  for (const raio of [7.3, 7.6, 8, 10, 60, 79.9, 80]) conferir(`raio ${raio}`, asa, p, lamina(perfil, { raio }), undefined, raio === 7.6);
  conferir("alto, enflechado e com torção", asa, p, lamina(perfil, { altura: 250, inclinacao: 80, enflechamento: 40, cordaPonta: 30, torcao: -4 }), undefined, true);
  conferir("enflechado para a frente", asa, p, lamina(perfil, { enflechamento: -25 }));

  // os nomes não mudam ao editar, e os da asa continuam
  const nomes = (r: SolidoAsa) => r.faces.map((f) => f.entidade).sort().join();
  const outro = comWinglet(asa, p, lamina(perfil, { altura: 120, inclinacao: -40, raio: 12, cordaPonta: 90, torcao: 3 }));
  verdade("nomes iguais depois de editar", nomes(v) === nomes(outro) && nomes(v) === nomes(b));
  verdade("faces da asa mantêm o nome; a ponta some", asa.faces.every((f) => /^pontaE?$/.test(f.entidade) !== v.faces.some((x) => x.entidade === f.entidade)));
  verdade("rótulos em português", v.faces.find((f) => f.entidade === "wingletCurvaExtradorsoE")?.rotulo === "o extradorso da curva do winglet (lado espelhado)");
  // fuga mínima de 0,8 mm também na lâmina
  const largura = (e: string) => {
    const [a, b] = [0, 1].map((u) => face(v, e).pointOnSurface(u, 0.5));
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  };
  verdade("bordo de fuga da curva e da lâmina com 0,8 mm", ["wingletFuga", "wingletCurvaFugaE"].every((e) => Math.abs(largura(e) - 0.8) < 1e-3), largura("wingletFuga").toFixed(5));
  // posição da aeronave aplicada depois, com as faces ainda do sólido
  const m = posicionar(v.solido, v.faces, { x: 100, y: 20, z: 0, giro: 35 });
  verdade("pose depois do winglet", m.faces.every((f) => m.solido.faces.some((x) => x.isSame(f.face))) && Math.abs(volumeFino(m.solido) / volumeFino(v.solido) - 1) < 1e-9);
  const passo = (await importSTEP(v.solido.blobSTEP())) as Shape3D;
  verdade("STEP reabre válido", verificar(passo).valida && passo.solids.length === 1 && Math.abs(volumeFino(passo) / volumeFino(v.solido) - 1) < 1e-6);
}

// ---------- outras asas ----------
{
  const est = (p: ParamAsa, m: Partial<ParamAsa["estacoes"][number]>) => Object.assign(p.estacoes[1], m);
  const a = asaDe({ incidencia: 3 }, "2412", "4415");
  est(a.p, { altura: 40, torcao: -3 });
  for (const inclinacao of [-90, 75, 120]) conferir(`arqueada, diedro, incidência, washout e outro perfil: ${inclinacao}°`, solidoAsa(a.p), a.p, lamina(a.perfil, { inclinacao, enflechamento: 30 }), undefined, inclinacao === 75);
  const d = asaDe({ vertical: true, inteira: false });
  const r = conferir("deriva com winglet", solidoAsa(d.p), d.p, lamina(d.perfil));
  verdade("deriva: a lâmina sai para o lado do extradorso", face(r, "wingletPonta").center.z < -79, face(r, "wingletPonta").center.z.toFixed(2));
  verdade("meia asa: só um lado", !r.faces.some((f) => f.entidade.startsWith("winglet") && f.entidade.endsWith("E")));
  const g = asaDe({ inteira: false }, "2412"), guiada: AsaGuiada = { estacoes: montarAsa(g.p).estacoes, lado: -1, desvio: 0, limite: null, avisos: [] };
  const rg = conferir("asa por curvas do lado negativo", solidoAsa(g.p, guiada), g.p, lamina(g.perfil), guiada);
  verdade("lado negativo: ponta em −Z e para cima", face(rg, "wingletPonta").center.z < -520 && face(rg, "wingletPonta").center.y > 79);
  const s = asaDe({ transicao: "suave" });
  s.p.estacoes.splice(1, 0, { ...s.p.estacoes[1], id: 9, posicao: 250, corda: 175, recuo: 8 });
  conferir("asa de transição suave", solidoAsa(s.p), s.p, lamina(s.perfil));
}

// ---------- recusas: motivo em português e a asa intacta ----------
{
  const { p, perfil } = asaDe(), asa = solidoAsa(p), v0 = volumeFino(asa.solido);
  const recusa = (nome: string, w: Partial<Winglet>, trechos: string[], q = p, base = asa) => {
    const r = comWinglet(base, q, lamina(perfil, w)), msg = r.avisos.filter((a) => !base.avisos.includes(a)).join(" | ");
    const inteira = r.solido === base.solido && r.faces === base.faces && verificar(r.solido).valida;
    verdade(`recusa: ${nome}`, msg.startsWith("A asa ficou sem o winglet: ") && trechos.every((t) => msg.includes(t)) && inteira, `→ "${msg}"`);
  };
  recusa("raio 5 mm, menor que a meia espessura", { raio: 5 }, ["menor que a meia espessura", "o mínimo aqui é 7,"]);
  recusa("raio 0", { raio: 0 }, ["menor que a meia espessura"]);
  recusa("raio 5 mm para baixo", { raio: 5, inclinacao: -90 }, ["menor que a meia espessura"]);
  recusa("raio maior que a altura", { raio: 90 }, ["já passa da altura de 80 mm", "raio até 80 mm"]);
  recusa("inclinação 121°", { inclinacao: 121 }, ["entre −90° e 120°"]);
  recusa("inclinação −91°", { inclinacao: -91 }, ["entre −90° e 120°"]);
  recusa("altura 0", { altura: 0 }, ["altura"]);
  recusa("corda 0", { cordaPonta: 0 }, ["corda"]);
  recusa("campo vazio", { altura: NaN }, ["campo sem número"]);
  recusa("perfil apagado", { perfil: 777 }, ["perfil"]);
  recusa("120° muito alto encontra o outro lado", { inclinacao: 120, altura: 1300 }, ["encontra a do outro lado"]);
  for (const forma of ["duplo", "placa", "pontaEnflechada", "pontaCurvada", "penas", "anel"] as FormaWinglet[]) recusa(forma, { forma }, ["ainda não está disponível"]);
  recusa("ponta arredondada", {}, ["ponta reta"], { ...p, ponta: "arredondada" });
  const c = asaDe();
  Object.assign(c.p.estacoes[1], { altura: -700 });
  c.p.estacoes[1].posicao = 300;
  recusa("anedro forte e 120°: encosta na asa", { inclinacao: 120, altura: 300 }, ["encosta na própria asa"], c.p, solidoAsa(c.p));
  verdade("a asa de entrada continua boa depois de tudo", Math.abs(volumeFino(asa.solido) / v0 - 1) < 1e-12);
  verdade("campos por forma: todas as formas na tabela", Object.keys(CAMPOS_WINGLET).length === 10);
}

console.log(`\n${falhas ? `${falhas} FALHA(S)` : "Winglet: tudo certo"} em ${((performance.now() - t0) / 1000).toFixed(1)} s`);
process.exit(falhas ? 1 : 0);
