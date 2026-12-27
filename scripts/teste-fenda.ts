// Teste das superfícies com fenda da Asa: flap com fenda, Fowler, slot e slat (src/aeronave/fenda.ts,
// src/aeronave/superficies.ts, src/kernel/superficies.ts). A fresta é medida no kernel só contra o berço, o teto e o
// lábio, sem as paredes dos lados: elas ficam sempre à folga pedida e esconderiam o nariz.
// `tsx scripts/teste-fenda.ts <texto>` roda só os casos com o texto no nome (dá para rodar vários ao mesmo tempo).
import opencascade from "replicad-opencascadejs";
import { getOC, makeCompound, measureDistanceBetween, setOC, type AnyShape, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { perfilNaca } from "../src/aerofolios/perfil";
import { idEstacao, montarAsa, paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { envoltoria, giro, nomeSuperficie, prepararSuperficies, tituloSuperficie } from "../src/aeronave/superficies";
import type { Superficie, TipoSuperficie } from "../src/aeronave/tipos";
import type { EstacaoAsa, ParamAsa } from "../src/model";
import { solidoAsa, type FaceDaAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { listarSolidos } from "../src/kernel/topologia";
import { cortarAsa, defletir, type AsaCortada, type MovelFechada } from "../src/kernel/superficies";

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

/** Corta, confere sólidos e volumes e mede cada fresta em `passos` + 1 posições. `avisam` = superfícies que avisam de propósito. */
function conferir(nome: string, p: ParamAsa, passos = 6, avisam: string[] = []): AsaCortada | undefined {
  if (!nome.includes(filtro)) return undefined;
  const a = solidoAsa({ ...p, pose: undefined }), antes = volumeFino(a.solido), t = performance.now(), c = cortarAsa(p, a), ms = performance.now() - t;
  const lista = p.superficies as Superficie[], comMovel = lista.filter((s) => s.tipo !== "slot").length * (p.inteira ? 2 : 1);
  verdade(`${nome}: ${comMovel} móveis, nenhuma falha, ${avisam.length || "nenhum"} aviso`, c.moveis.length === comMovel && !c.falhas.length && c.avisos.length === avisam.length && avisam.every((a) => c.avisos.some((x) => x.startsWith(a))), `(${ms.toFixed(0)} ms) ${texto(c.falhas)} ${c.avisos.join(" | ")}`);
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
    const dito = Number(/passa ([\d,]+) mm/.exec(c.avisos.find((x) => x.startsWith(tituloSuperficie(s))) ?? "")?.[1].replace(",", ".") ?? 0);
    verdade(`${nome}: ${m.prefixo} passa da raiz ou da ponta o que o aviso diz`, dito ? Math.abs(fora - dito) < 0.2 : fora < 1.1, `(${fora.toFixed(2)} mm; aviso ${dito})`);
    // a fresta calculada nos cortes é a que o kernel mede
    const calc = posicao!.frestas, medidas = [d[0], d[ks.indexOf(passos / 2)] ?? calc[1], d[d.length - 1]];
    verdade(`${nome}: ${m.prefixo} fresta calculada = medida`, calc.every((v, i) => Math.abs(v - medidas[i]) < 0.05 + 0.05 * v), `(calculada ${n2(calc)}; medida ${n2(medidas)})`);
  }
  // móveis encostadas (vizinhas ou o espelho na raiz): cada uma pode estar em qualquer ponta do curso
  const encostadas = (x: MovelFechada, y: MovelFechada) => {
    const [a, b] = [x.geometria, y.geometria];
    return a.tipo.frente === b.tipo.frente && (x.espelhada === y.espelhada ? a.sup.de === b.sup.ate || a.sup.ate === b.sup.de : !a.sup.de && !b.sup.de);
  };
  c.moveis.forEach((m, i) => c.moveis.slice(0, i).filter((o) => encostadas(m, o)).forEach((o) => {
    const [a, b] = [m, o].map((x) => [0, x.geometria.faixa[1]].map((g) => defletir(p, x, 1, g).solido));
    const d = a.flatMap((x) => b.map((y) => measureDistanceBetween(x, y)));
    verdade(`${nome}: ${o.prefixo} e ${m.prefixo} não se tocam`, Math.min(...d) > 0.95 * Math.min(m.geometria.sup.folga, o.geometria.sup.folga), `(${n2(d)} mm)`);
  }));
  return c;
}

const reta: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 20 }];

// ---------- cada tipo na asa simples ----------
for (const tipo of ["flapFenda", "flapFowler", "slat", "slot"] as const) conferir(`simples ${tipo}`, asa(reta, [sup(1, tipo, 50, 250)]), tipo === "flapFowler" ? 8 : 4);

