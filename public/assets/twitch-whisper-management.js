/* Explicit, single personal Twitch whisper. No background calls, storage,
 * recipient lists, automation, delivery claim, or repeat on uncertainty. */
(()=>{
 'use strict';
 const scope='user:manage:whispers',id=/^[A-Za-z0-9_-]{1,120}$/u,uid=/^[1-9][0-9]{0,31}$/u,login=/^[a-z0-9_]{1,25}$/u,control=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
 const safe=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!control.test(x);
 const normalize=x=>typeof x==='string'?x.trim().replace(/^@/u,'').toLowerCase():'';
 const validMessage=x=>safe(x,1000)&&x===x.normalize('NFC').trim()&&[...x].length<=500;
 function mount(host,{enabled,initialAccountId=null,initialScope=null}={}){
  if(!host)return;
  host.classList.add('creator-whisper-panel');
  const doc=host.ownerDocument,make=(tag,txt,cls)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const button=txt=>{const b=make('button',txt,'action');b.type='button';return b;};
  const input=make('input');input.type='text';input.maxLength=26;input.autocomplete='off';const label=make('label','Pontos címzett Twitch-felhasználóneve');label.append(input);
  const read=button('Címzett ellenőrzése'),status=make('p','Adj meg egy Twitch-felhasználónevet.','panel-state');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const target=make('p','', 'note'),text=make('textarea');text.maxLength=1000;text.rows=3;text.autocomplete='off';const textLabel=make('label','Privát üzenet (1–500 karakter, egy sor)');textLabel.append(text);
  const preview=make('p','', 'whisper-preview'),counter=make('p','0 / 500 karakter','note');
  const confirmLabel=make('label',undefined,'native-checkbox'),check=make('input');check.type='checkbox';confirmLabel.append(check,make('span','Ezt a pontos üzenetet ennek a címzettnek, a fent megjelölt saját Twitch-fiókomról küldöm.'));
  const apply=button('Egyetlen privát üzenet küldése'),fields=make('fieldset',undefined,'native-fields');fields.append(target,textLabel,counter,preview,confirmLabel,apply);
  host.replaceChildren(make('h3','Privát Twitch-üzenet (Whisper)'),make('p','Kézi, egyedi üzenet a saját kapcsolt Twitch-fiókoddal. A Twitch telefonszám-ellenőrzést és a címzett saját beállításait kérheti. A Twitch válasza nem bizonyítja a kézbesítést. Az üzenetet nem tároljuk a platformon.','note'),label,read,status,fields);
  let generation=0,busy=false,writing=false,snapshot=null;
  const active=()=>host.isConnected&&!host.closest('[hidden]');
  const fresh=()=>!!snapshot&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=300000&&normalize(input.value)===snapshot.target.login;
  function message(value,kind='warning'){status.textContent=value;status.dataset.state=kind;}
  function sync(){
   const ready=enabled&&initialScope!==false&&!busy&&!writing&&active()&&fresh(),valid=validMessage(text.value);
   input.disabled=writing;read.disabled=!enabled||initialScope===false||busy||writing||!login.test(normalize(input.value));
   fields.disabled=!ready;check.disabled=!ready||!valid;apply.disabled=!ready||!valid||!check.checked;
   counter.textContent=[...text.value].length+' / 500 karakter';preview.textContent=valid?'A küldendő üzenet: '+text.value:text.value?'Az üzenet legyen egy sor, fölösleges szélső szóköz és vezérlőkarakter nélkül.':'';
  }
  function reset(value){generation++;busy=false;snapshot=null;check.checked=false;text.value='';target.textContent='';message(value||'Új címzett-ellenőrzés szükséges.');sync();}
  async function api(path,body){
   let r;try{r=await fetch('/api/integrations/twitch/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(body?22000:14000)});}catch{throw Error('NETWORK');}
   const data=await r.json().catch(()=>null);if(!r.ok||data?.ok!==true||!Object.hasOwn(data,'data'))throw Error(typeof data?.error?.code==='string'?data.error.code:'HTTP_'+r.status);return data.data;
  }
  async function account(){const data=await api('connection'),c=data?.connection;if(data?.provider!=='twitch'||data.configured!==true||c?.connected!==true||c.status!=='connected'||!uid.test(c.account?.id??'')||!safe(c.account?.name,120)||!Array.isArray(c.scopes)||!c.scopes.every(s=>typeof s==='string')||!c.scopes.includes(scope)||initialAccountId!==null&&initialAccountId!==c.account.id)throw Error('ACCOUNT');return {id:c.account.id,name:c.account.name,scopes:[...new Set(c.scopes)].sort()};}
  const same=(a,b)=>a.id===b.id&&a.scopes.length===b.scopes.length&&a.scopes.every((s,i)=>s===b.scopes[i]);
  function errorText(e,writing){const code=e?.message;
   if(code==='ACCOUNT'||code==='TWITCH_EXTRA_SCOPE_REQUIRED'||code==='TWITCH_EXTRA_CONNECTION_CHANGED')return 'A saját kapcsolat vagy jogosultság nem igazolható. Kérj új ellenőrzést.';
   if(code==='TWITCH_WHISPER_PRECONDITION_FAILED')return 'A címzett megváltozott; küldés nem indult el.';
   if(code==='SITE_FEATURE_UNAVAILABLE')return 'A privát üzenetküldés nincs engedélyezve ezen a munkaterületen.';
   if(code==='TWITCH_EXTRA_FORBIDDEN'||code==='TWITCH_EXTRA_PROVIDER_REJECTED'||code==='TWITCH_REAUTHORIZATION_REQUIRED')return 'A Twitch elutasította a kérést. Ellenőrizd a jogosultságot, a telefonszámot és a címzett beállításait.';
   if(code==='TWITCH_EXTRA_RATE_LIMITED')return 'A Twitch kéréskorlátot jelzett. Ne ismételd meg automatikusan.';
   return writing?'A küldési kérés eredménye nem igazolható. Ne ismételd meg; a címzettel ellenőrizd, hogy megérkezett-e.':'A pontos címzett nem igazolható.';
  }
  read.addEventListener('click',async()=>{
   if(read.disabled||!active())return;const requested=normalize(input.value);reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{const before=await account();if(turn!==generation||!active())return;const value=await api('whisper-send?kind=target&query='+encodeURIComponent(requested));if(turn!==generation||!active())return;
    const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||value?.broadcasterId!==after.id||!id.test(value.connectionId??'')||normalize(input.value)!==requested)throw Error('RESPONSE');
    if(value.target===null){message('A pontos Twitch-felhasználó nem található, vagy a saját fiókod.');return;}
    const t=value.target;if(!uid.test(t?.id??'')||t.id===after.id||t.login!==requested||!safe(t.name,128))throw Error('RESPONSE');
    snapshot={target:{id:t.id,login:t.login,name:t.name},connectionId:value.connectionId,account:after,at:Date.now()};
    target.textContent='Címzett: '+t.name+' (@'+t.login+') · Saját fiók: '+after.name;
    message('Pontos címzett ellenőrizve. Írd be az üzenetet, majd külön erősítsd meg.','ready');
   }catch(e){if(turn===generation&&active())message(errorText(e,false),'error');}finally{if(turn===generation){busy=false;sync();}}
  });
  apply.addEventListener('click',async()=>{
   if(apply.disabled||!fresh()||!active()||!check.checked||!validMessage(text.value))return;
   const snap=snapshot,content=text.value;writing=true;reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{const before=await account();if(turn!==generation||!active())return;
    if(Date.now()-snap.at>300000||!same(snap.account,before)||normalize(input.value)!==snap.target.login)throw Error('ACCOUNT');
    const result=await api('whisper-send',{action:'whisper',confirmed:true,targetLogin:snap.target.login,targetUserId:snap.target.id,message:content,expectedBroadcasterId:before.id,expectedConnectionId:snap.connectionId});
    if(turn!==generation||!active())return;const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||result?.accepted!==true||result.deliveryConfirmed!==false)throw Error('RESPONSE');
    message('A Twitch elfogadta a küldési kérést; a kézbesítés nem igazolt. Ne küldd újra csak emiatt.','ready');
   }catch(e){if(turn===generation&&active())message(errorText(e,true),'error');}finally{writing=false;if(turn===generation)busy=false;sync();}
  });
  input.addEventListener('input',()=>reset('A címzett megváltozott. Kérj új ellenőrzést.'));text.addEventListener('input',()=>{check.checked=false;sync();});check.addEventListener('change',sync);
  const controller=new AbortController();window.addEventListener('twitch-context-invalidated',()=>reset('A kapcsolat megváltozott. Kérj új ellenőrzést.'),{signal:controller.signal});window.addEventListener('pagehide',()=>reset('A nézet bezárult. Kérj új ellenőrzést.'),{signal:controller.signal});
  const observer=new MutationObserver(()=>{if(!host.isConnected){observer.disconnect();controller.abort();return;}if(!active()&&(snapshot||busy))reset('A nézet bezárult. Kérj új ellenőrzést.');});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  if(!enabled)message('A privát üzenetküldés ezen a munkaterületen nincs engedélyezve.');else if(initialScope===false)message('Külön Twitch-engedély kell a privát üzenet küldéséhez.');sync();
 }
 window.mountTwitchWhisperManagement=mount;
})();
