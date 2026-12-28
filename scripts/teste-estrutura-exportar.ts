// STL por peça da Estrutura (E8, docs/funcional/estrutura-aeronave.md §10.10): cada arquivo é relido e conferido fechado,
// num pedaço só, com o volume da peça (positivo = faces para fora, também na espelhada), em pé, base em Z = 0 e cabendo
// na mesa; e o aviso de estrutura fora de dia.
// Rodar: pnpm exec tsx scripts/teste-estrutura-exportar.ts
import { conferir, lerStl, type Malha } from "../src/aeronave/estrutura/malha";
import { estruturaNeutra } from "../src/aeronave/estrutura/regras";
import { nomeDeArquivoDaPeca, pecasProntas, pendenciaDaExportacao } from "../src/aeronave/estrutura/resumo";
import type { FeatureEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo } from "../src/aeronave/modelos";
import { emPe, EstruturasGuardadas, type PartesLidas } from "../src/kernel/estrutura";
import type { Feature, FeatureAsa } from "../src/model";
import { maquinaPorId } from "../src/slicer/perfis";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra && !v ? ` ${extra}` : ""}`);
}
const AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const estrutura = (o: Partial<FeatureEstrutura> = {}): FeatureEstrutura => ({ ...estruturaNeutra(), id: "e", nome: "Estrutura", suprimida: false, tipo: "estrutura", aeronave: "g", ...o });
const lidasDe = (fs: Feature[]): PartesLidas => new Map(fs.flatMap((f) => f.tipo === "asa" ? [[f.id, { asa: f }] as const] : f.tipo === "fuselagem" ? [[f.id, { fuselagem: f }] as const] : []));
const partes = partesDoModelo("convencional", { envergadura: 800 }).map((p, i) => ({ ...p, id: `p${i}`, nome: p.nome || `Parte ${i}`, suprimida: false, aeronave: "g" })) as unknown as Feature[];

// ---------- o giro e o espelho ----------
{
  // tetraedro fora de simetria, faces para fora
  const t: Malha = { pos: Float32Array.of(0, 0, 0, 30, 0, 0, 0, 20, 0, 5, 5, 10), tri: Uint32Array.of(0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3) };
  const v0 = conferir(t, { eixo: 2 }).volume;
  for (const [eixo, giro, espelha] of [[2, 0, false], [2, 35, true], [0, 0, false], [0, 90, true]] as [0 | 2, number, boolean][]) {
    const c = conferir(emPe(t, eixo, giro, espelha), { eixo: 2 });
    verdade(`em pé (eixo ${eixo}, giro ${giro}, ${espelha ? "espelhada" : "direta"}): fechada, mesmo volume com faces para fora, base em 0`,
      c.abertas === 0 && Math.abs(c.volume - v0) < 1e-2 && Math.abs(c.min[2]) < 1e-5 && Math.abs(c.min[0] + c.max[0]) < 1e-4 && Math.abs(c.min[1] + c.max[1]) < 1e-4, `${c.volume} ${v0}`);
  }
  const x = conferir(emPe(t, 0, 0, false), { eixo: 2 });
  verdade("fuselagem: o X dela vira a altura", Math.abs(x.max[2] - 30) < 1e-4 && Math.abs(x.max[0] - x.min[0] - 10) < 1e-4);
}

// ---------- a aeronave ----------
const g = new EstruturasGuardadas();
const lista = [AERONAVE, ...partes, estrutura()];
const ver = (fs = lista) => g.conferir(fs, lidasDe(fs));
ver();
await g.gerar("e");
let r = ver();
const e = r.estruturas.e, prontas = pecasProntas(e), mesa = maquinaPorId(estruturaNeutra().impressora).mesa;
verdade("toda peça gerada pode virar STL", e.estado === "pronta" && prontas.length === r.corpos.length && prontas.length >= 6, JSON.stringify(e.partes.map((p) => [p.nome, p.estado, p.motivo])));
verdade("sem pendência: nada a avisar", pendenciaDaExportacao(e) === null);
verdade("nomes de arquivo sem repetir e sem caractere recusado", new Set(prontas.map((a) => a.nome)).size === prontas.length && prontas.every((a) => !/[\\/:*?"<>|·]/.test(a.nome)) && prontas[0].nome === nomeDeArquivoDaPeca(prontas[0].p, prontas[0].x));
const lidos = new Map<string, ReturnType<typeof conferir>>();
for (const { x, nome } of prontas) {
  const c = conferir(lerStl(g.stl("e", x.copia!)), { eixo: 2 });
  lidos.set(nome, c);
  const lx = c.max[0] - c.min[0], ly = c.max[1] - c.min[1], h = c.max[2] - c.min[2];
  const ok = c.abertas === 0 && c.pedacos === 1 && c.volume > 0 && Math.abs(c.volume - x.volume) < 1e-4 * x.volume && Math.abs(c.min[2]) < 1e-4
    && h <= x.impressao.altura + 0.05 && lx <= x.impressao.mesa[0] + 0.05 && ly <= x.impressao.mesa[1] + 0.05 && lx <= mesa[0] && ly <= mesa[1];
  verdade(`${nome}: relido fechado, um pedaço, volume ${x.volume.toFixed(0)} mm³, em pé e na mesa`, ok,
    `abertas ${c.abertas} pedaços ${c.pedacos} volume ${c.volume.toFixed(1)} caixa ${lx.toFixed(1)}×${ly.toFixed(1)}×${h.toFixed(1)} previsto ${x.impressao.mesa.map((v) => v.toFixed(1))}×${x.impressao.altura.toFixed(1)}`);
  verdade(`${nome}: a base fica lisa (sem a luva embaixo) — a peça começa com área na mesa`, c.balanco <= 0.05 * c.area, `balanço ${(100 * c.balanco / c.area).toFixed(2)} %`);
}
{
  const pares = prontas.filter((a) => a.x.lado === "esquerda").map((a) => [a, prontas.find((b) => b.p === a.p && b.x.lado === "direita" && b.x.numero === a.x.numero)!]);
  verdade("há pares esquerda e direita", pares.length > 0);
  for (const [a, b] of pares) {
    const ca = lidos.get(a.nome)!, cb = lidos.get(b.nome)!;
    verdade(`${a.nome} e a direita: espelho uma da outra (mesmas medidas, faces para fora)`, Math.abs(ca.volume - cb.volume) < 1e-3 * ca.volume && cb.volume > 0 && [0, 1, 2].every((k) => Math.abs((ca.max[k] - ca.min[k]) - (cb.max[k] - cb.min[k])) < 1e-3));
    const pontos = (n: typeof a, sinal: number) => { const m = lerStl(g.stl("e", n.x.copia!)); return Array.from({ length: m.pos.length / 3 }, (_, i) => [sinal * m.pos[3 * i], m.pos[3 * i + 1], m.pos[3 * i + 2]].map((v) => (Math.round(v * 100) / 100 || 0).toFixed(2)).join()).sort().join(";"); };
    verdade(`${a.nome} e a direita: os pontos de uma são o reflexo dos da outra em X, e não os mesmos`, pontos(a, -1) === pontos(b, 1) && pontos(a, 1) !== pontos(b, 1));
  }
}

// ---------- fora de dia ----------
{
  const asa = partes.find((p) => p.tipo === "asa") as FeatureAsa;
  const mudada = lista.map((f) => f.id === asa.id ? { ...asa, estacoes: asa.estacoes.map((s) => ({ ...s, corda: s.corda + 2 })) } as Feature : f);
  r = ver(mudada);
  const d = r.estruturas.e;
  verdade("asa mudada: avisa que está desatualizada e quem", /desatualizada: .*mudou/.test(pendenciaDaExportacao(d) ?? "") && pendenciaDaExportacao(d)!.includes(asa.nome), pendenciaDaExportacao(d) ?? "");
  verdade("asa mudada: as peças dela não saem, as outras sim", !pecasProntas(d).some((a) => a.p.parte === asa.id) && pecasProntas(d).length > 0);
  let erro = "";
  try { g.stl("e", 999); } catch (x) { erro = (x as Error).message; }
  verdade("peça que não existe: recusa com texto", /gere a estrutura de novo/.test(erro));
  g.esvaziar();
  erro = "";
  try { g.stl("e", 0); } catch (x) { erro = (x as Error).message; }
  verdade("trocou de documento: nada para exportar", !!erro);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
