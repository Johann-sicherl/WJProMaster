// Plano do amparo dos componentes: onde ele se prende, o que ocupa, por onde não se corta e por que é recusado. Puro,
// sem malha (B10a, B10b) nem kernel. docs/global/componentes-aeromodelo.md §5 e §5.8.
//
// Tudo sai do assento do componente e da NORMAL dele, que aponta do amparo para o componente: no motor inrunner ela é
// −X do componente, e o corpo fica do lado contrário ao da ponta do eixo. Nada aqui supõe +X nem +Y.

import type { P2 } from "../../../aerofolios/curva";
import { caixaDoBloco, invasao, medidorDaCasca, TOLERANCIA, type Caixa } from "../../../componentes/avisos";
import { aplicar, compor, escalar, girar, inverso, type Lugar, type M3 } from "../../../componentes/lugar";
import type { V3 } from "../../../componentes/tipos";
import { cortar, cortarPeloCusto } from "../cortes";
import { secaoDaAsa, type Forma } from "../forma";
import { medidasDaParte, type GeralEstrutura, type PlanoDaParte } from "../plano";
import type { Caverna, Nervura } from "../posicoes";
import { ErroEstrutura, espacoUtil, impressora, mm, posicaoDaMarca, REGRAS } from "../regras";
import { contornoDaFuselagem, secaoInterna } from "../secao";
import type { EstruturaDaParte } from "../tipos";
import { formasCertas, formasPorCima, medidorDaJunta, NOMES_DA_JUNTA } from "./junta";
import { causaDoAperto, medidorDaSaida, medidorDeFolga, naoPassa, placaNoLugar, rampaDoBatente, recuoParaPassar, RECUO_SEM_FIM, REGRAS_PLACA, saidaDaPlaca, trechoDaPlaca, type Aperto, type FaltasNaPele, type PlacaNoLugar } from "./placa";
import { conferirFicha, LONGE_DO_AMPARO, medidasDoAmparo, REGRAS_AMPARO, tipoDoAmparo } from "./regras";
import type { AjusteAmparo, Candidato, ComponenteAmparado, FalhaDoAmparo, FuroDoAmparo, Ligar, PlanoDoAmparo, PlanoDosAmparos, TipoAmparo } from "./tipos";

const soma = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const menos = (a: V3, b: V3): V3 => soma(a, b, -1);
const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unitario = (a: V3): V3 => { const c = Math.hypot(...a); return [a[0] / c, a[1] / c, a[2] / c]; };
const limitar = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 45°: acima disto a direção corre ao longo do eixo da parte, e não para a pele */
const DE_LADO = Math.SQRT1_2 + 1e-9;
/** pontos conferidos ao longo da linha de contato com a pele */
const NA_LINHA = 5;

/** A parte e o que a conta tira dela. */
interface Parte {
  plano: PlanoDaParte;
  f: Forma;
  /** índice do eixo da parte e da outra coordenada da seção (a segunda é sempre Y) */
  e: 0 | 2;
  o: 0 | 2;
  eixo: V3;
  filete: number;
  passo: number;
  /** peça → forma */
  daPeca: Lugar;
  /** mm que o ponto passa da face de dentro da parede; negativo = folga até ela, no plano da seção */
  passa(p: V3): number;
}

function lerParte(g: GeralEstrutura, p: EstruturaDaParte, plano: PlanoDaParte): Parte {
  const f = plano.forma, asa = f.tipo === "asa", naPeca = (q: V3): V3 => (asa ? f.naPeca(q) : q);
  const t = naPeca([0, 0, 0]), colunas = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((u) => menos(naPeca(u), t));
  const medir = medidorDaCasca({ forma: f, parede: plano.parede });
  return {
    plano, f, e: asa ? 2 : 0, o: asa ? 0 : 2, eixo: asa ? [0, 0, 1] : [1, 0, 0], filete: g.filete, passo: medidasDaParte(g, p, f).passo,
    daPeca: inverso({ r: [0, 1, 2].map((i) => colunas.map((c) => c[i])) as M3, t }), passa: (q) => medir(naPeca(q)),
  };
}

// ---------- caixas ----------

const cantos = (c: Caixa): V3[] => [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [i, j, k].reduce<V3>((p, s, q) => soma(p, c.eixos[q], s * c.meia[q]), c.centro))));
/** Pontos das 12 arestas, a cada 4 mm ou menos. */
function arestas(c: Caixa): V3[] {
  const l = cantos(c), out: V3[] = [];
  l.forEach((a, i) => [1, 2, 4].forEach((b) => {
    if (i & b) return;
    const q = l[i | b], n = Math.max(1, Math.ceil(Math.hypot(...menos(q, a)) / 4));
    for (let k = 0; k <= n; k++) out.push(soma(a, menos(q, a), k / n));
  }));
  return out;
}
const trecho = (pontos: V3[], e: number): [number, number] => [Math.min(...pontos.map((p) => p[e])), Math.max(...pontos.map((p) => p[e]))];
/** Caixa nos eixos dados, pelos limites em cada um a partir de `origem`. */
function caixaEm(origem: V3, eixos: M3, lim: [number, number][]): Caixa {
  return { eixos, meia: lim.map(([a, b]) => (b - a) / 2) as V3, centro: lim.reduce<V3>((p, [a, b], i) => soma(p, eixos[i], (a + b) / 2), origem) };
}
/** A caixa mais o caminho dela ao andar `d` · `curso`. */
const varrer = (c: Caixa, d: V3, curso: number): Caixa => ({ ...c, centro: soma(c.centro, d, curso / 2), meia: c.meia.map((m, i) => m + (Math.abs(escalar(c.eixos[i], d)) * curso) / 2) as V3 });
function foraDaCaixa(p: V3, c: Caixa): number {
  const d = menos(p, c.centro);
  return Math.hypot(...c.eixos.map((u, i) => Math.max(0, Math.abs(escalar(d, u)) - c.meia[i])));
}

// ---------- candidatos ----------

/** Miolo livre da seção em `s` com parede `t`, em (outra coordenada, Y); null = maciça. */
function miolo({ f }: Parte, s: number, t: number): P2[] | null {
  if (f.tipo === "fuselagem") return contornoDaFuselagem(f, s, t);
  const i = secaoInterna(secaoDaAsa(f, s), t);
  return i && [...i.ext, ...i.int.slice(1).reverse()];
}
/** Ponto do contorno mais perto de `p`, e se `p` está dentro dele. */
function aoContorno([x, y]: P2, l: P2[]): { ponto: P2; distancia: number; dentro: boolean } {
  let ponto = l[0], distancia = Infinity, dentro = false;
  l.forEach((a, i) => {
    const b = l[(i + 1) % l.length], u = b[0] - a[0], v = b[1] - a[1], k = limitar(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1), 0, 1), q: P2 = [a[0] + k * u, a[1] + k * v], d = Math.hypot(q[0] - x, q[1] - y);
    if (d < distancia) { distancia = d; ponto = q; }
    if (a[1] > y !== b[1] > y && x < a[0] + (u * (y - a[1])) / v) dentro = !dentro;
  });
  return { ponto, distancia, dentro };
}

/** Anda de `p` na direção `d` até a face de dentro da parede. */
function ateAPele(P: Parte, p: V3, d: V3): V3 {
  if (P.passa(p) >= 0) return p;
  let a = 0, b = 0;
  // a folga é medida na seção: um pouco menos que ela nunca pula a parede
  for (let k = 0; k < 500; k++) { const v = -P.passa(soma(p, d, a)); if (v <= 0) break; b = a + Math.max(0.05, 0.8 * v); if (P.passa(soma(p, d, b)) >= 0) break; a = b; }
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (P.passa(soma(p, d, m)) < 0) a = m; else b = m; }
  return soma(p, d, b);
}

