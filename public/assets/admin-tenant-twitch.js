/* Tenant management uses fixed same-origin APIs, locally verified account state,
 * explicit user actions only, and independently gated writes/consent. No polling. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const main=$('twitch-management'),refresh=$('twitch-refresh'),status=$('twitch-status');
  const scope={broadcast:'channel:manage:broadcast',followers:'moderator:read:followers',subscriptions:'channel:read:subscriptions',goals:'channel:read:goals'};
  const formatCount=new Intl.NumberFormat('hu-HU');
  const dateFormat=new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'short'});
  let busy=false,epoch=0,verifiedRecord=null,broadcastSnapshot=null,consentRecord=null,scheduleSnapshot=null,chatSnapshot=null;
  const alternatives=(prefix,suffix)=>[prefix+':read:'+suffix,prefix+':manage:'+suffix];
  const autoModScopes=alternatives('moderator','automod_settings'),shieldScopes=alternatives('moderator','shield_mode');
  const tools={
    polls:['polls?first=10',alternatives('channel','polls')],predictions:['predictions?first=10',alternatives('channel','predictions')],
    'channel-points':['channel-points',alternatives('channel','redemptions')],
    'chat-settings':['chat-settings',alternatives('moderator','chat_settings')],chatters:['chatters',['moderator:read:chatters']],ads:['ads',['channel:read:ads']],
    'moderation-controls':['moderation-controls',[...autoModScopes,...shieldScopes]],
    'moderation-bans':['moderation-bans?first=20',['moderation:read','moderator:manage:banned_users']],
    moderators:['channel-roles?kind=moderators&first=20',['moderation:read','channel:manage:moderators']],vips:['channel-roles?kind=vips&first=20',alternatives('channel','vips')],
    'blocked-terms':['moderation-blocked-terms',alternatives('moderator','blocked_terms')],'unban-requests':['unban-requests?status=pending',alternatives('moderator','unban_requests')]
  };
  const hasScope=(scopes,required)=>required.some(s=>scopes.includes(s));
  const writeEnabled=main.dataset.twitchWriteReady==='enabled',oauthEnabled=main.dataset.twitchOauthReady==='enabled',nativeSettingsEnabled=main.dataset.twitchNativeSettingsWriteReady==='enabled';
  const scheduleScope='channel:manage:schedule',chatSettingsScope='moderator:manage:chat_settings',snapshotAgeMs=5*60_000;
  const writeControls=['broadcast-title-input','broadcast-tags-input','broadcast-title-submit','broadcast-tags-submit'];
  function syncControls(){refresh.disabled=busy;for(const key of Object.keys(tools))$(key+'-refresh').disabled=busy;
    for(const id of writeControls)$(id).disabled=busy||!writeEnabled||!broadcastSnapshot||!verifiedRecord;
    $('twitch-oauth-fields').disabled=busy||!oauthEnabled||!consentRecord;$('twitch-oauth-submit').disabled=busy||!oauthEnabled||!consentRecord;
    syncNativeControls();if(busy)main.setAttribute('aria-busy','true');else main.removeAttribute('aria-busy');
  }
  function begin(){busy=true;syncControls();return ++epoch;}
  function finish(observedEpoch){if(observedEpoch===epoch){busy=false;syncControls();}}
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
    TWITCH_SCHEDULE_FORBIDDEN:'A Twitch nem engedélyezi a műsorrend lekérését.',
    TWITCH_ADS_NOT_AVAILABLE:'A Twitch ezen a csatornán nem szolgáltat reklámütemezést.'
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
    const path=Object.hasOwn(paths,action)?paths[action]:Object.hasOwn(tools,action)?'/api/integrations/twitch/'+tools[action][0]:null;
    if(!path)throw Error('Érvénytelen adatlekérés.');
    let r;try{r=await fetch(path,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});}catch{throw Error('A szolgáltatás nem érhető el vagy a lekérés időtúllépés miatt megszakadt.');}
    const body=await r.json().catch(()=>null);
    if(!r.ok||body?.ok!==true||!body.data)throw Error(fail(body?.error?.code,r.status));
    return body.data;
  }
  const emptyHosts=['connection-details','connection-scopes','broadcast-details','live-details','schedule-items','insight-metrics','insight-goals','insight-videos','insight-clips'];
  function clear(){for(const id of emptyHosts)$(id).replaceChildren();$('schedule-vacation').textContent='';
    for(const key of Object.keys(tools)){$(key+'-items').replaceChildren();setState(key+'-state','Még nincs lekérés.');}
    verifiedRecord=null;broadcastSnapshot=null;consentRecord=null;resetSchedule();resetChatSettings();$('twitch-oauth-options').replaceChildren();$('broadcast-title-input').value='';$('broadcast-tags-input').value='';setState('broadcast-write-state','Előbb kérj friss adásbeállításokat.');setState('twitch-oauth-state','Előbb ellenőrizd a saját kapcsolatot.');syncControls();}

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
    broadcastSnapshot={title:c.title,tags:[...c.tags]};$('broadcast-title-input').value=c.title;$('broadcast-tags-input').value=c.tags.join(', ');setState('broadcast-write-state','A friss beállítások igazoltak. A módosításhoz külön jóváhagyás szükséges.','ready');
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
    setState('schedule-state',s.hasMore?'Az első '+s.segments.length+' elem látható; további elemek is lehetnek a Twitch-en.':'Twitch-műsorrend lekérve.','ready');prepareSchedule(s);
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
    if(key==='broadcast'){$('broadcast-details').replaceChildren();broadcastSnapshot=null;$('broadcast-title-input').value='';$('broadcast-tags-input').value='';setState('broadcast-write-state','Friss adásbeállítás nélkül nem módosítható.');}
    if(key==='schedule'){$('schedule-items').replaceChildren();$('schedule-vacation').textContent='';resetSchedule();}
    if(key==='insights'){for(const id of ['insight-metrics','insight-goals','insight-videos','insight-clips','live-details'])$(id).replaceChildren();setState('live-state',message,'error');}
    setState(key+'-state',message,'error');
  }
  async function load(){
    if(busy)return;const observedEpoch=begin();clear();setState('twitch-status','A saját kapcsolat ellenőrzése folyamatban…');setState('connection-state','Lekérés folyamatban…');noData('A saját kapcsolat ellenőrzése után kérdezhető le.');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;renderConnection(before);
      if(!connected(before)){prepareConsent(before);noData('Nincs ellenőrzött saját Twitch-kapcsolat.');setState('twitch-status','Twitch-adat nem kérhető le csatlakoztatott saját fiók nélkül.');return;}
      const keys=['schedule','insights'];
      if(before.scopes.includes(scope.broadcast))keys.unshift('broadcast');else setState('broadcast-state','Hiányzó Twitch-engedély: '+scope.broadcast);
      for(const key of keys)setState(key+'-state','Lekérés folyamatban…');setState('live-state','Lekérés folyamatban…');
      // At most three independent reads, no automatic retry or polling.
      const results=await Promise.allSettled(keys.map(get));if(observedEpoch!==epoch)return;
      // A role/connection change during the read invalidates the entire local
      // projection. Do not retain earlier account data in a reused page.
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){clear();renderConnection(after);noData('A kapcsolat vagy az engedély időközben megváltozott.');setState('twitch-status','Az előző kapcsolat adatai nem jeleníthetők meg. Kérj új lekérést.','error');return;}
      renderConnection(after);verifiedRecord=after;prepareConsent(after);let partial=!after.scopes.includes(scope.broadcast);
      for(let i=0;i<keys.length;i++){
        const key=keys[i],result=results[i];
        if(result.status==='rejected'){partial=true;panelFailure(key,result.reason instanceof Error?result.reason.message:'A lekérés nem igazolható.');continue;}
        try{if(key==='broadcast')renderBroadcast(result.value);else if(key==='schedule')renderSchedule(result.value);else if(!renderInsights(result.value,after.scopes))partial=true;}
        catch(e){partial=true;panelFailure(key,e instanceof Error?e.message:'A lekérés nem igazolható.');}
      }
      setState('twitch-status',partial?'A rögzített adatok részlegesen érhetők el. Nézd meg az egyes fülek állapotát.':'A saját kapcsolathoz tartozó adatok lekérve.',partial?'warning':'ready');
    }catch(e){if(observedEpoch!==epoch)return;clear();const message=e instanceof Error?e.message:'A kapcsolat nem igazolható.';setState('connection-state',message,'error');noData('Az adat nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');setState('twitch-status',message,'error');}
    finally{finish(observedEpoch);}
  }
  const validCount=v=>Number.isSafeInteger(v)&&v>=0;
  const present=v=>typeof v==='string'&&v.trim().length>0&&v.length<=500;
  const invalid=()=>{throw Error('A Twitch-válasz nem igazolható.');};
  const flag=v=>v===true?'Bekapcsolva':v===false?'Kikapcsolva':'Nem igazolt';
  const unixDate=v=>validCount(v)&&v>0&&Number.isFinite(new Date(v*1000).getTime())?dateFormat.format(new Date(v*1000)):'Nincs igazolt időpont';
  const level=v=>Number.isInteger(v)&&v>=0&&v<=4?String(v):'Nem igazolt';
  const pollStatus={ACTIVE:'Aktív',COMPLETED:'Befejezett',TERMINATED:'Lezárt',ARCHIVED:'Archivált',MODERATED:'Moderált',INVALID:'Érvénytelen',LOCKED:'Zárolt',RESOLVED:'Kiértékelt',CANCELED:'Törölt'};
  function listPage(host,items,limit,more,render,max=100){
    if(!Array.isArray(items)||items.length>max||!items.every(x=>x&&typeof x==='object'))invalid();
    for(const item of items.slice(0,limit))render(item);
    if(!items.length)note(host,'A Twitch nem listáz elemet ebben a lekérésben.');
    if(items.length>limit||more)host.append(node('p','Az első '+Math.min(items.length,limit)+' elem látható; további elemek is lehetnek a Twitch-en.','note'));
  }
  function readNames(host,data,limit=20){listPage(host,data?.items,limit,data?.nextCursor,item=>{if(!present(item.name)||!present(item.login))invalid();card(host,text(item.name,100),['@'+text(item.login,100)]);});}
  function renderTool(key,data,scopes){
    const host=$(key+'-items');host.replaceChildren();let partial=false;
    switch(key){
      case 'polls':case 'predictions':{
        const poll=key==='polls';listPage(host,data?.items,10,data?.cursor,item=>{
          const choices=poll?item.choices:item.outcomes;
          if(!present(item.title)||!Object.hasOwn(pollStatus,item.status)||!Array.isArray(choices)||choices.length<2||choices.length>(poll?5:10))invalid();
          const lines=[pollStatus[item.status],date(poll?item.startedAt:item.createdAt)];
          for(const c of choices){if(!present(c?.title)||!validCount(poll?c.votes:c.users)||!validCount(poll?c.channelPointsVotes:c.channelPoints))invalid();lines.push(text(c.title,100)+' · '+count(poll?c.votes:c.users)+(poll?' szavazat':' résztvevő')+' · '+count(poll?c.channelPointsVotes:c.channelPoints)+(poll?' csatornapontos szavazat':' pont'));}
          card(host,text(item.title,150),lines);
        },10);break;
      }
      case 'channel-points':{
        if(!validCount(data?.total)||!Array.isArray(data.rewards)||data.total!==data.rewards.length)invalid();
        listPage(host,data.rewards,50,false,item=>{if(!present(item.title)||!validCount(item.cost)||!['enabled','paused','inStock'].every(k=>typeof item[k]==='boolean'))invalid();card(host,text(item.title,150),[count(item.cost)+' pont',item.enabled?'Engedélyezett':'Letiltott',item.paused?'Szüneteltetve':item.inStock?'Elérhető készlet':'Nem elérhető készlet']);},50);break;
      }
      case 'chat-settings':{
        const s=data?.settings;if(!s||!['emoteMode','followerMode','subscriberMode','slowMode','uniqueChatMode'].every(k=>typeof s[k]==='boolean')||!(s.nonModeratorChatDelay===null||typeof s.nonModeratorChatDelay==='boolean'))invalid();
        const modes=[['Csak emote',s.emoteMode],['Csak követők',s.followerMode,s.followerModeDuration,'perc'],['Csak feliratkozók',s.subscriberMode],['Lassú mód',s.slowMode,s.slowModeWaitTime,'másodperc'],['Egyedi üzenetek',s.uniqueChatMode],['Nem moderátorok üzeneteinek késleltetése',s.nonModeratorChatDelay,s.nonModeratorChatDelayDuration,'másodperc']];
        for(const [label,on,duration,unit] of modes)card(host,label,[flag(on),...(on&&unit?[count(duration)+' '+unit]:[])]);prepareChatSettings(s);break;
      }
      case 'chatters':{
        if(!validCount(data?.total)||!Array.isArray(data.items)||data.total<data.items.length)invalid();
        readNames(host,data);host.append(node('p','Visszaigazolt összes chatrésztvevő a mintában: '+count(data.total)+'. Ez nem nézőszám.','note'));break;
      }
      case 'ads':{
        const s=data?.schedule;if(!s||!['snoozeCount','snoozeRefreshAt','nextAdAt','duration','lastAdAt','prerollFreeTime'].every(k=>validCount(s[k])))invalid();
        for(const [label,value] of [['Következő reklám',unixDate(s.nextAdAt)],['Utolsó reklám',unixDate(s.lastAdAt)],['Reklám időtartama',count(s.duration)+' másodperc'],['Elérhető halasztások',count(s.snoozeCount)],['Halasztás újratöltése',unixDate(s.snoozeRefreshAt)],['Reklámmentes belépés',count(s.prerollFreeTime)+' másodperc']])card(host,label,[value]);break;
      }
      case 'moderation-controls':{
        const a=data?.automod,shield=data?.shield;
        if(hasScope(scopes,autoModScopes)){
          if(!a||!a.categories||!(a.overallLevel===null||level(a.overallLevel)!=='Nem igazolt'))invalid();
          const cats={aggression:'Agresszió',bullying:'Zaklatás',disability:'Fogyatékosság',misogyny:'Nőgyűlölet',race_ethnicity_or_religion:'Etnikum vagy vallás',sex_based_terms:'Szexuális kifejezések',sexuality_sex_or_gender:'Szexualitás vagy nem',swearing:'Káromkodás'};
          if(Object.keys(cats).some(k=>level(a.categories[k])==='Nem igazolt'))invalid();
          card(host,'AutoMod',[a.overallLevel===null?'Egyéni kategóriaszintek':'Összesített szint: '+level(a.overallLevel),...Object.entries(cats).map(([k,label])=>label+': '+level(a.categories[k]))]);
        }else{card(host,'AutoMod',['Hiányzó Twitch-engedély']);partial=true;}
        if(hasScope(scopes,shieldScopes)){if(!shield||typeof shield.active!=='boolean')invalid();card(host,'Shield Mode',[flag(shield.active),shield.lastActivatedAt?'Legutóbbi bekapcsolás: '+date(shield.lastActivatedAt):'Nincs igazolt korábbi bekapcsolási idő']);}
        else{card(host,'Shield Mode',['Hiányzó Twitch-engedély']);partial=true;}break;
      }
      case 'moderators':case 'vips':readNames(host,data);break;
      case 'moderation-bans':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!present(item.name)||!present(item.login))invalid();card(host,text(item.name,100),['@'+text(item.login,100),'Kezdés: '+date(item.createdAt),item.expiresAt?'Lejárat: '+date(item.expiresAt):'Nincs megadott lejárat']);},20);break;
      case 'blocked-terms':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!present(item.text))invalid();card(host,text(item.text),['Létrehozva: '+date(item.createdAt),item.expiresAt?'Lejárat: '+date(item.expiresAt):'Nincs rögzített lejárat']);});break;
      case 'unban-requests':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!present(item.name)||!present(item.login)||item.status!=='pending')invalid();card(host,text(item.name,100),['@'+text(item.login,100),'Függő kérelem',date(item.createdAt)]);});break;
      default:invalid();
    }
    setState(key+'-state',partial?'Részleges adat. A hiányzó jogosultság külön jelölve.':'A saját Twitch-adatok lekérve.',partial?'warning':'ready');
  }
  function invalidateView(message){clear();setState('connection-state',message,'error');noData('Az adat nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');setState('twitch-status',message,'error');}
  async function readTool(key){
    if(busy||!Object.hasOwn(tools,key))return;const observedEpoch=begin();const host=$(key+'-items');if(key==='chat-settings')resetChatSettings();host.replaceChildren();setState(key+'-state','A saját kapcsolat ellenőrzése folyamatban…');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,before)){invalidateView('A kapcsolat vagy az engedély időközben megváltozott. Kérj új lekérést.');setState(key+'-state','A korábbi adat nem jeleníthető meg. Kérj új lekérést.','error');return;}
      if(!connected(before)){clear();renderConnection(before);prepareConsent(before);noData('Nincs ellenőrzött saját Twitch-kapcsolat.');setState('twitch-status','Twitch-adat nem kérhető le csatlakoztatott saját fiók nélkül.');setState(key+'-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      if(!hasScope(before.scopes,tools[key][1])){renderConnection(before);verifiedRecord=before;prepareConsent(before);setState(key+'-state','Hiányzó Twitch-engedély: '+tools[key][1].join(' vagy '));return;}
      let data,problem;try{data=await get(key);}catch(e){problem=e instanceof Error?e.message:'A lekérés nem igazolható.';}
      if(observedEpoch!==epoch)return;
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){invalidateView('A kapcsolat vagy az engedély időközben megváltozott. Kérj új lekérést.');setState(key+'-state','A korábbi adat nem jeleníthető meg. Kérj új lekérést.','error');return;}
      renderConnection(after);verifiedRecord=after;prepareConsent(after);
      if(problem){setState(key+'-state',problem,'error');return;}
      try{renderTool(key,data,after.scopes);}catch(e){if(key==='chat-settings')resetChatSettings();host.replaceChildren();setState(key+'-state',e instanceof Error?e.message:'A lekérés nem igazolható.','error');}
    }catch(e){if(observedEpoch!==epoch)return;const message=e instanceof Error?e.message:'A kapcsolat nem igazolható.';invalidateView(message);setState(key+'-state',message,'error');}
    finally{finish(observedEpoch);}
  }
  async function writeBroadcast(field){
    if(busy||!writeEnabled||!broadcastSnapshot||!verifiedRecord||!connected(verifiedRecord)||!verifiedRecord.scopes.includes(scope.broadcast))return;
    const raw=$('broadcast-'+field+'-input').value;let value;
    if(field==='title'){value=raw.trim();if(!value||value.length>140||/[\u0000-\u001f\u007f]/u.test(value)){setState('broadcast-write-state','A cím 1–140 karakter lehet, vezérlőkarakter nélkül.','error');return;}}
    else{value=raw.trim()?raw.split(',').map(s=>s.normalize('NFC').trim()):[];if(value.length>10||new Set(value.map(v=>v.toLowerCase())).size!==value.length||value.some(v=>!v||[...v].length>25||!/^[\p{L}\p{N}\p{M}]+$/u.test(v))){setState('broadcast-write-state','Legfeljebb 10 különböző, 1–25 betűből, számból vagy ékezetből álló címke adható meg.','error');return;}}
    if(!window.confirm((field==='title'?'Az adás címének módosítása: '+value:'Az összes Twitch-címke cseréje: '+(value.join(', ')||'minden címke törlése'))+'\nSaját csatorna: '+verifiedRecord.connection.account.name+'\nBiztosan jóváhagyod?'))return;
    const expectedBroadcasterId=verifiedRecord.connection.account.id;const observedEpoch=begin();clear();noData('A módosítás után új lekérés szükséges.');setState('connection-state','A kapcsolatot új lekéréssel ellenőrizd.');setState('twitch-status','Módosítás folyamatban…');setState('broadcast-write-state','Módosítás folyamatban…');
    try{
      const res=await fetch('/api/integrations/twitch/broadcast',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expectedBroadcasterId,[field]:value}),signal:AbortSignal.timeout(14000)});
      const data=await res.json().catch(()=>null);if(observedEpoch!==epoch)return;
      if(!res.ok||data?.ok!==true||!Array.isArray(data.data?.updated)||data.data.updated.length!==1||data.data.updated[0]!==field)throw Error('unconfirmed');
      setState('broadcast-write-state','A Twitch visszaigazolta a módosítást. Kérj új áttekintő lekérést az új beállításokhoz.','ready');setState('twitch-status','Módosítás visszaigazolva. Kérj új lekérést.','ready');
    }catch{if(observedEpoch!==epoch)return;setState('broadcast-write-state','A módosítás eredménye nem igazolható. Ne ismételd meg automatikusan; ellenőrizd a friss Twitch-állapotot.','error');setState('twitch-status','A módosítás eredménye nem igazolható. Kérj új lekérést.','error');}
    finally{finish(observedEpoch);}
  }
  // Native writes, independently staged. Only exact fields and snapshot-selected
  // resources are sent. The server independently fences ownership, roles and grants.
  const scheduleInitial='Előbb kérj friss műsorrendet és megfelelő Twitch-engedélyt.',chatInitial='Előbb kérj friss chatbeállításokat és megfelelő Twitch-engedélyt.';
  const validSegmentId=id=>typeof id==='string'&&/^[A-Za-z0-9_+/-]{1,256}={0,2}$/u.test(id);
  function validScheduleSegment(s){return !!s&&validSegmentId(s.id)&&typeof s.title==='string'&&s.title.length<=140&&typeof s.startAt==='string'&&Number.isFinite(Date.parse(s.startAt))&&typeof s.isRecurring==='boolean'&&(s.endAt===null||typeof s.endAt==='string'&&Date.parse(s.endAt)>Date.parse(s.startAt));}
  function nativeAvailable(snapshot,required){return nativeSettingsEnabled&&snapshot!==null&&verifiedRecord!==null&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(required)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs;}
  function selectedSegment(){const raw=$('schedule-segment-select').value;if(!scheduleSnapshot||!/^\d{1,2}$/u.test(raw))return null;return scheduleSnapshot.segments[Number(raw)]??null;}
  function futureSegment(s){return !!s&&!s.isRecurring&&Date.parse(s.startAt)>Date.now();}
  function syncNativeControls(){
    const scheduleOk=!busy&&nativeAvailable(scheduleSnapshot,scheduleScope),segment=selectedSegment(),editOk=scheduleOk&&!!segment;
    for(const id of ['schedule-create-fields','schedule-edit-fields','schedule-vacation-fields','schedule-create-submit','schedule-vacation-submit','schedule-segment-select'])$(id).disabled=!scheduleOk;
    for(const id of ['schedule-edit-submit','schedule-cancel-submit','schedule-delete-submit','schedule-edit-title','schedule-edit-duration'])$(id).disabled=!editOk;
    $('schedule-edit-start').disabled=!editOk||!futureSegment(segment);$('schedule-edit-zone').disabled=!editOk||!futureSegment(segment);$('schedule-vacation-disable').disabled=!scheduleOk||scheduleSnapshot.vacation===null;
    const chatOk=!busy&&nativeAvailable(chatSnapshot,chatSettingsScope),mode=$('chat-settings-mode').value,field=chatModes[mode];
    const modeOk=chatOk&&Object.hasOwn(chatModes,mode)&&typeof chatSnapshot.settings[mode]==='boolean',needsDuration=!!field?.duration&&$('chat-settings-enabled').value==='true';
    $('chat-settings-write-fields').disabled=!chatOk;$('chat-settings-mode').disabled=!chatOk;$('chat-settings-enabled').disabled=!modeOk;$('chat-settings-write-submit').disabled=!modeOk;
    $('chat-settings-duration-label').hidden=!needsDuration;$('chat-settings-duration').disabled=!modeOk||!needsDuration;
  }
  function resetSchedule(){
    scheduleSnapshot=null;const selector=$('schedule-segment-select');const placeholder=node('option','Válassz adást');placeholder.value='';selector.replaceChildren(placeholder);selector.value='';
    for(const id of ['schedule-create-title','schedule-create-start','schedule-edit-title','schedule-edit-start','schedule-edit-duration','schedule-vacation-start','schedule-vacation-end'])$(id).value='';
    for(const id of ['schedule-create-zone','schedule-edit-zone','schedule-vacation-zone'])$(id).value='UTC';$('schedule-create-duration').value='120';$('schedule-create-recurring').checked=false;
    $('schedule-segment-summary').textContent='Nincs kiválasztott adás.';setState('schedule-write-state',scheduleInitial);
  }
  function prepareSchedule(s){
    if(!nativeSettingsEnabled)return;resetSchedule();
    if(!verifiedRecord?.scopes.includes(scheduleScope)){setState('schedule-write-state','Hiányzó Twitch-engedély: '+scheduleScope);return;}
    if(!s.segments.every(validScheduleSegment)||new Set(s.segments.map(item=>item.id)).size!==s.segments.length||!(s.vacation===null||typeof s.vacation?.startAt==='string'&&typeof s.vacation?.endAt==='string'&&Date.parse(s.vacation.endAt)>Date.parse(s.vacation.startAt))){setState('schedule-write-state','A műsorrend szerkeszthető adatai nem igazolhatók.','error');return;}
    scheduleSnapshot={record:verifiedRecord,at:Date.now(),segments:s.segments.map(item=>({...item})),vacation:s.vacation?{...s.vacation}:null};
    for(const [i,segment] of scheduleSnapshot.segments.entries()){const option=node('option',text(segment.title,140)+' · '+date(segment.startAt)+(segment.isRecurring?' · ismétlődő':''));option.value=String(i);$('schedule-segment-select').append(option);}
    setState('schedule-write-state','Friss műsorrend. A módosítás előtt külön jóváhagyást kérünk. Öt perc után új lekérés szükséges.','ready');
  }
  function onScheduleSelect(){
    for(const id of ['schedule-edit-title','schedule-edit-duration','schedule-edit-start'])$(id).value='';$('schedule-edit-zone').value='UTC';
    const s=selectedSegment();$('schedule-segment-summary').textContent=s?text(s.title,140)+' · '+date(s.startAt)+' · '+new Date(s.startAt).toISOString()+' · '+(s.isRecurring?'Ismétlődő sorozat: cím és időtartam módosítása a teljes sorozatra hathat.':'Egyszeri adás.'):'Nincs kiválasztott adás.';syncNativeControls();
  }
  const cleanTitle=s=>typeof s==='string'&&s.trim()&&[...s.trim()].length<=140&&!/[\u0000-\u001f\u007f]/u.test(s)?s.trim():null;
  function integer(raw,min,max){return typeof raw==='string'&&/^\d+$/u.test(raw)&&Number.isSafeInteger(Number(raw))&&Number(raw)>=min&&Number(raw)<=max?Number(raw):null;}
  function futureUtc(raw){if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(raw))return null;const t=Date.parse(raw+':00Z'),now=Date.now();if(!Number.isFinite(t)||t<=now+5*60_000||t>now+366*24*60*60_000)return null;const iso=new Date(t).toISOString();return iso.slice(0,16)===raw?iso:null;}
  function zone(raw){if(typeof raw!=='string'||!raw.trim()||raw.length>80)return null;const name=raw.trim();try{new Intl.DateTimeFormat('en',{timeZone:name});return name;}catch{return null;}}
  const chatModes={emoteMode:{label:'Csak emote'},followerMode:{label:'Csak követők',duration:'followerModeDuration',min:0,max:129600,unit:'perc'},subscriberMode:{label:'Csak feliratkozók'},slowMode:{label:'Lassú mód',duration:'slowModeWaitTime',min:3,max:120,unit:'másodperc'},uniqueChatMode:{label:'Egyedi üzenetek'},nonModeratorChatDelay:{label:'Nem moderátorok késleltetése',duration:'nonModeratorChatDelayDuration',min:2,max:6,unit:'másodperc',allowed:[2,4,6]}};
  function validChatSettings(s){return !!s&&Object.entries(chatModes).every(([key,mode])=>{
    const enabled=s[key];if(typeof enabled!=='boolean'&&!(key==='nonModeratorChatDelay'&&enabled===null))return false;
    if(!mode.duration)return true;const n=s[mode.duration];return enabled===true?Number.isSafeInteger(n)&&n>=mode.min&&n<=mode.max&&(!mode.allowed||mode.allowed.includes(n)):n===null;
  });}
  function resetChatSettings(){chatSnapshot=null;$('chat-settings-mode').value='emoteMode';$('chat-settings-enabled').value='false';$('chat-settings-duration').value='';$('chat-settings-current').textContent='Még nincs friss adat.';setState('chat-settings-write-state',chatInitial);}
  function prepareChatSettings(s){if(!nativeSettingsEnabled)return;resetChatSettings();if(!verifiedRecord?.scopes.includes(chatSettingsScope)){setState('chat-settings-write-state','Hiányzó Twitch-engedély: '+chatSettingsScope);return;}
    if(!validChatSettings(s)){setState('chat-settings-write-state','A módosításhoz szükséges chatadat nem igazolható.','error');return;}
    chatSnapshot={at:Date.now(),record:verifiedRecord,settings:{...s}};onChatMode();setState('chat-settings-write-state','Friss chatbeállítások. Öt perc után új lekérés szükséges.','ready');
  }
  function onChatMode(){const key=$('chat-settings-mode').value;if(!chatSnapshot||!Object.hasOwn(chatModes,key))return;const field=chatModes[key],value=chatSnapshot.settings[key];$('chat-settings-enabled').value=value===true?'true':'false';$('chat-settings-current').textContent='Jelenlegi állapot: '+flag(value)+(value===true&&field.duration?' · '+chatSnapshot.settings[field.duration]+' '+field.unit:'')+(value===null?' · Ez a mód nem módosítható ellenőrzött adat nélkül.':'');
    $('chat-settings-duration').value=value===true&&field.duration?String(chatSnapshot.settings[field.duration]):'';
    if(field.duration){$('chat-settings-duration').setAttribute('min',String(field.min));$('chat-settings-duration').setAttribute('max',String(field.max));$('chat-settings-duration-title').textContent='Időtartam ('+(field.allowed?field.allowed.join(', '):field.min+'–'+field.max)+' '+field.unit+')';}syncNativeControls();
  }
  const exactFields=(actual,expected)=>Array.isArray(actual)&&actual.length===expected.length&&new Set(actual).size===expected.length&&expected.every(f=>actual.includes(f));
  async function mutateNative(action,method,payload,summary,validate,snapshot,required,statusId){
    if(busy||!nativeAvailable(snapshot,required)){setState(statusId,'A szükséges friss adat vagy Twitch-engedély hiányzik. Kérj új lekérést.','error');syncNativeControls();return;}
    const allowed={'schedule':['POST','PATCH','DELETE'],'schedule-vacation':['POST'],'chat-settings':['PATCH']};if(!Object.hasOwn(allowed,action)||!allowed[action].includes(method))return;
    const record=verifiedRecord,expectedBroadcasterId=record.connection.account.id;
    if(!window.confirm(summary+'\nSaját csatorna: '+record.connection.account.name+'\nBiztosan jóváhagyod?'))return;
    const observedEpoch=begin();clear();noData('A módosítás után új lekérés szükséges.');setState('connection-state','A kapcsolat újraellenőrzése folyamatban.');setState('twitch-status','Módosítás előtti ellenőrzés…');setState(statusId,'Módosítás előtti ellenőrzés…');
    let sent=false;
    try{
      const current=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(record,current)||!current.scopes.includes(required)||Date.now()-snapshot.at>snapshotAgeMs)throw Error('changed');
      setState(statusId,'Módosítás folyamatban…');sent=true;
      const response=await fetch('/api/integrations/twitch/'+action,{method,credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expectedBroadcasterId,...payload}),signal:AbortSignal.timeout(14000)});
      const answer=await response.json().catch(()=>null);if(observedEpoch!==epoch)return;if(!response.ok||answer?.ok!==true||!validate(answer.data))throw Error('unconfirmed');
      setState(statusId,'A Twitch visszaigazolta a módosítást. Kérj új lekérést az aktuális állapothoz.','ready');setState('twitch-status','Módosítás visszaigazolva. Kérj új lekérést.','ready');setState('connection-state','Kérj új kapcsolatellenőrzést.');
    }catch{if(observedEpoch!==epoch)return;const message=sent?'A módosítás eredménye nem igazolható. Ne ismételd meg automatikusan; ellenőrizd a friss Twitch-állapotot.':'A saját kapcsolat vagy engedély újraellenőrzése nem sikerült. A módosítást nem küldtük el.';setState(statusId,message,'error');setState('twitch-status',message,'error');setState('connection-state','Kérj új kapcsolatellenőrzést.','error');}
    finally{finish(observedEpoch);}
  }
  const scheduleError=message=>setState('schedule-write-state',message,'error');
  const scheduleWrite=(action,method,payload,summary,validate)=>mutateNative(action,method,payload,summary,validate,scheduleSnapshot,scheduleScope,'schedule-write-state');
  function scheduleCreate(){const title=cleanTitle($('schedule-create-title').value),startAt=futureUtc($('schedule-create-start').value),timezone=zone($('schedule-create-zone').value),duration=integer($('schedule-create-duration').value,30,1380),isRecurring=$('schedule-create-recurring').checked===true;
    if(!title||!startAt||!timezone||duration===null){scheduleError('Adj meg címet, érvényes időzónát, 30–1380 perces időtartamot és legalább 5 perccel későbbi UTC-kezdést (legfeljebb 366 nap).');return;}
    return scheduleWrite('schedule','POST',{title,startAt,timezone,duration,isRecurring},'Új '+(isRecurring?'hetente ismétlődő':'egyszeri')+' adás: '+title+' · '+startAt+' · időzóna: '+timezone+' · '+duration+' perc',data=>validScheduleSegment(data?.segment));
  }
  function scheduleEdit(){const segment=selectedSegment();if(!segment){scheduleError('Válassz frissen lekért saját adást.');return;}const body={segmentId:segment.id},details=[];
    const rawTitle=$('schedule-edit-title').value,rawDuration=$('schedule-edit-duration').value,rawStart=$('schedule-edit-start').value;
    if(rawTitle){const title=cleanTitle(rawTitle);if(!title){scheduleError('Érvénytelen adáscím.');return;}if(title!==segment.title){body.title=title;details.push('Új cím: '+title);}}
    if(rawDuration){const duration=integer(rawDuration,30,1380);if(duration===null){scheduleError('Az időtartam 30–1380 perc lehet.');return;}body.duration=duration;details.push('Új időtartam: '+duration+' perc');}
    if(rawStart){const startAt=futureUtc(rawStart),timezone=zone($('schedule-edit-zone').value);if(!futureSegment(segment)||!startAt||!timezone){scheduleError('Csak jövőbeli, egyszeri adás kezdése állítható át. Adj meg érvényes UTC-időt és időzónát.');return;}body.startAt=startAt;body.timezone=timezone;details.push('Új kezdés: '+startAt+' · '+timezone);}
    const fields=['title','duration','startAt'].filter(k=>Object.hasOwn(body,k));if(!fields.length){scheduleError('Adj meg legalább egy módosítandó értéket.');return;}
    if(segment.isRecurring&&(Object.hasOwn(body,'title')||Object.hasOwn(body,'duration')))body.confirmRecurringSeriesEdit=true;
    return scheduleWrite('schedule','PATCH',body,'Adás: '+text(segment.title,140)+' · '+segment.startAt+'\n'+details.join('\n')+(segment.isRecurring?'\nFIGYELEM: az ismétlődő sorozat egészét érintheti.':''),data=>exactFields(data?.updated,fields));
  }
  function scheduleCancel(){const s=selectedSegment();if(!s){scheduleError('Válassz frissen lekért saját adást.');return;}
    return scheduleWrite('schedule','PATCH',{segmentId:s.id,isCanceled:true,...(s.isRecurring?{confirmNextOccurrenceCancellation:true}:{})},'A '+(s.isRecurring?'következő ismétlődő alkalom':'kiválasztott egyszeri adás')+' lemondása: '+text(s.title,140)+' · '+s.startAt,data=>exactFields(data?.updated,['isCanceled']));
  }
  function scheduleDelete(){const s=selectedSegment();if(!s){scheduleError('Válassz frissen lekért saját adást.');return;}
    return scheduleWrite('schedule','DELETE',{segmentId:s.id,confirmSeriesDeletion:true},'Végleges törlés a Twitch-műsorrendből: '+text(s.title,140)+' · '+s.startAt+(s.isRecurring?'\nFIGYELEM: a TELJES ismétlődő sorozat törlődhet.':''),data=>data?.deleted===true);
  }
  function scheduleVacation(enabled){if(!enabled){if(!scheduleSnapshot?.vacation){scheduleError('Nincs friss, rögzített távollét.');return;}return scheduleWrite('schedule-vacation','POST',{enabled:false},'A jelenlegi Twitch-távollét megszüntetése.',data=>data?.vacationUpdated===false);}
    const startAt=futureUtc($('schedule-vacation-start').value),endAt=futureUtc($('schedule-vacation-end').value),timezone=zone($('schedule-vacation-zone').value);
    if(!startAt||!endAt||!timezone||Date.parse(endAt)<=Date.parse(startAt)||Date.parse(endAt)-Date.parse(startAt)>90*24*60*60_000){scheduleError('Érvényes jövőbeli UTC-kezdés, későbbi UTC-befejezés (legfeljebb 90 nap) és időzóna szükséges.');return;}
    return scheduleWrite('schedule-vacation','POST',{enabled:true,startAt,endAt,timezone},'A Twitch-távollét beállítása / cseréje: '+startAt+' – '+endAt+' · '+timezone,data=>data?.vacationUpdated===true);
  }
  function chatSettingsWrite(){const key=$('chat-settings-mode').value;if(!chatSnapshot||!Object.hasOwn(chatModes,key)||typeof chatSnapshot.settings[key]!=='boolean'){setState('chat-settings-write-state','A kiválasztott mód állapota nem igazolható.','error');return;}
    const raw=$('chat-settings-enabled').value,field=chatModes[key];if(raw!=='true'&&raw!=='false')return;const enabled=raw==='true',body={[key]:enabled};
    if(enabled&&field.duration){const n=integer($('chat-settings-duration').value,field.min,field.max);if(n===null||field.allowed&&!field.allowed.includes(n)){setState('chat-settings-write-state','Érvényes időtartam szükséges: '+(field.allowed?field.allowed.join(', '):field.min+'–'+field.max)+' '+field.unit+'.','error');return;}body[field.duration]=n;}
    if(Object.entries(body).every(([k,v])=>chatSnapshot.settings[k]===v)){setState('chat-settings-write-state','A kiválasztott érték már be van állítva.');return;}
    return mutateNative('chat-settings','PATCH',body,'A chatmód módosítása: '+field.label+' · '+flag(enabled)+(enabled&&field.duration?' · '+body[field.duration]+' '+field.unit:''),data=>validChatSettings(data?.settings)&&Object.entries(body).every(([k,v])=>data.settings[k]===v),chatSnapshot,chatSettingsScope,'chat-settings-write-state');
  }
  function bindNativeSettings(){
    const handler=(id,fn)=>$(id).addEventListener('submit',event=>{event.preventDefault();return fn();});
    handler('schedule-create-form',scheduleCreate);handler('schedule-edit-form',scheduleEdit);handler('schedule-vacation-form',()=>scheduleVacation(true));handler('chat-settings-write-form',chatSettingsWrite);
    $('schedule-segment-select').addEventListener('change',onScheduleSelect);$('schedule-cancel-submit').addEventListener('click',scheduleCancel);$('schedule-delete-submit').addEventListener('click',scheduleDelete);$('schedule-vacation-disable').addEventListener('click',()=>scheduleVacation(false));
    $('chat-settings-mode').addEventListener('change',onChatMode);$('chat-settings-enabled').addEventListener('change',syncNativeControls);
  }
  const consentOptions=[['channel:manage:broadcast','Adásbeállítások (írási jogosultságot is biztosít)'],['moderator:read:followers','Követők'],['channel:read:subscriptions','Feliratkozók'],['channel:read:goals','Célok'],['channel:read:ads','Reklámütemezés'],['channel:read:polls','Szavazások'],['channel:read:predictions','Tippek'],['channel:read:redemptions','Csatornapontos jutalmak'],['moderator:read:chat_settings','Chatbeállítások'],['moderator:read:chatters','Chat résztvevői'],['moderator:read:automod_settings','AutoMod'],['moderator:read:shield_mode','Shield Mode'],['moderation:read','Moderátorok és tiltások'],['moderator:read:blocked_terms','Letiltott kifejezések'],['moderator:read:unban_requests','Feloldási kérelmek'],['channel:read:vips','VIP-tagok']];
  if(nativeSettingsEnabled)consentOptions.push([scheduleScope,'Műsorrend módosítása (írási jogosultság)'],[chatSettingsScope,'Chatbeállítás módosítása (írási jogosultság)']);
  if(main.dataset.managedChatbot==='enabled')consentOptions.push(['channel:bot','Saját chatbot'],['channel:manage:moderators','Moderátorok kezelése (írási jogosultság)']);
  const consentInputs=new Map();
  function prepareConsent(record){
    if(!oauthEnabled)return;
    const host=$('twitch-oauth-options');host.replaceChildren();consentInputs.clear();consentRecord=null;
    if(!record.configured||record.connection?.status==='revocation_pending'){setState('twitch-oauth-state','A Twitch-kapcsolat még nem engedélyezhető.');return;}
    if(record.scopes.some(s=>!consentOptions.some(([allowed])=>allowed===s))){setState('twitch-oauth-state','A meglévő hozzáférések nem mind tarthatók meg ezen a felületen. Az újraengedélyezés le van tiltva, hogy semmi ne vesszen el.');return;}
    consentRecord=record;
    for(const [scope,label] of consentOptions){const line=node('label'),input=node('input'),copy=node('span',label),existing=record.scopes.includes(scope);input.setAttribute('type','checkbox');input.checked=existing;input.disabled=existing;input.setAttribute('value',scope);copy.append(node('small',scope+(existing?' · meglévő, megtartjuk':'')));line.append(input,copy);host.append(line);consentInputs.set(scope,input);}
    setState('twitch-oauth-state','Válaszd ki a szükséges hozzáféréseket; a meglévőket nem vesszük el.');
  }
  function startConsent(){
    if(busy||!oauthEnabled||!consentRecord)return;
    const selected=consentOptions.map(([scope])=>scope).filter(scope=>consentRecord.scopes.includes(scope)||consentInputs.get(scope)?.checked);
    if(!selected.length||selected.every(s=>s==='channel:manage:moderators')){setState('twitch-oauth-state','Válassz legalább egy Twitch Management hozzáférést vagy a saját chatbot engedélyét.','error');return;}
    if(!window.confirm('Tovább a Twitch engedélyezési oldalára? A kiválasztott és a korábban rögzített hozzáférések jóváhagyását kéred.'))return;
    const url=new URL('/api/integrations/twitch/connect',window.location.origin);url.searchParams.set('preset','custom');url.searchParams.set('purpose','management');for(const scope of selected)url.searchParams.append('scope',scope);
    const observedEpoch=begin();clear();try{window.location.assign(url.pathname+url.search);}catch{finish(observedEpoch);setState('twitch-oauth-state','Az engedélyezési oldal nem nyitható meg. Kérj új kapcsolatellenőrzést.','error');}
  }
  const tabs=[...document.querySelectorAll('[role="tab"]')];
  function select(index,focus=false){tabs.forEach((tab,i)=>{const current=i===index;tab.setAttribute('aria-selected',String(current));tab.tabIndex=current?0:-1;$(tab.getAttribute('aria-controls')).hidden=!current;});if(focus)tabs[index].focus();}
  tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>select(i));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(next,true);});});
  $('chatbot-link').hidden=main.dataset.managedChatbot!=='enabled';
  $('schedule-write-panel').hidden=!nativeSettingsEnabled;$('chat-settings-write-panel').hidden=!nativeSettingsEnabled;
  $('broadcast-write-panel').hidden=!writeEnabled;$('twitch-oauth-panel').hidden=!oauthEnabled;$('twitch-oauth-unavailable').hidden=oauthEnabled;
  for(const key of Object.keys(tools))$(key+'-refresh').addEventListener('click',()=>readTool(key));
  for(const field of ['title','tags'])$('broadcast-'+field+'-form').addEventListener('submit',e=>{e.preventDefault();return writeBroadcast(field);});
  $('twitch-oauth-form').addEventListener('submit',e=>{e.preventDefault();return startConsent();});bindNativeSettings();syncControls();
  refresh.addEventListener('click',load);
  window.addEventListener('pageshow',event=>{if(!event.persisted)return;epoch++;busy=false;clear();setState('connection-state','A munkamenetet új lekéréssel ellenőrizd.');noData('Az előző munkamenet adatai nem jeleníthetők meg.');setState('twitch-status','Kérj új lekérést a saját kapcsolat ellenőrzéséhez.');});
  // Deliberately no load() here: every provider read starts from explicit UI action.
})();
