// Conta da junta da asa com a fuselagem (docs/funcional/estrutura-aeronave.md §10.11, `junta.ts`), sem malha.
// Tudo é conferido na aeronave, por outra conta: a fuselagem em polígonos de `pele.ponto`, a asa nas seções de
// `montarAsa` já com incidência e diedro, e as medidas do parafuso escritas aqui (ISO 4762 e ISO 4032).
// O cilindro com asa reta tem resposta à mão. O braço da chave (ISO 2936) é o mesmo valor de memória do motor: a conferir.
import { montarAsa } from "../src/aerofolios/asa";
import { formaDaAsa, formaDaFuselagem } from "../src/aeronave/estrutura/forma";
import { juntaDaAsa, type AsaDaJunta, type FuselagemDaJunta, type Junta, type MedidasDaJunta } from "../src/aeronave/estrutura/junta";
import { ErroEstrutura } from "../src/aeronave/estrutura/regras";
import { asaPrincipal, partesDoModelo, type ParteAsa, type PontoDePartida } from "../src/aeronave/modelos";
import type { FeatureFuselagem, Pose } from "../src/aeronave/tipos";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
}
const perto = (nome: string, a: number, b: number, tol = 0.02) => verdade(nome, Math.abs(a - b) <= tol, `${a.toFixed(3)} contra ${b.toFixed(3)}`);
type P2 = [number, number];
type V3 = [number, number, number];

// ---------- referência ----------
/** dk, k, s, t da cabeça (ISO 4762); s e m da porca (ISO 4032); passagem = nominal */
const PARAFUSO: Record<string, { d: number; dk: number; k: number; t: number; s: number; m: number; braco: number }> = {
  M3: { d: 3, dk: 5.5, k: 3, t: 1.3, s: 5.5, m: 2.4, braco: 18 },
  "M2,5": { d: 2.5, dk: 4.5, k: 2.5, t: 1.1, s: 5, m: 2, braco: 16 },
  M2: { d: 2, dk: 3.8, k: 2, t: 1, s: 4, m: 1.6, braco: 14 },
};
const COMPRIMENTOS = [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30];

/** |Z| da pele em (x, y) da aeronave, pelo polígono da seção; null = fora. */
function larguraDe(f: FeatureFuselagem) {
  const pele = formaDaFuselagem(f).pele, N = 1500;
  const cache = new Map<string, P2[]>();
  return (X: number, Y: number): number | null => {
    const x = X - f.pose.x, y = Y - f.pose.y;
    if (x < pele.x0 || x > pele.x1) return null;
    const c = x.toFixed(9);
    let l = cache.get(c);
    if (!l) cache.set(c, (l = Array.from({ length: N + 1 }, (_, i): P2 => { const p = pele.ponto(x, i / N, "esquerda"); return [p[1], p[2]]; })));
    for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]]; if ((a[0] - y) * (b[0] - y) <= 0 && a[0] !== b[0]) return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); }
    return null;
  };
}
/** Contorno da asa num Z da aeronave: extradorso e intradorso, do ataque à fuga. */
function contornoDe(a: ParteAsa) {
  const s = montarAsa(a).secoes;
  return (z: number): { ext: P2[]; int: P2[] } => {
    let k = 1;
    while (k < s.length - 1 && s[k].z < z) k++;
    const u = (z - s[k - 1].z) / (s[k].z - s[k - 1].z), mix = (l: V3[], m: V3[]) => l.map((p, i): P2 => [p[0] + (m[i][0] - p[0]) * u + a.pose!.x, p[1] + (m[i][1] - p[1]) * u + a.pose!.y]);
    return { ext: mix(s[k - 1].extradorso as V3[], s[k].extradorso as V3[]), int: mix(s[k - 1].intradorso as V3[], s[k].intradorso as V3[]) };
  };
}
/** Distância do ponto à borda, negativa por fora (número de voltas por ângulo). */
function dentro(p: P2, c: { ext: P2[]; int: P2[] }): number {
  const v = [...c.ext, ...[...c.int].reverse()];
  let d = Infinity, giro = 0;
  v.forEach((a, i) => {
    const b = v[(i + 1) % v.length], ab = [b[0] - a[0], b[1] - a[1]], ap = [p[0] - a[0], p[1] - a[1]], q = ab[0] ** 2 + ab[1] ** 2, u = q ? Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1]) / q)) : 0;
    d = Math.min(d, Math.hypot(ap[0] - u * ab[0], ap[1] - u * ab[1]));
    const g = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(a[1] - p[1], a[0] - p[0]);
    giro += g > Math.PI ? g - 2 * Math.PI : g < -Math.PI ? g + 2 * Math.PI : g;
  });
  return Math.abs(giro) > Math.PI ? d : -d;
}
const disco = (r: number, n = 180) => [[0, 0] as P2, ...Array.from({ length: n }, (_, i): P2 => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)])];

