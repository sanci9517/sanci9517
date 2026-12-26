/* Only a verified site-admin shell can reveal this shared, explicit-action
 * widget. The server independently checks host, exact actor, grant, and page
 * binding. No provider URLs, client-supplied tenant IDs, automatic polling,
 * stored credentials, or automatic re-consent/write retry. */
(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const panel=byId('public-counters-panel');
  if(!panel||panel.dataset.twitchPublicCountersReady!=='enabled')return;
  const read=byId('public-counters-read'),form=byId('public-counters-form'),fields=byId('public-counters-fields'),publish=byId('public-counters-publish'),withdraw=byId('public-counters-withdraw'),status=byId('public-counters-status'),account=byId('public-counters-account');
  const autoFields=byId('public-counters-automatic-fields'),autoEnable=byId('public-counters-automatic-enable'),autoDisable=byId('public-counters-automatic-disable'),autoState=byId('public-counters-automatic-state');
  const metrics=['followers','subscriptions'];
  const names={followers:'Követők',subscriptions:'Feliratkozások'};
  const scopes={followers:'moderator:read:followers',subscriptions:'channel:read:subscriptions'};
  const boxes=Object.fromEntries(metrics.map(key=>[key,byId('public-counters-'+key)]));
  const rows=Object.fromEntries(metrics.map(key=>[key,byId('public-counters-'+key+'-state')]));
  if(![read,form,fields,publish,withdraw,status,account,autoFields,autoEnable,autoDisable,autoState,...Object.values(boxes),...Object.values(rows)].every(Boolean))return;
  const path='/api/admin/twitch-public-counters',connectionPath='/api/integrations/twitch/connection',freshMs=60_000,maxAgeMs=300_000;
  const countFormat=new Intl.NumberFormat('hu-HU');
  const dateFormat=new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'medium'});
  let epoch=0,busy=false,snapshot=null,expiryTimer=null,pending=null;
  const confirmation=document.createElement('fieldset');confirmation.id='public-counters-confirmation';confirmation.hidden=true;
  const legend=document.createElement('legend');legend.textContent='Pontos művelet megerősítése';
  const review=document.createElement('p');review.id='public-counters-confirmation-text';review.setAttribute('role','status');
  const confirm=document.createElement('button');confirm.type='button';confirm.id='public-counters-confirm';confirm.textContent='Megerősítés és végrehajtás';
  const cancel=document.createElement('button');cancel.type='button';cancel.id='public-counters-cancel';cancel.textContent='Mégse';
  confirmation.append(legend,review,confirm,cancel);form.after(confirmation);
  function clearConfirmation(){pending=null;confirmation.hidden=true;review.textContent='';confirm.disabled=true;cancel.disabled=true;}
  function pendingCurrent(){
    return !!pending&&snapshot===pending.snapshot&&epoch===pending.epoch&&!busy&&!document.hidden&&Date.now()>=pending.createdAt&&Date.now()<=pending.expiresAt&&matchesSelection(selected(),pending.selected);
  }
  const setStatus=(message,state='warning')=>{status.textContent=message;status.dataset.state=state;};
  const dataError=()=>Error('A számlálók állapota nem igazolható. Kérj új ellenőrzést.');
  const messages={
    UNAUTHORIZED:'A munkamenet lejárt. Jelentkezz be újra.',
    SITE_ACCESS_DENIED:'A saját munkaterület admin-jogosultsága megváltozott.',
    SITE_FEATURE_UNAVAILABLE:'Ez a funkció még nincs engedélyezve ezen a webhelyen.',
    PUBLIC_COUNTERS_REFRESH_COOLDOWN:'A kézi frissítések között legalább egy percnek kell eltelnie. Később ellenőrizd újra az állapotot.',
    PUBLIC_COUNTERS_REFRESH_UNAVAILABLE:'A Twitch-engedély, a csatorna vagy a szolgáltatói minta nem igazolható. Ellenőrizd újra az állapotot.',
    PUBLIC_COUNTERS_CHANGED:'A csatorna, a webhely vagy a közzététel közben megváltozott. Ellenőrizd újra az állapotot.',
    PUBLIC_COUNTERS_AUTOMATIC_UNAVAILABLE:'Az automatikus mintavétel nem engedélyezhető. Ellenőrizd az aktuális csatornát, a közzétételt és a funkció elérhetőségét.',
    CSRF_ORIGIN_INVALID:'Ezen a címen nem engedélyezett a módosítás.'
  };
  const errorMessage=(code,http)=>Object.hasOwn(messages,code)?messages[code]:http===401||http===403?'A jogosultság nem igazolható.':http===429?'Átmeneti korlátozás. Később kérj új ellenőrzést.':'A művelet eredménye nem igazolható. Ellenőrizd az állapotot.';
  async function request(url,body){
    const headers={Accept:'application/json'};
    if(body!==undefined)headers['Content-Type']='application/json';
    const response=await fetch(url,{method:body===undefined?'GET':'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',headers,signal:AbortSignal.timeout(30000),...(body===undefined?{}:{body:JSON.stringify(body)})});
    const answer=await response.json().catch(()=>null);
    if(!response.ok||answer?.ok!==true||!Object.hasOwn(answer,'data'))throw Error(errorMessage(answer?.error?.code,response.status));
    return answer.data;
  }
  function normalizeConnection(data){
    if(data?.provider!=='twitch'||typeof data.configured!=='boolean'||!(data.connection===null||(data.connection&&typeof data.connection==='object'&&!Array.isArray(data.connection))))throw dataError();
    const c=data.connection;
    if(c===null)return{configured:data.configured,connected:false,status:'missing',id:null,login:null,scopes:[],expiresAt:null};
    if(typeof c.connected!=='boolean'||typeof c.status!=='string'||c.status.length>64||!Array.isArray(c.scopes)||c.scopes.length>256||!c.scopes.every(s=>typeof s==='string'&&/^[a-z][a-z0-9_:.-]{1,100}$/.test(s)))throw dataError();
    if(typeof c.account?.id!=='string'||!/^\d{1,32}$/.test(c.account.id)||typeof c.account?.name!=='string'||!/^[a-z0-9_]{1,25}$/i.test(c.account.name))throw dataError();
    if(c.connected!== (c.status==='connected')||!(c.accessTokenExpiresAt===null||typeof c.accessTokenExpiresAt==='string'&&Number.isFinite(Date.parse(c.accessTokenExpiresAt))))throw dataError();
    return{configured:data.configured,connected:data.configured&&c.connected,status:c.status,id:c.account.id,login:c.account.name.toLowerCase(),scopes:[...new Set(c.scopes)].sort(),expiresAt:c.accessTokenExpiresAt};
  }
  const sameConnection=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const granted=(record,key)=>!!record?.connected&&typeof record.expiresAt==='string'&&Date.parse(record.expiresAt)>Date.now()&&record.scopes.includes(scopes[key]);
  function normalizeStatus(data,record){
    if(!data||typeof data!=='object'||Array.isArray(data))throw dataError();
    if(typeof data.automaticRefresh!=='boolean'||typeof data.automaticRefreshAvailable!=='boolean')throw dataError();
    const result=Object.fromEntries(metrics.map(key=>{
      const item=data[key];
      if(!item||typeof item.enabled!=='boolean'||!['fresh','stale','unavailable'].includes(item.state))throw dataError();
      if(item.state==='unavailable'){
        if(item.observedAt!==null||item.aggregateCount!==null)throw dataError();
        return[key,{enabled:item.enabled,state:item.state,observedAt:null,aggregateCount:null}];
      }
      if(!item.enabled||!granted(record,key)||!Number.isSafeInteger(item.aggregateCount)||item.aggregateCount<0||typeof item.observedAt!=='string'||item.observedAt.length>40||!Number.isFinite(Date.parse(item.observedAt)))throw dataError();
      const at=Date.parse(item.observedAt);
      // A server-confirmed value can age, but an invalid or future timestamp
      // must not be interpreted as a fresh sample.
      if(at>Date.now()+5000)throw dataError();
      return[key,{enabled:true,state:item.state,observedAt:item.observedAt,aggregateCount:item.aggregateCount}];
    }));
    if(data.automaticRefresh&&(!data.automaticRefreshAvailable||!metrics.some(key=>result[key].enabled)||metrics.some(key=>result[key].enabled&&!granted(record,key))))throw dataError();
    return {...result,automaticRefresh:data.automaticRefresh,automaticRefreshAvailable:data.automaticRefreshAvailable};
  }
  function clearTimer(){if(expiryTimer!==null){window.clearTimeout(expiryTimer);expiryTimer=null;}}
  function selected(){return Object.fromEntries(metrics.map(key=>[key,boxes[key].checked===true]));}
  const persistedSelection=()=>Object.fromEntries(metrics.map(key=>[key,snapshot?.data[key].enabled===true]));
  const matchesSelection=(a,b)=>metrics.every(key=>a[key]===b[key]);
  const canOptIn=()=>!!snapshot&&snapshot.data.automaticRefreshAvailable&&!snapshot.data.automaticRefresh&&metrics.some(key=>snapshot.data[key].enabled)&&metrics.every(key=>!snapshot.data[key].enabled||granted(snapshot.record,key))&&matchesSelection(selected(),persistedSelection());
  function controls(){
    if(pending&&!pendingCurrent())clearConfirmation();
    const usable=!!snapshot&&!busy&&!pending&&!document.hidden&&Date.now()-snapshot.readAt>=0&&Date.now()-snapshot.readAt<=maxAgeMs;
    read.disabled=busy;fields.disabled=!usable;
    for(const key of metrics)boxes[key].disabled=!usable||(!granted(snapshot?.record,key)&&boxes[key].checked!==true);
    const selection=selected();
    publish.disabled=!usable||!Object.values(selection).some(Boolean)||metrics.some(key=>selection[key]&&!granted(snapshot?.record,key));
    // Withdrawal remains possible when the connection has been revoked,
    // removed, or lost its permission. Server authorization is still required.
    withdraw.disabled=!usable;
    autoFields.disabled=!usable;autoEnable.disabled=!usable||!canOptIn();
    // Withdrawal may remove dormant consent too, even if current projection
    // is inactive because the grant, readiness or connection changed.
    autoDisable.disabled=!usable;confirm.disabled=!pendingCurrent();cancel.disabled=!pending;
  }
  function clear(){
    clearConfirmation();clearTimer();snapshot=null;account.textContent='';
    autoState.textContent='Az automatikus engedély állapota még nincs ellenőrizve.';autoState.dataset.state='warning';
    for(const key of metrics){boxes[key].checked=false;rows[key].textContent='Még nincs ellenőrizve.';rows[key].dataset.state='warning';}
    controls();
  }
  function invalidate(message='A korábbi munkamenet adatai nem jeleníthetők meg. Ellenőrizd újra az állapotot.'){
    epoch++;busy=false;clear();setStatus(message);
  }
  function renderRows(){
    clearTimer();if(!snapshot)return;
    const now=Date.now();let next=Math.max(0,snapshot.readAt+maxAgeMs-now+1);
    for(const key of metrics){
      const metric=snapshot.data[key],row=rows[key];
      if(!metric.enabled){row.textContent='Nincs közzétételi engedély.';row.dataset.state='warning';continue;}
      const observed=Date.parse(metric.observedAt),age=now-observed,expiry=Math.min(observed+maxAgeMs,Date.parse(snapshot.record.expiresAt));
      if(metric.state==='unavailable'||!granted(snapshot.record,key)||!Number.isFinite(expiry)||age<0||now>=expiry){
        row.textContent='Engedélyezett, de nincs érvényes nyilvános minta.';row.dataset.state='warning';continue;
      }
      const fresh=metric.state==='fresh'&&age<freshMs;
      row.textContent=(fresh?'Friss minta a legutóbbi ellenőrzés alapján: ':'Korábbi minta, nem aktuális élő adat: ')+countFormat.format(metric.aggregateCount)+' · Mintavétel: '+dateFormat.format(new Date(observed));
      row.dataset.state=fresh?'ready':'warning';
      next=Math.min(next,(fresh?Math.min(observed+freshMs,expiry):expiry)-now+1);
    }
    const expires=Date.parse(snapshot.record.expiresAt);if(Number.isFinite(expires)&&expires>now)next=Math.min(next,expires-now+1);
    if(pending)next=Math.min(next,pending.expiresAt-now+1);
    if(now-snapshot.readAt>maxAgeMs||now<snapshot.readAt){
      autoState.textContent='Az automatikus engedély ellenőrzése elavult. Ellenőrizd újra az állapotot.';
      autoState.dataset.state='warning';
    }else if(!snapshot.data.automaticRefreshAvailable){
      autoState.textContent='Az automatikus mintavétel jelenleg nem elérhető. A visszavonás továbbra is lehetséges; a kézi frissítéshez érvényes Twitch-engedély kell.';
      autoState.dataset.state='warning';
    }else if(snapshot.data.automaticRefresh&&metrics.some(key=>snapshot.data[key].enabled&&granted(snapshot.record,key))){
      autoState.textContent='Automatikus mintavétel engedélyezve a legutóbbi ellenőrzés szerint. Ez nem igazolja, hogy friss minta érkezett.';
      autoState.dataset.state='ready';
    }else{
      autoState.textContent='Nincs igazolt aktív automatikus engedély. A kézi közzététel nem kapcsolja be.'+(!metrics.some(key=>snapshot.data[key].enabled)?' Először tegyél közzé legalább egy összesítést.':'');
      autoState.dataset.state='warning';
    }
    controls();
    // Purely local display age transition; this timer never requests data.
    if(next>0&&next<=maxAgeMs+1)expiryTimer=window.setTimeout(renderRows,next);
  }
  function apply(record,data){
    snapshot={record,data:normalizeStatus(data,record),readAt:Date.now()};
    for(const key of metrics)boxes[key].checked=snapshot.data[key].enabled;
    account.textContent=record.connected?'Ellenőrzött saját Twitch-csatorna: @'+record.login:'Nincs igazolt aktív Twitch-kapcsolat. A korábbi közzététel visszavonható.';
    renderRows();
  }
  async function checkStatus(){
    if(busy||document.hidden)return;
    const task=++epoch;busy=true;clear();setStatus('A saját webhely közzétételi állapotának ellenőrzése…');
    try{
      const before=normalizeConnection(await request(connectionPath));if(task!==epoch)return;
      const data=await request(path);if(task!==epoch)return;
      const after=normalizeConnection(await request(connectionPath));if(task!==epoch)return;
      if(!sameConnection(before,after))throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      apply(after,data);setStatus('A közzétételi állapot ellenőrizve. Csak megerősített művelettel változtatható.','ready');
    }catch(error){if(task!==epoch)return;clear();setStatus(error instanceof Error?error.message:'A közzététel állapota nem igazolható.','error');}
    finally{if(task===epoch){busy=false;controls();}}
  }
  function prepare(kind){
    if(busy||pending||!snapshot||document.hidden)return;
    controls();
    if(kind==='publish'&&publish.disabled||kind==='withdraw'&&withdraw.disabled||kind==='auto-enable'&&autoEnable.disabled||kind==='auto-disable'&&autoDisable.disabled)return;
    const record=snapshot.record,chosen=selected(),persisted=persistedSelection(),enable=kind==='auto-enable',removeAll=kind==='withdraw',automatic=kind.startsWith('auto-');
    const selection=automatic?persisted:removeAll?{followers:false,subscriptions:false}:chosen,included=metrics.filter(key=>selection[key]).map(key=>names[key]).join(', ');
    const question=automatic?(enable?'Engedélyezed külön, hogy a saját webhely a jelenlegi @'+record.login+' csatorna következő, már közzétett összesítéseihez korlátozott ütemben automatikus Twitch-mintákat kérjen? Kijelölt: '+included+'. A mintavétel a panel bezárása után is folytatódhat, amíg az engedély érvényes. Nem élő adat.':'Leállítod az automatikus Twitch-mintavételt ezen a saját webhelyen? A közzétételi engedély és a meglévő érvényes minta megmaradhat annak lejártáig; teljes visszavonáshoz használd a fenti közzététel-visszavonást.'):(removeAll?'Visszavonod mindkét összesített Twitch-számláló nyilvános közzétételét és az automatikus mintavételi engedélyt ezen a saját webhelyen?':('A jelenleg csatlakoztatott @'+record.login+' csatorna összesített számlálóit közzéteszed ezen a saját webhelyen? Kijelölt: '+included+'. A ki nem jelölt közzétételek visszavonásra kerülnek. '+(matchesSelection(selection,persisted)?'Ez a művelet nem ad új automatikus engedélyt.':'A közzétett összesítések változtatása törli az automatikus mintavételi engedélyt.')));
    const now=Date.now();
    pending={kind,record,selection,selected:chosen,persisted,automaticRefresh:snapshot.data.automaticRefresh,automaticRefreshAvailable:snapshot.data.automaticRefreshAvailable,snapshot,epoch,createdAt:now,expiresAt:Math.min(now+60_000,snapshot.readAt+maxAgeMs)};
    review.textContent=question;confirmation.hidden=false;renderRows();confirm.focus();
  }
  async function commit(){
    if(!pendingCurrent()){clearConfirmation();controls();setStatus('A megerősítés elavult vagy a kiválasztás megváltozott. Ellenőrizd újra az állapotot.');return;}
    const proposal=pending;clearConfirmation();
    const {selection,record}=proposal,kind=proposal.kind,removeAll=kind==='withdraw',enable=kind==='auto-enable';
    if(kind.startsWith('auto-'))return updateAutomatic(proposal,enable,record,selection);
    return update(proposal,removeAll,record,selection);
  }
  async function update(proposal,removeAll,record,selection){
    const task=++epoch;busy=true;clear();setStatus(removeAll?'A közzététel visszavonása…':'A Twitch-minta kézi frissítése és közzététele…');
    let submitted=false;
    try{
      const before=normalizeConnection(await request(connectionPath));if(task!==epoch)return;
      if(!sameConnection(record,before)||metrics.some(key=>selection[key]&&!granted(before,key)))throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      const current=normalizeStatus(await request(path),before);if(task!==epoch)return;
      if(!metrics.every(key=>current[key].enabled===proposal.persisted[key])||current.automaticRefresh!==proposal.automaticRefresh||current.automaticRefreshAvailable!==proposal.automaticRefreshAvailable)throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      submitted=true;const data=await request(path,{...selection,confirm:true});if(task!==epoch)return;
      const after=normalizeConnection(await request(connectionPath));if(task!==epoch)return;
      if(!sameConnection(before,after))throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      const result=normalizeStatus(data,after);
      if(metrics.some(key=>result[key].enabled!==selection[key])||removeAll&&result.automaticRefresh)throw dataError();
      if(metrics.some(key=>selection[key]&&result[key].state==='unavailable')){
        apply(after,data);setStatus('A közzététel engedélyezett, de nincs érvényes nyilvános minta.','warning');return;
      }
      apply(after,data);setStatus(removeAll?'Mindkét közzététel visszavonását a szerver visszaigazolta.':'A kijelölt összesítések kézi frissítését és közzétételét a szerver visszaigazolta.','ready');
    }catch(error){if(task!==epoch)return;clear();setStatus((error instanceof Error?error.message:'A művelet nem igazolható.')+(submitted?' Ne ismételd meg automatikusan; először ellenőrizd a közzétételi állapotot.':''),'error');}
    finally{if(task===epoch){busy=false;controls();}}
  }
  async function updateAutomatic(proposal,enable,record,selection){
    const task=++epoch;busy=true;clear();setStatus(enable?'Az automatikus mintavételi engedély rögzítése…':'Az automatikus mintavételi engedély visszavonása…');
    let submitted=false;
    try{
      const before=normalizeConnection(await request(connectionPath));if(task!==epoch)return;
      if(!sameConnection(record,before)||enable&&metrics.some(key=>selection[key]&&!granted(before,key)))throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      const current=normalizeStatus(await request(path),before);if(task!==epoch)return;
      if(!metrics.every(key=>current[key].enabled===proposal.persisted[key])||current.automaticRefresh!==proposal.automaticRefresh||current.automaticRefreshAvailable!==proposal.automaticRefreshAvailable)throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      submitted=true;const data=await request(path,{automaticRefresh:enable,confirm:true,...(enable?selection:{})});if(task!==epoch)return;
      const after=normalizeConnection(await request(connectionPath));if(task!==epoch)return;
      if(!sameConnection(before,after))throw Error(messages.PUBLIC_COUNTERS_CHANGED);
      const result=normalizeStatus(data,after);
      if(result.automaticRefresh!==enable||enable&&(!result.automaticRefreshAvailable||!metrics.every(key=>result[key].enabled===selection[key])))throw dataError();
      apply(after,data);setStatus(enable?'Az automatikus mintavétel engedélyezését a szerver visszaigazolta. Ez nem új minta visszaigazolása.':'Az automatikus mintavételi engedély visszavonását a szerver visszaigazolta.','ready');
    }catch(error){if(task!==epoch)return;clear();setStatus((error instanceof Error?error.message:'A művelet nem igazolható.')+(submitted?' Ne ismételd meg automatikusan; először ellenőrizd a közzétételi állapotot.':''),'error');}
    finally{if(task===epoch){busy=false;controls();}}
  }
  read.addEventListener('click',checkStatus);
  autoEnable.addEventListener('click',()=>prepare('auto-enable'));
  autoDisable.addEventListener('click',()=>prepare('auto-disable'));
  form.addEventListener('submit',event=>{event.preventDefault();return prepare('publish');});
  withdraw.addEventListener('click',()=>prepare('withdraw'));
  confirm.addEventListener('click',commit);cancel.addEventListener('click',()=>{clearConfirmation();renderRows();setStatus('A művelet megszakítva. Nem történt módosítás.');});
  for(const key of metrics)boxes[key].addEventListener('change',()=>{clearConfirmation();controls();if(snapshot)setStatus('A kiválasztás módosult. A szerver állapota csak jóváhagyás után változik.');});
  // A reused private page never retains the preceding user's projection.
  window.addEventListener('pagehide',()=>{invalidate();panel.hidden=true;panel.inert=true;});
  window.addEventListener('pageshow',event=>{if(event.persisted){invalidate();panel.hidden=false;panel.inert=false;}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate();else controls();});
  window.addEventListener('twitch-context-invalidated',()=>invalidate('A Twitch-kapcsolatot újra ellenőrizték. Ellenőrizd újra a közzétételi állapotot.'));
  clear();panel.hidden=false;
})();
