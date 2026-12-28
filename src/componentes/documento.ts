// Ficha de um componente → peça .wjcad paramétrica (saída 2 da receita; docs/global/componentes-aeromodelo.md §2.1 e §6).
// Cada peça da receita vira um esboço (0 grau de liberdade) e um recurso com "mesclar". Puro, sem DOM nem kernel.
//
// Variáveis: não há tabela por categoria. Cada medida da ficha é mexida um pouco, o gerador roda de novo e a resposta
// de cada cota é lida. Só entra a variável em que TUDO o que ela move responde em linha reta; se algo que não tem cota
// (contorno curvo, pá) também se move, ela fica de fora: mudá-la deformaria a peça pela metade.

import { documentoVazio, novaFeature, novoEsboco, type Documento, type Feature, type FeatureEsboco, type FeatureExtrusao, type FeatureLoft, type FeaturePadraoCircular, type FeatureRevolucao, type Referencia } from "../model";
import * as op from "../esboco/operacoes";
import { EIXO_H, EIXO_V, ORIGEM } from "../esboco/geometria";
import { aplicarEquacoes } from "../equacoes";
import { numero } from "./base";
import { CAMPOS } from "./campos";
import { gerarBateria } from "./geradores/bateria";
import { gerarBraco } from "./geradores/braco";
import { gerarEsc } from "./geradores/esc";
import { gerarHelice } from "./geradores/helice";
import { gerarHorn } from "./geradores/horn";
import { gerarMotorEletrico } from "./geradores/motorEletrico";
import { gerarReceptor } from "./geradores/receptor";
import { gerarServo } from "./geradores/servo";
import { ErroReceita, malhaDaReceita, secaoDaPa } from "./malha";
import { ehReceita, retangulo, type Gerador, type P2, type Primitiva, type Receita } from "./receita";
import type { Categoria, Registro } from "./tipos";

export const GERADORES: Partial<Record<Categoria, Gerador>> = {
  servo: gerarServo, motorEletrico: gerarMotorEletrico, esc: gerarEsc, bateria: gerarBateria,
  receptor: gerarReceptor, helice: gerarHelice, braco: gerarBraco, horn: gerarHorn,
};

export interface DocumentoDoComponente {
  doc: Documento;
  /** variáveis globais que comandam a peça */
  ligadas: string[];
  /** medidas que mudam a forma mas não puderam virar variável */
  semLigacao: string[];
}

const IGUAL = 1e-7;
/** mais pontos que isto = contorno curvo: fica preso com "fixo", sem cota por vértice */
const MAX_COTADOS = 16;

/** Cota ou campo que uma variável pode comandar. `v` leva o sinal; no documento entra |v|. */
interface Medida { v: number; ligar(expr: string): void }
interface Peca { features: Feature[]; medidas: Medida[]; fixos: number[]; forma: string }

class Montador {
  features: Feature[] = [];
  medidas: Medida[] = [];
  /** números sem cota: se uma variável mexer num deles, ela não pode ser ligada */
  fixos: number[] = [];
  /** o que precisa ficar igual para duas receitas serem a mesma peça com outras medidas */
  forma = "";
  equacoes: Record<string, string> = {};
  private nf = 0;
  private ne = 0;

