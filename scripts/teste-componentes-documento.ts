// Teste da peça .wjcad dos componentes (src/componentes/documento.ts) no kernel em Node: esboços sem grau de liberdade,
// 1 corpo, volume contra a união das malhas da receita a 1 %, gravar e abrir, e variáveis mudadas contra o
// gerador com a ficha mudada. `--todas` passa por todas as fichas da base (lento, fora do `pnpm teste`).
import opencascade from "replicad-opencascadejs";
import { getOC, setOC } from "replicad";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { validarDocumento, type Documento } from "../src/model";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { aplicarEquacoes } from "../src/equacoes";
import { SolverEsboco } from "../src/esboco/solver";
import { abrirMalha, conferir } from "../src/aeronave/estrutura/malha";
import { documentoDoComponente, fichaCom, GERADORES } from "../src/componentes/documento";
import { ErroReceita, malhaDaPrimitiva } from "../src/componentes/malha";
import { ehReceita, fatorDoPoligono, lados, type P2, type Primitiva } from "../src/componentes/receita";
import type { Registro } from "../src/componentes/tipos";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));
const solver = await SolverEsboco.criar(), k = await abrirMalha();
const todas = process.argv.includes("--todas");

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
}
const fichas = (c: string): Registro[] => { const d = JSON.parse(readFileSync(`src/componentes/dados/${c}.json`, "utf8")); return Array.isArray(d) ? d : d.registros; };

/** Interpolação cúbica suave (spline natural) pelos pontos. */
function suave(p: P2[]): (x: number) => number {
  const n = p.length, h = p.slice(1).map((q, i) => q[0] - p[i][0]), m: number[] = Array(n).fill(0), c = [...m], d = [...m];
  for (let i = 1; i < n - 1; i++) {
    const b = 2 * (h[i - 1] + h[i]) - h[i - 1] * c[i - 1];
    c[i] = h[i] / b;
    d[i] = (6 * ((p[i + 1][1] - p[i][1]) / h[i] - (p[i][1] - p[i - 1][1]) / h[i - 1]) - h[i - 1] * d[i - 1]) / b;
  }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > p[i + 1][0]) i++;
    const a = (p[i + 1][0] - x) / h[i], b = 1 - a;
    return a * p[i][1] + b * p[i + 1][1] + ((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h[i] ** 2 / 6;
  };
}
/**
 * Pá com `n` vezes mais estações. A receita só dá a corda nas estações: a malha da tela liga uma à outra com triângulos retos e o
 * loft passa por elas numa curva. Medido em 4 hélices contra o loft: malha da tela 1,9 a 2,9 % menor na pá; afinada com a corda em
 * reta ainda 1,1 a 2,2 % (a forma entre estações é outra); afinada com a corda suave, até 0,35 % (n = 8). Por isso a referência é a suave.
 */
function paFina(p: Extract<Primitiva, { tipo: "pa" }>, n = 8): Primitiva {
  const f = suave(p.cordas);
  return { ...p, cordas: p.cordas.flatMap((q, i): P2[] => {
    const s = p.cordas[i + 1];
    return s ? Array.from({ length: n }, (_, j): P2 => { const t = q[0] + ((s[0] - q[0]) * j) / n; return [t, j ? f(t) : q[1]]; }) : [q];
  }) };
}

