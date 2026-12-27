// Loft com perfis aerodinâmicos (docs/funcional/aerofolios.md §7.3) em Node.
// Sem guia: as pontas do sólido são os perfis dos esboços e o volume é o da fórmula, com fuga aberta, fechada e mista.
// Com guia ou linha de centro: a deformação medida pelo motor confere com a do sólido e gera o aviso acima de 0,1 %.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createRequire } from "node:module";
import { perfilDeTexto, perfilNaca } from "../src/aerofolios/perfil";
import { avaliarBSpline, contornoAerofolio, criarAerofolio, type GeoAerofolio } from "../src/esboco/aerofolio";
import { areaAssinada, maisPertoNaPolilinha, mapaPontos, type P2 } from "../src/esboco/geometria";
import { referencial } from "../src/esboco/referencial";
import { massa, verificar } from "../src/kernel/avaliar";
import { avisoDeformacao } from "../src/kernel/loft";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { novaFeature, novoEsboco, novoId, type Feature, type FeatureEsboco, type FeatureLoft, type PerfilEsboco, type Vec3 } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}

// ---------- montagem dos casos ----------

/** Uma seção: perfil (NACA ou lido), corda, altura z, torção em torno de 25 % da corda, recuo e fuga. */
interface Secao { p: string | PerfilEsboco; c: number; z: number; t?: number; dx?: number; fuga?: "aberto" | "fechado"; fm?: number }
interface Montada { esboco: FeatureEsboco; contorno: P2[]; c: number; z: number }

/** `fugaTeorica`: abertura usada só no contorno de comparação (fuga fechada que o loft abre). */
function montar(s: Secao, fugaTeorica?: number): Montada {
  const esboco = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: s.z });
  const a = (-(s.t ?? 0) * Math.PI) / 180, k = 0.25 * s.c;
  const ba = { x: (s.dx ?? 0) + k - k * Math.cos(a), y: -k * Math.sin(a) }, bf = { x: ba.x + s.c * Math.cos(a), y: ba.y + s.c * Math.sin(a) };
  const n = criarAerofolio(ba, bf, typeof s.p === "string" ? perfilNaca(s.p, s.fuga ?? "aberto") : s.p, novoId, { fugaMinima: s.fm ?? 0 });
  esboco.pontos.push(...n.pontos);
  esboco.geos.push(...n.geos);
  const pts = mapaPontos(esboco), g = n.geos[1] as GeoAerofolio;
  const lados = contornoAerofolio(fugaTeorica === undefined ? g : { ...g, fugaMinima: Math.max(g.fugaMinima, fugaTeorica) }, pts.get(g.ba)!, pts.get(g.bf)!);
  // extradorso e intradorso com o mesmo parâmetro em todas as seções; a reta da fuga fecha o polígono
  const contorno = [lados[0], lados[lados.length - 1]].flatMap(({ trecho: t }) => (t.tipo === "bspline" ? avaliarBSpline(t, 8) : []));
  return { esboco, contorno, c: s.c, z: s.z };
}

const ref = (e: FeatureEsboco) => ({ tipo: "esboco" as const, id: e.id });
/** Esboço aberto pelos pontos da peça (no plano XZ ou YZ), para guia e linha de centro. */
function curva(plano: "XZ" | "YZ", ...pontos: Vec3[]): FeatureEsboco {
  const e = novoEsboco(9, { tipo: "plano", plano, deslocamento: 0 }), r = referencial(e.suporte, new Map() as any);
  const no = (p: Vec3, d: Vec3) => p.reduce((s, v, i) => s + (v - r.origem[i]) * d[i], 0);
  const ps = pontos.map((p) => ({ id: novoId(), x: no(p, r.x), y: no(p, r.y) }));
  e.pontos.push(...ps);
  for (let i = 1; i < ps.length; i++) e.geos.push({ id: novoId(), tipo: "linha", p1: ps[i - 1].id, p2: ps[i].id });
  return e;
}

