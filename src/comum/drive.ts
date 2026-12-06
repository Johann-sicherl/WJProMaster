// Google Drive como cópia do cofre do WJPDM (mesma interface das outras cópias: Repositorio).
// Acesso pelo navegador com o login do Google (Google Identity Services, token de 1 hora) e
// escopo drive.file: o app só enxerga o que ele mesmo criou no Drive (a pasta WJPDM).
//
// No Drive:  Meu Drive/WJPDM/<pastas>/<arquivo>        ← arquivo atual (o Drive guarda revisões)
//            Meu Drive/WJPDM/<pastas>/<nome> (versões)/<nome> v<n>.<ext>  ← cópia de cada GO-IN
//            Meu Drive/WJPDM/.wjpdm/indice.json        ← índice do cofre
//            Meu Drive/WJPDM/.wjpdm/blobs/<id>         ← conteúdo de cada versão
//            Meu Drive/WJPDM/.wjpdm/visiveis.json      ← o que já foi gravado em <pastas> (id no Drive)
//            Meu Drive/WJPDM/.wjpdm/pastas.json        ← pasta do cofre → id da pasta no Drive
//
// As pastas e os arquivos que o app criou são achados pelo id (não pelo nome): nada de pastas
// duplicadas. O cofre manda (15/11/2026): mudanças feitas à mão no Drive não entram no cofre; a
// sincronia põe os visíveis de volta como o cofre está. Nada é apagado de vez: o que sai vai para a
// lixeira do Drive (trashed), nunca DELETE.

import { caminhoDaPasta, visiveisDoIndice, type Indice, type Repositorio } from "../pdm/sincronia";

/** Cliente OAuth do projeto WJProMaster no Google Cloud (público; a chave secreta não é usada). */
export const CLIENTE_GOOGLE = "751073631393-8tmbbv019s57975tbfv4h1g11gsahunb.apps.googleusercontent.com";
const ESCOPO = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const PASTA = "application/vnd.google-apps.folder";

/** Destino na nuvem (registrado no cofre). */
export interface DestinoNuvem {
  nome: string;
  conectado(): boolean;
  situacao(): string;
  conectar(): Promise<void>;
  /** Renova o acesso vencido (abre a janela do Google; precisa de um toque recente). `motivo`: registro das aberturas. */
  renovar(motivo?: string): Promise<boolean>;
  /** Gesto explícito do usuário ("Conectar agora"): sempre abre a escolha de conta, ignora trava presa. */
  conectarAgora?(motivo?: string): Promise<boolean>;
  /** Motivo, em texto claro, da última tentativa que não conectou ("" se a última deu certo). */
  ultimoErro?(): string;
  /** Já autorizado e o acesso vence em menos de `ms` (ou já venceu): vale renovar no próximo toque. */
  vencendo?(ms: number): boolean;
  /** Renova já (dentro de um toque), mesmo que ainda não tenha vencido. */
  renovarAgora?(motivo?: string): Promise<boolean>;
  /** Carrega antes o que a renovação precisa (a janela abre logo no toque). */
  preparar?(): void;
  repositorio(): Repositorio;
}

export class ErroDrive extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

// ---------- repositório (só fetch: testável com um Drive simulado) ----------

type Buscar = typeof fetch;
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
/** Metadados de um item do Drive (null = sumiu, na lixeira ou fora do alcance do app). */
type Meta = { id: string; name: string; parents?: string[]; mimeType?: string; trashed?: boolean };
/** Arquivo visível gravado: caminho no cofre, conteúdo, id no Drive, pasta onde foi posto no Drive e pasta do cofre. */
type RegVis = { caminho: string[]; blob: string; drive: string; pai?: string; pasta?: string };
/** Pasta do cofre → pasta no Drive (e a pasta-mãe no cofre). */
type RegPastas = Record<string, { caminho: string[]; drive: string; pai?: string | null }>;
const CAMPOS = "id,name,parents,mimeType,trashed";
const igual = (a?: string[], b?: string[]) => !!a && !!b && a.length === b.length && a.every((x, k) => x === b[k]);

export class RepositorioDrive implements Repositorio {
  nome = "Google Drive";
  /** O Drive é cópia de publicação: só recebe o que passou por GO-IN. */
  publicado = true;
  private ids = new Map<string, string>(); // caminho de pasta → id
  private blobIds: Map<string, string> | null = null;
  constructor(private token: () => string, private buscar: Buscar = (...a) => fetch(...a)) {}

