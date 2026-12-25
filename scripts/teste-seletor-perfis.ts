// Seletor de perfis (F2), funções puras: filtros, ordenação, recentes, atalhos, condição de voo, linha média,
// exportar .dat e o tempo de filtrar 1.700 perfis sintéticos.
import { Catalogo, type ItemIndice } from "../src/aerofolios/catalogo";
import { contorno, linhaMedia, paraDat } from "../src/aerofolios/desenho";
import {
  aplicarAtalho, ATALHOS_NECESSIDADE, comRecente, filtrar, filtrosVazios, MAXIMO_RECENTES, type Contexto, type Filtros,
} from "../src/aerofolios/filtros";
import { FAMILIAS } from "../src/aerofolios/grandezas";
import { perfilDeTexto, perfilNaca } from "../src/aerofolios/perfil";
import { CONDICAO_PADRAO, numerosDeVoo } from "../src/aerofolios/voo";

let falhas = 0;
const ok = (c: boolean, t: string) => {
  console.log(`${c ? "✓" : "✗"} ${t}`);
  if (!c) falhas++;
};

const itens = new Catalogo().itens();
const ctx: Contexto = { favoritos: new Set(["naca:2412"]), recentes: ["naca:0012"], cordaMm: 200 };
const f = (p: Partial<Filtros>): Filtros => ({ ...filtrosVazios(), ...p });
const nomes = (l: ItemIndice[]) => l.map((i) => i.nome);

ok(filtrar(itens, f({}), ctx).length === itens.length, "sem filtro entra o catálogo inteiro");
ok(nomes(filtrar(itens, f({ nome: "naca2412" }), ctx)).join() === "NACA 2412", "nome ignora espaço e caixa");
ok(filtrar(itens, f({ familia: "NACA 5" }), ctx).every((i) => i.familia === "NACA 5"), "família");
const faixa = filtrar(itens, f({ espMin: 12, espMax: 12 }), ctx);
ok(faixa.length > 3 && faixa.every((i) => Math.abs(i.grandezas.espessura - 12) < 0.05), "espessura mín./máx. inclui o 12 % com folga de arredondamento");
ok(filtrar(itens, f({ soSimetricos: true }), ctx).every((i) => i.grandezas.simetrico), "só simétricos");
const arq = filtrar(itens, f({ arqMin: 3.9, arqMax: 4.1 }), ctx);
ok(arq.length > 0 && arq.every((i) => i.id.startsWith("naca:4")), "arqueamento 4 %");
const bf = filtrar(itens, f({ bfMinMm: 0.6 }), ctx);
ok(bf.length > 0 && bf.length < itens.length && bf.every((i) => i.grandezas.bordoFuga * 2 >= 0.595), "bordo de fuga mínimo em mm na corda");
ok(filtrar(itens, f({ bfMinMm: 0.6 }), { ...ctx, cordaMm: 2000 }).length > bf.length, "corda maior deixa passar mais");
ok(nomes(filtrar(itens, f({ favoritos: true }), ctx)).join() === "NACA 2412", "favoritos");
ok(nomes(filtrar(itens, f({ recentes: true }), ctx)).join() === "NACA 0012", "recentes");
const porEsp = filtrar(itens, f({}), ctx, "espessura", true);
ok(porEsp.every((i, k) => !k || porEsp[k - 1].grandezas.espessura >= i.grandezas.espessura), "ordem por espessura decrescente");
const porArq = filtrar(itens, f({}), ctx, "arqueamento");
ok(porArq[0].grandezas.simetrico && Math.abs(porArq[porArq.length - 1].grandezas.arqueamento) > 3, "ordem por arqueamento");
ok(filtrar(itens, f({}), ctx)[0].nome === "NACA 0006", "ordem por nome (numérica)");

let r: string[] = [];
for (let i = 0; i < 20; i++) r = comRecente(r, `p${i}`);
r = comRecente(r, "p15");
ok(r.length === MAXIMO_RECENTES && r[0] === "p15" && new Set(r).size === r.length, "recentes: limite, ordem e sem repetir");

