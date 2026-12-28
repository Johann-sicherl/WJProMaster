// Fuselagem com a junta desmontável da asa (docs/funcional/estrutura-aeronave.md §10.10), no STL relido: inteira e em
// partes, com a meia asa montada dos dois lados. `--caso=texto` roda só os casos com o texto no nome.
// Sem junta: as malhas são as mesmas de antes da E5d-2 (código de 048584f), pelo resumo guardado aqui (`--gravar` mostra o de agora).
import { malhaDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, formaDaFuselagem, type FormaAsa, type FormaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import { abrirMalha, conferir, lerStl, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { partesDaFuselagem } from "../src/aeronave/estrutura/partes";
import { planejarParte, planoComJunta, planoDaFuselagemComJunta, type PlanoDaParte, type GeralEstrutura } from "../src/aeronave/estrutura/plano";
import { ErroEstrutura, estruturaDaPartePadrao, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { contornoDaFuselagem } from "../src/aeronave/estrutura/secao";
import { asaPrincipal, partesDoModelo, type ParteAsa, type PontoDePartida } from "../src/aeronave/modelos";
import type { EstruturaDaParte } from "../src/aeronave/estrutura/tipos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";

let falhas = 0;
const verdade = (n: string, v: boolean, extra = "") => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${n}${extra ? ` (${extra})` : ""}`); };
const k = await abrirMalha(), GERAL: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
const fus = (t: PontoDePartida, envergadura = 1000) => partesDoModelo(t, { envergadura }).find((x) => x.tipo === "fuselagem" && !x.espelhar) as FeatureFuselagem;

// ---------- sem junta, nada muda ----------
{
  // triângulos, volume, área e caixa da fuselagem inteira e de cada parte cortada
  const ANTES: Record<string, number[][]> = {
    "convencional 1000": [[83712,103335.279,458670.133,-200,-59.999,-49.999,636.07,59.999,49.999],[28618,35173.371,128254.392,-200,-56.353,-46.961,21.017,56.353,46.961],[23960,46180.433,171798.904,9.017,-59.999,-49.999,230.035,59.999,49.999],[26360,30497.891,121453.167,218.035,-51.934,-43.279,439.052,51.934,43.279],[21630,11970.791,53188.128,427.052,-28.397,-23.664,636.07,28.397,23.664]],
    "cauda em T 1000, dois filetes": [[83852,199337.093,441563.011,-200,-59.999,-49.999,612.05,59.999,49.999],[27692,59952.774,123456.287,-200,-56.353,-46.96,15.012,56.353,46.96],[25720,80551.088,166333.366,3.013,-59.999,-49.999,218.025,59.999,49.999],[24618,54908.648,117246.638,206.025,-51.935,-43.279,421.038,51.935,43.279],[25118,23164.819,51444.345,409.038,-28.396,-23.664,612.05,28.396,23.664]],
    "convencional 600": [[51208,36687.886,162767.205,-120,-35.999,-29.999,381.64,35.999,29.999],[23056,19075.237,67074.885,-120,-35.925,-29.938,59.213,35.925,29.938],[21570,19003.449,73005.321,47.213,-35.999,-29.999,226.427,35.999,29.999],[15020,6585.244,29239.67,214.427,-22.213,-18.511,381.64,22.213,18.511]],
  };
  const casos: [string, FeatureFuselagem, Partial<GeralEstrutura>][] = [
    ["convencional 1000", fus("convencional"), {}],
    ["cauda em T 1000, dois filetes", fus("caudaT"), { paredes: 2 }],
    ["convencional 600", fus("convencional", 600), {}],
  ];
  for (const [nome, f, g0] of casos) k.escopo((g) => {
    const p = planejarParte({ ...GERAL, ...g0 }, estruturaDaPartePadrao("f"), formaDaFuselagem(f)), corpo = g(malhaDaFuselagem(k, p));
    const linha = (m: Parameters<typeof conferir>[0]) => { const c = conferir(m, { eixo: 0 }); return [c.triangulos, c.volume, c.area, ...c.min, ...c.max].map((v) => Number(v.toFixed(3))); };
    const agora = [linha(corpo), ...partesDaFuselagem(k, p, corpo).map((x) => linha(g(x.corpo!)))];
    if (process.argv.includes("--gravar")) console.log(`    ${JSON.stringify(nome)}: ${JSON.stringify(agora)},`);
    else verdade(`sem junta, igual a antes: ${nome}`, JSON.stringify(agora) === JSON.stringify(ANTES[nome]), `${agora.length} malhas, ${agora[0][0]} triângulos`);
  });
}

// ---------- com junta ----------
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

type P2 = [number, number];
const dentroDe = (l: P2[], z: number, y: number) => { let d = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && z < l[i][0] + ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1])) d = !d; return d; };

/** Volume entre `a` e `b` (X) contando pontos, com cada peça da junta escrita à mão: luva cônica, pé a 45°, reforço, furos, funil. */
function volumePorPontos(p: PlanoDaParte, a: number, b: number, dx: number, d: number): number {
  const f = p.forma as FormaFuselagem, { tubo: t, parafuso: q } = p.recebe!, l = t.luva / 2, h = l + t.boca, nx = Math.ceil((b - a) / dx);
  dx = (b - a) / nx;
  /** peça de raio `R` na boca `z0`, afinando 45° até `r`, varrida para −X e para fora: testa os pontos da reta a 45° */
  const peca = (x: number, y: number, z: number, [ex, ey]: readonly number[], z0: number, R: number, r: number) => {
    const w = z - z0, dy = y - ey, u = x - ex;
    if (w < 0 || Math.abs(dy) > R) return false;
    const c = Math.sqrt(R * R - dy * dy);
    // discos de raio R descidos de 0 a w; o cone, só na altura dele
    if (u <= c && u >= -c - w) return R === r || w <= 0 || u <= Math.max(0, topo(w, dy, R, r));
    return false;
  };
  // borda de cima: a casca liga o disco R da boca ao disco r do tubo e ao disco R já descido
  const topo = (w: number, dy: number, R: number, r: number) => { const e = Math.max(r, R - w); return Math.abs(dy) < e ? Math.sqrt(e * e - dy * dy) : 0; };
  let conta = 0;
  for (let i = 0; i < nx; i++) {
    const x = a + (i + 0.5) * dx, pele = contornoDaFuselagem(f, x, 0) as P2[], oco = contornoDaFuselagem(f, x, p.parede) as P2[], miolo = new Map<number, P2[]>(), ns = p.itens.filter((n) => n.tipo === "nervura");
    const Y = pele.map((v) => v[1]), Z = pele.map((v) => v[0]), [y1, z1] = [Math.max(...Y), Math.max(...Z)];
    for (let y = Math.min(...Y) + ((i * 0.618) % 1) * d; y < y1; y += d) for (let z = Math.min(...Z) + ((i * 0.7549) % 1) * d; z < z1; z += d) {
      const m = Math.abs(z), rt = Math.hypot(x - t.eixo[0], y - t.eixo[1]), rb = Math.hypot(x - q.eixo[0], y - q.eixo[1]);
      if (rt < t.furo / 2 + (m > t.dentro ? Math.max(0, t.boca - (m - t.dentro)) : 0) || rb < q.furo / 2 || (rb < q.passagem && m < q.apoio) || !dentroDe(pele, z, y)) continue;
      if (dentroDe(oco, z, y) && !peca(x, y, m, t.eixo, t.dentro, h, l) && !peca(x, y, m, q.eixo, q.apoio, q.disco, q.disco) && !ns.some((n) => {
        if (n.tipo !== "nervura" || Math.abs(x - n.em - n.sentido * z) / Math.SQRT2 >= n.espessura / 2) return false;
        const e = p.parede + (n.altura ?? 0);
        if (!miolo.has(e)) miolo.set(e, contornoDaFuselagem(f, x, e) as P2[]);
        return !dentroDe(miolo.get(e)!, z, y);
      })) continue;
      conta++;
    }
  }
  return conta * dx * d * d;
}

const conv = fus("convencional"), CONV = asaPrincipal(partesDoModelo("convencional", { envergadura: 1000 }))!;
const mover = <T extends { pose?: object }>(a: T, p: object): T => ({ ...a, pose: { ...a.pose, ...p } }) as T;
const asa = (l: number[][]): ParteAsa => ({ ...CONV, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...CONV.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const estreita = { ...conv, secoes: conv.secoes.map((s) => ({ ...s, largura: s.largura * 0.42 })) } as FeatureFuselagem;
const so = process.argv.find((x) => x.startsWith("--caso="))?.slice(7);
const COM: [string, ParteAsa, FeatureFuselagem, number, number, Partial<GeralEstrutura>][] = [
  ["convencional, Ø8", CONV, conv, 8, 60, {}],
  ["cauda em T, Ø8", asaPrincipal(partesDoModelo("caudaT", { envergadura: 1000 }))!, fus("caudaT"), 8, 60, {}],
  ["Ø12, asa alta", mover(CONV, { y: 35 }), conv, 12, 60, {}],
  ["asa rente ao alto", mover(CONV, { y: 43 }), conv, 8, 60, {}],
  ["diedro de 3°, dois filetes", asa([[0, 200, 0], [500, 120, 20, 500 * Math.tan(Math.PI / 60)]]), conv, 6, 40, { paredes: 2 }],
  ["flecha de 15° e torção", asa([[0, 200, 0], [500, 120, 134, 0, -3]]), conv, 6, 30, {}],
  ["folga 0", CONV, conv, 8, 60, { folga: 0 }],
  ["asa e fuselagem deslocadas", mover(CONV, { x: 37, y: 11 }), mover(conv, { x: 30, y: 8 }), 8, 60, {}],
  ["asa 120 mm adiante: o corte cairia na junta", mover(CONV, { x: -90 }), conv, 8, 60, {}],
  ["fuselagem estreita, Ø12: luva contínua", CONV, estreita, 12, 60, {}],
];
const montar = (a: ParteAsa, f: FeatureFuselagem, dia: number, ate: number, g0: Partial<GeralEstrutura>, linha: Partial<EstruturaDaParte> = {}) => {
  const G = { ...GERAL, ...g0 }, fa = formaDaAsa(a), ff = formaDaFuselagem(f), pa = planejarParte(G, estruturaDaPartePadrao("a"), fa), parede = G.paredes * G.filete, lf = { ...estruturaDaPartePadrao("f"), ...linha };
  const j = juntaDaAsa({ forma: fa, pose: a.pose!, inteira: true }, { forma: ff, pose: f.pose }, { tubo: { ...tuboPadrao(1, dia), ate }, filete: G.filete, folga: G.folga, paredeAsa: pa.parede, paredeFuselagem: parede });
  return { fa, pa: planoComJunta(pa, j), p0: planejarParte(G, lf, ff), p: planoDaFuselagemComJunta(G, lf, ff, j, f.pose) };
};
for (const [nome, a, f, dia, ate, g0] of COM) if (!so || nome.includes(so)) k.escopo((g) => {
  const { fa, pa, p0, p } = montar(a, f, dia, ate, g0), t = p.recebe!.tubo, q = p.recebe!.parafuso, m0 = g(malhaDaFuselagem(k, p0)), m = g(malhaDaFuselagem(k, p));
  const c0 = conferir(m0, { eixo: 0 }), malha = lerStl(paraStl(m)), c = conferir(malha, { eixo: 0 });
  console.log(`--- ${nome}: luva de ${t.dentro.toFixed(1)} para fora, boca ${t.boca.toFixed(2)}; balanço ${c0.balanco.toFixed(0)} → ${c.balanco.toFixed(0)} mm²; ${((c.volume - c0.volume) / 1000).toFixed(2)} cm³ a mais; cortes ${p0.cortes.map((x) => x.toFixed(0))} → ${p.cortes.map((x) => x.toFixed(0))}`);
  const r = trincas(malha);
  verdade("inteira: fechada, um pedaço, sem trinca", c.abertas === 0 && c.pedacos === 1 && !r.ruins.length, `${c.abertas}/${c.pedacos}, ${r.ruins.length} de ${r.vistos}${r.ruins.slice(0, 3).map((v) => ` [${v.map((x) => x.toFixed(2))}]`)}`);
  const xa = t.eixo[0] - 32, xb = q.eixo[0] + q.disco + 3, fatia = g(g(m.trimByPlane([1, 0, 0], xa)).trimByPlane([-1, 0, 0], -xb)).volume(), vp = volumePorPontos(p, xa, xb, 0.31, 0.23);
  verdade("volume da região da junta, até 1 %", Math.abs(fatia / vp - 1) < 0.01, `${fatia.toFixed(0)} contra ${vp.toFixed(0)} mm³, ${(100 * (fatia / vp - 1)).toFixed(2)} %`);
  // a meia asa no lugar, e a outra, espelho em Z = 0
  const [o, x, y] = ([[0, 0, 0], [1, 0, 0], [0, 1, 0]] as V3[]).map((v) => fa.naPeca(v)), mat = [x[0] - o[0], x[1] - o[1], 0, 0, y[0] - o[0], y[1] - o[1], 0, 0, 0, 0, 1, 0, o[0] + a.pose!.x - f.pose.x, o[1] + a.pose!.y - f.pose.y, 0, 1];
  const mais = g(g(malhaDaAsa(k, pa)).transform(mat as never)), asas = [mais, g(mais.mirror([0, 0, 1]))], livre = (v: M) => asas.every((w) => k.interferencia(w, v) === 0);
  verdade("interferência zero com as duas meias asas", livre(m) && k.interferencia(g(mais.translate([0, 0, -1])), m) > 1);
  const raio = dia / 2, reto = g(k.cilindro([...t.eixo, -90] as V3, [...t.eixo, 90] as V3, raio)), encosta = g(k.cilindro([...t.eixo, -90] as V3, [...t.eixo, 90] as V3, t.furo / 2 + 0.05));
  verdade("o tubo passa e encosta nas duas luvas", k.interferencia(reto, m) === 0 && k.interferencia(encosta, m) > 0.1);
  const ps = partesDaFuselagem(k, p, m).map((v) => v.corpo ? g(v.corpo) : (console.log(`     parte ${v.numero}: ${v.erro}`), null));
  const cs = ps.map((v) => { if (!v) return "erro"; const l = lerStl(paraStl(v)), w = conferir(l, { eixo: 0 }); return `${w.abertas}/${w.pedacos}/${trincas(l).ruins.length}${livre(v) ? "" : "/toca"}`; });
  verdade("partes: fechadas, um pedaço, sem trinca nem interferência com as asas", cs.length > 1 && cs.every((v) => v === "0/1/0"), cs.join(" "));
  // o que a junta soma e tira cai numa parte só, sem perder nada para o corte
  const junta = g(k.placa([(xa + xb) / 2, 0, 0], [xb - xa, 400, 400])), inteiras = ps.filter((v) => v && Math.abs(g(v.intersect(junta)).volume() - g(m.intersect(junta)).volume()) < 0.5).length;
  verdade("a junta fica inteira numa parte", inteiras === 1);
  if (nome.includes("corte cairia")) verdade("sem a junta, o corte cairia em cima dela", p0.cortes.some((v) => v > xa - 17 && v < xb + 17));
});
if (!so) {
  let texto = "";
  try { montar(CONV, conv, 8, 60, {}, { cortes: [{ id: 1, modo: "mm", valor: 210 }, { id: 2, modo: "mm", valor: 260 }, { id: 3, modo: "mm", valor: 450 }, { id: 4, modo: "mm", valor: 650 }] }); } catch (x) { texto = x instanceof ErroEstrutura ? x.message : `outro erro: ${x}`; }
  verdade("corte à mão em cima da junta é recusado, com as medidas que servem", /em cima da junta da asa\. Ponha o corte até [\d,]+ mm ou a partir de [\d,]+ mm/.test(texto), texto);
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
