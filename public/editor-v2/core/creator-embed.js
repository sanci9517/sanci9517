/* Curated, click-to-load creator video embed. Only known HTTPS player origins. */
import {officialPlatformMark} from './official-platform-marks.js?v=20261222-brand-marks-v1';
import {mediaPath} from './media-path.js?v=20261214-creator-media-v1';
import {deviceForViewportWidth} from './viewport-width.js?v=20261209-editor-custom-device-presets-v1';
export const EMBED_PROVIDERS=Object.freeze([
 {id:'youtube',label:'YouTube-videó'},
 {id:'twitch-live',label:'Twitch élő csatorna'},
 {id:'twitch-vod',label:'Twitch VOD'},
 {id:'vimeo',label:'Vimeo-videó'},
 {id:'tiktok',label:'TikTok-videó'},
 {id:'tiktok-profile',label:'TikTok-profil · friss videók'}
]);
export const EMBED_RATIOS=Object.freeze(['landscape','classic','square','portrait']);
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const cleanInput=value=>{
 const text=String(value??'').trim();
 if(!text||text.length>2048||[...text].some(ch=>{const n=ch.charCodeAt(0);return n<32||n===127||n===92}))throw Error('Érvénytelen vagy túl hosszú videóhivatkozás');
 return text;
};
const youtubeId=value=>/^[A-Za-z0-9_-]{11}$/.test(value)?value:'';
const twitchName=value=>/^[A-Za-z0-9_]{3,25}$/.test(value)?value:'';
const twitchVideo=value=>/^(?:v)?([0-9]{1,16})$/.exec(value)?.[1]||'';
const vimeoId=value=>/^[0-9]{1,16}$/.test(value)?value:'';
const tiktokVideo=value=>/^[0-9]{1,24}$/.test(value)?value:'';
const tiktokHandle=value=>{const h=String(value??'').replace(/^@/,'');return /^[A-Za-z0-9._]{1,24}$/.test(h)&&!h.endsWith('.')?h:'';};
export function parseEmbedSource(provider,source){
 const raw=cleanInput(source);
 if(!EMBED_PROVIDERS.some(x=>x.id===provider))throw Error('Nem támogatott videós platform');
 const direct=provider==='youtube'?youtubeId(raw):provider==='twitch-live'?twitchName(raw):provider==='twitch-vod'?twitchVideo(raw):provider==='tiktok'?tiktokVideo(raw):provider==='tiktok-profile'?tiktokHandle(raw):vimeoId(raw);
 if(direct)return {provider,id:direct,hash:''};
 let url;
 try{url=new URL(raw)}catch{throw Error('Adj meg egy támogatott platformon található videólinket vagy azonosítót')}
 if(url.protocol!=='https:'||url.port||url.username||url.password)throw Error('Csak biztonságos HTTPS videólink fogadható el');
 const host=url.hostname.toLowerCase(),parts=url.pathname.split('/').filter(Boolean);
 let id='',hash='';
 if(provider==='youtube'){
  if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(host)){
   if(parts[0]==='watch'&&parts.length===1)id=youtubeId(url.searchParams.get('v')||'');
   else if(['embed','shorts','live','v'].includes(parts[0])&&parts.length===2)id=youtubeId(parts[1]);
  }else if(['youtu.be','www.youtu.be'].includes(host)&&parts.length===1)id=youtubeId(parts[0]);
 }else if(provider==='twitch-live'){
  if(['www.twitch.tv','twitch.tv','m.twitch.tv'].includes(host)&&parts.length===1)id=twitchName(parts[0]);
 }else if(provider==='twitch-vod'){
  if(['www.twitch.tv','twitch.tv','m.twitch.tv'].includes(host)&&parts[0]==='videos'&&parts.length===2)id=twitchVideo(parts[1]);
 }else if(provider==='vimeo'){
  if(['vimeo.com','www.vimeo.com'].includes(host)&&(parts.length===1||parts.length===2)){
   id=vimeoId(parts[0]);hash=parts[1]||'';
  }
  if(host==='player.vimeo.com'&&parts[0]==='video'&&parts.length===2){
   id=vimeoId(parts[1]);hash=url.searchParams.get('h')||'';
  }
  if(hash&&!/^[A-Za-z0-9]{6,128}$/.test(hash))id='';
 }else if(provider==='tiktok-profile'){
  if(['tiktok.com','www.tiktok.com','m.tiktok.com'].includes(host)&&parts.length===1&&parts[0].startsWith('@'))id=tiktokHandle(parts[0]);
 }else if(provider==='tiktok'){
  if(['tiktok.com','www.tiktok.com','m.tiktok.com'].includes(host)&&parts.length===3&&parts[0].startsWith('@')&&parts[1]==='video'){
   const handle=parts[0].slice(1);
   if(/^[A-Za-z0-9._]{1,24}$/.test(handle)&&!handle.endsWith('.'))id=tiktokVideo(parts[2]);
  }
 }
 if(!id)throw Error('A videó URL-je nem felel meg a kiválasztott platformnak');
 return {provider,id,hash};
}
export function defaultEmbedContent(){
 return {version:1,provider:'youtube',source:'',title:'Videó vagy élő adás',ratio:'landscape',clickToLoad:true};
}
export function normalizeEmbedContent(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1)throw Error('Hiányzó beágyazási adatok');
 const title=String(value.title??'').trim(),source=String(value.source??'').trim();
 if(!title||title.length>140)throw Error('Adj a videónak érthető címet (legfeljebb 140 karakter)');
 if(!EMBED_RATIOS.includes(value.ratio)||typeof value.clickToLoad!=='boolean')throw Error('Érvénytelen videómegjelenés');
 parseEmbedSource(value.provider,source);
 return {version:1,provider:value.provider,source,title,ratio:value.ratio,clickToLoad:value.provider==='tiktok-profile'||value.clickToLoad};
}
export function buildEmbedUrl(config,parentHost=''){
 let parsed;
 try{parsed=parseEmbedSource(config.provider,config.source)}catch{return ''}
 const id=parsed.id;
 if(parsed.provider==='youtube')return 'https://www.youtube-nocookie.com/embed/'+id+'?rel=0';
 if(parsed.provider==='vimeo')return 'https://player.vimeo.com/video/'+id+(parsed.hash?'?h='+parsed.hash+'&dnt=1':'?dnt=1');
 if(parsed.provider==='tiktok')return 'https://www.tiktok.com/player/v1/'+id+'?autoplay=0';
 if(parsed.provider==='tiktok-profile')return '/widgets/tiktok-profile?handle='+encodeURIComponent(id);
 const host=String(parentHost??'').trim().toLowerCase();
 if(!/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(host)||host.includes('..'))return '';
 return 'https://player.twitch.tv/?'+(parsed.provider==='twitch-live'?'channel='+encodeURIComponent(id):'video='+encodeURIComponent('v'+id))+'&parent='+encodeURIComponent(host)+'&autoplay=false';
}
export function renderEmbedHtml(value,{editor=false,sandbox=false,adaptiveTwitch=false,rememberTwitchConsent=false,compactTwitchArena=false,mobileTwitchArenaViewport=false,posterAssetId='',posterPreview=false}={}){
 const cfg=value&&typeof value==='object'&&!Array.isArray(value)?{...defaultEmbedContent(),...value}:defaultEmbedContent();
 const ratio=EMBED_RATIOS.includes(cfg.ratio)?cfg.ratio:'landscape';
 let parsed;
 try{parsed=parseEmbedSource(cfg.provider,cfg.source)}catch{}
 if(!parsed)return '<div class="visual-embed-empty">Adj meg érvényes videólinket a Tartalom panelen. A lejátszó nincs betöltve.</div>';
 // Public markup needs only the validated provider ID. Never echo unrelated
 // source URL query parameters, fragments, tracking values or credentials.
 // Vimeo's validated share hash is the sole extra value needed for playback.
 const publicSource=parsed.provider==='vimeo'&&parsed.hash
  ?'https://player.vimeo.com/video/'+parsed.id+'?h='+parsed.hash
  :parsed.id;
 const profile=parsed.provider==='tiktok-profile';
 const poster=parsed.provider==='tiktok'&&typeof posterAssetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(posterAssetId)?mediaPath(posterAssetId.toLowerCase(),editor||posterPreview):'';
 const posterMarkup=poster?'<img class="visual-embed-poster" src="'+esc(poster)+'" alt="" aria-hidden="true" loading="lazy" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none">':'';

 const adaptive=adaptiveTwitch===true&&parsed.provider==='twitch-live';
 const compact=adaptive&&rememberTwitchConsent===true&&compactTwitchArena===true;
 const arenaViewport=compact&&mobileTwitchArenaViewport===true;
 const button=editor
  ?'<div class="visual-embed-load"><span aria-hidden="true">▶</span><span>'+esc(cfg.title)+'<small>A lejátszó a biztonságos előnézetben vagy a publikált oldalon, kattintásra tölthető be.</small></span></div>'
  :'<button type="button" class="visual-embed-load" aria-label="'+esc(String(cfg.title)+(profile?' – TikTok-profil betöltése':' – külső videólejátszó betöltése'))+'"><span aria-hidden="true">▶</span><span>'+esc(cfg.title)+'<small>'+(profile?'A TikTok nyilvános profilja csak a kattintás után töltődik be.':'A lejátszó csak aktiváláskor kapcsolódik a külső szolgáltatóhoz.')+'</small></span></button>';
 const fallback=adaptive&&!editor?'<a class="visual-embed-load visual-embed-external visual-embed-adaptive-fallback" href="'+esc('https://www.twitch.tv/'+encodeURIComponent(parsed.id))+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(cfg.title+' – megnyitás a Twitchen (új lapon)')+'"><span aria-hidden="true">▶</span><span>'+(compact?'Megnyitás Twitchen ↗':'Twitch lejátszó ↗')+(arenaViewport?'<small>Helyben lejátszáshoz fordítsd el a telefont.</small>':'')+'</span></a>':'';
 const posterButton=poster?button.replace('class="visual-embed-load"','class="visual-embed-load" style="background:linear-gradient(180deg,rgba(0,0,0,.10),rgba(0,0,0,.53));text-shadow:0 2px 6px #000"'):button;
 const controls=adaptive&&!editor?button.replace('<button type="button"','<button hidden style="display:none" type="button"') +fallback:posterButton;
 return '<div class="visual-embed-player visual-embed-'+ratio+'" data-embed-provider="'+esc(parsed.provider)+'" data-embed-source="'+esc(publicSource)+'" data-embed-title="'+esc(cfg.title)+'" data-embed-click="'+(editor||profile||adaptive||poster||cfg.clickToLoad?'true':'false')+'"'+(poster?' data-embed-poster="true"':'')+(adaptive?' data-embed-adaptive-twitch="true"':'')+(adaptive&&rememberTwitchConsent===true?' data-embed-remember-twitch="true"':'')+(compact?' data-embed-compact-twitch="true"':'')+(arenaViewport?' data-embed-mobile-arena="true"':'')+(editor?' data-embed-editor="true"':'')+(sandbox?' data-embed-sandbox="true"':'')+'>'+posterMarkup+controls+'</div>';
}
// First-party consent is scoped to the validated public site, page and channel.
 // Persistent consent is a separate, explicit opt-in (never upgraded from a
 // session grant). It contains no identity or provider tokens.
