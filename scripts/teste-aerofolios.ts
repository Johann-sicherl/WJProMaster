// Teste do motor dos aerofólios (src/aerofolios/) em Node: critérios 1–6 de docs/funcional/aerofolios.md §10
// (o 6 aqui = pontos reamostrados sobre a curva teórica do NACA; no kernel, na F3), guardar e reabrir, leitura
// tolerante, recusas com motivo, constantes dos 5 dígitos contra a teoria do perfil fino, .zip e relatório.
// Nenhum arquivo de terceiros: todos os .dat são escritos aqui a partir da fórmula.
import { crc32 as crcNode, deflateRawSync } from "node:zlib";
import { aplicarTransformacao, cosseno, cruzamento, ESTACOES, type P2 } from "../src/aerofolios/curva";
import { contornoNaca, interpretarNaca, meiaEspessura, pontoNaca, type BordoFuga } from "../src/aerofolios/naca";
import { familiaPeloNome, type Grandezas } from "../src/aerofolios/grandezas";
import { perfilDeTexto, perfilNaca, type PerfilAero } from "../src/aerofolios/perfil";
import { Catalogo, importarArquivos, NACA_DE_FABRICA, resumoImportacao } from "../src/aerofolios/catalogo";
import { LIMITES_ZIP } from "../src/aerofolios/zip";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const perto = (nome: string, v: number | null, esperado: number, tol: number) =>
  verdade(nome, v !== null && Math.abs(v - esperado) <= tol, `${v?.toFixed(5)} (esperado ${esperado} ± ${tol})`);
function recusa(nome: string, f: () => unknown, trecho: string) {
  let msg = "(não recusou)";
  try {
    f();
  } catch (e) {
    msg = (e as Error).message;
  }
  verdade(`recusa: ${nome}`, msg.includes(trecho), `→ "${msg}"`);
}

// ---------- escrever os .dat ----------
const fmt = (v: number, casas: number) => (v < 0 ? "" : " ") + v.toFixed(casas);
const linhas = (p: P2[], casas: number) => p.map(([x, y]) => `${fmt(x, casas)}  ${fmt(y, casas)}`).join("\n");
const selig = (nome: string, p: P2[], casas = 6) => `${nome}\n${linhas(p, casas)}\n`;
function lednicer(nome: string, p: P2[], casas = 6) {
  const k = p.findIndex((q) => q[0] === 0 && q[1] === 0);
  const cima = p.slice(0, k + 1).reverse(), baixo = p.slice(k);
  return `${nome}\n ${cima.length}.  ${baixo.length}.\n\n${linhas(cima, casas)}\n\n${linhas(baixo, casas)}\n`;
}
const naca = (d: string, bf: BordoFuga = "aberto", n = 35) => contornoNaca(interpretarNaca(d), bf, n);

/** Maior distância dos pontos do perfil à curva teórica do NACA (÷ corda). */
function desvio(p: PerfilAero, d: string, bf: BordoFuga): number {
  const n = interpretarNaca(d);
  let pior = 0;
  for (const [lado, pts] of [[1, p.extradorso], [-1, p.intradorso]] as const)
    for (const q of pts) {
      // abscissa mais próxima: u = √x (regular no nariz), grade e refino
      const f = (u: number) => {
        const c = pontoNaca(n, Math.min(1, u * u), lado, bf);
        return Math.hypot(c[0] - q[0], c[1] - q[1]);
      };
      let u = 0;
      for (let i = 1; i <= 400; i++) if (f(i / 400) < f(u)) u = i / 400;
      for (let passo = 1 / 400; passo > 1e-9; passo /= 2) {
        if (u + passo <= 1 && f(u + passo) < f(u)) u += passo;
        else if (u - passo >= 0 && f(u - passo) < f(u)) u -= passo;
      }
      pior = Math.max(pior, f(u));
    }
  return pior;
}

