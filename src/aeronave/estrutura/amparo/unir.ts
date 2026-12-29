// Amparos unidos à fuselagem inteira, antes de cortar em partes (docs/global/componentes-aeromodelo.md §5.3 e §5.11).
//
//   inteira → abre o lugar do motor e o caminho da placa → une batentes, bandejas e berços → subtrai os componentes
//
// Os vãos saem depois de tudo unido, senão o amparo de um encheria o lugar do outro. A inteira não muda e continua de
// quem chamou; o que volta também é de quem chamou.

import { juntaNaFuselagem } from "../fuselagem";
import type { M, OficinaMalha } from "../malha";
import type { GeralEstrutura, PlanoDaParte } from "../plano";
import { mm } from "../regras";
import type { EstruturaDaParte } from "../tipos";
import { malhasDasBandejasEBercos } from "./bandejas";
import { comBatente, malhasDosMotores, type ParedeDeFogo } from "./motor";
import { NOMES_DA_JUNTA, type OndeBate } from "./junta";
import { planejarAmparos, saidaDaJunta } from "./plano";
import { LONGE_DO_AMPARO } from "./regras";
import type { AjusteAmparo, ComponenteAmparado, FalhaDoAmparo, PlanoDoAmparo } from "./tipos";

/** mm³ em comum a partir dos quais dois corpos se atrapalham; e o pedaço solto que é só apara */
const TOCA = 1, APARA = 50;
/** mm³: o caminho da junta da asa e as peças dela não aceitam nem a sobra que `TOCA` perdoa */
const TOCA_NA_JUNTA = 0.01;

export interface FuselagemAmparada {
  /** null = nenhum amparo saiu: vale a inteira */
  corpo: M | null;
  /** com os cortes e as partes refeitos longe dos amparos */
  plano: PlanoDaParte;
  /** impressas à parte e coladas no batente */
  placas: Pick<ParedeDeFogo, "componente" | "lado" | "nome" | "placa" | "deitar" | "mesa">[];
  /** os que entraram, com os avisos do plano e da malha */
  prontos: PlanoDoAmparo[];
  falhas: FalhaDoAmparo[];
  avisos: string[];
}

/** Tira unidades da lista, e os ajustes que só valiam para elas (senão o plano avisaria que ficaram sem dono). */
export function semEles(componentes: readonly ComponenteAmparado[], ajustes: readonly AjusteAmparo[], fora: readonly Pick<ComponenteAmparado, "componente" | "lado">[]): [ComponenteAmparado[], AjusteAmparo[]] {
  const ficam = componentes.filter((c) => !fora.some((x) => x.componente === c.componente && x.lado === c.lado));
  return [ficam, ajustes.filter((a) => ficam.some((c) => c.componente === a.componente) || !fora.some((x) => x.componente === a.componente))];
}

