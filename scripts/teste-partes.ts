// Aeronave, fatia A2: partes guardadas (src/kernel/partes.ts; docs/funcional/aeronave.md §5, critérios 6 e 7).
// 1) mesmo resultado do caminho antigo (as mesmas asas sem o grupo) e da reconstrução do zero; 2) contador: só a parte
// mudada é refeita; 3) filete, corte e STL fino não alteram a parte guardada; 4) falha isolada e nunca guardada;
// 5) dependências e itens (fuselagem, carenagem, superfícies: A7 e A10); 6) memória e kernel recarregado.
import opencascade from "replicad-opencascadejs";
import { getOC, makeBaseBox, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import * as op from "../src/esboco/operacoes";
import { verificar } from "../src/kernel/avaliar";
import { registroAtual } from "../src/kernel/nomes";
import { contagemPartes, esquecerPartes, PartesDaReconstrucao, type PedidoParte } from "../src/kernel/partes";
import { exportar, pecaAtual, regenerar, regenerarComRecuperacao, temPreviaAdiada } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { novaFeature, novoEsboco, type Feature, type FeatureAsa } from "../src/model";

const require = createRequire(import.meta.url);
const carregar = async () => setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
await carregar();

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
type R = ReturnType<typeof regenerar>;
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ---------- aeronave pequena ----------
function asa(id: string, naca: string, linhas: object[], geral: Partial<FeatureAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id, nome: id, mesclar: false, aeronave: "aer1", ...geral };
  const base = f.estacoes[0];
  f.estacoes = [];
  for (const l of linhas) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  }
  return f;
}
const grupo = { ...novaFeature("aeronave", 1), id: "aer1" } as Feature;
const pose = (x: number, y = 0, z = 0, giro = 0) => ({ x, y, z, giro });
const principal = () => asa("asa1", "2412", [{ corda: 100, posicao: 0 }, { corda: 70, posicao: 200, recuo: 10, altura: 15 }]);
const estab = (g: Partial<FeatureAsa> = {}) => asa("est1", "0009", [{ corda: 50, posicao: 0 }, { corda: 40, posicao: 80, recuo: 5 }], { pose: pose(320), ...g });
const deriva = (g: Partial<FeatureAsa> = {}) => asa("der1", "0009", [{ corda: 60, posicao: 0 }, { corda: 35, posicao: 70, recuo: 20 }], { inteira: false, pose: pose(315, 20, 0, 90), ...g });
const aviao = (): Feature[] => [copia(grupo), principal(), estab(), deriva()];
/** as mesmas asas fora do grupo: caminho antigo, sem partes guardadas */
const semGrupo = (fs: Feature[]) => copia(fs).filter((f) => f.tipo !== "aeronave").map((f) => { delete (f as Partial<FeatureAsa>).aeronave; return f; });
const rodar = (fs: Feature[], previa?: string, previaDepois?: boolean) => regenerar(copia(fs), 0.05, { previa, previaDepois });
const erros = (r: R) => r.erros.map((e) => `${e.id}: ${e.mensagem}`).join(" | ");

