/* Shared own-account safety panel. No background provider call, implicit
 * authorization, chat moderation, bulk action, or retry. */
(()=>{
 'use strict';
 const scope='user:manage:blocked_users',id=/^[A-Za-z0-9_-]{1,120}$/u,uid=/^[1-9][0-9]{0,31}$/u,login=/^[a-z0-9_]{1,25}$/u,control=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
 const safe=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!control.test(x);
 const normalize=x=>typeof x==='string'?x.trim().replace(/^@/u,'').toLowerCase():'';
 function mount(host,{enabled,initialAccountId=null,initialScope=null}={}){
  if(!host)return;
  host.classList.add('creator-account-block-panel');
  const doc=host.ownerDocument,make=(tag,txt,cls)=>{const n=doc.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const button=txt=>{const b=make('button',txt,'action');b.type='button';return b;};
  const input=make('input');input.type='text';input.maxLength=26;input.autocomplete='off';const label=make('label','Pontos Twitch-felhasználónév');label.append(input);
  const read=button('Blokkállapot ellenőrzése'),status=make('p','Adj meg egy Twitch-felhasználónevet.','panel-state');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const target=make('p','');target.className='note';const confirmLabel=make('label',undefined,'native-checkbox'),check=make('input');check.type='checkbox';confirmLabel.append(check,make('span','Megerősítem, hogy a saját Twitch-fiókom személyes blokkolását módosítom.'));
  const apply=button('Művelet jóváhagyása'),fields=make('fieldset',undefined,'native-fields');fields.append(target,confirmLabel,apply);
  host.replaceChildren(make('h3','Személyes Twitch-blokkolás'),make('p','A saját Twitch-fiók személyes blokklistája, nem a csatornatiltás. Pontos cél és aktuális állapot ellenőrzése után, külön jóváhagyással módosítható. Más fiókra nem hat.','note'),label,read,status,fields);
  let generation=0,busy=false,writing=false,snapshot=null;
  const active=()=>host.isConnected&&!host.closest('[hidden]');
  const fresh=()=>!!snapshot&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=300000&&normalize(input.value)===snapshot.target.login;
  function message(text,kind='warning'){status.textContent=text;status.dataset.state=kind;}
  function sync(){
   const ready=enabled&&initialScope!==false&&!busy&&!writing&&active()&&fresh();
   input.disabled=writing;
   read.disabled=!enabled||initialScope===false||busy||writing||!login.test(normalize(input.value));
   fields.disabled=!ready;apply.disabled=!ready||!check.checked;
   apply.textContent=snapshot?.blocked===true?'Blokkolás feloldása':snapshot?.blocked===false?'Felhasználó blokkolása':'Művelet jóváhagyása';
  }
  function reset(text){generation++;busy=false;snapshot=null;check.checked=false;target.textContent='';message(text||'Új ellenőrzés szükséges.');sync();}
  async function api(path,body){
   let r;try{r=await fetch('/api/integrations/twitch/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(body?22000:14000)});}catch{throw Error('NETWORK');}
   const data=await r.json().catch(()=>null);if(!r.ok||data?.ok!==true||!Object.hasOwn(data,'data'))throw Error(typeof data?.error?.code==='string'?data.error.code:'HTTP_'+r.status);return data.data;
  }
  async function account(){const data=await api('connection'),c=data?.connection;if(data?.provider!=='twitch'||data.configured!==true||c?.connected!==true||c.status!=='connected'||!uid.test(c.account?.id??'')||!safe(c.account?.name,120)||!Array.isArray(c.scopes)||!c.scopes.every(s=>typeof s==='string')||!c.scopes.includes(scope)||initialAccountId!==null&&initialAccountId!==c.account.id)throw Error('ACCOUNT');return {id:c.account.id,name:c.account.name,scopes:[...new Set(c.scopes)].sort()};}
  const same=(a,b)=>a.id===b.id&&a.scopes.length===b.scopes.length&&a.scopes.every((s,i)=>s===b.scopes[i]);
  function errorText(e,writing){const code=e?.message;
   if(code==='ACCOUNT'||code==='TWITCH_EXTRA_SCOPE_REQUIRED'||code==='TWITCH_REAUTHORIZATION_REQUIRED'||code==='TWITCH_EXTRA_CONNECTION_CHANGED')return 'A saját kapcsolat vagy jogosultság nem igazolható. Ellenőrizd a kapcsolatot és a személyes blokklista kezelési engedélyét.';
   if(code==='SITE_FEATURE_UNAVAILABLE')return 'A személyes blokklista kezelése ezen a munkaterületen nincs engedélyezve.';
   if(code==='TWITCH_ACCOUNT_BLOCK_PRECONDITION_FAILED')return 'A cél vagy a blokkállapot megváltozott. Nem történt új művelet; kérj friss ellenőrzést.';
   if(code==='TWITCH_EXTRA_RATE_LIMITED')return 'A Twitch ideiglenes kéréskorlátot jelzett. Később kérj friss ellenőrzést.';
   return writing?'A művelet eredménye nem igazolható. Ne ismételd meg; előbb ellenőrizd újra a tényleges Twitch-állapotot.':'A pontos blokkállapot nem igazolható.';
  }
  read.addEventListener('click',async()=>{
   if(read.disabled||!active())return;const requested=normalize(input.value);reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{const before=await account();if(turn!==generation||!active())return;
    const value=await api('account-blocks?kind=target&query='+encodeURIComponent(requested));if(turn!==generation||!active())return;
    const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||value?.broadcasterId!==after.id||!id.test(value.connectionId??'')||normalize(input.value)!==requested)throw Error('RESPONSE');
    if(value.target===null){message('A pontos Twitch-felhasználó nem található, vagy a saját fiókod.','warning');return;}
    const t=value.target;if(!uid.test(t?.id??'')||t.id===after.id||t.login!==requested||!safe(t.name,128)||typeof value.blocked!=='boolean')throw Error('RESPONSE');
    snapshot={target:{id:t.id,login:t.login,name:t.name},blocked:value.blocked,connectionId:value.connectionId,account:after,at:Date.now()};
    target.textContent=t.name+' (@'+t.login+') · '+(value.blocked?'Jelenleg blokkolva':'Jelenleg nem blokkolva')+' · Saját fiók: '+after.name;
    message('Pontos cél és blokkállapot ellenőrizve. A változtatáshoz külön megerősítés kell.','ready');
   }catch(e){if(turn===generation&&active())message(errorText(e,false),'error');}finally{if(turn===generation){busy=false;sync();}}
  });
  apply.addEventListener('click',async()=>{
   if(apply.disabled||!fresh()||!active()||!check.checked)return;
   const snap=snapshot,desired=!snap.blocked;writing=true;reset('A saját kapcsolat ellenőrzése…');const turn=++generation;busy=true;sync();
   try{const before=await account();if(turn!==generation||!active())return;
    if(Date.now()-snap.at>300000||!same(snap.account,before)||normalize(input.value)!==snap.target.login)throw Error('ACCOUNT');
    const result=await api('account-blocks',{action:desired?'block-user':'unblock-user',confirmed:true,targetLogin:snap.target.login,userId:snap.target.id,expectedBlocked:snap.blocked,expectedBroadcasterId:before.id,expectedConnectionId:snap.connectionId});
    if(turn!==generation||!active())return;const after=await account();if(turn!==generation||!active())return;
    if(!same(before,after)||result?.ok!==true||result.blocked!==desired)throw Error('RESPONSE');
    message(desired?'A Twitch visszaigazolta a személyes blokkolást.':'A Twitch visszaigazolta a személyes blokkolás feloldását.','ready');
   }catch(e){if(turn===generation&&active())message(errorText(e,true),'error');}finally{writing=false;if(turn===generation)busy=false;sync();}
  });
  input.addEventListener('input',()=>reset('A cél megváltozott. Kérj friss ellenőrzést.'));check.addEventListener('change',sync);
  const controller=new AbortController();window.addEventListener('twitch-context-invalidated',()=>reset('A kapcsolat megváltozott. Kérj új ellenőrzést.'),{signal:controller.signal});window.addEventListener('pagehide',()=>reset('A nézet bezárult. Kérj új ellenőrzést.'),{signal:controller.signal});
  const observer=new MutationObserver(()=>{if(!host.isConnected){observer.disconnect();controller.abort();return;}if(!active()&&(snapshot||busy))reset('A nézet bezárult. Kérj új ellenőrzést.');});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  if(!enabled)message('A személyes blokklista kezelése ezen a munkaterületen nincs engedélyezve.');else if(initialScope===false)message('Külön Twitch-engedély kell a blokklista kezeléséhez.');sync();
 }
 window.mountTwitchAccountBlockManagement=mount;
})();
