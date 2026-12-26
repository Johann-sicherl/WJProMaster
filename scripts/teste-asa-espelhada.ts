// Aeronave, fatia A9a (docs/funcional/aeronave.md): campo `espelhar` da Asa (cauda em V, derivas gêmeas) e todas as
// partes dos pontos de partida e das caudas geradas no kernel, com volume e lugar conferidos por contas sem kernel.
import opencascade from "replicad-opencascadejs";
import { cast, getOC, makeBox, setOC, type Shape3D } from "replicad";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { idEstacao, montarAsa, usarPerfil, volumePainel, type AsaGuiada } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { aplicarPose, volumeDasSecoes } from "../src/aeronave/fuselagem";
import { partesDoModelo, PONTOS_DE_PARTIDA, TIPOS_CAUDA, trocarCauda, type Parte, type ParteAsa, type ParteFuselagem } from "../src/aeronave/modelos";
import type { FeatureFuselagem, Pose } from "../src/aeronave/tipos";
import { corposDaAsa, solidoAsa, type SolidoAsa } from "../src/kernel/asa";
import { volumeCentro, volumeFino } from "../src/kernel/avaliar";
import { solidoCarenagem, tirarTrecho } from "../src/kernel/carenagem";
import { solidoFuselagem } from "../src/kernel/fuselagem";
import { regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { novaFeature, type EstacaoAsa, type Feature, type FeatureAsa, type ParamAsa, type Vec3 } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const oc = getOC() as any;

let falhas = 0;
const inicio = performance.now();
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
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), inteira: false, mesclar: false, ...geral }, base = f.estacoes[0];
  f.estacoes = [];
  linhas.forEach(({ naca = "0010", ...l }) => {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  });
  return f;
}
const empena = (giro: number, geral: Partial<ParamAsa> = {}, naca = "0010") => asa([{ corda: 90, posicao: 0, naca }, { corda: 60, posicao: 120, recuo: 30, naca }], { espelhar: true, pose: pose(780, 20, 0, giro), ...geral });
const valido = (s: Shape3D) => new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid(s.wrapped) as boolean;
const nomes = (r: Pick<SolidoAsa, "faces">) => r.faces.map((f) => f.entidade).join(" ");
function operar(classe: "BRepAlgoAPI_Fuse" | "BRepAlgoAPI_Common", a: Shape3D, b: Shape3D): Shape3D {
  const mk = new oc[classe](a.wrapped, b.wrapped, new oc.Message_ProgressRange());
  return cast(mk.Shape()) as Shape3D;
}
const caixa = (s: Shape3D) => s.boundingBox.bounds.flat();
const digitais = (r: SolidoAsa) => {
  const t = oc.BRepToolsWrapper.Write(r.solido.wrapped) as string;
  return createHash("sha256").update(t).digest("hex");
};
const distancia = (a: Vec3, b: Vec3) => Math.hypot(...a.map((v, i) => v - b[i]));

/** A cópia é o reflexo da asa sozinha: dois corpos válidos, volume, centro, caixa e cada face com o nome e o lugar certos. */
function conferirPar(nome: string, p: ParamAsa, guiada?: AsaGuiada): SolidoAsa {
  const so = solidoAsa({ ...p, espelhar: false }, guiada), t0 = performance.now(), r = solidoAsa(p, guiada), ms = performance.now() - t0;
  const corpos = corposDaAsa(r), a = volumeCentro(so.solido);
  verdade(`${nome}: dois corpos válidos`, listarSolidos(r.solido).length === 2 && corpos.length === 2 && corpos.every((c) => valido(c.solido)), `${ms.toFixed(0)} ms`);
  const [m0, m1] = corpos.map((c) => volumeCentro(c.solido));
  verdade(`${nome}: volumes positivos e iguais, centros em espelho`, m0.volume > 0 && Math.abs(m0.volume / a.volume - 1) < 1e-9 && Math.abs(m1.volume / a.volume - 1) < 1e-6
    && distancia(m0.centro, a.centro) < 1e-6 && distancia(m1.centro, [a.centro[0], a.centro[1], -a.centro[2]]) < 1e-4, `${m0.volume.toFixed(1)} e ${m1.volume.toFixed(1)} mm³`);
  const [[x0, y0, z0], [x1, y1, z1]] = corpos[0].solido.boundingBox.bounds;
  verdade(`${nome}: caixa em espelho`, caixa(corpos[1].solido).every((v, i) => Math.abs(v - [x0, y0, -z1, x1, y1, -z0][i]) < 1e-3));
  verdade(`${nome}: nomes da asa sozinha e os mesmos com M`, nomes(r) === `${nomes(so)} ${so.faces.map((f) => `${f.entidade}M`).join(" ")}`, nomes(r));
  const n = so.faces.length;
  verdade(`${nome}: cada face da cópia é o reflexo da de origem`, r.faces.slice(n).every((f, i) => {
    const c = r.faces[i].face.center, d = f.face.center;
    return distancia([c.x, c.y, -c.z], [d.x, d.y, d.z]) < 1e-3;
  }));
  // costura e fusão deixam faces com nome fora do sólido: a cópia tem de ter as mesmas dentro e fora
  const dentro = (q: SolidoAsa, l = q.faces) => l.map((f) => q.solido.faces.some((x) => x.isSame(f.face))).join();
  verdade(`${nome}: faces ligadas ao sólido como na original`, dentro(r, r.faces.slice(n)) === dentro(so) && dentro(r, r.faces.slice(0, n)) === dentro(so));
  return r;
}