  private async req(url: string, init: RequestInit = {}): Promise<Response> {
    // rede "pendurada" (Wi-Fi sem internet): desiste a tempo, em vez de travar a sincronia e o salvar
    const envio = !!init.body;
    const limite = typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(envio ? 120000 : 15000) : undefined;
    const r = await this.buscar(url, { ...init, ...(limite && !init.signal ? { signal: limite } : {}), headers: { ...(init.headers ?? {}), Authorization: `Bearer ${this.token()}` } }).catch((e: Error) => {
      throw new ErroDrive(0, e?.name === "TimeoutError" || e?.name === "AbortError" ? "sem resposta do Google (sem internet?)" : "sem conexão com o Google");
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      throw new ErroDrive(r.status, r.status === 401 ? "acesso ao Google vencido (reconecte)" : r.status === 403 ? "o Google recusou o acesso (confira o usuário de teste e o escopo drive.file)" : `Drive respondeu ${r.status} ${t.slice(0, 120)}`);
    }
    return r;
  }
  private async listar(consulta: string, campos = "id,name"): Promise<Meta[]> {
    const out: Meta[] = [];
    let pagina = "";
    do {
      const u = `${API}?q=${encodeURIComponent(consulta)}&fields=${encodeURIComponent(`nextPageToken,files(${campos})`)}&pageSize=1000&spaces=drive${pagina ? `&pageToken=${pagina}` : ""}`;
      const j = (await (await this.req(u)).json()) as { files: Meta[]; nextPageToken?: string };
      out.push(...j.files);
      pagina = j.nextPageToken ?? "";
    } while (pagina);
    return out;
  }
  /** Pasta pelo caminho (a partir de Meu Drive), criando o que faltar. */
  private async pasta(caminho: string[]): Promise<string> {
    let pai = "root";
    for (let k = 0; k < caminho.length; k++) {
      const chave = caminho.slice(0, k + 1).join("/");
      let id = this.ids.get(chave);
      if (!id) {
        const achadas = await this.listar(`name='${q(caminho[k])}' and '${pai}' in parents and mimeType='${PASTA}' and trashed=false`);
        id = achadas[0]?.id;
        if (!id) {
          const r = await this.req(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: caminho[k], mimeType: PASTA, parents: [pai] }) });
          id = ((await r.json()) as { id: string }).id;
        }
        this.ids.set(chave, id);
      }
      pai = id;
    }
    return pai;
  }
  /** Pasta pelo caminho, sem criar (undefined se não existe). */
  private async acharPasta(caminho: string[]): Promise<string | undefined> {
    let pai = "root";
    for (const n of caminho) {
      const id = (await this.listar(`name='${q(n)}' and '${pai}' in parents and mimeType='${PASTA}' and trashed=false`))[0]?.id;
      if (!id) return undefined;
      pai = id;
    }
    return pai;
  }
  private async arquivoNa(pasta: string, nome: string): Promise<string | undefined> {
    return (await this.listar(`name='${q(nome)}' and '${pasta}' in parents and trashed=false`))[0]?.id;
  }
  private async baixar(id: string): Promise<Blob> {
    return (await this.req(`${API}/${id}?alt=media`)).blob();
  }
  /** Cria (multipart: dados + nome/pasta) ou atualiza o conteúdo de um arquivo existente. */
  private async enviar(dados: Blob, nome: string, pasta: string, id?: string): Promise<string> {
    if (id) {
      await this.req(`${UPLOAD}/${id}?uploadType=media&fields=id`, { method: "PATCH", body: dados });
      return id;
    }
    const fronteira = `wjpdm${Math.random().toString(36).slice(2)}`;
    const corpo = new Blob([
      `--${fronteira}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nome, parents: [pasta] })}\r\n`,
      `--${fronteira}\r\nContent-Type: ${dados.type || "application/octet-stream"}\r\n\r\n`, dados, `\r\n--${fronteira}--`,
    ]);
    const r = await this.req(`${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${fronteira}` }, body: corpo });
    return ((await r.json()) as { id: string }).id;
  }

  /** Texto de um arquivo fora do cofre (ex.: Meu Drive/WJTaskPlan/tarefas.json); null se não existe. */
  async lerArquivo(pasta: string[], nome: string): Promise<string | null> {
    const p = await this.acharPasta(pasta);
    const id = p && (await this.arquivoNa(p, nome));
    return id ? (await this.baixar(id)).text() : null;
  }
  /** Grava (cria ou atualiza no lugar) um arquivo fora do cofre. */
  async gravarArquivo(pasta: string[], nome: string, dados: Blob) {
    const p = await this.pasta(pasta);
    await this.enviar(dados, nome, p, await this.arquivoNa(p, nome));
  }

  private base?: Promise<{ raiz: string; sis: string }>;
  /** Meu Drive/WJPDM e WJPDM/.wjpdm, pelo nome (criadas se faltarem). */
  private localizar() {
    return (this.base ??= (async () => {
      const raiz = await this.pasta(["WJPDM"]);
      const sis = await this.pasta(["WJPDM", ".wjpdm"]);
      return { raiz, sis };
    })());
  }
  private sis = () => this.localizar().then((b) => b.sis);
  private blobsPasta = () => this.localizar().then(() => this.pasta(["WJPDM", ".wjpdm", "blobs"]));

  async lerIndice(): Promise<Indice | null> {
    const id = await this.arquivoNa(await this.sis(), "indice.json");
    if (!id) return null;
    const i = JSON.parse(await (await this.baixar(id)).text()) as Indice;
    if (i.formato !== "wjpdm-indice") throw new Error("índice do cofre inválido no Drive");
    return i;
  }
  async gravarIndice(i: Indice) {
    const sis = await this.sis();
    await this.enviar(new Blob([JSON.stringify(i)], { type: "application/json" }), "indice.json", sis, await this.arquivoNa(sis, "indice.json"));
  }
  async listarBlobs() {
    const lista = await this.listar(`'${await this.blobsPasta()}' in parents and trashed=false`);
    this.blobIds = new Map(lista.map((f) => [f.name, f.id]));
    return new Set(this.blobIds.keys());
  }
  async lerBlob(id: string) {
    if (!this.blobIds) await this.listarBlobs();
    const d = this.blobIds!.get(id);
    return d ? this.baixar(d) : undefined;
  }
  async gravarBlob(id: string, b: Blob) {
    const d = await this.enviar(b, id, await this.blobsPasta());
    this.blobIds?.set(id, d);
  }
  /** Conteúdo que nenhum arquivo usa mais: para a lixeira do Drive (nunca DELETE). */
  async apagarBlob(id: string) {
    if (!this.blobIds) await this.listarBlobs();
    const d = this.blobIds!.get(id);
    if (d) await this.req(`${API}/${d}?fields=id`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
    this.blobIds!.delete(id);
  }

  // ---------- arquivos visíveis (Meu Drive/WJPDM/<pastas>) ----------

  /** Metadados lidos nesta sincronia (cada sincronia usa um repositório novo). */
  private metas = new Map<string, Meta | null>();
  private estado?: Promise<{ vis: Record<string, RegVis>; idVis?: string; pastas: RegPastas; idPastas?: string }>;
  private raiz = () => this.localizar().then((b) => b.raiz);

  private async meta(id: string): Promise<Meta | null> {
    if (this.metas.has(id)) return this.metas.get(id)!;
    const m = await this.req(`${API}/${id}?fields=${CAMPOS}`)
      .then((r) => r.json() as Promise<Meta>)
      .catch((e) => {
        if (e instanceof ErroDrive && e.status === 404) return null; // apagado de vez ou fora do alcance (drive.file)
        throw e;
      });
    this.metas.set(id, m && !m.trashed ? m : null);
    return this.metas.get(id)!;
  }
  /** Leva o item para a pasta `pai` com o nome `nome` (PATCH: mesmo id, sem recriar). */
  private async colocar(id: string, nome: string, pai: string): Promise<"ok" | "sumiu" | "preso"> {
    const m = await this.meta(id);
    if (!m) return "sumiu";
    const pais = m.parents ?? [];
    if (m.name === nome && pais.length === 1 && pais[0] === pai) return "ok";
    const tirar = pais.filter((p) => p !== pai);
    const params = [...(pais.includes(pai) ? [] : [`addParents=${pai}`]), ...(tirar.length ? [`removeParents=${tirar.join(",")}`] : [])];
    try {
      await this.req(`${API}/${id}?${[...params, "fields=id"].join("&")}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nome }) });
    } catch (e) {
      // item posto à mão numa pasta fora do alcance do drive.file: o app não consegue tirar de lá
      if (e instanceof ErroDrive && (e.status === 403 || e.status === 404)) return "preso";
      throw e;
    }
    this.metas.set(id, { ...m, name: nome, parents: [pai] });
    return "ok";
  }
  /** Para a lixeira do Drive (recuperável lá por 30 dias): nunca apagar de vez o que está à vista. */
  private lixeira(id: string) {
    this.metas.set(id, null);
    return this.req(`${API}/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) }).then(() => {}, () => {});
  }
  /**
   * Pasta nova em `pai`. `procurar`: antes, reaproveita a do app com o mesmo nome (só quando não há id
   * guardado dela, ex.: pastas.json perdido); com id guardado, a pasta é sempre achada pelo id.
   */
  private async criarPasta(nome: string, pai: string, procurar = true): Promise<string> {
    const achada = procurar ? (await this.listar(`name='${q(nome)}' and '${pai}' in parents and mimeType='${PASTA}' and trashed=false`))[0]?.id : undefined;
    if (achada) return achada;
    const r = await this.req(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nome, mimeType: PASTA, parents: [pai] }) });
    return ((await r.json()) as { id: string }).id;
  }

  /**
   * visiveis.json e pastas.json. O pastas.json antigo (só caminhos) passa a ter o id de cada pasta,
   * achado pela pasta-mãe dos arquivos que estavam dentro dela — assim uma pasta já renomeada à mão
   * antes desta versão também é reconhecida.
   */
  private carregar(i: Indice) {
    return (this.estado ??= (async () => {
      const sis = await this.sis();
      const idVis = await this.arquivoNa(sis, "visiveis.json");
      const vis: Record<string, RegVis> = idVis ? JSON.parse(await (await this.baixar(idVis)).text()) : {};
      const idPastas = await this.arquivoNa(sis, "pastas.json");
      const bruto: unknown = idPastas ? JSON.parse(await (await this.baixar(idPastas)).text()) : { pastas: {} };
      let pastas: RegPastas;
      if (Array.isArray(bruto)) {
        pastas = {};
        const antigos = bruto as string[][];
        const raiz = await this.raiz();
        for (const p of [...i.pastas].sort((a, b) => caminhoDaPasta(i, a.id).length - caminhoDaPasta(i, b.id).length)) {
          const c = caminhoDaPasta(i, p.id);
          if (!antigos.some((x) => igual(x, c))) continue;
          const votos = new Map<string, number>();
          for (const v of Object.entries(vis).filter(([k, x]) => !k.includes("#") && igual(x.caminho.slice(0, -1), c)).slice(0, 5).map(([, x]) => x)) {
            const pai = (await this.meta(v.drive))?.parents?.[0];
            if (pai && pai !== raiz) votos.set(pai, (votos.get(pai) ?? 0) + 1);
          }
          let id = [...votos.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
          if (!id) {
            const pai = p.pai ? pastas[p.pai]?.drive : raiz;
            id = pai && (await this.listar(`name='${q(p.nome)}' and '${pai}' in parents and mimeType='${PASTA}' and trashed=false`))[0]?.id;
          }
          if (id) pastas[p.id] = { caminho: c, drive: id };
        }
      } else pastas = (bruto as { pastas: RegPastas }).pastas ?? {};
      return { vis, idVis, pastas, idPastas };
    })());
  }

  /**
   * Arquivos legíveis em Meu Drive/WJPDM, iguais ao cofre: conteúdo atualizado no lugar (o Drive
   * guarda as revisões), mover/renomear pelo id, pastas pelo id (também as "(versões)"). O que sai
   * vai para a lixeira do Drive.
   */
  async gravarVisiveis(i: Indice, lerBlob: (id: string) => Promise<Blob | undefined>) {
    const sis = await this.sis();
    const raiz = await this.raiz();
    const { vis: antes, idVis, pastas: pastasAntes, idPastas } = await this.carregar(i);
    // 1. pastas do cofre (também as vazias), das mais rasas para as mais fundas
    const pastasAgora: RegPastas = {};
    const presas = new Set<string>(); // ficaram numa pasta criada à mão: não vão para a lixeira
    const fundura = new Map(i.pastas.map((p) => [p.id, caminhoDaPasta(i, p.id)]));
    for (const p of [...i.pastas].sort((a, b) => fundura.get(a.id)!.length - fundura.get(b.id)!.length)) {
      const rec = pastasAntes[p.id];
      const pai = p.pai && pastasAgora[p.pai] ? pastasAgora[p.pai].drive : raiz;
      let id: string | undefined = rec?.drive;
      if (id) {
        const r = await this.colocar(id, p.nome, pai);
        if (r === "preso") presas.add(id);
        if (r !== "ok") id = undefined;
      }
      // excluída à mão e mantida no cofre (tem arquivos que não saem): recriada, sem procurar pelo nome
      id ??= await this.criarPasta(p.nome, pai, !rec);
      pastasAgora[p.id] = { caminho: fundura.get(p.id)!, drive: id, pai: p.pai ?? null };
    }
    const pastaDe = new Map(Object.values(pastasAgora).map((x) => [JSON.stringify(x.caminho), x.drive]));
    const versoes = new Map<string, string>(); // "<pasta>/<nome> (versões)" → id
    // pasta "(versões)" de cada arquivo pelo id guardado: acompanha o arquivo movido/renomeado à mão
    const versoesAntes = new Map<string, string>();
    for (const [k, v] of Object.entries(antes)) if (k.includes("#") && v.pai) versoesAntes.set(k.split("#")[0], v.pai);
    const pastaVersoes = async (pai: string, nome: string, arquivo: string) => {
      const k = `${pai}/${nome}`;
      if (!versoes.has(k)) {
        let id = versoesAntes.get(arquivo);
        if (id) {
          const r = await this.colocar(id, nome, pai);
          if (r === "preso") presas.add(id);
          if (r !== "ok") id = undefined;
        }
        versoes.set(k, id ?? (await this.criarPasta(nome, pai)));
      }
      return versoes.get(k)!;
    };
    // 2. arquivos (e, ao lado, as pastas de versões)
    const agora: Record<string, RegVis> = {};
    const pastaDoArquivo = new Map(i.arquivos.map((a) => [a.id, a.pasta]));
    for (const { chave: k, caminho, blob } of visiveisDoIndice(i)) {
      const v = antes[k];
      const versao = k.includes("#");
      const dirPrincipal = caminho.slice(0, versao ? -2 : -1);
      const principal = dirPrincipal.length ? pastaDe.get(JSON.stringify(dirPrincipal)) : raiz;
      if (!principal) continue;
      const pasta = versao ? await pastaVersoes(principal, caminho[caminho.length - 2], k.split("#")[0]) : principal;
      const nome = caminho[caminho.length - 1];
      let drive: string | undefined = v?.drive;
      if (drive && v.blob !== blob) {
        const dados = await lerBlob(blob);
        if (!dados) continue;
        drive = await this.enviar(dados, nome, pasta, drive).catch((e) => {
          if (e instanceof ErroDrive && e.status === 404) return undefined; // apagado à mão no Drive
          throw e;
        });
      }
      if (drive) {
        const r = await this.colocar(drive, nome, pasta);
        if (r === "preso") presas.add(drive);
        if (r !== "ok") drive = undefined;
      }
      if (!drive) {
        const dados = await lerBlob(blob);
        if (!dados) continue;
        // sem registro (sincronia anterior interrompida antes de gravar visiveis.json): reaproveita o
        // arquivo com o mesmo nome que já está lá, em vez de criar outro igual
        const ja = !v ? await this.arquivoNa(pasta, nome) : undefined;
        drive = ja && !Object.values(agora).some((x) => x.drive === ja) ? await this.enviar(dados, nome, pasta, ja) : await this.enviar(dados, nome, pasta);
      }
      agora[k] = { caminho, blob, drive, pai: pasta, pasta: pastaDoArquivo.get(k.split("#")[0]) };
    }
    // 3. o que saiu do cofre (lixeira, destruído): para a lixeira do Drive, nunca apagado de vez
    const usados = new Set(Object.values(agora).map((x) => x.drive));
    for (const v of Object.values(antes)) if (!usados.has(v.drive) && !presas.has(v.drive)) await this.lixeira(v.drive);
    // pastas de versões que ficaram sem nada (arquivo excluído, renomeado ou movido)
    const pastasDeVersoes = async (x: Record<string, RegVis>) => {
      const r = new Set<string>();
      for (const [k, v] of Object.entries(x)) {
        if (!k.includes("#")) continue;
        const pai = v.pai ?? this.metas.get(v.drive)?.parents?.[0] ?? (await this.acharPasta(["WJPDM", ...v.caminho.slice(0, -1)]));
        if (pai) r.add(pai);
      }
      return r;
    };
    const versoesAgora = await pastasDeVersoes(agora);
    for (const id of await pastasDeVersoes(antes)) if (!versoesAgora.has(id) && !presas.has(id)) await this.lixeira(id);
    // pastas excluídas do cofre: lixeira do Drive (as mais fundas primeiro)
    const vivas = new Set(Object.values(pastasAgora).map((x) => x.drive));
    for (const [id, rec] of Object.entries(pastasAntes).sort((a, b) => b[1].caminho.length - a[1].caminho.length)) {
      if (pastasAgora[id] || vivas.has(rec.drive) || presas.has(rec.drive)) continue;
      await this.lixeira(rec.drive);
    }
    await this.enviar(new Blob([JSON.stringify(agora)], { type: "application/json" }), "visiveis.json", sis, idVis);
    await this.enviar(new Blob([JSON.stringify({ formato: 2, pastas: pastasAgora })], { type: "application/json" }), "pastas.json", sis, idPastas);
    this.estado = undefined;
  }
}

