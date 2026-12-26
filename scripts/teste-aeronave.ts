// Aeronave, fatia A1 (docs/funcional/aeronave.md §4.2 e §5, critérios 1 e 9): arquivo antigo com Asa ou Corpo
// aerodinâmico dá o mesmo sólido, com os mesmos nomes de face; posição (pose) na Asa; filete que continua no lugar
// ao mover a asa; grupo suprimido, apagado ou sumido; leitura e gravação dos campos novos.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { corpoPadrao, montarCorpo } from "../src/aerofolios/corpo";
import { idEstacao, montarAsa, usarPerfil } from "../src/aerofolios/asa";
import { avisoSemAeronave, estaSuprimida, partesDe } from "../src/aeronave/grupo";
import type { Pose } from "../src/aeronave/tipos";
import { perfilNaca } from "../src/aerofolios/perfil";
import { excluirRecursos, filhosDe } from "../src/dependencias";
import { verificar } from "../src/kernel/avaliar";
import { pecaAtual, regenerar } from "../src/kernel/regenerar";
import { documentoVazio, novaFeature, validarDocumento, type AssinaturaFace, type Feature, type FeatureAsa, type FeatureFilete, type ParamAsa } from "../src/model";

const require = createRequire(import.meta.url);
setOC(await (opencascade as any)({ locateFile: () => require.resolve("replicad-opencascadejs/wasm") }));

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function asa(geral: Partial<ParamAsa> = {}): FeatureAsa {
  const f = { ...(novaFeature("asa", 1) as FeatureAsa), id: "asa1", mesclar: false, ...geral };
  const base = f.estacoes[0];
  f.estacoes = [];
  for (const l of [{ corda: 200, posicao: 0 }, { corda: 160, posicao: 300, recuo: 10, altura: 15, torcao: -1 }, { corda: 120, posicao: 600, recuo: 20, altura: 40, torcao: -3 }]) {
    f.estacoes.push({ ...base, id: idEstacao(f.estacoes), ...l });
    usarPerfil(f, f.estacoes.length - 1, perfilNaca("2412"));
  }
  return f;
}
type R = ReturnType<typeof regenerar>;
const erros = (r: R) => r.erros.map((e) => e.mensagem).join(" | ");
const avisos = (r: R) => (r.avisos ?? []).map((e) => e.mensagem).join(" | ");
const faces = (r: R): AssinaturaFace[] => r.topologia?.faces ?? [];
const nomes = (r: R) => faces(r).map((a) => a.nome ?? "?").sort();
const caixa = () => pecaAtual()!.boundingBox.bounds.flat();
/** volume, caixa e nomes de face, para comparar com o que o app dava antes da A1 */
const retrato = (r: R) => ({
  v: +r.volume!.toFixed(3), c: caixa().map((x) => +x.toFixed(3)), n: nomes(r).length,
  h: createHash("sha256").update(nomes(r).join("\n")).digest("hex").slice(0, 12),
});
/** peça gravada antes da A1: sem nenhum campo novo */
const antiga = (features: Feature[]) => validarDocumento(copia({ ...documentoVazio(), features })).features;

const corpo = montarCorpo(corpoPadrao(perfilNaca("0012")));
corpo.forEach((f, i) => { const id = f.id, novo = `corpo${i}`; for (const g of corpo) Object.assign(g, JSON.parse(JSON.stringify(g).replaceAll(id, novo))); });
const casos: Record<string, Feature[]> = {
  asa: [asa()], arredondada: [asa({ ponta: "arredondada", incidencia: 2 })], suave: [asa({ transicao: "suave" })],
  deriva: [asa({ vertical: true, inteira: false })], corpo,
};
// gravados com o código de antes da A1 (`--gravar`); só mudam se a forma da Asa mudar de propósito
const RETRATOS: Record<string, unknown> = {
  asa: { v: 2617415.227, c: [-0.016, -8.508, -600, 200.017, 50.438, 600], n: 14, h: "d97992537efb" },
  arredondada: { v: 2628589.028, c: [-0.007, -10.459, -607.276, 199.909, 48.039, 607.276], n: 16, h: "26cd69288f24" },
  suave: { v: 2617693.449, c: [-0.016, -8.508, -600, 200.017, 50.438, 600], n: 8, h: "7ae9834b149e" },
  deriva: { v: 1308707.614, c: [-0.016, 0, -50.438, 200.017, 600, 8.508], n: 8, h: "6b1c651c9e4a" },
  corpo: { v: 49833.321, c: [-200, -12.003, -12.003, 0, 12.003, 12.003], n: 2, h: "724b40cbc6f7" },
};
for (const [k, fs] of Object.entries(casos)) {
  const r = regenerar(antiga(fs)), a = retrato(r);
  if (process.argv.includes("--gravar")) console.log(`  ${k}: ${JSON.stringify(a)},`);
  else verdade(`arquivo antigo, ${k}: mesmo volume, caixa e nomes de face`, !erros(r) && JSON.stringify(a) === JSON.stringify(RETRATOS[k]), JSON.stringify(a));
}

