// Aeronave — pontos de partida e tipos de cauda (docs/funcional/aeronave.md §4.3 e §6, parte pura da A9).
// Devolve as partes (parâmetros de asa e fuselagem, com pose); sem DOM, sem geometria e sem ids: quem liga dá o
// `id` e o `aeronave` de cada parte. Tudo aqui só preenche valores: depois o usuário edita o que quiser.
//
// Cauda por volume de cauda: Vh = Sh·lh/(S·c) e Vv = Sv·lv/(S·b), com S, b e c (corda média aerodinâmica) da asa e
// o braço do 1/4 da corda média da asa ao da cauda. Faixas das notas "Basic Aircraft Design Rules" (MIT,
// Unified Engineering 16.01, para aeromodelos): Vh 0,30–0,60 e Vv 0,02–0,05. Usamos 0,50 e 0,035.
// Cauda em V: relação simplificada (Purser e Campbell, NACA TR 823, 1945): área total Sh + Sv e giro atan(√(Sv/Sh)).
// Braço, alongamento, afilamento, enflechamento da cauda e a fuselagem são escolhas nossas, sem fonte.

import { perfilNaca } from "../aerofolios/perfil";
import { usarPerfilNoWinglet } from "./telaSuperficies";
import { paramAsaPadrao, usarPerfil, valoresAsa } from "../aerofolios/asa";
import { tabelaDaPlanta, type TipoPlanta } from "../aerofolios/atalhosAsa";
import type { ParamAsa } from "../model";
import type { FeatureFuselagem, PapelAsa, Pose, SecaoFuselagem } from "./tipos";

export type ParteAsa = ParamAsa & { tipo: "asa"; nome: string };
export type ParteFuselagem = Omit<FeatureFuselagem, "id" | "suprimida" | "aeronave">;
export type Parte = ParteAsa | ParteFuselagem;

export const PONTOS_DE_PARTIDA = [
  ["convencional", "Convencional"],
  ["caudaT", "Cauda em T"],
  ["caudaV", "Cauda em V"],
  ["doisBooms", "Dois booms"],
  ["asaVoadora", "Asa voadora"],
  ["vazio", "Vazio"],
] as const;
export type PontoDePartida = (typeof PONTOS_DE_PARTIDA)[number][0];

export const TIPOS_CAUDA = [
  ["convencional", "Convencional"],
  ["t", "Em T"],
  ["v", "Em V"],
  ["vInvertido", "Em V invertido"],
  ["cruciforme", "Cruciforme"],
  ["h", "Em H"],
  ["sobreBooms", "Sobre booms"],
] as const;
export type TipoCauda = (typeof TIPOS_CAUDA)[number][0];

export interface MedidasModelo {
  /** mm, de ponta a ponta da asa */
  envergadura?: number;
  /** mm; sem elas, 20 % e 12 % da envergadura (a proporção da Asa de fábrica) */
  cordaRaiz?: number;
  cordaPonta?: number;
  /** volumes de cauda; sem eles, `VOLUME_CAUDA` */
  volume?: Volumes;
}

export interface Volumes {
  vh: number;
  vv: number;
}

export const VOLUME_CAUDA = { vh: 0.5, vv: 0.035, faixaVh: [0.3, 0.6], faixaVv: [0.02, 0.05] } as const;

/** Escolhas nossas (sem fonte). */
export const CAUDA = {
  /** braço em cordas médias da asa */
  braco: 3,
  alongamentoH: 4,
  afilamentoH: 0.7,
  alongamentoV: 1.5,
  afilamentoV: 0.6,
  enflechamentoV: 30,
  /** meia distância entre os booms, em envergaduras da asa */
  booms: 0.2,
  /** pontos de partida convencional e em V: ponta da fuselagem além da fuga da raiz do estabilizador ou do V, em cordas
   *  dessa raiz, para a carenagem ter onde fechar (cheia no convencional, a 75 % no V e no alongamento 12 do assistente) */
  folgaFuga: 0.25,
} as const;

const POSE_ZERO: Pose = { x: 0, y: 0, z: 0, giro: 0 };
const r2 = (v: number) => Math.round(v * 100) / 100;
const graus = (r: number) => (r * 180) / Math.PI;
const NOME_BOOMS = "Booms";
const NOMES_PADRAO = ["Asa", "Fuselagem", "Estabilizador", "Deriva", "Derivas", "Cauda em V", NOME_BOOMS];

// ---------- leitura das partes ----------

