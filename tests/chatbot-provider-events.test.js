import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createTwitchBotAuthorizationUrl,exchangeTwitchBotAuthorizationCode,TWITCH_BOT_SCOPES,TWITCH_BOT_OAUTH_CALLBACK_PATH} from "../src/core/twitch-chatbot-oauth.ts";
import {createChatbotFlowRun,advanceChatbotFlowRun} from "../src/core/chatbot-flow-runtime.ts";
import {
 CHATBOT_PROVIDER_EVENT_CALLBACK_PATH,CHATBOT_PROVIDER_EVENT_TYPES,verifyChatbotProviderEvent,deriveChatbotProviderEventSecret,
 readChatbotProviderEvents,subscribeChatbotProviderEvent,reconcileChatbotProviderEvent,unsubscribeChatbotProviderEvent,chatbotProviderEventsWebhook,
 providerEventFlowAuthorized,purgeChatbotProviderEventReceipts
} from "../src/core/chatbot-provider-events.ts";
const now=Date.parse("2026-12-06T10:00:00Z");
const base="https://creator.test"+CHATBOT_PROVIDER_EVENT_CALLBACK_PATH;
const gen="00000000-0000-4000-8000-000000000001";
const callback=base+"?generation="+gen;
const scopes=["moderator:read:followers","channel:read:subscriptions","bits:read"];
const migration=name=>readFileSync(new URL("../scripts/pending/"+name,import.meta.url),"utf8");
const flow=(id,type,vars=[])=>({id,schemaVersion:1,revision:1,enabled:true,trigger:{kind:type},entry:"chat",nodes:[{id:"chat",kind:"action",action:{kind:"chat.reply",text:"Szia "+vars.map(v=>"{{"+v+"}}").join(" ")}},{id:"overlay",kind:"action",action:{kind:"overlay.emit",overlayId:"main",event:"raid"}}],edges:[{from:"chat",to:"overlay",when:"success"}]});
function fixture(t){
 const sql=new DatabaseSync(":memory:");sql.exec("PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);CREATE TABLE users(id TEXT PRIMARY KEY);");
 sql.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT)`);
 for(const m of ["0043_chatbot_foundation.sql","0044_chatbot_automation.sql","0046_chatbot_provider_events.sql"])sql.exec(migration(m));
 t.after(()=>sql.close());
 const env={TWITCH_CHATBOT_EVENTSUB_SECRET:"provider-test-secret",TWITCH_CLIENT_ID:"provider-test-client",TWITCH_CLIENT_SECRET:"provider-test-app-secret",TWITCH_TOKEN_ENCRYPTION_KEY:"provider-test-encryption"};
 const db=env.DB={
  beforeRun:null,
  prepare(q){const bound=(args=[])=>({bind:(...args)=>bound(args),async first(){return sql.prepare(q).get(...args)??null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){db.beforeRun?.(q,args);return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}};}});return bound();},
  async batch(rows){sql.exec("BEGIN");try{const result=[];for(const r of rows)result.push(await r.run());sql.exec("COMMIT");return result;}catch(e){sql.exec("ROLLBACK");throw e;}}
 };
 function seed(site="site-a",channel="100",bot="200",flows=[flow("raid","channel.raid",["event.viewer_count","user.display_name"])],types=["channel.raid"]){
  sql.prepare("INSERT INTO sites(id) VALUES(?)").run(site);
  sql.prepare("INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,broadcaster_login,scopes_json,status) VALUES(?,?,?,'channel',?,'connected')").run("owner-"+site,site,channel,JSON.stringify(scopes));
  sql.prepare(`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`).run("bot-"+site,site,"owner",channel,bot);
  sql.prepare("INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,'https://chat.test','enabled',?)").run(site,channel,bot,now-1000);
  const draft=JSON.stringify({flows});sql.prepare("INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)").run(site,draft,draft,now-1000);
  for(const type of types)sql.prepare("INSERT INTO chatbot_provider_event_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)").run(site,type,"sub-"+site+"-"+type.replaceAll(".","-"),"owner-"+site,channel,callback,gen,now-1000,now-1000);
 }
 const rows=()=>sql.prepare("SELECT * FROM chatbot_flow_runs ORDER BY created_at,flow_id").all();
 return {sql,env,db,seed,rows};
}
function subscription(type,site="site-a",channel="100",opts={}){
 return {id:"sub-"+site+"-"+type.replaceAll(".","-"),type,version:type==="channel.follow"?"2":"1",status:"enabled",condition:type==="channel.raid"?{to_broadcaster_user_id:channel}:type==="channel.follow"?{broadcaster_user_id:channel,moderator_user_id:channel}:{broadcaster_user_id:channel},transport:{method:"webhook",callback},...opts};
}
const raid={to_broadcaster_user_id:"100",from_broadcaster_user_id:"999",from_broadcaster_user_name:"Árvíz",viewers:42};
async function signed(env,body,{site="site-a",messageId="delivery-one",time=now,kind="notification",url=body.subscription.transport.callback,secretOverride,versionOverride,typeOverride,mutateBody}={}){
 const type=typeOverride??body.subscription.type,timestamp=new Date(time).toISOString();
 const secret=secretOverride??await deriveChatbotProviderEventSecret(env,site,type,new URL(url).searchParams.get("generation"));
 const raw=JSON.stringify(body),signature=createHmac("sha256",secret).update(messageId+timestamp+raw).digest("hex");
 return new Request(url,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":messageId,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+signature,"Twitch-Eventsub-Message-Type":kind,"Twitch-Eventsub-Subscription-Type":type,"Twitch-Eventsub-Subscription-Version":versionOverride??body.subscription.version},body:mutateBody?mutateBody(raw):raw});
}
const event=(type="channel.raid",data=raid,opts={})=>({subscription:subscription(type,"site-a","100",opts),event:data});
async function deliver(f,b,opts={},time=now){return chatbotProviderEventsWebhook(await signed(f.env,b,opts),f.env,"site-a",time);}
function who(row){return {siteId:row.site_id,runId:row.run_id,flowId:row.flow_id,revision:row.revision,channelId:row.channel_id,botUserId:row.bot_user_id,occurrenceId:row.occurrence_id,expiresAtMs:row.expires_at};}

test("all seven official type/versions yield only bounded typed variables, preserve anonymous cheer",async t=>{
 const f=fixture(t);
 const samples=[
  ["channel.raid",raid,{"event.source_channel_id":"999","event.source_user_id":"999","user.id":"999","user.display_name":"Árvíz","event.viewer_count":42}],
  ["channel.follow",{broadcaster_user_id:"100",user_id:"999",user_name:"Guest",followed_at:"secret"}, {"user.id":"999","user.display_name":"Guest"}],
  ["channel.subscribe",{broadcaster_user_id:"100",user_id:"999",user_name:"Guest",tier:"1000"}, {"user.id":"999","user.display_name":"Guest"}],
  ["channel.subscription.message",{broadcaster_user_id:"100",user_id:"999",user_name:"Guest",cumulative_months:8,message:{text:"PRIVATE"}}, {"user.id":"999","user.display_name":"Guest","event.amount":8}],
  ["channel.cheer",{broadcaster_user_id:"100",user_id:"999",user_name:"Guest",bits:100,is_anonymous:false,message:"PRIVATE"}, {"user.id":"999","user.display_name":"Guest","event.amount":100}],
  ["channel.cheer",{broadcaster_user_id:"100",user_id:null,user_name:null,bits:100,is_anonymous:true,message:"PRIVATE"}, {"event.amount":100}],
  ["stream.online",{broadcaster_user_id:"100",started_at:"PRIVATE"}, {"stream.live":true}],
  ["stream.offline",{broadcaster_user_id:"100"}, {"stream.live":false}],
 ];
 assert.equal(CHATBOT_PROVIDER_EVENT_TYPES.length,7);
 for(const [type,data,expected] of samples){
  const projection=await verifyChatbotProviderEvent(await signed(f.env,event(type,data)),f.env,"site-a",now);
  assert.equal(projection.kind,"event");assert.deepEqual(projection.variables,expected);
  assert.doesNotMatch(JSON.stringify(projection),/PRIVATE|secret|followed_at|started_at/);
  assert.equal(Object.isFrozen(projection),true);assert.equal(Object.isFrozen(projection.variables),true);
 }
});
test("rejects tampered, stale, cross-site, wrong header/version, condition and target; no private rows",async t=>{
 const f=fixture(t);f.seed();const b=event();
 for(const opts of [{time:now-600001},{time:now+30001},{site:"site-b"},{versionOverride:"2"},{secretOverride:f.env.TWITCH_CHATBOT_EVENTSUB_SECRET},{mutateBody:x=>x.replace("42","43")}])assert.equal((await deliver(f,b,opts)).status,403);
 assert.equal((await deliver(f,event("channel.raid",{...raid,to_broadcaster_user_id:"999"}))).status,403);
 assert.equal((await deliver(f,event("channel.raid",raid,{condition:{to_broadcaster_user_id:"100",from_broadcaster_user_id:"999"}}))).status,403);
 assert.equal((await deliver(f,event("channel.raid",raid,{id:"different"}))).status,403);
 assert.equal((await deliver(f,event("channel.raid",raid,{transport:{method:"webhook",callback:base+"?generation=00000000-0000-4000-8000-000000000002"}}))).status,403);
 assert.equal(f.rows().length,0);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,0);
});
test("challenge binds a registering generation only and cannot switch subscription identity; revocation cancels",async t=>{
 const f=fixture(t);f.seed();f.sql.exec("UPDATE chatbot_provider_event_subscriptions SET status='registering',provider_subscription_id=NULL,enabled_at=NULL");
 const challenge={subscription:subscription("channel.raid","site-a","100",{status:"webhook_callback_verification_pending"}),challenge:"plain-challenge"};
 let res=await deliver(f,challenge,{kind:"webhook_callback_verification"});assert.equal(res.status,200);assert.equal(await res.text(),"plain-challenge");
 assert.equal(f.sql.prepare("SELECT status FROM chatbot_provider_event_subscriptions").get().status,"enabled");
 res=await deliver(f,{...challenge,subscription:{...challenge.subscription,id:"other-sub"}},{kind:"webhook_callback_verification"});assert.equal(res.status,403);
 assert.equal((await deliver(f,event())).status,204);
 assert.equal(f.rows().length,1);
 const revoke={subscription:subscription("channel.raid","site-a","100",{status:"authorization_revoked"})};
 assert.equal((await deliver(f,revoke,{kind:"revocation",messageId:"revoke"})).status,204);
 assert.equal(f.rows()[0].status,"cancelled");
 assert.equal(await providerEventFlowAuthorized(f.env,who(f.rows()[0])),false);
 assert.equal((await deliver(f,challenge,{kind:"webhook_callback_verification"})).status,403);
});
test("verified event starts one durable run; immutable receipt, no raw payload, overlay frontier",async t=>{
 const f=fixture(t);f.seed();
 assert.equal((await deliver(f,event())).status,204);
 assert.equal((await deliver(f,event())).status,204);
 assert.equal(f.rows().length,1);
 const row=f.rows()[0];
 assert.deepEqual(JSON.parse(row.variables_json),{"event.viewer_count":42,"user.display_name":"Árvíz"});
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,1);
 assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM chatbot_provider_event_receipts").get()),/Árvíz|viewers|from_broadcaster/);
 assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
 const called=[];const adapter={async capabilities(i){return await providerEventFlowAuthorized(f.env,i)?["twitch.chat.send","overlay.emit"]:[];},async dispatch(i,intent){called.push(intent.action);return "succeeded";}};
 const key={siteId:row.site_id,runId:row.run_id};
 for(let i=0;i<3;i++)await advanceChatbotFlowRun(f.db,key,adapter,()=>now+i);
 assert.deepEqual(called,[{kind:"chat.reply",text:"Szia 42 Árvíz"},{kind:"overlay.emit",overlayId:"main",event:"raid"}]);
 assert.equal(f.rows()[0].status,"complete");
});
test("cross-tenant, unsigned run attempt, pause, scope removal, race and missing chat grant fail closed",async t=>{
 const f=fixture(t);f.seed("site-a","100","200",[flow("follow","channel.follow",["user.id"])],["channel.follow"]);f.seed("site-b","300","400");
 const data={broadcaster_user_id:"100",user_id:"999",user_name:"Guest"};
 assert.equal((await createChatbotFlowRun(f.db,{siteId:"site-a",channelId:"100",flowId:"follow",verified:true,trigger:{kind:"channel.follow"},occurredAtMs:now,occurrenceId:"invented"},now)).status,"blocked");
 f.sql.exec("UPDATE chatbot_configs SET paused=1 WHERE site_id='site-a'");
 assert.equal((await deliver(f,event("channel.follow",data))).status,204);assert.equal(f.rows().length,0);
 f.sql.exec("UPDATE chatbot_configs SET paused=0,updated_at="+(now+1)+" WHERE site_id='site-a'");
 await deliver(f,event("channel.follow",data),{},now+1);assert.equal(f.rows().length,0);
 f.sql.exec("UPDATE chatbot_configs SET updated_at="+(now-1000)+" WHERE site_id='site-a';UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'");
 await deliver(f,event("channel.follow",data));assert.equal(f.rows().length,0);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
 f.db.beforeRun=(q)=>{if(q.includes("INSERT INTO chatbot_flow_runs")){f.db.beforeRun=null;f.sql.exec("UPDATE chatbot_provider_event_subscriptions SET status='revoked' WHERE site_id='site-a'");}};
 await deliver(f,event("channel.follow",data));assert.equal(f.rows().length,0,"atomic run INSERT guard sees revocation after receipt");
 assert.equal(await providerEventFlowAuthorized(f.env,{siteId:"site-b",runId:"missing",flowId:"follow",occurrenceId:"delivery-one",revision:1,channelId:"300",botUserId:"400"}),false);
 f.sql.exec("UPDATE chatbot_provider_event_subscriptions SET status='enabled' WHERE site_id='site-a';UPDATE chatbot_subscriptions SET status='revoked' WHERE site_id='site-a'");
 await deliver(f,event("channel.follow",data),{messageId:"second-delivery"});assert.equal(f.rows().length,0);
});
test("provider grant is checked during later dispatch and receipt purges are bounded",async t=>{
 const f=fixture(t);f.seed("site-a","100","200",[flow("follow","channel.follow")],["channel.follow"]);
 await deliver(f,event("channel.follow",{broadcaster_user_id:"100",user_id:"999",user_name:"Guest"}));
 const row=f.rows()[0];assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");
 assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 assert.equal(await purgeChatbotProviderEventReceipts(f.env,now+9*86400000),1);
});
function mockFetch(t,handler){const original=globalThis.fetch,calls=[];globalThis.fetch=async (input,init={})=>{const url=new URL(String(input));calls.push({url,init});return handler(url,init);};t.after(()=>globalThis.fetch=original);return calls;}
function appToken(){return Response.json({access_token:"app-token",expires_in:3600,token_type:"bearer"});}
test("reconcile and deletion operate only on exact subscription_id, callback, tenant, provider state",async t=>{
 const f=fixture(t);f.seed();let reply=subscription("channel.raid"),deleted=false,failDelete=false;
 const calls=mockFetch(t,(url,init)=>{
  if(url.pathname==="/oauth2/token")return appToken();
  assert.equal(url.origin,"https://api.twitch.tv");assert.equal(init.headers.Authorization,"Bearer app-token");
  if(init.method==="GET"){assert.equal(url.searchParams.get("subscription_id"),"sub-site-a-channel-raid");return Response.json({data:deleted?[]:[reply],pagination:{}});}
  assert.equal(init.method,"DELETE");assert.equal(url.searchParams.get("id"),reply.id);if(failDelete)throw Error("uncertain");deleted=true;return new Response(null,{status:204});
 });
 const statuses=await readChatbotProviderEvents(f.env,"site-a");assert.equal(statuses.length,7);assert.equal(statuses[0].status,"enabled");assert.doesNotMatch(JSON.stringify(statuses),/sub-site|generation|provider-test-secret/);
 await assert.rejects(reconcileChatbotProviderEvent(f.env,"site-a","channel.raid",base,"foreign-owner"),/CONNECTION_MISMATCH/);assert.equal(calls.length,0);
 assert.equal((await reconcileChatbotProviderEvent(f.env,"site-a","channel.raid",base,"owner-site-a")).status,"enabled");
 reply={...reply,transport:{...reply.transport,callback:"https://another.test"+CHATBOT_PROVIDER_EVENT_CALLBACK_PATH+"?generation="+gen}};
 await assert.rejects(reconcileChatbotProviderEvent(f.env,"site-a","channel.raid",base,"owner-site-a"),/PROVIDER_BINDING_MISMATCH/);
 reply=subscription("channel.raid");
 const fresh=Date.now();assert.equal((await deliver(f,event())).status,204);
 failDelete=true;await assert.rejects(unsubscribeChatbotProviderEvent(f.env,"site-a","channel.raid",base,"owner-site-a"),/PROVIDER_UNAVAILABLE/);
 assert.equal(f.rows()[0].status,"cancelled");
 assert.equal((await readChatbotProviderEvents(f.env,"site-a"))[0].status,"deleting");
 f.sql.prepare("UPDATE chatbot_provider_event_subscriptions SET updated_at=?").run(fresh-121000);
 assert.equal((await reconcileChatbotProviderEvent(f.env,"site-a","channel.raid",base,"owner-site-a")).status,"deleting");
 f.sql.prepare("UPDATE chatbot_provider_event_subscriptions SET updated_at=?").run(fresh-121000);
 failDelete=false;assert.equal((await unsubscribeChatbotProviderEvent(f.env,"site-a","channel.raid",base,"owner-site-a")).status,"not_subscribed");
 assert.equal(deleted,true);
});
test("subscription POST uses verified owner scope, distinct bot, exact condition, unique callback secret; duplicate blocked",async t=>{
 const f=fixture(t);f.seed("site-a","100","200",[flow("follow","channel.follow")],[]);
 const cipher=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"owner-access");
 f.sql.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=?,access_token_expires_at=?").run(cipher.ciphertext,cipher.iv,new Date(Date.now()+3600000).toISOString());
 f.sql.exec("DELETE FROM bot_connections");
 let createBody;
 const calls=mockFetch(t,(url,init)=>{
  if(url.pathname==="/oauth2/token"){
   if(init.body.get("grant_type")==="client_credentials")return appToken();
   return Response.json({access_token:"bot-access",refresh_token:"bot-refresh",expires_in:3600,token_type:"bearer"});
  }
  if(url.pathname==="/oauth2/validate"){
   const auth=new Headers(init.headers).get("authorization");
   return Response.json({user_id:auth?.includes("owner-access")?"100":"200",client_id:f.env.TWITCH_CLIENT_ID,login:"tester",expires_in:3599,scopes:auth?.includes("owner-access")?scopes:[...TWITCH_BOT_SCOPES]});
  }
  assert.equal(url.origin,"https://api.twitch.tv");assert.equal(init.method,"POST");
  createBody=JSON.parse(init.body);return Response.json({data:[{id:"new-sub",status:"webhook_callback_verification_pending",...createBody}]},{status:202});
 });
 const input={env:f.env,siteId:"site-a",userId:"owner",redirectUri:"https://creator.test"+TWITCH_BOT_OAUTH_CALLBACK_PATH};
 const auth=new URL(await createTwitchBotAuthorizationUrl(input));await exchangeTwitchBotAuthorizationCode({...input,broadcasterId:"100",code:"provider-code",state:auth.searchParams.get("state")});
 let result=await subscribeChatbotProviderEvent(f.env,"site-a","channel.follow",base,"owner-site-a");
 assert.equal(result.status,"webhook_callback_verification_pending");
 assert.equal(createBody.type,"channel.follow");assert.equal(createBody.version,"2");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100",moderator_user_id:"100"});
 const generation=new URL(createBody.transport.callback).searchParams.get("generation");
 assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a","channel.follow",generation));
 assert.notEqual(createBody.transport.secret,f.env.TWITCH_CHATBOT_EVENTSUB_SECRET);assert.doesNotMatch(JSON.stringify(result),/new-sub|bot-access|secret/);
 const n=calls.length;await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a","channel.follow",base,"owner-site-a"),/SUBSCRIPTION_EXISTS/);assert.equal(calls.length,n);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a","channel.subscribe",base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,n);
});
test("replay with altered signed payload and post-publish revision cannot start additional runs",async t=>{
 const f=fixture(t);f.seed();await deliver(f,event());
 const original=f.rows()[0];
 // Same delivery ID, altered yet correctly HMAC-signed payload must not
 // overwrite receipt data or trigger a new run.
 await deliver(f,event("channel.raid",{...raid,viewers:1000}));
 assert.equal(f.rows().length,1);assert.equal(JSON.parse(f.rows()[0].variables_json)["event.viewer_count"],42);
 const newDraft=JSON.stringify({flows:[flow("another","channel.raid",["event.viewer_count"])]});
 f.sql.prepare("UPDATE chatbot_configs SET active_revision=2,active_json=?,updated_at=?").run(newDraft,now);
 await deliver(f,event());assert.equal(f.rows().length,1);assert.equal(f.rows()[0].run_id,original.run_id);
});
test("daily and per-minute receipts budget clamps provider inbox before extra durable flow runs",async t=>{
 const f=fixture(t);f.seed();
 for(let i=0;i<51;i++)await deliver(f,event(),{messageId:"burst-"+i});
 assert.equal(f.rows().length,50);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,50);
 assert.equal((await deliver(f,event(),{messageId:"burst-0"})).status,204);
 assert.equal(f.rows().length,50);
});
