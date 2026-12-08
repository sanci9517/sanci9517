import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "../src/index.ts";
import {hashSessionToken,hashTenantSessionToken,generateTenantSessionToken} from "../src/core/auth/session.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {manageCentralBotModerator} from "../src/core/twitch-managed-bot-moderator.ts";
import {managedBotRegistrationRoute,MANAGED_REGISTRATION_ADMIN_PATH} from "../src/routes/admin/managed-bot-registration.ts";
import {managedBotModeratorRoute,MANAGED_MODERATOR_ADMIN_PATH} from "../src/routes/admin/managed-bot-moderator.ts";
const origin="https://creator.test",site="site-default",path=origin+MANAGED_MODERATOR_ADMIN_PATH;
const manage="channel:manage:moderators",read="moderation:read",bot="channel:bot";
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const expires=()=>new Date(Date.now()+3600000).toISOString();
async function fixture(t,{localScopes=[bot,manage],providerScopes=localScopes,already=false,onRead,onPost,auditFail=false,registration=false}={}){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('site-default','Creator','active'),('site-other','Other','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('creator.test','site-default','verified','2026-01-01'),('other.test','site-other','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1),('outsider','other@test','Other','admin',1);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('admin','site-default','admin','active'),('viewer','site-default','viewer','active'),('outsider','site-other','admin','active');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
 CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
 CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
 for(const u of ["admin","viewer","outsider"])db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken(u),u,"2999-01-01T00:00:00Z");
 const writes=[],calls=[],env={SITE_HOST_BINDINGS:JSON.stringify({"creator.test":site,"other.test":"site-other"}),SITE_MEMBERSHIP_ENFORCEMENT:"enabled",
  TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"secret",TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:origin+"/api/integrations/twitch/chatbot/webhook",TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:"a-distinct-managed-eventsub-root-secret",TWITCH_MANAGED_BOT_USER_ID:"200",
  DB:{prepare(sql){const stmt=db.prepare(sql),query=args=>({first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)}),run:async()=>{writes.push(sql);if(auditFail)throw Error("private D1 error");return {success:true,meta:{changes:Number(stmt.run(...args).changes)}}}});return {...query([]),bind:(...args)=>query(args)};}}};
 const insert=db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)");
 for(const [id,tenant,broadcaster,token] of [["c1",site,"100","tenant_access"],["c2","site-other","300","other_access"]]){
  const enc=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,token);
  insert.run(id,tenant,broadcaster,"connected",JSON.stringify(localScopes),enc.ciphertext,enc.iv,"refresh-placeholder","iv-placeholder",expires(),null,null,null);
 }
 for(const migration of ["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant",...(registration?["0057_twitch_managed_bot_registration_correlation"]:[])])db.exec(readFileSync(new URL("../scripts/pending/"+migration+".sql",import.meta.url),"utf8"));
 const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),Date.now());
 assert.equal(initial.code,"prepared");const r=initial.row;db.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
 const mods=new Set(already?["100"]:[]);const old=globalThis.fetch;
 globalThis.fetch=async(value,init)=>{
  const url=new URL(value);assert.equal(init.redirect,"manual");assert.ok(init.signal);
  if(url.origin==="https://id.twitch.tv"){
   if(registration&&url.pathname==="/oauth2/token"){
    assert.equal(init.method,"POST");assert.equal(new URLSearchParams(init.body).get("grant_type"),"client_credentials");
    calls.push({kind:"app-token"});return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
   }
   assert.equal(url.pathname,"/oauth2/validate");assert.equal(init.method,"GET");
   const token=init.headers.Authorization;calls.push({kind:"validate"});
   if(token==="OAuth operator_access")return Response.json(operator);
   const id=token==="OAuth tenant_access"?"100":token==="OAuth other_access"?"300":null;assert.ok(id);
   return Response.json({client_id:"client",user_id:id,login:"creator",scopes:providerScopes,expires_in:3600});
  }
  assert.equal(url.origin,"https://api.twitch.tv");
  if(registration&&url.pathname==="/helix/eventsub/subscriptions"){
   assert.equal(init.method,"POST");assert.equal(init.headers.Authorization,"Bearer app_access");
   const body=JSON.parse(init.body),broadcaster=body.condition.broadcaster_user_id;assert.ok(["100","300"].includes(broadcaster));assert.equal(body.condition.user_id,"200");
   assert.equal(body.transport.callback,env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL);assert.ok(mods.has(broadcaster),"moderator role verified before registration");
   calls.push({kind:"create",broadcaster});
   return Response.json({data:[{id:"sub-"+broadcaster,status:"webhook_callback_verification_pending",type:body.type,version:body.version,condition:body.condition,transport:{method:"webhook",callback:body.transport.callback}}]},{status:202});
  }
  assert.equal(url.pathname,"/helix/moderation/moderators");
  const broadcaster=url.searchParams.get("broadcaster_id");assert.ok(["100","300"].includes(broadcaster));assert.equal(url.searchParams.get("user_id"),"200");
  assert.equal(init.headers.Authorization,"Bearer "+(broadcaster==="100"?"tenant_access":"other_access"));assert.equal(init.headers["Client-Id"],"client");
  if(init.method==="POST"){calls.push({kind:"grant",broadcaster});if(onPost)return onPost({db,mods,broadcaster});mods.add(broadcaster);return new Response(null,{status:204});}
  calls.push({kind:"read",broadcaster});if(onRead){const response=onRead({db,mods,broadcaster,calls});if(response)return response;}
  return Response.json({data:mods.has(broadcaster)?[{user_id:"200",user_login:"managedbot",user_name:"ManagedBot"}]:[],pagination:{}});
 };
 t.after(()=>globalThis.fetch=old);
 const req=(action="grant",{user="admin",method="POST",url=path,headers={},body}={})=>new Request(url,{method,headers:{...(user?{Cookie:"sanci9517_session="+user}:{}),Origin:origin,"Content-Type":"application/json",...headers},...(method==="POST"?{body:body??JSON.stringify({confirm:true,action})}:{})});
 const route=(action,opts)=>worker.fetch(req(action,opts),env,{});
 const audit=()=>db.prepare("SELECT action,entity_id,metadata_json FROM audit_log").all();
 return {route,req,env,db,calls,writes,audit,mods};
}
const effects=f=>f.calls.filter(x=>x.kind!=="validate");
test("real Worker ingress: explicit one-click grant uses exact creator and managed bot, audit then verifies; existing role no mutation",async t=>{
 const f=await fixture(t);let response=await f.route("grant");assert.equal(response.status,200);assert.equal(response.headers.get("Cache-Control"),"no-store");
 assert.deepEqual(await response.json(),{code:"moderator_verified",canGrant:true});
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"100"},{kind:"grant",broadcaster:"100"},{kind:"read",broadcaster:"100"}]);
 assert.equal(f.audit().length,1);assert.match(f.audit()[0].action,/managed_bot.moderator_requested/);assert.doesNotMatch(JSON.stringify(f.audit()),/tenant_access|operator_access|ciphertext/);
 assert.equal(f.writes.length,1);assert.match(f.writes[0],/^INSERT INTO audit_log/);
 response=await f.route("grant");assert.deepEqual(await response.json(),{code:"moderator_verified",canGrant:true});assert.equal(effects(f).filter(x=>x.kind==="grant").length,1);assert.equal(f.audit().length,1);
});
test("check is read-only, scope must exist locally AND in provider grant, no scope spoof or private data",async t=>{
 const f=await fixture(t,{localScopes:[bot,manage,read],providerScopes:[bot,read]});
 assert.deepEqual(await (await f.route("check")).json(),{code:"moderator_missing",canGrant:false});
 const grant=await f.route("grant");assert.equal(grant.status,403);assert.deepEqual(await grant.json(),{code:"moderator_scope_required",canGrant:false});
 assert.ok(effects(f).every(x=>x.kind==="read"));assert.deepEqual(f.writes,[]);
});
test("provider grant alone cannot bypass local scope and no unnecessary Helix query",async t=>{
 const f=await fixture(t,{localScopes:[bot],providerScopes:[bot,manage]});
 assert.deepEqual(await (await f.route("grant")).json(),{code:"moderator_scope_required",canGrant:false});assert.deepEqual(effects(f),[]);assert.deepEqual(f.writes,[]);
});
test("session, tenant, origin, exact body and feature gates prevent all effects",async t=>{
 const f=await fixture(t);
 for(const [opts,status] of [[{user:null},401],[{user:"viewer"},403],[{user:"outsider"},403],[{method:"GET"},405],[{headers:{Origin:"https://evil.test"}},403],[{headers:{"Sec-Fetch-Site":"cross-site"}},403],[{body:'{"confirm":false,"action":"grant"}'},400],[{body:'{"confirm":true,"action":"grant","botId":"300"}'},400],[{body:'{"confirm":true,"confirm":true,"action":"grant"}'},400],[{body:" ".repeat(129)},400]]){
  assert.equal((await f.route("grant",opts)).status,status);
 }
 assert.equal((await managedBotModeratorRoute(f.req(),f.env,"site-other")).status,404);
 assert.equal((await managedBotModeratorRoute(f.req(),{...f.env,TWITCH_MANAGED_BOT_ENABLED:undefined},site)).status,404);
 assert.deepEqual(f.calls,[]);assert.deepEqual(f.writes,[]);
});
test("channel drift after exact read prevents audit and Twitch mutation",async t=>{
 const f=await fixture(t,{onRead:({db})=>{db.exec("UPDATE site_twitch_connections SET status='revoked' WHERE id='c1'");}});
 assert.deepEqual(await (await f.route("grant")).json(),{code:"connection_changed",canGrant:false});assert.deepEqual(effects(f),[{kind:"read",broadcaster:"100"}]);assert.deepEqual(f.writes,[]);
});
test("audit failure prevents Twitch mutation",async t=>{
 const f=await fixture(t,{auditFail:true});
 assert.deepEqual(await (await f.route("grant")).json(),{code:"storage_unavailable",canGrant:false});assert.deepEqual(effects(f),[{kind:"read",broadcaster:"100"}]);assert.equal(f.audit().length,0);
});
test("uncertain POST is not retried, read-only reconciliation is required; peer channel never affected",async t=>{
 const f=await fixture(t,{onPost:()=>new Response("private provider response",{status:503})});
 assert.deepEqual(await (await f.route("grant")).json(),{code:"role_result_unconfirmed",canGrant:true});
 assert.equal(effects(f).filter(x=>x.kind==="grant").length,1);
 assert.deepEqual(await (await f.route("check")).json(),{code:"moderator_missing",canGrant:true});
 assert.equal(effects(f).filter(x=>x.kind==="grant").length,1);assert.ok(!f.mods.has("300"));
});
test("timeout after successful mutation is reconciled by one exact read, no replay; service stays tenant-scoped",async t=>{
 const f=await fixture(t,{onPost:({mods,broadcaster})=>{mods.add(broadcaster);throw Error("uncertain private provider text");}});
 assert.deepEqual(await manageCentralBotModerator(f.env,"site-other","outsider","grant"),{code:"moderator_verified",canGrant:true});
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"300"},{kind:"grant",broadcaster:"300"},{kind:"read",broadcaster:"300"}]);assert.ok(!f.mods.has("100"));
});
test("definite role conflict does not remove a VIP, unban or retry",async t=>{
 const f=await fixture(t,{onPost:()=>new Response("private VIP or channel eligibility response",{status:422})});
 assert.deepEqual(await (await f.route("grant")).json(),{code:"provider_rejected",canGrant:true});
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"100"},{kind:"grant",broadcaster:"100"},{kind:"read",broadcaster:"100"}]);assert.equal(f.audit().length,1);
});

