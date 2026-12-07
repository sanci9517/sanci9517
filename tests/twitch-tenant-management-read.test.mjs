import test,{after} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {generateTenantSessionToken,hashTenantSessionToken} from "../src/core/auth/session.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
// The insights singleton captures fetch at module initialization. Install a
// deny-by-default delegate BEFORE loading the route so no test can reach Twitch.
const originalFetch=globalThis.fetch;
let mockFetch=null;
globalThis.fetch=(...args)=>{
 if(!mockFetch)throw new Error("Unmocked network forbidden");
 return mockFetch(...args);
};
const {socialProviderRoute}=await import("../src/routes/integrations/social.ts");
after(()=>{globalThis.fetch=originalFetch;});

const A="site-default",B="site-other",ORIGIN_A="https://creator.test",ORIGIN_B="https://other.test";
const CLIENT="tenant-read-test-client",KEY="test-encryption-key",SECRET="tenant-test-secret";
const SCOPES=["channel:manage:broadcast","channel:read:polls","channel:read:predictions","channel:read:redemptions",
 "moderator:read:chat_settings","moderator:read:chatters","channel:read:ads","moderation:read","moderator:read:automod_settings",
 "moderator:read:shield_mode","moderator:read:blocked_terms","moderator:read:unban_requests","channel:read:vips",
 "moderator:read:followers","channel:read:subscriptions","channel:read:goals","user:read:blocked_users"];
