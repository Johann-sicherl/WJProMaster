// Partes da fuselagem e luva entre elas (docs/funcional/estrutura-aeronave.md §6, critérios 2, 4, 5 e 8): o STL de cada
// parte é relido e medido. A referência do túnel da luva é refeita aqui recortando polígonos da pele (`pontoDaSecao`),
// sem as contas de src/aeronave/estrutura/secao.ts.
// Rodar: pnpm exec tsx scripts/teste-estrutura-partes-fuselagem.ts [Caixote]
// Sem nome, divide os casos em três processos ao mesmo tempo (um só levaria ~45 s).
import { spawn } from "node:child_process";
import { partesDoModelo, type ParteAsa } from "../src/aeronave/modelos";
import { MODELOS_FUSELAGEM, pontoDaSecao, secoesDoModelo } from "../src/aeronave/fuselagem";
import type { FeatureFuselagem, SecaoFuselagem } from "../src/aeronave/tipos";
import { formaDaAsa, formaDaFuselagem, type FormaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha, conferir, lerStl, paraStl, type M, type Malha, type V3 } from "../src/aeronave/estrutura/malha";
import { massaDaParte, partesDaAsa, partesDaFuselagem } from "../src/aeronave/estrutura/partes";
import { planejarParte, type GeralEstrutura, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, impressora, REGRAS } from "../src/aeronave/estrutura/regras";
import type { ParamAsa } from "../src/model";

const PEDIDO = process.argv[2] ?? "", GRUPOS = 3;
if (!PEDIDO) {
  const saidas = await Promise.all(Array.from({ length: GRUPOS }, (_, i) => new Promise<[number, string]>((ok) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], String(i)]);
    let texto = "";
    for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (x: string) => (texto += x));
    p.on("close", (c) => ok([c ?? 1, texto]));
  })));
  for (const [, texto] of saidas) process.stdout.write(texto);
  const ruins = saidas.filter(([c]) => c !== 0).length;
  console.log(ruins ? `\nFALHA em ${ruins} de ${GRUPOS} grupos` : "\nTudo certo");
  process.exit(ruins ? 1 : 0);
}
/** Grupo de casos deste processo; null = um modelo pelo nome. */
const GRUPO = /^\d+$/.test(PEDIDO) ? Number(PEDIDO) : null;

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
}
const n3 = (v: number) => v.toFixed(3), LUVA = 12, ESP = 0.9, RAMPA = 1.4;
type P2 = [number, number];
type Tri = [V3, V3, V3];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- medida no STL ----------
function aoTrecho(p: V3, a: V3, b: V3): number {
  const ab = sub(b, a), ap = sub(p, a), l = dot(ab, ab), u = l > 0 ? Math.min(1, Math.max(0, dot(ab, ap) / l)) : 0;
  return Math.hypot(ap[0] - u * ab[0], ap[1] - u * ab[1], ap[2] - u * ab[2]);
}
function aoTriangulo(p: V3, [a, b, c]: Tri): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), n = cruz(ab, ac), nn = dot(n, n);
  if (nn > 1e-18) {
    const v = dot(cruz(ap, ac), n) / nn, w = dot(cruz(ab, ap), n) / nn;
    if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(dot(ap, n)) / Math.sqrt(nn);
  }
  return Math.min(aoTrecho(p, a, b), aoTrecho(p, b, c), aoTrecho(p, c, a));
}
/** Triângulos que passam entre `a` e `b` em X. */
function entre(m: Malha, a: number, b: number): Tri[] {
  const out: Tri[] = [], v = (i: number): V3 => { const j = 3 * m.tri[i]; return [m.pos[j], m.pos[j + 1], m.pos[j + 2]]; };
  for (let i = 0; i < m.tri.length; i += 3) {
    const x = [0, 1, 2].map((q) => m.pos[3 * m.tri[i + q]]);
    if (Math.max(...x) > a && Math.min(...x) < b) out.push([v(i), v(i + 1), v(i + 2)]);
  }
  return out;
}
/** Corte da malha no plano `x`, em segmentos (z, y) com o material sempre do mesmo lado. */
function secao(m: Tri[], x: number): [P2, P2][] {
  const out: [P2, P2][] = [];
  for (const t of m) {
    let ini: P2 | null = null, fim: P2 | null = null;
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if (a[0] > x === b[0] > x) continue;
      const u = (x - a[0]) / (b[0] - a[0]), p: P2 = [a[2] + (b[2] - a[2]) * u, a[1] + (b[1] - a[1]) * u];
      if (b[0] > x) ini = p; else fim = p;
    }
    if (ini && fim) out.push([ini, fim]);
  }
  return out;
}
/** Volume e centro por fatias (Green em cada seção), um trecho entre cada salto da seção. */
function integrar(m: Malha, saltos: number[]): { volume: number; centro: V3 } {
  const s = [0, 0, 0, 0];
  for (let q = 1; q < saltos.length; q++) {
    const a = saltos[q - 1], n = Math.max(20, Math.ceil((saltos[q] - a) / 0.5)), h = (saltos[q] - a) / n, faixas: Tri[][] = Array.from({ length: n }, () => []);
    for (const t of entre(m, a, saltos[q])) {
      const x = [t[0][0], t[1][0], t[2][0]];
      for (let i = Math.max(0, Math.floor((Math.min(...x) - a) / h) - 1); i <= Math.min(n - 1, Math.ceil((Math.max(...x) - a) / h)); i++) faixas[i].push(t);
    }
    faixas.forEach((l, i) => {
      const x = a + (i + 0.5) * h;
      for (const [[z0, y0], [z1, y1]] of secao(l, x)) { const k = ((z1 * y0 - z0 * y1) / 2) * h; s[0] += k; s[1] += k * x; s[2] += (k * (y0 + y1)) / 3; s[3] += (k * (z0 + z1)) / 3; }
    });
  }
  return { volume: Math.abs(s[0]), centro: [s[1] / s[0], s[2] / s[0], s[3] / s[0]] };
}
/** O ponto está dentro do material? Soma dos ângulos sólidos dos triângulos: vale qualquer que seja a triangulação. */
function dentro(m: Malha, p: V3): boolean {
  let s = 0;
  for (let i = 0; i < m.tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => { const j = 3 * m.tri[i + q]; return [m.pos[j] - p[0], m.pos[j + 1] - p[1], m.pos[j + 2] - p[2]] as V3; });
    const [la, lb, lc] = [a, b, c].map((v) => Math.hypot(...v));
    s += 2 * Math.atan2(dot(a, cruz(b, c)), la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb);
  }
  return Math.abs(s) > 2 * Math.PI;
}
/**
 * Lugares onde a parte começa a ser impressa no ar: mínimos da malha, fora da mesa, sem material logo abaixo. Com
 * material abaixo é o fundo de um vão. A soma das normais não serve para separar os dois: no fundo inclinado o sinal
 * dela muda com a triangulação.
 */
