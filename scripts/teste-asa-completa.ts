// Aeronave, fatias A10 e A11 (docs/funcional/aeronave.md §5 e §6): superfícies móveis e winglet ligados na Asa. Asa sem
// os campos igual à de antes, partes guardadas (só a móvel refaz ao mudar a deflexão), volumes por outra conta, folga
// medida com a peça no lugar (pose, giro, cópia espelhada, curvas), extremos, falha isolada, carenagem, STEP, STL e
// salvar e abrir.
import opencascade from "replicad-opencascadejs";
import { getOC, importSTEP, measureDistanceBetween, setOC, type Shape3D } from "replicad";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { idEstacao, montarAsa, usarPerfil, type AsaGuiada } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import type { FeatureCarenagem, FeatureFuselagem, Superficie, TipoSuperficie, Winglet } from "../src/aeronave/tipos";
import { montarWinglet } from "../src/aeronave/winglet";
import { corposDaAsa, solidoAsa, type SolidoAsa } from "../src/kernel/asa";
import { asaCompleta, deflexaoDaMovel, esquecerCortadas, movelNaAsa, semDeflexao, type AsaCompleta } from "../src/kernel/asaCompleta";
import { verificar, volumeCentro, volumeFino } from "../src/kernel/avaliar";
import { solidoCarenagem, tirarTrecho } from "../src/kernel/carenagem";
import { contagemPartes, esquecerPartes } from "../src/kernel/partes";
import { exportar, pecaAtual, regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { documentoVazio, novaFeature, validarDocumento, type EstacaoAsa, type Feature, type FeatureAsa, type FeatureInserirPeca, type ParamAsa } from "../src/model";
import { daMalha } from "./malha-fechada";

// sem argumento, roda os grupos ao mesmo tempo, cada um com o próprio kernel; "arvore", "lugar"… roda só aquele
const GRUPOS: Record<string, () => Promise<void> | void> = { arvore, extremos, lugar, curvas, winglet, carenagem, arquivo };
const GRUPO = process.argv[2];
if (!GRUPO) {
  const t0 = performance.now(), codigos = await Promise.all(Object.keys(GRUPOS).map((g) => new Promise<number>((fim) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], g]);
    let texto = "";
    for (const q of [p.stdout, p.stderr]) q.on("data", (d) => { texto += d; });
    p.on("close", (c) => { console.log(`— ${g}\n${texto.trim()}`); fim(c ?? 1); });
  })));
  const ruins = codigos.filter(Boolean).length;
  console.log(ruins ? `\n${ruins} grupo(s) com falha` : `\nAsa completa: tudo certo em ${((performance.now() - t0) / 1000).toFixed(0)} s`);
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
const textos = (l: { id: string; mensagem: string }[] | undefined) => (l ?? []).map((e) => `${e.id}: ${e.mensagem}`).join(" | ");
const limpo = (r: R) => !r.erros.length && !r.avisos.length;
const nomes = (r: R) => (r.topologia?.faces ?? []).map((f) => f.nome ?? "?");
const rodar = (fs: Feature[]) => regenerar(copia(fs), 0.2);
const solidos = () => listarSolidos(pecaAtual()!) as Shape3D[];
const boa = (s: Shape3D) => verificar(s).valida && listarSolidos(s).length === 1;
const refeitas = () => contagemPartes().refeitas.map((x) => x.replace("asa1#", "")).join();
const perto = (a: number, b: number, rel: number) => Math.abs(a / b - 1) <= rel;
const brep = (s: Shape3D) => (getOC() as any).BRepToolsWrapper.Write(s.wrapped) as string;
const pose = (x = 0, y = 0, z = 0, giro = 0) => ({ x, y, z, giro });

