import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {adminTwitchPublicCountersRoute} from '../src/routes/admin/twitch-public-counters.ts';
import {creatorLiveRoute} from '../src/routes/public/creator-live.ts';
import {counterSettingsKey,createPublicCounterReader,projectCounter,parseCounterRecord, counterUnavailable} from '../src/core/twitch-public-counters.ts';
import {tenantAdministrationAllowed,twitchPublicCountersAllowed} from '../src/core/tenant-admin-boundary.ts';
import {requiredSiteRole} from '../src/core/auth/admin-tenant-gate.ts';
import {liveDefaults} from '../public/editor-v2/core/authored-live-content.js';
import worker from '../src/index.ts';

const A='site-default',B='site-other',OA='https://a.example.test',OB='https://b.example.test';
const CLIENT='counter-client',KEY='test-only-counter-key',SCOPES=['moderator:read:followers','channel:read:subscriptions'];
const endpoint='/api/admin/twitch-public-counters';
const publicEndpoint='/api/public/creator-live';
const flags={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.example.test':A,'b.example.test':B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
const response=async(r,status)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));assert.equal(r.headers.get('Cache-Control'),'no-store');return body;};
function doc(id,login,edit=()=>{}){
 const root={id:'root',type:'root',parentId:null,children:['group']};
 const group={id:'group',type:'section',parentId:'root',children:['followers','subs']};
 const nodes={root,group};for(const type of ['followers','subs'])nodes[type]={id:type,type,parentId:'group',children:[],metadata:{contentVersion:1},props:{...liveDefaults(type),channelLogin:login}};
 const page={id,rootId:'root',nodes,settings:{access:'public'}};edit(page);
 return JSON.stringify({type:'sanci-page-document',schemaVersion:1,activePageId:id,pages:{[id]:page}});
}
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('site-default','Creator A','active'),('site-other','Creator B','active');
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('a.example.test','site-default','verified','2026-01-01'),('b.example.test','site-other','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('editor','editor@test','Editor','admin',1);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('a','site-default','admin','active'),('b','site-other','admin','active'),('editor','site-other','editor','active');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
 access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
 CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL,updated_at TEXT);
 INSERT INTO site_settings VALUES('site','{"siteName":"existing legacy site"}',CURRENT_TIMESTAMP);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,published_slug TEXT,slug TEXT,content_json TEXT,published_content_json TEXT,is_published INTEGER,archived_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 `);
 // The deployed generation trigger is exercised rather than hand-mocked.
 db.exec(readFileSync(new URL('../scripts/pending/0054_twitch_managed_bot_registration.sql',import.meta.url),'utf8').split('CREATE TABLE IF NOT EXISTS twitch_managed_bot_registrations')[0]);
 const tokens={a:generateTenantSessionToken(),b:generateTenantSessionToken(),editor:generateTenantSessionToken()};
 for(const [actor,site,origin,channel] of [['a',A,OA,'101'],['b',B,OB,'102'],['editor',B,OB,null]]){
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hashTenantSessionToken(tokens[actor],site,new Request(origin)),actor,new Date(Date.now()+3600000).toISOString());
  if(channel){
   const encrypted=await encryptTwitchToken(KEY,'token-'+channel),refresh=await encryptTwitchToken(KEY,'refresh-'+channel);
   db.prepare(`INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`).run('connection-'+channel,site,actor,channel,'creator_'+channel,encrypted.ciphertext,encrypted.iv,refresh.ciphertext,refresh.iv,JSON.stringify(SCOPES),new Date(Date.now()+3600000).toISOString(),new Date().toISOString());
   db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?,?,?)').run('page-'+channel,site,'published','draft',doc('page-'+channel,'draftsecret'),doc('page-'+channel,'creator_'+channel),1,null);
  }
 }
 const calls=[],queries=[];let beforeRead=null,beforeBatch=null,providerHook=null,providerMode='ok';
 const DB={prepare(sql){const stmt=db.prepare(sql);const make=args=>({bind(...v){return make(v)},async first(){queries.push(sql);if(beforeRead){const hook=beforeRead;hook(sql);}return stmt.get(...args)??null;},async all(){queries.push(sql);return {success:true,results:stmt.all(...args)}} ,execute(){queries.push(sql);if(/RETURNING\b/i.test(sql))return {success:true,results:stmt.all(...args)};return {success:true,results:[],meta:stmt.run(...args)};}});return make([]);},async batch(stmts){if(beforeBatch){const hook=beforeBatch;beforeBatch=null;hook();}db.exec('BEGIN');try{const results=stmts.map(stmt=>stmt.execute());db.exec('COMMIT');return results;}catch(error){db.exec('ROLLBACK');throw error;}}};
 const env={DB,...flags};
 const reader=createPublicCounterReader({fetchImpl:async(url,init)=>{
  const u=new URL(url),token=init.headers.Authorization.split(' ')[1],channel=token.slice('token-'.length);calls.push({url:u,token});assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.ok(init.signal);assert.match(token,/^token-10[12]$/);
  if(providerHook){const hook=providerHook;providerHook=null;await hook();}
  if(providerMode==='revoked')return Response.json({message:'PRIVATE'} ,{status:401});
  if(providerMode==='redirect')return new Response(null,{status:302,headers:{Location:'https://evil.example'}});
  if(u.hostname==='id.twitch.tv'){
   assert.equal(u.pathname,'/oauth2/validate');assert.equal(u.search,'');return Response.json({client_id:CLIENT,user_id:providerMode==='foreign'?'999':channel,login:'creator_'+channel,scopes:providerMode==='missing-scope'?[SCOPES[0]]:providerMode==='duplicate-scope'?[...SCOPES,SCOPES[0]]:SCOPES,expires_in:providerMode==='expiring'?25:3600});
  }
  assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.headers['Client-Id'],CLIENT);assert.equal(u.searchParams.get('broadcaster_id'),channel);assert.deepEqual([...u.searchParams.keys()],['broadcaster_id','first']);assert.equal(u.searchParams.get('first'),'1');
  if(providerMode==='bad-count')return Response.json({total:-1,data:[{user_login:'PRIVATE-IDENTITY'}]});
  return Response.json({total:u.pathname.endsWith('/followers')?Number(channel):Number(channel)-100,data:[{user_login:'PRIVATE-IDENTITY',user_id:'987'}],points:456,extra:'PRIVATE-PROVIDER'});
 }});
 const admin=(site=B,{actor=site===A?'a':'b',origin=site===A?OA:OB,method='GET',body={followers:true,subscriptions:true,confirm:true},headers={},query=''}={})=>adminTwitchPublicCountersRoute(new Request(origin+endpoint+query,{method,headers:{Cookie:'sanci9517_session='+tokens[actor],Origin:origin,...headers},...(method==='PUT'?{body:JSON.stringify(body)}:{})}),env,site,reader);
 const publicRoute=(site=B,node='subs',{origin=site===A?OA:OB,slug='published',device='desktop',headers={},query=''}={})=>creatorLiveRoute(new Request(origin+publicEndpoint+'?'+new URLSearchParams({slug,node,device})+query,{headers:{'X-Creator-Live-Refresh':'1',...headers}}),env,site,{async read(){throw Error('Anonymous aggregate may never query provider');}});
 const stored=site=>db.prepare('SELECT value_json FROM site_settings WHERE key=?').get(counterSettingsKey(site))?.value_json;
 const expireCooldown=site=>{const mark=JSON.parse(stored(site));mark.attemptedAt=Date.now()-65_000;db.prepare('UPDATE site_settings SET value_json=? WHERE key=?').run(JSON.stringify(mark),counterSettingsKey(site));};
 return {db,env,tokens,calls,queries,admin,publicRoute,stored,expireCooldown,onRead(fn){beforeRead=fn;},onBatch(fn){beforeBatch=fn;},onProvider(fn){providerHook=fn;},mode(mode){providerMode=mode;}};
}

test('opt-in publishes only the selected real aggregate with an exact same-site published node; colliding node/slug and copied cookies never cross tenants',async t=>{
 const f=await fixture(t);assert.equal((await response(await f.publicRoute(),200)).data.state,'unavailable');
 for(const options of [{actor:'a'},{actor:'editor'},{origin:OA},{headers:{Origin:OA}},{headers:{'Sec-Fetch-Site':'cross-site'}},{body:{followers:true,subscriptions:true}},{body:{followers:true,subscriptions:true,confirm:true,siteId:A}},{query:'?siteId='+A}]){
  const r=await f.admin(B,{method:'PUT',...options});assert.ok(r.status>=400,JSON.stringify(options));
 }
 assert.equal(f.calls.length,0);assert.equal(f.stored(B),undefined);
 const a=await response(await f.admin(A,{method:'PUT',body:{followers:true,subscriptions:false,confirm:true}}),200),b=await response(await f.admin(B,{method:'PUT'}),200);
 assert.equal(a.data.followers.aggregateCount,101);assert.equal(a.data.subscriptions.enabled,false);assert.equal(b.data.followers.aggregateCount,102);assert.equal(b.data.subscriptions.aggregateCount,2);
 assert.equal(f.calls.length,5,'A only validated+followers, B validated+both');
 const before=f.calls.length,readStart=f.queries.length;
 assert.equal((await response(await f.publicRoute(A,'followers'),200)).data.aggregateCount,101);
 assert.deepEqual((await response(await f.publicRoute(A,'subs'),200)).data,counterUnavailable());
 const result=await response(await f.publicRoute(B,'subs',{headers:{'X-Site-ID':A,'X-Forwarded-Host':'a.example.test'}}),200);
 assert.equal(result.data.aggregateCount,2);assert.deepEqual(Object.keys(result.data).sort(),['aggregateCount','observedAt','state']);
 assert.equal((await response(await f.publicRoute(B,'subs',{origin:OA}),200)).data.state,'unavailable');
 assert.equal(f.calls.length,before);assert.ok(f.queries.slice(readStart).every(sql=>!sql.includes('ciphertext')&&!sql.includes('refresh_token')));
 for(const site of [A,B])assert.doesNotMatch(f.stored(site),/PRIVATE|token-10|refresh-10|"987"|"points"|"scopesJson"/);
 assert.equal(f.db.prepare("SELECT value_json FROM site_settings WHERE key='site'").get().value_json,'{"siteName":"existing legacy site"}');
 assert.equal(f.db.prepare('SELECT count(*) n FROM audit_log').get().n,2);
 assert.doesNotMatch(JSON.stringify(f.db.prepare('SELECT * FROM audit_log').all()),/PRIVATE|token-10|aggregateCount/);
});
test('public sample rejects draft/detached/hidden/archived/changed bindings and grant expiry/revocation/reconnect immediately; no provider work',async t=>{
 const f=await fixture(t);await response(await f.admin(B,{method:'PUT'}),200);
 const start=f.calls.length,route=()=>f.publicRoute();
 for(const mutate of [p=>p.nodes.group.children=[],p=>p.nodes.subs.visibility={desktop:false},p=>p.nodes.group.visibility=false,p=>p.nodes.subs.metadata={},p=>p.nodes.subs.props.channelLogin='creator_101',p=>p.nodes.subs.children=['followers'],p=>p.settings.access='private']){
  f.db.prepare('UPDATE pages SET published_content_json=? WHERE site_id=?').run(doc('page-102','creator_102',mutate),B);
  const r=await route();assert.ok(r.status===404||(await r.json()).data.state==='unavailable');
 }
 f.db.prepare('UPDATE pages SET published_content_json=? WHERE site_id=?').run(doc('page-102','creator_102'),B);
 assert.equal((await f.publicRoute(B,'subs',{slug:'draft'})).status,404);
 f.onRead(sql=>{if(sql.includes('JOIN site_settings t ON t.key=? JOIN pages')){f.onRead(null);f.db.exec("UPDATE pages SET is_published=0 WHERE site_id='site-other'");}});
 assert.deepEqual((await response(await route(),200)).data,counterUnavailable());
 f.db.exec("UPDATE pages SET is_published=1 WHERE site_id='site-other'; UPDATE site_twitch_connections SET status='revoked' WHERE site_id='site-other'");
 assert.deepEqual((await response(await route(),200)).data,counterUnavailable());
 f.db.exec("UPDATE site_twitch_connections SET status='connected' WHERE site_id='site-other'");
 assert.deepEqual((await response(await route(),200)).data,counterUnavailable(),'new generation may not inherit consent');
 f.expireCooldown(B);await response(await f.admin(B,{method:'PUT'}),200);
 f.db.exec("UPDATE site_twitch_connections SET access_token_expires_at='2020-01-01' WHERE site_id='site-other'");
 assert.deepEqual((await response(await route(),200)).data,counterUnavailable());
 assert.equal(f.calls.length,start+3);
});
test('withdrawal, logout, role downgrade, host reassignment and reconnect during provider I/O cannot publish the pending sample',async t=>{
 for(const reason of ['withdraw','logout','role','domain','reconnect','scope']){
  const f=await fixture(t);
  f.onProvider(async()=>{
   if(reason==='withdraw')await response(await f.admin(B,{method:'PUT',body:{followers:false,subscriptions:false,confirm:true}}),200);
   else if(reason==='logout')f.db.exec("DELETE FROM sessions WHERE user_id='b'");
   else if(reason==='role')f.db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other'");
   else if(reason==='domain')f.db.exec("UPDATE site_domains SET status='pending' WHERE site_id='site-other'");
   else if(reason==='reconnect')f.db.exec("UPDATE site_twitch_connections SET broadcaster_id='999' WHERE site_id='site-other'");
   else f.db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'");
  });
  await response(await f.admin(B,{method:'PUT'}),409);
  assert.notEqual(JSON.parse(f.stored(B)).state,'sample',reason);
  assert.deepEqual((await response(await f.publicRoute(),200)).data,counterUnavailable(),reason);
  await response(await f.admin(A,{method:'PUT'}),200);
  assert.equal((await response(await f.publicRoute(A,'followers'),200)).data.aggregateCount,101);
 }
});
test('missing scope/provider validation failure, redirect, near expiry, malformed counts fail closed; cooldown cannot bypass immediate opt-out',async t=>{
 for(const mode of ['foreign','missing-scope','duplicate-scope','redirect','revoked','expiring','bad-count']){
  const f=await fixture(t);f.mode(mode);await response(await f.admin(B,{method:'PUT'}),503);assert.deepEqual((await response(await f.publicRoute(),200)).data,counterUnavailable(),mode);
  if(['foreign','missing-scope','duplicate-scope','redirect','revoked'].includes(mode))assert.equal(f.calls.length,1);
 }
 const f=await fixture(t);await response(await f.admin(B,{method:'PUT'}),200);
 const calls=f.calls.length;
 await response(await f.admin(B,{method:'PUT'}),429);assert.equal((await response(await f.publicRoute(),200)).data.aggregateCount,2);
 await response(await f.admin(B,{method:'PUT',body:{followers:true,subscriptions:false,confirm:true}}),429);assert.deepEqual((await response(await f.publicRoute(),200)).data,counterUnavailable());
 await response(await f.admin(B,{method:'PUT',body:{followers:false,subscriptions:false,confirm:true}}),200);
 await response(await f.admin(B,{method:'PUT'}),429);assert.equal(f.calls.length,calls);
 f.expireCooldown(B);f.db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'");await response(await f.admin(B,{method:'PUT'}),503);assert.equal(f.calls.length,calls);
});
test('same transaction actor fence prevents marker write if session or role is revoked between protected read and commit',async t=>{
 for(const reason of ['session','role','site','domain']){
  const f=await fixture(t);f.onBatch(()=>{
   if(reason==='session')f.db.exec("DELETE FROM sessions WHERE user_id='b'");
   if(reason==='role')f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'");
   if(reason==='site')f.db.exec("UPDATE sites SET status='archived' WHERE id='site-other'");
   if(reason==='domain')f.db.exec("UPDATE site_domains SET status='pending' WHERE site_id='site-other'");
  });
  await response(await f.admin(B,{method:'PUT'}),409);assert.equal(f.stored(B),undefined);assert.equal(f.calls.length,0);assert.equal(f.db.prepare('SELECT count(*) n FROM audit_log').get().n,0);
 }
});
test('projection age/zero/invalid records and method-specific tenant eligibility are bounded',()=>{
 const now=Date.now(),grant={connectionId:'test',broadcasterId:'101',login:'creator_101',generation:'a'.repeat(32),scopesJson:JSON.stringify(SCOPES),expiresAt:new Date(now+3600000).toISOString()};
 const record={version:1,siteId:A,revision:'r',selection:{followers:true,subscriptions:false},attemptedAt:now,state:'sample',grant:{connectionId:grant.connectionId,broadcasterId:grant.broadcasterId,login:grant.login,generation:grant.generation},observedAt:now,validUntil:now+300000,totals:{followers:0}};
 const parsed=parseCounterRecord(JSON.stringify(record),A);assert.equal(projectCounter(parsed,grant,'followers',now).aggregateCount,0);assert.equal(projectCounter(parsed,grant,'followers',now+60000).state,'stale');assert.deepEqual(projectCounter(parsed,grant,'followers',now+300000),counterUnavailable());assert.equal(parseCounterRecord(JSON.stringify(record),B),null);assert.equal(parseCounterRecord(JSON.stringify({...record,totals:{followers:0,subscriptions:9}}),A),null);
 assert.equal(requiredSiteRole(endpoint,new URL(OB+endpoint)),'admin');assert.equal(twitchPublicCountersAllowed(flags,A),true);assert.equal(tenantAdministrationAllowed(flags,B,endpoint,'GET'),true);assert.equal(tenantAdministrationAllowed(flags,B,endpoint,'PUT'),true);assert.equal(tenantAdministrationAllowed(flags,B,endpoint,'POST'),false);assert.equal(tenantAdministrationAllowed(flags,B,endpoint,'GET',false,new URLSearchParams({siteId:A})),false);assert.equal(tenantAdministrationAllowed({...flags,TWITCH_TENANT_MANAGEMENT_READ_READY:'disabled'},B,endpoint,'GET'),false);assert.equal(twitchPublicCountersAllowed({...flags,SITE_MEMBERSHIP_ENFORCEMENT:'disabled'},A),false);
});


test('actual ingress exposes only eligible admin endpoint and role-gated feature marker; backing HTML cannot bypass authorization',async t=>{
 const f=await fixture(t);f.env.ASSETS={async fetch(req){assert.equal(req.headers.get('Cookie'),null);assert.equal(req.headers.get('If-None-Match'),null);return new Response('<body data-twitch-public-counters-ready="disabled"></body>',{headers:{'Content-Type':'text/html','ETag':'private-static'}});}};
 const route=(origin,path,actor,env=f.env)=>worker.fetch(new Request(origin+path,{headers:{...(actor?{Cookie:'sanci9517_session='+f.tokens[actor]}:{}),'If-None-Match':'private-static'}}),env,{});
 for(const [origin,actor] of [[OA,'a'],[OB,'b']]){
  const result=await route(origin,'/admin/twitch',actor);assert.equal(result.status,200);assert.match(await result.text(),/data-twitch-public-counters-ready="enabled"/);assert.match(result.headers.get('Cache-Control'),/private, no-store/);assert.equal(result.headers.get('ETag'),null);
  assert.equal((await route(origin,endpoint,actor)).status,200);
 }
 assert.equal((await route(OB,endpoint,'a')).status,401);assert.equal((await route(OB,endpoint,'editor')).status,403);assert.equal((await route(OB,'/admin/twitch','editor')).status,403);assert.equal((await route(OB,'/admin-tenant-twitch.html','b')).status,403);assert.equal((await route(OA,'/admin-integrations.html','a')).status,410);
 const off=await route(OA,'/admin/twitch','a',{...f.env,SITE_SCOPED_SETTINGS_ENABLED:'disabled'});assert.match(await off.text(),/data-twitch-public-counters-ready="disabled"/);
 assert.equal((await route(OA,endpoint,'a',{...f.env,SITE_SCOPED_SETTINGS_ENABLED:'disabled'})).status,403);
});

test('provider request budget reserves validation plus selected reads, does not retry, and recovers after bounded window',async()=>{
 let now=Date.now(),calls=0;const g={connectionId:'test',broadcasterId:'101',login:'creator_101',generation:'a'.repeat(32),scopesJson:JSON.stringify(SCOPES),expiresAt:new Date(now+3600000).toISOString()};
 const encrypted=await encryptTwitchToken(KEY,'token-101');
 const reader=createPublicCounterReader({now:()=>now,fetchImpl:async url=>{calls++;return new URL(url).hostname==='id.twitch.tv'?Response.json({client_id:CLIENT,user_id:g.broadcasterId,login:g.login,scopes:SCOPES,expires_in:3600}):Response.json({total:0});}});
 const selection={followers:true,subscriptions:true};for(let i=0;i<8;i++)assert.equal((await reader.sample(flags,g,encrypted,selection)).totals.followers,0);
 assert.equal(calls,24);assert.equal(await reader.sample(flags,g,encrypted,selection),null);assert.equal(calls,24);
 now+=60_001;assert.equal((await reader.sample(flags,g,encrypted,selection)).totals.subscriptions,0);assert.equal(calls,27);
});
