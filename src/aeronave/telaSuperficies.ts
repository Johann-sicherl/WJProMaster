// Contas puras das caixas "Superfícies móveis" e "Winglet" do painel da Asa (docs/funcional/aeronave.md, A10/A11 tela):
// valores que já cabem, conferência antes do ✓ (o mesmo motor, sem kernel) e os contornos do desenho em planta.

import { mm, montarAsa, planta, tirarPerfisSemUso, type AsaCalculada, type PlantaEstacao } from "../aerofolios/asa";
import type { PerfilAero } from "../aerofolios/perfil";
import type { FeatureAsa } from "../model";
import type { FormaWinglet, Superficie, TipoSuperficie, Winglet } from "./tipos";
import { envoltoria, FOLGA_MIN, nomeSuperficie, POSICAO_FREIO, prepararSuperficies, TIPOS, usaAvanco, type PosicaoCalculada } from "./superficies";
import { CAMPOS_WINGLET, ESPESSURA_PLACA, inclinacaoFinal, montarWinglet } from "./winglet";

export type AsaDaTela = Pick<FeatureAsa, "estacoes" | "perfis" | "modoEnflechamento" | "modoDiedro" | "inteira" | "vertical" | "ponta" | "fugaMinima" | "incidencia" | "transicao" | "superficies" | "winglet" | "papel" | "espelhar">;

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Asa guiada por curvas (as curvas existem): sem a montagem, a conferência fica para a reconstrução. */
export interface Conferencia {
  /** recusa do motor, uma por superfície (`id`) */
  falhas: Map<number, string>;
  /** curso em que a móvel não encosta na asa, em ° */
  livres: Map<number, [number, number]>;
  /** flap com fenda, Fowler e slat: avanço, descida e frestas */
  posicoes: Map<number, PosicaoCalculada>;
  avisos: Map<number, string[]>;
}

/** Posições das estações (desde a raiz): da tabela ou, na asa guiada, da última reconstrução. */
export function plantaDaAsa(f: AsaDaTela, calculada?: AsaCalculada): PlantaEstacao[] {
  return calculada?.estacoes ?? planta(f);
}

export function semiEnvergadura(f: AsaDaTela, calculada?: AsaCalculada): number {
  const pl = plantaDaAsa(f, calculada);
  return pl.length > 1 ? Math.abs(pl[pl.length - 1].z - pl[0].z) : 0;
}

// ---------- superfícies ----------

export const nomeDoTipo = (t: TipoSuperficie) => {
  const n = TIPOS[t]?.nome ?? "superfície";
  return n[0].toUpperCase() + n.slice(1);
};
export const ehChapa = (t: TipoSuperficie) => TIPOS[t]?.forma === "chapa";
/** Chapa e fenda só abrem para um lado: ao contrário, o outro lado da asa fica fechado. */
export const fechaAoContrario = (t: TipoSuperficie) => TIPOS[t]?.forma !== "articulada";
/** Slat e slot ficam no bordo de ataque. */
const naFrente = (t: TipoSuperficie) => !!TIPOS[t]?.frente;

/** Os que o motor faz; a cauda em V só tem a sua na asa de papel "v". */
export function tiposOferecidos(f: Pick<AsaDaTela, "papel">): TipoSuperficie[] {
  const todos: TipoSuperficie[] = ["aileron", "flap", "flapBipartido", "flapFenda", "flapFowler", "slat", "slot", "profundor", "leme", "freio"];
  if (f.papel === "v") return ["movelV", ...todos];
  const primeiro: TipoSuperficie | undefined = f.papel === "estabilizador" ? "profundor" : f.papel === "deriva" ? "leme" : undefined;
  return primeiro ? [primeiro, ...todos.filter((t) => t !== primeiro)] : todos;
}

