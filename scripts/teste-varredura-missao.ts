// Teste da varredura da missão (src/aerofolios/varreduraMissao.ts) e da guarda das polares (guardaPolares.ts): dois
// estágios, parcial, cancelar, segunda vez sem conta, perfil editado, aparelho cheio/bloqueado/travado e sem os pesos.
// Usa uma polar de brinquedo; no fim, com os pesos (`pnpm pesos`), a rede de verdade: critérios 7 e 8 do §10 e o tempo.
import { existsSync, readFileSync } from "node:fs";
import { NACA_DE_FABRICA } from "../src/aerofolios/catalogo";
import { CONDICOES_GUARDADAS, chaveCondicao, degrauRe, formaDoPerfil, GuardaPolares, type LojaGuarda } from "../src/aerofolios/guardaPolares";
import { calcularMissao, CONJUNTOS_PESOS, type LimitesMissao, type Missao, type Pesos } from "../src/aerofolios/missao";
import { ajustarKulfan, contornoSelig } from "../src/aerofolios/kulfan";
import { lerPesos } from "../src/aerofolios/neuralfoil";
import { perfilNaca, type PerfilAero } from "../src/aerofolios/perfil";
import { ORIGEM_PESOS, PesosAusentes } from "../src/aerofolios/pesosPolares";
import { ALFAS_VARREDURA, resumirPolar, varrerPerfis, type CurvasPolar, type LadosPerfil } from "../src/aerofolios/polar";
import { varrerMissao, type AndamentoMissao, type EntradaMissao, type FontesMissao, type PerfilDaMissao } from "../src/aerofolios/varreduraMissao";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const igual = (nome: string, v: unknown, esperado: unknown) => verdade(nome, JSON.stringify(v) === JSON.stringify(esperado), JSON.stringify(v));

const TREINADOR: Missao = { massa: 1.5, vCruzeiro: 14, vEstol: 8, area: 42, alongamento: 5.5, temperatura: 25, altitude: 800, incidencia: 2, oswald: 0.8 };
const PLANADOR: Missao = { massa: 1.2, vCruzeiro: 10, vEstol: 7, area: 40, alongamento: 12, temperatura: 20, altitude: 0, incidencia: 2, oswald: 0.8 };
const LIMITES: LimitesMissao = { narizMax: 12, espessuraMin: 7, bordoFugaMin: 0 };
const pesosDe = (id: string): Pesos => ({ ...CONJUNTOS_PESOS.find((c) => c.id === id)!.pesos });

// ---------- montagem: importados de mentira, com a altura do 1º ponto dizendo o Cl máximo ----------
type Falso = { espessura: number; clMax: number; versao?: number };
const lados = (f: Falso): LadosPerfil => ({ extradorso: [[0, 0], [0.5, f.clMax], [1, f.versao ?? 0]], intradorso: [[0, 0], [1, 0]] });
const CATALOGO = new Map<string, Falso>(Array.from({ length: 120 }, (_, i) => [`imp:p${i}`, { espessura: 5 + (i % 12), clMax: 1 + (i % 7) * 0.08, versao: i }]));
const perfisDe = (c: Map<string, Falso>): PerfilDaMissao[] => [...c].map(([id, f]) => ({ id, nome: id, espessura: f.espessura, bordoFuga: 0.3 }));

function falsa(p: LadosPerfil, re: number): CurvasPolar {
  const alfa = [...ALFAS_VARREDURA], topo = p.extradorso[1][1], alfaMax = -2 + topo / 0.105;
  const cl = alfa.map((a) => (a <= alfaMax ? 0.105 * (a + 2) : topo - 0.05 * (a - alfaMax)));
  const k = (v: number) => alfa.map(() => v);
  return { alfa, cl, cd: k(0.01 + topo / 300 + 100 / re), cm: k(-0.05), confianca: k(0.95), xtrSup: null, xtrInf: null };
}

class LojaFalsa implements LojaGuarda {
  dados = new Map<string, { id: string }>();
  async ler(id: string) { return structuredClone(this.dados.get(id)); }
  async por(r: { id: string }) { this.dados.set(r.id, structuredClone(r)); }
  async apagar(id: string) { this.dados.delete(id); }
  async chaves() { return [...this.dados.keys()]; }
}

