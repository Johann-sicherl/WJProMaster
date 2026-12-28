// Recurso Componente no documento (docs/global/componentes-aeromodelo.md §3): arquivo, excluir parte e mãe, copiar,
// espelho e a malha da peça igual com e sem componentes.
// Rodar: pnpm exec tsx scripts/teste-componentes-recurso.ts
import { componenteNeutro } from "../src/componentes/recurso";
import servos from "../src/componentes/dados/servo.json";
import { partesDoModelo } from "../src/aeronave/modelos";
import { documentoVazio, novaFeature, validarDocumento, type Documento, type Feature, type FeatureAsa, type FeatureComponente, type Ficha } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${!v && extra ? ` — ${extra}` : ""}`);
}
const copiar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const AERONAVE = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" } as Feature;
const modelo = partesDoModelo("convencional", { envergadura: 600 });
const parte = (tipo: string, id: string, o: object = {}) => ({ ...copiar(modelo.find((p) => p.tipo === tipo)!), id, nome: id, suprimida: false, aeronave: "g", ...o }) as unknown as Feature;
const asa = parte("asa", "asa", { pose: { x: 120, y: 30, z: 15, giro: 20 } }) as FeatureAsa, fus = parte("fuselagem", "fus");
const fichaServo = { ...copiar((servos as unknown as { registros: Ficha[] }).registros[0]), origem: "base" } as Ficha;
const comp = (id: string, o: Partial<FeatureComponente> = {}): FeatureComponente =>
  ({ id, nome: id, suprimida: false, tipo: "componente", ...componenteNeutro(), aeronave: "g", ficha: fichaServo.id, ...o });
const documento = (features: Feature[], o: Partial<Documento> = {}): Documento => copiar({ ...documentoVazio(), features, ...o });

// ---------- arquivo ----------
{
  const antes = documento([AERONAVE, asa, fus]), texto = JSON.stringify(validarDocumento(copiar(antes)));
  verdade("documento antigo abre sem ganhar campo", !("fichas" in JSON.parse(texto)) && texto === JSON.stringify(validarDocumento(JSON.parse(texto))));
  const doc = documento([AERONAVE, asa, fus, comp("c", { em: "asa", pose: { x: 1.5, y: -2, z: 3, rx: 90, ry: 0, rz: -45 }, espelhar: true, massa: 9.2, amparo: "nenhum" }), comp("d", { montadoEm: "c" })], { fichas: [fichaServo] });
  const volta = validarDocumento(copiar(doc));
  verdade("salvar e abrir devolve componentes e fichas iguais", igual(volta.features.slice(3), doc.features.slice(3)) && igual(volta.fichas, doc.fichas));
  const novo = novaFeature("componente", 3);
  verdade("novaFeature dá o neutro", novo.nome === "Componente3" && igual(validarDocumento(documento([novo])).features[0], novo));
}
{
  const torto = { id: "t", nome: "t", suprimida: false, tipo: "componente", ficha: 7, em: "", montadoEm: 3, pose: { x: "1", y: 2, rz: null }, espelhar: "sim", massa: -4, amparo: "talvez" };
  const f = validarDocumento(documento([torto as unknown as Feature])).features[0] as FeatureComponente;
  verdade("campo torto ganha o neutro", igual(f.pose, { x: 0, y: 2, z: 0, rx: 0, ry: 0, rz: 0 }) && f.ficha === "" && f.aeronave === "" && !("em" in f) && !("montadoEm" in f) && !f.espelhar && !("massa" in f) && f.amparo === "automatico", JSON.stringify(f));
  verdade("sem pose nenhuma também abre", (validarDocumento(documento([{ ...torto, pose: undefined } as unknown as Feature])).features[0] as FeatureComponente).pose.x === 0);
  const medida = { v: 3, f: 1, t: "fabricante" };
  const lidas = validarDocumento(documento([], { fichas: [null, 5, {}, { id: "" }, { id: "a", categoria: "dirigivel", extra: 1, p: { massa: medida, torto: 8, lista: [medida, null], na: "na" }, furos: [], fontes: "x" }, { id: "a", categoria: "servo" }, fichaServo] as unknown as Ficha[] })).fichas!;
  verdade("sai só a ficha sem objeto, sem id ou repetida", igual(lidas.map((x) => x.id), ["a", fichaServo.id]) && igual(lidas[1], fichaServo));
  const a = lidas[0] as Ficha & { extra?: number };
  verdade("ficha torta ganha neutro e guarda a categoria desconhecida", (a.categoria as string) === "dirigivel" && a.extra === 1 && a.revisao === 1 && a.estado === "rascunho" && a.origem === "propria" && !("furos" in a) && igual(a.fontes, []) && igual(a.p, { massa: medida, lista: [medida], na: "na" }), JSON.stringify(a));
  verdade("fichas que não são lista somem", !("fichas" in validarDocumento(documento([], { fichas: "x" as unknown as Ficha[] }))));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
if (falhas) process.exit(1);
