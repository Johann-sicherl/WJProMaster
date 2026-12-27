// @ts-nocheck — sonda provisória da correção do booleano; apagar ao terminar
import * as K from "./base"; import { _teste as t } from "../../src/kernel/booleanas"; const oc=K.oc;
const par=process.argv[2], T0=Date.now();
const toro=()=>K.cast(new oc.BRepPrimAPI_MakeTorus(30,10).Shape()) as any, CX=(r:number,q:any)=>(K.makeCylinder(r,60,[-30,0,0],[1,0,0]) as any).translate(q), CY=(r:number,q:any)=>(K.makeCylinder(r,80,[0,-40,0],[0,1,0]) as any).translate(q), CZ=(r:number)=>K.makeCylinder(r,60,[0,0,-30],[0,0,1]) as any;
const mk:any={TC:[toro,(q:any)=>CX(20,q)],Tc:[toro,(q:any)=>CX(5,q)],CC:[()=>CZ(20),(q:any)=>CY(10,q)],EC:[()=>K.esf(20),(q:any)=>CX(20,q)],TT:[toro,(q:any)=>(toro().rotate(90,[0,0,0],[1,0,0])).translate(q)],TE:[toro,(q:any)=>K.esf(12,q)]}[par];
const vars:any={normal:(a:any,b:any)=>[a,b,{}],nudge1:(a:any,b:any)=>[a,b.translate([3e-8,2e-8,-2.5e-8]),{}],nudge2:(a:any,b:any)=>[a,b.translate([-2.5e-8,3e-8,2e-8]),{}],fuz1e5:(a:any,b:any)=>[a,b,{fuzzy:1e-5}],fuz1e4:(a:any,b:any)=>[a,b,{fuzzy:1e-4}],fuz1e3:(a:any,b:any)=>[a,b,{fuzzy:1e-3}],longe:(a:any,b:any)=>[a.translate([111.3,-57.7,43.1]).rotate(33,[0,0,0],[.3,.5,.8]),b.translate([111.3,-57.7,43.1]).rotate(33,[0,0,0],[.3,.5,.8]),{},1],n1e6:(a:any,b:any)=>[a,b.translate([3e-6,2e-6,-2.5e-6]),{}]};
const pos:any[]=[];for(let x=-35;x<=35;x+=5)for(let y=-35;y<=35;y+=5)for(let z=0;z<=35;z+=5)pos.push([x,y,z]); K.semente(4); pos.sort(()=>K.rnd()-.5);
let n=0,ruim=0; const ganha:any={},tm:any={bool:0,conf:0}; const lista:string[]=[];
for(const q of pos){ if(Date.now()-T0>45000)break; const a=mk[0](),b=mk[1](q); const reg=t.regiaoDeRisco(oc,a,b); if(!reg)continue; n++; const c=K.OPS[n%3],cl=("BRepAlgoAPI_"+c) as any;
 let t0=performance.now(); let r=K.booleana(c,a,b).s; tm.bool+=performance.now()-t0; t0=performance.now(); const ok=t.resultadoConfere(cl,a,b,r,reg); tm.conf+=performance.now()-t0; if(ok)continue; ruim++; const g:string[]=[];
 for(const v in vars){const a2=mk[0](),b2=mk[1](q); const [x,y,o,giro]=vars[v](a2,b2); try{const s=K.booleana(c,x,y,o).s; const rg=giro?t.regiaoDeRisco(oc,x,y)!:reg; if(t.resultadoConfere(cl,x,y,s,rg)){g.push(v);ganha[v]=(ganha[v]??0)+1;}}catch{}} lista.push(`${q}${c[1]}→${g.join("/")||"NENHUM"}`); }
console.log(par,"n",n,"reprovados",ruim,JSON.stringify(ganha),"ms bool",(tm.bool/n).toFixed(0),"conf",(tm.conf/n).toFixed(0),"\n  ",lista.slice(0,14).join(" "));
