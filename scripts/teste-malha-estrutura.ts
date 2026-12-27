// Malha da estrutura da Aeronave (src/aeronave/estrutura/malha.ts) contra formas de resposta conhecida.
// Rodar: pnpm exec tsx scripts/teste-malha-estrutura.ts
import { abrirMalha, conferir, ErroMalha, lerStl, paraMalha, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";

let falhas = 0;
function verdade(nome: string, v: boolean, extra: unknown = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra === "" ? "" : ` (${extra})`}`);
}
/** `tol` relativa ao esperado; esperado 0 usa tolerância absoluta. */
const igual = (nome: string, v: number, esperado: number, tol = 1e-5) => verdade(nome, Math.abs(v - esperado) <= tol * (Math.abs(esperado) || 1), `${+v.toFixed(5)}; esperado ${+esperado.toFixed(5)}`);
function recusa(nome: string, f: () => unknown, trecho: RegExp) {
  let e: unknown;
  try { f(); } catch (x) { e = x; }
  verdade(`recusa: ${nome}`, e instanceof ErroMalha && trecho.test(e.message), e ? (e as Error).message : "não recusou");
}

// o manifold-3d não mostra a memória dele: guarda a que nasce ao carregar o .wasm
let heap: WebAssembly.Memory | undefined;
for (const nome of ["instantiate", "instantiateStreaming"] as const) {
  const original = WebAssembly[nome] as (...a: unknown[]) => Promise<unknown>;
  (WebAssembly as unknown as Record<string, unknown>)[nome] = async (...a: unknown[]) => {
    const r = await original.apply(WebAssembly, a) as { instance?: WebAssembly.Instance };
    heap = Object.values((r.instance ?? (r as WebAssembly.Instance)).exports).find((x) => x instanceof WebAssembly.Memory) as WebAssembly.Memory | undefined;
    return r;
  };
}
const k = await abrirMalha(), Z = { eixo: 2 } as const;
const inteiro = (nome: string, m: M | Malha, volume: number, tol?: number, pedacos = 1) => {
  const c = conferir(m, Z);
  igual(`${nome}: volume`, c.volume, volume, tol);
  verdade(`${nome}: fechada, ${pedacos} pedaço(s)`, c.abertas === 0 && c.pedacos === pedacos, `${c.abertas} abertas, ${c.pedacos}`);
  return c;
};
/** Área do polígono regular inscrito */
const poligono = (n: number, r: number) => (n / 2) * r * r * Math.sin((2 * Math.PI) / n);
const regular = (n: number, r: number, z: number, cx = 0): V3[] => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n; return [cx + r * Math.cos(a), r * Math.sin(a), z]; });
const plano = (p: [number, number][], z: number): V3[] => p.map(([x, y]) => [x, y, z]);

// ---------- formas básicas ----------
{
  const c = inteiro("caixa 10 × 20 × 30", k.placa([5, 10, 15], [10, 20, 30]), 6000);
  igual("caixa: área", c.area, 2200);
  verdade("caixa: 12 triângulos e limites", c.triangulos === 12 && c.min.join() === "0,0,0" && c.max.join() === "10,20,30", `${c.min} a ${c.max}`);
  const g = inteiro("placa a 45° em Y", k.placa([100, 0, 50], [200, 30, 2], [0, 45, 0]), 12000);
  igual("placa a 45°: altura", g.max[2] - g.min[2], 202 * Math.SQRT1_2);

  for (const [nome, de, ate] of [["em Z", [0, 0, 0], [0, 0, 50]], ["em X", [0, 0, 0], [50, 0, 0]], ["em −Z", [0, 0, 50], [0, 0, 0]], ["em −Y", [3, 50, 7], [3, 0, 7]], ["oblíquo", [10, -5, 3], [30, 25, -40]]] as [string, V3, V3][]) {
    const raio = 6, sobra = 2, m = k.cilindro(de, ate, raio, sobra), d = ate.map((x, i) => x - de[i]), L = Math.hypot(...d);
    inteiro(`cilindro ${nome}`, m, Math.PI * raio ** 2 * (L + 2 * sobra), 2e-3);
    // eixo e pontas: todo vértice a `raio` do eixo, entre −sobra e L + sobra
    const p = paraMalha(m).pos;
    let pior = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.length; i += 3) {
      const q = [0, 1, 2].map((j) => p[i + j] - de[j]), s = q.reduce((a, x, j) => a + (x * d[j]) / L, 0);
      pior = Math.max(pior, Math.abs(Math.sqrt(Math.max(0, q.reduce((a, x) => a + x * x, 0) - s * s)) - raio)); lo = Math.min(lo, s); hi = Math.max(hi, s);
    }
    verdade(`cilindro ${nome}: no eixo e com a sobra`, pior < 1e-4 && Math.abs(lo + sobra) < 1e-4 && Math.abs(hi - L - sobra) < 1e-4, `${pior.toExponential(1)}; ${lo.toFixed(4)} a ${hi.toFixed(4)}`);
  }
  recusa("cilindro sem comprimento", () => k.cilindro([1, 1, 1], [1, 1, 1], 3), /comprimento/);
}

// ---------- pele por anéis ----------
{
  const n = 24, h = 40, tronco = (h / 3) * (poligono(n, 10) + poligono(n, 6) + Math.sqrt(poligono(n, 10) * poligono(n, 6)));
  const a = regular(n, 10, 0), b = regular(n, 6, h);
  inteiro("tronco por anéis", k.deAneis([a, b]), tronco);
  inteiro("tronco com os anéis de cima para baixo", k.deAneis([b, a]), tronco);
  inteiro("tronco percorrido ao contrário", k.deAneis([[...a].reverse(), [...b].reverse()]), tronco);
  inteiro("tronco deslocado 5 mm (prisma oblíquo)", k.deAneis([a, regular(n, 6, h, 5)]), tronco);
  inteiro("cone: anel final num ponto", k.deAneis([a, regular(n, 0, h)]), (h / 3) * poligono(n, 10));
  inteiro("bicone: as duas pontas num ponto", k.deAneis([regular(n, 0, -h), a, regular(n, 0, h)]), (2 * h / 3) * poligono(n, 10));

  // anel côncavo (L), em X como a fuselagem e num plano inclinado
  const L: [number, number][] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]];
  inteiro("anel em L", k.deAneis([plano(L, 0), plano(L, 5)]), 500 * 5);
  const emX = (x: number): V3[] => L.map(([y, z]) => [x, y, z]);
  inteiro("anel em L ao longo de X", k.deAneis([emX(-3), emX(4)]), 500 * 7);
  const torto = (d: number): V3[] => L.map(([x, y]) => [x + d, y, x]);
  inteiro("anel em L num plano a 45°", k.deAneis([torto(0), torto(8)]), 500 * 8);

  // perfil fino: ataque em x = 0, fuga em x = 100
  const perfil = (fuga: number, z: number): V3[] => plano([[100, fuga / 2], [50, 6], [0, 0], [50, -6], [100, -fuga / 2]], z);
  const area = (fuga: number) => 0.5 * 50 * 12 + 50 * (6 + fuga / 2);
  inteiro("fuga de espessura 0: ponto repetido nos dois anéis", k.deAneis([perfil(0, 0), perfil(0, 20)]), area(0) * 20);
  inteiro("fuga que se fecha só na ponta", k.deAneis([perfil(2, 0), perfil(0, 20)]), ((area(2) + area(0)) / 2) * 20);
  recusa("anéis com contagens diferentes", () => k.deAneis([a, a.slice(1)]), /mesmo número/);
  recusa("um anel só", () => k.deAneis([a]), /dois ou mais/);
  recusa("ponto inválido", () => k.deAneis([a, b.map((p, i) => (i ? p : [NaN, 0, 0] as V3))]), /inválido/);
  recusa("anéis sem três pontos diferentes", () => k.deAneis([a.map(() => [0, 0, 0] as V3), b.map(() => [0, 0, 9] as V3)]), /três pontos/);
}

// ---------- oco, pedaços, cheia, restos ----------
const cubo = (c: V3, l: number) => k.placa(c, [l, l, l]);
const oca = k.escopo((g) => g(cubo([0, 0, 0], 40)).subtract(g(cubo([0, 0, 0], 30))));
{
  const ocaV = 64000 - 27000;
  inteiro("cubo com cavidade fechada", oca, ocaV);
  verdade("oca não é cheia", !conferir(oca, { ...Z, cheia: 64000 }).cheia);
  verdade("maciça é cheia", conferir(cubo([0, 0, 0], 40), { ...Z, cheia: 64000 }).cheia);
  verdade("parede fina de 0,45 em 40 não é cheia; oco de 0,1 % é", !conferir({ ...paraMalha(oca) }, { ...Z, cheia: 37500 }).cheia && conferir(oca, { ...Z, cheia: 37037 }).cheia);
  verdade("sem o volume da forma cheia, não acusa", !conferir(cubo([0, 0, 0], 40), Z).cheia);

  const dois = k.unir([oca, cubo([50, 0, 0], 3)]);
  inteiro("dois pedaços soltos", dois, ocaV + 27, undefined, 2);
  inteiro("sem restos: o pequeno sai e a cavidade fica", k.semRestos(dois), ocaV);
  inteiro("resto maior que o mínimo fica", k.semRestos(dois, 20), ocaV + 27, undefined, 2);
  inteiro("resto solto dentro da cavidade também sai", k.semRestos(k.unir([oca, cubo([0, 0, 0], 3)])), ocaV);
  inteiro("sem restos numa peça limpa não muda nada", k.semRestos(oca), ocaV);
  const nada = conferir(k.semRestos(cubo([0, 0, 0], 2)), Z);
  verdade("só restos: sobra vazio, com volume 0", nada.volume === 0 && nada.pedacos === 0 && nada.triangulos === 0);
  inteiro("unir dois cubos que se sobrepõem", k.unir([cubo([0, 0, 0], 10), cubo([5, 0, 0], 10)]), 1500);
  // encostados só por uma aresta não são um corpo
  verdade("dois cubos que se tocam só na aresta são dois pedaços", conferir(k.unir([cubo([0, 0, 0], 10), cubo([10, 10, 0], 10)]), Z).pedacos === 2);
}

// ---------- malha aberta ----------
{
  const m = paraMalha(cubo([0, 0, 0], 10)), aberta = { pos: m.pos, tri: m.tri.slice(3) };
  verdade("sem um triângulo: 3 arestas abertas", conferir(aberta, Z).abertas === 3, conferir(aberta, Z).abertas);
  const virada = { pos: m.pos, tri: m.tri.slice() };
  [virada.tri[1], virada.tri[2]] = [virada.tri[2], virada.tri[1]];
  verdade("triângulo virado também acusa 3", conferir(virada, Z).abertas === 3, conferir(virada, Z).abertas);
  recusa("malha aberta não vira sólido", () => k.deMalha(aberta), /não fecha/);
  verdade("aberta continua aberta depois do STL", conferir(lerStl(paraStl(aberta)), Z).abertas === 3);
}

// ---------- interferência ----------
{
  const a = cubo([0, 0, 0], 10);
  igual("interferência: sobreposição de 1 mm", k.interferencia(a, cubo([9, 0, 0], 10)), 100);
  igual("interferência: 0,05 mm", k.interferencia(a, cubo([9.95, 0, 0], 10)), 5, 1e-4);
  verdade("interferência: face com face é 0", k.interferencia(a, cubo([10, 0, 0], 10)) === 0);
  verdade("interferência: separados é 0", k.interferencia(a, cubo([12, 0, 0], 10)) === 0);
  const furo = k.escopo((g) => g(cubo([0, 0, 0], 30)).subtract(g(k.cilindro([0, 0, -20], [0, 0, 20], 6.1))));
  verdade("interferência: tubo de Ø12 no furo de Ø12,2 é 0", k.interferencia(furo, k.cilindro([0, 0, -30], [0, 0, 30], 6)) === 0);
  verdade("interferência: tubo de Ø12,4 acusa", k.interferencia(furo, k.cilindro([0, 0, -30], [0, 0, 30], 6.2)) > 100);
}

// ---------- balanço ----------
{
  // prisma em Y: pé de 20 × 20 e aba que sai 10 mm para o lado, subindo `s` mm
  const aba = (s: number) => {
    const p: [number, number][] = [[0, 0], [20, 0], [20, 10], [30, 10 + s], [30, 40], [0, 40]];
    return k.deAneis([0, 20].map((y) => p.map(([x, z]) => [x, y, z] as V3)));
  };
  igual("rampa a 45°: nenhum balanço", conferir(aba(10), Z).balanco, 0);
  igual("rampa a 46°: nenhum balanço", conferir(aba(10 / Math.tan((46 * Math.PI) / 180)), Z).balanco, 0);
  igual("rampa a 48°: a face inteira", conferir(aba(10 / Math.tan((48 * Math.PI) / 180)), Z).balanco, (20 * 10) / Math.sin((48 * Math.PI) / 180), 1e-4);
  igual("teto plano: a face inteira", conferir(aba(0), Z).balanco, 200, 1e-4);
  igual("de cabeça para baixo: não há balanço", conferir(aba(0), { eixo: 2, sentido: -1 }).balanco, 0);
  igual("impressa ao longo de X: o lado do pé", conferir(aba(0), { eixo: 0, sentido: -1 }).balanco, 200, 1e-4);
  igual("impressa ao longo de Y: nenhum balanço", conferir(aba(0), { eixo: 1 }).balanco, 0);
  igual("teto da cavidade fechada conta", conferir(oca, Z).balanco, 900, 1e-4);
}

// ---------- STL ----------
{
  const peca = k.escopo((g) => g(k.unir([oca, g(k.cilindro([0, 0, 15], [7, 3, 60], 5))])).subtract(g(k.cilindro([-50, 3, 1], [50, -4, 2], 4.3))));
  const antes = conferir(peca, Z), buf = paraStl(peca), lida = lerStl(buf), depois = conferir(lida, Z);
  verdade("STL: 84 + 50 bytes por triângulo", buf.byteLength === 84 + 50 * antes.triangulos);
  verdade("STL: volta fechado, num pedaço e com os mesmos triângulos", depois.abertas === 0 && depois.pedacos === antes.pedacos && depois.triangulos === antes.triangulos, `${depois.abertas} abertas, ${depois.pedacos}, ${depois.triangulos}`);
  igual("STL: mesmo volume", depois.volume, antes.volume, 1e-6);
  igual("STL: mesmo balanço", depois.balanco, antes.balanco, 1e-6);
  verdade("STL: vértices soldados", lida.pos.length / 3 < lida.tri.length / 3, `${lida.pos.length / 3} vértices, ${lida.tri.length / 3} triângulos`);
  inteiro("STL relido volta a ser sólido", k.deMalha(lida), antes.volume, 1e-6);
  recusa("STL cortado no meio", () => lerStl(buf.slice(0, buf.byteLength - 7)), /STL binário/);
  recusa("arquivo vazio", () => lerStl(new ArrayBuffer(0)), /STL binário/);
}

// ---------- memória ----------
{
  const vivo = (m: M) => !(m as unknown as { isDeleted(): boolean }).isDeleted();
  let a!: M, b!: M, c!: M;
  const r = k.escopo((g) => { a = g(cubo([0, 0, 0], 5)); b = g(cubo([1, 0, 0], 5)); c = g(cubo([2, 0, 0], 5)); return { corpo: b, lista: 1, outro: c }; });
  verdade("escopo: libera o de dentro e mantém o devolvido", !vivo(a) && vivo(b) && vivo(c) && r.corpo === b);
  let d!: M;
  try { k.escopo((g) => { d = g(cubo([0, 0, 0], 5)); throw new Error("parou"); }); } catch { /* esperado */ }
  verdade("escopo: libera também quando dá erro", !vivo(d));
  const s = k.escopo((g) => g(k.semRestos(oca)));
  verdade("escopo: devolvido sozinho continua vivo", vivo(s) && vivo(oca));

  // cada volta sem liberar deixaria vários MB para trás; sem coletor de lixo no meio, a memória do wasm só fica igual se tudo saiu
  const memoria = () => heap!.buffer.byteLength / 1048576;
  const aneis = Array.from({ length: 40 }, (_, i) => regular(100, 30 + 5 * Math.sin(i / 3), i * 4));
  const volta = () => k.escopo((g) => {
    const m = g(k.deAneis(aneis)), f = g(m.subtract(g(k.unir([g(k.placa([0, 0, 40], [4, 90, 90], [0, 30, 0])), g(k.cilindro([0, 0, -9], [5, 5, 170], 6, 3))]))));
    const l = g(k.semRestos(f));
    k.interferencia(l, g(k.placa([0, 0, 90], [90, 90, 3]))); conferir(l, Z); paraStl(l);
  });
  for (let i = 0; i < 5; i++) volta();
  const antes = memoria();
  for (let i = 0; i < 40; i++) volta();
  verdade("40 voltas de ~8 mil triângulos não aumentam a memória do wasm", memoria() === antes, `${antes.toFixed(0)} → ${memoria().toFixed(0)} MB`);
  const t0 = performance.now(), grande = k.deAneis(Array.from({ length: 300 }, (_, i) => regular(200, 30 + Math.sin(i), i))), t1 = performance.now(), cg = conferir(lerStl(paraStl(grande)), Z);
  verdade("malha de 120 mil triângulos fecha", cg.abertas === 0 && cg.pedacos === 1, `anéis ${(t1 - t0).toFixed(0)} ms, STL e conferência ${(performance.now() - t1).toFixed(0)} ms`);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
