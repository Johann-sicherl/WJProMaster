// Painel da Carenagem (docs/funcional/aeronave.md §6): asa, fuselagem e tamanho. Mesmo formato do painel da Fuselagem:
// um `Esquema` para `renderizarFormulario`, que edita a própria carenagem e avisa pelo `ctx.aoMudar`. O módulo não
// conhece o app nem o kernel; quem liga (A8b) faz assim, e redesenha com o mesmo par depois de cada reconstrução:
//
//   renderizarFormulario(painel, c, esquemaCarenagem(c, {
//     partes: partesDe(c.aeronave, doc.features),
//     avisos: avisos.filter((a) => a.id === c.id).map((a) => a.mensagem),
//     usado: resultado.carenagens?.[c.id],
//   }), ctx);

import { asasDe, fuselagensDe, impedimentos, opcoesDeParte, semPrefixo, textoUsado, type Impedimento } from "../aeronave/painelCarenagem";
import type { FeatureCarenagem } from "../aeronave/tipos";
import type { Feature } from "../model";
import type { Campo, Esquema } from "./formulario";
import "./painelCarenagem.css";

export interface OpcoesCarenagem {
  /** as partes do grupo da carenagem, na ordem da árvore (só asas e fuselagens são lidas) */
  partes: Feature[];
  /** avisos da reconstrução para esta carenagem */
  avisos?: string[];
  /** raio e cauda que a reconstrução usou (`carenagens[id]`) */
  usado?: { raio: number; cauda: number };
}

type F = FeatureCarenagem;
type C = Campo<F>;

function alerta(texto: string): C {
  return { t: "elemento", criar: () => {
    const p = document.createElement("p");
    p.className = "prop-aviso car-aviso";
    p.textContent = `⚠ ${texto}`;
    return p;
  } };
}

export function esquemaCarenagem(forma: F, opcoes: OpcoesCarenagem): Esquema<F> {
  const falta = impedimentos(forma, opcoes.partes);
  const de = (campo: Impedimento["campo"]) => falta.filter((i) => i.campo === campo).map((i) => alerta(i.texto));
  // com impedimento à vista, o motor repetiria o mesmo motivo em outras palavras
  const avisos = falta.length ? [] : [...new Set(opcoes.avisos ?? [])];
  const num = (rot: string, cam: string): C => ({ t: "num", rot, cam, un: "mm", min: 0, passo: 1, vis: (f) => !f.automatica });
  return { titulo: "Carenagem", caixas: [
    { titulo: "Encontro", campos: [
      { t: "info", texto: () => "Suaviza o encontro da asa com a fuselagem." },
      { t: "sel", rot: "Asa ou cauda", cam: "asa", opcoes: (f) => opcoesDeParte(asasDe(opcoes.partes), f.asa, "asa") },
      ...de("asa"),
      { t: "sel", rot: "Fuselagem", cam: "fuselagem", opcoes: (f) => opcoesDeParte(fuselagensDe(opcoes.partes), f.fuselagem, "fuselagem") },
      ...de("fuselagem"),
    ] },
    { titulo: "Tamanho", campos: [
      { t: "check", rot: "Tamanho automático", cam: "automatica" },
      { t: "info", vis: (f) => f.automatica, texto: () => (falta.length ? "Raio e cauda saem da corda da asa." : textoUsado(opcoes.usado)) },
      num("Raio", "raio"),
      ...de("raio"),
      num("Cauda (atrás do bordo de fuga)", "cauda"),
    ] },
    ...(avisos.length ? [{ titulo: "Avisos", campos: avisos.map((a) => alerta(semPrefixo(a))) }] : []),
  ] };
}
