// Aferição independente das fórmulas do WJPlan. Casos, origem e reprovados: docs/global/afericao/wjplan.md.
//   npx tsx scripts/afericao-wjplan.ts            compara o app com o esperado (fica no `pnpm teste`)
//   ... --lista                                   só a tabela de casos em Markdown (não roda o app)
//   ... --calc                                    confere o ESPERADO no LibreOffice Calc (não roda o app)
//   ... --tabela                                  tabela só do que reprovou
// O esperado nunca sai do app: conta à mão (M), identidade (I), algoritmo escrito aqui (A), descrição que o
// próprio app mostra da função (D) ou convenção de planilha confirmada no LibreOffice Calc (C).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

type Dado = number | string | boolean | { f: string };
class Err { constructor(public c: string) {} }
type Esp = number | string | boolean | Err;
interface Caso { id: string; f: string; esp: Esp; org: string; tol: number; nota: string }
interface Varr { id: string; nome: string; org: string; roda: (x: Ap) => string[] | number; n: number }
const N_D = new Err("#N/D"), DIV = new Err("#DIV/0!"), NUM = new Err("#NÚM!"), VAL = new Err("#VALOR!"), REF = new Err("#REF!");
/** Qualquer erro: o código (#NÚM!, #VALOR!…) varia entre programas e não é julgado. */
const ERR = new Err("algum erro");

// ---------- folha de dados "D" ----------
const D: Record<string, Dado> = {
  // A: coluna misturada (A3 vazia, A6 texto "30", A7 fórmula que dá "")
  A1: 10, A2: 20, A4: "abc", A5: true, A6: "30", A7: { f: '=""' }, A8: -5,
  // B: amostra (média 5, Σ(x−5)² = 32)
  B1: 2, B2: 4, B3: 4, B4: 4, B5: 5, B6: 5, B7: 7, B8: 9,
  // C: fluxo de caixa
  C1: -1000, C2: 300, C3: 400, C4: 500, C5: 200,
  // E:H lista de materiais (H4 vazia)
  E1: "Item", F1: "Qtd", G1: "Preço", H1: "Obs",
  E2: "Parafuso M6", F2: 100, G2: 0.35, H2: "a", E3: "Porca M6", F3: 100, G3: 0.12, H3: "b",
  E4: "Chapa 2 mm", F4: 3, G4: 185.5, E5: "Parafuso M8", F5: 40, G5: 0.6, H5: "a", E6: "Pé", F6: 4, G6: 12, H6: "c",
  // I:J faixas crescentes com cabeçalho
  I1: "Faixa", J1: "Taxa", I2: 0, J2: 0, I3: 1000, J3: 0.05, I4: 5000, J4: 0.1, I5: 10000, J5: 0.15,
  // K: erro no meio
  K1: 1, K2: { f: "=1/0" }, K3: 3, L1: "x", L2: "x", L3: "y",
  // M: datas 15/01, 31/01, 28/02, 10/03 de 2026 e valores em N
  M1: 46037, M2: 46053, M3: 46081, M4: 46091, N1: 1, N2: 2, N3: 4, N4: 8,
  // P decrescente; Q horizontal em R1:T2
  P1: 40, P2: 30, P3: 20, P4: 10, R1: 1, S1: 2, T1: 3, R2: "um", S2: "dois", T2: "três",
  // U: 0,1 dez vezes; V: "Pe" e "Pé"; W: números e textos parecidos
  U1: 0.1, U2: 0.2, V1: "Pe", V2: "Pé", W1: 10, W2: 15, W3: "10", W4: "20", W5: "1a",
};

const casos: Caso[] = [], varr: Varr[] = [];
const c = (id: string, f: string, esp: Esp, org: string, nota = "", tol = 1e-9) => casos.push({ id, f: "=" + f, esp, org, tol, nota });

