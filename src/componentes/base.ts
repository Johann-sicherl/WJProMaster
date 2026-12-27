// Base de componentes: carga por categoria, conferência (o que a base recusa) e busca. Contas puras: sem DOM e sem kernel.
import { CAMPOS, faltaPara, itensDoTexto, valoresDe } from "./campos";
import type { ArquivoDaBase, Campo, Categoria, ChaveCondicao, Condicao, Registro, TipoDado, Valor } from "./tipos";
import { lerMedida } from "./unidades";

// ---------------------------------------------------------------- identidade

export const semAcento = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const pedaco = (s: string): string => semAcento(s).replace(/[^a-z0-9.+]+/g, "-").replace(/^-+|-+$/g, "") || "-";

/** "servo:fabricante:modelo:revisao"; sem revisão conhecida do produto, "1". */
export const fazerId = (categoria: Categoria, fabricante: string, modelo: string, revisao = "1"): string =>
  [categoria.toLowerCase(), pedaco(fabricante), pedaco(modelo), pedaco(revisao)].join(":");

// ---------------------------------------------------------------- conferência

export interface Problema {
  /** "erro" = a base recusa; "aviso" = para alguém olhar */
  nivel: "erro" | "aviso";
  id: string;
  /** chave de `CAMPOS`, quando o problema é de um parâmetro */
  campo?: string;
  codigo:
    | "formato" | "id" | "idRepetido" | "codigoRepetido" | "categoria" | "fonte" | "semFonte" | "campo" | "valor" | "tipo"
    | "condicao" | "nota" | "divergencia" | "estado" | "revisao" | "original" | "faixa" | "furo" | "opcao" | "fonteSemUso";
  texto: string;
}