// ---------- login do Google (Google Identity Services) ----------
//
// 15/11/2026 (Johann: "a janela de login aparece várias vezes, mesmo já conectado"). Causas medidas:
// cada página e cada janela aberta renovava sozinha no primeiro toque (o token é comum a todas, mas a
// decisão era de cada uma) e a janela abria com o seletor de conta. Agora:
// - uma renovação só para todas as páginas e janelas: trava em localStorage (`wjgoogle:trava`); quem
//   chega com a trava ocupada espera o token novo que a outra janela grava (evento `storage`);
// - token ainda válido gravado por outra janela: nenhuma janela abre;
// - `login_hint` com a conta já autorizada e `prompt: "none"`: a janela pisca e fecha, sem seletor;
//   se o Google pedir interação (sessão do Google encerrada), a próxima vez abre normal;
// - cada abertura fica registrada (`wjgoogle:aberturas`: quando, página, janela, motivo, resultado),
//   visível no WJPDM › Ferramentas › Login do Google.
// O que sobra até a G5: o token vale 1 h e o navegador só deixa abrir a janela num toque; sem um
// servidor guardando o token de renovação, a janela ainda pisca uma vez por hora de uso.

interface ClienteToken {
  requestAccessToken(o?: { prompt?: string; login_hint?: string }): void;
}
type RespostaToken = { access_token?: string; expires_in?: number; error?: string };
type Google = { accounts: { oauth2: { initTokenClient(o: { client_id: string; scope: string; login_hint?: string; callback: (r: RespostaToken) => void; error_callback?: (e: { type?: string }) => void }): ClienteToken } } };
const CHAVE = "wjgoogle:acesso";
const CONTA = "wjgoogle:conta";
const TRAVA = "wjgoogle:trava";
const ABERTURAS = "wjgoogle:aberturas";
const INTERACAO = "wjgoogle:interacao";
const ULTIMA_AUTO = "wjgoogle:ultimaAuto";
const ERRO = "wjgoogle:erro"; // código da última tentativa que falhou (some quando conecta)
const PAUSA_AUTO = "wjgoogle:pausaAuto"; // renovação silenciosa falhou: só o botão tenta de novo

