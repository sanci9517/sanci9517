/* Native, consent-on-click Twitch chat. The Page Model stores no credentials,
 * viewer messages, arbitrary iframe source or remote metadata. Unlike a video
 * iframe, the chat sandbox uses exactly Twitch's documented chat permissions:
 * https://dev.twitch.tv/docs/embed/chat
 * Login popups may leave the sandbox; the embedded frame cannot navigate the
 * top-level page. No media/device feature permissions are granted. */
export const TWITCH_CHAT_SANDBOX = 'allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals';
// Twitch's official example uses 350px. Our layout uses that conservative
// minimum; narrow cards keep the canonical external channel link instead.
export const TWITCH_CHAT_MIN_WIDTH = 350;
export const TWITCH_CHAT_MIN_HEIGHT = 300;
const TYPE = 'twitchchat';
const MIN_WIDTH_MESSAGE='A beágyazott chathez szélesebb hely kell. A Twitch-csatornát közvetlenül is megnyithatod.';
const SHARED_PREVIEW_MESSAGE='A publikált oldalon az azonos csatorna lejátszójának betöltőgombja a chatet is megnyithatja.';
const PREVIEW_MESSAGE='Szerkesztési előnézet: a chat nem kapcsolódik a Twitchhez.';
const CONSENT_MESSAGE='A beszélgetést csak betöltéskor kapcsoljuk a Twitch szolgáltatásához. Írni Twitch-fiókkal tudsz.';
const HTTPS_MESSAGE='A chat beágyazásához biztonságos HTTPS webhely szükséges. A Twitch-csatornát közvetlenül is megnyithatod.';
const CONTROLS=/[\u0000-\u001f\u007f]/u;

function login(value){
  if(typeof value!=='string'||CONTROLS.test(value))return '';
  const trimmed=value.trim();
  return /^[A-Za-z0-9_]{3,25}$/.test(trimmed)?trimmed.toLowerCase():'';
}
function title(value){
  if(typeof value!=='string'||CONTROLS.test(value))return '';
  const trimmed=value.trim();
  return trimmed&&trimmed.length<=140?trimmed:'';
}
function hostname(value){
  if(typeof value!=='string'||value.length>253||value!==value.trim())return '';
  const host=value.toLowerCase();
  // Only a DNS/IP hostname, never scheme, port, userinfo, slash, query or
  // trailing dot. The caller supplies ownerDocument.defaultView.location.
  return host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))?host:'';
}

