import {reserveMotionSlot} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {isRiveAsset,RIVE_ASSET_LIMITS} from './rive-asset.js?v=20261226-rive-v1&yts=L';
import {mediaPath} from './media-path.js?v=20261214-creator-media-v1';
import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
const ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const RIVE_RENDER_LIMIT=2;
const PLAYER_PATH='/assets/vendor/rive-canvas-lite-2.61.0/rive.js';
const PLAYER_INTEGRITY='sha256-QQjMpAmU3IJztgq+5RAAQG3yvkIFeQiCGYYtDj2ZY1Y=';
let playerPromise;
function loadPlayer(doc){
 if(!playerPromise)playerPromise=new Promise((resolve,reject)=>{
  const script=doc.createElement('script');script.src=PLAYER_PATH;script.integrity=PLAYER_INTEGRITY;script.crossOrigin='anonymous';script.async=true;
  const fail=()=>{script.remove();playerPromise=null;reject(new Error('Rive player unavailable'))};
  script.addEventListener('load',()=>{
   const player=doc.defaultView?.rive;
   if(typeof player?.Rive!=='function'||typeof player?.RuntimeLoader?.setWasmUrl!=='function'||typeof player.RuntimeLoader.setWasmFallbackUrl!=='function')return fail();
   player.RuntimeLoader.setWasmUrl('/assets/vendor/rive-canvas-lite-2.61.0/rive.wasm');
   player.RuntimeLoader.setWasmFallbackUrl('/assets/vendor/rive-canvas-lite-2.61.0/rive_fallback.wasm');
   player.RuntimeLoader.setWasmThreadsUrl(null);
   resolve(player);
  },{once:true});
  script.addEventListener('error',fail,{once:true});doc.head.append(script);
 });
 return playerPromise;
}
async function boundedRiveBytes(response){
 if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim()!=='application/octet-stream')throw new Error('Unsupported Rive media');
 const size=response.headers.get('content-length');if(size!==null&&Number(size)>RIVE_ASSET_LIMITS.bytes)throw new Error('Rive too large');
 if(!response.body)throw new Error('Rive unavailable');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>RIVE_ASSET_LIMITS.bytes)throw new Error('Rive too large');chunks.push(value)}}
 finally{void reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 if(!isRiveAsset(bytes))throw new Error('Invalid Rive file');return bytes;
}
export function mountRiveVectors(root,{editor=false,privateMedia=editor,scope='',device='desktop',onError}={}){
 if(!root?.isConnected)return ()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,reduce=win.matchMedia?.('(prefers-reduced-motion: reduce)'),entries=[];
 let disposed=false,observer=null;
 const runnable=entry=>!disposed&&root.isConnected&&entry.host.isConnected&&!doc.hidden&&!reduce?.matches&&!authorReducedMotion(root);
 const releaseEntry=entry=>{entry.release?.();entry.release=null};
 const stop=entry=>{try{entry.player?.pause()}catch{}entry.running=false;releaseEntry(entry);entry.button.textContent='Interakció indítása';if(entry.ready)entry.host.dataset.riveState='ready'};
 const syncControl=entry=>{const blocked=reduce?.matches===true||authorReducedMotion(root);entry.button.disabled=(blocked&&!entry.failed)||(entry.loading&&!entry.ready);if(blocked&&!entry.failed)entry.button.setAttribute('aria-description','A mozgás kikapcsolva marad.');else entry.button.removeAttribute('aria-description')};
 const play=entry=>{
  if(!entry.player||!entry.ready||!runnable(entry))return false;
  if(!editor&&!entry.release){const release=reserveMotionSlot(doc,device);if(!release){entry.status.textContent='Az animáció most nem indítható. Próbáld újra.';return false}entry.release=release}
  try{entry.status.textContent='';entry.player.play();entry.running=true;entry.host.dataset.riveState='playing';entry.button.textContent='Interakció szüneteltetése';return true}catch{stop(entry);return false}
 };
 const fail=(entry,attempt=entry.attempt)=>{if(attempt!==entry.attempt||entry.failed)return;stop(entry);if(disposed||!entry.host.isConnected)return;entry.failed=true;entry.ready=false;try{entry.player?.cleanup()}catch{}entry.player=null;entry.canvas.width=0;entry.canvas.height=0;entry.status.textContent='A Rive-állomány vagy az állapotgép nem érhető el. Próbáld újra.';entry.button.hidden=false;entry.button.textContent='Újrapróbálás';entry.button.setAttribute('aria-label','Rive animáció újrapróbálása');entry.host.dataset.riveState='unavailable';syncControl(entry);try{onError?.({type:'rive'})}catch{}};
 const load=async entry=>{
  if(disposed||entry.loading||entry.player||!entry.host.isConnected)return;const retrying=entry.failed;entry.loading=true;entry.failed=false;const attempt=++entry.attempt;entry.button.disabled=true;entry.host.dataset.riveState='loading';
  if(retrying)entry.status.textContent='Újrapróbálás folyamatban.';
  try{
   const url=mediaPath(entry.id,privateMedia),response=await win.fetch(url,{credentials:privateMedia?'same-origin':'omit',cache:'no-store',redirect:'error',signal:entry.abort.signal});
   const bytes=await boundedRiveBytes(response);if(disposed||!entry.host.isConnected)return;
   const vendor=await loadPlayer(doc);if(disposed||!entry.host.isConnected)return;
   const instance=new vendor.Rive({canvas:entry.canvas,buffer:bytes.buffer,stateMachine:entry.machine,autoplay:false,enableRiveAssetCDN:false,assetLoader:()=>false,shouldDisableRiveListeners:false,automaticallyHandleEvents:false,isTouchScrollEnabled:true,onLoad:()=>{
    if(disposed||!entry.host.isConnected||attempt!==entry.attempt)return;
    if(!Array.isArray(instance.stateMachineNames)||!instance.stateMachineNames.includes(entry.machine))return fail(entry,attempt);
    entry.ready=true;entry.failed=false;entry.button.textContent=entry.initialText;entry.button.setAttribute('aria-label',entry.initialAriaLabel);entry.host.dataset.riveState='ready';entry.status.textContent='';syncControl(entry);
   },onLoadError:()=>fail(entry,attempt)});
   if(attempt!==entry.attempt||entry.failed){try{instance.cleanup()}catch{}return}entry.player=instance;
  }catch{fail(entry,attempt)}finally{entry.loading=false;syncControl(entry)}
 };
 const hosts=[...root.querySelectorAll('[data-rive-asset-id]')];
 if(typeof win.IntersectionObserver==='function')observer=new win.IntersectionObserver(records=>{for(const r of records){const entry=entries.find(x=>x.host===r.target);if(!entry)continue;entry.visible=r.isIntersecting;if(entry.visible)void load(entry);else if(entry.running)stop(entry)}},{rootMargin:'0px'});
 for(const host of hosts.slice(0,RIVE_RENDER_LIMIT)){
  const id=host.dataset.riveAssetId,machine=host.dataset.riveMachine,canvas=host.querySelector('[data-rive-canvas]'),button=host.querySelector('[data-rive-play]'),status=host.querySelector('[data-rive-status]');
  if(!ASSET_ID.test(id||'')||typeof machine!=='string'||!machine.trim()||machine.length>120||/[\u0000-\u001f\u007f]/u.test(machine)||!canvas||!button||!status)continue;
  const entry={host,id,machine,canvas,button,status,initialText:button.textContent,initialAriaLabel:button.getAttribute('aria-label')||button.textContent,visible:false,loading:false,failed:false,attempt:0,ready:false,running:false,player:null,release:null,abort:new AbortController()};
  const click=event=>{event.preventDefault();event.stopPropagation();if(entry.failed){void load(entry);return}if(!runnable(entry))return;if(!entry.ready){void load(entry);return}if(entry.running)stop(entry);else play(entry)};
  entry.click=click;syncControl(entry);button.addEventListener('click',click);entries.push(entry);observer?.observe(host);
 }
 for(const host of hosts.slice(RIVE_RENDER_LIMIT)){const status=host.querySelector('[data-rive-status]'),button=host.querySelector('[data-rive-play]');if(status)status.textContent='A Rive-megjelenítési keret betelt.';if(button)button.hidden=true}
 const stopAll=()=>{for(const entry of entries)stop(entry)};
 const visibility=()=>{if(doc.hidden)stopAll()};
 const reduceChange=()=>{if(reduce.matches)stopAll();for(const entry of entries)syncControl(entry)};
 doc.addEventListener('visibilitychange',visibility);reduce?.addEventListener?.('change',reduceChange);
 const cleanup=()=>{if(disposed)return;disposed=true;observer?.disconnect();doc.removeEventListener('visibilitychange',visibility);reduce?.removeEventListener?.('change',reduceChange);win.removeEventListener('pagehide',cleanup);
  for(const entry of entries){entry.abort.abort();entry.button.removeEventListener('click',entry.click);stop(entry);try{entry.player?.cleanup()}catch{}entry.player=null;entry.canvas.width=0;entry.canvas.height=0}
 };
 win.addEventListener('pagehide',cleanup,{once:true});return cleanup;
}
