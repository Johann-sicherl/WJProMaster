// PROVISÓRIO (E5g, em andamento): mede quanto o amparo e o componente entram no caminho do tubo e do parafuso da junta da
// asa, no convencional de 1000 com 2 filetes. Fichas fictícias. Base para o teste definitivo; apagar quando ele existir.
// Rodar: pnpm exec tsx scripts/medir-amparo-junta.ts
import { formaDaAsa, formaDaFuselagem } from "../src/aeronave/estrutura/forma";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import * as regras from "../src/aeronave/estrutura/regras";
import { partesDoModelo } from "../src/aeronave/modelos";
import { planoDaFuselagemComJunta } from "../src/aeronave/estrutura/plano";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha } from "../src/aeronave/estrutura/malha";
import { planejarAmparos } from "../src/aeronave/estrutura/amparo/plano";
import { malhasDasBandejasEBercos } from "../src/aeronave/estrutura/amparo/bandejas";
import { receitaDa } from "../src/componentes/geradores/registro";
import { lugarDaPose } from "../src/componentes/lugar";
const ficha = (id: string, categoria: string, forma: string, m: any): any => ({ id, categoria, forma, fabricante: "T", modelo: "F", estado: "rascunho", revisao: 1, origem: "propria", fontes: [{ id: 1, especie: "medicao", titulo: "F", data: "2026-12-28", oficial: false }], p: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { v, f: 1, t: "medido" }])) });
const FI: any = {
 S: ficha("SERVO", "servo", "asa", { comprimento: 23, largura: 12, altura: 22, comprimentoComAbas: 32, abaEspessura: 2, abaAltura: 16, furosEntreX: 28, furosEntreZ: 0, furoDiametro: 2, eixoBorda: 6, alturaComEixo: 26, estriasDiametro: 4 }),
 B: ficha("BATERIA", "bateria", "caixa", { comprimento: 100, largura: 34, altura: 25, massa: 180, celulas: 3 }),
 E: ficha("ESC", "esc", "caixa", { comprimento: 50, largura: 25, altura: 10 }),
};
const P: any = partesDoModelo("convencional", { envergadura: 1000 }), fus = P[0], asa = P[1];
const e: any = { ...regras.estruturaNeutra(), paredes: 2, junta: regras.juntaPadrao() }, pf = e.filete * 2;
const F: any = formaDaFuselagem(fus);
const J = juntaDaAsa({ forma: formaDaAsa(asa) as any, pose: asa.pose, inteira: !!asa.inteira }, { forma: F, pose: fus.pose }, { ...e.junta, filete: e.filete, folga: e.folga, paredeAsa: pf, paredeFuselagem: pf });
const linha: any = regras.estruturaDaPartePadrao("fus"), pl = planoDaFuselagemComJunta(e, linha, F, J, fus.pose);
console.log("pose", fus.pose, asa.pose, JSON.stringify(pl.recebe), "evitar", pl.evitar, "cortes", pl.cortes, "de", F.de, F.ate, "vao", J.parafuso.vao, J.parafuso.vaoPedido, "folga", e.folga);
console.log("sec", F.pele.secaoEm(92), pl.itens.filter((i: any) => i.tipo === "caverna").map((i: any) => i.em));
const k = await abrirMalha();
let t = performance.now(); const inteira = malhaDaFuselagem(k, pl); console.log("inteira", performance.now() - t);
const R = pl.recebe!, cil = ([x, y]: any, r: number, a: number, b: number) => k.cilindro([x, y, a], [x, y, b], r);
const tubo = cil(R.tubo.eixo, R.tubo.furo / 2, -70, 70), par = cil(R.parafuso.eixo, R.parafuso.passagem, -70, 70);
for (const [f, x, y, z] of [["B",92,0,0],["B",92,5,0],["B",92,-15,0],["B",92,-30,0],["B",92,20,0],["E",92,5,0],["E",92,-15,0],["S",45,0,30],["S",60,0,30],["S",75,0,30],["S",130,0,30]] as any) {
  const r = receitaDa(FI[f]) as any, c: any = { componente: "c", lado: "original", nome: "c", ficha: FI[f], apoio: r.apoio, lugar: lugarDaPose({ x, y, z, rx: 0, ry: 0, rz: 0 } as any) };
  t = performance.now(); const p = planejarAmparos(e, linha, pl, [c]); const t1 = performance.now(); const m = malhasDasBandejasEBercos(k, pl, p), t2 = performance.now();
  for (const w of m.malhas) { const b = w.corpo.boundingBox(), a = p.amparos[0]; console.log(f, x, y, z, "tubo corpo/vazio", k.interferencia(w.corpo, tubo).toFixed(0), k.interferencia(w.vazio, tubo).toFixed(0), "paraf", k.interferencia(w.corpo, par).toFixed(0), k.interferencia(w.vazio, par).toFixed(0), "liga", a.ligacoes.map((l: any) => l.ligar + (l.id ?? "")).join(), "baseY", (a.base.centro[1] - 20).toFixed(1), "bb", b.min.map((v: number) => v.toFixed(0)).join(), b.max.map((v: number) => v.toFixed(0)).join(), "ms", (t1 - t).toFixed(0), (t2 - t1).toFixed(0)); }
  for (const q of [...p.falhas, ...m.falhas]) console.log(f, x, y, z, q.motivo);
}
