// Teste da malha de vórtices (src/aerofolios/vortices.ts) em Node, contra teoria e números publicados. Os erros
// medidos saem impressos; as tolerâncias ficam logo acima deles. docs/funcional/aerofolios.md §13.
//
// Fontes:
//  [G] Glauert, "The Elements of Aerofoil and Airscrew Theory" (1926): linha sustentadora em série de senos,
//      resolvida aqui (código à parte do motor), e linha média do perfil fino.
//  [H] Helmbold (1942): CLα = 2πA/(2 + √(A² + 4)), a mesma expressão do §9 da especificação.
//  [J] R. T. Jones, NACA Report 835 (1946): asa esbelta, CLα = πA/2; na delta, centro a 2/3 da corda da raiz.
//  [B] Bertin e Smith/Cummings, "Aerodynamics for Engineers": asa a 45°, A = 5, sem afilamento, 4 painéis por meia
//      asa, CLα = 3,443/rad.
//  [W] Mason, "Applied Computational Aerodynamics", cap. 6: planta Warren 12, CLα = 2,743/rad e Cmα = −3,10/rad em
//      torno do vértice, com corda de referência 1.
//  [B] e [W]: os livros não abriram na rede da sessão; os números foram confirmados em fontes que os citam.
import { asaRetangular, paramAsaPadrao, valoresAsa } from "../src/aerofolios/asa";
import type { P2 } from "../src/aerofolios/curva";
import { perfilNaca } from "../src/aerofolios/perfil";
import {
  fatorar, inclinacaoDoPerfil, LIMITE_PAINEIS, malhaVortices, resolverVortices, superficieDaAsa,
  type ConfigVortices, type EstacaoVortices, type SuperficieVortices,
} from "../src/aerofolios/vortices";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number | null, esperado: number, tol: number) =>
  verdade(nome, v !== null && Math.abs(v - esperado) <= tol, `${v?.toFixed(5)} (esperado ${esperado.toFixed(5)} ± ${tol})`);
/** erro relativo, em % */
const rel = (nome: string, v: number | null, esperado: number, tolPct: number) => {
  const e = v === null ? NaN : 100 * (v / esperado - 1);
  verdade(nome, Math.abs(e) <= tolPct, `${v?.toFixed(5)} × ${esperado.toFixed(5)}: ${e >= 0 ? "+" : ""}${e.toFixed(2)} % (até ${tolPct} %)`);
};
function recusa(nome: string, f: () => unknown, trecho: string) {
  let msg = "(não recusou)";
  try {
    f();
  } catch (e) {
    msg = (e as Error).message;
  }
  verdade(`recusa: ${nome}`, msg.includes(trecho), `→ "${msg}"`);
}

const rad = Math.PI / 180;
/** meia asa trapezoidal, corda da raiz 100 mm, enflechamento no 1/4 da corda (°) */
const meia = (AR: number, flecha = 0, afil = 1): EstacaoVortices[] => {
  const b2 = (AR * 100 * (1 + afil)) / 4;
  return [{ x: 0, y: 0, z: 0, corda: 100 }, { x: Math.tan(flecha * rad) * b2 + 25 * (1 - afil), y: 0, z: b2, corda: 100 * afil }];
};
/** meia asa elíptica com o 1/4 da corda reto */
const eliptica = (AR: number, n = 40): EstacaoVortices[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const s = Math.sin((i / n) * (Math.PI / 2)), c = i === n ? 0.05 : 100 * Math.sqrt(1 - s * s);
    return { x: 25 - c / 4, y: 0, z: (s * AR * Math.PI * 100) / 8, corda: c };
  });
const calc = (s: SuperficieVortices | SuperficieVortices[], alfa: number, mais: Partial<ConfigVortices> = {}) =>
  resolverVortices(malhaVortices({ superficies: Array.isArray(s) ? s : [s], simetria: true, ...mais }), alfa);
const helmbold = (A: number) => (2 * Math.PI * A) / (2 + Math.sqrt(A * A + 4));

