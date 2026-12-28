// Gerador do braço de servo (docs/global/componentes-aeromodelo.md §2.2). Origem no eixo do servo, na face do cubo que encaixa no servo; braços no plano XZ.
// Cada furo vem um a um da ficha (`furos`, uso "acionamento"): x e z dão o lugar e y, a face da placa voltada ao servo. O contorno em volta deles é proporção de desenho.
import { semAcento } from "../base";
import { valoresDe } from "../campos";
import { circulo, type Gerador, type P2, type PecaDaReceita } from "../receita";
import type { Bloco, Furo, V3 } from "../tipos";
import { exigir, medidasDe } from "./medidas";

/** Material em volta de um furo, na proporção de desenho (mm). */
export const emVolta = (d: number): number => Math.max(1, 0.7 * d);

/** Furo com `lados` vértices no diâmetro pedido. */
export const furoCom = (u: number, v: number, d: number, lados: number): P2[] =>
  lados >= 12 ? circulo(u, v, d) : Array.from({ length: lados }, (_, i): P2 => { const a = (2 * Math.PI * i) / lados; return [u + (d / 2) * Math.cos(a), v + (d / 2) * Math.sin(a)]; });
/** Lados de cada furo para `total` furos caberem em `sobra` triângulos: um furo passante de s lados custa 4s + 4. */
export const ladosQueCabem = (total: number, sobra: number): number => [12, 8, 6].find((s) => total * (4 * s + 4) <= sobra) ?? 4;

/** União de polígonos convexos que contêm a origem: no ângulo de cada vértice e cruzamento, vale o mais distante. */
function uniao(polis: P2[][]): P2[] {
  const arestas = polis.map((p) => p.map((a, i): [P2, P2] => [a, p[(i + 1) % p.length]])), angulos: number[] = [];
  const cruz = (a: P2, b: P2) => a[0] * b[1] - a[1] * b[0], menos = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
  const por = (p: P2) => { if (Math.hypot(...p) > 1e-6) angulos.push(Math.atan2(p[1], p[0])); };
  polis.flat().forEach(por);
  arestas.forEach((A, i) => arestas.slice(i + 1).forEach((B) => { for (const [a, b] of A) for (const [c, d] of B) {
    const r = menos(b, a), s = menos(d, c), k = cruz(r, s);
    if (Math.abs(k) < 1e-9) continue;
    const t = cruz(menos(c, a), s) / k, u = cruz(menos(c, a), r) / k;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) por([a[0] + t * r[0], a[1] + t * r[1]]);
  } }));
  angulos.sort((a, b) => a - b);
  return angulos.filter((a, i) => !i || a - angulos[i - 1] > 1e-7).map((a): P2 => {
    const dir: P2 = [Math.cos(a), Math.sin(a)];
    let longe = 0;
    for (const [p, q] of arestas.flat()) {
      const s = menos(q, p), k = cruz(dir, s);
      if (Math.abs(k) < 1e-9) continue;
      const r = cruz(p, s) / k, t = cruz(p, dir) / k;
      if (t >= -1e-7 && t <= 1 + 1e-7) longe = Math.max(longe, r);
    }
    return [longe * dir[0], longe * dir[1]];
  });
}

