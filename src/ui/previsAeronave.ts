// Bloco "Pré-dimensionamento" do painel da Aeronave (docs/funcional/aerofolios.md §9.2): os números do assistente lidos
// das partes como estão agora, o centro de massa pelas massas informadas e as marcas nas vistas. Nada refaz o
// assistente; a polar (quando o perfil ou a corda mudam) e a malha de vórtices rodam em Worker.

import "./assistenteAeronave.css";
import { analisar, perfilAsaPadrao, ROTULO_ASSISTENTE, type Analise, type MassaPontual, type NumerosAssistente } from "../aeronave/assistente";
import { chaveDaConferencia, conferenciaPronta, conferirEmWorker } from "../aeronave/conferenciaCliente";
import { cgDasMassas, lerDadosAssistente, type DadosAssistente } from "../aeronave/dadosAssistente";
import { asaPrincipal, type Parte, type ParteAsa } from "../aeronave/modelos";
import type { ParteDoGrupo } from "../aeronave/painel";
import type { FeatureAeronave } from "../aeronave/tipos";
import { MotorPolares } from "../aerofolios/polaresCliente";
import { listaHtml, tabelaDeNumeros } from "./assistenteAeronave";

/** Cl máximo pedido de novo por perfil e Reynolds. */
const polares = new Map<string, { cl: number } | { erro: string } | "andando">();
let motor: MotorPolares | null = null;
const blocos = new Set<{ el: HTMLElement; refazer: () => void }>();

/** Refaz os blocos na tela (depois de uma edição sem redesenho ou quando um Worker responde). */
export function atualizarPrevis() {
  for (const b of [...blocos]) {
    if (!b.el.isConnected) blocos.delete(b);
    else b.refazer();
  }
}
// o bloco é registrado antes de entrar na página; os Workers só respondem depois, quando ele já está nela

export function registrarAtualizacao(el: HTMLElement, refazer: () => void) {
  blocos.add({ el, refazer });
}

export interface PreviaDoGrupo {
  r: Analise;
  dados: DadosAssistente;
  /** o que falta chegar dos Workers */
  espera: string[];
  avisos: string[];
}

/** null = a aeronave não passou pelo assistente. Pede o que faltar aos Workers e chama `atualizarPrevis` quando chegar. */
export function previaDoGrupo(grupo: FeatureAeronave, todas: readonly ParteDoGrupo[]): PreviaDoGrupo | null {
  const dados = lerDadosAssistente(grupo.assistente);
  if (!dados) return null;
  const partes = todas.filter((p) => !p.suprimida && !grupo.suprimida && p.tipo !== "carenagem") as unknown as Parte[];
  const cg = cgDasMassas(dados.massas), espera: string[] = [], avisos: string[] = [];
  let condicao = dados.condicao;
  const previa = analisar(partes, condicao, cg);
  if (!previa.ok) return { r: previa, dados, espera, avisos };

  // o Cl máximo é do perfil e do Reynolds do dimensionamento: mudou muito, pede outra polar
  const asa = asaPrincipal(partes) as ParteAsa | undefined;
  const perfil = asa?.perfis.find((x) => x.id === asa.estacoes[0].perfil) ?? perfilAsaPadrao();
  const re = previa.numeros.reEstol;
  if (dados.polar.perfil && (perfil.nome !== dados.polar.perfil || Math.abs(re / dados.polar.re - 1) > 0.15)) {
    const chave = `${perfil.nome}|${Math.round(re / 2000)}`;
    const feita = polares.get(chave);
    if (!feita) {
      polares.set(chave, "andando");
      motor ??= new MotorPolares();
      motor.polar(perfil, { re, mach: previa.numeros.mach })
        .then((p) => polares.set(chave, p.resumo.clMax?.cl ? { cl: p.resumo.clMax.cl } : { erro: "a polar não tem Cl máximo" }))
        .catch((e) => polares.set(chave, { erro: (e as Error).message }))
        .finally(atualizarPrevis);
      espera.push("Calculando a polar do perfil novo…");
    } else if (feita === "andando") espera.push("Calculando a polar do perfil novo…");
    else if ("cl" in feita) condicao = { ...condicao, clMaxPerfil: feita.cl };
    else avisos.push(`Cl máximo do dimensionamento mantido: ${feita.erro}`);
  }

  const chave = chaveDaConferencia(partes, condicao), malha = conferenciaPronta(chave);
  if (!malha) {
    espera.push("Conferindo pela malha de vórtices…");
    void conferirEmWorker(partes, condicao).then(atualizarPrevis);
  } else if ("erro" in malha) avisos.push(`A malha de vórtices não deu o ponto neutro (${malha.erro}): a margem usa só a fórmula.`);
  const r = analisar(partes, condicao, cg, malha && !("erro" in malha) ? malha.hNeutro[1] : undefined);
  return { r, dados, espera, avisos };
}

const RESUMO: (keyof NumerosAssistente)[] = [
  "area", "envergadura", "alongamento", "cordaRaiz", "cordaPonta", "cargaAlar", "vEstol",
  "hNeutro", "hNeutroFormula", "hNeutroMalha", "xCg", "margem", "xCgMin", "xCgMax", "vh", "vv",
];

const lerNumero = (t: string) => Number(t.trim().replace(/\s/g, "").replace(",", ".").replace("−", "-"));

/** kg → o texto do campo em gramas. */
const emGramas = (kg: number) => String(Math.round(kg * 1e4) / 10).replace(".", ",");