test("two verified tenants with site-bound sessions grant only their own channel; peer cookies and revoked memberships fail",async t=>{
 const f=await fixture(t);const otherPath="https://other.test"+MANAGED_MODERATOR_ADMIN_PATH;
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const firstCookie=generateTenantSessionToken(),secondCookie=generateTenantSessionToken();
 for(const [id,token,url,tenant] of [["admin",firstCookie,path,site],["outsider",secondCookie,otherPath,"site-other"]]){
  const hash=await hashTenantSessionToken(token,tenant,new Request(url));
  f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,id,"2999-01-01T00:00:00Z");
 }
 const opts=(user,url=otherPath,requestOrigin="https://other.test")=>({user,url,headers:{Origin:requestOrigin}});
 assert.equal((await f.route("grant",opts(firstCookie))).status,401);
 assert.equal((await f.route("grant",opts(secondCookie,path,origin))).status,401);
 assert.equal((await f.route("grant",opts(secondCookie,otherPath,origin))).status,403);
 assert.equal((await f.route("grant",opts(secondCookie))).status,200);
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"300"},{kind:"grant",broadcaster:"300"},{kind:"read",broadcaster:"300"}]);
 assert.equal(f.mods.has("100"),false);
 assert.equal(f.audit()[0].entity_id,"site-other:300");
 f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other' AND user_id='outsider'");
 assert.equal((await f.route("check",opts(secondCookie))).status,403);
 assert.equal(effects(f).length,3);
 assert.equal((await f.route("grant",opts(firstCookie,path,origin))).status,200);
 assert.equal(f.mods.has("100"),true);
});
test("membership revocation between moderator proof and provider mutation stops the write",async t=>{
 const f=await fixture(t,{onRead:({db})=>{db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'");}});
 const response=await f.route("grant");
 assert.equal(response.status,403);
 assert.deepEqual(await response.json(),{code:"connection_changed",canGrant:false});
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"100"}]);
 assert.deepEqual(f.writes,[]);
});
test("logout at moderator audit CAS denies exact initiating session despite another live session; peer tenant unaffected",async t=>{
 const f=await fixture(t);const otherPath="https://other.test"+MANAGED_MODERATOR_ADMIN_PATH;
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const first=generateTenantSessionToken(),second=generateTenantSessionToken(),alternate=generateTenantSessionToken();
 let secondHash;
 for(const [id,token,url,tenant] of [["admin",first,path,site],["outsider",second,otherPath,"site-other"],["outsider",alternate,otherPath,"site-other"]]){
  const hash=await hashTenantSessionToken(token,tenant,new Request(url));
  if(token===second)secondHash=hash;
  f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,id,"2999-01-01T00:00:00Z");
 }
 const rawDB=f.env.DB;let raced=false;
 f.env.DB={prepare(sql){
  const stmt=rawDB.prepare(sql);if(!sql.startsWith("INSERT INTO audit_log"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{
   if(!raced){raced=true;f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(secondHash);}
   return bound.run();
  }};}};
 }};
 const peerOpts={user:second,url:otherPath,headers:{Origin:"https://other.test"}};
 const denied=await f.route("grant",peerOpts);assert.equal(raced,true);assert.equal(denied.status,403);assert.deepEqual(await denied.json(),{code:"connection_changed",canGrant:false});
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"300"}]);assert.equal(f.audit().length,0);
 assert.equal(f.mods.size,0);
 f.env.DB=rawDB;
 const approved=await f.route("grant",{...peerOpts,user:alternate});assert.equal(approved.status,200);
 assert.equal(f.mods.has("300"),true);assert.equal(f.mods.has("100"),false);
 assert.equal((await f.route("grant",{user:first})).status,200);
 assert.deepEqual(f.audit().map(row=>row.entity_id),["site-other:300","site-default:100"]);
});

