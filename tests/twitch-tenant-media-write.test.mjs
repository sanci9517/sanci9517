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
const SCOPES=["user:write:chat","moderator:manage:chat_messages","moderator:manage:announcements","channel:manage:ads","channel:edit:commercial","clips:edit","channel:manage:clips","channel:manage:broadcast"];
const VOD="1111111111",ID="CollisionClip";
const edits=[
 ["chat-message",{message:"Private message"},SCOPES[0]],
 ["chat-message",{message:"Private pinned message",pin:true},SCOPES[1]],
 ["chat-announcement",{message:"Private announcement",color:"purple"},SCOPES[2]],
 ["ads",{confirmed:true},SCOPES[3]],
 ["commercial",{length:60,confirmed:true},SCOPES[4]],
 ["clips",{title:"Private clip title",duration:30},SCOPES[5]],
 ["vod-clips",{vodId:VOD,title:"Private VOD clip title",duration:30,vodOffset:300},SCOPES[6]],
 ["markers",{description:"Private marker description"},SCOPES[7]]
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
 const calls=[];let beforeEpoch,afterAudit,onRead,onWrite,failAudit=false,expectedChannel,foreign=false,missing=false,writeFailure=null,sharedMode="none";const effects=[];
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
  assert.equal(init.headers.Authorization,"Bearer token-"+expectedChannel);
  if(method==="GET"&&u.pathname==="/helix/shared_chat/session"){
   assert.equal(u.searchParams.get("broadcaster_id"),expectedChannel);
   const hook=onRead;onRead=undefined;hook?.();
   if(sharedMode==="network")throw TypeError("private shared read failure");
   if(sharedMode==="status")return new Response(null,{status:503});
   if(sharedMode==="malformed")return Response.json({data:[{private:"foreign participant"}]});
   if(sharedMode==="active")return Response.json({data:[{session_id:"shared-session",host_broadcaster_id:expectedChannel,participants:[{broadcaster_id:expectedChannel},{broadcaster_id:"888"}],created_at:date,updated_at:date}]});
   return Response.json({data:[]});
  }
  if(method==="GET"){
   assert.equal(u.pathname,"/helix/videos");const hook=onRead;onRead=undefined;hook?.();
   const id=u.searchParams.get("id");
   const owner=id==="2222222222"?"100":foreign?"999":expectedChannel;
   return Response.json({data:missing?[]:[{id,user_id:owner,type:"archive",duration:"1h"}]});
  }
  assert.equal(u.searchParams.get("broadcaster_id")??body?.broadcaster_id??body?.user_id,expectedChannel);
  if(u.pathname==="/helix/chat/messages")assert.equal(body.sender_id,expectedChannel);
  if(u.pathname==="/helix/chat/announcements")assert.equal(u.searchParams.get("moderator_id"),expectedChannel);
  if(u.pathname==="/helix/videos/clips")assert.equal(u.searchParams.get("editor_id"),expectedChannel);
  assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE entity_id=?").get((expectedChannel==="100"?A:B)+":"+expectedChannel).n>0,true);
  const hook=onWrite;onWrite=undefined;hook?.();
  if(writeFailure==="network")throw TypeError("private lost provider response");
  if(writeFailure==="redirect")return new Response(null,{status:302,headers:{Location:"https://invalid.test"}});
  if(writeFailure==="server")return new Response("private failure",{status:503});
  effects.push({method,path:u.pathname,channel:expectedChannel});
  const broadcaster_id=foreign?"999":expectedChannel;
  if(u.pathname==="/helix/chat/messages")return Response.json({data:[{broadcaster_id,sender_id:expectedChannel,message_id:ID,is_sent:true}]});
  if(u.pathname==="/helix/chat/announcements")return new Response(null,{status:204});
  if(u.pathname==="/helix/channels/ads/schedule/snooze")return Response.json({data:[{broadcaster_id,snooze_count:1,snooze_refresh_at:1700000500,next_ad_at:1700000800}]});
  if(u.pathname==="/helix/channels/commercial")return Response.json({data:[{broadcaster_id,length:body.length,message:"Commercial started",retry_after:300}]});
  if(u.pathname==="/helix/clips"||u.pathname==="/helix/videos/clips")return Response.json({data:[{broadcaster_id,id:ID,edit_url:`https://www.twitch.tv/creator_${expectedChannel}/clip/${ID}`}]},{status:202});
  assert.equal(u.pathname,"/helix/streams/markers");return Response.json({data:[{user_id:broadcaster_id,id:ID,created_at:date,position_seconds:180}]});
 };
 t.after(()=>{mockFetch=null;});
 function route(action,body,{actor="b",site=B,origin=site===A?ORIGIN_A:ORIGIN_B,headers={},confirm=true}={}){
  expectedChannel=site===A?"100":"101";
  const requestBody=confirm?{confirmed:true,expectedBroadcasterId:expectedChannel,...body}:body;
  const req=new Request(origin+"/api/integrations/twitch/"+action,{method:"POST",headers:{Cookie:"sanci9517_session="+tokens[actor],Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(requestBody)});
  return socialProviderRoute(req,env,"twitch",action.split("?")[0],site);
 }
 return {db,env,tokens,calls,effects,route,mutations:()=>calls.filter(c=>c.method!=="GET"),audit:()=>db.prepare("SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid").all(),
  atEpoch(fn){beforeEpoch=fn;},auditHook(fn){afterAudit=fn;},readHook(fn){onRead=fn;},writeHook(fn){onWrite=fn;},
  failAudit(value){failAudit=value;},foreign(value){foreign=value;},writeFailure(value){writeFailure=value;} ,missing(value){missing=value;},shared(value){sharedMode=value;}};
}
const payload=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get("Cache-Control"),"no-store");return body;};
test("eight native viewer-visible media and ads mutations are exact tenant/channel bound",async t=>{
 const f=await fixture(t);
 for(const [action,body] of edits){
  const before=f.calls.length,priorAudit=f.audit().length;
  await payload(await f.route(action,body,{actor:"a"}),401);
  await payload(await f.route(action,body,{actor:"viewer"}),403);
  await payload(await f.route(action,body,{origin:ORIGIN_A}),401);
  await payload(await f.route(action,body,{headers:{Origin:ORIGIN_A}}),403);
  await payload(await f.route(action,body,{headers:{"Sec-Fetch-Site":"same-site"}}),403);
  await payload(await f.route(action,{...body,confirmed:false}),400,"TWITCH_WRITE_CONFIRMATION_REQUIRED");
  await payload(await f.route(action,{...body,expectedBroadcasterId:"100"}),409,"TWITCH_CONNECTION_CHANGED");
  await payload(await f.route(action,{...body,broadcaster_id:"100"}),400);
  assert.equal(f.calls.length,before);assert.equal(f.audit().length,priorAudit);
  const a=await payload(await f.route(action,body,{site:A,actor:"a",confirm:false}),200);
  const b=await payload(await f.route(action,body,{headers:{"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}}),200);
  assert.doesNotMatch(JSON.stringify(b),/creator_100|token-|refresh-|broadcaster_id|sender_id/);
  if(action==="clips"||action==="vod-clips"){
   assert.equal(a.data.clip.id,b.data.clip.id);assert.equal(b.data.clip.editUrl,`https://www.twitch.tv/creator_101/clip/${ID}`);
  }
 }
 assert.equal(f.mutations().length,2*edits.length);assert.equal(f.effects.length,2*edits.length);
 const audits=f.audit();assert.equal(audits.length,2*edits.length);
 for(let i=0;i<audits.length;i+=2){assert.equal(audits[i].entity_id,A+":100");assert.equal(audits[i].user_id,"a");assert.equal(audits[i+1].entity_id,B+":101");assert.equal(audits[i+1].user_id,"b");}
 assert.doesNotMatch(JSON.stringify(audits),/Private |token-|refresh-|CollisionClip/);
});
test("exact role/session/site/grant/credential snapshot and audit are adjacent to every provider mutation",async t=>{
 const f=await fixture(t),originalIv=f.db.prepare("SELECT refresh_token_iv AS iv FROM site_twitch_connections WHERE site_id=?").get(B).iv;
 for(const [action,body,scope] of edits){
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='b'")));
  await payload(await f.route(action,body),403,"SITE_ACCESS_DENIED");f.db.exec("UPDATE site_memberships SET role='admin' WHERE user_id='b'");
  const removed=SCOPES.filter(v=>v!==scope);f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(removed),B);
  await payload(await f.route(action,body),403);f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
  f.auditHook(()=>f.atEpoch(()=>f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(removed),B)));
  // Pin needs BOTH scopes; losing pin while keeping chat write changes the
  // exact scope epoch and fails even though chat write alone remains valid.
  await payload(await f.route(action,body),body.pin?409:403);f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_twitch_connections SET refresh_token_iv='other-epoch' WHERE site_id='site-other'")));
  await payload(await f.route(action,body),409,"TWITCH_CONNECTION_CHANGED");f.db.prepare("UPDATE site_twitch_connections SET refresh_token_iv=? WHERE site_id=?").run(originalIv,B);
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE sites SET status='inactive' WHERE id='site-other'")));await payload(await f.route(action,body),403);f.db.exec("UPDATE sites SET status='active' WHERE id='site-other'");
  f.failAudit(true);await payload(await f.route(action,body),503,"TWITCH_WRITE_AUDIT_UNAVAILABLE");f.failAudit(false);
  assert.equal(f.mutations().length,0);
 }
 f.auditHook(()=>f.atEpoch(()=>f.db.exec("DELETE FROM sessions WHERE user_id='b'")));await payload(await f.route("chat-message",edits[0][1]),401);assert.equal(f.mutations().length,0);
});
test("VOD clip verifies current archive ownership and fences provider pre-read before any create",async t=>{
 const f=await fixture(t),body=edits[6][1];
 f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));await payload(await f.route("vod-clips",body),403);assert.equal(f.mutations().length,0);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.foreign(true);await payload(await f.route("vod-clips",body),409,"TWITCH_VOD_CLIP_NOT_AVAILABLE");f.foreign(false);
 f.missing(true);await payload(await f.route("vod-clips",body),502,"TWITCH_VOD_CLIP_INVALID_RESPONSE");f.missing(false);
 await payload(await f.route("vod-clips",{...body,vodId:"2222222222"}),409,"TWITCH_VOD_CLIP_NOT_AVAILABLE");
 assert.equal(f.mutations().length,0);assert.equal(f.audit().length,0);
 await payload(await f.route("vod-clips",{...body,vodId:"2222222222"},{site:A,actor:"a",confirm:false}),200);
 assert.equal(f.mutations().length,1);assert.equal(f.effects[0].channel,"100");
});
test("uncertain or foreign responses never retry and late revocation suppresses every effect result",async t=>{
 const f=await fixture(t);
 for(const [action,body] of edits){
  for(const failure of ["network","server","redirect"]){
   f.writeFailure(failure);const before=f.mutations().length;const result=await payload(await f.route(action,body),502);
   assert.match(result.error.code,/RESULT_UNCONFIRMED/);assert.equal(f.mutations().length,before+1);assert.doesNotMatch(JSON.stringify(result),/private |invalid.test|token-/);
  }
  f.writeFailure(null);f.writeHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'")));
  const before=f.mutations().length;await payload(await f.route(action,body),409,"TWITCH_WRITE_RESULT_ACCESS_CHANGED");assert.equal(f.mutations().length,before+1);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  if(action!=="chat-announcement"){
   f.writeHook(()=>f.foreign(true));await payload(await f.route(action,body),502);f.foreign(false);
  }
 }
});