export function buildTwitchChatUrl(channel,parentHost,protocol,darkTheme=false){
  const name=login(channel),parent=hostname(parentHost);
  if(!name||!parent||protocol!=='https:')return '';
  const url=new URL('https://www.twitch.tv/embed/'+encodeURIComponent(name)+'/chat');
  url.searchParams.set('parent',parent);
  // Twitch staff recommends the standalone embed darkpopout flag.
  return url.href+(darkTheme===true?'&darkpopout':'');
}
const channelUrl=channel=>{
  const name=login(channel);
  return name?'https://www.twitch.tv/'+encodeURIComponent(name):'';
};
export function twitchChatFields(field){
  return {[TYPE]:[
    field('channel','Twitch-csatorna neve','text',{max:25,help:'A csatorna Twitch-felhasználóneve (3–25 betű, szám vagy aláhúzás). Nem URL vagy beágyazási kód.'}),
    field('title','Chat címe','text',{max:140,help:'A chat látható, akadálymentes címe. A külső szolgáltatás csak a látogató kattintására töltődik be.'}),
    field('darkTheme','Sötét Twitch-chat','boolean',{help:'A Twitch saját darkpopout beállítását kéri a beágyazott chathez; kikapcsolva marad a Twitch alapértelmezett témája.'}),
    field('loadWithPlayer','Betöltés a Twitch-lejátszó gombjával','boolean',{help:'Azonos csatornához egyetlen élő Twitch-lejátszó és egyetlen ilyen chat szükséges. A chat külön gombja is megmarad.'})
  ]};
}
export function twitchChatDefaults(type){
  return type===TYPE?{channel:'',title:'Twitch-chat',loadWithPlayer:false,darkTheme:false}:{};
}
export function twitchChatIssue(type,props){
  if(type!==TYPE)return null;
  if(!login(props?.channel))return {field:'channel',message:'Adj meg érvényes, 3–25 karakteres Twitch-csatornanevet.'};
  if(Object.hasOwn(props??{},'darkTheme')&&typeof props.darkTheme!=='boolean')return {field:'darkTheme',message:'Válassz érvényes Twitch-chat témát.'};
  if(!title(props?.title))return {field:'title',message:'Adj meg érthető, legfeljebb 140 karakteres chatcímet.'};
  return null;
}
export function twitchChatHtml(node,props,{esc,id,editor=false,preview=false}){
  if(node?.type!==TYPE)return null;
  const issue=twitchChatIssue(TYPE,props);
  if(issue)return '<div class="visual-embed-empty">'+esc(editor?issue.message:'A Twitch-chat jelenleg nem érhető el.')+'</div>';
  const channel=login(props.channel),label=title(props.title),shared=props.loadWithPlayer===true;
  if(editor||preview)return '<div class="creator-twitch-chat creator-twitch-chat-preview" role="group" aria-label="'+esc(label)+'"><strong>'+esc(label)+'</strong><p>'+esc(PREVIEW_MESSAGE)+'</p>'+(shared?'<p>'+esc(SHARED_PREVIEW_MESSAGE)+'</p>':'')+'<span>'+esc('Twitch: '+channel)+'</span></div>';
  const frameId=id+'-twitchchat-frame';
  return '<div class="creator-twitch-chat" role="region" aria-label="'+esc(label)+'" data-twitch-chat-channel="'+esc(channel)+'" data-twitch-chat-title="'+esc(label)+'"'+(shared?' data-twitch-chat-with-player="true"':'')+(props.darkTheme===true?' data-twitch-chat-dark-theme="true"':'')+'>'+
    '<strong class="creator-twitch-chat-title">'+esc(label)+'</strong>'+
    '<p class="creator-twitch-chat-notice">'+esc(CONSENT_MESSAGE)+'</p>'+
    '<div class="creator-twitch-chat-controls">'+
    '<button type="button" data-twitch-chat-toggle aria-expanded="false" aria-controls="'+esc(frameId)+'" hidden disabled>Chat betöltése</button>'+
    '<a data-twitch-chat-fallback href="'+esc(channelUrl(channel))+'" target="_blank" rel="noopener noreferrer">Megnyitás a Twitchen (új lapon)</a>'+
    '</div><p data-twitch-chat-status role="status" aria-live="polite" aria-atomic="true"></p>'+
    '<div class="creator-twitch-chat-frame" data-twitch-chat-frame id="'+esc(frameId)+'" hidden></div></div>';
}

