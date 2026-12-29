// Aeronave, fatia A7a (docs/funcional/aeronave.md §4.2 e §6): a fuselagem como recurso da árvore. Salvar e abrir,
// campos inválidos, corpo separado, espelhar, extrusão com esboço, partes guardadas (mudar a asa não refaz a fuselagem
// e vice-versa), falha isolada, suprimir e excluir com o grupo, malha da tela, STEP e STL.
import opencascade from "replicad-opencascadejs";
import { importSTEP, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { desfazerPose, meiaLarguraEm, secoesDoModelo, superficieFuselagem, volumeDasSecoes } from "../src/aeronave/fuselagem";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { absorvidosDe, excluirRecursos } from "../src/dependencias";
import * as op from "../src/esboco/operacoes";
import { verificar, volumeCentro, volumeFino } from "../src/kernel/avaliar";
import { contagemPartes, esquecerPartes, malhaDe } from "../src/kernel/partes";
import { exportar, pecaAtual, regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { documentoVazio, esbocosAbsorvidos, novaFeature, novoEsboco, ROTULO_TIPO, validarDocumento, type Feature, type FeatureAsa, type FeatureEsboco } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
type R = ReturnType<typeof regenerar>;
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const erros = (r: R) => r.erros.map((e) => `${e.id}: ${e.mensagem}`).join(" | ");
const avisos = (r: R) => (r.avisos ?? []).map((e) => `${e.id}: ${e.mensagem}`).join(" | ");
const nomes = (r: R, id: string) => (r.topologia?.faces ?? []).map((f) => f.nome ?? "?").filter((n) => n.startsWith(`${id}:`)).sort().join(",");
const corpos = () => listarSolidos(pecaAtual()!).length;
const rodar = (fs: Feature[]) => regenerar(copia(fs), 0.05);
const perto = (a: number, b: number, rel: number) => Math.abs(a / b - 1) <= rel;

const grupo = { ...novaFeature("aeronave", 1), id: "aer1" } as Feature;
const fus = (g: Partial<FeatureFuselagem> = {}): FeatureFuselagem => ({ ...(novaFeature("fuselagem", 1) as FeatureFuselagem), id: "fus1", aeronave: "aer1", ...g });
function asa(g: Partial<FeatureAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", mesclar: false, aeronave: "aer1", ...g };
  const base = f.estacoes[0];
  f.estacoes = [];
  for (const l of [{ corda: 200, posicao: 0 }, { corda: 140, posicao: 500, recuo: 20, altura: 30 }]) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca("2412"));
  }
  return f;
}
const vFus = volumeDasSecoes(secoesDoModelo("aeromodelo"));
const pose = (x = 0, y = 0, z = 0, giro = 0) => ({ x, y, z, giro });

// ---------- modelo ----------
{
  const f = fus();
  verdade("recurso novo: nome, rótulo e tabela do Aeromodelo", f.nome === "Fuselagem1" && ROTULO_TIPO.fuselagem === "Fuselagem" && f.secoes.length === 7);
  const doc = { ...documentoVazio(), features: [grupo, fus({ pose: pose(5, 6, 7, 8), espelhar: true, esboco: "e1", comprimento: 300 })] };
  const lido = validarDocumento(copia(doc));
  verdade("salvar e abrir: igual ao gravado", JSON.stringify(lido.features) === JSON.stringify(doc.features));
  const torta = { id: "fus1", nome: "F", tipo: "fuselagem", aeronave: "aer1", pose: { x: "a", y: 3 }, espelhar: "sim", modo: "outro", secoes: [null, { id: 1, x: 0, altura: 50, largura: 50 }, { id: 1, x: 200, altura: 40, largura: 30, centroY: 2, canto: 10 }] };
  const [t] = validarDocumento(copia({ ...documentoVazio(), features: [torta] as never })).features as FeatureFuselagem[];
  verdade("campos inválidos: valores neutros", JSON.stringify([t.pose, t.espelhar, t.modo, t.secoes.map((s) => s.id), t.secoes[0].canto]) === JSON.stringify([pose(0, 3), false, "secoes", [1, 2], 0]), JSON.stringify(t));
  const semGrupo = rodar([t]);
  verdade("e ela gera, com o aviso do grupo que sumiu", !erros(semGrupo) && avisos(semGrupo).includes("aeronave desta parte não foi encontrada") && corpos() === 1, erros(semGrupo));
  const sem = validarDocumento(copia({ ...documentoVazio(), features: [{ id: "fus1", nome: "F", tipo: "fuselagem", aeronave: "", modo: "secoes" }] as never })).features;
  const r = rodar(sem);
  verdade("sem tabela: abre, e a árvore diz o que falta", erros(r).includes("pelo menos duas seções"), erros(r));
}

