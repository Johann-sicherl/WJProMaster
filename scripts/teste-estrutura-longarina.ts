// Longarina da meia asa (E10a, docs/funcional/estrutura-aeronave.md). A referência não usa a conta do módulo: soma a
// carga pedaço a pedaço (o módulo parte do momento em cada ponto) e fórmulas de livro para viga em balanço. Sem kernel.
import { paramAsaPadrao } from "../src/aerofolios/asa";
import { formaDaAsa } from "../src/aeronave/estrutura/forma";
import { calcularLongarina, cordasDaAsa, HIPOTESES_LONGARINA, motivoDeNaoCaber, sugerirTubo, type CargaLongarina, type CordaEm, type TuboLongarina } from "../src/aeronave/estrutura/longarina";
import { ErroEstrutura, tuboPadrao } from "../src/aeronave/estrutura/regras";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, a: number, b: number, rel = 1e-4) => verdade(nome, Math.abs(a - b) <= rel * Math.abs(b), `${a.toPrecision(6)} × ${b.toPrecision(6)}`);
function recusa(nome: string, f: () => unknown, trecho: RegExp) {
  let m = "(não recusou)", nosso = false;
  try { f(); } catch (e) { m = (e as Error).message; nosso = e instanceof ErroEstrutura; }
  verdade(`recusa: ${nome}`, nosso && trecho.test(m), m);
}

const G = 9.80665;
const reta = (s: number, corda = 200): CordaEm[] => [{ y: 0, corda }, { y: s, corda }];
const carga = (x: Partial<CargaLongarina> = {}): CargaLongarina => ({ massaTotal: 1000, fatorCarga: 5, cordas: reta(500), ate: 100, ...x });
// material de mentira, só para a conta: não é valor de catálogo
const tubo = (externo: number, interno: number, x: Partial<TuboLongarina> = {}): TuboLongarina => ({ externo, interno, modulo: 100_000, tensaoAdmissivel: 400, densidade: 1.5, ...x });

/**
 * Referência: a carga em N pedacinhos, cada um uma força pontual em `a`. Momento em y = Σ F·(a − y); ponta de uma viga
 * em balanço com força em `a` = F·a²·(3s − a)/(6EI) (livro). Com o tubo até `fim`, a parte que dobra é só ele: a força
 * de fora chega ao fim como força mais momento.
 */
function referencia(densidade: (y: number) => number, s: number, forca: number, EI: number, fim = s) {
  const N = 200_000, h = s / N;
  let soma = 0, m0 = 0, mFim = 0, ponta = 0;
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) * h, f = densidade(a);
    soma += f; m0 += f * a; if (a > fim) mFim += f * (a - fim);
    if (a <= fim) ponta += (f * a * a * (3 * s - a)) / (6 * EI);
    else { // flecha e giro no fim do tubo, por força F e momento F·(a − fim) aplicados ali
      const k = a - fim, flecha = (fim ** 3 / 3 + (k * fim ** 2) / 2) / EI, giro = (fim ** 2 / 2 + k * fim) / EI;
      ponta += f * (flecha + giro * (s - fim));
    }
  }
  const e = forca / soma;
  return { momento: m0 * e, momentoNoFim: mFim * e, flecha: ponta * e };
}
const elipse = (s: number) => (y: number) => Math.sqrt(1 - (y / s) ** 2);
const cordaEm = (c: CordaEm[]) => (y: number) => { const i = c.findIndex((q) => q.y >= y), a = c[i - 1], b = c[i]; return a.corda + ((b.corda - a.corda) * (y - a.y)) / (b.y - a.y); };
const EI = (t: TuboLongarina) => (t.modulo * Math.PI * (t.externo ** 4 - t.interno ** 4)) / 64;

// ---------- exemplo da especificação (§5): 1 kg, 1 m, n = 5 ----------
for (const [D, d, sigma] of [[6, 4, 306], [8, 6, 151], [10, 8, 90]]) {
  const r = calcularLongarina(carga(), tubo(D, d)).casos.eliptica;
  verdade(`exemplo, tubo ${D} × ${d}: 5,2 N·m e ${sigma} MPa na elíptica`, (r.momento / 1000).toFixed(1) === "5.2" && Math.round(r.tensao) === sigma, `${(r.momento / 1000).toFixed(3)} N·m, ${r.tensao.toFixed(1)} MPa`);
}

