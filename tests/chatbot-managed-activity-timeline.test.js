import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {readManagedActivityTimeline} from "../src/core/twitch-managed-bot-activity-timeline.ts";
import {readChatbotHealth} from "../src/core/chatbot-health.ts";
import {managedModerationReceiptNonce} from "../src/core/twitch-managed-bot-moderation-receipts.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {hashSessionToken,hashTenantSessionToken,generateTenantSessionToken} from "../src/core/auth/session.ts";
import {adminChatbotRoute} from "../src/routes/admin/chatbot.ts";
const SITE="site-default",OTHER="other",NOW=Date.parse("2030-01-01T00:00:00Z"),DAY=86400000,BASE=NOW-300000;
const callback="https://first.test/api/integrations/twitch/chatbot/webhook";
const root="managed_test_webhook_root_secret_1234567890",prefix="PRIVATE_FIXTURE_SECRET";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
async function setup(t){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL,name TEXT NOT NULL);
 INSERT INTO sites VALUES('${SITE}','active','First'),('${OTHER}','active','Other');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('admin-a','a@test','A','admin',1),('admin-b','b@test','B','admin',1);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,status TEXT,role TEXT);
 INSERT INTO site_memberships VALUES('admin-a','${SITE}','active','admin'),('admin-b','${OTHER}','active','admin');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('first.test','${SITE}','verified','2029-01-01'),('second.test','${OTHER}','verified','2029-01-01');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
 CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
 CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
 CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
 const mod=migration("0044_chatbot_automation");db.exec(mod.slice(mod.indexOf("CREATE TABLE IF NOT EXISTS chatbot_moderation_events"),mod.indexOf("CREATE TABLE IF NOT EXISTS chatbot_flow_runs")));
 for(const n of ["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0059_twitch_managed_chatbot_timers","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery"])db.exec(migration(n));
 const reads=[];let afterTimeline=null;
 const env={DB:{prepare(sql){
  assert.match(sql,/^\s*(?:SELECT|WITH)\b/i,"read only");
  const stmt=db.prepare(sql),query=args=>({first:async()=>{reads.push({sql,args});return stmt.get(...args)??null;},all:async()=>{reads.push({sql,args});const results=stmt.all(...args);if(sql.includes("command_recent AS MATERIALIZED"))afterTimeline?.();return {success:true,results};},run:async()=>assert.fail("timeline must not write")});
  return {...query([]),bind:(...args)=>{assert.ok(args.length<=100);return query(args);}};
 }},TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:prefix,TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_USER_ID:"200",TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"first.test":SITE,"second.test":OTHER})};
 const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
 const prepared=await prepareInitialManagedBotGrant(env,prefix+"_op_access",prefix+"_op_refresh",async()=>Response.json(operator),BASE);
 assert.equal(prepared.code,"prepared");const o=prepared.row;
 db.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(o.generation,o.revision,o.status,o.clientId,o.botUserId,o.verifiedAt,o.expiresAt,o.nextValidationDueAt,o.ciphertext,o.iv);
 const register=(site,channel,letter,activationVersion=1,stamp=BASE+1000)=>{
  const conn=db.prepare("SELECT id FROM site_twitch_connections WHERE site_id=?").get(site).id;
  const generation=db.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?").get(site).generation,attempt=letter.repeat(32),sub="sub-"+letter;
  db.prepare("INSERT INTO twitch_managed_bot_registrations VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attempt,site,conn,channel,generation,"1","200","client",callback,stamp-10,stamp-10+120000,stamp-10);
  db.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(stamp-9,attempt);
  db.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attempt,site,sub,"challenge-"+letter,2,stamp-8,stamp-8);
  db.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id=?,updated_at_ms=? WHERE attempt_id=?").run(sub,stamp-7,attempt);
  db.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(stamp-6,attempt);
  const compiled=JSON.stringify({siteId:site,channelId:channel,botUserId:"200",platform:"twitch",revision:1,enabled:true,commands:[]});
  db.prepare("INSERT INTO twitch_managed_chatbot_command_activations VALUES(?,?,?,4,?,1,?,?,?,?,?,?,?,?,0,?,?)").run(site,attempt,sub,activationVersion,conn,channel,generation,"1","200","client",callback,compiled,stamp,stamp);
  db.prepare("INSERT INTO twitch_managed_chatbot_timer_activations VALUES(?,?,1,1,?,?,?,0,?,?)").run(site,activationVersion,attempt,channel,JSON.stringify([{id:"same-timer",enabled:true}]),stamp,stamp);
  return {site,channel,attempt,sub,activationVersion,stamp};
 };
 const cipher=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,prefix+"_tenant_access");
 const connect=(site,channel,letter)=>db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-"+letter,site,channel,"connected",'["channel:bot"]',cipher.ciphertext,cipher.iv,prefix,"refresh-iv","2030-01-01T02:00:00Z",null,null,null);
 connect(SITE,"100","a");connect(OTHER,"101","b");
 const a=register(SITE,"100","a"),b=register(OTHER,"101","b");
 const firstToken="legacy-session",secondToken=generateTenantSessionToken();
 db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run("session-a","admin-a",await hashSessionToken(firstToken),"2031-01-01T00:00:00Z");
 db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run("session-b","admin-b",await hashTenantSessionToken(secondToken,OTHER,new Request("https://second.test")),"2031-01-01T00:00:00Z");
 const originalFetch=globalThis.fetch;globalThis.fetch=async()=>assert.fail("timeline must not call a provider");t.after(()=>globalThis.fetch=originalFetch);
 let counter=0;const nonce=()=>String(++counter).padStart(64,"0");
 const command=(r,key,at,state)=>{
  const n=nonce();db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)").run(r.site,r.channel,key,key,r.attempt,r.activationVersion,1,n,"300","same-command","reserved",at,at,at+30000,at+2*DAY);
  if(state==="reserved")return;
  db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE nonce=?").run(n);
  if(state!=="sending")db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state=?,finalized_at_ms=? WHERE nonce=?").run(state,at+10,n);
 };
 const timer=(r,at,reason)=>{
  db.prepare("INSERT INTO twitch_managed_chatbot_timer_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(r.site,r.channel,"same-timer",at,prefix+"-occurrence",r.attempt,r.activationVersion,1,1,nonce(),"skipped",reason,at,at+20000,at+2*DAY,at,null);
 };
 const modSample=(r,key,at,state,version=r.activationVersion,tagged=true)=>{
  const dry=state==="dry_run";db.prepare("INSERT INTO chatbot_moderation_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(r.site,key,key,1,prefix+"_viewer",prefix+"_body",at,dry?"same-rule":null,dry?1:0,dry?"warn":null,state,tagged?managedModerationReceiptNonce(version):crypto.randomUUID());
 };
 const call=(site,token=site===SITE?firstToken:secondToken)=>adminChatbotRoute(new Request((site===SITE?"https://first.test":"https://second.test")+"/api/admin/chatbot/health",{headers:{Cookie:"sanci9517_session="+token}}),env,site,"health");
 return {db,env,reads,a,b,command,timer,modSample,call,firstToken,setAfter:fn=>{afterTimeline=fn;}};
}
const codes=d=>d.events.map(e=>e.code);
const get=(f,site=SITE,env=f.env)=>readManagedActivityTimeline(env,site,NOW);
test("unified timeline reads only the current channel's bounded redacted receipts, never private moderation or peer collisions",async t=>{
 const f=await setup(t);
 for(const r of [f.a,f.b]){
  f.command(r,"same-msg",NOW-5000,r===f.a?"sent":"rejected");
  f.timer(r,NOW-4000,r===f.a?"insufficient-messages":"rate-limited");
  f.modSample(r,"same-mod",NOW-3000,r===f.a?"dry_run":"allow");
  f.modSample(r,"private-legacy",NOW-2000,"dry_run",1,false);
  f.modSample(r,"old-release",NOW-1000,"dry_run",6,true);
 }
 f.command(f.a,"backlog",NOW-40000,"sending");
 const a=await get(f),b=await get(f,OTHER);
 assert.equal(a.code,"ready");assert.equal(b.code,"ready");
 assert.deepEqual(codes(a),["moderation_dry_run","skipped","sent","sending_expired"]);
 assert.deepEqual(codes(b),["moderation_allow","skipped","rejected"]);
 assert.equal(a.events[1].reason,"activity_condition");assert.equal(b.events[1].reason,"rate_or_budget");
 assert.equal(a.events[2].finalizedAtMs,NOW-4990);
 assert.equal(a.events[3].finalizedAtMs,null);
 assert.equal(a.limited,false);assert.equal(a.timersIncluded,true);
 assert.doesNotMatch(JSON.stringify([a,b]),/PRIVATE_FIXTURE|same-msg|same-command|same-timer|same-rule|same-mod|connection-a|sub-a|viewer|body|site-default|"other"/);
 assert.equal(a.liveProviderCheck,false);
 assert.equal(f.reads.filter(r=>r.sql.includes("command_recent AS MATERIALIZED")).length,2);
 for(const {sql,args} of f.reads.filter(r=>r.sql.includes("command_recent AS MATERIALIZED"))){
  assert.match(sql,/INDEXED BY twitch_managed_command_receipts_budget/);assert.match(sql,/INDEXED BY twitch_managed_timer_receipts_budget/);assert.match(sql,/INDEXED BY chatbot_mod_budget/);
  assert.doesNotMatch(sql,/message_id|delivery_id|user_key|body_digest|command_id|timer_id|next_rotation_json/);
  assert.match(sql,/LIMIT 65/);assert.equal(args.length,5);
  const queryPlan=f.db.prepare("EXPLAIN QUERY PLAN "+sql).all(...args).map(r=>r.detail).join("\n");
  assert.match(queryPlan,/SEARCH twitch_managed_chatbot_command_receipts USING INDEX twitch_managed_command_receipts_budget/);
  assert.match(queryPlan,/SEARCH twitch_managed_chatbot_timer_receipts USING INDEX twitch_managed_timer_receipts_budget/);
  assert.match(queryPlan,/SEARCH chatbot_moderation_events USING INDEX chatbot_mod_budget/);
  assert.doesNotMatch(queryPlan,/USE TEMP B-TREE FOR ORDER BY/);
 }
 // Unknown or malicious raw timer reason is never emitted.
 f.db.prepare("INSERT INTO twitch_managed_chatbot_timer_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(f.a.site,f.a.channel,"same-timer",NOW-2000,"new-occurrence",f.a.attempt,1,1,1,"f".repeat(64),"skipped","secret-raw-reason",NOW-2000,NOW+18000,NOW-2000+2*DAY,NOW-2000,null);
 assert.equal((await get(f)).events[0].reason,"other");
 assert.doesNotMatch(JSON.stringify(await get(f)),/secret-raw-reason/);
});
test("new moderation delete receipt states are redacted and bounded to the current tenant",async t=>{
 const f=await setup(t);
 for(const [i,state] of ["managed_delete_executed","managed_delete_provider_uncertain","managed_delete_reserved","managed_delete_dispatching","managed_delete_role_missing"].entries()){
  const at=i===3?NOW-31000:NOW-1000-i;
  f.db.prepare("INSERT INTO chatbot_moderation_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(SITE,"same-"+i,"same-"+i,1,prefix+"_viewer",prefix+"_body",at,"same-rule",1,"delete",state,managedModerationReceiptNonce(1));
 }
 f.db.prepare("INSERT INTO chatbot_moderation_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(OTHER,"same-0","same-0",1,prefix+"_viewer",prefix+"_body",NOW-1000,"same-rule",1,"delete","managed_delete_provider_rejected",managedModerationReceiptNonce(1));
 const a=await get(f),b=await get(f,OTHER);
 assert.equal(a.code,"ready");assert.deepEqual(codes(a),["moderation_delete_confirmed","moderation_delete_unknown","moderation_delete_pending","moderation_delete_blocked","moderation_delete_unknown"]);
 assert.deepEqual(codes(b),["moderation_delete_blocked"]);assert.doesNotMatch(JSON.stringify([a,b]),/PRIVATE_FIXTURE|same-rule|same-0|viewer|body/);
});
test("timeline caps source samples and output, reads no disabled tables, and preserves pause history",async t=>{
 const f=await setup(t);f.command(f.a,"same-msg",NOW-3000,"sent");f.modSample(f.a,"mod",NOW-2000,"allow");f.timer(f.a,NOW-1000,"quiet-hours");
 for(let i=0;i<80;i++)f.command(f.a,"more-"+i,NOW-5000-i,"reserved");
 const d=await get(f);assert.equal(d.events.length,20);assert.equal(d.limited,true);assert.equal(d.events[0].kind,"timer");assert.ok(d.events.every((e,i)=>i===0||e.atMs<=d.events[i-1].atMs));
 // A private-heavy shared ledger is limited before managed provenance selection.
 for(let i=0;i<66;i++)f.modSample(f.b,"private-"+i,NOW-1000-i,"allow",1,false);
 assert.equal((await get(f,OTHER)).limited,true);assert.deepEqual((await get(f,OTHER)).events,[]);
 let n=f.reads.length;
 assert.equal((await get(f,OTHER,{...f.env,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"disabled"})).code,"disabled");assert.equal(f.reads.length,n);
 assert.equal((await get(f,SITE,{...f.env,TWITCH_MANAGED_BOT_SCHEMA_READY:"disabled"})).code,"disabled");assert.equal(f.reads.length,n);
 const noTimers=await get(f,SITE,{...f.env,TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"disabled"});
 assert.equal(noTimers.timersIncluded,false);assert.equal(noTimers.events.some(e=>e.kind==="timer"),false);
 assert.ok(f.reads.slice(n).every(({sql})=>!sql.includes("twitch_managed_chatbot_timer_receipts")));
 f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=1,activation_version=activation_version+1,updated_at_ms=? WHERE site_id=?").run(NOW-500,SITE);
 const paused=await get(f);assert.deepEqual(codes(paused).slice(0,3),["skipped","moderation_allow","sent"]);
 f.db.exec("DROP TABLE twitch_managed_chatbot_timer_receipts");
 assert.equal((await get(f)).code,"storage_unavailable");assert.deepEqual((await get(f)).events,[]);
 assert.equal((await get(f,SITE,{...f.env,TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"disabled"})).code,"ready");
});
test("site, exact grant, provider binding and authorization races discard timeline data while peer remains isolated",async t=>{
 const f=await setup(t);f.command(f.a,"same-msg",NOW-2000,"sent");f.command(f.b,"same-msg",NOW-2000,"rejected");
 assert.equal((await get(f,SITE,{...f.env,TWITCH_MANAGED_BOT_USER_ID:"999"})).code,"grant_unavailable");
 f.setAfter(()=>f.db.prepare("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id=?").run(SITE));
 const revoked=await get(f);assert.equal(revoked.code,"grant_unavailable");assert.deepEqual(revoked.events,[]);
 f.setAfter(null);assert.deepEqual(codes(await get(f,OTHER)),["rejected"]);
 f.db.exec("UPDATE sites SET status='inactive' WHERE id='other'");
 assert.equal((await get(f,OTHER)).code,"site_unavailable");
 f.db.exec("UPDATE sites SET status='active' WHERE id='other'");
 // Existing exact host-bound health endpoint rechecks membership after the
 // timeline store read (not only before sampling).
 const origNow=Date.now;Date.now=()=>NOW;t.after(()=>Date.now=origNow);
 assert.equal((await f.call(OTHER,f.firstToken)).status,401);
 let response=await f.call(OTHER);assert.equal(response.status,200);assert.deepEqual(codes((await response.json()).data.managedTimeline),["rejected"]);
 f.setAfter(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='other'"));
 response=await f.call(OTHER);assert.equal(response.status,403);assert.doesNotMatch(await response.text(),/rejected|managedTimeline/);
});

test("shared health DOM renders the bounded timeline only after manual GET, and drops stale or malformed samples",async()=>{
 const {runInNewContext}=await import("node:vm");
 const source=readFileSync(new URL("../public/admin-chatbot-moderation-review.js",import.meta.url),"utf8")+"\n"+readFileSync(new URL("../public/admin-chatbot-health.js",import.meta.url),"utf8");
 class Node{
  constructor(tag){this.tag=tag;this.text="";this.children=[];this.handlers={};this.hidden=false;this.disabled=false;this.dataset={};this.classList={add(){}};}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join("");}
  set textContent(v){this.text=String(v);this.children=[];}
  get childElementCount(){return this.children.length;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.text="";this.children=nodes;}
  addEventListener(type,fn){this.handlers[type]=fn;}
  setAttribute(){}removeAttribute(){}after(node){this.sibling=node;}
 }
 function panel(secondary){
  const host=new Node("section");host.hidden=secondary;
  let delay=null,denied=false,requests=0;
  const data={source:"stored_site_telemetry",sampledAtMs:NOW,managed:{source:"stored_managed_setup",liveProviderCheck:false,reason:"active_recorded",release:null},managedTimeline:{
   source:"stored_managed_activity_timeline",liveProviderCheck:false,code:"ready",windowMs:DAY,limit:20,limited:true,timersIncluded:true,events:[
    {kind:"timer",code:"skipped",atMs:NOW-1000,finalizedAtMs:NOW-1000,activationVersion:1,draftRevision:1,reason:"activity_condition",timerId:prefix},
    {kind:"command",code:"sending_expired",atMs:NOW-40000,finalizedAtMs:null,activationVersion:1,draftRevision:1,reason:null,messageId:prefix},
    {kind:"moderation",code:"moderation_dry_run",atMs:NOW-50000,finalizedAtMs:null,activationVersion:1,draftRevision:1,reason:null,userId:prefix}
   ]
  }};
  const zero={total:0,allow:0,dryRun:0,cancelled:0,pendingRecent:0,pendingStale:0,proposals:{warn:0,delete:0,timeout:0,ban:0}};
  const deleteCounts=Object.fromEntries(["reserved","dispatching","dispatch_cancelled","dispatch_grant_unverified","role_missing","shared_chat_blocked","executed","provider_rejected","provider_auth_failed","provider_rate_limited","provider_uncertain"].map(k=>[k,k==="executed"?1:k==="provider_uncertain"?2:0]));
  const moderation={source:"stored_managed_moderation_sample",code:"ready",runtimeGate:"ready",enforcement:{available:false,automaticBanAvailable:false,code:"managed_delete_review_gate",operatorGrantProfile:"moderation",operatorGrantReady:true,missingOperatorScopes:[]},complete:true,sampledRows:3,futureRows:0,unclassifiedRows:0,windows:{last24h:zero,last48h:zero},storedActivation:{activationVersion:1,draftRevision:1,paused:false,policyMode:"enforce-delete-review",rules:[]},releases:[],omittedReleases:0,sharedSamplingQuota:{lastMinute:{used:1,limit:100,remaining:99},last24h:{used:3,limit:600,remaining:597}},deleteReview:{stage:true,releaseCurrentActor:true,windows:{last24h:structuredClone(deleteCounts),last48h:structuredClone(deleteCounts)}}};
  const listeners={},doc={getElementById:id=>id==="chatbot-health"?host:null,createElement:tag=>new Node(tag),createTextNode:v=>{const n=new Node("text");n.textContent=v;return n;},addEventListener:(type,fn)=>listeners[type]=fn};
  runInNewContext(source,{document:doc,window:{addEventListener:(type,fn)=>listeners[type]=fn},fetch:async(url,opts)=>{
   assert.ok(["/api/admin/chatbot/health","/api/admin/chatbot/managed-moderation-diagnostics"].includes(url));assert.equal(opts.credentials,"same-origin");assert.equal(opts.cache,"no-store");requests++;
   if(delay)await delay;
   return {ok:!denied,json:async()=>url.endsWith("/health")?({ok:!denied,data}):moderation};
  }});
  const refresh=host.children.find(n=>n.tag==="button");
  return {host,data,moderation,listeners,modRefresh:()=>host.sibling.children.find(n=>n.tag==="button").onclick(),modResults:()=>host.sibling.children.find(n=>n.id==="managed-moderation-diagnostics-results"),refresh:()=>refresh.handlers.click(),get count(){return requests;},delay:p=>delay=p,deny:()=>denied=true};
 }
 const a=panel(true),b=panel(false);
 assert.equal(a.count,0);assert.equal(b.count,0);assert.equal(a.host.hidden,false);
 await a.refresh();await b.refresh();
 for(const p of [a,b]){
  assert.match(p.host.textContent,/Közös bot · aktivitási idővonal · 24 óra/);
  assert.match(p.host.textContent,/Időzítő · Kihagyva — Chataktivitási feltétel/);assert.match(p.host.textContent,/Próbajavaslat \(nem szankció\)/);
  assert.match(p.host.textContent,/Nincs automatikus újrapróbálkozás/);assert.match(p.host.textContent,/legfeljebb 20/);
  assert.doesNotMatch(p.host.textContent,new RegExp(prefix));
 }
 for(const [i,p] of [a,b].entries()){
  const base={kind:"moderation",atMs:NOW-60000,finalizedAtMs:null,activationVersion:1,draftRevision:1,reason:null,userId:prefix};
  p.data.managedTimeline.events.push(...["moderation_delete_pending","moderation_delete_confirmed","moderation_delete_unknown","moderation_delete_blocked"].map((code,j)=>({...base,code,atMs:NOW-60000-j})));
  await p.refresh();assert.match(p.host.textContent,/Moderáció · Üzenettörlés · szolgáltatói siker rögzítve/);assert.match(p.host.textContent,/Üzenettörlés · bizonytalan kimenetel/);assert.match(p.host.textContent,/Üzenettörlés · nem igazolt siker/);assert.doesNotMatch(p.host.textContent,new RegExp(prefix));
  await p.modRefresh();assert.match(p.modResults().textContent,/Egyedi üzenettörlés/);assert.match(p.modResults().textContent,/Szolgáltatói siker rögzítve: 1 \/ 1/);assert.match(p.modResults().textContent,/Bizonytalan kimenetel: 2 \/ 2/);assert.doesNotMatch(p.modResults().textContent,new RegExp(prefix));
 }
 // A historical deletion receipt remains visible when the new gate is OFF.
 a.moderation.deleteReview.stage=false;a.moderation.deleteReview.releaseCurrentActor=false;
 await a.modRefresh();assert.match(a.modResults().textContent,/Helyi külön kapu: Zárt/);
 a.moderation.deleteReview.windows.last24h.executed=2;await a.modRefresh();assert.equal(a.modResults().textContent,"");
 const release={};b.delay(new Promise(resolve=>release.resolve=resolve));const late=b.modRefresh();b.listeners["managed-command-state-changed"]();release.resolve();await late;assert.equal(b.modResults().textContent,"");
 b.delay(null);await b.refresh();
 assert.doesNotMatch(a.host.textContent,/Saját bot · Kapcsolati készültség/);
 assert.match(b.host.textContent,/Saját bot · Kapcsolati készültség/);
 // One malformed item must not leave the previously rendered timeline.
 a.data.managedTimeline.events[0].reason=prefix;await a.refresh();
 assert.match(a.host.textContent,/Nem állapítható meg/);assert.doesNotMatch(a.host.textContent,/Chataktivitási feltétel|Próbajavaslat \(nem szankció\)|PRIVATE_FIXTURE_SECRET/);
 const unblock={};b.delay(new Promise(resolve=>unblock.resolve=resolve));const pending=b.refresh();b.listeners["chatbot-workspace-invalidated"]();unblock.resolve();await pending;
 assert.doesNotMatch(b.host.textContent,/Közös bot · aktivitási idővonal · 24 óra|Megszakadt küldésre utal/);assert.match(b.host.textContent,/új lekérést igényel/);const count=b.count;b.listeners["chatbot-status"]();await b.refresh();assert.equal(b.count,count);assert.doesNotMatch(b.host.textContent,/Saját bot · Kapcsolati készültség/);
 a.deny();await a.refresh();assert.doesNotMatch(a.host.textContent,/aktivitási idővonal/);assert.match(a.host.textContent,/diagnosztika most nem érhető el/);
});

test("native stream timeline uses bounded site/expiry index and exact current stored release, not independent OBS or legacy events",async t=>{
 const f=await setup(t);
 for(const n of ["0042_twitch_eventsub_delivery_log","0074_twitch_native_eventsub_correlation","0081_twitch_managed_stream_receipts"])f.db.exec(migration(n));
 const env={...f.env,TWITCH_MANAGED_BOT_STREAM_FLOW_READY:"enabled",TWITCH_EVENTSUB_DELIVERY_READY:"enabled",TWITCH_EVENTSUB_CORRELATION_READY:"enabled"};
 let seq=0;
 for(const [r,type] of [[f.a,"stream.online"],[f.b,"stream.offline"]]){
  const conn=f.db.prepare("SELECT id FROM site_twitch_connections WHERE site_id=?").get(r.site).id,attempt=crypto.randomUUID(),sub="native-"+r.site,rule="flow:literal",activated=BASE+2000;
  const compiled=JSON.stringify({siteId:r.site,channelId:r.channel,botUserId:"200",platform:"twitch",revision:1,enabled:true,commands:[],managedStreamRulesV1:[{id:rule,type,message:"Secret literal"}]});
  f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=2,compiled_commands_json=?,activated_at_ms=?,updated_at_ms=? WHERE site_id=?").run(compiled,activated,activated,r.site);
  f.db.prepare("INSERT INTO twitch_native_eventsub_attempts VALUES(?,?,?,?,?,?,?,?,'submitted',?,?,?)").run(r.site,type,attempt,conn,r.channel,"https://first.test/api/integrations/twitch/eventsub/webhook","client",activated,sub,sub,"challenge-"+r.site);
  const at=NOW-50000,key="same-native-delivery";
  f.db.prepare("INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(r.site,key,type,r.channel,new Date(at).toISOString(),new Date(at).toISOString(),NOW+DAY,"{}",attempt,conn,sub);
  const nonce=String(++seq).padStart(64,"0");
  f.db.prepare("INSERT INTO twitch_managed_stream_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)").run(r.site,r.channel,type,key,attempt,sub,nonce,r.attempt,2,1,rule,nonce,"reserved",at,at,at+30000,at+2*DAY);
  if(r===f.a){f.db.prepare("UPDATE twitch_managed_stream_receipts SET state='sending' WHERE nonce=?").run(nonce);f.db.prepare("UPDATE twitch_managed_stream_receipts SET state='sent',finalized_at_ms=? WHERE nonce=?").run(at+1,nonce);}
 }
 const a=await get(f,SITE,env),b=await get(f,OTHER,env);
 assert.equal(a.code,"ready");assert.equal(a.streamsIncluded,true);assert.equal(b.streamsIncluded,true);
 assert.deepEqual(a.events.map(e=>[e.kind,e.code]),[["stream_online","sent"]]);assert.deepEqual(b.events.map(e=>[e.kind,e.code]),[["stream_offline","reserved_expired"]]);
 assert.doesNotMatch(JSON.stringify([a,b]),/same-native-delivery|native-site|challenge-|flow:literal|Secret literal|site-default/);
 const query=f.reads.find(x=>x.sql.includes("stream_recent AS MATERIALIZED"));
 assert.match(query.sql,/INDEXED BY twitch_managed_stream_site_expiry/);assert.match(query.sql,/ORDER BY expires_at_ms DESC LIMIT 65/);
 assert.doesNotMatch(query.sql.slice(query.sql.indexOf("stream_recent AS MATERIALIZED"),query.sql.indexOf("SELECT 'meta' AS kind")),/native_message_id|native_subscription_id|nonce|occurrence_key|rule_id/);
 const plan=f.db.prepare("EXPLAIN QUERY PLAN "+query.sql).all(...query.args).map(r=>r.detail).join("\n");
 assert.match(plan,/SEARCH twitch_managed_stream_receipts USING INDEX twitch_managed_stream_site_expiry/);assert.doesNotMatch(plan,/USE TEMP B-TREE FOR ORDER BY/);
 const n=f.db.prepare("SELECT attempt_id AS attempt,create_subscription_id AS sub,connection_id AS conn FROM twitch_native_eventsub_attempts WHERE site_id=? AND event_type='stream.online'").get(SITE);
 for(let i=0;i<66;i++){
  const at=NOW-30000-i,key="native-bounded-"+i,nonce=String(++seq).padStart(64,"0"),stamp=new Date(at).toISOString();
  f.db.prepare("INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(SITE,key,"stream.online",f.a.channel,stamp,stamp,NOW+DAY,"{}",n.attempt,n.conn,n.sub);
  f.db.prepare("INSERT INTO twitch_managed_stream_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(SITE,f.a.channel,"stream.online",key,n.attempt,n.sub,nonce,f.a.attempt,2,1,"flow:literal",nonce,"ignored",at,at,at+30000,at+2*DAY,at);
 }
 const capped=await get(f,SITE,env);assert.equal(capped.events.length,20);assert.equal(capped.limited,true);assert.ok(capped.events.every((e,i)=>e.kind==="stream_online"&&e.code==="ignored"&&(i===0||e.atMs<=capped.events[i-1].atMs)));
 assert.deepEqual((await get(f,OTHER,env)).events,b.events);
 let start=f.reads.length;
 const disabled=await get(f,SITE,{...env,TWITCH_MANAGED_BOT_STREAM_FLOW_READY:"disabled"});assert.equal(disabled.streamsIncluded,false);assert.deepEqual(disabled.events,[]);
 assert.ok(f.reads.slice(start).every(x=>!x.sql.includes("twitch_managed_stream_receipts")));
 f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=3,activated_at_ms=?,updated_at_ms=? WHERE site_id=?").run(NOW-1000,NOW-1000,SITE);
 assert.deepEqual((await get(f,SITE,env)).events,[]);assert.equal((await get(f,OTHER,env)).events[0].kind,"stream_offline");
 // A release change in the middle of a read must discard the entire stale snapshot.
 f.setAfter(()=>f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=3,activated_at_ms=?,updated_at_ms=? WHERE site_id=?").run(NOW-1000,NOW-1000,OTHER));
 const stale=await get(f,OTHER,env);assert.equal(stale.code,"grant_unavailable");assert.deepEqual(stale.events,[]);
 f.setAfter(null);f.db.exec("DROP INDEX twitch_managed_stream_site_expiry");
 const missing=await get(f,SITE,env);assert.equal(missing.code,"ready");assert.equal(missing.streamsIncluded,false);assert.deepEqual(missing.events,[]);
});
