// Componentes B2a: receita → malha fechada. Volume contra conta à mão (com o erro do facetamento previsto), furo no lugar e no diâmetro, recusas.
// As fichas daqui são FICTÍCIAS ("Fábrica de Teste"): os números não são de produto nenhum e não podem ir para src/componentes/dados.
import { readFileSync } from "node:fs";
import { conferir, lerStl, paraStl, type Malha } from "../src/aeronave/estrutura/malha";
import { conferirBase, fazerId, numero } from "../src/componentes/base";
import { faltaPara } from "../src/componentes/campos";
import { gerarServo } from "../src/componentes/geradores/servo";
import { AREA_DA_SECAO, ErroReceita, malhaDaPrimitiva, malhaDaReceita } from "../src/componentes/malha";
import { circulo, DESVIO, ehReceita, fatorDoPoligono, lados, retangulo, type Gerador, type P2, type PecaDaReceita, type Primitiva, type Receita } from "../src/componentes/receita";
import type { Apoio, Categoria, Furo, Registro, V3 } from "../src/componentes/tipos";

let falhas = 0;
function ok(nome: string, cond: boolean, det = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det && !cond ? ` (${det})` : ""}`);
}
/** Diferença relativa: a malha guarda 32 bits. */
const perto = (a: number, b: number, t = 1e-5) => Math.abs(a - b) <= t * Math.max(1e-9, Math.abs(b));

// ------------------------------------------------ medidas independentes do motor

/** Cada aresta em exatamente 2 triângulos, uma vez em cada sentido; nenhum triângulo com vértice repetido nem vértice sem uso. */
function defeito(m: Malha): string {
  const ida = new Map<string, number>(), usados = new Set(m.tri);
  for (let i = 0; i < m.tri.length; i += 3) {
    const t = [m.tri[i], m.tri[i + 1], m.tri[i + 2]];
    if (new Set(t).size < 3) return `triângulo ${i / 3} com vértice repetido`;
    t.forEach((a, k) => { const c = `${a},${t[(k + 1) % 3]}`; ida.set(c, (ida.get(c) ?? 0) + 1); });
  }
  for (const [c, n] of ida) {
    const [a, b] = c.split(",");
    if (n !== 1 || ida.get(`${b},${a}`) !== 1) return `aresta ${c}: ${n} de ida, ${ida.get(`${b},${a}`) ?? 0} de volta`;
  }
  if (!m.tri.length) return "malha vazia";
  if (usados.size !== m.pos.length / 3) return "vértice sem uso";
  return m.pos.every(Number.isFinite) ? "" : "coordenada inválida";
}
const medir = (m: Malha) => conferir(m, { eixo: 1 });
/** Voltas da malha em torno do ponto (ângulo sólido ÷ 4π): 1 dentro, 0 fora, −1 se estivesse do avesso. */
function voltas(m: Malha, p: V3): number {
  let s = 0;
  for (let i = 0; i < m.tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((e) => m.pos[3 * m.tri[i + k] + e] - p[e]));
    const la = Math.hypot(...a), lb = Math.hypot(...b), lc = Math.hypot(...c), e = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    const det = a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    s += 2 * Math.atan2(det, la * lb * lc + e(a, b) * lc + e(b, c) * la + e(c, a) * lb);
  }
  return Math.round(s / (4 * Math.PI) * 1e4) / 1e4;
}
/** Vazio logo dentro do diâmetro e cheio logo fora dele, em 24 direções; `eixo` = direção do furo. */
function furoCerto(m: Malha, centro: V3, d: number, eixo: 0 | 1 | 2): string {
  const [a, b] = [0, 1, 2].filter((k) => k !== eixo), folga = 0.02;
  if (voltas(m, centro) !== 0) return "centro cheio";
  for (let i = 0; i < 24; i++) {
    const ang = ((i + 0.37) * Math.PI) / 12, em = (r: number): V3 => { const p = [...centro] as V3; p[a] += r * Math.cos(ang); p[b] += r * Math.sin(ang); return p; };
    if (voltas(m, em(d / 2 - DESVIO - folga)) !== 0) return `cheio por dentro a ${Math.round((ang * 180) / Math.PI)}°`;
    if (voltas(m, em(d / 2 + folga)) !== 1) return `vazio por fora a ${Math.round((ang * 180) / Math.PI)}°`;
  }
  return "";
}
/** O conjunto de vértices é igual ao espelhado em Z. */
function simetricaEmZ(m: Malha): boolean {
  const c = (x: number) => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4), todos = new Set<string>();
  for (let i = 0; i < m.pos.length; i += 3) todos.add([m.pos[i], m.pos[i + 1], m.pos[i + 2]].map(c).join());
  for (let i = 0; i < m.pos.length; i += 3) if (!todos.has([m.pos[i], m.pos[i + 1], -m.pos[i + 2]].map(c).join())) return false;
  return true;
}
function caso(nome: string, p: Primitiva, volume: number, t = 1e-5): Malha {
  const m = malhaDaPrimitiva(p), d = defeito(m), v = medir(m).volume;
  ok(`${nome}: fechada, normais para fora`, !d, d);
  ok(`${nome}: volume ${volume.toFixed(2)} mm³`, perto(v, volume, t), `deu ${v}`);
  return m;
}
const caixaE = (m: Malha, min: V3, max: V3) => { const c = medir(m); return [0, 1, 2].every((k) => Math.abs(c.min[k] - min[k]) < 1e-4 && Math.abs(c.max[k] - max[k]) < 1e-4); };

// ------------------------------------------------ primitivas: volume à mão
const PI = Math.PI;
/** Área do disco como a malha o representa: a do círculo × o fator previsto. */
const disco = (r: number) => PI * r * r * fatorDoPoligono(lados(r));

for (const r of [0.5, 1, 1.5, 3, 5, 14, 30, 60]) {
  const n = lados(r), flecha = r * (1 - Math.cos(PI / n));
  ok(`círculo de raio ${r}: ${n} lados, múltiplo de 4, desvio ≤ ${DESVIO} mm`, n % 4 === 0 && flecha <= DESVIO + 1e-9, `desvio ${flecha}`);
}
ok("fator do polígono: 12 lados tiram 4,5 % da área", perto(fatorDoPoligono(12), 3 / PI, 1e-12));

const caixa = caso("caixa 40 × 36 × 20", { tipo: "caixa", centro: [3, 18, 0], meia: [20, 18, 10] }, 28800);
ok("caixa: 12 triângulos e limites exatos", caixa.tri.length === 36 && caixaE(caixa, [-17, 0, -10], [23, 36, 10]));
// tira os 4 cantos de 5 × 5 e devolve o disco de raio 5: 10 × (40 × 20 − 100 + área do disco)
const redonda = caso("caixa com canto de raio 5", { tipo: "caixa", centro: [0, 5, 0], meia: [20, 5, 10], raio: 5 }, 10 * (700 + disco(5)));
ok("caixa com canto: limites exatos e simétrica em Z", caixaE(redonda, [-20, 0, -10], [20, 10, 10]) && simetricaEmZ(redonda));
caso("caixa com raio igual à meia largura (oblongo)", { tipo: "caixa", centro: [0, 1, 0], meia: [20, 1, 4], raio: 9 }, 2 * (32 * 8 + disco(4)));

const cil = caso("cilindro em X, ø28 × 30", { tipo: "cilindro", de: [0, 0, 0], ate: [30, 0, 0], raio: 14 }, 30 * disco(14));
ok("cilindro: diâmetro exato nos extremos e simétrico em Z", caixaE(cil, [0, -14, -14], [30, 14, 14]) && simetricaEmZ(cil));
ok("cilindro: abaixo do volume redondo pelo erro previsto (menos de 1,5 %)", medir(cil).volume < 30 * PI * 196 && medir(cil).volume > 0.985 * 30 * PI * 196);
for (const [nome, ate] of [["−X", [-9, 0, 0]], ["Y", [0, 9, 0]], ["−Y", [0, -9, 0]], ["Z", [0, 0, 9]], ["−Z", [0, 0, -9]], ["inclinado", [4, 7, 4]]] as [string, V3][])
  caso(`cilindro em ${nome}`, { tipo: "cilindro", de: [0, 0, 0], ate, raio: 3 }, 9 * disco(3));

// cone: um terço do cilindro; tronco: πh/3 (R² + Rr + r²)
caso("revolução: cone", { tipo: "revolucao", eixo: "x", perfil: [[0, 0], [0, 6], [9, 0]] }, 3 * disco(6));
const fr = fatorDoPoligono(lados(6)), tronco = (10 * PI / 3) * (36 + 18 + 9) * fr;
caso("revolução: tronco em Y com o perfil ao contrário", { tipo: "revolucao", eixo: "y", perfil: [[10, 0], [10, 3], [0, 6], [0, 0]] }, tronco);
const anel = caso("revolução: anel ø20 × ø12 × 8", { tipo: "revolucao", eixo: "x", perfil: [[0, 6], [8, 6], [8, 10], [0, 10]] }, 8 * PI * (100 - 36) * fatorDoPoligono(lados(10)));
ok("anel: o miolo é vazio", voltas(anel, [4, 0, 0]) === 0 && voltas(anel, [4, 8, 0]) === 1);
const torre = malhaDaPrimitiva({ tipo: "revolucao", eixo: "y", perfil: [[0, 0], [0, 6], [4, 6], [4, 0]], origem: [10, 36, 0] });
ok("revolução fora da origem", caixaE(torre, [4, 36, -6], [16, 40, 6]) && simetricaEmZ(torre));

// placa em L: 30 × 20 − 20 × 10 = 400 mm²
const L: P2[] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 20], [0, 20]];
for (const eixo of ["x", "y", "z"] as const) {
  caso(`extrusão em L no eixo ${eixo}`, { tipo: "extrusao", contorno: L, eixo, de: -1, ate: 2 }, 1200);
  caso(`extrusão em L no eixo ${eixo}, percurso e alturas invertidos`, { tipo: "extrusao", contorno: [...L].reverse(), eixo, de: 2, ate: -1 }, 1200);
}
const emX = malhaDaPrimitiva({ tipo: "extrusao", contorno: L, eixo: "x", de: -1, ate: 2 }), emY = malhaDaPrimitiva({ tipo: "extrusao", contorno: L, eixo: "y", de: -1, ate: 2 }), emZ = malhaDaPrimitiva({ tipo: "extrusao", contorno: L, eixo: "z", de: -1, ate: 2 });
ok("extrusão: contorno em [y, z], [x, z] e [x, y]", caixaE(emX, [-1, 0, 0], [2, 30, 20]) && caixaE(emY, [0, -1, 0], [30, 2, 20]) && caixaE(emZ, [0, 0, -1], [30, 20, 2]));
caso("extrusão com pontos repetidos e no meio da reta", { tipo: "extrusao", contorno: [[0, 0], [5, 0], [5, 0], [10, 0], [10, 10], [5, 10], [0, 10], [0, 5], [0, 0]], eixo: "z", de: 0, ate: 1 }, 100);

// furos em fila e em grade, o caso que abre a malha no triangulador do three
const FUROS: P2[] = [-20, -12, -4, 4, 12, 20].flatMap((u) => [[u, -4], [u, 4]] as P2[]);
for (const [eixo, e] of [["x", 0], ["y", 1], ["z", 2]] as const) {
  const m = caso(`placa 50 × 16 × 2 com 12 furos ø3, eixo ${eixo}`, { tipo: "extrusao", contorno: retangulo(0, 0, 25, 8), furos: FUROS.map(([u, v]) => circulo(u, v, 3)), eixo, de: 0, ate: 2 }, 2 * (800 - 12 * disco(1.5)));
  const ruins = FUROS.map(([u, v]) => furoCerto(m, eixo === "x" ? [1, u, v] : eixo === "y" ? [u, 1, v] : [u, v, 1], 3, e)).filter(Boolean);
  ok(`placa, eixo ${eixo}: os 12 furos no lugar e no diâmetro`, !ruins.length, ruins[0]);
}

// sorteio com semente fixa: furos redondos e retangulares em grade, às vezes quase encostados
{
  let s = 7, piorV = 0, erro = "";
  const acaso = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 1500 && !erro; k++) {
    const nu = 1 + Math.floor(acaso() * 6), nv = 1 + Math.floor(acaso() * 4), furos: P2[][] = [];
    let a = 0;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      if (acaso() < 0.2) continue;
      const u = (i - (nu - 1) / 2) * 5, v = (j - (nv - 1) / 2) * 5;
      if (acaso() < 0.6) { const d = 1 + 3.9 * acaso(); furos.push(circulo(u, v, d)); a += disco(d / 2); }
      else { const mu = 1 + 1.4 * acaso(), mv = acaso() < 0.5 ? 1 : 2; furos.push(retangulo(u, v, mu, mv)); a += 4 * mu * mv; }
    }
    const U = nu * 2.5 + 0.5, V = nv * 2.5 + 0.5, m = malhaDaPrimitiva({ tipo: "extrusao", contorno: retangulo(0, 0, U, V), furos, eixo: "y", de: 0, ate: 1 });
    erro = defeito(m);
    piorV = Math.max(piorV, Math.abs(medir(m).volume / (4 * U * V - a) - 1));
  }
  ok("1.500 placas sorteadas: todas fechadas", !erro, erro);
  ok("1.500 placas sorteadas: volume igual à conta", piorV < 1e-5, `pior ${piorV}`);
}

// ------------------------------------------------ pá
// passo 0 = sem torção: tronco de pirâmide de seção A(c) = k · e · c², V = h/3 (A1 + √(A1 A2) + A2)
const A = (c: number, e = 0.1) => AREA_DA_SECAO * e * c * c;
caso("pá sem torção, de 20 a 100 mm, corda 20 → 10", { tipo: "pa", raio: 100, passo: 0, cordas: [[0.2, 20], [1, 10]], angulo: 0 }, (80 / 3) * (A(20) + Math.sqrt(A(20) * A(10)) + A(10)));
{
  const cordas: P2[] = Array.from({ length: 17 }, (_, i) => { const f = 0.12 + (0.88 * i) / 16; return [f, 8 + 40 * f * (1 - f) * 2.2]; });
  // com torção a seção não muda de área: integral de A por trapézios finos sobre a mesma corda linear por trecho
  let v = 0;
  for (let i = 1; i < cordas.length; i++) { const [f1, c1] = cordas[i - 1], [f2, c2] = cordas[i]; v += ((f2 - f1) * 127 * (A(c1) + A((c1 + c2) / 2) * 4 + A(c2))) / 6; }
  const pa: Primitiva = { tipo: "pa", raio: 127, passo: 152.4, cordas, angulo: 0, x: 5 };
  const m = caso("pá 10 × 6 pol. com torção (0,3 % de folga pela torção entre estações)", pa, v, 0.003);
  // a 75 % do raio a conta à mão dá β = atan(152,4 ÷ (2π · 95,25)) = 14,287°
  const j = cordas.findIndex(([f]) => Math.abs(f - 0.78) < 0.001), r = cordas[j][0] * 127, beta = Math.atan(152.4 / (2 * PI * r));
  const est: V3[] = [];
  for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i + 1] - r) < 1e-3) est.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
  const porZ = [...est].sort((a, b) => a[2] - b[2]), ataque = porZ[porZ.length - 1], fuga = porZ[0];
  ok("pá: 7 pontos na estação de 78 % do raio", est.length === 7, `${est.length}`);
  ok("pá: ataque para +Z e mais à frente em X que a fuga (passo positivo puxa para +X)", ataque[2] > 0 && ataque[0] > fuga[0]);
  // a face plana da seção são os três pontos de trás, numa reta: a inclinação dela é β
  const face = est.filter((p) => { const h = (p[0] - 5) * Math.cos(beta) - p[2] * Math.sin(beta); return Math.abs(h + 0.05 * cordas[j][1]) < 1e-3; }).sort((a, b) => a[2] - b[2]);
  const medido = Math.atan2(face[face.length - 1][0] - face[0][0], face[face.length - 1][2] - face[0][2]);
  ok("pá: ângulo da face plana = atan(passo ÷ 2πr)", face.length === 3 && Math.abs(medido - beta) < 1e-4, `${face.length} pontos, ${(medido * 180) / PI}° × ${(beta * 180) / PI}°`);
  ok("pá: a conta à mão a 75 % do raio dá 14,29°", Math.abs((Math.atan(152.4 / (2 * PI * 95.25)) * 180) / PI - 14.287) < 0.005);
  ok("pá: ponta no raio", Math.abs(medir(m).max[1] - 127) < 1e-4);
  const outra = malhaDaPrimitiva({ ...pa, passo: -152.4 }), c = medir(m), e = medir(outra);
  ok("pá: passo negativo é o espelho em Z, fechada e com as normais para fora", !defeito(outra) && perto(e.volume, c.volume) && Math.abs(e.max[2] + c.min[2]) < 1e-4 && Math.abs(e.min[2] + c.max[2]) < 1e-4 && Math.abs(e.max[0] - c.max[0]) < 1e-4);
  const quarto = medir(malhaDaPrimitiva({ ...pa, angulo: 90 }));
  ok("pá: ângulo de 90° leva +Y para +Z", Math.abs(quarto.max[2] - 127) < 1e-4 && Math.abs(quarto.min[1] + c.max[2]) < 1e-4);
}

// ------------------------------------------------ recusas
const recusa = (nome: string, p: Primitiva, trecho: string) => {
  try { malhaDaPrimitiva(p); ok(`recusa ${nome}`, false, "aceitou"); } catch (e) { ok(`recusa ${nome}`, e instanceof ErroReceita && e.message.includes(trecho), (e as Error).message); }
};
const Q = retangulo(0, 0, 10, 10), ex = (contorno: P2[], furos: P2[][] = []): Primitiva => ({ tipo: "extrusao", contorno, furos, eixo: "y", de: 0, ate: 1 });
recusa("medida que não é número", { tipo: "caixa", centro: [0, NaN, 0], meia: [1, 1, 1] }, "não é número");
recusa("caixa de espessura zero", { tipo: "caixa", centro: [0, 0, 0], meia: [1, 0, 1] }, "maior que zero");
recusa("cilindro sem comprimento", { tipo: "cilindro", de: [1, 1, 1], ate: [1, 1, 1], raio: 2 }, "comprimento");
recusa("cilindro de raio negativo", { tipo: "cilindro", de: [0, 0, 0], ate: [1, 0, 0], raio: -2 }, "raio");
recusa("extrusão sem altura", { tipo: "extrusao", contorno: Q, eixo: "x", de: 3, ate: 3 }, "altura");
recusa("contorno em linha", ex([[0, 0], [5, 0], [10, 0]]), "sem área");
recusa("contorno que se cruza", ex([[0, 0], [10, 10], [10, 0], [0, 6]]), "cruza");
recusa("contorno que volta sobre si", ex([[0, 0], [10, 0], [10, 10], [5, 10], [5, 15], [5, 10], [0, 10]]), "contorno");
recusa("furo que sai do contorno", ex(Q, [circulo(9, 0, 4)]), "sai do contorno");
recusa("furo fora do contorno", ex(Q, [circulo(30, 0, 4)]), "fora do contorno");
recusa("furos que se tocam", ex(Q, [circulo(0, 0, 4), circulo(3, 0, 4)]), "dois furos");
recusa("furo dentro de furo", ex(Q, [circulo(0, 0, 8), circulo(0, 0, 2)]), "dentro de outro");
recusa("perfil de revolução que passa do eixo", { tipo: "revolucao", eixo: "x", perfil: [[0, -1], [5, -1], [5, 4], [0, 4]] }, "outro lado");
recusa("perfil de revolução que toca o eixo num ponto", { tipo: "revolucao", eixo: "x", perfil: [[0, 0], [5, 4], [-5, 4]] }, "num ponto só");
recusa("pá sem a ponta", { tipo: "pa", raio: 100, passo: 50, cordas: [[0.2, 10], [0.9, 5]], angulo: 0 }, "cordas");
recusa("pá com ponta de corda zero", { tipo: "pa", raio: 100, passo: 50, cordas: [[0.2, 10], [1, 0]], angulo: 0 }, "cordas");

// ------------------------------------------------ fichas de exemplo, FICTÍCIAS, e montagem mínima só para o teste (os geradores são da B2b e B2c)
const ficha = (categoria: Categoria, modelo: string, forma: string, medidas: Record<string, number>, furos?: Furo[]): Registro => ({
  id: fazerId(categoria, "Fábrica de Teste", modelo), categoria, forma, fabricante: "Fábrica de Teste", modelo, estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO: ficha inventada para o teste da malha", data: "2026-12-27", oficial: false }],
  p: Object.fromEntries(Object.entries(medidas).map(([k, v]) => [k, { v, f: 1, t: "medido" as const }])),
  ...(furos ? { furos: { v: furos, f: 1, t: "medido" as const } } : {}),
});
const FICHAS = {
  servo: ficha("servo", "Servo de Exemplo", "padrao", { comprimento: 40, largura: 20, altura: 36, comprimentoComAbas: 54, abaEspessura: 2.5, abaAltura: 26, furosEntreX: 48, furosEntreZ: 10, furoDiametro: 4.4, eixoBorda: 10 }),
  motor: ficha("motorEletrico", "Motor de Exemplo", "outrunner", { diametro: 28, comprimento: 30, eixoDiametro: 4 }, [0, 1, 2, 3].map((i): Furo => ({ x: 0, y: [8, 0, -8, 0][i], z: [0, 8, 0, -8][i], d: 3, uso: "fixacao" }))),
  helice: ficha("helice", "Hélice de Exemplo", "fixa", { diametro: 254, passo: 152.4, pas: 2, furoCentral: 6 }),
  horn: ficha("horn", "Horn de Exemplo", "basePlana", { espessura: 2, baseComprimento: 24, baseLargura: 16, alturaUtil: 20 }, [10, 14, 18].map((y): Furo => ({ x: 0, y, z: 0, d: 1.6, uso: "acionamento" }))),
};
{
  const erros = Object.values(FICHAS).flatMap((r) => conferirBase([{ formato: "wjcomponentes", versao: 1, categoria: r.categoria, data: "2026-12-27", registros: [r] }]).filter((p) => p.nivel === "erro"));
  ok("fichas de exemplo passam na conferência da base", !erros.length, erros.map((e) => `${e.id} ${e.campo ?? ""} ${e.texto}`).join("; "));
  const falta = Object.values(FICHAS).flatMap((r) => faltaPara(r, "forma"));
  ok("fichas de exemplo têm tudo o que a forma exige", !falta.length, falta.join(", "));
}
const APOIO: Apoio = { blocos: [], furos: [], assento: { ponto: [0, 0, 0], normal: [0, 1, 0] }, acesso: { direcao: [0, 1, 0], curso: 0 }, saidas: [], cargas: [], ilustrativas: [], podeFicarFora: false };
const exemplo: Gerador = (r) => {
  const falta = faltaPara(r, "forma");
  if (falta.length) return { falta };
  const n = (k: string) => numero(r, k)!, furos = r.furos?.v ?? [];
  let pecas: PecaDaReceita[];
  if (r.categoria === "servo") {
    const [c, l, a] = [n("comprimento"), n("largura"), n("altura")], x = n("furosEntreX") / 2, z = n("furosEntreZ") / 2, y = n("abaAltura");
    pecas = [
      { nome: "corpo", cor: 0x30343a, p: { tipo: "caixa", centro: [0, a / 2, 0], meia: [c / 2, a / 2, l / 2], raio: 1 } },
      { nome: "abas", cor: 0x30343a, p: { tipo: "extrusao", contorno: retangulo(0, 0, n("comprimentoComAbas") / 2, l / 2), furos: [[x, z], [x, -z], [-x, z], [-x, -z]].map(([u, v]) => circulo(u, v, n("furoDiametro"))), eixo: "y", de: y, ate: y + n("abaEspessura") } },
      { nome: "torre", cor: 0x50555c, ilustrativa: true, p: { tipo: "revolucao", eixo: "y", perfil: [[0, 0], [0, 6], [3, 5], [3, 0]], origem: [c / 2 - n("eixoBorda"), a, 0] } },
    ];
  } else if (r.categoria === "motorEletrico") {
    pecas = [
      { nome: "base", cor: 0xb0b4b8, p: { tipo: "extrusao", contorno: circulo(0, 0, 22), furos: furos.map((f) => circulo(f.y, f.z, f.d)), eixo: "x", de: 0, ate: 3 } },
      { nome: "sino", cor: 0x7a1f24, p: { tipo: "cilindro", de: [3, 0, 0], ate: [n("comprimento"), 0, 0], raio: n("diametro") / 2 } },
      { nome: "eixo", cor: 0xd8dadc, p: { tipo: "cilindro", de: [n("comprimento"), 0, 0], ate: [n("comprimento") + 12, 0, 0], raio: n("eixoDiametro") / 2 } },
    ];
  } else if (r.categoria === "helice") {
    const R = n("diametro") / 2;
    pecas = [
      { nome: "cubo", cor: 0x202224, p: { tipo: "revolucao", eixo: "x", perfil: [[0, n("furoCentral") / 2], [10, n("furoCentral") / 2], [10, 9], [0, 9]] } },
      ...Array.from({ length: n("pas") }, (_, i): PecaDaReceita => ({ nome: `pá ${i + 1}`, cor: 0x202224, ilustrativa: true, p: { tipo: "pa", raio: R, passo: n("passo"), angulo: (360 * i) / n("pas"), x: 5, cordas: [[0.06, 10], [0.2, 18], [0.35, 24], [0.5, 23], [0.7, 19], [0.85, 14], [0.95, 9], [1, 5]] } })),
    ];
  } else {
    const [e, h] = [n("espessura"), n("alturaUtil")];
    pecas = [
      { nome: "base", cor: 0xf0f0f0, p: { tipo: "caixa", centro: [0, e / 2, 0], meia: [n("baseComprimento") / 2, e / 2, n("baseLargura") / 2] } },
      { nome: "aleta", cor: 0xf0f0f0, p: { tipo: "extrusao", contorno: [[-9, e], [9, e], [3, h], [-3, h]], furos: furos.map((f) => circulo(f.x, f.y, f.d)), eixo: "z", de: -e / 2, ate: e / 2 } },
    ];
  }
  return { pecas, apoio: APOIO, centroDeMassa: [0, 0, 0], ...(r.categoria === "helice" ? { mao: "direita" as const } : {}) };
};
const receitaDe = (r: Registro): Receita => { const x = exemplo(r); if (!ehReceita(x)) throw new Error(x.falta.join()); return x; };

for (const r of Object.values(FICHAS)) {
  const { malha, pecas } = malhaDaReceita(receitaDe(r)), d = defeito(malha), c = medir(malha), nt = malha.tri.length / 3;
  ok(`${r.modelo}: fechada, ${pecas.length} peças, ${nt} triângulos`, !d && c.pedacos === pecas.length, `${d} ${c.pedacos} pedaços`);
  ok(`${r.modelo}: os trechos cobrem a malha em ordem`, pecas.reduce((i, p) => (p.inicio === i && p.total > 0 ? i + p.total : -1), 0) === malha.tri.length);
  const sozinhas = pecas.every((p) => !defeitoDoTrecho(malha, p.inicio, p.total));
  ok(`${r.modelo}: cada peça fechada sozinha`, sozinhas);
  const relida = conferir(lerStl(paraStl(malha)), { eixo: 1 });
  ok(`${r.modelo}: STL relido sem aresta aberta e com o mesmo volume`, relida.abertas === 0 && perto(relida.volume, c.volume), `${relida.abertas} abertas`);
  ok(`${r.modelo}: ${r.categoria === "helice" ? "declara a mão" : "simétrico em Z"}`, r.categoria === "helice" ? receitaDe(r).mao === "direita" : simetricaEmZ(malha));
}
function trecho(m: Malha, inicio: number, total: number): Malha {
  const novo = new Map<number, number>(), pos: number[] = [];
  const tri = Array.from(m.tri.subarray(inicio, inicio + total), (i) => novo.get(i) ?? (novo.set(i, pos.length / 3), pos.push(...m.pos.subarray(3 * i, 3 * i + 3)), pos.length / 3 - 1));
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri) };
}
function defeitoDoTrecho(m: Malha, inicio: number, total: number): string { return defeito(trecho(m, inicio, total)); }
const peca = (r: Registro, nome: string): Malha => { const m = malhaDaReceita(receitaDe(r)), p = m.pecas.find((x) => x.nome === nome)!; return trecho(m.malha, p.inicio, p.total); };

{
  const abas = peca(FICHAS.servo, "abas"), ruins = [[24, 5], [24, -5], [-24, 5], [-24, -5]].map(([x, z]) => furoCerto(abas, [x, 27.25, z], 4.4, 1)).filter(Boolean);
  ok("servo: furos de 4,4 mm a 48 × 10 mm", !ruins.length, ruins[0]);
  ok("servo: volume das abas à mão, 2,5 × (54 × 20 − 4 furos)", perto(medir(abas).volume, 2.5 * (1080 - 4 * disco(2.2))));
  ok("servo: torre no eixo, a 10 mm da ponta do corpo", caixaE(peca(FICHAS.servo, "torre"), [4, 36, -6], [16, 39, 6]));
  const base = peca(FICHAS.motor, "base"), m = FICHAS.motor.furos!.v.map((f) => furoCerto(base, [1.5, f.y, f.z], f.d, 0)).filter(Boolean);
  ok("motor: 4 furos de 3 mm num círculo de 16 mm", !m.length, m[0]);
  const aleta = peca(FICHAS.horn, "aleta"), h = FICHAS.horn.furos!.v.map((f) => furoCerto(aleta, [f.x, f.y, 0], f.d, 2)).filter(Boolean);
  ok("horn: 3 furos de 1,6 mm em Z, a 10, 14 e 18 mm da base", !h.length, h[0]);
  // trapézio de bases 18 e 6 e altura 18, menos três furos, × 2
  ok("horn: volume da aleta à mão", perto(medir(aleta).volume, 2 * (216 - 3 * disco(0.8))));
  const cubo = peca(FICHAS.helice, "cubo"), hel = medir(malhaDaReceita(receitaDe(FICHAS.helice)).malha);
  ok("hélice: furo central de 6 mm e diâmetro de 254 mm", !furoCerto(cubo, [5, 0, 0], 6, 0) && Math.abs(hel.max[1] - 127) < 1e-3 && Math.abs(hel.min[1] + 127) < 1e-3);
  const semCorpo = { ...FICHAS.servo, p: { ...FICHAS.servo.p } };
  delete semCorpo.p.largura;
  const x = exemplo(semCorpo);
  ok("ficha sem uma medida da forma: diz qual falta, sem receita", !ehReceita(x) && x.falta.length === 1 && /largura/i.test(x.falta[0]));
  let msg = "";
  try { malhaDaReceita({ ...receitaDe(FICHAS.servo), pecas: [{ nome: "abas", cor: 0, p: ex(Q, [circulo(9, 0, 4)]) }] }); } catch (e) { msg = (e as Error).message; }
  ok("erro na receita diz a peça", msg.startsWith("abas: "), msg);
}

// ------------------------------------------------ servos da base, pelo gerador de verdade
{
  const base = JSON.parse(readFileSync("src/componentes/dados/servo.json", "utf8")).registros as Registro[];
  const v = (r: Registro, k: string): number | undefined => { const x = r.p[k]?.v; return typeof x === "number" ? x : undefined; };
  ok("base de servos: 14 fichas", base.length === 14, String(base.length));
  const abertos: string[] = [];
  for (const r of base) {
    const x = gerarServo(r);
    if (!ehReceita(x)) { ok(`${r.modelo}: tem receita`, false, x.falta.join()); continue; }
    let m;
    try { m = malhaDaReceita(x); } catch (e) { ok(`${r.modelo}: desenha`, false, (e as Error).message); continue; }
    const d = defeito(m.malha), sozinhas = m.pecas.every((p) => !defeitoDoTrecho(m.malha, p.inicio, p.total));
    ok(`${r.modelo}: desenha, malha fechada e simétrica em Z`, !d && sozinhas && simetricaEmZ(m.malha), d);
    const p = m.pecas.find((q) => q.nome === "abas");
    if (!p) continue;
    // área da aba = retângulo − furos; o aberto tira meio círculo e o trecho reto até a ponta
    const comp = v(r, "comprimento")!, t = (v(r, "comprimentoComAbas") ?? comp * 1.35) / 2, w = v(r, "largura")! / 2;
    const esp = v(r, "abaEspessura") ?? v(r, "altura")! * 0.07;
    let area = 4 * t * w, rasgos = 0;
    for (const f of x.apoio.furos) {
      const raio = f.d / 2, resto = t - Math.abs(f.x);
      if (resto <= raio + 0.01) { rasgos++; area -= disco(raio) / 2 + 2 * raio * resto; } else area -= disco(raio);
    }
    if (rasgos) abertos.push(r.modelo);
    const abas = trecho(m.malha, p.inicio, p.total), deu = medir(abas).volume;
    ok(`${r.modelo}: volume das abas à mão (${(area * esp).toFixed(2)} mm³)`, perto(deu, area * esp), `deu ${deu}`);
    if (r.modelo === "D85MG") {
      // 39,8 × 13 × 2 e dois rasgos de Ø4,5 (12 lados) com o centro a 2,25 da ponta: meio dodecágono = 1,5 r²
      const meio = 1.5 * 2.25 ** 2;
      ok("D85MG: volume com os rasgos por fórmula", perto(deu, 2 * (39.8 * 13 - 2 * (meio + 4.5 * 2.25))), `deu ${deu}`);
      const y = x.apoio.furos[0].y + 1;
      ok("D85MG: rasgo aberto até a ponta, cheio ao lado", [-1, 1].every((l) => voltas(abas, [l * 19.85, y, 0.1]) === 0 && voltas(abas, [l * 19.85, y, 2.3]) === 1 && voltas(abas, [l * 15.3, y, 0.1]) === 1));
      ok("D85MG: apoio guarda os furos reais", x.apoio.furos.length === 2 && x.apoio.furos.every((f) => Math.abs(Math.abs(f.x) - 17.65) < 1e-9 && f.d === 4.5 && f.z === 0));
    }
  }
  ok("rasgo aberto só nas quatro fichas conferidas nas folhas", abertos.sort().join() === "D85MG,HS-5085MG,HS-82MG,HS-85MG", abertos.join());

  // fictícios: dois furos por aba, fechados e abertos, padrão e deitado
  for (const forma of ["padrao", "asa"]) for (const [nome, entreX, rasgos] of [["fechados", 48, 0], ["abertos", 50, 4]] as const) {
    const x = gerarServo(ficha("servo", "Servo de Exemplo", forma, { ...Object.fromEntries(Object.keys(FICHAS.servo.p).map((k) => [k, v(FICHAS.servo, k)!])), furosEntreX: entreX }));
    if (!ehReceita(x)) { ok(`servo fictício ${forma}: tem receita`, false); continue; }
    const m = malhaDaReceita(x), p = m.pecas.find((q) => q.nome === "abas")!, abas = trecho(m.malha, p.inicio, p.total);
    const area = 1080 - (4 - rasgos) * disco(2.2) - rasgos * (disco(2.2) / 2 + 4.4 * 2);
    ok(`servo ${forma}, dois furos ${nome} por aba: fechada e com o volume certo`, !defeito(abas) && perto(medir(abas).volume, 2.5 * area), `${defeito(abas)} ${medir(abas).volume}`);
  }
}

{
  const rs = Object.values(FICHAS).map(receitaDe), t0 = performance.now();
  for (let i = 0; i < 15; i++) rs.forEach(malhaDaReceita);
  console.log(`     60 malhas em ${(performance.now() - t0).toFixed(0)} ms neste computador (só informa)`);
}

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log("\ncomponentes, malha: tudo certo");
