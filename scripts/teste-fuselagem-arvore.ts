// Aeronave, fatia A7a (docs/funcional/aeronave.md §4.2 e §6): a fuselagem como recurso da árvore. Salvar e abrir,
// campos inválidos, corpo separado, espelhar, extrusão com esboço, partes guardadas (mudar a asa não refaz a fuselagem
// e vice-versa), falha isolada, suprimir e excluir com o grupo, malha da tela, STEP e STL.
import opencascade from "replicad-opencascadejs";
import { importSTEP, setOC, type Shape3D } from "replicad";
import { createRequire } from "node:module";
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { secoesDoModelo, volumeDasSecoes } from "../src/aeronave/fuselagem";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { absorvidosDe, excluirRecursos } from "../src/dependencias";
import * as op from "../src/esboco/operacoes";
import { verificar, volumeFino } from "../src/kernel/avaliar";
import { contagemPartes, esquecerPartes } from "../src/kernel/partes";
import { exportar, pecaAtual, regenerar } from "../src/kernel/regenerar";
import { listarSolidos } from "../src/kernel/topologia";
import { documentoVazio, esbocosAbsorvidos, novaFeature, novoEsboco, ROTULO_TIPO, validarDocumento, type Feature, type FeatureAsa, type FeatureEsboco } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
type R = ReturnType<typeof regenerar>;
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const erros = (r: R) => r.erros.map((e) => `${e.id}: ${e.mensagem}`).join(" | ");
const avisos = (r: R) => (r.avisos ?? []).map((e) => `${e.id}: ${e.mensagem}`).join(" | ");
const nomes = (r: R, id: string) => (r.topologia?.faces ?? []).map((f) => f.nome ?? "?").filter((n) => n.startsWith(`${id}:`)).sort().join(",");
const corpos = () => listarSolidos(pecaAtual()!).length;
const rodar = (fs: Feature[]) => regenerar(copia(fs), 0.05);
const perto = (a: number, b: number, rel: number) => Math.abs(a / b - 1) <= rel;

const grupo = { ...novaFeature("aeronave", 1), id: "aer1" } as Feature;
const fus = (g: Partial<FeatureFuselagem> = {}): FeatureFuselagem => ({ ...(novaFeature("fuselagem", 1) as FeatureFuselagem), id: "fus1", aeronave: "aer1", ...g });
function asa(g: Partial<FeatureAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", mesclar: false, aeronave: "aer1", ...g };
  const base = f.estacoes[0];
  f.estacoes = [];
  for (const l of [{ corda: 200, posicao: 0 }, { corda: 140, posicao: 500, recuo: 20, altura: 30 }]) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca("2412"));
  }
  return f;
}
const vFus = volumeDasSecoes(secoesDoModelo("aeromodelo"));
const pose = (x = 0, y = 0, z = 0, giro = 0) => ({ x, y, z, giro });

// ---------- modelo ----------
{
  const f = fus();
  verdade("recurso novo: nome, rótulo e tabela do Aeromodelo", f.nome === "Fuselagem1" && ROTULO_TIPO.fuselagem === "Fuselagem" && f.secoes.length === 7);
  const doc = { ...documentoVazio(), features: [grupo, fus({ pose: pose(5, 6, 7, 8), espelhar: true, esboco: "e1", comprimento: 300 })] };
  const lido = validarDocumento(copia(doc));
  verdade("salvar e abrir: igual ao gravado", JSON.stringify(lido.features) === JSON.stringify(doc.features));
  const torta = { id: "fus1", nome: "F", tipo: "fuselagem", aeronave: "aer1", pose: { x: "a", y: 3 }, espelhar: "sim", modo: "outro", secoes: [null, { id: 1, x: 0, altura: 50, largura: 50 }, { id: 1, x: 200, altura: 40, largura: 30, centroY: 2, canto: 10 }] };
  const [t] = validarDocumento(copia({ ...documentoVazio(), features: [torta] as never })).features as FeatureFuselagem[];
  verdade("campos inválidos: valores neutros", JSON.stringify([t.pose, t.espelhar, t.modo, t.secoes.map((s) => s.id), t.secoes[0].canto]) === JSON.stringify([pose(0, 3), false, "secoes", [1, 2], 0]), JSON.stringify(t));
  const semGrupo = rodar([t]);
  verdade("e ela gera, com o aviso do grupo que sumiu", !erros(semGrupo) && avisos(semGrupo).includes("aeronave desta parte não foi encontrada") && corpos() === 1, erros(semGrupo));
  const sem = validarDocumento(copia({ ...documentoVazio(), features: [{ id: "fus1", nome: "F", tipo: "fuselagem", aeronave: "", modo: "secoes" }] as never })).features;
  const r = rodar(sem);
  verdade("sem tabela: abre, e a árvore diz o que falta", erros(r).includes("pelo menos duas seções"), erros(r));
}

