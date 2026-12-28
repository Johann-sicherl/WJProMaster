// Conta da placa da parede de fogo (B10a, docs/global/componentes-aeromodelo.md §5.9): eixos, contorno no plano dela,
// rampa do batente e a saída por trás, pela luva da emenda. Sem malha: o plano (plano.ts) e a malha (motor.ts) usam a mesma.

import type { P2 } from "../../../aerofolios/curva";
import type { V3 } from "../../../componentes/tipos";
import type { FormaFuselagem } from "../forma";
import type { PlanoDaParte } from "../plano";
import { ErroEstrutura, mm, REGRAS } from "../regras";
import { contornoDaFuselagem, contornoDoTunel, inclinacaoDaPele } from "../secao";
import { REGRAS_AMPARO } from "./regras";
import type { PlanoDoAmparo } from "./tipos";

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
  /** mm por lado que a placa pode encolher para passar por trás: o batente sobe o mesmo tanto e come o espaço do motor */
  recuoMaximo: 5,
  /** Ø livre para a porca e a arruela, ou a cabeça do parafuso: `vezes` × furo + `mais` */
  porca: { vezes: 2, mais: 1.5 },
} as const;

/** Falta menor que isto é ruído da conta (mm). */
const NADA = 1e-3;

export const soma = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const vetorial = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Distância de `p` ao contorno convexo `l`: positiva dentro, negativa fora. */
export function folgaAte([x, y]: P2, l: P2[]): number {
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

/** A placa no lugar dela. `s` = mm ao longo de `N`, que aponta para a cauda, desde a face do nariz, em `O`. */
export interface PlacaNoLugar {
  /** o motor fica do lado do nariz */
  naFrente: boolean;
  O: V3;
  N: V3;
  U: V3;
  V: V3;
  /** mm da face do nariz ao fim da saia */
  topo: number;
  /** pele recuada `t` no plano `s` */
  anel(s: number, t: number): V3[];
}

export function placaNoLugar(f: FormaFuselagem, a: Pick<PlanoDoAmparo, "assento" | "base" | "parede">): PlacaNoLugar {
  const { ponto, normal: n } = a.assento, naFrente = n[0] < 0, N = (naFrente ? n.map((v) => -v) : n) as V3;
  // o motor pode estar de qualquer um dos lados; o batente, sempre do lado do nariz
  const O = naFrente ? ponto : soma(ponto, N, -a.parede), U = a.base.eixos[1];
  return { naFrente, O, N, U, V: vetorial(N, U), topo: a.parede + REGRAS_AMPARO.saia, anel: aneisNoPlano(f, O, N) };
}

/** Do começo ao fim da placa recuada `t`, no eixo da parte. */
export function trechoDaPlaca(q: PlacaNoLugar, t: number): [number, number] {
  const xs = [q.anel(0, t), q.anel(q.topo, t)].flat().map((p) => p[0]);
  return [Math.min(...xs), Math.max(...xs)];
}

/** Comprimento da rampa por baixo do batente de `altura`: com a pele e a inclinação da placa, não passa de 45°. */
export function rampaDoBatente(f: FormaFuselagem, N: V3, altura: number, xs: readonly number[]): number {
  const inclina = Math.acos(Math.min(1, N[0])), afina = Math.max(0, ...xs.map((x) => -inclinacaoDaPele(f, Math.max(f.de, Math.min(f.ate, x)))[0]));
  return altura * Math.max(REGRAS.rampa, 1 / Math.max(0.3, Math.tan(Math.PI / 4 - inclina) - afina));
}

export interface Saida {
  /** oco em que a placa está: começo, e até onde ela anda para sair */
  comeco: number;
  fim: number;
  /** sem corte atrás: a placa não tem por onde entrar */
  fechada: boolean;
}

/** Por onde a placa que começa em `x0` sai: reto no eixo, até o fim da parte impressa. */
export function saidaDaPlaca(f: FormaFuselagem, p: Pick<PlanoDaParte, "ocos" | "partes">, x0: number): Saida {
  const [comeco, fimDoOco] = p.ocos.find(([x, y]) => x <= x0 + 1e-6 && y >= x0) ?? [f.de, f.ate];
  const ultima = p.partes[p.partes.length - 1], parte = p.partes.find((q) => x0 >= q.de - 1e-6 && x0 < q.ate) ?? ultima;
  return { comeco, fim: Math.min(parte.ate, fimDoOco), fechada: parte === ultima || fimDoOco < parte.ate - 1e-6 };
}

export interface Aperto {
  /** mm que faltam de um lado para a placa passar; negativo = folga que sobra */
  falta: number;
  /** estação do pior lugar */
  onde: number;
  naLuva: boolean;
  /** só a pele, sem a luva, já não deixa passar */
  afina: boolean;
}

/**
 * Mede o caminho da placa e devolve a conta do aperto com ela recuada `t`. A luva da emenda fica colada nesta parte;
 * depois do corte ela é reta, e não segue a fuselagem que engorda.
 */
export function medidorDaSaida(f: FormaFuselagem, p: Pick<PlanoDaParte, "parede" | "folga">, q: PlacaNoLugar, x1: number, { fim }: Saida): (t: number) => Aperto {
  const { luva } = REGRAS, passos = (de: number, ate: number, d: number) => [...Array.from({ length: Math.max(0, Math.ceil((ate - de) / d)) }, (_, i) => de + i * d), ate];
  const caminho = [
    ...passos(Math.min(x1, fim), fim, 5).map((x) => ({ x, naLuva: false, l: contornoDaFuselagem(f, x, p.parede) })),
    ...passos(Math.max(Math.min(x1, fim), fim - luva.base), Math.min(f.ate, fim + luva.comprimento), 3).map((x) => ({ x, naLuva: true, l: contornoDoTunel(f, fim, x, p.parede, p.folga + luva.espessura) })),
  ];
  return (t) => {
    const contorno = [q.anel(0, t), q.anel(q.topo, t)].flat().map((r): P2 => [r[2], r[1]]), pior: Aperto = { falta: -Infinity, onde: fim, naLuva: false, afina: false };
    for (const { x, naLuva, l } of caminho) {
      const falta = -Math.min(...contorno.map((r) => folgaAte(r, l)));
      if (!naLuva && falta > NADA) pior.afina = true;
      if (falta > pior.falta + 1e-9) Object.assign(pior, { falta, onde: x, naLuva });
    }
    return pior;
  };
}

/** A placa recuada `t` não passa? */
export const naoPassa = (a: Aperto) => a.falta > NADA;

/** O que não deixa a placa passar, para os avisos e as recusas. */
export const causaDoAperto = (a: Aperto) => (a.afina ? "a fuselagem afina atrás dela" : "a luva da emenda é mais estreita que ela");

/** Quanto a placa, já recuada `t0`, precisa encolher por lado para passar com `folga`; 0 se já passa. Acima do teto, recusa. */
export function recuoParaPassar(medir: (t: number) => Aperto, t0: number, folga: number): number {
  let a = medir(t0), recuo = 0;
  if (!naoPassa(a)) return 0;
  const causa = causaDoAperto(a), { recuoMaximo } = REGRAS_PLACA;
  for (let i = 0; i < 12; i++) {
    recuo += a.falta + folga;
    // cada volta só aumenta o recuo: passou do teto, não volta
    if (recuo > recuoMaximo + 1e-6) throw new ErroEstrutura(`Para entrar por trás, a placa da parede de fogo teria de encolher mais de ${mm(recuoMaximo)} de cada lado, porque ${causa}, e o batente subiria o mesmo tanto, comendo o espaço do motor. Mude o corte de trás de lugar, para mais perto da placa, ou leve o motor para onde a fuselagem afina menos.`);
    a = medir(t0 + recuo);
    if (a.falta <= NADA - folga) return recuo;
  }
  throw new ErroEstrutura("A placa da parede de fogo não passa por trás, nem menor. Leve o motor para onde a fuselagem é mais larga ou mude o corte.");
}