/** Trecho (fração da envergadura) e corda (% da corda) de partida de cada tipo. */
const PARTIDA: Record<string, { de: number; ate: number; corda: number }> = {
  aileron: { de: 0.55, ate: 0.92, corda: 25 },
  flap: { de: 0.08, ate: 0.52, corda: 25 },
  flapBipartido: { de: 0.08, ate: 0.52, corda: 25 },
  profundor: { de: 0.08, ate: 0.92, corda: 35 },
  leme: { de: 0.08, ate: 0.92, corda: 40 },
  movelV: { de: 0.08, ate: 0.92, corda: 35 },
  freio: { de: 0.2, ate: 0.45, corda: 15 },
  flapFenda: { de: 0.08, ate: 0.52, corda: 25 },
  flapFowler: { de: 0.08, ate: 0.52, corda: 30 },
  slat: { de: 0.3, ate: 0.92, corda: 15 },
  slot: { de: 0.5, ate: 0.92, corda: 15 },
};

const ladoDeFabrica = (t: TipoSuperficie): Superficie["ladoOposto"] => (t === "aileron" ? "contrario" : "igual");

/** Muda o tipo: corda e deflexão voltam para dentro da faixa do novo, e o campo que só o freio usa sai. */
export function mudarTipo(s: Superficie, tipo: TipoSuperficie) {
  const t = TIPOS[tipo]!;
  if (!(s.corda >= t.corda[0] && s.corda <= t.corda[1])) s.corda = PARTIDA[tipo].corda;
  s.deflexao = Math.min(t.limite[1], Math.max(t.limite[0], s.deflexao));
  if (tipo === "freio") s.posicao ??= POSICAO_FREIO;
  else delete s.posicao;
  // avanço e descida digitados valem só para o tipo em que foram digitados
  if (s.tipo !== tipo) {
    delete s.avanco;
    delete s.descida;
  }
  if (s.tipo !== tipo) s.ladoOposto = ladoDeFabrica(tipo);
  s.tipo = tipo;
}

/** O que muda a forma da asa: enquanto isso não muda, a conta guardada vale. */
const chaveDaAsa = (f: AsaDaTela) => JSON.stringify([f.estacoes, f.perfis, f.modoEnflechamento, f.modoDiedro, f.inteira, f.vertical, f.ponta, f.fugaMinima, f.incidencia, f.transicao]);
const memoria = new Map<string, unknown>();
/** O painel se redesenha a cada tecla e o motor leva de 30 a 300 ms por item: cada conta roda uma vez. */
function lembrar<T>(chave: string, fazer: () => T): T {
  if (!memoria.has(chave)) {
    if (memoria.size > 60) memoria.delete(memoria.keys().next().value!);
    memoria.set(chave, fazer());
  }
  return memoria.get(chave) as T;
}

/** O motor numa lista curta. `null` = a tabela ainda não monta a asa. */
function preparar(f: AsaDaTela, lista: Superficie[]) {
  return lembrar(chaveDaAsa(f) + JSON.stringify(lista), () => {
    try {
      const p = f as FeatureAsa;
      return prepararSuperficies(envoltoria(p, montarAsa(p)), lista, f.inteira);
    } catch {
      return null;
    }
  });
}

/** Os trechos se cruzam (ou um leva a articulação para dentro do outro). */
const cruzam = (a: Superficie, b: Superficie) => Math.min(a.ate, b.ate) - Math.max(a.de, b.de) > -1;

/**
 * Recusas, curso livre e avisos do motor. Cada superfície é conferida com as anteriores que dividem o trecho com ela:
 * a lista inteira de uma vez passa de 1 s.
 */
export function conferirNaTela(f: AsaDaTela, guiada = false): Conferencia | null {
  const c: Conferencia = { falhas: new Map(), livres: new Map(), posicoes: new Map(), avisos: new Map() }, lista = f.superficies ?? [];
  if (!lista.length) return c;
  if (guiada) return null;
  const boas: Superficie[] = [];
  for (const s of lista) {
    const r = preparar(f, [...boas.filter((o) => cruzam(o, s)), s]);
    if (!r) return null;
    const falha = r.falhas.find((x) => x.id === s.id);
    if (falha) {
      c.falhas.set(s.id, comSaida(falha.motivo));
      continue;
    }
    boas.push(s);
    const x = r.prontas.find((x) => x.sup.id === s.id);
    if (!x) continue;
    c.livres.set(s.id, x.livre);
    if (x.posicao) c.posicoes.set(s.id, x.posicao);
    if (x.avisos.length) c.avisos.set(s.id, x.avisos);
  }
  return c;
}

