// E5g: amparo e componente respeitam a junta da asa com a fuselagem (docs/funcional/estrutura-aeronave.md §10.11). Do plano
// ao STL relido, no convencional de 1000 com a junta de fábrica. As fichas são FICTÍCIAS. O tubo, o parafuso e o vão da
// chave são refeitos aqui com cilindros à parte. Rodar: pnpm exec tsx scripts/teste-amparo-junta.ts
import { createHash } from "node:crypto";
import { REGRAS_AMPARO } from "../src/aeronave/estrutura/amparo/regras";
import { planejarAmparos } from "../src/aeronave/estrutura/amparo/plano";
import type { ComponenteAmparado } from "../src/aeronave/estrutura/amparo/tipos";
import { unirAmparos } from "../src/aeronave/estrutura/amparo/unir";
import { formaDaAsa, formaDaFuselagem, type FormaAsa } from "../src/aeronave/estrutura/forma";
import { malhaDaFuselagem } from "../src/aeronave/estrutura/fuselagem";
import { juntaDaAsa } from "../src/aeronave/estrutura/junta";
import { abrirMalha, conferir, lerStl, paraStl, type M } from "../src/aeronave/estrutura/malha";
import { planejarParte, planoDaFuselagemComJunta, type PlanoDaParte } from "../src/aeronave/estrutura/plano";
import * as regras from "../src/aeronave/estrutura/regras";
import { partesDoModelo, type ParamAsa } from "../src/aeronave/modelos";
import type { FeatureFuselagem, Pose } from "../src/aeronave/tipos";
import { receitaDa } from "../src/componentes/geradores/registro";
import { lugarDaPose, type PoseLivre } from "../src/componentes/lugar";
import { ehReceita } from "../src/componentes/receita";
import type { Ficha } from "../src/model";

let falhas = 0;
const ok = (nome: string, v: boolean, extra: unknown = "") => { if (!v) falhas++; console.log(`${v ? "ok  " : "FALHA"} ${nome}${v || extra === "" ? "" : ` ${JSON.stringify(extra)}`}`); };
const ficha = (id: string, categoria: string, forma: string, m: Record<string, number | string>): Ficha => ({
  id, categoria, forma, fabricante: "Fábrica de Teste", modelo: "FICTICIO", estado: "rascunho", revisao: 1, origem: "propria",
  fontes: [{ id: 1, especie: "medicao", titulo: "FICTÍCIO", data: "2026-12-28", oficial: false }], p: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { v, f: 1, t: "medido" }])),
}) as unknown as Ficha;
const FICHAS = {
  bateria: ficha("BATERIA", "bateria", "caixa", { comprimento: 100, largura: 34, altura: 25, massa: 180, celulas: 3 }),
  esc: ficha("ESC", "esc", "caixa", { comprimento: 50, largura: 25, altura: 10 }),
  servo: ficha("SERVO", "servo", "asa", { comprimento: 23, largura: 12, altura: 22, comprimentoComAbas: 32, abaEspessura: 2, abaAltura: 16, furosEntreX: 28, furosEntreZ: 0, furoDiametro: 2, eixoBorda: 6, alturaComEixo: 26, estriasDiametro: 4 }),
  motor: ficha("MOTOR", "motorEletrico", "outrunner", { diametro: 35, comprimento: 50, comprimentoCarcaca: 36, eixoDiametro: 5, furosPcd: 25, furosQuantidade: 4, rosca: "M3", livreAtras: 8 }),
};
type Peca = keyof typeof FICHAS;
type Caso = [Peca, Partial<PoseLivre>];
const comp = ([f, pose]: Caso, id = f as string): ComponenteAmparado => {
  const r = receitaDa(FICHAS[f]);
  if (!ehReceita(r)) throw new Error(r.falta.join());
  return { componente: id, lado: "original", nome: id, ficha: FICHAS[f], apoio: r.apoio, lugar: lugarDaPose({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...pose }) };
};