/** Pernas até a pele: para baixo do assento e para os lados dele; a linha corre ao longo do eixo da parte. */
function naCasca(P: Parte, base: Caixa): { c: Candidato; par: number }[] {
  const { eixos: E, meia } = base;
  return ([[0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const).flatMap(([i, s]) => {
    const d = soma([0, 0, 0], E[i], s);
    if (Math.abs(escalar(d, P.eixo)) > DE_LADO) return [];
    const [j, k] = [0, 1, 2].filter((x) => x !== i), ao = Math.abs(escalar(E[j], P.eixo)) > Math.abs(escalar(E[k], P.eixo)) ? j : k;
    const face = soma(base.centro, d, meia[i]);
    const linha = Array.from({ length: NA_LINHA }, (_, q) => { const de = soma(face, E[ao], meia[ao] * ((2 * q) / (NA_LINHA - 1) - 1)); return { de, ate: ateAPele(P, de, d) }; });
    const pior = linha.map((l) => ({ ...l, distancia: Math.hypot(...menos(l.ate, l.de)) })).reduce((a, b) => (b.distancia > a.distancia + 1e-9 ? b : a));
    return [{ c: { ligar: "casca" as const, ...pior, linha }, par: i }];
  });
}

/** Só o anel junto da pele é material: no meio da caverna passa-se livre. */
function naCaverna(P: Parte, base: Caixa, pontos: V3[], c: Caverna): Candidato | null {
  const vao = miolo(P, c.em, P.plano.parede + c.altura);
  if (!vao) return null;
  let melhor: Candidato | null = null;
  for (const de of pontos) {
    const q: P2 = [de[P.o], de[1]], n = aoContorno(q, vao), alvo = n.dentro ? n.ponto : q, ate: V3 = [0, alvo[1], 0];
    ate[P.e] = limitar(de[P.e], c.em - c.espessura / 2, c.em + c.espessura / 2);
    ate[P.o] = alvo[0];
    const distancia = Math.hypot(...menos(ate, de));
    if (!melhor || distancia < melhor.distancia - 1e-9) melhor = { ligar: "caverna", id: c.id, sentido: c.em >= base.centro[P.e] ? 1 : -1, de, ate, distancia };
  }
  return melhor;
}

/** Nervura inteira da asa: s = em + sentido·(x − x0), a 45°. Vale onde a perpendicular cai dentro da asa. */
function naNervura(P: Parte, base: Caixa, pontos: V3[], n: Nervura): Candidato | null {
  const normal: V3 = [-n.sentido * Math.SQRT1_2, 0, Math.SQRT1_2], d = (p: V3) => (p[2] - n.em - n.sentido * (p[0] - n.x0)) * Math.SQRT1_2, sentido = d(base.centro) > 0 ? -1 : 1;
  let melhor: Candidato | null = null;
  for (const de of pontos) {
    const v = d(de), distancia = Math.max(0, Math.abs(v) - n.espessura / 2), ate = soma(de, normal, -Math.sign(v) * distancia);
    if (ate[2] < n.trecho[0] || ate[2] > n.trecho[1] || P.passa(ate) > P.plano.parede) continue;
    if (!melhor || distancia < melhor.distancia - 1e-9) melhor = { ligar: "nervura", id: n.id, sentido, de, ate, distancia };
  }
  return melhor;
}

/** Tubo da asa: até a luva dele. Na semimonocoque a alma do tubo passa no mesmo plano. */
function naLongarina(P: Parte, pontos: V3[]): Candidato[] {
  return P.plano.tubos.map((t) => {
    const u = menos(t.ate, t.de), uu = escalar(u, u);
    return pontos.map((de): Candidato => {
      const eixo = soma(t.de, u, limitar(escalar(menos(de, t.de), u) / uu, 0, 1)), r = menos(eixo, de), l = Math.hypot(...r), distancia = Math.max(0, l - t.luva / 2);
      return { ligar: "longarina", id: `tubo:${t.id}`, de, ate: soma(de, r, l ? distancia / l : 0), distancia };
    }).reduce((a, b) => (b.distancia < a.distancia - 1e-9 ? b : a));
  });
}

interface Grupo { ligar: Ligar; itens: Candidato[]; custo: number }
const grupo = (itens: (Candidato | undefined)[]): Grupo[] => (itens.every((c): c is Candidato => !!c) && itens.length ? [{ ligar: itens[0].ligar, itens, custo: Math.max(...itens.map((c) => c.distancia)) }] : []);
const menor = (l: Grupo[]): Grupo | undefined => (l.length ? l.reduce((a, b) => (b.custo < a.custo - 1e-9 ? b : a)) : undefined);

/** Todos os candidatos e os que valem (§5.3): duas cavernas ou nervuras, uma de cada lado, a longarina, ou a pele em linha. */
function ligar(P: Parte, base: Caixa, pedido: Ligar | undefined, avisos: string[]): Pick<PlanoDoAmparo, "candidatos" | "ligacoes"> {
  const { plano, f } = P, asa = f.tipo === "asa", pontos = arestas(base), [a, b] = trecho(pontos, P.e);
  // na treliça só há pele inteira nos quadros
  const pele = plano.tipo !== "trelica" || plano.itens.some((i) => i.tipo === "quadro" && i.de <= a + 1e-9 && i.ate >= b - 1e-9), casca = pele ? naCasca(P, base) : [];
  const cavernas = plano.itens.flatMap((i) => (i.tipo === "caverna" ? naCaverna(P, base, pontos, i) ?? [] : []));
  // na fuselagem a nervura é só uma faixa junto da pele: quem chega nela já chegou na pele
  const nervuras = asa ? plano.itens.flatMap((i) => { const c = i.tipo === "nervura" && naNervura(P, base, pontos, i); return c ? [{ c, sentido: (i as Nervura).sentido }] : []; }) : [];
  const longarinas = naLongarina(P, pontos);
  const perto = (l: Candidato[], s: 1 | -1) => l.filter((c) => c.sentido === s).sort((x, y) => x.distancia - y.distancia)[0] as Candidato | undefined;
  const dosDoisLados = (l: Candidato[]) => grupo([perto(l, -1), perto(l, 1)]);
  const porTipo: Record<Ligar, Grupo | undefined> = {
    casca: menor([0, 1, 2].flatMap((i) => grupo(casca.filter((x) => x.par === i).map((x) => x.c)))),
    caverna: menor(dosDoisLados(cavernas)),
    nervura: menor([1, -1].flatMap((s) => dosDoisLados(nervuras.filter((n) => n.sentido === s).map((n) => n.c)))),
    longarina: menor(longarinas.flatMap((c) => grupo([c]))),
  };
  const candidatos = [...casca.map((x) => x.c), ...cavernas, ...nervuras.map((n) => n.c), ...longarinas].sort((x, y) => x.distancia - y.distancia);

  if (pedido) {
    const g = porTipo[pedido];
    if (g) return { candidatos, ligacoes: g.itens };
    throw new ErroEstrutura({
      casca: "Ali a pele tem janelas da treliça: não há linha contínua para prender o amparo.",
      caverna: "Não há uma caverna de cada lado do componente.",
      nervura: asa ? "Não há uma nervura de cada lado do componente." : "Na fuselagem a nervura é só uma faixa junto da pele: ligue à casca.",
      longarina: "Esta parte não tem tubo de longarina.",
    }[pedido]);
  }
  const limite = P.passo / 2, estrutura = (["caverna", "nervura", "longarina"] as const).flatMap((k) => porTipo[k] ?? []).filter((g) => g.custo <= limite + 1e-9);
  const g = menor(asa && estrutura.length ? estrutura : [...estrutura, ...(porTipo.casca ? [porTipo.casca] : [])]);
  if (!g) throw new ErroEstrutura(`Não há onde prender: nenhuma caverna, nervura ou longarina a menos de ${mm(limite)}, e ali a pele tem janelas da treliça.`);
  if (g.ligar === "casca" && asa) avisos.push(`Preso só na pele: não há nervuras dos dois lados nem longarina a menos de ${mm(limite)}.`);
  if (g.ligar === "casca" && g.custo > limite) avisos.push(`A perna até a pele tem ${mm(g.custo)}: aproxime o componente da pele.`);
  return { candidatos, ligacoes: g.itens };
}

// ---------- um amparo ----------

const doComeco = (P: Parte, s: number) => mm(s - P.f.de);

/** O trecho precisa caber num só oco; o texto diz quanto andar. */
function conferirNoOco(P: Parte, [a, b]: [number, number]) {
  const { f, plano } = P, [atras, frente] = f.tipo === "asa" ? ["a ponta", "a raiz"] : ["a cauda", "o nariz"];
  if (b < f.de || a > f.ate) throw new ErroEstrutura("O componente está fora desta parte.");
  const meio = (a + b) / 2, longe = ([x, y]: [number, number]) => Math.max(x - meio, meio - y, 0);
  const [de, ate] = plano.ocos.reduce((x, y) => (longe(y) < longe(x) ? y : x));
  if (a >= de - 1e-6 && b <= ate + 1e-6) return;
  const ali = `O amparo iria de ${doComeco(P, a)} a ${doComeco(P, b)} do começo da parte, e o oco vai de ${doComeco(P, de)} a ${doComeco(P, ate)}.`;
  if (b - a > ate - de) throw new ErroEstrutura(`${ali} Não cabe.`);
  throw new ErroEstrutura(a < de ? `${ali} Leve o componente ${mm(de - a)} ou mais para ${atras}.` : `${ali} Leve o componente ${mm(b - ate)} ou mais para ${frente}.`);
}

function planejarUm(P: Parte, c: ComponenteAmparado, tipo: TipoAmparo, aj: AjusteAmparo | undefined): PlanoDoAmparo {
  const { apoio } = c, R = REGRAS_AMPARO;
  conferirFicha(c);
  if (tipo === "nacele") throw new ErroEstrutura("A nacele na asa ainda não é gerada.");
  const M = medidasDoAmparo(tipo, aj, P.filete, apoio.furos.some((f) => f.uso === "fixacao")), avisos = [...M.avisos], { folga, parede, espessura } = M;
  const lugar = compor(P.daPeca, c.lugar), ponto = aplicar(lugar, apoio.assento.ponto), n = unitario(girar(lugar, apoio.assento.normal)), motor = tipo === "paredeDeFogo";

  // eixos do assento: a normal e, no plano dele, o eixo do componente mais deitado
  const doComponente = ([[1, 0, 0], [0, 0, 1], [0, 1, 0]] as V3[]).map((v) => girar(lugar, v));
  const l = doComponente.reduce((x, y) => (Math.abs(escalar(y, n)) < Math.abs(escalar(x, n)) - 1e-9 ? y : x)), u = unitario(soma(l, n, -escalar(l, n))), E: M3 = [n, u, vetorial(n, u)];
  const corpos = apoio.blocos.filter((b) => b.que === "corpo").map((b) => caixaDoBloco(b, lugar));
  const limites = (l: Caixa[]) => E.map((eixo) => { const v = l.flatMap(cantos).map((p) => escalar(menos(p, ponto), eixo)); return [Math.min(...v), Math.max(...v)] as [number, number]; });
  const L = limites(corpos), emVolta = L.slice(1).map(([a, b]): [number, number] => [a - folga - parede, b + folga + parede]);
  // a face que encosta no assento fica sem folga: senão o componente nem tocaria no amparo
  const vaos = corpos.map((k): Caixa => {
    const encosta = Math.abs(limites([k])[0][0]) < 1e-6, i = k.eixos.findIndex((x) => Math.abs(escalar(x, n)) > 1 - 1e-9), meia = k.meia.map((m) => m + folga) as V3;
    if (!encosta || i < 0) return { ...k, meia };
    meia[i] -= folga / 2;
    return { ...k, meia, centro: soma(k.centro, n, folga / 2) };
  });

  /** depois de conferido o trecho: aqui só falta a distância para os lados */
  const conferirAssento = () => { const v = P.passa(ponto); if (v > 0) throw new ErroEstrutura(`O assento do componente está ${mm(v)} para fora da face de dentro da parede.`); };
  const frente: V3 = [-1, 0, 0];
  let base: Caixa, envelope: Caixa, batente: PlanoDoAmparo["batente"] = null, ligacoes: Candidato[], candidatos: Candidato[], faixa: [number, number];
  if (motor) {
    const inclina = (Math.acos(Math.min(1, Math.abs(n[0]))) * 180) / Math.PI;
    if (inclina > R.inclinacaoDoMotor) throw new ErroEstrutura(`O eixo do motor está a ${inclina.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}° do eixo da fuselagem; a parede de fogo aceita até ${R.inclinacaoDoMotor}°.`);
    // o avião anda para o nariz: puxando ou empurrando, o empuxo aperta a placa contra o batente do lado do nariz
    batente = { direcao: frente, ...R.batente };
    const placa = (t: number): Caixa => {
      const s = P.f.tipo === "fuselagem" ? P.f.pele.secaoEm(limitar(ponto[0], P.f.de, P.f.ate)) : { meiaAltura: 0, meiaLargura: 0, centroY: 0 };
      const l = [-1, 1].flatMap((i) => [-1, 1].map((j): V3 => [ponto[0], s.centroY + i * s.meiaAltura, j * s.meiaLargura])).map((p) => menos(p, ponto));
      return caixaEm(ponto, E, [[-t, 0], ...E.slice(1).map((x) => { const v = l.map((p) => escalar(p, x)); return [Math.min(...v), Math.max(...v)] as [number, number]; })] as [number, number][]);
    };
    base = placa(espessura);
    const [a, b] = trecho(cantos(base), 0), ocupa: [number, number] = [a - R.batente.comprimento, b + R.saia];
    conferirNoOco(P, ocupa);
    conferirAssento();
    conferirNaVolta(P, a, ponto, n, raioDoMotor(c, vaos, n, folga), R.batente.altura);
    conferirInteira(P, vaos, n);
    const volta = miolo(P, limitar(ponto[0], a, b), P.plano.parede)!.map(([z, y]): V3 => [ponto[0], y, z]);
    const casca: Candidato = { ligar: "casca", de: volta[0], ate: volta[0], distancia: 0, linha: volta.map((p) => ({ de: p, ate: p })) };
    if (aj?.ligar && aj.ligar !== "casca") throw new ErroEstrutura("A parede de fogo se prende sempre à casca, em toda a volta.");
    if (P.plano.tipo === "trelica" && !P.plano.itens.some((i) => i.tipo === "quadro" && i.de <= ocupa[0] + 1e-9 && i.ate >= ocupa[1] - 1e-9)) throw new ErroEstrutura(`A parede de fogo ocupa ${mm(ocupa[1] - ocupa[0])} ao longo do eixo e não cabe num quadro da treliça: use a casca com reforço nesta parte.`);
    candidatos = ligacoes = [casca];
    envelope = caixaEm(ponto, E, limites([base, ...corpos]));
    const doCorpo = trecho(corpos.flatMap(cantos), 0);
    faixa = [Math.min(ocupa[0], doCorpo[0]), Math.max(ocupa[1], doCorpo[1])];
  } else {
    base = caixaEm(ponto, E, [[-espessura, 0], ...emVolta] as [number, number][]);
    envelope = caixaEm(ponto, E, [[Math.min(-espessura, L[0][0] - folga), Math.max(0, L[0][1] + folga)], ...emVolta] as [number, number][]);
    if (tipo === "bandejaBateria") {
      // a face mais virada para a frente; pode ser o próprio fundo da bandeja
      const d = E.flatMap((x) => [x, soma([0, 0, 0], x, -1)]).reduce((x, y) => (escalar(y, frente) > escalar(x, frente) + 1e-9 ? y : x));
      if (escalar(d, n) > 0.5) avisos.push("A bandeja fica atrás da bateria: para a frente, só a cinta segura. Vire a bateria ou ponha a bandeja na frente dela.");
      else batente = { direcao: d, comprimento: parede, altura: Math.min(10, L[0][1] / 2) };
    }
    const ocupa = trecho(cantos(envelope), P.e);
    conferirNoOco(P, ocupa);
    conferirAssento();
    ({ candidatos, ligacoes } = ligar(P, base, aj?.ligar, avisos));
    faixa = trecho([...cantos(envelope), ...ligacoes.map((x) => x.ate)], P.e);
  }
  faixa = [Math.max(P.f.de, faixa[0]), Math.min(P.f.ate, faixa[1])];

  // tubo e cavernas no caminho do componente
  for (const t of P.plano.tubos) {
    const k = Math.max(2, Math.ceil(Math.hypot(...menos(t.ate, t.de)))), livre = Math.min(...Array.from({ length: k + 1 }, (_, i) => soma(t.de, menos(t.ate, t.de), i / k)).flatMap((p) => vaos.map((v) => foraDaCaixa(p, v)))) - t.luva / 2;
    if (livre < 0) throw new ErroEstrutura(`O tubo ${t.id} da asa passa por dentro do lugar do componente: afaste ${mm(-livre)} ou mais.`);
  }
  if (!motor) {
    const pontos = vaos.flatMap(arestas), fora = Math.max(...pontos.map(P.passa)) - P.plano.parede;
    if (fora > TOLERANCIA) avisos.push(`O lugar do componente abre a pele: ele passa ${mm(fora)} dela.`);
    for (const i of P.plano.itens) if (i.tipo === "caverna") {
      const v = miolo(P, i.em, P.plano.parede + i.altura), nela = pontos.filter((p) => Math.abs(p[P.e] - i.em) <= Math.max(2, i.espessura / 2));
      if (v && nela.some((p) => { const q = aoContorno([p[P.o], p[1]], v); return !q.dentro && q.distancia > TOLERANCIA; })) avisos.push(`O lugar do componente corta a ${i.id}.`);
    }
  }

  const furos = furosDoAmparo(P, c, lugar, n, motor, M.fixacao, aj, espessura, folga, vaos, avisos);
  const saida = girar(lugar, apoio.acesso.direcao), retirada = corpos.map((k) => varrer(k, saida, apoio.acesso.curso));
  const tampa = !apoio.podeFicarFora && retirada.flatMap(arestas).some((p) => P.passa(p) > TOLERANCIA);
  if (tampa) avisos.push("Para tirar o componente é preciso uma tampa na pele: o caminho de saída a atravessa.");
  const feito: PlanoDoAmparo = {
    componente: c.componente, lado: c.lado, nome: c.nome, tipo, lugar, assento: { ponto, normal: n }, folga, parede, fixacao: M.fixacao, base, envelope, vaos,
    livres: apoio.blocos.filter((b) => b.que !== "corpo").map((b) => caixaDoBloco(b, lugar)), furos,
    passagens: apoio.saidas.map((s) => ({ ...s, ponto: aplicar(lugar, s.ponto), direcao: girar(lugar, s.direcao) })), retirada, tampa, recuo: 0, batente, candidatos, ligacoes, faixa, avisos,
  };
  if (P.plano.recebe) {
    const medir = medidorDaJunta(P.plano.recebe, true, 0), { componente, amparo } = formasCertas(feito), dele = medir(componente), onde = dele ?? medir(amparo);
    if (onde) throw new NaJunta(`${dele ? "O lugar do componente, com a folga," : motor ? "A placa da parede de fogo" : "O amparo"} cai ${NOMES_DA_JUNTA[onde]}.`);
  }
  return feito;
}

/** Recusa por causa da junta da asa: quem a recebe ainda diz para onde levar o componente. */
class NaJunta extends ErroEstrutura {}

const LADOS: { nome: string; d: P2 }[] = [{ nome: "para o nariz", d: [-1, 0] }, { nome: "para a cauda", d: [1, 0] }, { nome: "para cima", d: [0, 1] }, { nome: "para baixo", d: [0, -1] }];
/** mm: até onde procurar lugar fora da junta, e de quanto em quanto */
const PROCURA = 400, PASSO_DA_PROCURA = 0.5;

/**
 * Quanto levar o componente para ele e o amparo saírem da junta da asa: em X e em Y, porque os caminhos dela correm em Z.
 * Cada medida é conferida refazendo o plano ali, com as pernas do lugar novo. O motor só anda em X, e até caber um corte
 * entre a placa e a junta: ela entra por trás. Diz as duas menores.
 */
export function saidaDaJunta(g: GeralEstrutura, p: EstruturaDaParte, plano: PlanoDaParte, c: ComponenteAmparado, ajustes: readonly AjusteAmparo[]): string {
  const { forma: f, recebe, evitar } = plano;
  if (!recebe || !evitar || f.tipo !== "fuselagem") return "";
  const motor = tipoDoAmparo(c.ficha.categoria, f.tipo) === "paredeDeFogo", P = lerParte(g, p, plano), semJunta: Parte = { ...P, plano: { ...plano, recebe: undefined } };
  const medir = medidorDaJunta(recebe, false, Math.max(...[...evitar, f.de, f.ate].map((x) => f.pele.secaoEm(limitar(x, f.de, f.ate)).meiaLargura))), aj = ajusteDe(ajustes, c), [ini, fim] = [Math.min(...evitar), Math.max(...evitar)];
  const em = (d: P2, t: number) => { const passo = girar(inverso(P.daPeca), [d[0] * t, d[1] * t, 0]); return { ...c, lugar: { ...c.lugar, t: soma(c.lugar.t, passo) } }; };
  const planejar = (d: P2, t: number) => { try { return planejarUm(semJunta, em(d, t), tipoDoAmparo(c.ficha.categoria, f.tipo)!, aj); } catch (e) { if (e instanceof ErroEstrutura) return null; throw e; } };
  const saidas: { nome: string; mm: number; corte?: string }[] = [], agora = planejar([1, 0], 0);
  if (!agora) return "";
  /** a janela do corte entre a placa e a junta, se com um corte à mão ali o motor de `c` entra */
  const cortando = (c: ComponenteAmparado, a: PlanoDoAmparo): string | null => {
    const de = a.faixa[1] + LONGE_DO_AMPARO, ate = ini - LONGE_DO_AMPARO, valor = (de + ate) / 2 - f.de, cortes = [...p.cortes, { id: Math.max(0, ...p.cortes.map((q) => q.id)) + 1, modo: "mm" as const, valor }];
    try { if (!planejar1(g, { ...p, cortes }, { ...plano, ...cortar(f, espacoUtil(impressora(g.impressora)), [], cortes.map((q) => posicaoDaMarca(q, f.de, f.ate))) }, c, ajustes)) return null; }
    catch (e) { if (e instanceof ErroEstrutura) return null; throw e; }
    return `faça um corte à mão entre ${doComeco(P, de)} e ${doComeco(P, ate)} do começo`;
  };
  // já há lugar para o corte entre a placa e a junta, e ele não está lá
  if (motor && p.cortes.length && agora.faixa[1] <= ini - 2 * LONGE_DO_AMPARO) {
    const janela = cortando(c, agora);
    if (janela) return ` ${janela[0].toUpperCase()}${janela.slice(1)}.`;
  }
  // quem bateu foi um detalhe da malha que esta conta não vê: sem medida, para não dizer uma que não serve
  if (!motor && !medir(formasPorCima(agora))) return " Afaste o componente dela.";
  for (const { nome, d } of LADOS) {
    if (motor && d[1]) continue;
    const livreDe = (a: PlanoDoAmparo) => {
      if (motor) return (t: number) => (d[0] < 0 ? a.faixa[1] - t <= ini - 2 * LONGE_DO_AMPARO : a.faixa[0] + t >= fim);
      const formas = formasPorCima(a);
      return (t: number) => !medir(formas, [d[0] * t, d[1] * t]);
    };
    // as pernas mudam com o lugar: anda até livrar as de agora, refaz ali e, se as novas ainda batem, segue delas
    let a = agora, t = 0;
    for (let volta = 0; volta < 12; volta++) {
      const livre = livreDe(a);
      let mais = 0;
      while (!livre(mais) && t + mais <= PROCURA) mais += PASSO_DA_PROCURA;
      t += mais;
      const la = t <= PROCURA ? planejar(d, t) : null;
      if (!la) break;
      if (!livreDe(la)(0)) { a = la; continue; }
      // sozinho na parte, com os cortes refeitos: a placa do motor precisa mesmo do corte entre ela e a junta
      const r = planejar1(g, p, plano, em(d, t), ajustes), corte = motor && d[0] < 0 && p.cortes.length && !p.cortes.some((q) => { const x = posicaoDaMarca(q, f.de, f.ate); return x > la.faixa[1] && x < ini; }) ? cortando(em(d, t), la) : null;
      if (corte) saidas.push({ nome, mm: t, corte });
      else if (r && (!motor || d[0] > 0 || r.cortes.some((x) => x >= r.amparos[0].faixa[1] + LONGE_DO_AMPARO - 1e-6 && x <= ini - LONGE_DO_AMPARO + 1e-6))) saidas.push({ nome, mm: t });
      break;
    }
  }
  const [x, y] = saidas.sort((u, v) => u.mm - v.mm);
  if (!x) return ` Nenhum lugar ${motor ? "para o nariz ou para a cauda" : "em linha reta dali, para o nariz, para a cauda, para cima ou para baixo,"} serve${p.cortes.length ? " com os cortes feitos à mão" : ""}: mude o componente de posição ou a junta.`;
  const levar = (v: (typeof saidas)[number]) => `${mm(v.mm)} ${v.nome}${v.corte ? ` e ${v.corte}` : ""}`;
  return ` Leve o componente ${levar(x)}${y ? ` ou ${levar(y)}` : ""}.`;
}
const planejar1 = (g: GeralEstrutura, p: EstruturaDaParte, plano: PlanoDaParte, c: ComponenteAmparado, ajustes: readonly AjusteAmparo[]) => { const r = planejarAmparos(g, p, plano, [c], ajustes, false); return r.amparos.length ? r : null; };

const ajusteDe = (l: readonly AjusteAmparo[], c: ComponenteAmparado) => {
  const lado = c.lado === "original" ? 1 : -1;
  return l.find((a) => a.componente === c.componente && a.lado === lado) ?? l.find((a) => a.componente === c.componente && a.lado === undefined);
};

/** Do eixo ao mais longe do motor, com a folga. */
const raioDoMotor = ({ apoio }: ComponenteAmparado, vaos: Caixa[], n: V3, folga: number) => Math.max(raioDoCorpo(vaos, n), ...apoio.furos.map((f) => Math.hypot(...menos([f.x, f.y, f.z], apoio.assento.ponto)) + f.d / 2 + folga));
const raioDoCorpo = (vaos: Caixa[], n: V3) => Math.max(...vaos.map((c) => Math.max(...c.meia.filter((_, i) => Math.abs(escalar(c.eixos[i], n)) < 0.5))));

/** O que sobra entre um cilindro de `raio` no eixo do motor e a face de dentro da parede, nas estações `xs`. */
const sobraNaVolta = (P: Parte, xs: number[], ponto: V3, n: V3, raio: number) => Math.min(...xs.flatMap((s) => miolo(P, limitar(s, P.f.de, P.f.ate), P.plano.parede)!.map(([z, y]) => {
  const r = menos([s, y, z], ponto);
  return Math.hypot(...soma(r, n, -escalar(r, n))) - raio;
})));

/** O motor mais largo que a fuselagem corta o corpo de lado a lado: a ponta sairia solta. Aberta até o fim da parte, não sobra ponta. */
function conferirInteira(P: Parte, vaos: Caixa[], n: V3) {
  const { f } = P;
  if (f.tipo !== "fuselagem") return;
  const cilindros = vaos.map((c) => { const i = c.eixos.findIndex((x) => Math.abs(escalar(x, n)) > 0.5); return { c, eixo: c.eixos[i], meia: c.meia[i], raio: raioDoCorpo([c], n) }; });
  const some = (x: number) => { const l = contornoDaFuselagem(f, x, 0); return cilindros.some(({ c, eixo, meia, raio }) => l.every(([z, y]) => { const r = menos([x, y, z], c.centro), s = escalar(r, eixo); return Math.abs(s) <= meia && Math.hypot(...soma(r, eixo, -s)) <= raio; })); };
  const [a, b] = trecho(vaos.flatMap(cantos), 0), de = Math.max(f.de, a - 1), ate = Math.min(f.ate, b + 1), k = Math.max(1, Math.ceil(ate - de));
  const xs = Array.from({ length: k + 1 }, (_, i) => de + ((ate - de) * i) / k), cortadas = xs.map(some), i = cortadas.findIndex((v, j) => v && cortadas.indexOf(false) < j && cortadas.lastIndexOf(false) > j);
  if (i >= 0) throw new ErroEstrutura(`O motor é mais largo que a fuselagem a ${doComeco(P, xs[i])} do começo: o lugar dele a cortaria de lado a lado e a ponta sairia solta. Leve-o para onde ela é mais larga ou use um motor menor.`);
}

/** O batente corre a volta toda por dentro da pele: o motor, quando está desse lado, precisa deixar lugar para ele. */
function conferirNaVolta(P: Parte, x: number, ponto: V3, n: V3, raio: number, altura: number, porque = "") {
  // corpo atrás da placa não encontra o batente
  if (n[0] > 0) return;
  const sobra = sobraNaVolta(P, [x, x - REGRAS_AMPARO.batente.comprimento], ponto, n, raio);
  if (sobra < altura - 1e-6) throw new ErroEstrutura(`Entre o motor e a pele ${sobra > 0 ? `sobram ${mm(sobra)}` : "não sobra lugar"}, e o batente da parede de fogo pede ${mm(altura)} em toda a volta${porque}. Leve o motor para onde a fuselagem é mais larga.`);
}

/** A placa cheia e o que ela encontra ao sair por trás. */
interface Passagem { q: PlacaNoLugar; x0: number; x1: number; antes: Aperto | null; recuo: number }

/** Conta da saída da placa com os cortes em `partes`; `antes` null = parte fechada atrás. */
function medirPassagem(P: Parte, a: PlanoDoAmparo, partes: readonly { de: number; ate: number }[], pele: FaltasNaPele): Passagem | null {
  const { f, plano: p } = P;
  if (f.tipo !== "fuselagem" || !a.batente) return null;
  const q = placaNoLugar(f, a), t0 = p.parede + a.folga, [x0, x1] = trechoDaPlaca(q, t0), saida = saidaDaPlaca(f, { ocos: p.ocos, partes }, x0);
  // parte fechada atrás: encolher não adianta, e a malha já avisa que falta um corte
  if (saida.fechada) return { q, x0, x1, antes: null, recuo: 0 };
  const medir = medidorDaSaida(f, p, q, x1, saida, pele), antes = medir(t0);
  return { q, x0, x1, antes, recuo: recuoParaPassar((t) => (t === t0 ? antes : medir(t)), t0, a.folga) };
}

/**
 * Parede de fogo com os cortes já no lugar: a placa entra por trás, e quando a luva da emenda ou a pele não deixam ela
 * encolhe e o batente cresce o mesmo tanto. Confere de novo o que depende da altura do batente. Devolve um plano novo.
 */
function comRecuo(P: Parte, c: ComponenteAmparado, a: PlanoDoAmparo, passagem: Passagem | null, automatico: boolean): PlanoDoAmparo {
  const { f, plano: p } = P, { ponto, normal: n } = a.assento;
  if (!passagem || f.tipo !== "fuselagem" || !a.batente) return a;
  const { q, x0, x1, antes, recuo } = passagem, avisos = [...a.avisos], { recuoMaximo } = REGRAS_PLACA;
  let porque = "";
  if (antes && naoPassa(antes)) {
    const causa = causaDoAperto(antes);
    if (recuo > recuoMaximo + 1e-6) throw new ErroEstrutura(`Para entrar por trás, a placa da parede de fogo teria de encolher mais de ${mm(recuoMaximo)} de cada lado, porque ${causa}, e o batente subiria o mesmo tanto, comendo o espaço do motor. ${automatico ? "Leve" : "Mude o corte de trás de lugar, para mais perto da placa, ou leve"} o motor para onde a fuselagem afina menos.`);
    porque = `, porque ${causa} e a placa sai menor para entrar por trás`;
    avisos.push(`A placa da parede de fogo sai ${mm(recuo)} menor de cada lado para entrar por trás, porque ${causa}; o batente sobe para ${mm(a.batente.altura + recuo)}. Centre a placa ao colar.`);
  } else if (antes && antes.falta > 1e-3 - a.folga) avisos.push(`A placa da parede de fogo entra por trás com só ${mm(Math.max(0, -antes.falta))} de folga de um lado: talvez precise lixar.`);

  if (n[0] > 0) {
    // o corpo do motor atrás da placa fica por dentro da saia
    const pede = a.folga + recuo + REGRAS_PLACA.filetes.reforco * P.filete, sobra = sobraNaVolta(P, [x0, x1], ponto, n, raioDoCorpo(a.vaos, n));
    if (sobra < pede - 1e-6) throw new ErroEstrutura(`Entre o motor e a pele ${sobra > 0 ? `sobram ${mm(sobra)}` : "não sobra lugar"}, e a saia da placa da parede de fogo pede ${mm(pede)} em toda a volta${porque}. Leve o motor para onde a fuselagem é mais larga.`);
  }
  if (!recuo) return { ...a, avisos };

  const altura = a.batente.altura + recuo, { minimo, bom } = REGRAS_AMPARO.emVoltaDoFuro;
  conferirNaVolta(P, trecho(cantos(a.base), 0)[0], ponto, n, raioDoMotor(c, a.vaos, n, a.folga), altura, porque);
  const emVolta = Math.min(...a.furos.flatMap((o) => [o.ponto, soma(o.ponto, o.direcao, a.parede)].map((v) => -P.passa(v) - o.diametro / 2 - altura)));
  if (emVolta < minimo * P.filete - 1e-6) throw new ErroEstrutura(`Entre um furo da placa e o batente ${emVolta > 0 ? `sobram ${mm(emVolta)}` : "não sobra material"}; o mínimo é ${mm(minimo * P.filete)}. O batente pede ${mm(altura)} em toda a volta${porque}. Leve o motor para onde a fuselagem é mais larga.`);
  if (emVolta < bom * P.filete - 1e-6 && !avisos.some((x) => /^Em volta de um furo/.test(x))) avisos.push(`Em volta de um furo de fixação há só ${mm(emVolta)} de material; o recomendado é ${mm(bom * P.filete)}.`);
  // a rampa cresce com o batente e não pode chegar ao lugar da luva da emenda da frente
  const ponta = Math.min(...q.anel(-a.batente.comprimento - rampaDoBatente(f, q.N, altura, [x0, x1]), p.parede / 2).map((v) => v[0]));
  const faixa: [number, number] = [Math.max(f.de, Math.min(a.faixa[0], ponta + REGRAS.longeDoCorte - p.folga)), a.faixa[1]];
  return { ...a, recuo, batente: { ...a.batente, altura }, faixa, avisos };
}

/** Furos no amparo, com a parede em volta conferida contra o vão do componente, os outros furos e a pele. */
function furosDoAmparo(P: Parte, c: ComponenteAmparado, lugar: Lugar, n: V3, motor: boolean, fixacao: PlanoDoAmparo["fixacao"], aj: AjusteAmparo | undefined, espessura: number, folga: number, vaos: Caixa[], avisos: string[]): FuroDoAmparo[] {
  const { minimo, bom } = REGRAS_AMPARO.emVoltaDoFuro, furos: FuroDoAmparo[] = [];
  // o motor é furado ao longo do eixo dele; os outros, em Y, mesmo o servo deitado, cujo assento é a lateral
  const direcao = motor ? soma([0, 0, 0], n, -1) : girar(lugar, [0, -1, 0]);
  for (const f of c.apoio.furos) {
    const ponto = aplicar(lugar, [f.x, f.y, f.z]);
    if (f.uso === "eixo" && motor) furos.push({ ponto, direcao, diametro: f.d + 2 * REGRAS_AMPARO.folga.paredeDeFogo, uso: "eixo" });
    if (f.uso !== "fixacao" || fixacao === "cinta") continue;
    const inserto = fixacao === "inserto" ? aj!.inserto! : undefined;
    furos.push({ ponto, direcao, diametro: inserto?.diametro ?? aj?.furo ?? f.d + (f.rosca ? REGRAS_AMPARO.furoDaRosca : 0), ...(inserto ? { profundidade: inserto.profundidade } : {}), uso: "fixacao" });
  }
  let menorParede = Infinity;
  furos.forEach((f, i) => {
    if (f.uso !== "fixacao") return;
    const fundo = soma(f.ponto, f.direcao, espessura / 2), r = f.diametro / 2;
    for (const v of vaos) {
      // o que só encosta na face do assento (aba, corpo sobre a bandeja) não entra no material furado
      if (Math.max(...cantos(v).map((p) => escalar(menos(p, f.ponto), f.direcao))) <= folga + 0.01) continue;
      menorParede = Math.min(menorParede, foraDaCaixa(f.ponto, v) - r);
    }
    furos.forEach((o, j) => { if (j !== i) menorParede = Math.min(menorParede, Math.hypot(...menos(o.ponto, f.ponto)) - r - o.diametro / 2); });
    // na parede de fogo o furo também não pode cair no batente; fora dela, pode chegar até a pele de fora
    for (const p of motor ? [f.ponto, soma(f.ponto, f.direcao, espessura)] : [fundo]) menorParede = Math.min(menorParede, -P.passa(p) - r + (motor ? -REGRAS_AMPARO.batente.altura : P.plano.parede));
  });
  if (menorParede < minimo * P.filete - 1e-6) throw new ErroEstrutura(menorParede > 0 ? `Em volta de um furo de fixação sobram ${mm(menorParede)} de material; o mínimo é ${mm(minimo * P.filete)}.${fixacao === "parafuso" ? " Digite um furo menor (o guia do parafuso) ou diminua a folga." : ""}` : "Um furo de fixação cai no vão do componente, noutro furo ou fora da parede.");
  if (menorParede < bom * P.filete - 1e-6) avisos.push(`Em volta de um furo de fixação há só ${mm(menorParede)} de material; o recomendado é ${mm(bom * P.filete)}.`);
  if (c.ficha.categoria === "servo" && fixacao === "parafuso" && aj?.furo === undefined && c.apoio.furos.some((f) => f.uso === "fixacao" && !f.rosca)) avisos.push("Os furos saem do tamanho dos da aba, para parafuso passante com porca. Para o parafuso do próprio servo, digite o diâmetro do furo guia.");
  return furos;
}

// ---------- todos os da parte ----------

/** Peso de uma placa recusada na busca do corte: maior que qualquer soma de encolhimentos. */
const RECUSA = 1e6;
/** Encolhimento menor que isto não muda o corte de lugar (mm): é menos que o erro da impressão. */
const GANHO_DO_CORTE = 0.1;
/** A placa com o corte de trás num lugar; `plano` null = recusada, por `motivo`. */
interface Tentativa { recuo: number; fechada: boolean; plano: PlanoDoAmparo | null; motivo: string }

/** Pontos que `cortar` já sabe evitar e que, juntos, fecham a faixa inteira. */
export function pontosDaFaixa([a, b]: [number, number]): number[] {
  const n = Math.max(1, Math.ceil((b - a) / LONGE_DO_AMPARO));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/**
 * Amparos dos componentes presos a uma parte já planejada, e os cortes refeitos longe deles. Só as unidades desta parte;
 * na asa, as da metade desenhada (Z da forma ≥ 0). Quem não tem amparo (hélice, braço, horn) é ignorado calado.
 * Cada falha traz o motivo e não derruba a parte.
 */
export function planejarAmparos(g: GeralEstrutura, p: EstruturaDaParte, plano: PlanoDaParte, componentes: readonly ComponenteAmparado[], ajustes: readonly AjusteAmparo[] = [], comSaida = true): PlanoDosAmparos {
  const P = lerParte(g, p, plano), falhas: FalhaDoAmparo[] = [], avisos: string[] = [], { f } = P;
  let amparos: PlanoDoAmparo[] = [];
  const falhar = (c: Pick<ComponenteAmparado, "componente" | "lado" | "nome">, motivo: string) => falhas.push({ componente: c.componente, lado: c.lado, nome: c.nome, motivo });
  for (const c of componentes) {
    const aj = ajusteDe(ajustes, c);
    if (aj?.suprimido) continue;
    try {
      const tipo = tipoDoAmparo(c.ficha.categoria, f.tipo);
      if (tipo) amparos.push(planejarUm(P, c, tipo, aj));
    } catch (e) { falhar(c, (e instanceof Error ? e.message : String(e)) + (comSaida && e instanceof NaJunta ? saidaDaJunta(g, p, plano, c, ajustes) : "")); }
  }
  for (const a of ajustes) if (!componentes.some((c) => c.componente === a.componente && (a.lado === undefined || (a.lado === 1) === (c.lado === "original")))) avisos.push(`A mudança feita no amparo de "${a.componente}" não tem mais onde valer: o componente não está nesta parte.`);

  const aMao = p.cortes.map((c) => posicaoDaMarca(c, f.de, f.ate)), tirar = (a: PlanoDoAmparo, motivo: string) => { falhar(a, motivo); amparos = amparos.filter((x) => x !== a); };
  const corteNaFaixa = (l: readonly number[], a: PlanoDoAmparo) => l.find((x) => x > a.faixa[0] - LONGE_DO_AMPARO + 1e-9 && x < a.faixa[1] + LONGE_DO_AMPARO - 1e-9);
  const conferirAMao = (a: PlanoDoAmparo) => {
    const c = corteNaFaixa(aMao, a);
    if (c !== undefined) tirar(a, `O corte feito à mão a ${doComeco(P, c)} do começo está perto demais: o amparo vai de ${doComeco(P, a.faixa[0])} a ${doComeco(P, a.faixa[1])} e o corte precisa ficar a ${mm(LONGE_DO_AMPARO)} ou mais dele.`);
  };
  amparos.forEach(conferirAMao);
  let { cortes, partes } = plano;
  /** cavernas, quebras de painel e a junta da asa */
  const longe = [...plano.itens.flatMap((i) => (i.tipo === "caverna" ? [i.em] : [])), ...(f.tipo === "asa" ? f.z.slice(1, -1) : []), ...(plano.evitar ?? [])];
  /** quantas partes a busca somou para uma placa passar */
  let aMais = 0;
  const recortar = () => {
    if (aMao.length) return;
    aMais = 0;
    ({ cortes, partes } = plano);
    if (!amparos.length) return;
    const espaco = espacoUtil(impressora(g.impressora));
    const tentar = (l: PlanoDoAmparo[]) => { try { return cortar(f, espaco, [...longe, ...l.flatMap((a) => pontosDaFaixa(a.faixa))]); } catch (e) { if (e instanceof ErroEstrutura) return null; throw e; } };
    let r = tentar(amparos);
    // tira primeiro o que resolve sozinho; se nenhum resolve, o mais comprido. Sem nenhum, valem os cortes do plano
    while (!r && amparos.length) {
      const l = [...amparos].sort((a, b) => b.faixa[1] - b.faixa[0] - (a.faixa[1] - a.faixa[0])), sai = l.find((a) => tentar(amparos.filter((x) => x !== a))) ?? l[0];
      tirar(sai, `Com ele não há como cortar a parte em pedaços que caibam na impressora: o amparo impede o corte de ${doComeco(P, Math.max(f.de, sai.faixa[0] - LONGE_DO_AMPARO))} a ${doComeco(P, Math.min(f.ate, sai.faixa[1] + LONGE_DO_AMPARO))} do começo.`);
      r = amparos.length ? tentar(amparos) : null;
    }
    if (r) ({ cortes, partes } = r);
  };
  recortar();

  const doTipo = () => amparos.filter((x) => x.tipo === "paredeDeFogo"), semRampa = new Map(doTipo().map((a) => [a, a.faixa] as const));
  const dono = (a: PlanoDoAmparo) => componentes.find((c) => c.componente === a.componente && c.lado === a.lado)!;
  /** a placa com o corte de trás em `ate`: não depende dos outros cortes, por isso é guardada */
  const guardadas = new Map<PlanoDoAmparo, Map<number, Tentativa>>(), peles = new Map(doTipo().map((a): [PlanoDoAmparo, FaltasNaPele] => [a, new Map()]));
  const experimentar = (a: PlanoDoAmparo, ate: number): Tentativa => {
    let l = guardadas.get(a);
    if (!l) guardadas.set(a, (l = new Map()));
    let t = l.get(ate);
    if (!t) {
      const passagem = medirPassagem(P, a, ate < f.ate ? [{ de: f.de, ate }, { de: ate, ate: f.ate }] : [{ de: f.de, ate }], peles.get(a)!), recuo = passagem?.recuo ?? 0, fechada = passagem?.antes === null;
      try { t = { recuo, fechada, plano: comRecuo(P, dono(a), { ...a, faixa: semRampa.get(a)! }, passagem, !aMao.length), motivo: "" }; }
      catch (e) { t = { recuo, fechada, plano: null, motivo: e instanceof Error ? e.message : String(e) }; }
      l.set(ate, t);
    }
    return t;
  };
  const daPlaca = (a: PlanoDoAmparo) => experimentar(a, partes.find((q) => q.ate >= semRampa.get(a)![1] - 1e-6)?.ate ?? f.ate);

  /** A conta exata de mm em mm é lenta: mede de 32 em 32 mm e divide só onde o encolhimento não é uma reta ou a placa passa a ser recusada. */
  const amostrar = (a: PlanoDoAmparo, ate: number) => {
    const inicio = Math.ceil(semRampa.get(a)![1] + LONGE_DO_AMPARO - f.de - 1e-6), fim = Math.floor(Math.min(f.ate - LONGE_DO_AMPARO, ate) - f.de + 1e-6), em = (x: number) => experimentar(a, f.de + x);
    const dividir = (p: number, q: number) => {
      if (q - p < 2) return;
      const m = Math.floor((p + q) / 2), [u, v, w] = [em(p), em(m), em(q)], reta = u.recuo + ((w.recuo - u.recuo) * (m - p)) / (q - p), foraDoTeto = [u, v, w].every((t) => !t.plano && t.recuo > REGRAS_PLACA.recuoMaximo);
      if (foraDoTeto || (Math.abs(v.recuo - reta) <= GANHO_DO_CORTE / 2 && !u.plano === !v.plano && !v.plano === !w.plano)) return;
      dividir(p, m);
      dividir(m, q);
    };
    for (let x = inicio; x < fim; x += 32) dividir(x, Math.min(x + 32, fim));
    if (inicio <= fim) em(inicio);
  };
  /** Entre dois lugares medidos, a reta; a rampa da frente, a pior dos dois. */
  const estimar = (a: PlanoDoAmparo) => {
    const l = [...guardadas.get(a)!].filter(([x]) => x < f.ate).sort((x, y) => x[0] - y[0]);
    return (ate: number): { recuo: number; passa: boolean; fechada: boolean; frente: number } => {
      const i = l.findIndex(([x]) => x >= ate), k = ate >= f.ate ? -1 : i < 0 ? l.length - 1 : i, [x1, w] = k < 0 ? [ate, experimentar(a, ate)] : l[k], [x0, u] = x1 === ate || k < 1 || i < 0 ? [x1, w] : l[k - 1];
      const s = x1 > x0 ? (ate - x0) / (x1 - x0) : 1, perto = s < 0.5 ? u : w;
      return { recuo: u.recuo + (w.recuo - u.recuo) * s, passa: !!perto.plano, fechada: perto.fechada, frente: Math.min(u.plano?.faixa[0] ?? Infinity, w.plano?.faixa[0] ?? Infinity) };
    };
  };

  /**
   * Faixas dos amparos e da junta da asa que fechariam o caminho da placa de `a` se ficassem na mesma peça impressa, entre os que um corte
   * ainda pode separar dela. Quem decide mesmo é a malha (unir.ts): aqui basta o que é material com certeza.
   */
  const noCaminho = (a: PlanoDoAmparo): [number, number][] => {
    if (f.tipo !== "fuselagem") return [];
    const q = placaNoLugar(f, a), aneis = [0, q.topo].map((v) => q.anel(v, plano.parede).map((r): P2 => [r[2], r[1]])), sombra = aneis.map(medidorDeFolga), fim = semRampa.get(a)![1];
    // a boca da luva da junta da asa, que é material até a parede
    const daJunta = ([y, z]: P2) => [-z, z].some((s) => sombra.some((m) => m([s, y]) > 0)), { recebe: j, evitar } = plano, junta: [number, number][] = [];
    if (j && evitar) {
      const faixa: [number, number] = [Math.min(...evitar), Math.max(...evitar)];
      if (faixa[0] - fim >= 2 * LONGE_DO_AMPARO - 1e-9 && (daJunta([j.tubo.eixo[1], j.tubo.dentro]) || daJunta([j.parafuso.eixo[1], j.parafuso.apoio]))) junta.push(faixa);
    }
    return [...junta, ...amparos.flatMap((x): [number, number][] => {
      const faixa = semRampa.get(x) ?? x.faixa, c = cantos(x.base);
      if (x === a || faixa[0] - fim < 2 * LONGE_DO_AMPARO - 1e-9) return [];
      // o batente dá a volta toda: fecha se a placa não passa por dentro dele. O resto: a base na sombra da placa
      const dentro = x.tipo === "paredeDeFogo" ? medidorDeFolga(contornoDaFuselagem(f, x.assento.ponto[0], plano.parede + x.batente!.altura)) : null;
      const fecha = dentro ? aneis.some((l) => l.some((v) => dentro(v) < 0)) : c.some((u) => c.some((v) => sombra.some((m) => m([(u[2] + v[2]) / 2, (u[1] + v[1]) / 2]) > 0)));
      return fecha ? [faixa] : [];
    })];
  };

  /**
   * Troca os cortes automáticos quando alguma placa seria recusada ou encolheria, ou quando outro amparo fecha o caminho
   * dela: menos recusas primeiro, depois o menor encolhimento somado. Só usa mais partes para ter menos recusas.
   */
  const procurarCortes = () => {
    const motores = doTipo(), agora = motores.map(daPlaca);
    const atras = motores.map((a) => noCaminho(a));
    const preso = atras.some((l, i) => l.some((x) => partes.some((q) => q.de <= semRampa.get(motores[i])![0] + 1e-6 && q.ate >= x[1] - 1e-6)));
    if (!preso && agora.every((t) => t.plano && !t.recuo)) return;
    const faixas = motores.map((a) => semRampa.get(a)!), n0 = partes.length, espaco = espacoUtil(impressora(g.impressora));
    const proibido = [...longe, ...amparos.flatMap((a) => pontosDaFaixa(semRampa.get(a) ?? a.faixa))];
    motores.forEach((a, i) => amostrar(a, faixas[i][0] + espaco.altura));
    const fazerCusto = () => {
      const contas = motores.map((a) => { const e = estimar(a), l = new Map<number, ReturnType<typeof e>>(); return (ate: number) => { let r = l.get(ate); if (!r) l.set(ate, (r = e(ate))); return r; }; });
      return (de: number, ate: number) => {
        let soma = 0;
        for (let i = 0; i < motores.length; i++) {
          if (de > faixas[i][0] + 1e-6 || ate < faixas[i][1] - 1e-6) continue;
          const t = contas[i](ate);
          // a rampa do batente mais alto não pode chegar ao corte da frente
          if (t.passa && de > f.de && de > t.frente - LONGE_DO_AMPARO + 1e-9) return Infinity;
          // sem corte atrás a placa nem entra: pior que a recusa, menos para quem já estava assim
          soma += t.fechada && t.passa ? (agora[i].fechada ? 0 : 2 * RECUSA) : (t.passa ? 0 : RECUSA) + Math.ceil(t.recuo / GANHO_DO_CORTE - 1e-6);
          // quem ficou nesta parte, no caminho da placa, é recusado
          if (t.passa) for (const x of atras[i]) if (ate >= x[1] - 1e-6) soma += RECUSA;
        }
        return soma;
      };
    };
    let custo = fazerCusto(), melhor = partes.reduce((s, q) => s + custo(q.de, q.ate), 0);
    const recusas = (v: number) => Math.floor(v / RECUSA);
    for (let n = n0; n <= n0 + motores.length && (n === n0 || melhor >= RECUSA); n++) {
      // sem placa recusada, uma parte a mais só vale se livra alguém do caminho dela
      const soSeLivra = n > n0 && motores.every((a) => daPlaca(a).plano);
      // o corte escolhido é sempre conferido pela conta exata: se era só estimado, mede e escolhe de novo
      for (let mediu = true; mediu; ) {
        mediu = false;
        const r = cortarPeloCusto(f, espaco, proibido, n, custo);
        if (!r || r.custo >= melhor || (soSeLivra && recusas(r.custo) >= recusas(melhor))) break;
        motores.forEach((a, i) => { const { ate } = r.partes.find((q) => q.ate >= faixas[i][1] - 1e-6)!; if (!guardadas.get(a)!.has(ate)) { experimentar(a, ate); mediu = true; } });
        if (mediu) custo = fazerCusto(); else { melhor = r.custo; ({ cortes, partes } = r); aMais = n - n0; }
      }
    }
  };
  /** O que somar à recusa de uma placa que não passa: o melhor que o automático achou, ou onde o corte à mão serve. */
  const saidaDaRecusa = (a: PlanoDoAmparo, t: Tentativa): string => {
    if (!t.recuo) return "";
    const fim = semRampa.get(a)![1], atras = (l: readonly number[]) => l.find((x) => x >= fim)!;
    if (!aMao.length) return ` O corte automático já procurou: no melhor lugar que achou, a ${doComeco(P, atras(cortes))} do começo, a placa encolheria ${t.recuo >= RECUO_SEM_FIM ? `${mm(RECUO_SEM_FIM)} ou mais` : mm(t.recuo)} de cada lado.`;
    const ordem = [...aMao].sort((x, y) => x - y), velho = atras(ordem), espaco = espacoUtil(impressora(g.impressora)), proibido = [...longe, ...amparos.filter((x) => x !== a).flatMap((x) => pontosDaFaixa(x.faixa))];
    const ultimo = Math.min(ordem.find((x) => x > velho) ?? f.ate, semRampa.get(a)![0] + espaco.altura) - LONGE_DO_AMPARO;
    amostrar(a, ultimo);
    const conta = estimar(a);
    /** do primeiro lugar que serve até o último seguido */
    const trechoQue = (serve: (x: number) => boolean): string => {
      let de = NaN, ate = NaN;
      for (let x = f.de + Math.ceil(fim + LONGE_DO_AMPARO - f.de - 1e-6); x <= ultimo + 1e-9; x++) if (serve(x)) { if (Number.isNaN(de)) de = x; ate = x; } else if (!Number.isNaN(de)) break;
      return Number.isNaN(de) ? "" : ate > de ? `de ${doComeco(P, de)} a ${doComeco(P, ate)}` : `a ${doComeco(P, de)}`;
    };
    const passa = (x: number) => { const r = conta(x); return r.passa && proibido.every((v) => Math.abs(v - x) >= LONGE_DO_AMPARO - 1e-9) && !ordem.some((v) => v < fim && v > r.frente - LONGE_DO_AMPARO + 1e-9); };
    const cabe = (x: number) => { try { cortar(f, espaco, [], ordem.map((v) => (v === velho ? x : v))); return true; } catch { return false; } };
    const serve = trechoQue((x) => passa(x) && cabe(x));
    if (serve) return ` Com o corte de trás ${serve} do começo, a placa passa.`;
    const comOutro = trechoQue(passa);
    return comOutro ? ` Com o corte de trás ${comOutro} do começo a placa passa, mas aí é preciso mais um corte: as partes não cabem na impressora.` : " Nenhum lugar para o corte de trás resolve.";
  };

  // a placa do motor depende do corte de trás, e a rampa do batente dela pode mudar os cortes: repete até assentar
  const doMotor = new Map<PlanoDoAmparo, PlanoDoAmparo>();
  for (let volta = 0, refazer = true; refazer; volta++) {
    refazer = false;
    if (!aMao.length) procurarCortes();
    for (const a of doTipo()) {
      const t = daPlaca(a), solta = volta > 20;
      if (!t.plano || solta) {
        tirar(a, solta ? "Os cortes da fuselagem e o batente da parede de fogo não assentam: leve o motor um pouco para a frente ou para trás." : t.motivo + saidaDaRecusa(a, t));
        // sem este motor os cortes são outros: os que ficam começam de novo
        for (const x of doTipo()) x.faixa = semRampa.get(x)!;
        refazer = true;
        break;
      }
      doMotor.set(a, t.plano);
      a.faixa = t.plano.faixa;
      if (aMao.length) conferirAMao(a); else if (corteNaFaixa(cortes, a) !== undefined) refazer = true;
    }
    if (refazer) recortar();
  }
  if (aMais) avisos.push(`A fuselagem sai em ${partes.length} partes, ${aMais === 1 ? "uma" : aMais} a mais, para a placa da parede de fogo entrar por trás.`);
  amparos = amparos.map((a) => doMotor.get(a) ?? a);

  // um componente no amparo ou no caminho de saída do outro
  const corpos = componentes.map((c) => ({ c, l: c.apoio.blocos.filter((b) => b.que === "corpo").map((b) => caixaDoBloco(b, compor(P.daPeca, c.lugar))) }));
  for (const a of amparos) for (const { c, l } of corpos) {
    if (c.componente === a.componente && c.lado === a.lado) continue;
    const toca = (x: Caixa[]) => x.some((i) => l.some((j) => invasao(i, j) > TOLERANCIA));
    if (toca([a.base])) a.avisos.push(`${c.nome} pode cortar este amparo: os dois ocupam o mesmo lugar.`);
    if (toca(a.retirada)) a.avisos.push(`${c.nome} está no caminho de saída.`);
  }
  return { amparos, falhas, cortes, partes, avisos };
}
