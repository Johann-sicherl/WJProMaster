// WJCalcEng — calculadoras de álgebra, matrizes e física (motor puro, testado em
// scripts/teste-calceng.ts). Cada calculadora declara os campos e resolve com os PASSOS da
// resolução (como no caderno), os resultados em destaque e, quando ajuda, um gráfico em SVG.
// A interface (main.ts) só desenha os campos e o resultado. Unidades SI na física.

export type Matriz = number[][];
export type Valor = number | string | Matriz;
export type Valores = Record<string, Valor>;

interface CampoBase {
  id: string;
  rotulo: string;
  /** Só aparece quando a função diz (ex.: campo de um modo). */
  mostrarSe?: (v: Valores) => boolean;
}
export type Campo =
  | (CampoBase & { tipo: "numero"; padrao: number; unidade?: string })
  | (CampoBase & { tipo: "opcao"; opcoes: [string, string][]; padrao: string })
  /** Matriz editável; `colunas: "aumentada"` = linhas + 1 (sistema com a coluna dos termos independentes). */
  | (CampoBase & { tipo: "matriz"; padrao: Matriz; linhas: [number, number]; colunas: [number, number] | "aumentada"; cabecalhos?: (c: number, total: number) => string })
  /** Expressão digitada (teclado matemático + pré-visualização). `equacao` aceita "="; `opcional` aceita vazio. */
  | (CampoBase & { tipo: "expressao"; padrao: string; equacao?: boolean; opcional?: boolean; dica?: string });

export interface Passo {
  titulo: string;
  linhas?: string[];
  /** Matriz mostrada no passo; `barra` = coluna onde fica o traço da matriz aumentada. */
  matriz?: { m: string[][]; barra?: number };
  /** As mesmas linhas como fórmulas em HTML (geradas pelo motor de expressões; a tela prefere estas). */
  html?: string[];
}
export interface Resultado {
  destaques: [string, string][];
  passos: Passo[];
  avisos: string[];
  /** Valores numéricos (para os testes e para copiar). */
  numeros: Record<string, number>;
  /** Texto de resultado (ex.: conjunto solução). */
  textos: Record<string, string>;
  svg?: string;
  /** Resposta principal como fórmula em HTML (mostrada grande, no topo). */
  formula?: string;
}
export interface DefCalculadora {
  id: string;
  /** Forma geral mostrada no topo (ex.: "a·x + b = c·x + d"). */
  forma: string;
  campos: Campo[];
  resolver: (v: Valores) => Resultado;
}

// ---------------------------------------------------------------------------------------------
// números

const SOBRE = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** Número em pt-BR: até 4 casas, ou as que faltarem para 4 algarismos significativos (0,0001496); notação científica nos muito
 * grandes/pequenos. Pedindo menos de 4 casas (eixo de gráfico), valem as pedidas. */
export function fmt(v: number, casas = 4): string {
  if (!Number.isFinite(v)) return v > 0 ? "+∞" : v < 0 ? "−∞" : "—";
  const a = Math.abs(v);
  if (a < 1e-12) return "0";
  if (a < 1e-4 || a >= 1e12) return cientifico(v);
  const precisas = casas < 4 ? casas : Math.max(casas, 3 - Math.floor(Math.log10(a)));
  return v.toLocaleString("pt-BR", { maximumFractionDigits: precisas }).replace(/^-/, "−");
}
function cientifico(v: number): string {
  // o expoente sai já do número arredondado: 9,9999 × 10⁻⁵ é 1 × 10⁻⁴, não 10 × 10⁻⁵
  const [m, e] = v.toExponential(3).split("e");
  return `${Number(m).toLocaleString("pt-BR", { maximumFractionDigits: 3 }).replace(/^-/, "−")} × 10${e[0] === "-" ? "⁻" : ""}${e.slice(1).split("").map((d) => SOBRE[+d]).join("")}`;
}
/** Como `fmt`, mas "0" só para zero de verdade: nos sistemas a sobra de arredondamento já foi zerada. */
const fmtS = (v: number) => (v !== 0 && Math.abs(v) < 1e-12 ? cientifico(v) : fmt(v));
/**
 * Fração p/q (q ≤ 1000) quando o número é uma, senão null: igual a ele dentro do arredondamento de uma conta curta, e não por
 * coincidência (perto de um número grande há sempre alguma fração; ali só vale a de denominador pequeno, ou a de um decimal exato).
 */
export function fracao(v: number): string | null {
  if (!Number.isFinite(v) || Math.abs(v - Math.round(v)) < 1e-9) return null;
  const alvo = Math.abs(v), folga = 8 * Number.EPSILON * alvo, decimal = Number(v.toPrecision(14)) === v;
  let h0 = 1, h1 = 0, k0 = 0, k1 = 1, x = alvo;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(x);
    [h0, h1] = [a * h0 + h1, h0];
    [k0, k1] = [a * k0 + k1, k0];
    if (k0 > 1000) return null;
    if (Math.abs(alvo - h0 / k0) <= folga) return k0 * k0 * folga < 1e-4 || (decimal && h0 / k0 === alvo) ? `${v < 0 ? "−" : ""}${h0}/${k0}` : null;
    x = 1 / (x - a);
    if (!Number.isFinite(x)) return null;
  }
  return null;
}
/** Número com a fração ao lado quando for exata: "2,5 (= 5/2)". */
export const nf = (v: number) => {
  const f = fracao(v);
  return f ? `${fmt(v)} (= ${f})` : fmt(v);
};
/** Número entre parênteses se negativo (para substituir em fórmulas). */
const p = (v: number) => (v < 0 ? `(${fmt(v)})` : fmt(v));
const num = (v: Valor | undefined, padrao = 0) => (typeof v === "number" && Number.isFinite(v) ? v : padrao);
const txt = (v: Valor | undefined, padrao: string) => (typeof v === "string" ? v : padrao);
const RAD = Math.PI / 180;
const quase0 = (v: number, escala = 1) => Math.abs(v) < 1e-10 * Math.max(1, escala);
const novo = (): Resultado => ({ destaques: [], passos: [], avisos: [], numeros: {}, textos: {} });
const matrizTexto = (m: Matriz) => m.map((l) => l.map((x) => fmt(x)));
const matrizTextoS = (m: Matriz) => m.map((l) => l.map(fmtS));
const pS = (v: number) => (v < 0 ? `(${fmtS(v)})` : fmtS(v));
const nfS = (v: number) => (Math.abs(v) < 1e-12 ? fmtS(v) : nf(v));
/** Soma das parcelas; vira 0 quando só sobra o arredondamento delas (a folga acompanha o tamanho das parcelas). */
function somaLimpa(...parcelas: number[]): number {
  const s = parcelas.reduce((a, b) => a + b, 0);
  return Math.abs(s) <= 4e-15 * parcelas.reduce((a, b) => a + Math.abs(b), 0) ? 0 : s;
}

/** Erro que um número digitado já traz da conversão para binário (relativo): nenhum se for inteiro. */
const erroDig = (x: number) => (Number.isSafeInteger(x) ? 0 : Number.EPSILON);
/** x − y de números digitados; 0 quando a diferença cabe no erro com que eles foram guardados. */
function diferenca(x: number, y: number): number {
  const d = x - y;
  return Math.abs(d) <= erroDig(x) * Math.abs(x) + erroDig(y) * Math.abs(y) ? 0 : d;
}

/** Matriz r×c a partir do valor guardado (completa com zeros). */
export function matrizDe(v: Valor | undefined, r: number, c: number): Matriz {
  const m = Array.isArray(v) ? v : [];
  return Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => num(m[i]?.[j], 0)));
}

/** Polinômio de 1º grau legível: "2·x + 3", "−x − 5" (só some o coeficiente que é zero mesmo). */
function termos(pares: [number, string][]): string {
  const t = pares.filter(([c]) => c !== 0);
  if (!t.length) return "0";
  return t.map(([c, v], i) => {
    const s = c < 0 ? "−" : "+";
    const a = Math.abs(c);
    const corpo = v ? `${a === 1 ? "" : `${fmtS(a)}·`}${v}` : fmtS(a);
    return i === 0 ? (c < 0 ? `−${corpo}` : corpo) : ` ${s} ${corpo}`;
  }).join("");
}

// ---------------------------------------------------------------------------------------------
// gráfico de função (SVG puro)

/** Mais curvas (com cor e nome) e área sob a curva principal entre a e b (integral definida). */
export interface ExtrasGrafico {
  curvas?: { f: (x: number) => number; cor: string; nome: string }[];
  area?: [number, number];
  nome?: string;
}

