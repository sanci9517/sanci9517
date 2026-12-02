// A public Twitch widget is an authored *binding*, never an embedded script,
// arbitrary provider URL or manually entered viewer count. It makes no
// requests in Canvas / safe preview, or until a public visitor asks to refresh.
const kinds=Object.freeze({live:'Élő állapot',streamcount:'Élő nézőszám'});
const supported=type=>typeof type==='string'&&Object.hasOwn(kinds,type);
export function liveChannelLogin(value){
  return typeof value==='string'&&/^[a-z0-9_]{1,25}$/i.test(value.trim())?value.trim().toLowerCase():'';
}
const cleanTitle=value=>typeof value==='string'&&value.trim()&&value.length<=80&&!/[\u0000-\u001f\u007f]/u.test(value)?value.trim():'';
const deviceNames=['desktop','tablet','mobile'];
const validNodeId=id=>typeof id==='string'&&id.length>0&&id.length<=180&&!/[\u0000-\u001f\u007f]/u.test(id);
const validSlug=slug=>typeof slug==='string'&&slug.length<=180&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
export function liveFields(field){
  return Object.fromEntries(Object.keys(kinds).map(type=>[type,[
    field('channelLogin','Csatlakoztatott Twitch-csatorna neve','text',{max:25,help:'A webhelyhez már csatlakoztatott Twitch-csatorna felhasználóneve, nem URL. A nyilvános adat csak a közzétett blokk látogatójának kattintására kérhető le.'}),
    field('title','Blokk címe','text',{max:80}),
    field('showLink','Twitch-csatorna hivatkozásának megjelenítése','boolean')
  ]]));
}
export function liveDefaults(type){
  return supported(type)?{channelLogin:'',title:kinds[type],showLink:true}:{};
}
export function liveIssue(type,p){
  if(!supported(type))return null;
  if(!liveChannelLogin(p?.channelLogin))return {field:'channelLogin',message:'Adj meg csatlakoztatott Twitch-csatornanevet (1–25 betű, szám vagy aláhúzás).'};
  if(!cleanTitle(p?.title))return {field:'title',message:'Adj meg legfeljebb 80 karakteres, érthető címet.'};
  if(typeof p?.showLink!=='boolean')return {field:'showLink',message:'Döntsd el, hogy látszódjon-e a csatorna hivatkozása.'};
  return null;
}
export function liveHtml(node,p,{esc,editor=false,device='desktop'}={}){
  const type=node?.type;if(!supported(type))return null;
  const issue=liveIssue(type,p);
  if(issue||!validNodeId(node.id))return '<div class="creator-live-widget"><p>'+esc(editor?(issue?.message||'Érvénytelen elem-azonosító.'):'Az élő adat jelenleg nem érhető el.')+'</p></div>';
  const login=liveChannelLogin(p.channelLogin),title=cleanTitle(p.title);
  const action=type==='live'?'Élő állapot ellenőrzése':'Nézőszám ellenőrzése';
  const initial=type==='live'?'Élő állapot még nem ellenőrizve.':'Élő nézőszám még nem ellenőrizve.';
  return `<div class="creator-live-widget" data-creator-live-type="${type}" data-creator-live-node="${esc(node.id)}" data-creator-live-device="${deviceNames.includes(device)?device:'desktop'}" data-creator-live-state="unknown">
    <div class="creator-live-heading"><span class="creator-live-dot" aria-hidden="true"></span><strong>${esc(title)}</strong><span class="creator-live-provider">Twitch</span></div>
    <p class="creator-live-channel">@${esc(login)}</p>
    <div class="creator-live-result" data-creator-live-result role="status" aria-live="polite" aria-atomic="true">${esc(editor?'Közzétéve, látogatói kattintásra lekérhető.':initial)}</div>
    <div class="creator-live-actions"><button type="button" class="creator-live-refresh" data-creator-live-refresh${editor?' disabled':''}>${esc(action)}</button>${p.showLink?(editor?'<span class="creator-live-link">Twitch-csatorna</span>':`<a class="creator-live-link" href="https://www.twitch.tv/${esc(login)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Twitch-csatorna</a>`):''}</div>
    <small class="creator-live-notice">${editor?'A szerkesztő nem kér le élő adatot.':'Az adat a legutóbbi ellenőrzés időpontját tükrözi.'}</small>
  </div>`;
}

const initialised=new WeakSet();
const stamp=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Budapest'});
const numberFormat=new Intl.NumberFormat('hu-HU');
function showResult(widget,result,type,data){
  const set=(state,message)=>{widget.dataset.creatorLiveState=state;result.textContent=message};
  if(!data||!['fresh','stale'].includes(data.state)||!['live','not_listed'].includes(data.streamStatus)||typeof data.observedAt!=='string'){
    set('unavailable','Az élő adat jelenleg nem érhető el. Próbáld később újra.');return;
  }
  const date=new Date(data.observedAt);
  if(!Number.isFinite(date.getTime())||date.getTime()>Date.now()+60_000||Date.now()-date.getTime()>6*60_000){set('unavailable','Az élő adat jelenleg nem érhető el.');return;}
  const stale=data.state==='stale'||Date.now()-date.getTime()>30_000;
  const prefix=stale?'Korábbi adat: ':'';
  const suffix=` · ${stamp.format(date)} (budapesti idő)`;
  if(data.streamStatus==='not_listed'){
    set(stale?'stale':'not_listed',prefix+'Nem látható nyilvános élő adás a lekérdezéskor.'+suffix);return;
  }
  if(type==='streamcount'){
    if(!Number.isSafeInteger(data.viewerCount)||data.viewerCount<0){set('unavailable','A nézőszám jelenleg nem érhető el.');return;}
    set(stale?'stale':'live',prefix+numberFormat.format(data.viewerCount)+' néző a lekérdezéskor'+suffix);
  }else set(stale?'stale':'live',prefix+'Élő adás a lekérdezéskor'+suffix);
}

export function activateLiveContent(host,{slug='',preview=false,fetchImpl=globalThis.fetch}={}){
  for(const widget of host.querySelectorAll('[data-creator-live-type][data-creator-live-node]')){
    const button=widget.querySelector('[data-creator-live-refresh]'),result=widget.querySelector('[data-creator-live-result]');
    if(!button||!result||initialised.has(widget))continue;
    if(preview){button.disabled=true;const link=widget.querySelector('a.creator-live-link');if(link){link.removeAttribute('href');link.removeAttribute('target')}result.textContent='Közzétéve, látogatói kattintásra lekérhető.';widget.dataset.creatorLiveState='unknown';continue;}
    const type=widget.dataset.creatorLiveType,node=widget.dataset.creatorLiveNode,device=widget.dataset.creatorLiveDevice;
    if(!supported(type)||!validNodeId(node)||!validSlug(slug)||!deviceNames.includes(device)){button.disabled=true;continue;}
    initialised.add(widget);
    let pending=false;
    button.addEventListener('click',async()=>{
      if(pending||!widget.isConnected)return;
      pending=true;button.setAttribute('aria-disabled','true');widget.setAttribute('aria-busy','true');widget.dataset.creatorLiveState='loading';result.textContent='Élő adat ellenőrzése…';
      try{
        const query=new URLSearchParams({slug,node,device});
        const response=await fetchImpl('/api/public/creator-live?'+query,{cache:'no-store',credentials:'omit',headers:{'X-Creator-Live-Refresh':'1'},signal:AbortSignal.timeout(12_000)});
        const payload=response.ok?await response.json():null;
        if(widget.isConnected)showResult(widget,result,type,payload?.ok?payload.data:null);
      }catch{if(widget.isConnected)showResult(widget,result,type,null)}
      finally{pending=false;button.removeAttribute('aria-disabled');widget.removeAttribute('aria-busy');button.textContent=type==='live'?'Élő állapot frissítése':'Nézőszám frissítése';}
    });
  }
}
