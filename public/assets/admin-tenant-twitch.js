/* An intentionally read-only tenant management surface. No tenant/channel ID is
 * ever supplied by the browser. The verified request origin and server grant
 * determine the connected account for each request. No polling, OAuth or writes. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const main=$('twitch-management'),refresh=$('twitch-refresh'),status=$('twitch-status');
  const scope={broadcast:'channel:manage:broadcast',followers:'moderator:read:followers',subscriptions:'channel:read:subscriptions',goals:'channel:read:goals'};
  const formatCount=new Intl.NumberFormat('hu-HU');
  const dateFormat=new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'short'});
  let busy=false,epoch=0;
  const text=(value,max=500)=>typeof value==='string'&&value.length<=max&&value.trim()?value:'—';
  const count=value=>Number.isSafeInteger(value)&&value>=0?formatCount.format(value):'Nem igazolt';
  const date=value=>typeof value==='string'&&value.length<=64&&Number.isFinite(Date.parse(value))?dateFormat.format(new Date(value)):'Nem igazolt';
  const node=(tag,value,klass)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(klass)el.className=klass;return el;};
  function pair(host,label,value,detail){const row=node('div'),dd=node('dd',value);if(detail)dd.append(node('span',detail,'detail'));row.append(node('dt',label),dd);host.append(row);}
  function card(host,title,details){const item=node('article');item.append(node('strong',title),...details.map(v=>node('p',v)));host.append(item);return item;}
  function setState(id,message,kind='warning'){$(id).textContent=message;$(id).dataset.state=kind;}
  function note(host,message){host.replaceChildren(node('p',message,'note'));}
  const apiFailure={
    UNAUTHORIZED:'A munkamenet lejárt. Jelentkezz be újra a saját munkaterületen.',
    SITE_ACCESS_DENIED:'A munkaterület jogosultsága megváltozott.',
    SITE_FEATURE_UNAVAILABLE:'Ez a funkció még nincs engedélyezve ezen a webhelyen.',
    INTEGRATION_CONNECTION_NOT_FOUND:'A saját Twitch-csatorna kapcsolata nem elérhető.',
    TWITCH_CONNECTION_CHANGED:'A Twitch-kapcsolat vagy az engedély időközben megváltozott.',
    TWITCH_REAUTHORIZATION_REQUIRED:'A Twitch újraengedélyezést igényel.',
    TWITCH_BROADCAST_SCOPE_REQUIRED:'A Twitch a channel:manage:broadcast engedélyt kéri.',
    TWITCH_SCHEDULE_FORBIDDEN:'A Twitch nem engedélyezi a műsorrend lekérését.'
  };
  function fail(code,http){
    if(Object.hasOwn(apiFailure,code))return apiFailure[code];
    if(http===401)return 'A hitelesítés vagy a Twitch-engedély ellenőrzése nem sikerült.';
    if(http===403)return 'A hozzáférés nem engedélyezett.';
    if(http===429||typeof code==='string'&&code.endsWith('_RATE_LIMITED'))return 'Átmeneti API-korlátozás. Próbáld meg később.';
    if(http===404)return 'A szolgáltatás vagy adat nem elérhető.';
    return 'Az adatlekérés nem igazolható. Próbáld meg később.';
  }
  async function get(action){
    // Fixed local action names only, never provider URLs or browser-supplied IDs.
    const paths={connection:'/api/integrations/twitch/connection',broadcast:'/api/integrations/twitch/broadcast',schedule:'/api/integrations/twitch/schedule?first=10',insights:'/api/integrations/twitch/insights'};
    if(!Object.hasOwn(paths,action))throw Error('Érvénytelen adatlekérés.');
    let r;try{r=await fetch(paths[action],{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});}catch{throw Error('A szolgáltatás nem érhető el vagy a lekérés időtúllépés miatt megszakadt.');}
    const body=await r.json().catch(()=>null);
    if(!r.ok||body?.ok!==true||!body.data)throw Error(fail(body?.error?.code,r.status));
    return body.data;
  }
  const emptyHosts=['connection-details','connection-scopes','broadcast-details','live-details','schedule-items','insight-metrics','insight-goals','insight-videos','insight-clips'];
  function clear(){for(const id of emptyHosts)$(id).replaceChildren();$('schedule-vacation').textContent='';}
  function noData(message,kind='warning'){for(const id of ['broadcast-state','live-state','schedule-state','insights-state'])setState(id,message,kind);}
  function normalizeConnection(data){
    if(data?.provider!=='twitch'||typeof data.configured!=='boolean'||!(data.connection===null||typeof data.connection==='object'))throw Error('A kapcsolat adata nem igazolható.');
    const c=data.connection;
    if(c===null)return{configured:data.configured,connection:null,scopes:[]};
    if(typeof c.connected!=='boolean'||typeof c.status!=='string'||c.status.length>64||!Array.isArray(c.scopes)||c.scopes.length>256||!c.scopes.every(s=>typeof s==='string'&&/^[a-z][a-z0-9_:.-]{1,100}$/.test(s)))throw Error('A kapcsolat adata nem igazolható.');
    if(c.connected&&(c.status!=='connected'||typeof c.account?.id!=='string'||!/^\d{1,32}$/.test(c.account.id)||typeof c.account?.name!=='string'||!c.account.name.trim()||c.account.name.length>120))throw Error('A kapcsolt fiók nem igazolható.');
    return{configured:data.configured,connection:c,scopes:[...new Set(c.scopes)].sort()};
  }
  function connected(record){return record.configured&&record.connection?.connected===true&&record.connection?.status==='connected';}
  function sameAccount(a,b){return connected(a)&&connected(b)&&a.connection.account.id===b.connection.account.id&&a.scopes.length===b.scopes.length&&a.scopes.every((s,i)=>s===b.scopes[i]);}
  function renderConnection(record){
    const c=record.connection,host=$('connection-details'),scopes=$('connection-scopes');host.replaceChildren();scopes.replaceChildren();
    if(!record.configured)setState('connection-state','A Twitch szolgáltatás nincs konfigurálva ezen a felületen.');
    else if(!c)setState('connection-state','Nincs saját Twitch-csatorna csatlakoztatva.');
    else if(!connected(record))setState('connection-state',c.status==='revocation_pending'?'A leválasztás ellenőrzésre vár.':'A Twitch-kapcsolat nem igazolt vagy új engedélyezést igényel.');
    else setState('connection-state','A saját csatornához tartozó aktív kapcsolat rögzítve.','ready');
    if(!c){note(scopes,'Nincs rögzített jogosultság.');return;}
    pair(host,'Kapcsolt csatorna',text(c.account?.name,120));
    pair(host,'Legutóbbi tárolt ellenőrzés',date(c.lastValidatedAt));
    pair(host,'Tárolt engedély érvényessége',date(c.accessTokenExpiresAt));
    if(record.scopes.length)scopes.append(...record.scopes.map(s=>node('code',s)));else note(scopes,'Nincs rögzített jogosultság.');
  }
  function renderBroadcast(data){
    const c=data?.channel;if(!c||typeof c.title!=='string'||typeof c.categoryName!=='string'||!Array.isArray(c.tags)||c.tags.length>10||!c.tags.every(v=>typeof v==='string'&&v.length<=100))throw Error('Az adásbeállítások nem igazolhatók.');
    const host=$('broadcast-details');pair(host,'Adás címe',text(c.title,200));pair(host,'Kategória',text(c.categoryName,150));pair(host,'Címkék',c.tags.length?c.tags.join(' · '):'Nincs megadva');
    setState('broadcast-state','Twitch-adásbeállítások lekérve.','ready');
  }
  function renderSchedule(data){
    const s=data?.schedule;if(!s||!Array.isArray(s.segments)||s.segments.length>10||typeof s.hasMore!=='boolean'||!(s.vacation===null||typeof s.vacation==='object'))throw Error('A műsorrend adata nem igazolható.');
    const host=$('schedule-items');
    for(const segment of s.segments){
      if(!segment||typeof segment.title!=='string'||typeof segment.startAt!=='string'||!Number.isFinite(Date.parse(segment.startAt))||typeof segment.isRecurring!=='boolean')throw Error('A műsorrend adata nem igazolható.');
      const details=[date(segment.startAt)+(segment.endAt?' – '+date(segment.endAt):''),text(segment.categoryName,150),segment.isRecurring?'Ismétlődő adás':'Egyszeri adás'];
      if(segment.canceledUntil)details.push('Lemondás jelölve eddig: '+date(segment.canceledUntil));
      card(host,text(segment.title,200),details);
    }
    if(!s.segments.length)note(host,'A Twitch nem listáz műsorrendi elemet ebben a lekérésben.');
    $('schedule-vacation').textContent=s.vacation?'Twitch távollét: '+date(s.vacation.startAt)+' – '+date(s.vacation.endAt)+(s.vacation.timezone?' · '+text(s.vacation.timezone,80):''):'Nincs rögzített Twitch távolléti időszak.';
    setState('schedule-state',s.hasMore?'Az első '+s.segments.length+' elem látható; további elemek is lehetnek a Twitch-en.':'Twitch-műsorrend lekérve.','ready');
  }
  const metricFailures={permission_required:'Hiányzó Twitch-engedély',user_token_unavailable:'A saját Twitch-engedély nem elérhető',authorization_failed:'Twitch-hitelesítés sikertelen',access_denied:'A Twitch megtagadta a hozzáférést',rate_limited:'Átmeneti API-korlátozás',invalid_response:'A Twitch-válasz nem igazolható',unavailable:'Jelenleg nem elérhető'};
  function metricReason(status){return Object.hasOwn(metricFailures,status)?metricFailures[status]:'Nem igazolt';}
  function aggregate(host,label,record,currentScopes,required){
    if(!currentScopes.includes(required)){pair(host,label,'Hiányzó engedély',required);return false;}
    if(record?.status==='available'&&Number.isSafeInteger(record.total)&&record.total>=0){pair(host,label,count(record.total));return true;}
    pair(host,label,metricReason(record?.status),required);return false;
  }
  function renderList(host,record,type){
    if(record?.status==='empty'){note(host,type==='video'?'Nincs listázott archív adás.':'Nincs listázott klip.');return true;}
    if(record?.status!=='available'||!Array.isArray(record.items)||!record.items.length||record.items.length>5){note(host,metricReason(record?.status));return false;}
    for(const item of record.items){
      if(!item||typeof item.title!=='string'||!Number.isSafeInteger(item.views)||item.views<0){host.replaceChildren();note(host,'A tartalomlista nem igazolható.');return false;}
      // Do not load provider thumbnails/URLs: the view is local and requests
      // only the site's own audited API, not a provider-selected resource.
      card(host,text(item.title,250),[count(item.views)+' megtekintés',date(item.createdAt),Number.isSafeInteger(item.durationSeconds)&&item.durationSeconds>=0?count(item.durationSeconds)+' másodperc':'Időtartam nem igazolt']);
    }
    return true;
  }
  function renderGoals(host,record,currentScopes){
    if(!currentScopes.includes(scope.goals)){note(host,'Hiányzó Twitch-engedély: '+scope.goals);return false;}
    if(record?.status==='empty'){note(host,'A Twitch nem listáz aktív célt.');return true;}
    if(record?.status!=='available'||!Array.isArray(record.items)||!record.items.length||record.items.length>10){note(host,metricReason(record?.status));return false;}
    for(const goal of record.items){if(!goal||typeof goal.type!=='string'||!Number.isSafeInteger(goal.currentAmount)||!Number.isSafeInteger(goal.targetAmount)||goal.currentAmount<0||goal.targetAmount<1){host.replaceChildren();note(host,'A céladatok nem igazolhatók.');return false;}
      card(host,text(goal.description,250),[count(goal.currentAmount)+' / '+count(goal.targetAmount)]);}
    return true;
  }
  function renderInsights(data,currentScopes){
    if(!data||!['fresh','stale','unavailable'].includes(data.freshness)||!data.live||!data.diagnostics||!['ok','partial','failed'].includes(data.diagnostics.status))throw Error('A statisztika nem igazolható.');
    const live=data.live,liveHost=$('live-details'),host=$('insight-metrics');let partial=false;
    if(live.status==='live'&&data.freshness!=='unavailable'&&Number.isSafeInteger(live.viewerCount)&&live.viewerCount>=0){
      setState('live-state',data.freshness==='stale'?'Korábbi Twitch-élő adat. Nem bizonyítja a jelenlegi élő adást.':'A Twitch a legutóbbi adatmintában élő adást jelzett.',data.freshness==='stale'?'warning':'ready');
      pair(liveHost,'Nézőszám (mintavételkor)',count(live.viewerCount));pair(liveHost,'Cím',text(live.title,200));pair(liveHost,'Kategória',text(live.category,150));pair(liveHost,'Kezdés',date(live.startedAt));
    }else if(live.status==='not_listed'&&data.freshness!=='unavailable')setState('live-state','A Twitch'+(data.freshness==='stale'?' korábbi':' legutóbbi')+' adatmintájában nincs listázott élő adás.');
    else{setState('live-state',metricReason(live.status),'error');partial=true;}
    if(data.freshness==='unavailable'){
      setState('insights-state','A Twitch-statisztika jelenleg nem igazolható.','error');
      for(const id of ['insight-goals','insight-videos','insight-clips'])note($(id),'Az adat nem elérhető.');return false;
    }
    const followers=aggregate(host,'Követők',data.followers,currentScopes,scope.followers),subs=aggregate(host,'Feliratkozók',data.subscriptions,currentScopes,scope.subscriptions);
    const goals=renderGoals($('insight-goals'),data.goals,currentScopes),videos=renderList($('insight-videos'),data.videos,'video'),clips=renderList($('insight-clips'),data.clips,'clip');
    if(data.videos?.status==='available'&&videos)pair(host,'A listázott archív adások megtekintése',count(data.videos.viewsTotal));
    if(data.clips?.status==='available'&&clips)pair(host,'A listázott klipek megtekintése',count(data.clips.viewsTotal));
    partial=partial||!followers||!subs||!goals||!videos||!clips||data.diagnostics.status!=='ok'||data.freshness!=='fresh'||!Number.isFinite(Date.parse(data.observedAt));
    const observed=date(data.observedAt);
    setState('insights-state',(data.freshness==='stale'?'Korábbi adat · nem aktuális Twitch-állapot.':partial?'Részleges Twitch-adat. A hiányzó jogosultságokat és hibákat külön jelezzük.':'Twitch-adatok lekérve.')+' Megfigyelés: '+observed,partial?'warning':'ready');
    return !partial;
  }
  function panelFailure(key,message){
    if(key==='broadcast')$('broadcast-details').replaceChildren();
    if(key==='schedule'){$('schedule-items').replaceChildren();$('schedule-vacation').textContent='';}
    if(key==='insights'){for(const id of ['insight-metrics','insight-goals','insight-videos','insight-clips','live-details'])$(id).replaceChildren();setState('live-state',message,'error');}
    setState(key+'-state',message,'error');
  }
  async function load(){
    if(busy)return;busy=true;const observedEpoch=++epoch;refresh.disabled=true;main.setAttribute('aria-busy','true');clear();setState('twitch-status','A saját kapcsolat ellenőrzése folyamatban…');setState('connection-state','Lekérés folyamatban…');noData('A saját kapcsolat ellenőrzése után kérdezhető le.');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;renderConnection(before);
      if(!connected(before)){noData('Nincs ellenőrzött saját Twitch-kapcsolat.');setState('twitch-status','Twitch-adat nem kérhető le csatlakoztatott saját fiók nélkül.');return;}
      const keys=['schedule','insights'];
      if(before.scopes.includes(scope.broadcast))keys.unshift('broadcast');else setState('broadcast-state','Hiányzó Twitch-engedély: '+scope.broadcast);
      for(const key of keys)setState(key+'-state','Lekérés folyamatban…');setState('live-state','Lekérés folyamatban…');
      // At most three independent reads, no automatic retry or polling.
      const results=await Promise.allSettled(keys.map(get));if(observedEpoch!==epoch)return;
      // A role/connection change during the read invalidates the entire local
      // projection. Do not retain earlier account data in a reused page.
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){clear();renderConnection(after);noData('A kapcsolat vagy az engedély időközben megváltozott.');setState('twitch-status','Az előző kapcsolat adatai nem jeleníthetők meg. Kérj új lekérést.','error');return;}
      renderConnection(after);let partial=!after.scopes.includes(scope.broadcast);
      for(let i=0;i<keys.length;i++){
        const key=keys[i],result=results[i];
        if(result.status==='rejected'){partial=true;panelFailure(key,result.reason instanceof Error?result.reason.message:'A lekérés nem igazolható.');continue;}
        try{if(key==='broadcast')renderBroadcast(result.value);else if(key==='schedule')renderSchedule(result.value);else if(!renderInsights(result.value,after.scopes))partial=true;}
        catch(e){partial=true;panelFailure(key,e instanceof Error?e.message:'A lekérés nem igazolható.');}
      }
      setState('twitch-status',partial?'A rögzített adatok részlegesen érhetők el. Nézd meg az egyes fülek állapotát.':'A saját kapcsolathoz tartozó adatok lekérve.',partial?'warning':'ready');
    }catch(e){if(observedEpoch!==epoch)return;clear();const message=e instanceof Error?e.message:'A kapcsolat nem igazolható.';setState('connection-state',message,'error');noData('Az adat nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');setState('twitch-status',message,'error');}
    finally{if(observedEpoch===epoch){busy=false;refresh.disabled=false;main.removeAttribute('aria-busy');}}
  }
  const tabs=[...document.querySelectorAll('[role="tab"]')];
  function select(index,focus=false){tabs.forEach((tab,i)=>{const current=i===index;tab.setAttribute('aria-selected',String(current));tab.tabIndex=current?0:-1;$(tab.getAttribute('aria-controls')).hidden=!current;});if(focus)tabs[index].focus();}
  tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>select(i));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(next,true);});});
  $('chatbot-link').hidden=main.dataset.managedChatbot!=='enabled';
  refresh.addEventListener('click',load);
  window.addEventListener('pageshow',event=>{if(!event.persisted)return;epoch++;busy=false;refresh.disabled=false;main.removeAttribute('aria-busy');clear();setState('connection-state','A munkamenetet új lekéréssel ellenőrizd.');noData('Az előző munkamenet adatai nem jeleníthetők meg.');setState('twitch-status','Kérj új lekérést a saját kapcsolat ellenőrzéséhez.');});
  // Deliberately no load() here: every provider read starts from explicit UI action.
})();