export function grafico(f: (x: number) => number, x0: number, x1: number, marcas: { x: number; y: number; rotulo: string }[], faixas: [number, number][] = [], extras: ExtrasGrafico = {}): string {
  const W = 420, H = 240, m = 28;
  const n = 200;
  const amostrar = (g: (x: number) => number) => Array.from({ length: n + 1 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / n;
    return [x, g(x)] as [number, number];
  });
  const pts = amostrar(f);
  const outras = (extras.curvas ?? []).map((c) => ({ ...c, pts: amostrar(c.f) }));
  // escala vertical robusta: ignora picos (assíntotas) pelos percentis
  const todos = [...pts, ...outras.flatMap((c) => c.pts)].map((q) => q[1]).filter(Number.isFinite).sort((a, b) => a - b);
  const corte = (q: number) => todos[Math.min(todos.length - 1, Math.max(0, Math.round(q * (todos.length - 1))))];
  const ys = todos.length ? [corte(0.02), corte(0.98), ...marcas.map((q) => q.y), 0].filter(Number.isFinite) : [0, 1];
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y1 - y0 < 1e-9) {
    y0 -= 1;
    y1 += 1;
  }
  const folga = (y1 - y0) * 0.08;
  y0 -= folga;
  y1 += folga;
  const X = (x: number) => m + ((x - x0) / (x1 - x0)) * (W - 2 * m);
  const Y = (y: number) => H - m - ((y - y0) / (y1 - y0)) * (H - 2 * m);
  const Yc = (y: number) => Math.max(m - 40, Math.min(H - m + 40, Y(y)));
  const linha = (ps: [number, number][]) => {
    // quebra a linha onde a função não existe ou salta (assíntota)
    const trechos: string[][] = [[]];
    ps.forEach(([x, y], i) => {
      const salto = i > 0 && Number.isFinite(ps[i - 1][1]) && Math.abs(y - ps[i - 1][1]) > (y1 - y0) * 3;
      if (!Number.isFinite(y) || salto) trechos.push([]);
      if (Number.isFinite(y)) trechos[trechos.length - 1].push(`${X(x).toFixed(1)},${Yc(y).toFixed(1)}`);
    });
    return trechos.filter((t) => t.length > 1);
  };
  let s = `<svg viewBox="0 0 ${W} ${H}" class="ce-grafico" role="img" aria-label="Gráfico"><defs><clipPath id="ce-clip"><rect x="${m}" y="${m - 6}" width="${W - 2 * m}" height="${H - 2 * m + 12}"/></clipPath></defs>`;
  if (extras.area) {
    const [a, b] = extras.area;
    const k = 80;
    const ps = Array.from({ length: k + 1 }, (_, i) => a + ((b - a) * i) / k).map((x) => [x, f(x)] as [number, number]).filter((q) => Number.isFinite(q[1]));
    if (ps.length > 1) s += `<polygon clip-path="url(#ce-clip)" fill="rgba(47,127,208,.22)" points="${X(ps[0][0]).toFixed(1)},${Y(0).toFixed(1)} ${ps.map(([x, y]) => `${X(x).toFixed(1)},${Yc(y).toFixed(1)}`).join(" ")} ${X(ps[ps.length - 1][0]).toFixed(1)},${Y(0).toFixed(1)}"/>`;
  }
  for (const [a, b] of faixas) {
    const xa = X(Math.max(a, x0)), xb = X(Math.min(b, x1));
    if (xb > xa) s += `<rect x="${xa.toFixed(1)}" y="${m}" width="${(xb - xa).toFixed(1)}" height="${H - 2 * m}" fill="rgba(46,139,87,.14)"/>`;
  }
  // eixos
  if (y0 <= 0 && y1 >= 0) s += `<line x1="${m}" x2="${W - m}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#9aa6b2"/>`;
  if (x0 <= 0 && x1 >= 0) s += `<line y1="${m}" y2="${H - m}" x1="${X(0).toFixed(1)}" x2="${X(0).toFixed(1)}" stroke="#9aa6b2"/>`;
  s += `<text x="${W - m + 4}" y="${(y0 <= 0 && y1 >= 0 ? Y(0) : H - m) + 4}" class="eixo">x</text>`;
  s += `<text x="${W - m - 20}" y="${H - 8}" class="eixo">${fmt(x1, 2)}</text><text x="${m}" y="${H - 8}" class="eixo">${fmt(x0, 2)}</text>`;
  for (const c of outras) for (const t of linha(c.pts)) s += `<polyline clip-path="url(#ce-clip)" fill="none" stroke="${c.cor}" stroke-width="2" stroke-dasharray="${c.cor === "#2e8b57" ? "6 4" : "none"}" points="${t.join(" ")}"/>`;
  for (const t of linha(pts)) s += `<polyline clip-path="url(#ce-clip)" fill="none" stroke="#2f7fd0" stroke-width="2.2" points="${t.join(" ")}"/>`;
  if (outras.length) {
    const leg = [{ cor: "#2f7fd0", nome: extras.nome ?? "f" }, ...outras];
    s += leg.map((c, i) => `<line x1="${m + 4 + i * 92}" x2="${m + 22 + i * 92}" y1="14" y2="14" stroke="${c.cor}" stroke-width="2.4"/><text x="${m + 26 + i * 92}" y="18" class="eixo">${c.nome}</text>`).join("");
  }
  for (const q of marcas) {
    if (q.x < x0 || q.x > x1) continue;
    s += `<circle cx="${X(q.x).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="4" fill="#e07a10"/><text x="${(X(q.x) + 6).toFixed(1)}" y="${(Y(q.y) - 6).toFixed(1)}" class="marca">${q.rotulo}</text>`;
  }
  return `${s}</svg>`;
}

// ---------------------------------------------------------------------------------------------
// álgebra

const eq1: DefCalculadora = {
  id: "eq1",
  forma: "a·x + b = c·x + d",
  campos: [
    { id: "a", rotulo: "a", tipo: "numero", padrao: 2 },
    { id: "b", rotulo: "b", tipo: "numero", padrao: 3 },
    { id: "c", rotulo: "c", tipo: "numero", padrao: 0 },
    { id: "d", rotulo: "d", tipo: "numero", padrao: 11 },
  ],
  resolver(v) {
    const r = novo();
    const a = num(v.a), b = num(v.b), c = num(v.c), d = num(v.d);
    const k = diferenca(a, c), rhs = diferenca(d, b);
    r.passos.push({ titulo: "Equação", linhas: [`${termos([[a, "x"], [b, ""]])} = ${termos([[c, "x"], [d, ""]])}`] });
    r.passos.push({ titulo: "Termos com x de um lado, números do outro", linhas: [`(${fmtS(a)} − ${pS(c)})·x = ${fmtS(d)} − ${pS(b)}`, `${fmtS(k)}·x = ${fmtS(rhs)}`] });
    if (k === 0) {
      const inf = rhs === 0;
      r.passos.push({ titulo: "Coeficiente de x é zero", linhas: [inf ? "0 = 0 vale para qualquer x." : `0 = ${fmtS(rhs)} é impossível.`] });
      r.destaques.push(["Solução", inf ? "S = ℝ (infinitas soluções)" : "S = ∅ (sem solução)"]);
      r.textos.solucao = inf ? "R" : "vazio";
      return r;
    }
    const x = rhs / k;
    r.passos.push({ titulo: "Dividir pelo coeficiente de x", linhas: [`x = ${fmtS(rhs)} / ${pS(k)} = ${nfS(x)}`] });
    r.passos.push({ titulo: "Verificação", linhas: [`${fmtS(a)}·${pS(x)} + ${pS(b)} = ${fmtS(somaLimpa(a * x, b))}`, `${fmtS(c)}·${pS(x)} + ${pS(d)} = ${fmtS(somaLimpa(c * x, d))}`] });
    r.destaques.push(["x", nfS(x)]);
    r.numeros.x = x;
    return r;
  },
};

/** x·y e o que o arredondamento do produto deixou de fora (a soma dos dois é exata). */
function produtoExato(x: number, y: number): [number, number] {
  const partir = (v: number) => {
    const q = 134217729 * v, alto = q - (q - v);
    return [alto, v - alto];
  };
  const xy = x * y, [xa, xb] = partir(x), [ya, yb] = partir(y);
  const resto = xb * yb - (xy - xa * ya - xb * ya - xa * yb);
  return [xy, Number.isFinite(resto) ? resto : 0];
}
/**
 * Raízes reais de a·x² + b·x + c (ordem crescente) e Δ. Δ só é zero quando cabe no erro com que a, b e c
 * foram guardados (com inteiros, só quando é zero mesmo). A raiz menor sai de c / q, sem subtrair números quase iguais.
 */
function raizes2(a: number, b: number, c: number) {
  const [bb, e1] = produtoExato(b, b), [ac4, e2] = produtoExato(4 * a, c);
  const delta = bb - ac4 + (e1 - e2);
  if (Math.abs(delta) <= 2 * erroDig(b) * bb + (erroDig(a) + erroDig(c)) * Math.abs(ac4)) return { delta: 0, r: [-b / (2 * a) + 0] };
  if (delta < 0) return { delta, r: [] as number[] };
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(delta)) / 2;
  return { delta, r: [q / a, c / q + 0].sort((x, y) => x - y) };
}

