// STL da peça de teste da luva da asa (docs/funcional/estrutura-aeronave.md §9, item 7): um par macho e fêmea por
// folga (0,1 / 0,2 / 0,3 mm por lado), com 1, 2 e 3 entalhes, já na orientação de impressão (corte na horizontal,
// base em Z = 0). O motor é o do app; aqui só se posiciona, grava e confere o que foi gravado.
//
//   pnpm exec tsx scripts/gerar-peca-teste-luva.ts /pasta/fora/do/repositorio
//   pnpm exec tsx scripts/gerar-peca-teste-luva.ts --conferir   (pasta temporária, apagada no fim; no `pnpm teste`)
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { peleDaAsa } from "../src/aeronave/estrutura/asa";
import { formaDaAsa } from "../src/aeronave/estrutura/forma";
import { abrirMalha, conferir, lerStl, paraStl, type Malha } from "../src/aeronave/estrutura/malha";
import { pecasDeTeste, type PecaDeTeste } from "../src/aeronave/estrutura/partes";
import { planejarParte } from "../src/aeronave/estrutura/plano";
import { estruturaDaPartePadrao, impressora, tuboPadrao } from "../src/aeronave/estrutura/regras";
import { partesDoModelo, type ParteAsa } from "../src/aeronave/modelos";
import type { ParamAsa } from "../src/model";
import { medirFolga } from "./medir-luva";

const MAQUINAS = ["bbl-p1s", "acu-k3"], FOLGAS = [0.1, 0.2, 0.3];
/** Faixas medidas na §10.6, na face de fora da luva (mm). */
const FAIXAS = [[0.096, 0.103], [0.192, 0.205], [0.289, 0.309]];
/** PLA, g/cm³. */
const DENSIDADE = 1.24;
const CAMADA = 0.2;

const arg = process.argv[2], soConferir = arg === "--conferir";
if (!arg) { console.error("Uso: tsx scripts/gerar-peca-teste-luva.ts <pasta fora do repositório> | --conferir"); process.exit(2); }
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pasta = soConferir ? mkdtempSync(join(tmpdir(), "luva-")) : resolve(arg);
const dentroDoRepo = (p: string) => !relative(raiz, p).startsWith("..");
if (dentroDoRepo(pasta)) { console.error("A pasta precisa ficar fora do repositório: os STL não vão para o git."); process.exit(2); }
mkdirSync(pasta, { recursive: true });
if (dentroDoRepo(realpathSync(pasta))) { console.error("A pasta aponta para dentro do repositório."); process.exit(2); }

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}

const ASA = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as ParteAsa), inteira: false } as unknown as ParamAsa;
const k = await abrirMalha();
const forma = formaDaAsa(ASA), pele = peleDaAsa(k, forma), casca = lerStl(paraStl(pele));
const plano = (maquina: string) => planejarParte(
  { tipoEstrutura: "casca", impressora: maquina, filete: 0.45, paredes: 1, folga: 0.2 },
  { ...estruturaDaPartePadrao("a1"), tubos: [{ ...tuboPadrao(1, 8), ate: 100 }] }, forma);
// as duas impressoras recebem o corte no mesmo lugar (o primeiro da P1S): é a mesma seção da asa
const corte = plano(MAQUINAS[0]).cortes[0];

/** Altura abaixo da qual o triângulo não tem área (mm): o ruído dos 32 bits do STL. */
const SEM_ALTURA = 1e-5;
/** Vértices mais perto que isto viram um (mm). */
const SOLDA = 2e-4;

/** O lado maior do triângulo sem área, como posição (0 a 2) do canto onde ele começa; -1 = o triângulo tem área. */
function ladoSemArea(pos: Float32Array, v: number[]): number {
  const [a, b, c] = v.map((i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
  const u = b.map((x, j) => x - a[j]), w = c.map((x, j) => x - a[j]);
  const dobro = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
  const lados = [[a, b], [b, c], [c, a]].map(([x, y]) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])), maior = lados.indexOf(Math.max(...lados));
  return dobro > SEM_ALTURA * lados[maior] ? -1 : maior;
}

/** Triângulos sem área. */
const semArea = (m: Malha) => Array.from({ length: m.tri.length / 3 }, (_, i) => [...m.tri.subarray(3 * i, 3 * i + 3)]).filter((v) => ladoSemArea(m.pos, v) >= 0).length;

