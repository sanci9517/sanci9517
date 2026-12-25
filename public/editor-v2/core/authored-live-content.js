// A public Twitch widget is an authored *binding*, never an embedded script,
// arbitrary provider URL or manually entered viewer count. It makes no
// requests in Canvas / safe preview. Legacy bindings require a click; an
// explicitly authored visitor mode reads the same scoped projection on arrival.
import {isAdaptiveTwitchCloseControl} from './creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import {domainBlockSource} from './domain-source.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
const kinds=Object.freeze({live:'Élő állapot',streamcount:'Élő nézőszám',followers:'Követők száma',subs:'Feliratkozók száma'});
const aggregate=type=>type==='followers'||type==='subs';
const counterLabel=type=>type==='followers'?'követő':'feliratkozó';
const actionLabel=(type,refresh=false)=>type==='live'?(refresh?'Élő állapot frissítése':'Élő állapot ellenőrzése'):type==='streamcount'?(refresh?'Nézőszám frissítése':'Nézőszám ellenőrzése'):(refresh?'Közzétett összesítés frissítése':'Közzétett összesítés lekérése');
const previewNotice=type=>aggregate(type)?'Csak az Adminban jóváhagyott, nem lejárt összesítés jelenhet meg, külön oldalpublikálás után.':'Közzétéve, látogatói kattintásra lekérhető.';
const supported=type=>typeof type==='string'&&Object.hasOwn(kinds,type);
const viewerMode=(type,p)=>(type==='live'||aggregate(type))&&p?.visitorMode===true;
// Strict local path/anchor only; no protocol-relative URL, query, escape or
// administration path. These are authored navigation links, not fetch URLs.
export function liveFallbackPath(value){
  if(typeof value!=='string'||value.length>240)return '';
  return /^(?:#[A-Za-z0-9_-]+|\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\/?(?:#[A-Za-z0-9_-]+)?)$/.test(value)&&!/^\/(?:admin|api|editor-v2)(?:\/|#|$)/i.test(value)?value:'';
}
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
    field('channelLogin','Csatlakoztatott Twitch-csatorna neve','text',{max:25,help:aggregate(type)?'Az ehhez a webhelyhez csatlakoztatott Twitch-csatorna neve. Az összesítést külön kell jóváhagyni és frissíteni a Twitch Adminban; lejárat vagy hozzáférés hiányában nincs számláló.':'A webhelyhez már csatlakoztatott Twitch-csatorna felhasználóneve, nem URL. A nyilvános adat a közzétett blokkban olvasható; az élő állapotnál választható automatikus látogatói nézet.'}),
    field('title','Blokk címe','text',{max:80}),
    field('showLink','Twitch-csatorna hivatkozásának megjelenítése','boolean'),
    ...(aggregate(type)?[field('visitorMode','Összesítés automatikus megjelenítése','boolean',{help:'A közzétett, jóváhagyott összesítést látogatói kattintás nélkül jeleníti meg. Nem indít Twitch API-hívást; lejárt vagy hiányzó adat nem látszik számként.'})]:[]),
    ...(type==='live'?[...detailFields.map(detail=>field(detail.setting,detail.settingLabel,'boolean',{help:'Csak éppen nyilvánosan listázott adás esetén, a Twitch válaszából.'})),
      field('visitorMode','Egyszerűsített látogatói nézet','boolean',{help:'Az élő állapot automatikusan, a webhelyhez tartozó nyilvános adatból frissül. Az előnézet és az Editor nem kér le Twitch-adatot.'}),
      field('hideOfflinePlayback','Offline állapotban a kapcsolódó lejátszó és chat elrejtése','boolean',{help:'Csak frissen igazolt offline állapotnál, ugyanabban a szakaszban és azonos Twitch-csatornához. A már megnyitott lejátszót nem szakítja meg.'}),
      field('offlineFallbackPath','Offline ajánló hivatkozása','text',{max:240,help:'Opcionális, helyi oldal vagy horgony, például #kiemelt-klip vagy /p/vod.'}),
      field('offlineFallbackLabel','Offline ajánló felirata','text',{max:80})]:[])
  ]]));
}
export function liveDefaults(type){
  return supported(type)?{channelLogin:'',title:kinds[type],showLink:true,...(type==='live'?{...Object.fromEntries(detailFields.map(detail=>[detail.setting,false])),visitorMode:false,hideOfflinePlayback:false,offlineFallbackPath:'',offlineFallbackLabel:'Korábbi adások és klipek'}:aggregate(type)?{visitorMode:false}:{})}:{};
}
export function liveIssue(type,p){
  if(!supported(type))return null;
  if(!liveChannelLogin(p?.channelLogin))return {field:'channelLogin',message:'Adj meg csatlakoztatott Twitch-csatornanevet (1–25 betű, szám vagy aláhúzás).'};
  if(!cleanTitle(p?.title))return {field:'title',message:'Adj meg legfeljebb 80 karakteres, érthető címet.'};
  if(typeof p?.showLink!=='boolean')return {field:'showLink',message:'Döntsd el, hogy látszódjon-e a csatorna hivatkozása.'};
  if(aggregate(type)&&Object.hasOwn(p,'visitorMode')&&typeof p.visitorMode!=='boolean')return {field:'visitorMode',message:'Válaszd ki az automatikus megjelenítést.'};
  // Missing legacy fields are disabled by default; only explicit true opts in.
  if(type==='live'){
    for(const setting of [...detailFields.map(detail=>detail.setting),'visitorMode','hideOfflinePlayback'])if(Object.hasOwn(p,setting)&&typeof p[setting]!=='boolean')return {field:setting,message:'Válaszd ki, megjelenjen-e ez az élő adat.'};
    if(Object.hasOwn(p,'offlineFallbackPath')&&p.offlineFallbackPath!==''&&!liveFallbackPath(p.offlineFallbackPath))return {field:'offlineFallbackPath',message:'Adj meg biztonságos belső útvonalat vagy horgonyt.'};
    if(Object.hasOwn(p,'offlineFallbackLabel')&&!cleanTitle(p.offlineFallbackLabel))return {field:'offlineFallbackLabel',message:'Adj meg legfeljebb 80 karakteres ajánlófeliratot.'};
  }
  return null;
}
export function liveHtml(node,p,{esc,editor=false,device='desktop'}={}){
  const type=node?.type;if(!supported(type))return null;
  const issue=liveIssue(type,p);
  if(issue||!validNodeId(node.id))return '<div class="creator-live-widget"><p>'+esc(editor?(issue?.message||'Érvénytelen elem-azonosító.'):'Az élő adat jelenleg nem érhető el.')+'</p></div>';
  const login=liveChannelLogin(p.channelLogin),title=cleanTitle(p.title);
  const action=actionLabel(type);
  const visitor=viewerMode(type,p),fallback=type==='live'&&visitor?liveFallbackPath(p.offlineFallbackPath):'',fallbackLabel=cleanTitle(p.offlineFallbackLabel)||'Korábbi adások és klipek';
  const initial=aggregate(type)?'A közzétett összesítés még nincs lekérve.':type==='live'?'Élő állapot még nem ellenőrizve.':'Élő nézőszám még nem ellenőrizve.';
  const details=type==='live'?detailFields.filter(detail=>p[detail.setting]===true):[];
  const detailMarkup=details.length?`<dl class="creator-live-details" data-creator-live-details${editor?'':' hidden'}>${details.map(detail=>`<div class="creator-live-detail" data-creator-live-detail="${detail.key}"${editor?'':' hidden'}><dt>${esc(detail.label)}</dt><dd>${editor?'Lekérdezés után':''}</dd></div>`).join('')}</dl>`:'';
  return `<div class="creator-live-widget" data-creator-live-type="${type}" data-creator-live-node="${esc(node.id)}" data-creator-live-device="${deviceNames.includes(device)?device:'desktop'}" data-creator-live-state="unknown"${visitor?` data-creator-live-visitor="1"${aggregate(type)?' data-creator-aggregate-visitor="1"':''} data-creator-live-login="${esc(login)}" data-creator-live-hide-offline="${p.hideOfflinePlayback===true}"`:''}>
    <div class="creator-live-heading"><span class="creator-live-dot" aria-hidden="true"></span><strong>${esc(title)}</strong><span class="creator-live-provider">Twitch</span></div>
    <p class="creator-live-channel">@${esc(login)}</p>
    <div class="creator-live-result" role="status" aria-live="polite" aria-atomic="true"><div data-creator-live-result>${esc(editor?previewNotice(type):visitor?(aggregate(type)?'Friss összesítés betöltése…':'Hamarosan kiderül, élőben vagyunk-e.'):initial)}</div>${detailMarkup}</div>
    <div class="creator-live-actions"><button type="button" class="creator-live-refresh" data-creator-live-refresh${editor?' disabled':visitor?' hidden':''}>${esc(action)}</button>${p.showLink?(editor?'<span class="creator-live-link">Twitch-csatorna</span>':`<a class="creator-live-link" href="https://www.twitch.tv/${esc(login)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Twitch-csatorna</a>`):''}${fallback?(editor?`<span class="creator-live-link">${esc(fallbackLabel)}</span>`:`<a data-creator-live-fallback hidden class="creator-live-link" href="${esc(fallback)}">${esc(fallbackLabel)}</a>`):''}</div>
    <small class="creator-live-notice"${visitor&&!editor?' hidden':''}>${editor?'A szerkesztő nem kér le élő adatot.':aggregate(type)?'A webhely által jóváhagyott időponti összesítés, nem valós idejű adat.':'Az adat a legutóbbi ellenőrzés időpontját tükrözi.'}</small>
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
function showResult(widget,result,type,data,visitor=false){
  showDetails(widget);
  const set=(state,message)=>{widget.dataset.creatorLiveState=state;result.textContent=message};
  const observation=classifyLiveObservation(type,data);
  if(!observation){if(visitor&&aggregate(type))result.removeAttribute('aria-label');set('unavailable',visitor?(aggregate(type)?'Az összesítés most nem érhető el.':'Most nézz körül a csatornán!'):aggregate(type)?'A jóváhagyott összesítés jelenleg nem érhető el.':'Az élő adat jelenleg nem érhető el. Próbáld később újra.');return null;}
  const {state,streamStatus,observedAt,stale,viewerCount}=observation;
  if(visitor){
    if(aggregate(type)){set(state,numberFormat.format(observation.aggregateCount)+' '+counterLabel(type));result.setAttribute('aria-label',numberFormat.format(observation.aggregateCount)+' '+counterLabel(type)+' · '+(stale?'Legutóbbi ellenőrzött adat':'Ellenőrzött összesítés'));return observation;}
    if(stale){set('stale','Most nézz körül a csatornán!');return observation;}
    if(streamStatus==='not_listed'){set(state,'Most nincs nyilvánosan látható élő adás. Találkozunk a következő streamen!');return observation;}
    set(state,'Most élőben!');showDetails(widget,data,observedAt);return observation;
  }
  const prefix=stale?'Korábbi adat: ':'';
  const suffix=` · ${stamp.format(new Date(observedAt))} (budapesti idő)`;
  if(aggregate(type))set(state,prefix+numberFormat.format(observation.aggregateCount)+' '+counterLabel(type)+' a közzétett összesítésben'+suffix);
  else if(streamStatus==='not_listed')set(state,prefix+'Nem látható nyilvános élő adás a lekérdezéskor.'+suffix);
  else if(type==='streamcount')set(state,prefix+numberFormat.format(viewerCount)+' néző a lekérdezéskor'+suffix);
  else {set(state,prefix+'Élő adás a lekérdezéskor'+suffix);showDetails(widget,data,observedAt);}
  return observation;
}

// Only an unambiguous authored sibling player/chat group for the same login.
// Never hide a group with unrelated content, a different channel, an actively
// focused control or an already consented iframe.
function offlinePlaybackTargets(widget){
  const node=widget.closest?.('[data-node-id]'),parent=node?.parentElement,login=liveChannelLogin(widget.dataset.creatorLiveLogin);
  if(!parent||!login||widget.dataset.creatorLiveHideOffline!=='true')return [];
  const siblings=[...parent.children].filter(child=>child!==node&&child.hasAttribute('data-node-id'));
  const all=[...parent.querySelectorAll('[data-creator-live-visitor][data-creator-live-type="live"][data-creator-live-login]')].filter(item=>item.dataset.creatorLiveLogin===login);
  if(all.length!==1)return [];
  const matchesLeaf=leaf=>{
    const candidates=[...leaf.querySelectorAll('[data-embed-provider],[data-twitch-chat-channel]')];
    return candidates.length===1&&candidates.every(item=>item.dataset.embedProvider==='twitch-live'&&liveChannelLogin(item.dataset.embedSource)===login||liveChannelLogin(item.dataset.twitchChatChannel)===login)&&leaf.querySelectorAll('[data-node-id]').length===0&&[...leaf.children].every(child=>child===candidates[0]||child.contains(candidates[0])&&child.children.length===1||isAdaptiveTwitchCloseControl(candidates[0],child));
  };
  return siblings.filter(sibling=>matchesLeaf(sibling)||([...(sibling.children||[])].length>0&&[...sibling.children].every(child=>child.hasAttribute('data-node-id')&&matchesLeaf(child))));
}
export function activateLiveContent(host,{slug='',scope='',preview=false,fetchImpl=globalThis.fetch}={}){
  const scoped=typeof scope==='string'&&/^\/creator\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scope)?scope:'';
  // A malformed nonempty creator scope must never fall back to the platform's
  // default-site live endpoint. Protected draft/preview is always inert.
  if(scope&&!scoped)preview=true;
  for(const widget of host.querySelectorAll('[data-creator-live-type][data-creator-live-node]')){
    const button=widget.querySelector('[data-creator-live-refresh]'),result=widget.querySelector('[data-creator-live-result]');
    if(!button||!result||initialised.has(widget))continue;
    const type=widget.dataset.creatorLiveType;
    if(preview){button.disabled=true;button.hidden=false;for(const link of Array.from(widget.querySelectorAll?.('a.creator-live-link')||[widget.querySelector('a.creator-live-link')]).filter(Boolean)){link.removeAttribute('href');link.removeAttribute('target')}result.textContent=previewNotice(type);widget.dataset.creatorLiveState='unknown';showDetails(widget,null,NaN,true);continue;}
    const node=widget.dataset.creatorLiveNode,device=widget.dataset.creatorLiveDevice;
    if(!supported(type)||!validNodeId(node)||!validSlug(slug)||!deviceNames.includes(device)){button.disabled=true;continue;}
    initialised.add(widget);
    const visitor=(type==='live'||aggregate(type))&&widget.dataset.creatorLiveVisitor==='1',fallback=widget.querySelector('[data-creator-live-fallback]'),hiddenTargets=new Set();
    if(visitor)button.hidden=true;
    const updateVisitor=observation=>{
      if(!visitor||type!=='live')return;
      const verifiedOffline=observation?.state==='not_listed'&&!observation.stale;
      if(fallback)fallback.hidden=observation?.state==='live'&&!observation.stale;
      for(const target of hiddenTargets){if(target.getAttribute('data-creator-live-offline-hidden')===node)target.removeAttribute('data-creator-live-offline-hidden');}
      hiddenTargets.clear();
      if(verifiedOffline)for(const target of offlinePlaybackTargets(widget)){
        if(target.querySelector('iframe')||target.contains(target.ownerDocument.activeElement)||target.hasAttribute('data-creator-live-offline-hidden'))continue;
        target.setAttribute('data-creator-live-offline-hidden',node);hiddenTargets.add(target);
      }
    };
    let pending=false,expiryTimer=null,refreshTimer=null;
    const clearExpiry=()=>{if(expiryTimer!==null){clearTimeout(expiryTimer);expiryTimer=null}};
    const paintObservation=data=>{
      clearExpiry();if(!widget.isConnected)return;
      const observation=showResult(widget,result,type,data,visitor);updateVisitor(observation);
      if(!observation)return;
      // Age existing observations locally even in an opted-in visitor mode.
      // Detached widgets are not mutated; manual and automatic reads share
      // the same bound, cached public projection.
      const transitionAt=observation.observedAt+(observation.stale?LIVE_MAX_AGE_MS:aggregate(type)?AGGREGATE_FRESH_MS:LIVE_FRESH_MS)+1;
      expiryTimer=setTimeout(()=>paintObservation(data),Math.max(1,transitionAt-Date.now()));
    };
    const refresh=async()=>{
      if(visitor&&refreshTimer!==null){clearTimeout(refreshTimer);refreshTimer=null;}
      if(pending||!widget.isConnected)return;
      pending=true;if(!visitor)clearExpiry();button.setAttribute('aria-disabled','true');widget.setAttribute('aria-busy','true');if(!visitor||widget.dataset.creatorLiveState==='unknown'){widget.dataset.creatorLiveState='loading';result.textContent=visitor?(aggregate(type)?'Friss összesítés betöltése…':'Felfedezésre vár a csatorna.'):aggregate(type)?'Jóváhagyott összesítés lekérése…':'Élő adat ellenőrzése…';showDetails(widget);}
      try{
        const query=new URLSearchParams({slug,node,device});
        const response=await fetchImpl((scoped?scoped+'/published-live':domainBlockSource(type).endpoint)+'?'+query,{cache:'no-store',credentials:'omit',redirect:'error',headers:{'X-Creator-Live-Refresh':'1'},signal:AbortSignal.timeout(12_000)});
        const payload=response.ok?await response.json():null;
        paintObservation(payload?.ok===true?payload.data:null);
      }catch{paintObservation(null)}
      finally{
        pending=false;button.removeAttribute('aria-disabled');widget.removeAttribute('aria-busy');button.textContent=actionLabel(type,true);
        // Keep the normal server cache/budget; only an opted-in, visible
        // published page checks periodically (no requests in background tabs).
        if(visitor&&widget.isConnected)scheduleRefresh();
      }
    };
    const scheduleRefresh=()=>{
      refreshTimer=setTimeout(()=>{
        refreshTimer=null;
        if(!widget.isConnected)return;
        if(widget.ownerDocument?.visibilityState==='hidden'){scheduleRefresh();return}
        void refresh();
      },aggregate(type)?60_000:30_000);
    };
    button.addEventListener('click',refresh);
    if(visitor){if(widget.ownerDocument?.visibilityState==='hidden')scheduleRefresh();else void refresh();}
  }
}