const eq2: DefCalculadora = {
  id: "eq2",
  forma: "a·x² + b·x + c = 0",
  campos: [
    { id: "a", rotulo: "a", tipo: "numero", padrao: 1 },
    { id: "b", rotulo: "b", tipo: "numero", padrao: -5 },
    { id: "c", rotulo: "c", tipo: "numero", padrao: 6 },
  ],
  resolver(v) {
    const a = num(v.a), b = num(v.b), c = num(v.c);
    if (a === 0) {
      const r = eq1.resolver({ a: b, b: c, c: 0, d: 0 });
      r.avisos.unshift("a = 0: a equação é do 1º grau (b·x + c = 0).");
      return r;
    }
    const r = novo();
    r.passos.push({ titulo: "Equação", linhas: [`${termos([[a, "x²"], [b, "x"], [c, ""]])} = 0`] });
    const { delta, r: rs } = raizes2(a, b, c);
    r.passos.push({ titulo: "Discriminante (Δ)", linhas: ["Δ = b² − 4·a·c", `Δ = ${pS(b)}² − 4·${pS(a)}·${pS(c)} = ${nfS(delta)}`] });
    r.numeros.delta = delta;
    const xv = -b / (2 * a) + 0, yv = -delta / (4 * a) + 0;
    if (rs.length === 2) {
      const sd = Math.sqrt(delta), [m1, m2] = rs.map(Math.abs);
      const menor = Math.min(m1, m2) > 1e-4 * Math.max(m1, m2) || c === 0 ? null : m1 < m2 ? 0 : 1;
      r.passos.push({ titulo: "Fórmula de Bhaskara: x = (−b ± √Δ) / (2·a)", linhas: [`√Δ = ${nfS(sd)}`, `x₁ = (${fmtS(-b)} ${a > 0 ? "−" : "+"} ${fmtS(sd)}) / ${pS(2 * a)} = ${nfS(rs[0])}`, `x₂ = (${fmtS(-b)} ${a > 0 ? "+" : "−"} ${fmtS(sd)}) / ${pS(2 * a)} = ${nfS(rs[1])}`, ...(menor === null ? [] : [`x${"₁₂"[menor]} é muito menor que x${"₁₂"[1 - menor]}: para não perder algarismos na subtração, ela sai do produto das raízes, x${"₁₂"[menor]} = c / (a·x${"₁₂"[1 - menor]}).`])] });
      r.destaques.push(["x₁", nfS(rs[0])], ["x₂", nfS(rs[1])]);
      r.numeros.x1 = rs[0];
      r.numeros.x2 = rs[1];
      r.passos.push({ titulo: "Forma fatorada", linhas: [`${fmtS(a)}·(x − ${pS(rs[0])})·(x − ${pS(rs[1])}) = 0`] });
    } else if (rs.length === 1) {
      r.passos.push({ titulo: "Δ = 0: uma raiz dupla", linhas: [`x = −b / (2·a) = ${fmtS(-b)} / ${fmtS(2 * a)} = ${nfS(rs[0])}`] });
      r.destaques.push(["x₁ = x₂", nfS(rs[0])]);
      r.numeros.x1 = r.numeros.x2 = rs[0];
    } else {
      const im = Math.sqrt(-delta) / Math.abs(2 * a);
      r.passos.push({ titulo: "Δ < 0: sem raízes reais", linhas: ["Raízes complexas: x = (−b ± i·√(−Δ)) / (2·a)", `x = ${nfS(xv)} ± ${nfS(im)}·i`] });
      r.destaques.push(["Raízes reais", "nenhuma (Δ < 0)"], ["Complexas", `${fmtS(xv)} ± ${fmtS(im)}·i`]);
      r.numeros.re = xv;
      r.numeros.im = im;
    }
    r.passos.push({ titulo: "Soma e produto das raízes", linhas: [`S = −b/a = ${nfS(-b / a)}`, `P = c/a = ${nfS(c / a)}`] });
    r.passos.push({ titulo: "Vértice da parábola", linhas: [`xv = −b / (2·a) = ${nfS(xv)}`, `yv = −Δ / (4·a) = ${nfS(yv)}`, a > 0 ? "a > 0: concavidade para cima (yv é o mínimo)." : "a < 0: concavidade para baixo (yv é o máximo)."] });
    r.destaques.push(["Vértice", `(${fmtS(xv)}; ${fmtS(yv)})`]);
    r.numeros.xv = xv;
    r.numeros.yv = yv;
    const meia = Math.max(rs.length === 2 ? (rs[1] - rs[0]) * 0.9 : 0, Math.sqrt(Math.abs(yv / a)) * 1.6, 2);
    r.svg = grafico((x) => a * x * x + b * x + c, xv - meia, xv + meia, [...rs.map((x, i) => ({ x, y: 0, rotulo: rs.length === 2 ? `x${i ? "₂" : "₁"}` : "x" })), { x: xv, y: yv, rotulo: "V" }]);
    return r;
  },
};

// ---------- sistemas e escalonamento ----------

const nomeVar = (j: number, n: number) => (n <= 3 ? ["x", "y", "z"][j] : `x${"₁₂₃₄₅₆₇₈"[j]}`);

interface Escalonado {
  m: Matriz;
  pivos: number[];
  passos: Passo[];
}

/**
 * Escalona a matriz aumentada. `jordan`: forma escalonada reduzida (pivôs = 1, zeros acima e abaixo)
 * com pivoteamento parcial; senão eliminação de Gauss clássica (zeros abaixo; troca só com pivô zero ou
 * desprezível na própria linha).
 * O que é zero não depende da unidade de cada linha ou coluna: cada elemento leva o limite do erro de
 * arredondamento das contas que o formaram (`erro`), e só vira 0 o que fica dentro dele.
 */
function escalonar(entrada: Matriz, jordan: boolean): Escalonado {
  const EPS = Number.EPSILON;
  const m = entrada.map((l) => [...l]);
  const erro = m.map((l) => l.map((x) => EPS * Math.abs(x)));
  const nl = m.length, nc = m[0].length - 1;
  const passos: Passo[] = [];
  const pivos: number[] = [];
  let linha = 0;
  for (let col = 0; col < nc && linha < nl; col++) {
    // tamanho do candidato a pivô dentro da própria linha
    const peso = m.map((l, i) => (i < linha || l[col] === 0 ? 0 : Math.abs(l[col]) / Math.max(...l.slice(0, nc).map(Math.abs))));
    const maior = Math.max(...peso);
    if (maior === 0) continue;
    const aptos = peso.flatMap((q, i) => (q > 0 && q >= 1e-6 * maior ? [i] : []));
    const piv = jordan ? aptos.reduce((a, i) => (Math.abs(m[i][col]) > Math.abs(m[a][col]) ? i : a)) : aptos[0];
    const ops: string[] = [];
    if (piv !== linha) {
      [m[piv], m[linha]] = [m[linha], m[piv]];
      [erro[piv], erro[linha]] = [erro[linha], erro[piv]];
      ops.push(`L${linha + 1} ↔ L${piv + 1}`);
    }
    if (jordan) {
      const d = m[linha][col], ed = erro[linha][col] / Math.abs(d);
      if (Math.abs(d - 1) > 4 * erro[linha][col]) {
        m[linha] = m[linha].map((x) => x / d);
        erro[linha] = erro[linha].map((e, j) => e / Math.abs(d) + (ed + EPS) * Math.abs(m[linha][j]));
        ops.push(`L${linha + 1} ← L${linha + 1} ÷ ${pS(d)}`);
      }
      m[linha][col] = 1;
      erro[linha][col] = 0;
    }
    for (let i = jordan ? 0 : linha + 1; i < nl; i++) {
      if (i === linha || m[i][col] === 0) continue;
      const d = m[linha][col], f = m[i][col] / d;
      const ef = (erro[i][col] + Math.abs(f) * erro[linha][col]) / Math.abs(d) + EPS * Math.abs(f);
      for (let j = 0; j <= nc; j++) {
        const y = m[linha][j], novoX = m[i][j] - f * y;
        erro[i][j] += Math.abs(f) * erro[linha][j] + ef * Math.abs(y) + EPS * (Math.abs(f * y) + Math.abs(novoX));
        const zero = j === col || Math.abs(novoX) <= 4 * erro[i][j];
        m[i][j] = zero ? 0 : novoX;
      }
      erro[i][col] = 0;
      const ff = fracao(f);
      ops.push(`L${i + 1} ← L${i + 1} − ${ff ? (f < 0 ? `(${ff})` : ff) : pS(f)}·L${linha + 1}`);
    }
    pivos.push(col);
    if (ops.length) passos.push({ titulo: `Coluna ${col + 1} (${nomeVar(col, nc)}): ${ops.join("; ")}`, matriz: { m: matrizTextoS(m), barra: nc } });
    linha++;
  }
  return { m, pivos, passos };
}