/** Junta os vértices a menos de `SOLDA` um do outro (as agulhas das uniões) e tira o triângulo que sumiu com isso. */
function soldar(m: Malha): Malha {
  const n = m.pos.length / 3, novo = new Uint32Array(n), casas = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const p = m.pos.subarray(3 * i, 3 * i + 3), c = [...p].map((v) => Math.floor(v / SOLDA));
    let igual = -1;
    for (let q = 0; q < 27 && igual < 0; q++) {
      const l = casas.get([c[0] + (q % 3) - 1, c[1] + (Math.floor(q / 3) % 3) - 1, c[2] + Math.floor(q / 9) - 1].join());
      igual = l?.find((j) => Math.hypot(m.pos[3 * j] - p[0], m.pos[3 * j + 1] - p[1], m.pos[3 * j + 2] - p[2]) < SOLDA) ?? -1;
    }
    novo[i] = igual < 0 ? i : igual;
    if (igual < 0) casas.set(c.join(), [...(casas.get(c.join()) ?? []), i]);
  }
  // dois triângulos com os mesmos três cantos são uma dobra sem volume: saem os dois
  const tris = new Map<string, number[][]>();
  for (let i = 0; i < m.tri.length; i += 3) {
    const v = [0, 1, 2].map((q) => novo[m.tri[i + q]]);
    if (new Set(v).size < 3) continue;
    const chave = [...v].sort((a, b) => a - b).join(), l = tris.get(chave);
    if (l) l.push(v); else tris.set(chave, [v]);
  }
  const giro = (v: number[]) => { const i = v.indexOf(Math.min(...v)); return v[(i + 1) % 3] < v[(i + 2) % 3] ? 1 : -1; };
  const tri = [...tris.values()].flatMap((l) => { const saldo = l.reduce((s, v) => s + giro(v), 0); return saldo ? [l.find((v) => giro(v) === Math.sign(saldo))!] : []; });
  return { pos: m.pos, tri: Uint32Array.from(tri.flat()) };
}

/**
 * Tira os triângulos sem área (três cantos em linha, sobra das uniões) sem mover ponto nenhum: o canto do meio passa a
 * dividir o vizinho do lado maior, e a malha continua fechada e com a mesma forma.
 */
function limpar(m: Malha): Malha {
  const tris: (number[] | null)[] = Array.from({ length: m.tri.length / 3 }, (_, i) => [...m.tri.subarray(3 * i, 3 * i + 3)]);
  const lado = (a: number, b: number) => `${a},${b}`, dono = new Map<string, number>();
  const tirar = (i: number) => { tris[i]?.forEach((a, q, v) => { const l = lado(a, v[(q + 1) % 3]); if (dono.get(l) === i) dono.delete(l); }); tris[i] = null; };
  const por = (i: number, v: number[]) => { tris[i] = v; v.forEach((a, q) => dono.set(lado(a, v[(q + 1) % 3]), i)); };
  tris.forEach((v, i) => por(i, v!));
  for (let volta = 0, mudou = true; mudou && volta < 50; volta++) {
    mudou = false;
    for (let i = 0; i < tris.length; i++) {
      const v = tris[i], q = v ? ladoSemArea(m.pos, v) : -1;
      if (!v || q < 0) continue;
      const a = v[q], b = v[(q + 1) % 3], c = v[(q + 2) % 3], j = dono.get(lado(b, a)), n = j === undefined ? null : tris[j];
      const d = n?.find((x) => x !== a && x !== b);
      if (j === undefined || d === undefined || d === c) continue;
      tirar(i);
      tirar(j);
      por(j, [c, a, d]);
      por(i, [b, c, d]);
      mudou = true;
    }
  }
  return { pos: m.pos, tri: Uint32Array.from(tris.flatMap((v) => v ?? [])) };
}

/** Grava cada peça com a base em Z = 0 e o canto em X = Y = 0; devolve o que foi somado. */
function assentar(x: PecaDeTeste) {
  const m = x.corpo, b = m.boundingBox(), d = b.min.map((v) => -v) as [number, number, number];
  const movida = m.translate(d), lida = lerStl(paraStl(movida));
  movida.delete();
  return { d, stl: paraStl(limpar(soldar(lida))) };
}