const activeRoots = new WeakMap();
function prepareHost(host,view){
  const button=host.querySelector('[data-twitch-chat-toggle]'),frame=host.querySelector('[data-twitch-chat-frame]'),
    fallback=host.querySelector('[data-twitch-chat-fallback]'),status=host.querySelector('[data-twitch-chat-status]'),notice=host.querySelector('.creator-twitch-chat-notice'),heading=host.querySelector('.creator-twitch-chat-title'),controls=host.querySelector('.creator-twitch-chat-controls');
  if(!button||!frame||!fallback||!status)return null;
  const channel=login(host.dataset.twitchChatChannel),label=title(host.dataset.twitchChatTitle);
  const externalUrl=channelUrl(channel);
  if(!channel||!label||!externalUrl)return null;
  const state={preview:false,button,frame,fallback,status,consentScope:null,readConsent:null,manualClosed:false,rememberJoint:null,adaptiveRemember:false,compact:false,siteRemember:false,siteSuppressed:false};
  const text=value=>{if(status.textContent!==value)status.textContent=value};
  const syncNotice=()=>{
    if(!notice)return;
    const jointlyRemembered=state.adaptiveRemember&&!frame.hidden;
    notice.hidden=jointlyRemembered||state.siteSuppressed;status.hidden=jointlyRemembered||state.siteSuppressed;
    if(heading)heading.hidden=state.siteSuppressed||state.compact&&jointlyRemembered;
    if(controls){
      const hide=state.siteSuppressed||state.compact&&jointlyRemembered;
      const focus=hide&&controls.contains(host.ownerDocument.activeElement);
      controls.hidden=hide;
      if(focus)frame.querySelector('iframe')?.focus({preventScroll:true});
    }
    if(jointlyRemembered)return;
    const message=state.rememberJoint?'A lejátszó és chat a Twitchhez kapcsolódik (sütiket használhat). Engedélyezés '+(state.siteRemember?'ezen a webhelyen ':'e böngészőben ')+'180 napra, bármikor visszavonható.':CONSENT_MESSAGE;
    if(notice.textContent!==message)notice.textContent=message;
    const buttonLabel=state.rememberJoint?'Twitch-lejátszó és chat engedélyezése '+(state.siteRemember?'ezen a webhelyen ':'')+'180 napra':'Chat betöltése';
    if(frame.hidden&&button.textContent!==buttonLabel)button.textContent=buttonLabel;
  };
  const configureRemember=(callback,compact=false,siteRemember=false,siteSuppressed=false)=>{
    state.adaptiveRemember=true;state.rememberJoint=typeof callback==='function'?callback:null;state.compact=compact===true;state.siteRemember=siteRemember===true;state.siteSuppressed=siteSuppressed===true;syncNotice();
  };
  const collapse=({restoreFocus=false}={})=>{
    if(frame.childElementCount)frame.replaceChildren();
    frame.hidden=true;button.setAttribute('aria-expanded','false');button.textContent='Chat betöltése';syncNotice();
    if(restoreFocus&&fallback.hasAttribute('href'))fallback.focus({preventScroll:true});
  };
  const chatUrl=()=>buildTwitchChatUrl(channel,view.location.hostname,view.location.protocol,host.dataset.twitchChatDarkTheme==='true');
  const wide=()=>host.getBoundingClientRect().width>=TWITCH_CHAT_MIN_WIDTH;
  const setUnavailable=message=>{
    const active=host.ownerDocument.activeElement;
    const focusInFrame=active===button||frame.contains(active);
    collapse({restoreFocus:focusInFrame});
    button.disabled=true;button.hidden=true;text(message);
  };
  const fit=()=>{
    if(state.preview){setUnavailable(PREVIEW_MESSAGE);fallback.removeAttribute('href');fallback.removeAttribute('target');fallback.setAttribute('aria-disabled','true');return false}
    fallback.href=externalUrl;fallback.target='_blank';fallback.removeAttribute('aria-disabled');
    if(!chatUrl()){setUnavailable(HTTPS_MESSAGE);return false}
    if(!wide()){setUnavailable(MIN_WIDTH_MESSAGE);return false}
    button.disabled=false;button.hidden=state.siteSuppressed&&frame.hidden;
    text(frame.hidden?'':'A Twitch-chat beágyazása aktív.');
    return true;
  };
  const available=()=>host.isConnected&&!state.preview&&Boolean(chatUrl())&&wide();
  const openFrame=()=>{
    if(!available()||!fit()||!frame.hidden)return false;
    const url=chatUrl();
    if(!url)return false;
    const iframe=host.ownerDocument.createElement('iframe');
    iframe.className='creator-twitch-chat-iframe';iframe.title=label;
    iframe.setAttribute('sandbox',TWITCH_CHAT_SANDBOX);
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    // Explicitly deny feature permissions; Twitch's documented chat sandbox
    // permits storage activation and login popups, not sensors or media.
    iframe.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; display-capture 'none'");
    iframe.width='100%';iframe.height='450';
    // Set source only here, after the actual consent event and all checks.
    iframe.src=url;
    frame.replaceChildren(iframe);frame.hidden=false;
    button.setAttribute('aria-expanded','true');button.textContent='Chat bezárása';syncNotice();
    text('A Twitch-chat beágyazása aktív.');
    return true;
  };
  const open=event=>{
    // A real player or chat button event may consent, never a custom event.
    if(!(event instanceof view.Event)||!event.isTrusted)return false;
    state.manualClosed=false;return openFrame();
  };
  const openRemembered=(remember=false,newlyJoint=false)=>{
    if(state.readConsent?.(view,state.consentScope,channel,remember)!=='joint')return false;
    if(remember&&newlyJoint)state.manualClosed=false;
    return !state.manualClosed&&openFrame();
  };
  const close=()=>{state.manualClosed=true;collapse();text('A Twitch-chat bezárva.')};
  const click=event=>{
    if(!event.isTrusted||!available()||button.disabled||!fit())return;
    if(!frame.hidden){close();return}
    if(open(event))state.rememberJoint?.(event);
  };
  button.addEventListener('click',click);
  return {state,fit,available,open,openRemembered,close,configureRemember,channel,dispose:()=>{button.removeEventListener('click',click);collapse()}};
}