// ---------- 1 e 2: grandezas dos NACA ----------
const n12 = perfilNaca("0012");
perto("0012: espessura %", n12.grandezas.espessura, 12, 0.01);
perto("0012: posição da espessura %", n12.grandezas.posEspessura, 30, 0.3);
verdade("0012: simétrico", n12.grandezas.simetrico && n12.grandezas.arqueamento === 0 && n12.grandezas.posArqueamento === null);
perto("0012: raio do bordo de ataque % (1,1019 t²)", n12.grandezas.raioAtaque, 1.1019 * 1.44, 0.01);
perto("0012: bordo de fuga aberto %", n12.grandezas.bordoFuga, 200 * meiaEspessura(0.12, 1, "aberto"), 1e-4);
const integral = 10 * 0.12 * (0.2969 / 1.5 - 0.126 / 2 - 0.3516 / 3 + 0.2843 / 4 - 0.1015 / 5);
perto("0012: área ÷ c²", n12.grandezas.area, integral, 1e-6);
const momento = 10 * 0.12 * (0.2969 / 2.5 - 0.126 / 3 - 0.3516 / 4 + 0.2843 / 5 - 0.1015 / 6);
perto("0012: centroide x", n12.grandezas.centroide[0], momento / integral, 1e-5);
verdade("0012: lados exatamente espelhados", n12.extradorso.every(([x, y], i) => x === n12.intradorso[i][0] && y === -n12.intradorso[i][1] || (y === 0 && n12.intradorso[i][1] === 0)));
perto("0012 fechado: bordo de fuga %", perfilNaca("0012", "fechado").grandezas.bordoFuga, 0, 1e-9);

const n2412 = perfilNaca("2412");
perto("2412: arqueamento %", n2412.grandezas.arqueamento, 2, 0.005);
perto("2412: posição do arqueamento %", n2412.grandezas.posArqueamento, 40, 0.5);
perto("2412: espessura %", n2412.grandezas.espessura, 12, 0.02);
verdade("2412: não é simétrico", !n2412.grandezas.simetrico);
verdade("lados: 61 estações, do ataque (0; 0) à fuga média (1; 0)", [n2412.extradorso, n2412.intradorso].every((l) => l.length === ESTACOES && l[0][0] === 0 && l[0][1] === 0)
  && Math.abs((n2412.extradorso[60][0] + n2412.intradorso[60][0]) / 2 - 1) < 1e-8 && Math.abs(n2412.extradorso[60][1] + n2412.intradorso[60][1]) < 1e-8);
verdade("extradorso em cima", n2412.extradorso[30][1] > 0.05 && n2412.intradorso[30][1] < 0);

// ---------- 5 dígitos: constantes contra a teoria do perfil fino ----------
// As constantes são as publicadas (definem o perfil); nas posições da frente (210 e 221) o arredondamento delas
// dá Cl de projeto 0,308 e 0,305 em vez de 0,300, daí a tolerância de 3 %.
/** coeficiente A_n da linha média: (2/π)∫ dz/dx·cos(nθ) dθ, x = (1 − cos θ)/2 */
function coef(d: string, k: number) {
  const { media } = interpretarNaca(d), N = 20000;
  let s = 0;
  for (let i = 0; i < N; i++) {
    const t = (Math.PI * (i + 0.5)) / N;
    s += media.inclinacao((1 - Math.cos(t)) / 2) * Math.cos(k * t);
  }
  return (2 * s) / N;
}
for (const p of ["1", "2", "3", "4", "5"]) {
  perto(`2${p}012: Cl ideal = π·A1`, Math.PI * coef(`2${p}012`, 1), 0.3, 0.009);
  const { media } = interpretarNaca(`2${p}012`);
  const xm = Number(p) / 20;
  verdade(`2${p}012: arqueamento máximo em ${xm * 100} %`, Math.abs(media.inclinacao(xm)) < 2e-3 && Math.abs(media.y(0.999999) ) < 1e-6);
}
for (const p of ["2", "3", "4", "5"]) {
  const d = `2${p}112`, { media } = interpretarNaca(d);
  perto(`${d} reflexo: Cl ideal`, Math.PI * coef(d, 1), 0.3, 0.009);
  perto(`${d} reflexo: Cm no 1/4 = π/4·(A2 − A1)`, (Math.PI / 4) * (coef(d, 2) - coef(d, 1)), 0, 0.002);
  verdade(`${d} reflexo: linha média contínua e fecha em 0`, Math.abs(media.y(1)) < 1e-9 && Math.abs(media.y(0)) < 1e-9);
}
perto("23012: arqueamento %", perfilNaca("23012").grandezas.arqueamento, 1.84, 0.02);
perto("23012: posição do arqueamento %", perfilNaca("23012").grandezas.posArqueamento, 15, 1);
perto("43012: dobro do arqueamento do 23012", interpretarNaca("43012").media.y(0.15) / interpretarNaca("23012").media.y(0.15), 2, 1e-12);