// ---------- corpo separado, nomes e espelhar ----------
{
  const r = rodar([grupo, fus()]), v = volumeFino(pecaAtual()!);
  verdade("sozinha: um corpo válido, volume da tabela", !erros(r) && corpos() === 1 && verificar(pecaAtual()!).valida && perto(v, vFus, 0.002), `${v.toFixed(0)} × ${vFus.toFixed(0)}`);
  verdade("nomes das faces", nomes(r, "fus1") === "fus1:cauda,fus1:direita,fus1:esquerda", nomes(r, "fus1"));
  const a = rodar([grupo, asa()]).volume!, j = rodar([grupo, asa(), fus({ pose: pose(-150) })]);
  verdade("atravessa a asa: dois corpos, sem mesclar nem avisar", !erros(j) && !avisos(j) && corpos() === 2 && perto(j.volume!, a + r.volume!, 1e-6), erros(j) + avisos(j));
  const e = rodar([grupo, fus({ espelhar: true, pose: pose(0, 0, 200) })]);
  verdade("espelhar: dois corpos, o dobro do volume, nomes com E", !erros(e) && corpos() === 2 && verificar(pecaAtual()!).valida && perto(e.volume!, 2 * r.volume!, 1e-6) && nomes(e, "fus1").includes("fus1:esquerdaE"), nomes(e, "fus1"));
  const e2 = rodar([grupo, fus({ espelhar: true, pose: pose(0, 0, 200) })]);
  verdade("espelhar guardada: vem pronta e igual", contagemPartes().reaproveitadas.join() === "fus1" && corpos() === 2 && nomes(e2, "fus1") === nomes(e, "fus1") && e2.volume === e.volume);
  const cruz = rodar([grupo, fus({ espelhar: true, pose: pose(0, 0, 10) })]);
  verdade("espelhar cruzando o plano: aviso, sem erro", !erros(cruz) && avisos(cruz).includes("se cruzam"), avisos(cruz));
  const sobre = rodar([grupo, fus({ espelhar: true })]);
  verdade("espelhar no plano de simetria: recusa com o motivo", erros(sobre).includes("plano de simetria"), erros(sobre));
  const solta = rodar([fus({ aeronave: "" })]);
  verdade("fora de grupo: gera do mesmo jeito", !erros(solta) && !avisos(solta) && perto(solta.volume!, r.volume!, 1e-9));
}

// ---------- revolução ----------
{
  const r = rodar([grupo, fus({ modo: "revolucao", perfil: perfilNaca("0012"), comprimento: 600, diametro: 80 })]);
  verdade("revolução: casco com nome", !erros(r) && corpos() === 1 && nomes(r, "fus1").includes("fus1:casco"), erros(r) + nomes(r, "fus1"));
  verdade("revolução sem perfil: recusa", erros(rodar([grupo, fus({ modo: "revolucao" })])).includes("escolha um perfil"));
}

