// Teste do recurso Asa (src/aerofolios/asa.ts, src/kernel/asa.ts) em Node: critérios 6, 7, 8, 11 e 14 de
// docs/funcional/aerofolios.md §10, transição suave, deriva, recusas que dizem o painel, nomes de faces e arestas
// que resistem à edição (filete, esboço sobre a ponta) e tempo de reconstrução.
import opencascade from "replicad-opencascadejs";
import { DistanceQuery, makeVertex, setOC, type Face, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { areaComSinal } from "../src/aerofolios/curva";
import { contornoNaca, interpretarNaca, pontoNaca } from "../src/aerofolios/naca";
import { perfilDeTexto, perfilNaca } from "../src/aerofolios/perfil";
import { conferirTabela, converterModo, estacaoNova, idEstacao, montarAsa, paramAsaPadrao, planta, usarPerfil, valoresAsa } from "../src/aerofolios/asa";
import { documentoVazio, novaFeature, novoEsboco, validarDocumento, type AssinaturaAresta, type AssinaturaFace, type EstacaoAsa, type Feature, type FeatureAsa, type FeatureExtrusao, type FeatureFilete, type ParamAsa, type Vec3 } from "../src/model";
import * as op from "../src/esboco/operacoes";
import { exportar, pecaAtual, regenerar } from "../src/kernel/regenerar";
import { massa, verificar } from "../src/kernel/avaliar";
import { solidoAsa } from "../src/kernel/asa";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
const t0 = performance.now();
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number, esperado: number, tol: number) =>
  verdade(nome, Math.abs(v - esperado) <= tol, `${v.toFixed(5)} (esperado ${esperado.toFixed(5)} ± ${tol})`);
function recusa(nome: string, f: () => unknown, ...trechos: string[]) {
  let msg = "(não recusou)";
  try {
    f();
  } catch (e) {
    msg = (e as Error).message;
  }
  verdade(`recusa: ${nome}`, trechos.every((t) => msg.includes(t)), `→ "${msg}"`);
}
const pct = (v: number, ref: number) => 100 * (v / ref - 1);

type Linha = Partial<EstacaoAsa> & { corda: number; posicao: number; naca?: string };
function asa(linhas: Linha[], geral: Partial<ParamAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), ...geral };
  const base = f.estacoes[0];
  f.estacoes = [];
  linhas.forEach(({ naca = "2412", ...l }) => {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  });
  return f;
}
/** área da seção (÷ c²) pela fórmula do NACA, com 4001 pontos por lado */
const areaNaca = (d: string) => Math.abs(areaComSinal(contornoNaca(interpretarNaca(d), "aberto", 4001)));
/** volume de tronco: mesmo perfil, cordas mudando em linha reta */
const tronco = (A: number, e: [number, number][]) => e.reduce((s, [c, z], i) => (i ? s + (A * (z - e[i - 1][1]) * (c * c + c * e[i - 1][0] + e[i - 1][0] ** 2)) / 3 : 0), 0);
const semErros = (nome: string, r: ReturnType<typeof regenerar>) => verdade(`${nome}: sem erros nem avisos`, !r.erros.length && !r.avisos.length, [...r.erros, ...r.avisos].map((e) => e.mensagem).join(" | "));
const valida = (nome: string, s: Shape3D) => verdade(`${nome}: sólido válido, 1 corpo`, verificar(s).valida && s.solids.length === 1);
const distancia = (q: DistanceQuery, p: Vec3) => q.distanceTo(makeVertex(p));

// ---------- critério 6: contorno no kernel × curva teórica do NACA ----------
for (const d of ["0012", "2412", "4415", "23012"]) {
  const n = interpretarNaca(d), corda = 200;
  const s = solidoAsa(asa([{ corda, posicao: 0, naca: d }, { corda, posicao: 100, naca: d }], { fugaMinima: 0, inteira: false }));
  const consultas = [new DistanceQuery(s.faces.find((f) => f.entidade === "extradorso2")!.face), new DistanceQuery(s.faces.find((f) => f.entidade === "intradorso2")!.face)];
  let pior = 0;
  // o perfil normalizado tem o ataque no ponto da corda e a corda = 1, como a fórmula
  for (let i = 0; i <= 60; i++) for (const lado of [1, -1] as const) {
    const [x, y] = pontoNaca(n, (1 - Math.cos((Math.PI * i) / 60)) / 2, lado, "aberto");
    pior = Math.max(pior, Math.min(...(i > 6 ? [consultas[lado === 1 ? 0 : 1]] : consultas).map((q) => distancia(q, [x * corda, y * corda, 40]))));
  }
  verdade(`critério 6: NACA ${d} no kernel a < 0,01 % da corda da fórmula`, pior / corda < 1e-4, `(pior ${((100 * pior) / corda).toFixed(5)} %)`);
}

