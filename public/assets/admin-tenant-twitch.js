/* Tenant management uses fixed same-origin APIs, locally verified account state,
 * explicit user actions only, and independently gated writes/consent. No polling. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const main=$('twitch-management'),refresh=$('twitch-refresh'),status=$('twitch-status');
  let raidSnapshot=null,raidCancelSnapshot=null,chatDeleteSnapshot=null,shoutoutSnapshot=null,policySnapshot=null,pinnedSnapshot=null,identitySnapshot=null,liveSnapshot=null,vodSnapshot=null,adSnapshot=null;
  const scope={broadcast:'channel:manage:broadcast',followers:'moderator:read:followers',subscriptions:'channel:read:subscriptions',goals:'channel:read:goals'};
  const formatCount=new Intl.NumberFormat('hu-HU');
  const dateFormat=new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'short'});
  let busy=false,epoch=0,verifiedRecord=null,broadcastSnapshot=null,consentRecord=null,scheduleSnapshot=null,chatSnapshot=null,pollsSnapshot=null,predictionsSnapshot=null,pointsSnapshot=null,redemptionSnapshot=null;
  const alternatives=(prefix,suffix)=>[prefix+':read:'+suffix,prefix+':manage:'+suffix];
  const autoModScopes=alternatives('moderator','automod_settings'),shieldScopes=alternatives('moderator','shield_mode');
  const extraReadEnabled=main.dataset.twitchExtraReadReady==='enabled';
  const extraTools={
    'channel-policy':['channel-policy?kind=settings',[]],
    pinned:['chat-actions?kind=pinned',['moderator:read:chat_messages','moderator:manage:chat_messages']],
    'shared-session':['chat-actions?kind=shared-session',[]],
    'followers-directory':['audience?kind=followers',[scope.followers],true],
    'subscribers-directory':['audience?kind=subscribers',[scope.subscriptions],true],
    'own-videos':['content-library?kind=videos',[],true],
    'own-clips':['content-library?kind=clips',[],true],
    'own-icalendar':['account-read?kind=icalendar',[]],
    'global-emotes':['catalog-read?kind=global-emotes',[]],
    'global-badges':['catalog-read?kind=global-badges',[]],
    'chat-color':['catalog-read?kind=chat-color',[]],
    'own-profile':['catalog-read?kind=own-profile',[]],
    'emote-sets':['catalog-read?kind=emote-sets',[]],
    games:['catalog-read?kind=games',[]],
    'top-games':['catalog-read?kind=top-games',[],true],
    'search-channels':['catalog-read?kind=search-channels',[],true],
    'released-extension':['catalog-read?kind=released-extension',[]],
    'extension-live-channels':['catalog-read?kind=extension-live-channels',[],true],
    'channel-teams':['catalog-read?kind=channel-teams',[]],
    team:['catalog-read?kind=team',[]],
    'check-subscription':['catalog-read?kind=check-subscription',['user:read:subscriptions']],
    'channel-editors':['discovery?kind=channel-editors',['channel:read:editors']],
    'channel-emotes':['discovery?kind=channel-emotes',[]],
    'channel-badges':['discovery?kind=channel-badges',[]],
    'user-emotes':['discovery?kind=user-emotes',['user:read:emotes'],true],
    'own-markers':['account-read?kind=markers',['user:read:broadcast','channel:manage:broadcast'],true],
    'own-blocks':['account-read?kind=blocked-users',['user:read:blocked_users','user:manage:blocked_users'],true],
    'installed-extensions':['extension-read?kind=installed',['user:read:broadcast','user:edit:broadcast','channel:manage:extensions']],
    'active-extensions':['extension-read?kind=active',[]],
    'guest-star-settings':['guest-star-read?kind=settings',alternatives('channel','guest_star')],
    'guest-star-session':['guest-star-read?kind=session',alternatives('channel','guest_star')],
    'guest-star-invites':['guest-star-read?kind=invites',alternatives('channel','guest_star')],
    'content-labels':['catalog-read?kind=content-labels',[]],
    cheermotes:['catalog-read?kind=cheermotes',[]],
    'moderated-directory':['moderated-channels?kind=directory',['user:read:moderated_channels'],true],
    'followed-channels':['catalog-read?kind=followed-channels',['user:read:follows'],true],
    'followed-streams':['catalog-read?kind=followed-streams',['user:read:follows'],true],
    'bits-leaderboard':['community-insights?kind=bits-leaderboard',['bits:read']],
    'custom-power-ups':['community-insights?kind=custom-power-ups',['bits:read','channel:manage:power_ups']],
    charity:['community-insights?kind=charity',['channel:read:charity']],
    'charity-donations':['community-insights?kind=charity-donations',['channel:read:charity'],true],
    'hype-train':['community-insights?kind=hype-train',['channel:read:hype_train']]
  };
  const nativeReadKeys=['installed-extensions','active-extensions','guest-star-settings','guest-star-session','guest-star-invites'];
  let nativeReadEpoch=0;
  const nativeWriteSnapshots={'installed-extensions':null,'active-extensions':null,'guest-star-settings':null,'guest-star-session':null,'guest-star-invites':null};
  const extraCursor=new Map();let donationCampaignId=null;
  const catalogQueries={'emote-sets':/^[A-Za-z0-9._:-]{1,128}$/u,games:/^\d{1,32}$/u,'search-channels':/^[^\u0000-\u001f\u007f]{2,80}$/u,team:/^\d{1,32}$/u,'check-subscription':/^\d{1,32}$/u,'released-extension':/^[A-Za-z0-9_-]{1,128}$/u,'extension-live-channels':/^[A-Za-z0-9_-]{1,128}$/u};
  const catalogPageQuery=new Map(),accountSnapshots={'chat-color':null,'own-profile':null};
  const catalogQuery=key=>{const value=$(key+'-query').value.trim();return catalogQueries[key].test(value)?value:null;};
  const clipDownloadScopes=['channel:manage:clips','editor:manage:clips'];let clipDownloadSnapshot=null;
  const cursorValue=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!/[\u0000-\u001f\u007f]/u.test(value);
  const tools={
    eventsub:['eventsub',[]],
    polls:['polls?first=10',alternatives('channel','polls')],predictions:['predictions?first=10',alternatives('channel','predictions')],
    'channel-points':['channel-points',alternatives('channel','redemptions')],
    'chat-settings':['chat-settings',alternatives('moderator','chat_settings')],chatters:['chatters',['moderator:read:chatters']],ads:['ads',['channel:read:ads']],
    'moderation-controls':['moderation-controls',[...autoModScopes,...shieldScopes]],
    'moderation-bans':['moderation-bans?first=20',['moderation:read','moderator:manage:banned_users']],
    moderators:['channel-roles?kind=moderators&first=20',['moderation:read','channel:manage:moderators']],vips:['channel-roles?kind=vips&first=20',alternatives('channel','vips')],
    'blocked-terms':['moderation-blocked-terms',alternatives('moderator','blocked_terms')],'unban-requests':['unban-requests?status=pending',alternatives('moderator','unban_requests')],
    ...(extraReadEnabled?extraTools:{})
  };
  const hasScope=(scopes,required)=>required.length===0||required.some(s=>scopes.includes(s));
  const writeEnabled=main.dataset.twitchWriteReady==='enabled',oauthEnabled=main.dataset.twitchOauthReady==='enabled',nativeSettingsEnabled=main.dataset.twitchNativeSettingsWriteReady==='enabled';
  const interactionWriteEnabled=main.dataset.twitchInteractionsWriteReady==='enabled',pointsWriteEnabled=main.dataset.twitchPointsWriteReady==='enabled',moderationWriteEnabled=main.dataset.twitchModerationWriteReady==='enabled';
  const scheduleScope='channel:manage:schedule',chatSettingsScope='moderator:manage:chat_settings',pollScope='channel:manage:polls',predictionScope='channel:manage:predictions',pointsScope='channel:manage:redemptions',snapshotAgeMs=5*60_000;
  const modScopes={ban:'moderator:manage:banned_users',automod:'moderator:manage:automod_settings',shield:'moderator:manage:shield_mode',warn:'moderator:manage:warnings',terms:'moderator:manage:blocked_terms',unban:'moderator:manage:unban_requests',moderators:'channel:manage:moderators',vips:'channel:manage:vips'},chatterScope='moderator:read:chatters';
  const reviewEnabled=extraReadEnabled&&moderationWriteEnabled&&main.dataset.twitchAutomodReviewReady==='enabled';
  const chatWriteEnabled=main.dataset.twitchChatWriteReady==='enabled',mediaWriteEnabled=main.dataset.twitchMediaWriteReady==='enabled';
  const nativeWriteEnabled=extraReadEnabled&&nativeSettingsEnabled,extensionWriteScopes=['user:edit:broadcast','channel:manage:extensions'],guestWriteScope='channel:manage:guest_star';
  const policyWriteEnabled=extraReadEnabled&&writeEnabled&&nativeSettingsEnabled;
  const accountWriteScopes={'chat-color':'user:manage:chat_color','own-profile':'user:edit'},accountWriteEnabled=policyWriteEnabled;
  const chatColors={blue:'#0000ff',blue_violet:'#8a2be2',cadet_blue:'#5f9ea0',chocolate:'#d2691e',coral:'#ff7f50',dodger_blue:'#1e90ff',firebrick:'#b22222',golden_rod:'#daa520',green:'#008000',hot_pink:'#ff69b4',orange_red:'#ff4500',red:'#ff0000',sea_green:'#2e8b57',spring_green:'#00ff7f',yellow_green:'#9acd32'};
  const raidEnabled=extraReadEnabled&&mediaWriteEnabled,raidScope='channel:manage:raids';
  const chatDeleteEnabled=extraReadEnabled&&chatWriteEnabled;
  const shoutoutEnabled=extraReadEnabled&&chatWriteEnabled,shoutoutScope='moderator:manage:shoutouts';
  const suspiciousEnabled=extraReadEnabled&&moderationWriteEnabled,suspiciousScope='moderator:manage:suspicious_users';
  let suspiciousSnapshot=null,suspiciousRevision=0;
  const pinnedWriteEnabled=extraReadEnabled&&chatWriteEnabled&&main.dataset.twitchPinnedWriteReady==='enabled';
  const chatWriteScopes={send:'user:write:chat',pin:'moderator:manage:chat_messages',announcement:'moderator:manage:announcements'},mediaScopes={snooze:'channel:manage:ads',commercial:'channel:edit:commercial',marker:scope.broadcast,clip:'clips:edit',vod:'channel:manage:clips'};
  const stageFor=scope=>Object.values(chatWriteScopes).includes(scope)?chatWriteEnabled:Object.values(mediaScopes).includes(scope)?mediaWriteEnabled:Object.values(modScopes).includes(scope)?moderationWriteEnabled:scope===pollScope||scope===predictionScope?interactionWriteEnabled:scope===pointsScope?pointsWriteEnabled:scope===scheduleScope||scope===chatSettingsScope?nativeSettingsEnabled:false;
  const createDialogs=[["schedule-create","Új Twitch-adás","schedule-write-state","schedule-create-title"],["poll-create","Új szavazás","polls-write-state","poll-title"],["prediction-create","Új tipp","predictions-write-state","prediction-title"],["blocked-term-add","Új letiltott kifejezés","blocked-terms-write-state","blocked-term-text"]];
  function dismissCreate(id,reset=false){
    const dialog=$(id+'-dialog');
    if(dialog.open&&typeof dialog.close==='function')dialog.close();
    if(reset&&typeof $(id+'-form').reset==='function'){$(id+'-form').reset();if(id==='poll-create')$('poll-points').value='100';}
    $(id+'-feedback').textContent='';$(id+'-feedback').dataset.state='warning';
  }
  function bindCreateDialogs(){
    for(const [id,,state,field] of createDialogs){
      const trigger=$(id+'-open'),dialog=$(id+'-dialog');
      trigger.addEventListener('click',()=>{syncControls();if(trigger.disabled||typeof dialog.showModal!=='function')return;dismissCreate(id,true);dialog.showModal();$(field).focus();syncControls();});
      const cancel=()=>{if(!busy){dismissCreate(id,true);syncControls();}};
      $(id+'-close').addEventListener('click',cancel);$(id+'-cancel').addEventListener('click',cancel);
      dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
      dialog.addEventListener('close',()=>{if(!dialog.open&&!trigger.disabled&&(document.activeElement===document.body||!document.activeElement?.isConnected))trigger.focus();});
    }
  }
  const writeControls=['broadcast-title-input','broadcast-tags-input','broadcast-title-submit','broadcast-tags-submit'];
  function syncControls(){refresh.disabled=busy;for(const key of Object.keys(tools)){$(key+'-refresh').disabled=busy;if(tools[key][2])$(key+'-next').disabled=busy||!extraCursor.has(key);}
    syncClipDownload();
    for(const key of Object.keys(catalogQueries))$(key+'-query').disabled=busy||!extraReadEnabled;
    syncAccountWrite();
    for(const id of writeControls)$(id).disabled=busy||!writeEnabled||!broadcastSnapshot||!verifiedRecord;
    $('twitch-oauth-fields').disabled=busy||!oauthEnabled||!consentRecord;$('twitch-oauth-submit').disabled=busy||!oauthEnabled||!consentRecord;
    syncNativeControls();syncNativeWrites();syncInteractionControls();syncModerationControls();syncChatMediaControls();syncPinnedControls();syncShoutoutControls();syncRaidControls();syncSuspiciousControls();syncChatDeleteControls();syncAutoModCheckControls();syncAutoModReviewControls();syncPolicyControls();for(const [id] of createDialogs)$(id+'-open').disabled=busy||$(id+'-fields').disabled||$(id+'-submit').disabled;if(busy)main.setAttribute('aria-busy','true');else main.removeAttribute('aria-busy');
  }
  function begin(){busy=true;syncControls();return ++epoch;}
  function finish(observedEpoch){if(observedEpoch===epoch){busy=false;syncControls();}}
  const text=(value,max=500)=>typeof value==='string'&&value.length<=max&&value.trim()?value:'—';
  const count=value=>Number.isSafeInteger(value)&&value>=0?formatCount.format(value):'Nem igazolt';
  const date=value=>typeof value==='string'&&value.length<=64&&Number.isFinite(Date.parse(value))?dateFormat.format(new Date(value)):'Nem igazolt';
  const node=(tag,value,klass)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(klass)el.className=klass;return el;};
  function pair(host,label,value,detail){const row=node('div'),dd=node('dd',value);if(detail)dd.append(node('span',detail,'detail'));row.append(node('dt',label),dd);host.append(row);}
  function card(host,title,details){const item=node('article');item.append(node('strong',title),...details.map(v=>node('p',v)));host.append(item);return item;}
  function setState(id,message,kind='warning'){$(id).textContent=message;$(id).dataset.state=kind;for(const [key,,state] of createDialogs)if(state===id&&$(key+'-dialog').open){$(key+'-feedback').textContent=message;$(key+'-feedback').dataset.state=kind;}}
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
  async function get(action,after=null,query=null){
    // Fixed local action names only, never provider URLs or browser-supplied IDs.
    const paths={connection:'/api/integrations/twitch/connection',broadcast:'/api/integrations/twitch/broadcast',schedule:'/api/integrations/twitch/schedule?first=10',insights:'/api/integrations/twitch/insights'};
    const path=Object.hasOwn(paths,action)?paths[action]:Object.hasOwn(tools,action)?'/api/integrations/twitch/'+tools[action][0]:null;
    if(!path)throw Error('Érvénytelen adatlekérés.');
    return readPath(path+(query===null?'':'&query='+encodeURIComponent(query))+(after===null?'':'&after='+encodeURIComponent(after)));
  }
  async function readPath(path){
    let r;try{r=await fetch(path,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});}catch{throw Error('A szolgáltatás nem érhető el vagy a lekérés időtúllépés miatt megszakadt.');}
    const body=await r.json().catch(()=>null);
    if(!r.ok||body?.ok!==true||!Object.hasOwn(body,'data'))throw Error(fail(body?.error?.code,r.status));
    return body.data;
  }
  const emptyHosts=['connection-details','connection-scopes','broadcast-details','live-details','schedule-items','insight-metrics','insight-goals','insight-videos','insight-clips'];
  function clear(){for(const [id] of createDialogs)dismissCreate(id);nativeReadEpoch++;resetNativeWrite();window.dispatchEvent?.(new Event('twitch-context-invalidated'));extraCursor.clear();catalogPageQuery.clear();for(const key of Object.keys(catalogQueries))$(key+'-query').value='';resetAccountWrite();donationCampaignId=null;resetClipDownload();for(const id of emptyHosts)$(id).replaceChildren();$('schedule-vacation').textContent='';
    for(const key of Object.keys(tools)){$(key+'-items').replaceChildren();setState(key+'-state','Még nincs lekérés.');}
    verifiedRecord=null;broadcastSnapshot=null;consentRecord=null;resetSchedule();resetChatSettings();resetInteraction('polls');resetInteraction('predictions');resetInteraction('channel-points');resetModeration();resetChatMedia();resetPinned();resetShoutout();resetRaid();resetSuspicious();resetChatDelete();resetAutoModCheck();resetAutoModReview();resetPolicy();$('twitch-oauth-options').replaceChildren();$('broadcast-title-input').value='';$('broadcast-tags-input').value='';setState('broadcast-write-state','Előbb kérj friss adásbeállításokat.');setState('twitch-oauth-state','Előbb ellenőrizd a saját kapcsolatot.');syncControls();}

  function noData(message,kind='warning'){for(const id of ['broadcast-state','live-state','schedule-state','insights-state'])setState(id,message,kind);}
  function normalizeConnection(data){
    if(data?.provider!=='twitch'||typeof data.configured!=='boolean'||!(data.connection===null||typeof data.connection==='object'))throw Error('A kapcsolat adata nem igazolható.');
    const c=data.connection;
    if(c===null)return{configured:data.configured,connection:null,scopes:[]};
    if(typeof c.connected!=='boolean'||typeof c.status!=='string'||c.status.length>64||!Array.isArray(c.scopes)||c.scopes.length>256||!c.scopes.every(s=>typeof s==='string'&&/^[a-z][a-z0-9_:.-]{1,100}$/.test(s)))throw Error('A kapcsolat adata nem igazolható.');
    if(c.connected&&(c.status!=='connected'||typeof c.account?.id!=='string'||!/^\d{1,32}$/.test(c.account.id)||typeof c.account?.name!=='string'||!c.account.name.trim()||c.account.name.length>120))throw Error('A kapcsolt fiók nem igazolható.');
    return{configured:data.configured,connection:c,scopes:[...new Set(c.scopes)].sort()};
  }
  function acceptVerified(record){verifiedRecord=record;identitySnapshot={record,at:Date.now()};prepareChatIdentity();}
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
    prepareMediaInsights(data,videos);return !partial;
  }
  function panelFailure(key,message){
    if(key==='broadcast'){$('broadcast-details').replaceChildren();broadcastSnapshot=null;$('broadcast-title-input').value='';$('broadcast-tags-input').value='';setState('broadcast-write-state','Friss adásbeállítás nélkül nem módosítható.');}
    if(key==='schedule'){$('schedule-items').replaceChildren();$('schedule-vacation').textContent='';resetSchedule();}
    if(key==='insights'){resetMediaInsights();for(const id of ['insight-metrics','insight-goals','insight-videos','insight-clips','live-details'])$(id).replaceChildren();setState('live-state',message,'error');}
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
      const results=await Promise.allSettled(keys.map(key=>get(key)));if(observedEpoch!==epoch)return;
      // A role/connection change during the read invalidates the entire local
      // projection. Do not retain earlier account data in a reused page.
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){clear();renderConnection(after);noData('A kapcsolat vagy az engedély időközben megváltozott.');setState('twitch-status','Az előző kapcsolat adatai nem jeleníthetők meg. Kérj új lekérést.','error');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);let partial=!after.scopes.includes(scope.broadcast);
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
  const validMoney=value=>!!value&&Number.isSafeInteger(value.value)&&value.value>=0&&Number.isInteger(value.decimalPlaces)&&value.decimalPlaces>=0&&value.decimalPlaces<=9&&typeof value.currency==='string'&&/^[A-Z]{3}$/u.test(value.currency);
  function moneyDisplay(value){if(!validMoney(value))invalid();const digits=String(value.value).padStart(value.decimalPlaces+1,'0'),places=value.decimalPlaces;return (places===0?digits:digits.slice(0,-places)+','+digits.slice(-places))+' '+value.currency;}
  const communityDate=value=>typeof value==='string'&&value.length<=64&&Number.isFinite(Date.parse(value));
  const communityId=value=>typeof value==='string'&&/^[a-zA-Z0-9._:-]{1,128}$/u.test(value);
  function hypeRecordCard(host,label,value){if(value===null)return;if(!value||!validCount(value.level)||!validCount(value.total)||!communityDate(value.achievedAt))invalid();card(host,label,['Szint: '+count(value.level),'Összes pont: '+count(value.total),date(value.achievedAt)]);}
  const extensionTypes={panel:'Panel',overlay:'Overlay',component:'Komponens',mobile:'Mobil'};
  const extensionSlots={panel:3,overlay:1,component:3};
  const totalExtensionSlots=Object.values(extensionSlots).reduce((sum,limit)=>sum+limit,0);
  const extensionId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(v);
  const extensionVersion=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/u.test(v);
  const extensionName=v=>typeof v==='string'&&v.trim().length>0&&v.length<=512&&!/[\u0000-\u001f\u007f]/u.test(v);
  const userId=v=>typeof v==='string'&&/^\d{1,32}$/u.test(v);
  const guestSessionId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(v);
  const guestSlot=v=>typeof v==='string'&&(/^[0-6]$/u.test(v)||v==='SCREENSHARE');
  const guestTimestamp=v=>communityDate(v)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(v);
  const booleans=(obj,keys)=>!!obj&&keys.every(k=>typeof obj[k]==='boolean');
  const intBetween=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  const guestMediaKeys=['isHostEnabled','isGuestEnabled','isAvailable'];
  const yesNo=v=>v?'Igen':'Nem';
  function guestMediaLine(label,v){return label+': elérhető: '+yesNo(v.isAvailable)+' · host engedélye: '+yesNo(v.isHostEnabled)+' · vendég engedélye: '+yesNo(v.isGuestEnabled);}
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
        },10);prepareInteraction(key,data);break;
      }
      case 'channel-points':{
        if(!validCount(data?.total)||!Array.isArray(data.rewards)||data.total!==data.rewards.length)invalid();
        listPage(host,data.rewards,50,false,item=>{if(!present(item.title)||!validCount(item.cost)||!['enabled','paused','inStock'].every(k=>typeof item[k]==='boolean'))invalid();card(host,text(item.title,150),[count(item.cost)+' pont',item.enabled?'Engedélyezett':'Letiltott',item.paused?'Szüneteltetve':item.inStock?'Elérhető készlet':'Nem elérhető készlet',...(typeof item.manageable==='boolean'?[item.manageable?'Az alkalmazás kezelheti':'Csak olvasható']:[])]);},50);prepareInteraction(key,data);break;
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
        for(const [label,value] of [['Következő reklám',unixDate(s.nextAdAt)],['Utolsó reklám',unixDate(s.lastAdAt)],['Reklám időtartama',count(s.duration)+' másodperc'],['Elérhető halasztások',count(s.snoozeCount)],['Halasztás újratöltése',unixDate(s.snoozeRefreshAt)],['Reklámmentes belépés',count(s.prerollFreeTime)+' másodperc']])card(host,label,[value]);prepareAds(s);break;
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
      case 'bits-leaderboard':{
        const summary=data?.leaderboard;if(!summary||summary.period!=='all'||summary.windowStart!==null||summary.windowEnd!==null||!Array.isArray(data.items)||summary.returnedCount!==data.items.length||data.nextCursor!==null)invalid();
        listPage(host,data.items,20,false,item=>{if(!present(item.name)||!Number.isInteger(item.rank)||item.rank<1||item.rank>20||!validCount(item.score))invalid();card(host,count(item.rank)+'. '+text(item.name,100),[count(item.score)+' Bits']);},20);break;
      }
      case 'custom-power-ups':{
        listPage(host,data?.items,50,false,item=>{if(!present(item.title)||!validCount(item.bits)||!['enabled','paused','inStock','userInputRequired'].every(k=>typeof item[k]==='boolean')||!['maxPerStream','maxPerUserPerStream','cooldownSeconds','redeemedCurrentStream'].every(k=>item[k]===null||validCount(item[k]))||!(item.cooldownExpiresAt===null||communityDate(item.cooldownExpiresAt)))invalid();card(host,text(item.title,256),[count(item.bits)+' Bits',item.enabled?'Engedélyezett':'Letiltott',item.paused?'Szünetel':'Nem szünetel',item.inStock?'Elérhető':'Nem elérhető',item.userInputRequired?'Nézői bevitel szükséges':'Nincs nézői bevitel',...(item.maxPerStream===null?[]:['Adásonként: '+count(item.maxPerStream)]),...(item.maxPerUserPerStream===null?[]:['Nézőnként/adásonként: '+count(item.maxPerUserPerStream)]),...(item.cooldownSeconds===null?[]:['Várakozás: '+count(item.cooldownSeconds)+' másodperc']),...(item.redeemedCurrentStream===null?[]:['Jelen adásban: '+count(item.redeemedCurrentStream)])]);},50);break;
      }
      case 'charity':{
        if(!Array.isArray(data?.items)||data.items.length>1||data.nextCursor!==null)invalid();
        if(!data.items.length){note(host,'Nincs aktív Twitch jótékonysági kampány.');break;}
        const item=data.items[0];if(!present(item?.name))invalid();card(host,text(item.name,256),['Eddig beérkezett: '+moneyDisplay(item.currentAmount),'Célösszeg: '+moneyDisplay(item.targetAmount)]);break;
      }
      case 'charity-donations':{
        if(data?.campaignId===null){if(!Array.isArray(data.items)||data.items.length||data.nextCursor!==null)invalid();note(host,'Nincs aktív Twitch jótékonysági kampány.');}
        else {if(!communityId(data?.campaignId))invalid();listPage(host,data.items,20,data.nextCursor,item=>{card(host,'Adomány összege',[moneyDisplay(item?.amount)]);},20);}
        donationCampaignId=data.campaignId;break;
      }
      case 'hype-train':{
        if(!Array.isArray(data?.items)||data.items.length>1||data.nextCursor!==null)invalid();
        if(!data.items.length){note(host,'A Twitch nem adott vissza Hype Train állapotot.');break;}
        const item=data.items[0];if(!item||!Object.hasOwn(item,'current')||!Object.hasOwn(item,'allTimeHigh')||!Object.hasOwn(item,'sharedAllTimeHigh'))invalid();
        if(item.current===null)note(host,'Jelenleg nincs aktív Hype Train.');
        else {const c=item.current;if(!c||!['level','total','progress','goal'].every(k=>validCount(c[k]))||!communityDate(c.startedAt)||!communityDate(c.expiresAt)||typeof c.shared!=='boolean'||!present(c.type))invalid();card(host,'Aktív Hype Train',['Szint: '+count(c.level),'Előrehaladás: '+count(c.progress)+' / '+count(c.goal),'Összes pont: '+count(c.total),c.shared?'Megosztott Hype Train':'Saját Hype Train','Kezdés: '+date(c.startedAt),'Lejárat: '+date(c.expiresAt)]);}
        hypeRecordCard(host,'Összesített rekord',item.allTimeHigh);hypeRecordCard(host,'Megosztott rekord',item.sharedAllTimeHigh);break;
      }
      case 'channel-policy':{
        if(!validPolicy(data))invalid();
        card(host,'Saját csatorna beállításai',['Nyelv: '+data.language,'Késleltetés: '+data.delaySeconds+' másodperc (Partner-állapotot nem igazol)','Tartalmi jelölések: '+(data.classificationLabels.map(id=>policyLabels[id]).join(', ')||'Nincs'),'Márkázott tartalom: '+(data.brandedContent?'Igen':'Nem')]);preparePolicy(data);break;
      }
      case 'pinned':{
        if(data===null){note(host,'A Twitch nem jelez kitűzött üzenetet.');break;}
        if(!present(data?.senderName)||!present(data.senderLogin)||!present(data.pinnedByName)||!(data.text===null||typeof data.text==='string'&&data.text.length<=1000))invalid();
        card(host,text(data.senderName,128),['@'+text(data.senderLogin,128),data.text===null?'A Twitch nem adta vissza az üzenetszöveget.':data.text,'Rögzítette: '+text(data.pinnedByName,128),date(data.startsAt),data.endsAt?'Lejárat: '+date(data.endsAt):'Nincs megadott lejárat']);preparePinned(data);break;
      }
      case 'shared-session':{
        if(data===null){note(host,'A Twitch nem jelez aktív megosztott chatet.');break;}
        const validId=id=>typeof id==='string'&&/^\d{1,32}$/u.test(id);
        if(!validId(data?.hostBroadcasterId)||!Array.isArray(data.participantBroadcasterIds)||data.participantBroadcasterIds.length>100||!data.participantBroadcasterIds.every(validId)||new Set(data.participantBroadcasterIds).size!==data.participantBroadcasterIds.length||!data.participantBroadcasterIds.includes(verifiedRecord?.connection?.account?.id)||!data.participantBroadcasterIds.includes(data.hostBroadcasterId))invalid();
        card(host,'Aktív megosztott chat',['Házigazda Twitch ID: '+data.hostBroadcasterId,'Résztvevők: '+count(data.participantBroadcasterIds.length),'Kezdés: '+date(data.createdAt),'Frissítve: '+date(data.updatedAt),...data.participantBroadcasterIds.map(id=>'Csatorna Twitch ID: '+id)]);break;
      }
      case 'followers-directory':case 'subscribers-directory':{
        if(!validCount(data?.total)||!Array.isArray(data.items)||data.total<data.items.length)invalid();
        const followers=key==='followers-directory';
        listPage(host,data.items,50,data.nextCursor,item=>{if(!present(item.userName)||!present(item.userLogin))invalid();const lines=['@'+text(item.userLogin,128)];if(followers)lines.push('Követés: '+date(item.followedAt));else{if(![1,2,3].includes(item.tier)||typeof item.isGift!=='boolean'||Object.hasOwn(item,'isFreeTrial')&&typeof item.isFreeTrial!=='boolean')invalid();lines.push('Feliratkozói szint: '+item.tier,item.isGift?'Ajándék feliratkozás':'Nem ajándék feliratkozás',item.isFreeTrial===true?'Ingyenes próbaidőszak aktív':item.isFreeTrial===false?'Nem próbaidőszak':'Próbaidőszak: nincs adat');}card(host,text(item.userName,128),lines);},50);
        host.append(node('p','Twitch által visszaadott összes elem: '+count(data.total),'note'));break;
      }
      case 'own-videos':case 'own-clips':{
        const videos=key==='own-videos';listPage(host,data?.items,20,data?.nextCursor,item=>{
          if(!present(item.title)||!validCount(item.viewCount)||typeof item.durationSeconds!=='number'||!Number.isFinite(item.durationSeconds)||item.durationSeconds<0||videos&&!['archive','highlight','upload','past_premiere','premiere_upload'].includes(item.type)||!videos&&typeof item.featured!=='boolean')invalid();
          const mediaCard=card(host,text(item.title,300),[date(item.createdAt),count(item.viewCount)+' megtekintés',String(Math.round(item.durationSeconds*10)/10)+' másodperc',videos?({archive:'Archív adás',highlight:'Kiemelés',upload:'Feltöltés',past_premiere:'Korábbi premier',premiere_upload:'Premier feltöltés'})[item.type]:item.featured?'Kiemelt klip':'Klip']);
          if(videos&&extraReadEnabled&&mediaWriteEnabled&&verifiedRecord?.scopes.includes('channel:manage:videos')&&/^[1-9][0-9]{0,31}$/u.test(item.id??'')&&['archive','highlight','upload'].includes(item.type)){const btn=node('button','Törlés előkészítése');btn.type='button';btn.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('twitch-vod-delete-target',{detail:{id:item.id}})));mediaCard.append(btn);}
        },20);if(!videos)prepareClipDownload(data.items);break;
      }
      case 'own-icalendar':{
        if(!Array.isArray(data?.items)||data.items.length!==1||data.nextCursor!==null)invalid();
        const calendar=data.items[0],current=verifiedRecord,at=Date.now();
        if(!calendar||calendar.filename!=='twitch-schedule-'+current?.connection?.account?.id+'.ics'||typeof calendar.calendar!=='string'||calendar.calendar.length>524288||!calendar.calendar.startsWith('BEGIN:VCALENDAR\r\n')||!calendar.calendar.endsWith('END:VCALENDAR\r\n')||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\r(?!\n)/u.test(calendar.calendar))invalid();
        const btn=node('button','Naptárfájl letöltése (.ics)');btn.type='button';btn.addEventListener('click',()=>{
          if(busy||!verifiedRecord||!sameAccount(current,verifiedRecord)||Date.now()-at>snapshotAgeMs){host.replaceChildren();setState('own-icalendar-state','A lekérés már nem aktuális. Kérj új naptárat.','error');return;}
          try{const u=URL.createObjectURL(new Blob([calendar.calendar],{type:'text/calendar;charset=utf-8'}));const link=node('a');link.href=u;link.download=calendar.filename;link.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch{setState('own-icalendar-state','A naptárfájl letöltése nem indítható.','error');}
        });host.append(btn);break;
      }
      case 'content-labels':listPage(host,data?.items,100,false,item=>{
        if(!communityId(item.id)||!present(item.name)||item.name.length>256||typeof item.description!=='string'||item.description.length>4096)invalid();
        card(host,item.name,[item.description||'Nincs megadott leírás.']);
      },100);break;
      case 'cheermotes':listPage(host,data?.items,100,false,item=>{
        const kinds={global_first_party:'Twitch globális',global_third_party:'Külső globális',channel_custom:'Csatorna egyéni',sponsored:'Szponzorált'};
        if(!present(item.prefix)||item.prefix.length>128||!Object.hasOwn(kinds,item.type)||typeof item.isCharitable!=='boolean'||!Array.isArray(item.tiers)||item.tiers.length>20)invalid();
        const lines=[kinds[item.type],item.isCharitable?'Jótékonysági hozzájárulású':'Nincs jelzett jótékonysági hozzájárulás'];
        for(const tier of item.tiers){if(!tier||!validCount(tier.minBits)||tier.minBits<1||typeof tier.canCheer!=='boolean'||typeof tier.showInBitsCard!=='boolean')invalid();lines.push(count(tier.minBits)+' Bits · '+(tier.canCheer?'Cheer engedélyezett':'Cheer nem engedélyezett')+(tier.showInBitsCard?' · Bits kártyán':''));}
        card(host,item.prefix,lines);
      },100);break;
      case 'followed-channels':case 'followed-streams':{
        const live=key==='followed-streams';listPage(host,data?.items,20,data?.nextCursor,item=>{
          if(!present(item.name)||item.name.length>100||typeof item.login!=='string'||!/^[A-Za-z0-9_]{1,25}$/u.test(item.login))invalid();
          const lines=['@'+item.login];
          if(live){if(typeof item.title!=='string'||item.title.length>256||typeof item.gameName!=='string'||item.gameName.length>256||!validCount(item.viewerCount)||!communityDate(item.startedAt))invalid();lines.push(item.title||'Nincs cím',item.gameName||'Nincs kategória',count(item.viewerCount)+' néző','Kezdés: '+date(item.startedAt));}
          else {if(!communityDate(item.followedAt))invalid();lines.push('Követés: '+date(item.followedAt));}
          card(host,item.name,lines);
        },20);break;
      }
      case 'eventsub':{
        const types=new Set(['stream.online','stream.offline','channel.update']);
        if(!data||typeof data.webhookConfigured!=='boolean'||typeof data.truncated!=='boolean'||!Array.isArray(data.subscriptions)||data.subscriptions.length>1000||!Array.isArray(data.events)||data.events.length>50||!Array.isArray(data.blockedByOtherCallbackTypes)||data.blockedByOtherCallbackTypes.length>3||new Set(data.blockedByOtherCallbackTypes).size!==data.blockedByOtherCallbackTypes.length||data.blockedByOtherCallbackTypes.some(t=>!types.has(t)))invalid();
        const historyKnown=data.historyCorrelated!==undefined||data.historyScope!==undefined||data.historyLimit!==undefined;
        if(historyKnown&&(typeof data.historyCorrelated!=='boolean'||data.historyLimit!==50||data.historyScope!==(data.historyCorrelated?'stored_correlated_current_grant_receipts':'stored_site_channel_receipts')))invalid();
        const correlated=historyKnown&&data.historyCorrelated===true;
        for(const row of data.subscriptions){if(!row||!types.has(row.type)||!boundedText(row.status,128)||!boundedText(row.version,16)||!communityDate(row.createdAt)||!['webhook','conduit'].includes(row.transportMethod)||row.managedByThisSite!==true)invalid();}
        for(const row of data.events){if(!row||!types.has(row.type)||!communityDate(row.occurredAt)||!communityDate(row.receivedAt))invalid();}
        card(host,'Saját EventSub-lekérés',[data.webhookConfigured?'Webhook konfigurálva':'Webhook nincs konfigurálva',data.truncated?'Részleges előfizetéslista':'Előfizetési pillanatfelvétel','Tárolt előzmények: '+(correlated?'Az aktuális kapcsolat igazolt eseményei':historyKnown?'Csatornaelőzmények, nem igazolt jelenlegi előfizetés':'Az előzmények kapcsolata nem igazolt'),'A tárolt esemény nem igazolja az élő kézbesítést.']);
        const labels={'stream.online':'Adás indulása','stream.offline':'Adás vége','channel.update':'Csatorna módosítása'};
        for(const type of types){
          const current=data.subscriptions.filter(row=>row.type===type&&row.version===(type==='channel.update'?'2':'1')&&row.transportMethod==='webhook');
          const enabled=current.filter(row=>row.status==='enabled').length,pending=current.some(row=>row.status==='webhook_callback_verification_pending');
          const receipt=data.events.filter(row=>row.type===type).reduce((latest,row)=>!latest||Date.parse(row.receivedAt)>Date.parse(latest.receivedAt)?row:latest,null);
          const state=data.truncated?'Részleges lista, teljes állapot nem igazolt':enabled>1?'Több aktív előfizetés, ellenőrzés szükséges':enabled===1?'Aktív előfizetés a Twitch szerint':pending?'Webhook ellenőrzésre vár':data.blockedByOtherCallbackTypes.includes(type)?'Más callback miatt blokkolt':current.length?'Nincs aktív előfizetés':'Nincs listázott saját webhook';
          card(host,labels[type]+' · '+type,[state,receipt?'Legutóbbi tárolt beérkezés: '+date(receipt.receivedAt):'Nincs tárolt beérkezés az előzményablakban']);
        }
        for(const row of data.subscriptions)card(host,row.type,['Verzió: '+row.version,'Állapot: '+row.status,'Létrehozva: '+date(row.createdAt),row.transportMethod,'A webhelyhez kezelt']);
        if(!data.subscriptions.length)host.append(node('p','Nincs listázott előfizetés.','note'));
        for(const row of data.events)card(host,'Tárolt esemény: '+row.type,['Esemény: '+date(row.occurredAt),'Beérkezés: '+date(row.receivedAt)]);
        if(!data.events.length)host.append(node('p','Nincs tárolt esemény.','note'));
        partial=data.truncated;break;
      }
      case 'moderated-directory':listPage(host,data?.items,100,data?.nextCursor,item=>{
        if(typeof item.id!=='string'||!/^\d{1,32}$/u.test(item.id)||typeof item.login!=='string'||!/^[A-Za-z0-9_]{1,25}$/u.test(item.login)||!present(item.name)||item.name.length>200)invalid();
        card(host,item.name,['@'+item.login]);
      },100);break;
      case 'own-markers':listPage(host,data?.items,1000,data?.nextCursor,item=>{
        if(typeof item.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/u.test(item.id)||typeof item.videoId!=='string'||!/^\d{1,32}$/u.test(item.videoId)||!validCount(item.positionSeconds)||typeof item.description!=='string'||item.description.length>512||!communityDate(item.createdAt))invalid();
        const seconds=item.positionSeconds,offset=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
        card(host,offset+' · '+(item.description||'Névtelen marker'),['Videó ID: '+item.videoId,'Létrehozva: '+date(item.createdAt)]);
      },1000);break;
      case 'own-blocks':listPage(host,data?.items,50,data?.nextCursor,item=>{
        if(typeof item.id!=='string'||!/^\d{1,32}$/u.test(item.id)||typeof item.login!=='string'||! /^[A-Za-z0-9_]{1,25}$/u.test(item.login)||!present(item.name)||item.name.length>100)invalid();
        card(host,text(item.name,100),['@'+item.login]);
      },50);break;
      case 'installed-extensions':{
        const items=data?.items,seen=new Set();
        if(!Array.isArray(items)||items.length>500)invalid();
        for(const item of items){
          if(!item||!extensionId(item.id)||!extensionVersion(item.version)||!extensionName(item.name)||typeof item.canActivate!=='boolean'||!Array.isArray(item.types)||!item.types.length||item.types.length>4||item.types.some(type=>!Object.hasOwn(extensionTypes,type))||new Set(item.types).size!==item.types.length||seen.has(item.id+':'+item.version))invalid();
          seen.add(item.id+':'+item.version);
        }
        listPage(host,items,100,false,item=>card(host,item.name,['Verzió: '+item.version,item.types.map(type=>extensionTypes[type]).join(' · '),item.canActivate?'Aktiválható a Twitch szerint':'Nem jelölt aktiválhatónak']),500);break;
      }
      case 'active-extensions':{
        const slots=data?.slots,seen=new Set();if(!Array.isArray(slots)||!slots.length||slots.length>totalExtensionSlots)invalid();
        for(const slot of slots){
          if(!slot||!Object.hasOwn(extensionSlots,slot.kind)||!intBetween(slot.slot,1,extensionSlots[slot.kind])||typeof slot.active!=='boolean'||seen.has(slot.kind+':'+slot.slot))invalid();
          seen.add(slot.kind+':'+slot.slot);
          const label=extensionTypes[slot.kind]+' · '+slot.slot+'. hely';
          if(!slot.active){card(host,label,['Nem látható aktív bővítmény; nem igazoltan üres.']);continue;}
          if(!extensionId(slot.id)||!extensionVersion(slot.version)||!extensionName(slot.name)||slot.kind==='component'&&(!intBetween(slot.x,0,2147483647)||!intBetween(slot.y,0,2147483647)))invalid();
          card(host,label,[slot.name,'Aktívként látható · '+slot.version,...(slot.kind==='component'?['Pozíció: '+count(slot.x)+' × '+count(slot.y)]:[])]);
        }
        if(slots.length<totalExtensionSlots)host.append(node('p','A nem listázott helyek állapota nem igazolható.','note'));
        break;
      }
      case 'guest-star-settings':{
        const settings=data?.settings;if(!booleans(settings,['isModeratorSendLiveEnabled','isBrowserSourceAudioEnabled'])||!intBetween(settings.slotCount,1,6)||!['TILED','SCREENSHARE'].includes(settings.groupLayout))invalid();
        card(host,'Saját Stream Together beállítások',['Vendéghelyek száma: '+count(settings.slotCount),'Elrendezés: '+(settings.groupLayout==='TILED'?'Mozaikos':'Képernyőmegosztás'),'Moderátor élőbe kapcsolhat vendéget: '+yesNo(settings.isModeratorSendLiveEnabled),'Böngészőforrás hangja: '+flag(settings.isBrowserSourceAudioEnabled)]);break;
      }
      case 'guest-star-session':{
        const session=data?.session;if(session===null){note(host,'A Twitch nem jelez aktív Stream Together munkamenetet.');break;}
        if(!session||!guestSessionId(session.id)||!Array.isArray(session.guests)||session.guests.length>8)invalid();
        const seen=new Set();
        card(host,'Aktuális Stream Together munkamenet',['A Twitch '+count(session.guests.length)+' helyhez rendelt vendéget listáz.']);
        for(const guest of session.guests){
          if(!guest||!guestSlot(guest.slotId)||seen.has(guest.slotId)||!userId(guest.userId)||typeof guest.isLive!=='boolean'||!intBetween(guest.volume,0,200)||!guestTimestamp(guest.assignedAt)||!booleans(guest.audio,guestMediaKeys)||!booleans(guest.video,guestMediaKeys)||guest.slotId==='0'&&guest.userId!==verifiedRecord?.connection?.account?.id)invalid();
          seen.add(guest.slotId);
          card(host,guest.slotId==='0'?'Host':guest.slotId==='SCREENSHARE'?'Képernyőmegosztás':'Vendéghely '+guest.slotId,['Twitch felhasználóazonosító: '+guest.userId,guest.isLive?'Élőbe kapcsolva':'Nincs élőbe kapcsolva','Hangerő: '+count(guest.volume),'Helyhez rendelve: '+date(guest.assignedAt),guestMediaLine('Hang',guest.audio),guestMediaLine('Videó',guest.video)]);
        }
        break;
      }
      case 'guest-star-invites':{
        const invites=data?.invites,sessionId=data?.sessionId;
        if(!Array.isArray(invites)||invites.length>100||sessionId!==null&&!guestSessionId(sessionId)||sessionId===null&&invites.length!==0)invalid();
        if(sessionId===null){note(host,'Nincs aktív Stream Together munkamenet.');break;}
        const seen=new Set();
        listPage(host,invites,100,false,invite=>{
          if(!invite||!userId(invite.userId)||seen.has(invite.userId)||invite.status!=='INVITED'||!guestTimestamp(invite.invitedAt)||!booleans(invite,['isAudioEnabled','isVideoEnabled','isAudioAvailable','isVideoAvailable']))invalid();
          seen.add(invite.userId);
          card(host,'Meghívott Twitch felhasználó: '+invite.userId,['Függő meghívás · '+date(invite.invitedAt),'Hang: elérhető: '+yesNo(invite.isAudioAvailable)+' · engedélyezve: '+yesNo(invite.isAudioEnabled),'Videó: elérhető: '+yesNo(invite.isVideoAvailable)+' · engedélyezve: '+yesNo(invite.isVideoEnabled)]);
        },100);break;
      }
      case 'channel-editors':listPage(host,data?.items,100,false,item=>{if(!present(item.name))invalid();card(host,text(item.name,100),['Hozzáadás: '+date(item.createdAt)]);},4096);break;
      case 'chat-color':case 'own-profile':{
        if(!Array.isArray(data?.items)||data.items.length>1||data.nextCursor!==null||key==='own-profile'&&data.items.length!==1)invalid();
        if(!data.items.length){note(host,'A Twitch nem adott vissza saját fiókadatot.');break;}
        const item=data.items[0];if(item.id!==verifiedRecord?.connection?.account?.id||!present(item.name))invalid();
        const value=key==='chat-color'?item.color:item.description;
        if(key==='chat-color'?(value!==null&&(typeof value!=='string'||!/^#[0-9a-f]{6}$/iu.test(value))):typeof value!=='string'||value.length>1200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value))invalid();
        card(host,item.name,[key==='chat-color'?(value===null?'Még nincs beállított szín':value):value||'Üres profilleírás']);prepareAccountWrite(key,value);break;
      }
      case 'games':case 'top-games':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!/^\d{1,32}$/u.test(item.id)||!present(item.name)||item.igdbId!==null&&!/^\d{1,32}$/u.test(item.igdbId)||key==='games'&&item.id!==catalogPageQuery.get(key))invalid();card(host,item.name,['Twitch játékazonosító: '+item.id,...(item.igdbId?['IGDB: '+item.igdbId]:[])]);},key==='games'?1:20);break;
      case 'search-channels':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!/^\d{1,32}$/u.test(item.id)||!present(item.name)||! /^[A-Za-z0-9_]{1,25}$/u.test(item.login)||typeof item.live!=='boolean'||typeof item.gameName!=='string'||item.gameName.length>256||typeof item.title!=='string'||item.title.length>256)invalid();card(host,item.name,['@'+item.login,'Twitch csatornaazonosító: '+item.id,item.live?'Élő':'Offline',item.gameName||'Nincs kategória',item.title||'Nincs adáscím']);},20);break;
      case 'released-extension':{
        if(data?.nextCursor!==null||!Array.isArray(data.items)||data.items.length!==1)invalid();
        const item=data.items[0],paragraph=(value,max)=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
        if(!item||item.id!==catalogPageQuery.get(key)||!extensionName(item.name)||!extensionName(item.authorName)||item.authorName.length>256||!extensionVersion(item.version)||item.state!=='Released'||!paragraph(item.summary,1024)||!paragraph(item.description,4096)||!booleans(item,['bitsEnabled','canInstall','chatSupport','requestsIdentityLink'])||!['none','hosted','custom'].includes(item.configurationLocation)||!['none','optional'].includes(item.subscriptionsSupport))invalid();
        card(host,item.name,['Kiadott verzió: '+item.version,'Készítő: '+item.authorName,'Azonosító: '+item.id,item.summary,item.description,'Bits: '+flag(item.bitsEnabled),'Telepíthető a Twitch szerint: '+flag(item.canInstall),'Chat-támogatás: '+flag(item.chatSupport),'Fiók-azonosítási kérés: '+flag(item.requestsIdentityLink),'Konfiguráció: '+({none:'Nincs',hosted:'Twitch',custom:'Egyedi'}[item.configurationLocation]),'Feliratkozás-támogatás: '+(item.subscriptionsSupport==='optional'?'Opcionális':'Nincs')]);break;
      }
      case 'extension-live-channels':{
        const seen=new Set(),paragraph=value=>typeof value==='string'&&value.length<=256&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
        listPage(host,data?.items,20,data?.nextCursor,item=>{if(!/^\d{1,32}$/u.test(item.id)||!present(item.name)||item.name.length>100||seen.has(item.id)||item.gameId!==null&&!/^\d{1,32}$/u.test(item.gameId)||!paragraph(item.gameName)||!paragraph(item.title))invalid();seen.add(item.id);card(host,item.name,['Twitch csatornaazonosító: '+item.id,'Élőként listázva',item.gameName||'Nincs kategória',item.title||'Nincs adáscím']);},20);break;
      }
      case 'team':case 'channel-teams':listPage(host,data?.items,100,data?.nextCursor,item=>{if(!/^\d{1,32}$/u.test(item.id)||!present(item.name)||!present(item.displayName)||key==='team'&&item.id!==catalogPageQuery.get(key))invalid();card(host,item.displayName,[item.name,'Twitch csapatazonosító: '+item.id,...(item.createdAt?['Létrehozva: '+date(item.createdAt)]:[])]);},key==='team'?1:4096);break;
      case 'check-subscription':{
        if(data?.nextCursor!==null||!Array.isArray(data.items)||data.items.length!==1||typeof data.items[0]?.subscribed!=='boolean')invalid();const item=data.items[0];
        if(!item.subscribed){note(host,'A saját fiókhoz nincs Twitch-feliratkozás ezen a csatornán.');break;}
        if(item.broadcasterId!==catalogPageQuery.get(key)||!present(item.name)||! /^[A-Za-z0-9_]{1,25}$/u.test(item.login)||!['1000','2000','3000'].includes(item.tier)||typeof item.isGift!=='boolean'||Object.hasOwn(item,'isFreeTrial')&&typeof item.isFreeTrial!=='boolean')invalid();
        card(host,item.name,['@'+item.login,'Saját fiók feliratkozása: '+({1000:'1. szint',2000:'2. szint',3000:'3. szint'})[item.tier],item.isGift?'Ajándék feliratkozás':'Nem ajándék feliratkozás',item.isFreeTrial===true?'Ingyenes próbaidőszak aktív':item.isFreeTrial===false?'Nem próbaidőszak':'Próbaidőszak: nincs adat']);break;
      }
      case 'emote-sets':if(data?.nextCursor!==null)invalid();
      case 'global-emotes':if(data?.nextCursor!==null)invalid();
      // Same safe text renderer, with no image, provider click URL or markup.
      case 'channel-emotes':case 'user-emotes':listPage(host,data?.items,100,data?.nextCursor,item=>{if(!present(item.name)||!Array.isArray(item.formats)||!item.formats.length||item.formats.some(value=>!['static','animated'].includes(value))||key==='emote-sets'&&item.emoteSetId!==catalogPageQuery.get(key))invalid();card(host,text(item.name,128),[item.formats.map(v=>v==='static'?'Statikus':'Animált').join(' · '),...(item.emoteType?['Típus: '+text(item.emoteType,64)]:[]),...(item.tier?['Szint: '+text(item.tier,32)]:[]),...(communityId(item.emoteSetId)?['Emote-készlet azonosító: '+item.emoteSetId]:[])]);},4096);break;
      case 'global-badges':if(data?.nextCursor!==null)invalid();
      case 'channel-badges':listPage(host,data?.items,100,false,item=>{
        if(!present(item.setId)||!Array.isArray(item.versions)||item.versions.length>4096)invalid();
        card(host,text(item.setId,128),[...item.versions.slice(0,20).map(v=>{if(!present(v?.id))invalid();return text(v.title,256)+' · '+text(v.id,128);}),...(item.versions.length>20?['További változatok: '+count(item.versions.length-20)]:[])]);
      },4096);break;
      case 'moderators':case 'vips':readNames(host,data);break;
      case 'moderation-bans':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!present(item.name)||!present(item.login))invalid();card(host,text(item.name,100),['@'+text(item.login,100),'Kezdés: '+date(item.createdAt),item.expiresAt?'Lejárat: '+date(item.expiresAt):'Nincs megadott lejárat']);},20);break;
      case 'blocked-terms':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!present(item.text))invalid();card(host,text(item.text),['Létrehozva: '+date(item.createdAt),item.expiresAt?'Lejárat: '+date(item.expiresAt):'Nincs rögzített lejárat']);});break;
      case 'unban-requests':listPage(host,data?.items,20,data?.nextCursor,item=>{if(!present(item.name)||!present(item.login)||item.status!=='pending')invalid();card(host,text(item.name,100),['@'+text(item.login,100),'Függő kérelem',date(item.createdAt)]);});break;
      default:invalid();
    }
    if(tools[key][2]){if(data.nextCursor!==null&&!cursorValue(data.nextCursor))invalid();if(data.nextCursor!==null)extraCursor.set(key,data.nextCursor);}
    prepareModeration(key,data);setState(key+'-state',partial?'Részleges adat. A hiányzó jogosultság külön jelölve.':'A saját Twitch-adatok lekérve.',partial?'warning':'ready');
  }
  function invalidateView(message){clear();setState('connection-state',message,'error');noData('Az adat nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');setState('twitch-status',message,'error');}
  const clipDownloadId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/u.test(v);
  function resetClipDownload(){clipDownloadSnapshot=null;const select=$('clip-download-select');const option=node('option','Válassz saját klipet');option.value='';select.replaceChildren(option);select.value='';$('clip-download-items').replaceChildren();setState('clip-download-state','Előbb kérj friss saját kliplistát és megfelelő Twitch-engedélyt.');}
  function prepareClipDownload(items){
    resetClipDownload();if(!extraReadEnabled||!verifiedRecord||!hasScope(verifiedRecord.scopes,clipDownloadScopes)){setState('clip-download-state','Hiányzó Twitch-engedély: '+clipDownloadScopes.join(' vagy '));return;}
    if(!Array.isArray(items)||items.length>20||items.some(item=>!clipDownloadId(item?.id))||new Set(items.map(item=>item.id)).size!==items.length)return;
    clipDownloadSnapshot={record:verifiedRecord,at:Date.now(),ids:items.map(item=>item.id)};for(const item of items){const option=node('option',text(item.title,300));option.value=item.id;$('clip-download-select').append(option);}setState('clip-download-state',items.length?'Válassz klipet a saját, friss listából.':'Nincs elérhető saját klip.','ready');
  }
  function syncClipDownload(){const valid=extraReadEnabled&&!!clipDownloadSnapshot&&!!verifiedRecord&&sameAccount(clipDownloadSnapshot.record,verifiedRecord)&&Date.now()-clipDownloadSnapshot.at<=snapshotAgeMs;const enabled=!busy&&valid&&clipDownloadSnapshot.ids.length>0;$('clip-download-fields').disabled=!enabled;$('clip-download-submit').disabled=!enabled||!clipDownloadSnapshot.ids.includes($('clip-download-select').value);}
  function safeClipLink(value){if(value===null)return null;if(typeof value!=='string'||value.length>4096||/[\u0000-\u001f\u007f]/u.test(value))invalid();try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&['production.assets.clips.twitchcdn.net','clips-media-assets2.twitch.tv'].includes(u.hostname))return u.href;}catch{}invalid();}
  async function readClipDownload(){
    const snapshot=clipDownloadSnapshot,selected=$('clip-download-select').value,host=$('clip-download-items');
    if(busy||!snapshot||!snapshot.ids.includes(selected)||!clipDownloadId(selected)||Date.now()-snapshot.at>snapshotAgeMs||!verifiedRecord||!sameAccount(snapshot.record,verifiedRecord)){resetClipDownload();syncControls();return;}
    const current=begin();host.replaceChildren();setState('clip-download-state','A saját klip és kapcsolat ellenőrzése…');
    try{
      const before=normalizeConnection(await get('connection'));if(current!==epoch)return;
      if(!sameAccount(snapshot.record,before)||!hasScope(before.scopes,clipDownloadScopes)){invalidateView('A Twitch-kapcsolat vagy engedély megváltozott.');return;}
      let data,problem;try{data=await readPath('/api/integrations/twitch/account-read?kind=clip-download&query='+encodeURIComponent(selected));}catch(e){problem=e instanceof Error?e.message:'A klip nem igazolható.';}
      if(current!==epoch)return;const after=normalizeConnection(await get('connection'));if(current!==epoch)return;
      if(!sameAccount(before,after)){invalidateView('A Twitch-kapcsolat vagy engedély megváltozott.');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);
      if(problem){setState('clip-download-state',problem,'error');return;}
      if(snapshot!==clipDownloadSnapshot||$('clip-download-select').value!==selected||!Array.isArray(data?.items)||data.items.length>1||data.nextCursor!==null)invalid();
      if(!data.items.length){setState('clip-download-state','A saját klip nem érhető el vagy a Twitch nem engedte a letöltést.');return;}
      const item=data.items[0];if(!item||item.clipId!==selected)invalid();const links=[['Fekvő klip megnyitása',safeClipLink(item.landscapeDownloadUrl)],['Álló klip megnyitása',safeClipLink(item.portraitDownloadUrl)]],issuedAt=Date.now();
      for(const [label,url] of links)if(url){const link=node('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';link.addEventListener('click',e=>{if(busy||!verifiedRecord||!sameAccount(after,verifiedRecord)||snapshot!==clipDownloadSnapshot||$('clip-download-select').value!==selected||Date.now()-issuedAt>60000){e.preventDefault();host.replaceChildren();setState('clip-download-state','A link már nem aktuális. Kérj új lekérést.','error');}});host.append(link);}
      setState('clip-download-state',links.some(([,url])=>url)?'Ideiglenes linkek. Csak a kiválasztott link megnyitásával indulhat letöltés; 60 másodpercen belül használd.':'A Twitch nem adott vissza elérhető videóformátumot.','ready');
    }catch(e){if(current!==epoch)return;invalidateView('A Twitch-kapcsolat vagy a letöltési adat nem igazolható.');setState('clip-download-state',e instanceof Error?e.message:'A lekérés nem igazolható.','error');}
    finally{finish(current);}
  }
  function closeNativeReads(){
    nativeReadEpoch++;resetNativeWrite(null,'A részletes nézet bezárva. Kérj új lekérést.');
    if(extraReadEnabled)for(const key of nativeReadKeys){$(key+'-items').replaceChildren();setState(key+'-state','A részletes nézet bezárva. Kérj új lekérést.');}
  }
  async function readTool(key,afterCursor=null){
    if(key==='own-clips'&&!busy)resetClipDownload();
    if(busy||!Object.hasOwn(tools,key)||afterCursor!==null&&(!cursorValue(afterCursor)||extraCursor.get(key)!==afterCursor))return;
    let query=null;if(Object.hasOwn(catalogQueries,key)){query=catalogQuery(key);if(query===null||afterCursor!==null&&query!==catalogPageQuery.get(key)){resetCatalogQuery(key);toolReadState(key,'Adj meg pontos Twitch-azonosítót vagy 2–80 karakteres keresést.','error');return;}catalogPageQuery.set(key,query);}
    const observedEpoch=begin(),observedNativeEpoch=nativeReadEpoch;if(Object.hasOwn(nativeWriteSnapshots,key))resetNativeWrite(key);const stale=()=>observedEpoch!==epoch||nativeReadKeys.includes(key)&&observedNativeEpoch!==nativeReadEpoch;extraCursor.delete(key);if(key==='charity-donations'&&afterCursor===null)donationCampaignId=null;const host=$(key+'-items');if(Object.hasOwn(accountSnapshots,key))resetAccountWrite(key);if(key==='channel-policy')resetPolicy();if(key==='pinned')resetPinned();if(key==='chat-settings')resetChatSettings();if(['polls','predictions','channel-points'].includes(key))resetInteraction(key);resetModeration(key);if(key==='ads')resetAds();host.replaceChildren();toolReadState(key,'A saját kapcsolat ellenőrzése folyamatban…');
    try{
      const before=normalizeConnection(await get('connection'));if(stale())return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,before)){invalidateView('A kapcsolat vagy az engedély időközben megváltozott. Kérj új lekérést.');toolReadState(key,'A korábbi adat nem jeleníthető meg. Kérj új lekérést.','error');return;}
      if(!connected(before)){clear();renderConnection(before);prepareConsent(before);noData('Nincs ellenőrzött saját Twitch-kapcsolat.');setState('twitch-status','Twitch-adat nem kérhető le csatlakoztatott saját fiók nélkül.');toolReadState(key,'Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      if(!hasScope(before.scopes,tools[key][1])){renderConnection(before);acceptVerified(before);prepareConsent(before);toolReadState(key,'Hiányzó Twitch-engedély: '+tools[key][1].join(' vagy '));return;}
      let data,problem;try{data=await get(key,afterCursor,query);}catch(e){problem=e instanceof Error?e.message:'A lekérés nem igazolható.';}
      if(stale())return;
      const after=normalizeConnection(await get('connection'));if(stale())return;
      if(!sameAccount(before,after)){invalidateView('A kapcsolat vagy az engedély időközben megváltozott. Kérj új lekérést.');toolReadState(key,'A korábbi adat nem jeleníthető meg. Kérj új lekérést.','error');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);
      if(query!==null&&(query!==catalogQuery(key)||query!==catalogPageQuery.get(key))){resetCatalogQuery(key);return;}
      if(problem){if(key==='guest-star-invites'){resetNativeWrite('guest-star-session','A munkamenet nem igazolható. Kérj új lekérést.');$('guest-star-session-items').replaceChildren();setState('guest-star-session-state','A munkamenet nem igazolható. Kérj új lekérést.');}toolReadState(key,problem,'error');return;}
      try{if(afterCursor!==null&&data?.nextCursor===afterCursor)invalid();if(key==='charity-donations'&&afterCursor!==null&&data?.campaignId!==donationCampaignId)throw Error('A jótékonysági kampány megváltozott. Kérj új első oldalt.');renderTool(key,data,after.scopes);prepareNativeWrite(key,data);}catch(e){if(key==='channel-policy')resetPolicy();if(key==='pinned')resetPinned();if(key==='chat-settings')resetChatSettings();if(['polls','predictions','channel-points'].includes(key))resetInteraction(key);resetModeration(key);if(key==='ads')resetAds();host.replaceChildren();if(key==='guest-star-invites'){resetNativeWrite('guest-star-session','A munkamenet nem igazolható. Kérj új lekérést.');$('guest-star-session-items').replaceChildren();setState('guest-star-session-state','A munkamenet nem igazolható. Kérj új lekérést.');}toolReadState(key,e instanceof Error?e.message:'A lekérés nem igazolható.','error');}
    }catch(e){if(stale())return;const message=e instanceof Error?e.message:'A kapcsolat nem igazolható.';invalidateView(message);toolReadState(key,message,'error');}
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
  function nativeAvailable(snapshot,required){return stageFor(required)&&snapshot!==null&&verifiedRecord!==null&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(required)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs;}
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
  async function mutateNative(action,method,payload,summary,validate,snapshot,required,statusId,available=nativeAvailable){
    if(busy||!available(snapshot,required)){setState(statusId,'A szükséges friss adat vagy Twitch-engedély hiányzik. Kérj új lekérést.','error');syncControls();return;}
    const allowed={'schedule':['POST','PATCH','DELETE'],'schedule-vacation':['POST'],'chat-settings':['PATCH'],polls:['POST'],predictions:['POST'],'channel-points':['POST'],'moderation-bans':['POST'],'moderation-controls':['POST'],'moderation-blocked-terms':['POST','DELETE'],'unban-requests':['PATCH'],'channel-roles':['POST','DELETE'],'chat-message':['POST'],'chat-announcement':['POST'],'pinned-chat-actions':['POST'],'chat-delete':['POST'],shoutout:['POST'],raid:['POST'],'suspicious-status':['POST'],'channel-policy-update':['POST'],'account-update':['POST'],ads:['POST'],commercial:['POST'],markers:['POST'],clips:['POST'],'vod-clips':['POST']};if(!Object.hasOwn(allowed,action)||!allowed[action].includes(method))return;
    const record=verifiedRecord,expectedBroadcasterId=record.connection.account.id;
    if(!window.confirm(summary+'\nSaját csatorna: '+record.connection.account.name+'\nBiztosan jóváhagyod?'))return;
    const observedEpoch=begin();clear();noData('A módosítás után új lekérés szükséges.');setState('connection-state','A kapcsolat újraellenőrzése folyamatban.');setState('twitch-status','Módosítás előtti ellenőrzés…');setState(statusId,'Módosítás előtti ellenőrzés…');
    let sent=false,knownFailure=null;
    try{
      const current=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(record,current)||!current.scopes.includes(required)||(Date.now()-snapshot.at<0||Date.now()-snapshot.at>snapshotAgeMs))throw Error('changed');
      setState(statusId,'Módosítás folyamatban…');sent=true;
      const response=await fetch('/api/integrations/twitch/'+action,{method,credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expectedBroadcasterId,...payload}),signal:AbortSignal.timeout(14000)});
      const answer=await response.json().catch(()=>null);if(observedEpoch!==epoch)return;
      if(action==='chat-message'||action==='chat-announcement'){
        if(response.status===409&&answer?.error?.code==='TWITCH_SHARED_CHAT_ACTIVE')knownFailure='A megosztott chat aktív. A szolgáltatói küldés nem indult el.';
        if(response.status===502&&answer?.error?.code==='TWITCH_SHARED_CHAT_UNVERIFIED')knownFailure='A megosztott chat állapota nem igazolható. A szolgáltatói küldés nem indult el.';
      }
      if(action==='raid'){
        if(response.status===409&&answer?.error?.code==='TWITCH_RAID_PRECONDITION_FAILED')knownFailure='A célpont megváltozott, vagy aktív a megosztott chat. A szolgáltatói raidkérés nem indult el.';
        if(response.status===409&&answer?.error?.code==='TWITCH_EXTRA_CONFLICT')knownFailure='A Twitch szerint már folyamatban van egy raid; az új raidkérést nem fogadta el.';
        if(payload.action==='cancel-raid'&&response.status===404&&answer?.error?.code==='TWITCH_EXTRA_NOT_FOUND')knownFailure='A Twitch nem talált leállítható függő raidet. A raid aktuális állapota nem igazolt.';
        if(response.status===429&&answer?.error?.code==='TWITCH_EXTRA_RATE_LIMITED')knownFailure='A Twitch elutasította a kérést a műveleti korlát miatt.';
      }
      if(action==='shoutout'&&response.status===409&&answer?.error?.code==='TWITCH_SHOUTOUT_PRECONDITION_FAILED')knownFailure='A célpont megváltozott, vagy aktív a megosztott chat. A szolgáltatói ajánlás nem indult el.';
      if(action==='account-update'&&response.status===409&&answer?.error?.code==='TWITCH_ACCOUNT_UPDATE_PRECONDITION_FAILED')knownFailure='A jelenlegi érték megváltozott vagy már megegyezik az újjal. A szolgáltatói módosítás nem indult el.';
      if(action==='suspicious-status'&&response.status===409&&answer?.error?.code==='TWITCH_SUSPICIOUS_STATUS_PRECONDITION_FAILED')knownFailure='A célpont megváltozott, vagy aktív a megosztott chat. A szolgáltatói moderációs módosítás nem indult el.';
      if(action==='chat-delete'&&response.status===409&&answer?.error?.code==='TWITCH_CHAT_DELETE_PRECONDITION_FAILED')knownFailure='Aktív megosztott chat. A szolgáltatói törlés nem indult el.';
      if(action==='pinned-chat-actions'&&response.status===409&&answer?.error?.code==='TWITCH_PINNED_CHAT_PRECONDITION_FAILED')knownFailure='A kitűzött üzenet állapota megváltozott, vagy aktív a megosztott chat. A szolgáltatói módosítás nem indult el.';
      if(action==='channel-policy-update'&&response.status===409&&answer?.error?.code==='TWITCH_CHANNEL_POLICY_PRECONDITION_FAILED')knownFailure='A csatornabeállítások megváltoztak vagy a kiválasztott érték már érvényes. Szolgáltatói módosítás nem indult el.';
      const outcome=response.ok&&answer?.ok===true&&validate(answer.data);if(!outcome)throw Error('unconfirmed');
      const detail=typeof outcome==='object'?outcome:{message:'A Twitch visszaigazolta a módosítást. Kérj új lekérést az aktuális állapothoz.',kind:'ready'};
      setState(statusId,detail.message,detail.kind);setState('twitch-status',typeof outcome==='object'?detail.message:'Módosítás visszaigazolva. Kérj új lekérést.',detail.kind);setState('connection-state','Kérj új kapcsolatellenőrzést.');
    }catch{if(observedEpoch!==epoch)return;const message=knownFailure?knownFailure+' Kérj új lekérést; ne ismételd meg automatikusan.':sent?'A módosítás eredménye nem igazolható. Ne ismételd meg automatikusan; ellenőrizd a friss Twitch-állapotot.':'A saját kapcsolat vagy engedély újraellenőrzése nem sikerült. A módosítást nem küldtük el.';setState(statusId,message,'error');setState('twitch-status',message,'error');setState('connection-state','Kérj új kapcsolatellenőrzést.','error');}
    finally{finish(observedEpoch);}
  }
  const policyLabels={DebatedSocialIssuesAndPolitics:'Vitatott társadalmi kérdések és politika',DrugsIntoxication:'Drogok és alkohol',SexualThemes:'Szexuális témák',ViolentGraphic:'Erőszakos, grafikus tartalom',Gambling:'Szerencsejáték',ProfanityVulgarity:'Trágár beszéd',MatureGame:'Érett játék (nem módosítható)'};
  const policyInitial='Előbb kérj friss saját csatornabeállításokat.';
  const validPolicy=value=>!!value&&typeof value.language==='string'&&/^(?:[a-z]{2}|other)$/u.test(value.language)&&Number.isInteger(value.delaySeconds)&&value.delaySeconds>=0&&value.delaySeconds<=900&&typeof value.brandedContent==='boolean'&&Array.isArray(value.classificationLabels)&&value.classificationLabels.length<=7&&new Set(value.classificationLabels).size===value.classificationLabels.length&&value.classificationLabels.every(id=>Object.hasOwn(policyLabels,id));
  const policyAvailable=snapshot=>policyWriteEnabled&&!!snapshot&&!!verifiedRecord&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(scope.broadcast)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs;
  function resetPolicy(){policySnapshot=null;for(const id of ['policy-language','policy-delay'])$(id).value='';$('policy-label').value='DebatedSocialIssuesAndPolitics';$('policy-label-enabled').value='false';$('policy-branded').value='false';setState('channel-policy-write-state',policyInitial);}
  function syncPolicyControls(){const available=!busy&&policyAvailable(policySnapshot);$('channel-policy-fields').disabled=!available;for(const id of ['policy-language-submit','policy-delay-submit','policy-label-submit','policy-branded-submit'])$(id).disabled=!available;}
  function policyLabelSelected(){if(policySnapshot)$('policy-label-enabled').value=String(policySnapshot.policy.classificationLabels.includes($('policy-label').value));}
  function preparePolicy(data){
    if(!policyWriteEnabled)return;
    if(!verifiedRecord?.scopes.includes(scope.broadcast)){setState('channel-policy-write-state','Hiányzó Twitch-engedély: '+scope.broadcast);return;}
    policySnapshot={record:verifiedRecord,at:Date.now(),policy:{language:data.language,delaySeconds:data.delaySeconds,classificationLabels:[...data.classificationLabels],brandedContent:data.brandedContent}};
    $('policy-language').value=data.language;$('policy-delay').value=String(data.delaySeconds);$('policy-branded').value=String(data.brandedContent);policyLabelSelected();setState('channel-policy-write-state','Friss saját beállítások. Öt perc után új lekérés szükséges.','ready');
  }
  function writePolicy(action){
    if(busy||!policyWriteEnabled)return;
    if(!policyAvailable(policySnapshot)){setState('channel-policy-write-state','Friss saját csatorna és megfelelő Twitch-engedély szükséges.','error');syncControls();return;}
    const p=policySnapshot.policy,payload={action,expectedPolicy:p};let summary,unchanged;
    if(action==='set-language'){const language=$('policy-language').value.trim().toLowerCase();if(!/^(?:[a-z]{2}|other)$/u.test(language)){setState('channel-policy-write-state','Adj meg kétbetűs nyelvi kódot vagy other értéket.','error');return;}payload.language=language;summary='Csatorna nyelvének módosítása: '+p.language+' → '+language;unchanged=p.language===language;}
    else if(action==='set-delay'){const delaySeconds=integer($('policy-delay').value,0,900);if(delaySeconds===null){setState('channel-policy-write-state','0–900 közötti egész másodperc szükséges.','error');return;}payload.delaySeconds=delaySeconds;summary='Adáskésleltetés: '+p.delaySeconds+' → '+delaySeconds+' másodperc (Partner-funkció)';unchanged=p.delaySeconds===delaySeconds;}
    else if(action==='set-label'){const labelId=$('policy-label').value,raw=$('policy-label-enabled').value;if(labelId==='MatureGame'||!Object.hasOwn(policyLabels,labelId)||!['true','false'].includes(raw))return;const enabled=raw==='true';Object.assign(payload,{labelId,enabled});summary='Tartalmi jelölés: '+policyLabels[labelId]+' · '+(enabled?'bekapcsolás':'kikapcsolás')+'. Csak a valós adástartalomnak megfelelő állapotot állítsd be.';unchanged=p.classificationLabels.includes(labelId)===enabled;}
    else if(action==='set-branded-content'){const raw=$('policy-branded').value;if(!['true','false'].includes(raw))return;payload.enabled=raw==='true';summary='Márkázott tartalom jelölése: '+(payload.enabled?'Igen':'Nem');unchanged=p.brandedContent===payload.enabled;}
    else return;
    if(unchanged){setState('channel-policy-write-state','A kiválasztott érték már érvényes.');return;}
    return mutateNative('channel-policy-update','POST',payload,summary,data=>data?.ok===true,policySnapshot,scope.broadcast,'channel-policy-write-state',policyAvailable);
  }
  function bindPolicy(){
    $('channel-policy-write-panel').hidden=!policyWriteEnabled;$('policy-label').addEventListener('change',policyLabelSelected);
    for(const [id,action] of [['policy-language-submit','set-language'],['policy-delay-submit','set-delay'],['policy-label-submit','set-label'],['policy-branded-submit','set-branded-content']])$(id).addEventListener('click',()=>writePolicy(action));
  }
  function resetCatalogQuery(key){catalogPageQuery.delete(key);extraCursor.delete(key);$(key+'-items').replaceChildren();setState(key+'-state','Kérj új lekérést a megadott kereséshez.');syncControls();}
  const accountAvailable=(snapshot,required)=>accountWriteEnabled&&!!snapshot&&!!verifiedRecord&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(required)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs;
  function resetAccountWrite(key){for(const name of key?[key]:Object.keys(accountSnapshots)){accountSnapshots[name]=null;$(name+'-value').value='';setState(name+'-write-state','Előbb kérj friss saját fiókadatot és megfelelő engedélyt.');}}
  function prepareAccountWrite(key,value){if(!accountWriteEnabled||!verifiedRecord?.scopes.includes(accountWriteScopes[key]))return;accountSnapshots[key]={record:verifiedRecord,at:Date.now(),value};$(key+'-value').value=key==='own-profile'?value:'';setState(key+'-write-state','A friss saját érték ellenőrizve. Csak megerősítés után módosítható.','ready');}
  function syncAccountWrite(){for(const key of Object.keys(accountSnapshots)){const ready=!busy&&accountAvailable(accountSnapshots[key],accountWriteScopes[key]);$(key+'-write-fields').disabled=!ready;$(key+'-write-submit').disabled=!ready;}}
  function writeOwnAccount(key){
    if(busy||!accountAvailable(accountSnapshots[key],accountWriteScopes[key]))return;
    const snapshot=accountSnapshots[key],raw=$(key+'-value').value;let payload,summary;
    if(key==='chat-color'){
      if(!Object.hasOwn(chatColors,raw)){setState(key+'-write-state','Válassz Twitch-alapszínt.','error');return;}
      if(snapshot.value?.toLowerCase()===chatColors[raw]){setState(key+'-write-state','Ez a szín már érvényes.');return;}
      payload={action:'chat-color',color:raw,expectedValue:snapshot.value};summary='Saját felhasználónév chat-színe minden Twitch-chaten: '+(snapshot.value??'nincs')+' → '+raw;
    }else{
      const description=raw.normalize('NFC');if(raw.length>1200||/[\u0000-\u001f\u007f]/u.test(raw)||[...description.replace(/</g,'&lt;').replace(/>/g,'&gt;')].length>300){setState(key+'-write-state','Legfeljebb 300 karakter, egy sorban.','error');return;}
      if(snapshot.value===description||snapshot.value===description.replace(/</g,'&lt;').replace(/>/g,'&gt;')){setState(key+'-write-state','Ez a leírás már érvényes.');return;}
      payload={action:'update-description',description,expectedValue:snapshot.value};summary='Saját nyilvános Twitch-profil leírása: '+(snapshot.value||'(üres)')+' → '+(description||'(üres)');
    }
    return mutateNative('account-update','POST',payload,summary,data=>data?.ok===true,snapshot,accountWriteScopes[key],key+'-write-state',accountAvailable);
  }
  function bindAccountCatalog(){for(const key of Object.keys(catalogQueries))$(key+'-query').addEventListener('input',()=>resetCatalogQuery(key));for(const key of Object.keys(accountSnapshots)){$(key+'-write-panel').hidden=!accountWriteEnabled;$(key+'-write-submit').addEventListener('click',()=>writeOwnAccount(key));}resetAccountWrite();}
  const shoutoutInitial='Előbb kérj friss célpontot.';
  const shoutoutLogin=()=>{const v=$('shoutout-login').value.trim().toLowerCase();return /^[a-z0-9_]{1,25}$/u.test(v)?v:null;};
  const shoutoutAvailable=snapshot=>shoutoutEnabled&&!!snapshot&&!!verifiedRecord&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(shoutoutScope)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs&&snapshot.target.login===shoutoutLogin();
  function resetShoutout(clearLogin=true){shoutoutSnapshot=null;if(clearLogin)$('shoutout-login').value='';$('shoutout-target').replaceChildren();setState('shoutout-state',shoutoutInitial);}
  function syncShoutoutControls(){const available=!busy&&shoutoutEnabled;for(const id of ['shoutout-lookup-fields','shoutout-lookup'])$(id).disabled=!available;$('shoutout-submit').disabled=busy||!shoutoutAvailable(shoutoutSnapshot);}
  async function lookupShoutout(){
    if(busy||!shoutoutEnabled)return;
    const login=shoutoutLogin();resetShoutout(false);
    if(!login){setState('shoutout-state','Pontos Twitch-felhasználónév szükséges (1–25 betű, szám vagy aláhúzás).','error');syncControls();return;}
    const observedEpoch=begin();setState('shoutout-state','Saját kapcsolat ellenőrzése…');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,before)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('shoutout-state','A kapcsolat megváltozott. Ellenőrizd újra.','error');return;}
      if(!connected(before)){clear();renderConnection(before);prepareConsent(before);setState('shoutout-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      renderConnection(before);acceptVerified(before);prepareConsent(before);
      if(!before.scopes.includes(shoutoutScope)){setState('shoutout-state','Hiányzó Twitch-engedély: '+shoutoutScope,'warning');return;}
      let data,problem=null;try{data=await readPath('/api/integrations/twitch/shoutout?kind=target&query='+encodeURIComponent(login));}catch(e){problem=e instanceof Error?e.message:'A célpont nem igazolható.';}
      if(observedEpoch!==epoch)return;const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('shoutout-state','A korábbi célpont nem jeleníthető meg.','error');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);
      if(problem){setState('shoutout-state',problem,'error');return;}
      if(data===null){setState('shoutout-state','Nincs ilyen másik Twitch-fiók; a saját fiók nem választható.','warning');return;}
      if(!data||Object.keys(data).length!==3||typeof data.id!=='string'||!/^\d{1,32}$/u.test(data.id)||data.id===after.connection.account.id||data.login!==login||!boundedText(data.name,100)||shoutoutLogin()!==login){setState('shoutout-state','A célpont nem igazolható.','error');return;}
      const target={id:data.id,login:data.login,name:data.name};shoutoutSnapshot={record:verifiedRecord,at:Date.now(),target};
      card($('shoutout-target'),target.name,['@'+target.login,'Twitch ID: '+target.id]);setState('shoutout-state','Ellenőrzött célpont. Öt perc után új lekérés szükséges; a küldés előtt külön megerősítés kell.','ready');
    }catch{if(observedEpoch!==epoch)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('shoutout-state','A célpont nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');}
    finally{finish(observedEpoch);}
  }
  function sendShoutout(){
    if(busy||!shoutoutEnabled)return;
    if(!shoutoutAvailable(shoutoutSnapshot)){setState('shoutout-state','Új, ellenőrzött célpont kell.','error');syncControls();return;}
    const snapshot=shoutoutSnapshot,target=snapshot.target;
    return mutateNative('shoutout','POST',{action:'shoutout',targetLogin:target.login,targetBroadcasterId:target.id},'Nyilvános Shoutout küldése: '+target.name+' (@'+target.login+') · Twitch ID: '+target.id,data=>data?.ok===true,snapshot,shoutoutScope,'shoutout-state',shoutoutAvailable);
  }
  function bindShoutout(){
    $('shoutout-panel').hidden=!shoutoutEnabled;resetShoutout();
    if(!shoutoutEnabled)return;
    $('shoutout-lookup-form').addEventListener('submit',e=>{e.preventDefault();return lookupShoutout();});
    $('shoutout-submit').addEventListener('click',sendShoutout);
    const changed=()=>{resetShoutout(false);syncControls();};
    $('shoutout-login').addEventListener('input',changed);$('shoutout-login').addEventListener('change',changed);
  }
  const suspiciousInitial='Előbb kérj friss célpontot.';
  const suspiciousLabels={ACTIVE_MONITORING:'Megfigyelés',RESTRICTED:'Korlátozás',NO_TREATMENT:'Gyanús státusz eltávolítása'};
  const suspiciousLogin=()=>{const v=$('suspicious-login').value.trim().toLowerCase();return /^[a-z0-9_]{1,25}$/u.test(v)?v:null;};
  const suspiciousAvailable=snapshot=>suspiciousEnabled&&!!snapshot&&!!verifiedRecord&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(suspiciousScope)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs&&snapshot.target.login===suspiciousLogin();
  function resetSuspicious(clearLogin=true){suspiciousRevision++;suspiciousSnapshot=null;if(clearLogin)$('suspicious-login').value='';$('suspicious-choice').value='';$('suspicious-target').replaceChildren();setState('suspicious-state',suspiciousInitial);}
  function syncSuspiciousControls(){const lookup=!busy&&suspiciousEnabled,write=!busy&&suspiciousAvailable(suspiciousSnapshot);for(const id of ['suspicious-lookup-fields','suspicious-lookup'])$(id).disabled=!lookup;$('suspicious-write-fields').disabled=!write;$('suspicious-submit').disabled=!write||!Object.hasOwn(suspiciousLabels,$('suspicious-choice').value);}
  async function lookupSuspicious(){
    if(busy||!suspiciousEnabled)return;
    const login=suspiciousLogin();resetSuspicious(false);
    if(!login){setState('suspicious-state','Pontos Twitch-felhasználónév szükséges (1–25 betű, szám vagy aláhúzás).','error');syncControls();return;}
    const observedEpoch=begin(),revision=suspiciousRevision;setState('suspicious-state','Saját kapcsolat ellenőrzése…');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch||revision!==suspiciousRevision)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,before)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('suspicious-state','A kapcsolat megváltozott. Ellenőrizd újra.','error');return;}
      if(!connected(before)){clear();renderConnection(before);prepareConsent(before);setState('suspicious-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      renderConnection(before);acceptVerified(before);prepareConsent(before);
      if(!before.scopes.includes(suspiciousScope)){setState('suspicious-state','Hiányzó Twitch-engedély: '+suspiciousScope,'warning');return;}
      let data,problem=null;try{data=await readPath('/api/integrations/twitch/suspicious-status?kind=target&query='+encodeURIComponent(login));}catch(e){problem=e instanceof Error?e.message:'A célpont nem igazolható.';}
      if(observedEpoch!==epoch||revision!==suspiciousRevision)return;const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch||revision!==suspiciousRevision)return;
      if(!sameAccount(before,after)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('suspicious-state','A korábbi célpont nem jeleníthető meg.','error');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);
      if(problem){setState('suspicious-state',problem,'error');return;}
      if(data===null){setState('suspicious-state','Nincs ilyen másik Twitch-fiók; a saját fiók nem választható.','warning');return;}
      if(!data||Object.keys(data).length!==3||!positiveUserId(data.id)||data.id===after.connection.account.id||data.login!==login||!boundedText(data.name,100)||suspiciousLogin()!==login){setState('suspicious-state','A célpont nem igazolható.','error');return;}
      const target={id:data.id,login:data.login,name:data.name};suspiciousSnapshot={record:verifiedRecord,at:Date.now(),target};
      card($('suspicious-target'),target.name,['@'+target.login,'Twitch ID: '+target.id]);setState('suspicious-state','Fiókazonosság ellenőrizve. Ez nem igazol gyanús státuszt, chatjelenlétet vagy kezelhetőséget. Öt perc után új lekérés kell.','ready');
    }catch{if(observedEpoch!==epoch||revision!==suspiciousRevision)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('suspicious-state','A célpont nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');}
    finally{finish(observedEpoch);}
  }
  function writeSuspicious(){
    if(busy||!suspiciousEnabled)return;
    const mode=$('suspicious-choice').value;
    if(!suspiciousAvailable(suspiciousSnapshot)||!Object.hasOwn(suspiciousLabels,mode)){setState('suspicious-state','Friss célpont és külön kiválasztott művelet szükséges.','error');syncControls();return;}
    const snapshot=suspiciousSnapshot,target=snapshot.target;
    return mutateNative('suspicious-status','POST',{action:'suspicious-status',targetLogin:target.login,targetUserId:target.id,status:mode},'Kézi Twitch moderáció: '+suspiciousLabels[mode]+' · '+target.name+' (@'+target.login+') · Twitch ID: '+target.id,data=>!!data&&Object.keys(data).length===1&&data.status===mode,snapshot,suspiciousScope,'suspicious-state',suspiciousAvailable);
  }
  function bindSuspicious(){
    $('suspicious-panel').hidden=!suspiciousEnabled;resetSuspicious();
    if(!suspiciousEnabled)return;
    $('suspicious-lookup-form').addEventListener('submit',e=>{e.preventDefault();return lookupSuspicious();});
    $('suspicious-submit').addEventListener('click',writeSuspicious);
    const changed=()=>{resetSuspicious(false);syncControls();};
    $('suspicious-login').addEventListener('input',changed);$('suspicious-login').addEventListener('change',changed);
    $('suspicious-choice').addEventListener('change',syncControls);
  }
  const raidInitial='Előbb kérj friss célpontot.',raidCancelInitial='Előbb ellenőrizd a saját Twitch-csatornát.',raidCancelPhrase='RAID TÖRLÉSE';
  const raidLogin=()=>{const v=$('raid-login').value.trim().toLowerCase();return /^[a-z0-9_]{1,25}$/u.test(v)?v:null;};
  const raidFresh=snapshot=>raidEnabled&&!!snapshot&&!!verifiedRecord&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(raidScope)&&Date.now()-snapshot.at>=0&&Date.now()-snapshot.at<=snapshotAgeMs;
  const raidAvailable=snapshot=>raidFresh(snapshot)&&snapshot.target?.login===raidLogin();
  const raidCancelAvailable=snapshot=>raidFresh(snapshot)&&$('raid-cancel-confirmation').value===raidCancelPhrase;
  function resetRaidTarget(clearLogin=true){raidSnapshot=null;if(clearLogin)$('raid-login').value='';$('raid-target').replaceChildren();setState('raid-state',raidInitial);}
  function resetRaidCancel(){raidCancelSnapshot=null;$('raid-cancel-confirmation').value='';$('raid-cancel-account').textContent='';setState('raid-cancel-state',raidCancelInitial);}
  function resetRaid(){resetRaidTarget();resetRaidCancel();}
  function syncRaidControls(){
    const available=!busy&&raidEnabled;for(const id of ['raid-lookup-fields','raid-lookup','raid-verify'])$(id).disabled=!available;
    $('raid-start').disabled=busy||!raidAvailable(raidSnapshot);
    $('raid-cancel-fields').disabled=busy||!raidFresh(raidCancelSnapshot);
    $('raid-cancel').disabled=busy||!raidCancelAvailable(raidCancelSnapshot);
  }
  async function lookupRaid(){
    if(busy||!raidEnabled)return;
    const login=raidLogin();resetRaidTarget(false);
    if(!login){setState('raid-state','Pontos Twitch-felhasználónév szükséges (1–25 betű, szám vagy aláhúzás).','error');syncControls();return;}
    const observedEpoch=begin();setState('raid-state','Saját kapcsolat ellenőrzése…');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,before)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('raid-state','A kapcsolat megváltozott. Ellenőrizd újra.','error');return;}
      if(!connected(before)){clear();renderConnection(before);prepareConsent(before);setState('raid-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      renderConnection(before);acceptVerified(before);prepareConsent(before);
      if(!before.scopes.includes(raidScope)){setState('raid-state','Hiányzó Twitch-engedély: '+raidScope,'warning');return;}
      let data,problem=null;try{data=await readPath('/api/integrations/twitch/raid?kind=target&query='+encodeURIComponent(login));}catch(e){problem=e instanceof Error?e.message:'A célpont nem igazolható.';}
      if(observedEpoch!==epoch)return;const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('raid-state','A korábbi célpont nem jeleníthető meg.','error');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);
      if(problem){setState('raid-state',problem,'error');return;}
      if(data===null){setState('raid-state','Nincs ilyen másik Twitch-fiók; a saját fiók nem választható.','warning');return;}
      if(!data||Object.keys(data).length!==3||typeof data.id!=='string'||!/^\d{1,32}$/u.test(data.id)||data.id===after.connection.account.id||data.login!==login||!boundedText(data.name,100)||raidLogin()!==login){setState('raid-state','A célpont nem igazolható.','error');return;}
      const target={id:data.id,login:data.login,name:data.name};raidSnapshot={record:verifiedRecord,at:Date.now(),target};
      card($('raid-target'),target.name,['@'+target.login,'Twitch ID: '+target.id]);setState('raid-state','Ellenőrzött célpont; ez még nem igazolja a raid indíthatóságát. Öt perc után új lekérés kell.','ready');
    }catch{if(observedEpoch!==epoch)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('raid-state','A célpont nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');}
    finally{finish(observedEpoch);}
  }
  async function verifyRaidCancel(){
    if(busy||!raidEnabled)return;
    const observedEpoch=begin();resetRaidCancel();setState('raid-cancel-state','Saját kapcsolat ellenőrzése…');
    try{
      const current=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,current)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('raid-cancel-state','A kapcsolat megváltozott. Ellenőrizd újra.','error');return;}
      if(!connected(current)){clear();renderConnection(current);prepareConsent(current);setState('raid-cancel-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      renderConnection(current);acceptVerified(current);prepareConsent(current);
      if(!current.scopes.includes(raidScope)){setState('raid-cancel-state','Hiányzó Twitch-engedély: '+raidScope,'warning');return;}
      raidCancelSnapshot={record:verifiedRecord,at:Date.now()};$('raid-cancel-account').textContent='Saját csatorna: '+text(current.connection.account.name,120)+' · Twitch ID: '+current.connection.account.id;
      setState('raid-cancel-state','Saját kapcsolat ellenőrizve. A függő raid létezése nem igazolt; a Twitch felületén ellenőrizheted.','ready');
    }catch{if(observedEpoch!==epoch)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('raid-cancel-state','A kapcsolat nem igazolható.','error');}
    finally{finish(observedEpoch);}
  }
  function startRaid(){
    if(busy||!raidEnabled)return;
    if(!raidAvailable(raidSnapshot)){setState('raid-state','Új, ellenőrzött célpont kell.','error');syncControls();return;}
    const snapshot=raidSnapshot,target=snapshot.target;
    return mutateNative('raid','POST',{action:'start-raid',targetLogin:target.login,targetBroadcasterId:target.id},'Nézőket érintő RAID indításának kérése: '+target.name+' (@'+target.login+') · Twitch ID: '+target.id+'\nA raid a Twitch felületén vagy 90 másodperc múlva indulhat el.',data=>data?.ok===true&&data.status==='pending'&&pinnedTimestamp(data.createdAt)&&outcome('A Twitch elfogadta a raidkérést: '+date(data.createdAt)+'. A raid megtörténte nem igazolt; ellenőrizd a Twitch felületét.','warning'),snapshot,raidScope,'raid-state',raidAvailable);
  }
  function cancelRaid(){
    if(busy||!raidEnabled)return;
    if(!raidCancelAvailable(raidCancelSnapshot)){setState('raid-cancel-state','Friss saját kapcsolat és a pontos RAID TÖRLÉSE megerősítés kell.','error');syncControls();return;}
    return mutateNative('raid','POST',{action:'cancel-raid',confirmation:raidCancelPhrase},'A saját csatornádon éppen függő BÁRMELY raid leállítása. Nem egy korábbi célpont leállítása.',data=>data?.ok===true&&data.status==='canceled'&&outcome('A Twitch visszaigazolta a függő raid leállítását.'),raidCancelSnapshot,raidScope,'raid-cancel-state',raidCancelAvailable);
  }
  const chatDeleteScope=chatWriteScopes.pin,chatClearPhrase='CHAT TÖRLÉSE';
  const chatDeleteId=()=>{const value=$('chat-delete-message-id').value;return /^[A-Za-z0-9_-]{1,128}$/u.test(value)?value:null;};
  const chatDeleteFresh=snapshot=>chatDeleteEnabled&&nativeAvailable(snapshot,chatDeleteScope);
  function resetChatDelete(){chatDeleteSnapshot=null;$('chat-delete-message-id').value='';$('chat-clear-confirmation').value='';$('chat-delete-account').textContent='';setState('chat-delete-state','Előbb ellenőrizd a saját Twitch-csatornát.');}
  function syncChatDeleteControls(){const available=!busy&&chatDeleteFresh(chatDeleteSnapshot);$('chat-delete-verify').disabled=busy||!chatDeleteEnabled;for(const id of ['chat-delete-fields','chat-clear-fields'])$(id).disabled=!available;$('chat-delete-submit').disabled=!available||!chatDeleteId();$('chat-clear-submit').disabled=!available||$('chat-clear-confirmation').value!==chatClearPhrase;}
  async function verifyChatDelete(){
    if(busy||!chatDeleteEnabled)return;
    const observedEpoch=begin();resetChatDelete();setState('chat-delete-state','Saját kapcsolat ellenőrzése…');
    try{
      const current=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,current)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('chat-delete-state','A kapcsolat megváltozott. Ellenőrizd újra.','error');return;}
      if(!connected(current)){clear();renderConnection(current);prepareConsent(current);setState('chat-delete-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      renderConnection(current);acceptVerified(current);prepareConsent(current);
      if(!current.scopes.includes(chatDeleteScope)){setState('chat-delete-state','Hiányzó Twitch-engedély: '+chatDeleteScope,'warning');return;}
      chatDeleteSnapshot={record:verifiedRecord,at:Date.now()};$('chat-delete-account').textContent='Saját csatorna: '+text(current.connection.account.name,120)+' · Twitch ID: '+current.connection.account.id;
      setState('chat-delete-state','Saját kapcsolat ellenőrizve. Az üzenet vagy a teljes chat tartalma itt nem igazolható.','ready');
    }catch{if(observedEpoch!==epoch)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('chat-delete-state','A kapcsolat nem igazolható.','error');}
    finally{finish(observedEpoch);}
  }
  function submitChatDelete(clearAll){
    if(busy||!chatDeleteFresh(chatDeleteSnapshot))return;
    const messageId=chatDeleteId();if(clearAll?$('chat-clear-confirmation').value!==chatClearPhrase:!messageId)return;
    const payload=clearAll?{action:'clear-chat',confirmation:chatClearPhrase}:{action:'delete-message',messageId};
    const summary=clearAll?'A saját csatornád TELJES chatjének törlése, minden üzenet. Ez nem vonható vissza.':'Egyetlen chatüzenet törlése. Pontos üzenetazonosító: '+messageId+'. Ez nem vonható vissza.';
    return mutateNative('chat-delete','POST',payload,summary,data=>data?.ok===true,chatDeleteSnapshot,chatDeleteScope,'chat-delete-state',chatDeleteFresh);
  }
  function bindChatDelete(){
    $('chat-delete-panel').hidden=!chatDeleteEnabled;resetChatDelete();if(!chatDeleteEnabled)return;
    $('chat-delete-verify').addEventListener('click',verifyChatDelete);$('chat-delete-submit').addEventListener('click',()=>submitChatDelete(false));$('chat-clear-submit').addEventListener('click',()=>submitChatDelete(true));
    for(const id of ['chat-delete-message-id','chat-clear-confirmation'])for(const event of ['input','change'])$(id).addEventListener(event,syncChatDeleteControls);
  }
  function bindRaid(){
    $('raid-panel').hidden=!raidEnabled;resetRaid();if(!raidEnabled)return;
    $('raid-lookup-form').addEventListener('submit',e=>{e.preventDefault();return lookupRaid();});$('raid-start').addEventListener('click',startRaid);
    $('raid-verify').addEventListener('click',verifyRaidCancel);$('raid-cancel').addEventListener('click',cancelRaid);
    const changed=()=>{resetRaidTarget(false);syncControls();};$('raid-login').addEventListener('input',changed);$('raid-login').addEventListener('change',changed);
    $('raid-cancel-confirmation').addEventListener('input',syncControls);$('raid-cancel-confirmation').addEventListener('change',syncControls);
  }
  const pinnedInitial='Előbb kérj friss kitűzött üzenetet és kezelési engedélyt.';
  const pinnedTimestamp=value=>typeof value==='string'&&value.length<=64&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value)&&Number.isFinite(Date.parse(value));
  function resetPinned(){pinnedSnapshot=null;$('pinned-duration').value='60';setState('pinned-write-state',pinnedInitial);}
  function syncPinnedControls(){const available=!busy&&pinnedWriteEnabled&&nativeAvailable(pinnedSnapshot,chatWriteScopes.pin);$('pinned-write-fields').disabled=!available;for(const id of ['pinned-update','pinned-unpin','pinned-delete'])$(id).disabled=!available;}
  function preparePinned(data){
    if(!pinnedWriteEnabled)return;
    if(!verifiedRecord?.scopes.includes(chatWriteScopes.pin)){setState('pinned-write-state','Hiányzó Twitch-engedély: '+chatWriteScopes.pin);return;}
    if(typeof data.messageId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/u.test(data.messageId)||!pinnedTimestamp(data.startsAt)||!(data.endsAt===null||pinnedTimestamp(data.endsAt))){setState('pinned-write-state','A módosításhoz szükséges kitűzés nem igazolható.','error');return;}
    pinnedSnapshot={at:Date.now(),record:verifiedRecord,messageId:data.messageId,startsAt:data.startsAt,endsAt:data.endsAt,senderName:data.senderName};
    setState('pinned-write-state','Friss kitűzött üzenet. Öt perc után új lekérés szükséges.','ready');
  }
  function pinnedWrite(action){
    if(!pinnedWriteEnabled||busy)return;
    if(!nativeAvailable(pinnedSnapshot,chatWriteScopes.pin)){setState('pinned-write-state','A szükséges friss adat vagy Twitch-engedély hiányzik. Kérj új lekérést.','error');syncControls();return;}
    if(!['update-pin','unpin','delete-message'].includes(action))return;
    const pin=pinnedSnapshot,payload={action,messageId:pin.messageId,expectedPinnedStartsAt:pin.startsAt,expectedPinnedEndsAt:pin.endsAt};let summary;
    if(action==='update-pin'){const duration=integer($('pinned-duration').value,30,1800);if(duration===null){setState('pinned-write-state','30–1800 közötti egész másodperc szükséges.','error');return;}payload.durationSeconds=duration;summary='Kitűzés idejének módosítása: '+duration+' másodperc';}
    else summary=action==='unpin'?'Kitűzés megszüntetése':'FIGYELEM: az üzenet törlése a chatből, nem csak a kitűzés megszüntetése';
    return mutateNative('pinned-chat-actions','POST',payload,summary+'\nÜzenet küldője: '+text(pin.senderName,128)+' · ID: '+pin.messageId+'\nKitűzve: '+pin.startsAt,data=>data?.ok===true,pin,chatWriteScopes.pin,'pinned-write-state');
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
  // Engagement and rewards share the independently fenced mutation transport.
  const uuid=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id);
  const pointsId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,64}$/u.test(id);
  const boundedText=(value,max,empty=false)=>typeof value==='string'&&(empty||value.trim().length>0)&&[...value].length<=max&&!/[\u0000-\u001f\u007f]/u.test(value);
  const clean=(value,max)=>boundedText(value,max)?value.normalize('NFC').trim():null;
  const atIndex=(items,id)=>Array.isArray(items)&&/^\d{1,2}$/u.test($(id).value)?items[Number($(id).value)]??null:null;
  const selectedPoll=()=>atIndex(pollsSnapshot?.items,'poll-select'),selectedPrediction=()=>atIndex(predictionsSnapshot?.items,'prediction-select'),selectedWinner=()=>atIndex(selectedPrediction()?.outcomes,'prediction-winner'),selectedReward=()=>{const r=atIndex(pointsSnapshot?.items,'reward-select');return r?.manageable===true?r:null;};
  const engagementInitial={'polls':'Előbb kérj friss szavazáslistát és megfelelő Twitch-engedélyt.','predictions':'Előbb kérj friss tipplistát és megfelelő Twitch-engedélyt.','channel-points':'Előbb kérj friss jutalomlistát és megfelelő Twitch-engedélyt.'};
  const rewardNumbers={cost:['reward-cost',1,1_000_000_000],maxPerStream:['reward-stream-max',0,Number.MAX_SAFE_INTEGER],maxPerUserPerStream:['reward-user-max',0,Number.MAX_SAFE_INTEGER],globalCooldownSeconds:['reward-cooldown',0,86400]};
  const rewardFlags={enabled:'reward-enabled',userInputRequired:'reward-input',paused:'reward-paused',skipRequestQueue:'reward-skip',maxPerStreamEnabled:'reward-stream-limit',maxPerUserPerStreamEnabled:'reward-user-limit',globalCooldownEnabled:'reward-cooldown-limit'};
  const rewardDefaults={title:'',cost:100,prompt:'',backgroundColor:'#9147FF',enabled:true,userInputRequired:false,paused:false,skipRequestQueue:false,maxPerStreamEnabled:false,maxPerStream:0,maxPerUserPerStreamEnabled:false,maxPerUserPerStream:0,globalCooldownEnabled:false,globalCooldownSeconds:0};
  let redemptionChecks=[];
  function replaceOptions(id,placeholder,items,describe,filter=()=>true){const el=$(id),first=node('option',placeholder);first.value='';el.replaceChildren(first);el.value='';for(const [i,item] of items.entries()){if(!filter(item))continue;const option=node('option',describe(item));option.value=String(i);el.append(option);}}
  function selectedRedemptions(){if(!redemptionSnapshot)return[];return redemptionSnapshot.items.filter((_,i)=>redemptionChecks[i]?.checked===true);}
  function syncInteractionControls(){
    const pollOk=!busy&&nativeAvailable(pollsSnapshot,pollScope),poll=selectedPoll(),pointsOn=$('poll-points-enabled').checked===true;
    for(const id of ['poll-create-fields','poll-create-submit','poll-end-fields','poll-select'])$(id).disabled=!pollOk;$('poll-points-label').hidden=!pointsOn;$('poll-points').disabled=!pollOk||!pointsOn;
    $('poll-terminate').disabled=!pollOk||poll?.status!=='ACTIVE';$('poll-archive').disabled=!pollOk||!['ACTIVE','COMPLETED','TERMINATED'].includes(poll?.status);
    const predOk=!busy&&nativeAvailable(predictionsSnapshot,predictionScope),pred=selectedPrediction();for(const id of ['prediction-create-fields','prediction-create-submit','prediction-end-fields','prediction-select'])$(id).disabled=!predOk;
    $('prediction-lock').disabled=!predOk||pred?.status!=='ACTIVE';$('prediction-cancel').disabled=!predOk||!['ACTIVE','LOCKED'].includes(pred?.status);$('prediction-winner').disabled=!predOk||pred?.status!=='LOCKED';$('prediction-resolve').disabled=!predOk||pred?.status!=='LOCKED'||!selectedWinner();
    const pointsOk=!busy&&nativeAvailable(pointsSnapshot,pointsScope),reward=selectedReward();for(const id of ['reward-fields','reward-select','reward-save'])$(id).disabled=!pointsOk;$('reward-paused').disabled=!pointsOk||!reward;$('reward-delete').disabled=!pointsOk||!reward;
    const redRead=pointsOk&&!!reward,redWrite=redRead&&nativeAvailable(redemptionSnapshot,pointsScope)&&redemptionSnapshot.rewardId===reward.id&&selectedRedemptions().length>0;
    $('redemption-fields').disabled=!redRead;$('redemption-refresh').disabled=!redRead;$('redemption-fulfill').disabled=!redWrite;$('redemption-cancel').disabled=!redWrite;for(const check of redemptionChecks)check.disabled=!redRead||!nativeAvailable(redemptionSnapshot,pointsScope);
  }
  function resetRedemptions(){redemptionSnapshot=null;redemptionChecks=[];$('redemption-items').replaceChildren();setState('redemption-state','Válassz kezelhető jutalmat, majd kérj lekérést.');}
  function setRewardForm(settings){$('reward-title').value=settings.title;$('reward-prompt').value=settings.prompt;$('reward-color').value=settings.backgroundColor.toLowerCase();for(const [key,[id]] of Object.entries(rewardNumbers))$(id).value=String(settings[key]);for(const [key,id] of Object.entries(rewardFlags))$(id).checked=settings[key];}
  function resetInteraction(key){if(key==='polls'){pollsSnapshot=null;replaceOptions('poll-select','Válassz szavazást',[],()=>null);$('poll-title').value='';$('poll-duration').value='60';$('poll-choices').value='';$('poll-points-enabled').checked=false;$('poll-points').value='100';}
    else if(key==='predictions'){predictionsSnapshot=null;replaceOptions('prediction-select','Válassz tippet',[],()=>null);replaceOptions('prediction-winner','Válassz nyertest',[],()=>null);$('prediction-title').value='';$('prediction-window').value='60';$('prediction-outcomes').value='';}
    else{pointsSnapshot=null;replaceOptions('reward-select','Új jutalom',[],()=>null);setRewardForm(rewardDefaults);resetRedemptions();}setState(key+'-write-state',engagementInitial[key]);}
  function validPoll(item){return !!item&&uuid(item.id)&&boundedText(item.title,60)&&['ACTIVE','COMPLETED','TERMINATED','ARCHIVED','MODERATED','INVALID'].includes(item.status);}
  function validPrediction(item){return !!item&&uuid(item.id)&&boundedText(item.title,45)&&['ACTIVE','LOCKED','RESOLVED','CANCELED'].includes(item.status)&&Array.isArray(item.outcomes)&&item.outcomes.length>=2&&item.outcomes.length<=10&&item.outcomes.every(o=>uuid(o?.id)&&boundedText(o.title,25))&&new Set(item.outcomes.map(o=>o.id)).size===item.outcomes.length;}
  function validRewardSettings(s){return !!s&&boundedText(s.title,45)&&boundedText(s.prompt,2000,true)&&typeof s.backgroundColor==='string'&&/^#[0-9a-f]{6}$/iu.test(s.backgroundColor)&&Object.entries(rewardNumbers).every(([key,[,min,max]])=>Number.isSafeInteger(s[key])&&s[key]>=min&&s[key]<=max)&&Object.keys(rewardFlags).every(key=>typeof s[key]==='boolean')&&(!s.userInputRequired||!!s.prompt.trim())&&(!s.maxPerStreamEnabled||s.maxPerStream>=1)&&(!s.maxPerUserPerStreamEnabled||s.maxPerUserPerStream>=1)&&(!s.globalCooldownEnabled||s.globalCooldownSeconds>=1);}
  function validReward(item){return validRewardSettings(item)&&pointsId(item.id)&&typeof item.manageable==='boolean';}
  function prepareInteraction(key,data){const required=key==='polls'?pollScope:key==='predictions'?predictionScope:pointsScope;if(!stageFor(required))return;resetInteraction(key);
    if(!verifiedRecord?.scopes.includes(required)){setState(key+'-write-state','Hiányzó Twitch-engedély: '+required);return;}
    const items=key==='channel-points'?data?.rewards:data?.items,valid=key==='polls'?validPoll:key==='predictions'?validPrediction:validReward;if(!Array.isArray(items)||items.length>(key==='channel-points'?50:10)||!items.every(valid)||new Set(items.map(item=>item.id)).size!==items.length){setState(key+'-write-state','A kezelhető adatok nem igazolhatók.','error');return;}
    const snapshot={record:verifiedRecord,at:Date.now(),items:items.map(item=>key==='predictions'?{...item,outcomes:item.outcomes.map(o=>({...o}))}:{...item})};
    if(key==='polls'){pollsSnapshot=snapshot;replaceOptions('poll-select','Válassz szavazást',items,item=>item.title+' · '+pollStatus[item.status],item=>['ACTIVE','COMPLETED','TERMINATED'].includes(item.status));}
    else if(key==='predictions'){predictionsSnapshot=snapshot;replaceOptions('prediction-select','Válassz tippet',items,item=>item.title+' · '+pollStatus[item.status],item=>['ACTIVE','LOCKED'].includes(item.status));}
    else{pointsSnapshot=snapshot;replaceOptions('reward-select','Új jutalom',items,item=>item.title+' · '+count(item.cost)+' pont',item=>item.manageable===true);}
    setState(key+'-write-state','Friss lista. Minden módosításhoz külön jóváhagyás szükséges; öt perc után kérj új lekérést.','ready');}
  const interactionError=(key,msg)=>setState(key+'-write-state',msg,'error');
  function cleanChoices(raw,max){const choices=raw.split(/\r?\n/u).map(s=>s.trim()).filter(Boolean).map(s=>clean(s,25));if(choices.length<2||choices.length>max||choices.some(s=>!s)||new Set(choices.map(s=>s.toLocaleLowerCase('en-US'))).size!==choices.length)return null;return choices.map(title=>({title}));}
  const engagementWrite=(key,body,summary,validate)=>mutateNative(key,'POST',body,summary,validate,key==='polls'?pollsSnapshot:key==='predictions'?predictionsSnapshot:pointsSnapshot,key==='polls'?pollScope:key==='predictions'?predictionScope:pointsScope,key+'-write-state');
  function pollCreate(){const title=clean($('poll-title').value,60),choices=cleanChoices($('poll-choices').value,5),duration=integer($('poll-duration').value,15,1800),channelPointsVotingEnabled=$('poll-points-enabled').checked===true,channelPointsPerVote=channelPointsVotingEnabled?integer($('poll-points').value,1,1_000_000):0;
    if(!title||!choices||duration===null||channelPointsPerVote===null){interactionError('polls','Adj meg érvényes kérdést, 2–5 különböző választ, időtartamot és szükség esetén pontértéket.');return;}
    return engagementWrite('polls',{action:'create',title,choices,duration,channelPointsVotingEnabled,channelPointsPerVote},'Új Twitch-szavazás: '+title+'\n'+choices.map(c=>c.title).join(' · ')+'\n'+duration+' másodperc · '+(channelPointsVotingEnabled?channelPointsPerVote+' pont / extra szavazat':'nincs extra csatornapontos szavazás'),d=>validPoll(d?.poll)&&d.poll.status==='ACTIVE');}
  function pollEnd(status){const p=selectedPoll();if(!p||(status==='TERMINATED'?p.status!=='ACTIVE':status!=='ARCHIVED'||!['ACTIVE','COMPLETED','TERMINATED'].includes(p.status))){interactionError('polls','Válassz a művelethez megfelelő friss szavazást.');return;}
    return engagementWrite('polls',{action:'end',id:p.id,status},(status==='TERMINATED'?'Szavazás befejezése: ':'Szavazás archiválása: ')+p.title,d=>validPoll(d?.poll)&&d.poll.id===p.id&&d.poll.status===status);}
  function predictionCreate(){const title=clean($('prediction-title').value,45),outcomes=cleanChoices($('prediction-outcomes').value,10),window=integer($('prediction-window').value,1,1800);if(!title||!outcomes||window===null){interactionError('predictions','Adj meg kérdést, 2–10 különböző kimenetelt és érvényes időtartamot.');return;}
    return engagementWrite('predictions',{action:'create',title,outcomes,window},'Új Twitch-tipp: '+title+'\n'+outcomes.map(o=>o.title).join(' · ')+'\n'+window+' másodperc',d=>validPrediction(d?.prediction)&&d.prediction.status==='ACTIVE');}
  function predictionEnd(status){const p=selectedPrediction(),winner=selectedWinner();if(!p||(status==='LOCKED'?p.status!=='ACTIVE':status==='CANCELED'?!['ACTIVE','LOCKED'].includes(p.status):status!=='RESOLVED'||p.status!=='LOCKED'||!winner)){interactionError('predictions','Válassz megfelelő friss tippet és kiértékeléshez nyertes kimenetelt.');return;}
    return engagementWrite('predictions',{action:'end',id:p.id,status,...(status==='RESOLVED'?{winningOutcomeId:winner.id}:{})},p.title+'\n'+(status==='LOCKED'?'Tipp zárolása':status==='CANCELED'?'Tipp törlése, pontok visszaadása':'Nyertes: '+winner.title+' — pontok kiértékelése; ellenőrizd a nyertes kimenetelt'),d=>validPrediction(d?.prediction)&&d.prediction.id===p.id&&d.prediction.status===status&&(status!=='RESOLVED'||d.prediction.winningOutcomeId===winner.id));}
  function rewardFormSettings(){const settings={title:clean($('reward-title').value,45),prompt:$('reward-prompt').value.normalize('NFC'),backgroundColor:$('reward-color').value.toUpperCase()};for(const [key,[id,min,max]] of Object.entries(rewardNumbers))settings[key]=integer($(id).value,min,max);for(const [key,id] of Object.entries(rewardFlags))settings[key]=$(id).checked===true;return validRewardSettings(settings)?settings:null;}
  function onRewardSelect(){setRewardForm(selectedReward()??rewardDefaults);resetRedemptions();syncControls();}
  function rewardSave(){const reward=selectedReward(),settings=rewardFormSettings();if(!settings||($('reward-select').value!==''&&!reward)||(!reward&&settings.paused)){interactionError('channel-points','Adj meg érvényes jutalombeállításokat; csak alkalmazásunk által kezelhető jutalom választható.');return;}
    const summary=(reward?'Meglévő jutalom összes beállításának mentése: '+reward.title+' → ':'Új jutalom: ')+settings.title+' · '+count(settings.cost)+' pont\n'+(settings.enabled?'Engedélyezett':'Letiltott')+' · '+(settings.paused?'Szüneteltetve':'Nincs szüneteltetve')+' · '+(settings.skipRequestQueue?'Kérelemsor átugrása':'Kérelemsor használata');
    return engagementWrite('channel-points',{action:reward?'update':'create',...(reward?{rewardId:reward.id}:{}),settings},summary,d=>validReward(d?.reward)&&d.reward.manageable===true&&(!reward||d.reward.id===reward.id));}
  function rewardDelete(){const reward=selectedReward();if(!reward){interactionError('channel-points','Válassz friss, kezelhető jutalmat.');return;}
    return engagementWrite('channel-points',{action:'delete',rewardId:reward.id,confirm:true},'A jutalom végleges törlése: '+reward.title+' · '+count(reward.cost)+' pont. A kapcsolódó beváltásokat is érintheti.',d=>d?.deleted===true);}
  function validRedemption(r,rewardId,status){return !!r&&pointsId(r.id)&&r.rewardId===rewardId&&r.status===status&&boundedText(r.userName,100)&&boundedText(r.userLogin,100)&&boundedText(r.userInput,2000,true)&&typeof r.redeemedAt==='string'&&Number.isFinite(Date.parse(r.redeemedAt))&&boundedText(r.rewardTitle,45)&&Number.isSafeInteger(r.rewardCost)&&r.rewardCost>=1&&r.rewardCost<=1_000_000_000;}
  async function readRedemptions(){const reward=selectedReward();if(busy||!reward||!nativeAvailable(pointsSnapshot,pointsScope)){setState('redemption-state','Friss, kezelhető jutalom és megfelelő Twitch-engedély szükséges.','error');syncControls();return;}
    const record=verifiedRecord,at=pointsSnapshot.at,observedEpoch=begin();resetRedemptions();setState('redemption-state','A saját kapcsolat és függő beváltások ellenőrzése…');
    try{const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;if(!sameAccount(record,before)||Date.now()-at>snapshotAgeMs)throw Error('A kapcsolat vagy a jutalomlistához tartozó engedély megváltozott.');
      const params=new URLSearchParams({rewardId:reward.id,status:'UNFULFILLED',sort:'OLDEST'});const d=await readPath('/api/integrations/twitch/channel-points?'+params.toString());if(observedEpoch!==epoch)return;
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;if(!sameAccount(before,after))throw Error('A kapcsolat vagy az engedély időközben megváltozott.');
      const page=d?.redemptions;if(!Array.isArray(page?.items)||page.items.length>50||!page.items.every(r=>validRedemption(r,reward.id,'UNFULFILLED'))||new Set(page.items.map(r=>r.id)).size!==page.items.length||!(page.cursor===null||typeof page.cursor==='string'))throw Error('A függő beváltások nem igazolhatók.');
      renderConnection(after);acceptVerified(after);prepareConsent(after);redemptionSnapshot={record:after,at:Date.now(),rewardId:reward.id,items:page.items.map(r=>({...r}))};const host=$('redemption-items');
      for(const row of redemptionSnapshot.items){const entry=node('article'),label=node('label',undefined,'native-checkbox'),check=node('input');check.setAttribute('type','checkbox');check.checked=false;check.addEventListener('change',syncControls);redemptionChecks.push(check);label.append(check,node('span',row.userName+' · @'+row.userLogin));entry.append(label,node('p',row.rewardTitle+' · '+count(row.rewardCost)+' pont · '+date(row.redeemedAt)));if(row.userInput)entry.append(node('p','Megadott szöveg: '+row.userInput));host.append(entry);}
      if(!page.items.length)note(host,'A Twitch nem listáz függő beváltást.');setState('redemption-state',page.items.length+' függő beváltás lekérve.'+(page.cursor?' További elemek is lehetnek a Twitch-en.':'')+' Válaszd ki a kezelendő elemeket.', 'ready');
    }catch(e){if(observedEpoch!==epoch)return;const msg=e instanceof Error?e.message:'A beváltások nem igazolhatók.';invalidateView(msg);setState('redemption-state',msg,'error');}finally{finish(observedEpoch);}}
  function redemptionWrite(status){const reward=selectedReward(),selected=selectedRedemptions();if(!reward||!nativeAvailable(pointsSnapshot,pointsScope)||!nativeAvailable(redemptionSnapshot,pointsScope)||redemptionSnapshot.rewardId!==reward.id||!selected.length||!['FULFILLED','CANCELED'].includes(status)){setState('redemption-state','Válassz frissen ellenőrzött függő beváltást.','error');syncControls();return;}
    const ids=selected.map(r=>r.id),body={action:ids.length===1?'redemption-status':'redemption-bulk-status',rewardId:reward.id,...(ids.length===1?{redemptionId:ids[0]}:{redemptionIds:ids}),status,confirm:true};
    const summary=(status==='FULFILLED'?'Teljesítés':'Visszavonás, pontok visszatérítése')+': '+reward.title+' · '+ids.length+' kiválasztott beváltás\n'+selected.map(r=>r.userName+' · '+date(r.redeemedAt)).join('\n');
    return mutateNative('channel-points','POST',body,summary,d=>ids.length===1?validRedemption(d?.redemption,reward.id,status)&&d.redemption.id===ids[0]:d?.bulk?.complete===true&&exactFields(d.bulk.updatedIds,ids)&&Array.isArray(d.bulk.unconfirmedIds)&&d.bulk.unconfirmedIds.length===0,redemptionSnapshot,pointsScope,'channel-points-write-state');}
  function bindInteractions(){const submit=(id,fn)=>$(id).addEventListener('submit',e=>{e.preventDefault();return fn();});submit('poll-create-form',pollCreate);submit('prediction-create-form',predictionCreate);submit('reward-form',rewardSave);
    for(const id of ['poll-select','poll-points-enabled','prediction-winner'])$(id).addEventListener('change',syncControls);$('prediction-select').addEventListener('change',()=>{replaceOptions('prediction-winner','Válassz nyertest',selectedPrediction()?.outcomes??[],o=>o.title);syncControls();});$('reward-select').addEventListener('change',onRewardSelect);
    $('poll-terminate').addEventListener('click',()=>pollEnd('TERMINATED'));$('poll-archive').addEventListener('click',()=>pollEnd('ARCHIVED'));$('prediction-lock').addEventListener('click',()=>predictionEnd('LOCKED'));$('prediction-cancel').addEventListener('click',()=>predictionEnd('CANCELED'));$('prediction-resolve').addEventListener('click',()=>predictionEnd('RESOLVED'));$('reward-delete').addEventListener('click',rewardDelete);$('redemption-refresh').addEventListener('click',readRedemptions);$('redemption-fulfill').addEventListener('click',()=>redemptionWrite('FULFILLED'));$('redemption-cancel').addEventListener('click',()=>redemptionWrite('CANCELED'));}
  // Moderation targets are selected from this site's verified Twitch list; no
  // freeform or inferred provider IDs. Every action is independently scoped.
  const modSnapshots={chatters:null,'moderation-bans':null,'moderation-controls':null,'blocked-terms':null,'unban-requests':null,moderators:null,vips:null};
  const modCategories={aggression:'Agresszió',bullying:'Zaklatás',disability:'Fogyatékosság',misogyny:'Nőgyűlölet',race_ethnicity_or_religion:'Etnikum vagy vallás',sex_based_terms:'Szexuális kifejezések',sexuality_sex_or_gender:'Szexualitás vagy nem',swearing:'Káromkodás'};
  const modListFields={'moderation-bans':'ban-remove-select','blocked-terms':'blocked-term-select','unban-requests':'unban-request-select',moderators:'moderators-remove-select',vips:'vips-remove-select'};
  const modListScopes={'moderation-bans':modScopes.ban,'blocked-terms':modScopes.terms,'unban-requests':modScopes.unban,moderators:modScopes.moderators,vips:modScopes.vips};
  const modPanelInitial={'moderation-bans':'Friss lista, kiválasztott résztvevő és megfelelő kezelési engedély szükséges.','moderation-controls':'Friss állapot vagy kiválasztott célpont és a megfelelő kezelési engedély szükséges.','blocked-terms':'Előbb kérj friss kifejezéslistát és megfelelő Twitch-engedélyt.','unban-requests':'Előbb kérj friss függő kérelmet és megfelelő Twitch-engedélyt.',moderators:'Friss lista, kiválasztott résztvevő és megfelelő kezelési engedély szükséges.',vips:'Friss lista, kiválasztott résztvevő és megfelelő kezelési engedély szükséges.'};
  const positiveUserId=id=>typeof id==='string'&&/^[1-9]\d{0,31}$/u.test(id),termId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(id),requestId=id=>typeof id==='string'&&/^[A-Za-z0-9._:-]{1,128}$/u.test(id);
  const validLogin=login=>typeof login==='string'&&/^[A-Za-z0-9_]{1,25}$/u.test(login),validUser=item=>!!item&&positiveUserId(item.id)&&validLogin(item.login)&&boundedText(item.name,100),labelUser=item=>item.name+' · @'+item.login;
  const target=()=>{const item=atIndex(modSnapshots.chatters?.items,'moderation-target-select');return item&&item.id!==verifiedRecord?.connection?.account?.id?item:null;};
  const modSelected=key=>atIndex(modSnapshots[key]?.items,modListFields[key]);
  const targetFresh=()=>moderationWriteEnabled&&modSnapshots.chatters!==null&&verifiedRecord!==null&&sameAccount(modSnapshots.chatters.record,verifiedRecord)&&verifiedRecord.scopes.includes(chatterScope)&&Date.now()-modSnapshots.chatters.at>=0&&Date.now()-modSnapshots.chatters.at<=snapshotAgeMs;
  const targetCan=required=>targetFresh()&&!!target()&&nativeAvailable(modSnapshots.chatters,required);
  const listCan=key=>nativeAvailable(modSnapshots[key],modListScopes[key]);
  const validAutoLevel=n=>Number.isInteger(n)&&n>=0&&n<=4;
  const controlsCan=(scope,key)=>nativeAvailable(modSnapshots['moderation-controls'],scope)&&!!modSnapshots['moderation-controls'][key];
  function syncModerationControls(){
    const working=!busy,chosenTarget=working&&targetFresh();$('moderation-target-refresh').disabled=busy||!moderationWriteEnabled;$('moderation-target-fields').disabled=!chosenTarget;$('moderation-target-select').disabled=!chosenTarget;
    const canBan=working&&targetCan(modScopes.ban),mode=$('ban-mode').value,timeout=mode==='timeout';$('ban-fields').disabled=!canBan;$('ban-submit').disabled=!canBan||!['ban','timeout'].includes(mode);$('ban-duration-label').hidden=!timeout;$('ban-duration').disabled=!canBan||!timeout;
    const canUnban=working&&listCan('moderation-bans');$('ban-remove-fields').disabled=!canUnban;$('ban-remove-select').disabled=!canUnban;$('ban-remove').disabled=!canUnban||!modSelected('moderation-bans');
    const auto=working&&controlsCan(modScopes.automod,'automod'),shield=working&&controlsCan(modScopes.shield,'shield'),warn=working&&targetCan(modScopes.warn);
    for(const id of ['automod-overall-fields','automod-overall-submit','automod-categories-fields','automod-categories-submit'])$(id).disabled=!auto;
    $('shield-fields').disabled=!shield;$('shield-enable').disabled=!shield||modSnapshots['moderation-controls'].shield.active===true;$('shield-disable').disabled=!shield||modSnapshots['moderation-controls'].shield.active===false;$('warning-fields').disabled=!warn;$('warning-submit').disabled=!warn;
    for(const key of ['moderators','vips']){const add=working&&targetCan(modScopes[key]),remove=working&&listCan(key);$(key+'-add-fields').disabled=!add;$(key+'-add').disabled=!add;$(key+'-remove-fields').disabled=!remove;$(key+'-remove-select').disabled=!remove;$(key+'-remove').disabled=!remove||!modSelected(key);}
    const terms=working&&listCan('blocked-terms');for(const id of ['blocked-term-add-fields','blocked-term-add-submit','blocked-term-remove-fields','blocked-term-select'])$(id).disabled=!terms;$('blocked-term-remove').disabled=!terms||!modSelected('blocked-terms');
    const requests=working&&listCan('unban-requests');$('unban-request-fields').disabled=!requests;$('unban-request-select').disabled=!requests;$('unban-approve').disabled=!requests||!modSelected('unban-requests');$('unban-deny').disabled=!requests||!modSelected('unban-requests');
  }
  function resetModeration(key){const keys=key?[key]:Object.keys(modSnapshots);for(const k of keys){if(!Object.hasOwn(modSnapshots,k))continue;modSnapshots[k]=null;
      if(k==='chatters'){replaceOptions('moderation-target-select','Nincs kiválasztva',[],()=>null);$('ban-mode').value='';$('ban-duration').value='600';$('ban-reason').value='';$('warning-reason').value='';setState('moderation-target-state','Előbb kérj friss chatrésztvevő-listát.');continue;}
      if(Object.hasOwn(modListFields,k))replaceOptions(modListFields[k],k==='blocked-terms'?'Válassz kifejezést':k==='unban-requests'?'Válassz kérelmet':'Válassz résztvevőt',[],()=>null);
      if(k==='moderation-controls'){$('automod-overall-level').value='';for(const category of Object.keys(modCategories))$('automod-category-'+category).value='';}
      if(k==='blocked-terms')$('blocked-term-text').value='';if(k==='unban-requests'){$('unban-resolution-text').value='';$('unban-request-text').textContent='Nincs kiválasztott kérelem.';}setState(k+'-write-state',modPanelInitial[k]);}}
  function toolReadState(key,message,kind='warning'){setState(key+'-state',message,kind);if(key==='chatters'&&moderationWriteEnabled)setState('moderation-target-state',message,kind);}
  function freshMod(items){return{record:verifiedRecord,at:Date.now(),items:items.map(item=>({...item}))};}
  function prepareModeration(key,data){if(!moderationWriteEnabled||!Object.hasOwn(modSnapshots,key))return;
    if(key==='chatters'){if(!verifiedRecord.scopes.includes(chatterScope)||!Array.isArray(data?.items)||data.items.length>100||!data.items.every(validUser)||new Set(data.items.map(item=>item.id)).size!==data.items.length){setState('moderation-target-state','A célpontlista nem igazolható.','error');return;}
      const items=data.items.filter(item=>item.id!==verifiedRecord.connection.account.id);modSnapshots.chatters=freshMod(items);replaceOptions('moderation-target-select','Nincs kiválasztva',items,labelUser);setState('moderation-target-state',items.length?'Friss saját chatlista. Válassz egy célpontot; a saját csatorna kizárva.':'Nincs választható chatrésztvevő ebben a mintában.','ready');return;}
    if(key==='moderation-controls'){
      const a=data?.automod,shield=data?.shield,p=data?.permissions;let automod=null,shieldState=null;
      if(verifiedRecord.scopes.includes(modScopes.automod)&&p?.canManageAutoMod===true&&a&&(a.overallLevel===null||validAutoLevel(a.overallLevel))&&a.categories&&Object.keys(modCategories).every(k=>validAutoLevel(a.categories[k]))){automod={overallLevel:a.overallLevel,categories:{...a.categories}};$('automod-overall-level').value=a.overallLevel===null?'':String(a.overallLevel);for(const key of Object.keys(modCategories))$('automod-category-'+key).value=String(a.categories[key]);}
      if(verifiedRecord.scopes.includes(modScopes.shield)&&p?.canManageShield===true&&shield&&typeof shield.active==='boolean')shieldState={active:shield.active};
      if(automod||shieldState){modSnapshots[key]={record:verifiedRecord,at:Date.now(),automod,shield:shieldState};setState(key+'-write-state','A friss és jogosult beállítások módosíthatók. Külön jóváhagyás szükséges.','ready');}else setState(key+'-write-state','Hiányzik az igazolt AutoMod vagy Shield kezelési engedély; figyelmeztetéshez külön célpont és engedély szükséges.');return;
    }
    const required=modListScopes[key];if(!verifiedRecord.scopes.includes(required)){setState(key+'-write-state','Hiányzó Twitch-engedély: '+required);return;}
    const valid=key==='blocked-terms'?item=>!!item&&termId(item.id)&&boundedText(item.text,500):key==='unban-requests'?item=>!!item&&requestId(item.id)&&positiveUserId(item.userId)&&validLogin(item.login)&&boundedText(item.name,100)&&boundedText(item.text,500,true)&&item.status==='pending':validUser;
    if(!Array.isArray(data?.items)||data.items.length>100||!data.items.every(valid)||new Set(data.items.map(item=>item.id)).size!==data.items.length){setState(key+'-write-state','A kezelhető adatok nem igazolhatók.','error');return;}
    const items=data.items.slice(0,20);modSnapshots[key]=freshMod(items);replaceOptions(modListFields[key],key==='blocked-terms'?'Válassz kifejezést':key==='unban-requests'?'Válassz kérelmet':'Válassz résztvevőt',items,key==='blocked-terms'?i=>i.text:key==='unban-requests'?i=>labelUser(i)+' · '+date(i.createdAt):labelUser);setState(key+'-write-state','Friss saját lista; a megjelenített elemek közül választhatsz. Öt perc után új lekérés szükséges.','ready');}
  const modError=(key,msg)=>setState(key+'-write-state',msg,'error');
  const modWrite=(key,action,method,body,summary,validate,snapshot,scope)=>mutateNative(action,method,body,summary,validate,snapshot,scope,key+'-write-state');
  function targetWrite(key,action,body,summary,validate,scope){if(!targetCan(scope)){modError(key,'Friss, saját chatrésztvevő és pontos Twitch-kezelési engedély szükséges.');syncControls();return;}return modWrite(key,action,'POST',body,summary,validate,modSnapshots.chatters,scope);}
  const optionalReason=raw=>boundedText(raw,500,true)?raw.normalize('NFC').trim()||null:undefined;
  function banUser(){const user=target(),mode=$('ban-mode').value,duration=mode==='timeout'?integer($('ban-duration').value,1,1_209_600):null,reason=optionalReason($('ban-reason').value);if(!user||!['ban','timeout'].includes(mode)||mode==='timeout'&&duration===null||reason===undefined){modError('moderation-bans','Válassz célpontot, műveletet, érvényes indoklást és időkorlát esetén másodpercet.');return;}
    return targetWrite('moderation-bans','moderation-bans',{action:'ban',ban:{userId:user.id,duration,reason}},(mode==='ban'?'Határozatlan idejű tiltás: ':'Időkorlát ('+duration+' másodperc): ')+labelUser(user)+(reason?'\nIndok: '+reason:''),d=>d?.ban?.userId===user.id&&typeof d.ban.createdAt==='string'&&(mode==='ban'?d.ban.endTime===null:typeof d.ban.endTime==='string'),modScopes.ban);}
  function removeBan(){const item=modSelected('moderation-bans');if(!item){modError('moderation-bans','Válassz friss tiltott résztvevőt.');return;}return modWrite('moderation-bans','moderation-bans','POST',{action:'unban',userId:item.id},'Tiltás feloldása: '+labelUser(item),d=>d?.unbanned===true,modSnapshots['moderation-bans'],modScopes.ban);}
  function saveAutomod(overall){if(!controlsCan(modScopes.automod,'automod')){modError('moderation-controls','Friss, igazolt AutoMod-beállítás és kezelési engedély szükséges.');return;}const level=integer($('automod-overall-level').value,0,4),categories=Object.fromEntries(Object.keys(modCategories).map(k=>[k,integer($('automod-category-'+k).value,0,4)]));
    if(overall?level===null:Object.values(categories).some(n=>n===null)){modError('moderation-controls','A szintek 0 és 4 közötti egész számok lehetnek.');return;}
    const settings=overall?{overallLevel:level}:{categories};return modWrite('moderation-controls','moderation-controls','POST',{action:'automod-settings',settings},overall?'Az AutoMod összesített szintjének módosítása: '+level+' (az egyéni kategóriákat is érintheti).':'Mind a nyolc AutoMod-kategória beállítása:\n'+Object.entries(modCategories).map(([k,label])=>label+': '+categories[k]).join('\n'),d=>d?.updated===true,modSnapshots['moderation-controls'],modScopes.automod);}
  function shieldMode(active){if(!controlsCan(modScopes.shield,'shield')||modSnapshots['moderation-controls'].shield.active===active){modError('moderation-controls','Friss Shield Mode-állapot és eltérő célállapot szükséges.');return;}
    return modWrite('moderation-controls','moderation-controls','POST',{action:'shield-mode',active},'Shield Mode '+(active?'bekapcsolása':'kikapcsolása'),d=>d?.updated===true&&d.active===active,modSnapshots['moderation-controls'],modScopes.shield);}
  function warnUser(){const user=target(),reason=clean($('warning-reason').value,500);if(!user||!reason){modError('moderation-controls','Válassz friss célpontot és adj meg 1–500 karakteres indoklást.');return;}
    return targetWrite('moderation-controls','moderation-controls',{action:'warn',warning:{userId:user.id,reason}},'Figyelmeztetés küldése: '+labelUser(user)+'\nIndok: '+reason,d=>d?.warned===true,modScopes.warn);}
  function changeRole(key,add){const user=add?target():modSelected(key);if(!user||!['moderators','vips'].includes(key)){modError(key,'Válassz friss, megfelelő saját résztvevőt.');return;}const summary=(key==='moderators'?'Moderátori':'VIP')+' szerepkör '+(add?'hozzáadása':'eltávolítása')+': '+labelUser(user),body={kind:key,userId:user.id},validate=d=>d?.changed===true&&d.kind===key&&d.operation===(add?'add':'remove');
    return add?targetWrite(key,'channel-roles',body,summary,validate,modScopes[key]):modWrite(key,'channel-roles','DELETE',body,summary,validate,modSnapshots[key],modScopes[key]);}
  function addTerm(){const text=clean($('blocked-term-text').value,500);if(!text){modError('blocked-terms','Adj meg érvényes kifejezést.');return;}const stars=[...text].filter(c=>c==='*').length,meaningful=[...text].filter(c=>c!=='*'&&!/\s/u.test(c)).length;
    if(stars>1||stars===1&&!text.startsWith('*')&&!text.endsWith('*')||meaningful<(stars?3:2)){modError('blocked-terms','Legalább két érdemi karakter kell; egy csillag csak az elején/végén és legalább három egyéb érdemi karakterrel használható.');return;}
    return modWrite('blocked-terms','moderation-blocked-terms','POST',{text},'Letiltott kifejezés hozzáadása: '+text,d=>termId(d?.term?.id),modSnapshots['blocked-terms'],modScopes.terms);}
  function removeTerm(){const item=modSelected('blocked-terms');if(!item){modError('blocked-terms','Válassz friss saját kifejezést.');return;}return modWrite('blocked-terms','moderation-blocked-terms','DELETE',{id:item.id},'Letiltott kifejezés eltávolítása: '+item.text,d=>d?.removed===true,modSnapshots['blocked-terms'],modScopes.terms);}
  function onUnbanSelect(){const item=modSelected('unban-requests');$('unban-request-text').textContent=item&&listCan('unban-requests')?labelUser(item)+'\nKérelem: '+(item.text||'Nincs megadott szöveg.'):'Nincs kiválasztott kérelem.';$('unban-resolution-text').value='';syncControls();}
  function resolveUnban(status){const item=modSelected('unban-requests'),resolutionText=optionalReason($('unban-resolution-text').value);if(!item||!['approved','denied'].includes(status)||resolutionText===undefined){modError('unban-requests','Válassz friss függő kérelmet és adj meg érvényes választ.');return;}
    return modWrite('unban-requests','unban-requests','PATCH',{id:item.id,status,resolutionText},'Feloldási kérelem '+(status==='approved'?'jóváhagyása':'elutasítása')+': '+labelUser(item)+(resolutionText?'\nVálasz: '+resolutionText:''),d=>d?.result?.id===item.id&&d.result.status===status,modSnapshots['unban-requests'],modScopes.unban);}
  // Read-only AutoMod diagnostic. The one explicit POST sends a sample to
  // Twitch, never to chat or a mutating moderation endpoint. No retry.
  const automodCheckScope='moderation:read',automodCheckInitial='Előbb ellenőrizd a saját Twitch-kapcsolatot.';
  const automodCheckFresh=()=>!!identitySnapshot&&!!verifiedRecord&&sameAccount(identitySnapshot.record,verifiedRecord)&&Date.now()-identitySnapshot.at>=0&&Date.now()-identitySnapshot.at<=snapshotAgeMs;
  function resetAutoModCheck(){$('automod-check-message').value='';setState('automod-check-state',automodCheckInitial);}
  function syncAutoModCheckControls(){
    const fresh=automodCheckFresh(),granted=fresh&&verifiedRecord.scopes.includes(automodCheckScope),available=!busy&&extraReadEnabled&&granted;
    $('automod-check-fields').disabled=!available;$('automod-check-submit').disabled=!available;$('automod-check-verify').disabled=busy||!extraReadEnabled;
    $('automod-check-account').textContent=!fresh?'Nincs frissen ellenőrzött saját csatorna.':('Saját csatorna: '+text(verifiedRecord.connection.account.name,120)+(granted?'':' · Hiányzó Twitch-engedély: '+automodCheckScope));
  }
  async function verifyAutoModCheck(){
    if(busy||!extraReadEnabled)return;const observedEpoch=begin();resetAutoModCheck();setState('automod-check-state','Kapcsolat ellenőrzése…');
    try{
      const current=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,current)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('automod-check-state','A kapcsolat megváltozott; ellenőrizd újra.','error');return;}
      if(!connected(current)){clear();renderConnection(current);prepareConsent(current);setState('automod-check-state','Nincs ellenőrzött saját Twitch-kapcsolat.');return;}
      renderConnection(current);acceptVerified(current);prepareConsent(current);
      setState('automod-check-state',current.scopes.includes(automodCheckScope)?'Saját kapcsolat ellenőrizve. Egy minta küldhető próbára. Öt perc után új ellenőrzés kell.':'Hiányzó Twitch-engedély: '+automodCheckScope,current.scopes.includes(automodCheckScope)?'ready':'warning');
    }catch{if(observedEpoch!==epoch)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('automod-check-state','A Twitch-kapcsolat nem igazolható.','error');}
    finally{finish(observedEpoch);}
  }
  async function checkAutoModSample(){
    if(busy||!extraReadEnabled)return;
    if(!automodCheckFresh()||!verifiedRecord.scopes.includes(automodCheckScope)){setState('automod-check-state','Friss saját kapcsolat és moderation:read jogosultság szükséges.','error');syncControls();return;}
    const raw=$('automod-check-message').value,message=raw.normalize('NFC').trim();
    if(raw.length>1000||/[\u0000-\u001f\u007f]/u.test(raw)||!message||[...message].length>500){setState('automod-check-state','1–500 karakterből álló, vezérlőkarakter-mentes mintaszöveg szükséges.','error');return;}
    const record=verifiedRecord,observedEpoch=begin();$('automod-check-message').value='';setState('automod-check-state','A saját Twitch-kapcsolat ellenőrzése…');
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(record,before)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('automod-check-state','A minta nem került elküldésre. Ellenőrizd újra a kapcsolatot.','error');return;}
      let verdict=null,problem=null;
      setState('automod-check-state','A Twitch AutoMod ellenőrzése folyamatban…');
      try{
        const response=await fetch('/api/integrations/twitch/automod-check',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({action:'check-automod',expectedBroadcasterId:record.connection.account.id,message}),signal:AbortSignal.timeout(14000)});
        const answer=await response.json().catch(()=>null);
        if(!response.ok||answer?.ok!==true||typeof answer.data?.permitted!=='boolean')problem=fail(answer?.error?.code,response.status);
        else verdict=answer.data.permitted;
      }catch{problem='Az AutoMod próba nem igazolható. Ne ismételd meg automatikusan.';}
      if(observedEpoch!==epoch)return;
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch)return;
      if(!sameAccount(before,after)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('automod-check-state','A korábbi fiók próbaeredménye nem jeleníthető meg.','error');return;}
      renderConnection(after);acceptVerified(after);prepareConsent(after);
      if(problem||verdict===null){setState('automod-check-state',problem||'Az eredmény nem igazolható.','error');return;}
      setState('automod-check-state',verdict?'A Twitch szerint a minta átmehet a chaten.':'A Twitch szerint a mintát moderátori ellenőrzésre tartaná vissza vagy blokkolná.','ready');
    }catch{if(observedEpoch!==epoch)return;invalidateView('A Twitch-kapcsolat nem igazolható.');setState('automod-check-state','A próbaeredmény nem jeleníthető meg ellenőrzött kapcsolat nélkül.','error');}
    finally{finish(observedEpoch);}
  }
  function bindAutoModCheck(){
    $('automod-check-panel').hidden=!extraReadEnabled;
    $('automod-check-verify').addEventListener('click',verifyAutoModCheck);
    $('automod-check-form').addEventListener('submit',e=>{e.preventDefault();return checkAutoModSample();});
    $('automod-check-message').addEventListener('input',()=>{setState('automod-check-state','Új minta; próbára még nem küldtük el.');});
  }
  // Manual held AutoMod review: short-lived plaintext, not a generic message
  // ID action. Every displayed item and operation derives from a current own
  // connection and one explicit local read. No polling, resend or auto-consent.
  const reviewTypes={'automod.message.hold':'Visszatartás érkezése','automod.message.update':'Döntés frissítése'};
  const reviewStates={not_registered:'Nincs kapcsolat',registering:'Regisztrálás',webhook_callback_verification_pending:'Twitch ellenőrzésre vár',enabled:'Engedélyezett',revoked:'Visszavonva',deleting:'Leválasztás',uncertain:'Bizonytalan',other_host:'Másik munkaterületi címen regisztrálva',pending:'Függőben',dispatching:'Feldolgozás',approved:'Engedélyezve',denied:'Elutasítva',rejected:'Sikertelen',expired:'Lejárt'};
  const reviewSubStates=new Set(['not_registered','registering','webhook_callback_verification_pending','enabled','revoked','deleting','uncertain','other_host']);
  const reviewItemStates=new Set(['pending','dispatching','approved','denied','rejected','uncertain','expired']);
  const reviewReasons={automod:'AutoMod',blocked_term:'Tiltott kifejezés',blocked_link:'Tiltott link',unknown:'Ismeretlen ok'};
  const reviewIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
  const reviewScope='moderator:manage:automod',reviewPath='/api/integrations/twitch/automod-review',reviewInitial='Még nincs lekérés.';
  let reviewSnapshot=null,reviewActions=[],reviewTimer=null,reviewRevision=0;
  function resetAutoModReview(message=reviewInitial,kind='warning'){
    reviewRevision++;
    if(reviewTimer!==null&&typeof clearTimeout==='function')clearTimeout(reviewTimer);reviewTimer=null;reviewSnapshot=null;reviewActions=[];$('automod-review-items').replaceChildren();setState('automod-review-state',message,kind);
  }
  function reviewCurrent(snapshot,action){
    return reviewEnabled&&snapshot!==null&&snapshot===reviewSnapshot&&verifiedRecord!==null&&sameAccount(snapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes(reviewScope)&&snapshot.data.scopeAvailable&&Date.now()>=snapshot.at&&Date.now()-snapshot.at<=120000&&
     (action.payload.action!=='decide'||action.expiresAt>Date.now());
  }
  function syncAutoModReviewControls(){
    $('automod-review-refresh').disabled=busy||!reviewEnabled;
    for(const action of reviewActions)action.button.disabled=busy||!reviewCurrent(reviewSnapshot,action);
  }
  function validatedReview(data,record){
    if(!data||typeof data.configured!=='boolean'||typeof data.scopeAvailable!=='boolean'||typeof data.canReview!=='boolean'||!Number.isSafeInteger(data.blockedUntilMs)||data.blockedUntilMs<0||!Array.isArray(data.subscriptions)||!Array.isArray(data.items)||data.items.length>50)throw Error('invalid');
    if(!data.configured){if(data.items.length||data.subscriptions.length||data.canReview||data.scopeAvailable||data.broadcasterId!==null)throw Error('invalid');return data;}
    if(data.broadcasterId!==record.connection.account.id||data.subscriptions.length!==2||new Set(data.subscriptions.map(s=>s.type)).size!==2||!data.subscriptions.every(s=>Object.hasOwn(reviewTypes,s.type)&&reviewSubStates.has(s.status)&&(s.updatedAtMs===null||Number.isSafeInteger(s.updatedAtMs)&&s.updatedAtMs>=0)))throw Error('invalid');
    if(data.canReview&&(!data.scopeAvailable||data.subscriptions.some(s=>s.status!=='enabled'))||!data.scopeAvailable&&data.items.length)throw Error('invalid');
    if(new Set(data.items.map(i=>i.reviewId)).size!==data.items.length||!data.items.every(i=>i&&reviewIdPattern.test(i.reviewId)&&reviewItemStates.has(i.status)&&Object.hasOwn(reviewReasons,i.reason)&&Number.isSafeInteger(i.heldAtMs)&&i.heldAtMs>=0&&Number.isSafeInteger(i.expiresAtMs)&&i.expiresAtMs>=i.heldAtMs&&i.expiresAtMs-i.heldAtMs<=120000&&
       (i.category===null||typeof i.category==='string'&&/^[a-z0-9_]{1,64}$/u.test(i.category))&&(i.level===null||Number.isInteger(i.level)&&i.level>=0&&i.level<=4)&&typeof i.canDecide==='boolean'&&
       (i.canDecide?data.canReview&&i.status==='pending'&&typeof i.text==='string'&&i.text.length>0&&i.text.length<=10000:i.text===undefined)))throw Error('invalid');
    return data;
  }
  function renderAutoModReview(snapshot){
    const data=snapshot.data,host=$('automod-review-items');
    if(!data.configured){setState('automod-review-state','A szolgáltatás még nincs beállítva.');return;}
    if(!data.scopeAvailable){setState('automod-review-state','Hiányzó Twitch-engedély: '+reviewScope);return;}
    setState('automod-review-state',data.canReview?'Kézi döntésre kész. A listát külön frissítheted.':'Mindkét saját eseménykapcsolat szükséges; a döntés még nem elérhető.',data.canReview?'ready':'warning');
    function operation(parent,label,payload,expiresAt=Infinity){
      const button=node('button',label);button.type='button';const action={button,payload,expiresAt};reviewActions.push(action);button.addEventListener('click',()=>submitAutoModReview(snapshot,action,label));parent.append(button);
    }
    for(const s of data.subscriptions){
      const line=card(host,reviewTypes[s.type],[reviewStates[s.status]]);
      if(s.status==='other_host')continue;
      if(s.status==='not_registered')operation(line,'Csatlakoztatás',{action:'subscribe',type:s.type});
      else{operation(line,'Állapot egyeztetése',{action:'reconcile',type:s.type});operation(line,'Leválasztás',{action:'unsubscribe',type:s.type});}
    }
    let deadline=snapshot.at+120000;
    const items=data.items.filter(i=>!i.canDecide||i.expiresAtMs>Date.now());
    if(!items.length)host.append(node('p','Nincs megjeleníthető visszatartott üzenet.','note'));
    for(const item of items){
      const line=card(host,reviewStates[item.status],[reviewReasons[item.reason]+(item.category?' · '+item.category:'')+(item.level!==null?' · Szint: '+item.level:'')]);
      if(item.canDecide){
        deadline=Math.min(deadline,item.expiresAtMs);
        line.append(node('p',item.text));
        operation(line,'Engedélyezés',{action:'decide',reviewId:item.reviewId,decision:'ALLOW'},item.expiresAtMs);
        operation(line,'Elutasítás',{action:'decide',reviewId:item.reviewId,decision:'DENY'},item.expiresAtMs);
      }else line.append(node('p','A szöveg lejárt vagy már nem érhető el.','note'));
    }
    // Clear the entire private snapshot when its first plaintext expires.
    // The remaining rows require a new explicit GET; stale references in event
    // callbacks cannot dispatch because they no longer equal reviewSnapshot.
    if(typeof setTimeout==='function')reviewTimer=setTimeout(()=>{if(reviewSnapshot===snapshot){resetAutoModReview('A privát nézet lejárt. Kérj új lekérést.');syncAutoModReviewControls();}},Math.max(0,deadline-Date.now()));
  }
  async function loadAutoModReview(){
    if(busy||!reviewEnabled)return;
    const observedEpoch=begin();resetAutoModReview('A saját kapcsolat ellenőrzése…');const revision=reviewRevision;
    try{
      const before=normalizeConnection(await get('connection'));if(observedEpoch!==epoch||revision!==reviewRevision)return;
      if(verifiedRecord&&!sameAccount(verifiedRecord,before)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('automod-review-state','Ellenőrizd újra a kapcsolatot.','error');return;}
      if(!connected(before)||!before.scopes.includes(reviewScope)){setState('automod-review-state','Saját csatlakoztatott csatorna és '+reviewScope+' engedély szükséges.');return;}
      const data=validatedReview(await readPath(reviewPath),before);if(observedEpoch!==epoch||revision!==reviewRevision)return;
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch||revision!==reviewRevision)return;
      if(!sameAccount(before,after)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('automod-review-state','A korábbi fiók adatai nem jeleníthetők meg.','error');return;}
      acceptVerified(after);reviewSnapshot={record:after,data,at:Date.now()};renderAutoModReview(reviewSnapshot);
    }catch{if(observedEpoch!==epoch||revision!==reviewRevision)return;invalidateView('A Twitch-kapcsolat vagy az AutoMod állapot nem igazolható.');resetAutoModReview('A privát állapot nem igazolható.','error');}
    finally{finish(observedEpoch);}
  }
  async function submitAutoModReview(snapshot,action,label){
    if(busy||!reviewCurrent(snapshot,action)){if(reviewSnapshot===snapshot)resetAutoModReview('A nézet lejárt. Kérj új lekérést.');syncAutoModReviewControls();return;}
    if(!window.confirm('Valódi Twitch AutoMod-művelet: '+label+'\nSaját csatorna: '+snapshot.record.connection.account.name+'\nBiztosan jóváhagyod?'))return;
    if(!reviewCurrent(snapshot,action))return;
    const observedEpoch=begin(),record=snapshot.record,payload=action.payload,expiresAt=action.expiresAt;resetAutoModReview('A saját csatorna ellenőrzése…');const revision=reviewRevision;
    try{
      const current=normalizeConnection(await get('connection'));if(observedEpoch!==epoch||revision!==reviewRevision)return;
      if(!sameAccount(record,current)||!current.scopes.includes(reviewScope)||Date.now()-snapshot.at>120000||expiresAt<=Date.now()){invalidateView('A Twitch-kapcsolat vagy a nézet megváltozott.');setState('automod-review-state','A műveletet nem küldtük el. Kérj új lekérést.','error');return;}
      const response=await fetch(reviewPath,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expectedBroadcasterId:record.connection.account.id,...payload}),signal:AbortSignal.timeout(14000)});
      const value=await response.json().catch(()=>null);if(observedEpoch!==epoch||revision!==reviewRevision)return;
      const after=normalizeConnection(await get('connection'));if(observedEpoch!==epoch||revision!==reviewRevision)return;
      if(!sameAccount(current,after)){invalidateView('A Twitch-kapcsolat vagy az engedély megváltozott.');setState('automod-review-state','A korábbi fiók eredménye nem jeleníthető meg.','error');return;}
      acceptVerified(after);
      const data=value?.data;const proven=response.ok&&value?.ok===true&&(payload.action==='decide'?data?.reviewId===payload.reviewId&&data.status===(payload.decision==='ALLOW'?'approved':'denied'):data?.type===payload.type&&reviewSubStates.has(data.status)&&!['uncertain','deleting','registering','other_host'].includes(data.status));
      setState('automod-review-state',proven?'Az aktuális állapot: '+reviewStates[data.status]+'. Kérj külön új lekérést.':'Az eredmény nem igazolható. Ne ismételd meg vakon; ellenőrizd a friss állapotot.','warning');
    }catch{if(observedEpoch!==epoch||revision!==reviewRevision)return;invalidateView('Az AutoMod-művelet eredménye nem igazolható.');setState('automod-review-state','Az eredmény nem igazolható. Ne ismételd meg automatikusan.','error');}
    finally{finish(observedEpoch);}
  }
  function bindAutoModReview(){
    $('automod-review-panel').hidden=!reviewEnabled;$('automod-review-refresh').addEventListener('click',loadAutoModReview);
  }
  function bindModeration(){const submit=(id,fn)=>$(id).addEventListener('submit',e=>{e.preventDefault();return fn();});submit('ban-form',banUser);submit('automod-overall-form',()=>saveAutomod(true));submit('automod-categories-form',()=>saveAutomod(false));submit('warning-form',warnUser);submit('blocked-term-add-form',addTerm);
    $('moderation-target-refresh').addEventListener('click',()=>readTool('chatters'));$('moderation-target-select').addEventListener('change',()=>{$('ban-mode').value='';$('ban-duration').value='600';$('ban-reason').value='';$('warning-reason').value='';syncControls();});for(const id of ['ban-mode','ban-remove-select','moderators-remove-select','vips-remove-select','blocked-term-select'])$(id).addEventListener('change',syncControls);$('unban-request-select').addEventListener('change',onUnbanSelect);
    $('ban-remove').addEventListener('click',removeBan);$('shield-enable').addEventListener('click',()=>shieldMode(true));$('shield-disable').addEventListener('click',()=>shieldMode(false));for(const key of ['moderators','vips']){ $(key+'-add').addEventListener('click',()=>changeRole(key,true));$(key+'-remove').addEventListener('click',()=>changeRole(key,false));}
    $('blocked-term-remove').addEventListener('click',removeTerm);$('unban-approve').addEventListener('click',()=>resolveUnban('approved'));$('unban-deny').addEventListener('click',()=>resolveUnban('denied'));}
  // Chat/media actions use separate stage gates and explicit current own snapshots.
  // Never expose provider-supplied URLs or automatically retry a write.
  const chatWriteInitial='Előbb kérj friss kapcsolatellenőrzést és megfelelő Twitch-engedélyt.',liveWriteInitial='Friss élő adat és megfelelő Twitch-engedély szükséges.',adsWriteInitial='Friss reklámütemezés és megfelelő Twitch-engedély szükséges.',commercialInitial='Friss élő adat, reklámütemezés és megfelelő Twitch-engedély szükséges.',vodWriteInitial='Friss archív adatok és megfelelő Twitch-engedély szükséges.';
  const selectedVod=()=>atIndex(vodSnapshot?.items,'vod-clip-select');
  const adFresh=()=>!!adSnapshot&&!!verifiedRecord&&sameAccount(adSnapshot.record,verifiedRecord)&&verifiedRecord.scopes.includes('channel:read:ads')&&Date.now()-adSnapshot.at>=0&&Date.now()-adSnapshot.at<=snapshotAgeMs;
  const commercialSnapshot=()=>adFresh()&&nativeAvailable(liveSnapshot,mediaScopes.commercial)?{record:liveSnapshot.record,at:Math.min(liveSnapshot.at,adSnapshot.at)}:null;
  const snoozeAvailable=()=>adFresh()&&nativeAvailable(adSnapshot,mediaScopes.snooze)&&adSnapshot.schedule.snoozeCount>0&&adSnapshot.schedule.nextAdAt>Math.floor(Date.now()/1000);
  function resetAds(){adSnapshot=null;$('commercial-length').value='30';setState('ads-write-state',adsWriteInitial);setState('commercial-write-state',commercialInitial);}
  function resetMediaInsights(){liveSnapshot=null;vodSnapshot=null;const selector=$('vod-clip-select'),placeholder=node('option','Válassz saját archív adást');placeholder.value='';selector.replaceChildren(placeholder);selector.value='';$('vod-clip-selection').textContent='Nincs kiválasztva.';
    for(const id of ['marker-description','live-clip-title','vod-clip-title','vod-clip-offset'])$(id).value='';
    for(const id of ['live-clip-duration','vod-clip-duration'])$(id).value='30';
    setState('media-live-state','Előbb kérj friss áttekintést.');setState('marker-write-state',liveWriteInitial);setState('live-clip-write-state',liveWriteInitial);setState('vod-clip-state','Előbb kérj friss archív adáslistát.');setState('vod-clip-write-state',vodWriteInitial);}
  function resetChatMedia(){identitySnapshot=null;for(const id of ['chat-message-text','chat-announcement-text'])$(id).value='';$('chat-message-pin').checked=false;$('chat-announcement-color').value='primary';for(const id of ['chat-message-write-state','chat-announcement-write-state'])setState(id,chatWriteInitial);resetAds();resetMediaInsights();}
  function prepareChatIdentity(){if(!chatWriteEnabled)return;for(const [id,required] of [['chat-message-write-state',chatWriteScopes.send],['chat-announcement-write-state',chatWriteScopes.announcement]]){
    setState(id,verifiedRecord.scopes.includes(required)?'Saját kapcsolat ellenőrizve. Küldés előtt külön jóváhagyás szükséges. Öt perc után új lekérés kell.':'Hiányzó Twitch-engedély: '+required,verifiedRecord.scopes.includes(required)?'ready':'warning');}}
  function prepareMediaInsights(data,videosVerified){
    if(!mediaWriteEnabled)return;resetMediaInsights();const at=Date.parse(data.observedAt),fresh=data.freshness==='fresh'&&Number.isFinite(at)&&Date.now()-at>=0&&Date.now()-at<=snapshotAgeMs;
    if(!fresh){setState('media-live-state','Nincs öt percen belüli igazolt élő adat.');setState('vod-clip-state','Nincs öt percen belüli igazolt archív adat.');return;}
    if(data.live.status==='live'&&validCount(data.live.viewerCount)){liveSnapshot={record:verifiedRecord,at};setState('media-live-state','A friss minta élő adást jelez; az aktuális állapotot a Twitch ellenőrzi.','ready');
      for(const [id,required] of [['marker-write-state',mediaScopes.marker],['live-clip-write-state',mediaScopes.clip]])setState(id,verifiedRecord.scopes.includes(required)?'Friss élő adat. A művelethez külön jóváhagyás kell.':'Hiányzó Twitch-engedély: '+required,verifiedRecord.scopes.includes(required)?'ready':'warning');
    }else setState('media-live-state','A friss minta nem igazol élő adást.');
    const items=data.videos?.items;
    if(!videosVerified||data.videos?.status!=='available'||!Array.isArray(items)||!items.length||items.some(v=>!v||typeof v.id!=='string'||!/^\d{1,32}$/u.test(v.id)||!boundedText(v.title,250)||!Number.isSafeInteger(v.durationSeconds)||v.durationSeconds<5||v.durationSeconds>172800)||new Set(items.map(v=>v.id)).size!==items.length){setState('vod-clip-state','Nem érhető el igazolt, választható saját archív adás.');return;}
    if(!verifiedRecord.scopes.includes(mediaScopes.vod)){setState('vod-clip-write-state','Hiányzó Twitch-engedély: '+mediaScopes.vod);return;}
    vodSnapshot={record:verifiedRecord,at,items:items.map(v=>({id:v.id,title:v.title,durationSeconds:v.durationSeconds}))};
    for(const [i,v] of vodSnapshot.items.entries()){const option=node('option',v.title+' · '+v.durationSeconds+' másodperc');option.value=String(i);$('vod-clip-select').append(option);}
    setState('vod-clip-state','A saját csatorna friss archív listája rendelkezésre áll.','ready');setState('vod-clip-write-state','Válassz adást, add meg a klip pontos helyét, majd külön hagyd jóvá.','ready');
  }
  const adFields=['snoozeCount','snoozeRefreshAt','nextAdAt'],adValue=v=>validCount(v)&&v<=2147483647;
  function prepareAds(s){if(!mediaWriteEnabled)return;resetAds();if(!adFields.every(k=>adValue(s[k])))return;adSnapshot={record:verifiedRecord,at:Date.now(),schedule:{...s}};
    setState('ads-write-state',!verifiedRecord.scopes.includes(mediaScopes.snooze)?'Hiányzó Twitch-engedély: '+mediaScopes.snooze:snoozeAvailable()?'A minta elérhető halasztást és következő reklámot jelez.':'Nincs igazolt elérhető halasztás vagy jövőbeli reklám.',snoozeAvailable()?'ready':'warning');
    setState('commercial-write-state',!verifiedRecord.scopes.includes(mediaScopes.commercial)?'Hiányzó Twitch-engedély: '+mediaScopes.commercial:commercialSnapshot()?'Friss élő adat és reklámütemezés rendelkezésre áll. A Twitch ellenőrzi a reklám indíthatóságát.':commercialInitial,commercialSnapshot()?'ready':'warning');}
  function syncChatMediaControls(){
    const send=!busy&&nativeAvailable(identitySnapshot,chatWriteScopes.send),pin=send&&verifiedRecord.scopes.includes(chatWriteScopes.pin),announce=!busy&&nativeAvailable(identitySnapshot,chatWriteScopes.announcement);
    for(const id of ['chat-message-fields','chat-message-submit'])$(id).disabled=!send;$('chat-message-pin').disabled=!pin;if(!pin&&!busy)$('chat-message-pin').checked=false;
    for(const id of ['chat-announcement-fields','chat-announcement-submit'])$(id).disabled=!announce;
    $('ads-snooze-submit').disabled=busy||!snoozeAvailable();
    const commercial=!busy&&!!commercialSnapshot(),marker=!busy&&nativeAvailable(liveSnapshot,mediaScopes.marker),clip=!busy&&nativeAvailable(liveSnapshot,mediaScopes.clip),vod=!busy&&nativeAvailable(vodSnapshot,mediaScopes.vod);
    for(const [fields,submit,allowed] of [['commercial-fields','commercial-submit',commercial],['marker-fields','marker-submit',marker],['live-clip-fields','live-clip-submit',clip],['vod-clip-fields','vod-clip-submit',vod&&!!selectedVod()]]){$(fields).disabled=fields==='vod-clip-fields'?!vod:!allowed;$(submit).disabled=!allowed;}
  }
  function onVodSelect(){const v=selectedVod();$('vod-clip-title').value='';$('vod-clip-offset').value='';$('vod-clip-selection').textContent=v?v.title+' · '+v.durationSeconds+' másodperc. A zárópozíció nem lehet ennél későbbi.':'Nincs kiválasztva.';$('vod-clip-offset').setAttribute('max',String(v?.durationSeconds??172800));syncControls();}
  const chatText=raw=>typeof raw==='string'&&boundedText(raw.normalize('NFC').trim(),500)?raw.normalize('NFC').trim():null;
  const clipTitle=(raw,optional=false)=>typeof raw==='string'&&raw.trim().length<=140&&!/[\u0000-\u001f\u007f]/u.test(raw)&&(optional||raw.trim())?raw.trim():null;
  const clipDuration=raw=>typeof raw==='string'&&/^\d{1,2}(?:\.\d)?$/u.test(raw)&&Number(raw)>=5&&Number(raw)<=60?Number(raw):null;
  const dropMessages=Object.freeze({"automod_held":"A Twitch moderációja visszatartotta az üzenetet.","unique_mode":"A Twitch az ismétlődő üzeneteket korlátozza.","msg_duplicate":"A Twitch az ismétlődő üzeneteket korlátozza.","msg_r9k":"A Twitch az ismétlődő üzeneteket korlátozza.","verified_account":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","banned_email_alias":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","banned_phone_alias":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","verified_phone_number":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","msg_verified_email":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","msg_verified_phone":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","user_banned":"A küldő fiók ki van tiltva a csatorna chatjéből.","msg_banned":"A küldő fiók ki van tiltva a csatorna chatjéből.","user_warned":"A Twitch moderációs figyelmeztetése miatt a küldés sikertelen.","user_timed_out":"A küldő fiók ideiglenesen el van némítva.","msg_timedout":"A küldő fiók ideiglenesen el van némítva.","emote_only_mode":"A chat csak emote-okat engedélyez.","msg_emoteonly":"A chat csak emote-okat engedélyez.","slow_mode":"A Twitch korlátozza a küldési gyakoriságot.","msg_slowmode":"A Twitch korlátozza a küldési gyakoriságot.","msg_ratelimit":"A Twitch korlátozza a küldési gyakoriságot.","followers_only_mode":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","msg_followersonly":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","msg_followersonly_followed":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","msg_followersonly_zero":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","subs_only_mode":"A chat csak feliratkozóknak engedélyezett.","msg_subsonly":"A chat csak feliratkozóknak engedélyezett.","channel_suspended":"A Twitch felfüggesztés miatt nem engedte a küldést.","msg_channel_suspended":"A Twitch felfüggesztés miatt nem engedte a küldést.","msg_suspended":"A Twitch felfüggesztés miatt nem engedte a küldést.","msg_bad_characters":"A Twitch nem engedélyezi az üzenet egyes karaktereit.","channel_settings":"A Twitch nem küldte el az üzenetet; ellenőrizd a chatbeállításokat és a moderációs jelzést.","msg_rejected":"A Twitch nem küldte el az üzenetet; ellenőrizd a chatbeállításokat és a moderációs jelzést."});
  const outcome=(message,kind='ready')=>({message:message+' Kérj új lekérést; ne ismételd meg automatikusan.',kind});
  const mediaWrite=(action,body,summary,validate,snapshot,required,statusId)=>mutateNative(action,'POST',body,summary,validate,snapshot,required,statusId);
  function sendChat(){
    const id='chat-message-write-state',message=chatText($('chat-message-text').value),pin=$('chat-message-pin').checked===true;
    if(!message){setState(id,'Érvényes, 1–500 karakteres üzenetet adj meg.','error');return;}
    if(pin&&!verifiedRecord?.scopes.includes(chatWriteScopes.pin)){setState(id,'Hiányzó Twitch-engedély: '+chatWriteScopes.pin,'error');return;}
    return mediaWrite('chat-message',{message,pin},(pin?'Üzenet küldése és kitűzése: ':'Üzenet küldése: ')+message,data=>{
      if(data?.sent===false&&data.messageId===null&&data.pinned===false&&typeof data.dropCode==='string'&&Object.hasOwn(dropMessages,data.dropCode))return outcome(dropMessages[data.dropCode],'warning');
      return data?.sent===true&&typeof data.messageId==='string'&&boundedText(data.messageId,128)&&data.dropCode===null&&data.pinned===pin&&outcome(pin?'A Twitch visszaigazolta az üzenet elküldését; a kitűzés kérését is továbbítottuk.':'A Twitch visszaigazolta a küldést.');
    },identitySnapshot,chatWriteScopes.send,id);
  }
  const announcementColors={primary:'csatorna alapértelmezett',blue:'kék',green:'zöld',orange:'narancs',purple:'lila'};
  function sendAnnouncement(){const id='chat-announcement-write-state',message=chatText($('chat-announcement-text').value),color=$('chat-announcement-color').value;
    if(!message||!Object.hasOwn(announcementColors,color)){setState(id,'Érvényes, 1–500 karakteres üzenetet és színt adj meg.','error');return;}
    return mediaWrite('chat-announcement',{message,color},'Bejelentés küldése ('+announcementColors[color]+'): '+message,data=>data?.sent===true&&data.color===color&&outcome('A Twitch elfogadta a bejelentést; a moderáció miatt nem feltétlenül látható.'),identitySnapshot,chatWriteScopes.announcement,id);}
  function snoozeAd(){const id='ads-write-state';if(!snoozeAvailable()){setState(id,adsWriteInitial,'error');return;}
    return mediaWrite('ads',{},'A következő ütemezett reklám halasztása öt perccel. A Twitch által jelzett következő időpont: '+unixDate(adSnapshot.schedule.nextAdAt),data=>data?.snooze&&adFields.every(k=>adValue(data.snooze[k]))&&outcome('A Twitch visszaigazolta a halasztást. Hátralévő halasztások: '+data.snooze.snoozeCount+'.'),adSnapshot,mediaScopes.snooze,id);}
  const commercialLengths=[30,60,90,120,150,180];
  function startCommercial(){const id='commercial-write-state',length=integer($('commercial-length').value,30,180),snapshot=commercialSnapshot();if(!commercialLengths.includes(length)||!snapshot){setState(id,commercialInitial,'error');return;}
    return mediaWrite('commercial',{length},'Nézőket érintő reklám indítása MOST. Kért időtartam: '+length+' másodperc. A Twitch ellenőrzi a jogosultságot és az indíthatóságot.',data=>{const c=data?.commercial;return c&&commercialLengths.includes(c.length)&&validCount(c.retryAfter)&&c.retryAfter<=86400&&outcome('A Twitch visszaigazolta a reklámindítást. Jelzett időtartam: '+c.length+' másodperc; várakozás a következőig: '+c.retryAfter+' másodperc.');},snapshot,mediaScopes.commercial,id);}
  function createMarker(){const id='marker-write-state',description=clipTitle($('marker-description').value,true);if(description===null){setState(id,'A leírás legfeljebb 140 karakter lehet.','error');return;}
    return mediaWrite('markers',description?{description}:{},'Jelölő az élő adásban: '+(description||'leírás nélkül'),data=>{const m=data?.marker;return m&&boundedText(m.id,128)&&typeof m.createdAt==='string'&&Number.isFinite(Date.parse(m.createdAt))&&validCount(m.positionSeconds)&&m.description===description&&outcome('A Twitch visszaigazolta a jelölőt. Adáspozíció: '+m.positionSeconds+' másodperc.');},liveSnapshot,mediaScopes.marker,id);}
  const validClip=(c,duration)=>c&&typeof c.id==='string'&&/^[A-Za-z0-9_-]{1,120}$/u.test(c.id)&&c.duration===duration;
  function createLiveClip(){const id='live-clip-write-state',title=clipTitle($('live-clip-title').value,true),duration=clipDuration($('live-clip-duration').value);if(title===null||duration===null){setState(id,'Adj meg 5–60 másodperces időtartamot (egy tizedesjegyig) és legfeljebb 140 karakteres címet.','error');return;}
    return mediaWrite('clips',{...(title?{title}:{}),duration},'Klipkérés az élő adásból: '+(title||'cím nélkül')+' · '+duration+' másodperc.',data=>validClip(data?.clip,duration)&&data.clip.url==='https://clips.twitch.tv/'+data.clip.id&&outcome('A Twitch elfogadta a klipkérést. A feldolgozás és a közzététel nem igazolt.'),liveSnapshot,mediaScopes.clip,id);}
  function createVodClip(){const id='vod-clip-write-state',v=selectedVod(),title=clipTitle($('vod-clip-title').value),duration=clipDuration($('vod-clip-duration').value),vodOffset=integer($('vod-clip-offset').value,1,172800);
    if(!v||title===null||duration===null||vodOffset===null||vodOffset<Math.ceil(duration)||vodOffset>v.durationSeconds){setState(id,'Válassz friss saját archív adást, címet, 5–60 másodperces időtartamot és az adáson belüli érvényes zárópozíciót.','error');return;}
    return mediaWrite('vod-clips',{vodId:v.id,title,duration,vodOffset},'Klipkérés a saját archív adásból: '+v.title+'\nKlip címe: '+title+'\nKlip kezdete: '+Number((vodOffset-duration).toFixed(1))+' mp; vége: '+vodOffset+' mp.',data=>validClip(data?.clip,duration)&&data.clip.vodId===v.id&&data.clip.vodOffset===vodOffset&&outcome('A Twitch elfogadta a VOD-klipkérést. A feldolgozás és a közzététel nem igazolt.'),vodSnapshot,mediaScopes.vod,id);}
  function bindChatMedia(){for(const [id,fn] of [['chat-message-form',sendChat],['chat-announcement-form',sendAnnouncement],['commercial-form',startCommercial],['marker-form',createMarker],['live-clip-form',createLiveClip],['vod-clip-form',createVodClip]])$(id).addEventListener('submit',e=>{e.preventDefault();return fn();});$('ads-snooze-submit').addEventListener('click',snoozeAd);$('vod-clip-select').addEventListener('change',onVodSelect);$('chat-message-pin').addEventListener('change',syncControls);resetChatMedia();}
  // Project only verified DTOs into ephemeral, account-bound write snapshots.
  const nativeWriteIds=['extension-write-slot','extension-write-replacement','extension-deactivate-submit','extension-replace-submit','guest-star-moderator-live','guest-star-slot-count','guest-star-browser-audio','guest-star-layout','guest-star-settings-submit','guest-star-create-submit','guest-star-end-submit'];
  const guestSettingsFields=['isModeratorSendLiveEnabled','slotCount','isBrowserSourceAudioEnabled','groupLayout'];
  function writeFresh(key){const snap=nativeWriteSnapshots[key];return !!(nativeWriteEnabled&&snap&&connected(verifiedRecord||{})&&sameAccount(snap.record,verifiedRecord)&&Date.now()-snap.at>=0&&Date.now()-snap.at<=snapshotAgeMs);}
  function optionsFor(id,placeholder,items,previous=''){const el=$(id),first=node('option',placeholder);first.value='';el.replaceChildren(first);for(const [value,title] of items){const option=node('option',title);option.value=value;el.append(option);}el.value=items.some(([v])=>v===previous)?previous:'';}
  function extensionScopeAllowed(){return hasScope(verifiedRecord?.scopes||[],extensionWriteScopes);}
  function guestScopeAllowed(){return hasScope(verifiedRecord?.scopes||[],[guestWriteScope]);}
  function activeChoice(){if(!writeFresh('active-extensions')||!extensionScopeAllowed())return null;const rows=nativeWriteSnapshots['active-extensions'].value;return rows.find(r=>r.active&&r.kind+':'+r.slot===$('extension-write-slot').value)||null;}
  function replacementChoices(slot){if(!slot||!writeFresh('installed-extensions')||!writeFresh('active-extensions'))return [];const active=nativeWriteSnapshots['active-extensions'].value,allVisible=active.length===totalExtensionSlots&&active.every(s=>s.active);
    return nativeWriteSnapshots['installed-extensions'].value.filter(r=>r.canActivate&&r.types.includes(slot.kind)&&(r.id===slot.id?r.version!==slot.version:allVisible)&&!active.some(s=>s.active&&s.id===r.id&&(s.kind!==slot.kind||s.slot!==slot.slot)));
  }
  function replacementChoice(slot){return replacementChoices(slot).find(r=>r.id+':'+r.version===$('extension-write-replacement').value)||null;}
  function updateReplacementOptions(preserve=false){optionsFor('extension-write-replacement','Válassz kompatibilis cserét',replacementChoices(activeChoice()).map(r=>[r.id+':'+r.version,r.name+' · '+r.version]),preserve?$('extension-write-replacement').value:'');}
  function resetNativeWrite(key=null,message='Kérj friss, igazolt saját Twitch-adatokat.'){
    const keys=key?[key]:Object.keys(nativeWriteSnapshots);for(const k of keys)if(Object.hasOwn(nativeWriteSnapshots,k))nativeWriteSnapshots[k]=null;
    if(!key||key==='installed-extensions'||key==='active-extensions'){optionsFor('extension-write-slot','Kérj friss aktív bővítményadatokat',[]);updateReplacementOptions();setState('extension-write-state',message);}
    if(!key||key==='guest-star-settings'){$('guest-star-moderator-live').checked=false;$('guest-star-browser-audio').checked=false;$('guest-star-slot-count').value='';$('guest-star-layout').value='';setState('guest-star-settings-write-state',message);}
    if(!key||key==='guest-star-session'){
      setState('guest-star-session-write-state',message);optionsFor('guest-star-remove-choice','Kérj friss munkamenetadatokat',[]);$('guest-star-reinvite').checked=false;setState('guest-star-remove-state',message);
      nativeWriteSnapshots['guest-star-invites']=null;
      $('guest-place-user').value='';$('guest-place-source').value='';$('guest-place-destination').value='';$('guest-place-media').value='';setState('guest-place-state',message);
    }
    if(!key||key==='guest-star-session'||key==='guest-star-invites'){
      optionsFor('guest-star-invite-choice','Kérj friss meghívásokat',[]);setState('guest-star-invite-write-state',message);
    }
  }
  function prepareExtensionWrite(){if(!nativeWriteEnabled)return;
    const slots=writeFresh('active-extensions')?nativeWriteSnapshots['active-extensions'].value:[];
    optionsFor('extension-write-slot','Válassz igazolt aktív helyet',slots.filter(r=>r.active).map(r=>[r.kind+':'+r.slot,extensionTypes[r.kind]+' · '+r.slot+'. hely · '+r.name+' · '+r.version]));updateReplacementOptions();
    setState('extension-write-state',!extensionScopeAllowed()?'Hiányzó Twitch-írási engedély: '+extensionWriteScopes.join(' vagy '):!slots.some(r=>r.active)?'Nincs igazolt aktív hely; új lekérés szükséges.':!writeFresh('installed-extensions')?'Aktív hely igazolt; csere előtt kérj telepített bővítményadatokat.':slots.length!==totalExtensionSlots||!slots.every(s=>s.active)?'Nem minden hely látható aktívként; egy másik bővítményre csere nem biztonságos. Azonos azonosító új verziója lehet választható.':'Válassz igazolt aktív helyet. Minden módosításhoz külön megerősítés kell.');
  }
  function prepareNativeWrite(key,data){if(!nativeWriteEnabled||!verifiedRecord||!connected(verifiedRecord))return;let value;
    switch(key){
      case 'installed-extensions':value=data.items.map(r=>({id:r.id,version:r.version,name:r.name,canActivate:r.canActivate,types:[...r.types]}));break;
      case 'active-extensions':value=data.slots.map(r=>r.active?{kind:r.kind,slot:r.slot,active:true,id:r.id,version:r.version,name:r.name,...(r.kind==='component'?{x:r.x,y:r.y}:{})}:{kind:r.kind,slot:r.slot,active:false});break;
      case 'guest-star-settings':value=Object.fromEntries(guestSettingsFields.map(k=>[k,data.settings[k]]));break;
      case 'guest-star-session':value=data.session===null?null:data.session.id;break;
      case 'guest-star-invites':if(writeFresh('guest-star-session')&&nativeWriteSnapshots['guest-star-session'].value!==data.sessionId){resetNativeWrite('guest-star-session','A munkamenet megváltozott; kérj új lekérést.');$('guest-star-session-items').replaceChildren();setState('guest-star-session-state','A munkamenet megváltozott; kérj új lekérést.');}value={sessionId:data.sessionId,invites:data.invites.filter(r=>r.userId!==verifiedRecord.connection.account.id).map(r=>({userId:r.userId,invitedAt:r.invitedAt}))};break;
      default:return;
    }
    nativeWriteSnapshots[key]={record:verifiedRecord,at:Date.now(),value};
    if(key==='guest-star-session'){
      const guests=(data.session?.guests||[]).filter(r=>/^[1-6]$/u.test(r.slotId)&&r.userId!==verifiedRecord.connection.account.id).map(r=>({slotId:r.slotId,userId:r.userId,assignedAt:r.assignedAt,isAudioEnabled:r.audio.isHostEnabled,isVideoEnabled:r.video.isHostEnabled,isLive:r.isLive}));
      nativeWriteSnapshots[key].guests=guests;
      optionsFor('guest-star-remove-choice','Válassz vendéghelyet',guests.map(r=>[r.slotId,'Vendéghely '+r.slotId+' · Twitch ID: '+r.userId]));
      setState('guest-star-remove-state',!guestScopeAllowed()?'Hiányzó Twitch-írási engedély: '+guestWriteScope:guests.length?'Válaszd ki az eltávolítandó vendéget.':'Nincs eltávolítható vendég.');
    }
    if(key==='guest-star-invites'){
      optionsFor('guest-star-invite-choice','Válassz függő meghívást',value.invites.map(r=>[r.userId,'Twitch ID: '+r.userId+' · '+date(r.invitedAt)]));
      setState('guest-star-invite-write-state',!guestScopeAllowed()?'Hiányzó Twitch-írási engedély: '+guestWriteScope:value.invites.length?'Válaszd ki a visszavonandó meghívást.':'Nincs visszavonható meghívás.');
    }
    if(key==='installed-extensions'||key==='active-extensions')prepareExtensionWrite();
    if(key==='guest-star-settings'){$('guest-star-moderator-live').checked=value.isModeratorSendLiveEnabled;$('guest-star-browser-audio').checked=value.isBrowserSourceAudioEnabled;$('guest-star-slot-count').value=String(value.slotCount);$('guest-star-layout').value=value.groupLayout;setState('guest-star-settings-write-state',guestScopeAllowed()?'Igazolt beállítások. Változtass meg egy mezőt és erősítsd meg.':'Hiányzó Twitch-írási engedély: '+guestWriteScope);}
    if(key==='guest-star-session')setState('guest-star-session-write-state',guestScopeAllowed()?(value===null?'A Twitch nem jelez munkamenetet. A létrehozás külön jóváhagyást igényel.':'Aktuális munkamenet igazolt. A befejezés külön jóváhagyást igényel.'):'Hiányzó Twitch-írási engedély: '+guestWriteScope);
  }
  function settingsDiff(){if(!writeFresh('guest-star-settings')||!guestScopeAllowed())return null;const number=$('guest-star-slot-count').value,layout=$('guest-star-layout').value;
    if(!/^[1-6]$/u.test(number)||!['TILED','SCREENSHARE'].includes(layout))return null;
    const next={isModeratorSendLiveEnabled:$('guest-star-moderator-live').checked===true,slotCount:Number(number),isBrowserSourceAudioEnabled:$('guest-star-browser-audio').checked===true,groupLayout:layout},expected=nativeWriteSnapshots['guest-star-settings'].value;return Object.fromEntries(guestSettingsFields.filter(k=>next[k]!==expected[k]).map(k=>[k,next[k]]));
  }
  function guestRemovalChoice(invite){
    const key=invite?'guest-star-invites':'guest-star-session';
    if(!writeFresh(key)||!guestScopeAllowed())return null;
    const snap=nativeWriteSnapshots[key];
    return invite?snap.value.invites.find(r=>r.userId===$('guest-star-invite-choice').value)||null:(snap.guests||[]).find(r=>r.slotId===$('guest-star-remove-choice').value)||null;
  }
  function syncNativeWrites(){
    const open=nativeWriteEnabled&&$('extra-read-tab').getAttribute('aria-selected')==='true',base=open&&!busy;
    const active=base&&writeFresh('active-extensions')&&extensionScopeAllowed(),slot=active?activeChoice():null;
    const settings=base&&writeFresh('guest-star-settings')&&guestScopeAllowed(),diff=settings?settingsDiff():null,session=base&&writeFresh('guest-star-session')&&guestScopeAllowed();
    $('extension-write-fields').disabled=!active;$('extension-write-slot').disabled=!active;$('extension-write-replacement').disabled=!slot||!replacementChoices(slot).length;$('extension-deactivate-submit').disabled=!slot;$('extension-replace-submit').disabled=!slot||!replacementChoice(slot);
    $('guest-star-settings-write-fields').disabled=!settings;for(const id of nativeWriteIds.slice(4,8))$(id).disabled=!settings;$('guest-star-settings-submit').disabled=!diff||!Object.keys(diff).length;
    $('guest-star-session-write-fields').disabled=!session;$('guest-star-create-submit').disabled=!session||nativeWriteSnapshots['guest-star-session'].value!==null;$('guest-star-end-submit').disabled=!session||nativeWriteSnapshots['guest-star-session'].value===null;
    const slotReady=session&&!!nativeWriteSnapshots['guest-star-session'].guests?.length,inviteReady=base&&writeFresh('guest-star-invites')&&guestScopeAllowed()&&!!nativeWriteSnapshots['guest-star-invites'].value.invites.length;
    $('guest-star-remove-choice').disabled=!slotReady;$('guest-star-reinvite').disabled=!slotReady||!guestRemovalChoice(false);$('guest-star-remove-submit').disabled=!slotReady||!guestRemovalChoice(false);
    $('guest-star-invite-choice').disabled=!inviteReady;$('guest-star-invite-submit').disabled=!inviteReady||!guestRemovalChoice(true);
    syncGuestPlacement(base);
  }
  async function sendNativeWrite(path,body,record,required,state,description,create=false,deadline=0){
    if(busy||!nativeWriteEnabled||$('extra-read-tab').getAttribute('aria-selected')!=='true'||!sameAccount(record,verifiedRecord)||!hasScope(record.scopes,required))return;
    if(!window.confirm(description+'\nSaját csatorna: '+record.connection.account.name+'\nA Twitch-en közben külső változás történhet. Biztosan jóváhagyod?'))return;
    if(Date.now()>deadline){closeNativeReads();setState(state,'Az igazolt adat lejárt. Kérj új lekérést.','error');syncControls();return;}
    const observed=begin();clear();const observedNative=nativeReadEpoch,stale=()=>observed!==epoch||observedNative!==nativeReadEpoch;
    noData('A módosítás után új lekérés szükséges.');setState('connection-state','A kapcsolatot új lekéréssel ellenőrizd.');setState(state,'A saját kapcsolat ismételt ellenőrzése…');
    try{
      const current=normalizeConnection(await get('connection'));if(stale())return;if(Date.now()>deadline)throw Error('connection');if(!sameAccount(record,current)||!hasScope(current.scopes,required))throw Error('connection');
      setState(state,'A megerősített módosítás folyamatban…');
      const response=await fetch('/api/integrations/twitch/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({confirmed:true,expectedBroadcasterId:record.connection.account.id,...body}),signal:AbortSignal.timeout(path==='guest-star-update'?22000:14000)}),answer=await response.json().catch(()=>null);if(stale())return;
      if(!response.ok||answer?.ok!==true||answer.data?.ok!==true)throw Error('unconfirmed');
      setState(state,create?'A Twitch visszaigazolta a létrehozási kérést. Ez nem igazol tartós munkamenetet vagy élő adást. Kérj új munkamenet-lekérést.':'A Twitch visszaigazolta a műveletet. Kérj új lekérést; nincs automatikus ismétlés.','ready');setState('twitch-status','Módosítás visszaigazolva. Kérj új lekérést.','ready');
    }catch(e){if(stale())return;setState(state,e instanceof Error&&e.message==='connection'?'A saját kapcsolat vagy engedély megváltozott. Nem küldtünk módosítást.':'A művelet eredménye nem igazolható. Ne ismételd meg ellenőrzés nélkül; kérj új lekérést.','error');setState('twitch-status','Kérj új lekérést az állapot ellenőrzésére.','warning');}
    finally{finish(observed);}
  }
  function extensionWrite(type){if(!nativeWriteEnabled||busy)return;const slot=activeChoice(),replacement=type==='replace'?replacementChoice(slot):null;
    if(!slot||!['deactivate','replace'].includes(type)||type==='replace'&&!replacement)return;
    const expected={id:slot.id,version:slot.version,...(slot.kind==='component'?{x:slot.x,y:slot.y}:{})},operation=type==='replace'?{type,id:replacement.id,version:replacement.version}:{type};
    return sendNativeWrite('extension-update',{action:'update-extension',update:{kind:slot.kind,slot:slot.slot,expected,operation}},verifiedRecord,extensionWriteScopes,'extension-write-state',extensionTypes[slot.kind]+' · '+slot.slot+'. hely: '+slot.name+' · '+slot.version+(replacement?' cseréje erre: '+replacement.name+' · '+replacement.version:' kikapcsolása'),false,Math.min(nativeWriteSnapshots['active-extensions'].at,replacement?nativeWriteSnapshots['installed-extensions'].at:Infinity)+snapshotAgeMs);
  }
  function guestSettingsWrite(){if(!nativeWriteEnabled||busy)return;const diff=settingsDiff();if(!diff||!Object.keys(diff).length)return;const expectedSettings=nativeWriteSnapshots['guest-star-settings'].value,labels={isModeratorSendLiveEnabled:'Moderátor élőbe kapcsolhat vendéget',slotCount:'Vendéghelyek száma',isBrowserSourceAudioEnabled:'Böngészőforrás hangja',groupLayout:'Elrendezés'};
    return sendNativeWrite('guest-star-update',{action:'update-settings',expectedSettings,...diff},verifiedRecord,[guestWriteScope],'guest-star-settings-write-state','Stream Together beállítások módosítása:\n'+Object.entries(diff).map(([k,v])=>labels[k]+': '+(typeof v==='boolean'?yesNo(v):v)).join('\n'),false,nativeWriteSnapshots['guest-star-settings'].at+snapshotAgeMs);
  }
  function guestSessionWrite(create){if(!nativeWriteEnabled||busy||!writeFresh('guest-star-session')||!guestScopeAllowed())return;const id=nativeWriteSnapshots['guest-star-session'].value;if(create?id!==null:id===null)return;
    return sendNativeWrite('guest-star-update',{action:create?'create-session':'end-session',expectedSessionId:id},verifiedRecord,[guestWriteScope],'guest-star-session-write-state',create?'Új Stream Together munkamenet létrehozása; a Twitch felületén jelen kell lenned a hívásban, különben a munkamenet akár azonnal véget érhet.':'A jelenleg igazolt Stream Together munkamenet befejezése; ez érintheti a benne lévő résztvevőket.',create,nativeWriteSnapshots['guest-star-session'].at+snapshotAgeMs);
  }
  function guestRemovalWrite(invite){
    if(!nativeWriteEnabled||busy)return;
    const row=guestRemovalChoice(invite);if(!row)return;
    const snap=nativeWriteSnapshots[invite?'guest-star-invites':'guest-star-session'];
    const expectedSessionId=invite?snap.value.sessionId:snap.value;
    if(!guestSessionId(expectedSessionId))return;
    const reinvite=!invite&&$('guest-star-reinvite').checked===true;
    const body=invite?{action:'delete-invite',expectedSessionId,guestId:row.userId,expectedInvitedAt:row.invitedAt}:{action:'delete-slot',expectedSessionId,guestId:row.userId,slotId:row.slotId,expectedAssignedAt:row.assignedAt,shouldReinviteGuest:reinvite};
    return sendNativeWrite('guest-star-update',body,snap.record,[guestWriteScope],invite?'guest-star-invite-write-state':'guest-star-remove-state',invite?'Függő meghívás visszavonása · Twitch ID: '+row.userId:'Vendég eltávolítása a(z) '+row.slotId+'. helyről · Twitch ID: '+row.userId+' · '+(reinvite?'Új meghívót küld a Twitch.':'Nem küld új meghívót.'),false,snap.at+snapshotAgeMs);
  }
  const guestMediaLabels={isAudioEnabled:'Hang engedélyezése',isVideoEnabled:'Videó engedélyezése',isLive:'Élő megjelenés'};
  const guestOccupant=row=>({guestId:row.userId,assignedAt:row.assignedAt});
  function placementContext(){
    if(!writeFresh('guest-star-session')||!guestScopeAllowed())return null;
    const snap=nativeWriteSnapshots['guest-star-session'];
    if(!guestSessionId(snap.value))return null;
    const guests=snap.guests||[],capacity=writeFresh('guest-star-settings')?nativeWriteSnapshots['guest-star-settings'].value.slotCount:0;
    const source=guests.find(r=>r.slotId===$('guest-place-source').value)||null;
    const target=$('guest-place-destination').value,guestId=$('guest-place-user').value.trim(),field=$('guest-place-media').value;
    const validGuest=userId(guestId)&&guestId!==snap.record.connection.account.id&&!guests.some(r=>r.userId===guestId);
    const destination=guests.find(r=>r.slotId===target)||null,validTarget=/^[1-6]$/u.test(target)&&Number(target)<=capacity;
    return {snap,guests,capacity,source,target,guestId,field,validGuest,destination,validTarget};
  }
  function syncGuestPlacement(base){
    const c=placementContext(),active=base&&!!c;
    optionsFor('guest-place-source','Válassz vendéget',(c?.guests||[]).map(r=>[r.slotId,'Vendéghely '+r.slotId+' · '+r.userId]),$('guest-place-source').value);
    const destinations=Array.from({length:c?.capacity||0},(_,i)=>{const slot=String(i+1),row=c.guests.find(r=>r.slotId===slot);return [slot,'Hely '+slot+' · '+(row?'foglalt: '+row.userId:'szabad')];});
    optionsFor('guest-place-destination','Válassz célhelyet',destinations,$('guest-place-destination').value);
    const v=placementContext();
    $('guest-place-user').disabled=!active;$('guest-place-source').disabled=!active||!v?.guests.length;$('guest-place-destination').disabled=!active||!v?.capacity;
    $('guest-place-media').disabled=!active||!v?.source;
    $('guest-place-send').disabled=!active||!v?.validGuest;
    $('guest-place-assign').disabled=!active||!v?.validGuest||!v?.validTarget||!!v?.destination;
    $('guest-place-move').disabled=!active||!v?.source||!v?.validTarget||v.source.slotId===v.target||Math.max(Number(v.source.slotId),Number(v.target))>5||Number(v.source.slotId)>v.capacity;
    $('guest-place-toggle').disabled=!active||!v?.source||!Object.hasOwn(guestMediaLabels,v.field);
    $('guest-place-toggle').textContent=v?.source&&Object.hasOwn(guestMediaLabels,v.field)?guestMediaLabels[v.field]+': '+(v.source[v.field]?'kikapcsolás':'bekapcsolás'):'Kiválasztott állapot váltása';
  }
  function guestPlacementWrite(action){
    if(busy||!nativeWriteEnabled)return;const c=placementContext();if(!c)return;
    const {snap,source,destination,target,guestId,field,validGuest,validTarget,capacity}=c;
    let body={action,expectedSessionId:snap.value},description='',deadline=snap.at+snapshotAgeMs;
    if(action==='send-invite'&&validGuest){body.guestId=guestId;description='Meghívás küldése · Twitch ID: '+guestId;}
    else if(action==='assign-slot'&&validGuest&&validTarget&&!destination){Object.assign(body,{guestId,slotId:target,expectedSlotCount:capacity});description='Vendéghely kiosztása · Twitch ID: '+guestId+' · '+target+'. hely. A vendégnek a Twitch felületén jeleznie kell, hogy kész a csatlakozásra.';deadline=Math.min(deadline,nativeWriteSnapshots['guest-star-settings'].at+snapshotAgeMs);}
    else if(action==='move-slot'&&source&&validTarget&&source.slotId!==target&&Math.max(Number(source.slotId),Number(target))<=Math.min(5,capacity)){
      Object.assign(body,{sourceSlotId:source.slotId,destinationSlotId:target,expectedSource:guestOccupant(source),expectedDestination:destination?guestOccupant(destination):null,expectedSlotCount:capacity});
      description='Vendég '+source.userId+' áthelyezése: '+source.slotId+' → '+target+(destination?' · helycsere a(z) '+destination.userId+' vendéggel':' · szabad helyre');deadline=Math.min(deadline,nativeWriteSnapshots['guest-star-settings'].at+snapshotAgeMs);
    }else if(action==='update-slot-settings'&&source&&Object.hasOwn(guestMediaLabels,field)){
      Object.assign(body,{slotId:source.slotId,expectedSource:guestOccupant(source),field,expectedValue:source[field]});
      description='Vendég '+source.userId+' · '+guestMediaLabels[field]+': '+(source[field]?'kikapcsolás':'bekapcsolás')+'. A vendég saját eszközbeállításait nem írja felül.';
    }else return;
    return sendNativeWrite('guest-star-update',body,snap.record,[guestWriteScope],'guest-place-state',description,false,deadline);
  }
  function bindNativeWrites(){for(const id of ['extension-write-panel','guest-star-settings-write-panel','guest-star-session-write-panel','guest-star-removal-panel','guest-star-invite-write-panel','guest-place-panel'])$(id).hidden=!nativeWriteEnabled;
    if(nativeWriteEnabled){$('extension-write-slot').addEventListener('change',()=>{updateReplacementOptions();syncControls();});$('extension-write-replacement').addEventListener('change',syncControls);$('extension-deactivate-submit').addEventListener('click',()=>extensionWrite('deactivate'));$('extension-replace-submit').addEventListener('click',()=>extensionWrite('replace'));for(const id of nativeWriteIds.slice(4,8))$(id).addEventListener('change',syncControls);$('guest-star-settings-submit').addEventListener('click',guestSettingsWrite);$('guest-star-create-submit').addEventListener('click',()=>guestSessionWrite(true));$('guest-star-end-submit').addEventListener('click',()=>guestSessionWrite(false));$('guest-star-remove-choice').addEventListener('change',()=>{$('guest-star-reinvite').checked=false;syncControls();});$('guest-star-invite-choice').addEventListener('change',syncControls);$('guest-star-remove-submit').addEventListener('click',()=>guestRemovalWrite(false));$('guest-star-invite-submit').addEventListener('click',()=>guestRemovalWrite(true));for(const id of ['guest-place-user','guest-place-source','guest-place-destination','guest-place-media'])$(id).addEventListener('change',syncControls);$('guest-place-user').addEventListener('input',syncControls);for(const [id,action] of [['guest-place-send','send-invite'],['guest-place-assign','assign-slot'],['guest-place-move','move-slot'],['guest-place-toggle','update-slot-settings']])$(id).addEventListener('click',()=>guestPlacementWrite(action));}
    resetNativeWrite();
  }
  const consentOptions=[['channel:manage:broadcast','Adásbeállítások (írási jogosultságot is biztosít)'],['moderator:read:followers','Követők'],['channel:read:subscriptions','Feliratkozók'],['channel:read:goals','Célok'],['channel:read:ads','Reklámütemezés'],['channel:read:polls','Szavazások'],['channel:read:predictions','Tippek'],['channel:read:redemptions','Csatornapontos jutalmak'],['moderator:read:chat_settings','Chatbeállítások'],['moderator:read:chatters','Chat résztvevői'],['moderator:read:automod_settings','AutoMod'],['moderator:read:shield_mode','Shield Mode'],['moderation:read',extraReadEnabled?'Moderátorok, tiltások és AutoMod próba':'Moderátorok és tiltások'],['moderator:read:blocked_terms','Letiltott kifejezések'],['moderator:read:unban_requests','Feloldási kérelmek'],['channel:read:vips','VIP-tagok']];
  if(extraReadEnabled)consentOptions.push(['moderator:read:chat_messages','Kitűzött chatüzenet olvasása'],['channel:read:editors','Csatornaszerkesztők listája'],['user:read:emotes','Saját fiók emote-jai'],['user:read:broadcast','Saját adásmarkerek és telepített bővítmények (csak olvasás)'],['channel:read:guest_star','Saját Stream Together beállítások, munkamenet és meghívások (csak olvasás, béta)'],['user:read:blocked_users','Saját fiók blokklistája (csak olvasás)'],['user:read:follows','Követett csatornák és élő adások (csak olvasás)'],['user:read:moderated_channels','Moderátori csatornák (csak olvasás)'],['bits:read','Bits ranglista és Power-upok'],['channel:read:charity','Aktív jótékonysági kampány és adományösszegek'],['channel:read:hype_train','Hype Train állapot']);
  if(interactionWriteEnabled)consentOptions.push([pollScope,'Szavazás kezelése (írási jogosultság)'],[predictionScope,'Tippek kezelése (írási jogosultság)']);
  if(pointsWriteEnabled)consentOptions.push([pointsScope,'Csatornapontos jutalmak és beváltások kezelése (írási jogosultság)']);
  if(nativeWriteEnabled)consentOptions.push(['user:manage:blocked_users','Saját személyes Twitch-blokklista kezelése (írási jogosultság)'],['channel:manage:power_ups','Saját Bits Power-upok kezelése (írási jogosultság, béta)'],['channel:manage:extensions','Aktív saját bővítmény cseréje vagy kikapcsolása (írási jogosultság)'],[guestWriteScope,'Saját Stream Together beállítások és munkamenet kezelése (írási jogosultság, béta)']);
  if(nativeSettingsEnabled)consentOptions.push([scheduleScope,'Műsorrend módosítása (írási jogosultság)'],[chatSettingsScope,'Chatbeállítás módosítása (írási jogosultság)']);
  if(moderationWriteEnabled)consentOptions.push([modScopes.ban,'Tiltások kezelése'],[modScopes.automod,'AutoMod módosítása'],[modScopes.shield,'Shield Mode módosítása'],[modScopes.warn,'Figyelmeztetések küldése'],[modScopes.terms,'Letiltott kifejezések kezelése'],[modScopes.unban,'Feloldási kérelmek elbírálása'],[modScopes.moderators,'Moderátorok kezelése'],[modScopes.vips,'VIP-tagok kezelése']);
  if(reviewEnabled)consentOptions.push([reviewScope,'Visszatartott AutoMod-üzenetek kézi elbírálása (privát szöveg és írási jogosultság)']);
  if(suspiciousEnabled)consentOptions.push([suspiciousScope,'Gyanús felhasználók kézi státuszkezelése (megfigyelés, korlátozás, eltávolítás)']);
  if(extraReadEnabled)consentOptions.push(['user:read:subscriptions','Saját fiók feliratkozásának ellenőrzése egy célcsatornán']);
  if(accountWriteEnabled)consentOptions.push([accountWriteScopes['chat-color'],'Saját felhasználónév chat-színe (írási jogosultság)'],[accountWriteScopes['own-profile'],'Saját nyilvános Twitch-profil leírása (írási jogosultság)']);
  if(chatWriteEnabled)consentOptions.push([chatWriteScopes.send,'Chatüzenet küldése'],[chatWriteScopes.pin,chatDeleteEnabled?'Chatüzenet kitűzése és törlése':'Chatüzenet kitűzése'],[chatWriteScopes.announcement,'Chatbejelentés küldése']);
  if(extraReadEnabled&&mediaWriteEnabled)consentOptions.push(['channel:manage:videos','Saját Twitch-videó végleges törlése (írási jogosultság)']);
  if(raidEnabled)consentOptions.push([raidScope,'Raid indítása és függő raid leállítása (nézőket érintő írási művelet)']);
  if(shoutoutEnabled)consentOptions.push([shoutoutScope,'Másik csatorna ajánlása (Shoutout; nyilvános írási művelet)']);
  if(extraReadEnabled&&chatWriteEnabled)consentOptions.push(['user:manage:whispers','Saját fiók privát Twitch-üzenete (kézi, egyedi küldés)']);
  if(mediaWriteEnabled)consentOptions.push([mediaScopes.snooze,'Reklám halasztása'],[mediaScopes.commercial,'Reklám indítása'],[mediaScopes.clip,'Élő klip létrehozása'],[mediaScopes.vod,'Klip létrehozása archív adásból']);
  if(main.dataset.managedChatbot==='enabled'){consentOptions.push(['channel:bot','Saját chatbot']);if(!moderationWriteEnabled)consentOptions.push([modScopes.moderators,'Moderátorok kezelése (írási jogosultság)']);}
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
    if(!selected.length||!moderationWriteEnabled&&selected.every(s=>s==='channel:manage:moderators')){setState('twitch-oauth-state','Válassz legalább egy Twitch Management hozzáférést vagy a saját chatbot engedélyét.','error');return;}
    if(!window.confirm('Tovább a Twitch engedélyezési oldalára? A kiválasztott és a korábban rögzített hozzáférések jóváhagyását kéred.'))return;
    const url=new URL('/api/integrations/twitch/connect',window.location.origin);url.searchParams.set('preset','custom');url.searchParams.set('purpose','management');for(const scope of selected)url.searchParams.append('scope',scope);
    const observedEpoch=begin();clear();try{window.location.assign(url.pathname+url.search);}catch{finish(observedEpoch);setState('twitch-oauth-state','Az engedélyezési oldal nem nyitható meg. Kérj új kapcsolatellenőrzést.','error');}
  }
  if(typeof window.mountTwitchWhisperManagement==='function')window.mountTwitchWhisperManagement($('whisper-management'),{enabled:extraReadEnabled&&chatWriteEnabled});
  if(typeof window.mountTwitchAuthorizationDiagnostic==='function')window.mountTwitchAuthorizationDiagnostic($('authorization-diagnostic'),{enabled:extraReadEnabled});
  if(typeof window.mountTwitchVodDeleteManagement==='function')window.mountTwitchVodDeleteManagement($('vod-delete-management'),{enabled:extraReadEnabled&&mediaWriteEnabled});
  if(typeof window.mountTwitchAccountBlockManagement==='function')window.mountTwitchAccountBlockManagement($('account-block-management'),{enabled:nativeWriteEnabled});
  if(typeof window.mountTwitchPowerUpManagement==='function')window.mountTwitchPowerUpManagement($('power-up-management'),{enabled:nativeWriteEnabled});
  $('extra-read-tab').hidden=!extraReadEnabled;$('pinned-write-panel').hidden=!pinnedWriteEnabled;for(const [id,action] of [['pinned-update','update-pin'],['pinned-unpin','unpin'],['pinned-delete','delete-message']])$(id).addEventListener('click',()=>pinnedWrite(action));
  const tabs=[...document.querySelectorAll('[role="tab"]')].filter(tab=>tab.getAttribute('aria-controls')!=='extra-read-panel'||extraReadEnabled);
  function select(index,focus=false){for(const [id] of createDialogs)if($(id+'-dialog').open)dismissCreate(id,true);if(extraReadEnabled&&tabs[index].getAttribute('aria-controls')!=='extra-read-panel'&&$('extra-read-tab').getAttribute('aria-selected')==='true')closeNativeReads();if(tabs[index].getAttribute('aria-controls')!=='moderation-panel'){if(reviewEnabled){resetAutoModReview('A privát nézet bezárva. Kérj új lekérést.');syncAutoModReviewControls();}if(suspiciousEnabled){resetSuspicious();syncSuspiciousControls();}}tabs.forEach((tab,i)=>{const current=i===index;tab.setAttribute('aria-selected',String(current));tab.tabIndex=current?0:-1;$(tab.getAttribute('aria-controls')).hidden=!current;});if(focus)tabs[index].focus();syncNativeWrites();}
  tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>select(i));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(next,true);});});
  $('chatbot-link').hidden=main.dataset.managedChatbot!=='enabled';
  for(const key of ['moderation-target','moderation-controls','moderation-bans','moderators','vips','blocked-terms','unban-requests'])$(key+(key==='moderation-target'?'-panel':'-write-panel')).hidden=!moderationWriteEnabled;
  $('polls-write-panel').hidden=!interactionWriteEnabled;$('predictions-write-panel').hidden=!interactionWriteEnabled;$('channel-points-write-panel').hidden=!pointsWriteEnabled;
  $('chat-write-panel').hidden=!chatWriteEnabled;for(const id of ['ads-write-panel','media-live-panel','vod-clip-panel'])$(id).hidden=!mediaWriteEnabled;
  $('schedule-write-panel').hidden=!nativeSettingsEnabled;$('chat-settings-write-panel').hidden=!nativeSettingsEnabled;
  $('broadcast-write-panel').hidden=!writeEnabled;$('twitch-oauth-panel').hidden=!oauthEnabled;$('twitch-oauth-unavailable').hidden=oauthEnabled;
  for(const key of Object.keys(tools)){$(key+'-refresh').addEventListener('click',()=>readTool(key));if(tools[key][2])$(key+'-next').addEventListener('click',()=>{if(extraCursor.has(key))return readTool(key,extraCursor.get(key));});}
  $('clip-download-select').addEventListener('change',()=>{$('clip-download-items').replaceChildren();setState('clip-download-state','Kérj linkeket a kiválasztott kliphez.');syncControls();});$('clip-download-submit').addEventListener('click',readClipDownload);resetClipDownload();
  for(const field of ['title','tags'])$('broadcast-'+field+'-form').addEventListener('submit',e=>{e.preventDefault();return writeBroadcast(field);});
  $('twitch-oauth-form').addEventListener('submit',e=>{e.preventDefault();return startConsent();});bindNativeSettings();bindNativeWrites();bindInteractions();bindModeration();bindChatMedia();bindAutoModCheck();bindAutoModReview();bindPolicy();bindAccountCatalog();bindShoutout();bindRaid();bindSuspicious();bindChatDelete();bindCreateDialogs();syncControls();
  refresh.addEventListener('click',load);
  // Prevent a cached private snapshot from appearing before the restored
  // document checks its session. Incrementing the epoch also fences late reads.
  window.addEventListener('pagehide',()=>{epoch++;busy=true;main.hidden=true;main.inert=true;clear();});
  window.addEventListener('pageshow',event=>{if(!event.persisted)return;epoch++;busy=false;clear();main.hidden=false;main.inert=false;setState('connection-state','A munkamenetet új lekéréssel ellenőrizd.');noData('Az előző munkamenet adatai nem jeleníthetők meg.');setState('twitch-status','Kérj új lekérést a saját kapcsolat ellenőrzéséhez.');});
  // Deliberately no load() here: every provider read starts from explicit UI action.
})();
