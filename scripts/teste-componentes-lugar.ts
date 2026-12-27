// Componentes B4: posição livre, espelho, massa, colisão e "fora da casca". Em Node, sem kernel. Os valores esperados são
// contas à mão (escritas ao lado) ou saem do three.js (Euler e OBB), e não de `src/componentes/`. Fichas fictícias.
import { Euler, Matrix3, Matrix4, Vector3 } from "three";
import { OBB } from "three/examples/jsm/math/OBB.js";
import { partesDoModelo } from "../src/aeronave/modelos";
import { formaDaAsa, formaDaFuselagem, secaoDaAsa, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { anelInterno, secaoInterna } from "../src/aeronave/estrutura/secao";
import type { FeatureFuselagem } from "../src/aeronave/tipos";
import { colisoes, foraDaCasca, invasao, medidorDaCasca, type Avaliado, type Caixa } from "../src/componentes/avisos";
import {
  aplicar, compor, espelharLugar, espelharPose, girar, inverso, lugarDaParte, lugarDaPose, massaDoComponente, matrizDosGiros, PARADO, poseDoLugar,
  prenderNaParte, soltarDaParte, somarMassas, textoDaMassa, unidades, type Colocado, type ComPeso, type Lado, type Lugar, type PoseLivre,
} from "../src/componentes/lugar";
import type { Bloco, Parametro, Registro, V3 } from "../src/componentes/tipos";
import type { ParamAsa } from "../src/model";

let falhas = 0;
function ok(nome: string, cond: boolean, det: unknown = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${det !== "" && !cond ? ` (${JSON.stringify(det)})` : ""}`);
}
const perto = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
const iguais = (a: readonly number[], b: readonly number[], t = 1e-9) => a.length === b.length && a.every((v, i) => perto(v, b[i], t));
const pose = (p: Partial<PoseLivre> = {}): PoseLivre => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...p });
const numerosDe = (p: PoseLivre) => [p.x, p.y, p.z, p.rx, p.ry, p.rz];
const mesmoLugar = (a: Lugar, b: Lugar, t = 1e-9) => iguais(a.r.flat(), b.r.flat(), t) && iguais(a.t, b.t, t);
let semente = 7;
const acaso = (a: number, b: number) => { semente = (semente * 48271) % 2147483647; return a + ((b - a) * semente) / 2147483647; };
const poseAoAcaso = () => pose({ x: acaso(-300, 300), y: acaso(-90, 90), z: acaso(-500, 500), rx: acaso(-180, 180), ry: acaso(-89, 89), rz: acaso(-180, 180) });

console.log("--- giros: mão direita, X → Y → Z fixos");
const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1];
ok("rx = 90 leva +Y para +Z", iguais(girar(lugarDaPose(pose({ rx: 90 })), Y), Z, 0));
ok("ry = 90 leva +Z para +X", iguais(girar(lugarDaPose(pose({ ry: 90 })), Z), X, 0));
ok("rz = 90 leva +X para +Y", iguais(girar(lugarDaPose(pose({ rz: 90 })), X), Y, 0));
ok("giro = 90 das partes é o contrário: +Z para +Y", iguais(girar(lugarDaParte({ x: 0, y: 0, z: 0, giro: 90 }), Z), Y, 0));
// +Z vira −Y com rx, e ry não mexe em Y; na ordem trocada daria +X
ok("ordem: rx = 90 e ry = 90 levam +Z para −Y", iguais(girar(lugarDaPose(pose({ rx: 90, ry: 90 })), Z), [0, -1, 0], 0));
ok("gira e depois desloca", iguais(aplicar(lugarDaPose(pose({ x: 10, y: 20, z: 30, rz: 90 })), [5, 0, 0]), [10, 25, 30], 1e-12));
{
  let pior = 0;
  for (let k = 0; k < 200; k++) {
    const p = poseAoAcaso(), m = new Matrix4().makeRotationFromEuler(new Euler(...([p.rx, p.ry, p.rz].map((v) => (v * Math.PI) / 180) as V3), "ZYX")).setPosition(p.x, p.y, p.z);
    const v: V3 = [acaso(-50, 50), acaso(-50, 50), acaso(-50, 50)], q = new Vector3(...v).applyMatrix4(m), r = aplicar(lugarDaPose(p), v);
    pior = Math.max(pior, Math.hypot(q.x - r[0], q.y - r[1], q.z - r[2]));
  }
  ok("200 poses ao acaso iguais ao Euler ZYX do three.js", pior < 1e-9, pior);
}
ok("lugar → pose → lugar, 200 ao acaso", Array.from({ length: 200 }, () => lugarDaPose(poseAoAcaso())).every((l) => mesmoLugar(lugarDaPose(poseDoLugar(l)), l)));
ok("pose → lugar → pose devolve os números digitados", iguais(numerosDe(poseDoLugar(lugarDaPose(pose({ x: 1.5, y: -2, z: 7, rx: 30, ry: -45, rz: 120 })))), [1.5, -2, 7, 30, -45, 120]));
// ry = 90: só rx − rz importa → 20 − 50 = −30; ry = −90: só rx + rz → 70
ok("ry = 90 (travado): rx = −30, rz = 0", iguais(numerosDe(poseDoLugar(lugarDaPose(pose({ rx: 20, ry: 90, rz: 50 })))), [0, 0, 0, -30, 90, 0]));
ok("ry = −90 (travado): rx = 70, rz = 0", iguais(numerosDe(poseDoLugar(lugarDaPose(pose({ rx: 20, ry: -90, rz: 50 })))), [0, 0, 0, 70, -90, 0]));
{
  const l = lugarDaPose(poseAoAcaso());
  ok("inverso desfaz", mesmoLugar(compor(inverso(l), l), PARADO) && mesmoLugar(compor(l, inverso(l)), PARADO));
}

console.log("--- espelho = reflexão em Z = 0");
{
  let certo = true;
  for (let k = 0; k < 200; k++) {
    const p = poseAoAcaso(), l = lugarDaPose(p), e = espelharLugar(l), v: V3 = [acaso(-50, 50), acaso(-50, 50), acaso(-50, 50)], q = aplicar(l, v);
    certo &&= iguais(aplicar(e, [v[0], v[1], -v[2]]), [q[0], q[1], -q[2]]) && mesmoLugar(lugarDaPose(espelharPose(p)), e);
    const [a, b, c] = e.r;
    // determinante +1: giro de verdade, e não peça invertida
    certo &&= perto(new Matrix3().set(...a, ...b, ...c).determinant(), 1);
  }
  ok("200 poses: ponto refletido, os mesmos números e determinante +1", certo);
}
ok("à mão: (10, 20, 30; 40, 50, 60) → (10, 20, −30; −40, −50, 60)", iguais(numerosDe(espelharPose(pose({ x: 10, y: 20, z: 30, rx: 40, ry: 50, rz: 60 }))), [10, 20, -30, -40, -50, 60], 0));
ok("sem −0 nos números", numerosDe(espelharPose(pose())).every((v) => Object.is(v, 0)));
// servo com o eixo (+Y) tombado para a ponta (+Z) tem de tombar para a outra ponta (−Z)
ok("sinal: rx = 90 leva +Y para +Z, e no espelho para −Z", iguais(girar(espelharLugar(lugarDaPose(pose({ rx: 90 }))), Y), [0, 0, -1], 0));
ok("sinal: rz = 90 leva +X para +Y nos dois lados", iguais(girar(espelharLugar(lugarDaPose(pose({ rz: 90 }))), X), Y, 0));

console.log("--- preso à parte, montado em outro");
const TOMBADA = { x: 100, y: 5, z: 50, giro: 30 };
// giro 30: +Z local vai para (0, sen 30, cos 30) → 100 + 7; 5 + 200·0,5; 50 + 200·cos 30
ok("à mão: 200 mm na envergadura de parte com giro 30", iguais(aplicar(lugarDaParte(TOMBADA), [7, 0, 200]), [107, 105, 50 + 100 * Math.sqrt(3)]));
{
  const p = pose({ x: 12, y: 3, z: 80, rx: 10, ry: 20, rz: 30 });
  ok("soltar converte a posição sem mover", mesmoLugar(lugarDaPose(soltarDaParte(p, TOMBADA)), compor(lugarDaParte(TOMBADA), lugarDaPose(p))));
  ok("prender e soltar volta ao mesmo número", iguais(numerosDe(soltarDaParte(prenderNaParte(p, TOMBADA), TOMBADA)), numerosDe(p)));
  ok("sentidos opostos: componente parado na parte com giro 30 tem rx = −30", iguais(numerosDe(soltarDaParte(pose(), TOMBADA)), [100, 5, 50, -30, 0, 0]));
}
const partes = new Map([["asa", TOMBADA]]);
const col = (id: string, x: Partial<Colocado> = {}): Colocado => ({ id, pose: pose(), espelhar: false, ...x });
{
  const r = unidades([col("servo", { em: "asa", pose: pose({ z: 200 }), espelhar: true })], partes), [a, b] = r.unidades;
  ok("espelhado dá duas unidades, em Z = 0 da aeronave e não da parte", r.unidades.length === 2 && b.lado === "espelho" && iguais(a.lugar.t, [100, 105, 50 + 100 * Math.sqrt(3)]) && iguais(b.lugar.t, [100, 105, -50 - 100 * Math.sqrt(3)]), r);
}
{
  // motor em (−50, 0, 120) girado 90° em Z: o eixo +X dele aponta para +Y; encaixe a 30 no eixo, hélice 4 adiante → y = 34
  const encaixe: Lugar = { ...PARADO, t: [30, 0, 0] };
  const r = unidades([col("helice", { montadoEm: "motor", encaixe, pose: pose({ x: 4 }), espelhar: true }), col("motor", { pose: pose({ x: -50, z: 120, rz: 90 }), espelhar: true })], partes);
  const h = r.unidades.filter((u) => u.id === "helice");
  ok("hélice anda com o motor, mesmo listada antes", iguais(h[0].lugar.t, [-50, 34, 120]) && iguais(h[1].lugar.t, [-50, 34, -120]), h);
  ok("cada hélice no motor do lado dela", h[0].montadoEm?.lado === "original" && h[1].montadoEm?.lado === "espelho");
  const m = unidades([col("servo"), col("braco", { montadoEm: "servo", espelhar: true, pose: pose({ z: 9 }) })], partes).unidades;
  ok("dois braços num servo central: os dois no servo original", m.filter((u) => u.id === "braco").every((u) => u.montadoEm?.lado === "original"));
}
{
  const r = unidades([col("a", { em: "sumiu", pose: pose({ x: 3 }) }), col("b", { montadoEm: "c" }), col("c", { montadoEm: "b" }), col("d", { montadoEm: "nada" }), col("e")], partes);
  ok("parte ou mãe que não existe e círculo: não trava, e avisa", r.unidades.length === 5 && ["a", "d"].every((i) => r.soltos.includes(i)) && (r.soltos.includes("b") || r.soltos.includes("c")) && !r.soltos.includes("e") && iguais(r.unidades[0].lugar.t, [3, 0, 0]), r.soltos);
}

console.log("--- massa");
const ficha = (massa?: Parametro): Registro => ({ id: "servo:fabrica de teste:x:1", categoria: "servo", forma: "padrao", fabricante: "Fábrica de Teste", modelo: "X", estado: "rascunho", revisao: 1, fontes: [], p: massa === undefined ? {} : { massa } });
ok("balança vence a ficha", massaDoComponente(12, ficha({ v: 9, f: 1, t: "catalogo" }))?.massa === 12 && massaDoComponente(12, undefined)?.de === "balanca");
ok("sem balança vale a ficha", JSON.stringify(massaDoComponente(undefined, ficha({ v: 9, f: 1, t: "catalogo" }))) === '{"massa":9,"de":"ficha","aprox":false}');
ok("ficha estimada sai com ≈", massaDoComponente(undefined, ficha({ v: 9, f: 1, t: "estimado" }))?.aprox === true);
ok("sem dado, \"na\", texto, zero ou sem ficha: null, nunca zero", [massaDoComponente(undefined, ficha()), massaDoComponente(undefined, ficha("na")), massaDoComponente(undefined, ficha({ v: "9 g", f: 1, t: "catalogo" })), massaDoComponente(0, ficha()), massaDoComponente(undefined, ficha({ v: 0, f: 1, t: "catalogo" })), massaDoComponente(NaN, undefined)].every((m) => m === null));
ok("dois pesos diferentes na ficha: null", massaDoComponente(undefined, ficha([{ v: 9, f: 1, t: "catalogo" }, { v: 11, f: 2, t: "catalogo" }])) === null);
const peso = (id: string, g: number | null, p: Partial<PoseLivre>, centro: V3 = [0, 0, 0], lado: Lado = "original"): ComPeso => ({ unidade: { id, lado, lugar: lugarDaPose(pose(p)) }, massa: g === null ? null : { massa: g, de: "balanca", aprox: false }, centro });
{
  // 300 g em (100, 0, 0) e 100 g em (−100, 40, 0): x = (30000 − 10000)/400 = 50; y = 4000/400 = 10
  const itens = [peso("bateria", 300, { x: 100 }), peso("motor", 100, { x: -100, y: 40 })], r = somarMassas(itens);
  ok("à mão: 400 g em (50, 10, 0)", r.massa === 400 && iguais(r.centro!, [50, 10, 0]) && !r.semPeso.length && !r.comBase, r);
  const f = somarMassas([...itens, peso("servo", null, { x: 9999 }), peso("servo", null, { x: 9999 }, [0, 0, 0], "espelho")]);
  ok("sem peso não soma, não puxa o centro e é declarado, cada lado uma vez", f.massa === 400 && iguais(f.centro!, [50, 10, 0]) && JSON.stringify(f.semPeso) === '[{"id":"servo","lado":"original"},{"id":"servo","lado":"espelho"}]', f);
  // + 600 g de estrutura em (0, 0, 0): x = 20000/1000 = 20; y = 4000/1000 = 4
  const e = somarMassas(itens, { de: "estrutura", massa: 600, centro: [0, 0, 0] });
  ok("com a estrutura: 1.000 g em (20, 4, 0)", e.massa === 1000 && iguais(e.centro!, [20, 4, 0]) && e.comBase, e);
  ok("textos", textoDaMassa(f) === "400 g + 2 sem peso" && textoDaMassa(e) === "1.000 g" && textoDaMassa(somarMassas([peso("a", 9.25, {}), peso("b", null, {})])) === "9,3 g + 1 sem peso", textoDaMassa(e));
}
// centro local (10, 0, 0) girado 90° em Z → (0, 10, 0), mais o deslocamento
ok("o centro do gerador gira com o componente", iguais(somarMassas([peso("m", 50, { x: 5, rz: 90 }, [10, 0, 0])]).centro!, [5, 10, 0]));
{
  const n = somarMassas([peso("a", null, {})]), v = somarMassas([]), b = somarMassas([], { de: "solido", massa: 0, centro: [0, 0, 0] });
  ok("nada com peso: total e centro null", n.massa === null && n.centro === null && textoDaMassa(n) === "1 sem peso" && v.massa === null && textoDaMassa(v) === "sem dado" && b.massa === null && !b.comBase);
}

console.log("--- caixas giradas");
const caixa = (centro: V3, meia: V3, giros: V3 = [0, 0, 0]): Caixa => { const m = matrizDosGiros(giros); return { centro, meia, eixos: [0, 1, 2].map((i) => m.map((l) => l[i])) as Caixa["eixos"] }; };
const D: V3 = [10, 10, 10], R2 = Math.SQRT2;
ok("alinhadas a 17 mm: 3 mm", perto(invasao(caixa([0, 0, 0], D), caixa([17, 4, 0], D)), 3));
ok("encostadas a 20 mm: 0", invasao(caixa([0, 0, 0], D), caixa([20, 0, 0], D)) === 0);
// quina a 10√2 = 14,142: 14,142 + 10 − 24 = 0,142
ok("girada 45° em Z, a 24 mm: 0,142 mm", perto(invasao(caixa([0, 0, 0], D), caixa([24, 0, 0], D, [0, 0, 45])), 10 * R2 - 14));
ok("girada 45° em Z, a 24,2 mm: 0", invasao(caixa([0, 0, 0], D), caixa([24.2, 0, 0], D, [0, 0, 45])) === 0);
// aresta contra aresta, em cruz: só o produto dos eixos separa. 2 · 14,142 = 28,284
ok("arestas cruzadas a 28,2 mm: 0,084 mm", perto(invasao(caixa([0, 0, 0], D, [45, 0, 0]), caixa([0, 0, 28.2], D, [0, 45, 0])), 20 * R2 - 28.2));
ok("arestas cruzadas a 28,3 mm: 0", invasao(caixa([0, 0, 0], D, [45, 0, 0]), caixa([0, 0, 28.3], D, [0, 45, 0])) === 0);
// pequena toda dentro da grande, a 5 do centro: sai por +X andando 50 + 5 − 5 = 50
ok("uma dentro da outra: 50 mm até sair", perto(invasao(caixa([0, 0, 0], [50, 60, 70]), caixa([5, 0, 0], [5, 5, 5])), 50));
{
  let certo = true, tocam = 0;
  const obb = (c: Caixa) => new OBB(new Vector3(...c.centro), new Vector3(...c.meia), new Matrix3().set(...([0, 1, 2].flatMap((i) => c.eixos.map((e) => e[i])) as Parameters<Matrix3["set"]>)));
  for (let k = 0; k < 3000; k++) {
    const nova = (l: number) => caixa([acaso(-l, l), acaso(-l, l), acaso(-l, l)], [acaso(2, 20), acaso(2, 20), acaso(2, 20)], [acaso(-180, 180), acaso(-90, 90), acaso(-180, 180)]);
    const a = nova(0), b = nova(35), t = obb(a).intersectsOBB(obb(b)), v = invasao(a, b);
    if (t) tocam++;
    certo &&= t === v > 0 && perto(v, invasao(b, a), 1e-9);
  }
  ok("3.000 pares ao acaso: mesma resposta da OBB do three.js, e simétrica", certo && tocam > 500 && tocam < 2500, tocam);
}

console.log("--- colisão entre componentes");
const bloco = (meia: V3, que: Bloco["que"] = "corpo", centro: V3 = [0, 0, 0], giro?: V3): Bloco => ({ centro, meia, que, ...(giro && { giro }) });
const montar = (l: (Colocado & { blocos: Bloco[]; podeFicarFora?: boolean })[]): Avaliado[] => unidades(l, partes).unidades.map((u) => { const c = l.find((x) => x.id === u.id)!; return { unidade: u, nome: u.id, apoio: { blocos: c.blocos, podeFicarFora: !!c.podeFicarFora } }; });
{
  const l = (x: number, extra: Partial<Colocado> = {}) => montar([{ ...col("Servo"), blocos: [bloco(D)] }, { ...col("Bateria", { pose: pose({ x }), ...extra }), blocos: [bloco(D)] }]);
  const r = colisoes(l(17));
  ok("um aviso, com a medida e \"podem se tocar\"", r.length === 1 && r[0].tipo === "corpo" && perto(r[0].medida, 3) && r[0].texto === "Servo e Bateria podem se tocar: 3,0 mm de invasão.", r);
  ok("encostados, ou 0,04 mm dentro: sem aviso; 0,06: avisa", !colisoes(l(20)).length && !colisoes(l(19.96)).length && colisoes(l(19.94)).length === 1);
  ok("montado no outro não conta", !colisoes(l(17, { montadoEm: "Servo" })).length);
}
{
  const l = (z: number) => montar([{ ...col("Servo", { espelhar: true, pose: pose({ z }) }), blocos: [bloco(D)] }]);
  // centros a 2·8 = 16: 20 − 16 = 4
  const r = colisoes(l(8));
  ok("espelhado perto do meio bate no próprio espelho: 4 mm", r.length === 1 && perto(r[0].medida, 4) && r[0].texto.startsWith("Servo e Servo (espelho)"), r);
  ok("longe do meio não bate", !colisoes(l(11)).length);
  const par = montar([{ ...col("Motor", { espelhar: true, pose: pose({ z: 100 }) }), blocos: [bloco(D)] }, { ...col("Hélice", { montadoEm: "Motor", espelhar: true }), blocos: [bloco([2, 95, 95], "varredura")] }]);
  ok("bimotor: cada hélice não conta com o motor dela", !colisoes(par).length, colisoes(par));
  const largo = montar([{ ...col("Motor", { espelhar: true, pose: pose({ z: 100 }) }), blocos: [bloco(D)] }, { ...col("Hélice", { montadoEm: "Motor", espelhar: true }), blocos: [bloco([2, 101, 101], "varredura")] }]);
  ok("raio 101 com motores a 100 do meio: só as duas hélices, 2 mm", colisoes(largo).length === 1 && colisoes(largo)[0].tipo === "varredura" && perto(colisoes(largo)[0].medida, 2), colisoes(largo));
}
{
  const par = (a: Bloco[], b: Bloco[]) => colisoes(montar([{ ...col("A"), blocos: a }, { ...col("B", { pose: pose({ x: 25 }) }), blocos: b }]));
  const f = bloco([14, 14, 14], "folga"), c = bloco(D);
  ok("folga com folga não conta (28 > 25)", !par([c, f], [c, f]).length);
  const r = par([c, bloco([16, 10, 10], "folga")], [c]);
  ok("corpo na folga do outro: 1 mm", r.length === 1 && r[0].tipo === "folga" && perto(r[0].medida, 1), r);
  const v = par([c, bloco([20, 10, 10], "varredura"), bloco([24, 10, 10], "folga")], [c]);
  ok("varredura vem antes da folga: 5 mm", v.length === 1 && v[0].tipo === "varredura" && perto(v[0].medida, 5), v);
}
{
  // o giro do bloco soma com o do componente: 20 + 25 = 45 → a mesma quina de 0,142
  const r = colisoes(montar([{ ...col("A"), blocos: [bloco(D)] }, { ...col("B", { pose: pose({ x: 24, rz: 20 }) }), blocos: [bloco(D, "corpo", [0, 0, 0], [0, 0, 25])] }]));
  ok("giro do bloco e do componente se somam", r.length === 1 && perto(r[0].medida, 10 * R2 - 14), r);
}

console.log("--- fora da casca");
const fus = { id: "f", nome: "Fuselagem", suprimida: false, tipo: "fuselagem", aeronave: "a", pose: { x: 0, y: 0, z: 0, giro: 0 }, espelhar: false, modo: "secoes", secoes: [0, 200, 400].map((x, i) => ({ id: i + 1, x, altura: 100, largura: 100, centroY: 0, canto: 0 })) } as unknown as FeatureFuselagem;
const TUBO = formaDaFuselagem(fus);
{
  const medir = medidorDaCasca({ forma: TUBO, parede: 2 });
  // tubo de 100 com parede 2: raio livre 48, de x = 2 a 398
  ok("tubo: raio 47,9 cabe, 48,1 não", medir([200, 47.9, 0]) < 0 && medir([200, 0, 48.1]) > 0);
  ok("tubo: a 45°, raio 50 passa 2 mm", perto(medir([200, 50 / R2, 50 / R2]), 2, 0.02), medir([200, 50 / R2, 50 / R2]));
  ok("tubo: x = 1 passa 1 mm da tampa; x = 401, 3 mm", perto(medir([1, 0, 0]), 1) && perto(medir([401, 0, 0]), 3), [medir([1, 0, 0]), medir([401, 0, 0])]);
  const teste = (meia: V3, p: Partial<PoseLivre> = {}, extra: object = {}) => foraDaCasca(montar([{ ...col("Bateria", { pose: pose({ x: 200, ...p }) }), blocos: [bloco(meia)], ...extra }]), { forma: TUBO, parede: 2 });
  ok("caixa 60 × 60 cabe (quina a 42,4)", !teste([40, 30, 30]).length);
  const r = teste([40, 35, 35]);
  ok("caixa 70 × 70 passa 1,5 mm (quina a 49,497)", r.length === 1 && perto(r[0].medida, 35 * R2 - 48, 0.02) && r[0].texto === "Bateria passa 1,5 mm da casca.", r);
  // barra de 2 × 47 mm no diâmetro cabe em qualquer giro em X; deitada em Z e girada em Y também não passa
  ok("barra de 94 mm atravessada cabe, girada também", !teste([1, 1, 47]).length && !teste([1, 1, 47], { rx: 37 }).length);
  ok("motor, hélice, braço e horn podem ficar fora", !teste([40, 80, 80], {}, { podeFicarFora: true }).length);
  ok("folga e varredura não contam para a casca", !foraDaCasca(montar([{ ...col("Rx", { pose: pose({ x: 200 }) }), blocos: [bloco(D), bloco([10, 90, 90], "folga"), bloco([10, 90, 90], "varredura")] }]), { forma: TUBO, parede: 2 }).length);
  const p = foraDaCasca(montar([{ ...col("S", { em: "asa", pose: pose({ x: 200, y: 40 }) }), blocos: [bloco([5, 10, 1])] }]), { forma: TUBO, parede: 2, pose: TOMBADA });
  // no sistema da parte a caixa vai até y = 50, z = 1: √(50² + 1²) − 48 = 2,01
  ok("parte com pose: a conta é no sistema dela", p.length === 1 && perto(p[0].medida, Math.hypot(50, 1) - 48, 0.02), p);
}
/** asa de seção retangular 100 × 20, 300 mm: parede 2 → |y| ≤ 8, x de 2 a 98 */
const reta = (meiaNaPonta: number): FormaAsa => {
  const lado = (s: number) => [10, meiaNaPonta].map((h): [number, number][] => [[0, 0], [0, s * h], [50, s * h], [100, s * h]]);
  return { tipo: "asa", de: 0, ate: 300, z: [0, 300], ext: lado(1), int: lado(-1), sobra: 0, naPeca: (p) => p };
};
{
  const medir = medidorDaCasca({ forma: reta(10), parede: 2 });
  ok("asa de caixa: y = 9 passa 1; x = 1 passa 1; x = 99 passa 1; no meio cabe", perto(medir([50, 9, 100]), 1) && perto(medir([1, 5, 100]), 1) && perto(medir([99, -5, 100]), 1) && perto(medir([50, 0, 100]), -8), [medir([50, 9, 100]), medir([1, 5, 100]), medir([99, -5, 100]), medir([50, 0, 100])]);
  ok("asa de caixa: y = 13 passa 5; 6 mm além da ponta passa 6", perto(medir([50, 13, 100]), 5) && perto(medir([50, 0, 306]), 6));
  // na raiz e na ponta não há parede: são bocas
  ok("asa aberta na raiz e na ponta", medir([50, 0, 0]) < 0 && medir([50, 0, 300]) < 0);
  ok("meia asa: z = −20 passa 20; asa inteira: cabe", perto(medir([50, 0, -20]), 20) && medidorDaCasca({ forma: reta(10), parede: 2, inteira: true })([50, 0, -20]) < 0);
  ok("parede por posição", perto(medidorDaCasca({ forma: reta(10), parede: (z) => (z < 150 ? 2 : 4) })([50, 9, 200]), 3));
  // meia altura de 10 a 235 em 300 mm: inclinação 3/4 → parede 2 vira 2 · 5/4 = 2,5 no plano. Em z = 100, meia altura 85.
  const c = medidorDaCasca({ forma: reta(235), parede: 2 });
  ok("pele inclinada 3/4: parede 2 pede 2,5 no plano", perto(c([50, 84, 100]), 1.5) && perto(c([50, 82.5, 100]), 0), c([50, 84, 100]));
}
{
  const p = { ...(partesDoModelo("convencional").find((x) => x.nome === "Asa") as unknown as ParamAsa), incidencia: 5, inteira: true }, f = formaDaAsa(p), t = 1.2, medir = medidorDaCasca({ forma: f, parede: t, inteira: true });
  let pior = 0, dentro = true;
  for (const u of [0.1, 0.5, 0.9]) {
    const z = f.de + (f.ate - f.de) * u, s = secaoInterna(secaoDaAsa(f, z), t)!;
    // sem as pontas: no nariz `secaoInterna` põe o ponto no meio do vão (fica para dentro), e na fuga abre um vão mínimo
    for (const l of [s.ext, s.int]) for (let i = 1; i < 50; i++) for (const lado of [1, -1]) { const q = f.naPeca([...l[i], z]); pior = Math.max(pior, Math.abs(medir([q[0], q[1], lado * q[2]]))); }
    const m: V3 = [(s.ext[25][0] + s.int[25][0]) / 2, (s.ext[25][1] + s.int[25][1]) / 2, z], q = f.naPeca(m);
    dentro &&= medir(q) < -1 && medir([q[0], q[1], -q[2]]) < -1;
  }
  ok("asa do Convencional com incidência 5°: borda do oco da Estrutura mede 0, nas duas metades", pior < 1e-6 && dentro, pior);
}
{
  const f = formaDaFuselagem(partesDoModelo("convencional").find((x) => x.nome === "Fuselagem") as unknown as FeatureFuselagem), medir = medidorDaCasca({ forma: f, parede: 1.2 });
  let pior = 0, n = 0;
  for (let x = f.de + 1.2; x <= f.ate - 1.2; x += 1.37) for (const [z, y] of anelInterno(f, x, 1.2, 192) ?? []) { n++; pior = Math.max(pior, Math.abs(medir([x, y, z]))); }
  ok("fuselagem do Convencional: a reta entre anéis de 1 em 1 mm erra menos de 0,005 mm", n > 50000 && pior < 0.005, [n, pior]);
}
{
  const itens = montar(Array.from({ length: 60 }, (_, i) => ({ ...col(`c${i}`, { espelhar: true, pose: pose({ x: 200, y: 3 * i, z: 40, rx: i, ry: 2 * i, rz: 3 * i }) }), blocos: [bloco([25, 10, 6]), bloco([5, 14, 5], "corpo", [10, 5, 0]), bloco([30, 12, 8], "folga")] })));
  const a = performance.now(), n = colisoes(itens).length, b = performance.now(), m = foraDaCasca(itens, { forma: TUBO, parede: 2 }).length, c = performance.now();
  console.log(`     60 componentes espelhados: colisão ${(b - a).toFixed(0)} ms (${n} avisos), casca ${(c - b).toFixed(0)} ms (${m} avisos), nesta máquina`);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