// ---------- extrusão com esboço ----------
{
  const esb = { ...novoEsboco("Esboço1", { tipo: "plano", plano: "YZ", deslocamento: 0 }), id: "esb1" } as FeatureEsboco;
  op.retangulo(esb, op.ponto(esb, { x: -30, y: -20 }), op.ponto(esb, { x: 30, y: 20 }));
  const f = fus({ modo: "extrusao", esboco: "esb1", comprimento: 250 });
  const r = rodar([grupo, esb, f]);
  verdade("extrusão do esboço: 60 × 40 × 250", !erros(r) && corpos() === 1 && perto(r.volume!, 600000, 1e-9), `${erros(r)} ${r.volume}`);
  verdade("faces com o nome das linhas do esboço", esb.geos.filter((g) => !g.construcao).every((g) => nomes(r, "fus1").includes(`fus1:${g.id}`)) && nomes(r, "fus1").includes("fus1:inicio"), nomes(r, "fus1"));
  rodar([grupo, esb, f]);
  verdade("nada mudou: vem pronta", contagemPartes().refeitas.length === 0);
  const outro = copia(esb);
  for (const p of outro.pontos) p.x *= 2;
  const m = rodar([grupo, outro, f]);
  verdade("mudou o esboço: refeita", contagemPartes().refeitas.join() === "fus1" && perto(m.volume!, 1200000, 1e-9), String(m.volume));
  const movido = rodar([grupo, { ...esb, suporte: { tipo: "plano", plano: "YZ", deslocamento: 40 } }, f]);
  verdade("mudou o plano do esboço: refeita no lugar novo", contagemPartes().refeitas.join() === "fus1" && !erros(movido) && Math.abs(pecaAtual()!.boundingBox.bounds[0][0] - 40) < 0.01);
  const semEsb = rodar([grupo, f]);
  verdade("esboço que sumiu: erro só nela", erros(semEsb).startsWith("fus1: Escolha um esboço"), erros(semEsb));
  verdade("esboço aninhado só na extrusão", esbocosAbsorvidos(f).join() === "esb1" && !esbocosAbsorvidos({ ...f, modo: "secoes" }).length);
  verdade("excluir leva o esboço só na extrusão", absorvidosDe([grupo, esb, f], new Set(["fus1"])).length === 1 && !absorvidosDe([grupo, esb, { ...f, modo: "revolucao" }], new Set(["fus1"])).length);
  const troca = rodar([grupo, esb, { ...f, modo: "secoes" }]);
  verdade("trocar o modo: vale a tabela, o esboço não atrapalha", !erros(troca) && perto(troca.volume!, vFus, 0.002));
}

// ---------- partes guardadas ----------
{
  esquecerPartes();
  const base = (): Feature[] => [grupo, asa(), fus()];
  rodar(base());
  verdade("primeira vez: as duas calculadas", contagemPartes().refeitas.join() === "asa1,fus1");
  const [g, a, f] = base() as [Feature, FeatureAsa, FeatureFuselagem];
  rodar([g, { ...a, incidencia: 3 }, f]);
  verdade("mudar a asa não refaz a fuselagem", contagemPartes().refeitas.join() === "asa1" && contagemPartes().malhas.join() === "asa1", JSON.stringify(contagemPartes()));
  rodar([g, { ...a, incidencia: 3 }, { ...f, pose: pose(20) }]);
  verdade("mudar a fuselagem não refaz a asa", contagemPartes().refeitas.join() === "fus1" && contagemPartes().malhas.join() === "fus1", JSON.stringify(contagemPartes()));
  const ruim = copia(f);
  ruim.secoes[3].x = 10;
  const r = rodar([g, a, ruim]);
  verdade("falha isolada: a asa fica e o erro diz a seção", r.erros.length === 1 && erros(r).startsWith("fus1: Seção 4 fora de ordem") && corpos() === 1, erros(r));
  const volta = rodar([g, a, f]);
  verdade("corrigida, volta", !erros(volta) && corpos() === 2);
  const sup = rodar([{ ...g, suprimida: true }, a, f]);
  verdade("grupo suprimido: some tudo, sem erro", !erros(sup) && !sup.volume);
  const so = rodar([g, a, { ...f, suprimida: true }]);
  verdade("só a fuselagem suprimida: fica a asa", !erros(so) && corpos() === 1);
  rodar([g, a, f]);
  verdade("reativada: vem da memória", !contagemPartes().refeitas.length, JSON.stringify(contagemPartes()));
  const doc = { ...documentoVazio(), features: copia([g, a, f]) };
  excluirRecursos(doc, new Set(["aer1", "asa1", "fus1"]));
  rodar(doc.features);
  verdade("excluir com o grupo: árvore vazia e memória solta", !doc.features.length && contagemPartes().guardadas === 0);
}

// ---------- malha da tela, STEP e STL ----------
interface Tri { v: Float32Array; t: ArrayLike<number> }
/**
 * Junta os vértices de mesma posição (a tela e o STL repetem vértices) e conta as arestas que não estão em dois
 * triângulos de sentidos opostos. Triângulo com dois vértices iguais não tem área e fica fora (a ponta do nariz dá um
 * por lado). `volume` e `area` são os da malha; volume positivo = faces para fora.
 */
