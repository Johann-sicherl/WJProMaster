// Roteiro do arraste da Aeronave (A8c), no tablet (caneta e dedo) e no computador (mouse). O arraste ainda não está ligado
// ao app: o roteiro abre a página do WJCAD, cobre a tela com um Viewport próprio e um kernel próprio (a aeronave é
// reconstruída de verdade) e liga o módulo a eles, como o app fará. A caneta vai pelo protocolo do navegador.
//   pnpm dev --port 5199 e depois: node scripts/roteiro-arraste-aeronave.cjs [pasta-das-capturas]
const { chromium } = require("playwright");
const URL = process.env.URL_WJCAD ?? "http://localhost:5199/cad/";
const PASTA = process.argv[2];
let falhas = 0, total = 0;
const ok = (nome, cond, extra = "") => {
  total++;
  if (!cond) falhas++;
  console.log(`${cond ? "ok  " : "FALHA"} ${nome}${extra ? ` (${extra})` : ""}`);
};

const TELAS = {
  tablet: { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, dispositivo: "tablet" },
  computador: { viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false, dispositivo: "computador" },
};

async function montar(p, ponto) {
  await p.evaluate(async (ponto) => {
    const { Viewport } = await import("/src/viewport.ts");
    const { ClienteKernel } = await import("/src/kernel/cliente.ts");
    const { partesDoModelo } = await import("/src/aeronave/modelos.ts");
    const { acrescentarPartes } = await import("/src/aeronave/edicao.ts");
    const { inserirCarenagens } = await import("/src/aeronave/juncoes.ts");
    const { facesDaParte } = await import("/src/aeronave/arraste.ts");
    const { ligarArrasteAeronave } = await import("/src/ui/arrasteAeronave.ts");
    const { novaFeature } = await import("/src/model.ts");
    const div = document.createElement("div");
    div.id = "teste-vista";
    div.style.cssText = "position:fixed;inset:0;background:#e9eef3;z-index:9999";
    document.body.append(div);
    // o que o CSS do app faz com o canvas da vista
    document.head.append(Object.assign(document.createElement("style"), { textContent: "#teste-vista canvas { display: block; width: 100%; height: 100%; }" }));
    const doc = { features: [{ ...novaFeature("aeronave", 1), id: "g" }] };
    acrescentarPartes(doc, "g", partesDoModelo(ponto, { envergadura: 1000, cordaRaiz: 200, cordaPonta: 120 }));
    inserirCarenagens(doc);
    const h = (window.__a = { doc, soltos: [], avisos: [], cancelados: 0, toques: 0, menus: 0, presos: {}, escolhida: null, pronta: 0 });
    const vp = (h.vp = new Viewport(div));
    vp.aoToqueCurto = () => h.toques++;
    vp.aoMenuContexto = () => h.menus++;
    let r = null;
    const parte = () => doc.features.find((f) => f.id === h.escolhida);
    h.faces = () => {
      const x = parte();
      return facesDaParte({
        parte: x, carenagens: doc.features.filter((f) => f.tipo === "carenagem" && (f.asa === x.id || f.fuselagem === x.id)).map((f) => f.id),
        outras: doc.features.filter((f) => (f.tipo === "asa" || f.tipo === "fuselagem") && f.id !== x.id).map((f) => f.id),
        facesPorRecurso: r.facesPorRecurso, corpos: r.corpos, nomes: r.topologia.faces.map((f) => f.nome),
      });
    };
    const kernel = new ClienteKernel((res) => {
      r = res;
      h.erros = res.erros.map((e) => e.mensagem);
      vp.mostrarMalha(res.malha, res.topologia);
      if (!h.pronta) vp.enquadrar(false);
      h.pronta++;
      h.arraste?.atualizar();
    });
    h.regenerar = () => kernel.regenerar(structuredClone(doc.features));
    h.ligar = () => (h.arraste = ligarArrasteAeronave(vp, {
      parte: () => (r && parte() ? { id: h.escolhida, pose: parte().pose ?? { x: 0, y: 0, z: 0 }, faces: h.faces(), presos: h.presos } : null),
      avisar: (t) => h.avisos.push(t),
      aoSoltar: (id, pos, antes) => { h.soltos.push({ id, pos, antes }); parte().pose = { ...(parte().pose ?? { giro: 0 }), ...pos }; h.regenerar(); },
      aoCancelar: () => h.cancelados++,
    }));
    h.regenerar();
  }, ponto);
  await p.waitForFunction(() => window.__a.pronta > 0, null, { timeout: 120000 });
}