/** Linha sustentadora [G] da asa retangular: Σ Aₙ sen nθ (μn + sen θ) = μ α sen θ, com μ = a₀c/(4b) e a₀ = 2π. */
function linhaSustentadora(AR: number, N = 60) {
  const mu = (2 * Math.PI) / (4 * AR), M = new Float64Array(N * N), b = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = ((i + 1) * Math.PI) / (2 * N);
    for (let k = 0; k < N; k++) M[i * N + k] = Math.sin((2 * k + 1) * t) * (mu * (2 * k + 1) + Math.sin(t));
    b[i] = mu * Math.sin(t);
  }
  const A = fatorar(M, N)(b);
  return { CLalfa: Math.PI * AR * A[0], e: 1 / A.reduce((s, a, k) => s + (2 * k + 1) * (a / A[0]) ** 2, 0) };
}

console.log("\n# Asa elíptica");
for (const AR of [6, 10]) {
  const r = calc({ estacoes: eliptica(AR), nEnvergadura: 40 }, 4);
  perto(`A = ${AR}: fator de Oswald`, r.oswald, 1, 0.002);
  rel(`A = ${AR}: CDi = CL²/(πA)`, r.CDi, r.CLTrefftz ** 2 / ((Math.PI * r.ref.envergadura ** 2) / r.ref.area), 0.2);
  rel(`A = ${AR}: CDi pela força nos painéis × Trefftz`, r.CDiPaineis, r.CDi, 1.5);
  rel(`A = ${AR}: CL pela força nos painéis × Trefftz`, r.CL, r.CLTrefftz, 0.1);
  // carga elíptica: cl uniforme fora da ponta
  const cl = r.faixas.filter((f) => f.ponto[2] < 0.8 * (r.ref.envergadura / 2)).map((f) => f.cl);
  verdade(`A = ${AR}: cl quase uniforme até 80 % da envergadura`, (Math.max(...cl) - Math.min(...cl)) / Math.max(...cl) < 0.04, `variação ${((100 * (Math.max(...cl) - Math.min(...cl))) / Math.max(...cl)).toFixed(2)} %`);
}
rel("A = 8: CLα × Helmbold", calc({ estacoes: eliptica(8), nEnvergadura: 40 }, 0).CLalfa, helmbold(8), 3);

console.log("\n# Asa retangular: CLα e fator de Oswald");
// a linha sustentadora ignora a corda: a diferença tem de cair quando o alongamento cresce
const dif = [5, 10, 20, 50].map((AR) => {
  const r = calc({ estacoes: meia(AR), nCorda: 6, nEnvergadura: 40 }, 0.5), g = linhaSustentadora(AR);
  const d = 100 * (r.CLalfa / g.CLalfa - 1);
  console.log(`     A = ${AR}: CLα ${r.CLalfa.toFixed(4)}; linha sustentadora ${d.toFixed(2)} %; Helmbold ${(100 * (r.CLalfa / helmbold(AR) - 1)).toFixed(2)} %; e ${r.oswald?.toFixed(4)} × ${g.e.toFixed(4)}`);
  return { d, e: r.oswald! / g.e - 1 };
});
verdade("a diferença para a linha sustentadora cai com o alongamento", dif.every((x, i) => !i || Math.abs(x.d) < Math.abs(dif[i - 1].d)));
verdade("A = 50: CLα a menos de 1 % da linha sustentadora", Math.abs(dif[3].d) < 1, `${dif[3].d.toFixed(2)} %`);
// perto da ponta a escala é a corda em qualquer alongamento: o fator de Oswald não converge para o da linha sustentadora
verdade("fator de Oswald um pouco acima do da linha sustentadora", dif.every((x) => x.e > 0 && x.e < 0.06), dif.map((x) => `+${(100 * x.e).toFixed(1)} %`).join(", "));
rel("quase bidimensional (A = 5.000): CLα = 2π", calc({ estacoes: meia(5000) }, 0).CLalfa, 2 * Math.PI, 0.2);

console.log("\n# Asa esbelta [J]");
rel("retangular, A = 0,05: CLα = πA/2", calc({ estacoes: meia(0.05), nCorda: 40, nEnvergadura: 12 }, 0).CLalfa, (Math.PI * 0.05) / 2, 2);
{
  const r = calc({ estacoes: [{ x: 0, y: 0, z: 0, corda: 100 }, { x: 99.9, y: 0, z: 1.25, corda: 0.1 }], nCorda: 40, nEnvergadura: 12 }, 0);
  rel("delta, A = 0,05: CLα = πA/2", r.CLalfa, (Math.PI * 0.05) / 2, 2);
  rel("delta, A = 0,05: ponto neutro a 2/3 da corda da raiz", r.pontoNeutro, 200 / 3, 1.5);
}

