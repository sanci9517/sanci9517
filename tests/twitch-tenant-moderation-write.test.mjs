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
const SCOPES=["moderator:manage:banned_users","moderator:manage:automod_settings","moderator:manage:shield_mode","moderator:manage:warnings","moderator:manage:blocked_terms","moderator:manage:unban_requests","channel:manage:moderators","channel:manage:vips"];
const ID="colliding-logical-id",USER="9001";
const edits=[
 ["moderation-bans","POST",{action:"ban",ban:{userId:USER,duration:600,reason:"Private reason"}},SCOPES[0]],
 ["moderation-bans","POST",{action:"unban",userId:USER},SCOPES[0]],
 ["moderation-controls","POST",{action:"automod-settings",settings:{overallLevel:2}},SCOPES[1]],
 ["moderation-controls","POST",{action:"shield-mode",active:true},SCOPES[2]],
 ["moderation-controls","POST",{action:"warn",warning:{userId:USER,reason:"Private warning"}},SCOPES[3]],
 ["moderation-blocked-terms","POST",{text:"Private blocked phrase"},SCOPES[4]],
 ["moderation-blocked-terms","DELETE",{id:ID},SCOPES[4]],
 ["unban-requests","PATCH",{id:ID,status:"approved",resolutionText:"Private resolution"},SCOPES[5]],
 ["unban-requests","PATCH",{id:ID,status:"denied",resolutionText:"Private resolution"},SCOPES[5]],
 ["channel-roles","POST",{kind:"moderators",userId:USER},SCOPES[6]],
 ["channel-roles","DELETE",{kind:"moderators",userId:USER},SCOPES[6]],
 ["channel-roles","POST",{kind:"vips",userId:USER},SCOPES[7]],
 ["channel-roles","DELETE",{kind:"vips",userId:USER},SCOPES[7]]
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
 const calls=[];let beforeEpoch,afterAudit,onRead,onWrite,failAudit=false,expectedChannel,foreign=false,wrongWriteId=false,writeFailure=null;const effects=[];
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
 const date="2026-12-05T02:00:00Z";
 mockFetch=async(target,init={})=>{
  const u=new URL(String(target)),method=init.method??"GET",body=init.body?JSON.parse(init.body):null;
  calls.push({u,method,body});assert.equal(u.origin,"https://api.twitch.tv");assert.equal(init.redirect,"manual");
  assert.notEqual(method,"GET","these Helix effects use exact server-derived channel + target IDs, no unbounded scans");
  assert.equal(u.searchParams.get("broadcaster_id"),expectedChannel);assert.equal(init.headers.Authorization,"Bearer token-"+expectedChannel);
  if(!["/helix/moderation/moderators","/helix/channels/vips"].includes(u.pathname))assert.equal(u.searchParams.get("moderator_id"),expectedChannel);
  assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE entity_id=?").get((expectedChannel==="100"?A:B)+":"+expectedChannel).n>0,true);
  const hook=onWrite;onWrite=undefined;hook?.();
  if(writeFailure==="network")throw TypeError("private lost provider response");
  if(writeFailure==="redirect")return new Response(null,{status:302,headers:{Location:"https://invalid.test"}});
  if(writeFailure==="server")return new Response("private failure",{status:503});
  if(u.searchParams.get("id")==="first-site-only"||u.searchParams.get("unban_request_id")==="first-site-only"){
   if(expectedChannel!=="100")return new Response("private provider 404",{status:404});
  }
  effects.push({method,path:u.pathname,channel:expectedChannel});
  const providerChannel=foreign?"999":expectedChannel;
  const identity={broadcaster_id:providerChannel,moderator_id:expectedChannel};
  if(u.pathname==="/helix/moderation/bans"&&method==="POST"){
   assert.equal(body.data.user_id,USER);return Response.json({data:[{...identity,user_id:wrongWriteId?"9999":USER,created_at:date,end_time:date}]});
  }
  if(u.pathname==="/helix/moderation/automod/settings")return Response.json({data:[{...identity,overall_level:body.overall_level}]});
  if(u.pathname==="/helix/moderation/shield_mode")return Response.json({data:[{...identity,is_active:body.is_active,last_activated_at:date}]});
  if(u.pathname==="/helix/moderation/warnings")return Response.json({data:[{...identity,user_id:wrongWriteId?"9999":USER,reason:body.data.reason}]});
  if(u.pathname==="/helix/moderation/blocked_terms"&&method==="POST")return Response.json({data:[{...identity,id:ID,text:"Private blocked phrase"}]});
  if(u.pathname==="/helix/moderation/unban_requests")return Response.json({data:[{...identity,id:wrongWriteId?"wrong":u.searchParams.get("unban_request_id"),status:u.searchParams.get("status"),resolution_text:"Private resolution"}]});
  assert(method==="DELETE"||["/helix/moderation/moderators","/helix/channels/vips"].includes(u.pathname));
  return new Response(null,{status:204});
 };
 t.after(()=>{mockFetch=null;});
 function route(action,method,body,{actor="b",site=B,origin=site===A?ORIGIN_A:ORIGIN_B,headers={},confirm=true}={}){
  expectedChannel=site===A?"100":"101";
  const requestBody=confirm?{confirmed:true,...(site===B?{expectedBroadcasterId:expectedChannel}:{}),...body}:body;
  const req=new Request(origin+"/api/integrations/twitch/"+action,{method,headers:{Cookie:"sanci9517_session="+tokens[actor],Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(requestBody)});
  return socialProviderRoute(req,env,"twitch",action.split("?")[0],site);
 }
 return {db,env,tokens,calls,effects,route,mutations:()=>calls.filter(c=>c.method!=="GET"),audit:()=>db.prepare("SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid").all(),
  atEpoch(fn){beforeEpoch=fn;},auditHook(fn){afterAudit=fn;},readHook(fn){onRead=fn;},writeHook(fn){onWrite=fn;},
  failAudit(value){failAudit=value;},foreign(value){foreign=value;},writeFailure(value){writeFailure=value;},wrongWriteId(value){wrongWriteId=value;}};
}
const payload=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get("Cache-Control"),"no-store");return body;};
test("all native moderation writes are exact-site bound; confirmation and obsolete page identity fail closed",async t=>{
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
  await payload(await f.route(action,method,{...body,broadcaster_id:"100"}),400);
  assert.equal(f.calls.length,before);assert.equal(f.audit().length,priorAudit);
  const a=await payload(await f.route(action,method,body,{site:A,actor:"a"}),200);
  const b=await payload(await f.route(action,method,body,{headers:{"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}}),200);
  assert.doesNotMatch(JSON.stringify(b),/Private |token-|refresh-|broadcaster_id|moderator_id/);
  if(action==="moderation-blocked-terms"&&method==="POST")assert.equal(a.data.term.id,b.data.term.id,"collision is valid independently on each tenant");
  if(action==="unban-requests")assert.equal(a.data.result.id,b.data.result.id);
 }
 assert.equal(f.calls.length,2*edits.length);assert.equal(f.effects.length,2*edits.length);
 const audits=f.audit();assert.equal(audits.length,2*edits.length);
 for(let i=0;i<audits.length;i+=2){assert.equal(audits[i].entity_id,A+":100");assert.equal(audits[i].user_id,"a");assert.equal(audits[i+1].entity_id,B+":101");assert.equal(audits[i+1].user_id,"b");}
 assert.doesNotMatch(JSON.stringify(audits),/Private |9001|token-|refresh-|colliding-logical-id/);
 for(const [action,method,body] of [edits[6],edits[7]]){
  const previous=f.effects.length;await payload(await f.route(action,method,{...body,id:"first-site-only"}),404);assert.equal(f.effects.length,previous,"a guessed ID never changes another tenant's channel");
  await payload(await f.route(action,method,{...body,id:"first-site-only"},{site:A,actor:"a"}),200);assert.equal(f.effects.at(-1).channel,"100");
 }
});
test("role, site, session and exact write grant are rechecked after audit, before every moderation effect",async t=>{
 const f=await fixture(t);const originalIv=f.db.prepare("SELECT refresh_token_iv AS iv FROM site_twitch_connections WHERE site_id=?").get(B).iv;
 for(const [action,method,body,scope] of edits){
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'")));
  await payload(await f.route(action,method,body),403,"SITE_ACCESS_DENIED");
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  const removed=SCOPES.filter(v=>v!==scope);f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(removed),B);
  await payload(await f.route(action,method,body),403);
  f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
  f.auditHook(()=>f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(removed),B));
  await payload(await f.route(action,method,body),403);f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
  f.auditHook(()=>f.db.exec("UPDATE site_twitch_connections SET refresh_token_iv='other-epoch' WHERE site_id='site-other'"));
  await payload(await f.route(action,method,body),409,"TWITCH_CONNECTION_CHANGED");f.db.prepare("UPDATE site_twitch_connections SET refresh_token_iv=? WHERE site_id=?").run(originalIv,B);
  f.auditHook(()=>f.db.exec("UPDATE sites SET status='inactive' WHERE id='site-other'"));assert((await f.route(action,method,body)).status>=400);f.db.exec("UPDATE sites SET status='active' WHERE id='site-other'");
  f.failAudit(true);await payload(await f.route(action,method,body),503,"TWITCH_WRITE_AUDIT_UNAVAILABLE");f.failAudit(false);
  assert.equal(f.calls.length,0);
 }
 const [action,method,body]=edits[0];f.auditHook(()=>f.db.exec("DELETE FROM sessions WHERE user_id='b'"));await payload(await f.route(action,method,body),401);assert.equal(f.calls.length,0);
});
test("uncertain moderation writes never retry and post-effect role revocation suppresses every result",async t=>{
 const f=await fixture(t);
 for(const [action,method,body] of edits){
  for(const failure of ["network","server","redirect"]){
   f.writeFailure(failure);const before=f.calls.length;const result=await payload(await f.route(action,method,body),502);
   assert.equal(f.calls.length,before+1);assert.doesNotMatch(JSON.stringify(result),/private |invalid.test|token-/);
  }
  f.writeFailure(null);f.writeHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
  const before=f.calls.length;await payload(await f.route(action,method,body),409,"TWITCH_WRITE_RESULT_ACCESS_CHANGED");assert.equal(f.calls.length,before+1);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 }
 for(const [action,method,body] of [edits[0],edits[2],edits[3],edits[4],edits[5],edits[7]]){
  f.foreign(true);await payload(await f.route(action,method,body),502);f.foreign(false);
 }
 for(const [action,method,body] of [edits[0],edits[4],edits[7]]){
  f.wrongWriteId(true);await payload(await f.route(action,method,body),502);f.wrongWriteId(false);
 }
});
