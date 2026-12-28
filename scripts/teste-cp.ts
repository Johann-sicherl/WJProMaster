// Centro de pressão, ponto neutro e margem (src/aeronave/cp.ts) em Node, com perfis NACA e geometria inventada.
// Valores conhecidos: Helmbold (1942) para a sustentação da asa reta e a teoria do perfil fino com flap (Glauert):
// θ = acos(1 − 2x), dα/dδ = 1 − (θ − sen θ)/π e dCm(1/4)/dδ = −½ sen θ (1 − cos θ).
import { calcularCp, AVISO_FUSELAGEM, type EntradaCp } from "../src/aeronave/cp";
import type { Superficie, Winglet } from "../src/aeronave/tipos";
import { paramAsaPadrao } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import type { ParamAsa } from "../src/model";

let falhas = 0;
const verdade = (nome: string, v: boolean, extra = "") => {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome} ${extra}`);
};
const perto = (nome: string, v: number | null, alvo: number, tol: number) => verdade(nome, v !== null && Math.abs(v - alvo) <= tol, `${v?.toFixed(4)} (esperado ${alvo.toFixed(4)} ± ${tol})`);
const G = Math.PI / 180;

/** asa inteira: corda 100 na raiz */
function asa(naca: string, semi: number, o: { ponta?: number; recuo?: number; torcao?: number; mais?: Partial<ParamAsa> } = {}, raiz = 100): ParamAsa {
  const p = paramAsaPadrao(), { nome, extradorso, intradorso } = perfilNaca(naca);
  p.perfis = [{ id: 1, nome, extradorso, intradorso }];
  Object.assign(p.estacoes[0], { corda: raiz });
  Object.assign(p.estacoes[1], { corda: o.ponta ?? 100, posicao: semi, recuo: o.recuo ?? 0, torcao: o.torcao ?? 0 });
  return { ...p, ...o.mais };
}
const conta = (p: ParamAsa, alfa: number, cg = 25, mais: Partial<EntradaCp> = {}) => calcularCp({ asas: [{ nome: "Asa", param: p }], cg: [cg, 0, 0], condicao: { alfa }, ...mais });
const movel = (m: Partial<Superficie>): Superficie => ({ id: 1, tipo: "flap", de: 0, ate: 400, corda: 25, folga: 0.5, deflexao: 5, ladoOposto: "igual", ...m });

console.log("\n# Asa reta");
{
  const r = conta(asa("0012", 400), 4), A = 8, helm = (2 * Math.PI * A) / (2 + Math.sqrt(A * A + 4));
  perto("CL de Helmbold, A = 8 (a fórmula fica acima da malha)", r.CL / (4 * G), helm, 0.08 * helm);
  // planta Warren 12 (Mason, "Applied Computational Aerodynamics", cap. 6; números citados em teste-vortices.ts)
  const w = conta(asa("0012", 141.421, { ponta: 50, recuo: 141.421 * Math.tan(53.54 * G) }, 150), 0, 0, { corda: 100 });
  perto("Warren 12: −dCm/dCL em torno do vértice", -w.dCmdCL!, 3.1 / 2.743, 0.01);
  perto("sem arqueamento, ponto neutro = CP (mm)", r.pontoNeutro! - r.cp![0], 0, 0.15);
  perto("CP perto de 1/4 da corda (mm)", r.cp![0], 25, 1.5);
  perto("margem = −dCm/dCL", r.margem! / 100, -r.dCmdCL!, 0.002);
  const n = conta(asa("0012", 400), -4);
  verdade("simetria: −4° troca o sinal e mantém o CP", Math.abs(n.CL + r.CL) < 1e-9 && Math.abs(n.cp![0] - r.cp![0]) < 1e-6);
  const longe = conta(asa("0012", 400), 4, 10), k = conta(asa("2412", 400), 4), k2 = conta(asa("2412", 400), 4, 0);
  verdade("mudar o CG não muda CP nem ponto neutro", Math.abs(longe.cp![0] - r.cp![0]) < 1e-6 && Math.abs(longe.pontoNeutro! - r.pontoNeutro!) < 1e-6 && Math.abs(k.cp![0] - k2.cp![0]) < 1e-6);
  perto("CG 15 mm à frente: mais 15 % de margem", longe.margem! - r.margem!, 15, 1e-6);
  verdade("arqueada: CP atrás do ponto neutro", k.cp![0] > k.pontoNeutro! + 5, `CP ${k.cp![0].toFixed(1)}, PN ${k.pontoNeutro!.toFixed(1)}`);
}

console.log("\n# Sem sustentação");
{
  const z = conta(asa("2412", 400), 0, 25, { condicao: { cl: 0 } }), p = conta(asa("4412", 400), 0, 25, { condicao: { cl: 0.015 } }), s = conta(asa("0012", 400), 0);
  verdade("CL 0 com arqueamento: sem CP, com motivo e momento", z.cp === null && !!z.semCp && z.Cm < -0.03, z.semCp ?? "");
  verdade("CL 0,015: CP longe demais também some", p.cp === null && !!p.semCp, p.semCp ?? "");
  verdade("perfil simétrico a 0°: sem CP, com ponto neutro", s.cp === null && s.pontoNeutro !== null);
}

console.log("\n# Asa voadora (sem cauda)");
{
  const p = asa("2412", 600, { ponta: 50, recuo: 250, torcao: -4 });
  const r = conta(p, 0, 100, { condicao: { cl: 0.4 } });
  verdade("dá CP, ponto neutro e margem", !!r.cp && r.margem! > 0 && Math.abs(r.CL - 0.4) < 1e-5, `margem ${r.margem!.toFixed(1)} %`);
  const f = conta(p, 0, 100, { condicao: { cl: 0.4 }, malha: "fina" });
  perto("convergência: ponto neutro (% da corda)", r.margem! - f.margem!, 0, 1);
  perto("convergência: CP (mm)", r.cp![0] - f.cp![0], 0, 1);
  perto("Cm = −(CP − CG)·CN/c", r.Cm, (-(r.cp![0] - 100) * r.CL) / r.corda, 0.002);
}

console.log("\n# Elevon");
{
  // alongamento 60, flap de ponta a ponta: perto do perfil fino
  const base = asa("0012", 3000), com = (d: number, m: Partial<Superficie> = {}) => ({ ...base, superficies: [movel({ ate: 3000, deflexao: d, ...m })] });
  const r0 = conta(base, 2), r = conta(com(2), 2), t = Math.acos(1 - 2 * 0.75), a = r0.CL / (2 * G), d = Math.tan(2 * G);
  perto("eficácia dα/dδ do perfil fino", (r.CL - r0.CL) / a / d, 1 - (t - Math.sin(t)) / Math.PI, 0.025);
  perto("dCm/dδ em 1/4 da corda", (r.Cm - r0.Cm) / d, -0.5 * Math.sin(t) * (1 - Math.cos(t)), 0.04);
  const voa = asa("2412", 600, { ponta: 50, recuo: 250 }), elevon = (d2: number, m: Partial<Superficie> = {}): ParamAsa => ({ ...voa, superficies: [movel({ tipo: "aileron", de: 330, ate: 570, deflexao: d2, ...m })] });
  const n = conta(voa, 4, 100), sobe = conta(elevon(-10), 4, 100), desce = conta(elevon(10), 4, 100);
  verdade("fuga para cima (−): menos sustentação, nariz para cima, CP à frente", sobe.CL < n.CL && sobe.Cm > n.Cm && sobe.cp![0] < n.cp![0], `ΔCL ${(sobe.CL - n.CL).toFixed(3)}, ΔCm ${(sobe.Cm - n.Cm).toFixed(3)}`);
  verdade("fuga para baixo (+): o contrário", desce.CL > n.CL && desce.Cm < n.Cm);
  perto("a deflexão quase não muda o ponto neutro (mm)", sobe.pontoNeutro! - n.pontoNeutro!, 0, 1);
  const rola = conta(elevon(10, { ladoOposto: "contrario" }), 4, 100), zero = conta(elevon(1e-9), 4, 100);
  perto("lados contrários: CL igual ao de deflexão zero", rola.CL, n.CL, 0.003);
  perto("estações extras não mudam a conta", zero.CL, n.CL, 0.003);
  const fina = conta(elevon(-10), 4, 100, { malha: "fina" });
  perto("convergência com elevon: Cm", sobe.Cm, fina.Cm, 0.006);
  const fenda = conta({ ...voa, superficies: [movel({ tipo: "flapFenda", de: 50, ate: 250, deflexao: 20 })] }, 4, 100);
  verdade("flap com fenda: fora da conta, com aviso", fenda.avisos.some((x) => x.includes("não entrou")));
}

console.log("\n# Winglet");
{
  const w = (m: Partial<Winglet>): Winglet => ({ forma: "inclinado", altura: 100, inclinacao: 0, raio: 20, enflechamento: 0, cordaPonta: 100, torcao: 0, perfil: 1, ...m });
  for (const naca of ["0012", "2412"]) {
    const reta = conta(asa(naca, 400, { mais: { winglet: w({}) } }), 4), longa = conta(asa(naca, 500), 4, 25, { area: reta.area });
    perto(`NACA ${naca}: lâmina deitada = asa mais comprida (CL)`, reta.CL / longa.CL, 1, 0.02);
    perto(`NACA ${naca}: e o mesmo ponto neutro (mm)`, reta.pontoNeutro! - longa.pontoNeutro!, 0, 0.6);
  }
  const voa = (o: Partial<ParamAsa> = {}) => asa("2412", 600, { ponta: 50, recuo: 250, mais: o });
  const sem = conta(voa(), 4, 100), pe = conta(voa({ winglet: w({ inclinacao: 90, cordaPonta: 35, enflechamento: 30 }) }), 4, 100);
  verdade("em pé na asa enflechada: ponto neutro mais atrás e CL maior", pe.pontoNeutro! > sem.pontoNeutro! && pe.CL > sem.CL, `+${(pe.pontoNeutro! - sem.pontoNeutro!).toFixed(1)} mm`);
  const fina = conta(voa({ winglet: w({ inclinacao: 90, cordaPonta: 35, enflechamento: 30 }) }), 4, 100, { malha: "fina" });
  perto("convergência com winglet: ponto neutro (mm)", pe.pontoNeutro!, fina.pontoNeutro!, 1.5);
  const alt = conta(voa({ incidencia: 4, winglet: w({ inclinacao: 0, cordaPonta: 50 }) }), 0, 100), alf = conta(voa({ winglet: w({ inclinacao: 0, cordaPonta: 50 }) }), 4, 100);
  perto("incidência 4° vale como α 4° também na lâmina (CL)", alt.CL / alf.CL, 1, 0.01);
  // girar a asa inteira com o winglet é o mesmo que girar o ar: CL, momento em torno do eixo do giro e arrasto induzido
  const pe90 = w({ inclinacao: 90, cordaPonta: 35 }), aBaixo = { altura: 40, inclinacao: 60 };
  const casos: [string, number, Winglet | undefined, Partial<ParamAsa>?][] = [
    ["em pé", 4, pe90], ["em pé", -3, pe90], ["em pé", 8, pe90], ["a 45°", 4, w({ inclinacao: 45, cordaPonta: 35 })], ["para baixo", 4, w({ inclinacao: -90, cordaPonta: 35 })],
    ["em pé, com torção de −5°", 4, w({ inclinacao: 90, cordaPonta: 35, torcao: -5 })], ["duplo", 4, w({ forma: "duplo", inclinacao: 80, cordaPonta: 30, baixo: aBaixo })],
    ["em pé, asa fora da origem", 4, pe90, { pose: { x: 50, y: 30, z: 0, giro: 0 } }], ["em pé, V a 35°", 4, pe90, { inteira: false, espelhar: true, pose: { x: 0, y: 0, z: 0, giro: 35 } }],
  ];
  for (const [nome, g, winglet, mais] of casos) {
    // no V o eixo da incidência também sobe 35°: girar a peça deixa de ser girar o ar, e a comparação é com a asa sem winglet
    const v = !!mais?.pose?.giro, eixo: Partial<EntradaCp> = { cg: [mais?.pose?.x ?? 0, mais?.pose?.y ?? 0, 0] };
    const razao = (l: Winglet | undefined) => { const i = conta(voa({ ...mais, incidencia: g, winglet: l }), 0, 0, eixo), a = conta(voa({ ...mais, winglet: l }), g, 0, eixo); return [i.CL / a.CL, i.Cm / a.Cm, i.CDi / a.CDi]; };
    const r = razao(winglet), alvo = v ? razao(undefined) : [1, 1, 1];
    ["CL", "Cm", "CDi"].forEach((c, k) => perto(`winglet ${nome}: incidência ${g}° = α ${g}° (${c})`, r[k], alvo[k], v ? 0.02 : 0.01));
  }
  // torção na ponta da asa: a raiz da lâmina gira junto e a emenda não pode dobrar (o ponto neutro caía de 143 para 7 mm)
  for (const inclinacao of [45, 90]) {
    const l = w({ inclinacao, cordaPonta: 35 }), com = (torcao: number, malha: "normal" | "fina" = "normal") => conta(asa("2412", 600, { ponta: 50, recuo: 250, torcao, mais: { winglet: l } }), 4, 0, { malha });
    const reta = com(0), t = com(-1), f = com(-1, "fina"), t4 = com(-4);
    perto(`winglet a ${inclinacao}°, ponta torcida −1°: ponto neutro quase igual (mm)`, t.pontoNeutro!, reta.pontoNeutro!, 0.5);
    perto(`winglet a ${inclinacao}°, ponta torcida −1°: normal e fina (CL)`, t.CL / f.CL, 1, 0.01);
    perto(`winglet a ${inclinacao}°: o CL cai em proporção à torção`, (reta.CL - t4.CL) / (reta.CL - t.CL), 4, 0.04);
  }
  const duplo = conta(voa({ winglet: w({ forma: "duplo", inclinacao: 80, cordaPonta: 30, baixo: { altura: 40, inclinacao: 60 } }) }), 4, 100);
  verdade("duplo: a costurada conta na asa, a enterrada à parte", duplo.superficies.length === 2, duplo.superficies.map((s) => s.nome).join(" | "));
  const placa = conta(voa({ winglet: w({ forma: "placa" }) }), 4, 100);
  verdade("placa: fora da conta, com aviso", placa.avisos.some((x) => x.includes("placa")));
}

console.log("\n# Cauda, pose e fuselagem");
{
  const a = asa("2412", 400), h = asa("0010", 150, { mais: { pose: { x: 400, y: 20, z: 0, giro: 0 } } });
  const deriva = asa("0010", 100, { mais: { inteira: false, vertical: true, pose: { x: 400, y: 20, z: 0, giro: 0 } } });
  const so = conta(a, 4), e: EntradaCp = { asas: [{ nome: "Asa", param: a }, { nome: "Deriva", param: deriva }, { nome: "Estabilizador", param: { ...h, superficies: [movel({ tipo: "profundor", ate: 150, deflexao: -5 })] } }], cg: [25, 0, 0], condicao: { alfa: 4 }, temFuselagem: true };
  const r = calcularCp(e), sem = calcularCp({ ...e, asas: [e.asas[0], e.asas[1], { nome: "Estabilizador", param: h }] });
  verdade("cauda leva o ponto neutro para trás", sem.pontoNeutro! > so.pontoNeutro! + 10, `${so.pontoNeutro!.toFixed(1)} → ${sem.pontoNeutro!.toFixed(1)} mm`);
  verdade("profundor para cima, com a deriva fora da lista: nariz para cima", r.Cm > sem.Cm + 0.02);
  verdade("com fuselagem: aviso", r.avisos.includes(AVISO_FUSELAGEM) && !so.avisos.includes(AVISO_FUSELAGEM));
  const v = calcularCp({ ...e, asas: [e.asas[0], { nome: "V", param: { ...h, inteira: false, espelhar: true, pose: { x: 400, y: 0, z: 0, giro: 35 }, winglet: undefined } }] });
  verdade("cauda em V", v.pontoNeutro! > so.pontoNeutro! + 5);
  let msg = "";
  try { conta(a, 4, NaN); } catch (x) { msg = (x as Error).message; }
  verdade("CG sem número: recusa", msg.includes("centro de massa"));
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