type Linha = Partial<EstacaoAsa> & { naca?: string };
const RETA: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 20 }];
function asa(geral: Partial<FeatureAsa> = {}, linhas = RETA): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", aeronave: "aer1", mesclar: false, ...geral }, base = f.estacoes[0];
  f.estacoes = [];
  linhas.forEach(({ naca = "2412", ...l }) => {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), perfil: 1, ...l });
    f.perfis = [{ id: 1, ...perfilNaca(naca) }];
  });
  return f;
}
const sup = (id: number, tipo: TipoSuperficie, de: number, ate: number, mais: Partial<Superficie> = {}): Superficie =>
  ({ id, tipo, de, ate, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: tipo === "aileron" ? "contrario" : "igual", ...mais });
const FLAP = sup(1, "flap", 50, 225, { deflexao: 20 }), AILERON = sup(2, "aileron", 250, 450, { deflexao: 15 });
const W = (mais: Partial<Winglet> = {}): Winglet => ({ forma: "inclinado", altura: 80, inclinacao: 80, raio: 25, enflechamento: 20, cordaPonta: 60, torcao: 0, perfil: 1, ...mais });
const grupo = { ...novaFeature("aeronave", 1), id: "aer1", carenagemAutomatica: false } as Feature;

interface Pronta { a: AsaCompleta; moveis: { item: string; deflexao: number; copia: boolean; r: SolidoAsa }[]; ms: number }
function gerar(p: ParamAsa, guiada?: AsaGuiada): Pronta {
  const t = performance.now(), a = asaCompleta(p, guiada);
  const moveis = a.moveis.map((m) => ({ item: m.item, copia: m.copia, deflexao: deflexaoDaMovel(p, m), r: movelNaAsa(p, m, a.winglets) }));
  return { a, moveis, ms: performance.now() - t };
}

/**
 * Sólidos, nomes, volume e folga com tudo no lugar. O volume vem de outra conta (asa sem nada − aberturas pela integral
 * dos cortes + winglet pela integral das seções). A folga é medida entre a móvel girada e o corpo dela: pose, lado ou
 * cópia trocados a mudam.
 */
function conferir(nome: string, p: ParamAsa, itens: string, guiada?: AsaGuiada): Pronta {
  const x = gerar(p, guiada), { a, moveis } = x, avisos = [...a.avisos, ...moveis.flatMap((m) => m.r.avisos)].filter((t) => !t.startsWith("Transição suave")), corpos = corposDaAsa(a), lados = p.inteira ? 2 : 1;
  verdade(`${nome}: móveis ${itens || "nenhuma"}, sem aviso`, moveis.map((m) => m.item).join() === itens && !avisos.length, `(${x.ms.toFixed(0)} ms) ${avisos.join(" | ")}`);
  verdade(`${nome}: tudo válido, um corpo cada`, corpos.length === (p.espelhar ? 2 : 1) && [...corpos.map((c) => c.solido), ...moveis.map((m) => m.r.solido)].every(boa));
  const semNada = volumeFino(solidoAsa({ ...p, pose: undefined, espelhar: false }, guiada).solido);
  const deUmLado = a.moveis.filter((m) => !m.espelhada && !m.copia), aberto = deUmLado.reduce((s, m) => s + m.geometria.volumeAbertura, 0), lamina = p.winglet ? montarWinglet(p, p.winglet, guiada).volume : 0;
  const teorico = semNada + lados * (lamina - aberto);
  verdade(`${nome}: volume da asa pela outra conta`, corpos.every((c) => perto(volumeFino(c.solido), teorico, 3e-4)), corpos.map((c) => volumeFino(c.solido).toFixed(0)).join(" e ") + ` × ${teorico.toFixed(0)} mm³`);
  verdade(`${nome}: volume das móveis pela outra conta`, x.a.moveis.every((m, i) => perto(volumeFino(moveis[i].r.solido), m.geometria.volumeMovel, 3e-3)));
  verdade(`${nome}: toda face com nome`, a.faces.length === corpos.reduce((s, c) => s + c.solido.faces.length, 0) && moveis.every((m) => m.r.faces.length === m.r.solido.faces.length));
  const folgas = moveis.map((m, i) => measureDistanceBetween(m.r.solido, corpos.find((c) => c.copia === m.copia)!.solido) / a.moveis[i].geometria.sup.folga);
  verdade(`${nome}: folga mantida com tudo no lugar`, folgas.every((f) => f > 0.95 && f < 1.05), folgas.map((f) => f.toFixed(3)).join(" "));
  return x;
}
/** Quanto o centro da móvel sobe (mm) por causa da deflexão. */
const sobe = (p: ParamAsa, x: Pronta, i: number) =>
  volumeCentro(x.moveis[i].r.solido).centro[1] - volumeCentro(movelNaAsa(p, x.a.moveis[i], [], 0).solido).centro[1];