/** Classificação a partir da forma escalonada (nela, zero já é zero: ver `escalonar`). */
function classificar(e: Escalonado, n: number) {
  const nc = e.m[0].length - 1;
  if (e.m.some((l) => l[nc] !== 0 && l.slice(0, nc).every((x) => x === 0))) return { tipo: "SI" as const };
  return { tipo: e.pivos.length === n ? ("SPD" as const) : ("SPI" as const) };
}

const sistemas: DefCalculadora = {
  id: "sistemas",
  forma: "matriz aumentada [A | b] (até 6 equações)",
  campos: [
    {
      id: "m", rotulo: "Coeficientes e termos independentes", tipo: "matriz", linhas: [2, 6], colunas: "aumentada",
      padrao: [[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]],
      cabecalhos: (c, total) => (c === total - 1 ? "=" : nomeVar(c, total - 1)),
    },
  ],
  resolver(v) {
    const r = novo();
    const bruto = Array.isArray(v.m) ? v.m : [];
    const n = Math.min(6, Math.max(2, bruto.length || 3));
    const M = matrizDe(v.m, n, n + 1);
    r.passos.push({ titulo: "Sistema", linhas: M.map((l) => `${termos(l.slice(0, n).map((c, j) => [c, nomeVar(j, n)] as [number, string]))} = ${fmtS(l[n])}`) });
    r.passos.push({ titulo: "Matriz aumentada [A | b]", matriz: { m: matrizTextoS(M), barra: n } });
    const e = escalonar(M, true);
    r.passos.push(...e.passos);
    const c = classificar(e, n);
    r.textos.tipo = c.tipo;
    if (c.tipo === "SI") {
      r.passos.push({ titulo: "Linha 0 = número diferente de zero", linhas: ["O sistema é impossível (SI): não tem solução."] });
      r.destaques.push(["Classificação", "Sistema impossível (SI)"]);
      return r;
    }
    if (c.tipo === "SPD") {
      r.destaques.push(["Classificação", "Possível e determinado (SPD)"]);
      const sol = e.pivos.map((_, i) => e.m[i][n]);
      r.passos.push({ titulo: "Forma escalonada reduzida: leitura direta", linhas: sol.map((x, j) => `${nomeVar(j, n)} = ${nfS(x)}`) });
      sol.forEach((x, j) => {
        r.destaques.push([nomeVar(j, n), nfS(x)]);
        r.numeros[nomeVar(j, n)] = x;
      });
      return r;
    }
    const livres = Array.from({ length: n }, (_, j) => j).filter((j) => !e.pivos.includes(j));
    r.destaques.push(["Classificação", `Possível e indeterminado (SPI): ${livres.length} variável(is) livre(s)`]);
    r.passos.push({
      titulo: "Solução geral (variáveis livres: " + livres.map((j) => nomeVar(j, n)).join(", ") + ")",
      linhas: e.pivos.map((col, i) => `${nomeVar(col, n)} = ${termos([[e.m[i][n], ""], ...livres.map((j) => [-e.m[i][j], nomeVar(j, n)] as [number, string])])}`),
    });
    return r;
  },
};

/** Parcelas do determinante 3×3 (Sarrus): as três somadas e as três subtraídas. */
const parcelas3 = (m: Matriz): [number[], number[]] => [
  [m[0][0] * m[1][1] * m[2][2], m[0][1] * m[1][2] * m[2][0], m[0][2] * m[1][0] * m[2][1]],
  [m[0][2] * m[1][1] * m[2][0], m[0][0] * m[1][2] * m[2][1], m[0][1] * m[1][0] * m[2][2]],
];
/** Determinante 3×3: 0 quando só sobra o arredondamento das parcelas, seja qual for a unidade dos coeficientes. */
function det3(m: Matriz): number {
  const [pos, neg] = parcelas3(m);
  return somaLimpa(...pos, ...neg.map((x) => -x));
}
function sarrus(m: Matriz): string[] {
  const t = (i: number, j: number) => pS(m[i][j]);
  const pos = [`${t(0, 0)}·${t(1, 1)}·${t(2, 2)}`, `${t(0, 1)}·${t(1, 2)}·${t(2, 0)}`, `${t(0, 2)}·${t(1, 0)}·${t(2, 1)}`];
  const neg = [`${t(0, 2)}·${t(1, 1)}·${t(2, 0)}`, `${t(0, 0)}·${t(1, 2)}·${t(2, 1)}`, `${t(0, 1)}·${t(1, 0)}·${t(2, 2)}`];
  const [vp, vn] = parcelas3(m).map((q) => somaLimpa(...q));
  return [`(${pos.join(" + ")}) − (${neg.join(" + ")})`, `= ${fmtS(vp)} − ${pS(vn)} = ${fmtS(det3(m))}`];
}

const SISTEMA_3: Matriz = [[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]];

const cramer: DefCalculadora = {
  id: "cramer",
  forma: "sistema 3×3 pela regra de Cramer (determinantes por Sarrus)",
  campos: [{ id: "m", rotulo: "Coeficientes e termos independentes", tipo: "matriz", linhas: [3, 3], colunas: "aumentada", padrao: SISTEMA_3, cabecalhos: (c) => (c === 3 ? "=" : "xyz"[c]) }],
  resolver(v) {
    const r = novo();
    const M = matrizDe(v.m, 3, 4);
    const A = M.map((l) => l.slice(0, 3)), b = M.map((l) => l[3]);
    const D = det3(A);
    r.passos.push({ titulo: "Matriz dos coeficientes A", matriz: { m: matrizTextoS(A) } });
    r.passos.push({ titulo: "D = det A (Sarrus)", linhas: sarrus(A) });
    r.numeros.D = D;
    const nomes = ["x", "y", "z"];
    const Ds = [0, 1, 2].map((k) => {
      const Ak = A.map((l, i) => l.map((x, j) => (j === k ? b[i] : x)));
      const d = det3(Ak);
      r.passos.push({ titulo: `D${nomes[k]}: coluna de ${nomes[k]} trocada pelos termos independentes`, matriz: { m: matrizTextoS(Ak) }, linhas: sarrus(Ak) });
      r.numeros[`D${nomes[k]}`] = d;
      return d;
    });
    if (D === 0) {
      const todos0 = Ds.every((d) => d === 0);
      r.passos.push({ titulo: "D = 0: a regra de Cramer não decide", linhas: [todos0 ? "Dx = Dy = Dz = 0: o sistema pode ser indeterminado (SPI) ou impossível. Resolva por Gauss (calculadora Sistemas ou Gauss 3×3)." : "D = 0 e algum Dx, Dy ou Dz ≠ 0: sistema impossível (SI)."] });
      r.destaques.push(["D", "0"], ["Classificação", todos0 ? "SPI ou SI (use Gauss)" : "Sistema impossível (SI)"]);
      r.textos.tipo = todos0 ? "SPI?" : "SI";
      return r;
    }
    r.passos.push({ titulo: "Regra de Cramer", linhas: Ds.map((d, k) => `${nomes[k]} = D${nomes[k]} / D = ${fmtS(d)} / ${pS(D)} = ${nfS(d / D)}`) });
    r.destaques.push(["D", fmtS(D)]);
    Ds.forEach((d, k) => {
      r.destaques.push([nomes[k], nfS(d / D)]);
      r.numeros[nomes[k]] = d / D;
    });
    r.textos.tipo = "SPD";
    return r;
  },
};

const gauss: DefCalculadora = {
  id: "gauss",
  forma: "sistema 3×3 por eliminação de Gauss (escalonamento + retrossubstituição)",
  campos: [{ id: "m", rotulo: "Coeficientes e termos independentes", tipo: "matriz", linhas: [3, 3], colunas: "aumentada", padrao: SISTEMA_3, cabecalhos: (c) => (c === 3 ? "=" : "xyz"[c]) }],
  resolver(v) {
    const r = novo();
    const M = matrizDe(v.m, 3, 4);
    r.passos.push({ titulo: "Matriz aumentada [A | b]", matriz: { m: matrizTextoS(M), barra: 3 } });
    const e = escalonar(M, false);
    r.passos.push(...e.passos);
    const c = classificar(e, 3);
    r.textos.tipo = c.tipo;
    if (c.tipo !== "SPD") {
      r.passos.push({ titulo: "Matriz escalonada", linhas: [c.tipo === "SI" ? "Uma linha ficou 0 = número ≠ 0: sistema impossível (SI)." : "Sobrou uma linha 0 = 0: sistema possível e indeterminado (SPI). A solução geral está na calculadora Sistemas."] });
      r.destaques.push(["Classificação", c.tipo === "SI" ? "Sistema impossível (SI)" : "Possível e indeterminado (SPI)"]);
      return r;
    }
    const m = e.m;
    const z = m[2][3] / m[2][2];
    const y = somaLimpa(m[1][3], -m[1][2] * z) / m[1][1];
    const x = somaLimpa(m[0][3], -m[0][1] * y, -m[0][2] * z) / m[0][0];
    r.passos.push({
      titulo: "Retrossubstituição (de baixo para cima)",
      linhas: [
        `z = ${fmtS(m[2][3])} / ${pS(m[2][2])} = ${nfS(z)}`,
        `y = (${fmtS(m[1][3])} − ${pS(m[1][2])}·${pS(z)}) / ${pS(m[1][1])} = ${nfS(y)}`,
        `x = (${fmtS(m[0][3])} − ${pS(m[0][1])}·${pS(y)} − ${pS(m[0][2])}·${pS(z)}) / ${pS(m[0][0])} = ${nfS(x)}`,
      ],
    });
    r.destaques.push(["Classificação", "Possível e determinado (SPD)"], ["x", nfS(x)], ["y", nfS(y)], ["z", nfS(z)]);
    Object.assign(r.numeros, { x, y, z });
    return r;
  },
};