const modelo = (envergadura: number) => { const l = partesDoModelo("convencional", { envergadura }); return { FUS: l.find((p) => p.tipo === "fuselagem") as FeatureFuselagem, ASA: l.find((p) => p.tipo === "asa") as ParamAsa & { pose: Pose; inteira?: boolean } }; };
const M1000 = modelo(1000);
const E = { ...regras.estruturaNeutra(), paredes: 2 as const, junta: regras.juntaPadrao() }, parede = 2 * E.filete, LINHA = regras.estruturaDaPartePadrao("fus");
const k = await abrirMalha();
const montar = (sobe = 0, linha = LINHA, { FUS, ASA } = M1000, diametro = 8) => {
  const forma = formaDaFuselagem(FUS), j = juntaDaAsa({ forma: formaDaAsa(ASA) as FormaAsa, pose: { ...ASA.pose, y: ASA.pose.y + sobe }, inteira: !!ASA.inteira }, { forma, pose: FUS.pose } as Parameters<typeof juntaDaAsa>[1], { tubo: { ...E.junta.tubo, diametro }, filete: E.filete, folga: E.folga, paredeAsa: parede, paredeFuselagem: parede });
  return { j, plano: planoDaFuselagemComJunta(E, linha, forma, j, FUS.pose) };
};

interface Cena { plano: PlanoDaParte; inteira: M; tubo: M; parafusos: M; chave: M; luvas: M; antes: number }
/** As peças da junta, sem usar a conta da E5g: o tubo de lado a lado, os dois parafusos, e a cabeça com a chave no vão pedido. */
const cenaDe = (...como: Parameters<typeof montar>): Cena => {
  const { j, plano } = montar(...como), inteira = malhaDaFuselagem(k, plano), [x, y] = j.tubo.ponta, [u, v, z] = j.parafuso.cabeca.map((q, i) => (i === 2 ? Math.abs(q) : q));
  const dos2 = (a: number, b: number, r: number) => k.unir([k.cilindro([u, v, a], [u, v, b], r), k.cilindro([u, v, -b], [u, v, -a], r)]);
  // o que há de material em volta do tubo: a luva inteira, medida na fuselagem sem amparo
  const luvas = k.cilindro([x, y, -80], [x, y, 80], j.tubo.luva / 2);
  return { plano, inteira, tubo: k.cilindro([x, y, -80], [x, y, 80], j.tubo.diametro / 2), parafusos: dos2(z - 1, z + 20, Number(j.parafuso.medida.replace(/^M/, "").replace(",", ".")) / 2), chave: dos2(z - j.parafuso.vaoPedido, z, j.parafuso.diametroDaCabeca / 2), luvas, antes: k.interferencia(inteira, luvas) };
};
const cena = cenaDe();
const unir = (cs: ComponenteAmparado[], c = cena, linha = LINHA) => unirAmparos(k, E, linha, c.plano, c.inteira, cs, []);
type Saiu = ReturnType<typeof unir>;
const soltar = (u: Saiu) => { u.corpo?.delete(); for (const p of u.placas) p.placa.delete(); };
/** mm³ da peça final, relida do STL, dentro do tubo, dos parafusos e do vão da chave; e o que a luva perdeu. */
const medir = (corpo: M, c = cena) => k.escopo((g) => {
  const lida = lerStl(paraStl(corpo)), m = g(k.deMalha(lida)), q = conferir(lida, { eixo: 0 });
  return { tapa: [c.tubo, c.parafusos, c.chave].map((x) => +k.interferencia(m, x).toFixed(3)), luva: +(c.antes - k.interferencia(m, c.luvas)).toFixed(2), abertas: q.abertas, pedacos: q.pedacos };
});
const limpa = (m: ReturnType<typeof medir>) => m.tapa.every((v) => v === 0) && Math.abs(m.luva) < 0.1 && !m.abertas && m.pedacos === 1;
const NOMES = { "para o nariz": ["x", -1], "para a cauda": ["x", 1], "para cima": ["y", 1], "para baixo": ["y", -1] } as const;
const saidas = (motivo: string) => [...motivo.matchAll(/([\d,]+) mm (para (?:o nariz|a cauda|cima|baixo))/g)].map(([, v, n]) => ({ n, v: Number(v.replace(",", ".")), eixo: NOMES[n as keyof typeof NOMES][0], s: NOMES[n as keyof typeof NOMES][1] }));
const andar = ([f, p]: Caso, eixo: "x" | "y", t: number): Caso => [f, { ...p, [eixo]: (p[eixo] ?? 0) + t }];