function arvore() {
  // sem os campos: a mesma asa e a mesma chave
  const p = asa(), s = solidoAsa(p), c = asaCompleta(p);
  verdade("sem superfícies nem winglet: mesmo BREP e nomes", brep(s.solido) === brep(c.solido) && s.faces.map((f) => f.entidade).join() === c.faces.map((f) => f.entidade).join() && !c.moveis.length);
  verdade("sem superfícies: os dados da chave são os do recurso", semDeflexao(p) === p && semDeflexao({ ...p, winglet: W() }).winglet!.altura === 80);

  const fs = (a: Partial<FeatureAsa>) => [grupo, asa(a)];
  const medir = (nome: string, a: Partial<FeatureAsa>, espera: string) => {
    const t = performance.now(), r = rodar(fs(a)), ms = performance.now() - t, f = refeitas();
    verdade(`${nome}: refaz ${espera || "nada"}`, f === espera && !r.erros.length, `(${ms.toFixed(0)} ms) ${f === espera ? "" : f} ${textos(r.erros)}`);
    return r;
  };
  const r0 = medir("primeira vez", { superficies: [FLAP, AILERON] }, "asa1,flap1,flap1E,aileron2,aileron2E");
  verdade("cinco corpos, sem aviso", r0.corpos?.length === 5 && limpo(r0) && r0.corpos.every((x) => x.recurso === "asa1"), textos(r0.avisos));
  verdade("curso livre de cada uma no resultado", r0.superficies!.asa1.map((x) => x.id).join() === "1,2" && r0.superficies!.asa1.every((x) => x.livre[0] < -45 && x.livre[1] > 45), JSON.stringify(r0.superficies));
  const n0 = nomes(r0);
  verdade("faces nomeadas na árvore", !n0.includes("?") && ["asa1:flap1:nariz", "asa1:flap1E:nariz", "asa1:flap1:berco", "asa1:aileron2:extradorso2"].every((x) => n0.includes(x)));
  medir("de novo", { superficies: [FLAP, AILERON] }, "");
  medir("deflexão do flap", { superficies: [{ ...FLAP, deflexao: 35 }, AILERON] }, "flap1,flap1E");
  medir("lado oposto do aileron", { superficies: [{ ...FLAP, deflexao: 35 }, { ...AILERON, ladoOposto: "igual" }] }, "aileron2E");
  // fechada, a pele da móvel fica na mesma superfície da asa: o nome não pode virar o da asa
  const rf = medir("tudo fechado", { superficies: [{ ...FLAP, deflexao: 0 }, { ...AILERON, deflexao: 0 }] }, "flap1,flap1E,aileron2,aileron2E");
  verdade("fechadas, as faces mantêm os nomes", nomes(rf).sort().join() === [...n0].sort().join());
  const r1 = medir("corda do flap", { superficies: [{ ...FLAP, corda: 28 }, AILERON] }, "asa1,flap1,flap1E,aileron2,aileron2E");
  esquecerPartes();
  esquecerCortadas();
  const r2 = rodar(fs({ superficies: [{ ...FLAP, corda: 28 }, AILERON] }));
  verdade("pelas partes = tudo de novo: malha, nomes e volume", r1.volume === r2.volume && nomes(r1).join() === nomes(r2).join() && r1.malha!.vertices.length === r2.malha!.vertices.length && r1.malha!.vertices.every((v, i) => v === r2.malha!.vertices[i]));
  const t0 = performance.now(), movida = asa({ pose: pose(0, 30, 0, 4), superficies: [FLAP, AILERON], winglet: W() });
  asaCompleta(movida);
  const t1 = performance.now(), b1 = asaCompleta({ ...movida, nome: "outro", pose: pose(9, 30, 0, 4) }), t2 = performance.now();
  esquecerCortadas();
  const b2 = asaCompleta({ ...movida, pose: pose(9, 30, 0, 4) });
  verdade("mover não repete o corte, e dá a mesma asa", t2 - t1 < (t1 - t0) / 4 && perto(volumeFino(b1.solido), volumeFino(b2.solido), 1e-10) && b1.solido.boundingBox.bounds.flat().every((v, i) => Math.abs(v - b2.solido.boundingBox.bounds.flat()[i]) < 1e-6) && b1.faces.map((f) => f.entidade).join() === b2.faces.map((f) => f.entidade).join() && b1.faces.length === b1.solido.faces.length, `(${(t1 - t0).toFixed(0)} → ${(t2 - t1).toFixed(0)} ms; volume ${volumeFino(b1.solido) / volumeFino(b2.solido) - 1})`);
  const tortas = { ...movida, winglet: W({ raio: 1 }) };
  verdade("mover repete os avisos", asaCompleta(tortas).avisos.join() === asaCompleta({ ...tortas, pose: pose(1) }).avisos.join() && asaCompleta(tortas).avisos.length === 1);
  medir("mover a asa leva as móveis", { pose: pose(0, 30), superficies: [{ ...FLAP, corda: 28 }, AILERON] }, "asa1,flap1,flap1E,aileron2,aileron2E");
  medir("mover de novo, sem recortar", { pose: pose(5, 30), superficies: [{ ...FLAP, corda: 28 }, AILERON] }, "asa1,flap1,flap1E,aileron2,aileron2E");
  verdade("incluir superfícies mantém os nomes da asa", ["asa1:extradorso2", "asa1:intradorso2", "asa1:ponta", "asa1:extradorsoE2", "asa1:pontaE"].every((x) => nomes(r1).includes(x)));
  // fora de uma Aeronave (sem partes guardadas) dá o mesmo
  const rs = rodar([{ ...asa({ superficies: [{ ...FLAP, corda: 28 }, AILERON] }), aeronave: undefined }]);
  verdade("Asa solta: o mesmo resultado", limpo(rs) && perto(rs.volume!, r1.volume!, 1e-9) && nomes(rs).join() === nomes(r1).join());
  // peça inserida em outra: sem partes nem registro
  const ins = { ...(novaFeature("inserirPeca", 1) as FeatureInserirPeca), id: "ins1", features: copia(fs({ superficies: [FLAP] })), mesclar: false };
  const ri = rodar([ins]);
  verdade("peça inserida leva a asa e as móveis", !ri.erros.length && ri.corpos?.length === 3, textos(ri.erros));
}

