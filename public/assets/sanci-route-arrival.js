import {sanciRouteForPath,sanciRouteForSlug} from '../editor-v2/core/sanci-brand-routes.js?v=20261205-route-shell-v1';

// Canonical authored pages are hydrated asynchronously. A cross-document
// snapshot would capture the old fallback chrome or a blank loading screen.
// Use an opt-in, one-shot arrival fade of only the validated authored header.
export const SANCI_ARRIVAL_KEY='sanci-public-nav-arrival-v1';
const MAX_AGE=5000;
function canonicalPath(value,origin){
 try{const u=new URL(value,origin);return u.origin===origin&&!u.search&&!u.hash&&sanciRouteForPath(u.pathname)?u.pathname:null}catch{return null}
}
function validRecord(record,origin,to,now){
 return record&&typeof record==='object'&&Object.keys(record).sort().join(',')==='at,from,to'&&record.to===to&&record.from!==to&&canonicalPath(record.from,origin)===record.from&&Number.isFinite(record.at)&&now>=record.at&&now-record.at<=MAX_AGE;
}
export function createSanciRouteArrival({preview=false,reducedQuery}={}){
 const noop={settle(){},reset(){}};
 if(preview||document.body.dataset.sanciShell!=='1')return noop;
 const route=sanciRouteForSlug(document.querySelector('meta[name="sanci-page-slug"]')?.content);
 const here=canonicalPath(location.href,location.origin);
 if(!route||route.path!==here)return noop;
 const clear=()=>{try{sessionStorage.removeItem(SANCI_ARRIVAL_KEY)}catch{}};
 const get=()=>{try{return JSON.parse(sessionStorage.getItem(SANCI_ARRIVAL_KEY)||'null')}catch{return null}finally{clear()}};
 const record=get();
 let incoming=performance.getEntriesByType('navigation')[0]?.type==='navigate'&&validRecord(record,location.origin,here,Date.now())?record:null;
 let activeHeader=null,policy='static',animation=null;
 const cancel=()=>{try{animation?.cancel()}catch{}animation=null;};
 const reduced=()=>reducedQuery?.matches===true;
 const eligible=()=>activeHeader?.isConnected&&document.body.dataset.pageHydration==='ready'&&policy!=='static'&&!reduced();
 const reset=()=>{activeHeader=null;policy='static';incoming=null;cancel();clear()};
 document.addEventListener('click',event=>{
  clear();
  if(!eligible()||!event.isTrusted||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
  const link=event.target?.closest?.('a[href]');
  if(!link||!activeHeader.contains(link)||link.hasAttribute('download')||!['','_self'].includes(link.getAttribute('target')||''))return;
  const to=canonicalPath(link.href,location.origin);if(!to||to===here)return;
  try{sessionStorage.setItem(SANCI_ARRIVAL_KEY,JSON.stringify({from:here,to,at:Date.now()}))}catch{}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 document.addEventListener('focusin',event=>{if(activeHeader?.contains(event.target))cancel()});
 addEventListener('pagehide',cancel);addEventListener('pageshow',event=>{if(event.persisted){incoming=null;clear();cancel()}});
 reducedQuery?.addEventListener?.('change',()=>{if(reduced())cancel()});
 return {reset,settle({page,header,confirmedPolicy}={}){
  cancel();activeHeader=null;policy='static';
  const previous=incoming;incoming=null;
  if(!header?.isConnected||header.dataset.nativeSanciShellRegion!=='header'||page?.metadata?.viewTransition!=='nav-fade'||!['system','subtle'].includes(confirmedPolicy)||document.body.dataset.pageHydration!=='ready')return;
  activeHeader=header;policy=confirmedPolicy;
  if(!previous||!validRecord(previous,location.origin,here,Date.now())||reduced()||document.hidden||header.contains(document.activeElement)||typeof header.animate!=='function')return;
  try{
   const next=header.animate([{opacity:policy==='subtle'?.8:.6},{opacity:1}],{duration:180,easing:'ease-out'});
   next.id='sanci-authored-header-arrival';animation=next;
   next.finished.then(()=>{if(animation===next)animation=null},()=>{if(animation===next)animation=null});
  }catch{cancel()}
 }};
}