// ---------- referências próprias ----------
/** Saldo período a período: o que sobra de `vp` com pagamentos `p` (tipo 1 = no começo). */
const saldo = (t: number, n: number, p: number, vp: number, tipo = 0) => {
  let s = vp;
  for (let i = 0; i < n; i++) s = tipo ? (s + p) * (1 + t) : s * (1 + t) + p;
  return s;
};
/** Zero por bisseção. */
const zero = (f: (x: number) => number, a: number, b: number) => {
  let fa = f(a);
  for (let i = 0; i < 300; i++) { const m = (a + b) / 2, fm = f(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m; }
  return (a + b) / 2;
};
const vpl0 = (r: number, xs: number[]) => { let s = 0; for (let i = xs.length - 1; i >= 0; i--) s = s / (1 + r) + xs[i]; return s; };
const pgto = (t: number, n: number, vp: number, vf = 0, tipo = 0) => { // o saldo é linear no pagamento
  const s0 = saldo(t, n, 0, vp, tipo), s1 = saldo(t, n, 1, vp, tipo);
  return (-vf - s0) / (s1 - s0);
};
const vpDe = (t: number, n: number, p: number, vf = 0, tipo = 0) => {
  const s0 = saldo(t, n, p, 0, tipo), s1 = saldo(t, n, p, 1, tipo);
  return (-vf - s0) / (s1 - s0);
};
const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
const diasMes = (a: number, m: number) => (m === 2 ? (bissexto(a) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
/** Dias corridos desde 01/03/1900, que é o número de série 61 em qualquer planilha. */
const serie = (a: number, m: number, d: number) => {
  let s = 61;
  for (let x = 1900; x < a; x++) s += bissexto(x) ? 366 : 365;
  for (let x = 1; x < m; x++) s += diasMes(a, x);
  return s + d - 1 - 59; // 59 dias de jan+fev de 1900
};
/** Dia da semana pela congruência de Zeller: 0 = domingo. */
const semana = (a: number, m: number, d: number) => {
  if (m < 3) { m += 12; a--; }
  return (d + Math.floor((13 * (m + 1)) / 5) + a + Math.floor(a / 4) - Math.floor(a / 100) + Math.floor(a / 400) + 6) % 7;
};
let semente = 20261227;
const sorte = () => ((semente = (semente * 48271) % 2147483647) / 2147483647); // gerador de Lehmer: sempre a mesma lista

// ---------- FIN: financeiras ----------
c("FIN1", "PGTO(0,01;12;10000)", pgto(0.01, 12, 10000), "A", "saldo mês a mês chega a zero");
c("FIN2", "PGTO(0,01;12;10000;0;1)", pgto(0.01, 12, 10000, 0, 1), "A", "pagamento no começo");
c("FIN3", "PGTO(0,015;48;80000;-20000)", pgto(0.015, 48, 80000, -20000), "A", "com valor residual");
c("FIN4", "PGTO(0;10;1000)", -100, "M", "taxa zero");
c("FIN5", "PGTO(0,01;0;1000)", NUM, "C", "zero períodos");
c("FIN6", "VF(0,005;24;-200;-1000)", -saldo(0.005, 24, -200, -1000), "A");
c("FIN7", "VF(0,005;24;-200;-1000;1)", -saldo(0.005, 24, -200, -1000, 1), "A");
c("FIN8", "VF(0,1;2;0;-100)", 121, "M");
c("FIN9", "VF(0;5;-10;-100)", 150, "M");
c("FIN10", "VP(0,01;36;-500)", vpDe(0.01, 36, -500), "A");
c("FIN11", "VP(0,01;36;-500;-3000;1)", vpDe(0.01, 36, -500, -3000, 1), "A");
c("FIN12", "VP(0,1;1;0;-110)", 100, "M");
c("FIN13", "VP(0;4;-25)", 100, "M");
c("FIN14", "PGTO(0,02;30;VP(0,02;30;-750))", -750, "I", "ida e volta");
c("FIN15", "VPL(0,1;110;121)", 200, "M", "110/1,1 + 121/1,21");
c("FIN16", "VPL(0,08;D!C2:C5)+D!C1", vpl0(0.08, [-1000, 300, 400, 500, 200]), "A");
c("FIN17", "VPL(0;D!C1:C5)", 400, "M");
c("FIN18", "VPL(0,1;D!A1:A8)", 10 / 1.1 + 20 / 1.21 - 5 / 1.331, "D", "só números; no Calc o lógico conta como 1");
c("FIN19", "VPL(-1;100)", ERR, "C", "divide por zero");
c("FIN20", "TIR(D!C1:C5)", zero((r) => vpl0(r, [-1000, 300, 400, 500, 200]), 0, 1), "A");
c("FIN21", "TIR(D!C1:C2)", -0.7, "M", "−1000 e +300: 300/1000 − 1");
c("FIN22", "TIR(D!F2:F6)", ERR, "C", "só entradas: não existe taxa");
c("FIN23", "VPL(TIR(D!C1:C5);D!C2:C5)", 1000, "I", "TIR zera o VPL");
c("FIN24", 'PGTO("abc";12;1000)', VAL, "C");
c("FIN25", "PGTO(D!K2;12;1000)", DIV, "C", "erro se propaga");

// ---------- ARR: arredondamento e divisão ----------
for (const [i, [f, v]] of ([
  ["ARRED(2,5;0)", 3], ["ARRED(-2,5;0)", -3], ["ARRED(1,005;2)", 1.01], ["ARRED(1234,5678;2)", 1234.57], ["ARRED(1250;-2)", 1300],
  ["ARRED(0,5;0)", 1], ["ARRED(0,49999;0)", 0], ["ARREDONDAR.PARA.CIMA(3,2;0)", 4], ["ARREDONDAR.PARA.CIMA(-3,2;0)", -4],
  ["ARREDONDAR.PARA.CIMA(2,1;1)", 2.1], ["ARREDONDAR.PARA.BAIXO(3,99;0)", 3], ["ARREDONDAR.PARA.BAIXO(-3,99;0)", -3], ["ARREDONDAR.PARA.BAIXO(1299;-2)", 1200],
  ["TRUNCAR(8,9)", 8], ["TRUNCAR(-8,9)", -8], ["TRUNCAR(3,14159;3)", 3.141], ["INT(8,9)", 8], ["INT(-8,9)", -9], ["INT(-0,2)", -1],
  ["RESTO(7;3)", 1], ["RESTO(-7;3)", 2], ["RESTO(7;-3)", -2], ["RESTO(-7;-3)", -1], ["RESTO(5,5;2)", 1.5],
  ["TETO(10,1;5)", 15], ["TETO(1,1;0,1)", 1.1], ["TETO(2,3;0,1)", 2.3], ["TETO(15;5)", 15], ["TETO(-2,5;1)", -2],
  ["ARREDMULTB.BAIXO(14,9;5)", 10], ["ARREDMULTB.BAIXO(0,6;0,1)", 0.6], ["ARREDMULTB.BAIXO(0,3;0,1)", 0.3],
  ["ARREDMULTB(10;3)", 9], ["ARREDMULTB(7,5;5)", 10], ["ARREDMULTB(1,3;0,2)", 1.4], ["ARREDMULTB(-10;-3)", -9], ["ARREDMULTB(0;3)", 0],
] as [string, number][]).entries()) c(`ARR${i + 1}`, f, v, "M");
c("ARR40", "RESTO(7;0)", DIV, "M");

c("ARR42", "TETO(5;0)", 0, "C");
c("ARR43", 'ARRED("abc";2)', VAL, "C");
c("ARR44", "ARRED(D!A3;2)", 0, "C", "célula vazia vale 0");
c("ARR45", "ARRED(2,99;1,9)", 3, "C", "dígitos truncados para 1");

// ---------- MAT ----------
c("MAT1", "SOMA(D!B1:B8)", 40, "M");
c("MAT2", "SOMA(D!A1:A8)", 25, "D", "só números; no Calc o lógico conta como 1");
c("MAT3", "SOMA(D!A1;D!A4;D!A2)", 30, "C", "célula com texto apontada sozinha também fica fora");
c("MAT4", "SOMA(D!A1;D!A6)", 10, "C", 'célula com o texto "30" fica fora');
c("MAT5", "SOMA(D!A1;D!A7)", 10, "C", 'célula com fórmula que dá ""');
c("MAT6", 'SOMA(1;"2";VERDADEIRO)', 4, "D", "valores escritos na fórmula são convertidos");
c("MAT7", "SOMA(D!K1:K3)", DIV, "C", "erro se propaga");
c("MAT8", "PRODUTO(D!A1:A2;0,5)", 100, "M");
c("MAT9", "PRODUTO(D!A3:A4)", 0, "C", "nenhum número no intervalo");
c("MAT10", "SOMAQUAD(3;4)", 25, "M");
c("MAT11", "SOMARPRODUTO(D!F2:F6;D!G2:G6)", 35 + 12 + 556.5 + 24 + 48, "M");
c("MAT12", 'SOMARPRODUTO((D!H2:H6="a")*D!F2:F6)', 140, "M");
c("MAT13", "SOMARPRODUTO(D!F2:F6;D!G2:G5)", VAL, "C", "tamanhos diferentes");
c("MAT14", "SOMARPRODUTO(D!A1:A2;D!A4:A5)", 0, "D", "só números; no Calc o lógico conta como 1");
c("MAT15", "ABS(-3,5)", 3.5, "M"); c("MAT16", "SINAL(-3)+SINAL(0)+SINAL(9)*10", 9, "M");
c("MAT17", "RAIZ(2)^2", 2, "I"); c("MAT18", "RAIZ(-1)", ERR, "C");
c("MAT19", "POTÊNCIA(2;10)", 1024, "M"); c("MAT20", "POTÊNCIA(4;-0,5)", 0.5, "M");
c("MAT21", "EXP(1)", (() => { let s = 0, t = 1; for (let i = 1; i < 30; i++) { s += t; t /= i; } return s; })(), "A", "série de Taylor");
c("MAT22", "LN(EXP(3,7))", 3.7, "I"); c("MAT23", "LN(0)", ERR, "C"); c("MAT24", "EXP(1000)", NUM, "C");
c("MAT25", "LOG10(1000)", 3, "M"); c("MAT26", "LOG(8;2)", 3, "M"); c("MAT27", "INT(LOG(1000))", 3, "M", "número de casas de 1000"); c("MAT28", "LOG(100)", 2, "D", "base 10 se omitida");
c("MAT29", "LOG(-1)", ERR, "C");
c("MAT30", "MDC(48;36;60)", 12, "M"); c("MAT31", "MMC(4;6;10)", 60, "M"); c("MAT32", "MDC(7;0)", 7, "M"); c("MAT33", "MMC(5;0)", 0, "C");
c("MAT34", "MDC(D!Y1:Y3)", 0, "C", "intervalo vazio"); c("MAT35", "ÉERROS(MMC(D!Y1:Y3))", false, "C", "intervalo vazio dá um número (qual, varia)"); c("MAT36", "MDC(-4;6)", ERR, "C", "negativo");
c("MAT37", "FATORIAL(10)", 3628800, "M"); c("MAT38", "FATORIAL(0)", 1, "M"); c("MAT39", "FATORIAL(-1)", ERR, "C"); c("MAT40", "FATORIAL(4,9)", 24, "C", "trunca"); c("MAT41", "FATORIAL(171)", ERR, "C", "passa do maior número");
c("MAT42", "COMBIN(6;2)", 15, "M"); c("MAT43", "COMBIN(200;2)", 19900, "M", "200·199/2"); c("MAT44", "COMBIN(2;3)", ERR, "C"); c("MAT45", "COMBIN(5,2;2,9)", 10, "C", "trunca os dois");
c("MAT46", "PI()", 16 * [...Array(20).keys()].reduce((s, k) => s + (k % 2 ? -1 : 1) / ((2 * k + 1) * 5 ** (2 * k + 1)), 0) - 4 * [...Array(8).keys()].reduce((s, k) => s + (k % 2 ? -1 : 1) / ((2 * k + 1) * 239 ** (2 * k + 1)), 0), "A", "fórmula de Machin");
c("MAT47", "SEN(PI()/6)", 0.5, "M"); c("MAT48", "COS(PI()/3)", 0.5, "M"); c("MAT49", "TAN(PI()/4)", 1, "M");
c("MAT50", "GRAUS(ASEN(0,5))", 30, "M"); c("MAT51", "GRAUS(ACOS(0,5))", 60, "M"); c("MAT52", "GRAUS(ATAN(1))", 45, "M"); c("MAT53", "RADIANOS(180)/PI()", 1, "M");
c("MAT54", "GRAUS(ATAN2(-1;1))", 135, "M", "x = −1, y = 1");  c("MAT56", "ASEN(2)", NUM, "C");
c("MAT57", "SENH(LN(2))", 0.75, "M", "(2 − ½)/2"); c("MAT58", "COSH(LN(2))", 1.25, "M"); c("MAT59", "TANH(LN(2))", 0.6, "M");

// ---------- EST ----------
c("EST1", "MÉDIA(D!B1:B8)", 5, "M"); c("EST2", "MÉDIA(D!A1:A8)", 25 / 3, "D", "só números; no Calc o lógico conta como 1"); c("EST3", "MÉDIA(D!Y1:Y3)", DIV, "C"); c("EST4", "MÉDIA(D!A1;D!A4)", 10, "C", "célula de texto fica fora");
c("EST5", "MED(D!B1:B8)", 4.5, "M"); c("EST6", "MED(3;1;2)", 2, "M"); c("EST7", "MED(D!Y1:Y3)", ERR, "C");
c("EST8", "MODO(D!B1:B8)", 4, "M"); c("EST9", "MODO(1;2;3)", ERR, "C");
c("EST10", "MÍNIMO(D!A1:A8)", -5, "M"); c("EST11", "MÁXIMO(D!A1:A8)", 20, "M"); c("EST12", "MÁXIMO(D!Y1:Y3)", 0, "C"); c("EST13", "MÍNIMO(D!Y1:Y3)", 0, "C");
c("EST14", "VAR(D!B1:B8)", 32 / 7, "M"); c("EST15", "VARP(D!B1:B8)", 4, "M"); c("EST16", "DESVPAD(D!B1:B8)", Math.sqrt(32 / 7), "M"); c("EST17", "DESVPADP(D!B1:B8)", 2, "M");
c("EST18", "DESVPAD(5)", DIV, "C", "amostra de um só"); c("EST19", "VAR(5)", DIV, "C"); c("EST20", "VARP(5)", 0, "M");
c("EST21", "CONT.NÚM(D!A1:A8)", 3, "D", "só números; no Calc o lógico conta como 1"); c("EST22", "CONT.NÚM(D!A5)", 0, "I", "igual a CONT.NÚM(A5:A5): VERDADEIRO não é número"); c("EST23", "CONT.NÚM(D!A6)", 0, "C", 'célula com o texto "30"'); c("EST24", 'CONT.NÚM(1;"2";"x")', 2, "C");
c("EST25", "CONT.VALORES(D!A1:A8)", 7, "C", 'a fórmula que dá "" conta; só a vazia não'); c("EST26", "CONTAR.VAZIO(D!A1:A8)", 2, "C", 'vazia e ""');
c("EST27", "CONT.VALORES(D!Y1:Y3)", 0, "M");
c("EST28", "MAIOR(D!B1:B8;2)", 7, "M"); c("EST29", "MENOR(D!B1:B8;2)", 4, "M"); c("EST30", "MAIOR(D!B1:B8;9)", ERR, "C"); c("EST31", "MENOR(D!B1:B8;0)", ERR, "C");
c("EST32", "ORDEM(7;D!B1:B8)", 2, "M"); c("EST33", "ORDEM(4;D!B1:B8;1)", 2, "M", "empate: menor posição"); c("EST34", "ORDEM(6;D!B1:B8)", N_D, "C");

// ---------- CRI: critérios ----------
c("CRI1", 'CONT.SE(D!F2:F6;">=40")', 3, "M"); c("CRI2", "CONT.SE(D!F2:F6;100)", 2, "M"); c("CRI3", 'CONT.SE(D!E2:E6;"parafuso*")', 2, "M", "curinga, sem diferenciar maiúscula"); c("CRI4", 'CONT.SE(D!E2:E6;"*M?")', 4, "M");
c("CRI5", 'CONT.SE(D!H2:H6;"<>a")', 3, "C", "vazia também é diferente"); c("CRI6", 'CONT.SE(D!H2:H6;"<>")', 4, "C", "não vazias"); c("CRI7", 'CONT.SE(D!H2:H6;"")', 1, "C", "vazias"); c("CRI8", 'CONT.SE(D!F2:F6;">"&D!F6)', 3, "M");
c("CRI9", 'CONT.SE(D!W1:W5;">12")', 1, "C", 'o texto "20" não é número');  
c("CRI12", 'CONT.SE(D!M1:M4;">=01/02/2026")', 2, "C", "data escrita no critério"); c("CRI13", 'CONT.SE(D!M1:M4;">="&DATA(2026;2;1))', 2, "M"); c("CRI14", 'CONT.SE(D!M1:M4;"31/01/2026")', 1, "C");
c("CRI15", 'SOMASE(D!E2:E6;"Parafuso*";D!F2:F6)', 140, "M"); c("CRI16", 'SOMASE(D!F2:F6;">10")', 240, "M"); c("CRI17", 'SOMASE(D!H2:H6;"a";D!F2)', 140, "C", "só a 1ª célula da soma: o intervalo se completa"); c("CRI18", 'SOMASE(D!E2:E6;"nada";D!F2:F6)', 0, "M");
c("CRI19", 'SOMASE(D!L1:L3;"x";D!K1:K3)', DIV, "C", "erro dentro do que é somado"); c("CRI20", 'SOMASE(D!L1:L3;"y";D!K1:K3)', 3, "C", "erro fora do que é somado");
c("CRI21", 'SOMASES(D!F2:F6;D!H2:H6;"a";D!G2:G6;">0,5")', 40, "M"); c("CRI22", 'SOMASES(D!K1:K3;D!L1:L3;"x")', DIV, "C"); c("CRI23", 'SOMASES(D!F2:F6;D!H2:H5;"a")', VAL, "C", "tamanhos diferentes");
c("CRI24", 'CONT.SES(D!H2:H6;"a";D!F2:F6;">50")', 1, "M"); c("CRI25", 'CONT.SES(D!F2:F6;">=4";D!F2:F6;"<=40")', 2, "M");
c("CRI26", 'MÉDIASE(D!H2:H6;"a";D!F2:F6)', 70, "M"); c("CRI27", 'MÉDIASE(D!H2:H6;"z";D!F2:F6)', DIV, "C"); c("CRI28", 'MÉDIASE(D!L1:L3;"x";D!K1:K3)', DIV, "C", "erro no que entra na média");
c("CRI29", 'MÉDIASES(D!G2:G6;D!F2:F6;"100")', 0.235, "M"); c("CRI30", 'MÉDIASES(D!K1:K3;D!L1:L3;"x")', DIV, "C"); c("CRI31", 'CONT.SE(D!V1:V2;"Pe")', 1, "C", "acento diferencia");
c("CRI32", 'CONT.SE(D!A1:A8;VERDADEIRO)', 1, "C"); c("CRI33", 'CONT.SE(D!K1:K3;">0")', 2, "C", "erro não atende"); c("CRI34", 'CONT.SE(D!E2:E6;"~*")', 0, "C", "~ tira o curinga");
c("CRI35", "CONT.SE(D!I2:I5;D!Y1)", 1, "C", "critério em célula vazia vale 0");

// ---------- DAT ----------
c("DAT1", "DATA(2026;12;27)", serie(2026, 12, 27), "A"); c("DAT2", "DATA(2026;14;1)", serie(2027, 2, 1), "C", "mês 14"); c("DAT3", "DATA(2026;3;0)", serie(2026, 2, 28), "C", "dia 0 = último do mês anterior"); c("DAT4", "DATA(2024;2;29)-DATA(2024;2;28)", 1, "M");
c("DAT5", "DIA(D!M3)*10000+MÊS(D!M3)*100+ANO(D!M3)-2000", 280226, "A"); c("DAT6", "DIAS(DATA(2027;1;1);DATA(2026;1;1))", 365, "M");
c("DAT7", "DATAM(DATA(2026;1;31);1)", serie(2026, 2, 28), "M"); c("DAT8", "DATAM(DATA(2024;2;29);-12)", serie(2023, 2, 28), "M"); c("DAT9", "FIMMÊS(DATA(2024;1;15);1)", serie(2024, 2, 29), "M"); c("DAT10", "FIMMÊS(DATA(2026;12;27);0)", serie(2026, 12, 31), "M");
c("DAT11", "DIA.DA.SEMANA(DATA(2026;12;27))", semana(2026, 12, 27) + 1, "A", "Zeller"); c("DAT12", "DIA.DA.SEMANA(DATA(2026;12;28);2)", 1, "A", "segunda = 1"); c("DAT13", "DIA.DA.SEMANA(DATA(2026;12;27);3)", 6, "C", "tipo 3: segunda = 0"); c("DAT14", "DIA.DA.SEMANA(DATA(2026;12;28);11)", 1, "C", "tipo 11: segunda = 1"); c("DAT15", "DIA.DA.SEMANA(DATA(2026;12;28);99)", ERR, "C", "tipo que não existe");
c("DAT16", "DIATRABALHOTOTAL(DATA(2026;12;21);DATA(2027;1;3))", 10, "M", "seg 21/12 a dom 03/01"); c("DAT17", "DIATRABALHOTOTAL(DATA(2026;12;21);DATA(2027;1;3);DATA(2026;12;25))", 9, "M", "Natal na sexta"); c("DAT18", "DIATRABALHOTOTAL(DATA(2027;1;3);DATA(2026;12;21))", -10, "C", "datas trocadas");
c("DAT19", "DIATRABALHO(DATA(2026;12;24);1;DATA(2026;12;25))", serie(2026, 12, 28), "M", "quinta + 1, com feriado na sexta"); c("DAT20", "DIATRABALHO(DATA(2026;12;28);-1)", serie(2026, 12, 25), "M"); c("DAT21", "DIATRABALHO(DATA(2026;12;27);0)", serie(2026, 12, 27), "C");
c("DAT22", "TEMPO(14;30;0)", 14.5 / 24, "M"); c("DAT23", "TEMPO(27;0;0)", 3 / 24, "C", "passa de um dia"); c("DAT24", "HORA(TEMPO(23;59;58))*10000+MINUTO(TEMPO(23;59;58))*100+SEGUNDO(TEMPO(23;59;58))", 235958, "I");
c("DAT25", 'VALOR("15/01/2026")', serie(2026, 1, 15), "C"); c("DAT26", 'VALOR("31/02/2026")', VAL, "C", "data que não existe"); c("DAT27", 'DIA("31/04/2026")', VAL, "C", "data que não existe"); c("DAT28", 'DIAS("10/03/2026";"10/02/2026")', 28, "M");
c("DAT29", 'VALOR("12:75")', VAL, "C", "75 minutos");

// ---------- PRO ----------
c("PRO1", 'PROCV("Chapa 2 mm";D!E2:G6;3;FALSO)', 185.5, "M"); c("PRO2", 'PROCV("não tem";D!E2:G6;3;FALSO)', N_D, "C"); c("PRO3", "PROCV(7000;D!I2:J5;2)", 0.1, "M", "faixa"); c("PRO4", "PROCV(-1;D!I2:J5;2)", N_D, "C", "abaixo da 1ª faixa"); c("PRO5", "PROCV(10000;D!I2:J5;2;VERDADEIRO)", 0.15, "M");
c("PRO6", "PROCV(7000;D!I1:J5;2)", 0.1, "C", "faixa com o cabeçalho incluído"); c("PRO7", "PROCV(7000;D!I2:J5;5)", ERR, "C"); c("PRO8", 'PROCV("parafuso*";D!E2:G6;2;0)', 100, "C", "curinga"); c("PRO9", "PROCV(D!K2;D!I2:J5;2)", DIV, "C", "procurado é erro"); c("PRO10", 'PROCV("Chapa 2 mm";D!E2:H6;4;0)', 0, "C", "resultado é célula vazia"); c("PRO11", 'PROCV("Pé";D!V1:V2;1;0)', "Pé", "C", "acento diferencia");
c("PRO12", "PROCH(2;D!R1:T2;2;FALSO)", "dois", "M"); c("PRO13", "PROCH(2,9;D!R1:T2;2)", "dois", "M"); c("PRO14", "PROCH(9;D!R1:T2;2;0)", N_D, "C"); c("PRO15", "PROCH(1;D!R1:T2;3;0)", ERR, "C");
c("PRO16", "CORRESP(4;D!B1:B8;0)", 2, "M"); c("PRO17", "CORRESP(6;D!B1:B8)", 6, "M"); c("PRO18", "CORRESP(25;D!P1:P4;-1)", 2, "M", "decrescente: menor ≥ 25"); c("PRO19", "CORRESP(1;D!B1:B8;1)", N_D, "C");
c("PRO20", "ÍNDICE(D!E2:G6;3;2)", 3, "M"); c("PRO21", "ÍNDICE(D!B1:B8;7)", 7, "M"); c("PRO22", "ÍNDICE(D!E2:G6;9;1)", REF, "C"); c("PRO23", "ÍNDICE(D!E2:H6;3;4)", 0, "C", "célula vazia dentro da matriz"); c("PRO24", "SOMA(ÍNDICE(D!F2:G6;0;1))", 247, "C", "linha 0 = coluna inteira"); c("PRO25", 'ÍNDICE(D!G2:G6;CORRESP("Porca M6";D!E2:E6;0))', 0.12, "M"); c("PRO26", "ÍNDICE(D!R2:T2;3)", "três", "C", "uma linha só: o índice é a coluna"); c("PRO27", "ÍNDICE(D!F2:G6;9;0)", REF, "C");
c("PRO28", 'ESCOLHER(2;"a";"b";"c")', "b", "M"); c("PRO29", 'ESCOLHER(4;"a";"b";"c")', VAL, "C"); c("PRO30", 'ESCOLHER(0;"a";"b")', VAL, "C"); c("PRO31", "ESCOLHER(1;D!A3)", 0, "C", "opção é célula vazia");
c("PRO32", "LIN(D!C7)", 7, "M"); c("PRO33", "COL(D!C7)", 3, "M"); c("PRO34", "LIN()", 1000, "D", "sintaxe do app: LIN([ref]); fórmula na linha 1000"); c("PRO35", "COL()", 1, "D", "sintaxe do app: COL([ref]); fórmula na coluna A");
c("PRO36", "LINS(D!A1:C5)", 5, "M"); c("PRO37", "COLS(D!A1:C5)", 3, "M"); c("PRO38", "LINS(D!A:A)", 1048576, "C", "coluna inteira"); c("PRO39", "ÍNDICE(TRANSPOR(D!E2:G6);2;3)", 3, "M");
c("PRO40", 'PROCX("Porca M6";D!E2:E6;D!G2:G6)', 0.12, "M"); c("PRO41", 'PROCX("nada";D!E2:E6;D!G2:G6;"sem")', "sem", "D"); c("PRO42", 'PROCX("nada";D!E2:E6;D!G2:G6)', N_D, "D"); c("PRO43", "PROCX(7000;D!I2:I5;D!J2:J5;;-1)", 0.1, "M", "exata ou próximo menor"); c("PRO44", "PROCX(7000;D!I2:I5;D!J2:J5;;1)", 0.15, "M", "exata ou próximo maior"); c("PRO45", "PROCX(3;D!R1:T1;D!R2:T2)", "três", "M", "horizontal");

// ---------- LOG: condicionais ----------
c("LOG1", 'SE(2>1;"s";"n")', "s", "M"); c("LOG2", 'SE(D!A3;"s";"n")', "n", "C", "vazia = FALSO"); c("LOG3", "SE(FALSO;1)", false, "C"); c("LOG4", "SE(VERDADEIRO;1;1/0)", 1, "C", "o outro lado não conta"); c("LOG5", 'SE("abc";1;2)', VAL, "C"); c("LOG6", "SE(D!K2>0;1;2)", DIV, "C"); c("LOG7", 'SE(D!A3=0;"zero";"n")', "zero", "C"); c("LOG8", 'SE(D!A3="";"vazia";"n")', "vazia", "C");
c("LOG9", "SES(1>2;10;3>2;20)", 20, "M"); c("LOG10", "SES(1>2;10)", N_D, "C"); c("LOG11", "SEERRO(1/0;-1)", -1, "M"); c("LOG12", "SEERRO(5;-1)", 5, "M"); c("LOG13", "SENÃODISP(NÃO.DISP();7)", 7, "M"); c("LOG14", "SENÃODISP(1/0;7)", DIV, "C");
c("LOG15", "E(VERDADEIRO;1;2>1)", true, "M"); c("LOG16", "E(VERDADEIRO;0)", false, "M"); c("LOG17", "OU(FALSO;0;3>2)", true, "M"); c("LOG18", "OU(D!Y1:Y3)", VAL, "C", "nada para testar"); c("LOG19", "XOU(VERDADEIRO;VERDADEIRO;VERDADEIRO)", true, "M"); c("LOG20", "XOU(VERDADEIRO;VERDADEIRO)", false, "M"); c("LOG21", "NÃO(0)", true, "M"); c("LOG22", "E(D!K1:K3)", DIV, "C"); c("LOG23", "VERDADEIRO()", true, "M"); c("LOG24", "FALSO()", false, "M");
c("LOG25", 'PARÂMETRO(2;1;"um";2;"dois";"outro")', "dois", "M"); c("LOG26", 'PARÂMETRO(9;1;"um";2;"dois";"outro")', "outro", "M"); c("LOG27", 'PARÂMETRO(9;1;"um")', N_D, "C"); c("LOG28", 'PARÂMETRO(1/0;1;"um";"outro")', DIV, "C", "expressão com erro");

// ---------- OPE: operadores ----------
c("OPE1", "2+3*4^2", 50, "M"); c("OPE2", "-2^2", 4, "C", "o sinal vem antes da potência"); c("OPE3", "2^3^2", 64, "C", "da esquerda para a direita"); c("OPE4", "200*15%", 30, "M"); c("OPE5", "1/0", DIV, "M"); c("OPE6", '"5"+3', 8, "C"); c("OPE7", '"a"+1', VAL, "C"); c("OPE8", '"5"=5', false, "C", "texto não é número"); c("OPE9", '"a"="A"', true, "C"); c("OPE10", '"pé"="pe"', false, "C", "acento diferencia");
c("OPE11", "0,1+0,2=0,3", true, "C", "sobra binária (15 dígitos)"); c("OPE12", "(0,1+0,2)-0,3", 0, "C", "idem na subtração final", 1e-300); c("OPE13", '1,5&" kg"', "1,5 kg", "C"); c("OPE14", '1/3&""', "0,333333333333333", "C", "15 dígitos"); c("OPE15", '0,1+0,2&""', "0,3", "C"); c("OPE16", 'VERDADEIRO&""', "VERDADEIRO", "D");  c("OPE18", 'VALOR(1234567890123456&"")', 1234567890123456, "I", "ida e volta por texto, 15 dígitos", 1e-14);
 c("OPE20", '"b">"a"', true, "M"); c("OPE21", '"a">1', true, "C", "texto > número"); c("OPE22", "FALSO>\"z\"", true, "D", "lógico > texto"); c("OPE23", "10%^2", 0.01, "M"); c("OPE24", "D!K2&\"x\"", DIV, "C"); c("OPE25", "D!A3+1", 1, "C"); c("OPE26", "1E308*10", NUM, "C", "estouro");
c("OPE27", "SOMA(SE(D!B1:B8>4;D!B1:B8;0))", 26, "M", "SE elemento a elemento (fórmula matricial)"); c("OPE28", "SOMA(SEERRO(D!K1:K3;0))", 4, "M", "SEERRO elemento a elemento (fórmula matricial)"); c("OPE29", "SOMA(D!F2:F6*D!G2:G6)", 675.5, "M", "fórmula matricial"); c("OPE30", "SOMA(ARRED(D!G2:G6;0))", 0 + 0 + 186 + 1 + 12, "M", "arredondar elemento a elemento (fórmula matricial)");

// ---------- TXT ----------
c("TXT1", 'CONCAT("a";1,5;D!E1)', "a1,5Item", "C"); c("TXT2", 'UNIRTEXTO("; ";VERDADEIRO;D!H2:H6)', "a; b; a; c", "M"); c("TXT3", 'UNIRTEXTO("-";FALSO;D!H3:H5)', "b--a", "M"); c("TXT4", 'NUM.CARACT("aço 1020")', 8, "M"); c("TXT5", 'MAIÚSCULA("ação")', "AÇÃO", "M"); c("TXT6", 'MINÚSCULA("AÇÃO")', "ação", "M"); c("TXT7", 'PRI.MAIÚSCULA("joão da SILVA")', "João Da Silva", "C"); c("TXT8", 'ARRUMAR("  a   b ")', "a b", "M"); c("TXT9", 'LIMPAR("a"&CARACT(10)&"b")', "ab", "M"); c("TXT10", 'CÓDIGO("A")', 65, "M"); c("TXT11", "CARACT(65)", "A", "M");  c("TXT13", "CARACT(2000000)", VAL, "C", "código que não existe");
c("TXT14", 'ESQUERDA("abcdef";3)', "abc", "M"); c("TXT15", 'ESQUERDA("abc")', "a", "M"); c("TXT16", 'DIREITA("abcdef";2)', "ef", "M"); c("TXT17", 'DIREITA("abc";0)', "", "M"); c("TXT18", 'EXT.TEXTO("abcdef";3;2)', "cd", "M"); c("TXT19", 'EXT.TEXTO("abc";0;2)', VAL, "C"); c("TXT20", 'ESQUERDA("abc";-1)', VAL, "C"); c("TXT21", 'PROCURAR("c";"abcabc";4)', 6, "M"); c("TXT22", 'PROCURAR("A";"abc")', VAL, "M"); c("TXT23", 'LOCALIZAR("B?";"abcabd")', 2, "M"); c("TXT24", 'LOCALIZAR("~?";"a?b")', 2, "C", "~ tira o curinga"); c("TXT25", 'PROCURAR("a";"abc";0)', VAL, "C");
c("TXT26", 'SUBSTITUIR("1-2-3";"-";"/")', "1/2/3", "M"); c("TXT27", 'SUBSTITUIR("1-2-3";"-";"/";2)', "1-2/3", "M"); c("TXT28", 'SUBSTITUIR("1-2-3";"-";"/";0)', VAL, "C"); c("TXT29", 'SUBSTITUIR("aaaa";"aa";"b";2)', "aab", "C", "ocorrências não se sobrepõem"); c("TXT30", 'MUDAR("abcdef";2;3;"X")', "aXef", "M"); c("TXT31", 'MUDAR("abc";0;1;"X")', VAL, "C"); c("TXT32", 'REPT("ab";3)', "ababab", "M"); c("TXT33", 'REPT("a";-1)', VAL, "C"); c("TXT34", 'EXATO("a";"A")', false, "M"); c("TXT35", 'VALOR("1.234,56")', 1234.56, "M"); c("TXT36", 'VALOR("abc")', VAL, "C"); c("TXT37", 'T(5)&T("x")', "x", "C"); c("TXT38", 'VALOR("12,5%")', 0.125, "M");
for (const [i, [f, v, n]] of ([
  ['TEXTO(1234,5;"#.##0,00")', "1.234,50"], ['TEXTO(7;"000")', "007", "zeros à esquerda (código de peça)"], ['TEXTO(0,285;"0%")', "29%", "igual a ARRED(0,285;2); o Calc mostra 28%"], ['TEXTO(0,5;"0,0#")', "0,5", "# não mostra zero"], ['TEXTO(1234,5;"R$ #.##0,00")', "R$ 1.234,50", "texto fixo no formato"], ['TEXTO(12;"0"" kg""")', "12 kg", "texto entre aspas"], ['TEXTO(46383;"dd/mm/aaaa")', "27/12/2026"], ['TEXTO(46383;"d/m/aa")', "27/12/26"], ['TEXTO(46037;"d/m")', "15/1"], ['TEXTO(46383;"mmmm")', "dezembro", "mês por extenso"], ['TEXTO(46383;"dddd")', "domingo", "dia por extenso"], ['TEXTO(0,604166666666667;"hh:mm")', "14:30"], ['TEXTO(1,5;"[h]:mm")', "36:00", "horas acumuladas"], ['TEXTO(1234,5;"0,00E+00")', "1,23E+03", "científico (1,2345)"], ['TEXTO(1,005;"0,00")', "1,01"], ['TEXTO(-1234,5;"#.##0,0")', "-1.234,5"], ['TEXTO("abc";"0,00")', "abc"],
] as [string, string, string?][]).entries()) c(`TXT${40 + i}`, f, v, i === 2 ? "I" : "C", n ?? "");

// ---------- INF ----------
for (const [i, [f, v, n]] of ([
  ["ÉCÉL.VAZIA(D!A3)", true], ["ÉCÉL.VAZIA(D!A7)", false, 'fórmula que dá ""'], ["ÉNÚM(D!A1)", true], ["ÉNÚM(D!A6)", false, 'texto "30"'], ["ÉTEXTO(D!A4)", true], ["ENÃO.TEXTO(D!A3)", true], ["ÉLÓGICO(D!A5)", true], ["ÉERRO(NÃO.DISP())", false, "exceto #N/D"], ["ÉERRO(1/0)", true], ["ÉERROS(NÃO.DISP())", true], ["ENÃO.DISP(NÃO.DISP())", true], ["ENÃO.DISP(1/0)", false],
  ["ÉPAR(-4)", true], ["ÉÍMPAR(-3)", true], ["ÉPAR(2,9)", true, "trunca"], ['ÉPAR("abc")', ERR], ["ÉÍMPAR(D!K2)", DIV, "erro se propaga"],
  ["N(VERDADEIRO)", 1], ['N("abc")', 0], ["TIPO(1)", 1], ['TIPO("a")', 2], ["TIPO(VERDADEIRO)", 4, "descrição do app"], ["TIPO(1/0)", 16], ["NÃO.DISP()", N_D],
] as [string, Esp, string?][]).entries()) c(`INF${i + 1}`, f, v, n === "descrição do app" ? "D" : "C", n ?? "");

// ---------- UNI: cada unidade pela definição (SI, polegada 25,4 mm, libra 0,45359237 kg, g 9,80665) ----------
const LB = 0.45359237, G = 9.80665, IN = 0.0254, FT = 12 * IN;
const UN: [string, string, number, string?][] = [
  ["mm", "m", 1e-3], ["cm", "m", 1e-2], ["km", "m", 1e3], ["in", "m", IN], ["pol", "m", IN], ["ft", "m", FT], ["yd", "m", 3 * FT], ["mi", "m", 5280 * FT],
  ["g", "kg", 1e-3], ["t", "kg", 1e3], ["lbm", "kg", LB], ["ozm", "kg", LB / 16], ["kN", "N", 1e3], ["kgf", "N", G], ["lbf", "N", LB * G], ["dyn", "N", 1e-5],
  ["kPa", "Pa", 1e3], ["MPa", "Pa", 1e6], ["GPa", "Pa", 1e9], ["bar", "Pa", 1e5], ["psi", "Pa", (LB * G) / IN ** 2], ["atm", "Pa", 101325], ["mmHg", "Pa", 13595.1 * G * 1e-3, "coluna de mercúrio; o torr (atm/760) difere 1,4·10⁻⁷: tolerância 10⁻⁶"],
  ["kJ", "J", 1e3], ["cal", "J", 4.1868, "caloria internacional; a termoquímica (4,184) é outra"], ["kcal", "J", 4186.8], ["Wh", "J", 3600], ["kWh", "J", 3.6e6], ["kW", "W", 1e3], ["HP", "W", 550 * FT * LB * G, "550 ft·lbf/s"], ["cv", "W", 75 * G, "75 kgf·m/s"],
  ["min", "s", 60], ["h", "s", 3600], ["dia", "s", 86400], ["d", "s", 86400], ["l", "m3", 1e-3], ["L", "m3", 1e-3], ["ml", "m3", 1e-6], ["gal", "m3", 231 * IN ** 3, "galão americano, 231 in³"],
  ["mm2", "m2", 1e-6], ["cm2", "m2", 1e-4], ["ha", "m2", 1e4], ["Nm", "N.m", 1], ["kgf.m", "N.m", G], ["grau", "rad", Math.PI / 180], ["deg", "rad", Math.PI / 180],
];
for (const [i, [a, b, k, n]] of UN.entries()) c(`UNI${i + 1}`, `CONVERTER(3;"${a}";"${b}")`, 3 * k, "M", n ?? "", a === "mmHg" ? 1e-6 : 1e-9);
c("UNI60", 'CONVERTER(100;"C";"F")', 212, "M"); c("UNI61", 'CONVERTER(-40;"F";"C")', -40, "M"); c("UNI62", 'CONVERTER(25;"C";"K")', 298.15, "M"); c("UNI63", 'CONVERTER(1;"kg";"m")', ERR, "C"); c("UNI64", 'CONVERTER(1;"MPa";"psi")', 1e6 / ((LB * G) / IN ** 2), "M");

// ---------- varreduras: muitos valores contra algoritmo próprio; o resultado é a lista de divergências ----------
type Escalar = number | string | boolean | null | { codigo: string };
interface Ap {
  /** Valor da fórmula numa célula (com dados extras opcionais na folha X). */
  v(f: string, x?: Record<string, number | string>): Escalar;
  exibir(v: number, f?: object): string;
  digitar(s: string): Escalar;
  funcoes(): string[];
}
const s_ = (n: number) => String(n).replace(".", ",").replace(/e\+?/, "E");
const perto = (a: unknown, b: number, tol = 1e-9) => typeof a === "number" && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const mostra = (v: unknown) => (v && typeof v === "object" && "codigo" in v ? String((v as { codigo: string }).codigo) : String(v));
const va = (id: string, nome: string, n: number, roda: Varr["roda"], org = "A") => varr.push({ id, nome, n, roda, org });
const col = (xs: (number | string)[], L = "A") => Object.fromEntries(xs.map((x, i) => [`${L}${i + 1}`, x]));
/** Compara uma lista de [fórmula, esperado]. */
const lista = (x: Ap, it: Iterable<[string, number, Record<string, number | string>?]>, tol = 1e-9) => {
  const ruim: string[] = [];
  for (const [f, e, d] of it) { const r = x.v("=" + f, d); if (!perto(r, e, tol)) ruim.push(`${f} deu ${mostra(r)}, esperado ${e}`); }
  return ruim;
};
const meio = (k: number, q: number) => Math.sign(k) * Math.floor((Math.abs(k) + q / 2) / q); // inteiros: metade afasta de zero

va("VAR1", "ARRED(k/1000; 2), k de −3000 a 3000", 6001, (x) => lista(x, Array.from({ length: 6001 }, (_, i) => [`ARRED(${s_((i - 3000) / 1000)};2)`, meio(i - 3000, 10) / 100])));
va("VAR2", "ARREDONDAR.PARA.CIMA, .BAIXO e TRUNCAR de k/1000 com 2 casas", 6003, (x) => lista(x, Array.from({ length: 2001 }, (_, i) => i - 1000).flatMap((k) => [
  [`ARREDONDAR.PARA.CIMA(${s_(k / 1000)};2)`, (Math.sign(k) * Math.ceil(Math.abs(k) / 10)) / 100], [`ARREDONDAR.PARA.BAIXO(${s_(k / 1000)};2)`, Math.trunc(k / 10) / 100], [`TRUNCAR(${s_(k / 1000)};2)`, Math.trunc(k / 10) / 100]] as [string, number][])));
va("VAR3", "TETO(k/100; 0,05), k de 0 a 1000", 1001, (x) => lista(x, Array.from({ length: 1001 }, (_, k) => [`TETO(${s_(k / 100)};0,05)`, (Math.ceil(k / 5) * 5) / 100])));
va("VAR4", "ARREDMULTB.BAIXO(k/100; 0,05), k de 0 a 1000", 1001, (x) => lista(x, Array.from({ length: 1001 }, (_, k) => [`ARREDMULTB.BAIXO(${s_(k / 100)};0,05)`, (Math.floor(k / 5) * 5) / 100])));
va("VAR5", "ARREDMULTB(k/100; 0,1), k de 0 a 1000", 1001, (x) => lista(x, Array.from({ length: 1001 }, (_, k) => [`ARREDMULTB(${s_(k / 100)};0,1)`, meio(k, 10) / 10])));
va("VAR6", "PGTO, VF e VP sorteados (taxa 0 a 5 %, 1 a 120 períodos) contra o saldo mês a mês", 900, (x) => lista(x, Array.from({ length: 300 }).flatMap(() => {
  const t = Math.round(sorte() * 500) / 1e4, n = 1 + Math.floor(sorte() * 120), v = Math.round(sorte() * 1e6) / 100, r = Math.round(sorte() * 1e5) / 100, z = sorte() < 0.5 ? 0 : 1;
  return [[`PGTO(${s_(t)};${n};${s_(v)};${s_(r)};${z})`, pgto(t, n, v, r, z)], [`VF(${s_(t)};${n};${s_(v)};${s_(r)};${z})`, -saldo(t, n, v, r, z)], [`VP(${s_(t)};${n};${s_(v)};${s_(r)};${z})`, vpDe(t, n, v, r, z)]] as [string, number][];
}), 1e-8));
va("VAR7", "TIR de 400 investimentos sorteados (uma saída, 2 a 24 entradas; taxa de −60 % a +100 %) contra bisseção", 400, (x) => {
  const it: [string, number, Record<string, number>][] = [];
  while (it.length < 400) {
    const n = 2 + Math.floor(sorte() * 23), alvo = -0.6 + 1.6 * sorte(), e = Array.from({ length: n }, () => Math.round(1000 * sorte()) + 1);
    const xs = [-Math.round(100 * vpl0(alvo, [0, ...e])) / 100, ...e];
    if (xs[0] < -1e9 || xs[0] > -1) continue;
    it.push([`TIR(X!A1:A${n + 1})`, zero((r) => vpl0(r, xs), -0.99, 10), col(xs) as Record<string, number>]);
  }
  return lista(x, it, 1e-7);
});
va("VAR8", "TIR de financiamentos longos (120, 240, 360 e 420 meses; 0,3 % a 2 % ao mês)", 16, (x) => lista(x, [120, 240, 360, 420].flatMap((n) => [0.003, 0.007, 0.01, 0.02].map((t) => { const p = -pgto(t, n, 1e5); return [`TIR(X!A1:A${n + 1})`, t, col([-1e5, ...Array(n).fill(p)])] as [string, number, Record<string, number>]; })), 1e-8));
va("VAR9", "VAR, VARP, DESVPAD e MED de 100 amostras contra diferenças aos pares e ordenação", 400, (x) => lista(x, Array.from({ length: 100 }).flatMap(() => {
  const n = 2 + Math.floor(sorte() * 40), xs = Array.from({ length: n }, () => Math.round((sorte() - 0.3) * 1e5) / 100), d = col(xs) as Record<string, number>, I = `X!A1:A${n}`;
  let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) s += (xs[i] - xs[j]) ** 2;
  const maiorQue = [...xs].sort((a, b) => a - b), med = (maiorQue[Math.floor((n - 1) / 2)] + maiorQue[Math.ceil((n - 1) / 2)]) / 2;
  return [[`VAR(${I})`, s / n / (n - 1), d], [`VARP(${I})`, s / n / n, d], [`DESVPAD(${I})`, Math.sqrt(s / n / (n - 1)), d], [`MED(${I})`, med, d]] as [string, number, Record<string, number>][];
})), "I");
va("VAR10", "todos os dias de 01/03/1900 a 31/12/2100: ANO, MÊS, DIA, DIA.DA.SEMANA e DATA", 366725, (x) => {
  const ruim: string[] = [];
  let s = 61;
  for (let a = 1900; a <= 2100; a++) for (let m = a === 1900 ? 3 : 1; m <= 12; m++) for (let d = 1; d <= diasMes(a, m); d++, s++) {
    for (const [f, e] of [["ANO(X!A1)", a], ["MÊS(X!A1)", m], ["DIA(X!A1)", d], ["DIA.DA.SEMANA(X!A1)", semana(a, m, d) + 1], ["DATA(X!B1;X!C1;X!D1)", s]] as [string, number][]) {
      const r = x.v("=" + f, { A1: s, B1: a, C1: m, D1: d }); if (r !== e) ruim.push(`${f} em ${d}/${m}/${a} deu ${mostra(r)}, esperado ${e}`);
    }
  }
  return ruim;
});
va("VAR11", "DATAM e FIMMÊS: 300 datas sorteadas × −14 a +14 meses", 17400, (x) => {
  const it: [string, number, Record<string, number>][] = [];
  for (let i = 0; i < 300; i++) {
    const a = 1950 + Math.floor(sorte() * 120), m = 1 + Math.floor(sorte() * 12), d = 1 + Math.floor(sorte() * diasMes(a, m)), dd = { A1: serie(a, m, d) };
    for (let k = -14; k <= 14; k++) { const t = a * 12 + m - 1 + k, a2 = Math.floor(t / 12), m2 = (t % 12) + 1; it.push([`DATAM(X!A1;${k})`, serie(a2, m2, Math.min(d, diasMes(a2, m2))), dd], [`FIMMÊS(X!A1;${k})`, serie(a2, m2, diasMes(a2, m2)), dd]); }
  }
  return lista(x, it);
});
va("VAR12", "dias úteis: 300 pares com 5 feriados (contagem dia a dia) e DIATRABALHO de volta", 600, (x) => {
  const it: [string, number, Record<string, number>][] = [];
  for (let i = 0; i < 300; i++) {
    const a = serie(2026, 1, 1) + Math.floor(sorte() * 300), n = Math.floor(sorte() * 90), fer = Array.from({ length: 5 }, () => serie(2026, 1, 1) + Math.floor(sorte() * 400)), dom = serie(2026, 12, 27);
    const util = (s: number) => ![0, 6].includes((((s - dom) % 7) + 7) % 7) && !fer.includes(s);
    let q = 0; for (let s = a; s <= a + n; s++) if (util(s)) q++;
    let k = n, s = a; while (k > 0) if (util(++s)) k--;
    const dd = { ...col(fer), B1: a, B2: a + n } as Record<string, number>;
    it.push(["DIATRABALHOTOTAL(X!B1;X!B2;X!A1:A5)", q, dd], [`DIATRABALHO(X!B1;${n};X!A1:A5)`, s, dd]);
  }
  return lista(x, it);
});
va("VAR13", "HORA, MINUTO e SEGUNDO de cada segundo do dia (com data)", 259200, (x) => {
  const ruim: string[] = [];
  for (let s = 0; s < 86400; s++) for (const [f, e] of [["HORA(X!A1)", Math.floor(s / 3600)], ["MINUTO(X!A1)", Math.floor(s / 60) % 60], ["SEGUNDO(X!A1)", s % 60]] as [string, number][]) { const r = x.v("=" + f, { A1: 46383 + s / 86400 }); if (r !== e) ruim.push(`${f} em ${s} s deu ${mostra(r)}`); }
  return ruim;
});
va("VAR14", "COMBIN(n; k) para n até 60 contra o triângulo de Pascal", 1891, (x) => {
  const it: [string, number][] = []; let l = [1n];
  for (let n = 0; n <= 60; n++) { l.forEach((v, k) => it.push([`COMBIN(${n};${k})`, Number(v)])); l = [1n, ...l.slice(1).map((v, i) => v + l[i]), 1n]; }
  return lista(x, it);
});
va("VAR15", "MDC e MMC de 1 a 40 por busca direta", 3200, (x) => lista(x, Array.from({ length: 1600 }, (_, i) => [1 + (i % 40), 1 + Math.floor(i / 40)]).flatMap(([a, b]) => {
  let g = Math.min(a, b); while (a % g || b % g) g--; let m = a; while (m % b) m += a;
  return [[`MDC(${a};${b})`, g], [`MMC(${a};${b})`, m]] as [string, number][];
})));
va("VAR16", "PROCV por faixa e CORRESP exata: 300 tabelas sorteadas contra varredura linear", 600, (x) => lista(x, Array.from({ length: 300 }).flatMap(() => {
  const n = 2 + Math.floor(sorte() * 30); let k = 0; const xs = Array.from({ length: n }, () => (k += 1 + Math.floor(sorte() * 20))), ys = xs.map(() => Math.floor(sorte() * 1000));
  const p = xs[0] + Math.floor(sorte() * (k + 10)), i = xs.filter((v) => v <= p).length - 1, j = Math.floor(sorte() * n), d = { ...col(xs), ...col(ys, "B") } as Record<string, number>;
  return [[`PROCV(${p};X!A1:B${n};2)`, ys[i], d], [`CORRESP(${xs[j]};X!A1:A${n};0)`, j + 1, d]] as [string, number, Record<string, number>][];
})));
va("VAR17", "SOMASES, CONT.SES e MÉDIASES: 200 listas sorteadas contra laço direto", 600, (x) => lista(x, Array.from({ length: 200 }).flatMap(() => {
  const n = 30, g = Array.from({ length: n }, () => "abc"[Math.floor(sorte() * 3)]), q = g.map(() => Math.floor(sorte() * 50)), v = g.map(() => Math.round(sorte() * 1e4) / 100), lim = Math.floor(sorte() * 40);
  const ok = v.filter((_, i) => g[i] === "b" && q[i] >= lim), s = ok.reduce((a, b) => a + b, 0); if (!ok.length) return [];
  const d = { ...col(g), ...col(q, "B"), ...col(v, "C") }, C = `X!A1:A30;"b";X!B1:B30;">=${lim}"`;
  return [[`SOMASES(X!C1:C30;${C})`, s, d], [`CONT.SES(${C})`, ok.length, d], [`MÉDIASES(X!C1:C30;${C})`, s / ok.length, d]] as [string, number, Record<string, number | string>][];
})));
va("VAR18", "trigonometria: cos² + sen² = 1, TAN = SEN/COS, ACOS e ATAN2 de volta, 200 ângulos", 800, (x) => lista(x, Array.from({ length: 200 }, (_, i) => 0.01 + i * 0.0155).flatMap((a) => [[`SEN(${s_(a)})^2+COS(${s_(a)})^2`, 1], [`TAN(${s_(a)})*COS(${s_(a)})-SEN(${s_(a)})`, 0], [`ACOS(COS(${s_(a)}))`, a], [`ATAN2(COS(${s_(a)});SEN(${s_(a)}))`, a]] as [string, number][])), "I");
va("VAR19", "ALEATÓRIO em [0; 1) e ALEATÓRIOENTRE(1; 6): 6000 sorteios, cada face entre 850 e 1150", 6000, (x) => {
  const ruim: string[] = [], n = [0, 0, 0, 0, 0, 0]; // desvio padrão ≈ 29; a faixa é de ±5 desvios
  for (let i = 0; i < 6000; i++) { const a = x.v("=ALEATÓRIO()") as number, b = x.v("=ALEATÓRIOENTRE(1;6)") as number; if (!(a >= 0 && a < 1)) ruim.push(`ALEATÓRIO ${a}`); if (!(Number.isInteger(b) && b >= 1 && b <= 6)) ruim.push(`ENTRE ${b}`); else n[b - 1]++; }
  n.forEach((q, i) => { if (q < 850 || q > 1150) ruim.push(`face ${i + 1}: ${q}`); });
  return ruim;
}, "M");
va("VAR20", "HOJE e AGORA com o relógio em 27/12/2026 14:30:15", 2, (x) => lista(x, [["HOJE()", serie(2026, 12, 27)], ["AGORA()", serie(2026, 12, 27) + (14 * 3600 + 30 * 60 + 15) / 86400]], 1e-12));
va("VAR21", "saldo acumulado de 2.000 linhas (A2 = A1 + 1 …), pedido pela última", 1, (x) => lista(x, [["X!A2000", 2000, Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`A${i + 1}`, i ? `=A${i}+1` : 1]))]]), "M");
va("VAR22", "saldo acumulado de 20.000 linhas, pedido pela última", 1, (x) => lista(x, [["X!A20000", 20000, Object.fromEntries(Array.from({ length: 20000 }, (_, i) => [`A${i + 1}`, i ? `=A${i}+1` : 1]))]]), "M");
va("VAR23", "SOMA, MÍNIMO e MÁXIMO de 200.000 linhas", 3, (x) => { const d = Object.fromEntries(Array.from({ length: 200000 }, (_, i) => [`A${i + 1}`, i + 1])); return lista(x, [["SOMA(X!A1:A200000)", 200000 * 200001 / 2, d], ["MÍNIMO(X!A1:A200000)", 1, d], ["MÁXIMO(X!A1:A200000)", 200000, d]]); }, "M");
va("VAR24", "exibição na célula", 14, (x) => ([
  [1234.5, { tipo: "moeda" }, "R$ 1.234,50"], [-1234.5, { tipo: "moeda" }, "-R$ 1.234,50"], [0.125, { tipo: "porcentagem", casas: 1 }, "12,5%"], [0.285, { tipo: "porcentagem" }, "29%"], [0.145, { tipo: "porcentagem" }, "15%"], [0.575, { tipo: "porcentagem" }, "58%"],
  [1.005, { tipo: "numero" }, "1,01"], [2.5, { tipo: "numero", casas: 0 }, "3"], [1234567.891, { tipo: "numero", milhar: true }, "1.234.567,89"], [46383, { tipo: "data" }, "27/12/2026"], [46383.604166666664, { tipo: "dataHora" }, "27/12/2026 14:30"], [0.1 + 0.2, undefined, "0,3"], [1 / 3, undefined, "0,3333333333"], [1200, undefined, "1200"],
] as [number, object | undefined, string][]).flatMap(([v, f, e]) => { const r = x.exibir(v, f).replace(/\u00a0/g, " "); return r === e ? [] : [`${v} ${JSON.stringify(f ?? {})} mostra “${r}”, esperado “${e}”`]; }), "M");
va("VAR25", "número e data digitados", 13, (x) => ([
  ["12,5", 12.5], ["1.234,56", 1234.56], ["1.234", 1234], ["-3", -3], ["12%", 0.12], ["R$ 10,50", 10.5], ["-R$ 10,50", -10.5], ["1,5E3", 1500], ["15/01/2026", serie(2026, 1, 15)], ["14:30", 14.5 / 24], ["29/02/2024", serie(2024, 2, 29)], ["31/02/2026", "31/02/2026"], ["29/02/2026", "29/02/2026"],
] as [string, number | string][]).flatMap(([t, e]) => { const r = x.digitar(t); return typeof e === "number" ? (perto(r, e) ? [] : [`“${t}” virou ${mostra(r)}, esperado ${e}`]) : r === e ? [] : [`“${t}” virou ${mostra(r)}, esperado ficar como texto`]; }), "M");

