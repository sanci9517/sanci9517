// A public Twitch widget is an authored *binding*, never an embedded script,
// arbitrary provider URL or manually entered viewer count. It makes no
// requests in Canvas / safe preview, or until a public visitor asks to refresh.
import {domainBlockSource} from './domain-source.js?v=20261222-res013-font-registry-v1&schedule=day-layout-v1';
const kinds=Object.freeze({live:'Élő állapot',streamcount:'Élő nézőszám',followers:'Követők száma',subs:'Feliratkozók száma'});
const aggregate=type=>type==='followers'||type==='subs';
const counterLabel=type=>type==='followers'?'követő':'feliratkozó';
const actionLabel=(type,refresh=false)=>type==='live'?(refresh?'Élő állapot frissítése':'Élő állapot ellenőrzése'):type==='streamcount'?(refresh?'Nézőszám frissítése':'Nézőszám ellenőrzése'):(refresh?'Közzétett összesítés frissítése':'Közzétett összesítés lekérése');
const previewNotice=type=>aggregate(type)?'Csak az Adminban jóváhagyott, nem lejárt összesítés jelenhet meg, külön oldalpublikálás után.':'Közzétéve, látogatói kattintásra lekérhető.';
const supported=type=>typeof type==='string'&&Object.hasOwn(kinds,type);
export function liveChannelLogin(value){
  return typeof value==='string'&&/^[a-z0-9_]{1,25}$/i.test(value.trim())?value.trim().toLowerCase():'';
}
const cleanTitle=value=>typeof value==='string'&&value.trim()&&value.length<=80&&!/[\u0000-\u001f\u007f]/u.test(value)?value.trim():'';
// Helix values are data, not authored HTML. Reject an oversized or malformed
// value instead of inventing or truncating an actual stream title/category.
// Permit multilingual text and emoji, but not control or bidi-override chars.
const providerTextLimits=Object.freeze({streamTitle:280,streamCategory:200});
export function safeLiveDetailText(value,key){
  return typeof key==='string'&&Object.hasOwn(providerTextLimits,key)&&typeof value==='string'&&value.length<=providerTextLimits[key]&&value.trim()&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)?value.trim():'';
}
export function safeLiveStartedAt(value,observedAt){
  if(typeof value!=='string'||value.length>35||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(value)||!Number.isFinite(observedAt))return '';
  const timestamp=Date.parse(value);
  if(!Number.isFinite(timestamp)||timestamp>observedAt)return '';
  const iso=new Date(timestamp).toISOString();
  return iso.slice(0,19)===value.slice(0,19)?iso:'';
}
const detailFields=Object.freeze([
  {setting:'showStreamTitle',key:'streamTitle',label:'Adás címe',settingLabel:'Az aktuális adás címének megjelenítése'},
  {setting:'showCategory',key:'streamCategory',label:'Kategória',settingLabel:'A Twitch-kategória megjelenítése'},
  {setting:'showStartTime',key:'streamStartedAt',label:'Adás kezdete',settingLabel:'Az adás kezdési idejének megjelenítése'}
]);
const deviceNames=['desktop','tablet','mobile'];
const validNodeId=id=>typeof id==='string'&&id.length>0&&id.length<=180&&!/[\u0000-\u001f\u007f]/u.test(id);
const validSlug=slug=>typeof slug==='string'&&slug.length<=180&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
export function liveFields(field){
  return Object.fromEntries(Object.keys(kinds).map(type=>[type,[
    field('channelLogin','Csatlakoztatott Twitch-csatorna neve','text',{max:25,help:aggregate(type)?'Az ehhez a webhelyhez csatlakoztatott Twitch-csatorna neve. Az összesítést külön kell jóváhagyni és frissíteni a Twitch Adminban; lejárat vagy hozzáférés hiányában nincs számláló.':'A webhelyhez már csatlakoztatott Twitch-csatorna felhasználóneve, nem URL. A nyilvános adat csak a közzétett blokk látogatójának kattintására kérhető le.'}),
    field('title','Blokk címe','text',{max:80}),
    field('showLink','Twitch-csatorna hivatkozásának megjelenítése','boolean'),
    ...(type==='live'?detailFields.map(detail=>field(detail.setting,detail.settingLabel,'boolean',{help:'Csak éppen nyilvánosan listázott adás esetén, a Twitch válaszából; a látogató kattintása után.'})):[])
  ]]));
}
export function liveDefaults(type){
  return supported(type)?{channelLogin:'',title:kinds[type],showLink:true,...(type==='live'?Object.fromEntries(detailFields.map(detail=>[detail.setting,false])):{})}:{};
}
export function liveIssue(type,p){
  if(!supported(type))return null;
  if(!liveChannelLogin(p?.channelLogin))return {field:'channelLogin',message:'Adj meg csatlakoztatott Twitch-csatornanevet (1–25 betű, szám vagy aláhúzás).'};
  if(!cleanTitle(p?.title))return {field:'title',message:'Adj meg legfeljebb 80 karakteres, érthető címet.'};
  if(typeof p?.showLink!=='boolean')return {field:'showLink',message:'Döntsd el, hogy látszódjon-e a csatorna hivatkozása.'};
  // Missing legacy fields are disabled by default; only explicit true opts in.
  if(type==='live')for(const detail of detailFields)if(Object.hasOwn(p,detail.setting)&&typeof p[detail.setting]!=='boolean')return {field:detail.setting,message:'Válaszd ki, megjelenjen-e ez az élő adat.'};
  return null;
}
export function liveHtml(node,p,{esc,editor=false,device='desktop'}={}){
  const type=node?.type;if(!supported(type))return null;
  const issue=liveIssue(type,p);
  if(issue||!validNodeId(node.id))return '<div class="creator-live-widget"><p>'+esc(editor?(issue?.message||'Érvénytelen elem-azonosító.'):'Az élő adat jelenleg nem érhető el.')+'</p></div>';
  const login=liveChannelLogin(p.channelLogin),title=cleanTitle(p.title);
  const action=actionLabel(type);
  const initial=aggregate(type)?'A közzétett összesítés még nincs lekérve.':type==='live'?'Élő állapot még nem ellenőrizve.':'Élő nézőszám még nem ellenőrizve.';
  const details=type==='live'?detailFields.filter(detail=>p[detail.setting]===true):[];
  const detailMarkup=details.length?`<dl class="creator-live-details" data-creator-live-details${editor?'':' hidden'}>${details.map(detail=>`<div class="creator-live-detail" data-creator-live-detail="${detail.key}"${editor?'':' hidden'}><dt>${esc(detail.label)}</dt><dd>${editor?'Lekérdezés után':''}</dd></div>`).join('')}</dl>`:'';
  return `<div class="creator-live-widget" data-creator-live-type="${type}" data-creator-live-node="${esc(node.id)}" data-creator-live-device="${deviceNames.includes(device)?device:'desktop'}" data-creator-live-state="unknown">
    <div class="creator-live-heading"><span class="creator-live-dot" aria-hidden="true"></span><strong>${esc(title)}</strong><span class="creator-live-provider">Twitch</span></div>
    <p class="creator-live-channel">@${esc(login)}</p>
    <div class="creator-live-result" role="status" aria-live="polite" aria-atomic="true"><div data-creator-live-result>${esc(editor?previewNotice(type):initial)}</div>${detailMarkup}</div>
    <div class="creator-live-actions"><button type="button" class="creator-live-refresh" data-creator-live-refresh${editor?' disabled':''}>${esc(action)}</button>${p.showLink?(editor?'<span class="creator-live-link">Twitch-csatorna</span>':`<a class="creator-live-link" href="https://www.twitch.tv/${esc(login)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Twitch-csatorna</a>`):''}</div>
    <small class="creator-live-notice">${editor?'A szerkesztő nem kér le élő adatot.':aggregate(type)?'A webhely által jóváhagyott időponti összesítés, nem valós idejű adat.':'Az adat a legutóbbi ellenőrzés időpontját tükrözi.'}</small>
  </div>`;
}

const initialised=new WeakSet();
const stamp=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Budapest'});
const numberFormat=new Intl.NumberFormat('hu-HU');
// Never inject provider markup or URLs into the page. Only the rows actually
// configured in this public widget exist; unknown/empty values stay hidden.
function showDetails(widget,data=null,observedAt=NaN,preview=false){
  const container=widget.querySelector('[data-creator-live-details]');if(!container)return;
  let visible=false;
  for(const row of container.querySelectorAll('[data-creator-live-detail]')){
    const key=row.dataset.creatorLiveDetail,field=row.querySelector('dd');if(!field)continue;
    let value='';
    if(preview)value='Lekérdezés után';
    else if(key==='streamStartedAt'){
      const start=safeLiveStartedAt(data?.[key],observedAt);if(start)value=stamp.format(new Date(start))+' (budapesti idő)';
    }else value=safeLiveDetailText(data?.[key],key);
    field.textContent=value;row.hidden=!value;visible ||=Boolean(value);
  }
  container.hidden=!visible;
}
const LIVE_FRESH_MS=30_000;
const AGGREGATE_FRESH_MS=60_000;
const LIVE_MAX_AGE_MS=5*60_000; // same maximum cache age as owner read projection
const LIVE_CLOCK_SKEW_MS=60_000;
/** Classify a canonical public DTO without guessing an online status, count
 * or timestamp. This is also used when an already visible observation ages. */
export function classifyLiveObservation(type,data,now=Date.now()){
  if(!supported(type)||!data||typeof data!=='object'||Array.isArray(data)||!['fresh','stale'].includes(data.state)||!Number.isFinite(now))return null;
  const timestamp=safeLiveStartedAt(data.observedAt,now+LIVE_CLOCK_SKEW_MS);
  if(!timestamp)return null;
  const observedAt=Date.parse(timestamp),age=now-observedAt;
  if(age>LIVE_MAX_AGE_MS)return null;
  if(aggregate(type)){
    if(!Number.isSafeInteger(data.aggregateCount)||data.aggregateCount<0)return null;
    const stale=data.state==='stale'||age>=AGGREGATE_FRESH_MS;
    return {state:stale?'stale':'fresh',observedAt,stale,aggregateCount:data.aggregateCount};
  }
  if(!['live','not_listed'].includes(data.streamStatus))return null;
  if(data.streamStatus==='live'&&type==='streamcount'&&(!Number.isSafeInteger(data.viewerCount)||data.viewerCount<0))return null;
  const stale=data.state==='stale'||age>=LIVE_FRESH_MS;
  return {state:stale?'stale':data.streamStatus,streamStatus:data.streamStatus,observedAt,stale,viewerCount:type==='streamcount'&&data.streamStatus==='live'?data.viewerCount:null};
}
function showResult(widget,result,type,data){
  showDetails(widget);
  const set=(state,message)=>{widget.dataset.creatorLiveState=state;result.textContent=message};
  const observation=classifyLiveObservation(type,data);
  if(!observation){set('unavailable',aggregate(type)?'A jóváhagyott összesítés jelenleg nem érhető el.':'Az élő adat jelenleg nem érhető el. Próbáld később újra.');return null;}
  const {state,streamStatus,observedAt,stale,viewerCount}=observation;
  const prefix=stale?'Korábbi adat: ':'';
  const suffix=` · ${stamp.format(new Date(observedAt))} (budapesti idő)`;
  if(aggregate(type))set(state,prefix+numberFormat.format(observation.aggregateCount)+' '+counterLabel(type)+' a közzétett összesítésben'+suffix);
  else if(streamStatus==='not_listed')set(state,prefix+'Nem látható nyilvános élő adás a lekérdezéskor.'+suffix);
  else if(type==='streamcount')set(state,prefix+numberFormat.format(viewerCount)+' néző a lekérdezéskor'+suffix);
  else {set(state,prefix+'Élő adás a lekérdezéskor'+suffix);showDetails(widget,data,observedAt);}
  return observation;
}

export function activateLiveContent(host,{slug='',preview=false,fetchImpl=globalThis.fetch}={}){
  for(const widget of host.querySelectorAll('[data-creator-live-type][data-creator-live-node]')){
    const button=widget.querySelector('[data-creator-live-refresh]'),result=widget.querySelector('[data-creator-live-result]');
    if(!button||!result||initialised.has(widget))continue;
    const type=widget.dataset.creatorLiveType;
    if(preview){button.disabled=true;const link=widget.querySelector('a.creator-live-link');if(link){link.removeAttribute('href');link.removeAttribute('target')}result.textContent=previewNotice(type);widget.dataset.creatorLiveState='unknown';showDetails(widget,null,NaN,true);continue;}
    const node=widget.dataset.creatorLiveNode,device=widget.dataset.creatorLiveDevice;
    if(!supported(type)||!validNodeId(node)||!validSlug(slug)||!deviceNames.includes(device)){button.disabled=true;continue;}
    initialised.add(widget);
    let pending=false,expiryTimer=null;
    const clearExpiry=()=>{if(expiryTimer!==null){clearTimeout(expiryTimer);expiryTimer=null}};
    const paintObservation=data=>{
      clearExpiry();if(!widget.isConnected)return;
      const observation=showResult(widget,result,type,data);
      if(!observation)return;
      // Age an existing display locally; never poll or call Twitch/the Worker
      // on a timer. Detached widgets are not mutated. A later manual refresh
      // replaces this observation and cancels its scheduled state change.
      const transitionAt=observation.observedAt+(observation.stale?LIVE_MAX_AGE_MS:aggregate(type)?AGGREGATE_FRESH_MS:LIVE_FRESH_MS)+1;
      expiryTimer=setTimeout(()=>paintObservation(data),Math.max(1,transitionAt-Date.now()));
    };
    button.addEventListener('click',async()=>{
      if(pending||!widget.isConnected)return;
      pending=true;clearExpiry();button.setAttribute('aria-disabled','true');widget.setAttribute('aria-busy','true');widget.dataset.creatorLiveState='loading';result.textContent=aggregate(type)?'Jóváhagyott összesítés lekérése…':'Élő adat ellenőrzése…';showDetails(widget);
      try{
        const query=new URLSearchParams({slug,node,device});
        const response=await fetchImpl(domainBlockSource(type).endpoint+'?'+query,{cache:'no-store',credentials:'omit',headers:{'X-Creator-Live-Refresh':'1'},signal:AbortSignal.timeout(12_000)});
        const payload=response.ok?await response.json():null;
        paintObservation(payload?.ok===true?payload.data:null);
      }catch{paintObservation(null)}
      finally{pending=false;button.removeAttribute('aria-disabled');widget.removeAttribute('aria-busy');button.textContent=actionLabel(type,true);}
    });
  }
}
