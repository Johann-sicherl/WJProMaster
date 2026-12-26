// Contas do painel da Aeronave (src/aeronave/painel.ts): partes novas, troca de cauda, volumes e contornos das vistas.
import { cascoConvexo, mudancaDeCauda, novaAsa, novaFuselagem, textoVolumes, vistasDaAeronave, type ParteDoGrupo } from "../src/aeronave/painel";
import { partesDoModelo, type Parte } from "../src/aeronave/modelos";
import { acrescentarPartes, aplicarTroca, completarCarenagens } from "../src/aeronave/edicao";
import { documentoVazio, novaFeature, type Feature } from "../src/model";

let falhas = 0, total = 0;
const ok = (nome: string, cond: boolean, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

/** como o app: dá `id`, `aeronave` e `suprimida` */
let n = 0;
const noGrupo = (l: Parte[]) => l.map((p) => ({ ...p, id: `p${++n}`, aeronave: "a1", suprimida: false }) as unknown as ParteDoGrupo);
const limites = (l: [number, number][][]) => {
  const p = l.flat();
  return [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
};
const perto = (a: number, b: number, t = 0.5) => Math.abs(a - b) <= t;

// ---------- casco ----------
const casco = cascoConvexo([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0.5]]);
ok("casco convexo tira os pontos de dentro", casco.length === 4, JSON.stringify(casco));
ok("casco de dois pontos", cascoConvexo([[0, 0], [1, 1]]).length === 2);

// ---------- partes novas ----------
const conv = noGrupo(partesDoModelo("convencional", { envergadura: 1200, cordaRaiz: 240, cordaPonta: 150 }));
const fus = novaFuselagem(conv), asa2 = novaAsa(conv);
ok("fuselagem nova sem id, com nome livre e afastada em Z", !("id" in fus) && fus.nome === "Fuselagem 2" && fus.pose.z === 240, `${fus.nome} ${fus.pose.z}`);
ok("asa nova: nome livre, uma corda acima, na proporção da atual", asa2.nome === "Asa 2" && asa2.pose!.y === 240 && asa2.estacoes[1].posicao === 600 && asa2.estacoes[1].corda === 150, `${asa2.nome} ${asa2.pose!.y}`);
ok("no grupo vazio, a primeira fuselagem fica no meio", novaFuselagem([]).pose.z === 0 && novaFuselagem([]).nome === "Fuselagem" && novaAsa([]).pose!.y === 0);

// ---------- cauda ----------
const antes = JSON.stringify(conv);
const v = mudancaDeCauda(conv, "v");
ok("trocar para V: tira estabilizador e deriva e põe a cauda em V", v.removidas.map((p) => p.nome).sort().join() === "Deriva,Estabilizador", v.removidas.map((p) => p.nome).join());
ok("a lista nova tem uma cauda em V e mantém asa e fuselagem", v.partes.filter((p) => p.tipo === "asa" && p.papel === "v").length === 1 && v.partes.includes(conv[0]) && v.partes.includes(conv[1]));
ok("a troca não mexe nas partes de entrada", JSON.stringify(conv) === antes);
const sem = mudancaDeCauda(noGrupo([novaFuselagem([])]), "t");
ok("sem asa: aviso e nada muda", sem.partes.length === 1 && !sem.removidas.length && /Falta a asa/.test(sem.avisos.join()));
const car = { id: "c1", nome: "Carenagem", suprimida: false, tipo: "carenagem", aeronave: "a1", asa: conv[3].id, fuselagem: conv[0].id, raio: 0, cauda: 0, automatica: true } as ParteDoGrupo;
const doAsa = { ...car, id: "c2", asa: conv[1].id } as ParteDoGrupo;
const booms = mudancaDeCauda([...conv, car, doAsa], "sobreBooms");
ok("cauda que continua (mesmo id) leva a carenagem dela", booms.partes.includes(doAsa) && booms.partes.includes(car) && !booms.removidas.length);
const emV = mudancaDeCauda([...conv, car, doAsa], "v");
ok("cauda removida leva a carenagem junto; a da asa fica", emV.partes.includes(doAsa) && !emV.partes.includes(car) && emV.removidas.includes(car));

// ---------- volumes ----------
const t = textoVolumes(conv)!;
ok("volumes da cauda convencional", /horizontal 0,50 \(usual 0,30–0,60\)/.test(t) && /vertical 0,035/.test(t), t);
ok("sem cauda ou sem asa: nada", textoVolumes(noGrupo([novaAsa([])])) === null && textoVolumes([]) === null);

// ---------- vistas ----------
const vis = vistasDaAeronave(conv);
ok("uma entrada por parte, sem falhas, fuselagem primeiro e caudas por último", vis.desenhos.length === 4 && !Object.keys(vis.falhas).length && vis.desenhos[0].id === conv[0].id && vis.desenhos[1].id === conv[1].id);
const asaV = vis.desenhos.find((d) => d.id === conv[1].id)!;
const [, , zmin, zmax] = limites(asaV.poligonos.cima);
ok("asa inteira de cima: de −600 a +600 na envergadura", perto(zmin, -600) && perto(zmax, 600), `${zmin} ${zmax}`);
const [fz0, fz1] = limites(asaV.poligonos.frente);
ok("de frente a envergadura fica na horizontal", perto(fz0, -600) && perto(fz1, 600));
const deriva = conv.find((p) => p.tipo === "asa" && p.papel === "deriva")!;
const d = vis.desenhos.find((x) => x.id === deriva.id)!;
const [, , dy0, dy1] = limites(d.poligonos.frente);
const [, , dz0, dz1] = limites(d.poligonos.cima);
ok("deriva (giro 90) em pé: alta de frente, fina de cima", dy1 - dy0 > 100 && dz1 - dz0 < 30, `${(dy1 - dy0).toFixed(0)} ${(dz1 - dz0).toFixed(0)}`);
const meia = noGrupo([{ ...novaAsa([]), inteira: false, espelhar: false }]);
const [, , m0, m1] = limites(vistasDaAeronave(meia).desenhos[0].poligonos.cima);
ok("meia asa só de um lado", perto(m0, 0) && perto(m1, 500), `${m0} ${m1}`);
const esp = noGrupo([{ ...novaAsa([]), inteira: false, espelhar: true, pose: { x: 0, y: 0, z: 100, giro: 0 } }]);
const [, , e0, e1] = limites(vistasDaAeronave(esp).desenhos[0].poligonos.cima);
ok("meia asa espelhada em Z = 0, com a posição", perto(e0, -600) && perto(e1, 600), `${e0} ${e1}`);
const boom = noGrupo(partesDoModelo("doisBooms"));
const b = vistasDaAeronave(boom).desenhos.find((x) => x.id === boom.find((p) => p.nome === "Booms")!.id)!;
const [, , b0, b1] = limites(b.poligonos.cima);
ok("dois booms: um de cada lado", b.poligonos.cima.length === 2 && b0 < -190 && b1 > 190);
ok("suprimida não é desenhada", vistasDaAeronave([{ ...conv[1], suprimida: true }]).desenhos.length === 0);
const ruim = vistasDaAeronave([{ ...conv[1], estacoes: [] } as ParteDoGrupo, conv[0]]);
ok("parte que não dá para desenhar: motivo, e as outras saem", ruim.desenhos.length === 1 && !!ruim.falhas[conv[1].id], ruim.falhas[conv[1].id]);
for (const ponto of ["caudaT", "caudaV", "asaVoadora"] as const) {
  const r = vistasDaAeronave(noGrupo(partesDoModelo(ponto)));
  ok(`${ponto}: todas as partes desenhadas, números finitos`, !Object.keys(r.falhas).length && r.desenhos.every((x) => Object.values(x.poligonos).flat(2).every((q) => q.every(Number.isFinite))));
}

// edição no documento (A8b)
{
  const g = { ...novaFeature("aeronave", 1), id: "g" } as Feature, depois = { ...novaFeature("extrusao", 1), id: "ex" } as Feature;
  const doc = { ...documentoVazio(), features: [g, depois] };
  const antes = structuredClone(doc.features);
  acrescentarPartes(doc, "g", partesDoModelo("convencional"));
  const ids = () => doc.features.map((f) => f.id);
  ok("partes entram logo depois do grupo, com id e aeronave", doc.features.length === 6 && doc.features[5].id === "ex" && doc.features.slice(1, 5).every((f) => "aeronave" in f && f.aeronave === "g" && !f.suprimida) && new Set(ids()).size === 6);
  completarCarenagens(doc, () => undefined);
  ok("sem passo anterior (abrir documento): nenhuma carenagem", !doc.features.some((f) => f.tipo === "carenagem"));
  const semMexer = structuredClone(doc.features);
  completarCarenagens(doc, () => semMexer);
  ok("nada mudou nas partes: nenhuma carenagem", !doc.features.some((f) => f.tipo === "carenagem"));
  completarCarenagens(doc, () => antes);
  const car = doc.features.filter((f) => f.tipo === "carenagem").length;
  ok("partes novas: carenagens no mesmo passo", car === 3, `${car}`);
  acrescentarPartes(doc, "g", [partesDoModelo("convencional")[0]]);
  ok("nome repetido ganha número", new Set(doc.features.map((f) => f.nome)).size === doc.features.length);
  const m = mudancaDeCauda(doc.features.filter((f) => "aeronave" in f) as ParteDoGrupo[], "v");
  aplicarTroca(doc, "g", m.partes, m.removidas.map((p) => p.id));
  ok("troca de cauda: saem as antigas, entra a V, o resto fica", doc.features.some((f) => f.tipo === "asa" && f.papel === "v") && !doc.features.some((f) => f.tipo === "asa" && f.papel === "deriva") && doc.features.some((f) => f.id === "ex") && new Set(ids()).size === ids().length);
  const parado = { ...documentoVazio(), features: [g, depois], retrocesso: 1 };
  acrescentarPartes(parado, "g", [partesDoModelo("convencional")[0]]);
  ok("com a barra de retrocesso: parte entra antes dela", parado.retrocesso === 2 && parado.features[1].tipo === "fuselagem");
}

console.log(`\n${total - falhas}/${total} ok`);
if (falhas) process.exit(1);