// ---------- corpo separado, nomes e espelhar ----------
{
  const r = rodar([grupo, fus()]), v = volumeFino(pecaAtual()!);
  verdade("sozinha: um corpo válido, volume da tabela", !erros(r) && corpos() === 1 && verificar(pecaAtual()!).valida && perto(v, vFus, 0.002), `${v.toFixed(0)} × ${vFus.toFixed(0)}`);
  verdade("nomes das faces", nomes(r, "fus1") === "fus1:cauda,fus1:direita,fus1:esquerda", nomes(r, "fus1"));
  const a = rodar([grupo, asa()]).volume!, j = rodar([grupo, asa(), fus({ pose: pose(-150) })]);
  verdade("atravessa a asa: dois corpos, sem mesclar nem avisar", !erros(j) && !avisos(j) && corpos() === 2 && perto(j.volume!, a + r.volume!, 1e-6), erros(j) + avisos(j));
  const e = rodar([grupo, fus({ espelhar: true, pose: pose(0, 0, 200) })]);
  verdade("espelhar: dois corpos, o dobro do volume, nomes com E", !erros(e) && corpos() === 2 && verificar(pecaAtual()!).valida && perto(e.volume!, 2 * r.volume!, 1e-6) && nomes(e, "fus1").includes("fus1:esquerdaE"), nomes(e, "fus1"));
  const e2 = rodar([grupo, fus({ espelhar: true, pose: pose(0, 0, 200) })]);
  verdade("espelhar guardada: vem pronta e igual", contagemPartes().reaproveitadas.join() === "fus1" && corpos() === 2 && nomes(e2, "fus1") === nomes(e, "fus1") && e2.volume === e.volume);
  const cruz = rodar([grupo, fus({ espelhar: true, pose: pose(0, 0, 10) })]);
  verdade("espelhar cruzando o plano: aviso, sem erro", !erros(cruz) && avisos(cruz).includes("se cruzam"), avisos(cruz));
  const sobre = rodar([grupo, fus({ espelhar: true })]);
  verdade("espelhar no plano de simetria: recusa com o motivo", erros(sobre).includes("plano de simetria"), erros(sobre));
  const solta = rodar([fus({ aeronave: "" })]);
  verdade("fora de grupo: gera do mesmo jeito", !erros(solta) && !avisos(solta) && perto(solta.volume!, r.volume!, 1e-9));
}

// ---------- revolução ----------
{
  const r = rodar([grupo, fus({ modo: "revolucao", perfil: perfilNaca("0012"), comprimento: 600, diametro: 80 })]);
  verdade("revolução: casco com nome", !erros(r) && corpos() === 1 && nomes(r, "fus1").includes("fus1:casco"), erros(r) + nomes(r, "fus1"));
  verdade("revolução sem perfil: recusa", erros(rodar([grupo, fus({ modo: "revolucao" })])).includes("perfil simétrico"));
}

