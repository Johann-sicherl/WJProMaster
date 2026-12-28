// Berço de servo na fuselagem (docs/global/componentes-aeromodelo.md §5.2 e §5.10): moldura em volta do corpo, montantes sob
// as abas, canal do fio e furos. O servo de forma "asa", que assenta na lateral, ganha laje e dois montantes em pé.

import { escalar, girar } from "../../../componentes/lugar";
import type { V3 } from "../../../componentes/tipos";
import type { M, OficinaMalha } from "../malha";
import { ErroEstrutura } from "../regras";
import { acabar, daCaixa, fazerPernas, furosDoPlano, PASSA, quadroDo, type Fuselagem, type MalhaDoAmparo } from "./pernas";
import { REGRAS_AMPARO } from "./regras";
import type { PlanoDoAmparo } from "./tipos";

/** Canal do fio (mm): fundura, e larguras em que ele ainda serve. */
const CANAL = { fundo: 2, minimo: 4 };

const menos = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function malhaDoBercoDeServo(k: OficinaMalha, F: Fuselagem, a: PlanoDoAmparo): MalhaDoAmparo {
  if (a.tipo !== "bercoServo") throw new ErroEstrutura("Este amparo não é um berço de servo.");
  const fixos = a.furos.filter((f) => f.uso === "fixacao");
  if (!fixos.length) throw new ErroEstrutura("O berço não tem furos de fixação.");
  return k.escopo((g) => {
    const q = quadroDo(k, a), avisos: string[] = [], [fn] = [q.limites(a.base, q.n)], partes: M[] = [g(daCaixa(k, a.base))], tirar = furosDoPlano(k, a).map((m) => g(m));
    const deitado = Math.abs(escalar(fixos[0].direcao, q.n)) < 0.5, bom = 2 * a.parede;
    // o furo de rasgo aberto fica na ponta da aba: ali a base não chega a cobri-lo
    const emVolta = (f: (typeof fixos)[number]) => {
      const r = f.diametro / 2, d = menos(f.ponto, q.origem);
      return Math.min(...[q.u, q.v].filter((e) => Math.abs(escalar(e, f.direcao)) < 0.5).map((e) => { const [x, y] = q.limites(a.base, e), s = escalar(d, e); return Math.min(s - x, y - s) - r; }));
    };
    if (deitado) {
      // `h`: da aba para o fundo do servo; `t`: de um montante ao outro
      const h = fixos[0].direcao, t = [q.u, q.v].find((e) => Math.abs(escalar(e, h)) < 0.5)!, corpo = a.vaos[0], topo = q.limites(corpo, q.n)[1] - a.folga, lt = q.limites(a.base, t), ct = q.limites(corpo, t);
      const y = escalar(menos(fixos[0].ponto, q.origem), h);
      for (const [x0, x1] of [[lt[0], ct[0]], [ct[1], lt[1]]]) if (x1 - x0 > a.parede / 2) partes.push(g(q.prisma([[fn[0], x0], [topo, x0], [topo, x1], [fn[0], x1]], q.n, t, h, y, y + REGRAS_AMPARO.montante)));
    }
    for (const f of fixos) if (emVolta(f) < bom - 1e-6) partes.push(g(k.cilindro(f.ponto, [0, 1, 2].map((i) => f.ponto[i] + f.direcao[i] * (deitado ? REGRAS_AMPARO.montante : 2 * a.base.meia[0])) as V3, f.diametro / 2 + bom)));

    const fio = a.passagens.find((p) => p.que === "fio" && Math.abs(escalar(p.direcao, q.n)) < 0.5);
    if (fio) {
      const d = fio.direcao, l = girar(a.lugar, [0, 0, 1]), onde = menos(fio.ponto, q.origem);
      if (deitado) {
        // o fio sai de lado: só atrapalha se cair no montante, e então abre por cima, por onde o servo sai
        const [h, x, n] = [escalar(onde, fixos[0].direcao), escalar(onde, d), escalar(onde, q.n)], y = escalar(menos(fixos[0].ponto, q.origem), fixos[0].direcao), m = fio.altura / 2 + a.folga;
        if (h - m < y + REGRAS_AMPARO.montante && h + m > y) tirar.push(g(q.prisma([[x - PASSA, n - fio.largura / 2 - a.folga], [x + 40, n - fio.largura / 2 - a.folga], [x + 40, n + 100], [x - PASSA, n + 100]], d, q.n, fixos[0].direcao, h - m, h + m)));
      } else {
        // ao lado do corpo, para o fio passar enquanto o servo desce; longe dos furos e das beiradas
        const face = q.limites(a.vaos[0], d)[1], fundo = face + Math.max(CANAL.fundo, fio.altura), centro = escalar(onde, l), [l0, l1] = q.limites(a.base, l), fora = q.limites(a.base, d)[1];
        const cabe = (z0: number, z1: number) => z0 >= l0 + a.parede - 1e-9 && z1 <= l1 - a.parede + 1e-9 && fora - fundo >= a.parede - 1e-9 && fixos.every((f) => {
          const c = menos(f.ponto, q.origem), x = escalar(c, d), z = escalar(c, l);
          return Math.hypot(Math.max(0, face - x, x - fundo), Math.max(0, z0 - z, z - z1)) - f.diametro / 2 >= a.parede - 1e-9;
        });
        let canal: [number, number] | null = null;
        for (let w = Math.max(CANAL.minimo, fio.largura); !canal && w >= CANAL.minimo - 1e-9; w = w > CANAL.minimo ? Math.max(CANAL.minimo, w - 0.5) : 0)
          for (let s = 0; !canal && s <= l1 - l0; s += 0.5) for (const z of [centro + s, centro - s]) if (cabe(z - w / 2, z + w / 2)) { canal = [z - w / 2, z + w / 2]; break; }
        if (canal) tirar.push(g(q.prisma([[fn[0] - PASSA, face - PASSA], [fn[1] + PASSA, face - PASSA], [fn[1] + PASSA, fundo], [fn[0] - PASSA, fundo]], q.n, d, l, canal[0], canal[1])));
        else avisos.push("Não coube o canal do fio ao lado do corpo do servo: os furos estão perto demais. Passe o fio antes de encaixar o servo.");
      }
    }
    const pernas = fazerPernas(k, g, F, a, q, 0, fn);
    return acabar(k, F, a, partes, tirar, pernas, avisos);
  });
}