function extremos() {
  const caso = (nome: string, s: Superficie[], itens: string) => conferir(nome, asa({ inteira: true, superficies: s }), itens);
  const ITENS = "flap1,flap1E,aileron2,aileron2E";
  caso("fim da faixa garantida", [{ ...FLAP, deflexao: 45 }, { ...AILERON, deflexao: 30 }], ITENS);
  caso("limite: ±60°, o nariz cresce", [{ ...FLAP, deflexao: 60 }, { ...AILERON, deflexao: -60 }], ITENS);
  const p = asa({ superficies: [FLAP, AILERON] }), a = asaCompleta(p), [m] = a.moveis, d = m.geometria.livre[1];
  const dentro = movelNaAsa(p, m, [], d - 1), fora = movelNaAsa(p, m, [], d + 1);
  verdade("além do curso livre: aviso, e encosta mesmo", !dentro.avisos.length && measureDistanceBetween(dentro.solido, a.solido) > 0 && /curso livre/.test(fora.avisos.join()) && measureDistanceBetween(fora.solido, a.solido) < 1e-3, fora.avisos.join());

  // falha isolada, cada tipo
  const r = rodar([grupo, asa({ superficies: [{ ...FLAP, ate: 700 }, AILERON], winglet: W({ raio: 1 }) })]), t = textos(r.avisos);
  verdade("flap fora da asa e winglet de raio pequeno: a asa e o aileron saem", !r.erros.length && r.corpos?.length === 3 && r.avisos.length === 2 && /Flap 1: .*700 mm.*A asa ficou sem ele/.test(t) && /sem o winglet: o raio/.test(t), t);
  const q = rodar([grupo, asa({ superficies: [{ ...FLAP, deflexao: 80 }, sup(3, "flapFowler", 300, 400)] })]), tq = textos(q.avisos);
  verdade("deflexão fora do limite recusada com o motivo; o Fowler ao lado sai", !q.erros.length && q.corpos?.length === 3 && q.avisos.length === 1 && /−60° a 60°/.test(tq), `${q.corpos?.length} corpos; ${tq}`);
  const n = rodar([grupo, asa({ superficies: [{ ...FLAP, de: null as never }, { ...AILERON, corda: "x" as never }] })]);
  verdade("medida que não é número: recusadas", n.corpos?.length === 1 && n.avisos.length === 2 && n.avisos.every((x) => /não é número/.test(x.mensagem)), textos(n.avisos));
}

