// Painel do Corpo aerodinâmico (docs/funcional/aerofolios.md §7.2): os campos editam `ParamCorpo`, e o main refaz com eles
// o esboço, a Revolução e o furo. Só existe durante a criação; depois do ✓ cada recurso se edita no lugar dele.
import { diametroCorpo, perfilDoCorpo, proporcaoCorpo, recuoDoFuro, type ParamCorpo } from "../aerofolios/corpo";
import type { Esquema } from "./formulario";

const mm = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export function esquemaCorpo(acoes: { trocarPerfil: () => void; abrirNoWJFlow: () => void }, erro: string | null): Esquema<ParamCorpo> {
  return {
    titulo: "Corpo aerodinâmico",
    caixas: [
      { titulo: "Perfil (só simétricos)", campos: [
        { t: "info", texto: (p) => perfilDoCorpo(p).nome },
        { t: "botao", rot: "Trocar perfil…", acao: acoes.trocarPerfil },
      ] },
      { titulo: "Dimensões", campos: [
        { t: "num", rot: "Comprimento", cam: "comprimento", un: "mm", min: 0.1 },
        { t: "check", rot: "Diâmetro na proporção do perfil", cam: "travado" },
        { t: "info", vis: (p) => p.travado, texto: (p) => `Diâmetro máximo: ${mm(diametroCorpo(p))} mm (${mm(100 * proporcaoCorpo(p.perfil))} % do comprimento)` },
        { t: "num", rot: "Diâmetro máximo", cam: "diametro", un: "mm", min: 0.1, vis: (p) => !p.travado },
        { t: "num", rot: "Ângulo", cam: "angulo", un: "°", min: 0.1, max: 360 },
      ] },
      { titulo: "Furo traseiro", opcional: "furo.ativo", campos: [
        { t: "num", rot: "Diâmetro", cam: "furo.diametro", un: "mm", min: 0.1 },
        { t: "num", rot: "Profundidade", cam: "furo.profundidade", un: "mm", min: 0.1 },
        { t: "info", texto: (p) => (erro ? "Profundidade medida a partir da boca do furo."
          : `Profundidade medida a partir da boca. A ponta mais fina que o furo sai: o corpo termina ${mm(recuoDoFuro(p))} mm antes da cauda do perfil.`) },
      ] },
      { titulo: "Escoamento", campos: [
        { t: "info", texto: () => "As polares do perfil valem para seção de asa, não para este corpo. Para ver o ar em volta dele, use o WJFlow." },
        { t: "botao", rot: "Abrir no WJFlow", acao: acoes.abrirNoWJFlow },
      ] },
    ],
  };
}