/** Trechos livres em ordem de tamanho, menores que `semi` (as outras superfícies ocupam a sua faixa). */
function livres(lista: Superficie[], semi: number): [number, number][] {
  const usados = lista.map((s): [number, number] => [s.de, s.ate]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  const vagos: [number, number][] = [];
  let x = 0;
  for (const [a, b] of usados) {
    if (a - x > 1) vagos.push([x, a]);
    x = Math.max(x, b);
  }
  if (semi - x > 1) vagos.push([x, semi]);
  return vagos.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
}

/**
 * Superfície nova com valores que já cabem: o trecho típico do tipo, ou o maior trecho vago, e a corda de partida,
 * tentados no motor até um ser aceito (sem isso vale o primeiro, e a tela mostra o motivo).
 */
export function novaSuperficie(f: AsaDaTela, tipo: TipoSuperficie, calculada?: AsaCalculada, guiada = false): Superficie {
  const lista = f.superficies ?? [], semi = semiEnvergadura(f, calculada);
  const id = Math.max(0, ...lista.map((s) => (Number.isFinite(s.id) ? s.id : 0))) + 1;
  const d = PARTIDA[tipo];
  const base = (de: number, ate: number, corda: number): Superficie => ({
    id, tipo, de: r1(de), ate: r1(ate), corda, folga: 0.5, deflexao: 0, ladoOposto: ladoDeFabrica(tipo),
    ...(tipo === "freio" && { posicao: POSICAO_FREIO }),
  });
  const trechos: [number, number][] = [[d.de * semi, d.ate * semi]];
  // só disputam o trecho as superfícies do mesmo bordo
  const mesmoBordo = lista.filter((o) => naFrente(o.tipo) === naFrente(tipo));
  for (const [a, b] of livres(mesmoBordo, semi)) {
    const folga = Math.min(semi * 0.04, (b - a) * 0.08);
    const ini = a <= 0 ? semi * 0.04 : a + folga, fim = b >= semi ? semi * 0.96 : b - folga;
    if (fim > ini) trechos.push([ini, fim]);
  }
  // uma estação no meio pode tirar a articulação do perfil: tenta cada painel sozinho
  const pl = plantaDaAsa(f, calculada);
  for (let i = 1; i < pl.length; i++) {
    const [a, b] = [pl[i - 1].z - pl[0].z, pl[i].z - pl[0].z];
    const m = (b - a) * 0.08;
    trechos.push([a + m, b - m]);
  }
  const t = TIPOS[tipo]!, cordas = [d.corda, 30, 40].filter((c, i, v) => c >= t.corda[0] && c <= t.corda[1] && v.indexOf(c) === i);
  // o trecho que não encosta em outra superfície dispensa a conta com ela
  const vago = trechos.filter(([de, ate]) => !mesmoBordo.some((o) => Math.min(o.ate, ate) - Math.max(o.de, de) > -1));
  const candidatos = (vago.length ? vago : trechos).flatMap(([de, ate]) => cordas.map((corda) => base(de, ate, corda)));
  if (!guiada)
    for (const s of candidatos.slice(0, 6)) {
      const r = preparar(f, [...lista.filter((o) => cruzam(o, s)), s]);
      if (r && !r.falhas.some((x) => x.id === id)) return s;
    }
  return candidatos[0];
}

// ---------- o que dá para fazer quando o motor recusa ----------

/** Completa com "o que fazer" as recusas do motor que só dizem o que houve. */
export function comSaida(motivo: string): string {
  if (/ocupa o mesmo lugar/.test(motivo)) return `${motivo} Mude o início ou o fim do trecho.`;
  return motivo;
}

/** A superfície vai até a ponta, onde o winglet se apoia (o motor deixa a asa sem ele). */
export function superficieNaPonta(f: AsaDaTela, calculada?: AsaCalculada): Superficie | undefined {
  const semi = semiEnvergadura(f, calculada);
  return (f.superficies ?? []).find((s) => semi > 0 && s.ate >= semi - 0.01);
}

// ---------- contornos para o desenho em planta ----------

export interface Contorno {
  id: number;
  rotulo: string;
  /** pontos (envergadura, corda para trás), mm desde a raiz */
  pontos: [number, number][];
}

/** Ataque e corda na envergadura `z`, pela reta entre as estações. */
function cordaEm(pl: PlantaEstacao[], z: number): { x: number; corda: number } {
  let i = 1;
  while (i < pl.length - 1 && z > pl[i].z - pl[0].z) i++;
  const a = pl[i - 1], b = pl[i], z0 = pl[0].z;
  const t = b.z === a.z ? 0 : Math.min(1, Math.max(0, (z + z0 - a.z) / (b.z - a.z)));
  return { x: a.x + (b.x - a.x) * t - pl[0].x, corda: a.corda + (b.corda - a.corda) * t };
}

/** Faixa de cada superfície sobre a planta: do eixo até a fuga (no freio, do eixo até a corda dele). */
export function contornosDasSuperficies(f: AsaDaTela, pl: PlantaEstacao[]): Contorno[] {
  const semi = pl.length > 1 ? pl[pl.length - 1].z - pl[0].z : 0;
  if (!(semi > 0)) return [];
  return (f.superficies ?? []).flatMap((s): Contorno[] => {
    const de = Math.max(0, Math.min(s.de, s.ate)), ate = Math.min(semi, Math.max(s.de, s.ate));
    if (!(ate > de) || !(s.corda > 0)) return [];
    const zs = [de, ...pl.map((e) => e.z - pl[0].z).filter((z) => z > de && z < ate), ate];
    const ini = s.tipo === "freio" ? (s.posicao ?? POSICAO_FREIO) : naFrente(s.tipo) ? 0 : 100 - s.corda;
    const fim = s.tipo === "freio" ? ini + s.corda : naFrente(s.tipo) ? s.corda : 100;
    const lado = (k: number) => zs.map((z): [number, number] => {
      const c = cordaEm(pl, z);
      return [z, c.x + (c.corda * k) / 100];
    });
    return [{ id: s.id, rotulo: nomeSuperficie(s), pontos: [...lado(ini), ...lado(fim).reverse()] }];
  });
}

// ---------- winglet ----------

export const FORMAS: [FormaWinglet, string][] = [
  ["vertical", "Vertical"], ["inclinado", "Inclinado"], ["curvo", "Curvo"], ["paraBaixo", "Para baixo"], ["duplo", "Duplo"],
  ["placa", "Placa de ponta"], ["pontaEnflechada", "Ponta enflechada"], ["penas", "Penas"], ["anel", "Anel"],
];
export const usaCampo = (forma: FormaWinglet, c: keyof Winglet) => CAMPOS_WINGLET[forma].includes(c);

/** Faixa da inclinação mostrada no campo ("para baixo" digita a grandeza). */
export function faixaDaInclinacao(forma: FormaWinglet): [number, number] {
  return forma === "paraBaixo" ? [0, 90] : [-90, 120];
}

/** Motivo do motor para o winglet (sem "winglet:" na frente) ou null; `superficies` é a lista da asa. */
export function recusaDoWinglet(f: AsaDaTela, w: Winglet, guiada = false, calculada?: AsaCalculada): string | null {
  const s = superficieNaPonta(f, calculada);
  if (s) return `o ${nomeSuperficie(s)} vai até a ponta, onde o winglet se apoia. Termine a superfície antes de ${mm(r1(semiEnvergadura(f, calculada) - 1))}.`;
  if (guiada) return null;
  return lembrar(chaveDaAsa(f) + JSON.stringify(w), () => {
    try {
      montarWinglet(f as FeatureAsa, w);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "o motor não conseguiu fazer o winglet.";
    }
  });
}

const perfilDaPonta = (f: AsaDaTela) => f.estacoes[f.estacoes.length - 1].perfil;

/** Valores de fábrica de uma forma, proporcionais à corda da ponta e à envergadura, ajustados por `k`. */
function deFabrica(f: AsaDaTela, forma: FormaWinglet, semi: number, k: { altura: number; raio: number; corda: number }): Winglet {
  const c = f.estacoes[f.estacoes.length - 1].corda;
  const altura = r1(Math.min(0.7 * c, Math.max(20, semi / 5)) * k.altura);
  const w: Winglet = {
    forma, altura, inclinacao: { vertical: 90, inclinado: 75, curvo: 80, paraBaixo: 60, duplo: 80, placa: 90, pontaEnflechada: 0, pontaCurvada: 0, penas: 35, anel: 90 }[forma],
    raio: r1(Math.max(12, 0.14 * c) * k.raio), enflechamento: forma === "pontaEnflechada" ? 45 : 25, cordaPonta: r1(c * 0.55 * k.corda), torcao: 0, perfil: perfilDaPonta(f),
  };
  if (forma === "duplo") w.baixo = { altura: r1(altura * 0.55), inclinacao: 60 };
  if (forma === "penas") w.baixo = { altura: r1(altura * 0.55), inclinacao: -10 };
  if (forma === "placa") {
    w.altura = r1(Math.min(0.5 * c, semi / 4) * k.altura);
    w.espessura = ESPESSURA_PLACA;
  }
  if (forma === "anel") w.altura = r1(altura * 1.2);
  return w;
}

/** Ajustes do padrão, do mais comum ao menos (altura, raio, corda da ponta): cada tentativa pode levar 300 ms. */
const AJUSTES: [number, number, number][] = [[1, 1, 1], [1.4, 1.5, 1], [1, 1, 0.7], [2, 2.5, 0.7], [0.7, 1, 0.55], [1.4, 2.5, 0.55]];
/** O primeiro conjunto aceito pelo motor, perto do padrão. */
function cabe(f: AsaDaTela, forma: FormaWinglet, semi: number, guiada: boolean): Winglet {
  const tentar = ([altura, raio, corda]: [number, number, number]) => deFabrica(f, forma, semi, { altura, raio, corda });
  if (!guiada)
    for (const k of AJUSTES) {
      const w = tentar(k);
      if (!recusaDoWinglet(f, w)) return w;
    }
  return tentar(AJUSTES[0]);
}

/**
 * Winglet da forma escolhida: aproveita o que o anterior tinha e a forma nova usa; se isso não couber e o padrão
 * couber, vale o padrão.
 */
export function novoWinglet(f: AsaDaTela, forma: FormaWinglet, anterior?: Winglet, calculada?: AsaCalculada, guiada = false): Winglet {
  const semi = semiEnvergadura(f, calculada), padrao = cabe(f, forma, semi, guiada);
  if (!anterior) return padrao;
  const w: Winglet = { ...padrao, perfil: anterior.perfil };
  for (const c of ["altura", "raio", "enflechamento", "cordaPonta", "torcao"] as const)
    if (usaCampo(anterior.forma, c) && usaCampo(forma, c)) w[c] = anterior[c];
  if (anterior.forma === forma) return { ...anterior };
  if (guiada || !recusaDoWinglet(f, w)) return w;
  return recusaDoWinglet(f, { ...padrao, perfil: anterior.perfil }) ? w : { ...padrao, perfil: anterior.perfil };
}

/** Põe o perfil no winglet: reaproveita o igual já guardado e tira os que ninguém usa. */
export function usarPerfilNoWinglet(f: Pick<FeatureAsa, "perfis" | "estacoes" | "winglet">, p: Pick<PerfilAero, "nome" | "extradorso" | "intradorso">) {
  const w = f.winglet!;
  const mesmos = (a: [number, number][], b: [number, number][]) => a.length === b.length && a.every((x, i) => x[0] === b[i][0] && x[1] === b[i][1]);
  let q = f.perfis.find((x) => x.nome === p.nome && mesmos(x.extradorso, p.extradorso) && mesmos(x.intradorso, p.intradorso));
  if (!q) {
    q = { id: Math.max(0, ...f.perfis.map((x) => x.id)) + 1, nome: p.nome, extradorso: p.extradorso.map(([x, y]) => [x, y]), intradorso: p.intradorso.map(([x, y]) => [x, y]) };
    f.perfis.push(q);
  }
  w.perfil = q.id;
  tirarPerfisSemUso(f);
}

export interface PontaNoDesenho {
  /** vista de frente: (envergadura além da ponta, altura), mm */
  frente: [number, number][][];
  /** vista de cima: (envergadura além da ponta, corda para trás desde o ataque da raiz), um polígono por lâmina */
  cima: [number, number][][];
}

/** Silhueta do winglet partindo da ponta, para as duas vistas leves (aproximação: curva de raio e reta). */
export function desenhoDoWinglet(w: Winglet, ponta: { x: number; corda: number }): PontaNoDesenho {
  const rad = (g: number) => (g * Math.PI) / 180, H = w.altura, c0 = ponta.corda, c1 = w.forma === "placa" ? ponta.corda : w.cordaPonta;
  const varre = Math.tan(rad(usaCampo(w.forma, "enflechamento") ? w.enflechamento : 0));
  const caminho = (graus: number, altura: number, raio: number): [number, number][] => {
    const phi = rad(Math.abs(graus)), sinal = Math.sign(graus) || 1, R = Math.min(raio, phi ? altura / Math.max(1e-6, Math.tan(phi / 2)) : raio);
    const reta = Math.max(0, altura - R * Math.tan(phi / 2)), pts: [number, number][] = [[0, 0]];
    for (let i = 1; i <= 8 && phi; i++) pts.push([R * Math.sin((phi * i) / 8), sinal * R * (1 - Math.cos((phi * i) / 8))]);
    const [a, b] = pts[pts.length - 1];
    pts.push([a + reta * Math.cos(phi), b + sinal * reta * Math.sin(phi)]);
    return pts;
  };
  const planta = (graus: number, altura: number): [number, number][] => {
    const L = altura * Math.cos(rad(graus)), x = ponta.x + c0 / 4 + altura * varre - c1 / 4;
    return [[0, ponta.x], [L, x], [L, x + c1], [0, ponta.x + c0]];
  };
  if (w.forma === "placa") return { frente: [[[0, H / 2], [0, -H / 2]]], cima: [[[0, ponta.x], [w.espessura ?? ESPESSURA_PLACA, ponta.x], [w.espessura ?? ESPESSURA_PLACA, ponta.x + c0], [0, ponta.x + c0]]] };
  if (w.forma === "anel") {
    const R = H / 2, volta = (330 * Math.PI) / 180;
    return { frente: [Array.from({ length: 25 }, (_, i): [number, number] => [R * Math.sin((volta * i) / 24), R * (1 - Math.cos((volta * i) / 24))])], cima: [planta(0, R)] };
  }
  if (w.forma === "penas") {
    const fim = w.baixo?.inclinacao ?? 0, angulos = [w.inclinacao, (w.inclinacao + fim) / 2, fim];
    return { frente: angulos.map((a) => caminho(a, H, w.raio || 0)), cima: angulos.map((a) => planta(a, H)) };
  }
  const graus = usaCampo(w.forma, "inclinacao") ? inclinacaoFinal(w) : 90;
  const r: PontaNoDesenho = { frente: [caminho(graus, H, w.forma === "curvo" ? Infinity : w.raio)], cima: [planta(graus, H)] };
  if (w.forma === "duplo" && w.baixo) {
    r.frente.push(caminho(-Math.abs(w.baixo.inclinacao), w.baixo.altura, 0));
    r.cima.push(planta(w.baixo.inclinacao, w.baixo.altura));
  }
  return r;
}

/** Curso do freio e das chapas começa em 0; a mensagem da faixa em que a folga vale. */
export function textoDaFaixa(t: TipoSuperficie): string {
  if (t === "slot") return "Fenda fixa, sem parte móvel: não tem deflexão.";
  const x = TIPOS[t]!, g = (v: number) => `${v < 0 ? "−" : v > 0 && x.faixa[0] < 0 ? "+" : ""}${Math.abs(v)}°`;
  const fora = x.limite[1] > x.faixa[1] ? ` Até ${x.limite[1]}° o motor aceita, com o nariz da móvel maior.` : "";
  return `Folga garantida de ${g(x.faixa[0])} a ${g(x.faixa[1])}.${fora}`;
}

export const limitesDoTipo = (t: TipoSuperficie) => TIPOS[t]!.limite;
export const cordaDoTipo = (t: TipoSuperficie) => TIPOS[t]!.corda;
export { FOLGA_MIN, usaAvanco };
