// Contas do painel da Aeronave (src/aeronave/painel.ts): partes novas, troca de cauda, volumes e contornos das vistas.
import { cascoConvexo, mudancaDeCauda, novaAsa, novaFuselagem, textoVolumes, vistasDaAeronave, type ParteDoGrupo } from "../src/aeronave/painel";
import { partesDoModelo, type Parte } from "../src/aeronave/modelos";
import { acrescentarPartes, aplicarTroca, completarCarenagens, excluirDaAeronave, saiComAParte, textoDaExclusao } from "../src/aeronave/edicao";
import { acompanharProporcao, proporcaoDaRevolucao } from "../src/aeronave/proporcao";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { perfilNaca } from "../src/aerofolios/perfil";
import { ativarConfiguracao, novaConfiguracao } from "../src/configuracoes";
import { aplicarEquacoes } from "../src/equacoes";
import { esquemaFuselagem, textoProporcao } from "../src/ui/painelFuselagem";
import type { ContextoFormulario } from "../src/ui/formulario";
import { documentoVazio, novaFeature, validarDocumento, type Documento, type Feature } from "../src/model";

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

// ---------- revolução: comprimento e diâmetro na proporção do perfil ----------
{
  const rev = (g: Partial<FeatureFuselagem> = {}, naca = "0010") =>
    ({ ...(novaFeature("fuselagem", 1) as FeatureFuselagem), id: "fr", aeronave: "g", modo: "revolucao", perfil: perfilNaca(naca), comprimento: 1000, diametro: 100, ...g }) as FeatureFuselagem;
  /** muda o campo como o painel faz: grava e chama o `aoMudar` do campo do esquema */
  const mudar = (f: FeatureFuselagem, cam: "comprimento" | "diametro", v: number, eq: Record<string, string> = {}) => {
    const campo = esquemaFuselagem(f, { escolherEsboco() {}, nomeDoEsboco: () => undefined }).caixas.flatMap((c) => c.campos).find((c) => c.t === "num" && c.cam === cam) as
      { aoMudar?: (f: FeatureFuselagem, ctx: ContextoFormulario) => void };
    f[cam] = v;
    campo.aoMudar?.(f, { equacao: (c: string) => eq[c] } as ContextoFormulario);
    return `${f.comprimento} × ${f.diametro}`;
  };
  ok("perfis de 9, 10 e 12 %: proporção sem o resto da curva por pontos", ["0009", "0010", "0012"].map((n) => proporcaoDaRevolucao(perfilNaca(n))).join() === "0.09,0.1,0.12");
  ok("perfil de 10 %: comprimento 1000 → 800 dá diâmetro 80", mudar(rev(), "comprimento", 800) === "800 × 80", mudar(rev(), "comprimento", 800));
  ok("perfil de 10 %: diâmetro 100 → 80 dá comprimento 800", mudar(rev(), "diametro", 80) === "800 × 80", mudar(rev(), "diametro", 80));
  ok("diâmetro livre: cada um por si", mudar(rev({ diametroLivre: true }), "comprimento", 800) === "800 × 100");
  ok("o diâmetro com fórmula não é mexido", mudar(rev(), "comprimento", 800, { diametro: "=D" }) === "800 × 100");
  ok("… e o painel diz por quê", /o diâmetro segue “D”/.test(textoProporcao(rev({ comprimento: 800 }), { equacao: (c) => (c === "diametro" ? "=D" : undefined) })));
  const f9 = rev({ perfil: perfilNaca("0009"), comprimento: 800, diametro: 100 });
  acompanharProporcao(f9, "comprimento", () => false);
  ok("trocar o perfil: comprimento fica, diâmetro vai para 9 %", f9.comprimento === 800 && f9.diametro === 72);
  ok("sem perfil: nada a acompanhar", mudar(rev({ perfil: undefined }), "comprimento", 800) === "800 × 100");

  const antigo: Documento = { ...documentoVazio(), features: [{ ...novaFeature("aeronave", 1), id: "g" } as Feature, rev({ comprimento: 800, diametro: 64 }, "0009")] };
  const aberto = validarDocumento(JSON.parse(JSON.stringify(antigo)));
  aplicarEquacoes(aberto);
  const fa = aberto.features[1] as FeatureFuselagem;
  ok("arquivo antigo 800 × 64 abre igual", JSON.stringify(aberto.features) === JSON.stringify(antigo.features) && fa.diametro === 64);
  ok("… o painel mostra 9 % e que está em 8 %", /= 9 % .*Agora está em 8 %/.test(textoProporcao(fa, { equacao: () => undefined })), textoProporcao(fa, { equacao: () => undefined }));
  ok("… e ao editar o comprimento volta à proporção", mudar(fa, "comprimento", 900) === "900 × 81");

  const comVar: Documento = { ...documentoVazio(), features: [rev()], variaveis: [{ nome: "L", expr: "1000" }], equacoes: { "fr.comprimento": "=L" } };
  aplicarEquacoes(comVar);
  const fv = comVar.features[0] as FeatureFuselagem;
  ok("variável sem mudança não mexe em nada", fv.diametro === 100);
  comVar.variaveis![0].expr = "800";
  aplicarEquacoes(comVar);
  ok("variável do comprimento 1000 → 800: diâmetro 80, fórmula mantida", fv.diametro === 80 && comVar.equacoes!["fr.comprimento"] === "=L");
  comVar.equacoes!["fr.diametro"] = "=L/20";
  comVar.variaveis![0].expr = "600";
  aplicarEquacoes(comVar);
  ok("as duas com fórmula: valem as fórmulas", fv.comprimento === 600 && fv.diametro === 30);

  const configurado = (g: Partial<FeatureFuselagem>, params: string[]) => {
    const d: Documento = { ...documentoVazio(), features: [rev(g)] };
    const b = novaConfiguracao(d, "B"), a = d.configuracoes![0].id;
    d.parametrosConfigurados = params;
    const f = d.features[0] as FeatureFuselagem;
    ativarConfiguracao(d, a);
    b.valores["fr.comprimento"] = 500;
    b.valores["fr.diametro"] = 70;
    ativarConfiguracao(d, b.id);
    return `${f.comprimento} × ${f.diametro}`;
  };
  ok("configuração só com o comprimento: diâmetro junto", configurado({}, ["fr.comprimento"]) === "500 × 50", configurado({}, ["fr.comprimento"]));
  ok("configuração com os dois: valem os dela", configurado({}, ["fr.comprimento", "fr.diametro"]) === "500 × 70");
  ok("configuração em arquivo antigo fora da proporção: diâmetro fica", configurado({ diametro: 64 }, ["fr.comprimento"]) === "500 × 64");
}

