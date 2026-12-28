// Aeronave, fatia A7b: carenagem automática do grupo (src/aeronave/juncoes.ts), sem kernel. O teste leve de encosto é
// comparado com o motor da carenagem numa grade de posições; depois, as regras de criar, suprimir e não mexer.
import { idEstacao, usarPerfil } from "../src/aerofolios/asa";
import { perfilNaca } from "../src/aerofolios/perfil";
import { calcularCarenagem, encosta, ForaDaFuselagem, leitorRegrado, poseDaAsa } from "../src/aeronave/carenagem";
import { excluirDaAeronave } from "../src/aeronave/edicao";
import { carenagensQueFaltam, inserirCarenagens } from "../src/aeronave/juncoes";
import type { FeatureCarenagem, FeatureFuselagem } from "../src/aeronave/tipos";
import { excluirRecursos, filhosDe } from "../src/dependencias";
import { documentoVazio, novaFeature, validarDocumento, type Feature, type FeatureAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const pose = (x = 0, y = 0, z = 0, giro = 0) => ({ x, y, z, giro });
const grupo = { ...novaFeature("aeronave", 1), id: "aer1" } as Feature;
const fus = (g: Partial<FeatureFuselagem> = {}): FeatureFuselagem => ({
  ...(novaFeature("fuselagem", 1) as FeatureFuselagem), id: "fus1", aeronave: "aer1",
  secoes: [[0, 0, 0, 0], [60, 70, 60, 0], [200, 120, 100, 0], [450, 120, 100, 0], [650, 80, 60, 15], [800, 50, 36, 20], [900, 30, 16, 24]]
    .map(([x, altura, largura, centroY], i) => ({ id: i + 1, x, altura, largura, centroY, canto: 0 })), ...g,
});
function asa(g: Partial<FeatureAsa> = {}, linhas = [{ corda: 150, posicao: 0 }, { corda: 100, posicao: 300, recuo: 30 }], naca = "2412"): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", mesclar: false, aeronave: "aer1", pose: pose(230), ...g }, base = f.estacoes[0];
  f.estacoes = [];
  for (const l of linhas) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca(naca));
  }
  return f;
}
const cauda = (g: Partial<FeatureAsa> = {}) => asa({ id: "der1", nome: "Deriva", papel: "deriva", inteira: false, pose: pose(780, 20, 0, 90), ...g }, [{ corda: 90, posicao: 0 }, { corda: 60, posicao: 120, recuo: 30 }], "0010");
const boom = (espelhar: boolean) => fus({ espelhar, pose: pose(230, 0, 150), secoes: [[-40, 20], [0, 44], [250, 44], [500, 20]].map(([x, d], i) => ({ id: i + 1, x, altura: d, largura: d, centroY: 0, canto: 0 })) });

