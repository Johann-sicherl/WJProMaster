// Teste do motor das superfícies simples da Asa (src/aeronave/superficies.ts, src/kernel/superficies.ts): critérios 5
// e 7 de docs/funcional/aeronave.md §5. Volume (asa cortada + móveis + folga = asa inteira), folga a ± 0,05 mm,
// interferência em toda a faixa, asa afilada, enflechada, com diedro e torção, recusas e nomes de faces.
import opencascade from "replicad-opencascadejs";
import { makeCompound, measureDistanceBetween, setOC, type AnyShape, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { perfilNaca } from "../src/aerofolios/perfil";
import { idEstacao, montarAsa, paramAsaPadrao, usarPerfil } from "../src/aerofolios/asa";
import { deflexaoOposta, envoltoria, prepararSuperficies } from "../src/aeronave/superficies";
import type { Superficie, TipoSuperficie } from "../src/aeronave/tipos";
import type { EstacaoAsa, ParamAsa } from "../src/model";
import { solidoAsa } from "../src/kernel/asa";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { listarSolidos } from "../src/kernel/topologia";
import { cortarAsa, defletir, type AsaCortada, type MovelFechada } from "../src/kernel/superficies";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
const inicio = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}

type Linha = Partial<EstacaoAsa> & { corda: number; posicao: number; naca?: string };
function asa(linhas: Linha[], superficies: Superficie[], geral: Partial<ParamAsa> = {}): ParamAsa {
  const f = { ...paramAsaPadrao(), ...geral, superficies }, base = f.estacoes[0];
  f.estacoes = [];
  linhas.forEach(({ naca = "2412", ...l }) => {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  });
  return f;
}
const sup = (id: number, tipo: TipoSuperficie, de: number, ate: number, mais: Partial<Superficie> = {}): Superficie =>
  ({ id, tipo, de, ate, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: tipo === "aileron" ? "contrario" : "igual", ...mais });

const boa = (s: Shape3D) => verificar(s).valida && listarSolidos(s).length === 1;
const texto = (l: { motivo: string }[]) => l.map((f) => f.motivo).join(" | ");

/** Berço, paredes e teto da abertura da móvel. Para tocar a asa, a móvel precisa cruzar uma destas faces ou as bordas
 *  delas; medir só contra elas é ~10 vezes mais rápido que contra a asa inteira (conferida à parte, no curso livre). */
const abertura = (c: AsaCortada, m: MovelFechada): AnyShape => makeCompound(c.faces.filter((f) => f.entidade.startsWith(`${m.prefixo}:`)).map((f) => f.face.clone()));