console.log("\n# Números publicados");
rel("[B] 45°, A = 5, 1 × 4 painéis: CLα", calc({ estacoes: meia(5, 45), nCorda: 1, nEnvergadura: 4 }, 0, { espacamentoEnvergadura: "uniforme" }).CLalfa, 3.443, 0.1);
{
  const w = { estacoes: [{ x: 0, y: 0, z: 0, corda: 1.5 }, { x: Math.tan(53.54 * rad) * Math.SQRT2, y: 0, z: Math.SQRT2, corda: 0.5 }], nCorda: 10, nEnvergadura: 30 };
  const r = calc(w, 0, { referencia: { corda: 1, ponto: [0, 0, 0] } });
  rel("[W] Warren 12: CLα", r.CLalfa, 2.743, 0.5);
  rel("[W] Warren 12: Cmα", r.Cmalfa, -3.1, 0.5);
}

console.log("\n# Enflechamento, ponto neutro e momento");
{
  const f = [0, 20, 40, 60].map((g) => calc({ estacoes: meia(6, g) }, 3));
  verdade("CLα cai com o enflechamento", f.every((r, i) => !i || r.CLalfa < f[i - 1].CLalfa), f.map((r) => r.CLalfa.toFixed(3)).join(" > "));
  const razao = (r: (typeof f)[0]) => r.faixas[Math.floor(r.faixas.length * 0.6)].cl / r.faixas[0].cl;
  verdade("o enflechamento leva a carga para a ponta", f.every((r, i) => !i || razao(r) > razao(f[i - 1])), f.map((r) => razao(r).toFixed(3)).join(" < "));
  const n = calc({ estacoes: meia(6, -20) }, 3);
  verdade("e o enflechamento negativo, para a raiz", razao(n) < razao(f[0]), razao(n).toFixed(3));
  const reta = calc({ estacoes: meia(20) }, 0);
  perto("asa reta, A = 20: ponto neutro a 1/4 da corda (mm em 100)", reta.pontoNeutro, 25, 0.4);
  const outra = calc({ estacoes: meia(6, 20) }, 3, { referencia: { ponto: [300, 0, 0] } });
  perto("o ponto neutro não depende do ponto do momento", outra.pontoNeutro, f[1].pontoNeutro!, 1e-6);
  verdade("Cm em ponto atrás do neutro: positivo (nariz para cima)", outra.Cm > 0, outra.Cm.toFixed(3));
}

console.log("\n# Linha média e torção");
{
  // NACA 2412 pela fórmula da linha média: ângulo de sustentação nula e Cm do perfil fino [G]
  const m = 0.02, p = 0.4, dy = (x: number) => (x < p ? (2 * m * (p - x)) / p ** 2 : (2 * m * (p - x)) / (1 - p) ** 2);
  let a0 = 0, A1 = 0, A2 = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const t = ((i + 0.5) * Math.PI) / N, s = dy((1 - Math.cos(t)) / 2) / N;
    a0 -= s * (Math.cos(t) - 1);
    A1 += 2 * s * Math.cos(t);
    A2 += 2 * s * Math.cos(2 * t);
  }
  const perfil = perfilNaca("2412"), asa = (inclinacao: P2[]) => calc({ estacoes: meia(5000).map((e) => ({ ...e, inclinacao })), nCorda: 20, nEnvergadura: 12 }, 0);
  const formula = asa(Array.from({ length: 401 }, (_, i): P2 => [i / 400, dy(i / 400)])), pontos = asa(inclinacaoDoPerfil(perfil.extradorso, perfil.intradorso));
  const nula = (r: typeof formula) => -r.CL / r.CLalfa / rad;
  perto("NACA 2412, linha média da fórmula: ângulo de sustentação nula (°)", nula(formula), a0 / rad, 0.03);
  perto("NACA 2412, linha média da fórmula: Cm a 1/4 da corda", formula.Cm, (-Math.PI / 4) * (A1 - A2), 0.001);
  perto("NACA 2412, linha média tirada dos pontos do perfil (°)", nula(pontos), a0 / rad, 0.05);
  const sim = perfilNaca("0012");
  perto("NACA 0012: CL = 0 em 0°", asa(inclinacaoDoPerfil(sim.extradorso, sim.intradorso)).CL, 0, 1e-6);
  const inc = calc({ estacoes: meia(8), incidencia: 3 }, 0), tor = calc({ estacoes: meia(8).map((e) => ({ ...e, torcao: 3 })) }, 0), alfa = calc({ estacoes: meia(8) }, 3);
  rel("incidência de 3° = ângulo de ataque de 3°", inc.CL, alfa.CL, 0.1);
  rel("torção igual em todas as estações = ângulo de ataque", tor.CL, alfa.CL, 0.1);
  const w = meia(8);
  w[1].torcao = -4;
  const washout = calc({ estacoes: w }, 6), ponta = (r: typeof washout) => r.faixas[r.faixas.length - 3].cl / r.faixas[0].cl;
  verdade("nariz para baixo na ponta alivia a ponta", ponta(washout) < ponta(calc({ estacoes: meia(8) }, 6)));
}