/** Fontes com contagem: `contas` = "id@re" na ordem. */
function montar(guarda: GuardaPolares, catalogo = CATALOGO, extra: Partial<FontesMissao> = {}) {
  const contas: string[] = [];
  let motores = 0;
  const fontes: FontesMissao = {
    guarda,
    formas: async (ids) => new Map(ids.flatMap((id): [string, string][] => (catalogo.has(id) ? [[id, formaDoPerfil(lados(catalogo.get(id)!))]] : []))),
    perfil: async (id) => (catalogo.has(id) ? lados(catalogo.get(id)!) : null),
    varredor: async () => {
      motores++;
      return async (itens, op) => {
        for (let i = 0; i < itens.length; i += op.lote!) {
          if (op.cancelado?.()) return false;
          const rs = [];
          for (const { id, perfil } of itens.slice(i, i + op.lote!)) {
            contas.push(`${id}@${op.re}`);
            try {
              const curvas = falsa((await perfil())!, op.re);
              rs.push({ id, curvas, resumo: resumirPolar(curvas), desvioForma: id === "imp:p11" ? 0.02 : 0.001 });
            } catch (e) {
              rs.push({ id, erro: (e as Error).message });
            }
          }
          op.aoLote?.(rs, 0, 0);
          await op.ceder?.();
        }
        return !op.cancelado?.();
      };
    },
    ...extra,
  };
  return { fontes, contas, motores: () => motores };
}
const entrada = (e: Partial<EntradaMissao> = {}): EntradaMissao => ({ missao: TREINADOR, limites: LIMITES, pesos: pesosDe("treinador"), perfis: perfisDe(CATALOGO), ...e });
const rodar = (e: EntradaMissao, f: FontesMissao, op: { sinal?: AbortSignal; aoAndar?: (a: AndamentoMissao) => void; intervalo?: number } = {}) =>
  varrerMissao(e, f, { sinal: new AbortController().signal, intervalo: 0, ceder: () => new Promise((ok) => setTimeout(ok)), ...op });
const RE_E = degrauRe(calcularMissao(TREINADOR).reEstol), RE_C = degrauRe(calcularMissao(TREINADOR).reCruzeiro);

// ---------- degraus e chaves ----------
{
  let pior = 0;
  for (let re = 1100; re < 1e9; re *= 1.0137) pior = Math.max(pior, Math.abs(degrauRe(re) / re - 1));
  verdade("degraus de Reynolds: no máximo 2,5 % de diferença", pior < 0.0251 && degrauRe(1000) >= 1000, `${(100 * pior).toFixed(2)} %`);
  igual("degrau de um degrau é ele mesmo", degrauRe(degrauRe(123_456)), degrauRe(123_456));
  verdade("a chave leva a versão da rede", chaveCondicao(2e5).includes(ORIGEM_PESOS.versao) && chaveCondicao(2e5).includes(ORIGEM_PESOS.sha256Arquivo.slice(0, 12)));
  const p = perfilNaca("2412"), q = structuredClone(p);
  q.extradorso[40][1] += 1e-9;
  verdade("forma: igual para a cópia, outra para um ponto mexido", formaDoPerfil(p) === formaDoPerfil(structuredClone(p)) && formaDoPerfil(p) !== formaDoPerfil(q), formaDoPerfil(p));
}

