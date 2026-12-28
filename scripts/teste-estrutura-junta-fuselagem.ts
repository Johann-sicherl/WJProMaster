// Fuselagem inteira com a junta desmontável da asa (docs/funcional/estrutura-aeronave.md §10.10), no STL relido. Parcial:
// sem cortes, sem volume por conta independente e sem trincas (E5d-2 em andamento).
import { malhaDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa, formaDaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import { abrirMalha, conferir, lerStl, paraStl } from "../src/aeronave/estrutura/malha";
import { planejarParte, planoComJunta, planoDaFuselagemComJunta } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { asaPrincipal, partesDoModelo } from "../src/aeronave/modelos";
let falhas = 0;
const verdade = (n: string, v: boolean) => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${n}`); };
const k = await abrirMalha(), G: any = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
for (const t of ["convencional", "caudaT"] as const) {
  const ps: any[] = partesDoModelo(t, { envergadura: 1000 }), a: any = asaPrincipal(ps as any), f = ps.find((p) => p.tipo === "fuselagem");
  const fa = formaDaAsa(a), ff = formaDaFuselagem(f);
  const j = juntaDaAsa({ forma: fa, pose: a.pose, inteira: true }, { forma: ff, pose: f.pose }, { tubo: tuboPadrao(1, 8), filete: 0.45, folga: 0.2, paredeAsa: 0.45, paredeFuselagem: 0.45 });
  const p0 = planejarParte(G, estruturaDaPartePadrao("f"), ff), p = planoDaFuselagemComJunta(p0, j, f.pose);
  const ma = malhaDaAsa(k, planoComJunta(planejarParte(G, estruturaDaPartePadrao("a"), fa), j));
  const m0 = malhaDaFuselagem(k, p0), m = malhaDaFuselagem(k, p);
  const ver = (n: string, x: any) => { const c = conferir(lerStl(paraStl(x)), { eixo: 0 }); verdade(`${t}, ${n} junta: fechada e de um pedaço`, c.abertas === 0 && c.pedacos === 1); console.log("    ", "abertas", c.abertas, "pedaços", c.pedacos, "vol", c.volume.toFixed(1), "balanço", c.balanco.toFixed(1)); };
  ver("sem", m0); ver("com", m);
  const O = fa.naPeca([0, 0, 0]), X = fa.naPeca([1, 0, 0]), Y = fa.naPeca([0, 1, 0]), Z = fa.naPeca([0, 0, 1]);
  const d = (v: any) => v.map((q: number, i: number) => q - O[i]);
  const det = [d(X), d(Y), d(Z)], tr = O.map((v: number, i: number) => v + (a.pose as any)["xyz"[i]] - (f.pose as any)["xyz"[i]]);
  const posta = ma.transform([...det[0], 0, ...det[1], 0, ...det[2], 0, ...tr, 1] as any);
  verdade(`${t}: interferência zero com a meia asa montada`, k.interferencia(posta, m) === 0);
  verdade(`${t}: a asa empurrada 1 mm para dentro interfere`, k.interferencia(posta.translate([0, 0, -1]), m) > 1);
}
if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1); }