console.log("\n# Simetria e sentido das estações");
{
  const e = meia(7, 25, 0.5);
  e[1].y = 40;
  e[1].torcao = -2;
  const inteira = [{ ...e[1], z: -e[1].z }, e[0], e[1]];
  const m = calc({ estacoes: e, nEnvergadura: 15 }, 5, { espacamentoEnvergadura: "uniforme" });
  const t = calc({ estacoes: inteira, nEnvergadura: 30 }, 5, { simetria: false, espacamentoEnvergadura: "uniforme" });
  const lados = calc({ estacoes: e.map((x) => ({ ...x, z: -x.z })), nEnvergadura: 15 }, 5, { espacamentoEnvergadura: "uniforme" });
  for (const c of ["CL", "CDi", "CDiPaineis", "Cm", "CLalfa", "oswald", "pontoNeutro"] as const) {
    verdade(`meia asa com simetria = asa inteira = metade do lado −z: ${c}`, Math.abs(m[c]! - t[c]!) < 1e-8 * (1 + Math.abs(t[c]!)) && Math.abs(m[c]! - lados[c]!) < 1e-8 * (1 + Math.abs(t[c]!)), m[c]!.toFixed(6));
  }
  const F = t.paineis.reduce((s, p) => s + p.forca[2], 0);
  verdade("asa inteira: sem força lateral", Math.abs(F) < 1e-6 * t.ref.area, F.toExponential(1));
  verdade("carga igual nas duas metades", t.faixas.every((f, i) => Math.abs(f.cl - t.faixas[t.faixas.length - 1 - i].cl) < 1e-9));
  for (const nCorda of [1, 4]) {
    const r = calc({ estacoes: e, nCorda }, 5), a = 5 * rad;
    const L = r.paineis.reduce((s, p) => s + p.forca[1] * Math.cos(a) - p.forca[0] * Math.sin(a), 0);
    perto(`${nCorda} na corda: a soma da carga dos painéis é o CL`, (2 * L) / r.ref.area, r.CL, 1e-9);
    // painel a painel, não só na soma: a faixa tem de dar o cl da esteira
    const f = r.faixas[4], ps = r.paineis.slice(4 * nCorda, 5 * nCorda), cn = ps.reduce((s, p) => s + p.dCp * p.area, 0) / (f.corda * f.largura);
    rel(`${nCorda} na corda: carga dos painéis de uma faixa × cl da faixa`, cn, f.cl, 3);
  }
}

