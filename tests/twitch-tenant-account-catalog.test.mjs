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
const A='site-default',B='site-other',OA='https://creator.test',OB='https://other.test',SCOPES=['user:read:subscriptions','user:manage:chat_color','user:edit'];
const KEY='synthetic-key',CLIENT='synthetic-client',SECRET='synthetic-secret',TARGET='9001';
const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'];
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
 const calls=[],colors={'100':'#0000FF','101':'#008000'},descriptions={'100':'A <img src=x>','101':'B description'};let readHook,writeHook,auditHook,epochHook,mode='ok',expectedChannel='101',sessionCounter=0;
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...v){params=v;return this;},async first(){const row=stmt.get(...params)??null;if(sql.includes(' AS sessionValid')){const h=epochHook;epochHook=null;h?.();}return row;},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(statements){if(mode==='audit-fail')throw Error('private db failure');const r=await Promise.all(statements.map(s=>s.run()));const h=auditHook;auditHook=null;h?.();return r;}};
 const env={...enabled,DB,SITE_HOST_BINDINGS:JSON.stringify({'creator.test':A,'other.test':B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:SECRET,TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
 mockFetch=async(input,init={})=>{
  const u=new URL(String(input)),method=init.method??'GET',ch=expectedChannel,title='Name '+ch+' <img src=x>',q=Object.fromEntries(u.searchParams);
  calls.push({path:u.pathname,method,q,ch});assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer token-'+ch);
  if(method==='PUT'){
   assert.ok(db.prepare('SELECT count(*) n FROM audit_log WHERE entity_id=?').get((ch==='100'?A:B)+':'+ch).n,'audit before effect');
   const h=writeHook;writeHook=null;h?.();if(mode==='lost')throw Error('private network');
   if(u.pathname==='/helix/chat/color'){assert.deepEqual(q,{user_id:ch,color:'red'});colors[ch]='#FF0000';return new Response(null,{status:204});}
   assert.equal(u.pathname,'/helix/users');assert.deepEqual(q,{description:'New '+ch});descriptions[ch]=q.description;
   return Response.json({data:[{id:mode==='foreign-write'?'999':ch,description:mode==='wrong-description'?'wrong':q.description,email:'PRIVATE_EMAIL'}]});
  }
  assert.equal(method,'GET');const h=readHook;readHook=null;h?.();
  switch(u.pathname){
   case '/helix/chat/color':assert.deepEqual(q,{user_id:ch});return Response.json({data:[{user_id:mode==='foreign'?'999':ch,user_name:title,color:colors[ch]}]});
   case '/helix/users':assert.deepEqual(q,{id:ch});return Response.json({data:[{id:mode==='foreign'?'999':ch,display_name:title,description:descriptions[ch],email:'PRIVATE_EMAIL',profile_image_url:'https://evil.test/image'}]});
   case '/helix/chat/emotes/set':assert.deepEqual(q,{emote_set_id:'set-opaque:1'});return Response.json({data:[{id:'emote-1',name:title,emote_set_id:mode==='foreign'?'other':'set-opaque:1',emote_type:'subscriptions',format:['static'],theme_mode:['dark'],scale:['1.0'],owner_id:ch}]});
   case '/helix/games':assert.deepEqual(q,{id:'20'});return Response.json({data:[{id:mode==='foreign'?'99':'20',name:title,igdb_id:'111',box_art_url:'https://evil.test/img'}]});
   case '/helix/games/top':assert.deepEqual(q,{first:'20',...(q.after?{after:'opaque/'+ch+'=='}:{})});return Response.json({data:[{id:'20',name:title,igdb_id:'',box_art_url:'https://evil.test/img'}],pagination:q.after&&mode!=='same-cursor'?{}:{cursor:'opaque/'+ch+'=='}});
   case '/helix/search/channels':assert.deepEqual(q,{query:'friend query',first:'20',...(q.after?{after:'opaque/'+ch+'=='}:{})});return Response.json({data:[{id:TARGET,broadcaster_login:'friend',display_name:title,game_id:'20',game_name:'Game',is_live:false,title:'Current',started_at:''}],pagination:q.after&&mode!=='same-cursor'?{}:{cursor:'opaque/'+ch+'=='}});
   case '/helix/teams/channel':assert.deepEqual(q,{broadcaster_id:ch});return Response.json({data:[{broadcaster_id:mode==='foreign'?'999':ch,id:'30',team_name:'team',team_display_name:title,created_at:null,thumbnail_url:'https://evil.test/team',info:'PRIVATE_HTML'}]});
   case '/helix/teams':assert.deepEqual(q,{id:'30'});return Response.json({data:[{id:mode==='foreign'?'99':'30',team_name:'team',team_display_name:title,created_at:null,thumbnail_url:'https://evil.test/team',info:'PRIVATE_HTML',users:[]}]});
   case '/helix/subscriptions/user':assert.deepEqual(q,{broadcaster_id:TARGET,user_id:ch});if(mode==='no-sub')return Response.json({message:'private'}, {status:404});if(mode==='no-access')return Response.json({message:'private'}, {status:403});return Response.json({data:[{broadcaster_id:mode==='foreign'?'999':TARGET,broadcaster_login:'friend',broadcaster_name:title,tier:ch==='100'?'1000':'3000',is_gift:ch==='100'}]});
   case '/helix/users/extensions/list':{
    assert.deepEqual(q,{});const ext={id:'same-extension',version:'1.0',name:title,can_activate:ch==='100',type:['panel'],private:'PRIVATE_EXTENSION'};
    if(mode==='malformed')return Response.json({data:[ext,ext]});if(mode==='provider-denied')return Response.json({message:'PRIVATE_EXTENSION'},{status:403});
    return Response.json({data:[ext]});
   }
   case '/helix/users/extensions':{
    assert.deepEqual(q,{});return Response.json({data:{panel:{'1':{id:'same-extension',version:'1.0',name:title,active:true,private:'PRIVATE_EXTENSION'},'2':{active:false,id:'foreign-hidden'}}}});
   }
   case '/helix/guest_star/channel_settings':assert.deepEqual(q,{broadcaster_id:ch,moderator_id:ch});return Response.json({data:[{is_moderator_send_live_enabled:ch==='100',slot_count:4,is_browser_source_audio_enabled:ch==='101',group_layout:'TILED',browser_source_token:'PRIVATE_BROWSER_SOURCE'}]});
   case '/helix/guest_star/session':{
    assert.deepEqual(q,{broadcaster_id:ch,moderator_id:ch});sessionCounter++;const media={is_host_enabled:true,is_guest_enabled:ch==='100',is_available:true};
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
 return{db,env,calls,route,write,colors,descriptions,mode(v){mode=v;sessionCounter=0;},readHook(f){readHook=f;},epochHook(f){epochHook=f;},writeHook(f){writeHook=f;},auditHook(f){auditHook=f;},audit:()=>db.prepare('SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid').all(),effects:()=>calls.filter(c=>c.method!=='GET')};
}
const result=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get('Cache-Control'),'no-store');return body;};
const reads=['chat-color','own-profile','emote-sets&query=set-opaque%3A1','games&query=20','top-games','search-channels&query=friend%20query','channel-teams','team&query=30','check-subscription&query='+TARGET];
const p=kind=>'catalog-read?kind='+kind;
test('all nine tenant catalog views fence exact actor and bounded public target across two current grants',async t=>{
 const f=await fixture(t);
 for(const [site,ch] of [[A,'100'],[B,'101']]){
  for(const kind of reads){const response=(await result(await f.route(p(kind),{site}),200)).data;assert.equal(response.items.length,1);const row=response.items[0];assert.match(JSON.stringify(row),new RegExp('Name '+ch));assert.doesNotMatch(JSON.stringify(row),/PRIVATE_EMAIL|PRIVATE_HTML|https:\/\/evil|imageUrl|ownerId/);}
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
 for(const scope of SCOPES.slice(1))assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:'disabled'},B,[scope],true),false);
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
