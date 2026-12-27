import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createTwitchBotAuthorizationUrl,exchangeTwitchBotAuthorizationCode,TWITCH_BOT_SCOPES,TWITCH_BOT_OAUTH_CALLBACK_PATH} from "../src/core/twitch-chatbot-oauth.ts";
import {createChatbotFlowRun,advanceChatbotFlowRun} from "../src/core/chatbot-flow-runtime.ts";
import {TWITCH_GOAL_BEGIN,TWITCH_GOAL_PROGRESS,TWITCH_GOAL_END,goalEventType,goalSchemaState} from "../src/core/chatbot-provider-goals.ts";
import {TWITCH_HYPE_PROGRESS,hypeProgressType,hypeProgressSchemaState} from "../src/core/chatbot-provider-hype-progress.ts";
import {TWITCH_SHOUTOUT_CREATE,TWITCH_SHOUTOUT_RECEIVE,shoutoutEventType,shoutoutSchemaState} from "../src/core/chatbot-provider-shoutouts.ts";
import {TWITCH_AD_BREAK_BEGIN,adBreakSchemaState} from "../src/core/chatbot-provider-ad-break.ts";
import {TWITCH_BITS_USE,TWITCH_CUSTOM_POWER_REDEMPTION,CHATBOT_POWER_EVENT_TYPES,powerEventSchemaReady} from "../src/core/chatbot-provider-power-events.ts";
import {
 CHATBOT_PROVIDER_EVENT_CALLBACK_PATH,CHATBOT_PROVIDER_EVENT_TYPES,CHATBOT_AGGREGATE_EVENT_TYPES,TWITCH_NATIVE_REDEMPTION_TRIGGER,verifyChatbotProviderEvent,deriveChatbotProviderEventSecret,readVerifiedSubathonEventFacts,readSubathonProviderBinding,
 readChatbotProviderEvents,subscribeChatbotProviderEvent,reconcileChatbotProviderEvent,unsubscribeChatbotProviderEvent,chatbotProviderEventsWebhook,
 providerEventFlowAuthorized,purgeChatbotProviderEventReceipts
} from "../src/core/chatbot-provider-events.ts";
const now=Date.parse("2026-12-06T10:00:00Z");
const base="https://creator.test"+CHATBOT_PROVIDER_EVENT_CALLBACK_PATH;
const gen="00000000-0000-4000-8000-000000000001";
const callback=base+"?generation="+gen;
const scopes=["moderator:read:followers","channel:read:subscriptions","bits:read","channel:manage:redemptions","channel:read:hype_train"];
const [GIFT,HYPE_BEGIN,HYPE_END]=CHATBOT_AGGREGATE_EVENT_TYPES;
const REDEEM=TWITCH_NATIVE_REDEMPTION_TRIGGER, rewardId="92af127c-7326-4483-a52b-b0da0be61c01";
const redemption={id:"17fa2df1-ad76-4804-bfa5-a40ef63efe63",broadcaster_user_id:"100",broadcaster_user_name:"PRIVATE_BROADCASTER",user_id:"999001",user_login:"PRIVATE_LOGIN",user_name:"PRIVATE_NAME",user_input:"PRIVATE_INPUT",status:"unfulfilled",redeemed_at:new Date(now-10).toISOString(),reward:{id:rewardId,cost:100,title:"PRIVATE_TITLE",prompt:"PRIVATE_PROMPT"}};
const gift={broadcaster_user_id:"100",broadcaster_user_name:"PRIVATE_BROADCASTER",user_id:"999001",user_login:"PRIVATE_LOGIN",user_name:"PRIVATE_NAME",tier:"1000",total:5,cumulative_total:456,is_anonymous:false};
const hypeTrain={id:"private-train-identity",broadcaster_user_id:"100",broadcaster_user_name:"PRIVATE_BROADCASTER",level:3,total:1500,started_at:new Date(now-50).toISOString(),ended_at:new Date(now-10).toISOString(),top_contributions:[{user_id:"999001",user_name:"PRIVATE_NAME",total:500,type:"bits"}],shared_train_participants:[{broadcaster_user_id:"999002",broadcaster_user_name:"PRIVATE_OTHER"}],is_shared_train:true,type:"regular"};
const migration=name=>readFileSync(new URL("../scripts/pending/"+name,import.meta.url),"utf8");
const flow=(id,type,vars=[])=>({id,schemaVersion:1,revision:1,enabled:true,trigger:{kind:type},entry:"chat",nodes:[{id:"chat",kind:"action",action:{kind:"chat.reply",text:"Szia "+vars.map(v=>"{{"+v+"}}").join(" ")}},{id:"overlay",kind:"action",action:{kind:"overlay.emit",overlayId:"main",event:"raid"}}],edges:[{from:"chat",to:"overlay",when:"success"}]});
function fixture(t,power=false){
 const sql=new DatabaseSync(":memory:");sql.exec("PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);CREATE TABLE users(id TEXT PRIMARY KEY);");
 sql.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT)`);
 for(const m of ["0043_chatbot_foundation.sql","0044_chatbot_automation.sql","0046_chatbot_provider_events.sql","0051_chatbot_provider_redemptions.sql","0053_chatbot_provider_aggregates.sql"])sql.exec(migration(m));
 if(power)sql.exec(migration("0080_chatbot_provider_power_events.sql"));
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
  for(const type of types)sql.prepare(`INSERT INTO ${goalEventType(type)?"chatbot_provider_goal_subscriptions":hypeProgressType(type)?"chatbot_provider_hype_progress_subscriptions":shoutoutEventType(type)?"chatbot_provider_shoutout_subscriptions":type===TWITCH_AD_BREAK_BEGIN?"chatbot_provider_ad_subscriptions":CHATBOT_POWER_EVENT_TYPES.includes(type)?"chatbot_provider_power_subscriptions":CHATBOT_AGGREGATE_EVENT_TYPES.includes(type)?"chatbot_provider_aggregate_subscriptions":type===REDEEM?"chatbot_provider_redemption_subscriptions":"chatbot_provider_event_subscriptions"}(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)`).run(site,type,"sub-"+site+"-"+type.replaceAll(".","-"),"owner-"+site,channel,callback,gen,now-1000,now-1000);
 }
 const rows=()=>sql.prepare("SELECT * FROM chatbot_flow_runs ORDER BY created_at,flow_id").all();
 return {sql,env,db,seed,rows};
}
function subscription(type,site="site-a",channel="100",opts={}){
 return {id:"sub-"+site+"-"+type.replaceAll(".","-"),type,version:type==="channel.follow"||type===HYPE_BEGIN||type===HYPE_END||hypeProgressType(type)?"2":"1",status:"enabled",condition:type==="channel.raid"?{to_broadcaster_user_id:channel}:(type==="channel.follow"||shoutoutEventType(type))?{broadcaster_user_id:channel,moderator_user_id:channel}:{broadcaster_user_id:channel},transport:{method:"webhook",callback},...opts};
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

test("all eleven official type/versions yield only bounded typed variables, preserve anonymous cheer",async t=>{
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
  [REDEEM,redemption,{"event.reward_id":rewardId,"event.amount":100}],
  [GIFT,gift,{"event.amount":5}],
  [GIFT,{...gift,is_anonymous:true,user_id:null,user_login:null,user_name:null,cumulative_total:null},{"event.amount":5}],
  [HYPE_BEGIN,hypeTrain,{"event.amount":1500,"event.level":3}],
  [HYPE_END,hypeTrain,{"event.amount":1500,"event.level":3}],
 ];
 assert.equal(CHATBOT_PROVIDER_EVENT_TYPES.length,20);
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
 const statuses=await readChatbotProviderEvents(f.env,"site-a");assert.equal(statuses.length,20);assert.equal(statuses[0].status,"enabled");assert.doesNotMatch(JSON.stringify(statuses),/sub-site|generation|provider-test-secret/);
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
 const f=fixture(t,true);f.seed("site-a","100","200",[flow("follow","channel.follow")],[]);
 const cipher=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"owner-access");
 // Match the production NOT NULL credential columns; validation now fences the complete observed credential.
 f.sql.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=?").run(cipher.ciphertext,cipher.iv,cipher.ciphertext,cipher.iv,new Date(Date.now()+3600000).toISOString());
 f.sql.exec("DELETE FROM bot_connections");
 let createBody,ownerGrant=scopes;
 const calls=mockFetch(t,(url,init)=>{
  if(url.pathname==="/oauth2/token"){
   if(init.body.get("grant_type")==="client_credentials")return appToken();
   return Response.json({access_token:"bot-access",refresh_token:"bot-refresh",expires_in:3600,token_type:"bearer"});
  }
  if(url.pathname==="/oauth2/validate"){
   const auth=new Headers(init.headers).get("authorization");
   return Response.json({user_id:auth?.includes("owner-access")?"100":"200",client_id:f.env.TWITCH_CLIENT_ID,login:"tester",expires_in:3599,scopes:auth?.includes("owner-access")?ownerGrant:[...TWITCH_BOT_SCOPES]});
  }
  assert.equal(url.origin,"https://api.twitch.tv");assert.equal(init.method,"POST");
  createBody=JSON.parse(init.body);return Response.json({data:[{id:createBody.type===REDEEM?"native-new-sub":createBody.type===HYPE_BEGIN?"hype-new-sub":createBody.type===TWITCH_BITS_USE?"bits-new-sub":createBody.type===TWITCH_CUSTOM_POWER_REDEMPTION?"custom-new-sub":createBody.type===TWITCH_AD_BREAK_BEGIN?"ad-new-sub":createBody.type===TWITCH_SHOUTOUT_CREATE?"so-new-out":createBody.type===TWITCH_SHOUTOUT_RECEIVE?"so-new-in":createBody.type===TWITCH_HYPE_PROGRESS?"hype-progress-new-sub":createBody.type===TWITCH_GOAL_BEGIN?"goal-begin-new-sub":createBody.type===TWITCH_GOAL_PROGRESS?"goal-progress-new-sub":createBody.type===TWITCH_GOAL_END?"goal-end-new-sub":"new-sub",status:"webhook_callback_verification_pending",...createBody,...((createBody.type===REDEEM||createBody.type===TWITCH_CUSTOM_POWER_REDEMPTION)?{condition:{...createBody.condition,reward_id:""}}:{})}]},{status:202});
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
 ownerGrant=["channel:manage:redemptions"]; // official alternate grant, not bot scope
 result=await subscribeChatbotProviderEvent(f.env,"site-a",REDEEM,base,"owner-site-a");
 assert.equal(result.status,"webhook_callback_verification_pending");assert.equal(result.scopeAvailable,true);
 assert.equal(createBody.type,REDEEM);assert.equal(createBody.version,"1");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});
 const nativeGeneration=new URL(createBody.transport.callback).searchParams.get("generation");
 assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a",REDEEM,nativeGeneration));
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_redemption_subscriptions").get().n,1);
 let nextCalls=calls.length;await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",REDEEM,base,"owner-site-a"),/SUBSCRIPTION_EXISTS/);assert.equal(calls.length,nextCalls);
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",HYPE_BEGIN,base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
 ownerGrant=["channel:read:hype_train"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 result=await subscribeChatbotProviderEvent(f.env,"site-a",HYPE_BEGIN,base,"owner-site-a");
 assert.equal(result.status,"webhook_callback_verification_pending");assert.equal(result.scopeAvailable,true);
 assert.equal(createBody.type,HYPE_BEGIN);assert.equal(createBody.version,"2");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});
 const hypeGeneration=new URL(createBody.transport.callback).searchParams.get("generation");
 assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a",HYPE_BEGIN,hypeGeneration));
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_aggregate_subscriptions").get().n,1);
 nextCalls=calls.length;
 ownerGrant=["channel:manage:power_ups"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_BITS_USE,base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
 result=await subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_CUSTOM_POWER_REDEMPTION,base,"owner-site-a");
 assert.equal(result.scopeAvailable,true);assert.equal(result.alternateScope,"channel:manage:power_ups");assert.equal(result.status,"webhook_callback_verification_pending");
 assert.equal(createBody.type,TWITCH_CUSTOM_POWER_REDEMPTION);assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});assert.equal(createBody.version,"1");
 ownerGrant=["bits:read"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 result=await subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_BITS_USE,base,"owner-site-a");
 assert.equal(result.scopeAvailable,true);assert.equal(result.status,"webhook_callback_verification_pending");assert.equal(createBody.type,TWITCH_BITS_USE);assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_power_subscriptions").get().n,2);
 nextCalls=calls.length;
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_AD_BREAK_BEGIN,base,"owner-site-a"),/SCHEMA_UNAVAILABLE/);assert.equal(calls.length,nextCalls);
 f.sql.exec(migration("0084_chatbot_provider_ad_break.sql"));
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_AD_BREAK_BEGIN,base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
 ownerGrant=["channel:read:ads"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 result=await subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_AD_BREAK_BEGIN,base,"owner-site-a");
 assert.equal(result.scopeAvailable,true);assert.equal(result.status,"webhook_callback_verification_pending");
 assert.equal(createBody.type,TWITCH_AD_BREAK_BEGIN);assert.equal(createBody.version,"1");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});
 const adGeneration=new URL(createBody.transport.callback).searchParams.get("generation");
 assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a",TWITCH_AD_BREAK_BEGIN,adGeneration));
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_ad_subscriptions").get().n,1);
 nextCalls=calls.length;
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_AD_BREAK_BEGIN,base,"owner-site-a"),/SUBSCRIPTION_EXISTS/);assert.equal(calls.length,nextCalls);
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_SHOUTOUT_CREATE,base,"owner-site-a"),/SCHEMA_UNAVAILABLE/);assert.equal(calls.length,nextCalls);
 f.sql.exec(migration("0085_chatbot_provider_shoutouts.sql"));
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_SHOUTOUT_CREATE,base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
 ownerGrant=["moderator:read:shoutouts"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 for(const type of [TWITCH_SHOUTOUT_CREATE,TWITCH_SHOUTOUT_RECEIVE]){
  result=await subscribeChatbotProviderEvent(f.env,"site-a",type,base,"owner-site-a");
  assert.equal(result.scopeAvailable,true);assert.equal(result.alternateScope,"moderator:manage:shoutouts");assert.equal(result.status,"webhook_callback_verification_pending");
  assert.equal(createBody.type,type);assert.equal(createBody.version,"1");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100",moderator_user_id:"100"});
  const gen=new URL(createBody.transport.callback).searchParams.get("generation");
  assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a",type,gen));
 }
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_shoutout_subscriptions").get().n,2);
 nextCalls=calls.length;
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_HYPE_PROGRESS,base,"owner-site-a"),/SCHEMA_UNAVAILABLE/);assert.equal(calls.length,nextCalls);
 f.sql.exec(migration("0086_chatbot_provider_hype_progress.sql"));
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_HYPE_PROGRESS,base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
 ownerGrant=["channel:read:hype_train"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 result=await subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_HYPE_PROGRESS,base,"owner-site-a");
 assert.equal(result.scopeAvailable,true);assert.equal(result.status,"webhook_callback_verification_pending");
 assert.equal(createBody.type,TWITCH_HYPE_PROGRESS);assert.equal(createBody.version,"2");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});
 const hpGen=new URL(createBody.transport.callback).searchParams.get("generation");
 assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a",TWITCH_HYPE_PROGRESS,hpGen));
 nextCalls=calls.length;
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_HYPE_PROGRESS,base,"owner-site-a"),/SUBSCRIPTION_EXISTS/);assert.equal(calls.length,nextCalls);
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_GOAL_BEGIN,base,"owner-site-a"),/SCHEMA_UNAVAILABLE/);assert.equal(calls.length,nextCalls);
 f.sql.exec(migration("0087_chatbot_provider_goals.sql"));
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",TWITCH_GOAL_BEGIN,base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
 ownerGrant=["channel:read:goals"];f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(ownerGrant));
 for(const type of [TWITCH_GOAL_BEGIN,TWITCH_GOAL_PROGRESS,TWITCH_GOAL_END]){
  result=await subscribeChatbotProviderEvent(f.env,"site-a",type,base,"owner-site-a");
  assert.equal(result.scopeAvailable,true);assert.equal(result.status,"webhook_callback_verification_pending");
  assert.equal(createBody.type,type);assert.equal(createBody.version,"1");assert.deepEqual(createBody.condition,{broadcaster_user_id:"100"});
  const gen=new URL(createBody.transport.callback).searchParams.get("generation");
  assert.equal(createBody.transport.secret,await deriveChatbotProviderEventSecret(f.env,"site-a",type,gen));
 }
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_goal_subscriptions").get().n,3);
 nextCalls=calls.length;




 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a","channel.subscribe",base,"owner-site-a"),/SCOPE_REQUIRED/);assert.equal(calls.length,nextCalls);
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

const redeemFlow=(id,reference)=>({...flow(id,REDEEM,["event.reward_id","event.amount"]),trigger:{kind:REDEEM,...(reference?{reference}:{})}});
const nativeEvent=(patch={},condition={broadcaster_user_id:"100",reward_id:""})=>event(REDEEM,{...redemption,...patch},{condition});

test("native redemptions use verified actual timestamp, exact reward reference and only typed reward variables",async t=>{
 const f=fixture(t),wrong="aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
 f.seed("site-a","100","200",[redeemFlow("all"),redeemFlow("selected",rewardId),redeemFlow("wrong",wrong)],[REDEEM]);
 // The least-privilege read grant works on its own.
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(["channel:read:redemptions"]));
 const statuses=await readChatbotProviderEvents(f.env,"site-a"),status=statuses.find(x=>x.type===REDEEM);
 assert.equal(status.status,"enabled");assert.equal(status.scopeAvailable,true);assert.equal(status.requiredScope,"channel:read:redemptions");
 const body=nativeEvent();
 const verified=await verifyChatbotProviderEvent(await signed(f.env,body),f.env,"site-a",now);
 assert.equal(verified.occurredAtMs,now-10);assert.match(verified.nativeRedemption.occurrenceId,/^redeem_[a-f0-9]{64}$/);
 assert.equal(verified.nativeRedemption.actionable,true);assert.equal(Object.isFrozen(verified.nativeRedemption),true);
 assert.doesNotMatch(JSON.stringify(verified),/PRIVATE|999001|17fa2df1/);
 assert.equal((await deliver(f,body)).status,204);
 const rows=f.rows();assert.equal(rows.length,2);
 assert.deepEqual(rows.map(r=>r.flow_id),["all","selected"]);
 for(const r of rows){
  assert.deepEqual(JSON.parse(r.variables_json),{"event.reward_id":rewardId,"event.amount":100});
  assert.equal(r.occurrence_id,verified.nativeRedemption.occurrenceId);assert.equal(r.occurred_at,now-10);
  assert.equal(await providerEventFlowAuthorized(f.env,who(r)),true);
 }
 const receipt=f.sql.prepare("SELECT * FROM chatbot_provider_redemption_receipts").get();
 assert.equal(receipt.reward_id,rewardId);assert.equal(receipt.amount,100);assert.equal(receipt.provider_message_id,"delivery-one");
 assert.equal(receipt.delivery_id,verified.nativeRedemption.occurrenceId);
 for(const persisted of [rows,receipt,f.sql.prepare("SELECT * FROM chatbot_provider_event_receipts").get()])assert.doesNotMatch(JSON.stringify(persisted),/PRIVATE|999001|17fa2df1/);
 assert.equal((await deliver(f,body)).status,204);
 assert.equal((await deliver(f,body,{messageId:"same-redemption-different-delivery"})).status,204);
 assert.equal((await deliver(f,nativeEvent({id:"different-redemption"}))).status,204);
 assert.equal((await deliver(f,nativeEvent({reward:{...redemption.reward,cost:9999}}),{messageId:"new-delivery"})).status,204);
 assert.equal(f.rows().length,2);assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,1);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_redemption_receipts").get().n,1);
 // Even internal callers cannot reserve a mismatching reward with the
 // existing valid receipt's occurrence key.
 const wrongRun=await createChatbotFlowRun(f.db,{siteId:"site-a",channelId:"100",flowId:"wrong",verified:true,trigger:{kind:REDEEM,reference:wrong},occurrenceId:rows[0].occurrence_id,occurredAtMs:now-10,variables:{"event.reward_id":rewardId,"event.amount":100}},now);
 assert.equal(wrongRun.status,"blocked");
 const forged=f.sql.prepare(`INSERT INTO chatbot_flow_runs(site_id,run_id,flow_id,revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,variables_json,occurred_at,created_at,expires_at,next_at,status)
 SELECT site_id,'forged','invented',revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,?,occurred_at,created_at,expires_at,next_at,status
 FROM chatbot_flow_runs WHERE flow_id='all'`).run(JSON.stringify({"event.amount":101,"user.display_name":"private"}));
 assert.equal(forged.changes,0);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");
 assert.equal(await providerEventFlowAuthorized(f.env,who(rows[0])),false);
 assert.equal(await purgeChatbotProviderEventReceipts(f.env,now+9*86400000),1);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_redemption_receipts").get().n,0);
});

test("native redemption fail closed for absent grant, stale original redemption, wrong condition, invalid payload, pause and race",async t=>{
 const f=fixture(t);f.seed("site-a","100","200",[redeemFlow("all")],[REDEEM]);
 const cases=[
  {id:"old",redeemed_at:new Date(now-600001).toISOString()},
  {id:"before-publish",redeemed_at:new Date(now-2000).toISOString()},
  {id:"future",redeemed_at:new Date(now+5).toISOString()},
  {id:"unknown",status:"unknown"},
  {id:"cancelled",status:"canceled"}
 ];
 for(const patch of cases)assert.equal((await deliver(f,nativeEvent(patch),{messageId:patch.id})).status,204);
 for(const patch of [{reward:{...redemption.reward,cost:0}},{reward:{...redemption.reward,cost:1000000001}},{reward:{id:"<script>",cost:10}},{status:"invented"},{redeemed_at:"invalid"},{broadcaster_user_id:"999"}])
  assert.equal((await deliver(f,nativeEvent(patch))).status,403);
 assert.equal((await deliver(f,nativeEvent({},{broadcaster_user_id:"100",reward_id:rewardId}))).status,403);
 assert.equal((await deliver(f,nativeEvent({},{broadcaster_user_id:"100",unexpected:"x"}))).status,403);
 assert.equal((await deliver(f,nativeEvent(),{versionOverride:"2"})).status,403);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");
 assert.equal((await deliver(f,nativeEvent())).status,204);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(x=>x.type===REDEEM).scopeAvailable,false);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(["channel:manage:redemptions"]));
 f.sql.exec("UPDATE chatbot_configs SET paused=1");
 assert.equal((await deliver(f,nativeEvent())).status,204);
 assert.equal(f.rows().length,0);assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_redemption_receipts").get().n,0);
 f.sql.exec("UPDATE chatbot_configs SET paused=0");
 f.db.beforeRun=q=>{if(q.includes("INSERT INTO chatbot_flow_runs")){f.db.beforeRun=null;f.sql.exec("UPDATE chatbot_provider_redemption_subscriptions SET status='revoked'");}};
 assert.equal((await deliver(f,nativeEvent())).status,204);
 assert.equal(f.rows().length,0,"native SQL run guard fences intervening revoke");
});

test("native challenge/fulfillment notification/revocation bind exact generation and cancel native flow",async t=>{
 const f=fixture(t);f.seed("site-a","100","200",[redeemFlow("native")],[REDEEM]);
 f.sql.exec("UPDATE chatbot_provider_redemption_subscriptions SET status='registering',provider_subscription_id=NULL,enabled_at=NULL");
 const challenge={subscription:subscription(REDEEM,"site-a","100",{status:"webhook_callback_verification_pending",condition:{broadcaster_user_id:"100",reward_id:""}}),challenge:"native-challenge"};
 let res=await deliver(f,challenge,{kind:"webhook_callback_verification",time:now-50},now-50);
 assert.equal(res.status,200);assert.equal(await res.text(),"native-challenge");
 assert.equal((await deliver(f,{...challenge,subscription:{...challenge.subscription,id:"wrong-sub"}},{kind:"webhook_callback_verification"})).status,403);
 const body=nativeEvent({status:"fulfilled"});
 assert.equal((await deliver(f,body)).status,204);assert.equal(f.rows().length,1);
 assert.equal(await providerEventFlowAuthorized(f.env,who(f.rows()[0])),true);
 const revoke={subscription:subscription(REDEEM,"site-a","100",{status:"authorization_revoked",condition:{broadcaster_user_id:"100",reward_id:""}})};
 assert.equal((await deliver(f,revoke,{kind:"revocation",messageId:"native-revoke"})).status,204);
 assert.equal(f.rows()[0].status,"cancelled");assert.equal(await providerEventFlowAuthorized(f.env,who(f.rows()[0])),false);
 assert.equal((await deliver(f,challenge,{kind:"webhook_callback_verification"})).status,403);
});

test("native reconcile/delete only its exact unrestricted subscription and never cancel ordinary raid flows",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[redeemFlow("native"),flow("raid","channel.raid",["event.viewer_count"])],[REDEEM,"channel.raid"]);
 assert.equal((await deliver(f,nativeEvent(),{messageId:"native-delivery"})).status,204);
 assert.equal((await deliver(f,event(),{messageId:"raid-delivery"})).status,204);
 const native=f.rows().find(r=>r.flow_id==="native"),raidRun=f.rows().find(r=>r.flow_id==="raid");
 assert.ok(native&&raidRun);
 const exact=subscription(REDEEM,"site-a","100",{condition:{broadcaster_user_id:"100",reward_id:""}});
 let reply={...exact,condition:{broadcaster_user_id:"100",reward_id:rewardId}},deleted=false;
 const calls=mockFetch(t,(url,init)=>{
  if(url.pathname==="/oauth2/token")return appToken();
  assert.equal(url.origin,"https://api.twitch.tv");
  if(init.method==="GET"){
   assert.equal(url.searchParams.get("subscription_id"),exact.id);
   return Response.json({data:deleted?[]:[reply],pagination:{}});
  }
  assert.equal(init.method,"DELETE");assert.equal(url.searchParams.get("id"),exact.id);deleted=true;return new Response(null,{status:204});
 });
 await assert.rejects(reconcileChatbotProviderEvent(f.env,"site-a",REDEEM,base,"owner-site-a"),/CONDITION_MISMATCH/);
 assert.equal(deleted,false);assert.equal(f.rows().find(r=>r.flow_id==="native").status,"active");
 reply=exact;
 assert.equal((await reconcileChatbotProviderEvent(f.env,"site-a",REDEEM,base,"owner-site-a")).status,"enabled");
 assert.equal((await unsubscribeChatbotProviderEvent(f.env,"site-a",REDEEM,base,"owner-site-a")).status,"not_subscribed");
 assert.equal(deleted,true);assert.ok(calls.some(c=>c.init.method==="DELETE"));
 assert.equal(f.rows().find(r=>r.flow_id==="native").status,"cancelled");
 assert.equal(f.rows().find(r=>r.flow_id==="raid").status,"active");
 assert.equal(await providerEventFlowAuthorized(f.env,who(native)),false);
 assert.equal(await providerEventFlowAuthorized(f.env,who(raidRun)),true);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_subscriptions_v2").get().n,1);
});

const aggregateFlow=(id,type)=>flow(id,type,type===GIFT?["event.amount"]:["event.amount","event.level"]);
const aggregateBody=(type,patch={},opts={})=>event(type,{...(type===GIFT?gift:hypeTrain),...patch},opts);

test("gift and Hype Train v2 triggers store only typed aggregate amounts, hash identities and deduplicate each transition",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[aggregateFlow("gift",GIFT),aggregateFlow("begin",HYPE_BEGIN),aggregateFlow("end",HYPE_END)],CHATBOT_AGGREGATE_EVENT_TYPES);
 const status=await readChatbotProviderEvents(f.env,"site-a");
 assert.deepEqual(status.filter(s=>CHATBOT_AGGREGATE_EVENT_TYPES.includes(s.type)).map(s=>[s.type,s.version,s.requiredScope,s.scopeAvailable,s.status]),[
  [GIFT,"1","channel:read:subscriptions",true,"enabled"],
  [HYPE_BEGIN,"2","channel:read:hype_train",true,"enabled"],
  [HYPE_END,"2","channel:read:hype_train",true,"enabled"]
 ]);
 // A gift matching promotion is treated as Twitch's aggregate; identities
 // and cumulative totals may be absent or private, so never project them.
 const anonymous=aggregateBody(GIFT,{is_anonymous:true,user_id:null,user_login:null,user_name:null,cumulative_total:null});
 assert.equal((await deliver(f,anonymous,{messageId:"gift-anonymous"})).status,204);
 assert.equal((await deliver(f,anonymous,{messageId:"gift-anonymous"})).status,204);
 assert.equal((await deliver(f,aggregateBody(GIFT,{total:999}),{messageId:"gift-anonymous"})).status,204);
 assert.equal((await deliver(f,aggregateBody(GIFT),{messageId:"gift-other"})).status,204);
 // Twitch can deliver out of order. Begin and end share an ID but have
 // different dedup domains; neither blocks the genuinely distinct event.
 const end=aggregateBody(HYPE_END),begin=aggregateBody(HYPE_BEGIN);
 const endProjection=await verifyChatbotProviderEvent(await signed(f.env,end,{messageId:"train-end"}),f.env,"site-a",now);
 assert.equal(endProjection.occurredAtMs,now-10);assert.ok(Object.isFrozen(endProjection.aggregateEvent));
 assert.match(endProjection.aggregateEvent.occurrenceId,/^aggv1_[a-f0-9]{64}$/);
 assert.doesNotMatch(JSON.stringify(endProjection),/PRIVATE|999001|999002|private-train-identity/);
 assert.equal((await deliver(f,end,{messageId:"train-end"})).status,204);
 assert.equal((await deliver(f,begin,{messageId:"train-begin"})).status,204);
 assert.equal((await deliver(f,begin,{messageId:"train-begin-again"})).status,204);
 assert.equal((await deliver(f,aggregateBody(HYPE_END,{total:999999}),{messageId:"train-end-again"})).status,204);
 assert.equal((await deliver(f,aggregateBody(HYPE_END,{id:"different-train"}),{messageId:"train-end"})).status,204);
 const rows=f.rows();
 assert.equal(rows.length,4);assert.deepEqual(rows.map(r=>r.flow_id),["begin","end","gift","gift"]);
 for(const r of rows){
  assert.deepEqual(JSON.parse(r.variables_json),r.flow_id==="gift"?{"event.amount":5}:{"event.amount":1500,"event.level":3});
  assert.equal(await providerEventFlowAuthorized(f.env,who(r)),true);
  assert.match(r.occurrence_id,/^aggv1_[a-f0-9]{64}$/);
 }
 const began=rows.find(r=>r.flow_id==="begin"),ended=rows.find(r=>r.flow_id==="end");
 assert.equal(began.occurred_at,now-50);assert.equal(ended.occurred_at,now-10);assert.notEqual(began.occurrence_id,ended.occurrence_id);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,4);
 const details=f.sql.prepare("SELECT * FROM chatbot_provider_aggregate_receipts ORDER BY provider_message_id").all();
 assert.deepEqual(details.map(d=>[d.provider_message_id,d.amount,d.level]),[["gift-anonymous",5,null],["gift-other",5,null],["train-begin",1500,3],["train-end",1500,3]]);
 assert.doesNotMatch(JSON.stringify([details,rows,f.sql.prepare("SELECT * FROM chatbot_provider_event_receipts").all()]),/PRIVATE|999001|999002|private-train-identity|cumulative_total|top_contributions|shared_train_participants/);
 // Receipt and snapshot must agree; even an internal direct insert cannot
 // attach extra names, a different level, or a reference to this occurrence.
 for(const vars of [{"event.level":4},{"event.amount":1501},{"user.display_name":"private"}]){
  const result=f.sql.prepare(`INSERT INTO chatbot_flow_runs(site_id,run_id,flow_id,revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,variables_json,occurred_at,created_at,expires_at,next_at,status)
   SELECT site_id,'forged','invented',revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,?,occurred_at,created_at,expires_at,next_at,status FROM chatbot_flow_runs WHERE flow_id='begin'`).run(JSON.stringify(vars));
  assert.equal(result.changes,0);
 }
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(["channel:read:subscriptions"]));
 assert.equal(await providerEventFlowAuthorized(f.env,who(began)),false);assert.equal(await providerEventFlowAuthorized(f.env,who(rows.find(r=>r.flow_id==="gift"))),true);
 assert.equal(await purgeChatbotProviderEventReceipts(f.env,now+9*86400000),4);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_aggregate_receipts").get().n,0);
});

test("aggregate triggers reject incorrect grant, subtype, payload and scope race; historical Hype Train begin is not replayed",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[aggregateFlow("gift",GIFT),aggregateFlow("begin",HYPE_BEGIN),aggregateFlow("end",HYPE_END)],CHATBOT_AGGREGATE_EVENT_TYPES);
 for(const patch of [{total:0},{total:1.5},{total:1000000001},{is_anonymous:"true"},{broadcaster_user_id:"999"}])
  assert.equal((await deliver(f,aggregateBody(GIFT,patch))).status,403);
 for(const patch of [{total:-1},{total:1000000001},{level:0},{level:1.5},{level:1000001},{id:"<injected>"},{started_at:"invalid"}])
  assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN,patch))).status,403);
 assert.equal((await deliver(f,aggregateBody(HYPE_END,{ended_at:new Date(now-1000).toISOString()}))).status,403);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN,{}, {condition:{broadcaster_user_id:"100",extra:"999"}}))).status,403);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN),{versionOverride:"1"})).status,403);
 assert.equal((await deliver(f,aggregateBody(GIFT),{versionOverride:"2"})).status,403);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN),{site:"site-b"})).status,403);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN,{started_at:new Date(now-600001).toISOString()}),{messageId:"stale"})).status,204);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN,{started_at:new Date(now-2000).toISOString()}),{messageId:"pre-publish"})).status,204);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN,{started_at:new Date(now+5).toISOString()}),{messageId:"future"})).status,204);
 await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a","channel.hype_train.progress",base,"owner-site-a"),/SCHEMA_UNAVAILABLE/);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN))).status,204);
 assert.equal((await deliver(f,aggregateBody(GIFT))).status,204);
 assert.equal(f.rows().length,0);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).filter(s=>CHATBOT_AGGREGATE_EVENT_TYPES.includes(s.type)).every(s=>!s.scopeAvailable),true);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=?").run(JSON.stringify(["channel:read:hype_train"]));
 f.sql.exec("UPDATE chatbot_configs SET paused=1");
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN))).status,204);
 assert.equal(f.rows().length,0);
 f.sql.exec("UPDATE chatbot_configs SET paused=0");
 f.db.beforeRun=q=>{if(q.includes("INSERT INTO chatbot_flow_runs")){f.db.beforeRun=null;f.sql.exec("UPDATE chatbot_provider_aggregate_subscriptions SET status='revoked' WHERE event_type='channel.hype_train.begin'");}};
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN))).status,204);
 assert.equal(f.rows().length,0,"DB guard sees revocation after receipt but before reservation");
 // A long earlier shared train can end after publication. Only its end is
 // fresh, so the end transition remains usable.
 assert.equal((await deliver(f,aggregateBody(HYPE_END,{started_at:new Date(now-1200000).toISOString()}),{messageId:"long-train-end"})).status,204);
 assert.equal(f.rows().length,1);assert.equal(f.rows()[0].flow_id,"end");
});

test("aggregate challenge, exact provider reconciliation and revoke/delete cancel only the matching type",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[aggregateFlow("gift",GIFT),aggregateFlow("begin",HYPE_BEGIN),aggregateFlow("end",HYPE_END)],CHATBOT_AGGREGATE_EVENT_TYPES);
 f.sql.prepare("UPDATE chatbot_provider_aggregate_subscriptions SET status='registering',provider_subscription_id=NULL,enabled_at=NULL WHERE event_type=?").run(HYPE_BEGIN);
 const challenge={subscription:subscription(HYPE_BEGIN,"site-a","100",{status:"webhook_callback_verification_pending"}),challenge:"plain-hype-challenge"};
 let res=await deliver(f,challenge,{kind:"webhook_callback_verification",time:now-100},now-100);
 assert.equal(res.status,200);assert.equal(await res.text(),"plain-hype-challenge");
 assert.equal((await deliver(f,{...challenge,subscription:{...challenge.subscription,id:"wrong-sub"}},{kind:"webhook_callback_verification"})).status,403);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN),{messageId:"start"})).status,204);
 assert.equal((await deliver(f,aggregateBody(HYPE_END),{messageId:"end"})).status,204);
 assert.equal((await deliver(f,aggregateBody(GIFT),{messageId:"gift"})).status,204);
 assert.equal(f.rows().length,3);
 const revoke={subscription:subscription(HYPE_BEGIN,"site-a","100",{status:"authorization_revoked"})};
 assert.equal((await deliver(f,revoke,{kind:"revocation",messageId:"revoke-begin"})).status,204);
 assert.deepEqual(f.rows().map(r=>[r.flow_id,r.status]),[["begin","cancelled"],["end","active"],["gift","active"]]);
 const exact=subscription(GIFT);let reply={...exact,condition:{broadcaster_user_id:"999"}},deleted=false;
 const calls=mockFetch(t,(url,init)=>{
  if(url.pathname==="/oauth2/token")return appToken();
  assert.equal(url.origin,"https://api.twitch.tv");
  if(init.method==="GET"){
   assert.equal(url.searchParams.get("subscription_id"),exact.id);
   return Response.json({data:deleted?[]:[reply],pagination:{}});
  }
  assert.equal(init.method,"DELETE");assert.equal(url.searchParams.get("id"),exact.id);deleted=true;return new Response(null,{status:204});
 });
 await assert.rejects(reconcileChatbotProviderEvent(f.env,"site-a",GIFT,base,"owner-site-a"),/PROVIDER_BINDING_MISMATCH/);
 assert.equal(deleted,false);reply=exact;
 assert.equal((await reconcileChatbotProviderEvent(f.env,"site-a",GIFT,base,"owner-site-a")).status,"enabled");
 assert.equal((await unsubscribeChatbotProviderEvent(f.env,"site-a",GIFT,base,"owner-site-a")).status,"not_subscribed");
 assert.equal(deleted,true);assert.ok(calls.some(c=>c.init.method==="DELETE"));
 assert.deepEqual(f.rows().map(r=>[r.flow_id,r.status]),[["begin","cancelled"],["end","active"],["gift","cancelled"]]);
 assert.equal(await providerEventFlowAuthorized(f.env,who(f.rows().find(r=>r.flow_id==="end"))),true);
});

test("shared Hype Train identity is separately hashed and scoped for each authorized site",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[aggregateFlow("begin",HYPE_BEGIN)],[HYPE_BEGIN]);
 f.seed("site-b","300","400",[aggregateFlow("begin",HYPE_BEGIN)],[HYPE_BEGIN]);
 const a=aggregateBody(HYPE_BEGIN),b={subscription:subscription(HYPE_BEGIN,"site-b","300"),event:{...hypeTrain,broadcaster_user_id:"300"}};
 assert.equal((await deliver(f,a,{messageId:"shared-a"})).status,204);
 const request=await signed(f.env,b,{site:"site-b",messageId:"shared-b"});
 assert.equal((await chatbotProviderEventsWebhook(request,f.env,"site-b",now)).status,204);
 const rows=f.rows();assert.equal(rows.length,2);
 const ar=rows.find(r=>r.site_id==="site-a"),br=rows.find(r=>r.site_id==="site-b");
 assert.notEqual(ar.occurrence_id,br.occurrence_id);
 assert.equal(await providerEventFlowAuthorized(f.env,who(ar)),true);assert.equal(await providerEventFlowAuthorized(f.env,who(br)),true);
 f.sql.exec("DELETE FROM chatbot_provider_aggregate_subscriptions WHERE site_id='site-a'");
 assert.equal(await providerEventFlowAuthorized(f.env,who(ar)),false);assert.equal(await providerEventFlowAuthorized(f.env,who(br)),true);
});

test("all eleven provider types share the same receipt budget, including aggregate and native receipts",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[flow("raid","channel.raid",["event.viewer_count"]),redeemFlow("redemption"),aggregateFlow("gift",GIFT),aggregateFlow("begin",HYPE_BEGIN)],[REDEEM,"channel.raid",GIFT,HYPE_BEGIN]);
 for(let i=0;i<48;i++)assert.equal((await deliver(f,event(),{messageId:"mix-raid-"+i})).status,204);
 assert.equal((await deliver(f,nativeEvent(),{messageId:"mix-native"})).status,204);
 assert.equal((await deliver(f,aggregateBody(GIFT),{messageId:"mix-gift"})).status,204);
 assert.equal((await deliver(f,aggregateBody(HYPE_BEGIN),{messageId:"mix-over-limit"})).status,204);
 assert.equal(f.rows().length,50);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,50);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_redemption_receipts").get().n,1);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_aggregate_receipts").get().n,1);
 assert.equal(f.rows().some(r=>r.flow_id==="begin"),false);
 assert.equal((await deliver(f,aggregateBody(GIFT),{messageId:"mix-gift"})).status,204);
 assert.equal(f.rows().length,50);
});

const PWR=TWITCH_CUSTOM_POWER_REDEMPTION,BITS=TWITCH_BITS_USE;
const customEvent={id:"unique-redemption",broadcaster_user_id:"100",user_id:"999001",user_login:"PRIVATE_LOGIN",user_name:"PRIVATE_NAME",user_input:"PRIVATE_INPUT",status:"fulfilled",redeemed_at:new Date(now-10).toISOString(),custom_power_up:{id:rewardId,bits:100,title:"PRIVATE_TITLE",prompt:"PRIVATE_PROMPT"}};
const bitsEvent={broadcaster_user_id:"100",user_id:"999001",bits:25,type:"power_up",power_up:{type:"celebration",emote:null,message_effect_id:null},custom_power_up:null,message:{text:"PRIVATE_CHAT",fragments:[]}};
const customBody=(patch={},condition={broadcaster_user_id:"100",reward_id:""})=>event(PWR,{...customEvent,...patch},{condition});
const bitsBody=(patch={})=>event(BITS,{...bitsEvent,...patch});
test("0080 candidate absent or partial fails closed while existing subscriptions remain readable",async t=>{
 const f=fixture(t);f.seed();assert.equal(await powerEventSchemaReady(f.env),false);
 const list=await readChatbotProviderEvents(f.env,"site-a");
 assert.equal(list.find(x=>x.type==="channel.raid").status,"enabled");
 for(const type of CHATBOT_POWER_EVENT_TYPES){const status=list.find(x=>x.type===type);assert.equal(status.schemaAvailable,false);assert.equal(status.scopeAvailable,false);await assert.rejects(subscribeChatbotProviderEvent(f.env,"site-a",type,base,"owner-site-a"),/SCHEMA_UNAVAILABLE/);}
 assert.equal((await deliver(f,customBody())).status,503);
 f.sql.exec(migration("0080_chatbot_provider_power_events.sql"));
 assert.equal(await powerEventSchemaReady(f.env),true);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_subscriptions_v3").get().n,1);
 f.sql.exec(migration("0080_chatbot_provider_power_events.sql"));
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_subscriptions_v3").get().n,1);
 f.sql.exec("DROP TRIGGER chatbot_provider_power_receipt_immutable");
 assert.equal(await powerEventSchemaReady(f.env),false);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===BITS).status,"uncertain");
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type==="channel.raid").status,"enabled");
 f.sql.exec(migration("0080_chatbot_provider_power_events.sql"));assert.equal(await powerEventSchemaReady(f.env),true);
 assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(),[]);
});
test("two disjoint Power-up triggers preserve tenant privacy, no duplicate Cheer/custom Bits Use, broadcaster-free zero Bits",async t=>{
 const f=fixture(t,true);
 const flows=[flow("built",BITS,["event.amount","event.power_up_type"]),{...flow("custom",PWR,["event.amount","event.is_free","event.reward_id"]),trigger:{kind:PWR,reference:rewardId}}];
 f.seed("site-a","100","200",flows,[BITS,PWR]);f.seed("site-b","300","400",flows,[BITS,PWR]);
 const projection=await verifyChatbotProviderEvent(await signed(f.env,customBody()),f.env,"site-a",now);
 assert.deepEqual(projection.variables,{"event.amount":100,"event.is_free":false,"event.reward_id":rewardId});assert.doesNotMatch(JSON.stringify(projection),/PRIVATE|999001|unique-redemption/);
 assert.equal(projection.occurredAtMs,now-10);assert.ok(Object.isFrozen(projection.powerEvent));
 const signedBuiltin=await verifyChatbotProviderEvent(await signed(f.env,bitsBody()),f.env,"site-a",now);
 assert.deepEqual(signedBuiltin.variables,{"event.amount":25,"event.is_free":false,"event.power_up_type":"celebration"});
 assert.equal((await deliver(f,customBody(),{messageId:"custom-a"})).status,204);
 assert.equal((await deliver(f,customBody(),{messageId:"custom-new-delivery"})).status,204);
 assert.equal((await deliver(f,bitsBody({type:"cheer",power_up:null,user_id:null}),{messageId:"overlap-cheer"})).status,204);
 assert.equal((await deliver(f,bitsBody({type:"custom_power_up",power_up:null,custom_power_up:{reward_id:rewardId}}),{messageId:"overlap-custom"})).status,204);
 assert.equal((await deliver(f,bitsBody(),{messageId:"builtin-a"})).status,204);
 assert.equal((await deliver(f,bitsBody(),{messageId:"builtin-a"})).status,204);
 assert.equal((await deliver(f,customBody({id:"free-redemption",user_id:"100"}),{messageId:"free-a"})).status,204);
 assert.equal(f.rows().length,3,JSON.stringify(f.rows().map(r=>[r.flow_id,r.variables_json])));
 const free=f.rows().find(r=>JSON.parse(r.variables_json)["event.is_free"]===true);assert.ok(free);assert.equal(JSON.parse(free.variables_json)["event.amount"],0);
 const builtin=f.rows().find(r=>r.flow_id==="built");assert.deepEqual(JSON.parse(builtin.variables_json),{"event.amount":25,"event.power_up_type":"celebration"});
 const peer={subscription:subscription(PWR,"site-b","300"),event:{...customEvent,broadcaster_user_id:"300"}};
 assert.equal((await chatbotProviderEventsWebhook(await signed(f.env,peer,{site:"site-b",messageId:"custom-a"}),f.env,"site-b",now)).status,204);
 assert.equal(f.rows().length,4);const b=f.rows().find(r=>r.site_id==="site-b");assert.notEqual(b.occurrence_id,f.rows().find(r=>r.site_id==="site-a"&&r.flow_id==="custom").occurrence_id);
 assert.equal(await providerEventFlowAuthorized(f.env,who(b)),true);
 f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=? AND site_id=?").run(JSON.stringify({"event.amount":999}),b.run_id,b.site_id);
 assert.equal(await providerEventFlowAuthorized(f.env,who(b)),false);
 f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=? AND site_id=?").run(b.variables_json,b.run_id,b.site_id);
 assert.equal(await providerEventFlowAuthorized(f.env,who(b)),true);
 assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM chatbot_provider_power_receipts").all()),/PRIVATE|999001|unique-redemption|free-redemption/);
 assert.throws(()=>f.sql.exec("UPDATE chatbot_provider_power_receipts SET amount=999 WHERE amount>0"),/POWER_EVENT_RECEIPT_IMMUTABLE/);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(["channel:manage:power_ups"]));
 assert.equal(await providerEventFlowAuthorized(f.env,who(builtin)),false);assert.equal(await providerEventFlowAuthorized(f.env,who(free)),true);
 f.sql.exec("DELETE FROM chatbot_provider_power_subscriptions WHERE site_id='site-a'");
 assert.equal(await providerEventFlowAuthorized(f.env,who(free)),false);assert.equal(await providerEventFlowAuthorized(f.env,who(b)),true);
});
test("Power-up event rejects cross-binding, user-free spoof, wrong condition and malformed amounts before durable receipt",async t=>{
 const f=fixture(t,true);f.seed("site-a","100","200",[flow("built",BITS,["event.amount"]),flow("custom",PWR,["event.amount"])],[BITS,PWR]);
 for(const bad of [customBody({status:"unfulfilled"}),customBody({custom_power_up:{id:rewardId,bits:-1}}),customBody({broadcaster_user_id:"300"}),customBody({redeemed_at:"invalid"}),customBody({}, {broadcaster_user_id:"100",reward_id:rewardId}),bitsBody({user_id:"100"}),bitsBody({bits:0}),bitsBody({power_up:{type:"unknown"}}),bitsBody({type:"unknown"})])assert.equal((await deliver(f,bad)).status,403);
 assert.equal(f.rows().length,0);
 assert.equal((await deliver(f,customBody(),{site:"site-b"})).status,403);
 f.db.beforeRun=(sql)=>{if(sql.startsWith("INSERT INTO chatbot_flow_runs"))f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'");};
 assert.equal((await deliver(f,customBody(),{messageId:"race"})).status,204);
 assert.equal(f.rows().length,0);
});

test("workspace inventory accepts a provider flow at position 40 but rejects 41 and preserves per-event fanout bound",async t=>{
 const disabled=Array.from({length:39},(_,i)=>({schemaVersion:1,id:"disabled"+i,enabled:false,trigger:{kind:"chat.keyword",reference:"word"+i},entry:"stop",nodes:[{id:"stop",kind:"stop"}],edges:[]}));
 const f=fixture(t),late=flow("late","channel.raid",["event.viewer_count","user.display_name"]);
 f.seed("site-a","100","200",[...disabled,late]);
 assert.equal((await deliver(f,event())).status,204);assert.equal(f.rows().length,1);assert.equal(f.rows()[0].flow_id,"late");
 const over=fixture(t);over.seed("site-a","100","200",[...disabled,{...disabled[0],id:"extra"},late]);
 assert.equal((await deliver(over,event())).status,204);assert.equal(over.rows().length,0);
 const fan=fixture(t);fan.seed("site-a","100","200",[...disabled.slice(0,35),...Array.from({length:5},(_,i)=>flow("raid"+i,"channel.raid",["event.viewer_count","user.display_name"]))]);
 assert.equal((await deliver(fan,event())).status,204);assert.equal(fan.rows().length,0);
});


const AD=TWITCH_AD_BREAK_BEGIN;
const adBody=(overrides={})=>event(AD,{broadcaster_user_id:"100",duration_seconds:60,started_at:new Date(now-10).toISOString(),is_automatic:false,requester_user_id:"987654321",requester_user_name:"PRIVATE_REQUESTER",...overrides});
test("0084 ad break independently fail-closed and signed read-only source, no raw identities or duplicate occurrence",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[flow("ad",AD,["event.ad_duration_seconds","event.ad_is_automatic"])],["channel.raid"]);
 assert.equal(await adBreakSchemaState(f.env),"absent");
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===AD).schemaAvailable,false);
 assert.equal((await deliver(f,adBody())).status,503);
 f.sql.exec(migration("0084_chatbot_provider_ad_break.sql"));f.sql.exec(migration("0084_chatbot_provider_ad_break.sql"));
 assert.equal(await adBreakSchemaState(f.env),"ready");
 assert.equal(await powerEventSchemaReady(f.env),false);
 f.sql.prepare("INSERT INTO chatbot_provider_ad_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)").run("site-a",AD,subscription(AD).id,"owner-site-a","100",callback,gen,now-1000,now-1000);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===AD).scopeAvailable,false);
 assert.equal((await deliver(f,adBody())).status,204);assert.equal(f.rows().length,0);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([...scopes,"channel:read:ads"]));
 const v=await verifyChatbotProviderEvent(await signed(f.env,adBody()),f.env,"site-a",now);
 assert.deepEqual(v.variables,{"event.ad_duration_seconds":60,"event.ad_is_automatic":false});
 assert.doesNotMatch(JSON.stringify(v),/PRIVATE_REQUESTER|987654321/);
 assert.equal(v.occurredAtMs,now-10);assert.ok(Object.isFrozen(v.adBreak));
 for(const bad of [{duration_seconds:0},{duration_seconds:3601},{duration_seconds:1.5},{is_automatic:"false"},{broadcaster_user_id:"999"},{started_at:"not-a-date"},{started_at:new Date(now+30001).toISOString()}])assert.equal((await deliver(f,adBody(bad))).status,403);
 assert.equal((await deliver(f,adBody({started_at:new Date(now-2000).toISOString()}),{messageId:"pre-activation"})).status,204);assert.equal(f.rows().length,0);
 assert.equal((await deliver(f,adBody(),{messageId:"ad-one"})).status,204);
 assert.equal((await deliver(f,adBody(),{messageId:"ad-one"})).status,204);
 assert.equal((await deliver(f,adBody({duration_seconds:90}),{messageId:"ad-conflict"})).status,204);
 assert.equal(f.rows().length,1);const row=f.rows()[0];
 assert.deepEqual(JSON.parse(row.variables_json),{"event.ad_duration_seconds":60,"event.ad_is_automatic":false});
 assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
 for(const wrong of [{'event.ad_duration_seconds':999},{'event.ad_is_automatic':true},{'event.ad_duration_seconds':null},{'user.id':'100'}]){
  f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(JSON.stringify(wrong),row.run_id);
  assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 }
 f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(row.variables_json,row.run_id);
 assert.throws(()=>f.sql.exec("UPDATE chatbot_provider_ad_receipts SET duration_seconds=70"),/AD_BREAK_RECEIPT_IMMUTABLE/);
 assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM chatbot_provider_ad_receipts").all()),/PRIVATE_REQUESTER|987654321/);
 assert.equal((await deliver(f,adBody(),{site:"site-b",messageId:"ad-cross-tenant"})).status,403);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'").run();
 assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 const revoked={subscription:subscription(AD,"site-a","100",{status:"authorization_revoked"})};
 assert.equal((await deliver(f,revoked,{kind:"revocation",messageId:"ad-revoked"})).status,204);assert.equal(f.rows()[0].status,"cancelled");
 f.sql.exec("DROP TRIGGER chatbot_provider_ad_receipt_immutable");
 assert.equal(await adBreakSchemaState(f.env),"partial");assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===AD).status,"uncertain");
 assert.equal((await deliver(f,adBody())).status,503);
 assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(),[]);
});


const SO_CREATE=TWITCH_SHOUTOUT_CREATE,SO_RECEIVE=TWITCH_SHOUTOUT_RECEIVE;
const shoutBody=(type,overrides={})=>event(type,{broadcaster_user_id:"100",...(type===SO_CREATE?{to_broadcaster_user_id:"300"}:{from_broadcaster_user_id:"400"}),viewer_count:15,started_at:new Date(now-10).toISOString(),moderator_user_id:"99887766",moderator_user_name:"PRIVATE_MODERATOR",...overrides});
test("0085 independent shoutout source: exact broadcaster/owner moderator, scope alternatives, signed typed projection and duplicate fences",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[flow("out",SO_CREATE,["event.shoutout_channel_id","event.viewer_count"]),flow("in",SO_RECEIVE,["event.shoutout_channel_id","event.viewer_count"])],["channel.raid"]);
 assert.equal(await shoutoutSchemaState(f.env),"absent");assert.equal((await deliver(f,shoutBody(SO_CREATE))).status,503);
 f.sql.exec(migration("0085_chatbot_provider_shoutouts.sql"));f.sql.exec(migration("0085_chatbot_provider_shoutouts.sql"));assert.equal(await shoutoutSchemaState(f.env),"ready");
 assert.equal(await adBreakSchemaState(f.env),"absent");
 for(const type of [SO_CREATE,SO_RECEIVE])f.sql.prepare("INSERT INTO chatbot_provider_shoutout_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)").run("site-a",type,subscription(type).id,"owner-site-a","100",callback,gen,now-1000,now-1000);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===SO_CREATE).scopeAvailable,false);
 assert.equal((await deliver(f,shoutBody(SO_CREATE))).status,204);assert.equal(f.rows().length,0);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(["moderator:manage:shoutouts"]));
 for(const type of [SO_CREATE,SO_RECEIVE]){
  const body=shoutBody(type),varExpected={"event.shoutout_channel_id":type===SO_CREATE?"300":"400","event.viewer_count":15};
  const v=await verifyChatbotProviderEvent(await signed(f.env,body),f.env,"site-a",now);assert.deepEqual(v.variables,varExpected);
  assert.doesNotMatch(JSON.stringify(v),/PRIVATE_MODERATOR|99887766/);
  assert.equal((await deliver(f,body,{messageId:type.replaceAll(".","-")+"-one"})).status,204);
  assert.equal((await deliver(f,shoutBody(type,{viewer_count:20}),{messageId:type.replaceAll(".","-")+"-duplicate"})).status,204);
  assert.equal((await deliver(f,shoutBody(type,{started_at:new Date(now-2000).toISOString()}),{messageId:type.replaceAll(".","-")+"-stale"})).status,204);
  assert.equal((await deliver(f,shoutBody(type,{viewer_count:-1}),{messageId:type.replaceAll(".","-")+"-wrong"})).status,403);
  const spoof={...body,subscription:{...body.subscription,condition:{broadcaster_user_id:"100",moderator_user_id:"999"}}};
  assert.equal((await deliver(f,spoof,{messageId:type.replaceAll(".","-")+"-moderator"})).status,403);
 }
 assert.equal(f.rows().length,2);
 for(const row of f.rows()){
  assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
  const wrong={"event.shoutout_channel_id":"900","event.viewer_count":15};
  f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(JSON.stringify(wrong),row.run_id);assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
  f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(row.variables_json,row.run_id);
 }
 assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM chatbot_provider_shoutout_receipts").all()),/PRIVATE_MODERATOR|99887766/);
 assert.throws(()=>f.sql.exec("UPDATE chatbot_provider_shoutout_receipts SET viewer_count=25"),/SHOUTOUT_RECEIPT_IMMUTABLE/);
 assert.equal((await deliver(f,shoutBody(SO_RECEIVE),{site:"site-b",messageId:"so-cross-tenant"})).status,403);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(["moderator:read:shoutouts"]));
 for(const row of f.rows())assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");for(const row of f.rows())assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 const revoked={subscription:subscription(SO_CREATE,"site-a","100",{status:"authorization_revoked"})};assert.equal((await deliver(f,revoked,{kind:"revocation",messageId:"so-revoked"})).status,204);
 assert.equal(f.rows().find(r=>r.flow_id==="out").status,"cancelled");assert.notEqual(f.rows().find(r=>r.flow_id==="in").status,"cancelled");
 assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(),[]);
});


const HP=TWITCH_HYPE_PROGRESS;
const progressBody=(overrides={})=>event(HP,{broadcaster_user_id:"100",id:"private-train-id",total:100,level:1,progress:100,goal:500,is_shared_train:true,started_at:new Date(now-5000).toISOString(),expires_at:new Date(now+60000).toISOString(),top_contributions:[{user_id:"999001",user_name:"PRIVATE_NAME"}],shared_train_participants:[{broadcaster_user_id:"999002"}],...overrides});
test("0086 Hype Train progress independently gated, monotonic total and redacted exact signed snapshots",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[flow("progress",HP,["event.amount","event.level","event.hype_progress","event.hype_goal","event.hype_is_shared"])],["channel.raid"]);
 assert.equal(await hypeProgressSchemaState(f.env),"absent");assert.equal((await deliver(f,progressBody())).status,503);
 f.sql.exec(migration("0086_chatbot_provider_hype_progress.sql"));f.sql.exec(migration("0086_chatbot_provider_hype_progress.sql"));assert.equal(await hypeProgressSchemaState(f.env),"ready");
 f.sql.prepare("INSERT INTO chatbot_provider_hype_progress_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)").run("site-a",HP,subscription(HP).id,"owner-site-a","100",callback,gen,now-1000,now-1000);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===HP).scopeAvailable,true);
 const v=await verifyChatbotProviderEvent(await signed(f.env,progressBody()),f.env,"site-a",now);
 assert.deepEqual(v.variables,{"event.amount":100,"event.level":1,"event.hype_progress":100,"event.hype_goal":500,"event.hype_is_shared":true});assert.doesNotMatch(JSON.stringify(v),/PRIVATE|999001|999002|private-train-id/);
 assert.equal((await deliver(f,progressBody(),{messageId:"hype-first"})).status,204);
 assert.equal((await deliver(f,progressBody({total:150,progress:150}),{messageId:"hype-higher"})).status,204);
 assert.equal((await deliver(f,progressBody({total:120,progress:120}),{messageId:"hype-reordered"})).status,204);
 assert.equal((await deliver(f,progressBody({total:150,progress:150,goal:600}),{messageId:"hype-duplicate"})).status,204);
 assert.equal(f.rows().length,2);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,2);
 assert.deepEqual(f.sql.prepare("SELECT total FROM chatbot_provider_hype_progress_receipts ORDER BY total").all().map(row=>row.total),[100,150]);
 for(const malformed of [{broadcaster_user_id:"999"},{total:0},{total:1.5},{level:0},{progress:101},{goal:0},{is_shared_train:"true"},{expires_at:new Date(now-60000).toISOString()}])assert.equal((await deliver(f,progressBody(malformed))).status,403);
 assert.equal((await deliver(f,progressBody(),{site:"site-b",messageId:"hype-cross-tenant"})).status,403);
 for(const row of f.rows()){
  assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
  f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(JSON.stringify({"event.hype_goal":999}),row.run_id);assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
  f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(row.variables_json,row.run_id);
 }
 assert.throws(()=>f.sql.exec("UPDATE chatbot_provider_hype_progress_receipts SET total=500"),/HYPE_PROGRESS_RECEIPT_IMMUTABLE/);
 assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM chatbot_provider_hype_progress_receipts").all()),/PRIVATE|999001|999002|private-train-id/);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");for(const row of f.rows())assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 const revoked={subscription:subscription(HP,"site-a","100",{status:"authorization_revoked"})};assert.equal((await deliver(f,revoked,{kind:"revocation",messageId:"hype-revoked"})).status,204);
 assert.ok(f.rows().every(r=>r.status==="cancelled"));assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(),[]);
});


const GB=TWITCH_GOAL_BEGIN,GP=TWITCH_GOAL_PROGRESS,GE=TWITCH_GOAL_END;
const goalBody=(type,overrides={})=>event(type,{broadcaster_user_id:"100",id:"private-goal-key",type:"follow",description:"PRIVATE_DESCRIPTION",current_amount:80,target_amount:100,started_at:new Date(now-50).toISOString(),...(type===GE?{ended_at:new Date(now-1).toISOString(),is_achieved:false}:{}),...overrides});
test("0087 Creator Goal lifecycle snapshots: distinct progress identities, decrease/reset, exact scope and no raw description",async t=>{
 const f=fixture(t);
 f.seed("site-a","100","200",[flow("begin",GB,["event.goal_type","event.goal_current","event.goal_target"]),flow("progress",GP,["event.goal_type","event.goal_current","event.goal_target"]),flow("end",GE,["event.goal_type","event.goal_current","event.goal_target","event.goal_achieved"])],["channel.raid"]);
 assert.equal(await goalSchemaState(f.env),"absent");assert.equal((await deliver(f,goalBody(GB))).status,503);
 f.sql.exec(migration("0087_chatbot_provider_goals.sql"));f.sql.exec(migration("0087_chatbot_provider_goals.sql"));assert.equal(await goalSchemaState(f.env),"ready");
 assert.equal(await hypeProgressSchemaState(f.env),"absent");
 for(const type of [GB,GP,GE])f.sql.prepare("INSERT INTO chatbot_provider_goal_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)").run("site-a",type,subscription(type).id,"owner-site-a","100",callback,gen,now-1000,now-1000);
 assert.equal((await readChatbotProviderEvents(f.env,"site-a")).find(e=>e.type===GB).scopeAvailable,false);
 assert.equal((await deliver(f,goalBody(GB))).status,204);assert.equal(f.rows().length,0);
 f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(["channel:read:goals"]));
 assert.equal((await deliver(f,goalBody(GP),{messageId:"goal-progress-first"})).status,204);
 assert.equal((await deliver(f,goalBody(GB),{messageId:"goal-begin-first"})).status,204);
 assert.equal((await deliver(f,goalBody(GB),{messageId:"goal-begin-duplicate"})).status,204);
 assert.equal((await deliver(f,goalBody(GP,{current_amount:70}),{messageId:"goal-lower"})).status,204);
 assert.equal((await deliver(f,goalBody(GP,{current_amount:0}),{messageId:"goal-reset"})).status,204);
 assert.equal((await deliver(f,goalBody(GP,{current_amount:0,description:"changed"}),{messageId:"goal-edit"})).status,204);
 assert.equal((await deliver(f,goalBody(GP,{current_amount:0}),{messageId:"goal-reset"})).status,204);
 assert.equal((await deliver(f,goalBody(GE),{messageId:"goal-end-first"})).status,204);
 assert.equal((await deliver(f,goalBody(GE),{messageId:"goal-end-duplicate"})).status,204);
 assert.equal(f.rows().length,6);
 const v=await verifyChatbotProviderEvent(await signed(f.env,goalBody(GE,{current_amount:120,is_achieved:true})),f.env,"site-a",now);
 assert.deepEqual(v.variables,{"event.goal_type":"follow","event.goal_current":120,"event.goal_target":100,"event.goal_achieved":true});assert.doesNotMatch(JSON.stringify(v),/PRIVATE_DESCRIPTION|private-goal-key/);
 for(const malformed of [{broadcaster_user_id:"999"},{type:"unknown"},{current_amount:-1},{target_amount:0},{is_achieved:false},{started_at:new Date(now+10000).toISOString()}])assert.equal((await deliver(f,goalBody(GP,malformed))).status,403);
 assert.equal((await deliver(f,goalBody(GE,{is_achieved:true}))).status,403);
 assert.equal((await deliver(f,goalBody(GP),{site:"site-b",messageId:"goal-cross-tenant"})).status,403);
 const row=f.rows().find(r=>r.flow_id==="end");assert.ok(row);assert.equal(await providerEventFlowAuthorized(f.env,who(row)),true);
 f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(JSON.stringify({"event.goal_achieved":true}),row.run_id);assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 f.sql.prepare("UPDATE chatbot_flow_runs SET variables_json=? WHERE run_id=?").run(row.variables_json,row.run_id);
 assert.throws(()=>f.sql.exec("UPDATE chatbot_provider_goal_receipts SET current_amount=90"),/GOAL_RECEIPT_IMMUTABLE/);
 assert.doesNotMatch(JSON.stringify(f.sql.prepare("SELECT * FROM chatbot_provider_goal_receipts").all()),/PRIVATE_DESCRIPTION|private-goal-key/);
 f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]'");assert.equal(await providerEventFlowAuthorized(f.env,who(row)),false);
 const revoked={subscription:subscription(GP,"site-a","100",{status:"authorization_revoked"})};assert.equal((await deliver(f,revoked,{kind:"revocation",messageId:"goal-revoked"})).status,204);
 assert.ok(f.rows().filter(r=>r.flow_id==="progress").every(r=>r.status==="cancelled"));assert.notEqual(f.rows().find(r=>r.flow_id==="end").status,"cancelled");
 assert.deepEqual(f.sql.prepare("PRAGMA foreign_key_check").all(),[]);
});


test("subathon facts require exact verified envelope and explicit independent flag, never persist raw viewer facts",async t=>{
 const f=fixture(t),data={broadcaster_user_id:"100",user_id:"999",user_name:"PRIVATE_NAME",followed_at:new Date(now-20).toISOString()};
 const body=event("channel.follow",data);
 const disabled=await verifyChatbotProviderEvent(await signed(f.env,body),f.env,"site-a",now);
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",disabled),null);
 f.env.CREATOR_SUBATHON_EVENT_READY="enabled";
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",disabled),null);
 const verified=await verifyChatbotProviderEvent(await signed(f.env,body),f.env,"site-a",now);
 const proof=readVerifiedSubathonEventFacts(f.env,"site-a",verified);
 assert.equal(proof.generation,gen);assert.equal(proof.facts.followedAtMs,now-20);
 assert.match(proof.facts.viewerKey,/^[a-f0-9]{64}$/);assert(Object.isFrozen(proof.facts));
 assert(!JSON.stringify(proof).includes(data.user_name));
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-b",verified),null);
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",{...verified}),null);
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",{kind:"event",type:"channel.follow"}),null);
 const same=await verifyChatbotProviderEvent(await signed(f.env,body,{messageId:"new-delivery"}),f.env,"site-a",now);
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",same).facts.viewerKey,proof.facts.viewerKey);
 const side=event("channel.follow",{...data,broadcaster_user_id:"300"},{condition:{broadcaster_user_id:"300",moderator_user_id:"300"}});
 const other=await verifyChatbotProviderEvent(await signed(f.env,side,{site:"site-b"}),f.env,"site-b",now);
 assert.notEqual(readVerifiedSubathonEventFacts(f.env,"site-b",other).facts.viewerKey,proof.facts.viewerKey);
 for(const bad of [{...data,followed_at:"not-a-date"},{...data,followed_at:new Date(now+5).toISOString()}]){
  const v=await verifyChatbotProviderEvent(await signed(f.env,event("channel.follow",bad)),f.env,"site-a",now);
  assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",v),null);
 }
 const sub={broadcaster_user_id:"100",user_id:"999",user_name:"PRIVATE_NAME"};
 for(const [kind,eventData,expected] of [
  ["channel.subscribe",{...sub,is_gift:false},{type:"channel.subscribe",isGift:false}],
  ["channel.subscribe",{...sub,is_gift:false,is_free_trial:true},{type:"channel.subscribe",isGift:false}], // trial start counts as an event, never as proof of payment
  ["channel.subscribe",{...sub,is_gift:true},{type:"channel.subscribe",isGift:true}],
  ["channel.subscribe",sub,null],
  ["channel.subscription.gift",gift,{type:"channel.subscription.gift",count:5}],
  ["channel.cheer",{...sub,bits:200,is_anonymous:false},{type:"channel.cheer",bits:200}],
  ["channel.subscription.message",{...sub,cumulative_months:5},null]
 ]){
  const v=await verifyChatbotProviderEvent(await signed(f.env,event(kind,eventData)),f.env,"site-a",now);
  assert.deepEqual(readVerifiedSubathonEventFacts(f.env,"site-a",v)?.facts??null,expected);
 }
 f.env.CREATOR_SUBATHON_EVENT_READY=undefined;
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",verified),null);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,0);
});


test("subathon consent preflight exact provider read, rechecks revoked grant and root, never creates a subscription",async t=>{
 const f=fixture(t);f.seed("site-a","100","200",[],["channel.follow"]);f.seed("site-b","300","400",[],["channel.follow"]);
 f.env.CREATOR_SUBATHON_EVENT_READY="enabled";
 let onRead=null,providerStatus="enabled",providerReads=0,redirected=false;
 mockFetch(t,(url,init)=>{
  if(url.pathname==="/oauth2/token")return appToken();
  assert.equal(init.method,"GET");assert.equal(url.origin,"https://api.twitch.tv");
  assert.equal(url.searchParams.get("subscription_id"),"sub-site-a-channel-follow");
  providerReads++;assert.equal(init.redirect,"manual");
  if(redirected)return new Response(null,{status:302,headers:{Location:"https://unrelated.invalid/"}});
  if(onRead){const run=onRead;onRead=null;run();}
  return Response.json({data:[subscription("channel.follow","site-a","100",{status:providerStatus})],pagination:{}});
 });
 const read=()=>readSubathonProviderBinding(f.env,"site-a","channel.follow","owner-site-a","100","https://creator.test");
 assert.equal(await readSubathonProviderBinding(f.env,"site-a","channel.follow","owner-site-b","100","https://creator.test"),null);
 assert.equal(await readSubathonProviderBinding(f.env,"site-a","channel.follow","owner-site-a","100","https://wrong.test"),null);
 assert.equal(providerReads,0);
 const proof=await read();assert.equal(proof.subscriptionId,"sub-site-a-channel-follow");assert.equal(proof.generation,gen);assert(Object.isFrozen(proof));
 const verified=await verifyChatbotProviderEvent(await signed(f.env,event("channel.follow",{broadcaster_user_id:"100",user_id:"999",user_name:"Guest",followed_at:new Date(now-1).toISOString()})),f.env,"site-a",now);
 assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",verified).keyHash,proof.keyHash);
 providerStatus="authorization_revoked";assert.equal(await read(),null);providerStatus="enabled";
 redirected=true;const preRedirect=providerReads;assert.equal(await read(),null);assert.equal(providerReads,preRedirect+1);redirected=false;
 onRead=()=>f.sql.exec("UPDATE chatbot_provider_event_subscriptions SET status='revoked' WHERE site_id='site-a'");
 assert.equal(await read(),null);f.sql.exec("UPDATE chatbot_provider_event_subscriptions SET status='enabled' WHERE site_id='site-a'");
 onRead=()=>f.sql.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'");
 assert.equal(await read(),null);f.sql.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
 onRead=()=>{f.env.TWITCH_CHATBOT_EVENTSUB_SECRET="rotated-test-root";};
 assert.equal(await read(),null);assert.equal(readVerifiedSubathonEventFacts(f.env,"site-a",verified),null);
 f.env.CREATOR_SUBATHON_EVENT_READY=undefined;const before=providerReads;assert.equal(await read(),null);assert.equal(providerReads,before);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_provider_event_receipts").get().n,0);
});
