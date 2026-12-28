// Malha da parede de fogo do motor (B10a, docs/global/componentes-aeromodelo.md §5.9): a placa, impressa deitada, e o
// batente dela, que se funde à pele. Lugar, furos, folga e espessura vêm do plano (plano.ts); aqui só se faz a forma.
// Disposição por proporção: não é cálculo estrutural.
//
//   nariz ←   batente ▏placa ▏saia e nervuras   → cauda, por onde a placa entra
//
// `s` = mm ao longo da normal da placa virada para a cauda, contados da face em que o motor encosta.

import type { P2 } from "../../../aerofolios/curva";
import type { Caixa } from "../../../componentes/avisos";
import { escalar, type Lugar } from "../../../componentes/lugar";
import type { V3 } from "../../../componentes/tipos";
import { naMesa } from "../cortes";
import type { FormaFuselagem } from "../forma";
import { ocoDaFuselagem } from "../fuselagem";
import { conferir, type M, type OficinaMalha } from "../malha";
import type { GeralEstrutura, PlanoDaParte } from "../plano";
import { ErroEstrutura, espacoUtil, impressora, mm, REGRAS } from "../regras";
import { cabeOco, contornoDaFuselagem, inclinacaoDaPele } from "../secao";
import { REGRAS_AMPARO } from "./regras";
import type { FalhaDoAmparo, PlanoDoAmparo } from "./tipos";

/** Tudo escolha nossa, a ensaiar (mm, menos onde diz filetes). */
export const REGRAS_PLACA = {
  /** filetes: espessura da saia e das nervuras; material em volta da passagem */
  filetes: { reforco: 4, passagem: 4 },
  /** raio na raiz do reforço: este ou a espessura dele, o maior */
  raio: 2,
  /** uma nervura a cada tantos mm de volta, em grupos de quatro */
  passoDasNervuras: 40,
  /** nervura mais curta que isto não sai */
  nervuraMinima: 4,
  /** passagem de fio e de ar: a maior que couber entre as duas medidas */
  passagem: { maior: 12, menor: 4 },
  /** quanto a placa pega do batente, no mínimo */
  encosto: 1,
  /** Ø livre para a porca e a arruela, ou a cabeça do parafuso: `vezes` × furo + `mais` */
  porca: { vezes: 2, mais: 1.5 },
} as const;

/** Quanto se tira a menos que a parede, para não raspar a pele. */
const LONGE_DA_PELE = 0.05;
const SOBRA = 1, ARCO = 8, MENOR_PEDACO = 50;

export interface ParedeDeFogo extends Pick<PlanoDoAmparo, "componente" | "lado" | "nome"> {
  /** peça separada, no lugar dela na fuselagem */
  placa: M;
  /** entra na parede, para fundir com ela; já recortado em volta do motor */
  batente: M;
  /** o que sai do corpo antes de unir o batente: o lugar do motor e, da placa até o fim da parte impressa, o caminho dela */
  abrir: M;
  /** forma → mesa: face do nariz em Z = 0, nervuras para cima */
  deitar: Lugar;
  /** ocupado na mesa, girado `giro` °, e altura (mm) */
  mesa: { giro: number; mesa: [number, number]; altura: number };
  avisos: string[];
}

const soma = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Distância de `p` ao contorno convexo `l`: positiva dentro, negativa fora. */
function folgaAte([x, y]: P2, l: P2[]): number {
  let menor = Infinity, mais = false, menos = false;
  l.forEach((a, i) => {
    const b = l[(i + 1) % l.length], u = b[0] - a[0], v = b[1] - a[1], c = Math.hypot(u, v);
    if (c < 1e-9) return;
    const lado = (u * (y - a[1]) - v * (x - a[0])) / c, k = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (c * c)));
    if (lado > 1e-9) mais = true; else if (lado < -1e-9) menos = true;
    menor = Math.min(menor, Math.hypot(a[0] + k * u - x, a[1] + k * v - y));
  });
  return mais && menos ? -menor : menor;
}

/** Corpo do motor: o plano guarda a caixa em volta dele, que é redondo no eixo. */
function cilindroDaCaixa(k: OficinaMalha, c: Caixa, n: V3): { m: M; raio: number; ate: number[] } {
  const i = [0, 1, 2].reduce((a, b) => (Math.abs(escalar(c.eixos[b], n)) > Math.abs(escalar(c.eixos[a], n)) ? b : a)), raio = Math.max(...c.meia.filter((_, j) => j !== i));
  const pontas = [-1, 1].map((q) => soma(c.centro, c.eixos[i], q * c.meia[i]));
  return { m: k.cilindro(pontas[0], pontas[1], raio), raio, ate: pontas.map((p) => escalar(p, n)) };
}