function comecosNoAr(m: Malha): number {
  const nv = m.pos.length / 3, pai = Uint32Array.from({ length: nv }, (_, i) => i), raiz = (i: number) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  const x = (i: number) => m.pos[3 * i], mesa = m.pos.reduce((s, v, i) => (i % 3 ? s : Math.min(s, v)), Infinity), IGUAL = 1e-3;
  const cada = (f: (a: number, b: number) => void) => { for (let i = 0; i < m.tri.length; i++) f(m.tri[i], m.tri[i % 3 === 2 ? i - 2 : i + 1]); };
  cada((a, b) => { if (Math.abs(x(a) - x(b)) < IGUAL) pai[raiz(a)] = raiz(b); });
  const desce = new Uint8Array(nv);
  cada((a, b) => { if (x(b) < x(a) - IGUAL) desce[raiz(a)] = 1; if (x(a) < x(b) - IGUAL) desce[raiz(b)] = 1; });
  let n = 0;
  for (let i = 0; i < nv; i++) if (raiz(i) === i && !desce[i] && x(i) > mesa + 0.05 && !dentro(m, [x(i) - 0.02, m.pos[3 * i + 1], m.pos[3 * i + 2]])) n++;
  return n;
}

// ---------- referência da luva, por polígonos ----------
/** Meia volta da pele na estação `x`, a partir do meio de cima, e a outra metade espelhada: (z, y), cantos bem servidos. */
function pele(f: FormaFuselagem, x: number): P2[] {
  const s = f.pele.secaoEm(x), N = 160, l: P2[] = [];
  for (let i = 0; i <= N; i++) {
    // em `t` igual o canto do Caixote ficaria sem ponto: um pouco mais apertado em volta do meio
    const g = (2 * i) / N - 1, t = 0.5 + 0.5 * (0.15 * g + 0.85 * g ** 3), q = pontoDaSecao(s, x, t, "esquerda");
    l.push([q[2], q[1]]);
  }
  return l;
}
/** Semiplanos da pele em `x` recuados: `t` perpendicular à pele e mais `mais` a partir do túnel. [nz, ny, d]: n·p ≤ d. */
function semiplanos(f: FormaFuselagem, x: number, t: number, mais: number, boca: boolean): V3[] {
  const h = 0.01, a = pele(f, x - h), b = pele(f, x + h), c = pele(f, x), out: V3[] = [];
  for (let i = 1; i < c.length; i++) {
    const dz = c[i][0] - c[i - 1][0], dy = c[i][1] - c[i - 1][1], l = Math.hypot(dz, dy);
    if (l < 1e-9) continue;
    const nz = -dy / l, ny = dz / l, g = ((b[i][0] + b[i - 1][0] - a[i][0] - a[i - 1][0]) * nz + (b[i][1] + b[i - 1][1] - a[i][1] - a[i - 1][1]) * ny) / (4 * h);
    // túnel reto (parede da boca que a pele deixou para trás) não inclina: ali a folga é a do plano
    out.push([nz, ny, nz * c[i][0] + ny * c[i][1] - t * Math.sqrt(1 + g * g) - mais * (boca || g > 0 ? 1 : Math.sqrt(1 + g * g))]);
  }
  return out;
}
/** Área do túnel em `x`, com a boca em `c`, recuado `mais`: recorte de Sutherland–Hodgman. */
function areaDoTunel(f: FormaFuselagem, c: number, x: number, t: number, mais: number): number {
  let p: P2[] = [[0, 500], [500, 500], [500, -500], [0, -500]];
  for (let s = c; s <= x + 1e-9; s = s < x - 1e-9 ? Math.min(x, s + 3) : Infinity) for (const [nz, ny, d] of semiplanos(f, s, t, mais, s < x)) {
    const q: P2[] = [], v = p.map(([z, y]) => nz * z + ny * y - d);
    if (v.every((w) => w <= 0)) continue;
    p.forEach((a, i) => { const j = (i + 1) % p.length, b = p[j]; if (v[i] <= 0) q.push(a); if (v[i] > 0 !== v[j] > 0) { const u = v[i] / (v[i] - v[j]); q.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); } });
    p = q;
  }
  return Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0));
}
const areaDaPele = (f: FormaFuselagem, x: number) => Math.abs(pele(f, x).reduce((s, a, i, l) => { const b = l[(i + 1) % l.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0));
/** Volumes esperados: a luva depois do corte, e a parede com o calço em volta dela. */
function volumesDaLuva(f: FormaFuselagem, c: number, P: number, folga: number): [number, number] {
  const n = 8, soma = (l: number, g: (x: number) => number) => Array.from({ length: n }, (_, i) => (g(c + ((i + 0.5) * l) / n) * l) / n).reduce((a, b) => a + b, 0);
  return [soma(LUVA, (x) => areaDoTunel(f, c, x, P, folga) - areaDoTunel(f, c, x, P, folga + ESP)), soma(LUVA + folga, (x) => areaDaPele(f, x) - areaDoTunel(f, c, x, P, 0))];
}

/** Folga em volta da luva, na face de fora dela, até os triângulos da parte da frente já montada. */
function medirFolga(tras: Malha, frente: Malha, c: number) {
  const alvo = entre(frente, c - 1, c + LUVA + 2);
  let de = Infinity, ate = 0, pontos = 0;
  for (const x of [c + 0.4, c + 3.1, c + 6.3, c + 9.1, c + 11.7]) {
    const s = secao(entre(tras, x - 0.01, x + 0.01), x), meio: P2 = [0, s.reduce((v, [a]) => v + a[1], 0) / s.length], perto = alvo.filter((t) => Math.max(...t.map((q) => q[0])) > x - 1 && Math.min(...t.map((q) => q[0])) < x + 1).map((t) => { const z = t.map((q) => q[2]), y = t.map((q) => q[1]); return [t, Math.min(...z), Math.max(...z), Math.min(...y), Math.max(...y)] as const; });
    // a volta de fora percorre no sentido contrário à de dentro: separa pelo lado para onde a face olha
    const lado = (a: P2, b: P2) => (a[0] - meio[0]) * (b[1] - a[1]) - (a[1] - meio[1]) * (b[0] - a[0]), raio = (q: P2) => Math.hypot(q[0] - meio[0], q[1] - meio[1]);
    const longe = s.reduce((m, q) => (raio(q[0]) > raio(m[0]) ? q : m)), sinal = Math.sign(lado(...longe)), fora = s.filter(([a, b]) => lado(a, b) * sinal > 0);
    const passo = Math.max(1, Math.floor(fora.length / 90));
    for (let i = 0; i < fora.length; i += passo) {
      const [a, b] = fora[i];
      for (const q of [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) { const d = perto.reduce((m, [t, z0, z1, y0, y1]) => (z0 - q[0] > m || q[0] - z1 > m || y0 - q[1] > m || q[1] - y1 > m ? m : Math.min(m, aoTriangulo([x, q[1], q[0]], t))), 5); de = Math.min(de, d); ate = Math.max(ate, d); pontos++; }
    }
  }
  return { de, ate, pontos };
}
/** Maior volume em comum enquanto a parte da frente sai pelo eixo, do lugar até soltar. */
function deslizar(tras: M, frente: M, c: number): number {
  return k.escopo((g) => {
    // só o trecho que se encontra: a de trás passa 12 mm do corte
    const a = g(tras.trimByPlane([1, 0, 0], c - 1)), b = g(frente.trimByPlane([-1, 0, 0], -(c + LUVA + 2)));
    return Math.max(...[0, 0.05, 0.2, 0.5, 1, 2, 3.5, 5, 7, 9, 11, 11.9].map((d) => k.interferencia(a, g(b.translate([d, 0, 0])))));
  });
}

// ---------- casos ----------
const forma = (secoes: SecaoFuselagem[]) => formaDaFuselagem({ id: "f1", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a1", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes", secoes } as unknown as FeatureFuselagem);
const conv = (partesDoModelo("convencional").find((x) => x.nome === "Fuselagem") as unknown as { secoes: SecaoFuselagem[] }).secoes;
const FORMAS: Record<string, SecaoFuselagem[]> = { ...Object.fromEntries(MODELOS_FUSELAGEM.map((m) => [m.nome.split(" ")[0], secoesDoModelo(m.id)])), Convencional: conv };
const geral = (maquina: string, paredes: 1 | 2, folga: number): GeralEstrutura => ({ tipoEstrutura: "casca", impressora: maquina, filete: 0.45, paredes, folga });
const plano = (f: FormaFuselagem, maquina = "bbl-p1s", paredes: 1 | 2 = 1, folga = 0.2, cortes: number[] = []): PlanoDaParte =>
  planejarParte(geral(maquina, paredes, folga), { ...estruturaDaPartePadrao("f1"), cortes: cortes.map((valor, i) => ({ id: i + 1, modo: "mm" as const, valor })) }, f);
const k = await abrirMalha();
// [modelo, máquina, paredes, folga, cortes à mão]: os cortes no nariz pegam a pele engordando muito
const CASOS: [string, string, 1 | 2, number, number[]][] = [
  ["Aeromodelo", "bbl-p1s", 1, 0.2, []], ["Caixote", "bbl-p1s", 1, 0.2, []], ["Planador", "bbl-p1s", 1, 0.2, []], ["Boom", "bbl-p1s", 1, 0.2, []], ["Convencional", "bbl-p1s", 1, 0.2, []],
  ["Convencional", "acu-k3", 2, 0.3, []], ["Caixote", "acu-k3", 2, 0.2, []], ["Aeromodelo", "bbl-p1s", 1, 0.2, [60, 280, 500, 720]],
];
for (const [i, [nome, maquina, paredes, folga, cortes]] of CASOS.entries()) {
  if (GRUPO === null ? !nome.startsWith(PEDIDO) : i % GRUPOS !== GRUPO) continue;
  const f = forma(FORMAS[nome]), p = plano(f, maquina, paredes, folga, cortes), mq = impressora(maquina), ini = performance.now(), inteira = malhaDaFuselagem(k, p);
  inteira.volume();
  const t0 = performance.now(), partes = partesDaFuselagem(k, p, inteira), corpos = partes.map((x) => x.corpo).filter((x): x is M => !!x), stl = corpos.map((x) => lerStl(paraStl(x))), ms = performance.now() - t0;
  console.log(`--- ${nome}, ${mq.modelo}, parede ${p.parede}, folga ${folga}: ${partes.length} partes, ${Math.round(ms)} ms, cortes ${p.cortes.map((c) => c.toFixed(0)).join(" ")}`);
  verdade("todas as partes saíram", corpos.length === p.partes.length && corpos.length >= 3, partes.map((x) => x.erro ?? "").join(" ").trim());
  if (corpos.length !== p.partes.length) continue;
  const cs = stl.map((m) => conferir(m, { eixo: 0 }));
  verdade("cada parte num pedaço só, sem aresta aberta", cs.every((c) => c.abertas === 0 && c.pedacos === 1), cs.map((c) => `${c.abertas}/${c.pedacos}`).join(" "));
  const mesas = stl.map((m, i) => { const g = (p.partes[i].giro * Math.PI) / 180, l = [Infinity, -Infinity, Infinity, -Infinity]; for (let q = 0; q < m.pos.length; q += 3) { const [y, z] = [m.pos[q + 1], m.pos[q + 2]], u = z * Math.cos(g) - y * Math.sin(g), v = z * Math.sin(g) + y * Math.cos(g); l[0] = Math.min(l[0], u); l[1] = Math.max(l[1], u); l[2] = Math.min(l[2], v); l[3] = Math.max(l[3], v); } return [l[1] - l[0], l[3] - l[2], cs[i].max[0] - cs[i].min[0]]; });
  verdade(`cabe na mesa de ${mq.mesa.join(" × ")} × ${mq.alturaMax}`, mesas.every(([x, y, z], i) => x <= mq.mesa[0] - 10 && y <= mq.mesa[1] - 10 && z <= mq.alturaMax - 10 && Math.abs(z - p.partes[i].altura) < 0.05), mesas.map((l) => l.map((v) => v.toFixed(0)).join("×")).join(" "));
  // cortada à mão no nariz, a parte 1 é quase só a ponta: o balanço dela é da forma, e o que conta é o corte não somar
  const todo = conferir(inteira, { eixo: 0 }), mais = cs.reduce((s, c) => s + c.balanco, 0) - todo.balanco;
  verdade(`balanço${cortes.length ? "" : " até 1 % da área, e"} só o que a forma já tinha`, mais < 10 && (cortes.length > 0 || cs.every((c) => c.balanco <= 0.01 * c.area)), `${cs.map((c) => `${((100 * c.balanco) / c.area).toFixed(2)} %`).join(" ")}; o corte soma ${mais.toFixed(1)} mm²`);
  const nasPartes = stl.reduce((s, m) => s + comecosNoAr(m), 0), ar = [nasPartes ? comecosNoAr(lerStl(paraStl(inteira))) : 0, nasPartes];
  verdade("o corte não cria começo no ar", ar[1] <= ar[0], `${ar[1]} nas partes${nasPartes ? `, ${ar[0]} na inteira` : ""}`);
  const longe = corpos.flatMap((a, i) => corpos.slice(i + 1).map((b) => k.interferencia(a, b))), anda = p.cortes.map((c, i) => deslizar(corpos[i], corpos[i + 1], c));
  verdade("montadas não se cortam e a da frente entra reto no eixo", [...longe, ...anda].every((v) => v < 1e-6), anda.map((v) => v.toExponential(1)).join(" "));
  const fs = p.cortes.map((c, i) => medirFolga(stl[i], stl[i + 1], c));
  verdade(`folga de ${folga} a ±0,03 em volta da luva`, fs.every((x) => x.pontos > 300 && x.de >= folga - 0.03 && x.ate <= folga + 0.03), fs.map((x) => `${n3(x.de)} a ${n3(x.ate)}`).join("; "));

  // volume: fora das luvas é a própria fuselagem; nelas, a luva e a parede com o calço, contra os polígonos
  const zona = (m: M, a: number, b: number) => k.escopo((g) => g(m.intersect(g(k.placa([(a + b) / 2, 0, 0], [b - a, 4000, 4000])))).volume());
  const base = LUVA + RAMPA * (folga + ESP), volta = LUVA + folga + RAMPA * 5 + 0.1, lim = [f.de - 5, ...p.cortes, f.ate + 5];
  const fora = corpos.map((m, i) => { const a = lim[i] + (i ? volta : 0), b = lim[i + 1] - (i < corpos.length - 1 ? base : 0); return b > a ? [zona(m, a, b), zona(inteira, a, b)] : [0, 0]; });
  const [so, da] = [0, 1].map((q) => fora.reduce((s, v) => s + v[q], 0)), soma = cs.reduce((s, c) => s + c.volume, 0);
  verdade("fora das luvas, o volume é o da fuselagem inteira", Math.abs(so / da - 1) < 1e-5, `${(da / 1000).toFixed(2)} cm³; tudo ${(inteira.volume() / 1000).toFixed(2)} → ${(soma / 1000).toFixed(2)} cm³`);
  const l = p.cortes.map((c, i) => { const [a, b] = volumesDaLuva(f, c, p.parede, folga); return [zona(corpos[i], c, c + 30), a, zona(corpos[i + 1], c - 5, c + LUVA + folga), b]; });
  verdade("volume da luva e da parede em volta dela contra os polígonos, até 0,5 e 1 %", l.every(([a, b, c, d]) => Math.abs(a / b - 1) < 0.005 && Math.abs(c / d - 1) < 0.01), l.map((v) => `${v[0].toFixed(0)}/${v[1].toFixed(0)} e ${v[2].toFixed(0)}/${v[3].toFixed(0)}`).join("; "));
  const ma = stl.map((m) => massaDaParte(m, 1.24)), it = stl.map((m, i) => {
    const [a, b] = [cs[i].min[0], cs[i].max[0]], saltos = [...p.ocos.flat(), ...p.cortes.flatMap((c) => [c - base, c - LUVA, c, c + LUVA, c + LUVA + folga])];
    return integrar(m, [a, ...saltos.filter((x) => x > a + 1e-3 && x < b - 1e-3).sort((x, y) => x - y), b]);
  });
  const dv = Math.max(...ma.map((a, i) => Math.abs(a.massa / (it[i].volume * 1.24e-3) - 1))), dc = Math.max(...ma.map((a, i) => Math.hypot(...sub(a.centro, it[i].centro))));
  verdade("massa a 0,2 % e centro a 0,1 mm da integração em fatias", dv < 2e-3 && dc < 0.1, `${(100 * dv).toFixed(3)} %, ${n3(dc)} mm; ${ma.map((a) => `${a.massa.toFixed(1)} g`).join(" ")}; caso em ${((performance.now() - ini) / 1000).toFixed(1)} s`);
  for (const x of [...corpos, inteira]) x.delete();
}

if (GRUPO === GRUPOS - 1) {
  console.log("--- o contador de começos no ar");
  // caixa de 20 mm na mesa e uma ponta de quatro faces virada para baixo, a 5 mm: solta ao lado (começo no ar) ou como
  // vão dentro da caixa (fundo com material embaixo); reta e inclinada, em que a soma das normais troca de sinal
  const PONTAS: [string, V3[]][] = [["reta", [[5, 0, 0], [12, 4, -3], [12, 4, 3], [12, -4, 0]]], ["inclinada", [[5, 0, 0], [6, 4, -2], [6, 4, 2], [11, 6, 0]]]];
  const caixa = lerStl(paraStl(k.placa([10, 0, 0], [20, 20, 20])));
  for (const [nome, v] of PONTAS) {
    const cheia = dot(cruz(sub(v[1], v[0]), sub(v[2], v[0])), sub(v[3], v[0])) < 0;
    const junta = (vao: boolean, dy: number): Malha => {
      const faces = [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]].flatMap(([a, b, c]) => (cheia !== vao ? [a, b, c] : [a, c, b])), nv = caixa.pos.length / 3;
      return { ...caixa, pos: Float32Array.from([...caixa.pos, ...v.flatMap(([x, y, z]) => [x, y + dy, z])]), tri: Uint32Array.from([...caixa.tri, ...faces.map((i) => i + nv)]) };
    };
    const solta = comecosNoAr(junta(false, 40)), vao = comecosNoAr(junta(true, 0));
    verdade(`ponta ${nome}: solta é um começo no ar, vão não é`, solta === 1 && vao === 0, `${solta} e ${vao}`);
  }
  console.log("--- recusas: uma parte não derruba as outras");
  const corta = (f: FormaFuselagem, l: number[]) => {
    const r = partesDaFuselagem(k, plano(f, "bbl-p1s", 1, 0.2, l)), boas = r.map((x) => { if (!x.corpo) return false; const c = conferir(x.corpo, { eixo: 0 }); x.corpo.delete(); return c.abertas === 0 && c.pedacos === 1; });
    return { boas: boas.join(), erros: r.map((x) => x.erro ?? "") };
  };
  const nariz = corta(forma(FORMAS.Aeromodelo), [20, 240, 460, 680]);
  verdade("pele inclinada demais no nariz", nariz.boas === "false,false,true,true,true" && nariz.erros.slice(0, 2).every((x) => /Não cabe luva no corte a 20 mm: ali a pele inclina \d+°, e a luva aceita até 19°\. Mude o corte de lugar\./.test(x)), nariz.erros[0]);
  const fina = FORMAS.Boom.map((s) => ({ ...s, largura: s.largura * 0.3, altura: s.altura * 0.3 })), r = corta(forma(fina), [200, 400]);
  verdade("seção pequena demais", r.boas === "false,false,false" && r.erros.every((x) => /Não cabe luva no corte a \d+ mm: a seção é fina demais/.test(x)), r.erros[0]);
  const curta = corta(forma(FORMAS.Boom), [200, 220, 400]);
  verdade("parte curta demais para as duas luvas", curta.boas === "true,false,true,true" && /^A parte tem 20 mm e as luvas pedem/.test(curta.erros[1]), curta.erros[1]);

  console.log("--- a luva sai de um lugar só");
  const luva = REGRAS.luva as { base: number; espessura: number }, antes = { ...luva }, fb = forma(FORMAS.Boom);
  const asa = formaDaAsa({ ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as unknown as ParamAsa), pa = planejarParte(geral("bbl-p1s", 1, 0.2), estruturaDaPartePadrao("a1"), asa), pf = plano(fb);
  const lingua = () => [[partesDaAsa(k, pa), 2, pa.cortes[0]] as const, [partesDaFuselagem(k, pf), 0, pf.cortes[0]] as const].map(([ps, e, c]) => {
    const t: V3 = [4000, 4000, 4000], o: V3 = [0, 0, 0], corpo = ps[0].corpo!;
    t[e] = 8; o[e] = c + 5;
    const v = [k.escopo((g) => g(corpo.intersect(g(k.placa(o, t)))).volume()), corpo.volume()];
    for (const x of ps) x.corpo?.delete();
    return v;
  });
  const magra = lingua();
  luva.espessura = 1.2;
  const grossa = lingua();
  luva.base = 6;
  const baixa = lingua();
  Object.assign(luva, antes);
  verdade("a luva de fábrica tem parede de 0,9 e base de 12", antes.espessura === ESP && antes.base === 12, `${antes.espessura} e ${antes.base}`);
  // 1,2 no lugar de 0,9: um terço a mais de língua, um pouco menos porque a de dentro da volta é mais curta
  verdade("parede de 1,2 vale para a asa e a fuselagem", grossa.every(([v], i) => Math.abs(v / magra[i][0] - 4 / 3) < 0.045), grossa.map(([v], i) => `${magra[i][0].toFixed(0)} → ${v.toFixed(0)} mm³, ${n3(v / magra[i][0])}`).join("; "));
  verdade("base de 6 mm também", baixa.every(([l, v], i) => Math.abs(l - grossa[i][0]) < 0.01 && v < grossa[i][1] - 100), baixa.map(([, v], i) => `${grossa[i][1].toFixed(0)} → ${v.toFixed(0)} mm³`).join("; "));
}
if (falhas || GRUPO === null) console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