// ---------- fórmulas de livro ----------
{
  const t = tubo(8, 6), r = calcularLongarina(carga(), t), F = (1 * G * 5) / 2, s = 500;
  perto("força de cada meia asa: n·W/2", r.forca, F, 1e-12);
  perto("carga uniforme: momento F·s/2", r.casos.corda.momento, (F * s) / 2, 1e-9);
  perto("carga uniforme: flecha F·s³/(8EI)", r.casos.corda.flecha, (F * s ** 3) / (8 * EI(t)));
  perto("tensão M·(D/2)/I", r.casos.corda.tensao, ((F * s) / 2) * 4 / (EI(t) / t.modulo), 1e-9);
  perto("elíptica: flecha pela soma exata 4/π·(3π/16 − 2/15)·F·s³/(6EI)", r.casos.eliptica.flecha, ((4 / Math.PI) * ((3 * Math.PI) / 16 - 2 / 15) * F * s ** 3) / (6 * EI(t)));
  verdade("asa retangular: a flecha final é a maior das duas", r.flecha === r.casos.corda.flecha && r.flecha > r.casos.eliptica.flecha);
  verdade("asa retangular: vale a proporcional à corda, 18 % acima da elíptica", r.governa === "corda" && r.tensao === r.casos.corda.tensao && Math.abs(r.casos.corda.momento / r.casos.eliptica.momento - (3 * Math.PI) / 8) < 1e-9);
  perto("margem = admissível ÷ tensão − 1", r.margem, 400 / r.tensao - 1, 1e-12);
  perto("massa por densidade (g, mm, g/cm³)", r.massa!, (1.5 * Math.PI * (4 ** 2 - 3 ** 2) * 500) / 1000, 1e-12);
  perto("massa por metro vence a densidade", calcularLongarina(carga(), tubo(8, 6, { massaPorMetro: 40 })).massa!, 20, 1e-12);
  verdade("sem massa por metro nem densidade: massa null", calcularLongarina(carga(), tubo(8, 6, { densidade: undefined })).massa === null);
  const v = tubo(6, 0);
  perto("vareta maciça: 32·M/(π·D³)", calcularLongarina(carga(), v).tensao, (32 * ((F * s) / 2)) / (Math.PI * 6 ** 3), 1e-9);
}
{
  const r = calcularLongarina(carga({ cordas: [{ y: 0, corda: 200 }, { y: 500, corda: 0 }] }), tubo(8, 6));
  perto("asa triangular: momento F·s/3", r.casos.corda.momento, (r.forca * 500) / 3, 1e-9);
  verdade("asa triangular: vale a elíptica", r.governa === "eliptica" && r.tensao === r.casos.eliptica.tensao);
}

// ---------- contra a soma da carga ----------
const afilada: CordaEm[] = [{ y: 0, corda: 200 }, { y: 500, corda: 120 }], quebrada: CordaEm[] = [{ y: 0, corda: 240 }, { y: 333, corda: 210 }, { y: 710, corda: 90 }];
for (const [nome, cordas] of [["afilada", afilada], ["de dois painéis", quebrada]] as const) for (const ate of [100, 60, 37.3]) {
  const s = cordas[cordas.length - 1].y, t = tubo(10, 8), r = calcularLongarina(carga({ cordas: [...cordas], ate }), t), fim = (s * ate) / 100;
  for (const [q, dens] of [["eliptica", elipse(s)], ["corda", cordaEm([...cordas])]] as const) {
    const ref = referencia(dens, s, r.forca, EI(t), fim), c = r.casos[q];
    perto(`${nome}, tubo até ${ate} %, ${q}: momento no centro`, c.momento, ref.momento);
    perto(`${nome}, tubo até ${ate} %, ${q}: flecha na ponta`, c.flecha, ref.flecha);
    if (ate < 100) perto(`${nome}, tubo até ${ate} %, ${q}: momento que sobra para a casca`, c.momentoNoFim, ref.momentoNoFim);
    else verdade(`${nome}, ${q}: nada sobra na ponta`, Math.abs(c.momentoNoFim) < 1e-9 * c.momento);
  }
  verdade(`${nome}, tubo até ${ate} %: aviso só no tubo curto, e o comprimento dele`, r.avisos.some((a) => /só a casca/.test(a)) === ate < 100 && Math.abs(r.comprimento - fim) < 1e-9);
}
{
  const r = calcularLongarina(carga({ cordas: quebrada }), tubo(10, 8)), dens = cordaEm(quebrada), s = 710;
  for (const y of [142, 333, 568]) {
    const p = r.pontos.find((q) => Math.abs(q.y - y) < 1e-9)!, soma = (f: (y: number) => number) => { let t = 0, m = 0; for (let i = 0; i < 200_000; i++) { const a = ((i + 0.5) * s) / 200_000; t += f(a); if (a > y) m += f(a) * (a - y); } return (m * r.forca) / t; };
    perto(`gráfico a ${y} mm: elíptica`, p.eliptica, soma(elipse(s)));
    perto(`gráfico a ${y} mm: pela corda`, p.corda, soma(dens));
  }
  verdade("gráfico: do centro à ponta, sempre caindo até zero", r.pontos[0].y === 0 && r.pontos[r.pontos.length - 1].y === s && r.pontos.every((p, i, l) => !i || (p.corda < l[i - 1].corda && p.eliptica < l[i - 1].eliptica)) && Math.abs(r.pontos[r.pontos.length - 1].corda) < 1e-9);
}

