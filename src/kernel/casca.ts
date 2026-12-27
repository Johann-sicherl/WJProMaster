// Casca (docs/funcional/features.md §10): esvazia só o corpo da face escolhida e confere o resultado (volume, validade
// e espessura medida), porque o kernel às vezes devolve calado a peça cheia, um sólido aberto ou uma parede fina.
import { basicFaceExtrusion, DistanceQuery, getOC, makeOffset, makeVertex, Vector, type Face, type Shape3D } from "replicad";
import { verificar, volumeFino } from "./avaliar";
import { juntar } from "./partes";
import { cortarSolido } from "./booleanas";

type V3 = [number, number, number];
type ComSolidos = { solids: Shape3D[] };
interface Superficie { Cylinder(): { Radius(): number }; Sphere(): { Radius(): number }; delete(): void }
interface Nucleo { BRepAdaptor_Surface: new (f: unknown, restrita: boolean) => Superficie }
interface Medidor { PointOnShape1(n: number): { X(): number; Y(): number; Z(): number } }

const num = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
/** Diferença aceita entre a parede medida e a pedida (as superfícies livres são aproximadas pelo kernel). */
const folgaDe = (t: number) => Math.max(2e-3, 0.01 * t);
/** Pontos medidos no máximo: o tempo da conferência não cresce com o número de faces. */
const MAX_PONTOS = 48;

/** Ponto e normal (para fora do material) numa posição da face; nulo se cair fora do contorno dela. */
function pontoEm(f: Face, u: number, v: number): { p: V3; n: V3 } | null {
  const q = f.pointOnSurface(u, v) as Vector, p = q.toTuple() as V3;
  if (new DistanceQuery(f as unknown as Shape3D).distanceTo(makeVertex(p)) > 1e-4) return null;
  return { p, n: f.normalAt(q).normalized().toTuple() as V3 };
}

/**
 * Menor raio arredondado que a parede come: convexo na casca para dentro, côncavo na para fora. Só roda depois de uma
 * falha, para dizer o motivo certo.
 */
function menorRaio(faces: Face[], paraFora: boolean): number | null {
  let menor: number | null = null;
  for (const f of faces) {
    const g = f.geomType as string;
    // (o toro fica de fora: o OpenCascade do navegador não devolve os raios dele)
    if (g !== "CYLINDRE" && g !== "SPHERE") continue;
    const s = new (getOC() as unknown as Nucleo).BRepAdaptor_Surface(f.wrapped, true);
    const r = g === "CYLINDRE" ? s.Cylinder().Radius() : s.Sphere().Radius();
    s.delete();
    // convexa: as normais de dois pontos da face se abrem
    const a = pontoEm(f, 0.3, 0.3), b = pontoEm(f, 0.7, 0.7);
    if (!a || !b) continue;
    const abre = [0, 1, 2].reduce((x, i) => x + (b.p[i] - a.p[i]) * (b.n[i] - a.n[i]), 0) > 0;
    if (abre !== paraFora && (menor === null || r < menor)) menor = r;
  }
  return menor;
}

/**
 * Parede medida mais longe da pedida (null = tudo certo). Mede das faces novas até as faces mantidas; o ponto mais
 * perto da borda da face removida não conta, porque ali a parede termina.
 */
function paredeErrada(r: Shape3D, mantidas: Face[], removidas: Face[], t: number): number | null {
  const parede = new DistanceQuery(juntar(mantidas as unknown as Shape3D[]));
  const boca = removidas.length ? new DistanceQuery(juntar(removidas as unknown as Shape3D[])) : null;
  const novas = r.faces.filter((f) => !mantidas.some((m) => m.isSame(f)));
  const posicoes = [[0.5, 0.5], [0.23, 0.31], [0.77, 0.69]];
  const passo = Math.max(1, (novas.length * posicoes.length) / MAX_PONTOS);
  let pior: number | null = null;
  for (let k = 0; k < novas.length * posicoes.length; k += passo) {
    const i = Math.floor(k), a = pontoEm(novas[i % novas.length], ...(posicoes[Math.floor(i / novas.length)] as [number, number]));
    if (!a) continue;
    const vertice = makeVertex(a.p);
    if (boca && boca.distanceTo(vertice) < 1e-4) continue;
    const d = parede.distanceTo(vertice);
    if (d < 1e-4 || Math.abs(d - t) <= folgaDe(t)) continue;
    const q = (parede.wrapped as unknown as Medidor).PointOnShape1(1);
    if (boca && boca.distanceTo(makeVertex([q.X(), q.Y(), q.Z()])) < 1e-4) continue;
    if (pior === null || Math.abs(d - t) > Math.abs(pior - t)) pior = d;
  }
  return pior;
}

/**
 * Face removida tangente à vizinha (filete encostado nela): o kernel não faz as paredes da boca e o sólido sai aberto.
 * O oco fechado sai certo; a boca é o fundo dele, paralelo à face removida, levado até ela.
 */