console.log("\n# Convergência com a malha (A = 8, CL e CDi contra 16 × 80)");
{
  const fina = calc({ estacoes: meia(8), nCorda: 16, nEnvergadura: 80 }, 4), faz = (nCorda: number, nEnvergadura: number, espacamentoEnvergadura: "uniforme" | "cosseno") => {
    const r = calc({ estacoes: meia(8), nCorda, nEnvergadura }, 4, { espacamentoEnvergadura });
    return Math.max(Math.abs(r.CL / fina.CL - 1), Math.abs(r.CDi / fina.CDi - 1)) * 100;
  };
  const cos = [[2, 5], [4, 10], [6, 20]].map(([a, b]) => faz(a, b, "cosseno")), uni = [[2, 5], [4, 10], [8, 40]].map(([a, b]) => faz(a, b, "uniforme"));
  verdade("cosseno na envergadura converge", cos[2] < 0.1 && cos[2] <= cos[0], cos.map((x) => `${x.toFixed(3)} %`).join(" → "));
  verdade("uniforme converge, mais devagar", uni[2] < uni[1] && uni[1] < uni[0] && uni[2] < 1.5 && uni[2] > cos[2], uni.map((x) => `${x.toFixed(3)} %`).join(" → "));
  rel("cosseno na corda dá o mesmo CL", calc({ estacoes: meia(8), nCorda: 8 }, 4, { espacamentoCorda: "cosseno" }).CL, fina.CL, 0.1);
  const q = [4, 16].map((nCorda) => calc({ estacoes: meia(5, 45), nCorda, nEnvergadura: nCorda * 4 }, 4)).map((r) => 100 * (r.CDiPaineis / r.CDi - 1));
  verdade("45°: a força nos painéis se aproxima de Trefftz ao refinar", Math.abs(q[1]) < Math.abs(q[0]) && Math.abs(q[1]) < 5, q.map((x) => `${x.toFixed(1)} %`).join(" → "));
}

console.log("\n# Asa e estabilizador");
{
  const asa: SuperficieVortices = { nome: "asa", estacoes: eliptica(8), nEnvergadura: 40 };
  const cauda = (x: number, y: number, nEnvergadura = 10): SuperficieVortices => ({ nome: "estabilizador", estacoes: [{ x: 0, y: 0, z: 0, corda: 20 }, { x: 0, y: 0, z: 60, corda: 20 }], origem: [x, y, 0], nCorda: 3, nEnvergadura });
  const so = calc(cauda(0, 0), 0), sozinha = calc(asa, 0);
  // na esteira distante de uma asa elíptica a deflexão é uniforme: dε/dα = 2·CLα/(πA)
  // (pela incidência das duas, com o ar em 0°: assim a esteira não passa por cima da cauda)
  const i = 0.5, longe = calc([{ ...asa, incidencia: i }, { ...cauda(20000, 0), incidencia: i }], 0);
  const deps = 1 - longe.superficies[1].CL / (i * rad) / ((so.CLalfa * so.ref.area) / longe.ref.area);
  rel("deflexão do ar muito atrás da asa: 2·CLα/(πA)", deps, (2 * sozinha.CLalfa) / (Math.PI * 8), 2);
  const perto1 = calc([asa, cauda(400, 30)], 3);
  verdade("o estabilizador recua o ponto neutro", perto1.pontoNeutro! > sozinha.pontoNeutro! + 3, `${sozinha.pontoNeutro!.toFixed(1)} → ${perto1.pontoNeutro!.toFixed(1)} mm`);
  perto("a soma das superfícies é o total", perto1.superficies.reduce((s, x) => s + x.CL, 0), perto1.CL, 1e-12);
  rel("duas superfícies: CDi pela força × Trefftz", perto1.CDiPaineis, perto1.CDi, 3);
  // cauda na altura da esteira, com faixas que não casam com as da asa: não pode explodir
  const y = [7, 10, 13].map((n) => calc([{ ...asa, estacoes: meia(8), nEnvergadura: 20 }, cauda(400, 0, n)], 0).pontoNeutro!);
  verdade("cauda dentro da esteira: ponto neutro estável com a malha", Math.max(...y) - Math.min(...y) < 0.5, y.map((v) => v.toFixed(2)).join(" / "));
  const par = calc({ ...asa, estacoes: asa.estacoes.map((e) => ({ ...e, z: e.z + 5000 })) }, 4), um = calc(asa, 4, { simetria: false });
  verdade("superfície fora do plano de simetria: as duas metades contam", par.superficies[0].CL > 0 && Number.isFinite(par.CDi) && Number.isFinite(um.CL));
}

console.log("\n# Mach");
{
  // regra de semelhança de Prandtl-Glauert: β·CLα(A, M) = CLα(β·A, 0); com flecha, tan Λ/β
  const M = 0.6, b = Math.sqrt(1 - M * M);
  rel("semelhança em Mach 0,6, asa reta", b * calc({ estacoes: meia(8) }, 0, { mach: M }).CLalfa, calc({ estacoes: meia(8 * b) }, 0).CLalfa, 0.01);
  const L = 30, L2 = Math.atan(Math.tan(L * rad) / b) / rad;
  rel("semelhança em Mach 0,6, flecha de 30°", b * calc({ estacoes: meia(8, L) }, 0, { mach: M }).CLalfa, calc({ estacoes: meia(8 * b, L2) }, 0).CLalfa, 0.01);
}

