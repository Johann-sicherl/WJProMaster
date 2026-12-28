// Asa em casca com superfície móvel (docs/funcional/estrutura-aeronave.md §10.13, E11a parte 1). Perfis NACA e medidas
// inventadas. O STL é relido e conferido; a folga é medida entre as malhas a 0° e nos dois extremos do curso.
import { malhaDaAsa, peleDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir, lerStl, paraMalha, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { asaComRecortes, malhaDaFerramenta, malhaDaMovel } from "../src/aeronave/estrutura/moveis";
import { planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { giro, type SuperficiePronta } from "../src/aeronave/superficies";
import { partesDoModelo, type ParteAsa } from "../src/aeronave/modelos";
import type { Superficie } from "../src/aeronave/tipos";
import type { ParamAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const n3 = (v: number) => v.toFixed(3);

const ASA = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as unknown as ParamAsa;
const asa = (l: number[][], superficies: Superficie[]): ParamAsa => ({ ...ASA, superficies, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...ASA.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const aileron = (id: number, de: number, ate: number, corda = 25, folga = 0.5): Superficie => ({ id, tipo: "aileron", de, ate, corda, folga, deflexao: 0, ladoOposto: "contrario" });
const RETA = [[0, 200, 0], [400, 200, 0]], FLECHADA = [[0, 220, 0], [400, 150, 180]];
const CASOS: [string, ParamAsa][] = [
  ["reta, no meio", asa(RETA, [aileron(1, 120, 300)])],
  ["reta, até a ponta", asa(RETA, [aileron(1, 200, 400)])],
  ["enflechada, no meio", asa(FLECHADA, [aileron(1, 120, 300)])],
  ["enflechada, até a ponta", asa(FLECHADA, [aileron(1, 180, 400)])],
  ["3 estações, diedro e torção", asa([[0, 220, 0], [200, 180, 40, 10], [400, 130, 110, 40, -3]], [aileron(1, 230, 360)])],
  ["duas encostadas", asa(FLECHADA, [aileron(1, 100, 230), aileron(2, 230, 400)])],
];

/** Raio a partir de `o` na direção `u`: distâncias em que ele cruza a malha, em ordem. */
function cruzamentos({ pos, tri }: Malha, o: V3, u: V3): number[] {
  const out: number[] = [], P = (i: number): V3 => [pos[3 * i] - o[0], pos[3 * i + 1] - o[1], pos[3 * i + 2] - o[2]];
  const vet = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [P(tri[t]), P(tri[t + 1]), P(tri[t + 2])], s = [dot(u, vet(a, b)), dot(u, vet(b, c)), dot(u, vet(c, a))], d = s[0] + s[1] + s[2];
    if (Math.abs(d) < 1e-12 || !(s.every((v) => v >= 0) || s.every((v) => v <= 0))) continue;
    const l = dot(a, vet(b, c)) / d;
    if (l > 1e-6) out.push(l);
  }
  return out.sort((a, b) => a - b).filter((v, i, q) => !i || v - q[i - 1] > 1e-4);
}
const somar = (s: SuperficiePronta, t: number): V3 => s.eixo.origem.map((o, i) => o + s.eixo.a[i] * t) as V3;
/** Paredes do berço e do nariz, por raios do eixo para a frente; menor e mediana. */
function paredes(m: Malha, s: SuperficiePronta): { min: number; meio: number } {
  const frente = s.eixo.e1.map((v) => -v) as V3, d: number[] = [];
  for (let i = 1; i < 60; i++) { const c = cruzamentos(m, somar(s, s.eixo.comprimento * (0.08 + (0.84 * i) / 60)), frente); if (c.length > 1) d.push(c[1] - c[0]); }
  d.sort((a, b) => a - b);
  return { min: d[0] ?? 0, meio: d[d.length >> 1] ?? 0 };
}
const girada = (m: M, s: SuperficiePronta, g: number): M => { const [a, b, c] = giro(s, g); return m.transform([a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, a[3], b[3], c[3], 1]); };

const k = await abrirMalha(), geral: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 2, folga: 0.15 };
const planejar = (p: ParamAsa): PlanoDaParte => planejarParte(geral, { ...estruturaDaPartePadrao("a1"), tubos: [] }, formaDaAsa(p)), moveisDe = (p: PlanoDaParte) => (p.forma as FormaAsa).moveis ?? [];
const recusa = (f: () => unknown) => { try { f(); return ""; } catch (e) { return (e as Error).message; } };

for (const [nome, param] of CASOS) {
  const p = planejar(param), sup = moveisDe(p), t0 = performance.now(), fixa = asaComRecortes(k, p), moveis = sup.map((s) => malhaDaMovel(k, p, s)), ms = performance.now() - t0;
  const pele = k.escopo((g) => g(peleDaAsa(k, p.forma as never)).translate([0, 0, 0])), relida = lerStl(paraStl(fixa)), c = conferir(relida, { eixo: 2 });
  console.log(`--- ${nome}: ${Math.round(ms)} ms, ${c.triangulos} triângulos; balanço ${((100 * c.balanco) / c.area).toFixed(2)} % da área`);
  verdade("asa: STL fechado, um pedaço, volume positivo", c.abertas === 0 && c.pedacos === 1 && c.volume > 0, `(abertas ${c.abertas}, pedaços ${c.pedacos}, ${(c.volume / 1000).toFixed(1)} cm³)`);
  let pecas = 0;
  sup.forEach((s, i) => {
    const m = moveis[i].corpo, r = lerStl(paraStl(m)), q = conferir(r, { eixo: 2 }), cheias = (["abertura", "movel"] as const).map((x) => k.escopo((g) => g(pele.intersect(g(malhaDaFerramenta(k, s, s[x], 0, x === "abertura")!))).volume()));
    pecas += cheias[0];
    verdade(`${s.nome}: STL fechado, um pedaço, com oco`, q.abertas === 0 && q.pedacos === 1 && q.volume > 0 && !moveis[i].macica && q.volume < 0.9 * cheias[1], `(abertas ${q.abertas}, pedaços ${q.pedacos}, ${(q.volume / 1000).toFixed(1)} de ${(cheias[1] / 1000).toFixed(1)} cm³)`);
    const e = [s.volumeAbertura, s.volumeMovel].map((v, j) => (100 * (cheias[j] - v)) / v);
    verdade("volume cheio contra a conta, até 0,5 %", e.every((v) => Math.abs(v) < 0.5), e.map((v) => `${v.toFixed(3)} %`).join(" / "));
    const limites = [0, Math.max(s.faixa[0], s.livre[0]), Math.min(s.faixa[1], s.livre[1])], medidos = limites.map((g) => k.escopo((h) => { const x = h(girada(m, s, g)); return { v: k.interferencia(fixa, x), d: fixa.minGap(x, 5) }; }));
    verdade("sem interferência a 0° e nos extremos", medidos.every((x) => x.v < 1e-6), limites.map((g, j) => `${g.toFixed(0)}°: ${medidos[j].v.toExponential(0)}`).join("; "));
    const g = s.sup.folga;
    verdade(`folga pedida de ${g}`, medidos.every((x) => x.d > g - 0.01) && medidos[0].d < g + 0.03, medidos.map((x) => n3(x.d)).join(" / "));
    const [A, B] = [paredes(relida, s), paredes(r, s)];
    verdade("parede no berço e no nariz", [A, B].every((x) => x.min > p.parede - 0.03 && Math.abs(x.meio - p.parede) < 0.05), `${n3(A.min)} (${n3(A.meio)}) e ${n3(B.min)} (${n3(B.meio)})`);
  });
  for (let i = 1; i < moveis.length; i++) verdade("móveis vizinhas separadas", k.interferencia(moveis[i - 1].corpo, moveis[i].corpo) < 1e-6 && moveis[i - 1].corpo.minGap(moveis[i].corpo, 5) > 0.45, n3(moveis[i - 1].corpo.minGap(moveis[i].corpo, 5)));
  // na pele cheia, o que a asa perde é a soma das aberturas: com o oco, a asa com recorte ocupa a mesma pele menos elas
  const sobra = k.escopo((g) => g(fixa.subtract(pele)).volume());
  // a malha guarda os vértices em 32 bits: nas facetas longas do berço sobra película de até 0,000003 mm. Vale a espessura, não o volume
  const espessura = (m: M) => k.escopo((g) => { g(m); return Math.max(0, ...m.decompose().map((x) => { g(x); return x.volume() > 1e-9 ? (2 * x.volume()) / x.surfaceArea() : 0; })); });
  const resto = Math.max(...sup.map((s) => k.escopo((g) => espessura(fixa.intersect(g(malhaDaFerramenta(k, s, s.abertura, 0, true)!))))));
  verdade("nada fora da pele, e a abertura vazia", sobra < 1e-3 && resto < 1e-5 && pecas > 0, `(${sobra.toExponential(1)} mm³ e película de ${resto.toExponential(1)} mm)`);
  for (const x of [fixa, pele, ...moveis.map((q) => q.corpo)]) x.delete();
}

console.log("--- sem superfície, recusas e maciça");
{
  const base = asa(RETA, []), p = planejar(base), a = malhaDaAsa(k, p), b = asaComRecortes(k, p), [x, y] = [a, b].map((m) => Buffer.from(paraStl(paraMalha(m))));
  verdade("sem superfície, a malha é idêntica e a forma não ganha campo", x.equals(y) && !("moveis" in p.forma));
  const T = asa(RETA, [aileron(1, 100, 300, 60)]), cruza = recusa(() => asaComRecortes(k, planejarParte(geral, { ...estruturaDaPartePadrao("a1"), tubos: [{ ...tuboPadrao(1, 6), corda: 50 }] }, formaDaAsa(T))));
  verdade("tubo que atravessa o recorte é recusado, com quanto entra e onde", /atravessa o recorte; entra [\d,]+ mm, a partir de \d+ mm da raiz/.test(cruza), cruza);
  const outras = (["flapBipartido", "flapFenda"] as const).map((tipo) => recusa(() => formaDaAsa(asa(RETA, [{ ...aileron(1, 100, 300), tipo }]))));
  verdade("chapa e fenda recusadas com motivo", outras.every((m) => m.length > 20), outras[0]);
  const F = asa([[0, 80, 0], [400, 80, 0]], [aileron(1, 100, 300, 5)]), q = planejar(F), [s] = moveisDe(q), m = malhaDaMovel(k, q, s), c = conferir(m.corpo, { eixo: 2 });
  verdade("fina demais: maciça, com aviso", m.macica && m.avisos.length === 1 && c.abertas === 0 && c.pedacos === 1, `(abertas ${c.abertas}, pedaços ${c.pedacos}, maciça ${m.macica}, raio ${n3(s.movel.secoes[0].raio)}) ${m.avisos[0] ?? ""}`);
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
