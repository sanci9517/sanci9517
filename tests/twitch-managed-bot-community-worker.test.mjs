import {PRIVATE_ADMIN_READY_PACK_VALUE,PRIVATE_ADMIN_READY_PACK_V2_VALUE,PRIVATE_ADMIN_READY_PACK_V3_VALUE,PRIVATE_ADMIN_READY_PACK_V4_VALUE,PRIVATE_ADMIN_READY_PACK_V5_VALUE} from '../src/core/private-admin-ready-pack.mjs';
import {createChatbotOverlayToken} from "../src/core/chatbot-overlay.ts";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {createHmac} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {prepareInitialManagedBotGrant} from '../src/core/twitch-managed-bot-renewal.ts';
import {readCurrentManagedRegistration} from '../src/core/twitch-managed-bot-registration-store.ts';
import {deriveManagedTwitchEventSubSecret} from '../src/core/twitch-managed-bot-eventsub-correlation.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {hashTenantSessionToken} from '../src/core/auth/session.ts';

// Tests use the actual wrangler dry-run Worker artifact and a fresh Workerd
// D1 binding. Outbound Twitch requests are entirely local fixture responses.
// This does not install any production migration, use live credentials, or
// claim that provider account eligibility/manual acceptance has been proven.
const bundle=process.env.COMMUNITY_WORKER_BUNDLE;
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
const baseMigrations=['0026_site_memberships','0043_chatbot_foundation','0044_chatbot_automation','0045_chatbot_rewards','0054_twitch_managed_bot_registration','0055_twitch_managed_bot_operator_grant','0057_twitch_managed_bot_registration_correlation','0058_twitch_managed_chatbot_commands','0060_twitch_managed_registration_recovery','0061_twitch_managed_registration_paired_recovery','0067_twitch_managed_registration_reconnect_recovery','0065_twitch_managed_chatbot_loyalty','0059_twitch_managed_chatbot_timers','0068_twitch_managed_global_send_budget','0069_twitch_managed_operator_same_epoch_refresh','0070_twitch_managed_viewer_rewards'];
const candidates=['0041_community_participation','0047_community_chatbot'];
function statements(sql){return JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\nb='';out=[]\nfor line in sys.stdin.read().splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:sql+'\n',encoding:'utf8'}));}
const origin='https://community-a.test',peerOrigin='https://community-b.test',callback=origin+'/api/integrations/twitch/chatbot/webhook';
const root='isolated_community_worker_root_secret_1234567890';
const tenants=[{site:'site-default',origin,channel:'100',suffix:'a',token:'v2.'+'A'.repeat(43)},{site:'site-other',origin:peerOrigin,channel:'101',suffix:'b',token:'v2.'+'B'.repeat(43)}];
const operator={client_id:'client',user_id:'200',login:'managedbot',scopes:['user:read:chat','user:write:chat','user:bot'],expires_in:7200};
function subscription(t){return {id:'sub-'+t.suffix,status:'enabled',type:'channel.chat.message',version:'1',condition:{broadcaster_user_id:t.channel,user_id:'200'},transport:{method:'webhook',callback}};}
const bindings={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'community-a.test':'site-default','community-b.test':'site-other'}),TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_ENABLED:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:'d1',TWITCH_MANAGED_BOT_REGISTRATION_READY:'enabled',TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',COMMUNITY_PARTICIPATION_ENABLED:'enabled',COMMUNITY_CHAT_INGRESS_READY:'enabled',TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY:'enabled',TWITCH_MANAGED_BOT_USER_ID:'200',TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'fixture_client_secret',TWITCH_TOKEN_ENCRYPTION_KEY:'fixture_tenant_key',TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:'fixture_operator_key_separate_1234567890'};
async function execute(db,sql){for(const stmt of statements(sql))await db.prepare(stmt).run();}
async function rows(db,sql,...args){return (await db.prepare(sql).bind(...args).all()).results;}
async function seed(db,candidateNames=candidates,mutations=false,channelScopes=["channel:bot"]){
 const now=Date.now()-4000,expiry=new Date(now+7200000).toISOString(),stamp=new Date(now).toISOString();
 await execute(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT PRIMARY KEY,expires_at TEXT);
 CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE REFERENCES sites(id),broadcaster_id TEXT,status TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,broadcaster_login TEXT);
 INSERT INTO sites VALUES('site-default','Test A','active'),('site-other','Test B','active');
 INSERT INTO users VALUES('admin-a','a@example.invalid','A','admin',1),('admin-b','b@example.invalid','B','admin',1);`);
 for(const name of [...baseMigrations,...candidateNames])await execute(db,migration(name));
 await db.prepare("DELETE FROM site_memberships WHERE site_id='site-default' AND user_id='admin-b'").run();
 await db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-other','admin-b','admin','active')").run();
 for(const tenant of tenants){
  const {site,suffix,channel,origin:tenantOrigin,token}=tenant;
  const hash=await hashTenantSessionToken(token,site,new Request(tenantOrigin));assert.ok(hash);
  await db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind('admin-'+suffix,hash,expiry).run();
  await db.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').bind(new URL(tenantOrigin).hostname,site,'verified',stamp).run();
  const cipher=await encryptTwitchToken(bindings.TWITCH_TOKEN_ENCRYPTION_KEY,'tenant_access_'+suffix);
  await db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind('connection-'+suffix,site,channel,'connected',JSON.stringify(channelScopes),cipher.ciphertext,cipher.iv,'refresh-placeholder','iv-placeholder',expiry,stamp,stamp,null,'creator'+suffix).run();
  const round='round-'+suffix;
  const commands=[{id:'queue',trigger:'sor',template:'Sorállapot',actionRef:'community.queue.position:'+channel+':'+round,enabled:true,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:['subscriber'],allOf:[],noneOf:[],ownerBypass:false}}];
  if(mutations)for(const [op,trigger,template] of [['join','kor','Jelentkezés a sorba'],['leave','kilep','Kilépés a sorból']])commands.push({id:'queue-'+op,trigger,template,actionRef:'community.queue.'+op+':'+channel+':'+round,enabled:true,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}});
  const draft=compileDraft({...emptyDraft,commands},{siteId:site,channelId:channel,botUserId:'200'},1);
  assert.equal(draft.ok,true,JSON.stringify(draft));
  await db.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)').bind(site,JSON.stringify(draft.draft),now).run();
  if(candidateNames.length===2){
   await db.prepare("INSERT INTO community_rounds VALUES(?,?,'game',0,?,'secret rules','open',?,'fixture',?,?,NULL)").bind(round,site,'secret title '+suffix,now-30000,now-20000,now+600000).run();
   await db.prepare("INSERT INTO community_round_options VALUES(?,?,'subscriber')").bind(round,suffix==='a'?1:4).run();
   await db.prepare("INSERT INTO community_entries VALUES(?,'300',?,'waiting',?,?)").bind(round,'viewer-secret-'+suffix,now-10000,now-10000).run();
   if(suffix==='a')await db.prepare("INSERT INTO community_entries VALUES(?,'301','hidden-other','waiting',?,?)").bind(round,now-11000,now-11000).run();
  }
 }
 const initial=await prepareInitialManagedBotGrant(bindings,'operator_access','operator_refresh',async()=>Response.json(operator),now);
 assert.equal(initial.code,'prepared');const r=initial.row;
 await db.prepare('INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)').bind(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv).run();
 for(const tenant of tenants){
  const {site,suffix,channel}=tenant,attempt=suffix.repeat(32),subId='sub-'+suffix;
  const generation=await db.prepare('SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?').bind(site).first('generation');assert.ok(generation);
  await db.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").bind(attempt,site,'connection-'+suffix,channel,generation,'1','200','client',callback,now,now+120000,now).run();
  await db.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").bind(now+1,attempt).run();
  await db.prepare('INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)').bind(attempt,site,subId,'challenge-'+suffix,2,now+2,now+2).run();
  await db.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id=?,updated_at_ms=? WHERE attempt_id=?").bind(subId,now+3,attempt).run();
  await db.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").bind(now+4,attempt).run();
  const reg=await readCurrentManagedRegistration(db,site);assert.ok(reg.ok&&reg.record);tenant.registration=reg.record;
 }
}
async function signed(mf,t,{id='collision',delivery=id,text='!sor',user='300',secret,source,kind='notification',badges=[{set_id:'subscriber',id:'1',info:''}],requestOrigin=origin,login='viewer',at=Date.now()}={}){
 const timestamp=new Date(at).toISOString(),raw=JSON.stringify(kind==='revocation'?{subscription:{...subscription(t),status:'authorization_revoked'}}:{subscription:subscription(t),event:{broadcaster_user_id:t.channel,chatter_user_id:user,chatter_user_name:'Viewer',chatter_user_login:login,message_id:id,message:{text},badges,...(source?{source_broadcaster_user_id:source}:{})}});
 const signing=secret??await deriveManagedTwitchEventSubSecret(root,t.registration);
 const sig=createHmac('sha256',signing).update(delivery+timestamp+raw).digest('hex');
 return mf.dispatchFetch(requestOrigin+new URL(callback).pathname,{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':kind,'Twitch-Eventsub-Subscription-Type':'channel.chat.message','Twitch-Eventsub-Subscription-Version':'1','Content-Type':'application/json'},body:raw,redirect:'manual'});
}
async function admin(mf,t,action,body,options={}){
 return mf.dispatchFetch((options.origin??t.origin)+'/api/admin/chatbot/'+action,{method:'POST',headers:{Cookie:'sanci9517_session='+(options.token??t.token),Origin:options.headerOrigin??options.origin??t.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual'});
}
async function responseJson(response,status=200){const raw=await response.text();assert.equal(response.status,status,raw);return JSON.parse(raw);}
async function terminal(db,site,id,expect){
 const deadline=Date.now()+10000;let state;
 while(Date.now()<deadline){state=await db.prepare('SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id=?').bind(site,id).first('state');if(state&&!['reserved','sending'].includes(state))break;await new Promise(r=>setTimeout(r,25));}
 assert.equal(state,expect,`${site}/${id}`);
}


function worker(outbound,overrides={},assets=()=>new Response('Not found',{status:404})){
 return new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...overrides},outboundService:outbound,serviceBindings:{ASSETS:assets}}));
}
function fixtureProvider(sends,unexpected,beforeSubscription=async()=>{},afterSend=()=>null){
 return async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);
   if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){await beforeSubscription(tenant);return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push(body);return (await afterSend(body))??Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected fixture request',{status:500});
 };
}
test('INT-011 managed queue exact channel/round, own viewer, signed Worker + isolated D1 and revocation',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);
 const [a,b]=tenants;
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0});
 // Exact channel/round IDs are admin-selected, never caller/chat args.
 const original=await db.prepare('SELECT draft_json FROM chatbot_configs WHERE site_id=?').bind(b.site).first('draft_json');
 const foreign=JSON.parse(original);foreign.commands[0].actionRef='community.queue.position:'+b.channel+':round-a';
 await db.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').bind(JSON.stringify(foreign),b.site).run();
 const rejected=await responseJson(await activate(b),409);assert.equal(rejected.code,'unsupported_draft');assert.ok(rejected.issues.some(x=>x.reasons.includes('community_queue_not_ready')));
 await db.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').bind(original,b.site).run();
 for(const tenant of tenants){const result=await responseJson(await activate(tenant));assert.equal(result.active,true,JSON.stringify(result));}
 const before=await rows(db,'SELECT * FROM community_entries ORDER BY round_id,participant_id');
 assert.equal((await signed(mf,a,{id:'forged',secret:'wrong-key'})).status,403);
 assert.equal((await signed(mf,b,{id:'wrong-host',requestOrigin:b.origin})).status,403);
 for(const [id,extra] of [['shared',{source:'101'}],['role',{badges:[]}],['other-target',{text:'!sor round-b'}],['bot-loop',{user:'200'}],['owner',{user:'100'}]])assert.equal((await signed(mf,a,{id,...extra})).status,204);
 assert.equal(sends.length,0);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant)).status,204);await terminal(db,tenant.site,'collision','sent');}
 assert.deepEqual(sends.map(s=>[s.broadcaster_id,s.message,s.reply_parent_message_id]),[['100','1. helyen vagy a várólistán. Férőhely: 1/1; várólista: 1.','collision'],['101','1. helyen vársz. Férőhely: 1/4; várólista: 0.','collision']]);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant)).status,204);assert.equal((await signed(mf,tenant,{id:'different-msg',delivery:'collision'})).status,204);}
 assert.equal(sends.length,2);
 // An in-flight provider reconciliation cannot send a now-closed round.
 race={tenant:a,apply:()=>db.prepare("UPDATE community_rounds SET status='closed',closed_at=? WHERE site_id=? AND id='round-a'").bind(Date.now(),a.site).run()};
 assert.equal((await signed(mf,a,{id:'closed-race'})).status,204);await terminal(db,a.site,'closed-race','cancelled');
 // An in-flight provider reconciliation cannot send after current activation pause.
 race={tenant:b,apply:()=>db.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=1,activation_version=activation_version+1,updated_at_ms=? WHERE site_id=?").bind(Date.now(),b.site).run()};
 assert.equal((await signed(mf,b,{id:'pause-race'})).status,204);await terminal(db,b.site,'pause-race','cancelled');
 assert.equal(sends.length,2);
 // A real signed revocation remains durable even if the target is opened again.
 assert.equal((await signed(mf,a,{id:'revoked',kind:'revocation'})).status,204);
 assert.equal((await rows(db,'SELECT * FROM twitch_managed_registration_revocation_proofs WHERE site_id=?',a.site)).length,1);
 await db.prepare("UPDATE community_rounds SET status='open',opened_at=?,closed_at=NULL WHERE site_id=? AND id='round-a'").bind(Date.now(),a.site).run();
 const afterRevoked=await signed(mf,a,{id:'after-revoked'});assert.ok([204,503].includes(afterRevoked.status));
 assert.equal((await rows(db,"SELECT * FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id='after-revoked'",a.site)).length,0);
 assert.equal(sends.length,2);
 assert.deepEqual(await rows(db,'SELECT * FROM community_entries ORDER BY round_id,participant_id'),before);
 assert.deepEqual(await rows(db,'SELECT * FROM community_chat_receipts'),[]);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
 assert.doesNotMatch(JSON.stringify(sends),/hidden-other|viewer-secret|secret title|secret rules|round-a|round-b/);
});
for(const [label,candidateNames,override] of [
 ['disabled explicit managed opt-in',candidates,{TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY:'disabled'}],
 ['missing canonical community schema',[candidates[0]],{}]
])test('INT-011 managed queue activation fails closed with '+label,{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[],mf=worker(fixtureProvider(sends,unexpected),override);t.after(async()=>await mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db,candidateNames);
 const a=tenants[0],result=await responseJson(await admin(mf,a,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}),409);
 assert.equal(result.code,'unsupported_draft');assert.ok(result.issues.some(x=>x.reasons.includes('community_queue_not_ready')));assert.deepEqual(sends,[]);assert.deepEqual(unexpected,[]);
});

test('INT-011 managed queue mutation separate opt-in, staged canonical worker batch, signed join/leave, ambiguity and races',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}},body=>body.reply_parent_message_id==='uncertain-join'?new Response('unavailable',{status:503}):null),{TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY:'enabled'});
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,true);
 const [a,b]=tenants;
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0});
 // Exact shape and foreign round are both rejected before dispatch.
 const original=await db.prepare('SELECT draft_json FROM chatbot_configs WHERE site_id=?').bind(b.site).first('draft_json');
 const foreign=JSON.parse(original);foreign.commands[1].actionRef='community.queue.join:'+b.channel+':round-a';
 await db.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').bind(JSON.stringify(foreign),b.site).run();
 assert.equal((await responseJson(await activate(b),409)).code,'unsupported_draft');
 await db.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').bind(original,b.site).run();
 for(const tenant of tenants)assert.equal((await responseJson(await activate(tenant))).active,true);
 const queued=async(t,id,expected,text,user,extra={})=>{
  assert.equal((await signed(mf,t,{id,text,user,...extra})).status,204);
  await terminal(db,t.site,id,expected);
 };
 const entry=(t,user)=>db.prepare("SELECT participant_id,login,status,joined_at,event_at FROM community_entries WHERE round_id=? AND participant_id=?").bind('round-'+t.suffix,user).first();
 const receiptCount=async(t,id)=>Number(await db.prepare("SELECT count(*) n FROM community_chat_receipts WHERE site_id=? AND message_id IN (?,?)").bind(t.site,id,'delivery:'+id).first('n'));
 // Invalid args, missing signed login, owner and foreign shared chat never reserve.
 for(const [id,extra] of [['wrong-target',{text:'!kor round-b'}],['missing-login',{login:null}],['bot',{user:'200'}],['owner',{user:'100'}],['foreign',{source:'101'}]]){
  assert.equal((await signed(mf,a,{id,text:'!kor',user:'310',...extra})).status,204);
  assert.equal(await db.prepare("SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id=?").bind(a.site,id).first(),null);
 }
 assert.equal(await entry(a,'310'),null);assert.equal(sends.length,0);
 // Subscriber is canonical round condition, not authoring bypass.
 await queued(a,'role-check','cancelled','!kor','310',{badges:[]});assert.equal(await entry(a,'310'),null);assert.equal(await receiptCount(a,'role-check'),0);
 for(const tenant of tenants){
  await queued(tenant,'same-join','sent','!kor','310',{login:'Viewer310'});
  const own=await entry(tenant,'310');assert.equal(own.status,'waiting');assert.equal(own.login,'viewer310');assert.equal(await receiptCount(tenant,'same-join'),2);
 }
 assert.deepEqual(sends.map(s=>[s.broadcaster_id,s.message,s.reply_parent_message_id]),[
  ['100','A sorban vagy. 2. helyen vagy a várólistán. Férőhely: 1/1; várólista: 2.','same-join'],
  ['101','A sorban vagy. 2. helyen vársz. Férőhely: 2/4; várólista: 0.','same-join']]);
 for(const tenant of tenants){
  const before=await entry(tenant,'310');
  assert.equal((await signed(mf,tenant,{id:'same-join',text:'!kilep',user:'310'})).status,204);
  assert.equal((await signed(mf,tenant,{id:'different-msg',delivery:'same-join',text:'!kilep',user:'310'})).status,204);
  assert.deepEqual(await entry(tenant,'310'),before);
 }
 assert.equal(sends.length,2);
 // Leaving works even after loss of the round's subscriber role.
 await queued(a,'leave-a','sent','!kilep','310',{badges:[]});assert.equal((await entry(a,'310')).status,'left');assert.equal((await entry(b,'310')).status,'waiting');
 assert.equal(await receiptCount(a,'leave-a'),2);
 // Cross-lane receipt (private bridge) excludes this managed claim atomically.
 await db.prepare("INSERT INTO community_chat_receipts VALUES(?,?,?)").bind(a.site,'delivery:domain-duplicate',Date.now()+3600000).run();
 await queued(a,'domain-duplicate','cancelled','!kor','310');assert.equal((await entry(a,'310')).status,'left');assert.equal(await receiptCount(a,'domain-duplicate'),1);
 // Provider ambiguity never rolls back or repeats the domain write.
 await queued(a,'uncertain-join','uncertain','!kor','310');const committed=await entry(a,'310');assert.equal(committed.status,'waiting');assert.equal(await receiptCount(a,'uncertain-join'),2);
 const sendCount=sends.length;
 assert.equal((await signed(mf,a,{id:'uncertain-join',text:'!kor',user:'310'})).status,204);
 assert.deepEqual(await entry(a,'310'),committed);assert.equal(sends.length,sendCount);
 // Reopened round supersedes the older signed message: do not target the new epoch.
 race={tenant:a,apply:async()=>{await new Promise(r=>setTimeout(r,3));await db.prepare("UPDATE community_rounds SET opened_at=? WHERE site_id=? AND id='round-a'").bind(Date.now(),a.site).run();}};
 await queued(a,'reopen-race','cancelled','!kilep','310');assert.deepEqual(await entry(a,'310'),committed);assert.equal(await receiptCount(a,'reopen-race'),0);
 // Signed offline pauses joins; leave remains allowed for a current viewer.
 const stamp=new Date().toISOString();
 await db.prepare("INSERT INTO twitch_eventsub_events VALUES(?,?,'stream.offline','{}',?,?)").bind(a.site,a.channel,stamp,stamp).run();
 await queued(a,'paused-join','cancelled','!kor','311');assert.equal(await entry(a,'311'),null);
 await queued(a,'paused-leave','sent','!kilep','310',{badges:[]});assert.equal((await entry(a,'310')).status,'left');
 // Called viewer cannot undo admin next-player selection.
 await db.prepare("UPDATE community_entries SET status='called' WHERE round_id='round-b' AND participant_id='310'").run();
 await queued(b,'called-leave','sent','!kilep','310');assert.equal((await entry(b,'310')).status,'called');
 // The existing 10/minute GLOBAL provider budget is also the mutation
 // admission gate: an ignored reservation must never touch domain state.
 await queued(a,'capped-mutation','ignored','!kilep','300');assert.equal((await entry(a,'300')).status,'waiting');assert.equal(await receiptCount(a,'capped-mutation'),0);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
 assert.doesNotMatch(JSON.stringify(sends),/hidden-other|viewer-secret|viewer310|secret title|secret rules|round-a|round-b/);
});
test('INT-011 managed queue mutation no effects after target/grant/activation drift, even inside final D1 claim',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}}),{TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY:'enabled'});
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,true);
 const [a,b]=tenants;
 for(const tenant of tenants)assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}))).active,true);
 const entry=(t,user)=>db.prepare("SELECT status FROM community_entries WHERE round_id=? AND participant_id=?").bind('round-'+t.suffix,user).first('status');
 const claim=async(t,id,expected,extra={})=>{
  assert.equal((await signed(mf,t,{id,text:'!kor',user:'310',...extra})).status,204);await terminal(db,t.site,id,expected);
 };
 // Direct exact final-claim probes use the same local Workerd D1 tables
 // and actual activated rows created over the signed Worker HTTP fixture.
 const {readManagedCommandActivation,reserveManagedCommandSend,confirmManagedCommunityMutationSendCurrent}=await import('../src/core/twitch-managed-bot-command-activation.ts');
 const {readTargetedCommunityQueue}=await import('../src/core/community-participation.ts');
 const env={...bindings,DB:db,TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY:'enabled'};
 const prepare=async(tenant,id)=>{
  const at=Date.now(),a=await readManagedCommandActivation(db,tenant.site,at);assert.ok(a);
  const c=await reserveManagedCommandSend(db,a,{messageId:id,deliveryId:id,userId:'310',occurredAtMs:at},{commandId:'queue-join',globalCooldownSeconds:0,userCooldownSeconds:0},at);assert.equal(c.ok,true,JSON.stringify(c));
  const proof=await readTargetedCommunityQueue(db,tenant.site,tenant.channel,'round-'+tenant.suffix,'310',['subscriber'],at,'join');assert.ok(proof);
  return {a,r:c.reservation,proof,at};
 };
 const final=async p=>confirmManagedCommunityMutationSendCurrent(env,p.a,p.r,p.proof,'viewer310',p.at,Date.now());
 const p=await prepare(a,'proof-rank');
 await db.prepare("UPDATE community_round_options SET capacity=2 WHERE round_id='round-a'").run();
 assert.equal(await final(p),null);assert.equal(await entry(a,'310'),null);
 const q=await prepare(a,'proof-role');
 await db.prepare("UPDATE community_round_options SET required_role='vip' WHERE round_id='round-a'").run();
 assert.equal(await final(q),null);assert.equal(await entry(a,'310'),null);
 await db.prepare("UPDATE community_round_options SET required_role='subscriber' WHERE round_id='round-a'").run();
 const r=await prepare(a,'proof-epoch');
 await db.prepare("UPDATE community_rounds SET opened_at=opened_at+1 WHERE id='round-a'").run();
 assert.equal(await final(r),null);assert.equal(await entry(a,'310'),null);
 const s=await prepare(b,'direct-confirm');
 assert.equal((await final(s))?.status,'waiting');assert.equal(await entry(b,'310'),'waiting');
 assert.equal(await final(s),null);
 assert.equal((await rows(db,"SELECT * FROM community_chat_receipts WHERE site_id=? AND message_id IN (?,?)",b.site,'direct-confirm','delivery:direct-confirm')).length,2);
 // A provider read raced with closing the target prevents any new join.
 race={tenant:a,apply:()=>db.prepare("UPDATE community_rounds SET status='closed',closed_at=? WHERE site_id=? AND id='round-a'").bind(Date.now(),a.site).run()};
 await claim(a,'closed-mutation','cancelled');assert.equal(await entry(a,'310'),null);
 // Revocation proof during reconciliation (after signed notification) must
 // fence the atomic mutation, not just suppress the eventual reply.
 race={tenant:b,apply:async()=>{const result=await signed(mf,b,{id:'revoke-mut',kind:'revocation'});assert.equal(result.status,204);}};
 await claim(b,'revocation-mutation','cancelled',{user:'311'});assert.equal(await entry(b,'311'),null);
 assert.equal((await rows(db,"SELECT * FROM twitch_managed_registration_revocation_proofs WHERE site_id=?",b.site)).length,1);
 assert.deepEqual(await rows(db,"SELECT site_id,message_id FROM community_chat_receipts ORDER BY site_id,message_id"),[{site_id:b.site,message_id:'delivery:direct-confirm'},{site_id:b.site,message_id:'direct-confirm'}]);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);assert.deepEqual(sends,[]);
});
test('INT-011 mutation activation separately blocked with only read queue flag enabled',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[],mf=worker(fixtureProvider(sends,unexpected));t.after(async()=>await mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db,candidates,true);
 const a=tenants[0],result=await responseJson(await admin(mf,a,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}),409);
 assert.equal(result.code,'unsupported_draft');assert.ok(result.issues.some(x=>x.id==='queue-join'&&x.reasons.includes('community_queue_not_ready')));
 assert.ok(result.issues.some(x=>x.id==='queue-leave'&&x.reasons.includes('community_queue_not_ready')));
 assert.deepEqual(sends,[]);assert.deepEqual(unexpected,[]);
});

test('INT-011 own administrative community lifecycle exact bundled Worker + D1, confirmed local transitions preserve other participants and tenant',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async request=>{outbound.push([request.method,new URL(request.url).pathname]);return new Response('No provider access permitted',{status:500});},{TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 // Twitch login format; two tenants intentionally have the same head login and
 // same participant ID, but only the exact site + round may be modified.
 await db.prepare("UPDATE community_entries SET login='same_login' WHERE participant_id='300'").run();await db.prepare("UPDATE community_entries SET login='next_a' WHERE participant_id='301'").run();
 const read=async tenant=>(await responseJson(await mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/community-queue-lifecycle',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'}))).data;
 const body=(target,action)=>({action,confirmed:true,channelId:target.channelId,roundId:target.roundId,bindingVersion:target.bindingVersion});
 const mutate=(tenant,target,action,options)=>admin(mf,tenant,'community-queue-lifecycle',body(target,action),options);
 const a0=(await read(a)).target,b0=(await read(b)).target;assert.equal(a0.roundId,'round-a');assert.equal(b0.roundId,'round-b');assert.notEqual(a0.bindingVersion,b0.bindingVersion);assert.equal(a0.nextLogin,'next_a');assert.equal(b0.nextLogin,'same_login');assert.equal(a0.waitingCount,2);
 const beforeB=await rows(db,"SELECT * FROM community_entries WHERE round_id='round-b' ORDER BY participant_id");
 await responseJson(await mutate(a,b0,'next'),409);await responseJson(await mutate(a,a0,'next',{headerOrigin:b.origin}),400);await responseJson(await mutate(a,a0,'next'),200);await responseJson(await mutate(a,a0,'next'),409);
 const a1=(await read(a)).target;assert.equal(a1.nextLogin,'same_login');assert.equal(a1.calledCount,1);assert.equal(a1.waitingCount,1);await responseJson(await mutate(a,a1,'pause'));const closed=(await read(a)).target;assert.equal(closed.state,'closed');assert.ok(closed.actions.resume);
 const aEntries=await rows(db,"SELECT * FROM community_entries WHERE round_id='round-a' ORDER BY participant_id");await responseJson(await mutate(a,closed,'resume'));assert.deepEqual(await rows(db,"SELECT * FROM community_entries WHERE round_id='round-a' ORDER BY participant_id"),aEntries);assert.deepEqual(await rows(db,"SELECT * FROM community_entries WHERE round_id='round-b' ORDER BY participant_id"),beforeB);
 const b1=(await read(b)).target;await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id=?").bind(b.site).run();await responseJson(await mutate(b,b1,'next'),409);assert.deepEqual(await rows(db,"SELECT * FROM community_entries WHERE round_id='round-b' ORDER BY participant_id"),beforeB);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await mutate(b,b1,'next')).status));assert.deepEqual(outbound,[]);
});

test('BR10 free giveaway exact own signed join/status/leave, independent grant, no points or automatic draw',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}}),{TWITCH_MANAGED_BOT_GIVEAWAY_READY:'enabled',COMMUNITY_GIVEAWAYS_ENABLED:'enabled',TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY:'disabled',TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY:'disabled'});
 t.after(()=>mf.dispose());db=await mf.getD1Database('DB');await seed(db);
 const [a,b]=tenants,now=Date.now();
 for(const tenant of tenants){
  const round='free-'+tenant.suffix;
  await db.prepare("INSERT INTO community_rounds VALUES(?,?,'giveaway',0,?,'secret giveaway rules','open',?,'fixture',?,?,NULL)").bind(round,tenant.site,'secret giveaway '+tenant.suffix,now-30000,now-20000,now+600000).run();
  await db.prepare("INSERT INTO community_round_options VALUES(?,500,'all')").bind(round).run();
  const commands=[['position','nyeremenyinfo','Saját nyereményjáték-jelentkezés'],['join','nyeremeny','Ingyenes nyereményjáték-jelentkezés'],['leave','visszavon','Nyereményjáték-jelentkezés visszavonása']].map(([op,trigger,template])=>({id:'free-'+op,trigger,template,actionRef:'community.giveaway.'+op+':'+tenant.channel+':'+round,enabled:true,publicListed:false,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}}));
  const compiled=compileDraft({...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands},{siteId:tenant.site,channelId:tenant.channel,botUserId:'200'},1);assert.equal(compiled.ok,true,JSON.stringify(compiled));
  await db.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').bind(JSON.stringify(compiled.draft),tenant.site).run();
 }
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0});
 await db.prepare("UPDATE community_round_options SET required_role='subscriber' WHERE round_id='free-b'").run();
 assert.equal((await responseJson(await activate(b),409)).code,'unsupported_draft');
 await db.prepare("UPDATE community_round_options SET required_role='all' WHERE round_id='free-b'").run();
 for(const tenant of tenants)assert.equal((await responseJson(await activate(tenant))).active,true);
 const own=(tenant,user)=>db.prepare("SELECT status FROM community_entries WHERE round_id=? AND participant_id=?").bind('free-'+tenant.suffix,user).first('status');
 const claim=async(tenant,id,text,state='sent',user='310',extra={})=>{assert.equal((await signed(mf,tenant,{id,text,user,badges:[],...extra})).status,204);await terminal(db,tenant.site,id,state);};
 for(const [id,extra] of [['args',{text:'!nyeremeny free-b'}],['shared',{source:'101'}],['bot',{user:'200'}],['owner',{user:'100'}]])assert.equal((await signed(mf,a,{id,text:'!nyeremeny',user:'310',badges:[],...extra})).status,204);
 assert.equal(await own(a,'310'),null);assert.equal(sends.length,0);
 for(const tenant of tenants){await claim(tenant,'same-join','!nyeremeny');assert.equal(await own(tenant,'310'),'waiting');}
 assert.deepEqual(sends.map(s=>[s.broadcaster_id,s.message]),[['100','Jelentkeztél az ingyenes nyereményjátékra. Jelentkezők: 1.'],['101','Jelentkeztél az ingyenes nyereményjátékra. Jelentkezők: 1.']]);
 await claim(a,'own-state','!nyeremenyinfo');await claim(a,'own-leave','!visszavon');assert.equal(await own(a,'310'),'left');assert.equal(await own(b,'310'),'waiting');
 await claim(a,'not-own-state','!nyeremenyinfo','sent','311');assert.match(sends.at(-1).message,/Nem szerepelsz/);
 const n=sends.length;
 race={tenant:a,apply:()=>db.prepare("UPDATE community_round_options SET required_role='subscriber' WHERE round_id='free-a'").run()};
 await claim(a,'paid-race','!nyeremeny','cancelled','311');assert.equal(await own(a,'311'),null);assert.equal(sends.length,n);
 await db.prepare("UPDATE community_round_options SET required_role='all' WHERE round_id='free-a'").run();
 race={tenant:b,apply:async()=>{assert.equal((await signed(mf,b,{id:'revoked-free',kind:'revocation'})).status,204);}};
 await claim(b,'revoke-race','!nyeremeny','cancelled','311');assert.equal(await own(b,'311'),null);assert.equal(sends.length,n);
 assert.deepEqual(await rows(db,'SELECT * FROM community_draws'),[]);assert.deepEqual(await rows(db,'SELECT * FROM community_giveaway_snapshots'),[]);
 assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_loyalty_receipts'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
 assert.doesNotMatch(JSON.stringify(sends),/secret giveaway|free-a|free-b/);
});

test('BR10 queue maintenance bundled Worker: exact two admin sessions, remove/clear audit, already called retained',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 await db.prepare("UPDATE community_entries SET login='same_login' WHERE participant_id='300'").run();await db.prepare("UPDATE community_entries SET login='other_a' WHERE participant_id='301'").run();
 await db.prepare("INSERT INTO community_entries VALUES('round-a','302','called_a','called',?,?)").bind(Date.now()-10000,Date.now()-10000).run();
 const read=async tenant=>(await responseJson(await mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/community-queue-maintenance',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'}))).data;
 assert.equal((await read(a)).code,'unavailable');await execute(db,migration('0100_community_queue_maintenance_audit'));
 const a0=(await read(a)).target,b0=(await read(b)).target;assert.equal(a0.waiting.length,2);assert.equal(a0.calledCount,1);assert.equal(b0.waiting.length,1);assert.notEqual(a0.bindingVersion,b0.bindingVersion);
 const mutate=(tenant,target,action,entryKey=null,options)=>admin(mf,tenant,'community-queue-maintenance',{action,confirmed:true,channelId:target.channelId,roundId:target.roundId,bindingVersion:target.bindingVersion,entryKey},options);
 await responseJson(await mutate(a,b0,'clear'),409);await responseJson(await mutate(a,a0,'remove',b0.waiting[0].key),409);
 const peer=await rows(db,"SELECT * FROM community_entries WHERE round_id='round-b'");const res=await responseJson(await mutate(a,a0,'remove',a0.waiting[0].key));assert.equal(res.data.removedCount,1);await responseJson(await mutate(a,a0,'clear'),409);
 const a1=(await read(a)).target;assert.equal(a1.waiting.length,1);const clear=await responseJson(await mutate(a,a1,'clear'));assert.equal(clear.data.removedCount,1);
 assert.deepEqual(await rows(db,"SELECT status FROM community_entries WHERE round_id='round-a' ORDER BY participant_id"),[{status:'left'},{status:'left'},{status:'called'}]);assert.deepEqual(await rows(db,"SELECT * FROM community_entries WHERE round_id='round-b'"),peer);
 const after=(await read(a)).target;assert.equal(after.waiting.length,0);assert.equal(after.history.length,2);assert.ok(after.history.every(h=>Object.keys(h).sort().join(',')==='action,appliedAt,count'));assert.deepEqual((await read(b)).target.history,[]);await responseJson(await mutate(a,after,'clear'),409);
 const audit=await rows(db,"SELECT site_id,round_id,action,expected_count FROM community_queue_maintenance_audit ORDER BY applied_at,action");assert.equal(audit.length,2);assert.ok(audit.every(x=>x.site_id===a.site&&x.round_id==='round-a'&&x.expected_count===1));
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await mutate(b,b0,'clear')).status));assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR10 private free quiz drafts bundled Worker: exact two creators, revisions and no live or points effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE},req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-(?:game|quiz|poll)-drafts\.js|assets\/admin-community-quote-library\.css)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,path='/api/admin/community/quiz-drafts';
 const request=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await request(a)).status,503);await execute(db,migration('0101_community_quiz_drafts'));
 for(const tenant of [a,b]){for(const endpoint of ['/admin/chatbot','/admin/community']){const shell=await mf.dispatchFetch(tenant.origin+endpoint,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});if(endpoint==='/admin/community'&&tenant===b){assert.equal(shell.status,403);continue;}assert.equal(shell.status,200);const text=await shell.text();assert.match(text,/admin-community-game-drafts\.js\?v=4-preserve-local-draft/);assert.match(text,/admin-community-quiz-drafts\.js\?v=2-review/);assert.match(text,/admin-community-quote-library\.css\?v=7-point-drop-review/);}const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-game-drafts.js?v=4-preserve-local-draft',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/validSample/);}

 const ar=await responseJson(await request(a)),br=await responseJson(await request(b));assert.equal(ar.code,'ok');assert.notEqual(ar.context,br.context);assert.deepEqual(ar.drafts,[]);assert.ok(Number.isSafeInteger(ar.sampledAt));assert.deepEqual(Object.keys(ar).sort(),['code','context','drafts','sampledAt']);
 const quizId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId=crypto.randomUUID(),plan={question:'Saját A kérdés',options:['A','B','C'],correctIndex:1,durationSeconds:45};
 const action=(context,operation='create',revision=0,p=plan,rid=requestId)=>({confirm:true,context,operation,quizId,expectedRevision:revision,requestId:rid,...(operation==='cancel'?{}:{plan:p})});
 assert.equal((await request(a,action(br.context))).status,403);assert.equal((await request(a,action(ar.context),{origin:b.origin})).status,403);
 const a1=await responseJson(await request(a,action(ar.context))),b1=await responseJson(await request(b,action(br.context,'create',0,{...plan,question:'Saját B'})));
 assert.equal(a1.draft.quizId,b1.draft.quizId);assert.notEqual(a1.draft.question,b1.draft.question);assert.doesNotMatch(JSON.stringify(a1),/conn-a|tenant_access|actor_id|generation/);
 const revise=action(ar.context,'revise',1,{...plan,correctIndex:2},crypto.randomUUID());assert.equal((await responseJson(await request(a,revise))).draft.revision,2);await responseJson(await request(a,revise),409);
 const before=await rows(db,'SELECT * FROM community_quiz_draft_revisions ORDER BY site_id,revision'),read=await responseJson(await request(b));assert.equal(read.drafts[0].revision,1);assert.ok(read.sampledAt>=read.drafts[0].updatedAtMs&&read.sampledAt<=Date.now());assert.deepEqual(await rows(db,'SELECT * FROM community_quiz_draft_revisions ORDER BY site_id,revision'),before);
 await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id=?").bind(a.site).run();assert.equal((await responseJson(await request(a))).drafts[0].bindingCurrent,false);
 await responseJson(await request(a,action(ar.context,'revise',2,plan,crypto.randomUUID())),409);assert.equal((await responseJson(await request(a,action(ar.context,'cancel',2,plan,crypto.randomUUID())))).draft.state,'cancelled');assert.equal((await responseJson(await request(a))).drafts[0].bindingCurrent,false);
 assert.equal((await mf.dispatchFetch(a.origin+'/api/public/community/quiz-drafts',{redirect:'manual'})).status,404);assert.ok([401,403].includes((await request(b,undefined,{token:a.token})).status));
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await request(b,action(br.context,'cancel',1,plan,crypto.randomUUID()))).status));
 assert.equal((await rows(db,'SELECT * FROM community_quiz_draft_revisions')).length,4);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR10 local free quiz sessions bundled Worker: exact own start/close, stale drafts and no point effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{CREATOR_QUIZ_DRAFT_READY:'enabled',CREATOR_QUIZ_SESSION_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const request=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/quiz-'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 await execute(db,migration('0101_community_quiz_drafts'));assert.equal((await request(a,'sessions')).status,503);await execute(db,migration('0102_community_quiz_sessions'));
 const quizId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',sessionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',requestId=crypto.randomUUID();
 for(const tenant of tenants){const d=await responseJson(await request(tenant,'drafts'));const result=await responseJson(await request(tenant,'drafts',{confirm:true,context:d.context,operation:'create',quizId,expectedRevision:0,requestId,plan:{question:'Saját '+tenant.suffix,options:['A','B'],correctIndex:1,durationSeconds:30}}));assert.equal(result.draft.revision,1);}
 const a0=await responseJson(await request(a,'sessions')),b0=await responseJson(await request(b,'sessions'));assert.notEqual(a0.context,b0.context);assert.doesNotMatch(JSON.stringify(a0),/correctIndex|SECRET|conn-a/);
 const start=(context,rev=1)=>({confirm:true,context,action:'start',sessionId,quizId,quizRevision:rev,requestId:crypto.randomUUID()});
 assert.equal((await request(a,'sessions',start(b0.context))).status,403);await responseJson(await request(a,'sessions',start(a0.context,2)),409);
 const a1=await responseJson(await request(a,'sessions',start(a0.context))),b1=await responseJson(await request(b,'sessions',start(b0.context)));assert.equal(a1.session.sessionId,b1.session.sessionId);assert.notEqual(a1.session.question,b1.session.question);assert.equal(a1.session.closesAtMs-a1.session.openedAtMs,30000);assert.doesNotMatch(JSON.stringify(a1),/correctIndex|actor_id|connection_id/);
 const close={confirm:true,context:a0.context,action:'close',sessionId,expectedVersion:1,requestId:crypto.randomUUID()};await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id=?").bind(a.site).run();assert.equal((await responseJson(await request(a,'sessions',close))).session.state,'closed');await responseJson(await request(a,'sessions',close),409);
 assert.equal((await responseJson(await request(b,'sessions'))).sessions[0].state,'open');assert.equal((await rows(db,'SELECT * FROM community_quiz_sessions')).length,2);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR10 signed managed quiz question/answer: exact own active session, one answer, no score or passive points',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}}),{CREATOR_QUIZ_DRAFT_READY:'enabled',CREATOR_QUIZ_SESSION_READY:'enabled',CREATOR_QUIZ_ANSWER_READY:'enabled',CREATOR_QUIZ_PUBLIC_READY:'enabled',CREATOR_QUIZ_OVERLAY_READY:'enabled'});t.after(()=>mf.dispose());
 db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0});
 for(const tenant of tenants){const commands=[['question','kviz','Kvízkérdés'],['answer','valasz','Kvízválasz rögzítése']].map(([op,trigger,template])=>({id:'quiz-'+op,trigger,template,actionRef:'community.quiz.'+op,enabled:true,publicListed:false,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}}));const c=compileDraft({...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands},{siteId:tenant.site,channelId:tenant.channel,botUserId:'200'},1);assert.equal(c.ok,true,JSON.stringify(c));await db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").bind(JSON.stringify(c.draft),tenant.site).run();}
 assert.equal((await responseJson(await activate(a),409)).code,'unsupported_draft');
 for(const name of ['0101_community_quiz_drafts','0102_community_quiz_sessions','0103_community_quiz_answers','0104_community_quiz_public_grants','0105_community_quiz_overlay_grants','0049_chatbot_overlay_alerts'])await execute(db,migration(name));
 for(const tenant of tenants)assert.equal((await responseJson(await activate(tenant))).active,true);
 const request=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/quiz-'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const quizId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',sessionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',contexts={};
 for(const tenant of tenants){const d=await responseJson(await request(tenant,'drafts'));await responseJson(await request(tenant,'drafts',{confirm:true,context:d.context,operation:'create',quizId,expectedRevision:0,requestId:crypto.randomUUID(),plan:{question:'Saját '+tenant.suffix,options:['Piros','Kék','Zöld'],correctIndex:1,durationSeconds:120}}));
 const s=await responseJson(await request(tenant,'sessions'));contexts[tenant.site]=s.context;await responseJson(await request(tenant,'sessions',{confirm:true,context:s.context,action:'start',sessionId,quizId,quizRevision:1,requestId:crypto.randomUUID()}));}
 const adminPublic=(tenant,body)=>request(tenant,'public',body),publicRead=(tenant,path='/api/public/quiz/v1')=>mf.dispatchFetch(tenant.origin+path,{redirect:'manual'});
 await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const tokens=new Map();for(const tenant of tenants){const token=await createChatbotOverlayToken();tokens.set(tenant.site,token.token);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,token.tokenHash,token.expiresAtMs).run();}
 const obs=async(tenant,token=tokens.get(tenant.site),status=200)=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(tenant.site).run();return responseJson(await mf.dispatchFetch(tenant.origin+"/api/public/chatbot-overlay",{headers:{Authorization:"Bearer "+token}}),status);};
 const aObs=await responseJson(await request(a,'overlay'));assert.equal(aObs.grant,null);assert.equal((await obs(a)).quiz,null);await obs(b,tokens.get(a.site),404);
 const aPublic=await responseJson(await adminPublic(a)),bPublic=await responseJson(await adminPublic(b));assert.equal(aPublic.grant,null);assert.equal((await publicRead(a)).status,404);
 const show=(ctx,action,version,expectedGrantVersion)=>({confirm:true,context:ctx,action,sessionId,sessionVersion:version,expectedGrantVersion,requestId:crypto.randomUUID()});
 assert.equal((await adminPublic(a,show(bPublic.context,'showQuestion',1,0))).status,403);
 assert.equal((await responseJson(await adminPublic(a,show(aPublic.context,'showQuestion',1,0)))).grant.state,'question');
 assert.equal((await obs(a)).quiz,null);assert.equal((await request(a,'overlay',show(aPublic.context,'showQuestion',1,0))).status,403);
 await responseJson(await request(a,'overlay',show(aObs.context,'showQuestion',1,0)));const openObs=(await obs(a)).quiz;assert.equal(openObs.mode,'question');assert.equal(openObs.correctIndex,null);assert.equal((await obs(b)).quiz,null);
 const openPublic=(await responseJson(await publicRead(a))).data;assert.equal(openPublic.mode,'question');assert.equal(openPublic.correctIndex,null);assert.equal(openPublic.counts,null);assert.equal((await publicRead(b)).status,404);
 const html=await publicRead(a,'/community/quiz');assert.equal(html.status,200);assert.doesNotMatch(await html.text(),/session_id|viewer_id|helyes<\/li>/);
 const chat=async(tenant,id,text,state='sent',user='310',extra={})=>{assert.equal((await signed(mf,tenant,{id,text,user,badges:[],...extra})).status,204);await terminal(db,tenant.site,id,state);};
 for(const tenant of tenants){await chat(tenant,'same-question','!kviz');await chat(tenant,'same-answer','!valasz A');}
 assert.deepEqual(sends.map(s=>[s.broadcaster_id,s.message]),[['100','Kvíz: Saját a | A: Piros | B: Kék | C: Zöld | !valasz A–C'],['100','A válaszod rögzítve.'],['101','Kvíz: Saját b | A: Piros | B: Kék | C: Zöld | !valasz A–C'],['101','A válaszod rögzítve.']]);
 assert.equal((await rows(db,'SELECT * FROM community_quiz_answers')).length,2);
 const result=async tenant=>responseJson(await mf.dispatchFetch(tenant.origin+'/api/admin/community/quiz-results?sessionId='+sessionId,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'}));
 for(const tenant of tenants){const r=(await result(tenant)).result;assert.equal(r.answerCount,1);assert.equal(r.correctIndex,null);assert.equal(r.counts,null);assert.equal(r.state,'open');}
 assert.equal((await mf.dispatchFetch(a.origin+'/api/admin/community/quiz-results?sessionId=cccccccc-cccc-cccc-cccc-cccccccccccc',{headers:{Cookie:'sanci9517_session='+a.token},redirect:'manual'})).status,404);

 await chat(a,'duplicate-answer','!valasz B','cancelled');await chat(a,'invalid-option','!valasz D','cancelled','311');assert.equal((await rows(db,"SELECT * FROM community_quiz_answers WHERE site_id=?",a.site))[0].option_index,0);
 for(const [id,extra] of [['shared',{source:'101'}],['owner',{user:'100'}],['bot',{user:'200'}],['invalid-args',{text:'!valasz A B'}]])assert.equal((await signed(mf,a,{id,text:'!valasz A',user:'311',...extra})).status,204);
 assert.equal(sends.length,4);
 race={tenant:a,apply:async()=>{await responseJson(await request(a,'sessions',{confirm:true,context:contexts[a.site],action:'close',sessionId,expectedVersion:1,requestId:crypto.randomUUID()}));}};
 await chat(a,'close-race','!valasz B','cancelled','311');
 assert.equal((await publicRead(a)).status,404);
 assert.equal((await responseJson(await adminPublic(a,show(aPublic.context,'showResults',2,1)))).grant.state,'results');
 assert.equal((await obs(a)).quiz,null);await responseJson(await request(a,'overlay',show(aObs.context,'showResults',2,1)));const closedObs=(await obs(a)).quiz;assert.equal(closedObs.correctIndex,1);assert.deepEqual(closedObs.counts,[1,0,0]);
 await responseJson(await request(a,'overlay',{confirm:true,context:aObs.context,action:'revoke',sessionId,expectedGrantVersion:2,requestId:crypto.randomUUID()}));assert.equal((await obs(a)).quiz,null);
 const publicResult=(await responseJson(await publicRead(a))).data;assert.equal(publicResult.mode,'results');assert.equal(publicResult.correctIndex,1);assert.deepEqual(publicResult.counts,[1,0,0]);assert.doesNotMatch(JSON.stringify(publicResult),/sessionId|quizId|viewer_id|receipt_nonce/);
 await responseJson(await adminPublic(a,{confirm:true,context:aPublic.context,action:'revoke',sessionId,expectedGrantVersion:2,requestId:crypto.randomUUID()}));assert.equal((await publicRead(a)).status,404);assert.equal((await publicRead(b)).status,404);
 const closed=(await result(a)).result;assert.equal(closed.state,'closed');assert.equal(closed.correctIndex,1);assert.deepEqual(closed.counts,[1,0,0]);assert.equal(closed.answerCount,1);assert.doesNotMatch(JSON.stringify(closed),/viewer_id|receipt_nonce|message_id|delivery_id/);assert.equal((await result(b)).result.counts,null);

 race={tenant:b,apply:async()=>{assert.equal((await signed(mf,b,{id:'revoked-quiz',kind:'revocation'})).status,204);}};
 await chat(b,'revoke-race','!valasz B','cancelled','311');
 assert.equal((await rows(db,'SELECT * FROM community_quiz_answers')).length,2);assert.equal(sends.length,4);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_loyalty_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
});

test('BR10 actual own Creator free round authoring, two sites, exact snapshot, cancel and no external effect',{skip:!bundle,timeout:60000},async t=>{
 const unexpected=[],mf=worker(async request=>{unexpected.push(new URL(request.url).pathname);return new Response('Unexpected provider request',{status:500});},{CREATOR_COMMUNITY_ROUND_AUTHORING_READY:'enabled',COMMUNITY_GIVEAWAYS_ENABLED:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db,[...candidates,'0106_community_round_authoring_audit']);const [a,b]=tenants;
 const req=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+'/api/admin/community/round-authoring',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const selected=(d,k='giveaway')=>d.rounds.find(x=>x.kind===k),make=(d,kind,requestId)=>({confirm:true,context:d.context,action:'create',kind,expectedVersion:selected(d,kind).version,requestId,plan:{title:'Saját '+kind,rules:'Ingyenes',capacity:kind==='giveaway'?500:4,requiredRole:'all',deadlineAtMs:Date.now()+60000}});
 const transition=(d,action,kind,requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action,kind,expectedVersion:selected(d,kind).version,roundId:selected(d,kind).roundId,requestId});
 const ad=await responseJson(await req(a)),bd=await responseJson(await req(b));assert.equal(ad.rounds.length,2);assert.equal(bd.rounds.length,2);assert.notEqual(ad.context,bd.context);const shared=crypto.randomUUID();
 assert.equal((await req(a,make(bd,'giveaway',shared))).status,403);const ar=await responseJson(await req(a,make(ad,'giveaway',shared))),br=await responseJson(await req(b,make(bd,'giveaway',shared)));assert.notEqual(ar.roundId,br.roundId);
 const ao=await responseJson(await req(a)),bo=await responseJson(await req(b));assert.equal(selected(ao).status,'draft');assert.equal(selected(bo).roundId,br.roundId);
 const openId=crypto.randomUUID();await responseJson(await req(a,transition(ao,'open','giveaway',openId)));await responseJson(await req(b,transition(bo,'open','giveaway',openId)));assert.equal((await req(a,transition(ao,'open','giveaway'))).status,409);
 for(const id of [ar.roundId,br.roundId])await db.prepare("INSERT INTO community_entries VALUES(?,'300','viewer','waiting',?,?)").bind(id,Date.now()-1,Date.now()-1).run();
 const ac=await responseJson(await req(a)),bc=await responseJson(await req(b));assert.equal(selected(ac).waitingCount,1);const closeId=crypto.randomUUID();await responseJson(await req(a,transition(ac,'close','giveaway',closeId)));await responseJson(await req(b,transition(bc,'close','giveaway',closeId)));
 assert.equal((await rows(db,'SELECT * FROM community_giveaway_snapshots WHERE eligible_count=1')).length,2);assert.deepEqual(await rows(db,'SELECT * FROM community_draws'),[]);
 const ag=await responseJson(await req(a));await responseJson(await req(a,make(ag,'game',crypto.randomUUID())));const g=await responseJson(await req(a));await responseJson(await req(a,transition(g,'cancel','game')));assert.equal(selected(await responseJson(await req(a)),'game').status,'closed');assert.equal(selected(await responseJson(await req(b)),'game').status,null);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
});

test('BR10 actual private free managed giveaway draw unique eligible candidate, two Creator sites and no publication',{skip:!bundle,timeout:60000},async t=>{
 const unexpected=[],mf=worker(async request=>{unexpected.push(new URL(request.url).pathname);return new Response('Unexpected provider request',{status:500});},{CREATOR_COMMUNITY_ROUND_AUTHORING_READY:'enabled',CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY:'enabled',CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY:'enabled',CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY:'enabled',COMMUNITY_GIVEAWAYS_ENABLED:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db,[...candidates,'0106_community_round_authoring_audit','0107_community_giveaway_managed_draws','0108_community_giveaway_public_grants','0109_community_giveaway_overlay_grants','0049_chatbot_overlay_alerts']);const [a,b]=tenants;
 const req=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const selected=d=>d.rounds.find(x=>x.kind==='giveaway'),transition=(d,action)=>({confirm:true,context:d.context,action,kind:'giveaway',expectedVersion:selected(d).version,roundId:selected(d).roundId,requestId:crypto.randomUUID()});
 for(const tenant of tenants){const d=await responseJson(await req(tenant,'round-authoring')),r=await responseJson(await req(tenant,'round-authoring',{confirm:true,context:d.context,action:'create',kind:'giveaway',expectedVersion:selected(d).version,requestId:crypto.randomUUID(),plan:{title:'Saját '+tenant.suffix,rules:'Ingyenes',capacity:500,requiredRole:'all',deadlineAtMs:Date.now()+60000}}));await responseJson(await req(tenant,'round-authoring',transition(await responseJson(await req(tenant,'round-authoring')),'open')));for(let i=0;i<2;i++)await db.prepare("INSERT INTO community_entries VALUES(?,?,?,'waiting',?,?)").bind(r.roundId,String(300+i),'viewer'+i,Date.now()-1,Date.now()-1).run();await responseJson(await req(tenant,'round-authoring',transition(await responseJson(await req(tenant,'round-authoring')),'close')));}
 const draw=(d,requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action:'draw',roundId:d.target.roundId,expectedVersion:d.target.version,requestId});
 const ad=await responseJson(await req(a,'giveaway-draw')),bd=await responseJson(await req(b,'giveaway-draw'));assert.equal(ad.target.availableCount,2);assert.notEqual(ad.target.roundId,bd.target.roundId);const shared=crypto.randomUUID();assert.equal((await req(a,'giveaway-draw',draw(bd,shared))).status,403);
 const ar=await responseJson(await req(a,'giveaway-draw',draw(ad,shared)));await responseJson(await req(b,'giveaway-draw',draw(bd,shared)));assert.equal(ar.result.published,false);assert.equal((await req(a,'giveaway-draw',draw(ad,shared))).status,409);
 const publicRead=tenant=>mf.dispatchFetch(tenant.origin+'/api/public/giveaway-result/v1',{redirect:'manual'}),show=(d,requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action:'show',roundId:d.target.roundId,drawNumber:d.target.drawNumber,expectedVersion:d.target.version,expectedGrantVersion:d.grant?.version??0,requestId});
 await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const tokens=new Map();for(const tenant of tenants){const token=await createChatbotOverlayToken();tokens.set(tenant.site,token.token);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,token.tokenHash,token.expiresAtMs).run();}
 const obs=async(tenant,token=tokens.get(tenant.site),status=200)=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(tenant.site).run();return responseJson(await mf.dispatchFetch(tenant.origin+"/api/public/chatbot-overlay",{headers:{Authorization:"Bearer "+token}}),status);};
 const ao=await responseJson(await req(a,'giveaway-overlay'));assert.equal(ao.grant,null);assert.equal((await obs(a)).giveawayResult,null);await obs(b,tokens.get(a.site),404);
 const ap=await responseJson(await req(a,'giveaway-public')),bp=await responseJson(await req(b,'giveaway-public'));assert.equal(ap.grant,null);assert.equal((await publicRead(a)).status,404);assert.equal((await req(a,'giveaway-public',show(bp))).status,403);
 await responseJson(await req(a,'giveaway-public',show(ap)));const published=(await responseJson(await publicRead(a))).data;assert.equal(published.drawNumber,1);assert.equal(published.remainingCount,1);assert.doesNotMatch(JSON.stringify(published),/viewer|login|seed|drawId|roundId/);assert.equal((await publicRead(b)).status,404);const page=await mf.dispatchFetch(a.origin+'/community/giveaway-result');assert.equal(page.status,200);assert.doesNotMatch(await page.text(),/viewer0|viewer1/);
 assert.equal((await obs(a)).giveawayResult,null);assert.equal((await req(a,'giveaway-overlay',show(ap))).status,403);await responseJson(await req(a,'giveaway-overlay',show(ao)));const overlay=(await obs(a)).giveawayResult;assert.equal(overlay.drawNumber,1);assert.doesNotMatch(JSON.stringify(overlay),/viewer|login|seed|drawId|roundId/);assert.equal((await obs(b)).giveawayResult,null);
 const next=await responseJson(await req(a,'giveaway-draw'));assert.equal(next.target.availableCount,1);const ar2=await responseJson(await req(a,'giveaway-draw',draw(next)));assert.notEqual(ar2.result.login,ar.result.login);const final=await responseJson(await req(a,'giveaway-draw'));assert.equal(final.target.availableCount,0);assert.equal(final.target.latest.published,false);assert.equal((await req(a,'giveaway-draw',draw(final))).status,409);assert.equal((await responseJson(await req(b,'giveaway-draw'))).target.availableCount,1);
 assert.equal((await obs(a)).giveawayResult,null);
 assert.equal((await publicRead(a)).status,404);const ap2=await responseJson(await req(a,'giveaway-public'));await responseJson(await req(a,'giveaway-public',show(ap2)));assert.equal((await responseJson(await publicRead(a))).data.drawNumber,2);const ap3=await responseJson(await req(a,'giveaway-public'));await responseJson(await req(a,'giveaway-public',{confirm:true,context:ap3.context,action:'revoke',expectedGrantVersion:ap3.grant.version,requestId:crypto.randomUUID()}));assert.equal((await publicRead(a)).status,404);
 assert.equal((await rows(db,'SELECT * FROM community_draws WHERE published_at IS NULL')).length,3);assert.equal((await rows(db,'SELECT * FROM community_giveaway_managed_draws')).length,3);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
});

test('BR10 private free poll drafts bundled Worker: exact two creators, revisions and no live or points effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE},req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-(?:game|quiz|poll)-drafts\.js|assets\/admin-community-quote-library\.css)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,path='/api/admin/community/poll-drafts';
 const request=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await request(a)).status,503);await execute(db,migration('0110_community_poll_drafts'));
 for(const tenant of [a,b]){for(const endpoint of ['/admin/chatbot','/admin/community']){const shell=await mf.dispatchFetch(tenant.origin+endpoint,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});if(endpoint==='/admin/community'&&tenant===b){assert.equal(shell.status,403);continue;}assert.equal(shell.status,200);const text=await shell.text();assert.match(text,/admin-community-game-drafts\.js\?v=4-preserve-local-draft/);assert.match(text,/admin-community-poll-drafts\.js\?v=3-review/);assert.match(text,/admin-community-quote-library\.css\?v=7-point-drop-review/);}const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-game-drafts.js?v=4-preserve-local-draft',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/validSample/);}

 const ar=await responseJson(await request(a)),br=await responseJson(await request(b));assert.equal(ar.code,'ok');assert.notEqual(ar.context,br.context);assert.deepEqual(ar.drafts,[]);assert.ok(Number.isSafeInteger(ar.sampledAt));assert.deepEqual(Object.keys(ar).sort(),['code','context','drafts','sampledAt']);
 const pollId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId=crypto.randomUUID(),plan={question:'Saját A kérdés',options:['A','B','C'],durationSeconds:45};
 const action=(context,operation='create',revision=0,p=plan,rid=requestId)=>({confirm:true,context,operation,pollId,expectedRevision:revision,requestId:rid,...(operation==='cancel'?{}:{plan:p})});
 assert.equal((await request(a,action(br.context))).status,403);assert.equal((await request(a,action(ar.context),{origin:b.origin})).status,403);
 const a1=await responseJson(await request(a,action(ar.context))),b1=await responseJson(await request(b,action(br.context,'create',0,{...plan,question:'Saját B'})));
 assert.equal(a1.draft.pollId,b1.draft.pollId);assert.notEqual(a1.draft.question,b1.draft.question);assert.doesNotMatch(JSON.stringify(a1),/conn-a|tenant_access|actor_id|generation/);
 const revise=action(ar.context,'revise',1,{...plan,durationSeconds:90},crypto.randomUUID());assert.equal((await responseJson(await request(a,revise))).draft.revision,2);await responseJson(await request(a,revise),409);
 const before=await rows(db,'SELECT * FROM community_poll_draft_revisions ORDER BY site_id,revision'),read=await responseJson(await request(b));assert.equal(read.drafts[0].revision,1);assert.ok(read.sampledAt>=read.drafts[0].updatedAtMs&&read.sampledAt<=Date.now());assert.deepEqual(await rows(db,'SELECT * FROM community_poll_draft_revisions ORDER BY site_id,revision'),before);
 await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id=?").bind(a.site).run();assert.equal((await responseJson(await request(a))).drafts[0].bindingCurrent,false);
 await responseJson(await request(a,action(ar.context,'revise',2,plan,crypto.randomUUID())),409);assert.equal((await responseJson(await request(a,action(ar.context,'cancel',2,plan,crypto.randomUUID())))).draft.state,'cancelled');assert.equal((await responseJson(await request(a))).drafts[0].bindingCurrent,false);
 assert.equal((await mf.dispatchFetch(a.origin+'/api/public/community/poll-drafts',{redirect:'manual'})).status,404);assert.ok([401,403].includes((await request(b,undefined,{token:a.token})).status));
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await request(b,action(br.context,'cancel',1,plan,crypto.randomUUID()))).status));
 assert.equal((await rows(db,'SELECT * FROM community_poll_draft_revisions')).length,4);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR10 local free poll sessions bundled Worker: exact own start/close, stale drafts and no point effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{CREATOR_POLL_DRAFT_READY:'enabled',CREATOR_POLL_SESSION_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const request=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/poll-'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 await execute(db,migration('0110_community_poll_drafts'));assert.equal((await request(a,'sessions')).status,503);await execute(db,migration('0111_community_poll_sessions'));
 const pollId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',sessionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',requestId=crypto.randomUUID();
 for(const tenant of tenants){const d=await responseJson(await request(tenant,'drafts'));const result=await responseJson(await request(tenant,'drafts',{confirm:true,context:d.context,operation:'create',pollId,expectedRevision:0,requestId,plan:{question:'Saját '+tenant.suffix,options:['A','B'],durationSeconds:30}}));assert.equal(result.draft.revision,1);}
 const a0=await responseJson(await request(a,'sessions')),b0=await responseJson(await request(b,'sessions'));assert.notEqual(a0.context,b0.context);assert.doesNotMatch(JSON.stringify(a0),/correctIndex|SECRET|conn-a/);
 const start=(context,rev=1)=>({confirm:true,context,action:'start',sessionId,pollId,pollRevision:rev,requestId:crypto.randomUUID()});
 assert.equal((await request(a,'sessions',start(b0.context))).status,403);await responseJson(await request(a,'sessions',start(a0.context,2)),409);
 const a1=await responseJson(await request(a,'sessions',start(a0.context))),b1=await responseJson(await request(b,'sessions',start(b0.context)));assert.equal(a1.session.sessionId,b1.session.sessionId);assert.notEqual(a1.session.question,b1.session.question);assert.equal(a1.session.closesAtMs-a1.session.openedAtMs,30000);assert.doesNotMatch(JSON.stringify(a1),/correctIndex|actor_id|connection_id/);
 const close={confirm:true,context:a0.context,action:'close',sessionId,expectedVersion:1,requestId:crypto.randomUUID()};await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id=?").bind(a.site).run();assert.equal((await responseJson(await request(a,'sessions',close))).session.state,'closed');await responseJson(await request(a,'sessions',close),409);
 assert.equal((await responseJson(await request(b,'sessions'))).sessions[0].state,'open');assert.equal((await rows(db,'SELECT * FROM community_poll_sessions')).length,2);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR10 signed managed poll question/vote: exact own active session, one vote, no score or passive points',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}}),{CREATOR_POLL_DRAFT_READY:'enabled',CREATOR_POLL_SESSION_READY:'enabled',CREATOR_POLL_VOTE_READY:'enabled',CREATOR_POLL_PUBLIC_READY:'enabled',CREATOR_POLL_OVERLAY_READY:'enabled'});t.after(()=>mf.dispose());
 db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0});
 for(const tenant of tenants){const commands=[['question','szavazas','Szavazási kérdés'],['vote','szavaz','Szavazat rögzítése']].map(([op,trigger,template])=>({id:'poll-'+op,trigger,template,actionRef:'community.poll.'+op,enabled:true,publicListed:false,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}}));const c=compileDraft({...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands},{siteId:tenant.site,channelId:tenant.channel,botUserId:'200'},1);assert.equal(c.ok,true,JSON.stringify(c));await db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").bind(JSON.stringify(c.draft),tenant.site).run();}
 assert.equal((await responseJson(await activate(a),409)).code,'unsupported_draft');
 for(const name of ['0110_community_poll_drafts','0111_community_poll_sessions','0112_community_poll_votes','0113_community_poll_public_grants','0114_community_poll_overlay_grants','0049_chatbot_overlay_alerts'])await execute(db,migration(name));
 for(const tenant of tenants)assert.equal((await responseJson(await activate(tenant))).active,true);
 const request=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/poll-'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const pollId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',sessionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',contexts={};
 for(const tenant of tenants){const d=await responseJson(await request(tenant,'drafts'));await responseJson(await request(tenant,'drafts',{confirm:true,context:d.context,operation:'create',pollId,expectedRevision:0,requestId:crypto.randomUUID(),plan:{question:'Saját '+tenant.suffix,options:['Piros','Kék','Zöld'],durationSeconds:120}}));
 const s=await responseJson(await request(tenant,'sessions'));contexts[tenant.site]=s.context;await responseJson(await request(tenant,'sessions',{confirm:true,context:s.context,action:'start',sessionId,pollId,pollRevision:1,requestId:crypto.randomUUID()}));}
 const adminPublic=(tenant,body)=>request(tenant,'public',body),publicRead=(tenant,path='/api/public/poll/v1')=>mf.dispatchFetch(tenant.origin+path,{redirect:'manual'});
 await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const tokens=new Map();for(const tenant of tenants){const token=await createChatbotOverlayToken();tokens.set(tenant.site,token.token);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,token.tokenHash,token.expiresAtMs).run();}
 const obs=async(tenant,token=tokens.get(tenant.site),status=200)=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(tenant.site).run();return responseJson(await mf.dispatchFetch(tenant.origin+"/api/public/chatbot-overlay",{headers:{Authorization:"Bearer "+token}}),status);};
 const aObs=await responseJson(await request(a,'overlay'));assert.equal(aObs.grant,null);assert.equal((await obs(a)).poll,null);await obs(b,tokens.get(a.site),404);
 const aPublic=await responseJson(await adminPublic(a)),bPublic=await responseJson(await adminPublic(b));assert.equal(aPublic.grant,null);assert.equal((await publicRead(a)).status,404);
 const show=(ctx,action,version,expectedGrantVersion)=>({confirm:true,context:ctx,action,sessionId,sessionVersion:version,expectedGrantVersion,requestId:crypto.randomUUID()});
 assert.equal((await adminPublic(a,show(bPublic.context,'showQuestion',1,0))).status,403);
 assert.equal((await responseJson(await adminPublic(a,show(aPublic.context,'showQuestion',1,0)))).grant.state,'question');
 assert.equal((await obs(a)).poll,null);assert.equal((await request(a,'overlay',show(aPublic.context,'showQuestion',1,0))).status,403);
 await responseJson(await request(a,'overlay',show(aObs.context,'showQuestion',1,0)));const openObs=(await obs(a)).poll;assert.equal(openObs.mode,'question');assert.equal((await obs(b)).poll,null);
 const openPublic=(await responseJson(await publicRead(a))).data;assert.equal(openPublic.mode,'question');assert.equal(openPublic.counts,null);assert.equal((await publicRead(b)).status,404);
 const html=await publicRead(a,'/community/poll');assert.equal(html.status,200);assert.doesNotMatch(await html.text(),/session_id|viewer_id|helyes<\/li>/);
 const chat=async(tenant,id,text,state='sent',user='310',extra={})=>{assert.equal((await signed(mf,tenant,{id,text,user,badges:[],...extra})).status,204);await terminal(db,tenant.site,id,state);};
 for(const tenant of tenants){await chat(tenant,'same-question','!szavazas');await chat(tenant,'same-vote','!szavaz A');}
 assert.deepEqual(sends.map(s=>[s.broadcaster_id,s.message]),[['100','Szavazás: Saját a | A: Piros | B: Kék | C: Zöld | !szavaz A–C'],['100','A szavazatod rögzítve.'],['101','Szavazás: Saját b | A: Piros | B: Kék | C: Zöld | !szavaz A–C'],['101','A szavazatod rögzítve.']]);
 assert.equal((await rows(db,'SELECT * FROM community_poll_votes')).length,2);
 const result=async tenant=>responseJson(await mf.dispatchFetch(tenant.origin+'/api/admin/community/poll-results?sessionId='+sessionId,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'}));
 for(const tenant of tenants){const r=(await result(tenant)).result;assert.equal(r.voteCount,1);assert.equal(r.counts,null);assert.equal(r.state,'open');}
 assert.equal((await mf.dispatchFetch(a.origin+'/api/admin/community/poll-results?sessionId=cccccccc-cccc-cccc-cccc-cccccccccccc',{headers:{Cookie:'sanci9517_session='+a.token},redirect:'manual'})).status,404);

 await chat(a,'duplicate-vote','!szavaz B','cancelled');await chat(a,'invalid-option','!szavaz D','cancelled','311');assert.equal((await rows(db,"SELECT * FROM community_poll_votes WHERE site_id=?",a.site))[0].option_index,0);
 for(const [id,extra] of [['shared',{source:'101'}],['owner',{user:'100'}],['bot',{user:'200'}],['invalid-args',{text:'!szavaz A B'}]])assert.equal((await signed(mf,a,{id,text:'!szavaz A',user:'311',...extra})).status,204);
 assert.equal(sends.length,4);
 race={tenant:a,apply:async()=>{await responseJson(await request(a,'sessions',{confirm:true,context:contexts[a.site],action:'close',sessionId,expectedVersion:1,requestId:crypto.randomUUID()}));}};
 await chat(a,'close-race','!szavaz B','cancelled','311');
 assert.equal((await publicRead(a)).status,404);
 assert.equal((await responseJson(await adminPublic(a,show(aPublic.context,'showResults',2,1)))).grant.state,'results');
 assert.equal((await obs(a)).poll,null);await responseJson(await request(a,'overlay',show(aObs.context,'showResults',2,1)));const closedObs=(await obs(a)).poll;assert.deepEqual(closedObs.counts,[1,0,0]);
 await responseJson(await request(a,'overlay',{confirm:true,context:aObs.context,action:'revoke',sessionId,expectedGrantVersion:2,requestId:crypto.randomUUID()}));assert.equal((await obs(a)).poll,null);
 const publicResult=(await responseJson(await publicRead(a))).data;assert.equal(publicResult.mode,'results');assert.deepEqual(publicResult.counts,[1,0,0]);assert.doesNotMatch(JSON.stringify(publicResult),/sessionId|pollId|viewer_id|receipt_nonce/);
 await responseJson(await adminPublic(a,{confirm:true,context:aPublic.context,action:'revoke',sessionId,expectedGrantVersion:2,requestId:crypto.randomUUID()}));assert.equal((await publicRead(a)).status,404);assert.equal((await publicRead(b)).status,404);
 const closed=(await result(a)).result;assert.equal(closed.state,'closed');assert.deepEqual(closed.counts,[1,0,0]);assert.equal(closed.voteCount,1);assert.doesNotMatch(JSON.stringify(closed),/viewer_id|receipt_nonce|message_id|delivery_id/);assert.equal((await result(b)).result.counts,null);

 race={tenant:b,apply:async()=>{assert.equal((await signed(mf,b,{id:'revoked-poll',kind:'revocation'})).status,204);}};
 await chat(b,'revoke-race','!szavaz B','cancelled','311');
 assert.equal((await rows(db,'SELECT * FROM community_poll_votes')).length,2);assert.equal(sends.length,4);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_loyalty_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
});

test('BR10 private visual choice bundled Worker: two creators, verified seed, no provider or points',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],mf=worker(async req=>{outbound.push(new URL(req.url).pathname);return new Response('No provider access permitted',{status:500});},{CREATOR_VISUAL_CHOICE_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,path='/api/admin/community/visual-choice';
 const request=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await request(a)).status,503);await execute(db,migration('0115_community_visual_choice_audit'));
 const ar=await responseJson(await request(a)),br=await responseJson(await request(b));assert.equal(ar.code,'ok');assert.notEqual(ar.context,br.context);assert.deepEqual(ar.choices,[]);
 const requestId=crypto.randomUUID(),plan={title:'Saját választás',options:['A','B','C']},action=(context,p=plan)=>({confirm:true,context,action:'select',requestId,plan:p});
 assert.equal((await request(a,action(br.context))).status,403);assert.equal((await request(a,action(ar.context),{origin:b.origin})).status,403);
 const a1=await responseJson(await request(a,action(ar.context))),b1=await responseJson(await request(b,action(br.context,{title:'Másik',options:['X','Y']})));assert.equal(a1.choice.requestId,b1.choice.requestId);assert.notEqual(a1.choice.seed,b1.choice.seed);assert.equal(a1.choice.title,plan.title);assert.ok(plan.options[a1.choice.selectedIndex]);assert.doesNotMatch(JSON.stringify(a1),/conn-a|tenant_access|actor_id|generation/);
 await responseJson(await request(a,action(ar.context)),409);assert.deepEqual((await responseJson(await request(a))).choices,[a1.choice]);assert.deepEqual((await responseJson(await request(b))).choices,[b1.choice]);assert.equal((await mf.dispatchFetch(a.origin+'/api/public/community/visual-choice',{redirect:'manual'})).status,404);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await request(b,action(br.context))).status));
 assert.equal((await rows(db,'SELECT * FROM community_visual_choice_audit')).length,2);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR11 own rights-cleared private media catalogue bundled Worker: exact HEAD/scope, revoke, no provider',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],mf=worker(async req=>{outbound.push(new URL(req.url).pathname);return new Response('No provider access permitted',{status:500});},{CREATOR_MEDIA_REQUEST_CATALOG_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const bucket=await mf.getR2Bucket('MEDIA');const [a,b]=tenants,path='/api/admin/community/media-request-catalog',id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 await execute(db,"CREATE TABLE media(id TEXT,site_id TEXT,object_key TEXT,mime_type TEXT,size_bytes INTEGER,original_name TEXT,rights_consent_status TEXT,rights_expires_on TEXT,source_url TEXT,license TEXT,rights_holder TEXT,archived_at TEXT,created_at TEXT,PRIMARY KEY(site_id,id));");
 for(const tenant of tenants){const key='sites/'+tenant.site+'/media/'+id;await bucket.put(key,new Uint8Array(44),{httpMetadata:{contentType:'audio/wav'}});await db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,tenant.site,key,'audio/wav',44,'Synthetic silent fixture','granted','','','Own upload','Creator',null,'2026-01-01').run();}
 const request=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await request(a)).status,503);await execute(db,migration('0116_community_media_request_catalog'));
 const ar=await responseJson(await request(a)),br=await responseJson(await request(b));assert.equal(ar.code,'ok');assert.notEqual(ar.context,br.context);assert.deepEqual(ar.media.map(x=>x.assetId),[id]);
 const requestId=crypto.randomUUID(),action=(context,title='Own fixture')=>({confirm:true,context,action:'bind',assetId:id,expectedVersion:0,requestId,alias:'intro',title,declaredSeconds:10,rightsConfirmed:true});
 assert.equal((await request(a,action(br.context))).status,403);assert.equal((await request(a,action(ar.context),{origin:b.origin})).status,403);
 const a1=await responseJson(await request(a,action(ar.context))),b1=await responseJson(await request(b,action(br.context,'Peer fixture')));assert.equal(a1.entry.assetId,b1.entry.assetId);assert.notEqual(a1.entry.title,b1.entry.title);assert.doesNotMatch(JSON.stringify(a1),/object_key|object_etag|rights_hash|sites\//);
 await db.prepare("UPDATE media SET rights_consent_status='revoked' WHERE site_id=? AND id=?").bind(a.site,id).run();assert.equal((await responseJson(await request(a))).catalog[0].metadataCurrent,false);assert.equal((await responseJson(await request(b))).catalog[0].metadataCurrent,true);
 const revoke={confirm:true,context:ar.context,action:'revoke',assetId:id,expectedVersion:1,requestId:crypto.randomUUID()};assert.equal((await responseJson(await request(a,revoke))).entry.state,'revoked');assert.equal((await responseJson(await request(b))).catalog[0].state,'bound');
 assert.equal((await mf.dispatchFetch(a.origin+'/api/public/community/media-request-catalog',{redirect:'manual'})).status,404);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(outbound,[]);
});

test('BR11 signed own media request exact rights and receipt, two creators, no playback or points',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,race=null;
 const mf=worker(fixtureProvider(sends,unexpected,async tenant=>{if(race&&race.tenant===tenant){const apply=race.apply;race=null;await apply();}}),{CREATOR_MEDIA_REQUEST_CATALOG_READY:'enabled',CREATOR_MEDIA_REQUEST_CHAT_READY:'enabled',CREATOR_MEDIA_REQUEST_REVIEW_READY:'enabled',CREATOR_MEDIA_PLAYBACK_GRANT_READY:'enabled',CREATOR_MEDIA_PLAYBACK_STREAM_READY:'enabled',CREATOR_MEDIA_OBS_GRANT_READY:'enabled',CREATOR_MEDIA_OBS_TRANSPORT_READY:'enabled',CREATOR_MEDIA_OBS_STREAM_READY:'enabled',CREATOR_MEDIA_OBS_REPORT_READY:'enabled',CREATOR_MEDIA_NOW_PLAYING_READY:'enabled',CREATOR_MEDIA_QUEUE_PRIORITY_READY:'enabled',CREATOR_MEDIA_QUEUE_PUBLIC_READY:'enabled'},req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-(?:media-request-review\.js|quote-library\.css))$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 db=await mf.getD1Database('DB');await seed(db);const bucket=await mf.getR2Bucket('MEDIA');const [a,b]=tenants,path='/api/admin/community/media-request-catalog',id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 await execute(db,"CREATE TABLE media(id TEXT,site_id TEXT,object_key TEXT,mime_type TEXT,size_bytes INTEGER,original_name TEXT,rights_consent_status TEXT,rights_expires_on TEXT,source_url TEXT,license TEXT,rights_holder TEXT,archived_at TEXT,created_at TEXT,PRIMARY KEY(site_id,id));");
 for(const tenant of tenants){const key='sites/'+tenant.site+'/media/'+id;await bucket.put(key,new Uint8Array(44),{httpMetadata:{contentType:'audio/wav'}});await db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,tenant.site,key,'audio/wav',44,'Synthetic silent fixture','granted','','','Own upload','Creator',null,'2026-01-01').run();
 const commands=[{id:'media-request',trigger:'media',template:'Médiakérés rögzítése',actionRef:'community.media.request',enabled:true,publicListed:false,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}}];
 const c=compileDraft({...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands},{siteId:tenant.site,channelId:tenant.channel,botUserId:'200'},1);assert.equal(c.ok,true,JSON.stringify(c));await db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").bind(JSON.stringify(c.draft),tenant.site).run();}
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0});
 assert.equal((await responseJson(await activate(a),409)).code,'unsupported_draft');await execute(db,migration('0116_community_media_request_catalog'));await execute(db,migration('0117_community_media_requests'));await execute(db,migration('0118_community_media_request_reviews'));await execute(db,migration('0119_community_media_playback_grants'));await execute(db,migration('0120_community_media_playback_usage'));await execute(db,migration('0121_community_media_obs_grants'));await execute(db,migration('0122_community_media_obs_transport'));await execute(db,migration('0123_community_media_queue_priorities'));await execute(db,migration('0124_community_media_queue_public_grants'));await execute(db,migration('0125_community_media_obs_reports'));await execute(db,migration('0126_community_media_now_playing_grants'));await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 for(const tenant of tenants)assert.equal((await responseJson(await activate(tenant))).active,true);
 const request=(tenant,body)=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 for(const tenant of tenants){const ctx=(await responseJson(await request(tenant))).context;await responseJson(await request(tenant,{confirm:true,context:ctx,action:'bind',assetId:id,expectedVersion:0,requestId:crypto.randomUUID(),alias:'intro',title:'Own fixture '+tenant.suffix,declaredSeconds:10,rightsConfirmed:true}));}
 const chat=async(tenant,id,text,state='sent',user='310',extra={})=>{assert.equal((await signed(mf,tenant,{id,text,user,badges:[],...extra})).status,204);await terminal(db,tenant.site,id,state);};
 for(const tenant of tenants)await chat(tenant,'same-request','!media intro');
 assert.deepEqual(sends.map(s=>[s.broadcaster_id,s.message]),[['100','Médiakérés rögzítve.'],['101','Médiakérés rögzítve.']]);assert.equal((await rows(db,'SELECT * FROM community_media_requests')).length,2);

 const review=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-request-review',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const reviewTables=['community_media_requests','community_media_request_reviews','community_media_request_catalog'];const beforeReview=await Promise.all(reviewTables.map(x=>rows(db,'SELECT * FROM '+x+' ORDER BY 1')));const started=Date.now();
 for(const tenant of tenants){for(const endpoint of ['/admin/chatbot','/admin/community']){const shell=await mf.dispatchFetch(tenant.origin+endpoint,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});if(endpoint==='/admin/community'&&tenant===b){assert.equal(shell.status,403,'existing secondary community page stage fence');continue;}assert.equal(shell.status,200,endpoint+' '+tenant.suffix);const html=await shell.text();assert.match(html,/admin-community-media-request-review\.js\?v=2-lifecycle/);assert.match(html,/admin-community-quote-library\.css\?v=7-point-drop-review/);}const script=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-media-request-review.js?v=2-lifecycle',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(script.status,200);assert.match(await script.text(),/sampledAt/);}
 const aReview=await responseJson(await review(a)),bReview=await responseJson(await review(b));assert.ok(aReview.sampledAt>=started&&aReview.sampledAt<=Date.now());assert.ok(bReview.sampledAt>=started&&bReview.sampledAt<=Date.now());assert.deepEqual(Object.keys(aReview).sort(),['code','context','requests','sampledAt']);assert.notEqual(aReview.context,bReview.context);assert.equal((await mf.dispatchFetch(a.origin+'/api/admin/community/media-request-review',{headers:{Cookie:'sanci9517_session='+b.token},redirect:'manual'})).status,401);assert.deepEqual(await Promise.all(reviewTables.map(x=>rows(db,'SELECT * FROM '+x+' ORDER BY 1'))),beforeReview);assert.equal(aReview.requests.length,1);assert.equal(bReview.requests.length,1);assert.equal(aReview.requests[0].requesterId,'310');assert.equal(aReview.requests[0].state,'pending');
 const ar={confirm:true,context:aReview.context,action:'approve',requestId:aReview.requests[0].requestId,reviewId:crypto.randomUUID(),expectedVersion:0};assert.equal((await review(a,{...ar,context:bReview.context})).status,403);
 assert.equal((await responseJson(await review(a,ar))).state,'approved');assert.equal((await responseJson(await review(b))).requests[0].state,'pending');
 const priority=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-queue-priority',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const pA=await responseJson(await priority(a)),pB=await responseJson(await priority(b));assert.equal(pA.queue.length,1);assert.deepEqual(pB.queue,[]);const pa={confirm:true,context:pA.context,requestId:ar.requestId,catalogVersion:1,expectedVersion:0,priority:3,requestNonce:crypto.randomUUID()};assert.equal((await priority(a,{...pa,context:pB.context})).status,403);assert.equal((await responseJson(await priority(a,pa))).priority,3);assert.equal((await responseJson(await priority(a))).queue[0].priority,3);assert.equal((await priority(a,{...pa,requestNonce:crypto.randomUUID()})).status,409);
 const consent=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-queue-public',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const publicQueue=tenant=>mf.dispatchFetch(tenant.origin+'/api/public/media-queue/v1',{redirect:'manual'});assert.equal((await publicQueue(a)).status,404);const cA=await responseJson(await consent(a)),cB=await responseJson(await consent(b));const grant={confirm:true,context:cA.context,action:'publish',expectedVersion:0,requestNonce:crypto.randomUUID(),selected:[{requestId:ar.requestId,catalogVersion:1,version:1}],metadataConfirmed:true};assert.equal((await consent(a,{...grant,context:cB.context})).status,403);assert.equal((await responseJson(await consent(a,grant))).grant.state,'visible');const publicView=await responseJson(await publicQueue(a));assert.deepEqual(Object.keys(publicView.data).sort(),['titles','validForMs']);assert.equal(publicView.data.titles.length,1);const publicHtml=await mf.dispatchFetch(a.origin+'/community/media-queue');assert.equal(publicHtml.status,200);assert.match(await publicHtml.text(),/Jóváhagyott médiakérések/);assert.equal((await publicQueue(b)).status,404);

 const playback=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-playback',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const ap=await responseJson(await playback(a)),bp=await responseJson(await playback(b));assert.equal(ap.requests.length,1);assert.equal(bp.requests.length,0);assert.equal(ap.grant,null);
 const prep={confirm:true,context:ap.context,action:'prepare',requestId:ar.requestId,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true};assert.equal((await playback(a,{...prep,context:bp.context})).status,403);
 assert.equal((await responseJson(await playback(a,prep))).grant.state,'prepared');assert.equal((await responseJson(await playback(a))).grant.canLoad,true);assert.equal((await responseJson(await playback(b))).grant,null);


 const obsToken=await createChatbotOverlayToken(),peerToken=await createChatbotOverlayToken();for(const [tenant,v] of [[a,obsToken],[b,peerToken]])await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,v.tokenHash,v.expiresAtMs).run();
 const obsAdmin=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-obs',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const ao=await responseJson(await obsAdmin(a)),bo=await responseJson(await obsAdmin(b));assert.equal(ao.privateVersion,1);assert.equal(bo.privateVersion,null);
 const publish={confirm:true,context:ao.context,action:'prepare',privateVersion:1,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true};assert.equal((await obsAdmin(a,{...publish,context:bo.context})).status,403);assert.equal((await responseJson(await obsAdmin(a,publish))).grant.visible,true);
 const obs=async(tenant,token,status=200)=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(tenant.site).run();return responseJson(await mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+token}}),status);};
 const projected=(await obs(a,obsToken.token)).mediaOBS;assert.equal(projected.state,'prepared');assert.equal(projected.version,1);assert.doesNotMatch(JSON.stringify(projected),/token|asset|viewer|session|object/);assert.equal((await obs(b,peerToken.token)).mediaOBS,null);await obs(b,obsToken.token,404);

 const transport=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-obs-transport',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const obsFile=(tenant,token,version=1,extra={})=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay-media?obsVersion=1&transportVersion='+version,{headers:{...(token?{Authorization:'Bearer '+token}:{}),...extra},redirect:'manual'});
 assert.equal((await obsFile(a,obsToken.token)).status,404);
 const ta=await responseJson(await transport(a)),tb=await responseJson(await transport(b));assert.equal(ta.eligibleVersion,1);assert.equal(tb.eligibleVersion,null);const start={confirm:true,context:ta.context,action:'start',obsVersion:1,expectedVersion:0,requestNonce:crypto.randomUUID(),volume:35};assert.equal((await transport(a,{...start,context:tb.context})).status,403);
 assert.equal((await responseJson(await transport(a,start))).transport.state,'playing');const desired=(await obs(a,obsToken.token)).mediaOBS;assert.equal(desired.state,'playing');assert.equal(desired.volume,35);assert.equal(desired.mediaKind,'audio');assert.equal(desired.streamReady,true);assert.equal(desired.action,'start');assert.equal(desired.reportReady,true);assert.equal(Object.keys(desired).length,10);
 const report=(tenant,token,body,origin=tenant.origin)=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay-media-report',{method:'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),Origin:origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify(body),redirect:'manual'});const playing={obsVersion:1,transportVersion:1,reportNonce:crypto.randomUUID(),state:'playing',positionMs:125};assert.equal((await responseJson(await transport(a))).report,null);assert.equal((await report(a,peerToken.token,playing)).status,404);assert.equal((await report(a,obsToken.token,playing,b.origin)).status,404);assert.equal((await report(a,obsToken.token,{...playing,title:'leak'})).status,404);assert.equal((await report(a,obsToken.token,playing)).status,204);assert.equal((await report(a,obsToken.token,playing)).status,404);const observed=(await responseJson(await transport(a))).report;assert.equal(observed.state,'playing');assert.equal(observed.positionMs,125);assert.equal((await responseJson(await transport(b))).report,null);assert.doesNotMatch(JSON.stringify(observed),/token|actor|asset|viewer/);
 const np=(tenant,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-now-playing',{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});const npPublic=tenant=>mf.dispatchFetch(tenant.origin+'/api/public/media-now-playing/v1',{redirect:'manual'});assert.equal((await npPublic(a)).status,404);const nA=await responseJson(await np(a)),nB=await responseJson(await np(b));assert.equal(nA.candidate.obsVersion,1);assert.equal(nB.candidate,null);const nConsent={confirm:true,context:nA.context,action:'publish',expectedVersion:0,obsVersion:1,privateVersion:1,requestNonce:crypto.randomUUID(),titleConfirmed:true};assert.equal((await np(a,{...nConsent,context:nB.context})).status,403);assert.equal((await responseJson(await np(a,nConsent))).grant.state,'visible');const npView=await responseJson(await npPublic(a));assert.deepEqual(Object.keys(npView.data).sort(),['status','title','validForMs']);assert.equal(npView.data.status,'browser_reported_playing');const npHtml=await mf.dispatchFetch(a.origin+'/community/now-playing');assert.equal(npHtml.status,200);assert.match(await npHtml.text(),/Friss OBS böngészőjelzés szerint/);assert.equal((await npPublic(b)).status,404);
 assert.equal((await obsFile(a,null)).status,404);assert.equal((await obsFile(a,peerToken.token)).status,404);assert.equal((await obsFile(b,obsToken.token)).status,404);assert.equal((await obsFile(a,obsToken.token,2)).status,404);assert.equal((await obsFile(a,obsToken.token,1,{Origin:b.origin})).status,404);assert.equal((await obsFile(a,obsToken.token,1,{Range:'bytes=0-9'})).status,404);const obsBytes=await obsFile(a,obsToken.token);assert.equal(obsBytes.status,200);assert.equal((await obsBytes.arrayBuffer()).byteLength,44);assert.equal(obsBytes.headers.get('ETag'),null);
 assert.equal((await responseJson(await transport(a,{confirm:true,context:ta.context,action:'pause',obsVersion:1,expectedVersion:1,requestNonce:crypto.randomUUID()}))).transport.state,'paused');assert.equal((await obs(a,obsToken.token)).mediaOBS.state,'paused');assert.equal((await responseJson(await transport(a))).report,null);assert.equal((await report(a,obsToken.token,{...playing,reportNonce:crypto.randomUUID()})).status,404);const paused={...playing,transportVersion:2,reportNonce:crypto.randomUUID(),state:'paused'};assert.equal((await report(a,obsToken.token,paused)).status,204);assert.equal((await responseJson(await transport(a))).report.state,'paused');assert.equal((await npPublic(a)).status,404);assert.equal((await obsFile(a,obsToken.token,2)).status,404);assert.equal((await obsFile(a,obsToken.token)).status,404);
 assert.equal((await responseJson(await transport(a,{confirm:true,context:ta.context,action:'skip',obsVersion:1,expectedVersion:2,requestNonce:crypto.randomUUID()}))).transport.state,'stopped');assert.equal((await obs(a,obsToken.token)).mediaOBS.state,'prepared');assert.equal((await responseJson(await transport(a))).report,null);assert.equal((await report(a,obsToken.token,{...paused,reportNonce:crypto.randomUUID()})).status,404);assert.equal((await responseJson(await np(a,{confirm:true,context:nA.context,action:'revoke',expectedVersion:1,requestNonce:crypto.randomUUID()}))).grant.state,'revoked');assert.equal((await npPublic(a)).status,404);assert.equal((await obsFile(a,obsToken.token,3)).status,404);
 const file=(tenant,range,method='GET',origin=tenant.origin)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/media-playback-file?version=1',{method,headers:{Cookie:'sanci9517_session='+tenant.token,Origin:origin,'Sec-Fetch-Site':'same-origin',...(range?{Range:range}:{})},redirect:'manual'});
 assert.equal((await file(b,'bytes=0-9')).status,404);assert.equal((await file(a,'bytes=0-9','GET',b.origin)).status,403);assert.equal((await file(a,'bytes=44-')).status,416);
 const head=await file(a,null,'HEAD');assert.equal(head.status,200);assert.equal(head.headers.get('Content-Length'),'44');const range=await file(a,'bytes=0-9');assert.equal(range.status,206,await range.clone().text());assert.equal(range.headers.get('Content-Range'),'bytes 0-9/44');assert.equal((await range.arrayBuffer()).byteLength,10);assert.equal(range.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
 const full=await file(a,null);assert.equal(full.status,200);assert.equal((await full.arrayBuffer()).byteLength,44);
 assert.equal((await responseJson(await playback(a,{confirm:true,context:ap.context,action:'revoke',requestId:ar.requestId,expectedVersion:1,requestNonce:crypto.randomUUID()}))).grant.state,'revoked');assert.equal((await file(a,'bytes=0-9')).status,404);assert.equal((await obs(a,obsToken.token)).mediaOBS,null);assert.equal((await obsFile(a,obsToken.token)).status,404);assert.equal(sends.length,2);
 assert.equal((await responseJson(await review(a,{confirm:true,context:aReview.context,action:'cancel',requestId:ar.requestId,reviewId:crypto.randomUUID(),expectedVersion:1}))).state,'cancelled');assert.equal(sends.length,2);assert.deepEqual((await responseJson(await priority(a))).queue,[]);assert.equal((await publicQueue(a)).status,404);
 await chat(a,'duplicate-request','!media intro','cancelled');await chat(a,'unknown-alias','!media unknown','cancelled','311');assert.equal(sends.length,2);
 for(const [eventId,extra] of [['shared',{source:'101'}],['owner',{user:'100'}],['bot',{user:'200'}],['url',{text:'!media https://example.test/track'}]])assert.equal((await signed(mf,a,{id:eventId,text:'!media intro',user:'311',...extra})).status,204);
 race={tenant:a,apply:async()=>{await db.prepare("UPDATE media SET rights_consent_status='revoked' WHERE site_id=? AND id=?").bind(a.site,id).run();}};
 await chat(a,'rights-race','!media intro','cancelled','311');assert.equal(sends.length,2);
 await bucket.put('sites/'+b.site+'/media/'+id,new Uint8Array(45),{httpMetadata:{contentType:'audio/wav'}});await chat(b,'object-drift','!media intro','cancelled','311');
 assert.equal((await rows(db,'SELECT * FROM community_media_requests')).length,2);assert.equal(sends.length,2);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_loyalty_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
});

test('BR12 TTS profile exact private Creator draft, no voice, provider, activation or points',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE},req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-(?:tts-draft\.js|quote-library\.css))$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,path='/api/admin/community/tts-draft';
 const request=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await request(a)).status,503);await execute(db,migration('0127_community_tts_profile_drafts'));const before=await rows(db,'SELECT * FROM community_tts_profile_drafts');for(const tenant of tenants){for(const endpoint of ['/admin/chatbot','/admin/community']){const shell=await mf.dispatchFetch(tenant.origin+endpoint,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});if(endpoint==='/admin/community'&&tenant===b){assert.equal(shell.status,403,'existing secondary community page stage fence');continue;}assert.equal(shell.status,200);const html=await shell.text();assert.match(html,/admin-community-tts-draft\.js\?v=4-local-voice/);assert.match(html,/admin-community-quote-library\.css\?v=7-point-drop-review/);}const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-tts-draft.js?v=4-local-voice',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/localInventory/);assert.equal((await mf.dispatchFetch(tenant.origin+'/api/admin/community/tts-admission',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'})).status,503);}
 const ar=await responseJson(await request(a)),br=await responseJson(await request(b));assert.deepEqual(Object.keys(ar).sort(),['code','context','defaults','draft']);assert.deepEqual(await rows(db,'SELECT * FROM community_tts_profile_drafts'),before);assert.equal(ar.draft,null);assert.deepEqual(ar.defaults.sources,[]);assert.notEqual(ar.context,br.context);
 const profile={...ar.defaults,sources:['command','chat'],locale:'hu-HU',voiceName:'Local Hungarian',blockedTerms:['tiltott szó']},act=(ctx,v,p=profile)=>({confirm:true,context:ctx,expectedVersion:v,requestNonce:crypto.randomUUID(),profile:p});
 assert.equal((await request(a,act(br.context,0))).status,403);assert.equal((await request(a,act(ar.context,0),{origin:b.origin})).status,403);assert.equal((await request(a,act(ar.context,0,{...profile,active:true}))).status,400);
 const aa=await responseJson(await request(a,act(ar.context,0))),bb=await responseJson(await request(b,act(br.context,0,{...profile,locale:'en-US',voiceName:'Saved OBS English'})));assert.equal(aa.draft.version,1);assert.equal(aa.draft.profile.locale,'hu-HU');assert.equal(bb.draft.profile.locale,'en-US');assert.equal(aa.draft.bindingCurrent,true);assert.deepEqual(Object.keys(aa.draft).sort(),['bindingCurrent','profile','updatedAtMs','version']);assert.equal(aa.draft.profile.voiceName,'Local Hungarian');assert.equal(bb.draft.profile.voiceName,'Saved OBS English');assert.doesNotMatch(JSON.stringify(aa),/connection_id|channel_id|actor_id|session_hash|tenant_access/);
 assert.equal((await request(a,act(ar.context,0))).status,409);assert.equal((await responseJson(await request(a,act(ar.context,1,{...profile,volume:20})))).draft.version,2);assert.equal((await responseJson(await request(b))).draft.version,1);
 await db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id=?").bind(a.site).run();assert.equal((await responseJson(await request(a))).draft.bindingCurrent,false);
 assert.ok([401,403].includes((await request(b,undefined,{token:a.token})).status));await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await request(b,act(br.context,1))).status));
 assert.equal((await rows(db,'SELECT * FROM community_tts_profile_drafts')).length,3);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});


test('BR12 TTS exact separately approved admission consent, two Creator sites and no speech',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async req=>{outbound.push([req.method,new URL(req.url).pathname]);return new Response('No provider access permitted',{status:500});},{CREATOR_TTS_DRAFT_READY:'enabled',CREATOR_TTS_ADMISSION_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const req=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/tts-'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 await execute(db,migration('0127_community_tts_profile_drafts'));assert.equal((await req(a,'admission')).status,503);await execute(db,migration('0128_community_tts_admission_grants'));
 const d=await responseJson(await req(a,'draft')),e=await responseJson(await req(b,'draft'));const persist=(ctx,version,profile)=>({confirm:true,context:ctx,expectedVersion:version,requestNonce:crypto.randomUUID(),profile});
 await responseJson(await req(a,'draft',persist(d.context,0,d.defaults)));await responseJson(await req(b,'draft',persist(e.context,0,{...e.defaults,sources:['command']})));
 const aa=await responseJson(await req(a,'admission')),bb=await responseJson(await req(b,'admission'));assert.equal(aa.eligibleDraftVersion,null);assert.equal(bb.eligibleDraftVersion,1);const admit=(ctx,expectedVersion,draftVersion)=>({confirm:true,context:ctx,action:'admit',expectedVersion,draftVersion,requestNonce:crypto.randomUUID(),reviewConfirmed:true});
 assert.equal((await req(a,'admission',admit(aa.context,0,1))).status,409);assert.equal((await req(b,'admission',admit(aa.context,0,1))).status,403);assert.equal((await req(b,'admission',{...admit(bb.context,0,1),reviewConfirmed:false})).status,400);
 const b1=await responseJson(await req(b,'admission',admit(bb.context,0,1)));assert.equal(b1.grant.active,true);assert.equal((await req(b,'admission',admit(bb.context,0,1))).status,409);assert.equal((await responseJson(await req(a,'admission'))).grant,null);
 await responseJson(await req(a,'draft',persist(d.context,1,{...d.defaults,sources:['chat']})));const blockedSource=await responseJson(await req(a,'admission'));assert.equal(blockedSource.eligibleDraftVersion,null);assert.equal(blockedSource.admissionBlock,'source_unavailable');assert.equal((await req(a,'admission',admit(aa.context,0,2))).status,409);
 await responseJson(await req(a,'draft',persist(d.context,2,{...d.defaults,sources:['command']})));assert.equal((await responseJson(await req(a,'admission',admit(aa.context,0,3)))).grant.active,true);
 await responseJson(await req(a,'draft',persist(d.context,3,{...d.defaults,sources:['command'],minLevel:1})));const blockedLevel=await responseJson(await req(a,'admission'));assert.equal(blockedLevel.admissionBlock,'level_unavailable');assert.equal(blockedLevel.grant.active,false);assert.equal((await req(a,'admission',admit(aa.context,1,4))).status,409);assert.equal((await responseJson(await req(b,'admission'))).grant.active,true);
 assert.equal((await responseJson(await req(b,'admission',{confirm:true,context:bb.context,action:'revoke',expectedVersion:1,requestNonce:crypto.randomUUID()}))).grant.state,'revoked');assert.equal((await responseJson(await req(b,'admission'))).grant.active,false);
 assert.equal((await rows(db,'SELECT * FROM community_tts_admission_grants')).length,3);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR12 signed explicit TTS command queues private reviewed candidate only, two creators, no chat or points',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];const mf=worker(fixtureProvider(sends,unexpected),{CREATOR_TTS_DRAFT_READY:'enabled',CREATOR_TTS_ADMISSION_READY:'enabled',CREATOR_TTS_COMMAND_CANDIDATE_READY:'enabled',CREATOR_TTS_REVIEW_READY:'enabled',CREATOR_TTS_SPEECH_GRANT_READY:'enabled',CREATOR_TTS_SPEECH_CLAIM_READY:'enabled',CREATOR_TTS_SPEECH_TRANSPORT_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 for(const name of ['0127_community_tts_profile_drafts','0128_community_tts_admission_grants','0129_community_tts_candidates','0130_community_tts_candidate_reviews','0131_community_tts_speech_grants','0132_community_tts_speech_claims','0133_community_tts_speech_transport'])await execute(db,migration(name));await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 for(const tenant of tenants){const command={id:'greeting',trigger:'hello',template:'Hello',enabled:true,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false}};const c=compileDraft({...emptyDraft,commands:[command]},{siteId:tenant.site,channelId:tenant.channel,botUserId:'200'},1);assert.equal(c.ok,true,JSON.stringify(c));await db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").bind(JSON.stringify(c.draft),tenant.site).run();assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}))).active,true);}
 const req=(tenant,kind,body)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/tts-'+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,...(body===undefined?{}:{Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const contexts=new Map();for(const tenant of tenants){const d=await responseJson(await req(tenant,'draft'));const profile={...d.defaults,sources:['command'],roles:['subscriber'],globalCooldownSeconds:5,userCooldownSeconds:10,blockedTerms:['tiltott'],voiceName:tenant.site===a.site?'local test voice':''};await responseJson(await req(tenant,'draft',{confirm:true,context:d.context,expectedVersion:0,requestNonce:crypto.randomUUID(),profile}));const g=await responseJson(await req(tenant,'admission'));await responseJson(await req(tenant,'admission',{confirm:true,context:g.context,action:'admit',expectedVersion:0,draftVersion:1,requestNonce:crypto.randomUUID(),reviewConfirmed:true}));contexts.set(tenant.site,{context:d.context,profile});}
 assert.equal((await signed(mf,a,{id:'normal-chat',text:'Szia',user:'310'})).status,204);assert.equal((await signed(mf,a,{id:'blocked-tts',text:'!tts tiltott szó',user:'310'})).status,204);assert.equal((await signed(mf,a,{id:'unauth-role',text:'!tts Szia',user:'310',badges:[]})).status,204);assert.equal((await signed(mf,a,{id:'shared-tts',text:'!tts Szia',user:'310',source:'101'})).status,204);
 assert.equal((await rows(db,'SELECT * FROM community_tts_candidates')).length,0);
 for(const tenant of tenants)assert.equal((await signed(mf,tenant,{id:'tts-same',text:'!tts Szia, jó játékot!',user:'310'})).status,204);
 for(const tenant of tenants){const r=await responseJson(await req(tenant,'candidates'));assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].text,'Szia, jó játékot!');assert.equal(r.candidates[0].viewerId,'310');assert.doesNotMatch(JSON.stringify(r),/delivery_hash|actor_id|session_hash|channel_id/);}
 assert.equal((await signed(mf,a,{id:'tts-same',text:'!tts Szia, jó játékot!',user:'310'})).status,204);assert.equal((await signed(mf,a,{id:'tts-cooldown',text:'!tts Más kérés',user:'311'})).status,204);assert.equal((await rows(db,'SELECT * FROM community_tts_candidates')).length,2);
 const ra=await responseJson(await req(a,'review')),rb=await responseJson(await req(b,'review'));assert.equal(ra.candidates[0].state,'pending');assert.equal(rb.candidates[0].state,'pending');const ca=ra.candidates[0],cb=rb.candidates[0];const approve={confirm:true,context:ra.context,action:'approve',candidateId:ca.candidateId,expectedVersion:0,requestNonce:crypto.randomUUID(),textDigest:ca.textDigest};assert.equal((await req(a,'review',{...approve,context:rb.context})).status,403);assert.equal((await req(a,'review',{...approve,textDigest:'b'.repeat(64)})).status,409);assert.equal((await responseJson(await req(a,'review',approve))).state,'approved');const ttsToken=await createChatbotOverlayToken();await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(a.site,ttsToken.tokenHash,ttsToken.expiresAtMs).run();const sa=await responseJson(await req(a,'speech-grant')),sb=await responseJson(await req(b,'speech-grant'));assert.equal(sa.tokenReady,true);assert.equal(sb.tokenReady,false);assert.equal(sa.receiptState,'not_applicable');assert.equal(sb.receiptState,'not_applicable');assert.equal(sa.eligible.length,1);const sp={confirm:true,context:sa.context,action:'prepare',expectedVersion:0,candidateId:ca.candidateId,textDigest:ca.textDigest,requestNonce:crypto.randomUUID(),speechConfirmed:true};assert.equal((await req(a,'speech-grant',{...sp,context:sb.context})).status,403);const sg=(await responseJson(await req(a,'speech-grant',sp))).grant;assert.equal(sg.state,'prepared');assert.equal(sg.active,true);assert.doesNotMatch(JSON.stringify(sg),/token_hash|actor_id|session_hash|text_digest/);const beforeReceipt=await responseJson(await req(a,'speech-grant'));assert.equal(beforeReceipt.eligible.length,0);assert.equal(beforeReceipt.receiptState,'awaiting_claim');assert.equal((await responseJson(await req(b,'speech-grant'))).receiptState,'not_applicable');
 const ttsObs=async()=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(a.site).run();return responseJson(await mf.dispatchFetch(a.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+ttsToken.token}}));};const projection=(await ttsObs()).ttsSpeech;assert.deepEqual(Object.keys(projection).sort(),['claimed','desiredState','grantId','grantVersion','transportVersion','validForMs','voiceLocale','voiceMatch']);assert.equal(projection.desiredState,'playing');assert.equal(projection.transportVersion,0);assert.equal(projection.claimed,false);assert.equal(projection.grantId,sg.grantId);assert.equal(projection.voiceLocale,'hu-HU');assert.equal(projection.voiceMatch,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['tts-voice-v1',sg.grantId,'hu-HU','local test voice'])))),b=>b.toString(16).padStart(2,'0')).join(''));assert.equal(Object.hasOwn(projection,'voiceName'),false);assert.equal(Object.hasOwn(projection,'text'),false);
 const preTransport=await responseJson(await req(a,'speech-transport'));assert.equal(preTransport.transport,null);const claim=(tenant,token,body,origin=tenant.origin)=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay-tts-claim',{method:'POST',headers:{Authorization:'Bearer '+token,Origin:origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify(body),redirect:'manual'});const caClaim={grantVersion:sg.version,grantId:sg.grantId,claimNonce:crypto.randomUUID()};assert.equal((await claim(b,ttsToken.token,caClaim)).status,404);assert.equal((await claim(a,ttsToken.token,caClaim,b.origin)).status,404);assert.equal((await claim(a,ttsToken.token,{...caClaim,grantId:crypto.randomUUID()})).status,404);
 await db.prepare("DROP TRIGGER community_tts_transport_guard").run();assert.equal((await ttsObs()).ttsSpeech,null);assert.equal((await responseJson(await req(a,'speech-grant'))).receiptState,'unavailable');assert.equal((await req(a,'speech-transport')).status,503);assert.equal((await claim(a,ttsToken.token,caClaim)).status,404);assert.equal((await rows(db,'SELECT * FROM community_tts_speech_claims')).length,0);await execute(db,migration('0133_community_tts_speech_transport'));
 const spoken=await responseJson(await claim(a,ttsToken.token,caClaim));assert.equal(spoken.text,ca.text);assert.deepEqual(Object.keys(spoken).sort(),['grantId','grantVersion','locale','ok','pitch','rate','text','validForMs','voiceName','volume']);assert.equal((await claim(a,ttsToken.token,{...caClaim,claimNonce:crypto.randomUUID()})).status,404);assert.equal((await ttsObs()).ttsSpeech.claimed,true);assert.equal((await responseJson(await req(a,'speech-grant'))).receiptState,'claimed');
 const tr=await responseJson(await req(a,'speech-transport')),peerTr=await responseJson(await req(b,'speech-transport'));assert.equal(peerTr.transport,null);assert.equal(tr.transport.transportVersion,0);assert.equal(tr.transport.grantId,sg.grantId);const pause={confirm:true,context:tr.context,action:'pause',grantId:sg.grantId,grantVersion:sg.version,expectedVersion:0,requestNonce:crypto.randomUUID()};
 assert.equal((await req(a,'speech-transport',{...pause,context:peerTr.context})).status,403);assert.equal((await req(b,'speech-transport',{...pause,context:peerTr.context})).status,409);
 assert.equal((await responseJson(await req(a,'speech-transport',pause))).transport.desiredState,'paused');assert.equal((await req(a,'speech-transport',{...pause,requestNonce:crypto.randomUUID()})).status,409);assert.equal((await ttsObs()).ttsSpeech.desiredState,'paused');
 assert.equal((await responseJson(await req(a,'speech-transport',{...pause,action:'resume',expectedVersion:1,requestNonce:crypto.randomUUID()}))).transport.desiredState,'playing');assert.equal((await ttsObs()).ttsSpeech.transportVersion,2);assert.equal((await claim(a,ttsToken.token,{...caClaim,claimNonce:crypto.randomUUID()})).status,404);assert.equal((await req(a,'review',{...approve,requestNonce:crypto.randomUUID()})).status,409);assert.equal((await responseJson(await req(b,'review',{confirm:true,context:rb.context,action:'reject',candidateId:cb.candidateId,expectedVersion:0,requestNonce:crypto.randomUUID()}))).state,'rejected');assert.equal((await responseJson(await req(a,'review',{confirm:true,context:ra.context,action:'revoke',candidateId:ca.candidateId,expectedVersion:1,requestNonce:crypto.randomUUID()}))).state,'revoked');const withdrawnReceipt=await responseJson(await req(a,'speech-grant'));assert.equal(withdrawnReceipt.grant.active,false);assert.equal(withdrawnReceipt.receiptState,'not_applicable');assert.equal((await ttsObs()).ttsSpeech,null);assert.equal((await responseJson(await req(a,'speech-grant',{confirm:true,context:sa.context,action:'revoke',expectedVersion:1,grantId:sg.grantId,requestNonce:crypto.randomUUID()}))).grant.state,'revoked');assert.equal((await req(a,'speech-grant',{...sp,expectedVersion:2,requestNonce:crypto.randomUUID()})).status,409);assert.equal((await responseJson(await req(a,'review',{confirm:true,context:ra.context,action:'purgeExpired',requestNonce:crypto.randomUUID()}))).purged,0);assert.equal((await rows(db,'SELECT * FROM community_tts_candidate_reviews')).length,3);
 const x=contexts.get(a.site);await responseJson(await req(a,'draft',{confirm:true,context:x.context,expectedVersion:1,requestNonce:crypto.randomUUID(),profile:{...x.profile,minLevel:1}}));assert.deepEqual((await responseJson(await req(a,'candidates'))).candidates,[]);assert.equal((await responseJson(await req(b,'candidates'))).candidates.length,1);
 assert.deepEqual(sends,[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(unexpected,[]);
});

test('BR13 private manual subathon clock bundled Worker: two creators, cap, revision and no provider side effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],mf=worker(async req=>{outbound.push(new URL(req.url).pathname);return new Response('No provider access permitted',{status:500});},{CREATOR_SUBATHON_CLOCK_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,path='/api/admin/community/subathon-clock';
 const request=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await request(a)).status,503);await execute(db,migration('0134_community_subathon_clock'));
 const ar=await responseJson(await request(a)),br=await responseJson(await request(b));assert.equal(ar.clock,null);assert.equal(br.clock,null);assert.notEqual(ar.context,br.context);
 const rid=crypto.randomUUID(),create=(context,initialSeconds)=>({confirm:true,context,requestId:rid,action:'start',expectedVersion:0,initialSeconds,capSeconds:180});
 assert.equal((await request(a,create(br.context,120))).status,403);assert.equal((await request(a,create(ar.context,120),{origin:b.origin})).status,403);
 const a1=await responseJson(await request(a,create(ar.context,120))),b1=await responseJson(await request(b,create(br.context,60)));
 assert.equal(a1.clock.allocatedMs,120000);assert.equal(b1.clock.allocatedMs,60000);
 assert.doesNotMatch(JSON.stringify(a1),/connection-a|tenant_access|actor_id|generation|requestId/);
 const op=(context,action,expectedVersion,extra={})=>({confirm:true,context,requestId:crypto.randomUUID(),action,expectedVersion,...extra});
 const pause=await responseJson(await request(a,op(ar.context,'pause',1)));assert.equal(pause.clock.state,'paused');
 const plus=await responseJson(await request(a,op(ar.context,'adjust',2,{deltaSeconds:3600})));assert.equal(plus.clock.allocatedMs,180000);
 await responseJson(await request(a,op(ar.context,'adjust',3,{deltaSeconds:1})),409);
 await responseJson(await request(a,op(ar.context,'resume',1)),409);
 assert.equal((await responseJson(await request(b))).clock.version,1);assert.equal((await responseJson(await request(a))).clock.remainingMs,plus.clock.remainingMs);
 const history=(tenant)=>mf.dispatchFetch(tenant.origin+path+'-history',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});
 const ah=await responseJson(await history(a)),bh=await responseJson(await history(b));assert.equal(ah.context,ar.context);assert.equal(bh.context,br.context);assert.deepEqual(ah.history.map(x=>[x.version,x.action]),[[3,'adjust'],[2,'pause'],[1,'start']]);assert.equal(bh.history.length,1);assert.doesNotMatch(JSON.stringify(ah),/connection-a|tenant_access|actor_id|generation|requestId/);
 assert.equal((await mf.dispatchFetch(a.origin+path+'-history',{method:'POST',headers:{Cookie:'sanci9517_session='+a.token},body:'{}',redirect:'manual'})).status,405);

 assert.equal((await mf.dispatchFetch(a.origin+'/api/public/community/subathon-clock',{redirect:'manual'})).status,404);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.ok([401,403].includes((await request(b,op(br.context,'end',1))).status));
 assert.equal((await rows(db,'SELECT * FROM community_subathon_clock_events')).length,4);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});
test('BR13 subathon OBS actual bundled Worker: separate exact-run grant, existing overlay token, no effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],mf=worker(async req=>{outbound.push(new URL(req.url).pathname);return new Response('No provider access permitted',{status:500});},{CREATOR_SUBATHON_CLOCK_READY:'enabled',CREATOR_SUBATHON_OBS_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,p='/api/admin/community/subathon-';
 const req=(tenant,kind,body,options={})=>mf.dispatchFetch(tenant.origin+p+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 await execute(db,migration('0134_community_subathon_clock'));assert.equal((await req(a,'obs')).status,503);
 await execute(db,migration('0135_community_subathon_obs_grants'));await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const tokens=new Map(),clocks=new Map();
 for(const tenant of tenants){const tk=await createChatbotOverlayToken();tokens.set(tenant.site,tk.token);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,tk.tokenHash,tk.expiresAtMs).run();
 const c=await responseJson(await req(tenant,'clock'));clocks.set(tenant.site,c.context);await responseJson(await req(tenant,'clock',{confirm:true,context:c.context,requestId:crypto.randomUUID(),action:'start',expectedVersion:0,initialSeconds:tenant===a?120:60,capSeconds:180}));}
 const obs=async(tenant,token=tokens.get(tenant.site),status=200)=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(tenant.site).run();return responseJson(await mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+token}}),status);};
 assert.equal((await obs(a)).subathon,null);assert.equal((await obs(b)).subathon,null);
 const sa=await responseJson(await req(a,'obs')),sb=await responseJson(await req(b,'obs'));assert.equal(sa.tokenReady,true);assert.equal(sa.grant,null);assert.equal(sa.clockVersion,1);assert.notEqual(sa.context,sb.context);
 const prep=(context,expectedVersion=0,expectedClockVersion=1)=>({confirm:true,context,action:'prepare',expectedVersion,expectedClockVersion,confirmed:true,requestId:crypto.randomUUID()});
 assert.equal((await req(a,'obs',prep(sb.context))).status,409);assert.equal((await req(a,'obs',prep(sa.context),{origin:b.origin})).status,403);
 assert.equal((await req(a,'obs',prep(sa.context,0,2))).status,409);
 const aa=await responseJson(await req(a,'obs',prep(sa.context))),bb=await responseJson(await req(b,'obs',prep(sb.context)));
 assert.equal(aa.grant.visible,true);assert.equal(bb.grant.visible,true);
 const pa=(await obs(a)).subathon,pb=(await obs(b)).subathon;assert.equal(pa.state,'running');assert.ok(pa.remainingMs>pb.remainingMs+50000);assert.deepEqual(Object.keys(pa).sort(),['clockVersion','expiresInMs','remainingMs','state','version']);await obs(b,tokens.get(a.site),404);
 const op=(tenant,action,version,extra={})=>({confirm:true,context:clocks.get(tenant.site),action,expectedVersion:version,requestId:crypto.randomUUID(),...extra});
 await responseJson(await req(a,'clock',op(a,'pause',1)));assert.equal((await obs(a)).subathon.state,'paused');
 const fresh=await responseJson(await req(a,'obs'));await responseJson(await req(a,'obs',{confirm:true,context:fresh.context,action:'revoke',expectedVersion:1,requestId:crypto.randomUUID()}));assert.equal((await obs(a)).subathon,null);assert.notEqual((await obs(b)).subathon,null);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await obs(b)).subathon,null);assert.ok([401,403].includes((await req(b,'obs')).status));
 assert.equal((await rows(db,'SELECT * FROM community_subathon_clock_events')).length,3);assert.equal((await rows(db,'SELECT * FROM community_subathon_obs_grants')).length,3);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('BR13 subathon signed provider event actual bundled Worker: two explicit grants, one clock effect per delivery and follow, no chat or points',{skip:!bundle,timeout:60000},async t=>{
 const secret='isolated_subathon_signed_event_root_1234567890',pg='00000000-0000-4000-8000-000000000001',outbound=[];
 const cb=tenant=>tenant.origin+'/api/integrations/twitch/chatbot/events/webhook?generation='+pg;
 const sub=tenant=>({id:'follow-'+tenant.suffix,status:'enabled',type:'channel.follow',version:'2',condition:{broadcaster_user_id:tenant.channel,moderator_user_id:tenant.channel},transport:{method:'webhook',callback:cb(tenant)}});
 const mf=worker(async req=>{const u=new URL(req.url);outbound.push([req.method,u.pathname]);if(u.pathname==='/oauth2/token')return Response.json({access_token:'fixture-app',expires_in:3600,token_type:'bearer'});assert.equal(req.method,'GET');assert.equal(u.pathname,'/helix/eventsub/subscriptions');const tenant=tenants.find(t=>'follow-'+t.suffix===u.searchParams.get('subscription_id'));assert(tenant);return Response.json({data:[sub(tenant)],pagination:{}});},{CREATOR_SUBATHON_CLOCK_READY:'enabled',CREATOR_SUBATHON_EVENT_READY:'enabled',TWITCH_CHATBOT_EVENTSUB_SECRET:secret});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,p='/api/admin/community/subathon-';
 const req=(tenant,kind,body,options={})=>mf.dispatchFetch(tenant.origin+p+kind,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 for(const name of ['0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates','0134_community_subathon_clock','0136_community_subathon_event_grants'])await execute(db,migration(name));
 assert.equal((await req(a,'event?type=channel.follow')).status,503);
 await execute(db,migration('0137_community_subathon_event_receipts'));
 for(const tenant of tenants){
  await db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").bind('["channel:bot","moderator:read:followers"]',tenant.site).run();
  const c=await responseJson(await req(tenant,'clock'));await responseJson(await req(tenant,'clock',{confirm:true,context:c.context,requestId:crypto.randomUUID(),action:'start',expectedVersion:0,initialSeconds:60,capSeconds:180}));
  const n=Date.now()-1;await db.prepare("INSERT INTO chatbot_provider_event_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,'channel.follow',?,?,?,?,?,'enabled',?,?)").bind(tenant.site,'follow-'+tenant.suffix,'connection-'+tenant.suffix,tenant.channel,cb(tenant),pg,n,n).run();
 }
 const kind='event?type=channel.follow',ra=await responseJson(await req(a,kind)),rb=await responseJson(await req(b,kind));assert.equal(ra.providerAvailable,true);assert.equal(rb.providerAvailable,true);assert.deepEqual(outbound,[]);
 const prep=(context,rateSeconds)=>({confirm:true,context,action:'prepare',type:'channel.follow',expectedVersion:0,expectedClockVersion:1,rateSeconds,confirmed:true,requestId:crypto.randomUUID()});
 assert.equal((await req(a,kind,prep(rb.context,10))).status,409);
 assert.equal((await req(a,kind,prep(ra.context,10),{origin:b.origin})).status,403);
 assert.equal((await req(a,kind,{...prep(ra.context,10),type:'channel.cheer'})).status,400);
 const aResp=await req(a,kind,prep(ra.context,10));assert.equal(aResp.status,200,JSON.stringify(outbound));await responseJson(aResp);const bResp=await req(b,kind,prep(rb.context,20));assert.equal(bResp.status,200,JSON.stringify(outbound));await responseJson(bResp);
 const {deriveChatbotProviderEventSecret}=await import('../src/core/chatbot-provider-events.ts');
 async function send(tenant,delivery,viewer,origin=tenant.origin,kind='notification'){
  const time=new Date().toISOString(),raw=JSON.stringify(kind==='revocation'?{subscription:{...sub(tenant),status:'authorization_revoked'}}:{subscription:sub(tenant),event:{broadcaster_user_id:tenant.channel,user_id:viewer,user_name:'fixture viewer',followed_at:time}});
  const signedSecret=await deriveChatbotProviderEventSecret({TWITCH_CHATBOT_EVENTSUB_SECRET:secret},tenant.site,'channel.follow',pg);
  const sig=createHmac('sha256',signedSecret).update(delivery+time+raw).digest('hex');
  return mf.dispatchFetch(origin+new URL(cb(tenant)).pathname+'?generation='+pg,{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':time,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':kind,'Twitch-Eventsub-Subscription-Type':'channel.follow','Twitch-Eventsub-Subscription-Version':'2','Content-Type':'application/json'},body:raw,redirect:'manual'});
 }
 assert.equal((await send(a,'same-delivery','900')).status,204);assert.equal((await send(b,'same-delivery','900')).status,204);
 assert.equal((await responseJson(await req(a,'clock'))).clock.allocatedMs,70000);assert.equal((await responseJson(await req(b,'clock'))).clock.allocatedMs,80000);
 const ah=await responseJson(await req(a,'event-history?type=channel.follow')),bh=await responseJson(await req(b,'event-history?type=channel.follow'));
 assert.equal(ah.history.length,1);assert.equal(ah.history[0].appliedSeconds,10);assert.equal(bh.history.length,1);assert.equal(bh.history[0].appliedSeconds,20);assert.notEqual(ah.context,bh.context);
 assert.deepEqual(Object.keys(ah.history[0]).sort(),['appliedSeconds','occurredAtMs','receivedAtMs','units']);assert.doesNotMatch(JSON.stringify(ah),/follow-a|provider_message_id|fingerprint|actor_id|viewer_key|session_hash/);
 assert.equal((await req(a,'event-history?type=channel.follow&site=site-other')).status,404);
 assert.equal((await req(a,'event-history?type=channel.follow',{})).status,405);

 await send(a,'same-delivery','900');await send(a,'different-delivery','900');assert.equal((await rows(db,'SELECT * FROM community_subathon_event_receipts')).length,2);
 assert.equal((await send(a,'cross-tenant','901',b.origin)).status,403);
 await send(a,'revoke','901',a.origin,'revocation');await send(a,'after-revoke','901');assert.equal((await rows(db,'SELECT * FROM community_subathon_event_receipts')).length,2);assert.equal((await responseJson(await req(a,'event-history?type=channel.follow'))).history.length,1);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert(outbound.every(([m,p])=>m==='GET'&&p==='/helix/eventsub/subscriptions'||m==='POST'&&p==='/oauth2/token'));
});

test('BR13 managed source actual bundled Worker: exact two Creator create/challenge, shadow, event rule, deletion and no legacy or chat effects',{skip:!bundle,timeout:90000},async t=>{
 const secret='isolated_managed_provider_source_root_fixture_1234567890',outbound=[],sources=new Map(),posts=[],deletes=[];
 const scopes=['channel:bot','moderator:read:followers','channel:read:subscriptions','bits:read'];
 const mf=worker(async req=>{
  const u=new URL(req.url),auth=req.headers.get('Authorization');outbound.push([req.method,u.pathname]);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&req.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);assert(tenant);
   return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes,expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&req.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/eventsub/subscriptions');assert.equal(auth,'Bearer app_access');
  if(req.method==='POST'){
   const body=await req.json(),tenant=tenants.find(t=>t.channel===body.condition.broadcaster_user_id);assert(tenant);
   assert.equal(body.type,'channel.follow');assert.equal(body.version,'2');assert.deepEqual(body.condition,{broadcaster_user_id:tenant.channel,moderator_user_id:tenant.channel});
   assert.equal(new URL(body.transport.callback).origin,tenant.origin);assert.equal(new URL(body.transport.callback).pathname,'/api/integrations/twitch/chatbot/managed-events/webhook');assert.match(body.transport.secret,/^[a-f0-9]{64}$/);
   const row={id:'managed-source-'+tenant.suffix,status:'webhook_callback_verification_pending',type:body.type,version:body.version,condition:body.condition,transport:{method:'webhook',callback:body.transport.callback}};
   posts.push(tenant.site);sources.set(row.id,{row,secret:body.transport.secret,tenant});return Response.json({data:[row]},{status:202});
  }
  if(req.method==='GET'){
   const item=sources.get(u.searchParams.get('subscription_id'));return Response.json({data:item?[item.row]:[],pagination:{}});
  }
  if(req.method==='DELETE'){const id=u.searchParams.get('id');deletes.push(id);assert(sources.has(id));sources.delete(id);return new Response(null,{status:204});}
  throw Error('unexpected fixture operation');
 },{TWITCH_MANAGED_PROVIDER_SOURCE_READY:'enabled',CREATOR_SUBATHON_CLOCK_READY:'enabled',CREATOR_SUBATHON_EVENT_READY:'enabled',TWITCH_CHATBOT_EVENTSUB_SECRET:secret});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db,candidates,false,scopes);const [a,b]=tenants;
 for(const n of ['0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates','0134_community_subathon_clock','0136_community_subathon_event_grants','0137_community_subathon_event_receipts'])await execute(db,migration(n));
 const kind='/api/admin/chatbot/managed-provider-source?type=channel.follow',clock='/api/admin/community/subathon-clock',rule='/api/admin/community/subathon-event?type=channel.follow';
 const req=(tenant,path,body,options={})=>mf.dispatchFetch(tenant.origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 assert.equal((await req(a,kind)).status,503);await execute(db,migration('0138_twitch_managed_provider_source_attempts'));
 const ra=await responseJson(await req(a,kind)),rb=await responseJson(await req(b,kind));assert(ra.available&&rb.available);assert.notEqual(ra.context,rb.context);assert.deepEqual(outbound,[]);
 const action=(context,action='create')=>({confirm:true,context,type:'channel.follow',action});
 assert.equal((await req(a,kind,action(rb.context))).status,503);assert.equal((await req(a,kind,action(ra.context),{origin:b.origin})).status,403);assert.equal((await req(a,kind,{...action(ra.context),confirm:false})).status,400);
 assert.deepEqual(await responseJson(await req(a,kind,action(ra.context))),{code:'accepted',state:'submitted'});assert.deepEqual(await responseJson(await req(b,kind,action(rb.context))),{code:'accepted',state:'submitted'});
 assert.deepEqual(posts,[a.site,b.site]);assert.equal((await rows(db,'SELECT * FROM chatbot_provider_event_subscriptions')).length,0);assert.equal((await rows(db,'SELECT * FROM chatbot_provider_aggregate_subscriptions')).length,0);
 const signedSource=async(tenant,kindName='notification',delivery='source-collision',viewer='900',wrong=false,targetOrigin=tenant.origin)=>{
  const item=sources.get('managed-source-'+tenant.suffix);assert(item);const at=Date.now(),stamp=new Date(at).toISOString();
  const subscription={...item.row,status:kindName==='webhook_callback_verification'?'webhook_callback_verification_pending':kindName==='revocation'?'authorization_revoked':'enabled'};
  const body=kindName==='webhook_callback_verification'?{subscription,challenge:'challenge-'+tenant.suffix}:kindName==='revocation'?{subscription}:{subscription,event:{broadcaster_user_id:tenant.channel,user_id:viewer,user_name:'fixture viewer',followed_at:stamp}};
  const raw=JSON.stringify(body),sig=createHmac('sha256',wrong?'invalid-secret':item.secret).update(delivery+stamp+raw).digest('hex');
  return mf.dispatchFetch(item.row.transport.callback.replace(tenant.origin,targetOrigin),{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':stamp,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':kindName,'Twitch-Eventsub-Subscription-Type':'channel.follow','Twitch-Eventsub-Subscription-Version':'2','Content-Type':'application/json'},body:raw,redirect:'manual'});
 };
 assert.equal((await signedSource(a,'webhook_callback_verification','wrong-challenge','900',true)).status,403);
 for(const tenant of tenants){const response=await signedSource(tenant,'webhook_callback_verification','challenge-'+tenant.suffix);assert.equal(response.status,200);assert.equal(await response.text(),'challenge-'+tenant.suffix);sources.get('managed-source-'+tenant.suffix).row.status='enabled';}
 assert.equal((await rows(db,'SELECT * FROM chatbot_provider_event_subscriptions')).length,2);
 for(const [tenant,rate] of [[a,10],[b,20]]){
  const source=await responseJson(await req(tenant,kind));assert(source.active);assert.equal(source.state,'matched');assert(!source.available);
  const c=await responseJson(await req(tenant,clock));await responseJson(await req(tenant,clock,{confirm:true,context:c.context,requestId:crypto.randomUUID(),action:'start',expectedVersion:0,initialSeconds:60,capSeconds:180}));
  const g=await responseJson(await req(tenant,rule));assert(g.providerAvailable);
  await responseJson(await req(tenant,rule,{confirm:true,context:g.context,action:'prepare',type:'channel.follow',expectedVersion:0,expectedClockVersion:1,rateSeconds:rate,confirmed:true,requestId:crypto.randomUUID()}));
 }
 assert.equal((await signedSource(a)).status,204);assert.equal((await signedSource(b)).status,204);
 assert.equal((await responseJson(await req(a,clock))).clock.allocatedMs,70000);assert.equal((await responseJson(await req(b,clock))).clock.allocatedMs,80000);
 await signedSource(a,'notification','different-delivery','900');assert.equal((await rows(db,'SELECT * FROM community_subathon_event_receipts')).length,2);
 assert.equal((await signedSource(a,'notification','cross-origin-source','901',false,b.origin)).status,403);
 await db.prepare('DROP TRIGGER twitch_managed_provider_source_publish').run();
 assert.equal((await signedSource(a,'notification','schema-drift-source','901')).status,403);
 assert.equal((await responseJson(await req(a,rule))).providerAvailable,false);
 assert.equal((await responseJson(await req(a,clock))).clock.allocatedMs,70000);
 await execute(db,migration('0138_twitch_managed_provider_source_attempts'));
 assert.equal((await responseJson(await req(a,rule))).providerAvailable,true);

 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 assert.equal((await signedSource(b,'notification','unauth-role','901')).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 const freshB=await responseJson(await req(b,kind));assert(freshB.canDelete);assert.deepEqual(await responseJson(await req(b,kind,action(freshB.context,'delete'))),{code:'accepted',state:'deleted'});assert.deepEqual(deletes,['managed-source-b']);
 assert.equal((await rows(db,'SELECT * FROM chatbot_provider_event_subscriptions')).length,1);assert.equal((await responseJson(await req(a,kind))).active,true);
 assert.equal((await signedSource(a,'revocation','source-revocation-a')).status,204);
 assert.equal((await signedSource(a,'notification','after-revocation','901')).status,403);assert.equal((await responseJson(await req(a,rule))).providerAvailable,false);
 assert.equal((await rows(db,'SELECT * FROM community_subathon_event_receipts')).length,2);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR14 official chat dock actual bundled Worker: two Creator local identity, exact host/role, no Twitch calls or persistence',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,api='/api/admin/chatbot/chat-dock',page='/admin/chat-dock';
 const req=(tenant,path=api,token=tenant.token,method='GET',fetchSite='same-origin')=>mf.dispatchFetch(tenant.origin+path,{method,headers:{...(token?{Cookie:'sanci9517_session='+token}:{}),'Sec-Fetch-Site':fetchSite},redirect:'manual'});
 const before=await rows(db,'SELECT * FROM site_twitch_connections ORDER BY site_id');
 const ra=await req(a),rb=await req(b);assert.equal(ra.status,200);assert.equal(rb.status,200);
 assert.equal(ra.headers.get('Cache-Control'),'private, no-store');assert.equal(ra.headers.get('X-Frame-Options'),'DENY');
 const va=await ra.json(),vb=await rb.json();assert.deepEqual(Object.keys(va).sort(),['context','login','platform','state']);
 assert.equal(va.login,'creatora');assert.equal(vb.login,'creatorb');assert.equal(va.platform,'twitch');assert.notEqual(va.context,vb.context);
 assert.equal((await responseJson(await req(a))).context,va.context);
 for(const tenant of tenants){const html=await req(tenant,page);assert.equal(html.status,200);assert.match(html.headers.get('Content-Security-Policy'),/frame-src https:\/\/www.twitch.tv; frame-ancestors 'none'/u);const body=await html.text();assert.match(body,/Chat-dokk/);assert.doesNotMatch(body,/creatora|creatorb|<iframe|https:\/\/www.twitch.tv/);}
 for(const path of [api,page]){
  assert.equal((await req(a,path,null)).status,401);
  assert.equal((await req(a,path,b.token)).status,401);
  assert.equal((await req(a,path+'?siteId='+b.site)).status,404);
  assert.equal((await req(a,path,a.token,'GET','cross-site')).status,403);
  assert.equal((await req(a,path,a.token,'POST')).status,405);
 }
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 assert.equal((await req(b)).status,403);assert.equal((await req(b,page)).status,403);assert.equal((await responseJson(await req(a))).context,va.context);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 await db.prepare("UPDATE site_twitch_connections SET broadcaster_login='renamed_b',updated_at=? WHERE site_id=?").bind(new Date().toISOString(),b.site).run();
 const changed=await responseJson(await req(b));assert.equal(changed.login,'renamed_b');assert.notEqual(changed.context,vb.context);
 await db.prepare("UPDATE site_twitch_connections SET broadcaster_login='bad/path' WHERE site_id=?").bind(b.site).run();
 assert.deepEqual(await responseJson(await req(b)),{state:'not_connected'});
 await db.prepare("UPDATE site_twitch_connections SET status='revoked' WHERE site_id=?").bind(b.site).run();
 assert.deepEqual(await responseJson(await req(b)),{state:'not_connected'});
 await db.prepare("UPDATE site_domains SET status='unverified' WHERE site_id=?").bind(b.site).run();
 assert.equal((await req(b)).status,421);assert.equal((await responseJson(await req(a))).context,va.context);
 assert.deepEqual((await rows(db,'SELECT * FROM site_twitch_connections WHERE site_id=?',a.site))[0],before.find(x=>x.site_id===a.site));
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);
});

test('BR13 independent managed OBS token lifecycle actual bundled Worker: two Creator one-time secret, no replay, exact rotate/revoke and no provider effects',{skip:!bundle,timeout:90000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const path='/api/admin/chatbot/managed-obs-token';
 const req=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path+(options.query??''),{method:body===undefined?'GET':'POST',headers:{...(options.anonymous?{}:{Cookie:'sanci9517_session='+(options.token??tenant.token)}),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const obs=(tenant,secret)=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+secret},redirect:'manual'});
 const action=(snapshot,action='issue',ttlSeconds=3600)=>({action,context:snapshot.context,confirm:true,...(action==='revoke'?{}:{ttlSeconds})});
 const ra=await responseJson(await req(a)),rb=await responseJson(await req(b));assert.equal(ra.state,'absent');assert.equal(rb.state,'absent');assert.notEqual(ra.context,rb.context);assert(ra.canIssue&&rb.canIssue);
 assert.equal((await req(a,undefined,{anonymous:true})).status,401);assert.equal((await req(a,undefined,{token:b.token})).status,401);assert.equal((await req(a,undefined,{query:'?siteId=site-other'})).status,404);
 assert.equal((await req(a,action(rb))).status,409);assert.equal((await req(a,action(ra),{origin:b.origin})).status,403);assert.equal((await req(a,action(ra,'issue',59))).status,400);assert.equal((await req(a,{...action(ra),confirm:false})).status,400);
 assert.equal((await rows(db,'SELECT * FROM chatbot_overlay_tokens')).length,0);
 const concurrent=await Promise.all([req(a,action(ra)),req(a,action(ra))]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
 const va=await responseJson(concurrent.find(x=>x.status===200)),vb=await responseJson(await req(b,action(rb,'issue',86400)));
 const ta=new URL(va.url),tb=new URL(vb.url),sa=ta.hash.slice(1),sb=tb.hash.slice(1);assert.equal(ta.origin,a.origin);assert.equal(tb.origin,b.origin);assert.equal(ta.pathname,'/overlay/chatbot');assert.match(sa,/^cbov1_[0-9a-f]{64}$/);assert.notEqual(sa,sb);
 const plain=await responseJson(await req(a));assert.deepEqual(Object.keys(plain).sort(),['canIssue','canRevoke','canRotate','code','context','expiresAtMs','pending','state']);assert.equal(plain.state,'active');assert(plain.canRotate&&plain.canRevoke);
 assert.equal((await obs(a,sa)).status,200);assert.equal((await obs(b,sb)).status,200);assert.equal((await obs(a,sb)).status,404);assert.equal((await obs(b,sa)).status,404);
 assert.equal((await responseJson(await req(a))).context,plain.context,'OBS reads do not invalidate an unchanged credential snapshot');
 assert.equal((await req(a,action(ra))).status,409);
 const now=Date.now();await db.prepare("INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms) VALUES(?,'main',?,'follow',?,?)").bind(a.site,crypto.randomUUID(),now-10,now+60000).run();
 const pending=await responseJson(await req(a));assert(pending.pending&&!pending.canRotate);assert.equal((await req(a,action(pending,'rotate'))).status,409);assert.equal((await obs(a,sa)).status,200);
 await db.prepare("UPDATE chatbot_overlay_events SET expires_at_ms=? WHERE site_id=?").bind(Date.now()-1,a.site).run();
 assert.equal((await req(a,action(pending,'rotate'))).status,409);
 const ready=await responseJson(await req(a));assert(ready.canRotate);const rotated=await responseJson(await req(a,action(ready,'rotate')));const sc=new URL(rotated.url).hash.slice(1);assert.notEqual(sc,sa);assert.equal((await obs(a,sa)).status,404);assert.equal((await obs(a,sc)).status,200);assert.equal((await obs(b,sb)).status,200);assert.equal((await rows(db,'SELECT * FROM chatbot_overlay_events WHERE site_id=?',a.site)).length,1);
 const currentB=await responseJson(await req(b));await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 assert.equal((await req(b,action(currentB,'revoke'))).status,403);assert.equal((await obs(b,sb)).status,200);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 const freshB=await responseJson(await req(b));assert.deepEqual(await responseJson(await req(b,action(freshB,'revoke'))),{code:'accepted',state:'revoked'});assert.equal((await obs(b,sb)).status,404);assert.equal((await obs(a,sc)).status,200);
 const revokedB=await responseJson(await req(b));assert.equal(revokedB.state,'revoked');assert(revokedB.canIssue);const reissuedB=await responseJson(await req(b,action(revokedB)));const sd=new URL(reissuedB.url).hash.slice(1);assert.notEqual(sd,sb);assert.equal((await obs(b,sb)).status,404);
 await db.prepare("UPDATE chatbot_overlay_tokens SET expires_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(Date.now()-100,b.site).run();
 const expiredB=await responseJson(await req(b));assert.equal(expiredB.state,'expired');assert(expiredB.canIssue&&!expiredB.canRotate);assert.equal((await obs(b,sd)).status,404);
 const recoveredB=await responseJson(await req(b,action(expiredB)));assert.equal((await obs(b,new URL(recoveredB.url).hash.slice(1))).status,200);
 const before=await rows(db,'SELECT * FROM chatbot_overlay_tokens ORDER BY site_id');
 await db.prepare("CREATE TRIGGER unexpected_obs BEFORE UPDATE ON chatbot_overlay_tokens BEGIN SELECT 1; END").run();
 assert.equal((await req(a)).status,503);assert.equal((await req(a,action({context:'a'.repeat(64)},'rotate'))).status,409);
 await db.prepare("DROP TRIGGER unexpected_obs").run();
 assert.equal((await req(a)).status,200);
 await db.prepare('ALTER TABLE chatbot_overlay_events ADD COLUMN unexpected_schema TEXT').run();
 assert.equal((await req(a)).status,503);assert.equal((await req(a,action({context:'a'.repeat(64)},'rotate'))).status,409);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_tokens ORDER BY site_id'),before);
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);
});

test('BR13 independent managed OBS token readiness remains disabled without exact gate even if base schema exists',{skip:!bundle,timeout:60000},async t=>{
 const mf=worker(async()=>{throw Error('provider must never be reached');});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,path='/api/admin/chatbot/managed-obs-token';
 for(const tenant of [a,b]){
  const headers={Cookie:'sanci9517_session='+tenant.token};
  assert.equal((await mf.dispatchFetch(tenant.origin+path,{headers,redirect:'manual'})).status,503);
  assert.equal((await mf.dispatchFetch(tenant.origin+path,{method:'POST',headers:{...headers,Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify({action:'issue',context:'a'.repeat(64),confirm:true,ttlSeconds:3600}),redirect:'manual'})).status,403);
 }
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_tokens'),[]);
});

test('BR13 independent managed OBS presentation actual bundled Worker: exact current token, two Creator settings CAS, live readback and no provider effects',{skip:!bundle,timeout:90000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const path='/api/admin/chatbot/managed-obs-settings';
 const req=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path+(options.query??''),{method:body===undefined?'GET':'POST',headers:{...(options.anonymous?{}:{Cookie:'sanci9517_session='+(options.token??tenant.token)}),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const obs=(tenant,secret)=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+secret},redirect:'manual'});
 const settings=(over={})=>({sound:'off',tts:false,muted:false,volume:35,durationMs:5000,locale:'hu-HU',...over});
 const action=(snapshot,value)=>({confirm:true,context:snapshot.context,settings:value});
 const absent=await responseJson(await req(a));assert(!absent.canSave&&!absent.stored);assert.deepEqual(absent.settings,settings());assert.equal((await req(a,action(absent,settings({volume:10})))).status,409);
 const tokens=new Map();for(const tenant of [a,b]){const k=await createChatbotOverlayToken();tokens.set(tenant.site,k);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,k.tokenHash,k.expiresAtMs).run();}
 const ra=await responseJson(await req(a)),rb=await responseJson(await req(b));assert(ra.canSave&&rb.canSave);assert(!ra.stored&&!rb.stored);assert.notEqual(ra.context,rb.context);assert.deepEqual(Object.keys(ra).sort(),['canSave','code','context','settings','stored']);
 assert.equal((await req(a,undefined,{anonymous:true})).status,401);assert.equal((await req(a,undefined,{token:b.token})).status,401);assert.equal((await req(a,undefined,{query:'?siteId=site-other'})).status,404);
 assert.equal((await responseJson(await obs(a,tokens.get(a.site).token))).settings.volume,35);assert.equal((await responseJson(await req(a))).context,ra.context,'OBS polling counter excluded');
 assert.equal((await req(a,action(rb,settings({volume:20})))).status,409);assert.equal((await req(a,action(ra,settings({volume:20})),{origin:b.origin})).status,403);assert.equal((await req(a,action(ra,settings({volume:101})))).status,400);assert.equal((await req(a,action(ra,settings({extra:'forbidden'})))).status,400);
 const one=settings({sound:'chime',tts:true,volume:20,durationMs:3000,locale:'en-US'}),two=settings({muted:true,volume:40,durationMs:10000});
 const concurrent=await Promise.all([req(a,action(ra,one)),req(a,action(ra,two))]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
 const saved=await responseJson(concurrent.find(x=>x.status===200));assert.equal(saved.code,'accepted');assert(saved.stored&&saved.canSave);assert.deepEqual((await responseJson(await obs(a,tokens.get(a.site).token))).settings,saved.settings);
 assert.deepEqual((await responseJson(await obs(b,tokens.get(b.site).token))).settings,settings());assert.equal((await obs(b,tokens.get(a.site).token)).status,404);
 const sb=await responseJson(await req(b,action(rb,two)));assert.deepEqual(sb.settings,two);
 const currentA=await responseJson(await req(a));const rowsBefore=await rows(db,'SELECT * FROM chatbot_overlay_settings ORDER BY site_id');
 assert.deepEqual((await responseJson(await req(a,action(currentA,currentA.settings)))).settings,currentA.settings);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_settings ORDER BY site_id'),rowsBefore);
 const freshB=await responseJson(await req(b));const rotated=await createChatbotOverlayToken();await db.prepare("UPDATE chatbot_overlay_tokens SET token_hash=?,expires_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(rotated.tokenHash,rotated.expiresAtMs,b.site).run();
 assert.equal((await req(b,action(freshB,one))).status,409);assert.deepEqual((await responseJson(await obs(b,rotated.token))).settings,two);
 const readyB=await responseJson(await req(b));await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await req(b,action(readyB,one))).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 const stillB=await responseJson(await req(b));await db.prepare("UPDATE chatbot_overlay_tokens SET enabled=0,revoked_at_ms=? WHERE site_id=?").bind(Date.now(),b.site).run();assert.equal((await req(b,action(stillB,one))).status,409);const revoked=await responseJson(await req(b));assert(!revoked.canSave&&revoked.stored);assert.deepEqual(revoked.settings,two);
 const pre=await rows(db,'SELECT * FROM chatbot_overlay_settings ORDER BY site_id');const beforeDrift=await responseJson(await req(a));
 await db.prepare("CREATE TRIGGER unexpected_obs_settings BEFORE UPDATE ON chatbot_overlay_settings BEGIN SELECT 1; END").run();
 assert.equal((await req(a)).status,503);assert.equal((await req(a,action(beforeDrift,settings({volume:6})))).status,409);await db.prepare("DROP TRIGGER unexpected_obs_settings").run();
 await db.prepare("ALTER TABLE chatbot_overlay_settings ADD COLUMN unexpected_schema TEXT").run();assert.equal((await req(a)).status,503);assert.equal((await req(a,action(beforeDrift,one))).status,409);
 const after=await rows(db,'SELECT site_id,overlay_id,sound,tts,muted,volume,duration_ms,locale,updated_at_ms FROM chatbot_overlay_settings ORDER BY site_id');assert.deepEqual(after,pre);
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_events'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);
});

test('BR13 managed OBS settings separate readiness blocks own active token without permission',{skip:!bundle,timeout:60000},async t=>{
 const mf=worker(async()=>{throw Error('provider must never be reached');},{TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY:'enabled'});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0049_chatbot_overlay_alerts'));
 const [a,b]=tenants,path='/api/admin/chatbot/managed-obs-settings';
 for(const tenant of [a,b]){const token=await createChatbotOverlayToken();await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,token.tokenHash,token.expiresAtMs).run();
 const headers={Cookie:'sanci9517_session='+tenant.token};
 assert.equal((await mf.dispatchFetch(tenant.origin+path,{headers,redirect:'manual'})).status,503);
 assert.equal((await mf.dispatchFetch(tenant.origin+path,{method:'POST',headers:{...headers,Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify({confirm:true,context:'a'.repeat(64),settings:{sound:'off',tts:false,muted:true,volume:0,durationMs:5000,locale:'hu-HU'}}),redirect:'manual'})).status,403);}
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_settings'),[]);
});

test('six approved private admin capabilities coexist with exact two Creators, no downstream runtime or public action',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{
  CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_VALUE
 });t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 for(const n of ['0082_chatbot_named_integer_counters','0088_community_quote_library','0089_community_point_drop_drafts','0101_community_quiz_drafts','0110_community_poll_drafts','0115_community_visual_choice_audit','0127_community_tts_profile_drafts'])await execute(db,migration(n));
 const req=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 for(const feature of ['quotes','point-drop-drafts','quiz-drafts','poll-drafts','visual-choice','tts-draft']){
  const path='/api/admin/community/'+feature;
  for(const tenant of [a,b])assert.equal((await req(tenant,path)).status,200,feature);
  assert.ok([401,403].includes((await req(a,path,b.token)).status));
 }
 for(const tenant of [a,b])assert.equal((await req(tenant,'/api/admin/chatbot/named-counters')).status,200,'existing named counter admin');
 assert.ok([401,403].includes((await req(a,'/api/admin/chatbot/named-counters',b.token)).status));
 for(const feature of ['point-drop-sessions','quiz-sessions','poll-sessions','tts-admission','tts-speech-grant']){
  const path='/api/admin/community/'+feature;
  for(const tenant of [a,b])assert.ok((await req(tenant,path)).status>=400,feature);
 }
 for(const table of ['community_quote_library','community_quote_quota','community_point_drop_drafts','community_point_drop_draft_quota','community_quiz_draft_revisions','community_poll_draft_revisions','community_visual_choice_audit','community_tts_profile_drafts','chatbot_loyalty_ledger','twitch_managed_chatbot_command_receipts','chatbot_overlay_events'])assert.deepEqual(await rows(db,'SELECT * FROM '+table),[],table);
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR13 independent silent OBS test signal actual Worker: two Creators, current token, one confirmed event, no provider or speech payload',{skip:!bundle,timeout:120000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{TWITCH_MANAGED_BOT_OVERLAY_TEST_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const path='/api/admin/chatbot/managed-obs-test',req=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path+(options.query??''),{method:body===undefined?'GET':'POST',headers:{...(options.anonymous?{}:{Cookie:'sanci9517_session='+(options.token??tenant.token)}),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const obs=(tenant,secret)=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+secret},redirect:'manual'});
 const body=s=>({confirm:true,context:s.context}),keys=new Map();
 assert.equal((await responseJson(await req(a))).canTest,false);
 for(const tenant of [a,b]){let k=await createChatbotOverlayToken();keys.set(tenant.site,k);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,k.tokenHash,k.expiresAtMs).run();}
 async function fresh(tenant){let s=await responseJson(await req(tenant));if(s.validUntilMs-Date.now()<6000){await new Promise(r=>setTimeout(r,Math.max(1,s.validUntilMs-Date.now()+30)));s=await responseJson(await req(tenant));}assert.equal(s.canTest,true);return s;}
 let ra=await fresh(a),rb=await fresh(b);assert.notEqual(ra.context,rb.context);assert.deepEqual(Object.keys(ra).sort(),['canTest','code','context','validUntilMs']);
 assert.equal((await req(a,undefined,{anonymous:true})).status,401);assert.equal((await req(a,undefined,{token:b.token})).status,401);assert.equal((await req(a,undefined,{query:'?siteId=site-other'})).status,404);
 assert.equal((await req(a,body(rb))).status,409);assert.equal((await req(a,body(ra),{origin:b.origin})).status,403);assert.equal((await req(a,{...body(ra),kind:'sub'})).status,400);
 ra=await fresh(a);assert.deepEqual((await responseJson(await obs(a,keys.get(a.site).token))).events,[]);assert.equal((await responseJson(await req(a))).context,ra.context,'OBS polling does not invalidate context');
 const r=await Promise.all([req(a,body(ra)),req(a,body(ra))]);assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);assert.deepEqual(await responseJson(r.find(x=>x.status===200)),{code:'accepted'});assert.equal((await req(a,body(ra))).status,409);assert.equal((await responseJson(await req(a))).canTest,false);
 const ea=(await responseJson(await obs(a,keys.get(a.site).token))).events;assert.equal(ea.length,1);assert.equal(ea[0].kind,'managed-test');assert.equal(ea[0].expiresAtMs-ea[0].occurredAtMs,60000);assert.ok(!Object.hasOwn(ea[0],'details'));
 assert.deepEqual((await responseJson(await obs(b,keys.get(b.site).token))).events,[]);assert.equal((await obs(b,keys.get(a.site).token)).status,404);
 rb=await fresh(b);await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await req(b,body(rb))).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();rb=await fresh(b);
 const rotated=await createChatbotOverlayToken();await db.prepare("UPDATE chatbot_overlay_tokens SET token_hash=?,expires_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(rotated.tokenHash,rotated.expiresAtMs,b.site).run();assert.equal((await req(b,body(rb))).status,409);
 rb=await fresh(b);await db.prepare("CREATE TRIGGER unexpected_obs_test BEFORE INSERT ON chatbot_overlay_events BEGIN SELECT 1; END").run();assert.equal((await req(b)).status,503);assert.equal((await req(b,body(rb))).status,409);await db.prepare("DROP TRIGGER unexpected_obs_test").run();
 rb=await fresh(b);assert.equal((await req(b,body(rb))).status,200);assert.equal((await responseJson(await obs(b,rotated.token))).events.length,1);
 assert.deepEqual((await rows(db,'SELECT site_id,kind FROM chatbot_overlay_events ORDER BY site_id')).map(x=>[x.site_id,x.kind]),[[a.site,'managed-test'],[b.site,'managed-test']]);
 for(const table of ['chatbot_overlay_event_details','chatbot_overlay_settings','twitch_managed_chatbot_command_receipts','chatbot_loyalty_ledger'])assert.deepEqual(await rows(db,'SELECT * FROM '+table),[],table);
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR13 silent OBS test independent readiness disabled despite token and settings capabilities',{skip:!bundle,timeout:60000},async t=>{
 const mf=worker(async()=>{throw Error('no provider')},{TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY:'enabled',TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 for(const tenant of [a,b]){const k=await createChatbotOverlayToken();await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,k.tokenHash,k.expiresAtMs).run();const path=tenant.origin+'/api/admin/chatbot/managed-obs-test',headers={Cookie:'sanci9517_session='+tenant.token};assert.equal((await mf.dispatchFetch(path,{headers})).status,503);assert.equal((await mf.dispatchFetch(path,{method:'POST',headers:{...headers,Origin:tenant.origin,'Content-Type':'application/json'},body:JSON.stringify({confirm:true,context:'a'.repeat(64)})})).status,403);}
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_events'),[]);
});

test('BR13 managed OBS display receipt actual Worker: exact current bearer, two Creators, one reported synthetic display, expiry and schema fence',{skip:!bundle,timeout:90000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{TWITCH_MANAGED_BOT_OVERLAY_TEST_READY:'enabled',TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY:'enabled'});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const id='12345678-1234-4abc-8abc-123456789abc',other='12345678-1234-4abc-9abc-123456789abc',keys=new Map(),now=Date.now()-50;
 for(const tenant of [a,b]){let k=await createChatbotOverlayToken();keys.set(tenant.site,k);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,k.tokenHash,k.expiresAtMs).run();
 await db.prepare("INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms) VALUES(?,'main',?,'managed-test',?,?)").bind(tenant.site,id,now,now+60000).run();}
 const admin=(tenant,options={})=>mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/managed-obs-test-receipt'+(options.query??''),{method:options.method??'GET',headers:options.anon?{}:{Cookie:'sanci9517_session='+(options.cookie??tenant.token)},redirect:'manual'});
 const obs=(tenant,token=keys.get(tenant.site).token)=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+token},redirect:'manual'});
 const report=(tenant,eventId=id,options={})=>mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay-test-receipt'+(options.query??''),{method:options.method??'POST',headers:{Authorization:'Bearer '+(options.token??keys.get(tenant.site).token),Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'},body:JSON.stringify(options.body??{eventId}),redirect:'manual'});
 assert.equal((await admin(a)).status,503);assert.equal((await report(a)).status,404);
 assert.ok(!Object.hasOwn((await responseJson(await obs(a))).events[0],'displayReceipt'),'missing schema does not advertise');
 await execute(db,migration('0139_managed_obs_test_display_receipts'));
 for(const tenant of [a,b]){assert.deepEqual(await responseJson(await admin(tenant)),{code:'ok',state:'waiting'});assert.equal((await responseJson(await obs(tenant))).events[0].displayReceipt,true);}
 assert.equal((await admin(a,{anon:true})).status,401);assert.equal((await admin(a,{cookie:b.token})).status,401);assert.equal((await admin(a,{method:'POST'})).status,405);assert.equal((await admin(a,{query:'?siteId=site-other'})).status,404);
 for(const opts of [{token:keys.get(b.site).token},{origin:b.origin},{fetchSite:'cross-site'},{query:'?eventId='+id},{body:{eventId:id,reportedAtMs:now}},{token:'invalid'}])assert.equal((await report(a,id,opts)).status,404);
 assert.equal((await report(a,other)).status,404);
 // A provider-shaped event cannot be acknowledged as a synthetic test.
 await db.prepare("INSERT INTO chatbot_overlay_events VALUES(?,'main',?,'follow',?,?)").bind(a.site,other,now,now+60000).run();assert.equal((await report(a,other)).status,404);
 const concurrent=await Promise.all([report(a),report(a)]);assert.deepEqual(concurrent.map(x=>x.status),[204,204]);
 assert.deepEqual(await responseJson(await admin(a)),{code:'ok',state:'reported'});assert.deepEqual(await responseJson(await admin(b)),{code:'ok',state:'waiting'});
 assert.equal((await rows(db,'SELECT * FROM managed_obs_test_display_receipts')).length,1);assert.equal((await report(b)).status,204);
 assert.deepEqual((await rows(db,'SELECT site_id,event_id FROM managed_obs_test_display_receipts ORDER BY site_id')).map(x=>[x.site_id,x.event_id]),[[a.site,id],[b.site,id]]);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await admin(b)).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();await db.prepare("UPDATE chatbot_overlay_tokens SET enabled=0,revoked_at_ms=? WHERE site_id=?").bind(Date.now(),b.site).run();assert.equal((await report(b)).status,404);assert.equal((await obs(b)).status,404);
 await db.prepare("CREATE TRIGGER unexpected_receipt BEFORE INSERT ON managed_obs_test_display_receipts BEGIN SELECT 1; END").run();assert.equal((await admin(a)).status,503);assert.equal((await report(a)).status,404);assert.ok(!Object.hasOwn((await responseJson(await obs(a))).events.find(e=>e.id===id),'displayReceipt'));await db.prepare("DROP TRIGGER unexpected_receipt").run();
 await db.prepare("DELETE FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND event_id=?").bind(a.site,id).run();assert.equal((await rows(db,'SELECT * FROM managed_obs_test_display_receipts WHERE site_id=?',a.site)).length,0);
 const expiredNow=Date.now()-61000;await db.prepare("INSERT INTO chatbot_overlay_events VALUES(?,'main',?,'managed-test',?,?)").bind(a.site,id,expiredNow,expiredNow+60000).run();assert.equal((await report(a)).status,404);assert.deepEqual(await responseJson(await admin(a)),{code:'ok',state:'expired'});
 for(const table of ['chatbot_overlay_settings','twitch_managed_chatbot_command_receipts','chatbot_loyalty_ledger'])assert.deepEqual(await rows(db,'SELECT * FROM '+table),[],table);
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR13 receipt capability independently absent even with silent test and schema installed',{skip:!bundle,timeout:60000},async t=>{
 const mf=worker(async()=>{throw Error('no provider')},{TWITCH_MANAGED_BOT_OVERLAY_TEST_READY:'enabled'});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,migration('0139_managed_obs_test_display_receipts'));
 const [a]=tenants,k=await createChatbotOverlayToken(),id='12345678-1234-4abc-8abc-123456789abc',now=Date.now()-50;await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(a.site,k.tokenHash,k.expiresAtMs).run();await db.prepare("INSERT INTO chatbot_overlay_events VALUES(?,'main',?,'managed-test',?,?)").bind(a.site,id,now,now+60000).run();
 const read=await mf.dispatchFetch(a.origin+'/api/admin/chatbot/managed-obs-test-receipt',{headers:{Cookie:'sanci9517_session='+a.token}});assert.equal(read.status,503);assert.equal((await read.json()).code,'disabled');
 const r=await mf.dispatchFetch(a.origin+'/api/public/chatbot-overlay-test-receipt',{method:'POST',headers:{Authorization:'Bearer '+k.token,Origin:a.origin,'Content-Type':'application/json'},body:JSON.stringify({eventId:id})});assert.equal(r.status,404);
 assert.deepEqual(await rows(db,'SELECT * FROM managed_obs_test_display_receipts'),[]);
});

test('BR07 private leaderboard paging actual Worker two Creators, tied index cursor, stale and no ledger/provider effect',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{},req=>{const p=new URL(req.url).pathname;assets.push(p);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|assets\/admin-chatbot-points-rank\.js)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 for(const tenant of [a,b])for(let i=1000;i<1052;i++)await db.prepare("INSERT INTO chatbot_loyalty_balances(site_id,platform,user_id,balance,updated_at_ms) VALUES(?,'twitch',?,?,?)").bind(tenant.site,String(i),tenant===a?100:200,1).run();
 const path='/api/admin/chatbot/points-leaderboard',req=(tenant,body={},opts={})=>mf.dispatchFetch(tenant.origin+path,{method:'POST',headers:{Cookie:'sanci9517_session='+(opts.token??tenant.token),Origin:opts.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify(body),redirect:'manual'});
 const before=await rows(db,'SELECT * FROM chatbot_loyalty_balances ORDER BY site_id,user_id');
 for(const tenant of [a,b]){const html=await mf.dispatchFetch(tenant.origin+'/admin/chatbot',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});assert.equal(html.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');assert.match(await html.text(),/admin-chatbot-points-rank\.js\?v=1/);const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-chatbot-points-rank.js?v=1',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/ChatbotPointsRankReview/);let r=await req(tenant);assert.equal(r.status,200);let d=(await responseJson(r)).data;assert.ok(Number.isSafeInteger(d.sampledAt)&&d.sampledAt<=Date.now());assert.equal(d.entries.length,50);assert.equal(d.hasMore,true);assert.equal(d.entries.at(-1).user_id,'1049');assert.equal(d.entries.at(-1).balance,tenant===a?100:200);
  let page=(await responseJson(await req(tenant,{afterBalance:d.entries.at(-1).balance,afterUserId:'1049'}))).data;assert.deepEqual(page.entries.map(x=>x.user_id),['1050','1051']);assert.equal(page.hasMore,false);assert.ok(Number.isSafeInteger(page.sampledAt));assert.equal(page.entries[0].balance,tenant===a?100:200);
 }
 assert.equal((await req(a,{afterBalance:100,afterUserId:'1049'},{token:b.token})).status,401);assert.equal((await req(a,{afterBalance:100,afterUserId:'1049'},{origin:b.origin})).status,400);
 assert.equal((await responseJson(await req(b,{afterBalance:100,afterUserId:'1049'}))).data.cursorStale,true);
 assert.equal((await req(a,{afterBalance:100,afterUserId:'1049',siteId:b.site})).status,400);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_balances ORDER BY site_id,user_id'),before);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(outbound,[]);
});

test('BR07 private earned-only activity progress actual Worker two Creators, current own viewer, no ledger or provider changes',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{},req=>{const p=new URL(req.url).pathname;assets.push(p);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|assets\/admin-chatbot-points-account\.js)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,now=Date.now()-4000,day=Math.floor(now/86400000);
 for(const tenant of [a,b]){let n=tenant===a?100:20;await db.prepare("INSERT INTO chatbot_loyalty_ledger VALUES(?,'twitch','500','activity:fixture','earn',?,?,?, ?,NULL,NULL,NULL)").bind(tenant.site,n,n,now,day).run();await db.prepare("INSERT INTO chatbot_loyalty_ledger VALUES(?,'twitch','500','adjust:fixture','adjust',1000,?,?,NULL,NULL,?,?)").bind(tenant.site,n+1000,now+1,'admin-'+tenant.suffix,'manual correction').run();}
 const before=await rows(db,'SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key'),path='/api/admin/chatbot/managed-points-read',req=(tenant,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{method:'POST',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify({userId:'500'}),redirect:'manual'});
 for(const tenant of [a,b]){const html=await mf.dispatchFetch(tenant.origin+'/admin/chatbot',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});assert.equal(html.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');assert.match(await html.text(),/admin-chatbot-points-account\.js\?v=1/);const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-chatbot-points-account.js?v=1',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/ChatbotPointsAccountReview/);const r=await req(tenant);assert.equal(r.status,200);const d=(await responseJson(r)).data,earned=tenant===a?100:20;assert.ok(Number.isSafeInteger(d.sampledAt)&&d.sampledAt<=Date.now());assert.equal(d.balance,earned+1000);assert.equal(d.level.earnedProgressCapped,earned);assert.equal(d.level.level,tenant===a?2:1);assert.equal(d.level.basis,'verified_activity_earn_only');assert.equal(d.activityWeek.totalEarned,earned);assert.equal(d.activityWeek.events,1);assert.equal(d.activityWeek.activeDays,1);assert.equal(d.activityWeek.days.length,7);assert.equal(d.activityWeek.days.find(x=>x.utcDay===day).earned,earned);assert.doesNotMatch(JSON.stringify(d),/fixture|actor|userId|sourceKey/);}
 assert.equal((await req(a,b.token)).status,401);await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await req(b)).status,403);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key'),before);assert.deepEqual(outbound,[]);
});

test('three approved OBS admin capabilities packed v2 coexist with prior seven, two Creators, no actual configuration, test or receipt effect',{skip:!bundle,timeout:90000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V2_VALUE});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 for(const n of ['0049_chatbot_overlay_alerts','0082_chatbot_named_integer_counters','0088_community_quote_library','0089_community_point_drop_drafts','0101_community_quiz_drafts','0110_community_poll_drafts','0115_community_visual_choice_audit','0127_community_tts_profile_drafts'])await execute(db,migration(n));
 const tokens=new Map();for(const tenant of [a,b]){const k=await createChatbotOverlayToken();tokens.set(tenant.site,k);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,k.tokenHash,k.expiresAtMs).run();}
 const before=await rows(db,'SELECT * FROM chatbot_overlay_tokens ORDER BY site_id'),req=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 for(const feature of ['quotes','point-drop-drafts','quiz-drafts','poll-drafts','visual-choice','tts-draft'])for(const tenant of [a,b])assert.equal((await req(tenant,'/api/admin/community/'+feature)).status,200,feature);
 for(const tenant of [a,b]){
  assert.equal((await req(tenant,'/api/admin/chatbot/named-counters')).status,200);
  const token=await responseJson(await req(tenant,'/api/admin/chatbot/managed-obs-token'));assert.equal(token.code,'ok');assert.equal(token.state,'active');assert.doesNotMatch(JSON.stringify(token),/cbov1_|token_hash|tokenHash/);
  const settings=await responseJson(await req(tenant,'/api/admin/chatbot/managed-obs-settings'));assert.equal(settings.code,'ok');assert.equal(settings.canSave,true);
  let testStatus=await responseJson(await req(tenant,'/api/admin/chatbot/managed-obs-test'));if(!testStatus.canTest&&testStatus.validUntilMs-Date.now()<2000){await new Promise(r=>setTimeout(r,Math.max(1,testStatus.validUntilMs-Date.now()+30)));testStatus=await responseJson(await req(tenant,'/api/admin/chatbot/managed-obs-test'));}
  assert.equal(testStatus.code,'ok');assert.equal(testStatus.canTest,true);
  const receipt=await req(tenant,'/api/admin/chatbot/managed-obs-test-receipt');assert.equal(receipt.status,503);assert.equal((await receipt.json()).code,'disabled');
 }
 for(const feature of ['managed-obs-token','managed-obs-settings','managed-obs-test'])assert.ok([401,403].includes((await req(a,'/api/admin/chatbot/'+feature,b.token)).status));
 for(const feature of ['point-drop-sessions','quiz-sessions','poll-sessions','tts-admission','tts-speech-grant'])for(const tenant of [a,b])assert.ok((await req(tenant,'/api/admin/community/'+feature)).status>=400);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_tokens ORDER BY site_id'),before);
 for(const table of ['chatbot_overlay_settings','chatbot_overlay_events','chatbot_overlay_event_details','chatbot_loyalty_ledger','twitch_managed_chatbot_command_receipts','community_quote_library','community_point_drop_drafts','community_quiz_draft_revisions','community_poll_draft_revisions','community_visual_choice_audit','community_tts_profile_drafts'])assert.deepEqual(await rows(db,'SELECT * FROM '+table),[],table);
 assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

for(const raid of [false,true])test(raid?'Managed live OBS raid actual Worker: exact to-broadcaster, signed consent and isolation':'Managed live OBS alerts actual Worker: explicit per-source consent, all managed types, isolated dedup, no chat or points',{skip:!bundle,timeout:90000},async t=>{
 const secret='managed_alert_fixture_root_123456789012345',sources=new Map(),posts=[];
 const scopes=['channel:bot','moderator:read:followers','channel:read:subscriptions','bits:read'];
 const types=['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer',...(raid?['channel.raid']:[])];
 const mf=worker(async req=>{
  const u=new URL(req.url),auth=req.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&req.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);assert(tenant);
   return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes,expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&req.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/eventsub/subscriptions');assert.equal(auth,'Bearer app_access');assert.equal(req.method,'POST');
  const body=await req.json(),tenant=tenants.find(t=>t.channel===(body.condition.to_broadcaster_user_id??body.condition.broadcaster_user_id));assert(tenant);assert(types.includes(body.type));
  assert.equal(body.version,body.type==='channel.follow'?'2':'1');assert.deepEqual(body.condition,body.type==='channel.raid'?{to_broadcaster_user_id:tenant.channel}:body.type==='channel.follow'?{broadcaster_user_id:tenant.channel,moderator_user_id:tenant.channel}:{broadcaster_user_id:tenant.channel});
  assert.equal(new URL(body.transport.callback).origin,tenant.origin);assert.equal(new URL(body.transport.callback).pathname,'/api/integrations/twitch/chatbot/managed-events/webhook');
  const row={id:'alert-'+tenant.suffix+'-'+body.type.replaceAll('.','-'),status:'webhook_callback_verification_pending',type:body.type,version:body.version,condition:body.type==='channel.raid'?{...body.condition,from_broadcaster_user_id:''}:body.condition,transport:{method:'webhook',callback:body.transport.callback}};
  posts.push([tenant.site,body.type]);sources.set(tenant.site+body.type,{row,secret:body.transport.secret});return Response.json({data:[row]},{status:202});
 },{CREATOR_PRIVATE_ADMIN_READY_PACK:raid?PRIVATE_ADMIN_READY_PACK_V4_VALUE:PRIVATE_ADMIN_READY_PACK_V3_VALUE,TWITCH_CHATBOT_EVENTSUB_SECRET:secret});
 t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db,candidates,false,scopes);const [a,b]=tenants;
 for(const n of ['0046_chatbot_provider_events','0049_chatbot_overlay_alerts','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates','0138_twitch_managed_provider_source_attempts','0140_managed_provider_overlay_alerts',...(raid?['0141_managed_raid_source_and_overlay']:[])])await execute(db,migration(n));
 await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const tokens=new Map();for(const tenant of tenants){const tk=await createChatbotOverlayToken();tokens.set(tenant.site,tk.token);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,tk.tokenHash,tk.expiresAtMs).run();}
 const req=(tenant,type,body,options={})=>mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/managed-provider-source?type='+type,{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const action=(type,context,action)=>({confirm:true,context,type,action});
 const signedEvent=async(tenant,type,kind='notification',delivery='identical-delivery',extra={},options={})=>{
  const item=sources.get(tenant.site+type);assert(item);
  const stamp=new Date(options.at??Date.now()).toISOString(),subscription={...item.row,...(options.condition?{condition:options.condition}:{}),status:kind==='webhook_callback_verification'?'webhook_callback_verification_pending':kind==='revocation'?'authorization_revoked':'enabled'};
  const event=type==='channel.raid'?{to_broadcaster_user_id:tenant.channel,from_broadcaster_user_id:'900',from_broadcaster_user_name:'Raid fixture',viewers:41,...extra}:{broadcaster_user_id:tenant.channel,user_id:'900',user_name:'Fixture viewer',followed_at:stamp,is_gift:false,is_anonymous:false,bits:50,total:3,...extra};
  const body=kind==='webhook_callback_verification'?{subscription,challenge:'challenge'}:kind==='revocation'?{subscription}:{subscription,event};
  const raw=JSON.stringify(body),sig=createHmac('sha256',options.wrong?'invalid-secret':item.secret).update(delivery+stamp+raw).digest('hex');
  return mf.dispatchFetch(item.row.transport.callback.replace(tenant.origin,options.origin??tenant.origin),{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':stamp,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':kind,'Twitch-Eventsub-Subscription-Type':type,'Twitch-Eventsub-Subscription-Version':item.row.version,'Content-Type':'application/json'},body:raw,redirect:'manual'});
 };
 const obs=async(tenant,token=tokens.get(tenant.site),status=200)=>responseJson(await mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+token}}),status);
 const activateSource=async(tenant,type)=>{
  const initial=await responseJson(await req(tenant,type));assert(initial.available);assert(initial.alert&&!initial.alert.active&&!initial.alert.canEnable);
  assert.deepEqual(await responseJson(await req(tenant,type,action(type,initial.context,'create'))),{code:'accepted',state:'submitted'});
  const challenge=await signedEvent(tenant,type,'webhook_callback_verification','challenge-'+tenant.suffix+'-'+type.replaceAll('.','-'));assert.equal(challenge.status,200);assert.equal(await challenge.text(),'challenge');
  sources.get(tenant.site+type).row.status='enabled';
  const after=await responseJson(await req(tenant,type));assert(after.active&&after.alert.canEnable&&!after.alert.active);return after;
 };
 const followA=await activateSource(a,types[0]),followB=await activateSource(b,types[0]);
 assert.equal((await signedEvent(a,types[0],'notification','before-consent')).status,204);
 assert.equal((await obs(a)).events.length,0);
 assert.equal((await req(a,types[0],action(types[0],followB.alert.context,'alert-enable'))).status,503);
 assert.equal((await req(a,types[0],action(types[0],followA.alert.context,'alert-enable'),{origin:b.origin})).status,403);
 assert.equal((await req(a,types[0],{...action(types[0],followA.alert.context,'alert-enable'),confirm:false})).status,400);
 assert.deepEqual(await responseJson(await req(a,types[0],action(types[0],followA.alert.context,'alert-enable'))),{code:'accepted',alertActive:true});
 assert.equal((await req(a,types[0],action(types[0],followA.alert.context,'alert-enable'))).status,503);
 assert.equal((await signedEvent(a,types[0],'notification','bad',{}, {wrong:true})).status,403);
 assert.equal((await signedEvent(a,types[0],'notification','cross',{}, {origin:b.origin})).status,403);
 assert.equal((await signedEvent(a,types[0],'notification','identical-delivery')).status,204);
 assert.equal((await signedEvent(a,types[0],'notification','identical-delivery')).status,204);
 assert.equal((await signedEvent(b,types[0],'notification','identical-delivery')).status,204);
 let events=(await obs(a)).events;assert.equal(events.length,1);assert.equal(events[0].kind,'follow');assert.deepEqual(events[0].details,{text:'Fixture viewer'});assert.equal((await obs(b)).events.length,0);
 assert.deepEqual(await responseJson(await req(b,types[0],action(types[0],followB.alert.context,'alert-enable'))),{code:'accepted',alertActive:true});
 assert.equal((await signedEvent(b,types[0],'notification','identical-delivery')).status,204);
 assert.equal((await obs(b)).events.length,1);assert.equal((await obs(a)).events.length,1);assert.equal((await obs(a,tokens.get(b.site),404)).ok,false);
 for(const type of types.slice(1,4)){
  const s=await activateSource(a,type);
  assert.deepEqual(await responseJson(await req(a,type,action(type,s.alert.context,'alert-enable'))),{code:'accepted',alertActive:true});
  assert.equal((await signedEvent(a,type,'notification','live-'+type.replaceAll('.','-'))).status,204);
 }
 assert.equal((await signedEvent(a,types[1],'notification','gift-recipient',{is_gift:true})).status,204);
 assert.equal((await signedEvent(a,types[3],'notification','anon-cheer',{is_anonymous:true,user_id:null,user_name:null,bits:7})).status,204);
 events=(await obs(a)).events;assert.equal(events.length,5);assert.equal(events.filter(x=>x.kind==='sub').length,2);
 assert(events.some(x=>x.kind==='sub'&&x.details?.amount===3));
 assert(events.some(x=>x.kind==='cheer'&&x.details?.amount===50&&x.details?.text==='Fixture viewer'));
 assert(events.some(x=>x.kind==='cheer'&&x.details?.amount===7&&x.details?.text===undefined));
 if(raid){
  const ra=await activateSource(a,'channel.raid'),rb=await activateSource(b,'channel.raid');
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-without-consent')).status,204);
  assert.equal((await obs(a)).events.length,5);
  assert.equal((await req(a,'channel.raid',action('channel.raid',rb.alert.context,'alert-enable'))).status,503);
  assert.deepEqual(await responseJson(await req(a,'channel.raid',action('channel.raid',ra.alert.context,'alert-enable'))),{code:'accepted',alertActive:true});
  assert.deepEqual(await responseJson(await req(b,'channel.raid',action('channel.raid',rb.alert.context,'alert-enable'))),{code:'accepted',alertActive:true});
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-wrong-target',{to_broadcaster_user_id:b.channel})).status,403);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-self',{from_broadcaster_user_id:a.channel})).status,403);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-bad',{}, {wrong:true})).status,403);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-peer',{}, {origin:b.origin})).status,403);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-outgoing-condition',{}, {condition:{to_broadcaster_user_id:a.channel,from_broadcaster_user_id:'900'}})).status,403);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-extra-condition',{}, {condition:{to_broadcaster_user_id:a.channel,from_broadcaster_user_id:'',unexpected:''}})).status,403);
  await execute(db,"CREATE TRIGGER managed_raid_fixture_drift AFTER UPDATE ON twitch_managed_raid_source_attempts BEGIN SELECT 1; END;");
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-schema-drift')).status,403);
  await execute(db,"DROP TRIGGER managed_raid_fixture_drift;");

  assert.equal((await signedEvent(a,'channel.raid','notification','raid-same')).status,204);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-same')).status,204);
  assert.equal((await signedEvent(b,'channel.raid','notification','raid-same')).status,204);
  assert.deepEqual((await obs(a)).events.filter(x=>x.kind==='raid').map(x=>x.details),[{text:'Raid fixture',amount:41}]);
  assert.deepEqual((await obs(b)).events.filter(x=>x.kind==='raid').map(x=>x.details),[{text:'Raid fixture',amount:41}]);
  const readyPath='/api/admin/chatbot/managed-stream-readiness',readiness=(tenant,options={})=>mf.dispatchFetch(tenant.origin+readyPath+(options.query??''),{method:options.method??'GET',headers:{...(options.anonymous?{}:{Cookie:'sanci9517_session='+(options.token??tenant.token)}),...(options.cross?{'Sec-Fetch-Site':'cross-site'}:{})},redirect:'manual'});
  const sa=await responseJson(await readiness(a)),sb=await responseJson(await readiness(b));
  assert.equal(sa.code,'ok');assert.equal(sa.sources.length,5);assert(sa.sources.every(x=>x.state==='matched'&&x.sourceActive===true&&x.alertActive===true));
  assert.equal(sb.sources.filter(x=>x.sourceActive===true&&x.alertActive===true).length,2);
  assert.equal(sa.overlayToken,'active');assert.equal(sb.overlayToken,'active');assert.equal(sa.receipts24h,6);assert.equal(sb.receipts24h,2);assert.equal(sa.displayProof,'not_measured');
  assert.equal(sa.chat.localRegistration,'verified');assert.deepEqual(sa.nativeChatFlows.rows.map(r=>r.type),['stream.online','stream.offline']);assert.ok(sa.nativeChatFlows.rows.every(r=>r.state!=='ready'),'five active OBS sources never prove native chat dependencies');assert.ok(sb.nativeChatFlows.rows.every(r=>r.state!=='ready'));assert.doesNotMatch(JSON.stringify(sa),/cbov1_|token_hash|sourceAttemptId|Fixture viewer|Raid fixture|provider-a/);
  assert.equal((await readiness(a,{token:b.token})).status,401);assert.equal((await readiness(a,{anonymous:true})).status,401);assert.equal((await readiness(a,{cross:true})).status,403);
  assert.ok([403,405].includes((await readiness(a,{method:'POST'})).status));assert.ok([403,404].includes((await readiness(a,{query:'?site=site-other'})).status));
  await execute(db,"CREATE TRIGGER managed_summary_fixture_drift AFTER UPDATE ON managed_provider_overlay_receipts BEGIN SELECT 1; END;");
  const stale=await responseJson(await readiness(a));assert.equal(stale.receipts24h,null);assert(stale.sources.every(x=>x.sourceActive===true&&x.alertActive===null));
  await execute(db,"DROP TRIGGER managed_summary_fixture_drift;");
  assert.equal((await rows(db,'SELECT * FROM twitch_managed_raid_source_attempts')).length,2);
  assert.equal((await rows(db,'SELECT * FROM twitch_managed_provider_source_attempts')).length,5);
  assert.equal((await rows(db,"SELECT * FROM managed_provider_overlay_grants WHERE event_type='channel.raid'")).length,0);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-zero',{viewers:0})).status,204);
  assert.equal((await signedEvent(a,'channel.raid','revocation','raid-revoke')).status,204);
  assert.equal((await signedEvent(a,'channel.raid','notification','raid-after-revoke')).status,403);
 }else assert.ok([403,404].includes((await req(a,'channel.raid')).status));
 const current=await responseJson(await req(a,types[0]));
 assert.deepEqual(await responseJson(await req(a,types[0],action(types[0],current.alert.context,'alert-disable'))),{code:'accepted',alertActive:false});
 assert.equal((await signedEvent(a,types[0],'notification','after-disable')).status,204);
 await db.prepare("UPDATE chatbot_overlay_tokens SET enabled=0 WHERE site_id=?").bind(b.site).run();
 assert.equal((await signedEvent(b,types[0],'notification','after-token-revoke')).status,204);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-a'").bind(a.site).run();
 assert.equal((await signedEvent(a,types[3],'notification','after-role-revoke')).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-a'").bind(a.site).run();
 assert.equal((await signedEvent(a,types[3],'revocation','source-revocation')).status,204);
 assert.equal((await signedEvent(a,types[3],'notification','after-revocation')).status,403);
 assert.equal((await obs(a)).events.length,raid?6:5);
 assert.equal((await rows(db,'SELECT * FROM managed_provider_overlay_receipts')).length,raid?8:6);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_provider_event_receipts'),[]);
 assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
 assert.equal(posts.length,raid?7:5);
});

test('BR13 independent managed OBS visual preset actual Worker: explicit two Creator token-bound consent, default unchanged and no provider effects',{skip:!bundle,timeout:90000},async t=>{
 const outbound=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,migration('0142_managed_obs_visual_presets'));
 await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const path='/api/admin/chatbot/managed-obs-visual',req=(tenant,body,options={})=>mf.dispatchFetch(tenant.origin+path+(options.query??''),{method:body===undefined?'GET':'POST',headers:{...(options.anonymous?{}:{Cookie:'sanci9517_session='+(options.token??tenant.token)}),...(body===undefined?{}:{Origin:options.origin??tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'manual'});
 const tokens=new Map();const token=async tenant=>{const k=await createChatbotOverlayToken();tokens.set(tenant.site,k);return k;};
 const poll=async(tenant,key=tokens.get(tenant.site).token,status=200)=>{
  await db.prepare("UPDATE chatbot_overlay_tokens SET rate_count=5,rate_window_start_ms=? WHERE site_id=? AND overlay_id='main'").bind(Math.floor(Date.now()/60000)*60000,tenant.site).run();
  return responseJson(await mf.dispatchFetch(tenant.origin+'/api/public/chatbot-overlay',{headers:{Authorization:'Bearer '+key},redirect:'manual'}),status);
 };
 const action=(snapshot,preset)=>({confirm:true,context:snapshot.context,preset});
 const absent=await responseJson(await req(a));assert.deepEqual({preset:absent.preset,active:absent.active,stored:absent.stored,canSave:absent.canSave},{preset:'original',active:false,stored:false,canSave:false});
 assert.equal((await req(a,action(absent,'compact-contrast'))).status,409);
 for(const tenant of [a,b]){const k=await token(tenant);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,k.tokenHash,k.expiresAtMs).run();}
 const ra=await responseJson(await req(a)),rb=await responseJson(await req(b));assert(ra.canSave&&rb.canSave);assert.notEqual(ra.context,rb.context);
 assert.deepEqual(Object.keys(ra).sort(),['active','canSave','code','context','preset','stored']);
 const orig=await poll(a);assert.equal(orig.visual,null);assert.deepEqual(orig.settings,{sound:'off',tts:false,muted:false,volume:35,durationMs:5000,locale:'hu-HU'});
 assert.equal((await responseJson(await req(a))).context,ra.context,'OBS polling counter excluded');
 assert.equal((await req(a,undefined,{anonymous:true})).status,401);assert.equal((await req(a,undefined,{token:b.token})).status,401);assert.equal((await req(a,undefined,{query:'?siteId=site-other'})).status,404);
 assert.equal((await req(a,action(rb,'compact-contrast'))).status,409);assert.equal((await req(a,action(ra,'compact-contrast'),{origin:b.origin})).status,403);
 assert.equal((await req(a,action(ra,'<style>'))).status,400);assert.equal((await req(a,{...action(ra,'compact-contrast'),confirm:false})).status,400);
 assert.equal((await req(a,{...action(ra,'compact-contrast'),width:1000})).status,400);
 const saved=await responseJson(await req(a,action(ra,'compact-contrast')));assert(saved.active&&saved.canSave&&saved.stored);assert.equal(saved.preset,'compact-contrast');assert.equal((await req(a,action(ra,'large-contrast'))).status,409);
 const aProjection=await poll(a);assert.deepEqual(aProjection.visual,{preset:'compact-contrast',validForMs:20000});assert.deepEqual(aProjection.settings,orig.settings);assert.doesNotMatch(JSON.stringify(aProjection.visual),/token|hash|actor|site/);
 assert.equal((await poll(b)).visual,null);assert.equal((await poll(b,tokens.get(a.site).token,404)).ok,false);
 const bs=await responseJson(await req(b,action(rb,'large-contrast')));assert.equal(bs.preset,'large-contrast');assert.deepEqual((await poll(b)).visual,{preset:'large-contrast',validForMs:20000});
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await poll(b)).visual,null);assert.equal((await req(b,action(bs,'original'))).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 const freshB=await responseJson(await req(b));const rotated=await token(b);await db.prepare("UPDATE chatbot_overlay_tokens SET token_hash=?,expires_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(rotated.tokenHash,rotated.expiresAtMs,b.site).run();
 assert.equal((await req(b,action(freshB,'compact-contrast'))).status,409);assert.equal((await poll(b)).visual,null);const afterRotate=await responseJson(await req(b));assert(afterRotate.stored&&!afterRotate.active&&afterRotate.canSave);assert.equal(afterRotate.preset,'original');
 const reset=await responseJson(await req(a,action(saved,'original')));assert.equal(reset.preset,'original');assert.equal((await poll(a)).visual,null);
 const ready=await responseJson(await req(a,action(reset,'large-contrast')));assert.equal(ready.preset,'large-contrast');
 const before=await rows(db,'SELECT * FROM managed_obs_visual_presets ORDER BY site_id');
 const existingEvent=await db.prepare("INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms) VALUES(?,'main','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','raid',?,?)").bind(a.site,Date.now()-1,Date.now()+30000).run();assert.equal(existingEvent.meta.changes,1);
 const unchangedEvents=await rows(db,'SELECT * FROM chatbot_overlay_events');
 await db.prepare("CREATE TRIGGER unexpected_obs_visual BEFORE UPDATE ON managed_obs_visual_presets BEGIN SELECT 1; END").run();
 assert.equal((await req(a)).status,503);assert.equal((await req(a,action(ready,'compact-contrast'))).status,409);
 const drift=await poll(a);assert.equal(drift.visual,null);assert.deepEqual(drift.settings,orig.settings);assert.equal(drift.events.length,1);assert.equal(drift.events[0].kind,"raid");
 await db.prepare("DROP TRIGGER unexpected_obs_visual").run();
 assert.deepEqual(await rows(db,'SELECT * FROM managed_obs_visual_presets ORDER BY site_id'),before);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_settings'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_overlay_events'),unchangedEvents);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('managed guided readiness and appearance authenticated actual Worker assets and synthetic admin route',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);throw Error('provider must never be reached');},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE},req=>{
  const path=new URL(req.url).pathname;assets.push(path);
  if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|admin-chatbot(?:-presets|-moderation-review)?\.js|admin-chatbot-moderation-review\.css|assets\/admin-(?:managed-obs-visual|chatbot-stream-readiness|chatbot-command-flow|tenant-chatbot|managed-obs-token|managed-provider-source|overlay-alert-preview)\.js)$/.test(path))return new Response('Not found',{status:404});
  return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript'}});
 });t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 for(const [tenant,path,asset] of [[a,'/admin/chatbot','/admin-chatbot.html'],[b,'/admin/chatbot','/admin-tenant-chatbot.html'],[a,'/admin/community','/admin-community.html']]){
  const response=await dispatch(tenant,path),html=await response.text();assert.equal(response.status,200,html.slice(0,200));assert.equal(assets.at(-1),asset);assert.match(response.headers.get('cache-control')??'',/no-store/);
  assert.match(html,/admin-managed-obs-visual\.js\?v=2-workspace/);assert.match(html,/admin-chatbot-stream-readiness\.js\?v=4-native-readiness/);
  if(tenant===b){assert.match(html,/id="bot-overlays-panel"/);assert.match(html,/id="bot-events-panel"/);}
  if(path==='/admin/chatbot'){assert.match(html,/id="twitch-starter-pack"/);assert.match(html,/id="twitch-starter-locale"/);const host=tenant===a?'/admin-chatbot.js?v=reward-status-20261229':'/assets/admin-tenant-chatbot.js?v=reward-status-20261229';assert.ok(html.includes(host));assert.match(html,/admin-chatbot-command-flow\.js\?v=6-native-readiness/);const streamBuilder=await dispatch(tenant,'/assets/admin-chatbot-command-flow.js?v=6-native-readiness');assert.equal(streamBuilder.status,200);assert.match(await streamBuilder.text(),/managed-stream-flow-readiness-check/);const h=await dispatch(tenant,host);assert.equal(h.status,200);assert.match(await h.text(),/admin-chatbot-presets\.js\?v=4-session/);const module=await dispatch(tenant,'/admin-chatbot-presets.js?v=4-session');assert.equal(module.status,200);assert.match(await module.text(),/catalogueOptions/);assert.match(html,/admin-chatbot-moderation-review\.js\?v=1/);assert.match(html,/admin-chatbot-moderation-review\.css\?v=1/);for(const ext of ['js','css']){const result=await dispatch(tenant,'/admin-chatbot-moderation-review.'+ext+'?v=1');assert.equal(result.status,200);assert.match(await result.text(),ext==='js'?/ChatbotManagedModerationReview/:/managed-moderation-review/);}}
  for(const [js,host,v] of [['admin-managed-obs-visual','bot-overlays-panel','2-workspace'],['admin-chatbot-stream-readiness','bot-health-panel','4-native-readiness'],['admin-managed-obs-token','bot-overlays-panel','2-workspace'],['admin-managed-provider-source','bot-events-panel','4-workspace'],['admin-overlay-alert-preview','bot-overlays-panel','2-workspace']]){assert.ok(html.includes(js+'.js?v='+v));const r=await dispatch(tenant,'/assets/'+js+'.js?v='+v);assert.equal(r.status,200);assert.match(await r.text(),new RegExp('getElementById\\("'+host+'"\\)'));}
 }
 assert.equal((await dispatch(a,'/admin/chatbot',null)).status,302);assert.notEqual((await dispatch(b,'/admin/chatbot',a.token)).status,200);
 const before=await rows(db,'SELECT site_id,draft_revision,draft_json,active_revision,active_json,paused FROM chatbot_configs ORDER BY site_id');
 const reviewWindow={};(await import('node:vm')).runInNewContext(readFileSync(new URL('../public/admin-chatbot-moderation-review.js',import.meta.url),'utf8'),{window:reviewWindow});
 const diagnostics='/api/admin/chatbot/managed-moderation-diagnostics';
 for(const tenant of [a,b]){const result=await dispatch(tenant,diagnostics);assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');const reviewed=reviewWindow.ChatbotManagedModerationReview.review(await result.json());assert.ok(reviewed);assert.equal(reviewed.code,'ready');}
 assert.ok([401,403,404].includes((await dispatch(b,diagnostics,a.token)).status));assert.equal((await dispatch(a,diagnostics+'?site=other')).status,404);
 const body=tenant=>({revision:1,draft:{...structuredClone(emptyDraft),commands:[{id:'sample-command',trigger:'hello',template:'Fixture '+tenant.suffix,enabled:true}]},text:'!hello',badges:[],liveStatus:'unknown'});
 for(const tenant of [a,b]){const result=await responseJson(await admin(mf,tenant,'simulate',body(tenant)));assert(result.data.simulationOnly);assert.equal(result.data.command.status,'ready');assert.equal(result.data.command.intent.message,'Fixture '+tenant.suffix);}
 assert.ok([401,403].includes((await admin(mf,a,'simulate',body(a),{token:b.token})).status));
 assert.ok([401,403].includes((await admin(mf,b,'simulate',body(b),{headerOrigin:a.origin})).status));
 assert.deepEqual(await rows(db,'SELECT site_id,draft_revision,draft_json,active_revision,active_json,paused FROM chatbot_configs ORDER BY site_id'),before);assert.deepEqual(outbound,[]);
});

test('P1.1 actual authenticated Worker community queue, giveaway, lifecycle and maintenance GET projections and shared assets',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async req=>{outbound.push(req.url);throw Error('provider must never be reached');},{TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY:'enabled',TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY:'enabled',TWITCH_MANAGED_BOT_GIVEAWAY_READY:'enabled',COMMUNITY_GIVEAWAYS_ENABLED:'enabled'},req=>{const path=new URL(req.url).pathname;assets.push(path);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-chatbot(?:-community)?\.js|assets\/admin-(?:tenant-chatbot\.js|chatbot-community-review\.css))$/u.test(path))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0100_community_queue_maintenance_audit'));const [a,b]=tenants,now=Date.now();await db.prepare("UPDATE community_entries SET login='same_login' WHERE participant_id='300'").run();await db.prepare("UPDATE community_entries SET login='next_a' WHERE participant_id='301'").run();
 for(const tenant of [a,b]){const round='free-'+tenant.suffix;await db.prepare("INSERT INTO community_rounds VALUES(?,?,'giveaway',0,?,'never expose rules','open',?,'fixture',?,?,NULL)").bind(round,tenant.site,'Own free '+tenant.suffix,now-30000,now-20000,now+600000).run();await db.prepare("INSERT INTO community_round_options VALUES(?,500,'all')").bind(round).run();}
 const {projectCommunityTarget,projectCommunityLifecycle,projectCommunityMaintenance,previewCommunityQueue}=await import('../public/admin-chatbot-community.js');
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 const tables=['community_rounds','community_entries','community_queue_maintenance_audit','chatbot_configs'];const before=await Promise.all(tables.map(table=>rows(db,'SELECT * FROM '+table+' ORDER BY 1')));
 for(const tenant of [a,b]){const r=await dispatch(tenant,'/admin/chatbot');assert.equal(r.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');const html=await r.text();assert.match(html,/admin-chatbot-community-review\.css\?v=1/);const host=tenant===a?'/admin-chatbot.js?v=reward-status-20261229':'/assets/admin-tenant-chatbot.js?v=reward-status-20261229';assert.ok(html.includes(host));assert.match(await (await dispatch(tenant,host)).text(),/admin-chatbot-community\.js\?v=9-community-review/);for(const path of ['/admin-chatbot-community.js?v=9-community-review','/assets/admin-chatbot-community-review.css?v=1']){const res=await dispatch(tenant,path);assert.equal(res.status,200);assert.match(await res.text(),path.includes('.js?')?/projectCommunityLifecycle/:/community-review-summary/);}
  const read=async action=>{const result=await dispatch(tenant,'/api/admin/chatbot/'+action);assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');return (await result.json()).data;};
  const queue=projectCommunityTarget(await read('community-queue-targets'),'game'),giveaway=projectCommunityTarget(await read('community-giveaway-targets'),'giveaway'),life=projectCommunityLifecycle(await read('community-queue-lifecycle')),maint=projectCommunityMaintenance(await read('community-queue-maintenance'));
  for(const p of [queue,giveaway,life,maint]){assert.ok(p?.target,JSON.stringify(p));assert.equal(p.target.channelId,tenant.channel);assert.doesNotMatch(JSON.stringify(p),/never expose rules|secret rules|connection-[ab]|operator_access|token/);}
  assert.equal(queue.target.roundId,'round-'+tenant.suffix);assert.equal(giveaway.target.roundId,'free-'+tenant.suffix);assert.equal(life.target.roundId,queue.target.roundId);assert.equal(maint.target.roundId,queue.target.roundId);const preview=previewCommunityQueue(emptyDraft,giveaway.target,'giveaway');assert.ok(preview.ok&&preview.rows.every(r=>!r.command.enabled&&!r.command.publicListed&&r.command.pointsCost===0));
 }
 assert.equal((await dispatch(a,'/admin/chatbot',null)).status,302);assert.notEqual((await dispatch(b,'/admin/chatbot',a.token)).status,200);for(const action of ['community-queue-targets','community-giveaway-targets','community-queue-lifecycle','community-queue-maintenance']){assert.ok([401,403,404].includes((await dispatch(b,'/api/admin/chatbot/'+action,a.token)).status));assert.ok([403,404].includes((await dispatch(a,'/api/admin/chatbot/'+action+'?site=other')).status));}
 assert.deepEqual(await Promise.all(tables.map(table=>rows(db,'SELECT * FROM '+table+' ORDER BY 1'))),before);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(outbound,[]);
});

test('P1.2 actual authenticated Worker serves shared timer editor and tenant-scoped compiler schedule preview without writes',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);throw Error('provider must never be reached');},{},req=>{const path=new URL(req.url).pathname;assets.push(path);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-chatbot(?:-timer-authoring|-presets)?\.js|assets\/admin-(?:tenant-chatbot|chatbot-timer-preview)\.js)$/u.test(path))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;const before=await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id');
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 for(const tenant of [a,b]){const html=await dispatch(tenant,'/admin/chatbot');assert.equal(html.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');const text=await html.text();assert.match(text,/admin-chatbot-timer-authoring\.js\?v=3-session/);assert.match(text,/admin-chatbot-timer-preview\.js\?v=2/);const asset=await dispatch(tenant,'/admin-chatbot-timer-authoring.js?v=3-session');assert.equal(asset.status,200);assert.match(await asset.text(),/window\.ChatbotTimerAuthoring/);}
 const body=tenant=>({revision:1,draft:{...structuredClone(emptyDraft),timers:[{id:'sample-timer',enabled:false,timezone:'Europe/Budapest',schedule:{kind:'weekly',weekdays:[0,6],minuteOfDay:150},livePolicy:'live-only',titleEquals:'Own '+tenant.suffix,rotation:{mode:'weighted',items:[{id:'item-a',kind:'text',value:'Private '+tenant.suffix,weight:3},{id:'item-b',kind:'text',value:'Second '+tenant.suffix,weight:1}]}}]},text:'!timerschedulepreview',badges:[],liveStatus:'unknown',timerPreviewPage:0});
 for(const tenant of [a,b]){const result=await responseJson(await admin(mf,tenant,'simulate',body(tenant)));assert.equal(result.data.simulationOnly,true);const p=result.data.timerSchedulePreview;assert.equal(p.ok,true);assert.equal(p.timers.length,1);assert.equal(p.timers[0].id,'sample-timer');assert.equal(p.timers[0].timezone,'Europe/Budapest');assert.equal(p.timers[0].enabled,false);}
 for(const tenant of [a,b]){
  const asset=await dispatch(tenant,'/admin-chatbot-timer-authoring.js?v=3-session');assert.equal(asset.status,200);const win={};runInNewContext(await asset.text(),{window:win,TextEncoder,structuredClone,Date,Intl});
  const starterAsset=await dispatch(tenant,'/admin-chatbot-presets.js?v=4-session');assert.equal(starterAsset.status,200);const starter=await import('data:text/javascript;base64,'+Buffer.from(await starterAsset.text()).toString('base64'));let n=0;const pack=win.ChatbotTimerAuthoring.previewSession(structuredClone(emptyDraft),'en',1,Date.now(),starter,()=>tenant.suffix+'-preset-'+ ++n);assert.equal(pack.commands.length,5);assert.ok(pack.commands.every(c=>!c.enabled));assert.ok(pack.ok);assert.equal(pack.timers.length,4);
  const input={revision:1,draft:pack.next,text:'!timerschedulepreview',badges:[],liveStatus:'unknown',timerPreviewPage:0};
  const result=await responseJson(await admin(mf,tenant,'simulate',input));assert.equal(result.data.simulationOnly,true);assert.equal(result.data.timerSchedulePreview.ok,true);assert.equal(result.data.timerSchedulePreview.timers.length,4);
  assert.deepEqual(result.data.timerSchedulePreview.timers.map(t=>t.id).sort(),Array.from(pack.timers,t=>t.id).sort());assert.ok(result.data.timerSchedulePreview.timers.every(t=>t.enabled===false));
  const other=tenant===a?b:a;assert.ok([401,403].includes((await admin(mf,tenant,'simulate',input,{token:other.token})).status));
 }
 assert.ok([401,403].includes((await admin(mf,a,'simulate',body(a),{token:b.token})).status));assert.ok([401,403].includes((await admin(mf,b,'simulate',body(b),{headerOrigin:a.origin})).status));const wrong=body(a);wrong.draft.timers[0].timezone='Not/Real';assert.ok([400,422].includes((await admin(mf,a,'simulate',wrong)).status));assert.deepEqual(await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id'),before);assert.deepEqual(outbound,[]);
});

test('P1.2 timer comparison actual authenticated Worker GET: exact own stored release, bounded saved diff and no provider/write effect',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);throw Error('provider must never be reached');},{TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY:'enabled'},req=>{const path=new URL(req.url).pathname;assets.push(path);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-managed-bot-registration\.js)$/u.test(path))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,now=Date.now()-100;
 for(const x of tenants){const r=await db.prepare('SELECT * FROM twitch_managed_bot_registrations WHERE site_id=? AND state=\'verified\'').bind(x.site).first();assert.ok(r);const timer={id:'own-'+x.suffix,enabled:true,timezone:'UTC',schedule:{kind:'interval',anchorAt:now-60000,intervalSeconds:600},rotation:{mode:'sequential',items:[{id:'one',kind:'text',value:'Private '+x.suffix}]}};const old=compileDraft({...structuredClone(emptyDraft),timers:[timer]},{siteId:x.site,channelId:x.channel,botUserId:'200'},1);assert.ok(old.ok);
  await db.prepare('INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,?,1,1,?,?,?,?,?,?,?,?,0,?,?)').bind(x.site,r.attempt_id,r.subscription_id,r.version,r.channel_connection_id,r.channel_user_id,r.channel_generation,r.operator_generation,r.bot_user_id,r.client_id,r.callback,JSON.stringify(old.commands),now,now).run();
  const active=old.draft.timers.map(t=>({...t,channelId:x.channel}));await db.prepare('INSERT INTO twitch_managed_chatbot_timer_activations VALUES(?,1,1,1,?,?,?,0,?,?)').bind(x.site,r.attempt_id,x.channel,JSON.stringify(active),now,now).run();
  const next=compileDraft({...structuredClone(emptyDraft),timers:[{...timer,timezone:'Europe/Budapest'}, {...timer,id:'new-'+x.suffix,enabled:false}]},{siteId:x.site,channelId:x.channel,botUserId:'200'},2);assert.ok(next.ok);await db.prepare('UPDATE chatbot_configs SET draft_revision=2,draft_json=? WHERE site_id=?').bind(JSON.stringify(next.draft),x.site).run();}
 const tables=['chatbot_configs','twitch_managed_chatbot_command_activations','twitch_managed_chatbot_timer_activations','twitch_managed_chatbot_timer_states','twitch_managed_chatbot_timer_receipts'];const before=await Promise.all(tables.map(table=>rows(db,'SELECT * FROM '+table+' ORDER BY 1')));
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'}),path='/api/admin/chatbot/managed-timer-runtime';
 for(const x of tenants){const html=await dispatch(x,'/admin/chatbot');assert.equal(html.status,200);assert.equal(assets.at(-1),x===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');assert.match(await html.text(),/admin-managed-bot-registration\.js\?v=21-timer-compare/);const js=await dispatch(x,'/admin-managed-bot-registration.js?v=21-timer-compare');assert.equal(js.status,200);assert.match(await js.text(),/managed-timer-compare/);const response=await dispatch(x,path);assert.equal(response.headers.get('cache-control'),'no-store');const result=await responseJson(response);assert.equal(result.active,true,JSON.stringify(result));assert.equal(result.comparison.draftRevision,2);assert.equal(result.comparison.releaseRevision,1);assert.deepEqual(result.comparison.rows,[{id:'new-'+x.suffix,state:'disabled',fields:[],draftSupported:null},{id:'own-'+x.suffix,state:'modified',fields:['timezone'],draftSupported:true}]);assert.doesNotMatch(JSON.stringify(result),/Private|operator_access|tenant_access|connection-[ab]|sub-[ab]/);}
 assert.ok([401,403,404].includes((await dispatch(b,path,a.token)).status));assert.equal((await dispatch(a,path+'?site=other')).status,404);assert.equal((await dispatch(a,path,null)).status,401);assert.deepEqual(await Promise.all(tables.map(table=>rows(db,'SELECT * FROM '+table+' ORDER BY 1'))),before);assert.deepEqual(outbound,[]);
});

test('P1.2 FAQ batch actual authenticated Worker serves shared no-code preview asset and compiles own disabled literal drafts without writes',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);throw Error('provider must never be reached');},{},req=>{const path=new URL(req.url).pathname;assets.push(path);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-chatbot-(?:faq-batch|flow)\.js|assets\/admin-tenant-chatbot\.js)$/u.test(path))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;const before=await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id');const window={};(await import('node:vm')).runInNewContext(readFileSync(new URL('../public/admin-chatbot-faq-batch.js',import.meta.url),'utf8'),{window,crypto:globalThis.crypto,TextEncoder});const {plan}=window.ChatbotFaqBatch;
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 const body=tenant=>{const existing={schemaVersion:1,id:'own-'+tenant.suffix,enabled:false,trigger:{kind:'chat.keyword.any',reference:'árvíz | szabály'},entry:'one',nodes:[{id:'one',kind:'action',action:{kind:'chat.reply',text:'Own '+tenant.suffix}}],edges:[]};const draft={...structuredClone(emptyDraft),flows:[existing]};assert.throws(()=>plan(draft,[{keyword:'A\u0301rvíz',reply:'Collision'}]));const p=plan(draft,[{keyword:'ÚJ\u00a0KÉRDÉS',reply:'Szia {{user.display_name}}!'},{keyword:'discord',reply:'Own private '+tenant.suffix}]);assert.equal(p.candidates.length,2);assert.ok(p.candidates.every(x=>x.enabled===false));return {revision:1,draft:JSON.parse(JSON.stringify(p.next)),text:'új kérdés',badges:[],liveStatus:'unknown'};};
 for(const x of tenants){const html=await dispatch(x,'/admin/chatbot');assert.equal(html.status,200);assert.equal(assets.at(-1),x===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');const htmlText=await html.text();assert.match(htmlText,/admin-chatbot-faq-batch\.js\?v=1/);assert.match(htmlText,x===a?/admin-chatbot-flow\.js\?v=24-native-readiness/:/admin-tenant-chatbot\.js\?v=reward-status-20261229/);const js=await dispatch(x,'/admin-chatbot-faq-batch.js?v=1');assert.equal(js.status,200);assert.match(await js.text(),/window\.ChatbotFaqBatch/);const result=await responseJson(await admin(mf,x,'simulate',body(x)));assert.equal(result.data.simulationOnly,true);assert.ok(result.data.ok);}
 assert.ok([401,403].includes((await admin(mf,a,'simulate',body(a),{token:b.token})).status));assert.ok([401,403].includes((await admin(mf,b,'simulate',body(b),{headerOrigin:a.origin})).status));const wrong=body(a);wrong.draft.flows[1].trigger.reference='bad.*';assert.ok([400,422].includes((await admin(mf,a,'simulate',wrong)).status));assert.deepEqual(await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id'),before);assert.deepEqual(outbound,[]);
});

test('P1.4 focused flow simulation actual authenticated Worker serves shared reviewer and synthetic own plans without effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);throw Error('provider must never be reached');},{},req=>{const path=new URL(req.url).pathname;assets.push(path);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-chatbot-simulator\.js|admin-chatbot\.css)$/u.test(path))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+path,import.meta.url),'utf8'),{headers:{'Content-Type':path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;const before=await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id');const window={};(await import('node:vm')).runInNewContext(readFileSync(new URL('../public/admin-chatbot-simulator.js',import.meta.url),'utf8'),{window});const {reviewFlowResults}=window.ChatbotFlowSimulationReview;
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 const flow=(id,kind,action)=>({schemaVersion:1,id,enabled:false,trigger:{kind},entry:'act',nodes:[{id:'act',kind:'action',action}],edges:[]});
 const body=tenant=>({revision:1,draft:{...structuredClone(emptyDraft),flows:[flow('same-follow','channel.follow',{kind:'chat.reply',text:'Own '+tenant.suffix+' {{user.display_name}}'}),flow('same-stream','stream.online',{kind:'chat.reply',text:'Own stream '+tenant.suffix}),flow('same-raid','channel.raid',{kind:'chat.reply',text:'Raid {{event.viewer_count}}!'}),flow('same-counter','admin.manual',{kind:'counter.increment',delta:3,counterId:'fixture'})]},text:'!hello',badges:[],liveStatus:'unknown'});
 for(const tenant of [a,b]){
  const html=await dispatch(tenant,'/admin/chatbot');assert.equal(html.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');const htmlText=await html.text();assert.match(htmlText,/admin-chatbot-simulator\.js\?v=3-flow-review/);assert.match(htmlText,/admin-chatbot\.css\?v=31-timer-presets/);const js=await dispatch(tenant,'/admin-chatbot-simulator.js?v=3-flow-review');assert.equal(js.status,200);assert.match(await js.text(),/ChatbotFlowSimulationReview/);
  const input=body(tenant),r=(await responseJson(await admin(mf,tenant,'simulate',input))).data;assert.ok(r.simulationOnly);const reviewed=reviewFlowResults(input.draft,r,1,tenant===a);assert.ok(reviewed);assert.equal(reviewed.length,4);assert.equal(reviewed[0].source.managedObsSource,true);assert.equal(reviewed[0].source.privatePath,tenant===a?'first_site_provider':'provider_first_site_only');assert.equal(reviewed[1].source.managedNativeStream,'literal_shape');assert.equal(reviewed[2].plan.status,'blocked');assert.equal(reviewed[3].plan.intents[0].executable,false);assert.equal(reviewed[0].plan.intents[0].action.text,'Own '+tenant.suffix+' TesztNéző');
 }
 assert.ok([401,403].includes((await admin(mf,a,'simulate',body(a),{token:b.token})).status));assert.ok([401,403].includes((await admin(mf,b,'simulate',body(b),{headerOrigin:a.origin})).status));assert.deepEqual(await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id'),before);assert.deepEqual(outbound,[]);
});

test('P2.1 BR10 packed visual-choice audit actual Worker own sample and exact three authenticated mounts',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);throw Error('provider must never be reached');},{CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE},req=>{const p=new URL(req.url).pathname;assets.push(p);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-visual-choice\.js)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0115_community_visual_choice_audit'));const [a,b]=tenants,path='/api/admin/community/visual-choice';
 const dispatch=(tenant,path,token=tenant.token)=>mf.dispatchFetch(tenant.origin+path,{headers:token?{Cookie:'sanci9517_session='+token}:{},redirect:'manual'});
 for(const [x,p,h] of [[a,'/admin/chatbot','/admin-chatbot.html'],[b,'/admin/chatbot','/admin-tenant-chatbot.html'],[a,'/admin/community','/admin-community.html']]){const html=await dispatch(x,p);assert.equal(html.status,200);assert.equal(assets.at(-1),h);assert.match(await html.text(),/admin-community-visual-choice\.js\?v=2-review/);const js=await dispatch(x,'/assets/admin-community-visual-choice.js?v=2-review');assert.equal(js.status,200);assert.match(await js.text(),/validSample/);}
 assert.equal((await dispatch(b,'/admin/community')).status,403);assert.equal((await dispatch(a,path,null)).status,401);assert.ok([401,403].includes((await dispatch(a,path,b.token)).status));
 const read=async x=>{const r=await dispatch(x,path);assert.equal(r.headers.get('cache-control'),'no-store');const d=await responseJson(r);assert.deepEqual(Object.keys(d).sort(),['choices','code','context','sampledAt']);assert.ok(Number.isSafeInteger(d.sampledAt)&&d.sampledAt<=Date.now());return d;};
 const ar=await read(a),br=await read(b);assert.notEqual(ar.context,br.context);assert.deepEqual(ar.choices,[]);assert.deepEqual(br.choices,[]);
 const create=(x,context)=>mf.dispatchFetch(x.origin+path,{method:'POST',headers:{Cookie:'sanci9517_session='+x.token,Origin:x.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify({confirm:true,context,action:'select',requestId:'aaaaaaaa-aaaa-aaaa-aaaa-000000000003',plan:{title:'Private '+x.suffix,options:['A','B']}}),redirect:'manual'});
 const a1=(await responseJson(await create(a,ar.context))).choice,b1=(await responseJson(await create(b,br.context))).choice;
 // Seed exact same-time valid audit rows only inside the disposable fixture database, deliberately out of ID order.
 const clone=async(id,time)=>db.prepare("INSERT INTO community_visual_choice_audit SELECT site_id,?,actor_id,connection_id,channel_id,channel_generation,title,options_json,seed,options_digest,selected_index,? FROM community_visual_choice_audit WHERE site_id=? AND request_id=?").bind(id,time,a.site,a1.requestId).run();
 await clone('aaaaaaaa-aaaa-aaaa-aaaa-000000000002',a1.recordedAtMs);await clone('aaaaaaaa-aaaa-aaaa-aaaa-000000000001',a1.recordedAtMs);
 const own=await read(a);assert.deepEqual(own.choices.map(x=>x.requestId),['aaaaaaaa-aaaa-aaaa-aaaa-000000000001','aaaaaaaa-aaaa-aaaa-aaaa-000000000002',a1.requestId]);assert.deepEqual((await read(b)).choices,[b1]);assert.doesNotMatch(JSON.stringify(own),/actor_id|connection_id|channel_generation/);
 await clone('aaaaaaaa-aaaa-aaaa-aaaa-000000000004',Date.now()+600000);assert.equal((await dispatch(a,path)).status,503);assert.deepEqual((await read(b)).choices,[b1]);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await dispatch(b,path)).status,403);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger'),[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts'),[]);assert.deepEqual(outbound,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR09 own reward catalog sampled read actual Worker two Creators, matching history and authorization without modification',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{},req=>{const p=new URL(req.url).pathname;assets.push(p);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|assets\/admin-chatbot-reward-review\.js)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,now=Date.now()-4000;
 for(const tenant of [a,b])await db.prepare("INSERT INTO chatbot_reward_catalog VALUES(?,'same',1,?,'own description',25,1,5,0,NULL,NULL,?,?)").bind(tenant.site,'Own '+tenant.suffix,'admin-'+tenant.suffix,now).run();
 const before=await rows(db,'SELECT * FROM chatbot_reward_catalog ORDER BY site_id'),req=(tenant,action,body={},token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/reward-'+action,{method:'POST',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'},body:JSON.stringify(body),redirect:'manual'});
 for(const tenant of [a,b]){const html=await mf.dispatchFetch(tenant.origin+'/admin/chatbot',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});assert.equal(html.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');assert.match(await html.text(),/admin-chatbot-reward-review\.js\?v=1/);const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-chatbot-reward-review.js?v=1',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/ChatbotRewardReview/);const d=(await responseJson(await req(tenant,'list'))).data;assert.ok(Number.isSafeInteger(d.sampledAtMs)&&d.sampledAtMs<=Date.now());assert.equal(d.catalog.length,1);assert.equal(d.catalog[0].title,'Own '+tenant.suffix);assert.equal(d.catalog[0].claimed_stock,0);assert.deepEqual(d.redemptions,[]);const h=(await responseJson(await req(tenant,'history',{redemptionId:'absent'}))).data;assert.deepEqual(h.history,[]);assert.ok(Number.isSafeInteger(h.sampledAtMs));}
 assert.equal((await req(a,'list',{},b.token)).status,401);await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await req(b,'list')).status,403);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_reward_catalog ORDER BY site_id'),before);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_reward_redemptions'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_reward_history'),[]);assert.deepEqual(outbound,[]);
});

test('BR09 reward-status separate readiness gate actual Worker both authorized shells without provider effects',{skip:!bundle,timeout:60000},async t=>{
 const outbound=[],assets=[];const mf=worker(async r=>{outbound.push(r.url);return new Response(null,{status:500});},{},req=>{const p=new URL(req.url).pathname;assets.push(p);if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|assets\/admin-chatbot-reward-status\.js)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':'text/javascript'}});});t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants,req=(tenant,token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/status',{headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 for(const tenant of [a,b]){const html=await mf.dispatchFetch(tenant.origin+'/admin/chatbot',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});assert.equal(html.status,200);assert.equal(assets.at(-1),tenant===a?'/admin-chatbot.html':'/admin-tenant-chatbot.html');assert.match(await html.text(),/admin-chatbot-reward-status\.js\?v=2/);const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-chatbot-reward-status.js?v=2',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/SanciRewardStatusUI/);const d=(await responseJson(await req(tenant))).data.managedRewardStatus;assert.equal(d.source,'stored_managed_reward_status');assert.equal(d.stage,'gate_off');assert.equal(d.liveProviderCheck,false);assert.ok(Number.isSafeInteger(d.sampledAtMs)&&d.sampledAtMs<=Date.now());assert.doesNotMatch(JSON.stringify(d),/access_token|secret|channelUserId/);}
 assert.equal((await req(a,b.token)).status,401);await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();assert.equal((await req(b)).status,403);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_reward_redemptions'),[]);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_reward_history'),[]);assert.deepEqual(outbound,[]);
});
