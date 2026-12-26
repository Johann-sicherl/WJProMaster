// Roteiro no navegador (tablet 1280×800) do Worker das polares, sem a tela (a da tela é roteiro-polares-tela.cjs): polar, varredura com progresso e
// cancelamento, polar avulsa durante a varredura, segundo uso sem internet e app sem os pesos.
// Uso: pnpm pesos; pnpm dev (noutro terminal); node scripts/roteiro-polares.cjs [http://localhost:5173/]
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:5173/";
let falhas = 0;
const verdade = (nome, v, extra = "") => {
  if (!v) falhas++;
  console.log(`${v ? "ok  " : "FALHA"} ${nome} ${extra}`);
};
const modulos = `Promise.all([import("/src/aerofolios/polaresCliente.ts"), import("/src/aerofolios/perfil.ts"), import("/src/aerofolios/pesosPolares.ts")])`;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.goto(BASE);

  // sem os pesos (o servidor responde a página de erro no lugar do arquivo)
  await p.route("**/polares/*.bin", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" }));
  const sem = await p.evaluate(`${modulos}.then(async ([c, f, w]) => {
    const m = new c.MotorPolares();
    try { await m.polar(f.perfilNaca("2412"), { re: 3e5 }); return "calculou"; }
    catch (e) { return (e instanceof w.PesosAusentes) + " " + e.message; } finally { m.encerrar(); }
  })`);
  verdade("sem os pesos: PesosAusentes com mensagem para a tela", sem.startsWith("true As polares não estão"), sem);
  await p.unroute("**/polares/*.bin");

  let baixados = 0;
  p.on("request", (r) => r.url().endsWith(".bin") && baixados++);
  ctx.on("request", (r) => r.url().endsWith(".bin") && baixados++);
  const r = await p.evaluate(`${modulos}.then(async ([c, f]) => {
    const m = (window.motor = new c.MotorPolares());
    const t0 = performance.now();
    const primeira = await m.polar(f.perfilNaca("2412"), { re: 1e6 });
    const t1 = performance.now();
    const ids = Array.from({ length: 1650 }, (_, i) => "naca:" + (1 + (i % 7)) + (2 + (i % 6)) + String(6 + (i % 19)).padStart(2, "0"));
    let n = 0, erros = 0, passos = 0, avulsaEm = -1;
    const t2 = performance.now();
    const v = m.varrer(ids, { re: 3e5 }, { aoLote: (l, feitos) => { n += l.length; passos++; erros += l.filter((x) => x.erro).length; } });
    m.polar(f.perfilNaca("0012"), { re: 1e6 }).then(() => (avulsaEm = n));
    const completa = await v;
    const t3 = performance.now();
    const ac = new AbortController();
    let ate = 0;
    const cancelada = await m.varrer(ids, { re: 3e5 }, { sinal: ac.signal, aoLote: (_, feitos) => { ate = feitos; if (feitos >= 50) ac.abort(); } });
    let motivo = "";
    await m.polar(f.perfilNaca("2412"), { re: -1 }).catch((e) => (motivo = e.message));
    return { resumo: primeira.resumo, avisos: primeira.polar.avisos, ms1: t1 - t0, s: (t3 - t2) / 1000, n, erros, passos, completa, avulsaEm, cancelada, ate, motivo };
  })`);
  verdade("polar do 2412", r.resumo.clMax.cl > 1.3 && r.resumo.clMax.cl < 1.8, `Clmáx ${r.resumo.clMax.cl.toFixed(2)}, ${r.ms1.toFixed(0)} ms com o carregamento`);
  verdade("varredura de 1.650 perfis", r.completa === true && r.n === 1650 && r.erros === 0 && r.passos === 66, `${r.s.toFixed(1)} s`);
  verdade("polar avulsa entra durante a varredura", r.avulsaEm >= 0 && r.avulsaEm < 200, `depois de ${r.avulsaEm} perfis`);
  verdade("varredura cancelada", r.cancelada === false && r.ate < 200, `parou em ${r.ate}`);
  verdade("condição inválida volta com o motivo", r.motivo.includes("Reynolds"), r.motivo);
  verdade("pesos baixados uma vez", baixados > 0);

  await p.route("**/polares/*.bin", (x) => x.abort());
  const off = await p.evaluate(`${modulos}.then(async ([c, f]) => {
    window.motor.encerrar();
    const m = new c.MotorPolares();
    const v = await m.polar(f.perfilNaca("2412"), { re: 1e6 }).then((x) => x.resumo.clMax.cl, (e) => e.message);
    await caches.delete("wjpolares");
    m.encerrar();
    const s = await new c.MotorPolares().polar(f.perfilNaca("2412"), { re: 1e6 }).then(() => "calculou", (e) => e.message);
    return { v, s };
  })`);
  verdade("segundo uso sem internet (cache próprio)", off.v === r.resumo.clMax.cl, String(off.v));
  verdade("primeiro uso sem internet: mensagem", off.s.includes("precisam de internet"), off.s);

  await b.close();
  console.log(falhas ? `${falhas} falha(s)` : "Polares no navegador: tudo certo.");
  process.exit(falhas ? 1 : 0);
})();