const mult: DefCalculadora = {
  id: "mult",
  forma: "C = A · B (linha de A × coluna de B)",
  campos: [
    { id: "A", rotulo: "Matriz A", tipo: "matriz", linhas: [1, 6], colunas: [1, 6], padrao: [[1, 2, 3], [4, 5, 6]] },
    { id: "B", rotulo: "Matriz B", tipo: "matriz", linhas: [1, 6], colunas: [1, 6], padrao: [[7, 8], [9, 10], [11, 12]] },
  ],
  resolver(v) {
    const r = novo();
    const dims = (x: Valor | undefined): [number, number] => (Array.isArray(x) && x.length ? [x.length, x[0]?.length ?? 1] : [2, 2]);
    const [ma, na] = dims(v.A), [mb, nb] = dims(v.B);
    const A = matrizDe(v.A, ma, na), B = matrizDe(v.B, mb, nb);
    if (na !== mb) {
      r.avisos.push(`A é ${ma}×${na} e B é ${mb}×${nb}: o número de colunas de A (${na}) precisa ser igual ao de linhas de B (${mb}).`);
      r.destaques.push(["Produto", "não definido"]);
      return r;
    }
    const C = A.map((l) => B[0].map((_, j) => l.reduce((s, x, k) => s + x * B[k][j], 0)));
    r.passos.push({ titulo: `Dimensões: (${ma}×${na}) · (${mb}×${nb}) = ${ma}×${nb}` });
    r.passos.push({ titulo: "Cada elemento: cᵢⱼ = Σ aᵢₖ·bₖⱼ", linhas: C.flatMap((l, i) => l.map((c, j) => `c${i + 1}${j + 1} = ${A[i].map((x, k) => `${p(x)}·${p(B[k][j])}`).join(" + ")} = ${fmt(c)}`)) });
    r.passos.push({ titulo: "Resultado C = A·B", matriz: { m: matrizTexto(C) } });
    r.destaques.push(["C", `${ma}×${nb}`]);
    C.forEach((l, i) => l.forEach((c, j) => (r.numeros[`c${i + 1}${j + 1}`] = c)));
    return r;
  },
};

// ---------- inequações ----------

const OPS: [string, string][] = [["<", "<"], ["<=", "≤"], [">", ">"], [">=", "≥"]];
const simb = (op: string) => OPS.find((o) => o[0] === op)?.[1] ?? op;
const inverterOp = (op: string) => ({ "<": ">", "<=": ">=", ">": "<", ">=": "<=" })[op] ?? op;

/** Intervalo na notação brasileira: [a; b], ]a; b[, ]−∞; b]… */
function intervalo(a: number, b: number, fa: boolean, fb: boolean) {
  return `${fa && Number.isFinite(a) ? "[" : "]"}${fmtS(a)}; ${fmtS(b)}${fb && Number.isFinite(b) ? "]" : "["}`;
}

const inequacoes: DefCalculadora = {
  id: "inequacoes",
  forma: "1º grau: a·x + b ⋚ c   ·   2º grau: a·x² + b·x + c ⋚ 0",
  campos: [
    { id: "grau", rotulo: "Tipo", tipo: "opcao", opcoes: [["1", "1º grau: a·x + b ⋚ c"], ["2", "2º grau: a·x² + b·x + c ⋚ 0"]], padrao: "2" },
    { id: "op", rotulo: "Sinal", tipo: "opcao", opcoes: OPS, padrao: "<" },
    { id: "a", rotulo: "a", tipo: "numero", padrao: 1 },
    { id: "b", rotulo: "b", tipo: "numero", padrao: -5 },
    { id: "c", rotulo: "c", tipo: "numero", padrao: 6 },
  ],
  resolver(v) {
    const r = novo();
    const op = txt(v.op, "<");
    const a = num(v.a), b = num(v.b), c = num(v.c);
    const estrito = op === "<" || op === ">";
    const resposta = (s: string, conj: string, faixas: [number, number][]) => {
      r.destaques.push(["S", s], ["Em palavras", conj]);
      r.textos.solucao = s;
      return faixas;
    };
    if (txt(v.grau, "2") === "1" || a === 0) {
      // 1º grau (ou 2º grau com a = 0: b·x + c ⋚ 0)
      const [k, lado, rot] = txt(v.grau, "2") === "1" ? [a, diferenca(c, b), `${termos([[a, "x"], [b, ""]])} ${simb(op)} ${fmtS(c)}`] : [b, -c, `${termos([[b, "x"], [c, ""]])} ${simb(op)} 0`];
      if (txt(v.grau, "2") === "2") r.avisos.push("a = 0: a inequação é do 1º grau.");
      r.passos.push({ titulo: "Inequação", linhas: [rot, `${fmtS(k)}·x ${simb(op)} ${fmtS(lado)}`] });
      if (k === 0) {
        const vale = op === "<" ? 0 < lado : op === "<=" ? 0 <= lado : op === ">" ? 0 > lado : 0 >= lado;
        r.passos.push({ titulo: "Coeficiente de x é zero", linhas: [`0 ${simb(op)} ${fmtS(lado)} é ${vale ? "verdadeiro para todo x" : "falso"}.`] });
        resposta(vale ? "ℝ" : "∅", vale ? "todos os reais" : "nenhum real", []);
        return r;
      }
      const lim = lado / k;
      const op2 = k < 0 ? inverterOp(op) : op;
      r.passos.push({ titulo: k < 0 ? "Dividir por número negativo: o sinal inverte" : "Dividir pelo coeficiente de x", linhas: [`x ${simb(op2)} ${fmtS(lado)} / ${pS(k)}`, `x ${simb(op2)} ${nfS(lim)}`] });
      r.numeros.limite = lim;
      const menor = op2 === "<" || op2 === "<=";
      const s = menor ? intervalo(-Infinity, lim, false, !estrito) : intervalo(lim, Infinity, !estrito, false);
      const faixa: [number, number] = menor ? [-Infinity, lim] : [lim, Infinity];
      resposta(s, `x ${simb(op2)} ${fmtS(lim)}`, [faixa]);
      r.svg = grafico((x) => k * x - lado, lim - 5, lim + 5, [{ x: lim, y: 0, rotulo: fmtS(lim) }], [faixa]);
      return r;
    }
    r.passos.push({ titulo: "Inequação", linhas: [`${termos([[a, "x²"], [b, "x"], [c, ""]])} ${simb(op)} 0`] });
    const { delta, r: rs } = raizes2(a, b, c);
    r.passos.push({ titulo: "Raízes de f(x) = a·x² + b·x + c", linhas: [`Δ = ${pS(b)}² − 4·${pS(a)}·${pS(c)} = ${fmtS(delta)}`, rs.length ? `Raízes: ${rs.map((x) => nfS(x)).join(" e ")}` : "Δ < 0: f(x) não tem raízes reais."] });
    rs.forEach((x, i) => (r.numeros[`r${i + 1}`] = x));
    const sa = a > 0 ? 1 : -1;
    const quer = op === ">" || op === ">=" ? 1 : -1;
    r.passos.push({ titulo: "Estudo do sinal", linhas: [a > 0 ? "a > 0: f é positiva fora das raízes e negativa entre elas." : "a < 0: f é negativa fora das raízes e positiva entre elas.", `Queremos f(x) ${quer > 0 ? "positiva" : "negativa"}${estrito ? "" : " ou nula"}.`] });
    let s: string, conj: string, faixas: [number, number][] = [];
    if (rs.length === 2) {
      const [r1, r2] = rs;
      if (quer === sa) {
        s = `${intervalo(-Infinity, r1, false, !estrito)} ∪ ${intervalo(r2, Infinity, !estrito, false)}`;
        conj = `x ${estrito ? "<" : "≤"} ${fmtS(r1)} ou x ${estrito ? ">" : "≥"} ${fmtS(r2)}`;
        faixas = [[-Infinity, r1], [r2, Infinity]];
      } else {
        s = intervalo(r1, r2, !estrito, !estrito);
        conj = `${fmtS(r1)} ${estrito ? "<" : "≤"} x ${estrito ? "<" : "≤"} ${fmtS(r2)}`;
        faixas = [[r1, r2]];
      }
    } else if (rs.length === 1) {
      const x0 = rs[0];
      if (quer === sa) [s, conj, faixas] = estrito ? [`ℝ − {${fmtS(x0)}}`, `todo x ≠ ${fmtS(x0)}`, [[-Infinity, Infinity]]] : ["ℝ", "todos os reais", [[-Infinity, Infinity]]];
      else [s, conj] = estrito ? ["∅", "nenhum real"] : [`{${fmtS(x0)}}`, `só x = ${fmtS(x0)}`];
    } else if (quer === sa) [s, conj, faixas] = ["ℝ", "todos os reais", [[-Infinity, Infinity]]];
    else [s, conj] = ["∅", "nenhum real"];
    resposta(s, conj, faixas);
    const xv = -b / (2 * a) + 0;
    const meia = Math.max(rs.length === 2 ? (rs[1] - rs[0]) * 0.9 : 0, 3);
    r.svg = grafico((x) => a * x * x + b * x + c, xv - meia, xv + meia, rs.map((x) => ({ x, y: 0, rotulo: fmtS(x) })), faixas);
    return r;
  },
};

