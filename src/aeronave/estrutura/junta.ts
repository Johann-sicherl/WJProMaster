// Junta desmontável da asa com a fuselagem (docs/funcional/estrutura-aeronave.md §10.10). Puro, sem malha.
//
//   const j = juntaDaAsa({ forma, pose, inteira }, { forma, pose }, { tubo, filete, folga, paredeAsa, paredeFuselagem });
//
// A meia asa começa no lado da fuselagem; um tubo reto, paralelo a Z, atravessa as duas; um parafuso por lado, também
// em Z, prende e trava o giro. Tudo sai para o lado +Z da aeronave: o outro é o espelho em Z = 0.
// Só diz se há lugar. Resistência não é medida.

import type { P2 } from "../../aerofolios/curva";
import { diametroNominal, familiaPorId, LISTA_COMPRIMENTOS } from "../../biblioteca/dados";
import type { Vec3 } from "../../model";
import { aplicarPose, desfazerPose, meiaLarguraEm } from "../fuselagem";
import type { Pose } from "../tipos";
import { secaoDaAsa, type FormaAsa, type FormaFuselagem } from "./forma";
import { aPele, dentroDaSecao, meioDaCorda } from "./posicoes";
import { ErroEstrutura, erroDaEstrutura, estruturaNeutra, mm } from "./regras";
import type { JuntaEstrutura } from "./tipos";

export const REGRAS_JUNTA = {
  /** quanto o tubo entra em cada meia asa, no mínimo (diâmetros): proporção nossa, não é resistência */
  entrada: 6,
  /** luva da fuselagem, de cada lado, medida no eixo (diâmetros do tubo). Conta, não ensaio: a 1 MPa de contato, Ø8 daria 96 N por lado */
  luva: 1.5,
  /** na fuselagem estreita a luva encurta: no máximo esta fração da meia largura */
  luvaNaLargura: 0.5,
  parafuso: {
    corda: 65,
    medidas: ["M3", "M2,5", "M2"],
    /** material somado à parede da fuselagem, por dentro, e fechamento da raiz da asa (mm) */
    reforco: 2,
    /** quanto a ponta passa da porca, no mínimo (mm) */
    sobra: 1,
    /** braço curto da chave sextavada, pela abertura entre faces (ISO 2936, mm) */
    braco: { 1.5: 14, 2: 16, 2.5: 18 } as Record<number, number>,
  },
} as const;

export interface AsaDaJunta { forma: FormaAsa; pose: Pose; inteira: boolean }
export interface FuselagemDaJunta { forma: FormaFuselagem; pose: Pose }
export interface MedidasDaJunta extends JuntaEstrutura {
  filete: number;
  /** mm: entre a raiz da asa e a fuselagem, e em volta do parafuso e da porca */
  folga: number;
  paredeAsa: number;
  paredeFuselagem: number;
}

export interface TuboDaJunta {
  diametro: number;
  furo: number;
  luva: number;
  /** eixo no sistema local da asa: vale em toda a envergadura */
  eixo: P2;
  /** ponta do eixo, na aeronave; a outra é o espelho */
  ponta: Vec3;
  comprimento: number;
  /** Z em que o eixo sai da fuselagem */
  lado: number;
  /** quanto entra em cada meia asa (mm) */
  entrada: number;
  /** menor distância do furo à pele da asa (mm) */
  pele: number;
}
export interface ParafusoDaJunta {
  medida: string;
  comprimento: number;
  /** eixo no sistema local da asa */
  eixo: P2;
  /** na aeronave: apoio da cabeça (dentro da fuselagem), apoio da porca (dentro da asa) e ponta */
  cabeca: Vec3;
  porca: Vec3;
  ponta: Vec3;
  furo: number;
  diametroDaCabeca: number;
  /** entre faces da porca */
  chaveDaPorca: number;
  alturaDaPorca: number;
  /** da cavidade da porca, do meio ao canto, já com a folga */
  raioDaCavidade: number;
  /** da cavidade da porca à pele da asa (mm) */
  pele: number;
  /** do apoio da cabeça até a cabeça do outro lado, e quanto pedem parafuso, cabeça e chave (mm) */
  vao: number;
  vaoPedido: number;
}
export interface Junta {
  /** Z em que cada ponto da seção (os de `secaoDaAsa`) cruza a pele da fuselagem; a raiz da asa fica `folga` além */
  lado: { ext: number[]; int: number[]; min: number; max: number; /** o mesmo Z num ponto (x, y) da asa, no sistema local dela; null = a reta não encontra a fuselagem */ em(p: P2): number | null };
  tubo: TuboDaJunta;
  parafuso: ParafusoDaJunta;
  avisos: string[];
}

