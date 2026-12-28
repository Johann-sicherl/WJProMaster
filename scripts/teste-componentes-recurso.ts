// Recurso Componente no documento (docs/global/componentes-aeromodelo.md §3): arquivo, excluir parte e mãe, copiar,
// espelho e a malha da peça igual com e sem componentes.
// Rodar: pnpm exec tsx scripts/teste-componentes-recurso.ts
import { existsSync } from "node:fs";
import * as modulo from "node:module";
import { join } from "node:path";
import { componenteNeutro } from "../src/componentes/recurso";
import { excluirDaAeronave, saiComAParte, textoDaExclusao } from "../src/aeronave/edicao";
import { colocadosDe, copiarComponente, fichasParaGravar, porComponente, repetirComponente, separarEspelho } from "../src/componentes/edicao";
import { componentesPorCategoria, rotuloDaCategoria } from "../src/ui/painelComponente";
import { encaixeDa, receitaDa } from "../src/componentes/geradores/registro";
import { unidades } from "../src/componentes/lugar";
import { excluirRecursos } from "../src/dependencias";
import servos from "../src/componentes/dados/servo.json";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { ResultadoRegeneracao } from "../src/kernel/regenerar";
import { documentoVazio, fotografiaLeve, novaFeature, revelarFotografia, validarDocumento, type Documento, type Feature, type FeatureAsa, type FeatureComponente, type Ficha } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${!v && extra ? ` — ${extra}` : ""}`);
}
const copiar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const modelo = partesDoModelo("convencional", { envergadura: 600 });
const parte = (tipo: string, id: string, o: object = {}) => ({ ...copiar(modelo.find((p) => p.tipo === tipo)!), id, nome: id, suprimida: false, aeronave: "g", ...o }) as unknown as Feature;
const asa = parte("asa", "asa", { pose: { x: 120, y: 30, z: 15, giro: 20 } }) as FeatureAsa, fus = parte("fuselagem", "fus");
const fichaServo = { ...copiar((servos as unknown as { registros: Ficha[] }).registros[0]), origem: "base" } as Ficha;
const comp = (id: string, o: Partial<FeatureComponente> = {}): FeatureComponente =>
  ({ id, nome: id, suprimida: false, tipo: "componente", ...componenteNeutro(), aeronave: "g", ficha: fichaServo.id, ...o });
const documento = (features: Feature[], o: Partial<Documento> = {}): Documento => copiar({ ...documentoVazio(), features, ...o });

// ---------- arquivo ----------
{
  const antes = documento([AERONAVE, asa, fus]), texto = JSON.stringify(validarDocumento(copiar(antes)));
  verdade("documento antigo abre sem ganhar campo", !("fichas" in JSON.parse(texto)) && texto === JSON.stringify(validarDocumento(JSON.parse(texto))));
  const doc = documento([AERONAVE, asa, fus, comp("c", { em: "asa", pose: { x: 1.5, y: -2, z: 3, rx: 90, ry: 0, rz: -45 }, espelhar: true, massa: 9.2, amparo: "nenhum" }), comp("d", { montadoEm: "c" })], { fichas: [fichaServo] });
  const volta = validarDocumento(copiar(doc));
  verdade("salvar e abrir devolve componentes e fichas iguais", igual(volta.features.slice(3), doc.features.slice(3)) && igual(volta.fichas, doc.fichas));
  const novo = novaFeature("componente", 3);
  verdade("novaFeature dá o neutro", novo.nome === "Componente3" && igual(validarDocumento(documento([novo])).features[0], novo));
}
{
  const torto = { id: "t", nome: "t", suprimida: false, tipo: "componente", ficha: 7, em: "", montadoEm: 3, pose: { x: "1", y: 2, rz: null }, espelhar: "sim", massa: -4, amparo: "talvez" };
  const f = validarDocumento(documento([torto as unknown as Feature])).features[0] as FeatureComponente;
  verdade("campo torto ganha o neutro", igual(f.pose, { x: 0, y: 2, z: 0, rx: 0, ry: 0, rz: 0 }) && f.ficha === "" && f.aeronave === "" && !("em" in f) && !("montadoEm" in f) && !f.espelhar && !("massa" in f) && f.amparo === "automatico", JSON.stringify(f));
  verdade("sem pose nenhuma também abre", (validarDocumento(documento([{ ...torto, pose: undefined } as unknown as Feature])).features[0] as FeatureComponente).pose.x === 0);
  const medida = { v: 3, f: 1, t: "fabricante" };
  const lidas = validarDocumento(documento([], { fichas: [null, 5, {}, { id: "" }, { id: "a", categoria: "dirigivel", extra: 1, p: { massa: medida, torto: 8, lista: [medida, null], na: "na" }, furos: [], fontes: "x" }, { id: "a", categoria: "servo" }, fichaServo] as unknown as Ficha[] })).fichas!;
  verdade("sai só a ficha sem objeto, sem id ou repetida", igual(lidas.map((x) => x.id), ["a", fichaServo.id]) && igual(lidas[1], fichaServo));
  const a = lidas[0] as Ficha & { extra?: number };
  verdade("ficha torta ganha neutro e guarda a categoria desconhecida", (a.categoria as string) === "dirigivel" && a.extra === 1 && a.revisao === 1 && a.estado === "rascunho" && a.origem === "propria" && !("furos" in a) && igual(a.fontes, []) && igual(a.p, { massa: medida, lista: [medida], na: "na" }), JSON.stringify(a));
  verdade("fichas que não são lista somem", !("fichas" in validarDocumento(documento([], { fichas: "x" as unknown as Ficha[] }))));
}

// ---------- excluir, espelho e edição ----------
const lugares = (d: Documento) => { const { componentes, partes } = colocadosDe(d, "g"); return unidades(componentes, partes); };
const numerosDe = (l: { r: number[][]; t: number[] }) => [...l.r.flat(), ...l.t];
const perto = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
const onde = (d: Documento, id: string, lado = "original") => numerosDe(lugares(d).unidades.find((u) => u.id === id && u.lado === lado)!.lugar);
const pose = { x: 40, y: 5, z: 60, rx: 90, ry: 10, rz: -30 }, pose2 = { x: 1, y: 2, z: 3, rx: 0, ry: 45, rz: 0 };
const montado = () => documento([AERONAVE, asa, fus, comp("s", { em: "asa", pose, espelhar: true }), comp("b", { montadoEm: "s", pose: pose2, espelhar: true })], { fichas: [fichaServo], equacoes: { "s.pose.x": "=20*2", "asa.pose.x": "=120" } });
{
  verdade("o servo tem encaixe fora da origem", encaixeDa(fichaServo).t[1] > 0 && "falta" in receitaDa(undefined) && "falta" in receitaDa({ ...fichaServo, categoria: "dirigivel" } as unknown as Ficha));
  const d = montado(), s = onde(d, "s"), b = onde(d, "b"), junto = saiComAParte(d.features, "asa").map((f) => f.id);
  verdade("excluir a parte não leva os componentes, e o texto avisa", !junto.includes("s") && !junto.includes("b") && textoDaExclusao(d.features, "asa").includes("s fica no lugar, solto"));
  excluirDaAeronave(d, new Set(["asa"]));
  verdade("solto da parte excluída, ninguém se move e a fórmula sai", perto(onde(d, "s"), s) && perto(onde(d, "b"), b) && !lugares(d).soltos.length && !Object.keys(d.equacoes!).length);
  const m = montado(), antes = [onde(m, "b"), onde(m, "b", "espelho")];
  verdade("excluir a mãe não leva o filho", !saiComAParte(m.features, "s").length);
  excluirRecursos(m, new Set(["s"]));
  verdade("o filho herda a parte da mãe e fica no lugar", (m.features.find((f) => f.id === "b") as FeatureComponente).em === "asa" && perto(onde(m, "b"), antes[0]) && perto(onde(m, "b", "espelho"), antes[1]));
  const t = montado(), tb = onde(t, "b");
  excluirRecursos(t, new Set(["s", "asa"]));
  verdade("mãe e parte juntas: o filho fica no lugar", perto(onde(t, "b"), tb) && !lugares(t).soltos.length);
}
for (const [nome, o] of [["asa girada", {}], ["asa no plano de simetria", { pose: { x: 9, y: 4, z: 0, giro: 0 } }]] as const) {
  const d = montado(); Object.assign(d.features[1], copiar(o));
  const s = onde(d, "s", "espelho"), b = onde(d, "b", "espelho"), novos = separarEspelho(d, "s");
  verdade(`separar o espelho (${nome}): dois novos, no lugar do par`, novos.length === 2 && perto(onde(d, novos[0].id), s) && perto(onde(d, novos[1].id), b) && lugares(d).unidades.length === 4 && ("em" in novos[0]) === (nome !== "asa girada"));
}
{
  const d = documento([AERONAVE, fus], { retrocesso: 2 }), a = porComponente(d, "g", fichaServo), outra = { ...copiar(fichaServo), revisao: 99 };
  porComponente(d, "g", outra);
  verdade("pôr: uma ficha só, a do arquivo não é trocada, e a barra anda", d.fichas!.length === 1 && d.fichas![0].revisao === fichaServo.revisao && d.retrocesso === 4 && a.nome !== d.features[3].nome);
  const c = copiarComponente(d, a.id)!, r = repetirComponente(d, a.id, 3, [10, 0, 0]);
  verdade("copiar afasta mais de 5 mm; repetir 3 dá 2 novos", c.pose.z > 5 && c.id !== a.id && igual(r.map((x) => x.pose.x), [10, 20]));
  d.fichas!.push({ ...copiar(fichaServo), id: "sobra" });
  verdade("grava só as fichas usadas", fichasParaGravar(d)!.length === 1 && fichasParaGravar(documento([], { fichas: [fichaServo] })) === undefined);
  // a digitada à mão não se perde sem aviso; depois de aberto o arquivo, continua lá
  const minha = { ...copiar(fichaServo), id: "minha", origem: "propria" } as Ficha, so = documento([], { fichas: [fichaServo, minha] });
  so.fichas = fichasParaGravar(so);
  verdade("a ficha própria sem uso fica no arquivo e volta ao abrir", igual(so.fichas!.map((x) => x.id), ["minha"]) && igual(validarDocumento(JSON.parse(JSON.stringify(so))).fichas, [minha]));
}
{
  // pasta "Componentes" da árvore
  const f = (id: string, categoria: string) => ({ ...copiar(fichaServo), id, categoria }) as Ficha;
  const d = documento([AERONAVE, comp("h", { ficha: "fh" }), comp("x", { ficha: "nenhuma" }), comp("s1", { ficha: "fs" }), comp("m", { ficha: "fm" }), comp("s2", { ficha: "fs" }), comp("outra", { ficha: "fs", aeronave: "g2" })], { fichas: [f("fh", "helice"), f("fs", "servo"), f("fm", "motorEletrico")] });
  const l = componentesPorCategoria(d, "g");
  verdade("pasta: na ordem das categorias, sem ficha no fim, só os da aeronave", igual(l.map((c) => c.id), ["s1", "s2", "m", "h", "x"]) && igual(l.map((c) => rotuloDaCategoria(d, c)), ["Servo", "Servo", "Motor elétrico", "Hélice", "Componente"]));
}

// ---------- desfazer e refazer: a mesma fotografia do `registrarPasso` e do `restaurar` de src/main.ts ----------
{
  const guardados = new Map<string, string>(), foto = (d: Documento) => fotografiaLeve(d, guardados), volta = (t: string) => revelarFotografia<Documento>(t, guardados);
  let d = documento([AERONAVE, asa, fus]);
  const passos = [foto(d)];
  const c = porComponente(d, "g", fichaServo); passos.push(foto(d));
  excluirRecursos(d, new Set([c.id])); delete d.fichas; passos.push(foto(d));
  d = volta(passos[1]);
  verdade("desfazer a exclusão devolve o componente e a ficha", igual(d.fichas, [fichaServo]) && igual(d.features[3], c) && !("falta" in receitaDa(d.fichas![0])));
  d.fichas![0].revisao = 99;
  verdade("mexer na ficha não estraga o passo guardado", volta(passos[1]).fichas![0].revisao === fichaServo.revisao);
  verdade("desfazer o pôr tira a ficha; refazer a devolve", !("fichas" in volta(passos[0])) && !("fichas" in volta(passos[2])) && igual(volta(passos[1]).fichas, [fichaServo]));
}

// ---------- kernel: `cliente.ts` e `worker.ts` de verdade, com um Worker de mentira (como em teste-estrutura-kernel.ts) ----------
/* eslint-disable @typescript-eslint/no-explicit-any */
const require = modulo.createRequire(import.meta.url);
(modulo as any).registerHooks({
  resolve(e: string, x: unknown, proximo: (e: string, x: unknown) => unknown) {
    if (!e.endsWith("?url")) return proximo(e, x);
    const nome = e.slice(0, -4), direto = join(process.cwd(), "node_modules", nome);
    return { url: `data:text/javascript,export default ${encodeURIComponent(JSON.stringify(existsSync(direto) ? direto : require.resolve(nome)))}`, format: "module", shortCircuit: true };
  },
});
const mandadas: any[] = [];
let naInterface: { onmessage?: (e: unknown) => void };
const noWorker: any = { __proto__: globalThis, addEventListener() {}, postMessage: (m: unknown, transfer: ArrayBuffer[] = []) => { const data = structuredClone(m, { transfer }); setImmediate(() => naInterface.onmessage?.({ data })); } };
(globalThis as any).self = noWorker;
(globalThis as any).Worker = class { constructor() { naInterface = this as any; } postMessage(m: unknown) { mandadas.push(m); const data = structuredClone(m); setImmediate(() => noWorker.onmessage({ data })); } };
const { ClienteKernel } = await import("../src/kernel/cliente");
let chegou: (r: ResultadoRegeneracao) => void = () => {};
const cliente = new ClienteKernel((r) => chegou(r));
await import("../src/kernel/worker");
await cliente.pronto;
const kernel = await import("../src/kernel/regenerar");

// asa pendurada fora da fuselagem com carenagem: a peça tem aviso ou erro para comparar, além da malha
const longe = { ...copiar(asa), id: "asa2", nome: "asa2", pose: { x: 120, y: 900, z: 0, giro: 0 } } as unknown as Feature;
const carenagem = { ...novaFeature("carenagem", 1), id: "car", nome: "car", aeronave: "g", asa: "asa2", fuselagem: "fus" } as unknown as Feature;
const sem = [AERONAVE, asa, fus, longe, carenagem];
const c1 = comp("c1", { em: "asa", pose, espelhar: true }), c2 = comp("c2", { montadoEm: "c1", pose: pose2 }), c3 = comp("c3", { suprimida: true, ficha: "nenhuma" });
const com = [c1, AERONAVE, asa, c2, fus, longe, c3, carenagem]; // no meio da lista, um deles antes do próprio grupo
const reconstruir = (l: Feature[], previa?: string) => new Promise<ResultadoRegeneracao>((ok) => { chegou = ok; cliente.regenerar(copiar(l), false, previa); });
/**
 * Tudo o que a peça devolve, menos o que muda entre duas reconstruções da mesma peça: os tempos e o id das faces na malha
 * (endereço na memória do kernel; fica a posição do grupo). Resultado reaproveitado vem com `previaRemovido: null`.
 */
const conteudo = (r: ResultadoRegeneracao) => JSON.stringify(r, (k, v) => {
  if (k === "tempos" || k === "etapas" || (k === "previaRemovido" && v === null)) return undefined;
  if (!ArrayBuffer.isView(v)) return v;
  const l = [...(v as unknown as number[])];
  return k === "faces" ? l.filter((_, i) => i % 3 !== 2) : l;
});
{
  // direto no kernel, sem o filtro do cliente
  const a = kernel.regenerar(copiar(sem)), massaA = kernel.massaDaPeca(), stlA = Buffer.from(await kernel.exportar("stl").arrayBuffer());
  kernel.regenerar([]); // solta a peça anterior
  const b = kernel.regenerar(copiar(com)), massaB = kernel.massaDaPeca(), stlB = Buffer.from(await kernel.exportar("stl").arrayBuffer());
  verdade("a peça do teste tem malha, volume e aviso ou erro", a.malha!.triangulos.length > 100 && a.volume! > 0 && a.erros.length + a.avisos!.length > 0, JSON.stringify([a.volume, a.erros, a.avisos]));
  verdade("kernel: malha igual com e sem componentes", igual([...a.malha!.vertices], [...b.malha!.vertices]) && igual([...a.malha!.triangulos], [...b.malha!.triangulos]));
  verdade("kernel: volume, erros e avisos iguais", a.volume === b.volume && igual(a.erros, b.erros) && igual(a.avisos, b.avisos), JSON.stringify([a.volume, b.volume, b.erros, b.avisos]));
  verdade("kernel: todo o resto do resultado igual", conteudo(a) === conteudo(b));
  verdade("kernel: massa e STL exportado iguais", igual(massaA, massaB) && stlA.length > 84 && stlA.equals(stlB));
  const so = kernel.regenerar([AERONAVE, c1, c2]), nada = kernel.regenerar([AERONAVE]);
  verdade("kernel: só componentes = peça vazia, sem erro", conteudo(so) === conteudo(nada) && !so.erros.length);
}
{
  const base = await reconstruir(sem), n = mandadas.length;
  verdade("cliente: a primeira reconstrução vai ao Worker", n === 1 && mandadas[0].tipo === "regenerar" && cliente.contagem.enviadas === 1);
  const casos: [string, Feature[], string?][] = [
    ["pôr três", com], ["mover", com.map((f) => (f === c1 ? { ...c1, pose: { ...pose, x: 77 } } : f))], ["trocar a ficha, a massa e o nome", com.map((f) => (f === c1 ? { ...c1, ficha: "outra", massa: 5, nome: "outro" } : f))],
    ["suprimir", com.map((f) => (f === c1 ? { ...c1, suprimida: true } : f))], ["editar com o painel aberto", com, "c1"], ["excluir", sem],
  ];
  for (const [nome, l, previa] of casos) {
    const r = await reconstruir(l, previa);
    verdade(`cliente: ${nome} não manda nada ao Worker, e a peça chega igual`, mandadas.length === n && conteudo(r) === conteudo(base), JSON.stringify(mandadas.slice(n).map((m) => m.tipo)));
  }
  const outra = com.map((f) => (f.id === "asa" ? { ...f, pose: { x: 121, y: 30, z: 15, giro: 20 } } as Feature : f));
  const r = await reconstruir(outra);
  verdade("cliente: mexer na asa reconstrói, sem componente no pedido", mandadas.length === n + 1 && !mandadas[n].features.some((f: Feature) => f.tipo === "componente") && mandadas[n].features.length === sem.length && conteudo(r) !== conteudo(base));
  // mover o componente com a reconstrução ainda no Worker aproveita a que está em voo
  const m = mandadas.length, fim = new Promise<ResultadoRegeneracao>((ok) => (chegou = ok));
  cliente.regenerar(copiar(com));
  cliente.regenerar(copiar(com.map((f) => (f === c1 ? { ...c1, espelhar: false } : f))));
  // `partes` só conta o que veio do cache do kernel: a base refez as três, esta só a asa
  const semContagem = (x: ResultadoRegeneracao) => conteudo({ ...x, partes: undefined });
  verdade("cliente: mover durante a reconstrução não pede outra", semContagem(await fim) === semContagem(base) && mandadas.length === m + 1);
  await cliente.componente("k", copiar(com));
  verdade("cliente: peça na Montagem vai sem componentes", mandadas[mandadas.length - 1].tipo === "componente" && igual(mandadas[mandadas.length - 1].features, sem));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