function fazer(ms: Montada[], x: Partial<FeatureLoft> = {}, extras: FeatureEsboco[] = []) {
  const f = { ...novaFeature("loft", 1), perfis: ms.map((m) => ref(m.esboco)), ...x } as Feature;
  const r = regenerar([...ms.map((m) => m.esboco), ...extras, f]), peca = pecaAtual();
  return {
    erros: r.erros.map((e) => e.mensagem).join(" | "), avisos: (r.avisos ?? []).map((a) => a.mensagem),
    peca, valida: !!peca && !r.erros.length && verificar(peca).valida, volume: peca ? massa(peca).volume : 0,
  };
}

const maior = (de: P2[], ate: P2[]) => Math.max(...de.map((p) => maisPertoNaPolilinha(ate, p).d));
/** Maior desvio, nos dois sentidos, entre a face plana do sólido em `z` e o contorno do perfil (fração da corda). */
function desvioNaPonta(peca: NonNullable<ReturnType<typeof pecaAtual>>, m: Montada): number {
  const plana = peca.faces.find((f) => {
    const [a, b] = f.boundingBox.bounds;
    return f.geomType === "PLANE" && Math.abs(a[2] - m.z) < 1e-3 && Math.abs(b[2] - m.z) < 1e-3;
  });
  if (!plana) return Infinity;
  const teorico = [...m.contorno, m.contorno[0]];
  // cada aresta por si (a ordem e o sentido no fio não importam), com pontos mais juntos nas pontas, onde está o nariz
  const arestas = plana.clone().outerWire().edges.map((e) => Array.from({ length: 501 }, (_, i) => { const p = e.pointAt((1 - Math.cos((i / 500) * Math.PI)) / 2); return { x: p.x, y: p.y }; }));
  const volta = Math.max(...m.contorno.map((p) => Math.min(...arestas.map((a) => maisPertoNaPolilinha(a, p).d))));
  return Math.max(maior(arestas.flat(), teorico), volta) / m.c;
}

const area = (p: P2[]) => Math.abs(areaAssinada(p));
/** Volume entre seções ligadas por retas no mesmo parâmetro: Simpson é exato (a área é quadrática em z). */
function volumeTeorico(ms: Montada[]): number {
  return ms.slice(1).reduce((v, b, i) => {
    const a = ms[i], meio = a.contorno.map((p, k) => ({ x: (p.x + b.contorno[k].x) / 2, y: (p.y + b.contorno[k].y) / 2 }));
    return v + ((b.z - a.z) / 6) * (area(a.contorno) + 4 * area(meio) + area(b.contorno));
  }, 0);
}
const pct = (v: number, casas = 5) => `${(100 * v).toFixed(casas)} %`;

/** Sem guia: sem erro, sólido válido, pontas no perfil e volume da fórmula. */
function semGuia(nome: string, secoes: Secao[], o: { tolVolume?: number; mista?: boolean } = {}) {
  const ms = secoes.map((s) => montar(s, o.mista ? 0.1 : undefined)), r = fazer(ms);
  verdade(`${nome}: sólido válido`, r.valida, r.erros);
  if (!r.peca || r.erros) return r;
  const pontas = [ms[0], ms[ms.length - 1]].map((m) => desvioNaPonta(r.peca!, m));
  verdade(`${nome}: pontas a menos de 0,001 % da corda`, pontas.every((d) => d < 1e-5), pontas.map((d) => pct(d)).join(" e "));
  const v = volumeTeorico(ms), tol = o.tolVolume ?? 1e-4;
  verdade(`${nome}: volume a menos de ${pct(tol, 2)}`, Math.abs(r.volume / v - 1) < tol, `${r.volume.toFixed(1)} mm³, ${pct(r.volume / v - 1, 4)}`);
  if (!o.mista) verdade(`${nome}: sem aviso`, !r.avisos.length, r.avisos.join(" | "));
  return r;
}

