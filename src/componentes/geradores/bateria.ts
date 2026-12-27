// Gerador da bateria (docs/global/componentes-aeromodelo.md §2.2): caixa (LiPo) ou feixe de células cilíndricas. Medidas do conjunto, sem os cabos.
import { numero, semAcento } from "../base";
import { CAMPOS, faltaPara, valoresDe } from "../campos";
import type { Gerador, P2, PecaDaReceita } from "../receita";
import type { V3 } from "../tipos";

/** Espaço para os cabos saírem e curvarem (mm). [escolha] */
const CABO_LIVRE = 20;
const COTO = 8;

/** Contorno do feixe com capa: `nu` × `nv` células, encostado exatamente em U × V, com um vale raso entre células vizinhas. */
function feixe(U: number, V: number, nu: number, nv: number): P2[] {
  const du = U / nu, dv = V / nv, fino = nu + nv - 2 <= 8, cheio = nu + nv - 2 <= 28, um: P2[] = [];
  // um quarto (u, v ≥ 0) espelhado sairia mais curto, mas com número ímpar de células o meio repete: percorre os quatro lados
  const lado = (n: number, d: number, meio: number, prof: number): P2[] => // do primeiro ao último pico, [ao longo, para fora]
    Array.from({ length: n }, (_, i): P2[] => {
      const p = (i - (n - 1) / 2) * d, pico: P2 = [p, meio];
      if (i === n - 1 || !cheio) return [pico];
      const q = 0.067 * prof;
      return fino ? [pico, [p + d / 4, meio - q], [p + d / 2, meio - 0.15 * prof], [p + (3 * d) / 4, meio - q]] : [pico, [p + d / 2, meio - 0.15 * prof]];
    }).flat();
  const canto = (su: number, sv: number, de: number): P2[] => [1, 2, 3].map((i) => {
    const a = ((de + i / 4) * Math.PI) / 2;
    return [su * (U / 2 - du / 2) + (du / 2) * Math.cos(a), sv * (V / 2 - dv / 2) + (dv / 2) * Math.sin(a)];
  });
  const horizontal = lado(nu, du, V / 2, dv), vertical = lado(nv, dv, U / 2, du);
  um.push(...vertical.map(([s, f]): P2 => [f, s]), ...canto(1, 1, 0), ...horizontal.map(([s, f]): P2 => [-s, f]), ...canto(-1, 1, 1),
    ...vertical.map(([s, f]): P2 => [-f, -s]), ...canto(-1, -1, 2), ...horizontal.map(([s, f]): P2 => [s, -f]), ...canto(1, -1, 3));
  return um;
}

/** Arranjo que melhor cabe em C × L × A: células redondas, com comprimento perto de 3 diâmetros. `total` indefinido = qualquer número. */
function arranjo(C: number, L: number, A: number, total?: number) {
  let melhor = { eixo: "x" as "x" | "z", nu: 1, nv: 1 }, nota = Infinity;
  for (const eixo of ["x", "z"] as const) for (let nv = 1; nv <= 6; nv++) for (let nu = 1; nu <= 24; nu++) for (let nl = 1; nl <= 6; nl++) {
    if (total !== undefined && nu * nv * nl !== total) continue;
    const du = (eixo === "x" ? L : C) / nu, dv = A / nv, c = (eixo === "x" ? C : L) / nl;
    const x = Math.abs(Math.log(du / dv)) + 0.5 * Math.abs(Math.log(c / Math.min(du, dv) / 3)) + 1e-6 * nl;
    if (x < nota) { nota = x; melhor = { eixo, nu, nv }; }
  }
  return melhor;
}