/** A mesma receita com os círculos facetados na área do círculo de verdade: tira da conta o erro do polígono. A pá sai com estações finas. */
function areaCerta(p: Primitiva): Primitiva {
  const f = (r: number) => 1 / Math.sqrt(fatorDoPoligono(lados(r)));
  const redondo = (c: P2[]): P2[] => {
    const u = c.reduce((s, q) => s + q[0], 0) / c.length, v = c.reduce((s, q) => s + q[1], 0) / c.length, r = Math.hypot(c[0][0] - u, c[0][1] - v);
    if (c.length < 6 || c.some((q) => Math.abs(Math.hypot(q[0] - u, q[1] - v) - r) > 1e-6)) return c;
    const g = 1 / Math.sqrt(fatorDoPoligono(c.length));
    return c.map((q) => [u + (q[0] - u) * g, v + (q[1] - v) * g]);
  };
  if (p.tipo === "cilindro") return { ...p, raio: p.raio * f(p.raio) };
  if (p.tipo === "revolucao") { const g = f(Math.max(...p.perfil.map((q) => q[1]))); return { ...p, perfil: p.perfil.map(([t, r]) => [t, r * g]) }; }
  if (p.tipo === "extrusao") return { ...p, contorno: redondo(p.contorno), furos: p.furos?.map(redondo) };
  if (p.tipo === "pa") return paFina(p);
  return p;
}
/** Volume e caixa da união das malhas: [volume bruto, volume com a área certa, caixa]. */
function daReceita(r: Registro) {
  const x = GERADORES[r.categoria]!(r);
  if (!ehReceita(x)) throw new Error(x.falta.join(", "));
  const medir = (ps: Primitiva[]) => conferir(k.unir(ps.map((p) => k.deMalha(malhaDaPrimitiva(p)))), {});
  const pos = x.pecas.flatMap((q) => { const m = malhaDaPrimitiva(q.p.tipo === "pa" ? paFina(q.p) : q.p).pos; return Array.from({ length: m.length / 3 }, (_, i) => [m[3 * i], m[3 * i + 1], m[3 * i + 2]]); });
  const caixa = [0, 1, 2].flatMap((i) => [pos.reduce((s, q) => Math.min(s, q[i]), 1e9), pos.reduce((s, q) => Math.max(s, q[i]), -1e9)]);
  return { bruto: medir(x.pecas.map((q) => q.p)).volume, certo: medir(x.pecas.map((q) => areaCerta(q.p))).volume, caixa };
}
/** O sólido passa no BRepCheck: volume certo não garante forma sem defeito. */
function valido(forma: any): boolean {
  const oc = getOC() as any, a = new oc.BRepCheck_Analyzer(forma, true, false), v: boolean = a.IsValid_1 ? a.IsValid_1() : a.IsValid();
  a.delete();
  return v;
}
/** Como o app: equações, solver nos esboços e kernel. */
function construir(entrada: Documento) {
  const doc = structuredClone(entrada), problemas: string[] = aplicarEquacoes(doc).erros;
  for (const f of doc.features) if (f.tipo === "esboco") {
    const s = solver.resolver(f);
    if (s.gl !== 0) problemas.push(`${f.nome}: ${s.gl} graus de liberdade`);
  }
  const r = regenerar(doc.features) as any;
  problemas.push(...r.erros.map((e: any) => `erro: ${e.mensagem ?? JSON.stringify(e)}`), ...(r.avisos ?? []).map((e: any) => `aviso: ${e.mensagem ?? JSON.stringify(e)}`));
  if (r.corpos?.length !== 1) problemas.push(`${r.corpos?.length} corpos`);
  const peca = pecaAtual();
  if (!peca || !valido(peca.wrapped)) problemas.push("sólido inválido (BRepCheck)");
  const v = Array.from((r.malha?.vertices ?? []) as number[]);
  const lado = (i: number, f: (a: number, b: number) => number, z: number) => v.reduce((s, x, j) => (j % 3 === i ? f(s, x) : s), z);
  return { problemas, volume: (r.volume ?? 0) as number, caixa: [0, 1, 2].flatMap((i) => [lado(i, Math.min, 1e9), lado(i, Math.max, -1e9)]) };
}
const pct = (a: number, b: number) => (a / b - 1) * 100;
function comparar(nome: string, r: Registro, doc: Documento) {
  const c = construir(doc), m = daReceita(r), dif = pct(c.volume, m.certo);
  const caixa = Math.max(...c.caixa.map((v, i) => Math.abs(v - m.caixa[i])));
  verdade(nome, !c.problemas.length && Math.abs(dif) <= 1 && caixa < 0.15,
    [`volume ${dif.toFixed(2)} %, bruto ${pct(c.volume, m.bruto).toFixed(2)} %, caixa ${caixa.toFixed(3)} mm`, ...c.problemas.slice(0, 3)].join("; "));
  return c;
}

