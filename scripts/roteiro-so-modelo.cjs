// Roteiro do botão "Só o modelo" (Escala 1:1 da peça) com o Playwright: tablet 1280×800 (toque), celular e computador.
// Confere: botão aparece só com a escala ligada, recolhe/devolve as barras, zoom 1:1 intacto, vista ocupa a tela. Não entra no pnpm teste.
//   node scripts/roteiro-so-modelo.cjs   (com `pnpm dev --port 5199 --strictPort` rodando)
const { chromium } = require('playwright');
const perfis = {
  tablet: { viewport:{width:1280,height:800}, hasTouch:true, isMobile:true, disp:'tablet' },
  celular: { viewport:{width:390,height:844}, hasTouch:true, isMobile:true, disp:'celular' },
  computador: { viewport:{width:1440,height:900}, hasTouch:false, isMobile:false, disp:'computador' },
};
const vis = (pg,sel)=>pg.$$eval(sel, es=>es.map(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'}));
(async()=>{
  const b = await chromium.launch(); let falhas=0;
  const ok=(c,m)=>{ if(!c){falhas++;} console.log(c?'OK  ':'FALHA',m); };
  for (const [nome,p] of Object.entries(perfis)) {
    console.log('==',nome);
    const ctx = await b.newContext({viewport:p.viewport,hasTouch:p.hasTouch,isMobile:p.isMobile});
    await ctx.addInitScript(([d])=>{ localStorage.setItem('jlscad:interface', JSON.stringify({dispositivo:d})); localStorage.setItem('jlscad:pxPorMm','4'); }, [p.disp]);
    const pg = await ctx.newPage(); const erros=[]; pg.on('pageerror',e=>erros.push(e.message));
    await pg.goto('(process.env.URL_WJ ?? 'http://localhost:5199/') + 'cad/''); await pg.waitForTimeout(2000);
    await pg.evaluate(()=>window.__cad.abrirExemplo()); await pg.waitForTimeout(3500);
    const tap = async (loc)=> p.hasTouch ? loc.tap() : loc.click();
    ok((await pg.$('#btn-so-modelo'))===null || await pg.$eval('#btn-so-modelo',e=>e.hidden), 'botão ausente antes da escala');
    await tap(pg.getByText('Avaliar',{exact:true}).first()); await pg.waitForTimeout(500);
    const esc = pg.locator('button[title*="tamanho real"], button:has-text("Escala 1:1")').first();
    await tap(esc); await pg.waitForTimeout(1500);
    const bt = pg.locator('#btn-so-modelo');
    ok(await bt.isVisible(), 'botão aparece com escala 1:1');
    const zoom0 = await pg.evaluate(()=>window.__cad.viewport.camera.zoom);
    console.log('zoom',zoom0);
    const rb = await bt.boundingBox(); const vp=p.viewport;
    ok(rb && rb.x+rb.width<=vp.width && rb.y>=0, 'botão dentro da tela '+JSON.stringify(rb));
    await pg.screenshot({path:`/tmp/${nome}-a.png`});
    await tap(bt); await pg.waitForTimeout(1200);
    const so = await pg.evaluate(()=>document.body.classList.contains('so-modelo'));
    ok(so,'classe so-modelo ligada');
    for (const sel of ['.barra-topo','.comandos','.lateral','footer.status','.barra-vistas','.lateral-recolher','.lateral-alca']) { const v=await vis(pg,sel); ok(v.every(x=>!x), 'oculto '+sel); }
    ok(await bt.isVisible(),'botão continua visível');
    const wr = await pg.$eval('.viewport-wrap',e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
    ok(wr[0]===0 && wr[1]===0 && wr[2]===p.viewport.width && Math.abs(wr[3]-p.viewport.height)<=1, 'viewport ocupa a tela '+wr);
    const cv = await pg.$eval('#viewport, .viewport-wrap canvas',e=>{const r=e.getBoundingClientRect();return [r.width,r.height]});
    console.log('canvas',cv);
    const zoom1 = await pg.evaluate(()=>window.__cad.viewport.camera.zoom);
    ok(Math.abs(zoom1-zoom0)<1e-6,'zoom igual ao recolher '+zoom1);
    await pg.screenshot({path:`/tmp/${nome}-b.png`});
    await tap(bt); await pg.waitForTimeout(1200);
    ok(!(await pg.evaluate(()=>document.body.classList.contains('so-modelo'))),'voltou ao tocar de novo');
    for (const sel of ['.barra-topo','.comandos','footer.status']) { const v=await vis(pg,sel); ok(v.some(x=>x), 'visível '+sel); }
    ok(Math.abs(await pg.evaluate(()=>window.__cad.viewport.camera.zoom)-zoom0)<1e-6,'zoom igual ao voltar');
    await pg.screenshot({path:`/tmp/${nome}-c.png`});
    // desligar escala devolve
    await tap(bt); await pg.waitForTimeout(600);
    ok(await pg.evaluate(()=>document.body.classList.contains('so-modelo')),'recolhido de novo');
    await pg.evaluate(()=>document.querySelector('button.cmd[title^="Ver a peça em tamanho real"]').click()); await pg.waitForTimeout(1200);
    ok(!(await pg.evaluate(()=>document.body.classList.contains('so-modelo'))),'desligar escala devolve barras');
    ok(!(await bt.isVisible()),'botão some ao desligar escala');
    console.log('erros',erros);
    await ctx.close();
  }
  console.log("FALHAS",falhas); await b.close(); process.exit(falhas ? 1 : 0);
})();
