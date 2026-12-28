// Aeronave, fatia A7b (docs/funcional/aeronave.md §4.1, §4.2 e §6): a carenagem como recurso da árvore. Salvar e abrir,
// campos inválidos, corpo separado no lugar certo, automática e com tamanho, pose, asa e fuselagem espelhadas, partes
// guardadas (só a carenagem ligada ao que mudou refaz), falha isolada, asa ou fuselagem que falta, STEP e STL, asa
// guiada por curvas e a automática do grupo (inserirCarenagens) com a asa que se afasta e volta.
import opencascade from "replicad-opencascadejs";
import { DistanceQuery, importSTEP, setOC, type Shape3D } from "replicad";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { excluirDaAeronave, saiComAParte } from "../src/aeronave/edicao";
import { inserirCarenagens } from "../src/aeronave/juncoes";
import type { FeatureCarenagem, FeatureFuselagem } from "../src/aeronave/tipos";
import { excluirRecursos, filhosDe } from "../src/dependencias";
import * as op from "../src/esboco/operacoes";
import { solidoCarenagem } from "../src/kernel/carenagem";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { contagemPartes, esquecerPartes } from "../src/kernel/partes";
import { exportar, massaDaPeca, pecaAtual, regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { documentoVazio, novaFeature, novoEsboco, ROTULO_TIPO, validarDocumento, type Feature, type FeatureAsa, type FeatureEsboco, type FeatureInserirPeca } from "../src/model";

// sem argumento, roda os quatro grupos ao mesmo tempo, cada um com o próprio kernel; "1", "2", "3" ou "4" roda só aquele
const GRUPO = process.argv[2];
if (!GRUPO) {
  const t0 = performance.now(), codigos = await Promise.all(["1", "2", "3", "4"].map((g) => new Promise<number>((fim) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], g]);
    let texto = "";
    for (const q of [p.stdout, p.stderr]) q.on("data", (d) => { texto += d; });
    p.on("close", (c) => { console.log(texto.trim()); fim(c ?? 1); });
  })));
  const ruins = codigos.filter(Boolean).length;
  console.log(ruins ? `\n${ruins} grupo(s) com falha` : `\nCarenagem na árvore: tudo certo em ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(ruins ? 1 : 0);
}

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
const limpo = (r: R) => !erros(r) && !avisos(r);
const nomes = (r: R, id: string) => (r.topologia?.faces ?? []).map((f) => f.nome ?? "?").filter((n) => n.startsWith(`${id}:`)).sort();
const solidos = () => (pecaAtual() ? listarSolidos(pecaAtual()!) : []);
/** malha da tela mais grossa que a do app (0,05): a da fuselagem leva segundos e o assunto aqui é o sólido */
const rodar = (fs: Feature[]) => regenerar(copia(fs), 0.5);
const perto = (a: number, b: number, rel: number) => Math.abs(a / b - 1) <= rel;
const refeitas = () => contagemPartes().refeitas.join();
const pose = (x = 0, y = 0, z = 0, giro = 0) => ({ x, y, z, giro });

const grupo = { ...novaFeature("aeronave", 1), id: "aer1" } as Feature;
const fus = (g: Partial<FeatureFuselagem> = {}): FeatureFuselagem => ({
  ...(novaFeature("fuselagem", 1) as FeatureFuselagem), id: "fus1", aeronave: "aer1",
  secoes: [[0, 0, 0, 0], [60, 70, 60, 0], [200, 120, 100, 0], [450, 120, 100, 0], [650, 80, 60, 15], [800, 50, 36, 20], [900, 30, 16, 24]]
    .map(([x, altura, largura, centroY], i) => ({ id: i + 1, x, altura, largura, centroY, canto: 0 })), ...g,
});
function asa(g: Partial<FeatureAsa> = {}, linhas = [{ corda: 150, posicao: 0 }, { corda: 100, posicao: 300, recuo: 30 }], naca = "2412"): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", mesclar: false, aeronave: "aer1", pose: pose(230), ...g }, base = f.estacoes[0];
  f.estacoes = [];
  for (const l of linhas) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  }
  return f;
}
const boom = fus({ espelhar: true, pose: pose(230, 0, 150), secoes: [[-40, 20], [0, 44], [250, 44], [500, 20]].map(([x, d], i) => ({ id: i + 1, x, altura: d, largura: d, centroY: 0, canto: 0 })) });
const cauda = (g: Partial<FeatureAsa> = {}) =>
  asa({ id: "der1", nome: "Deriva", papel: "deriva", inteira: false, pose: pose(780, 20, 0, 90), ...g }, [{ corda: 90, posicao: 0 }, { corda: 60, posicao: 120, recuo: 30 }], "0010");
const car = (g: Partial<FeatureCarenagem> = {}): FeatureCarenagem => ({ ...(novaFeature("carenagem", 1) as FeatureCarenagem), id: "car1", aeronave: "aer1", asa: "asa1", fuselagem: "fus1", ...g });
const carDer = (g: Partial<FeatureCarenagem> = {}) => car({ id: "car2", nome: "Carenagem2", asa: "der1", ...g });
/** volume do motor sozinho, sem árvore */
function doMotor(c: FeatureCarenagem, a: FeatureAsa, f: FeatureFuselagem) {
  const r = solidoCarenagem(c, a, f);
  return { ...r, volume: r.solidos.reduce((s, x) => s + volumeFino(x), 0) };
}

// ---------- modelo ----------
if (GRUPO === "1") {
  const n = novaFeature("carenagem", 3) as FeatureCarenagem;
  verdade("recurso novo: nome, rótulo e automática", n.nome === "Carenagem3" && ROTULO_TIPO.carenagem === "Carenagem" && n.automatica && n.raio > 0 && n.cauda > 0);
  const doc = { ...documentoVazio(), features: [grupo, asa(), fus(), car({ raio: 7, cauda: 0, automatica: false }), carDer()] };
  verdade("salvar e abrir: igual ao gravado", JSON.stringify(validarDocumento(copia(doc)).features) === JSON.stringify(doc.features));
  const [t] = validarDocumento(copia({ ...documentoVazio(), features: [{ id: "c", nome: "C", tipo: "carenagem", asa: 3, raio: "x", cauda: null, automatica: "sim" }] as never })).features as FeatureCarenagem[];
  verdade("campos inválidos: valores neutros", JSON.stringify([t.aeronave, t.asa, t.fuselagem, t.raio, t.cauda, t.automatica]) === JSON.stringify(["", "", "", n.raio, n.cauda, true]), JSON.stringify(t));
  const [m] = validarDocumento(copia({ ...documentoVazio(), features: [car({ raio: -5, automatica: false })] })).features as FeatureCarenagem[];
  verdade("medida errada fica como está", m.raio === -5);
}

// ---------- corpo separado, tamanho e nomes ----------
if (GRUPO === "1") {
  const s = rodar([grupo, asa(), fus()]), r = rodar([grupo, asa(), fus(), car()]), m = doMotor(car(), asa(), fus());
  verdade("automática: asa, fuselagem e um corpo por lado, tudo válido", limpo(r) && solidos().length === 4 && verificar(pecaAtual()!).valida, erros(r) + avisos(r));
  verdade("volume = o das partes mais o do motor", perto(r.volume! - s.volume!, m.volume, 1e-4), `${(r.volume! - s.volume!).toFixed(1)} × ${m.volume.toFixed(1)}`);
  verdade("nomes das faces, com E no outro lado", ["car1:cima", "car1:baixo", "car1:cimaE", "car1:baixoE"].every((x) => nomes(r, "car1").includes(x)), nomes(r, "car1").join());
  verdade("as faces dela são do recurso dela na árvore", r.facesPorRecurso.car1?.length === nomes(r, "car1").length);
  verdade("nomes da asa e da fuselagem não mudam", nomes(r, "asa1").join() === nomes(s, "asa1").join() && nomes(r, "fus1").join() === nomes(s, "fus1").join());
  const q = r.carenagens?.car1;
  verdade("tamanho usado vai para a tela: 8 % e 15 % da corda", !!q && q.raio === m.raio && q.cauda === m.cauda && perto(q.raio, 12, 0.02) && perto(q.cauda, 22.5, 0.02), JSON.stringify(q));
  const g = rodar([grupo, asa(), fus(), car()]);
  verdade("nada mudou: vem pronta, com o mesmo tamanho, nomes e volume", refeitas() === "" && JSON.stringify(g.carenagens) === JSON.stringify(r.carenagens) && nomes(g, "car1").join() === nomes(r, "car1").join() && g.volume === r.volume);
  const d = rodar([grupo, asa(), fus(), car({ automatica: false, raio: 6, cauda: 10 })]);
  verdade("tamanho digitado: só ela refaz e fica menor", limpo(d) && refeitas() === "car1" && d.carenagens!.car1.raio === 6 && d.volume! < r.volume!, avisos(d));
  const e = rodar([grupo, asa(), fus(), car({ automatica: false, raio: 6, cauda: 0 })]);
  verdade("aviso do motor chega à árvore, também quando vem da memória", avisos(e).startsWith("car1: A cauda da carenagem ficou") && avisos(rodar([grupo, asa(), fus(), car({ automatica: false, raio: 6, cauda: 0 })])) === avisos(e), avisos(e));
}

// ---------- posição, espelhadas, curvas ----------
if (GRUPO === "1") {
  const juntas = [asa({ pose: pose(230, 20) }), fus()] as const, mov = [asa({ pose: pose(330, 27, 40) }), fus({ pose: pose(100, 7, 40) })] as const;
  const a = rodar([grupo, ...juntas, car()]), [p0, p1] = pecaAtual()!.boundingBox.bounds, va = a.volume!;
  const b = rodar([grupo, ...mov, car()]), [q0, q1] = pecaAtual()!.boundingBox.bounds;
  verdade("asa e fuselagem movidas juntas: a carenagem vai com elas", limpo(a) && limpo(b) && perto(va, b.volume!, 1e-6) && [100, 7, 40].every((d, k) => Math.abs(q0[k] - p0[k] - d) < 1e-3 && Math.abs(q1[k] - p1[k] - d) < 1e-3));
  const caixaCar = () => solidos().slice(-2).map((s) => s.boundingBox.bounds);
  rodar([grupo, asa({ pose: pose(230, 20) }), fus(), car()]);
  const alta = caixaCar();
  verdade("fica no encontro: na altura da asa, encostada na pele dos dois lados", alta.every(([m, M]) => m[1] > -10 && M[1] < 50) && alta.some(([, M]) => M[2] > 50 && M[2] < 80) && alta.some(([m]) => m[2] < -50 && m[2] > -80), JSON.stringify(alta));
  const e = rodar([grupo, asa(), boom, car()]); // a asa inteira atravessa os dois booms
  verdade("fuselagem com espelhar: dois corpos por boom, nomes com 2", limpo(e) && solidos().length === 1 + 2 + 4 && nomes(e, "car1").includes("car1:cima2") && nomes(e, "car1").includes("car1:cimaE2"), erros(e) + avisos(e) + solidos().length);
  const v = cauda({ papel: "v", espelhar: true, pose: pose(780, 20, 0, 35) }), rv = rodar([grupo, fus(), v, carDer()]), mv = doMotor(carDer(), v, fus());
  verdade("asa espelhada: um corpo por lado, nomes com M", limpo(rv) && mv.solidos.length === 2 && nomes(rv, "car2").includes("car2:cima") && nomes(rv, "car2").includes("car2:cimaM"), avisos(rv) + nomes(rv, "car2").join());
  const rev = fus({ modo: "revolucao", perfil: perfilNaca("0015"), comprimento: 700, diametro: 105, secoes: [] });
  const rr = rodar([grupo, asa(), rev, car()]);
  verdade("fuselagem por revolução", limpo(rr) && solidos().length === 4, erros(rr) + avisos(rr));
}

// ---------- partes guardadas ----------
const aviao = (): Feature[] => [grupo, asa(), cauda(), fus(), car(), carDer()];
/** troca campos de um recurso do avião */
const com = (id: string, g: object, fs = aviao()) => fs.map((f) => (f.id === id ? ({ ...f, ...g } as Feature) : f));
if (GRUPO === "3") {
  const r = rodar(aviao());
  verdade("avião com duas carenagens", limpo(r) && refeitas() === "asa1,der1,fus1,car1,car2" && solidos().length === 6, erros(r) + avisos(r));
  rodar(aviao());
  verdade("nada mudou: tudo pronto", refeitas() === "" && contagemPartes().malhas.length === 0);
  rodar(com("asa1", { incidencia: 2 }));
  verdade("mudar a asa: ela e a carenagem dela", refeitas() === "asa1,car1" && contagemPartes().malhas.join() === "asa1,car1", JSON.stringify(contagemPartes()));
  rodar(aviao());
  rodar(com("der1", { pose: pose(775, 20, 0, 90) }));
  verdade("mover a deriva: ela e a carenagem dela", refeitas() === "der1,car2", refeitas());
  rodar(aviao());
  rodar(com("fus1", { pose: pose(0, 2) }));
  verdade("mudar a fuselagem: ela e as duas carenagens, nenhuma asa", refeitas() === "fus1,car1,car2", refeitas());
  rodar(aviao());
  rodar(com("asa1", { nome: "Asa principal" }));
  verdade("trocar só o nome: nada refaz", refeitas() === "", refeitas());
  const inteiro = rodar(com("asa1", { incidencia: 2 }));
  esquecerPartes();
  const zero = rodar(com("asa1", { incidencia: 2 }));
  verdade("igual à reconstrução do zero", inteiro.volume === zero.volume && nomes(inteiro, "car1").join() === nomes(zero, "car1").join() && inteiro.malha!.vertices.length === zero.malha!.vertices.length);
}

// ---------- falha isolada e parte que falta ----------
if (GRUPO === "2") {
  const base = rodar(aviao()), n = solidos().length;
  /** a aeronave continua sem erro, sem os corpos tirados, e o aviso está só na carenagem */
  const falta = (nome: string, fs: Feature[], corpos: number, id: string, texto: RegExp, comErro = false) => {
    const r = rodar(fs), ids = (r.avisos ?? []).map((a) => a.id).filter((x) => x.startsWith("car"));
    verdade(nome, (comErro || !erros(r)) && solidos().length === corpos && ids.length > 0 && ids.every((x) => id.includes(x)) && texto.test(avisos(r)), `${solidos().length} corpos; ${erros(r)} ${avisos(r)}`);
    return r;
  };
  falta("raio zero: aviso, e o resto continua", com("car1", { automatica: false, raio: 0 }), n - 2, "car1", /raio precisa ser maior que zero/);
  falta("raio grande demais: aviso com o motivo", com("car1", { automatica: false, raio: 500 }), n - 2, "car1", /Carenagem: /);
  falta("asa fora da altura da fuselagem", com("asa1", { pose: pose(230, 58) }), n - 2, "car1", /altura da fuselagem/);
  falta("asa que não encosta", com("asa1", { pose: pose(230, 0, 90), inteira: false }), n - 2, "car1", /não encosta na fuselagem/);
  const ext = falta("fuselagem que falha: o erro é dela, as carenagens avisam e as asas ficam", com("fus1", { modo: "extrusao" }), 2, "car1 car2", /Fuselagem1 está com erro/, true);
  verdade("… um erro só", ext.erros.length === 1 && ext.erros[0].id === "fus1", erros(ext));
  falta("asa que falha: só a carenagem dela some", com("asa1", { estacoes: [] }), 3, "car1", /está com erro/, true);
  falta("asa suprimida", com("asa1", { suprimida: true }), 3, "car1", /Asa1 está suprimida/);
  falta("fuselagem suprimida: as duas avisam", com("fus1", { suprimida: true }), 2, "car1 car2", /Fuselagem1 está suprimida/);
  const volta = rodar(aviao());
  verdade("reativada: volta igual", limpo(volta) && volta.volume === base.volume);
  falta("asa excluída", aviao().filter((f) => f.id !== "asa1"), 3, "car1", /asa dela não foi encontrada/);
  falta("carenagem antes da asa na árvore", [grupo, car(), asa(), fus()], 2, "car1", /Asa1 está depois dela/);
  falta("asa fora da aeronave", com("asa1", { aeronave: undefined }), n - 2, "car1", /não é da mesma aeronave/);
  falta("sem asa escolhida", com("car1", { asa: "" }), n - 2, "car1", /escolha a asa/);
  falta("asa suave de três estações", com("asa1", { transicao: "suave", estacoes: asa({}, [{ corda: 150, posicao: 0 }, { corda: 130, posicao: 150 }, { corda: 100, posicao: 300 }]).estacoes }), n - 2, "car1", /transição suave/);
  rodar(aviao());
  const sup = rodar(com("car1", { suprimida: true }));
  verdade("carenagem suprimida: some sem aviso", limpo(sup) && solidos().length === n - 2);
  rodar(aviao());
  verdade("reativada: vem da memória", refeitas() === "", refeitas());
  const g = rodar(com("aer1", { suprimida: true }));
  verdade("grupo suprimido: some tudo, sem aviso", limpo(g) && !g.volume);
  verdade("excluir a asa leva a carenagem dela junto (dependente)", filhosDe(aviao(), "asa1").map((f) => f.id).join() === "car1" && filhosDe(aviao(), "fus1").map((f) => f.id).join() === "car1,car2");
  const doc = { ...documentoVazio(), features: aviao() };
  excluirRecursos(doc, new Set(["asa1", "car1"]));
  const x = rodar(doc.features);
  verdade("asa e carenagem excluídas: sem aviso, memória solta", limpo(x) && solidos().length === 3 && contagemPartes().guardadas === 3, JSON.stringify(contagemPartes()));
  // o nome dado pelo usuário não pode virar outra mensagem ("cut", "shell"…)
  falta("nome estranho na asa aparece como é", com("asa1", { nome: "Shell cut", suprimida: true }), 3, "car1", /Shell cut está suprimida/);
}

// ---------- peça inserida, STEP e STL ----------
if (GRUPO === "3") {
  const r = rodar(aviao()), n = solidos().length, vol = r.volume!;
  // o arquivo sai com a aeronave unida (A12): um corpo, com o volume da massa
  const unida = massaDaPeca().volume;
  const step = await exportar("step").arrayBuffer(), lido = (await importSTEP(new Blob([step]))) as Shape3D;
  verdade("STEP: a aeronave unida, um corpo válido com o volume da massa", listarSolidos(lido).length === 1 && verificar(lido).valida && perto(volumeFino(lido), unida, 1e-4) && unida < vol, `${listarSolidos(lido).length} corpo(s) de ${n} na tela, ${volumeFino(lido).toFixed(0)} e ${unida.toFixed(0)}`);
  const ins = { ...(novaFeature("inserirPeca", 1) as FeatureInserirPeca), id: "ins1", nomeArquivo: "Avião", features: aviao() };
  const pi = rodar([ins]);
  verdade("peça inserida: a mesma aeronave, com as carenagens", !erros(pi) && solidos().length === n && perto(pi.volume!, vol, 1e-6), erros(pi));
  // o STL sai sempre fino (0,01 mm): num boom só, para não levar 20 s com um milhão de triângulos
  rodar([grupo, asa(), { ...boom, espelhar: false }, car()]);
  const va = massaDaPeca().volume;
  const dv = new DataView(await exportar("stl").arrayBuffer()), nt = dv.getUint32(80, true), arestas = new Map<string, number>();
  let v = 0;
  for (let i = 0; i < nt; i++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((c) => dv.getFloat32(84 + 50 * i + 12 + 12 * k + 4 * c, true)));
    v += (p[0][0] * (p[1][1] * p[2][2] - p[1][2] * p[2][1]) + p[0][1] * (p[1][2] * p[2][0] - p[1][0] * p[2][2]) + p[0][2] * (p[1][0] * p[2][1] - p[1][1] * p[2][0])) / 6;
    const c = p.map((q) => q.map((z) => Math.round(z * 1e3)).join());
    for (let k = 0; k < 3; k++) { const a = [c[k], c[(k + 1) % 3]].sort().join("/"); arestas.set(a, (arestas.get(a) ?? 0) + 1); }
  }
  const soltas = [...arestas.values()].filter((q) => q % 2).length;
  verdade("STL: malha fechada, mesmo volume", dv.byteLength === 84 + 50 * nt && nt > 0 && soltas === 0 && perto(v, va, 0.002), `${nt} triângulos, ${soltas} arestas soltas, ${v.toFixed(0)} × ${va.toFixed(0)}`);
}

// ---------- asa guiada por curvas ----------
if (GRUPO === "4") {
  /** curva no plano Superior; pontos = [z, x] da asa, antes da pose */
  const curva = (id: string, tipo: "spline" | "linhas", pts: [number, number][]): FeatureEsboco => {
    const e = novoEsboco(id === "ata" ? 1 : 2, { tipo: "plano", plano: "XZ", deslocamento: 0 }), ids = pts.map(([z, x]) => op.ponto(e, { x, y: -z }));
    if (tipo === "spline") op.spline(e, ids);
    else ids.slice(1).forEach((b, i) => op.linha(e, ids[i], b));
    return { ...e, id };
  };
  const guiada = asa({ guiada: true, curvaAtaque: { tipo: "esboco", id: "ata" }, curvaFuga: { tipo: "esboco", id: "fug" } });
  const reta = (fuga: number) => [curva("ata", "linhas", [[0, 0], [300, 30]]), curva("fug", "linhas", [[0, 150], [300, fuga]])];
  const vol = (n: number) => solidos().slice(-n).reduce((v, s) => v + volumeFino(s), 0);
  const tab = rodar([grupo, asa(), fus(), car()]), vt = vol(2);
  const g = rodar([...reta(130), grupo, guiada, fus(), car()]), vg = vol(2);
  verdade("curvas retas: válida e igual à da asa por tabela", limpo(tab) && limpo(g) && !!g.asas?.asa1 && solidos().length === 4 && verificar(pecaAtual()!).valida && perto(vg, vt, 1e-3) && nomes(g, "car1").join() === nomes(tab, "car1").join(), `${vg.toFixed(1)} × ${vt.toFixed(1)} ${erros(g)}${avisos(g)}`);
  verdade("… com o mesmo raio e a mesma cauda", perto(g.carenagens!.car1.raio, tab.carenagens!.car1.raio, 1e-3) && perto(g.carenagens!.car1.cauda, tab.carenagens!.car1.cauda, 1e-3), JSON.stringify(g.carenagens));
  const m = rodar([...reta(110), grupo, guiada, fus(), car()]);
  verdade("mudar a curva: refaz a asa e a carenagem, não a fuselagem", limpo(m) && refeitas() === "asa1,car1" && Math.abs(vol(2) / vg - 1) > 1e-4, refeitas());

  // planta elíptica por spline: 1/4 de elipse em cada bordo, corda 160 na raiz
  const elipse = (lado: 1 | -1) => Array.from({ length: 25 }, (_, i): [number, number] => [320 * Math.sin((Math.PI / 48) * i), 80 + lado * 80 * Math.cos((Math.PI / 48) * i)]);
  const t = performance.now(), r = rodar([curva("ata", "spline", elipse(-1)), curva("fug", "spline", elipse(1)), grupo, guiada, fus(), car()]), ms = performance.now() - t;
  verdade("elíptica: asa, fuselagem e um corpo por lado, tudo válido", limpo(r) && solidos().length === 4 && verificar(pecaAtual()!).valida, `${erros(r)}${avisos(r)} ${r.asas?.asa1?.estacoes.length} estações, ${ms.toFixed(0)} ms`);
  const [sa, sf, ...cs] = solidos();
  const folgas = cs.flatMap((c) => { const q = new DistanceQuery(c), d = [sa, sf].map((s) => (s ? q.distanceTo(s) : NaN)); q.delete(); return d; });
  verdade("… cada corpo encosta na asa e na fuselagem", folgas.length === 4 && folgas.every((d) => d < 0.05), folgas.map((d) => d.toFixed(4)).join());
  verdade("… tamanho pela corda no encontro: 8 % e 15 %", !!r.carenagens?.car1 && perto(r.carenagens.car1.raio, 12.8, 0.05) && perto(r.carenagens.car1.cauda, 24, 0.05), JSON.stringify(r.carenagens));
}

// ---------- automática do grupo, com a asa que se afasta ----------
if (GRUPO === "4") {
  const doc = { ...documentoVazio(), features: [grupo, asa(), cauda(), fus()] as Feature[] };
  const novas = inserirCarenagens(doc), r = rodar(doc.features), ids = novas.map((c) => c.id);
  verdade("automática: uma carenagem por asa, tudo válido", limpo(r) && ids.length === 2 && solidos().length === 6 && verificar(pecaAtual()!).valida && ids.every((id) => !!r.carenagens?.[id]), `${ids.join()} ${erros(r)}${avisos(r)}`);
  const mao = rodar(aviao());
  verdade("… igual à criada à mão", perto(r.volume!, mao.volume!, 1e-9), `${r.volume} × ${mao.volume}`);
  const longe = doc.features.map((f) => (f.id === "asa1" ? asa({ pose: pose(230, 0, 90), inteira: false }) : f));
  const dl = { ...doc, features: longe }, criadas = inserirCarenagens(dl).length, l = rodar(dl.features);
  const doPar = novas.find((c) => c.asa === "asa1")!.id;
  verdade("asa que se afasta: a carenagem fica na árvore, com aviso e sem corpo", criadas === 0 && dl.features.some((f) => f.id === doPar) && !erros(l) && l.avisos.length === 1 && l.avisos[0].id === doPar && /não encosta na fuselagem/.test(avisos(l)) && !l.carenagens?.[doPar] && !nomes(l, doPar).length && solidos().length === 4 && verificar(pecaAtual()!).valida, `${solidos().length} corpos; ${erros(l)}${avisos(l)}`);
  const volta = rodar(doc.features);
  verdade("a asa volta: a carenagem volta igual", limpo(volta) && volta.volume === r.volume && solidos().length === 6, avisos(volta));
  // excluir cada parte, com o que sai junto: a reconstrução não reclama de nada
  for (const id of ["fus1", "asa1", "der1", ...doc.features.filter((f) => f.tipo === "carenagem").map((f) => f.id)]) {
    const d = { ...documentoVazio(), features: copia(doc.features) };
    excluirDaAeronave(d, new Set([id, ...saiComAParte(d.features, id).map((f) => f.id)]));
    const x = rodar(d.features);
    verdade(`excluir ${id}: reconstrói sem erro nem aviso e nada volta sozinho`, limpo(x) && d.features.length < doc.features.length && !inserirCarenagens(d).length, `${erros(x)} ${avisos(x)}`);
  }
  verdade("Aeronave vazia: sem erro", limpo(rodar([grupo])));
}

if (falhas) console.error(`${falhas} falha(s) no grupo ${GRUPO}`);
process.exit(falhas ? 1 : 0);