/** Ponto da tela sobre a parte escolhida (o mais longe do meio da tela, para fugir da fuselagem). */
const naParte = (p, chave = "mover") => p.evaluate((chave) => {
  const h = window.__a, faces = h.faces()[chave], f = new Set(faces), v = h.vp;
  v.atualizarCamera();
  const pontos = faces.map((i) => v.centroFaces([i])).filter(Boolean).map((c) => v.mundoParaTela(c));
  pontos.sort((a, b) => Math.hypot(b.x - 640, b.y - 400) - Math.hypot(a.x - 640, a.y - 400));
  // o centro da caixa de uma face pode cair ao lado dela: procura em volta
  for (const c of pontos)
    for (let r = 0; r <= 24; r += 3) for (let k = 0; k < (r ? 8 : 1); k++) {
      const q = { x: Math.round(c.x + r * Math.cos((k * Math.PI) / 4)), y: Math.round(c.y + r * Math.sin((k * Math.PI) / 4)) };
      if (q.x > 40 && q.x < 1240 && q.y > 40 && q.y < 760 && f.has(v.faceSob(q.x, q.y))) return q;
    }
  return null;
}, chave);

const estado = (p) => p.evaluate(() => {
  const h = window.__a;
  const g = h.vp.malhaDaPeca();
  const solto = Array.from(g.pos);
  return {
    pose: { ...h.doc.features.find((f) => f.id === h.escolhida).pose }, soltos: h.soltos.length, avisos: h.avisos.length, cancelados: h.cancelados,
    toques: h.toques, menus: h.menus, pronta: h.pronta, camera: JSON.stringify(h.vp.eixosCamera()) + JSON.stringify(h.vp.alvoCamera()),
    soma: solto.reduce((s, v, i) => s + v * ((i % 97) + 1), 0),
    leitura: document.querySelector(".arraste-aer-leitura:not([hidden])")?.textContent ?? null,
  };
});

