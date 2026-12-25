import {classifyLiveObservation} from '../editor-v2/core/authored-live-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1';

const endpoint='/api/public/creator-live';
const reads=new Map();
const CHECK_WINDOW=30_000;

export function watchStatus(data,now=Date.now()){
 const read=classifyLiveObservation('live',data,now);
 if(!read||read.stale)return {state:'unknown',label:'Állapot nem friss'};
 return read.streamStatus==='live'?{state:'live',label:'Élő most'}:{state:'offline',label:'Most nincs nyilvános élő adás'};
}

export function enhanceSanciWatch(root){
 const doc=root.ownerDocument,win=doc.defaultView;
 const section=root.querySelector('[data-dd-role="platform-head"]');
 const widgets=section?.querySelectorAll('[data-creator-live-type="live"][data-creator-live-node]');
 if(!section||widgets?.length!==1||!win)return;
 const widget=widgets[0],node=widget.dataset.creatorLiveNode,device=widget.dataset.creatorLiveDevice;
 if(!node||!['mobile','tablet','desktop'].includes(device)||widget.querySelector('.creator-live-channel')?.textContent.trim()!=='@sanci9517')return;
 const nativeHost=widget.closest('[data-node-id]');
 if(!nativeHost||nativeHost.parentElement!==section)return;
 const badge=doc.createElement('span');
 badge.className='dd-watch-status';
 badge.setAttribute('role','status');
 const paint=(state,label)=>{badge.dataset.state=state;badge.textContent=label};
 paint('unknown','Állapot ellenőrzése…');
 widget.hidden=true;nativeHost.classList.add('dd-watch-status-host');nativeHost.append(badge);
 let disposed=false,expires=0,paintedAt=0,localCheck=0;
 const read=()=>{
  if(disposed||!badge.isConnected||doc.visibilityState==='hidden')return;
  const now=Date.now();
  if(localCheck&&now-localCheck<CHECK_WINDOW)return;
  localCheck=now;
  const key=node+'|'+device;
  let cached=reads.get(key);
  if(!cached||now-cached.started>=CHECK_WINDOW){
   const query=new URLSearchParams({slug:'twitch',node,device});
   const promise=win.fetch(endpoint+'?'+query,{cache:'no-store',credentials:'omit',
    headers:{'X-Creator-Live-Refresh':'1'},signal:AbortSignal.timeout(10_000)})
    .then(r=>r.ok?r.json():null).then(r=>r?.ok===true?r.data:null).catch(()=>null);
   if(reads.size>=12)reads.delete(reads.keys().next().value);
   cached={started:now,promise};reads.set(key,cached);
  }
  cached.promise.then(data=>{
   if(disposed||!badge.isConnected||now<paintedAt)return;
   paintedAt=now;win.clearTimeout(expires);
   if(!data){paint('unknown','Állapot nem elérhető');return}
   const status=watchStatus(data);
   paint(status.state,status.label);
   if(status.state!=='unknown'){
    const next=Date.parse(data.observedAt)+CHECK_WINDOW-Date.now()+10;
    expires=win.setTimeout(()=>paint('unknown','Állapot nem friss'),Math.max(1,next));
   }
  });
 };
 doc.addEventListener('visibilitychange',read);
 read();
 return ()=>{
  disposed=true;win.clearTimeout(expires);
  doc.removeEventListener('visibilitychange',read);
  badge.remove();widget.hidden=false;nativeHost.classList.remove('dd-watch-status-host');
 };
}

export function dressSanciWatchCards(root){
 const doc=root.ownerDocument;
 const section=root.querySelector('[data-dd-role="clips"]');
 const cards=section?.querySelectorAll('[data-dd-role="clip"][data-dd-open-card="1"]');
 if(!cards?.length)return;
 section.dataset.ddWatch='1';
 for(const [index,card] of [...cards].entries()){
  const copy=card.querySelector(':scope > [data-content-type="text"],:scope > .visual-text');
  const match=copy?.textContent.trim().match(/^(\d{1,2}:\d{2})\s*·\s*(.+)$/);
  if(!match)continue;
  const top=doc.createElement('span');top.className='dd-watch-tag';
  const label=doc.createElement('span');label.textContent='KLIP / '+String(index+1).padStart(2,'0');
  const duration=doc.createElement('span');duration.textContent=match[1];
  top.append(label,duration);card.prepend(top);
  copy.textContent=match[2];
  const play=doc.createElement('span');play.className='dd-watch-play';play.setAttribute('aria-hidden','true');
  card.prepend(play);
 }
}
