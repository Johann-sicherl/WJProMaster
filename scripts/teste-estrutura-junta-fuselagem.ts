// Fuselagem com a junta desmontável da asa (docs/funcional/estrutura-aeronave.md §10.10), no STL relido: inteira e em
// partes, com a meia asa montada dos dois lados. `--caso=texto` roda só os casos com o texto no nome.
// Sem junta: as malhas são as mesmas de antes da E5d-2 (código de 048584f), pelo resumo guardado aqui (`--gravar` mostra o de agora).
import { formaDaFuselagem } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { abrirMalha, conferir } from "../src/aeronave/estrutura/malha";
import { partesDaFuselagem } from "../src/aeronave/estrutura/partes";
import { planejarParte, type GeralEstrutura } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao } from "../src/aeronave/estrutura/regras";
import { partesDoModelo, type PontoDePartida } from "../src/aeronave/modelos";
import type { FeatureFuselagem } from "../src/aeronave/tipos";

let falhas = 0;
const verdade = (n: string, v: boolean, extra = "") => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${n}${extra ? ` (${extra})` : ""}`); };
const k = await abrirMalha(), GERAL: GeralEstrutura = { tipoEstrutura: "casca", impressora: "bbl-p1s", filete: 0.45, paredes: 1, folga: 0.2 };
const fus = (t: PontoDePartida, envergadura = 1000) => partesDoModelo(t, { envergadura }).find((x) => x.tipo === "fuselagem" && !x.espelhar) as FeatureFuselagem;

// ---------- sem junta, nada muda ----------
{
  // triângulos, volume, área e caixa da fuselagem inteira e de cada parte cortada
  const ANTES: Record<string, number[][]> = {
    "convencional 1000": [[83712,103335.279,458670.133,-200,-59.999,-49.999,636.07,59.999,49.999],[28618,35173.371,128254.392,-200,-56.353,-46.961,21.017,56.353,46.961],[23960,46180.433,171798.904,9.017,-59.999,-49.999,230.035,59.999,49.999],[26360,30497.891,121453.167,218.035,-51.934,-43.279,439.052,51.934,43.279],[21630,11970.791,53188.128,427.052,-28.397,-23.664,636.07,28.397,23.664]],
    "cauda em T 1000, dois filetes": [[83852,199337.093,441563.011,-200,-59.999,-49.999,612.05,59.999,49.999],[27692,59952.774,123456.287,-200,-56.353,-46.96,15.012,56.353,46.96],[25720,80551.088,166333.366,3.013,-59.999,-49.999,218.025,59.999,49.999],[24618,54908.648,117246.638,206.025,-51.935,-43.279,421.038,51.935,43.279],[25118,23164.819,51444.345,409.038,-28.396,-23.664,612.05,28.396,23.664]],
    "convencional 600": [[51208,36687.886,162767.205,-120,-35.999,-29.999,381.64,35.999,29.999],[23056,19075.237,67074.885,-120,-35.925,-29.938,59.213,35.925,29.938],[21570,19003.449,73005.321,47.213,-35.999,-29.999,226.427,35.999,29.999],[15020,6585.244,29239.67,214.427,-22.213,-18.511,381.64,22.213,18.511]],
  };
  const casos: [string, FeatureFuselagem, Partial<GeralEstrutura>][] = [
    ["convencional 1000", fus("convencional"), {}],
    ["cauda em T 1000, dois filetes", fus("caudaT"), { paredes: 2 }],
    ["convencional 600", fus("convencional", 600), {}],
  ];
  for (const [nome, f, g0] of casos) k.escopo((g) => {
    const p = planejarParte({ ...GERAL, ...g0 }, estruturaDaPartePadrao("f"), formaDaFuselagem(f)), corpo = g(malhaDaFuselagem(k, p));
    const linha = (m: Parameters<typeof conferir>[0]) => { const c = conferir(m, { eixo: 0 }); return [c.triangulos, c.volume, c.area, ...c.min, ...c.max].map((v) => Number(v.toFixed(3))); };
    const agora = [linha(corpo), ...partesDaFuselagem(k, p, corpo).map((x) => linha(g(x.corpo!)))];
    if (process.argv.includes("--gravar")) console.log(`    ${JSON.stringify(nome)}: ${JSON.stringify(agora)},`);
    else verdade(`sem junta, igual a antes: ${nome}`, JSON.stringify(agora) === JSON.stringify(ANTES[nome]), `${agora.length} malhas, ${agora[0][0]} triângulos`);
  });
}
