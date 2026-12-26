// Medição 2, caminho C (kernel sem a booleana cara): células = interna − placas; entram como cavidades do sólido de fora.
import { makeCylinder, type Shape3D } from "replicad";
import { partesDoModelo, type ParteAsa } from "../../src/aeronave/modelos";
import type { ParamAsa } from "../../src/model";
import { listarSolidos } from "../../src/kernel/topologia";
import { asaExterna, asaInterna, booleana, comCavidades, memoria, placa, resumo, s1, tempo } from "./comum";
const caso = process.argv[2] ?? "retas", passo = Number(process.argv[3] ?? 100);
const p = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as ParamAsa;
const L = 500, T = 0.9, E = 0.9;
const ext = asaExterna(p), oco = asaInterna(p, T, { sobraRaiz: 0, sobraPonta: 0 });
// raiz e ponta fechadas por uma parede: a interna é cortada antes da raiz e antes da ponta
const pontas = [placa(100, 0, 700, 2 * E, 0), placa(100, L, 700, 2 * E, 0)];
const retas = Array.from({ length: Math.round(L / 62.5) - 1 }, (_, i) => placa(100, (i + 1) * 62.5, 400, E, 0));
const cruz = [45, -45].flatMap((g) => Array.from({ length: Math.ceil((L + 200) / passo) }, (_, i) => placa(100, -100 + passo / 2 + i * passo, 700, E, g)));
const pl = [...pontas, ...(caso === "retas" ? retas : cruz)];
const eixo = (r: number, a = -2, b = L + 4) => makeCylinder(r, b - a, [56, 5.2, a], [0, 0, 1]) as Shape3D;
const tubo = caso === "tubo";
const [cel, tc] = tempo(() => listarSolidos(booleana("Cut", [oco], tubo ? [...pl, eixo(5)] : pl)));
let [r, t] = tempo(() => comCavidades(ext, cel));
resumo(`C cavidades, ${caso}`, r, tc + t, `${pl.length} placas, ${cel.length} células em ${s1(tc)}, montagem ${s1(t)}, ${memoria()} MB`);
if (tubo) { const [f, tf] = tempo(() => booleana("Cut", [r], [eixo(4.1)])); resumo("C com furo do tubo", f, tc + t + tf, `furo ${s1(tf)}`); }