// ---------- reprovados conhecidos (ver o relatório); o teste avisa quando um deles passar ----------
const CONHECIDOS = new Set("FIN21 ARR31 ARR32 MAT3 MAT4 MAT5 MAT9 MAT12 MAT27 MAT34 MAT35 MAT36 MAT43 MAT45 EST4 EST18 EST19 EST22 EST23 EST25 CRI9 CRI12 CRI14 CRI17 CRI19 CRI22 CRI28 CRI30 CRI35 DAT14 DAT15 DAT26 DAT27 DAT29 PRO6 PRO9 PRO11 PRO23 PRO27 PRO30 PRO31 PRO34 PRO35 PRO38 LOG28 OPE10 OPE11 OPE12 OPE18 OPE27 OPE28 OPE30 TXT13 TXT24 TXT25 TXT28 TXT29 TXT31 TXT41 TXT42 TXT43 TXT44 TXT45 TXT47 TXT48 TXT49 TXT50 TXT52 TXT53 INF16 INF17 VAR4 VAR5 VAR7 VAR8 VAR21 VAR22 VAR23 VAR24 VAR25".split(" "));

// ---------- saída ----------
const txtEsp = (e: Esp) => (e instanceof Err ? e.c : typeof e === "string" ? `“${e}”` : typeof e === "boolean" ? (e ? "VERDADEIRO" : "FALSO") : String(Number(e.toPrecision(12))).replace(".", ","));
const cel = (s: string) => s.replace(/\|/g, "\\|");
const confere = (k: Caso, v: unknown) => k.esp instanceof Err ? !!v && typeof v === "object" && (k.esp === ERR || mostra(v) === k.esp.c) : typeof k.esp === "number" ? typeof v === "number" && Math.abs(v - k.esp) <= k.tol * Math.max(k.tol < 1e-100 ? 0 : 1e-3, Math.abs(k.esp)) : v === k.esp;

