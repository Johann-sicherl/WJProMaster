// @ts-nocheck — sonda provisória da correção do booleano; apagar ao terminar
import * as K from "./base"; const oc=K.oc, R=20,r=15, modo=process.argv[2];
function arcos(s:any){ const g=new Map<string,any[]>(),seen:any[]=[]; for(const f of s.faces){ if(f.geomType!=="SPHERE")continue; for(const e of f.edges){ if(e.geomType!=="CIRCLE"||seen.some(x=>x.isSame(e)))continue; seen.push(e);
  const c=new oc.BRepAdaptor_Curve(e.wrapped),k=c.Circle(),p=k.Location(),d=k.Axis().Direction(); const sg=[d.X(),d.Y(),d.Z()].find(x=>Math.abs(x)>1e-6)!<0?-1:1;
  const ch=[p.X(),p.Y(),p.Z(),k.Radius(),sg*d.X(),sg*d.Y(),sg*d.Z()].map(x=>(Math.round(x*1e4)/1e4+0).toFixed(4)).join(); (g.get(ch)??g.set(ch,[]).get(ch)!).push({e,ang:Math.abs(c.LastParameter()-c.FirstParameter())}); }}
 return [...g.values()].filter(l=>l.length>1&&Math.abs(l.reduce((t,x)=>t+x.ang,0)-2*Math.PI)<1e-3).flat().map(x=>x.e); }
const uni=(s:any,e:boolean,f:boolean,keep:any[]=[])=>{const u=new oc.ShapeUpgrade_UnifySameDomain(s.wrapped,e,f,false);u.SetAngularTolerance(1e-3);u.SetLinearTolerance(1e-7);keep.forEach(x=>u.KeepShape(x.wrapped));u.Build();return K.cast(u.Shape()) as any;};
const verts=(es:any[])=>es.flatMap((e:any)=>{const o:any[]=[],x=new oc.TopExp_Explorer(e.wrapped,oc.TopAbs_ShapeEnum.TopAbs_VERTEX,oc.TopAbs_ShapeEnum.TopAbs_SHAPE);for(;x.More();x.Next())o.push({wrapped:x.Current()});return o;});
const f:any={VP:(s:any)=>uni(s,true,true,verts(arcos(s))),VFA:(s:any)=>{const x=uni(s,false,true);return uni(x,true,false,verts(arcos(x)));},P:(s:any)=>uni(s,true,true,arcos(s)),A_F:(s:any)=>uni(uni(s,true,false),false,true),F:(s:any)=>uni(s,false,true),PF:(s:any)=>uni(uni(s,false,true),true,true,arcos(s)),}[modo];
const t:any={}; K.semente(11); let n=0; const caixa=()=>K.makeBox([-60,-60,-1],[60,60,1]) as any;
for(let i=0;i<300;i++){ const q=[0,1,2].map(()=>70*K.rnd()-35) as any,d=Math.hypot(...(q as [number,number,number])); if(d>=R+r-1e-9)continue; n++; const L=K.lente(R,r,d),certo={Common:L,Cut:K.vE(R)-L,Fuse:K.vE(R)+K.vE(r)-L} as any;
 const a=K.esf(R),b=K.esf(r,q); for(const c of K.OPS){const {s}=K.booleana(c,a,b); if(!s){t[c+" nulo"]=(t[c+" nulo"]??0)+1;continue;} const T=1e-5*Math.max(certo[c],1); const s1=f(s); const ok=K.valido(s1)&&Math.abs(K.VA(s1)-certo[c])<T;
  // operação seguinte: corta uma fatia longe/perto, e a simplificação de novo
  let seg="-"; if(ok){const x=K.booleana("Cut",s1,caixa()).s; if(x){const v=K.VA(x),y=f(x); seg=K.valido(y)&&Math.abs(K.VA(y)-v)<1e-5*v+1e-3&&K.valido(s1)?"ok":"ERR";}}
  const k=`${c} ${ok?"ok":"ERR"} f${s1.faces.length} seguinte ${seg}`; t[k]=(t[k]??0)+1;}}
console.log(modo,"n",n); for(const k of Object.keys(t).sort())console.log("  ",k,t[k]);
