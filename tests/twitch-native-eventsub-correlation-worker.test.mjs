import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHmac,randomUUID} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {hashTenantSessionToken} from '../src/core/auth/session.ts';

// The exact dry-run bundle executes through real Worker host routing, auth,
// HMAC verification and Workerd D1. All Twitch I/O is intercepted. 0074 is
// installed only into a fresh local D1 for this review-only rehearsal.
const bundle=process.env.EVENTSUB_WORKER_BUNDLE;
const PATH='/api/integrations/twitch/eventsub';
const ROOT='fixture_native_eventsub_root_1234567890';
const CLIENT='native-eventsub-fixture-client';
const BROADCASTER='12345';
const TYPES={'stream.online':'1','stream.offline':'1','channel.update':'2'};
const tenants=[
 {site:'site-default',origin:'https://native-a.test',user:'admin-a',connection:'connection-a',token:'v2.'+'A'.repeat(43),name:'Creator A'},
 {site:'site-other',origin:'https://native-b.test',user:'admin-b',connection:'connection-b',token:'v2.'+'B'.repeat(43),name:'Creator B'}
];
const [a,b]=tenants;
const callback=t=>t.origin+PATH+'/webhook';
const bindings={
 SITE_HOST_BINDINGS:JSON.stringify(Object.fromEntries(tenants.map(t=>[new URL(t.origin).hostname,t.site]))),
 SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_EVENTSUB_DELIVERY_READY:'enabled',TWITCH_EVENTSUB_CORRELATION_READY:'enabled',
 TWITCH_EVENTSUB_SECRET:ROOT,TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:'fixture_client_secret'
};
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
function statements(sql){return JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\nb='';out=[]\nfor line in sys.stdin.read().splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:sql+'\n',encoding:'utf8'}));}
async function exec(db,sql){for(const stmt of statements(sql))await db.prepare(stmt).run();}
async function rows(db,sql,...params){return (await db.prepare(sql).bind(...params).all()).results;}
function worker(outbound,overrides={},assetReader=()=>new Response('Not found',{status:404})){
 return new Miniflare(convertV4MiniflareOptions({
  compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],
  d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...overrides},outboundService:outbound,
  serviceBindings:{ASSETS:assetReader}
 }));
}
async function seed(db,{candidate=true}={}){
 const stamp=new Date(Date.now()-10000).toISOString(),expiry=new Date(Date.now()+3600000).toISOString();
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT NOT NULL,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT REFERENCES users(id),token_hash TEXT PRIMARY KEY,expires_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 CREATE TABLE twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
 access_token_expires_at TEXT,status TEXT,created_at TEXT,updated_at TEXT,last_validated_at TEXT);
 INSERT INTO sites VALUES('site-default','Creator A','active'),('site-other','Creator B','active');
 INSERT INTO users VALUES('admin-a','a@example.invalid','Admin A','viewer',1),('admin-b','b@example.invalid','Admin B','viewer',1);`);
 await exec(db,migration('0026_site_memberships'));
 await exec(db,migration('0036_site_twitch_connections'));
 await exec(db,migration('0042_twitch_eventsub_delivery_log'));
 await db.prepare('DELETE FROM site_memberships').run();
 for(const t of tenants){
  await db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES(?,?,'admin','active')").bind(t.site,t.user).run();
  const hash=await hashTenantSessionToken(t.token,t.site,new Request(t.origin));assert.ok(hash);
  await db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(t.user,hash,expiry).run();
  await db.prepare("INSERT INTO site_domains VALUES(?,?,'verified',?)").bind(new URL(t.origin).hostname,t.site,stamp).run();
  await db.prepare(`INSERT INTO site_twitch_connections(id,site_id,connected_by_user_id,broadcaster_id,broadcaster_login,
  access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at)
  VALUES(?,?,?,?,?,?,?,?,?,'[]',?,'connected',?)`).bind(t.connection,t.site,t.user,BROADCASTER,t.user.replace('-','_'),'cipher-'+t.user,'iv-'+t.user,'refresh-'+t.user,'refresh-iv-'+t.user,expiry,stamp).run();
  // Existing 0042 rows are preserved by 0074, never retroactively correlated.
  await db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?)').bind(t.site,'legacy-collision','channel.update',BROADCASTER,stamp,stamp,Date.now()+3600000,JSON.stringify({broadcasterId:BROADCASTER,title:'legacy-title-'+t.site,private_field:'private-never-return'})).run();
 }
 if(candidate)await exec(db,migration('0074_twitch_native_eventsub_correlation'));
}
function sub(t,type='stream.online',id='collision-sub',status='enabled'){
 return {id,status,type,version:TYPES[type],condition:{broadcaster_user_id:BROADCASTER},transport:{method:'webhook',callback:callback(t)},created_at:new Date(Date.now()-1000).toISOString(),cost:1};
}
async function attempt(db,t,type='stream.online'){
 return db.prepare('SELECT * FROM twitch_native_eventsub_attempts WHERE site_id=? AND event_type=?').bind(t.site,type).first();
}
function secretFor(row){
 // Independent implementation of the documented correlation tuple. Test the
 // actual secret handed to mocked Twitch without exposing it in Admin/D1.
 return createHmac('sha256',ROOT).update(JSON.stringify(['sanci-native-eventsub-v1',row.site_id,row.event_type,TYPES[row.event_type],row.attempt_id,row.connection_id,row.broadcaster_id,row.callback_url,row.client_id,row.submitted_at_ms])).digest('hex');
}
async function seedPeerProof(db,t,type='stream.online',id='collision-sub'){
 const at=Date.now()-4000;
 await db.prepare(`INSERT INTO twitch_native_eventsub_attempts(site_id,event_type,attempt_id,connection_id,broadcaster_id,
 callback_url,client_id,submitted_at_ms,state,create_subscription_id,challenge_subscription_id,challenge_delivery_id)
 VALUES(?,?,?,?,?,?,?,?,'submitted',?,?,?)`).bind(t.site,type,randomUUID(),t.connection,BROADCASTER,callback(t),CLIENT,at,id,id,'collision-challenge').run();
 return attempt(db,t,type);
}
async function signed(mf,t,key,{type='stream.online',id='collision-sub',delivery='collision-notification',kind='notification',
 requestOrigin=t.origin,bodyTenant=t,at=Date.now(),title='event-'+t.site,stream='stream-'+t.site,changedEvent={},headerType=type}={}){
 const timestamp=new Date(at).toISOString();
 const subscription=sub(bodyTenant,type,id,kind==='notification'?'enabled':kind==='revocation'?'authorization_revoked':'webhook_callback_verification_pending');
 const event={broadcaster_user_id:BROADCASTER,broadcaster_user_login:'creator',broadcaster_user_name:t.name,
  ...(type==='stream.online'?{id:stream,type:'live',started_at:new Date(at-1500).toISOString()}:type==='channel.update'?{title,language:'hu',category_id:'42',content_classification_labels:['StrongLanguage']}:{}),
  private_field:'private-never-return',...changedEvent};
 const body=kind==='notification'?{subscription,event}:kind==='revocation'?{subscription}:{subscription,challenge:'challenge-raw/Case+value='};
 const raw=JSON.stringify(body),sig='sha256='+createHmac('sha256',key).update(delivery+timestamp+raw).digest('hex');
 return mf.dispatchFetch(requestOrigin+PATH+'/webhook',{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,
 'Twitch-Eventsub-Message-Signature':sig,'Twitch-Eventsub-Message-Type':kind,'Twitch-Eventsub-Subscription-Type':headerType,
 'Twitch-Eventsub-Subscription-Version':TYPES[headerType]??'1','Content-Type':'application/json'},body:raw,redirect:'manual'});
}
async function admin(mf,t,method='GET',body,options={}){
 const origin=options.origin??t.origin;
 return mf.dispatchFetch(origin+PATH+(options.query??''),{method,headers:{Cookie:'sanci9517_session='+(options.token??t.token),
  Origin:options.headerOrigin??origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json','X-Site-ID':t===a?b.site:a.site},
  ...(method==='GET'?{}:{body:JSON.stringify(body)}),redirect:'manual'});
}
async function json(response,status=200,code){
 const raw=await response.text();assert.equal(response.status,status,raw);
 const data=JSON.parse(raw);if(code)assert.equal(data.error?.code,code,raw);return data.data??data;
}
const createBody=type=>({type,confirmed:true,expectedBroadcasterId:BROADCASTER});
const recoverBody=(type='stream.online',id='collision-sub')=>({...createBody(type),recoverCorrelation:true,expectedSubscriptionId:id});
const reconcileBody=(type='stream.online',id='collision-sub')=>({...createBody(type),reconcileDeletion:true,expectedSubscriptionId:id});
const deleteBody=id=>({id,confirmed:true,expectedBroadcasterId:BROADCASTER});
async function noRows(db,t,delivery){assert.equal((await rows(db,'SELECT * FROM twitch_eventsub_events WHERE site_id=? AND message_id=?',t.site,delivery)).length,0);}
function providerFixture(){
 const out={calls:[],creates:[],deletes:[],inventory:[],exact:null,onRead:null,onCreate:null,onDelete:null};
 out.handle=async request=>{
  const u=new URL(request.url);out.calls.push(request.method+' '+u.origin+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'fixture_app_token',expires_in:3600,token_type:'bearer'});
  assert.equal(u.origin+u.pathname,'https://api.twitch.tv/helix/eventsub/subscriptions');
  assert.equal(request.headers.get('Client-Id'),CLIENT);assert.equal(request.headers.get('Authorization'),'Bearer fixture_app_token');
  if(request.method==='GET'){
   if(out.onRead){const response=await out.onRead(u);if(response instanceof Response)return response;}
   return Response.json({data:u.searchParams.has('subscription_id')?(out.exact?[out.exact]:[]):out.inventory,pagination:{}});
  }
  if(request.method==='POST'){
   const body=await request.json();out.creates.push(body);assert.deepEqual(body.condition,{broadcaster_user_id:BROADCASTER});assert.equal(body.transport.callback,callback(a));
   return out.onCreate?await out.onCreate(body):Response.json({data:[sub(a,body.type)]},{status:202});
  }
  if(request.method==='DELETE'){
   out.deletes.push(u.searchParams.get('id'));return out.onDelete?await out.onDelete():new Response(null,{status:204});
  }
  assert.fail('Unexpected Twitch fixture request');
 };
 return out;
}
const opts={skip:!bundle,timeout:60000};

test('0074 real bundled Worker + D1: signed challenge/create, two-host ID collisions, redaction, revocation and exact deletion',opts,async t=>{
 const provider=providerFixture(),assetPaths=[],mf=worker(provider.handle,{},req=>{const path=new URL(req.url).pathname;assetPaths.push(path);if(!/^\/(?:admin-integrations\.html|admin-tenant-twitch\.html|assets\/admin-native-eventsub-review\.(?:js|css))$/u.test(path))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);
 const reviewWindow={};runInNewContext(readFileSync(new URL('../public/assets/admin-native-eventsub-review.js',import.meta.url),'utf8'),{window:reviewWindow});
 const getPage=(target,path,token=target.token)=>mf.dispatchFetch(target.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 for(const target of [a,b]){const r=await getPage(target,'/admin/twitch');assert.equal(r.status,200);assert.equal(assetPaths.at(-1),target===a?'/admin-integrations.html':'/admin-tenant-twitch.html');const html=await r.text();assert.match(html,/admin-native-eventsub-review\.js\?v=2-local-search/);assert.match(html,/admin-native-eventsub-review\.css\?v=2-local-search/);for(const ext of ['js','css']){const asset=await getPage(target,'/assets/admin-native-eventsub-review.'+ext+'?v=2-local-search');assert.equal(asset.status,200);assert.match(await asset.text(),ext==='js'?/NativeEventSubReview/:/native-eventsub-review/);}}
 assert.equal((await getPage(a,'/admin/twitch',null)).status,302);assert.notEqual((await getPage(b,'/admin/twitch',a.token)).status,200);
 const legacy=await rows(db,"SELECT site_id,correlation_attempt_id,correlation_connection_id,correlation_subscription_id FROM twitch_eventsub_events ORDER BY site_id");
 assert.deepEqual(legacy,tenants.map(t=>({site_id:t.site,correlation_attempt_id:null,correlation_connection_id:null,correlation_subscription_id:null})));
 assert.equal((await admin(mf,b,'POST',createBody('stream.online'))).status,403);
 assert.equal(provider.calls.length,0);
 assert.equal((await admin(mf,b,'GET',undefined,{token:a.token})).status,401);
 assert.equal((await admin(mf,b,'GET',undefined,{query:'?site=site-default'})).status,403);
 // Twitch can send verification while its POST response is still in flight.
 provider.onCreate=async body=>{
  const row=await attempt(db,a,body.type),key=secretFor(row);assert.equal(body.transport.secret,key);assert.notEqual(key,ROOT);
  assert.equal((await signed(mf,a,key,{delivery:'before-challenge'})).status,403);
  const proof=await signed(mf,a,key,{kind:'webhook_callback_verification',delivery:'collision-challenge'});
  assert.equal(proof.status,200);assert.equal(await proof.text(),'challenge-raw/Case+value=');
  assert.equal((await signed(mf,a,key,{delivery:'before-create-receipt'})).status,403);
  return Response.json({data:[sub(a,body.type,'collision-sub','webhook_callback_verification_pending')]},{status:202});
 };
 const created=await json(await admin(mf,a,'POST',createBody('stream.online')));
 assert.equal(created.created,true);assert.equal(created.subscription.id,'collision-sub');
 assert.doesNotMatch(JSON.stringify(created),/secret|fixture_app_token|connection-a|private-never-return/);
 const first=await attempt(db,a),firstKey=secretFor(first);
 assert.equal(first.create_subscription_id,'collision-sub');assert.equal(first.challenge_subscription_id,'collision-sub');
 assert.equal(first.challenge_delivery_id,'collision-challenge');assert.equal(first.state,'submitted');
 // Secondary mutation is deliberately still OFF. Seed independently
 // established peer proofs only in the isolated D1 to exercise signed
 // ingress and visibility with colliding IDs/broadcaster.
 const second=await seedPeerProof(db,b),secondKey=secretFor(second);assert.notEqual(firstKey,secondKey);
 for(const [target,key] of [[a,firstKey],[b,secondKey]]){
  assert.equal((await signed(mf,target,ROOT)).status,403,'no fallback to legacy root');
  assert.equal((await signed(mf,target,target===a?secondKey:firstKey)).status,403,'no peer attempt key');
  assert.equal((await signed(mf,target,key,{id:'wrong-id'})).status,403);
  assert.equal((await signed(mf,target,key,{delivery:'wrong-host',requestOrigin:'https://forged-host.test'})).status,421);
  const stamped=Date.now(),results=await Promise.all([signed(mf,target,key,{at:stamped}),signed(mf,target,key,{at:stamped})]);
  assert.deepEqual(results.map(r=>r.status),[204,204],'racing exact delivery is admitted once');
  assert.equal((await signed(mf,target,key,{at:stamped,stream:'changed-payload'})).status,403);
  assert.equal((await signed(mf,target,key,{kind:'webhook_callback_verification',delivery:'collision-challenge'})).status,200);
 }
 const stored=await rows(db,"SELECT site_id,message_id,event_json,correlation_attempt_id,correlation_connection_id,correlation_subscription_id FROM twitch_eventsub_events WHERE message_id='collision-notification' ORDER BY site_id");
 assert.equal(stored.length,2);
 assert.deepEqual(stored.map(x=>[x.site_id,x.correlation_attempt_id,x.correlation_connection_id,x.correlation_subscription_id]),[[a.site,first.attempt_id,a.connection,'collision-sub'],[b.site,second.attempt_id,b.connection,'collision-sub']]);
 assert.doesNotMatch(JSON.stringify(stored),/private-never-return|fixture_native|challenge-raw/);
 for(const [target,other] of [[a,b],[b,a]]){
  // Twitch IDs are globally unique in real inventory; the local registry
  // intentionally collides IDs to prove independent D1 keys. Do not invent
  // an impossible duplicate-ID page; return each actual callback separately.
  provider.inventory=[sub(target),sub(other,'stream.offline','foreign-inventory-id')];
  const data=await json(await admin(mf,target));
  const reviewed=reviewWindow.NativeEventSubReview.review(data,BROADCASTER);assert.equal(reviewed.events.length,1);assert.equal(reviewed.rows.length,1);assert.equal(reviewed.correlated,true);assert.doesNotMatch(JSON.stringify(reviewed),/collision-notification|foreign-inventory-id|Creator [AB]|fixture_native/);
  assert.equal(data.historyCorrelated,true);assert.equal(data.historyScope,'stored_correlated_current_grant_receipts');
  assert.deepEqual(data.events.map(e=>e.id),['collision-notification']);assert.equal(data.events[0].event.broadcasterName,target.name);
  assert.deepEqual(data.subscriptions.map(s=>s.id),['collision-sub']);
  assert.doesNotMatch(JSON.stringify(data),/legacy-title|foreign-inventory-id|private-never-return|connection-[ab]|fixture_native/);
 }
 // Session revocation during provider GET must invalidate disclosure.
 provider.onRead=async()=>{provider.onRead=null;await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=?").bind(b.site).run();};
 await json(await admin(mf,b),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');
 await db.prepare("UPDATE site_memberships SET status='active' WHERE site_id=?").bind(b.site).run();
 // Same-row credential refresh retains correlation; relink/new connection
 // ID cannot use the old key or old current-grant history.
 await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='fresh-cipher' WHERE site_id=?").bind(a.site).run();
 assert.equal((await signed(mf,a,firstKey,{delivery:'after-refresh'})).status,204);
 await db.prepare("UPDATE site_twitch_connections SET id='connection-b-relinked' WHERE site_id=?").bind(b.site).run();
 assert.equal((await signed(mf,b,secondKey,{delivery:'old-epoch'})).status,403);await noRows(db,b,'old-epoch');
 assert.deepEqual((await json(await admin(mf,b))).events,[]);
 // Exact DELETE rejects a provider row owned by another callback, even
 // when the ID and current broadcaster collide.
 provider.exact=sub(b);
 await json(await admin(mf,a,'DELETE',deleteBody('collision-sub')),404,'TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND');
 assert.deepEqual(provider.deletes,[]);
 provider.exact=sub(a);
 provider.onDelete=async()=>{
  assert.equal((await attempt(db,a)).state,'delete_pending');
  // A signed notice interleaving with provider DELETE cannot create a receipt.
  assert.equal((await signed(mf,a,firstKey,{delivery:'during-delete'})).status,403);
  assert.equal((await signed(mf,a,firstKey,{kind:'revocation',delivery:'during-delete-revoke'})).status,204);
  return new Response(null,{status:204});
 };
 assert.equal((await json(await admin(mf,a,'DELETE',deleteBody('collision-sub')))).deleted,true);
 assert.deepEqual(provider.deletes,['collision-sub']);assert.equal((await attempt(db,a)).state,'deleted');
 assert.equal((await attempt(db,b)).state,'submitted');await noRows(db,a,'during-delete');
 assert.equal((await signed(mf,a,firstKey,{delivery:'after-deletion'})).status,403);
 assert.deepEqual((await json(await admin(mf,a))).events,[]);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
 assert.doesNotMatch(JSON.stringify(await rows(db,'SELECT * FROM audit_log')),/fixture_native|fixture_app_token|challenge-raw|private-never-return/);
});

test('0074 real D1: create-first, mismatched challenge freezes, concurrent reservation and grant-loss races',opts,async t=>{
 const provider=providerFixture(),mf=worker(provider.handle);t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 // Concurrent admin requests are allowed at ingress but only one durable
 // reservation may reach Twitch POST. A proof then freezes any conflict.
 const concurrent=await Promise.all([admin(mf,a,'POST',createBody('channel.update')),admin(mf,a,'POST',createBody('channel.update'))]);
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
 assert.equal(provider.creates.length,1);
 const first=await attempt(db,a,'channel.update'),key=secretFor(first);
 assert.equal(first.create_subscription_id,'collision-sub');assert.equal(first.challenge_subscription_id,null);
 assert.equal((await signed(mf,a,key,{type:'channel.update',delivery:'premature'})).status,403);await noRows(db,a,'premature');
 assert.equal((await signed(mf,a,key,{type:'channel.update',id:'bad-proof-id',kind:'webhook_callback_verification',delivery:'challenge'})).status,403);
 assert.equal((await attempt(db,a,'channel.update')).state,'blocked');
 assert.equal((await signed(mf,a,key,{type:'channel.update',kind:'webhook_callback_verification',delivery:'challenge'})).status,403);
 assert.equal((await signed(mf,a,key,{type:'channel.update',delivery:'blocked-proof'})).status,403);await noRows(db,a,'blocked-proof');
 await json(await admin(mf,a,'POST',createBody('channel.update')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal(provider.creates.length,1);
 // Create-first valid challenge is also admitted; a signed revocation is
 // durable and terminates subsequent notifications without grant mutation.
 await json(await admin(mf,a,'POST',createBody('stream.offline')));
 const offline=await attempt(db,a,'stream.offline'),offlineKey=secretFor(offline);
 assert.equal((await signed(mf,a,offlineKey,{type:'stream.offline',kind:'webhook_callback_verification',delivery:'offline-challenge'})).status,200);
 assert.equal((await signed(mf,a,offlineKey,{type:'stream.offline',delivery:'before-revoke'})).status,204);
 assert.equal((await signed(mf,a,offlineKey,{type:'stream.offline',id:'wrong-revoke',kind:'revocation',delivery:'wrong-revoke'})).status,403);
 assert.equal((await signed(mf,a,offlineKey,{type:'stream.offline',kind:'revocation',delivery:'revoke'})).status,204);
 assert.equal((await attempt(db,a,'stream.offline')).state,'revoked');
 assert.equal((await signed(mf,a,offlineKey,{type:'stream.offline',delivery:'after-revoke'})).status,403);await noRows(db,a,'after-revoke');
 assert.equal(await db.prepare('SELECT status FROM site_twitch_connections WHERE site_id=?').bind(a.site).first('status'),'connected');
 // Admin grant loss during read blocks all provider mutation.
 provider.onRead=async()=>{provider.onRead=null;await db.prepare("UPDATE site_twitch_connections SET status='revoked' WHERE site_id=?").bind(a.site).run();};
 await json(await admin(mf,a,'POST',createBody('stream.online')),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');
 assert.equal(provider.creates.length,2);
 assert.equal(await attempt(db,a,'stream.online'),null);
 await db.prepare("UPDATE site_twitch_connections SET status='connected' WHERE site_id=?").bind(a.site).run();
 // Provider can have accepted the create while the actor is demoted. The
 // subsequent create acknowledgement must not certify this attempt.
 provider.onCreate=async body=>{
  await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=?").bind(a.site).run();
  return Response.json({data:[sub(a,body.type)]},{status:202});
 };
 await json(await admin(mf,a,'POST',createBody('stream.online')),502,'TWITCH_EVENTSUB_WRITE_UNCERTAIN');
 const lost=await attempt(db,a,'stream.online');assert.equal(lost.create_subscription_id,null);
 assert.equal((await signed(mf,a,secretFor(lost),{delivery:'unproven-after-actor-loss'})).status,403);
 await noRows(db,a,'unproven-after-actor-loss');
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=?").bind(a.site).run();
 await json(await admin(mf,a,'POST',createBody('stream.online')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal(provider.creates.length,3,'no second provider write after an uncertain result');
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('0074 real D1: explicitly recover unknown create only from an exact signed challenge and live owned provider ID',opts,async t=>{
 const provider=providerFixture(),mf=worker(provider.handle);t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 // No existing local signed evidence: never adopt an otherwise valid
 // legacy/provider inventory row, even with explicit confirmation.
 provider.exact=sub(a);
 await json(await admin(mf,a,'POST',recoverBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal(provider.calls.length,0);
 // Twitch verified our callback before its write response was lost.
 provider.onCreate=async body=>{
  const row=await attempt(db,a,body.type);
  assert.equal((await signed(mf,a,secretFor(row),{kind:'webhook_callback_verification',type:body.type,delivery:'recover-'+body.type})).status,200);
  return new Response('provider uncertain',{status:500});
 };
 await json(await admin(mf,a,'POST',createBody('stream.online')),502,'TWITCH_EVENTSUB_WRITE_UNCERTAIN');
 const before=await attempt(db,a),key=secretFor(before);
 assert.equal(before.challenge_subscription_id,'collision-sub');assert.equal(before.create_subscription_id,null);
 const projected=await json(await admin(mf,a));
 assert.deepEqual(projected.correlationActions.find(x=>x.type==='stream.online'),{type:'stream.online',action:'recover_create',subscriptionId:'collision-sub'});
 assert.equal((await json(await admin(mf,b))).correlationActions,undefined,'no recovery control disclosure on secondary');
 assert.equal((await signed(mf,a,key,{delivery:'before-recovery'})).status,403);await noRows(db,a,'before-recovery');
 const initialCalls=provider.calls.length;
 for(const body of [
  {...recoverBody(),confirmed:false},{...recoverBody(),recoverCorrelation:false},{...recoverBody(),expectedSubscriptionId:'bad id'},
  {...recoverBody(),expectedBroadcasterId:undefined},{...recoverBody(),surprise:'unexpected'}
 ])assert.equal((await admin(mf,a,'POST',body)).status,400);
 assert.equal((await admin(mf,a,'POST',recoverBody(),{query:'?recover=true'})).status,400);
 assert.equal((await admin(mf,a,'POST',recoverBody(),{headerOrigin:b.origin})).status,403);
 assert.equal((await admin(mf,b,'POST',recoverBody())).status,403);
 await json(await admin(mf,a,'POST',{...recoverBody(),expectedBroadcasterId:'54321'}),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');
 await json(await admin(mf,a,'POST',recoverBody('stream.online','wrong-id')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal(provider.calls.length,initialCalls);
 // Provider read is restricted to that one exact subscription ID. Wrong
 // callback, wrong ID, absent row, pending or wrong version all fail closed.
 const exactRead=u=>assert.deepEqual([...u.searchParams],[['subscription_id','collision-sub']]);
 provider.onRead=exactRead;
 for(const candidate of [sub(b),sub(a,'stream.online','wrong-provider-id'),null]){
  provider.exact=candidate;
  await json(await admin(mf,a,'POST',recoverBody()),404,'TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND');
 }
 provider.exact=sub(a,'stream.online','collision-sub','webhook_callback_verification_pending');
 await json(await admin(mf,a,'POST',recoverBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 provider.exact=sub(a,'channel.update');
 await json(await admin(mf,a,'POST',recoverBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 provider.exact={...sub(a),version:'2'};
 await json(await admin(mf,a,'POST',recoverBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 provider.exact=sub(a);
 provider.onRead=async u=>{exactRead(u);await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=?").bind(a.site).run();};
 await json(await admin(mf,a,'POST',recoverBody()),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=?").bind(a.site).run();
 assert.equal((await attempt(db,a)).create_subscription_id,null);
 provider.onRead=exactRead;
 const recovered=await json(await admin(mf,a,'POST',recoverBody()));
 assert.equal(recovered.recovered,true);assert.equal(recovered.providerWrite,false);assert.equal(recovered.subscription.id,'collision-sub');
 assert.doesNotMatch(JSON.stringify(recovered),/fixture_native|fixture_app_token|connection-a|private-never-return/);
 assert.equal((await attempt(db,a)).create_subscription_id,'collision-sub');
 assert.equal((await signed(mf,a,key,{delivery:'after-recovery'})).status,204);
 provider.onRead=null;provider.inventory=[sub(a)];
 const afterRecovery=await json(await admin(mf,a));
 assert.deepEqual(afterRecovery.events.map(e=>e.id),['after-recovery']);
 assert.deepEqual(afterRecovery.correlationActions.find(x=>x.type==='stream.online'),{type:'stream.online',action:'delete',subscriptionId:'collision-sub'});
 assert.equal(provider.creates.length,1);assert.deepEqual(provider.deletes,[]);
 // Even the exact previously signed proof does not authorize recovery if
 // a revocation was received while the exact provider GET was in flight.
 provider.inventory=[];
 await json(await admin(mf,a,'POST',createBody('stream.offline')),502,'TWITCH_EVENTSUB_WRITE_UNCERTAIN');
 const offline=await attempt(db,a,'stream.offline');
 provider.exact=sub(a,'stream.offline');
 provider.onRead=async u=>{
  exactRead(u);
  assert.equal((await signed(mf,a,secretFor(offline),{type:'stream.offline',kind:'revocation',delivery:'recovery-race-revoke'})).status,204);
 };
 await json(await admin(mf,a,'POST',recoverBody('stream.offline')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 const afterRevoke=await attempt(db,a,'stream.offline');
 assert.equal(afterRevoke.state,'revoked');assert.equal(afterRevoke.create_subscription_id,null);
 assert.equal(provider.creates.length,2);assert.deepEqual(provider.deletes,[]);
 assert.equal((await signed(mf,a,secretFor(offline),{type:'stream.offline',delivery:'revoked-recovery'})).status,403);
 const audits=await rows(db,"SELECT * FROM audit_log WHERE action='integration.twitch.eventsub.subscription_recovery_requested'");
 assert.ok(audits.length>=1);
 assert.doesNotMatch(JSON.stringify(audits),/fixture_native|fixture_app_token|recover-stream|private-never-return/);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('0074 real D1: uncertain deletion only reconciles exact proven absence; no re-delete or same-epoch recreate',opts,async t=>{
 const provider=providerFixture(),mf=worker(provider.handle);t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 provider.exact=sub(a);
 await json(await admin(mf,a,'DELETE',deleteBody('collision-sub')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.deepEqual(provider.deletes,[],'no legacy adoption or new deletion without current proof');
 provider.onCreate=async body=>{
  const id=body.type==='stream.online'?'collision-sub':'offline-reconcile-id';
  const row=await attempt(db,a,body.type);
  assert.equal((await signed(mf,a,secretFor(row),{kind:'webhook_callback_verification',type:body.type,id,delivery:'delete-proof-'+body.type})).status,200);
  return Response.json({data:[sub(a,body.type,id)]},{status:202});
 };
 await json(await admin(mf,a,'POST',createBody('stream.online')));
 const first=await attempt(db,a),key=secretFor(first),peer=await seedPeerProof(db,b),peerKey=secretFor(peer);
 assert.equal((await signed(mf,a,key,{delivery:'before-delete'})).status,204);
 provider.inventory=[sub(a)];
 assert.deepEqual((await json(await admin(mf,a))).correlationActions.find(x=>x.type==='stream.online'),{type:'stream.online',action:'delete',subscriptionId:'collision-sub'});
 assert.equal((await json(await admin(mf,b))).correlationActions,undefined);
 provider.onDelete=async()=>{
  assert.equal((await attempt(db,a)).state,'delete_pending');
  assert.equal((await signed(mf,a,key,{delivery:'during-uncertain-delete'})).status,403);
  return new Response('provider uncertain',{status:500});
 };
 const concurrent=await Promise.all([admin(mf,a,'DELETE',deleteBody('collision-sub')),admin(mf,a,'DELETE',deleteBody('collision-sub'))]);
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[409,502]);
 assert.deepEqual(provider.deletes,['collision-sub'],'durable pending reservation prevents racing provider DELETEs');
 assert.equal((await attempt(db,a)).state,'delete_pending');
 await json(await admin(mf,a,'DELETE',deleteBody('collision-sub')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.deepEqual(provider.deletes,['collision-sub'],'no repeat DELETE while unresolved');
 provider.inventory=[]; // broad list absent does not certify anything
 const pending=await json(await admin(mf,a));
 assert.deepEqual(pending.correlationActions.find(x=>x.type==='stream.online'),{type:'stream.online',action:'reconcile_delete',subscriptionId:'collision-sub'});
 assert.deepEqual(pending.events,[]);
 assert.equal((await attempt(db,a)).state,'delete_pending');
 assert.doesNotMatch(JSON.stringify(pending),/connection-a|fixture_native|delete-proof-stream|private-never-return/);
 const initialCalls=provider.calls.length;
 for(const body of [
  {...reconcileBody(),confirmed:false},{...reconcileBody(),reconcileDeletion:false},{...reconcileBody(),recoverCorrelation:true},
  {...reconcileBody(),expectedSubscriptionId:'bad id'},{...reconcileBody(),expectedBroadcasterId:undefined}
 ])assert.equal((await admin(mf,a,'POST',body)).status,400);
 assert.equal((await admin(mf,a,'POST',reconcileBody(),{query:'?recover=true'})).status,400);
 assert.equal((await admin(mf,a,'POST',reconcileBody(),{headerOrigin:b.origin})).status,403);
 assert.equal((await admin(mf,b,'POST',reconcileBody())).status,403);
 await json(await admin(mf,a,'POST',{...reconcileBody(),expectedBroadcasterId:'54321'}),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');
 await json(await admin(mf,a,'POST',reconcileBody('stream.offline')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 await json(await admin(mf,a,'POST',reconcileBody('stream.online','wrong-id')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal(provider.calls.length,initialCalls);
 const exactRead=u=>assert.deepEqual([...u.searchParams],[['subscription_id','collision-sub']]);
 const pendingCheck=async()=>assert.equal((await attempt(db,a)).state,'delete_pending');
 provider.onRead=exactRead;
 for(const present of [sub(a),sub(a,'stream.online','collision-sub','authorization_revoked')]){
  provider.exact=present;
  await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');await pendingCheck();
 }
 for(const invalid of [sub(b),{id:'collision-sub'},sub(a,'stream.online','other-id')]){
  provider.exact=invalid;
  await json(await admin(mf,a,'POST',reconcileBody()),404,'TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND');await pendingCheck();
 }
 for(const response of [
  () => Response.json({data:[],pagination:{cursor:'non-final'}}),
  () => Response.json({data:null,pagination:{}}),
  () => Response.json({data:[sub(a),sub(a)],pagination:{}}),
  () => new Response(null,{status:404}),
  () => new Response(null,{status:500})
 ]){
  provider.onRead=u=>{exactRead(u);return response();};
  assert.equal((await admin(mf,a,'POST',reconcileBody())).status,502);await pendingCheck();
 }
 provider.exact=null;
 provider.onRead=async u=>{exactRead(u);await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=?").bind(a.site).run();};
 await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');await pendingCheck();
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=?").bind(a.site).run();
 provider.onRead=async u=>{exactRead(u);await db.prepare("UPDATE site_domains SET verified_at=NULL WHERE site_id=?").bind(a.site).run();};
 await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');await pendingCheck();
 await db.prepare("UPDATE site_domains SET verified_at=? WHERE site_id=?").bind(new Date().toISOString(),a.site).run();
 provider.onRead=async u=>{exactRead(u);await db.prepare("UPDATE site_twitch_connections SET id='new-connection-a' WHERE site_id=?").bind(a.site).run();};
 await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CONNECTION_CHANGED');await pendingCheck();
 // A new epoch cannot replace an ambiguous pending old attempt.
 provider.onRead=null;
 await json(await admin(mf,a,'POST',createBody('stream.online')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 await db.prepare("UPDATE site_twitch_connections SET id=? WHERE site_id=?").bind(a.connection,a.site).run();
 provider.onRead=exactRead;
 const repaired=await json(await admin(mf,a,'POST',reconcileBody()));
 assert.deepEqual(repaired,{reconciled:true,subscriptionId:'collision-sub',providerWrite:false});
 assert.equal((await attempt(db,a)).state,'deleted');
 assert.equal((await attempt(db,b)).state,'submitted');assert.equal((await signed(mf,b,peerKey,{delivery:'same-id-peer-after-delete'})).status,204);
 assert.equal((await signed(mf,a,key,{delivery:'after-reconciled-delete'})).status,403);
 await noRows(db,a,'during-uncertain-delete');await noRows(db,a,'after-reconciled-delete');
 provider.onRead=null;
 assert.deepEqual((await json(await admin(mf,a))).correlationActions.find(x=>x.type==='stream.online'),{type:'stream.online',action:'blocked'});
 await json(await admin(mf,a,'POST',reconcileBody()),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 await json(await admin(mf,a,'POST',createBody('stream.online')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal(provider.creates.length,1);assert.deepEqual(provider.deletes,['collision-sub']);
 // Signed revocation racing the absence proof is a distinct terminal fact,
 // not permission to overwrite the terminal state or retry a delete.
 await json(await admin(mf,a,'POST',createBody('stream.offline')));
 const offline=await attempt(db,a,'stream.offline'),offlineKey=secretFor(offline);
 provider.exact=sub(a,'stream.offline','offline-reconcile-id');
 provider.onDelete=async()=>{assert.equal((await attempt(db,a,'stream.offline')).state,'delete_pending');return new Response('provider uncertain',{status:500});};
 await json(await admin(mf,a,'DELETE',deleteBody('offline-reconcile-id')),502,'TWITCH_EVENTSUB_WRITE_UNCERTAIN');
 provider.exact=null;
 provider.onRead=async u=>{
  assert.deepEqual([...u.searchParams],[['subscription_id','offline-reconcile-id']]);
  assert.equal((await signed(mf,a,offlineKey,{type:'stream.offline',id:'offline-reconcile-id',kind:'revocation',delivery:'reconcile-race-revoke'})).status,204);
 };
 await json(await admin(mf,a,'POST',reconcileBody('stream.offline','offline-reconcile-id')),409,'TWITCH_EVENTSUB_CORRELATION_BLOCKED');
 assert.equal((await attempt(db,a,'stream.offline')).state,'revoked');
 assert.equal(provider.creates.length,2);assert.deepEqual(provider.deletes,['collision-sub','offline-reconcile-id']);
 const audits=await rows(db,"SELECT * FROM audit_log WHERE action='integration.twitch.eventsub.subscription_delete_reconciliation_requested'");
 assert.ok(audits.length>=1);
 assert.doesNotMatch(JSON.stringify(audits),/fixture_native|fixture_app_token|delete-proof|private-never-return/);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('0074 flag ON without candidate schema fails closed before provider effects; flag OFF remains 0042 compatible',opts,async t=>{
 for(const enabled of [true,false]){
  const provider=providerFixture(),mf=worker(provider.handle,{TWITCH_EVENTSUB_CORRELATION_READY:enabled?'enabled':'disabled'});
  try{
   const db=await mf.getD1Database('DB');await seed(db,{candidate:false});
   provider.exact=sub(a);
   if(enabled){
    await json(await admin(mf,a,'POST',reconcileBody()),502,'TWITCH_EVENTSUB_UNAVAILABLE');
    await json(await signed(mf,a,ROOT),503,'TWITCH_EVENTSUB_STORAGE_UNAVAILABLE');
    await json(await admin(mf,a),502,'TWITCH_EVENTSUB_UNAVAILABLE');
    await json(await admin(mf,a,'POST',createBody('stream.online')),502,'TWITCH_EVENTSUB_WRITE_UNCERTAIN');
    await json(await admin(mf,a,'DELETE',deleteBody('collision-sub')),502,'TWITCH_EVENTSUB_WRITE_UNCERTAIN');
    assert.deepEqual(provider.creates,[]);assert.deepEqual(provider.deletes,[]);
    assert.equal((await rows(db,'SELECT * FROM twitch_eventsub_events')).length,2);
   }else{
    await json(await admin(mf,a,'POST',recoverBody()),503,'TWITCH_EVENTSUB_NOT_CONFIGURED');
    await json(await admin(mf,a,'POST',reconcileBody()),503,'TWITCH_EVENTSUB_NOT_CONFIGURED');
    assert.equal(provider.calls.length,0);
    await json(await admin(mf,a,'POST',createBody('stream.online')));
    assert.equal(provider.creates[0].transport.secret,ROOT);
    assert.equal((await signed(mf,a,ROOT,{kind:'webhook_callback_verification',delivery:'legacy-challenge'})).status,200);
    assert.equal((await signed(mf,a,ROOT)).status,204);
    assert.equal((await signed(mf,a,ROOT,{kind:'revocation',delivery:'legacy-advisory-revoke'})).status,204);
    const data=await json(await admin(mf,a));
    const reviewWindow={};runInNewContext(readFileSync(new URL('../public/assets/admin-native-eventsub-review.js',import.meta.url),'utf8'),{window:reviewWindow});const reviewed=reviewWindow.NativeEventSubReview.review(data,BROADCASTER);assert.equal(reviewed.correlated,false);assert.equal(reviewed.events.length,2);assert.doesNotMatch(JSON.stringify(reviewed),/legacy-collision|collision-notification|private-never-return|legacy-title-site-other/);
    assert.equal(data.historyCorrelated,false);assert.equal(data.historyScope,'stored_site_channel_receipts');assert.equal(data.correlationActions,undefined);
    assert.deepEqual(new Set(data.events.map(e=>e.id)),new Set(['legacy-collision','collision-notification']));
    assert.doesNotMatch(JSON.stringify(data),/private-never-return|legacy-title-site-other/);
    await json(await admin(mf,a,'DELETE',deleteBody('collision-sub')));assert.deepEqual(provider.deletes,['collision-sub']);
   }
   assert.deepEqual(await rows(db,"SELECT name FROM sqlite_master WHERE name='twitch_native_eventsub_attempts'"),[]);
   assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
  }finally{await mf.dispose();}
 }
});