const ehCauda = (p: Parte): p is ParteAsa => p.tipo === "asa" && (p.papel === "estabilizador" || p.papel === "deriva" || p.papel === "v");
/** Booms são a fuselagem repetida com o nome de fábrica: renomeados, a troca de cauda não mexe neles. */
const ehBooms = (p: Parte): p is ParteFuselagem => p.tipo === "fuselagem" && p.espelhar && p.nome === NOME_BOOMS;
export const asaPrincipal = (partes: Parte[]) => partes.find((p): p is ParteAsa => p.tipo === "asa" && (p.papel ?? "asa") === "asa");
const fuselagemCentral = (partes: Parte[]) => partes.find((p): p is ParteFuselagem => p.tipo === "fuselagem" && !p.espelhar);

interface Referencia {
  /** mm², mm, mm */
  S: number;
  b: number;
  c: number;
  /** X do 1/4 da corda média, no sistema da aeronave */
  x: number;
  y: number;
  cordaRaiz: number;
}

function referencia(asa: ParteAsa): Referencia {
  const v = valoresAsa(asa), pose = asa.pose ?? POSE_ZERO;
  return { S: v.area, b: v.envergadura, c: v.cordaMedia, x: pose.x + v.quartoMedia[0], y: pose.y, cordaRaiz: asa.estacoes[0].corda };
}

/** Área que existe de fato: a meia asa sem `espelhar` conta só ela. */
export const areaDaParte = (p: ParteAsa) => valoresAsa(p).areaMeia * (p.inteira || p.espelhar ? 2 : 1);

/** Volumes de cauda que as partes dão hoje (a cauda em V conta projetada: cos² na horizontal, sin² na vertical). */
export function volumesDeCauda(partes: Parte[]): { vh: number; vv: number } | null {
  const asa = asaPrincipal(partes);
  if (!asa) return null;
  const ref = referencia(asa);
  let h = 0, v = 0;
  for (const p of partes.filter(ehCauda)) {
    const momento = areaDaParte(p) * ((p.pose?.x ?? 0) + valoresAsa(p).quartoMedia[0] - ref.x);
    const giro = ((p.pose?.giro ?? 0) * Math.PI) / 180;
    if (p.papel === "estabilizador") h += momento;
    else if (p.papel === "deriva") v += momento;
    else {
      h += momento * Math.cos(giro) ** 2;
      v += momento * Math.sin(giro) ** 2;
    }
  }
  return { vh: h / (ref.S * ref.c), vv: v / (ref.S * ref.b) };
}

// ---------- superfícies ----------

interface Superficie {
  tipo: TipoPlanta;
  /** raiz → ponta (mm) */
  comprimento: number;
  cordaRaiz: number;
  cordaPonta: number;
  /** ° no 1/4 da corda */
  enflechamento: number;
}

/** Trapézio de área `area` (das duas metades juntas, se `metades` = 2) e alongamento `along` da envergadura total. */
function trapezio(area: number, along: number, afil: number, metades: 1 | 2, enflechamento = 0): Superficie {
  const total = Math.sqrt(along * area), raiz = (2 * area) / (total * (1 + afil));
  return { tipo: "trapezoidal", comprimento: r2(total / metades), cordaRaiz: r2(raiz), cordaPonta: r2(raiz * afil), enflechamento };
}

function asaDe(s: Superficie, perfil: string, resto: Partial<ParamAsa> & { nome: string }): ParteAsa {
  const p = paramAsaPadrao();
  usarPerfil(p, 0, perfilNaca(perfil));
  usarPerfil(p, 1, perfilNaca(perfil));
  p.estacoes = tabelaDaPlanta(p, { ...s, quebra: 50, estacoes: 10 }).estacoes;
  // partes em corpos separados na edição (§8, decisão 1)
  return { tipo: "asa", ...p, mesclar: false, ...resto };
}

/** X local (sem a pose) do 1/4 da corda na fração `f` da envergadura da superfície. */
function quartoEm(p: ParteAsa, f: number): number {
  const a = p.estacoes[0], b = p.estacoes[p.estacoes.length - 1];
  return a.recuo + (b.recuo - a.recuo) * f + (a.corda + (b.corda - a.corda) * f) / 4;
}

const quartoMedio = (p: ParteAsa) => valoresAsa(p).quartoMedia[0];

const PERFIL_CAUDA = "0009";
const caudaBase = { aeronave: undefined, inteira: true, espelhar: false };

function estabilizador(sup: Superficie, pose: Pose): ParteAsa {
  return asaDe(sup, PERFIL_CAUDA, { ...caudaBase, nome: "Estabilizador", papel: "estabilizador", pose });
}
function deriva(sup: Superficie, pose: Pose, espelhar = false): ParteAsa {
  return asaDe(sup, PERFIL_CAUDA, { ...caudaBase, nome: espelhar ? "Derivas" : "Deriva", papel: "deriva", inteira: false, espelhar, pose });
}

