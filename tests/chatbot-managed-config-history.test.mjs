import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {adminChatbotRoute} from "../src/routes/admin/chatbot.ts";
import {compileDraft,emptyDraft,syntheticIdentity} from "../src/core/chatbot-workspace.ts";
import {serializeManagedCommandConfig} from "../src/core/twitch-managed-bot-keyword-replies.ts";
import {generateTenantSessionToken,hashTenantSessionToken} from "../src/core/auth/session.ts";
const migration=name=>readFileSync(new URL("../scripts/pending/"+name+".sql",import.meta.url),"utf8");
const A="site-default",B="site-other",origins={[A]:"https://alpha.test",[B]:"https://beta.test"};
const cmd=(id,template,more={})=>({id,trigger:id,template,enabled:true,...more});
const confirmed=(overrides={})=>({confirm:true,expectedDraftRevision:2,expectedActivationVersion:1,expectedReleaseDraftRevision:1,...overrides});
const timer={id:"stable-timer",enabled:false,timezone:"UTC",schedule:{kind:"interval",anchorAt:1800000000000,intervalSeconds:600},rotation:{mode:"sequential",items:[{id:"timer-item",kind:"text",value:"Keep this timer",weight:1}]}};
const flow={id:"stable-flow",schemaVersion:1,enabled:false,trigger:{kind:"chat.keyword",reference:"szia"},entry:"node-one",nodes:[{id:"node-one",kind:"stop"}],edges:[]};
function compile(raw,site,rev,identity=syntheticIdentity(site)){
 const r=compileDraft(raw,identity,rev);assert.equal(r.ok,true,JSON.stringify(r));return r;
}
async function fixture(t){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('${A}','Alpha','active'),('${B}','Beta','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('alpha.test','${A}','verified','2026-01-01'),('beta.test','${B}','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('v','v@test','V','admin',1);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('a','${A}','admin','active'),('b','${B}','admin','active'),('v','${A}','viewer','active');
 CREATE TABLE twitch_managed_bot_registrations(attempt_id TEXT PRIMARY KEY);
 INSERT INTO twitch_managed_bot_registrations VALUES('attempt-a'),('attempt-b');`);
 db.exec(migration("0043_chatbot_foundation"));db.exec(migration("0058_twitch_managed_chatbot_commands"));
 const tokens={},hashes={},addSession=async(name,user,site)=>{
  const token=generateTenantSessionToken(),hash=await hashTenantSessionToken(token,site,new Request(origins[site]+"/admin/chatbot"));
  tokens[name]=token;hashes[name]=hash;db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(user,hash,"2999-01-01T00:00:00Z");
 };
 await addSession("a","a",A);await addSession("a2","a",A);await addSession("b","b",B);await addSession("viewer","v",A);
 const seed=(site,secret,channel,attempt)=>{
  const active=compile({...emptyDraft,prefix:"!",commands:[cmd("common",secret+" released"),cmd("disabled",secret+" disabled",{enabled:false}),cmd("removed",secret+" removed")],flows:[flow],timers:[timer]},site,1,{siteId:site,channelId:channel,botUserId:"901"});
  const draft=compile({...emptyDraft,prefix:"?",commands:[cmd("disabled",secret+" disabled",{enabled:false}),cmd("common",secret+" saved"),cmd("new",secret+" new")],
   timers:[timer],flows:[flow],moderation:{mode:"dry-run",allowUserIds:["302"],rules:[]},loyalty:{enabled:true,award:3,dailyCap:12,minIntervalSeconds:60}},site,2);
  db.prepare("INSERT INTO chatbot_configs VALUES(?,2,?,1,?,0,123)").run(site,JSON.stringify(draft.draft),JSON.stringify(active.draft));
  db.prepare(`INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms)
   VALUES(?,?,?,1,1,1,?,?,?,'1','901','client','https://alpha.test/api/integrations/twitch/chatbot/webhook',?,0,100,100)`)
   .run(site,attempt,"subscription-"+attempt,"connection-"+attempt,channel,(site===A?"a":"b").repeat(32),serializeManagedCommandConfig(active.commands,[]));
  return {active:active.draft,draft:draft.draft};
 };
 const a=seed(A,"ALPHA_PRIVATE_TEMPLATE","100","attempt-a"),b=seed(B,"BETA_PRIVATE_TEMPLATE","101","attempt-b");
 let writeRace=null,readRace=null,afterReadRace=false,afterWriteRace=false;const reads=[],writes=[];
 const env={SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",
  SITE_HOST_BINDINGS:JSON.stringify({"alpha.test":A,"beta.test":B}),DB:{prepare(sql){
   const stmt=db.prepare(sql),query=args=>({first:async()=>{reads.push(sql);if(readRace&&!afterReadRace&&sql.includes("LEFT JOIN twitch_managed_chatbot_command_activations")){const fn=readRace;readRace=null;fn();}const result=stmt.get(...args)??null;if(readRace&&afterReadRace&&sql.includes("LEFT JOIN twitch_managed_chatbot_command_activations")){const fn=readRace;readRace=null;fn();}return result;},
   run:async()=>{writes.push(sql);if(writeRace&&!afterWriteRace&&sql.startsWith("UPDATE chatbot_configs")){const fn=writeRace;writeRace=null;fn();}const result={success:true,meta:{changes:Number(stmt.run(...args).changes)}};if(writeRace&&afterWriteRace&&sql.startsWith("UPDATE chatbot_configs")){const fn=writeRace;writeRace=null;fn();}return result;}});
   return {...query([]),bind:(...args)=>{assert.ok(args.length<=100);return query(args);}};
  }}};
 const original=globalThis.fetch;globalThis.fetch=()=>{throw Error("UNEXPECTED_PROVIDER_CALL")};t.after(()=>globalThis.fetch=original);
 const call=(action,site,session,body,options={})=>adminChatbotRoute(new Request((options.host??origins[site])+"/api/admin/chatbot/"+action+(options.query??""),{
  method:options.method??(body===undefined?"GET":"POST"),headers:{...(tokens[session]?{Cookie:"sanci9517_session="+tokens[session]}:{}),...(body===undefined?{}:{Origin:options.origin??origins[site],"Content-Type":"application/json"}),...(options.headers??{})},
  ...(body===undefined?{}:{body:typeof body==="string"?body:JSON.stringify(body)})
 }),env,site,action);
 const row=site=>db.prepare("SELECT * FROM chatbot_configs WHERE site_id=?").get(site);
 const release=site=>db.prepare("SELECT * FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(site);
 return {db,env,tokens,hashes,call,row,release,a,b,reads,writes,setWriteRace(fn,after=false){writeRace=fn;afterWriteRace=after;},setReadRace(fn,after=false){readRace=fn;afterReadRace=after;}};
}
const diff=(f,site=A,actor="a",options)=>f.call("managed-config-diff",site,actor,undefined,options);
const restore=(f,site=A,actor="a",body=confirmed(),options)=>f.call("restore-managed-commands",site,actor,body,options);

test("managed compare is a redacted exact-site command projection, not a full/private workspace backup",async t=>{
 const f=await fixture(t);assert.equal((await diff(f,A,"")).status,401);assert.equal((await diff(f,A,"viewer")).status,403);
 assert.equal((await diff(f,B,"a")).status,401);assert.equal((await diff(f,A,"b")).status,401);
 assert.equal((await diff(f,B,"b",{host:origins[A]})).status,403);
 assert.equal((await diff(f,A,"a",{query:"?site=other"})).status,403);
 const before=[f.row(A),f.row(B),f.release(A),f.release(B)];
 for(const [site,actor] of [[A,"a"],[B,"b"]]){
  const r=await diff(f,site,actor);assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"no-store");
  const d=(await r.json()).data;assert.equal(d.scope,"managed-command-release");assert.equal(d.fullRestoreAvailable,false);
  assert.deepEqual(d.comparedSections,["prefix","commands"]);assert.deepEqual(d.notComparedSections,["timers","moderation","flows","loyalty","viewerRewards"]);
  assert.equal(d.activationVersion,1);assert.equal(d.releaseDraftRevision,1);assert.equal(d.draftRevision,2);assert.equal(d.available,true);assert.equal(d.canRestore,true);assert.equal(d.identical,false);
  assert.deepEqual(d.sections[0].changes,[{id:"common",label:"common",kind:"changed",fields:["template"]},{id:"new",label:"new",kind:"added",fields:[]},{id:"removed",label:"removed",kind:"removed",fields:[]}]);
  assert.equal(d.sections[0].orderChanged,true);assert.deepEqual(d.settings,[{key:"prefix",fields:["prefix"]}]);
  assert.doesNotMatch(JSON.stringify(d),/PRIVATE_TEMPLATE|connection-|attempt-|subscription-|site-default|site-other/);
 }
 assert.deepEqual([f.row(A),f.row(B),f.release(A),f.release(B)],before);assert.equal(f.writes.length,0);
});
test("managed restore copies only prefix and commands to a new draft and retains disabled commands and unrelated modules",async t=>{
 const f=await fixture(t),before=f.row(B),releaseA=f.release(A),releaseB=f.release(B),legacy=f.row(A);
 for(const body of [confirmed({confirm:false}),confirmed({siteId:B}),confirmed({expectedActivationVersion:0}),'{"confirm":false,"confirm":true,"expectedDraftRevision":2,"expectedActivationVersion":1,"expectedReleaseDraftRevision":1}'])assert.equal((await restore(f,A,"a",body)).status,400);
 assert.equal((await restore(f,A,"a",confirmed(),{origin:origins[B]})).status,400);
 assert.equal((await restore(f,A,"a",confirmed(),{headers:{"Sec-Fetch-Site":"cross-site"}})).status,400);
 assert.equal((await restore(f,B,"a")).status,401);assert.equal((await restore(f,A,"viewer")).status,403);
 assert.equal((await restore(f,A,"a",confirmed({expectedReleaseDraftRevision:2}))).status,409);
 const r=await restore(f);assert.equal(r.status,200);const d=(await r.json()).data;
 assert.equal(d.revision,3);assert.equal(d.scope,"managed-command-release");assert.equal(d.activationVersion,1);assert.equal(d.releaseDraftRevision,1);
 assert.equal(d.draft.prefix,f.a.active.prefix);assert.deepEqual(d.draft.commands,f.a.active.commands);assert.equal(d.draft.commands.find(c=>c.id==="disabled").enabled,false);
 const expected=compile(f.a.draft,A,3).draft;
 for(const key of ["timers","moderation","flows","loyalty","viewerRewards"])assert.deepEqual(d.draft[key],expected[key]);
 assert.equal(f.row(A).draft_revision,3);assert.deepEqual(JSON.parse(f.row(A).draft_json),d.draft);assert.equal(f.row(A).active_json,legacy.active_json);assert.equal(f.row(A).active_revision,legacy.active_revision);assert.equal(f.row(A).paused,legacy.paused);
 assert.deepEqual(f.row(B),before);assert.deepEqual(f.release(A),releaseA);assert.deepEqual(f.release(B),releaseB);
 const compared=(await (await diff(f)).json()).data;assert.equal(compared.identical,true);assert.equal(compared.canRestore,false);assert.equal(compared.restoreBlocker,"identical");
 assert.equal((await restore(f)).status,409);
 const restoredA=f.row(A),bResult=await restore(f,B,"b");assert.equal(bResult.status,200);const restoredB=(await bResult.json()).data;
 assert.equal(restoredB.revision,3);assert.deepEqual(restoredB.draft.commands,f.b.active.commands);assert.equal(restoredB.draft.prefix,f.b.active.prefix);
 const expectedB=compile(f.b.draft,B,3).draft;for(const key of ["timers","moderation","flows","loyalty","viewerRewards"])assert.deepEqual(restoredB.draft[key],expectedB[key]);
 assert.doesNotMatch(JSON.stringify(restoredB),/ALPHA_PRIVATE_TEMPLATE/);assert.deepEqual(f.row(A),restoredA);assert.deepEqual(f.release(A),releaseA);assert.deepEqual(f.release(B),releaseB);
});
test("no managed release, corrupt projection, and incompatible timer/flow references fail closed",async t=>{
 const f=await fixture(t);
 f.db.prepare("DELETE FROM twitch_managed_chatbot_command_activations WHERE site_id=?").run(B);
 const none=(await (await diff(f,B,"b")).json()).data;assert.equal(none.available,false);assert.equal(none.canRestore,false);assert.equal(none.fullRestoreAvailable,false);assert.equal((await restore(f,B,"b")).status,409);
 const invalidRef={...timer,rotation:{mode:"sequential",items:[{id:"timer-item",kind:"command",value:"new",weight:1}]}};
 const incompatible=compile({...f.a.draft,timers:[invalidRef]},A,2).draft;
 f.db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").run(JSON.stringify(incompatible),A);
 const timerBlocked=(await (await diff(f)).json()).data;assert.equal(timerBlocked.restoreBlocker,"incompatible-draft");assert.deepEqual(timerBlocked.restoreIssues,[{kind:"timer",id:"stable-timer",commandId:"new",reason:"missing_command"}]);assert.equal(timerBlocked.restoreIssuesTruncated,false);assert.equal((await restore(f)).status,409);
 const invalidFlow={...flow,trigger:{kind:"chat.command",reference:"new"}};
 f.db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").run(JSON.stringify(compile({...f.a.draft,flows:[invalidFlow]},A,2).draft),A);
 const flowBlocked=(await (await diff(f)).json()).data;assert.equal(flowBlocked.restoreBlocker,"incompatible-draft");assert.deepEqual(flowBlocked.restoreIssues,[{kind:"flow",id:"stable-flow",commandId:"new",reason:"missing_command"}]);assert.equal((await restore(f)).status,409);
 const badJson=JSON.parse(f.release(A).compiled_commands_json);badJson.commands.push(badJson.commands[0]);
 f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=2,compiled_commands_json=? WHERE site_id=?").run(JSON.stringify(badJson),A);
 assert.equal((await diff(f)).status,409);assert.equal((await restore(f,A,"a",confirmed({expectedActivationVersion:2}))).status,409);assert.equal(f.row(A).draft_revision,2);
});
test("managed restore fences exact draft and release versions/bytes and initiating session at the atomic update",async t=>{
 const f=await fixture(t),b=f.row(B),old=f.row(A);
 f.setWriteRace(()=>f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=1,activation_version=2,updated_at_ms=101 WHERE site_id=?").run(A));
 assert.equal((await restore(f)).status,409);assert.deepEqual(f.row(A),old);
 const usePaused=confirmed({expectedActivationVersion:2});
 f.setWriteRace(()=>f.db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").run(JSON.stringify({...f.a.draft,prefix:"!"}),A));
 assert.equal((await restore(f,A,"a",usePaused)).status,409);assert.equal(f.row(A).draft_revision,2);
 f.setWriteRace(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(f.hashes.a));
 assert.equal((await restore(f,A,"a",usePaused)).status,403);assert.equal(f.row(A).draft_revision,2);
 // A second browser for the same user must not substitute for the logged-out one.
 assert.equal((await restore(f,A,"a",usePaused)).status,401);
 assert.equal((await diff(f,A,"a2")).status,200);
 f.setWriteRace(()=>f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=?").run(A));
 assert.equal((await restore(f,A,"a2",usePaused)).status,403);assert.equal(f.row(A).draft_revision,2);
 f.db.prepare("UPDATE site_memberships SET status='active' WHERE site_id=?").run(A);
 f.setWriteRace(()=>f.db.prepare("UPDATE sessions SET expires_at='2001-01-01T00:00:00Z' WHERE token_hash=?").run(f.hashes.a2));
 assert.equal((await restore(f,A,"a2",usePaused)).status,403);assert.equal(f.row(A).draft_revision,2);
 f.db.prepare("UPDATE sessions SET expires_at='2999-01-01T00:00:00Z' WHERE token_hash=?").run(f.hashes.a2);
 f.setReadRace(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(f.hashes.a2));
 assert.equal((await diff(f,A,"a2")).status,403);assert.deepEqual(f.row(B),b);assert.equal(f.release(A).paused,1);
});


test('managed history withholds an already-read diff and an authorized committed restore result after session loss',async t=>{
 const f=await fixture(t),b=f.row(B),releaseA=f.release(A),releaseB=f.release(B);
 f.setReadRace(()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(f.hashes.a),true);
 let result=await diff(f,A,'a');assert.equal(result.status,403);assert.equal((await result.json()).data,undefined);
 assert.equal((await diff(f,A,'a2')).status,200);assert.equal((await diff(f,B,'b')).status,200);
 f.setWriteRace(()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(f.hashes.a2),true);
 result=await restore(f,A,'a2');assert.equal(result.status,403);assert.equal((await result.json()).data,undefined);
 assert.equal(f.row(A).draft_revision,3,'authorized CAS persisted before logout');
 assert.deepEqual(f.row(B),b);assert.deepEqual(f.release(A),releaseA);assert.deepEqual(f.release(B),releaseB);
});

test('managed restore CAS requires the same verified request domain even after an authorized release read',async t=>{
 const f=await fixture(t),a=f.row(A),b=f.row(B);
 const hostname=new URL(origins[A]).hostname;
 f.setWriteRace(()=>f.db.prepare("UPDATE site_domains SET verified_at=NULL WHERE hostname=?").run(hostname));
 const r=await restore(f,A,'a');assert.equal(r.status,403);assert.equal((await r.json()).data,undefined);
 assert.deepEqual(f.row(A),a);assert.deepEqual(f.row(B),b);assert.equal((await diff(f,B,'b')).status,200);
});

test("managed compare names removed optional fields and reports exact non-mutating dependency reasons",async t=>{
 const f=await fixture(t);
 const active=compile({...f.a.active,commands:f.a.active.commands.map(c=>c.id==="common"?{...c,publicListed:true}:c)},A,1,{siteId:A,channelId:"100",botUserId:"901"});
 f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=2,compiled_commands_json=? WHERE site_id=?").run(serializeManagedCommandConfig(active.commands,[]),A);
 const previous=f.row(A),peer=f.row(B);
 const compared=(await (await diff(f)).json()).data;assert.deepEqual(compared.sections[0].changes.find(c=>c.id==="common").fields,["publicListed","template"]);assert.deepEqual(compared.restoreIssues,[]);
 const disabledTimer={...timer,enabled:true,rotation:{mode:"sequential",items:[{id:"timer-item",kind:"command",value:"disabled",weight:1}]}};
 const disabledFlow={...flow,enabled:true,trigger:{kind:"chat.command",reference:"disabled"}};
 const other={...timer,id:"another",enabled:false,rotation:{mode:"sequential",items:[{id:"item",kind:"command",value:"new",weight:1}]}};
 const blockedDraft=compile({...f.a.draft,timers:[disabledTimer,other],flows:[disabledFlow]},A,2).draft;
 f.db.prepare("UPDATE chatbot_configs SET draft_json=? WHERE site_id=?").run(JSON.stringify(blockedDraft),A);
 const before=f.row(A),release=f.release(A),r=(await (await diff(f)).json()).data;
 assert.equal(r.restoreBlocker,"incompatible-draft");assert.equal(r.canRestore,false);
 assert.deepEqual(r.restoreIssues,[{kind:"timer",id:"stable-timer",commandId:"disabled",reason:"disabled_command"},{kind:"timer",id:"another",commandId:"new",reason:"missing_command"},{kind:"flow",id:"stable-flow",commandId:"disabled",reason:"disabled_command"}]);
 assert.doesNotMatch(JSON.stringify(r),/PRIVATE_TEMPLATE|connection-|attempt-|subscription-|site-default|site-other/);
 assert.equal((await restore(f,A,"a",confirmed({expectedActivationVersion:2}))).status,409);assert.deepEqual(f.row(A),before);assert.deepEqual(f.release(A),release);assert.deepEqual(f.row(B),peer);assert.equal(f.writes.length,0);
 assert.notDeepEqual(previous,before);
});
