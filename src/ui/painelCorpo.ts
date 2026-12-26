// Painel do Corpo aerodinâmico (docs/funcional/aerofolios.md §7.2): os campos editam `ParamCorpo`, e o main refaz com eles
// o esboço e a Revolução (com o furo) ou a Extrusão. Só existe durante a criação; depois do ✓ cada recurso se edita no lugar dele.
import { alturaCorpo, diametroCorpo, perfilDoCorpo, proporcaoCorpo, recuoDoFuro, type ParamCorpo } from "../aerofolios/corpo";
import type { Esquema } from "./formulario";

const mm = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const rev = (p: ParamCorpo) => p.forma === "revolucao";
const ext = (p: ParamCorpo) => p.forma === "extrusao";

export function esquemaCorpo(p: ParamCorpo, acoes: { trocarPerfil: () => void; abrirNoWJFlow: () => void }, erro: string | null): Esquema<ParamCorpo> {
  return {
    titulo: "Corpo aerodinâmico",
    caixas: [
      { titulo: "Forma", campos: [
        { t: "sel", rot: "Forma", cam: "forma", opcoes: [["revolucao", "Revolução (só perfis simétricos)"], ["extrusao", "Extrusão plano médio (qualquer perfil)"]] },
      ] },
      { titulo: rev(p) ? "Perfil (só simétricos)" : "Perfil", campos: [
        { t: "info", texto: (p) => (erro ? p.perfil.nome : perfilDoCorpo(p).nome) },
        { t: "botao", rot: "Trocar perfil…", acao: acoes.trocarPerfil },
      ] },
      { titulo: "Dimensões", campos: [
        { t: "num", rot: "Comprimento", cam: "comprimento", un: "mm", min: 0.1 },
        { t: "check", rot: "Diâmetro na proporção do perfil", cam: "travado", vis: rev },
        { t: "check", rot: "Altura na proporção do perfil", cam: "travado", vis: ext },
        { t: "info", vis: (p) => rev(p) && p.travado, texto: (p) => `Diâmetro máximo: ${mm(diametroCorpo(p))} mm (${mm(100 * proporcaoCorpo(p.perfil))} % do comprimento)` },
        { t: "num", rot: "Diâmetro máximo", cam: "diametro", un: "mm", min: 0.1, vis: (p) => rev(p) && !p.travado },
        { t: "info", vis: (p) => ext(p) && p.travado, texto: (p) => `Altura: ${mm(alturaCorpo(p))} mm (${mm((100 * alturaCorpo(p)) / p.comprimento)} % do comprimento)` },
        { t: "num", rot: "Altura", cam: "altura", un: "mm", min: 0.1, vis: (p) => ext(p) && !p.travado },
        { t: "num", rot: "Largura", cam: "largura", un: "mm", min: 0.1, vis: ext },
        { t: "info", vis: ext, texto: () => "Largura total: metade para cada lado do plano do perfil." },
        { t: "num", rot: "Bordo de fuga (0 = original)", cam: "fuga", un: "mm", min: 0, passo: 0.1, vis: ext },
        { t: "num", rot: "Ângulo", cam: "angulo", un: "°", min: 0.1, max: 360, vis: rev },
      ] },
      { titulo: "Furo traseiro", opcional: "furo.ativo", vis: rev, campos: [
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
