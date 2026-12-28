// Malha da meia asa com a junta desmontável (docs/funcional/estrutura-aeronave.md §10.10, `asa.ts` e `junta.ts`).
// Com junta, no STL relido: pedaço único, sem aresta aberta nem trinca, volume contando pontos com a fuselagem em polígonos,
// folga medida na posição montada e ferragens nominais no lugar. `--caso=texto` roda só os casos com o texto no nome.
// Sem junta: as malhas são as mesmas de antes da E5d-1, pelo resumo guardado aqui (`--gravar` mostra a tabela de agora).
import { malhaDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, formaDaFuselagem, secaoDaAsa, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { peleDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { juntaDaAsa, type Junta } from "../src/aeronave/estrutura/junta";
import { abrirMalha, conferir, lerStl, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { partesDaAsa } from "../src/aeronave/estrutura/partes";
import { planejarParte, planoComJunta, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import type { Nervura } from "../src/aeronave/estrutura/posicoes";
import { ErroEstrutura, erroDaEstrutura, estruturaDaPartePadrao, estruturaNeutra, juntaPadrao, lerEstrutura, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { secaoInterna } from "../src/aeronave/estrutura/secao";
import type { EstruturaDaParte, FeatureEstrutura, JuntaEstrutura } from "../src/aeronave/estrutura/tipos";
import { asaPrincipal, partesDoModelo, type ParteAsa, type PontoDePartida } from "../src/aeronave/modelos";
import type { FeatureFuselagem, Pose } from "../src/aeronave/tipos";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
}
const k = await abrirMalha();
const GERAL: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
const modelo = (t: PontoDePartida, envergadura = 1000) => asaPrincipal(partesDoModelo(t, { envergadura }))!;
const CONV = modelo("convencional");
const asa = (l: number[][], x: Partial<ParteAsa> = {}): ParteAsa => ({ ...CONV, ...x, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...CONV.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });

// ---------- sem junta, nada muda ----------
{
  // triângulos, volume, área e caixa da meia asa inteira e de cada parte cortada
  const ANTES: Record<string, number[][]> = {
    "convencional, sem tubo": [[36526,89963.932,393980.742,-0.011,-8.508,0,200.017,15.892,500],[18926,44375.273,165775.311,-0.011,-8.508,0,200.017,15.892,178.667],[20166,36825.707,137356.631,6.657,-7.385,166.667,180.015,13.791,345.333],[13714,24052.189,105623,13.325,-6.262,333.333,160.012,11.69,500]],
    "convencional, Ø8 a 60 %": [[39270,93335.841,408871.111,-0.011,-8.508,0,200.017,15.892,500],[20584,46250.463,174080.429,-0.011,-8.508,0,200.017,15.892,178.667],[21798,38322.426,143966.325,6.657,-7.385,166.667,180.015,13.791,345.333],[13720,24052.19,105623,13.325,-6.262,333.333,160.012,11.69,500]],
    "convencional, Ø12 inteiro, dois filetes": [[41320,182639.752,416902.631,-0.011,-8.508,0,200.017,15.892,500],[20808,80783.694,173082.951,-0.011,-8.508,0,200.017,15.892,178.667],[22134,67253.404,145248.987,6.657,-7.385,166.667,180.015,13.791,345.333],[15872,49200.518,113932.376,13.325,-6.262,333.333,160.012,11.69,500]],
    "cauda em T, Ø8": [[40372,95588.131,418835.484,-0.011,-8.508,0,200.017,15.892,500],[20584,46250.463,174080.429,-0.011,-8.508,0,200.017,15.892,178.667],[21788,38700.58,145659.049,6.657,-7.385,166.667,180.015,13.791,345.333],[15352,25926.325,113919.092,13.325,-6.262,333.333,160.012,11.69,500]],
    "asa voadora, Ø6 a 40 %": [[39576,86495.822,378756.15,-0.142,-9.095,0,359.57,15.531,500],[20106,45162.702,170147.203,-0.142,-9.095,0,254.056,15.531,178.667],[22100,34753.241,130190.583,85.767,-7.409,166.667,307.219,13.001,345.333],[14324,21029.058,92291.904,171.675,-5.795,333.333,359.57,10.521,500]],
    "flecha, diedro e torção, Ø6 a 40 %": [[38620,189670.45,416694.41,-0.012,-9.35,0,220.018,68.214,500],[20476,90153.749,189315.571,-0.012,-9.35,0,220.018,22.033,178.667],[21604,73301.823,152147.074,26.656,-1.56,166.667,220.016,39.799,345.333],[14062,42004.746,91721.656,70.008,20.18,333.333,219.948,68.214,500]],
    "ponta arredondada, Ø8": [[42126,186405.932,409544.059,-0.011,-8.508,0,200.017,15.892,507.278],[20420,80189.208,169706.158,-0.011,-8.508,0,200.017,15.892,178.667],[21682,66658.505,141870.505,6.657,-7.385,166.667,180.015,13.791,345.333],[17184,54156.079,113306.45,13.325,-6.262,333.333,160.012,11.69,507.278]],
  };
  const casos: [string, ParteAsa, 1 | 2, [number, number][]][] = [
    ["convencional, sem tubo", CONV, 1, []],
    ["convencional, Ø8 a 60 %", CONV, 1, [[8, 60]]],
    ["convencional, Ø12 inteiro, dois filetes", CONV, 2, [[12, 100]]],
    ["cauda em T, Ø8", modelo("caudaT"), 1, [[8, 100]]],
    ["asa voadora, Ø6 a 40 %", modelo("asaVoadora"), 1, [[6, 40]]],
    ["flecha, diedro e torção, Ø6 a 40 %", asa([[0, 220, 0], [250, 180, 40, 10], [500, 90, 130, 60, -4]]), 2, [[6, 40]]],
    ["ponta arredondada, Ø8", { ...CONV, ponta: "arredondada" }, 2, [[8, 100]]],
  ];
  const linha = (m: Parameters<typeof conferir>[0]) => { const c = conferir(m, { eixo: 2 }); return [c.triangulos, c.volume, c.area, ...c.min, ...c.max].map((v) => Number(v.toFixed(3))); };
  for (const [nome, a, paredes, tubos] of casos) k.escopo((g) => {
    const p = planejarParte({ ...GERAL, paredes }, { ...estruturaDaPartePadrao("a1"), tubos: tubos.map(([d, ate], i) => ({ ...tuboPadrao(i + 1, d), ate })) }, formaDaAsa(a));
    const corpo = g(malhaDaAsa(k, p)), agora = [linha(corpo), ...partesDaAsa(k, p, corpo).map((x) => linha(g(x.corpo)))];
    if (process.argv.includes("--gravar")) console.log(`    ${JSON.stringify(nome)}: ${JSON.stringify(agora)},`);
    else verdade(`sem junta, igual a antes: ${nome}`, JSON.stringify(agora) === JSON.stringify(ANTES[nome]), `${agora.length} malhas, ${agora[0][0]} triângulos`);
  });
}

// ---------- leitura e conferência dos campos ----------
{
  const ler = (junta?: unknown) => { const f = { id: "e1", nome: "E", suprimida: false, tipo: "estrutura", aeronave: "g1", ...estruturaNeutra(), ...(junta === undefined ? {} : { junta }) } as FeatureEstrutura; lerEstrutura(f); return f; };
  const igual = (nome: string, a: unknown, b: unknown) => verdade(nome, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a));
  verdade("documento antigo continua sem junta", !("junta" in ler()));
  for (const x of [null, 3, "sim", []]) verdade(`junta ${JSON.stringify(x)} vira sem junta`, !("junta" in ler(x)));
  igual("junta vazia ganha a de fábrica", ler({}).junta, juntaPadrao());
  const boa = { tubo: { id: 1, diametro: 6, folga: 0.05, corda: 28, ate: 45 }, cordaDoParafuso: 60 };
  igual("junta boa volta igual", ler(structuredClone(boa)).junta, boa);
  igual("campo torto ganha o de fábrica, o resto fica", ler({ tubo: { diametro: 6, folga: "x" }, cordaDoParafuso: "y" }).junta, { tubo: { ...juntaPadrao().tubo, diametro: 6 } });
  const erro = (x: object) => erroDaEstrutura({ ...estruturaNeutra(), junta: { ...boa, ...x } }) ?? "";
  verdade("junta boa passa na conferência", erro({}) === "");
  verdade("diâmetro errado fica e é recusado", erro({ tubo: { ...boa.tubo, diametro: 0 } }).startsWith("Tubo da junta: o diâmetro"));
  verdade("parafuso fora da corda é recusado", erro({ cordaDoParafuso: 95 }).includes("5 a 90 %"));
}

// ---------- com junta ----------
type P2 = [number, number];
/** Porca ISO 4032 (entre faces, altura) e diâmetro do parafuso, escritos à mão. */
const PORCA: Record<string, [number, number, number]> = { M3: [5.5, 2.4, 3], "M2,5": [5, 2, 2.5], M2: [4, 1.6, 2] };

/** |Z| da pele da fuselagem por ponto local da asa: polígono da seção, sem `meiaLarguraEm`; uma tabela de 2 × 1 mm, interpolada. */
function tabelaDaFuselagem(f: FormaAsa, a: Pose, fus: FeatureFuselagem, caixa: [P2, P2]) {
  const pele = formaDaFuselagem(fus).pele, N = 360, passo = [2, 1], n = [0, 1].map((c) => Math.ceil((caixa[1][c] - caixa[0][c]) / passo[c]) + 2), w = new Float64Array(n[0] * n[1]);
  for (let i = 0; i < n[0]; i++) for (let l = 0; l < n[1]; l++) {
    const q = f.naPeca([caixa[0][0] + i * passo[0], caixa[0][1] + l * passo[1], 0]), x = q[0] + a.x - fus.pose.x, y = q[1] + a.y - fus.pose.y;
    let ant = pele.ponto(x, 0, "esquerda"), v = NaN;
    for (let s = 1; s <= N && Number.isNaN(v); s++) { const b = pele.ponto(x, s / N, "esquerda"); if ((ant[1] - y) * (b[1] - y) <= 0 && ant[1] !== b[1]) v = ant[2] + ((b[2] - ant[2]) * (y - ant[1])) / (b[1] - ant[1]); ant = b; }
    w[i * n[1] + l] = Math.abs(v);
  }
  return (x: number, y: number) => { const u = (x - caixa[0][0]) / passo[0], v = (y - caixa[0][1]) / passo[1], i = Math.floor(u), l = Math.floor(v), p = u - i, q = v - l, e = (a: number, b: number) => w[a * n[1] + b]; return (e(i, l) * (1 - p) + e(i + 1, l) * p) * (1 - q) + (e(i, l + 1) * (1 - p) + e(i + 1, l + 1) * p) * q; };
}
const emX = (l: P2[], x: number) => { let i = 1; while (i < l.length - 1 && l[i][0] < x) i++; const [a, b] = [l[i - 1], l[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); };
const subindo = (l: P2[]) => l.filter((p, i) => !i || l.slice(0, i).every((q) => q[0] < p[0]));

/** Volume entre `a` e `b` contando pontos, com a definição de cada pedaço escrita à mão. */
function volumePorPontos(p: PlanoDaParte, j: Junta, W: (x: number, y: number) => number, a: number, b: number, dz: number, dy: number): number {
  const f = p.forma as FormaAsa, t = p.parede, folga = p.folga, [px, py] = j.parafuso.eixo, [tx, ty] = j.tubo.eixo, [s, m, d] = PORCA[j.parafuso.medida], fim = j.tubo.ponta[2];
  const rc = s / Math.sqrt(3) + folga, apoio = j.parafuso.porca[2], ponta = j.parafuso.ponta[2], h = (rc * Math.sqrt(3)) / 2, nz = Math.ceil((b - a) / dz), dx = 0.37;
  dz = (b - a) / nz;
  let conta = 0;
  for (let i = 0; i < nz; i++) {
    const z = a + (i + 0.5) * dz, c = secaoDaAsa(f, z), E = subindo(c.ext), I = subindo(c.int), dentroDoOco = p.ocos.some(([u, v]) => z > u && z < v), o = dentroDoOco ? secaoInterna(c, t) : null;
    for (let x = c.ext[0][0] - 1 + ((i * 0.618034) % 1) * dx; x < c.ext.at(-1)![0]; x += dx) {
      if (x < E[0][0]) continue;
      const alto = emX(E, x), baixo = emX(I, x), temOco = o && x > o.ext[0][0] && x < o.ext.at(-1)![0] && !(p.itens as Nervura[]).some((n) => Math.abs(z - n.em - n.sentido * (x - n.x0)) / Math.SQRT2 < n.espessura / 2);
      const oa = temOco ? emX(o.ext, x) : 0, ob = temOco ? emX(o.int, x) : 0;
      for (let y = baixo + ((i * 0.7548777) % 1) * dy; y < alto; y += dy) {
        const w = z < j.lado.max + folga + 3 ? W(x, y) + folga : -1;
        if (z < w) continue;
        const rt = Math.hypot(x - tx, y - ty), rp = Math.hypot(x - px, y - py);
        if (rt < j.tubo.furo / 2 && z < fim) continue;
        if (rp < d / 2 + folga && z < ponta + folga) continue;
        if (z > apoio && z < apoio + m + folga && Math.abs(y - py) < h && Math.abs(x - px) * (Math.sqrt(3) / 2) + Math.abs(y - py) / 2 < h) continue;
        if (temOco && y > ob && y < oa && z > w + 2 && !(rt < j.tubo.luva / 2 && z < fim + t) && !(rp < rc + t && z < ponta + folga + t)) continue;
        conta++;
      }
    }
  }
  return conta * dx * dy * dz;
}

/** Triângulos com material dos dois lados, ou com ar dos dois lados, a 0,005 mm: trinca ou filme de espessura zero. */
function trincas({ pos, tri }: Malha): { vistos: number; ruins: V3[] } {
  const v = (i: number): V3 => [pos[3 * tri[i]], pos[3 * tri[i] + 1], pos[3 * tri[i] + 2]], casas = new Map<number, number[]>(), casa = (x: number, y: number) => (Math.floor(x) + 1000) * 10000 + Math.floor(y) + 1000;
  for (let t = 0; t < tri.length; t += 3) {
    const q = [v(t), v(t + 1), v(t + 2)], [x0, x1, y0, y1] = [0, 1].flatMap((c) => { const l = q.map((p) => p[c]); return [Math.floor(Math.min(...l)), Math.floor(Math.max(...l))]; });
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const c = casa(x, y), l = casas.get(c); if (l) l.push(t); else casas.set(c, [t]); }
  }
  const voltas = (p: V3) => {
    let n = 0;
    for (const t of casas.get(casa(p[0], p[1])) ?? []) {
      const [a, b, c] = [v(t), v(t + 1), v(t + 2)], A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (!A) continue;
      const u = ((b[0] - p[0]) * (c[1] - p[1]) - (b[1] - p[1]) * (c[0] - p[0])) / A, w = ((c[0] - p[0]) * (a[1] - p[1]) - (c[1] - p[1]) * (a[0] - p[0])) / A;
      if (u < 0 || w < 0 || u + w > 1 || u * a[2] + w * b[2] + (1 - u - w) * c[2] <= p[2]) continue;
      n += Math.sign(A);
    }
    return n;
  };
  let vistos = 0;
  const ruins: V3[] = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [v(t), v(t + 1), v(t + 2)], u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    // lasca: o meio dela fica perto demais das bordas para dizer de que lado há material
    const maior = Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])));
    if (l / maior < 0.06) continue;
    vistos++;
    const em = (s: number) => a.map((x, i) => 0.31 * x + 0.36 * b[i] + 0.33 * c[i] + (s * n[i]) / l) as V3;
    if (voltas(em(-0.005)) !== 1 || voltas(em(0.005)) !== 0) ruins.push(em(0));
  }
  return { vistos, ruins };
}

