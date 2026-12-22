/* Native, bounded reader of the existing SANCI public Twitch projections.
 * It does not accept a broadcaster, endpoint, cursor, token or provider HTML.
 * Current Worker routes own the default-site/published-channel boundary.
 * Only the published renderer activates this module; both Canvas and draft
 * preview are deliberately network-inert.
 */
const TYPES='twitchfeed';
const kinds=Object.freeze({
 clips:Object.freeze({label:'Friss Twitch-klipek',endpoint:'/api/public/twitch-clips',header:'X-Sanci-Clip-Feed',key:'clips',limit:3,archive:'https://www.twitch.tv/sanci9517/clips',action:'Klipek frissítése',archiveLabel:'Összes klip a Twitchen'}),
 videos:Object.freeze({label:'Korábbi Twitch-adások',endpoint:'/api/public/twitch-videos',header:'X-Sanci-Video-Feed',key:'videos',limit:6,archive:'https://www.twitch.tv/sanci9517/videos',action:'Adások betöltése',archiveLabel:'Összes adás a Twitchen'})
});
const kindFor=kind=>typeof kind==='string'&&Object.hasOwn(kinds,kind)?kinds[kind]:null;
const fields=['showThumbnail','showDate','showDuration','showViews'];
const limits=Object.freeze(Object.fromEntries(Array.from({length:6},(_,i)=>[String(i+1),String(i+1)])));
const safeText=(value,max)=>typeof value==='string'&&value.length<=max&&Boolean(value.trim())&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)?value.trim():'';
const escDefault=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const issue=(field,message)=>({field,message});
export function twitchFeedFields(field){
 return {twitchfeed:[
  field('feedKind','Twitch tartalom típusa','select',{options:{clips:'Friss klipek',videos:'Korábbi adások (VOD)'},help:'A SANCI webhely meglévő, publikált Twitch-adatforrása. Nem választható tetszőleges csatorna vagy URL.'}),
  field('title','Lista címe','text',{max:160}),
  field('limit','Megjelenített elemek száma','select',{options:limits,help:'A nyilvános forrás klipekből legfeljebb 3, korábbi adásokból legfeljebb 6 elemet szolgáltat.'}),
  field('showThumbnail','Borítóképek','boolean'),
  field('showDate','Dátum megjelenítése','boolean'),
  field('showDuration','Időtartam megjelenítése','boolean'),
  field('showViews','VOD megtekintésszám','boolean',{help:'Csak az adásarchívumban, elérhető tényleges Twitch-adatból.'}),
  field('visitorMode','Egyszerűsített látogatói nézet','boolean',{help:'A lista automatikusan töltődik be; nincs technikai frissítésgomb vagy ellenőrzési időpont.'})
 ]};
}
export function twitchFeedDefaults(type){
 return type===TYPES?{feedKind:'clips',title:'Friss Twitch-klipek',limit:'3',showThumbnail:true,showDate:true,showDuration:true,showViews:true,visitorMode:false}:{};
}
export function twitchFeedIssue(type,p){
 if(type!==TYPES)return null;
 if(!kindFor(p?.feedKind))return issue('feedKind','Válassz Twitch tartalomtípust.');
 if(!safeText(p.title,160))return issue('title','Adj meg érthető címet (legfeljebb 160 karakter).');
 if(typeof p.limit!=='string'||!Object.hasOwn(limits,p.limit))return issue('limit','Válassz 1–6 elemet.');
 for(const field of fields)if(typeof p[field]!=='boolean')return issue(field,'Válassz megjelenítési beállítást.');
 if(Object.hasOwn(p,'visitorMode')&&typeof p.visitorMode!=='boolean')return issue('visitorMode','Válassz megjelenítési beállítást.');
 return null;
}
export function twitchFeedHtml(node,p,{esc=escDefault,editor=false}={}){
 if(node?.type!==TYPES)return null;
 const problem=twitchFeedIssue(TYPES,p);
 if(problem)return '<p class="creator-twitch-feed-status" role="status">'+esc(editor?problem.message:'A Twitch-lista jelenleg nem érhető el.')+'</p>';
 const config=kinds[p.feedKind],title=safeText(p.title,160),visitor=p.visitorMode===true;
 return '<section class="creator-twitch-feed" aria-label="'+esc(title)+'" data-creator-twitch-feed="'+p.feedKind+'"'+
  ' data-feed-limit="'+Math.min(Number(p.limit),config.limit)+'"'+fields.map(field=>' data-feed-'+field.replace(/[A-Z]/g,ch=>'-'+ch.toLowerCase())+'="'+String(p[field])+'"').join('')+
  (editor?' data-feed-editor="1"':'')+(visitor?' data-feed-visitor="1"':'')+' data-feed-state="idle">'+
  '<h3 class="creator-twitch-feed-title">'+esc(title)+'</h3>'+
  '<p class="creator-twitch-feed-status" data-feed-status role="status" aria-live="polite" aria-atomic="true">'+
   esc(editor?'A szerkesztő nem kér le Twitch-adatot.':visitor?'Egy pillanat és jönnek a videók…':p.feedKind==='clips'?'A lista a publikált oldalon tölthető be.':'Az archívum megnyitásához kérd a lista betöltését.')+'</p>'+
  '<ul class="creator-twitch-feed-grid" data-feed-grid role="list" aria-label="'+esc(title)+'" hidden></ul>'+
  '<div class="creator-twitch-feed-actions"><button class="creator-twitch-feed-refresh" type="button" data-feed-load'+(editor?' disabled':' hidden')+'>'+config.action+'</button>'+
  (editor?'<span class="creator-twitch-feed-archive">'+config.archiveLabel+'</span>':'<a class="creator-twitch-feed-archive" href="'+config.archive+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+config.archiveLabel+'</a>')+'</div></section>';
}
const DAY=86400000,FRESH_MS=5*60_000,MAX_AGE_MS=30*60_000,CLOCK_SKEW=60_000;
const iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/;
const CDN=new Set(['clips-media-assets2.twitch.tv','static-cdn.jtvnw.net']);
const clipId=/^[A-Za-z0-9_-]{1,120}$/;
const videoId=/^\d{1,32}$/;
function time(value){
 if(typeof value!=='string'||value.length>35||!iso.test(value))return null;
 const parsed=Date.parse(value);if(!Number.isFinite(parsed))return null;
 return new Date(parsed).toISOString().slice(0,19)===value.slice(0,19)?parsed:null;
}
export function safeTwitchFeedThumbnail(value){
 if(typeof value!=='string'||value.length>600)return null;
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&CDN.has(url.hostname)&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&
   /^\/[A-Za-z0-9_/.%-]+\.(?:png|jpe?g|webp)$/i.test(url.pathname)?url.href:null;
 }catch{return null}
}
function normalizeItem(kind,value,observed){
 if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.id!=='string'||!(kind==='clips'?clipId:videoId).test(value.id))return null;
 const title=safeText(value.title,200),created=time(value.createdAt);
 const url=kind==='clips'?'https://www.twitch.tv/sanci9517/clip/'+value.id:'https://www.twitch.tv/videos/'+value.id;
 if(!title||created===null||created>observed+CLOCK_SKEW||value.url!==url)return null;
 if(kind==='clips'&&(created<observed-180*DAY-CLOCK_SKEW||typeof value.duration!=='number'||!Number.isFinite(value.duration)||value.duration<=0||value.duration>180))return null;
 if(kind==='videos'&&(!Number.isSafeInteger(value.durationSeconds)||value.durationSeconds<1||value.durationSeconds>172800||!Number.isSafeInteger(value.viewCount)||value.viewCount<0))return null;
 return {id:value.id,title,createdAt:new Date(created).toISOString(),duration:kind==='clips'?value.duration:value.durationSeconds,
  url,thumbnail:safeTwitchFeedThumbnail(value.thumbnail),views:kind==='videos'?value.viewCount:null};
}
/** A malformed row does not become an allegedly confirmed empty list. An
 * invalid optional thumbnail can safely be omitted without altering the list.
 * Age boundaries mirror the server cache; the displayed timestamp records
 * the actual observation, never the current visitor's clock.
 */