// ---------- encosta: igual ao motor ----------
{
  const motor = (a: FeatureAsa, f: FeatureFuselagem) => {
    try { calcularCarenagem({ raio: 0, cauda: 0, automatica: true }, leitorRegrado(a), poseDaAsa(a), f); return "sim"; }
    catch (e) { return e instanceof ForaDaFuselagem ? "não" : (e as Error).message; }
  };
  const casos: [string, FeatureAsa][] = [];
  for (const y of [-70, -55, -30, 0, 30, 45, 55, 58, 90]) casos.push([`y ${y}`, asa({ pose: pose(230, y) })]);
  for (const x of [-300, -40, 5, 60, 500, 740, 800, 1000]) casos.push([`x ${x}`, asa({ pose: pose(x, 0) })]);
  for (const z of [0, 20, 40, 49, 60, 90]) casos.push([`meia asa z ${z}`, asa({ pose: pose(230, 0, z), inteira: false })]);
  for (const y of [-10, 20, 38, 60]) casos.push([`deriva y ${y}`, cauda({ pose: pose(780, y, 0, 90) })]);
  casos.push(["estabilizador no T", cauda({ inteira: true, pose: pose(800, 140) })], ["asa dentro da fuselagem", asa({}, [{ corda: 60, posicao: 0 }, { corda: 60, posicao: 20 }])]);
  let ms = 0, pior = 0, iguais = 0;
  const difere: string[] = [];
  for (const [nome, a] of casos) {
    const t = performance.now(), e = encosta(a, fus()), d = performance.now() - t, m = motor(a, fus());
    ms += d; pior = Math.max(pior, d);
    if (e === (m === "sim")) iguais++;
    else difere.push(`${nome}: leve ${e}, motor ${m}`);
  }
  verdade("teste leve igual ao motor na grade de posições", !difere.length, `${iguais} de ${casos.length} ${difere.join(" | ")}`);
  verdade("teste leve é rápido", ms / casos.length < 60, `média ${(ms / casos.length).toFixed(1)} ms, pior ${pior.toFixed(1)} ms`);
  const meia = (z: number) => asa({ inteira: false, pose: pose(230, 0, z) }, [{ corda: 150, posicao: 0 }, { corda: 100, posicao: 100 }]);
  verdade("cópia da fuselagem espelhada conta", encosta(meia(-150), boom(true)) && !encosta(meia(-150), boom(false)));
  verdade("cópia da asa espelhada conta", encosta({ ...meia(-150), espelhar: true }, boom(false)));
}

