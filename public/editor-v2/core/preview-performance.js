// Explicit, local, bounded diagnostic of a *hydrated, authenticated* draft
// viewport. No analytics, persistent data, network requests or node attribution.
// rAF cadence is not rendered FPS; a short shift sum is not lifetime CLS.
export const PREVIEW_PERFORMANCE_LIMITS=Object.freeze({sampleMs:3000,timeoutMs:4500,slowGapMs:34,maxEntries:2048});
export function verifiedPreviewFrame(frame,{binding,pageId}={}){
 try{
  if(!frame?.isConnected||!pageId||!(/^[a-f0-9]{64}$/).test(binding||''))return null;
  const win=frame.contentWindow,doc=frame.contentDocument,url=new URL(win.location.href);
  if(!doc||url.origin!==frame.ownerDocument.defaultView.location.origin||url.searchParams.get('preview')!=='1'||url.searchParams.get('embed')!=='1'||url.searchParams.get('binding')!==binding||url.searchParams.get('pageId')!==pageId||
    doc.querySelector('meta[name="sanci-draft-binding"]')?.content!==binding||doc.querySelector('meta[name="sanci-draft-page-id"]')?.content!==pageId||
    doc.querySelector('#content-canvas')?.dataset.previewPerfReady!=='1'||doc.querySelector('#content-canvas > .content-error')||doc.hidden||frame.ownerDocument.hidden)return null;
  const rect=frame.getBoundingClientRect(),outer=frame.ownerDocument.defaultView;
  if(rect.width<=0||rect.height<=0||rect.right<=0||rect.bottom<=0||rect.top>=outer.innerHeight||rect.left>=outer.innerWidth)return null;
  return {win,doc,width:win.innerWidth,height:win.innerHeight};
 }catch{return null}
}
export function measurePreviewFrame(frame,scope,{onResult=()=>{}}={}){
 const verified=verifiedPreviewFrame(frame,scope);
 if(!verified){onResult({status:'unavailable'});return ()=>{};}
 const {win,doc,width,height}=verified,outer=frame.ownerDocument.defaultView,parentDoc=frame.ownerDocument;
 const {sampleMs,timeoutMs,slowGapMs,maxEntries}=PREVIEW_PERFORMANCE_LIMITS;
 let active=true,raf=null,timer=null,first=null,last=null,frames=0,slow=0,longest=0,longTasks=null,layoutShift=null,observers=[],seen=0,limited=false,intersection=null;
 const start=win.performance?.now?.();
 const supported=win.PerformanceObserver?.supportedEntryTypes||[];
 let end=Number.POSITIVE_INFINITY;
 function collect(type,entries){
  for(const entry of entries){
   if(!Number.isFinite(entry.startTime)||entry.startTime<start||entry.startTime>end)continue;
   if(++seen>maxEntries){limited=true;if(active)finish('limited');return;}
   if(type==='longtask'&&longTasks&&Number.isFinite(entry.duration)&&entry.duration>=50&&entry.startTime+entry.duration<=end){longTasks.count++;longTasks.totalMs+=entry.duration;}
   if(type==='layout-shift'&&layoutShift!==null&&entry.hadRecentInput===false&&Number.isFinite(entry.value)&&entry.value>=0&&entry.value<=1)layoutShift+=entry.value;
  }
 }
 function watch(type){
  if(!supported.includes(type)||typeof win.PerformanceObserver!=='function')return false;
  try{const observer=new win.PerformanceObserver(list=>{if(active)collect(type,list.getEntries())});observer.observe({type,buffered:false});observers.push({type,observer});return true;}catch{return false;}
 }
 const stillValid=()=>{try{return frame.isConnected&&frame.contentDocument===doc&&frame.contentWindow===win&&!doc.hidden&&!parentDoc.hidden&&win.innerWidth===width&&win.innerHeight===height;}catch{return false}};
 function changed(){finish('canceled')}
 function visibility(){if(doc.hidden||parentDoc.hidden)changed()}
 function finish(status){
  if(!active)return;active=false;
  try{end=win.performance.now();}catch{}
  try{if(raf!==null)win.cancelAnimationFrame(raf)}catch{}
  if(timer!==null)outer.clearTimeout(timer);
  try{intersection?.disconnect()}catch{}intersection=null;
  for(const {type,observer} of observers){try{if(status==='complete')collect(type,observer.takeRecords())}catch{}finally{try{observer.disconnect()}catch{}}}
  observers=[];
  // A navigated WindowProxy may already be cross-origin. Disconnect the old
  // document and parent listeners regardless; never read the new document.
  for(const [target,event,handler] of [[parentDoc,'visibilitychange',visibility],[doc,'visibilitychange',visibility],[frame,'load',changed],[win,'pagehide',changed],[outer,'pagehide',changed],[win,'resize',changed],[outer,'resize',changed]])try{target.removeEventListener(event,handler)}catch{}
  if(status==='complete'&&limited)status='limited';
  if(status==='complete'&&frames>0&&last>first&&Number.isFinite(end)){
   onResult({status,width,height,sampleMs:Math.round(end-start),callbacksPerSecond:Math.round(frames*1000/(last-first)),intervalCount:frames,slowGapCount:slow,maxGapMs:Math.round(longest),longTasks:longTasks?{count:longTasks.count,totalMs:Math.round(longTasks.totalMs)}:null,layoutShift:layoutShift===null?null:Math.round(layoutShift*10000)/10000});return;
  }
  onResult({status:status==='complete'?'unavailable':status});
 }
 if(!Number.isFinite(start)||typeof win.requestAnimationFrame!=='function'||typeof win.cancelAnimationFrame!=='function'){finish('unavailable');return ()=>{};}
 if(watch('longtask'))longTasks={count:0,totalMs:0};
 if(watch('layout-shift'))layoutShift=0;
 function step(timestamp){
  if(!active)return;if(!stillValid()||!Number.isFinite(timestamp)){changed();return}
  if(first===null){first=last=timestamp;}
  else if(timestamp>last){
   const gap=timestamp-last;last=timestamp;frames++;if(gap>slowGapMs)slow++;longest=Math.max(longest,gap);
  }
  if(win.performance.now()-start>=sampleMs){finish(verifiedPreviewFrame(frame,scope)?'complete':'canceled');return;}
  raf=win.requestAnimationFrame(step);
 }
 parentDoc.addEventListener('visibilitychange',visibility);doc.addEventListener('visibilitychange',visibility);frame.addEventListener('load',changed);
 win.addEventListener('pagehide',changed);outer.addEventListener('pagehide',changed);win.addEventListener('resize',changed);outer.addEventListener('resize',changed);
 try{if(typeof outer.IntersectionObserver==='function'){intersection=new outer.IntersectionObserver(entries=>{if(active&&entries.some(entry=>entry.target===frame&&!entry.isIntersecting))changed()});intersection.observe(frame);}}catch{}
 timer=outer.setTimeout(()=>finish('unavailable'),timeoutMs);
 raf=win.requestAnimationFrame(step);
 return ()=>finish('canceled');
}
export function formatPreviewPerformance(result){
 if(result?.status!=='complete'){
  return result?.status==='canceled'?'A mérés megszakadt; válaszd ki újra az előnézetet.':result?.status==='limited'?'A rövid minta elérte a mérési korlátot; nincs megbízható eredmény.':'A mentett előnézet még nem mérhető, vagy a böngésző nem ad mérési adatot.';
 }
 const tasks=result.longTasks===null?'nem támogatott':result.longTasks.count+' db / '+result.longTasks.totalMs+' ms';
 const shift=result.layoutShift===null?'nem támogatott':String(result.layoutShift);
 return result.width+' × '+result.height+' px · '+result.sampleMs+' ms · rAF '+result.callbacksPerSecond+'/s · >34 ms szünet '+result.slowGapCount+'/'+result.intervalCount+' (max. '+result.maxGapMs+' ms) · hosszú feladatok: '+tasks+' · váratlan elrendezés-eltolódás összege: '+shift+'. Helyi minta, nem renderelt FPS és nem teljes oldalas CLS.';
}
