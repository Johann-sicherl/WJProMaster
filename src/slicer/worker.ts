// WJSlicer3D: worker que guarda as peças da mesa (malha na posição de impressão, cópias), gira, apoia,
// organiza, fatia e guarda os caminhos de cada camada para a prévia. O fatiamento de uma mesa cheia
// leva alguns segundos e não pode travar a tela do tablet.

import { ajustesDe, PERFIL_PADRAO, resolver } from "./camadas";
import type { Plano } from "./esquema";
import { fatiarPlaca, pilhaDoSuporte, type MalhaImpressao, type PilhaSuporte, type Previa, type Resultado } from "./fatiar";
import type { Filamento } from "./cores";
import { acharLugar, autoOrientar, centralizar, escalarMalha, girarMatriz, limitarNaMesa, malhaDeStl, malhaDeTriangulos, matrizDaFace, matrizEixo, orientarMalha, type Eixo, type Mat3 } from "./malha";
import { eulerDe, giroParaAlvo, IDENTIDADE, matrizDeEuler, multiplicar, planejarOrganizacao } from "./transformar";
import { maquinaPorId, materialDa, type ConfigTroca, type IdMaterial } from "./perfis";

export type PedidoSlicer =
  | { tipo: "stl"; nome: string; bytes: Uint8Array }
  /** malha do WJCAD (Y para cima): fica em pé (Z para cima) */
  | { tipo: "cad"; nome: string; vertices: Float32Array; triangulos: Uint32Array }
  | { tipo: "girar"; id: number; eixo: Eixo; quartos: number }
  /** auto-orientar: menor altura e menos suporte (T1) */
  | { tipo: "apoio"; id: number }
  /** girar por ângulo (graus) em torno de um eixo (T1) */
  | { tipo: "girarGraus"; id: number; gx: number; gy: number; gz: number }
  /** giro absoluto: leva a peça aos ângulos X, Y, Z em relação ao arquivo (fila 1) */
  | { tipo: "girarAbsoluto"; id: number; gx: number; gy: number; gz: number }
  /** organizar com opções: `folga` já resolvida (0 = automático é decidido na tela); só depois do pedido, nunca sozinho */
  | { tipo: "organizar"; mesa: [number, number]; folga: number; autoGirar: boolean; alinharY: boolean }
  /** volta ao que a mesa era antes do último Organizar (posições e giros) */
  | { tipo: "repor" }
  /** escala por eixo (1 = 100 %), base na mesa (T1) */
  | { tipo: "escala"; id: number; fx: number; fy: number; fz: number }
  /** apoiar na mesa a face do triângulo tocado (T1) */
  | { tipo: "apoiarFace"; id: number; tri: number }
  /** move uma cópia (centro da caixa, mm a partir do centro da mesa); a peça nunca passa da borda (T1) */
  | { tipo: "mover"; id: number; copia: number; x: number; y: number }
  | { tipo: "desfazerMesa" }
  | { tipo: "refazerMesa" }
  | { tipo: "copias"; id: number; n: number }
  | { tipo: "remover"; id: number }
  /** mesa da máquina e folga entre as peças: reorganiza */
  | { tipo: "mesa"; mesa: [number, number]; folga: number; desfazivel?: boolean; alinharY?: boolean }
  /** pintura de uma peça (cor 0–3 de cada triângulo) */
  | { tipo: "cores"; id: number; cores: Uint8Array }
  /** abre um projeto salvo: troca todas as peças da mesa */
  | { tipo: "projeto"; pecas: { nome: string; copias: number; pos: Float32Array; tri: Uint32Array; cores: Uint8Array }[] }
  /** pede as peças (malha, cópias, pintura) para salvar o projeto */
  | { tipo: "exportar" }
  | { tipo: "estimar"; seq: number; maquina: string; material: IdMaterial; precoKg: number; perfil: Plano; filamentos: Filamento[]; troca: ConfigTroca }
  | { tipo: "camada"; seq: number; i: number };

export interface PecaInfo {
  id: number;
  nome: string;
  triangulos: number;
  dims: [number, number, number];
  posicoes: [number, number][];
  /** ângulos X, Y, Z (graus) da peça em relação ao arquivo, para o giro absoluto */
  angulos: [number, number, number];
}