function lugar() {
  const dois = { superficies: [FLAP, AILERON], winglet: W() }, I = "flap1,flap1E,aileron2,aileron2E";
  const p = asa({ ...dois, incidencia: 2, pose: pose(300, 40, 0, 6) }), x = conferir("asa inteira com os dois, pose e giro", p, I);
  verdade("flap desce dos dois lados; aileron desce de um e sobe do outro", sobe(p, x, 0) < -1 && sobe(p, x, 1) < -1 && sobe(p, x, 2) < -1 && sobe(p, x, 3) > 1, x.moveis.map((m, i) => `${m.item} ${sobe(p, x, i).toFixed(1)}`).join(", "));
  const v = asa({ ...dois, inteira: false, espelhar: true, pose: pose(300, 40, 12, 35) }), y = conferir("meia asa espelhada, giro 35°", v, "flap1,flap1M,aileron2,aileron2M");
  verdade("cópia: flap igual, aileron ao contrário", y.moveis.map((m) => m.deflexao).join() === "20,20,15,-15" && sobe(v, y, 0) < -1 && sobe(v, y, 1) < -1 && sobe(v, y, 2) < -1 && sobe(v, y, 3) > 1);
  const [c0, c1] = [0, 1].map((i) => volumeCentro(y.moveis[i].r.solido).centro);
  verdade("cópia do flap: reflexo do original em Z = 0", Math.hypot(c0[0] - c1[0], c0[1] - c1[1], c0[2] + c1[2]) < 1e-4 && c0[2] > 12);
  verdade("nomes da cópia terminam em M", y.moveis[1].r.faces.every((f) => /^flap1:.*M$/.test(f.entidade)) && y.a.faces.some((f) => f.entidade === "flap1:bercoM"));
  const r = rodar([grupo, v]), n = nomes(r);
  verdade("espelhada pela árvore: seis corpos, toda face com nome", limpo(r) && r.corpos?.length === 6 && !n.includes("?") && n.includes("asa1:wingletPontaM"), textos([...r.erros, ...r.avisos]));
  const dv = asa({ inteira: false, vertical: true, superficies: [sup(1, "leme", 20, 460, { corda: 40, deflexao: 25 })], winglet: W({ forma: "placa", altura: 60 }), pose: pose(500, 10) }, RETA.map((l) => ({ ...l, naca: "0010" })));
  const z = conferir("deriva em pé com leme e placa", dv, "leme1");
  verdade("deriva em pé: o leme fica na vertical", z.moveis[0].r.solido.boundingBox.bounds[1][1] > 440);
}