// ---------- casos difíceis ----------
const flecha: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 220 }];
const inversa: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: -120 }];
const torcida: Linha[] = [{ corda: 200, posicao: 0, torcao: 3 }, { corda: 120, posicao: 500, recuo: 20, altura: 70, torcao: -4 }];
const tres: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 180, posicao: 250, recuo: 8, altura: 5 }, { corda: 120, posicao: 500, recuo: 40, altura: 25, naca: "0012" }];
// a móvel anda na perpendicular da articulação: na flecha o flap entra na raiz e o slat sai na ponta
conferir("flecha", asa(flecha, [sup(1, "flapFowler", 0, 200), sup(2, "flapFenda", 230, 420), sup(3, "slat", 300, 500)]), 4, ["Flap Fowler 1", "Slat 3"]);
conferir("flecha inversa", asa(inversa, [sup(1, "flapFowler", 300, 500), sup(2, "slot", 80, 260)]), 2, ["Flap Fowler 1"]);
conferir("torção e diedro", asa(torcida, [sup(1, "flapFowler", 60, 440), sup(2, "slat", 60, 440)]), 2);
conferir("ponta arredondada", asa(reta, [sup(1, "flapFenda", 0, 180), sup(2, "flapFenda", 300, 500), sup(3, "slat", 300, 500)], { ponta: "arredondada" }), 2);
conferir("suave", asa(tres, [sup(1, "flapFowler", 100, 240), sup(2, "slat", 280, 460)], { transicao: "suave" }), 2);
// os dois lados andam um contra o outro na raiz, e o degrau do Fowler sai do perfil atrás do bordo de fuga
conferir("espelho", asa(flecha.map((l, i) => ({ ...l, altura: 70 * i })), [sup(1, "flapFowler", 0, 200), sup(2, "slot", 150, 350)], { inteira: true }), 2);
conferir("vizinhas", asa(flecha, [sup(1, "flapFenda", 60, 200), sup(2, "flapFowler", 200, 380), sup(3, "aileron", 380, 500), sup(4, "slat", 60, 200), sup(5, "slat", 200, 380)]), 2);

// ---------- vizinhas simples com cordas diferentes na flecha: sobrava uma lasca de asa entre elas, encostada nas duas ----------
for (const [linhas, f, a] of [[flecha, 30, 20], [inversa, 20, 35]] as const) {
  const nome = `cordas ${f} e ${a} %`;
  if (!nome.includes(filtro)) continue;
  const p = asa(linhas, [sup(1, "flap", 60, 250, { corda: f }), sup(2, "aileron", 250, 440, { corda: a })]), r = cortarAsa(p, solidoAsa(p));
  const d = r.moveis.map((m) => Math.min(...[0, m.geometria.sup.tipo === "flap" ? 45 : 30].flatMap((g) => [g, -g]).map((g) => measureDistanceBetween(defletir(p, m, 1, g).solido, r.solido))));
  verdade(`${nome}: flap e aileron mantêm a folga da asa em todo o curso`, !r.falhas.length && d.length === 2 && Math.min(...d) > 0.98 * 0.5, `(${n2(d)} mm)`);
}

// ---------- avanço e descida digitados ----------
const digitada = conferir("digitados", asa(reta, [sup(1, "flapFowler", 50, 250, { avanco: 20, descida: 8 }), sup(2, "slat", 50, 250, { avanco: 9, descida: 3 })]), 4);
for (const m of digitada?.moveis ?? []) {
  const { eixo, sup: s, faixa } = m.geometria, o = eixo.origem, d = giro(m.geometria, faixa[1]).map((l, i) => l[0] * o[0] + l[1] * o[1] + l[2] * o[2] + l[3] - o[i]);
  const [x, y] = [eixo.e1, eixo.e2].map((e) => e.reduce((q, v, i) => q + v * d[i], 0));
  verdade(`digitados: ${m.prefixo} estendida, o nariz anda o avanço e a descida pedidos`, Math.abs(x - (s.tipo === "slat" ? -1 : 1) * (s.avanco as number)) < 1e-6 && Math.abs(y + (s.descida as number)) < 1e-6, `(${n2([x, y])} mm)`);
}