// ---------- critério 7: trapezoidal e com quebra de planta ----------
const A2412 = areaNaca("2412");
{
  const f = asa([{ corda: 200, posicao: 0 }, { corda: 120, posicao: 500, recuo: 20 }], { fugaMinima: 0 });
  const r = regenerar([f]);
  semErros("trapezoidal 200 → 120", r);
  valida("trapezoidal", pecaAtual()!);
  const V = 2 * tronco(A2412, [[200, 0], [120, 500]]);
  verdade("critério 7: trapezoidal inteira, volume a < 0,2 % do teórico", Math.abs(pct(r.volume!, V)) < 0.2, `(${pct(r.volume!, V).toFixed(4)} %)`);
  const [a, b] = pecaAtual()!.boundingBox.bounds as [Vec3, Vec3];
  perto("envergadura de −500 a +500", b[2] - a[2], 1000, 1e-3);
  perto("fuga da raiz em x = 200", b[0], 200, 0.05);
}
{
  const linhas: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 200, posicao: 300 }, { corda: 100, posicao: 700, recuo: 60 }];
  const f = asa(linhas, { fugaMinima: 0, inteira: false });
  const r = regenerar([f]);
  semErros("reta + afilada", r);
  valida("reta + afilada", pecaAtual()!);
  const V = tronco(A2412, [[200, 0], [200, 300], [100, 700]]);
  verdade("critério 7: com quebra de planta, volume a < 0,2 % do teórico", Math.abs(pct(r.volume!, V)) < 0.2, `(${pct(r.volume!, V).toFixed(4)} %)`);
  const s = solidoAsa(f);
  // bordos no lugar: ataque e fuga de cada painel sobre as retas da planta
  let pior = 0;
  for (const [id, z0, z1, x0, x1, c0, c1] of [[2, 0, 300, 0, 0, 200, 200], [3, 300, 700, 0, 60, 200, 100]]) {
    const ext = new DistanceQuery(s.faces.find((x) => x.entidade === `extradorso${id}`)!.face), fuga = new DistanceQuery(s.faces.find((x) => x.entidade === `fuga${id}`)!.face);
    for (const t of [0.1, 0.5, 0.9]) {
      const z = z0 + t * (z1 - z0), x = x0 + t * (x1 - x0), c = c0 + t * (c1 - c0);
      pior = Math.max(pior, distancia(ext, [x, 0, z]), distancia(fuga, [x + c, 0, z]));
    }
  }
  verdade("critério 7: bordos de ataque e de fuga no lugar", pior < 0.01, `(pior ${pior.toFixed(5)} mm)`);

  // medição do §2: o suave embarriga na quebra; o aviso mostra a diferença
  const rs = regenerar([{ ...f, transicao: "suave" }]);
  const av = rs.avisos.map((x) => x.mensagem).join();
  verdade("suave: sólido e aviso com a diferença da planta", !rs.erros.length && av.includes("Transição suave") && rs.volume! > r.volume!, `(${pct(rs.volume!, V).toFixed(1)} %; "${av}")`);
  const ri = regenerar([{ ...f, transicao: "suave", inteira: true }]);
  perto("suave inteira = 2 × a metade", ri.volume! / rs.volume!, 2, 1e-3);
  valida("suave inteira", pecaAtual()!);
}