const ler = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const gravar = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* sem armazenamento */
  }
};
function lerAcesso(): { token: string; expira: number } | null {
  try {
    return JSON.parse(ler(CHAVE) ?? "null");
  } catch {
    return null;
  }
}
const autorizado = () => ler("wjgoogle:autorizado") === "1";

let script: Promise<Google> | null = null;
function carregarGoogle(): Promise<Google> {
  return (script ??= new Promise((ok, erro) => {
    const g = (window as unknown as { google?: Google }).google;
    if (g?.accounts) return ok(g);
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => ok((window as unknown as { google: Google }).google);
    s.onerror = () => {
      script = null;
      erro(new Error("sem internet para falar com o Google"));
    };
    document.head.append(s);
  }));
}

/**
 * Um pedido por vez, que sempre termina (10/11/2026): enquanto um pedido está aberto, quem pedir de
 * novo recebe a mesma promessa; e ela termina com `valorNoPrazo` depois de `prazo` ms mesmo que a
 * resposta nunca chegue. Causa do GO-IN travado: a renovação do primeiro toque e o toque do GO-IN
 * pediam a janela do Google juntos, o Google respondia a um só e a sincronia esperava para sempre.
 */
export function pedidoUnico<T>(fazer: (terminar: (v: T) => void) => void, prazo: number, valorNoPrazo: T): () => Promise<T> {
  let aberto: Promise<T> | null = null;
  return () =>
    (aberto ??= new Promise<T>((ok) => {
      let feito = false;
      const terminar = (v: T) => {
        if (feito) return;
        feito = true;
        clearTimeout(relogio);
        aberto = null;
        ok(v);
      };
      const relogio = setTimeout(() => terminar(valorNoPrazo), prazo);
      try {
        fazer(terminar);
      } catch {
        terminar(valorNoPrazo);
      }
    }));
}

