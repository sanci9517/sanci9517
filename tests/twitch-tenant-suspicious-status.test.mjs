import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {tenantTwitchOAuthScopesAllowed} from '../src/core/twitch-tenant-oauth-policy.ts';
// Import route only after deny-by-default network interception. No live sanctions.
const originalFetch=globalThis.fetch;let mockFetch=null;
globalThis.fetch=(...args)=>{if(!mockFetch)throw Error('Unmocked network forbidden');return mockFetch(...args);};
const {socialProviderRoute}=await import('../src/routes/integrations/social.ts');
after(()=>{globalThis.fetch=originalFetch;});
const A='site-default',B='site-other',OA='https://creator.test',OB='https://other.test',SCOPE='moderator:manage:suspicious_users';
const KEY='synthetic-key',CLIENT='synthetic-client',SECRET='synthetic-secret',TARGET='9001';
const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY'];
const enabled=Object.fromEntries(flags.map(f=>[f,'enabled']));
const path='/api/integrations/twitch/suspicious-status',query='?kind=target&query=viewer_1';
const action=(status='RESTRICTED')=>({action:'suspicious-status',targetLogin:'viewer_1',targetUserId:TARGET,status});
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
   db.prepare(`INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`).run('link-'+channel,site,actor,channel,'creator_'+channel,at.ciphertext,at.iv,rt.ciphertext,rt.iv,JSON.stringify([SCOPE]),new Date(Date.now()+3600000).toISOString(),new Date().toISOString());}
 }
 const calls=[];let lookupHook,sharedHook,auditHook,writeHook,mode='ok',expectedChannel='101',expectedTarget='viewer_1';
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...v){params=v;return this;},async first(){return stmt.get(...params)??null;},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(statements){if(mode==='audit-fail')throw Error('secret db failure');const r=await Promise.all(statements.map(s=>s.run()));const h=auditHook;auditHook=null;h?.();return r;}};
 const env={...enabled,DB,SITE_HOST_BINDINGS:JSON.stringify({'creator.test':A,'other.test':B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:SECRET,TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
 mockFetch=async(input,init={})=>{
  const u=new URL(String(input)),method=init.method??'GET',body=init.body?JSON.parse(init.body):null;
  calls.push({path:u.pathname,method,query:Object.fromEntries(u.searchParams),body,channel:expectedChannel});
  assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer token-'+expectedChannel);
  if(u.pathname==='/helix/users'){
   assert.equal(method,'GET');assert.deepEqual([...u.searchParams],[['login',expectedTarget]]);
   const h=lookupHook;lookupHook=null;h?.();
   if(mode==='missing')return Response.json({data:[]});
   const row={id:mode==='own'?expectedChannel:mode==='mismatch-id'?'9010':TARGET,login:mode==='wrong-login'?'other_user':expectedTarget,display_name:'<img> '+expectedChannel,broadcaster_type:'',created_at:'2025-01-01T00:00:00Z',profile_image_url:'https://static-cdn.jtvnw.net/profile-images-1/name.png',email:'private email',description:'private profile'};
   return Response.json({data:mode==='duplicate'?[row,row]:[row]});
  }
  if(u.pathname==='/helix/shared_chat/session'){
   assert.equal(method,'GET');assert.deepEqual([...u.searchParams],[['broadcaster_id',expectedChannel]]);
   const h=sharedHook;sharedHook=null;h?.();
   if(mode==='shared-unverified')return Response.json({data:[{}]});
   return Response.json({data:mode==='shared'?[{session_id:'same-id',host_broadcaster_id:'102',participants:[{broadcaster_id:'102'},{broadcaster_id:expectedChannel}],created_at:'2026-01-01T01:00:00Z',updated_at:'2026-01-01T01:00:00Z'}]:[]});
  }
  assert.equal(u.pathname,'/helix/moderation/suspicious_users');assert.equal(u.searchParams.get('broadcaster_id'),expectedChannel);assert.equal(u.searchParams.get('moderator_id'),expectedChannel);
  assert.ok(db.prepare('SELECT count(*) n FROM audit_log WHERE entity_id=?').get((expectedChannel==='100'?A:B)+':'+expectedChannel).n);
  assert.ok(['POST','DELETE'].includes(method));const status=method==='POST'?body.status:'NO_TREATMENT';
  if(method==='POST'){assert.deepEqual(body,{user_id:TARGET,status});assert.equal(u.searchParams.size,2);}else{assert.equal(body,null);assert.equal(u.searchParams.get('user_id'),TARGET);assert.equal(u.searchParams.size,3);}
  const h=writeHook;writeHook=null;h?.();
  if(mode==='lost')throw Error('private upstream transport');
  if(mode==='provider-reject')return Response.json({message:'private rejected'}, {status:400});
  return Response.json({data:[{broadcaster_id:mode==='foreign-result'?'999':expectedChannel,moderator_id:expectedChannel,user_id:mode==='wrong-target-result'?'9990':TARGET,status:mode==='wrong-status-result'?'ACTIVE_MONITORING':status,types:['DETECTED_BAN_EVADER'],updated_at:'2026-01-01T00:00:00Z'}]});
 };
 t.after(()=>{mockFetch=null;});
 const route=(method,body,{site=B,actor=site===A?'a':'b',origin=site===A?OA:OB,headers={},q=method==='GET'?query:'',confirm=true}={})=>{
  expectedChannel=site===A?'100':'101';
  const req=new Request(origin+path+q,{method,headers:{Cookie:'sanci9517_session='+tokens[actor],Origin:origin,'Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(confirm?{confirmed:true,expectedBroadcasterId:expectedChannel,...body}:body)}:{})});
  return socialProviderRoute(req,env,'twitch','suspicious-status',site);
 };
 return{db,env,calls,route,mode(v){mode=v;},lookupHook(f){lookupHook=f;},sharedHook(f){sharedHook=f;},auditHook(f){auditHook=f;},writeHook(f){writeHook=f;},audit:()=>db.prepare('SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid').all(),effects:()=>calls.filter(c=>c.method!=='GET')};
}
const result=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get('Cache-Control'),'no-store');return body;};
test('suspicious-status precise stage + least-privilege scope does not open legacy actions',()=>{
 for(const site of ['site-a','site-b']){
  const q=new URLSearchParams(query.slice(1));assert.equal(tenantAdministrationAllowed(enabled,site,path,'GET',false,q),true);assert.equal(tenantAdministrationAllowed(enabled,site,path,'POST'),true);
  for(const flag of flags){const off={...enabled,[flag]:'disabled'};assert.equal(tenantAdministrationAllowed(off,site,path,'GET',false,q),false,flag);assert.equal(tenantAdministrationAllowed(off,site,path,'POST'),false,flag);assert.equal(tenantTwitchOAuthScopesAllowed({...off,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},site,[SCOPE],true),false,flag);}
  for(const raw of ['','kind=target','kind=target&query=Mixed','kind=target&query=a&query=b','kind=target&query=a&after=x','kind=target&query=a&siteId=site-a','kind=other&query=a'])assert.equal(tenantAdministrationAllowed(enabled,site,path,'GET',false,new URLSearchParams(raw)),false,raw);
  for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(enabled,site,path,method,false,q),false);
  assert.equal(tenantAdministrationAllowed(enabled,site,path,'GET',true,q),false);assert.equal(tenantAdministrationAllowed(enabled,site,path,'POST',false,q),false);
  assert.equal(tenantAdministrationAllowed(enabled,site,'/api/integrations/twitch/moderation-extra','POST'),false);
  const oauth={...enabled,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'};assert.equal(tenantTwitchOAuthScopesAllowed(oauth,site,[SCOPE],true),true);assert.equal(tenantTwitchOAuthScopesAllowed(oauth,site,[SCOPE],false),false);assert.equal(tenantTwitchOAuthScopesAllowed(oauth,site,['moderator:read:suspicious_users'],true),false);
 }
});
test('exact profile lookup and confirmed add/remove are tenant-bound, audit-minimized and never disclose classification',async t=>{
 const f=await fixture(t);
 const a=await result(await f.route('GET',null,{site:A}),200),b=await result(await f.route('GET'),200);
 assert.deepEqual(a.data,{id:TARGET,login:'viewer_1',name:'<img> 100'});assert.deepEqual(b.data,{id:TARGET,login:'viewer_1',name:'<img> 101'});assert.equal(f.audit().length,0);
 for(const [site,status] of [[A,'ACTIVE_MONITORING'],[B,'RESTRICTED'],[B,'NO_TREATMENT']]){
  const response=await result(await f.route('POST',action(status),{site}),200);assert.deepEqual(response.data,{status});assert.doesNotMatch(JSON.stringify(response),/DETECTED_BAN_EVADER|viewer_1|token-/);
 }
 assert.deepEqual(f.effects().map(x=>[x.channel,x.method,x.body?.status??x.query.user_id]),[['100','POST','ACTIVE_MONITORING'],['101','POST','RESTRICTED'],['101','DELETE',TARGET]]);
 assert.deepEqual(f.audit().map(x=>[x.user_id,x.action,x.entity_id,x.metadata_json]),[['a','integration.twitch.moderation.suspicious_status_requested',A+':100','{}'],['b','integration.twitch.moderation.suspicious_status_requested',B+':101','{}'],['b','integration.twitch.moderation.suspicious_status_requested',B+':101','{}']]);
 for(const opts of [{actor:'a'},{actor:'viewer'},{origin:OA}]){const n=f.calls.length;await result(await f.route('GET',null,opts),opts.actor==='viewer'?403:401);await result(await f.route('POST',action(),opts),opts.actor==='viewer'?403:401);assert.equal(f.calls.length,n);}
});
test('suspicious writes refuse missing confirmation, wrong IDs, expired/foreign grant, shared chat, stage drift and revoked role before effects',async t=>{
 const f=await fixture(t);
 for(const [payload,opts] of [[action(),{confirm:false}],[{...action(),targetLogin:'Bad'},{}],[{...action(),targetUserId:'0'},{}],[{...action(),status:'BAN'},{}],[{...action(),moderatorId:'100'},{}],[{...action(),expectedBroadcasterId:'100'},{}],[action(),{headers:{Origin:OA}}]]){
  const n=f.calls.length,r=await f.route('POST',payload,opts);assert.ok([400,403,409].includes(r.status));assert.equal(f.calls.length,n);
 }
 f.db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'");await result(await f.route('GET'),403,'TWITCH_EXTRA_SCOPE_REQUIRED');await result(await f.route('POST',action()),403,'TWITCH_EXTRA_SCOPE_REQUIRED');
 f.db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?').run(JSON.stringify([SCOPE]),B);
 for(const mode of ['missing','own','mismatch-id','shared']){f.mode(mode);await result(await f.route('POST',action()),409,'TWITCH_SUSPICIOUS_STATUS_PRECONDITION_FAILED');}
 for(const mode of ['wrong-login','duplicate','shared-unverified']){f.mode(mode);await result(await f.route('POST',action()),502);}
 f.mode('ok');f.lookupHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await result(await f.route('GET'),403);
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");f.sharedHook(()=>f.db.exec("UPDATE site_domains SET status='pending' WHERE site_id='site-other'"));await result(await f.route('POST',action()),403);
 f.db.exec("UPDATE site_domains SET status='verified' WHERE site_id='site-other'");f.lookupHook(()=>{f.env.TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY='disabled';});await result(await f.route('POST',action()),403);f.env.TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY='enabled';
 f.auditHook(()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='b'"));await result(await f.route('POST',action()),403);
 assert.equal(f.effects().length,0);f.db.exec("UPDATE site_memberships SET role='admin' WHERE user_id='b'");f.mode('audit-fail');await result(await f.route('POST',action()),503,'TWITCH_EXTRA_AUDIT_UNAVAILABLE');assert.equal(f.effects().length,0);
});
test('uncertain, mismatched and revoked-after-dispatch statuses are not retried or returned as success',async t=>{
 const f=await fixture(t);
 for(const mode of ['lost','foreign-result','wrong-target-result','wrong-status-result']){f.mode(mode);const prior=f.effects().length,r=await result(await f.route('POST',action()),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,prior+1);assert.doesNotMatch(JSON.stringify(r),/private upstream|DETECTED_BAN_EVADER|token-/);}
 f.mode('provider-reject');const previous=f.effects().length;await result(await f.route('POST',action()),400,'TWITCH_EXTRA_PROVIDER_REJECTED');assert.equal(f.effects().length,previous+1);
 f.mode('ok');f.writeHook(()=>f.db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'"));const n=f.effects().length;await result(await f.route('POST',action()),502,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(f.effects().length,n+1);
 await result(await f.route('GET',null,{site:A}),200);
});