// ---------- critério 8: perfis diferentes + torção + diedro + fuga mínima ----------
{
  const f = asa([
    { corda: 200, posicao: 0, naca: "4415", torcao: 2 },
    { corda: 160, posicao: 300, naca: "2412", recuo: 15, altura: 20, torcao: 0 },
    { corda: 90, posicao: 600, naca: "0009", recuo: 50, altura: 70, torcao: -3, espessura: 80 },
  ], { fugaMinima: 0.8, incidencia: 1.5 });
  const r = regenerar([f]);
  semErros("4415 → 2412 → 0009 com torção, diedro e incidência", r);
  valida("critério 8", pecaAtual()!);
  const s = solidoAsa(f);
  // espessura da fuga medida nas arestas do sólido: a da ponta e a da raiz do painel
  const fugas = s.faces.filter((x) => x.entidade.startsWith("fuga"));
  const alturas = fugas.flatMap((x) => (x.face.clone() as Face).edges.map((e) => e.length).filter((c) => c < 5));
  const nativa = 0.00252 * 200 * (15 / 12); // aberta da raiz 4415 (0,63 mm) < 0,8
  verdade("critério 8: fuga medida no sólido = 0,8 mm em todas as estações", nativa < 0.8 && alturas.length === 8 && alturas.every((c) => Math.abs(c - 0.8) < 1e-3), `(${alturas.map((x) => x.toFixed(4)).join("; ")})`);
  // cordas mantidas e abertura sem degrau: a diferença cresce em linha reta com x
  const com = montarAsa({ ...f, incidencia: 0 }), sem = montarAsa({ ...f, incidencia: 0, fugaMinima: 0 });
  const dif = com.secoes[2].extradorso.map((p, i) => Math.hypot(...p.map((v, k) => v - sem.secoes[2].extradorso[i][k])));
  verdade("abertura progressiva, sem degrau", dif.every((v, i) => !i || v >= dif[i - 1] - 1e-9) && dif[0] === 0);
  // torção positiva = nariz para cima, em torno de 25 % da corda
  const raiz = com.secoes[0].extradorso[0];
  verdade("torção +2°: nariz sobe", Math.abs(raiz[1] - 50 * Math.sin((2 * Math.PI) / 180)) < 1e-9 && raiz[1] > 0);
  // altura da estação 3 no ponto de 25 % da corda
  const p25 = planta(f)[2];
  verdade("diedro em mm: ponta a 70 mm de altura", p25.y === 70 && p25.x === 50);
}
// ---------- eixo da torção por estação ----------
{
  const linhas = (torcao: number, eixoTorcao: number): Linha[] => [
    { corda: 200, posicao: 0, naca: "4415" },
    { corda: 160, posicao: 300, naca: "2412", recuo: 15, altura: 20, torcao, eixoTorcao },
    { corda: 90, posicao: 600, naca: "0009", recuo: 50, altura: 70 },
  ];
  // na estação 2 (recuo 15, altura 20, corda 160), sem fuga aberta: os pontos da linha da corda são conhecidos
  const naCorda = (pct: number): Vec3 => [15 + 1.6 * pct, 20, 300];
  for (const eixo of [0, 25, 100]) for (const torcao of [6, -6]) {
    const f = asa(linhas(torcao, eixo), { fugaMinima: 0, inteira: false }), m = montarAsa(f), sem = montarAsa(asa(linhas(0, eixo), { fugaMinima: 0 }));
    // cada ponto da seção gira de −torção em torno do ponto do eixo, que fica parado
    const [ex, ey] = naCorda(eixo), t = (torcao * Math.PI) / 180, [c, s] = [Math.cos(t), Math.sin(t)];
    const desvio = Math.max(...(["extradorso", "intradorso"] as const).flatMap((l) => m.secoes[1][l].map((q, i) => {
      const [x, y] = sem.secoes[1][l][i];
      return Math.hypot(q[0] - (ex + (x - ex) * c + (y - ey) * s), q[1] - (ey + (y - ey) * c - (x - ex) * s), q[2] - 300);
    })));
    verdade(`torção ${torcao}° com eixo em ${eixo} %: a seção gira em torno do ponto do eixo`, desvio < 1e-9, desvio.toExponential(1));
    const ataque = m.secoes[1].extradorso[0], sobe = 1.6 * eixo * s;
    verdade("  nariz para cima com torção positiva", Math.abs(ataque[1] - 20 - sobe) < 1e-9 && (eixo === 0 || Math.sign(ataque[1] - 20) === Math.sign(torcao)), `ataque a ${(ataque[1] - 20).toFixed(3)} mm`);
    if (torcao > 0) continue;
    // no sólido: com o eixo nos bordos, o próprio bordo passa pelo ponto da planta; a 25 %, o nariz sai dele
    const r = regenerar([f]);
    semErros(`  asa com eixo em ${eixo} %`, r);
    valida(`  eixo em ${eixo} %`, pecaAtual()!);
    const quinas = r.topologia!.arestas.flatMap((a) => [a.a, a.b]);
    const ate = (p: Vec3) => Math.min(...quinas.map((q) => Math.hypot(...q.map((v, k) => v - p[k]))));
    const [da, df] = [ate(naCorda(0)), ate(naCorda(100))];
    verdade(`  bordos no sólido: ${eixo === 0 ? "ataque parado, fuga sai" : eixo === 100 ? "fuga parada, ataque sai" : "os dois saem"}`,
      (da < 1e-3) === (eixo === 0) && (eixo === 100 ? df < 0.3 : df > 5), `ataque ${da.toFixed(3)}, fuga ${df.toFixed(3)} mm`);
  }
  // as vizinhas não mudam com o eixo da estação 2
  const [a, b] = [0, 100].map((e) => montarAsa(asa(linhas(-6, e))));
  verdade("o eixo de uma estação não mexe nas outras", JSON.stringify([a.secoes[0], a.secoes[2]]) === JSON.stringify([b.secoes[0], b.secoes[2]]));
  // o eixo é só da torção: o enflechamento em graus continua medido no 1/4 da corda
  const g = asa(linhas(-6, 80), { modoEnflechamento: "angulo" });
  verdade("enflechamento não depende do eixo da torção", JSON.stringify(planta(g)) === JSON.stringify(planta({ ...g, estacoes: g.estacoes.map((e) => ({ ...e, eixoTorcao: 0 })) })));
  // arquivo da F3b, sem o campo: abre com 25 e dá o mesmo sólido
  const nova = asa(linhas(-4, 25)), velha = structuredClone(nova);
  for (const e of velha.estacoes) delete (e as Partial<EstacaoAsa>).eixoTorcao;
  const naMontagem = structuredClone(velha); // peça dentro de .wjasm: não passa por validarDocumento
  const lida = validarDocumento({ formato: "wjcad", versao: 3, nome: "Antiga", features: [velha] }).features[0] as FeatureAsa;
  verdade("asa sem o campo abre com o eixo em 25 %", lida.estacoes.every((e) => e.eixoTorcao === 25));
  const medida = (f: FeatureAsa) => {
    const r = regenerar([f]);
    return JSON.stringify([r.erros, r.avisos, r.volume, r.topologia!.arestas.map((x) => [x.nome, x.a, x.b, x.meio, x.comprimento])]);
  };
  verdade("  e dá o mesmo sólido", medida(lida) === medida(nova));
  verdade("  também dentro de uma montagem", medida(naMontagem) === medida(nova));
  // 25 % é o quarto da corda, como era fixo antes: mesma conta, sem diferença de arredondamento
  verdade("  25 % = 1/4 da corda exato", [200, 160, 90, 123.456].every((c) => c * (25 / 100) === c / 4));
}
{
  // espessura %: muda só a espessura, não o arqueamento
  const g = (e: number) => montarAsa(asa([{ corda: 100, posicao: 0, naca: "4415", espessura: e }, { corda: 100, posicao: 100 }], { fugaMinima: 0 })).secoes[0];
  const esp = (s: ReturnType<typeof g>) => Math.abs(areaComSinal(s.contorno));
  perto("espessura 60 %: área da seção × 0,6", esp(g(60)) / esp(g(100)), 0.6, 2e-3);
  const f12 = montarAsa(asa([{ corda: 100, posicao: 0, naca: "0012" }, { corda: 100, posicao: 100 }], { fugaMinima: 0 })).secoes[0];
  const f15 = montarAsa(asa([{ corda: 100, posicao: 0, naca: "0015", espessura: 80 }, { corda: 100, posicao: 100 }], { fugaMinima: 0 })).secoes[0];
  const area = (s: typeof f12) => Math.abs(areaComSinal(s.contorno));
  perto("0015 a 80 % = 0012 (área)", area(f15) / area(f12), 1, 1e-3);
}
{
  // fuga fechada × aberta, fuga mínima 0
  const fechado = perfilNaca("2412", "fechado");
  const f = asa([{ corda: 200, posicao: 0 }, { corda: 120, posicao: 300 }], { fugaMinima: 0 });
  usarPerfil(f, 1, fechado);
  const r = regenerar([f]);
  verdade("fuga aberta com fechada: as fechadas abrem, com aviso", !r.erros.length && r.avisos.some((a) => a.mensagem.includes("fechado")));
  valida("fuga mista", pecaAtual()!);
  usarPerfil(f, 0, fechado);
  verdade("perfil que ninguém usa sai da peça", f.perfis.length === 1);
  const r2 = regenerar([f]);
  semErros("fuga fechada em todas", r2);
  valida("fuga fechada em todas", pecaAtual()!);
  verdade("fuga fechada: 2 faces por painel + pontas", r2.topologia!.faces.length === 6);
  // perfil de arquivo, com 35 pontos por lado, junto de um NACA gerado
  const dat = `Arquivo\n${contornoNaca(interpretarNaca("4412"), "aberto", 35).map(([x, y]) => `${x.toFixed(5)} ${y.toFixed(5)}`).join("\n")}\n`;
  const g = asa([{ corda: 200, posicao: 0 }, { corda: 120, posicao: 300 }]);
  usarPerfil(g, 1, perfilDeTexto(dat));
  semErros("perfil de arquivo .dat na ponta", regenerar([g]));
  valida("perfil de arquivo .dat", pecaAtual()!);
}