function testar(r: Registro, mudar?: number) {
  const nome = `${r.categoria} ${r.modelo}`;
  let x: ReturnType<typeof documentoDoComponente>;
  try { x = documentoDoComponente(r); } catch (e) { if (e instanceof ErroReceita) return console.log(`--   ${nome}: ${e.message}`); throw e; }
  if ("falta" in x) return console.log(`--   ${nome}: falta ${x.falta.join(", ")}`);
  const c = comparar(nome, r, x.doc);
  if (!mudar) return;
  const lido = construir(validarDocumento(JSON.parse(JSON.stringify(x.doc))));
  verdade(`${nome}: gravar e abrir dá o mesmo volume`, Math.abs(lido.volume - c.volume) < 1e-6 * c.volume);
  verdade(`${nome}: estado e registro nas propriedades`, x.doc.propriedades!.Estado === r.estado && x.doc.propriedades!.Registro === r.id && !("biblioteca" in x.doc.propriedades!) && !("apoio" in x.doc.propriedades!));
  const novo = Object.fromEntries(x.doc.variaveis!.slice(0, mudar).map((v) => [v.nome, v.nome === "Pas" ? Number(v.expr) + 1 : Number(v.expr) * 1.04]));
  const d = structuredClone(x.doc);
  for (const v of d.variaveis!) if (novo[v.nome] !== undefined) v.expr = String(novo[v.nome]);
  verdade(`${nome}: tem variáveis`, x.ligadas.length > 0, `${x.ligadas.join(", ")}; sem ligação: ${x.semLigacao.join(", ") || "nenhuma"}`);
  comparar(`${nome} com ${Object.keys(novo).join(", ")} mudadas`, fichaCom(r, novo), d);
}

if (todas) for (const c of Object.keys(GERADORES)) for (const r of fichas(c)) testar(r);
else {
  const primeira = (c: string, certo: (r: Registro) => boolean = () => true) => fichas(c).find((r) => { try { return certo(r) && ehReceita(GERADORES[r.categoria]!(r)); } catch { return false; } });
  const casos = process.argv[2] ? [process.argv[2]].filter((c) => c !== "horn") : ["bateria", "servo", "motorEletrico", "esc", "receptor", "helice", "braco"];
  for (const c of casos) { const r = primeira(c, (q) => c !== "servo" || q.modelo.includes("HS-311")); if (r) testar(r, 3); else verdade(`${c}: há ficha que desenha`, false); }
  // horn: a base ainda não tem ficha com todas as medidas
  const med = (v: number) => ({ v, f: 1, t: "medido" as const });
  const horn: Registro = {
    id: "horn-ficticio", categoria: "horn", forma: "basePlana", fabricante: "Fábrica de Teste", modelo: "Horn de Exemplo", estado: "rascunho", revisao: 1,
    fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO: ficha inventada para o teste", data: "2026-12-28", oficial: false }],
    p: { espessura: med(2), baseComprimento: med(24), baseLargura: med(16), alturaUtil: med(20) },
    furos: { v: [10, 14, 18].map((y) => ({ x: 0, y, z: 0, d: 1.6, uso: "acionamento" as const })), f: 1, t: "medido" },
  };
  if (!process.argv[2] || process.argv[2] === "horn") testar(horn, 3);
  const deVerdade = GERADORES.horn!;
  GERADORES.horn = () => ({ pecas: [{ nome: "pino", cor: 0, p: { tipo: "cilindro", de: [0, 0, 0], ate: [5, 5, 0], raio: 1 } }], apoio: { blocos: [], furos: [], assento: { ponto: [0, 0, 0], normal: [0, 1, 0] } } as never, centroDeMassa: [0, 0, 0] });
  let recusa = "";
  try { documentoDoComponente(horn); } catch (e) { if (!(e instanceof ErroReceita)) throw e; recusa = e.message; } finally { GERADORES.horn = deVerdade; }
  verdade("cilindro inclinado é recusado com o nome da peça", recusa.includes('"pino"') && recusa.includes("inclinado"), recusa);
  const semMedida = structuredClone(fichas("bateria")[0]);
  semMedida.p = {};
  const f = documentoDoComponente(semMedida);
  verdade("sem medidas, recusa dizendo o que falta", "falta" in f && f.falta.length > 0, "falta" in f ? f.falta.join(", ") : "");
}
if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1); }
console.log("Componentes em .wjcad: tudo certo");