function conferirMalha({ v, t }: Tri) {
  const ids = new Map<string, number>(), arestas = new Map<number, number>(), id = Uint32Array.from({ length: v.length / 3 }, (_, i) => {
    const k = `${v[3 * i] + 0},${v[3 * i + 1] + 0},${v[3 * i + 2] + 0}`;
    return ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1);
  });
  let semArea = 0, volume = 0, area = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [id[t[i]], id[t[i + 1]], id[t[i + 2]]];
    if (a === b || b === c || a === c) { semArea++; continue; }
    const [A, B, C] = [t[i], t[i + 1], t[i + 2]].map((k) => [v[3 * k], v[3 * k + 1], v[3 * k + 2]]);
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    const [d, e] = [B, C].map((q) => q.map((x, k) => x - A[k]));
    area += Math.hypot(d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]) / 2;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k = Math.min(p, q) * ids.size + Math.max(p, q);
      arestas.set(k, (arestas.get(k) ?? 0) + (p < q ? 1 : 1000));
    }
  }
  return { abertas: [...arestas.values()].filter((n) => n !== 1001).length, semArea, volume, area };
}
/** Maior distância da malha à pele calculada (sem kernel), em centros e meios de lado de uma amostra de triângulos. */
function desvio({ v, t }: Tri, f: FeatureFuselagem, amostra = 500): number {
  const s = superficieFuselagem(f)!;
  const noPlano = (x: number, y: number, z: number) => {
    const d = (u: number) => { const p = s.ponto(x, u * u * (3 - 2 * u), z >= 0 ? "esquerda" : "direita"); return Math.hypot(p[1] - y, p[2] - z); };
    let m = 0;
    for (let i = 1; i <= 60; i++) if (d(i / 60) < d(m / 60)) m = i;
    let a = Math.max(0, m - 1) / 60, b = Math.min(60, m + 1) / 60;
    for (let k = 0; k < 20; k++) { const p = a + (b - a) / 3, q = b - (b - a) / 3; if (d(p) < d(q)) b = q; else a = p; }
    return d((a + b) / 2);
  };
  let pior = 0;
  const passo = Math.max(1, Math.floor(t.length / 3 / amostra));
  for (let i = 0; i < t.length; i += 3 * passo) {
    const P = [0, 1, 2].map((k) => [0, 1, 2].map((e) => v[3 * t[i + k] + e]));
    if (P.every((p) => Math.abs(p[0] - s.x1) < 1e-3)) continue; // face plana da cauda
    for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) {
      const [x, y, z] = [0, 1, 2].map((e) => P[0][e] * w[0] + P[1][e] * w[1] + P[2][e] * w[2]);
      const d = noPlano(x, y, z), h = x + 0.05 < s.x1 ? 0.05 : -0.05;
      // distância no plano da seção corrigida pela inclinação da pele ao longo de X
      pior = Math.max(pior, d / Math.hypot(1, (noPlano(x + h, y, z) - d) / h));
    }
  }
  return pior;
}
const daTela = (r: R): Tri => ({ v: r.malha!.vertices, t: r.malha!.triangulos });
async function doStl(): Promise<Tri & { bytes: number }> {
  const b = await exportar("stl").arrayBuffer(), d = new DataView(b), n = d.getUint32(80, true), v = new Float32Array(9 * n);
  for (let i = 0; i < 9 * n; i++) v[i] = d.getFloat32(84 + 50 * Math.floor(i / 9) + 12 + 4 * (i % 9), true);
  return { v, t: Uint32Array.from({ length: 3 * n }, (_, i) => i), bytes: b.byteLength };
}
const escala = (k: number, canto?: number): FeatureFuselagem["secoes"] =>
  secoesDoModelo("aeromodelo").map((s) => ({ ...s, x: s.x * k, altura: s.altura * k, largura: s.largura * k, centroY: s.centroY * k, canto: canto ?? s.canto }));
const revolucao = { modo: "revolucao" as const, perfil: perfilNaca("0012"), comprimento: 900, diametro: 100 };