// ---------- critério 11: valores conferidos à mão ----------
{
  const ret = valoresAsa(asa([{ corda: 200, posicao: 0 }, { corda: 200, posicao: 500 }]), { velocidade: 15, altitude: 0, temperatura: 20 });
  // 1000 × 200: S = 0,2 m², AR = 5, c̄ = 200, 1/4 da c̄ em x = 50
  perto("retangular: S½", ret.areaMeia, 100000, 1e-6);
  perto("retangular: S", ret.area, 200000, 1e-6);
  perto("retangular: AR", ret.alongamento, 5, 1e-12);
  perto("retangular: c̄", ret.cordaMedia, 200, 1e-9);
  perto("retangular: 1/4 de c̄ em x", ret.quartoMedia[0], 50, 1e-9);
  perto("retangular: afilamento", ret.afilamento, 1, 1e-12);
  verdade("retangular: mesmo Reynolds na raiz, na c̄ e na ponta", !!ret.reynolds && Math.abs(ret.reynolds.raiz - ret.reynolds.ponta) < 1e-6 && Math.abs(ret.reynolds.raiz - ret.reynolds.media) < 1e-3);
  perto("Re da corda de 200 mm a 15 m/s ≈ 199 mil", ret.reynolds!.raiz / 1e5, 1.99, 0.03);
  // trapezoidal 200 → 100 em 600, recuo 40: S½ = 90 000; c̄ = (2/3)·200·(1 + λ + λ²)/(1 + λ), λ = 0,5 = 155,556;
  // z̄ = (600/3)·(1 + 2λ)/(1 + λ) = 266,667; x25: raiz 50, ponta 65 → 50 + 15·266,667/600 = 56,667; Λ = atan(15/600)
  const tr = valoresAsa(asa([{ corda: 200, posicao: 0 }, { corda: 100, posicao: 600, recuo: 40, altura: 30 }]));
  perto("trapezoidal: S½", tr.areaMeia, 90000, 1e-6);
  perto("trapezoidal: AR = 1200²/180000", tr.alongamento, 8, 1e-12);
  perto("trapezoidal: c̄", tr.cordaMedia, 1400 / 9, 1e-9);
  perto("trapezoidal: z da c̄", tr.quartoMedia[2], 800 / 3, 1e-9);
  perto("trapezoidal: x do 1/4 da c̄", tr.quartoMedia[0], 50 + 20 / 3, 1e-9);
  perto("trapezoidal: y da c̄", tr.quartoMedia[1], 40 / 3, 1e-9);
  perto("trapezoidal: enflechamento no 1/4", tr.enflechamento, (Math.atan(15 / 600) * 180) / Math.PI, 1e-9);
  verdade("sem condição de voo: sem Reynolds", tr.reynolds === null && tr.afilamento === 0.5);
  // com quebra: 200 × 300 + (200 → 100) × 400: S½ = 60 000 + 60 000; c̄ = (300·200² + 400·70000/3)/120000 = 177,778
  const q = valoresAsa(asa([{ corda: 200, posicao: 0 }, { corda: 200, posicao: 300 }, { corda: 100, posicao: 700 }]));
  perto("com quebra: S½", q.areaMeia, 120000, 1e-6);
  perto("com quebra: c̄", q.cordaMedia, (12e6 + 28e6 / 3) / 120000, 1e-9);
  // tabela em graus = a mesma em mm
  const ang = asa([{ corda: 200, posicao: 0 }, { corda: 100, posicao: 400, enflechamento: 30, diedro: 5 }], { modoEnflechamento: "angulo", modoDiedro: "angulo" });
  const [, pt] = planta(ang);
  perto("30° no 1/4 da corda: recuo = 50 + 400·tan 30° − 25", pt.x, 25 + 400 * Math.tan(Math.PI / 6), 1e-9);
  perto("diedro de 5°: altura = 400·tan 5°", pt.y, 400 * Math.tan((5 * Math.PI) / 180), 1e-9);
  perto("enflechamento calculado = 30°", valoresAsa(ang).enflechamento, 30, 1e-9);
}

