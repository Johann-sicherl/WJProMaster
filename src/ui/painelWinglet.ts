// Caixa "Winglet" do painel da Asa (docs/funcional/aeronave.md, A11): escolha da forma por desenho, só os campos
// dela e a recusa do motor ao lado do campo. As contas são de src/aeronave/telaSuperficies.ts.

import { tirarPerfisSemUso } from "../aerofolios/asa";
import { faixaDaInclinacao, FORMAS, novoWinglet, recusaDoWinglet, usaCampo, usarPerfilNoWinglet } from "../aeronave/telaSuperficies";
import type { FormaWinglet, Winglet } from "../aeronave/tipos";
import type { FeatureAsa } from "../model";
import type { Caixa, Campo, ContextoFormulario } from "./formulario";
import { botao, paragrafo, type TelaDaAsa } from "./painelSuperficies";

type C = Campo<FeatureAsa>;

/** Silhueta vista de frente: a asa vem da esquerda até a ponta (x = 14). */
const DESENHOS: Record<FormaWinglet | "nenhum", string> = {
  nenhum: "M2 16H24",
  vertical: "M2 18H18Q21 18 21 15V3",
  inclinado: "M2 18H17Q20 18 22 16L29 5",
  curvo: "M2 18H12Q27 18 29 5",
  paraBaixo: "M2 7H17Q20 7 22 9L28 20",
  duplo: "M2 14H17Q20 14 21 12L25 2M20 14L27 22",
  placa: "M2 13H22M22 4V22",
  pontaEnflechada: "M2 16H18L30 13",
  pontaCurvada: "M2 16H18Q26 16 30 10",
  penas: "M2 16H17M17 16L27 3M17 16L30 9M17 16L30 17",
  anel: "M2 19H17C32 19 30 4 20 4C11 4 10 15 17 17",
};
const icone = (f: FormaWinglet | "nenhum") => `<svg viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${DESENHOS[f]}"/></svg>`;

const CAMPOS = ["altura", "inclinacao", "raio", "enflechamento", "cordaPonta", "torcao", "espessura", "baixo.altura", "baixo.inclinacao"] as const;

/** Tira o winglet e as ligações dos campos dele (senão a equação o recriaria pela metade). */
export function removerWinglet(f: FeatureAsa, ctx: ContextoFormulario) {
  for (const c of CAMPOS) ctx.definirEquacao(`winglet.${c}`, null);
  delete f.winglet;
  tirarPerfisSemUso(f);
  ctx.aoMudar(true);
}

function formas(f: FeatureAsa, ctx: ContextoFormulario, t: TelaDaAsa): HTMLElement {
  const box = document.createElement("div");
  box.className = "asa-formas";
  const escolha = (forma: FormaWinglet | "nenhum", rot: string) => {
    const marcada = (f.winglet?.forma ?? "nenhum") === forma;
    const b = botao("", forma === "nenhum" ? "Sem winglet" : `Winglet ${rot.toLowerCase()}`, () => {
      if (marcada) return;
      if (forma === "nenhum") return removerWinglet(f, ctx);
      f.winglet = novoWinglet(f, forma, f.winglet, t.calculada, t.guiada);
      tirarPerfisSemUso(f);
      ctx.aoMudar(true);
    });
    b.innerHTML = `${icone(forma)}<span>${rot}</span>`;
    b.setAttribute("aria-pressed", String(marcada));
    b.dataset.forma = forma;
    box.append(b);
  };
  escolha("nenhum", "Nenhum");
  for (const [forma, rot] of FORMAS) escolha(forma, rot);
  return box;
}

function perfil(f: FeatureAsa, w: Winglet, ctx: ContextoFormulario): HTMLElement {
  const box = document.createElement("div");
  box.className = "campo asa-perfil";
  const rot = document.createElement("span");
  rot.className = "campo-rotulo";
  rot.textContent = "Perfil da ponta do winglet";
  const nome = f.perfis.find((p) => p.id === w.perfil)?.nome ?? "(escolha)";
  box.append(rot, botao(nome, "Trocar o perfil do winglet", () => void (async () => {
    const { abrirSeletorPerfis } = await import("./seletorPerfis");
    const naca = /^NACA (\d{4,5})$/.exec(nome)?.[1];
    const p = await abrirSeletorPerfis({ cordaEstacaoMm: w.cordaPonta, ...(naca && { selecionado: `naca:${naca}` }) });
    if (!p || !f.winglet) return;
    usarPerfilNoWinglet(f, p);
    ctx.aoMudar(true);
  })()));
  return box;
}