  esboco(plano: "XY" | "XZ" | "YZ", deslocamento: number, nome: string): FeatureEsboco {
    const e = novoEsboco(++this.ne, { tipo: "plano", plano, deslocamento });
    e.nome = `Esboço ${nome}`;
    this.fixos.push(deslocamento);
    this.features.push(e);
    return e;
  }
  recurso<T extends Feature>(tipo: T["tipo"], nome: string, dados: Partial<T>): T {
    const f = { ...novaFeature(tipo as never, ++this.nf), ...dados, nome } as unknown as T;
    this.features.push(f);
    this.forma += `|${tipo}`;
    return f;
  }
  /** Campo numérico do recurso ligado a variável. */
  campo(f: Feature, caminho: string, v: number) {
    this.forma += v < 0 ? "-" : "+";
    this.medidas.push({ v, ligar: (x) => { this.equacoes[`${f.id}.${caminho}`] = x; } });
  }
  private cota(e: FeatureEsboco, tipo: "distanciaH" | "distanciaV", a: string, b: string, v: number) {
    const [p, q] = v < 0 ? [b, a] : [a, b];
    this.cotar(e, op.restringir(e, { tipo, a: p, b: q, valor: Math.abs(v) } as never), v, tipo);
  }
  private cotar(e: FeatureEsboco, id: string, v: number, tipo: string) {
    this.forma += tipo + (v < 0 ? "-" : "+");
    const r = e.restricoes.find((x) => x.id === id) as { expr?: string };
    this.medidas.push({ v, ligar: (x) => { r.expr = x; } });
  }
  /** Prende uma coordenada: no eixo, pelo simétrico já preso (cota inteira) ou pela origem. */
  private prender(e: FeatureEsboco, id: string, h: boolean, v: number, presos: { id: string; v: number }[]) {
    const oposto = presos.find((p) => Math.abs(p.v + v) < IGUAL);
    if (Math.abs(v) < IGUAL) { op.restringir(e, { tipo: "coincidente", a: id, b: h ? EIXO_V : EIXO_H } as never); this.forma += "0"; }
    else this.cota(e, h ? "distanciaH" : "distanciaV", oposto?.id ?? ORIGEM, id, oposto ? 2 * v : v);
    presos.push({ id, v });
  }
  /** Linha de centro ao longo de X (`emX`) ou Y, cotada: ela anda com as medidas da ficha. */
  linhaDeCentro(e: FeatureEsboco, [a, b]: P2[], emX: boolean): string {
    const [ia, ib] = [a, b].map(([x, y]) => op.ponto(e, { x, y })), g = op.linha(e, ia, ib, true);
    this.prender(e, ia, true, a[0], []);
    this.prender(e, ia, false, a[1], []);
    op.restringir(e, { tipo: emX ? "horizontal" : "vertical", a: ia, b: ib } as never);
    this.prender(e, ib, emX, emX ? b[0] : b[1], []);
    return g.id;
  }
  circulo(e: FeatureEsboco, u: number, v: number, r: number) {
    const c = op.ponto(e, { x: u, y: v }), g = op.circulo(e, c, r);
    this.prender(e, c, true, u, []);
    this.prender(e, c, false, v, []);
    this.cotar(e, op.restringir(e, { tipo: "diametro", a: g.id, valor: 2 * r } as never), 2 * r, "diametro");
  }
  /** Contorno fechado: círculo, retângulo (com cantos), polígono cotado ou, se for curvo, preso no lugar. */
  contorno(e: FeatureEsboco, pts: P2[]) {
    const c = circuloDe(pts);
    if (c) return this.circulo(e, ...c);
    const cantos = arredondadoDe(pts);
    if (!cantos && pts.length > MAX_COTADOS) return this.preso(e, pts);
    const cp = cantos?.pontos ?? pts, ids = cp.map(([x, y]) => op.ponto(e, { x, y })), n = cp.length;
    ids.forEach((id, i) => op.linha(e, id, ids[(i + 1) % n]));
    // cada coordenada é presa uma vez: por horizontal/vertical com o vizinho já preso ou por cota
    for (const h of [true, false]) {
      const k = h ? 0 : 1, presos: { id: string; v: number }[] = [];
      cp.forEach((p, i) => {
        const j = i > 0 && Math.abs(cp[i - 1][k] - p[k]) < IGUAL ? i - 1 : i === n - 1 && Math.abs(cp[0][k] - p[k]) < IGUAL ? 0 : -1;
        if (j < 0) return this.prender(e, ids[i], h, p[k], presos);
        op.restringir(e, { tipo: h ? "vertical" : "horizontal", a: ids[j], b: ids[i] } as never);
        this.forma += `=${j}`;
      });
    }
    if (!cantos) return;
    const antes = new Set(e.restricoes.map((r) => r.id));
    if (op.filetesEsboco(e, ids, cantos.raio, true, true).falharam.length) throw new ErroReceita("um canto arredondado não cabe no contorno.");
    const r = e.restricoes.find((x) => !antes.has(x.id) && x.tipo === "raio");
    if (r) this.cotar(e, r.id, cantos.raio, "raio");
  }
  preso(e: FeatureEsboco, pts: P2[]) {
    const ids = pts.map(([x, y]) => op.ponto(e, { x, y }));
    ids.forEach((id, i) => { op.linha(e, id, ids[(i + 1) % ids.length]); op.restringir(e, { tipo: "fixo", a: id, x: pts[i][0], y: pts[i][1] } as never); });
    this.fixos.push(...pts.flat());
    this.forma += `preso${pts.length}`;
  }
  /** Extrusão ao longo de um eixo, de `de` até `ate`, com os contornos nas coordenadas da receita. */
  extrusao(nome: string, eixo: "x" | "y" | "z", de: number, ate: number, contornos: P2[][]) {
    const [a, b] = de < ate ? [de, ate] : [ate, de];
    const e = this.esboco(({ x: "YZ", y: "XZ", z: "XY" } as const)[eixo], 0, nome);
    // medido no kernel: no plano YZ, u = −Z e v = Y; no XZ, u = X e v = −Z; os dois extrudam para o lado positivo do eixo
    const noPlano = ([a, b]: P2): P2 => (eixo === "x" ? [-b, a] : eixo === "y" ? [a, -b] : [a, b]);
    for (const c of contornos) this.contorno(e, c.map(noPlano));
    const f = this.recurso<FeatureExtrusao>("extrusao", nome, { esboco: e.id, plano: (e.suporte as { plano: "XY" }).plano, profundidade: b - a, operacao: "adicionar", mesclar: true });
    this.campo(f, "profundidade", b - a);
    if (Math.abs(a) < IGUAL) { this.forma += "0"; return; }
    f.de = { tipo: "deslocamento", dist: Math.abs(a), inverter: a < 0 };
    this.campo(f, "de.dist", a);
  }
}