// ---------- proporções ----------
{
  const a = calcularLongarina(carga(), tubo(8, 6)), dobro = calcularLongarina(carga({ massaTotal: 2000 }), tubo(8, 6)), n = calcularLongarina(carga({ fatorCarga: 10 }), tubo(8, 6)), b = calcularLongarina(carga({ cordas: reta(1000) }), tubo(8, 6));
  verdade("dobrar a massa ou o fator de carga dobra tensão e flecha", [dobro, n].every((r) => Math.abs(r.tensao / a.tensao - 2) < 1e-9 && Math.abs(r.flecha / a.flecha - 2) < 1e-9));
  verdade("dobrar a envergadura: tensão ×2, flecha ×8", Math.abs(b.tensao / a.tensao - 2) < 1e-9 && Math.abs(b.flecha / a.flecha - 8) < 1e-6);
  verdade("a escala da corda não muda nada", Math.abs(calcularLongarina(carga({ cordas: reta(500, 1) }), tubo(8, 6)).tensao / a.tensao - 1) < 1e-12);
  const mole = calcularLongarina(carga(), tubo(4, 3));
  verdade("flecha acima de 10 % da meia envergadura avisa", mole.flecha > 50 && mole.avisos.some((x) => /10 %/.test(x)) && !a.avisos.length, `${mole.flecha.toFixed(0)} mm`);
}

// ---------- asa desenhada ----------
{
  const f = formaDaAsa(paramAsaPadrao()), c = cordasDaAsa(f);
  verdade("cordas da asa de fábrica: 200 no centro e 120 a 500 mm", c[0].y === 0 && Math.abs(c[0].corda - 200) < 0.5 && c[c.length - 1].y === 500 && Math.abs(c[c.length - 1].corda - 120) < 0.5, JSON.stringify(c));
  const r = calcularLongarina(carga({ cordas: c }), tubo(8, 6)), ref = calcularLongarina(carga({ cordas: afilada }), tubo(8, 6));
  perto("a conta sai igual à da tabela", r.tensao, ref.tensao, 2e-3);
  verdade("cabe: Ø8 sim, Ø40 não, com motivo", motivoDeNaoCaber(f, tuboPadrao(1, 6), 8, 0.45, 0.45) === null && /não cabe/.test(motivoDeNaoCaber(f, tuboPadrao(1, 6), 40, 0.45, 0.45) ?? ""));
}

// ---------- sugestão ----------
{
  const lista = [tubo(10, 8), tubo(6, 4), tubo(8, 6), tubo(12, 10)], c = carga(), r = sugerirTubo(c, lista, 30);
  const m = (l: typeof r.linhas) => l.map((x) => x.tubo.externo).join(" ");
  verdade("linhas do mais leve ao mais pesado", m(r.linhas) === "6 8 10 12", m(r.linhas));
  // conta de lápis: flecha de F·s³/(8EI), 75 mm no 6 × 4, 28 no 8 × 6 e 13 no 10 × 8
  verdade("30 mm de flecha: 8 × 6; o 6 × 4 cai pela flecha", r.sugerido?.tubo === lista[2] && /Flecha/.test(r.linhas[0].motivos.join()) && r.linhas[0].motivos.length === 1, r.linhas[0].motivos.join(" "));
  verdade("20 mm de flecha: 10 × 8", sugerirTubo(c, lista, 20).sugerido?.tubo === lista[0]);
  const fraco = lista.map((t) => ({ ...t, tensaoAdmissivel: 120 })), f = sugerirTubo(c, fraco, 1000);
  verdade("admissível de 120 MPa: 10 × 8; os outros caem pela tensão", f.sugerido?.tubo.externo === 10 && f.linhas.slice(0, 2).every((l) => l.motivos.length === 1 && /Tensão/.test(l.motivos[0])));
  verdade("o que não cabe na asa não é sugerido", sugerirTubo(c, lista, 20, (D) => (D > 9 ? "Não cabe." : null)).sugerido === null);
  verdade("nenhum serve: sugerido null e motivo em todas", sugerirTubo(c, lista, 1).sugerido === null && sugerirTubo(c, lista, 1).linhas.every((l) => l.motivos.length));
  const pesado = sugerirTubo(c, [tubo(8, 6, { massaPorMetro: 90 }), tubo(10, 8, { massaPorMetro: 45 })], 30);
  verdade("o mais leve é pela massa, e não pelo diâmetro", pesado.sugerido?.tubo.externo === 10);
  const torta = sugerirTubo(c, [tubo(6, 8), tubo(8, 6, { densidade: undefined }), tubo(10, 8)], 30);
  verdade("linha errada não derruba as outras e vai para o fim", torta.sugerido?.tubo.externo === 10 && m(torta.linhas) === "10 6 8" && /menor que o externo/.test(torta.linhas[1].motivos[0]) && /massa por metro ou a densidade/.test(torta.linhas[2].motivos[0]));
  const limite = calcularLongarina(c, tubo(8, 6));
  verdade("no limite exato ainda serve; um pouco abaixo, não", [[1, true], [0.999, false]].every(([k, serve]) => !!sugerirTubo(c, [tubo(8, 6, { tensaoAdmissivel: limite.tensao * (k as number) })], limite.flecha).sugerido === serve));
  recusa("flecha máxima zero", () => sugerirTubo(c, lista, 0), /flecha máxima/);
  recusa("lista vazia", () => sugerirTubo(c, [], 30), /pelo menos um tubo/);
}