const NEUTRA: MedidasDaJunta = { tubo: { id: 1, diametro: 8, folga: 0.1, corda: 30, ate: 60 }, filete: 0.45, folga: 0.2, paredeAsa: 0.45, paredeFuselagem: 0.45 };
const medidas = (x: Partial<MedidasDaJunta> = {}, tubo: Partial<MedidasDaJunta["tubo"]> = {}): MedidasDaJunta => ({ ...NEUTRA, ...x, tubo: { ...NEUTRA.tubo, ...tubo } });
const ligar = (a: ParteAsa): AsaDaJunta => ({ forma: formaDaAsa(a), pose: a.pose!, inteira: !!a.inteira });
const ligarFus = (f: FeatureFuselagem | null): FuselagemDaJunta | null => f && { forma: formaDaFuselagem(f), pose: f.pose };
const conta = (a: ParteAsa, f: FeatureFuselagem | null, m: MedidasDaJunta) => juntaDaAsa(ligar(a), ligarFus(f), m);

/** Refaz toda a junta na aeronave e compara. */
function conferirJunta(nome: string, a: ParteAsa, f: FeatureFuselagem, m: MedidasDaJunta): Junta | null {
  console.log(`--- ${nome}`);
  let j: Junta;
  try { j = conta(a, f, m); } catch (x) { verdade("a junta cabe", false, (x as Error).message); return null; }
  const L = larguraDe(f), C = contornoDe(a), ultima = montarAsa(a).secoes.at(-1)!.z, t = j.tubo, p = j.parafuso;
  // lado: cada ponto da seção, no Z dado, está sobre a pele
  let pior = 0;
  for (const lado of ["ext", "int"] as const) j.lado[lado].forEach((z, i) => { const q = C(z)[lado][i], w = L(...q); pior = Math.max(pior, w === null ? Infinity : Math.abs(w - z)); });
  verdade("raiz sobre a pele da fuselagem", pior < 0.05, `pior ${pior.toFixed(4)}`);
  perto("lado: mínimo", j.lado.min, Math.min(...j.lado.ext, ...j.lado.int), 1e-9);
  // tubo: distância à pele em 400 fatias, do primeiro ponto em volta dele à ponta
  const eixo: P2 = [t.ponta[0], t.ponta[1]], fim = (ultima * m.tubo.ate) / 100, w = L(...eixo)!;
  perto("tubo: ponta no alcance pedido", t.ponta[2], fim, 1e-6);
  perto("tubo: comprimento de ponta a ponta", t.comprimento, 2 * fim, 1e-6);
  perto("tubo: sai pelo lado", t.lado, w);
  perto("tubo: entrada na asa", t.entrada, fim - w);
  const ini = Math.min(...disco((m.tubo.diametro + 2 * m.tubo.folga + 2 * m.filete) / 2).map(([x, y]) => L(eixo[0] + x, eixo[1] + y)!)), furo = m.tubo.diametro + 2 * m.tubo.folga;
  const pele = Math.min(...Array.from({ length: 401 }, (_, i) => dentro(eixo, C(ini + ((fim - ini) * i) / 400)))) - furo / 2;
  perto("tubo: menor distância do furo à pele da asa", t.pele, pele, 0.03);
  verdade("tubo: parede da asa respeitada", pele >= m.paredeAsa - 0.03);
  // meio da espessura a 30 % da corda, média entre o lado e o fim: medido na reta perpendicular à corda
  const meio = (z: number, corda: number): P2 => {
    const c = C(z), A = c.ext[0], F: P2 = [(c.ext.at(-1)![0] + c.int.at(-1)![0]) / 2, (c.ext.at(-1)![1] + c.int.at(-1)![1]) / 2], q = Math.hypot(F[0] - A[0], F[1] - A[1]), u = [(F[0] - A[0]) / q, (F[1] - A[1]) / q];
    const em = (l: P2[]) => { const s = l.map((p): P2 => [(p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1], -(p[0] - A[0]) * u[1] + (p[1] - A[1]) * u[0]]), x = (corda / 100) * q; let i = s.length - 1; while (i > 1 && s[i - 1][0] > x) i--; return s[i - 1][1] + ((s[i][1] - s[i - 1][1]) * (x - s[i - 1][0])) / (s[i][0] - s[i - 1][0]); };
    const x = (corda / 100) * q, y = (em(c.ext) + em(c.int)) / 2;
    return [A[0] + x * u[0] - y * u[1], A[1] + x * u[1] + y * u[0]];
  };
  // tolerância: a referência mede na perpendicular da corda de cada seção; torção e incidência mudam pouco o ponto
  const [q0, q1] = [meio(w, m.tubo.corda), meio(fim, m.tubo.corda)];
  verdade("tubo: na posição pedida da corda, à meia espessura", Math.hypot(eixo[0] - (q0[0] + q1[0]) / 2, eixo[1] - (q0[1] + q1[1]) / 2) < 0.15, `${eixo.map((v) => v.toFixed(2))} contra ${((q0[0] + q1[0]) / 2).toFixed(2)},${((q0[1] + q1[1]) / 2).toFixed(2)}`);
  // parafuso: refeito da maior para a menor medida
  const e: P2 = [p.cabeca[0], p.cabeca[1]], aceita: string[] = [];
  for (const [medida, v] of Object.entries(PARAFUSO)) {
    const rP = v.s / Math.sqrt(3) + m.folga, faixa = (r: number) => disco(r).map(([x, y]) => L(e[0] + x, e[1] + y)), F = faixa(v.dk / 2 + m.paredeFuselagem), A = faixa(rP + m.paredeAsa);
    if (F.includes(null) || A.includes(null)) continue;
    const cabeca = Math.min(...(F as number[])) - m.paredeFuselagem - 2, porca = Math.max(...(A as number[])) + m.folga + 2, comprimento = COMPRIMENTOS.find((l) => l >= porca + v.m + 1 - cabeca)!;
    const livre = Math.min(...Array.from({ length: 41 }, (_, i) => { const z0 = Math.min(...(A as number[])); return dentro(e, C(z0 + ((cabeca + comprimento - z0) * i) / 40)); })) - rP;
    const doTubo = Math.hypot(e[0] - eixo[0], e[1] - eixo[1]) - (furo / 2 + m.filete) - Math.max(rP + m.filete, v.dk / 2 + m.folga), vao = 2 * cabeca - v.k, pedido = comprimento + v.k + v.braco - v.t;
    if (livre < m.paredeAsa || doTubo < 0 || vao < pedido) continue;
    aceita.push(medida);
    if (medida !== p.medida) continue;
    perto("parafuso: apoio da cabeça", p.cabeca[2], cabeca);
    perto("parafuso: apoio da porca", p.porca[2], porca);
    perto("parafuso: ponta", p.ponta[2], cabeca + comprimento);
    verdade("parafuso: comprimento", p.comprimento === comprimento, `${p.medida} × ${p.comprimento}`);
    perto("parafuso: porca à pele da asa", p.pele, livre);
    perto("parafuso: vão dentro da fuselagem", p.vao, vao, 0.04);
    perto("parafuso: vão pedido", p.vaoPedido, pedido, 1e-6);
    verdade("parafuso: furo, cabeça e porca", p.furo === v.d + 2 * m.folga && p.diametroDaCabeca === v.dk && p.chaveDaPorca === v.s);
  }
  verdade("parafuso: a maior medida que cabe", aceita[0] === p.medida, `${p.medida}; cabem ${aceita.join(", ")}`);
  const s = meio(L(...e)!, m.cordaDoParafuso ?? 65);
  verdade("parafuso: na posição da corda", Math.hypot(e[0] - s[0], e[1] - s[1]) < 0.15);
  return j;
}
function recusa(nome: string, f: () => unknown, trecho: string) {
  try { f(); verdade(nome, false, "não recusou"); }
  catch (x) { verdade(nome, x instanceof ErroEstrutura && x.message.includes(trecho), (x as Error).message); }
}

