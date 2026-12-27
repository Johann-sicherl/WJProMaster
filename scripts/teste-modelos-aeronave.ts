// Aeronave, pontos de partida e tipos de cauda (docs/funcional/aeronave.md §4.3 e §6, parte pura da A9):
// partes válidas, simetria, cauda atrás da asa, T apoiada na ponta da deriva, volumes de cauda na faixa da fonte,
// troca de cauda sem mudar asa nem fuselagem, e escala com a envergadura. Sem kernel.
import {
  areaDaParte, partesDoModelo, PONTOS_DE_PARTIDA, TIPOS_CAUDA, trocarCauda, volumesDeCauda, VOLUME_CAUDA,
  type Parte, type ParteAsa, type ParteFuselagem, type TipoCauda,
} from "../src/aeronave/modelos";
import { conferirTabela, montarAsa, valoresAsa } from "../src/aerofolios/asa";
import { erroSecoes, superficieFuselagem } from "../src/aeronave/fuselagem";

let falhas = 0;
function verdade(nome: string, v: boolean, extra = "") {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome}${extra ? ` ${extra}` : ""}`);
}
const json = (v: unknown) => JSON.stringify(v);
const asas = (p: Parte[]) => p.filter((x): x is ParteAsa => x.tipo === "asa");
const fus = (p: Parte[]) => p.filter((x): x is ParteFuselagem => x.tipo === "fuselagem");
const papel = (p: Parte[], n: string) => asas(p).find((x) => x.papel === n)!;
const perto = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;
const quarto = (p: ParteAsa, k: 0 | 1) => p.pose!.x + p.estacoes[k].recuo + p.estacoes[k].corda / 4;

function valida(nome: string, partes: Parte[]) {
  let erro = "";
  for (const a of asas(partes)) {
    const e = conferirTabela(a);
    if (e) erro = `${a.nome}: ${e}`;
    else try { montarAsa(a); } catch (x) { erro = `${a.nome}: ${(x as Error).message}`; }
    // com pose, "vertical" desligado; meia asa repetida só com inteira = false; a asa fica no plano de simetria
    if (a.vertical || (a.espelhar && a.inteira) || !a.pose) erro = `${a.nome}: vertical/espelhar/pose`;
    if (a.mesclar) erro = `${a.nome}: mesclada, não ficaria em corpo separado`;
    if (a.inteira && a.pose!.z) erro = `${a.nome}: asa inteira fora do centro`;
    // peça fora do plano de simetria tem de ser repetida
    if (a.pose!.z && !a.espelhar) erro = `${a.nome}: sem o par`;
    if (a.papel !== "asa" && a.pose!.giro && !(a.inteira === false)) erro = `${a.nome}: giro com asa inteira`;
  }
  for (const f of fus(partes)) {
    // as recusas e a pele do motor da fuselagem (A3)
    const motivo = erroSecoes(f.secoes);
    if (motivo) erro = `${f.nome}: ${motivo}`;
    else if (!superficieFuselagem({ ...f, id: "f", suprimida: false, aeronave: "a" })) erro = `${f.nome}: sem superfície`;
    if (!!f.pose.z !== f.espelhar) erro = `${f.nome}: sem o par`;
  }
  verdade(`${nome}: partes válidas e simétricas`, !erro, erro);
}

for (const [tipo] of PONTOS_DE_PARTIDA) {
  const p = partesDoModelo(tipo);
  valida(tipo, p);
  if (tipo === "vazio") verdade("vazio não tem partes", p.length === 0);
  if (tipo === "asaVoadora") verdade("asa voadora: só a asa, perfil reflexo", p.length === 1 && asas(p)[0].perfis[0].nome === "NACA 23112");
}

const base = partesDoModelo("convencional");
{
  const asa = papel(base, "asa"), v = valoresAsa(asa);
  verdade("asa: 1000 de envergadura, cordas 200 → 120, recuo 20", perto(v.envergadura, 1000) && asa.estacoes[0].corda === 200 && asa.estacoes[1].corda === 120 && perto(asa.estacoes[1].recuo, 20));
}

function conferirCauda(tipo: TipoCauda, p: Parte[]) {
  const asa = papel(p, "asa"), v = volumesDeCauda(p)!, q = valoresAsa(asa);
  const x = q.quartoMedia[0];
  verdade(`${tipo}: cauda atrás da asa`, asas(p).filter((a) => a !== asa).every((a) => a.pose!.x > asa.estacoes[0].corda));
  const dentro = (n: number, f: readonly [number, number]) => n >= f[0] - 1e-3 && n <= f[1] + 1e-3;
  verdade(`${tipo}: volumes na faixa e no alvo`, dentro(v.vh, VOLUME_CAUDA.faixaVh) && dentro(v.vv, VOLUME_CAUDA.faixaVv) && perto(v.vh, VOLUME_CAUDA.vh, 0.005) && perto(v.vv, VOLUME_CAUDA.vv, 0.0005), `(Vh ${v.vh.toFixed(3)}, Vv ${v.vv.toFixed(4)}, x ${x.toFixed(1)})`);
}

for (const [tipo] of TIPOS_CAUDA) {
  const { partes, avisos } = trocarCauda(base, tipo);
  valida(tipo, partes);
  conferirCauda(tipo, partes);
  verdade(`${tipo}: asa e fuselagem iguais (os mesmos objetos)`, papel(partes, "asa") === papel(base, "asa") && fus(partes).find((f) => !f.espelhar) === fus(base)[0]);
  verdade(`${tipo}: sem aviso`, !avisos.length, avisos.join(" | "));
  if (tipo === "v" || tipo === "vInvertido") {
    // fuselagem que acaba na fuga do estabilizador (a de fábrica até 27/12/2026): a fuga da raiz do V passa da ponta
    const curta = base.map((p) => (p.tipo === "fuselagem" ? { ...p, secoes: p.secoes.map((s, i, l) => (i === l.length - 1 ? { ...s, x: 612.05 } : s)) } : p)), t = trocarCauda(curta, tipo);
    const c = papel(partes, "v"), fuga = c.pose!.x + c.estacoes[0].corda;
    verdade(`${tipo}: a fuga da raiz cabe na fuselagem de fábrica`, perto(fuga, 626.11, 0.05) && fuga < fus(base)[0].secoes.at(-1)!.x, `(${fuga.toFixed(2)} mm)`);
    verdade(`${tipo}: com a fuselagem até 612,05 mm, avisa que a fuga passa da ponta`, t.avisos.length === 1 && /fuga da raiz da cauda passa 14,1 mm/.test(t.avisos[0]), t.avisos.join(" | "));
  }
  if (tipo === "t") {
    const h = papel(partes, "estabilizador"), d = papel(partes, "deriva");
    verdade("T: estabilizador na ponta da deriva", perto(h.pose!.y, d.pose!.y + d.estacoes[1].posicao) && perto(quarto(h, 0), quarto(d, 1)) && d.pose!.giro === 90);
  }
  if (tipo === "cruciforme") {
    const h = papel(partes, "estabilizador"), d = papel(partes, "deriva");
    verdade("cruciforme: a meia altura da deriva", perto(h.pose!.y, d.pose!.y + d.estacoes[1].posicao / 2));
  }
  if (tipo === "v" || tipo === "vInvertido") {
    const c = papel(partes, "v"), sh = areaDaParte(papel(base, "estabilizador")), sv = areaDaParte(papel(base, "deriva"));
    const giro = (Math.atan(Math.sqrt(sv / sh)) * 180) / Math.PI;
    verdade(`${tipo}: meia asa espelhada, área Sh + Sv e giro atan√(Sv/Sh)`, asas(partes).length === 2 && c.espelhar === true && c.inteira === false && perto(areaDaParte(c), sh + sv, 30) && perto(c.pose!.giro, (tipo === "v" ? 1 : -1) * giro, 0.05), `(${c.pose!.giro}°)`);
  }
  if (tipo === "h") {
    const h = papel(partes, "estabilizador"), d = papel(partes, "deriva");
    verdade("H: derivas nas pontas do estabilizador, centradas nele", d.espelhar === true && perto(d.pose!.z, h.estacoes[1].posicao) && perto(d.pose!.y + d.estacoes[1].posicao / 2, h.pose!.y));
  }
  if (tipo === "sobreBooms") {
    const h = papel(partes, "estabilizador"), d = papel(partes, "deriva"), b = fus(partes).find((f) => f.espelhar)!;
    const fim = b.secoes.at(-1)!.x;
    verdade("booms: estabilizador de um ao outro, derivas em cima e booms até a cauda", perto(h.estacoes[1].posicao, b.pose.z) && perto(d.pose!.z, b.pose.z) && fim >= h.pose!.x + h.estacoes[0].corda - 0.05);
    const volta = trocarCauda(partes, "convencional");
    verdade("sair dos booms tira só os booms", fus(volta.partes).length === 1 && !volta.avisos.length);
  }
}

// convencional: 0,25 corda além da fuga do estabilizador; a cauda em T, que não tem carenagem ali, acaba na fuga
for (const envergadura of [250, 1000, 2000]) {
  const p = partesDoModelo("convencional", { envergadura }), h = papel(p, "estabilizador"), corda = h.estacoes[0].corda, fuga = h.pose!.x + corda;
  const fim = fus(p)[0].secoes.at(-1)!.x, t = fus(partesDoModelo("caudaT", { envergadura }))[0].secoes.at(-1)!.x;
  verdade(`convencional de fábrica, ${envergadura} mm: fuselagem vai 0,25 corda além da fuga do estabilizador; a da cauda em T acaba nela`, perto(fim, fuga + 0.25 * corda, 0.02) && perto(t, fuga, 0.02), `(${fim} e ${t} mm)`);
}

// ponto de partida em V: alonga mais, até além da fuga da raiz do V
for (const envergadura of [250, 1000, 2000]) {
  const p = partesDoModelo("caudaV", { envergadura }), f = fus(p)[0], c = papel(p, "v");
  const fim = f.secoes.at(-1)!.x, corda = c.estacoes[0].corda, conv = fus(partesDoModelo("convencional", { envergadura }))[0];
  verdade(`cauda em V de fábrica, ${envergadura} mm: fuselagem vai 0,25 corda além da fuga da raiz, com o mesmo nariz`, perto(fim, c.pose!.x + 1.25 * corda, 0.02) && fim > conv.secoes.at(-1)!.x && f.secoes[0].x === conv.secoes[0].x, `(${fim} mm; convencional ${conv.secoes.at(-1)!.x})`);
  const t = trocarCauda(p, "vInvertido"), volta = trocarCauda(p, "convencional");
  verdade(`cauda em V de fábrica, ${envergadura} mm: trocar a cauda não muda a fuselagem nem avisa`, fus(t.partes)[0] === f && !t.avisos.length && fus(volta.partes)[0] === f && !volta.avisos.length);
}

// dois booms: fuselagem curta; trocar para convencional avisa e não a alonga
{
  const p = partesDoModelo("doisBooms");
  conferirCauda("sobreBooms", p);
  const { partes, avisos } = trocarCauda(p, "convencional");
  verdade("dois booms → convencional: fuselagem igual, booms saem e há aviso", fus(partes).length === 1 && fus(partes)[0] === fus(p)[0] && avisos.some((a) => a.includes("termina antes")), avisos.join(" | "));
  const b = fus(p).find((f) => f.espelhar)!;
  b.secoes[1].largura = 40;
  verdade("booms editados ficam ao trocar para sobre booms", trocarCauda(p, "sobreBooms").partes.includes(b));
}

// edições: asa, segunda fuselagem, id, nome, perfil e superfícies da cauda
{
  const p = partesDoModelo("convencional").map((x, i) => ({ ...x, id: `p${i}`, aeronave: "a1" }));
  const asa = p.find((x) => x.tipo === "asa" && x.papel === "asa") as ParteAsa & { id: string };
  asa.estacoes[1].posicao = 700;
  const h = p.find((x) => x.tipo === "asa" && x.papel === "estabilizador") as ParteAsa & { id: string };
  h.nome = "Meu profundor";
  h.ponta = "arredondada";
  h.superficies = [{ id: 1, tipo: "profundor", de: 0, ate: 100, corda: 30, folga: 0.5, deflexao: 0, ladoOposto: "igual" }];
  h.perfis[0].nome = "Meu perfil";
  const segunda = { ...(fus(p)[0]), id: "f2", nome: "Cabine", pose: { x: 0, y: 80, z: 0, giro: 0 } };
  const antes = json([asa, segunda]);
  const { partes } = trocarCauda([...p, segunda], "t");
  const nova = papel(partes, "estabilizador") as ParteAsa & { id?: string; aeronave?: string };
  verdade("asa editada e segunda fuselagem não mudam", json([partes.find((x) => x === asa), partes.find((x) => x === segunda)]) === antes);
  verdade("estabilizador mantém id, grupo, nome, ponta, superfícies e perfil", nova.id === h.id && nova.aeronave === "a1" && nova.nome === "Meu profundor" && nova.ponta === "arredondada" && nova.superficies?.length === 1 && nova.perfis[0].nome === "Meu perfil");
  const v = volumesDeCauda(partes)!;
  verdade("a cauda nova segue a asa editada", perto(v.vh, VOLUME_CAUDA.vh, 0.005) && perto(v.vv, VOLUME_CAUDA.vv, 0.0005));
  const emV = trocarCauda(partes, "v").partes;
  verdade("parte nova entra no mesmo grupo", (papel(emV, "v") as ParteAsa).aeronave === "a1");
}

verdade("sem asa: nada muda e avisa", trocarCauda([], "t").avisos.length === 1 && trocarCauda([], "t").partes.length === 0);

// escala: tudo proporcional à envergadura (menos a fuga mínima, que é da impressão)
for (const tipo of ["convencional", "caudaT", "caudaV", "doisBooms", "asaVoadora"] as const) {
  const a = partesDoModelo(tipo), b = partesDoModelo(tipo, { envergadura: 2000 });
  const medidas = (p: Parte[]) => p.flatMap((x) => (x.tipo === "asa"
    ? [x.pose!.x, x.pose!.y, x.pose!.z, ...x.estacoes.flatMap((e) => [e.corda, e.posicao, e.recuo])]
    : [x.pose.y, x.pose.z, ...x.secoes.flatMap((s) => [s.x, s.altura, s.largura])]));
  const ma = medidas(a), mb = medidas(b);
  const pior = Math.max(...ma.map((v, i) => Math.abs(mb[i] - 2 * v)));
  verdade(`${tipo}: dobrar a envergadura dobra as medidas`, ma.length === mb.length && pior < 0.1, `(pior ${pior.toFixed(3)} mm)`);
  valida(`${tipo} 2 m`, b);
}
valida("pequeno (250 mm)", partesDoModelo("convencional", { envergadura: 250 }));
verdade("cordas próprias valem", papel(partesDoModelo("convencional", { cordaRaiz: 150, cordaPonta: 150 }), "asa").estacoes[1].corda === 150);

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