async function rodar(b, modo) {
  const { dispositivo, ...tela } = TELAS[modo];
  const R = (n) => `[${modo}] ${n}`;
  const ctx = await b.newContext({ ...tela, deviceScaleFactor: PASTA ? 2 : 1 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on("pageerror", (e) => ok(R(`erro na página: ${e.message}`), false));
  p.on("console", (m) => m.type() === "error" && ok(R(`erro no console: ${m.text().slice(0, 200)}`), false));
  await p.addInitScript((d) => {
    localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: d, caixaFlutuante: false }));
    localStorage.setItem("wjpdm:semAvisoConexoes", "1");
  }, dispositivo);
  await p.goto(`${URL}#novo`);
  await p.waitForTimeout(2500);
  const cdp = await ctx.newCDPSession(p);
  const pen = modo === "tablet" ? "pen" : "mouse";
  const rato = (type, x, y, extra = {}) => cdp.send("Input.dispatchMouseEvent", { type, x, y, pointerType: pen, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
  const descer = (a) => rato("mousePressed", a.x, a.y);
  const ir = async (a, dx, dy, extra) => {
    for (let i = 1; i <= 6; i++) await rato("mouseMoved", a.x + (dx * i) / 6, a.y + (dy * i) / 6, extra);
    await p.waitForTimeout(120);
  };
  const subir = async (a, dx = 0, dy = 0) => { await rato("mouseReleased", a.x + dx, a.y + dy); await p.waitForTimeout(120); };
  const foto = async (nome) => PASTA && p.screenshot({ path: `${PASTA}/${modo}-${nome}.png` });
  // espera a inércia do giro anterior acabar, senão a vista escolhida sai inclinada
  const vista = async (v) => { await p.waitForTimeout(1500); await p.evaluate((v) => { window.__a.vp.definirVista(v, false); window.__a.vp.enquadrar(false); window.__a.arraste.atualizar(); }, v); await p.waitForTimeout(400); };
  const reconstruida = (n) => p.waitForFunction((n) => window.__a.pronta > n, n, { timeout: 20000 }).catch(async () => console.log("SEM RECONSTRUIR", JSON.stringify(await estado(p)).slice(0, 400), await p.evaluate(() => JSON.stringify([window.__a.soltos.at(-1), window.__a.avisos, window.__a.erros]))));

  await montar(p, "convencional");
  await p.evaluate(() => {
    const h = window.__a;
    h.escolhida = h.doc.features.find((f) => f.tipo === "asa" && f.papel === "asa").id;
    h.ligar();
  });
  const erros = await p.evaluate(() => window.__a.erros);
  ok(R("aeronave convencional reconstruída sem erro"), !erros.length, erros.join("; "));

  // ---------- de cima: dois eixos da tela ----------
  await vista("superior");
  ok(R("de cima: sem setas"), (await p.locator(".arraste-aer-seta:visible").count()) === 0);
  let a = await naParte(p);
  const e0 = await estado(p);
  await foto("1-de-cima-antes");
  await descer(a);
  await ir(a, 80, 60);
  const e1 = await estado(p);
  await foto("2-de-cima-arrastando");
  ok(R("arrastando: a malha se move sem reconstruir"), e1.soma !== e0.soma && e1.pronta === e0.pronta);
  ok(R("arrastando: X, Y e Z em tempo real"), /X .+ · Y .+ · Z /.test(e1.leitura ?? ""), e1.leitura);
  ok(R("arrastando: a câmera não gira"), e1.camera === e0.camera);
  await subir(a, 80, 60);
  await reconstruida(e0.pronta);
  const e2 = await estado(p);
  ok(R("soltar: um aviso, X e Z mudam e Y fica"), e2.soltos === 1 && e2.pose.x !== e0.pose.x && e2.pose.z !== e0.pose.z && e2.pose.y === e0.pose.y, JSON.stringify(e2.pose));
  ok(R("soltar: não vale como toque nem abre menu"), e2.toques === e0.toques && e2.menus === 0);
  await foto("3-de-cima-solta");

  // coordenada digitada = arrastada: a mesma posição escrita no documento dá a mesma malha
  await p.evaluate((pose) => { const h = window.__a; const f = h.doc.features.find((x) => x.id === h.escolhida); f.pose = { ...pose }; h.regenerar(); }, e2.pose);
  await p.waitForTimeout(1500);
  ok(R("digitar a mesma coordenada dá a mesma malha"), (await estado(p)).soma === e2.soma);

  // ---------- Esc e segundo dedo cancelam ----------
  a = await naParte(p);
  const c0 = await estado(p);
  await descer(a);
  await ir(a, -70, 40);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  const c1 = await estado(p);
  ok(R("Esc: volta ao lugar, sem aviso de soltar"), c1.soma === c0.soma && c1.soltos === c0.soltos && c1.cancelados === c0.cancelados + 1 && c1.leitura === null);
  await subir(a, -70, 40);
  ok(R("o soltar depois do Esc não faz nada"), (await estado(p)).soltos === c0.soltos);
  if (modo === "tablet") {
    a = await naParte(p);
    const d0 = await estado(p);
    await descer(a);
    await ir(a, 60, 30);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 300, y: 650, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(150);
    const d1 = await estado(p);
    await subir(a, 60, 30);
    ok(R("segundo dedo: cancela, volta e não vira toque"), d1.soma === d0.soma && d1.soltos === d0.soltos && d1.cancelados === d0.cancelados + 1 && d1.toques === d0.toques);

    // o dedo só navega
    await vista("superior");
    a = await naParte(p);
    const t0 = await estado(p);
    const toque = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 2 }] });
    await toque("touchStart", a.x, a.y);
    for (let i = 1; i <= 8; i++) await toque("touchMove", a.x + i * 14, a.y + i * 8);
    await toque("touchEnd");
    await p.waitForTimeout(600);
    const t1 = await estado(p);
    ok(R("dedo sobre a parte gira a vista e não move"), t1.camera !== t0.camera && t1.pose.x === t0.pose.x && t1.pose.z === t0.pose.z && t1.soltos === t0.soltos);

    // toque longo de caneta segue abrindo o menu; a parte não anda depois dele
    await vista("superior");
    a = await naParte(p);
    const l0 = await estado(p);
    await descer(a);
    await p.waitForTimeout(900);
    await ir(a, 60, 30);
    await subir(a, 60, 30);
    const l1 = await estado(p);
    ok(R("caneta parada abre o menu e não arrasta depois"), l1.menus === l0.menus + 1 && l1.soltos === l0.soltos && l1.soma === l0.soma);
  } else {
    // botão direito segue abrindo o menu; o esquerdo fora da parte gira
    a = await naParte(p);
    const d0 = await estado(p);
    await p.mouse.click(a.x, a.y, { button: "right" });
    await p.waitForTimeout(150);
    const d1 = await estado(p);
    ok(R("botão direito abre o menu e não move"), d1.menus === d0.menus + 1 && d1.soltos === d0.soltos);
  }
  await vista("superior");
  const k0 = await estado(p);
  await descer({ x: 100, y: 120 });
  await ir({ x: 100, y: 120 }, 90, 40);
  await subir({ x: 100, y: 120 }, 90, 40);
  await p.waitForTimeout(500);
  const k1 = await estado(p);
  ok(R("fora da parte o ponteiro continua girando"), k1.soltos === k0.soltos && k1.camera !== k0.camera && k1.soma === k0.soma);

  // ---------- de frente (Y e Z) e de lado (X e Y) ----------
  for (const [v, fixo, moveu] of [["direita", "x", ["y", "z"]], ["frontal", "z", ["x", "y"]]]) {
    await vista(v);
    a = await naParte(p);
    const s0 = await estado(p);
    ok(R(`vista ${v}: pega na parte fina`), !!a);
    await descer(a);
    await ir(a, 60, -70);
    await foto(`4-vista-${v}-arrastando`);
    await subir(a, 60, -70);
    await reconstruida(s0.pronta);
    const s1 = await estado(p);
    ok(R(`vista ${v}: muda ${moveu.join(" e ").toUpperCase()}, não muda ${fixo.toUpperCase()}`), s1.soltos === s0.soltos + 1 && s1.pose[fixo] === s0.pose[fixo] && moveu.every((e) => s1.pose[e] !== s0.pose[e]), JSON.stringify(s1.pose));
  }

  // ---------- encaixe no zero e eixo preso ----------
  await vista("superior");
  await p.evaluate(() => { const h = window.__a; const f = h.doc.features.find((x) => x.id === h.escolhida); f.pose = { ...f.pose, z: 30 }; h.regenerar(); });
  await p.waitForTimeout(1500);
  const mmZ = await p.evaluate(() => { const v = window.__a.vp; const a = v.mundoParaTela([0, 0, 0]), b = v.mundoParaTela([0, 0, 100]); return { x: (b.x - a.x) / 100, y: (b.y - a.y) / 100 }; });
  a = await naParte(p);
  const z0 = await estado(p);
  await descer(a);
  await ir(a, -28 * mmZ.x, -28 * mmZ.y); // para 2 mm da linha de centro
  await subir(a, -28 * mmZ.x, -28 * mmZ.y);
  await reconstruida(z0.pronta);
  const z1 = await estado(p);
  ok(R("perto da linha de centro encaixa em Z = 0"), z1.pose.z === 0, String(z1.pose.z));
  await p.evaluate(() => (window.__a.presos = { x: "X segue a variável Vao." }));
  a = await naParte(p);
  await descer(a);
  await ir(a, 90, 70);
  const pr = await estado(p);
  await subir(a, 90, 70);
  await reconstruida(pr.pronta);
  const pr1 = await estado(p);
  ok(R("eixo preso: avisa o motivo e só o outro anda"), pr1.avisos === z1.avisos + 1 && pr1.pose.x === z1.pose.x && pr1.pose.z !== z1.pose.z, JSON.stringify(pr1.pose));

  // ---------- vista inclinada: setas ----------
  await p.evaluate(() => (window.__a.presos = { z: "Z segue uma expressão." }));
  await vista("iso");
  const setas = p.locator(".arraste-aer-seta:visible");
  ok(R("inclinada: três setas"), (await setas.count()) === 3, String(await setas.count()));
  const caixas = await setas.evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { e: e.dataset.eixo, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }));
  const fora = await p.evaluate(() => { const h = window.__a, v = h.vp; const c = v.mundoParaTela(v.centroFaces(h.faces().mover)); const l = [...document.querySelectorAll(".arraste-aer line")]; return Math.max(...l.map((e) => Math.hypot(e.x1.baseVal.value - c.x, e.y1.baseVal.value - c.y))); });
  ok(R("setas saem do centro da parte"), fora < 1, String(fora));
  ok(R("setas com alvo ≥ 44 px"), caixas.every((c) => c.w >= 44 && c.h >= 44), JSON.stringify(caixas.map((c) => c.w)));
  await foto("5-inclinada-setas");
  a = await naParte(p);
  const i0 = await estado(p);
  await descer(a);
  await ir(a, 50, 30);
  await subir(a, 50, 30);
  await p.waitForTimeout(500);
  ok(R("inclinada: arrastar a própria parte gira, não move"), (await estado(p)).soltos === i0.soltos);
  await vista("iso");
  for (const eixo of ["x", "y"]) {
    const s0 = await estado(p);
    const c = await p.evaluate((eixo) => { const r = document.querySelector(`.arraste-aer-seta.eixo-${eixo}`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, eixo);
    const u = await p.evaluate((eixo) => { const h = window.__a, v = h.vp; const k = "xyz".indexOf(eixo); const a = v.mundoParaTela([0, 0, 0]), q = [0, 0, 0]; q[k] = 100; const b = v.mundoParaTela(q); const n = Math.hypot(b.x - a.x, b.y - a.y); return { x: (b.x - a.x) / n, y: (b.y - a.y) / n }; }, eixo);
    await descer(c);
    await ir(c, u.x * 60 - u.y * 25, u.y * 60 + u.x * 25); // fora do eixo de propósito
    if (eixo === "x") await foto("6-inclinada-arrastando");
    await subir(c, u.x * 60 - u.y * 25, u.y * 60 + u.x * 25);
    await reconstruida(s0.pronta);
    const s1 = await estado(p);
    const outros = ["x", "y", "z"].filter((e) => e !== eixo);
    ok(R(`seta ${eixo.toUpperCase()}: só ${eixo.toUpperCase()} muda`), s1.soltos === s0.soltos + 1 && s1.pose[eixo] > s0.pose[eixo] && outros.every((e) => s1.pose[e] === s0.pose[e]), JSON.stringify(s1.pose));
  }
  const q0 = await estado(p);
  const cz = await p.evaluate(() => { const r = document.querySelector(".arraste-aer-seta.eixo-z").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await descer(cz);
  await ir(cz, 40, 40);
  await subir(cz, 40, 40);
  const q1 = await estado(p);
  ok(R("seta presa: mostra o motivo e não move"), q1.avisos === q0.avisos + 1 && q1.soltos === q0.soltos);

  // ---------- cópia espelhada (cauda em V) ----------
  await p.evaluate(() => { document.getElementById("teste-vista").remove(); window.__a.arraste.desligar(); });
  await montar(p, "v");
  await p.evaluate(() => { const h = window.__a; h.escolhida = h.doc.features.find((f) => f.tipo === "asa" && f.papel === "v").id; h.ligar(); });
  await vista("superior");
  const faces = await p.evaluate(() => window.__a.faces());
  ok(R("cauda em V: tem cópia e carenagem para esconder"), faces.espelho.length > 0 && faces.mover.length > 0, `${faces.mover.length}/${faces.espelho.length}/${faces.ocultar.length}`);
  a = await naParte(p, "espelho");
  const v0 = await estado(p);
  await descer(a);
  const sentido = await p.evaluate(() => { const v = window.__a.vp; return Math.sign(v.mundoParaTela([0, 0, 100]).y - v.mundoParaTela([0, 0, 0]).y) || Math.sign(v.mundoParaTela([0, 0, 100]).x - v.mundoParaTela([0, 0, 0]).x); });
  const praFora = a.y < 400 ? -60 : 60;
  await ir(a, 0, praFora);
  await foto("7-cauda-v-arrastando-copia");
  await subir(a, 0, praFora);
  await reconstruida(v0.pronta);
  const v1 = await estado(p);
  ok(R("puxar a cópia leva o Z da parte para o outro lado"), v1.soltos === v0.soltos + 1 && Math.sign(v1.pose.z - v0.pose.z) === -Math.sign(praFora) * sentido, `${v0.pose.z} → ${v1.pose.z}`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const modo of Object.keys(TELAS)) await rodar(b, modo);
  await b.close();
  console.log(`\n${total - falhas}/${total}`);
  process.exit(falhas ? 1 : 0);
})();
