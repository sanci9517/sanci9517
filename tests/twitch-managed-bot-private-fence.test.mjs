import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import {assertPrivateTwitchBotAllowed,privateTwitchBotFence} from "../src/core/twitch-managed-bot-private-fence.ts";
import {createTwitchBotAuthorizationUrl,exchangeTwitchBotAuthorizationCode,TWITCH_BOT_SCOPES,TWITCH_BOT_OAUTH_CALLBACK_PATH} from "../src/core/twitch-chatbot-oauth.ts";
import {adminChatbotRoute} from "../src/routes/admin/chatbot.ts";
import {twitchChatbotWebhook} from "../src/routes/integrations/twitch-chatbot.ts";
import {hashSessionToken} from "../src/core/auth/session.ts";
const site="site-default", origin="https://creator.test", callback=origin+"/api/integrations/twitch/chatbot/webhook";
const secret="test-eventsub-secret", redirect=origin+TWITCH_BOT_OAUTH_CALLBACK_PATH;
async function setup(t,withSchema=true){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active');INSERT INTO sites(id) VALUES('site-default'),('other');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);INSERT INTO users VALUES('admin','admin@test','Admin','admin',1);
 CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,scopes_json TEXT,updated_at TEXT);
 INSERT INTO site_twitch_connections VALUES('channel','site-default','100','owner','connected','[]','2026-01-01');`);
 db.exec(readFileSync(new URL("../scripts/pending/0043_chatbot_foundation.sql",import.meta.url),"utf8"));
 if(withSchema)db.exec("CREATE TABLE twitch_managed_bot_registrations(site_id TEXT PRIMARY KEY,state TEXT NOT NULL)");
 db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken("admin"),"admin","2999-01-01T00:00:00Z");
 let beforeWrite;let reads=[];
 const env={TWITCH_CLIENT_ID:"test-client",TWITCH_CLIENT_SECRET:"test-secret",TWITCH_TOKEN_ENCRYPTION_KEY:"test-key",TWITCH_CHATBOT_EVENTSUB_SECRET:secret,TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",DB:{
  prepare(sql){reads.push(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return db.prepare(sql).get(...params)??null;},async all(){return {results:db.prepare(sql).all(...params)};},async run(){beforeWrite?.(sql);return {meta:{changes:Number(db.prepare(sql).run(...params).changes)}};}}},
  async batch(stmts){db.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.run());db.exec("COMMIT");return results;}catch(e){db.exec("ROLLBACK");throw e;}}
 }};
 const input={env,siteId:site,userId:"admin",redirectUri:redirect};
 const call=(action,body={})=>adminChatbotRoute(new Request(origin+"/api/admin/chatbot/"+action,{method:"POST",headers:{Cookie:"sanci9517_session=admin",Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)}),env,site,action);
 const managed=(state="reserved",siteId=site)=>db.prepare("INSERT INTO twitch_managed_bot_registrations VALUES(?,?) ON CONFLICT(site_id) DO UPDATE SET state=excluded.state").run(siteId,state);
 return {db,env,input,call,managed,reads,hook:f=>{beforeWrite=f}};
}
const start=async input=>new URL(await createTwitchBotAuthorizationUrl(input));
const finish=(input,url)=>exchangeTwitchBotAuthorizationCode({...input,code:"code",state:url.searchParams.get("state"),broadcasterId:"100"});
function fakeProvider(t,onValidate=()=>{}){
 let calls=[];const old=globalThis.fetch;t.after(()=>{globalThis.fetch=old});
 globalThis.fetch=async (url,init)=>{
  calls.push(String(url));
  if(new URL(String(url)).pathname==="/oauth2/token")return Response.json({access_token:"access",refresh_token:"refresh",token_type:"bearer",expires_in:3600});
  onValidate();return Response.json({user_id:"200",client_id:"test-client",login:"bot",expires_in:3600,scopes:[...TWITCH_BOT_SCOPES]});
 };
 return calls;
}
test("schema flag absent preserves private behavior and never queries missing managed table",async t=>{
 const {env,input,reads}=await setup(t,false);delete env.TWITCH_MANAGED_BOT_SCHEMA_READY;
 assert.equal(privateTwitchBotFence(env,site).predicate,"");await assertPrivateTwitchBotAllowed(env,site);
 await start(input);assert.ok(reads.every(sql=>!sql.includes("twitch_managed_bot_registrations")));
 env.TWITCH_MANAGED_BOT_SCHEMA_READY="enabled";
 await assert.rejects(start(input),/TWITCH_BOT_MANAGED_BINDING_UNAVAILABLE/);
});
test("all unresolved managed states block site connect, subscribe, activation before provider calls; other site remains independent",async t=>{
 const {input,managed,env,call,db}=await setup(t);
 for(const state of ["reserved","submitted","pending_verification","verified","uncertain"]){
  managed(state);
  for(const action of ["connect","connect-moderation","subscribe","activate"]){
   const response=await call(action,{confirm:true});assert.equal(response.status,409);
   assert.match(JSON.stringify(await response.json()),/TWITCH_BOT_MANAGED_BINDING_EXISTS/);
  }
  await assert.rejects(start(input),/TWITCH_BOT_MANAGED_BINDING_EXISTS/);
 }
 assert.equal(db.prepare("SELECT count(*) n FROM twitch_bot_oauth_states").get().n,0);
 await assertPrivateTwitchBotAllowed(env,"other");
 managed("cancelled");await start(input);
 managed("revoked");await start(input);
});
test("callback opened before managed reserve is blocked before state claim or provider exchange",async t=>{
 const {input,managed,db}=await setup(t),url=await start(input);const calls=fakeProvider(t);
 managed("uncertain");
 await assert.rejects(finish(input,url),/TWITCH_BOT_MANAGED_BINDING_EXISTS/);
 assert.equal(calls.length,0);assert.equal(db.prepare("SELECT used_at FROM twitch_bot_oauth_states").get().used_at,null);
 assert.equal(db.prepare("SELECT count(*) n FROM bot_connections").get().n,0);
});
test("managed reservation appearing during private provider exchange prevents atomic token persistence",async t=>{
 const {input,managed,db}=await setup(t),url=await start(input);
 const calls=fakeProvider(t,()=>managed("reserved"));
 await assert.rejects(finish(input,url),/TWITCH_BOT_MANAGED_BINDING_EXISTS/);
 assert.equal(calls.length,2);assert.equal(db.prepare("SELECT count(*) n FROM bot_connections").get().n,0);
 assert.ok(db.prepare("SELECT used_at FROM twitch_bot_oauth_states").get().used_at);
});
test("gated private OAuth succeeds for clean site and state claim/insert use atomic SQL predicates",async t=>{
 const {input,db,reads}=await setup(t);const url=await start(input);fakeProvider(t);
 const result=await finish(input,url);assert.equal(result.botUserId,"200");
 assert.equal(db.prepare("SELECT count(*) n FROM bot_connections").get().n,1);
 for(const prefix of ["INSERT INTO twitch_bot_oauth_states","UPDATE twitch_bot_oauth_states","INSERT INTO bot_connections"]){
  assert.ok(reads.some(sql=>sql.startsWith(prefix)&&sql.includes("NOT EXISTS(SELECT 1 FROM twitch_managed_bot_registrations")));
 }
});
test("gated legacy webhook fails closed rather than acknowledging shared-secret challenge on incomplete managed schema",async t=>{
 const {env,managed,db}=await setup(t);managed("submitted");
 db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(site,null,"100","200",callback,"registering",Date.now());
 const now=Date.now(),stamp=new Date(now).toISOString(),delivery="delivery-a";
 const body=JSON.stringify({challenge:"challenge",subscription:{id:"sub-1",type:"channel.chat.message",version:"1",status:"webhook_callback_verification_pending",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback}}});
 const signature=createHmac("sha256",secret).update(delivery+stamp+body).digest("hex");
 const req=new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Type":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1","Twitch-Eventsub-Message-Signature":"sha256="+signature},body});
 assert.equal((await twitchChatbotWebhook(req,env,site,{waitUntil(){throw Error("unexpected worker");}})).status,503);
 assert.equal(db.prepare("SELECT subscription_id FROM chatbot_subscriptions").get().subscription_id,null);
});