/**
 * Anéis da fuselagem em planos perpendiculares a `N`, que pode estar inclinado. Os contornos saem de 1 em 1 mm e entre
 * dois deles vale a reta.
 */
function aneisNoPlano(f: FormaFuselagem, origem: V3, N: V3) {
  const guardados = new Map<string, P2[]>(), dentro = (x: number) => Math.max(f.de, Math.min(f.ate, x));
  const em = (x: number, t: number) => { const c = `${x}|${t}`; let l = guardados.get(c); if (!l) guardados.set(c, (l = contornoDaFuselagem(f, dentro(x), t))); return l; };
  return (s: number, t: number): V3[] => {
    const meio = origem[0] + s * N[0];
    if (N[0] > 1 - 1e-9) return em(meio, t).map(([z, y]) => [meio, y, z]);
    return em(Math.round(meio), t).map((_, j): V3 => {
      let x = meio;
      for (let i = 0; i < 60; i++) {
        const a = Math.floor(x), u = x - a, p = em(a, t)[j], q = em(a + 1, t)[j], z = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u;
        const novo = origem[0] + (s - (y - origem[1]) * N[1] - (z - origem[2]) * N[2]) / N[0];
        if (Math.abs(novo - x) < 1e-7) return [novo, y, z];
        x = novo;
      }
      throw new ErroEstrutura("A fuselagem muda de largura depressa demais nesse lugar para uma placa inclinada. Alinhe o motor ou leve-o para trás.");
    });
  };
}

