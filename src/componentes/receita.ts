// Receita de um componente: a forma em primitivas, com duas saídas (malha da tela em `malha.ts`; peça .wjcad na B8).
// Contrato em docs/global/componentes-aeromodelo.md §2.1. Conta pura, em mm e graus.
//
// Sistema local: origem no centro da face de assento; X no comprimento, Y saindo do apoio, Z na largura.
// Motor e hélice: X no eixo, apontando para longe do apoio, com o assento em X = 0.

import type { Lugar } from "./lugar";
import type { Apoio, Registro, V3 } from "./tipos";

export type P2 = [number, number];

export type Primitiva =
  /** `raio` arredonda só as quatro arestas paralelas a Y (os cantos vistos de cima) */
  | { tipo: "caixa"; centro: V3; meia: V3; raio?: number }
  | { tipo: "cilindro"; de: V3; ate: V3; raio: number }
  /**
   * Perfil fechado girado 360°: pontos [posição ao longo do eixo, raio], com raio ≥ 0. Longe do eixo, vira anel.
   * `origem` = ponto por onde o eixo passa e de onde se conta a posição (ausente = origem do componente).
   */
  | { tipo: "revolucao"; eixo: "x" | "y"; perfil: P2[]; origem?: V3 }
  /**
   * Contorno e furos no plano perpendicular ao eixo, em coordenadas do componente:
   * eixo "x" → [y, z]; eixo "y" → [x, z]; eixo "z" → [x, y]. O sentido de percurso não importa.
   */
  | { tipo: "extrusao"; contorno: P2[]; furos?: P2[][]; eixo: "x" | "y" | "z"; de: number; ate: number }
  /**
   * Uma pá, com o eixo da hélice em X. `cordas` = [r ÷ `raio`, corda em mm], do cubo até a ponta, que é 1.
   * `angulo` gira em torno de X, de +Y para +Z. Passo positivo: gira de +Y para +Z e puxa para +X (visto de frente,
   * anti-horário, a hélice comum); passo negativo é a de mão contrária. `x` = meio da pá no eixo (ausente = 0).
   * `espessura` = fração da corda (ausente = 0,1).
   */
  | { tipo: "pa"; raio: number; passo: number; cordas: P2[]; angulo: number; x?: number; espessura?: number };

/** Uma peça é um sólido fechado. Peças podem se atravessar (torre dentro da caixa): a soma dos volumes não é o volume do componente. */
export interface PecaDaReceita {
  nome: string;
  /** 0xRRGGBB */
  cor: number;
  p: Primitiva;
  /** medida que saiu de proporção de desenho, não da ficha */
  ilustrativa?: true;
}

export interface Receita {
  pecas: PecaDaReceita[];
  apoio: Apoio;
  centroDeMassa: V3;
  /** onde se apoia o que é montado nele (hélice no motor, braço no servo), no sistema dele; ausente = origem */
  encaixe?: Lugar;
  /** só no que não é simétrico em Z = 0 (hélice): "direita" = passo positivo */
  mao?: "direita" | "esquerda";
}

/** `falta` = rótulos do que a ficha não tem (`faltaPara(r, "forma")`). */
export type Gerador = (r: Registro) => Receita | { falta: string[] };

export const ehReceita = (x: ReturnType<Gerador>): x is Receita => "pecas" in x;

/** Distância máxima entre o círculo e o polígono que o representa (mm). */
export const DESVIO = 0.1;
const LADOS_MIN = 12, LADOS_MAX = 64;

/** Lados do círculo na malha: múltiplo de 4, para os quatro extremos caírem no raio exato e a forma ser simétrica. */
export function lados(raio: number): number {
  const n = Math.PI / Math.acos(1 - Math.min(1, DESVIO / raio));
  return Math.min(LADOS_MAX, Math.max(LADOS_MIN, 4 * Math.ceil(n / 4)));
}

/** Área do polígono de `n` lados com os vértices no círculo ÷ área do círculo: o erro previsto do facetamento. */
export const fatorDoPoligono = (n: number): number => Math.sin((2 * Math.PI) / n) / ((2 * Math.PI) / n);

/** Círculo com os vértices no diâmetro pedido, para contorno ou furo de extrusão. */
export function circulo(u: number, v: number, diametro: number): P2[] {
  const r = diametro / 2, n = lados(r);
  return Array.from({ length: n }, (_, i) => { const [c, s] = cosSen(i, n); return [u + r * c, v + r * s]; });
}

/** Retângulo pelo centro e pelas meias medidas, com canto arredondado se `raio` > 0. */
export function retangulo(u: number, v: number, mu: number, mv: number, raio = 0): P2[] {
  const r = Math.min(raio, mu, mv);
  if (!(r > 0)) return [[u - mu, v - mv], [u + mu, v - mv], [u + mu, v + mv], [u - mu, v + mv]];
  const n = lados(r), q = n / 4, pontos: P2[] = [];
  // quarto de volta em cada canto, começando no de cima à direita
  ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as P2[]).forEach(([su, sv], canto) => {
    for (let i = 0; i <= q; i++) { const [c, s] = cosSen(canto * q + i, n); pontos.push([u + su * (mu - r) + r * c, v + sv * (mv - r) + r * s]); }
  });
  return pontos;
}

/** Cosseno e seno de i/n de volta, exatos nos quartos: sem o 6e-17 que tiraria a simetria. `n` múltiplo de 4. */
export function cosSen(i: number, n: number): P2 {
  const q = n / 4, k = ((i % n) + n) % n, resto = k % q, a = (2 * Math.PI * resto) / n;
  const [c, s] = resto === 0 ? [1, 0] : [Math.cos(a), Math.sin(a)];
  return ([[c, s], [-s, c], [-c, -s], [s, -c]] as P2[])[Math.floor(k / q)];
}