export const gerarBraco: Gerador = (r) => {
  const m = medidasDe(r);
  if ("falta" in m) return m;
  const esp = m.de("espessura"), util = m.de("comprimentoUtil"), C = m.tem("comprimento"), L = m.tem("largura"), { ilustrativas } = m;
  // sem o total, as pontas e a largura dos braços saem de proporção
  if (C === undefined) ilustrativas.push("comprimento");
  if (L === undefined) ilustrativas.push("largura");
  const todos = r.furos!.v, furos = todos.filter((f) => f.uso === "acionamento"), forma = semAcento(r.forma).replace(/^braco/, "");
  const redondo = /^circul/.test(forma) || (forma === "padrao" && /circular/.test(semAcento(String(valoresDe(r, "tipo")[0]?.v ?? ""))));
  const dist = (f: Furo) => Math.hypot(f.x, f.z), perto = Math.min(...furos.map((f) => dist(f) - f.d / 2));

  // direções dos braços: as dos furos, mais as que a forma pede
  const bracos: { a: number; longe: number; d: number; real: boolean }[] = [];
  const graus = (a: number) => ((Math.round(a * 1e6) / 1e6) % 360 + 360) % 360;
  const junta = (a: number, longe: number, d: number, real: boolean) => {
    const b = bracos.find((x) => Math.abs(((x.a - a + 540) % 360) - 180) < 0.5);
    if (!b) bracos.push({ a, longe, d, real });
    else if (real && longe > b.longe) { b.longe = longe; b.d = Math.max(b.d, d); }
  };
  for (const f of furos) junta(graus((Math.atan2(f.z, f.x) * 180) / Math.PI), dist(f), f.d, true);
  const maior = bracos.reduce((a, b) => (b.longe > a.longe ? b : a));
  maior.longe = Math.max(maior.longe, util);
  const pede = forma === "duplo" ? [0, 180] : forma === "cruz" ? [0, 90, 180, 270] : forma === "estrela" && bracos.length < 3 ? [0, 60, 120, 180, 240, 300] : [];
  for (const a of pede) junta(a, maior.longe, maior.d, false);
  const semFuro = !redondo && bracos.some((b) => !b.real);
  if (forma === "deslocado" && furos.every((f) => Math.abs(f.z) < 1e-6)) ilustrativas.push("offset");

  // cubo: anel com o furo da estria, abaixo e acima da placa
  const cuboD = m.tem("cuboDiametro"), estria = m.tem("estriasDiametro"), so = bracos.length <= 2;
  if (cuboD === undefined) ilustrativas.push("cuboDiametro");
  const cubo = cuboD ?? (so && L !== undefined && !redondo ? L : estria !== undefined ? estria / 0.65 : Math.max(2, Math.min(0.5 * util, 9, 2 * (perto - 0.3))));
  // sem o diâmetro na ficha, o cubo sai sem furo: furo nunca é inventado
  const furoEixo = todos.find((f) => f.uso === "eixo")?.d ?? estria ?? 0;
  const y0 = furos[0].y, y1 = y0 + esp;
  exigir(furos.every((f) => Math.abs(f.y - y0) < 0.01), "os furos de acionamento estão em alturas (y) diferentes, e a placa é uma só.");
  exigir(y0 >= 0, "a placa fica abaixo do cubo.");
  const alto = m.ou("altura", y1);
  exigir(y1 <= alto + 0.01, "a placa passa do topo do cubo.");
  const miolo = Math.max(cubo, so && !redondo ? (L ?? 0) : 0) / 2;

  // alcance: a ficha manda no comprimento (X) e na largura (Z) totais; o resto sobra igual em cada ponta
  const em = (a: number) => bracos.find((b) => Math.abs(b.a - a) < 0.5)?.longe;
  const margem = (total: number | undefined, m: number | undefined, o: number | undefined): number | undefined =>
    total === undefined || (m ?? o) === undefined ? undefined : m !== undefined && o !== undefined ? (total - m - o) / 2 : total - miolo - (m ?? o)!;
  const mx = margem(C, em(0), em(180)) ?? (C !== undefined && so ? C - miolo - maior.longe : C !== undefined ? C / 2 - maior.longe : undefined), mz = margem(so ? undefined : L, em(90), em(270));
  const varas = bracos.map((b) => {
    const ponta = b.longe + ((Math.abs((b.a % 180) - 90) < 0.5 ? mz : mx) ?? b.d / 2 + emVolta(b.d)), w1 = Math.min(b.d / 2 + emVolta(b.d), ponta / 2), w0 = Math.max(w1, 0.8 * miolo);
    const t = (b.a * Math.PI) / 180, [c, s] = b.a % 90 === 0 ? [[1, 0], [0, 1], [-1, 0], [0, -1]][b.a / 90] : [Math.cos(t), Math.sin(t)], q = w1 * Math.SQRT1_2, cc = ponta - w1;
    const poli = ([[0, -w0], [cc, -w1], [cc + q, -q], [ponta, 0], [cc + q, q], [cc, w1], [0, w0]] as P2[]).map(([u, v]): P2 => [u * c - v * s, u * s + v * c]);
    return { a: b.a, c, s, ponta, w0, poli };
  });
  const R = (C ?? 2 * (maior.longe + maior.d / 2 + emVolta(maior.d))) / 2;
  const contorno = redondo ? circulo(0, 0, 2 * R).map(([x, z]): P2 => [x, L === undefined ? z : (z * L) / (2 * R)]) : uniao([circulo(0, 0, 2 * miolo), ...varas.map((v) => v.poli)]);

  const ocos = furoEixo > 0 ? [furoCom(0, 0, furoEixo, 8)] : [], fora = circulo(0, 0, cubo);
  const aneis = ([["cubo", 0, y0], ["cubo acima da placa", y1, alto]] as const).filter(([, de, ate]) => ate - de > 0.01);
  const custo = aneis.length * 4 * (fora.length + (ocos[0]?.length ?? 0));
  const s = ladosQueCabem(furos.length, 700 - custo - 4 * contorno.length - 36);
  const pecas: PecaDaReceita[] = [{ nome: "placa", cor: 0xe8e8e4, ...(semFuro ? { ilustrativa: true as const } : {}), p: { tipo: "extrusao", eixo: "y", contorno, furos: [...ocos, ...furos.map((f) => furoCom(f.x, f.z, f.d, s))], de: y0, ate: y1 } }];
  for (const [nome, de, ate] of aneis) pecas.push({ nome, cor: 0xdcdcd8, ...(cuboD === undefined ? { ilustrativa: true as const } : {}), p: { tipo: "extrusao", eixo: "y", contorno: fora, furos: ocos, de, ate } });

  const x0 = Math.min(...contorno.map((p) => p[0])), x1 = Math.max(...contorno.map((p) => p[0])), z1 = Math.max(...contorno.map((p) => Math.abs(p[1])));
  const giraTudo = Math.max(...contorno.map((p) => Math.hypot(...p))), atras = !redondo && bracos.length === 1 ? Math.max(miolo, -x0) : giraTudo, ym = y0 + esp / 2;
  const blocos: Bloco[] = [
    { centro: [0, alto / 2, 0], meia: [miolo, alto / 2, miolo], que: "corpo" },
    ...(redondo ? [{ centro: [0, ym, 0] as V3, meia: [x1, esp / 2, z1] as V3, que: "corpo" as const }]
      : varas.map((v): Bloco => ({ centro: [(v.c * v.ponta) / 2, ym, (v.s * v.ponta) / 2], meia: [v.ponta / 2, esp / 2, v.w0], giro: [0, -v.a, 0], que: "corpo" }))),
    { centro: [(giraTudo - atras) / 2, ym, 0], meia: [(giraTudo + atras) / 2, esp / 2, giraTudo], que: "varredura" },
  ];
  // centro de massa da placa e do cubo, só pelos contornos
  let area = 0, mxA = 0, mzA = 0;
  contorno.forEach((p, i) => { const q = contorno[(i + 1) % contorno.length], k = (p[0] * q[1] - q[0] * p[1]) / 2; area += k; mxA += (k * (p[0] + q[0])) / 3; mzA += (k * (p[1] + q[1])) / 3; });
  const secao = Math.max(0, (Math.PI * (cubo ** 2 - furoEixo ** 2)) / 4), vp = Math.abs(area) * esp, vb = secao * y0, vc = secao * Math.max(0, alto - y1), t = vp + vb + vc;
  const zero = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x), simetrico = furos.every((f) => furos.some((g) => Math.abs(g.x - f.x) + Math.abs(g.z + f.z) + Math.abs(g.d - f.d) < 1e-3));
  const soma = furos.reduce((k, f) => k + f.z, 0), alvo = furos.reduce((a, b) => (dist(b) > dist(a) ? b : a)), da = dist(alvo) || 1;
  return {
    pecas,
    centroDeMassa: [zero((mxA / area) * (vp / t)), (vp * ym + (vb * y0) / 2 + (vc * (y1 + alto)) / 2) / t, zero((mzA / area) * (vp / t))],
    apoio: {
      blocos,
      furos: todos,
      assento: { ponto: [0, 0, 0], normal: [0, 1, 0] },
      acesso: { direcao: [0, 1, 0], curso: alto },
      saidas: [],
      cargas: [{ que: "torque", direcao: [0, 1, 0], ponto: [0, 0, 0] }, { que: "haste", direcao: [zero(-alvo.z / da), 0, alvo.x / da], ponto: [alvo.x, ym, alvo.z] }],
      ilustrativas, podeFicarFora: true,
    },
    // furos mais para +Z: "direita"
    ...(simetrico ? {} : { mao: soma >= 0 ? ("direita" as const) : ("esquerda" as const) }),
  };
};