/** Placa e batente de um motor. Lança `ErroEstrutura` com o motivo; as malhas são de quem chamou. */
export function malhaDaParedeDeFogo(k: OficinaMalha, g0: Pick<GeralEstrutura, "filete" | "impressora">, p: PlanoDaParte, a: PlanoDoAmparo): ParedeDeFogo {
  const f = p.forma, { ponto, normal: n } = a.assento, B = a.batente;
  if (a.tipo !== "paredeDeFogo" || f.tipo !== "fuselagem" || !B) throw new ErroEstrutura("Este amparo não é a parede de fogo de uma fuselagem.");
  // a folga entre a placa e a pele sai do encosto: sem ele, a placa passaria pelo batente
  if (B.altura - a.folga < REGRAS_PLACA.encosto - 1e-9) throw new ErroEstrutura(`Com folga de ${mm(a.folga)} a placa quase não encosta no batente de ${mm(B.altura)}: na parede de fogo use até ${mm(B.altura - REGRAS_PLACA.encosto)}.`);
  const R = REGRAS_PLACA, avisos: string[] = [], E = a.parede, SAIA = REGRAS_AMPARO.saia, topo = E + SAIA;
  const w = R.filetes.reforco * g0.filete, raio = Math.max(R.raio, w), t0 = p.parede + a.folga, tSaia = t0 + w, tPe = tSaia + raio;
  // o motor pode estar de qualquer um dos lados; o batente, sempre do lado do nariz
  const naFrente = n[0] < 0, N = (naFrente ? n.map((v) => -v) : n) as V3, O = naFrente ? ponto : soma(ponto, N, -E);
  const U = a.base.eixos[1], V = vetorial(N, U), anel = aneisNoPlano(f, O, N), no = (l: V3[]) => l.map((q): P2 => { const d = soma(q, O, -1); return [escalar(d, U), escalar(d, V)]; });
  const xs = [anel(0, t0), anel(topo, t0)].flat().map((q) => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  for (const x of [x0, x1]) if (!cabeOco(f, x, tPe)) throw new ErroEstrutura("A fuselagem é pequena demais nesse lugar para a placa com a saia de reforço.");

  return k.escopo((g) => {
    const { Manifold } = k.wasm;
    /** pele fechada de `s0` a `s1`, recuada `t(s)`, com anéis a cada mm e nas quebras */
    const pilha = (niveis: [number, number][]) => g(k.deAneis(niveis.flatMap(([s, t], i) => {
      if (!i) return [anel(s, t)];
      const [sa, ta] = niveis[i - 1], q = Math.max(1, Math.ceil(s - sa));
      return Array.from({ length: q }, (_, j) => { const u = (j + 1) / q; return anel(sa + (s - sa) * u, ta + (t - ta) * u); });
    })));
    /** extrusão de `contorno` (nos eixos ex, ey) ao longo de ez */
    const extrusao = (contorno: P2[], altura: number, ex: V3, ey: V3, ez: V3, o: V3) => g(g(Manifold.extrude(contorno, altura)).transform([...ex, 0, ...ey, 0, ...ez, 0, ...o, 1]));
    const furar = (c: V3, d: number, de: number, ate: number) => g(k.cilindro(soma(c, N, de), soma(c, N, ate), d / 2));

    // ---------- placa e saia, com o raio na raiz
    const fora = pilha([[0, t0], [topo, t0]]);
    const vazio = pilha([
      ...Array.from({ length: ARCO + 1 }, (_, i): [number, number] => { const q = (Math.PI * i) / (2 * ARCO); return [E + raio - raio * Math.cos(q), tPe - raio * Math.sin(q)]; }),
      [topo + SOBRA, tSaia],
    ]);

    // ---------- o que não pode ter nervura nem passagem
    const motor = a.vaos.map((v) => { const c = cilindroDaCaixa(k, v, N); g(c.m); return c; }), aqui = escalar(O, N);
    const fixacao = a.furos.filter((q) => q.uso === "fixacao"), livreDaPorca = (d: number) => (R.porca.vezes * d + R.porca.mais) / 2;
    const longe = (q: V3) => Math.hypot(...no([q])[0]), alcance = Math.max(0, ...fixacao.map((q) => longe(q.ponto) + livreDaPorca(q.diametro)), ...a.furos.filter((q) => q.uso === "eixo").map((q) => q.diametro / 2));
    // do lado das nervuras o corpo do motor também conta
    const miolo = Math.max(alcance, ...motor.filter((c) => Math.max(...c.ate) - aqui > E + 1e-3).map((c) => c.raio)) + SOBRA;

    // ---------- nervuras: do motor até a saia, com raio dos dois lados e rampa na ponta
    const pe = no(anel(E, tPe)), daSaia = no(anel(topo, tSaia)), volta = pe.reduce((s, q, i) => { const r = pe[(i + 1) % pe.length]; return s + Math.hypot(r[0] - q[0], r[1] - q[1]); }, 0);
    const quantas = 4 * Math.max(1, Math.min(3, Math.round(volta / (4 * R.passoDasNervuras)))), grande = 2 * Math.max(...daSaia.map((q) => Math.hypot(...q)));
    const arco = (lado: 1 | -1) => Array.from({ length: ARCO + 1 }, (_, i): P2 => { const q = (Math.PI * i) / (2 * ARCO); return [lado * (w / 2 + raio - raio * Math.sin(q)), E + raio - raio * Math.cos(q)]; });
    const perfil: P2[] = [[-w / 2 - raio, E / 2], [w / 2 + raio, E / 2], ...arco(1), [w / 2, topo], [-w / 2, topo], ...arco(-1).reverse()];
    const rampa = REGRAS.rampa * SAIA, nervuras = Array.from({ length: quantas }, (_, i) => {
      const q = (2 * Math.PI * (i + 0.5)) / quantas, r: P2 = [Math.cos(q), Math.sin(q)];
      if (folgaAte([r[0] * (miolo + R.nervuraMinima), r[1] * (miolo + R.nervuraMinima)], daSaia) <= 0) return null;
      const d = soma(soma([0, 0, 0], U, r[0]), V, r[1]), T = vetorial(N, d), largo = w + 2 * raio + 2;
      const barra = extrusao(perfil, grande - miolo, T, N, d, soma(O, d, miolo));
      const perna = extrusao([[miolo - SOBRA, 0], [grande + SOBRA, 0], [grande + SOBRA, topo + SOBRA], [miolo + rampa + REGRAS.rampa * SOBRA, topo + SOBRA], [miolo, E], [miolo - SOBRA, E]], largo, d, N, vetorial(d, N), soma(O, T, largo / 2));
      return g(barra.intersect(perna));
    }).filter((x): x is M => !!x);
    if (!nervuras.length) avisos.push("Entre o motor e a saia não sobra lugar para as nervuras: a placa fica só com a saia.");
    const cheia = g(k.unir([g(fora.subtract(vazio)), ...(nervuras.length ? [g(g(k.unir(nervuras)).intersect(fora))] : [])]));

    // ---------- furos: em pé na mesa, saem redondos (nenhum pede a gota)
    const tirar: M[] = motor.map((c) => c.m), doMotor = naFrente ? 0 : E, paraDentro = naFrente ? 1 : -1;
    for (const q of a.furos) {
      const c = soma(q.ponto, N, -(escalar(q.ponto, N) - aqui)), fundo = doMotor + paraDentro * (q.profundidade ?? E + SOBRA), fim = [doMotor - paraDentro * SOBRA, fundo];
      tirar.push(furar(c, q.diametro, Math.min(...fim), Math.max(...fim)));
      if (q.uso !== "fixacao" || a.fixacao !== "parafuso") continue;
      const raioPorca = livreDaPorca(q.diametro), eixo = no([c])[0];
      if (naFrente) {
        tirar.push(furar(c, 2 * raioPorca, E, topo + SOBRA));
        if (folgaAte(eixo, pe) < raioPorca && !avisos.some((x) => /porca/.test(x))) avisos.push("Um parafuso do motor fica junto da saia: ela sai recortada para a porca entrar.");
      } else if (folgaAte(eixo, no(anel(0, p.parede + B.altura))) < raioPorca && !avisos.some((x) => /cabeça/.test(x))) avisos.push("A cabeça de um parafuso do motor pode encostar no batente: use cabeça pequena, sem arruela.");
    }

    // ---------- passagens de fio e de ar, entre as nervuras: em cima, embaixo e dos lados
    const parede = R.filetes.passagem * g0.filete, meioVao = Math.sin(Math.PI / quantas);
    let passagens = 0;
    for (let i = 0; i < 4; i++) {
      const r = [[1, 0], [0, 1], [-1, 0], [0, -1]][i];
      let achou: [number, number] | null = null;
      for (let d: number = R.passagem.maior; d >= R.passagem.menor && !achou; d -= 0.5) for (let c = grande; c >= alcance + parede + d / 2; c -= 0.25) {
        if (c * meioVao - w / 2 - raio < d / 2 || folgaAte([r[0] * c, r[1] * c], pe) < d / 2) continue;
        achou = [d, c];
        break;
      }
      if (!achou) continue;
      passagens++;
      tirar.push(furar(soma(soma(O, U, r[0] * achou[1]), V, r[1] * achou[1]), achou[0], -SOBRA, topo + SOBRA));
    }
    if (!passagens) avisos.push("Não sobra lugar na placa para a passagem de fio e de ar: só o furo central. Confira por onde o fio do motor passa.");
    const placa = k.semRestos(g(cheia.subtract(g(k.unir(tirar)))), MENOR_PEDACO);
    g(placa);

    // ---------- batente: encosto plano para a placa e rampa por baixo, que a parte é impressa com o nariz na mesa
    const inclina = Math.acos(Math.min(1, N[0])), afina = Math.max(0, ...[x0, x1].map((x) => -inclinacaoDaPele(f, Math.max(f.de, Math.min(f.ate, x)))[0]));
    const desce = B.altura * Math.max(REGRAS.rampa, 1 / Math.max(0.3, Math.tan(Math.PI / 4 - inclina) - afina)), pontaDoBatente = -B.comprimento - desce;
    const inteiro = g(pilha([[pontaDoBatente, p.parede / 2], [0, p.parede / 2]]).subtract(pilha([[pontaDoBatente - SOBRA, p.parede], [pontaDoBatente, p.parede], [-B.comprimento, p.parede + B.altura], [SOBRA, p.parede + B.altura]])));
    const [, fimDoOco] = p.ocos.find(([x, y]) => x <= x0 + 1e-6 && y >= x0) ?? [f.de, f.ate], comeco = p.ocos.find(([, y]) => y === fimDoOco)?.[0] ?? f.de;
    // no começo do oco a rampa entra na tampa do nariz, sem sair por ela
    const batente = k.semRestos(g(g(inteiro.trimByPlane([1, 0, 0], comeco - p.parede / 2)).subtract(g(k.unir(motor.map((c) => c.m))))), 1);
    g(batente);

    // ---------- caminho da placa: por trás, reto no eixo, até o fim da parte impressa
    const parte = p.partes.find((q) => x0 >= q.de - 1e-6 && x0 < q.ate) ?? p.partes[p.partes.length - 1], ultima = parte === p.partes[p.partes.length - 1];
    const fim = Math.min(parte.ate, fimDoOco), sombra = [anel(0, p.parede + LONGE_DA_PELE), anel(topo, p.parede + LONGE_DA_PELE)].flat();
    const oco = g(ocoDaFuselagem(k, f, [[Math.max(comeco, x0 - SOBRA), fim]], () => p.parede + LONGE_DA_PELE)!);
    const caminho = g(g(oco.intersect(g(Manifold.hull(sombra.flatMap((q): V3[] => [[x0 - 2 * SOBRA, q[1], q[2]], [fim + SOBRA, q[1], q[2]]]))))).trimByPlane(N, escalar(O, N)));
    const abrir = g(k.unir([caminho, ...motor.map((c) => c.m)]));

    if (ultima) avisos.push("Atrás da placa esta parte é fechada: sem um corte ali, a placa não tem por onde entrar.");
    const cortados = p.itens.some((i) => i.tipo === "nervura" && i.trecho[1] > x0 && i.trecho[0] < fim) ? ["as nervuras"] : [];
    if (p.itens.some((i) => i.tipo === "caverna" && i.em > x0 && i.em < fim)) cortados.push("as cavernas");
    if (cortados.length) avisos.push(`Para a placa entrar por trás, ${cortados.join(" e ")} da fuselagem saem do caminho dela por ${mm(fim - x0)}.`);
    const passa = pior();
    if (passa) avisos.push(passa);

    // ---------- conferência e mesa
    const deitar: Lugar = { r: [U, V, N], t: [-escalar(U, O), -escalar(V, O), -aqui] };
    for (const [nome, m] of [["A placa", placa], ["O batente", batente]] as const) {
      const c = conferir(m, { eixo: 0 });
      if (!(c.volume > 0) || c.abertas) throw new ErroEstrutura(`${nome} da parede de fogo não fechou um sólido.`);
      if (c.pedacos !== 1) throw new ErroEstrutura(`${nome} da parede de fogo sairia em ${c.pedacos} pedaços: o motor ocupa quase toda a seção. Leve-o para onde a fuselagem é mais larga.`);
    }
    const util = espacoUtil(impressora(g0.impressora)), pontos = [0, topo].flatMap((s) => no(anel(s, t0))), cabe = naMesa(pontos, util.mesa);
    if (!cabe || topo > util.altura) throw new ErroEstrutura(`A placa da parede de fogo não cabe na mesa de ${mm(util.mesa[0])} × ${mm(util.mesa[1])}, nem girada.`);
    return { componente: a.componente, lado: a.lado, nome: a.nome, placa, batente, abrir, deitar, mesa: { ...cabe, altura: topo }, avisos };

    /** Onde o caminho é mais estreito que a placa, com a luva da emenda, que fica colada nesta parte. */
    function pior(): string | null {
      const contorno = [anel(0, t0), anel(topo, t0)].flat().map((q): P2 => [q[2], q[1]]), { luva } = REGRAS, daLuva = p.folga + luva.espessura;
      let falta = 0, onde = 0, naLuva = false;
      const ver = (x: number, mais: number) => { const l = contornoDaFuselagem(f as FormaFuselagem, x, p.parede + mais), v = -Math.min(...contorno.map((q) => folgaAte(q, l))); if (v > falta) { falta = v; onde = x; naLuva = mais > 0; } };
      for (let x = x1; x < fim; x += 5) ver(x, 0);
      ver(fim, 0);
      if (!ultima) for (let x = Math.max(x1, fim - luva.base); x <= Math.min(f.ate, fim + luva.comprimento); x += 3) ver(x, daLuva);
      return falta > 1e-3 ? `A placa não passa por trás: a ${mm(onde - f.de)} do começo ${naLuva ? "a luva da emenda" : "a fuselagem"} é ${mm(falta)} mais estreita que ela de um lado.` : null;
    }
  });
}

/** Todas as paredes de fogo da parte. A falha de uma sai com o motivo e não derruba as outras. */
export function malhasDosMotores(k: OficinaMalha, g: Pick<GeralEstrutura, "filete" | "impressora">, p: PlanoDaParte, amparos: readonly PlanoDoAmparo[]): { paredes: ParedeDeFogo[]; falhas: FalhaDoAmparo[] } {
  const paredes: ParedeDeFogo[] = [], falhas: FalhaDoAmparo[] = [];
  for (const a of amparos) if (a.tipo === "paredeDeFogo") try { paredes.push(malhaDaParedeDeFogo(k, g, p, a)); } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    falhas.push({ componente: a.componente, lado: a.lado, nome: a.nome, motivo: e instanceof ErroEstrutura ? motivo : `Não foi possível gerar a parede de fogo (${motivo}).` });
  }
  return { paredes, falhas };
}

/** Corpo da fuselagem com o batente: abre o caminho e o lugar do motor e une. Devolve um corpo novo. */
export const comBatente = (k: OficinaMalha, corpo: M, w: Pick<ParedeDeFogo, "abrir" | "batente">): M => k.escopo((g) => k.unir([g(corpo.subtract(w.abrir)), w.batente]));