const quase = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
/** o que difere entre dois resultados (vazio = iguais) */
function diferencas(a: R, b: R, tol = 1e-9): string {
  const d: string[] = [];
  const igual = (nome: string, x: unknown, y: unknown) => { if (JSON.stringify(x) !== JSON.stringify(y)) d.push(nome); };
  const numeros = (nome: string, x: ArrayLike<number>, y: ArrayLike<number>, t: number) => {
    if (x.length !== y.length) return void d.push(`${nome}: ${x.length} × ${y.length}`);
    let pior = 0;
    for (let i = 0; i < x.length; i++) if (!quase(x[i], y[i], t)) pior = Math.max(pior, Math.abs(x[i] - y[i]));
    if (pior) d.push(`${nome}: até ${pior}`);
  };
  /** todos os números de uma estrutura, na ordem */
  const nums = (v: unknown): number[] => (typeof v === "number" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(nums) : []);
  numeros("volume", [a.volume ?? -1], [b.volume ?? -1], tol);
  igual("erros", a.erros, b.erros);
  igual("avisos", a.avisos, b.avisos);
  igual("nomes das faces", a.topologia?.faces.map((f) => [f.geom, f.nome]), b.topologia?.faces.map((f) => [f.geom, f.nome]));
  igual("nomes das arestas", a.topologia?.arestas.map((f) => [f.geom, f.nome]), b.topologia?.arestas.map((f) => [f.geom, f.nome]));
  igual("arestas de cada face", a.topologia?.arestasDaFace, b.topologia?.arestasDaFace);
  numeros("medidas da topologia", nums(a.topologia), nums(b.topologia), 1e-7);
  igual("faces por recurso", a.facesPorRecurso, b.facesPorRecurso);
  igual("corpos", a.corpos?.map((c) => [c.recurso, c.faces]), b.corpos?.map((c) => [c.recurso, c.faces]));
  numeros("medidas dos corpos", nums(a.corpos), nums(b.corpos), 1e-7);
  igual("triângulos", a.malha && [...a.malha.triangulos], b.malha && [...b.malha.triangulos]);
  igual("grupos de faces", a.malha && [...a.malha.faces].filter((_, i) => i % 3 !== 2), b.malha && [...b.malha.faces].filter((_, i) => i % 3 !== 2));
  igual("grupos de arestas", a.malha && [...a.malha.gruposArestas], b.malha && [...b.malha.gruposArestas]);
  for (const k of ["vertices", "normais", "arestas"] as const) numeros(k, a.malha?.[k] ?? [], b.malha?.[k] ?? [], 1e-5);
  return d.join("; ");
}
const conferir = (nome: string, a: R, b: R, tol?: number) => { const d = diferencas(a, b, tol); verdade(nome, !d, d); };
const lista = (l: string[]) => [...l].sort().join();
function contar(nome: string, r: R, refeitas: string[], malhas = refeitas) {
  const c = r.partes!;
  verdade(nome, lista(c.refeitas) === lista(refeitas) && lista(c.malhas) === lista(malhas), JSON.stringify(c));
}
const caixa = () => {
  const e = novoEsboco(1, { tipo: "plano", plano: "XZ", deslocamento: 0 });
  op.retangulo(e, op.ponto(e, { x: 0, y: -8 }), op.ponto(e, { x: 40, y: 8 }));
  return [e, { ...novaFeature("extrusao", 1), id: "ext1", esboco: e.id, profundidade: 12, mesclar: false } as Feature];
};

// ---------- 1. mesmo resultado do caminho antigo ----------
{
  const [e, x] = caixa();
  const depois = { ...copia(x), id: "ext2" } as Feature;
  const casos: Record<string, Feature[]> = {
    "asa, estabilizador e deriva": aviao(),
    "uma parte só": [grupo, deriva()],
    "suave e arredondada com pose": [grupo, asa("asa1", "2412", [{ corda: 100, posicao: 0 }, { corda: 70, posicao: 200 }], { transicao: "suave", ponta: "arredondada", pose: pose(10, 5, 0, 35) }), estab({ ponta: "arredondada" })],
    "com corpo comum antes e no meio": [e, x, grupo, principal(), depois, estab()],
    "partes que se cruzam": [grupo, principal(), estab({ pose: pose(20) }), deriva({ pose: pose(30, 0, 0, 90) })],
    "parte com mesclar, solta (aviso)": [grupo, principal(), estab({ mesclar: true })],
    "cópia de uma parte": [...aviao(), { ...novaFeature("moverCorpo", 1), id: "mov1", copiar: true, copias: 1, dx: 0, dy: 100, dz: 0 } as Feature],
  };
  for (const [nome, fs] of Object.entries(casos)) {
    esquecerPartes();
    const antigo = rodar(semGrupo(fs)), zero = rodar(fs), pronto = rodar(fs);
    verdade(`${nome}: sem erro, sólido válido`, !erros(pronto) && verificar(pecaAtual()!).valida, erros(pronto));
    conferir(`${nome}: 1ª reconstrução igual ao caminho antigo`, zero, antigo);
    conferir(`${nome}: com tudo pronto, igual ao caminho antigo`, pronto, antigo);
    contar(`${nome}: nada refeito na 2ª`, pronto, []);
  }
  const r = rodar(semGrupo(aviao()));
  verdade("sem Aeronave: nada guardado e nenhuma contagem", r.partes === undefined && contagemPartes().guardadas === 0);
}