// ---------- diedro: altura × ângulo desde a raiz × ângulo do painel ----------
{
  const f = asa([{ corda: 200, posicao: 0 }, { corda: 160, posicao: 300, altura: 20 }, { corda: 120, posicao: 600, altura: 90 }]);
  const antes = planta(f), igual = () => planta(f).every((q, i) => Math.abs(q.x - antes[i].x) < 1e-3 && Math.abs(q.y - antes[i].y) < 1e-3 && Math.abs(q.z - antes[i].z) < 1e-9);
  converterModo(f, "modoDiedro", "anguloRaiz");
  perto("ângulo desde a raiz da ponta = atan(90/600)", f.estacoes[2].diedro, (Math.atan(90 / 600) * 180) / Math.PI, 1e-3);
  verdade("altura → ângulo desde a raiz: mesma planta", f.modoDiedro === "anguloRaiz" && igual() && !conferirTabela(f));
  converterModo(f, "modoDiedro", "angulo");
  perto("ângulo do 2º painel = atan(70/300)", f.estacoes[2].diedro, (Math.atan(70 / 300) * 180) / Math.PI, 1e-3);
  verdade("ângulo desde a raiz → ângulo do painel: mesma planta", igual());
  converterModo(f, "modoDiedro", "anguloRaiz");
  verdade("ângulo do painel → ângulo desde a raiz: mesma planta", igual());
  converterModo(f, "modoDiedro", "altura");
  verdade("ângulo desde a raiz → altura: mesma planta", f.modoDiedro === "altura" && igual());
  converterModo(f, "modoDiedro", "anguloRaiz");
  f.estacoes[1].diedro = -5;
  f.estacoes[2].diedro = -5;
  perto("anedro de 5° desde a raiz: ponta para baixo", planta(f)[2].y, -600 * Math.tan((5 * Math.PI) / 180), 1e-9);
  // estação nova no meio e além da ponta: a asa não muda de forma
  const reta = () => planta(f).every((q) => Math.abs(q.y + q.z * Math.tan((5 * Math.PI) / 180)) < 0.02);
  f.estacoes.splice(2, 0, estacaoNova(f, 1));
  verdade("estação nova no meio (anedro desde a raiz) fica na reta", f.estacoes.length === 4 && reta(), JSON.stringify(planta(f).map((q) => q.y)));
  f.estacoes.push(estacaoNova(f, 3));
  verdade("estação nova além da ponta continua a reta", f.estacoes.length === 5 && f.estacoes[4].posicao === 675 && reta(), JSON.stringify(planta(f).map((q) => q.y)));
  const solido = montarAsa(f);
  verdade("asa com anedro gera o sólido", !!solido);
  // arquivo antigo (altura / ângulo do painel) abre igual
  for (const modoDiedro of ["altura", "angulo"] as const) {
    const g = asa([{ corda: 200, posicao: 0 }, { corda: 100, posicao: 400, altura: 30, diedro: 5 }], { modoDiedro });
    const volta = validarDocumento(JSON.parse(JSON.stringify({ ...documentoVazio(), features: [g] }))).features[0] as FeatureAsa;
    verdade(`arquivo com "${modoDiedro}" abre igual`, volta.modoDiedro === modoDiedro && JSON.stringify(planta(volta)) === JSON.stringify(planta(g)));
  }
}