/** Centro e raio, se os pontos forem os de um círculo facetado. */
function circuloDe(p: P2[]): [number, number, number] | null {
  if (p.length < 6) return null;
  const u = p.reduce((s, q) => s + q[0], 0) / p.length, v = p.reduce((s, q) => s + q[1], 0) / p.length;
  const r = Math.hypot(p[0][0] - u, p[0][1] - v), lado = 2 * r * Math.sin(Math.PI / p.length);
  const certo = p.every((q, i) => { const s = p[(i + 1) % p.length]; return Math.abs(Math.hypot(q[0] - u, q[1] - v) - r) < 1e-6 && Math.abs(Math.hypot(s[0] - q[0], s[1] - q[1]) - lado) < 1e-6; });
  return certo ? [u, v, r] : null;
}

/** Cantos vivos e raio, se os pontos forem os de `retangulo(…, raio)`. */
function arredondadoDe(p: P2[]): { pontos: P2[]; raio: number } | null {
  if (p.length < 12) return null;
  const us = p.map((q) => q[0]), vs = p.map((q) => q[1]);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const c = [(u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2] as const, raio = v1 - Math.max(...p.filter((q) => u1 - q[0] < IGUAL).map((q) => q[1]));
  if (!(raio > IGUAL && raio < Math.min(c[2], c[3]) - 1e-6)) return null;
  const q = retangulo(...c, raio);
  return q.length === p.length && q.every((x) => p.some((y) => Math.hypot(x[0] - y[0], x[1] - y[1]) < 1e-6)) ? { pontos: retangulo(...c), raio } : null;
}

const EIXOS = ["x", "y", "z"] as const;

function montar(r: Receita): Peca & { equacoes: Record<string, string> } {
  const m = new Montador();
  const pas = r.pecas.filter((x) => x.p.tipo === "pa");
  for (const { nome, p } of r.pecas) {
    if (p.tipo === "caixa") {
      const [cx, cy, cz] = p.centro, [mx, my, mz] = p.meia;
      m.extrusao(nome, "y", cy - my, cy + my, [retangulo(cx, cz, mx, mz, p.raio)]);
    } else if (p.tipo === "extrusao") m.extrusao(nome, p.eixo, p.de, p.ate, [p.contorno, ...(p.furos ?? [])]);
    else if (p.tipo === "cilindro") cilindro(m, nome, p);
    else if (p.tipo === "revolucao") revolucao(m, nome, p);
  }
  if (pas.length) helice(m, pas.map((x) => x.p as Extract<Primitiva, { tipo: "pa" }>));
  return m;
}

function cilindro(m: Montador, nome: string, p: Extract<Primitiva, { tipo: "cilindro" }>) {
  const anda = [0, 1, 2].filter((i) => Math.abs(p.ate[i] - p.de[i]) > IGUAL);
  if (anda.length !== 1) throw new ErroReceita(`"${nome}" é um cilindro inclinado: a peça .wjcad só aceita cilindro ao longo de X, Y ou Z.`);
  const [i] = anda, [a, b] = [0, 1, 2].filter((k) => k !== i);
  const e = [p.de[i], p.ate[i]].sort((x, y) => x - y);
  // seis pontos bastam para o contorno ser reconhecido como círculo
  const c = Array.from({ length: 6 }, (_, k): P2 => [p.de[a] + p.raio * Math.cos((k * Math.PI) / 3), p.de[b] + p.raio * Math.sin((k * Math.PI) / 3)]);
  m.extrusao(nome, EIXOS[i], e[0], e[1], [c]);
}

function revolucao(m: Montador, nome: string, p: Extract<Primitiva, { tipo: "revolucao" }>) {
  const [ox, oy, oz] = p.origem ?? [0, 0, 0], emX = p.eixo === "x", fora = emX ? oy : ox;
  const e = m.esboco("XY", oz, nome);
  m.contorno(e, p.perfil.map(([t, r]): P2 => (emX ? [ox + t, oy + r] : [ox + r, oy + t])));
  let eixo: Referencia = { tipo: "eixo", id: emX ? "X" : "Y" };
  if (Math.abs(fora) > IGUAL || Math.abs(oz) > IGUAL) {
    // linha de centro: o eixo passa fora da origem
    const t = p.perfil.map((q) => q[0]), fim = (s: number): P2 => (emX ? [ox + s, oy] : [ox, oy + s]);
    const geo = m.linhaDeCentro(e, [fim(Math.min(...t) - 1), fim(Math.max(...t) + 1)], emX);
    eixo = { tipo: "linhaEsboco", esboco: e.id, geo };
  }
  m.recurso<FeatureRevolucao>("revolucao", nome, { esboco: e.id, plano: "XY", eixo, angulo: 360, operacao: "adicionar", mesclar: true });
}

/** Uma pá por seções (loft) e as outras pelo padrão circular no eixo X. */
function helice(m: Montador, pas: Extract<Primitiva, { tipo: "pa" }>[]) {
  const n = pas.length, p = pas[0];
  const iguais = pas.every((q, i) => Math.abs(q.angulo - (360 * i) / n) < 1e-6 && JSON.stringify({ ...q, angulo: 0 }) === JSON.stringify({ ...p, angulo: 0 }));
  if (!iguais) throw new ErroReceita("as pás precisam ser iguais, igualmente espaçadas e com a primeira em +Y.");
  const perfis = p.cordas.map(([f], i): Referencia => {
    const e = m.esboco("XZ", f * p.raio, `Pá, seção ${i + 1}`);
    m.preso(e, secaoDaPa(p, i).map(([x, z]): P2 => [x, -z]));
    return { tipo: "esboco", id: e.id };
  });
  const pa = m.recurso<FeatureLoft>("loft", "Pá", { perfis, operacao: "adicionar", mesclar: true });
  if (n < 2) return;
  const c = m.recurso<FeaturePadraoCircular>("padraoCircular", "Pás", { recursos: [pa.id], eixo: { tipo: "eixo", id: "X" }, igual: true, angulo: 360, instancias: n });
  m.campo(c, "instancias", n);
}

// ---------- variáveis ----------

/** Uma medida da ficha que se pode mexer. */
interface Botao { nome: string; rotulo: string; v: number; passo: number; por(r: Registro, v: number): void }

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function botoesDe(r: Registro): Botao[] {
  const b: Botao[] = [];
  for (const [k, c] of Object.entries(CAMPOS[r.categoria])) {
    const v = c.unidade === "mm" || k === "pas" ? numero(r, k) : undefined;
    if (v === undefined) continue;
    b.push({
      nome: maiuscula(k), rotulo: c.rotulo, v, passo: k === "pas" ? 1 : Math.max(1e-3, Math.abs(v) / 128),
      por: (x, w) => { for (const q of [x.p[k]].flat() as { v: unknown }[]) if (typeof q?.v === "number") q.v = w; },
    });
  }
  r.furos?.v.forEach((f, i) => (["x", "y", "z", "d"] as const).forEach((k) => b.push({
    nome: `Furo${i + 1}${k.toUpperCase()}`, rotulo: `Furo ${i + 1}, ${k}`, v: f[k], passo: 1 / 64, por: (x, w) => { x.furos!.v[i][k] = w; },
  })));
  return b;
}

/** A ficha com outras medidas (as chaves são os nomes das variáveis). */
export function fichaCom(r: Registro, valores: Record<string, number>): Registro {
  const x = structuredClone(r);
  for (const b of botoesDe(r)) if (valores[b.nome] !== undefined) b.por(x, valores[b.nome]);
  return x;
}

const texto = (x: number) => String(Number(x.toFixed(6)));

/** "c·nome" com o coeficiente em fração simples quando houver ("Comprimento/2"). */
function termo(c: number, nome: string): string {
  const s = c < 0 ? "-" : "+", a = Math.abs(c);
  for (let q = 1; q <= 24; q++) {
    const n = Math.round(a * q);
    if (n && Math.abs(a - n / q) < 1e-7) return `${s}${nome}${n > 1 ? `*${n}` : ""}${q > 1 ? `/${q}` : ""}`;
  }
  return `${s}${nome}*${a.toFixed(9)}`;
}

/** Peça .wjcad da ficha; `falta` = rótulos das medidas sem as quais não há forma. Medidas que se contradizem: `ErroReceita`. */
export function documentoDoComponente(r: Registro): DocumentoDoComponente | { falta: string[] } {
  const gerar = GERADORES[r.categoria];
  if (!gerar) throw new ErroReceita(`a categoria "${r.categoria}" ainda não tem gerador.`);
  const receita = gerar(r);
  if (!ehReceita(receita)) return receita;
  malhaDaReceita(receita); // o que a tela recusa (furo que sai da aba…) a peça também recusa, com o mesmo texto
  const peca = montar(receita), base = peca.medidas.map((m) => m.v);
  const provar = (valores: Record<string, number>): Peca | null => {
    try {
      const x = gerar(fichaCom(r, valores));
      const p = ehReceita(x) ? montar(x) : null;
      return p && p.forma === peca.forma && p.medidas.length === base.length ? p : null;
    } catch (e) {
      if (e instanceof ErroReceita) return null; // a medida mexida não cabe na forma
      throw e;
    }
  };
  const perto = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);

  const ligadas: { b: Botao; c: number[] }[] = [], semLigacao: string[] = [];
  for (const b of botoesDe(r)) {
    const mais = provar({ [b.nome]: b.v + b.passo }), menos = provar({ [b.nome]: b.v - b.passo }), outro = mais ?? menos;
    // sem reagir nem para cima nem para baixo, a medida não é da forma
    if (mais && menos && [mais, menos].every((p) => perto(p.medidas.map((m) => m.v), base) && perto(p.fixos, peca.fixos))) continue;
    const c = outro ? outro.medidas.map((m, i) => (m.v - base[i]) / (outro === mais ? b.passo : -b.passo)) : [];
    const segue = (p: Peca | null, valores: { c: number[]; d: number }[]) =>
      !!p && perto(p.fixos, peca.fixos) && perto(p.medidas.map((m) => m.v), base.map((v, i) => v + valores.reduce((s, x) => s + x.c[i] * x.d, 0)));
    // junto com as já ligadas, para pegar produto entre medidas
    const todas = [...ligadas, { b, c }];
    const junto = provar(Object.fromEntries(todas.map((x) => [x.b.nome, x.b.v + x.b.passo])));
    if (segue(mais, [{ c, d: b.passo }]) && segue(menos, [{ c, d: -b.passo }]) && segue(junto, todas.map((x) => ({ c: x.c, d: x.b.passo })))) ligadas.push({ b, c });
    else semLigacao.push(b.rotulo);
  }

  peca.medidas.forEach((m, i) => {
    const s = m.v < 0 ? -1 : 1, usa = ligadas.filter((x) => Math.abs(x.c[i]) > 1e-7);
    if (!usa.length) return;
    const resto = s * (m.v - usa.reduce((t, x) => t + x.c[i] * x.b.v, 0));
    const t = usa.map((x) => termo(s * x.c[i], x.b.nome)).join("") + (Math.abs(resto) > 1e-6 ? (resto > 0 ? "+" : "") + texto(resto) : "");
    m.ligar(`=${t.replace(/^\+/, "")}`);
  });

  const doc: Documento = {
    ...documentoVazio(), nome: `${r.fabricante} ${r.modelo}`.trim(), features: peca.features,
    variaveis: ligadas.map(({ b }) => ({ nome: b.nome, expr: texto(b.v) })), equacoes: peca.equacoes,
    propriedades: propriedadesDe(r, receita, semLigacao),
  };
  conferirEquacoes(doc);
  return { doc, ligadas: ligadas.map((x) => x.b.nome), semLigacao };
}