// ---------- 2. contador e chave ----------
{
  esquecerPartes();
  const fs = aviao(), [, w, t, d] = fs as FeatureAsa[];
  contar("do zero: as três", rodar(fs), ["asa1", "est1", "der1"]);
  const passo = (nome: string, mudar: () => void, refeitas: string[]) => {
    mudar();
    const r = rodar(fs);
    contar(nome, r, refeitas);
    conferir(`${nome}: igual ao caminho antigo`, r, rodar(semGrupo(fs)));
    rodar(fs); // o caminho antigo tira as partes da memória: volta a guardar
  };
  passo("corda do estabilizador", () => { t.estacoes[1].corda = 35; }, ["est1"]);
  passo("mover a asa", () => { w.pose = pose(15, 8); }, ["asa1"]);
  passo("girar a deriva", () => { d.pose!.giro = 80; }, ["der1"]);
  passo("perfil da asa", () => usarPerfil(w, 0, perfilNaca("4412")), ["asa1"]);
  passo("nome e grupo não refazem", () => { w.nome = "Outra"; t.papel = undefined; }, []);
  passo("bordo de fuga", () => { d.fugaMinima = 1.2; }, ["der1"]);
  passo("trocar a ordem não refaz", () => { fs.splice(1, 3, d, w, t); }, []);

  // supressão: a parte some do modelo, fica guardada e volta na hora
  t.suprimida = true;
  const s = rodar(fs);
  verdade("suprimida: dois corpos, continua guardada", s.corpos?.length === 2 && s.partes!.guardadas === 3 && !s.partes!.refeitas.length);
  t.suprimida = false;
  contar("reativada: nada refeito", rodar(fs), []);
  verdade("fora do documento: liberada", rodar(fs.filter((f) => f.id !== "der1")).partes!.guardadas === 2);
  contar("de volta ao documento: refeita", rodar(fs), ["der1"]);
  // outra tolerância refaz a malha, não o sólido
  const fina = regenerar(copia(fs), 0.02);
  verdade("tolerância da malha: só a malha é refeita", !fina.partes!.refeitas.length && fina.partes!.malhas.length === 3 && fina.malha!.triangulos.length > rodar(fs).malha!.triangulos.length);
  // o resultado entregue não é alterado pela reconstrução seguinte, nem a cópia guardada por quem o recebe
  const a = rodar(fs), foto = JSON.stringify([a.topologia, a.corpos]);
  a.malha!.vertices.fill(7);
  a.topologia!.faces[0].centro[0] = 1e6;
  const b = rodar(fs);
  a.topologia!.faces[0].centro[0] = b.topologia!.faces[0].centro[0];
  verdade("resultados independentes entre reconstruções", JSON.stringify([b.topologia, b.corpos]) === foto && JSON.stringify([a.topologia, a.corpos]) === foto && b.malha!.vertices[0] !== 7);
  // prévia da parte em edição: não há material removido a calcular
  const p = rodar(fs, "asa1", true);
  verdade("prévia da parte: nada a mostrar em vermelho", !temPreviaAdiada() && p.previaRemovido === null && rodar(fs, "asa1").previaRemovido === null);
}

// ---------- asa guiada por curva: o esboço entra na chave ----------
{
  esquecerPartes();
  const e = novoEsboco(3, { tipo: "plano", plano: "XZ", deslocamento: 0 });
  const p = [[0, 0], [12, -100], [30, -200]].map(([x, y]) => op.ponto(e, { x, y }));
  op.spline(e, p);
  const w = { ...principal(), guiada: true, curvaAtaque: { tipo: "esboco", id: e.id } } as FeatureAsa;
  const fs: Feature[] = [e, grupo, w, estab()];
  const r0 = rodar(fs);
  conferir("asa guiada: igual ao caminho antigo", r0, rodar(semGrupo(fs)));
  rodar(fs);
  const r1 = rodar(fs);
  verdade("asa guiada pronta: estações do painel continuam no resultado", !erros(r1) && !r1.partes!.refeitas.length && JSON.stringify(r1.asas) === JSON.stringify(r0.asas) && !!r1.asas?.asa1, erros(r1));
  e.pontos.find((q) => q.id === (typeof p[2] === "string" ? p[2] : (p[2] as { id: string }).id))!.x = 45;
  contar("mudou só o esboço da curva: refaz a asa guiada, não o estabilizador", rodar(fs), ["asa1"]);
}