/** Corta, confere sólidos, volumes e folga, e varre a faixa de deflexão de cada móvel. */
function conferir(nome: string, p: ParamAsa, n: number, passos = 2): AsaCortada {
  const a = solidoAsa({ ...p, pose: undefined }), antes = volumeFino(a.solido), t = performance.now(), c = cortarAsa(p, a), ms = performance.now() - t;
  verdade(`${nome}: ${n} móveis, nenhuma falha`, c.moveis.length === n && !c.falhas.length, `(${ms.toFixed(0)} ms) ${texto(c.falhas)}`);
  verdade(`${nome}: asa e móveis válidas, um corpo cada`, [c.solido, ...c.moveis.map((m) => m.solido)].every(boa));
  // a folga teórica vem das áreas dos cortes: conta independente das booleanas
  const moveis = c.moveis.reduce((s, m) => s + volumeFino(m.solido), 0), folga = c.moveis.reduce((s, m) => s + m.geometria.volumeAbertura - m.geometria.volumeMovel, 0);
  const falta = volumeFino(c.solido) + moveis + folga - antes;
  verdade(`${nome}: asa cortada + móveis + folga = asa inteira`, Math.abs(falta) < 2e-4 * antes, `(sobra ${falta.toFixed(1)} de ${antes.toFixed(0)} mm³; folga ${folga.toFixed(0)})`);
  let pior = 0, menor = Infinity, entreElas = Infinity;
  const giradas = new Map<MovelFechada, Shape3D[]>();
  for (const m of c.moveis) {
    const ab = abertura(c, m);
    pior = Math.max(pior, Math.abs(measureDistanceBetween(m.solido, ab) - m.geometria.sup.folga));
    const [g0, g1] = m.geometria.faixa, lista: Shape3D[] = [];
    for (let k = 0; k <= passos; k++) lista.push(defletir(p, m, 1, g0 + ((g1 - g0) * k) / passos).solido);
    giradas.set(m, lista);
    // o espelho dá o mesmo: basta um lado contra a asa
    const medidas = m.espelhada ? [] : lista.map((s) => measureDistanceBetween(s, ab) / m.geometria.sup.folga);
    if (medidas.some((v) => v < 0.95)) console.log(`     ${m.prefixo}: ${medidas.map((v) => v.toFixed(3)).join(" ")}`);
    menor = Math.min(menor, ...medidas);
  }
  // só quem está perto: com as caixas a mais de 5 mm não há o que medir
  const caixas = (m: MovelFechada) => giradas.get(m)!.map((s) => s.boundingBox.bounds);
  const longe = (x: MovelFechada, y: MovelFechada) => [0, 1, 2].some((k) => {
    const [a, b] = [caixas(x), caixas(y)], lim = (l: typeof a, j: 0 | 1) => l.map((q) => q[j][k]);
    return Math.min(...lim(a, 0)) > Math.max(...lim(b, 1)) + 5 || Math.min(...lim(b, 0)) > Math.max(...lim(a, 1)) + 5;
  });
  c.moveis.forEach((x, i) => c.moveis.slice(i + 1).forEach((y) => {
    if (longe(x, y)) return;
    for (const a1 of [giradas.get(x)![0], giradas.get(x)!.at(-1)!]) for (const b1 of [giradas.get(y)![0], giradas.get(y)!.at(-1)!]) entreElas = Math.min(entreElas, measureDistanceBetween(a1, b1));
  }));
  verdade(`${nome}: folga pedida a ± 0,05 mm, fechada`, pior < 0.05, `(pior desvio ${pior.toFixed(4)} mm)`);
  verdade(`${nome}: folga mantida em toda a faixa`, menor > 0.95, `(menor ${(100 * menor).toFixed(1)} % da pedida)`);
  if (c.moveis.length > 1) verdade(`${nome}: móveis não se encostam nos extremos`, entreElas > 0.1, `(menor distância ${entreElas === Infinity ? "> 5" : entreElas.toFixed(2)} mm)`);
  return c;
}

const reta: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 20 }];
/** afilada, enflechada, com diedro, torção e perfil mudando */
const dificil: Linha[] = [{ corda: 220, posicao: 0 }, { corda: 170, posicao: 300, recuo: 60, altura: 20, torcao: -1 }, { corda: 100, posicao: 700, recuo: 170, altura: 70, torcao: -4, naca: "0010" }];

// ---------- cada tipo ----------
{
  const c = conferir("flap e aileron encostados, cordas diferentes", asa(reta, [sup(1, "flap", 50, 250, { corda: 30, deflexao: 20 }), sup(2, "aileron", 250, 450, { deflexao: 15 })]), 4, 4);
  verdade("aileron do outro lado ao contrário, flap igual", c.moveis.map((m) => m.deflexao).join() === "20,20,15,-15", c.moveis.map((m) => `${m.prefixo} ${m.deflexao}°`).join(", "));
  // fuga para baixo com deflexão positiva
  const y = (m: MovelFechada) => defletir(paramAsaPadrao(), m).solido.boundingBox.bounds[0][1] - m.solido.boundingBox.bounds[0][1];
  verdade("positivo desce a fuga; o aileron espelhado sobe", y(c.moveis[0]) < -10 && y(c.moveis[1]) < -10 && y(c.moveis[2]) < -5 && y(c.moveis[3]) > -1);
  const nomes = c.moveis[0].faces.map((f) => f.entidade).join(" ");
  verdade("faces da móvel com nome", nomes === "flap1:extradorso2 flap1:fuga2 flap1:intradorso2 flap1:nariz flap1:ladoRaiz flap1:ladoPonta", nomes);
  verdade("todas as faces da asa e das móveis têm nome", c.solido.faces.length === c.faces.length && c.moveis.every((m) => m.solido.faces.length === m.faces.length));
}
conferir("profundor de ponta a ponta com diedro", asa([{ corda: 100, posicao: 0, naca: "0009" }, { corda: 70, posicao: 200, recuo: 20, altura: 15, naca: "0009" }], [sup(1, "profundor", 0, 200, { corda: 35 })]), 2);
{
  const p = asa([{ corda: 150, posicao: 0, naca: "0009" }, { corda: 90, posicao: 180, recuo: 50, naca: "0009" }], [sup(1, "leme", 20, 180, { corda: 40, deflexao: 20 })], { vertical: true, inteira: false });
  const c = conferir("leme na deriva", p, 1);
  const caixa = c.moveis[0].solido.boundingBox.bounds;
  verdade("leme em pé", caixa[1][1] > 175 && Math.abs(caixa[1][2]) < 10);
}
{
  const p = asa(reta, [sup(1, "flapBipartido", 50, 250, { deflexao: 40 }), sup(2, "freio", 260, 420, { corda: 12, deflexao: 60, ladoOposto: "contrario" })]);
  const c = conferir("bipartido e freio", p, 4);
  const y = (i: number, k: 0 | 1) => defletir(p, c.moveis[i]).solido.boundingBox.bounds[k][1] - c.moveis[i].solido.boundingBox.bounds[k][1];
  verdade("bipartido abre para baixo, freio para cima; freio ao contrário fica fechado do outro lado", y(0, 0) < -10 && y(2, 1) > 5 && c.moveis[3].deflexao === 0);
  verdade("faces da chapa", ["nariz", "dentro", "fim"].every((x) => c.moveis[0].faces.some((f) => f.entidade === `flapBipartido1:${x}`) && c.moveis[2].faces.some((f) => f.entidade === `freio2:${x}`))
    && ["berco", "teto", "fundo"].every((x) => c.faces.some((f) => f.entidade === `freio2E:${x}`)));
}

