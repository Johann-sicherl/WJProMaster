// Booleanas de sólido que devolvem a memória. Mesma conta do .fuse/.cut/.intersect do replicad (mesmo builder, mesma
// simplificação), mas com Clear() antes do delete(): sem ele, cada operação fica presa no kernel para sempre (de
// 0,2 MB num corte simples a vários MB numa peça de muitas faces) e o coletor de lixo do JS não a recolhe.
// Usar estas em vez das do replicad; quem monta o próprio builder (Splitter, Section, Fuse com folga) solta por `soltar`.
import { cast, getOC, isShape3D, type Shape3D } from "replicad";

type Apagavel = { delete(): void };
type Builder = Apagavel & { Build(): void; SimplifyResult(arestas: boolean, faces: boolean, angulo: number): void; Shape(): Apagavel; Clear(): void };
type Classe = "BRepAlgoAPI_Fuse" | "BRepAlgoAPI_Cut" | "BRepAlgoAPI_Common";

/** Apaga o builder de uma booleana e o que veio com ele. Ler Shape(), Modified()… antes. */
export function soltar(builder: { Clear(): void; delete(): void }, ...outros: Apagavel[]) {
  try {
    builder.Clear();
  } finally {
    for (const x of [builder, ...outros]) x.delete();
  }
}

function operar(classe: Classe, a: Shape3D, b: Shape3D, verbo: string): Shape3D {
  const oc = getOC() as unknown as Record<Classe, new (a: unknown, b: unknown) => Builder>;
  const mk = new oc[classe](a.wrapped, b.wrapped);
  try {
    mk.Build();
    mk.SimplifyResult(true, true, 1e-3);
    const bruta = mk.Shape();
    try {
      const r = cast(bruta as never);
      if (!isShape3D(r)) throw new Error(`Could not ${verbo} as a 3d shape`);
      return r;
    } finally {
      bruta.delete();
    }
  } finally {
    soltar(mk);
  }
}

/** a ∪ b */
export const unirSolidos = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Fuse", a, b, "fuse");
/** a − b */
export const cortarSolido = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Cut", a, b, "cut");
/** a ∩ b */
export const comumSolidos = (a: Shape3D, b: Shape3D) => operar("BRepAlgoAPI_Common", a, b, "intersect");