// ---------- trava e registro (puros: testados em scripts/teste-drive.ts) ----------

/** Trava da renovação, comum a todas as páginas e janelas (localStorage). */
export interface TravaGoogle {
  dono: string;
  ate: number;
}
/** A trava está com outra janela e ainda vale? */
export const travadoPorOutra = (t: TravaGoogle | null, eu: string, agora: number) => !!t && t.dono !== eu && t.ate > agora;

/** Uma abertura (ou abertura evitada) da janela do Google. */
export interface AberturaGoogle {
  /** ISO */
  quando: string;
  pagina: string;
  janela: string;
  /** por que a janela foi pedida */
  motivo: string;
  /** "none" (sem seletor), "consent" (1ª autorização) ou "" (normal) */
  modo: string;
  /** ok, recusado (fechada/erro), sem resposta, evitada (token já renovado por outra janela) */
  resultado?: "ok" | "recusado" | "sem resposta" | "evitada";
  /** código do erro (popup_closed, interaction_required…), quando houve */
  erro?: string;
  /** "Conectar agora" (gesto explícito) */
  explicito?: boolean;
}

/** Texto claro para o código do erro do Google (aparece na faixa "Cofre:"). */
export function textoDoErro(codigo: string): string {
  const c = codigo.toLowerCase();
  if (!c) return "";
  if (c === "sem_internet") return "Sem internet para falar com o Google — confira a conexão e toque Conectar agora.";
  if (c === "popup_failed_to_open") return "O navegador bloqueou a janela do Google — permita janelas deste app e toque Conectar agora.";
  if (c === "popup_closed") return "A janela do Google foi fechada antes de terminar — toque Conectar agora e conclua nela.";
  if (c === "sem_resposta") return "A janela do Google não respondeu (ficou em branco ou foi bloqueada) — toque Conectar agora.";
  if (/interaction|login_required|consent|account_selection/.test(c)) return "O Google pediu para entrar de novo — toque Conectar agora.";
  if (/access_denied/.test(c)) return "O Google negou o acesso (conta fora da lista de teste ou permissão recusada) — toque Conectar agora e escolha a conta certa.";
  return `O Google não liberou o acesso (${codigo}) — toque Conectar agora.`;
}
export const MAX_ABERTURAS = 200;

