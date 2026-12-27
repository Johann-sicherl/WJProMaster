// Teste das superfícies com fenda da Asa: flap com fenda, Fowler, slot e slat (src/aeronave/fenda.ts,
// src/aeronave/superficies.ts, src/kernel/superficies.ts). A fresta é medida no kernel só contra o berço, o teto e o
// lábio, sem as paredes dos lados: elas ficam sempre à folga pedida e esconderiam o nariz.
// `tsx scripts/teste-fenda.ts <texto>` roda só os casos com o texto no nome (dá para rodar vários ao mesmo tempo).
import opencascade from "replicad-opencascadejs";
import { makeCompound, measureDistanceBetween, setOC, type AnyShape, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { perfilNaca } from "../src/aerofolios/perfil";
import { idEstacao, montarAsa, paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { envoltoria, prepararSuperficies } from "../src/aeronave/superficies";
import type { Superficie, TipoSuperficie } from "../src/aeronave/tipos";
import type { EstacaoAsa, ParamAsa } from "../src/model";
import { solidoAsa, type FaceDaAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { listarSolidos } from "../src/kernel/topologia";
import { cortarAsa, defletir, type AsaCortada } from "../src/kernel/superficies";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

const filtro = process.argv[2] ?? "";
let falhas = 0;
const inicio = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}

type Linha = Partial<EstacaoAsa> & { corda: number; posicao: number; naca?: string };
function asa(linhas: Linha[], superficies: Superficie[], geral: Partial<ParamAsa> = {}): ParamAsa {
  const f = { ...paramAsaPadrao(), inteira: false, ...geral, superficies }, base = f.estacoes[0];
  f.estacoes = [];
  linhas.forEach(({ naca = "2412", ...l }) => {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  });
  return f;
}
const sup = (id: number, tipo: TipoSuperficie, de: number, ate: number, mais: Partial<Superficie> = {}): Superficie =>
  ({ id, tipo, de, ate, corda: tipo.startsWith("flap") ? 30 : 15, folga: 0.5, deflexao: 0, ladoOposto: "igual", ...mais });
const boa = (s: Shape3D) => verificar(s).valida && listarSolidos(s).length === 1;
const texto = (l: { motivo: string }[]) => l.map((f) => f.motivo).join(" | ");
const n2 = (l: number[]) => l.map((v) => v.toFixed(2)).join(" · ");

const FRESTA = ["berco", "teto", "labio"], FRENTE = ["bercoFrente", "tetoFrente", "labioFrente"], LADOS = ["paredeRaiz", "paredePonta"];
const juntar = (l: FaceDaAsa[]): AnyShape => makeCompound(l.map((f) => f.face.clone()));
/** Faces `prefixo:papel` de uma lista. */
const faces = (l: FaceDaAsa[], prefixo: string, papeis: string[]) => l.filter((f) => papeis.some((x) => f.entidade === `${prefixo}:${x}`));

/** Corta, confere sólidos e volumes e mede cada fresta em `passos` + 1 posições. `avisa` = o único aviso esperado. */
function conferir(nome: string, p: ParamAsa, passos = 6, avisa?: RegExp): AsaCortada | undefined {
  if (!nome.includes(filtro)) return undefined;
  const a = solidoAsa({ ...p, pose: undefined }), antes = volumeFino(a.solido), t = performance.now(), c = cortarAsa(p, a), ms = performance.now() - t;
  const lista = p.superficies as Superficie[], comMovel = lista.filter((s) => s.tipo !== "slot").length * (p.inteira ? 2 : 1);
  verdade(`${nome}: ${comMovel} móveis, nenhuma falha ${avisa ? "e um aviso" : "nem aviso"}`, c.moveis.length === comMovel && !c.falhas.length && c.avisos.length === (avisa ? 1 : 0) && (!avisa || avisa.test(c.avisos[0])), `(${ms.toFixed(0)} ms) ${texto(c.falhas)} ${c.avisos.join(" | ")}`);
  verdade(`${nome}: asa e móveis válidas, um corpo cada`, [c.solido, ...c.moveis.map((m) => m.solido)].every(boa));
  // a folga teórica vem das áreas dos cortes: conta independente das booleanas
  const soma = (l: { volumeAbertura: number; volumeMovel: number }[]) => l.reduce((s, x) => s + x.volumeAbertura - x.volumeMovel, 0);
  const slots = prepararSuperficies(envoltoria(p, montarAsa(p)), lista, p.inteira).prontas.filter((x) => x.fixa);
  const folga = soma(c.moveis.map((m) => m.geometria)) + soma(slots) * (p.inteira ? 2 : 1);
  const falta = volumeFino(c.solido) + c.moveis.reduce((s, m) => s + volumeFino(m.solido), 0) + folga - antes;
  // na suave o slot não tem de onde tirar a conta: o motor só devolve a geometria das móveis
  if (p.transicao !== "suave" || !lista.some((s) => s.tipo === "slot")) verdade(`${nome}: asa cortada + móveis + folga = asa inteira`, Math.abs(falta) < 2e-4 * antes, `(sobra ${falta.toFixed(1)} de ${antes.toFixed(0)} mm³; folga ${folga.toFixed(0)})`);
  for (const s of lista.filter((x) => x.tipo === "slot")) {
    const d = measureDistanceBetween(juntar(faces(c.faces, `slot${s.id}`, FRESTA)), juntar(faces(c.faces, `slot${s.id}`, FRENTE)));
    verdade(`${nome}: fresta do slot ${s.id} a ± 0,05 mm da pedida`, Math.abs(d - s.folga) < 0.05, `(${d.toFixed(3)} mm)`);
  }
  for (const m of c.moveis.filter((x) => x.geometria.movimento)) {
    const { sup: s, faixa, posicao } = m.geometria, vao = faces(c.faces, m.prefixo, FRESTA), papeis = new Set(vao.map((f) => f.entidade));
    verdade(`${nome}: ${m.prefixo} tem berço, teto e lábio na asa e nariz, teto e lábio na móvel`, papeis.size === 3 && new Set(faces(m.faces, m.prefixo, ["nariz", "teto", "labio"]).map((f) => f.entidade)).size === 3);
    // o espelho dá o mesmo: mede só as posições das pontas
    const ks = m.espelhada ? [0, passos] : Array.from({ length: passos + 1 }, (_, k) => k), ab = juntar(vao), lados = faces(c.faces, m.prefixo, LADOS);
    const giradas = ks.map((k) => defletir(p, m, 1, (faixa[1] * k) / passos).solido), d = giradas.map((x) => measureDistanceBetween(x, ab));
    verdade(`${nome}: ${m.prefixo} fechada, nariz a ± 0,05 mm da folga`, Math.abs(d[0] - s.folga) < 0.05, `(${d[0].toFixed(3)} mm)`);
    verdade(`${nome}: ${m.prefixo} mantém a folga em ${ks.length} posições`, Math.min(...d) > 0.95 * s.folga, `(${n2(d)} mm)`);
    const ladosD = lados.length ? giradas.map((x) => measureDistanceBetween(x, juntar(lados))) : [];
    if (ladosD.length) verdade(`${nome}: ${m.prefixo} livre das paredes dos lados`, Math.min(...ladosD) > 0.95 * s.folga, `(${n2(ladosD)} mm)`);
    // quanto ela passa da raiz ou da ponta, medido, é o que o aviso diz
    const zs = giradas.flatMap((x) => x.mesh({ tolerance: 0.05, angularTolerance: 0.2 }).vertices.filter((_, i) => i % 3 === 2)), semi = p.estacoes[p.estacoes.length - 1].posicao;
    const fora = Math.max(...(p.inteira ? [] : [zs.reduce((q, z) => Math.max(q, -z), 0)]), p.ponta === "reta" ? zs.reduce((q, z) => Math.max(q, Math.abs(z) - semi), 0) : 0);
    const dito = Number(/passa ([\d,]+) mm/.exec(c.avisos.join(" "))?.[1].replace(",", ".") ?? 0);
    verdade(`${nome}: ${m.prefixo} passa da raiz ou da ponta o que o aviso diz`, dito ? Math.abs(fora - dito) < 0.2 : fora < 1.1, `(${fora.toFixed(2)} mm; aviso ${dito})`);
    // a fresta calculada nos cortes é a que o kernel mede
    const calc = posicao!.frestas, medidas = [d[0], d[ks.indexOf(passos / 2)] ?? calc[1], d[d.length - 1]];
    verdade(`${nome}: ${m.prefixo} fresta calculada = medida`, calc.every((v, i) => Math.abs(v - medidas[i]) < 0.05 + 0.05 * v), `(calculada ${n2(calc)}; medida ${n2(medidas)})`);
  }
  // móveis encostadas (vizinhas ou o espelho na raiz): cada uma pode estar em qualquer ponta do curso
  c.moveis.forEach((m, i) => c.moveis.slice(0, i).forEach((o) => {
    const [a, b] = [m, o].map((x) => [0, x.geometria.faixa[1]].map((g) => defletir(p, x, 1, g).solido));
    const d = a.flatMap((x) => b.map((y) => measureDistanceBetween(x, y)));
    if (d[0] < 10) verdade(`${nome}: ${o.prefixo} e ${m.prefixo} não se tocam`, Math.min(...d) > 0.95 * Math.min(m.geometria.sup.folga, o.geometria.sup.folga), `(${n2(d)} mm)`);
  }));
  return c;
}

const reta: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 20 }];