export function normalizeTwitchFeedResponse(kind,payload,now=Date.now()){
 const config=kindFor(kind),data=payload?.ok===true?payload.data:null;
 if(!config||!data||typeof data!=='object'||Array.isArray(data)||!Number.isFinite(now)||
    kind==='clips'&&data.windowDays!==180||!Array.isArray(data[config.key])||data[config.key].length>config.limit)return null;
 if(data.state==='unavailable')return data[config.key].length===0&&data.observedAt===null?{state:'unavailable',items:[],observedAt:null}:null;
 if(!['ready','stale'].includes(data.state))return null;
 const observed=time(data.observedAt);if(observed===null||observed>now+CLOCK_SKEW||now-observed>MAX_AGE_MS)return null;
 const items=[],seen=new Set();
 for(const row of data[config.key]){
  const item=normalizeItem(kind,row,observed);
  if(!item||seen.has(item.id))return null;
  seen.add(item.id);items.push(item);
 }
 items.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
 return {state:data.state==='stale'||now-observed>=FRESH_MS?'stale':'ready',items,observedAt:new Date(observed).toISOString()};
}
const stamp=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'});
const day=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'short',day:'numeric',timeZone:'Europe/Budapest'});
const number=new Intl.NumberFormat('hu-HU');
function duration(value){
 const whole=Math.floor(value),h=Math.floor(whole/3600),m=Math.floor(whole%3600/60),s=whole%60;
 return h?h+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'):m+':'+String(s).padStart(2,'0');
}
function renderCard(doc,item,{showThumbnail,showDate,showDuration,showViews}){
 const el=(tag,cls,label)=>{const node=doc.createElement(tag);node.className=cls;if(label!==undefined)node.textContent=label;return node};
 const card=el('li','creator-twitch-feed-card');
 if(showThumbnail&&item.thumbnail){
  const image=el('img','creator-twitch-feed-thumbnail');image.alt='';image.src=item.thumbnail;image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';
  image.addEventListener('error',()=>image.remove(),{once:true});card.append(image);
 }
 const copy=el('div','creator-twitch-feed-card-copy');
 const title=el('strong','creator-twitch-feed-card-title',item.title);
 const facts=[];
 if(showDuration)facts.push(duration(item.duration));
 if(showViews&&item.views!==null)facts.push(number.format(item.views)+' megtekintés');
 if(showDate){const date=el('time','creator-twitch-feed-date',day.format(new Date(item.createdAt)));date.dateTime=item.createdAt;copy.append(date);}
 copy.append(title);
 if(facts.length)copy.append(el('p','creator-twitch-feed-facts',facts.join(' · ')));
 const link=el('a','creator-twitch-feed-card-link','Megnyitás a Twitchen');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
 link.setAttribute('aria-label',item.title+' – megnyitás a Twitchen');copy.append(link);card.append(copy);return card;
}
const active=new WeakSet(),pendingByDocument=new WeakMap();
function request(doc,kind,fetchImpl){
 let pending=pendingByDocument.get(doc);
 if(!pending){pending=new Map();pendingByDocument.set(doc,pending);}
 if(pending.has(kind))return pending.get(kind);
 const config=kinds[kind];
 const promise=Promise.resolve().then(async()=>{
  const response=await fetchImpl(config.endpoint,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{Accept:'application/json',[config.header]:'1'},signal:AbortSignal.timeout(10_000)});
  if(!response.ok)return null;
  return normalizeTwitchFeedResponse(kind,await response.json());
 }).catch(()=>null);
 pending.set(kind,promise);
 void promise.then(()=>{if(pending.get(kind)===promise)pending.delete(kind)});
 return promise;
}
/** Call only for the public renderer; preview mode is still checked even
 * after a responsive rerender. Multiple concurrently visible same-kind
 * elements share one pending request. Never poll, retry or load VOD without
 * the visitor's action.
 */
