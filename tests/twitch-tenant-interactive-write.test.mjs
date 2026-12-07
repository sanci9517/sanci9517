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
const SCOPES=["channel:manage:polls","channel:manage:predictions","channel:manage:redemptions"];
const ID="ed961efd-8a3f-4cf5-a9d0-e616c590cd2a",WRONG="1a2b3c4d-1234-5678-9abc-123456789abc";
const YES="4c123012-1351-4f33-84b7-43856e7a0f47",NO="279087e3-54a7-467e-bcd0-c1393fcea4f0";
const REDEEM=["987654321","987654322"];
const settings={title:"Private Reward",cost:1000,prompt:"Private prompt",backgroundColor:"#9147FF",enabled:true,userInputRequired:false,maxPerStreamEnabled:true,maxPerStream:10,maxPerUserPerStreamEnabled:true,maxPerUserPerStream:2,globalCooldownEnabled:true,globalCooldownSeconds:30,paused:false,skipRequestQueue:false};
const edits=[
 ["polls",{action:"create",title:"Private poll",choices:[{title:"First"},{title:"Second"}],duration:300,channelPointsVotingEnabled:false,channelPointsPerVote:0}],
 ["polls",{action:"end",id:ID,status:"TERMINATED"}],
 ["predictions",{action:"create",title:"Private prediction",outcomes:[{title:"First"},{title:"Second"}],window:300}],
 ["predictions",{action:"end",id:ID,status:"RESOLVED",winningOutcomeId:YES}],
 ["channel-points",{action:"create",settings}],
 ["channel-points",{action:"update",rewardId:ID,settings}],
 ["channel-points",{action:"delete",rewardId:ID,confirm:true}],
 ["channel-points",{action:"redemption-status",rewardId:ID,redemptionId:REDEEM[0],status:"CANCELED",confirm:true}],
 ["channel-points",{action:"redemption-bulk-status",rewardId:ID,redemptionIds:REDEEM,status:"FULFILLED",confirm:true}]
];
const preReads=edits.filter(([,body])=>body.action!=="create");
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
 const calls=[];let beforeEpoch,afterAudit,onRead,onWrite,failAudit=false,expectedChannel,foreign=false,missing=false,wrongWriteId=false,partial=false,writeFailure=null;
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
 const providerChannel=()=>foreign?"999":expectedChannel;
 const title=()=>"Own channel "+expectedChannel;
 const poll=(status)=>({id:ID,broadcaster_id:providerChannel(),title:title(),ended_at:status==="ACTIVE"?null:date,choices:[{id:YES,title:"First",votes:0,channel_points_votes:0},{id:NO,title:"Second",votes:0,channel_points_votes:0}],channel_points_voting_enabled:false,channel_points_per_vote:0,status,duration:300,started_at:date});
 const prediction=(status,winning)=>({id:ID,broadcaster_id:providerChannel(),title:title(),outcomes:[{id:YES,title:"First",users:0,channel_points:0},{id:NO,title:"Second",users:0,channel_points:0}],status,winning_outcome_id:winning??null,prediction_window:300,created_at:date,locked_at:status==="ACTIVE"?null:date,ended_at:status==="RESOLVED"?date:null});
 const reward=(id=ID)=>({id,broadcaster_id:providerChannel(),title:title(),prompt:"Own prompt",cost:1000,background_color:"#9147FF",is_enabled:true,is_user_input_required:false,is_paused:false,is_in_stock:true,should_redemptions_skip_request_queue:false,redemptions_redeemed_current_stream:0,cooldown_expires_at:null,max_per_stream_setting:{is_enabled:true,max_per_stream:10},max_per_user_per_stream_setting:{is_enabled:true,max_per_user_per_stream:2},global_cooldown_setting:{is_enabled:true,global_cooldown_seconds:30}});
 const redemption=(id,status)=>({id,broadcaster_id:providerChannel(),user_id:"123456789012",user_name:"viewer_"+expectedChannel,user_login:"viewer_"+expectedChannel,user_input:"Own input "+expectedChannel,status,redeemed_at:date,reward:{id:ID,title:title(),prompt:"Own prompt",cost:1000}});
 mockFetch=async(target,init={})=>{
  const u=new URL(String(target)),method=init.method??"GET",body=init.body?JSON.parse(init.body):null;
  calls.push({u,method,body});assert.equal(u.origin,"https://api.twitch.tv");assert.equal(init.redirect,"manual");
  assert.equal(u.searchParams.get("broadcaster_id")??body?.broadcaster_id,expectedChannel);
  assert.equal(init.headers.Authorization,"Bearer token-"+expectedChannel);
  if(method==="GET"){
   const hook=onRead;onRead=undefined;hook?.();
   if(missing)return Response.json({data:[]});
   if(u.pathname==="/helix/polls"){assert.equal(u.searchParams.get("id"),ID);return Response.json({data:[poll("ACTIVE")]});}
   if(u.pathname==="/helix/predictions"){assert.equal(u.searchParams.get("id"),ID);return Response.json({data:[prediction("LOCKED")]});}
   if(u.pathname.endsWith("/custom_rewards")){assert.equal(u.searchParams.get("id"),ID);assert.equal(u.searchParams.get("only_manageable_rewards"),"true");return Response.json({data:[reward()]});}
   assert(u.pathname.endsWith("/redemptions"));assert.equal(u.searchParams.get("reward_id"),ID);
   return Response.json({data:u.searchParams.getAll("id").map(id=>redemption(id,"UNFULFILLED"))});
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM audit_log WHERE entity_id=?").get((expectedChannel==="100"?A:B)+":"+expectedChannel).n>0,true);
  const hook=onWrite;onWrite=undefined;hook?.();
  if(writeFailure==="network")throw TypeError("private lost provider response");
  if(writeFailure==="redirect")return new Response(null,{status:302,headers:{Location:"https://invalid.test"}});
  if(writeFailure==="server")return new Response("private failure",{status:503});
  if(method==="DELETE")return new Response(null,{status:204});
  if(u.pathname==="/helix/polls")return Response.json({data:[poll(body.status??"ACTIVE")]});
  if(u.pathname==="/helix/predictions")return Response.json({data:[prediction(body.status??"ACTIVE",body.winning_outcome_id)]});
  if(u.pathname.endsWith("/custom_rewards"))return Response.json({data:[reward(wrongWriteId?WRONG:ID)]});
  assert(u.pathname.endsWith("/redemptions"));const ids=u.searchParams.getAll("id");
  return Response.json({data:(partial?ids.slice(0,1):ids).map(id=>redemption(id,body.status))});
 };
 t.after(()=>{mockFetch=null;});
 function route(action,body,{actor="b",site=B,origin=site===A?ORIGIN_A:ORIGIN_B,headers={},confirm=true}={}){
  expectedChannel=site===A?"100":"101";
  const requestBody=confirm?{confirmed:true,expectedBroadcasterId:expectedChannel,...body}:body;
  const req=new Request(origin+"/api/integrations/twitch/"+action,{method:"POST",headers:{Cookie:"sanci9517_session="+tokens[actor],Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(requestBody)});
  return socialProviderRoute(req,env,"twitch",action.split("?")[0],site);
 }
 return {db,env,tokens,calls,route,mutations:()=>calls.filter(c=>c.method!=="GET"),audit:()=>db.prepare("SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid").all(),
  atEpoch(fn){beforeEpoch=fn;},auditHook(fn){afterAudit=fn;},readHook(fn){onRead=fn;},writeHook(fn){onWrite=fn;},
  failAudit(value){failAudit=value;},foreign(value){foreign=value;},missing(value){missing=value;},writeFailure(value){writeFailure=value;},wrongWriteId(value){wrongWriteId=value;},partial(value){partial=value;}};
}
const payload=async(r,status,code)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);assert.equal(r.headers.get("Cache-Control"),"no-store");return body;};
test("interactive native operations scope all nine writes to exact tenant channel and require confirmation",async t=>{
 const f=await fixture(t);
 for(const [action,body] of edits){
  const before=f.calls.length,priorAudit=f.audit().length;
  await payload(await f.route(action,body,{actor:"a"}),401);
  await payload(await f.route(action,body,{actor:"viewer"}),403);
  await payload(await f.route(action,body,{origin:ORIGIN_A}),401);
  await payload(await f.route(action,body,{headers:{Origin:ORIGIN_A}}),403);
  await payload(await f.route(action,body,{headers:{"Sec-Fetch-Site":"cross-site"}}),403);
  await payload(await f.route(action,body,{confirm:false}),400,"TWITCH_WRITE_CONFIRMATION_REQUIRED");
  await payload(await f.route(action,{...body,expectedBroadcasterId:"100"}),409,"TWITCH_CONNECTION_CHANGED");
  await payload(await f.route(action,{...body,broadcasterId:"100"}),400);
  assert.equal(f.calls.length,before);assert.equal(f.audit().length,priorAudit);
  const a=await payload(await f.route(action,body,{site:A,actor:"a",confirm:false}),200);
  const b=await payload(await f.route(action,body,{headers:{"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}}),200);
  assert.doesNotMatch(JSON.stringify(b),/Own channel 100|Own input 100|viewer_100|token-|refresh-/);
  if(body.action==="create"){
   const x=Object.values(a.data)[0],y=Object.values(b.data)[0];assert.equal(x.id,y.id,"provider logical ID collision across tenants");assert.equal(y.title,"Own channel 101");
  }
 }
 assert.equal(f.mutations().length,2*edits.length);
 const audits=f.audit();assert.equal(audits.length,2*edits.length);
 for(let i=0;i<audits.length;i+=2){assert.equal(audits[i].entity_id,A+":100");assert.equal(audits[i].user_id,"a");assert.equal(audits[i+1].entity_id,B+":101");assert.equal(audits[i+1].user_id,"b");}
 assert.doesNotMatch(JSON.stringify(audits),/Private poll|Private prediction|Private Reward|Private prompt|Own input|token-|refresh-|First|Second/);
});
test("all native interactive writes are blocked by revoked membership at final audit boundary",async t=>{
 const f=await fixture(t);
 for(const [action,body] of edits){
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  f.auditHook(()=>f.atEpoch(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'")));
  await payload(await f.route(action,body),403,"SITE_ACCESS_DENIED");assert.equal(f.mutations().length,0);
 }
 assert.equal(f.audit().length,edits.length);
});
test("fresh exact owner/state pre-reads fence transitions, ownership and multi-read revocation",async t=>{
 const f=await fixture(t);
 for(const [action,body] of preReads){
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  let before=f.calls.length;
  f.readHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
  await payload(await f.route(action,body),403);assert.equal(f.calls.length,before+1,"revocation after first pre-read stops further reads or writes");
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  f.foreign(true);assert((await f.route(action,body)).status>=400);f.foreign(false);
  f.missing(true);assert((await f.route(action,body)).status>=400);f.missing(false);
  assert.equal(f.mutations().length,0);assert.equal(f.audit().length,0);
 }
 const pred=edits[3][1];await payload(await f.route("predictions",{...pred,winningOutcomeId:WRONG}),409,"TWITCH_PREDICTION_OUTCOME_NOT_FOUND");
 assert.equal(f.mutations().length,0);
});
test("same-site sibling fetch metadata cannot authorize a native mutation",async t=>{
 const f=await fixture(t);
 for(const [action,body] of edits)await payload(await f.route(action,body,{headers:{"Sec-Fetch-Site":"same-site"}}),403,"CSRF_ORIGIN_INVALID");
 assert.equal(f.mutations().length,0);
});
test("scope loss, credential drift, session loss and audit failure never dispatch provider writes",async t=>{
 const f=await fixture(t);
 const originalIv=f.db.prepare("SELECT refresh_token_iv AS iv FROM site_twitch_connections WHERE site_id=?").get(B).iv;
 for(const [action,body] of edits){
  f.auditHook(()=>f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run("[]",B));
  await payload(await f.route(action,body),403);
  f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
  f.failAudit(true);await payload(await f.route(action,body),503,"TWITCH_WRITE_AUDIT_UNAVAILABLE");f.failAudit(false);
  f.auditHook(()=>f.db.exec("UPDATE site_twitch_connections SET refresh_token_iv='other-epoch' WHERE site_id='site-other'"));
  // Refresh-token IV differs only on final check; next request may capture new epoch.
  const r=await f.route(action,body);
  assert.equal(r.status,409);
  f.db.prepare("UPDATE site_twitch_connections SET refresh_token_iv=? WHERE site_id=?").run(originalIv,B);
  f.auditHook(()=>f.db.prepare("UPDATE sites SET status='inactive' WHERE id=?").run(B));
  assert((await f.route(action,body)).status>=400);
  f.db.prepare("UPDATE sites SET status='active' WHERE id=?").run(B);
  assert.equal(f.mutations().length,0);
 }
 const [action,body]=edits[0];f.auditHook(()=>f.db.exec("DELETE FROM sessions WHERE user_id='b'"));
 await payload(await f.route(action,body),401);assert.equal(f.mutations().length,0);
});
test("uncertain provider outcomes never retry; late revocation hides result; partial bulk is not retried",async t=>{
 const f=await fixture(t);
 for(const [action,body] of edits){
  for(const failure of ["network","server","redirect"]){
   f.writeFailure(failure);const before=f.mutations().length;const result=await payload(await f.route(action,body),502);
   assert.equal(f.mutations().length,before+1);assert.doesNotMatch(JSON.stringify(result),/private |invalid.test|token-/);
  }
  f.writeFailure(null);f.writeHook(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
  const before=f.mutations().length;await payload(await f.route(action,body),409,"TWITCH_WRITE_RESULT_ACCESS_CHANGED");assert.equal(f.mutations().length,before+1);
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  if(body.action!=="delete"){
   f.writeHook(()=>f.foreign(true));const before=f.mutations().length;
   await payload(await f.route(action,body),502);f.foreign(false);assert.equal(f.mutations().length,before+1);
  }
 }
 f.wrongWriteId(true);await payload(await f.route("channel-points",edits[5][1]),502,"TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");f.wrongWriteId(false);
 f.partial(true);const before=f.mutations().length;const result=await payload(await f.route("channel-points",edits[8][1]),200);
 assert.deepEqual(result.data.bulk,{updatedIds:[REDEEM[0]],unconfirmedIds:[REDEEM[1]],complete:false});assert.equal(f.mutations().length,before+1);
});