test("explicit combined setup verifies moderator before one EventSub creation, isolates two tenants and never activates chat",async t=>{
 const f=await fixture(t,{registration:true});
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const otherOrigin="https://other.test",first=generateTenantSessionToken(),second=generateTenantSessionToken();
 for(const [id,token,host,tenant] of [["admin",first,origin,site],["outsider",second,otherOrigin,"site-other"]]){
  const hash=await hashTenantSessionToken(token,tenant,new Request(host));f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,id,"2999-01-01T00:00:00Z");
 }
 const connect=(host,tenant,token)=>managedBotRegistrationRoute(new Request(host+MANAGED_REGISTRATION_ADMIN_PATH,{method:"POST",headers:{Cookie:"sanci9517_session="+token,Origin:host,"Content-Type":"application/json"},body:'{"confirm":true,"action":"connect"}'}),f.env,tenant);
 assert.equal((await connect(otherOrigin,"site-other",first)).status,401);
 let response=await connect(origin,site,first);assert.equal(response.status,200,await response.clone().text());
 assert.deepEqual(await response.json(),{code:"registration_pending",phase:"pending_verification",active:false,moderatorVerified:true,canGrant:true});
 assert.deepEqual(effects(f).filter(r=>r.kind!=="app-token"),[{kind:"read",broadcaster:"100"},{kind:"grant",broadcaster:"100"},{kind:"read",broadcaster:"100"},{kind:"create",broadcaster:"100"}]);
 response=await connect(otherOrigin,"site-other",second);assert.equal(response.status,200,await response.clone().text());
 assert.deepEqual(await response.json(),{code:"registration_pending",phase:"pending_verification",active:false,moderatorVerified:true,canGrant:true});
 assert.deepEqual(f.db.prepare("SELECT site_id,channel_user_id,state FROM twitch_managed_bot_registrations ORDER BY site_id").all().map(row=>({...row})),[
 {site_id:"site-default",channel_user_id:"100",state:"pending_verification"},{site_id:"site-other",channel_user_id:"300",state:"pending_verification"}]);
 assert.deepEqual(f.audit().map(row=>row.entity_id),["site-default:100","site-other:300"]);
 const prior=f.calls.length;response=await connect(origin,site,first);assert.equal(response.status,200);assert.equal((await response.json()).moderatorVerified,false);
 assert.equal(f.calls.length,prior,"no replay of incomplete registration or role mutation");
 assert.equal(f.db.prepare("SELECT count(*) n FROM chatbot_subscriptions").get().n,0);
});