// ---------------------------------------------------------------------------------------------
// física (SI)

/** Seta SVG de (x0,y0) a (x1,y1) com rótulo. */
function seta(x0: number, y0: number, x1: number, y1: number, cor: string, rot: string) {
  const ang = Math.atan2(y1 - y0, x1 - x0), s = 9;
  const a = `${(x1 - s * Math.cos(ang - 0.4)).toFixed(1)},${(y1 - s * Math.sin(ang - 0.4)).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${(x1 - s * Math.cos(ang + 0.4)).toFixed(1)},${(y1 - s * Math.sin(ang + 0.4)).toFixed(1)}`;
  return `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${cor}" stroke-width="2.4"/><polygon points="${a}" fill="${cor}"/><text x="${(x1 + 8 * Math.cos(ang)).toFixed(1)}" y="${(y1 + 8 * Math.sin(ang) + 4).toFixed(1)}" fill="${cor}" class="forca">${rot}</text>`;
}

const SEM_MASSA = "A massa precisa ser maior que zero.";

const newton: DefCalculadora = {
  id: "newton",
  forma: "2ª lei de Newton: F = m·a  (F resultante)",
  campos: [
    { id: "modo", rotulo: "Cálculo", tipo: "opcao", opcoes: [["fma", "F = m·a (uma incógnita)"], ["forcas", "Resultante de várias forças"]], padrao: "fma" },
    { id: "calc", rotulo: "Calcular", tipo: "opcao", opcoes: [["F", "a força F"], ["m", "a massa m"], ["a", "a aceleração a"]], padrao: "a", mostrarSe: (v) => v.modo !== "forcas" },
    { id: "F", rotulo: "Força F", tipo: "numero", padrao: 50, unidade: "N", mostrarSe: (v) => v.modo !== "forcas" && v.calc !== "F" },
    { id: "m", rotulo: "Massa m", tipo: "numero", padrao: 10, unidade: "kg", mostrarSe: (v) => v.modo === "forcas" || v.calc !== "m" },
    { id: "a", rotulo: "Aceleração a", tipo: "numero", padrao: 2, unidade: "m/s²", mostrarSe: (v) => v.modo !== "forcas" && v.calc !== "a" },
    { id: "forcas", rotulo: "Forças (módulo em N, ângulo em ° a partir de +x)", tipo: "matriz", linhas: [1, 8], colunas: [2, 2], padrao: [[30, 0], [40, 90]], cabecalhos: (c) => (c ? "ângulo (°)" : "F (N)"), mostrarSe: (v) => v.modo === "forcas" },
    { id: "g", rotulo: "Gravidade g", tipo: "numero", padrao: 9.81, unidade: "m/s²" },
  ],
  resolver(v) {
    const r = novo();
    const g = num(v.g, 9.81);
    if (txt(v.modo, "fma") === "forcas") {
      const lista = Array.isArray(v.forcas) && v.forcas.length ? v.forcas : [[0, 0]];
      const fs = matrizDe(lista, lista.length, 2);
      const m = num(v.m);
      if (m < 0) r.avisos.push(`${SEM_MASSA} A resultante não depende dela; a aceleração e o peso, sim.`);
      const comps = fs.map(([F, ang]) => [F * Math.cos(ang * RAD), F * Math.sin(ang * RAD)]);
      r.passos.push({ titulo: "Componentes de cada força: Fx = F·cos θ, Fy = F·sen θ", linhas: fs.map(([F, ang], i) => `F${i + 1} = ${fmt(F)} N a ${fmt(ang)}°: Fx = ${fmt(comps[i][0])} N, Fy = ${fmt(comps[i][1])} N`) });
      const Rx = comps.reduce((s, c) => s + c[0], 0), Ry = comps.reduce((s, c) => s + c[1], 0);
      const R = Math.hypot(Rx, Ry), dir = Math.atan2(Ry, Rx) / RAD;
      r.passos.push({ titulo: "Resultante", linhas: [`Rx = ΣFx = ${fmt(Rx)} N`, `Ry = ΣFy = ${fmt(Ry)} N`, `R = √(Rx² + Ry²) = ${fmt(R)} N`, `Direção: θ = atan2(Ry, Rx) = ${fmt(dir)}°`] });
      r.destaques.push(["Resultante R", `${fmt(R)} N`], ["Direção", `${fmt(dir)}°`]);
      Object.assign(r.numeros, { Rx, Ry, R, direcao: dir });
      if (m > 0) {
        const a = R / m;
        r.passos.push({ titulo: "2ª lei de Newton", linhas: [`a = R / m = ${fmt(R)} / ${fmt(m)} = ${fmt(a)} m/s² (na direção da resultante)`, `Peso: P = m·g = ${fmt(m)}·${fmt(g)} = ${fmt(m * g)} N`] });
        r.destaques.push(["Aceleração a", `${fmt(a)} m/s²`]);
        r.numeros.a = a;
      }
      // diagrama
      const maxF = Math.max(R, ...fs.map((f) => Math.abs(f[0])), 1e-9);
      const k = 90 / maxF, cx = 160, cy = 120;
      let s = `<svg viewBox="0 0 320 240" class="ce-grafico" role="img" aria-label="Diagrama de forças"><rect x="${cx - 14}" y="${cy - 14}" width="28" height="28" fill="#e3effb" stroke="#2f7fd0"/>`;
      fs.forEach(([F, ang], i) => (s += seta(cx, cy, cx + F * k * Math.cos(ang * RAD), cy - F * k * Math.sin(ang * RAD), "#5e6b78", `F${i + 1}`)));
      if (R > 1e-9) s += seta(cx, cy, cx + Rx * k, cy - Ry * k, "#c9372c", "R");
      r.svg = `${s}</svg>`;
      return r;
    }
    const calc = txt(v.calc, "a");
    let F = num(v.F), m = num(v.m), a = num(v.a);
    if (calc === "F") {
      if (!(m > 0)) return { ...r, avisos: [SEM_MASSA] };
      F = m * a;
      r.passos.push({ titulo: "F = m·a", linhas: [`F = ${fmt(m)} kg · ${p(a)} m/s² = ${fmt(F)} N`] });
      r.destaques.push(["Força F", `${fmt(F)} N`]);
    } else if (calc === "m") {
      if (quase0(a)) return { ...r, avisos: ["Com a = 0 a massa não pode ser determinada."] };
      m = F / a;
      if (!(m > 0)) return { ...r, avisos: [F === 0 ? "Com F = 0 e a ≠ 0 não há massa possível: sem força resultante não há aceleração." : "F e a têm sinais opostos: a massa sairia negativa. A aceleração tem sempre o sentido da força resultante; confira os sinais."] };
      r.passos.push({ titulo: "m = F / a", linhas: [`m = ${fmt(F)} N / ${p(a)} m/s² = ${fmt(m)} kg`] });
      r.destaques.push(["Massa m", `${fmt(m)} kg`]);
    } else {
      if (!(m > 0)) return { ...r, avisos: [SEM_MASSA] };
      a = F / m;
      r.passos.push({ titulo: "a = F / m", linhas: [`a = ${fmt(F)} N / ${fmt(m)} kg = ${fmt(a)} m/s²`] });
      r.destaques.push(["Aceleração a", `${fmt(a)} m/s²`]);
    }
    r.passos.push({ titulo: "Peso", linhas: [`P = m·g = ${fmt(m)}·${fmt(g)} = ${fmt(m * g)} N`] });
    r.destaques.push(["Peso P", `${fmt(m * g)} N`]);
    Object.assign(r.numeros, { F, m, a, P: m * g });
    return r;
  },
};

/** O que impede a conta com atrito: a resposta sairia de uma situação que não existe. */
function entradaRuim(m: number, us: number, uk: number, g: number): string[] {
  const e: string[] = [];
  if (!(m > 0)) e.push(SEM_MASSA);
  if (g < 0) e.push("A gravidade não pode ser negativa.");
  if (us < 0 || uk < 0) e.push("O coeficiente de atrito não pode ser negativo: confira μe e μc.");
  return e;
}