// ---------- dois estágios, parcial e segunda vez ----------
const loja = new LojaFalsa();
const guarda = new GuardaPolares(async () => loja);
let primeira = "";
{
  const a = montar(guarda), parciais: AndamentoMissao[] = [];
  const r = await rodar(entrada(), a.fontes, { aoAndar: (x) => parciais.push(x) });
  primeira = JSON.stringify(r.selecao);
  const grossos = [...CATALOGO].filter(([, f]) => f.espessura >= 7).length;
  const e = a.contas.filter((c) => c.endsWith(`@${RE_E}`)), c = a.contas.filter((x) => x.endsWith(`@${RE_C}`));
  verdade("estol só de quem passou na geometria", e.length === grossos && new Set(e).size === grossos, `${e.length} de ${CATALOGO.size}`);
  verdade("cruzeiro só de quem passou no estol", c.length === r.selecao.aprovados.length && c.length > 0 && c.length < e.length && r.selecao.cortes.estol === e.length - c.length, `${c.length}`);
  verdade("completa e sem nada faltando", r.estado === "completa" && r.feitos === grossos && r.total === grossos && !r.selecao.faltam.estol.length && !r.selecao.faltam.cruzeiro.length);
  igual("progresso: Perfil N de M", parciais.map((x) => x.feitos), [0, 25, 50, 75, 100].filter((n) => n < grossos));
  verdade("parcial já traz perfis com nota no 1º lote", parciais[0].selecao.aprovados.length === 0 && parciais[1].selecao.aprovados.length > 0);
  verdade("desvio da forma chega ao selo", r.selecao.aprovados.some((p) => p.formaAproximada && p.id === "imp:p11") && r.selecao.aprovados.filter((p) => p.formaAproximada).length === 1);

  const b = montar(guarda);
  const s = await rodar(entrada(), b.fontes);
  verdade("segunda vez: nenhuma polar, rede nem pedida e lista idêntica", !b.contas.length && !b.motores() && s.total === 0 && JSON.stringify(s.selecao) === primeira);
  await guarda.gravar([]);
  const c2 = montar(new GuardaPolares(async () => loja));
  const t = await rodar(entrada(), c2.fontes);
  verdade("app reaberto: vem do aparelho, lista idêntica", !c2.contas.length && JSON.stringify(t.selecao) === primeira);

  const d = montar(guarda);
  await rodar(entrada({ pesos: pesosDe("planador"), limites: { ...LIMITES, espessuraMin: 10, narizMax: 10 }, missao: { ...TREINADOR, massa: 1.505 } }), d.fontes);
  igual("pesos, limites mais apertados e 5 g a mais: nenhuma conta", d.contas, []);
  await rodar(entrada({ limites: { ...LIMITES, espessuraMin: 6 } }), d.fontes);
  igual("limite afrouxado: só os que voltaram", new Set(d.contas.map((x) => x.split("@")[0])).size, [...CATALOGO].filter(([, f]) => f.espessura === 6).length);

  const editado = new Map(CATALOGO).set("imp:p10", { ...CATALOGO.get("imp:p10")!, clMax: 1.9 });
  const f = montar(guarda, editado);
  const u = await rodar(entrada(), f.fontes);
  igual("perfil editado: só ele é recalculado", f.contas, [`imp:p10@${RE_E}`, `imp:p10@${RE_C}`]);
  verdade("perfil editado usa a polar nova", Math.abs(u.selecao.aprovados.find((p) => p.id === "imp:p10")!.clMax - 1.9) < 0.06);
}

// ---------- cancelar ----------
{
  const g = new GuardaPolares(null), a = montar(g), aborto = new AbortController(), parciais: number[] = [];
  const r = await rodar(entrada(), a.fontes, { sinal: aborto.signal, aoAndar: (x) => (parciais.push(x.feitos), x.feitos >= 50 && aborto.abort()) });
  verdade("cancelar para no lote seguinte", r.estado === "cancelada" && r.feitos === 50 && parciais.at(-1) === 50 && a.contas.length <= 100, `${r.feitos} de ${r.total}`);
  verdade("cancelada mantém o parcial e diz o que falta", r.selecao.aprovados.length > 0 && r.selecao.faltam.estol.length === r.total - 50 && r.selecao.sugestoes.length === 0);
  // corta no meio de um lote (depois do estol, antes do cruzeiro)
  const b = montar(new GuardaPolares(null)), meio = new AbortController();
  const varredor = b.fontes.varredor;
  b.fontes.varredor = async () => { const v = await varredor(); return async (i, o) => { const x = await v(i, o); meio.abort(); return x; }; };
  const m = await rodar(entrada(), b.fontes, { sinal: meio.signal });
  verdade("cancelar entre os estágios: ninguém entra com meia conta", m.estado === "cancelada" && !m.selecao.aprovados.length && m.selecao.faltam.cruzeiro.length > 0 && b.contas.every((c) => c.endsWith(`@${RE_E}`)));
  const c = montar(g);
  const s = await rodar(entrada(), c.fontes);
  verdade("retomar calcula só o resto e dá a lista de sempre", s.total === r.total - 50 && JSON.stringify(s.selecao) === primeira);
  const antes = new AbortController();
  antes.abort();
  const n = montar(new GuardaPolares(null));
  verdade("cancelada antes de começar: nenhuma conta", (await rodar(entrada(), n.fontes, { sinal: antes.signal })).estado === "cancelada" && !n.contas.length);
  const rede = new AbortController();
  setTimeout(() => rede.abort(), 20);
  const d = montar(new GuardaPolares(null), CATALOGO, { varredor: () => new Promise(() => {}) });
  verdade("cancelar não espera o download dos pesos", (await rodar(entrada(), d.fontes, { sinal: rede.signal })).estado === "cancelada");
  // duas missões ao mesmo tempo, na mesma guarda
  const junto = new GuardaPolares(null), x = montar(junto), y = montar(junto);
  const [rx, ry] = await Promise.all([rodar(entrada(), x.fontes), rodar(entrada({ missao: PLANADOR, pesos: pesosDe("planador") }), y.fontes)]);
  const so = await rodar(entrada({ missao: PLANADOR, pesos: pesosDe("planador") }), montar(new GuardaPolares(null)).fontes);
  verdade("duas missões ao mesmo tempo não se misturam", JSON.stringify(rx.selecao) === primeira && JSON.stringify(ry.selecao) === JSON.stringify(so.selecao));
}

