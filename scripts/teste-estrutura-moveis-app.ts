// Asa com superfície móvel do documento ao STL (docs/funcional/estrutura-aeronave.md §10.13, E11a parte 2): peças, cortes
// das duas, luva ao lado do recorte, nomes, chave, junta e recusas. Perfis NACA e medidas inventadas. Cada grupo roda num
// processo; `--caso=texto` roda só, neste, os grupos com o texto no nome.
import { spawn } from "node:child_process";
import { formaDaAsa, pontasDaFerramenta, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir, lerStl, type M } from "../src/aeronave/estrutura/malha";
import { partesDaAsa, partesDaMovel } from "../src/aeronave/estrutura/partes";
import { planejarParte } from "../src/aeronave/estrutura/plano";
import { espacoUtil, estruturaDaPartePadrao, estruturaNeutra, impressora } from "../src/aeronave/estrutura/regras";
import { nomeDeArquivoDaPeca, pecasProntas } from "../src/aeronave/estrutura/resumo";
import type { EstruturaDaParte, FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem, Superficie } from "../src/aeronave/tipos";
import { avisosDaEstrutura, EstruturasGuardadas, type PartesLidas } from "../src/kernel/estrutura";
import type { Feature, FeatureAsa } from "../src/model";

let falhas = 0;
const ok = (nome: string, v: boolean, extra = "") => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`); };
const recusa = (f: () => unknown) => { try { f(); return ""; } catch (e) { return (e as Error).message; } };

const base = { suprimida: false, aeronave: "g" }, AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const MODELO = partesDoModelo("convencional", { envergadura: 1000 }), FUS = { ...MODELO[0], ...base, id: "fus", nome: "Fuselagem" } as unknown as FeatureFuselagem, ASA = { ...MODELO[1], ...base, id: "asa", nome: "Asa", inteira: true } as unknown as FeatureAsa;
const aileron = (id: number, de: number, ate: number, o: Partial<Superficie> = {}): Superficie => ({ id, tipo: "aileron", de, ate, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario", ...o });
const asa = (l: number[][], superficies: Superficie[], o: Partial<FeatureAsa> = {}): FeatureAsa => ({ ...ASA, ...o, superficies, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...ASA.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const estrutura = (o: Partial<FeatureEstrutura> = {}) => ({ ...estruturaNeutra(), ...base, paredes: 2, id: "e", nome: "Estrutura", tipo: "estrutura", ...o }) as FeatureEstrutura;
const linha = (o: Partial<EstruturaDaParte> = {}): EstruturaDaParte => ({ ...estruturaDaPartePadrao("asa"), ...o });
const lidasDe = (l: Feature[]): PartesLidas => new Map(l.flatMap((f) => (f.tipo === "asa" ? [[f.id, { asa: f }] as const] : f.tipo === "fuselagem" ? [[f.id, { fuselagem: f }] as const] : [])));
const ver = (g: EstruturasGuardadas, l: Feature[]) => g.conferir([AERONAVE, ...l], lidasDe(l)).estruturas.e;
const gerar = async (g: EstruturasGuardadas, l: Feature[]) => { ver(g, l); await g.gerar("e"); return ver(g, l); };

const GRUPOS: Record<string, () => Promise<void>> = {};
const RETA = [[0, 220, 0], [600, 220, 0]], PARALELA = [[0, 200, 0], [600, 200, 200]];
for (const [nome, l, sup, anda] of [["encaixe reta", RETA, [aileron(1, 100, 560)], 0], ["encaixe enflechada", PARALELA, [aileron(1, 150, 600)], 1 / 3]] as [string, number[][], Superficie[], number][]) GRUPOS[nome] = async () => {
  const k = await abrirMalha(), e = estrutura(), p = planejarParte(e, linha({ tubos: [] }), formaDaAsa(asa(l, sup))), [s] = (p.forma as FormaAsa).moveis!, L = 12;
  const fixas = partesDaAsa(k, p), movel = partesDaMovel(k, p, s, espacoUtil(impressora(e.impressora))), todos = [fixas, movel.partes].map((x) => x.flatMap((c) => (c.corpo ? [c.corpo] : [])));
  ok("asa e móvel cortadas, sem peça com erro", todos[0].length === p.partes.length && todos[1].length === movel.impressao.length && todos.every((t) => t.length > 1), [...fixas, ...movel.partes].map((x) => x.erro ?? "ok").join(" "));
  ok("cada peça fechada e num pedaço", todos.flat().every((m) => { const c = conferir(m, { eixo: 2 }); return c.abertas === 0 && c.pedacos === 1 && c.volume > 0; }));
  const pares = todos.flat().flatMap((a, i, t) => t.slice(i + 1).map((b) => k.interferencia(a, b)));
  ok("nenhuma peça entra na outra", pares.every((v) => v < 1e-6), Math.max(...pares).toExponential(1));
  const faixa = (g: (m: M) => M, m: M, a: number, b: number) => g(g(m.trimByPlane([0, 0, 1], a)).trimByPlane([0, 0, -1], -b));
  const cortes = p.cortes.filter((c) => c > s.vao[0] && c < s.vao[1]);
  ok("um corte da asa cai no recorte, longe das pontas dele", cortes.length > 0 && p.cortes.every((c) => pontasDaFerramenta(s, s.abertura).every(([a, b]) => c <= a - 17 + 1e-6 || c >= b + 17 - 1e-6)), p.cortes.map((c) => c.toFixed(0)).join(" "));
  for (const [quem, corpos, em] of [["asa", todos[0], p.cortes], ["móvel", todos[1], movel.impressao.slice(1).map((_, i) => todos[1][i + 1].boundingBox().min[2])]] as [string, M[], number[]][]) em.forEach((c, i) => {
    const [a, b] = [corpos[i], corpos[i + 1]];
    const [menor, passa] = k.escopo((g) => {
      const lingua = faixa(g, a, c + 0.5, c + 40), boca = faixa(g, b, c - 1, c + 30);
      return [lingua.minGap(boca, 3), [1, 4, 8, L].map((d) => k.interferencia(boca, g(lingua.translate([-anda * d, 0, -d]))))];
    });
    ok(`${quem}, corte a ${c.toFixed(0)}: luva com a folga de ${e.folga}`, menor > e.folga - 0.03 && menor < e.folga + 0.03, menor.toFixed(3));
    ok(`${quem}, corte a ${c.toFixed(0)}: a luva entra andando pela asa`, passa.every((v) => v < 1e-3), passa.map((v) => v.toExponential(0)).join(" "));
  });
  const juntas = cortes.map((c) => k.escopo((g) => Math.min(...todos[0].flatMap((a) => todos[1].map((b) => { const [x, y] = [a, b].map((m) => faixa(g, m, c - 15, c + 15)); return x.isEmpty() || y.isEmpty() ? 9 : x.minGap(y, 3); })))));
  ok("a folga da móvel vale também em volta da luva", juntas.every((d) => d > 0.49 && d < 0.53), juntas.map((d) => d.toFixed(3)).join(" "));
};

GRUPOS["documento"] = async () => {
  const g = new EstruturasGuardadas(), A = asa(RETA, [aileron(1, 100, 560)]), e = estrutura(), r = await gerar(g, [A, e]), nomes = pecasProntas(r).map((x) => x.nome);
  ok("gera as peças da asa e do aileron, dos dois lados", r.partes[0].estado === "pronta" && r.partes[0].pecas.every((x) => x.copia !== undefined), avisosDaEstrutura(r).join(" | "));
  ok("nomes de arquivo claros e sem repetir", new Set(nomes).size === nomes.length && ["Asa esquerda 1 de 3", "Asa esquerda aileron 1, 1 de 3", "Asa direita aileron 1, 3 de 3"].every((n) => nomes.includes(n)), nomes.join("; "));
  const pecas = r.partes[0].pecas, stl = pecas.map((x) => conferir(lerStl(g.stl("e", x.copia!)), { eixo: 2 }));
  ok("cada STL fechado, num pedaço e na mesa", stl.every((c, i) => c.abertas === 0 && c.pedacos === 1 && Math.abs(c.min[2]) < 1e-3 && Math.abs(c.max[2] - pecas[i].impressao.altura) < 0.05));
  ok("balanço de cada peça até 1 % da área (§6)", stl.every((c) => c.balanco < 0.01 * c.area), `${(100 * Math.max(...stl.map((c) => c.balanco / c.area))).toFixed(2)} %`);
  ok("avisa que a fuga recomeça no ar", avisosDaEstrutura(r).some((x) => /recomeça no ar/.test(x)));
  ok("`movel` identifica a peça", pecas.filter((x) => x.movel).every((x) => x.movel!.superficie === 1 && x.movel!.nome === "aileron 1") && pecas.filter((x) => x.movel).length === 6 && new Set(pecas.map((x) => `${x.lado}${x.numero}`)).size === pecas.length);
  const estado = (o: Partial<Superficie>, x: Partial<FeatureAsa> = {}) => ver(g, [{ ...A, ...x, superficies: [{ ...A.superficies![0], ...o }] }, e]).partes[0].estado;
  ok("mudar a deflexão dentro do curso não refaz nada", estado({ deflexao: 12 }) === "pronta" && estado({ ladoOposto: "igual" }) === "pronta");
  ok("mudar trecho, corda ou folga pede gerar de novo", ([{ de: 110 }, { ate: 550 }, { corda: 24 }, { folga: 0.6 }] as Partial<Superficie>[]).every((o) => estado(o) === "desatualizada"));
  ok("tirar a superfície também", ver(g, [{ ...A, superficies: [] }, e]).partes[0].estado === "desatualizada" && estado({}) === "pronta");
};

GRUPOS["casos"] = async () => {
  const uma = async (A: FeatureAsa, l: Partial<EstruturaDaParte> = {}, curvas?: object) => {
    const g = new EstruturasGuardadas(), d = [AERONAVE, A, estrutura({ partes: [linha(l)] })], lidas = new Map([["asa", { asa: A, ...(curvas && { curvas }) }]]) as unknown as PartesLidas;
    g.conferir(d, lidas); await g.gerar("e");
    const r = g.conferir(d, lidas).estruturas.e.partes[0];
    return { r, boas: r.pecas.length > 0 && r.pecas.every((x) => x.copia !== undefined && (({ abertas, pedacos }) => abertas === 0 && pedacos === 1)(conferir(lerStl(g.stl("e", x.copia)), { eixo: 2 }))) };
  };
  for (const [nome, A] of [
    ["ponta arredondada, móvel até a ponta", asa([[0, 240, 0], [500, 160, 100]], [aileron(1, 200, 500)], { ponta: "arredondada", inteira: false })],
    ["três estações, diedro e duas móveis", asa([[0, 240, 0], [300, 200, 30, 5], [560, 150, 90, 25, -2]], [aileron(1, 60, 250, { tipo: "flap" }), aileron(2, 320, 520)], { inteira: false })],
    ["móvel desde a raiz, asa inteira", asa([[0, 200, 0], [400, 200, 0]], [aileron(1, 0, 300, { tipo: "profundor", ladoOposto: "igual" })])],
  ] as [string, FeatureAsa][]) { const { r, boas } = await uma(A); ok(nome, boas, `${r.motivo ?? ""}${r.pecas.map((x) => x.erro ?? nomeDeArquivoDaPeca(r, x)).join("; ")}`); }
  const livre = asa([[0, 200, 0], [400, 200, 0]], [aileron(1, 100, 300)], { inteira: false }), comCurva = await uma(livre, {}, { fuga: [[200, 0, 0], [190, 0, 200], [160, 0, 400]] });
  ok("asa por curvas com móvel", comCurva.boas, `${comCurva.r.motivo ?? ""}${comCurva.r.pecas.length} peças`);
  const fina = await uma(asa([[0, 80, 0], [500, 80, 0]], [aileron(1, 100, 400, { corda: 5 })], { inteira: false }));
  ok("móvel maciça maior que a impressora: só ela falha, dizendo o que fazer", fina.r.estado === "pronta" && fina.r.pecas.filter((x) => x.erro).length === 1 && /Aileron 1.*não cabe inteira.*Divida a superfície/.test(fina.r.pecas.find((x) => x.movel)?.erro ?? "") && fina.r.pecas.filter((x) => !x.movel).every((x) => !x.erro), fina.r.motivo ?? fina.r.pecas.map((x) => x.erro ?? "ok").join("; "));
  const R = asa(RETA, [aileron(1, 100, 300)]), corte = (v: number) => recusa(() => planejarParte(estrutura(), linha({ cortes: [{ id: 1, modo: "mm", valor: v }] }), formaDaAsa(R))), m = corte(302);
  ok("corte à mão na ponta do recorte: recusado, com os lugares que servem", /cai na ponta do recorte do aileron 1. Ponha o corte até 28\d mm ou a partir de 31\d mm/.test(m), m);
  const [, a, b] = /até (\d+) mm ou a partir de (\d+)/.exec(m) ?? [];
  ok("e os lugares ditos servem", !/recorte/.test(corte(+a)) && !/recorte/.test(corte(+b)), `${corte(+a)} ${corte(+b)}`);
  const w = recusa(() => formaDaAsa({ ...R, winglet: {} } as never));
  ok("winglet continua recusado", /winglet/.test(w), w);
};

GRUPOS["junta"] = async () => {
  const { tuboDaJunta } = { tuboDaJunta: { id: 1, diametro: 6, folga: 0.1, corda: 30, ate: 40 } };
  const g = new EstruturasGuardadas(), e = estrutura({ junta: { tubo: tuboDaJunta } }), com = (de: number, ate: number, corda = 25) => [FUS, { ...ASA, superficies: [aileron(1, de, ate, { corda })] }, e];
  const r = await gerar(g, com(250, 450)), [f, a] = ["fus", "asa"].map((id) => r.partes.find((p) => p.parte === id)!);
  ok("junta e aileron juntos: tudo sai", !r.junta?.motivo && [f, a].every((p) => p.estado === "pronta" && p.pecas.every((x) => x.copia !== undefined)), [r.junta?.motivo, f.motivo, a.motivo, ...a.pecas.map((x) => x.erro)].filter(Boolean).join(" | "));
  ok("STL fechados", a.pecas.every((x) => { const c = conferir(lerStl(g.stl("e", x.copia!)), { eixo: 2 }); return c.abertas === 0 && c.pedacos === 1; }));
  const outra = await (async () => { ver(g, com(260, 450)); return ver(g, com(260, 450)); })();
  ok("mudar o aileron não desatualiza a fuselagem", outra.partes.map((p) => `${p.parte}:${p.estado}`).sort().join(" ") === "asa:desatualizada fus:pronta", outra.partes.map((p) => p.estado).join(" "));
  const dentro = (await gerar(g, com(10, 300))).partes.find((p) => p.parte === "asa")!, de = Number(/a partir de (\d+) mm/.exec(dentro.motivo ?? "")?.[1]);
  ok("recorte dentro da fuselagem: recusado, com a medida", dentro.estado === "falhou" && de > 10, dentro.motivo);
  const parafuso = (await gerar(g, com(de, 300, 40))).partes.find((p) => p.parte === "asa")!;
  ok("recorte em cima do parafuso: recusado, com a medida", /entra [\d,]+ mm no reforço do parafuso/.test(parafuso.motivo ?? ""), parafuso.motivo ?? "saiu");
  const tubo = (await gerar(g, com(de, 300, 72))).partes.find((p) => p.parte === "asa")!;
  ok("recorte largo com a junta: recusado", tubo.estado === "falhou", tubo.motivo);
};

const so = process.argv.find((x) => x.startsWith("--caso="))?.slice(7);
if (so) {
  for (const [n, f] of Object.entries(GRUPOS)) if (n.includes(so)) { console.log(`--- ${n}`); await f(); }
} else {
  await Promise.all(Object.keys(GRUPOS).map((n) => new Promise<void>((fim) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], `--caso=${n}`], { stdio: ["ignore", "pipe", "inherit"] }), out: Buffer[] = [];
    p.stdout.on("data", (b) => out.push(b));
    p.on("close", (c) => { if (c) falhas++; console.log(Buffer.concat(out).toString().trimEnd()); fim(); });
  })));
  console.log(falhas ? "\nHÁ FALHA" : "\nTudo certo");
}
process.exit(falhas ? 1 : 0);