recusa("NACA vazio", () => perfilNaca("NACA "), "4 ou 5 dígitos");
recusa("NACA 3 dígitos", () => perfilNaca("241"), "3 dígito");
recusa("NACA 2012", () => perfilNaca("2012"), "de 1 a 9");
recusa("NACA 0412", () => perfilNaca("0412"), "2º dígito também é 0");
recusa("NACA 2400", () => perfilNaca("2400"), "espessura de 0 %");
recusa("NACA 23212", () => perfilNaca("23212"), "3º dígito");
recusa("NACA 21112 (reflexa sem posição 1)", () => perfilNaca("21112"), "2 a 5");
recusa("NACA 0012-64", () => perfilNaca("NACA 0012-64"), "só os 4 ou 5 dígitos");

// ---------- 3: Selig × Lednicer ----------
const chaves = ["espessura", "posEspessura", "arqueamento", "raioAtaque", "bordoFuga", "area"] as const;
const igual = (a: Grandezas, b: Grandezas, tol: number) => chaves.every((k) => Math.abs(a[k] - b[k]) <= (k === "raioAtaque" ? 2 * tol : tol)) && a.simetrico === b.simetrico;
for (const d of ["0012", "2412", "6409", "23012", "23112"]) {
  const s = perfilDeTexto(selig(`NACA ${d}`, naca(d))), l = perfilDeTexto(lednicer(`NACA ${d}`, naca(d)));
  verdade(`${d}: Selig = Lednicer`, s.origem === "selig" && l.origem === "lednicer" && igual(s.grandezas, l.grandezas, 1e-9) && !s.avisos.length && !l.avisos.length, [...s.avisos, ...l.avisos].join("; "));
  verdade(`${d}: lido = gerado pela fórmula`, igual(s.grandezas, perfilNaca(d).grandezas, 0.03));
}