test("chat and announcements refuse active, malformed or unavailable Shared Chat for both tenants without disclosing participants or dispatching",async t=>{
 const f=await fixture(t);
 for(const [site,actor] of [[A,"a"],[B,"b"]]){
  for(const [action,body] of edits.slice(0,3)){
   for(const [mode,status,code] of [["active",409,"TWITCH_SHARED_CHAT_ACTIVE"],["network",502,"TWITCH_SHARED_CHAT_UNVERIFIED"],["status",502,"TWITCH_SHARED_CHAT_UNVERIFIED"],["malformed",502,"TWITCH_SHARED_CHAT_UNVERIFIED"]]){
    f.shared(mode);
    const r=await payload(await f.route(action,body,{site,actor}),status,code);
    assert.doesNotMatch(JSON.stringify(r),/888|shared-session|foreign participant|private shared/);
   }
  }
 }
 assert.equal(f.mutations().length,0);assert.equal(f.audit().length,0);
 f.shared("none");f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
 await payload(await f.route("chat-message",edits[0][1]),403,"SITE_ACCESS_DENIED");
 assert.equal(f.mutations().length,0);assert.equal(f.audit().length,0);
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.readHook(()=>f.db.exec("DELETE FROM sessions WHERE user_id='b'"));
 await payload(await f.route("chat-announcement",edits[2][1]),401,"UNAUTHORIZED");
 assert.equal(f.mutations().length,0);assert.equal(f.audit().length,0);
});

test("verified host and app credential changes fence every native media mutation, including first tenant",async t=>{
 const f=await fixture(t);
 for(const [site,actor,hostname] of [[A,"a","creator.test"],[B,"b","other.test"]]){
  for(const [action,body] of edits){
   f.auditHook(()=>f.db.prepare("UPDATE site_domains SET status='pending' WHERE hostname=?").run(hostname));
   await payload(await f.route(action,body,{site,actor}),403,"SITE_ACCESS_DENIED");
   f.db.prepare("UPDATE site_domains SET status='verified' WHERE hostname=?").run(hostname);
   f.auditHook(()=>{f.env.TWITCH_CLIENT_SECRET="changed-secret";});
   await payload(await f.route(action,body,{site,actor}),409,"TWITCH_CONNECTION_CHANGED");
   f.env.TWITCH_CLIENT_SECRET=SECRET;
  }
 }
 assert.equal(f.mutations().length,0);
});