// ---------- 3. quem mexe na peça não altera a parte guardada ----------
{
  esquecerPartes();
  const fs = aviao();
  const r0 = rodar(fs);
  rodar(fs);
  const texto = pecaAtual()!.serialize();
  const ass = r0.topologia!.arestas.find((x) => x.nome?.includes("est1:extradorso2") && x.nome.includes("est1:ponta"))!;
  const fil = { ...novaFeature("filete", 1), id: "fil1", raio: 0.2, itens: [{ tipo: "aresta", ass }] } as unknown as Feature;
  const [e, x] = caixa();
  const corte = { ...x, id: "cor1", operacao: "cortar", profundidade: 30 } as Feature;
  const mesclada = { ...x, id: "som1", mesclar: true, profundidade: 30 } as Feature;
  for (const [nome, mais] of [["filete", [fil]], ["corte", [e, corte]], ["extrusão mesclada", [e, mesclada]]] as [string, Feature[]][]) {
    const com = [...fs, ...mais];
    const r = rodar(com);
    verdade(`${nome} sobre a parte: sem erro, peça mudou, partes prontas`, !erros(r) && !r.avisos?.length && Math.abs(r.volume! - r0.volume!) > 1e-3 && !r.partes!.refeitas.length, erros(r));
    conferir(`${nome}: igual ao caminho antigo`, r, rodar(semGrupo(com)), 1e-7);
    rodar(com);
    rodar(com);
    rodar(fs); // a 1ª volta grava a malha na forma lida, e a malha sairia no texto
    const volta = rodar(fs);
    verdade(`${nome} retirado: a parte volta idêntica (texto BREP)`, !volta.partes!.refeitas.length && pecaAtual()!.serialize() === texto);
  }
  // STL a 0,01 mm grava a malha fina na forma exportada, não na guardada
  exportar("stl");
  conferir("depois de exportar STL: mesma malha de tela", rodar(fs), r0);
}

// ---------- 4. falha isolada ----------
{
  esquecerPartes();
  const fs = aviao(), t = fs[2] as FeatureAsa;
  rodar(fs);
  const corda = t.estacoes[1].posicao;
  t.estacoes[1].posicao = 0; // painel sem envergadura: o motor recusa
  const r = rodar(fs);
  verdade("parte com falha: erro nela, as outras prontas", r.erros.length === 1 && r.erros[0].id === "est1" && r.corpos?.length === 2 && !r.partes!.refeitas.length && r.partes!.guardadas === 2, erros(r));
  const de = rodar(fs);
  verdade("falha não fica guardada: o erro continua na seguinte", de.erros.length === 1 && de.erros[0].mensagem === r.erros[0].mensagem && de.partes!.guardadas === 2);
  t.estacoes[1].posicao = corda;
  contar("corrigida: só ela é refeita", rodar(fs), ["est1"]);
  // cada tipo de papel falhando, uma de cada vez
  for (const id of ["asa1", "der1"]) {
    const ruim = copia(fs);
    (ruim.find((f) => f.id === id) as FeatureAsa).estacoes[1].posicao = 0;
    const q = rodar(ruim);
    verdade(`falha em ${id}: as outras duas continuam`, q.erros.length === 1 && q.erros[0].id === id && q.corpos?.length === 2);
  }
}