console.log("--- 1. recusa no plano e na malha, e a medida dita serve");
{
  ok("a fuselagem sem amparo está livre", limpa(medir(cena.inteira)), medir(cena.inteira));
  const casos: [Caso, "plano" | "malha", RegExp][] = [
    [["bateria", { x: 92 }], "plano", /^O lugar do componente, com a folga, cai no caminho do tubo/],
    [["bateria", { x: 130, y: -25 }], "plano", /^O lugar do componente, com a folga, cai no caminho do parafuso/],
    [["servo", { x: 60, z: 30 }], "plano", /caminho do tubo/],
    [["servo", { x: 130, z: 30 }], "plano", /caminho do parafuso .* e da chave/],
    [["esc", { x: 92, y: 5 }], "malha", /^O amparo cai no caminho do tubo/],
    [["servo", { x: 80, z: 30 }], "malha", /^O amparo cai no caminho do tubo/],
    [["servo", { x: 150, z: 30 }], "malha", /^O amparo cai no caminho do parafuso .* e da chave/],
    [["esc", { x: 90, y: 4, rz: 20 }], "plano", /junta da asa/],
    [["motor", { x: 20 }], "plano", /caminho do tubo/],
    [["motor", { x: -40 }], "malha", /caminho por onde a placa da parede de fogo entra por trás cai no lugar da luva/],
  ];
  for (const [caso, onde, texto] of casos) {
    const nome = JSON.stringify(caso), noPlano = planejarAmparos(E, LINHA, cena.plano, [comp(caso)]).falhas.length > 0, u = unir([comp(caso)]), motivo = u.falhas[0]?.motivo ?? "", l = saidas(motivo);
    ok(`${nome}: recusado (${onde}), com motivo e medida`, !u.corpo && u.falhas.length === 1 && texto.test(motivo) && l.length > 0 && noPlano === (onde === "plano"), { motivo, noPlano });
    soltar(u);
    for (const { n, v, eixo, s } of l) {
      const w = unir([comp(andar(caso, eixo, s * v))]), m = w.corpo && medir(w.corpo);
      ok(`${nome}: ${v} mm ${n} e a junta fica livre no STL`, !!m && limpa(m), m ?? w.falhas);
      soltar(w);
    }
  }
}

console.log("--- 2. encostado no limite");
{
  // bateria de 25 de altura, com a folga em cima, por baixo do furo do tubo; estreita, ela não chega às luvas
  const { j } = montar(), limite = j.tubo.ponta[1] - j.tubo.furo / 2 - 25 - REGRAS_AMPARO.folga.bandejaBateria;
  const dentro = unir([comp(["bateria", { x: 92, y: limite + 0.1 }])]), fora = unir([comp(["bateria", { x: 92, y: limite - 0.01 }])]);
  ok("0,1 mm para dentro do caminho do tubo: recusado", !dentro.corpo && /junta da asa/.test(dentro.falhas[0]?.motivo), dentro.falhas);
  ok("0,01 mm antes dele: aceito, com o furo livre e a luva inteira", !!fora.corpo && !fora.falhas.length && limpa(medir(fora.corpo)), fora.corpo ? medir(fora.corpo) : fora.falhas);
  const dita = saidas(unir([comp(["bateria", { x: 92 }])]).falhas[0].motivo).find((x) => x.n === "para baixo")!;
  ok("a medida dita não passa de 1 mm da exata", dita.v >= -limite - 0.01 && dita.v <= -limite + 1, [dita.v, -limite]);
  soltar(dentro); soltar(fora);
}

console.log("--- 3. a medida enxerga o defeito: sem a junta no plano, como antes da E5g");
for (const [caso, q] of [[["esc", { x: 92, y: 5 }], "tubo"], [["servo", { x: 130, z: 30 }], "parafuso"], [["motor", { x: 0 }], "luva"]] as [Caso, string][]) {
  const u = unirAmparos(k, E, LINHA, { ...cena.plano, recebe: undefined }, cena.inteira, [comp(caso)], []), m = medir(u.corpo!);
  ok(`${JSON.stringify(caso)}: tapava ou cortava (${q})`, q === "tubo" ? m.tapa[0] > 100 : q === "parafuso" ? m.tapa[2] > 10 : m.luva > 50, m);
  soltar(u);
}