// ---------- 4: simétrico arredondado ----------
for (const [d, n] of [["0012", 35], ["0012", 18], ["0006", 66], ["0009", 100], ["0024", 35]] as const)
  for (const bf of ["aberto", "fechado"] as const) {
    const p = perfilDeTexto(selig(`NACA ${d}`, naca(d, bf, n), 4));
    verdade(`${d} em 4 casas (${n} por lado, ${bf}): simétrico`, p.grandezas.simetrico && Math.abs(p.grandezas.espessura - Number(d.slice(2))) < 0.03, p.grandezas.espessura.toFixed(3));
    // com 18 pontos por lado só 2 caem no nariz: o raio sai aproximado
    const raio = 1.1019 * (Number(d) / 10) ** 2;
    perto(`${d} em 4 casas: raio do ataque %`, p.grandezas.raioAtaque, raio, (n < 30 ? 0.15 : 0.05) * raio);
  }
{ // limite de simétrico: 0,1 % da corda, também no catálogo guardado com o limite antigo
  const curvo = (h: number) => naca("0010").map(([x, y]): P2 => [x, y + h * Math.sin(Math.PI * Math.max(0, Math.min(1, x)))]);
  verdade("arqueamento de 0,07 %: simétrico", perfilDeTexto(selig("x", curvo(0.0007))).grandezas.simetrico);
  verdade("arqueamento de 0,15 %: arqueado", !perfilDeTexto(selig("x", curvo(0.0015))).grandezas.simetrico);
  const guardado = (h: number) => {
    const p = perfilNaca("0010"), torto = (l: P2[]) => l.map(([x, y]): P2 => [x, y + h * Math.sin(Math.PI * x)]), c = new Catalogo([]);
    c.incluir({ ...p, nome: "Antigo", extradorso: torto(p.extradorso), intradorso: torto(p.intradorso), grandezas: { ...p.grandezas, simetrico: false, arqueamento: 100 * h, posArqueamento: 50 } });
    const d = new Catalogo([]);
    d.abrir(JSON.parse(JSON.stringify(c.exportar())));
    return { item: d.itens()[0], perfil: d.perfil("imp:antigo")! };
  };
  const g = guardado(0.0007), alto = guardado(0.0015);
  verdade("catálogo guardado: 0,07 % passa a simétrico na lista e nas coordenadas", g.item.grandezas.simetrico && g.item.grandezas.arqueamento === 0 && g.perfil.extradorso.every(([, y], i) => y === -g.perfil.intradorso[i][1] || y === 0));
  verdade("catálogo guardado: 0,15 % continua arqueado", !alto.item.grandezas.simetrico && alto.item.grandezas.arqueamento > 0.1);
}
verdade("1408 (arqueamento 1 %) não vira simétrico", !perfilDeTexto(selig("x", naca("1408"), 4)).grandezas.simetrico);

// ---------- 6: pontos sobre a curva teórica ----------
for (const d of ["0006", "0012", "2412", "4415", "9412", "23012", "23112", "0040"])
  for (const bf of ["aberto", "fechado"] as const) {
    const g = desvio(perfilNaca(d, bf), d, bf), l = desvio(perfilDeTexto(selig(d, naca(d, bf), 6)), d, bf);
    verdade(`${d} ${bf}: desvio da curva teórica < 0,01 % da corda`, g < 1e-6 && l < 1e-4, `gerado ${(100 * g).toExponential(1)} %, lido com 35 por lado ${(100 * l).toExponential(1)} %`);
  }
{
  const l = desvio(perfilDeTexto(selig("2412", naca("2412", "aberto", 61), 4)), "2412", "aberto");
  verdade("2412 em 4 casas: desvio < 0,01 % da corda", l < 1e-4, `${(100 * l).toFixed(4)} %`);
}