/** Call with the published canvas and its preview flag after every render.
 * One root observer tracks current hosts and unloads disconnected old hosts
 * on refresh. Preview and Editor never instantiate a remote frame. */
export function activateTwitchChats(root,{preview=false,twitchConsentScope,readTwitchConsent}={}){
  if(!root?.querySelectorAll||!root.ownerDocument?.defaultView)return;
  const view=root.ownerDocument.defaultView;
  let runtime=activeRoots.get(root);
  if(!runtime){
    runtime={hosts:new Map(),observer:null};
    if(typeof view.ResizeObserver==='function')runtime.observer=new view.ResizeObserver(entries=>{
      for(const {target} of entries){
        const host=runtime.hosts.get(target);
        if(!host)continue;
        if(!target.isConnected){host.dispose();runtime.hosts.delete(target);runtime.observer.unobserve(target)}
        else host.fit();
      }
    });
    activeRoots.set(root,runtime);
  }
  const current=new Set(root.querySelectorAll('.creator-twitch-chat[data-twitch-chat-channel]'));
  for(const [host,entry] of runtime.hosts){
    if(current.has(host))continue;
    entry.dispose();runtime.observer?.unobserve(host);runtime.hosts.delete(host);
  }
  for(const host of current){
    let entry=runtime.hosts.get(host);
    if(!entry){
      entry=prepareHost(host,view);
      if(!entry)continue;
      runtime.hosts.set(host,entry);runtime.observer?.observe(host);
    }
    entry.state.preview=preview===true;
    entry.state.consentScope=preview?null:twitchConsentScope;
    entry.state.readConsent=preview?null:readTwitchConsent;
    entry.fit();
  }
  if(preview)return undefined;
  // Only runtime-attached native hosts on the same canvas may participate.
  // An ambiguous configuration never opens multiple chat frames.
  return channel=>{
    const normalized=login(channel);
    if(!normalized)return {count:0};
    const matches=[...runtime.hosts].filter(([host,entry])=>root.contains(host)&&host.dataset.twitchChatWithPlayer==='true'&&entry.channel===normalized&&!entry.state.preview);
    if(matches.length!==1)return {count:matches.length};
    const [[host,entry]]=matches;
    return {count:1,host,available:entry.available,open:entry.open,openRemembered:entry.openRemembered,close:entry.close,configureRemember:entry.configureRemember};
  };
}