type Fora = "por cima da fuselagem" | "por baixo da fuselagem" | "além do nariz da fuselagem" | "além da cauda da fuselagem";
const VOLTA = Array.from({ length: 24 }, (_, i): P2 => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)]);

/** Asa e fuselagem no mesmo lugar: leva pontos locais da asa à aeronave e lê a pele da fuselagem neles. */
function encontro(a: AsaDaJunta, f: FuselagemDaJunta) {
  const pele = f.forma.pele;
  const naAeronave = ([x, y]: P2, z: number): Vec3 => { const p = aplicarPose(a.pose, a.forma.naPeca([x, y, z])); return [p[0], p[1], Math.abs(p[2])]; };
  const naFuselagem = (p: P2) => desfazerPose(f.pose, naAeronave(p, 0));
  /** |Z| da pele na reta paralela a Z que passa por `p`; null = a reta não encontra a fuselagem */
  const largura = (p: P2) => { const [x, y] = naFuselagem(p); return meiaLarguraEm(pele, x, y); };
  const porOnde = (p: P2): Fora => {
    const [x, y] = naFuselagem(p);
    if (x < pele.x0) return "além do nariz da fuselagem";
    if (x > pele.x1) return "além da cauda da fuselagem";
    return y > pele.secaoEm(x).centroY ? "por cima da fuselagem" : "por baixo da fuselagem";
  };
  /** Z em que um ponto da asa, que anda com a envergadura, sai pelo lado. */
  const saida = (em: (z: number) => P2): { z: number } | { fora: Fora | "não sai" } => {
    const dentro = (z: number) => { const w = largura(em(z)); return w !== null && w >= z; };
    let { de, ate } = a.forma;
    if (!dentro(de)) return { fora: porOnde(em(de)) };
    if (dentro(ate)) return { fora: "não sai" };
    for (let i = 0; i < 40; i++) { const m = (de + ate) / 2; if (dentro(m)) de = m; else ate = m; }
    // saiu por cima, por baixo ou por uma ponta reta, e não pelo lado
    return largura(em(de))! - de > 0.05 ? { fora: porOnde(em(ate)) } : { z: de };
  };
  return { naAeronave, largura, saida };
}
type Encontro = ReturnType<typeof encontro>;

function ladoDaAsa(f: FormaAsa, e: Encontro): Junta["lado"] {
  const fora = new Set<string>(), n = f.ext[0].length;
  const linha = (l: "ext" | "int") => Array.from({ length: n }, (_, i) => {
    const s = e.saida((z) => secaoDaAsa(f, z)[l][i]);
    if ("z" in s) return s.z;
    fora.add(s.fora);
    return NaN;
  });
  const ext = linha("ext"), int = linha("int");
  if (fora.has("não sai")) throw new ErroEstrutura("A asa não sai da fuselagem: a meia envergadura acaba dentro dela.");
  if (fora.size) throw new ErroEstrutura(`A asa passa ${[...fora].join(" e ")}. A junta com tubo e parafuso só vale para a raiz inteira dentro da fuselagem: mude a posição da asa ou as seções da fuselagem.`);
  return { ext, int, min: Math.min(...ext, ...int), max: Math.max(...ext, ...int), em: e.largura };
}