export const gerarBateria: Gerador = (r) => {
  const falta = faltaPara(r, "forma");
  if (falta.length) return { falta };
  const n = (k: string) => numero(r, k), C = n("comprimento")!, L = n("largura")!, A = n("altura")!, S = n("celulas");
  const rotulo = (k: string) => CAMPOS.bateria[k].rotulo, tipo = semAcento(String(valoresDe(r, "tipo")[0]?.v ?? ""));
  const ilustrativas: string[] = [], pecas: PecaDaReceita[] = [];
  if (r.forma === "cilindrica" || (r.forma !== "caixa" && /nimh|nicd|li-?ion/.test(tipo))) {
    if (S === undefined) ilustrativas.push(rotulo("celulas"));
    ilustrativas.push("Arranjo das células");
    const { eixo, nu, nv } = arranjo(C, L, A, S === undefined ? undefined : S * (n("celulasParalelo") ?? 1));
    const contorno = feixe(eixo === "x" ? A : C, eixo === "x" ? L : A, eixo === "x" ? nv : nu, eixo === "x" ? nu : nv);
    pecas.push({ nome: "feixe de células", cor: 0x2f5d8a, p: eixo === "x"
      ? { tipo: "extrusao", eixo, contorno: contorno.map(([y, z]): P2 => [y + A / 2, z]), de: -C / 2, ate: C / 2 }
      : { tipo: "extrusao", eixo, contorno: contorno.map(([x, y]): P2 => [x, y + A / 2]), de: -L / 2, ate: L / 2 } });
  } else {
    ilustrativas.push("Raio dos cantos");
    pecas.push({ nome: "corpo", cor: 0x2f5d8a, p: { tipo: "caixa", centro: [0, A / 2, 0], meia: [C / 2, A / 2, L / 2], raio: Math.min(3, 0.1 * Math.min(C, L)) } });
  }

  const awg = n("caboBitola"), cabe = Math.min(0.1 * L, 0.4 * A), raio = Math.min(cabe, awg === undefined ? 0.6 * cabe : 0.8 * 0.127 * 92 ** ((36 - awg) / 39));
  ilustrativas.push(awg === undefined ? rotulo("caboBitola") : "Diâmetro externo dos cabos", "Posição dos cabos");
  // entra no corpo além do vale entre as células
  const coto = Math.min(COTO, n("caboComprimento") ?? COTO), dentro = C / 2 - Math.min(C / 2, A / 4 + 1);
  if (coto > 0) {
    for (const [nome, cor, z] of [["cabo +", 0xb3261e, 0.3 * L], ["cabo −", 0x15171a, -0.3 * L]] as const)
      pecas.push({ nome, cor, ilustrativa: true, p: { tipo: "cilindro", de: [dentro, A / 2, z], ate: [C / 2 + coto, A / 2, z], raio } });
    if (valoresDe(r, "conectorBalanco").length || (S !== undefined && S >= 2 && /^li/.test(tipo)))
      pecas.push({ nome: "cabo de balanceamento", cor: 0xe6e6e2, ilustrativa: true, p: { tipo: "caixa", centro: [(dentro + C / 2 + coto) / 2, A / 2, 0], meia: [(C / 2 + coto - dentro) / 2, Math.min(0.6, 0.2 * A), Math.min(0.17 * L, 0.65 * ((S ?? 3) + 1))] } });
  }
  const centroDeMassa: V3 = [0, A / 2, 0];
  return {
    pecas, centroDeMassa,
    apoio: {
      blocos: [
        { centro: [0, A / 2, 0], meia: [C / 2, A / 2, L / 2], que: "corpo" },
        { centro: [C / 2 + CABO_LIVRE / 2, A / 2, 0], meia: [CABO_LIVRE / 2, A / 2, L / 2], que: "folga" },
      ],
      furos: r.furos?.v ?? [],
      assento: { ponto: [0, 0, 0], normal: [0, 1, 0] },
      acesso: { direcao: [0, 1, 0], curso: A },
      saidas: [{ que: "fio", ponto: [C / 2, A / 2, 0], direcao: [1, 0, 0], largura: 0.6 * L + 2 * raio, altura: 2 * raio }],
      cargas: [{ que: "peso", direcao: [0, -1, 0], ponto: centroDeMassa }],
      ilustrativas, podeFicarFora: false,
    },
  };
};
