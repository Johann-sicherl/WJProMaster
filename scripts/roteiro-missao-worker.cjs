// Roteiro no navegador (tablet 1280×800) da varredura da missão no Worker, sem a tela (F6c-3): sem os pesos, 1.650 perfis
// com parcial e tempo, cancelar, nova missão cancela a anterior, guarda depois de reabrir, importados e tela sem travar.
// Uso: pnpm pesos; pnpm dev (noutro terminal); node scripts/roteiro-missao-worker.cjs [http://localhost:5173/]
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:5173/";
let falhas = 0;
const verdade = (nome, v, extra = "") => {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome} ${extra}`);
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => verdade("sem erro na página", false, e.message));
  await p.goto(BASE);
  await p.evaluate(async () => {
    const [c, f, arm, mis] = await Promise.all(["polaresCliente", "perfil", "armazenamento", "missao"].map((m) => import(`/src/aerofolios/${m}.ts`)));
    const perfis = [];
    for (let m = 1; m <= 9; m++) for (let q = 1; q <= 9; q++) for (let t = 6; t <= 28 && perfis.length < 1650; t++) {
      const { nome, grandezas: g } = f.perfilNaca(`${m}${q}${String(t).padStart(2, "0")}`);
      perfis.push({ id: `naca:${nome.slice(5)}`, nome, espessura: g.espessura, bordoFuga: g.bordoFuga });
    }
    const missao = { massa: 1.5, vCruzeiro: 14, vEstol: 8, area: 42, alongamento: 5.5, temperatura: 25, altitude: 800, incidencia: 2, oswald: 0.8 };
    const entrada = (extra = {}) => ({ missao, limites: { narizMax: 12, espessuraMin: 7, bordoFugaMin: 0 }, pesos: { ...mis.CONJUNTOS_PESOS[1].pesos }, perfis, ...extra });
    Object.assign(window, { c, f, arm, missao, entrada, motor: new c.MotorPolares() });
  });

  await p.route("**/polares/*.bin", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" }));
  const sem = await p.evaluate(() => motor.missao(entrada()).then((r) => ({ estado: r.estado, aviso: r.aviso, n: r.selecao.aprovados.length, s: r.selecao.sugestoes.length, corte: r.selecao.cortes.espessura })));
  verdade("sem os pesos: só cortes geométricos, com aviso", sem.estado === "semPesos" && sem.aviso.includes("polares") && !sem.n && !sem.s && sem.corte > 0, JSON.stringify(sem));
  await p.unroute("**/polares/*.bin");

  const r = await p.evaluate(async () => {
    // tentar de novo no mesmo Worker; cancelar perto de 100
    const ac = new AbortController();
    let depois = 0;
    const cancelada = await motor.missao(entrada(), { sinal: ac.signal, aoAndar: (a) => (ac.signal.aborted ? depois++ : a.feitos >= 100 && ac.abort()) });
    // a missão nova cancela a que está andando
    const velha = motor.missao(entrada());
    const curta = await motor.missao(entrada({ perfis: entrada().perfis.slice(0, 60), missao: { ...missao, massa: 1 } }));
    const trocada = await velha;
    // inteira, em condição nova, com a tela medida quadro a quadro
    let pior = 0, antes = performance.now(), medindo = true, primeira = 0;
    const quadro = () => { const t = performance.now(); pior = Math.max(pior, t - antes); antes = t; if (medindo) setTimeout(quadro, 5); };
    quadro();
    const andou = [], t0 = performance.now();
    const cheia = await motor.missao(entrada({ missao: { ...missao, massa: 2, vEstol: 10, vCruzeiro: 18 } }), { aoAndar: (a) => { andou.push(a.feitos); if (!primeira && a.selecao.aprovados.length) primeira = performance.now() - t0; } });
    const s = (performance.now() - t0) / 1000;
    medindo = false;
    const t1 = performance.now();
    const pesos = await motor.missao(entrada({ missao: { ...missao, massa: 2, vEstol: 10, vCruzeiro: 18 }, pesos: { arrasto: 65, estol: 20, momento: 10, estrutura: 5 } }));
    const resumo = (x) => ({ estado: x.estado, feitos: x.feitos, total: x.total, aprovados: x.selecao.aprovados.length, top: x.selecao.aprovados.slice(0, 3).map((q) => `${q.nome} ${q.nota.toFixed(3)}`).join() });
    return { cancelada: resumo(cancelada), depois, curta: resumo(curta), trocada: resumo(trocada), cheia: resumo(cheia), s, primeira, pior, andou: andou.length, cresce: andou.every((v, i) => !i || v > andou[i - 1]), pesos: resumo(pesos), msPesos: performance.now() - t1 };
  });
  verdade("cancelar: para, mantém o parcial e não chega mais nada", r.cancelada.estado === "cancelada" && r.cancelada.feitos >= 100 && r.cancelada.feitos < 400 && r.cancelada.aprovados > 0 && !r.depois, JSON.stringify(r.cancelada));
  verdade("missão nova cancela a anterior", r.trocada.estado === "cancelada" && r.curta.estado === "completa", `${r.trocada.feitos} de ${r.trocada.total}`);
  verdade("1.650 perfis nos dois estágios", r.cheia.estado === "completa" && r.cresce && r.andou > 3, `${r.s.toFixed(1)} s nesta máquina (não é o tablet), 1ª lista em ${r.primeira.toFixed(0)} ms; ${r.cheia.aprovados} aprovados; ${r.cheia.top}`);
  verdade("a tela não trava (nenhuma pausa > 200 ms)", r.pior < 200, `pior ${r.pior.toFixed(0)} ms, ${r.andou} listas parciais`);
  verdade("mudar os pesos não recalcula", r.pesos.total === 0 && r.pesos.estado === "completa", `${r.msPesos.toFixed(0)} ms`);

  // app reaberto, sem internet e sem os pesos: a guarda do aparelho basta
  await p.waitForTimeout(1000);
  await p.route("**/polares/*.bin", (x) => x.abort());
  const re = await p.evaluate(async () => {
    motor.encerrar();
    await caches.delete("wjpolares");
    motor = new c.MotorPolares();
    const t = performance.now();
    const x = await motor.missao(entrada({ missao: { ...missao, massa: 2, vEstol: 10, vCruzeiro: 18 } }));
    const banco = await new Promise((ok) => { const q = indexedDB.open("wjpolares"); q.onsuccess = () => ok(q.result); });
    const regs = await new Promise((ok) => { const q = banco.transaction("condicoes").objectStore("condicoes").getAll(); q.onsuccess = () => ok(q.result); });
    banco.close();
    return { estado: x.estado, total: x.total, top: x.selecao.aprovados.slice(0, 3).map((q) => `${q.nome} ${q.nota.toFixed(3)}`).join(), ms: performance.now() - t, condicoes: regs.length - 1, mb: regs.reduce((s, q) => s + (q.dados?.byteLength ?? 0), 0) / 1e6 };
  });
  await p.unroute("**/polares/*.bin");
  verdade("reaberto sem internet: vem da guarda, mesma lista", re.estado === "completa" && re.total === 0 && re.top === r.cheia.top, `${re.ms.toFixed(0)} ms`);
  verdade("guarda dentro do limite", re.condicoes <= 4 && re.mb < 6, `${re.condicoes} condições, ${re.mb.toFixed(1)} MB`);

  // importados: um antigo (sem a forma no índice), depois editado
  const imp = await p.evaluate(async () => {
    const gravar = async (d) => {
      const { nome, ...resto } = f.perfilNaca(d);
      await arm.gravarPerfis([{ item: { id: "imp:teste", nome: "teste", familia: "outros", origem: "importado", grandezas: resto.grandezas }, perfil: { nome: "teste", ...resto } }]);
      return [{ id: "imp:teste", nome: "teste", espessura: resto.grandezas.espessura, bordoFuga: resto.grandezas.bordoFuga }];
    };
    const linha = (modo, g) => new Promise((ok) => {
      const q = indexedDB.open("wjaerofolios");
      q.onsuccess = () => {
        const t = q.result.transaction("indice", modo), l = t.objectStore("indice"), x = l.get("imp:teste");
        let v;
        x.onsuccess = () => { v = x.result; if (g) { g(v); l.put(v); } };
        t.oncomplete = () => (q.result.close(), ok(v));
      };
    });
    const saida = [];
    const perfis = await gravar("2412");
    await linha("readwrite", (v) => delete v.forma);
    const conta = async (ps) => { const x = await motor.missao(entrada({ perfis: ps })); saida.push([x.estado, x.total, x.selecao.aprovados[0]?.clMax]); };
    await conta(perfis);
    const completou = !!(await linha("readonly")).forma;
    await conta(perfis);
    await conta(await gravar("4415"));
    return { saida, completou, indice: (await arm.lerIndice()).length };
  });
  const [i1, i2, i3] = imp.saida;
  verdade("importado antigo: calcula, completa o índice e depois usa a guarda", i1[1] === 1 && i1[2] > 1 && imp.completou && i2[1] === 0 && i2[2] === i1[2] && imp.indice === 1, JSON.stringify(imp.saida));
  verdade("importado editado não usa a polar velha", i3[1] === 1 && i3[2] !== i1[2]);

  await b.close();
  console.log(falhas ? `${falhas} falha(s)` : "Varredura da missão no navegador: tudo certo.");
  process.exit(falhas ? 1 : 0);
})();