function curvas() {
  const base = asa({ guiada: true, inteira: false, superficies: [FLAP, AILERON], winglet: W() });
  const linhas: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 175, posicao: 230, recuo: 6, altura: 5 }, { corda: 120, posicao: 500, recuo: 30, altura: 20 }];
  const estacoes = montarAsa(asa({}, linhas)).estacoes, guiada = (lado: 1 | -1): AsaGuiada => ({ estacoes, lado, desvio: 0, limite: null, avisos: [] });
  for (const lado of [1, -1] as const) {
    const x = conferir(`por curvas, lado ${lado}`, base, "flap1,aileron2", guiada(lado));
    verdade(`por curvas, lado ${lado}: do lado certo, e positivo desce a fuga`, volumeCentro(x.moveis[0].r.solido).centro[2] * lado > 50 && sobe(base, x, 0) < -1 && sobe(base, x, 1) < -1);
  }
  const m = { ...base, espelhar: true, pose: pose(0, 0, -5, 0) }, y = conferir("por curvas no lado −Z, espelhada", m, "flap1,flap1M,aileron2,aileron2M", guiada(-1));
  verdade("por curvas espelhada: aileron ao contrário na cópia", sobe(m, y, 2) < -1 && sobe(m, y, 3) > 1);
  conferir("suave inteira, três estações, com os dois", asa({ transicao: "suave", superficies: [AILERON], winglet: W() }, linhas), "aileron2,aileron2E");
}

function winglet() {
  for (const [nome, w] of [["vertical", W({ forma: "vertical" })], ["duplo", W({ forma: "duplo", baixo: { altura: 40, inclinacao: 60 } })]] as const) conferir(`${nome} com aileron perto da ponta`, asa({ superficies: [{ ...AILERON, ate: 480 }], winglet: w }), "aileron2,aileron2E");
  const naPonta = rodar([grupo, asa({ superficies: [{ ...AILERON, ate: 500 }], winglet: W() })]);
  verdade("superfície até a ponta: fica ela, e o winglet sai com o motivo", naPonta.corpos?.length === 3 && naPonta.avisos.length === 1 && /sem o winglet: o aileron 2 vai até a ponta/.test(textos(naPonta.avisos)), textos(naPonta.avisos));
  const redonda = rodar([grupo, asa({ ponta: "arredondada", superficies: [AILERON], winglet: W() })]);
  verdade("ponta arredondada: aviso do winglet, superfície no lugar", redonda.corpos?.length === 3 && /ponta reta/.test(textos(redonda.avisos)), textos(redonda.avisos));
  // lâmina deitada por cima da asa: a móvel que sobe bate nela
  const p = asa({ inteira: false, espelhar: true, pose: pose(0, 0, 30), superficies: [{ ...AILERON, ate: 490, corda: 45, deflexao: -60 }], winglet: W({ inclinacao: 120, altura: 150, raio: 12, cordaPonta: 110, enflechamento: 0 }) });
  const a = asaCompleta(p), m = a.moveis[0], cima = (d: number) => movelNaAsa(p, m, a.winglets, d), dist = (d: number) => measureDistanceBetween(cima(d).solido, a.solido);
  verdade("winglet deitado sobre a asa: a 0° livre", !a.avisos.length && !cima(0).avisos.length, a.avisos.join());
  const g = [-15, -30, -45, -60].map((d) => ({ d, aviso: cima(d).avisos.some((t) => /winglet/.test(t)), encosta: dist(d) < 1e-3 }));
  verdade("winglet deitado: avisa onde encosta", m.geometria.livre[0] < -60 && g.every((q) => q.aviso === q.encosta) && g.some((q) => q.aviso) && g.some((q) => !q.aviso), JSON.stringify(g));
  // perfil do winglet guardado em `perfis`
  const f = asa({ winglet: W({ perfil: 7 }) });
  f.perfis.push({ ...f.perfis[0], id: 7, nome: "do winglet" });
  usarPerfil(f, 0, perfilNaca("0012"));
  usarPerfil(f, 1, perfilNaca("0012"));
  verdade("trocar o perfil das estações não apaga o do winglet", f.perfis.map((q) => q.id).join() === "7,8", f.perfis.map((q) => q.id).join());
}