const FUS = (t: PontoDePartida) => partesDoModelo(t, { envergadura: 1000 }).find((x) => x.tipo === "fuselagem" && !x.espelhar) as FeatureFuselagem;
const mover = (a: ParteAsa, p: Partial<Pose>): ParteAsa => ({ ...a, pose: { ...a.pose!, ...p } });
const conv = FUS("convencional"), tubo = (diametro: number, ate: number): JuntaEstrutura => ({ tubo: { ...tuboPadrao(1, diametro), ate } });
const COM: [string, ParteAsa, FeatureFuselagem, JuntaEstrutura, 1 | 2 | 3][] = [
  ["convencional 1000, Ø8 a 60 %", CONV, conv, tubo(8, 60), 1],
  ["convencional 1000, Ø12 inteiro", CONV, conv, tubo(12, 100), 1],
  ["cauda em T 1000", modelo("caudaT"), FUS("caudaT"), tubo(8, 60), 1],
  ["asa alta (+35)", mover(CONV, { y: 35 }), conv, tubo(8, 60), 1],
  ["asa rente ao alto da fuselagem (+43)", mover(CONV, { y: 43 }), conv, tubo(8, 60), 1],
  ["asa baixa (−40)", mover(CONV, { y: -40 }), conv, tubo(8, 60), 1],
  ["diedro de 3°, dois filetes", asa([[0, 200, 0], [500, 120, 20, 500 * Math.tan(Math.PI / 60)]]), conv, tubo(6, 40), 2],
  ["incidência de +4°", { ...CONV, incidencia: 4 }, conv, tubo(8, 60), 1],
  ["flecha de 15° e torção de −3°", asa([[0, 200, 0], [500, 120, 134, 0, -3]]), conv, tubo(6, 30), 1],
];
const planoDe = (a: ParteAsa, fus: FeatureFuselagem, j: JuntaEstrutura, paredes: 1 | 2 | 3, linha: Partial<EstruturaDaParte> = {}) => {
  const p = planejarParte({ ...GERAL, paredes }, { ...estruturaDaPartePadrao("a1"), ...linha }, formaDaAsa(a));
  return planoComJunta(p, juntaDaAsa({ forma: p.forma as FormaAsa, pose: a.pose!, inteira: !!a.inteira }, { forma: formaDaFuselagem(fus), pose: fus.pose }, { ...j, filete: GERAL.filete, folga: GERAL.folga, paredeAsa: p.parede, paredeFuselagem: 0.45 }));
};
const so = process.argv.find((x) => x.startsWith("--caso="))?.slice(7);
for (const [nome, a, fus, campos, paredes] of COM) if (!so || nome.includes(so)) k.escopo((g) => {
  const t0 = performance.now(), p = planoDe(a, fus, campos, paredes), j = p.junta!, f = p.forma as FormaAsa, corpo = g(malhaDaAsa(k, p)), malha = lerStl(paraStl(corpo)), c = conferir(malha, { eixo: 2 }), ms = performance.now() - t0;
  console.log(`--- ${nome}: ${Math.round(ms)} ms, ${c.triangulos} triângulos, ${(c.volume / 1000).toFixed(2)} cm³, ${j.parafuso.medida} × ${j.parafuso.comprimento}, balanço ${((100 * c.balanco) / c.area).toFixed(2)} %`);
  verdade("STL fechado e num pedaço só", c.abertas === 0 && c.pedacos === 1, `abertas ${c.abertas}, pedaços ${c.pedacos}`);
  const r = trincas(malha);
  verdade("sem trinca nem filme de espessura zero", r.vistos > 5000 && !r.ruins.length, `${r.ruins.length} de ${r.vistos}${r.ruins.slice(0, 4).map((q) => ` [${q.map((x) => x.toFixed(2))}]`)}`);
  verdade("começa no lado da fuselagem mais a folga", Math.abs(c.min[2] - j.lado.min - p.folga) < 0.02 && Math.abs(c.max[2] - f.ate) < 1e-3, `${c.min[2].toFixed(3)} contra ${(j.lado.min + p.folga).toFixed(3)}`);
  // volume: a região da junta sozinha, para o resto da asa não esconder o erro
  const zc = j.parafuso.ponta[2] + 8, W = tabelaDaFuselagem(f, a.pose!, fus, [[c.min[0] - 12, c.min[1] - 4], [c.max[0] + 12, c.max[1] + 4]]);
  const perto = g(corpo.trimByPlane([0, 0, -1], -zc)).volume(), vp = volumePorPontos(p, j, W, j.lado.min, zc, 0.15, 0.13), vl = volumePorPontos(p, j, W, zc, f.ate, 0.9, 0.3), longe = c.volume - perto;
  verdade("volume da região da junta, até 0,5 %", Math.abs(perto / vp - 1) < 0.005, `${perto.toFixed(1)} contra ${vp.toFixed(1)} mm³, ${(100 * (perto / vp - 1)).toFixed(3)} %`);
  verdade("volume do resto, até 0,5 %", Math.abs(longe / vl - 1) < 0.005, `${(100 * (longe / vl - 1)).toFixed(3)} %`);
  // no lugar, contra a fuselagem cheia: encosta só quando a folga acaba
  const [o, x, y] = ([[0, 0, 0], [1, 0, 0], [0, 1, 0]] as V3[]).map((q) => f.naPeca(q)), mat = [x[0] - o[0], x[1] - o[1], 0, 0, y[0] - o[0], y[1] - o[1], 0, 0, 0, 0, 1, 0, o[0] + a.pose!.x - fus.pose.x, o[1] + a.pose!.y - fus.pose.y, 0, 1];
  const casco = g(peleDaFuselagem(k, formaDaFuselagem(fus))), posta = g(corpo.transform(mat as never)), avanca = (dz: number) => k.interferencia(g(posta.translate([0, 0, -dz])), casco), [i0, i1, i2] = [avanca(0), avanca(p.folga - 0.03), avanca(p.folga + 0.05)];
  verdade("não toca na fuselagem, e a folga é a pedida", i0 === 0 && i1 < 0.5 && i2 > 20, `${i0.toFixed(3)}; a 0,03 de acabar ${i1.toFixed(3)}; 0,05 além ${i2.toFixed(1)} mm³`);
  // ferragens de medida nominal
  const [s, m] = PORCA[j.parafuso.medida], d = PORCA[j.parafuso.medida][2], e = j.parafuso.eixo, em = (z: number): V3 => [...e, z];
  const porca = (giro: number, z: number): M => g(g(g(k.wasm.Manifold.cylinder(m, s / Math.sqrt(3), s / Math.sqrt(3), 6)).rotate([0, 0, giro])).translate(em(j.parafuso.porca[2] + z)));
  const livre = (q: M) => k.interferencia(corpo, q);
  verdade("tubo, parafuso e porca entram", livre(g(k.cilindro([...j.tubo.eixo, 0], j.tubo.ponta.map((v, i) => (i < 2 ? j.tubo.eixo[i] : v)) as V3, campos.tubo.diametro / 2))) === 0 && livre(g(k.cilindro(em(j.parafuso.cabeca[2]), em(j.parafuso.ponta[2]), d / 2))) === 0 && livre(porca(0, 0.001)) === 0);
  verdade("a porca não gira nem sai para os lados da envergadura", livre(porca(30, 0)) > 0.5 && livre(porca(0, -0.3)) > 1 && livre(porca(0, p.folga + 0.3)) > 1);
  const partes = partesDaAsa(k, p, corpo).map((q) => conferir(lerStl(paraStl(g(q.corpo))), { eixo: 2 }));
  verdade("cada parte cortada: fechada, um pedaço", partes.length > 1 && partes.every((q) => q.abertas === 0 && q.pedacos === 1), partes.map((q) => `${q.abertas}/${q.pedacos}`).join(" "));
  if (so) console.log(`total ${Math.round(performance.now() - t0)} ms`);
});
if (!so) {
  console.log("--- plano com a junta");
  const com = (linha: Partial<EstruturaDaParte>) => planoDe(CONV, conv, tubo(8, 60), 1, linha), corte = (valor: number) => ({ cortes: [{ id: 1, modo: "mm" as const, valor }, { id: 2, modo: "mm" as const, valor: 275 }] });
  const recusa = (nome: string, linha: Partial<EstruturaDaParte>, trecho: string) => { try { com(linha); verdade(nome, false, "não recusou"); } catch (x) { verdade(nome, x instanceof ErroEstrutura && x.message.includes(trecho), (x as Error).message); } };
  recusa("tubo próprio da asa", { tubos: [tuboPadrao(1, 6)] }, "o tubo da asa é o da junta");
  recusa("semimonocoque", { tipoEstrutura: "semimonocoque" }, "só vale para asa em casca");
  recusa("corte em cima da junta", corte(60), "cai em cima da junta");
  // o limite dito no texto serve, e 0,1 mm a menos não
  let texto = "";
  try { com(corte(60)); } catch (x) { texto = (x as Error).message; }
  const limite = Number(/a ([\d,]+) mm ou mais/.exec(texto)?.[1].replace(",", "."));
  recusa("0,1 mm antes do limite", corte(limite - 0.1), "cai em cima da junta");
  const p = com(corte(limite + 0.01)), j = p.junta!, partes = k.escopo((g) => partesDaAsa(k, p).map((q) => conferir(lerStl(paraStl(g(q.corpo))), { eixo: 2 })));
  verdade("corte no limite: partes fechadas, um pedaço cada", partes.length === 3 && partes.every((q) => q.abertas === 0 && q.pedacos === 1), `corte a ${limite} mm`);
  // pausa: do ponto mais baixo da peça ao fim da cavidade
  const pausa = j.parafuso.porca[2] + PORCA[j.parafuso.medida][1] + p.folga - partes[0].min[2], aviso = p.avisos.find((x) => x.startsWith("Pause"))!;
  verdade("aviso da pausa com a altura da peça impressa", Math.abs(Number(/a ([\d,]+) mm da mesa/.exec(aviso)?.[1].replace(",", ".")) - pausa) < 0.02, aviso);
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
