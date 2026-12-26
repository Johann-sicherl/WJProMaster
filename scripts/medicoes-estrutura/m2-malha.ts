// Medição 2 por malha: as mesmas nervuras do m2-nervuras.ts com o Manifold.
import { partesDoModelo, type ParteAsa } from "../../src/aeronave/modelos";
import type { ParamAsa } from "../../src/model";
import { volumeFino } from "../../src/kernel/avaliar";
import { agora, asaExterna, asaInterna, tempo } from "./comum";
import { deSolido, Manifold, mostrar, placaM, tuboM, type M } from "./malha";
const p = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as ParamAsa;
const L = 500, T = 0.9, E = 0.9;
const cruz = (passo: number) => [45, -45].flatMap((g) => Array.from({ length: Math.ceil((L + 200) / passo) }, (_, i) => placaM(100, -100 + passo / 2 + i * passo, 700, E, g)));
const retas = Array.from({ length: 7 }, (_, i) => placaM(100, (i + 1) * 62.5, 400, E, 0));
const kExt = asaExterna(p), kInt = asaInterna(p, T), kMiolo = asaInterna(p, T + 5, { vaoFuga: 1 });
let t0 = agora();
const [[ext, a], [oco, b], [miolo]] = [tempo(() => deSolido(kExt)), tempo(() => deSolido(kInt)), tempo(() => deSolido(kMiolo))];
mostrar("malhas prontas (kernel → Manifold)", ext, t0, `externa ${a.toFixed(0)} ms, interna ${b.toFixed(0)} ms; volume kernel ${(volumeFino(kExt) / 1000).toFixed(2)}`);
const faz = (nome: string, f: () => M) => { const t = agora(); const r = f(); mostrar(nome, r, t); return r; };
const casca = faz("casca", () => ext.subtract(oco));
const u = (l: M[]) => Manifold.union(l);
faz("A retas: casca + (interna ∩ placas)", () => casca.add(asaCom(retas)));
function asaCom(pl: M[]) { return oco.intersect(u(pl)); }
faz("B retas: externa − (interna − placas)", () => ext.subtract(oco.subtract(u(retas))));
const pl = cruz(100);
console.log(pl.length, "placas cruzadas");
faz("B cruzadas", () => ext.subtract(oco.subtract(u(pl))));
const luva = tuboM(5, [56, 5.2, 0], -2, L + 4), furo = tuboM(4.1, [56, 5.2, 0], -4, L + 6);
faz("B cruzadas + luva e furo Ø8,2", () => ext.subtract(oco.subtract(u([...pl, luva]))).subtract(furo));
faz("B cruzadas, miolo vazado, luva e furo", () => ext.subtract(oco.subtract(u(pl)).add(miolo).subtract(luva)).subtract(furo));