/** Em qual campo a mensagem do motor mora. */
export function campoDaRecusa(t: string): string {
  if (/raio/.test(t)) return "raio";
  if (/altura|meio da asa|volta e encosta|placa de/.test(t)) return "altura";
  if (/corda/.test(t)) return "cordaPonta";
  if (/torção/.test(t)) return "torcao";
  if (/enflechamento/.test(t)) return "enflechamento";
  if (/inclinação/.test(t)) return "inclinacao";
  if (/perfil|fuga/.test(t)) return "perfil";
  return "geral";
}

/** Recusa ao lado do campo (ou no alto, se ele não aparece nesta forma); chamada a cada tecla. */
export function preencherRecusaDoWinglet(painel: HTMLElement, f: FeatureAsa, t: TelaDaAsa) {
  const lugares = [...painel.querySelectorAll<HTMLElement>("[data-winglet]")];
  if (!lugares.length) return;
  for (const e of lugares) e.replaceChildren();
  const w = f.winglet;
  if (!w) return;
  const motivo = recusaDoWinglet(f, w, t.guiada, t.calculada);
  const geral = lugares.find((e) => e.dataset.winglet === "geral")!;
  if (motivo === null) {
    if (t.guiada) geral.append(paragrafo("Asa guiada por curvas: a conferência sai na reconstrução.", "dica"));
    return;
  }
  const alvo = lugares.find((e) => e.dataset.winglet === campoDaRecusa(motivo)) ?? geral;
  alvo.append(paragrafo(`A asa fica sem o winglet: ${motivo.replace(/\.$/, "")}.`, "prop-erro"));
}

const vaga = (campo: string): C => ({ t: "elemento", criar: () => {
  const e = document.createElement("div");
  e.dataset.winglet = campo;
  return e;
} });

export function caixaDoWinglet(f: FeatureAsa, t: TelaDaAsa): Caixa<FeatureAsa> {
  const w = f.winglet;
  const campos: (C | false)[] = [{ t: "elemento", criar: (x, ctx) => formas(x, ctx, t) }];
  if (w) {
    const tem = (c: keyof Winglet) => usaCampo(w.forma, c);
    const num = (c: string, rot: string, un: string, min?: number, max?: number, passo = 5): C => ({ t: "num", rot, cam: `winglet.${c}`, un, min, max, passo });
    const [imin, imax] = faixaDaInclinacao(w.forma);
    campos.push(
      { t: "elemento", criar: () => {
        const d = document.createElement("div");
        d.className = "asa-desenho";
        return d;
      } },
      f.ponta !== "reta" && { t: "elemento", criar: (x, ctx) => {
        const b = botao("Usar ponta reta na asa", "O winglet se apoia na ponta reta", () => {
          x.ponta = "reta";
          ctx.aoMudar(true);
        });
        b.className = "largo asa-largo";
        return b;
      } },
      vaga("geral"),
      tem("altura") && num("altura", w.forma === "placa" ? "Altura da placa" : "Altura (ao longo da lâmina)", "mm", 0.1),
      tem("altura") && vaga("altura"),
      tem("espessura") && num("espessura", "Espessura da chapa", "mm", 0.1, undefined, 0.5),
      tem("inclinacao") && num("inclinacao", w.forma === "paraBaixo" ? "Inclinação para baixo" : w.forma === "penas" ? "Inclinação da primeira pena" : "Inclinação (90 = em pé; negativo = para baixo)", "°", imin, imax),
      tem("inclinacao") && vaga("inclinacao"),
      tem("raio") && num("raio", "Raio da curva", "mm", 0, undefined, 1),
      tem("raio") && vaga("raio"),
      tem("enflechamento") && num("enflechamento", "Enflechamento no ¼ da corda", "°", -75, 75),
      tem("enflechamento") && vaga("enflechamento"),
      tem("cordaPonta") && num("cordaPonta", "Corda na ponta", "mm", 0.1),
      tem("cordaPonta") && vaga("cordaPonta"),
      tem("torcao") && num("torcao", "Torção (positivo = nariz para cima)", "°", -45, 45, 0.5),
      tem("torcao") && vaga("torcao"),
      tem("baixo") && w.forma === "duplo" && num("baixo.altura", "Lâmina de baixo: altura", "mm", 0.1),
      tem("baixo") && w.forma === "duplo" && num("baixo.inclinacao", "Lâmina de baixo: inclinação para baixo", "°", 0, 90),
      tem("baixo") && w.forma === "penas" && num("baixo.inclinacao", "Inclinação da última pena", "°", -90, 120),
      tem("perfil") && { t: "elemento", criar: (x, ctx) => perfil(x, x.winglet!, ctx) },
      tem("perfil") && vaga("perfil"),
    );
  }
  return { titulo: "Winglet", campos: campos.filter((x): x is C => !!x) };
}