console.log("\n# Recurso Asa e escala");
{
  const p = paramAsaPadrao(), r = calc(superficieDaAsa(p), 0), vv = valoresAsa(p);
  perto("área de referência = a do painel da Asa", r.ref.area, vv.area, 1e-6);
  perto("corda média = a do painel da Asa", r.ref.corda, vv.cordaMedia, 1e-9);
  perto("1/4 da corda média = o do painel da Asa", r.ref.ponto[0], vv.quartoMedia[0], 1e-9);
  verdade("asa de fábrica (NACA 2412): sustenta em 0° e Cm negativo", r.CL > 0.1 && r.CL < 0.25 && r.Cm < -0.03 && r.Cm > -0.07, `CL ${r.CL.toFixed(4)}, Cm ${r.Cm.toFixed(4)}`);
  const dir = calc(superficieDaAsa({ ...p, incidencia: 5 }), -5);
  rel("incidência de 5° e ângulo de −5°: igual a 0° e 0°", dir.CL, r.CL, 0.5);
  asaRetangular(p, perfilNaca("0012"));
  const deriva = calc({ ...superficieDaAsa({ ...p, vertical: true }), origem: [500, 0, 0] }, 4, { simetria: false });
  verdade("deriva simétrica sem vento lateral: sem carga", deriva.paineis.every((q) => Math.abs(q.dCp) < 1e-9) && deriva.oswald === null && deriva.pontoNeutro === null);
  verdade("a deriva sobe em +y a partir da origem dela", deriva.paineis.every((q) => q.ponto[1] > 0 && Math.abs(q.ponto[2]) < 1e-9 && q.ponto[0] > 500));
  const k = calc({ estacoes: meia(8).map((e) => ({ ...e, x: e.x * 9, z: e.z * 9, corda: e.corda * 9 })) }, 4), k1 = calc({ estacoes: meia(8) }, 4);
  verdade("coeficientes não dependem do tamanho", Math.abs(k.CL - k1.CL) < 1e-9 && Math.abs(k.CDi - k1.CDi) < 1e-9 && Math.abs(k.Cm - k1.Cm) < 1e-9);
  const neg = calc({ estacoes: meia(8) }, -4);
  verdade("ângulo negativo: CL trocado, CDi igual", Math.abs(neg.CL + k1.CL) < 1e-9 && Math.abs(neg.CDi - k1.CDi) < 1e-9);
}

console.log("\n# Recusas");
{
  const s = { estacoes: meia(8) }, est = meia(8);
  recusa("uma estação", () => calc({ estacoes: est.slice(1) }, 0), "pelo menos 2 estações");
  recusa("corda zero", () => calc({ estacoes: [est[0], { ...est[1], corda: 0 }] }, 0), "corda precisa ser maior que 0");
  recusa("estações fora de ordem", () => calc({ estacoes: [est[0], est[1], { ...est[1], z: 10 }] }, 0), "um só sentido");
  recusa("Mach alto", () => calc(s, 0, { mach: 0.9 }), "Mach 0,7");
  recusa("malha grande demais", () => calc({ ...s, nCorda: 40, nEnvergadura: 100 }, 0), `${LIMITE_PAINEIS} painéis`);
  recusa("cruza o plano de simetria", () => calc({ estacoes: [{ ...est[0], z: -50 }, est[1]] }, 0), "de um lado só");
  recusa("deriva no plano de simetria", () => calc({ ...s, vertical: true }, 0), "plano de simetria");
  recusa("superfícies uma sobre a outra", () => calc([s, s], 0), "sobrepostos");
  recusa("ângulo sem sentido", () => calc(s, 80), "−45° a 45°");
  recusa("painéis não inteiros", () => calc({ ...s, nCorda: 2.5 }, 0), "inteiro");
}

console.log("\n# Tempo (um ângulo, com derivadas)");
for (const [a, b] of [[10, 20], [10, 50], [20, 50]]) {
  const t = performance.now();
  calc({ estacoes: meia(8), nCorda: a, nEnvergadura: b }, 4);
  const ms = performance.now() - t;
  verdade(`${a * b} painéis com simetria`, ms < 20000, `${ms.toFixed(0)} ms`);
}

console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
