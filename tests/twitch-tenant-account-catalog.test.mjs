import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {tenantTwitchOAuthScopesAllowed} from '../src/core/twitch-tenant-oauth-policy.ts';
// Import route only after deny-by-default network interception. No live provider calls.
const originalFetch=globalThis.fetch;let mockFetch=null;
globalThis.fetch=(...args)=>{if(!mockFetch)throw Error('Unmocked network forbidden');return mockFetch(...args);};
const {socialProviderRoute}=await import('../src/routes/integrations/social.ts');
after(()=>{globalThis.fetch=originalFetch;});
const A='site-default',B='site-other',OA='https://creator.test',OB='https://other.test',SCOPES=['user:read:subscriptions','user:manage:chat_color','user:edit','user:manage:blocked_users','channel:manage:videos'];
const KEY='synthetic-key',CLIENT='synthetic-client',SECRET='synthetic-secret',TARGET='9001';
const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY'];
const enabled=Object.fromEntries(flags.map(f=>[f,'enabled']));
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('site-default','Creator A','active'),('site-other','Creator B','active');
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('creator.test','site-default','verified','2026-01-01'),('other.test','site-other','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('viewer','viewer@test','Viewer','admin',1);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('a','site-default','admin','active'),('b','site-other','admin','active'),('viewer','site-other','viewer','active');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
 access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);`);
 const tokens={a:generateTenantSessionToken(),b:generateTenantSessionToken(),viewer:generateTenantSessionToken()};
 for(const [actor,site,origin,channel] of [['a',A,OA,'100'],['b',B,OB,'101'],['viewer',B,OB,null]]){
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hashTenantSessionToken(tokens[actor],site,new Request(origin)),actor,'2999-01-01T00:00:00Z');
  if(channel){const at=await encryptTwitchToken(KEY,'token-'+channel),rt=await encryptTwitchToken(KEY,'refresh-'+channel);
   db.prepare(`INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`).run('link-'+channel,site,actor,channel,'creator_'+channel,at.ciphertext,at.iv,rt.ciphertext,rt.iv,JSON.stringify(SCOPES),new Date(Date.now()+3600000).toISOString(),new Date().toISOString());}
 }
 const calls=[],blocks={'100':false,'101':true},videos=Object.fromEntries(['100','101'].map(ch=>[ch,{id:'7001',user_id:ch,title:'VOD '+ch+' <img src=x>',created_at:'2025-01-02T03:04:05Z',view_count:12,thumbnail_url:'https://static-cdn.jtvnw.net/test.jpg',type:'archive',duration:'1h2m3s'}])),colors={'100':'#0000FF','101':'#008000'},descriptions={'100':'A <img src=x>','101':'B description'};let readHook,writeHook,auditHook,epochHook,mode='ok',expectedChannel='101',sessionCounter=0,native=false;
 const nativeState=Object.fromEntries(['100','101'].map(ch=>[ch,{
  slots:{panel:{'1':{active:true,id:'same-extension',version:'1.0',name:'Name '+ch},'2':{active:false},'3':{active:false}},overlay:{'1':{active:false}},component:{'1':{active:true,id:'same-component',version:'1.0',name:'Component '+ch,x:12,y:34},'2':{active:false},'3':{active:false}}},
  settings:{is_moderator_send_live_enabled:ch==='100',slot_count:4,is_browser_source_audio_enabled:ch==='101',group_layout:'TILED',browser_source_token:'PRIVATE_BROWSER_SOURCE'},session:'same-session'
 }]));
 const powerRows=Object.fromEntries(['100','101'].map(ch=>[ch,[powerProvider(ch,'same-power','Power '+ch),powerProvider(ch,'external-power','External '+ch)]]));
 const sessionRow=(ch,id)=>{const media={is_host_enabled:true,is_guest_enabled:ch==='100',is_available:true};return{id,guests:[{slot_id:'0',user_id:mode==='foreign-host'||mode==='foreign-write'?'999':ch,is_live:ch==='100',volume:100,assigned_at:'2026-01-01T10:00:00Z',audio:media,video:media,private_join_url:'PRIVATE_JOIN_URL'}],private_token:'PRIVATE_SESSION_TOKEN'};};
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...v){params=v;return this;},async first(){const row=stmt.get(...params)??null;if(sql.includes(' AS sessionValid')){const h=epochHook;epochHook=null;h?.();}return row;},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(statements){if(mode==='audit-fail')throw Error('private db failure');const r=await Promise.all(statements.map(s=>s.run()));const h=auditHook;auditHook=null;h?.();return r;}};
 const env={...enabled,DB,SITE_HOST_BINDINGS:JSON.stringify({'creator.test':A,'other.test':B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:SECRET,TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
 mockFetch=async(input,init={})=>{
  const u=new URL(String(input)),method=init.method??'GET',ch=expectedChannel,title='Name '+ch+' <img src=x>',q=Object.fromEntries(u.searchParams);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'){
   assert.equal(method,'POST');assert.equal(init.redirect,'manual');assert.deepEqual(Object.fromEntries(init.body),{client_id:CLIENT,client_secret:SECRET,grant_type:'client_credentials'});
   calls.push({path:u.pathname,method,q,ch});if(mode==='auth-token-fail')return Response.json({message:'PRIVATE_APP_SECRET'},{status:503});
   return Response.json({access_token:'app-token',token_type:'bearer',expires_in:3600});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/authorization/users'){
   assert.equal(method,'GET');assert.equal(init.headers.Authorization,'Bearer app-token');assert.deepEqual(q,{user_id:ch});calls.push({path:u.pathname,method,q,ch});const h=readHook;readHook=null;h?.();
   if(mode==='auth-oversized')return new Response('x'.repeat(70_000),{status:200});
   const has=mode!=='auth-ungranted';
   return Response.json({data:[{user_id:mode==='auth-foreign'?'999':ch,has_authorized:has,scopes:has?(mode==='auth-malformed'?['bad scope']:['user:read:subscriptions','channel:manage:videos','user:read:email','user:read:subscriptions']):[],user_name:'PRIVATE_APP_USER',user_login:'PRIVATE_APP_LOGIN'}]});
  }
  const payload=init.body===undefined?undefined:JSON.parse(init.body);
  calls.push({path:u.pathname,method,q,ch,...(payload===undefined?{}:{payload})});assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer token-'+ch);
  if(method!=='GET'){
   assert.ok(db.prepare('SELECT count(*) n FROM audit_log WHERE entity_id=?').get((ch==='100'?A:B)+':'+ch).n,'audit before effect');
   const h=writeHook;writeHook=null;h?.();if(mode==='lost')throw Error('private network');
   if(u.pathname==='/helix/whispers'){
    assert.equal(method,'POST');assert.deepEqual(q,{from_user_id:ch,to_user_id:TARGET});assert.deepEqual(Object.keys(payload),['message']);assert.equal(payload.message,'Private '+ch+' <img src=x>');
    if(mode==='whisper-denied')return Response.json({message:'PRIVATE_PROVIDER_RESPONSE'},{status:403});
    return new Response(null,{status:204});
   }
   if(u.pathname==='/helix/videos'){
    assert.equal(method,'DELETE');assert.deepEqual(q,{id:'7001'});assert.ok(videos[ch]);if(mode!=='vod-no-effect')videos[ch]=null;return Response.json({data:[mode==='vod-wrong-delete'?'7002':'7001']});
   }
   if(u.pathname==='/helix/users/blocks'){
    assert.deepEqual(q,{target_user_id:TARGET});assert.ok(['PUT','DELETE'].includes(method));if(mode!=='block-no-effect')blocks[ch]=method==='PUT';return new Response(null,{status:204});
   }
   if(u.pathname==='/helix/bits/custom_power_ups'){
    const rows=powerRows[ch];assert.equal(q.broadcaster_id,ch);assert.equal(q.only_manageable_rewards,undefined);if(method==='POST'){assert.deepEqual(q,{broadcaster_id:ch});const created=powerProvider(ch,'new-power',payload.title);applyPower(created,payload);rows.push(created);return Response.json({data:[mode==='foreign-write'?{...created,broadcaster_id:'999'}:created]});}
    const i=rows.findIndex(r=>r.id===q.id);assert.ok(i>=0&&q.id!=='external-power');assert.deepEqual(q,{broadcaster_id:ch,id:rows[i].id});if(method==='PATCH'){applyPower(rows[i],payload);return Response.json({data:[mode==='foreign-write'?{...rows[i],broadcaster_id:'999'}:rows[i]]});}assert.equal(method,'DELETE');rows.splice(i,1);return new Response(null,{status:204});
   }
   if(u.pathname==='/helix/users/extensions'){
    assert.equal(native,true);assert.equal(method,'PUT');assert.deepEqual(q,{});assert.deepEqual(Object.keys(payload),['data']);const [[kind,group]]=Object.entries(payload.data);assert.equal(Object.keys(payload.data).length,1);const [[slot,detail]]=Object.entries(group);assert.equal(Object.keys(group).length,1);
    const state=nativeState[ch];assert.equal(state.slots[kind][slot].active,true);state.slots[kind][slot]={...detail,...(detail.active?{name:title}:{})};
    return Response.json({data:mode==='malformed-write'?{}:state.slots,private:'PRIVATE_EXTENSION'});
   }
   if(u.pathname==='/helix/guest_star/channel_settings'){
    assert.equal(native,true);assert.equal(method,'PATCH');assert.deepEqual(q,{broadcaster_id:ch});assert.ok(Object.keys(payload).length);assert.ok(Object.keys(payload).every(k=>['is_moderator_send_live_enabled','slot_count','is_browser_source_audio_enabled','group_layout'].includes(k)));
    Object.assign(nativeState[ch].settings,payload);return new Response(null,{status:204});
   }
   if(u.pathname==='/helix/guest_star/session'){
    assert.equal(native,true);assert.equal(payload,undefined);const state=nativeState[ch];let id;
    if(method==='POST'){assert.deepEqual(q,{broadcaster_id:ch});assert.equal(state.session,null);id=state.session='same-new-session';}
    else {assert.equal(method,'DELETE');assert.deepEqual(q,{broadcaster_id:ch,session_id:state.session});id=state.session;state.session=null;}
    return Response.json({data:[sessionRow(ch,mode==='malformed-write'?'unexpected-session':id)]});
   }
   assert.equal(method,'PUT');
   if(u.pathname==='/helix/chat/color'){assert.deepEqual(q,{user_id:ch,color:'red'});colors[ch]='#FF0000';return new Response(null,{status:204});}
   assert.equal(u.pathname,'/helix/users');assert.deepEqual(q,{description:'New '+ch});descriptions[ch]=q.description;
   return Response.json({data:[{id:mode==='foreign-write'?'999':ch,description:mode==='wrong-description'?'wrong':q.description,email:'PRIVATE_EMAIL'}]});
  }
  assert.equal(method,'GET');const h=readHook;readHook=null;h?.();
  switch(u.pathname){
   case '/helix/bits/custom_power_ups':{
    assert.equal(q.broadcaster_id,ch);assert.equal(Object.keys(q).length,1+(q.only_manageable_rewards?1:0)+(q.id?1:0));if(q.only_manageable_rewards)assert.equal(q.only_manageable_rewards,'true');
    if(mode==='power-denied')return Response.json({message:'PRIVATE_POWER_TOKEN'},{status:403});let rows=powerRows[ch].filter(r=>(!q.only_manageable_rewards||r.id!=='external-power')&&(!q.id||r.id===q.id));if(q.id&&!rows.length)return Response.json({message:'PRIVATE_POWER_TOKEN'},{status:404});if(mode==='foreign')rows=rows.map(r=>({...r,broadcaster_id:'999'}));if(mode==='duplicate-power')rows=[rows[0],rows[0]];return Response.json({data:rows});
   }
   case '/helix/chat/color':assert.deepEqual(q,{user_id:ch});return Response.json({data:[{user_id:mode==='foreign'?'999':ch,user_name:title,color:colors[ch]}]});
   case '/helix/users':{
    if(q.login!==undefined){assert.ok(['friend','self','missing'].includes(q.login));assert.deepEqual(Object.keys(q),['login']);if(q.login==='missing')return Response.json({data:[]});
     return Response.json({data:[{id:q.login==='self'?ch:mode==='target-changed'?'9002':TARGET,login:q.login,display_name:'Friend '+ch,broadcaster_type:'',created_at:'2025-01-01T00:00:00Z',profile_image_url:'https://static-cdn.jtvnw.net/jtv_user_pictures/test.png',email:'PRIVATE_EMAIL'}]});}
    assert.deepEqual(q,{id:ch});return Response.json({data:[{id:mode==='foreign'?'999':ch,display_name:title,description:descriptions[ch],email:'PRIVATE_EMAIL',profile_image_url:'https://evil.test/image'}]});
   }
   case '/helix/videos':{
    assert.ok(['7001','7002'].includes(q.id));assert.deepEqual(Object.keys(q),['id']);const row=videos[ch];
    return Response.json({data:row&&row.id===q.id?[{...row,user_id:mode==='vod-foreign'?'999':row.user_id,title:mode==='vod-title-changed'?'New title':row.title}]:[],pagination:{}});
   }
   case '/helix/users/blocks':{
    assert.deepEqual(q,{broadcaster_id:ch,user_id:mode==='target-changed'?'9002':TARGET});
    const row={user_id:mode==='block-wrong-row'?'9002':TARGET,user_login:'friend',display_name:'Friend '+ch,private:'PRIVATE_BLOCK'};
    const data=mode==='block-wrong-row'||blocks[ch]?[row]:[];
    return Response.json({data:mode==='block-duplicate'?[row,row]:data,pagination:mode==='block-cursor'?{cursor:'opaque'}:{},private:'PRIVATE_BLOCK'});
   }
   case '/helix/chat/emotes/set':assert.deepEqual(q,{emote_set_id:'set-opaque:1'});return Response.json({data:[{id:'emote-1',name:title,emote_set_id:mode==='foreign'?'other':'set-opaque:1',emote_type:'subscriptions',format:['static'],theme_mode:['dark'],scale:['1.0'],owner_id:ch}]});
   case '/helix/games':assert.deepEqual(q,{id:'20'});return Response.json({data:[{id:mode==='foreign'?'99':'20',name:title,igdb_id:'111',box_art_url:'https://evil.test/img'}]});
   case '/helix/games/top':assert.deepEqual(q,{first:'20',...(q.after?{after:'opaque/'+ch+'=='}:{})});return Response.json({data:[{id:'20',name:title,igdb_id:'',box_art_url:'https://evil.test/img'}],pagination:q.after&&mode!=='same-cursor'?{}:{cursor:'opaque/'+ch+'=='}});
   case '/helix/search/channels':assert.deepEqual(q,{query:'friend query',first:'20',...(q.after?{after:'opaque/'+ch+'=='}:{})});return Response.json({data:[{id:TARGET,broadcaster_login:'friend',display_name:title,game_id:'20',game_name:'Game',is_live:false,title:'Current',started_at:''}],pagination:q.after&&mode!=='same-cursor'?{}:{cursor:'opaque/'+ch+'=='}});
   case '/helix/extensions/released':assert.deepEqual(q,{extension_id:'ext-public'});return Response.json({data:[{id:mode==='foreign'?'other':'ext-public',name:title,author_name:'Public author',version:'1.2.3',state:mode==='unreleased'?'Testing':'Released',summary:'Public summary',description:'Public description <img src=x>',bits_enabled:false,can_install:true,configuration_location:'hosted',has_chat_support:true,request_identity_link:false,subscriptions_support_level:'optional',viewer_url:'https://evil.test/script',private_email:'PRIVATE_EMAIL'}]});
   case '/helix/extensions/live':{
    assert.deepEqual(q,{extension_id:'ext-public',first:'20',...(q.after?{after:'opaque/'+ch+'=='}:{})});
    const row={broadcaster_id:TARGET,broadcaster_name:title,game_id:'20',game_name:'Game',title:'Current',owner_token:'PRIVATE_TOKEN'};
    return Response.json({data:mode==='duplicate-extension'?[row,row]:mode==='extension-empty'?[]:[row],pagination:mode==='extension-empty'||q.after&&mode!=='same-cursor'?'':'opaque/'+ch+'=='});
   }
   case '/helix/teams/channel':assert.deepEqual(q,{broadcaster_id:ch});return Response.json({data:[{broadcaster_id:mode==='foreign'?'999':ch,id:'30',team_name:'team',team_display_name:title,created_at:null,thumbnail_url:'https://evil.test/team',info:'PRIVATE_HTML'}]});
   case '/helix/teams':assert.deepEqual(q,{id:'30'});return Response.json({data:[{id:mode==='foreign'?'99':'30',team_name:'team',team_display_name:title,created_at:null,thumbnail_url:'https://evil.test/team',info:'PRIVATE_HTML',users:[]}]});
   case '/helix/subscriptions/user':assert.deepEqual(q,{broadcaster_id:TARGET,user_id:ch});if(mode==='no-sub')return Response.json({message:'private'}, {status:404});if(mode==='no-access')return Response.json({message:'private'}, {status:403});return Response.json({data:[{broadcaster_id:mode==='foreign'?'999':TARGET,broadcaster_login:'friend',broadcaster_name:title,tier:ch==='100'?'1000':'3000',is_gift:ch==='100',is_free_trial:ch==='100'}]});
   case '/helix/users/extensions/list':{
    assert.deepEqual(q,{});const ext={id:'same-extension',version:'1.0',name:title,can_activate:ch==='100',type:['panel'],private:'PRIVATE_EXTENSION'};
    if(mode==='malformed')return Response.json({data:[ext,ext]});if(mode==='provider-denied')return Response.json({message:'PRIVATE_EXTENSION'},{status:403});
    if(native)return Response.json({data:[{...ext,version:'2.0',can_activate:mode!=='cannot-activate'},{...ext,id:'different-id',version:'2.0',can_activate:true},{...ext,id:'same-component',version:'2.0',can_activate:true,type:['component']}]});
    return Response.json({data:[ext]});
   }
   case '/helix/users/extensions':{
    assert.deepEqual(q,{});if(native)return Response.json({data:nativeState[ch].slots});return Response.json({data:{panel:{'1':{id:'same-extension',version:'1.0',name:title,active:true,private:'PRIVATE_EXTENSION'},'2':{active:false,id:'foreign-hidden'}}}});
   }
   case '/helix/guest_star/channel_settings':assert.deepEqual(q,{broadcaster_id:ch,moderator_id:ch});return Response.json({data:[native?nativeState[ch].settings:{is_moderator_send_live_enabled:ch==='100',slot_count:4,is_browser_source_audio_enabled:ch==='101',group_layout:'TILED',browser_source_token:'PRIVATE_BROWSER_SOURCE'}]});
   case '/helix/guest_star/session':{
    assert.deepEqual(q,{broadcaster_id:ch,moderator_id:ch});sessionCounter++;const media={is_host_enabled:true,is_guest_enabled:ch==='100',is_available:true};
    if(native)return Response.json({data:nativeState[ch].session?[sessionRow(ch,nativeState[ch].session)]:[]});
    if(mode==='no-session')return Response.json({data:[]});
    return Response.json({data:[{id:mode==='session-drift'&&sessionCounter===2?'changed-session':'same-session',guests:[{slot_id:'0',user_id:mode==='foreign-host'?'999':ch,is_live:ch==='100',volume:100,assigned_at:'2026-01-01T10:00:00Z',audio:media,video:media,private_join_url:'PRIVATE_JOIN_URL'}],private_token:'PRIVATE_SESSION_TOKEN'}]});
   }
   case '/helix/guest_star/invites':assert.deepEqual(q,{broadcaster_id:ch,moderator_id:ch,session_id:'same-session'});return Response.json({data:[{user_id:'9001',invited_at:'2026-01-01T10:00:00Z',status:'INVITED',is_audio_enabled:ch==='100',is_video_enabled:true,is_audio_available:true,is_video_available:false,private_token:'PRIVATE_INVITE_TOKEN'}]});
   default:throw Error('Unexpected mocked provider request '+u.pathname);
  }
 };
 t.after(()=>{mockFetch=null;});
 const route=(path,{site=B,actor=site===A?'a':'b',origin=site===A?OA:OB,method='GET',headers={},body}={})=>{
  expectedChannel=site===A?'100':'101';const req=new Request(origin+'/api/integrations/twitch/'+path,{method,headers:{Cookie:'sanci9517_session='+tokens[actor],Origin:origin,'Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
  return socialProviderRoute(req,env,'twitch',path.split('?')[0],site);
 };
 const write=(action,body,opts={})=>route('account-update',{...opts,method:'POST',body:{confirmed:true,expectedBroadcasterId:opts.site===A?'100':'101',action,...body}});
 return{db,env,calls,route,write,blocks,videos,colors,descriptions,nativeState,powerRows,native(){native=true;},mode(v){mode=v;sessionCounter=0;},readHook(f){readHook=f;},epochHook(f){epochHook=f;},writeHook(f){writeHook=f;},auditHook(f){auditHook=f;},audit:()=>db.prepare('SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid').all(),effects:()=>calls.filter(c=>c.method!=='GET'&&c.path!=='/oauth2/token')};
}
const result=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get('Cache-Control'),'no-store');return body;};
const reads=['chat-color','own-profile','emote-sets&query=set-opaque%3A1','games&query=20','top-games','search-channels&query=friend%20query','channel-teams','team&query=30','check-subscription&query='+TARGET];
const p=kind=>'catalog-read?kind='+kind;
test('all nine tenant catalog views fence exact actor and bounded public target across two current grants',async t=>{
 const f=await fixture(t);
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  for(const kind of reads){const response=(await result(await f.route(p(kind),{site}),200)).data;assert.equal(response.items.length,1);const row=response.items[0];assert.match(JSON.stringify(row),new RegExp('Name '+ch));if(kind.startsWith('check-subscription'))assert.equal(row.isFreeTrial,ch==='100');assert.doesNotMatch(JSON.stringify(row),/PRIVATE_EMAIL|PRIVATE_HTML|https:\/\/evil|imageUrl|ownerId/);}
  for(const kind of ['top-games','search-channels&query=friend%20query']){const first=(await result(await f.route(p(kind),{site}),200)).data;assert.equal(first.nextCursor,'opaque/'+ch+'==');assert.equal((await result(await f.route(p(kind)+'&after='+encodeURIComponent(first.nextCursor),{site}),200)).data.nextCursor,null);}
 }
 let n=f.calls.length;for(const kind of reads){await result(await f.route(p(kind),{actor:'a'}),401);await result(await f.route(p(kind),{actor:'viewer'}),403);}assert.equal(f.calls.length,n);
 for(const bad of ['chat-color&query=100','own-profile&after=x','emote-sets&query=1,2','games&query=x','team&query=30&query=31','search-channels&query=x','search-channels&query=ok&broadcaster_id=100','check-subscription&query=abc','top-games&after=','channel-teams&query=100'])await result(await f.route(p(bad)),400);
 assert.equal(f.calls.length,n);f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';await result(await f.route(p('chat-color')),403);assert.equal(f.calls.length,n);f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(['channel:read:subscriptions']),B);await result(await f.route(p('check-subscription&query='+TARGET)),403);assert.equal(f.calls.length,n);
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(SCOPES),B);
 f.mode('no-sub');assert.deepEqual((await result(await f.route(p('check-subscription&query='+TARGET)),200)).data,{items:[{subscribed:false}],nextCursor:null});f.mode('no-access');await result(await f.route(p('check-subscription&query='+TARGET)),403);
 f.mode('foreign');for(const kind of reads.filter(k=>!k.startsWith('top-games')&&!k.startsWith('search-channels')))await result(await f.route(p(kind)),502);f.mode('same-cursor');await result(await f.route(p('top-games&after=opaque%2F101%3D%3D')),502);f.mode('ok');
 for(const key of reads){f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await f.route(p(key)),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");}
});
test('public extension catalog: staged exact ID, bounded query cursor, two current creators and text-only provider projection',async t=>{
 const f=await fixture(t),released='released-extension&query=ext-public',live='extension-live-channels&query=ext-public';
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  const metadata=(await result(await f.route(p(released),{site}),200)).data;
  assert.equal(metadata.nextCursor,null);assert.equal(metadata.items[0].id,'ext-public');assert.match(metadata.items[0].name,new RegExp('Name '+ch));assert.doesNotMatch(JSON.stringify(metadata),/PRIVATE_|evil\.test|viewer_url/);
  const page=(await result(await f.route(p(live),{site}),200)).data;assert.equal(page.items[0].id,TARGET);assert.match(page.items[0].name,new RegExp('Name '+ch));assert.equal(page.nextCursor,'opaque/'+ch+'==');assert.doesNotMatch(JSON.stringify(page),/PRIVATE_|owner_token/);
  assert.equal((await result(await f.route(p(live)+'&after='+encodeURIComponent(page.nextCursor),{site}),200)).data.nextCursor,null);
 }
 let n=f.calls.length;
 for(const key of [released,live]){
  await result(await f.route(p(key),{actor:'a'}),401);await result(await f.route(p(key),{actor:'viewer'}),403);
  await result(await f.route(p(key),{method:'POST',body:{}}),400);
 }
 for(const bad of ['released-extension','released-extension&query=ext-public&after=x','released-extension&query=ext-public&query=other','released-extension&query=https%3A%2F%2Fexample.test','extension-live-channels&query=ext-public&after=','extension-live-channels&query=ext-public&after=a&after=b','extension-live-channels&query=ext-public&broadcaster_id=100','extension-live-channels&query=%20ext-public'])await result(await f.route(p(bad)),400);
 assert.equal(f.calls.length,n);
 f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';await result(await f.route(p(released)),403);assert.equal(f.calls.length,n);f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 for(const mode of ['foreign','unreleased']){f.mode(mode);await result(await f.route(p(released)),502);}
 f.mode('duplicate-extension');await result(await f.route(p(live)),502);
 f.mode('same-cursor');await result(await f.route(p(live)+'&after=opaque%2F101%3D%3D'),502);
 f.mode('extension-empty');assert.deepEqual((await result(await f.route(p(live)),200)).data,{items:[],nextCursor:null});f.mode('ok');
 for(const key of [released,live]){f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await f.route(p(key)),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");}
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
});
test('account updates require separate stage, exact old value, confirmed current own account, live per-hop audit and no retry',async t=>{
 const f=await fixture(t),color={color:'red',expectedValue:'#008000'},desc={description:'New 101',expectedValue:'B description'};
 const denied=[['chat-color',{...color,confirmed:false},400],['chat-color',{...color,expectedBroadcasterId:'100'},409],['chat-color',{...color,userId:'100'},400],['chat-color',{...color,expectedValue:'#0000FF'},409],['chat-color',{color:'green',expectedValue:'#008000'},409],['update-description',{...desc,expectedValue:'old'},409],['update-description',{description:'B description',expectedValue:'B description'},409],['block-user',{userId:TARGET,expectedValue:null},400]];
 for(const [action,body,status] of denied)await result(await f.write(action,body),status);
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
 await result(await f.write('chat-color',color,{actor:'a'}),401);await result(await f.write('chat-color',color,{actor:'viewer'}),403);await result(await f.write('chat-color',color,{headers:{Origin:OA}}),403);
 f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';await result(await f.write('chat-color',color),403);f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';await result(await f.write('chat-color',color),403);f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(['user:read:subscriptions']),B);await result(await f.write('chat-color',color),403);await result(await f.write('update-description',desc),403);f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(SCOPES),B);
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await f.write('chat-color',color),403);assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.mode('audit-fail');await result(await f.write('chat-color',color),503);assert.equal(f.effects().length,0);f.mode('ok');
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  assert.deepEqual((await result(await f.write('chat-color',{color:'red',expectedValue:f.colors[ch]},{site}),200)).data,{ok:true});
  assert.deepEqual((await result(await f.write('update-description',{description:'New '+ch,expectedValue:f.descriptions[ch]},{site}),200)).data,{ok:true});
 }
 assert.deepEqual(f.effects().map(x=>[x.ch,x.path]),[['100','/helix/chat/color'],['100','/helix/users'],['101','/helix/chat/color'],['101','/helix/users']]);assert.equal(f.audit().length,4);
 assert.doesNotMatch(JSON.stringify(f.audit()),/New 100|New 101|PRIVATE_EMAIL|#008000|#FF0000/);
 f.colors['101']='#008000';f.mode('lost');await result(await f.write('chat-color',color),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,5);
 f.mode('ok');f.writeHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await f.write('chat-color',color),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,6);
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");f.colors['101']='#008000';
 f.auditHook(()=>{f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';});await result(await f.write('chat-color',color),403);assert.equal(f.effects().length,6);f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
 f.writeHook(()=>{f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';});await result(await f.write('chat-color',color),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,7);f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
 for(const mode of ['foreign-write','wrong-description']){f.descriptions['101']='B description';f.mode(mode);await result(await f.write('update-description',desc),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');}
 assert.equal(f.effects().length,9);
});
test('new subscription and account scopes require exact staged management consent',()=>{
 const env={...enabled,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'};
 for(const scope of SCOPES){assert.equal(tenantTwitchOAuthScopesAllowed(env,B,[scope],true),true);assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'disabled'},B,[scope],true),false);assert.equal(tenantTwitchOAuthScopesAllowed(env,B,[scope],false),false);}
 assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:'disabled'},B,['user:read:subscriptions'],true),true);
 for(const scope of SCOPES.slice(1).filter(s=>s!=='channel:manage:videos'))assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:'disabled'},B,[scope],true),false);
 assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY:'disabled'},B,['channel:manage:videos'],true),false);
 assert.equal(tenantTwitchOAuthScopesAllowed(env,B,['user:read:email'],true),false);
});

const ownNativeReads=['extension-read?kind=installed','extension-read?kind=active','guest-star-read?kind=settings','guest-star-read?kind=session','guest-star-read?kind=invites'];
const ownReadScopes=['user:read:broadcast','channel:read:guest_star'];
function setOwnReadScopes(f,scopes,site=B){f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(scopes),site);}

test('native extension and Guest Star exact read-only boundaries isolate colliding provider IDs across two tenants',async t=>{
 const f=await fixture(t);
 const ingress=(p,method='GET',env=f.env)=>{const u=new URL(OB+'/api/integrations/twitch/'+p);return tenantAdministrationAllowed(env,B,u.pathname,method,false,u.searchParams);};
 for(const p of ownNativeReads){assert.equal(ingress(p),true);for(const method of ['POST','PATCH','HEAD','PUT','DELETE'])assert.equal(ingress(p,method),false);assert.equal(ingress(p+'&query=foreign'),false);assert.equal(ingress(p+'&kind=installed'),false);assert.equal(ingress(p+'&after=opaque'),false);assert.equal(ingress(p,'GET',{...f.env,TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'disabled'}),false);}
 for(const p of ['guest-star?kind=get-settings','guest-star?kind=get-invites&query=same-session','user-extras?kind=active-extensions','user-extras?kind=authorization'])assert.equal(ingress(p),false);
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  // The IDs intentionally collide. Identity and grant come only from the
  // server-side site binding, never from that ID or any query parameter.
  setOwnReadScopes(f,site===A?ownReadScopes:['user:edit:broadcast','channel:manage:guest_star'],site);
  const [installed,active,settings,session,invites]=await (async()=>{const out=[];for(const p of ownNativeReads)out.push((await result(await f.route(p,{site}),200)).data);return out;})();
  assert.deepEqual(installed,{items:[{id:'same-extension',version:'1.0',name:'Name '+ch+' <img src=x>',canActivate:ch==='100',types:['panel']}]});
  assert.deepEqual(active,{slots:[{kind:'panel',slot:1,active:true,id:'same-extension',version:'1.0',name:'Name '+ch+' <img src=x>'},{kind:'panel',slot:2,active:false}]});
  assert.deepEqual(settings,{settings:{isModeratorSendLiveEnabled:ch==='100',slotCount:4,isBrowserSourceAudioEnabled:ch==='101',groupLayout:'TILED'}});
  assert.equal(session.session.id,'same-session');assert.equal(session.session.guests[0].userId,ch);assert.equal(session.session.guests[0].isLive,ch==='100');
  assert.equal(invites.sessionId,'same-session');assert.equal(invites.invites[0].userId,'9001');assert.equal(invites.invites[0].isAudioEnabled,ch==='100');
  assert.doesNotMatch(JSON.stringify([installed,active,settings,session,invites]),/PRIVATE_|foreign-hidden/);
 }
 assert.deepEqual(f.calls.map(c=>[c.ch,c.path]),['100','101'].flatMap(ch=>['/helix/users/extensions/list','/helix/users/extensions','/helix/guest_star/channel_settings','/helix/guest_star/session','/helix/guest_star/session','/helix/guest_star/invites','/helix/guest_star/session'].map(path=>[ch,path])));
 let n=f.calls.length;for(const p of ownNativeReads){await result(await f.route(p,{actor:'a'}),401);await result(await f.route(p,{actor:'viewer'}),403);await result(await f.route(p,{origin:OA}),401);await result(await f.route(p,{method:'POST',body:{action:'create-session',confirmed:true}}),405);await result(await f.route(p+'&query=same-session'),400);await result(await f.route(p+'&kind=installed'),400);await result(await f.route(p+'&broadcaster_id=100'),400);}
 assert.equal(f.calls.length,n);
 for(const p of ownNativeReads){f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';await result(await f.route(p),403,'SITE_FEATURE_UNAVAILABLE');f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';}
 assert.equal(f.calls.length,n);
 setOwnReadScopes(f,['user:read:subscriptions']);for(const p of ownNativeReads.filter(p=>!p.includes('kind=active')))await result(await f.route(p),403,'TWITCH_EXTRA_SCOPE_REQUIRED');assert.equal(f.calls.length,n);
 // Active extensions need any valid connected user grant, no additional scope.
 assert.equal((await result(await f.route(ownNativeReads[1]),200)).data.slots.length,2);
 setOwnReadScopes(f,['channel:manage:extensions']);assert.equal((await result(await f.route(ownNativeReads[0]),200)).data.items.length,1);
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
});

test('native reads reject stale auth and invite sessions between provider hops; no write/retry/raw errors',async t=>{
 const f=await fixture(t);setOwnReadScopes(f,ownReadScopes);
 for(const p of ownNativeReads){
  let n=f.calls.length;f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await f.route(p),403);assert.equal(f.calls.length,n+1);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  n=f.calls.length;f.readHook(()=>{f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';});await result(await f.route(p),403,'SITE_FEATURE_UNAVAILABLE');assert.equal(f.calls.length,n+1);f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 }
 // An active, valid OAuth grant that changed while the provider was awaited
 // must not return old data (even the no-extra-scope active extensions read).
 for(const p of ownNativeReads){let n=f.calls.length;f.readHook(()=>setOwnReadScopes(f,['user:read:subscriptions']));await result(await f.route(p),p.includes('kind=active')?409:403);assert.equal(f.calls.length,n+1);setOwnReadScopes(f,ownReadScopes);}
 f.readHook(()=>f.epochHook(()=>{f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';}));await result(await f.route(ownNativeReads[0]),403,'SITE_FEATURE_UNAVAILABLE');f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 f.mode('no-session');let n=f.calls.length;assert.deepEqual((await result(await f.route(ownNativeReads[4]),200)).data,{sessionId:null,invites:[]});assert.equal(f.calls.length,n+1);
 f.mode('session-drift');n=f.calls.length;await result(await f.route(ownNativeReads[4]),409,'TWITCH_EXTRA_CONFLICT');assert.equal(f.calls.length,n+3);
 f.mode('foreign-host');await result(await f.route(ownNativeReads[3]),502,'TWITCH_EXTRA_INVALID_RESPONSE');
 f.mode('malformed');await result(await f.route(ownNativeReads[0]),502,'TWITCH_EXTRA_INVALID_RESPONSE');
 f.mode('provider-denied');assert.doesNotMatch(JSON.stringify(await result(await f.route(ownNativeReads[0]),403,'TWITCH_EXTRA_FORBIDDEN')),/PRIVATE_/);
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
});

const nativeWritePaths=['extension-update','guest-star-update'];
const nativeWriteGrant=['user:edit:broadcast','channel:manage:guest_star'];
const nativeExtension=(operation={type:'replace',id:'same-extension',version:'2.0'},extra={})=>({action:'update-extension',update:{kind:'panel',slot:1,expected:{id:'same-extension',version:'1.0'},operation,...extra}});
const nativeSettings=(ch='101',change={slotCount:5})=>({action:'update-settings',expectedSettings:{isModeratorSendLiveEnabled:ch==='100',slotCount:4,isBrowserSourceAudioEnabled:ch==='101',groupLayout:'TILED'},...change});
const nativeEnd=(id='same-session')=>({action:'end-session',expectedSessionId:id});
const nativeCreate=()=>({action:'create-session',expectedSessionId:null});
const nativeWrite=(f,path,input,opts={})=>f.route(path,{...opts,method:'POST',body:{confirmed:true,expectedBroadcasterId:opts.site===A?'100':'101',...input}});
async function nativeWriteFixture(t){const f=await fixture(t);f.native();setOwnReadScopes(f,nativeWriteGrant,A);setOwnReadScopes(f,['channel:manage:extensions','channel:manage:guest_star'],B);return f;}

test('exact native mutation routes: two site actors, colliding IDs, single server-owned effect, redacted success/audits',async t=>{
 const f=await nativeWriteFixture(t);
 const ingress=(path,method='POST',env=f.env)=>{const u=new URL(OB+'/api/integrations/twitch/'+path);return tenantAdministrationAllowed(env,B,u.pathname,method,false,u.searchParams);};
 for(const p of nativeWritePaths){
  assert.equal(ingress(p),true);for(const method of ['GET','PUT','PATCH','HEAD','DELETE'])assert.equal(ingress(p,method),false);
  assert.equal(ingress(p+'?kind=active'),false);assert.equal(ingress(p+'?broadcaster_id=100'),false);
  for(const flag of ['TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY'])assert.equal(ingress(p,'POST',{...f.env,[flag]:'disabled'}),false);
 }
 for(const p of ['guest-star','user-extras','extension-read','guest-star-read'])assert.equal(ingress(p),false);
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  const other=ch==='100'?'101':'100',otherBefore=structuredClone(f.nativeState[other]);
  const check=async(path,input)=>{const r=await result(await nativeWrite(f,path,input,{site}),200);assert.deepEqual(r.data,{ok:true});assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|same-session|same-new-session|same-extension/);};
  await check('extension-update',nativeExtension());
  assert.equal(f.nativeState[ch].slots.panel['1'].version,'2.0');
  await check('extension-update',nativeExtension({type:'deactivate'},{expected:{id:'same-extension',version:'2.0'}}));
  assert.deepEqual(f.nativeState[ch].slots.panel['1'],{active:false});
  await check('extension-update',nativeExtension({type:'replace',id:'same-component',version:'2.0'},{kind:'component',expected:{id:'same-component',version:'1.0',x:12,y:34}}));
  assert.equal(f.nativeState[ch].slots.component['1'].version,'2.0');assert.equal(f.nativeState[ch].slots.component['1'].x,12);assert.equal(f.nativeState[ch].slots.component['1'].y,34);
  await check('guest-star-update',nativeSettings(ch,{slotCount:5,isModeratorSendLiveEnabled:ch!=='100'}));
  assert.equal(f.nativeState[ch].settings.slot_count,5);assert.equal(f.nativeState[ch].settings.is_moderator_send_live_enabled,ch!=='100');assert.equal(f.nativeState[ch].settings.browser_source_token,'PRIVATE_BROWSER_SOURCE');
  await check('guest-star-update',nativeEnd());assert.equal(f.nativeState[ch].session,null);
  await check('guest-star-update',nativeCreate());assert.equal(f.nativeState[ch].session,'same-new-session');
  // IDs collide intentionally but every Helix call and audit belongs to its
  // own broadcaster token and site; the other account is byte-equivalent.
  assert.deepEqual(f.nativeState[other],otherBefore);
  const own=f.effects().filter(c=>c.ch===ch);
  assert.deepEqual(own.map(c=>[c.method,c.path]),[['PUT','/helix/users/extensions'],['PUT','/helix/users/extensions'],['PUT','/helix/users/extensions'],['PATCH','/helix/guest_star/channel_settings'],['DELETE','/helix/guest_star/session'],['POST','/helix/guest_star/session']]);
  assert.deepEqual(own[0].payload,{data:{panel:{'1':{active:true,id:'same-extension',version:'2.0'}}}});
  assert.deepEqual(own[2].payload,{data:{component:{'1':{active:true,id:'same-component',version:'2.0',x:12,y:34}}}});
  assert.deepEqual(own[3].payload,{slot_count:5,is_moderator_send_live_enabled:ch!=='100'});assert.deepEqual(own[4].q,{broadcaster_id:ch,session_id:'same-session'});
  assert.equal(f.calls.filter(c=>c.ch===ch).length,16);
 }
 assert.equal(f.effects().length,12);assert.equal(f.audit().length,12);
 for(const audit of f.audit()){assert.equal(audit.metadata_json,'{}');assert.equal(audit.entity_id,audit.user_id==='a'?A+':100':B+':101');assert.match(audit.action,/^integration\.twitch\.(?:user\.update_extension|guest_star\.(?:update-settings|create-session|end-session))_requested$/);}
 assert.doesNotMatch(JSON.stringify(f.audit()),/PRIVATE_|same-extension|same-session|same-component|slot_count|2\.0/);
});

test('native write input, stage, scope and tenant denials occur before Helix; fresh preconditions prevent stale/no-op/hidden-slot effects',async t=>{
 const f=await nativeWriteFixture(t),ext=nativeExtension(),settings=nativeSettings(),end=nativeEnd();
 for(const [path,input] of [['extension-update',ext],['guest-star-update',settings],['guest-star-update',end],['guest-star-update',nativeCreate()]]){
  await result(await f.route(path),405,'METHOD_NOT_ALLOWED');
  await result(await nativeWrite(f,path+'?kind=x',input),400,'TWITCH_EXTRA_INVALID_REQUEST');
  await result(await nativeWrite(f,path,{...input,confirmed:false}),400,'TWITCH_EXTRA_CONFIRMATION_REQUIRED');
  await result(await nativeWrite(f,path,{...input,expectedBroadcasterId:'100'}),409,'TWITCH_EXTRA_CONNECTION_CHANGED');
  await result(await nativeWrite(f,path,{...input,expectedBroadcasterId:null}),400,'TWITCH_EXTRA_INVALID_REQUEST');
  await result(await f.route(path,{method:'POST',body:{confirmed:true,...input}}),400,'TWITCH_EXTRA_INVALID_REQUEST');
  for(const key of ['broadcasterId','userId','siteId','moderatorId','sessionId','guestId'])await result(await nativeWrite(f,path,{...input,[key]:'100'}),400);
  await result(await nativeWrite(f,path,input,{actor:'a'}),401);await result(await nativeWrite(f,path,input,{actor:'viewer'}),403);await result(await nativeWrite(f,path,input,{origin:OA}),401);await result(await nativeWrite(f,path,input,{headers:{Origin:OA}}),403);
  for(const flag of ['TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY']){f.env[flag]='disabled';await result(await nativeWrite(f,path,input),403,'SITE_FEATURE_UNAVAILABLE');f.env[flag]='enabled';}
  setOwnReadScopes(f,['user:read:broadcast','channel:read:guest_star']);await result(await nativeWrite(f,path,input),403,'TWITCH_EXTRA_SCOPE_REQUIRED');setOwnReadScopes(f,nativeWriteGrant);
 }
 for(const bad of [{action:'whisper',targetUserId:'100',message:'no'},nativeExtension({type:'activate',id:'same-extension',version:'2.0'}),nativeExtension({type:'replace',id:'same-extension',version:'1.0'}),nativeExtension({type:'deactivate'},{slot:9}),nativeExtension({type:'deactivate'},{expected:{id:'same-extension',version:'1.0',x:0,y:0}}),nativeExtension({type:'deactivate'},{expected:{id:'same-extension',version:'1.0'},foreign:'100'})])await result(await nativeWrite(f,'extension-update',bad),400);
 for(const bad of [{action:'send-invite',expectedSessionId:'same-session',guestId:'101'}, {action:'send-invite',expectedSessionId:'same-session',guestId:'100',moderatorId:'100'}, {action:'send-invite',expectedSessionId:'same-session',guestId:'bad?id'}, {...settings,regenerateBrowserSources:true}, {...settings,expectedSettings:{...settings.expectedSettings,browserSourceToken:'PRIVATE_BROWSER_SOURCE'}}, {...settings,expectedSettings:{slotCount:4}}, {action:'update-settings',expectedSettings:settings.expectedSettings}, {...settings,slotCount:7}, {...settings,groupLayout:'unknown'}, {...end,expectedSessionId:null}, {...end,expectedSessionId:'bad?id'}, {action:'create-session',expectedSessionId:'same-session'}])await result(await nativeWrite(f,'guest-star-update',bad),400);
 assert.equal(f.calls.length,0);assert.equal(f.audit().length,0);
 // Current visible active slot exact ID/version/position, installed eligibility,
 // and the hidden-slot policy are evaluated from fresh own-account provider data.
 for(const bad of [nativeExtension({type:'deactivate'},{expected:{id:'different',version:'1.0'}}),nativeExtension({type:'deactivate'},{slot:2}),nativeExtension({type:'replace',id:'different-id',version:'2.0'}),nativeExtension({type:'replace',id:'missing',version:'2.0'}),nativeExtension({type:'deactivate'},{kind:'component',expected:{id:'same-component',version:'1.0',x:7,y:34}})])await result(await nativeWrite(f,'extension-update',bad),409,'TWITCH_EXTRA_CONFLICT');
 f.mode('cannot-activate');await result(await nativeWrite(f,'extension-update',ext),409,'TWITCH_EXTRA_CONFLICT');f.mode('ok');
 for(const bad of [{...settings,expectedSettings:{...settings.expectedSettings,groupLayout:'SCREENSHARE'}},nativeSettings('101',{slotCount:4}),nativeSettings('101',{slotCount:5,groupLayout:'TILED'}),nativeEnd('foreign-session'),nativeCreate()])await result(await nativeWrite(f,'guest-star-update',bad),409,'TWITCH_EXTRA_CONFLICT');
 f.mode('foreign-host');await result(await nativeWrite(f,'guest-star-update',end),502,'TWITCH_EXTRA_INVALID_RESPONSE');f.mode('ok');
 f.nativeState['101'].session=null;await result(await nativeWrite(f,'guest-star-update',end),409,'TWITCH_EXTRA_CONFLICT');f.nativeState['101'].session='same-session';
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
 // Different-ID replacement is available only with all seven slots visibly active,
 // no occurrence of that ID anywhere else, and the fresh exact target snapshot.
 const slots=f.nativeState['101'].slots;
 for(const [kind,group] of Object.entries(slots))for(const [slot,row] of Object.entries(group))if(!row.active)group[slot]={active:true,id:kind+'-'+slot,version:'1.0',name:'visible',...(kind==='component'?{x:0,y:0}:{})};
 const third=slots.component['3'];delete slots.component['3'];await result(await nativeWrite(f,'extension-update',nativeExtension({type:'replace',id:'different-id',version:'2.0'})),409,'TWITCH_EXTRA_CONFLICT');slots.component['3']=third;
 slots.component['3'].id='different-id';await result(await nativeWrite(f,'extension-update',nativeExtension({type:'replace',id:'different-id',version:'2.0'})),409,'TWITCH_EXTRA_CONFLICT');slots.component['3'].id='component-3';
 slots.panel['2'].id='different-id';await result(await nativeWrite(f,'extension-update',nativeExtension({type:'replace',id:'different-id',version:'2.0'})),409,'TWITCH_EXTRA_CONFLICT');slots.panel['2'].id='panel-2';
 // A competing change between installed-list and PUT is detected by the
 // additional exact active-slot pre-read; Helix itself has no conditional PUT.
 f.readHook(()=>f.readHook(()=>{slots.panel['1'].version='1.1';}));
 await result(await nativeWrite(f,'extension-update',nativeExtension({type:'replace',id:'different-id',version:'2.0'})),409,'TWITCH_EXTRA_CONFLICT');
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);slots.panel['1'].version='1.0';
 assert.deepEqual((await result(await nativeWrite(f,'extension-update',nativeExtension({type:'replace',id:'different-id',version:'2.0'})),200)).data,{ok:true});
 assert.equal(slots.panel['1'].id,'different-id');assert.equal(slots.panel['2'].id,'panel-2');assert.equal(f.effects().length,1);assert.equal(f.audit().length,1);
});

test('native write races: each provider hop rechecks current actor, grant, stage; post-dispatch ambiguity is never retried',async t=>{
 const f=await nativeWriteFixture(t),ext=nativeExtension(),settings=nativeSettings(),end=nativeEnd();
 const reset=()=>{f.mode('ok');f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");setOwnReadScopes(f,nativeWriteGrant);for(const flag of ['TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'])f.env[flag]='enabled';f.nativeState['101'].slots.panel['1']={active:true,id:'same-extension',version:'1.0',name:'current'};f.nativeState['101'].settings.slot_count=4;f.nativeState['101'].session='same-session';};
 const revoke=()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'");
 const disable=()=>{f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';};
 for(const [path,input] of [['extension-update',ext],['guest-star-update',settings],['guest-star-update',end]]){
  for(const mutate of [revoke,()=>setOwnReadScopes(f,['channel:read:guest_star','user:read:broadcast']),disable]){
   reset();const n=f.calls.length;f.readHook(mutate);await result(await nativeWrite(f,path,input),403);assert.equal(f.calls.length,n+1);
  }
  reset();f.readHook(()=>f.epochHook(disable));await result(await nativeWrite(f,path,input),403,'SITE_FEATURE_UNAVAILABLE');
  reset();f.mode('audit-fail');await result(await nativeWrite(f,path,input),503,'TWITCH_EXTRA_AUDIT_UNAVAILABLE');
  reset();f.auditHook(disable);await result(await nativeWrite(f,path,input),403,'SITE_FEATURE_UNAVAILABLE');
  reset();f.auditHook(revoke);await result(await nativeWrite(f,path,input),403);
 }
 assert.equal(f.effects().length,0);
 // On replacement, every intermediate read checks live grant and stage.
 for(const mutate of [revoke,disable,()=>setOwnReadScopes(f,['user:read:broadcast'])]){
  reset();const n=f.calls.length;f.readHook(()=>f.readHook(mutate));await result(await nativeWrite(f,'extension-update',ext),403);assert.equal(f.calls.length,n+2);
 }
 let effects=0;
 for(const [path,input] of [['extension-update',ext],['guest-star-update',settings],['guest-star-update',end],['guest-star-update',nativeCreate()]]){
  const prepare=()=>{reset();if(input.action==='create-session')f.nativeState['101'].session=null;};
  for(const mutate of [disable,revoke,()=>setOwnReadScopes(f,['user:read:broadcast']),()=>f.epochHook(disable)]){
   prepare();f.writeHook(mutate);await result(await nativeWrite(f,path,input),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,++effects);
  }
  prepare();f.mode('lost');await result(await nativeWrite(f,path,input),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,++effects);
 }
 reset();f.mode('malformed-write');await result(await nativeWrite(f,'extension-update',ext),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,++effects);
 reset();f.mode('malformed-write');await result(await nativeWrite(f,'guest-star-update',end),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,++effects);
 reset();f.nativeState['101'].session=null;f.mode('foreign-write');await result(await nativeWrite(f,'guest-star-update',nativeCreate()),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,++effects);
});

const powerScope='channel:manage:power_ups';
function powerProvider(ch,id,title){return {broadcaster_id:ch,id,title,bits:100,prompt:'',background_color:'#9147FF',is_enabled:false,is_user_input_required:false,max_per_stream_setting:{is_enabled:false,max_per_stream:0},max_per_user_per_stream_setting:{is_enabled:false,max_per_user_per_stream:0},global_cooldown_setting:{is_enabled:false,global_cooldown_seconds:0},is_paused:false,image:null,default_image:{url_2x:'https://static-cdn.jtvnw.net/power.png'},is_in_stock:true,redemptions_redeemed_current_stream:null,cooldown_expires_at:null,private:'PRIVATE_POWER_TOKEN'};}
function applyPower(r,p){for(const k of ['title','bits','prompt','background_color','is_enabled','is_user_input_required','is_paused'])if(Object.hasOwn(p,k))r[k]=p[k];for(const [flag,key,setting] of [['is_max_per_stream_enabled','max_per_stream','max_per_stream_setting'],['is_max_per_user_per_stream_enabled','max_per_user_per_stream','max_per_user_per_stream_setting'],['is_global_cooldown_enabled','global_cooldown_seconds','global_cooldown_setting']])if(Object.hasOwn(p,flag)){r[setting].is_enabled=p[flag];r[setting][key]=p[flag]?p[key]:0;}}
const powerSettings=(title,bits=100)=>({title,bits,prompt:'',backgroundColor:'#9147ff',enabled:false,userInputRequired:false,maxPerStream:null,maxPerUserPerStream:null,cooldownSeconds:null,paused:false});
const powerWrite=(f,body,opts={})=>f.route('power-up-update',{...opts,method:'POST',body:{confirmed:true,expectedBroadcasterId:opts.site===A?'100':'101',expectedConnectionId:opts.site===A?'link-100':'link-101',...body}});
const powerRead='power-up-read?kind=manageable';
test('creator-owned Bits Power-ups manage actual own app subset for two tenants with colliding IDs; no provider secrets',async t=>{
 const f=await fixture(t);for(const site of [A,B])setOwnReadScopes(f,[powerScope],site);
 assert.equal(tenantTwitchOAuthScopesAllowed({...f.env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},B,[powerScope],true),true);
 assert.equal(tenantTwitchOAuthScopesAllowed({...f.env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},B,[powerScope],false),false);
 for(const [site,ch,other] of [[A,'100','101'],[B,'101','100']]){
  const otherBefore=structuredClone(f.powerRows[other]);const projected=(await result(await f.route(powerRead,{site}),200)).data;
  assert.deepEqual(projected,{items:[{id:'same-power',...powerSettings('Power '+ch)}],broadcasterId:ch,connectionId:'link-'+ch});
  const publicRead=(await result(await f.route('community-insights?kind=custom-power-ups',{site}),200)).data;assert.equal(publicRead.items.length,2);assert.ok(publicRead.items.every(r=>!Object.hasOwn(r,'id')));assert.doesNotMatch(JSON.stringify(publicRead),/PRIVATE_POWER_TOKEN/);
  const existing=powerSettings('Power '+ch);const changed={...existing,bits:375,enabled:true,maxPerStream:5,cooldownSeconds:61};
  assert.deepEqual((await result(await powerWrite(f,{action:'update',id:'same-power',expected:existing,settings:changed},{site}),200)).data,{ok:true,item:{id:'same-power',...changed}});
  assert.deepEqual(f.effects().at(-1).payload,{bits:375,is_enabled:true,is_max_per_stream_enabled:true,max_per_stream:5,is_global_cooldown_enabled:true,global_cooldown_seconds:61});
  const created=powerSettings('New '+ch,200);assert.deepEqual((await result(await powerWrite(f,{action:'create',settings:created},{site}),200)).data,{ok:true,item:{id:'new-power',...created}});
  assert.equal(f.effects().at(-1).payload.is_enabled,false);assert.equal(f.effects().at(-1).payload.bits,200);
  assert.deepEqual((await result(await powerWrite(f,{action:'delete',id:'new-power',expected:created},{site}),200)).data,{ok:true});
  assert.deepEqual(f.powerRows[other],otherBefore);assert.deepEqual(f.powerRows[ch].map(r=>r.id),['same-power','external-power']);
 }
 assert.equal(f.effects().length,6);assert.equal(f.audit().length,6);assert.equal(f.calls.filter(c=>c.method==='GET').length,10);for(const a of f.audit()){assert.equal(a.metadata_json,'{}');assert.equal(a.entity_id,a.user_id==='a'?A+':100':B+':101');assert.match(a.action,/^integration\.twitch\.power_up\.(create|update|delete)_requested$/)}assert.doesNotMatch(JSON.stringify(f.audit()),/Power |New |PRIVATE|same-power/);
});
test('Power-up routes reject ungranted, forged, stale, unconfirmed, malformed and non-app targets before write; no retries',async t=>{
 const f=await fixture(t);setOwnReadScopes(f,[powerScope]);const input={action:'update',id:'same-power',expected:powerSettings('Power 101'),settings:powerSettings('Power 101',500)};
 const ingress=(path,method,env=f.env)=>{const u=new URL(OB+'/api/integrations/twitch/'+path);return tenantAdministrationAllowed(env,B,u.pathname,method,false,u.searchParams);};
 assert.ok(ingress(powerRead,'GET'));assert.ok(ingress('power-up-update','POST'));assert.equal(ingress(powerRead,'POST'),false);assert.equal(ingress('power-up-read?kind=manageable&id=x','GET'),false);assert.equal(ingress('power-up-update?kind=manageable','POST'),false);
 for(const flag of ['TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY']){assert.equal(ingress(powerRead,'GET',{...f.env,[flag]:'disabled'}),false);assert.equal(ingress('power-up-update','POST',{...f.env,[flag]:'disabled'}),false);assert.equal(tenantTwitchOAuthScopesAllowed({...f.env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled',[flag]:'disabled'},B,[powerScope],true),false);}
 await result(await f.route('power-up-read?kind=manageable&query=x'),400,'TWITCH_EXTRA_INVALID_REQUEST');
 await result(await powerWrite(f,{...input,confirmed:false}),400,'TWITCH_EXTRA_CONFIRMATION_REQUIRED');await result(await powerWrite(f,{...input,expectedBroadcasterId:'100'}),409,'TWITCH_EXTRA_CONNECTION_CHANGED');await result(await powerWrite(f,{...input,expectedConnectionId:'link-100'}),409,'TWITCH_EXTRA_CONNECTION_CHANGED');await result(await powerWrite(f,{...input,expectedConnectionId:null}),400,'TWITCH_EXTRA_INVALID_REQUEST');
 for(const key of ['broadcaster_id','siteId','userId','appId'])await result(await powerWrite(f,{...input,[key]:'100'}),400,'TWITCH_EXTRA_INVALID_REQUEST');
 for(const bad of [{...input,settings:{...input.settings,bits:9}},{...input,settings:{...input.settings,title:'a'.repeat(46)}},{...input,settings:{...input.settings,prompt:'a'.repeat(201)}},{...input,settings:{...input.settings,backgroundColor:'https://evil'}},{...input,settings:{...input.settings,cooldownSeconds:604801}},{...input,settings:{...input.settings,userInputRequired:true}},{...input,settings:input.expected}])await result(await powerWrite(f,bad),400,'TWITCH_EXTRA_INVALID_REQUEST');
 await result(await powerWrite(f,input,{headers:{Origin:OA}}),403);await result(await powerWrite(f,input,{actor:'a'}),401);await result(await powerWrite(f,input,{actor:'viewer'}),403);await result(await powerWrite(f,input,{origin:OA}),401);
 setOwnReadScopes(f,['bits:read']);await result(await powerWrite(f,input),403,'TWITCH_EXTRA_SCOPE_REQUIRED');await result(await f.route(powerRead),403,'TWITCH_EXTRA_SCOPE_REQUIRED');setOwnReadScopes(f,[powerScope]);
 assert.equal(f.calls.length,0);assert.equal(f.audit().length,0);
 await result(await powerWrite(f,{...input,expected:powerSettings('stale')}),409,'TWITCH_EXTRA_CONFLICT');await result(await powerWrite(f,{...input,id:'external-power'}),404,'TWITCH_EXTRA_NOT_FOUND');
 await result(await powerWrite(f,{action:'create',settings:powerSettings('external 101')}),409,'TWITCH_EXTRA_CONFLICT');
 f.mode('duplicate-power');await result(await f.route(powerRead),502,'TWITCH_EXTRA_INVALID_RESPONSE');f.mode('foreign');await result(await f.route(powerRead),502,'TWITCH_EXTRA_INVALID_RESPONSE');f.mode('power-denied');assert.doesNotMatch(JSON.stringify(await result(await f.route(powerRead),403,'TWITCH_EXTRA_FORBIDDEN')),/PRIVATE_POWER_TOKEN/);f.mode('ok');
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await powerWrite(f,input),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");f.auditHook(()=>{f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';});await result(await powerWrite(f,input),403,'SITE_FEATURE_UNAVAILABLE');f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';assert.equal(f.effects().length,0);
 f.mode('lost');await result(await powerWrite(f,input),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,1);f.mode('ok');f.writeHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await powerWrite(f,input),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,2);
});

test('exact personal block target state and confirmed one-shot mutation for two tenant accounts',async t=>{
 const f=await fixture(t),preview=(site=B,query='friend',opts={})=>f.route('account-blocks?kind=target&query='+query,{site,...opts});
 const write=(site,blocked,opts={})=>f.route('account-blocks',{site,method:'POST',...opts,body:{confirmed:true,action:blocked?'unblock-user':'block-user',targetLogin:'friend',userId:TARGET,expectedBlocked:blocked,expectedBroadcasterId:site===A?'100':'101',expectedConnectionId:site===A?'link-100':'link-101',...(opts.body??{})}});
 for(const [site,ch,blocked] of [[A,'100',false],[B,'101',true]]){
  const row=(await result(await preview(site),200)).data;assert.deepEqual(row,{target:{id:TARGET,login:'friend',name:'Friend '+ch},blocked,broadcasterId:ch,connectionId:'link-'+ch});assert.doesNotMatch(JSON.stringify(row),/PRIVATE_/);
 }
 for(const q of ['self','missing'])assert.equal((await result(await preview(B,q),200)).data.target,null);
 await result(await preview(B,'friend',{actor:'a'}),401);await result(await preview(B,'friend',{actor:'viewer'}),403);
 await result(await f.route('account-blocks?kind=target&query=friend&after=x'),400);
 f.mode('block-cursor');await result(await preview(),502);f.mode('block-wrong-row');await result(await preview(),502);f.mode('block-duplicate');await result(await preview(),502);f.mode('ok');
 for(const [body,status] of [[{confirmed:false},400],[{expectedBroadcasterId:'100'},409],[{expectedConnectionId:'link-100'},409],[{userId:'9002'},409],[{expectedBlocked:false},400],[{targetLogin:'friend',extra:true},400]])await result(await write(B,true,{body}),status);
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
 f.mode('target-changed');await result(await write(B,true),409);f.mode('ok');
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await write(B,true),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.mode('audit-fail');await result(await write(B,true),503);f.mode('ok');assert.equal(f.effects().length,0);
 assert.deepEqual((await result(await write(A,false),200)).data,{ok:true,blocked:true});assert.equal(f.blocks['100'],true);assert.equal(f.blocks['101'],true);
 assert.deepEqual((await result(await write(B,true),200)).data,{ok:true,blocked:false});assert.equal(f.blocks['100'],true);assert.equal(f.blocks['101'],false);
 await result(await write(B,true),409);await result(await write(A,false),409);assert.equal(f.effects().length,2);assert.equal(f.audit().length,2);
 assert.deepEqual(f.effects().map(x=>[x.ch,x.method,x.q]),[['100','PUT',{target_user_id:TARGET}],['101','DELETE',{target_user_id:TARGET}]]);
 f.mode('block-no-effect');await result(await write(B,false),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,3);f.mode('ok');
 f.mode('lost');await result(await write(B,false),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,4);f.mode('ok');
 f.writeHook(()=>f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled');await result(await write(B,false),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,5);
 f.env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(['user:read:blocked_users']),B);await result(await preview(),403);await result(await write(B,true),403);assert.equal(f.effects().length,5);
 assert.doesNotMatch(JSON.stringify(f.audit()),/Friend|PRIVATE_BLOCK|9001/);
});

test('single exact own VOD deletion requires typed target confirmation, fresh metadata and verified absence',async t=>{
 const f=await fixture(t),preview=(site=B,id='7001',opts={})=>f.route('vod-delete?kind=target&query='+id,{site,...opts});
 const expected=async(site)=>{const r=(await result(await preview(site),200)).data;return r.target;};
 const ea=await expected(A),eb=await expected(B);
 assert.deepEqual(ea,{id:'7001',title:'VOD 100 <img src=x>',createdAt:'2025-01-02T03:04:05.000Z',type:'archive',durationSeconds:3723});
 assert.equal(eb.title,'VOD 101 <img src=x>');
 const write=(site,video,opts={})=>f.route('vod-delete',{site,method:'POST',...opts,body:{action:'delete-video',confirmed:true,confirmation:'TÖRLÉS '+video.id,expectedVideo:video,expectedBroadcasterId:site===A?'100':'101',expectedConnectionId:site===A?'link-100':'link-101',...(opts.body??{})}});
 assert.equal((await result(await preview(B,'7002'),200)).data.target,null);
 f.mode('vod-foreign');await result(await preview(),502);f.mode('ok');
 await result(await preview(B,'7001',{actor:'a'}),401);await result(await preview(B,'7001',{actor:'viewer'}),403);
 await result(await f.route('vod-delete?kind=target&query=7001,7002'),400);
 for(const [body,status] of [[{confirmed:false},400],[{confirmation:'TÖRLÉS'},400],[{confirmation:'TÖRLÉS 7002'},400],[{expectedBroadcasterId:'100'},409],[{expectedConnectionId:'link-100'},409],[{extra:true},400],[{expectedVideo:{...eb,title:'Old'}},409],[{expectedVideo:{...eb,createdAt:'2025-02-30T00:00:00.000Z'}},400],[{expectedVideo:{...eb,type:'clip'}},400]])await result(await write(B,eb,{body}),status);
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
 f.mode('vod-title-changed');await result(await write(B,eb),409);f.mode('ok');
 f.mode('audit-fail');await result(await write(B,eb),503);f.mode('ok');assert.equal(f.effects().length,0);
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await write(B,eb),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 assert.deepEqual((await result(await write(A,ea),200)).data,{ok:true,videoId:'7001'});assert.equal(f.videos['100'],null);assert.ok(f.videos['101']);
 await result(await write(A,ea),409);assert.equal(f.effects().length,1);
 f.mode('vod-no-effect');await result(await write(B,eb),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.ok(f.videos['101']);f.mode('ok');
 f.mode('lost');await result(await write(B,eb),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');f.mode('ok');
 assert.deepEqual((await result(await write(B,eb),200)).data,{ok:true,videoId:'7001'});assert.equal(f.videos['101'],null);assert.equal(f.effects().length,4);
 assert.deepEqual(f.effects().map(x=>[x.ch,x.method,x.q]),[['100','DELETE',{id:'7001'}],['101','DELETE',{id:'7001'}],['101','DELETE',{id:'7001'}],['101','DELETE',{id:'7001'}]]);
 assert.match(JSON.stringify(f.audit()),/videoId/);assert.doesNotMatch(JSON.stringify(f.audit()),/img src|VOD 10/);
 f.env.TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY='disabled';await result(await preview(),403);await result(await write(B,eb),403);assert.equal(f.effects().length,4);
});

test('own application authorization diagnostic intersects only current local scopes across tenant and never leaks app-wide grant',async t=>{
 const f=await fixture(t),route=(site=B,opts={})=>f.route('authorization-read?kind=own',{site,...opts});
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(['user:read:subscriptions','user:manage:chat_color']),A);
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify(['channel:manage:videos','user:manage:blocked_users']),B);
 for(const [site,ch,confirmed,unconfirmed] of [[A,'100',['user:read:subscriptions'],['user:manage:chat_color']],[B,'101',['channel:manage:videos'],['user:manage:blocked_users']]]){
  const r=(await result(await route(site),200)).data;const {capabilityReview,...grant}=r;assert.deepEqual(grant,{scope:'site-local-app-grant',hasAuthorized:true,confirmedScopes:confirmed,unconfirmedScopes:unconfirmed,broadcasterId:ch,connectionId:'link-'+ch});
  assert.equal(capabilityReview.rows.length,23);const by=id=>capabilityReview.rows.find(x=>x.id===id);assert.equal(by('extension-analytics').stageEnabled,site===A);assert.equal(by('vod-delete').scopeStatus,site===B?'confirmed':'missing');assert.equal(by('account-block').scopeStatus,site===B?'unconfirmed':'missing');assert.equal(by('vod-delete').providerAvailability,'unknown');assert.equal(by('conduits').state,'blocked');
  assert.doesNotMatch(JSON.stringify(r),/user:read:email|PRIVATE_APP|app-token/);
 }
 assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
 const prior=f.calls.length;await result(await route(B,{actor:'a'}),401);await result(await route(B,{actor:'viewer'}),403);
 await result(await f.route('authorization-read?kind=own&user_id=100'),400);
 f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='disabled';await result(await route(),403);f.env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';assert.equal(f.calls.length,prior);
 f.mode('auth-foreign');await result(await route(),502);f.mode('auth-malformed');await result(await route(),502);f.mode('auth-oversized');await result(await route(),502);f.mode('auth-token-fail');await result(await route(),502);
 f.mode('auth-ungranted');const r=(await result(await route(),200)).data;assert.equal(r.hasAuthorized,false);assert.deepEqual(r.confirmedScopes,[]);assert.deepEqual(r.unconfirmedScopes,['channel:manage:videos','user:manage:blocked_users']);f.mode('ok');
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await route(),403);assert.equal(f.effects().length,0);assert.equal(f.audit().length,0);
});


test('manual own whisper exact current recipient and message: one-shot, separation, no private audit or delivery claim',async t=>{
 const f=await fixture(t);f.env.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY='enabled';
 const scope='user:manage:whispers',read='whisper-send?kind=target&query=friend',body=ch=>({action:'whisper',confirmed:true,targetLogin:'friend',targetUserId:TARGET,message:'Private '+ch+' <img src=x>',expectedBroadcasterId:ch,expectedConnectionId:'link-'+ch});
 await result(await f.route(read),403,'TWITCH_EXTRA_SCOPE_REQUIRED');
 for(const site of [A,B])setOwnReadScopes(f,[scope],site);
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  const target=(await result(await f.route(read,{site}),200)).data;
  assert.equal(target.target.id,TARGET);assert.equal(target.target.name,'Friend '+ch);assert.equal(target.broadcasterId,ch);assert.equal(target.connectionId,'link-'+ch);assert.doesNotMatch(JSON.stringify(target),/PRIVATE_EMAIL|https:/);
 }
 const post=(ch='101',extra={},options={})=>f.route('whisper-send',{method:'POST',body:{...body(ch),...extra},...options});
 let n=f.calls.length;
 await result(await f.route(read,{actor:'a'}),401);await result(await f.route(read,{actor:'viewer'}),403);
 await result(await post('101',{}, {actor:'a'}),401);await result(await post('101',{}, {actor:'viewer'}),403);await result(await post('101',{}, {headers:{Origin:OA}}),403);
 for(const invalid of [{confirmed:false},{targetUserId:'0'},{targetLogin:'@friend'},{message:' Private 101 <img src=x>'},{message:'a\nb'},{message:'\u202eabc'},{message:'x'.repeat(501)},{expectedBroadcasterId:undefined},{expectedConnectionId:undefined},{senderId:'100'}])await result(await post('101',invalid),400);
 await result(await post('101',{expectedBroadcasterId:'100'}),409);await result(await post('101',{expectedConnectionId:'link-100'}),409);
 assert.equal(f.calls.length,n);
 f.env.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY='disabled';await result(await f.route(read),403);await result(await post(),403);assert.equal(f.calls.length,n);f.env.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY='enabled';
 f.mode('target-changed');await result(await post(),409,'TWITCH_WHISPER_PRECONDITION_FAILED');f.mode('ok');assert.equal(f.effects().length,0);
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await post(),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");assert.equal(f.effects().length,0);
 f.mode('audit-fail');await result(await post(),503,'TWITCH_EXTRA_AUDIT_UNAVAILABLE');f.mode('ok');assert.equal(f.effects().length,0);
 for(const [site,ch] of [[A,'100'],[B,'101']]){const sent=(await result(await post(ch,{}, {site}),200)).data;assert.deepEqual(sent,{accepted:true,deliveryConfirmed:false});assert.doesNotMatch(JSON.stringify(sent),/Private|friend|9001/);}
 assert.deepEqual(f.effects().map(x=>[x.ch,x.method,x.q]),[['100','POST',{from_user_id:'100',to_user_id:TARGET}],['101','POST',{from_user_id:'101',to_user_id:TARGET}]]);
 f.mode('lost');await result(await post(),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,3);
 f.mode('whisper-denied');await result(await post(),403);assert.equal(f.effects().length,4);
 assert.doesNotMatch(JSON.stringify(f.audit()),/Private|friend|9001|PRIVATE_PROVIDER_RESPONSE/);
});