// ---------- sem guia ----------

for (const fuga of ["aberto", "fechado"] as const) {
  const q = (p: string, c: number, z: number, x: Partial<Secao> = {}): Secao => ({ p, c, z, fuga, ...x });
  semGuia(`${fuga}, mesma família e corda`, [q("2412", 200, 0), q("2412", 200, 300)]);
  semGuia(`${fuga}, cordas 200 e 100`, [q("2412", 200, 0), q("2412", 100, 300)]);
  semGuia(`${fuga}, perfis 4412 e 0009`, [q("4412", 200, 0), q("0009", 200, 300)]);
  semGuia(`${fuga}, torção −3°`, [q("2412", 200, 0), q("2412", 200, 300, { t: -3 })]);
  semGuia(`${fuga}, torção 45°`, [q("2412", 200, 0), q("2412", 200, 300, { t: 45 })]);
  semGuia(`${fuga}, tudo junto`, [q("4415", 250, 0), q("0009", 90, 500, { t: -4, dx: 120 })]);
  // três perfis: superfície suave, que não é a de retas entre as seções (o volume é só aproximado)
  semGuia(`${fuga}, três perfis`, [q("2412", 200, 0), q("2412", 150, 300, { t: -1 }), q("0012", 100, 600, { t: -3 })], { tolVolume: 1e-3 });
}
semGuia("fuga mínima 0,8 mm", [{ p: "23012", c: 200, z: 0, fm: 0.8 }, { p: "0006", c: 80, z: 300, fm: 0.8 }]);

{
  // perfil de arquivo: a leitura redistribui os pontos, mas os parâmetros não são os do NACA. O volume fica perto do tronco
  const n = perfilNaca("2412"), lado = (l: [number, number][]) => l.filter((_, i) => i % 3 === 0 || i === l.length - 1);
  const linhas = [...lado(n.extradorso as [number, number][]).reverse(), ...lado(n.intradorso as [number, number][]).slice(1)];
  const dat = perfilDeTexto(["Perfil de arquivo", ...linhas.map(([x, y]) => `${x.toFixed(6)} ${y.toFixed(6)}`)].join("\n"), "teste.dat");
  const ms = [montar({ p: dat, c: 200, z: 0 }), montar({ p: "0012", c: 120, z: 300 })], r = fazer(ms);
  const d = r.valida ? ms.map((m) => desvioNaPonta(r.peca!, m)) : [Infinity];
  verdade("perfil de arquivo com NACA: sólido válido, pontas no perfil e sem aviso", r.valida && d.every((x) => x < 1e-5) && !r.avisos.length, `${d.map((x) => pct(x)).join(" e ")} ${r.erros}`);
  const v = (300 / 3) * (area(ms[0].contorno) + Math.sqrt(area(ms[0].contorno) * area(ms[1].contorno)) + area(ms[1].contorno));
  verdade("perfil de arquivo com NACA: volume perto do tronco", Math.abs(r.volume / v - 1) < 0.01, pct(r.volume / v - 1, 3));
}

// ---------- fuga aberta com fechada (antes: sólido válido com até 99 % a menos de volume, ou erro) ----------
{
  const ab = (p: string, c: number, z: number): Secao => ({ p, c, z }), fe = (p: string, c: number, z: number): Secao => ({ p, c, z, fuga: "fechado" });
  const casos: [string, Secao[]][] = [
    ["fechada 2412 → aberta 0012", [fe("2412", 200, 0), ab("0012", 200, 300)]],
    ["aberta 4412 → fechada 0009", [ab("4412", 200, 0), fe("0009", 100, 300)]],
    ["fechada, fechada, aberta", [fe("2412", 200, 0), fe("2412", 150, 300), ab("0012", 100, 600)]],
    ["aberta, fechada, aberta", [ab("2412", 200, 0), fe("2412", 150, 300), ab("0012", 100, 600)]],
  ];
  for (const [nome, s] of casos) {
    const r = semGuia(`mista: ${nome}`, s, { mista: true, tolVolume: s.length > 2 ? 1e-3 : 1e-4 });
    verdade(`mista: ${nome}: um aviso com a abertura`, r.avisos.length === 1 && r.avisos[0].includes("aberta em 0,1 mm"), r.avisos.join(" | "));
  }
}