/**
 * Estabilizador preso a um ponto que depende dele (ponta ou meio da deriva): o braço real muda a área, então a
 * conta se repete até assentar. `xDoQuarto` é onde fica o 1/4 da corda da raiz.
 */
function estabilizadorEm(ref: Referencia, xDoQuarto: number, y: number, braco: number, vh: number): ParteAsa {
  let l = braco, p!: ParteAsa;
  for (let i = 0; i < 12; i++) {
    const s = trapezio((vh * ref.S * ref.c) / l, CAUDA.alongamentoH, CAUDA.afilamentoH, 2);
    p = estabilizador(s, { ...POSE_ZERO, x: r2(xDoQuarto - s.cordaRaiz / 4), y: r2(y) });
    l = p.pose!.x + quartoMedio(p) - ref.x;
  }
  return p;
}

interface Montado {
  cauda: ParteAsa[];
  booms: ParteFuselagem | null;
}

/** `y0`: altura da linha central na cauda. `boomsAtuais`: os que já existem, que ficam como estão. */
function montarCauda(tipo: TipoCauda, ref: Referencia, y0: number, boomsAtuais: ParteFuselagem | null, { vh, vv }: Volumes = VOLUME_CAUDA): Montado {
  const braco = CAUDA.braco * ref.c, sh = (vh * ref.S * ref.c) / braco, sv = (vv * ref.S * ref.b) / braco;
  const noBraco = (p: ParteAsa): ParteAsa => ({ ...p, pose: { ...p.pose!, x: r2(ref.x + braco - quartoMedio(p)) } });
  const supH = trapezio(sh, CAUDA.alongamentoH, CAUDA.afilamentoH, 2);
  // alongamento da deriva: altura² ÷ área dela
  const supV = (area: number): Superficie => trapezio(area, CAUDA.alongamentoV, CAUDA.afilamentoV, 1, CAUDA.enflechamentoV);
  const derivaUnica = () => noBraco(deriva(supV(sv), { x: 0, y: r2(y0), z: 0, giro: 90 }));
  const sem = (cauda: ParteAsa[]): Montado => ({ cauda, booms: null });

  if (tipo === "convencional") return sem([noBraco(estabilizador(supH, { ...POSE_ZERO, y: r2(y0) })), derivaUnica()]);
  if (tipo === "t" || tipo === "cruciforme") {
    const d = derivaUnica(), f = tipo === "t" ? 1 : 0.5, altura = d.estacoes[1].posicao;
    return sem([estabilizadorEm(ref, d.pose!.x + quartoEm(d, f), y0 + altura * f, braco, vh), d]);
  }
  if (tipo === "v" || tipo === "vInvertido") {
    const giro = r2(graus(Math.atan(Math.sqrt(sv / sh)))) * (tipo === "v" ? 1 : -1);
    const s = trapezio(sh + sv, CAUDA.alongamentoH, CAUDA.afilamentoH, 2);
    return sem([noBraco(asaDe(s, PERFIL_CAUDA, { ...caudaBase, nome: "Cauda em V", papel: "v", inteira: false, espelhar: true, pose: { x: 0, y: r2(y0), z: 0, giro } }))]);
  }
  if (tipo === "h") {
    const h = noBraco(estabilizador(supH, { ...POSE_ZERO, y: r2(y0) }));
    const xPonta = h.pose!.x + quartoEm(h, 1), z = h.estacoes[1].posicao;
    let l = braco, d!: ParteAsa;
    for (let i = 0; i < 12; i++) {
      const s = supV((vv * ref.S * ref.b) / l / 2);
      d = deriva(s, { x: 0, y: r2(y0 - s.comprimento / 2), z, giro: 90 }, true);
      d.pose!.x = r2(xPonta - quartoEm(d, 0.5));
      l = d.pose!.x + quartoMedio(d) - ref.x;
    }
    return sem([h, d]);
  }
  // sobre booms: estabilizador retangular de boom a boom e uma deriva em cada um
  const meia = boomsAtuais ? Math.abs(boomsAtuais.pose.z) : r2(CAUDA.booms * ref.b);
  const y = boomsAtuais ? boomsAtuais.pose.y : r2(ref.y);
  const corda = r2(sh / (2 * meia));
  const h = estabilizador({ tipo: "retangular", comprimento: meia, cordaRaiz: corda, cordaPonta: corda, enflechamento: 0 }, { ...POSE_ZERO, x: r2(ref.x + braco - corda / 4), y });
  const d = noBraco(deriva(supV(sv / 2), { x: 0, y, z: meia, giro: 90 }, true));
  const fim = Math.max(h.pose!.x + corda, d.pose!.x + d.estacoes[0].corda);
  return { cauda: [h, d], booms: boomsAtuais ?? boomsDe(ref, fim, y, meia) };
}