/** Movimento de um bloco com atrito: força motriz líquida `motriz` (sinal = sentido), normal N. */
function comAtrito(r: Resultado, motriz: number, N: number, us: number, uk: number, m: number) {
  const fmax = us * N;
  // só o que depende de μc fica sem resposta: atrito máximo, ângulo crítico e "parado" saem de μe
  if (uk > us) r.avisos.push(`O atrito cinético não pode ser maior que o estático: confira μc = ${fmt(uk)} e μe = ${fmt(us)}. Se só um for conhecido, use o mesmo valor nos dois.`);
  r.passos.push({ titulo: "Atrito estático máximo", linhas: [`Fat,máx = μe·N = ${fmt(us)}·${fmt(N)} = ${fmt(fmax)} N`] });
  r.numeros.fatMax = fmax;
  if (Math.abs(motriz) <= fmax + 1e-12) {
    r.passos.push({ titulo: "Compara com a força que tenta mover", linhas: [`|F motriz| = ${fmt(Math.abs(motriz))} N ≤ ${fmt(fmax)} N → o bloco fica parado.`, `O atrito estático equilibra: Fat = ${fmt(Math.abs(motriz))} N, a = 0.`] });
    r.destaques.push(["Situação", "parado (atrito estático)"], ["Atrito Fat", `${fmt(Math.abs(motriz))} N`], ["Aceleração a", "0 m/s²"]);
    Object.assign(r.numeros, { fat: Math.abs(motriz), a: 0, move: 0 });
    return;
  }
  if (uk > us) {
    r.passos.push({ titulo: "Compara com a força que tenta mover", linhas: [`|F motriz| = ${fmt(Math.abs(motriz))} N > ${fmt(fmax)} N → o bloco se move.`, "Com μc maior que μe não dá para calcular a aceleração: o atrito aumentaria quando o bloco começasse a andar."] });
    r.destaques.push(["Situação", "vence o atrito estático"], ["Aceleração a", "não calculada (μc > μe)"]);
    r.numeros.move = 1;
    return;
  }
  const fk = uk * N;
  const a = (Math.abs(motriz) - fk) / m;
  r.passos.push({ titulo: "Compara com a força que tenta mover", linhas: [`|F motriz| = ${fmt(Math.abs(motriz))} N > ${fmt(fmax)} N → o bloco se move.`, `Atrito cinético: Fat = μc·N = ${fmt(uk)}·${fmt(N)} = ${fmt(fk)} N (contra o movimento)`, `a = (|F motriz| − Fat) / m = (${fmt(Math.abs(motriz))} − ${fmt(fk)}) / ${fmt(m)} = ${fmt(a)} m/s²`] });
  r.destaques.push(["Situação", "em movimento (atrito cinético)"], ["Atrito Fat", `${fmt(fk)} N`], ["Aceleração a", `${fmt(a)} m/s²`]);
  Object.assign(r.numeros, { fat: fk, a, move: 1 });
}