function carenagem() {
  const fus = { ...(novaFeature("fuselagem", 1) as FeatureFuselagem), id: "fus1", aeronave: "aer1", secoes: [[0, 0, 0, 0], [60, 70, 60, 0], [200, 120, 100, 0], [450, 120, 100, 0], [650, 80, 60, 15], [900, 30, 16, 24]].map(([x, altura, largura, centroY], i) => ({ id: i + 1, x, altura, largura, centroY, canto: 0 })) } as FeatureFuselagem;
  const car = { ...(novaFeature("carenagem", 1) as FeatureCarenagem), id: "car1", aeronave: "aer1", asa: "asa1", fuselagem: "fus1", automatica: false, raio: 12, cauda: 20 };
  const fs = (s: Superficie[]) => [grupo, fus as Feature, asa({ superficies: s, pose: pose(200, 0) }), car as Feature];
  const longe = { ...FLAP, de: 100 }, r = rodar(fs([longe, AILERON]));
  verdade("carenagem com superfícies fora dela: sem aviso", limpo(r) && r.corpos?.length === 8 && Object.keys(r.carenagens!.car1).join() === "raio,cauda", `${r.corpos?.length} corpos ${textos([...r.erros, ...r.avisos])}`);
  rodar(fs([{ ...longe, deflexao: 5 }, AILERON]));
  verdade("deflexão não refaz a carenagem", refeitas() === "flap1,flap1E", refeitas());
  const d = rodar(fs([{ ...FLAP, de: 30 }, AILERON])), aviso = textos(d.avisos), ate = Number(/a partir de ([\d,]+) mm/.exec(aviso)?.[1].replace(",", "."));
  verdade("superfície dentro da carenagem: um aviso que diz onde começar", d.avisos.length === 1 && /^car1: Carenagem: o flap 1 entra/.test(aviso) && d.corpos?.length === 8, aviso);
  verdade("começando onde o aviso diz, ele some; 1 mm antes, não", limpo(rodar(fs([{ ...FLAP, de: ate }, AILERON]))) && rodar(fs([{ ...FLAP, de: ate - 1 }, AILERON])).avisos.length === 1);
  // a junção na raiz (A12) continua certa: tirar o trecho da asa cortada = da inteira menos as aberturas
  const p = asa({ superficies: [longe, AILERON], pose: pose(200, 0) }), c = solidoCarenagem(car, p, fus), a = asaCompleta(p), so = solidoAsa(p);
  const v = (x: SolidoAsa) => { const q = tirarTrecho(x.solido, x.faces, c.trechos); return { v: volumeFino(q.solido), ok: verificar(q.solido).valida, n: q.faces.length }; };
  const [cortada, inteira] = [v(a), v(so)], aberto = 2 * a.moveis.filter((m) => !m.espelhada).reduce((s, m) => s + m.geometria.volumeAbertura, 0);
  verdade("tirar o trecho da carenagem da asa cortada", cortada.ok && perto(cortada.v, inteira.v - aberto, 3e-4), `${cortada.v.toFixed(0)} × ${(inteira.v - aberto).toFixed(0)} mm³`);
}