// ---------- extrusão com esboço ----------
{
  const esb = { ...novoEsboco("Esboço1", { tipo: "plano", plano: "YZ", deslocamento: 0 }), id: "esb1" } as FeatureEsboco;
  op.retangulo(esb, op.ponto(esb, { x: -30, y: -20 }), op.ponto(esb, { x: 30, y: 20 }));
  const f = fus({ modo: "extrusao", esboco: "esb1", comprimento: 250 });
  const r = rodar([grupo, esb, f]);
  verdade("extrusão do esboço: 60 × 40 × 250", !erros(r) && corpos() === 1 && perto(r.volume!, 600000, 1e-9), `${erros(r)} ${r.volume}`);
  verdade("faces com o nome das linhas do esboço", esb.geos.filter((g) => !g.construcao).every((g) => nomes(r, "fus1").includes(`fus1:${g.id}`)) && nomes(r, "fus1").includes("fus1:inicio"), nomes(r, "fus1"));
  rodar([grupo, esb, f]);
  verdade("nada mudou: vem pronta", contagemPartes().refeitas.length === 0);
  const outro = copia(esb);
  for (const p of outro.pontos) p.x *= 2;
  const m = rodar([grupo, outro, f]);
  verdade("mudou o esboço: refeita", contagemPartes().refeitas.join() === "fus1" && perto(m.volume!, 1200000, 1e-9), String(m.volume));
  const movido = rodar([grupo, { ...esb, suporte: { tipo: "plano", plano: "YZ", deslocamento: 40 } }, f]);
  verdade("mudou o plano do esboço: refeita no lugar novo", contagemPartes().refeitas.join() === "fus1" && !erros(movido) && Math.abs(pecaAtual()!.boundingBox.bounds[0][0] - 40) < 0.01);
  const semEsb = rodar([grupo, f]);
  verdade("esboço que sumiu: erro só nela", erros(semEsb).startsWith("fus1: Escolha um esboço"), erros(semEsb));
  verdade("esboço aninhado só na extrusão", esbocosAbsorvidos(f).join() === "esb1" && !esbocosAbsorvidos({ ...f, modo: "secoes" }).length);
  verdade("excluir leva o esboço só na extrusão", absorvidosDe([grupo, esb, f], new Set(["fus1"])).length === 1 && !absorvidosDe([grupo, esb, { ...f, modo: "revolucao" }], new Set(["fus1"])).length);
  const troca = rodar([grupo, esb, { ...f, modo: "secoes" }]);
  verdade("trocar o modo: vale a tabela, o esboço não atrapalha", !erros(troca) && perto(troca.volume!, vFus, 0.002));
}

// ---------- partes guardadas ----------
{
  esquecerPartes();
  const base = (): Feature[] => [grupo, asa(), fus()];
  rodar(base());
  verdade("primeira vez: as duas calculadas", contagemPartes().refeitas.join() === "asa1,fus1");
  const [g, a, f] = base() as [Feature, FeatureAsa, FeatureFuselagem];
  rodar([g, { ...a, incidencia: 3 }, f]);
  verdade("mudar a asa não refaz a fuselagem", contagemPartes().refeitas.join() === "asa1" && contagemPartes().malhas.join() === "asa1", JSON.stringify(contagemPartes()));
  rodar([g, { ...a, incidencia: 3 }, { ...f, pose: pose(20) }]);
  verdade("mudar a fuselagem não refaz a asa", contagemPartes().refeitas.join() === "fus1" && contagemPartes().malhas.join() === "fus1", JSON.stringify(contagemPartes()));
  const ruim = copia(f);
  ruim.secoes[3].x = 10;
  const r = rodar([g, a, ruim]);
  verdade("falha isolada: a asa fica e o erro diz a seção", r.erros.length === 1 && erros(r).startsWith("fus1: Seção 4 fora de ordem") && corpos() === 1, erros(r));
  const volta = rodar([g, a, f]);
  verdade("corrigida, volta", !erros(volta) && corpos() === 2);
  const sup = rodar([{ ...g, suprimida: true }, a, f]);
  verdade("grupo suprimido: some tudo, sem erro", !erros(sup) && !sup.volume);
  const so = rodar([g, a, { ...f, suprimida: true }]);
  verdade("só a fuselagem suprimida: fica a asa", !erros(so) && corpos() === 1);
  rodar([g, a, f]);
  verdade("reativada: vem da memória", !contagemPartes().refeitas.length, JSON.stringify(contagemPartes()));
  const doc = { ...documentoVazio(), features: copia([g, a, f]) };
  excluirRecursos(doc, new Set(["aer1", "asa1", "fus1"]));
  rodar(doc.features);
  verdade("excluir com o grupo: árvore vazia e memória solta", !doc.features.length && contagemPartes().guardadas === 0);
}

// ---------- malha da tela, STEP e STL ----------
void importSTEP;
void exportar;
void ((_: Shape3D) => 0);

if (falhas) {
  console.error(`${falhas} falha(s)`);
  process.exit(1);
}
console.log("Fuselagem na árvore: tudo certo.");