// ---------- recusas ----------
for (const v of [0, -1, NaN, Infinity]) {
  recusa(`massa ${v}`, () => calcularLongarina(carga({ massaTotal: v }), tubo(8, 6)), /massa total/);
  recusa(`fator de carga ${v}`, () => calcularLongarina(carga({ fatorCarga: v }), tubo(8, 6)), /fator de carga/);
  recusa(`diâmetro externo ${v}`, () => calcularLongarina(carga(), tubo(v, 6)), /diâmetro externo/);
  recusa(`módulo ${v}`, () => calcularLongarina(carga(), tubo(8, 6, { modulo: v })), /módulo/);
  recusa(`tensão admissível ${v}`, () => calcularLongarina(carga(), tubo(8, 6, { tensaoAdmissivel: v })), /tensão admissível/);
  recusa(`densidade ${v}`, () => calcularLongarina(carga(), tubo(8, 6, { densidade: v })), /densidade/);
  recusa(`massa por metro ${v}`, () => calcularLongarina(carga(), tubo(8, 6, { massaPorMetro: v })), /massa por metro/);
  recusa(`alcance ${v}`, () => calcularLongarina(carga({ ate: v }), tubo(8, 6)), /alcance/);
}
recusa("alcance 101 %", () => calcularLongarina(carga({ ate: 101 }), tubo(8, 6)), /alcance/);
for (const d of [-1, NaN]) recusa(`diâmetro interno ${d}`, () => calcularLongarina(carga(), tubo(8, d)), /diâmetro interno/);
for (const d of [8, 9]) recusa(`d = ${d} em D = 8`, () => calcularLongarina(carga(), tubo(8, d)), /menor que o externo/);
recusa("módulo digitado em GPa", () => calcularLongarina(carga(), tubo(8, 6, { modulo: 140 })), /1 GPa/);
recusa("envergadura zero", () => calcularLongarina(carga({ cordas: reta(0) }), tubo(8, 6)), /crescer/);
recusa("uma corda só", () => calcularLongarina(carga({ cordas: [{ y: 0, corda: 200 }] }), tubo(8, 6)), /duas posições/);
recusa("não começa no centro", () => calcularLongarina(carga({ cordas: [{ y: 30, corda: 200 }, { y: 500, corda: 200 }] }), tubo(8, 6)), /centro/);
recusa("posição NaN", () => calcularLongarina(carga({ cordas: [{ y: 0, corda: 200 }, { y: NaN, corda: 200 }] }), tubo(8, 6)), /crescer/);
for (const v of [-10, NaN]) recusa(`corda ${v}`, () => calcularLongarina(carga({ cordas: [{ y: 0, corda: 200 }, { y: 500, corda: v }] }), tubo(8, 6)), /cordas da asa/);
recusa("corda zero", () => calcularLongarina(carga({ cordas: reta(500, 0) }), tubo(8, 6)), /cordas da asa/);
recusa("corda zero no meio", () => calcularLongarina(carga({ cordas: [{ y: 0, corda: 200 }, { y: 250, corda: 0 }, { y: 500, corda: 100 }] }), tubo(8, 6)), /Só a corda da ponta/);

// ---------- o que a tela mostra ----------
{
  const r = calcularLongarina(carga({ ate: 50 }), tubo(4, 3)), texto = [...r.hipoteses, ...r.avisos].join("\n");
  verdade("hipóteses vão junto e falam de tudo o que a conta não vê", r.hipoteses === HIPOTESES_LONGARINA && ["torção", "casca impressa", "colagem", "flambagem local", "rajada", "pouso", "fadiga", "Emenda", "enflechamento", "Ensaie"].every((p) => texto.includes(p)));
  verdade("nenhum texto diz aprovado nem seguro", !/aprovad|\bsegur[oa]s?\b/i.test(texto));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
