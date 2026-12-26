// O que falta: outras fuselagens e a cauda, parede medida no caminho por malha, e a cavidade sem booleana no kernel.
import { partesDoModelo, type ParteAsa, type ParteFuselagem } from "../../src/aeronave/modelos";
import { secoesDoModelo, superficieFuselagem } from "../../src/aeronave/fuselagem";
import type { FeatureFuselagem } from "../../src/aeronave/tipos";
import type { ParamAsa } from "../../src/model";
import { volumeFino } from "../../src/kernel/avaliar";
import { agora, asaExterna, comCavidades, distanciaMalha, distanciaPele, fus, resumo, s1, secoesInternas, tempo, type Malha } from "./comum";
import { leitor } from "./leitor";
import { balanco, estruturaAsa, estruturaFuselagem, PADRAO, peleAsa, peleFuselagem, type Tipo } from "./gerar";
import type { M } from "./malha";
const caso = process.argv[2], partes = partesDoModelo("convencional"), T = 0.45, O = { ...PADRAO, parede: T, nervura: T };
const pontos = (m: M) => { const g = m.getMesh(), o: [number, number, number][] = []; for (let i = 0; i < g.vertProperties.length; i += g.numProp) o.push([g.vertProperties[i], g.vertProperties[i + 1], g.vertProperties[i + 2]]); return o; };
const como = (m: M) => { const g = m.getMesh(); return { vertices: [...g.vertProperties], triangulos: [...g.triVerts] } as unknown as Malha; };
const faixa = (d: number[]) => `${Math.min(...d).toFixed(3)}/${(d.reduce((a, b) => a + b, 0) / d.length).toFixed(3)}/${Math.max(...d).toFixed(3)}`;
if (caso === "parede") {
  const p = { ...(partes.find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as ParamAsa, ext = peleAsa(p, 0), int = peleAsa(p, T, 0, 0.3), e = como(ext);
  const L = 500, q = pontos(int).filter((v) => v[2] > 5 && v[2] < L - 5), passo = Math.ceil(q.length / 200);
  console.log(`asa por anéis: volume ${(ext.volume() / 1000).toFixed(2)} (kernel ${(volumeFino(asaExterna(p)) / 1000).toFixed(2)}); parede pedida ${T}: ${faixa(q.filter((_, i) => i % passo === 0).map((v) => distanciaMalha(v, e)))}`);
  const s = (partes.find((x) => x.nome === "Fuselagem") as ParteFuselagem).secoes, f = superficieFuselagem({ modo: "secoes", secoes: s } as unknown as FeatureFuselagem)!;
  const fi = pontos(peleFuselagem(secoesInternas(s, T, true, leitor(s)))).filter((v) => v[0] > s[0].x + 5 && v[0] < s[s.length - 1].x - 5), pf = Math.ceil(fi.length / 200);
  console.log(`fuselagem por anéis: volume ${(peleFuselagem(s).volume() / 1000).toFixed(2)} (kernel ${(volumeFino(fus(s)) / 1000).toFixed(2)}); parede ${faixa(fi.filter((_, i) => i % pf === 0).map((v) => distanciaPele(v, f)))}`);
}
if (caso === "fuselagens") for (const m of ["aeromodelo", "caixote", "planador"] as const) {
  const sec = secoesDoModelo(m), ler = leitor(sec), x0 = sec[0].x, x1 = sec[sec.length - 1].x;
  try {
    const tab = secoesInternas(sec, 0.9, true, ler).filter((s) => s.x > x0 + 0.9 && s.x < x1 - 0.9);
    const ext = fus(sec), [r, t] = tempo(() => comCavidades(ext, [fus(tab)]));
    resumo(`${m}: cavidade no kernel`, r, t);
  } catch (e) { console.log(`${m}: kernel FALHOU ${(e as Error).message}`); }
  for (const tipo of ["casca", "semimonocoque", "trelica"] as Tipo[]) {
    const t = agora();
    try { const g = estruturaFuselagem({ secoes: sec } as ParteFuselagem, tipo, O), v = g.corpo.volume() / 1000; console.log(`  malha ${tipo}: ${s1(agora() - t)}, ${v.toFixed(1)} cm³, ${g.corpo.status()}, ${g.corpo.decompose().filter((x) => x.volume() > 0).length} pedaço(s), balanço ${balanco({ nome: "", corpo: g.corpo, eixo: 0, sentido: 1 }).area.toFixed(1)} cm²`); } catch (e) { console.log(`  malha ${tipo}: FALHOU ${(e as Error).message}`); }
  }
}
if (caso === "cauda") for (const n of ["Estabilizador", "Deriva"]) for (const [d, tubo] of [["sem tubo", null], ["tubo Ø4", { d: 4, folga: 0.1, parede: T }]] as const) {
  const p = partes.find((x) => x.nome === n) as ParteAsa, t = agora();
  for (const tipo of ["casca", "semimonocoque"] as Tipo[]) try { const g = estruturaAsa(p, tipo, { ...O, passo: 60, tubo }), v = g.corpo.volume() / 1000; console.log(`${n} ${tipo}, ${d}: ${s1(agora() - t)}, ${v.toFixed(1)} cm³ = ${(v * 1.26).toFixed(0)} g, ${g.corpo.decompose().filter((x) => x.volume() > 0).length} pedaço(s), balanço ${balanco({ nome: "", corpo: g.corpo, eixo: 2, sentido: 1 }).area.toFixed(1)} cm²`); } catch (e) { console.log(`${n} ${tipo}, ${d}: FALHOU ${(e as Error).message}`); }
}
