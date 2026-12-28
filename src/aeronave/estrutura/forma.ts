// Leitura da forma externa para a Estrutura: seções da meia asa e da fuselagem no sistema local da parte. Puro.
// Eixo da parte = direção de impressão: Z (raiz → ponta) na asa, X (nariz → cauda) na fuselagem.
//
// A asa é lida sem incidência, em pé e com a envergadura em +Z, para a parte sair reta na mesa. `naPeca` leva um ponto
// para o lugar dele na peça, antes da pose; a outra metade é o espelho em Z.

import { mm as mmAsa, montarAsa, naPeca as girarAsa, pontaRedonda, type AsaGuiada, type MontagemAsa } from "../../aerofolios/asa";
import type { P2 } from "../../aerofolios/curva";
import type { ParamAsa, Vec3 } from "../../model";
import { superficieFuselagem, type SuperficieFuselagem } from "../fuselagem";
import { envoltoria, paraCorte, prepararSuperficies, type Ferramenta, type SuperficiePronta } from "../superficies";
import type { FeatureFuselagem } from "../tipos";
import { ErroEstrutura } from "./regras";

export interface FormaAsa {
  tipo: "asa";
  de: number;
  ate: number;
  /** estações, da raiz à ponta; entre duas vizinhas a pele é regrada, ponto a ponto */
  z: number[];
  /** pontos (x, y), do ataque à fuga, tantos quantos em todas as estações */
  ext: P2[][];
  int: P2[][];
  /** ponta arredondada: quanto ela passa de `ate` (sai maciça) */
  sobra: number;
  /** superfícies móveis articuladas, sem deflexão; ausente = asa sem nenhuma */
  moveis?: SuperficiePronta[];
  naPeca(p: Vec3): Vec3;
}

export interface FormaFuselagem {
  tipo: "fuselagem";
  de: number;
  ate: number;
  pele: SuperficieFuselagem;
}
export type Forma = FormaAsa | FormaFuselagem;

/** Seção da asa num Z. `dExt` e `dInt`: quanto cada ponto anda por mm de Z; dois jogos na quebra entre painéis. */
export interface SecaoAberta { ext: P2[]; int: P2[]; dExt: P2[][]; dInt: P2[][] }

export function formaDaAsa(p: ParamAsa, guiada?: AsaGuiada): FormaAsa {
  if (p.winglet) throw new ErroEstrutura("A estrutura ainda não vale para asa com winglet.");
  const m = montarAsa({ ...p, incidencia: 0, vertical: false }, guiada && { ...guiada, lado: 1 });
  if (p.transicao === "suave" && m.secoes.length > 2) throw new ErroEstrutura("A estrutura ainda não vale para asa de transição suave com três ou mais estações: use a transição regrada.");
  const moveis = superficiesDaAsa(p, m), plano = (l: Vec3[]) => l.map((q): P2 => [q[0], q[1]]), z = m.secoes.map((s) => s.z);
  // a incidência gira em torno do ataque da raiz, como em `montarAsa`
  const raiz = m.estacoes[0], girar = girarAsa(p), base = girarAsa({ incidencia: 0, vertical: p.vertical })(raiz.x, raiz.y, 0), lado = guiada?.lado ?? 1;
  return {
    tipo: "asa", de: z[0], ate: z[z.length - 1], z, ext: m.secoes.map((s) => plano(s.extradorso)), int: m.secoes.map((s) => plano(s.intradorso)),
    sobra: p.ponta === "arredondada" ? pontaRedonda(m, { vertical: false }).avanco : 0,
    ...(moveis.length && { moveis }),
    naPeca: ([x, y, s]) => girar(x - raiz.x, y - raiz.y, lado * s).map((v, i) => v + base[i]) as Vec3,
  };
}

/** As superfícies da meia asa `m`, sem incidência e em pé. Lança o motivo da primeira que não serve. */
function superficiesDaAsa(p: ParamAsa, m: MontagemAsa): SuperficiePronta[] {
  if (!p.superficies?.length) return [];
  const { prontas, falhas } = prepararSuperficies(envoltoria({ vertical: false }, m), p.superficies.map(paraCorte), !!p.inteira);
  if (falhas.length) throw new ErroEstrutura(falhas[0].motivo);
  const outra = prontas.find((s) => s.tipo.forma !== "articulada");
  if (outra) throw new ErroEstrutura(`A estrutura ainda não vale para ${outra.nome}: por enquanto, só para superfície articulada (aileron, elevon, profundor, leme e flap simples).`);
  return prontas;
}