test("combined setup rejects ambiguous moderator role, missing scopes or revoked domain before registration",async t=>{
 const f=await fixture(t,{registration:true,onPost:()=>{throw Error("uncertain moderator response");}});
 const connect=()=>managedBotRegistrationRoute(new Request(origin+MANAGED_REGISTRATION_ADMIN_PATH,{method:"POST",headers:{Cookie:"sanci9517_session=admin",Origin:origin,"Content-Type":"application/json"},body:'{"confirm":true,"action":"connect"}'}),f.env,site);
 let response=await connect();assert.equal(response.status,503,await response.clone().text());assert.deepEqual(await response.json(),{code:"role_result_unconfirmed",phase:"none",active:false,moderatorVerified:false,canGrant:true});
 assert.equal(f.db.prepare("SELECT count(*) n FROM twitch_managed_bot_registrations").get().n,0);
 // Concurrent/repeated confirmed HTTP grant requests are budgeted by the
 // atomic audit intent. No automatic provider write replay.
 response=await connect();assert.equal(response.status,503);assert.equal((await response.json()).code,"role_result_unconfirmed");
 assert.equal(effects(f).filter(x=>x.kind==="grant").length,1);assert.equal(f.audit().length,1);
 f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify([bot]),site);
 response=await connect();assert.equal(response.status,403);assert.equal((await response.json()).code,"moderator_scope_required");
 assert.equal(effects(f).filter(x=>x.kind==="create").length,0);
});