// ---------- recusas e sugestões, só a conta ----------
const conta = (linhas: Linha[], ...l: Superficie[]) => { const p = asa(linhas, l); return prepararSuperficies(envoltoria(p, montarAsa(p)), l, false); };
const num = (t: string, re: RegExp) => Number(re.exec(t)?.[1].replace(",", ".").replace("−", "-")); // o menos pode vir dos dois jeitos
if ("recusas".includes(filtro)) {
  const fina = reta.map((l) => ({ ...l, corda: l.corda / 2, naca: "0006" }));
  const recusas: [string, RegExp, Linha[], ...Superficie[]][] = [
    ["perfil fino", /fino demais perto da ponta.*Aumente a espessura/, fina, sup(1, "flapFenda", 50, 450)],
    ["estação no meio", /muda de forma no meio do trecho.*Divida em duas/, tres, sup(1, "flapFenda", 150, 350)],
    ["slot de ponta a ponta", /solta o bordo de ataque/, reta, sup(1, "slot", 0, 500)],
    ["slot com deflexão", /é fixo: não tem deflexão/, reta, sup(1, "slot", 50, 250, { deflexao: 10 })],
    ["Fowler além do limite", /a deflexão vai de 0° a 40°/, reta, sup(1, "flapFowler", 50, 250, { deflexao: 45 })],
    ["canto além da raiz", /além da raiz/, flecha, sup(1, "flapFowler", 10, 200)],
    ["trechos sobrepostos", /ocupa o mesmo lugar que o flap com fenda 1 no trecho de 150 mm a 250 mm/, reta, sup(1, "flapFenda", 50, 250), sup(2, "flapFowler", 150, 350)],
    ["slot e slat juntos", /ocupa o mesmo lugar/, reta, sup(1, "slat", 50, 250), sup(2, "slot", 200, 350)],
    ["avanço demais", /o avanço vai de 1 mm a/, reta, sup(1, "flapFowler", 50, 250, { avanco: 90 })],
    ["descida demais", /a descida vai de/, reta, sup(1, "slat", 50, 250, { avanco: 9, descida: 30 })],
  ];
  for (const [nome, motivo, linhas, ...l] of recusas) {
    const { falhas: f, prontas } = conta(linhas, ...l);
    verdade(`recusas: ${nome}`, f.length === 1 && f[0].id === l[l.length - 1].id && motivo.test(f[0].motivo) && prontas.length === l.length - 1, texto(f));
  }
  // o limite que a recusa diz é aceito
  for (const tipo of ["flapFowler", "slat"] as const) {
    const avanco = num(texto(conta(reta, sup(1, tipo, 50, 250, { avanco: 90 })).falhas), /avanço vai de 1 mm a ([\d,]+)/);
    const descidas = [/descida vai de ([-−\d,]+)/, /descida vai de [-−\d,]+ mm a ([-−\d,]+)/].map((re) => num(texto(conta(reta, sup(1, tipo, 50, 250, { avanco, descida: 99 })).falhas), re));
    const rs = descidas.map((descida) => conta(reta, sup(1, tipo, 50, 250, { avanco, descida })));
    verdade(`recusas: ${tipo} aceita os limites ditos e a fresta só abre`, rs.every(({ falhas: f, prontas: [x] }) => !f.length && !!x && !x.avisos.length && Math.min(...x.posicao!.frestas) > 0.95 * x.sup.folga), `(avanço ${avanco}; descida ${n2(descidas)}; ${rs.map((q) => texto(q.falhas) || n2(q.prontas[0].posicao!.frestas)).join(" | ")})`);
  }
  // mudar o trecho para onde o aviso diz acaba com ele
  for (const [linhas, tipo, de, ate] of [[flecha, "flapFenda", 0, 200], [flecha, "flapFowler", 0, 200], [flecha, "slat", 300, 500], [inversa, "slat", 0, 200], [inversa, "flapFowler", 300, 500], [reta, "flapFowler", 300, 500]] as const) {
    const s = sup(1, tipo, de, ate), a = conta(linhas, s).prontas[0].avisos.join(" "), x = num(a, /(?:partir de|em até) ([\d,]+) mm/), novo = conta(linhas, { ...s, ...(de ? { ate: x } : { de: x }) });
    verdade(`recusas: ${nomeSuperficie(s)} de ${de} a ${ate}, a sugestão do aviso resolve`, x > 0 && !novo.falhas.length && !novo.prontas[0].avisos.length, `(${a} → ${texto(novo.falhas)}${novo.prontas[0]?.avisos ?? ""})`);
  }
}

// ---------- memória ----------
if ("memória".includes(filtro)) {
  setFlagsFromString("--expose-gc");
  const gc = runInNewContext("gc") as () => void, oc = getOC() as any, total = () => oc.wasmMemory.buffer.byteLength / 2 ** 20;
  const p = asa(reta, [sup(1, "flapFowler", 50, 250), sup(2, "slat", 50, 250)]), a = solidoAsa(p);
  let comeco = 0;
  for (let i = 0; i < 10; i++) {
    cortarAsa(p, a);
    gc();
    await new Promise((ok) => setTimeout(ok, 0));
    if (i !== 1) continue;
    const antes = total();
    while (total() === antes) oc.___libc_malloc(2 ** 20); // ocupa o que há livre: o que ficar preso daqui em diante faz o kernel crescer
    comeco = total();
  }
  verdade("memória: 8 cortes seguidos, o kernel cresce menos de 10 MB por corte", total() - comeco < 80, `(${(total() - comeco).toFixed(0)} MB)`);
}

console.log(`${falhas ? `${falhas} FALHA(S)` : "tudo ok"} em ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
if (falhas) process.exit(1);