// ---------- recusas ----------
{
  const b: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 150, posicao: 300 }, { corda: 100, posicao: 500 }];
  const com = (i: number, l: Partial<EstacaoAsa>) => asa(b.map((x, k) => (k === i ? { ...x, ...l } : x)));
  const na = (f: FeatureAsa) => () => {
    const r = regenerar([f]);
    if (r.erros.length) throw new Error(r.erros[0].mensagem);
  };
  recusa("corda 0", na(com(1, { corda: 0 })), "Estação 2", "corda");
  recusa("posição fora de ordem", na(com(2, { posicao: 200 })), "Estação 3", "posição");
  recusa("uma estação só", na(asa([b[0]])), "2 estações");
  recusa("raiz fora de 0", na(com(0, { posicao: 10 })), "raiz");
  recusa("perfil que não está na peça", na({ ...asa(b), perfis: [] }), "Estação 1", "perfil");
  recusa("torção que cruza o painel diz qual", na(asa([b[0], { ...b[1], torcao: 85, naca: "4415" }, { ...b[2], torcao: -90, naca: "0009" }], { fugaMinima: 0 })), "painel 2 (estação 2 → 3)", "torção");
  recusa("torção que cruza o painel, com outro eixo", na(asa([b[0], { ...b[1], torcao: 85, eixoTorcao: 100, naca: "4415" }, { ...b[2], torcao: -90, eixoTorcao: 0, naca: "0009" }], { fugaMinima: 0 })), "painel 2 (estação 2 → 3)", "torção");
  for (const eixoTorcao of [-1, 101, NaN]) recusa(`eixo da torção em ${eixoTorcao}`, na(com(1, { eixoTorcao })), "Estação 2", "0 a 100 %");
  recusa("fuga maior que a corda aguenta", na({ ...asa(b), fugaMinima: 30 }), "bordo de fuga");
  recusa("número que não é número", na(com(1, { corda: NaN })), "Estação 2");
  verdade("tabela de fábrica é boa", conferirTabela(paramAsaPadrao()) === null);
}