// ---------- pose ----------
{
  const pose = (p: Partial<Pose>): Pose => ({ x: 0, y: 0, z: 0, giro: 0, ...p });
  const meia = asa({ inteira: false });
  const r0 = regenerar([meia]), v0 = r0.volume!, n0 = nomes(r0).join();
  const area0 = faces(r0).find((f) => f.nome === "asa1:ponta")!.area;
  verdade("pose zerada = asa sem pose", JSON.stringify(retrato(regenerar([{ ...meia, pose: pose({}) }]))) === JSON.stringify(retrato(regenerar([meia]))));
  for (const giro of [0, 35, 90, -90]) {
    const p = pose({ x: 500, y: 30, z: -20, giro });
    const r = regenerar([{ ...meia, pose: p }]);
    const c = caixa(), t = (giro * Math.PI) / 180;
    verdade(`giro ${giro}: sem erro, sólido válido, volume igual`, !erros(r) && verificar(pecaAtual()!).valida && Math.abs(r.volume! / v0 - 1) < 1e-9, `${r.volume!.toFixed(3)} × ${v0.toFixed(3)}`);
    verdade(`giro ${giro}: mesmos nomes de face`, nomes(r).join() === n0);
    // caixa esperada: os contornos das três estações (tabela, sem o kernel) girados e deslocados
    const m = montarAsa(meia);
    const pts = m.secoes.flatMap((s) => [...s.extradorso, ...s.intradorso]).map(([x, y, z]) => [x + p.x, y * Math.cos(t) + z * Math.sin(t) + p.y, -y * Math.sin(t) + z * Math.cos(t) + p.z]);
    const esp = [0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k]))).concat([0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k]))));
    const pior = Math.max(...c.map((v, i) => Math.abs(v - esp[i])));
    verdade(`giro ${giro}: caixa esperada a < 0,1 mm`, pior < 0.1, `(pior ${pior.toFixed(3)} mm)`);
    const ponta = faces(r).find((f) => f.nome === "asa1:ponta")!;
    const [, ny, nz] = ponta.normal!;
    verdade(`giro ${giro}: a ponta aponta para onde deve`, Math.abs(ny - Math.sin(t)) < 1e-6 && Math.abs(nz - Math.cos(t)) < 1e-6 && Math.abs(ponta.area - area0) < 1e-6 * area0);
  }
  const g = regenerar([{ ...meia, pose: pose({ giro: 90 }) }]), a = retrato(g), b = retrato(regenerar([asa({ inteira: false, vertical: true })]));
  verdade("giro 90 = deriva da opção vertical", a.h === b.h && Math.abs(a.v - b.v) < 0.01 && a.c.every((v, i) => Math.abs(v - b.c[i]) < 0.01), JSON.stringify(a.c));
  const s0 = regenerar([asa({ transicao: "suave", ponta: "arredondada" })]).volume!;
  const s = regenerar([asa({ transicao: "suave", ponta: "arredondada", pose: pose({ x: 50, giro: 35 }) })]);
  verdade("suave e arredondada com pose: volume igual", !erros(s) && Math.abs(s.volume! / s0 - 1) < 1e-6 && nomes(s).every((n) => n.startsWith("asa1:")));
}