// ---------- leitura tolerante: a mesma forma em qualquer escrita ----------
const ref = perfilDeTexto(selig("NACA 2412", naca("2412"), 7));
const base = naca("2412");
const mesma = (nome: string, texto: string, aviso = "", tol = 0.01) => {
  let p: PerfilAero | null = null, erro = "";
  try {
    p = perfilDeTexto(texto, "arquivo.dat");
  } catch (e) {
    erro = (e as Error).message;
  }
  verdade(`lê: ${nome}`, !!p && igual(p.grandezas, ref.grandezas, tol) && (!aviso || p.avisos.some((a) => a.includes(aviso))), erro || p?.avisos.join("; "));
  return p;
};
const mapa = (f: (p: P2) => P2) => base.map(f);
const t7 = selig("NACA 2412", base, 7);
mesma("vírgula decimal", t7.replace(/\./g, ","));
mesma("separado por vírgula (CSV)", "NACA 2412\n" + base.map((p) => p.map((v) => v.toFixed(7)).join(",")).join("\n"));
mesma("CSV com inteiros (\"0,0\")", "NACA 2412\n" + base.map((p) => p.map((v) => String(+v.toFixed(7))).join(",")).join("\n"));
mesma("colunas coladas pelo sinal", "NACA 2412\n" + base.map(([x, y]) => x.toFixed(7) + (y < 0 ? "" : " ") + y.toFixed(7)).join("\n"));
mesma("linhas em branco, tabulação, CRLF e marca de UTF-8", "\ufeff" + t7.replace(/ {2}/g, "\t").replace(/\n/g, "\r\n\r\n"));
const semNome = mesma("sem cabeçalho", linhas(base, 7));
verdade("sem cabeçalho: nome do arquivo", semNome?.nome === "arquivo");
mesma("pontos repetidos", "x\n" + linhas(base.flatMap((p, i) => (i % 9 ? [p] : [p, p])), 7), "repetido");
mesma("sentido invertido", selig("x", [...base].reverse(), 7), "sentido invertido");
mesma("escala 0–100", selig("x", mapa(([x, y]) => [100 * x, 100 * y]), 5), "0–100");
mesma("Lednicer em 0–100", lednicer("x", mapa(([x, y]) => [100 * x, 100 * y]), 5), "0–100");
mesma("corda 250 deslocada", selig("x", mapa(([x, y]) => [250 * x + 40, 250 * y - 7]), 5), "corda fora");
mesma("girado 5° em torno do ataque", selig("x", mapa(([x, y]) => [x * Math.cos(0.0873) + y * Math.sin(0.0873), y * Math.cos(0.0873) - x * Math.sin(0.0873)]), 7));
mesma("começa no bordo de ataque", selig("x", [...base.slice(34), ...base.slice(0, 35)], 7), "começava no bordo de ataque");
mesma("ataque à direita", selig("x", mapa(([x, y]) => [1 - x, y]), 7), "à direita");
mesma("base do bordo de fuga desenhada", selig("x", [[1, 0], ...base, [1, 0]], 7));
mesma("Lednicer sem contagem", lednicer("x", base, 7).replace(/\n .*\..*\n/, "\n"));
mesma("Lednicer com contagem errada", lednicer("x", base, 7).replace(" 35.  35.", " 30.  35."), "não confere");
mesma("Lednicer com o intradorso primeiro", (() => {
  const c = base.slice(0, 35).reverse(), b = base.slice(34);
  return `x\n35 35\n${linhas(b, 7)}\n${linhas(c, 7)}`;
})(), "sentido invertido");
mesma("limites da malha na 2ª linha", t7.replace("\n", "\n -1.5 2.5 -2.0 2.0\n"));
mesma("comentário no meio", t7.replace(/\n(?= 0\.0)/, "\n# intradorso\n"), "ignorada");
{
  const fechado = naca("2412", "fechado");
  const p = perfilDeTexto(selig("x", fechado.slice(0, -1), 7));
  verdade("lê: fechado sem repetir o último ponto", igual(p.grandezas, perfilNaca("2412", "fechado").grandezas, 0.03), p.avisos.join("; "));
  // fundo reto: o intradorso é só ataque → fuga
  const reto: P2[] = [...naca("0012", "fechado").slice(0, 35), [1, 0]];
  const r = perfilDeTexto(selig("fundo reto", reto, 7));
  perto("lê: fundo reto com um só trecho no intradorso", r.grandezas.espessura, 6, 0.2);
  verdade("fundo reto continua como Selig", r.origem === "selig");
}
{
  const p = perfilDeTexto(selig("x", mapa(([x, y]) => [250 * x + 40, 250 * y - 7]), 5));
  const q = p.originais.map((o) => aplicarTransformacao(o, p.transformacao));
  verdade("originais guardados e transformação leva aos normalizados", p.originais.length === base.length && q.every((a, i) => Math.hypot(a[0] - base[i][0], a[1] - base[i][1]) < 1e-6));
}

