// Partes da meia asa e luva entre elas (docs/funcional/estrutura-aeronave.md §6, critérios 2, 4, 5 e 8): o STL de cada
// parte é relido e medido. Folga = distância da superfície da luva até os triângulos da parte seguinte, já montadas.
import { malhaDaAsa, ocoDaAsa, peleDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, secaoDaAsa, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir, lerStl, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { cortarEmPartes, massaDaParte, partesDaAsa, pecasDeTeste } from "../src/aeronave/estrutura/partes";
import { planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, impressora, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { cabeOco, secaoInterna } from "../src/aeronave/estrutura/secao";
import type { TuboEstrutura } from "../src/aeronave/estrutura/tipos";
import { partesDoModelo, type ParteAsa } from "../src/aeronave/modelos";
import type { ParamAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const n3 = (v: number) => v.toFixed(3), LUVA = 12, ESP = 1.2;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mais = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
type Tri = [V3, V3, V3];

/** Distância do ponto ao trecho `ab`; com os cantos iguais, ao ponto. */
function aoTrecho(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a), l = dot(ab, ab), u = l > 0 ? Math.min(1, Math.max(0, dot(ab, sub(p, a)) / l)) : 0;
  return Math.hypot(...sub(p, mais(a, ab, u)));
}
/**
 * Distância do ponto ao triângulo: ao plano, quando a projeção cai dentro; senão, à borda mais perto. O STL traz triângulo
 * sem área (dois cantos iguais depois de soldar, ou três em linha): nele só vale a borda.
 */
function distancia(p: V3, [a, b, c]: Tri): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), n = cruz(ab, ac), nn = dot(n, n);
  if (nn > 1e-18) {
    const v = dot(cruz(ap, ac), n) / nn, w = dot(cruz(ab, ap), n) / nn;
    if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(dot(ap, n)) / Math.sqrt(nn);
  }
  return Math.min(aoTrecho(p, a, b), aoTrecho(p, b, c), aoTrecho(p, c, a));
}
/** Triângulos que passam entre `a` e `b` em Z. */
function entre(m: Malha, a: number, b: number): Tri[] {
  const out: Tri[] = [], v = (i: number): V3 => [m.pos[3 * m.tri[i]], m.pos[3 * m.tri[i] + 1], m.pos[3 * m.tri[i] + 2]];
  for (let i = 0; i < m.tri.length; i += 3) { const t: Tri = [v(i), v(i + 1), v(i + 2)], z = t.map((q) => q[2]); if (Math.max(...z) > a && Math.min(...z) < b) out.push(t); }
  return out;
}
/** Corte da malha no plano `z`: segmentos com o material à esquerda. */
function secao(m: Tri[], z: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const t of m) {
    const p: { x: number; y: number; sobe: boolean }[] = [];
    for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (a[2] > z !== b[2] > z) { const u = (z - a[2]) / (b[2] - a[2]); p.push({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, sobe: b[2] > z }); } }
    if (p.length === 2) { const [a, b] = p[0].sobe ? [p[1], p[0]] : p; out.push([a.x, a.y, b.x, b.y]); }
  }
  return out;
}
/** Área e momentos da seção, pela volta dos segmentos (Green), longe da soma por tetraedros do motor. */
function areaDe(s: [number, number, number, number][]): V3 {
  const r: V3 = [0, 0, 0];
  for (const [a, b, c, d] of s) { const k = (a * d - c * b) / 2; r[0] += k; r[1] += (k * (a + c)) / 3; r[2] += (k * (b + d)) / 3; }
  return r;
}
function integrar(m: Malha, quebras: number[]): { volume: number; centro: V3 } {
  // a seção salta no começo e no fim da luva, da rampa e do oco: um trecho entre cada salto
  const t = quebras.slice(1).map((b, i) => trecho(m, quebras[i], b)), s = [0, 1, 2, 3].map((q) => t.reduce((v, x) => v + x[q], 0));
  return { volume: s[0], centro: [s[1] / s[0], s[2] / s[0], s[3] / s[0]] };
}
function trecho(m: Malha, a: number, b: number): number[] {
  const n = Math.max(40, Math.ceil((b - a) / 0.3)), h = (b - a) / n, tris = entre(m, a, b), faixas: Tri[][] = Array.from({ length: n }, () => []);
  for (const t of tris) { const z = t.map((q) => q[2]); for (let i = Math.max(0, Math.floor((Math.min(...z) - a) / h) - 1); i <= Math.min(n - 1, Math.ceil((Math.max(...z) - a) / h)); i++) faixas[i].push(t); }
  const s = [0, 0, 0, 0];
  faixas.forEach((l, i) => { const z = a + (i + 0.5) * h, r = areaDe(secao(l, z)); [r[0], r[1], r[2], r[0] * z].forEach((v, q) => (s[q] += v * h)); });
  return s;
}
/** Folga entre a luva de `tras` e a parte `frente`, montadas: para o lado da pele e para o das nervuras. */
function medirFolga(tras: Malha, frente: Malha, pele: Malha, c: number, p: PlanoDaParte, folga: number) {
  const f = p.forma as FormaAsa, fora: number[] = [];
  let menor = Infinity;
  const alvo = entre(frente, c - 2, c + LUVA + 3), casca = entre(pele, c - 3, c + LUVA + 3);
  for (const z of [c + 1.7, c + 5.3, c + 9.1]) {
    const o = secaoInterna(secaoDaAsa(f, z), p.parede + folga)!, pontos = secao(entre(tras, z - 0.01, z + 0.01), z);
    const a = alvo.filter((t) => Math.max(...t.map((q) => q[2])) > z - 2 && Math.min(...t.map((q) => q[2])) < z + 2), s = casca.filter((t) => Math.max(...t.map((q) => q[2])) > z - 3 && Math.min(...t.map((q) => q[2])) < z + 3);
    const passo = Math.max(1, Math.floor(pontos.length / 160));
    for (let i = 0; i < pontos.length; i += passo) {
      const [x0, y0, x1, y1] = pontos[i], q: V3 = [(x0 + x1) / 2, (y0 + y1) / 2, z], perto = (l: Tri[]) => l.reduce((m, t) => Math.min(m, distancia(q, t)), Infinity), d = perto(a);
      menor = Math.min(menor, d);
      // face de fora da luva, longe da fuga, onde o vão termina antes
      if (q[0] < o.ext.at(-1)![0] - 5 && perto(s) < p.parede + folga + 0.1) fora.push(d);
    }
  }
  return { menor, de: Math.min(...fora), ate: Math.max(...fora), pontos: fora.length };
}
/** Volume da luva depois do corte, por fatias das seções do oco, sem malha (sem tubo). */
function volumeDaLuva(f: FormaAsa, c: number, P: number, folga: number): number {
  const area = (z: number, t: number) => { const s = secaoInterna(secaoDaAsa(f, z), t)!, v = [...s.ext, ...[...s.int].reverse()]; return Math.abs(v.reduce((m, a, i) => { const b = v[(i + 1) % v.length]; return m + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2; };
  let v = 0;
  for (let i = 0; i < 24; i++) { const z = c + ((i + 0.5) * LUVA) / 24; v += ((area(z, P + folga) - area(z, P + folga + ESP)) * LUVA) / 24; }
  return v;
}

const ASA = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as unknown as ParamAsa;
const asa = (l: number[][], x: Partial<ParamAsa> = {}): ParamAsa => ({ ...ASA, ...x, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...ASA.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const tubo = (d: number, ate = 100): TuboEstrutura => ({ ...tuboPadrao(1, d), ate });
const KOBRA = "acu-k3";
const geral = (impressora: string, paredes: 1 | 2, folga = 0.2): GeralEstrutura => ({ tipoEstrutura: "casca", impressora, filete: 0.45, paredes, folga });
const CASOS: [string, ParamAsa, 1 | 2, TuboEstrutura[], number][] = [
  ["reta, tubo Ø8", asa([[0, 200, 0], [500, 200, 0]]), 1, [tubo(8)], 0.2],
  ["reta, sem tubo, folga 0,3", asa([[0, 200, 0], [500, 200, 0]]), 2, [], 0.3],
  ["afilada, tubo Ø8", ASA, 1, [tubo(8)], 0.2],
  ["torcida −6°, tubo até 50 %", asa([[0, 200, 0], [500, 120, 20, 0, -6]]), 2, [tubo(6, 50)], 0.2],
  ["enflechada 30°, tubo Ø8", asa([[0, 200, 0], [500, 120, 289]]), 1, [tubo(8, 60)], 0.2],
  ["3 estações, diedro e torção", asa([[0, 220, 0], [250, 180, 40, 10], [500, 90, 130, 60, -4]]), 2, [tubo(8, 45)], 0.2],
  // o tubo grosso encosta na luva, que é recortada em volta da luva dele
  ["fina, tubo Ø12 encostado", asa([[0, 140, 0], [500, 140, 0]]), 1, [tubo(12)], 0.2],
  ["ponta arredondada", { ...ASA, ponta: "arredondada" } as ParamAsa, 1, [tubo(8)], 0.2],
];

const k = await abrirMalha();
/** `FILTRO=afilada` roda só os casos com esse nome, para depurar. */
const FILTRO = process.env.FILTRO ?? "";
for (const maquina of ["bbl-p1s", KOBRA]) for (const [nome, param, paredes, tubos, folga] of CASOS) {
  // na segunda máquina só muda o tamanho das partes: bastam dois casos
  if (maquina === KOBRA && !/^(afilada|enflechada)/.test(nome)) continue;
  if (!nome.includes(FILTRO)) continue;
  const f = formaDaAsa(param), p = planejarParte(geral(maquina, paredes, folga), { ...estruturaDaPartePadrao("a1"), tubos }, f), mq = impressora(maquina);
  const inteira = malhaDaAsa(k, p), pele = peleDaAsa(k, f), t0 = performance.now(), partes = partesDaAsa(k, p, inteira);
  const corpos = partes.map((x) => x.corpo).filter((x): x is M => !!x), stl = corpos.map((x) => lerStl(paraStl(x))), ms = performance.now() - t0;
  console.log(`--- ${mq.modelo}, ${nome}: ${partes.length} partes, ${Math.round(ms)} ms, cortes ${p.cortes.map((c) => c.toFixed(1)).join(" e ")}`);
  verdade("todas as partes saíram", partes.length === 3 && corpos.length === 3, partes.map((x) => x.erro ?? "").join(" "));
  if (corpos.length !== partes.length) continue;
  const cs = stl.map((m) => conferir(m, { eixo: 2 }));
  verdade("cada parte num pedaço só, sem aresta aberta", cs.every((c) => c.abertas === 0 && c.pedacos === 1), cs.map((c) => `${c.abertas}/${c.pedacos}`).join(" "));
  const mesas = stl.map((m, i) => { const g = (p.partes[i].giro * Math.PI) / 180, u: number[] = [], v: number[] = []; for (let q = 0; q < m.pos.length; q += 3) { u.push(m.pos[q] * Math.cos(g) - m.pos[q + 1] * Math.sin(g)); v.push(m.pos[q] * Math.sin(g) + m.pos[q + 1] * Math.cos(g)); } const l = (w: number[]) => w.reduce((s, x) => Math.max(s, x), -Infinity) - w.reduce((s, x) => Math.min(s, x), Infinity); return [l(u), l(v), cs[i].max[2] - cs[i].min[2]]; });
  verdade(`cabe na mesa de ${mq.mesa.join(" × ")} × ${mq.alturaMax}`, mesas.every(([x, y, z], i) => x <= mq.mesa[0] - 10 && y <= mq.mesa[1] - 10 && z <= mq.alturaMax - 10 && Math.abs(z - p.partes[i].altura) < 0.05), mesas.map((l) => l.map((v) => v.toFixed(0)).join("×")).join(" "));
  verdade("balanço até 1 % da área", cs.every((c) => c.balanco <= 0.01 * c.area), cs.map((c) => `${((100 * c.balanco) / c.area).toFixed(2)} %`).join(" "));
  const bate = corpos.flatMap((a, i) => corpos.slice(i + 1).map((b) => k.interferencia(a, b)));
  verdade("interferência zero entre as partes montadas", bate.every((v) => v < 1e-6), bate.map((v) => v.toExponential(1)).join(" "));
  const casca = lerStl(paraStl(pele)), fs = p.cortes.map((c, i) => medirFolga(stl[i], stl[i + 1], casca, c, p, folga));
  verdade(`folga de ${folga} a ±0,03`, fs.every((x) => x.pontos > 100 && x.menor >= folga - 0.03 && x.de >= folga - 0.03 && x.ate <= folga + 0.03), fs.map((x) => `${n3(x.de)} a ${n3(x.ate)} em ${x.pontos} pontos, menor ${n3(x.menor)}`).join("; "));

  // soma dos volumes: fora das luvas é a própria asa; nelas, entra a luva e sai a nervura do lugar dela
  const zona = (m: M, a: number, b: number) => k.escopo((g) => g(m.intersect(g(k.placa([0, 0, (a + b) / 2], [4000, 4000, b - a])))).volume());
  const lim = [f.de - 5, ...p.cortes, f.ate + 50], fora = corpos.map((m, i) => { const a = i ? lim[i] + LUVA + folga : lim[0], b = i < 2 ? lim[i + 1] - LUVA - 1.4 * (folga + ESP) : lim[3]; return [zona(m, a, b), zona(inteira, a, b)]; });
  const [so, da] = [0, 1].map((q) => fora.reduce((s, v) => s + v[q], 0)), soma = cs.reduce((s, c) => s + c.volume, 0);
  verdade("fora das luvas, a soma dos volumes é a da asa inteira", Math.abs(so / da - 1) < 1e-5, `${(so / 1000).toFixed(3)} e ${(da / 1000).toFixed(3)} cm³; com as luvas ${(soma / 1000).toFixed(2)} contra ${(inteira.volume() / 1000).toFixed(2)}`);
  if (!tubos.length) {
    const l = p.cortes.map((c, i) => [zona(corpos[i], c, c + 30), volumeDaLuva(f, c, p.parede, folga)]);
    verdade("volume da luva contra as fatias, até 0,5 %", l.every(([a, b]) => Math.abs(a / b - 1) < 0.005), l.map(([a, b]) => `${a.toFixed(1)} e ${b.toFixed(1)} mm³`).join("; "));
  }
  // massa: PLA de 1,24 g/cm³
  const ma = stl.map((m) => massaDaParte(m, 1.24)), it = stl.map((m, i) => {
    const [a, b] = [cs[i].min[2], cs[i].max[2]], saltos = [...p.cortes.flatMap((c) => [c - LUVA - 1.4 * (folga + ESP), c - LUVA, c, c + LUVA, c + LUVA + folga]), f.ate];
    return integrar(m, [a, ...saltos.filter((z) => z > a + 1e-3 && z < b - 1e-3).sort((x, y) => x - y), b]);
  });
  const dv = Math.max(...ma.map((a, i) => Math.abs(a.massa / (it[i].volume * 1.24e-3) - 1))), dc = Math.max(...ma.map((a, i) => Math.hypot(...sub(a.centro, it[i].centro))));
  verdade("massa a 0,1 % e centro a 0,05 mm da integração em fatias", dv < 1e-3 && dc < 0.05, `${(100 * dv).toFixed(3)} %, ${n3(dc)} mm; ${ma.map((a) => `${a.massa.toFixed(1)} g`).join(" ")}`);
  for (const x of [...corpos, inteira, pele]) x.delete();
}

console.log("--- distância do ponto ao triângulo, com e sem área");
{
  const t: Tri = [[0, 0, 0], [4, 0, 0], [0, 4, 0]], casos: [V3, Tri, number][] = [
    [[1, 1, 3], t, 3], [[2, -3, 4], t, 5], [[-3, 0, 4], t, 5], [[4, 4, 0], t, 2 * Math.SQRT2],
    [[1, 2, 0], [[0, 0, 0], [0, 0, 0], [4, 0, 0]], 2], [[1, 2, 0], [[0, 0, 0], [4, 0, 0], [0, 0, 0]], 2], [[1, 2, 0], [[4, 0, 0], [0, 0, 0], [0, 0, 0]], 2],
    [[3, 4, 0], [[0, 0, 0], [0, 0, 0], [0, 0, 0]], 5], [[1, 2, 0], [[0, 0, 0], [2, 0, 0], [4, 0, 0]], 2],
  ];
  const l = casos.map(([p, q, d]) => Math.abs(distancia(p, q) - d));
  verdade("dentro, borda, canto, cantos iguais e três em linha", l.every((d) => d < 1e-12), l.map((d) => d.toExponential(0)).join(" "));
}

console.log("--- massa de forma conhecida");
{
  const b = k.placa([1000, -500, 20], [30, 20, 10]), m = massaDaParte(b, 2);
  verdade("bloco longe da origem", Math.abs(m.massa - 12) < 1e-4 && Math.hypot(...sub(m.centro, [1000, -500, 20])) < 1e-3, `${n3(m.massa)} g em ${m.centro.map(n3).join(" ")}`);
  b.delete();
}

console.log("--- falhas: uma parte não derruba as outras");
{
  const f = formaDaAsa(asa([[0, 200, 0], [500, 200, 0]])), corta = (l: number[], fino: ParamAsa | null = null) => {
    const g = fino ? formaDaAsa(fino) : f, p = planejarParte(geral("bbl-p1s", 2), { ...estruturaDaPartePadrao("a1"), cortes: l.map((valor, i) => ({ id: i + 1, modo: "mm" as const, valor })) }, g), r = partesDaAsa(k, p);
    const c = r.map((x) => (x.corpo ? conferir(x.corpo, { eixo: 2 }) : null));
    r.forEach((x) => x.corpo?.delete());
    return { erros: r.map((x) => x.erro ?? ""), boas: c.map((x) => !!x && x.abertas === 0 && x.pedacos === 1) };
  };
  const curta = corta([200, 220, 300]);
  verdade("parte curta demais para as duas luvas", curta.boas.join() === "true,false,true,true" && /^A parte tem 20 mm e as luvas pedem/.test(curta.erros[1]), curta.erros[1]);
  const fina = corta([220, 440], asa([[0, 200, 0], [500, 12, 60]]));
  verdade("corte onde a seção é fina demais para a luva", fina.boas.join() === "true,false,false" && fina.erros.slice(1).every((x) => /Não cabe luva no corte a 440 mm/.test(x)), fina.erros[2]);

  // pedaço solto de propósito: um cubo dentro do oco da parte 2
  const p = planejarParte(geral("bbl-p1s", 2), estruturaDaPartePadrao("a1"), f), partes = k.escopo((g) => {
    const vao = g(ocoDaAsa(k, f, p.ocos, { em: () => p.parede, quebras: [] })), so = (s: M) => g(g(peleDaAsa(k, f)).subtract(s));
    const corpo = g(k.unir([so(vao), g(k.placa([60, 5, 250], [4, 4, 4]))]));
    return cortarEmPartes(k, { corpo, eixo: 2, partes: p.partes, parede: p.parede, folga: 0.2, vao, oco: (a, b, t) => ocoDaAsa(k, f, [[a, b]], t), cabe: (s, t) => cabeOco(f, s, t) });
  });
  verdade("pedaço solto é detectado", !!partes[0].corpo && !!partes[2].corpo && /um pedaço solto/.test(partes[1].erro ?? ""), partes[1].erro);
  partes.forEach((x) => x.corpo?.delete());
}

console.log("--- peça de teste da luva");
{
  const f = formaDaAsa(ASA), p = planejarParte(geral("bbl-p1s", 1), { ...estruturaDaPartePadrao("a1"), tubos: [tubo(8)] }, f), t0 = performance.now(), l = pecasDeTeste(k, p), c = p.cortes[0], pele = peleDaAsa(k, f), casca = lerStl(paraStl(pele));
  const stl = l.map((x) => lerStl(paraStl(x.corpo))), cs = stl.map((m) => conferir(m, { eixo: 2 }));
  console.log(`${Math.round(performance.now() - t0)} ms, ${cs.map((x) => (x.volume * 1.24e-3).toFixed(1)).join(" + ")} g`);
  verdade("três pares, cada peça num pedaço só e sem aresta aberta", l.map((x) => `${x.folga}${x.lado}`).join() === "0.1macho,0.1femea,0.2macho,0.2femea,0.3macho,0.3femea" && cs.every((x) => x.abertas === 0 && x.pedacos === 1), cs.map((x) => `${x.abertas}/${x.pedacos}`).join(" "));
  verdade("altura de 30 mm no macho e 18 na fêmea", cs.every((x, i) => Math.abs(x.max[2] - x.min[2] - (i % 2 ? 18 : 30)) < 1e-3));
  for (let i = 0; i < 6; i += 2) {
    const m = medirFolga(stl[i], stl[i + 1], casca, c, p, l[i].folga), v = k.interferencia(l[i].corpo, l[i + 1].corpo);
    verdade(`par de ${l[i].folga}: folga a ±0,03 e interferência zero`, m.pontos > 100 && m.menor > l[i].folga - 0.03 && m.de > l[i].folga - 0.03 && m.ate < l[i].folga + 0.03 && v < 1e-6, `${n3(m.de)} a ${n3(m.ate)}, menor ${n3(m.menor)}`);
  }
  // entalhes contados na borda longe da luva: onde o extradorso não tem parede
  const conta = l.map((x, i) => { const z = i % 2 ? c + 17 : c - 17, s = secao(entre(stl[i], z - 0.01, z + 0.01), z), e = secaoDaAsa(f, z).ext; let n = 0, antes = true; for (let q = e[0][0] + 5; q < e.at(-1)![0] - 5; q += 0.25) { const j = e.findIndex((w) => w[0] > q), y = e[j - 1][1] + ((e[j][1] - e[j - 1][1]) * (q - e[j - 1][0])) / (e[j][0] - e[j - 1][0]); const tem = s.some(([a, b, d, h]) => Math.min(a, d) <= q && Math.max(a, d) >= q && Math.abs(b + ((h - b) * (q - a)) / (d - a || 1) - y) < 0.1); if (antes && !tem) n++; antes = tem; } return n; });
  verdade("1, 2 e 3 entalhes, no macho e na fêmea", conta.join() === "1,1,2,2,3,3", conta.join(" "));
  for (const x of [...l.map((y) => y.corpo), pele]) x.delete();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
