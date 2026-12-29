/* Own local-grant intersection only; no app-global scopes, secret tokens,
 * automatic OAuth, mutation or polling. */
(()=>{
 'use strict';
 const uid=/^[1-9][0-9]{0,31}$/u,connectionId=/^[A-Za-z0-9_-]{1,120}$/u,scope=/^[a-z0-9_]+(?::[a-z0-9_]+){1,3}$/u,validScope=x=>typeof x==='string'&&x.length<=128&&scope.test(x),validList=x=>Array.isArray(x)&&x.length<=256&&x.every(validScope)&&new Set(x).size===x.length;
 const roles={'own-account':'Saját kapcsolt fiók','broadcaster':'Saját műsorszolgáltató','developer-owner':'Saját fejlesztői erőforrás','moderator':'Saját Twitch-moderátori szerep','operator':'Külön üzemeltetői határ'};
 const constraints={target:'Pontos cél és külön megerősítés kell.',beta:'Twitch béta- és munkamenet-jogosultság nincs ellenőrizve.','monetized-beta':'Twitch monetizáció és béta-alkalmasság nincs ellenőrizve.',ownership:'A konkrét erőforrás tulajdonjoga nincs ellenőrizve.',provider:'Twitch műveleti jogosultság nincs ellenőrizve.',excluded:'Nem elérhető ebből a creator eszközből.',none:'Twitch műveleti jogosultság nincs ellenőrizve.'};
 const stages={extra:'Haladó olvasás',native:'Haladó olvasás + natív beállítási írási kapu',chat:'Haladó olvasás + kézi chat írási kapu',media:'Haladó olvasás + média írási kapu',read:'Saját csatorna alap olvasási kapuja',moderation:'Saját csatorna moderációs írási kapuja',first:'Első munkaterület fejlesztői riportja',operator:'Külön üzemeltetői terv'};
 const scopeStates={'not-applicable':'Nincs creator hozzáférés','not-required':'Nincs külön scope','confirmed':'Helyi hozzáférés egyezik','unconfirmed':'Hozzáférés nem igazolt','missing':'Szükséges scope hiányzik'};
 const ids=['guest-read','guest-write','extension-installed','extension-active','extension-write','profile-write','chat-color','block-list','moderated-channels','moderator-read','moderator-write','vip-read','vip-write','account-block','vod-delete','whisper','power-up','extension-analytics','game-analytics','conduits','drops','extension-secrets','stream-key'];
 const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
 function review(value,auth){
  if(!plain(value)||value.version!==1||!Number.isInteger(value.catalogVersion)||value.catalogVersion<1||!Array.isArray(value.rows)||value.rows.length!==ids.length)return null;
  const seen=new Set(),confirmed=new Set(auth.confirmedScopes),local=new Set([...auth.confirmedScopes,...auth.unconfirmedScopes]);
  for(const r of value.rows){
   if(!plain(r)||!ids.includes(r.id)||seen.has(r.id)||typeof r.label!=='string'||r.label.length<1||r.label.length>120||/[\u0000-\u001f\u007f]/u.test(r.label)||!['T','F','K'].includes(r.coverage)||!Object.hasOwn(roles,r.actor)||!Object.hasOwn(constraints,r.constraint)||!Object.hasOwn(stages,r.stage)||!validList(r.scopes)||r.scopes.length>4||!validList(r.selectableScopes)||r.selectableScopes.some(s=>!r.scopes.includes(s))||typeof r.stageEnabled!=='boolean')return null;
   const restricted=r.coverage==='K',first=r.coverage==='F';
   const expectedCoverage=['conduits','drops','extension-secrets','stream-key'].includes(r.id)?'K':['extension-analytics','game-analytics'].includes(r.id)?'F':'T';
   if(r.coverage!==expectedCoverage||Object.keys(r).some(k=>!['id','label','coverage','stage','scopes','actor','constraint','selectableScopes','stageEnabled','scopeStatus','state','providerAvailability'].includes(k)))return null;
   if(restricted!==(r.stage==='operator')||first!==(r.stage==='first')||restricted&&(r.stageEnabled||r.scopes.length||r.actor!=='operator')||r.providerAvailability!==(restricted?'excluded':'unknown'))return null;
   const scopeStatus=restricted?'not-applicable':!auth.hasAuthorized?'unconfirmed':!r.scopes.length?'not-required':r.scopes.some(s=>confirmed.has(s))?'confirmed':r.scopes.some(s=>local.has(s))?'unconfirmed':'missing';
   const state=!r.stageEnabled||restricted||scopeStatus==='missing'||scopeStatus==='unconfirmed'?'blocked':'eligible';
   if(r.scopeStatus!==scopeStatus||r.state!==state)return null;
   seen.add(r.id);
  }
  return value.rows;
 }
 function renderReview(host,rows,make){
  const doc=host.ownerDocument,wrap=make('section',undefined,'capability-review');wrap.append(make('h4','Natív Twitch-képességek áttekintése'),make('p','T: tenant-funkció · F: első munkaterület · K: elkülönített. A helyi előfeltételek egyezése nem Twitch-szerepkör, erőforrás vagy tényleges műveleti engedély. A szolgáltatói alkalmasság ismeretlen.','note'));
  const search=make('input');search.type='search';search.placeholder='Képesség keresése';search.setAttribute('aria-label','Képesség keresése');
  const filter=make('select');filter.setAttribute('aria-label','Képesség állapota');for(const [v,t] of [['all','Minden képesség'],['eligible','Helyi előfeltételek egyeznek'],['blocked','Blokkolt'],['K','Elkülönített']]){const opt=make('option',t);opt.value=v;filter.append(opt);}
  const controls=make('div',undefined,'capability-controls');controls.append(search,filter);
  const count=make('p');count.setAttribute('role','status');
  const list=make('div',undefined,'capability-list'),detail=make('div',undefined,'capability-detail');
  function draw(){
   detail.replaceChildren();list.replaceChildren();const q=search.value.trim().toLocaleLowerCase('hu-HU');
   const shown=rows.filter(r=>(filter.value==='all'||filter.value==='K'&&r.coverage==='K'||filter.value===r.state)&&(!q||r.label.toLocaleLowerCase('hu-HU').includes(q)));
   count.textContent=shown.length+' / '+rows.length+' képesség · '+rows.filter(r=>r.state==='eligible').length+' helyi előfeltétel egyezik';
   for(const r of shown){
    const button=make('button',undefined,'capability-row');button.type='button';button.append(make('strong',r.label),make('span',r.coverage+' · '+(r.state==='eligible'?'Helyi előfeltételek egyeznek':'Blokkolt'),'capability-state '+r.state));
    button.onclick=()=>{detail.replaceChildren(make('h5',r.label),make('p','Szerep: '+roles[r.actor]+' · '+(r.coverage==='K'?'elkülönített':'Twitch-szerep nem igazolt')),make('p','Kapu: '+stages[r.stage]+' · '+(r.stageEnabled?'nyitva':'zárva')),make('p','Scope: '+scopeStates[r.scopeStatus]),make('p',r.scopes.length?'Szükséges (bármelyik): '+r.scopes.join(' vagy '):'Nincs külön creator scope.'),make('p',r.scopes.length?'A jelenlegi engedélykatalógusban választható: '+(r.selectableScopes.join(', ')||'egyik sem'):'A hozzáférés nem bővül.'),make('p',constraints[r.constraint]),make('p',r.providerAvailability==='unknown'?'Tényleges Twitch-alkalmasság: ismeretlen.':'Tényleges Twitch-alkalmasság: nincs ellenőrzés ezen a felületen.','note'));};
    list.append(button);
   }
   if(!shown.length)list.append(make('p','Nincs egyező képesség.'));
  }
  search.oninput=draw;filter.onchange=draw;wrap.append(controls,count,list,detail);host.append(wrap);draw();
 }
 function mount(host,{enabled,initialAccountId=null}={}){
  if(!host)return;host.classList.add('creator-authorization-diagnostic');
  const doc=host.ownerDocument,make=(tag,txt,cls)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const read=make('button','Twitch-jogosultság egyeztetése','action');read.type='button';
  const status=make('p','Még nincs ellenőrzés.','panel-state');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const results=make('div',undefined,'authorization-results');
  host.replaceChildren(make('h3','Twitch alkalmazásengedélyek ellenőrzése'),make('p','A Twitch alkalmazáshoz rendelt engedélyeit egyeztetjük a saját munkaterületen rögzített hozzáférésekkel. Ez nem ad új jogosultságot és nem igazolja az egyes műveletek jogosultságát. Más munkaterület engedélyeit nem jelenítjük meg.','note'),read,status,results);
  let generation=0,busy=false,hasResult=false,expiry=null;
  const active=()=>host.isConnected&&!host.closest('[hidden]');
  function sync(){read.disabled=!enabled||busy;}
  function reset(text){generation++;busy=false;hasResult=false;clearTimeout(expiry);expiry=null;results.replaceChildren();status.textContent=text||'Új ellenőrzés szükséges.';sync();}
  async function api(path){const r=await fetch('/api/integrations/twitch/'+path,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});const body=await r.json().catch(()=>null);if(!r.ok||body?.ok!==true||!Object.hasOwn(body,'data'))throw Error('READ');return body.data;}
  async function account(){const data=await api('connection'),c=data?.connection;if(data?.provider!=='twitch'||data.configured!==true||c?.connected!==true||c.status!=='connected'||!uid.test(c.account?.id??'')||!validList(c.scopes)||initialAccountId!==null&&initialAccountId!==c.account.id)throw Error('ACCOUNT');return{id:c.account.id,scopes:[...new Set(c.scopes)].sort(),validated:c.lastValidatedAt??null,expires:c.accessTokenExpiresAt??null};}
  const same=(a,b)=>a.id===b.id&&a.validated===b.validated&&a.expires===b.expires&&a.scopes.length===b.scopes.length&&a.scopes.every((s,i)=>s===b.scopes[i]);
  read.addEventListener('click',async()=>{
   if(read.disabled||!active())return;reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{
    const before=await account();if(turn!==generation||!active())return;
    const value=await api('authorization-read?kind=own');if(turn!==generation||!active())return;
    const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||value?.scope!=='site-local-app-grant'||value.broadcasterId!==after.id||!connectionId.test(value.connectionId??'')||typeof value.hasAuthorized!=='boolean'||!validList(value.confirmedScopes)||!validList(value.unconfirmedScopes)||!value.hasAuthorized&&value.confirmedScopes.length)throw Error('RESPONSE');
    const all=[...value.confirmedScopes,...value.unconfirmedScopes];if(new Set(all).size!==all.length||JSON.stringify(all.sort())!==JSON.stringify(after.scopes))throw Error('RESPONSE');
    status.textContent=value.hasAuthorized?'A Twitch visszaigazolta az alkalmazás engedélyezését.':'A Twitch nem igazolta az alkalmazás engedélyezését.';
    results.append(make('p',value.confirmedScopes.length+' / '+after.scopes.length+' rögzített hozzáférés egyezik.'));
    for(const [title,items] of [['Egyező, helyileg rögzített engedélyek',value.confirmedScopes],['Twitch oldalon nem igazolt helyi engedélyek',value.unconfirmedScopes]]){
     const details=make('details');details.open=items===value.unconfirmedScopes&&items.length>0;details.append(make('summary',title+' ('+items.length+')'));const list=make('ul');
     for(const item of items)list.append(make('li',item));
     if(items.length)details.append(list);else details.append(make('p','Nincs ilyen engedély.'));
     results.append(details);
    }
    if(value.unconfirmedScopes.length||!value.hasAuthorized)results.append(make('p','Az érintett hozzáférések külön újbóli jóváhagyást igényelhetnek. Ellenőrzés önmagában nem változtat beállítást.','note'));
    const capabilityRows=review(value.capabilityReview,value);
    if(capabilityRows)renderReview(results,capabilityRows,make);else results.append(make('p','Képesség-állapot: ismeretlen (nincs érvényes áttekintés).','note'));
    hasResult=true;expiry=setTimeout(()=>reset('Az ellenőrzés lejárt. Kérj friss ellenőrzést.'),60000);
   }catch{if(turn===generation&&active()){results.replaceChildren();status.textContent='Hiba: a saját jogosultságok nem igazolhatók. Kérj friss kapcsolatellenőrzést.';}}finally{if(turn===generation){busy=false;sync();}}
  });
  const controller=new AbortController();window.addEventListener('twitch-context-invalidated',()=>reset('A kapcsolat megváltozott. Kérj friss ellenőrzést.'),{signal:controller.signal});window.addEventListener('pagehide',()=>reset('A nézet bezárult. Kérj új ellenőrzést.'),{signal:controller.signal});
  const observer=new MutationObserver(()=>{if(!host.isConnected){clearTimeout(expiry);observer.disconnect();controller.abort();return;}if(!active()&&(hasResult||busy))reset('A nézet bezárult. Kérj új ellenőrzést.');});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  if(!enabled)status.textContent='Blokkolt: a jogosultság-egyeztetés ezen a munkaterületen nincs engedélyezve.';sync();
 }
 window.mountTwitchAuthorizationDiagnostic=mount;
})();
