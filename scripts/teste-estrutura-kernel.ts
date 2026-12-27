// Estrutura gerada na reconstrução (docs/funcional/estrutura-aeronave.md §10.9): `cliente.ts` e `worker.ts` de verdade no
// mesmo processo, com um Worker de mentira que só copia as mensagens (e transfere os buffers) como o navegador faz.
// Rodar: pnpm exec tsx scripts/teste-estrutura-kernel.ts
import { existsSync } from "node:fs";
import * as modulo from "node:module";
import { join } from "node:path";
import { estruturaNeutra } from "../src/aeronave/estrutura/regras";
import { partesDoModelo } from "../src/aeronave/modelos";
import type { ResultadoRegeneracao } from "../src/kernel/regenerar";
import type { Feature, FeatureAsa } from "../src/model";

let falhas = 0;
function verdade(nome: string, v: boolean, extra: unknown = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${v ? "" : ` ${JSON.stringify(extra)}`}`);
}
/* eslint-disable @typescript-eslint/no-explicit-any */
// `x.wasm?url` do Vite: o caminho do arquivo
const require = modulo.createRequire(import.meta.url);
(modulo as any).registerHooks({
  resolve(e: string, c: unknown, proximo: (e: string, c: unknown) => unknown) {
    if (!e.endsWith("?url")) return proximo(e, c);
    const nome = e.slice(0, -4), direto = join(process.cwd(), "node_modules", nome);
    return { url: `data:text/javascript,export default ${encodeURIComponent(JSON.stringify(existsSync(direto) ? direto : require.resolve(nome)))}`, format: "module", shortCircuit: true };
  },
});
const mandadas: any[] = [];
let naInterface: { onmessage?: (e: unknown) => void };
const noWorker: any = { __proto__: globalThis, addEventListener() {}, postMessage: (m: unknown, transfer: ArrayBuffer[] = []) => { const data = structuredClone(m, { transfer }); setImmediate(() => naInterface.onmessage?.({ data })); } };
(globalThis as any).self = noWorker;
(globalThis as any).Worker = class { constructor() { naInterface = this as any; } postMessage(m: unknown) { mandadas.push(m); const data = structuredClone(m); setImmediate(() => noWorker.onmessage({ data })); } };
const { EstruturasGuardadas } = await import("../src/kernel/estrutura");
const { ClienteKernel } = await import("../src/kernel/cliente");
let chegou: (r: ResultadoRegeneracao) => void = () => {};
const cliente = new ClienteKernel((r) => chegou(r));
await import("../src/kernel/worker");
await cliente.pronto;

const base = { suprimida: false, aeronave: "g" };
const asa = { ...partesDoModelo("convencional", { envergadura: 600 }).find((p) => p.tipo === "asa")!, ...base, id: "asa", nome: "Asa" } as unknown as FeatureAsa;
const grupo = { id: "g", tipo: "aeronave", nome: "Aeronave", suprimida: false, carenagemAutomatica: false, unir: "aoExportar" };
const lista = [grupo, asa, { ...estruturaNeutra(), ...base, id: "e", nome: "Estrutura", tipo: "estrutura" }] as Feature[];
const reconstruir = (l = lista) => new Promise<ResultadoRegeneracao>((ok) => { chegou = ok; cliente.regenerar(l); });
const trocar = (id: string, o: object) => lista.map((f) => (f.id === id ? { ...f, ...o } as Feature : f));
const avisos = (r: ResultadoRegeneracao) => (r.avisos ?? []).filter((a) => a.id === "e").map((a) => a.mensagem);
const daEstrutura = (r: ResultadoRegeneracao) => (r.corpos ?? []).filter((c) => c.malha?.id === "e");
const erroDe = async (p: Promise<unknown>) => { try { await p; return ""; } catch (x) { return (x as Error).message; } };

const antes = await reconstruir(), massaAntes = await cliente.massa();
verdade("antes de gerar: só o sólido, e o aviso no recurso", !!antes.topologia && antes.estruturas?.e.estado === "naoGerada" && !daEstrutura(antes).length && avisos(antes)[0] === "Estrutura ainda não gerada.", avisos(antes));

// Cancelar que chega ao worker antes do pedido, preso na fila atrás de uma reconstrução
{
  mandadas.length = 0;
  const c = new AbortController(), r = reconstruir(trocar("asa", { nome: "Outra" })), ger = cliente.gerarEstrutura("e", { sinal: c.signal });
  c.abort();
  const fim = await ger;
  await r;
  verdade("Cancelar antes do pedido: o cálculo nem começa", mandadas.map((m) => m.tipo).join() === "regenerar,cancelarEstrutura,gerarEstrutura" && fim.cancelado && !fim.refeitas.length, [mandadas.map((m) => m.tipo), fim]);
  const d = new AbortController(), etapas: string[] = [];
  const meio = await cliente.gerarEstrutura("e", { sinal: d.signal, aoProgredir: (p) => { etapas.push(p.etapa); d.abort(); } });
  verdade("Cancelar no meio", meio.cancelado && etapas[0] === "forma" && !etapas.includes("medidas"), [meio, etapas]);
  verdade("cancelada: a peça continua, e nada aparece", !daEstrutura(await reconstruir()).length);
}

const passos: string[] = [], enviadas = cliente.contagem.enviadas;
const fim = await cliente.gerarEstrutura("e", { aoProgredir: (p) => passos.push(p.etapa) });
const r = await reconstruir(), corpos = daEstrutura(r), pecas = r.estruturas!.e.partes.flatMap((p) => p.pecas);
verdade("gera com progresso", !fim.cancelado && fim.refeitas.join() === "asa" && passos.join() === "forma,malha,cortes,medidas", [fim, passos]);
verdade("mesmo documento depois de gerar: reconstrói, não vem do cache", cliente.contagem.enviadas === enviadas + 1);
verdade("a estrutura aparece no resultado", r.estruturas!.e.estado === "pronta" && corpos.length > 0 && corpos.length === pecas.length && corpos.every((c) => pecas.some((p) => p.copia === c.malha!.copia && Math.abs(p.volume - c.volume) < 1e-9)));
{
  const m = r.malha!, ultimo = corpos[corpos.length - 1].malha!;
  const dentro = corpos.every((c) => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = c.malha!.ini; i < c.malha!.ini + c.malha!.qtd; i++) for (let k = 0; k < 3; k++) { const v = m.vertices[3 * m.triangulos[i] + k]; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); }
    return min.every((v, k) => Math.abs((v + max[k]) / 2 - c.centro[k]) < 1e-3);
  });
  verdade("os triângulos dela vêm depois dos do sólido, cada corpo no trecho dele", corpos[0].malha!.ini === antes.malha!.triangulos.length && ultimo.ini + ultimo.qtd === m.triangulos.length && dentro);
}
verdade("volume, massa e faces da peça não mudam", r.volume === antes.volume && r.topologia!.faces.length === antes.topologia!.faces.length && JSON.stringify(await cliente.massa()) === JSON.stringify(massaAntes));
await reconstruir();
verdade("sem gerar de novo, o mesmo documento vem do cache", cliente.contagem.enviadas === enviadas + 1);
{
  const s = await reconstruir(trocar("g", { unir: "sempre" }));
  verdade("unir \"sempre\": a estrutura aparece e nada dá erro", daEstrutura(s).length === corpos.length && !s.erros.length, s.erros);
  const x = await cliente.componente("c", lista);
  verdade("como componente de montagem: só o sólido", !x.corpos!.some((c) => c.malha) && (await cliente.gerarEstrutura("e")).refeitas.length === 0);
}
verdade("mudou a asa: some da vista e avisa", await (async () => { const m = await reconstruir(trocar("asa", { incidencia: asa.incidencia + 1 })); return !daEstrutura(m).length && /^Mudou depois de gerada: Asa\./.test(avisos(m)[0]); })());

// falhas: nunca reiniciam o OpenCascade nem tiram a peça
verdade("estrutura inexistente: o texto do motor", (await erroDe(cliente.gerarEstrutura("nada"))) === "Esta estrutura não existe mais na peça.");
const motor = EstruturasGuardadas.prototype as any, { gerar, resultado } = motor, pane = () => { throw new WebAssembly.RuntimeError("memory access out of bounds"); };
motor.gerar = async () => pane();
const daPane = await erroDe(cliente.gerarEstrutura("e"));
verdade("pane ao gerar: erro no pedido, sem reiniciar o kernel", daPane !== "" && !/reiniciado/.test(daPane), daPane);
motor.gerar = gerar;
motor.resultado = pane;
const calado = console.error;
console.error = () => {};
const torto = await reconstruir();
console.error = calado;
verdade("pane ao conferir: aviso no recurso Estrutura e a peça inteira", !torto.erros.length && torto.volume === antes.volume && avisos(torto).length === 1 && /^Não foi possível mostrar a estrutura/.test(avisos(torto)[0]), [torto.erros, avisos(torto)]);
motor.resultado = resultado;
verdade("depois da pane, volta sem recalcular", (await cliente.gerarEstrutura("e")).refeitas.length === 0 && daEstrutura(await reconstruir()).length === corpos.length);
await cliente.esquecerEstruturas();
verdade("troca de documento: nada guardado nem vindo do cache", (await reconstruir()).estruturas!.e.estado === "naoGerada");

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