const TIPOS: readonly TipoDado[] = ["catalogo", "medido", "ensaio", "simulacao", "calculado", "estimado"];
const ESPECIES = ["pagina", "catalogo", "manual", "desenho", "baseAberta", "medicao"];
const ESTADOS = ["rascunho", "conferido", "divergente"];
const CONDICOES: readonly ChaveCondicao[] = ["tensao", "corrente", "rotacao", "velocidade", "temperatura", "celulas", "avanco", "tempo", "helice"];
const CHAVES_VALOR = ["v", "f", "t", "orig", "aprox", "cond", "nota", "diverge"];
const CHAVES_REGISTRO = ["id", "categoria", "forma", "fabricante", "modelo", "codigo", "situacao", "estado", "revisao", "historico", "fontes", "p", "furos", "origem", "copiadaDe"];
const NOMES_CONDICAO: Record<ChaveCondicao, string> = {
  tensao: "a tensão", corrente: "a corrente", rotacao: "a rotação", velocidade: "a velocidade", temperatura: "a temperatura",
  celulas: "o número de células", avanco: "o coeficiente de avanço (J)", tempo: "o tempo", helice: "a hélice",
};

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const cheio = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";
const dataBoa = (x: unknown): boolean => {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(`${x}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x;
};
const linkBom = (x: unknown): boolean => typeof x === "string" && /^https?:\/\/[^\s/]+/.test(x);

const conferirNumero = (v: unknown, c: Campo): string | undefined => {
  if (typeof v !== "number" || !Number.isFinite(v)) return "deveria ser um número";
  if (v < 0 && c.aceita !== "negativo") return "não pode ser negativo";
  if (v === 0 && !c.aceita) return "é zero: sem dado, o campo fica de fora";
  return undefined;
};

const conferirV = (v: unknown, c: Campo): string | undefined =>
  c.valor === "texto" ? (cheio(v) ? undefined : "deveria ser um texto") : c.valor === "logico" ? (typeof v === "boolean" ? undefined : "deveria ser sim ou não") : conferirNumero(v, c);

const chaveCond = (cond: unknown): string =>
  objeto(cond) ? JSON.stringify(Object.keys(cond).sort().map((k) => [k, cond[k]])) : "[]";

/**
 * Confere um registro. Recebe `unknown` de propósito: o JSON dos dados não passa pelo compilador,
 * então chave errada, texto no lugar de número ou lista trocada têm de sair como problema, não como queda.
 */
export function conferirRegistro(bruto: unknown): Problema[] {
  const r: Record<string, unknown> = objeto(bruto) ? bruto : {};
  const id = cheio(r.id) ? r.id : "(sem id)";
  const saida: Problema[] = [];
  const por = (nivel: Problema["nivel"], codigo: Problema["codigo"], texto: string, campo?: string) =>
    void saida.push({ nivel, id, codigo, texto, ...(campo ? { campo } : {}) });
  const erro = (codigo: Problema["codigo"], texto: string, campo?: string) => por("erro", codigo, texto, campo);

  if (!objeto(bruto)) return erro("formato", "O registro não é um objeto"), saida;
  for (const k of Object.keys(r)) if (!CHAVES_REGISTRO.includes(k)) erro("formato", `Chave desconhecida no registro: "${k}"`);

  const categoria = r.categoria as Categoria;
  const campos = typeof r.categoria === "string" && Object.hasOwn(CAMPOS, r.categoria) ? CAMPOS[categoria] : undefined;
  if (!campos) erro("categoria", `Categoria desconhecida: ${String(r.categoria)}`);
  if (!/^[a-z]+(:[a-z0-9.+-]+){3}$/.test(id) || (campos && !id.startsWith(`${categoria.toLowerCase()}:`)))
    erro("id", `Id fora do padrão "categoria:fabricante:modelo:revisao", minúsculo e sem acento: ${id}`);
  for (const k of ["fabricante", "modelo", "forma"]) if (!cheio(r[k])) erro("formato", `Falta "${k}"`);
  if (r.codigo !== undefined && !cheio(r.codigo)) erro("formato", "Código vazio: sem código, a chave fica de fora");
  if (r.situacao !== undefined && r.situacao !== "emLinha" && r.situacao !== "foraDeLinha") erro("formato", `Situação desconhecida: ${String(r.situacao)}`);
  if (!ESTADOS.includes(r.estado as string)) erro("estado", `Estado desconhecido: ${String(r.estado)}`);

  // revisão e motivo
  const historico = Array.isArray(r.historico) ? r.historico : [];
  if (!Number.isInteger(r.revisao) || (r.revisao as number) < 1) erro("revisao", "A revisão é um inteiro a partir de 1");
  else if ((r.revisao as number) > 1 && !historico.some((h) => objeto(h) && h.revisao === r.revisao)) erro("revisao", `Falta o motivo da revisão ${String(r.revisao)} no histórico`);
  if (r.historico !== undefined && !Array.isArray(r.historico)) erro("revisao", "O histórico não é uma lista");
  for (const h of historico) if (!objeto(h) || !cheio(h.motivo) || !dataBoa(h.data) || !Number.isInteger(h.revisao)) erro("revisao", "Item do histórico sem revisão, data ou motivo");

  // fontes
  const fontes = new Map<unknown, Record<string, unknown>>();
  if (!Array.isArray(r.fontes) || !r.fontes.length) erro("fonte", "Registro sem fonte");
  for (const f of Array.isArray(r.fontes) ? r.fontes : []) {
    if (!objeto(f)) { erro("fonte", "Fonte malformada"); continue; }
    const nome = `Fonte ${String(f.id)}`;
    if (typeof f.id !== "number") erro("fonte", `${nome}: id deveria ser um número`);
    if (fontes.has(f.id)) erro("fonte", `${nome} repetida`);
    fontes.set(f.id, f);
    if (!ESPECIES.includes(f.especie as string)) erro("fonte", `${nome}: espécie desconhecida`);
    if (!cheio(f.titulo)) erro("fonte", `${nome}: sem título`);
    if (!dataBoa(f.data)) erro("fonte", `${nome}: data deveria ser AAAA-MM-DD`);
    if (typeof f.oficial !== "boolean") erro("fonte", `${nome}: falta dizer se é oficial`);
    if (f.url !== undefined ? !linkBom(f.url) : f.especie === "pagina" || f.especie === "baseAberta") erro("fonte", `${nome}: falta o link ou ele não começa por http`);
    if (f.especie === "baseAberta" && !cheio(f.licenca)) erro("fonte", `${nome}: base aberta sem licença e crédito`);
  }

  const usadas = new Set<unknown>();
  let diverge = false;

  /** Origem, tipo do dado, nota e divergência: o que todo valor tem, furos inclusive. */
  const conferirOrigem = (x: Record<string, unknown>, onde: string, campo: string | undefined, bom: (v: unknown) => string | undefined) => {
    for (const k of Object.keys(x)) if (!CHAVES_VALOR.includes(k)) erro("formato", `${onde}: chave desconhecida "${k}"`, campo);
    if (x.f === undefined) erro("semFonte", `${onde}: valor sem fonte`, campo);
    else if (!fontes.has(x.f)) erro("semFonte", `${onde}: a fonte ${String(x.f)} não existe no registro`, campo);
    usadas.add(x.f);
    if (!TIPOS.includes(x.t as TipoDado)) erro("tipo", `${onde}: tipo do dado desconhecido (${String(x.t)})`, campo);
    if ((x.t === "calculado" || x.t === "estimado") && !cheio(x.nota)) erro("nota", `${onde}: valor ${x.t} sem a conta em "nota"`, campo);
    if (x.aprox !== undefined && x.aprox !== true) erro("formato", `${onde}: "aprox" só pode ser true`, campo);
    if (x.diverge === undefined) return;
    if (!Array.isArray(x.diverge) || !x.diverge.length) return erro("divergencia", `${onde}: divergência malformada`, campo);
    diverge = true;
    for (const d of x.diverge) {
      const mal = objeto(d) ? bom(d.v) : "malformada";
      if (mal) erro("divergencia", `${onde}: valor divergente ${mal}`, campo);
      if (!objeto(d) || !fontes.has(d.f)) erro("semFonte", `${onde}: divergência sem fonte`, campo);
      else usadas.add(d.f);
    }
  };

  const conferirValor = (x: unknown, chave: string, c: Campo) => {
    if (!objeto(x)) return erro("valor", `${c.rotulo}: valor malformado`, chave);
    const mal = conferirV(x.v, c);
    if (mal) erro("valor", `${c.rotulo}: ${mal}`, chave);
    conferirOrigem(x, c.rotulo, chave, (v) => conferirV(v, c));
    if (x.cond !== undefined && !objeto(x.cond)) erro("condicao", `${c.rotulo}: condição malformada`, chave);
    const cond = objeto(x.cond) ? x.cond : {};
    for (const [k, v] of Object.entries(cond)) {
      const bom = k === "helice" ? cheio(v) : typeof v === "number" && Number.isFinite(v) && (k === "temperatura" || v > 0 || (v === 0 && (k === "velocidade" || k === "avanco")));
      if (!CONDICOES.includes(k as ChaveCondicao) || !bom) erro("condicao", `${c.rotulo}: condição inválida "${k}"`, chave);
    }
    for (const exigida of c.condicao ?? []) {
      const uma = Array.isArray(exigida) ? exigida : [exigida];
      if (!uma.some((k) => cond[k] !== undefined)) erro("condicao", `${c.rotulo}: falta ${uma.map((k) => NOMES_CONDICAO[k]).join(" ou ")}`, chave);
    }
    for (const k of c.condicaoSugerida ?? []) if (cond[k] === undefined) por("aviso", "condicao", `${c.rotulo}: a fonte diz ${NOMES_CONDICAO[k]}?`, chave);
    if (c.opcoes && cheio(x.v)) for (const item of itensDoTexto(x.v)) if (!c.opcoes.includes(item)) por("aviso", "opcao", `${c.rotulo}: "${item}" fora da lista`, chave);
    // o texto da fonte tem de dar o mesmo número: pega vírgula trocada e conversão errada
    if (x.orig !== undefined && !cheio(x.orig)) erro("original", `${c.rotulo}: "orig" vazio`, chave);
    if (cheio(x.orig) && typeof x.v === "number" && c.unidade) {
      const lido = lerMedida(x.orig, c.unidade);
      if (lido !== undefined && Math.abs(lido - x.v) > 0.02 * Math.max(Math.abs(lido), Math.abs(x.v))) erro("original", `${c.rotulo}: "${x.orig}" dá ${Number(lido.toPrecision(4))} ${c.unidade}, e não ${x.v}`, chave);
    }
  };

  // parâmetros
  if (!objeto(r.p)) erro("formato", 'Falta "p"');
  const p: Record<string, unknown> = objeto(r.p) ? r.p : {};
  if (campos) for (const [chave, x] of Object.entries(p)) {
    if (!Object.hasOwn(campos, chave)) { erro("campo", `Campo que não existe em ${categoria}: "${chave}"`, chave); continue; }
    const c = campos[chave];
    if (x === "na") continue;
    if (!Array.isArray(x)) { conferirValor(x, chave, c); continue; }
    if (!x.length) erro("valor", `${c.rotulo}: lista vazia; sem dado, o campo fica de fora`, chave);
    if (c.valor) erro("valor", `${c.rotulo}: só número pode ter um valor por condição`, chave);
    const vistas = new Set<string>();
    for (const v of x) {
      conferirValor(v, chave, c);
      const k = chaveCond(objeto(v) ? v.cond : undefined);
      if (vistas.has(k)) erro("condicao", `${c.rotulo}: dois valores na mesma condição; fontes que discordam vão em "diverge"`, chave);
      vistas.add(k);
    }
  }

  // mínimo ≤ nominal ≤ máximo ("tensaoMin", "tensaoNominal", "tensaoMax")
  const unico = (k: string): number | undefined => {
    const x = p[k];
    return objeto(x) && typeof x.v === "number" ? x.v : undefined;
  };
  for (const k of Object.keys(p)) {
    const m = k.match(/^(.*)(Min|Nominal)$/);
    const a = m ? unico(k) : undefined;
    const b = m ? unico(`${m[1]}Max`) : undefined;
    if (a !== undefined && b !== undefined && a > b) erro("faixa", `${campos?.[k]?.rotulo ?? k}: ${a} é maior que o máximo, ${b}`, k);
    const nominal = m?.[2] === "Min" ? unico(`${m[1]}Nominal`) : undefined;
    if (a !== undefined && nominal !== undefined && a > nominal) erro("faixa", `${campos?.[k]?.rotulo ?? k}: ${a} é maior que o nominal, ${nominal}`, k);
  }

  // furos
  if (r.furos !== undefined) {
    const furosBons = (v: unknown): string | undefined =>
      Array.isArray(v) && v.length && v.every((f) => objeto(f) && [f.x, f.y, f.z, f.d].every((n) => typeof n === "number" && Number.isFinite(n)) && (f.d as number) > 0 && ["fixacao", "acionamento", "eixo"].includes(f.uso as string))
        ? undefined
        : "com furo sem posição, diâmetro ou uso";
    if (!objeto(r.furos)) erro("furo", "Furos malformados");
    else {
      const mal = furosBons(r.furos.v);
      if (mal) erro("furo", `Lista de furos ${mal}`);
      conferirOrigem(r.furos, "Furos", undefined, furosBons);
    }
  }

  // estado
  const boa = [...usadas].some((f) => fontes.get(f)?.oficial === true || fontes.get(f)?.especie === "medicao");
  if (r.estado === "conferido" && diverge) erro("estado", 'Há fontes que discordam: o estado é "divergente", e não "conferido"');
  if (r.estado === "conferido" && !boa) erro("estado", '"Conferido" exige uma fonte oficial ou uma medição em uso');
  if (r.estado === "divergente" && !diverge) erro("estado", '"Divergente" sem nenhum valor em "diverge"');
  for (const f of fontes.keys()) if (!usadas.has(f)) por("aviso", "fonteSemUso", `Fonte ${String(f)} sem nenhum valor`);
  return saida;
}

/** Confere arquivos da base juntos: `id` e fabricante + código não se repetem nem entre categorias. */
export function conferirBase(arquivos: unknown[]): Problema[] {
  const saida: Problema[] = [];
  const ids = new Set<string>();
  const codigos = new Map<string, string>();
  for (const a of arquivos) {
    const nome = objeto(a) ? String(a.categoria) : "arquivo";
    const erro = (id: string, codigo: Problema["codigo"], texto: string) => void saida.push({ nivel: "erro", id, codigo, texto });
    if (!objeto(a) || a.formato !== "wjcomponentes" || a.versao !== 1 || !dataBoa(a.data) || !Array.isArray(a.registros) || !Object.hasOwn(CAMPOS, nome)) {
      erro(`(${nome})`, "formato", "Arquivo fora do formato wjcomponentes, versão 1 (formato, versao, categoria, data e registros)");
      continue;
    }
    for (const r of a.registros as unknown[]) {
      saida.push(...conferirRegistro(r));
      if (!objeto(r)) continue;
      const id = cheio(r.id) ? r.id : "(sem id)";
      if (r.categoria !== a.categoria) erro(id, "categoria", `Registro de ${String(r.categoria)} no arquivo de ${nome}`);
      if (cheio(r.id)) {
        if (ids.has(id)) erro(id, "idRepetido", `Id repetido: ${id}`);
        ids.add(id);
      }
      if (cheio(r.codigo) && cheio(r.fabricante)) {
        const k = `${pedaco(r.fabricante)}|${pedaco(r.codigo)}`;
        const outro = codigos.get(k);
        if (outro !== undefined) erro(id, "codigoRepetido", `${r.fabricante} ${r.codigo} já está em ${outro}`);
        else codigos.set(k, id);
      }
    }
  }
  return saida;
}

/** Tamanho em que a categoria é dividida em "helice-1.json", "helice-2.json" (o precache só guarda até 2 MB). */
export const TETO_DO_ARQUIVO = 1.5e6;

// ---------------------------------------------------------------- carga

const carregados = new Map<Categoria, Promise<Registro[]>>();

/** Registros de uma categoria, lidos uma vez só. Categoria ainda sem dados: lista vazia. Só no app (Vite). */
export function carregarCategoria(categoria: Categoria): Promise<Registro[]> {
  let p = carregados.get(categoria);
  if (!p) {
    const modulos = import.meta.glob<ArquivoDaBase>("./dados/*.json", { import: "default" });
    const deles = Object.keys(modulos).filter((c) => new RegExp(`/${categoria}(-\\d+)?\\.json$`).test(c)).sort();
    p = Promise.all(deles.map((c) => modulos[c]())).then((as) => as.flatMap((a) => a.registros));
    // falhou (rede caiu antes do precache): a próxima chamada tenta de novo
    p.catch(() => carregados.delete(categoria));
    carregados.set(categoria, p);
  }
  return p;
}

// ---------------------------------------------------------------- leitura de um valor

export type Situacao = "valor" | "na" | "semDado";
/** "na" = "não se aplica"; "semDado" = "sem dado". Nenhum dos dois vira zero numa conta. */
export const situacaoDe = (r: Registro, campo: string): Situacao => (r.p[campo] === "na" ? "na" : valoresDe(r, campo).length ? "valor" : "semDado");

const naCondicao = (v: Valor<unknown>, cond: Condicao): boolean =>
  (Object.keys(cond) as ChaveCondicao[]).every((k) => {
    const a = v.cond?.[k];
    const b = cond[k];
    return b === undefined || (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)) : a === b);
  });

/** Valores numéricos do campo, só os da condição pedida (`{ tensao: 6 }`). Não interpola. */
export const numeros = (r: Registro, campo: string, cond: Condicao = {}): Valor[] =>
  valoresDe(r, campo).filter((v): v is Valor => typeof v.v === "number" && naCondicao(v, cond));

/** O número do campo, ou indefinido se não há dado, não se aplica ou sobra mais de um valor na condição pedida. */
export function numero(r: Registro, campo: string, cond?: Condicao): number | undefined {
  const l = numeros(r, campo, cond);
  return l.length === 1 ? l[0].v : undefined;
}

// ---------------------------------------------------------------- busca

export interface ItemDoIndice { registro: Registro; palavras: string; colado: string; nome: string }
export type Indice = ItemDoIndice[];

const colar = (s: string): string => semAcento(s).replace(/[^a-z0-9]+/g, "");

/** Índice em memória, montado na carga da categoria. */
export const montarIndice = (registros: Registro[]): Indice =>
  registros.map((registro) => {
    const nome = `${registro.fabricante} ${registro.modelo}`;
    const tudo = `${nome} ${registro.codigo ?? ""}`;
    return { registro, nome, palavras: semAcento(tudo), colado: colar(tudo) };
  });

export interface Consulta {
  /** todas as palavras, em fabricante, modelo ou código; sem acento e sem traço */
  texto?: string;
  categoria?: Categoria;
  fabricantes?: string[];
  estados?: Registro["estado"][];
  /** na unidade do campo; `cond` restringe a condição (torque em 6 V). Basta um valor do registro dentro da faixa. */
  faixas?: { campo: string; min?: number; max?: number; cond?: Condicao }[];
  /** basta um dos valores; texto com vários itens é separado por ";" */
  listas?: { campo: string; valores: (string | boolean)[] }[];
  /** só o que já dá para desenhar ("forma") ou já aceita amparo ("apoio") */
  pronto?: "forma" | "apoio";
  /** campo numérico; ausente = fabricante e modelo. Quem não tem o dado vai para o fim nos dois sentidos. */
  ordem?: { campo: string; decrescente?: boolean; cond?: Condicao };
}

export interface Resultado {
  registros: Registro[];
  /** quantos passariam em tudo, mas não têm o dado de uma faixa ou lista: a tela mostra "12 sem dado" */
  semDado: number;
}

const ordenador = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

export function buscar(indice: Indice, q: Consulta): Resultado {
  const palavras = semAcento(q.texto ?? "").split(/\s+/).filter(Boolean);
  let semDado = 0;
  const achados = indice.filter(({ registro: r, palavras: t, colado }) => {
    if (q.categoria && r.categoria !== q.categoria) return false;
    if (q.fabricantes?.length && !q.fabricantes.includes(r.fabricante)) return false;
    if (q.estados?.length && !q.estados.includes(r.estado)) return false;
    if (!palavras.every((w) => t.includes(w) || (colar(w) !== "" && colado.includes(colar(w))))) return false;
    if (q.pronto && faltaPara(r, q.pronto).length) return false;
    let falta = false;
    for (const f of q.faixas ?? []) {
      if (f.min === undefined && f.max === undefined) continue;
      const vs = numeros(r, f.campo, f.cond);
      if (!vs.length) falta = true;
      else if (!vs.some(({ v }) => v >= (f.min ?? -Infinity) && v <= (f.max ?? Infinity))) return false;
    }
    for (const l of q.listas ?? []) {
      if (!l.valores.length) continue;
      const vs = valoresDe(r, l.campo).flatMap(({ v }): unknown[] => (typeof v === "string" ? itensDoTexto(v) : [v]));
      if (!vs.length) falta = true;
      else if (!vs.some((v) => l.valores.includes(v as string | boolean))) return false;
    }
    if (falta) semDado++;
    return !falta;
  });
  const nome = (a: ItemDoIndice, b: ItemDoIndice) => ordenador.compare(a.nome, b.nome) || ordenador.compare(a.registro.id, b.registro.id);
  const o = q.ordem;
  if (!o) return { registros: achados.sort(nome).map((i) => i.registro), semDado };
  // com vários valores na condição, compara o que a ordem põe na frente: o menor na crescente, o maior na decrescente
  const chave = new Map(achados.map((i) => {
    const vs = numeros(i.registro, o.campo, o.cond).map((v) => v.v);
    return [i, vs.length ? (o.decrescente ? Math.max(...vs) : Math.min(...vs)) : undefined];
  }));
  achados.sort((a, b) => {
    const x = chave.get(a);
    const y = chave.get(b);
    if (x === undefined || y === undefined) return x === y ? nome(a, b) : x === undefined ? 1 : -1;
    return (o.decrescente ? y - x : x - y) || nome(a, b);
  });
  return { registros: achados.map((i) => i.registro), semDado };
}

/** Opções de um filtro de lista com a contagem, das mais comuns para as menos. `campo` "fabricante" também vale. */
export function opcoesDe(registros: Registro[], campo: string): { valor: string | boolean; quantos: number }[] {
  const conta = new Map<string | boolean, number>();
  for (const r of registros) {
    const vs = campo === "fabricante" ? [r.fabricante] : valoresDe(r, campo).flatMap(({ v }): (string | boolean)[] => (typeof v === "string" ? itensDoTexto(v) : typeof v === "boolean" ? [v] : []));
    for (const v of new Set(vs)) conta.set(v, (conta.get(v) ?? 0) + 1);
  }
  return [...conta].map(([valor, quantos]) => ({ valor, quantos })).sort((a, b) => b.quantos - a.quantos || ordenador.compare(String(a.valor), String(b.valor)));
}

/** Menor e maior valor de um campo, para os limites do filtro de faixa. Indefinido se ninguém tem o dado. */
export function extremosDe(registros: Registro[], campo: string, cond?: Condicao): [number, number] | undefined {
  let min = Infinity;
  let max = -Infinity;
  for (const r of registros) for (const { v } of numeros(r, campo, cond)) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return min <= max ? [min, max] : undefined;
}