// ---------- casos ----------
const modelo = (t: PontoDePartida, envergadura: number) => {
  const p = partesDoModelo(t, { envergadura });
  return { asa: asaPrincipal(p)!, fus: (p.find((x) => x.tipo === "fuselagem" && !x.espelhar) ?? null) as FeatureFuselagem | null };
};
const CONV = modelo("convencional", 1000), FUS = CONV.fus!, POSE: Pose = { x: 0, y: 0, z: 0, giro: 0 };
const asa = (l: number[][], x: Partial<ParteAsa> = {}): ParteAsa => ({ ...CONV.asa, ...x, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...CONV.asa.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const cilindro = { ...FUS, pose: { ...POSE, x: -300 }, secoes: [0, 400, 900].map((x, i) => ({ id: i + 1, x, altura: 100, largura: 100, centroY: 0, canto: 0 })) } as FeatureFuselagem;
const mover = (a: ParteAsa, p: Partial<Pose>): ParteAsa => ({ ...a, pose: { ...a.pose!, ...p } });

{
  // cilindro Ø100 com asa reta de 200: 30 % da corda = 60 e 65 % = 130; lado = √(50² − y²)
  const a = asa([[0, 200, 0], [500, 200, 0]], { pose: POSE }), j = conferirJunta("cilindro Ø100, asa reta (resposta à mão)", a, cilindro, medidas());
  if (j) {
    const { ponta, lado } = j.tubo, y = ponta[1], yp = j.parafuso.cabeca[1];
    perto("à mão: tubo em X", ponta[0], 60, 0.05);
    perto("à mão: lado do tubo", lado, Math.sqrt(2500 - y * y), 0.001);
    perto("à mão: entrada", j.tubo.entrada, 300 - Math.sqrt(2500 - y * y), 0.001);
    perto("à mão: parafuso em X", j.parafuso.cabeca[0], 130, 0.05);
    // cabeça do M3: disco de 2,75 + 0,45; o ponto mais afastado do meio dá o menor |Z|
    perto("à mão: apoio da cabeça", j.parafuso.cabeca[2], Math.sqrt(2500 - (Math.abs(yp) + 3.2) ** 2) - 2.45, 0.02);
    // porca do M3 com canto 3,175, folga 0,2 e parede 0,45: disco de 3,825 passa por y = 0
    perto("à mão: apoio da porca", j.parafuso.porca[2], (Math.abs(yp) <= 3.825 ? 50 : Math.sqrt(2500 - (Math.abs(yp) - 3.825) ** 2)) + 2.2, 0.02);
    verdade("à mão: M3 × 10", j.parafuso.medida === "M3" && j.parafuso.comprimento === 10);
  }
}
for (const [n, t] of [["convencional 1000", "convencional"], ["cauda em T 1000", "caudaT"]] as const) {
  const { asa: a, fus } = modelo(t, 1000);
  conferirJunta(`${n}, tubo Ø8 a 60 %`, a, fus!, medidas());
  conferirJunta(`${n}, tubo Ø12 a 100 %`, a, fus!, medidas({}, { diametro: 12, ate: 100 }));
}
conferirJunta("asa alta (+35)", mover(CONV.asa, { y: 35 }), FUS, medidas());
conferirJunta("asa baixa (−40)", mover(CONV.asa, { y: -40 }), FUS, medidas());
conferirJunta("diedro de 3°", asa([[0, 200, 0], [500, 120, 20, 500 * Math.tan(Math.PI / 60)]]), FUS, medidas({}, { diametro: 6, ate: 40 }));
conferirJunta("incidência de +4°", { ...CONV.asa, incidencia: 4 }, FUS, medidas());
conferirJunta("incidência de −3° e asa alta", mover({ ...CONV.asa, incidencia: -3 }, { y: 20 }), FUS, medidas());
conferirJunta("flecha de 15° e torção de −3°", asa([[0, 200, 0], [500, 120, 134, 0, -3]]), FUS, medidas({}, { diametro: 6, ate: 30 }));
conferirJunta("fuselagem deslocada", mover(CONV.asa, { x: CONV.asa.pose!.x + 12, y: 7 }), { ...FUS, pose: { ...POSE, x: 12, y: 7 } }, medidas());

console.log("--- recusas");
const P = modelo("convencional", 250), pequeno = (x: Partial<MedidasDaJunta>) => () => conta(P.asa, P.fus, medidas(x, { diametro: 2 }));
recusa("asa voadora", () => conta(modelo("asaVoadora", 1000).asa, null, medidas()), "Sem fuselagem");
recusa("250 mm: a porca barra primeiro", pequeno({}), "a cavidade da porca fura a pele da asa");
recusa("250 mm com o parafuso a 50 %", pequeno({ cordaDoParafuso: 50 }), "da pele da asa e precisa de");
recusa("meia asa só", () => conta({ ...CONV.asa, inteira: false }, FUS, medidas()), "meia asa só");
recusa("asa girada", () => conta(mover(CONV.asa, { giro: 5 }), FUS, medidas()), "asa girada");
recusa("asa vertical", () => conta({ ...CONV.asa, vertical: true }, FUS, medidas()), "asa girada");
recusa("fuselagem girada", () => conta(CONV.asa, { ...FUS, pose: { ...POSE, giro: 5 } }, medidas()), "fuselagem girada");
recusa("asa fora do meio", () => conta(mover(CONV.asa, { z: 3 }), FUS, medidas()), "asa no meio");
recusa("fuselagem fora do meio", () => conta(CONV.asa, { ...FUS, pose: { ...POSE, z: 3 } }, medidas()), "fuselagem no meio");
recusa("asa por cima", () => conta(mover(CONV.asa, { y: 80 }), FUS, medidas()), "por cima da fuselagem");
recusa("asa por baixo", () => conta(mover(CONV.asa, { y: -80 }), FUS, medidas()), "por baixo da fuselagem");
recusa("asa além do nariz", () => conta(mover(CONV.asa, { x: -300 }), FUS, medidas()), "além do nariz");
recusa("asa além da cauda", () => conta(mover(CONV.asa, { x: 550 }), FUS, medidas()), "além da cauda");
recusa("asa que não sai", () => conta(asa([[0, 200, 0], [30, 200, 0]]), FUS, medidas()), "não sai da fuselagem");
recusa("tubo curto: menos de 6 diâmetros", () => conta(CONV.asa, FUS, medidas({}, { ate: 15 })), "6 diâmetros");
recusa("tubo que não cabe até o fim", () => conta(asa([[0, 200, 0], [500, 120, 20, 60]]), FUS, medidas({}, { ate: 100 })), "cabe até");
recusa("tubo grosso demais", () => conta(CONV.asa, FUS, medidas({}, { diametro: 30 })), "não cabe na asa");
recusa("parafuso em cima do tubo", () => conta(CONV.asa, FUS, medidas({ cordaDoParafuso: 32 })), "do tubo");
recusa("parafuso fora da faixa", () => conta(CONV.asa, FUS, medidas({ cordaDoParafuso: 95 })), "5 a 90 %");
recusa("folga inválida", () => conta(CONV.asa, FUS, medidas({ folga: 2 })), "folga");
recusa("diâmetro inválido", () => conta(CONV.asa, FUS, medidas({}, { diametro: 0 })), "diâmetro");
{
  // até onde o tubo cabe: a resposta do motor passa, 1 % a mais não
  const a = asa([[0, 200, 0], [500, 120, 20, 60]]);
  let texto = "";
  try { conta(a, FUS, medidas({}, { ate: 100 })); } catch (x) { texto = (x as Error).message; }
  const ate = Number(/cabe até (\d+) %/.exec(texto)?.[1]);
  conferirJunta(`o alcance sugerido (${ate} %) serve`, a, FUS, medidas({}, { ate }));
  recusa("1 % a mais não serve", () => conta(a, FUS, medidas({}, { ate: ate + 1 })), "cabe até");
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