// ---------- 5. dependências e itens, com motores de brinquedo ----------
{
  esquecerPartes();
  let calculos: string[] = [];
  const cubo = (id: string, lado: number, mais: Partial<PedidoParte> = {}): PedidoParte => ({
    recurso: id, dados: { lado }, ...mais,
    calcular: (forma) => {
      calculos.push(id);
      if (lado <= 0) throw new Error("lado");
      let s = makeBaseBox(lado, lado, lado) as unknown as Shape3D;
      for (const d of mais.depende ?? []) { const o = forma(d); s = s.fuse(o) as Shape3D; o.delete(); }
      return { solido: s, faces: [], avisos: [`lado ${lado}`] };
    },
  });
  const giro = (pedidos: PedidoParte[], documento?: string[]) => {
    calculos = [];
    const p = new PartesDaReconstrucao(0.05, registroAtual()!);
    const erro: string[] = [], avisos: string[] = [];
    for (const x of pedidos) try { avisos.push(...p.obter(x).avisos); } catch (e) { erro.push(`${x.recurso}: ${(e as Error).message}`); }
    const ids = new Set(pedidos.map((x) => x.recurso));
    p.terminar(new Set(documento ?? ids), ids);
    return { calculos: calculos.join(), erro, avisos, guardadas: p.contagem.guardadas };
  };
  const car = (raio: number): PedidoParte => cubo("car", raio, { depende: ["asa", "fus"] });
  const conjunto = (a: number, f: number, c: number, e = 5) => [cubo("asa", a), cubo("fus", f), cubo("est", e), car(c)];
  verdade("dependência, do zero: tudo calculado", giro(conjunto(10, 20, 3)).calculos === "asa,fus,est,car");
  const q = giro(conjunto(10, 20, 3));
  verdade("nada mudou: nada calculado, avisos repetidos", q.calculos === "" && q.avisos.join() === "lado 10,lado 20,lado 5,lado 3");
  verdade("mudou a asa: ela e a carenagem", giro(conjunto(11, 20, 3)).calculos === "asa,car");
  verdade("mudou a carenagem: só ela", giro(conjunto(11, 20, 4)).calculos === "car");
  verdade("mudou o estabilizador: a carenagem não depende dele", giro(conjunto(11, 20, 4, 6)).calculos === "est");
  const f = giro(conjunto(0, 20, 4, 6));
  verdade("asa com falha: a carenagem diz o motivo, o resto continua", f.calculos === "asa" && f.erro.length === 2 && /depende/.test(f.erro[1]) && f.guardadas === 2, f.erro.join(" | "));
  verdade("asa de volta: ela e a carenagem", giro(conjunto(11, 20, 4, 6)).calculos === "asa,car");
  const flap = (g: number): PedidoParte => ({ ...cubo("asa", g), item: "flap1" });
  const base = conjunto(11, 20, 4, 6);
  verdade("item do recurso: guardado à parte", giro([...base, flap(2)]).calculos === "asa" && giro([...base, flap(3)]).calculos === "asa" && giro([...base, flap(3)]).guardadas === 5);
  verdade("item retirado da asa: liberado", giro(base).guardadas === 4);
  verdade("recursos fora do documento: liberados", giro([cubo("asa", 11)]).guardadas === 1);
}

// ---------- 6. memória e kernel recarregado ----------
{
  esquecerPartes();
  setFlagsFromString("--expose-gc");
  const gc = runInNewContext("gc") as () => void;
  const oc = () => getOC() as any;
  const total = () => oc().wasmMemory.buffer.byteLength / 2 ** 20;
  /** Ocupa a memória livre do kernel até sobrarem ~`livre` MB: aí o que ficar preso o faz crescer. */
  const lastro = (livre: number) => {
    const antes = total();
    while (total() === antes) oc().___libc_malloc(2 ** 20);
    for (let k = total() - antes - livre - 1; k > 0; k--) oc().___libc_malloc(2 ** 20);
  };
  const fs = aviao(), t = fs[1] as FeatureAsa;
  /** MB que o kernel cresce em `n` edições, com ~20 MB livres (sem limpar a triangulação das partes, cresce 36) */
  const crescimento = async (n: number) => {
    await carregar();
    let inicio = 0;
    for (let i = 0; i < n + 3; i++) {
      t.estacoes[1].corda = 60 + (i % 9);
      const r = rodar(fs);
      if (i && r.partes!.refeitas.join() !== "asa1") return NaN;
      // o coletor solta as formas da reconstrução anterior, como no navegador
      gc();
      await new Promise((ok) => setTimeout(ok, 0));
      if (i === 2) { lastro(20); inicio = total(); }
    }
    return total() - inicio;
  };
  const cresceu = await crescimento(30);
  verdade("30 edições seguidas: o kernel não cresce (menos de 0,7 MB por edição)", cresceu === 0, `(${cresceu} MB)`);

  // pane: outro OpenCascade no lugar; nada do antigo pode ser usado nem apagado
  const r0 = rodar(fs);
  await carregar();
  const r1 = rodar(fs);
  contar("kernel recarregado: tudo refeito", r1, ["asa1", "est1", "der1"]);
  conferir("kernel recarregado: mesmo resultado", r1, r0);
  const r2 = await regenerarComRecuperacao(copia(fs), 0.05, {}, carregar);
  verdade("kernel recarregado: prontas de novo", !erros(r2) && !r2.partes!.refeitas.length && listarSolidos(pecaAtual()!).length === 3);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
if (falhas) process.exit(1);
