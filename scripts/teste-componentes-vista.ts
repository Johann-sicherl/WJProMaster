// Componentes na vista (B7a-2, docs/global/componentes-aeromodelo.md §3.7): posição sugerida, conferência da peça inteira
// (quem se toca, quem passa da casca) e os eixos do arraste. Em Node, sem kernel, com fichas da base.
// Rodar: pnpm exec tsx scripts/teste-componentes-vista.ts
import { partesDoModelo } from "../src/aeronave/modelos";
import { foraDaCasca, foraDasCascas, type Avaliado } from "../src/componentes/avisos";
import { conferirComponentes, type Conferencia } from "../src/componentes/conferencia";
import baterias from "../src/componentes/dados/bateria.json";
import helices from "../src/componentes/dados/helice.json";
import motores from "../src/componentes/dados/motorEletrico.json";
import receptores from "../src/componentes/dados/receptor.json";
import servos from "../src/componentes/dados/servo.json";
import { porComponente } from "../src/componentes/edicao";
import { encaixeDa, receitaDa } from "../src/componentes/geradores/registro";
import { aplicar, compor, lugarDaPose, PARADO, type PoseLivre } from "../src/componentes/lugar";
import { ehReceita } from "../src/componentes/receita";
import { posicaoSugerida } from "../src/componentes/sugestao";
import type { V3 } from "../src/componentes/tipos";
import { formaDaFuselagem } from "../src/aeronave/estrutura/forma";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { documentoVazio, type Documento, type Feature, type FeatureAsa, type FeatureComponente, type Ficha } from "../src/model";
import { arrasteDoComponente } from "../src/ui/painelComponente";