// ---------- sem os pesos ----------
{
  const semPesos = { varredor: () => Promise.reject(new PesosAusentes("Conecte e tente de novo.")) };
  const r = await rodar(entrada(), montar(new GuardaPolares(null), CATALOGO, semPesos).fontes);
  verdade("sem os pesos: cortes geométricos, aviso, sem nota nem sugestões", r.estado === "semPesos" && r.aviso === "Conecte e tente de novo." && r.selecao.cortes.espessura === 20 && !r.selecao.aprovados.length && !r.selecao.sugestoes.length && r.selecao.numeros.corda > 0);
  // com parte na guarda, também não mistura
  const s = await rodar(entrada({ limites: { ...LIMITES, espessuraMin: 5 } }), montar(guarda, CATALOGO, semPesos).fontes);
  verdade("sem os pesos e parte na guarda: nenhuma lista pela metade", s.estado === "semPesos" && !s.selecao.aprovados.length);
  verdade("sem os pesos, mas tudo na guarda: completa", JSON.stringify((await rodar(entrada(), montar(guarda, CATALOGO, semPesos).fontes)).selecao) === primeira);
  const outro = await rodar(entrada(), montar(new GuardaPolares(null), CATALOGO, { varredor: () => Promise.reject(new Error("defeito")) }).fontes).then(() => "", (e) => e.message);
  igual("outro erro não é engolido", outro, "defeito");
}

// ---------- guarda: limite, limpeza e aparelho com problema ----------
{
  const l = new LojaFalsa(), g = new GuardaPolares(async () => l);
  l.dados.set("neuralfoil-velha|n9|re1", { id: "neuralfoil-velha|n9|re1" });
  for (const massa of [1, 1.5, 2, 2.5]) await rodar(entrada({ missao: { ...TREINADOR, massa, vEstol: 6 + 2 * massa, vCruzeiro: 20 + 2 * massa } }), montar(g).fontes);
  await g.gravar([]);
  const chaves = await l.chaves();
  verdade(`ficam as ${CONDICOES_GUARDADAS} condições mais recentes; a de outra versão sai`, chaves.length === CONDICOES_GUARDADAS + 1 && !chaves.some((k) => k.includes("velha")), `${chaves.length - 1}`);
  const ultima = calcularMissao({ ...TREINADOR, massa: 2.5, vEstol: 11, vCruzeiro: 25 });
  verdade("a última missão está entre elas", [ultima.reEstol, ultima.reCruzeiro].every((re) => chaves.includes(chaveCondicao(degrauRe(re)))));

  const cheia = new LojaFalsa();
  cheia.por = async () => { throw new DOMException("cheio", "QuotaExceededError"); };
  const estragada = new LojaFalsa();
  for (const re of [RE_E, RE_C]) estragada.dados.set(chaveCondicao(re), { id: chaveCondicao(re), formas: ["x", 3], dados: new Float32Array(5) } as { id: string });
  const travada = { ...new LojaFalsa(), ler: () => new Promise(() => {}), por: async () => {}, apagar: async () => {}, chaves: async () => [] } as LojaGuarda;
  const casos: [string, () => Promise<LojaGuarda>][] = [
    ["cheio", async () => cheia], ["bloqueado", () => Promise.reject(new Error("bloqueado"))],
    ["que lança na hora", () => { throw new Error("SecurityError"); }], ["com registro estragado", async () => estragada], ["que não responde", async () => travada],
  ];
  await Promise.all(casos.map(async ([nome, abrir]) => {
    const gg = new GuardaPolares(abrir);
    const um = await rodar(entrada(), montar(gg).fontes), dois = montar(gg);
    const r2 = await rodar(entrada(), dois.fontes);
    await gg.gravar([]);
    verdade(`aparelho ${nome}: calcula e a memória serve à segunda vez`, JSON.stringify(um.selecao) === primeira && JSON.stringify(r2.selecao) === primeira && !dois.contas.length);
  }));

  // coordenadas que somem ou não abrem: erro só desta vez
  const g2 = new GuardaPolares(null), perfis = [...perfisDe(CATALOGO), { id: "imp:sumiu", nome: "sumiu", espessura: 12, bordoFuga: 0.3 }];
  const r = await rodar(entrada({ perfis }), montar(g2).fontes);
  const de_volta = new Map(CATALOGO).set("imp:sumiu", { espessura: 12, clMax: 1.45, versao: 1 }), v = montar(g2, de_volta);
  const s = await rodar(entrada({ perfis }), v.fontes);
  verdade("perfil que não abriu: conta em sem polar, sem parar os outros", r.estado === "completa" && r.selecao.cortes.semPolar === 1);
  verdade("e quando volta é calculado", v.contas.length === 2 && s.selecao.cortes.semPolar === 0);
  igual("catálogo vazio", (await rodar(entrada({ perfis: [] }), montar(g2).fontes)).estado, "completa");
}

