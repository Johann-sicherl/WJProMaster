// @ts-nocheck — sonda provisória da correção do booleano; apagar ao terminar
// bruto em grade inteira: forma normal × a mesma com a emenda girada (oráculo)
import * as K from "./base"; const oc=K.oc;
const [,,nome]=process.argv; const rz=(s:any,g:number)=>s.rotate(g,[0,0,0],[0,0,1]);
const base:any={ E:()=>K.makeSphere(20), e:()=>K.makeSphere(15), T:()=>K.cast(new oc.BRepPrimAPI_MakeTorus(30,10).Shape()), C:()=>K.makeCylinder(20,60,[0,0,-30],[0,0,1]), c:()=>K.makeCylinder(10,60,[0,0,-30],[0,0,1]), K:()=>K.cast(new oc.BRepPrimAPI_MakeCone(20,5,40).Shape()), B:()=>K.makeBox([-10,-10,-10],[10,10,10]) };
const dirs:any={z:null,x:[[0,1,0],90],y:[[1,0,0],90]};
const [A,B,dr]=[nome[0],nome[1],nome[2]??"z"];
const mk=(k:string,g:number)=>{const s=base[k]();return g?rz(s,g):s;};
const por=(s:any,q:any)=>{if(dirs[dr])s=s.rotate(dirs[dr][1],[0,0,0],dirs[dr][0]);return s.translate(q)};
const lim=+(process.argv[3]??35), passo=5; const T0=Date.now(); let n=0,err=0,fat=0; const ex:string[]=[], porOp:any={};
const pos:any[]=[]; for(let x=-lim;x<=lim;x+=passo)for(let y=-lim;y<=lim;y+=passo)for(let z=0;z<=lim;z+=passo)pos.push([x,y,z]);
K.semente(3); pos.sort(()=>K.rnd()-.5);
for(const q of pos){ if(Date.now()-T0>50000)break; n++;
 try{ const v=(c:string,g:number,h:number)=>K.VA(K.booleana(c,mk(A,g),por(B=="B"?mk(B,0):mk(B,h),q)).s);
 const va=K.VA(mk(A,0)),vb=K.VA(mk(B,0)); const cs=[[0,0],[37.123,53.77],[101.3,-71.9]].map(([g,h])=>v("Common",g,h)); const o=Math.abs(cs[1]-cs[2])<1e-4*Math.max(cs[1],1)?cs[1]:NaN;
 const cu=v("Cut",0,0),fu=v("Fuse",0,0); const tol=1e-4*Math.max(o,10); const e=[Math.abs(cs[0]-o)<=tol,Math.abs(cu-(va-o))<=tol*3,Math.abs(fu-(va+vb-o))<=tol*3];
 if(e.includes(false)){err++;ex.push(`${q}:${e.map(x=>x?".":"X").join("")}(${cs.map(x=>x.toFixed(1))})`);} }catch(x){fat++;ex.push(`${q}: ${(x as any)?.message?.slice(0,60)}`)} }
console.log(`${nome}: ${n}/${pos.length} posições, ${err} erradas, ${fat} exceções\n   ${ex.slice(0,14).join("  ")}`);