const plano: DefCalculadora = {
  id: "plano",
  forma: "bloco num plano inclinado de ângulo θ, com atrito e força F paralela ao plano (para cima)",
  campos: [
    { id: "m", rotulo: "Massa m", tipo: "numero", padrao: 10, unidade: "kg" },
    { id: "th", rotulo: "Ângulo θ", tipo: "numero", padrao: 30, unidade: "°" },
    { id: "us", rotulo: "Atrito estático μe", tipo: "numero", padrao: 0.3 },
    { id: "uk", rotulo: "Atrito cinético μc", tipo: "numero", padrao: 0.2 },
    { id: "F", rotulo: "Força F (paralela, para cima)", tipo: "numero", padrao: 0, unidade: "N" },
    { id: "g", rotulo: "Gravidade g", tipo: "numero", padrao: 9.81, unidade: "m/s²" },
  ],
  resolver(v) {
    const r = novo();
    const m = num(v.m), th = num(v.th), us = num(v.us), uk = num(v.uk), F = num(v.F), g = num(v.g, 9.81);
    r.avisos.push(...entradaRuim(m, us, uk, g));
    if (th < 0 || th > 90) r.avisos.push(`O ângulo do plano vai de 0° (horizontal) a 90° (vertical): confira θ = ${fmt(th)}°.`);
    if (r.avisos.length) return r;
    const P = m * g, Px = P * Math.sin(th * RAD), Py = P * Math.cos(th * RAD), N = Py;
    r.passos.push({ titulo: "Peso e componentes", linhas: [`P = m·g = ${fmt(m)}·${fmt(g)} = ${fmt(P)} N`, `P∥ = P·sen θ = ${fmt(P)}·sen ${fmt(th)}° = ${fmt(Px)} N (desce o plano)`, `P⊥ = P·cos θ = ${fmt(P)}·cos ${fmt(th)}° = ${fmt(Py)} N`] });
    r.passos.push({ titulo: "Normal (equilíbrio perpendicular ao plano)", linhas: [`N = P⊥ = ${fmt(N)} N`] });
    const motriz = Px - F;
    r.passos.push({ titulo: "Força que tenta mover (positivo = descer)", linhas: [`P∥ − F = ${fmt(Px)} − ${fmt(F)} = ${fmt(motriz)} N`] });
    Object.assign(r.numeros, { P, Px, Py, N });
    comAtrito(r, motriz, N, us, uk, m);
    if (r.numeros.move) r.destaques.splice(1, 0, ["Sentido", motriz > 0 ? "desce o plano" : "sobe o plano"]);
    const thc = Math.atan(us) / RAD;
    r.passos.push({ titulo: "Ângulo crítico (sem F, começa a escorregar)", linhas: [`tg θc = μe → θc = atan ${fmt(us)} = ${fmt(thc)}°`] });
    r.numeros.thetaC = thc;
    // diagrama do plano
    const W = 360, H = 240, t = Math.min(Math.max(th, 3), 75) * RAD;
    const x0 = 30, y0 = 210, L = 300;
    const x1 = x0 + L * Math.cos(t), y1 = y0 - L * Math.sin(t);
    const bx = x0 + 0.55 * L * Math.cos(t), by = y0 - 0.55 * L * Math.sin(t);
    const u = [Math.cos(t), -Math.sin(t)], n = [-Math.sin(t), -Math.cos(t)];
    const c = [bx + n[0] * 16, by + n[1] * 16];
    const k = 70 / Math.max(P, F, 1e-9);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="ce-grafico" role="img" aria-label="Plano inclinado"><polygon points="${x0},${y0} ${x1.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y0}" fill="#f5f7f9" stroke="#9aa6b2"/>`;
    s += `<g transform="translate(${c[0].toFixed(1)} ${c[1].toFixed(1)}) rotate(${(-t / RAD).toFixed(1)})"><rect x="-22" y="-16" width="44" height="32" fill="#e3effb" stroke="#2f7fd0"/></g>`;
    s += `<text x="${x0 + 34}" y="${y0 - 6}" class="eixo">θ = ${fmt(th, 1)}°</text>`;
    s += seta(c[0], c[1], c[0], c[1] + P * k, "#1e2730", "P");
    s += seta(c[0], c[1], c[0] + n[0] * N * k, c[1] + n[1] * N * k, "#2e8b57", "N");
    const fat = r.numeros.fat ?? 0;
    if (fat > 1e-9) {
      // atrito contra o movimento (ou contra a tendência): motriz > 0 = desce → atrito para cima
      const sgn = motriz > 0 ? 1 : -1;
      s += seta(c[0], c[1], c[0] + u[0] * sgn * fat * k, c[1] + u[1] * sgn * fat * k, "#c9372c", "Fat");
    }
    if (F > 1e-9) s += seta(c[0] + u[0] * 22, c[1] + u[1] * 22, c[0] + u[0] * (22 + F * k), c[1] + u[1] * (22 + F * k), "#e07a10", "F");
    r.svg = `${s}</svg>`;
    return r;
  },
};

const atrito: DefCalculadora = {
  id: "atrito",
  forma: "bloco no plano horizontal puxado por F com ângulo θ acima da horizontal",
  campos: [
    { id: "m", rotulo: "Massa m", tipo: "numero", padrao: 10, unidade: "kg" },
    { id: "F", rotulo: "Força F", tipo: "numero", padrao: 60, unidade: "N" },
    { id: "th", rotulo: "Ângulo de F (θ)", tipo: "numero", padrao: 0, unidade: "°" },
    { id: "us", rotulo: "Atrito estático μe", tipo: "numero", padrao: 0.5 },
    { id: "uk", rotulo: "Atrito cinético μc", tipo: "numero", padrao: 0.4 },
    { id: "g", rotulo: "Gravidade g", tipo: "numero", padrao: 9.81, unidade: "m/s²" },
  ],
  resolver(v) {
    const r = novo();
    const m = num(v.m), F = num(v.F), th = num(v.th), us = num(v.us), uk = num(v.uk), g = num(v.g, 9.81);
    r.avisos.push(...entradaRuim(m, us, uk, g));
    if (r.avisos.length) return r;
    const P = m * g, Fx = F * Math.cos(th * RAD), Fy = F * Math.sin(th * RAD);
    const N = P - Fy;
    r.passos.push({ titulo: "Componentes de F", linhas: [`Fx = F·cos θ = ${fmt(F)}·cos ${fmt(th)}° = ${fmt(Fx)} N`, `Fy = F·sen θ = ${fmt(Fy)} N`] });
    r.passos.push({ titulo: "Normal (equilíbrio vertical)", linhas: [`N = P − Fy = m·g − Fy = ${fmt(P)} − ${p(Fy)} = ${fmt(N)} N`] });
    Object.assign(r.numeros, { P, N, Fx });
    if (N <= 0) {
      r.avisos.push("N ≤ 0: a componente vertical de F levanta o bloco do chão; não há atrito.");
      r.destaques.push(["Normal N", `${fmt(N)} N`]);
      return r;
    }
    comAtrito(r, Fx, N, us, uk, m);
    let s = `<svg viewBox="0 0 320 200" class="ce-grafico" role="img" aria-label="Bloco com atrito"><line x1="20" y1="150" x2="300" y2="150" stroke="#9aa6b2" stroke-width="2"/><rect x="130" y="110" width="60" height="40" fill="#e3effb" stroke="#2f7fd0"/>`;
    const k = 60 / Math.max(P, F, 1e-9);
    s += seta(160, 130, 160, 130 + P * k, "#1e2730", "P") + seta(160, 130, 160, 130 - N * k, "#2e8b57", "N");
    if (F > 0) s += seta(190, 130, 190 + F * k * Math.cos(th * RAD), 130 - F * k * Math.sin(th * RAD), "#e07a10", "F");
    if ((r.numeros.fat ?? 0) > 1e-9) {
      // contra Fx: F para trás (θ entre 90° e 270°) inverte o atrito
      const sgn = Fx < 0 ? -1 : 1, x = 160 - 30 * sgn;
      s += seta(x, 145, x - sgn * r.numeros.fat * k, 145, "#c9372c", "Fat");
    }
    r.svg = `${s}</svg>`;
    return r;
  },
};

const trabalho: DefCalculadora = {
  id: "trabalho",
  forma: "W = F·d·cos θ  ·  W = ΔEc  ·  W do peso = −m·g·Δh",
  campos: [
    { id: "modo", rotulo: "Cálculo", tipo: "opcao", opcoes: [["forca", "Força constante (W = F·d·cos θ)"], ["cinetica", "Teorema da energia cinética"], ["peso", "Trabalho do peso"]], padrao: "forca" },
    { id: "F", rotulo: "Força F", tipo: "numero", padrao: 50, unidade: "N", mostrarSe: (v) => v.modo === "forca" || v.modo === undefined },
    { id: "d", rotulo: "Deslocamento d", tipo: "numero", padrao: 10, unidade: "m", mostrarSe: (v) => v.modo === "forca" || v.modo === undefined },
    { id: "th", rotulo: "Ângulo entre F e d", tipo: "numero", padrao: 0, unidade: "°", mostrarSe: (v) => v.modo === "forca" || v.modo === undefined },
    { id: "t", rotulo: "Tempo (para a potência; 0 = não)", tipo: "numero", padrao: 0, unidade: "s", mostrarSe: (v) => v.modo === "forca" || v.modo === undefined },
    { id: "m", rotulo: "Massa m", tipo: "numero", padrao: 2, unidade: "kg", mostrarSe: (v) => v.modo === "cinetica" || v.modo === "peso" },
    { id: "v0", rotulo: "Velocidade inicial v₀", tipo: "numero", padrao: 0, unidade: "m/s", mostrarSe: (v) => v.modo === "cinetica" },
    { id: "v", rotulo: "Velocidade final v", tipo: "numero", padrao: 10, unidade: "m/s", mostrarSe: (v) => v.modo === "cinetica" },
    { id: "h", rotulo: "Variação de altura Δh (subida > 0)", tipo: "numero", padrao: 5, unidade: "m", mostrarSe: (v) => v.modo === "peso" },
    { id: "g", rotulo: "Gravidade g", tipo: "numero", padrao: 9.81, unidade: "m/s²", mostrarSe: (v) => v.modo === "peso" },
  ],
  resolver(v) {
    const r = novo();
    const modo = txt(v.modo, "forca");
    if (modo !== "forca" && !(num(v.m) > 0)) return { ...r, avisos: [SEM_MASSA] };
    if (modo === "cinetica") {
      const m = num(v.m), v0 = num(v.v0), v1 = num(v.v);
      const e0 = 0.5 * m * v0 * v0, e1 = 0.5 * m * v1 * v1, W = e1 - e0;
      r.passos.push({ titulo: "Energias cinéticas: Ec = m·v²/2", linhas: [`Ec₀ = ${fmt(m)}·${p(v0)}²/2 = ${fmt(e0)} J`, `Ec = ${fmt(m)}·${p(v1)}²/2 = ${fmt(e1)} J`] });
      r.passos.push({ titulo: "Teorema da energia cinética: W = ΔEc", linhas: [`W = ${fmt(e1)} − ${fmt(e0)} = ${fmt(W)} J`] });
      r.destaques.push(["Trabalho W", `${fmt(W)} J`], ["Tipo", W > 0 ? "motor (acelera)" : W < 0 ? "resistente (freia)" : "nulo"]);
      Object.assign(r.numeros, { W, Ec0: e0, Ec: e1 });
      return r;
    }
    if (modo === "peso") {
      const m = num(v.m), h = num(v.h), g = num(v.g, 9.81);
      const W = -m * g * h;
      r.passos.push({ titulo: "Trabalho do peso (independe da trajetória)", linhas: [`W = −m·g·Δh = −${fmt(m)}·${fmt(g)}·${p(h)} = ${fmt(W)} J`, h > 0 ? "Subida: o peso é contra o movimento (trabalho negativo)." : h < 0 ? "Descida: o peso ajuda (trabalho positivo)." : "Sem variação de altura: trabalho nulo."] });
      r.passos.push({ titulo: "Energia potencial gravitacional", linhas: [`ΔEp = m·g·Δh = ${fmt(-W)} J (W do peso = −ΔEp)`] });
      r.destaques.push(["Trabalho do peso", `${fmt(W)} J`], ["ΔEp", `${fmt(-W)} J`]);
      Object.assign(r.numeros, { W, dEp: -W });
      return r;
    }
    const F = num(v.F), d = num(v.d), th = num(v.th), t = num(v.t);
    const perpendicular = Math.abs(th % 180) === 90;
    const W = perpendicular ? 0 : F * d * Math.cos(th * RAD) + 0;
    r.passos.push({ titulo: "W = F·d·cos θ", linhas: [`W = ${fmt(F)}·${fmt(d)}·cos ${fmt(th)}° = ${fmt(W)} J`, perpendicular ? `θ = ${fmt(th)}°: a força é perpendicular ao deslocamento e não realiza trabalho.` : W === 0 ? "Trabalho nulo: sem força ou sem deslocamento." : W > 0 ? "Trabalho motor (a força favorece o movimento)." : "Trabalho resistente (a força se opõe ao movimento)."] });
    r.destaques.push(["Trabalho W", `${fmt(W)} J`]);
    r.numeros.W = W;
    if (t > 0) {
      r.passos.push({ titulo: "Potência média", linhas: [`P = W / Δt = ${fmt(W)} / ${fmt(t)} = ${fmt(W / t)} W`] });
      r.destaques.push(["Potência", `${fmt(W / t)} W`]);
      r.numeros.Pot = W / t;
    }
    return r;
  },
};

export const CALCULADORAS: Record<string, DefCalculadora> = Object.fromEntries([eq1, eq2, sistemas, inequacoes, cramer, gauss, mult, newton, plano, atrito, trabalho].map((c) => [c.id, c]));

/** Valores iniciais (padrões) de uma calculadora, completados pelos já guardados. */
export function valoresDe(def: DefCalculadora, guardados?: Valores): Valores {
  const v: Valores = {};
  for (const c of def.campos) {
    const g = guardados?.[c.id];
    if (c.tipo === "numero") v[c.id] = typeof g === "number" && Number.isFinite(g) ? g : c.padrao;
    else if (c.tipo === "expressao") v[c.id] = typeof g === "string" ? g : c.padrao;
    else if (c.tipo === "opcao") v[c.id] = typeof g === "string" && c.opcoes.some((o) => o[0] === g) ? g : c.padrao;
    else v[c.id] = Array.isArray(g) && g.length && Array.isArray(g[0]) ? (g as Matriz).map((l) => l.map((x) => num(x))) : c.padrao.map((l) => [...l]);
  }
  return v;
}