async function principal() {
  if (process.argv.includes("--lista")) {
    console.log("| Caso | Fórmula ou varredura | Esperado | Origem | Nota |\n|---|---|---|---|---|");
    for (const k of casos) console.log(`| ${k.id} | \`${cel(k.f)}\` | ${cel(txtEsp(k.esp))} | ${k.org} | ${cel(k.nota)} |`);
    for (const k of varr) console.log(`| ${k.id} | ${cel(k.nome)} | nenhuma divergência em ${k.n.toLocaleString("pt-BR")} | ${k.org} | |`);
    return;
  }
  if (process.argv.includes("--calc")) return noCalc();
  const { Calculadora, interpretarEntrada, pastaVazia } = await import("../src/formulas/pasta");
  const { exibir } = await import("../src/planilha/formatar");
  const { FUNCOES, listaDeFuncoes, normalizarNome } = await import("../src/formulas/funcoes");
  const p = pastaVazia();
  p.folhas = ["C", "D", "X"].map((nome) => ({ nome, celulas: {} }));
  const pos = (a: string) => { const m = /^([A-Z]+)(\d+)$/.exec(a)!; return `${Number(m[2]) - 1},${m[1].charCodeAt(0) - 65}`; };
  const entrada = (v: Dado) => (typeof v === "object" ? v.f : typeof v === "number" ? s_(v) : typeof v === "boolean" ? (v ? "VERDADEIRO" : "FALSO") : "'" + v);
  for (const [a, v] of Object.entries(D)) p.folhas[1].celulas[pos(a)] = { e: entrada(v) };
  const calc = new Calculadora(p);
  calc.agora = () => new Date(2026, 11, 27, 14, 30, 15);
  let ultimo: unknown;
  const chamadas = new Set<string>();
  const x: Ap = {
    v(f, d) {
      chamadas.add(f);
      if (d && d !== ultimo) { p.folhas[2].celulas = Object.fromEntries(Object.entries(d).map(([a, v]) => [pos(a), { e: typeof v === "number" ? s_(v) : v }])); ultimo = d; }
      p.folhas[0].celulas = { "999,0": { e: f } };
      calc.invalidar();
      try { return calc.valor("C", 999, 0) as Escalar; } catch (e) { return `EXCEÇÃO ${(e as Error).message}`; }
    },
    exibir: (v, f) => exibir(v, f as never).texto,
    digitar: (s) => interpretarEntrada(s).valor as Escalar,
    funcoes: () => listaDeFuncoes().map((f) => f.nome),
  };
  const linhas: { id: string; f: string; esp: string; deu: string; ok: boolean; nota: string }[] = [];
  for (const k of casos) { const v = x.v(k.f); linhas.push({ id: k.id, f: k.f, esp: txtEsp(k.esp), deu: typeof v === "string" ? `“${v}”` : typeof v === "boolean" ? txtEsp(v) : mostra(v).replace(".", ","), ok: confere(k, v), nota: k.nota }); }
  for (const k of varr) { const r = k.roda(x) as string[]; linhas.push({ id: k.id, f: k.nome, esp: "0 divergências", deu: `${r.length} divergências${r.length ? `; ex.: ${r.slice(0, 3).join(" · ")}` : ""}`, ok: !r.length, nota: "" }); }
  const tab = process.argv.includes("--tabela");
  for (const l of linhas) {
    if (tab) { if (!l.ok) console.log(`| ${l.id} | \`${cel(l.f)}\` | ${cel(l.esp)} | ${cel(l.deu)} | ${cel(l.nota)} |`); } else if (!l.ok) console.log(`${CONHECIDOS.has(l.id) ? "conhecido" : "FALHA"} ${l.id} ${l.f}: ${l.deu} (esperado ${l.esp})`);
    else if (CONHECIDOS.has(l.id)) console.log(`aviso: ${l.id} passou; tirar de CONHECIDOS e do relatório`);
  }
  // cobertura: função do app que nenhum caso chama
  const usadas = new Set([...chamadas].join(" ").match(/[A-Za-zÀ-ÿ][\wÀ-ÿ.]*(?=\()/g)!.map((n) => FUNCOES[normalizarNome(n)]));
  const fora = listaDeFuncoes().filter((f) => !usadas.has(f.def)).map((f) => f.nome);
  console.log(`\nFunções do app: ${listaDeFuncoes().length}; sem caso: ${fora.length ? fora.join(", ") : "nenhuma"}.`);
  const ruins = linhas.filter((l) => !l.ok), novas = ruins.filter((l) => !CONHECIDOS.has(l.id));
  console.log(`${linhas.length - ruins.length} de ${linhas.length} casos aprovados; ${ruins.length} reprovados (${novas.length} fora da lista de conhecidos).`);
  if (novas.length || fora.length) process.exit(1);
}

// ---------- conferência do esperado no LibreOffice Calc (não usa o app) ----------
const EN: Record<string, string> = Object.fromEntries(`PGTO PMT,VF FV,VP PV,VPL NPV,TIR IRR,ARRED ROUND,ARREDONDAR.PARA.CIMA ROUNDUP,ARREDONDAR.PARA.BAIXO ROUNDDOWN,TRUNCAR TRUNC,INT INT,RESTO MOD,TETO CEILING,ARREDMULTB.BAIXO FLOOR,ARREDMULTB MROUND,SOMA SUM,PRODUTO PRODUCT,SOMAQUAD SUMSQ,SOMARPRODUTO SUMPRODUCT,ABS ABS,SINAL SIGN,RAIZ SQRT,POTÊNCIA POWER,EXP EXP,LN LN,LOG10 LOG10,LOG LOG,MDC GCD,MMC LCM,FATORIAL FACT,COMBIN COMBIN,PI PI,SEN SIN,COS COS,TAN TAN,ASEN ASIN,ACOS ACOS,ATAN ATAN,SENH SINH,COSH COSH,TANH TANH,GRAUS DEGREES,RADIANOS RADIANS,ATAN2 ATAN2,MÉDIA AVERAGE,MÍNIMO MIN,MÁXIMO MAX,MED MEDIAN,MODO MODE,DESVPAD STDEV,DESVPADP STDEVP,VAR VAR,VARP VARP,CONT.NÚM COUNT,CONT.VALORES COUNTA,CONTAR.VAZIO COUNTBLANK,CONT.SE COUNTIF,CONT.SES COUNTIFS,SOMASE SUMIF,SOMASES SUMIFS,MÉDIASE AVERAGEIF,MÉDIASES AVERAGEIFS,MAIOR LARGE,MENOR SMALL,ORDEM RANK,SE IF,SES IFS,SEERRO IFERROR,SENÃODISP IFNA,E AND,OU OR,XOU XOR,NÃO NOT,VERDADEIRO TRUE,FALSO FALSE,PARÂMETRO SWITCH,PROCV VLOOKUP,PROCH HLOOKUP,PROCX XLOOKUP,CORRESP MATCH,ÍNDICE INDEX,ESCOLHER CHOOSE,LIN ROW,COL COLUMN,LINS ROWS,COLS COLUMNS,TRANSPOR TRANSPOSE,CONCAT CONCAT,UNIRTEXTO TEXTJOIN,NUM.CARACT LEN,MAIÚSCULA UPPER,MINÚSCULA LOWER,PRI.MAIÚSCULA PROPER,ARRUMAR TRIM,LIMPAR CLEAN,CÓDIGO CODE,CARACT CHAR,ESQUERDA LEFT,DIREITA RIGHT,EXT.TEXTO MID,PROCURAR FIND,LOCALIZAR SEARCH,SUBSTITUIR SUBSTITUTE,MUDAR REPLACE,REPT REPT,EXATO EXACT,TEXTO TEXT,VALOR VALUE,T T,DATA DATE,TEMPO TIME,DIA DAY,MÊS MONTH,ANO YEAR,HORA HOUR,MINUTO MINUTE,SEGUNDO SECOND,DIA.DA.SEMANA WEEKDAY,DIAS DAYS,DATAM EDATE,FIMMÊS EOMONTH,DIATRABALHOTOTAL NETWORKDAYS,DIATRABALHO WORKDAY,ÉCÉL.VAZIA ISBLANK,ÉNÚM ISNUMBER,ÉTEXTO ISTEXT,ENÃO.TEXTO ISNONTEXT,ÉLÓGICO ISLOGICAL,ÉERRO ISERR,ÉERROS ISERROR,ENÃO.DISP ISNA,ÉPAR ISEVEN,ÉÍMPAR ISODD,NÃO.DISP NA,N N,TIPO TYPE,CONVERTER CONVERT`.split(",").map((s) => s.split(" ") as [string, string]));
function paraIngles(f: string): string {
  return f.replace(/"(?:[^"]|"")*"|[A-Za-zÀ-ÿ][\wÀ-ÿ.]*(?=\()|VERDADEIRO|FALSO|\d+,\d+|;/g, (m) => m[0] === '"' ? m : m === ";" ? "," : m === "VERDADEIRO" ? "TRUE" : m === "FALSO" ? "FALSE" : /^\d/.test(m) ? m.replace(",", ".") : EN[m] ?? (() => { throw new Error(`sem nome em inglês: ${m}`); })());
}
function noCalc() {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  // funções posteriores a 2007 levam prefixo no .xlsx
  const form = (f: string) => esc(paraIngles(f).slice(1).replace(/\b(DAYS|IFS|IFNA|XOR|SWITCH|CONCAT|TEXTJOIN)(?=\()/g, "_xlfn.$1"));
  const val = (r: string, v?: Dado) => v === undefined ? "" : typeof v === "object" ? `<c r="${r}"><f>${form(v.f)}</f></c>` : typeof v === "number" ? `<c r="${r}"><v>${v}</v></c>` : typeof v === "boolean" ? `<c r="${r}" t="b"><v>${Number(v)}</v></c>` : `<c r="${r}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const usaveis = casos.filter((k) => !k.f.includes("PROCX") && k.org !== "D");
  const linC = usaveis.map((k, i) => `<row r="${i + 1}"><c r="A${i + 1}"><f${k.nota.includes("fórmula matricial") ? ` t="array" ref="A${i + 1}"` : ""}>${form(k.f)}</f></c>${val(`B${i + 1}`, k.id)}</row>`).join("");
  const linD = Array.from({ length: 8 }, (_, l) => `<row r="${l + 1}">${Array.from({ length: 26 }, (_, k) => `${String.fromCharCode(65 + k)}${l + 1}`).map((r) => val(r, D[r])).join("")}</row>`).join("");
  const dir = mkdtempSync(join(tmpdir(), "calc-")), sai = join(dir, "saida"), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PK = "http://schemas.openxmlformats.org/package/2006";
  const por = (nome: string, t: string) => { mkdirSync(dirname(join(dir, nome)), { recursive: true }); writeFileSync(join(dir, nome), t); };
  por("x/[Content_Types].xml", `${X}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${[1, 2].map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  por("x/_rels/.rels", `${X}<Relationships xmlns="${PK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  por("x/xl/workbook.xml", `${X}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="C" sheetId="1" r:id="rId1"/><sheet name="D" sheetId="2" r:id="rId2"/></sheets></workbook>`);
  por("x/xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${PK}/relationships">${[1, 2].map((i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join("")}</Relationships>`);
  por("x/xl/worksheets/sheet1.xml", `${X}<worksheet xmlns="${MAIN}"><sheetData>${linC}</sheetData></worksheet>`);
  por("x/xl/worksheets/sheet2.xml", `${X}<worksheet xmlns="${MAIN}"><sheetData>${linD}</sheetData></worksheet>`);
  por("perfil/user/registrymodifications.xcu", `${X}<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><item oor:path="/org.openoffice.Setup/L10N"><prop oor:name="ooSetupSystemLocale" oor:op="fuse"><value>pt-BR</value></prop></item></oor:items>`);
  spawnSync("python3", ["-m", "zipfile", "-c", "../casos.xlsx", "[Content_Types].xml", "_rels/", "xl/"], { cwd: join(dir, "x") });
  const r = spawnSync("soffice", [`-env:UserInstallation=file://${dir}/perfil`, "--headless", "--convert-to", "fods", "--outdir", sai, join(dir, "casos.xlsx")], { encoding: "utf8", timeout: 120000 });
  const s = readFileSync(join(sai, "casos.fods"), "utf8").split('table:name="D"')[0];
  const obt = new Map<string, unknown>();
  for (const m of s.matchAll(/<table:table-row[^>]*>\s*<table:table-cell([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-cell>)\s*<table:table-cell[^>]*>\s*<text:p>([A-Z]+\d+)<\/text:p>/g)) {
    const at = (n: string) => new RegExp(` ${n}="([^"]*)"`).exec(m[1])?.[1], txt = (m[2] ?? "").replace(/<text:s text:c="(\d+)"\/>/g, (_, q) => " ".repeat(+q)).replace(/<text:s\/>/g, " ").replace(/<[^>]+>/g, "").trim();
    const tipo = at("calcext:value-type") === "error" ? "error" : at("office:value-type");
    obt.set(m[3], tipo === "error" ? new Err(txt) : tipo === "boolean" ? at("office:boolean-value") === "true" : tipo === "string" ? (at("office:string-value") ?? txt) : at("office:value") !== undefined ? Number(at("office:value")) : at("office:date-value") ? Date.parse(at("office:date-value")!.slice(0, 10)) / 864e5 + 25569 : at("office:time-value") ? (([h, m, g]) => (+h * 3600 + +m * 60 + +g) / 86400)(at("office:time-value")!.match(/\d+/g)!) : txt);
  }
  const erros: Record<string, string> = { "#VALUE!": "#VALOR!", "#NUM!": "#NÚM!", "#N/A": "#N/D", "Err:502": "#VALOR! (argumento)", "Err:503": "#NÚM!" };
  let iguais = 0;
  for (const k of usaveis) {
    const v = obt.get(k.id), t = v instanceof Err ? erros[v.c] ?? v.c : v;
    const ok = k.esp instanceof Err ? v instanceof Err && (k.esp === ERR || String(t).startsWith(k.esp.c)) : typeof k.esp === "boolean" && typeof v === "number" ? v === Number(k.esp) : confere(k, v);
    if (ok) iguais++; else console.log(`${k.id} (${k.org}) ${k.f}: Calc ${typeof v === "string" ? `“${v}”` : t instanceof Err ? t.c : String(t)} × esperado ${txtEsp(k.esp)}`);
  }
  console.log(`\nCalc: ${iguais} de ${usaveis.length} iguais ao esperado (fora: PROCX, que esta versão não tem, e os casos D).${r.status ? r.stderr : ""}`);
}
void principal();