// ---------- sem espelhar: nada muda ----------
{
  const p = empena(35, { espelhar: false }), semCampo = { ...p };
  delete semCampo.espelhar;
  const a = solidoAsa(p), b = solidoAsa(semCampo);
  verdade("espelhar desligado = sem o campo: mesmo BREP e nomes", digitais(a) === digitais(b) && nomes(a) === nomes(b) && corposDaAsa(a).length === 1 && corposDaAsa(a)[0].solido === a.solido, nomes(a));
}

// ---------- formas ----------
conferirPar("cauda em V, 35°", empena(35));
conferirPar("V invertido", empena(-35));
conferirPar("derivas gêmeas", empena(90, { pose: pose(780, 0, 200, 90) }));
conferirPar("arqueada, torção e incidência", asa([{ corda: 90, posicao: 0, naca: "4415" }, { corda: 60, posicao: 120, recuo: 30, altura: 10, torcao: -3, naca: "2412" }], { espelhar: true, incidencia: 2, pose: pose(700, 10, 15, 20) }));
conferirPar("ponta arredondada", empena(35, { ponta: "arredondada" }));
conferirPar("ponta arredondada, fuga fechada", empena(35, { ponta: "arredondada", fugaMinima: 0 }));
conferirPar("suave, três estações", asa([{ corda: 90, posicao: 0 }, { corda: 80, posicao: 60, recuo: 8 }, { corda: 50, posicao: 120, recuo: 30 }], { espelhar: true, transicao: "suave", pose: pose(700, 0, 0, 35) }));
{
  const p = empena(35, { guiada: true, ponta: "arredondada" });
  // estações prontas, como as que saem das curvas; lado −1 = curvas desenhadas no lado −Z
  const estacoes = montarAsa(p).estacoes;
  conferirPar("guiada por curvas", p, { estacoes, lado: 1, desvio: 0, limite: null, avisos: [] });
  conferirPar("guiada por curvas do lado −Z", p, { estacoes, lado: -1, desvio: 0, limite: null, avisos: [] });
}

// ---------- recusas ----------
recusa("asa inteira com espelhar", () => solidoAsa(empena(0, { inteira: true })), /já tem os dois lados/);
recusa("deriva central com espelhar", () => solidoAsa(empena(90)), /plano de simetria/);

// ---------- raiz em Z = 0: os corpos se cruzam na linha de centro ----------
// Em cada X, as duas meias faixas de meia espessura h têm em comum um losango de área h²·tan(giro). O kernel erra o
// comum e a união diretos em alguns ângulos (dois ou três corpos, volume a mais) sem acusar; cada corpo aparado no seu
// lado de Z = 0 não perde nada da união e os dois se juntam por face. É assim que a união da aeronave deve fazer.
for (const giro of [0, 20, 60]) {
  const p = empena(giro), [a, b] = corposDaAsa(solidoAsa(p)).map((c) => c.solido), M = 2000;
  const { extradorso: e, intradorso: i } = montarAsa(p).secoes[0], h = e.map((q, k) => (q[1] - i[k][1]) / 2);
  const conta = Math.tan((giro * Math.PI) / 180) * h.reduce((s, v, k) => (k ? s + (Math.abs(e[k][0] - e[k - 1][0]) * (v * v + v * h[k - 1] + h[k - 1] ** 2)) / 3 : 0), 0);
  const u = operar("BRepAlgoAPI_Fuse", operar("BRepAlgoAPI_Common", a, makeBox([-M, -M, 0], [M, M, M]) as Shape3D), operar("BRepAlgoAPI_Common", b, makeBox([-M, -M, -M], [M, M, 0]) as Shape3D));
  const soma = volumeFino(a) + volumeFino(b), comum = soma - volumeFino(u);
  // a conta não leva o afilamento: sobra até 3 % do comum
  verdade(`raiz em Z = 0, giro ${giro}°: ${giro ? "cruzam" : "encostam"}; aparados em Z = 0, unem num corpo com o volume certo`,
    valido(u) && listarSolidos(u).length === 1 && Math.abs(comum - conta) < 0.03 * conta + 0.01, `em comum ${comum.toFixed(1)} mm³, conta ${conta.toFixed(1)} (${((100 * comum) / soma).toFixed(2)} % da soma)`);
}