export function activateTwitchFeeds(root,{preview=false,enabled=true,fetchImpl=globalThis.fetch}={}){
 for(const host of root.querySelectorAll('[data-creator-twitch-feed]')){
  const status=host.querySelector('[data-feed-status]'),grid=host.querySelector('[data-feed-grid]'),button=host.querySelector('[data-feed-load]');
  const kind=host.dataset.creatorTwitchFeed,config=kindFor(kind),limitRaw=host.dataset.feedLimit;
  if(!status||!grid||!button||!config||!Object.hasOwn(limits,limitRaw)||active.has(host))continue;
  if(!enabled||preview||host.dataset.feedEditor==='1'){
   button.hidden=false;button.disabled=true;const link=host.querySelector('a.creator-twitch-feed-archive');if(link){link.removeAttribute('href');link.removeAttribute('target')}
   if(!enabled){if(link)link.remove();status.textContent='Ez a Twitch-adatforrás ezen a webhelyen nem érhető el.';host.dataset.feedState='unavailable';}
   else{status.textContent='Az előnézet nem kér le Twitch-adatot.';host.dataset.feedState='preview';}continue;
  }
  const doc=host.ownerDocument,limit=Math.min(Number(limitRaw),config.limit);
  const settings=Object.fromEntries(fields.map(field=>[field,host.dataset['feed'+field[0].toUpperCase()+field.slice(1)]==='true']));
  const visitor=host.dataset.feedVisitor==='1';active.add(host);button.hidden=visitor;
  let busy=false;
  const show=(state,message)=>{host.dataset.feedState=state;status.textContent=message;if(visitor)status.hidden=!message};
  const load=async()=>{
   if(busy||!host.isConnected)return;
   busy=true;button.disabled=true;host.setAttribute('aria-busy','true');grid.replaceChildren();grid.hidden=true;
   show('loading',visitor?'Egy pillanat és jönnek a videók…':kind==='clips'?'Klipek betöltése…':'A Twitch-archívum betöltése…');
   try{
    const result=await request(doc,kind,fetchImpl);
    if(!host.isConnected)return;
    if(!result||result.state==='unavailable'){show('unavailable',visitor?(kind==='clips'?'Fedezd fel a kedvenc pillanatokat a Twitchen!':'Nézz körül a korábbi adások között a Twitchen!'):'A lista jelenleg nem érhető el. Próbáld később újra, vagy nyisd meg a Twitchet.');return;}
    const items=result.items.slice(0,limit);
    for(const item of items)grid.append(renderCard(doc,item,settings));
    grid.hidden=!items.length;
    const message=result.state==='stale'?
     (items.length?'Korábbi, legutóbb elérhető Twitch-adatok.':'A legutóbbi elérhető listában nem volt elem.'):
     items.length?(kind==='clips'?'A Twitch legújabb klipjei az elmúlt 180 napból.':'A csatorna legutóbbi archív adásai.'):
      (kind==='clips'?'Az elmúlt 180 napban nincs új klip a válogatottakon kívül.':'Most nincs nyilvánosan visszanézhető adás.');
    show(result.state,visitor?(items.length?'':kind==='clips'?'Hamarosan újabb pillanatokkal jövünk.':'Most nincs visszanézhető adás. Nézz be a csatornára!'):message+' · Ellenőrizve: '+stamp.format(new Date(result.observedAt))+' (magyar idő)');
   }finally{
    busy=false;if(host.isConnected){button.disabled=false;button.textContent=kind==='clips'?'Klipek frissítése':'Lista frissítése';host.removeAttribute('aria-busy')}
   }
  };
  button.addEventListener('click',()=>{void load()});
  if(kind==='clips'||visitor)void load();
 }
}