for (const a of ATALHOS_NECESSIDADE) {
  const fa = aplicarAtalho(a);
  ok(filtrar(itens, fa, ctx, a.ordem).length > 0, `atalho "${a.rotulo}" devolve perfis`);
}
const acro = filtrar(itens, aplicarAtalho(ATALHOS_NECESSIDADE.find((a) => a.id === "acrobatico")!), ctx);
ok(acro.every((i) => i.grandezas.simetrico && i.grandezas.espessura >= 9.99 && i.grandezas.espessura <= 15.01), "acrobático: simétrico 10–15 %");
ok(["treinador", "planador", "velocidade", "asa-voadora"].every((id) => ATALHOS_NECESSIDADE.find((a) => a.id === id)!.aviso), "atalhos que dependem de polar avisam");

// condição de voo: ISA ao nível do mar, 15 °C: ν ≈ 1,461e-5, a ≈ 340,3
const v = numerosDeVoo({ cordaMm: 1000, velocidade: 14.61, altitude: 0, temperatura: 15 })!;
ok(Math.abs(v.re - 1e6) / 1e6 < 0.005 && Math.abs(v.mach - 14.61 / 340.3) < 1e-4, `Re e Mach ISA (Re ${v.re.toFixed(0)}, Mach ${v.mach.toFixed(4)})`);
ok(numerosDeVoo({ ...CONDICAO_PADRAO, altitude: 2000 })!.re < numerosDeVoo(CONDICAO_PADRAO)!.re, "na altitude o Re cai");
ok(numerosDeVoo({ ...CONDICAO_PADRAO, cordaMm: 0 }) === null && numerosDeVoo({ ...CONDICAO_PADRAO, velocidade: NaN }) === null, "dado ruim → sem números");

// exportar .dat e ler de volta dá o mesmo perfil
for (const d of ["2412", "0012", "23012"]) {
  const p = perfilNaca(d);
  const q = perfilDeTexto(paraDat(p), `${d}.dat`);
  const g = p.grandezas, h = q.grandezas;
  ok(q.nome === p.nome && q.origem === "selig" && Math.abs(g.espessura - h.espessura) < 0.01 && Math.abs(g.arqueamento - h.arqueamento) < 0.01 && g.simetrico === h.simetrico, `.dat de NACA ${d} volta igual`);
}
const p = perfilNaca("2412");
ok(contorno(p).length === 121, "contorno corrido tem 121 pontos");
const lm = linhaMedia(p, 10);
ok(lm.length === 11 && lm[0][1] === 0 && Math.abs(lm[4][1] - 0.02) < 0.0005, `linha média do 2412 a 40 % = ${(100 * lm[4][1]).toFixed(2)} %`);

// desempenho: 1.700 perfis sintéticos
const sinteticos: ItemIndice[] = Array.from({ length: 1700 }, (_, i) => {
  const base = itens[i % itens.length];
  return {
    ...base, id: `imp:s${i}`, nome: `${base.nome} sintético ${(i * 7919) % 1700}`, familia: FAMILIAS[i % FAMILIAS.length],
    grandezas: { ...base.grandezas, espessura: 4 + (i % 200) / 10, arqueamento: (i % 70) / 10, simetrico: i % 3 === 0 },
  };
});
const casos: [string, Filtros, "nome" | "espessura"][] = [
  ["tudo por nome", f({}), "nome"],
  ["nome digitado", f({ nome: "sintetico 12" }), "nome"],
  ["todos os filtros", f({ familia: "Eppler", espMin: 8, espMax: 16, arqMin: 1, arqMax: 5, bfMinMm: 0.2 }), "espessura"],
];
for (const [nome, filtro, ordem] of casos) {
  filtrar(sinteticos, filtro, ctx, ordem); // aquece
  const t0 = performance.now();
  let n = 0;
  for (let k = 0; k < 20; k++) n = filtrar(sinteticos, filtro, ctx, ordem).length;
  const ms = (performance.now() - t0) / 20;
  ok(ms < 30, `1.700 perfis, ${nome}: ${n} em ${ms.toFixed(2)} ms`);
}

if (falhas) {
  console.error(`${falhas} falha(s)`);
  process.exit(1);
}
console.log("Seletor de perfis: tudo certo.");