async function arquivo() {
  const doc = { ...documentoVazio(), features: [grupo, asa({ inteira: false, espelhar: true, pose: pose(300, 40, 12, 35), superficies: [FLAP, { ...AILERON, posicao: undefined }], winglet: W() })] };
  const ida = copia(doc), volta = validarDocumento(copia(doc));
  verdade("salvar e abrir: nada muda", JSON.stringify(volta.features) === JSON.stringify(ida.features));
  const r = rodar(volta.features), antes = solidos().map(volumeFino);
  verdade("aberto: seis corpos", limpo(r) && antes.length === 6);
  const step = (await importSTEP(exportar("step"))) as Shape3D, l = listarSolidos(step) as Shape3D[];
  verdade("STEP reabre com os seis sólidos válidos e o mesmo volume", l.length === 6 && l.every((s) => verificar(s).valida) && l.every((s) => antes.some((v) => perto(volumeFino(s), v, 1e-5))));
  const malhas = solidos().map(daMalha);
  verdade("malha do STL fechada em cada corpo", malhas.every((m) => m.soltas === 0) && malhas.every((m, i) => perto(m.volume, antes[i], 5e-3)), malhas.map((m) => m.soltas).join());

  const torto = (a: object) => validarDocumento({ ...documentoVazio(), features: [grupo, { ...asa(), ...a }] } as never).features[1] as FeatureAsa;
  verdade("asa antiga abre sem ganhar campos", !("superficies" in torto({})) && !("winglet" in torto({})));
  verdade("campos que não são lista nem objeto somem", !("superficies" in torto({ superficies: "x" })) && !("winglet" in torto({ winglet: [1] })) && !("winglet" in torto({ winglet: null })));
  const s = torto({ superficies: [null, 3, { id: 1, tipo: "aileron", de: 10, ate: 90 }, { id: 1, tipo: 5, de: "a" }] }).superficies!;
  verdade("superfície incompleta ganha o neutro e número próprio", JSON.stringify(s) === JSON.stringify([
    { id: 1, tipo: "aileron", de: 10, ate: 90, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario" }, { id: 2, tipo: "", de: "a", corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "igual" }]), JSON.stringify(s));
  const w = torto({ winglet: { altura: 50, baixo: 3 } }).winglet!;
  verdade("winglet incompleto: neutro, e o motor diz o que falta", w.forma === "vertical" && w.perfil === 1 && w.raio === 25 && !("baixo" in w));
  const q = rodar([grupo, torto({ winglet: { altura: 50 }, superficies: [{ id: 1, tipo: 5, de: "a" }] })]);
  verdade("documento torto: a asa sai, com dois avisos", !q.erros.length && q.corpos?.length === 1 && q.avisos.length === 2, textos(q.avisos));

  // recursos por cima da asa pronta
  const nova = asa({ inteira: false, superficies: [FLAP], winglet: W() }), b = rodar([grupo, nova]), raiz = b.topologia!.faces.findIndex((f) => f.nome === "asa1:raiz"), face = b.topologia!.faces[raiz];
  const casca = rodar([grupo, nova, { ...(novaFeature("casca", 1) as Feature), id: "casca1", espessura: 1, faces: [{ tipo: "face", ass: face }] } as never]);
  console.log(`     casca sobre asa com flap e winglet (só registro): ${textos(casca.erros) || "sem erro"}, ${casca.corpos?.length} corpos, volume ${b.volume!.toFixed(0)} → ${casca.volume!.toFixed(0)}`);
  const ar = b.topologia!.arestas.findIndex((a) => Array.isArray(a.nome) && a.nome.includes("asa1:wingletPonta") && a.nome.includes("asa1:wingletExtradorso"));
  const filete = rodar([grupo, nova, { ...(novaFeature("filete", 1) as Feature), id: "fil1", raio: 0.4, itens: [{ tipo: "aresta", ass: b.topologia!.arestas[ar] }] } as never]);
  console.log(`     filete na ponta do winglet (só registro): ${textos([...filete.erros, ...filete.avisos]) || "sem erro"}, ${filete.corpos?.length} corpos, volume → ${filete.volume!.toFixed(0)}`);
}

await GRUPOS[GRUPO]();
if (falhas) process.exit(1);
