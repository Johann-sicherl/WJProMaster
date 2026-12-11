// Teste (Node) das cotas/campos ligados a variável global: dependência, usos, plano de edição, mudar a
// global pelo número de uma cota e desvincular (decisão do Johann, 11/12/2026).
import type { Documento, FeatureEsboco } from "../src/model";
import { aplicarEquacoes } from "../src/equacoes";
import { avisoMudaTambem, definirGlobal, dicaGlobal, infoGlobal, planoDeEdicao, usosGlobal, variaveisUsadas } from "../src/globais";

let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log(`${ok ? "ok  " : "FALHA"} ${nome}: ${JSON.stringify(obtido)}${ok ? "" : ` (esperado ${JSON.stringify(esperado)})`}`);
}

const vars = [{ nome: "Vao", expr: "14,5" }, { nome: "Parede", expr: "2" }, { nome: "LarguraBraco", expr: "=Vao*2" }];
igual("variáveis usadas: simples", variaveisUsadas("=Vao", vars), ["Vao"]);
igual("variáveis usadas: conta, sem função nem desconhecida", variaveisUsadas("=sin(30)+LarguraBraco-Parede+x", vars), ["LarguraBraco", "Parede"]);
igual("sem vínculo (valor próprio)", infoGlobal(undefined, vars), null);
igual("sem '=': não é vínculo", infoGlobal("14,5", vars), null);
igual("'=' sem variável global", infoGlobal("=2*3", vars), null);
const s = infoGlobal("=Vao", vars)!;
igual("variável simples", [s.simples, s.valor, s.nomes], ["Vao", 14.5, ["Vao"]]);
igual("dica da simples", dicaGlobal(s), "Variável global Vao = 14,5");
const c = infoGlobal("=LarguraBraco-Parede", vars)!;
igual("expressão com conta depende, mas não é simples", [c.simples, c.nomes, c.valor], [null, ["LarguraBraco", "Parede"], 27]);
igual("dica da conta mostra a expressão", dicaGlobal(c).includes("=LarguraBraco-Parede"), true);

const esb = (id: string, exprs: (string | undefined)[]): FeatureEsboco => ({
  id, tipo: "esboco", nome: id, suprimida: false, suporte: { tipo: "plano", plano: "frontal" }, pontos: [], geos: [],
  restricoes: exprs.map((expr, i) => ({ id: `${id}c${i}`, tipo: "distancia" as const, a: "g", valor: 10, expr })),
} as unknown as FeatureEsboco);
const doc = {
  formato: "wjcad", variaveis: structuredClone(vars),
  features: [esb("E1", ["=Vao", "=Vao", undefined, "=LarguraBraco-Parede"]), esb("E2", ["=Vao"])],
  equacoes: { "F9.profundidade": "=Vao" },
} as unknown as Documento;

igual("usos de Vao", usosGlobal(doc, "Vao"), { cotas: 3, campos: 1, variaveis: 1, total: 5 });
igual("usos de Parede", usosGlobal(doc, "Parede").total, 1);
igual("aviso 'muda também' desconta a própria", avisoMudaTambem(doc, "Vao"), "Muda também 4 cotas/campos");
igual("aviso vazio quando só ela usa", avisoMudaTambem(doc, "Parede"), "");

igual("plano: número em cota ligada à simples muda a global", planoDeEdicao("=Vao", "15,5", doc.variaveis), { acao: "global", nome: "Vao", valor: 15.5 });
igual("plano: '=…' troca só a expressão", planoDeEdicao("=Vao", "=Vao+1", doc.variaveis), { acao: "expr", expr: "=Vao+1", valor: 15.5 });
igual("plano: número em expressão com conta desvincula", planoDeEdicao("=LarguraBraco-Parede", "30", doc.variaveis), { acao: "valor", valor: 30 });
igual("plano: sem vínculo", planoDeEdicao(undefined, "8", doc.variaveis), { acao: "valor", valor: 8 });
igual("plano: texto inválido", planoDeEdicao("=Vao", "abc", doc.variaveis), { acao: "invalido" });

// mudar a global pela cota leva todas as outras (inclusive a que usa conta, via LarguraBraco)
const plano = planoDeEdicao("=Vao", "15,5", doc.variaveis);
if (plano.acao === "global") definirGlobal(doc, plano.nome, plano.valor);
aplicarEquacoes(doc);
const valorDe = (id: string, i: number) => (doc.features.find((f) => f.id === id) as FeatureEsboco).restricoes[i] as { valor: number };
igual("cota 1 do E1 acompanha", valorDe("E1", 0).valor, 15.5);
igual("cota 2 do E1 acompanha", valorDe("E1", 1).valor, 15.5);
igual("cota do E2 acompanha", valorDe("E2", 0).valor, 15.5);
igual("cota sem vínculo fica", valorDe("E1", 2).valor, 10);
igual("cota com conta: 15,5·2 − 2", valorDe("E1", 3).valor, 29);

// desvincular só uma: tira o expr; a outra continua ligada
delete (valorDe("E1", 1) as { expr?: string }).expr;
definirGlobal(doc, "Vao", 20);
aplicarEquacoes(doc);
igual("desvinculada fica com o valor próprio", valorDe("E1", 1).valor, 15.5);
igual("a outra continua ligada", valorDe("E1", 0).valor, 20);
igual("usos depois de desvincular", usosGlobal(doc, "Vao").cotas, 2);
igual("globo some na desvinculada", infoGlobal((valorDe("E1", 1) as { expr?: string }).expr, doc.variaveis), null);

console.log(falhas ? `\n${falhas} falha(s)` : "\nCotas/campos ligados a variável global: tudo certo");
if (falhas) process.exit(1);
