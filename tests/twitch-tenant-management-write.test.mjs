import test,{after} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {generateTenantSessionToken,hashTenantSessionToken} from "../src/core/auth/session.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
// Route imports initialize provider readers; install a deny-by-default mock FIRST.
const originalFetch=globalThis.fetch;let mockFetch=null;
globalThis.fetch=(...args)=>{if(!mockFetch)throw Error("Unmocked network forbidden");return mockFetch(...args);};
const {socialProviderRoute}=await import("../src/routes/integrations/social.ts");
after(()=>{globalThis.fetch=originalFetch;});
const A="site-default",B="site-other",ORIGIN_A="https://creator.test",ORIGIN_B="https://other.test";
const CLIENT="tenant-write-test-client",KEY="synthetic-twitch-encryption",SECRET="synthetic-client-secret";
const SCOPES=["channel:manage:broadcast","channel:manage:schedule","moderator:manage:chat_settings"];
const when=()=>new Date(Date.now()+24*3600000).toISOString();
const segmentBody=()=>({startAt:when(),timezone:"Europe/Budapest",duration:60,isRecurring:true,title:"Private stream title"});
const edits=[
 ["broadcast","POST",{title:"Private title"}],
 ["broadcast","POST",{categoryId:"1234"}],
 ["broadcast","POST",{tags:["Gaming","Magyar"]}],
 ["schedule","POST",segmentBody()],
 ["schedule","PATCH",{segmentId:"collision-segment",title:"Updated private title",confirmRecurringSeriesEdit:true}],
 ["schedule","DELETE",{segmentId:"collision-segment",confirmSeriesDeletion:true}],
 ["schedule-vacation","POST",{enabled:false}],
 ["chat-settings","PATCH",{emoteMode:true,slowMode:false}]
];
async function fixture(t){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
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
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 `);
 const tokens={a:generateTenantSessionToken(),b:generateTenantSessionToken(),viewer:generateTenantSessionToken()};
 const expires=new Date(Date.now()+3600000).toISOString();
 for(const [actor,site,origin,channel] of [["a",A,ORIGIN_A,"100"],["b",B,ORIGIN_B,"101"],["viewer",B,ORIGIN_B,null]]){
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashTenantSessionToken(tokens[actor],site,new Request(origin)),actor,"2999-01-01T00:00:00Z");
  if(channel){
   const access=await encryptTwitchToken(KEY,"token-"+channel),refresh=await encryptTwitchToken(KEY,"refresh-"+channel);
   db.prepare(`INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`).run(
    "link-"+channel,site,actor,channel,"creator_"+channel,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(SCOPES),expires,new Date().toISOString());
  }
 }
 const calls=[];let beforeEpoch,afterAudit,onRead,onWrite,failAudit=false,expectedChannel,foreign=false,missing=false,writeFailure=null;
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{
  bind(...v){params=v;return this;},
  async first(){
   if(beforeEpoch&&sql.includes("AS refreshLock")){const hook=beforeEpoch;beforeEpoch=undefined;hook();}
   return stmt.get(...params)??null;
  },
  async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}
 };},async batch(statements){
  if(failAudit)throw Error("private audit failure");
  const result=await Promise.all(statements.map(s=>s.run()));
  if(afterAudit){const hook=afterAudit;afterAudit=undefined;hook();}
  return result;
 }};
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":A,"other.test":B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:SECRET,TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
 const snapshot=(id,title)=>({id,start_time:when(),end_time:new Date(Date.now()+25*3600000).toISOString(),title,canceled_until:null,category:null,is_recurring:true});
 mockFetch=async(target,init={})=>{
  const u=new URL(String(target)),method=init.method??"GET",body=init.body?JSON.parse(init.body):null;
  calls.push({u,method,body});
  assert.equal(u.origin,"https://api.twitch.tv");assert.equal(init.redirect,"manual");
  assert.equal(u.searchParams.get("broadcaster_id"),expectedChannel);
  assert.equal(init.headers.Authorization,"Bearer token-"+expectedChannel);
  if(u.searchParams.has("moderator_id"))assert.equal(u.searchParams.get("moderator_id"),expectedChannel);
  if(method==="GET"){
   assert.equal(u.pathname,"/helix/schedule");
   const hook=onRead;onRead=undefined;hook?.();
   const id=u.searchParams.get("id");
   return Response.json({data:{broadcaster_id:foreign?"999":expectedChannel,segments:missing?[]:[snapshot(id,"Segment "+expectedChannel)]},pagination:{}});
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE entity_id=?").get((expectedChannel==="100"?A:B)+":"+expectedChannel).n>0,true,"audit precedes provider write");
  const hook=onWrite;onWrite=undefined;hook?.();
  if(writeFailure==="network")throw TypeError("private lost provider response");
  if(writeFailure==="redirect")return new Response(null,{status:302,headers:{Location:"https://invalid.test"}});
  if(writeFailure==="server")return new Response("private failure",{status:503});
  if(u.pathname==="/helix/schedule/segment"&&method==="POST"){
   return Response.json({data:{broadcaster_id:foreign?"999":expectedChannel,segments:[snapshot("collision-segment","Created "+expectedChannel)]}});
  }
  if(u.pathname==="/helix/chat/settings")return Response.json({data:[{broadcaster_id:foreign?"999":expectedChannel,moderator_id:expectedChannel,emote_mode:true,follower_mode:false,subscriber_mode:false,slow_mode:false,unique_chat_mode:false}]});
  return new Response(null,{status:204});
 };
 t.after(()=>{mockFetch=null;});
 function route(action,method,body,{actor="b",site=B,origin=site===A?ORIGIN_A:ORIGIN_B,headers={},confirm=true}={}){
  expectedChannel=site===A?"100":"101";
  const requestBody=confirm?{confirmed:true,expectedBroadcasterId:expectedChannel,...body}:body;
  const req=new Request(origin+"/api/integrations/twitch/"+action,{method,headers:{Cookie:"sanci9517_session="+tokens[actor],Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(requestBody)});
  return socialProviderRoute(req,env,"twitch",action.split("?")[0],site);
 }
 return {db,env,tokens,calls,route,mutations:()=>calls.filter(c=>c.method!=="GET"),audit:()=>db.prepare("SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid").all(),
  atEpoch(fn){beforeEpoch=fn;},auditHook(fn){afterAudit=fn;},readHook(fn){onRead=fn;},writeHook(fn){onWrite=fn;},
  failAudit(value){failAudit=value;},foreign(value){foreign=value;},missing(value){missing=value;},writeFailure(value){writeFailure=value;}};
}
const payload=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get("Cache-Control"),"no-store");return body;};
test("both sites mutate only their own connected channel; new tenant requires confirmation and current page account",async t=>{
 const f=await fixture(t);
 for(const [action,method,body] of edits){
  const before=f.calls.length,priorAudit=f.audit().length;
  await payload(await f.route(action,method,body,{actor:"a"}),401);
  await payload(await f.route(action,method,body,{actor:"viewer"}),403);
  await payload(await f.route(action,method,body,{origin:ORIGIN_A}),401);
  await payload(await f.route(action,method,body,{headers:{Origin:ORIGIN_A}}),403);
  await payload(await f.route(action,method,body,{headers:{"Sec-Fetch-Site":"cross-site"}}),403);
  await payload(await f.route(action,method,body,{confirm:false}),400,"TWITCH_WRITE_CONFIRMATION_REQUIRED");
  await payload(await f.route(action,method,{...body,expectedBroadcasterId:"100"}),409,"TWITCH_CONNECTION_CHANGED");
  await payload(await f.route(action,method,{...body,broadcasterId:"100"}),400);
  assert.equal(f.calls.length,before);assert.equal(f.audit().length,priorAudit);
  const a=await payload(await f.route(action,method,body,{site:A,actor:"a",confirm:false}),200);
  const b=await payload(await f.route(action,method,body,{headers:{"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}}),200);
  assert.doesNotMatch(JSON.stringify(b),/Created 100|token-|refresh-/);
  if(action==="schedule"&&method==="POST"){
   assert.equal(a.data.segment.id,b.data.segment.id);assert.equal(b.data.segment.title,"Created 101");
  }
 }
 assert.equal(f.mutations().length,2*edits.length);
 const audits=f.audit();assert.equal(audits.length,2*edits.length);
 for(let i=0;i<audits.length;i+=2){
  assert.equal(audits[i].entity_id,A+":100");assert.equal(audits[i].user_id,"a");
  assert.equal(audits[i+1].entity_id,B+":101");assert.equal(audits[i+1].user_id,"b");
 }
 assert.doesNotMatch(JSON.stringify(audits),/Private title|Private stream|Updated private|token-|refresh-|Gaming|Magyar/);
});
test("membership revocation at final audit boundary blocks every native provider write",async t=>{
 const f=await fixture(t);
 for(const [action,method,body] of edits){
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  f.auditHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
  const before=f.mutations().length;
  await payload(await f.route(action,method,body),403,"SITE_ACCESS_DENIED");
  assert.equal(f.mutations().length,before);
 }
 assert.equal(f.mutations().length,0);
 assert.equal(f.audit().length,edits.length,"each blocked final attempt leaves only its redacted requested audit");
});
test("schedule pre-read is site/channel scoped; revocation, credential drift, foreign/missing segment and missing series confirmation block mutation",async t=>{
 const f=await fixture(t),body={segmentId:"collision-segment",title:"Private title",confirmRecurringSeriesEdit:true};
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
 await payload(await f.route("schedule","PATCH",body),403);
 assert.equal(f.mutations().length,0);
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.readHook(()=>f.db.exec("UPDATE site_twitch_connections SET broadcaster_id='102' WHERE site_id='site-other'"));
 await payload(await f.route("schedule","DELETE",{segmentId:"collision-segment",confirmSeriesDeletion:true}),409);
 f.db.exec("UPDATE site_twitch_connections SET broadcaster_id='101' WHERE site_id='site-other'");
 f.foreign(true);await payload(await f.route("schedule","PATCH",body),502);f.foreign(false);
 f.missing(true);await payload(await f.route("schedule","DELETE",{segmentId:"collision-segment",confirmSeriesDeletion:true}),404);f.missing(false);
 await payload(await f.route("schedule","PATCH",{segmentId:"collision-segment",title:"No series consent"}),409,"TWITCH_SCHEDULE_RECURRING_EDIT_CONFIRM_REQUIRED");
 assert.equal(f.mutations().length,0);assert.equal(f.audit().length,0,"no effect intent is audited for failed pre-read");
 await payload(await f.route("schedule","DELETE",{segmentId:"collision-segment",confirmSeriesDeletion:true}),200);
 assert.equal(f.mutations().length,1);
});
test("exact validated token, scope, session and audit availability are checked immediately before provider mutation",async t=>{
 const f=await fixture(t),body={title:"Private title"};
 const changed=await encryptTwitchToken(KEY,"new-secret"),restore=await encryptTwitchToken(KEY,"token-101");
 f.atEpoch(()=>f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(changed.ciphertext,changed.iv,B));
 await payload(await f.route("broadcast","POST",body),409);assert.equal(f.audit().length,0);
 f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(restore.ciphertext,restore.iv,B);
 f.auditHook(()=>f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(changed.ciphertext,changed.iv,B));
 await payload(await f.route("broadcast","POST",body),409);assert.equal(f.mutations().length,0);
 f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(restore.ciphertext,restore.iv,B);
 f.auditHook(()=>f.db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'"));
 await payload(await f.route("broadcast","POST",body),403,"TWITCH_BROADCAST_SCOPE_REQUIRED");
 f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
 f.failAudit(true);await payload(await f.route("broadcast","POST",body),503,"TWITCH_WRITE_AUDIT_UNAVAILABLE");f.failAudit(false);
 f.auditHook(()=>f.db.exec("DELETE FROM sessions WHERE user_id='b'"));
 await payload(await f.route("broadcast","POST",body),401);assert.equal(f.mutations().length,0);
 await payload(await f.route("broadcast","POST",body,{site:A,actor:"a",confirm:false}),200);
 assert.equal(f.mutations().length,1);
});
test("uncertain write dispatch never retries; late revocation suppresses response; foreign provider body never leaks",async t=>{
 const f=await fixture(t);
 for(const failure of ["network","server","redirect"]){
  f.writeFailure(failure);
  for(const [action,method,body] of [edits[0],edits[3],edits[7]]){
   const before=f.mutations().length;
   const result=await payload(await f.route(action,method,body),502);
   assert.match(result.error.code,/RESULT_UNCONFIRMED/);assert.equal(f.mutations().length,before+1);
   assert.doesNotMatch(JSON.stringify(result),/private failure|private lost/);
  }
 }
 f.writeFailure(null);f.writeHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
 const before=f.mutations().length;
 await payload(await f.route("chat-settings","PATCH",{emoteMode:true}),409,"TWITCH_WRITE_RESULT_ACCESS_CHANGED");
 assert.equal(f.mutations().length,before+1);
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.foreign(true);
 await payload(await f.route("chat-settings","PATCH",{emoteMode:true}),502,"TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED");
 await payload(await f.route("schedule","POST",segmentBody()),502,"TWITCH_SCHEDULE_RESULT_UNCONFIRMED");
});

test("single final epoch SELECT observes revocation of exact actor's session, site and grant",async t=>{
 const f=await fixture(t);
 // The hook runs inside the final connection SELECT's first(), after the
 // previous authorization query would already have succeeded. These changes
 // must be observed in the SAME snapshot as the credential epoch.
 for(const [action,method,body] of edits){
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='b'")));
  await payload(await f.route(action,method,body),403,"SITE_ACCESS_DENIED");
  f.db.exec("UPDATE site_memberships SET role='admin' WHERE user_id='b'");
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE sites SET status='inactive' WHERE id='site-other'")));
  await payload(await f.route(action,method,body),403,"SITE_ACCESS_DENIED");
  f.db.exec("UPDATE sites SET status='active' WHERE id='site-other'");
  assert.equal(f.mutations().length,0);
 }
 const original=f.db.prepare("SELECT token_hash AS hash FROM sessions WHERE user_id='b'").get().hash;
 const second=await hashTenantSessionToken(generateTenantSessionToken(),B,new Request(ORIGIN_B));
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(second,"b","2999-01-01T00:00:00Z");
 f.auditHook(()=>f.atEpoch(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(original)));
 await payload(await f.route("broadcast","POST",{title:"My title"}),401);
 assert.equal(f.mutations().length,0,"another valid session for the same actor cannot authorize the initiating request");
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(original,"b","2999-01-01T00:00:00Z");
 f.writeHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'")));
 await payload(await f.route("broadcast","POST",{title:"My title"}),409,"TWITCH_WRITE_RESULT_ACCESS_CHANGED");
 assert.equal(f.mutations().length,1,"result is withheld, not retried, if the completed write's final snapshot detects revocation");
});
test("compatibility write keeps exact session and global admin only on active original site when membership is disabled",async t=>{
 const f=await fixture(t),body={title:"Legacy title"},legacy={site:A,actor:"a",confirm:false};
 f.env.SITE_MEMBERSHIP_ENFORCEMENT="disabled";f.db.exec("UPDATE users SET role='admin' WHERE id='a'");
 await payload(await f.route("broadcast","POST",body,legacy),200);
 await payload(await f.route("broadcast","POST",body),403);
 f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE users SET role='viewer' WHERE id='a'")));
 await payload(await f.route("broadcast","POST",body,legacy),403,"FORBIDDEN");
 f.db.exec("UPDATE users SET role='admin' WHERE id='a'");
 f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE sites SET status='inactive' WHERE id='site-default'")));
 await payload(await f.route("broadcast","POST",body,legacy),403,"FORBIDDEN");
 f.db.exec("UPDATE sites SET status='active' WHERE id='site-default'");
 f.auditHook(()=>f.atEpoch(()=>f.db.exec("DELETE FROM sessions WHERE user_id='a'")));
 await payload(await f.route("broadcast","POST",body,legacy),401);
 assert.equal(f.mutations().length,1);
});