// ---------- com a rede ----------
const caminho = new URL(`../public/polares/${ORIGEM_PESOS.arquivo}`, import.meta.url);
if (!existsSync(caminho)) {
  console.warn(`${process.env.GITHUB_ACTIONS ? "::warning::" : "AVISO: "}varredura da missão com a rede não testada: faltam os pesos (rode \`pnpm pesos\`).`);
} else {
  const lido = readFileSync(caminho);
  const rede = lerPesos(lido.buffer.slice(lido.byteOffset, lido.byteOffset + lido.byteLength) as ArrayBuffer)!;
  const prontos = new Map<string, PerfilAero>();
  const item = (d: string): PerfilDaMissao => {
    const p = perfilNaca(d);
    prontos.set(`naca:${d}`, p);
    return { id: `naca:${d}`, nome: p.nome, espessura: p.grandezas.espessura, bordoFuga: p.grandezas.bordoFuga };
  };
  let contas = 0;
  const fontes = (g: GuardaPolares): FontesMissao => ({
    guarda: g, formas: async () => new Map(), perfil: async (id) => prontos.get(id) ?? null,
    varredor: async () => (itens, op) => ((contas += itens.length), varrerPerfis(rede, itens, op)),
  });
  const g = new GuardaPolares(null), fabrica = NACA_DE_FABRICA.map(item);
  for (const [nome, missao, pesos] of [["treinador", TREINADOR, pesosDe("treinador")], ["planador", PLANADOR, pesosDe("planador")]] as const) {
    contas = 0;
    const r = await rodar(entrada({ missao, pesos, perfis: fabrica }), fontes(g)), usadas = contas;
    verdade(`rede, ${nome}: ${fabrica.length} NACA de fábrica (critério 7)`, r.estado === "completa" && r.selecao.aprovados.length > 0 && r.selecao.cortes.semPolar === 0, `${r.selecao.aprovados.length} aprovados; 1º ${r.selecao.aprovados[0]?.nome}`);
    contas = 0;
    const s = await rodar(entrada({ missao, pesos, perfis: fabrica }), fontes(g));
    verdade(`rede, ${nome}: segunda vez sem conta (critério 8)`, usadas > 0 && contas === 0 && JSON.stringify(s.selecao) === JSON.stringify(r.selecao));
  }
  let desvio = -1;
  await varrerPerfis(rede, [{ id: "x", perfil: () => prontos.get("naca:2412")! }], { re: 2e5, aoLote: ([x]) => void (desvio = "erro" in x ? -1 : x.desvioForma) });
  verdade("varrerPerfis devolve o desvio do ajuste", desvio > 0 && desvio === ajustarKulfan(contornoSelig(prontos.get("naca:2412")!)).erro, desvio.toExponential(1));
  // tempo com muitos NACA de 4 dígitos (1.650 no Worker do navegador: roteiro-missao-worker.cjs)
  const grande: PerfilDaMissao[] = [];
  for (let m = 1; m <= 9; m++) for (let p = 1; p <= 9; p++) for (let t = 6; t <= 28 && grande.length < 500; t += 2) grande.push(item(`${m}${p}${String(t).padStart(2, "0")}`));
  const guardaGrande = new GuardaPolares(null);
  contas = 0;
  let t0 = performance.now(), listas = 0;
  const r = await rodar(entrada({ perfis: grande }), fontes(guardaGrande), { aoAndar: () => void listas++, intervalo: 300 });
  const cheio = performance.now() - t0, usadas = contas;
  t0 = performance.now();
  await rodar(entrada({ perfis: grande, pesos: pesosDe("planador") }), fontes(guardaGrande));
  const segunda = performance.now() - t0;
  verdade("rede: catálogo grande completo", r.estado === "completa" && r.total > 400, `${grande.length} perfis`);
  console.log(`     tempo (Node desta máquina, não é o tablet): ${(cheio / 1000).toFixed(1)} s para ${usadas} polares (${(cheio / usadas).toFixed(1)} ms cada) e ${listas} listas parciais; só mudando os pesos, ${segunda.toFixed(0)} ms`);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nVarredura da missão: tudo certo");
if (falhas) process.exit(1);