const conjuntos = MAQUINAS.map((maquina) => {
  const p = plano(maquina), l = pecasDeTeste(k, p, FOLGAS, corte);
  return { maquina, p, l, gravadas: l.map(assentar) };
});
const iguais = conjuntos[0].gravadas.every((g, i) => Buffer.from(g.stl).equals(Buffer.from(conjuntos[1].gravadas[i].stl)));
const usados = iguais ? conjuntos.slice(0, 1) : conjuntos;
console.log(iguais ? "As peças da P1S e da Kobra 3 são iguais byte a byte: um conjunto só, para as duas."
  : "As peças da P1S e da Kobra 3 são diferentes: um conjunto para cada.");

/** Ilhas de uma camada sem nada embaixo (com meia linha de tolerância para os lados). */
function comecosNoAr(x: PecaDeTeste, dz: number, altura: number): number {
  let n = 0, baixo = x.corpo.slice(CAMADA / 2 - dz);
  for (let z = CAMADA * 1.5; z < altura; z += CAMADA) {
    const camada = x.corpo.slice(z - dz), apoio = baixo.offset(0.22, "Miter"), ilhas = camada.decompose();
    for (const i of ilhas) {
      const c = i.intersect(apoio);
      if (i.area() > 0.05 && c.area() < 0.01) n++;
      c.delete(); i.delete();
    }
    apoio.delete(); baixo.delete(); baixo = camada;
  }
  baixo.delete();
  return n;
}

for (const { maquina, p, l, gravadas } of usados) {
  const prefixo = iguais ? "luva" : `luva-${maquina}`;
  const lidas = l.map((x, i) => {
    const nome = `${prefixo}-folga-0${String(x.folga).slice(2)}mm-${x.entalhes}-entalhes-${x.lado}.stl`;
    writeFileSync(join(pasta, nome), Buffer.from(gravadas[i].stl));
    const buf = readFileSync(join(pasta, nome)), m = lerStl(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    const c = conferir(m, { eixo: 2 }), dim = c.max.map((v, j) => v - c.min[j]), ar = comecosNoAr(x, gravadas[i].d[2], dim[2]);
    console.log(`--- ${nome}: ${dim.map((v) => v.toFixed(1)).join(" × ")} mm, ${(c.volume * DENSIDADE / 1000).toFixed(1)} g de PLA, balanço ${(100 * c.balanco / c.area).toFixed(2)} % da área`);
    verdade("malha fechada e num pedaço só", c.abertas === 0 && c.pedacos === 1, `${c.abertas} arestas abertas, ${c.pedacos} pedaço(s)`);
    verdade("sem face degenerada", semArea(m) === 0, `${semArea(m)}`);
    verdade("base em Z = 0", Math.abs(c.min[2]) < 1e-4);
    const dims = [...dim.slice(0, 2)].sort((a, b) => b - a);
    for (const id of iguais ? MAQUINAS : [maquina]) {
      const q = impressora(id), me = [...q.mesa].sort((a, b) => b - a);
      verdade(`cabe na mesa da ${q.modelo}`, dims[0] <= me[0] - 10 && dims[1] <= me[1] - 10 && dim[2] <= q.alturaMax - 10, `(${q.mesa.join(" × ")})`);
    }
    verdade("sem começo no ar", ar === 0, `${ar} ilha(s)`);
    // de volta às coordenadas da asa, para medir a folga no que foi gravado
    for (let q = 0; q < m.pos.length; q++) m.pos[q] -= gravadas[i].d[q % 3];
    return m;
  });
  FOLGAS.forEach((folga, i) => {
    const m = medirFolga(lidas[2 * i], lidas[2 * i + 1], casca, corte, p, folga), v = k.interferencia(l[2 * i].corpo, l[2 * i + 1].corpo), [lo, hi] = FAIXAS[i];
    verdade(`folga de ${folga}: ${m.de.toFixed(3)} a ${m.ate.toFixed(3)} mm (faixa ${lo} a ${hi}), menor ${m.menor.toFixed(3)}, sem interferência`,
      m.pontos > 100 && m.de >= lo - 5e-4 && m.ate <= hi + 5e-4 && m.menor > folga - 0.03 && v < 1e-6);
  });
}

for (const c of conjuntos) for (const x of c.l) x.corpo.delete();
pele.delete();
if (soConferir) rmSync(pasta, { recursive: true, force: true });
else console.log(`\nSTL em ${pasta}`);
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
