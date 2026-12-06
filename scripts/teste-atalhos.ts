// Atalhos de teclado do perfil Computador (03/12/2026): tabela sem conflito, leitura da combinação,
// consultas e lista da janela. Em Node. (A ativação só no computador é conferida no roteiro de interface.)
import { ATALHOS, SUBSTITUIDOS, acharAtalho, acharSubstituido, combinacao, conflitos, listaParaJanela, teclasDaAcao, teclasDoComando } from "../src/ui/atalhosCad";
import { ABAS, type Comando } from "../src/comandos";
import { readFileSync } from "node:fs";

let falhas = 0;
function ok(nome: string, cond: boolean, det = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det ? ` (${det})` : ""}`);
}
const ev = (key: string, m: { ctrl?: boolean; alt?: boolean; shift?: boolean; code?: string } = {}) =>
  ({ key, ctrlKey: !!m.ctrl, metaKey: false, altKey: !!m.alt, shiftKey: !!m.shift, code: m.code });

// tabela
const dup = conflitos();
ok("nenhuma tecla repetida em contextos que se cruzam", dup.length === 0, dup.join("; "));
ok("toda combinação ativa tem a forma Ctrl+Alt+Shift+tecla", ATALHOS.filter((a) => a.faz).every((a) => /^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Za-z0-9ç]+$/.test(a.teclas)), "");
ok("há atalhos ativos de Peça e de esboço", ATALHOS.some((a) => a.faz && a.contexto === "esboco") && ATALHOS.some((a) => a.faz && a.contexto !== "esboco"));

// os comandos citados existem na faixa
const ids = new Map<string, Set<string>>();
const juntar = (aba: string, l: Comando[]) => l.forEach((c) => { (ids.get(aba) ?? ids.set(aba, new Set()).get(aba)!).add(c.id); if (c.itens) juntar(aba, c.itens); });
ABAS.forEach((a) => juntar(a.id, a.comandos));
const orfaos = ATALHOS.filter((a) => a.faz && "comando" in a.faz && !ids.get(a.faz.aba)?.has(a.faz.comando)).map((a) => `${a.teclas}→${a.faz && "comando" in a.faz ? a.faz.comando : ""}`);
ok("todo atalho de comando aponta para um botão que existe", orfaos.length === 0, orfaos.join(", "));
const emBreve = ATALHOS.filter((a) => a.faz && "comando" in a.faz).filter((a) => {
  const f = a.faz as { comando: string; aba: string };
  let achou: Comando | undefined;
  const rec = (l: Comando[]) => l.forEach((c) => { if (c.id === f.comando) achou = c; if (c.itens) rec(c.itens); });
  rec(ABAS.find((x) => x.id === f.aba)!.comandos);
  return achou?.emBreve || achou?.fase || achou?.soMontagem;
});
ok("nenhum atalho aponta para comando 'em breve'", emBreve.length === 0, emBreve.map((a) => a.teclas).join(","));

// combinação de teclas
ok("Ctrl+E", combinacao(ev("e", { ctrl: true })) === "Ctrl+E");
ok("meta (Mac) vale como Ctrl", combinacao({ ...ev("e"), metaKey: true }) === "Ctrl+E");
ok("letra solta em maiúscula (Caps) = a mesma tecla", combinacao(ev("L")) === "L" && combinacao(ev("l")) === "L");
ok("Shift+E", combinacao(ev("E", { shift: true })) === "Shift+E");
ok("Ctrl+Alt+S na ordem Ctrl, Alt, tecla", combinacao(ev("s", { ctrl: true, alt: true })) === "Ctrl+Alt+S");
ok("Ctrl+Shift+Z", combinacao(ev("Z", { ctrl: true, shift: true })) === "Ctrl+Shift+Z");
ok("Alt+L pela tecla física (navegador devolve ¬)", combinacao(ev("¬", { alt: true, code: "KeyL" })) === "Alt+L");
ok("Ctrl+Espaço", combinacao(ev(" ", { ctrl: true })) === "Ctrl+Espaço");
ok("F9 e Shift+F9", combinacao(ev("F9")) === "F9" && combinacao(ev("F9", { shift: true })) === "Shift+F9");
ok("só um modificador apertado não é combinação", combinacao(ev("Control", { ctrl: true })) === "" && combinacao(ev("Shift", { shift: true })) === "");

// consultas
ok("Ctrl+E é Extrusão na Peça e no esboço", ["peca", "esboco"].every((c) => { const a = acharAtalho(c as "peca", "Ctrl+E"); return !!a && "comando" in a.faz && a.faz.comando === "extrusao"; }));
ok("L só dentro do esboço", !acharAtalho("peca", "L") && !!acharAtalho("esboco", "L"));
ok("Alt+M: espelhar do recurso na Peça, do esboço dentro dele", (() => {
  const p = acharAtalho("peca", "Alt+M")?.faz, e = acharAtalho("esboco", "Alt+M")?.faz;
  return !!p && !!e && "comando" in p && "comando" in e && p.aba === "features" && e.aba === "sketch";
})());
ok("Spline passou a K e a S virou a barra de atalhos", (() => {
  const k = acharAtalho("esboco", "K")?.faz, s = acharAtalho("esboco", "S")?.faz;
  return !!k && "comando" in k && k.comando === "spline" && !!s && "acao" in s && s.acao === "barraAtalhos";
})());
ok("Offset é Shift+O e o O solto avisa (cota ordenada ainda não existe)", acharAtalho("esboco", "Shift+O") !== undefined && !acharAtalho("esboco", "O") && !!acharSubstituido("esboco", "O")?.avisa);
ok("E é Flange de aresta (a referência vence o filtro de arestas)", (() => { const e = acharAtalho("peca", "E")?.faz; return !!e && "comando" in e && e.comando === "flange-aresta"; })());
ok("relações no esboço: Alt+H, Alt+V, Alt+P e Ctrl+Alt+C", ["Alt+H", "Alt+V", "Alt+P", "Ctrl+Alt+C"].every((t) => { const f = acharAtalho("esboco", t)?.faz; return !!f && "relacao" in f; }));
ok("relações não valem fora do esboço", !acharAtalho("peca", "Alt+H"));
ok("Ctrl+Shift+Z é Vista anterior (não Refazer)", (() => { const f = acharAtalho("peca", "Ctrl+Shift+Z")?.faz; return !!f && "acao" in f && f.acao === "vistaAnterior"; })());
ok("teclas do que já existia não são roubadas (Ctrl+S, Ctrl+B, Ctrl+Z, F)", ["Ctrl+S", "Ctrl+B", "Ctrl+Z", "Ctrl+Y", "F", "Espaço"].every((t) => !acharAtalho("peca", t) && !acharAtalho("esboco", t)));
ok("teclas para a dica do botão", teclasDoComando("features", "extrusao") === "Ctrl+E" && teclasDoComando("sketch", "linha:normal") === "L" && teclasDoComando("avaliar", "medir") === "Ctrl+D");
ok("teclas de ação própria", teclasDaAcao("arvore") === "F9" && teclasDaAcao("aparencia") === "Alt+A");
ok("substituídos não colidem com atalho ativo", SUBSTITUIDOS.every((s) => !acharAtalho(s.contexto === "ambos" ? "peca" : s.contexto, s.teclas)));

// lista da janela
const lista = listaParaJanela();
ok("lista em dois grupos, cada um com linhas", lista.length === 2 && lista.every((g) => g.linhas.length > 5));
ok("Peça não mostra atalho só de esboço", !lista[0].linhas.some(([t]) => t === "Alt+H" || t === "K"));
ok("esboço mostra os de esboço e os gerais", lista[1].linhas.some(([t]) => t === "K") && lista[1].linhas.some(([t]) => t === "Ctrl+E"));

// nenhum nome de terceiros na interface (rótulos da tabela e dos avisos)
const textos = [...ATALHOS.map((a) => a.rotulo), ...SUBSTITUIDOS.map((s) => s.avisa)].join(" ");
ok("sem nomes registrados de terceiros", !/solidworks|featuremanager|commandmanager|\bsw\b/i.test(textos));
ok("fonte do módulo sem nome de terceiros nos textos", !/solidworks/i.test(readFileSync("src/ui/atalhosCad.ts", "utf8")));

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log("\natalhos: tudo certo");
