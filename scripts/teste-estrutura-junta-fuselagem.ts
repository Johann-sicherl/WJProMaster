// Fuselagem com a junta desmontável da asa (docs/funcional/estrutura-aeronave.md §10.11), no STL relido: inteira e em
// partes, com a meia asa montada dos dois lados. Cada caso roda num processo; `--caso=texto` roda só, neste, os com o texto no nome.
// Sem junta: as malhas são as mesmas de antes da E5d-2 (código de 048584f), pelo resumo guardado aqui (`--gravar` mostra o de agora).
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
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

const so = process.argv.find((x) => x.startsWith("--caso="))?.slice(7);
let falhas = 0;
const verdade = (n: string, v: boolean, extra = "") => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${n}${extra ? ` (${extra})` : ""}`); };
const k = await abrirMalha(), GERAL: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
const fus = (t: PontoDePartida, envergadura = 1000) => partesDoModelo(t, { envergadura }).find((x) => x.tipo === "fuselagem" && !x.espelhar) as FeatureFuselagem;

// ---------- sem junta, nada muda ----------
function semJunta() {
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
/** Triângulos com material dos dois lados, ou com ar dos dois lados, a 0,005 mm: trinca ou filme de espessura zero. Lasca e triângulo que o STL fechou num ponto ficam de fora. */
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
    if (!(l >= 0.06 * maior && l > 0)) continue;
    vistos++;
    const em = (s: number) => a.map((x, i) => 0.31 * x + 0.36 * b[i] + 0.33 * c[i] + (s * n[i]) / l) as V3;
    if (voltas(em(-0.005)) !== 1 || voltas(em(0.005)) !== 0) ruins.push(em(0));
  }
  return { vistos, ruins };
}

type P2 = [number, number];
/** Onde a reta (y, sem fim em z) cruza o contorno, em ordem: dentro entre o 1º e o 2º, o 3º e o 4º… */
const cruza = (l: P2[], y: number) => { const c: number[] = []; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y) c.push(l[i][0] + ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1])); return c.sort((a, b) => a - b); };
const dentroDe = (c: number[], z: number) => c.filter((v) => v <= z).length % 2 === 1;
/** (u, v) a até `r` do trecho que desce de 0 a `c` */
const capsula = (u: number, v: number, c: number, r: number) => Math.hypot(v, u > 0 ? u : u < -c ? u + c : 0) <= r;

/**
 * A peça que a junta soma, escrita à mão, no ponto a (u, v) do eixo e `w` para fora da boca: raio `r`, que cresce 45° até a
 * boca; o pé desce 1 mm por mm; o vão tem `e` de parede, com a quina a 45° e a nervura do meio.
 */
function naPeca(u: number, v: number, w: number, r: number, boca: number, e: number | null): boolean {
  if (w < 0 || !capsula(u, v, w < boca ? 2 * w : boca + w, Math.max(r, r + boca - w))) return false;
  if (e === null || w < boca || Math.hypot(u, v) <= r || Math.abs(v) <= e / 2) return true;
  return (u < 0 && Math.abs(v) <= r * Math.SQRT1_2 && Math.abs(u) + Math.abs(v) <= r * Math.SQRT2) || !capsula(u, v, boca + w - e * (Math.SQRT2 - 1), r - e);
}

/** Volume entre `a` e `b` (X) por colunas ao longo de Z: em cada uma, o comprimento de material pelas contas daqui. */
function volumePorColunas(p: PlanoDaParte, a: number, b: number, passo = 0.25): number {
  const f = p.forma as FormaFuselagem, { tubo: t, parafuso: q } = p.recebe!, nx = Math.ceil((b - a) / passo), dx = (b - a) / nx, dy = 0.8 * passo;
  const ns = p.itens.flatMap((n) => (n.tipo === "nervura" ? [n] : [])), e = p.parede;
  let soma = 0;
  for (let i = 0; i < nx; i++) {
    const x = a + (i + 0.5) * dx, pele = contornoDaFuselagem(f, x, 0) as P2[], oco = contornoDaFuselagem(f, x, e) as P2[], Y = pele.map((v) => v[1]), y1 = Math.max(...Y);
    const alturas = [...new Set(ns.map((n) => n.altura))], miolos = alturas.map((h) => (h === undefined ? [] : (contornoDaFuselagem(f, x, e + h) as P2[])));
    for (let y = Math.min(...Y) + ((i * 0.618) % 1) * dy; y < y1; y += dy) {
      const ut = x - t.eixo[0], vt = y - t.eixo[1], ub = x - q.eixo[0], vb = y - q.eixo[1], rt = Math.hypot(ut, vt), rb = Math.hypot(ub, vb);
      if (rt < t.furo / 2 || rb < q.furo / 2) continue;
      const cp = cruza(pele, y), co = cruza(oco, y), cm = miolos.map((m) => cruza(m, y)), funil = t.dentro + t.boca - (rt - t.furo / 2), fora = cp[cp.length - 1];
      const pecas = (m: number) => naPeca(ut, vt, m - t.dentro, t.luva / 2, t.boca, e) || naPeca(ub, vb, m - q.apoio, q.disco, 0, null);
      const cheio = (z: number) => {
        const m = Math.abs(z);
        if (!dentroDe(cp, z) || (rb < q.passagem && m < q.apoio) || (m > t.dentro && m < funil)) return false;
        return !dentroDe(co, z) || pecas(m) || ns.some((n) => Math.abs(x - n.em - n.sentido * z) < (n.espessura * Math.SQRT2) / 2 && !dentroDe(cm[alturas.indexOf(n.altura)], z));
      };
      // onde o material pode mudar
      const l = [...cp, ...co, ...cm.flat(), ...ns.flatMap((n) => [-1, 1].map((s) => n.sentido * (x - n.em + (s * n.espessura * Math.SQRT2) / 2))), ...[q.apoio, t.dentro, funil].flatMap((v) => [-v, v])];
      if (Math.abs(vt) < t.luva / 2 + t.boca || Math.abs(vb) < q.disco) {
        const z0 = Math.min(t.dentro, q.apoio), n = Math.ceil((fora - z0) / 0.1);
        for (let j = 0; j < n; j++) {
          let [de, ate] = [z0 + (j * (fora - z0)) / n, z0 + ((j + 1) * (fora - z0)) / n];
          const era = pecas(de);
          if (era === pecas(ate)) continue;
          for (let c = 0; c < 12; c++) { const m = (de + ate) / 2; if (pecas(m) === era) de = m; else ate = m; }
          l.push(-de, de);
        }
      }
      l.sort((u, v) => u - v);
      for (let j = 1; j < l.length; j++) if (l[j] > l[j - 1] && cheio((l[j] + l[j - 1]) / 2)) soma += l[j] - l[j - 1];
    }
  }
  return soma * dx * dy;
}

/** Impressão em pé, camadas de 0,1 mm entre `a` e `b` (X): área (mm²) que fica a mais de 1,5 mm do material da camada de baixo; `so`: a que não existe em `antes`. */
function semApoio(m: M, antes: M, a: number, b: number): { so: number; onde: number; antes: number } {
  return k.escopo((g) => {
    const [r, r0] = [m, antes].map((v) => g(g(g(v.trimByPlane([1, 0, 0], a - 1)).trimByPlane([-1, 0, 0], -b - 1)).rotate([0, -90, 0])));
    let [baixo, baixo0] = [r, r0].map((v) => g(v.slice(a))), so = 0, onde = 0, era = 0;
    for (let x = a + 0.1; x < b; x += 0.1) {
      const c = g(r.slice(x)), c0 = g(r0.slice(x)), [e, e0] = [[c, baixo], [c0, baixo0]].map(([v, w]) => g(v.subtract(g(w.offset(1.5, "Round", 2, 16))))), n = g(e.subtract(g(e0.offset(0.05, "Round", 2, 16)))).area();
      if (n > so) { so = n; onde = x; }
      era = Math.max(era, e0.area());
      [baixo, baixo0] = [c, c0];
    }
    return { so, onde, antes: era };
  });
}

const conv = fus("convencional"), CONV = asaPrincipal(partesDoModelo("convencional", { envergadura: 1000 }))!;
const mover = <T extends { pose?: object }>(a: T, p: object): T => ({ ...a, pose: { ...a.pose, ...p } }) as T;
const asa = (l: number[][]): ParteAsa => ({ ...CONV, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...CONV.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const estreita = { ...conv, secoes: conv.secoes.map((s) => ({ ...s, largura: s.largura * 0.42 })) } as FeatureFuselagem;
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
  ["fuselagem estreita, Ø12: luva curta", CONV, estreita, 12, 60, {}],
];
/** Volume somado (cm³) e balanço (mm²) com a luva atravessada de lado a lado, medidos no código de c7f61d9. */
const ANTIGA: Record<string, [number, number]> = {
  "convencional, Ø8": [1.237, 1625], "cauda em T, Ø8": [1.244, 1631], "Ø12, asa alta": [1.489, 1941], "asa rente ao alto": [1.003, 1304], "diedro de 3°, dois filetes": [0.978, 1292],
  "flecha de 15° e torção": [0.987, 1332], "folga 0": [1.248, 1623], "asa e fuselagem deslocadas": [1.243, 1628], "asa 120 mm adiante: o corte cairia na junta": [1.105, 1480], "fuselagem estreita, Ø12: luva curta": [0.624, 942],
};
const montar = (a: ParteAsa, f: FeatureFuselagem, dia: number, ate: number, g0: Partial<GeralEstrutura>, linha: Partial<EstruturaDaParte> = {}) => {
  const G = { ...GERAL, ...g0 }, fa = formaDaAsa(a), ff = formaDaFuselagem(f), pa = planejarParte(G, estruturaDaPartePadrao("a"), fa), parede = G.paredes * G.filete, lf = { ...estruturaDaPartePadrao("f"), ...linha };
  const j = juntaDaAsa({ forma: fa, pose: a.pose!, inteira: true }, { forma: ff, pose: f.pose }, { tubo: { ...tuboPadrao(1, dia), ate }, filete: G.filete, folga: G.folga, paredeAsa: pa.parede, paredeFuselagem: parede });
  return { fa, j, pa: planoComJunta(pa, j), p0: planejarParte(G, lf, ff), p: planoDaFuselagemComJunta(G, lf, ff, j, f.pose) };
};
const cm3 = (v: number) => (v / 1000).toFixed(2);

/** Quanto das partes cortadas guarda, inteiro, o que há entre `a` e `b` (X). */
const guardam = (m: M, ps: (M | null)[], a: number, b: number) => k.escopo((g) => {
  const faixa = g(k.placa([(a + b) / 2, 0, 0], [b - a, 400, 400])), todo = g(m.intersect(faixa)).volume();
  return ps.filter((v) => v && Math.abs(g(v.intersect(faixa)).volume() - todo) < 0.01).length;
});
/** O trecho de X em que `m` difere de `m0` em mais de 0,01 mm² de seção: o que a junta soma e tira, medido na malha. A caixa da diferença não serve: pega lasca de volume zero. */
const trechoDaJunta = (m: M, m0: M): [number, number] => k.escopo((g) => {
  const cs = [g(m.subtract(m0)), g(m0.subtract(m))].map((v) => g(v.rotate([0, -90, 0]))), caixas = cs.map((v) => v.boundingBox()), xs: number[] = [];
  for (let x = Math.min(...caixas.map((c) => c.min[2])); x < Math.max(...caixas.map((c) => c.max[2])); x += 0.1) if (cs.some((v) => g(v.slice(x)).area() > 0.01)) xs.push(x);
  return [xs[0] - 0.1, xs[xs.length - 1] + 0.1];
});

function umCaso([nome, a, f, dia, ate, g0]: (typeof COM)[number]) {
  k.escopo((g) => {
    const { fa, j, pa, p0, p } = montar(a, f, dia, ate, g0), t = p.recebe!.tubo, q = p.recebe!.parafuso, m0 = g(malhaDaFuselagem(k, p0)), m = g(malhaDaFuselagem(k, p));
    const c0 = conferir(m0, { eixo: 0 }), malha = lerStl(paraStl(m)), c = conferir(malha, { eixo: 0 }), [xa, xb] = trechoDaJunta(m, m0);
    console.log(`--- ${nome}: luva de ${t.dentro.toFixed(1)} para fora, boca ${t.boca.toFixed(2)}, junta em ${xa.toFixed(1)} a ${xb.toFixed(1)}; balanço ${c0.balanco.toFixed(0)} → ${c.balanco.toFixed(0)} mm²; ${cm3(c.volume - c0.volume)} cm³ a mais; cortes ${p0.cortes.map((x) => x.toFixed(0))} → ${p.cortes.map((x) => x.toFixed(0))}`);
    const r = trincas(malha);
    verdade("inteira: fechada, um pedaço, sem trinca", c.abertas === 0 && c.pedacos === 1 && !r.ruins.length, `${c.abertas}/${c.pedacos}, ${r.ruins.length} de ${r.vistos}${r.ruins.slice(0, 3).map((v) => ` [${v.map((x) => x.toFixed(2))}]`)}`);
    const va = xa - 2, vb = xb + 2, fatia = g(g(m.trimByPlane([1, 0, 0], va)).trimByPlane([-1, 0, 0], -vb)).volume(), vc = volumePorColunas(p, va, vb);
    verdade("volume da região da junta, até 0,15 %", Math.abs(fatia / vc - 1) < 0.0015, `${fatia.toFixed(0)} contra ${vc.toFixed(0)} mm³, ${(100 * (fatia / vc - 1)).toFixed(2)} %`);
    // luva antiga, atravessada de lado a lado (c7f61d9), nos mesmos casos: cm³ e mm² de balanço
    const [vAntes, bAntes] = ANTIGA[nome], extra = (c.volume - c0.volume) / 1000;
    verdade("pesa até 1,3 vez a luva atravessada, com menos balanço", extra <= 1.3 * vAntes && c.balanco < bAntes, `${extra.toFixed(2)} contra ${vAntes} cm³, ${(extra / vAntes).toFixed(2)} vez; ${c.balanco.toFixed(0)} contra ${bAntes} mm²`);
    const ar = semApoio(m, m0, xa - 1, xb + 1);
    verdade("camada a camada, a junta não começa nada no ar", ar.so < 0.01, `${ar.so.toFixed(3)} mm² em ${ar.onde.toFixed(1)}; as nervuras sozinhas, ${ar.antes.toFixed(3)}`);
    // a meia asa no lugar, e a outra, espelho em Z = 0
    const [o, x, y] = ([[0, 0, 0], [1, 0, 0], [0, 1, 0]] as V3[]).map((v) => fa.naPeca(v)), mat = [x[0] - o[0], x[1] - o[1], 0, 0, y[0] - o[0], y[1] - o[1], 0, 0, 0, 0, 1, 0, o[0] + a.pose!.x - f.pose.x, o[1] + a.pose!.y - f.pose.y, 0, 1];
    const mais = g(g(malhaDaAsa(k, pa)).transform(mat as never)), asas = [mais, g(mais.mirror([0, 0, 1]))], livre = (v: M) => asas.every((w) => k.interferencia(w, v) === 0);
    verdade("interferência zero com as duas meias asas", livre(m) && k.interferencia(g(mais.translate([0, 0, -1])), m) > 1);
    // tubo e parafuso nas posições da junta, que está na aeronave: passam na fuselagem e nas asas montadas, e encostam nas duas
    const na = ([X, Y]: readonly number[]): P2 => [X - f.pose.x, Y - f.pose.y], cil = (e: P2, de: number, para: number, raio: number) => g(k.cilindro([...e, de], [...e, para], raio)), fim = j.tubo.ponta[2] - 0.5;
    const et = na(j.tubo.ponta), eb = na(j.parafuso.cabeca), z = Math.abs(j.parafuso.cabeca[2]), dk = j.parafuso.diametroDaCabeca / 2, folgado = (v: M, w: M) => k.interferencia(v, w) < 1e-6;
    const tubo = cil(et, -fim, fim, dia / 2), grosso = cil(et, -fim, fim, t.furo / 2 + 0.05), meio = g(k.placa([0, 0, -200], [2000, 400, 400]));
    verdade("o tubo passa de ponta a ponta e encosta nas luvas e nas asas", [m, ...asas].every((v) => folgado(tubo, v) && k.interferencia(grosso, v) > 0.1) && [g(grosso.intersect(meio)), g(grosso.subtract(meio))].every((v) => k.interferencia(v, m) > 0.1));
    verdade("o parafuso passa e a cabeça assenta no reforço, dos dois lados", [1, -1].every((s) => {
      const corpo = cil(eb, s * z, s * Math.abs(j.parafuso.ponta[2]), j.parafuso.furo / 2 - 0.05), cabeca = cil(eb, 0, s * (z - 0.01), dk), disco = dk + p.parede - 0.02, apoio = cil(eb, s * z, s * (z + 0.5), disco);
      return [m, ...asas].every((v) => folgado(corpo, v)) && folgado(cabeca, m) && k.interferencia(apoio, m) > 0.99 * 0.5 * Math.PI * (disco ** 2 - (q.furo / 2) ** 2);
    }));
    const ps = partesDaFuselagem(k, p, m).map((v) => v.corpo ? g(v.corpo) : (console.log(`     parte ${v.numero}: ${v.erro}`), null));
    const cs = ps.map((v) => { if (!v) return "erro"; const l = lerStl(paraStl(v)), w = conferir(l, { eixo: 0 }); return `${w.abertas}/${w.pedacos}/${trincas(l).ruins.length}${livre(v) ? "" : "/toca"}`; });
    verdade("partes: fechadas, um pedaço, sem trinca nem interferência com as asas", cs.length > 1 && cs.every((v) => v === "0/1/0"), cs.join(" "));
    verdade("a junta fica inteira numa parte, sem perder nada para o corte", guardam(m, ps, xa, xb) === 1);
    if (nome.includes("cairia")) verdade("sem a junta, o corte cairia em cima dela; com ela, ele desvia", p0.cortes.some((v) => v > xa - 17 && v < xb + 17) && p.cortes.every((v) => v <= xa - 17 || v >= xb + 17));
  });
}

/** Nervuras altas e juntas atravessam o caminho da cabeça e da chave, e a junta as recorta. */
function caminhoDaCabeca() {
  const { j, p, p0 } = montar(CONV, conv, 8, 60, {}, { passo: 20, altura: 12 }), b = j.parafuso, z = Math.abs(b.cabeca[2]) - 0.01;
  k.escopo((g) => {
    const cabeca = g(k.cilindro([b.cabeca[0], b.cabeca[1], -z], [b.cabeca[0], b.cabeca[1], z], b.diametroDaCabeca / 2 + 0.15));
    const [antes, depois] = [p0, p].map((v) => k.interferencia(cabeca, g(malhaDaFuselagem(k, v))));
    verdade("caminho da cabeça: as nervuras o atravessam, e a junta as recorta", antes > 1 && depois < 1e-6, `${antes.toFixed(1)} → ${depois.toFixed(3)} mm³`);
  });
}

/** Corte à mão: em cima da junta é recusado, e as duas medidas que o texto dá servem de verdade. */
function corteAMao() {
  const com = (l: number[]) => montar(CONV, conv, 8, 60, {}, { cortes: l.map((valor, i) => ({ id: i + 1, modo: "mm", valor })) });
  const recusa = (l: number[]) => { try { com(l); return ""; } catch (x) { return x instanceof ErroEstrutura ? x.message : `outro erro: ${x}`; } }, texto = recusa([210, 260, 450, 650]);
  const ns = /em cima da junta da asa\. Ponha o corte até ([\d,]+) mm ou a partir de ([\d,]+) mm/.exec(texto)?.slice(1).map((v) => Number(v.replace(",", "."))) ?? [];
  verdade("corte à mão em cima da junta é recusado, com as medidas que servem", ns.length === 2, texto);
  if (ns.length < 2) return;
  const [ate, desde] = [Math.floor(ns[0] * 10) / 10, Math.ceil(ns[1] * 10) / 10];
  verdade("1 mm para dentro das medidas, ainda recusa", [[ate + 1, 440, 640], [200, desde - 1, 500, 650]].every((l) => /em cima da junta/.test(recusa(l))));
  for (const [nome, l] of [["antes", [ate, 440, 640]], ["depois", [200, desde, 500, 650]]] as [string, number[]][]) k.escopo((g) => {
    const { p, p0 } = com(l), m = g(malhaDaFuselagem(k, p)), ps = partesDaFuselagem(k, p, m).map((v) => (v.corpo ? g(v.corpo) : null)), [xa, xb] = trechoDaJunta(m, g(malhaDaFuselagem(k, p0)));
    verdade(`corte à mão na medida dita, ${nome}: a junta fica inteira numa parte`, ps.every(Boolean) && guardam(m, ps, xa, xb) === 1, `${l}`);
  });
}

const TRABALHOS: [string, () => void][] = [["sem junta", semJunta], ["corte à mão", corteAMao], ["caminho da cabeça", caminhoDaCabeca], ...COM.map((c): [string, () => void] => [c[0], () => umCaso(c)])];
if (so || process.argv.includes("--gravar")) for (const [n, f] of TRABALHOS) { if (n.includes(so ?? "sem junta")) f(); }
else {
  const fila = [...TRABALHOS];
  const roda = async () => {
    for (let t = fila.shift(); t; t = fila.shift()) {
      const [nome] = t, r = await new Promise<{ codigo: number | null; texto: string }>((ok) => {
        const f = spawn(process.execPath, [...process.execArgv, process.argv[1], `--caso=${nome}`]);
        let texto = "";
        for (const s of [f.stdout, f.stderr]) s.on("data", (d) => (texto += d));
        f.on("close", (codigo) => ok({ codigo, texto }));
      });
      console.log(r.texto.replace(/\n+(Tudo certo|\d+ FALHA\(S\))\s*$/, ""));
      if (r.codigo !== 0) { falhas++; console.log(`FALHA no processo de "${nome}" (código ${r.codigo})`); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, roda));
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