// ---------- 5: arquivos ruins ----------
recusa("vazio", () => perfilDeTexto("  \n\n"), "vazio");
recusa("só texto", () => perfilDeTexto("Isto é uma carta.\nNão tem coordenadas.\n"), "Nenhuma coordenada");
recusa("binário", () => perfilDeTexto("PNG\u0000\u0001\u0002"), "Não é um arquivo de texto");
recusa("3 pontos", () => perfilDeTexto("x\n1 0\n0 0\n1 0.1\n"), "o mínimo é 10");
recusa("9 pontos diferentes e repetidos", () => perfilDeTexto(selig("x", naca("0012", "aberto", 5).flatMap((p) => [p, p]))), "o mínimo é 10");
recusa("todos iguais", () => perfilDeTexto("x\n" + "0.5 0.5\n".repeat(20)), "iguais");
recusa("só o extradorso", () => perfilDeTexto(selig("x", base.slice(0, 35))), "Falta uma das superfícies");
recusa("contorno em 8", () => perfilDeTexto(selig("x", naca("0012").map(([x, y]) => [x, x > 0.5 ? -y : y]))), "se cruza");
recusa("pontos embaralhados", () => perfilDeTexto(selig("x", base.map((_, i) => base[(i * 29) % base.length]))), "");
recusa("sem espessura", () => perfilDeTexto(selig("x", naca("0012").map(([x]) => [x, 0]))), "área nula");
recusa("dois elementos", () => perfilDeTexto(t7 + "999.0 999.0\n" + linhas(base, 6)), "mais de um elemento");
recusa("pontos demais", () => perfilDeTexto(selig("x", naca("0012", "aberto", 3000))), "Pontos demais");
recusa("texto entre os pontos", () => perfilDeTexto(t7.replace(/\n/g, "\nabc\n")), "não são pares");
{
  // lixo aleatório (semente fixa): sempre termina, com perfil válido ou recusa
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let outros = 0, validos = 0;
  for (let k = 0; k < 400; k++) {
    const q: P2[] = k % 2 ? base.map(([x, y]) => [x + (r() - 0.5) * 0.01 * r(), y + (r() - 0.5) * 0.01 * r()]) : Array.from({ length: 5 + Math.floor(r() * 20) }, () => [r(), r() - 0.5]);
    try {
      const p = perfilDeTexto(selig("x", q));
      if (![...p.extradorso, ...p.intradorso].flat().every(Number.isFinite) || !chaves.every((c) => Number.isFinite(p.grandezas[c]))) outros++;
      validos++;
    } catch (e) {
      if ((e as Error).constructor.name !== "ErroAerofolio") outros++;
    }
  }
  verdade("400 contornos aleatórios: perfil válido ou recusa com motivo", outros === 0, `(${validos} válidos)`);
}

// ---------- família ----------
for (const [nome, f] of [
  ["NACA 2412", "NACA 4"], ["naca0012", "NACA 4"], ["NACA 23012 AIRFOIL", "NACA 5"], ["NACA 0012-64", "outros"], ["NACA 63-412", "NACA 6"], ["NACA 64A010", "NACA 6"],
  ["NACA 63(2)-615", "NACA 6"], ["NACA 63012", "outros"], ["NACA 16012", "outros"], ["NACA 2412 modified", "outros"], ["EPPLER 387 AIRFOIL", "Eppler"], ["E387", "Eppler"],
  ["S1223", "Selig"], ["Selig S7055", "Selig"], ["SD7037-092-88", "outros"], ["SD7037", "Selig"], ["S809", "outros"], ["CLARK Y AIRFOIL", "Clark"], ["Clarkson", "outros"],
  ["GOE 417A", "Göttingen"], ["FX 63-137", "Wortmann"], ["Perfil do Johann", "outros"], ["", "outros"],
] as const) verdade(`família de "${nome}"`, familiaPeloNome(nome) === f, familiaPeloNome(nome));

// ---------- guardar na peça e reabrir sem o catálogo ----------
for (const p of [ref, n12]) verdade(`${p.nome}: guardar em JSON e reabrir idêntico`, JSON.stringify(JSON.parse(JSON.stringify(p))) === JSON.stringify(p) && JSON.parse(JSON.stringify(p)).extradorso.every((q: P2, i: number) => q[0] === p.extradorso[i][0] && q[1] === p.extradorso[i][1]));