// ---------- vertical, meia asa, mesclar ----------
{
  const l: Linha[] = [{ corda: 150, posicao: 0, naca: "0012" }, { corda: 90, posicao: 200, naca: "0012", recuo: 60 }];
  const r = regenerar([asa(l, { vertical: true, inteira: false })]);
  semErros("deriva", r);
  const [a, b] = pecaAtual()!.boundingBox.bounds as [Vec3, Vec3];
  verdade("deriva: envergadura em +Y, espessura em Z", Math.abs(a[1]) < 1e-3 && Math.abs(b[1] - 200) < 1e-3 && Math.abs(a[2] + b[2]) < 1e-2 && b[2] < 10);
  valida("deriva", pecaAtual()!);
  // asa cruzando uma fuselagem: mesclar une; sem mesclar fica corpo separado
  const esb = novoEsboco(1, { tipo: "plano", plano: "XY", deslocamento: 0 });
  op.retangulo(esb, op.ponto(esb, { x: -100, y: -40 }), op.ponto(esb, { x: 300, y: 40 }));
  const caixa = { ...(novaFeature("extrusao", 1) as FeatureExtrusao), esboco: esb.id, profundidade: 60, condicao: { tipo: "planoMedio", dist: 0 } } as FeatureExtrusao;
  const w = asa([{ corda: 200, posicao: 0 }, { corda: 120, posicao: 400 }]);
  semErros("asa mesclada na fuselagem", regenerar([esb, caixa, w]));
  verdade("mesclar: um corpo só", pecaAtual()!.solids.length === 1);
  const nomes = new Set(regenerar([esb, caixa, w]).topologia!.faces.map((f) => f.nome));
  verdade("faces da asa recortadas pela fuselagem mantêm o nome", ["extradorso2", "extradorsoE2", "intradorso2", "ponta", "pontaE"].every((n) => nomes.has(`${w.id}:${n}`)), [...nomes].join(" "));
  regenerar([esb, caixa, { ...w, mesclar: false }]);
  verdade("sem mesclar: 2 corpos", pecaAtual()!.solids.length === 2);
}

// ---------- nomes de faces e arestas estáveis ----------
{
  const l: Linha[] = [{ corda: 200, posicao: 0 }, { corda: 180, posicao: 300, recuo: 10 }, { corda: 100, posicao: 600, recuo: 50, altura: 40 }];
  const w = asa(l, { fugaMinima: 1.5 });
  const r0 = regenerar([w]);
  const topo = r0.topologia!;
  const nomes = topo.faces.map((f) => f.nome);
  verdade("todas as 14 faces com nome, sem repetir", nomes.length === 14 && nomes.every(Boolean) && new Set(nomes).size === 14, nomes.map((n) => n?.split(":")[1]).join(" "));
  verdade("todas as arestas com o par de faces", topo.arestas.every((a) => !!a.nome), `(${topo.arestas.filter((a) => !a.nome).length} sem nome de ${topo.arestas.length})`);
  const aresta = (t: typeof topo, a: string, b: string): AssinaturaAresta => t.arestas.find((x) => x.nome?.includes(`${w.id}:${a}`) && x.nome.includes(`${w.id}:${b}`))!;
  // filete na emenda da ponta com o extradorso do painel 2, esboço sobre a face da ponta
  const ass = structuredClone(aresta(topo, "extradorso3", "ponta"));
  const fil = { ...(novaFeature("filete", 1) as FeatureFilete), raio: 0.5, itens: [{ tipo: "aresta", ass }] } as FeatureFilete;
  const facePonta = structuredClone(topo.faces.find((f) => f.nome === `${w.id}:ponta`)!) as AssinaturaFace;
  const r1 = regenerar([w, fil]);
  semErros("filete no extradorso × ponta", r1);
  const nFaces = (r: typeof r0) => r.topologia!.faces.length;
  verdade("filete cria faces novas", nFaces(r1) > nFaces(r0));
  // corda, posição, torção, perfil e estação nova no meio: a referência continua na mesma aresta
  const mudar: [string, (f: FeatureAsa) => void][] = [
    ["corda da ponta 100 → 170", (f) => { f.estacoes[2].corda = 170; }],
    ["envergadura 600 → 900", (f) => { f.estacoes[2].posicao = 900; }],
    ["torção e perfil da ponta", (f) => { f.estacoes[2].torcao = -4; usarPerfil(f, 2, perfilNaca("0012")); }],
    ["estação nova antes da ponta", (f) => { f.estacoes.splice(2, 0, { ...f.estacoes[1], id: idEstacao(f.estacoes), corda: 160, posicao: 450, recuo: 25, altura: 15 }); }],
    ["meia asa", (f) => { f.inteira = false; }],
  ];
  const atual = structuredClone(w), feats: Feature[] = [atual, fil];
  for (const [nome, fazer] of mudar) {
    fazer(atual);
    const so = regenerar([atual]);
    const alvo = aresta(so.topologia!, "extradorso3", "ponta");
    const r = regenerar(feats);
    semErros(`filete depois de: ${nome}`, r);
    const guardada = (fil.itens[0] as { ass: AssinaturaAresta }).ass;
    verdade(`  na mesma aresta (${nome})`, nFaces(r) > nFaces(so) && Math.hypot(...guardada.meio.map((v, k) => v - alvo.meio[k])) < 1e-6);
  }
  // esboço sobre a face da ponta: acompanha a envergadura
  const f2 = structuredClone(w);
  const esb = novoEsboco(1, { tipo: "face", face: facePonta, origem: [0, 0, 600], normal: [0, 0, 1], eixoX: [1, 0, 0] });
  f2.estacoes[2].posicao = 750;
  const rs = regenerar([f2, esb]);
  const sup = rs.suportes[esb.id];
  verdade("esboço sobre a ponta acompanha a envergadura", !rs.erros.length && sup?.tipo === "face" && Math.abs(sup.origem[2] - 750) < 1e-6);
  // face apagada (painel excluído): erro dizendo qual
  const g = structuredClone(w);
  g.estacoes.splice(1, 1);
  const some = structuredClone(topo.faces.find((f) => f.nome === `${w.id}:extradorso2`)!);
  const casca = { ...novaFeature("casca", 1), faces: [{ tipo: "face", ass: some }] } as unknown as Feature;
  const rg = regenerar([g, casca]);
  verdade("painel excluído: o aviso diz a face e o recurso", rg.erros.some((e) => e.mensagem.includes("extradorso") && e.mensagem.includes("Asa1")), rg.erros.map((e) => e.mensagem).join(" | "));
}