{
  // antes: 180 mil (tabela), 124 mil (canto 100) e 164 mil (revolução) triângulos, com 0,05 mm
  for (const [nome, g, limite] of [["tabela do Aeromodelo", {}, 50000], ["canto 100", { secoes: escala(1, 100) }, 40000], ["revolução", revolucao, 50000]] as const) {
    const f = fus(g as Partial<FeatureFuselagem>), r = rodar([grupo, f]), m = daTela(r), c = conferirMalha(m), n = m.t.length / 3;
    verdade(`malha da tela, ${nome}: leve, fechada e com o volume do sólido`, n > 5000 && n < limite && !c.abertas && perto(c.volume, volumeFino(pecaAtual()!), 0.005), `${n} triângulos, ${c.abertas} abertas, ${(100 * c.volume / r.volume! - 100).toFixed(2)} %`);
    if (nome !== "revolução") verdade("  desvio da pele até 0,2 mm em 900 mm", desvio(m, f) <= 0.205, desvio(m, f).toFixed(3));
  }
  const curta = fus({ secoes: escala(0.2) });
  verdade("fuselagem de 180 mm: continua em 0,05 mm", desvio(daTela(rodar([grupo, curta])), curta) <= 0.0515);
  const r = rodar([grupo, asa()]), inteira = malhaDe(pecaAtual()!, 0.05);
  verdade("a malha da asa não muda", r.malha!.triangulos.length === inteira.triangulos.length && r.malha!.vertices.every((x, i) => x === inteira.vertices[i]), `${inteira.triangulos.length / 3} triângulos`);
}
{
  const posta = pose(50, 20, 30, 35), k = 0.08; // 72 mm: em 900 mm o STL leva meio minuto
  const casos: [string, Partial<FeatureFuselagem>, number][] = [
    ["com pose", { pose: posta }, 1], ["espelhar com pose", { espelhar: true, pose: { ...posta, z: 200 } }, 2], ["canto 100", { secoes: escala(k, 100) }, 1],
    ["revolução", { ...revolucao, comprimento: 72, diametro: 8, pose: posta }, 1],
  ];
  for (const [nome, g, n] of casos) {
    const f = fus({ secoes: escala(k), ...g }), r = rodar([grupo, f]), peca = volumeCentro(pecaAtual()!), v = volumeFino(pecaAtual()!);
    const lida = (await importSTEP(exportar("step"))) as Shape3D, volta = volumeCentro(lida);
    verdade(`STEP, ${nome}: reabre válido, no lugar, com o mesmo volume`, !erros(r) && listarSolidos(lida).length === n && verificar(lida).valida && perto(volumeFino(lida), v, 1e-9)
      && Math.hypot(...volta.centro.map((x, i) => x - peca.centro[i])) < 1e-6, `${volumeFino(lida).toFixed(3)} × ${v.toFixed(3)}`);
    const stl = await doStl(), c = conferirMalha(stl);
    // a malha encosta na pele por dentro: não pode perder mais que a tolerância do STL (0,01 mm) em toda a área
    verdade(`STL, ${nome}: fechado, com o volume do sólido`, !c.abertas && c.semArea <= 2 * n && Math.abs(c.volume - v) <= 0.01 * c.area, `${stl.t.length / 3} triângulos, ${(stl.bytes / 1e6).toFixed(1)} MB, ${c.abertas} abertas, ${c.semArea} sem área, ${(100 * c.volume / v - 100).toFixed(3)} %`);
    if (nome === "com pose") {
      const s = superficieFuselagem(f)!;
      let pior = 0;
      for (let i = 0; i < stl.v.length; i += 999) {
        const [x, y, z] = desfazerPose(posta, [stl.v[i], stl.v[i + 1], stl.v[i + 2]]), meia = meiaLarguraEm(s, x, y);
        // perto do topo e da base a largura muda depressa demais com a altura para servir de medida
        if (meia !== null && meia > 0.5 * s.secaoEm(x).meiaLargura && x < s.x1 - 0.01) pior = Math.max(pior, Math.abs(meia - Math.abs(z)));
      }
      verdade("  vértices do STL na pele, já na posição", pior > 0 && pior < 0.001, pior.toExponential(1));
    }
  }
}

if (falhas) {
  console.error(`${falhas} falha(s)`);
  process.exit(1);
}
console.log("Fuselagem na árvore: tudo certo.");
