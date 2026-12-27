// Componentes B1: contrato, campos, unidades, conferência e busca da base de componentes de aeromodelo. Em Node.
// Todo registro daqui é FICTÍCIO ("Fábrica de Teste"): os números não são de produto nenhum e não podem ir para a base.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { buscar, conferirBase, conferirRegistro, extremosDe, fazerId, montarIndice, numero, opcoesDe, situacaoDe, TETO_DO_ARQUIVO, type Problema } from "../src/componentes/base";
import { ALTERNATIVAS, CAMPOS, CATEGORIAS, faltaPara, SEM_AMPARO } from "../src/componentes/campos";
import type { ArquivoDaBase, Categoria, Registro } from "../src/componentes/tipos";
import { converter, inverterVelocidadeServo, lerMedida, lerNumero, numeroBR, textoMedida, unidadesPara } from "../src/componentes/unidades";

let falhas = 0;
function ok(nome: string, cond: boolean, det = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det && !cond ? ` (${det})` : ""}`);
}
const perto = (a: number | undefined, b: number, t = 1e-9) => a !== undefined && Math.abs(a - b) <= t * Math.max(1, Math.abs(b));

// ------------------------------------------------ campos: todos os parâmetros do pedido
// A lista sai do próprio texto do Johann. Rótulo igual conta sozinho; o que mudou de nome está em OUTRO_NOME.
const pedido = readFileSync("docs/global/pedidos/base-componentes-aeromodelo.md", "utf8").split("\n");
const SECOES: [string, Categoria][] = [
  ["1. SERVOS", "servo"], ["2. MOTORES ELÉTRICOS", "motorEletrico"], ["3. MOTORES A COMBUSTÃO", "motorCombustao"],
  ["4. TURBINAS, MICROTURBINAS E REATORES", "turbina"], ["5. BATERIAS", "bateria"], ["6. RECEPTORES", "receptor"],
  ["7. ESCs — CONTROLADORES ELETRÔNICOS DE VELOCIDADE", "esc"], ["8. HÉLICES", "helice"],
  ["9. BRAÇOS DE SERVO (SERVO ARMS / SERVO HORNS)", "braco"], ["10. HORNS DE COMANDO (CONTROL HORNS)", "horn"],
];
/** Parâmetro do pedido → chaves de CAMPOS; "registro.x" = campo do próprio Registro. */
const EM_TODAS: Record<string, string[]> = {
  "Fabricante": ["registro.fabricante"], "Modelo": ["registro.modelo"], "Código comercial": ["registro.codigo"],
  "Desenho técnico dimensional": ["desenho"], "Dimensões e desenhos técnicos": ["desenho"],
  "Arquivo CAD, STEP ou STL, quando disponível": ["arquivoCad"], "Arquivos CAD, STEP ou STL, quando disponíveis": ["arquivoCad"],
  "Temperatura de operação": ["temperaturaMin", "temperaturaMax"],
};
const OUTRO_NOME: Partial<Record<Categoria, Record<string, string[]>>> = {
  servo: {
    "Distância entre furos de fixação": ["furosEntreX", "furosEntreZ"], "Torque para cada tensão de alimentação": ["torque"], "Velocidade para cada tensão de alimentação": ["velocidade"],
    "Número de estrias do eixo": ["estrias"], "Diâmetro do eixo estriado": ["estriasDiametro"],
  },
  motorEletrico: { "Distância entre furos de fixação": ["furosX", "furosY", "furosPcd"], "Consumo elétrico": ["correnteEnsaio", "potenciaEnsaio"] },
  motorCombustao: { "Distância entre furos de fixação": ["furosX", "furosY"], "Tensão de alimentação do sistema de ignição": ["ignicaoTensaoMin", "ignicaoTensaoMax"] },
  turbina: { "Tensão de alimentação da ECU": ["ecuTensaoMin", "ecuTensaoMax"] },
  bateria: { "Tensão de armazenamento": ["tensaoArmazenamento"] },
  receptor: { "Largura de pulso dos canais": ["pulsoMin", "pulsoMax"] },
  esc: { "Tensão de saída do BEC": ["becTensao", "becTensoes"] },
  helice: {
    "Diâmetro em polegadas": ["diametro"], "Diâmetro em milímetros": ["diametro"], "Passo em polegadas": ["passo"], "Passo em milímetros": ["passo"], "Coeficiente de avanço (J)": ["ct", "avancoMax"],
    "Dados de desempenho por rotação": ["empuxo", "torque", "potencia"], "Dados de desempenho por velocidade de avanço": ["empuxoDinamico", "ct", "cp", "eficiencia"],
  },
  braco: {
    "Distância entre o centro do eixo e cada furo": ["registro.furos"], "Diâmetro de cada furo": ["registro.furos"], "Rosca de cada furo": ["registro.furos"],
    "Diâmetro interno do encaixe estriado": ["estriasDiametro"], "Profundidade do encaixe estriado": ["estriasProfundidade"],
  },
  horn: {
    "Distância entre a linha de articulação e cada furo de acionamento": ["registro.furos"], "Distância entre a base e cada furo": ["registro.furos"],
    "Diâmetro dos furos de acionamento": ["registro.furos"], "Rosca dos furos": ["registro.furos"], "Dimensões da região de colagem": ["colagemComprimento", "colagemLargura"],
  },
};
const DO_REGISTRO = new Set(["fabricante", "modelo", "codigo", "furos"]);
let total = 0;
for (const [titulo, cat] of SECOES) {
  const ini = pedido.findIndex((l) => l.replace(/^#+\s*/, "").trim() === titulo);
  const par = pedido.findIndex((l, i) => i > ini && l.replace(/^#+\s*/, "").trim() === "Parâmetros técnicos");
  const itens: string[] = [];
  for (let i = par + 1; i < pedido.length; i++) {
    const l = pedido[i].trim();
    if (l.startsWith("* ")) itens.push(l.slice(2).replace(/[;.]$/, "").trim());
    else if (l) break;
  }
  const rotulos = new Set(Object.values(CAMPOS[cat]).map((c) => c.rotulo));
  const fora = itens.filter((n) => {
    const chaves = OUTRO_NOME[cat]?.[n] ?? EM_TODAS[n];
    return chaves ? !chaves.every((k) => (k.startsWith("registro.") ? DO_REGISTRO.has(k.slice(9)) : k in CAMPOS[cat])) : !rotulos.has(n);
  });
  total += itens.length;
  ok(`${cat}: os ${itens.length} parâmetros do pedido estão em CAMPOS`, ini >= 0 && par > ini && itens.length >= 30 && !fora.length, fora.join(" | "));
}
ok("foram lidos mais de 400 parâmetros do pedido", total > 400, String(total));
ok("informações gerais em toda categoria", CATEGORIAS.every(({ id }) => ["massa", "descricao", "codigoReferencia", "imagem", "desenho", "arquivoCad", "material", "observacoes"].every((k) => k in CAMPOS[id])));
ok("dez categorias, oito na 1ª leva", CATEGORIAS.length === 10 && Object.keys(CAMPOS).length === 10 && CATEGORIAS.filter((c) => c.leva === 1).length === 8);
const tortos = CATEGORIAS.flatMap(({ id }) => Object.entries(CAMPOS[id]).filter(([, c]) => !c.rotulo || (c.unidade !== "" && !unidadesPara(c.unidade).length) || (c.valor && c.unidade !== "")).map(([k]) => `${id}.${k}`));
ok("toda unidade dos campos tem conversão", !tortos.length, tortos.join(", "));
const repetidos = CATEGORIAS.filter(({ id }) => { const r = Object.values(CAMPOS[id]).map((c) => c.rotulo); return new Set(r).size !== r.length; });
ok("nenhum rótulo repetido na mesma categoria", !repetidos.length, repetidos.map((c) => c.id).join(", "));
ok("alternativas citam campos que existem", ALTERNATIVAS.every((a) => a.opcoes.flat().every((k) => k.startsWith("furos:") || k in CAMPOS[a.categoria])));

// ------------------------------------------------ unidades
const usadas = [...new Set(CATEGORIAS.flatMap(({ id }) => Object.values(CAMPOS[id]).map((c) => c.unidade)).filter(Boolean)), "bar", "°/s", "mm²"];
let voltas = 0;
const ruins: string[] = [];
for (const u of usadas) for (const x of unidadesPara(u)) for (const v of [0.0123, 1, 37.5, 12345]) {
  voltas++;
  if (!perto(converter(converter(v, u, x), x, u), v, 1e-12)) ruins.push(`${v} ${u}→${x}`);
}
ok("ida e volta em todas as unidades", !ruins.length && voltas > 200, ruins.join(", "));
// valores de referência, das definições: polegada 25,4 mm; quilograma-força 9,80665 N; libra 453,59237 g
ok("10 pol = 254 mm", perto(converter(10, "pol", "mm"), 254));
ok("1 kgf·cm = 0,0980665 N·m", perto(converter(1, "kgf·cm", "N·m"), 0.0980665));
ok("100 ozf·pol = 0,706155 N·m", perto(converter(100, "ozf·pol", "N·m"), 0.706155181422604));
ok("1 lbf = 16 ozf = 4,448222 N", perto(converter(1, "lbf", "N"), 4.4482216152605) && perto(converter(16, "ozf", "lbf"), 1));
ok("68 °F = 20 °C, −40 = −40", perto(converter(68, "°F", "°C"), 20) && perto(converter(-40, "°C", "°F"), -40));
ok("0,05 Ω = 50 mΩ; 2,2 Ah = 2200 mAh; 1 L/h = 16,667 ml/min", perto(converter(0.05, "Ω", "mΩ"), 50) && perto(converter(2.2, "Ah", "mAh"), 2200) && perto(converter(1, "L/h", "ml/min"), 1000 / 60));
ok("0,10 s/60° = 600 °/s", perto(inverterVelocidadeServo(0.1), 600));
const recusa = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
ok("grandezas diferentes não convertem", recusa(() => converter(1, "g", "N")) && recusa(() => converter(1, "mm", "toString")) && recusa(() => converter(1, "xx", "mm")));
ok("lê número com vírgula, ponto e milhar", lerNumero("2,4") === 2.4 && lerNumero("2.4") === 2.4 && lerNumero("1.234,5") === 1234.5 && lerNumero("1,234.5") === 1234.5 && lerNumero("1.234.567") === 1234567 && lerNumero(".5") === 0.5);
ok("não inventa número", [lerNumero(""), lerNumero("abc"), lerNumero("1.2.3,4,5"), lerNumero(".")].every((x) => x === undefined));
ok("lê a medida da fonte", perto(lerMedida("2.4 in", "mm"), 60.96) && perto(lerMedida("10\"", "mm"), 254) && perto(lerMedida("≈ 12,5", "mm"), 12.5) && perto(lerMedida("1.5oz", "g"), 42.5242846875));
ok("várias escritas do mesmo torque", ["2 kg-cm", "2 kg.cm", "2 Kg*cm", "2 kgf·cm", "2 kg cm", "2kg/cm"].every((t) => perto(lerMedida(t, "N·m"), 0.196133)), ["2 kg-cm", "2 kg.cm", "2 Kg*cm", "2 kgf·cm", "2 kg cm", "2kg/cm"].map((t) => lerMedida(t, "N·m")).join(" "));
ok("no empuxo, kg é quilograma-força; no peso, é massa", perto(lerMedida("2 kg", "N"), 19.6133) && perto(lerMedida("2 kg", "g"), 2000));
ok("faixa, fração e unidade errada não viram número", [lerMedida("4.8-6 V", "V"), lerMedida("1/4 in", "mm"), lerMedida("5 g", "mm"), lerMedida("10x5", "mm")].every((x) => x === undefined));
ok("texto da tela", textoMedida(0.0980665, "N·m", { em: "kgf·cm", aprox: true }) === "≈ 1 kgf·cm" && textoMedida(60.96, "mm") === "60,96 mm" && textoMedida(60, "°") === "60°" && numeroBR(12345.6) === "12346" && numeroBR(0) === "0");

// ------------------------------------------------ conferência (registros fictícios)
const FAB = "Fábrica de Teste";
const ficticio = (n: number, extra: Partial<Registro> = {}): Registro => ({
  id: fazerId("servo", FAB, `FICTICIO-${n}`), categoria: "servo", forma: "padrao", fabricante: FAB, modelo: `FICTICIO-${n}`, codigo: `TESTE-${n}`,
  estado: "rascunho", revisao: 1,
  fontes: [{ id: 1, especie: "medicao", titulo: "Registro inventado para o teste", data: "2026-12-27", oficial: false }],
  p: {
    comprimento: { v: 20 + n, f: 1, t: "medido" }, largura: { v: 10, f: 1, t: "medido" }, altura: { v: 20, f: 1, t: "medido" }, massa: { v: 10 * n, f: 1, t: "medido" },
    torque: [{ v: 0.1 * n, f: 1, t: "ensaio", cond: { tensao: 4.8 } }, { v: 0.2 * n, f: 1, t: "ensaio", cond: { tensao: 6 } }],
    tipo: { v: "digital", f: 1, t: "catalogo" },
  },
  ...extra,
});
const arquivo = (registros: Registro[], categoria: Categoria = "servo"): ArquivoDaBase => ({ formato: "wjcomponentes", versao: 1, categoria, data: "2026-12-27", registros });
const erros = (l: Problema[]) => l.filter((p) => p.nivel === "erro");
const mudar = (f: (r: any) => void): Problema[] => { const r = structuredClone(ficticio(1)); f(r); return conferirRegistro(r); };
/** a mudança gera erro com este código, e só com este */
const so = (codigo: Problema["codigo"], f: (r: any) => void) => { const e = erros(mudar(f)); return e.length > 0 && e.every((p) => p.codigo === codigo); };

ok("id: minúsculo, sem acento, quatro partes", ficticio(1).id === "servo:fabrica-de-teste:ficticio-1:1" && fazerId("motorEletrico", "Ação & Cia", "X 2.5+", "B") === "motoreletrico:acao-cia:x-2.5+:b");
ok("registro bom passa sem erro nem aviso", !conferirRegistro(ficticio(1)).length, JSON.stringify(conferirRegistro(ficticio(1))));
ok("base boa passa", !conferirBase([arquivo([ficticio(1), ficticio(2)])]).length);
const cods = (l: Problema[]) => erros(l).map((p) => p.codigo).join();
ok("recusa id repetido", cods(conferirBase([arquivo([ficticio(1), { ...ficticio(1), codigo: "OUTRO" }])])) === "idRepetido");
ok("recusa id repetido em arquivos diferentes", cods(conferirBase([arquivo([ficticio(1)]), arquivo([{ ...ficticio(1), codigo: "OUTRO" }])])) === "idRepetido");
ok("recusa fabricante + código em dois registros, mesmo com outra escrita", cods(conferirBase([arquivo([ficticio(1), { ...ficticio(2), fabricante: "FABRICA DE TESTE", codigo: "teste 1" }])])) === "codigoRepetido");
ok("sem código não acusa repetição", !erros(conferirBase([arquivo([1, 2].map((n) => { const r = ficticio(n); delete r.codigo; return r; }))])).length);
ok("recusa registro no arquivo de outra categoria", cods(conferirBase([arquivo([ficticio(1)], "esc")])) === "categoria");
ok("recusa valor sem fonte", so("semFonte", (r) => delete r.p.massa.f));
ok("recusa fonte que não existe", so("semFonte", (r) => (r.p.massa.f = 9)));
ok("recusa registro sem fontes", mudar((r) => (r.fontes = [])).some((p) => p.codigo === "fonte"));
ok("recusa torque sem tensão", so("condicao", (r) => delete r.p.torque[1].cond));
ok("recusa torque com outra condição no lugar da tensão", so("condicao", (r) => (r.p.torque = { v: 1, f: 1, t: "ensaio", cond: { corrente: 1 } })));
ok("recusa velocidade sem tensão", so("condicao", (r) => (r.p.velocidade = { v: 0.1, f: 1, t: "ensaio" })));
ok("recusa dois torques na mesma tensão", so("condicao", (r) => (r.p.torque[1].cond.tensao = 4.8)));
ok("corrente de bloqueio sem tensão só avisa", (() => { const l = mudar((r) => (r.p.correnteBloqueio = { v: 1, f: 1, t: "ensaio" })); return l.length === 1 && l[0].nivel === "aviso" && l[0].codigo === "condicao"; })());
ok("recusa campo que não existe", so("campo", (r) => (r.p.torqui = { v: 1, f: 1, t: "medido" })) && so("campo", (r) => (r.p.toString = { v: 1, f: 1, t: "medido" })));
ok("recusa texto no lugar de número, zero e negativo", so("valor", (r) => (r.p.massa.v = "10")) && so("valor", (r) => (r.p.massa.v = 0)) && so("valor", (r) => (r.p.massa.v = -1)) && so("valor", (r) => (r.p.massa.v = null)));
ok("zero vale onde faz sentido", !erros(mudar((r) => (r.p.rolamentos = { v: 0, f: 1, t: "medido" }))).length);
ok("temperatura negativa vale", !erros(mudar((r) => (r.p.temperaturaMin = { v: -10, f: 1, t: "medido" }))).length);
ok("recusa lista vazia e lista em campo de texto", so("valor", (r) => (r.p.torque = [])) && so("valor", (r) => (r.p.tipo = [r.p.tipo])));
ok("recusa tipo de dado e chave desconhecidos", so("tipo", (r) => (r.p.massa.t = "chute")) && so("formato", (r) => (r.p.massa.aproximado = true)) && so("formato", (r) => (r.preco = 10)));
ok("calculado e estimado exigem a conta", so("nota", (r) => (r.p.massa.t = "estimado")) && !erros(mudar((r) => Object.assign(r.p.massa, { t: "calculado", nota: "soma das partes" }))).length);
ok('confere o texto da fonte com o número', so("original", (r) => (r.p.comprimento.orig = "2.4 in")) && !erros(mudar((r) => (r.p.comprimento = { v: 60.96, f: 1, t: "medido", orig: "2.4 in" }))).length && !erros(mudar((r) => (r.p.comprimento.orig = "cerca de 21"))).length);
ok("recusa mínimo maior que o máximo ou o nominal", so("faixa", (r) => Object.assign(r.p, { tensaoMin: { v: 8, f: 1, t: "medido" }, tensaoMax: { v: 6, f: 1, t: "medido" } })) && so("faixa", (r) => Object.assign(r.p, { tensaoMin: { v: 8, f: 1, t: "medido" }, tensaoNominal: { v: 6, f: 1, t: "medido" } })));
ok("recusa id fora do padrão ou de outra categoria", so("id", (r) => (r.id = "servo:Fábrica:x:1")) && so("id", (r) => (r.id = "esc:a:b:1")) && so("id", (r) => (r.id = "servo:a:b")));
ok("revisão 2 exige o motivo", so("revisao", (r) => (r.revisao = 2)) && !erros(mudar((r) => Object.assign(r, { revisao: 2, historico: [{ revisao: 2, data: "2026-12-27", motivo: "teste" }] }))).length);
ok("recusa data impossível, link torto e base aberta sem licença", so("fonte", (r) => (r.fontes[0].data = "2026-02-30")) && so("fonte", (r) => (r.fontes[0].url = "javascript:x")) && so("fonte", (r) => Object.assign(r.fontes[0], { especie: "baseAberta", url: "https://exemplo.invalid/" })));
const comDuas = (estado: string) => (r: any) => { r.fontes.push({ ...r.fontes[0], id: 2 }); r.p.massa.diverge = [{ v: 11, f: 2 }]; r.estado = estado; };
ok("divergência não pode ser conferido", so("estado", comDuas("conferido")) && !erros(mudar(comDuas("divergente"))).length && so("estado", (r) => (r.estado = "divergente")));
ok("conferido exige fonte oficial ou medição", !erros(mudar((r) => (r.estado = "conferido"))).length && so("estado", (r) => { r.estado = "conferido"; Object.assign(r.fontes[0], { especie: "pagina", url: "https://exemplo.invalid/" }); }));
ok("recusa furo torto", so("furo", (r) => (r.furos = { v: [{ x: 0, y: 0, z: 0, d: 0, uso: "fixacao" }], f: 1, t: "medido" })) && so("semFonte", (r) => (r.furos = { v: [{ x: 0, y: 0, z: 0, d: 2, uso: "fixacao" }], t: "medido" })));
ok("arquivo ou registro estragado vira problema, não queda", [null, 3, "x", [], {}, { ...arquivo([]), registros: [null, 7, {}, { p: [], fontes: 3, furos: 1, historico: 2, id: 5 }, { ...ficticio(3), p: { massa: null, torque: [null], largura: { v: 1, f: 1, t: "medido", cond: 3, diverge: [null] } } }] }].every((x) => erros(conferirBase([x])).length > 0));

const motor = { ...ficticio(5), id: fazerId("motorEletrico", FAB, "M"), categoria: "motorEletrico", p: { empuxo: [{ v: 10, f: 1, t: "ensaio", cond: { tensao: 11.1 } }], rotacaoEnsaio: { v: 9000, f: 1, t: "ensaio", cond: { tensao: 11.1, helice: "10x5" } } } };
ok("empuxo de ensaio sem hélice é recusado; com tensão e hélice, passa", cods(conferirRegistro(motor)) === "condicao" && erros(conferirRegistro(motor))[0].campo === "empuxo");
const pa = (cond: object) => cods(conferirRegistro({ ...ficticio(6), id: fazerId("helice", FAB, "H"), categoria: "helice", p: { ct: { v: 0.1, f: 1, t: "ensaio", cond } } }));
ok("hélice: rotação e velocidade ou J", pa({ rotacao: 5000 }) === "condicao" && pa({ rotacao: 5000, avanco: 0 }) === "" && pa({ rotacao: 5000, velocidade: 10 }) === "");

// ------------------------------------------------ o que falta para desenhar e para o amparo
const s1 = ficticio(1);
ok("servo com as três medidas já desenha, mas não tem amparo", !faltaPara(s1, "forma").length && faltaPara(s1, "apoio").length === 5, faltaPara(s1, "apoio").join(" | "));
const V = (v: number) => ({ v, f: 1, t: "medido" as const });
const comApoio = ficticio(1, { p: { ...s1.p, comprimentoComAbas: V(30), abaEspessura: V(2), abaAltura: V(12), eixoBorda: V(5) } });
ok("falta só a furação", faltaPara(comApoio, "apoio").join() === "Furos de fixação (entre eixos e diâmetro)");
ok("furação por medidas ou pela lista de furos", !faltaPara({ ...comApoio, p: { ...comApoio.p, furosEntreX: V(26), furosEntreZ: V(0), furoDiametro: V(2) } }, "apoio").length && !faltaPara({ ...comApoio, furos: { v: [{ x: 13, y: 12, z: 0, d: 2, uso: "fixacao" }], f: 1, t: "medido" } }, "apoio").length);
ok('"não se aplica" numa medida exigida também impede', faltaPara({ ...s1, p: { ...s1.p, altura: "na" } }, "forma").join() === "Altura");
ok("hélice, braço e 2ª leva nunca aceitam amparo", [...SEM_AMPARO].length === 4 && [...SEM_AMPARO].every((c) => faltaPara({ ...s1, categoria: c }, "apoio").includes("Esta categoria não tem amparo")));
ok("toda categoria exige alguma medida para a forma", CATEGORIAS.every(({ id }) => faltaPara({ ...s1, categoria: id, p: {} }, "forma").length >= 2));

// ------------------------------------------------ leitura e busca
const semMassa = ficticio(4, { modelo: "Ágil X20-1035", codigo: "TESTE-A4" });
delete semMassa.p.massa;
const outroFab = ficticio(10, { fabricante: "Outra Marca Fictícia", estado: "conferido" });
outroFab.p.protocolo = { v: "PWM; S.Bus", f: 1, t: "catalogo" };
outroFab.p.resolucao = "na";
const todos = [outroFab, ficticio(2), ficticio(1), semMassa];
const ind = montarIndice(todos);
const nomes = (l: Registro[]) => l.map((r) => r.modelo.replace("FICTICIO-", "")).join();
ok("numero(): um valor, um por condição, e indefinido na dúvida", numero(s1, "massa") === 10 && numero(s1, "torque", { tensao: 6 }) === 0.2 && numero(s1, "torque") === undefined && numero(s1, "torque", { tensao: 7.4 }) === undefined && numero(semMassa, "massa") === undefined);
ok("sem dado × não se aplica", situacaoDe(outroFab, "resolucao") === "na" && situacaoDe(s1, "resolucao") === "semDado" && situacaoDe(s1, "massa") === "valor" && numero(outroFab, "resolucao") === undefined);
ok("sem filtro: todos, por fabricante e modelo, com número em ordem", nomes(buscar(ind, {}).registros) === "Ágil X20-1035,1,2,10", nomes(buscar(ind, {}).registros));
ok("busca sem acento, sem traço, em qualquer ordem", ["agil", "x201035", "x20 1035", "TESTE-A4", "1035 fabrica"].every((texto) => nomes(buscar(ind, { texto }).registros) === "Ágil X20-1035"));
ok("todas as palavras têm de bater; pontuação solta não acha tudo", !buscar(ind, { texto: "agil marca" }).registros.length && !buscar(ind, { texto: "//" }).registros.length);
ok("fabricante, estado e categoria", nomes(buscar(ind, { fabricantes: ["Outra Marca Fictícia"] }).registros) === "10" && nomes(buscar(ind, { estados: ["conferido"] }).registros) === "10" && !buscar(ind, { categoria: "esc" }).registros.length);
const leves = buscar(ind, { faixas: [{ campo: "massa", max: 20 }] });
ok("faixa de peso: quem não tem o dado fica fora e é contado", nomes(leves.registros) === "1,2" && leves.semDado === 1, `${nomes(leves.registros)} / ${leves.semDado}`);
ok("faixa na condição: torque ≥ 0,4 N·m em 6 V", nomes(buscar(ind, { faixas: [{ campo: "torque", min: 0.4, cond: { tensao: 6 } }] }).registros) === "Ágil X20-1035,2,10" && nomes(buscar(ind, { faixas: [{ campo: "torque", min: 0.5, cond: { tensao: 4.8 } }] }).registros) === "10");
ok("faixa vazia não filtra", buscar(ind, { faixas: [{ campo: "massa" }] }).registros.length === 4);
ok("lista separa os itens do texto", nomes(buscar(ind, { listas: [{ campo: "protocolo", valores: ["S.Bus", "outro"] }] }).registros) === "10" && buscar(ind, { listas: [{ campo: "protocolo", valores: ["S.Bus"] }] }).semDado === 3);
ok("filtros combinados", nomes(buscar(ind, { texto: "ficticio", faixas: [{ campo: "massa", min: 15 }, { campo: "comprimento", max: 25 }], pronto: "forma" }).registros) === "2");
ok("só o que já aceita amparo", !buscar(ind, { pronto: "apoio" }).registros.length && buscar(montarIndice([{ ...comApoio, furos: { v: [{ x: 1, y: 1, z: 0, d: 2, uso: "fixacao" }], f: 1, t: "medido" } }]), { pronto: "apoio" }).registros.length === 1);
ok("ordem por peso: sem dado sempre no fim", nomes(buscar(ind, { ordem: { campo: "massa" } }).registros) === "1,2,10,Ágil X20-1035" && nomes(buscar(ind, { ordem: { campo: "massa", decrescente: true } }).registros) === "10,2,1,Ágil X20-1035");
ok("a busca não mexe no índice", ind.map((i) => i.registro) .every((r, i) => r === todos[i]));
ok("opções e extremos dos filtros", JSON.stringify(opcoesDe(todos, "fabricante")) === JSON.stringify([{ valor: FAB, quantos: 3 }, { valor: "Outra Marca Fictícia", quantos: 1 }]) && opcoesDe(todos, "protocolo").length === 2 && extremosDe(todos, "massa")?.join() === "10,100" && extremosDe(todos, "torque", { tensao: 6 })?.[0] === 0.2 && extremosDe(todos, "kv") === undefined);
const mil = montarIndice(Array.from({ length: 5000 }, (_, i) => ficticio(i + 1)));
const t0 = performance.now();
buscar(mil, { texto: "ficticio 77", faixas: [{ campo: "torque", min: 1, cond: { tensao: 6 } }], ordem: { campo: "massa" } });
const ms = performance.now() - t0;
ok("busca em 5.000 registros abaixo de 200 ms", ms < 200, `${ms.toFixed(0)} ms`);

// ------------------------------------------------ dados reais, quando existirem (fatia B3)
const PASTA = "src/componentes/dados";
if (existsSync(PASTA)) {
  const nomesDados = readdirSync(PASTA).filter((n) => n.endsWith(".json"));
  const lidos = nomesDados.map((n) => JSON.parse(readFileSync(`${PASTA}/${n}`, "utf8")) as ArquivoDaBase);
  const probs = conferirBase(lidos);
  for (const p of probs) console.log(`  ${p.nivel} ${p.id}: ${p.texto}`);
  ok(`base publicada sem erro (${lidos.reduce((s, a) => s + (a.registros?.length ?? 0), 0)} registros)`, !erros(probs).length);
  ok("nenhum registro fictício na base", !JSON.stringify(lidos).toLowerCase().includes("fictici"));
  ok("nome do arquivo = categoria", nomesDados.every((n, i) => new RegExp(`^${lidos[i].categoria}(-\\d+)?\\.json$`).test(n)));
  const grandes = nomesDados.filter((n) => statSync(`${PASTA}/${n}`).size > TETO_DO_ARQUIVO);
  ok("nenhum arquivo acima de 1,5 MB (dividir em <categoria>-1.json, -2.json)", !grandes.length, grandes.join(", "));
}

if (falhas) {
  console.error(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log("\ncomponentes, base: tudo certo");