function tuboDaJunta(f: FormaAsa, e: Encontro, m: MedidasDaJunta): TuboDaJunta {
  const t = m.tubo, furo = t.diametro + 2 * t.folga, luva = furo + 2 * m.filete, nome = `Tubo da junta: Ø${mm(t.diametro)} a ${t.corda} % da corda`;
  const meio = (z: number) => meioDaCorda(secaoDaAsa(f, z), t.corda), s = e.saida(meio);
  if (!("z" in s)) throw new ErroEstrutura(`${nome} não sai pelo lado da fuselagem.`);
  const a = meio(s.z), pedida = REGRAS_JUNTA.entrada * t.diametro;
  const tentar = (ate: number) => {
    const fim = f.de + ((f.ate - f.de) * ate) / 100;
    if (fim <= s.z) return null;
    const b = meio(fim), eixo: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // a asa em volta do furo já começa no ponto que sai primeiro da fuselagem
    const volta = [[0, 0] as P2, ...VOLTA].map(([c, d]) => e.largura([eixo[0] + (c * luva) / 2, eixo[1] + (d * luva) / 2])), lado = volta[0];
    if (lado === null || volta.includes(null)) return { eixo, fim, lado: lado ?? s.z, pele: -Infinity };
    const ini = Math.min(...(volta as number[])), n = Math.max(2, Math.ceil((fim - ini) / 5));
    const zs = [...Array.from({ length: n + 1 }, (_, i) => ini + ((fim - ini) * i) / n), ...f.z.filter((z) => z > ini && z < fim)];
    return { eixo, fim, lado, pele: Math.min(...zs.map((z) => { const c = secaoDaAsa(f, z); return (dentroDaSecao(eixo, c) ? 1 : -1) * aPele(eixo, c); })) - furo / 2 };
  };
  const cabe = (r: ReturnType<typeof tentar>) => r !== null && r.pele >= m.paredeAsa - 1e-9, entra = (r: ReturnType<typeof tentar>) => r !== null && r.fim - r.lado >= pedida - 1e-9;
  const r = tentar(t.ate);
  if (!r || (cabe(r) && !entra(r))) throw new ErroEstrutura(`${nome} entra ${mm(Math.max(0, r ? r.fim - r.lado : 0))} em cada meia asa e precisa de ${mm(pedida)} (${REGRAS_JUNTA.entrada} diâmetros). Aumente o alcance ou use um tubo mais fino.`);
  if (!cabe(r)) {
    let ate = Math.ceil(t.ate) - 1;
    while (ate > 0 && !cabe(tentar(ate))) ate--;
    throw new ErroEstrutura(`${nome}, reto, não cabe na asa ${ate > 0 && entra(tentar(ate)) ? `até ${t.ate} % da meia envergadura; cabe até ${ate} %. Diminua o alcance ou o diâmetro.` : `com os ${REGRAS_JUNTA.entrada} diâmetros de entrada. Use um tubo mais fino ou mude a posição na corda.`}`);
  }
  // dentro da fuselagem a luva precisa da parede dela em volta
  if (VOLTA.some(([c, d]) => e.largura([r.eixo[0] + c * (luva / 2 + m.paredeFuselagem), r.eixo[1] + d * (luva / 2 + m.paredeFuselagem)]) === null)) throw new ErroEstrutura(`${nome}: a luva de ${mm(luva)} não cabe dentro da fuselagem. Afaste a asa da borda dela ou use um tubo mais fino.`);
  return { diametro: t.diametro, furo, luva, eixo: r.eixo, ponta: e.naAeronave(r.eixo, r.fim), comprimento: 2 * r.fim, lado: r.lado, entrada: r.fim - r.lado, pele: r.pele };
}

