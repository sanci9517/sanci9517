import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {hashSessionToken,hashTenantSessionToken,generateTenantSessionToken} from "../src/core/auth/session.ts";
import {readManagedCommandDiagnostics} from "../src/core/twitch-managed-bot-command-diagnostics.ts";
import {managedBotCommandDiagnosticsRoute,MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH} from "../src/routes/admin/managed-bot-command-diagnostics.ts";
const SITE="site-default",OTHER="other",NOW=Date.parse("2026-12-06T12:00:00Z"),DAY=86400000;
const CALLBACK="https://creator.test/api/integrations/twitch/chatbot/webhook";
const MIGRATION=readFileSync(new URL("../scripts/pending/0058_twitch_managed_chatbot_commands.sql",import.meta.url),"utf8");
async function setup(t,withSchema=true){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Creator','active'),('other','Other','active');
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('creator.test','site-default','verified','2026-01-01'),('other.test','other','verified','2026-01-01');
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,status TEXT,role TEXT);
 INSERT INTO site_memberships VALUES('admin','site-default','active','admin'),('viewer','site-default','active','viewer'),('other-admin','other','active','admin');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1),('other-admin','other@test','Other Admin','admin',1);
 CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
 CREATE TABLE twitch_managed_bot_registrations(attempt_id TEXT PRIMARY KEY);
 INSERT INTO twitch_managed_bot_registrations VALUES('secret-attempt-site'),('secret-attempt-other');`);
 for(const actor of ["admin","viewer"])db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken(actor),actor,"2999-01-01T00:00:00Z");
 if(withSchema)db.exec(MIGRATION);
 const queries=[];
 const DB={prepare(sql){return {bind(...args){const stmt=db.prepare(sql);return {first:async()=>{queries.push({sql,args});return stmt.get(...args)??null;},all:async()=>{queries.push({sql,args});return {results:stmt.all(...args)}}}}}}};
 const env={DB,TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:CALLBACK,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:"not-a-production-root-secret-123456789",TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled"};
 const siteConfig=site=>site===SITE?{channel:"100",bot:"200",attempt:"secret-attempt-site"}:{channel:"101",bot:"201",attempt:"secret-attempt-other"};
 const current=new Map();let sequence=0;
 function activation(site=SITE,revision=1){
  const c=siteConfig(site),before=current.get(site);
  if(before?.revision===revision)return before;
  const config=JSON.stringify({siteId:site,platform:"twitch",channelId:c.channel,botUserId:c.bot,revision,enabled:true,prefix:"!",automationUserIds:[],commands:[{template:"secret-command-template"}]});
  const version=(before?.version??0)+1,when=NOW-4*DAY;
  if(before)db.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=?,draft_revision=?,compiled_commands_json=? WHERE site_id=?").run(version,revision,config,site);
  else db.prepare("INSERT INTO twitch_managed_chatbot_command_activations VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,c.attempt,"secret-subscription-id",1,version,revision,"secret-connection-id",c.channel,"a".repeat(32),"1",c.bot,"secret-app-id",CALLBACK,config,0,when,when);
  const a={version,revision,channel:c.channel,attempt:c.attempt};current.set(site,a);return a;
 }
 function receipt({site=SITE,revision=1,state="ignored",at=NOW-1000,final=at+1}={}){
  const a=activation(site,revision),serial=++sequence,nonce=serial.toString(16).padStart(64,"0");
  const ignored=state==="ignored";
  db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .run(site,a.channel,"secret-message-"+serial,"secret-delivery-"+serial,a.attempt,a.version,revision,nonce,"123456789",ignored?null:"secret-command-id",ignored?"ignored":"reserved",at,at,at+30000,at+2*DAY,ignored?at:null);
  if(!ignored&&state!=="reserved"){
   if(state!=="cancelled"&&state!=="uncertain")db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE nonce=?").run(nonce);
   if(state!=="sending")db.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state=?,finalized_at_ms=? WHERE nonce=?").run(state,final,nonce);
  }
 }
 const call=(actor="admin",method="GET",url="https://creator.test"+MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH,site=SITE)=>managedBotCommandDiagnosticsRoute(new Request(url,{method,headers:actor?{Cookie:"sanci9517_session="+actor}:{}}),env,site);
 return {db,env,queries,activation,receipt,call};
}
test("24h/48h counts classify durable states, separate expired leases and accurately account send quotas",async t=>{
 const f=await setup(t);
 for(const [state,at,final] of [
  ["ignored",NOW-120000],["reserved",NOW-1000],["reserved",NOW-30000],
  ["sending",NOW-1000],["sending",NOW-40000],["sent",NOW-1000],["dropped",NOW-120000],
  ["rejected",NOW-120000],["rate_limited",NOW-40000,NOW-1000],["uncertain",NOW-120000],["cancelled",NOW-120000],
 ])f.receipt({state,at,final:final??at+1});
 f.receipt({revision:2,state:"sent",at:NOW-DAY}); // boundary included
 f.receipt({revision:2,state:"ignored",at:NOW-DAY-1});
 f.receipt({revision:2,state:"sent",at:NOW-2*DAY}); // boundary included
 f.receipt({revision:2,state:"sent",at:NOW-2*DAY-1});
 f.receipt({site:OTHER,state:"sent",at:NOW-1});
 const d=await readManagedCommandDiagnostics(f.env,SITE,NOW);
 assert.equal(d.code,"ready");assert.equal(d.complete,true);assert.equal(d.sampledRows,14);
 assert.equal(d.windows.last24h.total,12);assert.equal(d.windows.last48h.total,14);
 assert.equal(d.windows.last24h.ignored,1);assert.equal(d.windows.last48h.ignored,2);
 for(const state of ["reservedPending","reservedExpired","sendingPending","sendingExpired","dropped","rejected","rateLimited","uncertain","cancelled"])assert.equal(d.windows.last24h[state],1,state);
 assert.equal(d.windows.last24h.sent,2);assert.equal(d.windows.last48h.sent,3);
 assert.deepEqual(d.quotas.receipts24h,{used:12,limit:2000,remaining:1988});
 assert.deepEqual(d.quotas.sends24h,{used:11,limit:500,remaining:489});
 assert.deepEqual(d.quotas.sendsMinute,{used:6,limit:10,remaining:4});
 assert.equal(d.quotas.rateLimitedLastMinute,true);
 assert.equal(d.retentionBacklog,true);
 assert.deepEqual(d.activation,{activationVersion:2,draftRevision:2,paused:false});
 assert.deepEqual(d.revisions.map(r=>[r.draftRevision,r.last24h.total,r.last48h.total]),[[2,1,3],[1,11,11]]);
 assert.equal(d.omittedRevisions,0);
 assert.doesNotMatch(JSON.stringify(d),/secret-|123456789|site-default|creator.test|other/);
 assert.equal(f.queries.length,3);
 assert.ok(f.queries[2].sql.includes("INDEXED BY twitch_managed_command_receipts_budget"));
 assert.ok(f.queries[2].sql.includes("LIMIT 4001"));
 const plan=f.db.prepare("EXPLAIN QUERY PLAN "+f.queries[2].sql).all(...f.queries[2].args);
 assert.ok(plan.some(p=>String(p.detail).includes("twitch_managed_command_receipts_budget")));
});
test("local schema/runtime gate state is honest and no provider API or writes happen",async t=>{
 const f=await setup(t);f.receipt();
 const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error("provider fetch forbidden")};t.after(()=>{globalThis.fetch=old});
 f.env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="disabled";
 const d=await readManagedCommandDiagnostics(f.env,SITE,NOW);assert.equal(d.code,"ready");assert.equal(d.runtimeGate,"disabled");assert.equal(d.windows.last24h.total,1);
 f.env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="enabled";f.env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET="bad";
 assert.equal((await readManagedCommandDiagnostics(f.env,SITE,NOW)).runtimeGate,"configuration_invalid");
 const queries=f.queries.length;
 delete f.env.TWITCH_MANAGED_BOT_SCHEMA_READY;
 const unavailable=await readManagedCommandDiagnostics(f.env,SITE,NOW);
 assert.equal(unavailable.code,"disabled");assert.equal(unavailable.windows,null);assert.equal(unavailable.quotas,null);assert.equal(unavailable.complete,false);
 assert.equal(f.queries.length,queries);
 assert.equal((await readManagedCommandDiagnostics(f.env,"bad/site",NOW)).code,"invalid");
 assert.equal((await readManagedCommandDiagnostics(f.env,SITE,NaN)).code,"invalid");
 assert.equal(f.queries.length,queries);
 const missing=await setup(t,false);
 assert.equal((await readManagedCommandDiagnostics(missing.env,SITE,NOW)).code,"storage_unavailable");
});
test("future timestamps count toward runtime quotas but not historical status; no false remaining",async t=>{
 const f=await setup(t);f.receipt({state:"sent"});f.receipt({state:"reserved",at:NOW+1});
 const d=await readManagedCommandDiagnostics(f.env,SITE,NOW);
 assert.equal(d.complete,false);assert.equal(d.futureRows,1);assert.equal(d.windows.last24h.total,1);
 assert.deepEqual(d.quotas.sendsMinute,{used:2,limit:10,remaining:null});
 assert.deepEqual(d.quotas.receipts24h,{used:2,limit:2000,remaining:null});
 assert.equal(d.quotas.rateLimitedLastMinute,null);
});
test("bounded sample detects corrupt over-cap data; no exact remaining or full-count claim",async t=>{
 const f=await setup(t);
 f.db.exec("BEGIN");try{for(let i=0;i<4002;i++)f.receipt({at:NOW-10000-i});f.db.exec("COMMIT");}catch(e){f.db.exec("ROLLBACK");throw e}
 const d=await readManagedCommandDiagnostics(f.env,SITE,NOW);
 assert.equal(d.code,"ready");assert.equal(d.complete,false);assert.equal(d.sampledRows,4001);
 assert.equal(d.windows.last48h.total,4001);assert.equal(d.quotas.receipts24h.remaining,null);
 assert.equal(d.quotas.rateLimitedLastMinute,null);
});
test("top 20 revision aggregates preserve current active revision and report omitted history",async t=>{
 const f=await setup(t);
 for(let revision=1;revision<=25;revision++)f.receipt({revision});
 f.activation(SITE,1); // active revision deliberately older than latest 20
 const d=await readManagedCommandDiagnostics(f.env,SITE,NOW);
 assert.equal(d.complete,true);assert.equal(d.windows.last48h.total,25);assert.equal(d.revisions.length,20);
 assert.equal(d.revisions[0].draftRevision,1);assert.equal(d.omittedRevisions,5);
 assert.equal(d.revisions.reduce((n,r)=>n+r.last48h.total,0),20);
});
test("admin route enforces HTTPS active site, exact path/no query, GET-only and no-cache output",async t=>{
 const f=await setup(t);f.receipt();
 assert.equal((await f.call("")).status,401);
 assert.equal((await f.call("viewer")).status,403);
 assert.equal((await f.call("admin","POST")).status,405);
 assert.equal((await f.call("admin","GET","http://creator.test"+MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH)).status,404);
 assert.equal((await f.call("admin","GET","https://creator.test"+MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH+"?site_id=other")).status,404);
 assert.equal((await f.call("admin","GET","https://creator.test"+MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH,OTHER)).status,404);
 const response=await f.call();assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"no-store");
 const payload=await response.json();assert.equal(payload.code,"ready");assert.doesNotMatch(JSON.stringify(payload),/secret-|123456789|site-default|creator.test/);
 delete f.env.TWITCH_MANAGED_BOT_SCHEMA_READY;
 const disabled=await f.call();assert.equal(disabled.status,200);assert.equal((await disabled.json()).code,"disabled");
 const missing=await setup(t,false);const failed=await missing.call();assert.equal(failed.status,503);assert.equal((await failed.json()).code,"storage_unavailable");
});
test("timer ledger shares exact rolling quota without altering command history; schema failure closes",async t=>{
 const f=await setup(t);f.db.exec(readFileSync(new URL("../scripts/pending/0059_twitch_managed_chatbot_timers.sql",import.meta.url),"utf8"));
 const a=f.activation();
 f.receipt({state:"sent",at:NOW-120000});
 f.db.prepare("INSERT INTO twitch_managed_chatbot_timer_activations VALUES(?,?,?,?,?,?,?,?,?,?)").run(SITE,a.version,1,1,a.attempt,a.channel,JSON.stringify([{id:"secret-timer",enabled:true}]),0,NOW-DAY,NOW-DAY);
 const at=NOW-1000,nonce="f".repeat(64);
 f.db.prepare("INSERT INTO twitch_managed_chatbot_timer_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(SITE,a.channel,"secret-timer",at-100,"secret-occurrence",a.attempt,a.version,1,1,nonce,"reserved",null,at,at+20000,at+2*DAY,null,"{}");
 f.db.prepare("UPDATE twitch_managed_chatbot_timer_receipts SET state='sending' WHERE nonce=?").run(nonce);
 f.db.prepare("UPDATE twitch_managed_chatbot_timer_receipts SET state='rate_limited',finalized_at_ms=? WHERE nonce=?").run(at+1,nonce);
 f.env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="enabled";
 const d=await readManagedCommandDiagnostics(f.env,SITE,NOW);
 assert.equal(d.code,"ready");assert.equal(d.windows.last24h.total,1);
 assert.equal(d.quotas.scope,"commands_and_timers");assert.equal(d.quotas.receipts24h.used,1);
 assert.equal(d.quotas.sends24h.used,2);assert.equal(d.quotas.sendsMinute.used,1);assert.equal(d.quotas.rateLimitedLastMinute,true);
 assert.doesNotMatch(JSON.stringify(d),/secret-|123456789|site-default/);
 assert.equal(f.queries.length,3);
});

test("two tenants see only their own receipt diagnostics; site-bound sessions and revoked membership fail closed",async t=>{
 const f=await setup(t);
 f.receipt({site:SITE,state:"sent",at:Date.now()-1000});
 f.receipt({site:OTHER,state:"sent",at:Date.now()-1000});
 f.receipt({site:OTHER,state:"reserved",at:Date.now()-500});
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":SITE,"other.test":OTHER})});
 const a=generateTenantSessionToken(),b=generateTenantSessionToken();
 for(const [actor,token,site,origin] of [["admin",a,SITE,"https://creator.test"],["other-admin",b,OTHER,"https://other.test"]]){
  const hash=await hashTenantSessionToken(token,site,new Request(origin));
  f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,actor,"2999-01-01T00:00:00Z");
 }
 const read=async(token,site,host)=>f.call(token,"GET","https://"+host+MANAGED_COMMAND_DIAGNOSTICS_ADMIN_PATH,site);
 const first=await read(a,SITE,"creator.test"),second=await read(b,OTHER,"other.test");
 assert.equal(first.status,200);assert.equal(second.status,200);
 assert.equal((await first.json()).windows.last24h.total,1);
 assert.equal((await second.json()).windows.last24h.total,2);
 assert.equal((await read(a,OTHER,"other.test")).status,401);
 assert.equal((await read(b,SITE,"creator.test")).status,401);
 assert.equal((await read(a,OTHER,"creator.test")).status,401);
 const alternate=generateTenantSessionToken(),alternateHash=await hashTenantSessionToken(alternate,OTHER,new Request("https://other.test")),bHash=await hashTenantSessionToken(b,OTHER,new Request("https://other.test"));
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(alternateHash,"other-admin","2999-01-01T00:00:00Z");
 const db=f.env.DB;
 const afterAggregate=effect=>{f.env.DB={prepare(sql){const stmt=db.prepare(sql);if(!sql.startsWith("WITH recent AS MATERIALIZED"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,all:async()=>{const result=await bound.all();effect();return result;}};}};
 }}};
 afterAggregate(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(bHash));
 let raced=await read(b,OTHER,"other.test");assert.equal(raced.status,403);assert.equal(await raced.text(),"");f.env.DB=db;
 assert.equal((await (await read(alternate,OTHER,"other.test")).json()).windows.last24h.total,2);
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(bHash,"other-admin","2999-01-01T00:00:00Z");
 afterAggregate(()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='other'"));
 raced=await read(b,OTHER,"other.test");assert.equal(raced.status,403);assert.equal(await raced.text(),"");f.env.DB=db;
 f.db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='other'");
 // Host policy races must suppress private diagnostics with the same
 // still-valid cookie and admin role.
 afterAggregate(()=>f.db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='other.test'"));
 raced=await read(b,OTHER,"other.test");assert.equal(raced.status,403);assert.equal(await raced.text(),"");f.env.DB=db;
 assert.equal((await (await read(a,SITE,"creator.test")).json()).windows.last24h.total,1);
 f.db.exec("UPDATE site_domains SET status='verified' WHERE hostname='other.test'");
 const bindings=f.env.SITE_HOST_BINDINGS;
 afterAggregate(()=>{f.env.SITE_HOST_BINDINGS=JSON.stringify({"other.test":SITE});});
 raced=await read(b,OTHER,"other.test");assert.equal(raced.status,403);assert.equal(await raced.text(),"");f.env.DB=db;f.env.SITE_HOST_BINDINGS=bindings;
 assert.equal((await (await read(a,SITE,"creator.test")).json()).windows.last24h.total,1);
 f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='other-admin'");
 assert.equal((await read(b,OTHER,"other.test")).status,403);
 f.db.exec("UPDATE sites SET status='archived' WHERE id='other'");
 assert.equal((await readManagedCommandDiagnostics(f.env,OTHER,Date.now())).code,"invalid");
 assert.equal((await read(a,SITE,"creator.test")).status,200);
});

test("legacy first-site diagnostics also require the exact unexpired global admin session at disclosure",async t=>{
 const f=await setup(t);f.receipt({site:SITE,state:"sent",at:Date.now()-1});f.receipt({site:OTHER,state:"sent",at:Date.now()-1});
 const currentHash=await hashSessionToken("admin"),alternateHash=await hashSessionToken("alternate-admin-session");
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(alternateHash,"admin","2999-01-01T00:00:00Z");
 const db=f.env.DB;
 const afterAggregate=effect=>{f.env.DB={prepare(sql){const stmt=db.prepare(sql);if(!sql.startsWith("WITH recent AS MATERIALIZED"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,all:async()=>{const result=await bound.all();effect();return result;}};}};
 }}};
 afterAggregate(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(currentHash));
 let r=await f.call();assert.equal(r.status,403);assert.equal(await r.text(),"");f.env.DB=db;
 r=await f.call("alternate-admin-session");assert.equal(r.status,200);assert.equal((await r.json()).windows.last24h.total,1);
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(currentHash,"admin","2999-01-01T00:00:00Z");
 afterAggregate(()=>f.db.exec("UPDATE users SET role='editor' WHERE id='admin'"));
 r=await f.call();assert.equal(r.status,403);assert.equal(await r.text(),"");f.env.DB=db;
 f.db.exec("UPDATE users SET role='admin' WHERE id='admin'");
 f.env.DB={prepare(sql){if(sql.startsWith("SELECT 1 AS authorized WHERE"))throw Error("authorization storage unavailable");return db.prepare(sql);}};
 r=await f.call();assert.equal(r.status,503);assert.equal(await r.text(),"");
});
