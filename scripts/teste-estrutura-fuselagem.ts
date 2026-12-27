// Fuselagem da Estrutura em casca (src/aeronave/estrutura/fuselagem.ts), conferida no STL relido.
// A medida é independente do motor: distância entre os triângulos de dentro e os de fora, e volume por outra conta.
// Rodar: pnpm exec tsx scripts/teste-estrutura-fuselagem.ts
import { MODELOS_FUSELAGEM, pontoDaSecao, secoesDoModelo, volumeDasSecoes } from "../src/aeronave/fuselagem";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { formaDaFuselagem, type FormaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha, conferir, lerStl, paraStl, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import type { Caverna, Nervura } from "../src/aeronave/estrutura/posicoes";
import { estruturaDaPartePadrao } from "../src/aeronave/estrutura/regras";
import { perfilNaca } from "../src/aerofolios/perfil";

let falhas = 0;
function verdade(nome: string, v: boolean, extra: unknown = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra === "" ? "" : ` (${extra})`}`);
}
function recusa(nome: string, f: () => unknown, trecho: RegExp) {
  let m = "não recusou";
  try { f(); } catch (e) { m = (e as Error).message; }
  verdade(`recusa: ${nome}`, trecho.test(m), m);
}
const n3 = (v: number) => v.toFixed(3), PAREDE = 0.05;

// o manifold-3d não mostra a memória dele: guarda a que nasce ao carregar o .wasm
let heap: WebAssembly.Memory | undefined;
for (const nome of ["instantiate", "instantiateStreaming"] as const) {
  const antes = WebAssembly[nome] as (...a: unknown[]) => Promise<WebAssembly.WebAssemblyInstantiatedSource>;
  (WebAssembly as unknown as Record<string, unknown>)[nome] = async (...a: unknown[]) => {
    const r = await antes.apply(WebAssembly, a), i = (r.instance ?? r) as WebAssembly.Instance;
    heap ??= Object.values(i.exports).find((e): e is WebAssembly.Memory => e instanceof WebAssembly.Memory);
    return r;
  };
}

// ---------- medida independente ----------
type Tri = [V3, V3, V3];
const menos = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vet = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Distância de um ponto a um segmento e a um triângulo: dentro do prisma, ao plano; fora, à aresta mais perto. */
function aoSegmento(p: V3, a: V3, b: V3): number {
  const u = menos(b, a), w = menos(p, a), k = Math.max(0, Math.min(1, dot(w, u) / (dot(u, u) || 1)));
  return Math.hypot(w[0] - k * u[0], w[1] - k * u[1], w[2] - k * u[2]);
}
/** `p` do lado de dentro da aresta u–v, vista pela normal `n`? */
function doLado(p: V3, u: V3, v: V3, n: V3) { return dot(vet(menos(v, u), menos(p, u)), n) >= 0; }
function aoTriangulo(p: V3, [a, b, c]: Tri): number {
  const n = vet(menos(b, a), menos(c, a)), l = Math.hypot(...n);
  if (l > 1e-12 && doLado(p, a, b, n) && doLado(p, b, c, n) && doLado(p, c, a, n)) return Math.abs(dot(menos(p, a), n)) / l;
  return Math.min(aoSegmento(p, a, b), aoSegmento(p, b, c), aoSegmento(p, c, a));
}
/** Quanto falta de `p` até a pele, no plano da seção e a partir do centro dela; negativo = fora. */
function ateAPele(f: FormaFuselagem, [x, y, z]: V3): number {
  if (x < f.de || x > f.ate) return -1;
  const s = f.pele.secaoEm(x), v = y - s.centroY, w = Math.abs(z), alvo = Math.atan2(w * s.meiaAltura, v * s.meiaLargura);
  let a = 0, b = 1;
  for (let i = 0; i < 40; i++) { const t = (a + b) / 2, q = pontoDaSecao(s, x, t, "esquerda"); if (Math.atan2(q[2] * s.meiaAltura, (q[1] - s.centroY) * s.meiaLargura) < alvo) a = t; else b = t; }
  const q = pontoDaSecao(s, x, (a + b) / 2, "esquerda");
  return Math.hypot(q[1] - s.centroY, q[2]) - Math.hypot(v, w);
}

/** Separa os triângulos de fora (três pontos na pele) dos de dentro e mede distância até os de fora. */
function medidor(f: FormaFuselagem, { pos, tri }: Malha) {
  const p = Array.from({ length: pos.length / 3 }, (_, i): V3 => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
  const naPele = p.map((q) => q[0] <= f.de + 1e-3 || q[0] >= f.ate - 1e-3 || Math.abs(ateAPele(f, q)) < 0.01), fora: number[] = [], dentro: Tri[] = [], T: Tri[] = [];
  for (let i = 0; i < tri.length; i += 3) { const t = [tri[i], tri[i + 1], tri[i + 2]]; if (t.every((v) => naPele[v])) { fora.push(...t); T.push(t.map((v) => p[v]) as Tri); } else dentro.push(t.map((v) => p[v]) as Tri); }
  const FAIXA = 2, caixas: number[][] = Array.from({ length: Math.ceil((f.ate - f.de) / FAIXA) + 1 }, () => []), caixa = new Float64Array(T.length * 6);
  T.forEach((t, i) => {
    for (let e = 0; e < 3; e++) { caixa[6 * i + e] = Math.min(t[0][e], t[1][e], t[2][e]); caixa[6 * i + 3 + e] = Math.max(t[0][e], t[1][e], t[2][e]); }
    const a = caixa[6 * i], b = caixa[6 * i + 3];
    for (let j = Math.max(0, Math.floor((a - f.de) / FAIXA)); j <= Math.min(caixas.length - 1, Math.floor((b - f.de) / FAIXA)); j++) caixas[j].push(i); });
  /** distância à pele, até o limite `ate` */
  const distancia = (q: V3, ate: number) => {
    let m = ate;
    const c = Math.floor((q[0] - f.de) / FAIXA);
    for (let j = 0; (j - 1) * FAIXA < m; j++) for (let l = c - j; l <= c + j; l += 2 * j || 1) {
      const lista = caixas[l];
      if (lista) for (const i of lista) {
        const b = 6 * i;
        if (caixa[b + 1] - q[1] < m && q[1] - caixa[b + 4] < m && caixa[b + 2] - q[2] < m && q[2] - caixa[b + 5] < m && caixa[b] - q[0] < m && q[0] - caixa[b + 3] < m) m = Math.min(m, aoTriangulo(q, T[i]));
      }
    }
    return m;
  };
  return { fora: T, indices: fora, dentro, distancia };
}
type Medidor = ReturnType<typeof medidor>;

/** Parede pedida em `x`, escrita de novo a partir dos itens: rampa, alma, rampa. */
const paredeEm = (p: PlanoDaParte) => {
  const cs = p.itens.filter((i): i is Caverna => i.tipo === "caverna");
  return (x: number) => { let t = p.parede; for (const c of cs) { const d = Math.abs(x - c.em) - c.espessura / 2; t = Math.max(t, p.parede + (d <= 0 ? c.altura : d < c.rampa ? c.altura * (1 - d / c.rampa) : 0)); } return t; };
};

/**
 * Volume da camada sob a pele, por fora: área × parede − o que as quinas repetem (Σ aresta × tan(θ/2) × parede²).
 * É a conta do corpo paralelo a um poliedro; não passa por seção nenhuma.
 */
function volumeDaParede(m: Medidor, t: (x: number) => number): number {
  const N = 6, normais: V3[] = [], bordas = new Map<number, [number, V3, V3]>();
  let v = 0;
  m.fora.forEach(([a, b, c], i) => {
    const n = vet(menos(b, a), menos(c, a)), l = Math.hypot(...n), u: V3 = l > 1e-12 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0];
    normais.push(u);
    for (let j = 0; j < N; j++) for (let k = 0; k < 2 * j + 1; k++) {
      // centro de cada um dos N² triângulos iguais, em pé (k par) ou virado
      const i2 = Math.floor(k / 2), w = k % 2 ? 2 / 3 : 1 / 3, beta = (j - i2 + (k % 2 ? -1 / 3 : 1 / 3)) / N, gama = (i2 + w) / N;
      const x = a[0] + (b[0] - a[0]) * beta + (c[0] - a[0]) * gama;
      let e = t(x);
      for (let r = 0; r < 3; r++) e = t(x - u[0] * e);
      v += (l / 2 / (N * N)) * e;
    }
    for (let j = 0; j < 3; j++) {
      const [p, q] = [m.indices[3 * i + j], m.indices[3 * i + ((j + 1) % 3)]], chave = Math.min(p, q) * 1e7 + Math.max(p, q), par = bordas.get(chave), P = [a, b, c][j], Q = [a, b, c][(j + 1) % 3];
      if (!par) { bordas.set(chave, [i, P, Q]); continue; }
      const nv = normais[par[0]];
      if (!Math.hypot(...nv) || !Math.hypot(...u)) continue;
      // P→Q no triângulo de agora: quina para fora quando a normal gira para o lado certo
      const d = menos(Q, P), L = Math.hypot(...d), cos = dot(nv, u), sen = dot(vet(u, nv), d) / (L || 1);
      let t2 = 0;
      for (let r = 0; r < 8; r++) t2 += t(P[0] + (d[0] * (r + 0.5)) / 8) ** 2 / 8;
      v -= L * (sen / (1 + cos)) * t2;
    }
  });
  return v;
}

/** Volume das faixas das nervuras: em cada placa, a área entre as distâncias t e t + altura, menos o que os cruzamentos repetem. */
function volumeDasNervuras(m: Medidor, f: FormaFuselagem, p: PlanoDaParte, ns: Nervura[]): number {
  const t = p.parede, R = Math.SQRT1_2, G = 60, d = (q: V3, ate: number) => (ateAPele(f, q) <= 0 ? 0 : m.distancia(q, ate));
  let v = 0;
  for (const n of ns) {
    const x0 = (Math.max(n.trecho[0], f.de) + Math.min(n.trecho[1], f.ate)) / 2, y0 = f.pele.secaoEm(x0).centroY, z0 = n.sentido * (x0 - n.em), T = t + n.altura!;
    for (let g = 0; g < G; g++) {
      const a = (2 * Math.PI * (g + 0.5)) / G, em = (r: number): V3 => [x0 + n.sentido * r * Math.cos(a) * R, y0 + r * Math.sin(a), z0 + r * Math.cos(a) * R];
      let r = 300;
      for (let lo = 0, i = 0; i < 24; i++) { const c = (lo + r) / 2; if (ateAPele(f, em(c)) > 0) lo = c; else r = c; }
      // da pele para dentro, andando o que falta: a distância cresce no máximo 1 por mm, então não passa do ponto
      const [fora, dentro] = [t, T].map((alvo) => { for (let i = 0; i < 60 && r > 0; i++) { const falta = alvo - m.distancia(em(r), alvo + 0.1); if (falta < 1e-3) break; r -= falta; } return (r = Math.max(0, r)); });
      v += ((fora ** 2 - dentro ** 2) / 2) * ((2 * Math.PI) / G) * n.espessura;
    }
  }
  for (const a of ns) for (const b of ns) if (a.sentido > 0 && b.sentido < 0) {
    const x = (a.em + b.em) / 2, z = x - a.em;
    if (x <= f.de || x >= f.ate || ateAPele(f, [x, f.pele.secaoEm(x).centroY, z]) <= 0) continue;
    const c = f.pele.secaoEm(x), passo = 0.5;
    for (let y = c.centroY - c.meiaAltura; y < c.centroY + c.meiaAltura; y += passo) { const e = d([x, y, z], t + a.altura! + 1); if (e > t && e < t + a.altura!) v -= passo * a.espessura * b.espessura; }
  }
  return v;
}

// ---------- casos ----------
const fus = (secoes: SecaoFuselagem[]) => ({ id: "f1", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a1", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes", secoes }) as unknown as FeatureFuselagem;
const conv = (partesDoModelo("convencional").find((x) => x.nome === "Fuselagem") as unknown as { secoes: SecaoFuselagem[] }).secoes;
const FORMAS: [string, SecaoFuselagem[]][] = [...MODELOS_FUSELAGEM.map((m): [string, SecaoFuselagem[]] => [m.nome, secoesDoModelo(m.id)]), ["Convencional", conv]];
const GERAL: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
/** A casca do plano leva nervuras; a de cavernas é o plano do semimonocoque sem os reforçadores, que são da E3b. */
const plano = (f: FormaFuselagem, reforco: "nervuras" | "cavernas", paredes: 1 | 2): PlanoDaParte => {
  const p = planejarParte({ ...GERAL, paredes, tipoEstrutura: reforco === "nervuras" ? "casca" : "semimonocoque" }, estruturaDaPartePadrao("f1"), f);
  return { ...p, itens: p.itens.filter((i) => i.tipo !== "reforcador") };
};
const k = await abrirMalha();

{
  // antes dos modelos grandes: depois deles o heap já cresceu e esconderia o vazamento
  const pl = plano(formaDaFuselagem(fus(secoesDoModelo("boom"))), "nervuras", 1), gerar = () => { const m = malhaDaFuselagem(k, pl); m.volume(); m.delete(); }, memoria = () => heap!.buffer.byteLength / 1048576;
  gerar();
  const antes = memoria();
  for (let i = 0; i < 5; i++) gerar();
  verdade("gerar de novo não acumula memória", memoria() === antes, `${antes} e ${memoria()} MB`);
}

/** um modelo só: `… teste-estrutura-fuselagem.ts Caixote` */
const SO = process.argv[2];
for (const [nome, secoes] of FORMAS) if (!SO || nome.startsWith(SO)) for (const [reforco, paredes] of [["nervuras", 1], ["cavernas", 2]] as const) {
  const f = formaDaFuselagem(fus(secoes)), p = plano(f, reforco, paredes), rotulo = `${nome}, ${reforco}, ${paredes === 1 ? "0,45" : "0,9"}`;
  const t0 = performance.now(), corpo = malhaDaFuselagem(k, p);
  corpo.volume();
  const ms = performance.now() - t0, malha = lerStl(paraStl(corpo)), c = conferir(malha, { eixo: 0, cheia: volumeDasSecoes(secoes) });
  corpo.delete();
  verdade(`${rotulo}: STL fechado, num pedaço só, oco`, c.abertas === 0 && c.pedacos === 1 && !c.cheia, `${p.itens.length} itens, ${c.triangulos} triângulos, ${ms.toFixed(0)} ms, ${(c.volume / 1000).toFixed(1)} cm³`);
  verdade(`${rotulo}: sem triângulos demais`, c.triangulos <= (reforco === "nervuras" ? 105_000 : 75_000));
  verdade(`${rotulo}: do nariz à cauda`, Math.abs(c.min[0] - f.de) < 1e-3 && Math.abs(c.max[0] - f.ate) < 1e-3);
  verdade(`${rotulo}: balanço até 1 %`, c.balanco <= 0.01 * c.area, `${((100 * c.balanco) / c.area).toFixed(2)} %`);

  const m = medidor(f, malha), t = paredeEm(p), ns = p.itens.filter((i): i is Nervura => i.tipo === "nervura");
  let volFora = 0;
  for (const [a, b, d] of m.fora) volFora += dot(a, vet(b, d)) / 6;
  const ref = volumeDasSecoes(secoes);
  verdade(`${rotulo}: forma de fora`, Math.abs(volFora / ref - 1) < 0.0015, `${((100 * volFora) / ref - 100).toFixed(3)} % do exato`);

  // parede: cantos e centro dos triângulos de dentro, longe das pontas
  const [o0, o1] = [p.ocos[0][0] + 2, p.ocos[p.ocos.length - 1][1] - 2], salto = Math.max(1, Math.floor(m.dentro.length / 4000));
  let min = Infinity, max = -Infinity, naNervura = 0, medidos = 0, fundo = 0;
  for (let i = 0; i < m.dentro.length; i += salto) {
    const [a, b, d] = m.dentro[i];
    for (const q of [a, [0, 1, 2].map((e) => (a[e] + b[e] + d[e]) / 3) as V3]) {
      if (q[0] < o0 || q[0] > o1) continue;
      const alvo = t(q[0]), dif = m.distancia(q, 8) - alvo;
      min = Math.min(min, dif);
      const n = ns.find((v) => Math.abs(q[0] - v.em - v.sentido * q[2]) * Math.SQRT1_2 <= v.espessura / 2 + 2e-3);
      if (dif > PAREDE && n) { naNervura++; fundo = Math.max(fundo, Math.min(dif, 7)); } else { medidos++; max = Math.max(max, dif); }
    }
  }
  verdade(`${rotulo}: parede ±0,05`, medidos > 1000 && min >= -PAREDE && max <= PAREDE, `${n3(min)} a +${n3(max)} em ${medidos} pontos`);
  if (ns.length) verdade(`${rotulo}: há nervura para dentro da parede`, naNervura > 500, `${naNervura} pontos, até ${n3(fundo)} além da parede`);

  const esperado = volumeDaParede(m, t) + (ns.length ? volumeDasNervuras(m, f, p, ns) : 0), erro = c.volume / esperado - 1;
  verdade(`${rotulo}: volume por outra conta, até 0,3 %`, Math.abs(erro) < 0.003, `${c.volume.toFixed(0)} contra ${esperado.toFixed(0)} mm³, ${(100 * erro).toFixed(2)} %; ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

if (!SO) {
  console.log("--- outros casos");
  const boom = formaDaFuselagem(fus(secoesDoModelo("boom"))), base = plano(boom, "cavernas", 1), medir = (p: PlanoDaParte) => { const m = malhaDaFuselagem(k, p), c = conferir(m, { eixo: 0 }); m.delete(); return c; };
  const rev = formaDaFuselagem({ ...fus([]), modo: "revolucao", perfil: perfilNaca("0015"), comprimento: 700, diametro: 105 } as unknown as FeatureFuselagem), r = medir(plano(rev, "nervuras", 1));
  verdade("por revolução: fechada, num pedaço só, balanço até 1 %", r.abertas === 0 && r.pedacos === 1 && r.balanco <= 0.01 * r.area, `${r.volume.toFixed(0)} mm³, ${((100 * r.balanco) / r.area).toFixed(2)} %`);

  const cs = base.itens as Caverna[], inteira = medir(base).volume, lisa = medir({ ...base, itens: [] }).volume, sem = medir({ ...base, itens: cs.slice(1) }).volume, soUma = medir({ ...base, itens: cs.slice(0, 1) }).volume;
  verdade("tirar uma caverna tira só o volume dela", Math.abs(inteira - sem - (soUma - lisa)) < 0.01 * (soUma - lisa) && soUma > lisa, `${(inteira - sem).toFixed(1)} e ${(soUma - lisa).toFixed(1)} mm³`);
  // o meio desta placa cai em 300 mm, fora do eixo do tubo ela some
  const cheia = { tipo: "nervura", id: "n", em: 300, sentido: 1, x0: 0, espessura: 2, trecho: [290, 310] } as Nervura, D = 17 - 0.9, extra = medir({ ...base, itens: [cheia] }).volume - lisa;
  verdade("nervura sem altura vai de um lado ao outro", Math.abs(extra / ((Math.PI / 4) * D * D * Math.SQRT2 * 2) - 1) < 0.01, `${extra.toFixed(1)} mm³`);

  const semi = planejarParte({ ...GERAL, tipoEstrutura: "semimonocoque" }, estruturaDaPartePadrao("f1"), boom), trelica = planejarParte({ ...GERAL, tipoEstrutura: "trelica" }, estruturaDaPartePadrao("f1"), formaDaFuselagem(fus(conv)));
  recusa("reforçadores (E3b)", () => malhaDaFuselagem(k, semi), /Semimonocoque e treliça ainda não/);
  recusa("treliça (E3b)", () => malhaDaFuselagem(k, trelica), /Semimonocoque e treliça ainda não/);
  recusa("asa", () => malhaDaFuselagem(k, { ...base, forma: { tipo: "asa" } as unknown as FormaFuselagem }), /não é fuselagem/);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
