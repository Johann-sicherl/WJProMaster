// Custo da booleana de sólidos por placa (kernel), para saber onde o tempo cresce.
import { partesDoModelo, type ParteAsa } from "../../src/aeronave/modelos";
import type { ParamAsa } from "../../src/model";
import { asaInterna, booleana, placa, resumo, tempo } from "./comum";
const p = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as ParamAsa;
const oco = asaInterna(p, 0.9), n = Number(process.argv[2] ?? 1), g = Number(process.argv[3] ?? 0);
const pl = Array.from({ length: n }, (_, i) => placa(100, ((i + 1) * 500) / (n + 1), 700, 0.9, g));
const [r, t] = tempo(() => booleana("Common", [oco], pl));
resumo(`interna ∩ ${n} placa(s) a ${g}°`, r, t);
const [c, tc] = tempo(() => booleana("Cut", [oco], pl));
resumo(`interna − ${n} placa(s) a ${g}°`, c, tc);