/** Junta o registro: a mais recente primeiro, no máximo 200. */
export const registrar = (lista: AberturaGoogle[], a: AberturaGoogle) => [a, ...lista].slice(0, MAX_ABERTURAS);

/** Quantas janelas abriram (sem as evitadas), por página, janela, hora e motivo, nas últimas `horas`. */
export function resumoAberturas(lista: AberturaGoogle[], agora: number, horas = 24) {
  const desde = agora - horas * 3600000;
  const recentes = lista.filter((a) => Date.parse(a.quando) >= desde);
  const abertas = recentes.filter((a) => a.resultado !== "evitada");
  const contar = (f: (a: AberturaGoogle) => string) => {
    const m: Record<string, number> = {};
    for (const a of abertas) m[f(a)] = (m[f(a)] ?? 0) + 1;
    return m;
  };
  const hora = (a: AberturaGoogle) => {
    const d = new Date(a.quando);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}h`;
  };
  return {
    abertas: abertas.length,
    evitadas: recentes.length - abertas.length,
    semSeletor: abertas.filter((a) => a.modo === "none").length,
    porPagina: contar((a) => a.pagina),
    porJanela: contar((a) => a.janela),
    porHora: contar(hora),
    porMotivo: contar((a) => a.motivo),
  };
}

const lerAberturas = (): AberturaGoogle[] => {
  try {
    const r = JSON.parse(ler(ABERTURAS) ?? "[]");
    return Array.isArray(r) ? r : [];
  } catch {
    return [];
  }
};
/** Registro das aberturas da janela do Google neste aparelho (mais recentes primeiro). */
export const aberturasGoogle = lerAberturas;
const anotar = (a: AberturaGoogle) => gravar(ABERTURAS, JSON.stringify(registrar(lerAberturas(), a)));

const eu = () => {
  if (!window.name.startsWith("wj:")) window.name = `wj:${Math.random().toString(36).slice(2, 10)}`;
  return window.name.slice(3);
};
const pagina = () => location.pathname.replace(/\/index\.html$/, "/").split("/").filter(Boolean).filter((x) => x !== "WJProMaster").join("/") || "início";
const lerTrava = (): TravaGoogle | null => {
  try {
    const t = JSON.parse(ler(TRAVA) ?? "null") as TravaGoogle | null;
    // trava presa (janela fechada no meio do pedido) ou lixo: expira sozinha
    return t && typeof t.ate === "number" && t.ate - Date.now() <= PRAZO_TRAVA ? t : null;
  } catch {
    return null;
  }
};

const PRAZO_GOOGLE = 120000;
const PRAZO_TRAVA = 45000; // trava de outra janela: vale no máximo isto (janela fechada não a solta) // a janela do Google nunca segura o app mais que isto
const ESPERA_AO_VOLTAR = 4000; // voltou para o app sem resposta: a janela foi fechada sem aviso
const RENOVAR_AUTO = 10 * 60 * 1000; // renovação automática (primeiro toque): uma por 10 min entre todas as janelas

/** Espera a outra janela terminar a renovação: token novo gravado, trava solta ou fim do prazo. */
function esperarOutraJanela(ate: number): Promise<boolean> {
  return new Promise((ok) => {
    const fim = (v: boolean) => {
      removeEventListener("storage", ouvir);
      clearTimeout(relogio);
      ok(v);
    };
    const ouvir = (e: StorageEvent) => {
      if (e.key === CHAVE && valido()) fim(true);
      else if (e.key === TRAVA && !travadoPorOutra(lerTrava(), eu(), Date.now())) fim(valido());
    };
    addEventListener("storage", ouvir);
    const relogio = setTimeout(() => fim(valido()), Math.max(0, Math.min(PRAZO_GOOGLE, ate - Date.now())));
  });
}

let pedido: { modo: string; conta: string } = { modo: "", conta: "" };
let detalhe = ""; // código do erro da última resposta do Google
type Resposta = "ok" | "recusado" | "sem resposta" | "interacao";
const criarPedido = () =>
  pedidoUnico<Resposta>((terminar) => {
    void carregarGoogle().then((g) => {
      // fechada sem o Google avisar (acontece no Android/PWA): ao voltar para o app, desiste em 4 s
      const aoVoltar = () => setTimeout(() => ((detalhe ||= "sem_resposta"), terminar("sem resposta")), ESPERA_AO_VOLTAR);
      addEventListener("focus", aoVoltar, { once: true });
      const c = g.accounts.oauth2.initTokenClient({
        client_id: CLIENTE_GOOGLE,
        scope: ESCOPO,
        ...(pedido.conta ? { login_hint: pedido.conta } : {}),
        callback: (r) => {
          removeEventListener("focus", aoVoltar);
          if (!r.access_token) {
            detalhe = r.error || "unknown";
            return terminar(/interaction|login|consent|account/.test(r.error ?? "") ? "interacao" : "recusado");
          }
          gravar(CHAVE, JSON.stringify({ token: r.access_token, expira: Date.now() + (r.expires_in ?? 3600) * 1000 }));
          gravar("wjgoogle:autorizado", "1");
          terminar("ok");
        },
        error_callback: (e) => {
          removeEventListener("focus", aoVoltar);
          detalhe = e?.type || "popup_closed"; // janela fechada ou bloqueada
          terminar("recusado");
        },
      });
      // prompt "" (vazio) não manda o parâmetro: o Google decide (conta já autorizada passa direto)
      c.requestAccessToken({ prompt: pedido.modo, ...(pedido.conta ? { login_hint: pedido.conta } : {}) });
    }, () => ((detalhe = "sem_internet"), terminar("recusado")));
  }, PRAZO_GOOGLE, "sem resposta");
let pedirUmaVez = criarPedido();

/** E-mail da conta autorizada (para o login_hint), lido uma vez do próprio Drive. */
async function guardarConta() {
  if (ler(CONTA)) return;
  const t = lerAcesso()?.token;
  if (!t) return;
  const r = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)", { headers: { Authorization: `Bearer ${t}` } }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { user?: { emailAddress?: string } } | null) : null;
  if (j?.user?.emailAddress) gravar(CONTA, j.user.emailAddress);
}

/**
 * Pede o acesso (janela do Google), uma vez para todas as janelas. `consentir`: tela de permissão (1ª
 * vez). `forcar`: renova mesmo com o token ainda válido (perto de vencer). `explicito`: gesto do
 * usuário ("Conectar agora") — nunca silencioso (sem `prompt: none`), ignora a trava de outra janela e
 * descarta um pedido anterior que ficou pendurado (janela em branco).
 */
async function pedirAcesso(consentir: boolean, motivo: string, forcar = false, explicito = false): Promise<boolean> {
  if (!forcar && !explicito && valido()) return true; // outra janela já renovou
  const base = { quando: new Date().toISOString(), pagina: pagina(), janela: eu(), motivo, ...(explicito ? { explicito: true } : {}) };
  const t = explicito ? null : lerTrava();
  if (t && travadoPorOutra(t, eu(), Date.now())) {
    anotar({ ...base, modo: "", resultado: "evitada" });
    return esperarOutraJanela(t.ate);
  }
  gravar(TRAVA, JSON.stringify({ dono: eu(), ate: Date.now() + PRAZO_TRAVA }));
  const conta = ler(CONTA) ?? "";
  // automática: sem seletor enquanto der (`none`); depois de uma falha, só o botão tenta de novo.
  // explícita: sempre a escolha de conta (1ª vez: tela de permissão)
  const modo = consentir || !autorizado() ? "consent" : explicito ? "select_account" : conta && ler(INTERACAO) !== "1" ? "none" : "";
  pedido = { conta, modo };
  detalhe = "";
  if (explicito) pedirUmaVez = criarPedido();
  try {
    const r = await pedirUmaVez();
    const erro = r === "ok" ? "" : detalhe || (r === "sem resposta" ? "sem_resposta" : r === "interacao" ? "interaction_required" : "unknown");
    anotar({ ...base, modo, resultado: r === "interacao" ? "recusado" : r, ...(erro ? { erro } : {}) });
    if (r === "ok") {
      gravar(INTERACAO, null);
      gravar(ERRO, null);
      gravar(PAUSA_AUTO, null);
      void guardarConta();
    } else {
      gravar(ERRO, erro);
      // a silenciosa falhou por qualquer motivo (inclusive janela em branco/fechada): a próxima abre normal
      // e a renovação automática para até alguém tocar em "Conectar agora"
      if (modo === "none") gravar(INTERACAO, "1");
      gravar(PAUSA_AUTO, "1");
    }
    return r === "ok";
  } finally {
    if (lerTrava()?.dono === eu()) gravar(TRAVA, null);
  }
}

const valido = () => {
  const a = lerAcesso();
  return !!a && a.expira - Date.now() > 120000;
};

/** Drive com o acesso atual (para pastas irmãs do cofre, como Meu Drive/WJTaskPlan). */
export const driveGoogle = () => new RepositorioDrive(() => lerAcesso()?.token ?? "");

/** Conta Google autorizada neste aparelho (vazio se ainda não se sabe). */
export const contaGoogle = () => ler(CONTA) ?? "";

export const nuvemGoogle: DestinoNuvem = {
  nome: "Google Drive",
  conectado: () => valido(),
  situacao() {
    if (valido()) return `Conectado${contaGoogle() ? ` (${contaGoogle()})` : ""}: o cofre fica em Meu Drive/WJPDM.`;
    if (autorizado()) return "Acesso vencido (o Google libera por 1 hora): toque em Sincronizar agora ou Reconectar.";
    return "Não conectado. Toque em Conectar e autorize com a sua conta Google (o app só vê as pastas que ele cria: WJPDM e WJTaskPlan).";
  },
  async conectar() {
    if (!(await pedirAcesso(!autorizado(), "conectar (Cópias do cofre)", true, true))) throw new Error(textoDoErro(ler(ERRO) ?? "") || "O Google não liberou o acesso (janela fechada, bloqueada ou usuário fora da lista de teste).");
  },
  renovar: (motivo = "ação com toque") => (valido() ? Promise.resolve(true) : autorizado() ? pedirAcesso(false, motivo).catch(() => false) : Promise.resolve(false)),
  vencendo: (ms) => autorizado() && (lerAcesso()?.expira ?? 0) - Date.now() < ms,
  conectarAgora: (motivo = "Conectar agora") => pedirAcesso(!autorizado(), motivo, true, true).catch(() => false),
  ultimoErro: () => (valido() ? "" : textoDoErro(ler(ERRO) ?? "")),
  renovarAgora: (motivo = "primeiro toque (acesso perto de vencer)") => {
    // automática: uma tentativa a cada 10 min entre TODAS as janelas e páginas; parada depois de uma falha
    if (!autorizado() || ler(PAUSA_AUTO) === "1" || Date.now() - Number(ler(ULTIMA_AUTO) ?? 0) < RENOVAR_AUTO) return Promise.resolve(valido());
    gravar(ULTIMA_AUTO, String(Date.now()));
    return pedirAcesso(false, motivo, true).catch(() => false);
  },
  preparar: () => {
    if (autorizado()) void carregarGoogle().catch(() => {});
  },
  repositorio: () => new RepositorioDrive(() => lerAcesso()?.token ?? ""),
};
