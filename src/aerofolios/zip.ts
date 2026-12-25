// Aerofólios — leitor de .zip próprio e mínimo (puro): índice central, itens armazenados ou compactados
// (DecompressionStream "deflate-raw": navegador e Node 18+), CRC e limites contra arquivo malicioso. O nome
// interno é só rótulo: nunca vira caminho.

import { ErroAerofolio } from "./curva";

export interface LimitesZip {
  /** bytes do .zip */
  zip: number;
  arquivos: number;
  /** bytes de cada arquivo, descompactado */
  porArquivo: number;
  /** soma dos descompactados */
  total: number;
}
export const LIMITES_ZIP: LimitesZip = { zip: 50e6, arquivos: 10_000, porArquivo: 1e6, total: 100e6 };

export interface ItemZip {
  /** só o último pedaço do nome interno, sem caracteres de controle */
  nome: string;
  /** caminho interno com pasta de sistema (ex.: __MACOSX) */
  sistema: boolean;
  /** descompacta; recusa com o motivo */
  ler(): Promise<Uint8Array>;
}

const TABELA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const v of b) c = TABELA_CRC[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Descompacta parando no limite (não confia no tamanho declarado). */
async function inflar(dados: Uint8Array<ArrayBuffer>, limite: number): Promise<Uint8Array> {
  const leitor = new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const partes: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    let r: ReadableStreamReadResult<Uint8Array>;
    try {
      r = await leitor.read();
    } catch {
      throw new ErroAerofolio("Compactação corrompida.");
    }
    if (r.done) break;
    n += r.value.length;
    if (n > limite) {
      await leitor.cancel().catch(() => {});
      throw new ErroAerofolio("Arquivo grande demais.");
    }
    partes.push(r.value);
  }
  const saida = new Uint8Array(n);
  let o = 0;
  for (const p of partes) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

export const ehZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && ((b[2] === 3 && b[3] === 4) || (b[2] === 5 && b[3] === 6));

/** Rótulo seguro: último pedaço do caminho, sem controle, até 120 letras. */
export const rotuloDoArquivo = (nome: string) =>
  // eslint-disable-next-line no-control-regex
  (nome.split(/[\\/]/).filter(Boolean).pop() ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "").slice(0, 120) || "(sem nome)";

/** Lista os arquivos do .zip (pastas não entram). Lança `ErroAerofolio` se o .zip inteiro não serve. */
export function abrirZip(bruto: Uint8Array, limites: LimitesZip = LIMITES_ZIP): ItemZip[] {
  if (bruto.length > limites.zip) throw new ErroAerofolio(`O .zip passa de ${Math.round(limites.zip / 1e6)} MB.`);
  const b = new Uint8Array(bruto); // cópia própria (ArrayBuffer comum)
  const v = new DataView(b.buffer);
  const invalido = () => new ErroAerofolio("O .zip está incompleto ou corrompido.");
  let f = b.length - 22;
  const minimo = Math.max(0, f - 65535);
  while (f >= minimo && v.getUint32(f, true) !== 0x06054b50) f--;
  if (f < minimo) throw invalido();
  const n = v.getUint16(f + 10, true);
  let o = v.getUint32(f + 16, true);
  if (n === 0xffff || o === 0xffffffff) throw new ErroAerofolio("Formato ZIP64 não é aceito; divida o .zip.");
  if (n > limites.arquivos) throw new ErroAerofolio(`O .zip tem ${n} arquivos; o limite é ${limites.arquivos}.`);

  let total = 0;
  const itens: ItemZip[] = [];
  for (let i = 0; i < n; i++) {
    if (o + 46 > f || v.getUint32(o, true) !== 0x02014b50) throw invalido();
    const flags = v.getUint16(o + 8, true), metodo = v.getUint16(o + 10, true), crc = v.getUint32(o + 16, true);
    const compactado = v.getUint32(o + 20, true), tamanho = v.getUint32(o + 24, true);
    const nNome = v.getUint16(o + 28, true), local = v.getUint32(o + 42, true);
    const fimNome = o + 46 + nNome;
    if (fimNome > f) throw invalido();
    const caminho = new TextDecoder(flags & 0x800 ? "utf-8" : "windows-1252").decode(b.subarray(o + 46, fimNome));
    o = fimNome + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    if (/[\\/]$/.test(caminho)) continue;
    const nome = rotuloDoArquivo(caminho);
    itens.push({
      nome,
      sistema: /(^|[\\/])__MACOSX[\\/]/.test(caminho) || nome.startsWith("._") || nome === ".DS_Store" || /^(thumbs\.db|desktop\.ini)$/i.test(nome),
      async ler() {
        if (flags & 1) throw new ErroAerofolio("Protegido por senha.");
        if (metodo !== 0 && metodo !== 8) throw new ErroAerofolio("Tipo de compactação não aceito.");
        if (tamanho > limites.porArquivo) throw new ErroAerofolio("Arquivo grande demais.");
        if (local + 30 > b.length || v.getUint32(local, true) !== 0x04034b50) throw invalido();
        const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        if (ini + compactado > b.length) throw invalido();
        const resta = limites.total - total;
        if (resta <= 0) throw new ErroAerofolio("O conteúdo do .zip passa do limite total.");
        const dados = b.slice(ini, ini + compactado);
        const saida = metodo === 0 ? dados : await inflar(dados, Math.min(limites.porArquivo, resta));
        total += saida.length;
        if (saida.length !== tamanho || crc32(saida) !== crc) throw new ErroAerofolio("Conteúdo corrompido (não confere com o índice do .zip).");
        return saida;
      },
    });
  }
  return itens;
}
