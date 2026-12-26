// Medição 3: cavernas, reforçadores e treliça na fuselagem do modelo convencional de 1 m, em sólido e em malha.
import { type Shape3D } from "replicad";
import { partesDoModelo, type ParteFuselagem } from "../../src/aeronave/modelos";
import { superficieFuselagem } from "../../src/aeronave/fuselagem";
import type { FeatureFuselagem, SecaoFuselagem } from "../../src/aeronave/tipos";
import { listarSolidos } from "../../src/kernel/topologia";
import { agora, booleana, comCavernas, comCavidades, fus, memoria, placa, resumo, s1, secoesInternas, tempo } from "./comum";
import { leitor } from "./leitor";
import { deAneis, Manifold, mostrar, type M, type V3 } from "./malha";
const caso = process.argv[2] ?? "cavernas";
const sec = (partesDoModelo("convencional").find((p) => p.nome === "Fuselagem") as ParteFuselagem).secoes;
const x0 = sec[0].x, x1 = sec[sec.length - 1].x, T = 0.9, H = 5;
const cav = Array.from({ length: 9 }, (_, i) => x0 + 80 + i * 80).filter((x) => x < x1 - 20);
const ler = leitor(sec);
const parede = comCavernas(x0 + T, x1 - T, T, cav, H, 1.8);
const tabCav = secoesInternas(sec, parede, true, ler), tabMiolo = secoesInternas(sec, T + H, true, ler);
/** 8 placas longitudinais radiais em volta do eixo; `cy` acompanha o meio da fuselagem deste modelo (0) */
const giros = [0, 45, 90, 135];
const aneis = (s: SecaoFuselagem[], n = 48, passo = 6) => {
  const f = superficieFuselagem({ modo: "secoes", secoes: s } as unknown as FeatureFuselagem)!;
  const xs = [...new Set([...s.map((v) => v.x), ...Array.from({ length: Math.ceil((f.x1 - f.x0) / passo) + 1 }, (_, i, ) => Math.min(f.x1, f.x0 + i * passo))])].sort((a, b) => a - b);
  return xs.map((x) => [...Array.from({ length: n }, (_, i) => f.ponto(x, i / n, "esquerda")), ...Array.from({ length: n }, (_, i) => f.ponto(x, 1 - i / n, "direita"))] as V3[]);
};
/** Janelas triangulares de uma face da treliça (zigue-zague entre longarinas), como [x, y] no plano da face */
function janelas(alt: (x: number) => number, passo: number, barra: number): [number, number][][] {
  const out: [number, number][][] = [];
  for (let x = x0 + 25, i = 0; x + passo < x1 - 10; x += passo / 2, i++) {
    const s = i % 2 ? 1 : -1, m = x + passo / 2, y = (q: number) => alt(q) / 2 - barra;
    if (y(x + passo) < 4) break;
    // triângulo com a base numa longarina e a ponta na outra, afinado pela largura da barra
    const b = barra * 1.1;
    out.push([[x + b, -s * y(x + b)], [x + passo - b, -s * y(x + passo - b)], [m, s * (y(m) - b * 0.4)]]);
  }
  return out;
}
const lados = janelas((x) => ler(Math.min(x1, x)).altura * 0.82, 70, 5), topo = janelas((x) => ler(Math.min(x1, x)).largura * 0.82, 70, 5);

if (caso === "cavernas" || caso === "reforcos") {
  const [ext] = tempo(() => fus(sec)), [int, ti] = tempo(() => fus(tabCav));
  resumo(`sólido: interna com ${cav.length} cavernas`, int, ti, `${tabCav.length} seções, ${memoria()} MB`);
  if (caso === "cavernas") { const [r, t] = tempo(() => comCavidades(ext, [int])); resumo("sólido: casca + cavernas", r, ti + t, `montagem ${s1(t)}`); }
  else {
    const miolo = fus(tabMiolo);
    const [tiras, ta] = tempo(() => booleana("Cut", giros.map((g) => placa((x0 + x1) / 2, 0, x1 - x0 + 50, 1.2, 0, 200).rotate(g, [0, 0, 0], [1, 0, 0]) as Shape3D), [miolo]));
    const [cel, tb] = tempo(() => listarSolidos(booleana("Cut", [int], listarSolidos(tiras))));
    const [r, t] = tempo(() => comCavidades(ext, cel));
    resumo("sólido: casca + cavernas + 8 reforçadores", r, ti + ta + tb + t, `tiras ${s1(ta)}, corte ${s1(tb)}, ${cel.length} célula(s)`);
  }
}
if (caso === "malha") {
  let t = agora();
  const ext = deAneis(aneis(sec)); mostrar("malha: externa por anéis", ext, t);
  t = agora(); const int = deAneis(aneis(tabCav)); mostrar("malha: interna com cavernas", int, t);
  t = agora(); mostrar("malha: casca + cavernas", ext.subtract(int), t);
  t = agora();
  const miolo = deAneis(aneis(tabMiolo));
  const tiras = Manifold.union(giros.map((g) => Manifold.cube([x1 - x0 + 50, 200, 1.2], true).rotate([g, 0, 0]).translate([(x0 + x1) / 2, 0, 0]))).subtract(miolo);
  mostrar("malha: casca + cavernas + 8 reforçadores", ext.subtract(int.subtract(tiras)), t);
  t = agora();
  const grosso = ext.subtract(deAneis(aneis(tabMiolo)));
  const furo = (l: [number, number][][], g: number) => l.map((q) => Manifold.extrude([q[0] && ((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]) > 0 ? q : [...q].reverse())] as any, 200, 0, 0, [1, 1], true).rotate([g, 0, 0]));
  const w: M[] = [...furo(lados, 0), ...furo(topo, 90)];
  mostrar("malha: treliça (casca de 5,9 com janelas)", grosso.subtract(Manifold.union(w)), t, `${w.length} janelas passantes`);
}
if (caso === "trelica") {
  const { draw } = await import("replicad");
  const ext = fus(sec), miolo = fus(secoesInternas(sec, T + H, true, ler));
  const prisma = (q: [number, number][], g: number) => (draw(q[0]).lineTo(q[1]).lineTo(q[2]).close().sketchOnPlane("XY", -100) as any).extrude(200).rotate(g, [0, 0, 0], [1, 0, 0]) as Shape3D;
  const w = [...lados.map((q) => prisma(q, 0)), ...topo.map((q) => prisma(q, 90))];
  const [grosso, ta] = tempo(() => booleana("Cut", [ext], [miolo]));
  const [r, t] = tempo(() => booleana("Cut", [grosso], w));
  resumo("sólido: treliça", r, ta + t, `${w.length} janelas passantes, casca ${s1(ta)}, janelas ${s1(t)}, ${memoria()} MB`);
}
