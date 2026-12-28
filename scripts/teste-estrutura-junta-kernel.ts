// Junta desmontável da asa no kernel (docs/funcional/estrutura-aeronave.md §10.11): do documento ao STL relido, com o motor
// de malhas de verdade. Convencional de 1000 e junta de fábrica. As fichas são FICTÍCIAS. Cada grupo roda num processo, e o
// de tempo sozinho, no fim; `--caso=texto` roda só, neste, os grupos com o texto no nome.
// Sem junta: STL e chave iguais aos de antes dela (código de d40b723), pelo SHA-256 guardado aqui; `--gravar` mostra os de agora
// e não usa nada da junta, para rodar também no código antigo.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { amparosPedidos } from "../src/aeronave/estrutura/amparo/doDocumento";
import { formaDaAsa, formaDaFuselagem, type Forma } from "../src/aeronave/estrutura/forma";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import { abrirMalha, conferir, lerStl, paraStl, type M, type V3 } from "../src/aeronave/estrutura/malha";
import * as regras from "../src/aeronave/estrutura/regras";
import type { EstruturaDaParte, FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import type { PoseLivre } from "../src/componentes/lugar";
import { EstruturasGuardadas, type CorpoDaEstrutura, type PartesLidas, type ResultadoEstrutura } from "../src/kernel/estrutura";
import type { Feature, FeatureAsa, FeatureComponente, Ficha } from "../src/model";

const GRAVAR = process.argv.includes("--gravar"), so = process.argv.find((x) => x.startsWith("--caso="))?.slice(7);
const GRUPOS: Record<string, () => Promise<void>> = {};
let falhas = 0;
const ok = (nome: string, v: boolean, extra: unknown = "") => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra === "" ? "" : ` (${typeof extra === "string" ? extra : JSON.stringify(extra)})`}`); };

// ---------- documento ----------
const base = { suprimida: false, aeronave: "g" };
const AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const PARTES = partesDoModelo("convencional", { envergadura: 1000 }).map((p, i) => ({ ...p, ...base, id: ["fus", "asa"][i] ?? `cauda${i - 1}`, nome: ["Fuselagem", "Asa"][i] ?? `Cauda ${i - 1}` })) as unknown as (FeatureAsa | FeatureFuselagem)[];
const FUS = PARTES[0] as FeatureFuselagem, ASA = PARTES[1] as FeatureAsa;
const estrutura = (o: Partial<FeatureEstrutura> = {}) => ({ ...regras.estruturaNeutra(), ...base, id: "e", nome: "Estrutura", tipo: "estrutura", ...o }) as FeatureEstrutura;
const linha = (parte: string, o: Partial<EstruturaDaParte>): EstruturaDaParte => ({ ...regras.estruturaDaPartePadrao(parte), ...o });
const lidasDe = (l: Feature[], comErro: string[] = []): PartesLidas => new Map(l.flatMap((f) => (comErro.includes(f.id) ? [] : f.tipo === "asa" ? [[f.id, { asa: f }] as const] : f.tipo === "fuselagem" ? [[f.id, { fuselagem: f }] as const] : [])));
const mover = <T extends Feature>(p: T, x: number, y = 0): T => { const q = p as unknown as { pose: { x: number; y: number } }; return { ...p, pose: { ...q.pose, x: q.pose.x + x, y: q.pose.y + y } }; };
const doc = (e: FeatureEstrutura, partes: Feature[] = PARTES): Feature[] => [AERONAVE, ...partes, e];
const ver = (g: EstruturasGuardadas, d: Feature[], comErro?: string[]) => g.conferir(d, lidasDe(d, comErro)).estruturas.e;
const estados = (r: ResultadoEstrutura) => r.partes.map((p) => `${p.parte}:${p.estado}`).join(" ");
const de = (r: ResultadoEstrutura, id: string) => r.partes.find((p) => p.parte === id)!;
async function gerar(g: EstruturasGuardadas, d: Feature[], comErro?: string[]) { ver(g, d, comErro); const { refeitas } = await g.gerar("e"); return { r: ver(g, d, comErro), refeitas: refeitas.join(" ") }; }
const sha = (b: ArrayBuffer | string) => createHash("sha256").update(typeof b === "string" ? b : Buffer.from(b)).digest("hex").slice(0, 16);
const chaves = (g: EstruturasGuardadas) => [...(g as unknown as { guardadas: Map<string, { chave: string }> }).guardadas.values()].map((x) => x.chave);

// ---------- componentes ----------
const ficha = (id: string, categoria: string, forma: string, m: Record<string, number | string>): Ficha => ({
  id, categoria, forma, fabricante: "Fábrica de Teste", modelo: "FICTICIO", estado: "rascunho", revisao: 1, origem: "propria",
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO", data: "2026-12-28", oficial: false }], p: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { v, f: 1, t: "medido" }])),
}) as unknown as Ficha;
const FICHAS = [
  ficha("MOTOR", "motorEletrico", "outrunner", { diametro: 35, comprimento: 50, comprimentoCarcaca: 36, eixoDiametro: 5, furosPcd: 25, furosQuantidade: 4, rosca: "M3", livreAtras: 8 }),
  ficha("BATERIA", "bateria", "caixa", { comprimento: 100, largura: 34, altura: 25, massa: 180, celulas: 3 }),
];
const comp = (id: string, f: string, pose: Partial<PoseLivre>): FeatureComponente => ({ id, tipo: "componente", nome: id, ...base, ficha: f, em: "fus", pose: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...pose }, espelhar: false, amparo: "automatico" });
async function gerarCom(g: EstruturasGuardadas, d: Feature[], cs: FeatureComponente[]) {
  const am = amparosPedidos([...d, ...cs], FICHAS);
  g.conferir(d, lidasDe(d), am);
  const { refeitas } = await g.gerar("e"), t = g.reconferir(am);
  return { r: t.estruturas.e, corpos: t.corpos, refeitas: refeitas.join(" ") };
}
const MOTOR = comp("motor", "MOTOR", { x: -150 }), BATERIA = comp("bateria", "BATERIA", { x: 170, y: -30 });

// ---------- 5. sem junta, nada muda ----------
const ANTES: Record<string, string> = {
  "um filete": "13 63564564906e7165 3f8a66cbfeb845cc",
  "dois filetes, com tubo na asa": "13 7d9675a4f0d5409f 262f1e2ff808c597",
  // Refeita em 28/12/2026 (era 9b1afae4560bc3b6): o caminho da placa passou a ir 1 mm além do corte, e os anéis do oco dele
  // caem noutras estações. Só a parte 1 da fuselagem mudou: mesma caixa, 0,002 mm³ a mais em 46777, bordas do recorte até 0,03 mm.
  "motor e bateria": "15 1aadebc6479abbdb 7a4aed6b0c520370",
};
const SEM: [string, FeatureEstrutura, FeatureComponente[]][] = [["um filete", estrutura(), []], ["dois filetes, com tubo na asa", estrutura({ paredes: 2, partes: [linha("asa", { tubos: [regras.tuboPadrao(1, 8)] })] }), []], ["motor e bateria", estrutura({ paredes: 2 }), [MOTOR, BATERIA]]];
for (const [nome, e, cs] of SEM) GRUPOS[`sem junta, ${nome}`] = async () => {
  const g = new EstruturasGuardadas(), { r } = await gerarCom(g, doc(e), cs), stls = r.partes.flatMap((p) => p.pecas.map((x) => sha(g.stl("e", x.copia!)))), agora = `${stls.length} ${sha(stls.join())} ${sha(chaves(g).join("\n"))}`;
  if (GRAVAR) console.log(`  ${JSON.stringify(nome)}: ${JSON.stringify(agora)},`);
  else ok("sem junta, STL e chave iguais aos de antes", agora === ANTES[nome] && !("junta" in r) && r.partes.every((p) => p.amparos.every((x) => x.estado === "pronto")), agora);
};
if (GRAVAR) { for (const f of Object.values(GRUPOS)) await f(); process.exit(0); }

// ---------- medidas da junta, na aeronave ----------
const COM = estrutura({ junta: regras.juntaPadrao() });
const forma = <T extends Forma["tipo"]>(f: Forma) => f as Extract<Forma, { tipo: T }>;
const juntaCom = (paredes: number) => juntaDaAsa({ forma: forma<"asa">(formaDaAsa(ASA)), pose: ASA.pose!, inteira: !!ASA.inteira }, { forma: forma<"fuselagem">(formaDaFuselagem(FUS)), pose: FUS.pose }, { ...COM.junta!, filete: COM.filete, folga: COM.folga, paredeAsa: COM.filete * paredes, paredeFuselagem: COM.filete * paredes });
const k = await abrirMalha(), J = juntaCom(COM.paredes);
/** O corpo da vista, já no lugar dele, de volta a sólido. */
const solido = (c: CorpoDaEstrutura): M => k.deMalha(lerStl(paraStl({ pos: c.vertices, tri: c.triangulos })));
const corposDe = (r: ResultadoEstrutura, corpos: CorpoDaEstrutura[], parte: string) => de(r, parte).pecas.map((x) => solido(corpos.find((c) => c.copia === x.copia)!));
const emZ = (p: readonly number[], de: number, ate: number, raio: number): M => k.cilindro([p[0], p[1], de], [p[0], p[1], ate], raio);
const comum = (l: M[], v: M) => l.reduce((s, w) => s + k.interferencia(w, v), 0);
/** Trecho da fuselagem (X na aeronave) que os cortes não podem tocar: luva e cabeça do parafuso. */
const [jDe, jAte] = [J.tubo.ponta[0] - J.tubo.luva / 2, J.parafuso.cabeca[0] + J.parafuso.diametroDaCabeca / 2];
const naJunta = (r: ResultadoEstrutura, corpos: CorpoDaEstrutura[]) => de(r, "fus").pecas.filter((x) => !x.placa).flatMap((x) => { const c = corpos.find((y) => y.copia === x.copia)!; return [c.min[0], c.max[0]]; }).filter((x) => x > jDe && x < jAte);
const inteiras = (g: EstruturasGuardadas, r: ResultadoEstrutura, partes: string[]) => partes.flatMap((id) => de(r, id).pecas.map((x) => { if (x.copia === undefined) return `${id}${x.numero}: ${x.erro}`; const c = conferir(lerStl(g.stl("e", x.copia)), { eixo: 2 }); return `${c.abertas}/${c.pedacos}`; }));

// ---------- 1. as duas partes, no STL ----------
const D = doc(COM);
GRUPOS["as duas partes e o que desatualiza"] = async () => {
  const G = new EstruturasGuardadas(), A = await gerar(G, D), corposA = G.reconferir().corpos;
  ok("tudo sai", A.r.estado === "pronta" && A.r.partes.every((p) => p.estado === "pronta" && p.pecas.every((x) => !x.erro)), estados(A.r));
  const v = inteiras(G, A.r, ["asa", "fus"]);
  ok("asa e fuselagem: cada STL fechado e num pedaço só", v.length > 6 && v.every((x) => x === "0/1"), v.join(" "));
  const j = A.r.junta!;
  ok("o resultado diz tubo, parafuso e porca", !j.motivo && j.motivo === undefined && j.tubo.diametro === 8 && Math.abs(j.tubo.comprimento - 2 * J.tubo.ponta[2]) < 1e-6 && j.parafuso.medida === J.parafuso.medida && j.parafuso.comprimento === J.parafuso.comprimento && j.parafuso.quantidade === 2 && j.porca.quantidade === 2, j);
  const asas = corposDe(A.r, corposA, "asa"), fus = corposDe(A.r, corposA, "fus"), todas = [...asas, ...fus], z = J.tubo.ponta[2] - 0.5;
  ok("o tubo passa de ponta a ponta e encosta nas duas", comum(todas, emZ(J.tubo.ponta, -z, z, 4)) < 1e-6 && [asas, fus].every((l) => comum(l, emZ(J.tubo.ponta, -z, z, J.tubo.furo / 2 + 0.05)) > 0.1), `${(2 * z).toFixed(1)} mm`);
  const p = J.parafuso, c = p.cabeca[2], fim = p.ponta[2];
  ok("os parafusos passam, e a cabeça assenta", [1, -1].every((s) => comum(todas, emZ(p.cabeca, s * c, s * fim, p.furo / 2 - 0.05)) < 1e-6 && comum(fus, emZ(p.cabeca, 0, s * (c - 0.01), p.diametroDaCabeca / 2)) < 1e-6 && comum(fus, emZ(p.cabeca, s * c, s * (c + 0.5), p.diametroDaCabeca / 2)) > 1 && comum(asas, emZ(p.cabeca, s * (c + 1), s * fim, p.furo / 2 + 0.1)) > 0.1));
  ok("a asa montada não toca na fuselagem", asas.every((w) => comum(fus, w) === 0));
  ok("nenhum corte da fuselagem na junta", !naJunta(A.r, corposA).length, `junta de X ${jDe.toFixed(1)} a ${jAte.toFixed(1)}`);
  for (const m of todas) m.delete();

  // ---------- 2. o que desatualiza ----------
  const velhas = (d: Feature[]) => ver(G, d).partes.filter((p) => p.estado !== "pronta").map((p) => `${p.parte}:${p.estado}`).join(" "), DUAS = "fus:desatualizada asa:desatualizada";
  const T = COM.junta!.tubo, com = (junta: FeatureEstrutura["junta"]) => doc(estrutura({ junta }));
  for (const [n, d] of [["diâmetro", com({ tubo: { ...T, diametro: 6 } })], ["folga do tubo", com({ tubo: { ...T, folga: 0.3 } })], ["corda", com({ tubo: { ...T, corda: 32 } })], ["alcance", com({ tubo: { ...T, ate: 50 } })], ["parafuso", com({ ...COM.junta!, cordaDoParafuso: 60 })], ["desligar", doc(estrutura())]] as [string, Feature[]][]) ok(`mudar a junta (${n}) desatualiza só as duas`, velhas(d) === DUAS, velhas(d));
  const troca = (id: string, x: number, y = 0) => doc(COM, PARTES.map((p) => (p.id === id ? mover(p, x, y) : p)));
  ok("mover a asa em relação à fuselagem desatualiza só as duas", velhas(troca("asa", 5)) === DUAS && velhas(troca("asa", 0, 3)) === DUAS && velhas(troca("fus", 5)) === DUAS);
  const longe = doc(COM, PARTES.map((p) => mover(p, 123.4, -56.7)));
  ok("mover a aeronave inteira não desatualiza", velhas(longe) === "", velhas(longe));
  ok("mover a cauda não desatualiza", velhas(troca("cauda1", 7)) === "");
  ok("voltar ao que era: tudo pronto, sem gerar", velhas(D) === "" && (await gerar(G, D)).refeitas === "");
  const m = await gerar(G, troca("asa", 5));
  ok("gerar de novo refaz só as duas", m.refeitas === "fus asa" && m.r.estado === "pronta", m.refeitas);
};

// ---------- 3. falhas ----------
const nova = async (e: FeatureEstrutura, partes: Feature[] = PARTES, comErro?: string[]) => { const g = new EstruturasGuardadas(); return { g, ...(await gerar(g, doc(e, partes), comErro)) }; };
const outras = (r: ResultadoEstrutura) => { const l = r.partes.filter((p) => p.parte.startsWith("cauda")); return l.length === 2 && l.every((p) => p.estado === "pronta" && p.pecas.length > 0); };
const motivoDe = (r: ResultadoEstrutura, id: string) => de(r, id)?.motivo;
GRUPOS["falhas da junta"] = async () => {
  const { r } = await nova(estrutura({ junta: { tubo: { ...COM.junta!.tubo, diametro: 40 } } })), m = motivoDe(r, "asa");
  ok("junta que não cabe: o motivo nas duas, e as outras saem", !!m && m === motivoDe(r, "fus") && r.junta?.motivo === m && outras(r), m);
  const p = (await nova(estrutura({ junta: COM.junta, partes: [linha("asa", { tubos: [regras.tuboPadrao(1, 4)] })] }))).r;
  ok("asa com tubo próprio: só a asa falha", estados(p).startsWith("fus:pronta asa:falhou") && outras(p), motivoDe(p, "asa"));
  const f = (await nova(COM, PARTES.filter((x) => x.id !== "fus"))).r, mf = motivoDe(f, "asa");
  ok("sem fuselagem: motivo na asa, e as outras saem", !!mf && mf === f.junta?.motivo && outras(f), mf);
};
GRUPOS["asa com erro"] = async () => {
  const { g, r } = await nova(COM, PARTES, ["asa"]), m = motivoDe(r, "fus");
  ok("a fuselagem espera, com motivo, e as outras saem", de(r, "fus").estado === "falhou" && !!m?.includes(`espera "Asa"`) && !!motivoDe(r, "asa") && outras(r), m);
  const c = await gerar(g, D);
  ok("asa corrigida: as duas saem", c.refeitas === "fus asa" && c.r.estado === "pronta" && !c.r.junta!.motivo, c.refeitas);
};
GRUPOS["sem asa ativa"] = async () => {
  const { g, r } = await nova(COM, PARTES.map((p) => (p.id === "asa" ? { ...p, suprimida: true } : p)));
  ok("fuselagem sem junta, com aviso, e as outras saem", de(r, "fus").estado === "pronta" && !de(r, "asa") && r.avisos.some((a) => a.includes("não há asa principal ativa")) && !!r.junta?.motivo && outras(r), r.avisos.join(" "));
  const s = new EstruturasGuardadas(), puro = (await gerar(s, doc(estrutura(), PARTES.filter((p) => p.id === "fus")))).r, [a, b] = [de(r, "fus").pecas.map((x) => sha(g.stl("e", x.copia!))), de(puro, "fus").pecas.map((x) => sha(s.stl("e", x.copia!)))];
  ok("e ela é a mesma de sem a junta", a.length > 1 && a.join() === b.join());
};

// ---------- 4. junta e amparo ----------
GRUPOS["junta e amparo"] = async () => {
  const E2 = estrutura({ paredes: 2, junta: COM.junta }), g = new EstruturasGuardadas(), g0 = new EstruturasGuardadas(), J2 = juntaCom(2);
  const [com, puro] = [await gerarCom(g, doc(E2), [MOTOR, BATERIA]), await gerarCom(g0, doc(E2, PARTES.slice(0, 2)), [])];
  ok("motor, bateria e junta saem juntos", com.r.estado === "pronta" && de(com.r, "fus").amparos.length === 2 && de(com.r, "fus").amparos.every((a) => a.estado === "pronto"), de(com.r, "fus").amparos.map((a) => `${a.nome}: ${a.motivo ?? a.tipo}`).join("; "));
  const v = inteiras(g, com.r, ["fus"]);
  ok("a fuselagem com amparo: fechada, um pedaço cada", v.every((x) => x === "0/1"), v.join(" "));
  ok("com amparo, nenhum corte na junta", !naJunta(com.r, com.corpos).length && !naJunta(puro.r, puro.corpos).length);
  // o material da luva e do reforço, com e sem amparo
  const anel = (r: ResultadoEstrutura, c: CorpoDaEstrutura[]) => { const l = corposDe(r, c, "fus"), z = J2.lado.max, q = [comum(l, emZ(J2.tubo.ponta, -z, z, J2.tubo.luva / 2 - 0.05)), comum(l, emZ(J2.parafuso.cabeca, -z, z, J2.parafuso.diametroDaCabeca / 2))]; for (const m of l) m.delete(); return q; };
  const a = anel(com.r, com.corpos), b = anel(puro.r, puro.corpos);
  ok("a luva e o reforço continuam inteiros", a.every((x, i) => x > b[i] - 0.05), `${a.map((x) => x.toFixed(1))} contra ${b.map((x) => x.toFixed(1))} mm³`);
  ok("mexer na bateria refaz só a fuselagem", (await gerarCom(g, doc(E2), [MOTOR, { ...BATERIA, pose: { ...BATERIA.pose, x: -72 } }])).refeitas === "fus");
};

// ---------- 6. tempo da conferência ----------
// sem gerar nada: com malha pronta, a vista refeita (dezenas de ms, com ou sem junta) esconderia a conta da junta
const TEMPO = "tempo da conferência";
GRUPOS[TEMPO] = async () => {
  const medir = (e: FeatureEstrutura, passo: number) => {
    const g = new EstruturasGuardadas(), l = Array.from({ length: 60 }, (_, i) => doc(e, PARTES.map((p) => (p.id === "asa" ? mover(p, passo * i) : p)))).map((d) => [d, lidasDe(d)] as const);
    return l.map(([d, v]) => { const t0 = performance.now(); g.conferir(d, v); return performance.now() - t0; }).slice(20).sort((a, b) => a - b)[20];
  };
  const [p0, p1, a0, a1] = [medir(estrutura(), 0), medir(COM, 0), medir(estrutura(), 0.1), medir(COM, 0.1)];
  // arrastada: cerca de 30 ms, quase tudo em `juntaDaAsa`; o limite folgado é para a máquina do CI
  ok("a junta não pesa parada, e soma até 120 ms com a asa arrastada", p1 - p0 < 5 && a1 - a0 < 120, `ms sem/com: parada ${p0.toFixed(2)}/${p1.toFixed(2)}; arrastada ${a0.toFixed(2)}/${a1.toFixed(2)}`);
};

// ---------- roda ----------
async function emProcesso(nome: string) {
  const f = spawn(process.execPath, [...process.execArgv, process.argv[1], `--caso=${nome}`]), partes: Buffer[] = [];
  for (const s of [f.stdout, f.stderr]) s.on("data", (d: Buffer) => partes.push(d));
  const codigo = await new Promise((r) => f.on("close", r));
  if (codigo !== 0) falhas++;
  process.stdout.write(Buffer.concat(partes).toString());
}
if (so) for (const [nome, f] of Object.entries(GRUPOS)) { if (nome.includes(so)) { const t = performance.now(); console.log(`--- ${nome}`); await f(); console.log(`    ${((performance.now() - t) / 1000).toFixed(1)} s`); } }
else {
  const fila = Object.keys(GRUPOS).filter((n) => n !== TEMPO);
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => { for (let n = fila.shift(); n; n = fila.shift()) await emProcesso(n); }));
  await emProcesso(TEMPO);
  console.log(falhas ? `\n${falhas} grupo(s) com falha` : "\nTudo certo.");
}
process.exit(falhas ? 1 : 0);
