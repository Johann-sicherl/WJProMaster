// Categoria → gerador, num lugar só. Categoria sem gerador (2ª leva ou de uma versão mais nova) não tem desenho.
import { PARADO, type Lugar } from "../lugar";
import { ErroReceita } from "../malha";
import { ehReceita, type Gerador, type Receita } from "../receita";
import type { Categoria, Registro } from "../tipos";
import { gerarBateria } from "./bateria";
import { gerarBraco } from "./braco";
import { gerarEsc } from "./esc";
import { gerarHelice } from "./helice";
import { gerarHorn } from "./horn";
import { gerarMotorEletrico } from "./motorEletrico";
import { gerarReceptor } from "./receptor";
import { gerarServo } from "./servo";

export const GERADORES: Partial<Record<Categoria, Gerador>> = {
  servo: gerarServo, motorEletrico: gerarMotorEletrico, esc: gerarEsc, bateria: gerarBateria,
  receptor: gerarReceptor, helice: gerarHelice, braco: gerarBraco, horn: gerarHorn,
};

/** A receita da ficha ou o que falta, em texto para a tela. Medida que se contradiz vira `falta`; nunca lança por causa da ficha. */
export function receitaDa(ficha: Registro | undefined): Receita | { falta: string[] } {
  if (!ficha) return { falta: ["a ficha não está no arquivo"] };
  const gerar = Object.hasOwn(GERADORES, ficha.categoria) ? GERADORES[ficha.categoria] : undefined;
  if (!gerar) return { falta: ["esta categoria ainda não tem desenho"] };
  try {
    return gerar(ficha);
  } catch (e) {
    if (e instanceof ErroReceita) return { falta: [e.message] };
    throw e;
  }
}

/** Onde se apoia o que é montado neste componente, no sistema dele. */
export function encaixeDa(ficha: Registro | undefined): Lugar {
  const r = receitaDa(ficha);
  return (ehReceita(r) && r.encaixe) || PARADO;
}