export function unirAmparos(k: OficinaMalha, g: GeralEstrutura, linha: EstruturaDaParte, plano: PlanoDaParte, inteira: M, componentes: readonly ComponenteAmparado[], ajustes: readonly AjusteAmparo[]): FuselagemAmparada {
  // Quadros e janelas da treliça saem dos cortes, e o amparo muda os cortes (§5.8). Enquanto a malha da treliça não
  // existe (E3b), recusa: refazer os itens aqui sem malha para conferir deixaria passar peça errada.
  if (plano.tipo !== "casca") return { corpo: null, plano, placas: [], prontos: [], avisos: [], falhas: componentes.map(({ componente, lado, nome }) => ({ componente, lado, nome, motivo: "Amparo só sai na fuselagem em casca com reforço: mude o tipo da estrutura desta parte." })) };

  const r = planejarAmparos(g, linha, plano, componentes, ajustes), novo: PlanoDaParte = { ...plano, cortes: r.cortes, partes: r.partes }, falhas = [...r.falhas], placas: M[] = [];
  const plano1 = (x: { componente: string; lado: string }) => r.amparos.find((a) => a.componente === x.componente && a.lado === x.lado)!;
  try {
    const feita = k.escopo((s): FuselagemAmparada => {
      const motores = malhasDosMotores(k, g, novo, r.amparos);
      for (const w of motores.paredes) { placas.push(w.placa); s(w.batente); s(w.abrir); }
      const outras = malhasDasBandejasEBercos(k, novo, r);
      for (const m of outras.malhas) { s(m.corpo); s(m.vazio); }
      falhas.push(...motores.falhas, ...outras.falhas);
      const tocam = (a: M, b: M) => k.interferencia(a, b) > TOCA;
      const falhar = ({ componente, lado, nome }: Omit<FalhaDoAmparo, "motivo">, motivo: string) => { falhas.push({ componente, lado, nome, motivo }); return false; };

      // A placa entra por trás, reta, até o lugar dela: nada desta parte impressa pode ficar no caminho.
      const noCaminho = (x: Omit<FalhaDoAmparo, "motivo">, w: ParedeDeFogo) => {
        const doComeco = (v: number) => mm(v - plano.forma.de), [frente, tras] = [plano1(x).faixa, plano1(w).faixa].sort((a, b) => a[0] - b[0]), de = frente[1] + LONGE_DO_AMPARO, ate = tras[0] - LONGE_DO_AMPARO;
        const entre = `entre ${doComeco(de)} e ${doComeco(ate)} do começo`, aMao = linha.cortes.length > 0;
        const saida = ate < de ? `Afaste-o do motor pelo menos ${mm(de - ate)}${aMao ? " e faça um corte à mão entre os dois" : ", para caber um corte entre os dois"}`
          : aMao ? `Faça um corte à mão ${entre}, para os dois ficarem em partes diferentes`
            : `O corte automático não achou lugar ${entre} que sirva para a impressora, as cavernas, a junta da asa e a placa: afaste um do outro ou faça ali um corte à mão (com um corte à mão, todos os outros também passam a ser à mão)`;
        return falhar(x, `Ele fecha o lugar do motor "${w.nome}" ou o caminho por onde a placa da parede de fogo entra por trás. ${saida}.`);
      };
      // O amparo é unido depois do furo da junta, e o lugar do componente sai por último: um taparia, o outro cortaria.
      const junta = novo.recebe && r.amparos.length ? juntaNaFuselagem(k, s, novo.recebe, plano.parede, inteira) : null;
      const naJunta = (x: Omit<FalhaDoAmparo, "motivo">, cheias: [string, M][], vazio: M, motor: boolean): boolean => {
        if (!junta) return false;
        const bate = (a: M, b: M) => k.interferencia(a, b) > TOCA_NA_JUNTA;
        let motivo = "";
        for (const [quem, m] of cheias) for (const onde of ["tubo", "parafuso"] as OndeBate[]) if (!motivo && bate(m, junta[onde as "tubo" | "parafuso"])) motivo = `${quem} cai ${NOMES_DA_JUNTA[onde]}.`;
        // o que sai do corpo no caminho não o tapa, mas o componente ficaria nele; a placa só passa por lá
        if (!motivo && !motor) for (const onde of ["tubo", "parafuso"] as const) if (!motivo && bate(vazio, junta[onde])) motivo = `O lugar do componente, com a folga, cai ${NOMES_DA_JUNTA[onde]}.`;
        for (const [onde, m] of [["luva", junta.luvas], ["reforco", junta.reforcos]] as const) if (!motivo && bate(vazio, m)) motivo = `${motor ? "O lugar do motor ou o caminho por onde a placa da parede de fogo entra por trás" : "O lugar do componente, com a folga,"} cai ${NOMES_DA_JUNTA[onde]}.`;
        if (!motivo) return false;
        const c = componentes.find((y) => y.componente === x.componente && y.lado === x.lado)!;
        falhar(x, motivo + saidaDaJunta(g, linha, plano, c, ajustes));
        return true;
      };
      const paredes: ParedeDeFogo[] = [];
      for (const w of motores.paredes) {
        if (naJunta(w, [["O batente da parede de fogo", w.batente], ["A placa da parede de fogo", w.placa]], w.abrir, true)) continue;
        const outra = paredes.find((v) => tocam(v.abrir, w.batente) || tocam(w.abrir, v.batente));
        if (outra) noCaminho(w, outra); else paredes.push(w);
      }
      const malhas = outras.malhas.filter((m) => {
        if (naJunta(m, [["O amparo", m.corpo]], m.vazio, false)) return false;
        const w = paredes.find((v) => tocam(m.corpo, v.abrir));
        if (w) return noCaminho(m, w);
        const v = paredes.find((x) => tocam(m.vazio, x.batente) || tocam(m.vazio, x.placa));
        return v ? falhar(m, `O componente atravessa a parede de fogo do motor "${v.nome}". Afaste um do outro.`) : true;
      });

      const avisosDe = new Map<PlanoDoAmparo, string[]>([...paredes, ...malhas].map((m) => [plano1(m), m.avisos]));
      const prontos = r.amparos.filter((a) => avisosDe.has(a)).map((a) => ({ ...a, avisos: [...new Set([...a.avisos, ...avisosDe.get(a)!])] }));
      let corpo: M | null = null;
      if (prontos.length) {
        let m = inteira;
        for (const w of paredes) m = s(comBatente(k, m, w));
        if (malhas.length) m = s(s(k.unir([m, ...malhas.map((x) => x.corpo)])).subtract(s(k.unir(malhas.map((x) => x.vazio)))));
        corpo = k.semRestos(m, APARA);
      }
      const ficam = paredes.map(({ componente, lado, nome, placa, deitar, mesa }) => ({ componente, lado, nome, placa, deitar, mesa }));
      for (const w of motores.paredes) if (!paredes.includes(w)) s(w.placa);
      return { corpo, plano: novo, placas: ficam, prontos, falhas, avisos: r.avisos };
    });
    const caiu = falhas.slice(r.falhas.length);
    if (!caiu.length) return feita;
    // quem caiu na malha ainda empurrou os cortes: refaz sem ele, como se nunca tivesse entrado
    for (const m of [feita.corpo, ...feita.placas.map((x) => x.placa)]) m?.delete();
    const outra = unirAmparos(k, g, linha, plano, inteira, ...semEles(componentes, ajustes, caiu));
    return { ...outra, falhas: [...outra.falhas, ...caiu] };
  } catch (x) {
    for (const m of placas) try { m.delete(); } catch { /* já liberada ou memória perdida */ }
    throw x;
  }
}