/** Ponto da ferramenta no sistema da asa: `t` ao longo da articulação, `x` para a fuga, `y` para cima. */
export const naFerramenta = ({ eixo: { origem, a, e1, e2 } }: Pick<SuperficiePronta, "eixo">, t: number, x: number, y: number): Vec3 => origem.map((o, i) => o + a[i] * t + e1[i] * x + e2[i] * y) as Vec3;
export const raioDaFerramenta = ({ t: [t0, t1], secoes: [a, b] }: Ferramenta, t: number) => a.raio + ((b.raio - a.raio) * (t - t0)) / (t1 - t0);

/** Trechos de Z em que a ferramenta começa e acaba, com os cantos: ali a seção muda de repente, e a luva não atravessa. */
export function pontasDaFerramenta(s: SuperficiePronta, f: Ferramenta): [number, number][] {
  const { a } = s.eixo, esc = (n: Vec3, p: Vec3) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
  return ([0, 1] as const).map((i) => {
    const z = [-f.secoes[i].raio, ...f.secoes[i].atras.map(([x]) => x)].map((x) => {
      const p = naFerramenta(s, f.t[i], x, 0);
      // até onde cada plano deste lado recua a ponta, ao longo da articulação
      const recuo = f.planos.filter(({ n }) => (i ? esc(n, a) < 0 : esc(n, a) > 0)).map(({ n, d }) => (d - esc(n, p)) / esc(n, a));
      return p[2] + a[2] * (i ? Math.min(0, ...recuo) : Math.max(0, ...recuo));
    });
    return [Math.min(...z), Math.max(...z)];
  });
}

export function formaDaFuselagem(f: FeatureFuselagem): FormaFuselagem {
  const pele = superficieFuselagem(f);
  if (!pele) throw new ErroEstrutura("A estrutura ainda não vale para fuselagem por extrusão: use a fuselagem por seções ou por revolução.");
  return { tipo: "fuselagem", de: pele.x0, ate: pele.x1, pele };
}

export function secaoDaAsa(f: FormaAsa, z: number): SecaoAberta {
  if (z < f.de - 1e-9 || z > f.ate + 1e-9) throw new ErroEstrutura(`A ${mmAsa(z)} já está fora da asa.`);
  let k = 1;
  while (k < f.z.length - 1 && z > f.z[k]) k++;
  const u = (z - f.z[k - 1]) / (f.z[k] - f.z[k - 1]);
  const mix = (l: P2[][]) => l[k - 1].map((a, i): P2 => [a[0] + (l[k][i][0] - a[0]) * u, a[1] + (l[k][i][1] - a[1]) * u]);
  const paineis = Math.abs(z - f.z[k]) < 1e-9 && k < f.z.length - 1 ? [k, k + 1] : [k];
  const anda = (l: P2[][]) => paineis.map((q) => { const h = f.z[q] - f.z[q - 1]; return l[q].map((b, i): P2 => [(b[0] - l[q - 1][i][0]) / h, (b[1] - l[q - 1][i][1]) / h]); });
  return { ext: mix(f.ext), int: mix(f.int), dExt: anda(f.ext), dInt: anda(f.int) };
}

/** Parte vista de cima: até onde ela vai de cada lado, ao longo do eixo (asa: X; fuselagem: Z). */
export interface Planta { s: number; min: number; max: number }
export function planta(f: Forma): Planta[] {
  if (f.tipo === "asa") return f.z.map((s, i) => { const x = [...f.ext[i], ...f.int[i]].map((q) => q[0]); return { s, min: Math.min(...x), max: Math.max(...x) }; });
  const n = Math.max(2, Math.ceil((f.ate - f.de) / 5));
  return Array.from({ length: n + 1 }, (_, i) => { const s = f.de + ((f.ate - f.de) * i) / n, w = f.pele.secaoEm(s).meiaLargura; return { s, min: -w, max: w }; });
}

/** Pontos que cercam o trecho visto na direção de impressão: o que ele ocupa da mesa. */
export function pegada(f: Forma, de: number, ate: number): P2[] {
  if (f.tipo === "asa") return [de, ...f.z.filter((z) => z > de && z < ate), ate].flatMap((z) => { const s = secaoDaAsa(f, z); return [...s.ext, ...s.int]; });
  const n = Math.max(2, Math.ceil((ate - de) / 10));
  return Array.from({ length: n + 1 }, (_, i) => f.pele.secaoEm(de + ((ate - de) * i) / n)).flatMap((s) => [-1, 1].flatMap((a) => [-1, 1].map((b): P2 => [a * s.meiaLargura, s.centroY + b * s.meiaAltura])));
}
