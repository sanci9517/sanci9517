import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const reviewWindow={};
runInNewContext(readFileSync(new URL("../public/admin-chatbot-moderation-review.js",import.meta.url),"utf8"),{window:reviewWindow});
const reviewClient=d=>reviewWindow.ChatbotManagedModerationReview.review(d);
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {createManagedBotOperatorGrantStore} from "../src/core/twitch-managed-bot-operator-store.ts";
import {serializeManagedCommandConfig} from "../src/core/twitch-managed-bot-keyword-replies.ts";
import {compileDraft,emptyDraft} from "../src/core/chatbot-workspace.ts";
import {prepareManagedBotCommandNotification} from "../src/core/twitch-managed-bot-command-runtime.ts";
import {readCurrentManagedRegistration} from "../src/core/twitch-managed-bot-registration-store.ts";
import {deriveManagedTwitchEventSubSecret} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
import {readManagedModerationDiagnostics} from "../src/core/twitch-managed-bot-moderation-diagnostics.ts";
import {managedModerationReceiptNonce} from "../src/core/twitch-managed-bot-moderation-receipts.ts";
import {managedBotModerationDiagnosticsRoute,MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH} from "../src/routes/admin/managed-bot-moderation-diagnostics.ts";
import {hashSessionToken,hashTenantSessionToken,generateTenantSessionToken} from "../src/core/auth/session.ts";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const attemptId="a".repeat(32),activatedAt=now-1000,baseTime=now-5000;
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
const subscription={id:"sub-1",status:"enabled",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback}};
let seedCounter=0;
async function setup({active=true,command={},moderation=emptyDraft.moderation,timers=[]}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Creator','active'),('site-other','Other','active');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
  const moderationSQL=migration("0044_chatbot_automation");sqlite.exec(moderationSQL.slice(moderationSQL.indexOf("CREATE TABLE IF NOT EXISTS chatbot_moderation_events"),moderationSQL.indexOf("CREATE TABLE IF NOT EXISTS chatbot_flow_runs")));
  const reads=[],writes=[],queries=[]; const hooks={};
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{reads.push(sql);queries.push({sql,args});return stmt.get(...args)??null;},all:async()=>{reads.push(sql);queries.push({sql,args});await hooks.read?.(sql);return {results:stmt.all(...args)};},run:async()=>{writes.push(sql);await hooks.write?.(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>query(args)};
  }};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"runtime_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_USER_ID:"200"};
  const ciphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access");
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-default","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",null,null,null);
  sqlite.exec("ALTER TABLE site_twitch_connections ADD COLUMN broadcaster_login TEXT");
  sqlite.prepare("UPDATE site_twitch_connections SET broadcaster_login=?,last_validated_at=? WHERE site_id=?").run("creator",new Date(baseTime).toISOString(),"site-default");
  sqlite.prepare("INSERT INTO site_domains VALUES(?,?,?,?)").run("example.test","site-default","verified",new Date(baseTime).toISOString());
  sqlite.prepare("INSERT INTO site_domains VALUES(?,?,?,?)").run("other.test","site-other","verified",new Date(baseTime).toISOString());
  env.SITE_HOST_BINDINGS=JSON.stringify({"example.test":"site-default","other.test":"site-other"});
  for(const sql of migrations)sqlite.exec(sql);
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),baseTime);
  assert.equal(initial.code,"prepared");const r=initial.row;
  sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-default'").get().generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attemptId,"site-default","connection-a","100",generation,"1","200","client",callback,baseTime,baseTime+120000,baseTime);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(baseTime+1,attemptId);
  sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attemptId,"site-default","sub-1","challenge-delivery",2,baseTime+2,baseTime+2);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-1',updated_at_ms=? WHERE attempt_id=?").run(baseTime+3,attemptId);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(baseTime+4,attemptId);
  const compiled=compileDraft({...emptyDraft,moderation,timers,commands:[{id:"greet",trigger:"hello",aliases:["hi"],template:"Hello {{user.display_name}} {{args[0]}}",replyMode:"reply",...command}]},{siteId:"site-default",channelId:"100",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-default",JSON.stringify(compiled.draft),baseTime);
  if(active)sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-default",attemptId,"sub-1","connection-a","100",generation,"1","200","client",callback,serializeManagedCommandConfig(compiled.commands,[],compiled.moderation.rules.some(r=>r.enabled)?compiled.moderation:null),activatedAt,activatedAt);
  const registration=(await readCurrentManagedRegistration(DB,"site-default")).record;
  sqlite.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
  INSERT INTO users VALUES('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1);
  CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);`);
  for(const actor of ["admin","viewer"])sqlite.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken(actor),actor,"2999-01-01T00:00:00Z");
  return {sqlite,env,registration,reads,writes,queries,hooks};
}
async function request(registration,{messageId="msg-a",deliveryId="delivery-a",text="!hello world",userId="300",displayName="Viewer",when=now,sourceChannelId,callbackUrl=callback,sub="sub-1",secretOverride,badges=[]}={}){
  const secret=secretOverride??await deriveManagedTwitchEventSubSecret(root,registration),timestamp=new Date(when).toISOString();
  const body=JSON.stringify({subscription:{...subscription,id:sub},event:{broadcaster_user_id:"100",chatter_user_id:userId,chatter_user_name:displayName,chatter_user_login:"viewer",message_id:messageId,message:{text},badges:badges.map(set_id=>({set_id,id:"1",info:""})),...(sourceChannelId===undefined?{}:{source_broadcaster_user_id:sourceChannelId})}});
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(deliveryId+timestamp+body))).toString("hex");
  return new Request(callbackUrl,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":deliveryId,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body});
}
const SITE='site-default',DAY=86400000;
const policy={mode:'dry-run',allowUserIds:['401'],rules:[
 {id:'phrase',kind:'phrase',terms:['private phrase'],action:{kind:'warn'}},
 {id:'duplicate',kind:'duplicate',minMessages:2,windowSeconds:30,action:{kind:'delete'}},
 {id:'flood',kind:'flood',minMessages:3,windowSeconds:30,action:{kind:'timeout',durationSeconds:30}},
 {id:'disabled',enabled:false,kind:'long',maxCharacters:1,action:{kind:'ban'}}]};
async function fixture(t){
 const f=await setup({moderation:policy});t.after(()=>f.sqlite.close());
 const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error('provider requests forbidden')};t.after(()=>globalThis.fetch=old);
 return f;
}
const signed=async(f,id,text='private phrase text',at=now,opts={})=>prepareManagedBotCommandNotification(f.env,SITE,await request(f.registration,{messageId:id,deliveryId:`delivery-${id}`,text,when:at,...opts}),at);
function seed(f,{version=1,revision=1,id='seed',status='allow',at=now-DAY,rule=null,action=null,matches=0,site=SITE,nonce=managedModerationReceiptNonce(version)}={}){
 f.sqlite.prepare('INSERT INTO chatbot_moderation_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(site,`message-${id}`,`delivery-${id}`,revision,'a'.repeat(64),'b'.repeat(64),at,rule,matches,action,status,nonce);
}
test('authentic dry-run counts strongest selected rules only, no provider effects, excludes old/private and other site receipts',async t=>{
 const f=await fixture(t);
 await signed(f,'phrase');await signed(f,'dup','private phrase text',now+1000);await signed(f,'flood','different',now+2000);
 await signed(f,'allow','no match',now+3000,{userId:'402'});
 await signed(f,'allowlisted','private phrase text',now+3000,{userId:'401'});await signed(f,'moderator','private phrase text',now+3000,{badges:['moderator']});
 const rec=f.sqlite.prepare('SELECT * FROM chatbot_moderation_events ORDER BY received_at').all();
 assert.deepEqual(rec.map(r=>r.status),['dry_run','dry_run','dry_run','allow']);
 assert.ok(rec.every(r=>/^managed-v1:0000000000000001:[a-f0-9-]{36}$/.test(r.nonce)));
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM twitch_managed_chatbot_command_receipts').get().n,0);
 assert.doesNotMatch(JSON.stringify(rec),/private phrase|different|Viewer|"300"|operator_access/);
 // Old managed and private receipts are deliberately unattributed, even if
 // revision/rule names match; another tenant never contributes to quota.
 seed(f,{id:'legacy',status:'dry_run',at:now,rule:'phrase',action:'warn',matches:1,nonce:crypto.randomUUID()});
 seed(f,{id:'private',status:'executed',at:now,rule:'private-rule',action:'delete',matches:1,nonce:crypto.randomUUID()});
 seed(f,{id:'other',site:'site-other',at:now});
 const before=f.writes.length,d=await readManagedModerationDiagnostics(f.env,SITE,now+4000);
 assert.equal(f.writes.length,before);assert.equal(d.code,'ready');assert.equal(d.runtimeGate,'ready');
 assert.ok(reviewClient(d),JSON.stringify(d));assert.equal(d.complete,true);assert.equal(d.sampledRows,6);assert.equal(d.unclassifiedRows,2);assert.equal(d.futureRows,0);
 assert.deepEqual(d.windows.last24h,{total:4,allow:1,dryRun:3,cancelled:0,pendingRecent:0,pendingStale:0,proposals:{warn:1,delete:1,timeout:1,ban:0}});
 assert.deepEqual(d.storedActivation.rules.map(r=>[r.id,r.kind,r.selectedLast24h,r.selectedLast48h]),[['phrase','phrase',1,1],['duplicate','duplicate',1,1],['flood','flood',1,1]]);
 assert.equal(d.storedActivation.policyMode,'dry-run');assert.deepEqual(d.releases.map(r=>[r.activationVersion,r.draftRevision,r.windows.last24h.total]),[[1,1,4]]);
 assert.deepEqual(d.sharedSamplingQuota,{lastMinute:{used:6,limit:100,remaining:94},last24h:{used:6,limit:600,remaining:594}});
 assert.equal(d.enforcement.available,false);assert.equal(d.enforcement.automaticBanAvailable,false);assert.equal(d.enforcement.missingOperatorScopes.length,4);
 assert.doesNotMatch(JSON.stringify(d),/private phrase|private-rule|different|Viewer|"300"|operator_access|site-other|site-default|managed-v1|delivery-|message-|"401"/);
 const query=f.queries.findLast(q=>q.sql.startsWith('WITH recent AS MATERIALIZED')),plan=f.sqlite.prepare('EXPLAIN QUERY PLAN '+query.sql).all(...query.args);
 assert.ok(plan.some(p=>p.detail.includes('chatbot_mod_budget')));assert.ok(query.sql.includes('LIMIT 4001'));
});
test('same revision across activation releases never mixes selected-rule counts; rolling boundaries and pending ages are explicit',async t=>{
 const f=await fixture(t);
 seed(f,{id:'first',at:now-DAY,status:'dry_run',rule:'phrase',action:'warn',matches:1});
 f.sqlite.prepare('UPDATE twitch_managed_chatbot_command_activations SET activation_version=2,activated_at_ms=?,updated_at_ms=? WHERE site_id=?').run(now-1,now-1,SITE);
 seed(f,{id:'second',version:2,at:now,status:'dry_run',rule:'duplicate',action:'delete',matches:2});
 seed(f,{id:'boundary48',at:now-2*DAY});seed(f,{id:'old',at:now-2*DAY-1});
 seed(f,{id:'recent',version:2,at:now-60000,status:'pending'});
 seed(f,{id:'stale',version:2,at:now-60001,status:'pending'});
 seed(f,{id:'cancelled',version:2,at:now-1000,status:'cancelled'});
 const d=await readManagedModerationDiagnostics(f.env,SITE,now);
 assert.ok(reviewClient(d),JSON.stringify(d));assert.equal(d.code,'ready');assert.equal(d.windows.last24h.total,5);assert.equal(d.windows.last48h.total,6);
 assert.equal(d.windows.last24h.pendingStale,1);assert.equal(d.windows.last24h.pendingRecent,1);assert.equal(d.windows.last24h.cancelled,1);
 assert.deepEqual(d.releases.map(r=>[r.activationVersion,r.draftRevision,r.windows.last48h.total]),[[2,1,4],[1,1,2]]);
 assert.deepEqual(d.storedActivation.rules.map(r=>r.selectedLast48h),[0,1,0]);
 assert.equal(d.sharedSamplingQuota.lastMinute.used,3);assert.equal(d.sharedSamplingQuota.last24h.used,5);
});
test('history failure and stale finalization leave a deduplicating cancelled receipt with no digests',async t=>{
 const f=await fixture(t);
 f.hooks.read=sql=>{if(sql.includes('SELECT h.message_id'))throw Error('mock history failure');};
 await signed(f,'failed-history');
 delete f.hooks.read;
 const row=()=>f.sqlite.prepare('SELECT * FROM chatbot_moderation_events ORDER BY received_at').all();
 assert.equal(row()[0].status,'cancelled');assert.equal(row()[0].user_key,null);assert.equal(row()[0].body_digest,null);
 // Replayed delivery cannot recreate the scrubbed observation.
 await signed(f,'failed-history');assert.equal(row().length,1);
 await signed(f,'healthy','private phrase text',now+1000);assert.equal(row()[1].rule_id,'phrase');
 f.hooks.write=sql=>{if(sql.includes('SET status=?,rule_id=?')){
  f.sqlite.prepare('UPDATE twitch_managed_chatbot_command_activations SET activation_version=2,paused=1,updated_at_ms=? WHERE site_id=?').run(now+2000,SITE);
 }};
 await signed(f,'raced','private phrase text',now+2000);
 assert.equal(row()[2].status,'cancelled');assert.equal(row()[2].user_key,null);assert.equal(row()[2].body_digest,null);
 const d=await readManagedModerationDiagnostics(f.env,SITE,now+3000);
 assert.equal(d.code,'ready');assert.equal(d.windows.last24h.cancelled,2);assert.equal(d.windows.last24h.dryRun,1);
 assert.equal(d.storedActivation.paused,true);assert.equal(d.storedActivation.activationVersion,2);
});
test('uncertain pending row is never used as flood/duplicate history',async t=>{
 const f=await fixture(t);
 f.hooks.write=sql=>{if(sql.includes('SET status=?,rule_id=?')||sql.includes("SET status='cancelled'"))throw Error('mock failed finalization and cancellation');};
 await signed(f,'pending');delete f.hooks.write;
 await signed(f,'healthy','private phrase text',now+1000);
 assert.deepEqual(f.sqlite.prepare('SELECT status,rule_id FROM chatbot_moderation_events ORDER BY received_at').all().map(r=>[r.status,r.rule_id]),[['pending',null],['dry_run','phrase']]);
 const d=await readManagedModerationDiagnostics(f.env,SITE,now+61000);
 assert.equal(d.windows.last24h.pendingStale,1);assert.equal(d.windows.last24h.dryRun,1);
});
test('future and bounded-overflow data never claim an exact remaining sample budget',async t=>{
 const f=await fixture(t);
 seed(f,{id:'future',at:now+1});seed(f,{id:'old-private',at:now,nonce:'managed-v1:0000000000000001:'+'-'.repeat(36)});
 let d=await readManagedModerationDiagnostics(f.env,SITE,now);
 assert.equal(d.code,'ready');assert.equal(d.complete,false);assert.equal(d.futureRows,1);assert.equal(d.unclassifiedRows,1);
 assert.equal(d.windows.last24h.total,0);assert.equal(d.sharedSamplingQuota.last24h.remaining,null);
 f.sqlite.exec('BEGIN');try{for(let i=0;i<4005;i++)seed(f,{id:`many-${i}`,at:now-100-i});f.sqlite.exec('COMMIT');}catch(e){f.sqlite.exec('ROLLBACK');throw e;}
 d=await readManagedModerationDiagnostics(f.env,SITE,now);
 assert.equal(d.code,'ready');assert.equal(d.complete,false);assert.equal(d.sampledRows,4001);assert.equal(d.sharedSamplingQuota.lastMinute.remaining,null);
});
test('admin GET is tenant fenced, non-cacheable, exact route and read-only; disabled and unavailable paths are honest',async t=>{
 const f=await fixture(t),call=(actor='admin',method='GET',url='https://example.test'+MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH,site=SITE)=>managedBotModerationDiagnosticsRoute(new Request(url,{method,headers:actor?{Cookie:'sanci9517_session='+actor}:{}}),f.env,site);
 assert.equal((await call('')).status,401);assert.equal((await call('viewer')).status,403);assert.equal((await call('admin','POST')).status,405);
 assert.equal((await call('admin','GET','http://example.test'+MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH)).status,404);
 assert.equal((await call('admin','GET','https://example.test'+MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH+'?site=other')).status,404);
 assert.equal((await call('admin','GET',undefined,'site-other')).status,404);
 const r=await call();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal((await r.json()).code,'ready');
 f.env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY='disabled';assert.equal((await readManagedModerationDiagnostics(f.env,SITE,now)).runtimeGate,'disabled');
 delete f.env.TWITCH_MANAGED_BOT_SCHEMA_READY;const before=f.queries.length;
 assert.equal((await readManagedModerationDiagnostics(f.env,SITE,now)).code,'disabled');assert.equal(f.queries.length,before);
 assert.equal((await readManagedModerationDiagnostics(f.env,'invalid/site',now)).code,'invalid');
 f.env.TWITCH_MANAGED_BOT_SCHEMA_READY='enabled';f.sqlite.exec('DROP TABLE chatbot_moderation_events');assert.equal((await call()).status,503);
});
test('shared legacy/private receipts consume managed observer sample caps without being misattributed',async t=>{
 const f=await fixture(t);
 // The observer's exact per-site minute cap includes all ledger rows, even
 // those written by the old observer/private mode. Nothing counts as a send.
 for(let i=0;i<99;i++)seed(f,{id:`minute-${i}`,at:now-1000,nonce:crypto.randomUUID()});
 await signed(f,'last-minute');await signed(f,'minute-cap','private phrase text',now+1000);
 let d=await readManagedModerationDiagnostics(f.env,SITE,now+1000);
 assert.equal(d.windows.last24h.total,1);assert.equal(d.unclassifiedRows,99);
 assert.deepEqual(d.sharedSamplingQuota.lastMinute,{used:100,limit:100,remaining:0});
 // Older rows count toward day but not minute. After 500 more receipts,
 // a new source event cannot enter a fresh-minute observer budget.
 for(let i=0;i<500;i++)seed(f,{id:`day-${i}`,at:now-3600000,nonce:crypto.randomUUID()});
 await signed(f,'day-cap','private phrase text',now+61000);
 d=await readManagedModerationDiagnostics(f.env,SITE,now+61000);
 assert.equal(d.windows.last24h.total,1);assert.equal(d.sharedSamplingQuota.lastMinute.remaining,100);
 assert.deepEqual(d.sharedSamplingQuota.last24h,{used:600,limit:600,remaining:0});
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM chatbot_moderation_events').get().n,600);
});
test('release history cap reports omitted releases; invalid tagged state fails closed without leaking data',async t=>{
 const f=await fixture(t);
 for(let i=1;i<=25;i++)seed(f,{version:i,id:`release-${i}`,at:now-1000});
 let d=await readManagedModerationDiagnostics(f.env,SITE,now);
 assert.equal(d.code,'ready');assert.equal(d.windows.last48h.total,25);assert.equal(d.releases.length,20);assert.equal(d.omittedReleases,5);
 assert.deepEqual(d.releases.map(r=>r.activationVersion),Array.from({length:20},(_,i)=>25-i));
 seed(f,{version:1,id:'invalid',at:now,status:'executed',rule:'private-unknown',action:'delete',matches:1});
 d=await readManagedModerationDiagnostics(f.env,SITE,now);
 assert.equal(d.code,'storage_unavailable');assert.equal(d.complete,false);assert.equal(d.windows,null);
 assert.doesNotMatch(JSON.stringify(d),/private-unknown|message-invalid|delivery-invalid/);
});
test('enhanced operator profile is redacted readiness only; generation change fences the existing signed runtime',async t=>{
 const f=await fixture(t);await signed(f,'before-profile');
 const store=createManagedBotOperatorGrantStore(f.env.DB),previous=await store.read();
 const enhanced=[...operator.scopes,'user:read:moderated_channels','moderator:manage:warnings','moderator:manage:chat_messages','moderator:manage:banned_users'];
 const prepared=await prepareReplacementManagedBotGrant(f.env,previous,'upgrade_access','upgrade_refresh',async()=>Response.json({...operator,scopes:enhanced}),now+1000,'moderation');
 assert.equal(prepared.code,'prepared');assert.equal(await store.compareAndSwapExact(previous,prepared.row),true);
 const d=await readManagedModerationDiagnostics(f.env,SITE,now+1000);
 assert.equal(d.code,'ready');assert.equal(d.enforcement.operatorGrantProfile,'moderation');assert.equal(d.enforcement.operatorGrantReady,true);
 assert.deepEqual(d.enforcement.missingOperatorScopes,[]);assert.equal(d.enforcement.available,false);assert.equal(d.enforcement.automaticBanAvailable,false);
 assert.doesNotMatch(JSON.stringify(d),/upgrade_access|upgrade_refresh|operator_access|operator_refresh/);
 // The old release is still stored but the operator epoch changed. A fresh
 // matching signed notification cannot enter the old active moderation lane.
 await signed(f,'stale-profile','private phrase text',now+2000);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM chatbot_moderation_events').get().n,1);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM twitch_managed_chatbot_command_receipts').get().n,0);
 const stale=await readManagedModerationDiagnostics(f.env,SITE,now+3601000);
 assert.equal(stale.enforcement.operatorGrantProfile,'moderation');assert.equal(stale.enforcement.operatorGrantReady,false);assert.equal(stale.enforcement.available,false);
});

test("tenant diagnostics require active host-bound admin membership; colliding receipt IDs do not expose another site's sample",async t=>{
 const f=await fixture(t); const path=MANAGED_MODERATION_DIAGNOSTICS_ADMIN_PATH;
 f.sqlite.exec(`CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
  INSERT INTO site_memberships VALUES('admin','site-default','admin','active'),('viewer','site-other','admin','active');`);
 Object.assign(f.env,{SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const a=generateTenantSessionToken(),b=generateTenantSessionToken();
 for(const [token,user,site,url] of [[a,"admin",SITE,"https://example.test"],[b,"viewer","site-other","https://other.test"]]){
  const h=await hashTenantSessionToken(token,site,new Request(url+path));f.sqlite.prepare("INSERT INTO sessions VALUES(?,?,?)").run(h,user,"2999-01-01T00:00:00Z");
 }
 const call=(token,origin,site)=>managedBotModerationDiagnosticsRoute(new Request(origin+path,{headers:{Cookie:"sanci9517_session="+token}}),f.env,site);
 const at=Date.now()-1;
 seed(f,{id:"collide",site:SITE,at});seed(f,{id:"collide",site:"site-other",at});seed(f,{id:"second-only",site:"site-other",at});
 let r=await call(a,"https://example.test",SITE);assert.equal(r.status,200);assert.equal((await r.json()).sampledRows,1);
 r=await call(b,"https://other.test","site-other");assert.equal(r.status,200);assert.equal((await r.json()).sampledRows,2);
 assert.equal((await call(a,"https://other.test","site-other")).status,401);
 assert.equal((await call(b,"https://example.test",SITE)).status,401);
 const alternate=generateTenantSessionToken(),bHash=await hashTenantSessionToken(b,"site-other",new Request("https://other.test")),alternateHash=await hashTenantSessionToken(alternate,"site-other",new Request("https://other.test"));
 f.sqlite.prepare("INSERT INTO sessions VALUES(?,?,?)").run(alternateHash,"viewer","2999-01-01T00:00:00Z");
 const db=f.env.DB;
 const afterAggregate=effect=>{f.env.DB={...db,prepare(sql){const stmt=db.prepare(sql);if(!sql.startsWith("WITH recent AS MATERIALIZED"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,all:async()=>{const result=await bound.all();effect();return result;}};}};
 }}};
 afterAggregate(()=>f.sqlite.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?").run(new Date(Date.now()-1000).toISOString(),bHash));
 r=await call(b,"https://other.test","site-other");assert.equal(r.status,403);assert.equal(await r.text(),"");f.env.DB=db;
 assert.equal((await (await call(alternate,"https://other.test","site-other")).json()).sampledRows,2);
 f.sqlite.prepare("UPDATE sessions SET expires_at='2999-01-01T00:00:00Z' WHERE token_hash=?").run(bHash);
 afterAggregate(()=>f.sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other'"));
 r=await call(b,"https://other.test","site-other");assert.equal(r.status,403);assert.equal(await r.text(),"");f.env.DB=db;
 f.sqlite.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-other'");
 // Host policy races must suppress private diagnostics with the same
 // still-valid cookie and admin role.
 afterAggregate(()=>f.sqlite.exec("UPDATE site_domains SET status='revoked' WHERE hostname='other.test'"));
 r=await call(b,"https://other.test","site-other");assert.equal(r.status,403);assert.equal(await r.text(),"");f.env.DB=db;
 assert.equal((await (await call(a,"https://example.test",SITE)).json()).sampledRows,1);
 f.sqlite.exec("UPDATE site_domains SET status='verified' WHERE hostname='other.test'");
 const bindings=f.env.SITE_HOST_BINDINGS;
 afterAggregate(()=>{f.env.SITE_HOST_BINDINGS=JSON.stringify({"other.test":SITE});});
 r=await call(b,"https://other.test","site-other");assert.equal(r.status,403);assert.equal(await r.text(),"");f.env.DB=db;f.env.SITE_HOST_BINDINGS=bindings;
 assert.equal((await (await call(a,"https://example.test",SITE)).json()).sampledRows,1);
 f.sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other'");
 assert.equal((await call(b,"https://other.test","site-other")).status,403);
 f.sqlite.exec("UPDATE site_memberships SET role='admin',status='revoked' WHERE site_id='site-other'");
 assert.equal((await call(b,"https://other.test","site-other")).status,403);
 f.sqlite.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-other'; UPDATE sites SET status='archived' WHERE id='site-other'");
 assert.notEqual((await call(b,"https://other.test","site-other")).status,200);
 assert.equal((await readManagedModerationDiagnostics(f.env,"site-other",now)).code,"invalid");
 assert.equal((await call(a,"https://example.test",SITE)).status,200);
});