// ---------- asa difícil: enflechada, diedro, torção, incidência ----------
conferir("asa difícil, 3 superfícies", asa(dificil, [sup(1, "flap", 0, 300, { folga: 0.3 }), sup(2, "aileron", 300, 650, { corda: 22, folga: 0.3 }), sup(3, "freio", 80, 250, { corda: 10, posicao: 55, folga: 0.3 })], { incidencia: 3 }), 6);
conferir("ponta arredondada e trecho por cima da estação", asa([{ corda: 200, posicao: 0 }, { corda: 160, posicao: 250, recuo: 10 }, { corda: 118, posicao: 500, recuo: 22 }], [sup(1, "aileron", 150, 500, { folga: 1 })], { ponta: "arredondada", inteira: false }), 1);
conferir("transição suave", asa(dificil.map((l) => ({ ...l, altura: 0 })), [sup(1, "aileron", 350, 550)], { transicao: "suave", inteira: false }), 1);

// ---------- curso livre calculado × kernel ----------
{
  const p = asa(reta, [sup(1, "aileron", 100, 300)], { inteira: false }), c = cortarAsa(p, solidoAsa(p)), m = c.moveis[0], [a, b] = m.geometria.livre;
  const d = (g: number) => measureDistanceBetween(defletir(p, m, 1, g).solido, c.solido);
  verdade("curso livre calculado = contato no kernel, a menos de 1°", d(a + 1) > 0 && d(b - 1) > 0 && d(a - 1) < 1e-3 && d(b + 1) < 1e-3, `(${a.toFixed(1)}° a ${b.toFixed(1)}°)`);
}