let falhas = 0;
function ok(nome: string, cond: boolean, det: unknown = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det !== "" && !cond ? ` (${JSON.stringify(det)})` : ""}`);
}
const copiar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const desenhavel = (l: { registros: unknown[] }) => ({ ...copiar(l.registros.find((r) => ehReceita(receitaDa(r as Ficha))) as Ficha), origem: "base" as const });
const BATERIA = desenhavel(baterias), HELICE = desenhavel(helices), MOTOR = desenhavel(motores), RECEPTOR = desenhavel(receptores), SERVO = desenhavel(servos);
const P0: PoseLivre = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };

/** Convencional de 1,5 m; `mudar` mexe nas partes. */
function aviao(mudar: (partes: Feature[]) => void = () => {}): Documento {
  const partes = copiar(partesDoModelo("convencional", { envergadura: 1500 })).map((p, i) => ({ ...p, id: `p${i}`, nome: `${p.tipo} ${i}`, suprimida: false, aeronave: "g" })) as unknown as Feature[];
  mudar(partes);
  const d = documentoVazio();
  d.features = [{ id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature, ...partes];
  return d;
}
const fuselagem = (d: Documento) => d.features.find((f): f is FeatureFuselagem => f.tipo === "fuselagem")!;
const asa = (d: Documento) => d.features.find((f): f is FeatureAsa => f.tipo === "asa")!;
const por = (d: Documento, f: Ficha, pose: Partial<PoseLivre> = {}, o: object = {}) => porComponente(d, "g", f, { pose: { ...P0, ...pose }, ...o });
const sugerir = (d: Documento, f: Ficha) => porComponente(d, "g", f, { pose: posicaoSugerida(d, "g", f) });
function conferir(d: Documento): Conferencia {
  const g = conferirComponentes(d, d.features);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
const corpo = (c: FeatureComponente, f: Ficha) => { const r = receitaDa(f); if (!ehReceita(r)) throw 0; return aplicar(lugarDaPose(c.pose), r.apoio.blocos[0].centro); };

// ---------- posição sugerida ----------
{
  const d = aviao(), f = fuselagem(d), { de, ate } = formaDaFuselagem(f), nariz = de + f.pose.x, a = asa(d), raiz = a.estacoes[0].corda, ataque = a.pose!.x;
  const m = sugerir(d, MOTOR);
  ok("motor: no nariz, com o eixo para a frente", Math.abs(m.pose.x - nariz) <= 0.5 && m.pose.ry === 180 && m.pose.z === 0, m.pose);
  const h = sugerir(d, HELICE), eixo = compor(lugarDaPose(m.pose), encaixeDa(MOTOR));
  ok("hélice: no eixo do motor que ainda não tem", Math.hypot(...eixo.t.map((v, i) => v - lugarDaPose(h.pose).t[i])) < 1e-6 && h.pose.x < nariz, h.pose);
  const b = sugerir(d, BATERIA), cb = corpo(b, BATERIA);
  ok("bateria: entre 20 e 45 % da corda da raiz, no plano de simetria", cb[0] > ataque + 0.2 * raiz && cb[0] < ataque + 0.45 * raiz && Math.abs(cb[2]) <= 0.5, [cb, ataque, raiz]);
  const r = sugerir(d, RECEPTOR);
  ok("receptor: atrás da bateria, sem encostar", corpo(r, RECEPTOR)[0] > cb[0] && !conferir(d).avisos.get(r.id)?.some((x) => /podem se tocar/.test(x)), [r.pose, conferir(d).avisos.get(r.id)]);
  const s = sugerir(d, SERVO), s2 = sugerir(d, SERVO), cs = corpo(s, SERVO);
  ok("servo: na metade da frente da corda, fora da fuselagem", cs[0] > ataque && cs[0] < ataque + 0.5 * raiz && s.pose.z > 100, s.pose);
  ok("o segundo servo não nasce em cima do primeiro", s2.pose.z < s.pose.z && !conferir(d).avisos.get(s2.id)?.some((x) => /podem se tocar/.test(x)), s2.pose);
  ok("todos dentro do comprimento da fuselagem", [m, b, r, s].every((c) => c.pose.x >= nariz - 1 && c.pose.x <= nariz + ate - de));
  const vazio = documentoVazio();
  vazio.features = [d.features[0]];
  ok("sem fuselagem nem asa: a origem", JSON.stringify(posicaoSugerida(vazio, "g", BATERIA)) === JSON.stringify(P0));
  const longe = aviao((l) => { for (const p of l) if (p.tipo === "fuselagem" || p.tipo === "asa") { p.pose!.x += 300; p.pose!.y += 40; } }), q = posicaoSugerida(longe, "g", MOTOR);
  ok("a pose das partes conta", Math.abs(q.x - m.pose.x - 300) <= 1 && Math.abs(q.y - m.pose.y - 40) <= 1, q);
}

// ---------- conferência ----------
{
  const d = aviao(), meio = posicaoSugerida(d, "g", BATERIA), b = por(d, BATERIA, meio), s = por(d, SERVO, meio), c = conferir(d);
  ok("dois no mesmo lugar: o aviso vai para os dois, com os nomes", [b, s].every((x) => c.avisos.get(x.id)?.some((t) => t.includes(b.nome) && t.includes(s.nome) && /podem se tocar: [\d.,]+ mm/.test(t))), [...c.avisos]);
  s.pose = { ...P0, x: 0, y: 900 };
  ok("longe da peça: passa da casca, e o outro fica sem aviso de toque", conferir(d).avisos.get(s.id)?.length === 1 && /da casca/.test(conferir(d).avisos.get(s.id)![0]) && !conferir(d).avisos.get(b.id)?.some((t) => /tocar/.test(t)));
  s.suprimida = true;
  ok("suprimido não é conferido", !conferir(d).avisos.has(s.id));
  s.suprimida = false;
  const m = por(d, MOTOR, { x: -500 });
  ok("motor fora não avisa", !conferir(d).avisos.has(m.id));
  const movel = (tipo: string) => [{ id: 1, tipo, de: 200, ate: 300, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario" } as never];
  asa(d).superficies = movel("aileron");
  ok("asa com aileron é conferida como a sem móvel", !conferir(d).naoConferidos.size && /da casca/.test(conferir(d).avisos.get(s.id)?.[0] ?? ""), [...conferir(d).naoConferidos]);
  asa(d).superficies = movel("flapFenda");
  const n = conferir(d);
  ok("parte que não dá para conferir: diz que não conferiu, com o motivo, e não avisa", !n.avisos.has(s.id) && /não conferido.*só para superfície articulada/.test(n.naoConferidos.get(s.id) ?? ""), [...n.naoConferidos]);
}
{
  const d = aviao(), m = por(d, MOTOR, { x: -300 }), l = compor(lugarDaPose(m.pose), encaixeDa(MOTOR)), h = por(d, HELICE, { x: l.t[0], y: l.t[1], z: l.t[2] });
  ok("hélice no eixo do motor conta como montada", !conferir(d).avisos.size, [...conferir(d).avisos]);
  h.pose.y += 4;
  ok("fora do eixo, avisa", conferir(d).avisos.has(h.id) && conferir(d).avisos.has(m.id));
}
{
  const d = aviao(), meio = posicaoSugerida(d, "g", SERVO), l = Array.from({ length: 6 }, () => por(d, SERVO, meio)), t = conferir(d).avisos.get(l[0].id)!;
  ok("muitos avisos: três e quantos faltam", t.filter((x) => /tocar/.test(x)).length === 3 && /^E mais \d+\.$/.test(t[3]), t);
}
{
  // tubo reto de 300 mm: dois emendados em x = 300, e uma peça de 270 a 330
  const f = { ...fuselagem(aviao()), modo: "secoes" as const, secoes: [0, 150, 300].map((x, id) => ({ id, x, altura: 80, largura: 80, centroY: 0, canto: 0 })) };
  const casca = (x: number) => ({ id: `c${x}`, forma: formaDaFuselagem(f), parede: 0, pose: { x, y: 0, z: 0, giro: 0 } });
  const caixa = (t: V3): Avaliado => ({ nome: "C", unidade: { id: "c", lado: "original", lugar: { ...PARADO, t } }, apoio: { podeFicarFora: false, blocos: [{ que: "corpo", centro: [0, 0, 0], meia: [30, 2, 2] }] } });
  const uma = foraDasCascas([casca(0)]), duas = foraDasCascas([casca(0), casca(300)]), emenda = caixa([300, 0, 0]);
  ok("emenda de duas partes: passa 30 mm de cada uma e nada da união", [uma, foraDasCascas([casca(300)])].every((m) => Math.abs(m(emenda)!.medida - 30) < 1e-6) && !duas(emenda));
  ok("uma casca só: o mesmo que foraDaCasca", Math.abs(uma(emenda)!.medida - foraDaCasca([emenda], casca(0))[0].medida) < 1e-9);
  ok("preso a uma parte: só a casca dela vale", !!duas(emenda, "c0"));
  const ladoZ = { ...casca(0), pose: { x: 0, y: 0, z: 200, giro: 0 } }, la = caixa([150, 0, -200]);
  ok("parte espelhada: o outro lado também é casca", !!foraDasCascas([ladoZ])(la) && !foraDasCascas([{ ...ladoZ, espelhar: true }])(la));
}

// ---------- arraste ----------
{
  const d = aviao((l) => { const a = l.find((p) => p.tipo === "asa") as FeatureAsa; a.pose = { x: 100, y: 0, z: 0, giro: 90 }; }), livre = por(d, SERVO, { rx: 30, ry: 40 }), preso = por(d, SERVO, {}, { em: asa(d).id });
  const filho = por(d, SERVO, {}, { montadoEm: preso.id }), neto = por(d, SERVO, {}, { montadoEm: filho.id }), perto = (a: V3, b: V3) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  const e = arrasteDoComponente(d, livre).eixos;
  ok("solto: anda nos eixos da aeronave, tenha o giro que tiver", perto(e.x, [1, 0, 0]) && perto(e.y, [0, 1, 0]) && perto(e.z, [0, 0, 1]), e);
  const p = arrasteDoComponente(d, preso);
  ok("preso a parte girada de 90°: o Z dele sobe", perto(p.eixos.x, [1, 0, 0]) && perto(p.eixos.z, [0, 1, 0]), p.eixos);
  ok("leva o que está montado nele, em cadeia", [preso, filho, neto].every((x) => p.ids.has(x.id)) && p.ids.size === 3);
}

// ---------- tempo ----------
{
  const d = aviao();
  for (let i = 0; i < 60; i++) por(d, [SERVO, BATERIA, RECEPTOR][i % 3], { x: (i * 13) % 300, y: (i % 7) - 3, z: (i % 5) * 20 });
  let maior = 0;
  const t0 = performance.now(), g = conferirComponentes(d, d.features);
  for (;;) { const a = performance.now(), r = g.next(); maior = Math.max(maior, performance.now() - a); if (r.done) break; }
  const t1 = performance.now();
  (d.features.at(-1) as FeatureComponente).pose.x += 5;
  conferir(d);
  console.log(`     60 componentes: conferência ${(t1 - t0).toFixed(0)} ms, maior pedaço ${maior.toFixed(0)} ms; depois de mover um, ${(performance.now() - t1).toFixed(0)} ms, nesta máquina`);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
