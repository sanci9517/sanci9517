/* Exact single owned VOD deletion. No auto-read, auto-delete, batch or
 * retry. Selection from the library only fills the input; the user must
 * fetch a new exact preview and type the target-bound confirmation. */
(()=>{
 'use strict';
 const scope='channel:manage:videos',connectionId=/^[A-Za-z0-9_-]{1,120}$/u,uid=/^[1-9][0-9]{0,31}$/u,control=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
 const safe=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!control.test(x),types={archive:'Archív adás',highlight:'Kiemelés',upload:'Feltöltött videó'};
 const validTarget=t=>t&&Object.keys(t).length===5&&uid.test(t.id??'')&&safe(t.title,300)&&typeof t.createdAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(t.createdAt)&&Number.isFinite(Date.parse(t.createdAt))&&new Date(t.createdAt).toISOString()===t.createdAt&&typeof t.type==='string'&&Object.hasOwn(types,t.type)&&Number.isSafeInteger(t.durationSeconds)&&t.durationSeconds>=0&&t.durationSeconds<=31536000;
 function mount(host,{enabled,initialAccountId=null,initialScope=null}={}){
  if(!host)return;host.classList.add('creator-vod-delete-panel');
  const doc=host.ownerDocument,make=(tag,txt,cls)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const button=txt=>{const b=make('button',txt,'action');b.type='button';return b;};
  const input=make('input');input.type='text';input.inputMode='numeric';input.maxLength=32;input.autocomplete='off';const label=make('label','Pontos saját videóazonosító (ID)');label.append(input);
  const read=button('Törlés előtti videóellenőrzés'),status=make('p','Válassz saját videót vagy add meg az azonosítóját.','panel-state');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const target=make('p','', 'note'),phrase=make('p','', 'note'),typed=make('input');typed.type='text';typed.maxLength=40;typed.autocomplete='off';const typedLabel=make('label','Célhoz kötött törlési megerősítés');typedLabel.append(typed);
  const apply=button('Saját videó végleges törlése'),fields=make('fieldset',undefined,'native-fields');fields.append(target,phrase,typedLabel,apply);apply.classList.add('danger-action');
  host.replaceChildren(make('h3','Saját Twitch-videó végleges törlése'),make('p','Egyetlen igazolt saját archív adás, kiemelés vagy feltöltés törölhető. A Twitch-videó végleg eltűnhet. Nincs csoportos törlés; a saját YouTube-videókat és weboldalakat ez a funkció nem módosítja.','note'),label,read,status,fields);
  let generation=0,busy=false,writing=false,snapshot=null;
  const active=()=>host.isConnected&&!host.closest('[hidden]');
  const fresh=()=>!!snapshot&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=300000&&input.value.trim()===snapshot.target.id;
  const required=()=>snapshot?'TÖRLÉS '+snapshot.target.id:'';
  function message(text,kind='warning'){status.textContent=text;status.dataset.state=kind;}
  function sync(){
   const ready=enabled&&initialScope!==false&&!busy&&!writing&&active()&&fresh();input.disabled=writing;
   read.disabled=!enabled||initialScope===false||busy||writing||!uid.test(input.value.trim());fields.disabled=!ready;apply.disabled=!ready||typed.value!==required();
  }
  function reset(text){generation++;busy=false;snapshot=null;typed.value='';target.textContent='';phrase.textContent='';message(text||'Új ellenőrzés szükséges.');sync();}
  async function api(path,body){
   let r;try{r=await fetch('/api/integrations/twitch/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(body?24000:15000)});}catch{throw Error('NETWORK');}
   const data=await r.json().catch(()=>null);if(!r.ok||data?.ok!==true||!Object.hasOwn(data,'data'))throw Error(typeof data?.error?.code==='string'?data.error.code:'HTTP_'+r.status);return data.data;
  }
  async function account(){const data=await api('connection'),c=data?.connection;if(data?.provider!=='twitch'||data.configured!==true||c?.connected!==true||c.status!=='connected'||!uid.test(c.account?.id??'')||!safe(c.account?.name,120)||!Array.isArray(c.scopes)||!c.scopes.every(s=>typeof s==='string')||!c.scopes.includes(scope)||initialAccountId!==null&&initialAccountId!==c.account.id)throw Error('ACCOUNT');return {id:c.account.id,name:c.account.name,scopes:[...new Set(c.scopes)].sort()};}
  const same=(a,b)=>a.id===b.id&&a.scopes.length===b.scopes.length&&a.scopes.every((s,i)=>s===b.scopes[i]);
  function errorText(e,writing){const code=e?.message;
   if(code==='ACCOUNT'||code==='TWITCH_EXTRA_SCOPE_REQUIRED'||code==='TWITCH_REAUTHORIZATION_REQUIRED'||code==='TWITCH_EXTRA_CONNECTION_CHANGED')return 'A saját kapcsolat vagy jogosultság nem igazolható. Ellenőrizd a kapcsolatot és a Twitch videókezelési engedélyét.';
   if(code==='SITE_FEATURE_UNAVAILABLE')return 'A videótörlés ezen a munkaterületen nincs engedélyezve.';
   if(code==='TWITCH_VOD_DELETE_PRECONDITION_FAILED')return 'A videó adatai időközben változtak vagy hiányoznak. Új törlést nem indítottunk; kérj friss ellenőrzést.';
   if(code==='TWITCH_EXTRA_RATE_LIMITED')return 'A Twitch ideiglenes kéréskorlátot jelzett; ellenőrizd az állapotot.';
   return writing?'A törlés eredménye nem igazolható. Ne ismételd meg a műveletet; előbb ellenőrizd újra a Twitch-videót.':'A pontos saját videó nem igazolható.';
  }
  read.addEventListener('click',async()=>{
   if(read.disabled||!active())return;const requested=input.value.trim();reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{const before=await account();if(turn!==generation||!active())return;
    const value=await api('vod-delete?kind=target&query='+encodeURIComponent(requested));if(turn!==generation||!active())return;
    const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||value?.broadcasterId!==after.id||!connectionId.test(value.connectionId??'')||input.value.trim()!==requested)throw Error('RESPONSE');
    if(value.target===null){message('A saját videó nem található. Nincs mit törölni.','warning');return;}
    const t=value.target;if(!validTarget(t)||t.id!==requested)throw Error('RESPONSE');
    snapshot={target:{...t},connectionId:value.connectionId,account:after,at:Date.now()};
    target.textContent=t.title+' · '+types[t.type]+' · '+t.createdAt.slice(0,10)+' · '+t.durationSeconds+' mp · ID: '+t.id+' · Saját fiók: '+after.name;
    phrase.textContent='Végleges törléshez írd be pontosan: '+required();message('A pontos saját videó ellenőrizve. Törlést csak a külön jóváhagyás indít.','ready');
   }catch(e){if(turn===generation&&active())message(errorText(e,false),'error');}finally{if(turn===generation){busy=false;sync();}}
  });
  apply.addEventListener('click',async()=>{
   if(apply.disabled||!fresh()||!active()||typed.value!==required())return;
   const snap=snapshot,confirmation=typed.value;writing=true;reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{const before=await account();if(turn!==generation||!active())return;
    if(Date.now()-snap.at>300000||!same(snap.account,before)||input.value.trim()!==snap.target.id)throw Error('ACCOUNT');
    const result=await api('vod-delete',{action:'delete-video',confirmed:true,confirmation,expectedVideo:snap.target,expectedBroadcasterId:before.id,expectedConnectionId:snap.connectionId});
    if(turn!==generation||!active())return;const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||result?.ok!==true||result.videoId!==snap.target.id)throw Error('RESPONSE');
    message('A Twitch visszaigazolta a videó törlését. Frissítsd a tartalomtárat.','ready');
   }catch(e){if(turn===generation&&active())message(errorText(e,true),'error');}finally{writing=false;if(turn===generation)busy=false;sync();}
  });
  input.addEventListener('input',()=>reset('A cél megváltozott. Kérj friss ellenőrzést.'));typed.addEventListener('input',sync);
  const controller=new AbortController();window.addEventListener('twitch-vod-delete-target',e=>{if(!enabled||writing||!uid.test(e.detail?.id??''))return;input.value=e.detail.id;reset('Videó kiválasztva. Kérj friss ellenőrzést; törlés még nem történik.');input.focus();},{signal:controller.signal});
  window.addEventListener('twitch-context-invalidated',()=>reset('A kapcsolat megváltozott. Kérj új ellenőrzést.'),{signal:controller.signal});window.addEventListener('pagehide',()=>reset('A nézet bezárult. Kérj új ellenőrzést.'),{signal:controller.signal});
  const observer=new MutationObserver(()=>{if(!host.isConnected){observer.disconnect();controller.abort();return;}if(!active()&&(snapshot||busy))reset('A nézet bezárult. Kérj új ellenőrzést.');});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  if(!enabled)message('A videótörlés ezen a munkaterületen nincs engedélyezve.');else if(initialScope===false)message('Külön Twitch-engedély kell a videókezeléshez.');sync();
 }
 window.mountTwitchVodDeleteManagement=mount;
})();