// ---------- excluir partes ----------
{
  const d: Documento = documentoVazio();
  d.features.push({ ...novaFeature("aeronave", 1), id: "g" } as Feature);
  acrescentarPartes(d, "g", partesDoModelo("convencional"));
  completarCarenagens(d, () => []);
  const acha = (nome: string) => d.features.find((f) => f.nome === nome)!;
  const [asa, fusel] = [acha("Asa"), acha("Fuselagem")];
  const cars = d.features.filter((f) => f.tipo === "carenagem"), daAsa = cars.find((c) => c.tipo === "carenagem" && c.asa === asa.id)!;
  const estrutura = { ...novaFeature("estrutura", 1), id: "est", aeronave: "g", partes: [asa, fusel].map((p) => ({ parte: p.id, itens: [], cortes: [], tubos: [], aberturas: [] })) } as Feature;
  const furo = { ...novaFeature("filete", 1), id: "fil", nome: "Filete1", arestas: [{ tipo: "aresta", ass: { geom: "linha", nome: [`${asa.id}:fuga1`, `${asa.id}:ponta`] } }] } as unknown as Feature;
  d.features.push(estrutura, furo);
  const nomes = (id: string) => saiComAParte(d.features, id).map((f) => f.nome).join();
  ok("com a asa saem a carenagem dela e o filete nas arestas dela; a estrutura fica", nomes(asa.id) === `${daAsa.nome},Filete1`, nomes(asa.id));
  ok("com a fuselagem saem todas as carenagens", saiComAParte(d.features, fusel.id).length === cars.length && cars.length >= 2);
  ok("carenagem sai sozinha", nomes(daAsa.id) === "");
  const texto = textoDaExclusao(d.features, asa.id);
  ok("o texto diz o que sai junto e a estrutura", texto.includes(`Junto com Asa saem: ${daAsa.nome}, Filete1.`) && /estrutura para impressão deixa/.test(texto) && !/última/.test(texto), texto);
  ok("texto da carenagem: não volta sozinha", /não a cria de novo/.test(textoDaExclusao(d.features, daAsa.id)));

  d.equacoes = { [`${asa.id}.pose.x`]: "=1+1" };
  const antesDe = JSON.stringify(d);
  const tirar = (doc: Documento, id: string) => {
    const antes = JSON.parse(JSON.stringify(doc.features));
    excluirDaAeronave(doc, new Set([id, ...saiComAParte(doc.features, id).map((f) => f.id)]));
    completarCarenagens(doc, () => antes); // o mesmo passo do ↶
  };
  tirar(d, asa.id);
  ok("excluir a asa: nenhum id dela no documento", !JSON.stringify(d).includes(asa.id) && d.features.some((f) => f.id === "est"));
  const volta = JSON.parse(antesDe) as Documento;
  tirar(volta, daAsa.id);
  ok("excluir a carenagem: não volta no mesmo passo nem na edição seguinte", (() => {
    const antes = JSON.parse(JSON.stringify(volta.features));
    (volta.features.find((f) => f.id === asa.id) as { pose: { x: number } }).pose.x += 1;
    completarCarenagens(volta, () => antes);
    return !volta.features.some((f) => f.tipo === "carenagem" && f.asa === asa.id) && volta.features.some((f) => f.tipo === "carenagem");
  })());
  ok("estrutura continua com as duas partes", (volta.features.find((f) => f.id === "est") as { partes?: unknown[] }).partes!.length === 2);
  for (const p of d.features.filter((f) => f.tipo === "asa")) tirar(d, p.id);
  const ultima = textoDaExclusao(d.features, fusel.id);
  ok("última parte: avisa que a Aeronave fica vazia e que a estrutura sai", /última parte/.test(ultima) && /sai: Estrutura1/.test(ultima), ultima);
  tirar(d, fusel.id);
  ok("depois da última parte fica só o grupo", d.features.map((f) => f.id).join() === "g", d.features.map((f) => f.nome).join());
}

console.log(`\n${total - falhas}/${total} ok`);
if (falhas) process.exit(1);