export interface OpcoesPrevia {
  grupo: FeatureAeronave;
  partes(): ParteDoGrupo[];
  gravarMassas(massas: MassaPontual[]): void;
  /** massa e x do centro da Peça inteira; `null` = não deu */
  massaDaPeca?(): Promise<MassaPontual | null>;
}

export function blocoDaPrevia(o: OpcoesPrevia): HTMLElement {
  const box = document.createElement("div"), numeros = document.createElement("div"), massas = document.createElement("div");
  box.className = "aer-previs";
  // os <details> abertos continuam abertos quando os números são refeitos
  const abertos = new Set<string>();

  const refazer = () => {
    const p = previaDoGrupo(o.grupo, o.partes());
    if (!p) return void numeros.replaceChildren();
    const { r } = p;
    const detalhe = (id: string, titulo: string, html: string) => `<details data-d="${id}"${abertos.has(id) ? " open" : ""}><summary>${titulo}</summary>${html}</details>`;
    numeros.innerHTML = `<p class="as-rotulo">${ROTULO_ASSISTENTE}</p>${p.espera.map((t) => `<p class="pf-nota aer-espera">${t}</p>`).join("")}${
      r.ok
        ? `${r.cg === "recomendado" ? `<p class="pf-nota">Sem massas informadas: o centro de massa abaixo é onde ele deve ficar.</p>` : ""}
          ${tabelaDeNumeros(r.numeros, RESUMO)}
          ${listaHtml([...r.avisos, ...p.avisos], "pl-avisos")}
          ${detalhe("todos", "Todos os números", tabelaDeNumeros(r.numeros))}
          ${detalhe("hipoteses", "Hipóteses", listaHtml(r.hipoteses, "as-lista"))}`
        : `${listaHtml(Object.values(r.erros), "pl-avisos")}`
    }`;
    for (const d of numeros.querySelectorAll("details")) d.ontoggle = () => (d.open ? abertos.add(d.dataset.d!) : abertos.delete(d.dataset.d!));
  };

  // o painel não é redesenhado (quem passa de um campo ao outro não perde o que digita): só os números e as marcas
  const atuais = () => lerDadosAssistente(o.grupo.assistente)?.massas ?? [];
  const gravar = (novas: MassaPontual[], refazerLinhas: boolean) => {
    o.gravarMassas(novas);
    if (refazerLinhas) linhas();
    atualizarPrevis();
  };

  const linhas = () => {
    const lista = atuais();
    massas.innerHTML = `<span class="campo-rotulo">Massas (bateria, motor, estrutura…)</span>`;
    lista.forEach((m, i) => {
      const l = document.createElement("div");
      l.className = "aer-massa";
      l.innerHTML = `<label>Nome<input type="text" data-m="nome"/></label><label>Massa (g)<input type="text" inputmode="decimal" data-m="massa"/></label><label>x (mm)<input type="text" inputmode="decimal" data-m="x"/></label><button type="button" aria-label="Tirar esta massa" title="Tirar esta massa">✕</button>`;
      const [nome, massa, x] = l.querySelectorAll("input");
      nome.value = m.nome ?? "";
      massa.value = emGramas(m.massa);
      x.value = String(Math.round(m.x * 10) / 10).replace(".", ",");
      l.onchange = () => {
        const g = lerNumero(massa.value), mm = lerNumero(x.value);
        const erro = !(g >= 0) || !Number.isFinite(g) ? massa : !Number.isFinite(mm) || x.value.trim() === "" ? x : null;
        massa.setAttribute("aria-invalid", String(erro === massa));
        x.setAttribute("aria-invalid", String(erro === x));
        if (erro) return;
        const antes = atuais()[i];
        // massa digitada passa a ser informada por quem usa: o aviso de estimativa sai
        const estimada = antes.estimativa && massa.value === emGramas(antes.massa) ? antes.estimativa : undefined;
        if (!estimada) l.querySelector(".aer-estimativa")?.remove();
        gravar(atuais().map((v, k) => (k === i ? { nome: nome.value, massa: g / 1000, x: mm, ...(estimada ? { estimativa: estimada } : {}) } : v)), false);
      };
      if (m.estimativa) {
        const nota = document.createElement("p");
        nota.className = "pf-nota aer-estimativa";
        nota.textContent = m.estimativa;
        l.append(nota);
      }
      l.querySelector<HTMLButtonElement>(":scope > button")!.onclick = () => gravar(atuais().filter((_, k) => k !== i), true);
      massas.append(l);
    });
    const botoes = document.createElement("div");
    botoes.className = "asa-botoes aer-novos";
    const botao = (texto: string, fazer: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = texto;
      b.onclick = fazer;
      botoes.append(b);
      return b;
    };
    botao("+ Massa", () => gravar([...atuais(), { nome: "Massa", massa: 0.1, x: 0 }], true));
    if (o.massaDaPeca) {
      const b = botao("+ Massa da Peça", () => {
        b.disabled = true;
        void o.massaDaPeca!().then((m) => (m ? gravar([...atuais(), m], true) : (b.disabled = false)));
      });
      b.title = "Volume da peça vezes a densidade do material, como um só ponto";
    }
    massas.append(botoes);
  };

  box.append(numeros, massas);
  linhas();
  refazer();
  // ainda fora da página: entra no registro e é refeito quando um Worker responder
  registrarAtualizacao(box, refazer);
  return box;
}