// ---------- fuselagens ----------

/** posição (fração do comprimento) e tamanho (fração do máximo) das seções de fábrica */
const FORMA_FUSELAGEM: [number, number][] = [[0, 0.2], [0.06, 0.5], [0.18, 0.85], [0.35, 1], [0.55, 0.8], [0.8, 0.4], [1, 0.18]];

function secoes(de: number, ate: number, altura: number, largura: number, forma: [number, number][]): SecaoFuselagem[] {
  return forma.map(([t, k], i) => ({ id: i + 1, x: r2(de + (ate - de) * t), altura: r2(altura * k), largura: r2(largura * k), centroY: 0, canto: 30 }));
}

/** Proporção do modelo medido (§3): corda 200 → seção máxima 100 × 120; o nariz fica uma corda à frente da asa. */
function fuselagemDe(cordaRaiz: number, ate: number, y: number): ParteFuselagem {
  return {
    tipo: "fuselagem", nome: "Fuselagem", pose: { ...POSE_ZERO, y }, espelhar: false, modo: "secoes",
    secoes: secoes(-cordaRaiz, ate, 0.6 * cordaRaiz, 0.5 * cordaRaiz, FORMA_FUSELAGEM),
  };
}

function boomsDe(ref: Referencia, ate: number, y: number, meia: number): ParteFuselagem {
  const d = 0.12 * ref.cordaRaiz, inicio = ref.x;
  return {
    tipo: "fuselagem", nome: NOME_BOOMS, pose: { x: 0, y, z: meia, giro: 0 }, espelhar: true, modo: "secoes",
    secoes: secoes(inicio, ate, d, d, [[0, 0.3], [0.08, 1], [0.92, 0.8], [1, 0.6]]),
  };
}

// ---------- pontos de partida e troca de cauda ----------

function asaPrincipalDe(b: number, cr: number, ct: number, voadora: boolean): ParteAsa {
  const s: Superficie = {
    tipo: "trapezoidal", comprimento: r2(b / 2), cordaRaiz: r2(cr), cordaPonta: r2(ct),
    // a Asa de fábrica tem o bordo de ataque da ponta recuado 2 % da envergadura
    enflechamento: voadora ? 25 : r2(graus(Math.atan((0.02 * b + (ct - cr) / 4) / (b / 2)))),
  };
  const p = asaDe(s, voadora ? "23112" : "2412", { aeronave: undefined, nome: "Asa", papel: "asa", pose: { ...POSE_ZERO }, inteira: true, espelhar: false });
  if (voadora) p.estacoes[1].torcao = -3;
  return p;
}

export function partesDoModelo(tipo: PontoDePartida, medidas: MedidasModelo = {}): Parte[] {
  if (tipo === "vazio") return [];
  const b = medidas.envergadura ?? 1000, cr = medidas.cordaRaiz ?? 0.2 * b, ct = medidas.cordaPonta ?? (cr * 0.12) / 0.2;
  if (![b, cr, ct].every((v) => Number.isFinite(v) && v > 0)) throw new Error("Envergadura e cordas precisam ser maiores que zero.");
  if (tipo === "asaVoadora") return [asaPrincipalDe(b, cr, ct * 0.85, true)];
  const asa = asaPrincipalDe(b, cr, ct, false), ref = referencia(asa);
  if (tipo === "doisBooms") {
    const m = montarCauda("sobreBooms", ref, ref.y, null, medidas.volume);
    return [fuselagemDe(cr, r2(1.6 * cr), 0), asa, m.booms!, ...m.cauda];
  }
  // a fuselagem sai da cauda convencional (trocar o tipo depois não a muda) e, no convencional e no V, passa da fuga da
  // raiz da cauda: acabando nela, a carenagem saía encurtada no estabilizador e era recusada no V
  const conv = montarCauda("convencional", ref, 0, null, medidas.volume);
  const fim = r2(Math.max(...conv.cauda.map((p) => p.pose!.x + p.estacoes[0].corda)));
  const m = tipo === "convencional" ? conv : montarCauda(tipo === "caudaT" ? "t" : "v", ref, 0, null, medidas.volume), raiz = m.cauda[0];
  const ate = tipo === "caudaT" ? fim : r2(Math.max(fim, raiz.pose!.x + (1 + CAUDA.folgaFuga) * raiz.estacoes[0].corda));
  return [fuselagemDe(cr, ate, 0), asa, ...m.cauda];
}

