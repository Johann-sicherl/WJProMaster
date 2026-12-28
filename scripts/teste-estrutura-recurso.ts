// Recurso Estrutura no documento (docs/funcional/estrutura-aeronave.md §10.9): guarda, estados, erros, Cancelar, pane e
// leitura do arquivo. O lugar das cópias é do teste-estrutura-lugar.ts.
// Rodar: pnpm exec tsx scripts/teste-estrutura-recurso.ts
import { abrirMalha, type OficinaMalha } from "../src/aeronave/estrutura/malha";
import { estruturaDaPartePadrao, estruturaNeutra } from "../src/aeronave/estrutura/regras";
import type { FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { avisosDaEstrutura, EstruturasGuardadas, type PartesLidas } from "../src/kernel/estrutura";
import { documentoVazio, validarDocumento, type Feature, type FeatureAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra && !v ? ` ${extra}` : ""}`);
}
const copiar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const estrutura = (o: Partial<FeatureEstrutura> = {}): FeatureEstrutura => ({ ...estruturaNeutra(), paredes: 2, id: "e", nome: "Estrutura", suprimida: false, tipo: "estrutura", aeronave: "g", ...o });
/** O que `regenerar` leria: toda asa e fuselagem ativa, menos as `comErro`. */
const lidasDe = (fs: Feature[], comErro: string[] = []): PartesLidas => new Map(fs.flatMap((f) =>
  comErro.includes(f.id) ? [] : f.tipo === "asa" ? [[f.id, { asa: f }] as const] : f.tipo === "fuselagem" ? [[f.id, { fuselagem: f }] as const] : []));

// ---------- guarda, estados e erros ----------
const modelo = partesDoModelo("convencional", { envergadura: 600 });
const asa0 = { ...modelo.find((p) => p.tipo === "asa")!, id: "asa", nome: "Asa", suprimida: false, aeronave: "g" } as unknown as FeatureAsa;
const fus0 = { ...modelo.find((p) => p.tipo === "fuselagem")!, id: "fus", nome: "Fuselagem", suprimida: false, aeronave: "g" } as unknown as FeatureFuselagem;
/** Oficina de verdade, contada; `quebra` faz a próxima chamada dela cair como o wasm cai. */
let aberturas = 0, quebra = false;
const abrir = async (): Promise<OficinaMalha> => {
  aberturas++;
  const k = await abrirMalha();
  return new Proxy(k, { get: (o, c) => { const v = Reflect.get(o, c); return typeof v !== "function" ? v : (...a: unknown[]) => { if (quebra) throw new WebAssembly.RuntimeError("memory access out of bounds"); return v.apply(o, a); }; } });
};
const g = new EstruturasGuardadas(undefined, abrir);
let fs: Feature[] = [AERONAVE, asa0, fus0, estrutura()];
const ver = (lista = fs, erro: string[] = []) => { const r = g.conferir(lista, lidasDe(lista, erro)); return { ...r, e: r.estruturas.e }; };
const estados = (r: ReturnType<typeof ver>) => r.e.partes.map((p) => p.estado).join(" ");
const trocar = (id: string, o: object) => fs.map((f) => (f.id === id ? { ...f, ...o } as Feature : f));

{
  const antigo = validarDocumento({ ...documentoVazio(), features: copiar([AERONAVE, asa0, fus0]) }), r = g.conferir(antigo.features, lidasDe(antigo.features));
  verdade("documento antigo, sem o recurso: nada na resposta e o motor de malhas nem abre", antigo.features.length === 3 && !Object.keys(r.estruturas).length && !r.corpos.length && !aberturas);
}
let r = ver();
verdade("antes de gerar: não gerada, sem corpos, com aviso", r.e.estado === "naoGerada" && !r.corpos.length && avisosDaEstrutura(r.e)[0] === "Estrutura ainda não gerada.");
const passos: string[] = [];
let fim = await g.gerar("e", { aoProgredir: (p) => passos.push(`${p.feitas}/${p.total} ${p.etapa}`) });
r = ver();
verdade("gera as duas partes", !fim.cancelado && fim.refeitas.join() === "asa,fus" && estados(r) === "pronta pronta" && r.e.estado === "pronta" && r.corpos.length > 2, JSON.stringify(avisosDaEstrutura(r.e)));
verdade("progresso: quatro etapas por parte", passos.length === 8 && passos[0] === "0/2 forma" && passos[7] === "1/2 medidas", passos.join());
verdade("corpos numerados sem repetir e ligados às peças", new Set(r.corpos.map((c) => c.copia)).size === r.corpos.length && r.corpos.every((c) => c.idCorpo === "e")
  && r.e.partes.flatMap((p) => p.pecas).every((x) => Math.abs(r.corpos.find((c) => c.copia === x.copia)!.volume - x.volume) < 1e-9));
verdade("massa = soma das peças", Math.abs(r.e.massa - r.e.partes.flatMap((p) => p.pecas).reduce((s, x) => s + x.massa, 0)) < 1e-9 && r.e.massa > 1);

const cheia = r, gerarDeNovo = async () => (await g.gerar("e")).refeitas.join();
verdade("nada mudou: não refaz e devolve as mesmas malhas", (await gerarDeNovo()) === "" && ver().corpos.every((c, i) => c.vertices === cheia.corpos[i].vertices));
for (const [nome, id, o] of [
  ["mover a parte", "asa", { pose: { x: 10, y: 20, z: 0, giro: 5 } }], ["renomear", "asa", { nome: "Asa grande" }], ["massa total", "e", { massaTotal: 900, fatorCarga: 6 }],
  ["linha igual à de fábrica", "e", { partes: [estruturaDaPartePadrao("asa")] }],
] as [string, string, object][]) verdade(`${nome}: continua pronta`, estados(ver(trocar(id, o))) === "pronta pronta");
for (const [nome, id, o, quer] of [
  ["corda da asa", "asa", { estacoes: asa0.estacoes.map((e) => ({ ...e, corda: e.corda + 1 })) }, "desatualizada pronta"],
  ["incidência", "asa", { incidencia: asa0.incidencia + 1 }, "desatualizada pronta"],
  ["filete", "e", { filete: 0.5 }, "desatualizada desatualizada"], ["paredes", "e", { paredes: 3 }, "desatualizada desatualizada"], ["folga", "e", { folga: 0.3 }, "desatualizada desatualizada"],
  ["impressora", "e", { impressora: "outra" }, "desatualizada desatualizada"], ["tipo geral", "e", { tipoEstrutura: "trelica" }, "desatualizada desatualizada"],
  ["passo de uma parte", "e", { partes: [{ ...estruturaDaPartePadrao("fus"), passo: 60 }] }, "pronta desatualizada"],
] as [string, string, object, string][]) {
  const x = ver(trocar(id, o));
  verdade(`${nome}: ${quer}, e só a pronta aparece`, estados(x) === quer && x.corpos.length === x.e.partes.flatMap((p) => p.pecas).length && (quer.includes("pronta") ? x.e.estado === "desatualizada" && x.corpos.length > 0 : !x.corpos.length));
}
{
  const guiada = new Map(lidasDe(fs));
  guiada.set("asa", { asa: asa0, curvas: { ataque: [[0, 0, 0], [5, 0, 300]] } });
  verdade("curva da asa guiada mudou: desatualizada", g.conferir(fs, guiada).estruturas.e.partes[0].estado === "desatualizada");
}
r = ver();
verdade("desfazer tudo traz de volta sem recalcular", estados(r) === "pronta pronta" && r.corpos.length === cheia.corpos.length && (await gerarDeNovo()) === "");
verdade("retroceder e voltar: guardada", !ver([AERONAVE, asa0]).corpos.length && estados(ver()) === "pronta pronta");
verdade("suprimir a estrutura e o grupo esconde; ativar devolve", !ver(trocar("e", { suprimida: true })).corpos.length && !ver(trocar("g", { suprimida: true })).corpos.length && estados(ver()) === "pronta pronta");
{
  const x = ver(trocar("fus", { suprimida: true }));
  verdade("parte suprimida sai da lista", x.e.partes.map((p) => p.parte).join() === "asa" && x.e.estado === "pronta");
  const y = ver(fs, ["asa"]);
  verdade("parte com erro no modelo: texto, e a outra continua", y.e.partes[0].motivo === "Asa está com erro. A estrutura dela volta quando ele for corrigido." && y.e.partes[1].estado === "pronta");
}

for (const [nome, lista, quer] of [
  ["em dia", fs, 2], ["uma parte suprimida", trocar("fus", { suprimida: true }), 1], ["uma parte desatualizada", trocar("asa", { incidencia: 9 }), 1],
  ["estrutura suprimida", trocar("e", { suprimida: true }), 0], ["fora do documento", [AERONAVE], 0],
] as [string, Feature[], number][]) {
  ver();
  ver(lista);
  verdade(`malha da vista, ${nome}: ficam ${quer} de 2, e o cálculo continua guardado`, g.comVista === quer && g.quantas === 2, String(g.comVista));
}

// ---------- recusas com texto ----------
const mensagem = async (f: () => Promise<unknown>) => { try { await f(); return ""; } catch (x) { return (x as Error).message; } };
ver();
verdade("estrutura que não existe", (await mensagem(() => g.gerar("nada"))) === "Esta estrutura não existe mais na peça.");
ver(trocar("e", { suprimida: true }));
verdade("estrutura suprimida", (await mensagem(() => g.gerar("e"))) === "A estrutura está suprimida: ative-a para gerar.");
const novo = () => new EstruturasGuardadas(undefined, abrir);
const recusa = async (lista: Feature[]) => { const n = novo(); n.conferir(lista, lidasDe(lista)); await n.gerar("e"); return n.conferir(lista, lidasDe(lista)).estruturas.e; };
const movel = (tipo: string) => ({ id: 1, tipo, de: 100, ate: 200, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario" });
for (const [nome, id, o, texto, casca] of [
  ["semimonocoque", "e", { tipoEstrutura: "semimonocoque" }, "Semimonocoque ainda não é gerada: use a casca com reforço.", true],
  ["treliça", "e", { tipoEstrutura: "trelica" }, "Treliça para filme ainda não é gerada: use a casca com reforço.", true],
  ["asa com flap bipartido", "asa", { superficies: [movel("flapBipartido")] }, "A estrutura ainda não vale para flap bipartido", false],
  ["asa com flap com fenda", "asa", { superficies: [movel("flapFenda")] }, "A estrutura ainda não vale para flap", false],
  ["asa com winglet", "asa", { winglet: {} }, "A estrutura ainda não vale para asa com winglet.", false],
  ["impressora desconhecida", "e", { impressora: "outra" }, "Impressora \"outra\" desconhecida.", false],
  ["filete fora da faixa", "e", { filete: 5 }, "A largura do filete vai de 0,2 a 1,2 mm.", false],
] as [string, string, object, string, boolean][]) {
  const antes = aberturas, x = await recusa(trocar(id, o).filter((f) => f.id !== "fus")), p = x.partes[0];
  verdade(`${nome}: recusada com o motivo, sem abrir o motor de malhas`, p.estado === "falhou" && p.motivo!.startsWith(texto) && p.oferecerCasca === casca && aberturas === antes && avisosDaEstrutura(x)[0].startsWith("Asa: "), JSON.stringify(p));
}
{
  const antes = aberturas, x = await recusa(trocar("asa", { superficies: [movel("aileron")] }).filter((f) => f.id !== "fus")), p = x.partes[0], m = p.pecas.filter((q) => q.movel);
  verdade("asa com aileron: gera, com a móvel em peças próprias, e abre o motor de malhas uma vez", p.estado === "pronta" && !p.motivo && m.length > 0 && m.length < p.pecas.length && p.pecas.every((q) => q.copia !== undefined) && aberturas === antes + 1, `${p.motivo ?? ""} ${m.length} de ${p.pecas.length}, motor ${aberturas - antes}`);
}
{
  const x = ver([AERONAVE, estrutura({ partes: [estruturaDaPartePadrao("sumiu")] })]);
  verdade("sem partes e com linha órfã: dois avisos", x.e.avisos.length === 2 && /Não há asa nem fuselagem/.test(x.e.avisos[0]) && /não existe mais/.test(x.e.avisos[1]) && x.e.estado === "naoGerada");
  const c = ver([...fs, { id: "c", tipo: "carenagem", nome: "Carenagem", suprimida: false, aeronave: "g" } as Feature]);
  verdade("carenagem avisa que não entra", c.e.avisos.includes("A carenagem não entra na estrutura."));
}

// ---------- Cancelar, pane e falta de rede ----------
{
  const n = novo(), l = lidasDe(fs), estado = () => n.conferir(fs, l).estruturas.e.partes.map((p) => p.estado).join(" ");
  n.conferir(fs, l);
  let onde = "";
  const c = await n.gerar("e", { aoProgredir: (p) => { onde = `${p.feitas} ${p.etapa}`; }, cancelado: () => onde === "1 cortes" });
  verdade("cancelar no meio da 2ª parte: a 1ª fica", c.cancelado && c.refeitas.join() === "asa" && estado() === "pronta naoGerada");
  verdade("gerar depois do Cancelar faz só o que falta", (await n.gerar("e")).refeitas.join() === "fus" && estado() === "pronta pronta");
  const m = novo();
  m.conferir(fs, l);
  const [a, b] = await Promise.all([m.gerar("e"), m.gerar("e")]);
  verdade("pedido novo cancela o anterior", a.cancelado && !b.cancelado && b.refeitas.length === 2);
  const t = novo();
  t.conferir(fs, l);
  const s = t.gerar("e", { aoProgredir: (p) => { if (p.etapa === "medidas") t.esvaziar(); } });
  verdade("trocar de documento no meio: nada fica guardado", (await s).cancelado && t.quantas === 0 && t.triangulos === 0);
  const d = novo(), mudada = trocar("asa", { incidencia: 3 });
  d.conferir(fs, l);
  await d.gerar("e", { aoProgredir: (p) => { if (p.etapa === "medidas" && !p.feitas) d.conferir(mudada, lidasDe(mudada)); } });
  verdade("parte mudada durante o cálculo sai desatualizada, não pronta", d.conferir(mudada, lidasDe(mudada)).estruturas.e.partes[0].estado === "desatualizada");
}
for (const etapa of ["malha", "cortes"]) {
  const n = novo(), l = lidasDe(fs), antes = aberturas;
  n.conferir(fs, l);
  await n.gerar("e", { aoProgredir: (p) => { quebra = !p.feitas && p.etapa === etapa; } });
  quebra = false;
  const x = n.conferir(fs, l).estruturas.e, p = x.partes[0], ruins = p.estado === "falhou" ? [p.motivo] : p.pecas.flatMap((q) => (q.erro ? [q.erro] : []));
  verdade(`pane em "${etapa}": motivo na parte, motor recarregado e a outra parte pronta`, ruins.length > 0 && ruins.every((m) => !/memory/.test(m!)) && aberturas === antes + 2 && x.partes[1].estado === "pronta", JSON.stringify([ruins, aberturas - antes]));
  verdade(`pane em "${etapa}": gerar de novo refaz só ela e recupera`, (await n.gerar("e")).refeitas.join() === "asa" && !avisosDaEstrutura(n.conferir(fs, l).estruturas.e).length);
}
{
  let rede = false;
  const n = new EstruturasGuardadas(undefined, () => (rede ? abrir() : Promise.reject(new TypeError("fetch failed")))), l = lidasDe(fs);
  n.conferir(fs, l);
  verdade("sem rede: texto claro", (await mensagem(() => n.gerar("e"))) === "Não foi possível carregar o motor de malhas. Confira a conexão e gere de novo.");
  rede = true;
  verdade("a rede voltou: gera", (await n.gerar("e")).refeitas.length === 2);
}

// ---------- leitura tolerante ----------
{
  const ler = (e: object) => validarDocumento({ ...documentoVazio(), features: copiar([AERONAVE, asa0, e as Feature]) }).features[2] as FeatureEstrutura;
  const inteira = estrutura({ paredes: 3, massaTotal: 800, partes: [{ ...estruturaDaPartePadrao("asa"), passo: 70, tubos: [{ id: 1, diametro: 6, folga: 0.1, corda: 30, ate: 100 }] }] });
  verdade("salvar e reabrir não muda nada", JSON.stringify(ler(inteira)) === JSON.stringify(inteira));
  const vazia = ler({ id: "e", nome: "Estrutura", suprimida: false, tipo: "estrutura" });
  verdade("só o tipo: ganha os campos de fábrica", vazia.aeronave === "" && vazia.tipoEstrutura === "casca" && vazia.filete === 0.45 && vazia.paredes === 1 && Array.isArray(vazia.partes));
  const torta = ler({ ...estrutura(), tipoEstrutura: "gaiola", filete: "x", massaTotal: null, partes: [null, 3, { passo: 1 }, { parte: "asa", tipoEstrutura: "x", passo: "a", cortes: [{ modo: "mm", valor: 5 }, { id: 1, modo: "mm", valor: 9 }, { id: 1, modo: "mm", valor: 12 }], itens: "?" }] });
  const p = torta.partes[0];
  verdade("campos tortos acertados", torta.tipoEstrutura === "casca" && torta.filete === 0.45 && !("massaTotal" in torta) && torta.partes.length === 1 && !("tipoEstrutura" in p) && !("passo" in p) && !p.itens.length && !p.tubos.length && new Set(p.cortes.map((c) => c.id)).size === 3);
  const n = novo(), lista = [AERONAVE, asa0, torta];
  verdade("e o motor confere sem cair", n.conferir(lista, lidasDe(lista)).estruturas.e.estado === "naoGerada");
}

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