export type RespostaSlicer =
  /** lista de peças; `malhas` só das que mudaram de forma */
  | { tipo: "pecas"; lista: PecaInfo[]; malhas: { id: number; pos: Float32Array; tri: Uint32Array; cores: Uint8Array }[]; historico: { desfazer: boolean; refazer: boolean }; restaurou?: boolean; nota?: string }
  | { tipo: "projetoPecas"; pecas: { nome: string; copias: number; pos: Float32Array; tri: Uint32Array; cores: Uint8Array }[] }
  | { tipo: "progresso"; seq: number; f: number }
  /** `suporte`: pilha do suporte de todas as camadas (só com suporte ligado), para a vista */
  | { tipo: "resultado"; seq: number; r: Resultado; suporte: PilhaSuporte | null }
  | { tipo: "camada"; seq: number; i: number; z: number; seg: Float32Array; parte: Uint8Array }
  | { tipo: "erro"; seq?: number; msg: string };

interface Peca {
  id: number;
  nome: string;
  malha: MalhaImpressao;
  copias: number;
  posicoes: [number, number][];
  /** cor (0–3) de cada triângulo */
  cores: Uint8Array;
  /** orientação acumulada em relação ao arquivo (só rotações; cada giro troca a matriz, nunca a muda no lugar) */
  orient: Mat3;
}

let pecas: Peca[] = [];
let proximoId = 1;
let mesa: [number, number] = [256, 256];
let folga = 6;
/** como a mesa é reorganizada sozinha ao entrar peça nova (o Organizar com opções ajusta isto) */
let alinharY = false;
/** foto de antes do último Organizar (para o Repor) */
let antesOrganizar: Foto | null = null;
let previa: Previa | null = null;
let alturas: number[] = [];
let seqPrevia = 0;
const enviar = (r: RespostaSlicer, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

function dims(m: MalhaImpressao): [number, number, number] {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], m.pos[i + k]);
      mx[k] = Math.max(mx[k], m.pos[i + k]);
    }
  return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
}

// ---- desfazer/refazer da mesa (T1): fotos da lista de peças; as malhas são imutáveis, então a foto só guarda referências ----
interface Foto {
  pecas: Peca[];
  manual: boolean;
}
let passado: Foto[] = [];
let futuro: Foto[] = [];
/** true depois que o usuário mexeu numa cópia à mão: novas peças e giros não reorganizam a mesa inteira */
let manual = false;
const clonar = (): Foto => ({ pecas: pecas.map((p) => ({ ...p, posicoes: p.posicoes.map((q) => [q[0], q[1]] as [number, number]) })), manual });
function guardar() {
  passado.push(clonar());
  if (passado.length > 50) passado.shift();
  futuro = [];
}

/** Mantém uma posição por cópia e todas dentro da mesa; cópia nova pega o primeiro lugar livre (se não houver, reorganiza tudo). */
function ajustarPosicoes(): boolean {
  const caixas = pecas.map((p) => dims(p.malha));
  const ocupadas: { x: number; y: number; w: number; d: number }[] = [];
  pecas.forEach((p, k) => {
    p.posicoes = p.posicoes.slice(0, p.copias).map(([x, y]) => limitarNaMesa(x, y, caixas[k][0], caixas[k][1], mesa));
    for (const [x, y] of p.posicoes) ocupadas.push({ x, y, w: caixas[k][0], d: caixas[k][1] });
  });
  for (let k = 0; k < pecas.length; k++)
    while (pecas[k].posicoes.length < pecas[k].copias) {
      const l = acharLugar(caixas[k][0], caixas[k][1], ocupadas, mesa, folga);
      if (!l) return false;
      pecas[k].posicoes.push(l);
      ocupadas.push({ x: l[0], y: l[1], w: caixas[k][0], d: caixas[k][1] });
    }
  return true;
}

function reorganizar() {
  const plano = planejarOrganizacao(pecas.map((p) => { const d = dims(p.malha); return { w: d[0], d: d[1], copias: p.copias }; }), mesa, { espaco: folga, autoGirar: false, alinharY });
  pecas.forEach((p, k) => (p.posicoes = plano.pos[k]));
  manual = false;
}

/** Posiciona (reorganiza ou ajusta à mão) e manda a lista (e as malhas que mudaram) à tela. */
function publicar(mudaram: Peca[], opc: { reorganizar?: boolean; restaurou?: boolean; nota?: string } = {}) {
  if (opc.reorganizar ?? !manual) reorganizar();
  else if (!ajustarPosicoes()) reorganizar();
  previa = null;
  enviar({
    tipo: "pecas",
    lista: pecas.map((p) => ({ id: p.id, nome: p.nome, triangulos: p.malha.tri.length / 3, dims: dims(p.malha), posicoes: p.posicoes, angulos: eulerDe(p.orient) })),
    malhas: mudaram.map((p) => ({ id: p.id, pos: p.malha.pos.slice(), tri: p.malha.tri, cores: p.cores.slice() })),
    historico: { desfazer: passado.length > 0, refazer: futuro.length > 0 },
    restaurou: opc.restaurou,
    nota: opc.nota,
  });
}