// ---------- pela árvore, sem mudar a ligação ----------
{
  const grupo = { id: "aer1", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
  const v = { ...empena(35), id: "asa1", aeronave: "aer1" } as Feature;
  const conferir = (nome: string, fs: Feature[], corpos: number) => {
    const r = regenerar(fs), l = r.topologia?.faces.map((f) => f.nome) ?? [];
    verdade(`árvore, ${nome}: ${corpos} corpos, sem erro, toda face com nome próprio`, !r.erros.length && !r.avisos.length && r.corpos?.length === corpos && l.every(Boolean) && new Set(l).size === l.length && l.includes("asa1:extradorso2M"),
      [...r.erros, ...r.avisos].map((e) => e.mensagem).join(" | "));
    return r;
  };
  const r0 = conferir("parte da Aeronave", [grupo, v], 2), r1 = conferir("de novo, pronta", [grupo, v], 2);
  verdade("árvore: a segunda vez usa a parte guardada, com os mesmos nomes", r1.partes?.refeitas.length === 0 && JSON.stringify(r0.topologia!.faces.map((f) => f.nome)) === JSON.stringify(r1.topologia!.faces.map((f) => f.nome)));
}

// ---------- carenagem: tirar o trecho da cópia ----------
// Um corpo por vez, com os trechos do lado dele: o corte é uma faixa sem fim e, com giro acima de 45°, alcança o outro.
{
  const f = { id: "f1", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a1", pose: pose(0, 0), espelhar: false, modo: "secoes",
    secoes: [[0, 0, 0, 0], [60, 70, 60, 0], [200, 120, 100, 0], [450, 120, 100, 0], [650, 80, 60, 15], [800, 50, 36, 20], [900, 30, 16, 24]].map(([x, altura, largura, centroY], i) => ({ id: i + 1, x, altura, largura, centroY, canto: 0 })) } as FeatureFuselagem;
  for (const giro of [35, -35, 60]) {
    const p = empena(giro), c = solidoCarenagem({ raio: 5, cauda: 10, automatica: false }, p, f);
    const so = { ...p, espelhar: false }, s = solidoAsa(so), cs = solidoCarenagem({ raio: 5, cauda: 10, automatica: false }, so, f);
    const certo = volumeFino(tirarTrecho(s.solido, s.faces, cs.trechos).solido), r = solidoAsa(p);
    const l = corposDaAsa(r).map((b) => tirarTrecho(b.solido, b.faces, c.trechos.filter((t) => t.espelhado === b.copia)));
    verdade(`tirar o trecho, giro ${giro}°, corpo a corpo: os dois lados válidos e com o volume da asa sozinha`, l.every((x) => valido(x.solido) && listarSolidos(x.solido).length === 1 && Math.abs(volumeFino(x.solido) / certo - 1) < 1e-6), `${l.map((x) => volumeFino(x.solido).toFixed(1)).join(" e ")} (certo ${certo.toFixed(1)})`);
    verdade(`tirar o trecho, giro ${giro}°: faces com nome, todas no sólido`, l.every((x) => x.faces.length >= 4 && x.faces.every((q) => x.solido.faces.some((y) => y.isSame(q.face)))), l.map((x) => nomes(x)).join(" | "));
  }
}

// ---------- cauda em V de fábrica: a carenagem automática é aceita ----------
for (const envergadura of [250, 1000, 2000]) {
  const p = partesDoModelo("caudaV", { envergadura });
  const f = { ...(p.find((x) => x.tipo === "fuselagem") as ParteFuselagem), id: "f", suprimida: false, aeronave: "a" };
  const v = p.find((x): x is ParteAsa => x.tipo === "asa" && x.papel === "v")!;
  let extra = "", ok = false;
  try {
    const c = solidoCarenagem({ raio: 1, cauda: 1, automatica: true }, v, f);
    ok = c.solidos.length === 2 && c.solidos.every(valido) && c.raio >= 0.7 * 0.08 * v.estacoes[0].corda;
    extra = `raio ${c.raio.toFixed(2)}, cauda ${c.cauda.toFixed(2)} mm`;
  } catch (e) { extra = (e as Error).message; }
  verdade(`cauda em V de fábrica, ${envergadura} mm: carenagem aceita nos dois lados, a 75 % ou mais`, ok, extra);
}

// ---------- modelos prontos: todas as partes no kernel ----------
const vistas = new Set<string>();
function conferirAsa(nome: string, p: ParteAsa): number {
  const t0 = performance.now(), r = solidoAsa(p), ms = performance.now() - t0, corpos = corposDaAsa(r), m = montarAsa(p);
  const conta = m.secoes.reduce((s, b, i) => (i ? s + volumePainel(m.secoes[i - 1], b) : 0), 0) * (p.inteira ? 2 : 1);
  const erros: string[] = [];
  if (corpos.length !== (p.espelhar ? 2 : 1)) erros.push(`${corpos.length} corpos`);
  for (const c of corpos) if (!valido(c.solido) || Math.abs(volumeFino(c.solido) / conta - 1) > 0.002) erros.push(`volume ${volumeFino(c.solido).toFixed(0)} × ${conta.toFixed(0)}`);
  // caixa esperada: os pontos das seções, postos na aeronave ponto a ponto
  const pts = m.secoes.flatMap((s) => [...s.extradorso, ...s.intradorso]).flatMap((q) => (p.inteira ? [q, [q[0], q[1], -q[2]] as Vec3] : [q])).map((q) => aplicarPose(p.pose!, q));
  const esperada = [Math.min, Math.max].flatMap((f) => [0, 1, 2].map((k) => pts.reduce((a, q) => f(a, p.espelhar && k === 2 ? f(q[2], -q[2]) : q[k]), f === Math.min ? Infinity : -Infinity)));
  const desvio = Math.max(...caixa(r.solido).map((v, i) => Math.abs(v - esperada[i])));
  if (desvio > 0.1) erros.push(`caixa a ${desvio.toFixed(2)} mm`);
  const nomesDasFaces = r.faces.map((f) => f.entidade);
  if (new Set(nomesDasFaces).size !== nomesDasFaces.length) erros.push("nome repetido");
  if (r.avisos.length) erros.push(r.avisos.join());
  verdade(`${nome} · ${p.nome}: válida, volume, lugar e nomes`, !erros.length, `${erros.join("; ")} ${ms.toFixed(0)} ms, caixa a ${desvio.toFixed(3)} mm`);
  return simetria(r.solido);
}
function conferirFuselagem(nome: string, p: ParteFuselagem): number {
  const t0 = performance.now(), r = solidoFuselagem({ ...p, id: "f", suprimida: false, aeronave: "a" }), ms = performance.now() - t0;
  const conta = volumeDasSecoes(p.secoes), erros: string[] = [...r.avisos];
  if (r.solidos.length !== (p.espelhar ? 2 : 1)) erros.push(`${r.solidos.length} corpos`);
  for (const s of r.solidos) if (!valido(s) || Math.abs(volumeFino(s) / conta - 1) > 0.002) erros.push(`volume ${volumeFino(s).toFixed(0)} × ${conta.toFixed(0)}`);
  const alt = Math.max(...p.secoes.map((s) => s.altura)) / 2, larg = Math.max(...p.secoes.map((s) => s.largura)) / 2;
  r.solidos.forEach((s, i) => {
    const z = i ? -p.pose.z : p.pose.z, esperada = [p.pose.x + p.secoes[0].x, p.pose.y - alt, z - larg, p.pose.x + p.secoes.at(-1)!.x, p.pose.y + alt, z + larg];
    const d = Math.max(...caixa(s).map((v, k) => Math.abs(v - esperada[k])));
    if (d > 0.1) erros.push(`caixa a ${d.toFixed(2)} mm`);
  });
  verdade(`${nome} · ${p.nome}: válida, volume e lugar`, !erros.length, `${erros.join("; ")} ${ms.toFixed(0)} ms`);
  return r.solidos.reduce((s, x) => { const q = volumeCentro(x); return s + q.volume * q.centro[2]; }, 0);
}
const simetria = (s: Shape3D) => { const q = volumeCentro(s); return q.volume * q.centro[2]; };
function conferirModelo(nome: string, partes: Parte[]) {
  let momento = 0, soma = 0;
  for (const p of partes) {
    // a mesma parte volta em vários modelos: conferida uma vez
    const chave = JSON.stringify(p);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    momento += p.tipo === "asa" ? conferirAsa(nome, p) : conferirFuselagem(nome, p);
    soma++;
  }
  verdade(`${nome}: simétrico em Z`, Math.abs(momento) < 1, `(${soma} partes novas de ${partes.length}, momento ${momento.toExponential(1)} mm⁴)`);
}
for (const [tipo] of PONTOS_DE_PARTIDA) conferirModelo(tipo, partesDoModelo(tipo));
const base = partesDoModelo("convencional");
for (const [tipo] of TIPOS_CAUDA) conferirModelo(`cauda ${tipo}`, trocarCauda(base, tipo).partes);

console.log(falhas ? `\n${falhas} falha(s)` : `\ntudo certo em ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
process.exit(falhas ? 1 : 0);