const READS=["broadcast","schedule","insights?refresh=1","polls","predictions","channel-points","chat-settings","chatters",
 "ads","moderation-bans","moderation-controls","moderation-blocked-terms","unban-requests","channel-roles?kind=moderators","channel-roles?kind=vips","categories?q=test"];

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
 const calls=[];let beforeEpoch,providerHook,expectedChannel,foreignResponse=false;
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{
  bind(...v){params=v;return this;},
  async first(){
   if(beforeEpoch&&sql.includes("AS refreshLock")){
    const hook=beforeEpoch;beforeEpoch=undefined;hook();
   }
   return stmt.get(...params)??null;
  }
 };}};
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":A,"other.test":B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:SECRET,TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
 mockFetch=async(target,init={})=>{
  const u=new URL(String(target)),method=init.method??"GET";calls.push({u,method});
  if(u.hostname==="id.twitch.tv"){
   assert.equal(u.pathname,"/oauth2/token");assert.equal(method,"POST");
   return Response.json({access_token:"test-app-token",expires_in:3600,token_type:"bearer"});
  }
  assert.equal(u.hostname,"api.twitch.tv");assert.equal(method,"GET");assert.equal(init.redirect,"manual");
  const bearer=init.headers.Authorization;
  if(u.pathname!=="/helix/search/categories"){
   const targetId=u.searchParams.get("broadcaster_id")??u.searchParams.get("user_id");
   assert.equal(targetId,expectedChannel,"provider identity must be derived from this site");
  }
  if(!["/helix/streams","/helix/videos","/helix/clips"].includes(u.pathname))assert.equal(bearer,"Bearer token-"+expectedChannel);
  if(u.searchParams.has("moderator_id"))assert.equal(u.searchParams.get("moderator_id"),expectedChannel);
  const channel=expectedChannel,title="Title "+channel,empty={data:[],pagination:{}};
  const hook=providerHook;if(hook){providerHook=undefined;hook();}
  switch(u.pathname){
   case "/helix/channels":return Response.json({data:[{broadcaster_id:foreignResponse?"999":channel,title,game_id:"20",game_name:"Game",tags:[],private:"secret-provider"}]});
   case "/helix/schedule":return Response.json({data:{broadcaster_id:channel,segments:[{id:"collision-segment",start_time:"2030-01-01T10:00:00Z",end_time:"2030-01-01T11:00:00Z",title,canceled_until:null,category:null,is_recurring:false}],vacation:null},pagination:{}});
   case "/helix/chat/settings":return Response.json({data:[{broadcaster_id:channel,moderator_id:channel,emote_mode:false,follower_mode:false,subscriber_mode:false,slow_mode:false,unique_chat_mode:false}]});
   case "/helix/chat/chatters":return Response.json({...empty,total:0});
   case "/helix/channels/ads":return Response.json({data:[{snooze_count:2,snooze_refresh_at:1700000100,next_ad_at:1700000200,duration:90,last_ad_at:1700000000,preroll_free_time:75}]});
   case "/helix/moderation/automod/settings":return Response.json({data:[{broadcaster_id:channel,moderator_id:channel,overall_level:1,aggression:1,bullying:1,disability:1,misogyny:1,race_ethnicity_or_religion:1,sex_based_terms:1,sexuality_sex_or_gender:1,swearing:1}]});
   case "/helix/moderation/shield_mode":return Response.json({data:[{is_active:false,last_activated_at:""}]});
   case "/helix/channels/followers":case "/helix/subscriptions":return Response.json({...empty,total:Number(channel)});
   case "/helix/users/blocks":return Response.json({data:[{user_id:"900",user_login:"private_user",display_name:title}],pagination:{}});
   default:return Response.json(empty);
  }
 };
 t.after(()=>{mockFetch=null;});
 function route(action,{actor="b",site=B,origin=site===A?ORIGIN_A:ORIGIN_B,headers={},method="GET"}={}){
  expectedChannel=site===A?"100":"101";
  return socialProviderRoute(new Request(origin+"/api/integrations/twitch/"+action,{method,headers:{Cookie:"sanci9517_session="+tokens[actor],...headers}}),env,"twitch",action.split("?")[0],site);
 }
 return {db,env,tokens,calls,route,onEpoch(fn){beforeEpoch=fn;},onProvider(fn){providerHook=fn;},foreign(value){foreignResponse=value;}};
}
const payload=async(r,status)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));assert.equal(r.headers.get("Cache-Control"),"no-store");return body;};
test("every audited Twitch GET uses only the request tenant's current channel/token; copied cookies and role mismatch perform no provider work",async t=>{
 const f=await fixture(t);
 const first=await payload(await f.route("connection",{site:A,actor:"a"}),200);
 const second=await payload(await f.route("connection",{headers:{"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}}),200);
 assert.equal(first.data.connection.account.id,"100");assert.equal(second.data.connection.account.id,"101");
 assert.equal(f.calls.length,0);
 for(const action of READS){
  const before=f.calls.length;
  await payload(await f.route(action,{actor:"a"}),401);
  await payload(await f.route(action,{actor:"viewer"}),403);
  await payload(await f.route(action,{origin:ORIGIN_A}),401);
  assert.equal(f.calls.length,before);
  const a=await payload(await f.route(action,{site:A,actor:"a"}),200),b=await payload(await f.route(action,{headers:{"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}}),200);
  assert.doesNotMatch(JSON.stringify(b),/Title 100|token-100|token-101|refresh-101|secret-provider/);
  if(action==="broadcast"){assert.equal(a.data.channel.title,"Title 100");assert.equal(b.data.channel.title,"Title 101");}
  if(action==="schedule"){assert.equal(a.data.schedule.segments[0].id,b.data.schedule.segments[0].id);assert.equal(b.data.schedule.segments[0].title,"Title 101");}
  if(action.startsWith("insights")){assert.equal(a.data.followers.total,100);assert.equal(b.data.followers.total,101);}
 }
 assert.ok(f.calls.length>40);
});
test("membership revocation during each provider response prevents every audited GET disclosure; other tenant still works",async t=>{
 const f=await fixture(t);
 for(const action of READS){
  f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
  f.onProvider(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'"));
  const body=await payload(await f.route(action),403);
  assert.doesNotMatch(JSON.stringify(body),/Title 101|token-101|collision-segment/);
  await payload(await f.route("connection",{site:A,actor:"a"}),200);
 }
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.onProvider(()=>f.db.exec("UPDATE sites SET status='archived' WHERE id='site-other'"));
 await payload(await f.route("broadcast"),403);
});
test("changed scopes, relink, and rotated encrypted token fail before or after read; a provider foreign broadcaster is never returned",async t=>{
 const f=await fixture(t);
 f.onProvider(()=>f.db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'"));
 await payload(await f.route("broadcast"),409);
 f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES),B);
 f.onProvider(()=>f.db.exec("UPDATE site_twitch_connections SET broadcaster_id='102' WHERE site_id='site-other'"));
 await payload(await f.route("broadcast"),404);
 f.db.exec("UPDATE site_twitch_connections SET broadcaster_id='101' WHERE site_id='site-other'");
 const changed=await encryptTwitchToken(KEY,"changed-secret"),before=f.calls.length;
 f.onEpoch(()=>f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(changed.ciphertext,changed.iv,B));
 await payload(await f.route("broadcast"),409);assert.equal(f.calls.length,before);
 const restore=await encryptTwitchToken(KEY,"token-101");
 f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(restore.ciphertext,restore.iv,B);
 f.onProvider(()=>f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(changed.ciphertext,changed.iv,B));
 await payload(await f.route("broadcast"),409);
 f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(restore.ciphertext,restore.iv,B);
 f.foreign(true);await payload(await f.route("broadcast"),502);
 f.foreign(false);await payload(await f.route("broadcast"),200);
});
test("cached insights remain site/grant scoped and cannot outlive session or membership revocation",async t=>{
 const f=await fixture(t);
 const a=await payload(await f.route("insights?refresh=1",{site:A,actor:"a"}),200);
 const b=await payload(await f.route("insights?refresh=1"),200);
 assert.equal(a.data.followers.total,100);assert.equal(b.data.followers.total,101);
 const before=f.calls.length;
 assert.equal((await payload(await f.route("insights"),200)).data.followers.total,101);
 assert.equal(f.calls.length,before,"second tenant reuses only its own cached snapshot");
 f.db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(SCOPES.filter(s=>s!=="moderator:read:followers")),B);
 const reduced=await payload(await f.route("insights"),200);
 assert.deepEqual(reduced.data.followers,{status:"permission_required",total:null});
 f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'");
 const revokedCalls=f.calls.length;
 await payload(await f.route("insights"),403);
 assert.equal(f.calls.length,revokedCalls);
 f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.onProvider(()=>f.db.exec("DELETE FROM sessions WHERE user_id='b'"));
 await payload(await f.route("broadcast"),401);
 assert.equal((await payload(await f.route("connection",{site:A,actor:"a"}),200)).data.connection.account.id,"100");
});
test("existing extra GETs use the same exact read fence without widening their tenant route allowlist",async t=>{
 const f=await fixture(t),action="account-tools?kind=blocked-users";
 const first=await payload(await f.route(action,{site:A,actor:"a"}),200),second=await payload(await f.route(action),200);
 assert.match(JSON.stringify(first),/Title 100/);assert.match(JSON.stringify(second),/Title 101/);
 const changed=await encryptTwitchToken(KEY,"new-token");
 f.onProvider(()=>f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(changed.ciphertext,changed.iv,B));
 await payload(await f.route(action),409);
});
