// A deliberately narrow Lottie vector-only profile for untrusted uploaded data.
// Reject unsupported properties, expressions, external/embedded assets and
// excessive complexity before ever handing data to a player.
export const LOTTIE_VECTOR_LIMITS=Object.freeze({bytes:98304,width:1024,height:1024,maxSeconds:10,layers:12,shapes:120,vertices:64,keyframes:48,depth:8});
const fail=()=>{throw new TypeError('UNSUPPORTED_LOTTIE_VECTOR')};
const num=(v,min=-8192,max=8192)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail();return v};
const integer=(v,min,max)=>{num(v,min,max);if(!Number.isInteger(v))fail();return v};
const record=(v,keys,required=[])=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k))||required.some(k=>!Object.hasOwn(v,k)))fail();return v};
const name=v=>{if(typeof v!=='string'||v.length>80||!/^[-\p{L}\p{M}\p{N} ._()·]*$/u.test(v))fail();return v};
const vec=(v,min=-8192,max=8192,lengths=[2,3])=>{if(!Array.isArray(v)||!lengths.includes(v.length))fail();return v.map(n=>num(n,min,max))};
const scalar=(v,min=-8192,max=8192)=>num(v,min,max);
const own=(o,k)=>Object.hasOwn(o,k);
function metadata(out,v,keys=['nm','mn','ix','hd']){
 for(const k of keys)if(own(v,k)){
  if(k==='nm'||k==='mn')out[k]=name(v[k]);
  else if(k==='hd'){if(typeof v[k]!=='boolean')fail();out[k]=v[k];}
  else out[k]=integer(v[k],0,10000);
 }
 return out;
}
function easing(v){record(v,['x','y'],['x','y']);const coordinate=(x,min,max)=>Array.isArray(x)?vec(x,min,max,[1,2,3]):num(x,min,max);return{x:coordinate(v.x,0,1),y:coordinate(v.y,-2,2)}}
function property(v,check,frame,{scalarValue=false,pathValue=false}={}){
 record(v,['a','k','ix'],['a','k']);const flag=integer(v.a,0,1);const out={a:flag,k:null};if(own(v,'ix'))out.ix=integer(v.ix,0,10000);
 if(flag===0){out.k=check(v.k);return out}
 if(!Array.isArray(v.k)||v.k.length<2||v.k.length>LOTTIE_VECTOR_LIMITS.keyframes)fail();
 const timed=x=>{
  if(pathValue){if(!Array.isArray(x)||x.length!==1)fail();return [check(x[0])]}
  if(scalarValue){if(!Array.isArray(x)||x.length!==1)fail();return [check(x[0])]}
  return check(x);
 };
 let previous=-Infinity;
 out.k=v.k.map((k,i)=>{
  record(k,['t','s','e','h','i','o'],['t','s']);
  const t=num(k.t,frame.ip,frame.op);if(t<=previous)fail();previous=t;
  const item={t,s:timed(k.s)};
  if(own(k,'e'))item.e=timed(k.e);
  if(own(k,'h'))item.h=integer(k.h,0,1);
  if(own(k,'i'))item.i=easing(k.i);if(own(k,'o'))item.o=easing(k.o);
  if(i<v.k.length-1&&item.h!==1&&(!item.i||!item.o))fail();
  return item;
 });
 return out;
}
function path(v){record(v,['i','o','v','c'],['i','o','v','c']);if(typeof v.c!=='boolean'||!Array.isArray(v.v)||v.v.length<2||v.v.length>LOTTIE_VECTOR_LIMITS.vertices)fail();const points=k=>{if(!Array.isArray(v[k])||v[k].length!==v.v.length)fail();return v[k].map(p=>vec(p,-8192,8192,[2]))};return{i:points('i'),o:points('o'),v:points('v'),c:v.c}}
function transform(v,frame,{shape=false}={}){
 const keys=['p','a','s','r','o','sk','sa'];const extras=shape?['ty','nm','mn','ix','hd']:[];record(v,[...keys,...extras],['p','a','s','r','o']);
 const out=shape?{ty:'tr'}:{};if(shape&&v.ty!=='tr')fail();
 const range={p:x=>vec(x),a:x=>vec(x),s:x=>vec(x,0,1000),r:x=>scalar(x,-3600,3600),o:x=>scalar(x,0,100),sk:x=>scalar(x,-85,85),sa:x=>scalar(x,-3600,3600)};
 for(const k of keys)if(own(v,k))out[k]=property(v[k],range[k],frame,{scalarValue:['r','o','sk','sa'].includes(k)});
 return shape?metadata(out,v):out;
}
function shapes(list,frame,budget,depth){
 if(!Array.isArray(list)||!list.length||depth>LOTTIE_VECTOR_LIMITS.depth)fail();
 return list.map(v=>{
  if(++budget.count>LOTTIE_VECTOR_LIMITS.shapes)fail();
  const common=['ty','nm','mn','ix','hd'];const type=v?.ty;
  if(type==='gr'){record(v,[...common,'it','np','cix','bm','ind'],['ty','it']);const out={ty:'gr',it:shapes(v.it,frame,budget,depth+1)};if(own(v,'bm'))out.bm=integer(v.bm,0,0);for(const k of ['np','cix','ind'])if(own(v,k))out[k]=integer(v[k],0,LOTTIE_VECTOR_LIMITS.shapes);return metadata(out,v)}
  if(type==='tr')return transform(v,frame,{shape:true});
  if(type==='el'||type==='rc'){
   record(v,[...common,'p','s','d','r'],['ty','p','s']);const out={ty:type,p:property(v.p,x=>vec(x),frame),s:property(v.s,x=>vec(x,0,4096,[2]),frame)};
   if(own(v,'d'))out.d=integer(v.d,1,3);if(type==='rc')out.r=property(v.r,x=>scalar(x,0,1024),frame,{scalarValue:true});else if(own(v,'r'))fail();return metadata(out,v)
  }
  if(type==='sh'){record(v,[...common,'ks','d','ind'],['ty','ks']);const out={ty:'sh',ks:property(v.ks,path,frame,{pathValue:true})};if(own(v,'d'))out.d=integer(v.d,1,3);if(own(v,'ind'))out.ind=integer(v.ind,0,120);return metadata(out,v)}
  if(type==='fl'||type==='st'){
   record(v,[...common,'c','o','r','w','lc','lj','ml','bm'],['ty','c','o']);
   const out={ty:type,c:property(v.c,x=>vec(x,0,1,[3,4]),frame),o:property(v.o,x=>scalar(x,0,100),frame,{scalarValue:true})};
   if(own(v,'bm'))out.bm=integer(v.bm,0,0);
   if(type==='fl'){if(own(v,'r'))out.r=integer(v.r,1,2);if(['w','lc','lj','ml'].some(k=>own(v,k)))fail()}
   else {if(own(v,'r'))fail();out.w=property(v.w,x=>scalar(x,0,128),frame,{scalarValue:true});for(const k of ['lc','lj'])if(own(v,k))out[k]=integer(v[k],1,3);if(own(v,'ml'))out.ml=num(v.ml,0,20)}
   return metadata(out,v)
  }
  fail();
 });
}
export function normalizeLottieVector(raw){
 record(raw,['v','fr','ip','op','w','h','nm','ddd','assets','layers'],['v','fr','ip','op','w','h','layers']);
 if(typeof raw.v!=='string'||!/^5\.\d{1,2}\.\d{1,2}$/.test(raw.v))fail();
 const fr=num(raw.fr,8,60),ip=num(raw.ip,0,600),op=num(raw.op,ip+1,1200);if((op-ip)/fr>LOTTIE_VECTOR_LIMITS.maxSeconds)fail();
 const w=integer(raw.w,1,LOTTIE_VECTOR_LIMITS.width),h=integer(raw.h,1,LOTTIE_VECTOR_LIMITS.height);
 if(own(raw,'ddd')&&raw.ddd!==0||own(raw,'assets')&&(!Array.isArray(raw.assets)||raw.assets.length))fail();
 if(!Array.isArray(raw.layers)||!raw.layers.length||raw.layers.length>LOTTIE_VECTOR_LIMITS.layers)fail();
 const frame={ip,op},budget={count:0},indices=new Set();
 const layers=raw.layers.map(v=>{
  record(v,['ddd','ind','ty','nm','sr','ks','ao','shapes','ip','op','st','bm','hd'],['ind','ty','ks','shapes','ip','op','st']);
  if(v.ty!==4||own(v,'ddd')&&v.ddd!==0||own(v,'sr')&&v.sr!==1||own(v,'ao')&&v.ao!==0||own(v,'bm')&&v.bm!==0)fail();
  const ind=integer(v.ind,1,1000);if(indices.has(ind))fail();indices.add(ind);
  const lip=num(v.ip,ip,op-1),lop=num(v.op,lip+1,op),st=num(v.st,0,op);
  const out={ddd:0,ind,ty:4,sr:1,ks:transform(v.ks,frame),ao:0,shapes:shapes(v.shapes,frame,budget,1),ip:lip,op:lop,st,bm:0};return metadata(out,v,['nm','hd']);
 });
 const result={v:raw.v,fr,ip,op,w,h,ddd:0,assets:[],layers};if(own(raw,'nm'))result.nm=name(raw.nm);
 if(new TextEncoder().encode(JSON.stringify(result)).length>LOTTIE_VECTOR_LIMITS.bytes)fail();
 return result;
}
export function parseLottieVector(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>LOTTIE_VECTOR_LIMITS.bytes)fail();
 let raw;try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail()}
 return normalizeLottieVector(raw);
}