console.log("--- 4. motor, cortes e vizinhos");
{
  const u = unir([comp(["motor", { x: -60 }])]), t = cena.plano.recebe!.tubo, a = u.prontos[0];
  ok("motor longe da junta: há um corte entre a placa e a luva, e ela sai inteira", !!u.corpo && u.plano.cortes.some((c) => c > a.faixa[1] && c < t.eixo[0] - t.luva) && limpa(medir(u.corpo)), [u.falhas, u.plano.cortes]);
  soltar(u);
  // convencional de 600, com tubo de 6: cabem na mesma peça a placa e a junta, e o corte à mão fica depois delas
  const m600 = modelo(600), aMao = (l: number[]) => ({ ...LINHA, cortes: l.map((valor, i) => ({ id: i + 1, modo: "mm" as const, valor })) }), l1 = aMao([222, 400]), c1 = cenaDe(0, l1, m600, 6), caso: Caso = ["motor", { x: -15, ry: 180 }];
  const auto = cenaDe(0, LINHA, m600, 6), z = unir([comp(["motor", { x: -30, ry: 180 }])], auto), faixa = z.prontos[0]?.faixa, luva = auto.plano.recebe!.tubo;
  ok("no automático, o corte vai para entre a placa e a junta", !!z.corpo && z.plano.cortes.some((c) => c > faixa[1] && c < luva.eixo[0] - luva.luva) && limpa(medir(z.corpo, auto)), [z.falhas, z.plano.cortes, auto.plano.cortes]);
  soltar(z);
  for (const [quem, forma] of [[caso, /Leve o componente [\d,]+ mm para o nariz e faça um corte à mão entre/], [["motor", { x: -30, ry: 180 }], /\. Faça um corte à mão entre/]] as [Caso, RegExp][]) {
    const v = unir([comp(quem)], c1, l1), motivo = v.falhas[0]?.motivo ?? "", [, de, ate] = (motivo.match(/corte à mão entre ([\d,]+) mm e ([\d,]+) mm do começo/) ?? []).map((x) => Number(x.replace(",", ".")));
    ok(`${JSON.stringify(quem)}, corte à mão longe: recusa e diz onde cortar`, !v.corpo && ate >= de && forma.test(motivo), motivo);
    soltar(v);
    if (!(ate >= de)) continue;
    const l2 = aMao([(de + ate) / 2, 222, 400]), w = unir([comp(andar(quem, "x", -(saidas(motivo)[0]?.v ?? 0)))], cenaDe(0, l2, m600, 6), l2);
    ok("com o corte à mão ali, o motor entra", !!w.corpo && !w.falhas.length && limpa(medir(w.corpo, c1)), w.falhas);
    soltar(w);
  }

  const bom: Caso = ["bateria", { x: 250, y: -10 }], so = unir([comp(bom)]), com = unir([comp(bom), comp(["servo", { x: 60, z: 30 }])]), sha = (x: Saiu) => createHash("sha256").update(Buffer.from(paraStl(x.corpo!))).digest("hex");
  ok("a recusa de um não mexe no outro: mesma malha, byte a byte", com.falhas.length === 1 && com.falhas[0].componente === "servo" && sha(so) === sha(com), com.falhas);
  soltar(so); soltar(com);
}

console.log("--- 5. asa fora do meio da altura");
{
  const alta = cenaDe(15), caso: Caso = ["bateria", { x: 92, y: 5 }], u = unir([comp(caso)], alta), l = saidas(u.falhas[0]?.motivo ?? "");
  ok("recusado, com medida", !u.corpo && l.length > 0, u.falhas);
  for (const { n, v, eixo, s } of l) { const w = unir([comp(andar(caso, eixo, s * v))], alta), m = w.corpo && medir(w.corpo, alta); ok(`${v} mm ${n} serve`, !!m && limpa(m), m ?? w.falhas); soltar(w); }
}

console.log("--- 6. sem junta, igual a antes da E5g (SHA-256 do STL e do plano, código de 3ff9464)");
{
  const plano = planejarParte(E, LINHA, formaDaFuselagem(M1000.FUS)), inteira = malhaDaFuselagem(k, plano), sha = (b: ArrayBuffer | string) => createHash("sha256").update(typeof b === "string" ? b : Buffer.from(b)).digest("hex").slice(0, 16);
  for (const [l, esperado] of ANTES()) {
    const u = unirAmparos(k, E, LINHA, plano, inteira, l.map((c, i) => comp(c, `c${i}`)), []), agora = sha(paraStl(u.corpo!));
    ok(`${JSON.stringify(l)}`, agora === esperado && !u.falhas.length, agora);
    soltar(u);
  }
}
function ANTES(): [Caso[], string][] {
  return [[[["bateria", { x: 92 }]], "23beb23eb1f9f423"], [[["esc", { x: 92, y: 5 }]], "cc9e28ea2d14239c"], [[["servo", { x: 130, z: 30 }]], "7ec72261afb96cd7"], [[["motor", { x: 0 }]], "4c15d808bded05df"], [[["motor", { x: -150 }], ["bateria", { x: 170, y: -30 }]], "d16ef1f7ba914af0"]];
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