// ---------- critério 9: o filete acompanha a asa ----------
{
  const w = asa({ inteira: false });
  const topo = regenerar([w]).topologia!;
  const ass = structuredClone(topo.arestas.find((x) => x.nome?.includes("asa1:extradorso3") && x.nome.includes("asa1:ponta"))!);
  const fil = { ...(novaFeature("filete", 1) as FeatureFilete), id: "fil1", raio: 0.2, itens: [{ tipo: "aresta", ass }] } as FeatureFilete;
  const antes = regenerar(copia([w, fil])), v = antes.volume!, n = nomes(antes).join();
  verdade("filete na asa sem pose", !erros(antes) && !avisos(antes), erros(antes) + avisos(antes));
  const doFilete = (r: R) => (r.facesPorRecurso.fil1 ?? []).map((i) => faces(r)[i]);
  const f0 = doFilete(antes)[0];
  for (const p of [{ x: 300, y: 40, z: 25, giro: 0 }, { x: 700, y: 0, z: 0, giro: 90 }, { x: 0, y: 0, z: 0, giro: 35 }]) {
    const r = regenerar(copia([{ ...w, pose: p }, fil]));
    const t = (p.giro * Math.PI) / 180, [x, y, z] = f0.centro;
    const esp = [x + p.x, y * Math.cos(t) + z * Math.sin(t) + p.y, -y * Math.sin(t) + z * Math.cos(t) + p.z];
    const f = doFilete(r)[0];
    const d = f ? Math.hypot(...f.centro.map((c, i) => c - esp[i])) : Infinity;
    verdade(`filete depois da pose ${JSON.stringify(p)}`, !erros(r) && !avisos(r) && nomes(r).join() === n && Math.abs(r.volume! / v - 1) < 1e-6 && d < 0.05, `(centro a ${d.toFixed(4)} mm) ${erros(r)}${avisos(r)}`);
  }
}

// ---------- grupo ----------
{
  const g = { ...novaFeature("aeronave", 1), id: "aer1" } as Feature;
  const w = { ...asa({ aeronave: "aer1", papel: "asa" }) }, d = { ...asa({ inteira: false, aeronave: "aer1", papel: "deriva", pose: { x: 700, y: 60, z: 0, giro: 90 } }), id: "der1" };
  const fs: Feature[] = [g, w, d];
  const r = regenerar(copia(fs));
  verdade("grupo com duas partes: dois corpos, sem erro nem aviso", !erros(r) && !avisos(r) && r.corpos?.length === 2, `${erros(r)}${avisos(r)}`);
  verdade("partes e dependentes do grupo", partesDe("aer1", fs).length === 2 && filhosDe(fs, "aer1").length === 2);
  const sup = copia(fs);
  sup[0].suprimida = true;
  const rs = regenerar(sup);
  verdade("grupo suprimido: nenhuma parte no modelo", !erros(rs) && !avisos(rs) && !rs.malha && sup.every((f) => estaSuprimida(f, sup)));
  sup[1].suprimida = true;
  sup[0].suprimida = false;
  verdade("grupo reativado: a parte suprimida à mão continua suprimida", regenerar(sup).corpos?.length === 1);
  const doc = { ...documentoVazio(), features: copia(fs) };
  excluirRecursos(doc, new Set(["aer1"]));
  const ro = regenerar(doc.features);
  verdade("grupo sumido: aviso em cada parte, mesmo modelo", !erros(ro) && ro.avisos?.length === 2 && !!avisoSemAeronave(doc.features[0], doc.features) && Math.abs(ro.volume! / r.volume! - 1) < 1e-9, avisos(ro).slice(0, 90));

  // leitura e gravação
  const ricos = copia(fs) as any[];
  ricos[1].winglet = { forma: "vertical", altura: 80, inclinacao: 90, raio: 25, enflechamento: 20, cordaPonta: 60, torcao: 0, perfil: 1 };
  ricos[1].superficies = [{ id: 1, tipo: "aileron", de: 300, ate: 500, corda: 25, folga: 0.5, deflexao: 10, ladoOposto: "contrario" }];
  const gravado = { ...documentoVazio(), features: ricos }, lido = validarDocumento(copia(gravado));
  verdade("salvar e reabrir mantém o grupo e os campos novos", JSON.stringify(lido) === JSON.stringify(gravado));
  delete ricos[0].unir;
  delete ricos[0].carenagemAutomatica;
  ricos[2].pose = { x: 700, giro: null };
  const [a0, , a2] = validarDocumento(copia({ ...documentoVazio(), features: ricos })).features as any[];
  verdade("campos que faltam recebem o padrão", a0.unir === "aoExportar" && a0.carenagemAutomatica === true && JSON.stringify(a2.pose) === JSON.stringify({ x: 700, y: 0, z: 0, giro: 0 }));
  verdade("asa antiga continua sem campos novos", !["aeronave", "pose", "papel", "winglet", "superficies"].some((k) => k in antiga([asa()])[0]));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
if (falhas) process.exit(1);