// ---------- critério 14: salvar, fechar e reabrir sem o catálogo ----------
{
  const w = asa([{ corda: 200, posicao: 0, naca: "4415" }, { corda: 120, posicao: 400, naca: "0009" }]);
  const v1 = regenerar([w]).volume!;
  const texto = JSON.stringify({ formato: "wjcad", versao: 3, nome: "asa", material: "abs", features: [w] });
  const doc = validarDocumento(JSON.parse(texto));
  const r = regenerar(doc.features);
  verdade("critério 14: reabre só com o arquivo e regenera igual", r.volume === v1 && !r.erros.length, `(${texto.length} caracteres)`);
  const antigo = { formato: "wjcad", versao: 3, nome: "x", material: "abs", features: [novaFeature("extrusao", 1)] };
  verdade("arquivo antigo abre sem mudança nos recursos", JSON.stringify(validarDocumento(structuredClone(antigo)).features) === JSON.stringify(antigo.features));
  verdade("exporta STEP e STL", exportar("step").size > 10000 && exportar("stl").size > 10000);
}

// ---------- tempo ----------
{
  const tempo = (nome: string, f: FeatureAsa, limite: number) => {
    regenerar([f]);
    const ts = [1, 2, 3].map(() => {
      const t = performance.now(), r = regenerar([f]);
      if (r.erros.length) throw new Error(r.erros[0].mensagem);
      return { total: performance.now() - t, rec: r.tempos[0].ms, ...r.etapas! };
    }).sort((a, b) => a.total - b.total)[1];
    verdade(`${nome}: reconstrução`, ts.total < limite, `${ts.total.toFixed(0)} ms (recurso ${ts.rec.toFixed(0)}, malha ${ts.malha.toFixed(0)}, topologia ${ts.topologia.toFixed(0)})`);
  };
  tempo("3 estações, inteira", asa([{ corda: 200, posicao: 0 }, { corda: 200, posicao: 300 }, { corda: 100, posicao: 600, recuo: 40 }]), 4000);
  const elip = Array.from({ length: 10 }, (_, i): Linha => {
    const t = Math.sin((Math.PI / 2) * (i / 9)) * 0.995, corda = 200 * Math.sqrt(1 - t * t);
    return { corda, posicao: 600 * t, recuo: (200 - corda) / 4 };
  });
  tempo("elíptica de 10 estações, inteira", asa(elip), 8000);
  const v = valoresAsa(asa(elip));
  perto("elíptica: S ≈ π·a·b (10 estações)", v.area / ((Math.PI * 600 * 200) / 2), 1, 0.01);
  valida("elíptica", pecaAtual()!);
}

// ---------- perfil simétrico fino: a medida padrão do kernel erra 1,1 % ----------
{
  const f = asa([{ corda: 200, posicao: 0, naca: "0009" }, { corda: 120, posicao: 300, recuo: 20, naca: "0009" }], { fugaMinima: 0 });
  const r = regenerar([f]), teorico = 2 * tronco(areaNaca("0009"), [[200, 0], [120, 300]]);
  semErros("empenagem em NACA 0009", r);
  perto("volume mostrado (% do teórico)", pct(r.volume!, teorico), 0, 0.02);
  perto("massa (% do teórico)", pct(massa(pecaAtual()).volume, teorico), 0, 0.02);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : `\nTudo certo (${((performance.now() - t0) / 1000).toFixed(0)} s).`);
if (falhas) process.exit(1);