function pelaBoca(s: Shape3D, removidas: Face[], t: number): Shape3D | null {
  if (removidas.some((f) => f.geomType !== "PLANE")) return null;
  const oco = makeOffset(s as unknown as Face, -t) as Shape3D;
  let r = cortarSolido(s, oco);
  for (const f of removidas) {
    const n = f.normalAt().normalized().toTuple() as V3, c = f.center.toTuple() as V3;
    const consulta = new DistanceQuery(f as unknown as Shape3D);
    const fundos = oco.faces.filter((x) => {
      if (x.geomType !== "PLANE") return false;
      const m = x.normalAt().normalized().toTuple() as V3, p = x.center.toTuple() as V3;
      if (Math.abs(m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) < 1 - 1e-9) return false;
      if (Math.abs((c[0] - p[0]) * n[0] + (c[1] - p[1]) * n[1] + (c[2] - p[2]) * n[2] - t) > 1e-5) return false;
      return x.edges.every((e) => consulta.distanceTo(makeVertex(e.pointAt(0.5).toTuple() as V3)) < t + 1e-4);
    });
    if (!fundos.length) return null;
    for (const x of fundos) r = cortarSolido(r, basicFaceExtrusion(x.clone(), new Vector([n[0] * t, n[1] * t, n[2] * t])) as unknown as Shape3D);
  }
  return r;
}

function cascaDoCorpo(s: Shape3D, removidas: Face[], t: number, paraFora: boolean, fatal: (e: unknown) => boolean): Shape3D {
  const mantidas = s.faces.filter((f) => !removidas.some((x) => x.isSame(f)));
  const v0 = volumeFino(s), folga = v0 * 1e-9;
  const nome = `A casca de ${num(t)} mm${paraFora ? " para fora" : ""}`;
  const falhou = (oque: string): Error => {
    const raio = menorRaio(mantidas, paraFora);
    if (raio !== null && raio <= t + 1e-6) {
      return new Error(`${nome} não foi feita: ${oque}. Motivo provável: há um raio de ${num(raio)} mm, que não passa da parede de ${num(t)} mm. Use parede menor que o raio, aumente o raio ou faça a casca antes do filete.`);
    }
    return new Error(paraFora
      ? `${nome} não foi feita: ${oque}. Motivo provável: vão mais estreito que duas paredes ou canto arredondado encostado na face removida. Diminua a espessura, faça os filetes depois da casca ou escolha outra face.`
      : `${nome} não foi feita: ${oque}. Motivo provável: a parede não cabe em alguma parte (trecho mais fino que duas paredes, como a fuga de uma asa, ou raio menor que a parede). Diminua a espessura ou engrosse a parte fina.`);
  };
  /** motivo da recusa, ou null se a casca está certa */
  const recusa = (r: Shape3D): string | null => {
    const v = volumeFino(r);
    // para fora também sobra só a parede: o volume pode cair ou subir, só não pode ficar igual
    if (paraFora ? Math.abs(v - v0) <= folga : v >= v0 - folga) return "a peça voltou cheia";
    if (!(v > 0) || !verificar(r).valida) return "o sólido saiu inválido";
    const d = paredeErrada(r, mantidas, removidas, t);
    return d === null ? null : `a parede saiu com ${num(d)} mm em alguma parte`;
  };
  const tentar = (fazer: () => Shape3D | null): { r: Shape3D | null; motivo: string } => {
    try {
      const r = fazer();
      if (!r) return { r: null, motivo: "o kernel não conseguiu" };
      const motivo = recusa(r);
      return { r: motivo ? null : r, motivo: motivo ?? "" };
    } catch (e) {
      if (fatal(e)) throw e;
      return { r: null, motivo: "o kernel não conseguiu" };
    }
  };
  const direta = tentar(() => {
    if (removidas.length) return s.shell(paraFora ? -t : t, (fi) => (fi as unknown as { inList(l: Face[]): never }).inList(removidas));
    const desloc = makeOffset(s as unknown as Face, paraFora ? t : -t) as Shape3D;
    return paraFora ? cortarSolido(desloc, s) : cortarSolido(s, desloc);
  });
  if (direta.r) return direta.r;
  if (removidas.length && !paraFora) {
    const refeita = tentar(() => pelaBoca(s, removidas, t)); 
    if (refeita.r) return refeita.r;
  }
  throw falhou(direta.motivo);
}

/**
 * Casca da peça. Com faces: só nos corpos delas, os outros ficam como estão; sem faces: casca fechada em todos.
 * `fatal` diz se a exceção é pane do kernel, que precisa subir para ele ser reiniciado.
 */
export function fazerCasca(peca: Shape3D, faces: Face[], t: number, paraFora: boolean, fatal: (e: unknown) => boolean): Shape3D {
  const solidos = (peca as unknown as ComSolidos).solids;
  if (!solidos.length) throw new Error("A casca precisa de um sólido.");
  return juntar(solidos.map((s) => {
    const dele = faces.length ? s.faces.filter((f) => faces.some((x) => x.isSame(f))) : [];
    return faces.length && !dele.length ? s : cascaDoCorpo(s, dele, t, paraFora, fatal);
  }));
}
