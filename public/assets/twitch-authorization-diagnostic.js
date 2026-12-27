/* Own local-grant intersection only; no app-global scopes, secret tokens,
 * automatic OAuth, mutation or polling. */
(()=>{
 'use strict';
 const uid=/^[1-9][0-9]{0,31}$/u,connectionId=/^[A-Za-z0-9_-]{1,120}$/u,scope=/^[a-z0-9_]+(?::[a-z0-9_]+){1,3}$/u,validScope=x=>typeof x==='string'&&x.length<=128&&scope.test(x),validList=x=>Array.isArray(x)&&x.length<=256&&x.every(validScope)&&new Set(x).size===x.length;
 function mount(host,{enabled,initialAccountId=null}={}){
  if(!host)return;host.classList.add('creator-authorization-diagnostic');
  const doc=host.ownerDocument,make=(tag,txt,cls)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const read=make('button','Twitch-jogosultság egyeztetése','action');read.type='button';
  const status=make('p','Még nincs ellenőrzés.','panel-state');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const results=make('div',undefined,'authorization-results');
  host.replaceChildren(make('h3','Twitch alkalmazásengedélyek ellenőrzése'),make('p','A Twitch alkalmazáshoz rendelt engedélyeit egyeztetjük a saját munkaterületen rögzített hozzáférésekkel. Ez nem ad új jogosultságot és nem igazolja az egyes műveletek jogosultságát. Más munkaterület engedélyeit nem jelenítjük meg.','note'),read,status,results);
  let generation=0,busy=false,hasResult=false;
  const active=()=>host.isConnected&&!host.closest('[hidden]');
  function sync(){read.disabled=!enabled||busy;}
  function reset(text){generation++;busy=false;hasResult=false;results.replaceChildren();status.textContent=text||'Új ellenőrzés szükséges.';sync();}
  async function api(path){const r=await fetch('/api/integrations/twitch/'+path,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});const body=await r.json().catch(()=>null);if(!r.ok||body?.ok!==true||!Object.hasOwn(body,'data'))throw Error('READ');return body.data;}
  async function account(){const data=await api('connection'),c=data?.connection;if(data?.provider!=='twitch'||data.configured!==true||c?.connected!==true||c.status!=='connected'||!uid.test(c.account?.id??'')||!validList([...new Set(c.scopes??[])])||!Array.isArray(c.scopes)||!c.scopes.every(validScope)||initialAccountId!==null&&initialAccountId!==c.account.id)throw Error('ACCOUNT');return{id:c.account.id,scopes:[...new Set(c.scopes)].sort()};}
  const same=(a,b)=>a.id===b.id&&a.scopes.length===b.scopes.length&&a.scopes.every((s,i)=>s===b.scopes[i]);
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
    hasResult=true;
   }catch{if(turn===generation&&active()){results.replaceChildren();status.textContent='A saját jogosultságok nem igazolhatók. Kérj friss kapcsolatellenőrzést.';}}finally{if(turn===generation){busy=false;sync();}}
  });
  const controller=new AbortController();window.addEventListener('twitch-context-invalidated',()=>reset('A kapcsolat megváltozott. Kérj friss ellenőrzést.'),{signal:controller.signal});window.addEventListener('pagehide',()=>reset('A nézet bezárult. Kérj új ellenőrzést.'),{signal:controller.signal});
  const observer=new MutationObserver(()=>{if(!host.isConnected){observer.disconnect();controller.abort();return;}if(!active()&&(hasResult||busy))reset('A nézet bezárult. Kérj új ellenőrzést.');});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  if(!enabled)status.textContent='A jogosultság-egyeztetés ezen a munkaterületen nincs engedélyezve.';sync();
 }
 window.mountTwitchAuthorizationDiagnostic=mount;
})();