function parafusoDaJunta(f: FormaAsa, e: Encontro, m: MedidasDaJunta, tubo: TuboDaJunta): ParafusoDaJunta {
  const R = REGRAS_JUNTA.parafuso, corda = m.cordaDoParafuso ?? R.corda, meio = (z: number) => meioDaCorda(secaoDaAsa(f, z), corda), s = e.saida(meio);
  if (!("z" in s)) throw new ErroEstrutura(`O parafuso da junta, a ${mm(corda).replace(" mm", " %")} da corda, não encontra o lado da fuselagem.`);
  const eixo = meio(s.z), motivos: string[] = [];
  /** a pele da fuselagem num disco em volta do eixo: a menor e a maior |Z| */
  const disco = (r: number) => { const w = [[0, 0] as P2, ...VOLTA].map(([c, d]) => e.largura([eixo[0] + c * r, eixo[1] + d * r])); return w.includes(null) ? null : [Math.min(...(w as number[])), Math.max(...(w as number[]))]; };
  for (const medida of R.medidas) {
    const allen = familiaPorId("iso4762")!.tamanhos.find((t) => t.tam === medida)!, porca = familiaPorId("iso4032")!.tamanhos.find((t) => t.tam === medida)!.cotas, { dk, k, s: chave, t: fundo } = allen.cotas;
    const rPorca = porca.s / Math.sqrt(3) + m.folga, naFus = disco(dk / 2 + m.paredeFuselagem), naAsa = disco(rPorca + m.paredeAsa), nao = (motivo: string) => motivos.push(`${medida}: ${motivo}`);
    if (!naFus || !naAsa) { nao("a cabeça ou a porca passa da borda da fuselagem"); continue; }
    const cabeca = naFus[0] - m.paredeFuselagem - R.reforco, apoio = naAsa[1] + m.folga + R.reforco, minimo = apoio - cabeca + porca.m + R.sobra;
    const comprimento = LISTA_COMPRIMENTOS.find((l) => l >= Math.max(minimo - 1e-9, allen.lmin!) && l <= allen.lmax!);
    if (!comprimento) { nao(`pede ${mm(minimo)} de comprimento e a maior medida é ${mm(allen.lmax!)}`); continue; }
    const ponta = cabeca + comprimento;
    if (ponta >= f.ate) { nao("a ponta passa da asa"); continue; }
    const pele = Math.min(...Array.from({ length: 9 }, (_, i) => { const c = secaoDaAsa(f, naAsa[0] + ((ponta - naAsa[0]) * i) / 8); return (dentroDaSecao(eixo, c) ? 1 : -1) * aPele(eixo, c); })) - rPorca;
    if (pele < m.paredeAsa - 1e-9) { nao(pele <= 0 ? "a cavidade da porca fura a pele da asa" : `a porca fica a ${mm(pele)} da pele da asa e precisa de ${mm(m.paredeAsa)}`); continue; }
    const d = Math.hypot(eixo[0] - tubo.eixo[0], eixo[1] - tubo.eixo[1]), longe = tubo.luva / 2 + Math.max(rPorca + m.filete, dk / 2 + m.folga);
    if (d < longe) { nao(`fica a ${mm(d)} do tubo e precisa de ${mm(longe)}`); continue; }
    const vao = 2 * cabeca - k, vaoPedido = comprimento + k + R.braco[chave] - fundo;
    if (vao < vaoPedido) { nao(`há ${mm(Math.max(0, vao))} dentro da fuselagem e o parafuso com a chave pede ${mm(vaoPedido)}`); continue; }
    return {
      medida, comprimento, eixo, cabeca: e.naAeronave(eixo, cabeca), porca: e.naAeronave(eixo, apoio), ponta: e.naAeronave(eixo, ponta),
      furo: diametroNominal(medida) + 2 * m.folga, diametroDaCabeca: dk, chaveDaPorca: porca.s, alturaDaPorca: porca.m, raioDaCavidade: rPorca, pele, vao, vaoPedido,
    };
  }
  throw new ErroEstrutura(`O parafuso da junta não cabe a ${corda} % da corda (${motivos.join("; ")}). Mude a posição dele na corda. Uma aeronave pequena pode ir inteira no transporte.`);
}

/** Junta das duas meias asas com a fuselagem. Lança `ErroEstrutura` com o motivo quando não dá. */
export function juntaDaAsa(asa: AsaDaJunta, fuselagem: FuselagemDaJunta | null, m: MedidasDaJunta): Junta {
  const recusar = (motivo: string) => { throw new ErroEstrutura(motivo); };
  if (!fuselagem) return recusar("Sem fuselagem não há junta desmontável: a asa voadora é uma peça só, e os tubos das duas meias asas fariam um V no meio.");
  const erro = erroDaEstrutura({ ...estruturaNeutra(), filete: m.filete, folga: m.folga, junta: m });
  if (erro) return recusar(erro);
  if (!asa.inteira) return recusar("A junta desmontável só vale para a asa inteira: esta é uma meia asa só.");
  const [o, z1] = [asa.forma.naPeca([0, 0, 0]), asa.forma.naPeca([0, 0, 1])], torta = (g: number) => Math.abs(g % 360) > 1e-9;
  if (torta(asa.pose.giro) || Math.abs(Math.abs(z1[2] - o[2]) - 1) > 1e-9) return recusar("A junta desmontável não vale para asa girada: a envergadura precisa seguir o eixo Z.");
  if (torta(fuselagem.pose.giro)) return recusar("A junta desmontável não vale para fuselagem girada.");
  if (Math.abs(asa.pose.z) > 1e-6) return recusar("A junta desmontável só vale para a asa no meio da aeronave (Z = 0).");
  if (Math.abs(fuselagem.pose.z) > 1e-6) return recusar("A junta desmontável só vale para a fuselagem no meio da aeronave (Z = 0).");
  const e = encontro(asa, fuselagem), lado = ladoDaAsa(asa.forma, e), tubo = tuboDaJunta(asa.forma, e, m), parafuso = parafusoDaJunta(asa.forma, e, m, tubo);
  return { lado, tubo, parafuso, avisos: ["A fuselagem precisa de uma abertura para alcançar os parafusos com a chave.", "Resistência da junta não medida: ensaie antes de voar."] };
}