// ---------- recusas (só as contas) ----------
{
  const tabela = (l: Superficie[], linhas = reta, geral: Partial<ParamAsa> = {}) => {
    const p = asa(linhas, l, geral);
    return prepararSuperficies(envoltoria(p, montarAsa(p)), l, p.inteira);
  };
  const recusa = (nome: string, r: ReturnType<typeof tabela>, id: number, ...t: string[]) =>
    verdade(`recusa: ${nome}`, r.falhas.length === 1 && r.falhas[0].id === id && t.every((x) => r.falhas[0].motivo.includes(x)), `→ "${texto(r.falhas)}"`);
  const F = sup(1, "flap", 50, 250);
  const r = tabela([F, sup(2, "aileron", 200, 450)]);
  recusa("trecho sobreposto diz onde e com qual", r, 2, "flap 1", "200 mm a 250 mm");
  verdade("sobreposta sai, a outra fica", r.prontas.length === 1 && r.prontas[0].sup.id === 1);
  recusa("fora da envergadura", tabela([F, sup(2, "aileron", 300, 520)]), 2, "520 mm", "500 mm");
  recusa("antes da raiz", tabela([sup(1, "flap", -10, 200)]), 1, "antes da raiz");
  recusa("trecho curto ou invertido", tabela([sup(1, "flap", 200, 100)]), 1, "curto demais");
  recusa("folga zero", tabela([sup(1, "flap", 50, 250, { folga: 0 })]), 1, "0,1 mm");
  recusa("deflexão fora do limite", tabela([sup(1, "flapBipartido", 50, 250, { deflexao: -10 })]), 1, "0° a 60°");
  recusa("medida que não é número", tabela([sup(1, "flap", 50, NaN)]), 1, "não é número");
  recusa("número repetido", tabela([F, sup(1, "aileron", 300, 400)]), 1, "este número");
  recusa("tipo desconhecido (arquivo de versão mais nova)", tabela([sup(1, "flapDuplo" as TipoSuperficie, 50, 250)]), 1, "não está disponível");
  recusa("freio por cima do nariz do flap", tabela([F, sup(2, "freio", 60, 200, { corda: 20 })]), 2, "mesmo lugar", "flap 1");
  recusa("perfil fino demais para a chapa", tabela([sup(1, "flapBipartido", 10, 90, { corda: 20 })], [{ corda: 40, posicao: 0, naca: "0008" }, { corda: 40, posicao: 100, naca: "0008" }]), 1, "fino demais");
  recusa("canto além da raiz na asa enflechada", tabela([sup(1, "flap", 3, 200)], [{ corda: 200, posicao: 0 }, { corda: 200, posicao: 500, recuo: 250 }]), 1, "além da raiz", "Comece em 0");
  recusa("quebra forte no meio do trecho", tabela([sup(1, "aileron", 100, 400)], [{ corda: 200, posicao: 0 }, { corda: 200, posicao: 250 }, { corda: 200, posicao: 500, altura: 80 }]), 1, "Divida em duas");
  verdade("freio na frente do flap, no mesmo trecho, cabe", tabela([F, sup(2, "freio", 60, 200, { corda: 10, posicao: 55 })]).prontas.length === 2);
  const g = tabela([sup(1, "flap", 50, 250, { deflexao: 60 })]).prontas[0];
  verdade("deflexão além da faixa do tipo: o nariz cresce e continua livre", g.livre[1] > 60 && g.faixa[1] === 60 && !g.avisos.length, `(livre até ${g.livre[1].toFixed(0)}°)`);
  verdade("oposto", deflexaoOposta(sup(1, "aileron", 0, 1, { deflexao: 10 })) === -10 && Object.is(deflexaoOposta(sup(1, "aileron", 0, 1)), 0) && deflexaoOposta(sup(1, "flap", 0, 1, { deflexao: 10 })) === 10);
}

// ---------- erro isolado, nomes que resistem ----------
{
  const p = asa(reta, [sup(1, "flap", 50, 200), sup(2, "aileron", 100, 300), sup(3, "aileron", 300, 450)], { inteira: false }), a = solidoAsa(p), c = cortarAsa(p, a);
  verdade("uma recusada: a asa e as outras saem", c.moveis.map((m) => m.prefixo).join() === "flap1,aileron3" && boa(c.solido) && c.falhas.length === 1, texto(c.falhas));
  const q = { ...p, superficies: [sup(1, "flap", 60, 220, { corda: 28, folga: 0.8 }), p.superficies![2]] }, d = cortarAsa(q, a);
  const nomes = (x: AsaCortada) => [x.faces, ...x.moveis.map((m) => m.faces)].map((l) => l.map((f) => f.entidade).sort().join(" ")).join("\n");
  verdade("mudar trecho, corda e folga mantém os nomes das faces", nomes(c) === nomes(d));
  // falha forçada no kernel: a asa entregue é outra, sem o trecho do aileron 3
  const menor = { ...p, estacoes: [p.estacoes[0], { ...p.estacoes[1], corda: 168, recuo: 8, posicao: 200 }] };
  const e = cortarAsa(p, solidoAsa({ ...menor, superficies: undefined }));
  verdade("falha no kernel: a superfície sai com o motivo e a outra fica", e.moveis.map((m) => m.prefixo).join() === "flap1" && boa(e.solido) && e.falhas.some((f) => f.id === 3 && f.motivo.includes("kernel")), texto(e.falhas));
  const semNada = { ...p, superficies: undefined }, s = cortarAsa(semNada, a);
  verdade("sem superfícies: a mesma asa", s.solido === a.solido && s.faces === a.faces && !s.moveis.length);
}

console.log(`${falhas ? `${falhas} FALHA(S)` : "tudo ok"} em ${((performance.now() - inicio) / 1000).toFixed(1)} s`);
if (falhas) process.exit(1);
