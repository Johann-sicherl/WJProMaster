// Balanço de cada peça de móvel, em pé e na posição de impressão (§10.13). Asas inventadas. Só mede: não é teste.
import { formaDaAsa, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir, paraMalha } from "../src/aeronave/estrutura/malha";
import { deitada, partesDaMovel } from "../src/aeronave/estrutura/partes";
import { planejarParte } from "../src/aeronave/estrutura/plano";
import { espacoUtil, estruturaDaPartePadrao, impressora } from "../src/aeronave/estrutura/regras";
import { partesDoModelo } from "../src/aeronave/modelos";
const A = partesDoModelo("convencional", { envergadura: 1000 })[1] as any;
const asa = (l: number[][], s: any[], o = {}) => ({ ...A, inteira: false, ...o, superficies: s, estacoes: l.map(([posicao, corda, recuo, altura = 0, torcao = 0], i) => ({ ...A.estacoes[0], id: i + 1, posicao, corda, recuo, altura, torcao })) });
const al = (id: number, de: number, ate: number, o = {}) => ({ id, tipo: "aileron", de, ate, corda: 25, folga: 0.5, deflexao: 0, ladoOposto: "contrario", ...o });
const C: [string, any][] = [
 ["reta 100-560", asa([[0,220,0],[600,220,0]],[al(1,100,560)])],
 ["paralela 150-600", asa([[0,200,0],[600,200,200]],[al(1,150,600)])],
 ["flecha curta", asa([[0,220,0],[400,150,180]],[al(1,120,300)])],
 ["afilada ponta", asa([[0,240,0],[500,160,100]],[al(1,200,500)],{ponta:"arredondada"})],
 ["3 estações, duas", asa([[0,240,0],[300,200,30,5],[560,150,90,25,-2]],[al(1,60,250,{tipo:"flap"}),al(2,320,520)])],
 ["encostadas", asa([[0,220,0],[400,150,180]],[al(1,100,230),al(2,230,400)])],
 ["raiz", asa([[0,200,0],[400,200,0]],[al(1,0,300)])],
 ["raiz flecha", asa([[0,200,0],[400,160,160]],[al(1,0,300)])],
 ["diedro forte", asa([[0,220,0],[200,180,40,30],[400,130,110,100,-3]],[al(1,230,360)])],
];
const k = await abrirMalha(), geral: any = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 2, folga: 0.15 }, e = espacoUtil(impressora("bbl-p1s"));
console.log("espaço", JSON.stringify(e));
for (const [n, a] of C) { const p = planejarParte(geral, { ...estruturaDaPartePadrao("a"), tubos: [] }, formaDaAsa(a));
 for (const s of (p.forma as FormaAsa).moveis!) { const t = performance.now(), r = partesDaMovel(k, p, s, e), ms = performance.now() - t;
  console.log(n, s.nome, `${ms.toFixed(0)} ms`, r.avisos.join()); r.partes.forEach((c, i) => { if (!c.corpo) return console.log("  ERRO", c.erro); const m = paraMalha(c.corpo), q = r.impressao[i], f = (x: any) => { const y = conferir(x, { eixo: 2 }); return `${(100 * y.balanco / y.area).toFixed(2)}% h${(y.max[2] - y.min[2]).toFixed(1)}`; };
   console.log(`  ${i + 1}/${r.partes.length} em pé ${f(m)} → ${q.deitar ? "girada " + f(deitada(m, q.deitar)) + ` ${(Math.acos(q.deitar.r[2][2]) * 57.2958).toFixed(1)}°` : "igual"}; altura ${q.altura.toFixed(1)} mesa ${q.mesa.map((v) => v.toFixed(0))} giro ${q.giro}`); }); } }