test("moderator verified-domain revocation at audit CAS is atomic, peer remains authorized",async t=>{
 const f=await fixture(t),rawDB=f.env.DB;
 f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);if(!sql.startsWith("INSERT INTO audit_log"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{f.db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='creator.test'");return bound.run();}};}};
 }};
 const response=await f.route("grant");assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"connection_changed",canGrant:false});
 assert.deepEqual(effects(f),[{kind:"read",broadcaster:"100"}]);assert.equal(f.audit().length,0);assert.equal(f.mods.size,0);
});

test("concurrent explicit moderator confirmations perform at most one Twitch POST",async t=>{
 let release,readers=0;const barrier=new Promise(resolve=>{release=resolve;});
 const f=await fixture(t,{onRead:()=>{
  readers++;if(readers>2)return undefined;
  if(readers===2)release();
  return barrier.then(()=>Response.json({data:[],pagination:{}}));
 }});
 const responses=await Promise.all([f.route("grant"),f.route("grant")]);
 const codes=await Promise.all(responses.map(r=>r.json()));
 assert.deepEqual(codes.map(r=>r.code).sort(),["moderator_verified","role_result_unconfirmed"]);
 assert.equal(effects(f).filter(x=>x.kind==="grant").length,1);assert.equal(f.audit().length,1);
});

test("combined setup cannot register a different connection after moderator role mutation",async t=>{
 const f=await fixture(t,{registration:true,onRead:({db,mods,broadcaster})=>{
  if(mods.has(broadcaster))db.exec("UPDATE site_twitch_connections SET id='new-connection' WHERE site_id='site-default'");
 }});
 const response=await managedBotRegistrationRoute(new Request(origin+MANAGED_REGISTRATION_ADMIN_PATH,{method:"POST",headers:{Cookie:"sanci9517_session=admin",Origin:origin,"Content-Type":"application/json"},body:'{"confirm":true,"action":"connect"}'}),f.env,site);
 assert.equal(response.status,409,await response.clone().text());assert.equal((await response.json()).code,"connection_changed");
 assert.equal(f.mods.has("100"),true);assert.equal(f.mods.has("300"),false);
 assert.equal(effects(f).filter(x=>x.kind==="create").length,0);
 assert.equal(f.db.prepare("SELECT count(*) n FROM twitch_managed_bot_registrations").get().n,0);
});