// ---------- criar ----------
const aviao = (): Feature[] => [grupo, asa(), cauda(), fus()];
const com = (fs: Feature[], id: string, g: object) => fs.map((f) => (f.id === id ? ({ ...f, ...g } as Feature) : f));
const pares = (fs: Feature[]) => carenagensQueFaltam(fs).map((c) => `${c.carenagem.asa}+${c.carenagem.fuselagem}<${c.depoisDe}`).join();
{
  const fs = aviao(), antes = JSON.stringify(fs), um = carenagensQueFaltam(fs);
  verdade("asa e deriva: duas, depois da fuselagem", pares(fs) === "asa1+fus1<fus1,der1+fus1<fus1", pares(fs));
  verdade("determinística e sem mexer na entrada", JSON.stringify(um) === JSON.stringify(carenagensQueFaltam(copia(fs))) && JSON.stringify(fs) === antes);
  verdade("fuselagem primeiro: cada uma depois da sua asa", pares([grupo, fus(), asa(), cauda()]) === "asa1+fus1<asa1,der1+fus1<der1");
  const doc = { ...documentoVazio(), features: fs }, novas = inserirCarenagens(doc);
  verdade("inserir: nomes, grupo e automática", novas.map((c) => c.nome).join() === "Carenagem1,Carenagem2" && novas.every((c) => c.automatica && c.aeronave === "aer1") && doc.features.length === 6);
  verdade("não duplica", !inserirCarenagens(doc).length && doc.features.length === 6);
  verdade("desfazer: o documento de antes volta igual e refazer dá o mesmo", (() => { const d = JSON.parse(antes) as Feature[], q = { features: d }; inserirCarenagens(q); return JSON.stringify(q.features) === JSON.stringify(doc.features); })());
  verdade("manual ou suprimida conta como existente", pares([...aviao(), { ...novas[0], id: "m", automatica: false, raio: 5 }, { ...novas[1], id: "s", suprimida: true }]) === "");
  const barra = { ...documentoVazio(), features: [grupo, fus(), asa(), cauda()], retrocesso: 3 };
  verdade("barra de retrocesso: só o que está antes dela, e ela anda junto", inserirCarenagens(barra).length === 1 && barra.retrocesso === 4 && barra.features[3].tipo === "carenagem" && barra.features[4].id === "der1");
  const trocada = [...aviao(), { ...novas[0], asa: "der1" } as FeatureCarenagem];
  verdade("id sem repetir quando a carenagem trocou de asa", carenagensQueFaltam(trocada).every((c) => !trocada.some((f) => f.id === c.carenagem.id)) && pares(trocada) === "asa1+fus1<fus1");
  // asa que se afasta
  const longe = com(doc.features, "asa1", { pose: pose(230, 300) });
  verdade("asa que se afasta: a carenagem fica, sem criar outra", pares(longe) === "" && longe.filter((f) => f.tipo === "carenagem").length === 2);
  // excluir de verdade: o par fica anotado no grupo
  const c0 = novas[0].id, tudo = doc.features;
  const sem = (fs: Feature[], ...ids: string[]) => { const d = { ...documentoVazio(), features: copia(fs) }; excluirDaAeronave(d, new Set(ids)); return d; };
  const anotado = (d: { features: Feature[] }) => (d.features[0] as { semCarenagem?: string[] }).semCarenagem?.join() ?? "";
  const s1 = sem(tudo, c0);
  verdade("excluir com a automática ligada: sai de verdade e não volta", s1.features.length === 5 && anotado(s1) === "asa1+fus1" && !inserirCarenagens(s1).length);
  verdade("o grupo não vira dependente da asa", !filhosDe(s1.features, "asa1").some((f) => f.tipo === "aeronave"));
  verdade("reabrir mantém a anotação", !inserirCarenagens(validarDocumento(copia(s1))).length);
  verdade("esquecer a anotação: volta a criar", (() => { const d = copia(s1); delete (d.features[0] as { semCarenagem?: string[] }).semCarenagem; return inserirCarenagens(d).length === 1; })());
  verdade("junto com a asa, com o grupo desligado ou com outra do par: nada a anotar", anotado(sem(tudo, c0, "asa1")) === "" && anotado(sem(com(tudo, "aer1", { carenagemAutomatica: false }), c0)) === "" && anotado(sem([...tudo, { ...novas[0], id: "x" }], c0)) === "");
  verdade("a asa sai depois: a anotação dela some", anotado(sem(s1.features, "asa1")) === "");
  // grupo desligado
  const desl = { ...documentoVazio(), features: com(tudo, "aer1", { carenagemAutomatica: false }) };
  verdade("grupo desligado: não cria nem apaga", !inserirCarenagens(desl).length && desl.features.length === 6 && pares(com(aviao(), "aer1", { carenagemAutomatica: false })) === "");
  excluirRecursos(desl, new Set([c0]));
  verdade("… e a excluída não volta", !inserirCarenagens(desl).length && desl.features.length === 5);
}
// ---------- não criar ----------
for (const [nome, fs] of [
  ["asa suprimida", com([grupo, asa(), fus()], "asa1", { suprimida: true })], ["fuselagem suprimida", com(aviao(), "fus1", { suprimida: true })],
  ["grupo suprimido", com(aviao(), "aer1", { suprimida: true })], ["sem o grupo", aviao().slice(1)], ["asa solta", com([grupo, asa(), fus()], "asa1", { aeronave: undefined })],
  ["outro grupo", com([grupo, { ...grupo, id: "aer2" }, asa(), fus()], "asa1", { aeronave: "aer2" })], ["extrusão", com(aviao(), "fus1", { modo: "extrusao" })],
  ["asa suave de três estações", [grupo, fus(), asa({ transicao: "suave" }, [{ corda: 150, posicao: 0 }, { corda: 130, posicao: 150 }, { corda: 100, posicao: 300 }])]],
  ["asa por curvas", com([grupo, asa(), fus()], "asa1", { guiada: true, curvaAtaque: { tipo: "esboco", id: "e1" } })],
  ["estabilizador no T", [grupo, fus(), cauda({ inteira: true, pose: pose(800, 140) })]], ["asa com erro", com([grupo, asa(), fus()], "asa1", { estacoes: [] })],
] as [string, Feature[]][]) verdade(`não cria: ${nome}`, pares(fs) === "", pares(fs));
verdade("guiada sem curva escolhida vale a tabela", pares(com([grupo, asa(), fus()], "asa1", { guiada: true })) !== "");
{
  const antigo = { ...documentoVazio(), features: aviao() };
  verdade("abrir não insere nada", validarDocumento(copia(antigo)).features.length === 4);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nJunções automáticas: tudo certo");
process.exit(falhas ? 1 : 0);