/** Volta a lista de peças para a foto, mantendo a pintura de agora das peças que continuam na mesa. */
function restaurar(f: Foto) {
  const antes = new Map(pecas.map((p) => [p.id, p]));
  pecas = f.pecas.map((p) => ({ ...p, cores: antes.get(p.id)?.cores.length === p.cores.length ? antes.get(p.id)!.cores : p.cores }));
  manual = f.manual;
  publicar(pecas.filter((p) => antes.get(p.id)?.malha !== p.malha), { reorganizar: false, restaurou: true });
}

function nova(nome: string, m: MalhaImpressao, cores?: Uint8Array, copias = 1) {
  guardar();
  const p: Peca = { id: proximoId++, nome, malha: centralizar(m), copias, posicoes: [], cores: cores ?? new Uint8Array(m.tri.length / 3), orient: IDENTIDADE };
  pecas.push(p);
  publicar([p]);
}

function peca(id: number): Peca {
  const p = pecas.find((x) => x.id === id);
  if (!p) throw new Error("Peça não encontrada na mesa.");
  return p;
}

self.onmessage = (e: MessageEvent<PedidoSlicer>) => {
  const p = e.data;
  try {
    if (p.tipo === "stl") nova(p.nome, malhaDeStl(p.bytes));
    else if (p.tipo === "cad") nova(p.nome, orientarMalha(malhaDeTriangulos(p.vertices, p.triangulos), "x", 1));
    else if (p.tipo === "girar") {
      const x = peca(p.id);
      guardar();
      x.malha = centralizar(orientarMalha(x.malha, p.eixo, p.quartos));
      x.orient = multiplicar(matrizEixo(p.eixo, 90 * (((p.quartos % 4) + 4) % 4)), x.orient);
      publicar([x]);
    } else if (p.tipo === "girarGraus") {
      const x = peca(p.id);
      guardar();
      const r = matrizDeEuler(p.gx, p.gy, p.gz); // primeiro X, depois Y, depois Z
      x.malha = girarMatriz(x.malha, r);
      x.orient = multiplicar(r, x.orient);
      publicar([x]);
    } else if (p.tipo === "girarAbsoluto") {
      const x = peca(p.id);
      const alvo = matrizDeEuler(p.gx, p.gy, p.gz), r = giroParaAlvo(x.orient, alvo);
      guardar();
      x.malha = girarMatriz(x.malha, r);
      x.orient = alvo;
      publicar([x]);
    } else if (p.tipo === "organizar") {
      const antes = clonar();
      guardar();
      mesa = p.mesa;
      folga = p.folga;
      alinharY = p.alinharY;
      const plano = planejarOrganizacao(pecas.map((x) => { const d = dims(x.malha); return { w: d[0], d: d[1], copias: x.copias }; }), mesa, { espaco: folga, autoGirar: p.autoGirar, alinharY });
      const giradas: Peca[] = [];
      pecas.forEach((x, k) => {
        if (plano.girar[k]) {
          x.malha = centralizar(orientarMalha(x.malha, "z", 1));
          x.orient = multiplicar(matrizEixo("z", 90), x.orient);
          giradas.push(x);
        }
        x.posicoes = plano.pos[k];
      });
      manual = false;
      antesOrganizar = antes;
      publicar(giradas, { reorganizar: false, nota: plano.cabe ? (giradas.length ? `Organizar: ${giradas.length} peça${giradas.length > 1 ? "s" : ""} girada${giradas.length > 1 ? "s" : ""} 90° para caber melhor.` : undefined) : "Organizar: as peças não cabem na mesa. Tire uma peça ou deixe o espaçamento menor." });
    } else if (p.tipo === "repor") {
      const f = antesOrganizar;
      if (!f) return publicar([], { reorganizar: false, nota: "Nada para repor: ainda não houve Organizar." });
      antesOrganizar = null;
      guardar();
      restaurar(f);
    } else if (p.tipo === "escala") {
      const x = peca(p.id);
      guardar();
      x.malha = escalarMalha(x.malha, p.fx, p.fy, p.fz);
      publicar([x]);
    } else if (p.tipo === "apoiarFace") {
      const x = peca(p.id);
      guardar();
      const r = matrizDaFace(x.malha, p.tri);
      if (r) {
        x.malha = girarMatriz(x.malha, r);
        x.orient = multiplicar(r, x.orient);
      }
      publicar([x]);
    } else if (p.tipo === "apoio") {
      const x = peca(p.id);
      const alturaAntes = dims(x.malha)[2];
      const o = autoOrientar(x.malha);
      guardar();
      x.malha = o.malha;
      x.orient = multiplicar(o.r, x.orient);
      const supMm3 = o.escolhida.suporte;
      publicar([x], { nota: `Auto-orientar: ${alturaAntes.toFixed(1)} → ${o.escolhida.altura.toFixed(1)} mm de altura, ${supMm3 < 1 ? "sem suporte estimado" : `suporte estimado ≈ ${(supMm3 / 1000).toFixed(1)} cm³`}.` });
    } else if (p.tipo === "mover") {
      const x = peca(p.id), d = dims(x.malha);
      if (!x.posicoes[p.copia]) return;
      guardar();
      x.posicoes[p.copia] = limitarNaMesa(p.x, p.y, d[0], d[1], mesa);
      manual = true;
      publicar([], { reorganizar: false });
    } else if (p.tipo === "desfazerMesa" || p.tipo === "refazerMesa") {
      const de = p.tipo === "desfazerMesa" ? passado : futuro, para = p.tipo === "desfazerMesa" ? futuro : passado;
      const f = de.pop();
      if (!f) return;
      para.push(clonar());
      restaurar(f);
    } else if (p.tipo === "cores") {
      const x = peca(p.id);
      if (p.cores.length === x.cores.length) x.cores = p.cores;
      previa = null;
    } else if (p.tipo === "projeto") {
      pecas = [];
      passado = [];
      futuro = [];
      antesOrganizar = null;
      manual = false;
      const novas: Peca[] = p.pecas.map((q) => ({ id: proximoId++, nome: q.nome, malha: { pos: q.pos, tri: q.tri }, copias: q.copias, posicoes: [], cores: q.cores, orient: IDENTIDADE }));
      pecas = novas;
      publicar(novas);
    } else if (p.tipo === "exportar") {
      enviar({ tipo: "projetoPecas", pecas: pecas.map((x) => ({ nome: x.nome, copias: x.copias, pos: x.malha.pos.slice(), tri: x.malha.tri.slice(), cores: x.cores.slice() })) });
    } else if (p.tipo === "copias") {
      const x = peca(p.id);
      guardar();
      x.copias = Math.max(1, Math.min(50, Math.round(p.n)));
      publicar([]);
    } else if (p.tipo === "remover") {
      guardar();
      pecas = pecas.filter((x) => x.id !== p.id);
      publicar([]);
    } else if (p.tipo === "mesa") {
      if (p.desfazivel) guardar();
      mesa = p.mesa;
      folga = p.folga;
      if (p.alinharY !== undefined) alinharY = p.alinharY;
      publicar([], { reorganizar: true });
    } else if (p.tipo === "estimar") {
      if (!pecas.length) throw new Error("Abra um STL primeiro.");
      // o Processo vem das camadas (sistema 0,20 Padrão + diferenças do projeto): mesmo resultado de antes
      const res = resolver({ maquina: p.maquina, sistema: PERFIL_PADRAO, projeto: p.perfil });
      const maq = { ...maquinaPorId(p.maquina), processo: res.processo };
      const mat = { ...materialDa(maq, p.material), precoKg: p.precoKg };
      let ultimo = 0;
      const { r, previa: pv } = fatiarPlaca(
        pecas.map((x) => ({ nome: x.nome, malha: x.malha, posicoes: x.posicoes, cores: x.cores })), maq, mat, ajustesDe(res),
        (f) => {
          const agora = performance.now();
          if (agora - ultimo > 80) {
            ultimo = agora;
            enviar({ tipo: "progresso", seq: p.seq, f });
          }
        },
        { filamentos: p.filamentos, troca: p.troca },
      );
      previa = pv;
      alturas = r.alturas;
      seqPrevia = p.seq;
      const pilha = r.partes.suporte.volume + r.partes.interface.volume > 0 ? pilhaDoSuporte(pv, r.alturas) : null;
      enviar({ tipo: "resultado", seq: p.seq, r, suporte: pilha }, pilha ? [pilha.pos.buffer, pilha.parte.buffer, pilha.inicio.buffer] : []);
    } else if (p.tipo === "camada") {
      if (!previa || p.seq !== seqPrevia) return;
      const i = Math.max(0, Math.min(previa.seg.length - 1, p.i));
      const seg = previa.seg[i].slice(), parte = previa.parte[i].slice();
      enviar({ tipo: "camada", seq: p.seq, i, z: alturas[i], seg, parte }, [seg.buffer, parte.buffer]);
    }
  } catch (err) {
    enviar({ tipo: "erro", seq: p.tipo === "estimar" ? p.seq : undefined, msg: (err as Error).message || String(err) });
  }
};
