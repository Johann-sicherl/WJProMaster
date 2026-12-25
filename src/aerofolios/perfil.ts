// Aerofólios — o perfil pronto para uso: junta leitura/NACA → normalização → reamostragem → grandezas.
// Os lados vão do bordo de ataque (0; 0) à fuga, com ESTACOES pontos cada; a fuga pode ficar aberta.

import { cruzamento, ErroAerofolio, normalizar, reamostrar, type P2, type TransformacaoPerfil } from "./curva";
import { calcularGrandezas, familiaPeloNome, type Familia, type Grandezas } from "./grandezas";
import { lerCoordenadas, type FormatoCoordenadas } from "./leitura";
import { contornoNaca, interpretarNaca, type BordoFuga } from "./naca";

export interface PerfilAero {
  nome: string;
  familia: Familia;
  origem: "naca" | FormatoCoordenadas;
  extradorso: P2[];
  intradorso: P2[];
  grandezas: Grandezas;
  /** pontos do arquivo, como vieram (vazio nos NACA gerados: a fórmula os refaz) */
  originais: P2[];
  /** leva os pontos originais aos normalizados */
  transformacao: TransformacaoPerfil;
  avisos: string[];
}

function montar(contorno: P2[], base: Pick<PerfilAero, "nome" | "familia" | "origem" | "originais" | "avisos">, espelhado = false): PerfilAero {
  const norm = normalizar(contorno);
  let { extradorso, intradorso } = reamostrar(norm);
  const grandezas = calcularGrandezas(norm);
  const avisos = [...base.avisos];
  if (grandezas.simetrico) {
    // média das duas superfícies: exatamente simétrico
    const media = extradorso.map(([x, y], i): P2 => [(x + intradorso[i][0]) / 2, (y - intradorso[i][1]) / 2]);
    extradorso = media;
    intradorso = media.map(([x, y]) => [x, y === 0 ? 0 : -y]);
  }
  const x = cruzamento([...[...extradorso].reverse(), ...intradorso.slice(1)]);
  if (x && x[0] < 0.9) throw new ErroAerofolio(`A curva pelos pontos se cruza a ${Math.round(100 * x[0])} % da corda (pontos muito irregulares).`);
  if (x) avisos.push("as superfícies se tocam junto ao bordo de fuga");
  return { ...base, avisos, extradorso, intradorso, grandezas, transformacao: { ...norm.transformacao, espelhado } };
}

/** Perfil a partir do texto de um .dat/.txt. `arquivo` dá o nome quando falta o cabeçalho. */
export function perfilDeTexto(texto: string, arquivo = ""): PerfilAero {
  const l = lerCoordenadas(texto);
  const doArquivo = arquivo.replace(/\.[^.]*$/, "");
  const nome = l.nome || doArquivo || "Perfil sem nome";
  let familia = familiaPeloNome(nome);
  if (familia === "outros") familia = familiaPeloNome(doArquivo);
  return montar(l.contorno, { nome, familia, origem: l.formato, originais: l.originais, avisos: l.avisos }, l.espelhado);
}

/** Perfil NACA de 4 ou 5 dígitos pela fórmula. */
export function perfilNaca(designacao: string, bordoFuga: BordoFuga = "aberto"): PerfilAero {
  const n = interpretarNaca(designacao);
  return montar(contornoNaca(n, bordoFuga), { nome: `NACA ${n.digitos}`, familia: n.serie === 4 ? "NACA 4" : "NACA 5", origem: "naca", originais: [], avisos: [] });
}