// ---------- cada tipo na asa simples ----------
for (const tipo of ["flapFenda", "flapFowler", "slat", "slot"] as const) conferir(tipo, asa(reta, [sup(1, tipo, 50, 250)]), 8);

// ---------- casos difíceis ----------
const flecha: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 220 }];
const inversa: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: -120 }];
const torcida: Linha[] = [{ corda: 200, posicao: 0, torcao: 3 }, { corda: 120, posicao: 500, recuo: 20, altura: 70, torcao: -4 }];
const tres: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 180, posicao: 250, recuo: 8, altura: 5 }, { corda: 120, posicao: 500, recuo: 40, altura: 25, naca: "0012" }];
for (const tipo of ["flapFenda", "flapFowler", "slat", "slot"] as const) {
  conferir(`flecha ${tipo}`, asa(flecha, [sup(1, tipo, 80, 300)]), 4);
  conferir(`torcida ${tipo}`, asa(torcida, [sup(1, tipo, 60, 440)]), 4);
  conferir(`raiz ${tipo}`, asa(reta, [sup(1, tipo, 0, 200)]), 4);
  conferir(`flecharaiz ${tipo}`, asa(flecha, [sup(1, tipo, 0, 200)]), 4, tipo.startsWith("flap") ? /da raiz/ : undefined);
  conferir(`inversaraiz ${tipo}`, asa(inversa, [sup(1, tipo, 0, 200)]), 4, /flapFenda|slat/.test(tipo) ? /da raiz/ : undefined);
  conferir(`inversaponta ${tipo}`, asa(inversa, [sup(1, tipo, 300, 500)]), 4, tipo.startsWith("flap") ? /da ponta/ : undefined);
  conferir(`flechaponta ${tipo}`, asa(flecha, [sup(1, tipo, 300, 500)]), 4, tipo === "slat" ? /da ponta/ : undefined);
  conferir(`ponta ${tipo}`, asa(reta, [sup(1, tipo, 300, 500)]), 4, tipo === "flapFowler" ? /da ponta/ : undefined);
}

console.log(`${falhas ? `${falhas} FALHA(S)` : "tudo ok"} em ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
if (falhas) process.exit(1);
