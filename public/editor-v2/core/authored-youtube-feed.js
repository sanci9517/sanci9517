import {renderEmbedHtml,activateEmbeds} from './creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
const TYPE='youtubefeed',CHANNEL=/^UC[A-Za-z0-9_-]{22}$/,VIDEO=/^[A-Za-z0-9_-]{11}$/;
const DISPLAY_MODES=Object.freeze({videos:'Videótár',subscribers:'Nyilvános feliratkozószám (külön admin engedély)'});
const KINDS=Object.freeze({all:'Minden feltöltés',videos:'Videók és teljes adások',shorts:'Shorts'});
const CARD_STYLES=Object.freeze({classic:'Részletes kártyák',compact:'Kompakt videótár'});
const DESKTOP_COLUMNS=Object.freeze({auto:'Automatikus',3:'3 oszlop',4:'4 oszlop',5:'5 oszlop',6:'6 oszlop'});
const LIMITS=Object.freeze(Object.fromEntries(Array.from({length:15},(_,i)=>[String(i+1),String(i+1)])));
const safeText=(v,max)=>typeof v==='string'&&[...v].length<=max&&v.trim()&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v)?v.trim():'';
const escDefault=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function youtubeFeedFields(field){return {[TYPE]:[
 field('title','Megjelenített cím','text',{max:160}),
 field('displayMode','Megjelenítési mód','select',{options:DISPLAY_MODES,help:'A feliratkozószám a webhely csatlakoztatott YouTube-csatornája jóváhagyott közzétett összesítéséből származik. Látogatói hívás nem használ OAuth tokent.'}),
 field('feedKind','YouTube tartalom','select',{options:KINDS,help:'A webhelyhez kapcsolt YouTube-csatorna nyilvános, automatikusan frissülő feltöltései. Külön csatornaazonosító nem szükséges.'}),
 field('limit','Megjelenített elemek száma','select',{options:LIMITS,help:'A YouTube nyilvános friss listájából legfeljebb 15 feltöltés.'}),
 field('showThumbnail','Valódi borítóképek','boolean'),field('showDate','Feltöltés dátuma','boolean'),field('showViews','Megtekintésszám','boolean'),field('showFilters','Látogatói kategóriaváltó','boolean'),field('visitorMode','Egyszerűsített látogatói nézet','boolean',{help:'A látogatók a videókat látják, technikai frissítésgomb és ellenőrzési időpont nélkül.'}),
 field('cardStyle','Videókártya megjelenése','select',{options:CARD_STYLES,help:'A kompakt megjelenés világosabb borítóképeket és rövidebb kártyákat ad. A lejátszás továbbra is csak kattintásra indul.'}),field('desktopColumns','Kompakt videótár – asztali oszlopok','select',{options:DESKTOP_COLUMNS,help:'A kompakt stílusban érvényes; keskenyebb helyen automatikusan kevesebb oszlop jelenik meg.'})
]}}
export function youtubeFeedDefaults(type){return type===TYPE?{title:'Legfrissebb YouTube-videók',displayMode:'videos',feedKind:'all',limit:'6',showThumbnail:true,showDate:true,showViews:true,showFilters:true,visitorMode:false,cardStyle:'classic',desktopColumns:'auto'}:{}}
export function youtubeFeedIssue(type,p){if(type!==TYPE)return null;const issue=(field,message)=>({field,message});
 if(!safeText(p?.title,160))return issue('title','Adj meg érthető címet (legfeljebb 160 karakter).');
 if(Object.hasOwn(p,'displayMode')&&!Object.hasOwn(DISPLAY_MODES,p.displayMode))return issue('displayMode','Válassz támogatott megjelenítést.');
 if(typeof p.feedKind!=='string'||!Object.hasOwn(KINDS,p.feedKind))return issue('feedKind','Válassz YouTube tartalomtípust.');
 if(typeof p.limit!=='string'||!Object.hasOwn(LIMITS,p.limit))return issue('limit','Válassz 1–15 elemet.');
 for(const field of ['showThumbnail','showDate','showViews','showFilters'])if(typeof p[field]!=='boolean')return issue(field,'Válassz megjelenítési beállítást.');if(Object.hasOwn(p,'visitorMode')&&typeof p.visitorMode!=='boolean')return issue('visitorMode','Válassz megjelenítési beállítást.');if(Object.hasOwn(p,'cardStyle')&&!Object.hasOwn(CARD_STYLES,p.cardStyle))return issue('cardStyle','Válassz támogatott megjelenést.');if(Object.hasOwn(p,'desktopColumns')&&(typeof p.desktopColumns!=='string'||!Object.hasOwn(DESKTOP_COLUMNS,p.desktopColumns)))return issue('desktopColumns','Válassz 3–6 oszlopot vagy automatikus elrendezést.');return null;
}
export function youtubeFeedHtml(node,p,{esc=escDefault,editor=false,preview=false,device='desktop'}={}){
 if(node?.type!==TYPE)return null;const problem=youtubeFeedIssue(TYPE,p);if(problem)return `<p role="status">${esc(editor?problem.message:'A YouTube-videótár nem érhető el.')}</p>`;
 const inert=editor||preview;if(p.displayMode==='subscribers')return `<section class="creator-youtube-counter" aria-label="${esc(p.title)}" data-creator-youtube-counter data-youtube-counter-node="${esc(node.id)}" data-youtube-counter-device="${['desktop','tablet','mobile'].includes(device)?device:'desktop'}"${inert?' data-youtube-inert="1"':''}><span>${esc(p.title)}</span><strong role="status" aria-live="polite" data-youtube-counter-value>${inert?'A jóváhagyott összesítés csak publikálás után látszik.':'Feliratkozószám betöltése…'}</strong></section>`;
 const visitor=p.visitorMode===true;return `<section class="creator-youtube-feed" aria-label="${esc(p.title)}" data-creator-youtube-feed="${p.feedKind}" data-youtube-feed-node="${esc(node.id)}" data-youtube-limit="${p.limit}" data-youtube-thumbnail="${p.showThumbnail}" data-youtube-date="${p.showDate}" data-youtube-views="${p.showViews}" data-youtube-filters="${p.showFilters}"${p.cardStyle==='compact'?' data-youtube-card-style="compact"':''}${p.cardStyle==='compact'&&p.desktopColumns&&p.desktopColumns!=='auto'?' data-youtube-desktop-columns="'+p.desktopColumns+'"':''}${visitor?' data-youtube-visitor="1"':''}${inert?' data-youtube-inert="1"':''}>
 <h3 class="creator-youtube-feed-title">${esc(p.title)}</h3>${p.showFilters?'<div class="creator-youtube-filters" role="group" aria-label="Videóformátum">'+Object.entries(KINDS).map(([id,label])=>`<button type="button" data-youtube-kind="${id}" aria-pressed="${id===p.feedKind}"${inert?' disabled':''}>${esc(label)}</button>`).join('')+'</div>':''}<p role="status" aria-live="polite" data-youtube-status>${inert?'A kapcsolt YouTube-csatorna nyilvános feltöltései a publikált oldalon jelennek meg.' :visitor?'Egy pillanat és jönnek a videók…':'Friss YouTube-feltöltések betöltése…'}</p>
 <ul class="creator-youtube-feed-grid" role="list" data-youtube-grid hidden></ul><div class="creator-youtube-feed-actions"><button type="button" data-youtube-refresh${inert?' disabled':' hidden'}>Lista frissítése</button><a data-youtube-channel hidden target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"><img src="/assets/platform-marks/youtube-red-22.svg" class="creator-youtube-feed-brand" alt="" aria-hidden="true" loading="eager" decoding="async">Összes videó a YouTube-on</a></div></section>`;
}
export function normalizeYoutubeFeedResponse(payload,now=Date.now()){
 const p=payload?.ok===true?payload.data:null;if(!p||p.state!=='ready'||typeof p.channelId!=='string'||!CHANNEL.test(p.channelId)||!Array.isArray(p.items)||p.items.length>15||typeof p.observedAt!=='string')return null;
 const seen=new Set(),at=Date.parse(p.observedAt);if(!Number.isFinite(at)||at>now+60_000||now-at>6*60_000)return null;
 const items=[];for(const item of p.items){if(!item||typeof item.id!=='string'||!VIDEO.test(item.id)||seen.has(item.id)||!safeText(item.title,200)||!['video','short'].includes(item.kind)||typeof item.publishedAt!=='string')return null;
  const published=Date.parse(item.publishedAt);if(!Number.isFinite(published)||published>at+60_000)return null;seen.add(item.id);items.push({id:item.id,title:safeText(item.title,200),kind:item.kind,publishedAt:new Date(published).toISOString(),views:Number.isSafeInteger(item.views)&&item.views>=0?item.views:null});}
 items.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.id.localeCompare(b.id));return {channelId:p.channelId,observedAt:new Date(at).toISOString(),items};
}
const active=new WeakSet(),pending=new WeakMap();
function loadFeed(doc,pageId,scope,fetchImpl){let byPage=pending.get(doc);if(!byPage){byPage=new Map();pending.set(doc,byPage)}const key=scope+'/'+pageId;if(byPage.has(key))return byPage.get(key);
 const promise=Promise.resolve().then(async()=>{const r=await fetchImpl((scope?scope+'/published-youtube-feed':'/api/public/youtube-feed')+'?page='+encodeURIComponent(pageId),{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',headers:{Accept:'application/json','X-YouTube-Public-Feed':'1'},signal:AbortSignal.timeout(12_000)});return r.ok?normalizeYoutubeFeedResponse(await r.json()):null}).catch(()=>null);byPage.set(key,promise);void promise.then(()=>{if(byPage.get(key)===promise)byPage.delete(key)});return promise;
}
const relative=new Intl.RelativeTimeFormat('hu-HU',{numeric:'auto'}),number=new Intl.NumberFormat('hu-HU');
const ageLabel=(date,now=Date.now())=>{const elapsed=Math.max(0,now-Date.parse(date)),mins=Math.floor(elapsed/60000);return mins<60?relative.format(-mins,'minute'):mins<1440?relative.format(-Math.floor(mins/60),'hour'):mins<10080?relative.format(-Math.floor(mins/1440),'day'):relative.format(-Math.floor(mins/10080),'week')};
const dateFormatter=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'short',day:'numeric',timeZone:'Europe/Budapest'});
function renderItem(doc,item,{thumbnail,date,views,portrait,compact=false}){
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const card=el('li','creator-youtube-feed-card');const player=el('div','creator-youtube-feed-player');
 player.innerHTML=renderEmbedHtml({version:1,provider:'youtube',source:item.id,title:item.title,ratio:portrait?'portrait':'landscape',clickToLoad:true});
 const button=player.querySelector('button.visual-embed-load');if(thumbnail&&button){const img=el('img','creator-youtube-feed-thumbnail');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src='https://i.ytimg.com/vi/'+item.id+'/hqdefault.jpg';img.addEventListener('load',()=>button.classList.add('creator-youtube-has-thumbnail'),{once:true});img.addEventListener('error',()=>img.remove(),{once:true});button.prepend(img)}
 card.append(player);const info=el('div','creator-youtube-feed-copy');if(!compact)info.append(el('span','creator-youtube-feed-badge',item.kind==='short'?'SHORTS':'YOUTUBE'));info.append(el('strong','creator-youtube-feed-name',item.title));
 const facts=el('div','creator-youtube-feed-facts');if(views&&item.views!==null)facts.append(el('span','creator-youtube-feed-views',number.format(item.views)+' megtekintés'));if(date){const time=el('time','creator-youtube-feed-date',ageLabel(item.publishedAt));time.dateTime=item.publishedAt;time.title=dateFormatter.format(new Date(item.publishedAt));facts.append(time)}if(facts.childNodes.length)info.append(facts);
 const link=el('a','creator-youtube-feed-watch',compact?'YouTube ↗':'Megnyitás a YouTube-on');link.href=item.kind==='short'?'https://www.youtube.com/shorts/'+item.id:'https://www.youtube.com/watch?v='+item.id;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';link.setAttribute('aria-label',item.title+' – megnyitás a YouTube-on');info.append(link);card.append(info);return card;
}
export function activateYoutubeFeeds(root,{pageId,scope='',preview=false,enabled=true,fetchImpl=globalThis.fetch}={}){
 activateYoutubeCounters(root,{pageId,scope,preview,enabled,fetchImpl});
 for(const host of root.querySelectorAll('[data-creator-youtube-feed]')){
  const status=host.querySelector('[data-youtube-status]'),grid=host.querySelector('[data-youtube-grid]'),refresh=host.querySelector('[data-youtube-refresh]'),channel=host.querySelector('[data-youtube-channel]');if(!status||!grid||!refresh||!channel||active.has(host))continue;
  if(!enabled||typeof scope!=='string'||scope&&!/^\/creator\/[a-z0-9-]+$/.test(scope)||preview||host.dataset.youtubeInert==='1'||typeof pageId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(pageId)){refresh.hidden=false;refresh.disabled=true;continue}
  let kind=host.dataset.creatorYoutubeFeed;const limit=host.dataset.youtubeLimit;if(!Object.hasOwn(KINDS,kind)||!Object.hasOwn(LIMITS,limit))continue;active.add(host);let busy=false;const visitor=host.dataset.youtubeVisitor==='1';refresh.hidden=visitor;
  let current=null;const render=()=>{grid.replaceChildren();grid.hidden=true;channel.hidden=true;channel.removeAttribute('href');if(!current)return;
   const items=current.items.filter(x=>kind==='all'||(kind==='shorts'?x.kind==='short':x.kind==='video')).slice(0,Number(limit));
   host.dataset.youtubeCurrentKind=kind;for(const item of items)grid.append(renderItem(host.ownerDocument,item,{thumbnail:host.dataset.youtubeThumbnail==='true',date:host.dataset.youtubeDate==='true',views:host.dataset.youtubeViews==='true',portrait:kind==='shorts',compact:host.dataset.youtubeCardStyle==='compact'}));activateEmbeds(grid);
   grid.hidden=!items.length;channel.href='https://www.youtube.com/channel/'+current.channelId+(kind==='shorts'?'/shorts':'/videos');channel.hidden=false;status.hidden=visitor&&items.length>0;status.textContent=visitor?(items.length?'':'Hamarosan újabb videókkal jövünk.'):items.length?'Automatikusan frissülő nyilvános feltöltések · ellenőrizve: '+dateFormatter.format(new Date(current.observedAt)):'A YouTube friss nyilvános listájában nincs ilyen feltöltés.';host.dataset.youtubeState=items.length?'ready':'empty';
  };
  if(host.dataset.youtubeFilters==='true')for(const button of host.querySelectorAll('button[data-youtube-kind]'))button.addEventListener('click',()=>{const next=button.dataset.youtubeKind;if(!Object.hasOwn(KINDS,next)||next===kind)return;kind=next;for(const option of host.querySelectorAll('button[data-youtube-kind]'))option.setAttribute('aria-pressed',String(option===button));render()});
  const run=async()=>{if(busy||!host.isConnected)return;busy=true;refresh.disabled=true;host.dataset.youtubeState='loading';host.setAttribute('aria-busy','true');status.hidden=false;status.textContent=visitor?'Egy pillanat és jönnek a videók…':'Friss YouTube-feltöltések betöltése…';current=null;render();try{
    const result=await loadFeed(host.ownerDocument,pageId,scope,fetchImpl);if(!host.isConnected)return;
    if(!result){host.dataset.youtubeState='unavailable';status.textContent=visitor?'A videók hamarosan visszatérnek. Nézz vissza később!':'A YouTube-lista most nem érhető el. Próbáld később újra.';return}current=result;render();
  }finally{busy=false;if(host.isConnected){refresh.disabled=false;host.removeAttribute('aria-busy')}}};refresh.addEventListener('click',()=>void run());void run();
 }
}

const counterPending=new WeakMap();
export function normalizeYoutubeCounterResponse(payload,now=Date.now()){
 const p=payload?.ok===true?payload.data:null;if(!p||!['fresh','stale'].includes(p.state)||!Number.isSafeInteger(p.subscriberCount)||p.subscriberCount<0||p.subscriberCount>999999999999999||typeof p.rounded!=='boolean'||p.rounded!==(p.subscriberCount>=1000)||typeof p.observedAt!=='string')return null;
 const at=Date.parse(p.observedAt);if(!Number.isFinite(at)||at>now||now-at>=60*60000)return null;return {subscriberCount:p.subscriberCount,rounded:p.rounded,observedAt:at};
}
function loadCounter(doc,pageId,node,device,scope,fetchImpl){let byPage=counterPending.get(doc);if(!byPage){byPage=new Map();counterPending.set(doc,byPage)}const key=JSON.stringify([scope,pageId,node,device]);if(byPage.has(key))return byPage.get(key);
 const promise=Promise.resolve().then(async()=>{const r=await fetchImpl((scope?scope+'/published-youtube-feed':'/api/public/youtube-feed')+'?'+new URLSearchParams({page:pageId,metric:'subscribers',node,device}),{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',headers:{Accept:'application/json','X-YouTube-Public-Feed':'1'},signal:AbortSignal.timeout(6000)});return r.ok?normalizeYoutubeCounterResponse(await r.json()):null}).catch(()=>null);byPage.set(key,promise);void promise.then(()=>{if(byPage.get(key)===promise)byPage.delete(key)});return promise;
}
export function activateYoutubeCounters(root,{pageId,scope='',preview=false,enabled=true,fetchImpl=globalThis.fetch}={}){
 if(!enabled||preview||typeof scope!=='string'||scope&&!/^\/creator\/[a-z0-9-]+$/.test(scope)||typeof pageId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(pageId))return;
 for(const host of root.querySelectorAll('[data-creator-youtube-counter]')){const value=host.querySelector('[data-youtube-counter-value]'),node=host.dataset.youtubeCounterNode,device=host.dataset.youtubeCounterDevice;if(!value||!node||node.length>180||/[\u0000-\u001f\u007f]/u.test(node)||!['desktop','tablet','mobile'].includes(device)||active.has(host)||host.dataset.youtubeInert==='1')continue;active.add(host);
 let staleTimer,expiryTimer;const clearAge=()=>{clearTimeout(staleTimer);clearTimeout(expiryTimer)},unavailable=()=>{clearAge();host.dataset.youtubeCounterState='unavailable';value.textContent='A feliratkozószám most nem érhető el.';value.removeAttribute('title')};
 const show=result=>{clearAge();if(!result)return unavailable();const now=Date.now(),expiry=result.observedAt+60*60000;if(now>=expiry)return unavailable();const display=()=>{if(!host.isConnected)return;if(Date.now()>=expiry)return unavailable();const stale=Date.now()-result.observedAt>=15*60000;host.dataset.youtubeCounterState=stale?'stale':'fresh';value.textContent=number.format(result.subscriberCount)+(result.rounded?'+':'')+' feliratkozó'+(stale?' (legutóbbi adat)':'');value.title='YouTube nyilvános összesítés • '+new Date(result.observedAt).toLocaleString('hu-HU')};display();if(now<result.observedAt+15*60000)staleTimer=setTimeout(display,result.observedAt+15*60000-now);expiryTimer=setTimeout(()=>{if(host.isConnected)unavailable()},expiry-now)};
 // A visible open page rechecks only the local server cache once per 15 min.
 // Multiple counters share the in-flight response; no OAuth or live API call.
 const run=async(initial=false)=>{if(!host.isConnected)return;if(initial||host.ownerDocument.visibilityState==='visible'){if(initial||host.dataset.youtubeCounterState==='unavailable'){host.dataset.youtubeCounterState='loading';value.textContent='Feliratkozószám betöltése…';value.removeAttribute('title')}const result=await loadCounter(host.ownerDocument,pageId,node,device,scope,fetchImpl);if(!host.isConnected)return;show(result)}setTimeout(()=>void run(),15*60000)};void run(true);
 }
}