/** Superfície da cauda que se apoia na linha central da fuselagem. */
const APOIO: Partial<Record<TipoCauda, PapelAsa>> = { convencional: "deriva", t: "deriva", cruciforme: "deriva", v: "v", vInvertido: "v", h: "estabilizador" };

/**
 * A cauda nova, a partir da asa como está agora. Asa e fuselagens voltam os mesmos objetos. A peça de cauda que
 * já existia com o mesmo papel passa adiante o que não é forma nem posição (`id`, grupo, nome dado pelo usuário,
 * perfil, ponta, transição, superfícies), para os nomes das faces e as edições continuarem.
 */
export function trocarCauda<P extends Parte>(partes: P[], tipo: TipoCauda): { partes: (P | Parte)[]; avisos: string[] } {
  const asa = asaPrincipal(partes);
  if (!asa) return { partes, avisos: ["Falta a asa: a cauda é dimensionada por ela."] };
  const fus = fuselagemCentral(partes), ref = referencia(asa);
  const y0 = fus ? fus.pose.y + (fus.secoes[fus.secoes.length - 1]?.centroY ?? 0) : ref.y;
  const boomsAtuais: ParteFuselagem | null = (partes as Parte[]).find(ehBooms) ?? null;
  const m = montarCauda(tipo, ref, y0, boomsAtuais);

  const antigas = partes.filter(ehCauda) as (P & ParteAsa)[];
  const novas: (P | Parte)[] = m.cauda.map((nova) => {
    const i = antigas.findIndex((a) => a.papel === nova.papel);
    if (i < 0) return { ...nova, aeronave: asa.aeronave };
    const [a] = antigas.splice(i, 1);
    const junta = {
      ...a, ...nova, aeronave: a.aeronave, nome: NOMES_PADRAO.includes(a.nome) ? nova.nome : a.nome,
      incidencia: a.incidencia, fugaMinima: a.fugaMinima, ponta: a.ponta, transicao: a.transicao, mesclar: a.mesclar,
      perfis: nova.perfis.map((x) => ({ ...x })), estacoes: nova.estacoes.map((e) => ({ ...e })),
    } as P & ParteAsa;
    // o winglet continua, com o perfil dele: os ids dos perfis são refeitos abaixo
    const doWinglet = a.winglet && a.perfis.find((x) => x.id === a.winglet!.perfil);
    delete junta.winglet;
    for (const [k, e] of junta.estacoes.entries()) {
      const velha = a.estacoes[k ? a.estacoes.length - 1 : 0], perfil = a.perfis.find((x) => x.id === velha.perfil);
      e.id = velha.id;
      if (perfil) usarPerfil(junta, k, perfil);
    }
    if (doWinglet) {
      junta.winglet = { ...a.winglet! };
      usarPerfilNoWinglet(junta, doWinglet);
    }
    return junta;
  });
  if (m.booms && m.booms !== boomsAtuais) novas.unshift({ ...m.booms, ...(asa.aeronave ? { aeronave: asa.aeronave } : {}) } as Parte);

  const sai = (p: P) => ehCauda(p) || (tipo !== "sobreBooms" && ehBooms(p));
  const onde = partes.findIndex(sai), ficam = partes.filter((p) => !sai(p));
  const pos = onde < 0 ? ficam.length : partes.slice(0, onde).filter((p) => !sai(p)).length;
  const saida = [...ficam.slice(0, pos), ...novas, ...ficam.slice(pos)];

  const avisos: string[] = [];
  const apoio = m.cauda.find((p) => p.papel === APOIO[tipo]);
  if (apoio && !fus) avisos.push("Não há fuselagem: a cauda fica solta.");
  else if (apoio && fus) {
    const fim = fus.pose.x + Math.max(...fus.secoes.map((s) => s.x));
    const corda = apoio.estacoes[0].corda, sobra = apoio.pose!.x + corda - fim;
    if (sobra > corda / 2) avisos.push("A fuselagem termina antes da cauda: alongue a fuselagem ou use a cauda sobre booms.");
    else if (sobra > 0.05) avisos.push(`A fuga da raiz da cauda passa ${sobra.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mm da ponta da fuselagem e a carenagem não cabe: alongue a fuselagem.`);
  }
  return { partes: saida, avisos };
}
