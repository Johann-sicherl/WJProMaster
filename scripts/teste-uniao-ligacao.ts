// Aeronave, fatia A12, ligação (docs/funcional/aeronave.md §6): a união na reconstrução, no arquivo e na massa, pelo
// caminho da árvore. Peça sem Aeronave não muda; união só ao exportar ou medir, reaproveitada; "sempre" com recurso
// depois; recusa e recurso sobre as partes viram aviso e a peça sai com os corpos separados; superfícies e winglet;
// tolerância do STL com a união recusada.
import opencascade from "replicad-opencascadejs";
import { getOC, importSTEP, setOC, type Shape3D } from "replicad";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { calcularCarenagem, leitorRegrado, medidasAutomaticas, poseDaAsa } from "../src/aeronave/carenagem";
import { carenagensQueFaltam } from "../src/aeronave/juncoes";
import { partesDoModelo, trocarCauda, type Parte } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { asaCompleta, movelNaAsa } from "../src/kernel/asaCompleta";
import { massa, volumeCentro } from "../src/kernel/avaliar";
import { contagemPartes } from "../src/kernel/partes";
import { exportar, exportarComAvisos, massaDaPeca, pecaAtual, regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { novaFeature, type Feature, type FeatureAsa } from "../src/model";

const GRUPO = process.argv[2], t0 = performance.now();
if (!GRUPO) {
  const codigos = await Promise.all(["1", "2", "3", "4", "5", "6", "7", "8"].map((g) => new Promise<number>((fim) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], g]);
    let texto = "";
    for (const q of [p.stdout, p.stderr]) q.on("data", (d) => { texto += d; });
    p.on("close", (c) => { console.log(texto.trim()); fim(c ?? 1); });
  })));
  const ruins = codigos.filter(Boolean).length;
  console.log(ruins ? `\n${ruins} grupo(s) com falha` : `\nLigação da união: tudo certo em ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(ruins ? 1 : 0);
}
const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (a: number, b: number, rel: number) => Math.abs(a / b - 1) <= rel;
const oc = getOC() as any;
const valido = (s: Shape3D) => new oc.BRepCheck_Analyzer(s.wrapped, true, false, false).IsValid(s.wrapped) as boolean;
const rodar = (fs: Feature[]) => regenerar(JSON.parse(JSON.stringify(fs)), 0.5);
const corpos = () => listarSolidos(pecaAtual()!);
const dizer = (l: { id: string; mensagem: string }[] = []) => l.map((a) => `${a.id}: ${a.mensagem}`).join(" | ");
const cron = <T,>(f: () => T): [T, number] => { const t = performance.now(), r = f(); return [r, performance.now() - t]; };
const seg = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

function arvore(partes: Parte[], unir: "aoExportar" | "sempre" = "aoExportar"): Feature[] {
  const fs = [{ ...novaFeature("aeronave", 1), id: "g", carenagemAutomatica: true, unir }, ...partes.map((p, i) => ({ ...p, id: `p${i}`, suprimida: false, aeronave: "g" }))] as Feature[];
  return [...fs, ...carenagensQueFaltam(fs).map((c, i) => ({ ...c.carenagem, id: `c${i}` }))];
}
const conv = (b = 250) => partesDoModelo("convencional", { envergadura: b });
const chamada = (fs: Feature[], nome: string) => fs.find((f) => f.nome === nome) as FeatureAsa;

async function lerStl(b: Blob) {
  const d = new DataView(await b.arrayBuffer()), n = d.getUint32(80, true), arestas = new Map<string, number>();
  let volume = 0;
  for (let i = 0; i < n; i++) {
    const q = Array.from({ length: 9 }, (_, k) => d.getFloat32(96 + 50 * i + 4 * k, true)), k = [0, 3, 6].map((j) => q.slice(j, j + 3).join());
    for (const [a, c] of [[0, 1], [1, 2], [2, 0]]) { const e = k[a] < k[c] ? `${k[a]} ${k[c]}` : `${k[c]} ${k[a]}`; arestas.set(e, (arestas.get(e) ?? 0) + (k[a] < k[c] ? 1 : 1000)); }
    volume += (q[0] * (q[4] * q[8] - q[5] * q[7]) - q[1] * (q[3] * q[8] - q[5] * q[6]) + q[2] * (q[3] * q[7] - q[4] * q[6])) / 6;
  }
  return { n, volume, abertas: [...arestas.values()].filter((x) => x !== 1001).length };
}
/**
 * Volume convergido (1e-7), para comparar poucos mm³. A medida do app integra com 1e-3 a B-spline sem pesos, o que só é
 * exato na face inteira: nas faces da carenagem aparadas pela fuselagem ela erra ≈ −0,01 % da aeronave, e o erro muda
 * quando a asa ganha frestas, sem faltar material nenhum.
 */
function volumeConvergido(solidos: Shape3D[]): number {
  return solidos.reduce((v, s) => {
    const g = new oc.GProp_GProps();
    const erro = oc.BRepGProp.VolumeProperties(s.wrapped, g, 1e-7, false, false) as number, m = g.Mass() as number;
    g.delete();
    if (!(erro <= 1e-7)) throw new Error(`volume não convergiu: ${erro}`);
    return v + m;
  }, 0);
}
/** Os dois arquivos e a massa da última reconstrução contam a mesma história: `n` sólidos válidos, um volume só. */
/** Tempo da primeira conta de massa da última `saida` (a que une), para comparar na mesma máquina e carga. */
let tUniao = 0;
async function saida(nome: string, n: number) {
  const [m, tm] = cron(massaDaPeca), step = exportarComAvisos("step"), lida = (await importSTEP(step.arquivo)) as Shape3D, stl = await lerStl(exportar("stl")), v = volumeCentro(lida);
  verdade(`${nome}: STEP com ${n} sólido(s) válido(s), STL fechado, massa e centro iguais`, listarSolidos(lida).length === n && valido(lida) && !stl.abertas && !step.avisos.length && !m.avisos.length && m.aeronaveUnida
    && perto(v.volume, m.volume, 1e-5) && perto(stl.volume, m.volume, 3e-3) && m.centro.every((c, k) => Math.abs(c - v.centro[k]) < 0.01), `${listarSolidos(lida).length} sólidos, ${stl.abertas} abertas, ${(m.volume / 1000).toFixed(2)} cm³, 1ª conta ${seg(tm)} ${dizer(m.avisos)}`);
  tUniao = tm;
  return { ...m, solidos: listarSolidos(lida) };
}

if (GRUPO === "1") {
  // sem Aeronave: o arquivo é o que o kernel dá para a peça, byte a byte, e a massa a de sempre
  const asa = { ...conv().find((p) => p.nome === "Asa")!, id: "a", suprimida: false } as Feature;
  rodar([asa]);
  const sha = async (b: Blob) => createHash("sha256").update(new Uint8Array(await b.arrayBuffer())).digest("hex");
  const direto = pecaAtual()!.clone().blobSTL({ tolerance: 0.01, angularTolerance: 5, binary: true } as never), m = massaDaPeca();
  verdade("sem Aeronave: STL igual ao de antes, byte a byte", await sha(exportar("stl")) === await sha(direto), `${direto.size} bytes`);
  verdade("sem Aeronave: massa igual, sem aviso", !m.aeronaveUnida && !m.avisos.length && JSON.stringify(massa(pecaAtual())) === JSON.stringify({ ...m, aeronaveUnida: undefined, avisos: undefined }));

  // ao exportar: a edição não une; a união é feita uma vez
  const fs = arvore(conv()), n = fs.length - 1;
  const r = rodar(fs);
  verdade("ao exportar: a reconstrução não une e os corpos continuam separados", corpos().length >= n && !contagemPartes().refeitas.includes("g#uniao") && !dizer(r.erros), `${corpos().length} corpos; ${dizer(r.avisos)}`);
  const m1 = await saida("convencional", 1), [m2, t2] = cron(massaDaPeca);
  verdade("  a massa conta o material em comum uma vez só", m1.volume < 0.999 * r.volume!, `${(100 * (1 - m1.volume / r.volume!)).toFixed(1)} % a menos que a soma`);
  verdade("  segunda conta sem unir de novo", t2 < tUniao / 4 && m2.volume === m1.volume, `${seg(t2)} contra ${seg(tUniao)}`);
  verdade("  medir e exportar não mexem na peça da tela", corpos().length >= n);
  rodar(fs);
  massaDaPeca();
  verdade("  reconstruída sem mudança: a união vem pronta", contagemPartes().reaproveitadas.includes("g#uniao"));
  chamada(fs, "Asa").pose!.y += 1;
  rodar(fs);
  const m3 = massaDaPeca();
  verdade("  asa movida: a união é refeita", contagemPartes().refeitas.includes("g#uniao") && Math.abs(m3.centro[1] - m1.centro[1]) > 0.05);
  // corpo à parte sai junto, com a aeronave unida
  const solta = { ...asa, id: "solta", mesclar: false, pose: { x: 0, y: 300, z: 0, giro: 0 } } as Feature;
  rodar([...fs, solta]);
  const m4 = await saida("com outro corpo na peça", 2);
  verdade("  o outro corpo entra na massa", m4.volume > m3.volume * 1.02);
}

if (GRUPO === "2") {
  // sempre: o corpo da tela é o unido; o corte depois dele vale na aeronave unida
  const fs = arvore(conv(), "sempre"), r = rodar(fs), v = r.volume!;
  // em 250 mm uma das carenagens não cabe e é recusada com aviso: não conta aqui
  const semEspaco = r.avisos!.filter((a) => /^Carenagem: não há espaço/.test(a.mensagem)).map((a) => a.id), ficaram = fs.slice(1).filter((f) => !semEspaco.includes(f.id));
  verdade("sempre: um corpo só na tela, sem aviso", corpos().length === 1 && valido(corpos()[0]) && r.avisos!.length === semEspaco.length && semEspaco.length <= 1 && !dizer(r.erros), dizer([...r.avisos!, ...r.erros]));
  const nomes = new Set(r.topologia!.faces.map((f) => f.nome?.split(":")[0]));
  verdade("  as faces guardam o nome das partes", ficaram.every((f) => nomes.has(f.id)) && r.topologia!.faces.every((f) => f.nome), [...nomes].join());
  verdade("  a árvore ainda acha as faces de cada parte", ficaram.every((f) => r.facesPorRecurso[f.id]?.length));
  const [, t] = cron(() => rodar(fs));
  verdade("  reconstruir sem mudança não une de novo", contagemPartes().reaproveitadas.includes("g#uniao"), seg(t));
  const m = await saida("sempre", 1);
  verdade("  massa igual ao volume da tela", perto(m.volume, v, 1e-6));
  // o domínio da ponta: filete pelo nome da aresta
  const asa = chamada(fs, "Asa").id, a = r.topologia!.arestas.find((x) => x.nome && [...x.nome].sort().join() === [`${asa}:extradorso2`, `${asa}:ponta`].sort().join())!;
  const filete = { ...novaFeature("filete", 1), id: "fil", raio: 0.3, itens: [{ tipo: "aresta", ass: a }] } as unknown as Feature, rf = rodar([...fs, filete]);
  verdade("  filete depois da união vale no corpo unido", !dizer(rf.erros) && corpos().length === 1 && rf.volume! < v, dizer(rf.erros));
  const mf = await saida("sempre com filete", 1);
  verdade("  a massa é a do corpo com filete", perto(mf.volume, rf.volume!, 1e-6) && mf.volume < m.volume);

  // o mesmo filete com a união só ao exportar: mexe na parte
  const ao = arvore(conv()), ra = rodar([...ao, filete]), e = exportarComAvisos("step"), lida = (await importSTEP(e.arquivo)) as Shape3D;
  verdade("filete sobre a parte, unindo ao exportar: aviso com a parte e corpos como na tela", !dizer(ra.erros) && e.avisos.length === 1 && e.avisos[0].id === "g" && e.avisos[0].partes?.join() === asa && /Asa/.test(e.avisos[0].mensagem) && listarSolidos(lida).length === corpos().length && corpos().length > 1 && perto(volumeCentro(lida).volume, ra.volume!, 1e-5), dizer(e.avisos) || dizer(ra.erros));
  verdade("  a massa traz o mesmo aviso e não diz que uniu", !massaDaPeca().aeronaveUnida && massaDaPeca().avisos.length === 1);
}

if (GRUPO === "3") {
  // recusa: estabilizador solto no ar
  const partes = partesDoModelo("caudaT", { envergadura: 250 }), fs = arvore(partes);
  chamada(fs, "Estabilizador").pose!.y += 5;
  const est = chamada(fs, "Estabilizador").id, r = rodar(fs), n = corpos().length, [e, t1] = cron(() => exportarComAvisos("step")), lida = (await importSTEP(e.arquivo)) as Shape3D;
  verdade("recusa: aviso no grupo com o motivo e a parte", e.avisos.length === 1 && e.avisos[0].id === "g" && /sem contato.*Estabilizador/.test(e.avisos[0].mensagem) && e.avisos[0].partes?.join() === est, dizer(e.avisos));
  verdade("  o arquivo sai com os corpos da tela, sem perder nada", listarSolidos(lida).length === n && perto(volumeCentro(lida).volume, r.volume!, 1e-5), `${n} corpos`);
  const [m, t2] = cron(massaDaPeca);
  verdade("  a recusa não é calculada de novo", t2 < t1 / 2 && m.avisos[0].mensagem === e.avisos[0].mensagem, `${seg(t1)} e ${seg(t2)}`);
  (fs[0] as { unir: string }).unir = "sempre";
  const rs = rodar(fs);
  verdade("  com unir sempre: aviso na árvore, partes separadas, nada em erro", !rs.erros.length && rs.avisos!.filter((a) => a.id === "g").length === 1 && corpos().length === n, dizer(rs.avisos));
  chamada(fs, "Estabilizador").pose!.y -= 5;
  // cauda em T com profundor e leme
  Object.assign(chamada(fs, "Estabilizador"), { superficies: [sup(1, "profundor", chamada(fs, "Estabilizador"), 0.3, 0.9, 10)] });
  Object.assign(chamada(fs, "Deriva"), { superficies: [sup(1, "leme", chamada(fs, "Deriva"), 0.3, 0.75, 8)] });
  const rt = rodar(fs), mv = rt.partes!.refeitas.concat(rt.partes!.reaproveitadas).filter((x) => x.includes("#") && x !== "g#uniao").length;
  verdade("cauda em T com profundor e leme, unir sempre: um corpo e as móveis", !dizer(rt.erros) && mv >= 2 && corpos().length === 1 + mv, `${mv} móveis, ${corpos().length} corpos; ${dizer([...rt.erros, ...rt.avisos!])}`);
  if (corpos().length === 1 + mv) await saida("cauda em T com móveis", 1 + mv);
}

function sup(id: number, tipo: string, asa: FeatureAsa, de: number, ate: number, deflexao: number) {
  const semi = Math.max(...asa.estacoes.map((e) => (e as unknown as { z?: number; posicao?: number }).z ?? (e as unknown as { posicao: number }).posicao));
  return { id, tipo, de: de * semi, ate: ate * semi, corda: 25, folga: 0.5, deflexao, ladoOposto: tipo === "aileron" ? "contrario" : "igual" };
}
if (GRUPO === "4") {
  const nMoveis = (r: ReturnType<typeof rodar>) => [...r.partes!.refeitas, ...r.partes!.reaproveitadas].filter((x) => x.includes("#") && x !== "g#uniao").length;
  // convencional com flap, aileron e winglet
  const fs = arvore(conv(1000)), asa = chamada(fs, "Asa");
  const corda = asa.estacoes[asa.estacoes.length - 1].corda;
  Object.assign(asa, { superficies: [sup(1, "flap", asa, 0.2, 0.5, 20), sup(2, "aileron", asa, 0.55, 0.9, 10)], winglet: { forma: "inclinado", altura: corda * 0.6, inclinacao: 70, raio: corda * 0.25, enflechamento: 30, cordaPonta: corda * 0.5, torcao: 0, perfil: asa.estacoes[asa.estacoes.length - 1].perfil } });
  const [r, t] = cron(() => rodar(fs)), n = nMoveis(r);
  verdade("convencional com flap, aileron e winglet: quatro móveis", n === 4 && !dizer(r.erros), `${seg(t)}; ${dizer([...r.erros, ...r.avisos!])}`);
  // a união trata o segundo sólido como a cópia (`espelhada`): provar na meia asa com `espelhar` e winglet
  const [o, c, ...resto] = listarSolidos(asaCompleta({ ...JSON.parse(JSON.stringify(asa)), inteira: false, espelhar: true }).solido).map(volumeCentro);
  verdade("  asa com espelhar e winglet: o segundo sólido é a cópia do primeiro", !resto.length && !!c && perto(o.volume, c.volume, 1e-6) && Math.abs(o.centro[2] + c.centro[2]) < 0.01 && Math.abs(o.centro[0] - c.centro[0]) < 0.01 && Math.abs(o.centro[1] - c.centro[1]) < 0.01 && Math.abs(o.centro[2]) > 1, `z ${o.centro[2].toFixed(1)} e ${c?.centro[2].toFixed(1)}`);
  verdade("  medida normal: nenhuma móvel invade a aeronave", !r.avisos!.some((a) => /invade/.test(a.mensagem)));
  const m = await saida("flap, aileron e winglet", 1 + n);
  asa.superficies![0].deflexao = 35;
  rodar(fs);
  const [m2, t2] = cron(massaDaPeca);
  verdade("  mudar a deflexão não refaz a união, e o centro anda", contagemPartes().reaproveitadas.includes("g#uniao") && m2.centro.some((c, k) => Math.abs(c - m.centro[k]) > 1e-4), seg(t2));
  // flap desde a raiz: entra na fuselagem e na carenagem; a união sai e o aviso vem uma vez (as duas cópias juntas)
  asa.superficies![0].de = 10;
  rodar(fs);
  const inv = exportarComAvisos("step"), av = inv.avisos.filter((a) => /invade/.test(a.mensagem)), mi = massaDaPeca();
  verdade("flap desde a raiz: um aviso com o nome da superfície e as partes, sem recusar a união", av.length === 1 && av[0].id === "g" && /^Flap 1 \(Asa\) invade .*Fuselagem/.test(av[0].mensagem) && av[0].partes!.length >= 1 && mi.aeronaveUnida && mi.avisos.filter((a) => /invade/.test(a.mensagem)).length === 1, dizer(inv.avisos));
  (fs[0] as { unir: string }).unir = "sempre";
  const ri = rodar(fs);
  verdade("  com unir sempre: o mesmo aviso na árvore, uma vez", ri.avisos!.filter((a) => /invade/.test(a.mensagem)).length === 1, dizer(ri.avisos));
  // V com móveis
  const v = arvore(trocarCauda(conv(), "v").partes), cauda = v.find((f) => f.tipo === "asa" && f.papel === "v") as FeatureAsa;
  Object.assign(cauda, { superficies: [sup(1, "movelV", cauda, 0.35, 0.9, 10)] });
  const rv = rodar(v), nv = nMoveis(rv);
  verdade("cauda em V com móveis: duas móveis", nv === 2 && !dizer(rv.erros), dizer([...rv.erros, ...rv.avisos!]));
  await saida("cauda em V com móveis", 1 + nv);
}
if (GRUPO === "7" || GRUPO === "8") {
  // superfícies com fenda: a asa cortada entra na união, a móvel fica à parte; o slot é fixo e não dá móvel
  const fs = arvore(conv(1000)), asa = chamada(fs, "Asa"), [traseira, dianteira] = GRUPO === "7" ? ["flapFowler", "slat"] : ["flapFenda", "slot"], movel = dianteira === "slat";
  const par = (de: number) => [{ ...sup(1, traseira, asa, de, 0.5, 20), corda: 30 }, { ...sup(2, dianteira, asa, de, 0.9, movel ? 20 : 0), corda: 15 }], nome = `${traseira} e ${dianteira}`;
  const volumeDaAsa = () => { const a = asaCompleta(JSON.parse(JSON.stringify(asa))); return volumeConvergido([a.solido, ...a.moveis.map((m) => movelNaAsa(asa, m, []).solido)].flatMap(listarSolidos)); };
  rodar(fs);
  const lisa = volumeConvergido(listarSolidos((await importSTEP(exportar("step"))) as Shape3D)), asaLisa = volumeDaAsa();
  Object.assign(asa, { superficies: par(0.3) });
  const n = movel ? 4 : 2, r = rodar(fs), m = await saida(`${nome}, longe da raiz`, 1 + n);
  verdade(`${nome}, longe da raiz: ${n} móveis à parte, sem erro nem aviso`, !r.erros.length && !r.avisos?.length && corpos().length >= n, dizer([...r.erros, ...(r.avisos ?? [])]));
  const unida = volumeConvergido(m.solidos), falta = lisa - unida, vao = asaLisa - volumeDaAsa();
  verdade("  a aeronave perde só o vão das frestas, igual ao que a asa sozinha perde", vao > 0 && Math.abs(falta - vao) < 3e-7 * lisa, `(${falta.toFixed(2)} e ${vao.toFixed(2)} mm³ de ${lisa.toFixed(0)})`);
  verdade("  a massa do app fica a menos de 0,015 % do volume convergido", perto(m.volume, unida, 1.5e-4), `(${(m.volume - unida).toFixed(0)} mm³)`);
  // desde a raiz: a união sai, cada móvel avisa uma vez; a abertura do slot fica dentro da fuselagem e não é invasão
  Object.assign(asa, { superficies: par(0.02) });
  const rr = rodar(fs), mr = massaDaPeca(), av = mr.avisos.filter((a) => /invade .*Fuselagem/.test(a.mensagem)).map((a) => a.mensagem.split(" invade")[0]);
  verdade(`${nome}, desde a raiz: une e avisa uma vez por móvel`, !rr.erros.length && !!mr.aeronaveUnida && av.length === n / 2 && mr.avisos.length === av.length, `${av.join(", ")}; ${dizer([...rr.erros, ...rr.avisos!, ...mr.avisos])}`);
}
if (GRUPO === "8") {
  // carenagem do estabilizador: cheia na fuselagem de fábrica; na que acaba na fuga dele (612,05 mm) sai curta e avisa
  const fs = arvore(conv(1000)), est = chamada(fs, "Estabilizador"), fus = fs.find((f) => f.tipo === "fuselagem") as FeatureFuselagem, daCauda = fs.find((f) => f.tipo === "carenagem" && f.asa === est.id)!;
  const so = (f: FeatureFuselagem) => rodar([fs[0], f, est, daCauda]), curta = { ...fus, secoes: fus.secoes.map((s, i, l) => (i === l.length - 1 ? { ...s, x: 612.05 } : s)) };
  const c = calcularCarenagem({ raio: 0, cauda: 0, automatica: true }, leitorRegrado(est), poseDaAsa(est), fus), m = medidasAutomaticas(est.estacoes[0].corda);
  verdade("carenagem do estabilizador de fábrica: raio e cauda cheios, sem aviso", !c.avisos.length && perto(c.raio, m.raio, 1e-3) && perto(c.cauda, m.cauda, 1e-3) && c.juncoes.every((j) => j.coube >= 0.99), `${c.raio.toFixed(2)} e ${c.cauda.toFixed(2)} mm ${c.avisos.join(" | ")}`);
  const rf = so(fus), rc = so(curta);
  verdade("  na árvore também não avisa", !rf.erros.length && !rf.avisos?.length, dizer([...rf.erros, ...(rf.avisos ?? [])]));
  verdade("  com a fuselagem até 612,05 mm, avisa que a cauda saiu curta", !rc.erros.length && dizer(rc.avisos) === `${daCauda.id}: A carenagem ficou com raio de 7,7 mm e cauda de 0,8 mm, porque a fuselagem acaba logo atrás da asa. Alongue a fuselagem para ela crescer.`, dizer([...rc.erros, ...(rc.avisos ?? [])]));
}
if (GRUPO === "5" || GRUPO === "6") {
  // tolerância do STL em 1.000 mm: 0,05 mm (÷ 20 000) na aeronave, unida ou não; 0,01 mm em todo outro corpo
  const triangulos = async (b: Blob) => new DataView(await b.slice(80, 84).arrayBuffer()).getUint32(0, true);
  /** só os vértices: a normal gravada não faz parte da comparação */
  const vertices = async (b: Blob, de: number) => { const u = new Uint8Array(await b.slice(84 + 50 * de).arrayBuffer()); return createHash("sha256").update(u.filter((_, i) => i % 50 >= 12 && i % 50 < 48)).digest("hex"); };
  const direto = (tolerance: number) => pecaAtual()!.clone().blobSTL({ tolerance, angularTolerance: 5, binary: true } as never);
  const fs = arvore(conv(1000)), asa = chamada(fs, "Asa"), y = asa.pose!.y;
  const solta = { ...JSON.parse(JSON.stringify(asa)), id: "solta", aeronave: undefined, mesclar: false, pose: { x: 0, y: 1500, z: 0, giro: 0 } } as Feature;
  rodar([solta]);
  const so = exportar("stl"), nSolta = await triangulos(so);
  verdade("STL, peça sem Aeronave de 1.000 mm: 0,01 mm, igual ao kernel", await vertices(so, 0) === await vertices(direto(0.01), 0), `${nSolta} triângulos`);

  if (GRUPO === "5") {
    rodar(fs);
    const unida = exportarComAvisos("stl"), nUnida = await triangulos(unida.arquivo);
    verdade("STL da aeronave unida: 0,05 mm", !unida.avisos.length && nUnida > 140e3 && nUnida < 190e3, `${nUnida} triângulos`);

    asa.pose!.y = y + 700;
    rodar(fs);
    const [rec, t] = cron(() => exportarComAvisos("stl")), nRec = await triangulos(rec.arquivo), lido = await lerStl(rec.arquivo);
    verdade("união recusada (asa 700 mm acima): a mesma regra de tolerância da aeronave unida", rec.avisos.length === 1 && /sem contato.*Asa/.test(rec.avisos[0].mensagem) && nRec === await triangulos(direto(0.05)), `${nRec} triângulos, ${(rec.arquivo.size / 1e6).toFixed(1)} MB, ${seg(t)}`);
    verdade("  fechado e com o volume dos corpos da tela", !lido.abertas && perto(lido.volume, massaDaPeca().volume, 3e-3), `${lido.abertas} abertas, volume ${(lido.volume / massaDaPeca().volume - 1).toExponential(1)}`);
    rodar([...fs, solta]);
    const com = exportar("stl"), nCom = await triangulos(com);
    verdade("  outro corpo na peça continua em 0,01 mm, triângulo por triângulo", nCom - nRec === nSolta && await vertices(com, nRec) === await vertices(so, 0), `${nCom - nRec} e ${nSolta}`);
    // outra aeronave na mesma peça, que une: cada uma na sua medida
    const h = arvore(conv()).map((f) => JSON.parse(JSON.stringify(f).replace(/"(g|[pc]\d)"/g, '"h$1"')) as Feature);
    for (const f of h) if ("pose" in f && f.pose) (f.pose as { y: number }).y -= 1500;
    rodar(h);
    const eh = exportarComAvisos("stl"), nH = await triangulos(eh.arquivo);
    rodar([...fs, ...h]);
    const duas = exportarComAvisos("stl"), nDuas = await triangulos(duas.arquivo);
    verdade("  com outra aeronave que une: cada uma na tolerância dela", !eh.avisos.length && duas.avisos.length === 1 && duas.avisos[0].id === "g" && nDuas === nRec + nH, `${nDuas} = ${nRec} + ${nH}; ${dizer(eh.avisos)}`);

  } else {
    // recurso sobre as partes: o corpo filetado e o movido ainda são da aeronave; a asa solta, igual à movida, não
    const a = rodar(fs).topologia!.arestas.find((x) => x.nome && [...x.nome].sort().join() === [`${asa.id}:extradorso2`, `${asa.id}:ponta`].sort().join())!;
    const mexer = async (nome: string, f: Feature) => {
      const r = rodar([...fs, f]), e = exportarComAvisos("stl"), n = await triangulos(e.arquivo);
      verdade(`${nome}: não une e sai em 0,05 mm`, !dizer(r.erros) && e.avisos.length === 1 && n === await triangulos(direto(0.05)), `${n} triângulos ${dizer(r.erros)}`);
      return n;
    };
    await mexer("filete numa parte", { ...novaFeature("filete", 1), id: "fil", raio: 1.2, itens: [{ tipo: "aresta", ass: a }] } as unknown as Feature);
    const mover = { ...novaFeature("moverCorpo", 1), id: "mv", dx: 5, rz: 3 } as Feature, nMov = await mexer("aeronave movida", mover);
    const outra = { ...solta, inteira: true, estacoes: (solta as FeatureAsa).estacoes.map((e) => ({ ...e, corda: e.corda * 0.8 })) } as Feature;
    rodar([outra]);
    const soOutra = exportar("stl"), nOutra = await triangulos(soOutra);
    rodar([...fs, mover, outra]);
    const comOutra = exportar("stl");
    verdade("  outro corpo na peça continua em 0,01 mm", await triangulos(comOutra) === nMov + nOutra && await vertices(comOutra, nMov) === await vertices(soOutra, 0), `${nOutra} triângulos`);
    rodar([...fs, mover, solta]);
    const comIgual = exportar("stl"), n = await triangulos(comIgual);
    verdade("  corpo igual ao que foi movido: na dúvida, também em 0,01 mm", n > nMov + nSolta && await vertices(comIgual, n - nSolta) === await vertices(so, 0), `${n} triângulos`);
  }
}
console.log(`grupo ${GRUPO}: ${falhas ? `${falhas} falha(s)` : "tudo certo"} em ${seg(performance.now() - t0)}`);
process.exit(falhas ? 1 : 0);
