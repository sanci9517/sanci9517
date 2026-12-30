import {reserveMotionSlot} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {parseLottieVector,LOTTIE_VECTOR_LIMITS} from './lottie-vector.js?v=20261225-vector-v1';
import {mediaPath} from './media-path.js?v=20261214-creator-media-v1';
import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
const ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const LOTTIE_RENDER_LIMIT=4;
const PLAYER_PATH='/assets/vendor/lottie-light-5.13.0/lottie.min.js';
const PLAYER_INTEGRITY='sha256-lYhDK+wwyO+CALrEpn2KqtiBBHvCpsn6Yk2Q7JZAJBA=';
let playerPromise;
const playbackByRoot=new WeakMap();
function loadPlayer(doc){
 if(!playerPromise)playerPromise=new Promise((resolve,reject)=>{
  const script=doc.createElement('script');script.src=PLAYER_PATH;script.integrity=PLAYER_INTEGRITY;script.crossOrigin='anonymous';script.async=true;
  const fail=()=>{script.remove();playerPromise=null;reject(new Error('Lottie player unavailable'))};
  script.addEventListener('load',()=>{const player=doc.defaultView?.lottie;if(player?.version!=='5.13.0'||typeof player.loadAnimation!=='function'||typeof player.useWebWorker!=='function')return fail();player.useWebWorker(false);resolve(player)},{once:true});
  script.addEventListener('error',fail,{once:true});doc.head.append(script);
 });
 return playerPromise;
}
async function boundedData(response){
 if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw new Error('Unsupported media');
 const size=response.headers.get('content-length');if(size!==null&&Number(size)>LOTTIE_VECTOR_LIMITS.bytes)throw new Error('Media too large');
 if(!response.body)throw new Error('Media unavailable');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>LOTTIE_VECTOR_LIMITS.bytes)throw new Error('Media too large');chunks.push(value)}}
 finally{void reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 return parseLottieVector(bytes);
}
export function mountLottieVectors(root,{editor=false,privateMedia=editor,scope="",device="desktop",onError}={}){
 if(!root?.isConnected)return ()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,reduce=win.matchMedia?.('(prefers-reduced-motion: reduce)'),entries=[];
 let disposed=false,observer=null;
 let remembered=playbackByRoot.get(root);if(!remembered||remembered.scope!==scope){remembered={scope,keys:new Set()};playbackByRoot.set(root,remembered)}
 const markPlayed=entry=>{entry.played=true;if(!editor&&entry.key&&remembered.keys.size<64)remembered.keys.add(entry.key)};
 const runnable=entry=>!disposed&&root.isConnected&&entry.host.isConnected&&!doc.hidden&&!reduce?.matches&&!authorReducedMotion(root);
 const releaseEntry=entry=>{entry.release?.();entry.release=null};
 const stop=entry=>{try{entry.player?.goToAndStop(0,true)}catch{}entry.running=false;releaseEntry(entry)};
 const syncControl=entry=>{const blocked=reduce?.matches===true||authorReducedMotion(root);entry.button.disabled=(blocked&&!entry.failed)||(entry.loading&&!entry.ready);if(blocked&&!entry.failed)entry.button.setAttribute('aria-description','A mozgás kikapcsolva marad.');else entry.button.removeAttribute('aria-description')};
 const play=entry=>{
  if(!entry.player||!entry.ready||!runnable(entry))return false;
  if(!editor&&!entry.release){const release=reserveMotionSlot(doc,device);if(!release){entry.status.textContent='Az animáció most nem indítható. Próbáld újra.';return false}entry.release=release}
  try{entry.status.textContent='';entry.player.setSpeed(siteMotionFactor(root));entry.running=true;entry.player.goToAndPlay(0,true);return true}catch{stop(entry);return false}
 };
 const fail=(entry,attempt=entry.attempt)=>{if(attempt!==entry.attempt||entry.failed)return;stop(entry);if(disposed||!entry.host.isConnected)return;entry.failed=true;entry.ready=false;try{entry.player?.destroy()}catch{}entry.player=null;entry.container.replaceChildren();entry.status.textContent='Az animáció nem érhető el. Próbáld újra.';entry.button.hidden=false;entry.button.textContent='Újrapróbálás';entry.button.setAttribute('aria-label','Lottie animáció újrapróbálása');entry.host.dataset.lottieState='unavailable';syncControl(entry);try{onError?.({type:'lottie'})}catch{}};
 const load=async entry=>{
  if(disposed||entry.loading||entry.player||!entry.host.isConnected)return;const retrying=entry.failed;entry.loading=true;entry.failed=false;const attempt=++entry.attempt;entry.button.disabled=true;
  if(retrying)entry.status.textContent='Újrapróbálás folyamatban.';
  entry.host.dataset.lottieState='loading';
  try{
   const url=mediaPath(entry.id,privateMedia);
   const response=await win.fetch(url,{credentials:privateMedia?'same-origin':'omit',cache:'no-store',redirect:'error',signal:entry.abort.signal});
   const data=await boundedData(response);
   if(disposed||!entry.host.isConnected)return;
   const vendor=await loadPlayer(doc);if(disposed||!entry.host.isConnected)return;
   const instance=vendor.loadAnimation({container:entry.container,renderer:'svg',loop:false,autoplay:false,animationData:data,rendererSettings:{preserveAspectRatio:'xMidYMid meet'}});
   entry.player=instance;
   const ready=()=>{
    if(disposed||!entry.host.isConnected||entry.ready||attempt!==entry.attempt)return;entry.ready=true;entry.failed=false;entry.button.textContent=entry.initialText;entry.button.setAttribute('aria-label',entry.initialAriaLabel);
    for(const svg of entry.container.querySelectorAll('svg')){svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false')}
    instance.goToAndStop(0,true);entry.host.dataset.lottieState='ready';entry.status.textContent='';syncControl(entry);
    if(entry.pendingPlay||(!editor&&entry.autoplay&&entry.visible&&!entry.played)){entry.pendingPlay=false;if(play(entry))markPlayed(entry)}
   };
   instance.addEventListener('DOMLoaded',ready);
   instance.addEventListener('data_failed',()=>fail(entry,attempt));
   instance.addEventListener('error',()=>fail(entry,attempt));
   instance.addEventListener('complete',()=>{entry.running=false;releaseEntry(entry)});
   if(instance.isLoaded)ready();
  }catch{fail(entry,attempt)}finally{entry.loading=false;syncControl(entry)}
 };
 const hosts=[...root.querySelectorAll('[data-lottie-asset-id]')];
 if(typeof win.IntersectionObserver==='function')observer=new win.IntersectionObserver(records=>{for(const r of records){const entry=entries.find(x=>x.host===r.target);if(!entry)continue;entry.visible=r.isIntersecting;if(entry.visible){if(entry.ready&&!editor&&entry.autoplay&&!entry.played&&play(entry))markPlayed(entry);else void load(entry)}else if(entry.running)stop(entry)}},{rootMargin:'0px'});
 for(const host of hosts.slice(0,LOTTIE_RENDER_LIMIT)){
  const id=host.dataset.lottieAssetId,container=host.querySelector('[data-lottie-frame]'),button=host.querySelector('[data-lottie-play]'),status=host.querySelector('[data-lottie-status]');
  if(!ASSET_ID.test(id||'')||!container||!button||!status)continue;
  const nodeId=host.closest('[data-node-id]')?.dataset.nodeId;const key=nodeId?nodeId+':'+id:'';
  const entry={host,id,key,container,button,status,initialText:button.textContent,initialAriaLabel:button.getAttribute('aria-label')||button.textContent,autoplay:host.dataset.lottieMode==='inView',visible:false,loading:false,failed:false,attempt:0,played:!editor&&Boolean(key&&remembered.keys.has(key)),pendingPlay:false,running:false,ready:false,player:null,release:null,abort:new AbortController()};
  const click=event=>{event.preventDefault();event.stopPropagation();if(entry.failed){void load(entry);return}if(!runnable(entry))return;entry.pendingPlay=true;if(entry.ready){entry.pendingPlay=false;if(play(entry))markPlayed(entry)}else void load(entry)};
  entry.click=click;syncControl(entry);button.addEventListener('click',click);entries.push(entry);observer?.observe(host);
 }
 for(const host of hosts.slice(LOTTIE_RENDER_LIMIT)){const status=host.querySelector('[data-lottie-status]'),button=host.querySelector('[data-lottie-play]');if(status)status.textContent='Az animációs megjelenítési keret betelt.';if(button)button.hidden=true}
 const stopAll=()=>{for(const entry of entries){entry.pendingPlay=false;stop(entry)}};
 const visibility=()=>{if(doc.hidden)stopAll()};
 const reduceChange=()=>{if(reduce.matches)stopAll();for(const entry of entries)syncControl(entry)};
 doc.addEventListener('visibilitychange',visibility);reduce?.addEventListener?.('change',reduceChange);
 const cleanup=()=>{if(disposed)return;disposed=true;observer?.disconnect();doc.removeEventListener('visibilitychange',visibility);reduce?.removeEventListener?.('change',reduceChange);win.removeEventListener('pagehide',cleanup);
  for(const entry of entries){entry.abort.abort();entry.button.removeEventListener('click',entry.click);stop(entry);try{entry.player?.destroy()}catch{}entry.container.replaceChildren()}
 };
 win.addEventListener('pagehide',cleanup,{once:true});return cleanup;
}