// ---------- com guia ou linha de centro ----------
{
  const secoes: Secao[] = [{ p: "2412", c: 200, z: 0 }, { p: "2412", c: 100, z: 300 }];
  /** deformação dita no aviso, em % da corda */
  const dita = (a: string[]) => Number(/em até ([\d,]+) % da corda/.exec(a.join(" "))?.[1].replace(",", ".") ?? NaN);
  const guiado = (nome: string, x: (e: FeatureEsboco) => Partial<FeatureLoft>, c: FeatureEsboco, quem: string) => {
    const ms = secoes.map((s) => montar(s)), r = fazer(ms, x(c), [c]);
    verdade(`${nome}: sólido válido`, r.valida, r.erros);
    verdade(`${nome}: aviso recomenda a Asa`, r.avisos.length === 1 && r.avisos[0].includes(quem) && r.avisos[0].includes("recurso Asa"), r.avisos.join(" | "));
    return { ms, r, dita: dita(r.avisos) };
  };
  const reta = guiado("guia reta no bordo de ataque", (c) => ({ guias: [ref(c)] }), curva("XZ", [0, 0, 0], [0, 0, 300]), "curvas-guia");
  // medida independente: a face da ponta do sólido contra o perfil do esboço
  const noSolido = 100 * Math.max(...reta.ms.map((m) => desvioNaPonta(reta.r.peca!, m)));
  verdade("guia reta: o aviso diz o que se mede no sólido", Math.abs(reta.dita - noSolido) < 0.05, `aviso ${reta.dita} %, sólido ${noSolido.toFixed(3)} %`);
  const torta = guiado("guia quebrada", (c) => ({ guias: [ref(c)] }), curva("XZ", [0, 0, 0], [40, 0, 150], [0, 0, 300]), "curvas-guia");
  verdade("guia quebrada: a forma do meio também conta", torta.dita > 2 * reta.dita, `${torta.dita} % contra ${reta.dita} %`);
  const inclinada = guiado("linha de centro inclinada", (c) => ({ linhaCentro: [ref(c)] }), curva("XZ", [80, 0, 0], [40, 0, 300]), "linha de centro");
  // seções normais à linha: a ponta gira atan(40/300) = 7,6° e sai do plano do esboço
  verdade("linha de centro inclinada: conta a seção fora do plano do esboço", inclinada.dita > 5, `${inclinada.dita} %`);

  // perfis comuns com guia continuam sem aviso
  const circulo = (raio: number, z: number) => {
    const e = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: z }), c = novoId();
    e.pontos.push({ id: c, x: 0, y: 0 });
    e.geos.push({ id: novoId(), tipo: "circulo", c, r: raio });
    return e;
  };
  const a = circulo(20, 0), b = circulo(20, 60), g = curva("XZ", [20, 0, 0], [20, 0, 60]);
  const r = regenerar([a, b, g, { ...novaFeature("loft", 1), perfis: [ref(a), ref(b)], guias: [ref(g)] } as Feature]);
  verdade("círculos com guia: sem erro e sem aviso", !r.erros.length && !r.avisos?.length, [...r.erros, ...(r.avisos ?? [])].map((x) => x.mensagem).join(" | "));

  verdade("limite de 0,1 % da corda", avisoDeformacao(0.0009, true, false) === null && avisoDeformacao(0.001, true, false) === null && !!avisoDeformacao(0.0012, true, false)?.includes("0,12 %"));
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nLoft com perfis: tudo certo");
process.exit(falhas ? 1 : 0);