/** As expressões têm de devolver as medidas de partida. */
function conferirEquacoes(doc: Documento) {
  const x = structuredClone(doc), { erros } = aplicarEquacoes(x);
  const cotas = (d: Documento) => d.features.flatMap((f) => (f.tipo === "esboco" ? f.restricoes.map((r) => ("valor" in r ? r.valor : 0)) : f.tipo === "extrusao" ? [f.profundidade, f.de?.dist ?? 0] : []));
  const a = cotas(doc), b = cotas(x);
  if (erros.length || a.some((v, i) => !(Math.abs(v - b[i]) < 1e-5))) throw new Error(`Equação que não devolve a medida em "${doc.nome}": ${erros.join(", ")}`);
}

function propriedadesDe(r: Registro, receita: Receita, semLigacao: string[]): Record<string, string> {
  const campos = CAMPOS[r.categoria], massa = numero(r, "massa");
  const aprox = Object.entries(campos).filter(([k]) => ([r.p[k]].flat() as { aprox?: true }[]).some((v) => v && typeof v === "object" && v.aprox)).map(([, c]) => c.rotulo);
  const ilustrativas = receita.pecas.filter((p) => p.ilustrativa).map((p) => p.nome);
  return {
    Fabricante: r.fabricante, Modelo: r.modelo, "Código": r.codigo ?? "",
    "Massa da ficha (g)": massa === undefined ? "" : String(massa).replace(".", ","),
    Registro: r.id, "Revisão": String(r.revisao), Estado: r.estado,
    Fontes: r.fontes.map((f) => [f.url ?? f.titulo, f.data].filter(Boolean).join(" · ")).join("; "),
    "Medidas aproximadas": [...aprox, ...ilustrativas].join("; "),
    "Medidas sem variável": semLigacao.join("; "),
  };
}