const TWITCH_CONSENT_TTL=180*24*60*60*1000;
function twitchConsentKey(scope,channel,remember=false){
 const login=twitchName(String(channel??'')).toLowerCase();
 if(!scope||!login||typeof scope.pageId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(scope.pageId)||typeof scope.siteScope!=='string'||scope.siteScope&&!new RegExp('^/creator/[a-z0-9-]+$').test(scope.siteScope))return '';
 return (remember?'sanci:twitch-persistent-consent:v1:':'sanci:twitch-session-consent:v1:')+JSON.stringify([scope.siteScope,scope.pageId,login]);
}
function persistentGrant(view,key){
 if(!key)return null;
 try{
  const raw=view.localStorage.getItem(key);if(!raw)return null;
  const record=JSON.parse(raw),now=Date.now();
  if(['player','joint'].includes(record?.mode)&&Number.isSafeInteger(record.issuedAt)&&record.issuedAt<=now&&now-record.issuedAt<TWITCH_CONSENT_TTL)return record;
  view.localStorage.removeItem(key);
 }catch{}
 return null;
}
export function readTwitchSessionConsent(view,scope,channel,remember=false){
 const key=twitchConsentKey(scope,channel,remember);if(!key)return '';
 if(remember)return persistentGrant(view,key)?.mode||'';
 try{const value=view.sessionStorage.getItem(key);return value==='joint'||value==='player'?value:''}catch{return ''}
}
function grantTwitchSessionConsent(view,scope,channel,mode,event,remember=false){
 const key=twitchConsentKey(scope,channel,remember);if(!key||!(event instanceof view.Event)||!event.isTrusted||!['joint','player'].includes(mode))return false;
 try{
  if(remember)view.localStorage.setItem(key,JSON.stringify({mode,issuedAt:Date.now()}));
  else view.sessionStorage.setItem(key,mode);
  return true;
 }catch{return false}
}
function revokeTwitchSessionConsent(view,scope,channel){
 const sessionKey=twitchConsentKey(scope,channel),persistentKey=twitchConsentKey(scope,channel,true);
 if(sessionKey)try{view.sessionStorage.removeItem(sessionKey)}catch{}
 if(persistentKey)try{view.localStorage.removeItem(persistentKey)}catch{}
}
// Site preference decisions survive a native shell DOM replacement within the
// same document. The footer is a view/controller, not the owner of the media
// subscribers. This also covers preserved components across responsive renders.
const siteDecisionBuses=new WeakMap();
function siteDecisionBus(doc,key){
 let entries=siteDecisionBuses.get(doc);
 if(!entries){entries=new Map();siteDecisionBuses.set(doc,entries)}
 let bus=entries.get(key);
 if(!bus){bus={local:null,listeners:new Set(),controller:null};entries.set(key,bus)}
 return bus;
}
// Site-wide grants are deliberately separate from page/session consent. The
// caller must provide one validated, published default-site footer link;
// creator/tenant previews or arbitrary page markup never instantiate this.
export function activateTwitchSiteConsent(footer,regions,{view=footer?.ownerDocument?.defaultView,onTwitchPage=false}={}){
 const channel=twitchName(String(regions?.twitchConsentChannel??'')).toLowerCase();
 if(!channel||!view||!regions?.twitchConsentId||footer?.dataset.nativeSanciShellRegion!=='footer')return null;
 const matches=[...footer.querySelectorAll('[data-page-node-id]')].filter(el=>el.dataset.pageNodeId===regions.twitchConsentId);
 const link=matches.length===1?matches[0]:null;if(link?.tagName!=='A'||!link.href)return null;
 const key='sanci:twitch-site-consent:v1:'+JSON.stringify(['site-default',channel]);
 const doc=footer.ownerDocument,bus=siteDecisionBus(doc,key),controller={};
 let timer=0,disposed=false;
 function read(){
  let record=bus.local;
  try{const raw=view.localStorage.getItem(key);if(!record&&raw)record=JSON.parse(raw)}catch{}
  const now=Date.now();
  return record&&['allow','deny'].includes(record.mode)&&Number.isSafeInteger(record.issuedAt)&&record.issuedAt<=now&&now-record.issuedAt<TWITCH_CONSENT_TTL?record:'';
 }
 const trigger=doc.createElement('button'),panel=doc.createElement('section');
 trigger.type='button';trigger.textContent=link.textContent||'Twitch-beállítások';trigger.className=link.className;trigger.style.cssText=link.style.cssText;trigger.dataset.pageNodeId=link.dataset.pageNodeId;trigger.style.minHeight='44px';
 const panelId='twitch-site-consent-'+String(regions.twitchConsentId).replace(/[^A-Za-z0-9_-]/g,'');
 if(doc.getElementById(panelId))return null;
 bus.controller=controller;
 if(link.hasAttribute('aria-label'))trigger.setAttribute('aria-label',link.getAttribute('aria-label'));
 trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',panelId);
 link.replaceWith(trigger);
 panel.id=panelId;panel.className='twitch-site-consent-preferences';panel.setAttribute('role','group');panel.setAttribute('aria-label','Twitch adatvédelmi beállítások');
 panel.style.cssText='max-width:740px;margin:6px auto;padding:10px 12px;color:inherit;background:rgba(127,127,127,.10);border:1px solid currentColor;border-radius:8px;font-size:14px;line-height:1.45;overflow-wrap:anywhere;box-sizing:border-box';
 const notice=doc.createElement('p');notice.textContent='A Twitch-lejátszó és chat a Twitch szolgáltatásához kapcsolódik, amely sütiket használhat. Engedélyezés esetén ezen a webhelyen 180 napig megjegyezzük a választást; bármikor visszavonható.';
 const privacy=doc.createElement('a');privacy.href=link.href;privacy.target='_blank';privacy.rel='noopener noreferrer';privacy.textContent='Adatvédelmi tájékoztató';
 const providerPrivacy=doc.createElement('a');providerPrivacy.href='https://www.twitch.tv/p/en/legal/privacy-notice/';providerPrivacy.target='_blank';providerPrivacy.rel='noopener noreferrer';providerPrivacy.textContent='Twitch-adatvédelem';
 const actions=doc.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px';
 const accept=doc.createElement('button'),deny=doc.createElement('button');for(const b of [accept,deny]){b.type='button';b.style.cssText='min-height:44px;padding:8px 12px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;cursor:pointer'}
 accept.textContent='Engedélyezem';deny.textContent='Nem engedélyezem';
 actions.append(accept,deny,privacy);if(privacy.href!==providerPrivacy.href)actions.append(providerPrivacy);
 panel.append(notice,actions);
 const firstNotice=!onTwitchPage&&!read(),header=doc.querySelector('header[data-native-sanci-shell-region="header"]');
 if(firstNotice&&header)header.after(panel);else footer.append(panel);
 const display=open=>{panel.hidden=!open;panel.style.display=open?'':'none';trigger.setAttribute('aria-expanded',String(open))};
 display(firstNotice);
 function notifyMedia(){
  // One stale preserved component cannot prevent the remaining authorized
  // subscribers from unloading. Surface errors without blocking the others.
  for(const listener of [...bus.listeners]){
   try{listener()}catch(error){if(typeof view.reportError==='function')view.reportError(error);else view.console?.error(error)}
  }
 }
 function notify(){
  view.clearTimeout(timer);const record=read();deny.textContent=record?.mode==='allow'?'Engedély visszavonása':'Nem engedélyezem';
  if(record)timer=view.setTimeout(notify,Math.min(86400000,Math.max(1,record.issuedAt+TWITCH_CONSENT_TTL-Date.now())));
  notifyMedia();
 }
 function decide(mode,event){
  if(disposed||!(event instanceof view.Event)||!event.isTrusted||!['allow','deny'].includes(mode))return false;
  const record={mode,issuedAt:Date.now()};
  try{view.localStorage.setItem(key,JSON.stringify(record));bus.local=null}catch{bus.local=record}
  display(false);footer.append(panel);notify();return true;
 }
 function changed(event){if(event.key===key||event.key===null){bus.local=null;display(false);footer.append(panel);notify()}}
 const toggle=event=>{if(event.isTrusted){const open=panel.hidden;footer.append(panel);display(open)}};
 trigger.addEventListener('click',toggle);accept.addEventListener('click',event=>{if(decide('allow',event))trigger.focus({preventScroll:true})});
 deny.addEventListener('click',event=>{if(decide('deny',event))trigger.focus({preventScroll:true})});
 view.addEventListener('storage',changed);view.addEventListener('focus',notify);notify();
 // A preserved media host may consult the caller's current footer reference.
 // Let the synchronous replacement finish before the follow-up reconciliation.
 view.queueMicrotask(()=>{if(!disposed&&bus.controller===controller)notify()});
 return {channel,applies:(scope,login)=>scope?.siteScope===''&&channel===String(login).toLowerCase(),read:()=>bus.controller?read()?.mode||'':'deny',decide,
  subscribe:fn=>{bus.listeners.add(fn);return()=>bus.listeners.delete(fn)},
  dispose:()=>{
   disposed=true;view.clearTimeout(timer);view.removeEventListener('storage',changed);view.removeEventListener('focus',notify);panel.remove();
   if(bus.controller===controller){
    bus.controller=null;
    // A replacement in the same render retains the explicit saved decision
    // and current page pause. A removed/invalid shell instead closes media.
    view.queueMicrotask(()=>{if(!bus.controller)notifyMedia()});
   }
  }};

}
// Closed identity fence for the one runtime-owned sibling control. A
// similarly named authored button is intentionally not accepted by live hide.
const adaptiveCloseByPlayer=new WeakMap();
// This preference is intentionally only the lifetime of the current document.
// Keep it across responsive Page Model rerenders, but never persist to storage,
// so another tab or a real navigation/reload uses the saved site-wide grant.
const stoppedTwitchByDocument=new WeakMap();
function documentStops(doc){
 let entries=stoppedTwitchByDocument.get(doc);
 if(!entries){entries=new Set();stoppedTwitchByDocument.set(doc,entries)}
 return entries;
}
export function isAdaptiveTwitchCloseControl(player,control){
 return Boolean(player&&control&&adaptiveCloseByPlayer.get(player)===control);
}
function activateAdaptiveTwitch(host,view,login,partner,scope,siteConsent){
 const button=host.querySelector('button.visual-embed-load'),fallback=host.querySelector('a.visual-embed-adaptive-fallback');
 if(!button||!fallback||!login)return;
 const small=button.querySelector('small'),title=host.dataset.embedTitle||'Twitch';
 const originalMinHeight=host.style.minHeight,originalLabel=button.getAttribute('aria-label');
 const remember=host.dataset.embedRememberTwitch==='true'&&Boolean(twitchConsentKey(scope,login,true));
 const persistentKey=twitchConsentKey(scope,login,true);
 const compact=remember&&host.dataset.embedCompactTwitch==='true';
 const site=remember&&siteConsent?.applies(scope,login)?siteConsent:null;
 const stoppable=Boolean(compact&&site&&partner);
 const stopKey=twitchConsentKey(scope,login,true),stops=documentStops(host.ownerDocument);
 let unsubscribeSite=()=>{};
 let frame=null,observer,localConsent='',localIssuedAt=0,jointAnnounced=false,disposed=false,expiryTimer=0,previousMode='',previousSiteDecision='',previousPaused=false,paintedToggle='';
 // Do not overlay a live player with controls. This sibling appears below it.
 const revoke=host.ownerDocument.createElement('button');revoke.type='button';revoke.textContent=compact?'×':'Twitch bezárása';revoke.setAttribute('aria-label','Twitch bezárása');revoke.title='Twitch bezárása és engedély visszavonása';revoke.className='visual-embed-adaptive-close';revoke.hidden=true;
 revoke.style.cssText='display:none;min-height:44px;min-width:44px;margin:6px auto 0;padding:6px 12px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;cursor:pointer';
 host.after(revoke);adaptiveCloseByPlayer.set(host,revoke);
 // Only a uniquely paired compact site-wide toggle may follow the chat.
 // Native desktop rows retain the authored player location; a true stacked
 // authored layout puts the same control after the chat, not over an iframe.
 const chatHost=stoppable?partner?.host:null,playerLeaf=host.closest('[data-node-id]'),chatLeaf=chatHost?.closest('[data-node-id]');
 const siblingPair=Boolean(chatHost&&playerLeaf&&chatLeaf&&playerLeaf!==chatLeaf&&playerLeaf.parentElement===chatLeaf.parentElement&&host.parentElement===playerLeaf&&chatHost.parentElement===chatLeaf);
 const originalChatHeight=chatHost?.style.height;
 if(siblingPair)adaptiveCloseByPlayer.set(chatHost,revoke);
 function placeToggle(active){
  if(!siblingPair)return;
  const a=playerLeaf.getBoundingClientRect(),b=chatLeaf.getBoundingClientRect();
  const overlap=Math.min(a.right,b.right)-Math.max(a.left,b.left);
  const stacked=active&&deviceForViewportWidth(view.innerWidth)!=='desktop'&&a.width>0&&b.width>0&&b.top>=a.bottom-1&&overlap>=Math.min(a.width,b.width)*.8;
  const target=stacked?chatHost:host;
  if(revoke.previousElementSibling!==target){
   const focused=host.ownerDocument.activeElement===revoke;
   // The chat widget has height:100% for desktop grid alignment. On a
   // stacked column, allow its natural content plus the new sibling control.
   chatHost.style.height=stacked?'auto':originalChatHeight;
   target.after(revoke);
   if(focused)revoke.focus({preventScroll:true});
  }
 }
 const display=(element,visible)=>{element.hidden=!visible;element.style.display=visible?'':'none'};
 const paintToggle=(active,paused)=>{
  const appearance=active?(paused?'start':'stop'):'revoke';
  if(paintedToggle!==appearance){
   paintedToggle=appearance;
   if(active){
    const text=host.ownerDocument.createElement('span');text.textContent=paused?'Indítás':'Bezárás';
    const mark=officialPlatformMark('twitch-official','https://www.twitch.tv/'+encodeURIComponent(login),'Twitch');
    const icon=host.ownerDocument.createElement('img');icon.src=mark;icon.alt='';icon.setAttribute('aria-hidden','true');icon.style.cssText='width:18px;height:20px;object-fit:contain;flex:0 0 auto';
    revoke.replaceChildren(icon,text);revoke.setAttribute('aria-label',paused?'Twitch indítása':'Twitch bezárása');
    revoke.title=paused?'Twitch-lejátszó és chat indítása':'Twitch-lejátszó és chat bezárása ezen az oldalon';
    revoke.style.backgroundColor='#211b23';revoke.style.color='#ffffff';revoke.style.borderColor='#6e4653';revoke.style.alignItems='center';revoke.style.justifyContent='center';revoke.style.gap='8px';revoke.style.fontWeight='600';
   }else{
    revoke.textContent=compact?'×':'Twitch bezárása';revoke.setAttribute('aria-label','Twitch bezárása');revoke.title='Twitch bezárása és engedély visszavonása';
    revoke.style.backgroundColor='transparent';revoke.style.color='inherit';revoke.style.borderColor='currentColor';revoke.style.gap='';revoke.style.fontWeight='';
   }
  }
 };
 const consent=()=>site?.read()==='allow'?(partner?'joint':'player'):site?.read()==='deny'?'':readTwitchSessionConsent(view,scope,login,remember)||(localConsent&&(!remember||Date.now()-localIssuedAt<TWITCH_CONSENT_TTL)?localConsent:'');
 const clientSize=axis=>{
  const box=host.getBoundingClientRect(),width=axis==='width';
  const client=width?host.clientWidth:host.clientHeight,offset=width?host.offsetWidth:host.offsetHeight,actual=width?box.width:box.height;
  // Include border and any transformed size in the fit calculation, never
  // count an artificially scaled-up 399px iframe as satisfying the minimum.
  return Math.min(client,offset?actual*client/offset:0);
 };
 const fits=()=>{
  const visibleWidth=clientSize('width');
  const layout=host.ownerDocument.documentElement,box=host.getBoundingClientRect();
  const arenaActive=host.dataset.embedMobileArena==='true';
  const pageLeft=box.left+view.scrollX,pageRight=box.right+view.scrollX;
  const clipped=arenaActive&&(pageLeft< -1||pageRight>layout.clientWidth+1);
  const overflow=arenaActive&&arenaViewportByDocument.get(host.ownerDocument)?.active()&&layout.scrollWidth>layout.clientWidth+1;
  const reason=visibleWidth<400?'width':clipped?'clip':overflow?'overflow':view.location.protocol!=='https:'?'https':'';
  if(reason){host.dataset.embedFallbackReason=reason;host.style.minHeight=originalMinHeight;return false}
  const border=Math.max(0,host.offsetHeight-host.clientHeight);
  // A whole-document mobile viewport can produce fractional CSS rectangles.
  // Keep an actual rendered height above Twitch's strict 300px minimum.
  host.style.minHeight=(302+border)+'px';
  const heightOK=clientSize('height')>=300;
  if(heightOK)delete host.dataset.embedFallbackReason;else host.dataset.embedFallbackReason='height';
  return heightOK;
 };
 const releaseFrame=()=>{if(!frame)return;const focused=host.ownerDocument.activeElement===frame;frame.remove();frame=null;if(focused){const next=fits()?button:fallback;display(next,true);next.focus({preventScroll:true})}};
 const open=()=>{
  if(frame||!fits())return false;
  const url=buildEmbedUrl({provider:'twitch-live',source:host.dataset.embedSource},view.location.hostname);if(!url)return false;
  const iframe=host.ownerDocument.createElement('iframe');iframe.className='visual-embed-frame';iframe.title=title;iframe.loading=compact?'eager':'lazy';iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allow='encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;
  if(host.dataset.embedSandbox==='true')iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
  const focus=host.ownerDocument.activeElement===button;
  display(button,false);display(fallback,false);host.append(iframe);frame=iframe;
  const box=iframe.getBoundingClientRect();
  if(box.width<400||box.height<300){releaseFrame();display(button,false);display(fallback,true);return false}
  iframe.src=url;if(focus)iframe.focus({preventScroll:true});return true;
 };
 const reconcile=()=>{
  if(!host.isConnected){if(!disposed){disposed=true;observer?.disconnect();if(!observer)view.removeEventListener('resize',reconcile);view.removeEventListener('storage',storageChanged);view.removeEventListener('focus',reconcile);view.clearTimeout(expiryTimer);unsubscribeSite();if(siblingPair)chatHost.style.height=originalChatHeight;revoke.remove()}return}
  const wide=fits(),mode=consent(),siteDecision=site?.read()||'';
  const toggleActive=stoppable&&siteDecision==='allow';
  if(!toggleActive&&stopKey)stops.delete(stopKey);
  const paused=Boolean(toggleActive&&stops.has(stopKey));
  const arenaActive=host.dataset.embedMobileArena==='true'&&arenaViewportByDocument.get(host.ownerDocument)?.active();
  revoke.style.minWidth=revoke.style.minHeight=arenaActive?'60px':'44px';
  if(!wide||!mode||paused)releaseFrame();
  if(previousMode==='joint'&&mode!=='joint'||siteDecision==='deny'&&previousSiteDecision!=='deny'||paused&&!previousPaused)partner?.close?.();
  previousSiteDecision=siteDecision;
  const newlyJoint=mode==='joint'&&(previousMode!=='joint'||previousPaused&&!paused);
  previousMode=mode;previousPaused=paused;
  if(wide&&mode&&!frame&&!paused)open();
  if(mode==='joint'&&!paused&&(remember||wide&&frame))partner?.openRemembered?.(remember,newlyJoint);
  if(remember){
   // A narrow visitor can explicitly authorize both media and future playback
   // using its unique, same-channel native chat button instead of a hidden player.
   partner?.configureRemember?.(!paused&&((!wide&&!mode)||mode==='player')?grantJointFromChat:null,compact&&mode==='joint',Boolean(site),Boolean(paused||site&&wide&&!mode));
   view.clearTimeout(expiryTimer);
   const grant=persistentGrant(view,persistentKey);
   // A global decision has its own expiry timer in the validated footer controller.
   if(mode&&!siteDecision&&(grant?.issuedAt||localIssuedAt)){const deadline=(grant?.issuedAt||localIssuedAt)+TWITCH_CONSENT_TTL;
    expiryTimer=view.setTimeout(reconcile,Math.min(86400000,Math.max(1,deadline-Date.now())));}
  }
  const actualFrame=frame?.getBoundingClientRect();
  if(actualFrame&&(actualFrame.width<400||actualFrame.height<300))releaseFrame();
  jointAnnounced=Boolean(wide&&partner&&(remember||partner.available?.()));
  button.setAttribute('aria-label',jointAnnounced?title+' – Twitch-lejátszó és chat betöltése':originalLabel||title);
  if(small)small.textContent=remember
   ?(jointAnnounced?'A lejátszó és a chat':'A lejátszó')+' a Twitchhez kapcsolódik, ha elfér (sütiket használhat). Engedélyezés e böngészőben 180 napra, bármikor visszavonható.'
   :jointAnnounced?'A lejátszó és a chat erre a böngészőlapra engedélyezhető.':'A lejátszó erre a böngészőlapra engedélyezhető.';
  if(remember)button.setAttribute('aria-label',(jointAnnounced||site?'Twitch-lejátszó és chat':'Twitch-lejátszó')+' engedélyezése '+(site?'ezen a webhelyen ':'')+'180 napra');
  if(site&&small)small.textContent='A Twitch-lejátszó és chat (külső sütik) engedélyezése ezen a webhelyen 180 napra, a láblécben bármikor visszavonható.';
  display(button,wide&&!frame&&!paused);display(fallback,!wide&&!paused);display(revoke,Boolean(mode||frame));
  paintToggle(toggleActive,paused);placeToggle(toggleActive);
  if(toggleActive&&(mode||frame))revoke.style.display='inline-flex';
 };
 const grantJointFromChat=event=>{
  if(!remember||!(event instanceof view.Event)||!event.isTrusted||!host.isConnected||!partner?.available()||consent()==='joint')return;
  if(site){site.decide('allow',event);return}
  localIssuedAt=Date.now();localConsent=grantTwitchSessionConsent(view,scope,login,'joint',event,true)?'':'joint';
  reconcile();
 };
 button.addEventListener('click',event=>{
  if(!(event instanceof view.Event)||!event.isTrusted||!host.isConnected||button.hidden||!fits())return;
  const joint=jointAnnounced&&Boolean(partner)&&(remember||partner.available?.());
  if(!open())return;
  const mode=joint?'joint':'player';
  if(site){site.decide('allow',event);if(joint)partner.open(event);reconcile();return}
  localIssuedAt=Date.now();localConsent=grantTwitchSessionConsent(view,scope,login,mode,event,remember)?'':mode;
  if(joint)partner.open(event);reconcile();
 });
 revoke.addEventListener('click',event=>{
  if(!(event instanceof view.Event)||!event.isTrusted)return;
  if(stoppable&&site?.read()==='allow'&&stopKey){
   if(stops.has(stopKey))stops.delete(stopKey);else stops.add(stopKey);
   reconcile();revoke.focus({preventScroll:true});return;
  }
  if(site?.read()==='allow')site.decide('deny',event);
  revokeTwitchSessionConsent(view,scope,login);localConsent='';releaseFrame();partner?.close?.();
  reconcile();(button.hidden?fallback:button).focus({preventScroll:true});
 });
 const storageChanged=event=>{
  if(remember&&(event.key===persistentKey||event.key===null)){
   localConsent='';reconcile();
  }
 };
 if(site)unsubscribeSite=site.subscribe(reconcile);
 if(remember){view.addEventListener('storage',storageChanged);view.addEventListener('focus',reconcile)}
 if(typeof view.ResizeObserver==='function'){observer=new view.ResizeObserver(reconcile);observer.observe(host);if(partner?.host)observer.observe(partner.host)}
 else view.addEventListener('resize',reconcile,{passive:true});
 reconcile();
}
// Explicit author opt-in on a single, paired public Twitch arena. This is
// the browser's whole-document viewport (not an iframe transform), with the
// complete layout visible and normal user zoom allowed. Never change Editor,
// preview, mouse/desktop, sub-320 phones or landscape layouts.
const arenaViewportByDocument=new WeakMap();
function configureTwitchArenaViewport(root,view,enabled){
 const doc=root.ownerDocument??root;
 const old=arenaViewportByDocument.get(doc);
 if(!enabled){
  old?.dispose();return;
 }
 if(old?.root===root){old.sync();return}
 old?.dispose();
 const meta=doc.querySelector('meta[name="viewport"]');
 if(!meta||meta.content.replace(/\s/g,'')!=='width=device-width,initial-scale=1')return;
 const initial=meta.content,expanded='width=424';
 let changed=false,disposed=false;
 const sync=()=>{
  if(disposed)return;
  if(!root.isConnected){dispose();return}
  const width=Number(view.screen?.width),height=Number(view.screen?.height);
  const layoutWidth=doc.documentElement.clientWidth;
  const isTouch=view.navigator.maxTouchPoints>0||view.matchMedia('(any-pointer:coarse)').matches||view.matchMedia('(pointer:coarse)').matches;
  const orientation=view.screen?.orientation?.type;
  const portrait=typeof orientation==='string'?orientation.startsWith('portrait'):height>width&&view.matchMedia('(orientation: portrait)').matches;
  const small=width>=320&&width<416;
  // Browser desktop-site mode may expose the physical touchscreen dimensions
  // but use a wide layout viewport. Keep that deliberate desktop view intact.
  // Never infer a small device from a temporarily pinched visual viewport.
  const eligible=small&&portrait&&isTouch&&(changed||layoutWidth>=320&&layoutWidth<=440);
  if(eligible&&!changed){meta.content=expanded;changed=true}
  else if(!eligible&&changed){if(meta.content===expanded)meta.content=initial;changed=false}
 };
 const dispose=()=>{
  if(disposed)return;disposed=true;
  view.removeEventListener('resize',sync);view.removeEventListener('orientationchange',sync);view.removeEventListener('pageshow',sync);
  if(changed&&meta.content===expanded)meta.content=initial;
  if(arenaViewportByDocument.get(doc)?.root===root)arenaViewportByDocument.delete(doc);
 };
 arenaViewportByDocument.set(doc,{root,sync,dispose,active:()=>changed});
 view.addEventListener('resize',sync,{passive:true});view.addEventListener('orientationchange',sync,{passive:true});view.addEventListener('pageshow',sync);
 sync();
}
const activated=new WeakSet();
export function activateEmbeds(root,{twitchChatConsent,twitchConsentScope,twitchSiteConsent}={}){
 if(!root||typeof root.querySelectorAll!=='function')return;
 const view=(root.ownerDocument??root).defaultView;
 if(!view)return;
 const players=[...root.querySelectorAll('.visual-embed-player[data-embed-provider]')];
 const liveChannel=host=>{
  if(host.dataset.embedEditor==='true'||host.dataset.embedProvider!=='twitch-live')return '';
  try{return parseEmbedSource('twitch-live',host.dataset.embedSource).id.toLowerCase()}catch{return ''}
 };
 const channels=new Map();
 for(const host of players){
  const login=liveChannel(host);
  if(login)channels.set(login,(channels.get(login)||0)+1);
 }
 const liveHosts=players.filter(host=>liveChannel(host));
 const arena=liveHosts.length===1?liveHosts[0]:null;
 const arenaChannel=arena?liveChannel(arena):'';
 const arenaPartner=arenaChannel?twitchChatConsent?.(arenaChannel):null;
 configureTwitchArenaViewport(root,view,Boolean(arena&&arena.dataset.embedMobileArena==='true'&&arena.dataset.embedAdaptiveTwitch==='true'&&arena.dataset.embedRememberTwitch==='true'&&arena.dataset.embedCompactTwitch==='true'&&arenaPartner?.count===1&&twitchConsentKey(twitchConsentScope,arenaChannel,true)));
 for(const host of players){
  if(host.dataset.embedEditor==='true')continue;
  if(activated.has(host))continue;
  activated.add(host);
  const button=host.querySelector('button.visual-embed-load');
  const login=liveChannel(host),selection=login?twitchChatConsent?.(login):null;
  // Opting in requests genuine consent even if an older Embed had automatic
  // loading configured. Ambiguity never authorizes more than a player alone.
  const requiresClick=Boolean(selection?.count);
  // Older embeds have no revocable site-wide integration. On a site with
  // explicit Twitch preferences, never let those autoplay before a true
  // individual visitor click, even when the legacy model enables it.
  const posterGated=host.dataset.embedProvider==='tiktok'&&host.dataset.embedPoster==='true';
  const siteGated=Boolean(twitchSiteConsent&&twitchConsentScope?.siteScope===''&&String(host.dataset.embedProvider).startsWith('twitch-'));
  const partner=selection?.count===1&&channels.get(login)===1?selection:null;
  if(host.dataset.embedAdaptiveTwitch==='true'&&login){activateAdaptiveTwitch(host,view,login,partner,channels.get(login)===1?twitchConsentScope:undefined,twitchSiteConsent);continue}
  const originalLabel=button?.getAttribute('aria-label'),small=button?.querySelector('small'),originalNotice=small?.textContent;
  const originalMinHeight=host.style.minHeight;
  let jointAnnounced=false,observer;
  const syncMinimumHeight=()=>{
   if(requiresClick&&host.clientWidth>=400){
    const border=Math.max(0,host.offsetHeight-host.clientHeight);
    host.style.minHeight=(300+border)+'px';
   }else host.style.minHeight=originalMinHeight;
  };
  const updateConsentLabel=()=>{
   if(!host.isConnected||!host.contains(button)){observer?.disconnect();return}
   jointAnnounced=Boolean(partner?.available()&&view.location.protocol==='https:'&&host.clientWidth>=400);
   // Twitch non-interactive video minimum is 400×300. Apply the extra
   // minimum height only to the new joint mode, not existing layouts.
   syncMinimumHeight();
   button.setAttribute('aria-label',jointAnnounced?(host.dataset.embedTitle||'Twitch')+' – Twitch-lejátszó és chat betöltése':originalLabel||'');
   if(small)small.textContent=jointAnnounced?'A lejátszó és a chat ezzel a kattintással kapcsolódik a Twitchhez.':originalNotice;
  };
  if(button&&partner){
   if(typeof view.ResizeObserver==='function'){
    observer=new view.ResizeObserver(updateConsentLabel);observer.observe(host);observer.observe(partner.host);
   }
   updateConsentLabel();
  }
  const replacePlayer=element=>{
   // Keep a keyboard visitor at the content they just activated. Automatic
   // or programmatic loading must not move focus from another control.
   const restoreFocus=button&&host.ownerDocument.activeElement===button;
   observer?.disconnect();
   host.replaceChildren(element);
   if(restoreFocus)element.focus({preventScroll:true});
  };
  const load=(event)=>{
   const profile=host.dataset.embedProvider==='tiktok-profile';
   if(profile&&(!event?.isTrusted||!host.isConnected||!host.contains(button)))return;
   if((requiresClick||siteGated||posterGated)&&(!event?.isTrusted||!host.isConnected||!host.contains(button)))return;
   // Twitch documents a 400px minimum player width. On narrower cards,
   // offer the verified canonical link instead of pretending the embed works.
   const narrow=requiresClick?host.clientWidth<400:host.getBoundingClientRect().width<400;
   if(String(host.dataset.embedProvider).startsWith('twitch-')&&(narrow||requiresClick&&view.location.protocol!=='https:')){
    try{
     const parsed=parseEmbedSource(host.dataset.embedProvider,host.dataset.embedSource);
     const link=host.ownerDocument.createElement('a');link.className='visual-embed-external';
     link.href=parsed.provider==='twitch-live'?'https://www.twitch.tv/'+encodeURIComponent(parsed.id):'https://www.twitch.tv/videos/'+encodeURIComponent(parsed.id);
     link.target='_blank';link.rel='noopener noreferrer';
     link.textContent=narrow?'A Twitch-lejátszóhoz szélesebb hely kell. Megnyitás Twitch-en (új lapon).':'A beágyazott lejátszóhoz HTTPS kell. Megnyitás Twitch-en (új lapon).';
     replacePlayer(link);
    }catch{}
    return;
   }
   let url=buildEmbedUrl({provider:host.dataset.embedProvider,source:host.dataset.embedSource},view.location.hostname);
   if(!url)return;
   // TikTok's official player accepts autoplay=1. Request playback only
   // after the visitor's trusted click on the native cover, never on load.
   if(posterGated){const play=new URL(url);play.searchParams.set('autoplay','1');url=play.href}
   if(requiresClick)syncMinimumHeight();
   const iframe=host.ownerDocument.createElement('iframe');
   iframe.className='visual-embed-frame';
   iframe.src=url;iframe.title=host.dataset.embedTitle||'Beágyazott videó';
   iframe.loading='lazy';iframe.referrerPolicy='strict-origin-when-cross-origin';
   iframe.allow=(posterGated?'autoplay; ':'')+'encrypted-media; picture-in-picture; fullscreen';
   // New authored provider nodes opt in to an explicit cross-origin player
   // sandbox. Keep the approved video runtime, but deny top navigation,
   // popups, form submission and additional permissions.
   if(host.dataset.embedSandbox==='true')iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
   if(profile){
    iframe.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
    iframe.referrerPolicy='no-referrer';iframe.removeAttribute('allow');iframe.setAttribute('credentialless','');
    host.dataset.embedLoaded='true';
   }else iframe.allowFullscreen=true;
   // Never load chat without an advertised, still valid pairing and the
   // same trusted click that successfully created the player iframe.
   const loadChat=jointAnnounced&&host.clientWidth>=400&&host.clientHeight>=300&&partner?.available();
   replacePlayer(iframe);
   if(loadChat)partner.open(event);
  };
  if(button)button.addEventListener('click',load,{once:!requiresClick&&!siteGated&&!posterGated&&host.dataset.embedProvider!=='tiktok-profile'});
  if(host.dataset.embedClick==='false'&&!requiresClick&&!siteGated&&!posterGated&&host.dataset.embedProvider!=='tiktok-profile')load();
 }
}