// ---------- .zip e relatório ----------
const u8 = (s: string) => new TextEncoder().encode(s);
interface Entrada { nome: string; dados: Uint8Array; guardar?: boolean; senha?: boolean; crc?: number; declarado?: number }
function zipar(es: Entrada[]): Uint8Array {
  const locais: Buffer[] = [], centrais: Buffer[] = [];
  let o = 0;
  for (const e of es) {
    const nome = Buffer.from(e.nome, "utf8"), corpo = e.guardar ? Buffer.from(e.dados) : deflateRawSync(e.dados);
    const c = Buffer.alloc(26);
    c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800 | (e.senha ? 1 : 0), 2); c.writeUInt16LE(e.guardar ? 0 : 8, 4);
    c.writeUInt32LE(e.crc ?? crcNode(e.dados), 10); c.writeUInt32LE(corpo.length, 14); c.writeUInt32LE(e.declarado ?? e.dados.length, 18); c.writeUInt16LE(nome.length, 22);
    const l = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), c, nome, corpo]);
    const fim = Buffer.alloc(14);
    fim.writeUInt32LE(o, 10);
    centrais.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), c, fim, nome]));
    locais.push(l);
    o += l.length;
  }
  const dir = Buffer.concat(centrais), f = Buffer.alloc(22);
  f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(es.length, 8); f.writeUInt16LE(es.length, 10); f.writeUInt32LE(dir.length, 12); f.writeUInt32LE(o, 16);
  return new Uint8Array(Buffer.concat([...locais, dir, f]));
}
{
  const cat = new Catalogo();
  verdade(`catálogo de fábrica: ${NACA_DE_FABRICA.length} NACA no índice, sem coordenadas`, cat.itens().length === NACA_DE_FABRICA.length && cat.itens().every((i) => !("extradorso" in i)));
  const latin = new Uint8Array([...u8("G"), 0xf6, ...u8("ttingen 417\n"), ...u8(linhas(naca("4409"), 5))]);
  const progresso: number[] = [];
  const z = zipar([
    { nome: "perfis/", dados: new Uint8Array(), guardar: true },
    { nome: "perfis/n2412.dat", dados: u8(t7) },
    { nome: "../../etc/n0012.DAT", dados: u8(selig("NACA 0012", naca("0012"), 4)), guardar: true },
    { nome: "perfis/goe.txt", dados: latin },
    { nome: "copia/n2412.dat", dados: u8(lednicer("NACA 2412", base, 7)) },
    { nome: "outro/n2412.dat", dados: u8(selig("NACA 2412", naca("2415"), 6)) },
    { nome: "perfis/leia.md", dados: u8("oi") },
    { nome: "perfis/vazio.dat", dados: new Uint8Array(), guardar: true },
    { nome: "__MACOSX/perfis/._n2412.dat", dados: u8("x") },
    { nome: "perfis/crc.dat", dados: u8(t7), crc: 1 },
    { nome: "perfis/senha.dat", dados: u8(t7), senha: true },
    { nome: "perfis/bomba.dat", dados: new Uint8Array(3e6), declarado: 100 },
    { nome: "perfis/dentro.zip", dados: u8("PK") },
  ]);
  const r = await importarArquivos(cat, [{ nome: "perfis.zip", dados: z }, { nome: "C:\\x\\solto.dat", dados: u8(selig("Meu perfil", naca("6412"))) }], { aoProgredir: (n) => progresso.push(n) });
  verdade("zip: 5 entram (compactado, armazenado, windows-1252, homônimo, solto)", r.entraram.map((e) => e.nome).join("|") === "NACA 2412|NACA 0012|Göttingen 417|NACA 2412 (2)|Meu perfil", r.entraram.map((e) => e.nome).join("|"));
  verdade("zip: nome interno vira só rótulo", r.entraram[1].arquivo === "n0012.DAT" && r.entraram[4].arquivo === "solto.dat");
  const por = (a: string) => r.fora.filter((f) => f.arquivo === a).map((f) => f.motivo).join();
  for (const [a, m] of [["n2412.dat", "Repetido"], ["leia.md", "Não é .dat"], ["vazio.dat", "vazio"], ["._n2412.dat", "sistema"], ["crc.dat", "corrompido"], ["senha.dat", "senha"], ["bomba.dat", "grande demais"], ["dentro.zip", "dentro de outro"]])
    verdade(`fora: ${a}`, por(a).includes(m), `→ "${por(a)}"`);
  verdade("relatório soma todos os arquivos", r.entraram.length + r.fora.length === 13 && progresso.at(-1) === 13, resumoImportacao(r));
  verdade("resumo", resumoImportacao(r).startsWith("5 perfis importados; 8 ficaram de fora: 1 × "));

  const novo = new Catalogo();
  novo.abrir(JSON.parse(JSON.stringify(cat.exportar())));
  verdade("catálogo guardado e reaberto", JSON.stringify(novo.itens()) === JSON.stringify(cat.itens()) && JSON.stringify(novo.perfil("imp:meu perfil")) === JSON.stringify(cat.perfil("imp:meu perfil")) && novo.perfil("naca:2412")!.nome === "NACA 2412" && novo.perfil("imp:nada") === null);

  const ruim = async (nome: string, dados: Uint8Array, trecho: string, limites = LIMITES_ZIP) => {
    const x = await importarArquivos(new Catalogo([]), [{ nome: "a.zip", dados }], { limites });
    verdade(`zip ruim: ${nome}`, !x.entraram.length && x.fora.length > 0 && x.fora.every((f) => f.motivo.includes(trecho)), `→ "${x.fora[0]?.motivo}"`);
  };
  await ruim("não é zip", u8("isto não é um zip"), "corrompido");
  await ruim("cortado", z.slice(0, 900), "corrompido");
  await ruim("sem arquivos", zipar([]), "vazio");
  await ruim("arquivos demais", z, "o limite é 3", { ...LIMITES_ZIP, arquivos: 3 });
  await ruim("grande demais", z, "passa de", { ...LIMITES_ZIP, zip: 100 });
  const estragado = zipar([{ nome: "a.dat", dados: u8(t7) }]);
  estragado.fill(0xff, 40, 200);
  await ruim("dados estragados", estragado, "orrompid");
  const x = await importarArquivos(new Catalogo([]), [{ nome: "a.zip", dados: zipar(["2412", "2415", "2418"].map((d) => ({ nome: `${d}.dat`, dados: u8(selig(d, naca(d))) }))) }], { limites: { ...LIMITES_ZIP, total: 3000 } });
  verdade("zip: limite total de descompactação", x.entraram.length >= 1 && x.fora.length >= 1 && x.fora.every((f) => /limite total|grande demais/.test(f.motivo)), resumoImportacao(x));
}
{
  // catálogo do tamanho do real: tempo de importação e do índice
  const es: Entrada[] = [];
  for (let m = 1; m <= 6; m++) for (let p = 2; p <= 7; p++) for (let t = 4; t <= 30; t++) es.push({ nome: `${m}${p}${t}.dat`, dados: u8(selig(`NACA ${m}${p}${String(t).padStart(2, "0")}`, naca(`${m}${p}${String(t).padStart(2, "0")}`), 5)) });
  const cat = new Catalogo([]), t0 = performance.now();
  const r = await importarArquivos(cat, [{ nome: "g.zip", dados: zipar(es) }]);
  const ms = performance.now() - t0;
  verdade(`importar ${es.length} perfis de um .zip em menos de 20 s`, r.entraram.length === es.length && !r.fora.length && ms < 20000, `${Math.round(ms)} ms; ${resumoImportacao(r)}`);
  verdade("nenhum contorno reamostrado se cruza", cat.itens().every((i) => { const p = cat.perfil(i.id)!; return !cruzamento([...[...p.extradorso].reverse(), ...p.intradorso.slice(1)]); }));
}
verdade("cosseno: 0 → 1", cosseno(0, 61) === 0 && cosseno(60, 61) === 1);

if (falhas) {
  console.error(`${falhas} falha(s) no teste dos aerofólios`);
  process.exit(1);
}
console.log("aerofólios: ok");
