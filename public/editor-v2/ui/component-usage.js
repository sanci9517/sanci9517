// A bounded, explicit read-only report for saved snapshots. Only active draft
// pins can be navigated to; the application must re-check the live selection.
const API='/api/admin/editor-components';
const MAX_PAGES=8,MAX_NODES=1000,MAX_REVISION=2147483647;
const ID=/^[A-Za-z0-9_-]{1,120}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const label=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=160&&!/[\u0000-\u001f\u007f]/.test(v);
const id=v=>typeof v==='string'&&ID.test(v);
function readSnapshot(value){
 if(!object(value)||typeof value.complete!=='boolean'||!Array.isArray(value.items)||value.items.length>MAX_NODES||!value.complete&&value.items.length)throw Error('INVALID_RESPONSE');
 const seen=new Set();
 const items=value.items.map(pin=>{if(!object(pin)||!id(pin.nodeId)||seen.has(pin.nodeId)||!label(pin.name)||!integer(pin.revision,1,MAX_REVISION)||typeof pin.nested!=='boolean')throw Error('INVALID_RESPONSE');seen.add(pin.nodeId);return {nodeId:pin.nodeId,name:pin.name,revision:pin.revision,nested:pin.nested};});
 return {complete:value.complete,items};
}
export function validateComponentUsageResponse(value,target,after=null){
 if(!object(value)||value.id!==target.componentId||value.siteId!==target.siteId||value.currentRevision!==target.componentRevision||value.archived!==target.archived||
  !integer(value.scannedPages,0,MAX_PAGES)||!integer(value.incompleteSnapshots,0,MAX_PAGES*2)||!Array.isArray(value.items)||value.items.length>value.scannedPages||
  value.nextAfterPageId!==null&&(!id(value.nextAfterPageId)||value.scannedPages!==MAX_PAGES||after!==null&&value.nextAfterPageId<=after))throw Error('INVALID_RESPONSE');
 let previous=after,incomplete=0;
 const items=value.items.map(page=>{
  if(!object(page)||!id(page.pageId)||previous!==null&&page.pageId<=previous||value.nextAfterPageId!==null&&page.pageId>value.nextAfterPageId||!label(page.title)||!label(page.slug)||typeof page.archived!=='boolean'||!integer(page.draftVersion,0,MAX_REVISION)||page.publishedVersion!==null&&!integer(page.publishedVersion,1,MAX_REVISION)||!['none','live','retained'].includes(page.publishedState)||page.archived&&page.publishedState==='live')throw Error('INVALID_RESPONSE');
  previous=page.pageId;
  const draft=readSnapshot(page.draft),published=readSnapshot(page.published);
  if(page.publishedState==='none'&&(!published.complete||published.items.length)||!draft.items.length&&!published.items.length&&draft.complete&&published.complete)throw Error('INVALID_RESPONSE');
  incomplete+=Number(!draft.complete)+Number(!published.complete);
  return {pageId:page.pageId,title:page.title,slug:page.slug,archived:page.archived,draftVersion:page.draftVersion,publishedVersion:page.publishedVersion,publishedState:page.publishedState,draft,published};
 });
 if(incomplete!==value.incompleteSnapshots)throw Error('INVALID_RESPONSE');
 return {scannedPages:value.scannedPages,incompleteSnapshots:incomplete,items,nextAfterPageId:value.nextAfterPageId};
}
const historyCursor=value=>object(value)&&id(value.pageId)&&integer(value.version,1,MAX_REVISION);
const compareHistory=(a,b)=>a.pageId===b.pageId?a.version-b.version:a.pageId<b.pageId?-1:1;
export function validateComponentHistoricalUsageResponse(value,target,after=null){
 if(!object(value)||value.mode!=='history'||value.id!==target.componentId||value.siteId!==target.siteId||value.currentRevision!==target.componentRevision||value.archived!==target.archived||
  !integer(value.scannedRevisions,0,MAX_PAGES)||!integer(value.incompleteSnapshots,0,MAX_PAGES)||!Array.isArray(value.items)||value.items.length>value.scannedRevisions||after!==null&&!historyCursor(after)||
  value.nextAfter!==null&&(!historyCursor(value.nextAfter)||value.scannedRevisions!==MAX_PAGES||after!==null&&compareHistory(value.nextAfter,after)<=0))throw Error('INVALID_RESPONSE');
 let previous=after,incomplete=0;
 const items=value.items.map(record=>{
  if(!historyCursor(record)||previous!==null&&compareHistory(record,previous)<=0||value.nextAfter!==null&&compareHistory(record,value.nextAfter)>0||!label(record.title)||!label(record.slug)||typeof record.archived!=='boolean')throw Error('INVALID_RESPONSE');
  previous=record;
  const snapshot=readSnapshot(record.snapshot);if(snapshot.complete&&!snapshot.items.length)throw Error('INVALID_RESPONSE');incomplete+=Number(!snapshot.complete);
  return {pageId:record.pageId,version:record.version,title:record.title,slug:record.slug,archived:record.archived,snapshot};
 });
 if(incomplete!==value.incompleteSnapshots)throw Error('INVALID_RESPONSE');
 return {scannedRevisions:value.scannedRevisions,incompleteSnapshots:incomplete,items,nextAfter:value.nextAfter===null?null:{pageId:value.nextAfter.pageId,version:value.nextAfter.version}};
}
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
const button=(text,action)=>{const node=el('button',text);node.type='button';node.dataset.libraryAction=action;return node;};
const scopeKey=scope=>scope&&JSON.stringify([scope.ownerId,scope.siteId,scope.componentId,scope.componentRevision,scope.archived]);
const note=text=>el('p',text,'component-library-note');
export function createComponentUsagePanel({getContext,getCurrentDetail,canRead=()=>true,onNavigateUsage,fetcher=(...args)=>fetch(...args),onUnauthorized}={}){
 const element=el('section',undefined,'component-library-box');element.id='componentLibraryUsage';element.hidden=true;
 const load=button('Használati helyek ellenőrzése','usage-load'),more=button('Következő oldalak ellenőrzése','usage-more'),historyLoad=button('Mentett oldalverziók keresése','usage-history-load'),historyMore=button('Következő mentett oldalverziók ellenőrzése','usage-history-more');more.hidden=historyMore.hidden=true;
 const status=el('p','','component-library-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const error=el('p','','component-library-error');error.setAttribute('role','alert');error.hidden=true;
 const list=el('ol',undefined,'component-library-structure-list');list.setAttribute('aria-label','A komponens mentett használati helyei');list.hidden=true;
 element.append(el('h4','Használati helyek a webhelyen'),note('Az aktuális mentett piszkozatok, a közzétett vagy megőrzött pillanatképek és az archivált oldalak verzióhoz kötött példányai. Külön másolatok és nem mentett szerkesztések nem szerepelnek. Az oldalak közben változhatnak; az ellenőrzés nem zárolja őket.'),load,note('Külön keresés a megőrzött, rögzített oldalverziókban (a legutóbbi mentés is szerepelhet). A cím és az archiválási állapot a jelenlegi oldalhoz tartozik, nem igazolja, melyik verzió volt valaha közzétéve. A történeti találatok csak olvashatók; nem állítanak vissza és nem nyitnak meg régi réteget.'),historyLoad,status,error,list,more,historyMore);
 let scope=null,stamp=0,abort=null,disposed=false,busy=false,result=null,cursor=null,scanned=0,incomplete=0,draftCount=0,publishedCount=0,mode='current',navigation=false,stale=false;
 function current(){
  if(disposed)return null;
  try{const ctx=getContext?.(),detail=getCurrentDetail?.();if(!canRead()||typeof ctx?.ownerId!=='string'||!ctx.ownerId||typeof ctx.siteId!=='string'||!ctx.siteId||!object(detail)||typeof detail.id!=='string'||!UUID.test(detail.id)||!integer(detail.revision,1,MAX_REVISION)||detail.archivedAt!==null&&typeof detail.archivedAt!=='string')return null;
   return {ownerId:ctx.ownerId,siteId:ctx.siteId,componentId:detail.id,componentRevision:detail.revision,archived:detail.archivedAt!==null};
  }catch{return null;}
 }
 function valid(sequence,captured){return stamp===sequence&&scopeKey(scope)===scopeKey(captured)&&scopeKey(current())===scopeKey(captured);}
 function clearReport(){result=null;cursor=null;scanned=incomplete=draftCount=publishedCount=0;list.replaceChildren();list.hidden=true;more.hidden=historyMore.hidden=true;status.textContent='';error.textContent='';error.hidden=true;}
 function reset(next){stamp++;abort?.abort();abort=null;scope=next;mode='current';busy=navigation=stale=false;clearReport();}
 function controls(){element.hidden=!scope;load.disabled=historyLoad.disabled=more.disabled=historyMore.disabled=!scope||busy||navigation||stale;for(const link of list.querySelectorAll('button'))link.disabled=busy||navigation||stale;}
 function refresh(){const next=current();if(scopeKey(next)!==scopeKey(scope))reset(next);controls();}
 function showError(text){error.textContent=text;error.hidden=false;}
 async function navigate(page,pin,captured,sequence){
  if(typeof onNavigateUsage!=='function'||!valid(sequence,captured)||mode!=='current'||busy||navigation||stale||page.archived)return;
  navigation=true;controls();
  try{const selected=await onNavigateUsage({ownerId:captured.ownerId,siteId:captured.siteId,componentId:captured.componentId,componentRevision:captured.componentRevision,pageId:page.pageId,draftVersion:page.draftVersion,nodeId:pin.nodeId,revision:pin.revision});if(valid(sequence,captured)&&selected!==true)showError('A mentett réteg már nem azonos, vagy az oldal megnyitása megszakadt. Ellenőrizd újra a használati helyeket.');}
  catch{if(valid(sequence,captured))showError('A réteg megnyitása nem sikerült. Az oldal mentése és közzététele nem indult el.');}
  finally{if(valid(sequence,captured)){navigation=false;controls();}else refresh();}
 }
 function render(captured,sequence){
  list.setAttribute('aria-label','A komponens mentett használati helyei');list.replaceChildren();list.hidden=result.items.length===0;
  for(const page of result.items){
   const item=el('li');item.append(el('strong',`${page.title} (${page.slug})${page.archived?' — archivált oldal':''}`));
   for(const kind of ['draft','published']){
    const snap=page[kind];if(kind==='published'&&page.publishedState==='none')continue;
    if(!snap.items.length&&snap.complete)continue;
    const version=kind==='draft'?page.draftVersion:page.publishedVersion;
    const caption=kind==='draft'?'Mentett piszkozat':page.publishedState==='live'?'Közzétett pillanatkép':'Megőrzött, nem élő pillanatkép';
    item.append(note(`${caption}${version===null?'':` · v${version}`}${snap.complete?'':' — nem ellenőrizhető teljesen'}`));
    if(!snap.complete)continue;
    const pins=el('ul',undefined,'component-library-structure-list');
    for(const pin of snap.items){const entry=el('li');entry.append(note(`${pin.name} · komponens v${pin.revision}${pin.nested?' · beágyazott':''}${pin.revision===captured.componentRevision?' · kiválasztott verzió':''}`));if(kind==='draft'&&!page.archived&&typeof onNavigateUsage==='function'){const locate=button('Réteg megkeresése','usage-navigate');locate.setAttribute('aria-label',`Réteg megkeresése: ${page.title}, ${pin.name}`);locate.addEventListener('click',()=>void navigate(page,pin,captured,sequence));entry.append(locate);}pins.append(entry);}
    item.append(pins);
   }
   list.append(item);
  }
  more.hidden=cursor===null;historyMore.hidden=true;
  status.textContent=`Ellenőrzött oldalak: ${scanned}. Mentett piszkozatpéldányok: ${draftCount}. Közzétett vagy megőrzött példányok: ${publishedCount}. ${incomplete?`${incomplete} pillanatkép nem ellenőrizhető; a találatok nem teljesek. `:''}${cursor!==null?'További oldalak ellenőrizhetők.':'Az oldallista végére értél.'}${result.items.length===0?' Ebben a részben nincs megjeleníthető találat.':''}`;
 }
 function renderHistory(captured){
  list.setAttribute('aria-label','A komponens rögzített oldalverziói');list.replaceChildren();list.hidden=result.items.length===0;
  for(const record of result.items){
   const item=el('li');item.append(el('strong',`${record.title} (${record.slug}) — mentett oldalverzió v${record.version}${record.archived?' — archivált oldal':''}`));
   if(!record.snapshot.complete)item.append(note('Ez a mentett verzió nem ellenőrizhető teljesen.'));
   else{const pins=el('ul',undefined,'component-library-structure-list');for(const pin of record.snapshot.items){const entry=el('li');entry.append(note(`${pin.name} · komponens v${pin.revision}${pin.nested?' · beágyazott':''}${pin.revision===captured.componentRevision?' · kiválasztott verzió':''}`));pins.append(entry);}item.append(pins);}
   list.append(item);
  }
  more.hidden=true;historyMore.hidden=cursor===null;
  status.textContent=`Ellenőrzött mentett oldalverziók: ${scanned}. Előfordulások a verziókban: ${draftCount}. Ugyanaz a példány több mentésben is számíthat. ${incomplete?`${incomplete} verzió nem ellenőrizhető; a találatok nem teljesek. `:''}${cursor!==null?'További mentett oldalverziók ellenőrizhetők.':'A megőrzött verziók végére értél.'}${result.items.length===0?' Ebben a részben nincs megjeleníthető találat.':''}`;
 }
 async function run(next=false,requestedMode='current'){
  refresh();if(!scope||busy||navigation||stale||next&&(cursor===null||mode!==requestedMode))return;
  const after=next?cursor:null;if(!next){clearReport();mode=requestedMode;}else{list.replaceChildren();list.hidden=true;}
  error.hidden=true;error.textContent='';busy=true;const captured=scope,sequence=++stamp,controller=new AbortController();abort=controller;controls();status.textContent=mode==='history'?'Rögzített oldalverziók ellenőrzése…':'Mentett használati helyek ellenőrzése…';
  try{
   const params=new URLSearchParams({expectedOwnerId:captured.ownerId,expectedSiteId:captured.siteId,id:captured.componentId,usage:mode==='history'?'history':'1',expectedRevision:String(captured.componentRevision)});if(captured.archived)params.set('archived','1');if(after!==null){params.set('usageAfter',mode==='history'?after.pageId:after);if(mode==='history')params.set('usageAfterRevision',String(after.version));}
   const response=await fetcher(`${API}?${params}`,{credentials:'same-origin',cache:'no-store',signal:controller.signal});const payload=await response.json().catch(()=>null);
   if(!valid(sequence,captured))return;
   if(!response.ok||payload?.ok!==true){const code=payload?.error?.code;if(response.status===401||response.status===403||code==='COMPONENT_OWNER_CHANGED'||code==='COMPONENT_SITE_CHANGED'){reset(null);controls();onUnauthorized?.(code,response.status);return;}if(response.status===409||response.status===404){clearReport();stale=code!=='COMPONENT_USAGE_CURSOR_CHANGED';showError(stale?'A kiválasztott komponens változott. Frissítsd a könyvtári listát, majd ellenőrizd újra.':'Az oldalak vagy mentett verziók listája időközben változott. Indítsd újra az ellenőrzést.');return;}throw Error('UNAVAILABLE');}
   if(mode==='history'){
    result=validateComponentHistoricalUsageResponse(payload.data,captured,after);cursor=result.nextAfter;scanned+=result.scannedRevisions;incomplete+=result.incompleteSnapshots;draftCount+=result.items.reduce((n,record)=>n+record.snapshot.items.length,0);renderHistory(captured);
   }else{
    result=validateComponentUsageResponse(payload.data,captured,after);cursor=result.nextAfterPageId;scanned+=result.scannedPages;incomplete+=result.incompleteSnapshots;draftCount+=result.items.reduce((n,page)=>n+page.draft.items.length,0);publishedCount+=result.items.reduce((n,page)=>n+page.published.items.length,0);render(captured,sequence);
   }
  }catch{if(valid(sequence,captured)){clearReport();showError('A használati helyek ellenőrzése most nem végezhető el. Nem áll rendelkezésre teljes eredmény.');}}
  finally{if(valid(sequence,captured)){busy=false;abort=null;controls();}else refresh();}
 }
 load.addEventListener('click',()=>void run());more.addEventListener('click',()=>void run(true));historyLoad.addEventListener('click',()=>void run(false,'history'));historyMore.addEventListener('click',()=>void run(true,'history'));
 return {element,refresh,destroy(){disposed=true;reset(null);controls();element.remove();}};
}
